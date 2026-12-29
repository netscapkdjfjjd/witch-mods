'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Rules = require('../src/rules.js');
const Style = require('../src/style.js');
const Guide = require('../src/guide.js');
const { FakeDocument, byClass, allByClass, byTag } = require('./helpers/fake-dom.cjs');

function setup(extra) {
  const doc = new FakeDocument();
  const root = { document: doc, GameBattle: { state: 0 } };
  const options = Object.assign({ root: root, fonts: null, rules: Rules, style: Style, pollMs: 0 }, extra || {});
  const runtime = Guide.createGuide(options);
  runtime.start();
  const host = doc.body.children[0];
  const shadow = host.shadowRoot;
  const toggle = byClass(shadow, 'wti-toggle');
  const panel = byClass(shadow, 'wti-panel');
  const close = byClass(shadow, 'wti-x');
  const clear = byClass(shadow, 'wti-clear');
  const output = byClass(shadow, 'wti-output');
  const inputs = allByClass(shadow, 'wti-input');
  return { doc: doc, root: root, runtime: runtime, host: host, shadow: shadow, toggle: toggle, panel: panel, close: close, clear: clear, output: output, mine: inputs[0], enemy: inputs[1] };
}
function enterBattle(env) { env.root.GameBattle.state = 2; env.runtime.tick(); }
function enterManual(env, mine, enemy) { env.mine.value = mine; env.mine.dispatch('input'); env.enemy.value = enemy; env.enemy.dispatch('input'); }

