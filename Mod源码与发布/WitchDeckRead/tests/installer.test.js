'use strict';
const { test, after } = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), release = path.join(root, 'release/DeckRead');
const sandbox = path.join(root, '.tmp-installer-tests');
fs.rmSync(sandbox, { recursive: true, force: true }); fs.mkdirSync(sandbox, { recursive: true });
after(() => fs.rmSync(sandbox, { recursive: true, force: true }));
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const payload = fs.readFileSync(path.join(release, 'mod/DeckRead/script.js'));
const payloadSha = sha(payload);
const originalRootScript = 'ORIGINAL-GAME-ROOT-SCRIPT — installer must never edit this';
const originalMod = Buffer.from('Other:on\r\n\r\nDeckReadOther:on\r\nOtherOff|off\r\nOtherSlash/on\r\n', 'utf8');
let sequence = 0;
function fixture(options = {}) {
  const dir = path.join(sandbox, '魔女 沙盒 ' + (++sequence)); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'script.js'), originalRootScript); fs.writeFileSync(path.join(dir, 'package.json'), '{}');
  if (options.mod !== null) fs.writeFileSync(path.join(dir, 'mod.txt'), options.mod === undefined ? originalMod : options.mod);
  if (options.installedScript !== undefined) { fs.mkdirSync(path.join(dir, 'mod/DeckRead'), { recursive: true }); fs.writeFileSync(path.join(dir, 'mod/DeckRead/script.js'), options.installedScript); }
  return dir;
}
function ps(script, dir, args = [], extraEnv = {}) {
  const argv = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(release, script)];
  if (dir !== null) argv.push('-GameRoot', dir); argv.push(...args);
  const r = spawnSync('powershell.exe', argv, { encoding: 'utf8', windowsHide: true, timeout: 20000, env: { ...process.env, ...extraEnv } });
  const out = (r.stdout || '').replace(/^\uFEFF/, '').trim(), err = (r.stderr || '').trim();
  return { code: r.status, out, err, json: out ? JSON.parse(out) : null };
}
const backup = dir => path.join(dir, 'mod/.DeckRead-installer/last-operation');
const target = dir => path.join(dir, 'mod/DeckRead/script.js');
const read = p => fs.readFileSync(p);
const exists = p => fs.existsSync(p);

test('install is idempotent, preserves all unrelated entries, and one-step rollback restores exact original bytes', () => {
  const dir = fixture();
  let r = ps('Install-DeckRead.ps1', dir, ['-DryRun']);
  assert.equal(r.code, 0, r.err); assert.equal(r.json.status, 'would-install'); assert.deepEqual(r.json.changed, ['mod.txt', 'mod/DeckRead/script.js']);
  assert.deepEqual(read(path.join(dir, 'mod.txt')), originalMod); assert.equal(exists(target(dir)), false); assert.equal(exists(backup(dir)), false);
  r = ps('Install-DeckRead.ps1', dir); assert.equal(r.code, 0, r.err);
  assert.equal(r.json.status, 'installed'); assert.equal(r.json.scriptSha256, payloadSha); assert.equal(r.json.keptOtherEntries, 4); assert.equal(r.json.rollbackAvailable, true);
  assert.equal(fs.readFileSync(path.join(dir, 'mod.txt'), 'utf8'), 'DeckRead:on\nOther:on\nDeckReadOther:on\nOtherOff|off\nOtherSlash/on\n');
  assert.deepEqual(read(target(dir)), payload); assert.equal(fs.readFileSync(path.join(dir, 'script.js'), 'utf8'), originalRootScript);
  const manifest = JSON.parse(fs.readFileSync(path.join(backup(dir), 'manifest.json'), 'utf8'));
  assert.equal(manifest.completed, true); assert.equal(manifest.action, 'install'); assert.equal(manifest.before.ModTxtSha, sha(originalMod)); assert.equal(manifest.after.ScriptSha, payloadSha);
  assert.deepEqual(read(path.join(backup(dir), 'mod.txt.before')), originalMod); assert.equal(exists(path.join(backup(dir), 'script.js.before')), false);
  const manifestBytes = read(path.join(backup(dir), 'manifest.json'));
  r = ps('Install-DeckRead.ps1', dir); assert.equal(r.code, 0, r.err); assert.equal(r.json.status, 'already-installed'); assert.deepEqual(r.json.changed, []);
  assert.deepEqual(read(path.join(backup(dir), 'manifest.json')), manifestBytes, 'repeat install keeps the original rollback snapshot untouched');
  r = ps('Rollback-DeckRead.ps1', dir, ['-DryRun']); assert.equal(r.code, 0, r.err); assert.equal(r.json.status, 'would-rollback'); assert.equal(r.json.restoreModTxt, true); assert.equal(r.json.restoreInstalledScript, false);
  assert.deepEqual(read(target(dir)), payload); assert.deepEqual(read(path.join(backup(dir), 'manifest.json')), manifestBytes);
  r = ps('Rollback-DeckRead.ps1', dir); assert.equal(r.code, 0, r.err); assert.equal(r.json.status, 'rolled-back'); assert.equal(r.json.undidAction, 'install'); assert.equal(r.json.deckReadInstalled, false);
  assert.deepEqual(read(path.join(dir, 'mod.txt')), originalMod, 'raw CRLF and blank lines are restored byte-for-byte');
  assert.equal(exists(target(dir)), false); assert.equal(exists(path.join(dir, 'mod/DeckRead')), false); assert.equal(exists(path.join(dir, 'mod/.DeckRead-installer')), false);
  assert.equal(fs.readFileSync(path.join(dir, 'script.js'), 'utf8'), originalRootScript);
  r = ps('Rollback-DeckRead.ps1', dir); assert.notEqual(r.code, 0); assert.match(r.err, /No DeckRead rollback snapshot/); assert.equal(r.json, null);
});

