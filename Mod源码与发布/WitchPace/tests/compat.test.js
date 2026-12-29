'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createCompat, version } = require('../src/compat.js');

function hasCode(code) {
  return function (error) {
    assert.equal(error.code, code);
    return true;
  };
}

function fakeTimers() {
  let nextId = 1;
  const scheduled = new Map();
  const cleared = [];
  return {
    setTimeout(fn, delay) {
      const id = nextId++;
      scheduled.set(id, { fn, delay });
      return id;
    },
    clearTimeout(id) {
      cleared.push(id);
      scheduled.delete(id);
    },
    fire(id) {
      const entry = scheduled.get(id);
      assert.ok(entry, 'timer should still be scheduled');
      scheduled.delete(id);
      return entry.fn();
    },
    scheduled,
    cleared
  };
}

test('UMD exposes a browser namespace and a Node factory without any project dependency', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'compat.js'), 'utf8');
  const browser = {};
  vm.runInNewContext(source, { window: browser });
  assert.equal(typeof browser.WitchPaceCompat.createCompat, 'function');
  assert.equal(browser.WitchPaceCompat.version, version);
  const instance = browser.WitchPaceCompat.createCompat();
  assert.equal(instance.getState().phase, 'disabled');
  assert.equal(typeof createCompat, 'function');
  assert.doesNotMatch(source, /WitchQoL|GameBattle|SinglePlayerGame/);
});

test('observer adapter passes arguments, dynamic this and the exact return value through, then restores the descriptor', () => {
  const compat = createCompat();
  const original = function (a, b) { return { receiver: this, values: [a, b], sum: this.base + a + b }; };
  const target = { base: 7, method: original };
  const beforeDescriptor = Object.getOwnPropertyDescriptor(target, 'method');
  const seen = { before: [], after: [] };
  compat.enable();
  const patch = compat.installMethod(target, 'method', {
    before(self, args) { seen.before.push({ self, args: Array.prototype.slice.call(args) }); },
    after(self, args, result) { seen.after.push({ self, args: Array.prototype.slice.call(args), result }); }
  });
  assert.equal(patch.installed, true);
  assert.equal(patch.shadowed, false);
  assert.notEqual(target.method, original);
  const receiver = { base: 10 };
  const result = target.method.call(receiver, 2, 3);
  assert.equal(result.receiver, receiver);
  assert.deepEqual(result.values, [2, 3]);
  assert.equal(result.sum, 15);
  assert.equal(seen.before.length, 1);
  assert.equal(seen.before[0].self, receiver);
  assert.deepEqual(seen.before[0].args, [2, 3]);
  assert.equal(seen.after[0].result, result);
  assert.equal(compat.getState().phase, 'active');
  compat.disable();
  assert.equal(target.method, original);
  assert.deepEqual(Object.getOwnPropertyDescriptor(target, 'method'), beforeDescriptor);
  assert.equal(compat.getState().patches.length, 0);
  assert.equal(target.method.call(receiver, 2, 3).sum, 15);
});

