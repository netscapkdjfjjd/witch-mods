'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const catalogText = read('src/catalog.json').trim();
const catalog = JSON.parse(catalogText);
if (!catalog.keywords || !catalog.cards || catalog.keywords.some(k => !k.defined || !k.definition)) throw new Error('catalog is not final');
const outDir = path.join(root, 'release', 'DeckRead', 'mod', 'DeckRead');
fs.mkdirSync(outDir, { recursive: true });
const entry = [
  '(function (root) {',
  "  'use strict';",
  '  var module = { exports: {} };',
  read('src/core.js').trim(),
  '  var Core = module.exports;',
  '  module = { exports: {} };',
  read('src/ui.js').trim(),
  '  var UI = module.exports;',
  '  if (!root || (typeof root !== "object" && typeof root !== "function")) return;',
  '  var catalog = ' + catalogText + ';',
  '  var normalized = Core.normalizeCatalog(catalog);',
  '  var controller = UI.createNativeUI({ global: root, catalog: normalized, core: Core, autoStart: true });',
  '  var api = Object.freeze({ version: Core.VERSION, core: Core, catalog: normalized, open: controller.openOverlay, dispose: controller.dispose, getState: controller.getState, controller: controller });',
  '  try { Object.defineProperty(root, "WitchDeckRead", { value: api, configurable: true, enumerable: false, writable: false }); }',
  '  catch (_) { root.WitchDeckRead = api; }',
  '}(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this)));',
  ''
].join('\n');
const header = '/*! WitchDeckRead v' + catalog.meta.observedVersion.replace(/^v/, '') + '.prototype | read-only offline card glossary | source snapshot ' + catalog.meta.snapshot + ' */\n';
const output = path.join(outDir, 'script.js');
fs.writeFileSync(output, header + entry, 'utf8');
const bytes = fs.readFileSync(output);
const sha = crypto.createHash('sha256').update(bytes).digest('hex');
fs.writeFileSync(path.join(root, 'release', 'DeckRead', 'SHA256SUMS.txt'), sha + '  mod/DeckRead/script.js\n', 'utf8');
console.log(JSON.stringify({ output, bytes: bytes.length, sha256: sha, keywords: catalog.keywords.length, cards: catalog.cards.length }, null, 2));