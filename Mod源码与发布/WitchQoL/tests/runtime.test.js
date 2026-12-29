'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const crypto = require('node:crypto');
const { createFakeEnv } = require('./helpers.js');
const Core = require('../src/core.js'); const rt = require('../src/runtime.js');

function tempRoot(t) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'witchqol-rt-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; }
function save(root, name, value) { fs.mkdirSync(path.join(root, 'savedata'), { recursive: true }); fs.writeFileSync(path.join(root, 'savedata', name), value); }
function make(host, root, extra) { return rt.createRuntime(Object.assign({ root: host.env, gameRoot: root, realNow: () => host.now, tickIntervalMs: false }, extra || {})); }
function settings(root) { return JSON.parse(fs.readFileSync(path.join(root, 'witchqol', 'settings.json'), 'utf8')); }
function valid(r, kind) { return r.getState().backups.filter(b => b.valid && (kind ? b.manifest.kind === kind : true)); }
// A real 1x1 PNG: the runtime now rejects placeholders that only look like data URLs.
const PREVIEW = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const DEFAULT_LAUNCHER = { x: null, y: null, mode: 'compact' };
// A stand-in for the game's own methods: it writes real bytes, then reports success via its Callback.
function installGame(host, root) {
  const game = { calls: [], originalCallbackSeen: [] };
  game.saveGame = function (index, onFin, indexInfo, customData, globalData) { game.calls.push(['saveGame', index, customData, globalData]); return 'slot-return'; };
  game.saveGlobalData = function (onFin, globalData) { game.calls.push(['saveGlobalData', globalData]); return 'global-return'; };
  host.env.SinglePlayerGame = game; return game;
}
function nativeSlot(r, game, host, root, { index = 1, bytes = null, preview = PREVIEW, success = true, write = true } = {}) {
  game.saveGame = function (index, onFin, indexInfo, customData, globalData) {
    game.calls.push(['saveGame', index, customData, globalData]);
    if (write) { save(root, 'life.gcdata', bytes == null ? 'life-slot-' + index : bytes); save(root, 'gamedata1.gcdata', 'slot-data-' + index); }
    host.seen = []; onFin.runWith([success]); game.originalCallbackSeen.push(host.seen.length); return 'slot-return';
  };
  return r.tick();
}
function nativeGlobal(r, game, host, root, { bytes = null, success = true, write = true, preview = null } = {}) {
  // The real wrapper captured the original method at install time; swap its inner target only by using a fresh runtime would be wrong.
  // Instead, game.saveGlobalData below is replaced BEFORE r.tick() installs hooks (see bridge()).
  throw new Error('use bridge()');
}
function bridge(host) {
  const game = { calls: [], seen: [] };
  game.saveGame = function (index, onFin, indexInfo, customData, globalData) { game.calls.push(['saveGame', index, customData, globalData]); game.seen.push('native-slot'); onFin.runWith([true]); return 'slot-return'; };
  game.saveGlobalData = function (onFin, globalData) { game.calls.push(['saveGlobalData', globalData]); game.seen.push('native-global'); if (game.onGlobal) game.onGlobal(globalData); onFin.runWith([true]); return 'global-return'; };
  host.env.SinglePlayerGame = game; return game;
}

test('settings: sanitizer is strict about persisted option types and values', () => {
  const defaults = { version: 3, speed: 1, autoBackup: true, autoKeep: 10, launcher: DEFAULT_LAUNCHER };
  for (const raw of [null, undefined, 42, 'x', [], true, {}, { speed: '2', autoBackup: 'false', autoKeep: '20' }, { speed: 2.5, autoBackup: 0, autoKeep: 999 }, { speed: null, autoBackup: null, autoKeep: null }]) assert.deepEqual(rt.sanitizeSettings(raw), defaults);
  // v0.2.2: former accelerated presets are not valid settings any more.
  assert.deepEqual(rt.SPEEDS, [1]);
  for (const oldSpeed of [1.5, 2, 3]) assert.deepEqual(rt.sanitizeSettings({ speed: oldSpeed, autoBackup: false, autoKeep: 5 }), { version: 3, speed: 1, autoBackup: false, autoKeep: 5, launcher: DEFAULT_LAUNCHER });
  assert.deepEqual(rt.sanitizeSettings({ speed: 1, autoBackup: false, autoKeep: 5, extra: 'ignored' }), { version: 3, speed: 1, autoBackup: false, autoKeep: 5, launcher: DEFAULT_LAUNCHER });
  for (let i = 0; i < rt.SPEEDS.length; i++) assert.equal(rt.sanitizeSettings({ speed: rt.SPEEDS[i] }).speed, rt.SPEEDS[i]);
  for (const keep of rt.KEEPS) assert.equal(rt.sanitizeSettings({ autoKeep: keep }).autoKeep, keep);
  assert.equal(rt.formatBytes(0), '0 B'); assert.equal(rt.formatBytes(1024), '1.0 KB'); assert.equal(rt.formatBytes(10240), '10 KB'); assert.equal(rt.formatBytes(1024 * 1024), '1.00 MB');
});

