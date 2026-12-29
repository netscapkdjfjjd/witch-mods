(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('fs'), require('path'));
  else root.WitchTacticalInfoArt = factory(null, null);
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (fs, path) {
  'use strict';
  var VERSION = '0.1.0';
  // Read-only access to the installed game's own fonts. No artwork or font is
  // bundled, extracted to disk, or modified. Any failure falls back to CSS fonts.
  var FONT_FILES = Object.freeze({ bold: '荆南波波黑-Bold.ttf', body: 'Source_Han_Sans.ttf' });
  var MAX_FONT_BYTES = 12 * 1024 * 1024;
  function isTrueType(bytes) {
    return bytes.length > 4 && bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0;
  }
  function readFont(options, id) {
    options = options || {};
    try {
      if (!Object.prototype.hasOwnProperty.call(FONT_FILES, id)) return null;
      var fileFs = options.fs || fs, filePath = options.path || path;
      if (!fileFs || !filePath || typeof options.gameRoot !== 'string' || !options.gameRoot) return null;
      var base = filePath.join(filePath.resolve(options.gameRoot), 'asset', 'font');
      var file = filePath.join(base, FONT_FILES[id]);
      var stat = fileFs.statSync(file);
      if (!stat.isFile() || stat.size < 32 || stat.size > MAX_FONT_BYTES) return null;
      var bytes = fileFs.readFileSync(file);
      if (!isTrueType(bytes)) return null;
      return 'data:font/ttf;base64,' + Buffer.from(bytes).toString('base64');
    } catch (_) { return null; }
  }
  function loadFonts(options) {
    return { bold: readFont(options, 'bold'), body: readFont(options, 'body') };
  }
  return Object.freeze({ version: VERSION, FONT_FILES: FONT_FILES, isTrueType: isTrueType, loadFonts: loadFonts });
}));
