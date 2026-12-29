'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'witch-flow.js'), 'utf8');

// Fully controllable fake clock + timers (timeout, interval, clear, next-tick acks).
function harness(options = {}) {
  let clock = 0;
  let nextTimerId = 1;
  const timers = new Map();
  const nativeCalls = [];
  const snapshots = [];
  let throwRemaining = 0;
  const gameState = options.gameState || { value: 0 };

  function schedule(repeat, fn, delay) {
    const id = nextTimerId++;
    const raw = Number(delay);
    const wait = isFinite(raw) && raw > 0 ? raw : 0;
    const rec = { id, fn, at: clock + wait, interval: repeat ? Math.max(1, wait) : 0 };
    timers.set(id, rec);
    return id;
  }
  function clear(id) { timers.delete(id); }
  function advance(ms) {
    const target = clock + (ms || 0);
    let guard = 0;
    while (true) {
      let next = null;
      for (const rec of timers.values()) {
        if (rec.at > target) continue;
        if (!next || rec.at < next.at || (rec.at === next.at && rec.id < next.id)) next = rec;
      }
      if (!next) break;
      if (++guard > 200000) throw new Error('runaway timers');
      clock = next.at;
      if (next.interval > 0) next.at += next.interval;
      else timers.delete(next.id);
      next.fn();
    }
    clock = target;
  }

  function CommandTrigger() {}
  CommandTrigger.COMMAND_MAIN_TYPE_UI = 2;
  CommandTrigger.prototype.waitFrame = function () {};
  const host = {};
  function native(callback, data) {
    if (throwRemaining > 0) {
      throwRemaining--;
      throw new Error('native-save-failed');
    }
    const call = { callback, data, at: clock, thisValue: this, savedValue: gameState.value };
    nativeCalls.push(call);
    return { token: nativeCalls.length };
  }
  host.saveGlobalData = native;
  if (options.qol) {
    // Mirrors WitchQoL's wrapper shape: it captures on the REAL callback only,
    // and wraps the callback in a { runWith(args) } object.
    const inner = host.saveGlobalData;
    host.saveGlobalData = function (onFin, data) {
      const wrapped = {
        runWith(args) {
          if (args && args[0] === true) snapshots.push({ data, at: clock });
          return onFin && typeof onFin.runWith === 'function' ? onFin.runWith(args) : onFin.apply(this, arguments);
        }
      };
      return inner.call(this, wrapped, data);
    };
  }

  const ctx = {
    CommandTrigger,
    SinglePlayerGame: host,
    GameBattle: Object.assign({ state: 0, battleRound: 1, playerControlEnabled: false, inTurnStage: 2 }, options.battle || {}),
    performance: { now: () => clock },
    Date,
    setTimeout(fn, delay) { return schedule(false, fn, delay); },
    clearTimeout: clear,
    setInterval(fn, delay) { return schedule(true, fn, delay); },
    clearInterval: clear
  };
  const jsonSerializeCalls = [];
  const nativeJsonSerialize = function (o, onFin) {
    jsonSerializeCalls.push({ format: !!(o && o.format) });
    const text = JSON.stringify(o.dataObject, null, (o && o.format) ? 4 : null);
    if (typeof onFin === 'function') onFin(text);
    return text;
  };
  ctx.ObjectUtils = { jsonSerialize: nativeJsonSerialize };
  if (options.config !== undefined) ctx.WitchFlowConfig = options.config;
  ctx.window = ctx;
  vm.createContext(ctx);
  function load() { vm.runInContext(source, ctx, { filename: 'witch-flow.js' }); return ctx.WitchFlow; }
  function finishCall(index, ok = true) {
    const call = nativeCalls[index];
    assert.ok(call, 'native call ' + index + ' exists');
    if (typeof call.callback === 'function') call.callback(ok);
    else call.callback.runWith([ok]);
  }
  function throwNext(n = 1) { throwRemaining = n; }
  function diag() { return ctx.WitchFlow.getDiagnostics().asyncSave; }
  function pendingTimeouts() { return Array.from(timers.values()).filter(t => t.interval === 0).length; }
  return { ctx, host, native, nativeCalls, snapshots, jsonSerializeCalls, nativeJsonSerialize, gameState, timers, load, advance, finishCall, throwNext, diag, pendingTimeouts, get now() { return clock; } };
}

