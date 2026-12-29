/*! WitchTacticalInfo v0.1.0 | standalone optional rules reference | bundled from src/rules.js + src/art.js + src/style.js + src/guide.js + src/main.js | sources f8b2c5a04842dfa3 */
(function (rootWindow) {
  'use strict';
  var nodeRequire = typeof require === 'function' ? require : null;
  if (!nodeRequire) throw new Error("WitchTacticalInfo must run in the game Node/Node-WebKit context");
  // Each embedded UMD gets private CommonJS locals and never replaces the host loader exports.
  function loadRules(module, exports, require) {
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
    return module.exports;
  }
  function loadArt(module, exports, require) {
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('fs'), require('path'));
  else root.WitchTacticalInfoArt = factory(null, null);
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (fs, path) {
  'use strict';
  var VERSION = '0.1.0';
  // Read-only access to the installed game's own fonts. No artwork or font is
  // bundled, extracted to disk, or modified. Any failure falls back to CSS fonts.
  var FONT_FILES = Object.freeze({ bold: '荆南波波黑-Bold.ttf', body: 'Source_Han_Sans.ttf' });
  var MAX_FONT_BYTES = 12 * 1024 * 1024;
  function isTrueType(bytes) {
    return bytes.length > 4 && bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0;
  }
  function readFont(options, id) {
    options = options || {};
    try {
      if (!Object.prototype.hasOwnProperty.call(FONT_FILES, id)) return null;
      var fileFs = options.fs || fs, filePath = options.path || path;
      if (!fileFs || !filePath || typeof options.gameRoot !== 'string' || !options.gameRoot) return null;
      var base = filePath.join(filePath.resolve(options.gameRoot), 'asset', 'font');
      var file = filePath.join(base, FONT_FILES[id]);
      var stat = fileFs.statSync(file);
      if (!stat.isFile() || stat.size < 32 || stat.size > MAX_FONT_BYTES) return null;
      var bytes = fileFs.readFileSync(file);
      if (!isTrueType(bytes)) return null;
      return 'data:font/ttf;base64,' + Buffer.from(bytes).toString('base64');
    } catch (_) { return null; }
  }
  function loadFonts(options) {
    return { bold: readFont(options, 'bold'), body: readFont(options, 'body') };
  }
  return Object.freeze({ version: VERSION, FONT_FILES: FONT_FILES, isTrueType: isTrueType, loadFonts: loadFonts });
}));
    return module.exports;
  }
  function loadStyle(module, exports, require) {
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WitchTacticalInfoStyle = factory();
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  var VERSION = '0.1.0';
  // Generated from src/guide.css by tools/sync-style.cjs. Edit the CSS, then re-run it.
  var BASE_CSS = "/* WitchTacticalInfo 0.1.0 — all selectors live in this mod's own shadow root when available. */\n.wti-toggle {\n  position: absolute; left: 24px; top: 41vh; pointer-events: auto; box-sizing: border-box;\n  display: inline-flex; align-items: center; justify-content: center; min-height: 34px;\n  padding: 7px 12px 8px; margin: 0; cursor: pointer; white-space: nowrap;\n  color: #2b1a15; background: #f3d47f;\n  border: 2px solid #261713; border-radius: 17px 14px 16px 13px / 14px 17px 13px 16px;\n  box-shadow: 0 3px 0 #261713, 0 5px 12px rgba(20, 12, 9, .30);\n  font: 700 15px/1.15 'WTI Native Bold', 'Microsoft YaHei', sans-serif;\n  letter-spacing: .6px; text-shadow: 0 1px 0 rgba(255, 246, 208, .65);\n  transition: background-color .12s ease, box-shadow .12s ease;\n}\n.wti-toggle:hover { background: #ffe59a; }\n.wti-toggle:active { box-shadow: 0 1px 0 #261713; transform: translateY(2px); }\n.wti-toggle:focus-visible, .wti-x:focus-visible, .wti-clear:focus-visible, .wti-input:focus-visible {\n  outline: 3px solid #ff86bf; outline-offset: 2px;\n}\n.wti-panel {\n  position: absolute; left: clamp(106px, 10vw, 156px); top: clamp(68px, 8vh, 92px);\n  width: min(356px, calc(100vw - 128px)); max-height: calc(100vh - 96px); overflow-y: auto;\n  box-sizing: border-box; padding: 17px 19px 15px; margin: 0; pointer-events: auto;\n  color: #2c1c16; text-align: left;\n  background:\n    radial-gradient(ellipse at 12% 4%, rgba(255, 249, 220, .75), transparent 42%),\n    radial-gradient(ellipse at 92% 98%, rgba(207, 152, 91, .24), transparent 48%),\n    repeating-linear-gradient(112deg, rgba(118, 77, 42, .035) 0, rgba(118, 77, 42, .035) 1px, transparent 1px, transparent 7px),\n    linear-gradient(155deg, #fae7b8 0%, #f1d59a 58%, #eac889 100%);\n  border: 3px solid #281915;\n  border-radius: 25px 19px 27px 21px / 21px 28px 19px 25px;\n  box-shadow: 0 6px 0 #1c110e, 0 18px 38px rgba(16, 9, 7, .46), inset 0 0 0 2px rgba(255, 247, 212, .38);\n  scrollbar-color: #9c6a4e rgba(255, 244, 207, .35); scrollbar-width: thin;\n}\n.wti-panel[hidden], .wti-clear[hidden] { display: none !important; }\n.wti-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }\n.wti-heading { min-width: 0; }\n.wti-kicker {\n  display: inline-block; margin: 0 0 2px; padding: 2px 7px; color: #6b3d2e;\n  background: rgba(255, 247, 216, .56); border: 1px solid rgba(91, 52, 35, .38); border-radius: 8px 7px 9px 6px;\n  font: 400 11.5px/1.45 'WTI Native Body', 'Microsoft YaHei', sans-serif; letter-spacing: .35px;\n}\n.wti-title { margin: 0; color: #2a1714; font: 700 30px/1.2 'WTI Native Bold', 'Microsoft YaHei', sans-serif; letter-spacing: 1.5px; text-shadow: 0 1px 0 #fff3c9, 0 2px 0 rgba(98, 51, 36, .18); }\n.wti-x {\n  flex: 0 0 auto; width: 32px; height: 32px; margin: 1px 0 0; padding: 0; cursor: pointer;\n  color: #2b1a15; background: #fff0c7; border: 2px solid #2b1a15; border-radius: 50% 47% 52% 48%;\n  box-shadow: 0 2px 0 #2b1a15; font: 700 21px/1 'WTI Native Bold', sans-serif;\n}\n.wti-x:hover { background: #ffd2e4; }\n.wti-x:active { transform: translateY(1px); box-shadow: 0 1px 0 #2b1a15; }\n.wti-lead { margin: 7px 0 10px; color: #4a2d21; font: 400 14px/1.62 'WTI Native Body', 'Microsoft YaHei', sans-serif; }\n.wti-bands { display: flex; flex-direction: column; gap: 7px; margin: 0; padding: 0; list-style: none; }\n.wti-band {\n  display: flex; align-items: flex-start; gap: 10px; padding: 8px 9px;\n  background: rgba(255, 247, 219, .42); border: 1.5px solid rgba(60, 36, 27, .42);\n  border-radius: 13px 11px 14px 12px / 11px 14px 12px 13px;\n}\n.wti-rel {\n  flex: 0 0 82px; box-sizing: border-box; padding: 5px 3px 6px; text-align: center; color: #2a1813;\n  border: 2px solid #2a1813; border-radius: 11px 9px 12px 10px / 10px 12px 9px 11px;\n  box-shadow: 0 2px 0 #2a1813; font: 700 15px/1.25 'WTI Native Bold', 'Microsoft YaHei', sans-serif; white-space: nowrap;\n}\n.wti-band-high .wti-rel { background: #f5c64d; }\n.wti-band-low .wti-rel { background: #ffa6cd; }\n.wti-band-equal .wti-rel { background: #e4d8ba; }\n.wti-copy { min-width: 0; flex: 1 1 auto; }\n.wti-band-title { margin: 0 0 2px; color: #2d1a15; font: 700 15.5px/1.35 'WTI Native Bold', 'Microsoft YaHei', sans-serif; letter-spacing: .35px; }\n.wti-point { margin: 0; color: #3d281e; font: 400 13.5px/1.58 'WTI Native Body', 'Microsoft YaHei', sans-serif; }\n.wti-point + .wti-point { margin-top: 2px; }\n.wti-point b { font-weight: 700; }\n.wti-band-high .wti-point b { color: #765000; }\n.wti-band-low .wti-point b { color: #8d2459; }\n.wti-band-equal .wti-point b { color: #624c3c; }\n.wti-band-equal { background: rgba(255, 249, 227, .34); border-style: dashed; }\n.wti-notes { margin: 9px 0 0; padding: 7px 9px 6px 11px; border-left: 3px solid #d85a94; border-radius: 0 8px 9px 0; background: rgba(255, 248, 222, .36); }\n.wti-note { margin: 0; color: #614536; font: 400 12px/1.58 'WTI Native Body', 'Microsoft YaHei', sans-serif; }\n.wti-note + .wti-note { margin-top: 2px; }\n.wti-calc { margin-top: 10px; padding-top: 9px; border-top: 2px dashed rgba(83, 51, 37, .34); }\n.wti-calc-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; margin-bottom: 5px; }\n.wti-calc-title { color: #2d1a15; font: 700 15px/1.3 'WTI Native Bold', 'Microsoft YaHei', sans-serif; }\n.wti-calc-hint { color: #6f4a37; font: 400 11.5px/1.4 'WTI Native Body', 'Microsoft YaHei', sans-serif; }\n.wti-calc-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }\n.wti-field { display: inline-flex; align-items: center; gap: 4px; color: #39241c; font: 700 13.5px/1.3 'WTI Native Bold', 'Microsoft YaHei', sans-serif; }\n.wti-input {\n  box-sizing: border-box; width: 48px; height: 29px; padding: 2px 3px; text-align: center; color: #2b1914;\n  background: #fff5d4; border: 2px solid #352019; border-radius: 8px 7px 9px 7px;\n  box-shadow: inset 0 1px 2px rgba(77, 44, 21, .18); font: 700 17px/1.2 'WTI Native Bold', 'Microsoft YaHei', sans-serif;\n  -moz-appearance: textfield; appearance: textfield;\n}\n.wti-input::-webkit-inner-spin-button, .wti-input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }\n.wti-vs { color: #85543e; font: 700 13px/1 'WTI Native Bold', 'Microsoft YaHei', sans-serif; padding: 0 1px; }\n.wti-clear {\n  margin-left: auto; padding: 4px 9px 4px; color: #4e2c20; background: rgba(255, 244, 210, .72);\n  border: 1.5px solid rgba(55, 31, 23, .72); border-radius: 9px 8px 10px 8px; cursor: pointer;\n  font: 700 12px/1.25 'WTI Native Bold', 'Microsoft YaHei', sans-serif;\n}\n.wti-clear:hover { background: #ffd2e4; }\n.wti-output { display: block; min-height: 18px; margin-top: 6px; padding: 5px 8px; box-sizing: border-box; width: 100%; color: #3a211a; background: rgba(255, 247, 223, .56); border-radius: 8px 7px 9px 7px; font: 400 12.8px/1.5 'WTI Native Body', 'Microsoft YaHei', sans-serif; }\n.wti-output[data-state='ready'] { color: #24140f; font-weight: 700; }\n.wti-output[data-state='invalid'] { color: #842447; }\n";
  function buildCss(fonts) {
    var faces = '';
    fonts = fonts || {};
    // Data URLs come only from read-only native TTFs; no user-controlled text is interpolated.
    if (fonts.bold) faces += "@font-face{font-family:'WTI Native Bold';src:url('" + fonts.bold + "') format('truetype');font-weight:700;font-style:normal;font-display:swap}" + '\n';
    if (fonts.body) faces += "@font-face{font-family:'WTI Native Body';src:url('" + fonts.body + "') format('truetype');font-weight:400;font-style:normal;font-display:swap}" + '\n';
    return faces + BASE_CSS;
  }
  return Object.freeze({ version: VERSION, buildCss: buildCss, BASE_CSS: BASE_CSS });
}));
    return module.exports;
  }
  function loadGuide(module, exports, require) {
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WitchTacticalInfoGuide = factory();
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  var VERSION = '0.1.0';
  var ROOT_ID = 'witch-tactical-info-root';
  var PANEL_ID = 'wti-guide-panel';

  function createGuide(options) {
    options = options || {};
    var root = options.root;
    if (!root) throw new Error('WitchTacticalInfo: root window is required');
    var doc = options.document || root.document || null;
    var rules = options.rules || root.WitchTacticalInfoRules;
    var style = options.style || root.WitchTacticalInfoStyle;
    if (!rules || !rules.RULES || !rules.compareDice) throw new Error('WitchTacticalInfo: rules module is missing');
    if (!style || typeof style.buildCss !== 'function') throw new Error('WitchTacticalInfo: style module is missing');
    var pollMs = 200;
    if (typeof options.pollMs === 'number' && isFinite(options.pollMs) && options.pollMs >= 0) pollMs = options.pollMs;
    var state = {
      disposed: false, started: false, timer: null, node: null, surface: null, parent: null, shadow: false,
      toggle: null, panel: null, close: null, mineInput: null, enemyInput: null, clear: null, output: null,
      fonts: options.fonts || null, listeners: [], battleVisible: false, open: false,
      mine: null, enemy: null, relation: null, errorCount: 0, lastError: null
    };

    function errorInfo(error, where) {
      return {
        name: String(error && error.name || 'Error'), message: String(error && error.message || error),
        where: String(where || 'internal')
      };
    }
    function report(error, where) {
      state.errorCount++;
      state.lastError = errorInfo(error, where);
    }
    function el(tag, cls, text) {
      var node = doc.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined && text !== null) node.textContent = String(text);
      return node;
    }
    function attr(node, key, value) {
      if (node && typeof node.setAttribute === 'function') node.setAttribute(key, String(value));
    }
    function append(parent, child) { parent.appendChild(child); return child; }
    function listen(target, type, fn) {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, fn);
      state.listeners.push({ target: target, type: type, fn: fn });
    }
    function focus(node) {
      if (node && typeof node.focus === 'function') { try { node.focus(); } catch (_) {} }
    }

    function setOutput(text, kind) {
      if (!state.output) return;
      state.output.textContent = String(text);
      attr(state.output, 'data-state', kind);
    }
    function resetCalculator() {
      if (state.mineInput) state.mineInput.value = '';
      if (state.enemyInput) state.enemyInput.value = '';
      state.mine = null;
      state.enemy = null;
      state.relation = null;
      setOutput(rules.RULES.calc.empty, 'hint');
    }
    function updateCalculator() {
      var rawMine = state.mineInput && state.mineInput.value != null ? String(state.mineInput.value) : '';
      var rawEnemy = state.enemyInput && state.enemyInput.value != null ? String(state.enemyInput.value) : '';
      state.mine = null;
      state.enemy = null;
      state.relation = null;
      if (!rawMine.trim() || !rawEnemy.trim()) { setOutput(rules.RULES.calc.empty, 'hint'); return; }
      var mine = rules.parseDice(rawMine), enemy = rules.parseDice(rawEnemy);
      if (mine === null || enemy === null) { setOutput(rules.RULES.calc.invalid, 'invalid'); return; }
      state.mine = mine;
      state.enemy = enemy;
      state.relation = rules.compareDice(mine, enemy);
      setOutput(rules.comparisonText(mine, enemy), 'ready');
    }
    function onToggle() {
      if (state.disposed || !state.battleVisible) return;
      setOpen(!state.open);
    }
    function onClose() { setOpen(false); focus(state.toggle); }
    function onClear() { resetCalculator(); }
    function onInput() { updateCalculator(); }
    function onKeydown(event) {
      if (!state.open || !event) return;
      if (event.key !== 'Escape' && event.key !== 'Esc') return;
      try { if (typeof event.preventDefault === 'function') event.preventDefault(); } catch (_) {}
      try { if (typeof event.stopPropagation === 'function') event.stopPropagation(); } catch (_) {}
      setOpen(false);
      focus(state.toggle);
    }

    function makeField(text, aria, key) {
      var label = el('label', 'wti-field');
      label.appendChild(doc.createTextNode(text + ' '));
      var input = el('input', 'wti-input');
      input.type = 'number';
      input.step = '1';
      input.value = '';
      input.autocomplete = 'off';
      attr(input, 'inputmode', 'numeric');
      attr(input, 'aria-label', aria);
      attr(input, 'autocomplete', 'off');
      attr(input, 'data-wti', key);
      append(label, input);
      return { label: label, input: input };
    }

    function mountDom() {
      if (state.node) return true;
      if (!doc) doc = options.document || root.document || null;
      if (!doc || typeof doc.createElement !== 'function') return false;
      var body = doc.body || doc.documentElement;
      if (!body || typeof body.appendChild !== 'function') return false;
      var host = el('div', 'wti-host');
      host.id = ROOT_ID;
      attr(host, 'data-witch-tactical-info', VERSION);
      attr(host, 'aria-hidden', 'true');
      // Only our own transparent viewport-sized host is non-interactive; the small
      // disclosure button and an opened panel explicitly restore pointer events.
      host.style.position = 'fixed';
      host.style.left = '0'; host.style.top = '0'; host.style.right = '0'; host.style.bottom = '0';
      host.style.width = '100%'; host.style.height = '100%';
      host.style.zIndex = '2147482010';
      host.style.pointerEvents = 'none';
      host.style.display = 'none';
      host.style.background = 'transparent';
      host.style.border = '0';
      var surface = host;
      if (typeof host.attachShadow === 'function') {
        try {
          var shadowRoot = host.attachShadow({ mode: 'open' });
          if (shadowRoot && typeof shadowRoot.appendChild === 'function') { surface = shadowRoot; state.shadow = true; }
        } catch (error) { report(error, 'mount.shadow'); surface = host; state.shadow = false; }
      }
      var styleNode = el('style', 'wti-style');
      styleNode.textContent = style.buildCss(state.fonts);
      append(surface, styleNode);

      var toggle = el('button', 'wti-toggle', '? 骰点速查');
      toggle.type = 'button';
      attr(toggle, 'aria-label', '打开或收起骰点速查');
      attr(toggle, 'aria-expanded', 'false');
      attr(toggle, 'aria-controls', PANEL_ID);
      attr(toggle, 'title', '可选的新手速记；不改变出牌、数值或规则');
      append(surface, toggle);

      var panel = el('section', 'wti-panel');
      panel.id = PANEL_ID;
      attr(panel, 'role', 'dialog');
      attr(panel, 'aria-modal', 'false');
      attr(panel, 'aria-label', '骰点速查：公开玩家攻略速记');
      panel.hidden = true;
      var head = append(panel, el('div', 'wti-head'));
      var heading = append(head, el('div', 'wti-heading'));
      append(heading, el('div', 'wti-kicker', rules.RULES.kicker));
      append(heading, el('h2', 'wti-title', rules.RULES.title));
      var close = append(head, el('button', 'wti-x', '×'));
      close.type = 'button';
      attr(close, 'aria-label', '关闭速查');
      attr(close, 'title', '关闭（Esc）');
      append(panel, el('p', 'wti-lead', rules.RULES.lead));

      var bands = append(panel, el('ul', 'wti-bands'));
      attr(bands, 'aria-label', '三种骰点关系');
      rules.RULES.bands.forEach(function (band) {
        var item = append(bands, el('li', 'wti-band wti-band-' + band.key));
        attr(item, 'data-relation', band.key);
        append(item, el('div', 'wti-rel', band.relation));
        var copy = append(item, el('div', 'wti-copy'));
        append(copy, el('h3', 'wti-band-title', band.title));
        band.points.forEach(function (point) {
          var p = append(copy, el('p', 'wti-point'));
          append(p, el('b', '', point[0] + '：'));
          append(p, doc.createTextNode(point[1]));
        });
      });

      var notes = append(panel, el('div', 'wti-notes'));
      attr(notes, 'aria-label', '说明与边界');
      rules.RULES.notes.forEach(function (note) { append(notes, el('p', 'wti-note', note)); });

      var calc = append(panel, el('div', 'wti-calc'));
      var calcHead = append(calc, el('div', 'wti-calc-head'));
      append(calcHead, el('span', 'wti-calc-title', rules.RULES.calc.title));
      append(calcHead, el('span', 'wti-calc-hint', rules.RULES.calc.hint));
      var row = append(calc, el('div', 'wti-calc-row'));
      var mine = makeField('我', '手动填入：我亮出的骰点（不是实时读数）', 'mine');
      append(row, mine.label);
      append(row, el('span', 'wti-vs', '对'));
      var enemy = makeField('敌', '手动填入：对手亮出的骰点（不是实时读数）', 'enemy');
      append(row, enemy.label);
      var clear = append(row, el('button', 'wti-clear', rules.RULES.calc.clear));
      clear.type = 'button';
      attr(clear, 'aria-label', '清空手动试算');
      var output = append(calc, el('output', 'wti-output', rules.RULES.calc.empty));
      attr(output, 'aria-live', 'polite');
      attr(output, 'data-state', 'hint');
      append(surface, panel);

      body.appendChild(host);
      state.node = host;
      state.surface = surface;
      state.parent = body;
      state.toggle = toggle;
      state.panel = panel;
      state.close = close;
      state.mineInput = mine.input;
      state.enemyInput = enemy.input;
      state.clear = clear;
      state.output = output;
      listen(toggle, 'click', onToggle);
      listen(close, 'click', onClose);
      listen(clear, 'click', onClear);
      listen(mine.input, 'input', onInput);
      listen(enemy.input, 'input', onInput);
      listen(host, 'keydown', onKeydown);
      return true;
    }

    function setOpen(next) {
      next = !!next;
      if (state.disposed || !state.battleVisible) next = false;
      state.open = next;
      if (state.panel) state.panel.hidden = !next;
      if (state.toggle) attr(state.toggle, 'aria-expanded', next ? 'true' : 'false');
      if (!next) resetCalculator();
    }

    // The ONLY game property we read is the original engine's active-battle flag.
    // No hands, played cards, intents, dice, curses, randomness or actors are read.
    function isBattleActive() {
      try {
        var battle = root.GameBattle;
        return !!(battle && battle.state === 2);
      } catch (error) { report(error, 'isBattleActive'); return false; }
    }

    function syncVisibility() {
      var active = isBattleActive();
      state.battleVisible = active;
      if (state.node) {
        state.node.style.display = active ? 'block' : 'none';
        attr(state.node, 'aria-hidden', active ? 'false' : 'true');
      }
      if (!active && state.open) setOpen(false);
    }

    function tick() {
      if (state.disposed) return getState();
      try {
        syncVisibility();
        if (!state.node && mountDom()) syncVisibility();
      } catch (error) { report(error, 'tick'); }
      return getState();
    }

    function timerHost() { return options.timers || root; }
    function schedule() {
      if (state.disposed || state.timer !== null || pollMs === 0) return;
      var host = timerHost();
      try {
        if (typeof host.setInterval !== 'function') return;
        var id = host.setInterval(function () { tick(); }, pollMs);
        state.timer = id === undefined ? null : id;
      } catch (error) { state.timer = null; report(error, 'schedule'); }
    }
    function unschedule() {
      if (state.timer === null) return;
      var host = timerHost(), id = state.timer;
      state.timer = null;
      try { if (typeof host.clearInterval === 'function') host.clearInterval(id); } catch (error) { report(error, 'unschedule'); }
    }
    function start() {
      if (state.disposed) return false;
      if (state.started) return true;
      state.started = true;
      tick();
      schedule();
      return true;
    }
    function toggle() {
      if (!state.disposed && state.battleVisible && state.node) setOpen(!state.open);
      return getState();
    }
    function open() {
      if (!state.disposed && state.battleVisible && state.node) setOpen(true);
      return getState();
    }
    function close() {
      if (!state.disposed) setOpen(false);
      return getState();
    }
    function getState() {
      var phase = 'waiting';
      if (state.disposed) phase = 'disposed';
      else if (state.started && state.node) phase = state.open ? 'open' : 'available';
      return {
        version: VERSION, phase: phase, disposed: state.disposed, started: state.started,
        mounted: !!state.node, shadow: state.shadow, battleVisible: state.battleVisible, open: state.open,
        manual: { mine: state.mine, enemy: state.enemy, relation: state.relation },
        writesSave: false, hooksGameMethods: false, errorCount: state.errorCount,
        lastError: state.lastError ? { name: state.lastError.name, message: state.lastError.message, where: state.lastError.where } : null
      };
    }
    function dispose() {
      if (state.disposed) return getState();
      state.disposed = true;
      state.started = false;
      unschedule();
      while (state.listeners.length) {
        var item = state.listeners.pop();
        try { if (typeof item.target.removeEventListener === 'function') item.target.removeEventListener(item.type, item.fn); } catch (_) {}
      }
      state.open = false;
      state.battleVisible = false;
      var node = state.node;
      state.node = null; state.surface = null; state.parent = null;
      state.toggle = null; state.panel = null; state.close = null; state.mineInput = null; state.enemyInput = null; state.clear = null; state.output = null;
      if (node) {
        try { if (node.parentNode) node.parentNode.removeChild(node); } catch (_) {}
      }
      state.mine = null; state.enemy = null; state.relation = null;
      return getState();
    }
    return Object.freeze({ version: VERSION, start: start, tick: tick, toggle: toggle, open: open, close: close, getState: getState, dispose: dispose });
  }
  return Object.freeze({ version: VERSION, ROOT_ID: ROOT_ID, PANEL_ID: PANEL_ID, createGuide: createGuide });
}));
    return module.exports;
  }
  function loadMain(module, exports, require) {
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WitchTacticalInfoMain = factory();
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  var VERSION = '0.1.0';
  function createRuntime(options) {
    options = options || {};
    var root = options.root;
    if (!root) throw new Error('WitchTacticalInfo main: root window is required');
    var modules = options.modules || {};
    if (!modules.Rules || !modules.Art || !modules.Style || !modules.Guide) throw new Error('WitchTacticalInfo main: bundled modules are missing');
    var existing = root.__WitchTacticalInfoBootedV1;
    if (existing) return existing;
    var nodeRequire = options.nodeRequire || null;
    if (!nodeRequire && typeof require === 'function') nodeRequire = require;
    var fs = options.fs || null, path = options.path || null;
    if (!fs && nodeRequire) { try { fs = nodeRequire('fs'); } catch (_) { fs = null; } }
    if (!path && nodeRequire) { try { path = nodeRequire('path'); } catch (_) { path = null; } }
    var gameRoot = options.gameRoot;
    if (!gameRoot && typeof process !== 'undefined' && process && typeof process.cwd === 'function') { try { gameRoot = process.cwd(); } catch (_) { gameRoot = null; } }
    var fonts = { bold: null, body: null };
    // Read-only use of the installed game's own fonts for matching typography.
    // Failures are silent and leave the system-font CSS fallback intact.
    try { fonts = modules.Art.loadFonts({ fs: fs, path: path, gameRoot: gameRoot }); } catch (_) { fonts = { bold: null, body: null }; }
    var guide = modules.Guide.createGuide({ root: root, fonts: fonts, rules: modules.Rules, style: modules.Style, pollMs: options.pollMs, timers: options.timers });
    guide.start();
    var disposed = false;
    function getState() {
      var snapshot = guide.getState();
      snapshot.fonts = { bold: !!fonts.bold, body: !!fonts.body };
      snapshot.gameplayChanges = false;
      return snapshot;
    }
    function tick() { return guide.tick(); }
    function toggle() { guide.toggle(); return getState(); }
    function close() { guide.close(); return getState(); }
    function dispose() {
      if (disposed) return getState();
      disposed = true;
      guide.dispose();
      try { if (root.WitchTacticalInfo === publicApi) delete root.WitchTacticalInfo; } catch (_) {}
      try { if (root.__WitchTacticalInfoBootedV1 === runtime) delete root.__WitchTacticalInfoBootedV1; } catch (_) {}
      return getState();
    }
    var publicApi = Object.freeze({ version: VERSION, getState: getState, tick: tick, toggle: toggle, close: close, dispose: dispose });
    var runtime = publicApi;
    root.WitchTacticalInfo = publicApi;
    root.__WitchTacticalInfoBootedV1 = runtime;
    return runtime;
  }
  return Object.freeze({ version: VERSION, createRuntime: createRuntime });
}));
    return module.exports;
  }
  try {
    var __rules = loadRules({ exports: {} }, {}, nodeRequire);
    var __art = loadArt({ exports: {} }, {}, nodeRequire);
    var __style = loadStyle({ exports: {} }, {}, nodeRequire);
    var __guide = loadGuide({ exports: {} }, {}, nodeRequire);
    var __main = loadMain({ exports: {} }, {}, nodeRequire);
    __main.createRuntime({ root: rootWindow, nodeRequire: nodeRequire, modules: { Rules: __rules, Art: __art, Style: __style, Guide: __guide } });
  } catch (error) {
    // A boot fault is logged to console only: no file writes and no partial hooks are kept.
    try { if (rootWindow.console && rootWindow.console.error) rootWindow.console.error('[WitchTacticalInfo] boot failed', error); } catch (_) {}
  }
}(typeof window !== 'undefined' ? window : this));
