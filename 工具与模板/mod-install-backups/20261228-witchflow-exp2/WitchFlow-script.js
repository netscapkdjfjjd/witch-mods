/* WitchFlow 0.3.0-exp.1 — battle animation pacing + serial async save engine.
 * Independent, client-only mod for the NW.js / GameCreator build of 魔女黏糊笔记.
 *
 * Presentation scaling is unchanged from v0.1.0.
 *
 * Save engine (default mode "async"):
 *  - Every intercepted saveGlobalData(onFin, null/undefined) request is
 *    acknowledged with success on the next tick, so the game event script
 *    never waits for zip/AES/disk or backup work.
 *  - Real saves are strictly serial: at most one native save is in flight,
 *    bursts collapse with a debounce, and at most one trailing save is kept
 *    so the newest state is eventually written.
 *  - In battle (GameBattle.state 1..3) real saves are capped at ONE per
 *    battleRound and only start at a round-start / player-control checkpoint
 *    (or after the battle ends for the final unsaved tail). Other save
 *    requests in that round are only accounted as dirty, never written
 *    individually.
 *  - Outside battle, room arrival / leaving a room for the map / chest rooms
 *    still save asynchronously: debounce (default 350 ms), max wait (1500 ms),
 *    minimum spacing between real save starts (1000 ms) and one trailing save.
 *  - Explicit calls with globalData != null are passed through to the native
 *    function untouched (and synchronously), preserving native semantics.
 *
 * Modes: "async" (default), "room" (no real save during battle; one flush on
 * battle exit), "deal" (battle saves only when a save request itself lands at
 * a new round's deal/control checkpoint; unsaved tail flushed on battle exit),
 * "native" (no save interception at all).
 *
 * Trade-off: game callbacks are acknowledged before bytes reach disk. A
 * crash/power loss during the debounce/queue window can lose the newest
 * progress; the previous on-disk save remains intact. This is experimental.
 */
