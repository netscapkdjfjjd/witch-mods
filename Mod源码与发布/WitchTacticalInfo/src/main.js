(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WitchTacticalInfoMain = factory();
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  var VERSION = '0.1.0';
  function createRuntime(options) {
    options = options || {};
    var root = options.root;
    if (!root) throw new Error('WitchTacticalInfo main: root window is required');
    var modules = options.modules || {};
    if (!modules.Rules || !modules.Art || !modules.Style || !modules.Guide) throw new Error('WitchTacticalInfo main: bundled modules are missing');
    var existing = root.__WitchTacticalInfoBootedV1;
    if (existing) return existing;
    var nodeRequire = options.nodeRequire || null;
    if (!nodeRequire && typeof require === 'function') nodeRequire = require;
    var fs = options.fs || null, path = options.path || null;
    if (!fs && nodeRequire) { try { fs = nodeRequire('fs'); } catch (_) { fs = null; } }
    if (!path && nodeRequire) { try { path = nodeRequire('path'); } catch (_) { path = null; } }
    var gameRoot = options.gameRoot;
    if (!gameRoot && typeof process !== 'undefined' && process && typeof process.cwd === 'function') { try { gameRoot = process.cwd(); } catch (_) { gameRoot = null; } }
    var fonts = { bold: null, body: null };
    // Read-only use of the installed game's own fonts for matching typography.
    // Failures are silent and leave the system-font CSS fallback intact.
    try { fonts = modules.Art.loadFonts({ fs: fs, path: path, gameRoot: gameRoot }); } catch (_) { fonts = { bold: null, body: null }; }
    var guide = modules.Guide.createGuide({ root: root, fonts: fonts, rules: modules.Rules, style: modules.Style, pollMs: options.pollMs, timers: options.timers });
    guide.start();
    var disposed = false;
    function getState() {
      var snapshot = guide.getState();
      snapshot.fonts = { bold: !!fonts.bold, body: !!fonts.body };
      snapshot.gameplayChanges = false;
      return snapshot;
    }
    function tick() { return guide.tick(); }
    function toggle() { guide.toggle(); return getState(); }
    function close() { guide.close(); return getState(); }
    function dispose() {
      if (disposed) return getState();
      disposed = true;
      guide.dispose();
      try { if (root.WitchTacticalInfo === publicApi) delete root.WitchTacticalInfo; } catch (_) {}
      try { if (root.__WitchTacticalInfoBootedV1 === runtime) delete root.__WitchTacticalInfoBootedV1; } catch (_) {}
      return getState();
    }
    var publicApi = Object.freeze({ version: VERSION, getState: getState, tick: tick, toggle: toggle, close: close, dispose: dispose });
    var runtime = publicApi;
    root.WitchTacticalInfo = publicApi;
    root.__WitchTacticalInfoBootedV1 = runtime;
    return runtime;
  }
  return Object.freeze({ version: VERSION, createRuntime: createRuntime });
}));
