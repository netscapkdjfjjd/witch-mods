'use strict';
// Integration test of the actual release artifact, not the source modules.
// A vm context supplies only host require/process.cwd, plus deterministic
// clock/DOM fixtures. It does not emulate Chromium layout or a real NW window.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const vm = require('node:vm'); const { createRequire } = require('node:module');
const { createFakeEnv } = require('./helpers.js'); const { FakeDocument } = require('./fakedom.js');
const artifact = path.resolve(__dirname, '..', 'release', 'WitchQoL', 'script.js');
const bundle = fs.readFileSync(artifact, 'utf8');
const hostRequire = createRequire(artifact);
function save(root, name, value) { const dir = path.join(root, 'savedata'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name), value); }
function card(doc, id) { return doc.byClass('wq-slip').find(n => n.getAttribute('data-id') === id); }

test('release v0.2 script.js: auto-starts native journal, saves only after native success, restores selected page on reload', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'witchqol-bundle-')); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const savePath = path.join(root, 'savedata', 'life.gcdata'); save(root, 'life.gcdata', 'BUNDLE-START');
  const host = createFakeEnv(Date.now()); const doc = new FakeDocument(); host.env.document = doc; const originalDate = host.env.Date, originalTimeout = host.env.setTimeout;
  const game = { calls: [] };
  game.saveGame = function (index, onFin) { save(root, 'life.gcdata', 'BUNDLE-SLOT-' + index); save(root, 'gamedata1.gcdata', 'BUNDLE-SLOT-DATA-' + index); onFin.runWith([true]); return 'native-slot'; };
  game.saveGlobalData = function (onFin, payload) { game.calls.push(payload); save(root, 'life.gcdata', 'BUNDLE-NATIVE-' + game.calls.length); onFin.runWith([true]); return 'native-global'; };
  host.env.SinglePlayerGame = game; const originalSlot = game.saveGame, originalGlobal = game.saveGlobalData;
  const sandbox = { window: host.env, require: hostRequire, process: { cwd: () => root, pid: 4242 }, Buffer: Buffer, console: console };
  vm.createContext(sandbox);
  function launch() { vm.runInContext(bundle, sandbox, { filename: 'mod/WitchQoL/script.js' }); return host.env.__WitchQoL; }

  const first = launch(); assert.ok(first); assert.equal(first.version, '0.3.0'); assert.equal(first.getBootInfo().status, 'none'); const state = first.getState();
  assert.equal(state.monitorStatus.status, 'ready'); assert.notEqual(game.saveGame, originalSlot); assert.notEqual(game.saveGlobalData, originalGlobal);
  assert.equal(doc.byClass('wq-toggle').length, 0); assert.equal(doc.byClass('wq-panel').length, 0); assert.equal(doc.byClass('wq-root').length, 1); assert.equal(doc.byClass('wq-book').length, 1); assert.equal(doc.byClass('wq-launch').length, 1);
  assert.equal(first.getNativeTexture('gear'), null); assert.equal(first.getNativeFont('title'), null); // fixture has no game assets: plain-colour/text fallback CSS
  assert.match(doc.byTag('style')[0].textContent, /wq-book/); assert.doesNotMatch(doc.byTag('style')[0].textContent, /__WQ_(?:TEX|FONT)_/);
  doc.byClass('wq-launch')[0].click(); assert.equal(state.open, true); const book = doc.byClass('wq-book')[0]; assert.equal(book.style.display, 'flex'); assert.match(book.textContent, /时光手札/); assert.match(book.textContent, /正在聆听原生保存/); assert.match(book.textContent, /在游戏里完成一次保存/); assert.match(book.textContent, /WitchQoL v0\.3\.0/);
  // The packaged artifact withdraws acceleration controls and leaves native clocks alone.
  assert.equal(doc.byClass('wq-tempo').length, 0); assert.equal(doc.byClass('wq-launch-speed').length, 0); assert.equal(book.getAttribute('aria-label'), '时光手札 · WitchQoL 原生存档手札（实验性保护）');
  assert.equal(first.getClock(), null); assert.strictEqual(host.env.Date, originalDate); assert.strictEqual(host.env.setTimeout, originalTimeout);
  const r0 = host.now; host.advance(500); assert.equal(host.env.Date.now(), r0 + 500); assert.equal(first.setSpeed(2), false); assert.equal(state.settings.speed, 1);

  // Manual snapshot through the rendered button; the game itself is not called.
  doc.byClass('wq-mini-primary')[0].click(); const manual = state.backups.find(b => b.valid && b.manifest.kind === 'manual'); assert.ok(manual); assert.equal(state.backups.length, 1); assert.match(state.message.text, /已留存当前原生文件/); assert.equal(fs.readFileSync(savePath, 'utf8'), 'BUNDLE-START'); assert.equal(game.calls.length, 0); assert.match(doc.byClass('wq-detail')[0].textContent, /手动留存/); assert.ok(card(doc, manual.id).className.includes('wq-selected'));

  // A mocked native save writes its own bytes, reports success to its own callback, and only then is snapshotted.
  let userArgs = null; const nativeReturn = host.env.SinglePlayerGame.saveGlobalData({ runWith: a => { userArgs = a; } }, { tag: 'bundle' }); assert.equal(nativeReturn, 'native-global'); assert.deepEqual(userArgs, [true]); assert.deepEqual(game.calls[0], { tag: 'bundle' }); assert.equal(fs.readFileSync(savePath, 'utf8'), 'BUNDLE-NATIVE-1'); assert.equal(state.backups.length, 2); const auto = state.backups.find(b => b.valid && b.manifest.origin === 'native-progress'); assert.ok(auto); assert.equal(state.monitorStatus.status, 'created'); assert.match(state.message.text, /原生进度保存成功/); assert.match(card(doc, auto.id).textContent, /原生进度保存/); assert.ok(card(doc, manual.id).className.includes('wq-selected'));
  card(doc, auto.id).click(); assert.ok(card(doc, auto.id).className.includes('wq-selected')); assert.match(doc.byClass('wq-detail')[0].textContent, /游戏报告原生进度保存成功后/); card(doc, manual.id).click(); assert.match(doc.byClass('wq-detail')[0].textContent, /手动留存/); assert.equal(fs.readFileSync(savePath, 'utf8'), 'BUNDLE-NATIVE-1');

  // v0.3.0: one click on 立即读档 queues the restore immediately; cancel still works.
  doc.byClass('wq-restore')[0].click(); assert.ok(state.pending); assert.equal(state.pending.backupId, manual.id); assert.equal(state.pending.state, 'queued'); assert.equal(state.pending.version, 2); assert.match(state.message.text, /重新启动游戏/); assert.equal(state.pending.preRestoreId, undefined); assert.equal(doc.byClass('wq-disabled')[0].disabled, true); assert.equal(fs.readFileSync(savePath, 'utf8'), 'BUNDLE-NATIVE-1');
  doc.byClass('wq-cancel')[0].click(); assert.equal(state.pending, null); assert.equal(fs.existsSync(path.join(root, 'witchqol', 'pending-restore.json')), false); assert.match(state.message.text, /已取消/); assert.equal(doc.byClass('wq-restore').length, 1);
  doc.byClass('wq-restore')[0].click(); assert.ok(state.pending); assert.equal(state.pending.backupId, manual.id); assert.equal(state.pending.state, 'queued'); assert.equal(fs.readFileSync(savePath, 'utf8'), 'BUNDLE-NATIVE-1');
  first.dispose(); assert.equal(host.env.Date, originalDate); assert.equal(host.env.__WitchQoL, null); assert.equal(game.saveGame, originalSlot); assert.equal(game.saveGlobalData, originalGlobal); assert.equal(doc.byClass('wq-root').length, 0); assert.equal(doc.byTag('style').length, 0); assert.equal(host.pending().length, 0); assert.equal(fs.readFileSync(savePath, 'utf8'), 'BUNDLE-NATIVE-1');

  // Second actual script evaluation: pending restore happens synchronously before UI mount.
  const second = launch(); assert.ok(second); const boot = second.getBootInfo(); assert.strictEqual(boot, second.getState().bootInfo); assert.equal(boot.status, 'restored'); assert.equal(boot.backupId, manual.id); assert.deepEqual(Array.from(boot.restoredFiles), ['life.gcdata']); assert.deepEqual(Array.from(boot.superseded), []); assert.deepEqual(Array.from(boot.quarantined), []); assert.match(boot.preRestoreId, /pre-restore/); const preId = boot.preRestoreId;
  assert.equal(fs.readFileSync(savePath, 'utf8'), 'BUNDLE-START'); assert.equal(second.getState().pending, null); assert.equal(fs.existsSync(path.join(root, 'witchqol', 'pending-restore.json')), false); assert.equal(second.getState().settings.speed, 1); assert.equal(second.getState().settings.autoBackup, true); assert.equal(second.getClock(), null); assert.equal(second.getState().monitorStatus.status, 'ready');
  const backups = second.getState().backups; assert.equal(backups.filter(b => b.valid).length, 3); const pre = backups.find(b => b.valid && b.manifest.kind === 'pre-restore'); assert.equal(pre.id, preId); assert.ok(backups.some(b => b.valid && b.manifest.origin === 'native-progress')); assert.ok(backups.some(b => b.valid && b.manifest.kind === 'manual')); assert.equal(fs.readFileSync(path.join(pre.dir, 'life.gcdata'), 'utf8'), 'BUNDLE-NATIVE-1');
  doc.byClass('wq-launch')[0].click(); assert.equal(second.getState().open, true); assert.match(doc.byClass('wq-book')[0].textContent, /已从选中的那一页重新出发/); assert.match(doc.byClass('wq-note-good')[0].textContent, /恢复了 1 个文件/); assert.equal(doc.byClass('wq-slip').length, 3); assert.equal(doc.byClass('wq-tempo').length, 0); assert.equal(second.getClock(), null); assert.match(doc.byClass('wq-watch-title')[0].textContent, /正在聆听原生保存/);
  assert.ok(fs.existsSync(path.join(root, 'witchqol', 'runtime.log'))); const log = fs.readFileSync(path.join(root, 'witchqol', 'runtime.log'), 'utf8'); assert.match(log, /WitchQoL 已载入/); assert.match(log, /已在原生保存后留下快照/); assert.match(log, /启动前已恢复快照/);
  second.dispose(); assert.equal(host.env.Date, originalDate); assert.equal(host.env.__WitchQoL, null); assert.equal(game.saveGame, originalSlot); assert.equal(game.saveGlobalData, originalGlobal); assert.equal(host.pending().length, 0); assert.equal(doc.byClass('wq-root').length, 0); assert.equal(fs.readFileSync(savePath, 'utf8'), 'BUNDLE-START');
});
