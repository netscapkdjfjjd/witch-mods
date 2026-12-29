'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const rootDir = path.join(__dirname, '..');
const release = path.join(rootDir, 'release');
const info = JSON.parse(fs.readFileSync(path.join(release, 'release-info.json'), 'utf8'));
const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
function sha(b) { return crypto.createHash('sha256').update(b).digest('hex'); }
function run(script, gameRoot, dir) { return spawnSync(ps, ['-NoLogo','-NoProfile','-ExecutionPolicy','Bypass','-File', path.join(dir || release, script), '-GameRoot', gameRoot], { encoding: 'utf8', windowsHide: true, timeout: 20000 }); }
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(rootDir, 'tests', '.installer-'));
  t.after(function () { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); });
  const root = path.join(dir, 'fixture-game'); // deliberately not a real game folder
  // Mirror only the layout observed read-only in the real game: packaged UI artwork and fonts, not archive-only UI JSON.
  fs.mkdirSync(path.join(root, 'asset', 'image', 'UI'), { recursive: true });
  fs.mkdirSync(path.join(root, 'asset', 'font'), { recursive: true });
  fs.mkdirSync(path.join(root, 'asset', 'json'), { recursive: true });
  fs.mkdirSync(path.join(root, 'mod'), { recursive: true });
  fs.writeFileSync(path.join(root, 'asset', 'json', 'startup.json'), '{}');
  fs.writeFileSync(path.join(root, 'asset', 'image', 'UI', 'status.png'), Buffer.from([137, 80, 78, 71]));
  fs.writeFileSync(path.join(root, 'asset', 'font', 'title.ttf'), Buffer.from([0, 1, 0, 0]));
  fs.writeFileSync(path.join(root, 'asset', 'unrelated.bin'), Buffer.from([0, 1, 2, 255]));
  fs.writeFileSync(path.join(root, 'mod.txt'), Buffer.alloc(0));
  return { dir: dir, root: root, modTxt: path.join(root, 'mod.txt'), target: path.join(root, 'mod', 'WitchReadability') };
}
function tree(folder) {
  if (!fs.existsSync(folder)) return {};
  const out = {};
  (function walk(rel) {
    for (const ent of fs.readdirSync(path.join(folder, rel), { withFileTypes: true })) {
      const r = path.join(rel, ent.name);
      if (ent.isDirectory()) { out[r + '/'] = 'dir'; walk(r); }
      else out[r] = sha(fs.readFileSync(path.join(folder, r)));
    }
  }(''));
  return out;
}
// Mirrors the disabled-mod and enabled-entry rules visible in the game's runtime loader.
function nativeLoadList(buf) {
  const lines = buf.toString('utf8').replace(/\r/g, '').split(/\n/);
  return lines.map(function(line){ let p; if(line.includes('|'))p=line.split('|'); else if(line.includes('/'))p=line.split('/'); else if(line.includes(':'))p=line.split(':'); else p=[line]; return p; }).filter(function(p){return p.join('') !== '';});
}
function expectOk(r) { assert.equal(r.status, 0, 'stdout=' + r.stdout + '\nstderr=' + r.stderr); return r.stdout; }
function expectFail(r, marker) { assert.notEqual(r.status, 0, 'should fail: ' + r.stdout); assert.match((r.stderr + r.stdout).replace(/\s+/g, ''), new RegExp(marker)); }

