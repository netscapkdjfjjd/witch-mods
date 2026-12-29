/*! WitchQoL v0.3.0 | bundled from src/core.js + src/native-art.js + src/ui.js + src/runtime.js | sources 59b1db021bad8837 */
(function (global) {
  'use strict';
  var nodeRequire = typeof require === 'function' ? require : null;
  if (!nodeRequire) throw new Error("WitchQoL must run in the game Node/Node-WebKit context");
  // Each embedded UMD module gets private CommonJS locals. Never overwrite the outer module.exports.
  function loadCore(module, exports, require) {
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WitchQoLCore = factory();
}(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  var fs = require('fs');
  var path = require('path');
  var crypto = require('crypto');
  var FORMAT = 1;
  var FILE_RE = /^(?:gamedata\d+\.gcdata|life\.gcdata)$/;
  var ID_RE = /^\d{8}-\d{6}-\d{3}-(?:auto|manual|pre-restore)-[0-9a-f]{4}(?:-\d+)?$/;
  var KINDS = { auto: true, manual: true, 'pre-restore': true };
  var DEFAULT_NOW = function () { return Date.now(); };
  // Hot-path verification cache. Backups are immutable once published, so a
  // full SHA-256 of every file on every listBackups call is wasted work. The
  // cache key is derived from the freshly read and hashed manifest, each
  // backup file's size/mtime/ctime/birthtime/inode, and the directory stat.
  // Files modified within FRESH_MS (covering the OS timestamp tick so a
  // same-size overwrite can never share its predecessor's signature), and
  // every explicit fullVerify pass (restore/manual refresh), bypass the cache
  // and are re-hashed end to end.
  var CACHE_LIMIT = 512;
  var FRESH_MS = 100;
  var INSPECT_CACHE = new Map();
  var PREVIEW_CACHE = new Map();
  var cacheStats = { hits: 0, misses: 0, hashedFiles: 0, hashedBytes: 0 };

  function QolError(code, message) {
    this.name = 'QolError'; this.code = code; this.message = message;
    this.stack = new Error(message).stack;
  }
  QolError.prototype = Object.create(Error.prototype);
  QolError.prototype.constructor = QolError;
  function fail(code, message) { throw new QolError(code, message); }
  function exists(p) { try { fs.accessSync(p); return true; } catch (e) { return false; } }
  function ensureDir(dir) {
    if (exists(dir)) return;
    var parent = path.dirname(dir);
    if (parent !== dir) ensureDir(parent);
    try { fs.mkdirSync(dir); } catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  function removeDirContents(dir) {
    if (!exists(dir)) return;
    var names = fs.readdirSync(dir);
    for (var i = 0; i < names.length; i++) {
      var p = path.join(dir, names[i]);
      var st = fs.lstatSync(p);
      if (st.isDirectory()) removeDirContents(p); else fs.unlinkSync(p);
    }
    fs.rmdirSync(dir);
  }
  function readJson(file) {
    var raw = fs.readFileSync(file, 'utf8');
    if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
    return JSON.parse(raw);
  }
  function writeJsonAtomic(file, value) {
    ensureDir(path.dirname(file));
    var tmp = file + '.tmp-' + (process.pid || 0) + '-' + Math.random().toString(16).slice(2);
    try {
      fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8');
      fs.renameSync(tmp, file);
    } catch (e) { try { fs.unlinkSync(tmp); } catch (_) {} throw e; }
  }
  function hashFile(file) {
    var fd = fs.openSync(file, 'r');
    var hash = crypto.createHash('sha256');
    var buf = Buffer.allocUnsafe(1024 * 1024);
    try {
      while (true) {
        var n = fs.readSync(fd, buf, 0, buf.length, null);
        if (!n) break;
        hash.update(buf.slice(0, n));
      }
    } finally { fs.closeSync(fd); }
    return hash.digest('hex');
  }
  function options(o) {
    if (!o || !o.gameRoot) fail('E_OPTIONS', 'gameRoot is required');
    var gameRoot = path.resolve(o.gameRoot);
    var stateDir = path.join(gameRoot, 'witchqol');
    return {
      gameRoot: gameRoot, stateDir: stateDir, backupsDir: path.join(stateDir, 'backups'),
      savedataDir: path.join(gameRoot, 'savedata'), pendingFile: path.join(stateDir, 'pending-restore.json'),
      now: typeof o.now === 'function' ? o.now : DEFAULT_NOW,
      randomBytes: typeof o.randomBytes === 'function' ? o.randomBytes : function (n) { return crypto.randomBytes(n); },
      fullVerify: o.fullVerify === true
    };
  }
  function fullVerifyOptions(opts) {
    return { gameRoot: opts.gameRoot, now: opts.now, randomBytes: opts.randomBytes, fullVerify: true };
  }
  function statSignature(st) {
    return [st.size, st.mtimeMs, st.ctimeMs, st.birthtimeMs || 0, st.ino || 0].join(',');
  }
  function cacheRemember(map, key, value) {
    if (map.has(key)) map.delete(key);
    map.set(key, value);
    while (map.size > CACHE_LIMIT) map.delete(map.keys().next().value);
  }
  function forgetSnapshot(opts, id) {
    var dir = path.join(opts.backupsDir, id);
    INSPECT_CACHE.delete(dir);
    PREVIEW_CACHE.delete(path.join(dir, 'native-preview.txt'));
  }
  function pad(n, width) { var s = String(n); while (s.length < width) s = '0' + s; return s; }
  // User-supplied snapshot label (manual snapshots). Keep it single-line and
  // bounded so the manifest stays small and predictable.
  function normalizeLabel(value) {
    if (typeof value !== 'string') return '';
    var s = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    if (s.length > 40) s = s.slice(0, 40);
    return s;
  }
  function makeId(opts, kind) {
    if (!KINDS[kind]) fail('E_KIND', 'Unknown snapshot kind');
    var d = new Date(opts.now());
    var stamp = String(d.getFullYear()) + pad(d.getMonth() + 1, 2) + pad(d.getDate(), 2) + '-' + pad(d.getHours(), 2) + pad(d.getMinutes(), 2) + pad(d.getSeconds(), 2) + '-' + pad(d.getMilliseconds(), 3);
    var suffix = opts.randomBytes(2).toString('hex').slice(0, 4);
    var id = stamp + '-' + kind + '-' + suffix;
    var attempt = 1;
    while (exists(path.join(opts.backupsDir, id))) { attempt++; if (attempt > 20) fail('E_ID', 'Could not allocate a snapshot id'); id = stamp + '-' + kind + '-' + suffix + '-' + attempt; }
    return id;
  }
  function listSaveFiles(opts) {
    if (!exists(opts.savedataDir)) return [];
    var names = fs.readdirSync(opts.savedataDir).filter(function (n) { return FILE_RE.test(n); }).sort();
    var out = [];
    for (var i = 0; i < names.length; i++) {
      var full = path.join(opts.savedataDir, names[i]);
      var st = fs.statSync(full);
      if (!st.isFile()) continue;
      out.push({ name: names[i], size: st.size, mtimeMs: Math.round(st.mtimeMs) });
    }
    return out;
  }
  function listTransient(opts) {
    if (!exists(opts.savedataDir)) return [];
    return fs.readdirSync(opts.savedataDir).filter(function (n) { return /\.gcdatabak$/i.test(n) || /\.witchqol-restore\.tmp$/i.test(n) || /^\.witchqol-restore.*\.tmp$/i.test(n); }).sort();
  }
  function metaSignature(files) {
    return files.map(function (f) { return f.name + ':' + f.size + ':' + f.mtimeMs; }).join('|');
  }
  function contentSignature(files) {
    return files.map(function (f) { return f.name + ':' + f.size + ':' + f.sha256; }).sort().join('|');
  }
  function checkManifestShape(m, expectedId) {
    if (!m || typeof m !== 'object') fail('E_BACKUP_FORMAT', '快照缺少清单');
    if (m.format !== FORMAT) fail('E_BACKUP_FORMAT', '不支持的快照格式');
    if (typeof m.id !== 'string' || !ID_RE.test(m.id)) fail('E_BACKUP_FORMAT', '快照标识不合法');
    if (expectedId && m.id !== expectedId) fail('E_BACKUP_FORMAT', '快照标识与目录不一致');
    if (!KINDS[m.kind]) fail('E_BACKUP_FORMAT', '快照类型不合法');
    if (typeof m.createdAt !== 'string' || !isFinite(Date.parse(m.createdAt))) fail('E_BACKUP_FORMAT', '快照时间不合法');
    if (m.reason != null && typeof m.reason !== 'string') fail('E_BACKUP_FORMAT', '快照备注不合法');
    if (m.origin != null && typeof m.origin !== 'string') fail('E_BACKUP_FORMAT', '快照来源不合法');
    if (m.details != null && (typeof m.details !== 'object' || Array.isArray(m.details))) fail('E_BACKUP_FORMAT', '快照附加信息不合法');
    if (!Array.isArray(m.files)) fail('E_BACKUP_FORMAT', '快照文件列表不合法');
    if (!m.files.length && m.kind !== 'pre-restore') fail('E_BACKUP_EMPTY', '快照不含任何存档');
    var seen = {};
    for (var i = 0; i < m.files.length; i++) {
      var f = m.files[i];
      if (!f || typeof f.name !== 'string' || !FILE_RE.test(f.name) || seen[f.name]) fail('E_BACKUP_FORMAT', '快照包含非法或重复的文件名');
      seen[f.name] = true;
      if (!Number.isSafeInteger(f.size) || f.size < 0) fail('E_BACKUP_FORMAT', '快照文件大小不合法');
      if (typeof f.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(f.sha256)) fail('E_BACKUP_FORMAT', '快照校验值不合法');
      if (typeof f.mtimeMs !== 'number' || !isFinite(f.mtimeMs)) fail('E_BACKUP_FORMAT', '快照修改时间不合法');
    }
    if (m.contentSignature != null && typeof m.contentSignature !== 'string') fail('E_BACKUP_FORMAT', '快照内容签名不合法');
    return m;
  }
  function loadManifestDigest(dir, expectedId) {
    var raw;
    try { raw = fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'); }
    catch (e) { fail('E_BACKUP_FORMAT', '无法读取快照清单: ' + e.message); }
    if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
    var digest = crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
    var m;
    try { m = JSON.parse(raw); } catch (e) { fail('E_BACKUP_FORMAT', '无法读取快照清单: ' + e.message); }
    return { manifest: checkManifestShape(m, expectedId), digest: digest };
  }
  function inspectSnapshot(id, o) {
    var opts = options(o);
    if (typeof id !== 'string' || !ID_RE.test(id)) return { valid: false, id: String(id), error: '快照标识不合法' };
    var dir = path.join(opts.backupsDir, id);
    try {
      var dirStat;
      try { dirStat = fs.statSync(dir); } catch (_) { fail('E_BACKUP_MISSING', '快照目录不存在'); }
      if (!dirStat.isDirectory()) fail('E_BACKUP_MISSING', '快照目录不存在');
      var loaded = loadManifestDigest(dir, id);
      var manifest = loaded.manifest;
      var parts = ['m:' + loaded.digest];
      var targets = [];
      var bypassCache = opts.fullVerify;
      var freshLimit = Date.now() - FRESH_MS;
      for (var i = 0; i < manifest.files.length; i++) {
        var f = manifest.files[i];
        var file = path.join(dir, f.name);
        var st;
        try { st = fs.statSync(file); } catch (_) { fail('E_BACKUP_INCOMPLETE', '快照缺少 ' + f.name); }
        if (!st.isFile()) fail('E_BACKUP_INCOMPLETE', '快照缺少 ' + f.name);
        if (st.size !== f.size) fail('E_BACKUP_CORRUPT', f.name + ' 大小不符');
        // A recently written file may share the same timestamp tick as a
        // same-size overwrite; never trust the cache for it.
        if (st.mtimeMs > freshLimit) bypassCache = true;
        parts.push(f.name + ':' + statSignature(st));
        targets.push({ file: file, expected: f.sha256, name: f.name, size: st.size });
      }
      parts.push('d:' + statSignature(dirStat));
      var signature = parts.join('|');
      var cached = bypassCache ? null : INSPECT_CACHE.get(dir);
      if (cached && cached.signature === signature) {
        cacheStats.hits++;
        return { valid: true, id: id, dir: dir, manifest: manifest };
      }
      cacheStats.misses++;
      for (var k = 0; k < targets.length; k++) {
        var got = hashFile(targets[k].file);
        cacheStats.hashedFiles++;
        cacheStats.hashedBytes += targets[k].size;
        if (got !== targets[k].expected) fail('E_BACKUP_CORRUPT', targets[k].name + ' 校验失败');
      }
      cacheRemember(INSPECT_CACHE, dir, { signature: signature });
      return { valid: true, id: id, dir: dir, manifest: manifest };
    } catch (e) {
      INSPECT_CACHE.delete(dir);
      return { valid: false, id: id, error: e.message, code: e.code || 'E_BACKUP' };
    }
  }
  function previewHash(file, st) {
    var sig = statSignature(st);
    var cached = PREVIEW_CACHE.get(file);
    if (cached && cached.signature === sig) { cacheStats.hits++; return cached.sha256; }
    var sha = hashFile(file);
    cacheStats.hashedFiles++;
    cacheStats.hashedBytes += st.size;
    cacheRemember(PREVIEW_CACHE, file, { signature: sig, sha256: sha });
    return sha;
  }
  // A thumbnail is optional metadata, never evidence that the save bytes are
  // usable. The manifest flag is committed only after this check succeeds.
  function previewIntact(snap) {
    try {
      if (!snap || !snap.valid || !snap.manifest.details || snap.manifest.details.preview !== true) return false;
      var file = path.join(snap.dir, 'native-preview.txt');
      var st;
      try { st = fs.statSync(file); } catch (_) { return false; }
      if (!st.isFile()) return false;
      var expected = snap.manifest.details.previewSha256;
      if (typeof expected !== 'string') return true;
      if (!/^[0-9a-f]{64}$/.test(expected)) return false;
      if (st.mtimeMs > Date.now() - FRESH_MS) return hashFile(file) === expected;
      return previewHash(file, st) === expected;
    } catch (_) { return false; }
  }
  // Dedupe only needs the newest valid auto snapshot. Snapshot ids start with
  // their creation timestamp, so checking ids newest-first avoids re-inspecting
  // every historical backup on each native save.
  function latestValidAuto(opts) {
    if (!exists(opts.backupsDir)) return null;
    var names = fs.readdirSync(opts.backupsDir).filter(function (n) { return ID_RE.test(n); });
    names.sort();
    for (var i = names.length - 1; i >= 0; i--) {
      var info = inspectSnapshot(names[i], opts);
      if (info.valid && info.manifest.kind === 'auto') return info;
    }
    return null;
  }
  function createSnapshot(kind, reason, o, internal) {
    var opts = options(o);
    if (!KINDS[kind]) fail('E_KIND', 'Unknown snapshot kind');
    ensureDir(opts.backupsDir);
    var before = listSaveFiles(opts);
    if (kind !== 'pre-restore' && listTransient(opts).length) fail('E_BUSY', '存档正在写入，请稍后再试');
    if (!before.length && kind !== 'pre-restore') fail('E_NO_SAVES', 'savedata 中没有可备份的存档');
    var id = makeId(opts, kind);
    var staging = path.join(opts.backupsDir, '.' + id + '.partial');
    var beforeSig = metaSignature(before);
    var preview = internal && typeof internal.preview === 'string' && internal.preview.length ? internal.preview : null;
    var previewError = internal && typeof internal.previewError === 'string' && internal.previewError ? internal.previewError : null;
    try {
      ensureDir(staging);
      var descriptors = [];
      for (var i = 0; i < before.length; i++) {
        var src = path.join(opts.savedataDir, before[i].name);
        var dst = path.join(staging, before[i].name);
        var srcHash = hashFile(src);
        fs.copyFileSync(src, dst);
        var dstHash = hashFile(dst);
        if (srcHash !== dstHash) fail('E_BUSY', '复制期间存档发生变化: ' + before[i].name);
        var st = fs.statSync(src);
        descriptors.push({ name: before[i].name, size: st.size, sha256: srcHash, mtimeMs: Math.round(st.mtimeMs) });
      }
      var after = listSaveFiles(opts);
      if (metaSignature(after) !== beforeSig || (kind !== 'pre-restore' && listTransient(opts).length)) fail('E_BUSY', '复制期间游戏更新了存档，已放弃本次快照');
      var sig = contentSignature(descriptors);
      if (kind === 'auto' && internal && internal.dedupe) {
        var latest = latestValidAuto(opts);
        if (latest && (latest.manifest.contentSignature === sig)) {
          // A progress snapshot without a thumbnail must not swallow a native
          // slot save carrying the same bytes and a real card screenshot.
          if (!preview || previewIntact(latest)) {
            removeDirContents(staging);
            return { ok: true, id: latest.id, manifest: latest.manifest, duplicate: true, pruned: [] };
          }
        }
      }
      var meta = (internal && internal.meta) || {};
      var manifest = { format: FORMAT, id: id, kind: kind, createdAt: new Date(opts.now()).toISOString(), reason: reason || '', origin: meta.origin || (kind === 'auto' ? 'legacy-poll' : kind), files: descriptors, contentSignature: sig };
      if (meta.details) {
        manifest.details = {};
        for (var key in meta.details) if (Object.prototype.hasOwnProperty.call(meta.details, key)) manifest.details[key] = meta.details[key];
        // Never trust a caller-supplied flag: the stored, verified file is the
        // sole source of preview:true and its content digest.
        delete manifest.details.preview; delete manifest.details.previewSha256;
      }
      var label = normalizeLabel(internal && internal.label);
      if (label) {
        if (!manifest.details) manifest.details = {};
        manifest.details.label = label;
      }
      var previewFile = path.join(staging, 'native-preview.txt');
      if (preview) {
        try {
          fs.writeFileSync(previewFile, preview, { encoding: 'utf8', flag: 'wx' });
          var storedPreview = fs.readFileSync(previewFile, 'utf8');
          if (storedPreview !== preview) fail('E_PREVIEW', '缩略图写入后校验不一致');
          if (!manifest.details) manifest.details = {};
          manifest.details.preview = true;
          manifest.details.previewSha256 = crypto.createHash('sha256').update(storedPreview, 'utf8').digest('hex');
        } catch (pe) {
          previewError = pe;
          try { fs.unlinkSync(previewFile); } catch (_) {}
          if (manifest.details) { delete manifest.details.preview; delete manifest.details.previewSha256; }
        }
      }
      var tmpManifest = path.join(staging, 'manifest.json.tmp');
      fs.writeFileSync(tmpManifest, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
      fs.renameSync(tmpManifest, path.join(staging, 'manifest.json'));
      fs.renameSync(staging, path.join(opts.backupsDir, id));
      var result = { ok: true, id: id, manifest: manifest };
      if (preview && !previewError) result.previewSaved = true;
      if (previewError) { result.previewError = previewError.message || String(previewError); result.previewErrorCode = previewError.code || 'E_PREVIEW'; }
      if (kind === 'auto') { try { result.pruned = pruneAuto(opts, internal && internal.autoKeep); } catch (pe) { result.pruneError = pe.message; } }
      return result;
    } catch (e) {
      try { removeDirContents(staging); } catch (_) {}
      throw e;
    }
  }
  function listBackups(o) {
    var opts = options(o);
    if (!exists(opts.backupsDir)) return [];
    var names = fs.readdirSync(opts.backupsDir).filter(function (n) { return ID_RE.test(n); });
    var out = [];
    for (var i = 0; i < names.length; i++) {
      var info = inspectSnapshot(names[i], opts);
      info.createdAt = info.valid ? info.manifest.createdAt : '';
      out.push(info);
    }
    out.sort(function (a, b) {
      var at = a.valid ? Date.parse(a.createdAt) : 0, bt = b.valid ? Date.parse(b.createdAt) : 0;
      return bt !== at ? bt - at : (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
    });
    return out;
  }
  function normalizeKeep(n) { n = Number(n); if (!isFinite(n)) return 10; n = Math.floor(n); return Math.max(1, Math.min(100, n)); }
  function pruneAuto(o, keep) {
    var opts = options(o); keep = normalizeKeep(keep == null ? 10 : keep);
    var autos = listBackups(opts).filter(function (b) { return b.valid && b.manifest.kind === 'auto'; });
    var removed = [];
    var counts = {};
    for (var i = 0; i < autos.length; i++) {
      // Native progress can save every couple of seconds. Native slot pages
      // (with or without a thumbnail) get their own budget so that traffic
      // can never evict the pages the player explicitly chose to retain.
      var bucket = autos[i].manifest.origin === 'native-slot' ? 'native-slot' : 'automatic';
      counts[bucket] = (counts[bucket] || 0) + 1;
      if (counts[bucket] <= keep) continue;
      var dir = path.join(opts.backupsDir, autos[i].id);
      if (!ID_RE.test(autos[i].id)) continue;
      try { removeDirContents(dir); removed.push(autos[i].id); counts[bucket]--; forgetSnapshot(opts, autos[i].id); } catch (e) { /* Keep remaining backups; pruning is best effort. */ }
    }
    return removed;
  }
  // Remove one snapshot directory. Corrupt/broken snapshots are deletable too
  // (no inspect is required); a snapshot referenced by a pending restore
  // request (target or pre-restore safety copy) is protected.
  function deleteSnapshot(id, o) {
    var opts = options(o);
    if (typeof id !== 'string' || !ID_RE.test(id)) fail('E_ID', '快照标识不合法');
    var dir = path.join(opts.backupsDir, id);
    if (!exists(dir)) fail('E_BACKUP_MISSING', '快照目录不存在');
    var pending = readPending(opts);
    if (pending && pending.backupId === id) fail('E_PENDING', '该快照正被排队恢复引用，先取消恢复或完成恢复后再删除');
    if (pending && pending.preRestoreId === id) fail('E_PENDING', '该快照是待恢复流程的恢复前保全，暂不能删除');
    try { removeDirContents(dir); } catch (e) { fail('E_DELETE', '删除快照失败: ' + (e && e.message || e)); }
    forgetSnapshot(opts, id);
    return { ok: true, id: id };
  }
  function readPending(o) {
    var opts = options(o);
    if (!exists(opts.pendingFile)) return null;
    try { var p = readJson(opts.pendingFile); return p && typeof p === 'object' ? p : null; } catch (e) { return null; }
  }
  function queueRestore(id, o) {
    var opts = options(o);
    var info = inspectSnapshot(id, fullVerifyOptions(opts));
    if (!info.valid) fail(info.code || 'E_BACKUP', info.error);
    ensureDir(opts.stateDir);
    var pending = { version: 2, backupId: id, requestedAt: new Date(opts.now()).toISOString(), state: 'queued' };
    writeJsonAtomic(opts.pendingFile, pending);
    return pending;
  }
  function cancelPending(o) {
    var opts = options(o);
    try { fs.unlinkSync(opts.pendingFile); return true; } catch (e) { if (e.code === 'ENOENT') return false; throw e; }
  }
  function quarantinePending(opts, why) {
    try {
      var target = path.join(opts.stateDir, 'failed-restore-' + opts.now() + '.json');
      fs.renameSync(opts.pendingFile, target);
      return target;
    } catch (_) { return null; }
  }
  function applyPendingRestore(o) {
    var opts = options(o);
    if (!exists(opts.pendingFile)) return { status: 'none' };
    var pending;
    try { pending = readJson(opts.pendingFile); } catch (e) { quarantinePending(opts, 'unreadable'); return { status: 'error', code: 'E_PENDING', message: '恢复请求文件损坏: ' + e.message }; }
    if (!pending || (pending.version !== 1 && pending.version !== 2) || typeof pending.backupId !== 'string' || !ID_RE.test(pending.backupId)) { quarantinePending(opts, 'invalid'); return { status: 'error', code: 'E_PENDING', message: '恢复请求内容不合法' }; }
    var snap = inspectSnapshot(pending.backupId, fullVerifyOptions(opts));
    if (!snap.valid) { quarantinePending(opts, 'invalid snapshot'); return { status: 'error', code: snap.code || 'E_BACKUP', message: '无法恢复：' + snap.error + '；现有存档未改动。' }; }
    var preId = pending.preRestoreId || null;
    var quarantined = [];
    try {
      ensureDir(opts.savedataDir);
      var transient = listTransient(opts);
      var current = listSaveFiles(opts);
      if (preId) {
        var pre = inspectSnapshot(preId, fullVerifyOptions(opts));
        if (!pre.valid || pre.manifest.kind !== 'pre-restore') fail('E_PRESTORE', '恢复前保全快照不可用，已停止恢复');
      } else if (current.length || transient.length) {
        var safety = createSnapshot('pre-restore', '恢复 ' + snap.id + ' 前自动保全', opts);
        preId = safety.id;
      }
      pending.state = 'applying'; pending.preRestoreId = preId; pending.applyingSince = new Date(opts.now()).toISOString();
      writeJsonAtomic(opts.pendingFile, pending);
      if (transient.length) {
        var quarantineDir = path.join(opts.backupsDir, preId, 'transient');
        ensureDir(quarantineDir);
        for (var t = 0; t < transient.length; t++) {
          var qFrom = path.join(opts.savedataDir, transient[t]);
          var qTo = path.join(quarantineDir, transient[t]);
          if (exists(qTo)) qTo += '.' + opts.now() + '.' + t;
          fs.renameSync(qFrom, qTo); quarantined.push(transient[t]);
        }
      }
      var names = [];
      var keepNames = {};
      for (var k = 0; k < snap.manifest.files.length; k++) keepNames[snap.manifest.files[k].name] = true;
      var superseded = [];
      for (var c = 0; c < current.length; c++) {
        if (keepNames[current[c].name]) continue;
        if (!preId) fail('E_PRESTORE', '缺少恢复前保全快照');
        var extraDir = path.join(opts.backupsDir, preId, 'superseded');
        ensureDir(extraDir);
        fs.renameSync(path.join(opts.savedataDir, current[c].name), path.join(extraDir, current[c].name));
        superseded.push(current[c].name);
      }
      for (var i = 0; i < snap.manifest.files.length; i++) {
        var f = snap.manifest.files[i];
        var from = path.join(snap.dir, f.name);
        var target = path.join(opts.savedataDir, f.name);
        var tmp = path.join(opts.savedataDir, '.witchqol-restore-' + f.name + '.tmp');
        fs.copyFileSync(from, tmp);
        if (fs.statSync(tmp).size !== f.size || hashFile(tmp) !== f.sha256) fail('E_RESTORE_VERIFY', '临时恢复文件校验失败: ' + f.name);
        fs.renameSync(tmp, target);
        if (fs.statSync(target).size !== f.size || hashFile(target) !== f.sha256) fail('E_RESTORE_VERIFY', '恢复后的存档校验失败: ' + f.name);
        names.push(f.name);
      }
      fs.unlinkSync(opts.pendingFile);
      return { status: 'restored', backupId: snap.id, target: snap.dir, preRestoreId: preId, restoredAt: new Date(opts.now()).toISOString(), restoredFiles: names, quarantined: quarantined, superseded: superseded };
    } catch (e) {
      return { status: 'error', code: e.code || 'E_RESTORE', message: e.message, backupId: snap.id, preRestoreId: preId, needsRetry: e.code !== 'E_PRESTORE' };
    }
  }
  function createAutoMonitor(o, settings) {
    var opts = options(o);
    settings = settings || {};
    this.stableMs = settings.stableMs == null ? 1500 : settings.stableMs;
    this.autoKeep = normalizeKeep(settings.autoKeep == null ? 10 : settings.autoKeep);
    this.candidateMeta = null; this.candidateSince = 0; this.doneMeta = null; this.lastAutoSignature = null; this.lastResult = { status: 'idle' };
    try {
      var existing = listBackups(opts).filter(function (b) { return b.valid && b.manifest.kind === 'auto'; });
      if (existing.length) this.lastAutoSignature = existing[0].manifest.contentSignature || null;
    } catch (_) {}
  }
  createAutoMonitor.prototype.reset = function (status) { this.candidateMeta = null; this.candidateSince = 0; this.lastResult = { status: status }; return this.lastResult; };
  createAutoMonitor.prototype.poll = function (monoNow, overrideKeep) {
    var opts = options(this._opts);
    try {
      var transient = listTransient(opts);
      if (transient.length) return this.reset('saving');
      var files = listSaveFiles(opts);
      if (!files.length) return this.reset('empty');
      var meta = metaSignature(files);
      if (meta !== this.candidateMeta) { this.candidateMeta = meta; this.candidateSince = monoNow; this.lastResult = { status: 'stabilizing' }; return this.lastResult; }
      if (monoNow - this.candidateSince < this.stableMs) return this.lastResult;
      if (this.doneMeta === meta) { this.lastResult = { status: 'unchanged' }; return this.lastResult; }
      var hashed = files.map(function (f) { return { name: f.name, size: f.size, mtimeMs: f.mtimeMs, sha256: hashFile(path.join(opts.savedataDir, f.name)) }; });
      var sig = contentSignature(hashed);
      if (sig === this.lastAutoSignature) { this.doneMeta = meta; this.lastResult = { status: 'unchanged' }; return this.lastResult; }
      var created = createSnapshot('auto', '检测到新的存档版本', this._opts, { autoKeep: overrideKeep == null ? this.autoKeep : overrideKeep });
      this.doneMeta = meta; this.lastAutoSignature = created.manifest.contentSignature; this.lastResult = { status: 'created', id: created.id, manifest: created.manifest, pruned: created.pruned || [] }; return this.lastResult;
    } catch (e) {
      if (e && e.code === 'E_BUSY') { this.candidateMeta = null; this.candidateSince = 0; this.lastResult = { status: 'waiting', message: e.message }; return this.lastResult; }
      this.candidateMeta = null; this.candidateSince = 0; this.lastResult = { status: 'error', code: e && e.code || 'E_AUTO', message: e && e.message || String(e) }; return this.lastResult;
    }
  };
  function attachOptions(monitor, opts) { monitor._opts = opts; }
  var _Monitor = createAutoMonitor;
  createAutoMonitor = function (o, settings) { var m = new _Monitor(o, settings); attachOptions(m, o); return m; };

  return { version: FORMAT, QolError: QolError, options: options, listSaveFiles: function (o) { return listSaveFiles(options(o)); }, listTransient: function (o) { return listTransient(options(o)); }, hashFile: hashFile,
    createSnapshot: createSnapshot, inspectSnapshot: inspectSnapshot, listBackups: listBackups, pruneAuto: pruneAuto, deleteSnapshot: deleteSnapshot, normalizeLabel: normalizeLabel, queueRestore: queueRestore,
    readPending: readPending, cancelPending: cancelPending, applyPendingRestore: applyPendingRestore, createAutoMonitor: createAutoMonitor, contentSignature: contentSignature, metaSignature: metaSignature,
    clearInspectCache: function () {
      INSPECT_CACHE.clear(); PREVIEW_CACHE.clear();
      cacheStats.hits = 0; cacheStats.misses = 0; cacheStats.hashedFiles = 0; cacheStats.hashedBytes = 0;
      return true;
    },
    getCacheStats: function () { return { entries: INSPECT_CACHE.size, previewEntries: PREVIEW_CACHE.size, hits: cacheStats.hits, misses: cacheStats.misses, hashedFiles: cacheStats.hashedFiles, hashedBytes: cacheStats.hashedBytes }; } };
}));
    return module.exports;
  }
  function loadNativeArt(module, exports, require) {
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('fs'), require('path'));
  else root.WitchQoPNativeArt = factory(null, null);
}(typeof window !== 'undefined' ? window : this, function (fs, path) {
  'use strict';
  // Read-only use of the installed game's OWN UI artwork and fonts. Nothing is
  // bundled, modified or written back. If a file is missing or unexpected, the
  // caller gets null and the stylesheet keeps its plain-colour fallback.
  var TEXTURES = {
    gear: '设置.png', gearHover: '设置2.png',
    checkOff: '白框关.png', checkOn: '白框开.png',
    pillPink: '选项框1.png', pillWhite: '选项框2.png', pillWhiteFill: '选项框3.png',
    pillGold: '金色选项框1.png', pillGoldFill: '金色选项框2.png',
    cardPink: '粉边框框.png', cardGrey: '粉边框框2.png', cardWhite: '粉边框框3.png',
    note: '白对话框.png', gooFrame: '背包背景.png', shadow: '文本框.png'
  };
  var FONTS = { title: '站酷快乐体2016修订版.ttf', bold: '荆南波波黑-Bold.ttf', body: 'Source_Han_Sans.ttf' };
  var MIME = { png: 'image/png', ttf: 'font/ttf' };
  function pngMagic(b) { return b.length > 8 && b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71 && b[4] === 13 && b[5] === 10 && b[6] === 26 && b[7] === 10; }
  // Same simple transform as the game's image_decrypt loader: swap bytes 1/2,
  // then omit the one padding byte at floor((length - 1) / 2).
  function decodeTexture(raw) {
    var b = Buffer.from(raw);
    if (pngMagic(b)) return b;
    if (b.length < 32) return null;
    var t = b[1]; b[1] = b[2]; b[2] = t;
    if (!pngMagic(b)) return null;
    var cut = Math.floor((b.length - 1) * 0.5);
    return Buffer.concat([b.slice(0, cut), b.slice(cut + 1)]);
  }
  function createNativeArt(config) {
    config = config || {};
    if (!fs || !path || !config.gameRoot) return { texture: function () { return null; }, font: function () { return null; } };
    var gameRoot = path.resolve(config.gameRoot), cache = Object.create(null);
    function readData(kind, id) {
      var key = kind + ':' + id;
      if (Object.prototype.hasOwnProperty.call(cache, key)) return cache[key];
      var result = null;
      try {
        var table = kind === 'texture' ? TEXTURES : FONTS;
        if (!Object.prototype.hasOwnProperty.call(table, id)) throw new Error('unknown art');
        var base = kind === 'texture' ? path.join(gameRoot, 'asset', 'image', 'UI') : path.join(gameRoot, 'asset', 'font');
        var file = path.join(base, table[id]);
        var st = fs.statSync(file);
        var cap = kind === 'texture' ? 1024 * 1024 : 12 * 1024 * 1024;
        if (!st.isFile() || st.size < 32 || st.size > cap) throw new Error('unexpected art size');
        var bytes = Buffer.from(fs.readFileSync(file));
        if (kind === 'texture') bytes = decodeTexture(bytes);
        else if (!(bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0)) bytes = null;
        if (!bytes) throw new Error('unexpected art format');
        result = 'data:' + MIME[kind === 'texture' ? 'png' : 'ttf'] + ';base64,' + bytes.toString('base64');
      } catch (_) { result = null; }
      cache[key] = result;
      return result;
    }
    return { texture: function (id) { return readData('texture', String(id || '')); }, font: function (id) { return readData('font', String(id || '')); } };
  }
  return { createNativeArt: createNativeArt, _textures: Object.keys(TEXTURES), _fonts: Object.keys(FONTS), _decode: decodeTexture };
}));
    return module.exports;
  }
  function loadUi(module, exports, require) {
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WitchQoLUi = factory();
}(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  // 时光手札：使用游戏原生 UI 素材（运行时只读）；原生保存成功后的快照浏览与恢复入口。
  var CSS = "@font-face{font-family:'WQ Title';src:url('__WQ_FONT_TITLE__') format('truetype');font-weight:400;font-style:normal;font-display:swap}\n@font-face{font-family:'WQ Bold';src:url('__WQ_FONT_BOLD__') format('truetype');font-weight:400;font-style:normal;font-display:swap}\n@font-face{font-family:'WQ Body';src:url('__WQ_FONT_BODY__') format('truetype');font-weight:400;font-style:normal;font-display:swap}\n/* WitchQoL native skin. Art is read from the player's own game at runtime; no game image is bundled here. */\n.wq-root{position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483600;pointer-events:none;color:#fff1df;font-family:'WQ Body','Microsoft YaHei','PingFang SC',sans-serif;font-size:13px;font-weight:400;line-height:1.5;text-align:left;-webkit-font-smoothing:antialiased;user-select:none}\n.wq-root *{box-sizing:border-box}\n.wq-root button{font-family:inherit;outline:none;cursor:pointer}\n.wq-root button:focus-visible{outline:2px solid #ffbe00;outline-offset:3px}\n.wq-root .wq-launch,.wq-root .wq-backdrop,.wq-root .wq-book{pointer-events:auto}\n/* dimmed stage */\n.wq-backdrop{position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(15,8,20,.84);background:radial-gradient(ellipse at center,rgba(39,21,45,.78) 0%,rgba(12,7,17,.9) 100%)}\n/* launcher: the game's own gear */\n.wq-launch{position:fixed;display:flex;align-items:center;height:56px;padding:0 16px 0 0;border:0;border-radius:0;background:transparent url('__WQ_TEX_PILL_PINK__') center/100% 100% no-repeat;background-color:#170f1c;color:#fff0dc;font-weight:400;font-size:17px;line-height:1;letter-spacing:1px;box-shadow:0 5px 16px rgba(0,0,0,.46);transition:transform .14s ease,filter .14s ease}\n.wq-launch:hover{filter:brightness(1.12);transform:translateY(-2px)}\n.wq-launch:active{transform:translateY(1px)}\n.wq-launch-icon{display:flex;align-items:center;justify-content:center;width:55px;height:55px;margin:-4px 3px 0 -5px;background:transparent url('__WQ_TEX_GEAR__') center/contain no-repeat;color:transparent;font-size:0;overflow:hidden;text-indent:-999px}\n.wq-launch:hover .wq-launch-icon{background-image:url('__WQ_TEX_GEAR_HOVER__')}\n.wq-launch-label{font-family:'WQ Title','Microsoft YaHei',sans-serif;font-size:20px;letter-spacing:2px;color:#ffe8c8;text-shadow:0 2px 0 rgba(0,0,0,.5);white-space:nowrap}\n/* the sticky frame wraps a dark native-stage panel */\n.wq-book{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;width:1100px;max-width:calc(100vw - 88px);max-height:calc(100vh - 84px);padding:0;border:0;border-radius:0;overflow:visible;isolation:isolate;background:transparent;color:#fff0df;font-size:13px;line-height:1.5;box-shadow:none;animation:wqStampIn .2s ease-out both}\n.wq-book::before{content:'';position:absolute;left:-130px;top:-82px;right:-130px;bottom:-180px;z-index:-1;pointer-events:none;background:transparent url('__WQ_TEX_GOO__') center/100% 100% no-repeat}\n.wq-book::after{content:'';position:absolute;left:-4px;top:-30px;right:-4px;bottom:-32px;z-index:-2;pointer-events:none;border-radius:24px;background:#241429;box-shadow:none}\n@keyframes wqStampIn{0%{transform:translate(-50%,-48%) scale(.975);opacity:.25}100%{transform:translate(-50%,-50%) scale(1);opacity:1}}\n.wq-binding{display:none}\n/* header */\n.wq-head{flex:none;display:flex;align-items:center;justify-content:space-between;padding:22px 48px 13px 52px;border-bottom:1px solid rgba(255,190,0,.24)}\n.wq-title-block{min-width:0}\n.wq-overline{color:#ff8cc8;font-family:'WQ Bold','Microsoft YaHei',sans-serif;font-size:10px;font-weight:400;letter-spacing:2.6px;line-height:1.4}\n.wq-heading{display:flex;align-items:center;margin:2px 0 1px}\n.wq-book h1{display:inline-block;margin:0;color:#ffd76a;font-family:'WQ Title','STKaiti','KaiTi','Microsoft YaHei',sans-serif;font-size:39px;font-weight:400;line-height:1.18;letter-spacing:3px;text-shadow:0 3px 0 rgba(72,17,46,.9),0 0 1px #5f321e}\n.wq-seal{display:inline-block;margin-left:15px;padding:2px 6px 3px;border:2px solid #ff62ae;border-radius:3px;color:#ff83bf;font-family:'WQ Title','STKaiti','KaiTi',serif;font-size:17px;line-height:1.15;letter-spacing:1px;transform:rotate(-4deg)}\n.wq-sub{margin:0;color:#e6c5d7;font-family:'WQ Body','Microsoft YaHei',sans-serif;font-size:12.5px;line-height:1.55;letter-spacing:.4px}\n.wq-tools{display:flex;align-items:center;flex:none;margin-left:18px}\n.wq-close{display:flex;align-items:center;justify-content:center;width:35px;height:35px;margin-left:12px;padding:0 0 3px;border:0;border-radius:0;background:transparent url('__WQ_TEX_PILL_WHITE__') center/100% 100% no-repeat;color:#fff0de;font-family:'WQ Body','Microsoft YaHei',sans-serif;font-size:25px;font-weight:400;line-height:1;transition:transform .12s ease,filter .12s ease}\n.wq-close:hover{background-image:url('__WQ_TEX_PILL_PINK__');filter:brightness(1.1);transform:rotate(5deg)}\n/* notices: black native speech-like pills with coloured hand-drawn outlines */\n.wq-notices{flex:none;padding:9px 48px 0 52px}\n.wq-note{display:flex;align-items:center;min-height:42px;margin:0 0 6px;padding:7px 28px 8px 27px;border:0;border-radius:0;background:transparent url('__WQ_TEX_PILL_WHITE__') center/100% 100% no-repeat;background-color:#140d19;color:#f7e9f1;font-size:12.5px;line-height:1.55;box-shadow:none}\n.wq-note:last-child{margin-bottom:0}\n.wq-note-mark{flex:none;display:flex;align-items:center;justify-content:center;width:23px;height:23px;margin-right:10px;border:0;border-radius:0;background:none;color:#ff77b7;font-family:'WQ Bold','Microsoft YaHei',sans-serif;font-size:15px;font-weight:700;line-height:1}\n.wq-note-body{flex:1;min-width:0}\n.wq-note strong{font-family:'WQ Bold','Microsoft YaHei',sans-serif;font-weight:400;letter-spacing:.2px}\n.wq-note .wq-note-detail{margin-left:8px;color:#e3cedc;font-size:12px}\n.wq-note-good{background-image:url('__WQ_TEX_PILL_GOLD__')}\n.wq-note-good .wq-note-mark,.wq-note-good strong{color:#ffd45c}\n.wq-note-warn{background-image:url('__WQ_TEX_PILL_PINK__')}\n.wq-note-warn .wq-note-mark,.wq-note-warn strong{color:#ff92cb}\n.wq-note-amber{background-image:url('__WQ_TEX_PILL_GOLD__')}\n.wq-note-amber .wq-note-mark,.wq-note-amber strong{color:#ffd45c}\n.wq-note-bad{background-image:url('__WQ_TEX_PILL_PINK__')}\n.wq-note-bad .wq-note-mark,.wq-note-bad strong{color:#ff79ae}\n.wq-note-info .wq-note-mark{color:#ffbe00}\n.wq-note-actions{display:flex;align-items:center;flex:none;margin-left:14px}\n.wq-note-actions .wq-btn{flex:none;min-width:88px;min-height:31px;margin:0 0 0 8px;padding:4px 15px 5px;font-size:12px}\n.wq-note-actions .wq-cancel{background-image:url('__WQ_TEX_PILL_GOLD_FILL__');color:#25131f}\n/* two-column ledger / viewer */\n.wq-main{flex:1 1 auto;display:flex;align-items:stretch;min-height:0;padding:12px 42px 7px 48px}\n.wq-ledger{flex:0 0 372px;width:372px;display:flex;flex-direction:column;min-width:0;padding-right:19px;border-right:1px solid rgba(255,190,0,.22)}\n.wq-ledger-hd{display:block;margin-bottom:5px}\n.wq-kicker{color:#ff88c8;font-family:'WQ Bold','Microsoft YaHei',sans-serif;font-size:10px;letter-spacing:2.1px;line-height:1.3}\n.wq-ledger-title{display:flex;align-items:center;margin-top:1px}\n.wq-book h2{display:inline-block;margin:0;color:#ffe3a1;font-family:'WQ Title','STKaiti','KaiTi','Microsoft YaHei',sans-serif;font-size:27px;font-weight:400;line-height:1.2;letter-spacing:2px;text-shadow:0 2px 0 rgba(40,15,25,.85)}\n.wq-count{display:inline-block;margin-left:10px;padding:2px 8px 3px;border-radius:5px;background:#ffb900;color:#25121e;font-family:'WQ Bold','Microsoft YaHei',sans-serif;font-size:11px;font-weight:700;line-height:1.35;letter-spacing:.2px;white-space:nowrap}\n.wq-ledger-acts{display:flex;align-items:center}\n.wq-icon-btn{display:inline-flex;align-items:center;justify-content:center;width:29px;height:29px;margin-right:6px;padding:0 0 2px;border:1px solid rgba(255,222,162,.48);border-radius:7px;background:rgba(20,10,24,.62);color:#ffe3a1;font-size:18px;line-height:1;transition:border-color .12s ease,background .12s ease,transform .12s ease}\n.wq-icon-btn:hover{border-color:#ff76b9;background:#30162e;transform:rotate(24deg)}\n.wq-mini-primary{display:inline-flex;align-items:center;justify-content:center;min-width:99px;min-height:32px;padding:5px 17px 6px;border:0;border-radius:0;background:transparent url('__WQ_TEX_PILL_GOLD_FILL__') center/100% 100% no-repeat;background-color:#ffbe00;color:#281421;font-family:'WQ Bold','Microsoft YaHei',sans-serif;font-size:12px;font-weight:700;line-height:1.2;letter-spacing:.2px;transition:filter .12s ease,transform .12s ease}\n.wq-mini-primary:hover{filter:brightness(1.1);transform:translateY(-1px)}\n.wq-mini-primary:active{transform:translateY(1px)}\n/* status plaque and native hand-drawn check boxes */\n.wq-watch{display:flex;align-items:center;min-height:45px;margin:3px 0 2px;padding:7px 23px 8px 22px;border:0;border-radius:0;background:transparent url('__WQ_TEX_PILL_WHITE__') center/100% 100% no-repeat;background-color:#130d19;box-shadow:none}\n.wq-watch-dot{flex:none;width:8px;height:8px;margin:0 11px 0 0;border-radius:50%;background:#ffbe00;box-shadow:none}\n.wq-watch-body{display:block;min-width:0}\n.wq-watch-title{display:block;color:#ffe3a1;font-family:'WQ Bold','Microsoft YaHei',sans-serif;font-size:13px;line-height:1.4;letter-spacing:.3px}\n.wq-watch-detail{display:block;margin-top:1px;color:#d7c1d1;font-size:11.5px;line-height:1.45}\n.wq-w-ready .wq-watch-dot{background:#5ad9cf}\n.wq-w-created .wq-watch-dot{background:#ffbe00}\n.wq-w-created .wq-watch-title{color:#ffe08a}\n.wq-w-unchanged .wq-watch-dot,.wq-w-busy .wq-w-watch-dot{background:#9e8aaf}\n.wq-w-saving .wq-watch-dot{background:#ff5aab}\n.wq-w-saving .wq-watch-title{color:#ff94cd}\n.wq-w-error .wq-watch-dot{background:#ff5a85}\n.wq-w-error .wq-watch-title{color:#ff8fac}\n.wq-w-off .wq-watch-dot{background:#766780}\n.wq-w-off .wq-watch-title{color:#d6bfcc}\n.wq-prefs{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;row-gap:3px;margin:7px 1px 7px 3px;color:#f3dbe9;font-size:12px;line-height:1.4}\n.wq-pref{display:flex;align-items:center;white-space:nowrap}\n.wq-pref-label{margin-right:7px;color:#f3dbe9;font-size:12px;line-height:1.4}\n.wq-switch{flex:none;width:30px;height:30px;margin:1px 5px 0 0;padding:0;border:0;border-radius:0;background:transparent url('__WQ_TEX_CHECK_OFF__') center/contain no-repeat;box-shadow:none;transition:transform .12s ease,filter .12s ease}\n.wq-switch[aria-checked='true']{background-image:url('__WQ_TEX_CHECK_ON__')}\n.wq-switch:hover{filter:brightness(1.12);transform:rotate(-4deg)}\n.wq-switch .wq-knob{display:none;width:0;height:0}\n.wq-keep{display:inline-flex;align-items:center;justify-content:center;min-width:28px;height:25px;margin-left:4px;padding:1px 6px 2px;border:1px solid rgba(255,211,164,.46);border-radius:4px;background:rgba(18,10,24,.66);color:#f2dcc9;font-family:'WQ Bold','Microsoft YaHei',sans-serif;font-size:11px;font-weight:400;line-height:1;transition:filter .1s ease,transform .1s ease}\n.wq-keep:hover{border-color:#ffbe00;color:#ffe08a}\n.wq-keep.wq-on{border-color:#ffbe00;background:#ffbe00;color:#281522;font-weight:700;box-shadow:none}\n/* v0.2.1: small draggable gear; full or hidden modes are chosen inside the journal. */\n.wq-launch-compact{width:56px;height:56px;padding:0;justify-content:center;cursor:grab}\n.wq-launch-full{cursor:grab}\n.wq-launch.wq-dragging{transition:none;cursor:grabbing;filter:brightness(1.12);transform:none}\n.wq-launch-compact .wq-launch-icon{flex:none;width:48px;height:48px;margin:0}\n.wq-launch-compact .wq-launch-label{display:none!important}\n.wq-pref-launch{flex-basis:100%;justify-content:flex-start;margin-top:1px}\n.wq-pref-launch .wq-pref-label{min-width:56px}\n.wq-keep.wq-launch-mode{min-width:0;padding:1px 11px 2px;margin-left:4px}\n/* snapshot slips use three actual native card frames */\n.wq-list{flex:1 1 auto;min-height:0;overflow-y:auto;padding:1px 4px 7px 2px;scrollbar-width:thin;scrollbar-color:#ff56a9 rgba(18,10,24,.65)}\n.wq-list::-webkit-scrollbar,.wq-viewer::-webkit-scrollbar,.wq-book::-webkit-scrollbar{width:8px}\n.wq-list::-webkit-scrollbar-track,.wq-viewer::-webkit-scrollbar-track,.wq-book::-webkit-scrollbar-track{background:rgba(15,8,21,.65);border-radius:8px}\n.wq-list::-webkit-scrollbar-thumb,.wq-viewer::-webkit-scrollbar-thumb,.wq-book::-webkit-scrollbar-thumb{background:#b43578;border-radius:8px;border:1px solid #ff72ba}\n.wq-slip{position:relative;display:flex;align-items:center;width:100%;margin:0 0 8px;padding:11px 14px 11px 13px;border:0;border-radius:0;background:transparent url('__WQ_TEX_CARD_GREY__') center/100% 100% no-repeat;background-color:#120c18;color:#fff0df;text-align:left;cursor:pointer;box-shadow:none;transition:transform .12s ease,filter .12s ease}\n.wq-slip:hover{background-image:url('__WQ_TEX_CARD_WHITE__');transform:translateY(-1px)}\n.wq-slip.wq-selected{background-image:url('__WQ_TEX_CARD_PINK__');transform:translateX(1px)}\n.wq-slip.wq-selected .wq-slip-title{color:#ffe193}\n.wq-slip-thumb{position:relative;flex:0 0 107px;display:flex;align-items:center;justify-content:center;width:107px;height:60px;margin:0 11px 0 0;overflow:hidden;border:1px solid #b49ba8;border-radius:3px;background:#181020;box-shadow:none}\n.wq-slip-thumb img{display:block;width:100%;height:100%;object-fit:cover}\n.wq-thumb-glyph{font-family:'WQ Title','STKaiti','KaiTi',serif;font-size:32px;line-height:1;color:#ffe08a;text-shadow:0 2px 0 rgba(0,0,0,.45)}\n.wq-slip.wq-kind-gold .wq-slip-thumb{border-color:#dba438;background:#382717}\n.wq-slip.wq-kind-gold .wq-thumb-glyph{color:#ffd15c}\n.wq-slip.wq-kind-teal .wq-slip-thumb{border-color:#4aaba6;background:#10292e}\n.wq-slip.wq-kind-teal .wq-thumb-glyph{color:#78deda}\n.wq-slip.wq-kind-ash .wq-slip-thumb{border-color:#9e91ab;background:#272332}\n.wq-slip.wq-kind-ash .wq-thumb-glyph{color:#e2d7e8}\n.wq-slip.wq-kind-old .wq-slip-thumb{border-color:#7b6c86;background:#221b2a}\n.wq-slip.wq-kind-old .wq-thumb-glyph{color:#c0afd0}\n.wq-slip.wq-kind-crimson .wq-slip-thumb{border-color:#ff76bb;background:#251420}\n.wq-slip-info{flex:1;min-width:0}\n.wq-slip-top{display:flex;align-items:center;flex-wrap:nowrap;min-width:0;margin-bottom:2px}\n.wq-badge{display:inline-block;flex:none;padding:1px 6px 2px;border-radius:4px;background:#ff5aa9;color:#23101d;font-family:'WQ Bold','Microsoft YaHei',sans-serif;font-size:10.5px;font-weight:700;line-height:1.5;letter-spacing:.1px;white-space:nowrap}\n.wq-kind-gold .wq-badge{background:#ffbe00;color:#281421}\n.wq-kind-teal .wq-badge{background:#63d5d0;color:#11292b}\n.wq-kind-ash .wq-badge{background:#d9cbe4;color:#2c2235}\n.wq-kind-old .wq-badge{background:#3f344b;color:#e0d0e7}\n.wq-kind-crimson .wq-badge{background:#ff52a8;color:#23101d}\n.wq-kind-broken .wq-badge{background:#b65368;color:#fff0f1}\n.wq-slip-title{margin-left:6px;overflow:hidden;color:#fff0d7;font-family:'WQ Title','STKaiti','KaiTi','Microsoft YaHei',sans-serif;font-size:18px;font-weight:400;line-height:1.3;letter-spacing:.4px;white-space:nowrap;text-overflow:ellipsis}\n.wq-slip-date{margin-top:1px;color:#ffe7b3;font-family:'WQ Body','Microsoft YaHei',sans-serif;font-size:12px;line-height:1.5;letter-spacing:.1px}\n.wq-slip-meta{margin-top:0;color:#cbb6ca;font-size:11px;line-height:1.5}\n.wq-slip.wq-broken{background-image:url('__WQ_TEX_CARD_GREY__');cursor:default;opacity:.8;transform:none}\n.wq-empty,.wq-list-empty{padding:18px 15px 10px;color:#e8cbdc;text-align:center;font-family:'WQ Title','STKaiti','KaiTi',serif;font-size:19px;line-height:1.7}\n.wq-empty small,.wq-list-empty small{display:block;margin-top:5px;color:#bfa8b9;font-family:'WQ Body','Microsoft YaHei',sans-serif;font-size:11.5px;line-height:1.7}\n/* right-hand viewer */\n.wq-viewer{flex:1 1 auto;min-width:0;min-height:0;overflow-y:auto;padding:0 6px 5px 22px;scrollbar-width:thin;scrollbar-color:#ff56a9 rgba(18,10,24,.65)}\n.wq-detail{padding-bottom:2px}\n/* a slot preview sits in a native gold-trimmed stage; other pages use the original white note sprite */\n.wq-portrait{position:relative;display:flex;align-items:center;justify-content:center;width:100%;height:228px;margin:0 0 9px;border:0;border-radius:0;overflow:hidden;background:transparent url('__WQ_TEX_NOTE__') center/100% 100% no-repeat;box-shadow:none}\n.wq-portrait.wq-has-pic{border:2px solid rgba(255,210,130,.58);border-radius:13px;background:#211226;box-shadow:0 0 0 2px #3e213d,0 5px 16px rgba(0,0,0,.35)}\n.wq-portrait.wq-has-pic img{display:block;width:100%;height:100%;object-fit:cover}\n.wq-portrait.wq-has-pic::after{content:'';position:absolute;left:0;right:0;bottom:0;height:38px;pointer-events:none;background:linear-gradient(to top,rgba(18,8,23,.58),rgba(18,8,23,0))}\n.wq-stamp{position:absolute;left:13px;top:12px;z-index:2;display:inline-block;padding:2px 8px 3px;border-radius:4px;background:#211226;color:#ffe199;font-family:'WQ Bold','Microsoft YaHei',sans-serif;font-size:11px;font-weight:700;line-height:1.45;letter-spacing:.3px;box-shadow:0 1px 0 rgba(0,0,0,.4)}\n.wq-portrait.wq-has-pic .wq-stamp{background:#2a1423;border:1px solid rgba(255,192,102,.66);color:#ffe5a6}\n.wq-fallback{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:5px 48px 10px 42px;text-align:center}\n.wq-sigil{color:#d52c7b;font-family:'WQ Title','STKaiti','KaiTi',serif;font-size:74px;font-weight:400;line-height:1.08;text-shadow:0 2px 0 rgba(121,38,77,.16);background:none;border:0;border-radius:0;box-shadow:none}\n.wq-fallback-cap{margin-top:3px;color:#682d54;font-family:'WQ Bold','Microsoft YaHei',sans-serif;font-size:17px;line-height:1.45;letter-spacing:2px}\n.wq-story{padding-top:2px}\n.wq-source-line{display:flex;align-items:center;margin-bottom:5px}\n.wq-source-note{margin-left:8px;color:#d2b8c9;font-size:11.5px;line-height:1.5;letter-spacing:.2px}\n.wq-story h3{margin:0;color:#ffd76a;font-family:'WQ Title','STKaiti','KaiTi','Microsoft YaHei',sans-serif;font-size:32px;font-weight:400;line-height:1.25;letter-spacing:1.2px;text-shadow:0 2px 0 rgba(49,16,35,.92)}\n.wq-when{display:flex;align-items:center;margin:3px 0 5px;color:#e9c98f;font-size:11.5px;line-height:1.55;letter-spacing:.2px}\n.wq-when-mark{margin-right:7px;color:#ff8acb;font-size:15px;line-height:1}\n.wq-desc{margin:0;color:#f5e2ee;font-family:'WQ Body','Microsoft YaHei',sans-serif;font-size:13px;font-weight:400;line-height:1.78;letter-spacing:.1px}\n.wq-filebox{margin-top:9px;padding:8px 0 1px;border-top:1px dashed rgba(255,190,0,.37)}\n.wq-mini-label{margin-bottom:2px;color:#ff8dcc;font-family:'WQ Bold','Microsoft YaHei',sans-serif;font-size:11px;font-weight:400;line-height:1.6;letter-spacing:.9px}\n.wq-file{display:flex;align-items:baseline;color:#fff2e3;font-size:12px;line-height:1.8}\n.wq-file-name{flex:none;color:#ffefd9;font-family:Consolas,'WQ Body','Microsoft YaHei',monospace;font-size:12px;letter-spacing:.05px}\n.wq-dots{flex:1 1 auto;margin:0 8px;border-bottom:1px dotted rgba(255,221,170,.43);transform:translateY(-3px)}\n.wq-file-size{flex:none;color:#d8bdcc;font-size:11.5px}\n.wq-integrity{display:flex;align-items:center;margin-top:7px;color:#7ce2d9;font-size:11.5px;line-height:1.6;letter-spacing:.1px}\n.wq-integrity-mark{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;margin-right:5px;color:#74ddd4;font-family:'WQ Bold','Microsoft YaHei',sans-serif;font-size:15px;font-weight:700}\n.wq-actions{margin-top:10px}\n/* buttons: pink-outline default, gold-fill primary, white-outline secondary */\n.wq-btn{display:inline-flex;align-items:center;justify-content:center;min-height:43px;padding:8px 27px 9px;border:0;border-radius:0;background:transparent url('__WQ_TEX_PILL_PINK__') center/100% 100% no-repeat;background-color:#1a1021;color:#ffe5ee;font-family:'WQ Bold','Microsoft YaHei',sans-serif;font-size:13px;font-weight:700;line-height:1.35;letter-spacing:.45px;white-space:nowrap;box-shadow:none;text-shadow:none;transition:filter .12s ease,transform .12s ease}\n.wq-btn:hover{filter:brightness(1.17);transform:translateY(-1px)}\n.wq-btn:active{transform:translateY(1px)}\n.wq-restore,.wq-btn.wq-primary{min-width:137px;background-image:url('__WQ_TEX_PILL_GOLD_FILL__');color:#281421;font-size:14px;letter-spacing:.7px}\n.wq-btn-ghost,.wq-confirm-no{background-image:url('__WQ_TEX_PILL_WHITE__');color:#fff0e2;margin-left:9px}\n.wq-btn.wq-danger,.wq-confirm-yes{background-image:url('__WQ_TEX_PILL_GOLD_FILL__');color:#281421}\n.wq-btn.wq-disabled,.wq-btn:disabled{background-image:url('__WQ_TEX_PILL_WHITE__');color:#a28e9e;opacity:.58;cursor:default;filter:none;transform:none}\n.wq-hintline{margin:6px 0 0 2px;color:#c3a8bc;font-size:11px;line-height:1.55;letter-spacing:.1px}\n/* confirmation is a native pink-outline card */\n.wq-confirm{margin-top:7px;padding:14px 21px 16px;border:0;border-radius:0;background:transparent url('__WQ_TEX_CARD_PINK__') center/100% 100% no-repeat;background-color:#170f1e;color:#ffeff2;box-shadow:none}\n.wq-confirm-title{color:#ffd0e6;font-family:'WQ Title','STKaiti','KaiTi',serif;font-size:22px;line-height:1.35;letter-spacing:1px}\n.wq-confirm-text{margin:3px 0 10px;color:#f5dce8;font-size:12px;line-height:1.72}\n.wq-confirm .wq-btn{min-height:38px;padding:6px 21px 7px;font-size:12.5px}\n.wq-confirm .wq-confirm-yes{min-width:170px}\n.wq-confirm .wq-confirm-no{min-width:74px}\n/* empty journal, printed on the game's own cards */\n.wq-guide{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100%;padding:22px 28px 24px;text-align:center}\n.wq-guide-sigil{display:flex;align-items:center;justify-content:center;width:104px;height:104px;margin-bottom:12px;border:0;border-radius:0;background:transparent url('__WQ_TEX_CARD_PINK__') center/100% 100% no-repeat;color:#ffd66e;font-family:'WQ Title','STKaiti','KaiTi',serif;font-size:55px;line-height:1;text-shadow:0 3px 0 #4a1934;transform:rotate(-3deg);box-shadow:none}\n.wq-guide h3{margin:0;color:#ffe2a0;font-family:'WQ Title','STKaiti','KaiTi','Microsoft YaHei',sans-serif;font-size:32px;font-weight:400;line-height:1.3;letter-spacing:2px;text-shadow:0 2px 0 rgba(34,12,27,.9)}\n.wq-guide-lead{max-width:440px;margin:6px 0 15px;color:#edd4e0;font-size:12.5px;line-height:1.75}\n.wq-steps{width:408px;max-width:100%;margin:0;padding:0;list-style:none;text-align:left}\n.wq-steps li{display:flex;align-items:center;min-height:46px;margin:0 0 9px;padding:7px 21px 8px 19px;border:0;border-radius:0;background:transparent url('__WQ_TEX_CARD_GREY__') center/100% 100% no-repeat;color:#ffeedf;font-size:12.5px;line-height:1.55}\n.wq-step-no{flex:none;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;margin-right:8px;color:#ffd05a;font-family:'WQ Title','STKaiti','KaiTi',serif;font-size:21px;line-height:1}\n/* footer stays on the dark inner panel */\n.wq-foot{flex:none;display:flex;align-items:center;justify-content:space-between;padding:8px 47px 10px 51px;border-top:1px solid rgba(255,190,0,.21);color:#d8b6c8;font-size:10.5px;line-height:1.55;letter-spacing:.3px}\n.wq-foot-right{display:flex;align-items:center;white-space:nowrap}\n.wq-kbd{display:inline-block;margin:0 5px 0 11px;padding:0 6px 1px;border:1px solid rgba(255,189,0,.52);border-radius:4px;background:rgba(15,8,21,.65);color:#ffe2a0;font-family:Consolas,'WQ Body','Microsoft YaHei',monospace;font-size:10px;line-height:1.55;box-shadow:none}\n.wq-kbd:first-child{margin-left:0}\n.wq-foot-right > span:last-child{margin-left:14px;color:#ff83bf;font-family:Consolas,'WQ Body','Microsoft YaHei',monospace;font-size:10px;letter-spacing:.3px}\n@media (max-width:860px){.wq-book{max-width:calc(100vw - 64px);max-height:calc(100vh - 82px)}.wq-head{padding:18px 32px 11px 36px}.wq-notices{padding:9px 32px 0 36px}.wq-main{display:block;overflow-y:auto;padding:10px 32px 7px 36px}.wq-ledger{width:100%;flex:none;padding-right:0;padding-bottom:12px;border-right:0;border-bottom:1px solid rgba(255,190,0,.22)}.wq-list{max-height:250px;overflow-y:auto}.wq-viewer{overflow:visible;padding:14px 2px 4px 0}.wq-foot{padding:8px 31px 10px 35px}.wq-local{display:none}.wq-foot-right{margin-left:auto}.wq-portrait{height:190px}}\n@media (max-height:790px){.wq-head{padding-top:15px;padding-bottom:9px}.wq-main{padding-top:8px}.wq-foot{padding-top:6px;padding-bottom:6px}.wq-portrait{height:190px}}\n@media (prefers-reduced-motion:reduce){.wq-book,.wq-btn,.wq-slip,.wq-launch{animation:none;transition:none}}\n";

  var GLYPHS = { teal: '忆', crimson: '存', gold: '签', ash: '守', old: '旧', broken: '!' };
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function validDate(d) { return d && typeof d.getTime === 'function' && !isNaN(d.getTime()); }
  function fullDate(d) {
    if (!validDate(d)) return '时间未知';
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日  ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  function shortDate(d) {
    if (!validDate(d)) return '时间未知';
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + '  ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  function describe(b) {
    var m = b.manifest || {}, origin = m.origin, slot = m.details && m.details.slot != null ? String(m.details.slot) : '';
    if (m.kind === 'manual') return { tone: 'gold', badge: '手动', title: '手动留存', glyph: '签', lead: '留在书页上的一刻', desc: '你点下「立即留存」时，原生存档文件的直接副本。它不会让游戏写入，也不会改变当前进度。' };
    if (m.kind === 'pre-restore') return { tone: 'ash', badge: '保全', title: '恢复前保全', glyph: '守', lead: '回头之前，先把此刻收好', desc: '准备恢复另一份快照之前，自动保全的当时进度。它不会参与自动清理，需要时也可以再从这里恢复。' };
    if (m.kind === 'auto' && origin === 'native-slot') return { tone: 'crimson', badge: '原生 · 槽位' + (slot ? ' ' + slot : ''), title: '原生槽位保存', glyph: '存', lead: '你亲手写下的这一页', desc: '游戏报告槽位' + (slot ? ' ' + slot + ' ' : '') + '原生保存成功后，才自动留下的原始文件副本。有缩略图时，展示的是游戏为该槽位生成的原生卡片画面。' };
    if (m.kind === 'auto' && origin === 'native-progress') return { tone: 'teal', badge: '原生进度', title: '原生进度保存', glyph: '忆', lead: '旅途自己停笔的一刻', desc: '游戏报告原生进度保存成功后，才自动留下的原始文件副本。不是定时截图，也不是文件变化监控；游戏没写完，这里就不会翻页。' };
    if (m.kind === 'auto') return { tone: 'old', badge: origin === 'legacy-poll' || !origin ? '旧版自动' : '自动', title: origin === 'legacy-poll' || !origin ? '旧版自动快照' : '自动快照', glyph: '旧', lead: '来自旧版手札的页签', desc: origin === 'legacy-poll' || !origin ? 'v0.1 在检测到文件变化后留下的快照。它仍可正常查看、恢复或手动清理以外的保留；新版本不再使用定时巡检。' : '由较早版本自动留下的原始文件副本，仍可正常查看与恢复。' };
    return { tone: 'old', badge: '快照', title: '时间快照', glyph: '页', lead: '被记住的一刻', desc: '一份保存在本机的原始存档副本。' };
  }
  var TRANSPARENT_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
  var STYLE_TOKENS = [
    ['__WQ_TEX_GEAR__', 'texture', 'gear'], ['__WQ_TEX_GEAR_HOVER__', 'texture', 'gearHover'],
    ['__WQ_TEX_CHECK_OFF__', 'texture', 'checkOff'], ['__WQ_TEX_CHECK_ON__', 'texture', 'checkOn'],
    ['__WQ_TEX_PILL_PINK__', 'texture', 'pillPink'], ['__WQ_TEX_PILL_WHITE__', 'texture', 'pillWhite'], ['__WQ_TEX_PILL_WHITE_FILL__', 'texture', 'pillWhiteFill'],
    ['__WQ_TEX_PILL_GOLD__', 'texture', 'pillGold'], ['__WQ_TEX_PILL_GOLD_FILL__', 'texture', 'pillGoldFill'],
    ['__WQ_TEX_CARD_PINK__', 'texture', 'cardPink'], ['__WQ_TEX_CARD_GREY__', 'texture', 'cardGrey'], ['__WQ_TEX_CARD_WHITE__', 'texture', 'cardWhite'],
    ['__WQ_TEX_NOTE__', 'texture', 'note'], ['__WQ_TEX_GOO__', 'texture', 'gooFrame'], ['__WQ_TEX_SHADOW__', 'texture', 'shadow'],
    ['__WQ_FONT_TITLE__', 'font', 'title'], ['__WQ_FONT_BOLD__', 'font', 'bold'], ['__WQ_FONT_BODY__', 'font', 'body']
  ];
  function createUI(ctx) {
    var doc = ctx && ctx.env && ctx.env.document, runtime = ctx.runtime, state = ctx.state;
    var nativeArt = ctx.nativeArt || null;
    if (!doc || !runtime || !state) throw new Error('WitchQoL UI 缺少运行环境');
    var host = null, styleEl = null, launch = null, backdrop = null, book = null, destroyed = false;
    var selectedId = null, previews = Object.create(null), drag = null, suppressClick = false;
    var confirmDeleteId = null, labelDraft = '';
    var EXTRA_CSS = '.wq-name-input{width:118px;height:30px;padding:0 8px;border:1px solid rgba(255,255,255,.25);border-radius:8px;background:rgba(20,10,22,.7);color:#fff1df;font:inherit;font-size:12px;outline:none}' +
      '.wq-name-input:focus,.wq-keep-input:focus{border-color:#ffbe00}' +
      '.wq-keep-input{width:56px;height:28px;padding:0 6px;border:1px solid rgba(255,255,255,.25);border-radius:8px;background:rgba(20,10,22,.7);color:#fff1df;font:inherit;font-size:12px;outline:none}' +
      '.wq-keep-apply{height:28px;padding:0 10px;border:1px solid rgba(255,255,255,.3);border-radius:8px;background:rgba(255,255,255,.08);color:#fff1df;font:inherit;font-size:12px;cursor:pointer}' +
      '.wq-keep-apply:hover{background:rgba(255,95,162,.25)}' +
      '.wq-del{height:30px;padding:0 10px;border:1px solid rgba(255,120,120,.45);border-radius:8px;background:rgba(80,20,30,.35);color:#ffd9d9;font:inherit;font-size:12px;cursor:pointer}' +
      '.wq-del:hover{background:rgba(120,30,40,.6)}' +
      '.wq-del-confirm{border-color:#ff5b5b;background:rgba(150,30,30,.65);color:#fff}' +
      '.wq-del-invalid{position:absolute;right:8px;top:8px;height:24px;padding:0 8px;border:1px solid rgba(255,120,120,.45);border-radius:7px;background:rgba(80,20,30,.5);color:#ffd9d9;font:inherit;font-size:11px;cursor:pointer}' +
      '.wq-del-invalid-confirm{border-color:#ff5b5b;background:rgba(150,30,30,.75);color:#fff}' +
      '.wq-slip{position:relative}';
    var stopEvents = ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'wheel', 'touchstart', 'touchend', 'contextmenu', 'keydown', 'keypress', 'keyup'];
    function el(tag, cls, text) { var n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
    function add(parent, child) { parent.appendChild(child); return child; }
    function make(tag, cls, text, parent) { return add(parent, el(tag, cls, text)); }
    function button(cls, text, action, title) { var b = el('button', cls, text); b.type = 'button'; if (title) b.title = title; b.addEventListener('click', function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); if (ev && ev.preventDefault) ev.preventDefault(); if (!b.disabled) action(ev); }); return b; }
    function stop(ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); }
    // Skin textures and fonts are supplied at runtime by native-art.js from the local game. Missing files never stop the journal from opening.
    function themedCSS() {
      var css = CSS;
      for (var i = 0; i < STYLE_TOKENS.length; i++) {
        var t = STYLE_TOKENS[i], value = null;
        try { if (nativeArt && typeof nativeArt[t[1]] === 'function') value = nativeArt[t[1]](t[2]); } catch (_) { value = null; }
        if (typeof value !== 'string' || !value) value = t[1] === 'font' ? 'data:font/ttf;base64,AA==' : TRANSPARENT_PIXEL;
        css = css.split(t[0]).join(value);
      }
      return css;
    }
    function isoDate(iso) { try { var d = ctx.isoToLocal ? ctx.isoToLocal(iso) : new Date(iso); return validDate(d) ? d : null; } catch (_) { return null; } }
    function previewOf(b) {
      if (!b || !b.valid || !b.manifest || !b.manifest.details || b.manifest.details.preview !== true) return null;
      if (Object.prototype.hasOwnProperty.call(previews, b.id)) return previews[b.id] || null;
      var s = null;
      try { if (typeof runtime.getSnapshotPreview === 'function') s = runtime.getSnapshotPreview(b.id); } catch (_) { s = null; }
      previews[b.id] = typeof s === 'string' ? s : null; return previews[b.id];
    }
    function launcherMode() { var m = state.settings && state.settings.launcher && state.settings.launcher.mode; return m === 'full' || m === 'hidden' ? m : 'compact'; }
    function viewportSize() {
      var w = Number(ctx.env && ctx.env.innerWidth), h = Number(ctx.env && ctx.env.innerHeight);
      if (!(w > 0) && doc.documentElement) w = Number(doc.documentElement.clientWidth) || 0;
      if (!(h > 0) && doc.documentElement) h = Number(doc.documentElement.clientHeight) || 0;
      return { w: w > 0 ? w : 1600, h: h > 0 ? h : 900 };
    }
    // Stored coordinates are the top-left of the gear. A fresh install docks
    // the compact gear midway down the right edge instead of covering the
    // game's own bottom-right controls. User-dragged positions are clamped to
    // the current viewport without overwriting the saved position.
    function launcherPosition(compact) {
      var vp = viewportSize(), w = compact ? 56 : (Number(launch && launch.offsetWidth) || 174), h = 56;
      var l = (state.settings && state.settings.launcher) || {};
      var x = typeof l.x === 'number' && isFinite(l.x) ? l.x : vp.w - w - (compact ? 14 : 20);
      var y = typeof l.y === 'number' && isFinite(l.y) ? l.y : Math.round((vp.h - h) / 2);
      x = Math.round(Math.max(4, Math.min(x, Math.max(4, vp.w - w - 4))));
      y = Math.round(Math.max(4, Math.min(y, Math.max(4, vp.h - h - 4))));
      return { x: x, y: y, w: w, h: h };
    }
    function onDragStart(ev) {
      if (destroyed || !ev || Number(ev.button || 0) !== 0 || launcherMode() === 'hidden') return;
      suppressClick = false;
      var mode = launcherMode(), pos = launcherPosition(mode === 'compact');
      drag = { startX: Number(ev.clientX) || 0, startY: Number(ev.clientY) || 0, origX: pos.x, origY: pos.y, w: pos.w, h: pos.h, lastX: pos.x, lastY: pos.y, moved: false };
      if (ev.preventDefault) ev.preventDefault();
    }
    function onDragMove(ev) {
      if (destroyed || !drag || !launch || !ev) return;
      var dx = (Number(ev.clientX) || 0) - drag.startX, dy = (Number(ev.clientY) || 0) - drag.startY;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
      if (!drag.moved) { drag.moved = true; suppressClick = true; launch.className = 'wq-launch ' + (launcherMode() === 'compact' ? 'wq-launch-compact' : 'wq-launch-full') + ' wq-dragging'; }
      var vp = viewportSize();
      var x = Math.round(Math.max(4, Math.min(drag.origX + dx, Math.max(4, vp.w - drag.w - 4))));
      var y = Math.round(Math.max(4, Math.min(drag.origY + dy, Math.max(4, vp.h - drag.h - 4))));
      drag.lastX = x; drag.lastY = y; launch.style.left = x + 'px'; launch.style.top = y + 'px';
      if (ev.preventDefault) ev.preventDefault();
    }
    function onDragEnd(ev) {
      if (!drag) return;
      var d = drag; drag = null;
      if (!d.moved) return;
      if (ev && ev.preventDefault) ev.preventDefault();
      var saved = false;
      if (launch) launch.className = 'wq-launch ' + (launcherMode() === 'compact' ? 'wq-launch-compact' : 'wq-launch-full');
      try { if (typeof runtime.setLauncherPosition === 'function') saved = runtime.setLauncherPosition(d.lastX, d.lastY) !== false; } catch (_) { saved = false; }
      if (!saved) render();
    }
    function selectSnapshot(id) {
      if (state.pending) return;
      if (confirmDeleteId && confirmDeleteId !== id) confirmDeleteId = null;
      if (state.confirmId && state.confirmId !== id && typeof runtime.dismissConfirm === 'function') runtime.dismissConfirm();
      selectedId = id; render();
    }
    function labelOf(b) {
      var d = b && b.manifest && b.manifest.details;
      return d && typeof d.label === 'string' && d.label ? d.label : '';
    }
    function titleOf(b, info) {
      var l = labelOf(b);
      return l ? (info.title + ' · ' + l) : info.title;
    }
    function onLaunch() { if (destroyed) return; if (suppressClick) { suppressClick = false; return; } state.open = true; render(); }
    function close() { state.open = false; render(); }
    function onKey(ev) {
      if (destroyed || !ev) return;
      var k = ev.key, c = ev.keyCode;
      if ((k === 'F8' || c === 119) && !ev.ctrlKey && !ev.altKey && !ev.metaKey) { if (ev.preventDefault) ev.preventDefault(); state.open = !state.open; render(); return; }
      if ((k === 'Escape' || k === 'Esc' || c === 27) && state.open) { if (ev.preventDefault) ev.preventDefault(); close(); }
    }
    function header(parent) {
      var h = make('header', 'wq-head', null, parent);
      var tb = make('div', 'wq-title-block', null, h);
      make('div', 'wq-overline', 'WITCHQOL  ·  原生存档随行手札', tb);
      var hr = make('div', 'wq-heading', null, tb);
      make('h1', '', '时光手札', hr); make('span', 'wq-seal', '回溯', hr);
      make('div', 'wq-sub', '魔女走过的路，都值得被好好记住。', tb);
      // v0.2.2: no tempo selector. Real battles showed no dependable benefit
      // from the former presets, so this space is left to the native game.
      var tools = make('div', 'wq-tools', null, h);
      var x = button('wq-close', '×', close, '合上手札（F8 / Esc）'); x.setAttribute('aria-label', '合上手札'); add(tools, x);
    }
    function note(parent, type, title, detail, actions) {
      var cls = type === 'success' ? 'wq-note-good' : type === 'error' ? 'wq-note-bad' : type === 'warning' ? 'wq-note-amber' : '';
      var n = make('div', 'wq-note ' + cls, null, parent);
      var mark = make('span', 'wq-note-mark', type === 'success' ? '✓' : type === 'error' ? '!' : type === 'warning' ? '!' : '·', n);
      mark.setAttribute('aria-hidden', 'true');
      var body = make('div', 'wq-note-body', null, n);
      make('strong', '', title, body);
      if (detail) make('span', 'wq-note-detail', detail, body);
      if (actions && actions.length) { var box = make('div', 'wq-note-actions', null, n); for (var i = 0; i < actions.length; i++) add(box, actions[i]); }
    }
    function notices(parent) {
      var box = make('div', 'wq-notices', null, parent), bi = state.bootInfo || ctx.bootInfo || null;
      if (state.settingsWarning) note(box, 'warning', '手札的小提醒', state.settingsWarning);
      if (bi && bi.status === 'restored') note(box, 'success', '已从选中的那一页重新出发', '启动前已把快照交还给游戏原生读取 · 恢复了 ' + ((bi.restoredFiles && bi.restoredFiles.length) || 0) + ' 个文件 · 当时的进度已保全为恢复前快照。');
      else if (bi && bi.status === 'legacy-deferred') note(box, 'info', '旧版排队的回档没有执行', 'v0.1 的请求已原样保存在 ' + bi.file + '，当前存档没有被它改动。请看下面的快照，再决定是否回到某一页。');
      else if (bi && bi.status === 'error') {
        note(box, 'error', bi.needsRetry ? '这次恢复没有完成，可以重试或取消' : '这次恢复没有执行', (bi.message || '未知错误') + (bi.needsRetry ? ' 当前文件可能已部分替换；下次启动会沿用同一份恢复前保全重试。' : ' 原存档没有被这项请求改动。'));
      }
      if (state.message && state.message.text) { var mt = state.message.type; note(box, mt === 'success' ? 'success' : mt === 'error' ? 'error' : mt === 'warning' ? 'warning' : 'info', state.message.text); }
      if (state.pending) {
        var applying = state.pending.state === 'applying' || !!(bi && bi.needsRetry);
        var cancel = button('wq-btn wq-btn-ghost wq-cancel', applying ? '取消重试' : '取消排队', function () { runtime.cancelRestore(); }, '不改动当前存档'); cancel.className += ' wq-btn-ghost'; // keep button compact, ghost paper style below
        cancel.className = 'wq-btn wq-cancel';
        note(box, 'warning', applying ? '恢复正等待下一次重试' : '有一页，正等着下一次启程', applying ? '上次尚未完成；当前存档可能已部分更新。重新启动会先保全，再继续同一份恢复。' : '已记下想回去的那一页；正在交给游戏自动重新载入。若没有反应，请正常退出并重新启动游戏，才会开始恢复。', [cancel]);
      }
    }
    function watchTitle(status, s) {
      if (!s) return ['尚未开始聆听', '等待游戏载入'];
      if (!state.settings.autoBackup) return ['自动记页正在小憩', '已留下的页仍在，手动留存照常可用。'];
      var st = s.status;
      if (st === 'ready') return ['正在聆听原生保存', '游戏报告保存成功 → 自动记下一页'];
      if (st === 'waiting-native') return ['等待游戏的原生保存', '找到保存方法后会自动连接，不巡检存档文件。'];
      if (st === 'saving') return ['正在记下这一刻…', '游戏已报告成功，正在另存原始文件。'];
      if (st === 'created') return ['刚刚记下新的一页', s.origin === 'native-slot' ? '来源：原生槽位保存' : '来源：原生进度保存'];
      if (st === 'unchanged') return ['和上一页内容相同', '没有重复记页，原存档未变。'];
      if (st === 'busy') return ['这次未来得及另存', '保存刚结束时文件仍被占用；游戏存档本身正常。'];
      if (st === 'error') return ['另存快照时遇到了问题', (s.message || '请查看运行日志') + ' 游戏存档不受影响。'];
      return ['静候下一次原生保存', '不按秒巡检，不在后台偷偷翻页。'];
    }
    function ledger(parent) {
      var col = make('section', 'wq-ledger', null, parent);
      var hd = make('div', 'wq-ledger-hd', null, col);
      make('div', 'wq-kicker', 'MEMORY BOOKMARKS', hd);
      var tr = make('div', 'wq-ledger-title', null, hd);
      var nValid = 0; for (var k = 0; k < state.backups.length; k++) if (state.backups[k].valid) nValid++;
      make('h2', '', '记忆书签', tr); make('span', 'wq-count', '共 ' + nValid + ' 页', tr);
      var acts = make('div', 'wq-ledger-acts', null, tr);
      var refresh = button('wq-icon-btn', '↻', function () { runtime.refreshBackups(true); render(); }, '刷新快照列表'); refresh.setAttribute('aria-label', '刷新快照列表'); add(acts, refresh);
      var nameInput = el('input', 'wq-name-input'); nameInput.type = 'text'; nameInput.maxLength = 40; nameInput.placeholder = '名字（可留空）'; nameInput.value = labelDraft; nameInput.setAttribute('aria-label', '手动快照名字'); nameInput.addEventListener('input', function () { labelDraft = nameInput.value; }); add(acts, nameInput);
      add(acts, button('wq-mini-primary', '＋ 立即留存', function () { var v = labelDraft; var made = runtime.backupNow(v); if (made) labelDraft = ''; render(); }, '直接留存当前原生文件为手动快照（可带名字），不触发游戏保存'));
      var s = state.monitorStatus || null, wt = watchTitle(null, s);
      var watch = make('div', 'wq-watch wq-w-' + (state.settings.autoBackup && s && s.status ? String(s.status) : 'off'), null, col);
      var dot = make('span', 'wq-watch-dot', '', watch); dot.setAttribute('aria-hidden', 'true');
      var wb = make('div', 'wq-watch-body', null, watch); make('strong', 'wq-watch-title', wt[0], wb); make('span', 'wq-watch-detail', wt[1], wb);
      var prefs = make('div', 'wq-prefs', null, col);
      var p1 = make('div', 'wq-pref', null, prefs); make('span', 'wq-pref-label', '自动记页', p1);
      var sw = button('wq-switch', '', function () { runtime.setAutoBackup(!state.settings.autoBackup); }, '只在游戏原生保存成功后自动留存快照'); sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', state.settings.autoBackup ? 'true' : 'false'); sw.setAttribute('aria-label', '原生保存后自动记页'); add(sw, el('span', 'wq-knob'));
      add(p1, sw);
      var p2 = make('div', 'wq-pref', null, prefs); make('span', 'wq-pref-label', '自动页保留', p2);
      var keeps = [5, 10, 20]; for (var j = 0; j < keeps.length; j++) { (function (v) { var b = button('wq-keep wq-keep-num' + (state.settings.autoKeep === v ? ' wq-on' : ''), String(v), function () { runtime.setAutoKeep(v); }, '每类自动快照最多保留 ' + v + ' 份'); b.setAttribute('aria-pressed', state.settings.autoKeep === v ? 'true' : 'false'); add(p2, b); })(keeps[j]); }
      var keepInput = el('input', 'wq-keep-input'); keepInput.type = 'number'; keepInput.min = '1'; keepInput.max = '100'; keepInput.step = '1'; keepInput.value = String(state.settings.autoKeep); keepInput.setAttribute('aria-label', '自定义自动页保留上限（1-100）'); add(p2, keepInput);
      add(p2, button('wq-keep-apply', '应用', function () { var v = parseInt(keepInput.value, 10); runtime.setAutoKeep(v); render(); }, '每类自动快照最多保留 1–100 份，自定义数值立即生效'));
      var p3 = make('div', 'wq-pref wq-pref-launch', null, prefs); make('span', 'wq-pref-label', '悬浮入口', p3);
      var modes = [['full', '完整', '展开为带文字的悬浮入口，按住可拖动'], ['compact', '小图标', '收纳为右侧小齿轮，按住可拖动'], ['hidden', '隐藏', '隐藏悬浮入口；按 F8 仍可随时打开手札']];
      for (var mi = 0; mi < modes.length; mi++) { (function (mo) { var mb = button('wq-keep wq-launch-mode' + (launcherMode() === mo[0] ? ' wq-on' : ''), mo[1], function () { runtime.setLauncherMode(mo[0]); }, mo[2]); mb.setAttribute('aria-pressed', launcherMode() === mo[0] ? 'true' : 'false'); add(p3, mb); })(modes[mi]); }
      var list = make('div', 'wq-list', null, col); list.setAttribute('role', 'list');
      if (!state.backups.length) {
        var e = make('div', 'wq-list-empty', '书签还是空白的。', list); make('small', '', '在游戏里完成一次保存，这里便会多一页。也可以点「立即留存」。', e);
        return col;
      }
      for (var i = 0; i < state.backups.length; i++) {
        (function (b) {
          var info = b.valid ? describe(b) : { tone: 'broken', badge: '不可用', title: '无法读取的快照', glyph: '!', desc: '' };
          var card = make('div', 'wq-slip wq-kind-' + info.tone + (b.valid && b.id === selectedId ? ' wq-selected' : '') + (b.valid ? '' : ' wq-broken'), null, list);
          card.setAttribute('role', 'listitem');
          if (b.valid) {
            card.setAttribute('data-id', b.id); card.setAttribute('tabindex', '0'); card.setAttribute('aria-label', info.title + '，' + shortDate(isoDate(b.manifest.createdAt)) + '，按回车查看');
            card.addEventListener('click', function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); selectSnapshot(b.id); });
            card.addEventListener('keydown', function (ev) { if (ev && (ev.key === 'Enter' || ev.key === ' ' || ev.keyCode === 13 || ev.keyCode === 32)) { if (ev.preventDefault) ev.preventDefault(); if (ev.stopPropagation) ev.stopPropagation(); selectSnapshot(b.id); } });
          }
          var th = make('div', 'wq-slip-thumb wq-k-' + info.tone, null, card), pv = b.valid ? previewOf(b) : null;
          if (pv) {
            var img = make('img', '', null, th); img.src = pv; img.alt = '该次原生槽位保存的缩略图'; img.draggable = false;
            img.addEventListener('error', function () { if (destroyed || img.parentNode !== th || img.style.display === 'none') return; img.style.display = 'none'; var glyph = make('span', 'wq-thumb-glyph', info.glyph, th); glyph.setAttribute('aria-hidden', 'true'); });
          }
          else { var glyph = make('span', 'wq-thumb-glyph', info.glyph, th); glyph.setAttribute('aria-hidden', 'true'); }
          var si = make('div', 'wq-slip-info', null, card), top = make('div', 'wq-slip-top', null, si);
          make('span', 'wq-badge', info.badge, top); make('span', 'wq-slip-title', titleOf(b, info), top);
          if (b.valid) {
            var d = isoDate(b.manifest.createdAt);
            var tm = make('time', 'wq-slip-date', shortDate(d), si); if (d) tm.setAttribute('datetime', b.manifest.createdAt);
            var files = b.manifest.files || [], total = 0; for (var q = 0; q < files.length; q++) total += files[q].size || 0;
            make('div', 'wq-slip-meta', files.length + ' 个原始文件  ·  ' + ctx.formatBytes(total), si);
          } else {
            make('div', 'wq-slip-date', '这份记录没有通过完整性检查', si); make('div', 'wq-slip-meta', b.error || b.code || '内容已变化或缺失，不会用于恢复', si);
            var dl = button('wq-del-invalid' + (confirmDeleteId === b.id ? ' wq-del-invalid-confirm' : ''), confirmDeleteId === b.id ? '确认删除' : '删除', function (ev) {
              if (ev && ev.stopPropagation) ev.stopPropagation();
              if (confirmDeleteId !== b.id) { confirmDeleteId = b.id; render(); return; }
              confirmDeleteId = null; runtime.deleteBackup(b.id); render();
            }, '删除这份无法读取的快照（不影响其它快照与当前存档）');
            add(card, dl);
          }
        })(state.backups[i]);
      }
      return col;
    }
    function detail(parent, b) {
      var m = b.manifest, info = describe(b), box = make('div', 'wq-detail', null, parent);
      var d = isoDate(m.createdAt), pv = previewOf(b);
      var hero = make('div', 'wq-portrait wq-k-' + info.tone + (pv ? ' wq-has-pic' : ''), null, box);
      if (pv) {
        var im = make('img', '', null, hero); im.src = pv; im.alt = '游戏为该次原生槽位保存生成的原生缩略图'; im.draggable = false;
        im.addEventListener('error', function () {
          if (destroyed || im.parentNode !== hero || hero.getAttribute('data-preview-fallback') === 'true') return;
          im.style.display = 'none'; hero.className = 'wq-portrait wq-k-' + info.tone; hero.setAttribute('data-preview-fallback', 'true');
          var fb = make('div', 'wq-fallback', null, hero), sg = make('div', 'wq-sigil', info.glyph, fb); sg.setAttribute('aria-hidden', 'true'); make('div', 'wq-fallback-cap', info.lead, fb);
          if (sourceNote) sourceNote.textContent = '缩略图无法显示 · 原始文件副本仍完好';
        });
      }
      else { var fb = make('div', 'wq-fallback', null, hero), sg = make('div', 'wq-sigil', info.glyph, fb); sg.setAttribute('aria-hidden', 'true'); make('div', 'wq-fallback-cap', info.lead, fb); }
      make('div', 'wq-stamp', info.badge, hero);
      var story = make('div', 'wq-story', null, box);
      var source = make('div', 'wq-source-line', null, story); make('span', 'wq-badge', info.badge, source); var sourceNote = make('span', 'wq-source-note', pv ? '游戏原生卡片画面 · 已封存' : '原始文件副本 · 本机留存', source);
      make('h3', '', titleOf(b, info), story);
      var when = make('div', 'wq-when', null, story); var wm = make('span', 'wq-when-mark', '◷', when); wm.setAttribute('aria-hidden', 'true'); var tt = make('time', '', fullDate(d), when); if (d) tt.setAttribute('datetime', m.createdAt);
      make('p', 'wq-desc', info.desc, story);
      var filesBox = make('div', 'wq-filebox', null, story); make('div', 'wq-mini-label', '这一页封存了', filesBox);
      var files = m.files || []; for (var i = 0; i < files.length; i++) { var row = make('div', 'wq-file', null, filesBox); make('span', 'wq-file-name', files[i].name, row); make('span', 'wq-dots', '', row); make('span', 'wq-file-size', ctx.formatBytes(files[i].size || 0), row); }
      var integ = make('div', 'wq-integrity', null, story); make('span', 'wq-integrity-mark', '✓', integ); make('span', '', '文件完整性已核对 · SHA-256 校验通过', integ);
      var actions = make('div', 'wq-actions', null, story);
      if (state.pending) {
        var dis = button('wq-btn wq-disabled', '已有一页等待恢复', function () {}, '请先处理上方排队中的恢复请求'); dis.disabled = true; dis.setAttribute('aria-disabled', 'true'); add(actions, dis);
        make('div', 'wq-hintline', '可先取消上方请求，再选择其他页。', story);
      } else {
        add(actions, button('wq-btn wq-restore', '立即读档', function () { runtime.confirmRestore(b.id); }, '立刻恢复这份快照：先保全当前文件，自动重新载入并直接进入该存档时刻'));
        make('div', 'wq-hintline', '点一下即恢复 · 原始字节原样保存 · 自动重新载入并继续进入当时进度 · 恢复前先保全当前文件', story);
      }
      (function () {
        var locked = !!(state.pending && (state.pending.backupId === b.id || state.pending.preRestoreId === b.id));
        var del = button('wq-btn wq-del' + (confirmDeleteId === b.id ? ' wq-del-confirm' : ''), confirmDeleteId === b.id ? '确认删除' : '删除快照', function () {
          if (locked) return;
          if (confirmDeleteId !== b.id) { confirmDeleteId = b.id; render(); return; }
          confirmDeleteId = null; runtime.deleteBackup(b.id); render();
        }, locked ? '该快照正被待恢复流程引用，暂不能删除' : '删除这份快照；再次点击确认（不影响游戏当前存档）');
        if (locked) { del.disabled = true; del.className += ' wq-disabled'; del.setAttribute('aria-disabled', 'true'); }
        add(actions, del);
      })();
    }
    function guide(parent) {
      var g = make('div', 'wq-guide', null, parent); make('div', 'wq-guide-sigil', '札', g);
      make('h3', '', '这一页，还空着', g); make('p', 'wq-guide-lead', '不按秒存档，也不偷偷巡检。只有真正值得记住的时刻，才会被轻轻夹进手札。', g);
      var ol = make('ol', 'wq-steps', null, g), steps = ['在游戏里正常保存进度，或让旅程自然写入。', '游戏亲口说「保存成功」后，这里自动多一页。', '想回去时先选一页。确认后游戏会自动重新载入，由原生读取。']; for (var i = 0; i < steps.length; i++) { var li = make('li', '', null, ol); make('span', 'wq-step-no', String(i + 1), li); make('span', '', steps[i], li); }
      return g;
    }
    function main(parent) {
      var body = make('div', 'wq-main', null, parent); ledger(body);
      var view = make('section', 'wq-viewer', null, body); view.setAttribute('aria-label', '快照详情');
      var chosen = null; for (var i = 0; i < state.backups.length; i++) if (state.backups[i].valid && state.backups[i].id === selectedId) chosen = state.backups[i];
      if (chosen) detail(view, chosen); else guide(view);
    }
    function footer(parent) {
      var f = make('footer', 'wq-foot', null, parent); make('span', 'wq-local', '只留在这台电脑 · 不上传 · 不解析、不改写存档密文', f);
      var r = make('span', 'wq-foot-right', '', f); var a = make('span', '', '', r); make('span', 'wq-kbd', 'F8', a); make('span', '', '展开或收起', a); var b = make('span', '', '', r); make('span', 'wq-kbd', 'Esc', b); make('span', '', '合上手札', b); make('span', '', 'WitchQoL v' + ctx.version, r);
    }
    function render() {
      if (destroyed || !host) return;
      var open = !!state.open;
      var mode = launcherMode(), compact = mode === 'compact';
      host.className = 'wq-root' + (open ? ' wq-open' : '');
      backdrop.style.display = open ? 'block' : 'none';
      launch.className = 'wq-launch ' + (compact ? 'wq-launch-compact' : 'wq-launch-full') + (drag && drag.moved ? ' wq-dragging' : '');
      launch.style.display = open || mode === 'hidden' ? 'none' : 'flex';
      var pos = drag && drag.moved ? { x: drag.lastX, y: drag.lastY } : launcherPosition(compact);
      launch.style.left = pos.x + 'px'; launch.style.top = pos.y + 'px';
      launch.title = '打开时光手札（F8）· 按住拖动可换位置'; launch.setAttribute('aria-label', compact ? '打开时光手札，当前为可拖动的小齿轮' : '打开时光手札，按住可拖动');
      if (!open) { book.style.display = 'none'; return; }
      book.style.display = 'flex'; book.textContent = '';
      make('div', 'wq-binding', '', book).setAttribute('aria-hidden', 'true');
      header(book); notices(book);
      var hasValid = false; for (var i = 0; i < state.backups.length; i++) if (state.backups[i].valid) hasValid = true;
      if (selectedId) { var ok = false; for (var j = 0; j < state.backups.length; j++) if (state.backups[j].valid && state.backups[j].id === selectedId) ok = true; if (!ok) selectedId = null; }
      if (confirmDeleteId) { var cdOk = false; for (var cd = 0; cd < state.backups.length; cd++) if (state.backups[cd].id === confirmDeleteId) cdOk = true; if (!cdOk) confirmDeleteId = null; }
      if (!selectedId && hasValid) { for (var k = 0; k < state.backups.length; k++) if (state.backups[k].valid) { selectedId = state.backups[k].id; break; } }
      main(book); footer(book);
    }
    return {
      mount: function () {
        if (destroyed || host) return;
        styleEl = make('style', '', themedCSS() + EXTRA_CSS, doc.head); styleEl.setAttribute('data-witchqol', 'styles');
        host = make('div', 'wq-root', null, doc.body); host.id = 'witchqol-ui'; host.setAttribute('data-version', ctx.version);
        backdrop = make('div', 'wq-backdrop', null, host); backdrop.style.display = 'none'; backdrop.addEventListener('click', function () { close(); });
        book = make('section', 'wq-book', null, host); book.id = 'witchqol-book'; book.style.display = 'none'; book.setAttribute('role', 'dialog'); book.setAttribute('aria-modal', 'true'); book.setAttribute('aria-label', '时光手札 · WitchQoL 原生存档手札（实验性保护）');
        launch = button('wq-launch', '', onLaunch, '打开时光手札（F8）· 按住拖动可换位置'); launch.id = 'witchqol-launch'; launch.setAttribute('aria-haspopup', 'dialog'); launch.setAttribute('aria-label', '打开时光手札'); make('span', 'wq-launch-icon', '✦', launch); make('span', 'wq-launch-label', '时光手札', launch); add(host, launch);
        launch.addEventListener('mousedown', onDragStart);
        for (var i = 0; i < stopEvents.length; i++) host.addEventListener(stopEvents[i], stop);
        doc.addEventListener('keydown', onKey, true); doc.addEventListener('mousemove', onDragMove, true); doc.addEventListener('mouseup', onDragEnd, true); render();
      },
      render: render,
      destroy: function () { if (destroyed) return; destroyed = true; drag = null; suppressClick = false; if (doc) { doc.removeEventListener('keydown', onKey, true); doc.removeEventListener('mousemove', onDragMove, true); doc.removeEventListener('mouseup', onDragEnd, true); } if (host && host.parentNode) host.parentNode.removeChild(host); if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl); host = null; styleEl = null; launch = null; backdrop = null; book = null; }
    };
  }
  return createUI;
}));
    return module.exports;
  }
  function loadRuntime(module, exports, require) {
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
    return module.exports;
  }
  var __core = loadCore({ exports: {} }, {}, nodeRequire);
  var __art = loadNativeArt({ exports: {} }, {}, nodeRequire);
  var __ui = loadUi({ exports: {} }, {}, nodeRequire);
  var __runtime = loadRuntime({ exports: {} }, {}, function (id) {
    if (id === './core.js') return __core;
    if (id === './native-art.js') return __art;
    if (id === './ui.js') return __ui;
    return nodeRequire(id);
  });
  // In NW.js this is window; autoStart uses the real game root from process.cwd().
  if (__runtime && typeof __runtime.autoStart === 'function') __runtime.autoStart();
}(typeof window !== 'undefined' ? window : this));
