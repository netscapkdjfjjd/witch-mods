'use strict';
// v0.2.1 regressions: transactional thumbnails, independent retention buckets,
// draggable/persisted launcher, automatic reload guards and graceful UI fallback.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const crypto = require('node:crypto');
const { createFakeEnv } = require('./helpers.js'); const { FakeDocument } = require('./fakedom.js');
const Core = require('../src/core.js'); const rt = require('../src/runtime.js');
const PREVIEW = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
function tempRoot(t) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'witchqol-v021-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; }
function save(root, name, value) { fs.mkdirSync(path.join(root, 'savedata'), { recursive: true }); fs.writeFileSync(path.join(root, 'savedata', name), value); }
function makeRuntime(host, root, extra) { return rt.createRuntime(Object.assign({ root: host.env, gameRoot: root, realNow: () => host.now, tickIntervalMs: false }, extra || {})); }
function valid(r, kind) { return r.getState().backups.filter(b => b.valid && (kind ? b.manifest.kind === kind : true)); }
const sha = text => crypto.createHash('sha256').update(text, 'utf8').digest('hex');

test('v0.2.1 Core: thumbnail failure preserves a restorable snapshot without a preview claim; stored preview is digest-checked', t => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'opaque-life-A'); save(root, 'gamedata1.gcdata', 'opaque-slot-A');
  const opts = Core.options({ gameRoot: root, now: () => Date.now() });
  const originalWrite = fs.writeFileSync;
  fs.writeFileSync = function (file) { if (String(file).replace(/\\/g, '/').endsWith('/native-preview.txt')) { const e = new Error('simulated thumbnail disk failure'); e.code = 'EACCES'; throw e; } return originalWrite.apply(fs, arguments); };
  let failed; try { failed = Core.createSnapshot('auto', '原生槽位保存', opts, { autoKeep: 5, preview: PREVIEW, meta: { origin: 'native-slot', details: { api: 'saveGame', slot: '1' } } }); } finally { fs.writeFileSync = originalWrite; }
  assert.equal(failed.ok, true); assert.equal(failed.previewSaved, undefined); assert.match(failed.previewError, /simulated thumbnail disk failure/); assert.equal(failed.previewErrorCode, 'EACCES');
  const fm = failed.manifest; assert.deepEqual(fm.details, { api: 'saveGame', slot: '1' }); assert.equal(fm.details.preview, undefined); assert.equal(fm.details.previewSha256, undefined);
  const badSnap = Core.inspectSnapshot(failed.id, opts); assert.equal(badSnap.valid, true); assert.equal(fs.existsSync(path.join(badSnap.dir, 'native-preview.txt')), false); assert.equal(fs.readdirSync(path.join(root, 'witchqol', 'backups')).some(n => n.endsWith('.partial')), false);
  save(root, 'life.gcdata', 'opaque-life-B');
  const good = Core.createSnapshot('auto', '原生槽位保存', opts, { autoKeep: 5, preview: PREVIEW, meta: { origin: 'native-slot', details: { api: 'saveGame', slot: '2' } } });
  assert.equal(good.ok, true); assert.equal(good.previewSaved, true); assert.equal(good.manifest.details.preview, true); assert.equal(good.manifest.details.previewSha256, sha(PREVIEW));
  const previewFile = path.join(root, 'witchqol', 'backups', good.id, 'native-preview.txt'); assert.equal(fs.readFileSync(previewFile, 'utf8'), PREVIEW);
  const host = createFakeEnv(Date.now()); const r = makeRuntime(host, root); r.start();
  assert.equal(r.getSnapshotPreview(good.id), PREVIEW); assert.equal(r.getSnapshotPreview(failed.id), null);
  fs.writeFileSync(previewFile, 'tampered thumbnail bytes', 'utf8'); assert.equal(Core.inspectSnapshot(good.id, opts).valid, true); assert.equal(r.getSnapshotPreview(good.id), null);
  fs.writeFileSync(previewFile, PREVIEW, 'utf8'); assert.equal(r.getSnapshotPreview(good.id), PREVIEW);
  fs.appendFileSync(path.join(root, 'savedata', 'life.gcdata'), 'changed live save'); assert.equal(r.getSnapshotPreview(good.id), PREVIEW, 'the sealed page is independent of later live saves'); fs.appendFileSync(path.join(root, 'witchqol', 'backups', good.id, 'life.gcdata'), 'corrupted sealed copy'); assert.equal(r.getSnapshotPreview(good.id), null);
  r.dispose();
});