test('observer hook errors roll back our closure, preserve the native result and invoke native exactly once', () => {
  {
    const compat = createCompat();
    const bug = Object.assign(new Error('our before failed'), { code: 'E_TEST_BEFORE' });
    let nativeCalls = 0, afterCalls = 0;
    const original = function (n) { nativeCalls++; return n * 3; };
    const target = { method: original };
    compat.enable();
    compat.installMethod(target, 'method', {
      before() { throw bug; },
      after() { afterCalls++; }
    });
    assert.equal(target.method(4), 12);
    assert.equal(nativeCalls, 1);
    assert.equal(afterCalls, 0);
    const state = compat.getState();
    assert.equal(state.phase, 'failed');
    assert.equal(state.enabled, false);
    assert.equal(state.latched, true);
    assert.equal(state.lastError.code, 'E_TEST_BEFORE');
    assert.equal(state.lastError.where, 'hook.before');
    assert.equal(target.method, original);
    assert.equal(state.patches.length, 0);
    assert.equal(target.method(5), 15);
    assert.equal(nativeCalls, 2);
  }
  {
    const compat = createCompat();
    const bug = Object.assign(new Error('our after failed'), { code: 'E_TEST_AFTER' });
    let nativeCalls = 0;
    const reply = { exact: true };
    const original = function () { nativeCalls++; return reply; };
    const target = { method: original };
    compat.enable();
    compat.installMethod(target, 'method', { after() { throw bug; } });
    assert.equal(target.method(), reply);
    assert.equal(nativeCalls, 1);
    assert.equal(target.method, original);
    const state = compat.getState();
    assert.equal(state.phase, 'failed');
    assert.equal(state.lastError.code, 'E_TEST_AFTER');
    assert.equal(state.lastError.where, 'hook.after');
    assert.equal(nativeCalls, 1);
  }
  {
    const compat = createCompat();
    const bug = Object.assign(new Error('our around-before failed'), { code: 'E_TEST_AROUND_BEFORE' });
    let nativeCalls = 0;
    const original = function (n) { nativeCalls++; return n + 1; };
    const target = { method: original };
    compat.enable();
    compat.installMethod(target, 'method', { around() { throw bug; } });
    assert.equal(target.method(8), 9);
    assert.equal(nativeCalls, 1);
    assert.equal(target.method, original);
    const state = compat.getState();
    assert.equal(state.phase, 'failed');
    assert.equal(state.lastError.code, 'E_TEST_AROUND_BEFORE');
    assert.equal(state.lastError.where, 'hook.around');
  }
  {
    const compat = createCompat();
    const bug = Object.assign(new Error('our around-after failed'), { code: 'E_TEST_AROUND_AFTER' });
    let nativeCalls = 0;
    const original = function (n) { nativeCalls++; return n + 2; };
    const target = { method: original };
    compat.enable();
    compat.installMethod(target, 'method', { around(next) { next(); throw bug; } });
    assert.equal(target.method(8), 10);
    assert.equal(nativeCalls, 1);
    assert.equal(target.method, original);
    const state = compat.getState();
    assert.equal(state.phase, 'failed');
    assert.equal(state.lastError.code, 'E_TEST_AROUND_AFTER');
  }
  {
    const compat = createCompat();
    let nativeCalls = 0;
    const original = function (n) { nativeCalls++; return n * 5; };
    const target = { method: original };
    compat.enable();
    compat.installMethod(target, 'method', { around(next) { next(); return next(); } });
    assert.equal(target.method(2), 10);
    assert.equal(nativeCalls, 1);
    assert.equal(target.method, original);
    const state = compat.getState();
    assert.equal(state.phase, 'failed');
    assert.equal(state.lastError.code, 'E_NATIVE_TWICE');
    assert.equal(state.lastError.where, 'hook.around');
  }
});

test('a real native throw propagates unchanged and is not misclassified as our failure', () => {
  const compat = createCompat();
  const nativeBoom = new Error('native boom');
  let calls = 0, afterCalls = 0;
  const original = function () { calls++; throw nativeBoom; };
  const target = { method: original };
  compat.enable();
  compat.installMethod(target, 'method', { before() {}, after() { afterCalls++; } });
  assert.throws(() => target.method(), error => error === nativeBoom);
  assert.equal(calls, 1);
  assert.equal(afterCalls, 0);
  let state = compat.getState();
  assert.equal(state.enabled, true);
  assert.equal(state.latched, false);
  assert.equal(state.phase, 'active');
  assert.equal(state.lastError, null);
  assert.equal(state.patches.length, 1);
  assert.notEqual(target.method, original);
  const target2 = { method: function () { calls++; throw nativeBoom; } };
  const original2 = target2.method;
  compat.installMethod(target2, 'method', { around(next) { return next(); } });
  assert.throws(() => target2.method(), error => error === nativeBoom);
  state = compat.getState();
  assert.equal(state.phase, 'active');
  assert.equal(target2.method === original2, false);
  compat.disable();
  assert.equal(target.method, original);
  assert.equal(target2.method, original2);
});

