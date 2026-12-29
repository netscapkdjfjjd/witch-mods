/*! WitchBalance v0.3.2 — data-driven combat balance patch for 魔女黏糊笔记.
 * v0.3.2: cluster (status 27, one stack = one full revive) now also has a
 * per-battle total GAIN cap: by default MaxHP > hpThreshold (10) -> at most
 * highHpGains (5) layers gained per battle, otherwise lowHpGains (3). A
 * 'fixed' mode (fixedGains) is available; the simultaneous stack cap
 * (clusterMaxStacks, default 2) still applies.
 * v0.3.1: dodge card points are NOT changed by default (pointPenalty 0) and the
 * optional dodge guard is OFF by default; v0.3.0's two luck-amplifying changes
 * are therefore opt-in only. Deterministic fixes (armor, control caps, poison
 * caps, hit floor, cluster, mimic) remain enabled.
 * Author-facing config: mod/WitchBalance/config.json
 * Runtime API: window.WitchBalance.info() / .reloadConfig() / .normalizeNow()
 */
(function (root) {
  'use strict';
  if (root.__WitchBalanceLoaded) return;
  root.__WitchBalanceLoaded = true;

  var VERSION = '0.3.2';
  var fs = null, path = null;
  try { fs = (typeof require === 'function') ? require('fs') : null; } catch (e) { fs = null; }
  try { path = (typeof require === 'function') ? require('path') : null; } catch (e) { path = null; }

  var DEFAULTS = {
    enabled: true,
    debug: false,
    // v0.3.1: no dodge-point nerf by default; dodge guard is opt-in only.
    dodgeCards: { pointPenalty: 0, skipPositive: true, skipZeroMultiplier: true },
    armorCards: { bonusMultiplier: 1.6, onlyPureArmor: true },
    dodgeGuard: { enabled: false },
    status: {
      bindTurns: 2,
      swallowTurns: 2,
      chaosEyeTurns: 2,
      visualTheftTurns: 2,
      clusterMaxStacks: 2,
      // v0.3.2: per-battle total layers of cluster a battler may GAIN (each layer = one revive).
      // mode 'hp': MaxHP > hpThreshold -> highHpGains, else lowHpGains. mode 'fixed': fixedGains.
      clusterTotalGainCap: {
        enabled: true,
        mode: 'hp',
        hpThreshold: 10,
        highHpGains: 5,
        lowHpGains: 3,
        fixedGains: 4
      },
      poisonLayerCapOnPlayer: 8,
      poisonLayerCapOnEnemy: 8,
      poisonAmountCapPercent: 50
    },
    hit: { enabled: true, minHitChance: 35, dodgeStatFactor: 0.5 },
    mimic: { rewardGold: 30, rewardExp: 15, blockFirstTurnDisable: true }
  };

  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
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
  function round2(n) { return Math.round(n * 100) / 100; }
  function gameDirs() {
    var dirs = [];
    try { if (path && typeof process !== 'undefined' && process.execPath) dirs.push(path.dirname(process.execPath)); } catch (e) {}
    try { if (path && typeof process !== 'undefined' && process.cwd) dirs.push(process.cwd()); } catch (e) {}
    if (!dirs.length) dirs.push('.');
    return dirs;
  }
  function configPath() {
    for (var i = 0; i < gameDirs().length; i++) {
      var p = path ? path.join(gameDirs()[i], 'mod', 'WitchBalance', 'config.json') : 'mod/WitchBalance/config.json';
      try { if (fs && fs.existsSync(p)) return p; } catch (e) {}
    }
    var dir = gameDirs()[0];
    return path ? path.join(dir, 'mod', 'WitchBalance', 'config.json') : 'mod/WitchBalance/config.json';
  }
  var CONFIG_FILE = configPath();
  var settings = clone(DEFAULTS);
  try {
    if (fs && fs.existsSync(CONFIG_FILE)) {
      var raw = fs.readFileSync(CONFIG_FILE, 'utf8');
      if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
      settings = mergeConfig(DEFAULTS, JSON.parse(raw));
    } else if (fs) {
      try { fs.mkdirSync(path.dirname(CONFIG_FILE)); } catch (e) {}
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(DEFAULTS, null, 2) + String.fromCharCode(10), 'utf8');
    }
  } catch (e) {
    console.warn('[WitchBalance] config load failed; using defaults', e);
  }

  var stats = {
    dodgeCardsAdjusted: 0,
    armorCardsAdjusted: 0,
    armorCardsSkipped: 0,
    poisonCapped: 0,
    poisonAmountCapped: 0,
    dodgeDebuffsBlocked: 0,
    bindsConverted: 0,
    clusterCapped: 0,
    clusterGainsBlocked: 0,
    statusDurationsTrimmed: 0,
    mimicsBlocked: 0,
    errors: 0
  };
  function log() {
    if (settings.debug && typeof console !== 'undefined' && console.log) console.log.apply(console, ['[WitchBalance]'].concat([].slice.call(arguments)));
  }
  function err(e) { stats.errors++; try { console.warn('[WitchBalance] error', e); } catch (_) {} }

  function appendNote(text, note) {
    text = text == null ? '' : String(text);
    if (text.indexOf(note) >= 0) return text;
    return text ? (text + String.fromCharCode(10) + note) : note;
  }

  function getPreset() {
    try { return root.GameData && root.GameData.customModulePresetDatas; } catch (e) { return null; }
  }

  function patchCards() {
    var P = getPreset();
    if (!P || !P[12]) return;
    var cards = P[12];
    var dPenalty = num(settings.dodgeCards.pointPenalty, 0);
    var bonus = num(settings.armorCards.bonusMultiplier, 1);
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (!c || !c.name) continue;
      var intro = c.intro == null ? '' : String(c.intro);
      if (c.type === 4 && dPenalty > 0 && !c._wbDodgeAdjusted) {
        var oldD = num(c.dianshu, 0);
        var skipZero = (settings.dodgeCards.skipZeroMultiplier && num(c.dianshu1, 1) === 0);
        // Dodge cards succeed when the final point is LOWER than the opposing point (user-confirmed in-game rule), so adding points makes dodging harder.
        var skipPositive = settings.dodgeCards.skipPositive && oldD > 0;
        if (!skipZero && !skipPositive) {
          c.dianshu = oldD + dPenalty;
          c.intro = appendNote(intro, '[平衡] 点数+' + dPenalty + '（点数越大越难闪避）');
          c._wbDodgeAdjusted = true;
          stats.dodgeCardsAdjusted++;
        }
      }
      if (c.type === 3 && bonus > 1 && !c._wbArmorAdjusted && !c._wbArmorSkipped) {
        var oldX = Number(c.xiaoguo);
        if (isFinite(oldX) && oldX > 0 && /([0-9]+(?:[.][0-9]+)?)倍点数的护甲/.test(intro)) {
          // Only boost cards whose scaled effect is armor alone. Hybrid cards (armor + poison / damage / mana / etc.) use the same xiaoguo field for every scaled effect, so boosting them would also boost unrelated effects.
          var scaled = intro.match(/[0-9]+(?:[.][0-9]+)?倍点数/g) || [];
          if (settings.armorCards.onlyPureArmor && scaled.length !== 1) {
            c._wbArmorSkipped = true;
            stats.armorCardsSkipped++;
          } else {
            var newX = round2(oldX * bonus);
            c.xiaoguo = newX;
            c.intro = intro.replace(/([0-9]+(?:[.][0-9]+)?)倍点数的护甲/g, newX + '倍点数的护甲');
            c.intro = appendNote(c.intro, '[平衡] 护甲效果 x' + bonus);
            c._wbArmorAdjusted = true;
            stats.armorCardsAdjusted++;
          }
        }
      }
    }
  }

  function patchMimic() {
    var P = getPreset();
    if (!P || !P[6]) return;
    var mimic = P[6][1001];
    if (!mimic) return;
    try {
      mimic.dropEnabled = true;
      var g = num(settings.mimic.rewardGold, 0);
      var x = num(settings.mimic.rewardExp, 0);
      if (g > num(mimic.dropGold, 0)) mimic.dropGold = g;
      if (x > num(mimic.dropExp, 0)) mimic.dropExp = x;
      mimic._wbPatched = true;
    } catch (e) { err(e); }
  }

  function patchStatusPreset() {
    var P = getPreset();
    if (!P || !P[10]) return;
    try {
      var s33 = P[10][33];
      if (s33 && num(s33.totalDuration, 999) > settings.status.swallowTurns) {
        s33.totalDuration = settings.status.swallowTurns;
        s33.intro = appendNote(s33.intro, '[平衡] 实际持续 ' + settings.status.swallowTurns + ' 回合');
      }
      var s40 = P[10][40];
      if (s40 && num(s40.totalDuration, 999) > settings.status.chaosEyeTurns) {
        s40.totalDuration = settings.status.chaosEyeTurns;
        s40.intro = appendNote(s40.intro, '[平衡] 实际持续 ' + settings.status.chaosEyeTurns + ' 回合');
      }
      var s54 = P[10][54];
      if (s54 && num(s54.totalDuration, 999) > settings.status.visualTheftTurns) {
        s54.totalDuration = settings.status.visualTheftTurns;
        s54.intro = appendNote(s54.intro, '[平衡] 实际持续 ' + settings.status.visualTheftTurns + ' 回合');
      }
      var s1 = P[10][1];
      if (s1) s1.intro = appendNote(s1.intro, '[平衡] 层数上限 ' + settings.status.poisonLayerCapOnPlayer + '/' + settings.status.poisonLayerCapOnEnemy + '；中毒量不超过生命上限的 ' + settings.status.poisonAmountCapPercent + '%');
      var s27 = P[10][27];
      if (s27) {
        var cc = isPlainObject(settings.status.clusterTotalGainCap) ? settings.status.clusterTotalGainCap : {};
        var note27 = '[平衡] 最多 ' + settings.status.clusterMaxStacks + ' 层';
        if (cc.enabled !== false) {
          if (cc.mode === 'fixed') note27 += '；每场战斗最多获得 ' + Math.round(num(cc.fixedGains, 4)) + ' 层';
          else note27 += '；每场战斗最多获得 ' + Math.round(num(cc.highHpGains, 5)) + ' 层（生命上限 ≤' + num(cc.hpThreshold, 10) + ' 时为 ' + Math.round(num(cc.lowHpGains, 3)) + ' 层）';
        }
        s27.intro = appendNote(s27.intro, note27);
      }
    } catch (e) { err(e); }
  }

  function findStatus(battler, id) {
    try {
      var arr = battler && battler.actor && battler.actor.status;
      if (!arr) return null;
      for (var i = 0; i < arr.length; i++) if (arr[i] && arr[i].id === id) return arr[i];
    } catch (e) {}
    return null;
  }

  // v0.3.2 cluster total-gain cap helpers.
  function battlerMaxHp(battler) {
    try {
      var a = battler && battler.actor;
      if (!a) return null;
      var v = a.MaxHP;
      if (v == null) v = a.maxHP;
      if (v == null) v = a.maxhp;
      var n = Number(v);
      return isFinite(n) ? n : null;
    } catch (e) { return null; }
  }
  // Per-battler, per-battle record of cluster layers gained through addStatus(27).
  // The cap is resolved once per battle (from MaxHP in 'hp' mode) and then frozen.
  function clusterGainState(battler) {
    var B = root.GameBattle || null;
    var round = num(B && B.battleRound, 0);
    var g = battler.__wbClusterGainState;
    if (!g || g.battle !== B || round < g.round) {
      var rule = isPlainObject(settings.status.clusterTotalGainCap) ? settings.status.clusterTotalGainCap : {};
      var cap = 0;
      if (rule.mode === 'fixed') {
        cap = Math.max(0, Math.round(num(rule.fixedGains, 4)));
      } else {
        var hp = battlerMaxHp(battler);
        var thr = num(rule.hpThreshold, 10);
        var high = Math.max(0, Math.round(num(rule.highHpGains, 5)));
        var low = Math.max(0, Math.round(num(rule.lowHpGains, 3)));
        cap = (hp != null && hp <= thr) ? low : high;
      }
      g = { battle: B, round: round, gained: 0, cap: cap };
      battler.__wbClusterGainState = g;
    }
    g.round = round;
    return g;
  }

  function normalizeBattler(battler) {
    if (!battler || !battler.actor || !battler.actor.status) return;
    var arr = battler.actor.status;
    var isPlayer = battler.isEnemy === false;
    for (var i = 0; i < arr.length; i++) {
      var st = arr[i];
      if (!st) continue;
      if (st.id === 38) {
        try {
          var normalBind = root.GameData.newModuleData(10, 30);
          normalBind.fromBattlerID = st.fromBattlerID;
          normalBind.currentLayer = Math.min(st.currentLayer || 1, num(settings.status.bindTurns, 2));
          normalBind.currentDuration = settings.status.bindTurns;
          arr[i] = normalBind;
          st = normalBind;
          stats.bindsConverted++;
        } catch (e) { err(e); }
      }
      if (st.id === 1) {
        var cap = isPlayer ? settings.status.poisonLayerCapOnPlayer : settings.status.poisonLayerCapOnEnemy;
        if (num(st.currentLayer, 0) > cap) st.currentLayer = cap;
      }
      if (st.id === 27 && num(st.currentLayer, 0) > settings.status.clusterMaxStacks) st.currentLayer = settings.status.clusterMaxStacks;
      var capDur = null;
      if (st.id === 33) capDur = settings.status.swallowTurns;
      else if (st.id === 40) capDur = settings.status.chaosEyeTurns;
      else if (st.id === 54) capDur = settings.status.visualTheftTurns;
      else if (st.id === 30) capDur = settings.status.bindTurns;
      if (capDur != null && num(st.currentDuration, 0) > capDur) st.currentDuration = capDur;
    }
  }

  function normalizeAll() {
    if (!settings.enabled) return;
    try {
      if (typeof root.GameBattle === 'undefined' || !root.GameBattle) return;
      var B = root.GameBattle;
      var lists = [B.playerBattlers || [], B.enemyBattlers || []];
      for (var l = 0; l < lists.length; l++) for (var i = 0; i < lists[l].length; i++) if (lists[l][i]) normalizeBattler(lists[l][i]);
      clampPoisonVars();
    } catch (e) { err(e); }
  }

  function poisonAmountCapFor(varID) {
    var pct = Math.max(0, Math.min(100, num(settings.status.poisonAmountCapPercent, 50)));
    var B = root.GameBattle;
    if (!B || B.state !== 2 || pct <= 0) return Infinity;
    try {
      if (varID === 57) {
        var p = B.playerBattlers && B.playerBattlers[0];
        return p && p.actor ? Math.floor(num(p.actor.MaxHP, 0) * pct / 100) : Infinity;
      }
      if (varID === 58) {
        var es = B.enemyBattlers || [];
        for (var i = 0; i < es.length; i++) {
          if (es[i] && !es[i].isDead && es[i].actor) return Math.floor(num(es[i].actor.MaxHP, 0) * pct / 100);
        }
      }
    } catch (e) {}
    return Infinity;
  }

  function clampPoisonVars() {
    try {
      var player = root.Game && root.Game.player;
      var v = player && player.variable;
      if (!v || typeof v.getVariable !== 'function' || typeof v.setVariable !== 'function') return;
      [57, 58].forEach(function (id) {
        var cur = num(v.getVariable(id), 0);
        var cap = poisonAmountCapFor(id);
        if (isFinite(cap) && cur > cap) {
          v.setVariable(id, cap);
          stats.poisonAmountCapped++;
        }
      });
    } catch (e) { err(e); }
  }

  function installVariableHook() {
    try {
      var player = root.Game && root.Game.player;
      var v = player && player.variable;
      if (!v || typeof v.setVariable !== 'function' || v.setVariable.__wbWrapped) return;
      var orig = v.setVariable;
      var wrapped = function (id, value) {
        if (settings.enabled && (id === 57 || id === 58)) {
          var cap = poisonAmountCapFor(id);
          if (isFinite(cap)) {
            var n = Number(value);
            if (isFinite(n) && n > cap) { stats.poisonAmountCapped++; value = cap; }
          }
        }
        if (id === 10 || id === 11 || id === 68 || id === 69) recordBattlePoint(id, value);
        return orig.call(this, id, value);
      };
      wrapped.__wbWrapped = true;
      wrapped.__wbOrig = orig;
      v.setVariable = wrapped;
    } catch (e) { err(e); }
  }

  // ---------------------------------------------------------------------
  // Dodge guard: while our dodge card wins the point comparison (smaller
  // point wins for dodge), enemy-applied negative statuses on our side are
  // rejected. Enemy self-buffs (target is an enemy) are never touched.
  // Runtime point variables (verified in game 1.14): 10 = player final
  // point, 11 = enemy final point; 69/68 are the raw dice rolls.
  // ---------------------------------------------------------------------
  var NEGATIVE_STATUS_IDS = {
    1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 9: 1, 10: 1, 19: 1, 25: 1, 29: 1, 30: 1,
    32: 1, 33: 1, 34: 1, 37: 1, 38: 1, 40: 1, 41: 1, 43: 1, 45: 1, 54: 1,
    59: 1, 61: 1, 63: 1, 64: 1, 65: 1, 67: 1, 95: 1, 97: 1, 98: 1, 99: 1,
    100: 1, 112: 1, 115: 1, 116: 1
  };
  var dodgeState = { round: null, dodgePlayed: false, playerPoint: null, enemyPoint: null, playerRaw: null, enemyRaw: null, card: null, pointsUpdated: false, dodgeWin: false };
  var DODGE_CARDS = null;

  function buildDodgeCards() {
    var map = {};
    try {
      var P = getPreset();
      var cards = (P && P[12]) || [];
      for (var i = 0; i < cards.length; i++) {
        var c = cards[i];
        if (c && c.type === 4 && c.name) map[String(c.name).trim()] = { name: c.name, dianshu: num(c.dianshu, 0), dianshu1: num(c.dianshu1, 1) };
      }
    } catch (e) {}
    return map;
  }
  function findDodgeCardInfo(node) {
    try {
      if (!DODGE_CARDS) DODGE_CARDS = buildDodgeCards();
      var found = null;
      (function walk(n, d) {
        if (!n || d > 6 || found) return;
        if (n.text !== undefined) {
          var s = String(n.text).trim();
          if (s && DODGE_CARDS[s]) { found = DODGE_CARDS[s]; return; }
        }
        var ch = n._childs || [];
        for (var i = 0; i < ch.length; i++) walk(ch[i], d + 1);
      })(node, 0);
      return found;
    } catch (e) { return null; }
  }
  function isDodgeCardNode(node) { return !!findDodgeCardInfo(node); }
  function syncDodgeRound() {
    try {
      var B = root.GameBattle;
      var r = (B && B.state === 2) ? B.battleRound : null;
      if (r !== dodgeState.round) {
        dodgeState.round = r;
        dodgeState.dodgePlayed = false;
        dodgeState.playerPoint = null;
        dodgeState.enemyPoint = null;
        dodgeState.playerRaw = null;
        dodgeState.enemyRaw = null;
        dodgeState.card = null;
        dodgeState.pointsUpdated = false;
        dodgeState.dodgeWin = false;
      }
    } catch (e) {}
  }
  function recordBattlePoint(id, value) {
    try {
      if (!settings.enabled) return;
      var B = root.GameBattle;
      if (!B || B.state !== 2) return;
      var n = Number(value);
      if (!isFinite(n)) return;
      syncDodgeRound();
      if (id === 10) { dodgeState.playerPoint = n; if (dodgeState.dodgePlayed) dodgeState.pointsUpdated = true; }
      else if (id === 11) { dodgeState.enemyPoint = n; if (dodgeState.dodgePlayed) dodgeState.pointsUpdated = true; }
      else if (id === 69) dodgeState.playerRaw = n;
      else if (id === 68) dodgeState.enemyRaw = n;
    } catch (e) {}
  }
  function playerDodgeWinsNow() {
    if (!settings.enabled || !settings.dodgeGuard || !settings.dodgeGuard.enabled) return false;
    syncDodgeRound();
    if (dodgeState.round == null || !dodgeState.dodgePlayed || !dodgeState.pointsUpdated) return false;
    var pp = dodgeState.playerPoint, ep = dodgeState.enemyPoint;
    if (pp == null || ep == null) return false;
    // A resumed mid-battle round can roll the dice during action without writing
    // the card modifier back to var 10. Apply our recorded dodge-card modifier then.
    if (dodgeState.playerRaw != null && pp === dodgeState.playerRaw && dodgeState.card) {
      var mod = num(dodgeState.card.dianshu, 0), mult = num(dodgeState.card.dianshu1, 1);
      if (mod !== 0 || mult !== 1) pp = (pp + mod) * mult;
    }
    dodgeState.dodgeWin = pp < ep;
    return dodgeState.dodgeWin;
  }
  function isNegativeStatusID(id) {
    if (NEGATIVE_STATUS_IDS[id]) return true;
    try {
      var P = getPreset();
      var s = P && P[10] && P[10][id];
      if (s && typeof s.intro === 'string' && s.intro.indexOf('【负面】') >= 0) return true;
    } catch (e) {}
    return false;
  }
  function installCommandHook() {
    try {
      var GC = root.GameCommand;
      if (!GC || typeof GC.startUICommand !== 'function' || GC.startUICommand.__wbWrapped) return;
      var orig = GC.startUICommand;
      var wrapped = function (comp, indexType, inputMessage, onCommandExecuteOver) {
        try {
          if (settings.enabled && settings.dodgeGuard && settings.dodgeGuard.enabled && indexType === 0 && comp && typeof comp.name === 'string' && /^卡牌[123]$/.test(comp.name)) {
            syncDodgeRound();
            var info = findDodgeCardInfo(comp);
            dodgeState.dodgePlayed = !!info;
            dodgeState.card = info;
            dodgeState.pointsUpdated = false;
            dodgeState.dodgeWin = false;
          }
        } catch (e) { err(e); }
        return orig.apply(this, arguments);
      };
      wrapped.__wbWrapped = true;
      wrapped.__wbOrig = orig;
      GC.startUICommand = wrapped;
    } catch (e) { err(e); }
  }

  function installStatusHook() {
    var D = root.GameBattleData;
    if (!D || !D.addStatus || D.addStatus.__wbWrapped) return;
    var orig = D.addStatus;
    var wrapped = function (targetBattler, statusID, fromBattler, force) {
      if (!settings.enabled) return orig.apply(this, arguments);
      var targetIsPlayer = !!(targetBattler && targetBattler.isEnemy === false);
      var clusterLayerBefore = -1;
      if (targetIsPlayer && isNegativeStatusID(statusID) && playerDodgeWinsNow()) {
        stats.dodgeDebuffsBlocked++;
        log('dodge guard blocked status', statusID);
        return false;
      }
      if (statusID === 38) {
        var r = orig.call(this, targetBattler, 30, fromBattler, force);
        if (r) {
          var s30 = findStatus(targetBattler, 30);
          if (s30) s30.currentDuration = Math.max(1, num(settings.status.bindTurns, 2));
          stats.bindsConverted++;
        }
        return r;
      }
      try {
        if (targetIsPlayer && settings.mimic.blockFirstTurnDisable && fromBattler && fromBattler.actor && fromBattler.actor.id === 1001) {
          var round = (root.GameBattle && root.GameBattle.battleRound) || 0;
          if (round <= 1 && (statusID === 25 || statusID === 32 || statusID === 44)) {
            stats.mimicsBlocked++;
            return false;
          }
        }
        if (statusID === 1) {
          var cap = targetIsPlayer ? settings.status.poisonLayerCapOnPlayer : settings.status.poisonLayerCapOnEnemy;
          var p = findStatus(targetBattler, 1);
          if (p && num(p.currentLayer, 0) >= cap) { stats.poisonCapped++; return false; }
        }
        if (statusID === 27) {
          var c27 = findStatus(targetBattler, 27);
          var cur27 = c27 ? num(c27.currentLayer, 0) : 0;
          clusterLayerBefore = cur27;
          var maxStacks27 = Math.max(0, Math.round(num(settings.status.clusterMaxStacks, 2)));
          if (cur27 >= maxStacks27) { stats.clusterCapped++; return false; }
          if (isPlainObject(settings.status.clusterTotalGainCap) && settings.status.clusterTotalGainCap.enabled !== false) {
            var cg27 = clusterGainState(targetBattler);
            if (cg27.gained >= cg27.cap) { stats.clusterGainsBlocked++; return false; }
          }
        }
      } catch (e) { err(e); }
      var res = orig.apply(this, arguments);
      if (res) {
        try {
          var st = findStatus(targetBattler, statusID);
          if (statusID === 27 && clusterLayerBefore >= 0 && typeof targetBattler === 'object') {
            // One successful addStatus(27) call adds exactly one layer; count the actual increase.
            var after27 = st ? num(st.currentLayer, 0) : 0;
            var delta27 = after27 - clusterLayerBefore;
            if (delta27 < 1) delta27 = 1;
            var g27 = clusterGainState(targetBattler);
            g27.gained += delta27;
          }
          if (st) {
            var capDur = null;
            if (statusID === 33) capDur = settings.status.swallowTurns;
            else if (statusID === 40) capDur = settings.status.chaosEyeTurns;
            else if (statusID === 54) capDur = settings.status.visualTheftTurns;
            else if (statusID === 30) capDur = settings.status.bindTurns;
            if (capDur != null && num(st.currentDuration, 0) > capDur) { st.currentDuration = capDur; stats.statusDurationsTrimmed++; }
          }
        } catch (e) { err(e); }
      }
      return res;
    };
    wrapped.__wbWrapped = true;
    wrapped.__wbOrig = orig;
    D.addStatus = wrapped;
  }

  function installHitHook() {
    var D = root.GameBattleData;
    if (!D || !D.getHitResult || D.getHitResult.__wbWrapped) return;
    var orig = D.getHitResult;
    var wrapped = function (actionType, fromBattler, targetBattler, skill) {
      if (!settings.enabled || !settings.hit.enabled) return orig.apply(this, arguments);
      try {
        var fromActor = fromBattler && fromBattler.actor, toActor = targetBattler && targetBattler.actor;
        if (!fromActor || !toActor) return orig.apply(this, arguments);
        var minHit = Math.max(0, Math.min(100, num(settings.hit.minHitChance, 35)));
        var dod = Math.max(0, num(toActor.DOD, 0)) * Math.max(0, num(settings.hit.dodgeStatFactor, 0.5));
        if (actionType === 0 || (actionType === 1 && skill && fromActor.atkMode === 1 && skill === fromActor.atkSkill)) {
          var chance = Math.max(minHit, Math.min(100, num(fromActor.HIT, 100) - dod));
          return root.MathUtils.rand(100) < chance;
        }
        if (actionType === 1 && skill && num(skill.hit, 100) < 100) {
          var c = Math.max(minHit, Math.min(100, num(skill.hit, 100)));
          return root.MathUtils.rand(100) < c;
        }
      } catch (e) { err(e); }
      return orig.apply(this, arguments);
    };
    wrapped.__wbWrapped = true;
    wrapped.__wbOrig = orig;
    D.getHitResult = wrapped;
  }

  function ensureHooks() {
    try { installStatusHook(); installHitHook(); installVariableHook(); installCommandHook(); } catch (e) { err(e); }
  }

  function refreshDataPatches() {
    try { patchCards(); patchMimic(); patchStatusPreset(); } catch (e) { err(e); }
  }

  var installed = false;
  var ticks = 0;
  function ready() {
    var P = getPreset();
    return !!(P && P[10] && P[12] && P[6] && root.GameBattleData && root.GameBattle);
  }
  function tick() {
    ticks++;
    if (!ready()) return;
    refreshDataPatches();
    ensureHooks();
    normalizeAll();
    if (!installed) {
      installed = true;
      if (root.WitchBalance) root.WitchBalance.installed = true;
      try { console.log('[WitchBalance] v' + VERSION + ' installed. ' + JSON.stringify(info())); } catch (e) {}
    }
  }
  var poll = setInterval(function () {
    try { tick(); } catch (e) { err(e); }
    if (ticks > 2400) clearInterval(poll);
  }, 500);
  try { tick(); } catch (e) { err(e); }

  function info() {
    return {
      version: VERSION,
      enabled: !!settings.enabled,
      installed: installed,
      configFile: CONFIG_FILE,
      hooks: {
        addStatus: !!(root.GameBattleData && root.GameBattleData.addStatus && root.GameBattleData.addStatus.__wbWrapped),
        getHitResult: !!(root.GameBattleData && root.GameBattleData.getHitResult && root.GameBattleData.getHitResult.__wbWrapped),
        poisonVariable: !!(root.Game && root.Game.player && root.Game.player.variable && root.Game.player.variable.setVariable && root.Game.player.variable.setVariable.__wbWrapped),
        uiCommand: !!(root.GameCommand && root.GameCommand.startUICommand && root.GameCommand.startUICommand.__wbWrapped)
      },
      adjustedCards: {
        dodgeCards: stats.dodgeCardsAdjusted,
        armorCards: stats.armorCardsAdjusted,
        armorCardsSkipped: stats.armorCardsSkipped
      },
      counters: {
        poisonCapped: stats.poisonCapped,
        poisonAmountCapped: stats.poisonAmountCapped,
        dodgeDebuffsBlocked: stats.dodgeDebuffsBlocked,
        bindsConverted: stats.bindsConverted,
        clusterCapped: stats.clusterCapped,
        clusterGainsBlocked: stats.clusterGainsBlocked,
        statusDurationsTrimmed: stats.statusDurationsTrimmed,
        mimicsBlocked: stats.mimicsBlocked,
        errors: stats.errors
      },
      settings: settings
    };
  }

  root.WitchBalance = {
    version: VERSION,
    installed: installed,
    info: info,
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
    normalizeNow: normalizeAll,
    refreshDataPatches: refreshDataPatches,
    _internal: { findStatus: findStatus, normalizeBattler: normalizeBattler, patchCards: patchCards, patchMimic: patchMimic, patchStatusPreset: patchStatusPreset, stats: stats, dodgeState: dodgeState, playerDodgeWinsNow: playerDodgeWinsNow, isDodgeCardNode: isDodgeCardNode, syncDodgeRound: syncDodgeRound, isNegativeStatusID: isNegativeStatusID, recordBattlePoint: recordBattlePoint }
  };
})(typeof window !== 'undefined' ? window : this);
