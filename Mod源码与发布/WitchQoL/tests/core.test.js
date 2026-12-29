'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Core = require('../src/core.js');
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'witchqol-core-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'savedata'));
  const clock = { ms: Date.UTC(2026, 11, 27, 6, 0, 0) };
  let seq = 0;
  const opts = { gameRoot: root, now: () => clock.ms, randomBytes: () => Buffer.from([(seq++ >> 8) & 255, seq & 255]) };
  return { root, save: path.join(root, 'savedata'), clock, opts, backups: path.join(root, 'witchqol', 'backups') };
}
function put(f, name, data, mtime) { const p = path.join(f.save, name); fs.writeFileSync(p, data); if (mtime) fs.utimesSync(p, new Date(mtime), new Date(mtime)); return p; }
function snap(f, kind, reason) { return Core.createSnapshot(kind || 'manual', reason || 'test', f.opts); }
function tick(f, ms = 1) { f.clock.ms += ms; }

test('exports and normalized options', (t) => {
  const f = fixture(t);
  const o = Core.options(f.opts);
  assert.equal(o.gameRoot, f.root); assert.equal(o.savedataDir, f.save);
  assert.equal(o.stateDir, path.join(f.root, 'witchqol')); assert.equal(o.backupsDir, f.backups);
  assert.deepEqual(Core.listSaveFiles(o), []);
  assert.throws(() => Core.options({}), { code: 'E_OPTIONS' });
});
test('manual snapshot round trips gamedata and life, ignores unrelated files', (t) => {
  const f = fixture(t); put(f, 'gamedata1.gcdata', Buffer.from([0, 1, 2, 255])); put(f, 'life.gcdata', 'life'); put(f, 'gamedata1.gcdata.bak', 'ignore'); put(f, 'notes.txt', 'ignore');
  const a = snap(f);
  assert.equal(a.ok, true); assert.equal(a.manifest.files.length, 2); assert.equal(a.manifest.kind, 'manual'); assert.equal(a.manifest.reason, 'test');
  assert.equal(a.manifest.files[0].sha256, Core.hashFile(path.join(f.save, 'gamedata1.gcdata')));
  assert.equal(Core.inspectSnapshot(a.id, f.opts).valid, true);
  assert.equal(Core.listSaveFiles(f.opts).length, 2);
  assert.ok(fs.existsSync(path.join(f.backups, a.id, 'manifest.json')));
  assert.equal(fs.readdirSync(f.backups).filter(n => n.includes('.partial')).length, 0);
});
test('manual snapshot refuses empty savedata', (t) => {
  const f = fixture(t); assert.throws(() => snap(f), { code: 'E_NO_SAVES' });
  assert.equal(fs.readdirSync(f.backups).length, 0);
});
test('snapshot refuses while transient write marker exists', (t) => {
  const f = fixture(t); put(f, 'life.gcdata', 'old'); put(f, 'life.gcdata.gcdatabak', 'old');
  assert.equal(Core.listTransient(f.opts).length, 1);
  assert.throws(() => snap(f), { code: 'E_BUSY' });
  assert.equal(fs.readdirSync(f.backups).length, 0);
});
test('inspection detects changed bytes, wrong size, missing file and malformed manifest', (t) => {
  const f = fixture(t); put(f, 'life.gcdata', 'original'); const a = snap(f); const dir = path.join(f.backups, a.id);
  fs.writeFileSync(path.join(dir, 'life.gcdata'), 'tampered');
  assert.equal(Core.inspectSnapshot(a.id, f.opts).code, 'E_BACKUP_CORRUPT');
  fs.writeFileSync(path.join(dir, 'life.gcdata'), 'short'); assert.equal(Core.inspectSnapshot(a.id, f.opts).code, 'E_BACKUP_CORRUPT');
  fs.unlinkSync(path.join(dir, 'life.gcdata')); assert.equal(Core.inspectSnapshot(a.id, f.opts).code, 'E_BACKUP_INCOMPLETE');
  fs.writeFileSync(path.join(dir, 'manifest.json'), '{bad'); assert.equal(Core.inspectSnapshot(a.id, f.opts).code, 'E_BACKUP_FORMAT');
  const list = Core.listBackups(f.opts); assert.equal(list.length, 1); assert.equal(list[0].valid, false);
});
test('manifest rejects traversal names, duplicate names, bad hash and format', (t) => {
  const f = fixture(t); put(f, 'life.gcdata', 'x'); const a = snap(f); const dir = path.join(f.backups, a.id); const file = path.join(dir, 'manifest.json');
  const original = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const mutate of [m => { m.files[0].name = '../evil.gcdata'; }, m => { m.files.push({ ...m.files[0] }); }, m => { m.files[0].sha256 = 'zz'; }, m => { m.format = 2; }, m => { m.id = 'other'; }, m => { m.files = 'nope'; }]) {
    const m = JSON.parse(JSON.stringify(original)); mutate(m); fs.writeFileSync(file, JSON.stringify(m)); assert.equal(Core.inspectSnapshot(a.id, f.opts).code, 'E_BACKUP_FORMAT');
  }
  assert.equal(Core.inspectSnapshot('../../outside', f.opts).valid, false);
});
test('inspection rejects a backup whose declared size is wrong', (t) => {
  const f = fixture(t); put(f, 'life.gcdata', 'abc'); const a = snap(f); const file = path.join(f.backups, a.id, 'manifest.json'); const m = JSON.parse(fs.readFileSync(file, 'utf8')); m.files[0].size = 99; fs.writeFileSync(file, JSON.stringify(m)); assert.equal(Core.inspectSnapshot(a.id, f.opts).code, 'E_BACKUP_CORRUPT');
});
test('pruning keeps newest explicit count of valid auto only', (t) => {
  const f = fixture(t); const made = [];
  for (let i = 1; i <= 5; i++) { tick(f, 1000); put(f, 'life.gcdata', 'v' + i, f.clock.ms); made.push(snap(f, 'auto').id); }
  tick(f, 1000); const manual = snap(f).id; tick(f, 1000); const pre = snap(f, 'pre-restore').id;
  Core.createSnapshot('auto', 'test', f.opts, { autoKeep: 2 });
  const left = Core.listBackups(f.opts).map(x => x.id);
  for (const old of made.slice(0, 3)) assert.equal(left.includes(old), false);
  for (const id of [made[4], manual, pre]) assert.equal(left.includes(id), true);
  assert.equal(left.filter(x => x.includes('-auto-')).length, 2);
  assert.equal(left.filter(id => fs.existsSync(path.join(f.backups, id))).length, left.length);
});
test('invalid auto backups do not count toward retention or block valid ones', (t) => {
  const f = fixture(t); tick(f, 1000); put(f, 'life.gcdata', '1'); const broken = snap(f, 'auto').id; fs.writeFileSync(path.join(f.backups, broken, 'life.gcdata'), 'bad');
  const ok = []; for (let i = 0; i < 3; i++) { tick(f, 1000); put(f, 'life.gcdata', 'v' + i); ok.push(snap(f, 'auto').id); }
  Core.pruneAuto(f.opts, 2); const left = Core.listBackups(f.opts); assert.equal(left.some(x => x.id === broken), true); assert.equal(left.some(x => x.id === ok[0]), false); assert.equal(left.some(x => x.id === ok[1]), true);
});
test('queue validates backup and can be cancelled without touching saves', (t) => {
  const f = fixture(t); put(f, 'life.gcdata', 'one'); const a = snap(f); put(f, 'life.gcdata', 'two');
  assert.throws(() => Core.queueRestore('not-an-id', f.opts), { code: 'E_BACKUP' });
  assert.equal(Core.readPending(f.opts), null);
  const p = Core.queueRestore(a.id, f.opts); assert.equal(p.state, 'queued'); assert.equal(fs.readFileSync(path.join(f.save, 'life.gcdata'), 'utf8'), 'two');
  assert.equal(Core.readPending(f.opts).backupId, a.id);
  assert.equal(fs.readFileSync(path.join(f.save, 'life.gcdata'), 'utf8'), 'two');
  assert.equal(Core.cancelPending(f.opts), true); assert.equal(Core.cancelPending(f.opts), false); assert.equal(Core.readPending(f.opts), null);
});
test('apply restores at boot, preserves prior saves and resumes without pending', (t) => {
  const f = fixture(t); put(f, 'gamedata1.gcdata', Buffer.from('old1')); put(f, 'life.gcdata', 'oldlife'); const target = snap(f);
  put(f, 'gamedata1.gcdata', 'new1'); put(f, 'life.gcdata', 'newlife'); put(f, 'gamedata2.gcdata', 'extra');
  tick(f, 1000); Core.queueRestore(target.id, f.opts); const result = Core.applyPendingRestore(f.opts);
  assert.equal(result.status, 'restored'); assert.equal(result.restoredFiles.length, 2); assert.deepEqual(result.superseded, ['gamedata2.gcdata']);
  assert.equal(fs.readFileSync(path.join(f.save, 'gamedata1.gcdata'), 'utf8'), 'old1'); assert.equal(fs.readFileSync(path.join(f.save, 'life.gcdata'), 'utf8'), 'oldlife');
  assert.equal(fs.existsSync(path.join(f.save, 'gamedata2.gcdata')), false); assert.equal(fs.readFileSync(path.join(f.backups, result.preRestoreId, 'superseded', 'gamedata2.gcdata'), 'utf8'), 'extra');
  assert.equal(fs.readFileSync(path.join(f.backups, result.preRestoreId, 'gamedata1.gcdata'), 'utf8'), 'new1');
  assert.equal(Core.readPending(f.opts), null); assert.equal(Core.inspectSnapshot(result.preRestoreId, f.opts).valid, true);
  assert.equal(Core.applyPendingRestore(f.opts).status, 'none'); assert.deepEqual(fs.readdirSync(f.save).sort(), ['gamedata1.gcdata', 'life.gcdata']);
});
test('restore quarantines transient bak without losing it', (t) => {
  const f = fixture(t); put(f, 'life.gcdata', 'good'); const target = snap(f); put(f, 'life.gcdata', 'new'); put(f, 'life.gcdata.gcdatabak', 'old backup in progress');
  Core.queueRestore(target.id, f.opts); const r = Core.applyPendingRestore(f.opts); assert.equal(r.status, 'restored'); assert.deepEqual(r.quarantined, ['life.gcdata.gcdatabak']);
  assert.equal(fs.readFileSync(path.join(f.save, 'life.gcdata'), 'utf8'), 'good'); assert.equal(fs.readFileSync(path.join(f.backups, r.preRestoreId, 'transient', 'life.gcdata.gcdatabak'), 'utf8'), 'old backup in progress');
});
test('invalid queued backup is quarantined and leaves current saves untouched', (t) => {
  const f = fixture(t); put(f, 'life.gcdata', 'current'); const a = snap(f); Core.queueRestore(a.id, f.opts); fs.writeFileSync(path.join(f.backups, a.id, 'life.gcdata'), 'corrupt');
  const r = Core.applyPendingRestore(f.opts); assert.equal(r.status, 'error'); assert.equal(Core.readPending(f.opts), null); assert.equal(fs.readFileSync(path.join(f.save, 'life.gcdata'), 'utf8'), 'current');
  assert.ok(fs.readdirSync(path.join(f.root, 'witchqol')).some(n => n.startsWith('failed-restore-'))); assert.equal(Core.listBackups(f.opts).filter(x => x.valid && x.manifest.kind === 'pre-restore').length, 0);
});
test('corrupt pending JSON is quarantined, not applied', (t) => {
  const f = fixture(t); put(f, 'life.gcdata', 'current'); fs.mkdirSync(path.join(f.root, 'witchqol'), { recursive: true }); fs.writeFileSync(path.join(f.root, 'witchqol', 'pending-restore.json'), '{oops');
  assert.equal(Core.applyPendingRestore(f.opts).status, 'error'); assert.equal(fs.existsSync(path.join(f.root, 'witchqol', 'pending-restore.json')), false); assert.equal(fs.readFileSync(path.join(f.save, 'life.gcdata'), 'utf8'), 'current');
});
test('failed replacement keeps applying journal and next run retries using same pre snapshot', (t) => {
  const f = fixture(t); put(f, 'gamedata1.gcdata', 'target1'); put(f, 'life.gcdata', 'targetL'); const target = snap(f); put(f, 'gamedata1.gcdata', 'current1'); put(f, 'life.gcdata', 'currentL'); Core.queueRestore(target.id, f.opts);
  const originalRename = fs.renameSync; let failOnce = true;
  fs.renameSync = function (from, to) { if (failOnce && to === path.join(f.save, 'life.gcdata')) { failOnce = false; const e = new Error('simulated lock'); e.code = 'EPERM'; throw e; } return originalRename.apply(fs, arguments); };
  let first; try { first = Core.applyPendingRestore(f.opts); } finally { fs.renameSync = originalRename; }
  assert.equal(first.status, 'error'); assert.equal(first.needsRetry, true); const p = Core.readPending(f.opts); assert.equal(p.state, 'applying'); assert.equal(p.preRestoreId, first.preRestoreId);
  assert.ok(Core.listTransient(f.opts).length >= 1); assert.equal(fs.readFileSync(path.join(f.backups, first.preRestoreId, 'gamedata1.gcdata'), 'utf8'), 'current1');
  tick(f, 99); const second = Core.applyPendingRestore(f.opts); assert.equal(second.status, 'restored'); assert.equal(second.preRestoreId, first.preRestoreId); assert.equal(Core.readPending(f.opts), null);
  assert.equal(fs.readFileSync(path.join(f.save, 'gamedata1.gcdata'), 'utf8'), 'target1'); assert.equal(fs.readFileSync(path.join(f.save, 'life.gcdata'), 'utf8'), 'targetL');
  assert.equal(Core.listBackups(f.opts).filter(x => x.manifest.kind === 'pre-restore').length, 1);
});
test('monitor waits for stable metadata, snapshots changed content and deduplicates', (t) => {
  const f = fixture(t); put(f, 'life.gcdata', 'v1', f.clock.ms); let now = 100; const m = new Core.createAutoMonitor(f.opts, { stableMs: 1500, autoKeep: 3 });
  assert.equal(m.poll(now).status, 'stabilizing'); now += 500; assert.equal(m.poll(now).status, 'stabilizing'); now += 1000; tick(f, 1); let r = m.poll(now); assert.equal(r.status, 'created'); assert.equal(r.manifest.contentSignature, Core.contentSignature([{ name: 'life.gcdata', size: 2, sha256: Core.hashFile(path.join(f.save, 'life.gcdata')) }]));
  tick(f, 1); now += 2000; assert.equal(m.poll(now).status, 'unchanged');
  tick(f, 1); put(f, 'life.gcdata', 'v2', f.clock.ms); assert.equal(m.poll(now).status, 'stabilizing'); now += 1500; tick(f, 1); assert.equal(m.poll(now).status, 'created');
  tick(f, 1); put(f, 'life.gcdata', 'v2', f.clock.ms + 5000); now += 10; assert.equal(m.poll(now).status, 'stabilizing'); now += 1500; tick(f, 1); assert.equal(m.poll(now).status, 'unchanged');
  assert.equal(Core.listBackups(f.opts).filter(x => x.valid && x.manifest.kind === 'auto').length, 2);
});
test('monitor resets on transient files and ignores an empty save directory', (t) => {
  const f = fixture(t); const m = new Core.createAutoMonitor(f.opts, { stableMs: 100 }); assert.equal(m.poll(0).status, 'empty');
  put(f, 'gamedata1.gcdata', 'x', f.clock.ms); assert.equal(m.poll(10).status, 'stabilizing'); put(f, 'gamedata1.gcdata.gcdatabak', 'x');
  assert.equal(m.poll(20).status, 'saving'); fs.unlinkSync(path.join(f.save, 'gamedata1.gcdata.gcdatabak')); assert.equal(m.poll(30).status, 'stabilizing'); assert.equal(m.poll(129).status, 'stabilizing'); tick(f, 1); assert.equal(m.poll(130).status, 'created');
});
test('monitor respects updated autoKeep passed to poll', (t) => {
  const f = fixture(t); const m = new Core.createAutoMonitor(f.opts, { stableMs: 0, autoKeep: 10 }); let now = 0;
  for (let i = 0; i < 4; i++) { tick(f, 1000); put(f, 'life.gcdata', 'v' + i, f.clock.ms); m.reset('idle'); now += 100; assert.equal(m.poll(now, 2).status, 'stabilizing'); assert.equal(m.poll(now + 10, 2).status, 'created'); }
  assert.equal(Core.listBackups(f.opts).filter(x => x.valid && x.manifest.kind === 'auto').length, 2);
});
test('monitor seeds from existing latest auto and skips existing content only', (t) => {
  const f = fixture(t); tick(f, 1000); put(f, 'life.gcdata', 'v1', f.clock.ms); snap(f, 'auto'); tick(f, 100); put(f, 'life.gcdata', 'v1', f.clock.ms);
  const m = new Core.createAutoMonitor(f.opts, { stableMs: 10 }); assert.equal(m.poll(0).status, 'stabilizing'); tick(f, 1); assert.equal(m.poll(1000).status, 'unchanged'); assert.equal(Core.listBackups(f.opts).filter(x => x.manifest.kind === 'auto').length, 1);
  put(f, 'life.gcdata', 'v2', f.clock.ms + 1); assert.equal(m.poll(1001).status, 'stabilizing'); tick(f, 2); assert.equal(m.poll(1020).status, 'created'); assert.equal(Core.listBackups(f.opts).filter(x => x.manifest.kind === 'auto').length, 2);
});
test('monitor does not back up growing files until write looks stable', (t) => {
  const f = fixture(t); const m = new Core.createAutoMonitor(f.opts, { stableMs: 1500 }); put(f, 'gamedata1.gcdata', 'a', f.clock.ms); m.poll(0); tick(f, 500); put(f, 'gamedata1.gcdata', 'ab', f.clock.ms); m.poll(1000); put(f, 'gamedata1.gcdata', 'abc', f.clock.ms); m.poll(1500); assert.equal(m.poll(2999).status, 'stabilizing'); tick(f, 1); assert.equal(m.poll(3000).status, 'created');
  assert.equal(Core.listBackups(f.opts)[0].manifest.files[0].size, 3);
});
test('snapshot metadata changes during copy abort staging', (t) => {
  const f = fixture(t); put(f, 'life.gcdata', 'original', f.clock.ms); const real = fs.copyFileSync; let once = true; fs.copyFileSync = function (src, dst) { const r = real.apply(fs, arguments); if (once && dst.includes('.partial')) { once = false; fs.appendFileSync(src, '+more'); } return r; };
  let error; try { snap(f); } catch (e) { error = e; } finally { fs.copyFileSync = real; }
  assert.equal(error && error.code, 'E_BUSY'); assert.equal(fs.readdirSync(f.backups).some(n => n.includes('.partial')), false); assert.equal(fs.readFileSync(path.join(f.save, 'life.gcdata'), 'utf8'), 'original+more');
});
test('inspection cache: cold hash once, warm hits skip rehashing, tampering is still detected', (t) => {
  const f = fixture(t); put(f, 'life.gcdata', 'original'); const a = snap(f); const dir = path.join(f.backups, a.id);
  const past = new Date(Date.now() - 60000);
  const age = () => { for (const n of fs.readdirSync(dir)) { const p = path.join(dir, n); if (fs.statSync(p).isFile()) fs.utimesSync(p, past, past); } };
  age(); Core.clearInspectCache();
  const s0 = Core.getCacheStats();
  assert.equal(Core.inspectSnapshot(a.id, f.opts).valid, true);
  const s1 = Core.getCacheStats();
  assert.equal(s1.misses, s0.misses + 1); assert.equal(s1.hits, s0.hits); assert.equal(s1.hashedFiles, s0.hashedFiles + 1);
  for (let i = 0; i < 5; i++) assert.equal(Core.inspectSnapshot(a.id, f.opts).valid, true);
  const s2 = Core.getCacheStats();
  assert.equal(s2.hits, s1.hits + 5); assert.equal(s2.hashedFiles, s1.hashedFiles, 'warm cache hits do not re-hash backup files');
  // Same-size data tampering with a new mtime must bypass the cache and fail.
  fs.writeFileSync(path.join(dir, 'life.gcdata'), 'tampered');
  assert.equal(Core.inspectSnapshot(a.id, f.opts).code, 'E_BACKUP_CORRUPT');
  // Size change is detected even when its mtime is aged to the past.
  fs.writeFileSync(path.join(dir, 'life.gcdata'), 'short'); fs.utimesSync(path.join(dir, 'life.gcdata'), past, past);
  assert.equal(Core.inspectSnapshot(a.id, f.opts).code, 'E_BACKUP_CORRUPT');
  // Restoring the original bytes lets validation recover and re-cache.
  fs.writeFileSync(path.join(dir, 'life.gcdata'), 'original'); age();
  assert.equal(Core.inspectSnapshot(a.id, f.opts).valid, true);
  // Manifest tampering is detected because the manifest is re-read and hashed every time.
  const mf = path.join(dir, 'manifest.json'); const m = JSON.parse(fs.readFileSync(mf, 'utf8'));
  m.files[0].sha256 = '0'.repeat(64); fs.writeFileSync(mf, JSON.stringify(m)); fs.utimesSync(mf, past, past);
  assert.equal(Core.inspectSnapshot(a.id, f.opts).code, 'E_BACKUP_CORRUPT');
});
test('inspection cache: fullVerify bypasses cache and catches same-size tampering with forged mtime', (t) => {
  const f = fixture(t); put(f, 'life.gcdata', 'original'); const a = snap(f); const dir = path.join(f.backups, a.id);
  const file = path.join(dir, 'life.gcdata'); const st = fs.statSync(file);
  const past = new Date(Date.now() - 60000);
  for (const n of fs.readdirSync(dir)) { const p = path.join(dir, n); if (fs.statSync(p).isFile()) fs.utimesSync(p, past, past); }
  Core.clearInspectCache(); Core.listBackups(f.opts);
  const before = Core.getCacheStats();
  Core.listBackups({ ...f.opts, fullVerify: true });
  const after = Core.getCacheStats();
  assert.equal(after.hashedFiles - before.hashedFiles, 1, 'fullVerify re-hashes every declared backup file');
  // Deliberate same-size overwrite with the old mtime restored: the restore/manual-refresh path must still catch it.
  fs.writeFileSync(file, 'tampered'); fs.utimesSync(file, st.atime, st.mtime);
  const checked = Core.listBackups({ ...f.opts, fullVerify: true });
  assert.equal(checked[0].valid, false); assert.equal(checked[0].code, 'E_BACKUP_CORRUPT');
});
test('inspection cache: pruning forgets removed snapshots', (t) => {
  const f = fixture(t); const made = [];
  for (let i = 0; i < 3; i++) { tick(f, 1000); put(f, 'life.gcdata', 'v' + i); made.push(snap(f, 'auto').id); }
  const past = new Date(Date.now() - 60000);
  for (const id of made) for (const n of fs.readdirSync(path.join(f.backups, id))) { const p = path.join(f.backups, id, n); if (fs.statSync(p).isFile()) fs.utimesSync(p, past, past); }
  Core.clearInspectCache(); Core.listBackups(f.opts);
  const before = Core.getCacheStats().entries;
  Core.pruneAuto(f.opts, 1);
  const after = Core.getCacheStats();
  assert.equal(after.entries, before - 2, 'cache entries for pruned snapshots are removed');
  assert.equal(Core.listBackups(f.opts).filter(x => x.valid).length, 1);
});
test('dedupe checks only valid auto snapshots, skipping newer manual/invalid entries', (t) => {
  const f = fixture(t); put(f, 'life.gcdata', 'same'); tick(f, 1000); const a = snap(f, 'auto');
  tick(f, 1000); snap(f, 'manual');
  tick(f, 1000); const dup = Core.createSnapshot('auto', 'dup', f.opts, { dedupe: true });
  assert.equal(dup.duplicate, true); assert.equal(dup.id, a.id, 'dedupe matched the latest valid auto, not the newer manual snapshot');
  // Corrupt the latest auto; a new auto with the same bytes must be created instead of deduped to an invalid entry.
  fs.writeFileSync(path.join(f.backups, a.id, 'life.gcdata'), 'bad!');
  assert.equal(Core.inspectSnapshot(a.id, f.opts).valid, false);
  tick(f, 1000); const fresh = Core.createSnapshot('auto', 'after invalid', f.opts, { dedupe: true });
  assert.notEqual(fresh.duplicate, true); assert.notEqual(fresh.id, a.id); assert.equal(fresh.ok, true);
});
