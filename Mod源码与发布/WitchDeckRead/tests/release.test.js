'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const artifact = path.join(root, 'release/DeckRead/mod/DeckRead/script.js');
const code = fs.readFileSync(artifact, 'utf8');
const Core = require('../src/core.js');

test('built artifact is one self-contained UMD with the reviewed catalog and checksum', () => {
  const recorded = fs.readFileSync(path.join(root, 'release/DeckRead/SHA256SUMS.txt'), 'utf8');
  const actual = crypto.createHash('sha256').update(fs.readFileSync(artifact)).digest('hex');
  assert.equal(recorded.trim(), actual + '  mod/DeckRead/script.js');
  assert.match(code, /^\/\*! WitchDeckRead v1\.14\.prototype/);
  assert.doesNotMatch(code, /require\s*\(|\.variable\b|\.savedata\b|localStorage|XMLHttpRequest|fetch\s*\(|writeFile|child_process/);
  assert.doesNotMatch(code, /WitchPace|WitchQoL/);
});

test('release evaluates in a bare game-like global and survives missing native UI', () => {
  const cleared = []; let intervals = 0;
  const host = { console: { info() {}, error() {}, log() {} }, setInterval() { intervals++; return 77; }, clearInterval(id) { cleared.push(id); } };
  host.window = host; host.globalThis = host;
  vm.runInNewContext(code, host, { filename: 'DeckRead/script.js' });
  const api = host.WitchDeckRead;
  assert.ok(Object.isFrozen(api)); assert.equal(api.version, '0.1.0'); assert.equal(intervals, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(api.catalog)), JSON.parse(JSON.stringify(Core.normalizeCatalog(JSON.parse(fs.readFileSync(path.join(root, 'src/catalog.json'), 'utf8'))))));
  let state = api.getState(); assert.equal(state.phase, 'waiting'); assert.equal(state.mounted, false); assert.equal(state.errorCount, 0);
  assert.ok(state.waitingFor.includes('GameUI.get') && state.waitingFor.includes('Laya.Text'));
  assert.equal(api.open(), false, 'opening without a DOM is contained');
  state = api.getState(); assert.equal(state.errorCount, 1); assert.equal(state.overlayOpen, false);
  api.dispose(); state = api.getState(); assert.equal(state.phase, 'disposed'); assert.equal(state.disposed, true); assert.deepEqual(cleared, [77]);
  api.dispose(); assert.deepEqual(cleared, [77], 'second disposal is harmless');
});

test('preview is the current artifact only and explicitly labelled offline', () => {
  const preview = fs.readFileSync(path.join(root, 'release/DeckRead/preview.html'), 'utf8'); assert.ok(preview.includes(code.trim()));
  assert.match(preview, /离线浏览器预览 · 非游戏运行截图/);
});
