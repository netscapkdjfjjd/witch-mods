'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Runtime = require('../src/runtime.js');
const { FakeDocument, makeClock, walk, byClass, oneByClass, oneByTag, button } = require('./helpers/fake-dom.cjs');

function nativeFixture() {
  const ally = { actor: { hp: 47, sp: 8, dead: false }, battleCommandType: 0 };
  const enemy = { actor: { hp: 20, sp: 3, dead: false }, battleCommandType: 1 };
  const root = {
    GameBattle: { state: 2, inTurnStage: 3, battleRound: 4, playerControlEnabled: false, playerBattlers: [ally], enemyBattlers: [enemy] },
    GameBattleAction: { inAction: true, fromBattler: enemy, currentHitTarget: 0, totalHitTarget: 2, currentHitTimes: 1, totalHitTimes: 3 },
    GameBattleAI: { isInAction: true, currentBattler: enemy },
    GameBattleController: { currentOperationBattler: ally, playerControlBattlerStage: 2 },
    GameDialog: { isInDialog: false },
    GameBattleHelper: { isOpendBattleMenu: false },
    SyncTask: { taskExecuteing: { battlersActionTask: true }, taskLists: { battlersActionTask: [1, 2] } }
  };
  // Sentinels: reading a reference is allowed, calling any these would throw.
  const fail = name => () => { throw new Error('native method called: ' + name); };
  for (const name of ['nextStep', 'battlersAction', 'checkBattleIsComplete', 'start']) root.GameBattle[name] = fail('GameBattle.' + name);
  for (const name of ['doAction', 'actionComplete', 'attack', 'useSkill']) root.GameBattleAction[name] = fail('GameBattleAction.' + name);
  root.GameBattleAI.action = fail('GameBattleAI.action');
  root.GameBattleAI.tryAtk = fail('GameBattleAI.tryAtk');
  root.SyncTask.taskOver = fail('SyncTask.taskOver');
  root.SyncTask.clear = fail('SyncTask.clear');
  for (const name of ['onKeyDown', 'onMouseDown', 'onRightMouseUp', 'onControllerSure']) root.GameBattleController[name] = fail('GameBattleController.' + name);
  return root;
}
function freezeDeep(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); for (const key of Object.keys(value)) freezeDeep(value[key]); }
  return value;
}
function overlayEnv(options) {
  options = options || {};
  const doc = new FakeDocument();
  const clock = makeClock(0);
  const env = Object.assign(nativeFixture(), {
    document: doc, navigator: { clipboard: { writeText: async () => {} } },
    setInterval: clock.setInterval, clearInterval: clock.clearInterval, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout
  });
  if (options.noClipboard) env.navigator = {};
  return { env, doc, clock };
}
function startRuntime(ctx, options) {
  const rt = Runtime.createRuntime(Object.assign({ root: ctx.env, document: ctx.doc, now: () => ctx.clock.now }, options || {}));
  rt.start();
  return rt;
}
function pump(ctx, fromMs, toMs) {
  for (let t = fromMs + 500; t <= toMs; t += 500) ctx.clock.advance(t, true);
}
function nativeJson(env) {
  const out = {};
  for (const key of Object.keys(env)) if (/^(Game|SyncTask)/.test(key)) out[key] = env[key];
  return JSON.stringify(out);
}
const tick = () => Promise.resolve().then(() => Promise.resolve());