test('v0.2.1 runtime: frequent progress saves cannot evict screenshot-bearing slot pages', t => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'initial'); save(root, 'gamedata1.gcdata', 'G-FIXED');
  const host = createFakeEnv(Date.now()); const game = { slots: 0, progress: 0 };
  game.saveGame = function (index, onFin, info) { game.slots++; save(root, 'life.gcdata', 'slot-' + game.slots); onFin.runWith([true]); return 'slot-return'; };
  game.saveGlobalData = function (onFin) { game.progress++; save(root, 'life.gcdata', 'progress-' + game.progress); onFin.runWith([true]); return 'global-return'; };
  host.env.SinglePlayerGame = game; const r = makeRuntime(host, root); r.start(); r.tick(); r;
  assert.equal(r.setAutoKeep(5), true); const slotIds = [];
  for (let i = 0; i < 7; i++) { host.now += 1000; assert.equal(host.env.SinglePlayerGame.saveGame(1, { runWith: () => {} }, { screenshotImg: PREVIEW }), 'slot-return'); const ids = valid(r).filter(b => b.manifest.origin === 'native-slot').map(b => b.id); assert.ok(ids.length <= 5); slotIds.push(ids[0]); }
  assert.equal(new Set(slotIds).size, 7); let slots = valid(r).filter(b => b.manifest.origin === 'native-slot'); assert.equal(slots.length, 5); assert.deepEqual(slots.map(b => b.id), slotIds.slice(-5).reverse());
  assert.equal(slotIds.slice(0, 2).some(id => slots.some(b => b.id === id)), false); assert.ok(slots.every(b => b.manifest.details.preview === true && r.getSnapshotPreview(b.id) === PREVIEW));
  assert.equal(r.backupNow().manifest.kind, 'manual');
  for (let i = 0; i < 12; i++) { host.now += 1000; assert.equal(host.env.SinglePlayerGame.saveGlobalData({ runWith: () => {} }), 'global-return'); }
  slots = valid(r).filter(b => b.manifest.origin === 'native-slot'); const progress = valid(r).filter(b => b.manifest.origin === 'native-progress');
  assert.equal(slots.length, 5); assert.deepEqual(slots.map(b => b.id), slotIds.slice(-5).reverse()); assert.ok(slots.every(b => b.manifest.details.preview === true && r.getSnapshotPreview(b.id) === PREVIEW));
  assert.equal(progress.length, 5); assert.ok(progress.every(b => r.getSnapshotPreview(b.id) === null && !b.manifest.details.preview)); assert.equal(valid(r, 'auto').length, 10); assert.equal(valid(r, 'manual').length, 1);
  for (const b of slots) { const dir = path.join(root, 'witchqol', 'backups', b.id); assert.equal(fs.readFileSync(path.join(dir, 'native-preview.txt'), 'utf8'), PREVIEW); assert.equal(Core.inspectSnapshot(b.id, Core.options({ gameRoot: root })).valid, true); }
  r.dispose();
});

