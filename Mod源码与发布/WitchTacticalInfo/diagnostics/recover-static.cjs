'use strict';
// Diagnostic-only: collect the URL-encoded template literals from the captured
// deobfuscated GameCreator layer; no eval and no game execution.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const input = process.argv[2] || 'D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/stages/readable_stage1.js';
const output = process.argv[3] || path.join(root, 'diagnostics', 'original-static-source.js');
const s = fs.readFileSync(input, 'utf8');
const chunks = [];
let failed = 0;
const re = /`([^`]*)`/g; let m;
while ((m = re.exec(s))) {
  const raw = m[1];
  if (raw.indexOf('%') < 0 && raw.length < 20) continue;
  try { chunks.push(decodeURIComponent(raw)); } catch (_) { failed++; }
}
const decoded = chunks.join('');
console.log(JSON.stringify({ chunks: chunks.length, failed, decodedChars: decoded.length, head: decoded.slice(0, 180), tail: decoded.slice(-180) }));
if (decoded.length > 100000) { fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, decoded, 'utf8'); console.log('WROTE', decoded.length, output); }