test('native adapter reads confirmed data and audited accessors, without explicitly invoking native methods', () => {
  const target = freezeDeep(nativeFixture());
  const reads = [];
  const proxy = new Proxy(target, {
    get(t, key, receiver) { reads.push(String(key)); return Reflect.get(t, key, receiver); },
    set() { throw new Error('write attempted'); }
  });
  const raw = Runtime.readObservation(proxy);
  assert.equal(raw.active, true);
  assert.equal(raw.engineState, 2);
  assert.equal(raw.turnPhase, 3);
  assert.equal(raw.round, 4);
  assert.equal(raw.playerControlEnabled, false);
  assert.equal(raw.dialogOpen, false);
  assert.equal(raw.menuOpen, false);
  assert.deepEqual(raw.action, { inAction: true, actorSide: 'enemy', actorIndex: 0, commandType: 1, currentHitTarget: 0, totalHitTarget: 2, currentHitTimes: 1, totalHitTimes: 3 });
  assert.deepEqual(raw.ai, { isInAction: true, actorSide: 'enemy', actorIndex: 0, commandType: 1 });
  assert.deepEqual(raw.controller, { stage: 2, operationSide: 'ally', operationIndex: 0 });
  assert.deepEqual(raw.scheduler, { actionTaskRunning: true, actionQueueLength: 2 });
  assert.deepEqual(raw.units, [{ side: 'ally', index: 0, dead: false, hp: 47, sp: 8 }, { side: 'enemy', index: 0, dead: false, hp: 20, sp: 3 }]);
  assert.ok(reads.length > 0);
 assert.ok(reads.every(k => /^(Game|SyncTask)/.test(k)), 'unexpected root fields read: ' + reads.join(','));
});

test('a stale AI battler cannot supply a player action command type', () => {
  const root = nativeFixture();
  root.GameBattleAction.fromBattler = root.GameBattle.playerBattlers[0];
  root.GameBattleAction.commandType = 0; // not a native field; must not be read
  root.GameBattle.playerBattlers[0].battleCommandType = null;
  root.GameBattleAI.currentBattler = root.GameBattle.enemyBattlers[0];
  root.GameBattle.enemyBattlers[0].battleCommandType = 1;
  const raw = Runtime.readObservation(root);
  assert.equal(raw.action.actorSide, 'ally');
  assert.equal(raw.action.commandType, null);
  assert.equal(raw.ai.actorSide, 'enemy');
  assert.equal(raw.ai.commandType, 1);
  assert.equal(root.GameBattleAction.inAction, true);
});

test('unit data uses actor.dead/hp/sp only and does not execute Battler getters or unverified fallbacks', () => {
  const root = nativeFixture();
  for (const b of [...root.GameBattle.playerBattlers, ...root.GameBattle.enemyBattlers]) {
    for (const key of ['isDead', 'hp', 'sp']) {
      Object.defineProperty(b, key, { get() { throw new Error('unconfirmed battler accessor read: ' + key); } });
    }
  }
  root.GameBattle.playerBattlers[0].actor.dead = true;
  const raw = Runtime.readObservation(root);
  assert.deepEqual(raw.units, [{ side: 'ally', index: 0, dead: true, hp: 47, sp: 8 }, { side: 'enemy', index: 0, dead: false, hp: 20, sp: 3 }]);
});

test('the only native accessors run are the two explicitly audited flag getters', () => {
  const root = nativeFixture();
  let helperReads = 0, dialogReads = 0;
  Object.defineProperty(root.GameBattleHelper, 'isOpendBattleMenu', { get() { helperReads++; return false; } });
  Object.defineProperty(root.GameDialog, 'isInDialog', { get() { dialogReads++; return true; } });
  const raw = Runtime.readObservation(root);
  assert.equal(helperReads, 1);
  assert.equal(dialogReads, 1);
  assert.equal(raw.menuOpen, false);
  assert.equal(raw.dialogOpen, true);
  assert.equal(raw.action.inAction, true);
});