test('v0.2.1 runtime: same bytes from progress then slot keep the thumbnail; malformed native thumbnails warn but preserve saves', t => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'SAME-BYTES'); save(root, 'gamedata1.gcdata', 'FIXED-SLOT-DATA');
  const host = createFakeEnv(Date.now()); const game = { mode: 'same' };
  game.saveGlobalData = function (onFin) { onFin.runWith([true]); return 'global-return'; };
  game.saveGame = function (index, onFin, info) { if (game.mode === 'bad') save(root, 'life.gcdata', 'BAD-SLOT-BYTES'); if (game.mode === 'fresh') save(root, 'life.gcdata', 'FRESH-SLOT-BYTES'); onFin.runWith([true]); return 'slot-return'; };
  host.env.SinglePlayerGame = game; const r = makeRuntime(host, root); r.start(); r.tick(); r;
  host.env.SinglePlayerGame.saveGlobalData({ runWith: () => {} }); assert.equal(valid(r).length, 1); const first = valid(r)[0]; assert.equal(first.manifest.origin, 'native-progress'); assert.equal(r.getSnapshotPreview(first.id), null);
  host.now += 1000; host.env.SinglePlayerGame.saveGame(3, { runWith: () => {} }, { screenshotImg: PREVIEW }); assert.equal(valid(r).length, 2);
  const slot = valid(r).find(b => b.manifest.origin === 'native-slot'); assert.ok(slot); assert.notEqual(slot.id, first.id); assert.equal(slot.manifest.details.preview, true); assert.equal(r.getSnapshotPreview(slot.id), PREVIEW); assert.equal(r.getSnapshotPreview(first.id), null);
  host.env.SinglePlayerGame.saveGlobalData({ runWith: () => {} }); assert.equal(valid(r).length, 2); assert.equal(r.getState().monitorStatus.id, slot.id); assert.equal(r.getSnapshotPreview(slot.id), PREVIEW);
  game.mode = 'bad'; host.now += 1000; const malformed = 'data:image/png;base64,' + 'A'.repeat(160); host.env.SinglePlayerGame.saveGame(4, { runWith: () => {} }, { screenshotImg: malformed });
  assert.equal(valid(r).length, 3); const bad = valid(r).find(b => b.manifest.details && b.manifest.details.slot === '4'); assert.ok(bad); assert.equal(bad.manifest.details.preview, undefined); assert.equal(bad.manifest.details.previewSha256, undefined); assert.equal(fs.existsSync(path.join(root, 'witchqol', 'backups', bad.id, 'native-preview.txt')), false);
  assert.equal(r.getSnapshotPreview(bad.id), null); assert.equal(r.getState().message.type, 'warning'); assert.match(r.getState().message.text, /快照已留下，但缩略图封存失败/); assert.match(r.getState().message.text, /快照仍可正常恢复/);
  let log = fs.readFileSync(path.join(root, 'witchqol', 'runtime.log'), 'utf8'); assert.match(log, /原生存档卡缩略图保存失败，快照本体已保留/); assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'BAD-SLOT-BYTES');
  game.mode = 'fresh'; host.now += 1000; host.env.SinglePlayerGame.saveGame(5, { runWith: () => {} }, {}); assert.equal(valid(r).length, 4); const noShot = valid(r).find(b => b.manifest.details && b.manifest.details.slot === '5'); assert.ok(noShot); assert.equal(noShot.manifest.details.preview, undefined); assert.equal(r.getState().message.type, 'success'); assert.match(r.getState().message.text, /原生槽位保存成功.*已留下快照/); assert.equal(r.getSnapshotPreview(noShot.id), null); r.dispose();
});

