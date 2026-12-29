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