test('missing, throwing, partial and non-battle native state degrades to unknowns or idle', () => {
  assert.equal(Runtime.readObservation({}).active, false);
  const hostile = {};
  Object.defineProperty(hostile, 'GameBattle', { get() { throw new Error('not ready'); } });
  assert.equal(Runtime.readObservation(hostile).active, false);
  assert.equal(Runtime.readObservation(null).active, false);
  const partial = { GameBattle: { state: 2, playerBattlers: [{ actor: { hp: '47', sp: NaN, dead: false } }, { hp: 9, isDead: 1 }], enemyBattlers: null } };
  const raw = Runtime.readObservation(partial);
  assert.equal(raw.active, true);
  assert.equal(raw.round, null);
  assert.equal(raw.playerControlEnabled, null);
  assert.deepEqual(raw.units, [{ side: 'ally', index: 0, dead: false, hp: null, sp: null }, { side: 'ally', index: 1, dead: null, hp: null, sp: null }]);
  for (const state of [0, 1, 3]) assert.equal(Runtime.readObservation({ GameBattle: { state } }).active, false);
  for (const flags of [{ playerControlEnabled: true }, {}]) {
    const f = nativeFixture();
    Object.assign(f.GameBattle, flags); f.GameDialog.isInDialog = !flags.playerControlEnabled; f.GameBattleHelper.isOpendBattleMenu = false;
    assert.equal(Runtime.readObservation(f).dialogOpen, !flags.playerControlEnabled);
  }
  const menu = nativeFixture(); menu.GameDialog.isInDialog = false; menu.GameBattleHelper.isOpendBattleMenu = true;
  assert.equal(Runtime.readObservation(menu).menuOpen, true);
});

test('overlay starts collapsed and polling opens it once after ten seconds of observed silence', () => {
  const ctx = overlayEnv();
  const rt = startRuntime(ctx);
  assert.equal(rt.getState().started, true);
  assert.equal(rt.getState().uiAttached, true);
  assert.equal(rt.getState().timerActive, true);
  assert.equal(ctx.doc.getElementById('witch-stability-root').parentNode, ctx.doc.body);
  assert.equal(ctx.doc.getElementById('witch-stability-style').parentNode, ctx.doc.head);
  assert.equal(ctx.doc.copyCommands.length, 0);
  const box = ctx.doc.getElementById('witch-stability-root');
  assert.equal(box.className, 'ws-root ws-visible ws-flowing');
  const panel = oneByClass(box, 'ws-panel');
  assert.equal(panel.hidden, true);
  assert.equal(oneByClass(box, 'ws-pill-text').textContent, '战斗观察中');
  assert.equal(ctx.clock.intervals.size, 1);
  assert.equal(oneByTag(box, 'textarea').hidden, true);
  for (const [hi, ms] of [[9500, 'flowing'], [10000, 'long-no-change'], [10500, 'long-no-change']]) {
    pump(ctx, ctx.clock.now, hi);
    assert.equal(rt.getState().monitor.status, ms === 'long-no-change' ? 'long-no-change' : 'flowing');
    assert.equal(rt.getState().monitor.elapsedMs, ms === 'long-no-change' ? hi : 9500);
  }
  assert.equal(box.className, 'ws-root ws-visible ws-alert ws-expanded');
  assert.equal(panel.hidden, false);
  assert.equal(oneByClass(box, 'ws-pill-text').textContent, '久未变化 · 查看');
  assert.match(oneByClass(box, 'ws-headline').textContent, /没看到状态变化/);
  assert.match(oneByClass(box, 'ws-detail').textContent, /不等于确认卡死/);
  assert.equal(oneByClass(box, 'ws-elapsed').textContent, '已累计约 11 秒未见变化');
  assert.equal(ctx.clock.timeouts.size, 0, 'normal polling schedules no observer timeout');
});

test('observed progress clears the alert and retracts an automatically opened panel', () => {
  const ctx = overlayEnv();
  const rt = startRuntime(ctx);
  pump(ctx, 0, 10000);
  const box = ctx.doc.getElementById('witch-stability-root');
  assert.ok(box.className.includes('ws-expanded'));
  const before = rt.getState().monitor;
  assert.equal(before.status, 'long-no-change');
  ctx.env.GameBattle.playerBattlers[0].actor.hp = 46;
  ctx.clock.advance(10500, true);
  const after = rt.getState().monitor;
  assert.equal(after.status, 'flowing');
  assert.equal(after.elapsedMs, 0);
  assert.equal(after.episode, before.episode + 1);
  assert.equal(box.className, 'ws-root ws-visible ws-flowing');
  assert.equal(oneByClass(box, 'ws-panel').hidden, true);
  assert.equal(oneByClass(box, 'ws-headline').textContent, '战斗状态仍有变化');
});