test('v0.2.1 runtime: launcher position/mode persist; v0.2 settings migrate and retired speed presets fall back to native', t => {
  const root = tempRoot(t); fs.mkdirSync(path.join(root, 'witchqol'), { recursive: true }); const sf = path.join(root, 'witchqol', 'settings.json');
  fs.writeFileSync(sf, '{"version":2,"speed":1,"autoBackup":true,"autoKeep":5}');
  const host = createFakeEnv(Date.now()); const r = makeRuntime(host, root); r.start(); assert.equal(r.getState().settingsWarning, null); assert.equal(r.getState().settings.speed, 1); assert.equal(r.getState().settings.autoKeep, 5); assert.deepEqual(r.getState().settings.launcher, { x: null, y: null, mode: 'compact' });
  assert.match(fs.readFileSync(path.join(root, 'witchqol', 'runtime.log'), 'utf8'), /"launcher":"compact"/);
  for (const bad of [['12', 20], [NaN, 20], [Infinity, 20], [10, 100001], [null, 2]]) assert.equal(r.setLauncherPosition(bad[0], bad[1]), false); assert.equal(r.setLauncherMode('giant'), false);
  assert.equal(r.setLauncherPosition(123.4, 77.6), true); assert.deepEqual(JSON.parse(fs.readFileSync(sf, 'utf8')), { version: 3, speed: 1, autoBackup: true, autoKeep: 5, launcher: { x: 123, y: 78, mode: 'compact' } });
  assert.equal(r.setLauncherMode('full'), true); assert.match(r.getState().message.text, /已展开悬浮入口/); assert.equal(r.setLauncherMode('hidden'), true); assert.match(r.getState().message.text, /按 F8 仍可随时打开/);
  let log = fs.readFileSync(path.join(root, 'witchqol', 'runtime.log'), 'utf8'); assert.match(log, /调整悬浮入口位置/); assert.match(log, /调整悬浮入口/);
  r.dispose(); assert.equal(r.setLauncherPosition(1, 2), false); assert.equal(r.setLauncherMode('compact'), false);
  const host2 = createFakeEnv(Date.now() + 5000); const r2 = makeRuntime(host2, root); r2.start(); assert.deepEqual(r2.getState().settings.launcher, { x: 123, y: 78, mode: 'hidden' }); assert.equal(r2.getState().settingsWarning, null); assert.equal(r2.getState().settings.speed, 1); r2.dispose();
  const badRoot = tempRoot(t); fs.mkdirSync(path.join(badRoot, 'witchqol')); fs.writeFileSync(path.join(badRoot, 'witchqol', 'settings.json'), '{"speed":3,"autoBackup":true,"autoKeep":20,"launcher":{"x":"12","y":1e300,"mode":"giant"}}');
  const host3 = createFakeEnv(Date.now() + 6000); const r3 = makeRuntime(host3, badRoot); r3.start(); assert.equal(r3.getState().settings.speed, 1); assert.deepEqual(r3.getState().settings.launcher, { x: null, y: null, mode: 'compact' }); assert.match(r3.getState().settingsWarning, /无效选项/); r3.dispose();
});

test('v0.2.1 runtime: confirmed restore reloads exactly once after the grace delay; cancel/dispose/stale requests never reload', t => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'ORIGINAL-A'); const host = createFakeEnv(Date.now()); let reloads = 0; host.env.location = { reload: () => { reloads++; } };
  const r = makeRuntime(host, root); r.start(); const idA = r.backupNow().id; save(root, 'life.gcdata', 'CURRENT-B'); assert.equal(r.confirmRestore(idA), true);
  assert.equal(r.getState().message.type, 'success'); assert.match(r.getState().message.text, /马上自动重新载入/); assert.match(r.getState().message.text, /正常退出并重新启动游戏/); assert.equal(r.getState().pending.state, 'queued');
  host.advance(100); r.cancelRestore(); assert.equal(fs.existsSync(path.join(root, 'witchqol', 'pending-restore.json')), false); host.advance(500); assert.equal(reloads, 0); assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'CURRENT-B');
  r.requestRestore(idA); assert.equal(r.confirmRestore(idA), true); host.advance(100); r.dispose(); host.advance(1000); assert.equal(reloads, 0); assert.equal(fs.existsSync(path.join(root, 'witchqol', 'pending-restore.json')), true);
  let startupReloads = 0; const host2 = createFakeEnv(Date.now() + 10000); host2.env.location = { reload: () => { startupReloads++; } }; const r2 = makeRuntime(host2, root); r2.start(); assert.equal(r2.getBootInfo().status, 'restored'); assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'ORIGINAL-A'); assert.equal(r2.getState().pending, null); host2.advance(5000); assert.equal(startupReloads, 0); assert.equal(reloads, 0); r2.dispose();
  const staleRoot = tempRoot(t); save(staleRoot, 'life.gcdata', 'STALE-A'); const host3 = createFakeEnv(Date.now()); let staleReloads = 0; host3.env.location = { reload: () => { staleReloads++; } }; const r3 = makeRuntime(host3, staleRoot); r3.start(); const staleId = r3.backupNow().id; assert.equal(r3.confirmRestore(staleId), true); const pendingPath = path.join(staleRoot, 'witchqol', 'pending-restore.json'); const p = JSON.parse(fs.readFileSync(pendingPath, 'utf8')); p.state = 'applying'; fs.writeFileSync(pendingPath, JSON.stringify(p)); host3.advance(300); assert.equal(staleReloads, 0); assert.match(fs.readFileSync(path.join(staleRoot, 'witchqol', 'runtime.log'), 'utf8'), /恢复请求已变化，取消自动重新载入/); r3.dispose();
});