function timing(h, extra) {
  h.ctx.WitchFlow.setSaveTiming(Object.assign({ debounceMs: 20, maxDebounceMs: 100, minIntervalMs: 50, retryDelayMs: 50 }, extra || {}));
}

// 1. Defaults, API compatibility, timing config and config-file variants.
{
  const h = harness(); h.load(); h.advance(0);
  const api = h.ctx.WitchFlow;
  assert.strictEqual(api.version, '0.3.0-exp.5');
  assert.strictEqual(api.getSaveMode(), 'async', 'default mode is async');
  assert.strictEqual(api.getAsyncSave(), true);
  let d = h.diag();
  assert.strictEqual(d.hooked, true, 'hook installed after zero-delay timer');
  assert.strictEqual(d.debounceMs, 1200); assert.strictEqual(d.maxDebounceMs, 4000);
  assert.strictEqual(d.minIntervalMs, 5000); assert.strictEqual(d.retryDelayMs, 1000);
  assert.strictEqual(d.sceneSettleMs, 2500, 'default scene settle delay is 2500ms');
  assert.notStrictEqual(h.host.saveGlobalData, h.native);
  assert.strictEqual(api.setSaveMode('room'), 'room'); assert.strictEqual(api.getSaveMode(), 'room');
  assert.strictEqual(api.setSaveMode('deal'), 'deal');
  assert.strictEqual(api.setSaveMode('async'), 'async');
  assert.strictEqual(api.setSaveMode('bogus'), 'async', 'unknown mode falls back to async');
  assert.strictEqual(api.setAsyncSave(false), false);
  assert.strictEqual(api.getSaveMode(), 'native'); assert.strictEqual(api.getAsyncSave(), false);
  assert.strictEqual(h.host.saveGlobalData, h.native, 'native mode restores original identity');
  assert.strictEqual(api.getDiagnostics().asyncSave.hooked, false);
  assert.strictEqual(api.setAsyncSave(true), true);
  assert.strictEqual(api.getSaveMode(), 'async');
  assert.notStrictEqual(h.host.saveGlobalData, h.native, 're-enabled async wraps again');
  api.setSaveTiming({ debounceMs: 25, maxDebounceMs: 80, minIntervalMs: 60, retryDelayMs: 40 });
  d = h.diag();
  assert.strictEqual(d.debounceMs, 25); assert.strictEqual(d.maxDebounceMs, 80);
  assert.strictEqual(d.minIntervalMs, 60); assert.strictEqual(d.retryDelayMs, 40);
  assert.strictEqual(JSON.stringify(api.getSaveTiming()), JSON.stringify({ debounceMs: 25, maxDebounceMs: 80, minIntervalMs: 60, retryDelayMs: 40, sceneSettleMs: 2500 }));
  api.setSaveTiming({ debounceMs: 30, maxDebounceMs: 10 });
  assert.strictEqual(h.diag().maxDebounceMs, 30, 'max debounce never below debounce');

  for (const [config, expected] of [
    [{ saveMode: 'native' }, 'native'],
    [{ asyncSave: false }, 'native'],
    [{ asyncSave: true }, 'async'],
    [{ saveMode: 'room' }, 'room'],
    [{ saveMode: 'deal' }, 'deal'],
    [{ saveMode: 'bogus' }, 'async'],
    [{ saveMode: 'room', asyncSave: false }, 'room'],
    [{ savePolicy: 'deal' }, 'deal']
  ]) {
    const hc = harness({ config }); hc.load(); hc.advance(0);
    assert.strictEqual(hc.ctx.WitchFlow.getSaveMode(), expected, JSON.stringify(config));
    if (expected === 'native') {
      assert.strictEqual(hc.host.saveGlobalData, hc.native, 'native config leaves saveGlobalData untouched');
      assert.strictEqual(hc.diag().enabled, false);
    } else {
      assert.notStrictEqual(hc.host.saveGlobalData, hc.native, 'non-native config installs hook');
    }
  }
}

