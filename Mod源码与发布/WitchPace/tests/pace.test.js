'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const core = require('../src/pace.js');
const compatModule = require('../src/compat.js');

class Avatar {
  constructor(name, fps, children) {
    this.name = name; this._fps = fps; this.children = children || []; this.avatarList = [this];
    for (const child of this.children) this.avatarList.push(...child.avatarList);
    this.destroyed = false; this.isDisposed = false;
  }
  get fps() { return this._fps; }
  set fps(value) {
    value = Math.max(1, Math.floor(value)); if (this._fps === value) return;
    this._setTree(value);
  }
  _setTree(value) { this._fps = value; for (const child of this.children) child._setTree(value); }
}
function makeRoot(options = {}) {
  const gb = { state: 0, playerBattlers: [], enemyBattlers: [], settlementWaitTime: 1000, playerControlEnabled: false };
  const action = { inAction: false };
  const root = { GameBattle: gb, GameBattleAction: action, timers: [], nextTimer: 1, cleared: [] };
  root.setInterval = (fn, ms) => { const id = root.nextTimer++; root.timers.push({ id, fn, ms }); return id; };
  root.clearInterval = (id) => { root.cleared.push(id); };
  const logs = [];
  const engine = core.createEngine({ root, mode: options.mode || 'native', log: (r) => logs.push(r), pollMs: 50, fs: options.fs, path: options.path, settingsFile: options.settingsFile });
  function battle(control = true, actionBusy = false) {
    gb.state = 2; gb.playerControlEnabled = control; action.inAction = actionBusy;
    const player = new Avatar('player', 20, [new Avatar('hair', 20), new Avatar('cape', 16)]);
    const enemy = new Avatar('enemy', 16);
    gb.playerBattlers = [{ avatar: player, oriFPS: 20, actor: { hp: 30 } }];
    gb.enemyBattlers = [{ avatar: enemy, oriFPS: 16, actor: { hp: 8 } }];
    return { player, enemy };
  }
  return { root, gb, action, engine, logs, battle };
}

test('native is a no-write baseline for settlement and every avatar part', () => {
  const h = makeRoot(); const { player, enemy } = h.battle();
  h.engine.start(); h.engine.tick();
  assert.equal(h.gb.settlementWaitTime, 1000);
  assert.equal(player.fps, 20); assert.deepEqual(player.children.map(c => c.fps), [20, 16]); assert.equal(enemy.fps, 16);
  assert.equal(h.engine.getState().stats.avatarsApplied, 0); assert.equal(h.engine.getState().stats.settlementApplied, 0);
  h.engine.dispose(); assert.deepEqual(h.root.cleared, [1]);
});

test('light mode owns only safe-boundary fps and settlement then restores native', () => {
  const h = makeRoot(); const { player, enemy } = h.battle(); h.engine.start();
  assert.equal(h.engine.setMode('light'), true);
  assert.equal(h.gb.settlementWaitTime, 800);
  assert.equal(player.fps, 30); assert.deepEqual(player.children.map(c => c.fps), [30, 30]);
  assert.ok(player.avatarList.every(p => p.fps === 30)); assert.equal(enemy.fps, 24);
  let s = h.engine.getState();
  assert.equal(s.settlement.original, 1000); assert.equal(s.settlement.written, 800); assert.equal(s.avatars.length, 2);
  assert.equal(s.stats.avatarsApplied, 2); assert.equal(s.avatars[0].parts, 3);
  assert.equal(h.engine.setMode('native'), true);
  assert.equal(h.gb.settlementWaitTime, 1000); assert.equal(player.fps, 20); assert.equal(enemy.fps, 16);
  assert.deepEqual(player.children.map(c => c.fps), [20, 16]); s = h.engine.getState();
  assert.equal(s.avatars.length, 0); assert.equal(s.stats.avatarsRestored, 2); assert.equal(s.stats.settlementRestored, 1);
  h.engine.dispose();
});

test('strong updates owned values and active mode changes round targets', () => {
  const h = makeRoot({ mode: 'low' }); assert.equal(h.engine.getMode(), 'native');
  const { player, enemy } = h.battle(); h.engine.start();
  assert.equal(h.engine.setMode('bogus'), false); assert.equal(h.engine.getMode(), 'native');
  h.engine.setMode('strong'); assert.equal(h.gb.settlementWaitTime, 500); assert.equal(player.fps, 40); assert.equal(enemy.fps, 32);
  assert.ok(player.children.every(c => c.fps === 40));
  h.engine.setMode('light'); assert.equal(h.gb.settlementWaitTime, 800); assert.equal(player.fps, 30); assert.equal(enemy.fps, 24);
  const s = h.engine.getState(); assert.equal(s.stats.avatarsApplied, 2); assert.equal(s.stats.avatarsUpdated, 2); assert.equal(s.stats.settlementUpdated, 1);
  h.engine.setMode('native'); assert.equal(player.fps, 20); assert.deepEqual(player.children.map(c => c.fps), [20, 16]); assert.equal(enemy.fps, 16);
});

