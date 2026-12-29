'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cwd = path.resolve(__dirname, '..');
const G = 'D:/steam/steamapps/common/魔女黏糊笔记';
const Rules = require('../src/rules.js');
const Art = require('../src/art.js');
const Style = require('../src/style.js');
const Guide = require('../src/guide.js');
const Main = require('../src/main.js');
const { FakeDocument, byClass, allByClass } = require('./helpers/fake-dom.cjs');

test('stylesheet module is in sync with the human-edited CSS', function () {
  const css = fs.readFileSync(path.join(cwd, 'src', 'guide.css'), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  assert.equal(Style.BASE_CSS, css);
  assert.match(css, /\.wti-panel/); assert.match(css, /\.wti-toggle/);
  // No animation or outside-layer selectors: the only pointer-active elements are ours.
  assert.match(css, /\.wti-toggle \{[^}]*pointer-events: auto/s);
  assert.match(css, /\.wti-panel \{[^}]*pointer-events: auto/s);
  assert.match(css, /:focus-visible/);
});

test('native font loader reads only real TTF files, caps size and returns data URLs', function () {
  assert.equal(typeof Art.isTrueType(Buffer.from([0, 1, 0, 0, 0, 0])), 'boolean');
  assert.equal(Art.isTrueType(Buffer.from([0, 1, 0, 0, 0, 0])), true);
  assert.equal(Art.isTrueType(Buffer.from([137, 80, 78, 71, 0, 0])), false);
  const fonts = Art.loadFonts({ fs: fs, path: path, gameRoot: G });
  assert.equal(typeof fonts.bold, 'string'); assert.equal(typeof fonts.body, 'string');
  assert.ok(fonts.bold.startsWith('data:font/ttf;base64,')); assert.ok(fonts.body.startsWith('data:font/ttf;base64,'));
  assert.ok(Buffer.from(fonts.bold.split(',')[1], 'base64').subarray(0, 4).equals(Buffer.from([0, 1, 0, 0])));
  const css = Style.buildCss(fonts);
  assert.match(css, /font-family:'WTI Native Bold'/); assert.match(css, /font-family:'WTI Native Body'/); assert.match(css, /\.wti-title/);
  assert.doesNotMatch(Style.buildCss(null), /@font-face/);
  assert.deepEqual(Art.loadFonts({ fs: fs, path: path, gameRoot: path.join(cwd, '__no_such_game__') }), { bold: null, body: null });
  let reads = 0, writes = 0;
  const spyFs = { statSync: function () { reads++; return { isFile: function () { return true; }, size: 64 }; }, readFileSync: function () { reads++; return Buffer.concat([Buffer.from([0, 1, 0, 0]), Buffer.alloc(60)]); }, writeFileSync: function () { writes++; } };
  assert.ok(Art.loadFonts({ fs: spyFs, path: path, gameRoot: 'X' }).bold);
  assert.equal(reads, 4); assert.equal(writes, 0);
});

test('main integrates native fonts, runtime namespace, public API and timer ownership', function () {
  const doc = new FakeDocument(), created = [], cleared = [];
  const timers = { setInterval: function (fn, ms) { const id = 'main-timer-' + (created.length + 1); created.push({ id: id, fn: fn, ms: ms }); return id; }, clearInterval: function (id) { cleared.push(id); } };
  const root = { document: doc, GameBattle: { state: 0 }, WitchPace: { original: 'pace-sentinel' }, WitchQoL: { original: 'qol-sentinel' } };
  const runtime = Main.createRuntime({ root: root, modules: { Rules: Rules, Art: Art, Style: Style, Guide: Guide }, timers: timers, pollMs: 180, gameRoot: G });
  assert.ok(Object.isFrozen(runtime));
  assert.equal(root.WitchTacticalInfo, runtime); assert.equal(root.__WitchTacticalInfoBootedV1, runtime);
  assert.equal(created.length, 1); assert.equal(created[0].ms, 180);
  let state = runtime.getState();
  assert.equal(state.version, '0.1.0'); assert.equal(state.phase, 'available'); assert.equal(state.mounted, true); assert.equal(state.battleVisible, false);
  assert.deepEqual(state.fonts, { bold: true, body: true }); assert.equal(state.gameplayChanges, false); assert.equal(state.writesSave, false); assert.equal(state.hooksGameMethods, false);
  const css = doc.body.children[0].shadowRoot.children[0].textContent;
  assert.match(css, /@font-face\{font-family:'WTI Native Bold'/); assert.match(css, /data:font\/ttf;base64,/);
  assert.equal(Main.createRuntime({ root: root, modules: { Rules: Rules, Art: Art, Style: Style, Guide: Guide }, timers: timers, pollMs: 180, gameRoot: G }), runtime);
  assert.equal(created.length, 1);
  state.manual.mine = 999; assert.equal(runtime.getState().manual.mine, null, 'snapshot is detached');
  root.GameBattle.state = 2; runtime.tick();
  assert.equal(runtime.getState().phase, 'available'); assert.equal(runtime.getState().battleVisible, true);
  runtime.toggle(); assert.equal(runtime.getState().phase, 'open');
  const shadow = doc.body.children[0].shadowRoot, inputs = allByClass(shadow, 'wti-input');
  inputs[0].value = '6'; inputs[0].dispatch('input'); inputs[1].value = '2'; inputs[1].dispatch('input');
  assert.deepEqual(runtime.getState().manual, { mine: 6, enemy: 2, relation: 'high' });
  runtime.close(); assert.equal(runtime.getState().open, false); assert.equal(inputs[0].value, ''); assert.equal(inputs[1].value, ''); assert.deepEqual(runtime.getState().manual, { mine: null, enemy: null, relation: null });
  const disposed = runtime.dispose();
  assert.equal(disposed.phase, 'disposed'); assert.equal(runtime.dispose().phase, 'disposed'); assert.deepEqual(cleared, ['main-timer-1']);
  assert.equal(root.WitchTacticalInfo, undefined); assert.equal(root.__WitchTacticalInfoBootedV1, undefined);
  assert.equal(root.WitchPace.original, 'pace-sentinel'); assert.equal(root.WitchQoL.original, 'qol-sentinel');
  assert.equal(doc.body.children.length, 0);
  const again = Main.createRuntime({ root: root, modules: { Rules: Rules, Art: Art, Style: Style, Guide: Guide }, timers: timers, pollMs: 0, gameRoot: G });
  assert.notEqual(again, runtime); assert.equal(root.WitchTacticalInfo, again); assert.equal(doc.body.children.length, 1);
  again.dispose(); assert.equal(doc.body.children.length, 0); assert.deepEqual(created.length, 1, 'pollMs 0 creates no timer');
});

test('missing game root leaves readable system-font fallback and no errors', function () {
  const doc = new FakeDocument(), root = { document: doc, GameBattle: { state: 0 } };
  const runtime = Main.createRuntime({ root: root, modules: { Rules: Rules, Art: Art, Style: Style, Guide: Guide }, pollMs: 0, gameRoot: path.join(cwd, '__no_such_game__') });
  const state = runtime.getState();
  assert.deepEqual(state.fonts, { bold: false, body: false }); assert.equal(state.errorCount, 0); assert.equal(state.mounted, true);
  assert.doesNotMatch(doc.body.children[0].shadowRoot.children[0].textContent, /@font-face/);
  runtime.dispose();
});
