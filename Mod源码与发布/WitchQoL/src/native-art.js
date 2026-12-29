(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('fs'), require('path'));
  else root.WitchQoPNativeArt = factory(null, null);
}(typeof window !== 'undefined' ? window : this, function (fs, path) {
  'use strict';
  // Read-only use of the installed game's OWN UI artwork and fonts. Nothing is
  // bundled, modified or written back. If a file is missing or unexpected, the
  // caller gets null and the stylesheet keeps its plain-colour fallback.
  var TEXTURES = {
    gear: '设置.png', gearHover: '设置2.png',
    checkOff: '白框关.png', checkOn: '白框开.png',
    pillPink: '选项框1.png', pillWhite: '选项框2.png', pillWhiteFill: '选项框3.png',
    pillGold: '金色选项框1.png', pillGoldFill: '金色选项框2.png',
    cardPink: '粉边框框.png', cardGrey: '粉边框框2.png', cardWhite: '粉边框框3.png',
    note: '白对话框.png', gooFrame: '背包背景.png', shadow: '文本框.png'
  };
  var FONTS = { title: '站酷快乐体2016修订版.ttf', bold: '荆南波波黑-Bold.ttf', body: 'Source_Han_Sans.ttf' };
  var MIME = { png: 'image/png', ttf: 'font/ttf' };
  function pngMagic(b) { return b.length > 8 && b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71 && b[4] === 13 && b[5] === 10 && b[6] === 26 && b[7] === 10; }
  // Same simple transform as the game's image_decrypt loader: swap bytes 1/2,
  // then omit the one padding byte at floor((length - 1) / 2).
  function decodeTexture(raw) {
    var b = Buffer.from(raw);
    if (pngMagic(b)) return b;
    if (b.length < 32) return null;
    var t = b[1]; b[1] = b[2]; b[2] = t;
    if (!pngMagic(b)) return null;
    var cut = Math.floor((b.length - 1) * 0.5);
    return Buffer.concat([b.slice(0, cut), b.slice(cut + 1)]);
  }
  function createNativeArt(config) {
    config = config || {};
    if (!fs || !path || !config.gameRoot) return { texture: function () { return null; }, font: function () { return null; } };
    var gameRoot = path.resolve(config.gameRoot), cache = Object.create(null);
    function readData(kind, id) {
      var key = kind + ':' + id;
      if (Object.prototype.hasOwnProperty.call(cache, key)) return cache[key];
      var result = null;
      try {
        var table = kind === 'texture' ? TEXTURES : FONTS;
        if (!Object.prototype.hasOwnProperty.call(table, id)) throw new Error('unknown art');
        var base = kind === 'texture' ? path.join(gameRoot, 'asset', 'image', 'UI') : path.join(gameRoot, 'asset', 'font');
        var file = path.join(base, table[id]);
        var st = fs.statSync(file);
        var cap = kind === 'texture' ? 1024 * 1024 : 12 * 1024 * 1024;
        if (!st.isFile() || st.size < 32 || st.size > cap) throw new Error('unexpected art size');
        var bytes = Buffer.from(fs.readFileSync(file));
        if (kind === 'texture') bytes = decodeTexture(bytes);
        else if (!(bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0)) bytes = null;
        if (!bytes) throw new Error('unexpected art format');
        result = 'data:' + MIME[kind === 'texture' ? 'png' : 'ttf'] + ';base64,' + bytes.toString('base64');
      } catch (_) { result = null; }
      cache[key] = result;
      return result;
    }
    return { texture: function (id) { return readData('texture', String(id || '')); }, font: function (id) { return readData('font', String(id || '')); } };
  }
  return { createNativeArt: createNativeArt, _textures: Object.keys(TEXTURES), _fonts: Object.keys(FONTS), _decode: decodeTexture };
}));
