(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root, require('./core.js'), require('./ui.js'), require('./native-art.js'));
  else {
    var api = factory(root, root.WitchQoLCore, root.WitchQoLUi, root.WitchQoPNativeArt);
    if (api && typeof api.autoStart === 'function') api.autoStart();
  }
}(typeof window !== 'undefined' ? window : this, function (defaultRoot, Core, createUI, NativeArt) {
  'use strict';
  var fs = require('fs');
  var path = require('path');
  var VERSION = '0.3.0';
  // Real battle measurements did not support accelerated pacing. Keep native
  // speed only; the old setting name remains readable for config migration.
  var SPEEDS = [1];
  var KEEPS = [5, 10, 20];
  var LAUNCHER_MODES = ['full', 'compact', 'hidden'];
  var AUTO_STABLE_MS = 0; // v0.2: automatic snapshots are event-driven; no stability polling.
  var LOG_LIMIT = 256 * 1024;

  function defaultLauncher() { return { x: null, y: null, mode: 'compact' }; }
  function sanitizeLauncher(raw) {
    var out = defaultLauncher();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    if (typeof raw.x === 'number' && isFinite(raw.x) && Math.abs(raw.x) <= 100000) out.x = Math.round(raw.x);
    if (typeof raw.y === 'number' && isFinite(raw.y) && Math.abs(raw.y) <= 100000) out.y = Math.round(raw.y);
    if (typeof raw.mode === 'string' && LAUNCHER_MODES.indexOf(raw.mode) !== -1) out.mode = raw.mode;
    return out;
  }
  function defaultSettings() { return { version: 3, speed: 1, autoBackup: true, autoKeep: 10, launcher: defaultLauncher() }; }
  function sanitizeSettings(raw) {
    var out = defaultSettings();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    // Settings are user-editable JSON. Accept only real numbers/booleans, not
    // values that merely coerce to a valid option (true, "2", [2], ...).
    if (typeof raw.speed === 'number' && SPEEDS.indexOf(raw.speed) !== -1) out.speed = raw.speed;
    if (typeof raw.autoBackup === 'boolean') out.autoBackup = raw.autoBackup;
    if (typeof raw.autoKeep === 'number' && isFinite(raw.autoKeep)) {
      var keep = Math.floor(raw.autoKeep);
      if (keep >= 1 && keep <= 100) out.autoKeep = keep;
    }
    out.launcher = sanitizeLauncher(raw.launcher);
    return out;
  }
  function ensureDir(dir) {
    if (fs.existsSync(dir)) return;
    var parent = path.dirname(dir);
    if (parent !== dir) ensureDir(parent);
    try { fs.mkdirSync(dir); } catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  function formatBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }
  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function createRuntime(config) {
    config = config || {};
    var env = config.root || defaultRoot;
    var doc = env.document || null;
    var NativeDate = env.Date || Date;
    var realNow = config.realNow || (NativeDate.now ? NativeDate.now.bind(NativeDate) : function () { return new NativeDate().getTime(); });
    var nativeSetInterval = env.setInterval ? env.setInterval.bind(env) : null;
    var nativeClearInterval = env.clearInterval ? env.clearInterval.bind(env) : null;
    var nativeSetTimeout = env.setTimeout ? env.setTimeout.bind(env) : null;
    var nativeClearTimeout = env.clearTimeout ? env.clearTimeout.bind(env) : null;
    var reloadTimer = null, reloadExpected = null;
    var gameRoot = path.resolve(config.gameRoot || process.cwd());
    var opts = Core.options({ gameRoot: gameRoot, now: function () { return realNow(); } });
    var settingsFile = path.join(opts.stateDir, 'settings.json');
    var logFile = path.join(opts.stateDir, 'runtime.log');
    var state = { settings: defaultSettings(), settingsWarning: null, backups: [], pending: null, monitorStatus: { status: 'idle' }, message: null, confirmId: null, open: false, busy: false, version: VERSION };
    var bootInfo = { status: 'not-run' };
    var autoContinue = { pending: false, deadline: 0 };
    var autoTimer = null;
    // After a restore this boot, the game's own "继续" flow re-saves the loaded
    // state (native saveGlobalData from its event script). Those automatic
    // pages are just a re-save of the snapshot we restored from; skip them for
    // a short quiet window so a single restore does not add duplicate pages.
    var restoreQuietUntil = 0;
    // v0.2.2: never wrap game time. Native Date/timers and the game's frame
    // pacing remain authoritative; snapshots are the only optional extra work.
    var ui = null, ticker = null, readyTimer = null, started = false, disposed = false, readyTries = 0;
    var nativeBridge = null;
    var artProvider = NativeArt && typeof NativeArt.createNativeArt === 'function' ? NativeArt.createNativeArt({ gameRoot: gameRoot }) : null;
    var settingsLoadWarning = null, runtimeWarning = '';
    var api;

    function isoReal(ms) { return new NativeDate(ms == null ? realNow() : ms).toISOString(); }
    function log(level, message, detail) {
      try {
        ensureDir(opts.stateDir);
        try { if (fs.statSync(logFile).size > LOG_LIMIT) { var old = logFile + '.1'; try { if (fs.existsSync(old)) fs.unlinkSync(old); } catch (_) {} fs.renameSync(logFile, old); } } catch (_) {}
        var line = '[' + isoReal() + '] [' + level + '] ' + message + (detail !== undefined ? ' ' + JSON.stringify(detail) : '') + '\n';
        fs.appendFileSync(logFile, line, 'utf8');
      } catch (_) { /* Diagnostics must never stop the mod or the game. */ }
    }
    function errorText(e) { return e && e.message ? e.message : String(e); }
    function setMessage(type, text) { state.message = { type: type, text: text }; }

    function loadSettings() {
      state.settings = defaultSettings(); state.settingsWarning = null; settingsLoadWarning = null;
      if (!fs.existsSync(settingsFile)) return;
      try {
        var raw = JSON.parse(fs.readFileSync(settingsFile, 'utf8').replace(/^\uFEFF/, ''));
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('格式不正确');
        state.settings = sanitizeSettings(raw);
        var launcherMismatch = false;
        if (raw.launcher !== undefined) {
          var rawLauncher = raw.launcher;
          if (!rawLauncher || typeof rawLauncher !== 'object' || Array.isArray(rawLauncher)) launcherMismatch = true;
          else {
            var rawX = rawLauncher.x, rawY = rawLauncher.y, rawMode = rawLauncher.mode;
            if (rawX !== undefined && rawX !== null && !(typeof rawX === 'number' && isFinite(rawX) && Math.abs(rawX) <= 100000)) launcherMismatch = true;
            if (rawY !== undefined && rawY !== null && !(typeof rawY === 'number' && isFinite(rawY) && Math.abs(rawY) <= 100000)) launcherMismatch = true;
            if (rawMode !== undefined && !(typeof rawMode === 'string' && LAUNCHER_MODES.indexOf(rawMode) !== -1)) launcherMismatch = true;
          }
        }
        if (JSON.stringify(raw.speed) !== JSON.stringify(state.settings.speed) || raw.autoBackup !== state.settings.autoBackup || JSON.stringify(raw.autoKeep) !== JSON.stringify(state.settings.autoKeep) || launcherMismatch) {
          state.settingsWarning = settingsLoadWarning = '设置文件中有无效选项，已忽略并为该项使用默认值。';
          log('WARN', '忽略无效的设置项', { settings: state.settings });
        }
      } catch (e) {
        state.settings = defaultSettings();
        state.settingsWarning = settingsLoadWarning = '设置文件读取失败，本次使用默认设置（原文件未改动）。';
        log('WARN', '设置文件读取失败', { error: errorText(e) });
      }
    }
    function saveSettings() {
      ensureDir(opts.stateDir);
      var tmp = settingsFile + '.tmp-' + (process.pid || 0) + '-' + Math.random().toString(16).slice(2);
      try { fs.writeFileSync(tmp, JSON.stringify(state.settings, null, 2) + '\n', 'utf8'); fs.renameSync(tmp, settingsFile); settingsLoadWarning = null; state.settingsWarning = runtimeWarning || null; }
      catch (e) { try { fs.unlinkSync(tmp); } catch (_) {} throw e; }
    }
    function refreshBackups(fullVerify) {
      try {
        state.backups = Core.listBackups(fullVerify ? { gameRoot: opts.gameRoot, now: opts.now, randomBytes: opts.randomBytes, fullVerify: true } : opts);
      }
      catch (e) { state.backups = []; setMessage('error', '读取快照列表失败：' + errorText(e)); log('ERROR', '读取快照列表失败', { error: errorText(e) }); }
      return state.backups;
    }
    // Hot-path update right after createSnapshot('auto'): the new snapshot is
    // already fully verified by createSnapshot and pruned ids are returned by
    // pruneAuto, so the full historical list does not need to be re-inspected
    // again here. Manual refresh (fullVerify) still rebuilds from disk.
    function applySnapshotToState(result) {
      var removed = result.pruned || [];
      var next = [];
      for (var i = 0; i < state.backups.length; i++) {
        var b = state.backups[i];
        if (!b || b.id === result.id) continue;
        if (removed.indexOf(b.id) !== -1) continue;
        next.push(b);
      }
      next.push({ valid: true, id: result.id, dir: path.join(opts.backupsDir, result.id), manifest: result.manifest, createdAt: result.manifest.createdAt });
      next.sort(function (a, b) {
        var at = a.valid ? Date.parse(a.createdAt) : 0, bt = b.valid ? Date.parse(b.createdAt) : 0;
        return bt !== at ? bt - at : (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
      });
      state.backups = next;
    }
    function refreshPending() {
      try { state.pending = Core.readPending(opts); } catch (_) { state.pending = null; }
    }
    function render() { if (ui) ui.render(); }
    // v0.1 queued restores used the old polling semantics. Keep the request as
    // an inert record for inspection; never execute an old queue automatically.
    function deferLegacyPending() {
      var file = path.join(opts.stateDir, 'pending-restore.json');
      try {
        if (!fs.existsSync(file)) return null;
        var raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
        if (!raw || raw.version !== 1) return null;
        var target = path.join(opts.stateDir, 'legacy-v0.1-pending.json');
        var n = 2; while (fs.existsSync(target)) target = path.join(opts.stateDir, 'legacy-v0.1-pending-' + (n++) + '.json');
        fs.renameSync(file, target);
        log('WARN', '已停用旧版排队恢复并原样保留请求文件，不会自动回档', { backupId: raw.backupId, file: path.basename(target) });
        return target;
      } catch (e) { log('WARN', '检查旧版恢复请求失败，交由常规校验处理', { error: errorText(e) }); return null; }
    }
    function getNativeTexture(id) { try { return artProvider ? artProvider.texture(id) : null; } catch (_) { return null; } }
    function getNativeFont(id) { try { return artProvider ? artProvider.font(id) : null; } catch (_) { return null; } }
    var nativeArtApi = { texture: getNativeTexture, font: getNativeFont };
    // Keep only well-formed raster data URLs. The byte signature check prevents
    // an arbitrary data URL or truncated payload from entering the preview store.
    function normalizePreview(value) {
      try {
        if (typeof value !== 'string') return null;
        var s = value.replace(/\s/g, '');
        if (s.length < 64 || s.length > 700000) return null;
        var m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(s);
        if (!m) return null;
        var bytes = Buffer.from(m[2], 'base64');
        if (!bytes.length || bytes.toString('base64') !== m[2]) return null;
        var png = m[1] === 'png' && bytes.length >= 8 && bytes.slice(0, 8).toString('hex') === '89504e470d0a1a0a';
        var jpeg = m[1] === 'jpeg' && bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
        var webp = m[1] === 'webp' && bytes.length >= 12 && bytes.slice(0, 4).toString('ascii') === 'RIFF' && bytes.slice(8, 12).toString('ascii') === 'WEBP';
        return png || jpeg || webp ? 'data:image/' + m[1] + ';base64,' + bytes.toString('base64') : null;
      } catch (_) { return null; }
    }
    function getSnapshotPreview(id) {
      try {
        var snap = Core.inspectSnapshot(id, opts);
        var details = snap && snap.manifest && snap.manifest.details;
        if (!snap || !snap.valid || !details || details.preview !== true) return null;
        var file = path.join(snap.dir, 'native-preview.txt');
        if (!fs.existsSync(file)) return null;
        if (details.previewSha256 !== undefined) {
          if (typeof details.previewSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(details.previewSha256)) return null;
          if (Core.hashFile(file) !== details.previewSha256) return null;
        }
        return normalizePreview(fs.readFileSync(file, 'utf8'));
      } catch (_) { return null; }
    }
    // v0.2 saves only after the game's OWN save API reports success. The
    // original bytes are copied as-is; this layer never parses or encrypts saves.
    function previewFromNative(indexInfo) {
      try { return normalizePreview(indexInfo && indexInfo.screenshotImg); } catch (_) { return null; }
    }
    // Real screenshot of the game's stage for snapshot thumbnails. The game's
    // WebGL canvas is blank outside the render pass, so use Laya's own
    // drawToCanvas path (same approach as AssetManager.textureToBase64), then
    // downscale to a small JPEG thumbnail.
    function capturePreview() {
      try {
        var d = env && env.document;
        var stage = env && env.Laya && env.Laya.stage;
        if (!d || !stage || typeof stage.drawToCanvas !== 'function') return null;
        var w0 = stage.width, h0 = stage.height;
        if (!(w0 > 0 && h0 > 0)) return null;
        var hc = stage.drawToCanvas(w0, h0, 0, 0);
        var src = hc && (typeof hc.getCanvas === 'function' ? hc.getCanvas() : hc.source);
        if (!src || !(src.width > 0)) return null;
        var tw = 320, th = Math.max(1, Math.round(tw * src.height / src.width));
        var off = d.createElement('canvas');
        off.width = tw; off.height = th;
        var ctx = off.getContext && off.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(src, 0, 0, tw, th);
        try {
          var px = ctx.getImageData(0, 0, tw, th).data;
          var maxB = 0;
          for (var i = 0; i < px.length; i += 36) {
            var b = (px[i] + px[i + 1] + px[i + 2]) / 3;
            if (b > maxB) maxB = b;
          }
          if (maxB < 6) return null;
        } catch (_) {}
        return normalizePreview(off.toDataURL('image/jpeg', 0.6));
      } catch (_) { return null; }
    }
    function captureNative(origin, details, indexInfo) {
      if (disposed || !state.settings.autoBackup) return null;
      if (restoreQuietUntil && realNow() < restoreQuietUntil) {
        state.monitorStatus = { status: 'quiet', origin: origin };
        log('INFO', '恢复后安静窗口：跳过自动记页', { origin: origin, remainingMs: restoreQuietUntil - realNow() });
        return null;
      }
      details = details || {};
      var nativeLabel = origin === 'native-slot' ? '原生槽位保存' : '原生进度保存';
      state.monitorStatus = { status: 'saving', origin: origin };
      var gamePreview = origin === 'native-slot' ? previewFromNative(indexInfo) : null;
      var shot = capturePreview();
      var preview = shot || gamePreview;
      var rawPreview = origin === 'native-slot' && indexInfo && indexInfo.screenshotImg !== undefined && indexInfo.screenshotImg !== null && indexInfo.screenshotImg !== '';
      var previewIssue = (!shot && rawPreview && !gamePreview) ? '游戏提供的卡片截图不是有效的 PNG、JPEG 或 WebP 原始数据' : null;
      try {
        // Core writes the preview inside the staging directory and publishes
        // preview:true only after the bytes are safely on disk.
        var result = Core.createSnapshot('auto', nativeLabel, opts, { autoKeep: state.settings.autoKeep, dedupe: true, preview: preview, previewError: previewIssue, meta: { origin: origin, details: details } });
        if (result.duplicate) {
          state.monitorStatus = { status: 'unchanged', id: result.id, origin: origin };
          log('INFO', '原生保存内容与上一份自动快照相同，不重复留档', { id: result.id, origin: origin });
          return result;
        }
        if (state.backups.length === 0) refreshBackups();
        else applySnapshotToState(result);
        state.monitorStatus = { status: 'created', id: result.id, origin: origin };
        if (result.previewError) {
          log('WARN', '原生存档卡缩略图保存失败，快照本体已保留', { id: result.id, error: result.previewError });
          setMessage('warning', '游戏原生槽位保存成功，快照已留下，但缩略图封存失败：' + result.previewError + '。快照仍可正常恢复。');
        } else {
          setMessage('success', (origin === 'native-slot' ? '游戏原生槽位保存成功，已留下快照。' : '游戏原生进度保存成功，已留下快照。'));
        }
        log('INFO', '已在原生保存后留下快照', { id: result.id, origin: origin, details: result.manifest.details, pruned: result.pruned || [] });
        if (config.onChange) config.onChange(state);
        render();
        return result;
      } catch (e) {
        if (e && e.code === 'E_BUSY') {
          state.monitorStatus = { status: 'busy', origin: origin, code: e.code, message: e.message };
          log('WARN', '原生保存刚结束但文件仍被占用，本次不额外留档', { origin: origin, message: e.message });
        } else {
          state.monitorStatus = { status: 'error', origin: origin, code: e && e.code || 'E_NATIVE', message: errorText(e) };
          setMessage('error', '原生保存成功，但另存快照失败：' + errorText(e) + '。游戏存档不受影响。');
          log('ERROR', '原生保存后的快照失败', { origin: origin, code: e && e.code, message: errorText(e) });
        }
        render();
        return null;
      }
    }
    function wrapCallback(callback, after) {
      return { runWith: function (args) {
        try { after(args || []); } catch (e) { log('ERROR', '原生保存回调后的快照处理异常', { error: errorText(e) }); }
        if (callback && typeof callback.runWith === 'function') return callback.runWith(args);
        if (typeof callback === 'function') return callback.apply(this, arguments);
        return undefined;
      } };
    }
    function installNativeHooks() {
      if (disposed) return false;
      var game = env && env.SinglePlayerGame;
      if (!game || typeof game.saveGame !== 'function' || typeof game.saveGlobalData !== 'function') {
        if (state.monitorStatus.status !== 'waiting-native') { state.monitorStatus = { status: 'waiting-native' }; render(); }
        return false;
      }
      if (nativeBridge && nativeBridge.target === game) return true;
      var originalSaveGame = game.saveGame, originalSaveGlobal = game.saveGlobalData;
      var wrappedSaveGame = function (index, onFin, indexInfo, customData, globalData) {
        var callback = wrapCallback(onFin, function (args) {
          if (args[0] === true) captureNative('native-slot', { api: 'saveGame', slot: String(index) }, indexInfo);
          else log('WARN', '游戏报告槽位保存未成功，不留档', { origin: 'native-slot', slot: String(index) });
        });
        return originalSaveGame.call(this, index, callback, indexInfo, customData, globalData);
      };
      var wrappedSaveGlobal = function (onFin, globalData) {
        var callback = wrapCallback(onFin, function (args) {
          if (args[0] === true) captureNative('native-progress', { api: 'saveGlobalData' }, null);
          else log('WARN', '游戏报告全局进度保存未成功，不留档', { origin: 'native-progress' });
        });
        return originalSaveGlobal.call(this, callback, globalData);
      };
      nativeBridge = { target: game, originalSaveGame: originalSaveGame, originalSaveGlobal: originalSaveGlobal, wrappedSaveGame: wrappedSaveGame, wrappedSaveGlobal: wrappedSaveGlobal };
      game.saveGame = wrappedSaveGame; game.saveGlobalData = wrappedSaveGlobal;
      state.monitorStatus = { status: 'ready' };
      log('INFO', '已连接游戏原生保存回调；不再巡检存档文件', { version: VERSION });
      if (ticker != null && nativeClearInterval) { nativeClearInterval(ticker); ticker = null; }
      render();
      return true;
    }
    function removeNativeHooks() {
      if (!nativeBridge) return;
      var b = nativeBridge, game = b.target; nativeBridge = null;
      try { if (game.saveGame === b.wrappedSaveGame) game.saveGame = b.originalSaveGame; } catch (_) {}
      try { if (game.saveGlobalData === b.wrappedSaveGlobal) game.saveGlobalData = b.originalSaveGlobal; } catch (_) {}
    }
    function onTick() {
      if (disposed) return;
      if (!nativeBridge) {
        try { installNativeHooks(); } catch (e) { state.monitorStatus = { status: 'error', code: 'E_HOOK', message: errorText(e) }; log('ERROR', '连接原生保存失败', { error: errorText(e) }); render(); }
      }
      tryAutoContinue();
    }
    // After a queued restore was applied during this boot, press the title
    // screen's own "继续" button once the title UI is up, so a single click on
    // "立即读档" lands directly in the restored save instead of the title.
    function findContinueButton() {
      try {
        var gui = env && env.GameUI;
        var ui1 = gui && gui.uiDatas && gui.uiDatas['1'];
        if (!ui1) return null;
        try { if (ui1.visible === false) return null; } catch (_) {}
        var hit = null;
        function norm(t) { return String(t == null ? '' : t).replace(/[\s·•.\-]/g, ''); }
        function subtreeText(n, depth) {
          if (!n || depth > 3) return '';
          var tx = '';
          try { tx = typeof n.text === 'string' ? n.text : ''; } catch (_) {}
          if (norm(tx).indexOf('继续') >= 0) return '继续';
          var ch = n._childs || [];
          for (var i = 0; i < ch.length; i++) {
            if (subtreeText(ch[i], depth + 1) === '继续') return '继续';
          }
          return '';
        }
        function walk(n, depth) {
          if (!n || hit || depth > 9) return;
          var nm = '';
          try { nm = n.name || ''; } catch (_) {}
          var tx = null;
          try { tx = n.text; } catch (_) {}
          var label = '';
          if (typeof tx === 'string') label = norm(tx);
          if (label.indexOf('继续') >= 0 || nm.indexOf('继续') >= 0) {
            // Climb to the clickable ancestor (the button that owns the command).
            var p = n, guard = 0;
            while (p && guard < 6) {
              try { if (p.hasCommand && p.hasCommand[0]) { hit = p; return; } } catch (_) {}
              p = p.parent; guard++;
            }
          }
          try {
            if (n.hasCommand && n.hasCommand[0] && subtreeText(n, 0) === '继续') { hit = n; return; }
          } catch (_) {}
          var ch = n._childs || [];
          for (var i = 0; i < ch.length; i++) walk(ch[i], depth + 1);
        }
        walk(ui1, 0);
        if (!hit) return null;
        return hit;
      } catch (_) { return null; }
    }
    function armAutoContinue() {
      autoContinue = { pending: true, deadline: realNow() + 120000 };
      stopAutoContinueTimer();
      if (nativeSetInterval) {
        autoTimer = nativeSetInterval(function () {
          if (disposed) { stopAutoContinueTimer(); return; }
          if (tryAutoContinue() || !autoContinue.pending) stopAutoContinueTimer();
        }, 500);
      }
    }
    function stopAutoContinueTimer() {
      if (autoTimer != null && nativeClearInterval) nativeClearInterval(autoTimer);
      autoTimer = null;
    }
    function tryAutoContinue() {
      if (!autoContinue.pending || disposed) return false;
      if (realNow() > autoContinue.deadline) {
        autoContinue.pending = false;
        stopAutoContinueTimer();
        log('WARN', '恢复后自动继续超时；请手动在标题界面点「继续」');
        return false;
      }
      var btn = findContinueButton();
      if (!btn) return false;
      autoContinue.pending = false;
      stopAutoContinueTimer();
      restoreQuietUntil = Math.max(restoreQuietUntil, realNow() + 8000);
      try {
        var cmd = env && env.GameCommand;
        if (cmd && typeof cmd.startUICommand === 'function') cmd.startUICommand(btn, 0, null);
        else if (typeof btn.event === 'function') btn.event('click');
        else return false;
        log('INFO', '恢复完成后自动进入（标题「继续」）', { backupId: bootInfo && bootInfo.backupId });
        return true;
      } catch (e) {
        log('WARN', '恢复后自动继续失败，请手动点「继续」', { error: errorText(e) });
        return false;
      }
    }

    function setSpeed(value) {
      if (disposed) return false;
      value = Number(value);
      if (SPEEDS.indexOf(value) === -1) return false;
      state.settings.speed = value;
      try { saveSettings(); setMessage('success', '保持游戏原生节奏；本版不提供加速档位。'); log('INFO', '确认原生节奏', { speed: value }); }
      catch (e) { setMessage('error', '保存设置失败：' + errorText(e)); log('ERROR', '保存设置失败', { error: errorText(e) }); }
      if (config.onChange) config.onChange(state);
      render(); return true;
    }
    function setAutoBackup(enabled) {
      if (disposed) return;
      enabled = !!enabled;
      if (state.settings.autoBackup === enabled) return;
      state.settings.autoBackup = enabled;
      state.monitorStatus = { status: nativeBridge ? 'ready' : 'waiting-native' };
      try { saveSettings(); setMessage('success', enabled ? '自动快照已开启；游戏完成原生保存后才会另存一份，不按秒巡检。' : '自动快照已关闭；已有快照会继续保留。'); log('INFO', enabled ? '开启原生保存后自动快照' : '关闭自动快照'); }
      catch (e) { setMessage('error', '设置已在本次运行生效，但保存失败：' + errorText(e)); log('ERROR', '保存设置失败', { error: errorText(e) }); }
      if (config.onChange) config.onChange(state);
      render();
    }
    function setAutoKeep(keep) {
      if (disposed) return false;
      keep = Number(keep);
      if (!isFinite(keep)) return false;
      keep = Math.floor(keep);
      if (keep < 1 || keep > 100) { setMessage('error', '自定义保留数量需为 1–100 的整数。'); render(); return false; }
      state.settings.autoKeep = keep;
      var removed = [];
      try { removed = Core.pruneAuto(opts, keep); } catch (e) { log('WARN', '立即轮转旧自动快照失败', { error: errorText(e) }); }
      refreshBackups();
      try { saveSettings(); setMessage('success', '自动快照每类最多保留 ' + keep + ' 份' + (removed.length ? '，已清理 ' + removed.length + ' 份较旧快照。' : '。') + '原生槽位页与原生进度页分开轮换；手动与恢复前快照不受影响。'); log('INFO', '调整自动快照保留数', { keep: keep, removed: removed }); }
      catch (e) { setMessage('error', '保留数量已在本次运行生效，但保存失败：' + errorText(e)); log('ERROR', '保存设置失败', { error: errorText(e) }); }
      if (config.onChange) config.onChange(state);
      render(); return true;
    }
    function normalizeLabel(value) {
      if (typeof value !== 'string') return '';
      var s = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
      if (s.length > 40) s = s.slice(0, 40);
      return s;
    }
    function backupNow(label) {
      if (disposed || state.busy) return null;
      state.busy = true;
      try {
        var cleanLabel = normalizeLabel(label);
        var internal = { label: cleanLabel, preview: capturePreview() };
        if (cleanLabel) internal.meta = { origin: 'manual', details: { label: cleanLabel } };
        var result = Core.createSnapshot('manual', cleanLabel ? '手动留存：' + cleanLabel : '手动留存当前原生文件', opts, internal);
        refreshBackups();
        var extra = result.manifest.files.length ? '（' + result.manifest.files.length + ' 个存档文件）' : '';
        setMessage('success', cleanLabel ? ('已留存「' + cleanLabel + '」为手动快照' + extra + '；不会触发游戏写入。') : ('已留存当前原生文件为手动快照' + extra + '；不会触发游戏写入。'));
        log('INFO', '已创建手动快照', { id: result.id, label: cleanLabel });
        if (config.onChange) config.onChange(state);
        return result;
      } catch (e) { setMessage('error', '备份失败：' + errorText(e)); log('ERROR', '手动备份失败', { code: e.code, message: errorText(e) }); return null; }
      finally { state.busy = false; render(); }
    }
    function deleteBackup(id) {
      if (disposed || state.busy) return false;
      try {
        Core.deleteSnapshot(id, opts);
        refreshPending();
        refreshBackups();
        setMessage('success', '已删除这份快照；游戏当前存档不受影响。');
        log('INFO', '已删除快照', { id: id });
        if (config.onChange) config.onChange(state);
        render();
        return true;
      } catch (e) {
        setMessage('error', '删除快照失败：' + errorText(e));
        log('ERROR', '删除快照失败', { id: id, code: e && e.code, message: errorText(e) });
        render();
        return false;
      }
    }
    function setLauncherPosition(x, y) {
      if (disposed || typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y) || Math.abs(x) > 100000 || Math.abs(y) > 100000) return false;
      x = Math.round(x); y = Math.round(y);
      var pos = state.settings.launcher;
      if (pos.x === x && pos.y === y) return true;
      pos.x = x; pos.y = y;
      try { saveSettings(); log('INFO', '调整悬浮入口位置', { x: x, y: y }); }
      catch (e) { setMessage('error', '入口位置已在本次运行生效，但设置保存失败：' + errorText(e)); log('ERROR', '保存入口位置失败', { error: errorText(e) }); }
      if (config.onChange) config.onChange(state);
      render(); return true;
    }
    function setLauncherMode(mode) {
      if (disposed || LAUNCHER_MODES.indexOf(mode) === -1) return false;
      if (state.settings.launcher.mode === mode) return true;
      state.settings.launcher.mode = mode;
      var copy = mode === 'full' ? '已展开悬浮入口；按住拖动可换位置。' : mode === 'compact' ? '已收纳为小齿轮；按住拖动可换位置。' : '悬浮入口已隐藏；按 F8 仍可随时打开时光手札。';
      try { saveSettings(); setMessage('success', copy); log('INFO', '调整悬浮入口', { mode: mode }); }
      catch (e) { setMessage('error', '入口样式已在本次运行生效，但设置保存失败：' + errorText(e)); log('ERROR', '保存入口样式失败', { error: errorText(e) }); }
      if (config.onChange) config.onChange(state);
      render(); return true;
    }
    function cancelQueuedReload() {
      if (reloadTimer != null && nativeClearTimeout) nativeClearTimeout(reloadTimer);
      reloadTimer = null; reloadExpected = null;
    }
    function requestRestore(id) {
      if (disposed) return;
      if (state.pending) { setMessage('info', '已有排队中的恢复请求，请先取消它再选择其他快照。'); render(); return; }
      var found = state.backups.some(function (b) { return b.valid && b.id === id; });
      if (!found) { setMessage('error', '该快照不可用，无法排队恢复。'); render(); return; }
      state.confirmId = id; render();
    }
    function dismissConfirm() { state.confirmId = null; render(); }
    function confirmRestore(id) {
      if (disposed) return false;
      if (state.pending) { state.confirmId = null; setMessage('info', '已有排队中的恢复请求，请先取消它。'); render(); return false; }
      try {
        Core.queueRestore(id, opts);
        refreshPending(); state.confirmId = null;
        var safety = '游戏原生读取存档前会先保全当前文件，再交还这份快照，本模组不解析或改写存档内容。';
        var canReload = config.autoReload !== false && env.location && typeof env.location.reload === 'function' && typeof nativeSetTimeout === 'function';
        if (canReload) {
          setMessage('success', '已排队；马上自动重新载入游戏来应用这次恢复。若没有重新载入，请正常退出并重新启动游戏；' + safety);
          log('INFO', '已排队恢复快照', { backupId: id, autoReload: true });
          cancelQueuedReload(); reloadExpected = id;
          reloadTimer = nativeSetTimeout(function () {
            reloadTimer = null; var expected = reloadExpected; reloadExpected = null;
            if (disposed || !expected) return;
            var current = null; try { current = Core.readPending(opts); } catch (_) {}
            if (!current || current.version !== 2 || current.backupId !== expected || current.state !== 'queued') { log('WARN', '恢复请求已变化，取消自动重新载入', { expectedBackupId: expected }); return; }
            log('INFO', '即将自动重新载入以应用排队恢复', { backupId: expected });
            try { env.location.reload(); }
            catch (e) { setMessage('error', '已排队，但自动重新载入失败：' + errorText(e) + '。请正常退出并重新启动游戏来应用恢复。'); log('WARN', '自动重新载入失败，请手动重启游戏', { backupId: expected, error: errorText(e) }); render(); }
          }, 180);
        } else {
          setMessage('success', '已排队。请正常退出并重新启动游戏；' + safety);
          log('INFO', '已排队恢复快照', { backupId: id, autoReload: false });
        }
        if (config.onChange) config.onChange(state);
        render(); return true;
      } catch (e) { state.confirmId = null; setMessage('error', '无法排队恢复：' + errorText(e)); log('ERROR', '排队恢复失败', { backupId: id, code: e.code, message: errorText(e) }); render(); return false; }
    }
    function cancelRestore() {
      if (disposed) return;
      try {
        var existed = Core.cancelPending(opts);
        refreshPending();
        cancelQueuedReload();
        if (existed) {
          var wasRetry = state.bootInfo && state.bootInfo.status === 'error' && state.bootInfo.needsRetry;
          setMessage('success', wasRetry ? '已取消下次重试。已经替换的文件不会回滚；可使用本次启动生成的恢复前快照再恢复。' : '已取消排队中的恢复，下次启动不会改动存档。');
          log('INFO', '已取消排队恢复');
        } else { setMessage('info', '没有排队中的恢复请求。'); }
        if (state.bootInfo && state.bootInfo.status === 'error' && state.bootInfo.needsRetry) { bootInfo = state.bootInfo = { status: 'cancelled' }; }
        if (config.onChange) config.onChange(state);
      } catch (e) { setMessage('error', '取消排队失败：' + errorText(e)); log('ERROR', '取消排队失败', { error: errorText(e) }); }
      render();
    }

    function mountUi() {
      if (disposed || ui || !doc || !createUI) return;
      try {
        ui = createUI({ env: env, runtime: api, state: state, bootInfo: bootInfo, formatBytes: formatBytes, isoToLocal: function (iso) { return new NativeDate(iso); }, version: VERSION, nativeArt: nativeArtApi });
        ui.mount();
        render();
      } catch (e) { ui = null; log('ERROR', '设置面板初始化失败', { error: errorText(e) }); }
    }
    function waitForDom() {
      if (disposed || ui) return;
      if (doc && doc.body && doc.readyState !== 'loading') { onTick(); mountUi(); return; }
      if (readyTries++ > 300) { log('WARN', '等待页面就绪超时，设置面板未挂载'); return; }
      readyTimer = nativeSetTimeout(function () { readyTimer = null; waitForDom(); }, 100);
    }
    function startTicker() {
      if (!nativeSetInterval || config.tickIntervalMs === false) return;
      var ms = typeof config.tickIntervalMs === 'number' ? config.tickIntervalMs : 1000;
      ticker = nativeSetInterval(function () { try { onTick(); } catch (e) { log('ERROR', '连接原生保存回调异常', { error: errorText(e) }); } }, ms);
    }

    api = {
      version: VERSION,
      getState: function () { return state; }, getBootInfo: function () { return bootInfo; }, getClock: function () { return null; }, getMonitor: function () { return null; }, getSnapshotPreview: getSnapshotPreview, getNativeTexture: getNativeTexture, getNativeFont: getNativeFont,
      start: function () {
        if (started) return api;
        started = true; disposed = false;
        var t0 = realNow();
        try {
          var legacyFile = deferLegacyPending();
          bootInfo = Core.applyPendingRestore(opts);
          if (legacyFile && bootInfo.status === 'none') bootInfo = { status: 'legacy-deferred', file: path.basename(legacyFile) };
          if (bootInfo.status === 'restored') log('INFO', '启动前已恢复快照', { backupId: bootInfo.backupId, preRestoreId: bootInfo.preRestoreId, files: bootInfo.restoredFiles, quarantined: bootInfo.quarantined, superseded: bootInfo.superseded, elapsedMs: realNow() - t0 });
          else if (bootInfo.status === 'error') log('ERROR', '启动前恢复未完成', { code: bootInfo.code, message: bootInfo.message, backupId: bootInfo.backupId, preRestoreId: bootInfo.preRestoreId, needsRetry: bootInfo.needsRetry });
        } catch (e) { bootInfo = { status: 'error', code: e.code || 'E_RESTORE', message: errorText(e) }; log('ERROR', '启动前恢复异常', { error: errorText(e) }); }
        state.bootInfo = bootInfo;
        if (bootInfo.status === 'restored') { armAutoContinue(); restoreQuietUntil = realNow() + 15000; }
        refreshPending();
        refreshBackups();
        loadSettings();
        state.monitorStatus = { status: 'waiting-native' };
        log('INFO', 'WitchQoL 已载入', { version: VERSION, pacing: 'native', autoBackup: state.settings.autoBackup, autoKeep: state.settings.autoKeep, launcher: state.settings.launcher.mode });
        startTicker();
        if (config.tickIntervalMs !== false) { waitForDom(); onTick(); }
        return api;
      },
      tick: onTick, setSpeed: setSpeed, setAutoBackup: setAutoBackup, setAutoKeep: setAutoKeep, setLauncherPosition: setLauncherPosition, setLauncherMode: setLauncherMode, backupNow: backupNow, deleteBackup: deleteBackup, requestRestore: requestRestore, confirmRestore: confirmRestore, dismissConfirm: dismissConfirm, cancelRestore: cancelRestore, refreshBackups: refreshBackups,
      dispose: function () {
        if (disposed) return;
        disposed = true;
        if (ticker != null && nativeClearInterval) nativeClearInterval(ticker);
        stopAutoContinueTimer();
        if (readyTimer != null && nativeClearTimeout) nativeClearTimeout(readyTimer);
        cancelQueuedReload();
        ticker = null; readyTimer = null;
        if (ui) { try { ui.destroy(); } catch (_) {} ui = null; }
        removeNativeHooks();
        if (env && env.__WitchQoL === api) env.__WitchQoL = null;
        log('INFO', 'WitchQoL 已卸载运行时');
      },
      _open: function () { state.open = true; render(); }, _log: log, _setUi: function (instance) { ui = instance; }
    };
    return api;
  }

  return { VERSION: VERSION, SPEEDS: SPEEDS, KEEPS: KEEPS, LAUNCHER_MODES: LAUNCHER_MODES, AUTO_STABLE_MS: AUTO_STABLE_MS, createRuntime: createRuntime, sanitizeSettings: sanitizeSettings, formatBytes: formatBytes,
    autoStart: function () {
      if (!defaultRoot || defaultRoot.__WitchQoL) return defaultRoot && defaultRoot.__WitchQoL;
      var runtime;
      try { runtime = createRuntime({ root: defaultRoot }); defaultRoot.__WitchQoL = runtime; runtime.start(); }
      catch (e) {
        try { require('fs').appendFileSync(require('path').join(process.cwd(), 'witchqol', 'runtime.log'), '[' + new Date().toISOString() + '] [ERROR] 启动异常 ' + JSON.stringify(String(e && e.stack || e)) + '\n'); } catch (_) {}
      }
      return runtime || null;
    } };
}));
