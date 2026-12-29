'use strict';
// v0.3.0 features: named manual snapshots, custom autoKeep, snapshot deletion,
// and auto-continue after a one-click restore.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { createFakeEnv } = require('./helpers.js');
const Core = require('../src/core.js'); const rt = require('../src/runtime.js');

function tempRoot(t) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'witchqol-v030-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; }
function save(root, name, value) { fs.mkdirSync(path.join(root, 'savedata'), { recursive: true }); fs.writeFileSync(path.join(root, 'savedata', name), value); }
function make(host, root) { return rt.createRuntime({ root: host.env, gameRoot: root, realNow: () => host.now, tickIntervalMs: false }); }

test('v0.3.0 Core: labels are sanitized; deleteSnapshot removes valid and corrupt snapshots; pending targets are protected', t => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'LIFE-1');
  let clock = 1000; const opts = { gameRoot: root, now: () => clock, randomBytes: () => Buffer.from([1, 2]) };
  const a = Core.createSnapshot('manual', '手动留存', opts, { label: '  BOSS 前 \n 保存  ' });
  assert.equal(a.manifest.details.label, 'BOSS 前 保存');
  assert.equal(Core.inspectSnapshot(a.id, opts).valid, true);
  // Corrupt snapshot: still deletable without inspect.
  clock += 1000; const b = Core.createSnapshot('manual', '手动留存', opts);
  fs.writeFileSync(path.join(root, 'witchqol', 'backups', b.id, 'life.gcdata'), 'TAMPERED');
  assert.equal(Core.inspectSnapshot(b.id, opts).valid, false);
  assert.deepEqual(Core.deleteSnapshot(b.id, opts), { ok: true, id: b.id });
  assert.equal(fs.existsSync(path.join(root, 'witchqol', 'backups', b.id)), false);
  assert.throws(() => Core.deleteSnapshot(b.id, opts), /快照目录不存在/);
  assert.throws(() => Core.deleteSnapshot('../escape', opts), /标识不合法/);
  // Pending restore target is protected until the request is cancelled.
  clock += 1000; const c = Core.createSnapshot('manual', '手动留存', opts);
  Core.queueRestore(c.id, opts);
  assert.throws(() => Core.deleteSnapshot(c.id, opts), /排队恢复/);
  // pre-restore safety snapshot referenced by pending is protected too.
  const pendingFile = path.join(root, 'witchqol', 'pending-restore.json');
  const pending = JSON.parse(fs.readFileSync(pendingFile, 'utf8'));
  pending.preRestoreId = a.id;
  fs.writeFileSync(pendingFile, JSON.stringify(pending));
  assert.throws(() => Core.deleteSnapshot(a.id, opts), /恢复前保全/);
  Core.cancelPending(opts);
  assert.deepEqual(Core.deleteSnapshot(a.id, opts), { ok: true, id: a.id });
  assert.deepEqual(Core.deleteSnapshot(c.id, opts), { ok: true, id: c.id });
});

test('v0.3.0 runtime: custom autoKeep, named manual snapshot, delete with pending protection, auto-continue after restore', t => {
  const root = tempRoot(t); save(root, 'life.gcdata', 'LIFE-1');
  const host = createFakeEnv(Date.now());
  const r = make(host, root); r.start();
  assert.equal(r.setAutoKeep(7), true); assert.equal(r.getState().settings.autoKeep, 7);
  assert.equal(r.setAutoKeep(1), true); assert.equal(r.getState().settings.autoKeep, 1);
  assert.equal(r.setAutoKeep(100), true); assert.equal(r.getState().settings.autoKeep, 100);
  assert.equal(r.setAutoKeep(0), false); assert.equal(r.setAutoKeep(101), false); assert.equal(r.setAutoKeep('x'), false);
  assert.equal(r.getState().settings.autoKeep, 100);

  host.now += 1000;
  const made = r.backupNow('  BOSS 前  ');
  assert.ok(made && made.manifest.kind === 'manual');
  assert.equal(made.manifest.details.label, 'BOSS 前');
  assert.match(r.getState().message.text, /已留存「BOSS 前」为手动快照/);
  assert.equal(r.getState().backups[0].manifest.details.label, 'BOSS 前');

  // Queue restore via confirmRestore (one-click path); delete must be refused meanwhile.
  assert.equal(r.confirmRestore(made.id), true);
  assert.equal(r.getState().pending.backupId, made.id);
  assert.equal(r.deleteBackup(made.id), false);
  assert.match(r.getState().message.text, /删除快照失败/); assert.match(r.getState().message.text, /排队恢复/);
  assert.equal(r.getState().backups.length, 1);
  r.cancelRestore();
  assert.equal(r.deleteBackup(made.id), true);
  assert.equal(r.getState().backups.length, 0);
  assert.match(r.getState().message.text, /已删除这份快照/);
  assert.equal(r.deleteBackup('not-a-snapshot'), false);
  r.dispose();

  // A restore that completes during boot arms auto-continue: the title screen's
  // own 继续 button is pressed exactly once when the title UI appears.
  const root2 = tempRoot(t); save(root2, 'life.gcdata', 'LIFE-A');
  const host2 = createFakeEnv(Date.now());
  const r1 = make(host2, root2); r1.start();
  host2.now += 1000; const target = r1.backupNow('回去');
  assert.ok(target);
  save(root2, 'life.gcdata', 'LIFE-B');
  assert.equal(r1.confirmRestore(target.id), true);
  r1.dispose();
  const host3 = createFakeEnv(Date.now());
  const r2 = make(host3, root2); r2.start();
  assert.equal(r2.getBootInfo().status, 'restored');
  const continueChild = { text: '继续', _childs: [] };
  const continueBtn = { name: '继续按钮', hasCommand: [true], _childs: [continueChild], parent: null };
  continueChild.parent = continueBtn;
  host3.env.GameUI = { uiDatas: { '1': { visible: true, _childs: [continueBtn] } } };
  host3.env.GameCommand = { calls: [], startUICommand(comp, idx) { this.calls.push([comp, idx]); } };
  r2.tick();
  assert.equal(host3.env.GameCommand.calls.length, 1);
  assert.equal(host3.env.GameCommand.calls[0][0], continueBtn);
  assert.equal(host3.env.GameCommand.calls[0][1], 0);
  r2.tick();
  assert.equal(host3.env.GameCommand.calls.length, 1, 'auto-continue runs only once');
  r2.dispose();
  // Without a restored boot the runtime must never press 继续 on its own.
  const host4 = createFakeEnv(Date.now());
  const r3 = make(host4, root2); r3.start();
  assert.equal(r3.getBootInfo().status, 'none');
  host4.env.GameUI = { uiDatas: { '1': { visible: true, _childs: [continueBtn] } } };
  host4.env.GameCommand = { calls: [], startUICommand(comp, idx) { this.calls.push([comp, idx]); } };
  r3.tick();
  assert.equal(host4.env.GameCommand.calls.length, 0);
  r3.dispose();
});
