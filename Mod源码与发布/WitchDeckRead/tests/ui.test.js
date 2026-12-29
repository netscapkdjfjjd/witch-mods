'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Core = require('../src/core.js');
const UI = require('../src/ui.js');
const catalog = Core.normalizeCatalog(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'catalog.json'), 'utf8')));

function fakeDocument() {
  const doc = { listeners: {}, head: null, body: null, activeElement: null };
  class Element {
    constructor(tag) {
      this.tagName = String(tag).toUpperCase(); this.children = []; this.parentNode = null; this.listeners = {}; this.attrs = {}; this.dataset = {}; this.value = ''; this.textContent = ''; this._html = '';
      if (this.tagName === 'INPUT') this.valueAttribute = '';
    }
    set innerHTML(value) {
      this._html = String(value);
      if (this.tagName === 'DIV' && this._html.includes('data-wdr-results')) {
        this._input = new Element('input'); this._input.parentNode = this;
        this._results = new Element('div'); this._results.parentNode = this;
      }
    }
    get innerHTML() { return this._html; }
    appendChild(child) { if (child.parentNode) throw new Error('already attached'); child.parentNode = this; this.children.push(child); return child; }
    removeChild(child) { const i = this.children.indexOf(child); if (i < 0) throw new Error('not a child'); this.children.splice(i, 1); child.parentNode = null; return child; }
    addEventListener(type, fn) { (this.listeners[type] || (this.listeners[type] = [])).push(fn); }
    removeEventListener(type, fn) { const a = this.listeners[type] || []; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); }
    dispatch(type, event) { for (const fn of (this.listeners[type] || []).slice()) fn.call(this, event || {}); }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
    focus() { doc.activeElement = this; this.focused = true; }
    setSelectionRange(a, b) { this.selection = [a, b]; }
    querySelector(sel) { if (sel === 'input') return this._input || null; if (sel === '[data-wdr-results]') return this._results || null; return null; }
  }
  doc.createElement = tag => new Element(tag);
  doc.head = new Element('head'); doc.body = new Element('body');
  doc.addEventListener = (type, fn) => { (doc.listeners[type] || (doc.listeners[type] = [])).push(fn); };
  doc.removeEventListener = (type, fn) => { const a = doc.listeners[type] || []; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); };
  doc.dispatch = (type, event) => { for (const fn of (doc.listeners[type] || []).slice()) fn.call(doc, event || {}); };
  return doc;
}