test('v0.2.1 runtime: a reload that throws reports a manual-restart fallback and keeps the queued restore intact', t => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'ORIGINAL-E'); const host = createFakeEnv(Date.now()); let calls = 0; host.env.location = { reload: () => { calls++; throw new Error('navigation blocked'); } };
  const r = makeRuntime(host, root); r.start(); const id = r.backupNow().id; save(root, 'life.gcdata', 'CURRENT-F'); assert.equal(r.confirmRestore(id), true);
  host.advance(179); assert.equal(calls, 0); host.advance(1); assert.equal(calls, 1); assert.equal(r.getState().message.type, 'error'); assert.match(r.getState().message.text, /自动重新载入失败.*navigation blocked/); assert.match(r.getState().message.text, /请正常退出并重新启动游戏/);
  assert.equal(r.getState().pending.state, 'queued'); assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'CURRENT-F'); const log = fs.readFileSync(path.join(root, 'witchqol', 'runtime.log'), 'utf8'); assert.match(log, /即将自动重新载入以应用排队恢复/); assert.match(log, /自动重新载入失败，请手动重启游戏/); host.advance(500); assert.equal(calls, 1); r.dispose();
  const host2 = createFakeEnv(Date.now() + 10000); const r2 = makeRuntime(host2, root); r2.start(); assert.equal(r2.getBootInfo().status, 'restored'); assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'ORIGINAL-E'); r2.dispose();
});

test('v0.2.1 runtime: mock reload succeeds once, then a real restart restores; no automatic reload loop', t => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'ORIGINAL-C'); const host = createFakeEnv(Date.now()); let calls = 0; host.env.location = { reload: () => { calls++; } };
  const r = makeRuntime(host, root); r.start(); const id = r.backupNow().id; save(root, 'life.gcdata', 'CURRENT-D'); assert.equal(r.confirmRestore(id), true); host.advance(179); assert.equal(calls, 0); host.advance(1); assert.equal(calls, 1); assert.equal(r.getState().pending.backupId, id); host.advance(500); assert.equal(calls, 1);
  const log = fs.readFileSync(path.join(root, 'witchqol', 'runtime.log'), 'utf8'); assert.match(log, /"autoReload":true/); assert.match(log, /即将自动重新载入以应用排队恢复/); r.dispose();
  let secondCalls = 0; const host2 = createFakeEnv(Date.now() + 10000); host2.env.location = { reload: () => { secondCalls++; } }; const r2 = makeRuntime(host2, root); r2.start(); assert.equal(r2.getBootInfo().status, 'restored'); assert.equal(r2.getBootInfo().backupId, id); assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'ORIGINAL-C'); assert.equal(r2.getState().pending, null); host2.advance(5000); assert.equal(secondCalls, 0); r2.dispose();
});

function bootUi(root, width, height) { const host = createFakeEnv(Date.now()); const doc = new FakeDocument(); host.env.document = doc; host.env.innerWidth = width || 1600; host.env.innerHeight = height || 900; const r = rt.createRuntime({ root: host.env, gameRoot: root, realNow: () => host.now }); r.start(); return { host, doc, r, state: r.getState(), launch: doc.byClass('wq-launch')[0] }; }
function dragEvent(el, type, x, y) { const ev = { type, button: 0, clientX: x, clientY: y }; el.dispatchEvent(ev); return ev; }

