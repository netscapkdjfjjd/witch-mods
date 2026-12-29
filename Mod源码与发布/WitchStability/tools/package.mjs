import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const release = path.join(root, 'release');
const built = path.join(release, 'mod', 'WitchStability', 'script.js');
if (!fs.existsSync(built)) throw new Error('Run tools/build.mjs first');
const bytes = fs.readFileSync(built);
const text = bytes.toString('utf8');
const version = /^\/\*! WitchStability v(\d+\.\d+\.\d+) — standalone, read-only battle observer\./.exec(text)?.[1];
if (!version) throw new Error('Built script lacks a versioned release header');
for (const name of ['core.js', 'runtime.js']) {
  const source = fs.readFileSync(path.join(root, 'src', name), 'utf8');
  if (source.match(/var VERSION = '([^']+)'/)?.[1] !== version) throw new Error('Version mismatch: ' + name);
}
const dist = path.join(release, 'WitchStability');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'mod', 'WitchStability'), { recursive: true });
fs.copyFileSync(built, path.join(dist, 'mod', 'WitchStability', 'script.js'));
for (const name of ['install.ps1', 'uninstall.ps1', '双击安装.cmd', '一键卸载.cmd']) {
  const source = path.join(root, 'installer', name);
  const data = fs.readFileSync(source);
  if (name.endsWith('.ps1') && !(data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf)) throw new Error('PowerShell script needs UTF-8 BOM: ' + name);
  fs.writeFileSync(path.join(dist, name), data);
}
for (const [sourceName, outputName] of [['安装与回滚.md', '安装与回滚.md'], ['只读审计-v0.2.0.md', '只读审计.md']]) {
  const notes = path.join(root, 'docs', sourceName);
  if (!fs.existsSync(notes)) throw new Error('Missing release documentation: ' + sourceName);
  fs.copyFileSync(notes, path.join(dist, outputName));
}
const manifest = {
  schema: 'witch-stability.package/1',
  name: 'WitchStability',
  version,
  game: '魔女黏糊笔记',
  sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  bytes: bytes.length,
  entry: 'WitchStability:on',
  target: 'mod/WitchStability/script.js',
  runtimeWritesToDisk: false,
  nativeGettersObserved: true,
  automaticRecovery: false
};
fs.writeFileSync(path.join(dist, 'install-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
function hashesUnder(dir, prefix = '') {
  const rows = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    const rel = prefix ? prefix + '/' + e.name : e.name;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) rows.push(...hashesUnder(full, rel));
    else if (rel !== 'SHA256SUMS.txt') rows.push(`${crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex')}  ${rel}`);
  }
  return rows;
}
fs.writeFileSync(path.join(dist, 'SHA256SUMS.txt'), hashesUnder(dist).join('\n') + '\n', 'utf8');
console.log(JSON.stringify({ staged: dist, ...manifest }));