// 1b. Save JSON serialization: format:true is forced compact without mutating caller options.
{
  const h = harness(); h.load(); h.advance(0);
  const api = h.ctx.WitchFlow;
  assert.strictEqual(api.getDiagnostics().jsonSerialize.compact, true, "jsonSerialize compact hook installed");
  const out = h.ctx.ObjectUtils.jsonSerialize({ isJson: true, format: true, dataObject: { a: 1, b: [2, 3] } });
  assert.strictEqual(out, '{"a":1,"b":[2,3]}', "format:true serializes without indentation");
  let captured = null;
  const out2 = h.ctx.ObjectUtils.jsonSerialize({ isJson: true, format: true, dataObject: { x: "y" } }, function (text) { captured = text; });
  assert.strictEqual(captured, '{"x":"y"}');
  assert.strictEqual(out2, captured);
  let d = api.getDiagnostics().jsonSerialize;
  assert.strictEqual(d.calls, 2); assert.strictEqual(d.formatDisabled, 2);
  const opts = { format: true, dataObject: { k: 1 } };
  const out3 = h.ctx.ObjectUtils.jsonSerialize(opts);
  assert.strictEqual(out3, '{"k":1}');
  assert.strictEqual(opts.format, true, "caller options must not be mutated");
  assert.strictEqual(api.getDiagnostics().jsonSerialize.calls, 3);
  assert.strictEqual(h.jsonSerializeCalls.filter(c => c.format).length, 0, "native serializer never receives format:true");
  api.uninstall();
  assert.strictEqual(h.ctx.ObjectUtils.jsonSerialize, h.nativeJsonSerialize, "uninstall restores jsonSerialize");
}

// 2. Outside-battle burst: acks next tick, no blocking, one debounced real save with newest state.
{
  const h = harness(); h.load(); timing(h); h.advance(0);
  const acks = [];
  for (let i = 0; i < 4; i++) {
    h.gameState.value = i + 1;
    const ret = h.host.saveGlobalData(function (ok) { acks.push([i, ok, h.now]); }, null);
    assert.strictEqual(ret, undefined, 'intercepted call returns immediately');
  }
  assert.strictEqual(h.nativeCalls.length, 0, 'no synchronous native save');
  assert.deepStrictEqual(acks, [], 'no synchronous success callback');
  let d = h.diag();
  assert.strictEqual(d.requested, 4); assert.strictEqual(d.deferredCalls, 4);
  assert.strictEqual(d.earlyCallbacks, 0); assert.strictEqual(d.outsideRequests, 4);
  h.advance(0);
  assert.deepStrictEqual(acks, [[0, true, 0], [1, true, 0], [2, true, 0], [3, true, 0]], 'all callbacks acknowledged next tick exactly once');
  assert.strictEqual(h.nativeCalls.length, 0, 'ack is independent of disk work');
  h.advance(19);
  assert.strictEqual(h.nativeCalls.length, 0);
  h.advance(1);
  assert.strictEqual(h.nativeCalls.length, 1, 'burst collapses into one real save');
  assert.strictEqual(h.nativeCalls[0].savedValue, 4, 'real save sees the latest game state');
  d = h.diag();
  assert.strictEqual(d.realStarted, 1); assert.strictEqual(d.pending, 1); assert.strictEqual(d.maxPending, 1);
  assert.strictEqual(d.realCompleted, 0);
  h.advance(5000);
  assert.strictEqual(h.nativeCalls.length, 1, 'nothing concurrent while first save is in flight');
  h.finishCall(0, true);
  d = h.diag();
  assert.strictEqual(d.realCompleted, 1); assert.strictEqual(d.pending, 0); assert.strictEqual(d.dirty, false);
  assert.strictEqual(d.lastDurationMs, 5000); assert.strictEqual(d.backgroundMs, 5000);
  h.finishCall(0, false); // duplicate/late native callback ignored
  d = h.diag();
  assert.strictEqual(d.realCompleted, 1); assert.strictEqual(d.realFailed, 0); assert.strictEqual(d.pending, 0);
  assert.strictEqual(acks.length, 4, 'game callback never called twice');
  // runWith-style callback shape also supported.
  const seen = [];
  h.gameState.value = 5;
  h.host.saveGlobalData({ runWith(args) { seen.push(args[0]); } }, undefined);
  h.advance(0);
  assert.deepStrictEqual(seen, [true]);
  h.advance(20);
  assert.strictEqual(h.nativeCalls.length, 2);
  h.finishCall(1, true);
}

