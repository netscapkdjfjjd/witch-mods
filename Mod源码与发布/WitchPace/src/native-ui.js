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
