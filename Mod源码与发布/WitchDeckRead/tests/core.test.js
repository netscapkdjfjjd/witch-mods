'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Core = require('../src/core.js');
const raw = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'catalog.json'), 'utf8'));
const catalog = Core.normalizeCatalog(raw);

test('catalog counts are the filtered authoritative project snapshot', () => {
  assert.deepEqual(Core.stats(catalog), { keywords: 31, cards: 342, cardSlots: 1420 });
  assert.equal(catalog.meta.observedVersion, 'v1.14');
  assert.equal(new Set(catalog.keywords.map(k => k.term)).size, 31);
  assert.ok(catalog.keywords.every(k => k.term && k.definition && k.definitionCards.length > 0));
  assert.ok(catalog.cards.every(c => c.intro && c.name));
  assert.ok(!catalog.keywords.some(k => k.term === '回合开始时使敌人获得1层寒冷'), 'descriptive brackets without gjc flag are not glossary entries');
});

test('exact native definitions survive without rewriting', () => {
  assert.equal(Core.getKeyword(catalog, '连击').definition, '本回合可再出一张牌。');
  assert.equal(Core.getKeyword(catalog, '蓄力').definition, '每有一层蓄力下一次投掷点数+1');
  assert.equal(Core.getKeyword(catalog, '寒冷').definition, '【负面】对敌人造成伤害时减少等同于层数的伤害，并减少一半层数。');
  assert.equal(Core.getKeyword(catalog, '蛛网陷阱').definition, '对方使用闪避牌后，使其下回合获得【束缚】一回合，自身失去【蛛网陷阱】');
  assert.equal(Core.getKeyword(catalog, '不存在'), null);
});

test('literal search finds terms, definitions, and card text', () => {
  const combo = Core.search(catalog, '连击');
  assert.deepEqual(combo.keywords.map(k => k.term), ['连击', '首发连击']);
  assert.equal(combo.cards.length, 45);
  assert.equal(Core.search(catalog, '蓄力').cards.length, 9);
  assert.ok(Core.search(catalog, '护甲').cards.length > 0);
  assert.equal(Core.search(catalog, '抽牌').keywords.length, 0, 'draw a card is card text, not an invented keyword');
  assert.ok(Core.search(catalog, '抽牌').cards.length > 0);
  assert.ok(Core.search(catalog, '每回合 伤害').cards.length > 0, 'space-separated tokens are AND');
  assert.equal(Core.search(catalog, '寒 冷').cards.length, 24, 'tokens may match in different places');
  assert.deepEqual(Core.search(catalog, '  '), { query: '', keywords: catalog.keywords, cards: [] });
  assert.deepEqual(Core.search(catalog, '没有这段文字'), { query: '没有这段文字', keywords: [], cards: [] });
});

test('selection keeps visible choice and otherwise prefers exact title', () => {
  const combo = Core.search(catalog, '连').keywords;
  assert.equal(Core.suggestSelection(combo, '连', '连击'), '连击');
  assert.equal(Core.suggestSelection(combo, '连击', null), '连击');
  assert.equal(Core.suggestSelection(combo, '连', '不存在'), combo[0].term);
  assert.equal(Core.suggestSelection([], '抽牌', '连击'), null);
});

test('normalizer copies records, ignores placeholders/duplicates, is deterministic', () => {
  const c = Core.normalizeCatalog({ meta: { title: 'x', cardSlots: 4 }, keywords: [
    { term: '乙', definition: '乙义', definitionCards: [2, 999, 2], cards: [1, 404] },
    { term: '乙', definition: '重复忽略' }, { term: '', definition: '无题' }, null,
    { term: '甲', definition: '甲义', definitionCards: [1] }
  ], cards: [{ id: 1, name: '第一', intro: '甲，乙。\r\n第二行' }, { id: 2, name: '', intro: '甲。' }, { id: 2, name: '重复', intro: '忽略' }, { id: 3, name: '空白', intro: '  ' }, null, { id: 'x', intro: '坏编号' }] });
  assert.deepEqual(c.cards.map(x => x.id), [1, 2]);
  assert.equal(c.byCardId[1].intro, '甲，乙。\n第二行');
  assert.equal(c.byCardId[2].name, '卡牌 #2');
  assert.deepEqual(c.keywords.map(x => x.term), ['乙', '甲']);
  assert.deepEqual(Array.from(c.keywords[0].definitionCards), [2]);
  assert.deepEqual(Array.from(c.keywords[0].cards), [1]);
  assert.deepEqual(Array.from(Core.cardsForKeyword(c, c.keywords[0]).map(x => x.id)), [1]);
  assert.ok(Object.isFrozen(c) && Object.isFrozen(c.keywords[0]));
  assert.throws(() => Core.normalizeCatalog({}), /缺少 keywords 或 cards/);
  assert.throws(() => Core.search({}, 'x'), /normalizeCatalog/);
  assert.equal(Core.version(), '0.1.0');
});