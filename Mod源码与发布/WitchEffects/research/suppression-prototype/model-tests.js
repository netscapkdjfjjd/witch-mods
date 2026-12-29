'use strict';
// HISTORICAL PHASE-1 RESEARCH HARNESS — not the current Mod test suite.
// These 18 tests assume the native numeric popup makes only three direct
// Math.random draws. Phase-2 static evidence disproves that assumption:
// GameUI.load(..., true) constructs UIBase, whose getRandID() draws too.
// The harness is retained only to reproduce the original limited model.
// Run from this directory: node model-tests.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const lib = require('./witch-effects.js');
const BUNDLE = path.join(__dirname, 'witch-effects.bundle.js');
const bundleCode = fs.readFileSync(BUNDLE, 'utf8');

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// ---- A small host-side mirror of the statically recovered native routine. ----
// It is NOT the shipped game. It lets us compare an untouched baseline with
// the modded path using identical events and a seeded Math.random.
function makeEnvironment(seed, startTime) {
  let rngState = seed >>> 0;
  const math = Object.create(Math);
  math.random = function () {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    rec.rngDraws++;
    return rngState / 4294967296;
  };
  const clock = { t: startTime || 0 };
  const rec = {
    rngDraws: 0, loads: [], added: [], anims: [], texts: [], nativeReturns: []
  };
  let serial = 0;
  const GameUI = {
    load(uiID, flag) {
      rec.loads.push({ uiID, flag });
      return { serial: ++serial, uiID, x: 100, y: 200, damage: { text: null }, targetUI: null };
    }
  };
  const GameBattle = {
    battleUI: {
      children: [],
      addChild(ui) { rec.added.push(ui); this.children.push(ui); }
    }
  };
  class GCAnimation {
    constructor() { this.id = null; this.target = null; this.completed = null; this.played = false; }
    once(eventName, callback) { if (eventName === 'animationCompleted') this.completed = callback; }
    play() { this.played = true; rec.anims.push(this); }
  }
  function nativeShowDamage(targetBattler, damageType, damage, isCrit, onFin) {
    damage = Math.floor(damage);
    let uiID;
    switch (damageType) {
      case -2: uiID = 0; break;
      case -1: uiID = 1041; break;
      default: uiID = 1042 + damageType; break;
    }
    if (uiID !== 0) {
      const ui = GameUI.load(uiID, true);
      // Explicit randomPos(): Y first, then X, only when uiID != 0.
      const randomNumY = Math.floor(math.random() * 201) - 100;
      const randomNumX = Math.floor(math.random() * 101) - 50;
      ui.x += randomNumX; ui.y += randomNumY;
      GameBattle.battleUI.addChild(ui);
      if (damageType >= 0) {
        ui.damage.text = (damage > 0 ? '+' : '') + damage;
        rec.texts.push(ui.damage.text);
      }
      const ani = new GCAnimation();
      ani.target = ui;
      ani.once('animationCompleted', function () { /* native disposal is visual only */ });
      // Recovered GCAnimation 'id' setter: _loadIDRD = Math.random(); loadData(...).
      ani.loadIDRD = math.random();
      ani.id = isCrit ? 1015 : 1014;
      ani.play();
    }
    if (onFin) onFin.run();
    rec.nativeReturns.push(undefined);
    return undefined;
  }
  return {
    math, clock, rec, nativeShowDamage,
    globals: {
      Math: math, Date: { now() { return clock.t; } },
      GameBattleAction: { showDamage: nativeShowDamage }, GameUI, GameBattle, GCAnimation
    }
  };
}

function makeVm(env) {
  const ctx = vm.createContext(Object.assign({}, env.globals));
  vm.runInContext(bundleCode, ctx, { filename: 'WitchEffects/script.js' });
  return ctx;
}

function callbackRecorder() {
  return { runs: 0, run() { this.runs++; } };
}

function plain(value) { return JSON.parse(JSON.stringify(value)); }

