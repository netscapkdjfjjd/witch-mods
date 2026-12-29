'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Core = require('../src/core.js');
const UI = require('../src/ui.js');
const catalog = Core.normalizeCatalog(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'catalog.json'), 'utf8')));

class FakeText {
  constructor() { this.listeners = {}; this.parent = null; this.destroyed = false; this.color = ''; this.text = ''; }
  on(type, caller, fn) { assert.equal(caller, this); (this.listeners[type] || (this.listeners[type] = [])).push(fn); }
  off(type, caller, fn) { const a = this.listeners[type] || []; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); }
  pos(x, y) { this.x = x; this.y = y; }
  size(w, h) { this.width = w; this.height = h; }
  dispatch(type, event) { for (const fn of (this.listeners[type] || []).slice()) fn(event || {}); }
  destroy(flag) { this.destroyed = flag; this.destroyedFlag = flag; if (this.parent) this.parent.removeChild(this); }
}
class FakeUI {
  constructor(width, height) { this.width = width; this.height = height; this.children = []; this.removed = 0; }
  addChild(node) { if (node.parent) throw new Error('already parented'); this.children.push(node); node.parent = this; }
  removeChild(node) { const i = this.children.indexOf(node); if (i >= 0) this.children.splice(i, 1); this.removed++; node.parent = null; }
}
function fixture(options) {
  options = options || {};
  const ui = new FakeUI(options.width || 1920, options.height || 1080);
  const Laya = options.noLaya ? {} : { Text: FakeText };
  const errors = [];
  const GameUI = options.noUI ? {} : { get(id) { if (options.getThrows) throw new Error('closed'); assert.equal(id, 6); return options.oldUI ? { destroyed: true } : ui; } };
  const timers = { next: 1, active: new Map(), cleared: [], setInterval(fn, ms) { const id = this.next++; this.active.set(id, { fn, ms }); return id; }, clearInterval(id) { this.cleared.push(id); this.active.delete(id); } };
  const overlay = options.overlay || { opens: 0, disposed: 0, open() { this.opens++; return this.result !== false; }, isOpen() { return false; }, dispose() { this.disposed++; } };
  const host = { GameUI, Laya };
  const controller = UI.createNativeUI({ global: host, timers, catalog, core: Core, overlay, autoStart: options.autoStart !== false, log: line => errors.push(line) });
  return { ui, timers, overlay, host, controller, errors };
}

test('native entry mounts once on the observed settings panel and reflects hover state', () => {
  const f = fixture();
  assert.deepEqual(Object.keys(f.host).sort(), ['GameUI', 'Laya']);
  assert.equal(f.ui.children.length, 1); assert.equal(f.timers.active.size, 1);
  const node = f.ui.children[0];
  assert.equal(node.name, 'WitchDeckRead:牌意速查'); assert.equal(node.text, '牌意速查：翻开笔记  >');
  assert.equal(node.font, '荆南波波黑-Bold'); assert.equal(node.fontSize, 24); assert.equal(node.color, '#ffffff');
  assert.equal(node.x, 416); assert.equal(node.y, 610); assert.equal(node.width, 440); assert.equal(node.height, 48);
  assert.equal(node.mouseEnabled, true); assert.equal(node.align, 'left'); assert.equal(node.valign, 'middle');
  assert.deepEqual([f.controller.getState().phase, f.controller.getState().mounted, f.controller.getState().uiId], ['mounted', true, 6]);
  f.controller.tick(); f.controller.refresh(); assert.equal(f.ui.children.length, 1, 'polling never duplicates the button');
  node.dispatch('mouseover'); assert.equal(node.color, '#ff7dbb'); node.dispatch('mouseout'); assert.equal(node.color, '#ffffff');
  let stopped = 0; node.dispatch('click', { stopPropagation() { stopped++; } });
  assert.equal(stopped, 1); assert.equal(f.overlay.opens, 1);
  assert.equal(f.overlay.disposed, 0, 'closing the note is separate from unloading the mod');
  assert.equal(f.controller.getState().errorCount, 0);
});

test('layout scales position but not the readable font/box, and updates on resize', () => {
  const f = fixture({ width: 1280, height: 720 }); const node = f.ui.children[0];
  assert.equal(node.x, 277); assert.equal(node.y, 407); assert.equal(node.width, 440); assert.equal(node.height, 48); assert.equal(node.fontSize, 24);
  f.ui.width = 1920; f.ui.height = 1080; f.controller.tick(); assert.equal(node.x, 416); assert.equal(node.y, 610); assert.equal(f.ui.children.length, 1);
});

test('dispose removes native listeners/node/timer and closes the note', () => {
  const f = fixture(); const node = f.ui.children[0]; const saved = Object.assign({}, node.listeners);
  node.dispatch('click', { stopPropagation() {} }); assert.equal(f.overlay.opens, 1); assert.equal(f.controller.getState().overlayOpen, false);
  f.controller.dispose();
  assert.equal(node.destroyed, true); assert.equal(node.destroyedFlag, true); assert.equal(node.parent, null); assert.equal(f.ui.children.length, 0); assert.equal(f.ui.removed, 1);
  assert.equal(f.timers.active.size, 0); assert.equal(f.timers.cleared.length, 1); assert.equal(f.overlay.disposed, 1);
  for (const type of Object.keys(saved)) assert.equal(saved[type].length, 0, type + ' handler detached');
  assert.equal(f.controller.getState().phase, 'disposed'); assert.equal(f.overlay.opens, 1);
  f.controller.dispose(); f.controller.tick(); f.controller.start(); assert.equal(f.overlay.disposed, 1); assert.equal(f.ui.children.length, 0); assert.equal(f.controller.openOverlay(), false);
});

test('native panel disappearing remounts cleanly; missing APIs only wait and never throw', () => {
  const f = fixture(); const first = f.ui.children[0]; f.ui.removeChild(first);
  f.controller.tick(); assert.equal(first.destroyed, true); assert.equal(f.ui.children.length, 1); assert.notEqual(f.ui.children[0], first);
  const noLaya = fixture({ noLaya: true });
  assert.equal(noLaya.controller.getState().phase, 'waiting'); assert.deepEqual(noLaya.controller.getState().waitingFor, ['Laya.Text']); assert.equal(noLaya.ui.children.length, 0);
  const noUI = fixture({ noUI: true }); assert.equal(noUI.controller.getState().phase, 'waiting'); assert.ok(noUI.controller.getState().waitingFor.includes('GameUI.get'));
  const old = fixture({ oldUI: true }); assert.equal(old.controller.getState().phase, 'waiting'); assert.deepEqual(old.controller.getState().waitingFor, ['GameUI.get(6)']); assert.equal(old.controller.getState().errorCount, 0);
  const bad = fixture({ getThrows: true }); assert.equal(bad.controller.getState().errorCount, 1); assert.equal(bad.controller.getState().lastError.where, 'resolve'); assert.match(bad.errors[0], /\[resolve\] closed/);
});

test('manual start and failed overlay open stay contained', () => {
  const f = fixture({ autoStart: false }); assert.equal(f.ui.children.length, 0); assert.equal(f.controller.getState().phase, 'stopped');
  assert.equal(f.controller.start(), true); assert.equal(f.controller.start(), true); assert.equal(f.ui.children.length, 1); assert.equal(f.timers.active.size, 1);
  f.overlay.result = false; assert.equal(f.controller.openOverlay(), false); assert.equal(f.overlay.opens, 1);
});