// 3. Strict serial queue + one trailing save + minimum spacing; callback errors isolated.
{
  const h = harness(); h.load(); timing(h, { minIntervalMs: 100 }); h.advance(0);
  const seen = [];
  let ackErrors = 0;
  h.gameState.value = 1;
  h.host.saveGlobalData(function (ok) { seen.push(['a', ok]); }, null);
  h.advance(20); // real save #1 starts at t=20
  assert.strictEqual(h.nativeCalls.length, 1);
  assert.strictEqual(h.nativeCalls[0].at, 20);
  for (let i = 0; i < 5; i++) {
    h.gameState.value = i + 2;
    h.host.saveGlobalData(function (ok) { seen.push(['b' + i, ok]); }, null);
  }
  h.host.saveGlobalData(function () { ackErrors++; throw new Error('script callback bug'); }, null);
  h.advance(0);
  assert.strictEqual(seen.length, 6, 'all burst callbacks delivered');
  let d = h.diag();
  assert.strictEqual(h.nativeCalls.length, 1, 'no overlapping native save');
  assert.strictEqual(d.pending, 1); assert.strictEqual(d.queued, 1); assert.strictEqual(d.dirty, true);
  assert.ok(d.coalesced >= 5, 'burst counted as coalesced');
  h.advance(10); // t=30
  h.finishCall(0, true); // completes at t=30, last start was t=20, min interval 100 -> earliest t=120
  d = h.diag();
  assert.strictEqual(d.realCompleted, 1); assert.strictEqual(d.pending, 0); assert.strictEqual(d.ackErrors, 1);
  h.advance(89); // t=119
  assert.strictEqual(h.nativeCalls.length, 1, 'minimum interval respected');
  h.advance(1); // t=120
  assert.strictEqual(h.nativeCalls.length, 2, 'single trailing save starts at minimum interval');
  assert.strictEqual(h.nativeCalls[1].savedValue, 6, 'trailing save persists newest state');
  assert.strictEqual(h.diag().realStarted, 2);
  assert.strictEqual(h.diag().maxPending, 1);
  h.finishCall(1, true);
  h.advance(1000);
  assert.strictEqual(h.nativeCalls.length, 2, 'no extra saves after trailing completes');
  d = h.diag();
  assert.strictEqual(d.realCompleted, 2); assert.strictEqual(d.pending, 0); assert.strictEqual(d.queued, 0);
  assert.ok(d.avgDurationMs > 0); assert.ok(d.maxDurationMs >= d.lastDurationMs);
}

// 4. Outside-battle continuous traffic: max debounce bounds latency, trailing keeps newest state.
{
  const h = harness(); h.load(); timing(h, { debounceMs: 20, maxDebounceMs: 100, minIntervalMs: 0 }); h.advance(0);
  const callbacks = [];
  for (let t = 0; t <= 200; t += 10) {
    h.gameState.value = t;
    h.host.saveGlobalData(function (ok) { callbacks.push([t, ok]); }, null);
    h.advance(10);
  }
  assert.strictEqual(h.nativeCalls.length, 1, 'continuous burst did not write per request');
  assert.strictEqual(h.nativeCalls[0].at, 100, 'max debounce forces a write at 100ms');
  assert.strictEqual(h.nativeCalls[0].savedValue, 90, 'first write captures state at flush time');
  assert.strictEqual(h.nativeCalls[0].savedValue >= 90, true);
  assert.strictEqual(callbacks.length, 21);
  assert.ok(callbacks.every(c => c[1] === true));
  h.finishCall(0, true);
  h.advance(30);
  assert.strictEqual(h.nativeCalls.length, 2, 'pending tail saved after first completes');
  assert.strictEqual(h.nativeCalls[1].savedValue, 200, 'trailing save persists final state');
  h.finishCall(1, true);
}