test('runtime: invalid/corrupt settings stay untouched; old acceleration preferences migrate to native speed without patching time', (t) => {
  const root = tempRoot(t); fs.mkdirSync(path.join(root, 'witchqol'), { recursive: true }); const sf = path.join(root, 'witchqol', 'settings.json');
  const invalid = '{"version":1,"speed":"3","autoBackup":"false","autoKeep":0}'; fs.writeFileSync(sf, invalid);
  const host = createFakeEnv(Date.now()); const originalDate = host.env.Date; const originalSetTimeout = host.env.setTimeout; const start = host.now; const r = make(host, root); r.start();
  assert.equal(r.getState().settings.speed, 1); assert.equal(r.getState().settings.autoBackup, true); assert.equal(r.getState().settings.autoKeep, 10);
  assert.match(r.getState().settingsWarning, /无效选项/); assert.equal(fs.readFileSync(sf, 'utf8'), invalid); assert.equal(r.getClock(), null);
  assert.strictEqual(host.env.Date, originalDate); assert.strictEqual(host.env.setTimeout, originalSetTimeout);
  for (const oldSpeed of [1.5, 2, 3, 0, 2.5]) assert.equal(r.setSpeed(oldSpeed), false);
  assert.equal(r.setSpeed(1), true); assert.equal(host.env.Date.now(), start); host.advance(100); assert.equal(host.env.Date.now(), start + 100); assert.equal(r.getState().settingsWarning, null);
  assert.deepEqual(settings(root), { version: 3, speed: 1, autoBackup: true, autoKeep: 10, launcher: DEFAULT_LAUNCHER }); assert.match(r.getState().message.text, /原生节奏/);
  r.setAutoBackup(false); assert.equal(settings(root).autoBackup, false); assert.match(r.getState().message.text, /已关闭/); r.setAutoBackup(false); assert.match(r.getState().message.text, /已关闭/);
  r.setAutoKeep(20); assert.equal(settings(root).autoKeep, 20); assert.equal(r.setAutoKeep(7), true); assert.equal(settings(root).autoKeep, 7);
  assert.equal(r.setAutoKeep(0), false); assert.equal(r.setAutoKeep(101), false); assert.equal(r.setAutoKeep(7.9), true); assert.equal(settings(root).autoKeep, 7);
  const log = fs.readFileSync(path.join(root, 'witchqol', 'runtime.log'), 'utf8'); assert.match(log, /已载入/); assert.match(log, /确认原生节奏/); assert.doesNotMatch(log, /调整节奏/);
  r.dispose(); assert.strictEqual(host.env.Date, originalDate); assert.strictEqual(host.env.setTimeout, originalSetTimeout); assert.equal(r.tick(), undefined); assert.equal(r.setSpeed(1), false);
  assert.equal(r.setAutoKeep(5), false); assert.equal(r.backupNow(), null); assert.equal(r.confirmRestore('anything'), false); r.requestRestore('anything'); r.cancelRestore(); r.setAutoBackup(true); assert.equal(r.getState().settings.autoKeep, 7); assert.equal(r.getState().settings.autoBackup, false);
  assert.equal(host.env.Date.now(), start + 100);
  const r2 = make(host, root); r2.start(); assert.equal(r2.getState().settings.speed, 1); assert.equal(r2.getState().settings.autoBackup, false); assert.equal(r2.getState().settings.autoKeep, 7); assert.equal(r2.getState().settingsWarning, null); assert.strictEqual(host.env.Date, originalDate); r2.dispose();
  // A real v0.2.1 file with speed 3 is sanitized to native pace with a warning; no clock is installed.
  fs.writeFileSync(sf, '{"version":3,"speed":3,"autoBackup":true,"autoKeep":10,"launcher":{"x":null,"y":null,"mode":"compact"}}');
  const rMig = make(host, root); rMig.start(); assert.equal(rMig.getState().settings.speed, 1); assert.match(rMig.getState().settingsWarning, /无效选项/); assert.strictEqual(host.env.Date, originalDate); rMig.dispose();
  const badRoot = tempRoot(t); fs.mkdirSync(path.join(badRoot, 'witchqol')); fs.writeFileSync(path.join(badRoot, 'witchqol', 'settings.json'), '{not json');
  const r3 = make(host, badRoot); r3.start(); assert.equal(r3.getState().settings.speed, 1); assert.match(r3.getState().settingsWarning, /读取失败/); assert.equal(fs.readFileSync(path.join(badRoot, 'witchqol', 'settings.json'), 'utf8'), '{not json'); r3.dispose();
  const r4 = make(host, tempRoot(t)); r4.start(); assert.equal(r4.getState().settingsWarning, null); assert.equal(r4.getState().settings.speed, 1); r4.dispose();
});