function runEvents(env, api, events) {
  const outputs = [];
  for (const ev of events) {
    env.clock.t = ev.t;
    const cb = callbackRecorder();
    const target = ev.target;
    const debt = target.__debt || 0; // set only by test, never by mod
    const result = env.globals.GameBattleAction.showDamage(target, ev.type, ev.damage, ev.crit, cb);
    assert.equal(cb.runs, 1, 'onFin must run synchronously exactly once');
    assert.equal(target.__debt || 0, debt, 'target object must not be annotated');
    outputs.push({ result, runs: cb.runs });
  }
  return outputs;
}

// -------------------------------- core tests --------------------------------
test('defaults: cautious gentle mode, immutable preset output', () => {
  const core = lib.createCore({ now: () => 0 });
  const s = core.getState();
  assert.equal(s.mode, 'gentle');
  assert.deepEqual(s.config, { label: '轻度', enabled: true, windowMs: 600, maxPerTarget: 4, maxGlobal: 12, keepCrit: true });
  assert.equal(s.enabled, true);
  s.config.maxGlobal = 999; // returned copy cannot reconfigure the core
  assert.equal(core.getState().config.maxGlobal, 12);
});

test('per-target sliding window suppresses the third burst, expires at exact boundary', () => {
  let now = 1000;
  const core = lib.createCore({ mode: 'balanced', now: () => now });
  const A = {}, B = {};
  assert.equal(core.classify(A, 0, false).suppress, false);
  assert.equal(core.classify(A, 0, false).suppress, false);
  assert.deepEqual(core.classify(A, 0, false), { suppress: true, reason: 'target-burst' });
  assert.equal(core.classify(B, 0, false).suppress, false);
  now = 1799;
  assert.equal(core.classify(A, 0, false).reason, 'target-burst');
  now = 1800; // 1800 - 1000 >= 800: both old samples expired
  assert.equal(core.classify(A, 0, false).reason, 'within-budget');
  assert.equal(core.classify(A, 0, false).reason, 'within-budget');
  assert.equal(core.classify(A, 0, false).reason, 'target-burst');
  const s = core.getState().stats;
  assert.equal(s.calls, 8);
  assert.equal(s.allowed, 5);
  assert.equal(s.suppressed, 3);
  assert.equal(s.suppressedByTarget, 3);
  assert.equal(s.suppressedByGlobal, 0);
});

test('global sliding window caps distinct targets; crits stay exempt and consume nothing', () => {
  let now = 0;
  const core = lib.createCore({ mode: 'balanced', now: () => now });
  const objects = [];
  for (let i = 0; i < 6; i++) { objects.push({}); assert.equal(core.classify(objects[i], 1, false).reason, 'within-budget'); }
  const G = {};
  assert.deepEqual(core.classify(G, 1, false), { suppress: true, reason: 'global-burst' });
  assert.equal(core.classify(G, 1, true).reason, 'critical-exempt');
  assert.equal(core.classify(objects[0], 2, true).reason, 'critical-exempt');
  now = 799; assert.equal(core.classify(G, 0, false).reason, 'global-burst');
  now = 800; assert.equal(core.classify(G, 0, false).reason, 'within-budget');
  const s = core.getState().stats;
  assert.equal(s.allowedCrit, 2);
  assert.equal(s.allowed, 7);
  assert.equal(s.suppressedByGlobal, 2);
  assert.equal(s.calls, 11);
});

test('strict mode: even one normal hit per target/window; critical readout still shown', () => {
  let now = 50;
  const core = lib.createCore({ mode: 'strict', now: () => now });
  const A = {};
  for (let i = 0; i < 5; i++) assert.equal(core.classify(A, 0, true).reason, 'critical-exempt');
  assert.equal(core.classify(A, 3, false).reason, 'within-budget'); // healing number is numeric popup type 3
  assert.equal(core.classify(A, 3, false).reason, 'target-burst');
  assert.equal(core.classify(A, 4, true).reason, 'critical-exempt');
  now += 1199; assert.equal(core.classify(A, 0, false).reason, 'target-burst');
  now += 1; assert.equal(core.classify(A, 0, false).reason, 'within-budget');
  assert.equal(core.getState().stats.allowedCrit, 6);
});