test('claim registration, enable and disable are idempotent', () => {
  const compat = createCompat();
  let installs = 0, cleanups = 0, duplicateInstalls = 0;
  compat.defineCapability('pacing.turnWait', { description: 'demo' });
  const handle = compat.claim('pacing.turnWait', {
    id: 'pacing', priority: 10,
    install() { installs++; return () => { cleanups++; }; }
  });
  const duplicate = compat.claim('pacing.turnWait', {
    id: 'pacing', priority: 999,
    install() { duplicateInstalls++; }
  });
  assert.equal(duplicate, handle);
  assert.deepEqual({ ...handle }, { id: 'pacing', capability: 'pacing.turnWait', priority: 10 });
  assert.equal(compat.enable().phase, 'active');
  const epoch = compat.getState().epoch;
  assert.equal(installs, 1);
  assert.equal(duplicateInstalls, 0);
  compat.enable();
  assert.equal(installs, 1);
  assert.equal(compat.getState().epoch, epoch);
  assert.equal(compat.disable().phase, 'disabled');
  assert.equal(cleanups, 1);
  const disabledEpoch = compat.getState().epoch;
  compat.disable();
  assert.equal(cleanups, 1);
  assert.equal(compat.getState().epoch, disabledEpoch);
  compat.enable();
  assert.equal(installs, 2);
  assert.ok(compat.getState().epoch > disabledEpoch);
  const finalState = compat.uninstall();
  assert.equal(finalState.phase, 'uninstalled');
  assert.equal(cleanups, 2);
  compat.uninstall();
  assert.equal(cleanups, 2);
  assert.throws(() => compat.enable(), hasCode('E_UNINSTALLED'));
  assert.throws(() => compat.defineCapability('more'), hasCode('E_UNINSTALLED'));
  assert.throws(() => compat.claim('pacing.turnWait', { id: 'late', priority: 1 }), hasCode('E_UNINSTALLED'));
  assert.throws(() => compat.installMethod({}, 'x', { before() {} }), hasCode('E_UNINSTALLED'));
  assert.throws(() => compat.defer(() => {}), hasCode('E_UNINSTALLED'));
  assert.doesNotThrow(() => JSON.stringify(finalState));
});

test('priority chooses at enable, later claims stay dormant and only an explicit safe switch changes owner', () => {
  const compat = createCompat();
  const installs = [], cleanups = [];
  compat.defineCapability('turn-wait');
  compat.defineCapability('menu');
  const provider = id => ({
    id, priority: id === 'low' ? 10 : id === 'high' ? 20 : 30,
    install() { installs.push(id); return () => { cleanups.push(id); }; }
  });
  assert.throws(() => compat.claim('turn-wait', { id: 'bad', priority: Infinity }), hasCode('E_BAD_CLAIM'));
  assert.throws(() => compat.claim('missing', { id: 'bad', priority: 1 }), hasCode('E_UNKNOWN_CAPABILITY'));
  compat.claim('turn-wait', provider('low'));
  compat.claim('turn-wait', provider('high'));
  assert.throws(() => compat.claim('turn-wait', { id: 'tie', priority: 20, install() {} }), hasCode('E_PRIORITY_TIE'));
  compat.enable();
  assert.deepEqual(installs, ['high']);
  assert.equal(compat.getState().activeClaims['turn-wait'], 'high');
  compat.claim('turn-wait', provider('urgent'));
  compat.claim('menu', { id: 'menu-provider', priority: 5, install() { installs.push('menu'); } });
  let state = compat.getState();
  assert.deepEqual(installs, ['high']);
  assert.equal(state.activeClaims['turn-wait'], 'high');
  assert.equal(state.activeClaims.menu, undefined);
  assert.equal(state.claims.find(row => row.id === 'urgent').active, false);
  assert.equal(state.claims.find(row => row.id === 'menu-provider').active, false);
  assert.equal(compat.switchCapability('turn-wait'), true);
  assert.deepEqual(installs, ['high', 'urgent']);
  assert.deepEqual(cleanups, ['high']);
  state = compat.getState();
  assert.equal(state.activeClaims['turn-wait'], 'urgent');
  assert.equal(compat.switchCapability('turn-wait'), false);
  assert.equal(compat.switchCapability('menu'), true);
  assert.equal(compat.getState().activeClaims.menu, 'menu-provider');
  assert.throws(() => compat.switchCapability('unknown'), hasCode('E_UNKNOWN_CAPABILITY'));
  compat.disable();
  assert.deepEqual(cleanups.sort(), ['high', 'urgent']);
  assert.doesNotThrow(() => JSON.stringify(compat.getState()));
});

