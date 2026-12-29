'use strict';
// Stage reviewable installer files beside the already-built UMD; never touches the installed game.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.resolve(__dirname, '..'), source = path.join(root, 'installer'), release = path.join(root, 'release/DeckRead');
const names = ['DeckRead.Common.ps1', 'Install-DeckRead.ps1', 'Uninstall-DeckRead.ps1', 'Rollback-DeckRead.ps1'];
const sums = [];
for (const name of names) {
  const input = path.join(source, name), output = path.join(release, name);
  const bytes = fs.readFileSync(input);
  if (!(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf)) throw new Error('PowerShell file must be UTF-8 with BOM for Windows PowerShell 5.1: ' + name);
  fs.writeFileSync(output, bytes); sums.push(crypto.createHash('sha256').update(bytes).digest('hex') + '  ' + name);
}
fs.writeFileSync(path.join(release, 'INSTALLER-SHA256SUMS.txt'), sums.join('\n') + '\n', 'utf8');
const check = fs.readFileSync(path.join(release, 'SHA256SUMS.txt'), 'utf8').trim();
if (!fs.statSync(path.join(release, 'mod/DeckRead/script.js')).isFile() || !check) throw new Error('script payload or checksum missing');
console.log(JSON.stringify({ release, installerFiles: names, payloadChecksumRecord: check, installerChecksumRecord: 'INSTALLER-SHA256SUMS.txt' }, null, 2));