test('runtime: manual snapshots, explicit restore confirmation and native-reader handoff still work with real files', (t) => {
  const root = tempRoot(t); const host = createFakeEnv(Date.now()); const r0 = make(host, root); r0.start();
  assert.equal(r0.backupNow(), null); assert.match(r0.getState().message.text, /备份失败/); assert.equal(r0.getState().busy, false); assert.equal(r0.getState().backups.length, 0);
  save(root, 'life.gcdata', 'LIFE-A'); host.now += 1000; const made = r0.backupNow(); assert.ok(made && made.manifest.kind === 'manual'); assert.equal(made.manifest.files.length, 1); assert.strictEqual(r0.getState().backups[0].manifest.kind, 'manual'); assert.match(r0.getState().message.text, /已留存当前原生文件/); assert.equal(r0.getState().busy, false);
  const idA = made.id; r0.dispose();
  save(root, 'life.gcdata', 'LIFE-B-current'); save(root, 'gamedata1.gcdata', 'SLOT2-B'); host.now += 1000;
  const r1 = make(host, root); r1.start(); assert.equal(r1.getState().bootInfo.status, 'none'); assert.equal(valid(r1, 'manual').length, 1);
  r1.requestRestore('no-such-id'); assert.equal(r1.getState().confirmId, null); assert.match(r1.getState().message.text, /不可用/);
  r1.requestRestore(idA); assert.equal(r1.getState().confirmId, idA); r1.dismissConfirm(); assert.equal(r1.getState().confirmId, null);
  const pendingFile = path.join(root, 'witchqol', 'pending-restore.json'); assert.equal(fs.existsSync(pendingFile), false); assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'LIFE-B-current');
  r1.requestRestore(idA); assert.equal(r1.confirmRestore(idA), true); assert.equal(r1.getState().pending.backupId, idA); assert.equal(r1.getState().pending.state, 'queued'); assert.equal(r1.getState().pending.version, 2); assert.equal(r1.getState().confirmId, null); assert.match(r1.getState().message.text, /重新启动游戏/); assert.match(r1.getState().message.text, /原生读取存档/);
  assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'LIFE-B-current'); assert.equal(fs.readFileSync(path.join(root, 'savedata', 'gamedata1.gcdata'), 'utf8'), 'SLOT2-B');
  r1.confirmRestore(idA); assert.equal(r1.getState().pending.backupId, idA); assert.match(r1.getState().message.text, /已有排队/); r1.requestRestore(idA); assert.equal(r1.getState().confirmId, null);
  r1.cancelRestore(); assert.equal(r1.getState().pending, null); assert.equal(fs.existsSync(pendingFile), false); assert.match(r1.getState().message.text, /已取消/);
  assert.equal(r1.backupNow().manifest.kind, 'manual'); r1.requestRestore(idA); assert.equal(r1.confirmRestore(idA), true); r1.dispose(); assert.equal(fs.existsSync(pendingFile), true);
  const r2 = make(host, root); r2.start(); const boot = r2.getBootInfo(); assert.strictEqual(boot, r2.getState().bootInfo); assert.equal(boot.status, 'restored'); assert.equal(boot.backupId, idA); assert.deepEqual(boot.restoredFiles, ['life.gcdata']); assert.deepEqual(boot.superseded, ['gamedata1.gcdata']); assert.deepEqual(boot.quarantined, []);
  assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'LIFE-A'); assert.equal(fs.existsSync(path.join(root, 'savedata', 'gamedata1.gcdata')), false); assert.equal(r2.getState().pending, null); assert.equal(fs.existsSync(pendingFile), false);
  assert.ok(boot.preRestoreId); const pre = Core.inspectSnapshot(boot.preRestoreId, { gameRoot: root }); assert.equal(pre.valid, true); assert.equal(pre.manifest.kind, 'pre-restore'); assert.deepEqual(pre.manifest.files.map(f => f.name).sort(), ['gamedata1.gcdata', 'life.gcdata']);
  assert.equal(fs.readFileSync(path.join(pre.dir, 'life.gcdata'), 'utf8'), 'LIFE-B-current'); assert.equal(fs.readFileSync(path.join(pre.dir, 'superseded', 'gamedata1.gcdata'), 'utf8'), 'SLOT2-B');
  const log = fs.readFileSync(path.join(root, 'witchqol', 'runtime.log'), 'utf8'); assert.match(log, /启动前已恢复快照/); assert.match(log, /已排队恢复快照/); r2.dispose();
  const r3 = make(host, root); r3.start(); assert.equal(r3.getState().bootInfo.status, 'none'); assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'LIFE-A'); r3.dispose();
});

