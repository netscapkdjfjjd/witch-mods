import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = await readFile(path.join(root, 'src', 'witch-effects-probe.js'), 'utf8');
const outDir = path.join(root, 'dist', 'WitchEffectsProbe');
const outFile = path.join(outDir, 'script.js');
await mkdir(outDir, { recursive: true });
await writeFile(outFile, source, 'utf8');
const hash = createHash('sha256').update(source).digest('hex');
await writeFile(path.join(root, 'dist', 'SHA256SUMS.txt'), hash + '  WitchEffectsProbe/script.js\n', 'utf8');
process.stdout.write('Built ' + outFile + ' (' + Buffer.byteLength(source, 'utf8') + ' bytes, sha256 ' + hash + ')\n');