test('v0.2.1 UI: compact gear docks safely, drags and persists its position, ignores accidental click, and switches modes', t => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'UI-LAUNCHER'); const ui = bootUi(root); const { host, doc, r, state, launch } = ui; t.after(() => { try { r.dispose(); } catch (_) {} });
  assert.equal(r.version, '0.3.0'); assert.ok(launch.className.includes('wq-launch-compact')); assert.equal(launch.style.display, 'flex'); assert.equal(launch.style.left, '1530px'); assert.equal(launch.style.top, '422px'); assert.equal(launch.style.right, undefined); assert.equal(launch.style.bottom, undefined); assert.match(launch.title, /按住拖动/); assert.match(launch.getAttribute('aria-label'), /小齿轮/);
  const down = dragEvent(launch, 'mousedown', 1540, 450); assert.equal(down.defaultPrevented, true); const move = dragEvent(launch, 'mousemove', 1040, 250); assert.equal(move.defaultPrevented, true); assert.ok(launch.className.includes('wq-dragging')); assert.equal(launch.style.left, '1030px'); assert.equal(launch.style.top, '222px'); assert.equal(state.open, false);
  dragEvent(launch, 'mouseup', 1040, 250); assert.equal(launch.className.includes('wq-dragging'), false); assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'witchqol', 'settings.json'), 'utf8')).launcher, { x: 1030, y: 222, mode: 'compact' });
  launch.click(); assert.equal(state.open, false, 'the click trailing a drag must not open the journal'); launch.click(); assert.equal(state.open, true); assert.equal(doc.byClass('wq-book')[0].style.display, 'flex');
  let modes = doc.byClass('wq-launch-mode'); assert.deepEqual(modes.map(n => n.textContent), ['完整', '小图标', '隐藏']); assert.equal(modes[1].getAttribute('aria-pressed'), 'true'); assert.ok(modes[1].className.includes('wq-on')); assert.equal(r.setSpeed(2), false); assert.equal(doc.byClass('wq-tempo').length, 0); assert.equal(doc.byClass('wq-launch-speed').length, 0);
  modes = doc.byClass('wq-launch-mode'); modes[0].click(); assert.equal(state.settings.launcher.mode, 'full'); assert.match(state.message.text, /已展开悬浮入口/); assert.ok(launch.className.includes('wq-launch-full')); assert.equal(doc.byClass('wq-launch-mode')[0].getAttribute('aria-pressed'), 'true'); doc.key('Escape', 27); assert.equal(state.open, false); assert.equal(launch.style.display, 'flex'); assert.equal(launch.children.length, 2); assert.equal(launch.style.left, '1030px');
  launch.click(); doc.byClass('wq-launch-mode')[2].click(); assert.equal(state.settings.launcher.mode, 'hidden'); assert.match(state.message.text, /按 F8 仍可随时打开/); assert.equal(launch.style.display, 'none'); doc.key('Escape', 27); assert.equal(state.open, false); assert.equal(launch.style.display, 'none'); doc.key('F8', 119); assert.equal(state.open, true); doc.key('F8', 119); assert.equal(state.open, false); assert.equal(launch.style.display, 'none');
  doc.key('F8', 119); doc.byClass('wq-launch-mode')[1].click(); assert.equal(state.settings.launcher.mode, 'compact'); doc.key('Escape', 27); assert.equal(launch.style.display, 'flex'); assert.equal(doc.byClass('wq-tempo').length, 0);
  const beforeShuffle = fs.readFileSync(path.join(root, 'witchqol', 'settings.json'), 'utf8'); dragEvent(launch, 'mousedown', 1040, 240); dragEvent(launch, 'mousemove', 1042, 241); dragEvent(launch, 'mouseup', 1042, 241); assert.equal(fs.readFileSync(path.join(root, 'witchqol', 'settings.json'), 'utf8'), beforeShuffle); launch.click(); assert.equal(state.open, true, 'a tiny wobble is still a click'); doc.key('Escape', 27); assert.deepEqual(state.settings.launcher, { x: 1030, y: 222, mode: 'compact' });
  const log = fs.readFileSync(path.join(root, 'witchqol', 'runtime.log'), 'utf8'); assert.match(log, /调整悬浮入口位置/); assert.match(log, /调整悬浮入口/);
  r.dispose(); assert.equal((doc.listeners.mousemove || []).length, 0); assert.equal((doc.listeners.mouseup || []).length, 0); assert.equal((doc.listeners.keydown || []).length, 0);
  // A narrow viewport clamps the rendered position on screen without overwriting the stored coordinate; relaunching wide restores it.
  const savedBefore = fs.readFileSync(path.join(root, 'witchqol', 'settings.json'), 'utf8'); const narrow = bootUi(root, 800, 600); assert.equal(narrow.launch.className.includes('wq-launch-compact'), true); assert.equal(narrow.launch.style.left, '740px'); assert.equal(narrow.launch.style.top, '222px'); assert.match(narrow.launch.title, /按住拖动/); assert.equal(fs.readFileSync(path.join(root, 'witchqol', 'settings.json'), 'utf8'), savedBefore); narrow.r.dispose(); const uiWide = bootUi(root); assert.equal(uiWide.launch.style.left, '1030px'); assert.equal(uiWide.launch.style.top, '222px'); assert.ok(uiWide.launch.className.includes('wq-launch-compact')); uiWide.r.dispose();
});