test('a later writer owns the slot: our saved wrapper is pure passthrough and teardown never clobbers the writer', () => {
  const compat = createCompat();
  let before = 0, after = 0;
  const target = { method(n) { return n * 2; } };
  const original = target.method;
  compat.enable();
  compat.installMethod(target, 'method', {
    before() { before++; },
    after() { after++; }
  });
  const savedWrapper = target.method;
  function foreign(n) { return 'foreign:' + savedWrapper.call(this, n + 1); }
  target.method = foreign;
  assert.equal(target.method(3), 'foreign:8');
  assert.equal(before, 0);
  assert.equal(after, 0);
  assert.equal(compat.getState().patches[0].shadowed, true);
  assert.equal(compat.getState().phase, 'active');
  compat.disable();
  assert.equal(target.method, foreign);
  assert.equal(target.method(4), 'foreign:10');
  assert.equal(savedWrapper.call(target, 5), 10);
  assert.equal(before, 0);
  assert.equal(after, 0);
  assert.equal(compat.getState().patches.length, 0);
});

test('once-ticket preserves this/args/return and a native throw, and never replays after invocation', () => {
  const compat = createCompat();
  compat.enable();
  const receiver = { base: 5 };
  let calls = 0, observed = null;
  const ticket = compat.defer(function (a, b) { calls++; observed = { self: this, args: [a, b] }; return this.base + a + b; }, receiver, [2, 3]);
  assert.equal(ticket.state, 'pending');
  assert.equal(compat.getState().tickets.pending, 1);
  assert.equal(ticket.resumeNativeOnce(), 10);
  assert.equal(observed.self, receiver);
  assert.deepEqual(observed.args, [2, 3]);
  assert.equal(ticket.state, 'resumed');
  assert.equal(ticket.resumeNativeOnce(), undefined);
  assert.equal(ticket.cancel(), false);
  assert.equal(calls, 1);
  const nativeBoom = new Error('deferred native boom');
  let throws = 0;
  const bad = compat.defer(function () { throws++; throw nativeBoom; });
  assert.throws(() => bad.resumeNativeOnce(), error => error === nativeBoom);
  assert.equal(bad.state, 'resumed');
  assert.equal(bad.resumeNativeOnce(), undefined);
  assert.equal(throws, 1);
  let state = compat.getState();
  assert.equal(state.phase, 'active');
  assert.equal(state.lastError, null);
  assert.deepEqual({ pending: state.tickets.pending, resumed: state.tickets.resumed, flushed: state.tickets.flushed }, { pending: 0, resumed: 2, flushed: 0 });
  compat.disable();
  state = compat.getState();
  assert.equal(state.phase, 'disabled');
});

test('cancel drops only that pending continuation; delayed tickets use host timers and teardown restores pending ones', () => {
  const timers = fakeTimers();
  const compat = createCompat({ setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout });
  compat.enable();
  let hits = 0;
  const first = compat.defer(() => ++hits, null, [], { delayMs: 25 });
  assert.equal(timers.scheduled.size, 1);
  assert.equal([...timers.scheduled.values()][0].delay, 25);
  timers.fire(first.id);
  assert.equal(hits, 1);
  assert.equal(first.state, 'resumed');
  first.resumeNativeOnce();
  assert.equal(hits, 1);
  const second = compat.defer(() => ++hits, null, [], { delayMs: 50 });
  assert.equal(second.cancel(), true);
  assert.equal(second.state, 'cancelled');
  assert.equal(second.resumeNativeOnce(), undefined);
  assert.equal(second.cancel(), false);
  assert.equal(timers.scheduled.has(second.id), false);
  assert.ok(timers.cleared.includes(second.id));
  assert.equal(hits, 1);
  const third = compat.defer(() => ++hits, null, [], { delayMs: 75 });
  assert.equal(timers.scheduled.has(third.id), true);
  const state = compat.disable();
  assert.equal(hits, 2);
  assert.equal(third.state, 'flushed');
  assert.equal(timers.scheduled.has(third.id), false);
  assert.ok(timers.cleared.includes(third.id));
  assert.equal(third.resumeNativeOnce(), undefined);
  assert.equal(state.tickets.pending, 0);
  assert.equal(state.tickets.cancelled, 1);
  assert.equal(state.tickets.flushed, 1);
  assert.equal(hits, 2);
  const noTimer = createCompat();
  noTimer.enable();
  assert.throws(() => noTimer.defer(() => {}, null, [], { delayMs: 1 }), hasCode('E_NO_TIMER'));
  assert.throws(() => noTimer.defer(() => {}, null, [], { delayMs: -1 }), hasCode('E_BAD_DELAY'));
  assert.equal(noTimer.getState().tickets.total, 0);
});

