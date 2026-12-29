'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Rules = require('../src/rules.js');
const { RULES } = Rules;

test('guide copy keeps all three comparison bands and attributes player experience', function () {
  assert.equal(Rules.version, '0.1.0');
  assert.equal(RULES.title, '骰点速查');
  assert.match(RULES.kicker, /非官方/);
  assert.deepEqual(RULES.bands.map(function (b) { return b.key; }), ['high', 'low', 'equal']);
  assert.deepEqual(RULES.bands.map(function (b) { return b.relation; }), ['我 > 敌', '我 < 敌', '我 = 敌']);
  const high = RULES.bands[0].points.map(function (p) { return p.join('：'); }).join(' ');
  const low = RULES.bands[1].points.map(function (p) { return p.join('：'); }).join(' ');
  const equal = RULES.bands[2].points.map(function (p) { return p.join('：'); }).join(' ');
  assert.match(high, /同色攻击/); assert.match(high, /单方面攻击/);
  assert.match(low, /闪避/); assert.match(low, /更低的点数/); assert.match(low, /异色攻击/); assert.match(low, /不同颜色/); assert.match(low, /抢伤害/);
  assert.match(equal, /攻击牌/); assert.match(equal, /抵消/); assert.match(equal, /闪避牌/); assert.match(equal, /无法闪避/);
  assert.match(equal, /分歧/); assert.match(equal, /对方先攻/); assert.match(equal, /实际结算/);
  assert.ok(Object.isFrozen(RULES)); assert.ok(Object.isFrozen(RULES.bands)); assert.ok(Object.isFrozen(RULES.bands[0].points[0]));
});

test('guide explicitly bounds itself and protects deliberately hidden intent', function () {
  const notes = RULES.notes.join(' ');
  assert.match(notes, /别把攻击牌的口诀套到护甲等牌上/);
  assert.match(notes, /不是官方规则表/);
  assert.match(notes, /被诅咒遮住/); assert.match(notes, /不读取、不揭开/);
  assert.match(RULES.calc.hint, /不是实时读数/); assert.match(RULES.calc.hint, /填入/);
});

test('compareDice is pure arithmetic on two valid integers', function () {
  assert.equal(Rules.compareDice(4, 2), 'high');
  assert.equal(Rules.compareDice(2, 5), 'low');
  assert.equal(Rules.compareDice(3, 3), 'equal');
  assert.equal(Rules.compareDice(-2, -5), 'high');
  assert.equal(Rules.compareDice(0, 0), 'equal');
  for (const pair of [[NaN, 2], [2, NaN], [Infinity, 2], [2.5, 2], ['4', 2], [4, null], [undefined, 2], [true, 1], [4n, 2]]) {
    assert.equal(Rules.compareDice(pair[0], pair[1]), null, 'reject ' + String(pair[0]) + ',' + String(pair[1]));
  }
});

test('manual input accepts only plain safe integers; it never guesses', function () {
  assert.equal(Rules.parseDice('4'), 4);
  assert.equal(Rules.parseDice(' 2 '), 2);
  assert.equal(Rules.parseDice('0'), 0);
  assert.equal(Rules.parseDice('-1'), -1);
  for (const raw of ['', '   ', '2.5', '1e2', '3d6', 'abc', '4 5', null, undefined, 4, {}, '9007199254740992']) {
    assert.equal(Rules.parseDice(raw), null, 'reject ' + JSON.stringify(raw));
  }
});

test('manual comparison text shows only the entered relation and static reference index', function () {
  assert.equal(Rules.comparisonText(4, 2), '4 > 2：我更高。看上面第 1 条。');
  assert.equal(Rules.comparisonText(2, 5), '2 < 5：对手更高。看上面第 2 条。');
  assert.equal(Rules.comparisonText(3, 3), '3 = 3：点数相同。看上面第 3 条。');
  assert.equal(Rules.comparisonText(NaN, 3), null);
});
