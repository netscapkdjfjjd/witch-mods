'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawnSync, spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const STAGE = path.join(ROOT, 'release', 'WitchStability');
const POWERSHELL = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(STAGE, 'install-manifest.json'), 'utf8'));
const PAYLOAD = fs.readFileSync(path.join(STAGE, 'mod', 'WitchStability', 'script.js'));
const BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const withBom = (s) => Buffer.concat([BOM, Buffer.isBuffer(s) ? s : Buffer.from(s, 'utf8')]);

function fixture(t, options = {}) {
  const parent = fs.mkdtempSync(path.join(ROOT, '.tmp-installer-'));
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  const game = path.join(parent, 'game');
  fs.mkdirSync(game);
  if (options.pkg !== null) fs.writeFileSync(path.join(game, 'package.json'), Buffer.from(options.pkg ?? JSON.stringify({ name: 'cesghi-Game', version: 'fixture' }), 'utf8'));
  if (options.scriptSize !== 0) fs.writeFileSync(path.join(game, 'script.js'), Buffer.alloc(options.scriptSize ?? 1000001, 0x41));
  if (options.mod !== null && options.mod !== undefined) fs.writeFileSync(path.join(game, 'mod.txt'), options.mod);
  return { parent, game };
}
function stageCopy(t) {
  const parent = fs.mkdtempSync(path.join(ROOT, '.tmp-package-'));
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  const stage = path.join(parent, 'package');
  fs.cpSync(STAGE, stage, { recursive: true });
  return stage;
}
function run(game, script = 'install.ps1', extra = [], stage = STAGE) {
  const r = spawnSync(POWERSHELL, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(stage, script), '-GameRoot', game, ...extra], { encoding: 'buffer', timeout: 30000, windowsHide: true });
  if (r.error) throw r.error;
  // Windows PowerShell may emit its redirected stdout in the legacy OEM code page.
  const decode = (buf) => { const s = buf.toString('utf8'); return s.includes('\uFFFD') ? new TextDecoder('gb18030').decode(buf) : s; };
  const stdout = decode(r.stdout) + (r.stderr.length ? '\n[stderr] ' + decode(r.stderr) : '');
  return { code: r.status, stdout };
}
const install = (game, extra, stage) => run(game, 'install.ps1', extra, stage);
const uninstall = (game, extra, stage) => run(game, 'uninstall.ps1', extra, stage);
const modPath = (game) => path.join(game, 'mod.txt');
const scriptPath = (game) => path.join(game, 'mod', 'WitchStability', 'script.js');
const backupRoot = (game) => path.join(game, 'witch-stability', 'install-backups');
function backupDirs(game) {
  if (!fs.existsSync(backupRoot(game))) return [];
  return fs.readdirSync(backupRoot(game)).sort();
}
function tree(dir) {
  const out = {};
  for (const name of fs.readdirSync(dir, { recursive: true })) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    out[name.replaceAll('\\', '/')] = stat.isFile() ? sha(fs.readFileSync(full)) : 'dir';
  }
  return out;
}
function backupBytes(game) { return fs.readdirSync(backupRoot(game), { recursive: true }).filter((p) => p.endsWith('.bak')).map((p) => [p, fs.readFileSync(path.join(backupRoot(game), p))]); }

test('staged payload matches manifest and source versions', () => {
  assert.ok(PAYLOAD.toString('utf8').split('\n')[0].startsWith('/*! WitchStability v' + MANIFEST.version + ' — standalone, read-only battle observer.'));
  assert.equal(PAYLOAD.length, MANIFEST.bytes);
  assert.equal(sha(PAYLOAD), MANIFEST.sha256);
  for (const name of ['core.js', 'runtime.js']) assert.match(fs.readFileSync(path.join(ROOT, 'src', name), 'utf8'), new RegExp('var VERSION = \'' + MANIFEST.version.replaceAll('.', '\\.') + '\''));
  for (const name of ['install.ps1', 'uninstall.ps1', '双击安装.cmd', '一键卸载.cmd', 'mod\\WitchStability\\script.js']) assert.ok(fs.existsSync(path.join(STAGE, name)), name);
  for (const name of ['install.ps1', 'uninstall.ps1']) assert.deepEqual([...fs.readFileSync(path.join(STAGE, name)).subarray(0, 3)], [...BOM]);
});