test('native mode passes every eligible popup; resetStats clears windows and counters', () => {
  let now = 0;
  const core = lib.createCore({ mode: 'strict', now: () => now });
  const A = {}, B = {}, C = {}, D = {};
  for (const t of [A, B, C]) assert.equal(core.classify(t, 0, false).reason, 'within-budget');
  assert.equal(core.classify(D, 0, false).reason, 'global-burst');
  assert.equal(core.setMode('does-not-exist'), false);
  assert.equal(core.getState().mode, 'strict');
  assert.equal(core.setMode('native'), true);
  for (let i = 0; i < 10; i++) assert.equal(core.classify(A, 0, false).reason, 'mode-native');
  let s = core.getState().stats;
  assert.equal(s.bypassMode, 10);
  assert.equal(s.suppressed, 1);
  assert.equal(core.getState().recentGlobal, 0);
  core.resetStats();
  s = core.getState().stats;
  assert.deepEqual(s, { calls: 0, allowed: 0, allowedCrit: 0, suppressed: 0, suppressedByTarget: 0, suppressedByGlobal: 0, bypassMode: 0, bypassIneligible: 0 });
  assert.equal(core.setMode('strict'), true);
  for (const t of [A, B, C]) assert.equal(core.classify(t, 0, false).reason, 'within-budget');
  assert.equal(core.classify(D, 0, false).reason, 'global-burst'); // old windows were cleared on mode change
});

test('only integer numeric-popup types 0..4 are eligible; everything else bypasses', () => {
  let now = 1;
  const core = lib.createCore({ mode: 'strict', now: () => now });
  const odd = [-2, -1, -0.1, 0.5, 4.0001, 5, 1042, NaN, Infinity, -Infinity, '0', '3', null, undefined, {}, []];
  for (const type of odd) assert.deepEqual(core.classify({}, type, false), { suppress: false, reason: 'not-numeric-popup' });
  for (let type = 0; type <= 4; type++) {
    // reset via resetStats for each fresh target; all five must be eligible.
    core.resetStats(); now++;
    assert.equal(core.classify({}, type, false).reason, 'within-budget');
  }
  core.resetStats(); now++;
  core.classify({}, 0, false);
  core.classify({}, 0, false); // in strict: second one is target-burst; make it another target instead below
  core.resetStats(); now++;
  core.classify({}, 0, false);
  assert.deepEqual(core.classify({}, -1, false), { suppress: false, reason: 'not-numeric-popup' });
  assert.deepEqual(core.classify({}, -2, false), { suppress: false, reason: 'not-numeric-popup' });
  assert.equal(core.getState().stats.calls, 3);
  assert.equal(core.getState().stats.bypassIneligible, 2);
  assert.equal(core.getState().stats.allowed, 1);
});

test('targets are tracked by WeakMap identity (or Map identity fallback for primitives)', () => {
  let now = 0;
  const core = lib.createCore({ mode: 'strict', now: () => now });
  const A1 = {}, A2 = {};
  assert.equal(core.classify(A1, 0, false).reason, 'within-budget');
  assert.equal(core.classify(A1, 0, false).reason, 'target-burst');
  assert.equal(core.classify(A2, 0, false).reason, 'within-budget');
  assert.equal(core.classify('target-A', 0, false).reason, 'within-budget');
  assert.equal(core.classify('target-A', 0, false).reason, 'target-burst');
  assert.equal(core.classify('target-B', 0, false).reason, 'global-burst');
  const s = core.getState().stats;
  assert.equal(s.allowed, 3); assert.equal(s.suppressedByTarget, 2); assert.equal(s.suppressedByGlobal, 1);
});

test('stats invariants hold over a deterministic mixed stream', () => {
  let now = 0, rng = 123456789;
  const core = lib.createCore({ mode: 'balanced', now: () => now });
  const targets = [{}, {}, {}, {}, {}, {}, {}, {}];
  for (let i = 0; i < 800; i++) {
    rng = (Math.imul(rng, 1103515245) + 12345) >>> 0;
    now += (rng & 31); // 0..31 ms steps
    const type = (rng >>> 8) % 12 - 2; // -2..9, includes non eligible
    const crit = ((rng >>> 16) & 15) === 0;
    const verdict = core.classify(targets[(rng >>> 20) & 7], type, crit);
    if (crit || type < 0 || type > 4) assert.equal(verdict.suppress, false);
  }
  const st = core.getState();
  assert.equal(st.stats.calls, 800);
  assert.equal(st.stats.allowed + st.stats.allowedCrit + st.stats.suppressed + st.stats.bypassMode + st.stats.bypassIneligible, st.stats.calls);
  assert.equal(st.stats.suppressed, st.stats.suppressedByTarget + st.stats.suppressedByGlobal);
  assert.ok(st.recentGlobal <= st.config.maxGlobal);
  assert.ok(st.stats.suppressed > 0 && st.stats.allowed > 0 && st.stats.allowedCrit > 0);
});