test('runtime v0.2: passive ticks and direct file edits never create snapshots; only native success callbacks do', (t) => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'user-save-v1'); const host = createFakeEnv(Date.now()); const r = make(host, root);
  r.start(); for (let i = 0; i < 20; i++) { host.now += 5000; r.tick(); } assert.equal(valid(r).length, 0); assert.equal(r.getState().monitorStatus.status, 'waiting-native');
  // Real game globals are defined later than the mod eval. Installing on a later tick must work.
  const game = bridge(host); r.tick(); assert.equal(r.getState().monitorStatus.status, 'ready'); assert.notEqual(game.saveGame, installGame.prototype);
  save(root, 'life.gcdata', 'edited-outside-native-api'); host.now += 5000; r.tick(); r.tick(); assert.equal(valid(r).length, 0);
  // Native progress save: its original method performs the write and calls back true.
  game.onGlobal = () => { save(root, 'life.gcdata', 'native-progress-v2'); };
  r; // avoid virtual timers in this native-bridge test; only real fs is needed
  const ret = host.env.SinglePlayerGame.saveGlobalData({ runWith: () => game.seen.push('user-callback') }, { some: 'native payload' });
  assert.equal(ret, 'global-return'); assert.deepEqual(game.seen, ['native-global', 'user-callback']); assert.equal(game.calls[0][1].some, 'native payload');
  const autos = valid(r, 'auto'); assert.equal(autos.length, 1); const m = autos[0].manifest; assert.equal(m.origin, 'native-progress'); assert.equal(m.reason, '原生进度保存'); assert.deepEqual(m.details, { api: 'saveGlobalData' }); assert.match(r.getState().message.text, /原生进度保存成功/); assert.equal(r.getState().monitorStatus.status, 'created');
  assert.equal(r.getSnapshotPreview(m.id), null); for (let i = 0; i < 30; i++) { host.now += 5000; r.tick(); } assert.equal(valid(r, 'auto').length, 1);
  // Same bytes again: deduplicated, still only one snapshot.
  host.env.SinglePlayerGame.saveGlobalData({ runWith: () => {} }, null); assert.equal(valid(r, 'auto').length, 1); assert.equal(r.getState().monitorStatus.status, 'unchanged');
  // A genuinely new byte version makes exactly one additional snapshot.
  game.onGlobal = () => { save(root, 'life.gcdata', 'native-progress-v3'); }; host.env.SinglePlayerGame.saveGlobalData({ runWith: () => {} }, null); assert.equal(valid(r, 'auto').length, 2);
  r.dispose();
});

