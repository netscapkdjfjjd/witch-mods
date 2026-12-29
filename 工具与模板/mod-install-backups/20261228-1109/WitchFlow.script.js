/* WitchFlow 0.2.0-exp.1 — battle animation pacing + experimental save decoupling.
 * Independent, client-only mod for the NW.js / GameCreator build of 魔女黏糊笔记.
 * Presentation scaling is unchanged from v0.1.0. The opt-out asyncSave experiment
 * acknowledges battle checkpoint saves before their background disk write finishes.
 */
(function (root) {
  'use strict';

  var NAME = 'WitchFlow';
  var VERSION = '0.2.0-exp.1';
  var MIN_SCALED_FRAMES = 5;
  var DEFAULT_SPEED = 4;
  var config = (root && root.WitchFlowConfig) || {};
  var speed = clampSpeed(config.speed == null ? DEFAULT_SPEED : config.speed);
  var enabled = config.enabled !== false;
  // Experimental only: defaults ON in this build so the local trial is observable.
  // Set WitchFlowConfig = { asyncSave: false } (or call setAsyncSave(false)) to disable.
  var asyncSaveEnabled = config.asyncSave !== false;
  var previous = root && root.__WitchFlowInternals;
  if (previous && typeof previous.uninstall === 'function') previous.uninstall();

  var stats = {
    scaledWaits: 0,
    requestedFrames: 0,
    actualFrames: 0,
    lastOriginal: null,
    lastScaled: null
  };
  var installed = false;
  var originalWaitFrame = null;
  var wrapper = null;
  var triggerProto = null;
  var saveHost = null;
  var originalSaveGlobal = null;
  var saveWrapper = null;
  var saveHooked = false;
  var saveStats = {
    deferredCalls: 0,
    earlyCallbacks: 0,
    realCompleted: 0,
    realFailed: 0,
    pending: 0,
    maxPending: 0,
    backgroundMs: 0
  };

  function now() {
    try {
      return root.performance && typeof root.performance.now === 'function' ? root.performance.now() : Date.now();
    } catch (_) { return Date.now(); }
  }

  function clampSpeed(value) {
    var n = Math.round(Number(value));
    if (!isFinite(n)) return DEFAULT_SPEED;
    return Math.max(1, Math.min(8, n));
  }

  function battleActive() {
    try {
      return typeof GameBattle !== 'undefined' && GameBattle && GameBattle.state === 2;
    } catch (_) {
      return false;
    }
  }

  // Experimental event-pipeline change. This is installed on a zero-delay timer so
  // WitchQoL's native-save wrapper is already in place: our hook must be outermost.
  // We still wait for the real save in the background; only the battle event script
  // is told (once) that its checkpoint completed. Non-battle saves are untouched.
  function installSaveHook() {
    if (saveHooked) return true;
    var host;
    try { host = root.SinglePlayerGame; } catch (_) { return false; }
    if (!host || typeof host.saveGlobalData !== 'function') return false;
    saveHost = host;
    originalSaveGlobal = host.saveGlobalData;
    saveWrapper = function (onFin, globalData) {
      var self = this;
      var started = now();
      if (!asyncSaveEnabled || !battleActive()) {
        return originalSaveGlobal.apply(self, arguments);
      }
      saveStats.deferredCalls++;
      saveStats.pending++;
      if (saveStats.pending > saveStats.maxPending) saveStats.maxPending = saveStats.pending;
      var settled = false;
      var realCallback = function (success) {
        if (settled) return;
        settled = true;
        saveStats.pending = Math.max(0, saveStats.pending - 1);
        saveStats.backgroundMs += Math.max(0, now() - started);
        var ok = Array.isArray(success) ? success[0] : success;
        if (ok === true) saveStats.realCompleted++;
        else saveStats.realFailed++;
      };
      // Compatible with both the native callback convention and WitchQoL's wrappers.
      realCallback.runWith = function (args) {
        return realCallback(args && args.length ? args[0] : undefined);
      };
      var result;
      try {
        result = originalSaveGlobal.call(self, realCallback, globalData);
      } catch (error) {
        if (!settled) {
          settled = true;
          saveStats.pending = Math.max(0, saveStats.pending - 1);
          saveStats.realFailed++;
        }
        throw error;
      }
      // Defer one tick so the calling script has returned to the event loop first.
      // Deliver success exactly once; the real disk callback above never resumes it.
      root.setTimeout(function () {
        saveStats.earlyCallbacks++;
        try {
          if (typeof onFin === 'function') onFin(true);
          else if (onFin && typeof onFin.runWith === 'function') onFin.runWith([true]);
        } catch (_) { /* original event-loop errors must not break the disk write */ }
      }, 0);
      return result;
    };
    host.saveGlobalData = saveWrapper;
    saveHooked = host.saveGlobalData === saveWrapper;
    return saveHooked;
  }

  function install() {
    if (installed) return true;
    var CT = root && root.CommandTrigger;
    if (!CT || !CT.prototype || typeof CT.prototype.waitFrame !== 'function') return false;
    triggerProto = CT.prototype;
    originalWaitFrame = triggerProto.waitFrame;
    wrapper = function (frame) {
      var adjusted = frame;
      try {
        var n = Number(frame);
        var mainType = this && this.mainType;
        if (enabled && speed > 1 && battleActive() && isFinite(n) && n >= MIN_SCALED_FRAMES &&
            (mainType === CT.COMMAND_MAIN_TYPE_UI ||
             mainType === CT.COMMAND_MAIN_TYPE_CALL_COMMON_EVENT ||
             mainType === CT.COMMAND_MAIN_TYPE_FRAGMENT_EVENT)) {
          // Only fixed frame-count waits are shortened. Millisecond waits, save callbacks,
          // animation callbacks and animation speed itself are left untouched.
          adjusted = Math.max(1, Math.ceil(n / speed));
          stats.scaledWaits++;
          stats.requestedFrames += n;
          stats.actualFrames += adjusted;
          stats.lastOriginal = n;
          stats.lastScaled = adjusted;
        }
      } catch (_) {
        adjusted = frame;
      }
      return originalWaitFrame.call(this, adjusted);
    };
    triggerProto.waitFrame = wrapper;
    installed = triggerProto.waitFrame === wrapper;
    if (root.SinglePlayerGame && typeof root.SinglePlayerGame.saveGlobalData === 'function') {
      if (typeof root.setTimeout === 'function') root.setTimeout(installSaveHook, 0);
      else installSaveHook();
    }
    return installed;
  }

  function uninstall() {
    if (!installed) return true;
    try {
      if (triggerProto && triggerProto.waitFrame === wrapper) triggerProto.waitFrame = originalWaitFrame;
      asyncSaveEnabled = false;
      if (saveHost && saveHost.saveGlobalData === saveWrapper) {
        saveHost.saveGlobalData = originalSaveGlobal;
        saveHooked = false;
      }
    } catch (_) {
      return false;
    }
    installed = false;
    if (root.__WitchFlowInternals === internals) {
      try { delete root.__WitchFlowInternals; } catch (_) { root.__WitchFlowInternals = undefined; }
    }
    return true;
  }

  var internals = {
    version: VERSION,
    wrapper: wrapper,
    uninstall: uninstall
  };

  var api = {
    name: NAME,
    version: VERSION,
    installed: false,
    reason: '',
    setSpeed: function (value) {
      var next = clampSpeed(value);
      speed = next;
      return speed;
    },
    getSpeed: function () { return speed; },
    enable: function () {
      enabled = true;
      return true;
    },
    disable: function () {
      enabled = false;
      return false;
    },
    isEnabled: function () { return enabled; },
    setAsyncSave: function (value) {
      asyncSaveEnabled = value !== false;
      return asyncSaveEnabled;
    },
    getAsyncSave: function () { return asyncSaveEnabled; },
    getDiagnostics: function () {
      return {
        version: VERSION,
        installed: installed,
        enabled: enabled,
        speed: speed,
        minScaledFrames: MIN_SCALED_FRAMES,
        battleActive: battleActive(),
        asyncSave: {
          enabled: asyncSaveEnabled,
          hooked: saveHooked,
          deferredCalls: saveStats.deferredCalls,
          earlyCallbacks: saveStats.earlyCallbacks,
          realCompleted: saveStats.realCompleted,
          realFailed: saveStats.realFailed,
          pending: saveStats.pending,
          maxPending: saveStats.maxPending,
          backgroundMs: Math.round(saveStats.backgroundMs)
        },
        stats: {
          scaledWaits: stats.scaledWaits,
          requestedFrames: stats.requestedFrames,
          actualFrames: stats.actualFrames,
          lastOriginal: stats.lastOriginal,
          lastScaled: stats.lastScaled
        }
      };
    },
    uninstall: uninstall
  };

  root.__WitchFlowInternals = internals;
  var ok = install();
  api.installed = ok;
  api.reason = ok ? 'installed' : 'CommandTrigger.prototype.waitFrame was not found';
  root.WitchFlow = api;
})(typeof window !== 'undefined' ? window : this);