test('uninstall removes only DeckRead, leaves other mods, keeps undo until optional backup purge', () => {
  const dir = fixture();
  assert.equal(ps('Install-DeckRead.ps1', dir).json.status, 'installed');
  let r = ps('Uninstall-DeckRead.ps1', dir, ['-DryRun']); assert.equal(r.code, 0, r.err); assert.equal(r.json.status, 'would-uninstall'); assert.equal(r.json.keptOtherEntries, 4); assert.equal(r.json.removeEmptyModTxt, false);
  assert.deepEqual(read(target(dir)), payload); assert.equal(exists(backup(dir)), true);
  r = ps('Uninstall-DeckRead.ps1', dir); assert.equal(r.code, 0, r.err); assert.equal(r.json.status, 'uninstalled'); assert.equal(r.json.rollbackAvailable, true);
  assert.equal(fs.readFileSync(path.join(dir, 'mod.txt'), 'utf8'), 'Other:on\nDeckReadOther:on\nOtherOff|off\nOtherSlash/on\n');
  assert.equal(exists(target(dir)), false); assert.equal(exists(path.join(dir, 'mod/DeckRead')), false); assert.equal(fs.readFileSync(path.join(dir, 'script.js'), 'utf8'), originalRootScript);
  const manifest = JSON.parse(fs.readFileSync(path.join(backup(dir), 'manifest.json'), 'utf8')); assert.equal(manifest.action, 'uninstall'); assert.deepEqual(read(path.join(backup(dir), 'script.js.before')), payload);
  r = ps('Uninstall-DeckRead.ps1', dir); assert.equal(r.code, 0, r.err); assert.equal(r.json.status, 'already-uninstalled');
  r = ps('Rollback-DeckRead.ps1', dir); assert.equal(r.code, 0, r.err); assert.equal(r.json.undidAction, 'uninstall'); assert.equal(r.json.deckReadInstalled, true); assert.deepEqual(read(target(dir)), payload); assert.equal(fs.readFileSync(path.join(dir, 'mod.txt'), 'utf8'), 'DeckRead:on\nOther:on\nDeckReadOther:on\nOtherOff|off\nOtherSlash/on\n'); assert.equal(exists(backup(dir)), false);
  r = ps('Uninstall-DeckRead.ps1', dir, ['-PurgeBackup']); assert.equal(r.code, 0, r.err); assert.equal(r.json.status, 'uninstalled'); assert.equal(r.json.backupPurged, true); assert.equal(r.json.rollbackAvailable, false); assert.equal(exists(path.join(dir, 'mod/.DeckRead-installer')), false);
  r = ps('Rollback-DeckRead.ps1', dir); assert.notEqual(r.code, 0); assert.match(r.err, /No DeckRead rollback snapshot/);
});