test('waiting for input is never counted as a stall even across a long fake-clock interval', () => {
  const ctx = overlayEnv();
  const rt = startRuntime(ctx);
  pump(ctx, 0, 1000);
  ctx.env.GameBattle.playerControlEnabled = true;
  ctx.clock.advance(1500, true);
  assert.equal(rt.getState().monitor.status, 'waiting');
  let box = ctx.doc.getElementById('witch-stability-root');
  assert.ok(box.className.includes('ws-waiting'));
  assert.equal(oneByClass(box, 'ws-pill-text').textContent, '等待你出牌');
  assert.equal(oneByClass(box, 'ws-elapsed').textContent, '等待或暂停期间不计时');
  ctx.clock.advance(120500, true);
  assert.equal(rt.getState().monitor.status, 'waiting');
  assert.equal(rt.getState().monitor.elapsedMs, 0);
  assert.equal(oneByClass(box, 'ws-headline').textContent, '正在等待你的操作');
  ctx.env.GameDialog.isInDialog = true;
  ctx.clock.advance(121000, true);
  assert.equal(rt.getState().monitor.elapsedMs, 0);
  assert.equal(oneByClass(box, 'ws-headline').textContent, '剧情或菜单正在进行');
  // Returning to active flow starts from zero rather than inheriting the wait.
  ctx.env.GameDialog.isInDialog = false; ctx.env.GameBattle.playerControlEnabled = false;
  ctx.clock.advance(121500, true);
  assert.equal(rt.getState().monitor.status, 'flowing');
  assert.equal(rt.getState().monitor.elapsedMs, 0);
});

test('hidden document suspends counting; returning does not credit the hidden gap', () => {
  const ctx = overlayEnv();
  const rt = startRuntime(ctx);
  pump(ctx, 0, 9500);
  ctx.doc.hidden = true; ctx.doc.visibilityState = 'hidden';
  ctx.clock.advance(10000, true);
  assert.equal(rt.getState().monitor.status, 'suspended');
  ctx.clock.advance(50000, true);
  assert.equal(rt.getState().monitor.elapsedMs, 0);
  const box = ctx.doc.getElementById('witch-stability-root');
  assert.equal(oneByClass(box, 'ws-pill-text').textContent, '观察已暂停');
  assert.equal(oneByClass(box, 'ws-headline').textContent, '窗口不可见，观察已暂停');
  ctx.doc.hidden = false; ctx.doc.visibilityState = 'visible';
  ctx.clock.advance(50500, true);
  assert.equal(rt.getState().monitor.status, 'flowing');
  assert.equal(rt.getState().monitor.elapsedMs, 0);
});

