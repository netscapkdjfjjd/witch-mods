/*! WitchDeckRead v1.14.prototype | read-only offline card glossary | source snapshot 2026-12-27 */
(function (root) {
  'use strict';
  var module = { exports: {} };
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
  var Core = module.exports;
  module = { exports: {} };
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(typeof globalThis !== 'undefined' ? globalThis : root);
  else root.WitchDeckReadUI = factory(root);
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';
  var VERSION = '0.1.0';
  var STYLE_ID = 'witch-deck-read-style';
  var STYLE_TEXT = "\n.wdr-scrim{position:fixed;inset:0;z-index:2147483000;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:28px;background:radial-gradient(ellipse at 50% 35%,rgba(79,40,64,.56) 0%,rgba(16,10,20,.84) 72%);color:#f8eee4;font-family:\"Microsoft YaHei\",\"Noto Sans SC\",\"SimHei\",sans-serif;text-align:left;line-height:1.5;-webkit-font-smoothing:antialiased}\n.wdr-scrim *,.wdr-scrim *:before,.wdr-scrim *:after{box-sizing:border-box}\n.wdr-book{position:relative;display:flex;flex-direction:column;width:min(1060px,100%);height:min(790px,100%);overflow:hidden;border:1px solid rgba(255,161,198,.35);border-radius:26px;background:linear-gradient(145deg,#281b32 0%,#1c1427 48%,#1b1321 100%);box-shadow:0 32px 90px rgba(0,0,0,.6),0 0 0 5px rgba(65,38,69,.45),inset 0 1px 0 rgba(255,255,255,.07)}\n.wdr-book:before{content:\"\";position:absolute;left:0;right:0;top:0;height:4px;background:linear-gradient(90deg,#7b3e83,#ff7dbb 40%,#f5c780 72%,#7b3e83);opacity:.9;z-index:1}\n.wdr-head{position:relative;padding:27px 36px 15px;flex:0 0 auto}\n.wdr-kicker{display:flex;align-items:center;gap:10px;margin-bottom:6px;color:#ff9dca;font-size:14px;font-weight:700;letter-spacing:3px}\n.wdr-kicker i{display:inline-block;width:18px;height:1px;background:#a86b91}\n.wdr-head h1{margin:0;color:#fff5e9;font-family:\"KaiTi\",\"STKaiti\",\"Microsoft YaHei\",serif;font-size:46px;line-height:1.18;font-weight:700;letter-spacing:5px;text-shadow:0 3px 0 rgba(10,5,14,.5),0 0 22px rgba(255,125,187,.13)}\n.wdr-sub{margin:8px 0 17px;color:#d5c2d7;font-size:16px;letter-spacing:1px}\n.wdr-tools{display:flex;gap:14px;align-items:center}\n.wdr-search{display:flex;align-items:center;gap:11px;flex:1 1 auto;height:48px;padding:0 17px;border:1px solid rgba(255,180,208,.3);border-radius:13px;background:rgba(10,7,16,.42);transition:border-color .15s,box-shadow .15s}\n.wdr-search:focus-within{border-color:#ff8ec3;box-shadow:0 0 0 3px rgba(255,125,187,.14)}\n.wdr-glyph{color:#ff8ec3;font-size:23px;line-height:1;transform:rotate(-18deg);user-select:none}\n.wdr-search input{width:100%;min-width:0;height:100%;margin:0;padding:0;border:0;outline:0;background:transparent;color:#fff5e9;font:inherit;font-size:18px;letter-spacing:.4px;appearance:none}\n.wdr-search input::placeholder{color:#aa97b1;opacity:1}\n.wdr-search input::-webkit-search-cancel-button{display:none}\n.wdr-btn{flex:0 0 auto;height:48px;padding:0 19px;border:1px solid rgba(255,180,208,.28);border-radius:13px;background:rgba(255,125,187,.07);color:#f8e6ef;font:inherit;font-size:15px;letter-spacing:1px;cursor:pointer;transition:background .15s,color .15s,border-color .15s}\n.wdr-btn:hover,.wdr-btn:focus-visible{outline:none;border-color:#ff8ec3;background:rgba(255,125,187,.17);color:#fff}\n.wdr-btn kbd{margin-left:7px;padding:2px 5px;border:1px solid rgba(255,222,235,.28);border-radius:5px;color:#c6afc9;font:11px monospace}\n.wdr-meta{display:flex;align-items:center;flex-wrap:wrap;gap:7px 14px;padding:0 36px 15px;color:#b7a5bd;font-size:13px;letter-spacing:.3px;flex:0 0 auto}\n.wdr-meta b{color:#ffa7cf;font-weight:600}\n.wdr-meta .wdr-rule{display:inline-block;width:4px;height:4px;border-radius:50%;background:#815b79;margin:0 1px}\n.wdr-notice{margin-left:auto;padding:4px 10px;border:1px solid rgba(245,199,128,.25);border-radius:20px;background:rgba(245,199,128,.06);color:#e6cda0}\n.wdr-results{display:flex;flex:1 1 auto;min-height:0;border-top:1px solid rgba(235,175,207,.13);background:linear-gradient(180deg,rgba(12,8,19,.25),rgba(12,8,19,.1))}\n.wdr-side{flex:0 0 220px;min-height:0;overflow:auto;padding:17px 14px 20px 24px;border-right:1px solid rgba(235,175,207,.13);scrollbar-width:thin;scrollbar-color:#6e506d transparent}\n.wdr-side-title{margin:2px 0 10px 10px;color:#a993af;font-size:12px;letter-spacing:2px}\n.wdr-term{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;margin:0 0 5px;padding:9px 12px 9px 14px;border:1px solid transparent;border-radius:10px;background:transparent;color:#e1d0e1;font:inherit;font-size:17px;text-align:left;cursor:pointer;transition:background .12s,color .12s}\n.wdr-term em{min-width:24px;padding:1px 6px;border-radius:10px;background:rgba(255,255,255,.055);color:#a992af;font-style:normal;font-size:11px;text-align:center}\n.wdr-term:hover,.wdr-term:focus-visible{outline:none;background:rgba(255,125,187,.09);color:#fff}\n.wdr-term.is-on{border-color:rgba(255,141,193,.36);background:linear-gradient(90deg,rgba(255,125,187,.2),rgba(255,125,187,.055));color:#fff5f9;font-weight:700;box-shadow:inset 3px 0 0 #ff8ec3}\n.wdr-term.is-on em{background:rgba(255,125,187,.22);color:#ffc3de}\n.wdr-main{flex:1 1 auto;min-width:0;min-height:0;overflow:auto;padding:24px 34px 26px 32px;scrollbar-width:thin;scrollbar-color:#6e506d transparent}\n.wdr-entry-head{display:flex;align-items:baseline;flex-wrap:wrap;gap:10px 15px;margin-bottom:11px}\n.wdr-entry-head h2{margin:0;color:#ffd0e2;font-family:\"KaiTi\",\"STKaiti\",\"Microsoft YaHei\",serif;font-size:36px;line-height:1.2;font-weight:700;letter-spacing:2px}\n.wdr-count{color:#bda7c3;font-size:13px;letter-spacing:.4px}\n.wdr-def{margin:0 0 21px;padding:16px 20px 17px;border:1px solid rgba(255,166,204,.18);border-left:3px solid #ed87b5;border-radius:4px 14px 14px 4px;background:linear-gradient(90deg,rgba(255,125,187,.095),rgba(255,125,187,.025));color:#fcf0e8;font-size:20px;line-height:1.78;white-space:pre-wrap;word-break:break-word}\n.wdr-scrim mark{padding:0 2px;border-radius:3px;background:rgba(255,190,107,.15);color:#ffcf96;font-weight:inherit}\n.wdr-label{display:flex;align-items:center;gap:10px;margin:0 0 11px;color:#e3c7d7;font-size:14px;font-weight:700;letter-spacing:1.4px}\n.wdr-label:after{content:\"\";height:1px;flex:1 1 auto;background:linear-gradient(90deg,rgba(220,158,190,.24),transparent)}\n.wdr-card{margin:0 0 9px;padding:12px 16px 13px;border:1px solid rgba(224,186,219,.105);border-radius:12px;background:rgba(255,248,255,.035)}\n.wdr-card-name{margin:0 0 4px;color:#ffa6d0;font-size:14px;font-weight:700;letter-spacing:.9px}\n.wdr-card-name small{margin-left:8px;color:#98849e;font-size:11px;font-weight:400;letter-spacing:0}\n.wdr-card-text{margin:0;color:#f3e7e1;font-size:18px;line-height:1.72;white-space:pre-wrap;word-break:break-word}\n.wdr-query-head{margin:27px 0 4px;padding-top:19px;border-top:1px  solid rgba(235,175,207,.13)}\n.wdr-query-head .wdr-label{margin-bottom:11px}\n.wdr-empty{padding:37px 10px 26px;text-align:center;color:#d4c1d5}\n.wdr-empty strong{display:block;margin-bottom:7px;color:#ffe0ec;font-family:\"KaiTi\",\"STKaiti\",serif;font-size:29px;font-weight:400;letter-spacing:2px}\n.wdr-empty p{margin:0;color:#b9a6bf;font-size:15px}\n.wdr-empty span{display:inline-block;margin-top:13px;color:#a68dab;font-size:13px}\n.wdr-foot{flex:0 0 auto;margin-top:22px;padding-top:13px;border-top:1px dashed rgba(219,174,204,.17);color:#a794ae;font-size:12px;line-height:1.8;letter-spacing:.2px}\n.wdr-foot b{color:#d9b8c9;font-weight:500}\n.wdr-side::-webkit-scrollbar,.wdr-main::-webkit-scrollbar{width:7px}\n.wdr-side::-webkit-scrollbar-thumb,.wdr-main::-webkit-scrollbar-thumb{border-radius:8px;background:#624868}\n@media(max-width:760px){.wdr-scrim{padding:10px}.wdr-book{border-radius:18px}.wdr-head{padding:22px 21px 13px}.wdr-head h1{font-size:37px}.wdr-sub{font-size:14px}.wdr-meta{padding:0 21px 12px}.wdr-notice{margin-left:0}.wdr-side{flex-basis:137px;padding:14px 8px 16px 10px}.wdr-term{font-size:15px;padding:8px 8px}.wdr-term em{display:none}.wdr-main{padding:19px 17px 21px}.wdr-glyph{display:none}.wdr-btn{padding:0 12px}.wdr-btn kbd{display:none}.wdr-def{font-size:18px;padding:13px 15px}}\n";
  var NODE_NAME = 'WitchDeckRead:牌意速查';
  var BASE_LAYOUT = { x: 416, y: 610, width: 440, height: 48, font: '荆南波波黑-Bold', fontSize: 24, color: '#ffffff', hoverColor: '#ff7dbb' };
  var REF_W = 1920, REF_H = 1080;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function highlight(text, catalog, except) {
    var terms = catalog.keywords.map(function (k) { return k.term; }).filter(function (t) { return t && t !== except; });
    terms.sort(function (a, b) { return b.length - a.length; });
    var html = escapeHtml(text);
    if (!terms.length) return html;
    var choices = terms.map(function (t) { return escapeHtml(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
    // One alternation pass: long terms win and never nest inside another mark.
    return html.replace(new RegExp(choices.join('|'), 'g'), function (matched) { return '<mark>' + matched + '</mark>'; });
  }
  function cardMarkup(card, catalog) {
    return '<div class="wdr-card"><p class="wdr-card-name">' + escapeHtml(card.name) + '<small>目录 #' + escapeHtml(card.id) + '</small></p><p class="wdr-card-text">' + highlight(card.intro, catalog, null) + '</p></div>';
  }
  function cardsMarkup(cards, catalog) {
    if (!cards.length) return '<div class="wdr-empty"><strong>这里暂时没有牌。</strong><p>原生预设里没有检出这一项的牌面。</p></div>';
    return cards.map(function (card) { return cardMarkup(card, catalog); }).join('');
  }
  function coreOf(explicit) {
    var core = explicit || (root && root.WitchDeckReadCore);
    if (!core || typeof core.search !== 'function') throw new TypeError('牌意速查：缺少只读查询内核');
    return core;
  }

  function shellMarkup(catalog, core) {
    var s = core.stats(catalog);
    return '<div class="wdr-book" role="document">' +
      '<header class="wdr-head"><div class="wdr-kicker"><i></i><span>九牌旁注</span><i></i><span>只读速查</span></div>' +
      '<h1>牌意速查</h1><p class="wdr-sub">先把关键词读明白，再决定这一回合怎么出牌。</p>' +
      '<div class="wdr-tools"><label class="wdr-search"><span class="wdr-glyph" aria-hidden="true">⌕</span>' +
      '<input type="search" autocomplete="off" spellcheck="false" aria-label="搜索关键词或牌面文字" placeholder="搜关键词或牌面文字，例如：连击、蓄力、护甲"></label>' +
      '<button type="button" class="wdr-btn" data-wdr-action="close">收起笔记 <kbd>Esc</kbd></button></div></header>' +
      '<div class="wdr-meta"><span>原生已定义词条 <b>' + s.keywords + '</b></span><span class="wdr-rule"></span><span>有说明的牌面 <b>' + s.cards + '</b></span><span class="wdr-rule"></span><span>静态原生说明 · ' + escapeHtml(catalog.meta.observedVersion || '快照') + '</span>' +
      '<span class="wdr-notice">不读取当前牌组 · 不改数值</span></div>' +
      '<div class="wdr-results" data-wdr-results></div></div>';
  }

  function renderResults(catalog, query, selectedTerm, explicitCore) {
    var core = coreOf(explicitCore);
    var result = core.search(catalog, query);
    var active = core.suggestSelection(result.keywords, query, selectedTerm);
    var selected = active ? core.getKeyword(catalog, active) : null;
    var html = '<nav class="wdr-side" aria-label="关键词列表"><div class="wdr-side-title">原生关键词</div>';
    if (result.keywords.length) {
      html += result.keywords.map(function (k) {
        return '<button type="button" class="wdr-term' + (k.term === active ? ' is-on' : '') + '" data-wdr-term="' + escapeHtml(k.term) + '"><span>' + escapeHtml(k.term) + '</span><em>' + k.cards.length + '</em></button>';
      }).join('');
    } else html += '<div class="wdr-empty"><span>没有吻合的词条</span></div>';
    html += '</nav><main class="wdr-main">';
    var hasContent = false;
    if (selected) {
      hasContent = true;
      var cards = core.cardsForKeyword(catalog, selected);
      html += '<article aria-label="' + escapeHtml(selected.term) + '释义"><div class="wdr-entry-head"><h2>' + escapeHtml(selected.term) + '</h2><span class="wdr-count">含该词的牌面 ' + cards.length + ' 条</span></div>' +
        '<p class="wdr-def">' + highlight(selected.definition, catalog, selected.term) + '</p></article>' +
        '<div class="wdr-label">哪些牌的说明里出现了它</div>' + cardsMarkup(cards, catalog);
    }
    var direct = core.search(catalog, query).cards;
    if (result.query && direct.length && !(selected && result.query === selected.term)) {
      hasContent = true;
      html += '<section class="wdr-query-head" aria-label="牌面文字检索"><div class="wdr-label">牌面检索 · ' + escapeHtml(result.query) + ' · ' + direct.length + ' 条</div>' + cardsMarkup(direct, catalog) + '</section>';
    }
    if (!hasContent) {
      html += '<div class="wdr-empty"><strong>' + (result.query ? '这一页还没有落墨。' : '笔记里暂时没有词条。') + '</strong><p>' + (result.query ? '没有找到“' + escapeHtml(result.query) + '”对应的关键词或牌面文字。' : '请检查原生目录是否完整。') + '</p><span>试试牌面上原样出现的短词，例如“抽牌”“护甲”或“寒冷”。</span></div>';
    }
    html += '<footer class="wdr-foot"><b>这是静止的速查页：</b>不读取当前九张牌，也不提供升级对比或强度排名；请以游戏内牌面为准。左侧数字为含该词的牌面条数，不是强度。<br>牌名取自原生图标文件名，仅供辨认。只读原生目录 ' + catalog.meta.cardSlots + ' 个卡槽，其中 ' + catalog.cards.length + ' 条有牌面说明；其余空白预设不展示。</footer></main>';
    return html;
  }

  function createOverlay(options) {
    if (!options || typeof options !== 'object') options = {};
    var doc = options.document || (root && root.document);
    if (!doc || typeof doc.createElement !== 'function' || !doc.body) throw new TypeError('牌意速查：缺少可用 document');
    var core = coreOf(options.core);
    var catalog = options.catalog; core.stats(catalog);
    var state = { open: false, disposed: false, root: null, style: null, query: '', selected: null, previousFocus: null, errorCount: 0 };
    var initial = core.getKeyword(catalog, options.initialKeyword) ? options.initialKeyword : null;
    state.selected = core.suggestSelection(catalog.keywords, '', initial);

    function resultsEl() { return state.root && typeof state.root.querySelector === 'function' ? state.root.querySelector('[data-wdr-results]') : null; }
    function syncSelection() {
      var result = core.search(catalog, state.query);
      state.selected = core.suggestSelection(result.keywords, state.query, state.selected);
    }
    function render() {
      syncSelection();
      var host = resultsEl();
      if (host) host.innerHTML = renderResults(catalog, state.query, state.selected, core);
    }
    function stop(event) { try { if (event && typeof event.stopPropagation === 'function') event.stopPropagation(); } catch (_) {} }
    function findTerm(target) {
      var node = target;
      while (node && node !== state.root) {
        if (node.dataset && node.dataset.wdrTerm) return node.dataset.wdrTerm;
        if (typeof node.getAttribute === 'function') { var attr = node.getAttribute('data-wdr-term'); if (attr) return attr; }
        node = node.parentNode;
      }
      return null;
    }
    function findAction(target) {
      var node = target;
      while (node && node !== state.root) {
        if (node.dataset && node.dataset.wdrAction) return node.dataset.wdrAction;
        if (typeof node.getAttribute === 'function') { var attr = node.getAttribute('data-wdr-action'); if (attr) return attr; }
        node = node.parentNode;
      }
      return null;
    }
    function onClick(event) {
      stop(event);
      try {
        if (findAction(event && event.target) === 'close') { close(); return; }
        var term = findTerm(event && event.target);
        if (term && core.getKeyword(catalog, term)) { state.selected = term; render(); }
      } catch (error) { state.errorCount++; }
    }
    function onInput(event) {
      try {
        var input = (event && event.target) || (state.root && state.root.querySelector('input'));
        state.query = input && typeof input.value === 'string' ? input.value : '';
        render();
      } catch (error) { state.errorCount++; }
    }
    function onKey(event) {
      stop(event);
      var key = event && (event.key || event.keyCode);
      if (key === 'Escape' || key === 'Esc' || key === 27) close();
    }
    // Keep typing/clicking in this DOM layer away from the canvas game's
    // document/window hotkeys. Do not preventDefault: search and Tab must work.
    function absorb(event) { stop(event); }
    function ensureStyle() {
      if (state.style) return;
      var node = doc.createElement('style'); node.id = STYLE_ID; node.textContent = STYLE_TEXT;
      var parent = doc.head || doc.body; if (parent && typeof parent.appendChild === 'function') parent.appendChild(node);
      state.style = node;
    }
    function open() {
      if (state.disposed || state.open) return !!state.open;
      try {
        ensureStyle();
        var element = doc.createElement('div');
        element.className = 'wdr-scrim';
        if (typeof element.setAttribute === 'function') { element.setAttribute('role', 'dialog'); element.setAttribute('aria-modal', 'true'); element.setAttribute('aria-label', '牌意速查笔记'); }
        element.innerHTML = shellMarkup(catalog, core);
        if (typeof element.addEventListener !== 'function') throw new TypeError('DOM addEventListener unavailable');
        element.addEventListener('click', onClick);
        element.addEventListener('input', onInput);
        element.addEventListener('keydown', onKey);
        element.addEventListener('keyup', absorb);
        element.addEventListener('keypress', absorb);
        element.addEventListener('mousedown', absorb);
        element.addEventListener('mouseup', absorb);
        element.addEventListener('wheel', absorb);
        state.root = element;
        state.previousFocus = doc.activeElement || null;
        doc.body.appendChild(element);
        if (typeof doc.addEventListener === 'function') doc.addEventListener('keydown', onKey);
        state.open = true; render();
        var input = typeof element.querySelector === 'function' ? element.querySelector('input') : null;
        if (input && typeof input.focus === 'function') { try { input.focus(); if (typeof input.setSelectionRange === 'function') input.setSelectionRange(state.query.length, state.query.length); } catch (_) {} }
        return true;
      } catch (error) { state.errorCount++; if (state.root) { try { doc.body.removeChild(state.root); } catch (_) {} } state.root = null; state.open = false; return false; }
    }
    function close() {
      if (!state.open) return false;
      var element = state.root; state.root = null; state.open = false;
      try { if (typeof doc.removeEventListener === 'function') doc.removeEventListener('keydown', onKey); } catch (_) {}
      try { if (element && typeof element.removeEventListener === 'function') { element.removeEventListener('click', onClick); element.removeEventListener('input', onInput); element.removeEventListener('keydown', onKey); element.removeEventListener('keyup', absorb); element.removeEventListener('keypress', absorb); element.removeEventListener('mousedown', absorb); element.removeEventListener('mouseup', absorb); element.removeEventListener('wheel', absorb); } } catch (_) {}
      try { if (element && element.parentNode === doc.body) doc.body.removeChild(element); } catch (_) {}
      try { if (element) element.innerHTML = ''; } catch (_) {}
      var previous = state.previousFocus; state.previousFocus = null;
      try { if (previous && previous !== doc.body && typeof previous.focus === 'function') previous.focus(); } catch (_) {}
      return true;
    }
    function dispose() {
      if (state.disposed) return;
      close(); state.disposed = true;
      if (state.style) { try { var p = state.style.parentNode; if (p && typeof p.removeChild === 'function') p.removeChild(state.style); } catch (_) {} state.style = null; }
    }
    function getState() { return { open: state.open, disposed: state.disposed, query: state.query, selected: state.selected, mounted: !!(state.root && state.open), errorCount: state.errorCount }; }

    return Object.freeze({ open: open, close: close, dispose: dispose, getState: getState, isOpen: function () { return state.open; } });
  }

  function finitePositive(value) { return typeof value === 'number' && isFinite(value) && value > 0; }
  function alive(node) { try { return !!node && node.destroyed !== true && node.isDisposed !== true; } catch (_) { return false; } }

  // Optional native entry text. This is the only game-facing surface: a text
  // button on the already-open settings panel. No gameplay method is called.
  function createNativeUI(options) {
    if (!options || typeof options !== 'object') options = {};
    var host = options.global || options.window || root || {};
    var timers = options.timers || host;
    var pollMs = options.pollMs === 0 ? 0 : (finitePositive(options.pollMs) ? options.pollMs : 200);
    var uiId = options.uiId === undefined ? 6 : options.uiId;
    var state = { started: false, disposed: false, timer: null, record: null, overlay: null, ownsOverlay: false, missing: [], errorCount: 0, lastError: null, lastLog: '' };

    function log(level, message) { try { var fn = options.log; var line = '[WitchDeckRead] ' + message; if (typeof fn === 'function') fn(line); else if (fn && typeof fn[level] === 'function') fn[level](line); } catch (_) {} }
    function report(error, where) {
      state.errorCount++; var message = error && error.message ? String(error.message) : String(error);
      state.lastError = { where: where, message: message }; var key = where + '|' + message;
      if (key !== state.lastLog) { state.lastLog = key; log('error', '[' + where + '] ' + message); }
    }
    function pick(object, key) { try { return object == null ? undefined : object[key]; } catch (_) { return undefined; } }

    function environment() {
      var env = { ui: null, laya: null, missing: [], ready: false };
      try {
        var api = typeof options.getGameAPI === 'function' ? options.getGameAPI() : options.getGameAPI;
        if (api == null) api = host;
        var gameUI = pick(api, 'GameUI') || pick(host, 'GameUI');
        env.laya = pick(api, 'Laya') || pick(host, 'Laya');
        if (!gameUI || typeof gameUI.get !== 'function') env.missing.push('GameUI.get');
        else { env.ui = gameUI.get(uiId); if (!env.ui) env.missing.push('GameUI.get(' + uiId + ')'); }
        if (!env.laya || typeof env.laya.Text !== 'function') env.missing.push('Laya.Text');
        if (env.ui && !alive(env.ui)) { env.missing.push('GameUI.get(' + uiId + ')'); env.ui = null; }
        if (env.ui && typeof env.ui.addChild !== 'function') env.missing.push('UI.addChild');
      } catch (error) { env.missing.push('GameAPI'); report(error, 'resolve'); }
      env.ready = env.missing.length === 0; return env;
    }

    function layoutFor(ui) {
      var stage = root && root.Laya && root.Laya.stage;
      var width = ui && finitePositive(ui.width) ? ui.width : (stage && finitePositive(stage.width) ? stage.width : REF_W);
      var height = ui && finitePositive(ui.height) ? ui.height : (stage && finitePositive(stage.height) ? stage.height : REF_H);
      var base = options.layout || {};
      var out = {};
      ['x', 'y', 'width', 'height', 'fontSize'].forEach(function (key) { var value = typeof base[key] === 'number' && isFinite(base[key]) ? base[key] : BASE_LAYOUT[key]; out[key] = (key === 'x' || key === 'y') ? Math.round(value * width / REF_W) : value; });
      out.font = typeof base.font === 'string' && base.font ? base.font : BASE_LAYOUT.font;
      out.color = typeof base.color === 'string' && base.color ? base.color : BASE_LAYOUT.color;
      out.hoverColor = typeof base.hoverColor === 'string' && base.hoverColor ? base.hoverColor : BASE_LAYOUT.hoverColor;
      return out;
    }
    function applyBox(node, layout) {
      if (typeof node.pos === 'function') node.pos(layout.x, layout.y); else { node.x = layout.x; node.y = layout.y; }
      if (typeof node.size === 'function') node.size(layout.width, layout.height); else { node.width = layout.width; node.height = layout.height; }
    }
    function stopEvent(event) { try { if (event && typeof event.stopPropagation === 'function') event.stopPropagation(); } catch (_) {} }

    function openOverlay() {
      if (state.disposed) return false;
      try {
        if (!state.overlay) {
          if (options.overlay && typeof options.overlay.open === 'function') state.overlay = options.overlay;
          else state.overlay = createOverlay({ document: options.document || host.document, core: options.core, catalog: options.catalog, initialKeyword: options.initialKeyword });
        }
        return state.overlay.open() !== false;
      } catch (error) { report(error, 'overlay'); return false; }
    }
    function release(record) {
      if (!record || record.released) return; record.released = true; var node = record.node, handlers = record.handlers || []; record.handlers = [];
      try { if (alive(node) && typeof node.off === 'function') for (var i = 0; i < handlers.length; i++) { (function (h) { try { node.off(h.type, node, h.fn); } catch (_) {} }(handlers[i])); } } catch (_) {}
      try { if (alive(node)) { var p = node.parent || null; if (p && typeof p.removeChild === 'function') p.removeChild(node); else if (typeof node.removeSelf === 'function') node.removeSelf(); if (typeof node.destroy === 'function') node.destroy(true); } } catch (_) {}
    }
    function mount(ui, env, layout) {
      var record = { node: null, parent: ui, layout: layout, handlers: [], released: false };
      try {
        var node = new env.laya.Text(); record.node = node;
        if (typeof node.on !== 'function') throw new TypeError('Laya.Text.on is unavailable');
        try { node.name = NODE_NAME; } catch (_) {}
        node.font = layout.font; node.fontSize = layout.fontSize; node.color = layout.color; node.align = 'left'; node.valign = 'middle'; node.mouseEnabled = true; node.text = typeof options.label === 'string' && options.label ? options.label : '牌意速查：翻开笔记  >';
        function bind(type, fn) { node.on(type, node, fn); record.handlers.push({ type: type, fn: fn }); }
        bind('mousedown', function (event) { stopEvent(event); });
        bind('mouseup', function (event) { stopEvent(event); });
        bind('mouseover', function () { if (alive(node)) node.color = layout.hoverColor; });
        bind('mouseout', function () { if (alive(node)) node.color = layout.color; });
        bind('click', function (event) { stopEvent(event); openOverlay(); });
        applyBox(node, layout); ui.addChild(node); state.record = record; state.missing = []; log('info', 'mounted on native settings UI #' + uiId);
      } catch (error) { if (state.record === record) state.record = null; release(record); report(error, 'mount'); }
    }

    function tick() {
      if (state.disposed) return getState();
      try {
        var env = environment(), record = state.record;
        if (record) {
          var intact = alive(record.node); if (intact) { try { intact = record.node.parent === record.parent; } catch (_) { intact = false; } }
          if (!intact || env.ui !== record.parent) { state.record = null; release(record); record = null; }
        }
        state.missing = env.missing.slice();
        if (!env.ui) return getState();
        if (record) { var next = layoutFor(env.ui); if (next.x !== record.layout.x || next.y !== record.layout.y || next.width !== record.layout.width || next.height !== record.layout.height) { applyBox(record.node, next); record.layout = next; } return getState(); }
        if (env.ready) mount(env.ui, env, layoutFor(env.ui));
      } catch (error) { report(error, 'tick'); }
      return getState();
    }
    function stopTimer() { var id = state.timer; state.timer = null; if (id === null) return; try { if (typeof timers.clearInterval === 'function') timers.clearInterval(id); } catch (_) {} }
    function start() {
      if (state.disposed) return false; if (state.started) return true; state.started = true; tick();
      if (pollMs > 0 && state.timer === null) { try { var id = timers.setInterval(function () { tick(); }, pollMs); state.timer = id === undefined ? null : id; } catch (error) { report(error, 'timer'); } }
      return true;
    }
    function dispose() {
      if (state.disposed) return getState(); state.disposed = true; state.started = false; stopTimer(); var record = state.record; state.record = null; if (record) release(record);
      if (state.overlay) { try { if (typeof state.overlay.dispose === 'function') state.overlay.dispose(); else if (typeof state.overlay.close === 'function') state.overlay.close(); } catch (_) {} }
      state.overlay = null; return getState();
    }
    function getState() {
      var mounted = !!(state.record && !state.record.released && alive(state.record.node));
      return { version: VERSION, phase: state.disposed ? 'disposed' : (mounted ? 'mounted' : (state.started ? 'waiting' : 'stopped')), started: state.started, disposed: state.disposed, mounted: mounted, uiId: uiId, waitingFor: state.missing.slice(), overlayOpen: !!(state.overlay && state.overlay.isOpen && state.overlay.isOpen()), errorCount: state.errorCount, lastError: state.lastError ? { where: state.lastError.where, message: state.lastError.message } : null };
    }

    var controller = { version: VERSION, start: start, tick: tick, refresh: tick, dispose: dispose, openOverlay: openOverlay, getState: getState };
    if (options.autoStart !== false) start();
    return Object.freeze(controller);
  }

  return Object.freeze({ VERSION: VERSION, STYLE_TEXT: STYLE_TEXT, escapeHtml: escapeHtml, shellMarkup: shellMarkup, renderResults: renderResults, cardsForKeyword: function (catalog, term, explicitCore) { var core = coreOf(explicitCore); return core.cardsForKeyword(catalog, core.getKeyword(catalog, term)); }, createOverlay: createOverlay, createNativeUI: createNativeUI });
}));
  var UI = module.exports;
  if (!root || (typeof root !== "object" && typeof root !== "function")) return;
  var catalog = {
  "meta": {
    "schema": 1,
    "title": "魔女黏糊笔记",
    "observedVersion": "v1.14",
    "source": "静态解密项目数据副本 startup-research.json；只读取资产，不连接游戏进程",
    "snapshot": "2026-12-27",
    "cardSlots": 1420,
    "describedCards": 342
  },
  "keywords": [
    {
      "term": "白色粘液",
      "definition": "【诅咒牌】无法打出。",
      "defined": true,
      "definitionCards": [
        15069
      ],
      "cards": [
        15069
      ]
    },
    {
      "term": "被吞食",
      "definition": "当你的投掷点数≤3时，无法使用攻击牌，法术牌和闪避牌。",
      "defined": true,
      "definitionCards": [
        15016,
        15053,
        15076
      ],
      "cards": [
        15016,
        15053,
        15076
      ]
    },
    {
      "term": "盯",
      "definition": "对方出牌时，重掷对方的骰子。",
      "defined": true,
      "definitionCards": [
        15031
      ],
      "cards": [
        15031
      ]
    },
    {
      "term": "冻结",
      "definition": "无法行动。",
      "defined": true,
      "definitionCards": [
        2105
      ],
      "cards": [
        2105
      ]
    },
    {
      "term": "法力回复",
      "definition": "每回合回复等同于层数的法力。",
      "defined": true,
      "definitionCards": [
        3008
      ],
      "cards": [
        3008,
        15056
      ]
    },
    {
      "term": "法力枯竭",
      "definition": "回合结束时失去所有法力。",
      "defined": true,
      "definitionCards": [
        3002
      ],
      "cards": [
        3002
      ]
    },
    {
      "term": "寒冷",
      "definition": "【负面】对敌人造成伤害时减少等同于层数的伤害，并减少一半层数。",
      "defined": true,
      "definitionCards": [
        2003,
        2004,
        2007,
        2008,
        2011,
        2012,
        2102,
        2104,
        2105,
        3010,
        4010,
        4011,
        4012,
        15026,
        15045,
        15046,
        15095
      ],
      "cards": [
        107,
        2003,
        2004,
        2005,
        2007,
        2008,
        2009,
        2011,
        2012,
        2102,
        2104,
        2105,
        2107,
        3010,
        4010,
        4011,
        4012,
        4101,
        4102,
        15026,
        15045,
        15046,
        15094,
        15095
      ]
    },
    {
      "term": "集群",
      "definition": "生命归零时立即回满生命，并失去一层集群。",
      "defined": true,
      "definitionCards": [
        15033,
        15034
      ],
      "cards": [
        15006,
        15024,
        15025,
        15032,
        15033,
        15034
      ]
    },
    {
      "term": "坚固",
      "definition": "每有一层坚固受到伤害减1。",
      "defined": true,
      "definitionCards": [
        6107,
        7009
      ],
      "cards": [
        6107,
        7009
      ]
    },
    {
      "term": "结界",
      "definition": "抵消一次伤害并减少一层结界。",
      "defined": true,
      "definitionCards": [
        1011,
        7010,
        7013,
        7106,
        7107
      ],
      "cards": [
        1011,
        7010,
        7013,
        7106,
        7107
      ]
    },
    {
      "term": "连击",
      "definition": "本回合可再出一张牌。",
      "defined": true,
      "definitionCards": [
        12,
        99,
        101,
        102,
        103,
        104,
        1079,
        1080,
        1081,
        1082,
        1083,
        1084,
        1085,
        1086,
        1087,
        1095,
        1097,
        2013,
        3010,
        3015,
        3102,
        4003,
        4006,
        4009,
        4012,
        4013,
        4019,
        4023,
        4026,
        4101,
        4102,
        5013,
        5014,
        6011,
        7012,
        8013
      ],
      "cards": [
        12,
        99,
        101,
        102,
        103,
        104,
        1079,
        1080,
        1081,
        1082,
        1083,
        1084,
        1085,
        1086,
        1087,
        1095,
        1097,
        2008,
        2013,
        3010,
        3015,
        3102,
        4001,
        4003,
        4004,
        4006,
        4007,
        4009,
        4010,
        4012,
        4013,
        4019,
        4021,
        4023,
        4024,
        4026,
        4101,
        4102,
        4103,
        5013,
        5014,
        5107,
        6011,
        7012,
        8013
      ]
    },
    {
      "term": "临时金币",
      "definition": "视为金币，在战斗中优先被消耗，战斗结束时消失。",
      "defined": true,
      "definitionCards": [
        8004,
        8012,
        8013,
        8102
      ],
      "cards": [
        8004,
        8012,
        8013,
        8102
      ]
    },
    {
      "term": "流血",
      "definition": "【负面】拼点时受到等同于层数的真实伤害，回合结束时减少一层。",
      "defined": true,
      "definitionCards": [
        111,
        4004,
        4005,
        4006,
        6001,
        6004,
        6005,
        6007,
        6008,
        6011,
        6101,
        6107,
        15048,
        15060,
        15080,
        15083,
        15092
      ],
      "cards": [
        107,
        111,
        2107,
        4004,
        4005,
        4006,
        4015,
        4101,
        4102,
        6001,
        6004,
        6005,
        6007,
        6008,
        6011,
        6101,
        6106,
        6107,
        15048,
        15060,
        15080,
        15083,
        15092
      ]
    },
    {
      "term": "迷雾",
      "definition": "【诅咒】无法看见对方出牌。",
      "defined": true,
      "definitionCards": [
        15064
      ],
      "cards": [
        15061,
        15064
      ]
    },
    {
      "term": "群攻",
      "definition": "造成的伤害会使【集群】的回复量减少。",
      "defined": true,
      "definitionCards": [
        29,
        105,
        3101,
        3108,
        4106,
        7102,
        15085
      ],
      "cards": [
        29,
        105,
        3101,
        3108,
        4106,
        7102,
        15085
      ]
    },
    {
      "term": "燃烧",
      "definition": "【负面】每回合结束时受到等同于层数的法术伤害，拼点胜利或对方跳过回合时清除。",
      "defined": true,
      "definitionCards": [
        2001,
        2002,
        2008,
        2009,
        2013,
        2101,
        2104,
        2106,
        4007,
        4008,
        4009,
        4105,
        7008,
        15011,
        15021,
        15025,
        15026,
        15030,
        15034,
        15062,
        15085
      ],
      "cards": [
        107,
        2001,
        2002,
        2005,
        2006,
        2008,
        2009,
        2013,
        2014,
        2101,
        2104,
        2106,
        2107,
        4007,
        4008,
        4009,
        4015,
        4101,
        4102,
        4105,
        7008,
        15011,
        15021,
        15025,
        15026,
        15030,
        15034,
        15062,
        15085
      ]
    },
    {
      "term": "闪避",
      "definition": "拼点，若点数小于对方，则闪避这次攻击牌或法术牌。",
      "defined": true,
      "definitionCards": [
        4,
        18,
        23,
        112,
        2006,
        3009,
        3011,
        3106,
        4016,
        5002,
        5007,
        5104,
        5106,
        6007,
        7001,
        7010,
        7106,
        8011,
        8105,
        15002,
        15011,
        15018,
        15041,
        15059,
        15063,
        15071,
        15087
      ],
      "cards": [
        4,
        18,
        23,
        29,
        112,
        2006,
        3009,
        3011,
        3106,
        4016,
        4106,
        5002,
        5004,
        5007,
        5011,
        5101,
        5102,
        5104,
        5105,
        5106,
        6007,
        6014,
        7001,
        7010,
        7106,
        7108,
        8011,
        8105,
        15002,
        15008,
        15011,
        15015,
        15018,
        15029,
        15041,
        15059,
        15061,
        15063,
        15071,
        15087,
        15090
      ]
    },
    {
      "term": "首发连击",
      "definition": "第一次使用时本回合可再出一张牌。",
      "defined": true,
      "definitionCards": [
        4001,
        4004,
        4007,
        4010,
        4021,
        4103
      ],
      "cards": [
        4001,
        4004,
        4007,
        4010,
        4021,
        4103
      ]
    },
    {
      "term": "束缚",
      "definition": "无法使用闪避牌与攻击牌。",
      "defined": true,
      "definitionCards": [
        15009,
        15013,
        15023,
        15027,
        15028,
        15047,
        15074
      ],
      "cards": [
        15013,
        15023,
        15027,
        15028,
        15047,
        15074
      ]
    },
    {
      "term": "缩小",
      "definition": "使用攻击牌和闪避牌时点数变成1，使用行动牌后点数-2。",
      "defined": true,
      "definitionCards": [
        15072
      ],
      "cards": [
        15072
      ]
    },
    {
      "term": "糖浆",
      "definition": "更好吃一点。",
      "defined": true,
      "definitionCards": [
        15075
      ],
      "cards": [
        15075,
        15077
      ]
    },
    {
      "term": "温差",
      "definition": "每有一层温差，获得寒冷时额外获得一层寒冷，受到燃烧伤害+1。",
      "defined": true,
      "definitionCards": [
        2004
      ],
      "cards": [
        2004
      ]
    },
    {
      "term": "蓄力",
      "definition": "每有一层蓄力下一次投掷点数+1",
      "defined": true,
      "definitionCards": [
        17,
        103,
        15067
      ],
      "cards": [
        17,
        103,
        7004,
        7005,
        7009,
        7103,
        7104,
        15067,
        15079
      ]
    },
    {
      "term": "眩晕",
      "definition": "无法行动。",
      "defined": true,
      "definitionCards": [
        15093
      ],
      "cards": [
        15093
      ]
    },
    {
      "term": "易伤",
      "definition": "【负面】每有一层易伤受到伤害加1。",
      "defined": true,
      "definitionCards": [
        2010,
        5009,
        5010,
        5102,
        5103,
        5107,
        15016,
        15019,
        15020,
        15041,
        15047,
        15048,
        15057
      ],
      "cards": [
        2010,
        5009,
        5010,
        5102,
        5103,
        5107,
        15016,
        15019,
        15020,
        15041,
        15047,
        15048,
        15049,
        15057
      ]
    },
    {
      "term": "增伤",
      "definition": "每有一层增伤使用伤害牌击中敌人时造成伤害加1。",
      "defined": true,
      "definitionCards": [
        3008,
        3015,
        3104,
        3108,
        15057,
        15086,
        15090
      ],
      "cards": [
        3008,
        3014,
        3015,
        3104,
        3108,
        5005,
        5103,
        15057,
        15086,
        15090
      ]
    },
    {
      "term": "粘液",
      "definition": "投掷点数×0.5，持续至下回合结束。",
      "defined": true,
      "definitionCards": [
        15007,
        15008
      ],
      "cards": [
        15007,
        15008,
        15069
      ]
    },
    {
      "term": "中毒",
      "definition": "【负面】每回合结束时增加等同于层数的中毒量，并减少一层中毒。",
      "defined": true,
      "definitionCards": [
        4001,
        4002,
        4003,
        4025,
        5006,
        5007,
        5008,
        5010,
        5012,
        5013,
        5014,
        5106,
        5107,
        15003,
        15005,
        15008,
        15046,
        15071,
        15083
      ],
      "cards": [
        107,
        1095,
        2107,
        4001,
        4002,
        4003,
        4015,
        4025,
        4101,
        4102,
        5006,
        5007,
        5008,
        5010,
        5012,
        5013,
        5014,
        5015,
        5106,
        5107,
        15003,
        15005,
        15008,
        15017,
        15035,
        15046,
        15056,
        15071,
        15083,
        15088
      ]
    },
    {
      "term": "蛛网陷阱",
      "definition": "对方使用闪避牌后，使其下回合获得【束缚】一回合，自身失去【蛛网陷阱】",
      "defined": true,
      "definitionCards": [
        15009
      ],
      "cards": [
        15009
      ]
    },
    {
      "term": "自爆",
      "definition": "回合结束时降低一层，层数归零时根据自身剩余生命对双方造成等量真实伤害。",
      "defined": true,
      "definitionCards": [
        15021
      ],
      "cards": [
        15021
      ]
    },
    {
      "term": "自动护甲",
      "definition": "回合开始时获得等同于层数的护甲。",
      "defined": true,
      "definitionCards": [
        8010
      ],
      "cards": [
        8010
      ]
    }
  ],
  "cards": [
    {
      "id": 1,
      "name": "ka01",
      "intro": "造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/ka01.png",
      "keywords": []
    },
    {
      "id": 2,
      "name": "ka02",
      "intro": "造成1.5倍点数的法术伤害。",
      "icon": "asset/image/卡牌/ka02.png",
      "keywords": []
    },
    {
      "id": 3,
      "name": "ka03",
      "intro": "点数+1，\n获得1倍点数的护甲。",
      "icon": "asset/image/卡牌/ka03.png",
      "keywords": []
    },
    {
      "id": 4,
      "name": "ka04",
      "intro": "闪避",
      "icon": "asset/image/卡牌/ka04.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 5,
      "name": "治疗",
      "intro": "回复1倍点数的生命。",
      "icon": "asset/image/卡牌/治疗.png",
      "keywords": []
    },
    {
      "id": 11,
      "name": "ka011",
      "intro": "回复1倍点数的生命，\n本回合受到伤害+2。",
      "icon": "asset/image/卡牌/ka011.png",
      "keywords": []
    },
    {
      "id": 12,
      "name": "ka012",
      "intro": "连击，抽牌",
      "icon": "asset/image/卡牌/ka012.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 13,
      "name": "ka013",
      "intro": "点数+1，\n造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/ka013.png",
      "keywords": []
    },
    {
      "id": 14,
      "name": "ka014",
      "intro": "点数+2，\n造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/ka014.png",
      "keywords": []
    },
    {
      "id": 15,
      "name": "法术冲击",
      "intro": "点数×1.5，\n造成1倍点数的法术伤害。",
      "icon": "asset/image/卡牌/法术冲击.png",
      "keywords": []
    },
    {
      "id": 16,
      "name": "ka016",
      "intro": "回复1倍点数的法力，\n本回合受到法术伤害-2。",
      "icon": "asset/image/卡牌/ka016.png",
      "keywords": []
    },
    {
      "id": 17,
      "name": "上发条",
      "intro": "点数+1，获得1倍点数的【蓄力】。",
      "icon": "asset/image/卡牌/上发条.png",
      "keywords": [
        "蓄力"
      ]
    },
    {
      "id": 18,
      "name": "呼吸法",
      "intro": "闪避，\n闪避成功后回复1倍点数的生命。",
      "icon": "asset/image/卡牌/呼吸法.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 19,
      "name": "被子守护",
      "intro": "获得1倍点数的护甲，\n本回合结束时不会减少一半的护甲。",
      "icon": "asset/image/卡牌/被子守护.png",
      "keywords": []
    },
    {
      "id": 20,
      "name": "不明药剂",
      "intro": "造成1点法术伤害，\n施加1倍点数的层数的随机负面状态。",
      "icon": "asset/image/卡牌/不明药剂.png",
      "keywords": []
    },
    {
      "id": 21,
      "name": "齿轮刀",
      "intro": "造成1倍点数的物理伤害，本场战斗使用齿轮刀时点数+2，上限+4。",
      "icon": "asset/image/卡牌/齿轮刀.png",
      "keywords": []
    },
    {
      "id": 22,
      "name": "餐叉",
      "intro": "若你的手牌没有相同类型的牌则点数+3，造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/餐叉.png",
      "keywords": []
    },
    {
      "id": 23,
      "name": "潜行",
      "intro": "若手牌中没有攻击牌和法术牌则点数-3。闪避。",
      "icon": "asset/image/卡牌/潜行.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 24,
      "name": "炸弹",
      "intro": "造成1倍点数的物理伤害，\n拼点失败时使对方受到1倍点数的真实伤害。",
      "icon": "asset/image/卡牌/炸弹.png",
      "keywords": []
    },
    {
      "id": 25,
      "name": "追踪飞弹",
      "intro": "点数×0.5，\n造成3~6次1倍点数的法术伤害",
      "icon": "asset/image/卡牌/追踪飞弹.png",
      "keywords": []
    },
    {
      "id": 26,
      "name": "变大",
      "intro": "点数-1，\n本场战斗骰子最大值+1，获得1倍点数的护甲。",
      "icon": "asset/image/卡牌/变大.png",
      "keywords": []
    },
    {
      "id": 27,
      "name": "镰刀",
      "intro": "本场战斗第一次使用镰刀时点数+4。\n造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/镰刀.png",
      "keywords": []
    },
    {
      "id": 28,
      "name": "烟雾",
      "intro": "根据你的点数降低敌方等量点数。",
      "icon": "asset/image/卡牌/烟雾.png",
      "keywords": []
    },
    {
      "id": 29,
      "name": "闪光术",
      "intro": "群攻，无视闪避，\n造成1倍点数的法术伤害。",
      "icon": "asset/image/卡牌/闪光术.png",
      "keywords": [
        "群攻",
        "闪避"
      ]
    },
    {
      "id": 30,
      "name": "云掌",
      "intro": "点数-10，点数×-1，\n造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/云掌.png",
      "keywords": []
    },
    {
      "id": 31,
      "name": "风刃",
      "intro": "点数×0.5，造成（12-点数）的法术伤害。",
      "icon": "asset/image/卡牌/风刃.png",
      "keywords": []
    },
    {
      "id": 32,
      "name": "泡澡",
      "intro": "回复2点生命，清除自身负面状态。",
      "icon": "asset/image/卡牌/泡澡.png",
      "keywords": []
    },
    {
      "id": 33,
      "name": "双菜刀",
      "intro": "点数-2，造成1倍点数的物理伤害两次。",
      "icon": "asset/image/卡牌/双菜刀.png",
      "keywords": []
    },
    {
      "id": 34,
      "name": "快速施法",
      "intro": "造成1倍点数的法术伤害。\n抽到时本回合法术牌法力消耗-1。",
      "icon": "asset/image/卡牌/快速施法.png",
      "keywords": []
    },
    {
      "id": 35,
      "name": "屠龙宝刀",
      "intro": "若目标为首领则点数+4，\n造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/屠龙宝刀.png",
      "keywords": []
    },
    {
      "id": 99,
      "name": "幸运币",
      "intro": "随机使你的点数×2或×0.5，\n连击，抽牌",
      "icon": "asset/image/卡牌/幸运币.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 101,
      "name": "虚弱领域",
      "intro": "点数-1，根据你的点数降低敌方等量点数，连击。",
      "icon": "asset/image/卡牌/虚弱领域.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 102,
      "name": "大锅守护",
      "intro": "获得1倍点数的护甲，连击，重掷。",
      "icon": "asset/image/卡牌/大锅守护.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 103,
      "name": "浓缩精华",
      "intro": "获得1倍点数的【蓄力】，连击，重掷。",
      "icon": "asset/image/卡牌/浓缩精华.png",
      "keywords": [
        "连击",
        "蓄力"
      ]
    },
    {
      "id": 104,
      "name": "空白空白",
      "intro": "点数+1，连击，抽牌。\n本回合出牌时点数+1。",
      "icon": "asset/image/卡牌/空白空白.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 105,
      "name": "巨石",
      "intro": "点数×2.5，群攻，\n造成0.6倍点数的物理伤害。",
      "icon": "asset/image/卡牌/巨石.png",
      "keywords": [
        "群攻"
      ]
    },
    {
      "id": 106,
      "name": "物理魔法+3",
      "intro": "点数+4，\n造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/物理魔法+3.png",
      "keywords": []
    },
    {
      "id": 107,
      "name": "彩虹花",
      "intro": "点数+3，施加0.5倍点数的中毒，燃烧，寒冷，流血层数。",
      "icon": "asset/image/卡牌/彩虹花.png",
      "keywords": [
        "寒冷",
        "流血",
        "燃烧",
        "中毒"
      ]
    },
    {
      "id": 108,
      "name": "火力倾泻",
      "intro": "点数+10，\n造成1倍点数的法术伤害。",
      "icon": "asset/image/卡牌/怪物牌/火力倾泻.png",
      "keywords": []
    },
    {
      "id": 109,
      "name": "粘液斧",
      "intro": "增加点数直至超过对方的投掷点数。造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/粘液斧.png",
      "keywords": []
    },
    {
      "id": 110,
      "name": "死",
      "intro": "消耗4点法力。\n若投掷点数为最大值，则点数+45。\n造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/死.png",
      "keywords": []
    },
    {
      "id": 111,
      "name": "猩红之镰",
      "intro": "本场战斗第一次使用猩红之镰时点数×2。\n造成1倍点数的物理伤害，施加4层【流血】。",
      "icon": "asset/image/卡牌/猩红之镰.png",
      "keywords": [
        "流血"
      ]
    },
    {
      "id": 112,
      "name": "存在消除",
      "intro": "点数×0，闪避。",
      "icon": "asset/image/卡牌/存在消除.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 113,
      "name": "认知互换",
      "intro": "点数+3，获得1倍点数的护甲。\n若自身拥有负面状态则将负面状态转移给对方（每场战斗触发一次）。",
      "icon": "asset/image/卡牌/认知互换.png",
      "keywords": []
    },
    {
      "id": 114,
      "name": "法术复制",
      "intro": "触发你上一张法术牌的效果。",
      "icon": "asset/image/卡牌/法术复制.png",
      "keywords": []
    },
    {
      "id": 115,
      "name": "预言",
      "intro": "本场战斗变成你牌组中一张牌的复制。\n（点击使用，不视为出牌）",
      "icon": "asset/image/卡牌/预言.png",
      "keywords": []
    },
    {
      "id": 1001,
      "name": "ka1001",
      "intro": "重掷你的骰子。",
      "icon": "asset/image/卡牌/ka1001.png",
      "keywords": []
    },
    {
      "id": 1002,
      "name": "ka1002",
      "intro": "重掷对方骰子。",
      "icon": "asset/image/卡牌/ka1002.png",
      "keywords": []
    },
    {
      "id": 1003,
      "name": "过牌",
      "intro": "抽一张牌，若手牌满三张则随机替换一张。",
      "icon": "asset/image/卡牌/过牌.png",
      "keywords": []
    },
    {
      "id": 1004,
      "name": "增幅",
      "intro": "点数+1。",
      "icon": "asset/image/卡牌/增幅.png",
      "keywords": []
    },
    {
      "id": 1005,
      "name": "紧急防御",
      "intro": "获得2点护甲。",
      "icon": "asset/image/卡牌/紧急防御.png",
      "keywords": []
    },
    {
      "id": 1006,
      "name": "吹气",
      "intro": "使对方的点数-1",
      "icon": "asset/image/卡牌/吹气.png",
      "keywords": []
    },
    {
      "id": 1007,
      "name": "卡牌 #1007",
      "intro": "本回合法术牌法力消耗-2。",
      "icon": "",
      "keywords": []
    },
    {
      "id": 1010,
      "name": "走光",
      "intro": "使敌人的点数+3。",
      "icon": "asset/image/卡牌/走光.png",
      "keywords": []
    },
    {
      "id": 1011,
      "name": "弹刀",
      "intro": "获得1层持续一回合的【结界】。",
      "icon": "asset/image/卡牌/弹刀.png",
      "keywords": [
        "结界"
      ]
    },
    {
      "id": 1012,
      "name": "涂鸦",
      "intro": "将双方骰子值设置为6。",
      "icon": "asset/image/卡牌/涂鸦.png",
      "keywords": []
    },
    {
      "id": 1013,
      "name": "疾跑",
      "intro": "抽一张牌，若手牌满三张则随机替换一张。\n（每场战斗限4次）",
      "icon": "asset/image/卡牌/疾跑.png",
      "keywords": []
    },
    {
      "id": 1014,
      "name": "卡牌 #1014",
      "intro": "双方骰子点数×0.5",
      "icon": "",
      "keywords": []
    },
    {
      "id": 1079,
      "name": "ka012",
      "intro": "减少一半的疲劳值，\n连击，抽牌。",
      "icon": "asset/image/卡牌/ka012.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 1080,
      "name": "ka012",
      "intro": "点数-5，\n连击，抽牌。",
      "icon": "asset/image/卡牌/ka012.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 1081,
      "name": "ka012",
      "intro": "点数+5，\n连击，抽牌。",
      "icon": "asset/image/卡牌/ka012.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 1082,
      "name": "ka012",
      "intro": "点数开方，\n连击，抽牌。",
      "icon": "asset/image/卡牌/ka012.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 1083,
      "name": "ka012",
      "intro": "点数×点数，\n连击，抽牌。",
      "icon": "asset/image/卡牌/ka012.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 1084,
      "name": "ka012",
      "intro": "点数×0.5，\n连击，抽牌。",
      "icon": "asset/image/卡牌/ka012.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 1085,
      "name": "ka012",
      "intro": "点数×2，\n连击，抽牌。",
      "icon": "asset/image/卡牌/ka012.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 1086,
      "name": "ka012",
      "intro": "点数-1，\n连击，抽牌。",
      "icon": "asset/image/卡牌/ka012.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 1087,
      "name": "ka012",
      "intro": "点数+1，\n连击，抽牌。",
      "icon": "asset/image/卡牌/ka012.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 1088,
      "name": "疾跑",
      "intro": "抽一张牌，若手牌满三张则随机替换一张。\n（每回合限5次）",
      "icon": "asset/image/卡牌/疾跑.png",
      "keywords": []
    },
    {
      "id": 1089,
      "name": "过牌",
      "intro": "当你骰子点数与对方生命相同时，造成1倍点数的真实伤害。",
      "icon": "asset/image/卡牌/过牌.png",
      "keywords": []
    },
    {
      "id": 1094,
      "name": "受虐",
      "intro": "若回合结束时本牌还在手牌中，受到4点真实伤害。",
      "icon": "asset/image/卡牌/受虐.png",
      "keywords": []
    },
    {
      "id": 1095,
      "name": "肮脏",
      "intro": "增加15%生命上限的中毒量。\n连击，打出后移除。",
      "icon": "asset/image/卡牌/肮脏.png",
      "keywords": [
        "连击",
        "中毒"
      ]
    },
    {
      "id": 1097,
      "name": "被魅惑",
      "intro": "消耗30%的法力（至少为3点）\n连击，抽牌。",
      "icon": "asset/image/卡牌/被魅惑.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 1098,
      "name": "白色粘液",
      "intro": "无法打出。",
      "icon": "asset/image/卡牌/白色粘液.png",
      "keywords": []
    },
    {
      "id": 1099,
      "name": "黑手印记",
      "intro": "无法打出，无法被替换。",
      "icon": "asset/image/卡牌/黑手印记.png",
      "keywords": []
    },
    {
      "id": 1101,
      "name": "洗牌魔术",
      "intro": "重新抽取你的手牌。",
      "icon": "asset/image/卡牌/洗牌魔术.png",
      "keywords": []
    },
    {
      "id": 1102,
      "name": "卡牌 #1102",
      "intro": "加速你的主动技的冷却1回合。",
      "icon": "",
      "keywords": []
    },
    {
      "id": 1103,
      "name": "增幅法阵",
      "intro": "点数+1，每使用一次本牌本回合法力消耗+1。",
      "icon": "asset/image/卡牌/增幅法阵.png",
      "keywords": []
    },
    {
      "id": 1104,
      "name": "老虎机",
      "intro": "重掷双方的骰子，每使用一次本牌本回合法力消耗+1。",
      "icon": "asset/image/卡牌/老虎机.png",
      "keywords": []
    },
    {
      "id": 1105,
      "name": "和平",
      "intro": "将双方骰子点数设置成0。",
      "icon": "asset/image/卡牌/和平.png",
      "keywords": []
    },
    {
      "id": 1106,
      "name": "万能工具",
      "intro": "可以切换成其他初始主动技。（右键还原）",
      "icon": "asset/image/卡牌/万能工具.png",
      "keywords": []
    },
    {
      "id": 1107,
      "name": "黄金宝藏",
      "intro": "将你的手牌在本场战斗中变成随机稀有卡牌。",
      "icon": "asset/image/卡牌/黄金宝藏.png",
      "keywords": []
    },
    {
      "id": 2001,
      "name": "点燃",
      "intro": "点数+1，施加0.5倍点数的【燃烧】层数。",
      "icon": "asset/image/卡牌/温差/点燃.png",
      "keywords": [
        "燃烧"
      ]
    },
    {
      "id": 2002,
      "name": "火棍",
      "intro": "造成1倍点数的物理伤害，\n施加1~2层【燃烧】层数。",
      "icon": "asset/image/卡牌/温差/火棍.png",
      "keywords": [
        "燃烧"
      ]
    },
    {
      "id": 2003,
      "name": "寒风",
      "intro": "造成1倍点数的法术伤害，施加1倍点数的【寒冷】层数。",
      "icon": "asset/image/卡牌/温差/寒风.png",
      "keywords": [
        "寒冷"
      ]
    },
    {
      "id": 2004,
      "name": "丢雪球",
      "intro": "造成1点物理伤害，施加0.5倍点数的【寒冷】层数，施加1层【温差】。",
      "icon": "asset/image/卡牌/温差/丢雪球.png",
      "keywords": [
        "寒冷",
        "温差"
      ]
    },
    {
      "id": 2005,
      "name": "中和",
      "intro": "回复1倍点数的法力，并清除自身燃烧和寒冷层数。",
      "icon": "asset/image/卡牌/温差/中和.png",
      "keywords": [
        "寒冷",
        "燃烧"
      ]
    },
    {
      "id": 2006,
      "name": "热浪滑板",
      "intro": "闪避，闪避成功后对对方施加1层【燃烧】。",
      "icon": "asset/image/卡牌/温差/热浪滑板.png",
      "keywords": [
        "燃烧",
        "闪避"
      ]
    },
    {
      "id": 2007,
      "name": "速冻食品",
      "intro": "对对方施加1倍点数的【寒冷】，回合结束时清除对方的【寒冷】。",
      "icon": "asset/image/卡牌/温差/速冻食品.png",
      "keywords": [
        "寒冷"
      ]
    },
    {
      "id": 2008,
      "name": "跳跳糖",
      "intro": "对对方施加1层【燃烧】或【寒冷】，连击，抽牌。",
      "icon": "asset/image/卡牌/温差/跳跳糖.png",
      "keywords": [
        "寒冷",
        "连击",
        "燃烧"
      ]
    },
    {
      "id": 2009,
      "name": "颠炒",
      "intro": "清除双方所有【燃烧】，下回合开始重新施加等量【燃烧】。\n清除友方所有【寒冷】。",
      "icon": "asset/image/卡牌/温差/颠炒.png",
      "keywords": [
        "寒冷",
        "燃烧"
      ]
    },
    {
      "id": 2010,
      "name": "芭蕉扇",
      "intro": "施加3层一回合的【易伤】，造成1倍点数的法术伤害。",
      "icon": "asset/image/卡牌/温差/芭蕉扇.png",
      "keywords": [
        "易伤"
      ]
    },
    {
      "id": 2011,
      "name": "大棉袄",
      "intro": "对对方施加0.5倍点数的【寒冷】，获得等同于双方【寒冷】层数之和的护甲。",
      "icon": "asset/image/卡牌/温差/大棉袄.png",
      "keywords": [
        "寒冷"
      ]
    },
    {
      "id": 2012,
      "name": "冰锥",
      "intro": "消耗对方所有【寒冷】，每消耗2层点数+1。\n造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/温差/冰锥.png",
      "keywords": [
        "寒冷"
      ]
    },
    {
      "id": 2013,
      "name": "剧烈升温",
      "intro": "对双方施加1倍点数的【燃烧】层数。\n连击，重掷。",
      "icon": "asset/image/卡牌/温差/剧烈升温.png",
      "keywords": [
        "连击",
        "燃烧"
      ]
    },
    {
      "id": 2014,
      "name": "卡牌 #2014",
      "intro": "本回合受到的物理和法术伤害转化为【燃烧】层数，本回合免疫【燃烧】伤害。",
      "icon": "",
      "keywords": [
        "燃烧"
      ]
    },
    {
      "id": 2101,
      "name": "日",
      "intro": "施加0.5倍点数的燃烧层数，并使目标燃烧层数翻倍。",
      "icon": "asset/image/卡牌/温差/日.png",
      "keywords": [
        "燃烧"
      ]
    },
    {
      "id": 2102,
      "name": "月",
      "intro": "施加1倍点数的寒冷层数，\n并根据目标寒冷层数造成等量法术伤害。",
      "icon": "asset/image/卡牌/温差/月.png",
      "keywords": [
        "寒冷"
      ]
    },
    {
      "id": 2103,
      "name": "星",
      "intro": "你的下一张法术牌释放两次。",
      "icon": "asset/image/卡牌/温差/星.png",
      "keywords": []
    },
    {
      "id": 2104,
      "name": "冰与火之花",
      "intro": "使对方的寒冷或燃烧层数增加直到相等，并施加0.5倍点数的燃烧或寒冷。",
      "icon": "asset/image/卡牌/温差/冰与火之花.png",
      "keywords": [
        "寒冷",
        "燃烧"
      ]
    },
    {
      "id": 2105,
      "name": "冻结",
      "intro": "施加1倍点数的【寒冷】层数。\n消耗对方10层【寒冷】，\n使其【冻结】一回合。",
      "icon": "asset/image/卡牌/温差/冻结.png",
      "keywords": [
        "冻结",
        "寒冷"
      ]
    },
    {
      "id": 2106,
      "name": "熔岩巨剑",
      "intro": "目标每有一层【燃烧】你的点数+1，\n造成1倍点数的物理伤害并施加1层【燃烧】。",
      "icon": "asset/image/卡牌/温差/熔岩巨剑.png",
      "keywords": [
        "燃烧"
      ]
    },
    {
      "id": 2107,
      "name": "沙漏倒转",
      "intro": "交换对方【燃烧】和【寒冷】的层数，比例为1：2。\n交换对方【中毒】和【流血】的层数，比例为1：2。",
      "icon": "asset/image/卡牌/温差/沙漏倒转.png",
      "keywords": [
        "寒冷",
        "流血",
        "燃烧",
        "中毒"
      ]
    },
    {
      "id": 2108,
      "name": "昼夜交替",
      "intro": "交换你的生命与法力。",
      "icon": "asset/image/卡牌/温差/昼夜交替.png",
      "keywords": []
    },
    {
      "id": 3001,
      "name": "法力汲取",
      "intro": "汲取对方1倍点数的法力。\n若对方法力不足则使其失去等量生命。",
      "icon": "asset/image/卡牌/魔法/法力汲取.png",
      "keywords": []
    },
    {
      "id": 3002,
      "name": "法力透支",
      "intro": "回复10点法力，\n获得【法力枯竭】3回合。",
      "icon": "asset/image/卡牌/魔法/法力透支.png",
      "keywords": [
        "法力枯竭"
      ]
    },
    {
      "id": 3003,
      "name": "落雷",
      "intro": "造成1倍点数的法术伤害。\n消耗所有法力，每消耗1点法力额外造成1点伤害。",
      "icon": "asset/image/卡牌/魔法/落雷.png",
      "keywords": []
    },
    {
      "id": 3004,
      "name": "魔剑",
      "intro": "造成1倍点数的法术伤害。\n并回复1倍点数的法力。",
      "icon": "asset/image/卡牌/魔法/魔剑.png",
      "keywords": []
    },
    {
      "id": 3005,
      "name": "聚变",
      "intro": "使你的法力翻倍。\n（最多增加20点）",
      "icon": "asset/image/卡牌/魔法/聚变.png",
      "keywords": []
    },
    {
      "id": 3006,
      "name": "磁暴球",
      "intro": "点数×2，\n造成1倍点数的法术伤害。\n拼点胜利后回复6点法力。",
      "icon": "asset/image/卡牌/魔法/磁暴球.png",
      "keywords": []
    },
    {
      "id": 3007,
      "name": "连环闪电",
      "intro": "造成1倍点数的法术伤害。\n消耗4点法力重复释放直到法力不足。（上限10次）",
      "icon": "asset/image/卡牌/魔法/连环闪电.png",
      "keywords": []
    },
    {
      "id": 3008,
      "name": "法力亲和",
      "intro": "获得0.5倍点数的护甲，\n获得1层【增伤】，\n获得1层【法力回复】。",
      "icon": "asset/image/卡牌/魔法/法力亲和.png",
      "keywords": [
        "法力回复",
        "增伤"
      ]
    },
    {
      "id": 3009,
      "name": "魔法人偶",
      "intro": "闪避，\n闪避成功后获得1.5倍点数的法力。",
      "icon": "asset/image/卡牌/魔法/魔法人偶.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 3010,
      "name": "薄荷糖",
      "intro": "回复2点法力，\n获得1层【寒冷】\n连击，抽牌",
      "icon": "asset/image/卡牌/魔法/薄荷糖.png",
      "keywords": [
        "寒冷",
        "连击"
      ]
    },
    {
      "id": 3011,
      "name": "放风筝",
      "intro": "闪避，下回合使用法术牌时点数+2。",
      "icon": "asset/image/卡牌/魔法/放风筝.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 3012,
      "name": "杖击",
      "intro": "使用时点数不会低于你的投掷点数，造成1倍点数的物理伤害，回复2点法力。",
      "icon": "asset/image/卡牌/魔法/杖击.png",
      "keywords": []
    },
    {
      "id": 3014,
      "name": "卡牌 #3014",
      "intro": "获得1倍点数的法力，获得1层【增伤】。",
      "icon": "",
      "keywords": [
        "增伤"
      ]
    },
    {
      "id": 3015,
      "name": "注能",
      "intro": "获得2层【增伤】一回合，连击。",
      "icon": "asset/image/卡牌/魔法/注能.png",
      "keywords": [
        "连击",
        "增伤"
      ]
    },
    {
      "id": 3016,
      "name": "法力护盾",
      "intro": "获得等同于你法力值的护甲。",
      "icon": "asset/image/卡牌/魔法/法力护盾.png",
      "keywords": []
    },
    {
      "id": 3017,
      "name": "电压差",
      "intro": "造成1倍点数的法术伤害，\n你的法力与上回合开始时相比每相差1点便增加1点伤害。",
      "icon": "asset/image/卡牌/魔法/电压差.png",
      "keywords": []
    },
    {
      "id": 3101,
      "name": "雷暴",
      "intro": "群攻，造成1倍点数的法术伤害，每有1点剩余法力额外造成1点伤害。",
      "icon": "asset/image/卡牌/魔法/雷暴.png",
      "keywords": [
        "群攻"
      ]
    },
    {
      "id": 3102,
      "name": "深海之约",
      "intro": "回复1倍点数的法力，连击，抽牌。",
      "icon": "asset/image/卡牌/魔法/深海之约.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 3103,
      "name": "狂风",
      "intro": "点数×0.5，造成（7-点数）的法术伤害，\n消耗2点法力重复释放直到法力不足。（上限8次）",
      "icon": "asset/image/卡牌/魔法/狂风.png",
      "keywords": []
    },
    {
      "id": 3104,
      "name": "增伤结界",
      "intro": "失去1倍点数的法力，获得等量【增伤】。",
      "icon": "asset/image/卡牌/魔法/增伤结界.png",
      "keywords": [
        "增伤"
      ]
    },
    {
      "id": 3105,
      "name": "反射镜",
      "intro": "回复1.5倍点数的法力。\n本回合被法术牌击中时免疫此次法术伤害并将伤害反弹给敌人。",
      "icon": "asset/image/卡牌/魔法/反射镜.png",
      "keywords": []
    },
    {
      "id": 3106,
      "name": "漂浮",
      "intro": "闪避，若闪避成功下次使用法术牌时法力消耗为0。",
      "icon": "asset/image/卡牌/魔法/漂浮.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 3107,
      "name": "符文巨剑",
      "intro": "牌库中每有一张法术牌点数+2，造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/魔法/符文巨剑.png",
      "keywords": []
    },
    {
      "id": 3108,
      "name": "极限火花",
      "intro": "点数×3，群攻，\n【增伤】具有5倍效果，造成1倍点数的法术伤害。",
      "icon": "asset/image/卡牌/极限火花.png",
      "keywords": [
        "群攻",
        "增伤"
      ]
    },
    {
      "id": 4001,
      "name": "剧毒药剂",
      "intro": "获得一层【拼点时对敌人施加1层中毒】的效果，首发连击。",
      "icon": "asset/image/卡牌/炼金/剧毒药剂.png",
      "keywords": [
        "连击",
        "首发连击",
        "中毒"
      ]
    },
    {
      "id": 4002,
      "name": "剧毒药剂",
      "intro": "获得一层【拼点时对敌人施加1层中毒】的效果。",
      "icon": "asset/image/卡牌/炼金/剧毒药剂.png",
      "keywords": [
        "中毒"
      ]
    },
    {
      "id": 4003,
      "name": "剧毒药剂2",
      "intro": "获得一层【拼点时对敌人施加1层中毒】的效果，连击。",
      "icon": "asset/image/卡牌/炼金/剧毒药剂2.png",
      "keywords": [
        "连击",
        "中毒"
      ]
    },
    {
      "id": 4004,
      "name": "撕裂药剂",
      "intro": "获得一层【使用攻击牌击中敌人时对其施加1层流血】的效果，首发连击。",
      "icon": "asset/image/卡牌/炼金/撕裂药剂.png",
      "keywords": [
        "连击",
        "流血",
        "首发连击"
      ]
    },
    {
      "id": 4005,
      "name": "撕裂药剂",
      "intro": "获得一层【使用攻击牌击中敌人时对其施加1层流血】的效果。",
      "icon": "asset/image/卡牌/炼金/撕裂药剂.png",
      "keywords": [
        "流血"
      ]
    },
    {
      "id": 4006,
      "name": "撕裂药剂2",
      "intro": "获得一层【使用攻击牌击中敌人时对其施加1层流血】的效果，连击。",
      "icon": "asset/image/卡牌/炼金/撕裂药剂2.png",
      "keywords": [
        "连击",
        "流血"
      ]
    },
    {
      "id": 4007,
      "name": "燃烧药剂",
      "intro": "获得一层【使用法术牌时对敌人施加1层燃烧】的效果，首发连击。",
      "icon": "asset/image/卡牌/炼金/燃烧药剂.png",
      "keywords": [
        "连击",
        "燃烧",
        "首发连击"
      ]
    },
    {
      "id": 4008,
      "name": "燃烧药剂",
      "intro": "获得一层【使用法术牌时对敌人施加1层燃烧】的效果。",
      "icon": "asset/image/卡牌/炼金/燃烧药剂.png",
      "keywords": [
        "燃烧"
      ]
    },
    {
      "id": 4009,
      "name": "燃烧药剂2",
      "intro": "获得一层【使用法术牌时对敌人施加1层燃烧】的效果，连击。",
      "icon": "asset/image/卡牌/炼金/燃烧药剂2.png",
      "keywords": [
        "连击",
        "燃烧"
      ]
    },
    {
      "id": 4010,
      "name": "寒冷药剂",
      "intro": "获得一层【回合开始时使敌人获得1层寒冷】的效果，首发连击。",
      "icon": "asset/image/卡牌/炼金/寒冷药剂.png",
      "keywords": [
        "寒冷",
        "连击",
        "首发连击"
      ]
    },
    {
      "id": 4011,
      "name": "寒冷药剂",
      "intro": "获得一层【回合开始时使敌人获得1层寒冷】的效果。",
      "icon": "asset/image/卡牌/炼金/寒冷药剂.png",
      "keywords": [
        "寒冷"
      ]
    },
    {
      "id": 4012,
      "name": "寒冷药剂2",
      "intro": "获得一层【回合开始时使敌人获得1层寒冷】的效果，连击。",
      "icon": "asset/image/卡牌/炼金/寒冷药剂2.png",
      "keywords": [
        "寒冷",
        "连击"
      ]
    },
    {
      "id": 4013,
      "name": "混合药剂",
      "intro": "获得【回合开始时使敌人获得1层随机负面状态】的效果，连击。",
      "icon": "asset/image/卡牌/炼金/混合药剂.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 4014,
      "name": "巨型针筒",
      "intro": "对方每有一种负面状态则你点数+1，\n造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/炼金/巨型针筒.png",
      "keywords": []
    },
    {
      "id": 4015,
      "name": "激发",
      "intro": "触发一次目标的中毒，燃烧，流血效果。",
      "icon": "asset/image/卡牌/炼金/激发.png",
      "keywords": [
        "流血",
        "燃烧",
        "中毒"
      ]
    },
    {
      "id": 4016,
      "name": "变色",
      "intro": "点数-1，抽到时使对方点数-1。\n闪避。",
      "icon": "asset/image/卡牌/炼金/变色.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 4017,
      "name": "药物实验",
      "intro": "清除你的所有负面状态，每清除一层使你回复1点生命。",
      "icon": "asset/image/卡牌/炼金/药物实验.png",
      "keywords": []
    },
    {
      "id": 4018,
      "name": "黄金炼成",
      "intro": "随机使你一张非诅咒牌的手牌在本场战斗变成诅咒牌，获得3金币，回复5点生命。（每场战斗限3次）",
      "icon": "asset/image/卡牌/炼金/黄金炼成.png",
      "keywords": []
    },
    {
      "id": 4019,
      "name": "魔力种子",
      "intro": "获得2点法力，连击。\n进入未知房间后，随机变成一张稀有卡牌。",
      "icon": "asset/image/卡牌/炼金/魔力种子.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 4020,
      "name": "除杂",
      "intro": "在本场战斗移除你的一张手牌。（每场战斗限三次）",
      "icon": "asset/image/卡牌/炼金/除杂.png",
      "keywords": []
    },
    {
      "id": 4021,
      "name": "回复药剂",
      "intro": "回复0.5倍点数的生命和法力，首发连击。",
      "icon": "asset/image/卡牌/炼金/回复药剂.png",
      "keywords": [
        "连击",
        "首发连击"
      ]
    },
    {
      "id": 4022,
      "name": "回复药剂",
      "intro": "回复0.5倍点数的生命和法力。",
      "icon": "asset/image/卡牌/炼金/回复药剂.png",
      "keywords": []
    },
    {
      "id": 4023,
      "name": "回复药剂2",
      "intro": "回复0.5倍点数的生命和法力，连击。",
      "icon": "asset/image/卡牌/炼金/回复药剂2.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 4024,
      "name": "卡牌 #4024",
      "intro": "使敌人随机获得1种负面效果，连击，抽牌。\n进入牌组后本牌变为稀有牌（效果不变）",
      "icon": "",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 4025,
      "name": "糖浆",
      "intro": "施加6层【中毒】。\n若本牌在手牌中时被击中则对自身施加6层【中毒】。",
      "icon": "asset/image/卡牌/炼金/糖浆.png",
      "keywords": [
        "中毒"
      ]
    },
    {
      "id": 4026,
      "name": "增效药剂",
      "intro": "不知道有什么用，回去查查炼金手册。\n连击。",
      "icon": "asset/image/卡牌/炼金/增效药剂.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 4027,
      "name": "卡牌 #4027",
      "intro": "储存你的所有法力和护甲，下次使用时归还。",
      "icon": "",
      "keywords": []
    },
    {
      "id": 4028,
      "name": "虚无",
      "intro": "战斗开始时失去2点法力并移除这张牌。",
      "icon": "asset/image/卡牌/炼金/虚无.png",
      "keywords": []
    },
    {
      "id": 4101,
      "name": "催化剂",
      "intro": "本回合对敌人施加的中毒，流血，燃烧，寒冷层数翻倍（不可叠加），\n连击，使用两次后移除。",
      "icon": "asset/image/卡牌/炼金/催化剂.png",
      "keywords": [
        "寒冷",
        "连击",
        "流血",
        "燃烧",
        "中毒"
      ]
    },
    {
      "id": 4102,
      "name": "催化剂",
      "intro": "本回合对敌人施加的中毒，流血，燃烧，寒冷层数翻倍（不可叠加），\n连击，使用后移除。",
      "icon": "asset/image/卡牌/炼金/催化剂.png",
      "keywords": [
        "寒冷",
        "连击",
        "流血",
        "燃烧",
        "中毒"
      ]
    },
    {
      "id": 4103,
      "name": "魔女香水",
      "intro": "若你的牌组中没有相同的牌，随机使牌组中的一张牌获得使用时点数×2的效果，首发连击。（同一张牌不可叠加）",
      "icon": "asset/image/卡牌/炼金/魔女香水.png",
      "keywords": [
        "连击",
        "首发连击"
      ]
    },
    {
      "id": 4104,
      "name": "魔女香水",
      "intro": "若你的牌组中没有相同的牌，随机使牌组中的一张牌获得使用时点数×2的效果。（同一张牌不可叠加）",
      "icon": "asset/image/卡牌/炼金/魔女香水.png",
      "keywords": []
    },
    {
      "id": 4105,
      "name": "镀金魔杖",
      "intro": "牌组中每有一张稀有牌点数+2，造成1倍点数的物理伤害。\n牌组中每有一张诅咒牌，施加2层【燃烧】。",
      "icon": "asset/image/卡牌/炼金/镀金魔杖.png",
      "keywords": [
        "燃烧"
      ]
    },
    {
      "id": 4106,
      "name": "金色闪光",
      "intro": "群攻，无视闪避，\n造成1倍点数的法术伤害，手牌中每有一张稀有卡牌额外造成一次伤害（包括自身）。",
      "icon": "asset/image/卡牌/炼金/金色闪光.png",
      "keywords": [
        "群攻",
        "闪避"
      ]
    },
    {
      "id": 5001,
      "name": "刺击",
      "intro": "点数-3，\n造成1倍点数+6的物理伤害。",
      "icon": "asset/image/卡牌/影子/刺击.png",
      "keywords": []
    },
    {
      "id": 5002,
      "name": "铁蒺藜",
      "intro": "闪避，闪避成功后使敌人受到1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/影子/铁蒺藜.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 5003,
      "name": "背刺",
      "intro": "造成1倍点数的物理伤害，对满生命的敌人造成伤害×2。",
      "icon": "asset/image/卡牌/影子/背刺.png",
      "keywords": []
    },
    {
      "id": 5004,
      "name": "影之手",
      "intro": "无视闪避，若对方使用闪避牌或行动牌则点数×2。\n造成1倍点数的法术伤害。",
      "icon": "asset/image/卡牌/影子/影之手.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 5005,
      "name": "手里剑",
      "intro": "造成1点物理伤害。\n（可以被增伤加成）",
      "icon": "asset/image/卡牌/影子/手里剑.png",
      "keywords": [
        "增伤"
      ]
    },
    {
      "id": 5006,
      "name": "剧毒匕首",
      "intro": "造成1倍点数的物理伤害，\n施加2层【中毒】。",
      "icon": "asset/image/卡牌/影子/剧毒匕首.png",
      "keywords": [
        "中毒"
      ]
    },
    {
      "id": 5007,
      "name": "杀虫剂",
      "intro": "闪避，闪避成功后对敌人施加2层中毒。",
      "icon": "asset/image/卡牌/影子/杀虫剂.png",
      "keywords": [
        "闪避",
        "中毒"
      ]
    },
    {
      "id": 5008,
      "name": "酸蚀液",
      "intro": "点数+1，施加0.5倍点数的【中毒】层数。",
      "icon": "asset/image/卡牌/影子/酸蚀液.png",
      "keywords": [
        "中毒"
      ]
    },
    {
      "id": 5009,
      "name": "瞄准要害",
      "intro": "对敌人施加0.5倍点数的【易伤】层数一回合。",
      "icon": "asset/image/卡牌/影子/瞄准要害.png",
      "keywords": [
        "易伤"
      ]
    },
    {
      "id": 5010,
      "name": "雾中人",
      "intro": "点数-2，根据你的点数降低敌方等量点数。\n施加2层【中毒】，施加1层【易伤】",
      "icon": "asset/image/卡牌/影子/雾中人.png",
      "keywords": [
        "易伤",
        "中毒"
      ]
    },
    {
      "id": 5011,
      "name": "本能反应",
      "intro": "将你最左边的手牌在本场战斗中变为随机一张闪避牌。",
      "icon": "asset/image/卡牌/影子/本能反应.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 5012,
      "name": "卡牌 #5012",
      "intro": "引爆双方中毒量，若双方都没有中毒，对敌人施加2层【中毒】",
      "icon": "",
      "keywords": [
        "中毒"
      ]
    },
    {
      "id": 5013,
      "name": "酒里藏毒",
      "intro": "使敌人回复2倍点数的生命，\n每回复2点未溢出的生命则对其施加1层【中毒】，连击。",
      "icon": "asset/image/卡牌/影子/酒里藏毒.png",
      "keywords": [
        "连击",
        "中毒"
      ]
    },
    {
      "id": 5014,
      "name": "酸梅糖",
      "intro": "点数-1，对敌人施加1层【中毒】\n连击，抽牌。",
      "icon": "asset/image/卡牌/影子/酸梅糖.png",
      "keywords": [
        "连击",
        "中毒"
      ]
    },
    {
      "id": 5015,
      "name": "卡牌 #5015",
      "intro": "将自身中毒量转移给敌人。\n若自身没有中毒量则对敌人施加2层【中毒】",
      "icon": "",
      "keywords": [
        "中毒"
      ]
    },
    {
      "id": 5101,
      "name": "暗器连发",
      "intro": "点数×0.5，造成1倍点数的物理伤害，牌组每有一张闪避牌额外造成1次伤害。",
      "icon": "asset/image/卡牌/影子/暗器连发.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 5102,
      "name": "影魔",
      "intro": "点数+1，无视闪避，\n施加0.5倍点数的【易伤】层数。",
      "icon": "asset/image/卡牌/影子/影魔.png",
      "keywords": [
        "闪避",
        "易伤"
      ]
    },
    {
      "id": 5103,
      "name": "影之眼",
      "intro": "本牌对【增伤】和【易伤】的效果×3倍，\n造成1点法术伤害，施加1层【易伤】。",
      "icon": "asset/image/卡牌/影子/影之眼.png",
      "keywords": [
        "易伤",
        "增伤"
      ]
    },
    {
      "id": 5104,
      "name": "夜猫视野",
      "intro": "点数-3，闪避，\n本牌在手牌中时你的攻击牌和法术牌无视闪避。",
      "icon": "asset/image/卡牌/影子/夜猫视野.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 5105,
      "name": "卡牌 #5105",
      "intro": "点数-2，闪避，\n若你生命低于30%或低于6，则必定抽到这张牌。",
      "icon": "",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 5106,
      "name": "污染之路",
      "intro": "点数+2，闪避，\n闪避成功后使敌人的【中毒】翻倍。",
      "icon": "asset/image/卡牌/影子/污染之路.png",
      "keywords": [
        "闪避",
        "中毒"
      ]
    },
    {
      "id": 5107,
      "name": "腐化",
      "intro": "对敌人施加2层【中毒】和1层【易伤】，本回合敌人的【中毒】会受到【易伤】影响，\n连击。",
      "icon": "asset/image/卡牌/影子/腐化.png",
      "keywords": [
        "连击",
        "易伤",
        "中毒"
      ]
    },
    {
      "id": 6001,
      "name": "物质分解",
      "intro": "获得3层【流血】，回复2点法力，获得2点护甲。",
      "icon": "asset/image/卡牌/血池/物质分解.png",
      "keywords": [
        "流血"
      ]
    },
    {
      "id": 6002,
      "name": "撬棍",
      "intro": "点数×1.5，造成1倍点数的物理伤害，受到3点物理伤害。",
      "icon": "asset/image/卡牌/血池/撬棍.png",
      "keywords": []
    },
    {
      "id": 6003,
      "name": "生命汲取",
      "intro": "若生命低于50%则点数+2，\n造成1倍点数的真实伤害，回复等量生命。",
      "icon": "asset/image/卡牌/血池/生命汲取.png",
      "keywords": []
    },
    {
      "id": 6004,
      "name": "狼人之爪",
      "intro": "使用时受到3点真实伤害，每损失3点生命点数+1，\n造成1倍点数的物理伤害，施加3层【流血】。",
      "icon": "asset/image/卡牌/血池/狼人之爪.png",
      "keywords": [
        "流血"
      ]
    },
    {
      "id": 6005,
      "name": "血雾",
      "intro": "施加1倍点数的【流血】层数。\n额外消耗2点法力触发一次目标的【流血】效果。",
      "icon": "asset/image/卡牌/血池/血雾.png",
      "keywords": [
        "流血"
      ]
    },
    {
      "id": 6006,
      "name": "空壳",
      "intro": "获得1倍点数的护甲，\n获得0.5倍点数的空的临时生命上限。",
      "icon": "asset/image/卡牌/血池/空壳.png",
      "keywords": []
    },
    {
      "id": 6007,
      "name": "荆棘",
      "intro": "闪避，闪避成功后对对方施加3层【流血】。",
      "icon": "asset/image/卡牌/血池/荆棘.png",
      "keywords": [
        "流血",
        "闪避"
      ]
    },
    {
      "id": 6008,
      "name": "御血术",
      "intro": "使用时获得4层【流血】，每拥有1层【流血】点数+1，造成1倍点数的法术伤害。",
      "icon": "asset/image/卡牌/血池/御血术.png",
      "keywords": [
        "流血"
      ]
    },
    {
      "id": 6009,
      "name": "脉搏拳",
      "intro": "点数-4，若你的生命为奇数则改为点数+4，\n造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/血池/脉搏拳.png",
      "keywords": []
    },
    {
      "id": 6010,
      "name": "酒葫芦",
      "intro": "回复2点生命，若生命低于50%则改为回复4点。\n（每场战斗限3次）",
      "icon": "asset/image/卡牌/血池/酒葫芦.png",
      "keywords": []
    },
    {
      "id": 6011,
      "name": "棉花糖",
      "intro": "回复1点生命，获得1层【流血】。\n连击，抽牌。",
      "icon": "asset/image/卡牌/血池/棉花糖.png",
      "keywords": [
        "连击",
        "流血"
      ]
    },
    {
      "id": 6012,
      "name": "卡牌 #6012",
      "intro": "点数-3，本场战斗每受到过1次伤害点数+1，造成1倍点数的物理伤害。",
      "icon": "",
      "keywords": []
    },
    {
      "id": 6013,
      "name": "悲喜逆转",
      "intro": "交换当前生命与已损失生命。\n每场战斗可在生命低于50%和高于50%时各使用一次。",
      "icon": "asset/image/卡牌/血池/悲喜逆转.png",
      "keywords": []
    },
    {
      "id": 6014,
      "name": "卡牌 #6014",
      "intro": "闪避，闪避成功后",
      "icon": "",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 6101,
      "name": "血之刃",
      "intro": "使用时获得2层【流血】，造成1倍点数的物理伤害，每损失1点生命造成伤害+1。",
      "icon": "asset/image/卡牌/血池/血之刃.png",
      "keywords": [
        "流血"
      ]
    },
    {
      "id": 6102,
      "name": "恶魔契约",
      "intro": "受到3点真实伤害，点数+2。\n（每回合限2次）",
      "icon": "asset/image/卡牌/血池/恶魔契约.png",
      "keywords": []
    },
    {
      "id": 6103,
      "name": "卡牌 #6103",
      "intro": "造成1倍点数次数的1点物理伤害。\n（至多六次，多余点数提升最后一次伤害）",
      "icon": "",
      "keywords": []
    },
    {
      "id": 6104,
      "name": "结痂",
      "intro": "获得1倍点数的空的临时生命上限，获得等同于已损失生命值的护甲。",
      "icon": "asset/image/卡牌/血池/结痂.png",
      "keywords": []
    },
    {
      "id": 6105,
      "name": "储血袋",
      "intro": "将你50%的生命储存到储血袋，下次使用时消耗储存的生命并回复等量生命。",
      "icon": "asset/image/卡牌/血池/储血袋.png",
      "keywords": []
    },
    {
      "id": 6106,
      "name": "心跳加速",
      "intro": "将自身【流血】层数转移给对方，施加0.5倍点数的【流血】层数。\n触发目标3次【流血】。",
      "icon": "asset/image/卡牌/血池/心跳加速.png",
      "keywords": [
        "流血"
      ]
    },
    {
      "id": 6107,
      "name": "恶魔人",
      "intro": "获得1倍点数的【坚固】层数一回合。\n本回合被击中时使对方获得4层【流血】。",
      "icon": "asset/image/卡牌/血池/恶魔人.png",
      "keywords": [
        "坚固",
        "流血"
      ]
    },
    {
      "id": 6108,
      "name": "换命",
      "intro": "交换双方的生命百分比。\n若目标为非首领敌人则法力消耗-6。",
      "icon": "asset/image/卡牌/血池/换命.png",
      "keywords": []
    },
    {
      "id": 7001,
      "name": "地雷",
      "intro": "闪避，拼点失败时使对方受到1倍点数的真实伤害。",
      "icon": "asset/image/卡牌/破坏/地雷.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 7002,
      "name": "引爆2",
      "intro": "本场战斗每拼点失败一次点数+3，造成1倍点数的法术伤害，使用后重置加成。",
      "icon": "asset/image/卡牌/破坏/引爆2.png",
      "keywords": []
    },
    {
      "id": 7003,
      "name": "滑行床",
      "intro": "造成1倍点数的物理伤害，若拼点失败则获得1倍点数的护甲。",
      "icon": "asset/image/卡牌/破坏/滑行床.png",
      "keywords": []
    },
    {
      "id": 7004,
      "name": "电池",
      "intro": "点数-1，获得1层【蓄力】",
      "icon": "asset/image/卡牌/破坏/电池.png",
      "keywords": [
        "蓄力"
      ]
    },
    {
      "id": 7005,
      "name": "壁炉",
      "intro": "点数-1，获得1倍点数的护甲，获得1倍点数的【蓄力】",
      "icon": "asset/image/卡牌/破坏/壁炉.png",
      "keywords": [
        "蓄力"
      ]
    },
    {
      "id": 7006,
      "name": "铁拳",
      "intro": "若上回合拼点失败则点数×2，造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/破坏/铁拳.png",
      "keywords": []
    },
    {
      "id": 7007,
      "name": "腐蚀钢钉",
      "intro": "造成6点真实伤害。",
      "icon": "asset/image/卡牌/破坏/腐蚀钢钉.png",
      "keywords": []
    },
    {
      "id": 7008,
      "name": "酒瓶",
      "intro": "造成1倍点数的物理伤害，拼点后使对方获得1倍点数的【燃烧】。",
      "icon": "asset/image/卡牌/破坏/酒瓶.png",
      "keywords": [
        "燃烧"
      ]
    },
    {
      "id": 7009,
      "name": "齿轮盾",
      "intro": "获得1层【坚固】，获得1倍点数的【蓄力】。",
      "icon": "asset/image/卡牌/破坏/齿轮盾.png",
      "keywords": [
        "坚固",
        "蓄力"
      ]
    },
    {
      "id": 7010,
      "name": "偏折",
      "intro": "出牌时若点数≥骰子最大值则获得1层一回合的【结界】。\n闪避。",
      "icon": "asset/image/卡牌/破坏/偏折.png",
      "keywords": [
        "结界",
        "闪避"
      ]
    },
    {
      "id": 7011,
      "name": "排斥",
      "intro": "本回合受到伤害减半。",
      "icon": "asset/image/卡牌/破坏/排斥.png",
      "keywords": []
    },
    {
      "id": 7012,
      "name": "压缩饼干",
      "intro": "本回合受到伤害-1，连击，抽牌。",
      "icon": "asset/image/卡牌/破坏/压缩饼干.png",
      "keywords": [
        "连击"
      ]
    },
    {
      "id": 7013,
      "name": "自我安慰",
      "intro": "若上回合拼点失败，则回复6点生命并获得一层一回合的【结界】，否则获得1倍点数的护甲。",
      "icon": "asset/image/卡牌/破坏/自我安慰.png",
      "keywords": [
        "结界"
      ]
    },
    {
      "id": 7014,
      "name": "卡牌 #7014",
      "intro": "受到5点真实伤害，对敌人造成20点真实伤害。",
      "icon": "",
      "keywords": []
    },
    {
      "id": 7015,
      "name": "卡牌 #7015",
      "intro": "拼点时使对方受到1倍对方点数的物理伤害，\n若拼点失败则本回合受到伤害减半。",
      "icon": "",
      "keywords": []
    },
    {
      "id": 7101,
      "name": "液压机",
      "intro": "点数×1.5，\n可以和行动牌拼点，\n造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/破坏/液压机.png",
      "keywords": []
    },
    {
      "id": 7102,
      "name": "引爆",
      "intro": "本场战斗每拼点失败一次点数+3，群攻，\n造成1倍点数的法术伤害。",
      "icon": "asset/image/卡牌/破坏/引爆.png",
      "keywords": [
        "群攻"
      ]
    },
    {
      "id": 7103,
      "name": "前方高能",
      "intro": "获得1.5倍点数的【蓄力】，本牌在手牌中时受到伤害-4。",
      "icon": "asset/image/卡牌/破坏/前方高能.png",
      "keywords": [
        "蓄力"
      ]
    },
    {
      "id": 7104,
      "name": "大电池",
      "intro": "点数-1，获得1层【蓄力】，下回合开始时回复1点法力。\n（每回合限使用四次）",
      "icon": "asset/image/卡牌/破坏/大电池.png",
      "keywords": [
        "蓄力"
      ]
    },
    {
      "id": 7105,
      "name": "卡牌 #7105",
      "intro": "每在地图走过1格点数+1，每使用一次使该加成永久-2。",
      "icon": "",
      "keywords": []
    },
    {
      "id": 7106,
      "name": "卡牌 #7106",
      "intro": "闪避，若拼点失败则获得1~2层【结界】。",
      "icon": "",
      "keywords": [
        "结界",
        "闪避"
      ]
    },
    {
      "id": 7107,
      "name": "坠落之塔",
      "intro": "拼点失败时，获得3层1回合的【结界】，使对方受到1.5倍对方点数的物理伤害。",
      "icon": "asset/image/卡牌/破坏/坠落之塔.png",
      "keywords": [
        "结界"
      ]
    },
    {
      "id": 7108,
      "name": "恐吓",
      "intro": "使对方的点数-2，若你的点数大于对方点数则将其出牌改为闪避。",
      "icon": "asset/image/卡牌/破坏/恐吓.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 8001,
      "name": "石壁",
      "intro": "点数×2，\n获得1倍点数的护甲。\n失去2点法力。",
      "icon": "asset/image/卡牌/宝石/石壁.png",
      "keywords": []
    },
    {
      "id": 8002,
      "name": "镐击",
      "intro": "造成1倍点数的物理伤害，\n获得1倍点数的护甲。",
      "icon": "asset/image/卡牌/宝石/镐击.png",
      "keywords": []
    },
    {
      "id": 8003,
      "name": "结晶",
      "intro": "获得6点护甲。",
      "icon": "asset/image/卡牌/宝石/结晶.png",
      "keywords": []
    },
    {
      "id": 8004,
      "name": "淘金",
      "intro": "获得0.5倍点数的金币。\n每场战斗使用一次后淘金改为获得临时金币。",
      "icon": "asset/image/卡牌/宝石/淘金.png",
      "keywords": [
        "临时金币"
      ]
    },
    {
      "id": 8005,
      "name": "抛光",
      "intro": "获得2点护甲，回合结束时护甲不会减半。",
      "icon": "asset/image/卡牌/宝石/抛光.png",
      "keywords": []
    },
    {
      "id": 8006,
      "name": "购物",
      "intro": "左键使用消耗1金币，获得2点护甲。\n右键使用消耗1金币，获得1点法力。",
      "icon": "asset/image/卡牌/宝石/购物.png",
      "keywords": []
    },
    {
      "id": 8007,
      "name": "水晶之锤",
      "intro": "每有4点护甲点数+1，\n造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/宝石/水晶之锤.png",
      "keywords": []
    },
    {
      "id": 8008,
      "name": "地震",
      "intro": "点数+2，消除敌方1倍点数的护甲，获得1倍点数的护甲，造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/宝石/地震.png",
      "keywords": []
    },
    {
      "id": 8009,
      "name": "彩虹油漆",
      "intro": "点数×0.5，回复1倍点数的生命，法力，护甲。",
      "icon": "asset/image/卡牌/宝石/彩虹油漆.png",
      "keywords": []
    },
    {
      "id": 8010,
      "name": "煤精灵",
      "intro": "获得0.5倍点数的护甲。\n获得一层【自动护甲】。",
      "icon": "asset/image/卡牌/宝石/煤精灵.png",
      "keywords": [
        "自动护甲"
      ]
    },
    {
      "id": 8011,
      "name": "路边的石子",
      "intro": "闪避，若拼点失败则获得0.7倍点数的护甲。",
      "icon": "asset/image/卡牌/宝石/路边的石子.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 8012,
      "name": "黄金木板",
      "intro": "获得1倍点数的临时金币。\n每有3金币获得1点护甲。",
      "icon": "asset/image/卡牌/宝石/黄金木板.png",
      "keywords": [
        "临时金币"
      ]
    },
    {
      "id": 8013,
      "name": "金币巧克力",
      "intro": "获得1点护甲，获得1临时金币。\n连击，抽牌。",
      "icon": "asset/image/卡牌/宝石/金币巧克力.png",
      "keywords": [
        "连击",
        "临时金币"
      ]
    },
    {
      "id": 8014,
      "name": "榴莲",
      "intro": "获得1倍点数的护甲，本回合被伤害牌击中时，使对方受到1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/宝石/榴莲.png",
      "keywords": []
    },
    {
      "id": 8101,
      "name": "水晶之镰",
      "intro": "造成1倍点数的伤害，\n每有1点护甲伤害+1。",
      "icon": "asset/image/卡牌/宝石/水晶之镰.png",
      "keywords": []
    },
    {
      "id": 8102,
      "name": "黄金镐",
      "intro": "每有5金币点数+1，造成1倍点数的物理伤害，获得5临时金币。",
      "icon": "asset/image/卡牌/宝石/黄金镐.png",
      "keywords": [
        "临时金币"
      ]
    },
    {
      "id": 8103,
      "name": "心之容器",
      "intro": "点数+2，获得1倍点数的临时生命上限，回复等量生命，每使用一次心之容器的点数-2。",
      "icon": "asset/image/卡牌/宝石/心之容器.png",
      "keywords": []
    },
    {
      "id": 8104,
      "name": "石巨人",
      "intro": "每有1点护甲法力消耗-1。\n点数×2，\n获得0.5倍点数的护甲，造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/宝石/石巨人.png",
      "keywords": []
    },
    {
      "id": 8105,
      "name": "彩玉蛇",
      "intro": "闪避，若拼点失败则获得2倍点数的护甲。",
      "icon": "asset/image/卡牌/宝石/彩玉蛇.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 8106,
      "name": "财富之力",
      "intro": "消耗1金币，点数+1，\n每回合第5次使用财富之力时消耗所有金币并增加等量点数。",
      "icon": "asset/image/卡牌/宝石/财富之力.png",
      "keywords": []
    },
    {
      "id": 15001,
      "name": "撞击1",
      "intro": "造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/怪物牌/撞击1.png",
      "keywords": []
    },
    {
      "id": 15002,
      "name": "液态躯体",
      "intro": "闪避，\n闪避成功后回复1倍点数的生命。",
      "icon": "asset/image/卡牌/怪物牌/液态躯体.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 15003,
      "name": "种蘑菇",
      "intro": "施加2~3层【中毒】。",
      "icon": "asset/image/卡牌/怪物牌/种蘑菇.png",
      "keywords": [
        "中毒"
      ]
    },
    {
      "id": 15004,
      "name": "弹力皮肤",
      "intro": "获得1倍点数的护甲，\n本回合被伤害牌击中后回复1倍点数的法力。",
      "icon": "asset/image/卡牌/怪物牌/弹力皮肤.png",
      "keywords": []
    },
    {
      "id": 15005,
      "name": "孢子毒雾",
      "intro": "施加4层【中毒】。",
      "icon": "asset/image/卡牌/怪物牌/孢子毒雾.png",
      "keywords": [
        "中毒"
      ]
    },
    {
      "id": 15006,
      "name": "法术雨",
      "intro": "点数×0.5，\n造成1倍点数的法术伤害，每有一层【集群】额外触发一次。",
      "icon": "asset/image/卡牌/怪物牌/法术雨.png",
      "keywords": [
        "集群"
      ]
    },
    {
      "id": 15007,
      "name": "史莱姆抱抱",
      "intro": "造成1倍点数的物理伤害，\n施加【粘液】状态。",
      "icon": "asset/image/卡牌/怪物牌/史莱姆抱抱.png",
      "keywords": [
        "粘液"
      ]
    },
    {
      "id": 15008,
      "name": "溶解",
      "intro": "施加4层【中毒】，\n若目标具有【粘液】则无视闪避。",
      "icon": "asset/image/卡牌/怪物牌/溶解.png",
      "keywords": [
        "闪避",
        "粘液",
        "中毒"
      ]
    },
    {
      "id": 15009,
      "name": "蛛网",
      "intro": "获得1倍点数的护甲，对自己施加【蛛网陷阱】",
      "icon": "asset/image/卡牌/怪物牌/蛛网.png",
      "keywords": [
        "蛛网陷阱"
      ]
    },
    {
      "id": 15010,
      "name": "从天而降",
      "intro": "若本牌是你本场战斗第一次使用的攻击牌，点数+4。\n造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/怪物牌/从天而降.png",
      "keywords": []
    },
    {
      "id": 15011,
      "name": "奶油滑步",
      "intro": "闪避，若对方跳过回合则对其施加2层【燃烧】",
      "icon": "asset/image/卡牌/怪物牌/奶油滑步.png",
      "keywords": [
        "燃烧",
        "闪避"
      ]
    },
    {
      "id": 15012,
      "name": "捕猎",
      "intro": "造成1倍点数的物理伤害，\n额外造成当前楼层数的伤害。",
      "icon": "asset/image/卡牌/怪物牌/捕猎.png",
      "keywords": []
    },
    {
      "id": 15013,
      "name": "缠绕",
      "intro": "点数-1，\n造成1倍点数的物理伤害，\n下回合对目标施加【束缚】。",
      "icon": "asset/image/卡牌/怪物牌/缠绕.png",
      "keywords": [
        "束缚"
      ]
    },
    {
      "id": 15014,
      "name": "触手贯穿",
      "intro": "造成1.5倍点数的物理伤害。",
      "icon": "asset/image/卡牌/怪物牌/触手贯穿.png",
      "keywords": []
    },
    {
      "id": 15015,
      "name": "触手偷袭",
      "intro": "造成1倍点数的物理伤害，\n无视闪避。",
      "icon": "asset/image/卡牌/怪物牌/触手偷袭.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 15016,
      "name": "吞食",
      "intro": "造成0.5倍点数的物理伤害，\n对目标施加【被吞食】状态，对自身施加2层【易伤】",
      "icon": "asset/image/卡牌/怪物牌/吞食.png",
      "keywords": [
        "被吞食",
        "易伤"
      ]
    },
    {
      "id": 15017,
      "name": "消化",
      "intro": "使敌人增加0.5倍点数的中毒量。",
      "icon": "asset/image/卡牌/怪物牌/消化.png",
      "keywords": [
        "中毒"
      ]
    },
    {
      "id": 15018,
      "name": "无实体",
      "intro": "闪避，\n闪避成功后对敌人造成1倍点数的真实伤害。",
      "icon": "asset/image/卡牌/怪物牌/无实体.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 15019,
      "name": "斧头",
      "intro": "造成1倍点数的物理伤害。\n施加一层【易伤】。",
      "icon": "asset/image/卡牌/怪物牌/斧头.png",
      "keywords": [
        "易伤"
      ]
    },
    {
      "id": 15020,
      "name": "圆盾",
      "intro": "获得1倍点数的护甲。\n获得1层【易伤】。",
      "icon": "asset/image/卡牌/怪物牌/圆盾.png",
      "keywords": [
        "易伤"
      ]
    },
    {
      "id": 15021,
      "name": "点燃引线",
      "intro": "对双方施加3层【燃烧】\n对自身施加3~5层【自爆】",
      "icon": "asset/image/卡牌/怪物牌/点燃引线.png",
      "keywords": [
        "燃烧",
        "自爆"
      ]
    },
    {
      "id": 15022,
      "name": "自走炸弹",
      "intro": "拼点失败时造成1倍点数的物理伤害。\n否则造成1点物理伤害。",
      "icon": "asset/image/卡牌/怪物牌/自走炸弹.png",
      "keywords": []
    },
    {
      "id": 15023,
      "name": "抓手",
      "intro": "对目标施加永久【束缚】，\n拼点失败后自身骰子最大值+1。",
      "icon": "asset/image/卡牌/怪物牌/抓手.png",
      "keywords": [
        "束缚"
      ]
    },
    {
      "id": 15024,
      "name": "牵扯",
      "intro": "每有一层【集群】点数+1，\n造成1倍点数的物理伤害。\n受到3点物理伤害。",
      "icon": "asset/image/卡牌/怪物牌/牵扯.png",
      "keywords": [
        "集群"
      ]
    },
    {
      "id": 15025,
      "name": "点燃蜡烛",
      "intro": "每有一层【集群】点数+1，\n下回合对目标施加\n3层【燃烧】。",
      "icon": "asset/image/卡牌/怪物牌/点燃蜡烛.png",
      "keywords": [
        "集群",
        "燃烧"
      ]
    },
    {
      "id": 15026,
      "name": "亡灵法术",
      "intro": "点数×2，\n造成1倍点数的法术伤害，并施加3层【燃烧】和6层【寒冷】。",
      "icon": "asset/image/卡牌/怪物牌/亡灵法术.png",
      "keywords": [
        "寒冷",
        "燃烧"
      ]
    },
    {
      "id": 15027,
      "name": "拉入陷阱",
      "intro": "根据对方点数使自身-4~+4，若点数和对方相同，对对方施加永久【束缚】。",
      "icon": "asset/image/卡牌/怪物牌/拉入陷阱.png",
      "keywords": [
        "束缚"
      ]
    },
    {
      "id": 15028,
      "name": "拉入陷阱",
      "intro": "根据对方点数使自身-2~+2，若点数和对方相同，对对方施加永久【束缚】。",
      "icon": "asset/image/卡牌/怪物牌/拉入陷阱.png",
      "keywords": [
        "束缚"
      ]
    },
    {
      "id": 15029,
      "name": "触手宴",
      "intro": "造成1倍点数的物理伤害。\n对方手牌中每有一张闪避牌额外造成一次伤害。",
      "icon": "asset/image/卡牌/怪物牌/触手宴.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 15030,
      "name": "眼射线",
      "intro": "造成2倍点数的法术伤害。\n施加2层【燃烧】。",
      "icon": "asset/image/卡牌/怪物牌/眼射线.png",
      "keywords": [
        "燃烧"
      ]
    },
    {
      "id": 15031,
      "name": "盯",
      "intro": "若对方未跳过回合则下回合获得状态【盯】\n获得1倍点数的法力。",
      "icon": "asset/image/卡牌/怪物牌/盯.png",
      "keywords": [
        "盯"
      ]
    },
    {
      "id": 15032,
      "name": "倾巢出动",
      "intro": "造成1倍点数的物理伤害，\n每有一层【集群】额外触发一次。",
      "icon": "asset/image/卡牌/怪物牌/倾巢出动.png",
      "keywords": [
        "集群"
      ]
    },
    {
      "id": 15033,
      "name": "繁育",
      "intro": "获得1倍点数的【集群】。",
      "icon": "asset/image/卡牌/怪物牌/繁育.png",
      "keywords": [
        "集群"
      ]
    },
    {
      "id": 15034,
      "name": "烧烤",
      "intro": "清除目标1倍点数的【集群】\n施加2层【燃烧】",
      "icon": "asset/image/卡牌/怪物牌/烧烤.png",
      "keywords": [
        "集群",
        "燃烧"
      ]
    },
    {
      "id": 15035,
      "name": "分泌物",
      "intro": "获得2倍点数的护甲。\n使敌人获得2倍点数的中毒量。",
      "icon": "asset/image/卡牌/怪物牌/分泌物.png",
      "keywords": [
        "中毒"
      ]
    },
    {
      "id": 15036,
      "name": "内挤压",
      "intro": "点数+3，\n造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/怪物牌/内挤压.png",
      "keywords": []
    },
    {
      "id": 15037,
      "name": "同学你好",
      "intro": "打个招呼先~",
      "icon": "asset/image/卡牌/怪物牌/同学你好.png",
      "keywords": []
    },
    {
      "id": 15038,
      "name": "同学你好",
      "intro": "回复一下吧~",
      "icon": "asset/image/卡牌/怪物牌/同学你好.png",
      "keywords": []
    },
    {
      "id": 15039,
      "name": "握个手吧",
      "intro": "点数+4，\n然后啪唧一下。",
      "icon": "asset/image/卡牌/怪物牌/握个手吧.png",
      "keywords": []
    },
    {
      "id": 15040,
      "name": "交个朋友",
      "intro": "点数×2，\n然后哗啦一下。",
      "icon": "asset/image/卡牌/怪物牌/交个朋友.png",
      "keywords": []
    },
    {
      "id": 15041,
      "name": "我在这里",
      "intro": "闪避，\n若本回合没有被击中则对对方施加1倍点数的【易伤】层数。",
      "icon": "asset/image/卡牌/怪物牌/我在这里.png",
      "keywords": [
        "闪避",
        "易伤"
      ]
    },
    {
      "id": 15042,
      "name": "真的吗",
      "intro": "%#&6@啪唧？&#*",
      "icon": "asset/image/卡牌/怪物牌/真的吗.png",
      "keywords": []
    },
    {
      "id": 15043,
      "name": "交个朋友",
      "intro": "点数×3，\n然后哗啦一下。",
      "icon": "asset/image/卡牌/怪物牌/交个朋友.png",
      "keywords": []
    },
    {
      "id": 15044,
      "name": "居然是菇",
      "intro": "获得1倍点数的护甲，\n本回合被伤害牌击中后回复1倍点数的法力。",
      "icon": "asset/image/卡牌/怪物牌/居然是菇.png",
      "keywords": []
    },
    {
      "id": 15045,
      "name": "寒冷菇",
      "intro": "点数+2，\n造成1倍点数的法术伤害，施加1倍点数的【寒冷】层数。",
      "icon": "asset/image/卡牌/怪物牌/寒冷菇.png",
      "keywords": [
        "寒冷"
      ]
    },
    {
      "id": 15046,
      "name": "你也是菇",
      "intro": "将目标所有【寒冷】层数转化为【中毒】。",
      "icon": "asset/image/卡牌/怪物牌/你也是菇.png",
      "keywords": [
        "寒冷",
        "中毒"
      ]
    },
    {
      "id": 15047,
      "name": "绷带",
      "intro": "点数-3，\n自身获得1层【易伤】，使目标获得1倍点数的护甲，下回合对目标施加【束缚】。",
      "icon": "asset/image/卡牌/怪物牌/绷带.png",
      "keywords": [
        "束缚",
        "易伤"
      ]
    },
    {
      "id": 15048,
      "name": "咬一口",
      "intro": "造成1倍点数的物理伤害。\n对目标施加1层【易伤】，3层【流血】。",
      "icon": "asset/image/卡牌/怪物牌/咬一口.png",
      "keywords": [
        "流血",
        "易伤"
      ]
    },
    {
      "id": 15049,
      "name": "发呆",
      "intro": "失去两层【易伤】\n本回合受到伤害+5。",
      "icon": "asset/image/卡牌/怪物牌/发呆.png",
      "keywords": [
        "易伤"
      ]
    },
    {
      "id": 15050,
      "name": "触手壁",
      "intro": "造成1倍点数的物理伤害，拼点失败后自身骰子最大值+1。",
      "icon": "asset/image/卡牌/怪物牌/触手壁.png",
      "keywords": []
    },
    {
      "id": 15051,
      "name": "螺旋搅动",
      "intro": "点数×1.5，\n造成1倍点数的物理伤害，拼点失败后自身骰子最大值+1。",
      "icon": "asset/image/卡牌/怪物牌/螺旋搅动.png",
      "keywords": []
    },
    {
      "id": 15052,
      "name": "闭棺",
      "intro": "获得1倍点数的护甲。",
      "icon": "asset/image/卡牌/怪物牌/闭棺.png",
      "keywords": []
    },
    {
      "id": 15053,
      "name": "投入怀抱吧",
      "intro": "使对方骰子最大值-2，并获得【被吞食】状态。\n自身失去【石棺外壳】。",
      "icon": "asset/image/卡牌/怪物牌/投入怀抱吧.png",
      "keywords": [
        "被吞食"
      ]
    },
    {
      "id": 15055,
      "name": "飞叶",
      "intro": "点数×0.5，造成1倍点数的物理伤害3次。",
      "icon": "asset/image/卡牌/怪物牌/飞叶.png",
      "keywords": []
    },
    {
      "id": 15056,
      "name": "光合作用",
      "intro": "回复1倍点数的生命，获得1层【法力回复】和1层【生命回复】。\n清除对方1倍点数的中毒量。",
      "icon": "asset/image/卡牌/怪物牌/光合作用.png",
      "keywords": [
        "法力回复",
        "中毒"
      ]
    },
    {
      "id": 15057,
      "name": "百花盛开",
      "intro": "点数×1.5，造成1倍点数的法术伤害，获得1层【增伤】，获得1层【易伤】。",
      "icon": "asset/image/卡牌/怪物牌/百花盛开.png",
      "keywords": [
        "易伤",
        "增伤"
      ]
    },
    {
      "id": 15058,
      "name": "吸血",
      "intro": "自身生命低于50%时点数×1.5，造成1倍点数的物理伤害，回复造成伤害量的生命。",
      "icon": "asset/image/卡牌/怪物牌/吸血.png",
      "keywords": []
    },
    {
      "id": 15059,
      "name": "夜袭",
      "intro": "闪避，\n若本回合没有被击中则下回合无视闪避。",
      "icon": "asset/image/卡牌/怪物牌/夜袭.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 15060,
      "name": "血色之夜",
      "intro": "若对方没有【流血】则点数×1.5，造成1倍点数的法术伤害，施加0.5倍点数的【流血】层数。",
      "icon": "asset/image/卡牌/怪物牌/血色之夜.png",
      "keywords": [
        "流血"
      ]
    },
    {
      "id": 15061,
      "name": "千目攻击",
      "intro": "造成1倍点数的物理伤害。\n若对方拥有【迷雾】诅咒则无视闪避。",
      "icon": "asset/image/卡牌/怪物牌/千目攻击.png",
      "keywords": [
        "迷雾",
        "闪避"
      ]
    },
    {
      "id": 15062,
      "name": "千目法术",
      "intro": "对方使用法术牌时，使其点数修正无效。\n造成1倍点数的法术伤害，施加3层【燃烧】。",
      "icon": "asset/image/卡牌/怪物牌/千目法术.png",
      "keywords": [
        "燃烧"
      ]
    },
    {
      "id": 15063,
      "name": "千目闪避",
      "intro": "闪避",
      "icon": "asset/image/卡牌/怪物牌/千目闪避.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 15064,
      "name": "千目行动",
      "intro": "获得1倍点数的护甲，下回合对对方施加【迷雾】诅咒一回合。",
      "icon": "asset/image/卡牌/怪物牌/千目行动.png",
      "keywords": [
        "迷雾"
      ]
    },
    {
      "id": 15065,
      "name": "沉睡",
      "intro": "获得1倍点数的护甲。",
      "icon": "asset/image/卡牌/怪物牌/沉睡.png",
      "keywords": []
    },
    {
      "id": 15066,
      "name": "苏醒",
      "intro": "点数×2，骰子最大值+3，进入下一个阶段。",
      "icon": "asset/image/卡牌/怪物牌/苏醒.png",
      "keywords": []
    },
    {
      "id": 15067,
      "name": "自适应触手",
      "intro": "造成1倍点数的物理伤害，若拼点失败则获得3层【蓄力】。",
      "icon": "asset/image/卡牌/怪物牌/自适应触手.png",
      "keywords": [
        "蓄力"
      ]
    },
    {
      "id": 15068,
      "name": "花式触手宴",
      "intro": "点数×2，造成0.2倍点数的法术伤害4次，每次随机施加异常状态。",
      "icon": "asset/image/卡牌/怪物牌/花式触手宴.png",
      "keywords": []
    },
    {
      "id": 15069,
      "name": "粘液喷溅",
      "intro": "回复0.5倍点数的法力。\n在对方弃牌堆中加入一张【白色粘液】",
      "icon": "asset/image/卡牌/怪物牌/粘液喷溅.png",
      "keywords": [
        "白色粘液",
        "粘液"
      ]
    },
    {
      "id": 15070,
      "name": "应激反应",
      "intro": "获得1倍点数的护甲。本回合被伤害牌击中时对对方造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/怪物牌/应激反应.png",
      "keywords": []
    },
    {
      "id": 15071,
      "name": "逃窜",
      "intro": "闪避，若本回合未被击中则对对方施加2~3层中毒。",
      "icon": "asset/image/卡牌/怪物牌/逃窜.png",
      "keywords": [
        "闪避",
        "中毒"
      ]
    },
    {
      "id": 15072,
      "name": "缩小药水",
      "intro": "点数×5，下个回合，对对方施加永久【缩小】。",
      "icon": "asset/image/卡牌/怪物牌/缩小药水.png",
      "keywords": [
        "缩小"
      ]
    },
    {
      "id": 15073,
      "name": "踩踏",
      "intro": "造成3倍点数的物理伤害。",
      "icon": "asset/image/卡牌/怪物牌/踩踏.png",
      "keywords": []
    },
    {
      "id": 15074,
      "name": "拿捏",
      "intro": "点数×0，对目标施加永久【束缚】。",
      "icon": "asset/image/卡牌/怪物牌/拿捏.png",
      "keywords": [
        "束缚"
      ]
    },
    {
      "id": 15075,
      "name": "浇上糖浆",
      "intro": "点数×2，对目标施加【糖浆】。",
      "icon": "asset/image/卡牌/怪物牌/浇上糖浆.png",
      "keywords": [
        "糖浆"
      ]
    },
    {
      "id": 15076,
      "name": "吃掉",
      "intro": "对目标施加【被吞食】。",
      "icon": "asset/image/卡牌/怪物牌/吃掉.png",
      "keywords": [
        "被吞食"
      ]
    },
    {
      "id": 15077,
      "name": "好吃",
      "intro": "使对方受到等同于其生命上限的真实伤害，\n若对方具有【糖浆】则使其失去所有生命上限。",
      "icon": "asset/image/卡牌/怪物牌/好吃.png",
      "keywords": [
        "糖浆"
      ]
    },
    {
      "id": 15078,
      "name": "重砸",
      "intro": "造成1倍点数的物理伤害。\n然后清除目标的护甲。",
      "icon": "asset/image/卡牌/怪物牌/重砸.png",
      "keywords": []
    },
    {
      "id": 15079,
      "name": "重力势能",
      "intro": "获得1倍点数的【蓄力】。",
      "icon": "asset/image/卡牌/怪物牌/重力势能.png",
      "keywords": [
        "蓄力"
      ]
    },
    {
      "id": 15080,
      "name": "抽血",
      "intro": "造成3点物理伤害，\n施加3层【流血】，\n自身回复3点生命。",
      "icon": "asset/image/卡牌/怪物牌/抽血.png",
      "keywords": [
        "流血"
      ]
    },
    {
      "id": 15081,
      "name": "血浆弹",
      "intro": "双方当前生命每相差3点，点数+1，\n造成1倍点数的法术伤害。",
      "icon": "asset/image/卡牌/怪物牌/血浆弹.png",
      "keywords": []
    },
    {
      "id": 15082,
      "name": "戳刺",
      "intro": "造成1倍点数的物理伤害，\n若对方跳过回合则造成伤害翻倍。",
      "icon": "asset/image/卡牌/怪物牌/戳刺.png",
      "keywords": []
    },
    {
      "id": 15083,
      "name": "注射液",
      "intro": "造成1倍点数的法术伤害。\n施加3层【中毒】，3层【流血】。",
      "icon": "asset/image/卡牌/怪物牌/注射液.png",
      "keywords": [
        "流血",
        "中毒"
      ]
    },
    {
      "id": 15084,
      "name": "普通斩击",
      "intro": "造成1倍点数的物理伤害。",
      "icon": "asset/image/卡牌/怪物牌/普通斩击.png",
      "keywords": []
    },
    {
      "id": 15085,
      "name": "圣光",
      "intro": "点数+3，群攻，\n造成1倍点数的法术伤害，\n施加0.5倍点数层【燃烧】。",
      "icon": "asset/image/卡牌/怪物牌/圣光.png",
      "keywords": [
        "群攻",
        "燃烧"
      ]
    },
    {
      "id": 15086,
      "name": "赐福",
      "intro": "回复1倍点数的生命，\n所有负面状态层数减半，\n获得1层【增伤】，",
      "icon": "asset/image/卡牌/怪物牌/赐福.png",
      "keywords": [
        "增伤"
      ]
    },
    {
      "id": 15087,
      "name": "闪避",
      "intro": "点数-3，\n闪避",
      "icon": "asset/image/卡牌/怪物牌/闪避.png",
      "keywords": [
        "闪避"
      ]
    },
    {
      "id": 15088,
      "name": "特效药",
      "intro": "一次性，\n回满生命，清空中毒量，\n清除所有负面状态。",
      "icon": "asset/image/卡牌/怪物牌/特效药.png",
      "keywords": [
        "中毒"
      ]
    },
    {
      "id": 15089,
      "name": "流星双斩",
      "intro": "点数-3，造成1倍点数的物理伤害两次。",
      "icon": "asset/image/卡牌/怪物牌/流星双斩.png",
      "keywords": []
    },
    {
      "id": 15090,
      "name": "逐星之箭",
      "intro": "50%几率无视闪避，\n造成1倍点数的法术伤害，\n自身获得1层【增伤】",
      "icon": "asset/image/卡牌/怪物牌/逐星之箭.png",
      "keywords": [
        "闪避",
        "增伤"
      ]
    },
    {
      "id": 15091,
      "name": "圣剑",
      "intro": "点数+3，造成1倍点数的物理伤害。\n目标的护甲和法力减半。",
      "icon": "asset/image/卡牌/怪物牌/圣剑.png",
      "keywords": []
    },
    {
      "id": 15092,
      "name": "搅碎",
      "intro": "造成1倍点数的物理伤害。\n使目标失去2点法力。\n施加2层【流血】",
      "icon": "asset/image/卡牌/怪物牌/搅碎.png",
      "keywords": [
        "流血"
      ]
    },
    {
      "id": 15093,
      "name": "扬尘",
      "intro": "下个回合对对方施加【眩晕】",
      "icon": "asset/image/卡牌/怪物牌/扬尘.png",
      "keywords": [
        "眩晕"
      ]
    },
    {
      "id": 15094,
      "name": "水弹",
      "intro": "造成1倍点数的物理伤害。\n目标每有一层【寒冷】则造成伤害+1，并清空目标【寒冷】。",
      "icon": "asset/image/卡牌/怪物牌/水弹.png",
      "keywords": [
        "寒冷"
      ]
    },
    {
      "id": 15095,
      "name": "浪潮",
      "intro": "目标每有1点法力则点数+1。\n造成6点法术伤害。施加6层【寒冷】。\n清空目标法力。",
      "icon": "asset/image/卡牌/怪物牌/浪潮.png",
      "keywords": [
        "寒冷"
      ]
    }
  ]
};
  var normalized = Core.normalizeCatalog(catalog);
  var controller = UI.createNativeUI({ global: root, catalog: normalized, core: Core, autoStart: true });
  var api = Object.freeze({ version: Core.VERSION, core: Core, catalog: normalized, open: controller.openOverlay, dispose: controller.dispose, getState: controller.getState, controller: controller });
  try { Object.defineProperty(root, "WitchDeckRead", { value: api, configurable: true, enumerable: false, writable: false }); }
  catch (_) { root.WitchDeckRead = api; }
}(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this)));