(function (root) {
  'use strict';

  var NAME = 'WitchFlow';
  var VERSION = '0.3.0-exp.1';
  var MIN_SCALED_FRAMES = 5;
  var DEFAULT_SPEED = 4;
  var DEFAULT_SAVE_MODE = 'async';
  var SAVE_DEBOUNCE_MS = 350;
  var SAVE_DEBOUNCE_MAX_MS = 1500;
  var SAVE_MIN_INTERVAL_MS = 1000;
  var SAVE_RETRY_DELAY_MS = 1000;
  var WATCH_INTERVAL_MS = 250;
  var HOOK_RETRY_MS = 250;
  var SAVE_MODES = { async: true, room: true, deal: true, native: true };

  var config = (root && root.WitchFlowConfig) || {};
  var speed = clampSpeed(config.speed == null ? DEFAULT_SPEED : config.speed);
  var enabled = config.enabled !== false;
  var rawMode = config.saveMode != null ? config.saveMode : (config.savePolicy != null ? config.savePolicy : null);
  var saveMode = rawMode != null ? normalizeSaveMode(rawMode) : DEFAULT_SAVE_MODE;
  // Backward compatibility with the v0.2 experimental switch.
  if (config.asyncSave === false && rawMode == null) saveMode = 'native';
  if (config.asyncSave === true && rawMode == null) saveMode = DEFAULT_SAVE_MODE;
  var saveTiming = normalizeTiming(config);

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
  var speedWrapper = null;
  var saveHookWrapper = null;
  var triggerProto = null;

  var engine = null;
  var hookInstallTimer = null;
  var hookRetryTimer = null;
  var saveHooked = false;
  var lastDecision = 'init';
  var lastReason = '';
  var lastError = '';

  var saveStats = {
    requested: 0,
    deferredCalls: 0,
    earlyCallbacks: 0,
    ackErrors: 0,
    explicitPassthrough: 0,
    battleRequests: 0,
    outsideRequests: 0,
    suppressedBattle: 0,
    scheduledOutside: 0,
    scheduledBattle: 0,
    coalesced: 0,
    realStarted: 0,
    realCompleted: 0,
    realFailed: 0,
    syncErrors: 0,
    retriesScheduled: 0,
    backgroundMs: 0,
    lastDurationMs: 0,
    maxDurationMs: 0,
    maxInFlight: 0,
    battleRealStarted: 0,
    outsideRealStarted: 0,
    battleExitsFlushed: 0
  };

  function now() {
    try {
      return root.performance && typeof root.performance.now === 'function' ? root.performance.now() : Date.now();
    } catch (_) { return Date.now(); }
  }

  function clampNumber(value, min, max, fallback) {
    if (value == null || value === '') return fallback;
    var n = Number(value);
    if (!isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function normalizeTiming(cfg) {
    var debounce = Math.round(clampNumber(cfg.saveDebounceMs, 0, 5000, SAVE_DEBOUNCE_MS));
    var maxDebounce = Math.round(clampNumber(cfg.saveDebounceMaxMs, debounce, 60000, Math.max(SAVE_DEBOUNCE_MAX_MS, debounce)));
    var minInterval = Math.round(clampNumber(cfg.saveMinIntervalMs, 0, 60000, SAVE_MIN_INTERVAL_MS));
    var retryDelay = Math.round(clampNumber(cfg.saveRetryDelayMs, 0, 60000, SAVE_RETRY_DELAY_MS));
    return { debounceMs: debounce, maxDebounceMs: maxDebounce, minIntervalMs: minInterval, retryDelayMs: retryDelay };
  }

  function clampSpeed(value) {
    var n = Math.round(Number(value));
    if (!isFinite(n)) return DEFAULT_SPEED;
    return Math.max(1, Math.min(8, n));
  }

  function normalizeSaveMode(value) {
    if (value === 'async' || value === 'room' || value === 'deal' || value === 'native') return value;
    return DEFAULT_SAVE_MODE;
  }

  function battleActive() {
    try {
      return typeof GameBattle !== 'undefined' && GameBattle && GameBattle.state === 2;
    } catch (_) { return false; }
  }

  // Battle lifecycle: entering (1), active (2), victory/reward (3).
  function battleLifecycle() {
    try {
      if (typeof GameBattle === 'undefined' || !GameBattle) return false;
      var state = GameBattle.state;
      return state === 1 || state === 2 || state === 3;
    } catch (_) { return false; }
  }

  function getBattleRound() {
    try {
      if (typeof GameBattle === 'undefined' || !GameBattle) return null;
      return typeof GameBattle.battleRound === 'number' ? GameBattle.battleRound : null;
    } catch (_) { return null; }
  }

  // Round-start / player-control window: the moment a new round is ready for
  // input (or cards have been dealt and control returned to the player).
  function playerControlReady() {
    try {
      return typeof GameBattle !== 'undefined' && GameBattle && GameBattle.state === 2 &&
        GameBattle.playerControlEnabled === true &&
        (GameBattle.inTurnStage === 2 || GameBattle.inTurnStage === undefined) &&
        typeof GameBattle.battleRound === 'number';
    } catch (_) { return false; }
  }

  function saveEngineActive() {
    return engine !== null && !engine.disposed && saveMode !== 'native';
  }

  // ---------------------------------------------------------------- timers

  function clearTimeoutSafe(id) {
    if (id != null && typeof root.clearTimeout === 'function') {
      try { root.clearTimeout(id); } catch (_) {}
    }
    return null;
  }

  function clearIntervalSafe(id) {
    if (id != null && typeof root.clearInterval === 'function') {
      try { root.clearInterval(id); } catch (_) {}
    }
    return null;
  }

  function clearTimer(eng) {
    if (eng.timer != null) {
      clearTimeoutSafe(eng.timer);
      eng.timer = null;
    }
    eng.timerReason = '';
  }

  function clearPendingSince(eng) {
    eng.pendingSince = null;
  }

  function clearHookInstallTimer() {
    if (hookInstallTimer != null) {
      clearTimeoutSafe(hookInstallTimer);
      hookInstallTimer = null;
    }
  }

  function clearHookRetry() {
    if (hookRetryTimer != null) {
      clearIntervalSafe(hookRetryTimer);
      hookRetryTimer = null;
    }
  }

  // -------------------------------------------------------------- acks

  function deliverAck(rec) {
    if (rec.delivered) return;
    rec.delivered = true;
    saveStats.earlyCallbacks++;
    try {
      if (typeof rec.onFin === 'function') rec.onFin(true);
      else if (rec.onFin && typeof rec.onFin.runWith === 'function') rec.onFin.runWith([true]);
    } catch (_) {
      // Original event-loop errors must not break disk work.
      saveStats.ackErrors++;
    }
  }

  function scheduleAck(eng, onFin) {
    var rec = { timer: null, delivered: false, onFin: onFin };
    if (typeof root.setTimeout !== 'function') {
      deliverAck(rec);
      return rec;
    }
    rec.timer = root.setTimeout(function () {
      rec.timer = null;
      var idx = eng.acks.indexOf(rec);
      if (idx !== -1) eng.acks.splice(idx, 1);
      deliverAck(rec);
    }, 0);
    eng.acks.push(rec);
    return rec;
  }

  function flushAcks(eng) {
    var list = eng.acks || [];
    eng.acks = [];
    for (var i = 0; i < list.length; i++) {
      var rec = list[i];
      if (rec.delivered) continue;
      if (rec.timer != null) {
        clearTimeoutSafe(rec.timer);
        rec.timer = null;
      }
      // Deliver before restoring/replacing the wrapper so a pending game
      // callback is never lost when the engine is uninstalled or switched.
      deliverAck(rec);
    }
  }

  // ------------------------------------------------------- real save queue

  function armTimer(eng, delay, reason) {
    clearTimer(eng);
    eng.timerReason = reason || '';
    var d = Math.max(0, delay || 0);
    if (typeof root.setTimeout !== 'function') {
      eng.timer = null;
      fireReal(eng, reason);
      return;
    }
    eng.timer = root.setTimeout(function () {
      eng.timer = null;
      var why = eng.timerReason;
      eng.timerReason = '';
      if (eng.disposed || engine !== eng || saveMode === 'native') return;
      fireReal(eng, why);
    }, d);
  }

  // Debounced scheduling for a save request / trailing save. Bursts collapse:
  // each new request extends the debounce, bounded by maxDebounceMs, while
  // never starting earlier than minIntervalMs after the previous real start.
  function armDebounced(eng, reason, inBattle) {
    var t = now();
    if (eng.pendingSince == null) eng.pendingSince = t;
    var wait = saveTiming.debounceMs;
    var minWait = eng.lastRealStartAt + saveTiming.minIntervalMs - t;
    if (minWait > wait) wait = minWait;
    var maxRemaining = saveTiming.maxDebounceMs - (t - eng.pendingSince);
    if (maxRemaining < 0) maxRemaining = 0;
    if (wait > maxRemaining) wait = maxRemaining;
    if (wait < 0) wait = 0;
    var hadTimer = eng.timer != null;
    if (hadTimer) {
      clearTimer(eng);
      saveStats.coalesced++;
    }
    if (inBattle) saveStats.scheduledBattle++;
    else saveStats.scheduledOutside++;
    lastDecision = inBattle ? 'scheduled-battle' : 'scheduled-outside';
    lastReason = reason || '';
    eng.timerReason = reason || '';
    eng.timer = root.setTimeout(function () {
      eng.timer = null;
      var why = eng.timerReason;
      eng.timerReason = '';
      if (eng.disposed || engine !== eng || saveMode === 'native') return;
      fireReal(eng, why);
    }, wait);
  }

  function requestRealSave(eng, reason) {
    if (eng.disposed || engine !== eng || saveMode === 'native') return;
    eng.dirty = true;
    if (battleLifecycle()) {
      if (saveMode === 'room') {
        lastDecision = 'deferred-battle';
        lastReason = reason || '';
        return;
      }
      if (saveMode === 'async' || saveMode === 'deal') {
        var round = getBattleRound();
        var checkpoint = playerControlReady() && round !== null && eng.lastBattleSavedRound !== round;
        if (!checkpoint) {
          lastDecision = 'deferred-battle';
          lastReason = reason || '';
          return;
        }
        if (eng.inFlight) {
          saveStats.coalesced++;
          lastDecision = 'queued-behind-real';
          lastReason = reason || '';
          return;
        }
        armDebounced(eng, reason, true);
        return;
      }
      return;
    }
    // Outside battle: a previous battle's saved round must not leak into the
    // next battle.
    eng.lastBattleSavedRound = null;
    if (eng.inFlight) {
      saveStats.coalesced++;
      lastDecision = 'queued-behind-real';
      lastReason = reason || '';
      return;
    }
    armDebounced(eng, reason, false);
  }

  function fireReal(eng, reason) {
    if (eng.disposed || engine !== eng || saveMode === 'native') return false;
    eng.pendingSince = null;
    if (eng.inFlight) {
      eng.dirty = true;
      lastDecision = 'queued-behind-real';
      return false;
    }
    if (battleLifecycle()) {
      if (saveMode === 'room') {
        lastDecision = 'deferred-battle';
        lastReason = 'room mode';
        return false;
      }
      if (saveMode === 'async' || saveMode === 'deal') {
        var round = getBattleRound();
        if (!playerControlReady() || round === null || eng.lastBattleSavedRound === round) {
          lastDecision = 'deferred-battle';
          lastReason = round === null ? 'no battle round' :
            (eng.lastBattleSavedRound === round ? 'round already has a real save' : 'not at round-start checkpoint');
          return false;
        }
      }
    }
    var t = now();
    var minWait = eng.lastRealStartAt + saveTiming.minIntervalMs - t;
    if (minWait > 0) {
      armTimer(eng, minWait, reason || 'min-interval');
      return false;
    }
    return startRealSave(eng, reason);
  }

  function startRealSave(eng, reason) {
    if (eng.disposed || engine !== eng || saveMode === 'native') return false;
    if (eng.inFlight) {
      eng.dirty = true;
      lastDecision = 'queued-behind-real';
      return false;
    }
    if (!eng.host || typeof eng.original !== 'function') {
      lastDecision = 'no-native-save';
      return false;
    }
    var inBattle = battleLifecycle();
    var round = inBattle ? getBattleRound() : null;
    if (inBattle) {
      if (saveMode === 'room') {
        lastDecision = 'deferred-battle';
        lastReason = 'room mode';
        return false;
      }
      if (saveMode === 'async' || saveMode === 'deal') {
        if (!playerControlReady() || round === null || eng.lastBattleSavedRound === round) {
          lastDecision = 'deferred-battle';
          lastReason = eng.lastBattleSavedRound === round ? 'round already has a real save' : 'not at round-start checkpoint';
          return false;
        }
      }
    }
    clearTimer(eng);
    eng.pendingSince = null;
    eng.inFlight = true;
    eng.dirty = false;
    eng.startedSeq = eng.requestSeq;
    var started = now();
    eng.lastRealStartAt = started;
    if (inBattle && (saveMode === 'async' || saveMode === 'deal')) {
      eng.lastBattleSavedRound = round;
      saveStats.battleRealStarted++;
    } else {
      saveStats.outsideRealStarted++;
    }
    saveStats.realStarted++;
    if (saveStats.maxInFlight < 1) saveStats.maxInFlight = 1;
    lastDecision = 'real-start';
    lastReason = reason || '';
    var settled = false;
    var realCallback = function (success) {
      if (settled) return undefined;
      settled = true;
      var duration = Math.max(0, now() - started);
      saveStats.backgroundMs += duration;
      saveStats.lastDurationMs = duration;
      if (duration > saveStats.maxDurationMs) saveStats.maxDurationMs = duration;
      var ok = Array.isArray(success) ? success[0] : success;
      var isOk = ok === true;
      if (isOk) saveStats.realCompleted++;
      else saveStats.realFailed++;
      eng.inFlight = false;
      if (eng.disposed || engine !== eng || saveMode === 'native') {
        lastDecision = isOk ? 'real-complete' : 'real-failed';
        return undefined;
      }
      if (!isOk) {
        handleRealFailure(eng, 'callback', null);
        return undefined;
      }
      lastError = '';
      eng.retryUsed = false;
      eng.errorHold = false;
      lastDecision = 'real-complete';
      if (eng.dirty || eng.requestSeq > eng.startedSeq) {
        eng.dirty = true;
        requestRealSave(eng, 'trailing');
      }
      return undefined;
    };
    // Compatible with both a plain function callback and WitchQoL's Callback
    // wrapper shape ({ runWith(args) }).
    realCallback.runWith = function (args) {
      return realCallback(args && args.length ? args[0] : undefined);
    };
    try {
      eng.original.call(eng.host, realCallback, null);
    } catch (error) {
      if (!settled) {
        eng.inFlight = false;
        saveStats.backgroundMs += Math.max(0, now() - started);
        saveStats.lastDurationMs = Math.max(0, now() - started);
        handleRealFailure(eng, 'sync', error);
      } else {
        // The native side already reported completion; never double-count or
        // call back the script again, just record the late error.
        lastError = String(error && error.message ? error.message : error);
      }
      return false;
    }
    return true;
  }

  function handleRealFailure(eng, kind, error) {
    if (kind === 'sync') {
      saveStats.realFailed++;
      saveStats.syncErrors++;
    }
    eng.inFlight = false;
    eng.dirty = true;
    if (error) lastError = String(error && error.message ? error.message : error);
    else if (!lastError) lastError = 'native save reported failure';
    lastDecision = kind === 'sync' ? 'real-sync-error' : 'real-failed';
    if (eng.disposed || engine !== eng || saveMode === 'native') return;
    if (battleLifecycle()) {
      // At most one real write attempt per battle round. Keep the state dirty;
      // the next round checkpoint, battle exit, or a later request retries.
      eng.errorHold = false;
      lastDecision = kind === 'sync' ? 'real-sync-error-deferred' : 'real-failed-deferred';
      return;
    }
    if (!eng.retryUsed) {
      eng.retryUsed = true;
      saveStats.retriesScheduled++;
      var delay = saveTiming.retryDelayMs;
      var minWait = eng.lastRealStartAt + saveTiming.minIntervalMs - now();
      if (minWait > delay) delay = minWait;
      eng.pendingSince = null;
      armTimer(eng, Math.max(0, delay), 'retry-after-error');
    } else {
      // Stop automatic retries until a new request (or manual flush) arrives;
      // the watcher must not spin on a persistently failing save.
      eng.errorHold = true;
      lastDecision = kind === 'sync' ? 'real-sync-error-await-request' : 'real-failed-await-request';
    }
  }

  // ------------------------------------------------------------ watcher

  function watchBattle() {
    if (!saveEngineActive()) return;
    try {
      var eng = engine;
      if (!eng || eng.disposed) return;
      var inBattle = battleLifecycle();
      if (saveMode === 'room') {
        if (eng.wasInBattle && !inBattle) {
          saveStats.battleExitsFlushed++;
          if (!eng.errorHold && eng.dirty && !eng.inFlight && eng.timer == null) requestRealSave(eng, 'battle-exit');
        }
      } else if (saveMode === 'async' || saveMode === 'deal') {
        if (inBattle) {
          // "async" also saves the unsaved tail when player control returns at
          // the next round even if no save command lands at that exact moment.
          if (saveMode === 'async' && !eng.errorHold && eng.dirty && !eng.inFlight && eng.timer == null && playerControlReady()) {
            var round = getBattleRound();
            if (round !== null && eng.lastBattleSavedRound !== round) requestRealSave(eng, 'round-checkpoint');
          }
        } else if (eng.wasInBattle) {
          saveStats.battleExitsFlushed++;
          if (!eng.errorHold && eng.dirty && !eng.inFlight && eng.timer == null) requestRealSave(eng, 'battle-exit');
        }
      }
      if (!inBattle) {
        if (!eng.errorHold && eng.dirty && !eng.inFlight && eng.timer == null) requestRealSave(eng, 'watchdog');
        eng.lastBattleSavedRound = null;
      }
      eng.wasInBattle = inBattle;
    } catch (_) {}
  }

  // --------------------------------------------------------- save hook

  function makeEngine(host, original) {
    return {
      host: host,
      original: original,
      wrapper: null,
      disposed: false,
      inFlight: false,
      dirty: false,
      timer: null,
      timerReason: '',
      pendingSince: null,
      requestSeq: 0,
      startedSeq: 0,
      lastRealStartAt: -Infinity,
      retryUsed: false,
      errorHold: false,
      lastBattleSavedRound: null,
      wasInBattle: battleLifecycle(),
      acks: [],
      watcherTimer: null
    };
  }

  function scheduleHookRetry() {
    if (hookRetryTimer != null || saveMode === 'native' || typeof root.setInterval !== 'function') return;
    hookRetryTimer = root.setInterval(function () {
      if (saveMode === 'native' || saveHooked) {
        clearHookRetry();
        return;
      }
      if (installSaveHook()) clearHookRetry();
    }, HOOK_RETRY_MS);
  }

  function scheduleHookInstall() {
    if (saveMode === 'native' || saveHooked || hookInstallTimer != null) return;
    if (typeof root.setTimeout !== 'function') {
      installSaveHook();
      return;
    }
    // Installed on a zero-delay timer so synchronous mods (e.g. WitchQoL's
    // native-save wrapper) are already in place: our hook is outermost.
    hookInstallTimer = root.setTimeout(function () {
      hookInstallTimer = null;
      if (saveMode === 'native' || saveHooked) return;
      installSaveHook();
    }, 0);
  }

  function installSaveHook() {
    if (saveMode === 'native') return false;
    if (engine && !engine.disposed && saveHooked) return true;
    var host;
    try { host = root.SinglePlayerGame; } catch (_) { host = null; }
    if (!host || typeof host.saveGlobalData !== 'function') {
      scheduleHookRetry();
      return false;
    }
    clearHookInstallTimer();
    clearHookRetry();
    var original = host.saveGlobalData;
    if (original === saveHookWrapper && saveHookWrapper !== null) {
      // Our own stale wrapper is somehow still installed: avoid double-wrapping.
      return false;
    }
    var eng = makeEngine(host, original);
    var hookFn = function (onFin, globalData) {
      var self = this;
      if (eng.disposed || engine !== eng || saveMode === 'native') {
        return eng.original.apply(self, arguments);
      }
      // Explicit data saves keep native semantics: synchronous, untouched.
      if (arguments.length > 1 && globalData != null) {
        saveStats.explicitPassthrough++;
        return eng.original.apply(self, arguments);
      }
      saveStats.requested++;
      saveStats.deferredCalls++;
      eng.requestSeq++;
      eng.retryUsed = false;
      eng.errorHold = false;
      var inBattle = battleLifecycle();
      if (inBattle) saveStats.battleRequests++;
      else saveStats.outsideRequests++;
      if (inBattle) {
        if (saveMode === 'room') {
          eng.dirty = true;
          saveStats.suppressedBattle++;
          saveStats.coalesced++;
          lastDecision = 'deferred-battle';
          lastReason = 'battle lifecycle (room mode)';
        } else {
          var round = getBattleRound();
          var checkpoint = playerControlReady() && round !== null && eng.lastBattleSavedRound !== round;
          if (checkpoint) {
            requestRealSave(eng, 'battle-checkpoint');
          } else {
            eng.dirty = true;
            saveStats.suppressedBattle++;
            saveStats.coalesced++;
            lastDecision = 'deferred-battle';
            lastReason = eng.lastBattleSavedRound === round ? 'round already has a real save' :
              'not at round-start checkpoint';
          }
        }
      } else {
        requestRealSave(eng, 'outside-battle');
      }
      // Next-tick success acknowledgement, exactly once, decoupled from disk.
      scheduleAck(eng, onFin);
      return undefined;
    };
    eng.wrapper = hookFn;
    try {
      host.saveGlobalData = hookFn;
    } catch (_) {
      return false;
    }
    saveHooked = host.saveGlobalData === hookFn;
    if (!saveHooked) return false;
    engine = eng;
    saveHookWrapper = hookFn;
    eng.wasInBattle = battleLifecycle();
    if (typeof root.setInterval === 'function') {
      eng.watcherTimer = root.setInterval(watchBattle, WATCH_INTERVAL_MS);
    }
    return true;
  }

  function uninstallSaveHook() {
    clearHookInstallTimer();
    clearHookRetry();
    var eng = engine;
    engine = null;
    saveHooked = false;
    if (!eng) return;
    eng.disposed = true;
    clearTimer(eng);
    if (eng.watcherTimer != null) {
      clearIntervalSafe(eng.watcherTimer);
      eng.watcherTimer = null;
    }
    // Deliver pending game callbacks before restoring so they never hang.
    flushAcks(eng);
    try {
      if (eng.host && eng.host.saveGlobalData === eng.wrapper) eng.host.saveGlobalData = eng.original;
    } catch (_) {}
    eng.inFlight = false;
    eng.dirty = false;
    eng.pendingSince = null;
    if (saveHookWrapper === eng.wrapper) saveHookWrapper = null;
  }

  // ------------------------------------------------------- speed hook

  function install() {
    if (installed) return true;
    var CT = root && root.CommandTrigger;
    if (!CT || !CT.prototype || typeof CT.prototype.waitFrame !== 'function') return false;
    triggerProto = CT.prototype;
    originalWaitFrame = triggerProto.waitFrame;
    speedWrapper = function (frame) {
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
    triggerProto.waitFrame = speedWrapper;
    installed = triggerProto.waitFrame === speedWrapper;
    if (installed && saveMode !== 'native') scheduleHookInstall();
    return installed;
  }

  function uninstall() {
    clearHookInstallTimer();
    uninstallSaveHook();
    var ok = true;
    try {
      if (triggerProto && triggerProto.waitFrame === speedWrapper) triggerProto.waitFrame = originalWaitFrame;
      else if (triggerProto && installed) ok = false;
    } catch (_) {
      ok = false;
    }
    installed = false;
    if (root.__WitchFlowInternals === internals) {
      try { delete root.__WitchFlowInternals; } catch (_) { root.__WitchFlowInternals = undefined; }
    }
    return ok;
  }

  var internals = {
    version: VERSION,
    wrapper: null,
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
    setSaveMode: function (value) {
      var next = normalizeSaveMode(value);
      if (next === 'native') {
        saveMode = 'native';
        uninstallSaveHook();
        lastDecision = 'mode-native';
        return saveMode;
      }
      var wasNative = saveMode === 'native';
      saveMode = next;
      if (wasNative || !saveHooked) {
        if (hookInstallTimer == null) {
          if (!installSaveHook()) scheduleHookInstall();
        }
      }
      return saveMode;
    },
    getSaveMode: function () { return saveMode; },
    // Backward-compatible aliases from v0.2.
    setAsyncSave: function (value) {
      return api.setSaveMode(value === false ? 'native' : DEFAULT_SAVE_MODE) !== 'native';
    },
    getAsyncSave: function () { return saveMode !== 'native'; },
    setSaveTiming: function (partial) {
      if (!partial || typeof partial !== 'object') return cloneTiming();
      saveTiming = normalizeTiming({
        saveDebounceMs: partial.debounceMs != null ? partial.debounceMs :
          (partial.saveDebounceMs != null ? partial.saveDebounceMs : saveTiming.debounceMs),
        saveDebounceMaxMs: partial.maxDebounceMs != null ? partial.maxDebounceMs :
          (partial.saveDebounceMaxMs != null ? partial.saveDebounceMaxMs : saveTiming.maxDebounceMs),
        saveMinIntervalMs: partial.minIntervalMs != null ? partial.minIntervalMs :
          (partial.saveMinIntervalMs != null ? partial.saveMinIntervalMs : saveTiming.minIntervalMs),
        saveRetryDelayMs: partial.retryDelayMs != null ? partial.retryDelayMs :
          (partial.saveRetryDelayMs != null ? partial.saveRetryDelayMs : saveTiming.retryDelayMs)
      });
      return cloneTiming();
    },
    getSaveTiming: function () { return cloneTiming(); },
    // Force the pending trailing save to start now (still serialized, still
    // subject to battle round cap and minimum spacing). Returns true if a
    // real save was started synchronously.
    flushSave: function (reason) {
      if (saveMode === 'native' || !saveEngineActive()) return false;
      var eng = engine;
      if (eng.inFlight) {
        eng.dirty = true;
        return false;
      }
      clearTimer(eng);
      eng.pendingSince = null;
      eng.retryUsed = false;
      eng.errorHold = false;
      return fireReal(eng, reason || 'manual-flush');
    },
    getDiagnostics: function () {
      var eng = engine;
      var inFlight = !!(eng && !eng.disposed && eng.inFlight);
      var dirty = !!(eng && !eng.disposed && eng.dirty);
      var finished = saveStats.realCompleted + saveStats.realFailed;
      return {
        version: VERSION,
        installed: installed,
        enabled: enabled,
        speed: speed,
        minScaledFrames: MIN_SCALED_FRAMES,
        battleActive: battleActive(),
        saveMode: saveMode,
        asyncSave: {
          enabled: saveMode !== 'native',
          hooked: !!(saveMode !== 'native' && saveHooked && eng && !eng.disposed),
          mode: saveMode,
          requested: saveStats.requested,
          deferredCalls: saveStats.deferredCalls,
          earlyCallbacks: saveStats.earlyCallbacks,
          ackErrors: saveStats.ackErrors,
          explicitPassthrough: saveStats.explicitPassthrough,
          battleRequests: saveStats.battleRequests,
          outsideRequests: saveStats.outsideRequests,
          suppressedBattle: saveStats.suppressedBattle,
          scheduledOutside: saveStats.scheduledOutside,
          scheduledBattle: saveStats.scheduledBattle,
          coalesced: saveStats.coalesced,
          realStarted: saveStats.realStarted,
          realCompleted: saveStats.realCompleted,
          realFailed: saveStats.realFailed,
          syncErrors: saveStats.syncErrors,
          retriesScheduled: saveStats.retriesScheduled,
          pending: inFlight ? 1 : 0,
          inFlight: inFlight ? 1 : 0,
          queued: dirty ? 1 : 0,
          dirty: dirty,
          errorHold: !!(eng && !eng.disposed && eng.errorHold),
          timerArmed: !!(eng && !eng.disposed && eng.timer != null),
          maxPending: saveStats.maxInFlight,
          backgroundMs: Math.round(saveStats.backgroundMs),
          lastDurationMs: Math.round(saveStats.lastDurationMs),
          maxDurationMs: Math.round(saveStats.maxDurationMs),
          avgDurationMs: finished ? Math.round(saveStats.backgroundMs / finished) : 0,
          battleRealStarted: saveStats.battleRealStarted,
          outsideRealStarted: saveStats.outsideRealStarted,
          battleExitsFlushed: saveStats.battleExitsFlushed,
          lastBattleSavedRound: eng && !eng.disposed ? eng.lastBattleSavedRound : null,
          battleRound: getBattleRound(),
          playerControlReady: playerControlReady(),
          debounceMs: saveTiming.debounceMs,
          maxDebounceMs: saveTiming.maxDebounceMs,
          minIntervalMs: saveTiming.minIntervalMs,
          retryDelayMs: saveTiming.retryDelayMs,
          lastDecision: lastDecision,
          lastReason: lastReason,
          lastError: lastError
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

  function cloneTiming() {
    return {
      debounceMs: saveTiming.debounceMs,
      maxDebounceMs: saveTiming.maxDebounceMs,
      minIntervalMs: saveTiming.minIntervalMs,
      retryDelayMs: saveTiming.retryDelayMs
    };
  }

  root.__WitchFlowInternals = internals;
  var ok = install();
  internals.wrapper = speedWrapper;
  api.installed = ok;
  api.reason = ok ? 'installed' : 'CommandTrigger.prototype.waitFrame was not found';
  root.WitchFlow = api;
})(typeof window !== 'undefined' ? window : this);