test('renderer is readable, highlights native words, and marks static limitations', () => {
  const html = UI.renderResults(catalog, '', '连击', Core);
  assert.match(html, /<h2>连击<\/h2>/);
  assert.match(html, /本回合可再出一张牌。/);
  assert.match(html, /含该词的牌面 45 条/);
  assert.equal((html.match(/class="wdr-card"/g) || []).length, 45);
  assert.match(html, /<mark>连击<\/mark>/);
  assert.match(html, /不读取当前九张牌/);
  assert.match(html, /左侧数字为含该词的牌面条数，不是强度/);
  assert.match(html, /只读原生目录 1420 个卡槽，其中 342 条有牌面说明/);
  const armor = UI.renderResults(catalog, '护甲', null, Core);
  assert.match(armor, /牌面检索 · 护甲 ·/);
  assert.match(armor, /自动护甲/);
  const draw = UI.renderResults(catalog, '抽牌', null, Core);
  assert.match(draw, /没有吻合的词条/);
  assert.match(draw, /牌面检索 · 抽牌 ·/);
  assert.doesNotMatch(draw, /class="wdr-term/);
  const none = UI.renderResults(catalog, '绝无此词', null, Core);
  assert.match(none, /这一页还没有落墨/);
  assert.match(none, /绝无此词/);
});

test('all native text is escaped and invalid query markup cannot become HTML', () => {
  const evil = '<img src=x onerror=alert(1)>"&#39;';
  const html = UI.renderResults(catalog, evil, null, Core);
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;&quot;&amp;#39;'));
  const injected = Core.normalizeCatalog({ meta: { cardSlots: 1 }, cards: [{ id: 1, name: '<b>牌</b>', intro: '<script>x</script>【甲】' }], keywords: [{ term: '甲', definition: '<img onerror=x>', definitionCards: [1], cards: [1] }] });
  const marked = UI.renderResults(injected, '', '甲', Core);
  assert.ok(!marked.includes('<b>牌</b>') && !marked.includes('<script>') && !marked.includes('<img onerror'));
  assert.match(marked, /&lt;script&gt;x&lt;\/script&gt;【<mark>甲<\/mark>】/);
});

test('overlay opens on demand, filters in place, switches terms, restores focus', () => {
  const doc = fakeDocument(); const previousFocus = doc.createElement('button'); previousFocus.focus();
  const overlay = UI.createOverlay({ document: doc, catalog, core: Core, initialKeyword: '连击' });
  assert.equal(overlay.isOpen(), false); assert.equal(doc.body.children.length, 0);
  assert.equal(overlay.open(), true); assert.equal(overlay.open(), true, 'idempotent while open');
  assert.equal(doc.body.children.length, 1); assert.equal(doc.head.children.length, 1);
  const root = doc.body.children[0]; assert.equal(root.className, 'wdr-scrim'); assert.equal(root.attrs.role, 'dialog');
  assert.match(root.innerHTML, /原生已定义词条 <b>31<\/b>/); assert.match(root.innerHTML, /不改数值/);
  assert.equal(root._input.focused, true); assert.deepEqual(root._input.selection, [0, 0]);
  assert.match(root._results.innerHTML, /<h2>连击<\/h2>/);
  const input = root._input; input.value = '蓄力'; root.dispatch('input', { target: input });
  assert.equal(root._input, input, 'search input is not replaced while typing');
  assert.equal(overlay.getState().selected, '蓄力'); assert.equal(overlay.getState().query, '蓄力');
  assert.match(root._results.innerHTML, /<h2>蓄力<\/h2>/); assert.match(root._results.innerHTML, /含该词的牌面 9 条/);
  input.value = ''; root.dispatch('input', { target: input }); assert.equal(overlay.getState().selected, '蓄力', 'visible previous term stays selected after clearing');
  let stopped = false; const button = doc.createElement('button'); button.dataset.wdrTerm = '寒冷'; button.parentNode = root;
  root.dispatch('click', { target: button, stopPropagation() { stopped = true; } });
  assert.equal(stopped, true); assert.equal(overlay.getState().selected, '寒冷');
  assert.match(root._results.innerHTML, /<h2>寒冷<\/h2>/); assert.match(root._results.innerHTML, /减少一半层数/);
  input.value = '抽牌'; root.dispatch('input', { target: input });
  assert.equal(overlay.getState().selected, null); assert.match(root._results.innerHTML, /牌面检索 · 抽牌/);
  const close = doc.createElement('button'); close.dataset.wdrAction = 'close'; close.parentNode = root;
  root.dispatch('click', { target: close });
  assert.equal(overlay.isOpen(), false); assert.equal(doc.body.children.length, 0); assert.equal(root.innerHTML, '');
  assert.equal(doc.activeElement, previousFocus, 'focus returns to the native control');
  assert.equal((doc.listeners.keydown || []).length, 0); assert.equal((root.listeners.click || []).length, 0); assert.equal((root.listeners.input || []).length, 0);
  for (const type of ['keydown', 'keyup', 'keypress', 'mousedown', 'mouseup', 'wheel']) assert.equal((root.listeners[type] || []).length, 0, type + ' listener released');
  assert.equal(overlay.close(), false); assert.equal(overlay.open(), true); assert.equal(doc.body.children.length, 1);
  assert.equal(overlay.getState().query, '抽牌', 'reopening does not implicitly read any game state');
  overlay.dispose(); assert.equal(overlay.isOpen(), false); assert.equal(doc.head.children.length, 0); assert.equal(doc.body.children.length, 0);
  assert.equal(overlay.open(), false); overlay.dispose(); assert.equal(overlay.getState().disposed, true); assert.equal(overlay.getState().errorCount, 0);
});

test('Escape closes the note and a fresh overlay starts with clean state', () => {
  const doc = fakeDocument(); const overlay = UI.createOverlay({ document: doc, catalog, core: Core });
  overlay.open(); const root = doc.body.children[0]; root._input.value = '不存在'; root.dispatch('input', {});
  assert.equal(overlay.getState().selected, null); assert.match(root._results.innerHTML, /没有找到“不存在”/);
  let stopped = false; doc.dispatch('keydown', { key: 'Escape', stopPropagation() { stopped = true; } });
  assert.equal(stopped, true); assert.equal(overlay.isOpen(), false); assert.equal(doc.body.children.length, 0);
  const next = UI.createOverlay({ document: doc, catalog, core: Core }); next.open(); assert.equal(next.getState().query, ''); next.dispose();
});

test('typing in the note is isolated from document-level game hotkeys', () => {
  const doc = fakeDocument(); const overlay = UI.createOverlay({ document: doc, catalog, core: Core }); overlay.open();
  const root = doc.body.children[0]; let stopped = 0;
  const event = { key: 'a', stopPropagation() { stopped++; }, preventDefault() { throw new Error('typing must not be cancelled'); } };
  root.dispatch('keydown', event); assert.equal(stopped, 1); assert.equal(overlay.isOpen(), true);
  for (const type of ['keyup', 'keypress', 'mousedown', 'mouseup', 'wheel']) { const before = stopped; root.dispatch(type, event); assert.equal(stopped, before + 1, type); }
  root.dispatch('keydown', { key: 'Escape', stopPropagation() { stopped++; } });
  assert.equal(stopped, 7); assert.equal(overlay.isOpen(), false, 'Escape is handled at the overlay before reaching the game');
});

test('missing document and missing globals fail at the boundary, not during module import', () => {
  assert.throws(() => UI.createOverlay({ catalog, core: Core }), /缺少可用 document/);
  assert.throws(() => UI.renderResults(catalog, '', null), /缺少只读查询内核/);
  const doc = fakeDocument(); const bad = { createElement() { throw new Error('DOM blocked'); } }; bad.body = {};
  const overlay = UI.createOverlay({ document: bad, catalog, core: Core }); assert.equal(overlay.open(), false); assert.equal(overlay.getState().errorCount, 1);
});