// ----------------------------- bundled mod tests -----------------------------
test('built bundle auto-installs once, is idempotent, and exposes the public API', () => {
  const env = makeEnvironment(12345, 1000);
  const native = env.globals.GameBattleAction.showDamage;
  const ctx = makeVm(env);
  const api = ctx.WitchEffects;
  assert.ok(api && api.__witchEffects === true);
  assert.equal(api.version, '0.1.0');
  assert.notEqual(ctx.GameBattleAction.showDamage, native);
  let st = api.getState();
  assert.equal(st.status, 'installed'); assert.equal(st.active, true); assert.equal(st.mode, 'gentle');
  assert.equal(st.installed, true); assert.equal(st.wrapperOnHook, true); assert.equal(st.retired, false);
  assert.equal(st.runtimeErrors, 0); assert.equal(st.stats.calls, 0);
  assert.equal(Object.keys(api.getPresets()).sort().join(','), 'balanced,gentle,native,strict');
  const wrapper = ctx.GameBattleAction.showDamage;
  vm.runInContext(bundleCode, ctx, { filename: 'WitchEffects/script.js' });
  assert.equal(ctx.WitchEffects, api, 'second evaluation returns the existing instance');
  assert.equal(ctx.GameBattleAction.showDamage, wrapper, 'no double wrapping');
  assert.equal(ctx.WitchEffects.getState().stats.calls, 0);
});

