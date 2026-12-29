#!/usr/bin/env node
'use strict';
// WitchTemplate dev installer (Node >= 14, no deps).
// Usage: node install.cjs [--game <gameDir>] [--name <ModName>] [--dry-run]
// Copies ../template into <game>/mod/<ModName>/ and appends "<ModName>:on" to mod.txt
// (BOM / CRLF / blank lines / missing trailing newline tolerated; existing entry not duplicated).
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2);
const arg = n => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : null; };
const dry = args.includes('--dry-run');
function findGame() {
  const c = [arg('--game'), process.env.WITCH_GAME_DIR];
  if (process.platform === 'win32') c.push('D:/steam/steamapps/common/魔女黏糊笔记', 'C:/Program Files (x86)/Steam/steamapps/common/魔女黏糊笔记');
  else if (process.platform === 'darwin') c.push(path.join(process.env.HOME || '', 'Library/Application Support/Steam/steamapps/common/魔女黏糊笔记'));
  else c.push(path.join(process.env.HOME || '', '.steam/steam/steamapps/common/魔女黏糊笔记'), path.join(process.env.HOME || '', '.local/share/Steam/steamapps/common/魔女黏糊笔记'));
  return c.find(x => x && fs.existsSync(path.join(x, 'script.js'))) || null;
}
const game = findGame();
if (!game) { console.error('Game dir not found. Pass --game <dir containing script.js>.'); process.exit(2); }
const tmpl = path.join(__dirname, '..', 'template');
const name = arg('--name') || 'WitchTemplate';
// make the folder name / flag / global match --name when the user renames the copy
const dest = path.join(game, 'mod', name);
console.log('game :', game); console.log('target:', dest);
if (dry) { console.log('dry-run: no files changed'); process.exit(0); }
fs.mkdirSync(dest, { recursive: true });
for (const f of ['script.js', 'config.json']) fs.copyFileSync(path.join(tmpl, f), path.join(dest, f));
const flag = path.join(tmpl, 'ScriptNameFlag_WitchTemplate');
if (fs.existsSync(flag)) fs.copyFileSync(flag, path.join(dest, 'ScriptNameFlag_' + name));
// ---- mod.txt (tolerant) ----
const mt = path.join(game, 'mod.txt');
let text = fs.existsSync(mt) ? fs.readFileSync(mt, 'utf8') : '';
if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
let found = false;
for (const line of text.split(/\r?\n|\r/)) {
  const t = line.trim(); if (!t) continue;
  const e = t.split(/[|/:]/); if ((e[0] || '').trim().toLowerCase() === name.toLowerCase()) { found = true; break; }
}
if (!found) {
  if (fs.existsSync(mt) && !fs.existsSync(mt + '.before-' + name + '.bak')) fs.copyFileSync(mt, mt + '.before-' + name + '.bak');
  if (text.length && !/\n$/.test(text)) text += '\n';
  text += name + ':on\n';
  fs.writeFileSync(mt, '\uFEFF' + text, 'utf8');
  console.log('mod.txt: appended', name + ':on');
} else console.log('mod.txt: entry already present');
console.log('Done. Restart the game, then check in console: WitchTemplate.info()');
