/*! WitchCGGrowth v0.1.0 — 战败CG只收录图鉴，技能点改由首次击败发放。
 * 魔女黏糊笔记 1.14 客户端 Mod（只读钩子，不修改游戏数据文件）。
 * 作者配置：mod/WitchCGGrowth/config.json
 * 运行期 API：window.WitchCGGrowth.info() / reloadConfig() / resetProgress()
 */
(function (root) {
  'use strict';
  if (root.__WitchCGGrowthLoaded) return;
  root.__WitchCGGrowthLoaded = true;

  var VERSION = '0.1.0';
  var MOD_DIR_NAME = 'WitchCGGrowth';
  var WORLD_POINTS_VAR = 15014;      // 世界变量：粉红黏液
  var PLAYER_POINTS_VAR = 66;        // 玩家变量：魔女研究界面显示的粉红黏液
  var PLAYER_DEFEAT_BONUS_SWITCH = 15039; // 战败结算把它置 1 后，界面显示「粉红粘液+1」
  var STUDY_UI_ID = 3020;            // 魔女研究界面

  var fs = null, path = null;
  try { fs = require('fs'); } catch (e) { fs = null; }
  try { path = require('path'); } catch (e) { path = null; }

  var DEFAULTS = {
    enabled: true,
    debug: false,
    suppressDefeatCGPoints: true,
    hideDefeatPlusOne: true,
    firstVictoryPoints: 1,
    firstEncounterPoints: 0,
    requireCG: true,
    excludeActorIds: [1005],
    defeatPointWindowMs: 2500,
    rewriteStudyHint: true,
    studyHintText: '战败CG只收录图鉴，不再给点；首次击败敌人可获得1点粉红黏液（每个敌人一次）。'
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
  function toNum(v, fb) { var n = Number(v); return isFinite(n) ? n : fb; }
  function isTruthy(v) { return !!(v && v !== 0 && v !== '0'); }
  function joinPath() {
    var args = Array.prototype.slice.call(arguments).filter(function (x) { return x !== undefined && x !== null && x !== ''; });
    if (path && typeof path.join === 'function') return path.join.apply(path, args);
    return args.join('/');
  }
  function exists(p) { try { return !!(fs && fs.existsSync(p)); } catch (e) { return false; } }

  function gameRoots() {
    var dirs = [], seen = {};
    function add(d) { if (d && !seen[d]) { seen[d] = 1; dirs.push(d); } }
    try { if (path && typeof process !== 'undefined' && process.execPath) add(path.dirname(process.execPath)); } catch (e) {}
    try { if (path && typeof process !== 'undefined' && process.cwd) add(process.cwd()); } catch (e) {}
    if (!dirs.length) dirs.push('.');
    return dirs;
  }
  function findWorkshopConfig() {
    var roots = gameRoots();
    if (!fs || typeof fs.readdirSync !== 'function' || typeof fs.statSync !== 'function') return null;
    for (var i = 0; i < roots.length; i++) {
      var ws = joinPath(roots[i], '..', '..', 'workshop', 'content', '3265880');
      try {
        if (!fs.existsSync(ws)) continue;
        var dirs = fs.readdirSync(ws);
        for (var d = 0; d < dirs.length; d++) {
          var dir = joinPath(ws, dirs[d]);
          try {
            if (!fs.statSync(dir).isDirectory()) continue;
            var files = fs.readdirSync(dir);
            var hasFlag = false;
            for (var f = 0; f < files.length; f++) if (String(files[f]).indexOf('ScriptNameFlag_' + MOD_DIR_NAME) === 0) { hasFlag = true; break; }
            if (!hasFlag) continue;
            var p = joinPath(dir, 'config.json');
            if (exists(p)) return p;
          } catch (e1) {}
        }
      } catch (e2) {}
    }
    return null;
  }
  // 优先本地 mod/WitchCGGrowth/config.json（本地安装或玩家自己的覆盖配置）；
  // 其次工坊内容目录（加载器用 eval 执行脚本，拿不到 __dirname，只能按工坊约定路径查找）；
  // 都没有时回落到本地默认路径（loadConfig 会写入默认值）。
  function findConfigFile() {
    var roots = gameRoots();
    for (var i = 0; i < roots.length; i++) {
      var p = joinPath(roots[i], 'mod', MOD_DIR_NAME, 'config.json');
      if (exists(p)) return p;
    }
    var wp = findWorkshopConfig();
    if (wp) return wp;
    return joinPath(roots[0], 'mod', MOD_DIR_NAME, 'config.json');
  }
  function findGameRoot() {
    var roots = gameRoots();
    for (var i = 0; i < roots.length; i++) {
      if (exists(joinPath(roots[i], 'asset')) || exists(joinPath(roots[i], 'savedata'))) return roots[i];
    }
    return roots[0];
  }
  var CONFIG_FILE = findConfigFile();
  var DATA_DIR = joinPath(findGameRoot(), 'witchcggrowth');
  var DATA_FILE = joinPath(DATA_DIR, 'progress.json');

  var settings = clone(DEFAULTS);
  function loadConfig() {
    try {
      if (exists(CONFIG_FILE) && fs && typeof fs.readFileSync === 'function') {
        var raw = fs.readFileSync(CONFIG_FILE, 'utf8');
        if (raw && raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
        settings = mergeConfig(DEFAULTS, JSON.parse(raw));
      } else {
        settings = clone(DEFAULTS);
        try {
          if (fs && typeof fs.writeFileSync === 'function') {
            try { if (fs.mkdirSync && path) fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true }); } catch (e0) {}
            fs.writeFileSync(CONFIG_FILE, JSON.stringify(DEFAULTS, null, 2) + String.fromCharCode(10), 'utf8');
          }
        } catch (e1) {}
      }
    } catch (e) {
      settings = clone(DEFAULTS);
      console.warn('[WitchCGGrowth] config load failed; using defaults', e);
    }
  }
  loadConfig();

  var stats = {
    defeatPointsBlocked: 0,
    pointsGranted: 0,
    firstVictories: 0,
    firstEncounterAwards: 0,
    hintPatched: 0,
    saveErrors: 0,
    errors: 0,
    lastGrant: null,
    lastBlocked: null
  };
  function log() {
    if (!settings.debug || typeof console === 'undefined' || !console.log) return;
    console.log.apply(console, ['[WitchCGGrowth]'].concat(Array.prototype.slice.call(arguments)));
  }
  function err(e) { stats.errors++; try { console.warn('[WitchCGGrowth] error', e); } catch (x) {} }

  var progress = { version: 1, createdAt: 0, updatedAt: 0, encountered: {}, defeated: {}, stats: {} };
  function sanitizeMap(m) {
    var out = {};
    if (!isPlainObject(m)) return out;
    Object.keys(m).forEach(function (k) {
      var id = toNum(k, 0);
      if (id > 0) {
        var v = m[k];
        out[String(id)] = isPlainObject(v) ? { name: v.name || '', t: toNum(v.t, 0) } : { name: '', t: toNum(v, 0) };
      }
    });
    return out;
  }
  function loadProgress() {
    try {
      if (!exists(DATA_FILE) || !fs || typeof fs.readFileSync !== 'function') return;
      var raw = fs.readFileSync(DATA_FILE, 'utf8');
      if (raw && raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
      var j = JSON.parse(raw);
      progress.createdAt = toNum(j.createdAt, 0) || Date.now();
      progress.updatedAt = toNum(j.updatedAt, 0);
      progress.encountered = sanitizeMap(j.encountered);
      progress.defeated = sanitizeMap(j.defeated);
      progress.stats = isPlainObject(j.stats) ? j.stats : {};
    } catch (e) {
      console.warn('[WitchCGGrowth] progress load failed; starting a fresh in-memory map', e);
      progress.encountered = {}; progress.defeated = {};
    }
  }
  function saveProgress() {
    try {
      progress.updatedAt = Date.now();
      if (!progress.createdAt) progress.createdAt = progress.updatedAt;
      if (!fs || typeof fs.writeFileSync !== 'function') return false;
      try { if (fs.mkdirSync && !exists(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e1) { try { fs.mkdirSync(DATA_DIR); } catch (e2) {} }
      var text = JSON.stringify(progress, null, 2);
      var tmp = DATA_FILE + '.tmp';
      try { fs.writeFileSync(tmp, text, 'utf8'); } catch (e3) { fs.writeFileSync(DATA_FILE, text, 'utf8'); return true; }
      try { fs.renameSync(tmp, DATA_FILE); } catch (e4) { fs.writeFileSync(DATA_FILE, text, 'utf8'); }
      return true;
    } catch (e) { stats.saveErrors++; err(e); return false; }
  }
  loadProgress();

  function worldVar() {
    try {
      if (root.Command && root.Command.gameWorld && root.Command.gameWorld.variable) return root.Command.gameWorld.variable;
      if (root.ClientWorld && root.ClientWorld.variable) return root.ClientWorld.variable;
    } catch (e) {}
    return null;
  }
  function playerVar() {
    try { if (root.Game && root.Game.player && root.Game.player.variable) return root.Game.player.variable; } catch (e) {}
    return null;
  }
  function isDefeatContext() {
    try {
      var B = root.GameBattle;
      if (B && B.state === 3 && B.resultIsWin === false) return true;
      if (root.GameUI && typeof root.GameUI.get === 'function' && root.GameUI.get(10)) return true;
    } catch (e) {}
    return false;
  }

  var state = {
    installed: false,
    inGrant: 0,
    pendingDefeatBonus: null,
    lastSwitch15039: null,
    battleSeq: 0,
    lastWinSeq: -1,
    encounterSeq: -1,
    hooks: { variableSet: false, variableSwitch: false, battleComplete: false, battleInit: false }
  };
  var origSetVariable = null, origSetSwitch = null;

  function grantPoints(points, reason, ids) {
    var n = Math.floor(toNum(points, 0));
    if (n <= 0) return 0;
    var wv = worldVar();
    if (!wv || typeof origSetVariable !== 'function') return 0;
    var before = toNum(wv.getVariable(WORLD_POINTS_VAR), 0);
    var after = before + n;
    state.inGrant++;
    try {
      origSetVariable.call(wv, WORLD_POINTS_VAR, after);
      try {
        var pv = playerVar();
        if (pv && toNum(pv.getVariable(PLAYER_POINTS_VAR), NaN) !== after) origSetVariable.call(pv, PLAYER_POINTS_VAR, after);
      } catch (e2) {}
      stats.pointsGranted += n;
      stats.lastGrant = { at: Date.now(), points: n, reason: reason || '', ids: ids || [], before: before, after: after };
      log('grant +' + n + ' (' + reason + ')', ids || [], before + '->' + after);
    } catch (e) { err(e); return 0; }
    finally { state.inGrant--; }
    return n;
  }

  function beforeSetVariable(scopeThis, varID, value) {
    if (!settings.enabled) return;
    var wv = worldVar();
    if (!wv || scopeThis !== wv) return;
    if (varID !== WORLD_POINTS_VAR) return;
    var before = toNum(scopeThis.getVariable(WORLD_POINTS_VAR), 0);
    var after = toNum(value, NaN);
    if (state.inGrant) return;
    if (settings.suppressDefeatCGPoints && after === before + 1) {
      state.pendingDefeatBonus = { before: before, after: after, at: Date.now(), defeatCtx: isDefeatContext() };
      log('pending defeat +1', before + '->' + after, 'defeatCtx=' + state.pendingDefeatBonus.defeatCtx);
    } else {
      state.pendingDefeatBonus = null;
    }
  }

  function beforeSetSwitch(scopeThis, varID, value) {
    if (!settings.enabled) return value;
    if (varID !== PLAYER_DEFEAT_BONUS_SWITCH) return value;
    var wv = worldVar();
    if (wv && scopeThis === wv) return value; // 世界开关 15039 属于序章剧情，不是战败结算
    if (!isTruthy(value)) return value;
    var now = Date.now();
    state.lastSwitch15039 = { at: now, value: value };
    if (settings.suppressDefeatCGPoints) {
      var p = state.pendingDefeatBonus;
      var win = Math.max(200, toNum(settings.defeatPointWindowMs, 2500));
      var fresh = !!(p && (now - p.at) <= win);
      var cur = wv ? toNum(wv.getVariable(WORLD_POINTS_VAR), NaN) : NaN;
      var matched = !!(fresh && cur === p.after);
      if (matched) {
        state.pendingDefeatBonus = null;
        state.inGrant++;
        try {
          origSetVariable.call(wv, WORLD_POINTS_VAR, p.before);
          try {
            var pv = playerVar();
            if (pv && toNum(pv.getVariable(PLAYER_POINTS_VAR), NaN) === p.after) origSetVariable.call(pv, PLAYER_POINTS_VAR, p.before);
          } catch (e2) {}
        } catch (e) { err(e); } finally { state.inGrant--; }
        stats.defeatPointsBlocked++;
        stats.lastBlocked = { at: now, before: p.before, after: p.after, defeatCtx: p.defeatCtx };
        log('blocked defeat-CG point', p.before + '->' + p.after, 'defeatCtx=' + p.defeatCtx);
        return settings.hideDefeatPlusOne ? 0 : value;
      }
      if (fresh) state.pendingDefeatBonus = null;
      if (settings.hideDefeatPlusOne && isDefeatContext()) return 0;
    }
    return value;
  }

  function installVariableHooks() {
    var V = root.Variable;
    if (!V || !V.prototype) return false;
    var proto = V.prototype;
    if (!origSetVariable) origSetVariable = proto.setVariable;
    if (!origSetSwitch) origSetSwitch = proto.setSwitch;
    if (typeof origSetVariable !== 'function' || typeof origSetSwitch !== 'function') return false;
    if (!proto.setVariable.__wcgWrapped) {
      var w1 = function (varID, value) {
        try { beforeSetVariable(this, varID, value); } catch (e) { err(e); }
        return origSetVariable.apply(this, arguments);
      };
      w1.__wcgWrapped = true; w1.__wcgOrig = origSetVariable;
      proto.setVariable = w1;
      state.hooks.variableSet = true;
    }
    if (!proto.setSwitch.__wcgWrapped) {
      var w2 = function (varID, value) {
        var v = value;
        try { v = beforeSetSwitch(this, varID, value); } catch (e) { err(e); }
        return origSetSwitch.call(this, varID, v);
      };
      w2.__wcgWrapped = true; w2.__wcgOrig = origSetSwitch;
      proto.setSwitch = w2;
      state.hooks.variableSwitch = true;
    }
    return state.hooks.variableSet && state.hooks.variableSwitch;
  }

  function snapshotEnemies() {
    var out = [], seen = {};
    function add(arr) {
      if (!arr || !arr.length) return;
      for (var i = 0; i < arr.length; i++) {
        var b = arr[i], a = b && b.actor;
        if (!a) continue;
        var id = toNum(a.id, 0);
        if (!id || seen[id]) continue;
        seen[id] = 1;
        out.push({ id: id, name: a.name || '', cg: a.cg || '' });
      }
    }
    var B = root.GameBattle;
    if (B) { add(B.enemyBattlers); add(B.removedEnemyBattlers); }
    return out;
  }
  function isEligible(e) {
    if (!e || !e.id) return false;
    var ex = settings.excludeActorIds;
    if (ex && ex.length) {
      for (var i = 0; i < ex.length; i++) if (toNum(ex[i], -1) === e.id) return false;
    }
    if (settings.requireCG && !(typeof e.cg === 'string' && e.cg.length > 0)) return false;
    return true;
  }
  function names(list) { return (list || []).map(function (e) { return e.id + (e.name ? ':' + e.name : ''); }).join(','); }

  function onVictory(list) {
    if (!settings.enabled) return;
    var seq = state.battleSeq;
    if (state.lastWinSeq === seq) return;
    state.lastWinSeq = seq;
    if (!list || !list.length) { log('victory but no enemy snapshot'); return; }
    var now = Date.now(), fresh = [];
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (!isEligible(e)) continue;
      var key = String(e.id);
      if (progress.defeated[key]) continue;
      progress.defeated[key] = { name: e.name || '', t: now };
      fresh.push(e);
    }
    if (!fresh.length) return;
    saveProgress();
    var per = Math.max(0, Math.floor(toNum(settings.firstVictoryPoints, 1)));
    var pts = per * fresh.length;
    if (pts > 0) grantPoints(pts, 'firstVictory', fresh.map(function (x) { return x.id; }));
    stats.firstVictories += fresh.length;
    stats.firstEncounterAwards = stats.firstEncounterAwards;
    log('first victory: ' + names(fresh) + ' -> +' + pts);
  }

  function checkEncounter() {
    if (!settings.enabled) return;
    var B = root.GameBattle;
    if (!B || B.state !== 2) return;
    if (state.encounterSeq === state.battleSeq) return;
    var list = snapshotEnemies();
    if (!list.length) return;
    state.encounterSeq = state.battleSeq;
    var now = Date.now(), fresh = [];
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (!isEligible(e)) continue;
      var key = String(e.id);
      if (progress.encountered[key]) continue;
      progress.encountered[key] = { name: e.name || '', t: now };
      fresh.push(e);
    }
    if (!fresh.length) return;
    saveProgress();
    var per = Math.max(0, Math.floor(toNum(settings.firstEncounterPoints, 0)));
    var pts = per * fresh.length;
    if (pts > 0) {
      grantPoints(pts, 'firstEncounter', fresh.map(function (x) { return x.id; }));
      stats.firstEncounterAwards += fresh.length;
    }
    log('first encounter: ' + names(fresh));
  }

  function installBattleHooks() {
    var GB = root.GameBattle;
    if (!GB) return false;
    if (typeof GB.init === 'function' && !GB.init.__wcgWrapped) {
      var origInit = GB.init;
      var wi = function () {
        var r = origInit.apply(this, arguments);
        try { state.battleSeq++; state.encounterSeq = -1; state.lastWinSeq = -1; state.pendingDefeatBonus = null; } catch (e) {}
        return r;
      };
      wi.__wcgWrapped = true; wi.__wcgOrig = origInit;
      GB.init = wi;
      state.hooks.battleInit = true;
    }
    if (typeof GB.checkBattleIsComplete === 'function' && !GB.checkBattleIsComplete.__wcgWrapped) {
      var origComplete = GB.checkBattleIsComplete;
      var wc = function () {
        var list = snapshotEnemies();
        var r = origComplete.apply(this, arguments);
        try { if (r && GB.resultIsWin) onVictory(list); } catch (e) { err(e); }
        return r;
      };
      wc.__wcgWrapped = true; wc.__wcgOrig = origComplete;
      GB.checkBattleIsComplete = wc;
      state.hooks.battleComplete = true;
    }
    return state.hooks.battleComplete;
  }

  function patchStudyUI() {
    if (!settings.enabled || !settings.rewriteStudyHint) return;
    try {
      var UI = root.GameUI;
      if (!UI || typeof UI.get !== 'function') return;
      var ui = UI.get(STUDY_UI_ID);
      if (!ui) return;
      var map = ui.compsIDInfo;
      if (!map) return;
      for (var k in map) {
        var c = map[k];
        if (!c) continue;
        var txt = c.text;
        if (typeof txt === 'string' && txt.indexOf('战败cg') >= 0 && txt.indexOf('粉红粘液') >= 0) {
          if (txt !== settings.studyHintText) {
            c.text = settings.studyHintText;
            stats.hintPatched++;
          }
        }
      }
    } catch (e) { err(e); }
  }

  var tickCount = 0;
  function tick() {
    tickCount++;
    try {
      if (!state.hooks.variableSet || !state.hooks.variableSwitch) installVariableHooks();
      if (!state.hooks.battleComplete || !state.hooks.battleInit) installBattleHooks();
      if (!state.installed && state.hooks.variableSet && state.hooks.battleComplete) {
        state.installed = true;
        try { console.log('[WitchCGGrowth] v' + VERSION + ' installed: ' + JSON.stringify({ config: CONFIG_FILE, data: DATA_FILE, hooks: state.hooks })); } catch (e0) {}
      }
    } catch (e) { err(e); }
    try {
      if (settings.enabled) { checkEncounter(); patchStudyUI(); }
      var p = state.pendingDefeatBonus;
      if (p && (Date.now() - p.at) > Math.max(2000, toNum(settings.defeatPointWindowMs, 2500) * 4)) state.pendingDefeatBonus = null;
    } catch (e) { err(e); }
  }
  var poll = null;
  try { poll = setInterval(tick, 300); } catch (e) {}
  try { tick(); } catch (e) {}

  function info() {
    var wv = worldVar(), pv = playerVar();
    return {
      version: VERSION,
      enabled: !!settings.enabled,
      installed: state.installed,
      configFile: CONFIG_FILE,
      dataFile: DATA_FILE,
      // 其他 Mod 可能在本 Mod 之后继续包一层（例如 Surrender 包了 GameBattle.init），
      // 因此这里报告安装时的链内状态，而不是只看最外层函数标记。
      hooks: {
        variableSet: !!state.hooks.variableSet,
        variableSwitch: !!state.hooks.variableSwitch,
        battleComplete: !!state.hooks.battleComplete,
        battleInit: !!state.hooks.battleInit
      },
      points: {
        world15014: wv ? toNum(wv.getVariable(WORLD_POINTS_VAR), 0) : null,
        player66: pv ? toNum(pv.getVariable(PLAYER_POINTS_VAR), 0) : null
      },
      progress: {
        encountered: Object.keys(progress.encountered).length,
        defeated: Object.keys(progress.defeated).length,
        defeatedIds: Object.keys(progress.defeated)
      },
      stats: clone(stats),
      settings: clone(settings)
    };
  }

  root.WitchCGGrowth = {
    version: VERSION,
    info: info,
    getConfig: function () { return clone(settings); },
    reloadConfig: function () { loadConfig(); return clone(settings); },
    resetProgress: function () {
      progress.encountered = {}; progress.defeated = {}; progress.updatedAt = Date.now(); saveProgress(); return true;
    },
    _internal: { state: state, stats: stats, progress: progress, tick: tick, snapshotEnemies: snapshotEnemies, isEligible: isEligible, grantPoints: grantPoints, beforeSetVariable: beforeSetVariable, beforeSetSwitch: beforeSetSwitch, onVictory: onVictory, checkEncounter: checkEncounter, patchStudyUI: patchStudyUI, installVariableHooks: installVariableHooks, installBattleHooks: installBattleHooks, saveProgress: saveProgress, loadProgress: loadProgress }
  };
})(typeof window !== 'undefined' ? window : this);