test('an adapter failure flushes still-pending native calls in reverse, once each, then latches and restores', () => {
  const compat = createCompat();
  const target = { method(n) { return n * 2; } };
  const original = target.method;
  compat.enable();
  const receiver = { name: 'ctx' };
  const order = [];
  function job(tag, throws) {
    return function (arg) {
      order.push(tag + ':' + this.name + ':' + arg);
      if (throws) throw new Error('native-' + tag);
      return tag;
    };
  }
  const first = compat.defer(job('one', false), receiver, ['a']);
  const second = compat.defer(job('two', false), receiver, ['b']);
  const third = compat.defer(job('three', true), receiver, ['c']);
  assert.equal(second.resumeNativeOnce(), 'two');
  assert.deepEqual(order, ['two:ctx:b']);
  order.length = 0;
  compat.installMethod(target, 'method', { after() { throw Object.assign(new Error('adapter failed'), { code: 'E_TEST_AFTER' }); } });
  assert.equal(target.method(4), 8);
  assert.deepEqual(order, ['three:ctx:c', 'one:ctx:a']);
  const state = compat.getState();
  assert.equal(state.phase, 'failed');
  assert.equal(state.lastError.code, 'E_TEST_AFTER');
  assert.equal(state.lastError.where, 'hook.after');
  assert.equal(state.tickets.pending, 0);
  assert.equal(state.tickets.resumed, 1);
  assert.equal(state.tickets.flushed, 2);
  assert.equal(state.flushErrors.length, 1);
  assert.equal(state.flushErrors[0].message, 'native-three');
  assert.equal(first.state, 'flushed');
  assert.equal(second.state, 'resumed');
  assert.equal(third.state, 'flushed');
  assert.equal(target.method, original);
  assert.equal(first.resumeNativeOnce(), undefined);
  assert.equal(third.resumeNativeOnce(), undefined);
  assert.equal(third.cancel(), false);
  assert.deepEqual(order, ['three:ctx:c', 'one:ctx:a']);
});

test('a failed enable rolls back earlier and partial resources and flushes tickets created during install', () => {
  const compat = createCompat();
  const events = [];
  const target = { m(n) { return 'm' + n; }, n(n) { return 'n' + n; } };
  const originalM = target.m, originalN = target.n;
  compat.defineCapability('first');
  compat.defineCapability('second');
  compat.claim('first', {
    id: 'first', priority: 1,
    install(ctx) {
      events.push('a-install');
      ctx.installMethod(target, 'm', { before() {} });
      ctx.onCleanup(() => events.push('a-clean'));
      return () => events.push('a-returned');
    }
  });
  const boom = Object.assign(new Error('install exploded'), { code: 'E_TEST_INSTALL' });
  compat.claim('second', {
    id: 'second', priority: 1,
    install(ctx) {
      events.push('b-install');
      ctx.installMethod(target, 'n', { before() {} });
      ctx.defer(function nativePart(name) { events.push('native:' + name); }, null, ['b1']);
      ctx.defer(function nativePart2(name) { events.push('native:' + name); }, null, ['b2']);
      throw boom;
    }
  });
  assert.throws(() => compat.enable(), error => error === boom);
  assert.deepEqual(events, ['a-install', 'b-install', 'native:b2', 'native:b1', 'a-returned', 'a-clean']);
  assert.equal(target.m, originalM);
  assert.equal(target.n, originalN);
  const state = compat.getState();
  assert.equal(state.phase, 'failed');
  assert.equal(state.latched, true);
  assert.equal(state.lastError.code, 'E_TEST_INSTALL');
  assert.equal(state.lastError.where, 'enable');
  assert.equal(state.patches.length, 0);
  assert.equal(state.tickets.pending, 0);
  assert.equal(state.tickets.flushed, 2);
  assert.throws(() => compat.switchCapability('first'), hasCode('E_DISABLED'));
});