// 5. Default async battle: at most one real write per round, at the round-start/control window.
{
  const h = harness({ battle: { state: 2, battleRound: 1, playerControlEnabled: false, inTurnStage: 1 } });
  h.load(); timing(h); h.advance(0);
  const acks = [];
  for (let i = 0; i < 3; i++) h.host.saveGlobalData(function (ok) { acks.push(ok); }, null);
  h.advance(0);
  assert.deepStrictEqual(acks, [true, true, true]);
  h.advance(2000);
  assert.strictEqual(h.nativeCalls.length, 0, 'no real write while player has no control');
  let d = h.diag();
  assert.strictEqual(d.battleRequests, 3); assert.strictEqual(d.suppressedBattle, 3);
  assert.strictEqual(d.realStarted, 0); assert.strictEqual(d.dirty, true);
  // New round: player regains control -> watcher triggers the round's single write.
  h.ctx.GameBattle.playerControlEnabled = true; h.ctx.GameBattle.inTurnStage = 2;
  h.advance(300);
  assert.strictEqual(h.nativeCalls.length, 1, 'round-start checkpoint writes once');
  d = h.diag();
  assert.strictEqual(d.battleRealStarted, 1); assert.strictEqual(d.lastBattleSavedRound, 1);
  assert.strictEqual(d.outsideRealStarted, 0);
  h.finishCall(0, true);
  // Rest of round 1: many more save commands, no more writes.
  for (let i = 0; i < 4; i++) h.host.saveGlobalData(function () {}, null);
  h.advance(0);
  h.advance(2000);
  assert.strictEqual(h.nativeCalls.length, 1, 'same round never writes a second time');
  assert.strictEqual(h.diag().suppressedBattle, 7);
  assert.strictEqual(h.diag().dirty, true);
  // Round 2 begins: not ready -> nothing; ready -> one write for round 2.
  h.ctx.GameBattle.playerControlEnabled = false; h.ctx.GameBattle.inTurnStage = 1; h.ctx.GameBattle.battleRound = 2;
  h.advance(500);
  assert.strictEqual(h.nativeCalls.length, 1);
  h.ctx.GameBattle.playerControlEnabled = true; h.ctx.GameBattle.inTurnStage = 2;
  h.advance(300);
  assert.strictEqual(h.nativeCalls.length, 2, 'one write for round 2');
  assert.strictEqual(h.diag().battleRealStarted, 2); assert.strictEqual(h.diag().lastBattleSavedRound, 2);
  h.finishCall(1, true);
  // Tail after round 2 checkpoint, then battle ends -> one flush outside battle.
  h.host.saveGlobalData(function () {}, null);
  h.advance(0);
  h.ctx.GameBattle.state = 0; h.ctx.GameBattle.playerControlEnabled = false; h.ctx.GameBattle.inTurnStage = 0;
  h.advance(250);
  assert.strictEqual(h.diag().battleExitsFlushed, 1);
  h.advance(20);
  assert.strictEqual(h.nativeCalls.length, 3, 'battle exit flushes the unsaved tail once');
  assert.strictEqual(h.diag().outsideRealStarted, 1);
  h.finishCall(2, true);
  let total = h.nativeCalls.length;
  h.advance(2000);
  assert.strictEqual(h.nativeCalls.length, total, 'no extra watchdog writes');
  // Next battle with round 1 again is not blocked by previous battle's round bookkeeping.
  h.ctx.GameBattle.state = 2; h.ctx.GameBattle.battleRound = 1;
  h.ctx.GameBattle.playerControlEnabled = true; h.ctx.GameBattle.inTurnStage = 2;
  h.advance(250);
  h.host.saveGlobalData(function () {}, null);
  h.advance(20);
  assert.strictEqual(h.nativeCalls.length, total + 1, 'new battle round 1 saves again');
  h.finishCall(total, true);
  assert.strictEqual(h.diag().realCompleted, 4);
}

// 5b. Battle requests arriving at the control window in a burst collapse into one write.
{
  const h = harness({ battle: { state: 2, battleRound: 3, playerControlEnabled: true, inTurnStage: 2 } });
  h.load(); timing(h); h.advance(0);
  const acks = [];
  for (let i = 0; i < 4; i++) h.host.saveGlobalData(function (ok) { acks.push(ok); }, null);
  h.advance(0);
  assert.deepStrictEqual(acks, [true, true, true, true]);
  h.advance(20);
  assert.strictEqual(h.nativeCalls.length, 1, 'checkpoint burst coalesces to one real save');
  h.finishCall(0, true);
  h.advance(1000);
  assert.strictEqual(h.nativeCalls.length, 1);
  assert.ok(h.diag().coalesced >= 3);
}