test('fresh install: survives native parsing, preserves unrelated files, and exact rollback is idempotent', function (t) {
  const f = fixture(t), otherBefore = tree(path.join(f.root, 'mod', 'OtherMod'));
  assert.deepEqual(otherBefore, {});
  fs.mkdirSync(path.join(f.root, 'mod', 'OtherMod'));
  fs.writeFileSync(path.join(f.root, 'mod', 'OtherMod', 'script.js'), '// other mod stays byte-identical\n');
  const original = Buffer.from('WitchPace:on\r\nWitchQoL:off\r\n# a comment\r\nOtherMod|on\r\nNoFinalNewline:off', 'utf8');
  fs.writeFileSync(f.modTxt, original);
  const othersBefore = tree(path.join(f.root, 'mod', 'OtherMod'));
  const assetBefore = tree(path.join(f.root, 'asset'));
  const out = expectOk(run('install.ps1', f.root));
  const installed = fs.readFileSync(f.modTxt);
  assert.ok(installed.equals(Buffer.concat([Buffer.from('WitchReadability:on\r\n'), original])));
  assert.equal(nativeLoadList(installed)[0][0], 'WitchReadability');
  assert.equal(nativeLoadList(installed)[0][1], 'on');
  assert.deepEqual(nativeLoadList(installed).slice(1), nativeLoadList(original));
  assert.equal(sha(fs.readFileSync(path.join(f.target, 'script.js'))), info.sha256);
  assert.deepEqual(tree(path.join(f.root, 'mod', 'OtherMod')), othersBefore);
  assert.deepEqual(tree(path.join(f.root, 'asset')), assetBefore);
  assert.equal(out.includes('INSTALLED'), true);
  const state = JSON.parse(fs.readFileSync(path.join(f.target, '.rollback', 'state.json'), 'utf8'));
  assert.equal(state.originalModExisted, false);
  assert.ok(fs.readFileSync(path.join(f.target, '.rollback', 'original-mod.txt')).equals(original));
  const modTxtAfterInstall = fs.readFileSync(f.modTxt);
  assert.match(expectOk(run('install.ps1', f.root)), /ALREADY_INSTALLED/);
  assert.ok(fs.readFileSync(f.modTxt).equals(modTxtAfterInstall), 'second install is read-only');
  expectOk(run('uninstall.ps1', f.root));
  assert.ok(fs.readFileSync(f.modTxt).equals(original), 'original bytes restored exactly');
  assert.equal(fs.existsSync(f.target), false);
  assert.deepEqual(tree(path.join(f.root, 'mod', 'OtherMod')), othersBefore);
  assert.deepEqual(tree(path.join(f.root, 'asset')), assetBefore);
  assert.match(expectOk(run('uninstall.ps1', f.root)), /NOTHING_TO_ROLLBACK/);
  assert.ok(fs.readFileSync(f.modTxt).equals(original));
});

test('upgrade-shaped install backs up prior same-name files and restores them exactly', function (t) {
  const f = fixture(t);
  fs.mkdirSync(path.join(f.target, 'assets', 'nested'), { recursive: true });
  fs.writeFileSync(path.join(f.target, 'script.js'), '// previous locally-managed revision\n');
  fs.writeFileSync(path.join(f.target, 'assets', 'nested', 'keep.txt'), 'previous file');
  const original = Buffer.from('WitchReadability:off\nOtherA:on\nWitchReadability/off\nOtherB:off\n', 'utf8');
  fs.writeFileSync(f.modTxt, original);
  expectOk(run('install.ps1', f.root));
  assert.equal(fs.readFileSync(f.modTxt, 'utf8'), 'WitchReadability:on\nOtherA:on\nOtherB:off\n');
  const state = JSON.parse(fs.readFileSync(path.join(f.target, '.rollback', 'state.json'), 'utf8'));
  assert.equal(state.originalModExisted, true);
  assert.equal(fs.readFileSync(path.join(f.target, '.rollback', 'original-mod', 'assets', 'nested', 'keep.txt'), 'utf8'), 'previous file');
  expectOk(run('uninstall.ps1', f.root));
  assert.ok(fs.readFileSync(f.modTxt).equals(original));
  assert.equal(fs.readFileSync(path.join(f.target, 'script.js'), 'utf8'), '// previous locally-managed revision\n');
  assert.equal(fs.readFileSync(path.join(f.target, 'assets', 'nested', 'keep.txt'), 'utf8'), 'previous file');
  assert.equal(fs.existsSync(path.join(f.target, '.rollback')), false);
});

