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