// 6. Explicit globalData != null is passed through untouched (sync, no interception).
{
  const h = harness(); h.load(); h.advance(0);
  const got = [];
  const payload = { slot: 7 };
  const ret = h.host.saveGlobalData(function (ok) { got.push(ok); }, payload);
  assert.deepStrictEqual(ret, { token: 1 }, 'native return value preserved');
  assert.strictEqual(h.nativeCalls.length, 1, 'native called synchronously');
  assert.strictEqual(h.nativeCalls[0].data, payload, 'payload passed verbatim');
  h.nativeCalls[0].callback(true);
  assert.deepStrictEqual(got, [true], 'native callback semantics preserved');
  let d = h.diag();
  assert.strictEqual(d.requested, 0); assert.strictEqual(d.deferredCalls, 0);
  assert.strictEqual(d.explicitPassthrough, 1); assert.strictEqual(d.earlyCallbacks, 0);
  assert.strictEqual(h.pendingTimeouts(), 0, 'no ack/real timer scheduled for explicit data call');
  // Falsy-but-not-null globalData is still explicit.
  h.host.saveGlobalData(function () {}, 0);
  h.host.saveGlobalData(function () {}, '');
  assert.strictEqual(h.nativeCalls.length, 3);
  assert.strictEqual(h.diag().explicitPassthrough, 3);
  assert.strictEqual(h.diag().requested, 0);
  // One-argument call (globalData omitted) is intercepted.
  h.host.saveGlobalData(function () {});
  assert.strictEqual(h.diag().requested, 1);
  h.advance(0);
  assert.strictEqual(h.diag().earlyCallbacks, 1);
  h.advance(1200);
  assert.strictEqual(h.nativeCalls.length, 4);
  assert.strictEqual(h.nativeCalls[3].data, null);
  h.finishCall(3, true);
}

// 7. WitchQoL-style wrapper installed before us: QoL captures only on the real callback.
{
  const h = harness({ qol: true }); h.load(); timing(h); h.advance(0);
  const delivered = [];
  h.host.saveGlobalData(function (ok) { delivered.push(ok); }, null);
  h.advance(0);
  assert.deepStrictEqual(delivered, [true], 'game script resumed next tick');
  assert.strictEqual(h.snapshots.length, 0, 'QoL snapshot must not run before the real save finishes');
  h.advance(20);
  assert.strictEqual(h.nativeCalls.length, 1);
  h.finishCall(0, true);
  assert.strictEqual(h.snapshots.length, 1, 'QoL captured exactly on real completion');
  assert.strictEqual(h.snapshots[0].data, null);
  assert.strictEqual(h.diag().realCompleted, 1);
  assert.strictEqual(delivered.length, 1);
}

// 8. Native mode / uninstall / disable switch: restore identity, clear timers, flush pending acks once.
{
  const h = harness(); h.load(); timing(h); h.advance(0);
  const wrapped = h.host.saveGlobalData;
  const acks = [];
  h.host.saveGlobalData(function (ok) { acks.push(ok); }, null);
  // Switch to native before the next-tick ack fires: callback must not hang.
  assert.strictEqual(h.ctx.WitchFlow.setAsyncSave(false), false);
  assert.deepStrictEqual(acks, [true], 'pending ack delivered exactly once on switch');
  assert.strictEqual(h.host.saveGlobalData, h.native, 'native identity restored');
  assert.strictEqual(h.timers.size, 0, 'all save timers cleared on switch');
  h.advance(1000);
  assert.strictEqual(h.nativeCalls.length, 0, 'pending debounced write cancelled in native mode');
  // Switching back re-wraps and works again.
  assert.strictEqual(h.ctx.WitchFlow.setAsyncSave(true), true);
  assert.notStrictEqual(h.host.saveGlobalData, h.native);
  assert.notStrictEqual(h.host.saveGlobalData, wrapped, 'fresh wrapper installed');
  h.host.saveGlobalData(function () {}, null);
  h.advance(0);
  h.advance(20);
  assert.strictEqual(h.nativeCalls.length, 1);
  h.finishCall(0, true);
  // Uninstall while a debounced save is pending: timers cleared, identity restored, no write.
  h.host.saveGlobalData(function () {}, null);
  h.advance(5);
  assert.strictEqual(h.ctx.WitchFlow.uninstall(), true);
  assert.strictEqual(h.host.saveGlobalData, h.native, 'native identity restored on uninstall');
  assert.strictEqual(h.timers.size, 0, 'timers cleared on uninstall');
  h.advance(2000);
  assert.strictEqual(h.nativeCalls.length, 1, 'no write after uninstall');
  assert.strictEqual(typeof h.ctx.WitchFlow.uninstall, 'function');
  h.ctx.WitchFlow.uninstall(); // idempotent
  // Reload while hooked: single layer, one real save per request, clean uninstall afterwards.
  const h2 = harness(); h2.load(); h2.advance(0);
  const first = h2.host.saveGlobalData;
  h2.load(); h2.advance(0);
  assert.notStrictEqual(h2.host.saveGlobalData, h2.native);
  h2.host.saveGlobalData(function () {}, null);
  h2.advance(0); h2.advance(1200);
  assert.strictEqual(h2.nativeCalls.length, 1, 'reload does not double-wrap the save hook');
  h2.finishCall(0, true);
  assert.strictEqual(h2.ctx.WitchFlow.uninstall(), true);
  assert.strictEqual(h2.host.saveGlobalData, h2.native, 'native restored after reloaded uninstall');
  assert.strictEqual(h2.timers.size, 0);
}