test('copy writes only a parsed read-only snapshot and confirmation expires without touching the game', async () => {
  const ctx = overlayEnv();
  const writes = [];
  ctx.env.navigator = { clipboard: { writeText: async text => { writes.push(text); } } };
  const rt = startRuntime(ctx);
  pump(ctx, 0, 10000);
  const nativeBefore = nativeJson(ctx.env);
  const box = ctx.doc.getElementById('witch-stability-root');
  const copy = button(box, '复制只读快照');
  let leaked = 0;
  ctx.doc.body.addEventListener('click', () => { leaked++; });
  copy.click();
  assert.equal(writes.length, 1);
  assert.equal(oneByClass(box, 'ws-copy-status').textContent, '正在复制只读快照…');
  await tick();
  assert.equal(copy.textContent, '已复制 ✓');
  assert.match(oneByClass(box, 'ws-copy-status').textContent, /只包含本 Mod 的状态字段/);
  const report = oneByTag(box, 'textarea');
  assert.equal(report.hidden, true);
  assert.equal(report.value, writes[0]);
  assert.equal(report.getAttribute('readonly'), 'readonly');
  const snap = JSON.parse(writes[0]);
  assert.equal(snap.schema, 'witch-stability.snapshot/1');
  assert.equal(snap.verdict, 'long-no-change');
  assert.equal(snap.observer.uiAttached, true);
  assert.equal(snap.observer.writesToDisk, false);
  assert.equal(snap.tracker.elapsedWithoutObservedChangeMs, 10000);
  assert.equal(snap.tracker.thresholdMs, 10000);
  assert.equal(snap.observation.action.actorSide, 'enemy');
  assert.equal(snap.observation.action.commandType, 1);
 assert.equal(snap.observation.units[0].hp, 47);
  assert.equal(snap.observer.nativeGettersObserved, true);
  assert.equal(snap.observer.nativeMethodsCalledDirectly, false);
  assert.equal(snap.observer.nativeWrites, false);
  assert.doesNotMatch(writes[0], /nextStep|taskOver|fromBattler|battlerCommandType|clipboard|C:\\\\|D:\\\\/i);
  assert.equal(nativeJson(ctx.env), nativeBefore);
  assert.equal(leaked, 0, 'overlay click must not bubble into the host document');
  assert.ok(ctx.clock.timeouts.size >= 1);
  ctx.clock.advance(14500, false);
  assert.equal(copy.textContent, '复制只读快照');
  assert.equal(oneByClass(box, 'ws-copy-status').textContent, '');
});

test('clipboard denial leaves a selected local-only report for manual copy', async () => {
  const ctx = overlayEnv();
  let attempts = 0;
  ctx.env.navigator = { clipboard: { writeText: () => { attempts++; return Promise.reject(new Error('denied')); } } };
  const rt = startRuntime(ctx);
  pump(ctx, 0, 10000);
  const box = ctx.doc.getElementById('witch-stability-root');
  const copy = button(box, '复制只读快照');
  copy.click();
  await tick();
  const report = oneByTag(box, 'textarea');
  assert.equal(attempts, 1);
  assert.equal(report.hidden, false);
  assert.equal(report.focused, true);
  assert.equal(report.selected, true);
  assert.ok(report.value.length > 200);
  assert.match(oneByClass(box, 'ws-copy-status').textContent, /Ctrl\+C/);
  assert.equal(oneByClass(box, 'ws-copy-status').className, 'ws-copy-status ws-show ws-bad');
  assert.equal(copy.textContent, '复制只读快照');
  assert.equal(JSON.parse(report.value).verdict, 'long-no-change');
  assert.equal(ctx.doc.copyCommands.length, 0);
});

test('file-origin fallback uses only execCommand(copy) on our own textarea when clipboard API is absent', () => {
  const ctx = overlayEnv({ noClipboard: true });
  const rt = startRuntime(ctx);
  const box = ctx.doc.getElementById('witch-stability-root');
  const copy = button(box, '复制只读快照');
  // Status is still idle with no native battle? Fixture is flowing at t=0.
  copy.click();
  const report = oneByTag(box, 'textarea');
  assert.deepEqual(ctx.doc.copyCommands, ['copy']);
  assert.equal(copy.textContent, '已复制 ✓');
  assert.equal(report.hidden, true);
  assert.equal(report.selected, true);
  assert.equal(JSON.parse(report.value).verdict, 'flowing');
  assert.equal(JSON.parse(report.value).observer.writesToDisk, false);
});

test('recount resets only the observer, then a later silent interval can alert again', () => {
  const ctx = overlayEnv();
  const rt = startRuntime(ctx);
  pump(ctx, 0, 10000);
  const box = ctx.doc.getElementById('witch-stability-root');
  const oldEpisode = rt.getState().monitor.episode;
  assert.equal(rt.getState().monitor.status, 'long-no-change');
  const nativeBefore = nativeJson(ctx.env);
  button(box, '重新计时').click();
  let m = rt.getState().monitor;
  assert.equal(m.status, 'flowing');
  assert.equal(m.elapsedMs, 0);
  assert.equal(m.episode, oldEpisode + 1);
  assert.equal(oneByClass(box, 'ws-panel').hidden, true);
  assert.equal(box.className, 'ws-root ws-visible ws-flowing');
  assert.equal(nativeJson(ctx.env), nativeBefore);
  pump(ctx, 10000, 20500);
  m = rt.getState().monitor;
  assert.equal(m.status, 'long-no-change');
  assert.equal(m.elapsedMs, 10500);
  assert.equal(oneByClass(box, 'ws-panel').hidden, false);
  assert.ok(box.className.includes('ws-expanded'));
});