test('epoch invalidates old continuations: disable flushes in reverse and re-enable does not revive them', () => {
  const compat = createCompat({ guard() { return { ok: true, revision: 'stable' }; } });
  compat.defineCapability('slot');
  let installs = 0;
  const contexts = [];
  compat.claim('slot', { id: 'owner', priority: 1, install(ctx) { installs++; contexts.push(ctx); } });
  compat.enable();
  const firstEpoch = compat.getState().epoch;
  const oldContext = contexts[0];
  const oldToken = oldContext.guard.token('battle');
  assert.equal(oldToken.valid(), true);
  const order = [];
  const older = compat.defer(name => order.push(name), null, ['older']);
  const newer = compat.defer(name => order.push(name), null, ['newer']);
  const disabled = compat.disable();
  assert.deepEqual(order, ['newer', 'older']);
  assert.ok(disabled.epoch > firstEpoch);
  assert.equal(older.state, 'flushed');
  assert.equal(oldToken.valid(), false);
  assert.equal(older.resumeNativeOnce(), undefined);
  assert.equal(newer.cancel(), false);
  compat.enable();
  assert.equal(installs, 2);
  const freshContext = contexts[1];
  assert.notEqual(freshContext, oldContext);
  order.length = 0;
  older.resumeNativeOnce();
  newer.resumeNativeOnce();
  assert.deepEqual(order, []);
  assert.throws(() => oldContext.defer(name => order.push(name), null, ['stale']), hasCode('E_STALE_CONTEXT'));
  assert.throws(() => oldContext.installMethod({ method() {} }, 'method', { before() {} }), hasCode('E_STALE_CONTEXT'));
  assert.throws(() => oldContext.onCleanup(() => order.push('stale-cleanup')), hasCode('E_STALE_CONTEXT'));
  assert.throws(() => oldContext.guard.token('battle'), hasCode('E_STALE_CONTEXT'));
  assert.equal(oldToken.valid(), false);
  assert.equal(freshContext.guard.token('battle').valid(), true);
  assert.deepEqual(order, []);
  const fresh = compat.defer(name => order.push(name), null, ['fresh']);
  assert.equal(fresh.resumeNativeOnce(), 1);
  assert.deepEqual(order, ['fresh']);
  const oldEpoch = firstEpoch;
  assert.ok(compat.getState().epoch > oldEpoch);
});

test('around(next) can hand the native continuation to a ticket; pending work blocks explicit switching', () => {
  const compat = createCompat();
  compat.defineCapability('slot');
  compat.claim('slot', { id: 'owner', priority: 1 });
  const target = { factor: 3, method(n) { nativeCalls++; return this.factor * n; } };
  let nativeCalls = 0, held = null, deferMode = true;
  const original = target.method;
  compat.enable();
  compat.installMethod(target, 'method', {
    around(next, self, args, ctx) {
      if (!deferMode) return next();
      held = ctx.defer(next);
      return 'held';
    }
  });
  assert.equal(target.method(4), 'held');
  assert.equal(nativeCalls, 0);
  assert.equal(held.state, 'pending');
  assert.throws(() => compat.switchCapability('slot'), hasCode('E_BUSY'));
  assert.equal(target.method(5), 'held');
  const second = held;
  assert.equal(second.resumeNativeOnce(), 15);
  assert.equal(nativeCalls, 1);
  assert.equal(second.resumeNativeOnce(), undefined);
  assert.equal(nativeCalls, 1);
  assert.equal(compat.getState().tickets.pending, 1);
  const savedFirst = compat.getState();
  assert.equal(savedFirst.phase, 'active');
  compat.disable();
  assert.equal(nativeCalls, 2);
  assert.equal(target.method, original);
  assert.equal(target.method(2), 6);
  assert.equal(nativeCalls, 3);
});

