/*! WitchBalance v0.2.0 — data-driven combat balance patch for 魔女黏糊笔记.
 * Author-facing config: mod/WitchBalance/config.json
 * Runtime API: window.WitchBalance.info() / .reloadConfig() / .normalizeNow()
 */
(function (root) {
  'use strict';
  if (root.__WitchBalanceLoaded) return;
  root.__WitchBalanceLoaded = true;

  var VERSION = '0.2.0';
  var fs = null, path = null;
  try { fs = (typeof require === 'function') ? require('fs') : null; } catch (e) { fs = null; }
  try { path = (typeof require === 'function') ? require('path') : null; } catch (e) { path = null; }

  var DEFAULTS = {
    enabled: true,
    debug: false,
    dodgeCards: { pointPenalty: 2, skipPositive: true, skipZeroMultiplier: true },
    armorCards: { bonusMultiplier: 1.6, onlyPureArmor: true },
    status: {
      bindTurns: 2,
      swallowTurns: 2,
      chaosEyeTurns: 1,
      visualTheftTurns: 1,
      clusterMaxStacks: 2,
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
    bindsConverted: 0,
    clusterCapped: 0,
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
      if (s27) s27.intro = appendNote(s27.intro, '[平衡] 最多 ' + settings.status.clusterMaxStacks + ' 层');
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
        return orig.call(this, id, value);
      };
      wrapped.__wbWrapped = true;
      wrapped.__wbOrig = orig;
      v.setVariable = wrapped;
    } catch (e) { err(e); }
  }

  function installStatusHook() {
    var D = root.GameBattleData;
    if (!D || !D.addStatus || D.addStatus.__wbWrapped) return;
    var orig = D.addStatus;
    var wrapped = function (targetBattler, statusID, fromBattler, force) {
      if (!settings.enabled) return orig.apply(this, arguments);
      var targetIsPlayer = !!(targetBattler && targetBattler.isEnemy === false);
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
          if (c27 && num(c27.currentLayer, 0) >= num(settings.status.clusterMaxStacks, 2)) { stats.clusterCapped++; return false; }
        }
      } catch (e) { err(e); }
      var res = orig.apply(this, arguments);
      if (res) {
        try {
          var st = findStatus(targetBattler, statusID);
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
    try { installStatusHook(); installHitHook(); installVariableHook(); } catch (e) { err(e); }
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
        poisonVariable: !!(root.Game && root.Game.player && root.Game.player.variable && root.Game.player.variable.setVariable && root.Game.player.variable.setVariable.__wbWrapped)
      },
      adjustedCards: {
        dodgeCards: stats.dodgeCardsAdjusted,
        armorCards: stats.armorCardsAdjusted,
        armorCardsSkipped: stats.armorCardsSkipped
      },
      counters: {
        poisonCapped: stats.poisonCapped,
        poisonAmountCapped: stats.poisonAmountCapped,
        bindsConverted: stats.bindsConverted,
        clusterCapped: stats.clusterCapped,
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
    _internal: { findStatus: findStatus, normalizeBattler: normalizeBattler, patchCards: patchCards, patchMimic: patchMimic, patchStatusPreset: patchStatusPreset, stats: stats }
  };
})(typeof window !== 'undefined' ? window : this);
