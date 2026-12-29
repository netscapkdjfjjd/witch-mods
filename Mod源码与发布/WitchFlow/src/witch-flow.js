/* WitchFlow 0.3.0-exp.5 — battle animation pacing + serial async save engine.
 * Independent, client-only mod for the NW.js / GameCreator build of 魔女黏糊笔记.
 *
 * Presentation scaling: only battle-frame waits of CALL_COMMON_EVENT and
 * FRAGMENT_EVENT triggers are shortened. COMMAND_MAIN_TYPE_UI triggers are
 * NEVER scaled: they run UI scripts whose scripted waits are interleaved with
 * frame-count UI attribute tweens (e.g. the active-skill card hide/show
 * animation in common event 20/31). Shortening only the waits desynchronises
 * the script from the tweens and can leave the active card stuck at
 * alpha ~= 0 after use ("card disappears instead of showing cooldown").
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
 *    still save asynchronously: debounce (default 1200 ms), max wait (4000 ms),
 *    minimum spacing between real save starts (5000 ms) and one trailing save.
 *    Multiple requests within about 5 s therefore collapse into one real write.
 *    A detected scene change re-arms a still-pending outside-battle save so a
 *    click-save followed by a scene switch collapses into one real write.
 *    exp.5: after a scene change the re-armed real save also waits
 *    sceneSettleMs (default 2500 ms) so the write starts after the room-entry
 *    transition settles instead of during it (chest-room click hitch).
 *  - ObjectUtils.jsonSerialize calls that ask for format:true (4-space
 *    indentation for save data) are forced to compact JSON, reducing save size
 *    and serialization/write time. Original options object is not mutated.
 *  - Life saves normally write life.gcdatabak, clone it to life.gcdata and delete
 *    the bak. On PC the same-directory clone+delete is replaced by one atomic
 *    fs.renameSync(bak, gcdata), with fallback to the original cloneFile.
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
  var VERSION = '0.3.0-exp.5';
  var MIN_SCALED_FRAMES = 5;
  // Battle waitFrame scaling is ON by default (speed = 4). Players can turn it
  // off or pick another tier from the in-game WitchFlow menu; the choice is
  // persisted.
  var DEFAULT_SPEED = 4;
  var SPEED_TIERS = [1, 2, 3, 4, 6, 8];
  var DEFAULT_SAVE_MODE = 'async';
  // Longer outside-battle coalescing window: requests within 5 s collapse into one real write.
  // Still overridable via window.WitchFlowConfig (saveDebounceMs / saveDebounceMaxMs / saveMinIntervalMs).
  var SAVE_DEBOUNCE_MS = 1200;
  var SAVE_DEBOUNCE_MAX_MS = 4000;
  var SAVE_MIN_INTERVAL_MS = 5000;
  var SAVE_RETRY_DELAY_MS = 1000;
  // After a scene switch, wait at least this long before starting the real save
  // so the write does not land in the middle of the room-entry transition.
  var SAVE_SCENE_SETTLE_MS = 2500;
  var WATCH_INTERVAL_MS = 250;
  var HOOK_RETRY_MS = 250;
  var SAVE_MODES = { async: true, room: true, deal: true, native: true };

  var config = (root && root.WitchFlowConfig) || {};
  var savedSpeed = readSavedSpeed();
  var speed = clampSpeed(config.speed == null ? (savedSpeed == null ? DEFAULT_SPEED : savedSpeed) : config.speed);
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
  var exitHooksInstalled = false, exitHandler = null, visibilityHandler = null;
  var jsonSerializeOriginal = null;
  var jsonSerializeWrapper = null;
  var jsonSerializeRetryTimer = null;
  var jsonSerializeRetryCount = 0;
  var serializeStats = { calls: 0, formatDisabled: 0 };
  var cloneFileOriginal = null, cloneFileWrapper = null;
  var deleteFileOriginal = null, deleteFileWrapper = null;
  var fastSaveRenamed = {};
  var savePathRetryTimer = null;
  var savePathRetryCount = 0;
  var savePathStats = { installed: false, cloneCalls: 0, renames: 0, deleteAcks: 0, fallbacks: 0 };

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
    battleExitsFlushed: 0,
    sceneChanges: 0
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
    var sceneSettle = Math.round(clampNumber(cfg.saveSceneSettleMs, 0, 15000, SAVE_SCENE_SETTLE_MS));
    return { debounceMs: debounce, maxDebounceMs: maxDebounce, minIntervalMs: minInterval, retryDelayMs: retryDelay, sceneSettleMs: sceneSettle };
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

  // Current scene identity for coalescing a click-save with the scene-entry
  // save. Returns null when there is no active scene (title / loading).
  function currentSceneKey() {
    try {
      if (typeof Game === 'undefined' || !Game || !Game.currentScene) return null;
      var s = Game.currentScene;
      if (s.id != null) return String(s.id);
      if (s.index != null) return String(s.index);
      return null;
    } catch (_) { return null; }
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
  function armDebounced(eng, reason, inBattle, minDelay) {
    var t = now();
    if (eng.pendingSince == null) eng.pendingSince = t;
    var wait = saveTiming.debounceMs;
    var minWait = eng.lastRealStartAt + saveTiming.minIntervalMs - t;
    if (minWait > wait) wait = minWait;
    // exp.5: scene-change re-arm can require an additional settle window so the
    // real write lands after the room-entry transition / animation has finished.
    if (minDelay && minDelay > wait) wait = minDelay;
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

  function startRealSave(eng, reason, force) {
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
    if (!force && inBattle) {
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
    if (!force && inBattle && (saveMode === 'async' || saveMode === 'deal')) {
      eng.lastBattleSavedRound = round;
      saveStats.battleRealStarted++;
    } else {
      saveStats.outsideRealStarted++;
    }
    saveStats.realStarted++;
    if (reason === 'pagehide-flush') saveStats.exitFlushes = (saveStats.exitFlushes || 0) + 1;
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
        var sk = currentSceneKey();
        if (eng.lastSceneKey == null) {
          eng.lastSceneKey = sk;
        } else if (sk != null && sk !== eng.lastSceneKey) {
          // A still-pending outside-battle save (e.g. a map-room click) belongs
          // to the old scene. Re-arm it from the new scene's settle window so
          // the scene-entry save request can coalesce into one real write.
          eng.lastSceneKey = sk;
          saveStats.sceneChanges++;
          if (!eng.inFlight && eng.timer != null && saveMode !== 'native') {
            eng.pendingSince = now();
            armDebounced(eng, 'scene-change', false, saveTiming.sceneSettleMs);
          }
        }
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
      lastSceneKey: null,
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

  // Best-effort exit safety: when the window is going away (pagehide/beforeunload)
  // or the page becomes hidden, flush a pending/queued save immediately instead
  // of waiting for the debounce timer. On beforeunload while a native save is
  // still in flight we ask NW.js/Chromium to keep the page (returnValue) so the
  // user can wait for the write to finish.
  function exitFlushHandler(ev) {
    try {
      if (saveMode === 'native') return undefined;
      var eng = engine;
      if (!eng || eng.disposed || engine !== eng) return undefined;
      if (!eng.inFlight && (eng.dirty || eng.timer != null || eng.requestSeq > eng.startedSeq)) {
        clearTimer(eng);
        eng.pendingSince = null;
        startRealSave(eng, 'pagehide-flush', true);
      }
      if (eng.inFlight) {
        lastDecision = 'exit-flush-wait';
        if (ev) { try { ev.returnValue = '正在写入存档…'; } catch (_) {} }
        return '正在写入存档…';
      }
    } catch (_) {}
    return undefined;
  }
  function visibilityFlushHandler() {
    try {
      if (saveMode === 'native') return;
      if (root.document && root.document.hidden) api.flushSave('visibility-hidden');
    } catch (_) {}
  }
  function installExitHooks() {
    if (exitHooksInstalled || !root || typeof root.addEventListener !== 'function') return;
    exitHandler = exitFlushHandler;
    visibilityHandler = visibilityFlushHandler;
    try {
      root.addEventListener('pagehide', exitHandler, true);
      root.addEventListener('beforeunload', exitHandler, true);
      if (root.document && typeof root.document.addEventListener === 'function') {
        root.document.addEventListener('visibilitychange', visibilityHandler, false);
      }
      exitHooksInstalled = true;
    } catch (_) { exitHooksInstalled = false; }
  }
  function removeExitHooks() {
    if (!exitHooksInstalled) return;
    try {
      root.removeEventListener('pagehide', exitHandler, true);
      root.removeEventListener('beforeunload', exitHandler, true);
      if (root.document && typeof root.document.removeEventListener === 'function') {
        root.document.removeEventListener('visibilitychange', visibilityHandler, false);
      }
    } catch (_) {}
    exitHooksInstalled = false; exitHandler = null; visibilityHandler = null;
  }

  // Make every save serialization compact: the game calls jsonSerialize with
  // format:true (4-space indentation) for the main save and the life/settings
  // save. Indentation is pure bloat on disk and adds CPU time to every save.
  function ensureJsonSerializePatch() {
    try {
      var OU = root.ObjectUtils;
      if (!OU || typeof OU.jsonSerialize !== 'function') {
        if (jsonSerializeRetryTimer == null && typeof root.setTimeout === 'function' && jsonSerializeRetryCount < 80) {
          jsonSerializeRetryTimer = root.setTimeout(function () {
            jsonSerializeRetryTimer = null;
            jsonSerializeRetryCount++;
            ensureJsonSerializePatch();
          }, 250);
        }
        return false;
      }
      if (OU.jsonSerialize === jsonSerializeWrapper && jsonSerializeWrapper != null) return true;
      if (OU.jsonSerialize.__witchFlowCompact === true) return true;
      var orig = OU.jsonSerialize;
      var wrapped = function (options) {
        try {
          serializeStats.calls++;
          if (options && typeof options === 'object' && options.format) {
            var args = Array.prototype.slice.call(arguments);
            var copy = {};
            for (var k in options) {
              if (Object.prototype.hasOwnProperty.call(options, k)) copy[k] = options[k];
            }
            copy.format = false;
            args[0] = copy;
            serializeStats.formatDisabled++;
            return orig.apply(this, args);
          }
        } catch (_) {}
        return orig.apply(this, arguments);
      };
      wrapped.__witchFlowCompact = true;
      wrapped.__witchFlowOriginal = orig;
      try { OU.jsonSerialize = wrapped; } catch (_) { return false; }
      if (OU.jsonSerialize !== wrapped) return false;
      jsonSerializeOriginal = orig;
      jsonSerializeWrapper = wrapped;
      jsonSerializeRetryCount = 0;
      return true;
    } catch (_) { return false; }
  }

  function uninstallJsonSerializePatch() {
    if (jsonSerializeRetryTimer != null) { clearTimeoutSafe(jsonSerializeRetryTimer); jsonSerializeRetryTimer = null; }
    jsonSerializeRetryCount = 0;
    try {
      var OU = root.ObjectUtils;
      if (OU && jsonSerializeWrapper && OU.jsonSerialize === jsonSerializeWrapper && jsonSerializeOriginal) {
        OU.jsonSerialize = jsonSerializeOriginal;
      }
    } catch (_) {}
    jsonSerializeWrapper = null;
    jsonSerializeOriginal = null;
  }

  // The native life-save path writes life.gcdatabak, clones it over life.gcdata then
  // deletes the .bak (two full file passes plus a delete). On PC both files live in
  // the same folder: replacing clone+delete with one fs.renameSync is atomic and
  // avoids copying the whole save again.
  function callSaveDone(onFin, args) {
    try {
      if (onFin && typeof onFin.runWith === 'function') onFin.runWith(args);
      else if (typeof onFin === 'function') onFin.apply(null, args);
    } catch (_) {}
  }
  function isLifeBackupClone(fromLocalURL, toLocalURL) {
    try {
      var sp = root.SinglePlayerGame;
      if (sp && fromLocalURL === sp.GC_LIFE_DATA_PATH_BAK && toLocalURL === sp.GC_LIFE_DATA_PATH) return true;
      return /life\.gcdatabak$/i.test(String(fromLocalURL)) && /life\.gcdata$/i.test(String(toLocalURL));
    } catch (_) { return false; }
  }
  function ensureSavePathPatch() {
    if (savePathStats.installed && cloneFileWrapper && root.FileUtils && root.FileUtils.cloneFile === cloneFileWrapper) return true;
    var FU = root.FileUtils;
    if (!FU || typeof FU.cloneFile !== 'function' || typeof FU.deleteFile !== 'function') return false;
    if (FU.cloneFile.__witchFlowFastSave) return true;
    var fs = null;
    try { fs = (typeof require === 'function') ? require('fs') : (root.require ? root.require('fs') : null); } catch (_) { fs = null; }
    var base = FU.nativePath != null ? String(FU.nativePath) : '';
    if (!fs || !base) {
      if (savePathRetryTimer == null && typeof root.setTimeout === 'function' && savePathRetryCount < 80) {
        savePathRetryTimer = root.setTimeout(function () {
          savePathRetryTimer = null;
          savePathRetryCount++;
          ensureSavePathPatch();
        }, 250);
      }
      return false;
    }
    var origClone = FU.cloneFile;
    var origDelete = FU.deleteFile;
    var cloneWrapped = function (fromLocalURL, toLocalURL, onFin, onProgress) {
      try {
        savePathStats.cloneCalls++;
        if (isLifeBackupClone(fromLocalURL, toLocalURL)) {
          var fromFull = base + '/' + fromLocalURL;
          var toFull = base + '/' + toLocalURL;
          try {
            if (fs.existsSync(fromFull)) {
              fs.renameSync(fromFull, toFull);
              fastSaveRenamed[fromLocalURL] = true;
              savePathStats.renames++;
              callSaveDone(onFin, [true, fromLocalURL, toLocalURL]);
              return;
            }
          } catch (_) { savePathStats.fallbacks++; }
        }
      } catch (_) {}
      return origClone.apply(this, arguments);
    };
    cloneWrapped.__witchFlowFastSave = true;
    cloneWrapped.__witchFlowOriginal = origClone;
    var deleteWrapped = function (localURL, onFin, isFullPath) {
      try {
        if (!isFullPath && fastSaveRenamed[localURL]) {
          delete fastSaveRenamed[localURL];
          savePathStats.deleteAcks++;
          callSaveDone(onFin, [true, localURL]);
          return;
        }
      } catch (_) {}
      return origDelete.apply(this, arguments);
    };
    deleteWrapped.__witchFlowFastSave = true;
    deleteWrapped.__witchFlowOriginal = origDelete;
    try { FU.cloneFile = cloneWrapped; FU.deleteFile = deleteWrapped; } catch (_) { return false; }
    if (FU.cloneFile !== cloneWrapped || FU.deleteFile !== deleteWrapped) return false;
    cloneFileOriginal = origClone; deleteFileOriginal = origDelete;
    cloneFileWrapper = cloneWrapped; deleteFileWrapper = deleteWrapped;
    savePathStats.installed = true;
    savePathRetryCount = 0;
    return true;
  }
  function uninstallSavePathPatch() {
    if (savePathRetryTimer != null) { clearTimeoutSafe(savePathRetryTimer); savePathRetryTimer = null; }
    savePathRetryCount = 0;
    try {
      var FU = root.FileUtils;
      if (FU && cloneFileWrapper && FU.cloneFile === cloneFileWrapper) FU.cloneFile = cloneFileOriginal;
      if (FU && deleteFileWrapper && FU.deleteFile === deleteFileWrapper) FU.deleteFile = deleteFileOriginal;
    } catch (_) {}
    cloneFileWrapper = null; deleteFileWrapper = null; cloneFileOriginal = null; deleteFileOriginal = null;
    fastSaveRenamed = {};
    savePathStats.installed = false;
  }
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
            (mainType === CT.COMMAND_MAIN_TYPE_CALL_COMMON_EVENT ||
             mainType === CT.COMMAND_MAIN_TYPE_FRAGMENT_EVENT)) {
          // Only fixed frame-count waits are shortened. Millisecond waits, save callbacks,
          // animation callbacks and animation speed itself are left untouched.
          // COMMAND_MAIN_TYPE_UI is deliberately excluded: UI scripts interleave
          // waitFrame with frame-driven attribute tweens (active-skill card
          // hide/show). Scaling only the waits desynchronises them and can leave
          // the active card stuck at alpha ~= 0 after use.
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
    if (installed) installExitHooks();
    if (installed) ensureJsonSerializePatch();
    if (installed) ensureSavePathPatch();
    return installed;
  }

  function uninstall() {
    clearHookInstallTimer();
    uninstallSaveHook();
    removeExitHooks();
    uninstallJsonSerializePatch();
    uninstallSavePathPatch();
    var ok = true;
    try {
      if (triggerProto && triggerProto.waitFrame === speedWrapper) triggerProto.waitFrame = originalWaitFrame;
      else if (triggerProto && installed) ok = false;
    } catch (_) {
      ok = false;
    }
    installed = false;
    unmountFlowUi();
    if (root.__WitchFlowInternals === internals) {
      try { delete root.__WitchFlowInternals; } catch (_) { root.__WitchFlowInternals = undefined; }
    }
    return ok;
  }

  // ----------------------------------------------- in-game settings menu row

  function readSavedSpeed() {
    try {
      if (!root.localStorage) return null;
      var raw = root.localStorage.getItem('witchflow.speed');
      if (raw == null || raw === '') return null;
      var n = Number(raw);
      return isFinite(n) ? clampSpeed(n) : null;
    } catch (_) { return null; }
  }

  function writeSavedSpeed(value) {
    try { if (root.localStorage) root.localStorage.setItem('witchflow.speed', String(value)); } catch (_) {}
  }

  // Rendered as DOM on top of the game's own 设置 (system settings) UI, on the
  // same row as the native "战斗加速" switch. Only visible while UI 6 is open.
  var FLOW_CSS = [
    '.wf-settings{position:fixed;left:0;top:0;z-index:2147483600;display:none;align-items:center;gap:5px;padding:4px 6px;border-radius:10px;background:rgba(20,8,20,.82);border:1.5px solid rgba(255,95,162,.7);box-shadow:0 4px 14px rgba(0,0,0,.45);font-family:"Microsoft YaHei","PingFang SC",sans-serif;user-select:none;transform-origin:0 0;pointer-events:auto}',
    '.wf-settings.wf-open{display:flex}',
    '.wf-settings *{box-sizing:border-box}',
    '.wf-settings .wf-tier{min-width:38px;height:28px;padding:0 8px;border:1px solid rgba(255,255,255,.25);border-radius:8px;background:rgba(255,255,255,.08);color:#fff0dc;font-family:inherit;font-size:13px;font-weight:700;line-height:24px;cursor:pointer;outline:none}',
    '.wf-settings .wf-tier:hover{background:rgba(255,95,162,.3)}',
    '.wf-settings .wf-tier.wf-on{border-color:#ffbe00;background:#ffbe00;color:#1b0d16}'
  ].join('');

  var flowUi = null;
  var SETTINGS_UI_ID = '6';

  function gameSettingsUi() {
    try { return root.GameUI && root.GameUI.uiDatas ? root.GameUI.uiDatas[SETTINGS_UI_ID] : null; } catch (_) { return null; }
  }

  function settingsUiOpen() {
    var u = gameSettingsUi();
    if (!u) return false;
    if (u.visible === false || u.isOpen === false || u._displayedInStage === false) return false;
    return true;
  }

  // Global (stage) position of the game's own "战斗加速" label in settings UI.
  function settingsRowAnchor() {
    try {
      var u = gameSettingsUi();
      if (!u) return null;
      var hit = null;
      function walk(n, depth) {
        if (!n || hit || depth > 6) return;
        var tx = null;
        try { tx = n.text; } catch (_) {}
        if (tx === '战斗加速') { hit = n; return; }
        var ch = n._childs || [];
        for (var i = 0; i < ch.length; i++) walk(ch[i], depth + 1);
      }
      walk(u, 0);
      if (hit && typeof hit.localToGlobal === 'function' && root.Laya && root.Laya.Point) {
        var p = hit.localToGlobal(new root.Laya.Point(0, 0));
        if (p && isFinite(p.x) && isFinite(p.y)) return { x: p.x, y: p.y };
      }
    } catch (_) {}
    return null;
  }

  function positionFlowUi() {
    if (!flowUi) return;
    try {
      var doc = flowUi.doc;
      var canvas = doc.getElementById('gcCanvas');
      if (!canvas) return;
      var rect = canvas.getBoundingClientRect();
      var stage = root.Laya && root.Laya.stage;
      var sw = (stage && stage.width) || 1920;
      var sh = (stage && stage.height) || 1080;
      var sx = rect.width / sw;
      var sy = rect.height / sh;
      var anchor = settingsRowAnchor() || { x: 111, y: 501 };
      // Right of the native switch (label x=111, switch x=264): start at ~326.
      flowUi.host.style.left = Math.round(rect.left + (anchor.x + 215) * sx) + 'px';
      flowUi.host.style.top = Math.round(rect.top + (anchor.y + 4) * sy) + 'px';
      flowUi.host.style.transform = 'scale(' + (sx || 1) + ')';
    } catch (_) {}
  }

  function renderFlowUi() {
    if (!flowUi) return;
    var on = enabled && speed > 1;
    for (var i = 0; i < flowUi.tiers.length; i++) {
      var t = flowUi.tiers[i];
      var active = (t.value === 1) ? !on : (on && t.value === speed);
      t.el.className = 'wf-tier' + (active ? ' wf-on' : '');
    }
  }

  function syncFlowUi() {
    if (!flowUi) return;
    var open = settingsUiOpen();
    flowUi.open = open;
    flowUi.host.className = 'wf-settings' + (open ? ' wf-open' : '');
    if (open) positionFlowUi();
  }

  function applyFlowSpeed(value) {
    speed = clampSpeed(value);
    enabled = true;
    writeSavedSpeed(speed);
    renderFlowUi();
    return speed;
  }

  function unmountFlowUi() {
    if (!flowUi) return;
    var ui = flowUi;
    flowUi = null;
    try { if (ui.timer != null) root.clearInterval(ui.timer); } catch (_) {}
    try { if (ui.host && ui.host.parentNode) ui.host.parentNode.removeChild(ui.host); } catch (_) {}
    try { if (ui.styleEl && ui.styleEl.parentNode) ui.styleEl.parentNode.removeChild(ui.styleEl); } catch (_) {}
  }

  function mountFlowUi() {
    if (flowUi) return;
    try {
      var doc = root.document;
      if (!doc || !doc.body || typeof doc.createElement !== 'function') return;
      var styleEl = doc.createElement('style');
      styleEl.setAttribute('data-witchflow', 'styles');
      styleEl.textContent = FLOW_CSS;
      (doc.head || doc.body).appendChild(styleEl);
      var host = doc.createElement('div');
      host.className = 'wf-settings';
      host.id = 'witchflow-settings';
      host.title = 'WitchFlow 战斗加速（仅作用于战斗内公共事件 / 片段事件的固定帧等待）';
      var tiers = [];
      for (var i = 0; i < SPEED_TIERS.length; i++) {
        (function (v) {
          var b = doc.createElement('button');
          b.type = 'button';
          b.className = 'wf-tier';
          b.textContent = v === 1 ? '关' : (v + '×');
          b.title = v === 1 ? '关闭 WitchFlow 战斗加速（原速）' : ('WitchFlow 战斗加速 ' + v + '×（仅公共事件 / 片段事件）');
          b.addEventListener('click', function (ev) {
            if (ev) { if (ev.stopPropagation) ev.stopPropagation(); if (ev.preventDefault) ev.preventDefault(); }
            applyFlowSpeed(v);
          });
          host.appendChild(b);
          tiers.push({ value: v, el: b });
        })(SPEED_TIERS[i]);
      }
      var stopEvents = ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'wheel', 'touchstart', 'touchend', 'contextmenu'];
      for (var s = 0; s < stopEvents.length; s++) {
        host.addEventListener(stopEvents[s], function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); });
      }
      doc.body.appendChild(host);
      flowUi = { doc: doc, host: host, styleEl: styleEl, tiers: tiers, open: false, timer: null };
      flowUi.timer = root.setInterval(syncFlowUi, 200);
      renderFlowUi();
      syncFlowUi();
    } catch (_) { flowUi = null; }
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
      writeSavedSpeed(speed);
      renderFlowUi();
      return speed;
    },
    getSpeed: function () { return speed; },
    enable: function () {
      enabled = true;
      renderFlowUi();
      return true;
    },
    disable: function () {
      enabled = false;
      renderFlowUi();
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
          (partial.saveRetryDelayMs != null ? partial.saveRetryDelayMs : saveTiming.retryDelayMs),
        saveSceneSettleMs: partial.sceneSettleMs != null ? partial.sceneSettleMs :
          (partial.saveSceneSettleMs != null ? partial.saveSceneSettleMs : saveTiming.sceneSettleMs)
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
        jsonSerialize: {
          compact: !!(jsonSerializeWrapper && root.ObjectUtils && root.ObjectUtils.jsonSerialize === jsonSerializeWrapper),
          calls: serializeStats.calls,
          formatDisabled: serializeStats.formatDisabled
        },
        savePath: {
          installed: !!savePathStats.installed,
          cloneCalls: savePathStats.cloneCalls,
          renames: savePathStats.renames,
          deleteAcks: savePathStats.deleteAcks,
          fallbacks: savePathStats.fallbacks
        },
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
          sceneChanges: saveStats.sceneChanges,
          exitFlushes: saveStats.exitFlushes || 0,
          lastBattleSavedRound: eng && !eng.disposed ? eng.lastBattleSavedRound : null,
          battleRound: getBattleRound(),
          playerControlReady: playerControlReady(),
          debounceMs: saveTiming.debounceMs,
          maxDebounceMs: saveTiming.maxDebounceMs,
          minIntervalMs: saveTiming.minIntervalMs,
          retryDelayMs: saveTiming.retryDelayMs,
          sceneSettleMs: saveTiming.sceneSettleMs,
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
      retryDelayMs: saveTiming.retryDelayMs,
      sceneSettleMs: saveTiming.sceneSettleMs
    };
  }

  root.__WitchFlowInternals = internals;
  var ok = install();
  internals.wrapper = speedWrapper;
  api.installed = ok;
  api.reason = ok ? 'installed' : 'CommandTrigger.prototype.waitFrame was not found';
  root.WitchFlow = api;
  mountFlowUi();
})(typeof window !== 'undefined' ? window : this);
