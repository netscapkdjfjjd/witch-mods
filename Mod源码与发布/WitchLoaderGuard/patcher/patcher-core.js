// WitchLoaderGuard web patcher core — byte-preserving port of v31/install.cjs buildPatched().
// Works on a latin1 "binary string" (one char per byte) exactly like the Node installer.
(function (global) {
  'use strict';
  var S = '%2F*mod_start*%2F', E = '%2F*mod_end*%2F';
  function readLoader(text) {
    var a = text.indexOf(S), b = text.indexOf(E);
    if (a < 0 || b < 0 || b <= a) throw new Error('loader markers (*mod_start*/*mod_end*) not found');
    var region = text.slice(a, b + E.length);
    var parts = region.split('`');
    if (parts.length % 2 !== 1) throw new Error('unexpected loader chunk layout (backtick count ' + (parts.length - 1) + ')');
    var chunks = [];
    for (var i = 0; i < parts.length; i += 2) chunks.push(parts[i]);
    var decoded;
    try { decoded = chunks.map(function (c) { return decodeURIComponent(c); }).join(''); } catch (e) { throw new Error('cannot decode loader chunk: ' + e.message); }
    return { a: a, b: b, region: region, parts: parts, chunks: chunks, decoded: decoded };
  }
  function classify(decoded) {
    if (decoded.indexOf('__wl_fs') >= 0 && decoded.indexOf('__wl_modList') >= 0) return 'v3.1';
    if (decoded.indexOf('__witchLoaderIndex_9f3c__') >= 0) return 'v3';
    if (decoded.indexOf('eval(script)') >= 0 && decoded.indexOf('modList') >= 0) return 'original';
    return 'unknown';
  }
  function splitEncoded(enc, weights) {
    var total = weights.reduce(function (x, y) { return x + y; }, 0);
    var cuts = [0], acc = 0, i;
    for (i = 0; i < weights.length - 1; i++) {
      acc += weights[i];
      var p = Math.max(1, Math.min(enc.length - 1, Math.floor(enc.length * acc / total)));
      while (p < enc.length - 1 && enc[p] !== '%') p++;
      cuts.push(p);
    }
    cuts.push(enc.length);
    for (i = 1; i < cuts.length; i++) if (cuts[i] <= cuts[i - 1]) throw new Error('encoded loader split produced an empty chunk');
    return cuts.slice(0, -1).map(function (c, idx) { return enc.slice(c, cuts[idx + 1]); });
  }
  function buildPatched(scriptText, loaderSource) {
    var info = readLoader(scriptText);
    var state = classify(info.decoded);
    var newSource = String(loaderSource).replace(/\r\n/g, '\n');
    try { new Function(newSource); } catch (e) { throw new Error('embedded loader-v31.js is not valid JS: ' + e.message); }
    var enc = encodeURIComponent(newSource);
    var weights = info.chunks.map(function (c) { return c.length; });
    if (!weights.length || weights.some(function (w) { return !(w > 0); })) throw new Error('unexpected empty loader chunk');
    if (weights.length !== 4) {
      var partsX = info.parts.slice();
      for (var j = 0; j < info.parts.length; j += 2) partsX[j] = j === 0 ? enc : '';
      return { state: state, text: scriptText.slice(0, info.a) + partsX.join('`') + scriptText.slice(info.b + E.length) };
    }
    var weights4 = [];
    for (var k = 0; k < 4; k++) weights4.push(weights[Math.min(k, weights.length - 1)] || 1);
    var pieces = splitEncoded(enc, weights4);
    var parts = info.parts.slice();
    for (var i = 0; i < 4; i++) parts[i * 2] = pieces[i];
    return { state: state, text: scriptText.slice(0, info.a) + parts.join('`') + scriptText.slice(info.b + E.length) };
  }
  function bytesToLatin1(u8) {
    var out = '', CH = 0x8000;
    for (var i = 0; i < u8.length; i += CH) out += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
    return out;
  }
  function latin1ToBytes(s) {
    var u8 = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i) & 255;
    return u8;
  }
  var api = { readLoader: readLoader, classify: classify, splitEncoded: splitEncoded, buildPatched: buildPatched, bytesToLatin1: bytesToLatin1, latin1ToBytes: latin1ToBytes, S: S, E: E };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.WitchLoaderPatcher = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
