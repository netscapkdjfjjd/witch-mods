#!/usr/bin/env node
'use strict';
// Verify the browser patcher core reproduces the exact v3.1 script bytes from the v3 baseline.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const P = require('./patcher-core.js');
const here = __dirname;
const loaderSrc = fs.readFileSync(path.join(here, '..', 'v31', 'loader-v31.js'), 'utf8').replace(/\r\n/g, '\n');
const original = fs.readFileSync(path.join(here, '..', 'v31', 'backups', 'script.before-v31.bak'));
const expected = fs.readFileSync(path.join(here, '..', '..', '..', 'steam', 'steamapps', 'common', '魔女黏糊笔记', 'script.js'));
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const info = P.readLoader(P.bytesToLatin1(original));
console.log('baseline loader state:', P.classify(info.decoded));
const out = P.buildPatched(P.bytesToLatin1(original), loaderSrc);
const bytes = Buffer.from(P.latin1ToBytes(out.text));
console.log('patched bytes:', bytes.length, 'expected bytes:', expected.length);
console.log('patched sha:', sha(bytes).slice(0, 16), 'game sha:', sha(expected).slice(0, 16));
if (bytes.length !== expected.length || sha(bytes) !== sha(expected)) { console.error('MISMATCH'); process.exit(1); }
const ident = P.buildPatched(P.bytesToLatin1(expected), loaderSrc);
console.log('re-patch of v3.1 identical:', sha(Buffer.from(P.latin1ToBytes(ident.text))) === sha(expected));
console.log('PASS web patcher core matches install.cjs output byte-for-byte');
