'use strict';
// Read-only diagnostic against an installed copy; never prints or saves artwork bytes.
const fs = require('node:fs'); const path = require('node:path');
const Art = require('../src/native-art.js');
const root = path.resolve(process.argv[2] || '');
if (!fs.existsSync(root)) { process.stderr.write('game root not found: ' + root + '\n'); process.exit(2); }
const art = Art.createNativeArt({ gameRoot: root });
const rows = []; let missing = 0;
for (const kind of ['texture', 'font']) {
  for (const id of (kind === 'texture' ? Art._textures : Art._fonts)) {
    const uri = art[kind](id); const m = uri && /^data:(image\/png|font\/ttf);base64,(.+)$/.exec(uri); const bytes = m ? Buffer.from(m[2], 'base64') : null;
    const ok = !!bytes && bytes.length >= 32 && (kind === 'font' ? bytes.slice(0, 4).equals(Buffer.from([0,1,0,0])) : bytes.slice(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
    if (!ok) missing++; rows.push({ kind, id, ok, bytes: bytes ? bytes.length : 0 });
  }
}
for (const row of rows) process.stdout.write(row.kind.padEnd(8) + row.id.padEnd(15) + (row.ok ? 'OK' : 'FALLBACK') + ' ' + row.bytes + ' bytes\n');
process.stdout.write('native art read-only check: ' + (rows.length - missing) + '/' + rows.length + ' available\n');
process.exit(missing ? 1 : 0);