test('balanced integration: same events, same modeled direct RNG draws/callback count, fewer native animations', () => {
  const eventsModel = () => {
    const A = {}, B = {}, C = {}, D = {}, E = {}, F = {};
    return [
      { t: 1000, target: A, type: 0, damage: 7.9, crit: false },   // allowed
      { t: 1000, target: A, type: 0, damage: 3, crit: false },     // allowed
      { t: 1000, target: A, type: 0, damage: 999, crit: false },   // target cap
      { t: 1000, target: B, type: 0, damage: 10, crit: true },     // crit exempt
      { t: 1000, target: B, type: 0, damage: 4, crit: false },     // allowed
      { t: 1000, target: C, type: 0, damage: -2, crit: false },    // allowed, negative text
      { t: 1000, target: D, type: 0, damage: 0, crit: false },     // allowed, zero text
      { t: 1000, target: E, type: 0, damage: 1.2, crit: false },   // allowed, reaches global 6
      { t: 1000, target: F, type: 0, damage: 5, crit: false },     // global cap
      { t: 1000, target: A, type: 0, damage: 11.1, crit: true },   // crit exempt despite full target/global
      { t: 1100, target: F, type: 0, damage: 6, crit: false },     // still global cap
      { t: 1800, target: A, type: 0, damage: 8, crit: false }      // old six allowed samples expired
    ];
  };
  // Untouched baseline.
  const baseEnv = makeEnvironment(0xC0FFEE, 1000);
  const baseEvents = eventsModel();
  const baseReturns = runEvents(baseEnv, null, baseEvents);
  const baseDrawCount = baseEnv.rec.rngDraws;
  const baseNextRandom = baseEnv.math.random();

  // Modded run: identical seed, events, clock.
  const env = makeEnvironment(0xC0FFEE, 1000);
  const native = env.globals.GameBattleAction.showDamage;
  const ctx = makeVm(env);
  const api = ctx.WitchEffects;
  api.setMode('balanced');
  api.resetStats();
  const events = eventsModel();
  // Cross-realm arrays are compared by JSON below; outputs stay host-side.
  runEvents(env, api, events);
  const modDrawCount = env.rec.rngDraws;
  const modNextRandom = env.math.random();
  const st = api.getState();
  assert.equal(st.mode, 'balanced'); assert.equal(st.status, 'installed'); assert.equal(st.runtimeErrors, 0);
  assert.deepEqual(plain(st.stats), { calls: 12, allowed: 7, allowedCrit: 2, suppressed: 3, suppressedByTarget: 1, suppressedByGlobal: 2, bypassMode: 0, bypassIneligible: 0 });
  assert.equal(st.directRngDrawsCompensated, 9);
  assert.equal(modDrawCount, baseDrawCount, 'same number of explicit draws');
  assert.equal(modDrawCount, 36);
  assert.equal(baseDrawCount, 36);
  assert.equal(modNextRandom, baseNextRandom, 'identical next RNG value and hence identical future stream');
  assert.deepEqual(env.rec.texts, ['+7', '+3', '+10', '+4', '-2', '0', '+1', '+11', '+8']);
  assert.deepEqual(baseEnv.rec.texts, ['+7', '+3', '+999', '+10', '+4', '-2', '0', '+1', '+5', '+11', '+6', '+8']);
  assert.equal(baseEnv.rec.anims.length, 12);
  assert.equal(env.rec.anims.length, 9, 'three native popup animation instances never created');
  assert.equal(env.rec.loads.length, baseEnv.rec.loads.length - 3);
  assert.equal(env.rec.added.length, 9);
  assert.ok(env.rec.anims.every(a => a.played === true));
  assert.deepEqual(env.rec.anims.map(a => a.id), [1014, 1014, 1015, 1014, 1014, 1014, 1014, 1015, 1014]);
  assert.ok(env.rec.loads.every(l => l.flag === true && l.uiID === 1042));
  // Raw event arguments were not rewritten by the mod.
  assert.equal(events[0].damage, 7.9); assert.equal(events[9].damage, 11.1); assert.equal(events[11].damage, 8);
  // onFin was checked inside runEvents for every one of the 12 calls on both runs.
  assert.equal(baseReturns.length, 12); assert.equal(native.name, 'nativeShowDamage');
});

test('native preset is a true pass-through after install; switching back re-enables budget', () => {
  const env = makeEnvironment(777, 5000);
  let ctx = makeVm(env);
  const api = ctx.WitchEffects;
  api.setMode('balanced'); api.resetStats();
  const A = {};
  runEvents(env, api, [{ t: 5000, target: A, type: 0, damage: 5, crit: false }, { t: 5000, target: A, type: 0, damage: 6, crit: false }, { t: 5000, target: A, type: 0, damage: 7, crit: false }]);
  assert.equal(env.rec.anims.length, 2);
  api.resetStats();
  assert.equal(api.setMode('native'), true);
  assert.equal(api.getState().active, false);
  runEvents(env, api, [1, 2, 3, 4, 5].map(() => ({ t: 5000, target: A, type: 0, damage: 9, crit: false })));
  let st = api.getState();
  assert.deepEqual(plain(st.stats), { calls: 5, allowed: 0, allowedCrit: 0, suppressed: 0, suppressedByTarget: 0, suppressedByGlobal: 0, bypassMode: 5, bypassIneligible: 0 });
  assert.equal(env.rec.anims.length, 7);
  assert.equal(env.rec.rngDraws, 24);
  assert.equal(api.setMode('strict'), true);
  assert.equal(api.getState().active, true);
  api.resetStats();
  runEvents(env, api, [{ t: 5000, target: A, type: 0, damage: 1, crit: false }, { t: 5001, target: A, type: 0, damage: 2, crit: false }]);
  st = api.getState();
  assert.equal(st.stats.allowed, 1); assert.equal(st.stats.suppressedByTarget, 1);
  assert.equal(env.rec.anims.length, 8);
  assert.equal(env.rec.rngDraws, 30);
});

