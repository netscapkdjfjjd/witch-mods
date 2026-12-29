/*!
 * WitchEffectsProbe v0.2.0-probe — passive in-memory diagnostic.
 * It observes calls to GameBattleAction.showDamage and returns the original
 * result (or rethrows the original exception) unchanged. It does not suppress
 * popups, alter arguments, invoke callbacks, schedule timers, draw random
 * numbers, or write files/storage. This is NOT a performance optimization.
 */
(function (root, factory) {
  var lib = factory(root);
  if (typeof module === 'object' && module && module.exports) {
    module.exports = lib;
    return;
  }
  if (root) {
    try {
      if (!root.WitchEffectsProbe) {
        var probe = lib.createObserver({ root: root });
        probe.install();
        root.WitchEffectsProbe = probe;
      }
    } catch (error) {
      try {
        if (!root.WitchEffectsProbe) {
          root.WitchEffectsProbe = { version: lib.version, status: 'boot-error', bootError: String(error && error.message || error) };
        }
      } catch (ignored) {}
    }
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  var VERSION = '0.2.0-probe';
  var NAME = 'WitchEffectsProbe';
  var hasOwn = Object.prototype.hasOwnProperty;

  function freshStats() {
    return {
      calls: 0, eligible: 0, critEligible: 0, ordinaryEligible: 0, ineligible: 0,
      withFinArg: 0, returned: 0, threw: 0,
      timed: 0, totalObservedMs: 0, maxObservedMs: 0,
      over1ms: 0, over5ms: 0, over16ms: 0, byType: {}
    };
  }
  function finiteNumber(value) {
    return typeof value === 'number' && value === value && value !== Infinity && value !== -Infinity;
  }

  function createObserver(options) {
    options = options || {};
    var host = options.root || root || {};
    var original = null;
    var wrapper = null;
    var installedHook = null;
    var active = false;
    var retired = false;
    var status = 'not-installed';
    var stats = freshStats();
    var internalErrors = 0;
    var clockErrors = 0;
    var clock = null;
    var measureSource = 'unavailable';

    function chooseClock() {
      if (typeof options.now === 'function') {
        clock = options.now;
        measureSource = 'injected';
        return;
      }
      try {
        var perf = host.performance;
        if (perf && typeof perf.now === 'function') {
          clock = function () { return perf.now(); };
          measureSource = 'performance.now';
          return;
        }
      } catch (error) { clockErrors++; }
      try {
        var date = host.Date;
        if (date && typeof date.now === 'function') {
          clock = function () { return date.now(); };
          measureSource = 'Date.now';
          return;
        }
      } catch (error2) { clockErrors++; }
    }

    function readClock() {
      if (!clock) return -1;
      try {
        var value = clock();
        if (finiteNumber(value)) return value;
        clockErrors++;
      } catch (error) { clockErrors++; }
      return -1;
    }

    function record(start, callArgs, returnedNormally) {
      try {
        var end = readClock();
        var type = callArgs[1];
        var isEligible = typeof type === 'number' && type % 1 === 0 && type >= 0 && type <= 4;
        var isCrit = !!callArgs[3];
        stats.calls++;
        if (isEligible) {
          stats.eligible++;
          if (isCrit) stats.critEligible++; else stats.ordinaryEligible++;
        } else {
          stats.ineligible++;
        }
        if (typeof type === 'number') {
          var key = String(type);
          stats.byType[key] = (hasOwn.call(stats.byType, key) ? stats.byType[key] : 0) + 1;
        }
        if (callArgs.length >= 5 && callArgs[4] !== undefined && callArgs[4] !== null) stats.withFinArg++;
        if (returnedNormally) stats.returned++; else stats.threw++;
        if (finiteNumber(start) && start >= 0 && end >= 0 && end >= start) {
          var elapsed = end - start;
          stats.timed++;
          stats.totalObservedMs += elapsed;
          if (elapsed > stats.maxObservedMs) stats.maxObservedMs = elapsed;
          if (elapsed > 1) stats.over1ms++;
          if (elapsed > 5) stats.over5ms++;
          if (elapsed > 16) stats.over16ms++;
        }
      } catch (error) {
        // Diagnostics must never replace the game's return value or exception.
        internalErrors++;
      }
    }

    function observedWrapper() {
      // No named formal parameters: apply() and the final recorder both receive
      // the caller's exact argument list and `this` value.
      if (!active || retired) return original.apply(this, arguments);
      var started = readClock();
      var returnedNormally = false;
      try {
        var result = original.apply(this, arguments);
        returnedNormally = true;
        return result;
      } finally {
        record(started, arguments, returnedNormally);
      }
    }

    function install() {
      if (installedHook || retired) return api;
      try {
        var action = host.GameBattleAction;
        if (!action || typeof action.showDamage !== 'function') {
          status = 'unsupported';
          return api;
        }
        original = action.showDamage;
        wrapper = observedWrapper;
        action.showDamage = wrapper;
        if (action.showDamage !== wrapper) {
          original = null;
          wrapper = null;
          status = 'hook-failed';
          return api;
        }
        installedHook = action;
        active = true;
        status = 'observing';
      } catch (error) {
        internalErrors++;
        original = null;
        wrapper = null;
        installedHook = null;
        active = false;
        status = 'hook-failed';
      }
      return api;
    }

    function resetStats() {
      stats = freshStats();
      return api;
    }

    function dispose() {
      if (retired) return api;
      retired = true;
      active = false;
      var hook = installedHook;
      installedHook = null;
      if (!hook || !wrapper) {
        status = 'disposed';
        return api;
      }
      try {
        if (hook.showDamage === wrapper) {
          hook.showDamage = original;
          status = hook.showDamage === original ? 'disposed-restored' : 'disposed-inert';
        } else {
          // A later wrapper is above us. Leave its chain intact; ours is now
          // a transparent pass-through with no measurement or bookkeeping.
          status = 'disposed-detached';
        }
      } catch (error) {
        internalErrors++;
        status = 'disposed-inert';
      }
      return api;
    }

    function getSnapshot() {
      var byType = {};
      for (var key in stats.byType) {
        if (hasOwn.call(stats.byType, key)) byType[key] = stats.byType[key];
      }
      return {
        name: NAME, version: VERSION, status: status,
        observing: !!(active && !retired && installedHook),
        measureSource: measureSource, internalErrors: internalErrors, clockErrors: clockErrors,
        stats: {
          calls: stats.calls, eligible: stats.eligible, critEligible: stats.critEligible,
          ordinaryEligible: stats.ordinaryEligible, ineligible: stats.ineligible,
          withFinArg: stats.withFinArg, returned: stats.returned, threw: stats.threw,
          timed: stats.timed, totalObservedMs: stats.totalObservedMs, maxObservedMs: stats.maxObservedMs,
          over1ms: stats.over1ms, over5ms: stats.over5ms, over16ms: stats.over16ms, byType: byType
        }
      };
    }

    chooseClock();
    var api = {
      name: NAME, version: VERSION, passive: true, install: install, dispose: dispose,
      reset: resetStats, resetStats: resetStats, getSnapshot: getSnapshot
    };
    return api;
  }

  return { version: VERSION, name: NAME, createObserver: createObserver };
}));
