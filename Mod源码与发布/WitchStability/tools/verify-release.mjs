// Release-level check: unpack the actual ZIP with Windows PowerShell, verify
// every published checksum, then install/uninstall through its CMD wrappers
// in a synthetic game directory created inside this project. Never touches G.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..');
const version = '0.2.0';
const release = path.join(root, 'release');
const stage = path.join(release, 'WitchStability');
const zip = path.join(release, `WitchStability-v${version}.zip`);
const verifyRoot = path.join(root, '.release-verify');
const unpack = path.join(verifyRoot, 'unpacked');
const game = path.join(verifyRoot, 'fake-game');
const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const lines = [];
const log = (s) => { lines.push(s); console.log(s); };
function assert(ok, message) { if (!ok) throw new Error(message); }
function walk(dir, prefix = '') {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? prefix + '/' + e.name : e.name;
    if (e.isDirectory()) out.push(...walk(path.join(dir, e.name), rel));
    else out.push(rel);
  }
  return out.sort();
}
assert(fs.existsSync(zip), 'ZIP is missing: ' + zip);
assert(path.dirname(verifyRoot) === root && path.basename(verifyRoot) === '.release-verify', 'Unsafe verification path');
fs.rmSync(verifyRoot, { recursive: true, force: true });
fs.mkdirSync(verifyRoot, { recursive: true });
const zipBytes = fs.readFileSync(zip);
log(`Archive: release/WitchStability-v${version}.zip`);
log(`Archive bytes: ${zipBytes.length}`);
log(`Archive SHA-256: ${sha(zipBytes)}`);
const r = spawnSync(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${unpack}' -Force`], { encoding: 'utf8', windowsHide: true, timeout: 30000 });
assert(r.status === 0 && !r.error, 'Expand-Archive failed: ' + (r.error?.message || r.stderr));
const dist = path.join(unpack, 'WitchStability');
assert(fs.existsSync(dist), 'ZIP must contain top-level WitchStability directory');
const expectedFiles = ['SHA256SUMS.txt', 'install-manifest.json', 'install.ps1', 'mod/WitchStability/script.js', 'uninstall.ps1', '一键卸载.cmd', '双击安装.cmd', '只读审计.md', '安装与回滚.md'];
const actualFiles = walk(dist);
assert(JSON.stringify(actualFiles) === JSON.stringify(expectedFiles.sort()), 'ZIP has unexpected file set: ' + JSON.stringify(actualFiles));
log(`Extracted file-set check: ${actualFiles.length} files`);
const sums = fs.readFileSync(path.join(dist, 'SHA256SUMS.txt'), 'utf8');
assert(!sums.includes('\uFFFD'), 'Checksum file is not clean UTF-8');
let verified = 0;
for (const line of sums.trimEnd().split('\n')) {
  const m = /^([0-9a-f]{64})  (.+)$/.exec(line);
  assert(m, 'Bad checksum line');
  assert(!m[2].includes('..') && !path.isAbsolute(m[2]), 'Unsafe checksum path');
  const bytes = fs.readFileSync(path.join(dist, m[2]));
  assert(sha(bytes) === m[1], 'Checksum mismatch: ' + m[2]);
  log(`SHA-256 OK  ${m[1]}  ${m[2]}`);
  verified++;
}
assert(verified === expectedFiles.length - 1, 'Every non-checksum file must be covered');
const manifest = JSON.parse(fs.readFileSync(path.join(dist, 'install-manifest.json'), 'utf8'));
const payload = fs.readFileSync(path.join(dist, 'mod/WitchStability/script.js'));
assert(manifest.schema === 'witch-stability.package/1' && manifest.name === 'WitchStability' && manifest.version === version, 'Unexpected release identity');
assert(manifest.sha256 === sha(payload) && manifest.bytes === payload.length && manifest.entry === 'WitchStability:on', 'Manifest does not describe extracted payload');
assert(manifest.runtimeWritesToDisk === false && manifest.nativeGettersObserved === true && manifest.automaticRecovery === false, 'Unexpected runtime declarations');
assert(payload.equals(fs.readFileSync(path.join(root, 'release/mod/WitchStability/script.js'))), 'ZIP payload differs from built release');
for (const name of ['install.ps1', 'uninstall.ps1']) assert(fs.readFileSync(path.join(dist, name)).subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), 'PS1 lacks UTF-8 BOM: ' + name);
for (const name of ['SHA256SUMS.txt', '只读审计.md', '安装与回滚.md']) {
  const s = fs.readFileSync(path.join(dist, name), 'utf8');
  assert(!s.includes('\uFFFD'), 'Unexpected replacement character in ' + name);
}
log('Manifest, extracted payload hash, docs UTF-8 and PS1 BOM: OK');
fs.mkdirSync(game, { recursive: true });
fs.writeFileSync(path.join(game, 'package.json'), JSON.stringify({ name: 'cesghi-Game', version: 'fixture-only' }));
const originalScript = Buffer.alloc(1000001, 0x41);
fs.writeFileSync(path.join(game, 'script.js'), originalScript);
const originalMod = Buffer.from('# fixture comment\r\nOtherFixture:on\r\n\r\n', 'utf8');
fs.writeFileSync(path.join(game, 'mod.txt'), originalMod);
const runCmd = (name) => spawnSync('cmd.exe', ['/d', '/c', 'call', path.join(dist, name), game], { encoding: 'buffer', env: { ...process.env, WITCHSTABILITY_NO_PAUSE: '1' }, windowsHide: true, timeout: 30000 });
const installed = runCmd('双击安装.cmd');
assert(!installed.error && installed.status === 0, 'Extracted install CMD failed: ' + (installed.error?.message || installed.status));
const target = path.join(game, 'mod/WitchStability/script.js');
assert(fs.readFileSync(target).equals(payload), 'Installed payload differs');
assert(fs.readFileSync(path.join(game, 'mod.txt')).equals(Buffer.concat([Buffer.from('WitchStability:on\r\n'), originalMod])), 'Install did not preserve original mod.txt bytes');
assert(fs.readFileSync(path.join(game, 'script.js')).equals(originalScript), 'Original script was modified');
const backups = path.join(game, 'witch-stability/install-backups');
assert(fs.readdirSync(backups).length === 1, 'Expected one pre-install backup');
log('Extracted 双击安装.cmd on synthetic game: exit 0, payload exact, other Mod bytes preserved, original script untouched');
const removed = runCmd('一键卸载.cmd');
assert(!removed.error && removed.status === 0, 'Extracted uninstall CMD failed: ' + (removed.error?.message || removed.status));
assert(!fs.existsSync(target) && !fs.existsSync(path.join(game, 'mod/WitchStability')), 'Own payload/mod directory was not removed');
assert(fs.readFileSync(path.join(game, 'mod.txt')).equals(originalMod), 'Uninstall did not restore original mod.txt bytes');
assert(fs.readFileSync(path.join(game, 'script.js')).equals(originalScript), 'Original script was modified by uninstall');
assert(fs.readdirSync(backups).length === 2, 'Install/uninstall backups must both be retained by default');
log('Extracted 一键卸载.cmd on synthetic game: exit 0, own entry and payload removed, other Mod bytes preserved, both backups retained');
const wrong = path.join(verifyRoot, 'not-a-game');
fs.mkdirSync(wrong);
const refused = spawnSync('cmd.exe', ['/d', '/c', 'call', path.join(dist, '双击安装.cmd'), wrong], { encoding: 'buffer', env: { ...process.env, WITCHSTABILITY_NO_PAUSE: '1' }, windowsHide: true, timeout: 30000 });
assert(!refused.error && refused.status !== 0, 'Invalid target must fail');
assert(fs.existsSync(wrong) && fs.readdirSync(wrong).length === 0, 'Invalid target must not be modified');
log('Extracted 双击安装.cmd on non-game directory: refused with nonzero exit, no files written');
log('Release verification: PASS (synthetic game only; real game not tested)');
fs.writeFileSync(path.join(root, 'docs', 'RELEASE-RESULTS.txt'), lines.join('\n') + '\n', 'utf8');
fs.rmSync(verifyRoot, { recursive: true, force: true });
console.log('Wrote docs/RELEASE-RESULTS.txt; removed .release-verify');
