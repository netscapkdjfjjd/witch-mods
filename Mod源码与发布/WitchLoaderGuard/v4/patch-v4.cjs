// patch-v4.cjs — replace the percent-encoded mod loader chunks in the game's script.js with the isolated v4 loader.
// Usage: node patch-v4.cjs <gameDir> [--revert]
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const gameDir = process.argv[2] || 'D:/steam/steamapps/common/魔女黏糊笔记';
const revert = process.argv.includes('--revert');
const scriptPath = path.join(gameDir, 'script.js');
const backupDir = 'D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchLoaderGuard/backups';
const beforeBackup = path.join(backupDir, 'script.before-v4.bak');
const v4Backup = path.join(backupDir, 'script.v4.bak');
const S = '%2F*mod_start*%2F', E = '%2F*mod_end*%2F';
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const raw = fs.readFileSync(scriptPath);
const rawText = raw.toString('latin1');
const a = rawText.indexOf(S), b = rawText.indexOf(E);
if (a < 0 || b < 0 || b <= a) { console.error('loader markers not found'); process.exit(2); }
if (revert) {
  if (!fs.existsSync(v4Backup)) { console.error('no v4 backup to revert'); process.exit(2); }
  const curText = rawText;
  const curParts = curText.slice(a, b + E.length).split('`');
  const curDecoded = curParts.filter((_, i) => i % 2 === 0).map(p => decodeURIComponent(p)).join('');
  if (curDecoded.indexOf('runIsolated') < 0) { console.error('current loader is not v4; refusing revert'); process.exit(2); }
  let original = fs.readFileSync(beforeBackup);
  fs.writeFileSync(scriptPath, original);
  console.log('reverted to pre-v4 backup, sha256=' + sha(original));
  process.exit(0);
}
const region = rawText.slice(a, b + E.length);
const parts = region.split('`');
if (parts.length !== 7) { console.error('unexpected loader chunk layout: ' + parts.length); process.exit(2); }
const oldDecoded = parts.filter((_, i) => i % 2 === 0).map(p => decodeURIComponent(p)).join('');
if (oldDecoded.indexOf('__witchLoaderIndex_9f3c__') < 0) { console.error('expected v3 loader before applying v4'); process.exit(2); }
try { new Function(oldDecoded); } catch (e) { console.error('current loader source invalid?', e.message); process.exit(2); }
if (oldDecoded.indexOf('runIsolated') >= 0) { console.error('loader already v4'); process.exit(2); }
const newSource = fs.readFileSync('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchLoaderGuard/v4/loader-v4.js', 'utf8').replace(/\r\n/g, '\n');
try { new Function(newSource); } catch (e) { console.error('new loader source invalid', e.message); process.exit(2); }
const enc = encodeURIComponent(newSource);
const weights = [0, 2, 4, 6].map(i => parts[i].length);
const totalW = weights.reduce((x, y) => x + y, 0);
function safeCut(target) {
  let p = Math.max(1, Math.min(enc.length - 1, target));
  while (p < enc.length - 1 && enc[p] !== '%') p++;
  return p;
}
const cuts = [0]; let acc = 0;
for (let i = 0; i < 3; i++) { acc += weights[i]; cuts.push(safeCut(Math.floor(enc.length * acc / totalW))); }
cuts.push(enc.length);
for (let i = 1; i < cuts.length; i++) if (cuts[i] <= cuts[i - 1]) { console.error('bad cuts'); process.exit(2); }
const pieces = []; for (let i = 0; i < 4; i++) pieces.push(enc.slice(cuts[i], cuts[i + 1]));
const outParts = [];
for (let i = 0; i < 7; i++) { if (i % 2 === 0) outParts.push(pieces[i / 2]); else outParts.push(parts[i]); }
const newRegion = outParts.join('`');
const newText = rawText.slice(0, a) + newRegion + rawText.slice(b + E.length);
fs.mkdirSync(backupDir, { recursive: true });
if (!fs.existsSync(beforeBackup)) fs.writeFileSync(beforeBackup, raw);
fs.writeFileSync(v4Backup, Buffer.from(newText, 'latin1'));
fs.writeFileSync(scriptPath, Buffer.from(newText, 'latin1'));
console.log('before sha256=' + sha(raw) + ' size=' + raw.length);
console.log('after  sha256=' + sha(Buffer.from(newText, 'latin1')) + ' size=' + Buffer.byteLength(newText, 'latin1'));
console.log('encoded pieces:', pieces.map(p => p.length).join(','));
console.log('ok: v4 loader installed (backup at ' + beforeBackup + ')');