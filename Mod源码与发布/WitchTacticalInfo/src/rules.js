(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WitchTacticalInfoRules = factory();
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  var VERSION = '0.1.0';
  // Player-facing copy. Every rule below is attributed to public player reports;
  // this is deliberately not presented as an official rule table.
  var highPoints = [['同色攻击', '使用同色攻击牌时，玩家攻略称可以单方面攻击。']];
  var lowPoints = [
    ['闪避', '可以用闪避无效对方的攻击。闪避看的是更低的点数。'],
    ['异色攻击', '用不同颜色的攻击牌，仍可抢伤害。']
  ];
  var equalPoints = [
    ['攻击牌', '会互相抵消。'],
    ['闪避牌', '无法闪避。'],
    ['口径分歧', '也有玩家称同点时对方先攻；此处保留分歧，请以实际结算为准。']
  ];
  function freezeBand(key, relation, title, points) {
    return Object.freeze({ key: key, relation: relation, title: title, points: Object.freeze(points.map(function (p) { return Object.freeze([p[0], p[1]]); })) });
  }
  var RULES = Object.freeze({
    title: '骰点速查',
    kicker: '玩家攻略速记 / 非官方',
    lead: '先比双方骰点，再看牌的颜色和类型。只解释规则，不替你出牌。',
    bands: Object.freeze([
      freezeBand('high', '我 > 敌', '我更高', highPoints),
      freezeBand('low', '我 < 敌', '对手更高', lowPoints),
      freezeBand('equal', '我 = 敌', '点数相同', equalPoints)
    ]),
    notes: Object.freeze([
      '同色 / 异色请对照卡牌颜色与类型；别把攻击牌的口诀套到护甲等牌上。',
      '摘自公开玩家攻略，不是官方规则表；版本改动时以游戏内结算为准。',
      '被诅咒遮住的敌方意图，本速查不读取、不揭开。'
    ]),
    calc: Object.freeze({
      title: '手动试算',
      hint: '不是实时读数；只算你填入的已亮出点数。',
      empty: '填入双方已经亮出的点数（整数）。',
      invalid: '只接受整数点数；请照游戏里已经亮出的数字填写。',
      clear: '清空'
    })
  });
  var KEYS = Object.freeze({ high: '>', low: '<', equal: '=' });
  var PROMPTS = Object.freeze({
    high: '我更高。看上面第 1 条。',
    low: '对手更高。看上面第 2 条。',
    equal: '点数相同。看上面第 3 条。'
  });
  // Pure arithmetic only. No randomness, game state, cards, or outcomes are consulted.
  function compareDice(mine, enemy) {
    if (typeof mine !== 'number' || typeof enemy !== 'number') return null;
    if (!Number.isInteger(mine) || !Number.isInteger(enemy)) return null;
    if (mine > enemy) return 'high';
    if (mine < enemy) return 'low';
    return 'equal';
  }
  function parseDice(raw) {
    if (typeof raw !== 'string') return null;
    var text = raw.trim();
    if (!/^-?[0-9]+$/.test(text)) return null;
    var value = Number(text);
    return Number.isSafeInteger(value) ? value : null;
  }
  function comparisonText(mine, enemy) {
    var key = compareDice(mine, enemy);
    if (!key) return null;
    return String(mine) + ' ' + KEYS[key] + ' ' + String(enemy) + '：' + PROMPTS[key];
  }
  return Object.freeze({
    version: VERSION, RULES: RULES, compareDice: compareDice, parseDice: parseDice, comparisonText: comparisonText
  });
}));