test('manual expand, collapse, and dismissal are preserved while the same alert episode lasts', () => {
  const ctx = overlayEnv();
  const rt = startRuntime(ctx);
  const box = ctx.doc.getElementById('witch-stability-root');
  const panel = oneByClass(box, 'ws-panel');
  const pill = oneByClass(box, 'ws-pill');
  assert.equal(panel.hidden, true);
  pill.click();
  assert.equal(panel.hidden, false);
  assert.equal(pill.getAttribute('aria-expanded'), 'true');
  assert.ok(box.className.includes('ws-expanded'));
  pill.click();
  assert.equal(panel.hidden, true);
  assert.equal(pill.getAttribute('aria-expanded'), 'false');
  pill.click(); // manually opened before any alert
  pump(ctx, 0, 10500);
  // Alert auto-opens; player dismisses it explicitly.
  button(box, '收起').click();
  assert.equal(panel.hidden, true);
  assert.equal(pill.getAttribute('aria-expanded'), 'false');
  ctx.clock.advance(11000, true);
  assert.equal(rt.getState().monitor.status, 'long-no-change');
  assert.equal(panel.hidden, true, 'dismissed alert must not re-open every tick');
  pill.click();
  ctx.clock.advance(11500, true);
  assert.equal(panel.hidden, false, 'manual reopen within same episode is stable');
  assert.equal(pill.getAttribute('aria-expanded'), 'true');
});

test('runtime error in the clock is reported as observer trouble rather than game fault', () => {
  const ctx = overlayEnv();
  let n = 0;
  const rt = Runtime.createRuntime({ root: ctx.env, document: ctx.doc, now: () => { n++; return n === 2 ? NaN : 0; } });
  rt.start(); // first clock read is valid (idle baseline not needed)
  const s = rt.tickNow(); // second clock read is NaN
  assert.equal(s.status, 'error');
  assert.equal(rt.getState().monitor.status, 'error');
  const box = ctx.doc.getElementById('witch-stability-root');
  assert.equal(oneByClass(box, 'ws-pill-text').textContent, '观察哨异常');
  assert.equal(box.className, 'ws-root ws-alert');
});

test('dispose is local and idempotent: timers stopped, both nodes removed, native state untouched', () => {
  const ctx = overlayEnv();
  const rt = startRuntime(ctx);
  pump(ctx, 0, 10000);
  const before = nativeJson(ctx.env);
  assert.equal(ctx.doc.body.children.length, 1);
  assert.equal(ctx.doc.head.children.length, 1);
  const interval = Array.from(ctx.clock.intervals.values())[0].token;
  assert.equal(interval.unrefed, true);
  const result = rt.dispose();
  assert.equal(result.disposed, true);
  assert.equal(rt.getState().timerActive, false);
  assert.equal(rt.getState().uiAttached, false);
  assert.equal(rt.getState().monitor.status, 'idle');
  assert.equal(interval.active, false);
  assert.equal(ctx.doc.getElementById('witch-stability-root'), null);
  assert.equal(ctx.doc.getElementById('witch-stability-style'), null);
  assert.equal(ctx.doc.body.children.length, 0);
  assert.equal(ctx.doc.head.children.length, 0);
  assert.equal(ctx.doc.copyCommands.length, 0);
  assert.equal(nativeJson(ctx.env), before);
  assert.equal(rt.tickNow().status, 'idle', 'late timer wakeup is inert after dispose');
  assert.throws(() => rt.start(), /disposed/);
  rt.dispose();
  assert.equal(ctx.doc.body.children.length, 0);
});