test('fresh fake game: install is byte-exact, idempotent, and uninstall returns to no entry', (t) => {
  const { game } = fixture(t);
  const before = tree(game);
  const first = install(game);
  assert.equal(first.code, 0, first.stdout);
  assert.deepEqual(fs.readFileSync(scriptPath(game)), PAYLOAD);
  assert.equal(fs.readFileSync(modPath(game), 'latin1'), 'WitchStability:on\r\n');
  assert.deepEqual(fs.readFileSync(path.join(game, 'script.js')), Buffer.alloc(1000001, 0x41));
  const dirs = backupDirs(game);
  assert.equal(dirs.length, 1);
  const record = JSON.parse(fs.readFileSync(path.join(backupRoot(game), dirs[0], 'record.json'), 'utf8'));
  assert.equal(record.mod, 'WitchStability');
  assert.equal(record.targetVersion, MANIFEST.version);
  assert.equal(record.hadScript, false);
  assert.equal(record.hadModTxt, false);
  assert.equal(record.modTxtChanged, true);
  assert.equal(record.scriptChanged, true);
  assert.equal(record.sourceHash, MANIFEST.sha256);
  assert.deepEqual(backupBytes(game, 'install'), []);
  const installedTree = tree(game);
  const second = install(game);
  assert.equal(second.code, 0, second.stdout);
  assert.deepEqual(tree(game), installedTree);
  assert.equal(backupDirs(game).length, 1);
  const removed = uninstall(game);
  assert.equal(removed.code, 0, removed.stdout);
  assert.equal(fs.existsSync(scriptPath(game)), false);
  assert.equal(fs.existsSync(modPath(game)), false);
  assert.equal(fs.existsSync(path.join(game, 'mod', 'WitchStability')), false);
  assert.deepEqual(fs.readFileSync(path.join(game, 'script.js')), Buffer.alloc(1000001, 0x41));
  const afterInstallDirs = backupDirs(game);
  assert.equal(afterInstallDirs.length, 2, 'install rollback record and uninstall backup are both kept');
  const uninstallDir = afterInstallDirs.find((d) => d !== dirs[0]);
  assert.deepEqual(fs.readFileSync(path.join(backupRoot(game), uninstallDir, 'mod.txt.before-uninstall.bak')), Buffer.from('WitchStability:on\r\n', 'utf8'));
  assert.ok(fs.existsSync(path.join(backupRoot(game), dirs[0], 'record.json')), 'original install record survives');
  assert.deepEqual(fs.readFileSync(path.join(game, 'script.js')), Buffer.alloc(1000001, 0x41));
  const afterRemoval = tree(game);
  const again = uninstall(game);
  assert.equal(again.code, 0, again.stdout);
  assert.deepEqual(tree(game), afterRemoval);
});

test('other Mods, comments, blank lines, BOM and mixed line endings survive install and uninstall byte-for-byte', (t) => {
  const { game } = fixture(t);
  const body = Buffer.from('# 时光手札\r\nWitchQoL:on\r\n\r\nOther:on\nMyWitchStability:on\r\n  # WitchStability:on\r\nFinal:on', 'utf8');
  const original = withBom(body);
  fs.writeFileSync(modPath(game), original);
  const r = install(game);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(fs.readFileSync(modPath(game)), withBom(Buffer.concat([Buffer.from('WitchStability:on\r\n'), body])));
  const firstBackup = backupDirs(game)[0];
  assert.deepEqual(fs.readFileSync(path.join(backupRoot(game), firstBackup, 'mod.txt.before-install.bak')), original);
  assert.equal(fs.existsSync(path.join(backupRoot(game), firstBackup, 'script.js.before-install.bak')), false);
  // A later edit by the player or another installer must not be rolled back by
  // uninstalling our own entry.
  const later = Buffer.from('\n# added later\r\nAnother:on\n', 'utf8');
  const edited = withBom(Buffer.concat([Buffer.from('WitchStability:on\r\n'), body, later]));
  fs.writeFileSync(modPath(game), edited);
  const u = uninstall(game);
  assert.equal(u.code, 0, u.stdout);
  assert.deepEqual(fs.readFileSync(modPath(game)), withBom(Buffer.concat([body, later])));
  const after = backupDirs(game).filter((d) => d !== firstBackup);
  assert.equal(after.length, 1);
  assert.deepEqual(fs.readFileSync(path.join(backupRoot(game), after[0], 'mod.txt.before-uninstall.bak')), edited);
  assert.equal(fs.existsSync(scriptPath(game)), false);
});

test('an existing canonical WitchStability:on is not rewritten, and uninstall removes only that entry', (t) => {
  const { game } = fixture(t);
  const original = withBom('WitchStability:on\r\nWitchQoL:on\nlast-line-no-newline');
  fs.writeFileSync(modPath(game), original);
  const r = install(game);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(fs.readFileSync(modPath(game)), original);
  const dirs = backupDirs(game);
  assert.equal(dirs.length, 1);
  assert.deepEqual(backupBytes(game, 'install'), []);
  const record = JSON.parse(fs.readFileSync(path.join(backupRoot(game), dirs[0], 'record.json'), 'utf8'));
  assert.equal(record.modTxtChanged, false);
  assert.equal(record.scriptChanged, true);
  const u = uninstall(game);
  assert.equal(u.code, 0, u.stdout);
  assert.deepEqual(fs.readFileSync(modPath(game)), withBom('WitchQoL:on\nlast-line-no-newline'));
  assert.equal(fs.existsSync(scriptPath(game)), false);
});