test('runtime v0.2: native slot success keeps an opaque snapshot and valid original thumbnail; failed callbacks write nothing', (t) => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'first-life'); save(root, 'gamedata1.gcdata', 'first-slot'); const host = createFakeEnv(Date.now()); const game = bridge(host); const r = make(host, root); r.start(); r.tick(); r;
  let userFinArgs = null; const info = { screenshotImg: PREVIEW, otherNativeIndexFields: 'not copied into manifest' };
  game.onSlot = null;
  // Replace native method body behind the wrapper by using game.calls + host.env's installed wrapper.
  const installedSave = host.env.SinglePlayerGame.saveGame;
  // bridge's saveGame does not write; have NativeGame.prototype-like original target write using a fresh hook installed around a real writer.
  r.dispose();
  const game2 = { calls: [] }; game2.saveGame = function (index, onFin, indexInfo, customData, globalData) { game2.calls.push({ index, indexInfo, customData, globalData }); save(root, 'gamedata1.gcdata', 'native-slot-' + index + '-new'); onFin.runWith([true]); return 'slot-return'; }; game2.saveGlobalData = function () { throw new Error('unused'); };
  host.env.SinglePlayerGame = game2; const r2 = make(host, root); r2.start(); r2.tick(); r2;
  const originalWrapped = host.env.SinglePlayerGame.saveGame; const out = host.env.SinglePlayerGame.saveGame.call(game2, 2, { runWith: (a) => { userFinArgs = a; } }, info, { custom: 7 }, { g: 8 });
  assert.equal(out, 'slot-return'); assert.deepEqual(userFinArgs, [true]); assert.equal(game2.calls[0].index, 2); assert.equal(game2.calls[0].indexInfo, info); assert.deepEqual(game2.calls[0].customData, { custom: 7 });
  assert.equal(valid(r2).length, 1); const m = valid(r2)[0].manifest; assert.equal(m.origin, 'native-slot'); assert.equal(m.reason, '原生槽位保存'); assert.deepEqual(m.details, { api: 'saveGame', slot: '2', preview: true, previewSha256: crypto.createHash('sha256').update(PREVIEW, 'utf8').digest('hex') }); assert.equal(m.details.otherNativeIndexFields, undefined);
  const preview = r2.getSnapshotPreview(m.id); assert.equal(preview, PREVIEW); assert.equal(fs.readFileSync(path.join(root, 'witchqol', 'backups', m.id, 'native-preview.txt'), 'utf8'), PREVIEW);
  // No invented slots: files alone do not change snapshot count.
  save(root, 'gamedata1.gcdata', 'edited-directly'); r2.tick(); assert.equal(valid(r2).length, 1);
  // Native reports false -> original callback still runs, no snapshot.
  game2.saveGame = function (index, onFin) { onFin.runWith([false]); }; // behind installed wrapper? Current installed wrapper calls closure originalSaveGame (old game2 method), so dispose and reinstall proper false reporter.
  r2.dispose(); assert.equal(host.env.SinglePlayerGame.saveGame, game2.saveGame);
  let failureFin = null; const game3 = { saveGame: function (index, onFin) { onFin.runWith([false]); return 'native-false'; }, saveGlobalData: function (onFin) { onFin.runWith([false]); } }; host.env.SinglePlayerGame = game3; const r3 = make(host, root); r3.start(); r3.tick(); r3;
  assert.equal(host.env.SinglePlayerGame.saveGame(9, { runWith: a => { failureFin = a; } }, { screenshotImg: PREVIEW }), 'native-false'); assert.deepEqual(failureFin, [false]); assert.equal(valid(r3).length, 1);
  assert.equal(host.env.SinglePlayerGame.saveGlobalData({ runWith: () => {} }), undefined); assert.equal(valid(r3).length, 1); const log = fs.readFileSync(path.join(root, 'witchqol', 'runtime.log'), 'utf8'); assert.match(log, /未成功，不留档/); r3.dispose();
});

