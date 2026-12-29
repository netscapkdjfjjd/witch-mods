(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WitchPaceCore = factory();
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  var VERSION = '0.2.0';
  // Experienced-readiness profiles. Animation scaling applies only to finite, non-looping
  // GCAnimation instances first played during a live battle. Settlement is a separate,
  // exactly owned wait constant. Unknown/foreign values are left untouched.
  var PROFILE_DEFS = {
    native: { label: '原生', avatarScale: 1, settlementScale: 1, animationScale: 1 },
    light: { label: '轻快', avatarScale: 1.5, settlementScale: 0.8, animationScale: 1.5 },
    strong: { label: '明快', avatarScale: 2, settlementScale: 0.5, animationScale: 2.5 }
  };
  var MAX_ANIMATION_FPS = 60;
  var MODE_ORDER = ['native', 'light', 'strong'];
  var NATIVE_SETTLEMENT_MS = 1000;
  function profile(mode) { return PROFILE_DEFS[mode] || PROFILE_DEFS.native; }
  function isMode(value) { return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PROFILE_DEFS, value); }
  function finitePositive(v) { return typeof v === 'number' && isFinite(v) && v > 0; }
  function errorText(error) {
    try { return String(error && error.message !== undefined ? error.message : error); } catch (_) { return 'unprintable error'; }
  }
  function createEngine(options) {
    if (options == null) options = {};
    var root = options.root || {};
    var fs = options.fs || null;
    var path = options.path || null;
    var settingsFile = options.settingsFile || null;
    var logSink = typeof options.log === 'function' ? options.log : function () {};
    var now = typeof options.now === 'function' ? options.now : function () { return Date.now(); };
    var pollMs = finitePositive(options.pollMs) ? options.pollMs : 50;
    var st = {
      mode: 'native', desiredMode: 'native', started: false, disposed: false, faulted: false, timer: null,
      active: false, battleToken: 0, lastLeaveReason: '', settingsWarning: null, lastSettingsWrite: null,
      lastError: null, compatContext: null,
      settlement: { original: null, written: null, yielded: false, skipReason: '', inFlightTarget: null },
      records: [],
      animations: [], animationInstalled: false,
      stats: {
        ticks: 0, battleEpisodes: 0, safeTicks: 0, modeChanges: 0,
        avatarsApplied: 0, avatarsUpdated: 0, avatarsReapplied: 0, avatarsRestored: 0, avatarPartsRestored: 0,
        avatarsYielded: 0, avatarsSkipped: 0, settlementApplied: 0, settlementUpdated: 0, settlementRestored: 0,
        animationsApplied: 0, animationsRestored: 0, animationsForeign: 0, animationsSkipped: 0,
        guardRejected: 0, fieldErrors: 0
      }
    };
    function emit(level, event, data) {
      try { logSink({ level: level, event: event, data: data || {}, time: now() }); } catch (_) {}
    }
    function loadInitialMode() {
      if (options.mode !== undefined) return isMode(options.mode) ? options.mode : 'native';
      if (!fs || !path || !settingsFile) return 'native';
      try {
        if (!fs.existsSync(settingsFile)) return 'native';
        var raw = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
        if (!raw || raw.version !== 1 || !isMode(raw.mode)) {
          st.settingsWarning = '设置文件格式无效，已按原生档运行';
          emit('WARN', 'settings.invalid', { fallback: 'native' });
          return 'native';
        }
        return raw.mode;
      } catch (error) {
        st.settingsWarning = '设置文件读取失败，已按原生档运行：' + errorText(error);
        emit('WARN', 'settings.read_failed', { error: errorText(error), fallback: 'native' });
        return 'native';
      }
    }
    function persistMode(mode) {
      if (!fs || !path || !settingsFile) return true;
      var tmp = settingsFile + '.tmp';
      try {
        fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
        fs.writeFileSync(tmp, JSON.stringify({ version: 1, mode: mode }) + '\n', 'utf8');
        fs.renameSync(tmp, settingsFile);
        st.lastSettingsWrite = { ok: true, mode: mode, at: now() };
        return true;
      } catch (error) {
        st.lastSettingsWrite = { ok: false, mode: mode, error: errorText(error) };
        emit('WARN', 'settings.write_failed', { error: errorText(error), mode: mode });
        return false;
      }
    }
    st.mode = st.desiredMode = loadInitialMode();
    function guard(tag) {
      var ctx = st.compatContext;
      if (!ctx || typeof ctx.guard !== 'object' || typeof ctx.guard.snapshot !== 'function') return true;
      try {
        var snap = ctx.guard.snapshot(tag);
        if (!snap || snap.ok !== true) { st.stats.guardRejected++; return false; }
        return true;
      } catch (_) { st.stats.guardRejected++; return false; }
    }
    function isGuardSafe(tag) {
      if (st.disposed || st.faulted) return false;
      if (tag === 'settlement-write') return st.active && st.desiredMode !== 'native' && !st.settlement.yielded;
      if (tag === 'animation-write') return st.started && st.active && st.desiredMode !== 'native';
      if (tag === 'avatar-write') {
        var G = safeApi();
        return st.active && st.desiredMode !== 'native' && safeBoundary(G.gb, G.action);
      }
      return true;
    }
    function guardRevision() {
      var G = safeApi();
      return st.mode + '|' + st.battleToken + '|' + (st.active ? 1 : 0) + '|' + (safeBoundary(G.gb, G.action) ? 1 : 0);
    }
    function safeApi() {
      var gb = null, action = null;
      try { gb = root.GameBattle || null; } catch (_) {}
      try { action = root.GameBattleAction || null; } catch (_) {}
      return { gb: gb, action: action };
    }
    function detectActive(gb) {
      try {
        if (!gb || gb.state !== 2) return false;
        return !!(gb.playerBattlers && typeof gb.playerBattlers.length === 'number' && gb.playerBattlers.length > 0);
      } catch (_) { return false; }
    }
    function safeBoundary(gb, action) {
      try { return detectActive(gb) && gb.playerControlEnabled === true && !!action && action.inAction === false; }
      catch (_) { return false; }
    }
    function findRecord(avatar) {
      for (var i = 0; i < st.records.length; i++) if (st.records[i].avatar === avatar) return st.records[i];
      return null;
    }
    function avatarAlive(a) { try { return !!a && a.destroyed !== true && a.isDisposed !== true; } catch (_) { return false; } }
    function readFps(a) { try { var v = a.fps; return finitePositive(v) ? v : null; } catch (_) { return null; } }
    function writeFps(a, v) { a.fps = v; }
    function snapshotParts(top) {
      var parts = [{ avatar: top }]; var list = null;
      try { list = top.avatarList; } catch (_) {}
      if (list && typeof list.length === 'number') {
        for (var i = 0; i < list.length; i++) {
          var p = list[i];
          if (!p || p === top || !avatarAlive(p)) continue;
          var seen = false; for (var j = 0; j < parts.length; j++) if (parts[j].avatar === p) { seen = true; break; }
          if (!seen) parts.push({ avatar: p });
        }
      }
      for (var k = 0; k < parts.length; k++) {
        var v = readFps(parts[k].avatar);
        if (v === null) return null;
        parts[k].original = v;
      }
      return parts;
    }
    function recordName(rec) {
      try { return rec.name || String(rec.avatar && rec.avatar.name || rec.avatar && rec.avatar.id || 'avatar'); } catch (_) { return 'avatar'; }
    }
    function restoreRecord(rec, reason, force) {
      var parts = rec.parts, i, owned = [], any = false;
      for (i = 0; i < parts.length; i++) {
        var part = parts[i];
        if (!avatarAlive(part.avatar)) continue;
        var current = readFps(part.avatar);
        if (current === rec.written) owned.push(part);
        else if (current !== part.original) { rec.foreignParts = (rec.foreignParts || 0) + 1; }
      }
      if (!force && owned.length === 0) { rec.removed = true; return false; }
      // Parts first, then the top avatar, then parts again: the native fps setter propagates
      // its own value down the part tree. Never overwrite a value that is neither ours nor its baseline.
      var foreign = false;
      for (i = 0; i < parts.length; i++) if (avatarAlive(parts[i].avatar)) { var cv = readFps(parts[i].avatar); if (cv !== rec.written && cv !== parts[i].original) { foreign = true; break; } }
      for (i = 1; i < owned.length; i++) {
        try { writeFps(owned[i].avatar, owned[i].original); rec.ownedParts = (rec.ownedParts || 0) + 1; any = true; } catch (_) {}
      }
      var top = parts[0];
      try {
        if (avatarAlive(top.avatar) && readFps(top.avatar) === rec.written) {
          if (!foreign) writeFps(top.avatar, top.original);
          else { top.avatar._fps = top.original; any = true; }
          any = true;
        }
      } catch (_) {}
      for (i = 1; i < parts.length; i++) {
        if (!avatarAlive(parts[i].avatar)) continue;
        try { if (readFps(parts[i].avatar) !== parts[i].original && (readFps(parts[i].avatar) === rec.written || (parts[i].original && readFps(parts[i].avatar) === top.original && !foreign))) writeFps(parts[i].avatar, parts[i].original); } catch (_) {}
      }
      rec.removed = true;
      if (any) {
        st.stats.avatarsRestored++; st.stats.avatarPartsRestored += owned.length;
        emit('INFO', 'avatar.restored', { source: rec.source, name: recordName(rec), to: rec.original, reason: reason });
      }
      return any;
    }
    function restoreAllAvatars(reason, force) {
      var list = st.records.slice();
      for (var i = 0; i < list.length; i++) { try { restoreRecord(list[i], reason, force); } catch (_) { list[i].removed = true; } }
      st.records = st.records.filter(function (r) { return !r.removed; });
    }
    function applySettlement(gb, prof) {
      var rec = st.settlement;
      if (rec.yielded) return;
      var cur; try { cur = gb.settlementWaitTime; } catch (error) { rec.yielded = true; rec.skipReason = 'unreadable'; emit('WARN', 'settlement.unreadable', { error: errorText(error) }); return; }
      if (!finitePositive(cur)) { if (!rec.warned) { rec.warned = true; emit('WARN', 'settlement.unsupported', { current: cur }); } return; }
      if (rec.original === null) {
        if (cur !== NATIVE_SETTLEMENT_MS) { rec.yielded = true; rec.skipReason = 'pre-existing non-native value'; emit('WARN', 'settlement.yielded', { current: cur, expected: NATIVE_SETTLEMENT_MS }); return; }
        if (!guard('settlement-write')) return;
        rec.original = cur;
      }
      var desired = Math.max(0, Math.round(rec.original * prof.settlementScale));
      if (desired === rec.original) return;
      cur = gb.settlementWaitTime;
      if (cur === desired) { if (rec.written !== desired) rec.written = desired; return; }
      if (cur !== rec.original && cur !== rec.written) { rec.yielded = true; rec.skipReason = 'foreign value ' + String(cur); emit('WARN', 'settlement.yielded', { current: cur, original: rec.original, written: rec.written }); return; }
      if (!guard('settlement-write')) return;
      var before = cur;
      try {
        gb.settlementWaitTime = desired;
        if (gb.settlementWaitTime !== desired) { rec.yielded = true; rec.skipReason = 'write rejected'; emit('WARN', 'settlement.write_rejected', { desired: desired, actual: gb.settlementWaitTime }); return; }
      } catch (error) { rec.yielded = true; rec.skipReason = 'write threw'; emit('WARN', 'settlement.write_failed', { error: errorText(error) }); return; }
      if (rec.written === null) st.stats.settlementApplied++; else st.stats.settlementUpdated++;
      rec.written = desired;
      emit('INFO', before === rec.original ? 'settlement.applied' : 'settlement.updated', { from: before, to: desired, original: rec.original, mode: st.mode, battle: st.battleToken });
    }
    function restoreSettlement(reason) {
      var rec = st.settlement;
      if (rec.original === null) { rec.yielded = false; rec.warned = false; rec.skipReason = ''; rec.written = null; return; }
      var gb = null; try { gb = root.GameBattle; } catch (_) {}
      if (gb && rec.written !== null) {
        try {
          if (gb.settlementWaitTime === rec.written) {
            gb.settlementWaitTime = rec.original;
            if (gb.settlementWaitTime === rec.original) { st.stats.settlementRestored++; emit('INFO', 'settlement.restored', { from: rec.written, to: rec.original, reason: reason }); }
            else emit('WARN', 'settlement.restore_rejected', { wanted: rec.original, actual: gb.settlementWaitTime });
          }
        } catch (error) { emit('WARN', 'settlement.restore_failed', { error: errorText(error) }); }
      }
      rec.original = null; rec.written = null; rec.yielded = false; rec.warned = false; rec.skipReason = '';
    }
    function refreshAvatars(gb, prof) {
      var tops = []; var lists = [gb.playerBattlers, gb.enemyBattlers];
      for (var l = 0; l < lists.length; l++) {
        var arr = lists[l]; if (!arr || typeof arr.length !== 'number') continue;
        for (var i = 0; i < arr.length; i++) {
          var b = arr[i], a = null; try { a = b && b.avatar; } catch (_) {}
          if (!a || tops.indexOf(a) !== -1) continue; if (!avatarAlive(a)) continue; tops.push(a);
        }
      }
      for (var t = 0; t < tops.length; t++) {
        var top = tops[t], rec = findRecord(top);
        if (!avatarAlive(top)) { if (rec) { rec.removed = true; } continue; }
        if (rec) {
          if (rec.yielded) continue;
          var current = readFps(top);
          var allOwned = current === rec.written;
          if (allOwned) { for (var pi = 1; pi < rec.parts.length; pi++) { var pa = rec.parts[pi].avatar; if (avatarAlive(pa) && readFps(pa) !== rec.written) { allOwned = false; break; } } }
          if (!allOwned && current !== rec.original) { rec.yielded = true; st.stats.avatarsYielded++; emit('WARN', 'avatar.yielded', { name: recordName(rec), current: current, original: rec.original, written: rec.written }); continue; }
          var want = Math.max(1, Math.round(rec.original * prof.avatarScale));
          if (want === rec.written && allOwned) continue;
          if (want === rec.original) { restoreRecord(rec, 'target-equals-native', false); continue; }
          if (!guard('avatar-write')) continue;
          try {
            var wasNativeReset = current === rec.original;
            if (wasNativeReset) { rec.parts[0].original = rec.original; }
            writeFps(top, want);
            var ok = readFps(top) === want;
            for (var q = 1; q < rec.parts.length && ok; q++) { if (avatarAlive(rec.parts[q].avatar) && readFps(rec.parts[q].avatar) !== want) ok = false; }
            if (!ok) { rec.yielded = true; st.stats.avatarsYielded++; emit('WARN', 'avatar.write_rejected', { name: recordName(rec), wanted: want }); continue; }
            rec.written = want;
            if (wasNativeReset) { st.stats.avatarsReapplied++; emit('INFO', 'avatar.reapplied', { name: recordName(rec), fps: want, mode: st.mode, battle: st.battleToken }); }
            else { st.stats.avatarsUpdated++; emit('INFO', 'avatar.updated', { name: recordName(rec), fps: want, mode: st.mode, battle: st.battleToken }); }
          } catch (error) { rec.yielded = true; st.stats.avatarsYielded++; emit('WARN', 'avatar.write_failed', { name: recordName(rec), error: errorText(error) }); }
          continue;
        }
        var original = readFps(top);
        if (original === null) { st.stats.avatarsSkipped++; continue; }
        var target = Math.max(1, Math.round(original * prof.avatarScale));
        if (target === original) { st.stats.avatarsSkipped++; continue; }
        // Only scale an instance still at the native original stored alongside the actor.
        var ori = null; try { ori = b && b.oriFPS; } catch (_) {}
        var match = false; for (var z = 0; z < lists.length && !match; z++) { var ar = lists[z]; if (!ar) continue; for (var zi = 0; zi < ar.length; zi++) { try { if (ar[zi] && ar[zi].avatar === top && finitePositive(ar[zi].oriFPS) && ar[zi].oriFPS === original) { match = true; ori = ar[zi].oriFPS; break; } } catch (_) {} } }
        if (!match) { st.stats.avatarsSkipped++; if (!st._skipLogged) { st._skipLogged = true; emit('INFO', 'avatar.skipped_modified', { current: original, ori: ori }); } continue; }
        var parts = snapshotParts(top); if (!parts) { st.stats.avatarsSkipped++; continue; }
        if (!guard('avatar-write')) continue;
        var newRec = { avatar: top, source: 'battle-avatar', original: original, written: target, parts: parts, yielded: false, removed: false, name: '' };
        try { newRec.name = String(top.name || top.id || ''); } catch (_) {}
        try {
          writeFps(top, target);
          var good = readFps(top) === target;
          for (var p = 1; p < parts.length && good; p++) if (avatarAlive(parts[p].avatar) && readFps(parts[p].avatar) !== target) good = false;
          if (!good) { for (var rr = parts.length - 1; rr >= 0; rr--) { try { if (readFps(parts[rr].avatar) === target) writeFps(parts[rr].avatar, parts[rr].original); } catch (_) {} } newRec.removed = true; st.stats.avatarsSkipped++; emit('WARN', 'avatar.apply_rejected', { original: original, target: target }); continue; }
          st.records.push(newRec); st.stats.avatarsApplied++;
          emit('INFO', 'avatar.applied', { name: newRec.name, from: original, to: target, parts: parts.length, mode: st.mode, battle: st.battleToken });
        } catch (error) { newRec.removed = true; st.stats.avatarsYielded++; emit('WARN', 'avatar.apply_failed', { error: errorText(error) }); }
      }
      var seenOk = tops; var beforeCount = st.records.length;
      for (var r = st.records.length - 1; r >= 0; r--) {
        var row = st.records[r]; if (row.removed) continue;
        if (!avatarAlive(row.avatar)) { row.removed = true; continue; }
        if (tops.indexOf(row.avatar) === -1) restoreRecord(row, 'actor-left-battlefield', false);
      }
      st.records = st.records.filter(function (item) { return !item.removed; });
      if (beforeCount !== st.records.length) emit('INFO', 'avatar.active_records', { count: st.records.length });
    }
    // ---- Finite combat-effect playback. Only our own fps value is restored. ----
    function findAnimation(gc) {
      for (var i = 0; i < st.animations.length; i++) if (st.animations[i].animation === gc) return i;
      return -1;
    }
    function removeAnimationAt(index) { if (index >= 0 && index < st.animations.length) st.animations.splice(index, 1); }
    function restoreAnimationIndex(index, reason) {
      var rec = st.animations[index]; if (!rec) return false;
      removeAnimationAt(index);
      try {
        if (rec.animation && rec.animation.isDisposed !== true && rec.animation.fps === rec.written) {
          rec.animation.fps = rec.original;
          if (rec.animation.fps === rec.original) { st.stats.animationsRestored++; emit('INFO', 'animation.restored', { id: rec.id, from: rec.written, to: rec.original, reason: reason }); return true; }
          emit('WARN', 'animation.restore_rejected', { id: rec.id, wanted: rec.original, actual: rec.animation.fps });
        }
      } catch (error) { emit('WARN', 'animation.restore_failed', { error: errorText(error) }); }
      return false;
    }
    function restoreAllAnimations(reason, onlyStopped) {
      var list = st.animations.slice();
      for (var i = 0; i < list.length; i++) {
        var rec = list[i], idx = findAnimation(rec.animation); if (idx === -1) continue;
        if (onlyStopped) {
          var alive = false, playing = false;
          try { alive = rec.animation.isDisposed !== true; playing = rec.animation.isPlaying === true; } catch (_) {}
          if (alive && playing) continue;
          removeAnimationAt(idx); continue;
        }
        restoreAnimationIndex(idx, reason);
      }
    }
    function prepareAnimation(gc, forcePlay) {
      if (!st.started || st.disposed || st.faulted || !st.active || st.mode === 'native') return;
      if (!gc || typeof gc !== 'object') return;
      var idx = findAnimation(gc), rec = idx === -1 ? null : st.animations[idx];
      var cur; try { cur = gc.fps; } catch (_) { return; }
      if (!finitePositive(cur)) return;
      if (rec) {
        if (cur === rec.written) return; // Already ours (restart while a stale record survived).
        removeAnimationAt(idx);
        if (cur !== rec.original) { st.stats.animationsForeign++; emit('WARN', 'animation.yielded', { id: rec.id, current: cur, original: rec.original, written: rec.written }); return; }
      }
      var loop, disposed, loading, playing, total;
      try { loop = gc.loop === true; disposed = gc.isDisposed === true; loading = gc.isLoading === true; playing = gc.isPlaying === true; total = gc.totalFrame; } catch (_) { return; }
      // Looping ambience, particle walkers and asynchronous loads are deliberately left native.
      if (loop || disposed || loading || playing || !(typeof total === 'number' && total > 1)) { st.stats.animationsSkipped++; return; }
      var prof = profile(st.mode);
      var target = Math.min(MAX_ANIMATION_FPS, Math.round(cur * prof.animationScale));
      if (target <= cur) { st.stats.animationsSkipped++; return; }
      if (!guard('animation-write')) return;
      var id = cur + '→' + target + '@' + Number(gc.id || 0);
      try {
        gc.fps = target; // Native setter recomputes totalPlayTime. We act before native play sets startTime.
        if (gc.fps !== target) { try { if (gc.fps !== cur) gc.fps = cur; } catch (_) {} emit('WARN', 'animation.write_rejected', { id: id, wanted: target }); return; }
        // Native fps setter is asynchronous only for asset loading, already excluded above.
      } catch (error) {
        try { if (gc.fps === target) gc.fps = cur; } catch (_) {}
        emit('WARN', 'animation.write_failed', { id: id, error: errorText(error) }); return;
      }
      st.animations.push({ animation: gc, id: id, original: cur, written: target, battle: st.battleToken, mode: st.mode });
      st.stats.animationsApplied++;
      emit('INFO', 'animation.applied', { id: id, from: cur, to: target, frames: total, mode: st.mode, battle: st.battleToken });
    }
    function finishedAnimation(gc) {
      var idx = findAnimation(gc); if (idx === -1) return;
      var rec = st.animations[idx];
      var cur = null; try { cur = gc.fps; } catch (_) {}
      if (cur === rec.written) restoreAnimationIndex(idx, 'playback-ended');
      else { removeAnimationAt(idx); if (cur !== rec.original) st.stats.animationsForeign++; }
    }
    function aroundAnimationPlay(next, self, args, ctx) {
      try { prepareAnimation(self, !!(args && args[0])); } catch (error) { emit('WARN', 'animation.prepare_failed', { error: errorText(error) }); }
      return next();
    }
    function aroundAnimationStop(next, self, args, ctx) {
      try { return next(); } finally { try { finishedAnimation(self); } catch (error) { emit('WARN', 'animation.finish_failed', { error: errorText(error) }); } }
    }
    function protectAnimations(ctx) {
      if (st.animationInstalled) return true;
      if (!ctx || typeof ctx.installMethod !== 'function') { emit('WARN', 'animation.install_unavailable', {}); return false; }
      var proto = root.GCAnimation && root.GCAnimation.prototype;
      if (!proto || typeof proto.play !== 'function' || typeof proto.stop !== 'function') { emit('WARN', 'animation.unsupported', {}); return false; }
      ctx.installMethod(proto, 'play', { around: aroundAnimationPlay });
      ctx.installMethod(proto, 'stop', { around: aroundAnimationStop });
      st.animationInstalled = true;
      emit('INFO', 'animation.protected', { version: VERSION, maxFps: MAX_ANIMATION_FPS });
      return true;
    }
    function tickOnce() {
      if (!st.started || st.disposed || st.faulted) return;
      st.stats.ticks++;
      var G = safeApi(), gb = G.gb, action = G.action;
      var active = detectActive(gb);
      if (active && !st.active) {
        st.battleToken++; st.stats.battleEpisodes++; st.settlement.yielded = false; st._skipLogged = false;
        emit('INFO', 'battle.enter', { battle: st.battleToken, mode: st.mode });
      } else if (!active && st.active) emit('INFO', 'battle.leave', { battle: st.battleToken, reason: gb ? String(gb.state) : 'unavailable' });
      st.active = active;
      if (!active) {
        if (st.animations.length) restoreAllAnimations('battle-inactive', true); // Let an already-running effect finish at its adopted rate.
        if (st.records.length) { restoreAllAvatars('battle-inactive', false); emit('INFO', 'battle.records_restored', { count: 0, reason: 'battle-inactive' }); }
        if (st.mode === 'native' && st.settlement.original !== null) restoreSettlement('battle-inactive-native');
        return;
      }
      if (st.mode === 'native') {
        if (st.settlement.original !== null) restoreSettlement('native-mode');
        if (st.animations.length) restoreAllAnimations('native-mode', false);
        if (st.records.length && safeBoundary(gb, action)) restoreAllAvatars('native-mode', false);
        return;
      }
      var prof = profile(st.mode);
      applySettlement(gb, prof);
      if (!safeBoundary(gb, action)) return;
      st.stats.safeTicks++;
      refreshAvatars(gb, prof);
      if (st.settlement.written !== null) st.settlement.inFlightTarget = Math.round(st.settlement.original * prof.settlementScale);
    }
    function tick() {
      if (!st.started || st.disposed) return getState();
      try { tickOnce(); }
      catch (error) {
        st.stats.fieldErrors++; st.lastError = errorText(error); st.faulted = true; st.mode = 'native'; st.desiredMode = 'native';
        emit('ERROR', 'engine.faulted', { error: errorText(error) });
        try { restoreAllAvatars('fault', true); restoreSettlement('fault'); restoreAllAnimations('fault', false); } catch (_) {}
      }
      return getState();
    }
    function setMode(next) {
      if (st.disposed) return false;
      if (!isMode(next)) { emit('WARN', 'mode.invalid', { value: String(next) }); return false; }
      if (st.faulted) { emit('WARN', 'mode.locked_fault', { requested: next }); return false; }
      var prev = st.mode;
      st.mode = next; st.desiredMode = next; st.settingsWarning = null;
      if (prev !== next) { st.stats.modeChanges++; emit('INFO', 'mode.changed', { from: prev, to: next, avatarScale: profile(next).avatarScale, settlementScale: profile(next).settlementScale, animationScale: profile(next).animationScale }); }
      persistMode(next);
      tick();
      return true;
    }
    function getMode() { return st.mode; }
    function start() {
      if (st.disposed || st.started) return false;
      st.started = true;
      emit('INFO', 'engine.started', { version: VERSION, mode: st.mode });
      tick();
      try {
        if (typeof options.setInterval === 'function') st.timer = options.setInterval(tick, pollMs);
        else if (typeof root.setInterval === 'function') st.timer = root.setInterval.call(root, tick, pollMs);
      } catch (error) { st.lastError = errorText(error); emit('WARN', 'timer.start_failed', { error: st.lastError }); }
      return true;
    }
    function clearPoll() {
      if (st.timer === null) return; var id = st.timer; st.timer = null;
      try { if (typeof options.clearInterval === 'function') options.clearInterval(id); else if (typeof root.clearInterval === 'function') root.clearInterval.call(root, id); } catch (_) {}
    }
    function restoreNow(reason) {
      clearPoll();
      try { restoreAllAvatars(reason || 'restore', false); } catch (_) {}
      try { restoreAllAnimations(reason || 'restore', false); } catch (_) {}
      try { restoreSettlement(reason || 'restore'); } catch (_) {}
    }
    function dispose() {
      if (st.disposed) return getState();
      restoreNow('dispose');
      st.disposed = true; st.started = false; st.compatContext = null;
      emit('INFO', 'engine.disposed', { mode: st.mode });
      return getState();
    }
    function attachCompat(ctx) { if (ctx && typeof ctx.guard.snapshot === 'function') st.compatContext = ctx; }
    function getState() {
      var activeProf = profile(st.mode);
      return {
        version: VERSION, mode: st.mode, label: activeProf.label, started: st.started, disposed: st.disposed, faulted: st.faulted,
        activeBattle: st.active, battleToken: st.battleToken, safeBoundary: safeBoundary(safeApi().gb, safeApi().action),
        settingsFile: settingsFile || null, settingsWarning: st.settingsWarning, lastSettingsWrite: st.lastSettingsWrite ? { ok: st.lastSettingsWrite.ok, mode: st.lastSettingsWrite.mode } : null,
        lastError: st.lastError, profile: { avatarScale: activeProf.avatarScale, settlementScale: activeProf.settlementScale, animationScale: activeProf.animationScale },
        settlement: { original: st.settlement.original, written: st.settlement.written, yielded: st.settlement.yielded, skipReason: st.settlement.skipReason, target: st.mode === 'native' ? null : Math.round(NATIVE_SETTLEMENT_MS * activeProf.settlementScale) },
        avatars: st.records.map(function (r) { return { name: recordName(r), original: r.original, written: r.written, yielded: !!r.yielded, parts: r.parts.length }; }),
        animations: st.animations.map(function (r) { return { id: r.id, original: r.original, written: r.written, battle: r.battle }; }),
        stats: JSON.parse(JSON.stringify(st.stats))
      };
    }
    var api = { version: VERSION, start: start, tick: tick, setMode: setMode, getMode: getMode, getState: getState, dispose: dispose, restoreNow: restoreNow, attachCompat: attachCompat, protectAnimations: protectAnimations, isGuardSafe: isGuardSafe, guardRevision: guardRevision };
    return Object.freeze(api);
  }
  return Object.freeze({ version: VERSION, VERSION: VERSION, MODES: Object.freeze(MODE_ORDER.map(function (m) { return Object.freeze({ value: m, label: PROFILE_DEFS[m].label, avatarScale: PROFILE_DEFS[m].avatarScale, settlementScale: PROFILE_DEFS[m].settlementScale, animationScale: PROFILE_DEFS[m].animationScale }); })), NATIVE_SETTLEMENT_MS: NATIVE_SETTLEMENT_MS, MAX_ANIMATION_FPS: MAX_ANIMATION_FPS, createEngine: createEngine });
}));
