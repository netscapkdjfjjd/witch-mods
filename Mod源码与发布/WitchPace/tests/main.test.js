'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Compat = require('../src/compat.js');
const Pace = require('../src/pace.js');
const Main = require('../src/main.js');

class Avatar {
  constructor(name, fps, children = []) { this.name = name; this._fps = fps; this.children = children; this.avatarList = [this, ...children]; this.destroyed = false; }
  get fps() { return this._fps; }
  set fps(v) { v = Math.max(1, Math.floor(v)); if (v === this._fps) return; this._apply(v); }
  _apply(v) { this._fps = v; for (const c of this.children) c._apply(v); }
}
function fakeWindow() {
  const gb = { state: 0, playerBattlers: [], enemyBattlers: [], settlementWaitTime: 1000, playerControlEnabled: false };
  const root = { GameBattle: gb, GameBattleAction: { inAction: false }, nextTimer: 1, timers: new Map() };
  root.setInterval = (fn, ms) => { const id = root.nextTimer++; root.timers.set(id, { fn, ms }); return id; };
  root.clearInterval = (id) => root.timers.delete(id);
  root.setTimeout = (fn, ms) => setTimeout(fn, ms); root.clearTimeout = (id) => clearTimeout(id);
  function enterBattle() {
    const top = new Avatar('魔法师', 20, [new Avatar('头发', 20), new Avatar('披风', 16)]);
    const enemy = new Avatar('史莱姆', 16);
    gb.state = 2; gb.playerControlEnabled = true; root.GameBattleAction.inAction = false;
    gb.playerBattlers = [{ avatar: top, oriFPS: 20 }]; gb.enemyBattlers = [{ avatar: enemy, oriFPS: 16 }]; return { top, enemy };
  }
  return { root, gb, enterBattle };
}
function stubUI() {
  const calls = { created: 0, started: 0, disposed: 0 }; let options = null; let disposed = false;
  const api = { version: 'stub', createNativeUI(o) { calls.created++; options = o; return { start() { calls.started++; return true; }, dispose() { if (!disposed) { disposed = true; calls.disposed++; } return {}; }, getState() { return { mounted: false, value: options.getValue(), disposed }; } }; } };
  return { api, calls, options: () => options };
}
test('main wires engine, cooperative compatibility slot and native settings row without WitchQoL', (t) => {
  const gameRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'witchpace-main-')); t.after(() => fs.rmSync(gameRoot, { recursive: true, force: true }));
  const w = fakeWindow(), stub = stubUI();
  const runtime = Main.createRuntime({ root: w.root, modules: { Compat, NativeUI: stub.api, Pace }, gameRoot });
  assert.equal(runtime.version, '0.2.0'); assert.equal(w.root.WitchPace.version, '0.2.0'); assert.equal(w.root.__WitchPaceBootedV1, runtime);
  assert.equal(stub.calls.started, 1); assert.equal(stub.options().title, '出牌节奏');
  assert.deepEqual(stub.options().modes.map(m => m.value + ':' + m.label), ['native:原生', 'light:轻快', 'strong:明快']);
  assert.equal(stub.options().getValue(), 'native'); assert.equal(w.root.timers.size, 1);
  assert.equal(runtime.compat().getState().activeClaims['battle.rhythm'], 'witchpace.profile');
  const pair = w.enterBattle(); assert.equal(w.gb.settlementWaitTime, 1000); assert.equal(pair.top.fps, 20);
  assert.equal(stub.options().onChange('light'), true);
  assert.equal(w.root.WitchPace.getMode(), 'light'); assert.equal(w.gb.settlementWaitTime, 800); assert.equal(pair.top.fps, 30); assert.ok(pair.top.children.every(c => c.fps === 30)); assert.equal(pair.enemy.fps, 24);
  const stateFile = path.join(gameRoot, 'witchpace', 'settings.json'); assert.deepEqual(JSON.parse(fs.readFileSync(stateFile, 'utf8')), { version: 1, mode: 'light' });
  const log = fs.readFileSync(path.join(gameRoot, 'witchpace', 'runtime.log'), 'utf8');
  for (const token of ['WitchPace.loaded', 'engine.started', 'settlement.applied', 'avatar.applied', 'mode.changed']) assert.match(log, new RegExp(token.replace('.', '\\.')));
  const onDisk = runtime.getState(); assert.equal(onDisk.compatibility.guard.errors, 0); assert.equal(onDisk.engine.activeBattle, true); assert.equal(onDisk.engine.stats.fieldErrors, 0);
  runtime.dispose(); assert.equal(stub.calls.disposed, 1); assert.equal(w.root.WitchPace, undefined); assert.equal(w.root.__WitchPaceBootedV1, undefined);
  assert.equal(w.gb.settlementWaitTime, 1000); assert.equal(pair.top.fps, 20); assert.equal(pair.enemy.fps, 16); assert.deepEqual(pair.top.children.map(c => c.fps), [20, 16]); assert.equal(w.root.timers.size, 0);
});

test('a fresh runtime reloads persisted light mode and re-adopts only native-baseline values', () => {
  const gameRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'witchpace-main-reload-')); try {
    fs.mkdirSync(path.join(gameRoot, 'witchpace'), { recursive: true }); fs.writeFileSync(path.join(gameRoot, 'witchpace', 'settings.json'), JSON.stringify({ version: 1, mode: 'light' }));
    const w = fakeWindow(), stub = stubUI(); const runtime = Main.createRuntime({ root: w.root, modules: { Compat, NativeUI: stub.api, Pace }, gameRoot });
    const pair = w.enterBattle(); runtime.tick();
    assert.equal(runtime.getState().mode, 'light'); assert.equal(w.gb.settlementWaitTime, 800); assert.equal(pair.top.fps, 30);
    // Simulate a foreign mod having changed only the top before startup: it must remain untouched.

    runtime.dispose(); pair.top._fps = 22;
    const again = Main.createRuntime({ root: w.root, modules: { Compat, NativeUI: stub.api, Pace }, gameRoot });
    again.tick(); assert.equal(again.getState().mode, 'light'); assert.equal(w.gb.settlementWaitTime, 800); assert.equal(pair.top.fps, 22); assert.equal(pair.enemy.fps, 24);
    assert.equal(again.setMode('native'), true); assert.equal(pair.top.fps, 22); assert.equal(pair.enemy.fps, 16); again.dispose();
  } finally { fs.rmSync(gameRoot, { recursive: true, force: true }); }
});