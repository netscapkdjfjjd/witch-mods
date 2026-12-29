/*!
 * WitchEffects v0.1.0 — independent, reversible floating-number animation budget
 * Target runtime: the game's global GameBattleAction.showDamage (GameCreator runtime).
 * Suppressed popups preserve three direct Math.random draws; see README caveats.
 * No dependencies, no timers, no storage, no engine-wide overrides.
 */
(function (root, factory) {
  var lib = factory(root);
  if (typeof module === 'object' && module && module.exports) {
    module.exports = lib;
    return;
  }
  if (root && (typeof root === 'object' || typeof root === 'function')) {
    try {
      if (!root.WitchEffects) {
        root.WitchEffects = lib.createRuntime({ root: root }).install();
      }
    } catch (error) {
      // Never turn an optional visual mod into a loader error.
      try {
        if (!root.WitchEffects) {
          root.WitchEffects = { __witchEffects: true, version: lib.version, status: 'boot-error', bootError: String(error && error.message || error) };
        }
      } catch (ignored) {}
    }
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  var VERSION = '0.1.0';
  var PRESETS = {
    native:  { label: '原生', enabled: false, windowMs: 0,    maxPerTarget: 0, maxGlobal: 0,  keepCrit: true },
    gentle:  { label: '轻度', enabled: true,  windowMs: 600,  maxPerTarget: 4, maxGlobal: 12, keepCrit: true },
    balanced:{ label: '均衡', enabled: true,  windowMs: 800,  maxPerTarget: 2, maxGlobal: 6,  keepCrit: true },
    strict:  { label: '严格', enabled: true,  windowMs: 1200, maxPerTarget: 1, maxGlobal: 3,  keepCrit: true }
  };
  var DEFAULT_MODE = 'gentle';

  function copyConfig(source) {
    return {
      label: source.label, enabled: source.enabled, windowMs: source.windowMs,
      maxPerTarget: source.maxPerTarget, maxGlobal: source.maxGlobal, keepCrit: source.keepCrit
    };
  }
  function emptyStats() {
    return {
      calls: 0, allowed: 0, allowedCrit: 0, suppressed: 0,
      suppressedByTarget: 0, suppressedByGlobal: 0,
      bypassMode: 0, bypassIneligible: 0
    };
  }

  /*
   * Pure, testable controller. It only decides whether a numeric popup should
   * be created. It never sees or changes battle state, dice, cards or damage.
   */
  function createCore(options) {
    options = options || {};
    var clock = typeof options.now === 'function' ? options.now : function () {
      if (root && root.Date && typeof root.Date.now === 'function') return root.Date.now();
      return Date.now();
    };
    var mode = Object.prototype.hasOwnProperty.call(PRESETS, options.mode) ? options.mode : DEFAULT_MODE;
    var cfg = PRESETS[mode];
    var stats = emptyStats();
    var globalTimes = [];
    var weakTargets = typeof WeakMap === 'function' ? new WeakMap() : null;
    var fallbackTargets = new Map();

    function prune(list, now) {
      var keep = 0;
      for (var i = 0; i < list.length; i++) {
        if (now - list[i] < cfg.windowMs) list[keep++] = list[i];
      }
      list.length = keep;
    }
    function targetBucket(target, create) {
      if (target !== null && (typeof target === 'object' || typeof target === 'function')) {
        if (weakTargets) {
          var weakBucket = weakTargets.get(target);
          if (!weakBucket && create) { weakBucket = []; weakTargets.set(target, weakBucket); }
          return weakBucket || null;
        }
      }
      // Without WeakMap, Map still keys objects by identity; no game object is touched.
      var key = weakTargets ? (typeof target + ':' + String(target)) : target;
      var bucket = fallbackTargets.get(key);
      if (!bucket && create) { bucket = []; fallbackTargets.set(key, bucket); }
      return bucket || null;
    }
    function clearWindows() {
      globalTimes.length = 0;
      fallbackTargets.clear();
      if (weakTargets) weakTargets = new WeakMap();
    }
    function resetStats() {
      stats = emptyStats();
      clearWindows();
    }
    // Only the known numeric-popup range is eligible: damageType 0..4 maps to
    // native UI 1042..1046. -1 (UI 1041) and -2 (no UI) always go to native.
    function isNumericPopupType(value) {
      return typeof value === 'number' && isFinite(value) && Math.floor(value) === value && value >= 0 && value <= 4;
    }
    function classify(target, damageType, isCrit) {
      stats.calls++;
      if (!cfg.enabled) {
        stats.bypassMode++;
        return { suppress: false, reason: 'mode-native' };
      }
      if (!isNumericPopupType(damageType)) {
        stats.bypassIneligible++;
        return { suppress: false, reason: 'not-numeric-popup' };
      }
      var now = clock();
      prune(globalTimes, now);
      var bucket = targetBucket(target, false);
      if (bucket) prune(bucket, now);

      // Critical readouts are never suppressed and do not consume budget.
      if (cfg.keepCrit && isCrit) {
        stats.allowedCrit++;
        return { suppress: false, reason: 'critical-exempt' };
      }
      if (bucket && bucket.length >= cfg.maxPerTarget) {
        stats.suppressed++;
        stats.suppressedByTarget++;
        return { suppress: true, reason: 'target-burst' };
      }
      if (globalTimes.length >= cfg.maxGlobal) {
        stats.suppressed++;
        stats.suppressedByGlobal++;
        return { suppress: true, reason: 'global-burst' };
      }
      globalTimes.push(now);
      bucket = bucket || targetBucket(target, true);
      bucket.push(now);
      stats.allowed++;
      return { suppress: false, reason: 'within-budget' };
    }
    function setMode(name) {
      if (!Object.prototype.hasOwnProperty.call(PRESETS, name)) return false;
      mode = name;
      cfg = PRESETS[mode];
      clearWindows();
      return true;
    }
    function getState() {
      return {
        mode: mode,
        enabled: !!cfg.enabled,
        config: copyConfig(cfg),
        stats: {
          calls: stats.calls, allowed: stats.allowed, allowedCrit: stats.allowedCrit,
          suppressed: stats.suppressed, suppressedByTarget: stats.suppressedByTarget,
          suppressedByGlobal: stats.suppressedByGlobal, bypassMode: stats.bypassMode,
          bypassIneligible: stats.bypassIneligible
        },
        recentGlobal: globalTimes.length
      };
    }
    return {
      classify: classify, setMode: setMode, getState: getState, resetStats: resetStats,
      isEnabled: function () { return !!cfg.enabled; },
      isEligibleType: isNumericPopupType
    };
  }

  /*
   * Installs one wrapper around GameBattleAction.showDamage. It preserves the
   * receiver, argument list, native return path, synchronous onFin callback,
   * and the three direct Math.random draws of the skipped native path.
   */
  function createRuntime(options) {
    options = options || {};
    var host = options.root || root;
    var clock = typeof options.now === 'function' ? options.now : undefined;
    if (!clock) clock = function () { return host.Date.now(); };
    var core = createCore({ mode: options.mode, now: clock });
    var action = null;
    var original = null;
    var wrapper = null;
    var active = false;
    var retired = false;
    var status = 'not-installed';
    var runtimeErrors = 0;

    function currentAction() {
      try { return host.GameBattleAction || null; } catch (error) { return null; }
    }
    function isOnHook() {
      var a = currentAction();
      if (!a || !wrapper) return false;
      try { return a.showDamage === wrapper; } catch (error) { return false; }
    }
    function wrapperFunction() {
      // Even in the native preset we pass through classify() so that its
      // counters remain meaningful; classify() never touches the clock then.
      if (!active || retired) return original.apply(this, arguments);
      var verdict;
      try {
        // (targetBattler, damageType, damage, isCrit, onFin)
        verdict = core.classify(arguments[0], arguments[1], arguments[3]);
      } catch (error) {
        runtimeErrors++;
        return original.apply(this, arguments); // fail open: native always decides
      }
      if (!verdict.suppress) return original.apply(this, arguments);

      // Preserve the three direct Math.random() draws made by native:
      //   1-2. randomPos(): Y then X (only when uiID != 0)
      //   3.   GCAnimation 'id' setter: this._loadIDRD = Math.random()
      // All eligible numeric popups have uiID 1042..1046, so all three happen.
      try {
        var math = host.Math || Math;
        math.random();
        math.random();
        math.random();
        var onFin = arguments[4];
        if (onFin) onFin.run();
      } catch (error) {
        runtimeErrors++;
        throw error;
      }
      return undefined;
    }
    function install() {
      if (wrapper) return api;
      if (retired) { status = 'disposed'; return api; }
      var a = currentAction();
      if (!a || typeof a.showDamage !== 'function') { status = 'unsupported'; return api; }
      action = a;
      original = a.showDamage;
      wrapper = wrapperFunction;
      try { a.showDamage = wrapper; } catch (error) { status = 'hook-failed'; original = null; wrapper = null; return api; }
      if (a.showDamage !== wrapper) { status = 'hook-failed'; original = null; wrapper = null; return api; }
      active = true;
      status = 'installed';
      return api;
    }
    function setMode(name) { return core.setMode(name); }
    function resetStats() { core.resetStats(); }
    function dispose() {
      if (retired) return true;
      retired = true;
      active = false;
      var a = action || currentAction();
      if (!wrapper) { status = 'disposed'; return true; }
      if (a && isOnHook()) {
        try { a.showDamage = original; } catch (error) { runtimeErrors++; }
        status = (a.showDamage === original) ? 'disposed-restored' : 'disposed-inert';
      } else {
        // Another mod wrapped us later: leave its chain intact. Our wrapper is
        // now a pass-through and no longer classifies or consumes anything.
        status = 'disposed-inert-behind-wrapper';
      }
      return true;
    }
    function getState() {
      var state = core.getState();
      return {
        __witchEffects: true, version: VERSION, status: status,
        installed: !!wrapper, active: active && !retired && core.isEnabled(),
        retired: retired, wrapperOnHook: isOnHook(), mode: state.mode,
        enabled: state.enabled, config: state.config, stats: state.stats,
        recentGlobal: state.recentGlobal, runtimeErrors: runtimeErrors,
        directRngDrawsCompensated: state.stats.suppressed * 3
      };
    }
    var api = {
      __witchEffects: true, version: VERSION, install: install, setMode: setMode,
      getState: getState, resetStats: resetStats, dispose: dispose, uninstall: dispose,
      getPresets: function () {
        return { native: copyConfig(PRESETS.native), gentle: copyConfig(PRESETS.gentle), balanced: copyConfig(PRESETS.balanced), strict: copyConfig(PRESETS.strict) };
      }
    };
    return api;
  }

  return { version: VERSION, createCore: createCore, createRuntime: createRuntime };
}));
