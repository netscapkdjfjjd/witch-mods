'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const cwd = path.resolve(__dirname, '..');
const bundlePath = path.join(cwd, 'release', 'WitchTacticalInfo', 'script.js');
const bundle = fs.readFileSync(bundlePath, 'utf8');
const info = JSON.parse(fs.readFileSync(path.join(cwd, 'release', 'build-info.json'), 'utf8'));
const { FakeDocument, byClass, allByClass } = require('./helpers/fake-dom.cjs');

test('release is the current, small, standalone build with a recorded hash', function () {
  assert.equal(info.name, 'WitchTacticalInfo'); assert.equal(info.version, '0.1.0');
  assert.equal(info.bytes, Buffer.byteLength(bundle));
  assert.equal(info.sha256, crypto.createHash('sha256').update(bundle).digest('hex'));
  assert.ok(info.bytes < 100000, 'no native images/fonts should be bundled');
  assert.doesNotThrow(function () { new vm.Script(bundle, { filename: 'WitchTacticalInfo/script.js' }); });
  assert.match(bundle, /WitchTacticalInfo v0\.1\.0 \| standalone optional rules reference/);
  assert.deepEqual(Array.from(new Set(Array.from(bundle.matchAll(/require\(['"]([^'"]+)['"]\)/g), function (m) { return m[1]; }))).sort(), ['fs', 'path']);
});

test('bundle source audit: no sibling-mod references, game hooks, network, storage, RNG or file writes', function () {
  const forbidden = [
    'WitchPace', 'WitchQoL', 'WitchPaceCompat', 'GameBattleAction', 'calculationHitResult',
    'playerBattlers', 'enemyBattlers', 'enemyIntent', 'playerControlEnabled', 'battleCommand',
    'Math.random', 'localStorage', 'sessionStorage', 'indexedDB', 'XMLHttpRequest', 'fetch(',
    'WebSocket', 'writeFile', 'appendFile', 'createWriteStream', 'renameSync', 'unlinkSync',
    'mkdirSync', 'mkdir(', 'child_process', 'eval(', 'new Function', 'saveGame', 'writeSave', 'setStorage'
  ];
  for (const token of forbidden) assert.ok(!bundle.includes(token), 'forbidden bundle token: ' + token);
  const gameMentions = Array.from(bundle.matchAll(/GameBattle/g), function (m) { return m.index; });
  assert.equal(gameMentions.length, 1, 'expected exactly one GameBattle mention: the documented state read');
  for (const at of gameMentions) {
    const tail = bundle.slice(at);
    assert.match(tail, /^GameBattle(?:;|\b[^.])/, 'unexpected GameBattle member access at ' + at + ' in ' + JSON.stringify(tail.slice(0, 80)));
  }
  assert.match(bundle, /root\.GameBattle;\s*return !!\(battle && battle\.state === 2\);/);
  assert.ok(!/GameBattle\s*\[/.test(bundle));
  assert.doesNotMatch(bundle, /D:[\\/]360|steamapps|witch-qol|witch-pace/);
  assert.match(bundle, /readFileSync/); assert.doesNotMatch(bundle, /writeFileSync|appendFileSync/);
});

test('compiled script boots in a VM with only fs/path requires, then toggles and disposes cleanly', function () {
  const doc = new FakeDocument();
  const errors = [], created = [], cleared = [];
  const sandbox = {
    document: doc, console: { error: function () { errors.push(Array.from(arguments)); } },
    GameBattle: { state: 0 }, process: { cwd: function () { return path.join(cwd, '__no_game_installed_here__'); } },
    setInterval: function (fn, ms) { const id = 'vm-timer-' + (created.length + 1); created.push({ id: id, fn: fn, ms: ms }); return id; },
    clearInterval: function (id) { cleared.push(id); }, require: require
  };
  sandbox.window = sandbox; sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(bundle, sandbox, { filename: 'WitchTacticalInfo/script.js', timeout: 5000 });
  assert.deepEqual(errors, []);
  const runtime = sandbox.WitchTacticalInfo;
  assert.ok(runtime); assert.equal(runtime.version, '0.1.0'); assert.ok(Object.isFrozen(runtime));
  assert.equal(sandbox.__WitchTacticalInfoBootedV1, runtime);
  assert.equal(created.length, 1); assert.equal(created[0].ms, 200);
  function snapshot() { return JSON.parse(JSON.stringify(runtime.getState())); }
  let state = snapshot();
  assert.equal(state.mounted, true); assert.equal(state.shadow, true); assert.equal(state.battleVisible, false); assert.equal(state.open, false);
  assert.deepEqual(state.fonts, { bold: false, body: false }); assert.equal(state.errorCount, 0); assert.equal(state.gameplayChanges, false);
  assert.equal(doc.body.children.length, 1); const host = doc.body.children[0];
  assert.equal(host.style.display, 'none');
  // A poll with no active battle leaves it hidden.
  created[0].fn(); assert.equal(host.style.display, 'none');
  sandbox.GameBattle.state = 2; created[0].fn();
  assert.equal(host.style.display, 'block'); assert.equal(host.getAttribute('aria-hidden'), 'false');
  const shadow = host.shadowRoot, panel = byClass(shadow, 'wti-panel'), toggle = byClass(shadow, 'wti-toggle');
  assert.equal(panel.hidden, true);
  runtime.toggle(); assert.equal(snapshot().open, true); assert.equal(panel.hidden, false);
  const inputs = allByClass(shadow, 'wti-input'), output = byClass(shadow, 'wti-output');
  inputs[0].value = '1'; inputs[0].dispatch('input'); inputs[1].value = '4'; inputs[1].dispatch('input');
  assert.equal(output.textContent, '1 < 4：对手更高。看上面第 2 条。');
  assert.deepEqual(snapshot().manual, { mine: 1, enemy: 4, relation: 'low' });
  runtime.dispose();
  assert.equal(runtime.getState().phase, 'disposed'); assert.equal(host.parentNode, null); assert.equal(doc.body.children.length, 0);
  assert.deepEqual(cleared, ['vm-timer-1']); assert.equal(sandbox.WitchTacticalInfo, undefined); assert.equal(sandbox.__WitchTacticalInfoBootedV1, undefined);
  assert.deepEqual(errors, []);
});