test('avatar writes wait for safe idle boundary while native reset is deferred safely', () => {
  const h = makeRoot({ mode: 'light' }); const { player } = h.battle(false, false); h.engine.start();
  assert.equal(h.gb.settlementWaitTime, 800); assert.equal(player.fps, 20); assert.equal(h.engine.getState().avatars.length, 0);
  h.gb.playerControlEnabled = true; h.action.inAction = true; h.engine.tick(); assert.equal(player.fps, 20);
  h.action.inAction = false; h.engine.tick(); assert.equal(player.fps, 30);
  h.action.inAction = true; h.gb.playerControlEnabled = false; h.engine.setMode('native');
  assert.equal(h.gb.settlementWaitTime, 1000); assert.equal(player.fps, 30);
  h.engine.tick(); assert.equal(player.fps, 30); h.action.inAction = false; h.gb.playerControlEnabled = true; h.engine.tick(); assert.equal(player.fps, 20);
  h.engine.setMode('light'); h.engine.tick(); assert.equal(player.fps, 30);
  h.gb.state = 3; h.action.inAction = true; h.gb.playerControlEnabled = false; h.engine.tick();
  assert.equal(player.fps, 20); assert.deepEqual(player.children.map(c => c.fps), [20, 16]); assert.equal(h.engine.getState().avatars.length, 0);
});

test('settlement yields to pre-existing and later foreign values and never clobbers them', () => {
  let h = makeRoot({ mode: 'light' }); h.gb.settlementWaitTime = 1200; h.battle(); h.engine.start();
  assert.equal(h.gb.settlementWaitTime, 1200); assert.equal(h.engine.getState().settlement.yielded, true); assert.equal(h.engine.getState().stats.settlementApplied, 0);
  h.engine.setMode('native'); assert.equal(h.gb.settlementWaitTime, 1200);
  h = makeRoot({ mode: 'light' }); h.battle(); h.engine.start(); assert.equal(h.gb.settlementWaitTime, 800);
  h.gb.settlementWaitTime = 777; h.engine.tick(); assert.equal(h.gb.settlementWaitTime, 777); assert.equal(h.engine.getState().settlement.yielded, true);
  h.engine.setMode('strong'); assert.equal(h.gb.settlementWaitTime, 777); h.engine.setMode('native'); assert.equal(h.gb.settlementWaitTime, 777);
});

test('only avatars still at native oriFPS are adopted; modified or nonconforming ones are skipped', () => {
  const h = makeRoot({ mode: 'strong' }); const { player, enemy } = h.battle(); h.gb.enemyBattlers[0].oriFPS = 20; h.engine.start();
  assert.equal(player.fps, 40); assert.equal(enemy.fps, 16); const s = h.engine.getState();
  assert.equal(s.stats.avatarsApplied, 1); assert.ok(s.stats.avatarsSkipped >= 1); assert.equal(s.avatars.length, 1);
  const noOriginal = new Avatar('guest', 12); h.gb.enemyBattlers.push({ avatar: noOriginal }); h.engine.tick(); assert.equal(noOriginal.fps, 12);
  h.engine.dispose();
});

test('native reinitialising our top value can be re-applied without growing ownership or overwriting baseline', () => {
  const h = makeRoot({ mode: 'light' }); const { player } = h.battle(); h.engine.start(); assert.equal(player.fps, 30);
  player.fps = 20; assert.deepEqual(player.children.map(c => c.fps), [20, 20]); h.engine.tick();
  assert.equal(player.fps, 30); assert.ok(player.children.every(c => c.fps === 30)); let s = h.engine.getState();
  assert.equal(s.stats.avatarsApplied, 2); assert.equal(s.stats.avatarsReapplied, 1); assert.equal(s.avatars.length, 2);
  h.engine.setMode('native'); assert.equal(player.fps, 20); assert.deepEqual(player.children.map(c => c.fps), [20, 16]);
});

test('foreign top or child changes yield ownership and restoration preserves the foreign value', () => {
  let h = makeRoot({ mode: 'light' }); let pair = h.battle(); h.engine.start();
  pair.player.fps = 22; h.engine.setMode('strong'); assert.equal(pair.player.fps, 22); assert.equal(h.engine.getState().avatars[0].yielded, true);
  h.engine.setMode('native'); assert.equal(pair.player.fps, 22);
  h = makeRoot({ mode: 'light' }); pair = h.battle(); h.engine.start();
  pair.player.children[1]._fps = 19; h.engine.setMode('native');
  assert.equal(pair.player.fps, 20); assert.equal(pair.player.children[0].fps, 20); assert.equal(pair.player.children[1].fps, 19);
  assert.equal(h.engine.getState().avatars.length, 0);
});