test('boot tolerates unavailable DOM and missing timers without writing host globals during Node require', () => {
  const bundle = require('../release/mod/WitchStability/script.js');
  assert.equal(bundle.version, '0.2.0');
  assert.equal(bundle.getRuntime(), null);
  assert.equal(globalThis.__WitchStabilityRuntime, undefined);
  const missing = bundle.createRuntime({ root: { Date: Date }, document: null });
  missing.start();
  assert.equal(missing.getState().uiAttached, false);
  assert.match(missing.getState().runtimeError, /setInterval/);
  missing.dispose();
  assert.equal(bundle.getBootError(), null);
  bundle.noteBootError(new Error('fixture boot failure'));
  assert.equal(bundle.getBootError(), 'fixture boot failure');
});

test('built standalone bundle auto-starts in a browser-like VM and can be fully removed by its public API', () => {
  const code = fs.readFileSync(path.join(__dirname, '../release/mod/WitchStability/script.js'), 'utf8');
  const doc = new FakeDocument();
  const clock = makeClock(0);
  const sandbox = { document: doc, navigator: {}, setInterval: clock.setInterval, clearInterval: clock.clearInterval, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'WitchStability/script.js' });
  assert.equal(sandbox.WitchStability.version, '0.2.0');
  assert.equal(sandbox.WitchStabilityRuntime, undefined, 'private embedded runtime namespace must not leak');
  const runtime = sandbox.__WitchStabilityRuntime;
  assert.ok(runtime);
  assert.equal(runtime.getState().started, true);
  assert.equal(runtime.getState().uiAttached, true);
  assert.equal(runtime.getState().monitor.status, 'idle');
  assert.ok(doc.getElementById('witch-stability-root').className.startsWith('ws-root'));
  // Bundle loaded again in the same window must not attach a second overlay/timer.
  vm.runInContext(code, sandbox, { filename: 'WitchStability/script.js' });
  assert.equal(sandbox.__WitchStabilityRuntime, runtime);
  assert.equal(clock.intervals.size, 1);
  assert.equal(byClass(doc.body, 'ws-root').length, 1);
  assert.equal(sandbox.WitchStability.getBootError(), null);
  const disposed = sandbox.WitchStability.dispose();
  assert.equal(disposed.disposed, true);
  assert.equal(sandbox.__WitchStabilityRuntime, undefined);
  assert.equal(clock.intervals.size, 0);
  assert.equal(doc.getElementById('witch-stability-root'), null);
  assert.equal(doc.getElementById('witch-stability-style'), null);
});

test('bundle contains no network, storage, dynamic-code or remote asset surface; styling uses native artwork', () => {
  const code = fs.readFileSync(path.join(__dirname, '../release/mod/WitchStability/script.js'), 'utf8');
  for (const pattern of [/\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /sendBeacon/, /localStorage/, /sessionStorage/, /indexedDB/, /document\.cookie/, /\.innerHTML\b/, /\beval\s*\(/, /new\s+Function\b/, /\brequire\s*\(\s*['"](?:fs|node:fs|http|https|child_process|path)['"]/, /https?:\/\//]) {
    assert.doesNotMatch(code, pattern);
  }
  const css = Runtime.CSS;
  const urls = Array.from(css.matchAll(/url\(([^)]+)\)/g), m => m[1].replace(/^['"]|['"]$/g, ''));
  assert.deepEqual(urls, ['asset/font/站酷快乐体2016修订版.ttf', 'icon.png', 'icon.png']);
  assert.match(css, /#ff68aa|#ffc44d|#ffe293/i);
  assert.match(css, /#170f1c/);
  for (const asset of ['asset/font/站酷快乐体2016修订版.ttf', 'icon.png']) {
    assert.ok(fs.existsSync(path.join('D:/steam/steamapps/common/魔女黏糊笔记', asset)), 'missing native asset ' + asset);
  }
});