// 9. Sync throw / async failure: no crash, no double callback, counted, later requests retry.
{
  const h = harness(); h.load(); timing(h, { retryDelayMs: 50 }); h.advance(0);
  const acks = [];
  h.throwNext(1);
  h.host.saveGlobalData(function (ok) { acks.push(ok); }, null);
  h.advance(0);
  assert.deepStrictEqual(acks, [true]);
  h.advance(20); // real save starts and throws synchronously
  let d = h.diag();
  assert.strictEqual(d.realStarted, 1); assert.strictEqual(d.realFailed, 1); assert.strictEqual(d.syncErrors, 1);
  assert.strictEqual(d.pending, 0); assert.strictEqual(d.dirty, true); assert.strictEqual(d.ackErrors, 0);
  assert.match(d.lastError, /native-save-failed/);
  assert.strictEqual(acks.length, 1, 'no duplicate early callback on throw');
  // Automatic single retry outside battle.
  h.advance(49);
  assert.strictEqual(h.nativeCalls.length, 0);
  h.advance(1);
  assert.strictEqual(h.nativeCalls.length, 1, 'retry started after retry delay');
  h.finishCall(0, true);
  d = h.diag();
  assert.strictEqual(d.realCompleted, 1); assert.strictEqual(d.dirty, false); assert.strictEqual(d.pending, 0);
  assert.strictEqual(d.retriesScheduled, 1);
  // Repeated failures stop auto-retrying; a new request retries again and succeeds.
  h.throwNext(2);
  h.host.saveGlobalData(function (ok) { acks.push(ok); }, null);
  h.advance(0);
  h.advance(50); // debounce + minimum spacing, first fail
  h.advance(50); // auto retry fails
  d = h.diag();
  assert.strictEqual(d.syncErrors, 3); // 1 from before + 2 now
  assert.strictEqual(d.dirty, true);
  assert.strictEqual(h.pendingTimeouts(), 0, 'no runaway retry timer after repeated failure');
  h.advance(1000);
  assert.strictEqual(h.nativeCalls.length, 1, 'no further automatic attempts');
  h.host.saveGlobalData(function (ok) { acks.push(ok); }, null);
  h.advance(0);
  h.advance(50); // throwRemaining exhausted -> succeeds
  assert.strictEqual(h.nativeCalls.length, 2);
  h.finishCall(1, true);
  d = h.diag();
  assert.strictEqual(d.realCompleted, 2); assert.strictEqual(d.dirty, false);
  assert.deepStrictEqual(acks, [true, true, true], 'each request acknowledged once, always success');
  // Native callback reports failure: counted, acked game callback still true once, retried.
  h.host.saveGlobalData(function (ok) { acks.push(ok); }, null);
  h.advance(0);
  h.advance(50);
  assert.strictEqual(h.nativeCalls.length, 3);
  h.finishCall(2, false);
  d = h.diag();
  assert.strictEqual(d.realFailed, 4); assert.strictEqual(d.dirty, true); assert.strictEqual(d.realCompleted, 2);
  assert.strictEqual(acks.length, 4);
  h.advance(50);
  assert.strictEqual(h.nativeCalls.length, 4, 'failed native callback triggers retry');
  h.finishCall(3, true);
  assert.strictEqual(h.diag().realCompleted, 3); assert.strictEqual(h.diag().dirty, false);
  // Battle sync throw: no second attempt inside the same round, next round retries.
  const hb = harness({ battle: { state: 2, battleRound: 1, playerControlEnabled: true, inTurnStage: 2 } });
  hb.load(); timing(hb); hb.advance(0);
  hb.throwNext(1);
  hb.host.saveGlobalData(function () {}, null);
  hb.advance(0); hb.advance(20);
  assert.strictEqual(hb.diag().realFailed, 1); assert.strictEqual(hb.diag().syncErrors, 1);
  assert.strictEqual(hb.diag().battleRealStarted, 1); assert.strictEqual(hb.diag().dirty, true);
  hb.advance(1000);
  assert.strictEqual(hb.nativeCalls.length, 0, 'same round does not retry the real write');
  hb.ctx.GameBattle.battleRound = 2;
  hb.advance(270);
  assert.strictEqual(hb.nativeCalls.length, 1, 'next round checkpoint retries');
  hb.finishCall(0, true);
  assert.strictEqual(hb.diag().realCompleted, 1);
}