test('runtime v0.2: disabling auto snapshots still allows manual; busy and missing-save errors never alter native saves', (t) => {
  const root = tempRoot(t); const host = createFakeEnv(Date.now()); const game = { current: 'v1', preview: null };
  game.saveGlobalData = function (onFin) { if (game.current !== null) save(root, 'life.gcdata', game.current); onFin.runWith([true]); };
  game.saveGame = function (index, onFin) { save(root, 'life.gcdata', 'slot-life'); save(root, 'gamedata1.gcdata', 'slot-g'); onFin.runWith([true]); };
  host.env.SinglePlayerGame = game; const r = make(host, root); r.start(); r.tick(); r;
  host.env.SinglePlayerGame.saveGlobalData({ runWith: () => {} }); assert.equal(valid(r, 'auto').length, 1);
  r.setAutoBackup(false); assert.match(r.getState().message.text, /自动快照已关闭/); game.current = 'v2-off'; host.env.SinglePlayerGame.saveGlobalData({ runWith: () => {} }); assert.equal(valid(r, 'auto').length, 1);
  assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'v2-off'); assert.equal(r.backupNow().manifest.kind, 'manual');
  r.setAutoBackup(true); assert.match(r.getState().message.text, /游戏完成原生保存后才会另存一份/); game.current = 'v3-busy'; const transient = path.join(root, 'savedata', 'life.gcdata.gcdatabak'); fs.writeFileSync(transient, 'in-flight'); host.env.SinglePlayerGame.saveGlobalData({ runWith: () => {} }); assert.equal(valid(r, 'auto').length, 1); assert.equal(r.getState().monitorStatus.status, 'busy'); assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'v3-busy');
  assert.equal(r.backupNow(), null); assert.match(r.getState().message.text, /备份失败/); assert.equal(r.getState().busy, false); assert.equal(valid(r, 'manual').length, 1);
  fs.unlinkSync(transient); host.now += 10000; r.tick(); assert.equal(valid(r, 'auto').length, 1); assert.equal(r.getState().monitorStatus.status, 'busy'); assert.equal(r.backupNow().manifest.kind, 'manual'); assert.equal(valid(r, 'manual').length, 2); assert.equal(valid(r, 'auto').length, 1);
  // Empty snapshot: no save files, game callback still succeeds; capture reports error and callback continues.
  const emptyRoot = tempRoot(t); let emptyFin = null; const host2 = createFakeEnv(Date.now()); const game2 = { saveGlobalData: (onFin) => onFin.runWith([true]), saveGame: (index, onFin) => onFin.runWith([true]) }; host2.env.SinglePlayerGame = game2; const r2 = make(host2, emptyRoot); r2.start(); r2.tick(); r2; host2.env.SinglePlayerGame.saveGlobalData({ runWith: a => { emptyFin = a; } }); assert.deepEqual(emptyFin, [true]); assert.equal(valid(r2).length, 0); assert.equal(r2.getState().monitorStatus.status, 'error'); assert.match(r2.getState().message.text, /游戏存档不受影响/); r2.dispose(); r.dispose();
});

test('runtime v0.2: retention applies to native snapshots only; manual and pre-restore stay untouched', (t) => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'initial'); const host = createFakeEnv(Date.now()); const game = { n: 0 }; game.saveGlobalData = function (onFin) { game.n++; save(root, 'life.gcdata', 'native-version-' + game.n); onFin.runWith([true]); }; game.saveGame = game.saveGlobalData; host.env.SinglePlayerGame = game; const r = make(host, root); r.start(); r.tick(); r;
  for (let i = 0; i < 2; i++) host.env.SinglePlayerGame.saveGlobalData({ runWith: () => {} }); assert.equal(valid(r, 'auto').length, 2); host.now += 1000; assert.equal(r.backupNow().manifest.kind, 'manual'); const pre = Core.createSnapshot('pre-restore', 'test safety', { gameRoot: root, now: () => host.now }); assert.equal(pre.ok, true);
  const before = valid(r, 'auto').map(b => b.id); assert.equal(r.setAutoKeep(5), true); assert.equal(valid(r, 'auto').length, 2); assert.equal(settings(root).autoKeep, 5);
  for (let i = 0; i < 6; i++) { host.now += 1000; host.env.SinglePlayerGame.saveGlobalData({ runWith: () => {} }); } const after = valid(r, 'auto').map(b => b.id); assert.equal(after.length, 5); assert.deepEqual(after, before.concat(after).slice(-5)); assert.equal(valid(r, 'manual').length, 1); assert.equal(valid(r, 'pre-restore').length, 1); assert.equal(after.includes(before[0]), false); r.dispose();
});

