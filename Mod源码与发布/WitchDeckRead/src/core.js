(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WitchDeckReadCore = factory();
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  var VERSION = '0.1.0';

  function isObject(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
  function own(object, key) { return Object.prototype.hasOwnProperty.call(object, key); }
  function clean(value) { return typeof value === 'string' ? value : ''; }

  // Validate and copy only the fields used by the reader. The native project
  // contains many placeholder records; this function never invents missing text.
  function normalizeCatalog(input) {
    if (!isObject(input) || !Array.isArray(input.keywords) || !Array.isArray(input.cards)) {
      throw new TypeError('牌意速查：目录缺少 keywords 或 cards');
    }
    var cards = [], byCardId = Object.create(null), i, k, c;
    for (i = 0; i < input.cards.length; i++) {
      c = input.cards[i];
      if (!isObject(c)) continue;
      var id = Number(c.id);
      if (!isFinite(id) || byCardId[id]) continue;
      var intro = clean(c.intro).replace(/\r\n?/g, '\n').trim();
      if (!intro) continue;
      var card = Object.freeze({ id: id, name: clean(c.name) || ('卡牌 #' + id), intro: intro });
      byCardId[id] = card;
      cards.push(card);
    }
    cards.sort(function (a, b) { return a.id - b.id; });
    var keywords = [], seen = Object.create(null);
    for (i = 0; i < input.keywords.length; i++) {
      k = input.keywords[i];
      if (!isObject(k)) continue;
      var term = clean(k.term).trim();
      var definition = clean(k.definition).replace(/\r\n?/g, '\n').trim();
      if (!term || !definition || seen[term]) continue;
      seen[term] = true;
      var defIds = Array.isArray(k.definitionCards) ? k.definitionCards : [];
      var useIds = Array.isArray(k.cards) ? k.cards : [];
      var defCards = [], usedCards = [], seenDef = Object.create(null), seenUse = Object.create(null), j, ref;
      for (j = 0; j < defIds.length; j++) { ref = Number(defIds[j]); if (byCardId[ref] && !seenDef[ref]) { seenDef[ref] = true; defCards.push(ref); } }
      for (j = 0; j < useIds.length; j++) { ref = Number(useIds[j]); if (byCardId[ref] && !seenUse[ref]) { seenUse[ref] = true; usedCards.push(ref); } }
      keywords.push(Object.freeze({
        term: term, definition: definition,
        definitionCards: Object.freeze(defCards), cards: Object.freeze(usedCards)
      }));
    }
    keywords.sort(function (a, b) { return a.term < b.term ? -1 : (a.term > b.term ? 1 : 0); });
    var meta = isObject(input.meta) ? input.meta : {};
    return Object.freeze({
      meta: Object.freeze({ title: clean(meta.title), observedVersion: clean(meta.observedVersion), snapshot: clean(meta.snapshot), cardSlots: Number(meta.cardSlots) || 0 }),
      keywords: Object.freeze(keywords), cards: Object.freeze(cards), byCardId: byCardId
    });
  }

  function ensure(catalog) {
    if (!catalog || !Array.isArray(catalog.keywords) || !Array.isArray(catalog.cards) || !catalog.byCardId) {
      throw new TypeError('牌意速查：需要 normalizeCatalog 后的目录');
    }
    return catalog;
  }

  function tokensOf(query) {
    return clean(query).toLowerCase().split(/\s+/).filter(function (token) { return token.length > 0; });
  }
  function containsAll(haystack, tokens) {
    var text = haystack.toLowerCase();
    for (var i = 0; i < tokens.length; i++) if (text.indexOf(tokens[i]) < 0) return false;
    return true;
  }

  // Search is deliberately literal and local: no fuzzy inference, no ranking
  // based on assumed card strength. Multiple tokens use AND semantics.
  function search(catalog, query) {
    ensure(catalog);
    var raw = clean(query).trim(), tokens = tokensOf(raw);
    if (!tokens.length) return { query: raw, keywords: catalog.keywords.slice(), cards: [] };
    var keywords = [], cards = [], i, k, c;
    for (i = 0; i < catalog.keywords.length; i++) {
      k = catalog.keywords[i];
      if (containsAll(k.term + '\n' + k.definition, tokens)) keywords.push(k);
    }
    for (i = 0; i < catalog.cards.length; i++) {
      c = catalog.cards[i];
      if (containsAll(c.intro, tokens)) cards.push(c);
    }
    return { query: raw, keywords: keywords, cards: cards };
  }

  function getKeyword(catalog, term) {
    ensure(catalog);
    for (var i = 0; i < catalog.keywords.length; i++) if (catalog.keywords[i].term === term) return catalog.keywords[i];
    return null;
  }
  function cardsForKeyword(catalog, keyword) {
    ensure(catalog);
    var out = [];
    if (!keyword || !Array.isArray(keyword.cards)) return out;
    for (var i = 0; i < keyword.cards.length; i++) {
      var card = catalog.byCardId[keyword.cards[i]];
      if (card) out.push(card);
    }
    return out;
  }

  // Keep a visible glossary term selected while filtering. Otherwise prefer an
  // exact title, then the first matching glossary term. Never guess a card.
  function suggestSelection(keywords, query, previous) {
    var raw = clean(query).trim(), i;
    if (!Array.isArray(keywords) || !keywords.length) return null;
    for (i = 0; i < keywords.length; i++) if (keywords[i].term === previous) return previous;
    for (i = 0; i < keywords.length; i++) if (keywords[i].term === raw) return raw;
    return keywords[0].term;
  }

  function stats(catalog) {
    ensure(catalog);
    return { keywords: catalog.keywords.length, cards: catalog.cards.length, cardSlots: catalog.meta.cardSlots || 0 };
  }
  function version() { return VERSION; }

  return Object.freeze({ VERSION: VERSION, version: version, normalizeCatalog: normalizeCatalog, search: search, getKeyword: getKeyword, cardsForKeyword: cardsForKeyword, suggestSelection: suggestSelection, stats: stats });
}));