// 10. Legacy room/deal/native strategies remain selectable.
{
  // room: no writes in battle; one flush on battle exit; outside async.
  const hr = harness({ config: { saveMode: 'room', saveDebounceMs: 20, saveDebounceMaxMs: 100, saveMinIntervalMs: 50, saveRetryDelayMs: 50 }, battle: { state: 2, battleRound: 1, playerControlEnabled: true, inTurnStage: 2 } });
  hr.load(); hr.advance(0);
  for (let i = 0; i < 3; i++) hr.host.saveGlobalData(function () {}, null);
  hr.advance(0); hr.advance(2000);
  assert.strictEqual(hr.nativeCalls.length, 0, 'room mode suppresses all battle writes');
  assert.strictEqual(hr.diag().suppressedBattle, 3);
  hr.ctx.GameBattle.state = 0; hr.ctx.GameBattle.playerControlEnabled = false;
  hr.advance(250); hr.advance(20);
  assert.strictEqual(hr.nativeCalls.length, 1, 'room mode flushes once on battle exit');
  assert.strictEqual(hr.diag().battleExitsFlushed, 1);
  hr.finishCall(0, true);
  hr.gameState.value = 9;
  hr.host.saveGlobalData(function () {}, null);
  hr.advance(0); hr.advance(50);
  assert.strictEqual(hr.nativeCalls.length, 2, 'room mode still async outside battle');
  hr.finishCall(1, true);

  // deal: battle writes at a new-round checkpoint only when a request lands there; tail on exit.
  const hd = harness({ config: { saveMode: 'deal', saveDebounceMs: 20, saveDebounceMaxMs: 100, saveMinIntervalMs: 50, saveRetryDelayMs: 50 }, battle: { state: 2, battleRound: 1, playerControlEnabled: false, inTurnStage: 1 } });
  hd.load(); hd.advance(0);
  hd.host.saveGlobalData(function () {}, null);
  hd.advance(0);
  hd.ctx.GameBattle.playerControlEnabled = true; hd.ctx.GameBattle.inTurnStage = 2;
  hd.advance(600);
  assert.strictEqual(hd.nativeCalls.length, 0, 'deal mode watcher does not auto-save the round tail');
  hd.host.saveGlobalData(function () {}, null);
  hd.advance(0); hd.advance(20);
  assert.strictEqual(hd.nativeCalls.length, 1, 'deal checkpoint request writes once');
  hd.finishCall(0, true);
  hd.host.saveGlobalData(function () {}, null);
  hd.advance(0); hd.advance(1000);
  assert.strictEqual(hd.nativeCalls.length, 1, 'rest of round in deal mode is suppressed');
  hd.ctx.GameBattle.battleRound = 2;
  hd.host.saveGlobalData(function () {}, null);
  hd.advance(0); hd.advance(20);
  assert.strictEqual(hd.nativeCalls.length, 2, 'next round checkpoint writes again');
  hd.finishCall(1, true);
  hd.host.saveGlobalData(function () {}, null);
  hd.advance(0);
  hd.ctx.GameBattle.state = 0; hd.ctx.GameBattle.playerControlEnabled = false;
  hd.advance(250); hd.advance(20);
  assert.strictEqual(hd.nativeCalls.length, 3, 'deal mode flushes unsaved tail on battle exit');
  hd.finishCall(2, true);

  // native: no interception, sync semantics, no timers besides speed hook.
  const hn = harness({ config: { saveMode: 'native' }, battle: { state: 2, battleRound: 1, playerControlEnabled: true, inTurnStage: 2 } });
  hn.load(); hn.advance(0);
  assert.strictEqual(hn.host.saveGlobalData, hn.native);
  const got = [];
  const ret = hn.host.saveGlobalData(function (ok) { got.push(ok); }, null);
  assert.deepStrictEqual(ret, { token: 1 });
  assert.strictEqual(hn.nativeCalls.length, 1);
  hn.nativeCalls[0].callback(true);
  assert.deepStrictEqual(got, [true]);
  assert.strictEqual(hn.diag().requested, 0);
  assert.strictEqual(hn.timers.size, 0, 'native mode schedules no timers');
}

console.log('PASS WitchFlow async-save tests (11 groups)');