test('non-numeric popup kinds reach the untouched native routine and never count against budget', () => {
  const env = makeEnvironment(42, 0);
  const ctx = makeVm(env);
  const api = ctx.WitchEffects;
  api.setMode('strict'); api.resetStats();
  const events = [-2, -1, 5, 0.5, NaN, Infinity, '0', null].map((type, i) => ({ t: 100 + i, target: {}, type, damage: 3, crit: false }));
  for (const ev of events) {
    const cb = callbackRecorder();
    env.clock.t = ev.t;
    // For the UI1041 etc. fake routine, a string type can yield a nonnumeric id; that is native's own behavior.
    env.globals.GameBattleAction.showDamage(ev.target, ev.type, ev.damage, ev.crit, cb);
    assert.equal(cb.runs, 1);
  }
  const st = api.getState();
  // type 5 maps to 1047 in native, but is deliberately not suppressed (only 0..4 are proven numeric UIs).
  assert.equal(st.stats.calls, events.length);
  assert.equal(st.stats.allowed, 0); assert.equal(st.stats.allowedCrit, 0); assert.equal(st.stats.suppressed, 0);
  assert.equal(st.stats.bypassIneligible, events.length);
  assert.equal(env.rec.nativeReturns.length, events.length, 'native routine invoked for every bypassed item');
  assert.equal(env.rec.rngDraws, 21); // -2 creates no UI; each of the other seven native calls draws 3 times
  assert.equal(env.rec.loads[0].uiID, 1041);
  assert.ok(env.rec.loads.some(l => l.uiID === 1047));
  assert.equal(env.rec.anims.length, 7); // every kind except -2 creates an animation natively
  // No budget slot was consumed by bypassed items: strict still admits one normal numeric popup.
  env.clock.t = 500; env.rec.loads.length = 0; env.rec.anims.length = 0; env.rec.texts.length = 0;
  const cb = callbackRecorder();
  env.globals.GameBattleAction.showDamage({}, 0, 12.9, false, cb);
  assert.equal(cb.runs, 1); assert.equal(env.rec.anims.length, 1); assert.deepEqual(env.rec.texts, ['+12']);
  assert.equal(api.getState().stats.allowed, 1);
});

test('classify failure fails open to native; error is counted and reported', () => {
  const env = makeEnvironment(99, 100);
  const ctx = makeVm(env);
  const api = ctx.WitchEffects;
  api.setMode('strict');
  ctx.Date.now = function () { throw new Error('injected clock failure'); };
  const cb = callbackRecorder();
  const target = {};
  env.globals.GameBattleAction.showDamage(target, 0, 42, false, cb);
  assert.equal(cb.runs, 1);
  assert.equal(env.rec.anims.length, 1);
  assert.equal(env.rec.rngDraws, 3);
  assert.deepEqual(env.rec.texts, ['+42']);
  const st = api.getState();
  assert.equal(st.runtimeErrors, 1);
  assert.equal(st.stats.calls, 1); assert.equal(st.stats.suppressed, 0); assert.equal(st.stats.allowed, 0);
  assert.equal(st.status, 'installed');
});

test('wrapper preserves this, the full argument list and native return value; over-budget gets undefined', () => {
  const env = makeEnvironment(31415, 0);
  const host = { Math: env.math, Date: { now: () => 20 } };
  let draws = 0;
  host.Math.random = function () { draws++; return 0.25; };
  const seen = [];
  function spyShowDamage(targetBattler, damageType, damage, isCrit, onFin) {
    seen.push({ self: this, args: Array.prototype.slice.call(arguments) });
    host.Math.random(); host.Math.random(); host.Math.random(); // stands in for the real original's three direct draws
    if (onFin) onFin.run();
    return { nativeToken: 123 };
  }
  host.GameBattleAction = { showDamage: spyShowDamage };
  const rt = lib.createRuntime({ root: host, mode: 'balanced', now: () => 20 }).install();
  const receiver = { caller: 'battle-action' };
  const target = { hp: 80 };
  const rawDamage = { valueOf() { throw new Error('wrapper must not coerce damage'); } };
  // Use a plain finite float here; separately prove the object damage reaches native untouched below.
  function call(damage, cb) { return host.GameBattleAction.showDamage.call(receiver, target, 0, damage, false, cb); }
  let cb = callbackRecorder();
  assert.deepEqual(call(5.5, cb), { nativeToken: 123 });
  assert.equal(cb.runs, 1); assert.equal(seen.length, 1); assert.equal(seen[0].self, receiver);
  assert.deepEqual(seen[0].args, [target, 0, 5.5, false, cb]);
  cb = callbackRecorder(); assert.deepEqual(call(6, cb), { nativeToken: 123 }); assert.equal(cb.runs, 1);
  cb = callbackRecorder(); assert.equal(call(7, cb), undefined); // suppressed: native never called
  assert.equal(cb.runs, 1); assert.equal(seen.length, 2); assert.equal(draws, 9);
  // A critical call with a coercion trap is exempt from budget and reaches native unchanged.
  cb = callbackRecorder();
  assert.deepEqual(host.GameBattleAction.showDamage.call(receiver, target, 0, rawDamage, true, cb), { nativeToken: 123 });
  assert.equal(seen[2].args[2], rawDamage); assert.equal(seen[2].args[3], true); assert.equal(cb.runs, 1);
  const st = rt.getState(); assert.equal(st.stats.allowed, 2); assert.equal(st.stats.allowedCrit, 1); assert.equal(st.stats.suppressed, 1); assert.equal(st.installed, true);
});