test('uninstall without other entries removes empty mod.txt; rollback restores it', () => {
  const dir = fixture({ mod: null });
  let r = ps('Install-DeckRead.ps1', dir); assert.equal(r.code, 0, r.err); assert.equal(r.json.status, 'installed');
  assert.equal(fs.readFileSync(path.join(dir, 'mod.txt'), 'utf8'), 'DeckRead:on\n');
  r = ps('Uninstall-DeckRead.ps1', dir); assert.equal(r.code, 0, r.err); assert.equal(r.json.removeEmptyModTxt, true); assert.equal(exists(path.join(dir, 'mod.txt')), false);
  r = ps('Rollback-DeckRead.ps1', dir); assert.equal(r.code, 0, r.err); assert.equal(r.json.restoredModTxt, true); assert.equal(fs.readFileSync(path.join(dir, 'mod.txt'), 'utf8'), 'DeckRead:on\n');
});

test('install snapshots a previous DeckRead version and rollback restores it rather than pretending upgrades are reversible automatically', () => {
  const oldMod = Buffer.from('DeckRead:off\r\nOther:on\r\n', 'utf8'), oldScript = 'OLDER-DECKREAD-VERSION';
  const dir = fixture({ mod: oldMod, installedScript: oldScript });
  let r = ps('Install-DeckRead.ps1', dir); assert.equal(r.code, 0, r.err); assert.equal(r.json.status, 'installed');
  assert.equal(fs.readFileSync(path.join(dir, 'mod.txt'), 'utf8'), 'DeckRead:on\nOther:on\n'); assert.deepEqual(read(target(dir)), payload);
  r = ps('Rollback-DeckRead.ps1', dir); assert.equal(r.code, 0, r.err); assert.equal(r.json.undidAction, 'install');
  assert.deepEqual(read(path.join(dir, 'mod.txt')), oldMod); assert.equal(fs.readFileSync(target(dir), 'utf8'), oldScript); assert.equal(fs.readFileSync(path.join(dir, 'script.js'), 'utf8'), originalRootScript);
});

test('rollback refuses to overwrite edits made after the recorded operation', () => {
  const dir = fixture(); assert.equal(ps('Install-DeckRead.ps1', dir).json.status, 'installed');
  const late = Buffer.from('DeckRead:on\nOther:on\nLateAdded:on\n', 'utf8'); fs.writeFileSync(path.join(dir, 'mod.txt'), late);
  let r = ps('Rollback-DeckRead.ps1', dir); assert.notEqual(r.code, 0); assert.match(r.err, /changed after the recorded operation/);
  assert.deepEqual(read(path.join(dir, 'mod.txt')), late); assert.deepEqual(read(target(dir)), payload); assert.equal(exists(path.join(backup(dir), 'manifest.json')), true);
  fs.writeFileSync(target(dir), 'TAMPERED-SCRIPT');
  r = ps('Rollback-DeckRead.ps1', dir); assert.notEqual(r.code, 0); assert.match(r.err, /changed after the recorded operation/);
  assert.equal(fs.readFileSync(target(dir), 'utf8'), 'TAMPERED-SCRIPT');
});

test('invalid roots and non-UTF8 mod.txt are refused without writing', () => {
  const missing = path.join(sandbox, 'not-a-game'); fs.mkdirSync(missing);
  let r = ps('Install-DeckRead.ps1', missing); assert.notEqual(r.code, 0); assert.match(r.err, /Not a game root/); assert.deepEqual(fs.readdirSync(missing), []);
  const dir = fixture({ mod: Buffer.from([0x4f,0x74,0x68,0x65,0x72,0x3a,0x6f,0x6e,0x0a,0xff,0xfe]) }); const modBytes = read(path.join(dir, 'mod.txt'));
  r = ps('Install-DeckRead.ps1', dir); assert.notEqual(r.code, 0); assert.match(r.err, /not valid UTF-8/); assert.deepEqual(read(path.join(dir, 'mod.txt')), modBytes); assert.equal(exists(target(dir)), false); assert.equal(exists(backup(dir)), false);
  assert.equal(fs.readFileSync(path.join(dir, 'script.js'), 'utf8'), originalRootScript);
});

test('environment root override works with spaces and non-ASCII paths; dry-run leaves it untouched', () => {
  const dir = fixture(); let r = ps('Install-DeckRead.ps1', null, ['-DryRun'], { WITCHDECKREAD_GAME_ROOT: dir }); assert.equal(r.code, 0, r.err); assert.equal(r.json.status, 'would-install'); assert.equal(r.json.root, dir);
  assert.deepEqual(read(path.join(dir, 'mod.txt')), originalMod); assert.equal(exists(target(dir)), false);
});
