/*! WitchTemplate v0.1.0 — minimal, working client-mod template for 魔女黏糊笔记 (1.14, NW.js / GameCreator).
 * Copy this folder to  <game>/mod/WitchTemplate/  (or use tools/install.cjs) and restart the game.
 * Replace the demo hook with your own feature; keep the parts marked "boilerplate".
 *
 * 约定（非常重要）：
 *  1. 整个 Mod 包在一个 IIFE 里；顶层只放 var/function 声明，不要依赖与其他 Mod 共享的顶层变量名。
 *     WitchLoaderGuard v3.1 下所有 Mod 仍在同一个函数作用域里 eval，同名顶层变量会互相覆盖。
 *  2. 需要读取 loader 的兼容别名时：fs / modList / codeLS（每次 eval 前会被恢复为正确值）。
 *     其他名字（script、i、j、codeName ...）不要假设存在。
 *  3. 包装任何游戏函数/钩子：保存原函数、设置 __wtWrapped 标记防止重复包装、提供 uninstall 还原。
 *  4. 配置改完要重启游戏；reloadConfig() 只重读 JSON，不会重跑已经打过补丁的数据。
 */
(function (root) {
  'use strict';
  var MOD_ID = 'WitchTemplate';
  var VERSION = '0.1.0';
  if (root.__WitchTemplateLoaded) return;          // idempotent: never install twice
  root.__WitchTemplateLoaded = true;

  var fs = null, path = null;
  try { fs = (typeof require === 'function') ? require('fs') : null; } catch (e) { fs = null; }
  try { path = (typeof require === 'function') ? require('path') : null; } catch (e) { path = null; }

  // ------------------------- config -------------------------
  var DEFAULTS = {
    enabled: true,
    debug: false,
    example: {
      logSaveRequests: true
    }
  };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isPlainObject(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function mergeConfig(base, over) {
    var out = clone(base);
    if (!isPlainObject(over)) return out;
    Object.keys(over).forEach(function (k) {
      if (isPlainObject(out[k]) && isPlainObject(over[k])) out[k] = mergeConfig(out[k], over[k]);
      else if (over[k] !== undefined) out[k] = over[k];
    });
    return out;
  }
  function num(v, fallback) { var n = Number(v); return isFinite(n) ? n : fallback; }
  function gameDirs() {
    var dirs = [];
    try { if (path && typeof process !== 'undefined' && process.execPath) dirs.push(path.dirname(process.execPath)); } catch (e) {}
    try { if (path && typeof process !== 'undefined' && process.cwd) dirs.push(process.cwd()); } catch (e) {}
    if (!dirs.length) dirs.push('.');
    return dirs;
  }
  function configPath() {
    for (var i = 0; i < gameDirs().length; i++) {
      var p = path ? path.join(gameDirs()[i], 'mod', MOD_ID, 'config.json') : 'mod/' + MOD_ID + '/config.json';
      try { if (fs && fs.existsSync(p)) return p; } catch (e) {}
    }
    var dir = gameDirs()[0];
    return path ? path.join(dir, 'mod', MOD_ID, 'config.json') : ('mod/' + MOD_ID + '/config.json');
  }
  var CONFIG_FILE = configPath();
  var settings = clone(DEFAULTS);
  try {
    if (fs && fs.existsSync(CONFIG_FILE)) {
      var raw = fs.readFileSync(CONFIG_FILE, 'utf8');
      if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
      settings = mergeConfig(DEFAULTS, JSON.parse(raw));
    } else if (fs) {
      try { fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true }); } catch (e) {}
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(DEFAULTS, null, 2) + String.fromCharCode(10), 'utf8');
    }
  } catch (e) { console.warn('[WitchTemplate] config load failed; using defaults', e); }

  function log() {
    if (settings.debug && typeof console !== 'undefined' && console.log) console.log.apply(console, ['[WitchTemplate]'].concat([].slice.call(arguments)));
  }

  // ------------------------- diagnostics -------------------------
  var stats = { hookCalls: 0, errors: 0, lastError: '' };
  function err(e) { stats.errors++; stats.lastError = String(e && e.stack || e); }
  var originals = {};
  var installed = false;

  // ------------------------- example hook -------------------------
  // Demo feature: count every normal save request (reads nothing, changes nothing).
  // Replace with your own logic; keep the wrap/restore pattern.
  function install() {
    if (installed) return true;
    var host = root.SinglePlayerGame;
    if (!host || typeof host.saveGlobalData !== 'function') return false;   // game not ready yet — retry later
    var orig = host.saveGlobalData;
    if (orig.__wtWrapped) { installed = true; return true; }                 // already wrapped by a reload
    var wrapped = function (onFin, globalData) {
      try {
        stats.hookCalls++;
        log('saveGlobalData requested', arguments.length, globalData == null ? '(null)' : '(explicit data)');
        // ... your feature goes here ...
      } catch (e) { err(e); }
      return orig.apply(this, arguments);                                   // always preserve native behaviour
    };
    wrapped.__wtWrapped = true;
    wrapped.__wtOrig = orig;
    host.saveGlobalData = wrapped;
    originals.saveGlobalData = { host: host, orig: orig, wrapped: wrapped };
    installed = true;
    log('installed');
    return true;
  }
  function uninstall() {
    if (!installed) return false;
    try {
      var o = originals.saveGlobalData;
      if (o && o.host.saveGlobalData === o.wrapped) o.host.saveGlobalData = o.orig;
    } catch (e) { err(e); }
    originals = {};
    installed = false;
    return true;
  }

  // Retry installation until the game globals exist (max ~30s).
  var tries = 0;
  var retry = setInterval(function () {
    try {
      if (install() || tries++ > 60) clearInterval(retry);
    } catch (e) { err(e); }
  }, 500);
  try { install(); } catch (e) { err(e); }

  function info() {
    return {
      version: VERSION,
      installed: installed,
      enabled: !!settings.enabled,
      configFile: CONFIG_FILE,
      hooks: { saveGlobalData: !!(root.SinglePlayerGame && root.SinglePlayerGame.saveGlobalData && root.SinglePlayerGame.saveGlobalData.__wtWrapped) },
      counters: clone(stats),
      settings: clone(settings)
    };
  }

  root.WitchTemplate = {
    version: VERSION,
    info: info,
    install: install,
    uninstall: uninstall,
    getConfig: function () { return clone(settings); },
    reloadConfig: function () {
      try {
        var raw = fs.readFileSync(CONFIG_FILE, 'utf8');
        if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
        settings = mergeConfig(DEFAULTS, JSON.parse(raw));
        log('config reloaded');
      } catch (e) { err(e); }
      return clone(settings);
    },
    _internal: { num: num, mergeConfig: mergeConfig, stats: stats }
  };
})(typeof window !== 'undefined' ? window : this);