test('mounts one closed, private host using CSS fallback when fonts are absent', function () {
  const env = setup();
  assert.equal(env.doc.body.children.length, 1);
  assert.equal(env.host.id, Guide.ROOT_ID);
  assert.equal(env.host.parentNode, env.doc.body);
  assert.ok(env.host.shadowRoot);
  assert.equal(env.panel.id, Guide.PANEL_ID);
  assert.equal(env.host.style.pointerEvents, 'none');
  assert.equal(env.host.style.display, 'none');
  assert.equal(env.host.getAttribute('aria-hidden'), 'true');
  assert.equal(env.panel.hidden, true);
  assert.equal(env.toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(env.toggle.textContent, '? 骰点速查');
  const styleText = env.shadow.children[0].textContent;
  assert.match(styleText, /\.wti-panel/);
  assert.doesNotMatch(styleText, /@font-face/);
  const state = env.runtime.getState();
  assert.equal(state.mounted, true); assert.equal(state.shadow, true); assert.equal(state.battleVisible, false); assert.equal(state.open, false);
  assert.equal(state.writesSave, false); assert.equal(state.hooksGameMethods, false); assert.equal(state.errorCount, 0);
  assert.equal(env.root.WitchPace, undefined); assert.equal(env.root.WitchQoL, undefined);
});

test('is hidden outside an active battle and follows only original state === 2', function () {
  const env = setup();
  for (const value of [0, 1, 3, undefined, null, '2']) {
    env.root.GameBattle.state = value; env.runtime.tick();
    assert.equal(env.host.style.display, 'none', 'state ' + String(value));
    env.toggle.click();
    assert.equal(env.runtime.getState().open, false);
  }
  env.root.GameBattle.state = 2; env.runtime.tick();
  assert.equal(env.host.style.display, 'block'); assert.equal(env.host.getAttribute('aria-hidden'), 'false');
  assert.equal(env.panel.hidden, true);
  delete env.root.GameBattle; env.runtime.tick();
  assert.equal(env.host.style.display, 'none'); assert.equal(env.runtime.getState().errorCount, 0);
});

test('renders the public guide, disagreements, boundary notes and manual-only wording', function () {
  const env = setup();
  enterBattle(env); env.toggle.click();
  const text = env.panel.textContent;
  for (const phrase of ['骰点速查', '玩家攻略速记 / 非官方', '只解释规则，不替你出牌', '我 > 敌', '我 < 敌', '我 = 敌', '同色攻击', '单方面攻击', '闪避看的是更低的点数', '异色攻击', '抢伤害', '会互相抵消', '无法闪避', '也有玩家称同点时对方先攻', '不是官方规则表', '被诅咒遮住的敌方意图，本速查不读取、不揭开', '手动试算', '不是实时读数', '清空']) {
    assert.ok(text.includes(phrase), 'missing copy: ' + phrase);
  }
  assert.equal(byTag(env.panel, 'li').length, 3);
  assert.equal(byTag(env.panel, 'h2')[0].textContent, '骰点速查');
  assert.equal(env.output.textContent, Rules.RULES.calc.empty);
  assert.equal(env.output.getAttribute('aria-live'), 'polite');
  assert.equal(env.output.getAttribute('data-state'), 'hint');
  assert.equal(env.mine.value, ''); assert.equal(env.enemy.value, '');
  assert.equal(env.mine.getAttribute('inputmode'), 'numeric');
  assert.match(env.mine.getAttribute('aria-label'), /不是实时读数/);
  assert.equal(env.panel.getAttribute('aria-modal'), 'false');
});

test('open/close is user-controlled, idempotent and clears stale manual values', function () {
  const env = setup(); enterBattle(env);
  assert.equal(env.host.style.display, 'block'); assert.equal(env.panel.hidden, true);
  env.toggle.click();
  assert.equal(env.runtime.getState().open, true); assert.equal(env.panel.hidden, false); assert.equal(env.toggle.getAttribute('aria-expanded'), 'true');
  env.runtime.open(); assert.equal(env.runtime.getState().open, true);
  enterManual(env, '4', '2');
  assert.equal(env.output.textContent, '4 > 2：我更高。看上面第 1 条。');
  assert.deepEqual(env.runtime.getState().manual, { mine: 4, enemy: 2, relation: 'high' });
  env.toggle.click();
  assert.equal(env.runtime.getState().open, false); assert.equal(env.panel.hidden, true); assert.equal(env.toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(env.mine.value, ''); assert.equal(env.enemy.value, ''); assert.equal(env.output.textContent, Rules.RULES.calc.empty);
  assert.deepEqual(env.runtime.getState().manual, { mine: null, enemy: null, relation: null });
  env.toggle.click();
  assert.equal(env.mine.value, ''); assert.equal(env.enemy.value, ''); assert.equal(env.output.textContent, Rules.RULES.calc.empty);
  env.close.click();
  assert.equal(env.runtime.getState().open, false); assert.equal(env.doc.activeElement, env.toggle);
});

test('Escape closes only while open and restores focus; ordinary keys pass through untouched', function () {
  const env = setup(); enterBattle(env); env.toggle.click();
  env.enemy.value = '2'; env.enemy.dispatch('input');
  const ordinary = env.enemy.dispatch('keydown', { key: 'ArrowUp' });
  assert.equal(ordinary.defaultPrevented, false); assert.equal(ordinary.propagationStopped, false); assert.equal(env.runtime.getState().open, true);
  const esc = env.enemy.dispatch('keydown', { key: 'Escape' });
  assert.equal(esc.defaultPrevented, true); assert.equal(esc.propagationStopped, true); assert.equal(env.runtime.getState().open, false);
  assert.equal(env.panel.hidden, true); assert.equal(env.doc.activeElement, env.toggle); assert.equal(env.enemy.value, '');
  const closedAgain = env.host.dispatch('keydown', { key: 'Escape' });
  assert.equal(closedAgain.defaultPrevented, false);
});

test('manual calculator covers >, <, =, partial and invalid input without guessing', function () {
  const env = setup(); enterBattle(env); env.toggle.click();
  env.mine.value = '4'; env.mine.dispatch('input');
  assert.equal(env.output.textContent, Rules.RULES.calc.empty); assert.deepEqual(env.runtime.getState().manual, { mine: null, enemy: null, relation: null });
  env.enemy.value = '2'; env.enemy.dispatch('input');
  assert.equal(env.output.textContent, '4 > 2：我更高。看上面第 1 条。'); assert.equal(env.output.getAttribute('data-state'), 'ready');
  enterManual(env, '2', '5');
  assert.equal(env.output.textContent, '2 < 5：对手更高。看上面第 2 条。'); assert.deepEqual(env.runtime.getState().manual, { mine: 2, enemy: 5, relation: 'low' });
  enterManual(env, '3', '3');
  assert.equal(env.output.textContent, '3 = 3：点数相同。看上面第 3 条。'); assert.deepEqual(env.runtime.getState().manual, { mine: 3, enemy: 3, relation: 'equal' });
  for (const bad of ['2.5', 'abc', '1e2', '3d6']) {
    enterManual(env, bad, '3');
    assert.equal(env.output.textContent, Rules.RULES.calc.invalid, 'bad mine ' + bad);
    assert.equal(env.output.getAttribute('data-state'), 'invalid');
    assert.deepEqual(env.runtime.getState().manual, { mine: null, enemy: null, relation: null });
  }
  enterManual(env, '6', '2.5'); assert.equal(env.output.textContent, Rules.RULES.calc.invalid);
  enterManual(env, '6', '2'); assert.equal(env.output.getAttribute('data-state'), 'ready');
  env.clear.click();
  assert.equal(env.mine.value, ''); assert.equal(env.enemy.value, ''); assert.equal(env.output.textContent, Rules.RULES.calc.empty);
  assert.equal(env.runtime.getState().open, true);
});

test('battle exit hides immediately, closes the panel and wipes the scratchpad', function () {
  const env = setup(); enterBattle(env); env.toggle.click(); enterManual(env, '5', '1');
  assert.equal(env.output.getAttribute('data-state'), 'ready');
  env.root.GameBattle.state = 3; env.runtime.tick();
  const state = env.runtime.getState();
  assert.equal(state.battleVisible, false); assert.equal(state.open, false); assert.equal(env.panel.hidden, true);
  assert.equal(env.host.style.display, 'none'); assert.equal(env.mine.value, ''); assert.equal(env.enemy.value, '');
  assert.equal(env.output.textContent, Rules.RULES.calc.empty);
  env.toggle.click(); assert.equal(env.runtime.getState().open, false);
  env.root.GameBattle.state = 2; env.runtime.tick();
  assert.equal(env.runtime.getState().open, false, 'a new active battle starts closed');
  assert.equal(env.output.textContent, Rules.RULES.calc.empty);
});

test('game state is read-only: only the original state property is even accessed', function () {
  const doc = new FakeDocument();
  const reads = [];
  const target = { state: 2, intent: 'SECRET_INTENT', enemyBattlers: [{ dice: 9 }], playerControlEnabled: true };
  const guarded = new Proxy(target, {
    get: function (obj, prop) { reads.push(String(prop)); return Reflect.get(obj, prop); },
    set: function () { throw new Error('mod attempted a forbidden game write'); },
    ownKeys: function () { throw new Error('mod enumerated game state'); }
  });
  const root = { document: doc, GameBattle: guarded };
  const runtime = Guide.createGuide({ root: root, fonts: null, rules: Rules, style: Style, pollMs: 0 });
  runtime.start(); runtime.start(); runtime.toggle(); runtime.open(); runtime.tick();
  const shadow = doc.body.children[0].shadowRoot;
  const inputs = allByClass(shadow, 'wti-input');
  inputs[0].value = '7'; inputs[0].dispatch('input'); inputs[1].value = '42'; inputs[1].dispatch('input');
  runtime.toggle(); runtime.tick(); runtime.dispose(); runtime.tick(); runtime.dispose();
  assert.ok(reads.length > 0);
  assert.ok(reads.every(function (p) { return p === 'state'; }), 'unexpected property reads: ' + Array.from(new Set(reads)).join(','));
  assert.equal(root.GameBattle, guarded);
  assert.equal(target.intent, 'SECRET_INTENT');
});

test('owns exactly one polling timer and releases it on dispose', function () {
  const doc = new FakeDocument();
  const created = [];
  const cleared = [];
  const timers = { setInterval: function (fn, ms) { const id = 'wti-timer-' + (created.length + 1); created.push({ id: id, fn: fn, ms: ms }); return id; }, clearInterval: function (id) { cleared.push(id); } };
  const root = { document: doc, GameBattle: { state: 0 } };
  const runtime = Guide.createGuide({ root: root, fonts: null, rules: Rules, style: Style, pollMs: 37, timers: timers });
  assert.equal(runtime.start(), true); assert.equal(runtime.start(), true);
  assert.equal(created.length, 1); assert.equal(created[0].ms, 37);
  created[0].fn(); assert.equal(runtime.getState().battleVisible, false);
  root.GameBattle.state = 2; created[0].fn(); assert.equal(runtime.getState().battleVisible, true);
  runtime.dispose(); assert.deepEqual(cleared, [created[0].id]); assert.equal(runtime.getState().phase, 'disposed');
  runtime.dispose(); runtime.tick(); runtime.start(); created[0].fn(); assert.deepEqual(cleared, [created[0].id]); assert.equal(created.length, 1);
  assert.equal(doc.body.children.length, 0);
});

test('waits for a document without errors and recovers when the host document arrives', function () {
  const root = { GameBattle: { state: 2 } };
  const runtime = Guide.createGuide({ root: root, fonts: null, rules: Rules, style: Style, pollMs: 0 });
  runtime.start(); runtime.toggle();
  assert.equal(runtime.getState().phase, 'waiting'); assert.equal(runtime.getState().mounted, false); assert.equal(runtime.getState().open, false); assert.equal(runtime.getState().errorCount, 0);
  const doc = new FakeDocument(); root.document = doc; runtime.tick();
  assert.equal(runtime.getState().mounted, true); assert.equal(doc.body.children[0].style.display, 'block'); assert.equal(runtime.getState().errorCount, 0);
  runtime.dispose(); assert.equal(runtime.getState().disposed, true); assert.equal(doc.body.children.length, 0);
});

test('a throwing host getter cannot escape the overlay or be retried by writing to the game', function () {
  const doc = new FakeDocument();
  const root = { document: doc };
  Object.defineProperty(root, 'GameBattle', { get: function () { throw new Error('host reading is unavailable'); } });
  const runtime = Guide.createGuide({ root: root, fonts: null, rules: Rules, style: Style, pollMs: 0 });
  assert.doesNotThrow(function () { runtime.start(); runtime.toggle(); runtime.tick(); runtime.dispose(); });
  const state = runtime.getState();
  assert.equal(state.disposed, true); assert.equal(state.open, false); assert.ok(state.errorCount >= 1); assert.match(state.lastError.message, /unavailable/);
  assert.equal(doc.body.children.length, 0);
});