test('dispose restores the exact original function; later calls are native and prior state is untouched', () => {
  const env = makeEnvironment(2024, 800);
  const native = env.globals.GameBattleAction.showDamage;
  const ctx = makeVm(env);
  const api = ctx.WitchEffects;
  api.setMode('strict');
  const A = {};
  runEvents(env, api, [{ t: 800, target: A, type: 0, damage: 1, crit: false }, { t: 800, target: A, type: 0, damage: 2, crit: false }]);
  assert.equal(api.getState().stats.suppressed, 1);
  assert.equal(env.rec.anims.length, 1); assert.equal(env.rec.rngDraws, 6);
  assert.equal(api.dispose(), true);
  assert.equal(ctx.GameBattleAction.showDamage, native, 'exact native function reference restored');
  let st = api.getState();
  assert.equal(st.status, 'disposed-restored'); assert.equal(st.active, false); assert.equal(st.retired, true);
  assert.equal(st.wrapperOnHook, false); assert.equal(st.installed, true);
  assert.equal(api.dispose(), true); // idempotent
  assert.equal(ctx.GameBattleAction.showDamage, native);
  runEvents(env, api, [{ t: 800, target: A, type: 0, damage: 3, crit: false }, { t: 800, target: A, type: 0, damage: 4, crit: false }]);
  st = api.getState();
  assert.equal(st.stats.calls, 2); assert.equal(st.stats.suppressed, 1, 'frozen stats: disposed wrapper does nothing');
  assert.equal(env.rec.anims.length, 3); assert.equal(env.rec.rngDraws, 12);
  assert.deepEqual(env.rec.texts, ['+1', '+3', '+4']);
  assert.equal(api.uninstall, api.dispose);
  assert.equal(api.install(), api); // does not re-arm a retired instance
  assert.equal(ctx.GameBattleAction.showDamage, native);
});

