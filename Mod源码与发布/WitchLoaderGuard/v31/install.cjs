#!/usr/bin/env node
'use strict';
// WitchLoaderGuard v3.1 — cross-platform patcher (Node.js, no dependencies).
// Usage: node install.cjs [--check|--install|--uninstall] [--game <gameDir>] [--dry-run]
// Replaces only the percent-encoded loader chunks between the *mod_start*/*mod_end* markers.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const here = __dirname;
const loaderPath = path.join(here, 'loader-v31.js');
const backupDir = path.join(here, 'backups');
const beforeBackup = path.join(backupDir, 'script.before-v31.bak');
const args = process.argv.slice(2);
function argValue(name) { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : null; }
const dryRun = args.includes('--dry-run');
let mode = 'check';
if (args.includes('--install') || args.includes('--patch')) mode = 'install';
else if (args.includes('--uninstall') || args.includes('--revert')) mode = 'uninstall';
const S = '%2F*mod_start*%2F', E = '%2F*mod_end*%2F';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
function findGameDir() {
  const candidates = [argValue('--game'), process.env.WITCH_GAME_DIR];
  if (process.platform === 'win32') {
    candidates.push('D:/steam/steamapps/common/魔女黏糊笔记', 'C:/Program Files (x86)/Steam/steamapps/common/魔女黏糊笔记', 'C:/Program Files/Steam/steamapps/common/魔女黏糊笔记');
  } else if (process.platform === 'darwin') {
    candidates.push(path.join(process.env.HOME || '', 'Library/Application Support/Steam/steamapps/common/魔女黏糊笔记'));
  } else {
    candidates.push(path.join(process.env.HOME || '', '.steam/steam/steamapps/common/魔女黏糊笔记'), path.join(process.env.HOME || '', '.local/share/Steam/steamapps/common/魔女黏糊笔记'));
  }
  for (const c of candidates) { if (c && fs.existsSync(path.join(c, 'script.js'))) return c; }
  return null;
}
function readLoader(scriptText) {
  const a = scriptText.indexOf(S), b = scriptText.indexOf(E);
  if (a < 0 || b < 0 || b <= a) throw new Error('loader markers (*mod_start*/*mod_end*) not found');
  const region = scriptText.slice(a, b + E.length);
  const parts = region.split('`');
  if (parts.length % 2 !== 1) throw new Error('unexpected loader chunk layout (backtick count ' + (parts.length - 1) + ')');
  const chunks = [];
  for (let i = 0; i < parts.length; i += 2) chunks.push(parts[i]);
  let decoded;
  try { decoded = chunks.map(c => decodeURIComponent(c)).join(''); } catch (e) { throw new Error('cannot decode loader chunk: ' + e.message); }
  return { a, b, region, parts, chunks, decoded };
}
function classify(decoded) {
  if (decoded.indexOf('__wl_fs') >= 0 && decoded.indexOf('__wl_modList') >= 0) return 'v3.1';
  if (decoded.indexOf('__witchLoaderIndex_9f3c__') >= 0) return 'v3';
  if (decoded.indexOf('eval(script)') >= 0 && decoded.indexOf('modList') >= 0) return 'original';
  return 'unknown';
}
function splitEncoded(enc, weights) {
  const total = weights.reduce((x, y) => x + y, 0);
  const cuts = [0]; let acc = 0;
  for (let i = 0; i < weights.length - 1; i++) {
    acc += weights[i];
    let p = Math.max(1, Math.min(enc.length - 1, Math.floor(enc.length * acc / total)));
    while (p < enc.length - 1 && enc[p] !== '%') p++;
    cuts.push(p);
  }
  cuts.push(enc.length);
  for (let i = 1; i < cuts.length; i++) if (cuts[i] <= cuts[i - 1]) throw new Error('encoded loader split produced an empty chunk');
  return cuts.slice(0, -1).map((c, i) => enc.slice(c, cuts[i + 1]));
}
function buildPatched(scriptText) {
  const info = readLoader(scriptText);
  const state = classify(info.decoded);
  const newSource = fs.readFileSync(loaderPath, 'utf8').replace(/\r\n/g, '\n');
  try { new Function(newSource); } catch (e) { throw new Error('embedded loader-v31.js is not valid JS: ' + e.message); }
  const enc = encodeURIComponent(newSource);
  const weights = info.chunks.map(c => c.length);
  if (weights.length < 1 || weights.some(w => w <= 0)) throw new Error('unexpected empty loader chunk');
  const weights4 = [];
  for (let i = 0; i < 4; i++) weights4.push(weights[Math.min(i, weights.length - 1)] || 1);
  if (weights.length !== 4) { // put everything in the first chunk, keep other template chunks empty
    const parts = info.parts.slice();
    for (let i = 0; i < info.parts.length; i += 2) parts[i] = i === 0 ? enc : '';
    return { state, text: scriptText.slice(0, info.a) + parts.join('`') + scriptText.slice(info.b + E.length) };
  }
  const pieces = splitEncoded(enc, weights4);
  const parts = info.parts.slice();
  for (let i = 0; i < 4; i++) parts[i * 2] = pieces[i];
  return { state, text: scriptText.slice(0, info.a) + parts.join('`') + scriptText.slice(info.b + E.length) };
}
function main() {
  const gameDir = findGameDir();
  if (!gameDir) { console.error('Game directory not found. Pass --game <path-containing-script.js>.'); process.exit(2); }
  const scriptPath = path.join(gameDir, 'script.js');
  const raw = fs.readFileSync(scriptPath);
  const text = raw.toString('latin1');
  let info;
  try { info = readLoader(text); } catch (e) { console.error('ERROR: ' + e.message); process.exit(2); }
  const state = classify(info.decoded);
  const localLoader = fs.existsSync(loaderPath) ? fs.readFileSync(loaderPath, 'utf8').replace(/\r\n/g, '\n') : null;
  console.log('game: ' + gameDir);
  console.log('script.js: ' + raw.length + ' bytes, sha256=' + sha(raw));
  console.log('loader state: ' + state);
  if (mode === 'check') { process.exit(state === 'v3.1' ? 0 : 1); }
  if (mode === 'uninstall') {
    if (state !== 'v3.1') { console.error('Current loader is not v3.1; refusing to uninstall.'); process.exit(2); }
    if (!fs.existsSync(beforeBackup)) { console.error('Backup missing: ' + beforeBackup); process.exit(2); }
    if (dryRun) { console.log('dry-run: would restore ' + beforeBackup); process.exit(0); }
    const backup = fs.readFileSync(beforeBackup);
    fs.writeFileSync(scriptPath, backup);
    console.log('restored backup (' + backup.length + ' bytes), sha256=' + sha(backup));
    process.exit(0);
  }
  // install
  if (!localLoader) { console.error('loader-v31.js not found next to install.cjs'); process.exit(2); }
  if (state === 'v3.1' && info.decoded === localLoader) { console.log('already v3.1 and up to date.'); process.exit(0); }
  if (state === 'unknown' && !args.includes('--force')) { console.error('Unknown loader layout; refusing without --force.'); process.exit(2); }
  let out;
  try { out = buildPatched(text); } catch (e) { console.error('ERROR: ' + e.message); process.exit(2); }
  console.log('will write ' + Buffer.byteLength(out.text, 'latin1') + ' bytes (was ' + raw.length + ')');
  if (dryRun) { console.log('dry-run: no files changed'); process.exit(0); }
  fs.mkdirSync(backupDir, { recursive: true });
  if (state !== 'v3.1' || !fs.existsSync(beforeBackup)) fs.writeFileSync(beforeBackup, raw);
  const tmp = scriptPath + '.wlguard.tmp';
  fs.writeFileSync(tmp, Buffer.from(out.text, 'latin1'));
  fs.renameSync(tmp, scriptPath);
  console.log('installed: sha256=' + sha(fs.readFileSync(scriptPath)) + ', backup=' + beforeBackup);
  console.log('Restart the game to load the new mod loader.');
}
try { main(); } catch (e) { console.error('ERROR: ' + (e && e.stack || e)); process.exit(2); }