'use strict';
// Native art is read from the installed game at runtime. These are synthetic
// binary fixtures, never copies of the game's artwork or fonts.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const Art = require('../src/native-art.js');
const PNG_MAGIC = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
function rawTexture(seed) { const p = Buffer.alloc(96); PNG_MAGIC.copy(p); for (let i = 8; i < p.length; i++) p[i] = (i * 37 + (seed || 11)) & 255; return p; }
// Inverse of the decoder: insert one padding byte at floor((length - 1) / 2), then swap bytes 1 and 2.
function encryptedFixture(p) { const cut = Math.floor((p.length + 1 - 1) * 0.5); const b = Buffer.concat([p.subarray(0, cut), Buffer.from([0xa5]), p.subarray(cut)]); const t = b[1]; b[1] = b[2]; b[2] = t; return b; }
function uri(kind, bytes) { return 'data:' + (kind === 'image' ? 'image/png' : 'font/ttf') + ';base64,' + bytes.toString('base64'); }

test('native art: accepts plain PNG or game-encrypted texture and returns unmodified PNG bytes', () => {
  const plain = rawTexture(); const enc = encryptedFixture(plain); const before = Buffer.from(enc);
  assert.notDeepEqual(enc.subarray(0, 8), PNG_MAGIC); assert.equal(enc.length, plain.length + 1);
  const decoded = Art._decode(enc); assert.ok(decoded); assert.deepEqual(decoded, plain); assert.deepEqual(enc, before); // input never mutated
  const plainOut = Art._decode(plain); assert.deepEqual(plainOut, plain); assert.notStrictEqual(plainOut, plain);
  assert.equal(Art._decode(Buffer.alloc(0)), null); assert.equal(Art._decode(Buffer.alloc(31)), null); assert.equal(Art._decode(Buffer.alloc(64)), null);
  // Still invalid after the size gate and inverse byte swap.
  const bad = Buffer.from(enc); bad[0] = 0; assert.equal(Art._decode(bad), null);
});

test('native art: reads valid local art/fonts as data URIs, caches them, and silently falls back on absent or bad files', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'witchqol-art-')); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const img = path.join(root, 'asset', 'image', 'UI'); const fonts = path.join(root, 'asset', 'font'); fs.mkdirSync(img, { recursive: true }); fs.mkdirSync(fonts, { recursive: true });
  const plain = rawTexture(11), enc = encryptedFixture(plain); fs.writeFileSync(path.join(img, '设置.png'), enc); // game-encrypted texture
  fs.writeFileSync(path.join(img, '白框开.png'), plain); // plain PNG branch
  fs.writeFileSync(path.join(img, '选项框1.png'), Buffer.alloc(64, 7)); // not a PNG
  fs.writeFileSync(path.join(img, '设置2.png'), Buffer.alloc(20, 1)); // below minimum size
  fs.writeFileSync(path.join(img, '白对话框.png'), Buffer.alloc(1024 * 1024 + 1, 1)); // above texture cap
  const ttf = Buffer.concat([Buffer.from([0, 1, 0, 0]), Buffer.alloc(64, 0x2a)]); fs.writeFileSync(path.join(fonts, '站酷快乐体2016修订版.ttf'), ttf);
  fs.writeFileSync(path.join(fonts, 'Source_Han_Sans.ttf'), Buffer.concat([Buffer.from('not-a-font'), Buffer.alloc(64, 1)]));
  const art = Art.createNativeArt({ gameRoot: root });
  const first = art.texture('gear'); assert.equal(first, uri('image', plain)); assert.equal(art.texture('checkOn'), uri('image', plain));
  assert.equal(art.texture('pillPink'), null); assert.equal(art.texture('gearHover'), null); assert.equal(art.texture('note'), null); assert.equal(art.texture('notAnAsset'), null); assert.equal(art.texture('__proto__'), null); assert.equal(art.texture('toString'), null); assert.equal(art.texture('constructor'), null); assert.equal(art.texture(''), null);
  const font = art.font('title'); assert.equal(font, uri('font', ttf)); assert.equal(art.font('body'), null); assert.equal(art.font('bold'), null); assert.equal(art.font('gear'), null); assert.equal(art.font('__proto__'), null); assert.equal(art.font(''), null);
  // Cache is per provider instance; no repeated disk reads after the first successful or failed lookup.
  const raw2 = rawTexture(99); assert.notDeepEqual(raw2, plain); fs.writeFileSync(path.join(img, '设置.png'), raw2); fs.writeFileSync(path.join(img, '选项框1.png'), raw2);
  assert.equal(art.texture('gear'), first); assert.equal(art.texture('pillPink'), null);
  const fresh = Art.createNativeArt({ gameRoot: root }); assert.equal(fresh.texture('gear'), uri('image', raw2)); assert.equal(fresh.texture('pillPink'), uri('image', raw2));
  // Reading never modifies any fixture on disk.
  assert.deepEqual(fs.readFileSync(path.join(img, '设置.png')), raw2); assert.deepEqual(fs.readFileSync(path.join(fonts, '站酷快乐体2016修订版.ttf')), ttf); assert.equal(fs.statSync(path.join(img, '白对话框.png')).size, 1024 * 1024 + 1);
});

test('native art: missing root / no configuration yields null without throwing; asset tables are closed known sets', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'witchqol-art-empty-')); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const art of [Art.createNativeArt({ gameRoot: root }), Art.createNativeArt({ gameRoot: path.join(root, 'not-installed') }), Art.createNativeArt({}), Art.createNativeArt()]) {
    for (const id of Art._textures) assert.equal(art.texture(id), null); for (const id of Art._fonts) assert.equal(art.font(id), null);
  }
  assert.equal(Art._textures.length, 15); assert.equal(new Set(Art._textures).size, 15); assert.deepEqual(Array.from(Art._textures).sort(), ['gear','gearHover','checkOff','checkOn','pillPink','pillWhite','pillWhiteFill','pillGold','pillGoldFill','cardPink','cardGrey','cardWhite','note','gooFrame','shadow'].sort());
  assert.equal(Art._fonts.length, 3); assert.equal(new Set(Art._fonts).size, 3);
});