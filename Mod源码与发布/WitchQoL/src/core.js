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
