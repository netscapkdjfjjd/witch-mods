/*! WitchPace v0.2.0 | bundled from src/compat.js + src/native-ui.js + src/pace.js + src/main.js | sources dcb62ce0f15d7702 */
(function (rootWindow) {
  'use strict';
  var nodeRequire = typeof require === 'function' ? require : null;
  if (!nodeRequire) throw new Error("WitchPace must run in the game Node/Node-WebKit context");
  // Each embedded UMD gets private CommonJS locals. Never replace the loader outer module.exports.
  function loadCompat(module, exports, require) {
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WitchPaceCompat = factory();
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var VERSION = '0.1.0';

  function failure(code, message, cause) {
    var error = new Error(message);
    error.code = code;
    if (cause !== undefined) error.cause = cause;
    return error;
  }

  function errorInfo(error, where) {
    try {
      if (error && typeof error === 'object') {
        return {
          name: String(error.name || 'Error'),
          code: error.code == null ? null : String(error.code),
          message: String(error.message == null ? error : error.message),
          where: where || 'internal'
        };
      }
      return { name: 'Error', code: null, message: String(error), where: where || 'internal' };
    } catch (_) {
      return { name: 'Error', code: null, message: 'unprintable error', where: where || 'internal' };
    }
  }

  function createCompat(host) {
    if (host == null) host = {};
    if (typeof host !== 'object' && typeof host !== 'function') throw new TypeError('host must be an object');

    var state = {
      enabled: false, latched: false, uninstalled: false, epoch: 0, phase: 'disabled',
      tearingDown: false, hookDepth: 0, lastError: null, cleanupErrors: [], flushErrors: []
    };
    var caps = Object.create(null), capOrder = [], allClaims = [];
    var activePatches = [], pendingTickets = [], globalResources = [];
    var hookSeq = 0, ticketSeq = 0, guardSeq = 0, guardTokenSeq = 0;
    var lastGuard = null, guardFailure = null;
    var counts = {
      enables: 0, disables: 0, hookFailures: 0,
      tickets: { total: 0, resumed: 0, cancelled: 0, flushed: 0 },
      guard: { snapshots: 0, errors: 0 }
    };

    function getPhase() {
      if (state.uninstalled) return 'uninstalled';
      if (state.latched) return 'failed';
      return state.enabled ? 'active' : 'disabled';
    }

    function notify(kind) {
      if (typeof host.onChange !== 'function') return;
      try { host.onChange(getState(), kind); } catch (_) { /* UI notification is never part of the transaction. */ }
    }

    function reportFailure(info) {
      if (typeof host.onError !== 'function') return;
      try { host.onError(info, getState()); } catch (_) {}
    }

    function assertNotUninstalled() {
      if (state.uninstalled) throw failure('E_UNINSTALLED', 'compat layer has been uninstalled');
    }

    function assertEnabled() {
      assertNotUninstalled();
      if (!state.enabled || state.latched || state.tearingDown) throw failure('E_DISABLED', 'compat layer is not active');
    }

    function assertClaimUsable(claim, expectedEpoch) {
      if (!claim) return;
      if (expectedEpoch !== undefined && expectedEpoch !== null &&
          (state.epoch !== expectedEpoch || claim.ctxEpoch !== expectedEpoch)) {
        throw failure('E_STALE_CONTEXT', 'claim context belongs to an old enable generation');
      }
      if (!claim.active && !claim.installing) throw failure('E_CLAIM_INACTIVE', 'claim is not installed');
    }

    function addCleanup(claim, fn) {
      var used = false;
      function once() {
        if (used) return undefined;
        used = true;
        return fn();
      }
      if (claim) claim.resources.push(once); else globalResources.push(once);
      return once;
    }

    function defineCapability(name, spec) {
      assertNotUninstalled();
      if (typeof name !== 'string' || !name.trim()) throw failure('E_BAD_CAPABILITY', 'capability name must be a non-empty string');
      if (caps[name]) return caps[name].publicInfo;
      if (spec != null && typeof spec !== 'object') throw failure('E_BAD_CAPABILITY', 'capability spec must be an object');
      var cap = { name: name, claims: [], activeId: null, publicInfo: null };
      cap.publicInfo = Object.freeze({
        name: name,
        exclusive: true,
        description: spec && typeof spec.description === 'string' ? spec.description : ''
      });
      caps[name] = cap;
      capOrder.push(cap);
      return cap.publicInfo;
    }

    function claim(name, provider) {
      assertNotUninstalled();
      var cap = caps[name];
      if (!cap) throw failure('E_UNKNOWN_CAPABILITY', 'unknown capability: ' + String(name));
      if (!provider || typeof provider !== 'object') throw failure('E_BAD_CLAIM', 'claim provider must be an object');
      if (typeof provider.id !== 'string' || !provider.id.trim()) throw failure('E_BAD_CLAIM', 'claim id must be a non-empty string');
      if (typeof provider.priority !== 'number' || !isFinite(provider.priority)) throw failure('E_BAD_CLAIM', 'claim priority must be a finite number');
      if (provider.install !== undefined && typeof provider.install !== 'function') throw failure('E_BAD_CLAIM', 'claim install must be a function');
      var i;
      for (i = 0; i < cap.claims.length; i++) {
        if (cap.claims[i].id === provider.id) return cap.claims[i].handle;
        if (cap.claims[i].priority === provider.priority) {
          throw failure('E_PRIORITY_TIE', 'two claims for ' + name + ' have the same priority');
        }
      }
      var record = {
        id: provider.id, priority: provider.priority, install: provider.install || null,
        cap: cap, active: false, installing: false, resources: [], ctx: null, ctxEpoch: null, handle: null
      };
      record.handle = Object.freeze({ id: provider.id, capability: name, priority: provider.priority });
      cap.claims.push(record);
      allClaims.push(record);
      return record.handle;
    }

    function highestClaim(cap) {
      var best = null;
      for (var i = 0; i < cap.claims.length; i++) {
        var item = cap.claims[i];
        if (!best || item.priority > best.priority) best = item;
        else if (item.priority === best.priority) throw failure('E_PRIORITY_TIE', 'ambiguous top claim for ' + cap.name);
      }
      return best;
    }

    function makeContext(claim) {
      var contextEpoch = state.epoch;
      function live() {
        assertEnabled();
        assertClaimUsable(claim, contextEpoch);
      }
      function contextSnapshot(tag) { live(); return snapshotGuard(tag); }
      function contextToken(tag) { live(); return issueGuardToken(tag); }
      var ctx = {
        epoch: contextEpoch,
        claim: claim.handle,
        guard: Object.freeze({ snapshot: contextSnapshot, token: contextToken }),
        snapshotGuard: contextSnapshot,
        guardToken: contextToken,
        installMethod: function (target, key, adapter) { return installMethodWith(claim, target, key, adapter, contextEpoch); },
        defer: function (original, thisArg, args, options) { return deferWith(claim, original, thisArg, args, options, contextEpoch); },
        onCleanup: function (fn) {
          live();
          if (typeof fn !== 'function') throw failure('E_BAD_CLEANUP', 'cleanup must be a function');
          return addCleanup(claim, fn);
        }
      };
      // Bind the public context to this install generation; a saved ctx is not reusable
      // after disable/failure/re-enable, even when the same claim is activated again.
      claim.ctx = Object.freeze(ctx);
      claim.ctxEpoch = contextEpoch;
      return claim.ctx;
    }

    function runClaimResources(claim, errors) {
      while (claim.resources.length) {
        var fn = claim.resources.pop();
        try { fn(); } catch (error) { errors.push(errorInfo(error, 'cleanup')); }
      }
      claim.active = false;
      claim.installing = false;
    }

    function cleanupAll(errors) {
      var i;
      for (i = allClaims.length - 1; i >= 0; i--) runClaimResources(allClaims[i], errors);
      while (globalResources.length) {
        var fn = globalResources.pop();
        try { fn(); } catch (error) { errors.push(errorInfo(error, 'cleanup')); }
      }
      for (i = 0; i < capOrder.length; i++) capOrder[i].activeId = null;
      activePatches.length = 0;
    }

    function clearTicketTimer(rec) {
      if (!rec.hasTimer) return;
      var id = rec.timer;
      rec.hasTimer = false;
      rec.timer = null;
      if (typeof host.clearTimeout !== 'function') return;
      // A missed clearTimeout is harmless: the ticket is already committed and a late callback is a no-op.
      try { host.clearTimeout(id); } catch (_) {}
    }

    function removePending(rec) {
      var index = pendingTickets.indexOf(rec);
      if (index !== -1) pendingTickets.splice(index, 1);
    }

    function resumeTicket(rec, force, finalState) {
      if (rec.state !== 'pending') return undefined;
      if (!force && (!state.enabled || state.latched || state.tearingDown || state.uninstalled || rec.epoch !== state.epoch)) return undefined;
      clearTicketTimer(rec);
      rec.state = finalState;
      removePending(rec);
      if (finalState === 'flushed') counts.tickets.flushed++;
      else counts.tickets.resumed++;
      notify('ticket-' + finalState);
      // State is committed before the call: re-entry, throws and failures cannot replay it.
      return Reflect.apply(rec.original, rec.thisArg, rec.args);
    }

    function cancelTicket(rec) {
      if (rec.state !== 'pending' || state.tearingDown) return false; // teardown owns pending native restoration
      clearTicketTimer(rec);
      rec.state = 'cancelled';
      removePending(rec);
      counts.tickets.cancelled++;
      notify('ticket-cancelled');
      return true;
    }

    function flushPending(errors) {
      var list = pendingTickets.slice().reverse();
      for (var i = 0; i < list.length; i++) {
        var rec = list[i];
        if (rec.state !== 'pending') continue;
        try { resumeTicket(rec, true, 'flushed'); }
        catch (error) { errors.push(errorInfo(error, 'ticket.flush')); }
      }
    }

    function deferWith(claim, original, thisArg, args, options, expectedEpoch) {
      assertEnabled();
      assertClaimUsable(claim, expectedEpoch);
      if (typeof original !== 'function') throw failure('E_BAD_TICKET', 'deferred original must be a function');
      options = options || {};
      if (typeof options !== 'object') throw failure('E_BAD_TICKET', 'ticket options must be an object');
      var argList;
      if (args == null) argList = [];
      else if (Array.isArray(args)) argList = args.slice();
      else if (typeof args === 'object' || typeof args === 'function') argList = Array.prototype.slice.call(args);
      else throw failure('E_BAD_TICKET', 'deferred args must be array-like');
      var delay = options.delayMs;
      if (delay !== undefined && delay !== null) {
        if (typeof delay !== 'number' || !isFinite(delay) || delay < 0) throw failure('E_BAD_DELAY', 'delayMs must be a finite non-negative number');
        if (typeof host.setTimeout !== 'function') throw failure('E_NO_TIMER', 'host.setTimeout is required for delayed tickets');
      }
      var rec = {
        id: ++ticketSeq, original: original, thisArg: thisArg, args: argList,
        owner: claim || null, epoch: state.epoch, state: 'pending', timer: null, hasTimer: false
      };
      pendingTickets.push(rec);
      counts.tickets.total++;
      var ticket = { resumeNativeOnce: function () { return resumeTicket(rec, false, 'resumed'); }, cancel: function () { return cancelTicket(rec); } };
      Object.defineProperty(ticket, 'id', { value: rec.id, enumerable: true });
      Object.defineProperty(ticket, 'state', { enumerable: true, get: function () { return rec.state; } });
      ticket = Object.freeze(ticket);
      if (delay !== undefined && delay !== null) {
        try {
          var timerId = host.setTimeout(function () { resumeTicket(rec, false, 'resumed'); }, delay);
          if (rec.state === 'pending') { rec.timer = timerId; rec.hasTimer = true; }
        } catch (error) {
          if (rec.state !== 'pending') throw error;
          rec.state = 'cancelled';
          removePending(rec);
          counts.tickets.cancelled++;
          throw failure('E_TIMER_SCHEDULE', 'host.setTimeout failed', error);
        }
      }
      notify('ticket-created');
      return ticket;
    }

    function normalizeAdapter(adapter) {
      if (!adapter || typeof adapter !== 'object') throw failure('E_BAD_ADAPTER', 'adapter must be an object');
      var before = adapter.before, after = adapter.after, around = adapter.around;
      if (before !== undefined && typeof before !== 'function') throw failure('E_BAD_ADAPTER', 'before must be a function');
      if (after !== undefined && typeof after !== 'function') throw failure('E_BAD_ADAPTER', 'after must be a function');
      if (around !== undefined && typeof around !== 'function') throw failure('E_BAD_ADAPTER', 'around must be a function');
      if (around && (before || after)) throw failure('E_BAD_ADAPTER', 'around cannot be combined with before/after');
      if (!around && !before && !after) throw failure('E_BAD_ADAPTER', 'adapter needs before, after or around');
      return { before: before || null, after: after || null, around: around || null };
    }

    function descriptorFor(target, key) {
      var owner = target;
      while (owner != null) {
        var desc = Object.getOwnPropertyDescriptor(owner, key);
        if (desc) return { own: owner === target, desc: desc };
        owner = Object.getPrototypeOf(owner);
      }
      return null;
    }

    function restorePatch(rec) {
      if (!rec.installed) return;
      rec.installed = false;
      var index = activePatches.indexOf(rec);
      if (index !== -1) activePatches.splice(index, 1);
      var target = rec.target, key = rec.key;
      if (target[key] !== rec.wrapper) return; // A later writer owns the slot now; never unwrap it.
      if (rec.own) Object.defineProperty(target, key, rec.own);
      else if (!delete target[key]) throw failure('E_RESTORE_FAILED', 'could not remove wrapper property');
      if (target[key] !== rec.original) throw failure('E_RESTORE_FAILED', 'restored value does not match original');
    }

    function runAround(rec, self, args) {
      var calls = 0, nativeDone = false, nativeThrew = false, nativeError = null, nativeResult;
      function next() {
        if (calls !== 0) throw failure('E_NATIVE_TWICE', 'next() may only be called once');
        calls = 1;
        try {
          nativeResult = Reflect.apply(rec.original, self, args);
          nativeDone = true;
          return nativeResult;
        } catch (error) {
          nativeDone = true;
          nativeThrew = true;
          nativeError = error;
          throw error;
        }
      }
      try {
        return rec.adapter.around.call(rec.adapter, next, self, args, rec.ctx);
      } catch (error) {
        if (nativeThrew && error === nativeError) throw error; // Real native throw: no rollback.
        counts.hookFailures++;
        failInternal(error, 'hook.around', rec);
        if (nativeDone) {
          if (nativeThrew) throw nativeError;
          return nativeResult;
        }
        // Adapter failed before invoking native. Rollback happened; preserve the native call once.
        return Reflect.apply(rec.original, self, args);
      }
    }

    function installMethodWith(claim, target, key, rawAdapter, expectedEpoch) {
      assertEnabled();
      assertClaimUsable(claim, expectedEpoch);
      if (target == null || (typeof target !== 'object' && typeof target !== 'function')) throw failure('E_UNSUPPORTED_METHOD', 'target must be an object');
      var adapter = normalizeAdapter(rawAdapter);
      var found = descriptorFor(target, key);
      if (!found || !('value' in found.desc) || typeof found.desc.value !== 'function') throw failure('E_UNSUPPORTED_METHOD', 'target slot must contain a function value');
      if (!found.desc.writable) throw failure('E_UNSUPPORTED_METHOD', 'target slot must be writable');
      if (!found.own && !Object.isExtensible(target)) throw failure('E_UNSUPPORTED_METHOD', 'target must be extensible to shadow an inherited method');
      for (var i = 0; i < activePatches.length; i++) {
        if (activePatches[i].target === target && activePatches[i].key === key) throw failure('E_ALREADY_PATCHED', 'slot already has a compat wrapper');
      }
      var original = found.desc.value;
      var rec = {
        id: ++hookSeq, target: target, key: key, original: original, own: found.own ? Object.getOwnPropertyDescriptor(target, key) : null,
        adapter: adapter, owner: claim || null, ctx: claim ? claim.ctx : rootContext, epoch: state.epoch, installed: false, wrapper: null
      };
      var wrapper = function () {
        if (!rec.installed || !state.enabled || state.latched || state.tearingDown || rec.epoch !== state.epoch || target[key] !== wrapper) {
          return Reflect.apply(original, this, arguments);
        }
        state.hookDepth++;
        try {
          if (adapter.around) return runAround(rec, this, arguments);
          if (adapter.before) {
            try { adapter.before.call(adapter, this, arguments); }
            catch (error) {
              counts.hookFailures++;
              failInternal(error, 'hook.before', rec);
              return Reflect.apply(original, this, arguments);
            }
            if (!rec.installed || !state.enabled || state.latched || rec.epoch !== state.epoch) return Reflect.apply(original, this, arguments);
          }
          var result = Reflect.apply(original, this, arguments); // native throws escape unchanged
          if (adapter.after && rec.installed && state.enabled && !state.latched && !state.tearingDown && rec.epoch === state.epoch) {
            try { adapter.after.call(adapter, this, arguments, result); }
            catch (error) { counts.hookFailures++; failInternal(error, 'hook.after', rec); }
          }
          return result;
        } finally { state.hookDepth--; }
      };
      rec.wrapper = wrapper;
      target[key] = wrapper;
      if (target[key] !== wrapper) throw failure('E_INSTALL_FAILED', 'target did not accept wrapper');
      rec.installed = true;
      activePatches.push(rec);
      var revoked = false;
      function revoke() {
        if (revoked) return;
        revoked = true;
        restorePatch(rec);
      }
      addCleanup(claim, revoke);
      return Object.freeze({
        id: rec.id, key: key, revoke: revoke,
        get installed() { return rec.installed; },
        get shadowed() { return rec.installed && target[key] !== wrapper; }
        });
    }

    function activateCapability(cap) {
      var claim = highestClaim(cap);
      if (!claim) return false;
      claim.installing = true;
      makeContext(claim);
      try {
        var cleanup = claim.install ? claim.install.call(null, claim.ctx) : undefined;
        if (cleanup != null && typeof cleanup !== 'function') throw failure('E_BAD_CLEANUP', 'install must return a cleanup function or nothing');
        if (cleanup) addCleanup(claim, cleanup);
      } finally { claim.installing = false; }
      claim.active = true;
      cap.activeId = claim.id;
      return true;
    }

    function failInternal(error, where, rec) {
      if (state.tearingDown) return;
      var info = errorInfo(error, where);
      state.enabled = false;
      state.latched = true;
      state.epoch++;
      state.tearingDown = true;
      state.lastError = info;
      var cleanupErrors = [], flushErrors = [];
      flushPending(flushErrors);
      cleanupAll(cleanupErrors);
      state.cleanupErrors = cleanupErrors;
      state.flushErrors = flushErrors;
      state.tearingDown = false;
      state.phase = getPhase();
      notify('failed');
      reportFailure(info);
    }

    function enable() {
      assertNotUninstalled();
      if (state.tearingDown) throw failure('E_BUSY', 'compat layer is tearing down');
      if (state.enabled && !state.latched) return getState();
      if (state.hookDepth > 0) throw failure('E_BUSY', 'cannot enable from inside a hook');
      state.enabled = true;
      state.latched = false;
      state.epoch++;
      state.lastError = null;
      state.cleanupErrors = [];
      state.flushErrors = [];
      state.phase = getPhase();
      counts.enables++;
      try {
        for (var i = 0; i < capOrder.length; i++) activateCapability(capOrder[i]);
      } catch (error) {
        failInternal(error, 'enable', null);
        throw error;
      }
      notify('enabled');
      return getState();
    }

    function disable() {
      if (state.uninstalled || state.tearingDown || !state.enabled) return getState();
      state.enabled = false;
      state.epoch++;
      state.tearingDown = true;
      counts.disables++;
      var cleanupErrors = [], flushErrors = [];
      flushPending(flushErrors);
      cleanupAll(cleanupErrors);
      state.tearingDown = false;
      state.flushErrors = flushErrors;
      state.cleanupErrors = cleanupErrors;
      if (cleanupErrors.length) {
        state.latched = true;
        state.lastError = { name: 'Error', code: 'E_CLEANUP', message: cleanupErrors[0].message, where: cleanupErrors[0].where };
      }
      state.phase = getPhase();
      notify('disabled');
      return getState();
    }

    function uninstall() {
      if (state.uninstalled) return getState();
      if (state.enabled) disable();
      state.uninstalled = true;
      state.enabled = false;
      state.epoch++;
      state.phase = getPhase();
      notify('uninstalled');
      return getState();
    }

    function switchCapability(name) {
      assertEnabled();
      var cap = caps[name];
      if (!cap) throw failure('E_UNKNOWN_CAPABILITY', 'unknown capability: ' + String(name));
      if (state.hookDepth > 0 || pendingTickets.length > 0) throw failure('E_BUSY', 'cannot switch while a hook or deferred call is in flight');
      var next = highestClaim(cap);
      if (!next) return false;
      if (cap.activeId === next.id) return false;
      var i;
      if (cap.activeId) {
        var old = null;
        for (i = 0; i < cap.claims.length; i++) if (cap.claims[i].id === cap.activeId) old = cap.claims[i];
        if (old) {
          old.active = false;
          var cleanupErrors = [];
          runClaimResources(old, cleanupErrors);
          if (cleanupErrors.length) {
            var cleanupError = failure('E_CLEANUP', 'old provider cleanup failed', new Error(cleanupErrors[0].message));
            failInternal(cleanupError, 'switch.cleanup', null);
            throw cleanupError;
          }
        }
        cap.activeId = null;
      }
      try { activateCapability(cap); }
      catch (error) { failInternal(error, 'switch', null); throw error; }
      notify('switched');
      return true;
    }

    function snapshotGuard(tag) {
      guardSeq++;
      counts.guard.snapshots++;
      var normalizedTag = tag == null ? null : String(tag);
      var snap;
      if (!state.enabled || state.latched || state.tearingDown || state.uninstalled) {
        snap = { ok: false, reason: 'inactive', revision: null, epoch: state.epoch, seq: guardSeq, tag: normalizedTag };
      } else if (typeof host.guard !== 'function') {
        snap = { ok: false, reason: 'no-reader', revision: null, epoch: state.epoch, seq: guardSeq, tag: normalizedTag };
      } else {
        try {
          var request = Object.freeze({ epoch: state.epoch, seq: guardSeq, tag: normalizedTag });
          var raw = host.guard(request);
          var ok = raw === true || !!(raw && typeof raw === 'object' && raw.ok === true);
          var revision = raw && typeof raw === 'object' && raw.revision !== undefined ? raw.revision : null;
          var badRevision = revision !== null && typeof revision !== 'string' && typeof revision !== 'number' && typeof revision !== 'boolean';
          if (badRevision) snap = { ok: false, reason: 'invalid-revision', revision: null, epoch: state.epoch, seq: guardSeq, tag: normalizedTag };
          else snap = { ok: ok, reason: raw && typeof raw === 'object' && typeof raw.reason === 'string' ? raw.reason : (ok ? 'safe' : 'unsafe'), revision: revision, epoch: state.epoch, seq: guardSeq, tag: normalizedTag };
        } catch (error) {
          counts.guard.errors++;
          guardFailure = errorInfo(error, 'guard');
          snap = { ok: false, reason: 'guard-threw', revision: null, epoch: state.epoch, seq: guardSeq, tag: normalizedTag };
        }
      }
      snap = Object.freeze(snap);
      lastGuard = snap;
      return snap;
    }

    function issueGuardToken(tag) {
      var initial = snapshotGuard(tag);
      var token = {
        id: ++guardTokenSeq,
        epoch: initial.epoch,
        snapshot: initial,
        valid: function () {
          if (!initial.ok || !state.enabled || state.latched || state.tearingDown || state.uninstalled || state.epoch !== initial.epoch) return false;
          var current = snapshotGuard(tag);
          return current.ok && current.epoch === initial.epoch && current.revision === initial.revision;
        }
      };
      return Object.freeze(token);
    }

    function getState() {
      var i;
      var activeClaims = {};
      var capabilityRows = [];
      for (i = 0; i < capOrder.length; i++) capabilityRows.push({ name: capOrder[i].name, activeId: capOrder[i].activeId });
      var claimRows = [];
      for (i = 0; i < allClaims.length; i++) {
        var c = allClaims[i];
        if (c.active) activeClaims[c.cap.name] = c.id;
        claimRows.push({ id: c.id, capability: c.cap.name, priority: c.priority, active: c.active, installing: c.installing });
      }
      var patchRows = [];
      for (i = 0; i < activePatches.length; i++) {
        var p = activePatches[i];
        var shadowed = false;
        try { shadowed = p.target[p.key] !== p.wrapper; } catch (_) { shadowed = true; }
        patchRows.push({ id: p.id, key: String(p.key), owner: p.owner ? p.owner.id : null, shadowed: shadowed });
      }
      function copyError(info) { return info ? { name: info.name, code: info.code, message: info.message, where: info.where } : null; }
      var cleanupRows = [], flushRows = [];
      for (i = 0; i < state.cleanupErrors.length; i++) cleanupRows.push(copyError(state.cleanupErrors[i]));
      for (i = 0; i < state.flushErrors.length; i++) flushRows.push(copyError(state.flushErrors[i]));
      return {
        version: VERSION, enabled: state.enabled, latched: state.latched, uninstalled: state.uninstalled,
        phase: getPhase(), epoch: state.epoch,
        capabilities: capabilityRows, activeClaims: activeClaims, claims: claimRows, patches: patchRows,
        tickets: { pending: pendingTickets.length, total: counts.tickets.total, resumed: counts.tickets.resumed, cancelled: counts.tickets.cancelled, flushed: counts.tickets.flushed },
        guard: { snapshots: counts.guard.snapshots, errors: counts.guard.errors, last: lastGuard, lastError: copyError(guardFailure) },
        lastError: copyError(state.lastError), cleanupErrors: cleanupRows, flushErrors: flushRows,
        hookFailures: counts.hookFailures, enables: counts.enables, disables: counts.disables
      };
    }

    var guardApi = Object.freeze({ snapshot: snapshotGuard, token: issueGuardToken });
    var rootContext = Object.freeze({
      epoch: null, claim: null, guard: guardApi, snapshotGuard: snapshotGuard, guardToken: issueGuardToken,
      installMethod: function (target, key, adapter) { return installMethodWith(null, target, key, adapter); },
      defer: function (original, thisArg, args, options) { return deferWith(null, original, thisArg, args, options); },
      onCleanup: function (fn) {
        assertEnabled();
        if (typeof fn !== 'function') throw failure('E_BAD_CLEANUP', 'cleanup must be a function');
        return addCleanup(null, fn);
      }
    });

    return Object.freeze({
      version: VERSION,
      defineCapability: defineCapability,
      claim: claim,
      enable: enable,
      disable: disable,
      uninstall: uninstall,
      switchCapability: switchCapability,
      installMethod: rootContext.installMethod,
      defer: rootContext.defer,
      onCleanup: rootContext.onCleanup,
      guard: guardApi,
      getState: getState
    });
  }

  return { version: VERSION, VERSION: VERSION, createCompat: createCompat };
}));
    return module.exports;
  }
  function loadNativeUI(module, exports, require) {
(function (root, factory) {
  // Node tests require the module directly; the bundled mod loads it as a private CommonJS module inside NW.js.
  // Pass the actual browser global in both cases so polling uses the game window's own timers.
  if (typeof module === 'object' && module.exports) module.exports = factory(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : root));
  else root.WitchPaceNativeUI = factory(root);
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';

  var VERSION = '0.1.0';
  var VERSION_LABEL = VERSION;
  var UI_ID = 6;
  var NODE_NAME = 'WitchPace:出牌节奏';
  var REFERENCE_WIDTH = 1920;
  var REFERENCE_HEIGHT = 1080;
  // These reference coordinates are derived from the supplied 1.14 settings capture.
  // x deliberately clears the left button column used by the native return button
  // and by Surrender's same-size 259x72 button. Everything remains overridable.
  var BASE_LAYOUT = {
    x: 416, y: 610, width: 272, height: 48, font: '荆南波波黑-Bold',
    fontSize: 24, color: '#ffffff', hoverColor: '#ff7dbb'
  };
  var DEFAULT_MODES = [
    { value: 'native', label: '原生' },
    { value: 'light', label: '轻量加速' }
  ];

  function sameValue(a, b) {
    return a === b || (a !== a && b !== b);
  }

  function finiteNumber(value) {
    return typeof value === 'number' && isFinite(value);
  }

  function positiveNumber(value) {
    return finiteNumber(value) && value > 0;
  }

  function findModeIndex(modes, value) {
    for (var i = 0; i < modes.length; i++) if (sameValue(modes[i].value, value)) return i;
    return -1;
  }

  function copyLayout(layout) {
    if (!layout) return null;
    return {
      x: layout.x, y: layout.y, width: layout.width, height: layout.height,
      font: layout.font, fontSize: layout.fontSize,
      color: layout.color, hoverColor: layout.hoverColor
    };
  }

  function displayText(title, label) {
    // ASCII '>' is intentional: the observed native Chinese face is not guaranteed
    // to contain decorative Unicode arrow glyphs.
    return title + '：' + label + '  >';
  }

  function createNativeUI(options) {
    if (options == null) options = {};
    if (typeof options !== 'object' && typeof options !== 'function') options = {};

    var state = {
      disposed: false, started: false, timer: null, reconciling: false,
      record: null, ui: null, hover: false, missing: [],
      lastError: null, errorCount: 0, lastLogKey: '',
      title: '', modes: null, localValue: '', lastKnownValue: '', shown: null, override: null,
      pollMs: 100
    };

    function emitLog(level, message, detail) {
      try {
        var logger = options.log;
        var line = '[WitchPaceNativeUI] ' + message;
        if (typeof logger === 'function') logger(line, detail);
        else if (logger && typeof logger[level] === 'function') logger[level](line, detail);
      } catch (_) { /* Diagnostics must never disturb the game or this module. */ }
    }

    function errorInfo(error, where) {
      try {
        if (error && typeof error === 'object') {
          return {
            name: String(error.name || 'Error'),
            code: error.code == null ? null : String(error.code),
            message: String(error.message == null ? error : error.message),
            where: String(where || 'internal')
          };
        }
        return { name: 'Error', code: null, message: String(error), where: String(where || 'internal') };
      } catch (_) {
        return { name: 'Error', code: null, message: 'unprintable error', where: String(where || 'internal') };
      }
    }

    function report(error, where) {
      state.errorCount++;
      state.lastError = errorInfo(error, where);
      var key = state.lastError.where + '|' + state.lastError.message;
      if (key !== state.lastLogKey) {
        state.lastLogKey = key;
        emitLog('error', '[' + state.lastError.where + '] ' + state.lastError.message, state.lastError);
      }
    }

    function normalizeModes() {
      var input = options.modes;
      var labels = options.labels;
      var source = [];
      var i;
      if (Array.isArray(input)) {
        for (i = 0; i < input.length; i++) source.push(input[i]);
      } else if (input && typeof input === 'object') {
        var keys = Object.keys(input);
        for (i = 0; i < keys.length; i++) source.push({ value: keys[i], label: input[keys[i]] });
      } else if (input === undefined || input === null) {
        // Keep the built-in labels as fallbacks rather than explicit labels,
        // so options.labels can rename the default native/light modes.
        for (i = 0; i < DEFAULT_MODES.length; i++) source.push(DEFAULT_MODES[i].value);
      } else {
        emitLog('warn', 'options.modes is invalid; using native/light defaults');
      }

      var result = [];
      for (i = 0; i < source.length; i++) {
        var item = source[i];
        var value = item, explicitLabel = null;
        if (item && typeof item === 'object') {
          value = item.value;
          if (typeof item.label === 'string' && item.label) explicitLabel = item.label;
        }
        if (value == null || (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean')) continue;
        if (findModeIndex(result, value) >= 0) continue;
        var label = explicitLabel;
        if (label == null) {
          try {
            if (typeof labels === 'function') {
              var produced = labels(value, i);
              if (typeof produced === 'string' && produced) label = produced;
            } else if (Array.isArray(labels)) {
              if (typeof labels[i] === 'string' && labels[i]) label = labels[i];
            } else if (labels && typeof labels === 'object') {
              var candidate = labels[String(value)];
              if (typeof candidate === 'string' && candidate) label = candidate;
            }
          } catch (error) { report(error, 'labels'); }
        }
        if (label == null || label === '') {
          for (var j = 0; j < DEFAULT_MODES.length; j++) {
            if (sameValue(DEFAULT_MODES[j].value, value)) { label = DEFAULT_MODES[j].label; break; }
          }
        }
        if (label == null || label === '') label = String(value);
        result.push({ value: value, label: String(label) });
      }
      if (!result.length) {
        emitLog('warn', 'options.modes has no usable entries; using native/light defaults');
        for (i = 0; i < DEFAULT_MODES.length; i++) result.push({ value: DEFAULT_MODES[i].value, label: DEFAULT_MODES[i].label });
      }
      return result;
    }

    state.modes = normalizeModes();
    state.title = typeof options.title === 'string' && options.title ? options.title : '出牌节奏';
    if (options.pollMs === 0 || positiveNumber(options.pollMs)) state.pollMs = options.pollMs;
    state.localValue = state.modes[0].value;
    if (options.value !== undefined && findModeIndex(state.modes, options.value) >= 0) state.localValue = options.value;
    state.lastKnownValue = state.localValue;

    function isAlive(node) {
      try { return !!node && node.destroyed !== true && node.isDisposed !== true; } catch (_) { return false; }
    }

    function currentRecord(record) {
      return !state.disposed && state.record === record && record && isAlive(record.node);
    }

    function pick(obj, key, where) {
      if (obj == null) return undefined;
      try { return obj[key]; } catch (error) { report(error, where); return undefined; }
    }

    function environment() {
      var env = { failed: false, gameUI: null, laya: null, UIBitmap: null, settingCtor: null, ui: null, host: null, api: null, missing: [], ready: false };
      var host = options.global || options.window || root || {};
      env.host = host;
      var api;
      try {
        if (typeof options.getGameAPI === 'function') api = options.getGameAPI();
        else if (options.getGameAPI && typeof options.getGameAPI === 'object') api = options.getGameAPI;
      } catch (error) { report(error, 'getGameAPI'); env.failed = true; env.missing.push('getGameAPI'); return env; }
      if (api == null) api = host;
      env.api = api;
      try {
        env.gameUI = pick(api, 'GameUI', 'resolve.GameUI') || pick(host, 'GameUI', 'resolve.GameUI');
        env.laya = pick(api, 'Laya', 'resolve.Laya') || pick(host, 'Laya', 'resolve.Laya');
        var components = pick(api, 'UIComponent', 'resolve.UIComponent') || pick(host, 'UIComponent', 'resolve.UIComponent');
        env.UIBitmap = pick(api, 'UIBitmap', 'resolve.UIBitmap') || pick(components, 'UIBitmap', 'resolve.UIBitmap') || pick(host, 'UIBitmap', 'resolve.UIBitmap');
        env.settingCtor = pick(api, 'GUI_Setting', 'resolve.GUI_Setting') || pick(host, 'GUI_Setting', 'resolve.GUI_Setting');
        if (!env.settingCtor) env.settingCtor = pick(api, 'GUI6', 'resolve.GUI6') || pick(host, 'GUI6', 'resolve.GUI6');
      } catch (error) { report(error, 'resolve'); env.failed = true; env.missing.push('GameAPI'); return env; }

      var missing = env.missing;
      if (!env.gameUI || typeof env.gameUI.get !== 'function') missing.push('GameUI.get');
      if (!env.laya || typeof env.laya.Text !== 'function') missing.push('Laya.Text');
      if (typeof env.UIBitmap !== 'function') missing.push('UIBitmap');
      if (typeof env.gameUI === 'object' || typeof env.gameUI === 'function') {
        if (typeof env.gameUI.get === 'function') {
          try { env.ui = env.gameUI.get(UI_ID); } catch (error) { report(error, 'GameUI.get'); env.ui = null; missing.push('GameUI.get(6)'); }
          if (env.ui) {
            var matches = null;
            if (typeof env.settingCtor === 'function') {
              try { matches = env.ui instanceof env.settingCtor; } catch (_) { matches = null; }
            }
            if (matches !== true) {
              // Cross-realm wrappers can fail instanceof even for the real class.
              // Accept the observed native constructor name only in that fallback.
              var ctorName = null;
              try { ctorName = env.ui.constructor && env.ui.constructor.name; } catch (_) { ctorName = null; }
              if (ctorName === 'GUI_Setting') env.settingCtor = env.ui.constructor;
              else missing.push('GUI_Setting');
            }
            if (env.ui.destroyed === true || env.ui.isDisposed === true) missing.push('GameUI.get(6)');
            if (typeof env.ui.addChild !== 'function') missing.push('UI.addChild');
          } else if (missing.indexOf('GameUI.get(6)') < 0) {
            missing.push('GameUI.get(6)');
          }
        }
      }
      env.ready = missing.length === 0;
      return env;
    }

    function logLayout(layout) {
      return copyLayout(layout || BASE_LAYOUT);
    }

    function computeLayout(env) {
      var ui = env && env.ui;
      var stage = env && env.laya && env.laya.stage;
      var width = ui && positiveNumber(ui.width) ? ui.width : (stage && positiveNumber(stage.width) ? stage.width : REFERENCE_WIDTH);
      var height = ui && positiveNumber(ui.height) ? ui.height : (stage && positiveNumber(stage.height) ? stage.height : REFERENCE_HEIGHT);
      var layout = copyLayout(BASE_LAYOUT);
      layout.x = Math.round(layout.x * width / REFERENCE_WIDTH);
      layout.y = Math.round(layout.y * height / REFERENCE_HEIGHT);
      var extra = options.layout;
      try {
        if (typeof extra === 'function') {
          extra = extra({
            width: width, height: height, ui: ui, defaults: copyLayout(layout), title: state.title,
            value: state.shown ? state.shown.value : state.lastKnownValue,
            label: state.shown ? state.shown.label : ''
          });
        }
        if (extra && typeof extra === 'object') {
          var boxFields = ['x', 'y', 'width', 'height', 'fontSize'];
          var allowsZero = { x: true, y: true };
          for (var i = 0; i < boxFields.length; i++) {
            var key = boxFields[i];
            if (extra[key] === undefined) continue;
            if (finiteNumber(extra[key]) && (allowsZero[key] || extra[key] > 0)) layout[key] = extra[key];
            else report(new TypeError('invalid layout.' + key), 'layout');
          }
          if (typeof extra.font === 'string' && extra.font) layout.font = extra.font;
          if (typeof extra.color === 'string' && extra.color) layout.color = extra.color;
          if (typeof extra.hoverColor === 'string' && extra.hoverColor) layout.hoverColor = extra.hoverColor;
        }
      } catch (error) { report(error, 'layout'); }
      return layout;
    }

    function applyBox(node, layout) {
      if (typeof node.pos === 'function') node.pos(layout.x, layout.y);
      else { node.x = layout.x; node.y = layout.y; }
      if (typeof node.size === 'function') node.size(layout.width, layout.height);
      else { node.width = layout.width; node.height = layout.height; }
    }

    function readShown() {
      var raw = state.lastKnownValue;
      if (typeof options.getValue === 'function') {
        try {
          var supplied = options.getValue();
          if (supplied !== undefined && supplied !== null) {
            // setValue is optimistic until the host reports a value other than
            // the one seen when it was requested. The host remains authoritative.
            if (state.override && !sameValue(supplied, state.override.baseline)) state.override = null;
            raw = state.override ? state.override.value : supplied;
            state.lastKnownValue = raw;
          }
        } catch (error) { report(error, 'getValue'); }
      }
      var index = findModeIndex(state.modes, raw);
      var label = index >= 0 ? state.modes[index].label : String(raw);
      state.shown = { value: raw, label: label, index: index, text: displayText(state.title, label) };
      return state.shown;
    }

    function renderRecord(record) {
      if (!currentRecord(record)) return;
      var shown = readShown();
      try {
        var node = record.node;
        if (node.text !== shown.text) node.text = shown.text;
        var color = state.hover ? record.layout.hoverColor : record.layout.color;
        if (node.color !== color) node.color = color;
      } catch (error) { report(error, 'render'); }
    }

    function stopEvent(event) {
      try { if (event && typeof event.stopPropagation === 'function') event.stopPropagation(); } catch (_) {}
    }

    function cycle(record) {
      if (!currentRecord(record)) return;
      var current = readShown();
      var previous = current.value;
      var currentIndex = findModeIndex(state.modes, previous);
      var nextIndex = currentIndex >= 0 ? (currentIndex + 1) % state.modes.length : 0;
      var next = state.modes[nextIndex];
      state.localValue = next.value;
      state.lastKnownValue = next.value;
      state.override = null;
      var meta = {
        previous: previous, index: nextIndex, label: next.label, title: state.title,
        text: displayText(state.title, next.label), source: 'click'
      };
      // Paint the selected target before notifying the host so a slow callback
      // does not leave stale text under the pointer. The post-callback read
      // still reconciles against the host's authoritative getter.
      if (currentRecord(record)) {
        state.shown = { value: next.value, label: next.label, index: nextIndex, text: meta.text };
        try { if (record.node.text !== meta.text) record.node.text = meta.text; } catch (error) { report(error, 'render'); }
      }
      try {
        if (typeof options.onChange === 'function') options.onChange(next.value, meta);
      } catch (error) { report(error, 'onChange'); }
      // The host callback may have synchronously disposed the controller or refreshed it.
      if (currentRecord(record)) renderRecord(record);
    }

    function bind(record, ui) {
      var node = record.node;
      function add(type, handler) {
        if (typeof node.on !== 'function') throw new TypeError('Laya.Text.on is unavailable');
        node.on(type, node, handler);
        record.handlers.push({ type: type, fn: handler });
      }
      add('mousedown', function (event) {
        stopEvent(event);
        if (!currentRecord(record)) return;
      });
      add('mouseup', function (event) { stopEvent(event); });
      add('click', function (event) {
        stopEvent(event);
        if (!currentRecord(record)) return;
        try { cycle(record); } catch (error) { report(error, 'click'); }
      });
      add('mouseover', function () {
        if (!currentRecord(record)) return;
        state.hover = true;
        try { record.node.color = record.layout.hoverColor; } catch (error) { report(error, 'hover'); }
      });
      add('mouseout', function () {
        if (!currentRecord(record)) return;
        state.hover = false;
        try { record.node.color = record.layout.color; } catch (error) { report(error, 'hover'); }
      });
    }

    function release(record, noisy) {
      if (!record || record.released) return;
      record.released = true;
      var node = record.node;
      var handlers = record.handlers || [];
      record.handlers = [];
      function attempt(fn, where) {
        try { fn(); } catch (error) { if (noisy) report(error, where); }
      }
      if (isAlive(node) && typeof node === 'object') {
        for (var i = 0; i < handlers.length; i++) {
          (function (entry) {
            if (entry && typeof entry.fn === 'function' && typeof node.off === 'function') {
              attempt(function () { node.off(entry.type, node, entry.fn); }, 'cleanup.off.' + entry.type);
            }
          }(handlers[i]));
        }
        var parent = null;
        try { parent = node.parent || null; } catch (_) { parent = null; }
        if (parent && typeof parent.removeChild === 'function') {
          attempt(function () { parent.removeChild(node); }, 'cleanup.remove');
        } else if (typeof node.removeSelf === 'function') {
          attempt(function () { node.removeSelf(); }, 'cleanup.remove');
        }
        if (typeof node.destroy === 'function') attempt(function () { node.destroy(true); }, 'cleanup.destroy');
      }
      record.released = true;
    }

    function mount(ui, env) {
      var record = {
        node: null, parent: ui, ui: ui, handlers: [], layout: null, released: false, attached: false
      };
      try {
        var layout = computeLayout(env);
        var node = new env.laya.Text();
        record.node = node;
        record.layout = layout;
        try { node.name = NODE_NAME; } catch (_) {}
        node.font = layout.font;
        node.fontSize = layout.fontSize;
        node.color = layout.color;
        node.align = 'left';
        node.valign = 'middle';
        node.mouseEnabled = true;
        bind(record, ui);
        applyBox(node, layout);
        ui.addChild(node);
        record.attached = true;
        state.record = record;
        state.ui = ui;
        state.hover = false;
        state.missing = [];
        renderRecord(record);
        emitLog('info', 'mounted on native settings UI #' + UI_ID);
      } catch (error) {
        if (state.record === record) state.record = null;
        release(record, false);
        report(error, 'mount');
      }
    }

    function refreshRecord(record, env) {
      var next = computeLayout(env);
      var previous = record.layout;
      var changed = !previous || previous.x !== next.x || previous.y !== next.y || previous.width !== next.width || previous.height !== next.height;
      if (changed) {
        try { applyBox(record.node, next); } catch (error) { report(error, 'layout.apply'); }
      }
      try {
        if (previous && previous.font !== next.font) record.node.font = next.font;
        if (previous && previous.fontSize !== next.fontSize) record.node.fontSize = next.fontSize;
      } catch (error) { report(error, 'style.apply'); }
      record.layout = next;
      renderRecord(record);
    }

    function reconcile() {
      var env = environment();
      var record = state.record;
      if (env.failed && !env.gameUI) {
        state.missing = env.missing.slice();
        if (record && !isAlive(record.node)) { state.record = null; release(record, false); }
        return;
      }
      var ui = env.ui;
      if (record) {
        var intact = isAlive(record.node);
        if (intact) { try { intact = record.node.parent === record.parent; } catch (_) { intact = false; } }
        if (!intact || record.ui !== ui) {
          state.record = null;
          release(record, true);
          record = null;
        }
      }
      state.ui = ui || null;
      state.missing = env.missing.slice();
      if (!ui) return;
      if (record) { refreshRecord(record, env); return; }
      if (!env.ready) return;
      mount(ui, env);
    }

    function tick() {
      if (state.disposed) return getState();
      if (state.reconciling) return getState();
      state.reconciling = true;
      try { reconcile(); } catch (error) { report(error, 'refresh'); }
      finally { state.reconciling = false; }
      return getState();
    }

    function timerHost() { return options.timers || options.global || options.window || root || {}; }

    function schedule() {
      if (state.disposed || !state.started || state.timer !== null || state.pollMs === 0) return;
      var host = timerHost();
      try {
        if (typeof host.setInterval !== 'function') { emitLog('warn', 'setInterval is unavailable; call tick() manually'); return; }
        var id = host.setInterval(function () { tick(); }, state.pollMs);
        state.timer = id === undefined ? null : id;
      } catch (error) { state.timer = null; report(error, 'timer.start'); }
    }

    function unschedule() {
      var id = state.timer;
      state.timer = null;
      if (id === null) return;
      var host = timerHost();
      try { if (typeof host.clearInterval === 'function') host.clearInterval(id); } catch (error) { report(error, 'timer.clear'); }
    }

    function start() {
      if (state.disposed) return false;
      if (state.started) return true;
      state.started = true;
      tick();
      schedule();
      return true;
    }

    function dispose() {
      if (state.disposed) return getState();
      state.disposed = true;
      state.started = false;
      unschedule();
      var record = state.record;
      state.record = null;
      state.hover = false;
      if (record) release(record, true);
      return getState();
    }

    function setValue(value, setOptions) {
      if (state.disposed) return false;
      var index = findModeIndex(state.modes, value);
      if (index < 0) return false;
      var previous = state.lastKnownValue;
      var baseline = state.override ? state.override.baseline : previous;
      if (typeof options.getValue === 'function') {
        try {
          var observed = options.getValue();
          if (observed !== undefined && observed !== null) baseline = observed;
        } catch (error) { report(error, 'getValue'); }
      }
      state.localValue = value;
      state.lastKnownValue = value;
      state.override = sameValue(value, baseline) ? null : { value: value, baseline: baseline };
      if (setOptions && setOptions.notify === true) {
        try {
          if (typeof options.onChange === 'function') {
            options.onChange(value, {
              previous: previous, index: index, label: state.modes[index].label, title: state.title,
              text: displayText(state.title, state.modes[index].label), source: 'host'
            });
          }
        } catch (error) { report(error, 'onChange'); }
      }
      if (currentRecord(state.record)) renderRecord(state.record);
      return true;
    }

    function getState() {
      var record = state.record;
      var mounted = !!record && !record.released && isAlive(record.node);
      var shown = state.shown;
      return {
        version: VERSION,
        phase: state.disposed ? 'disposed' : (mounted ? 'mounted' : (state.started ? 'waiting' : 'stopped')),
        started: state.started, disposed: state.disposed, mounted: mounted,
        uiId: UI_ID, title: state.title,
        value: shown ? shown.value : state.lastKnownValue,
        label: shown ? shown.label : '', index: shown ? shown.index : -1,
        text: shown ? shown.text : displayText(state.title, state.modes[0].label),
        layout: mounted ? copyLayout(record.layout) : null,
        hovering: state.hover,
        waitingFor: state.missing.slice(),
        errorCount: state.errorCount,
        lastError: state.lastError ? { name: state.lastError.name, code: state.lastError.code, message: state.lastError.message, where: state.lastError.where } : null
      };
    }

    var controller = {
      version: VERSION,
      start: start,
      tick: tick,
      refresh: tick,
      dispose: dispose,
      setValue: setValue,
      getState: getState
    };
    Object.freeze(controller);

    if (options.autoStart !== false) start();
    return controller;
  }

  return Object.freeze({
    version: VERSION, VERSION: VERSION_LABEL, createNativeUI: createNativeUI,
    DEFAULT_LAYOUT: Object.freeze(copyLayout(BASE_LAYOUT)), DEFAULT_MODES: Object.freeze(DEFAULT_MODES.map(function (entry) {
      return Object.freeze({ value: entry.value, label: entry.label });
    }))
  });
}));
    return module.exports;
  }
  function loadPace(module, exports, require) {
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WitchPaceCore = factory();
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  var VERSION = '0.2.0';
  // Experienced-readiness profiles. Animation scaling applies only to finite, non-looping
  // GCAnimation instances first played during a live battle. Settlement is a separate,
  // exactly owned wait constant. Unknown/foreign values are left untouched.
  var PROFILE_DEFS = {
    native: { label: '原生', avatarScale: 1, settlementScale: 1, animationScale: 1 },
    light: { label: '轻快', avatarScale: 1.5, settlementScale: 0.8, animationScale: 1.5 },
    strong: { label: '明快', avatarScale: 2, settlementScale: 0.5, animationScale: 2.5 }
  };
  var MAX_ANIMATION_FPS = 60;
  var MODE_ORDER = ['native', 'light', 'strong'];
  var NATIVE_SETTLEMENT_MS = 1000;
  function profile(mode) { return PROFILE_DEFS[mode] || PROFILE_DEFS.native; }
  function isMode(value) { return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PROFILE_DEFS, value); }
  function finitePositive(v) { return typeof v === 'number' && isFinite(v) && v > 0; }
  function errorText(error) {
    try { return String(error && error.message !== undefined ? error.message : error); } catch (_) { return 'unprintable error'; }
  }
  function createEngine(options) {
    if (options == null) options = {};
    var root = options.root || {};
    var fs = options.fs || null;
    var path = options.path || null;
    var settingsFile = options.settingsFile || null;
    var logSink = typeof options.log === 'function' ? options.log : function () {};
    var now = typeof options.now === 'function' ? options.now : function () { return Date.now(); };
    var pollMs = finitePositive(options.pollMs) ? options.pollMs : 50;
    var st = {
      mode: 'native', desiredMode: 'native', started: false, disposed: false, faulted: false, timer: null,
      active: false, battleToken: 0, lastLeaveReason: '', settingsWarning: null, lastSettingsWrite: null,
      lastError: null, compatContext: null,
      settlement: { original: null, written: null, yielded: false, skipReason: '', inFlightTarget: null },
      records: [],
      animations: [], animationInstalled: false,
      stats: {
        ticks: 0, battleEpisodes: 0, safeTicks: 0, modeChanges: 0,
        avatarsApplied: 0, avatarsUpdated: 0, avatarsReapplied: 0, avatarsRestored: 0, avatarPartsRestored: 0,
        avatarsYielded: 0, avatarsSkipped: 0, settlementApplied: 0, settlementUpdated: 0, settlementRestored: 0,
        animationsApplied: 0, animationsRestored: 0, animationsForeign: 0, animationsSkipped: 0,
        guardRejected: 0, fieldErrors: 0
      }
    };
    function emit(level, event, data) {
      try { logSink({ level: level, event: event, data: data || {}, time: now() }); } catch (_) {}
    }
    function loadInitialMode() {
      if (options.mode !== undefined) return isMode(options.mode) ? options.mode : 'native';
      if (!fs || !path || !settingsFile) return 'native';
      try {
        if (!fs.existsSync(settingsFile)) return 'native';
        var raw = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
        if (!raw || raw.version !== 1 || !isMode(raw.mode)) {
          st.settingsWarning = '设置文件格式无效，已按原生档运行';
          emit('WARN', 'settings.invalid', { fallback: 'native' });
          return 'native';
        }
        return raw.mode;
      } catch (error) {
        st.settingsWarning = '设置文件读取失败，已按原生档运行：' + errorText(error);
        emit('WARN', 'settings.read_failed', { error: errorText(error), fallback: 'native' });
        return 'native';
      }
    }
    function persistMode(mode) {
      if (!fs || !path || !settingsFile) return true;
      var tmp = settingsFile + '.tmp';
      try {
        fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
        fs.writeFileSync(tmp, JSON.stringify({ version: 1, mode: mode }) + '\n', 'utf8');
        fs.renameSync(tmp, settingsFile);
        st.lastSettingsWrite = { ok: true, mode: mode, at: now() };
        return true;
      } catch (error) {
        st.lastSettingsWrite = { ok: false, mode: mode, error: errorText(error) };
        emit('WARN', 'settings.write_failed', { error: errorText(error), mode: mode });
        return false;
      }
    }
    st.mode = st.desiredMode = loadInitialMode();
    function guard(tag) {
      var ctx = st.compatContext;
      if (!ctx || typeof ctx.guard !== 'object' || typeof ctx.guard.snapshot !== 'function') return true;
      try {
        var snap = ctx.guard.snapshot(tag);
        if (!snap || snap.ok !== true) { st.stats.guardRejected++; return false; }
        return true;
      } catch (_) { st.stats.guardRejected++; return false; }
    }
    function isGuardSafe(tag) {
      if (st.disposed || st.faulted) return false;
      if (tag === 'settlement-write') return st.active && st.desiredMode !== 'native' && !st.settlement.yielded;
      if (tag === 'animation-write') return st.started && st.active && st.desiredMode !== 'native';
      if (tag === 'avatar-write') {
        var G = safeApi();
        return st.active && st.desiredMode !== 'native' && safeBoundary(G.gb, G.action);
      }
      return true;
    }
    function guardRevision() {
      var G = safeApi();
      return st.mode + '|' + st.battleToken + '|' + (st.active ? 1 : 0) + '|' + (safeBoundary(G.gb, G.action) ? 1 : 0);
    }
    function safeApi() {
      var gb = null, action = null;
      try { gb = root.GameBattle || null; } catch (_) {}
      try { action = root.GameBattleAction || null; } catch (_) {}
      return { gb: gb, action: action };
    }
    function detectActive(gb) {
      try {
        if (!gb || gb.state !== 2) return false;
        return !!(gb.playerBattlers && typeof gb.playerBattlers.length === 'number' && gb.playerBattlers.length > 0);
      } catch (_) { return false; }
    }
    function safeBoundary(gb, action) {
      try { return detectActive(gb) && gb.playerControlEnabled === true && !!action && action.inAction === false; }
      catch (_) { return false; }
    }
    function findRecord(avatar) {
      for (var i = 0; i < st.records.length; i++) if (st.records[i].avatar === avatar) return st.records[i];
      return null;
    }
    function avatarAlive(a) { try { return !!a && a.destroyed !== true && a.isDisposed !== true; } catch (_) { return false; } }
    function readFps(a) { try { var v = a.fps; return finitePositive(v) ? v : null; } catch (_) { return null; } }
    function writeFps(a, v) { a.fps = v; }
    function snapshotParts(top) {
      var parts = [{ avatar: top }]; var list = null;
      try { list = top.avatarList; } catch (_) {}
      if (list && typeof list.length === 'number') {
        for (var i = 0; i < list.length; i++) {
          var p = list[i];
          if (!p || p === top || !avatarAlive(p)) continue;
          var seen = false; for (var j = 0; j < parts.length; j++) if (parts[j].avatar === p) { seen = true; break; }
          if (!seen) parts.push({ avatar: p });
        }
      }
      for (var k = 0; k < parts.length; k++) {
        var v = readFps(parts[k].avatar);
        if (v === null) return null;
        parts[k].original = v;
      }
      return parts;
    }
    function recordName(rec) {
      try { return rec.name || String(rec.avatar && rec.avatar.name || rec.avatar && rec.avatar.id || 'avatar'); } catch (_) { return 'avatar'; }
    }
    function restoreRecord(rec, reason, force) {
      var parts = rec.parts, i, owned = [], any = false;
      for (i = 0; i < parts.length; i++) {
        var part = parts[i];
        if (!avatarAlive(part.avatar)) continue;
        var current = readFps(part.avatar);
        if (current === rec.written) owned.push(part);
        else if (current !== part.original) { rec.foreignParts = (rec.foreignParts || 0) + 1; }
      }
      if (!force && owned.length === 0) { rec.removed = true; return false; }
      // Parts first, then the top avatar, then parts again: the native fps setter propagates
      // its own value down the part tree. Never overwrite a value that is neither ours nor its baseline.
      var foreign = false;
      for (i = 0; i < parts.length; i++) if (avatarAlive(parts[i].avatar)) { var cv = readFps(parts[i].avatar); if (cv !== rec.written && cv !== parts[i].original) { foreign = true; break; } }
      for (i = 1; i < owned.length; i++) {
        try { writeFps(owned[i].avatar, owned[i].original); rec.ownedParts = (rec.ownedParts || 0) + 1; any = true; } catch (_) {}
      }
      var top = parts[0];
      try {
        if (avatarAlive(top.avatar) && readFps(top.avatar) === rec.written) {
          if (!foreign) writeFps(top.avatar, top.original);
          else { top.avatar._fps = top.original; any = true; }
          any = true;
        }
      } catch (_) {}
      for (i = 1; i < parts.length; i++) {
        if (!avatarAlive(parts[i].avatar)) continue;
        try { if (readFps(parts[i].avatar) !== parts[i].original && (readFps(parts[i].avatar) === rec.written || (parts[i].original && readFps(parts[i].avatar) === top.original && !foreign))) writeFps(parts[i].avatar, parts[i].original); } catch (_) {}
      }
      rec.removed = true;
      if (any) {
        st.stats.avatarsRestored++; st.stats.avatarPartsRestored += owned.length;
        emit('INFO', 'avatar.restored', { source: rec.source, name: recordName(rec), to: rec.original, reason: reason });
      }
      return any;
    }
    function restoreAllAvatars(reason, force) {
      var list = st.records.slice();
      for (var i = 0; i < list.length; i++) { try { restoreRecord(list[i], reason, force); } catch (_) { list[i].removed = true; } }
      st.records = st.records.filter(function (r) { return !r.removed; });
    }
    function applySettlement(gb, prof) {
      var rec = st.settlement;
      if (rec.yielded) return;
      var cur; try { cur = gb.settlementWaitTime; } catch (error) { rec.yielded = true; rec.skipReason = 'unreadable'; emit('WARN', 'settlement.unreadable', { error: errorText(error) }); return; }
      if (!finitePositive(cur)) { if (!rec.warned) { rec.warned = true; emit('WARN', 'settlement.unsupported', { current: cur }); } return; }
      if (rec.original === null) {
        if (cur !== NATIVE_SETTLEMENT_MS) { rec.yielded = true; rec.skipReason = 'pre-existing non-native value'; emit('WARN', 'settlement.yielded', { current: cur, expected: NATIVE_SETTLEMENT_MS }); return; }
        if (!guard('settlement-write')) return;
        rec.original = cur;
      }
      var desired = Math.max(0, Math.round(rec.original * prof.settlementScale));
      if (desired === rec.original) return;
      cur = gb.settlementWaitTime;
      if (cur === desired) { if (rec.written !== desired) rec.written = desired; return; }
      if (cur !== rec.original && cur !== rec.written) { rec.yielded = true; rec.skipReason = 'foreign value ' + String(cur); emit('WARN', 'settlement.yielded', { current: cur, original: rec.original, written: rec.written }); return; }
      if (!guard('settlement-write')) return;
      var before = cur;
      try {
        gb.settlementWaitTime = desired;
        if (gb.settlementWaitTime !== desired) { rec.yielded = true; rec.skipReason = 'write rejected'; emit('WARN', 'settlement.write_rejected', { desired: desired, actual: gb.settlementWaitTime }); return; }
      } catch (error) { rec.yielded = true; rec.skipReason = 'write threw'; emit('WARN', 'settlement.write_failed', { error: errorText(error) }); return; }
      if (rec.written === null) st.stats.settlementApplied++; else st.stats.settlementUpdated++;
      rec.written = desired;
      emit('INFO', before === rec.original ? 'settlement.applied' : 'settlement.updated', { from: before, to: desired, original: rec.original, mode: st.mode, battle: st.battleToken });
    }
    function restoreSettlement(reason) {
      var rec = st.settlement;
      if (rec.original === null) { rec.yielded = false; rec.warned = false; rec.skipReason = ''; rec.written = null; return; }
      var gb = null; try { gb = root.GameBattle; } catch (_) {}
      if (gb && rec.written !== null) {
        try {
          if (gb.settlementWaitTime === rec.written) {
            gb.settlementWaitTime = rec.original;
            if (gb.settlementWaitTime === rec.original) { st.stats.settlementRestored++; emit('INFO', 'settlement.restored', { from: rec.written, to: rec.original, reason: reason }); }
            else emit('WARN', 'settlement.restore_rejected', { wanted: rec.original, actual: gb.settlementWaitTime });
          }
        } catch (error) { emit('WARN', 'settlement.restore_failed', { error: errorText(error) }); }
      }
      rec.original = null; rec.written = null; rec.yielded = false; rec.warned = false; rec.skipReason = '';
    }
    function refreshAvatars(gb, prof) {
      var tops = []; var lists = [gb.playerBattlers, gb.enemyBattlers];
      for (var l = 0; l < lists.length; l++) {
        var arr = lists[l]; if (!arr || typeof arr.length !== 'number') continue;
        for (var i = 0; i < arr.length; i++) {
          var b = arr[i], a = null; try { a = b && b.avatar; } catch (_) {}
          if (!a || tops.indexOf(a) !== -1) continue; if (!avatarAlive(a)) continue; tops.push(a);
        }
      }
      for (var t = 0; t < tops.length; t++) {
        var top = tops[t], rec = findRecord(top);
        if (!avatarAlive(top)) { if (rec) { rec.removed = true; } continue; }
        if (rec) {
          if (rec.yielded) continue;
          var current = readFps(top);
          var allOwned = current === rec.written;
          if (allOwned) { for (var pi = 1; pi < rec.parts.length; pi++) { var pa = rec.parts[pi].avatar; if (avatarAlive(pa) && readFps(pa) !== rec.written) { allOwned = false; break; } } }
          if (!allOwned && current !== rec.original) { rec.yielded = true; st.stats.avatarsYielded++; emit('WARN', 'avatar.yielded', { name: recordName(rec), current: current, original: rec.original, written: rec.written }); continue; }
          var want = Math.max(1, Math.round(rec.original * prof.avatarScale));
          if (want === rec.written && allOwned) continue;
          if (want === rec.original) { restoreRecord(rec, 'target-equals-native', false); continue; }
          if (!guard('avatar-write')) continue;
          try {
            var wasNativeReset = current === rec.original;
            if (wasNativeReset) { rec.parts[0].original = rec.original; }
            writeFps(top, want);
            var ok = readFps(top) === want;
            for (var q = 1; q < rec.parts.length && ok; q++) { if (avatarAlive(rec.parts[q].avatar) && readFps(rec.parts[q].avatar) !== want) ok = false; }
            if (!ok) { rec.yielded = true; st.stats.avatarsYielded++; emit('WARN', 'avatar.write_rejected', { name: recordName(rec), wanted: want }); continue; }
            rec.written = want;
            if (wasNativeReset) { st.stats.avatarsReapplied++; emit('INFO', 'avatar.reapplied', { name: recordName(rec), fps: want, mode: st.mode, battle: st.battleToken }); }
            else { st.stats.avatarsUpdated++; emit('INFO', 'avatar.updated', { name: recordName(rec), fps: want, mode: st.mode, battle: st.battleToken }); }
          } catch (error) { rec.yielded = true; st.stats.avatarsYielded++; emit('WARN', 'avatar.write_failed', { name: recordName(rec), error: errorText(error) }); }
          continue;
        }
        var original = readFps(top);
        if (original === null) { st.stats.avatarsSkipped++; continue; }
        var target = Math.max(1, Math.round(original * prof.avatarScale));
        if (target === original) { st.stats.avatarsSkipped++; continue; }
        // Only scale an instance still at the native original stored alongside the actor.
        var ori = null; try { ori = b && b.oriFPS; } catch (_) {}
        var match = false; for (var z = 0; z < lists.length && !match; z++) { var ar = lists[z]; if (!ar) continue; for (var zi = 0; zi < ar.length; zi++) { try { if (ar[zi] && ar[zi].avatar === top && finitePositive(ar[zi].oriFPS) && ar[zi].oriFPS === original) { match = true; ori = ar[zi].oriFPS; break; } } catch (_) {} } }
        if (!match) { st.stats.avatarsSkipped++; if (!st._skipLogged) { st._skipLogged = true; emit('INFO', 'avatar.skipped_modified', { current: original, ori: ori }); } continue; }
        var parts = snapshotParts(top); if (!parts) { st.stats.avatarsSkipped++; continue; }
        if (!guard('avatar-write')) continue;
        var newRec = { avatar: top, source: 'battle-avatar', original: original, written: target, parts: parts, yielded: false, removed: false, name: '' };
        try { newRec.name = String(top.name || top.id || ''); } catch (_) {}
        try {
          writeFps(top, target);
          var good = readFps(top) === target;
          for (var p = 1; p < parts.length && good; p++) if (avatarAlive(parts[p].avatar) && readFps(parts[p].avatar) !== target) good = false;
          if (!good) { for (var rr = parts.length - 1; rr >= 0; rr--) { try { if (readFps(parts[rr].avatar) === target) writeFps(parts[rr].avatar, parts[rr].original); } catch (_) {} } newRec.removed = true; st.stats.avatarsSkipped++; emit('WARN', 'avatar.apply_rejected', { original: original, target: target }); continue; }
          st.records.push(newRec); st.stats.avatarsApplied++;
          emit('INFO', 'avatar.applied', { name: newRec.name, from: original, to: target, parts: parts.length, mode: st.mode, battle: st.battleToken });
        } catch (error) { newRec.removed = true; st.stats.avatarsYielded++; emit('WARN', 'avatar.apply_failed', { error: errorText(error) }); }
      }
      var seenOk = tops; var beforeCount = st.records.length;
      for (var r = st.records.length - 1; r >= 0; r--) {
        var row = st.records[r]; if (row.removed) continue;
        if (!avatarAlive(row.avatar)) { row.removed = true; continue; }
        if (tops.indexOf(row.avatar) === -1) restoreRecord(row, 'actor-left-battlefield', false);
      }
      st.records = st.records.filter(function (item) { return !item.removed; });
      if (beforeCount !== st.records.length) emit('INFO', 'avatar.active_records', { count: st.records.length });
    }
    // ---- Finite combat-effect playback. Only our own fps value is restored. ----
    function findAnimation(gc) {
      for (var i = 0; i < st.animations.length; i++) if (st.animations[i].animation === gc) return i;
      return -1;
    }
    function removeAnimationAt(index) { if (index >= 0 && index < st.animations.length) st.animations.splice(index, 1); }
    function restoreAnimationIndex(index, reason) {
      var rec = st.animations[index]; if (!rec) return false;
      removeAnimationAt(index);
      try {
        if (rec.animation && rec.animation.isDisposed !== true && rec.animation.fps === rec.written) {
          rec.animation.fps = rec.original;
          if (rec.animation.fps === rec.original) { st.stats.animationsRestored++; emit('INFO', 'animation.restored', { id: rec.id, from: rec.written, to: rec.original, reason: reason }); return true; }
          emit('WARN', 'animation.restore_rejected', { id: rec.id, wanted: rec.original, actual: rec.animation.fps });
        }
      } catch (error) { emit('WARN', 'animation.restore_failed', { error: errorText(error) }); }
      return false;
    }
    function restoreAllAnimations(reason, onlyStopped) {
      var list = st.animations.slice();
      for (var i = 0; i < list.length; i++) {
        var rec = list[i], idx = findAnimation(rec.animation); if (idx === -1) continue;
        if (onlyStopped) {
          var alive = false, playing = false;
          try { alive = rec.animation.isDisposed !== true; playing = rec.animation.isPlaying === true; } catch (_) {}
          if (alive && playing) continue;
          removeAnimationAt(idx); continue;
        }
        restoreAnimationIndex(idx, reason);
      }
    }
    function prepareAnimation(gc, forcePlay) {
      if (!st.started || st.disposed || st.faulted || !st.active || st.mode === 'native') return;
      if (!gc || typeof gc !== 'object') return;
      var idx = findAnimation(gc), rec = idx === -1 ? null : st.animations[idx];
      var cur; try { cur = gc.fps; } catch (_) { return; }
      if (!finitePositive(cur)) return;
      if (rec) {
        if (cur === rec.written) return; // Already ours (restart while a stale record survived).
        removeAnimationAt(idx);
        if (cur !== rec.original) { st.stats.animationsForeign++; emit('WARN', 'animation.yielded', { id: rec.id, current: cur, original: rec.original, written: rec.written }); return; }
      }
      var loop, disposed, loading, playing, total;
      try { loop = gc.loop === true; disposed = gc.isDisposed === true; loading = gc.isLoading === true; playing = gc.isPlaying === true; total = gc.totalFrame; } catch (_) { return; }
      // Looping ambience, particle walkers and asynchronous loads are deliberately left native.
      if (loop || disposed || loading || playing || !(typeof total === 'number' && total > 1)) { st.stats.animationsSkipped++; return; }
      var prof = profile(st.mode);
      var target = Math.min(MAX_ANIMATION_FPS, Math.round(cur * prof.animationScale));
      if (target <= cur) { st.stats.animationsSkipped++; return; }
      if (!guard('animation-write')) return;
      var id = cur + '→' + target + '@' + Number(gc.id || 0);
      try {
        gc.fps = target; // Native setter recomputes totalPlayTime. We act before native play sets startTime.
        if (gc.fps !== target) { try { if (gc.fps !== cur) gc.fps = cur; } catch (_) {} emit('WARN', 'animation.write_rejected', { id: id, wanted: target }); return; }
        // Native fps setter is asynchronous only for asset loading, already excluded above.
      } catch (error) {
        try { if (gc.fps === target) gc.fps = cur; } catch (_) {}
        emit('WARN', 'animation.write_failed', { id: id, error: errorText(error) }); return;
      }
      st.animations.push({ animation: gc, id: id, original: cur, written: target, battle: st.battleToken, mode: st.mode });
      st.stats.animationsApplied++;
      emit('INFO', 'animation.applied', { id: id, from: cur, to: target, frames: total, mode: st.mode, battle: st.battleToken });
    }
    function finishedAnimation(gc) {
      var idx = findAnimation(gc); if (idx === -1) return;
      var rec = st.animations[idx];
      var cur = null; try { cur = gc.fps; } catch (_) {}
      if (cur === rec.written) restoreAnimationIndex(idx, 'playback-ended');
      else { removeAnimationAt(idx); if (cur !== rec.original) st.stats.animationsForeign++; }
    }
    function aroundAnimationPlay(next, self, args, ctx) {
      try { prepareAnimation(self, !!(args && args[0])); } catch (error) { emit('WARN', 'animation.prepare_failed', { error: errorText(error) }); }
      return next();
    }
    function aroundAnimationStop(next, self, args, ctx) {
      try { return next(); } finally { try { finishedAnimation(self); } catch (error) { emit('WARN', 'animation.finish_failed', { error: errorText(error) }); } }
    }
    function protectAnimations(ctx) {
      if (st.animationInstalled) return true;
      if (!ctx || typeof ctx.installMethod !== 'function') { emit('WARN', 'animation.install_unavailable', {}); return false; }
      var proto = root.GCAnimation && root.GCAnimation.prototype;
      if (!proto || typeof proto.play !== 'function' || typeof proto.stop !== 'function') { emit('WARN', 'animation.unsupported', {}); return false; }
      ctx.installMethod(proto, 'play', { around: aroundAnimationPlay });
      ctx.installMethod(proto, 'stop', { around: aroundAnimationStop });
      st.animationInstalled = true;
      emit('INFO', 'animation.protected', { version: VERSION, maxFps: MAX_ANIMATION_FPS });
      return true;
    }
    function tickOnce() {
      if (!st.started || st.disposed || st.faulted) return;
      st.stats.ticks++;
      var G = safeApi(), gb = G.gb, action = G.action;
      var active = detectActive(gb);
      if (active && !st.active) {
        st.battleToken++; st.stats.battleEpisodes++; st.settlement.yielded = false; st._skipLogged = false;
        emit('INFO', 'battle.enter', { battle: st.battleToken, mode: st.mode });
      } else if (!active && st.active) emit('INFO', 'battle.leave', { battle: st.battleToken, reason: gb ? String(gb.state) : 'unavailable' });
      st.active = active;
      if (!active) {
        if (st.animations.length) restoreAllAnimations('battle-inactive', true); // Let an already-running effect finish at its adopted rate.
        if (st.records.length) { restoreAllAvatars('battle-inactive', false); emit('INFO', 'battle.records_restored', { count: 0, reason: 'battle-inactive' }); }
        if (st.mode === 'native' && st.settlement.original !== null) restoreSettlement('battle-inactive-native');
        return;
      }
      if (st.mode === 'native') {
        if (st.settlement.original !== null) restoreSettlement('native-mode');
        if (st.animations.length) restoreAllAnimations('native-mode', false);
        if (st.records.length && safeBoundary(gb, action)) restoreAllAvatars('native-mode', false);
        return;
      }
      var prof = profile(st.mode);
      applySettlement(gb, prof);
      if (!safeBoundary(gb, action)) return;
      st.stats.safeTicks++;
      refreshAvatars(gb, prof);
      if (st.settlement.written !== null) st.settlement.inFlightTarget = Math.round(st.settlement.original * prof.settlementScale);
    }
    function tick() {
      if (!st.started || st.disposed) return getState();
      try { tickOnce(); }
      catch (error) {
        st.stats.fieldErrors++; st.lastError = errorText(error); st.faulted = true; st.mode = 'native'; st.desiredMode = 'native';
        emit('ERROR', 'engine.faulted', { error: errorText(error) });
        try { restoreAllAvatars('fault', true); restoreSettlement('fault'); restoreAllAnimations('fault', false); } catch (_) {}
      }
      return getState();
    }
    function setMode(next) {
      if (st.disposed) return false;
      if (!isMode(next)) { emit('WARN', 'mode.invalid', { value: String(next) }); return false; }
      if (st.faulted) { emit('WARN', 'mode.locked_fault', { requested: next }); return false; }
      var prev = st.mode;
      st.mode = next; st.desiredMode = next; st.settingsWarning = null;
      if (prev !== next) { st.stats.modeChanges++; emit('INFO', 'mode.changed', { from: prev, to: next, avatarScale: profile(next).avatarScale, settlementScale: profile(next).settlementScale, animationScale: profile(next).animationScale }); }
      persistMode(next);
      tick();
      return true;
    }
    function getMode() { return st.mode; }
    function start() {
      if (st.disposed || st.started) return false;
      st.started = true;
      emit('INFO', 'engine.started', { version: VERSION, mode: st.mode });
      tick();
      try {
        if (typeof options.setInterval === 'function') st.timer = options.setInterval(tick, pollMs);
        else if (typeof root.setInterval === 'function') st.timer = root.setInterval.call(root, tick, pollMs);
      } catch (error) { st.lastError = errorText(error); emit('WARN', 'timer.start_failed', { error: st.lastError }); }
      return true;
    }
    function clearPoll() {
      if (st.timer === null) return; var id = st.timer; st.timer = null;
      try { if (typeof options.clearInterval === 'function') options.clearInterval(id); else if (typeof root.clearInterval === 'function') root.clearInterval.call(root, id); } catch (_) {}
    }
    function restoreNow(reason) {
      clearPoll();
      try { restoreAllAvatars(reason || 'restore', false); } catch (_) {}
      try { restoreAllAnimations(reason || 'restore', false); } catch (_) {}
      try { restoreSettlement(reason || 'restore'); } catch (_) {}
    }
    function dispose() {
      if (st.disposed) return getState();
      restoreNow('dispose');
      st.disposed = true; st.started = false; st.compatContext = null;
      emit('INFO', 'engine.disposed', { mode: st.mode });
      return getState();
    }
    function attachCompat(ctx) { if (ctx && typeof ctx.guard.snapshot === 'function') st.compatContext = ctx; }
    function getState() {
      var activeProf = profile(st.mode);
      return {
        version: VERSION, mode: st.mode, label: activeProf.label, started: st.started, disposed: st.disposed, faulted: st.faulted,
        activeBattle: st.active, battleToken: st.battleToken, safeBoundary: safeBoundary(safeApi().gb, safeApi().action),
        settingsFile: settingsFile || null, settingsWarning: st.settingsWarning, lastSettingsWrite: st.lastSettingsWrite ? { ok: st.lastSettingsWrite.ok, mode: st.lastSettingsWrite.mode } : null,
        lastError: st.lastError, profile: { avatarScale: activeProf.avatarScale, settlementScale: activeProf.settlementScale, animationScale: activeProf.animationScale },
        settlement: { original: st.settlement.original, written: st.settlement.written, yielded: st.settlement.yielded, skipReason: st.settlement.skipReason, target: st.mode === 'native' ? null : Math.round(NATIVE_SETTLEMENT_MS * activeProf.settlementScale) },
        avatars: st.records.map(function (r) { return { name: recordName(r), original: r.original, written: r.written, yielded: !!r.yielded, parts: r.parts.length }; }),
        animations: st.animations.map(function (r) { return { id: r.id, original: r.original, written: r.written, battle: r.battle }; }),
        stats: JSON.parse(JSON.stringify(st.stats))
      };
    }
    var api = { version: VERSION, start: start, tick: tick, setMode: setMode, getMode: getMode, getState: getState, dispose: dispose, restoreNow: restoreNow, attachCompat: attachCompat, protectAnimations: protectAnimations, isGuardSafe: isGuardSafe, guardRevision: guardRevision };
    return Object.freeze(api);
  }
  return Object.freeze({ version: VERSION, VERSION: VERSION, MODES: Object.freeze(MODE_ORDER.map(function (m) { return Object.freeze({ value: m, label: PROFILE_DEFS[m].label, avatarScale: PROFILE_DEFS[m].avatarScale, settlementScale: PROFILE_DEFS[m].settlementScale, animationScale: PROFILE_DEFS[m].animationScale }); })), NATIVE_SETTLEMENT_MS: NATIVE_SETTLEMENT_MS, MAX_ANIMATION_FPS: MAX_ANIMATION_FPS, createEngine: createEngine });
}));
    return module.exports;
  }
  function loadMain(module, exports, require) {
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WitchPaceMain = factory();
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  var VERSION = '0.2.0';
  var CAPABILITY = 'battle.rhythm';
  var CLAIM_ID = 'witchpace.profile';
  function createRuntime(options) {
    options = options || {};
    var root = options.root;
    if (!root) throw new Error('WitchPace main: root window is required');
    var modules = options.modules || {};
    if (!modules.Compat || !modules.NativeUI || !modules.Pace) throw new Error('WitchPace main: bundled modules are missing');
    if (root.__WitchPaceBootedV1) return root.__WitchPaceBootedV1;
    var nodeRequire = options.nodeRequire || (typeof require === 'function' ? require : null);
    var fs = options.fs || (nodeRequire ? nodeRequire('fs') : null);
    var path = options.path || (nodeRequire ? nodeRequire('path') : null);
    var gameRoot = options.gameRoot;
    if (!gameRoot && typeof process !== 'undefined' && process && typeof process.cwd === 'function') gameRoot = process.cwd();
    var stateDir = options.stateDir || (path && gameRoot ? path.join(gameRoot, 'witchpace') : null);
    var settingsFile = options.settingsFile || (path && stateDir ? path.join(stateDir, 'settings.json') : null);
    var logFile = options.logFile || (path && stateDir ? path.join(stateDir, 'runtime.log') : null);
    var logReady = false;
    function formatData(data) {
      if (data === undefined) return '';
      try { return ' ' + JSON.stringify(data); } catch (_) { return ' {unserializable}'; }
    }
    function writeLog(level, event, data) {
      if (options.logToFile === false || !fs || !path || !logFile) return;
      try {
        if (!logReady) { fs.mkdirSync(path.dirname(logFile), { recursive: true }); logReady = true; }
        var stamp = new Date().toISOString();
        fs.appendFileSync(logFile, '[' + stamp + '] [' + String(level || 'INFO') + '] ' + String(event) + formatData(data) + '\n', 'utf8');
      } catch (_) { logReady = false; }
    }
    var engine = modules.Pace.createEngine({
      root: root, fs: fs, path: path, settingsFile: settingsFile, stateDir: stateDir, mode: options.mode,
      pollMs: options.pollMs || 50,
      setInterval: options.setInterval || function (fn, ms) { return root.setInterval.call(root, fn, ms); },
      clearInterval: options.clearInterval || function (id) { return root.clearInterval.call(root, id); },
      log: function (record) { writeLog(record.level, record.event, record.data); }
    });
    var compat = null, ui = null, disposed = false;
    try {
      compat = modules.Compat.createCompat({
        guard: function (request) {
          var tag = request && request.tag;
          var ok = engine.isGuardSafe(tag);
          return { ok: ok, reason: ok ? 'safe' : 'pace-guard', revision: engine.guardRevision() };
        },
        setTimeout: options.setTimeout || function (fn, ms) { return root.setTimeout.call(root, fn, ms); },
        clearTimeout: options.clearTimeout || function (id) { return root.clearTimeout.call(root, id); },
        onError: function (info, state) { writeLog('ERROR', 'compat.error', info || {}); }
      });
      compat.defineCapability(CAPABILITY, { description: 'Cooperative ownership slot for bounded battle presentation pacing' });
      compat.claim(CAPABILITY, {
        id: CLAIM_ID, priority: 100,
        install: function (ctx) {
          engine.attachCompat(ctx);
          try { engine.protectAnimations(ctx); } catch (hookError) { writeLog('WARN', 'animation.install_failed', { error: String(hookError && hookError.message || hookError) }); }
          ctx.onCleanup(function () { engine.restoreNow('compat-cleanup'); });
        }
      });
      compat.enable();
    } catch (error) {
      writeLog('WARN', 'compat.unavailable', { error: String(error && error.message || error) });
      compat = null;
    }
    engine.start();
    try {
      ui = modules.NativeUI.createNativeUI({
        getGameAPI: function () { return root; }, getValue: function () { return engine.getMode(); },
        onChange: function (value) { return engine.setMode(value); },
        title: '出牌节奏', modes: modules.Pace.MODES.map(function (m) { return { value: m.value, label: m.label }; }),
        autoStart: false,
        log: function (line, detail) { writeLog('INFO', 'native-ui', { message: line, detail: detail || null }); }
      });
      ui.start();
    } catch (error2) {
      writeLog('WARN', 'native-ui.unavailable', { error: String(error2 && error2.message || error2) });
      ui = null;
    }
    var state = { version: VERSION };
    function getState() {
      return { version: VERSION, mode: engine.getMode(), disposed: disposed, engine: engine.getState(), nativeUI: ui ? ui.getState() : null, compatibility: compat ? compat.getState() : null };
    }
    function setMode(next) { return engine.setMode(next); }
    function dispose() {
      if (disposed) return getState();
      disposed = true;
      try { if (ui) ui.dispose(); } catch (_) {}
      try { engine.dispose(); } catch (_) {}
      try { if (compat) compat.uninstall(); } catch (_) {}
      try { if (root.WitchPace === publicApi) delete root.WitchPace; delete root.__WitchPaceBootedV1; } catch (_) {}
      writeLog('INFO', 'WitchPace.disposed', { version: VERSION });
      return getState();
    }
    function tick() { try { engine.tick(); if (ui) ui.tick(); } catch (_) {} return getState(); }
    var publicApi = Object.freeze({ version: VERSION, getMode: engine.getMode, getState: getState, setMode: setMode, dispose: dispose });
    var runtime = Object.freeze({ version: VERSION, getState: getState, tick: tick, setMode: setMode, dispose: dispose, engine: engine, nativeUI: function () { return ui; }, compat: function () { return compat; } });
    root.WitchPace = publicApi; root.__WitchPaceBootedV1 = runtime;
    writeLog('INFO', 'WitchPace.loaded', { version: VERSION, mode: engine.getMode(), gameRoot: gameRoot || null, moduleVersions: { compat: modules.Compat.version || null, nativeUI: modules.NativeUI.version || null, core: modules.Pace.version || null } });
    return runtime;
  }
  return { version: VERSION, createRuntime: createRuntime };
}));
    return module.exports;
  }
  try {
    var __compat = loadCompat({ exports: {} }, {}, nodeRequire);
    var __nativeUi = loadNativeUI({ exports: {} }, {}, nodeRequire);
    var __pace = loadPace({ exports: {} }, {}, nodeRequire);
    var __main = loadMain({ exports: {} }, {}, nodeRequire);
    __main.createRuntime({ root: rootWindow, nodeRequire: nodeRequire, modules: { Compat: __compat, NativeUI: __nativeUi, Pace: __pace } });
  } catch (error) {
    // A boot fault must be recorded without throwing into the host game. No partial patches are kept.
    try {
      var bootFs = nodeRequire('fs'), bootPath = nodeRequire('path');
      var errDir = bootPath.join(process.cwd(), 'witchpace');
      bootFs.mkdirSync(errDir, { recursive: true });
      bootFs.appendFileSync(bootPath.join(errDir, 'boot-error.log'), '[' + new Date().toISOString() + '] ' + String(error && error.stack || error) + '\n', 'utf8');
    } catch (_) {}
    try { if (rootWindow.console && rootWindow.console.error) rootWindow.console.error('[WitchPace] boot failed', error); } catch (_) {}
  }
}(typeof window !== 'undefined' ? window : this));
