'use strict';
// Real runtime + real files, with an in-process DOM and clock. This exercises
// the native journal's logic and event handlers; it is not layout testing.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { createFakeEnv } = require('./helpers.js'); const { FakeDocument } = require('./fakedom.js');
const rt = require('../src/runtime.js');
const PREVIEW = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='; // real 1x1 PNG; v0.2.1 verifies canonical base64 and magic bytes
function save(root, name, value) { const dir = path.join(root, 'savedata'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name), value); }
function card(doc, id) { return doc.byClass('wq-slip').find(n => n.getAttribute('data-id') === id); }
function pressOn(el, key, code) { const ev = { type: 'keydown', key: key, keyCode: code || 0 }; el.dispatchEvent(ev); return ev; }

test('v0.2 native journal: launcher, tempo, native success snapshots, thumbnail, confirmation/cancel and cleanup', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'witchqol-ui-')); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  save(root, 'life.gcdata', 'LIFE-ZERO');
  const host = createFakeEnv(Date.now()); const doc = new FakeDocument(); host.env.document = doc; const NativeDate = host.env.Date, NativeSetTimeout = host.env.setTimeout;
  const r = rt.createRuntime({ root: host.env, gameRoot: root, realNow: () => host.now }); r.start();
  t.after(() => { try { r.dispose(); } catch (_) {} });
  const state = r.getState();
  assert.equal(r.version, '0.3.0');
  assert.equal(doc.byClass('wq-toggle').length, 0); assert.equal(doc.byClass('wq-panel').length, 0);
  assert.equal(doc.byClass('wq-root').length, 1); const hostEl = doc.byClass('wq-root')[0]; assert.equal(hostEl.id, 'witchqol-ui'); assert.equal(hostEl.getAttribute('data-version'), '0.3.0');
  const style = doc.byTag('style'); assert.equal(style.length, 1); assert.equal(style[0].getAttribute('data-witchqol'), 'styles');
  assert.doesNotMatch(style[0].textContent, /__WQ_(?:TEX|FONT)_/); assert.match(style[0].textContent, /wq-book/);
  assert.equal(doc.byClass('wq-book').length, 1); const book = doc.byClass('wq-book')[0]; assert.equal(book.id, 'witchqol-book'); assert.equal(book.style.display, 'none'); assert.equal(book.getAttribute('role'), 'dialog'); assert.equal(book.getAttribute('aria-modal'), 'true');
  assert.equal(doc.byClass('wq-backdrop')[0].style.display, 'none');
  const launch = doc.byClass('wq-launch')[0]; assert.equal(launch.id, 'witchqol-launch'); assert.equal(launch.style.display, 'flex'); assert.equal(launch.getAttribute('aria-haspopup'), 'dialog'); assert.match(launch.textContent, /时光手札/);
  assert.equal(doc.byClass('wq-launch-speed').length, 0); assert.equal(state.monitorStatus.status, 'waiting-native'); assert.strictEqual(host.env.Date, NativeDate); assert.strictEqual(host.env.setTimeout, NativeSetTimeout);

  // Regression: clicking the visible launcher must open, not close, the journal.
  launch.click(); assert.equal(state.open, true); assert.equal(hostEl.className, 'wq-root wq-open'); assert.equal(book.style.display, 'flex'); assert.equal(launch.style.display, 'none'); assert.equal(doc.byClass('wq-backdrop')[0].style.display, 'block');
  assert.match(book.textContent, /WITCHQOL/); assert.match(book.textContent, /时光手札/); assert.match(book.textContent, /等待游戏的原生保存/); assert.match(book.textContent, /在游戏里完成一次保存/); assert.match(book.textContent, /这一页，还空着/); assert.match(book.textContent, /不按秒存档/); assert.match(book.textContent, /共 0 页/); assert.match(book.textContent, /WitchQoL v0\.3\.0/);
  assert.equal(doc.byClass('wq-slip').length, 0); assert.equal(doc.byClass('wq-note').length, 0);

  // A late game object attaches once through the normal tick, without file polling.
  const game = { calls: [], globalCount: 0, slotCount: 0 };
  game.saveGlobalData = function (onFin, globalData) { game.calls.push(['global', globalData]); game.globalCount++; save(root, 'life.gcdata', 'NATIVE-PROGRESS-' + game.globalCount); onFin.runWith([true]); return 'global-native-return'; };
  game.saveGame = function (index, onFin, indexInfo, customData, globalData) { game.calls.push(['slot', index, customData, globalData]); game.slotCount++; save(root, 'life.gcdata', 'NATIVE-SLOT-LIFE-' + index); save(root, 'gamedata1.gcdata', 'NATIVE-SLOT-DATA-' + index); onFin.runWith([true]); return 'slot-native-return'; };
  host.env.SinglePlayerGame = game; const originalSlot = game.saveGame, originalGlobal = game.saveGlobalData;
  r.tick(); assert.equal(state.monitorStatus.status, 'ready'); assert.notEqual(game.saveGame, originalSlot); assert.notEqual(game.saveGlobalData, originalGlobal);
  assert.match(doc.byClass('wq-watch-title')[0].textContent, /正在聆听原生保存/);

  // v0.2.2 withdrew unproven acceleration: no preset controls and native time stays untouched.
  assert.equal(doc.byClass('wq-tempo').length, 0); assert.equal(doc.byClass('wq-launch-speed').length, 0); assert.equal(book.getAttribute('aria-label'), '时光手札 · WitchQoL 原生存档手札（实验性保护）');
  assert.equal(r.getClock(), null); assert.strictEqual(host.env.Date, NativeDate); assert.strictEqual(host.env.setTimeout, NativeSetTimeout);
  const real0 = host.now; host.advance(500); assert.equal(host.env.Date.now(), real0 + 500); assert.equal(r.setSpeed(2), false); assert.equal(state.settings.speed, 1);

  // Auto off keeps the native callback functional; changing retention persists.
  doc.byClass('wq-switch')[0].click(); assert.equal(state.settings.autoBackup, false); assert.equal(doc.byClass('wq-switch')[0].getAttribute('aria-checked'), 'false'); assert.match(doc.byClass('wq-watch-title')[0].textContent, /自动记页正在小憩/); assert.match(state.message.text, /自动快照已关闭/); assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'witchqol', 'settings.json'), 'utf8')).autoBackup, false);
  let keeps = doc.byClass('wq-keep-num'); assert.deepEqual(keeps.map(n => n.textContent), ['5', '10', '20']); assert.equal(keeps[1].getAttribute('aria-pressed'), 'true'); keeps[0].click(); assert.equal(state.settings.autoKeep, 5); assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'witchqol', 'settings.json'), 'utf8')).autoKeep, 5); keeps = doc.byClass('wq-keep-num'); assert.equal(keeps[0].getAttribute('aria-pressed'), 'true'); assert.equal(keeps.filter(n => n.className.includes('wq-on')).length, 1); assert.match(state.message.text, /自动快照每类最多保留 5 份/);

  // Dynamic text is rendered as text, never parsed as markup (no real <img> exists yet).
  const attack = '<img src=x onerror=alert(1)>';
  state.message = { type: 'error', text: '出错了 ' + attack }; state.settingsWarning = '设置文件异常 ' + attack; r._open();
  assert.equal(doc.byTag('img').length, 0); assert.ok(book.textContent.includes(attack)); assert.equal(doc.byClass('wq-note-bad').some(n => n.textContent.includes(attack)), true); assert.equal(doc.byClass('wq-note-amber').some(n => n.textContent.includes('手札的小提醒') && n.textContent.includes(attack)), true);
  state.message = null; state.settingsWarning = null; r._open(); assert.equal(doc.byClass('wq-note').length, 0);

  // The visible add button writes real bytes and selects the new page for browsing.
  doc.byClass('wq-mini-primary')[0].click(); assert.equal(state.busy, false); assert.equal(state.message.type, 'success'); assert.match(state.message.text, /已留存当前原生文件为手动快照/); assert.equal(state.backups.length, 1); const manual = state.backups[0]; assert.equal(manual.manifest.kind, 'manual');
  assert.equal(doc.byClass('wq-slip').length, 1); assert.ok(card(doc, manual.id).className.includes('wq-selected')); assert.match(doc.byClass('wq-detail')[0].textContent, /手动留存/); assert.ok(doc.byClass('wq-detail')[0].textContent.includes('life.gcdata')); assert.match(doc.byClass('wq-detail')[0].textContent, /SHA-256 校验通过/); assert.equal(doc.byClass('wq-restore').length, 1); assert.equal(doc.byClass('wq-confirm').length, 0); assert.match(doc.byClass('wq-sigil')[0].textContent, /签/); assert.match(book.textContent, /共 1 页/);

  // Re-enable auto: real mocked native progress writes then calls back true.
  doc.byClass('wq-switch')[0].click(); assert.equal(state.settings.autoBackup, true);
  const userCalls = []; const ret = host.env.SinglePlayerGame.saveGlobalData({ runWith: a => userCalls.push(a) }, { native: true });
  assert.equal(ret, 'global-native-return'); assert.deepEqual(userCalls, [[true]]); assert.equal(game.calls[0][1].native, true); assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'NATIVE-PROGRESS-1');
  assert.equal(state.monitorStatus.status, 'created'); assert.equal(state.backups.filter(b => b.valid && b.manifest.origin === 'native-progress').length, 1); const auto = state.backups.find(b => b.valid && b.manifest.origin === 'native-progress'); assert.match(state.message.text, /原生进度保存成功/);
  assert.equal(doc.byClass('wq-slip').length, 2); assert.match(card(doc, auto.id).textContent, /原生进度/); assert.match(card(doc, auto.id).textContent, /原生进度保存/); assert.equal(card(doc, auto.id).getAttribute('role'), 'listitem'); assert.equal(card(doc, auto.id).getAttribute('tabindex'), '0'); assert.ok(card(doc, manual.id).className.includes('wq-selected'));
  card(doc, auto.id).click(); assert.ok(card(doc, auto.id).className.includes('wq-selected')); assert.ok(!card(doc, manual.id).className.includes('wq-selected')); assert.match(doc.byClass('wq-detail')[0].textContent, /原生进度保存/); assert.match(doc.byClass('wq-detail')[0].textContent, /游戏报告原生进度保存成功后/); assert.ok(doc.byClass('wq-detail')[0].textContent.includes('life.gcdata')); assert.match(doc.byClass('wq-sigil')[0].textContent, /忆/); assert.equal(doc.byTag('img').length, 0);
  assert.equal(doc.byClass('wq-restore').length, 1);
  // Keyboard selection uses the same browser action.
  const enter = pressOn(card(doc, manual.id), 'Enter', 13); assert.equal(enter.defaultPrevented, true); assert.ok(card(doc, manual.id).className.includes('wq-selected')); const space = pressOn(card(doc, auto.id), ' ', 32); assert.equal(space.defaultPrevented, true); assert.ok(card(doc, auto.id).className.includes('wq-selected'));

  // A native slot save may supply a screenshot. Only a valid opaque data URL is rendered.
  let slotArgs = null; const info = { screenshotImg: PREVIEW, privateField: 'must not leak' };
  const retSlot = host.env.SinglePlayerGame.saveGame(1, { runWith: a => { slotArgs = a; } }, info, { custom: 'c' }, { global: 'g' });
  assert.equal(retSlot, 'slot-native-return'); assert.deepEqual(slotArgs, [true]); assert.equal(game.slotCount, 1); assert.equal(state.backups.length, 3); assert.equal(state.backups.filter(b => b.manifest.origin === 'native-slot').length, 1); const slot = state.backups.find(b => b.valid && b.manifest.origin === 'native-slot'); assert.equal(slot.manifest.details.preview, true); assert.equal(slot.manifest.details.privateField, undefined); assert.equal(r.getSnapshotPreview(slot.id), PREVIEW); assert.match(state.message.text, /原生槽位保存成功/);
  assert.equal(card(doc, auto.id).className.includes('wq-selected'), true); // selection does not jump away on a new background page
  card(doc, slot.id).click(); assert.equal(doc.byClass('wq-selected').length, 1); let imgs = doc.byTag('img'); assert.equal(imgs.length, 2); assert.ok(imgs.every(n => n.src === PREVIEW)); assert.ok(imgs.some(n => /缩略图/.test(n.alt))); assert.equal(doc.byClass('wq-portrait')[0].className.includes('wq-has-pic'), true); assert.match(doc.byClass('wq-detail')[0].textContent, /原生槽位保存/); assert.match(doc.byClass('wq-detail')[0].textContent, /游戏报告槽位 1 原生保存成功后/); assert.match(doc.byClass('wq-detail')[0].textContent, /槽位 1/); assert.ok(doc.byClass('wq-detail')[0].textContent.includes('gamedata1.gcdata')); assert.match(doc.byClass('wq-source-note')[0].textContent, /游戏原生卡片画面/);
  assert.match(book.textContent, /共 3 页/);

  // Invalid entries are visible and inert; their error string is not HTML.
  state.backups.unshift({ valid: false, id: 'broken-fixture', code: 'E_HASH', error: '校验失败 ' + attack }); r._open();
  const bad = doc.byClass('wq-slip', 'wq-broken'); assert.equal(bad.length, 1); assert.match(bad[0].textContent, /不可用/); assert.match(bad[0].textContent, /无法读取的快照/); assert.ok(bad[0].textContent.includes(attack)); assert.equal(bad[0].getAttribute('data-id'), null); assert.equal(doc.byTag('img').length, 2); bad[0].click(); assert.ok(card(doc, slot.id).className.includes('wq-selected'));
  r.refreshBackups(); r._open(); assert.equal(state.backups.length, 3); assert.ok(card(doc, slot.id).className.includes('wq-selected'));

  // v0.3.0: restoring is a single click — immediately queues the restore and reloads.
  assert.equal(doc.byClass('wq-restore').length, 1); doc.byClass('wq-restore')[0].click(); assert.equal(state.confirmId, null); assert.ok(state.pending); assert.equal(state.pending.backupId, slot.id); assert.equal(state.pending.state, 'queued'); assert.match(state.message.text, /已排队/); assert.equal(fs.readFileSync(path.join(root, 'savedata', 'life.gcdata'), 'utf8'), 'NATIVE-SLOT-LIFE-1'); assert.equal(fs.readFileSync(path.join(root, 'savedata', 'gamedata1.gcdata'), 'utf8'), 'NATIVE-SLOT-DATA-1');
  assert.equal(fs.existsSync(path.join(root, 'witchqol', 'pending-restore.json')), true); assert.equal(doc.byClass('wq-confirm').length, 0); assert.equal(doc.byClass('wq-restore').length, 0); let disabled = doc.byClass('wq-disabled'); assert.equal(disabled.length, 2); assert.equal(disabled[0].disabled, true); assert.equal(disabled[0].getAttribute('aria-disabled'), 'true'); assert.match(disabled[0].textContent, /已有一页等待恢复/); assert.match(book.textContent, /有一页，正等着下一次启程/); assert.equal(doc.byClass('wq-cancel').length, 1); assert.equal(doc.byClass('wq-cancel')[0].textContent, '取消排队');
  card(doc, manual.id).click(); assert.equal(state.confirmId, null); assert.ok(card(doc, slot.id).className.includes('wq-selected')); // locked while queued
  doc.byClass('wq-cancel')[0].click(); assert.equal(state.pending, null); assert.equal(fs.existsSync(path.join(root, 'witchqol', 'pending-restore.json')), false); assert.match(state.message.text, /已取消排队中的恢复/); assert.equal(doc.byClass('wq-restore').length, 1); assert.equal(doc.byClass('wq-disabled').length, 0); assert.ok(card(doc, slot.id).className.includes('wq-selected'));

  // Applying/needs-retry warning and the stale-notice regression after cancelling retry.
  state.pending = { backupId: manual.id, state: 'applying', version: 2 }; state.bootInfo = { status: 'error', needsRetry: true, message: '模拟磁盘中断' }; r._open();
  assert.match(book.textContent, /这次恢复没有完成，可以重试或取消/); assert.match(book.textContent, /模拟磁盘中断/); assert.match(book.textContent, /恢复正等待下一次重试/); assert.equal(doc.byClass('wq-note-bad').length, 1); assert.equal(doc.byClass('wq-cancel')[0].textContent, '取消重试');
  doc.byClass('wq-cancel')[0].click(); assert.equal(state.pending, null); assert.equal(state.bootInfo.status, 'cancelled'); assert.equal(book.textContent.includes('模拟磁盘中断'), false); assert.equal(doc.byClass('wq-note-bad').length, 0); assert.equal(doc.byClass('wq-restore').length, 1);

  // Boot result messages cover success, legacy preservation, and settings warning styling.
  state.bootInfo = { status: 'restored', backupId: slot.id, restoredFiles: ['life.gcdata', 'gamedata1.gcdata'], superseded: [], quarantined: [] }; r._open(); assert.match(book.textContent, /已从选中的那一页重新出发/); assert.match(book.textContent, /恢复了 2 个文件/); assert.equal(doc.byClass('wq-note-good').length, 1);
  state.bootInfo = { status: 'legacy-deferred', file: 'legacy-v0.1-pending.json' }; r._open(); assert.match(book.textContent, /旧版排队的回档没有执行/); assert.match(book.textContent, /legacy-v0\.1-pending\.json/);
  state.bootInfo = { status: 'none' }; state.settingsWarning = '设置文件读取失败'; r._open(); assert.match(doc.byClass('wq-note-amber')[0].textContent, /手札的小提醒/); state.settingsWarning = null; r._open();

  // F8/Esc and visible close controls; the launcher has no retired speed badge.
  doc.key('a', 65); assert.equal(state.open, true); const esc = doc.key('Escape', 27); assert.equal(state.open, false); assert.equal(esc.defaultPrevented, true); assert.equal(book.style.display, 'none'); assert.equal(hostEl.className, 'wq-root'); assert.equal(doc.byClass('wq-backdrop')[0].style.display, 'none'); assert.equal(launch.style.display, 'flex'); assert.equal(doc.byClass('wq-launch-speed').length, 0); assert.equal(doc.byClass('wq-tempo').length, 0);
  launch.click(); assert.equal(state.open, true); doc.byClass('wq-backdrop')[0].click(); assert.equal(state.open, false);
  launch.click(); assert.equal(state.open, true); doc.byClass('wq-close')[0].click(); assert.equal(state.open, false);
  doc.key('F8', 119); assert.equal(state.open, true); doc.key('F8', 119); assert.equal(state.open, false);

  // Destroy removes listeners, style and nodes, restores native methods and Date, leaves no timers.
  r.dispose(); assert.equal(host.env.Date, NativeDate); assert.equal(host.env.setTimeout, NativeSetTimeout); assert.equal(game.saveGame, originalSlot); assert.equal(game.saveGlobalData, originalGlobal); assert.equal(doc.byClass('wq-root').length, 0); assert.equal(doc.byTag('style').length, 0); assert.equal((doc.listeners.keydown || []).length, 0); assert.equal(host.pending().length, 0); assert.equal(state.open, false);
  doc.key('F8', 119); assert.equal(state.open, false); r.dispose(); // idempotent
});
