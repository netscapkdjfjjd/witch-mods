'use strict';
// Read-only source inspection helper for the decoded diagnostic copy.
const fs = require('node:fs'); const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'diagnostics', 'original-static-source.js'), 'utf8');
const lines = src.split('\n');
const pat = new RegExp(process.argv[2], process.argv[3] || 'g');
const ctx = Number(process.argv[4] || 0);
const limit = Number(process.argv[5] || 40);
let n = 0;
for (let i = 0; i < lines.length && n < limit; i++) {
  if (!pat.test(lines[i])) { continue; }
  n++; console.log('--- L' + (i + 1) + ' ---');
  for (let j = Math.max(0, i - ctx); j <= Math.min(lines.length - 1, i + ctx); j++) console.log((j + 1) + ': ' + lines[j].slice(0, 500));
}
console.log('MATCH_LINES', n, 'TOTAL_LINES', lines.length);