test('the read-only guard is host-injected, frozen, revision-aware and never latches on a false or throwing reader', () => {
  let mode = { ok: true, reason: 'safe-battle', revision: 'r1' };
  let reads = 0, shouldThrow = false;
  const compat = createCompat({
    guard(request) {
      reads++;
      assert.equal(Object.isFrozen(request), true);
      if (shouldThrow) throw new Error('reader failed');
      return mode;
    }
  });
  const inactive = compat.guard.snapshot('battle');
  assert.equal(Object.isFrozen(inactive), true);
  assert.equal(inactive.ok, false);
  assert.equal(inactive.reason, 'inactive');
  assert.equal(reads, 0);
  compat.enable();
  let snap = compat.guard.snapshot('battle');
  assert.equal(snap.ok, true);
  assert.equal(snap.reason, 'safe-battle');
  assert.equal(snap.revision, 'r1');
  assert.equal(snap.tag, 'battle');
  assert.equal(reads, 1);
  const first = compat.guard.token('battle');
  assert.equal(first.valid(), true);
  mode = { ok: true, reason: 'safe-battle', revision: 'r2' };
  assert.equal(first.valid(), false);
  const second = compat.guard.token('battle');
  assert.equal(second.valid(), true);
  mode = { ok: false, reason: 'not-a-safe-battle', revision: 'r2' };
  assert.equal(second.valid(), false);
  snap = compat.guard.snapshot('battle');
  assert.equal(snap.ok, false);
  assert.equal(snap.reason, 'not-a-safe-battle');
  shouldThrow = true;
  snap = compat.guard.snapshot('battle');
  assert.equal(snap.ok, false);
  assert.equal(snap.reason, 'guard-threw');
  let state = compat.getState();
  assert.equal(state.phase, 'active');
  assert.equal(state.lastError, null);
  assert.equal(state.guard.errors, 1);
  assert.equal(state.guard.last.reason, 'guard-threw');
  shouldThrow = false;
  mode = { ok: true, revision: 'r3' };
  const third = compat.guard.token('runtime');
  assert.equal(third.valid(), true);
  compat.disable();
  assert.equal(third.valid(), false);
  state = compat.getState();
  assert.equal(state.phase, 'disabled');
});

test('teardown runs each claim cleanup in reverse registration order and a cleanup error still restores owned methods', () => {
  {
    const compat = createCompat();
    const events = [];
    compat.defineCapability('slot');
    compat.claim('slot', {
      id: 'owner', priority: 1,
      install(ctx) {
        ctx.onCleanup(() => events.push('ctx-1'));
        ctx.onCleanup(() => events.push('ctx-2'));
        return () => events.push('returned');
      }
    });
    compat.enable();
    const state = compat.uninstall();
    assert.deepEqual(events, ['returned', 'ctx-2', 'ctx-1']);
    assert.equal(state.phase, 'uninstalled');
    compat.uninstall();
    assert.deepEqual(events, ['returned', 'ctx-2', 'ctx-1']);
  }
  {
    const compat = createCompat();
    let cleanups = 0;
    const target = { method(n) { return n + 1; } };
    const original = target.method;
    compat.defineCapability('slot');
    compat.claim('slot', {
      id: 'owner', priority: 1,
      install(ctx) {
        ctx.installMethod(target, 'method', { before() {} });
        return () => { cleanups++; throw new Error('cleanup failed'); };
      }
    });
    compat.enable();
    const state = compat.disable();
    assert.equal(cleanups, 1);
    assert.equal(state.enabled, false);
    assert.equal(state.latched, true);
    assert.equal(state.phase, 'failed');
    assert.equal(state.lastError.code, 'E_CLEANUP');
    assert.equal(state.cleanupErrors.length, 1);
    assert.equal(state.cleanupErrors[0].message, 'cleanup failed');
    assert.equal(target.method, original);
    assert.equal(state.patches.length, 0);
    assert.equal(state.tickets.pending, 0);
  }
});