for (const c of [
  { name: 'empty mod.txt', input: Buffer.alloc(0), nl: '\r\n', final: null },
  { name: 'BOM-only mod.txt', input: BOM, nl: '\r\n', final: null },
  { name: 'LF-only file', input: Buffer.from('A:on\nB:off\n'), nl: '\n', final: Buffer.from('A:on\nB:off\n') },
  { name: 'CR-only file', input: Buffer.from('A:on\rB:on'), nl: '\r', final: Buffer.from('A:on\rB:on') },
  { name: 'single line without terminator', input: withBom('QoL:on'), nl: '\r\n', final: withBom('QoL:on') }
]) {
  test('line ending and edge preservation: ' + c.name, (t) => {
    const { game } = fixture(t, { mod: c.input });
    const r = install(game);
    assert.equal(r.code, 0, r.stdout);
    const entry = Buffer.from('WitchStability:on' + c.nl);
    const expectedWithEntry = c.input.subarray(0, 3).equals(BOM) ? withBom(Buffer.concat([entry, c.input.subarray(3)])) : Buffer.concat([entry, c.input]);
    assert.deepEqual(fs.readFileSync(modPath(game)), expectedWithEntry);
    assert.deepEqual(fs.readFileSync(scriptPath(game)), PAYLOAD);
    const u = uninstall(game);
    assert.equal(u.code, 0, u.stdout);
    if (c.final === null) assert.equal(fs.existsSync(modPath(game)), false);
    else assert.deepEqual(fs.readFileSync(modPath(game)), c.final);
    assert.equal(fs.existsSync(scriptPath(game)), false);
  });
}

for (const variant of ['WitchStability:off', '  WitchStability:on', 'WitchStability:on  ', 'WitchStability:on\t', 'WitchStability : on', 'WitchStability:enabled']) {
  test('non-canonical owned entry is refused without any changes: ' + JSON.stringify(variant), (t) => {
    const { game } = fixture(t, { mod: Buffer.from('QoL:on\r\n' + variant + '\r\nOther:on', 'utf8') });
    const before = tree(game);
    const r = install(game);
    assert.notEqual(r.code, 0);
    assert.deepEqual(tree(game), before);
    assert.equal(fs.existsSync(path.join(game, 'witch-stability')), false);
  });
}

test('uninstall removes only canonical own on/off entries and leaves unknown own-looking entries', (t) => {
  const { game } = fixture(t);
  fs.mkdirSync(path.dirname(scriptPath(game)), { recursive: true });
  fs.writeFileSync(scriptPath(game), PAYLOAD);
  const seed = Buffer.from('QoL:on\r\n  WitchStability:off  \r\nWitchStability:on\nWitchStability:enabled\r\n# WitchStability:on\r\nOther:on', 'utf8');
  fs.writeFileSync(modPath(game), seed);
  const u = uninstall(game);
  assert.equal(u.code, 0, u.stdout);
  assert.equal(fs.readFileSync(modPath(game), 'utf8'), 'QoL:on\r\nWitchStability:enabled\r\n# WitchStability:on\r\nOther:on');
  assert.equal(fs.existsSync(scriptPath(game)), false);
  const dirs = backupDirs(game);
  assert.equal(dirs.length, 1);
  assert.deepEqual(fs.readFileSync(path.join(backupRoot(game), dirs[0], 'mod.txt.before-uninstall.bak')), seed);
});

test('uninstall preserves unrelated files in its namespace; explicit purge only removes backups', (t) => {
  const { game } = fixture(t);
  assert.equal(install(game).code, 0);
  fs.writeFileSync(path.join(game, 'mod', 'WitchStability', 'player-note.txt'), 'keep me');
  const u = uninstall(game);
  assert.equal(u.code, 0, u.stdout);
  assert.equal(fs.existsSync(scriptPath(game)), false);
  assert.equal(fs.readFileSync(path.join(game, 'mod', 'WitchStability', 'player-note.txt'), 'utf8'), 'keep me');
  assert.ok(backupDirs(game).length > 0);
  const purge = uninstall(game, ['-PurgeBackups']);
  assert.equal(purge.code, 0, purge.stdout);
  assert.equal(fs.existsSync(path.join(game, 'witch-stability')), false);
  assert.equal(fs.readFileSync(path.join(game, 'mod', 'WitchStability', 'player-note.txt'), 'utf8'), 'keep me');
});

