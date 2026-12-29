'use strict';
// Phase-2 test suite for the passive diagnostic. Dependency-free: node tests/run-tests.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.resolve(__dirname, '..');
const lib = require('../src/witch-effects-probe.js');
const LEGACY = require('../research/suppression-prototype/witch-effects.js');
const BUNDLE = path.join(ROOT, 'dist', 'WitchEffectsProbe', 'script.js');
const bundleCode = fs.readFileSync(BUNDLE, 'utf8');

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
function plain(value) { return JSON.parse(JSON.stringify(value)); }

function boot(nativeFactory, options) {
  options = options || {};
  const state = { clock: 0, draws: 0, timers: 0 };
  const sandbox = {
    performance: { now() { if (options.brokenClock) throw new Error('clock unavailable'); return state.clock; } },
    console: { log() {}, warn() {}, error() {} }
  };
  vm.createContext(sandbox);
  sandbox.__hostRandom = function () { state.draws++; return 0.5; };
  vm.runInContext('Math.random = __hostRandom; delete this.__hostRandom;', sandbox);
  sandbox.setTimeout = function () { state.timers++; throw new Error('probe must not schedule timers'); };
  sandbox.setInterval = function () { state.timers++; throw new Error('probe must not schedule timers'); };
  if (nativeFactory) sandbox.GameBattleAction = { showDamage: nativeFactory(state) };
  if (options.beforeLoad) options.beforeLoad(sandbox, state);
  const original = sandbox.GameBattleAction && sandbox.GameBattleAction.showDamage;
  vm.runInContext(bundleCode, sandbox, { filename: 'WitchEffectsProbe/script.js' });
  return { sandbox, state, api: sandbox.WitchEffectsProbe, original, host: sandbox.GameBattleAction };
}

test('distribution guard: withdrawn suppression is absent from dist; only passive probe is shipped', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'dist', 'WitchEffects', 'script.js')), false);
  assert.equal(fs.existsSync(BUNDLE), true);
  assert.equal(fs.existsSync(path.join(ROOT, 'research', 'suppression-prototype', 'witch-effects.js')), true);
});