test('foreign wrapper installed after us: dispose never overwrites it; our retired layer is transparent', () => {
  const env = makeEnvironment(888, 10);
  const ctx = makeVm(env);
  const api = ctx.WitchEffects;
  api.setMode('strict');
  const native = env.nativeShowDamage;
  const ourWrapper = ctx.GameBattleAction.showDamage;
  let foreignCalls = 0;
  const foreign = function (target, type, damage, crit, cb) { foreignCalls++; return ourWrapper.call(this, target, type, damage, crit, cb); };
  ctx.GameBattleAction.showDamage = foreign;
  // Even before disposal, foreign wrapper layers over ours; its call reaches our budget.
  runEvents(env, api, [{ t: 10, target: {}, type: 0, damage: 9, crit: false }]);
  assert.equal(foreignCalls, 1); assert.equal(api.getState().stats.allowed, 1);
  api.dispose();
  let st = api.getState();
  assert.equal(st.status, 'disposed-inert-behind-wrapper');
  assert.equal(ctx.GameBattleAction.showDamage, foreign, 'foreign wrapper left in place');
  const before = { anims: env.rec.anims.length, rng: env.rec.rngDraws, suppressed: st.stats.suppressed, calls: st.stats.calls };
  runEvents(env, api, [{ t: 11, target: {}, type: 0, damage: 10, crit: false }, { t: 12, target: {}, type: 0, damage: 11, crit: false }, { t: 13, target: {}, type: 0, damage: 12, crit: false }]);
  st = api.getState();
  assert.equal(foreignCalls, 4);
  assert.equal(st.status, 'disposed-inert-behind-wrapper');
  assert.equal(st.stats.calls, before.calls); assert.equal(st.stats.suppressed, before.suppressed);
  assert.equal(env.rec.anims.length, before.anims + 3, 'all three go through to native');
  assert.equal(env.rec.rngDraws, before.rng + 9);
  // Cooperative foreign uninstall restores the function it had captured (our inert layer).
  ctx.GameBattleAction.showDamage = ourWrapper;
  st = api.getState(); assert.equal(st.wrapperOnHook, true); assert.equal(st.active, false);
  runEvents(env, api, [{ t: 14, target: {}, type: 0, damage: 13, crit: false }]);
  assert.equal(env.rec.anims.length, before.anims + 4);
  assert.equal(api.getState().stats.calls, before.calls);
});

test('mod created over an earlier third-party wrapper restores that wrapper, not native', () => {
  const env = makeEnvironment(2718, 0);
  const host = { Math: env.math, Date: { now: () => env.clock.t }, GameBattleAction: { showDamage: env.nativeShowDamage } };
  const trueNative = host.GameBattleAction.showDamage;
  let lowerCalls = 0; const lowerThis = [];
  const lower = function (target, type, damage, crit, cb) { lowerCalls++; lowerThis.push(this); return trueNative.call(this, target, type, damage, crit, cb); };
  host.GameBattleAction.showDamage = lower;
  const rt = lib.createRuntime({ root: host, mode: 'gentle' }).install();
  assert.notEqual(host.GameBattleAction.showDamage, lower);
  assert.equal(rt.getState().status, 'installed');
  const recv = { layer: 'game' }; const cb = callbackRecorder();
  host.GameBattleAction.showDamage.call(recv, {}, 0, 4, false, cb);
  assert.equal(lowerCalls, 1); assert.equal(lowerThis[0], recv); assert.equal(cb.runs, 1);
  rt.dispose();
  assert.equal(host.GameBattleAction.showDamage, lower);
  assert.equal(rt.getState().status, 'disposed-restored');
  host.GameBattleAction.showDamage({}, 0, 4, false, callbackRecorder());
  assert.equal(lowerCalls, 2);
});

test('unsupported host does not throw and can be installed later', () => {
  const host = { Math: Object.create(Math), Date: { now: () => 0 } };
  const rt = lib.createRuntime({ root: host }).install();
  assert.equal(rt.getState().status, 'unsupported'); assert.equal(rt.getState().installed, false);
  assert.equal(rt.setMode('balanced'), true);
  let ran = 0, cbRuns = 0;
  host.GameBattleAction = { showDamage(t, type, damage, crit, cb) { ran++; cb.run(); return 'native'; } };
  assert.equal(rt.install(), rt);
  assert.equal(rt.getState().status, 'installed');
  const cb = { run() { cbRuns++; } };
  assert.equal(host.GameBattleAction.showDamage({}, 0, 1, false, cb), 'native');
  // Any original routine body is preserved through native call.
  assert.equal(ran, 1); assert.equal(cbRuns, 1);
});

// -------------------------------- test runner --------------------------------
let passed = 0; const failures = [];
for (const t of tests) {
  try { t.fn(); passed++; console.log('PASS  ' + t.name); }
  catch (error) { failures.push({ name: t.name, error }); console.log('FAIL  ' + t.name); }
}
if (failures.length) {
  for (const f of failures) { console.error('\n--- ' + f.name + ' ---\n' + (f.error && f.error.stack || f.error)); }
  console.error('\n' + passed + ' passed, ' + failures.length + ' failed');
  process.exitCode = 1;
} else {
  console.log('\n' + passed + ' passed, 0 failed');
}
