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