test('built probe has no direct random, timer, storage or network API tokens', () => {
  const forbidden = [/Math\.random\s*\(/, /setTimeout\s*\(/, /setInterval\s*\(/, /requestAnimationFrame\s*\(/,
    /localStorage/, /sessionStorage/, /indexedDB/, /XMLHttpRequest/, /fetch\s*\(/, /require\s*\(/, /process\./];
  for (const re of forbidden) assert.equal(re.test(bundleCode), false, 'unexpected token: ' + re);
});

test('auto-install is idempotent and preserves exact this, arguments, return value and callback count', () => {
  const sentinel = Object.freeze({ tag: 'native-return' });
  const seen = [];
  const env = boot(state => function () {
    seen.push({ receiver: this, args: Array.prototype.slice.call(arguments) });
    state.clock += 0.25;
    state.draws += 2; // modeled draws made by the native routine, not by the probe
    if (arguments[4]) arguments[4].run();
    return sentinel;
  });
  const { sandbox, state, api, original, host } = env;
  assert.equal(api.name, 'WitchEffectsProbe');
  assert.equal(api.version, '0.2.0-probe');
  assert.equal(api.passive, true);
  assert.notEqual(host.showDamage, original);
  vm.runInContext(bundleCode, sandbox);
  assert.equal(sandbox.WitchEffectsProbe, api);

  const receiver = { role: 'battle-action-instance' };
  const target = { role: 'target-battler' };
  const fin = { runs: 0, run() { this.runs++; } };
  const result = host.showDamage.call(receiver, target, 0, 37.9, false, fin);
  assert.equal(result, sentinel);
  assert.equal(fin.runs, 1);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].receiver, receiver);
  assert.equal(seen[0].args.length, 5);
  assert.equal(seen[0].args[0], target);
  assert.equal(seen[0].args[1], 0);
  assert.equal(seen[0].args[2], 37.9, 'probe must not floor or rewrite damage');
  assert.equal(seen[0].args[3], false);
  assert.equal(seen[0].args[4], fin);
  assert.equal(state.draws, 2, 'only the modeled native draws occurred');
  assert.equal(state.timers, 0);

  let snap = api.getSnapshot();
  assert.equal(snap.status, 'observing');
  assert.equal(snap.observing, true);
  assert.equal(snap.measureSource, 'performance.now');
  assert.equal(snap.internalErrors, 0);
  assert.equal(snap.clockErrors, 0);
  assert.equal(snap.stats.calls, 1);
  assert.equal(snap.stats.eligible, 1);
  assert.equal(snap.stats.ordinaryEligible, 1);
  assert.equal(snap.stats.critEligible, 0);
  assert.equal(snap.stats.returned, 1);
  assert.equal(snap.stats.threw, 0);
  assert.equal(snap.stats.withFinArg, 1);
  assert.equal(snap.stats.timed, 1);
  assert.equal(snap.stats.totalObservedMs, 0.25);
  assert.equal(snap.stats.maxObservedMs, 0.25);
  assert.deepEqual(plain(snap.stats.byType), { '0': 1 });
  assert.doesNotThrow(() => JSON.stringify(snap));

  snap.stats.calls = 999;
  snap.stats.byType['0'] = 999;
  snap.observing = false;
  const fresh = api.getSnapshot();
  assert.equal(fresh.stats.calls, 1);
  assert.equal(fresh.stats.byType['0'], 1);
  assert.equal(fresh.observing, true, 'snapshot must be a defensive copy');

  assert.equal(api.resetStats(), api);
  assert.equal(api.getSnapshot().status, 'observing');
  assert.equal(api.getSnapshot().stats.calls, 0);
  assert.deepEqual(plain(api.getSnapshot().stats.byType), {});
  const fin2 = { runs: 0, run() { this.runs++; } };
  assert.equal(host.showDamage(target, 1, -4, true, fin2), sentinel);
  assert.equal(fin2.runs, 1);
  snap = api.getSnapshot();
  assert.equal(snap.stats.calls, 1);
  assert.equal(snap.stats.critEligible, 1);
  assert.deepEqual(plain(snap.stats.byType), { '1': 1 });
});

test('type classification, exception identity, callback counts and duration buckets', () => {
  const retA = { a: 1 }, retB = { b: 2 }, retC = { c: 3 }, retD = { d: 4 }, retE = { e: 5 }, retF = { f: 6 }, retG = { g: 7 };
  const boom = new Error('native failed');
  const script = [
    { cost: 0.25, draws: 1, ret: retA, runFin: true },
    { cost: 2, draws: 2, ret: retB, runFin: true },
    { cost: 6, draws: 1, ret: retC },
    { cost: 18, draws: 1, ret: retD },
    { cost: 0, draws: 0, ret: retE },
    { cost: 0.5, draws: 1, error: boom },
    { cost: 0, draws: 0, ret: retG }
  ];
  const env = boot(state => {
    state.script = script;
    return function () {
      const item = state.script.shift();
      state.clock += item.cost;
      state.draws += item.draws;
      if (item.runFin) arguments[4].run();
      if (item.error) throw item.error;
      return item.ret;
    };
  });
  const { host, state, api } = env;
  const finA = { runs: 0, run() { this.runs++; } };
  const finB = { runs: 0, run() { this.runs++; } };
  const target = {};
  assert.equal(host.showDamage(target, 0, 5, false, finA), retA);
  assert.equal(host.showDamage(target, 2, 99, true, finB), retB);
  assert.equal(host.showDamage(target, -1, 5, true, null), retC);
  assert.equal(host.showDamage(target, 5, 7, false), retD);
  assert.equal(host.showDamage(target, '0', 8, false, null), retE);
  assert.throws(() => host.showDamage(target, 0, 9, false), error => error === boom);
  assert.equal(host.showDamage(target, NaN, 1, false), retG);
  assert.equal(finA.runs, 1);
  assert.equal(finB.runs, 1);
  assert.equal(state.draws, 6, 'only the six modeled native draws occurred');
  assert.equal(state.timers, 0);

  const snap = api.getSnapshot();
  assert.equal(snap.internalErrors, 0);
  assert.equal(snap.clockErrors, 0);
  assert.equal(snap.stats.calls, 7);
  assert.equal(snap.stats.eligible, 3);
  assert.equal(snap.stats.ordinaryEligible, 2);
  assert.equal(snap.stats.critEligible, 1);
  assert.equal(snap.stats.ineligible, 4);
  assert.equal(snap.stats.withFinArg, 2);
  assert.equal(snap.stats.returned, 6);
  assert.equal(snap.stats.threw, 1);
  assert.equal(snap.stats.timed, 7);
  assert.equal(snap.stats.totalObservedMs, 26.75);
  assert.equal(snap.stats.maxObservedMs, 18);
  assert.equal(snap.stats.over1ms, 3);
  assert.equal(snap.stats.over5ms, 2);
  assert.equal(snap.stats.over16ms, 1);
  assert.deepEqual(plain(snap.stats.byType), { '0': 2, '2': 1, '-1': 1, '5': 1, 'NaN': 1 });
});

test('dispose restores the exact original; later calls are unobserved and reinstall is a no-op', () => {
  let nativeCount = 0;
  const env = boot(state => function () { nativeCount++; state.draws++; return 'native-value'; });
  const { host, api, original, state } = env;
  assert.equal(host.showDamage(), 'native-value');
  assert.equal(host.showDamage(), 'native-value');
  assert.equal(api.getSnapshot().stats.calls, 2);
  assert.equal(api.dispose(), api);
  assert.equal(host.showDamage, original);
  assert.equal(api.getSnapshot().status, 'disposed-restored');
  assert.equal(api.getSnapshot().observing, false);
  assert.equal(api.dispose(), api);
  assert.equal(api.getSnapshot().status, 'disposed-restored');
  assert.equal(host.showDamage(), 'native-value');
  assert.equal(nativeCount, 3);
  assert.equal(state.draws, 3);
  assert.equal(api.getSnapshot().stats.calls, 2, 'retired wrapper must not record');
  assert.equal(api.install(), api);
  assert.equal(host.showDamage, original, 'disposed observer must not reattach');
});

test('disposing under a later foreign wrapper leaves that wrapper in place and becomes transparent', () => {
  let nativeCount = 0;
  const env = boot(state => function () { nativeCount++; state.draws++; return 'original-result'; });
  const { host, api, original, state } = env;
  const ours = host.showDamage;
  assert.equal(host.showDamage(), 'original-result');
  assert.equal(api.getSnapshot().stats.calls, 1);
  let foreignCalls = 0;
  let foreignThis = null;
  function foreign() { foreignCalls++; foreignThis = this; return ours.apply(this, arguments); }
  host.showDamage = foreign;
  assert.equal(api.dispose(), api);
  assert.equal(host.showDamage, foreign, 'foreign wrapper must survive');
  assert.notEqual(host.showDamage, original);
  assert.equal(api.getSnapshot().status, 'disposed-detached');
  const receiver = { foreign: true };
  assert.equal(host.showDamage.call(receiver), 'original-result');
  assert.equal(foreignCalls, 1);
  assert.equal(foreignThis, receiver);
  assert.equal(nativeCount, 2);
  assert.equal(state.draws, 2);
  assert.equal(api.getSnapshot().stats.calls, 1, 'pass-through after disposal must not record');
});

test('missing hook is unsupported without throwing; install can succeed once the game global appears', () => {
  const sandbox = { performance: { now() { return 0; } }, console: { log() {}, warn() {}, error() {} } };
  vm.createContext(sandbox);
  assert.doesNotThrow(() => vm.runInContext(bundleCode, sandbox));
  const api = sandbox.WitchEffectsProbe;
  assert.equal(api.getSnapshot().status, 'unsupported');
  let value = 3;
  function native() { value++; return 42; }
  sandbox.GameBattleAction = { showDamage: native };
  assert.equal(api.install(), api);
  assert.equal(api.getSnapshot().status, 'observing');
  assert.equal(sandbox.GameBattleAction.showDamage(), 42);
  assert.equal(value, 4);
  assert.equal(api.getSnapshot().stats.calls, 1);
});

test('frozen hook fails closed to native and does not throw out of the mod', () => {
  const env = boot(state => function () { state.draws++; return 7; }, {
    beforeLoad(sandbox) { Object.freeze(sandbox.GameBattleAction); }
  });
  const { sandbox, api, original, state } = env;
  assert.equal(sandbox.GameBattleAction.showDamage, original);
  const snap = api.getSnapshot();
  assert.equal(snap.status, 'hook-failed');
  assert.equal(snap.observing, false);
  assert.equal(snap.internalErrors, 1);
  assert.equal(sandbox.GameBattleAction.showDamage(), 7);
  assert.equal(state.draws, 1);
  assert.equal(api.getSnapshot().stats.calls, 0);
});

test('broken performance clock is contained and never masks a return or an exception', () => {
  const sentinel = { returned: true };
  const boom = new Error('native exploded');
  let calls = 0;
  const env = boot(() => function () { calls++; if (calls === 1) return sentinel; throw boom; }, { brokenClock: true });
  assert.equal(env.host.showDamage({}, 0, 1, false), sentinel);
  assert.throws(() => env.host.showDamage({}, 0, 2, false), error => error === boom);
  const snap = env.api.getSnapshot();
  assert.equal(snap.measureSource, 'performance.now');
  assert.equal(snap.stats.calls, 2);
  assert.equal(snap.stats.returned, 1);
  assert.equal(snap.stats.threw, 1);
  assert.equal(snap.stats.timed, 0);
  assert.equal(snap.clockErrors, 4);
  assert.equal(snap.internalErrors, 0);
  assert.equal(env.state.timers, 0);
});

test('library falls back to Date.now and injected clocks without scheduling anything', () => {
  let now = 5;
  let nativeCalls = 0;
  const ret = { ok: true };
  const original = function () { nativeCalls++; now += 2; return ret; };
  const host = { Date: { now() { return now; } }, GameBattleAction: { showDamage: original } };
  const obs = lib.createObserver({ root: host });
  assert.equal(obs.install(), obs);
  assert.notEqual(host.GameBattleAction.showDamage, original);
  assert.equal(host.GameBattleAction.showDamage(), ret);
  let snap = obs.getSnapshot();
  assert.equal(snap.measureSource, 'Date.now');
  assert.equal(snap.stats.timed, 1);
  assert.equal(snap.stats.totalObservedMs, 2);
  assert.equal(nativeCalls, 1);
  obs.dispose();
  assert.equal(host.GameBattleAction.showDamage, original);

  const times = [10, 5];
  const backwardHost = { performance: { now() { return times.shift(); } }, GameBattleAction: { showDamage() { return 'x'; } } };
  const backwards = lib.createObserver({ root: backwardHost });
  backwards.install();
  assert.equal(backwardHost.GameBattleAction.showDamage(), 'x');
  snap = backwards.getSnapshot();
  assert.equal(snap.stats.calls, 1);
  assert.equal(snap.stats.timed, 0, 'backwards clock sample is not reported as a duration');
  assert.equal(snap.internalErrors, 0);
});

// ---- Phase-2 negative evidence for the withdrawn suppression prototype. ----
// Modeled native path has the same randomPos and animation-id draws as phase 1,
// plus >= 1 UIBase.getRandID() draw when GameUI.load(uiID, true) constructs the
// numeric popup. The extra draw is grounded in recovered runtime lines 64273
// and 890; its downstream consumers are not measured on the live game.
function makeLegacyEnvironment(seed, uiRandomDraws) {
  let rngState = seed >>> 0;
  let draws = 0;
  const math = Object.create(Math);
  math.random = function () {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    draws++;
    return rngState / 4294967296;
  };
  const rec = { texts: [], animIds: [], autoIds: 0 };
  function nativeShowDamage(target, damageType, damage, isCrit, onFin) {
    damage = Math.floor(damage);
    let uiID;
    switch (damageType) {
      case -2: uiID = 0; break;
      case -1: uiID = 1041; break;
      default: uiID = 1042 + damageType;
    }
    if (uiID !== 0) {
      for (let i = 0; i < uiRandomDraws; i++) math.random(); // modeled UIBase.getRandID()
      const randomNumY = Math.floor(math.random() * 201) - 100;
      const randomNumX = Math.floor(math.random() * 101) - 50;
      rec.autoIds++; // modeled GCAnimation constructor's ObjectUtils.idCount increment
      const loadIDRD = math.random();
      if (damageType >= 0) {
        rec.texts.push((damage > 0 ? '+' : '') + damage);
        rec.animIds.push(isCrit ? 1015 : 1014);
      }
      void randomNumY; void randomNumX; void loadIDRD;
    }
    if (onFin) onFin.run();
  }
  const host = {
    Math: math, Date: { now() { return 0; } },
    GameBattleAction: { showDamage: nativeShowDamage }
  };
  return { host, rec, math, drawsBeforeNext: () => draws };
}

function runLegacySequence(useSuppression) {
  const env = makeLegacyEnvironment(123456789, 1);
  let runtime = null;
  if (useSuppression) {
    runtime = LEGACY.createRuntime({ root: env.host, mode: 'balanced' });
    assert.equal(runtime.install().getState().status, 'installed');
  }
  const target = {};
  let callbackRuns = 0;
  const values = [10, 20, 30, 40, 50];
  for (const value of values) {
    const fin = { run() { callbackRuns++; } };
    env.host.GameBattleAction.showDamage(target, 0, value, false, fin);
  }
  const drawsAfterEvents = env.drawsBeforeNext();
  const nextRandomValue = env.math.random();
  return {
    rec: env.rec, callbackRuns, drawsAfterEvents, nextRandomValue,
    runtimeState: runtime && runtime.getState()
  };
}

test('audit: one extra UIBase random draw breaks RNG parity when numeric popups are suppressed', () => {
  const baseline = runLegacySequence(false);
  const modded = runLegacySequence(true);
  assert.equal(baseline.drawsAfterEvents, 20, '5 native popups * (1 UIBase + 2 randomPos + 1 animation id)');
  assert.equal(modded.drawsAfterEvents, 17, '2 native popups * 4 + 3 suppressed popups * only 3 compensated draws');
  assert.equal(modded.runtimeState.stats.allowed, 2);
  assert.equal(modded.runtimeState.stats.suppressed, 3);
  assert.equal(modded.runtimeState.directRngDrawsCompensated, 9);
  assert.notEqual(modded.nextRandomValue, baseline.nextRandomValue, 'Math.random stream diverges after first suppression');
  assert.equal(modded.rec.autoIds, 2);
  assert.equal(baseline.rec.autoIds, 5, 'skipped constructors also leave shared ObjectUtils.idCount lower');
});

test('audit: suppressed ordinary damage readouts disappear; modeled synchronous callback count alone still matches', () => {
  const baseline = runLegacySequence(false);
  const modded = runLegacySequence(true);
  assert.deepEqual(baseline.rec.texts, ['+10', '+20', '+30', '+40', '+50']);
  assert.deepEqual(modded.rec.texts, ['+10', '+20']);
  assert.deepEqual(baseline.rec.animIds, [1014, 1014, 1014, 1014, 1014]);
  assert.deepEqual(modded.rec.animIds, [1014, 1014]);
  assert.equal(baseline.callbackRuns, 5);
  assert.equal(modded.callbackRuns, 5, 'this models only the normal synchronous onFin path');
});

(async () => {
  let failed = 0;
  for (const item of tests) {
    try {
      await item.fn();
      process.stdout.write('  ok  ' + item.name + '\n');
    } catch (error) {
      failed++;
      process.stdout.write('FAIL  ' + item.name + '\n' + (error && error.stack || error) + '\n');
    }
  }
  process.stdout.write('\n' + (tests.length - failed) + ' passed, ' + failed + ' failed (passive probe + phase-2 negative audits)\n');
  if (failed) process.exitCode = 1;
})();