test('rollback after other tools edit mod.txt is surgical and keeps their new entries', function (t) {
  const f = fixture(t);
  fs.mkdirSync(path.join(f.root, 'mod', 'NewTool'));
  fs.writeFileSync(path.join(f.root, 'mod', 'NewTool', 'script.js'), '// installed later\n');
  const original = Buffer.from('WitchPace:on\n', 'utf8');
  fs.writeFileSync(f.modTxt, original);
  expectOk(run('install.ps1', f.root));
  // Another tool disables Pace and appends two entries, with mixed endings and no final newline.
  const changed = Buffer.from('WitchReadability:off\r\nWitchPace:off\nNewTool/on\nSecond|off', 'utf8');
  fs.writeFileSync(f.modTxt, changed);
  expectOk(run('uninstall.ps1', f.root));
  assert.equal(fs.readFileSync(f.modTxt, 'utf8'), 'WitchPace:off\nNewTool/on\nSecond|off');
  assert.equal(fs.existsSync(f.target), false);
  assert.equal(fs.readFileSync(path.join(f.root, 'mod', 'NewTool', 'script.js'), 'utf8'), '// installed later\n');
  const parsed = nativeLoadList(fs.readFileSync(f.modTxt));
  assert.equal(parsed.some(function (p) { return p[0] === 'WitchReadability'; }), false);
  assert.equal(parsed.find(function (p) { return p[0] === 'NewTool'; })[1], 'on');
});

test('checksum rejection, wrong-root refusal, and foreign-script rollback refusal do not write', function (t) {
  const f = fixture(t);
  const original = Buffer.from('OtherMod:on\n', 'utf8');
  fs.writeFileSync(f.modTxt, original);
  const releaseCopy = path.join(f.dir, 'release-copy');
  fs.cpSync(release, releaseCopy, { recursive: true });
  fs.appendFileSync(path.join(releaseCopy, 'script.js'), '\n// tampered');
  expectFail(run('install.ps1', f.root, releaseCopy), 'RELEASE_CHECKSUM_MISMATCH');
  assert.ok(fs.readFileSync(f.modTxt).equals(original)); assert.equal(fs.existsSync(f.target), false);
  const bad = path.join(f.dir, 'not-a-game'); fs.mkdirSync(bad);
  expectFail(run('install.ps1', bad), 'NOT_EXPECTED_GAME_LAYOUT');
  assert.deepEqual(fs.readdirSync(bad), []);
  expectOk(run('install.ps1', f.root));
  const installedTxt = fs.readFileSync(f.modTxt);
  fs.writeFileSync(path.join(f.target, 'script.js'), '// someone else replaced this file\n');
  expectFail(run('uninstall.ps1', f.root), 'FOREIGN_SCRIPT');
  assert.ok(fs.readFileSync(f.modTxt).equals(installedTxt), 'refusal leaves mod.txt alone');
  assert.equal(fs.readFileSync(path.join(f.target, 'script.js'), 'utf8'), '// someone else replaced this file\n');
  assert.ok(fs.existsSync(path.join(f.target, '.rollback', 'original-mod.txt')), 'evidence/backup retained');
  fs.copyFileSync(path.join(release, 'script.js'), path.join(f.target, 'script.js'));
  expectOk(run('uninstall.ps1', f.root));
  assert.ok(fs.readFileSync(f.modTxt).equals(original));
});

test('double-click cmd wrappers dispatch to Windows PowerShell and roll back independently', function (t) {
  const f = fixture(t);
  const original = Buffer.from('SomeMod:on\n', 'utf8'); fs.writeFileSync(f.modTxt, original);
  function cmd(script) { return spawnSync('"' + path.join(release, script) + '" -GameRoot "' + f.root + '"', { encoding: 'utf8', windowsHide: true, timeout: 20000, shell: true }); }
  const i = cmd('install.cmd'); assert.equal(i.status, 0, i.stdout + i.stderr); assert.match(i.stdout, /INSTALLED/);
  assert.equal(sha(fs.readFileSync(path.join(f.target, 'script.js'))), info.sha256);
  const u = cmd('uninstall.cmd'); assert.equal(u.status, 0, u.stdout + u.stderr); assert.match(u.stdout, /ROLLED_BACK/);
  assert.ok(fs.readFileSync(f.modTxt).equals(original)); assert.equal(fs.existsSync(f.target), false);
});