test('v0.2.1 UI: broken thumbnail decoding falls back in place without affecting the snapshot or its restore action', t => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'THUMB-LIFE'); save(root, 'gamedata1.gcdata', 'THUMB-SLOT'); const ui = bootUi(root); const { host, doc, r, state } = ui; t.after(() => { try { r.dispose(); } catch (_) {} });
  const game = { saveGame: function (index, onFin, info) { save(root, 'life.gcdata', 'THUMB-SLOT-NEW-' + index); onFin.runWith([true]); return 'slot-native-return'; }, saveGlobalData: function (onFin) { onFin.runWith([true]); } }; host.env.SinglePlayerGame = game; r.tick();
  host.env.SinglePlayerGame.saveGame(1, { runWith: () => {} }, { screenshotImg: PREVIEW }); const slot = valid(r).find(b => b.manifest.origin === 'native-slot'); assert.ok(slot); assert.equal(state.backups.filter(b => b.manifest.origin === 'native-slot').length, 1); r._open(); const card = doc.byClass('wq-slip').find(n => n.getAttribute('data-id') === slot.id); assert.ok(card); assert.equal(doc.byClass('wq-selected').length, 1);
  let imgs = doc.byTag('img'); assert.equal(imgs.length, 2); const thumb = doc.byClass('wq-slip-thumb')[0]; const listImg = imgs.find(n => n.parentNode === thumb); let hero = doc.byClass('wq-portrait')[0]; const heroImg = imgs.find(n => n.parentNode === hero); assert.ok(listImg && heroImg); assert.match(doc.byClass('wq-source-note')[0].textContent, /游戏原生卡片画面/);
  listImg.dispatchEvent({ type: 'error' }); listImg.dispatchEvent({ type: 'error' }); assert.equal(listImg.style.display, 'none'); const glyphs = doc.byClass('wq-thumb-glyph'); assert.equal(glyphs.length, 1); assert.match(glyphs[0].textContent, /存/); assert.match(card.textContent, /原生槽位/);
  heroImg.dispatchEvent({ type: 'error' }); heroImg.dispatchEvent({ type: 'error' }); assert.equal(heroImg.style.display, 'none'); assert.equal(hero.getAttribute('data-preview-fallback'), 'true'); assert.equal(hero.className.includes('wq-has-pic'), false); assert.ok(hero.className.includes('wq-k-crimson')); const fallbacks = doc.byClass('wq-fallback'); assert.equal(fallbacks.length, 1); assert.match(fallbacks[0].textContent, /你亲手写下的这一页/); assert.match(fallbacks[0].textContent, /存/); assert.match(doc.byClass('wq-source-note')[0].textContent, /缩略图无法显示.*原始文件副本仍完好/);
  const detail = doc.byClass('wq-detail')[0]; assert.match(detail.textContent, /SHA-256 校验通过/); assert.ok(detail.textContent.includes('gamedata1.gcdata')); assert.equal(doc.byClass('wq-restore').length, 1); assert.equal(r.getSnapshotPreview(slot.id), PREVIEW); assert.equal(Core.inspectSnapshot(slot.id, Core.options({ gameRoot: root })).valid, true); assert.equal(state.backups.length, 1);
  r.dispose();
});