test('wrong game directory, missing original script, or invalid UTF-8 mod.txt are rejected before mutation', async (t) => {
  const cases = [
    { label: 'wrong package name', opts: { pkg: JSON.stringify({ name: 'cesghi-Other' }) } },
    { label: 'missing original script', opts: { scriptSize: 0 } },
    { label: 'invalid UTF-8 entry file', opts: { mod: Buffer.from([0xff, 0xfe, 0x41]) } }
  ];
  for (const c of cases) await t.test(c.label, (st) => {
    const { game } = fixture(st, c.opts);
    const before = tree(game);
    const r = install(game);
    assert.notEqual(r.code, 0);
    assert.deepEqual(tree(game), before);
  });
});

test('tampered staged package fails closed', async (t) => {
  for (const mode of ['payload-byte', 'wrong-version', 'missing-manifest', 'missing-payload']) await t.test(mode, (st) => {
    const { game } = fixture(st);
    const stage = stageCopy(st);
    const manifestPath = path.join(stage, 'install-manifest.json');
    if (mode === 'payload-byte') fs.appendFileSync(path.join(stage, 'mod', 'WitchStability', 'script.js'), '\n// tampered');
    if (mode === 'wrong-version') { const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); m.version = '9.9.9'; fs.writeFileSync(manifestPath, JSON.stringify(m)); }
    if (mode === 'missing-manifest') fs.unlinkSync(manifestPath);
    if (mode === 'missing-payload') fs.unlinkSync(path.join(stage, 'mod', 'WitchStability', 'script.js'));
    const before = tree(game);
    const r = install(game, [], stage);
    assert.notEqual(r.code, 0);
    assert.deepEqual(tree(game), before);
  });
});

test('batch wrappers run install and uninstall on a fake game and propagate failure exit codes', (t) => {
  const { parent, game } = fixture(t);
  const env = { ...process.env, WITCHSTABILITY_NO_PAUSE: '1' };
  // Run a copy of the complete package so both CMD wrappers find their sibling PS1 scripts.
  const commands = path.join(parent, 'package');
  fs.cpSync(STAGE, commands, { recursive: true });
  const installCmd = path.join(commands, '双击安装.cmd');
  const uninstallCmd = path.join(commands, '一键卸载.cmd');
  const call = (cmd, target) => spawnSync('cmd.exe', ['/d', '/c', 'call', cmd, target], { encoding: 'buffer', env, windowsHide: true, timeout: 30000 });
  const a = call(installCmd, game);
  assert.equal(a.status, 0, a.stdout.toString('utf8'));
  assert.deepEqual(fs.readFileSync(scriptPath(game)), PAYLOAD);
  assert.deepEqual(fs.readFileSync(modPath(game), 'latin1'), 'WitchStability:on\r\n');
  const b = call(uninstallCmd, game);
  assert.equal(b.status, 0, b.stdout.toString('utf8'));
  assert.equal(fs.existsSync(scriptPath(game)), false);
  assert.equal(fs.existsSync(modPath(game)), false);
  // Wrapper must not report success if the PowerShell script fails.
  const wrong = path.join(parent, 'not-a-game');
  fs.mkdirSync(wrong);
  assert.notEqual(call(installCmd, wrong).status, 0);
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
test('running executable from game directory blocks both replace and remove paths', { skip: process.platform !== 'win32' }, async (t) => {
  const { game } = fixture(t);
  assert.equal(install(game).code, 0);
  const installed = tree(game);
  const systemPing = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'PING.EXE');
  const dummy = path.join(game, 'stability-fixture-only.exe');
  fs.copyFileSync(systemPing, dummy);
  const child = spawn(dummy, ['-n', '20', '127.0.0.1'], { cwd: game, stdio: 'ignore', windowsHide: true });
  t.after(() => { try { child.kill(); } catch { } });
  let ready = false;
  for (let i = 0; i < 30 && !ready; i++) {
    await sleep(100);
    if (child.exitCode === null) ready = fs.existsSync(dummy);
  }
  assert.equal(child.exitCode, null, 'harmless fixture process should stay alive');
  const whileRunning = tree(game);
  assert.notEqual(install(game).code, 0, 'even an otherwise idempotent install must refuse while a same-directory executable runs');
  assert.deepEqual(tree(game), whileRunning, 'no writes while fixture process runs');
  const u = uninstall(game);
  assert.notEqual(u.code, 0, 'uninstall must refuse while fixture process is running');
  assert.equal(fs.existsSync(scriptPath(game)), true);
  assert.equal(fs.readFileSync(modPath(game), 'latin1'), 'WitchStability:on\r\n');
  child.kill();
  await new Promise((resolve) => { if (child.exitCode !== null) resolve(); else child.once('exit', resolve); });
  fs.unlinkSync(dummy);
  const afterExit = uninstall(game);
  assert.equal(afterExit.code, 0, afterExit.stdout);
  assert.equal(fs.existsSync(scriptPath(game)), false);
});