test('runtime v0.2: v0.1 pending is preserved as an inert legacy record; invalid v2 requests are still quarantined', (t) => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'untouched'); const host = createFakeEnv(Date.now()); fs.mkdirSync(path.join(root, 'witchqol'), { recursive: true }); const pending = path.join(root, 'witchqol', 'pending-restore.json');
  const oldText = '{"version":1,"backupId":"20261227-150921-359-auto-f21c","requestedAt":"2026-12-27T07:09:21.000Z","state":"queued"}'; fs.writeFileSync(pending, oldText);
  const r = make(host, root); r.start(); const boot = r.getBootInfo(); assert.equal(boot.status, 'legacy-deferred'); assert.equal(boot.file, 'legacy-v0.1-pending.json'); assert.equal(r.getState().pending, null); assert.equal(fs.existsSync(pending), false); assert.equal(fs.readFileSync(path.join(root, 'witchqol', boot.file), 'utf8'), oldText); assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'untouched'); assert.equal(fs.readdirSync(path.join(root, 'witchqol')).some(n => n.startsWith('pre-restore-') || n.startsWith('backups')), false); assert.match(fs.readFileSync(path.join(root, 'witchqol', 'runtime.log'), 'utf8'), /不会自动回档/); r.dispose();
  fs.writeFileSync(pending, '{"version":2,"backupId":"not-a-snapshot","state":"queued"}'); const r2 = make(host, root); r2.start(); const bad = r2.getBootInfo(); assert.equal(bad.status, 'error'); assert.equal(bad.code, 'E_PENDING'); assert.equal(bad.needsRetry, undefined); assert.equal(r2.getState().pending, null); assert.equal(fs.existsSync(pending), false); assert.equal(fs.readdirSync(path.join(root, 'witchqol')).some(n => n.startsWith('failed-restore-')), true); assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'untouched'); r2.dispose();
});

test('runtime v0.2: missing native methods are reported, late methods attach once, disposal restores originals', (t) => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'x'); const host = createFakeEnv(Date.now()); const r = make(host, root); r.start(); r.tick(); assert.equal(r.getState().monitorStatus.status, 'waiting-native'); assert.equal(r.getMonitor(), null);
  const game = bridge(host); const originalSlot = game.saveGame, originalGlobal = game.saveGlobalData; r.tick(); assert.equal(r.getState().monitorStatus.status, 'ready'); assert.notEqual(game.saveGame, originalSlot); assert.notEqual(game.saveGlobalData, originalGlobal); r.tick(); assert.equal(r.getState().monitorStatus.status, 'ready'); r.dispose(); assert.equal(game.saveGame, originalSlot); assert.equal(game.saveGlobalData, originalGlobal);
  // A foreign wrapper installed after us must survive our disposal; our now-inert layer still forwards callbacks.
  const host2 = createFakeEnv(Date.now()); host2.env.SinglePlayerGame = game; const r2 = make(host2, root); r2.start(); r2.tick(); r2; const oursGlobal = game.saveGlobalData; let foreignOriginalCalled = false; const foreign = function (onFin, data) { foreignOriginalCalled = true; return oursGlobal.call(this, onFin, data); }; game.saveGlobalData = foreign; r2.dispose(); assert.equal(game.saveGame, originalSlot); assert.equal(game.saveGlobalData, foreign); let cb = null; game.saveGlobalData({ runWith: a => { cb = a; } }, null); assert.equal(foreignOriginalCalled, true); assert.deepEqual(cb, [true]); assert.equal(valid(r2).length, 0);
});

test('runtime v0.2.3: native-save hot path keeps state.backups in sync with disk, dedupes and prunes', (t) => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'seed'); const host = createFakeEnv(Date.now());
  let counter = 0; const game = { writeNext: true };
  game.saveGame = function (index, onFin) { onFin.runWith([true]); };
  game.saveGlobalData = function (onFin) {
    host.now += 1000;
    if (game.writeNext) { counter++; save(root, 'life.gcdata', 'content-' + counter); }
    onFin.runWith([true]);
  };
  host.env.SinglePlayerGame = game; const r = make(host, root); r.start(); r.tick(); r;
  r.setAutoKeep(5);
  const diskIds = () => Core.listBackups({ gameRoot: root, fullVerify: true }).map(b => b.id);
  for (let i = 0; i < 8; i++) {
    host.env.SinglePlayerGame.saveGlobalData({ runWith: () => {} }, null);
    assert.deepEqual(r.getState().backups.map(b => b.id), diskIds(), 'state.backups matches a full disk verification after save ' + i);
    assert.equal(valid(r, 'auto').length, Math.min(i + 1, 5));
    assert.equal(r.getState().monitorStatus.status, 'created');
  }
  const beforeDup = r.getState().backups.map(b => b.id);
  game.writeNext = false;
  host.env.SinglePlayerGame.saveGlobalData({ runWith: () => {} }, null);
  assert.deepEqual(r.getState().backups.map(b => b.id), beforeDup, 'duplicate bytes leave the in-memory list unchanged');
  assert.equal(r.getState().monitorStatus.status, 'unchanged');
  r.refreshBackups(true);
  assert.deepEqual(r.getState().backups.map(b => b.id), diskIds(), 'explicit full refresh still matches disk');
  r.dispose();
});
