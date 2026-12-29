'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const BUNDLE_PATH = path.join(__dirname, '..', 'release', 'WitchPace', 'script.js');
const BUNDLE = fs.readFileSync(BUNDLE_PATH, 'utf8');
class Text {
  constructor() { this.name = ''; this.text = ''; this.handlers = []; this.children = []; this.parent = null; this.destroyed = false; this.x = this.y = 0; this.width = this.height = 0; }
  pos(x, y) { this.x = x; this.y = y; } size(w, h) { this.width = w; this.height = h; }
  on(type, caller, fn) { this.handlers.push({ type, fn }); }
  off(type, caller, fn) { const i = this.handlers.findIndex(h => h.type === type && h.fn === fn); if (i >= 0) this.handlers.splice(i, 1); }
  fire(type) { for (const h of this.handlers.slice()) if (h.type === type) h.fn.call(this, { stopPropagation() {} }); }
  destroy() { if (this.destroyed) return; this.destroyed = true; this.handlers = []; if (this.parent) this.parent.children = this.parent.children.filter(n => n !== this); this.parent = null; }
}
class GUI_Setting { constructor() { this.width = 1920; this.height = 1080; this.children = []; } addChild(n) { this.children.push(n); n.parent = this; } removeChild(n) { const i = this.children.indexOf(n); if (i >= 0) this.children.splice(i, 1); n.parent = null; } }

test('built single-file bundle boots in a browser-like VM with native row, persistence and clean unload', () => {
  assert.match(BUNDLE.split('\n')[0], /^\/\*! WitchPace v0\.2\.0 \| bundled from src\/compat\.js \+ src\/native-ui\.js \+ src\/pace\.js \+ src\/main\.js \| sources [a-f0-9]{16} \*\/$/);
  assert.doesNotMatch(BUNDLE, /WitchQoL|__WitchQoL/);
  assert.doesNotThrow(() => new vm.Script(BUNDLE, { filename: BUNDLE_PATH }));
  const gameRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'witchpace-bundle-')); try {
    const ui = new GUI_Setting(); const timers = new Map(); let nextTimer = 1;
    const root = {
      GameUI: { get(id) { return id === 6 ? ui : undefined; } }, GUI_Setting, UIComponent: { UIBitmap: function UIBitmap() {} },
      Laya: { Text, stage: { width: 1920, height: 1080 } },
      setInterval(fn, ms) { const id = nextTimer++; timers.set(id, { fn, ms }); return id; }, clearInterval(id) { timers.delete(id); },
      setTimeout, clearTimeout, console,
    };
    const sandbox = { window: root, require, process: { cwd: () => gameRoot }, console, setTimeout, clearTimeout, Date };
    vm.runInNewContext(BUNDLE, sandbox, { filename: BUNDLE_PATH });
    const runtime = root.__WitchPaceBootedV1; assert.ok(runtime, 'bundle boot marker'); assert.equal(root.WitchPace.version, '0.2.0'); assert.equal(runtime.getState().mode, 'native');
    assert.equal(ui.children.length, 1); const row = ui.children[0]; assert.equal(row.name, 'WitchPace:出牌节奏'); assert.equal(row.text, '出牌节奏：原生  >');
    assert.equal(runtime.getState().nativeUI.phase, 'mounted'); assert.equal(runtime.getState().compatibility.activeClaims['battle.rhythm'], 'witchpace.profile');
    assert.deepEqual(Array.from(timers.values()).map(t => t.ms).sort((a, b) => a - b), [50, 100], JSON.stringify(runtime.getState().nativeUI));
    row.fire('mouseover'); assert.equal(row.color, '#ff7dbb'); row.fire('mouseout'); assert.equal(row.color, '#ffffff');
    row.fire('click'); assert.equal(root.WitchPace.getMode(), 'light'); assert.equal(row.text, '出牌节奏：轻快  >');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(gameRoot, 'witchpace', 'settings.json'), 'utf8')), { version: 1, mode: 'light' });
    row.fire('click'); assert.equal(root.WitchPace.getMode(), 'strong'); assert.equal(row.text, '出牌节奏：明快  >');
    row.fire('click'); assert.equal(root.WitchPace.getMode(), 'native'); assert.equal(row.text, '出牌节奏：原生  >');
    const log = fs.readFileSync(path.join(gameRoot, 'witchpace', 'runtime.log'), 'utf8'); assert.match(log, /native-ui.*mounted on native settings UI #6/); assert.doesNotMatch(log, /compat\.error/); assert.doesNotMatch(log, /boot failed|faulted|ERROR|animation\.install_failed|animation\.fault/); assert.match(log, /WARN.*animation\.unsupported/);
    const state = runtime.getState(); assert.equal(state.engine.stats.fieldErrors, 0); assert.equal(state.engine.stats.modeChanges, 3); assert.equal(state.compatibility.guard.errors, 0); assert.equal(state.nativeUI.errorCount, 0);
    runtime.dispose(); assert.equal(ui.children.length, 0); assert.equal(row.destroyed, true); assert.equal(timers.size, 0); assert.equal(root.WitchPace, undefined);
  } finally { fs.rmSync(gameRoot, { recursive: true, force: true }); }
});