test('a setter that fails to propagate is rolled back and recorded as skipped', () => {
  class Stubborn extends Avatar { get fps() { return this._fps; } set fps(v) { this._fps = v; } }
  const h = makeRoot({ mode: 'strong' }); h.gb.state = 2; h.gb.playerControlEnabled = true;
  const top = new Stubborn('stubborn', 20, [new Avatar('part', 20)]); h.gb.playerBattlers = [{ avatar: top, oriFPS: 20 }];
  h.engine.start(); assert.equal(top.fps, 20); assert.equal(top.children[0].fps, 20);
  assert.equal(h.engine.getState().avatars.length, 0); assert.equal(h.engine.getState().stats.avatarsApplied, 0);
  h.gb.settlementWaitTime = 500; assert.equal(h.engine.getState().settlement.written, 500); h.engine.dispose(); assert.equal(h.gb.settlementWaitTime, 1000);
});

test('settings persist atomically, reload correctly and invalid or unwritable files fall back without throwing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'witchpace-pace-')); try {
    const settingsFile = path.join(dir, 'state', 'settings.json');
    let engine = core.createEngine({ root: {}, fs, path, settingsFile }); assert.equal(engine.getMode(), 'native');
    engine.start(); engine.setMode('strong'); assert.deepEqual(JSON.parse(fs.readFileSync(settingsFile, 'utf8')), { version: 1, mode: 'strong' }); engine.dispose();
    engine = core.createEngine({ root: {}, fs, path, settingsFile }); assert.equal(engine.getMode(), 'strong'); engine.dispose();
    fs.writeFileSync(settingsFile, '{broken', 'utf8'); engine = core.createEngine({ root: {}, fs, path, settingsFile });
    assert.equal(engine.getMode(), 'native'); assert.match(engine.getState().settingsWarning, /读取失败/); engine.dispose();
    fs.writeFileSync(settingsFile, JSON.stringify({ version: 99, mode: 'light' })); engine = core.createEngine({ root: {}, fs, path, settingsFile }); assert.equal(engine.getMode(), 'native');
    const unwritable = engine.setMode('light'); assert.equal(unwritable, true); assert.equal(engine.getMode(), 'light');
    fs.rmSync(path.join(dir, 'state'), { recursive: true, force: true }); fs.writeFileSync(path.join(dir, 'state'), 'file blocking directory');
    engine = core.createEngine({ root: {}, fs, path, settingsFile }); assert.equal(engine.setMode('light'), true); assert.equal(engine.getState().lastSettingsWrite.ok, false); engine.dispose();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('compat guard gates writes, fail-closed disable stops new writes while restoring owns, and uninstall disposes cleanly', () => {
  const h = makeRoot({ mode: 'light' }); let engine = h.engine;
  const compat = compatModule.createCompat({ guard: (req) => ({ ok: engine.isGuardSafe(req.tag), reason: 'pace-test', revision: engine.guardRevision() }) });
  compat.defineCapability('battle.rhythm', { description: 'test' });
  compat.claim('battle.rhythm', { id: 'witchpace.profile', priority: 100, install(ctx) { engine.attachCompat(ctx); ctx.onCleanup(() => engine.restoreNow('compat-cleanup')); } });
  assert.equal(compat.enable().enabled, true); const pair = h.battle(); engine.start();
  assert.equal(h.gb.settlementWaitTime, 800); assert.equal(pair.player.fps, 30); assert.equal(compat.getState().activeClaims['battle.rhythm'], 'witchpace.profile');
  compat.disable();
  // Disabling the compatibility layer runs its cleanup: owned fields return native before the next write attempt.
  assert.equal(h.gb.settlementWaitTime, 1000); assert.equal(pair.player.fps, 20);
  engine.setMode('strong'); assert.equal(h.gb.settlementWaitTime, 1000); assert.equal(pair.player.fps, 20); assert.ok(engine.getState().stats.guardRejected > 0);
  compat.enable(); assert.equal(engine.setMode('strong'), true); assert.equal(h.gb.settlementWaitTime, 500); assert.equal(pair.player.fps, 40);
  assert.equal(engine.setMode('native'), true); assert.equal(h.gb.settlementWaitTime, 1000); assert.equal(pair.player.fps, 20); engine.dispose(); compat.uninstall();
  assert.equal(compat.getState().uninstalled, true); assert.equal(engine.getState().disposed, true);
});

test('dispose is idempotent, restores active properties immediately and removes the poll timer', () => {
  const h = makeRoot({ mode: 'strong' }); const { player } = h.battle(); h.engine.start(); h.action.inAction = true; h.gb.playerControlEnabled = false;
  const first = h.engine.dispose(); assert.equal(first.disposed, true); assert.equal(h.gb.settlementWaitTime, 1000); assert.equal(player.fps, 20); assert.deepEqual(h.root.cleared, [1]);
  const restored = first.stats.avatarsRestored; h.action.inAction = false; h.engine.tick(); const second = h.engine.dispose(); assert.equal(second.stats.avatarsRestored, restored); assert.deepEqual(h.root.cleared, [1]);
  assert.equal(h.engine.setMode('light'), false);
});