'use strict';
// Assemble readable source modules into the single script.js evaluated by loader.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
function src(name) { return fs.readFileSync(path.join(root, 'src', name), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'); }
const core = src('core.js'), nativeArt = src('native-art.js'), ui = src('ui.js'), runtime = src('runtime.js');
const version = /var VERSION = '([^']+)';/.exec(runtime)[1];
const fingerprint = crypto.createHash('sha256').update(core).update(nativeArt).update(ui).update(runtime).digest('hex').slice(0, 16);
const lines = [];
lines.push('/*! WitchQoL v' + version + ' | bundled from src/core.js + src/native-art.js + src/ui.js + src/runtime.js | sources ' + fingerprint + ' */');
lines.push('(function (global) {');
lines.push("  'use strict';");
lines.push("  var nodeRequire = typeof require === 'function' ? require : null;");
lines.push('  if (!nodeRequire) throw new Error("WitchQoL must run in the game Node/Node-WebKit context");');
lines.push('  // Each embedded UMD module gets private CommonJS locals. Never overwrite the outer module.exports.');
function embed(name, text) {
  lines.push('  function load' + name + '(module, exports, require) {');
  lines.push(text.replace(/\s+$/, ''));
  lines.push('    return module.exports;');
  lines.push('  }');
}
embed('Core', core);
embed('NativeArt', nativeArt);
embed('Ui', ui);
embed('Runtime', runtime);
lines.push('  var __core = loadCore({ exports: {} }, {}, nodeRequire);');
lines.push('  var __art = loadNativeArt({ exports: {} }, {}, nodeRequire);');
lines.push('  var __ui = loadUi({ exports: {} }, {}, nodeRequire);');
lines.push("  var __runtime = loadRuntime({ exports: {} }, {}, function (id) {");
lines.push("    if (id === './core.js') return __core;");
lines.push("    if (id === './native-art.js') return __art;");
lines.push("    if (id === './ui.js') return __ui;");
lines.push('    return nodeRequire(id);');
lines.push('  });');
lines.push('  // In NW.js this is window; autoStart uses the real game root from process.cwd().');
lines.push("  if (__runtime && typeof __runtime.autoStart === 'function') __runtime.autoStart();");
lines.push("}(typeof window !== 'undefined' ? window : this));");
lines.push('');
const bundle = lines.join('\n');
new vm.Script(bundle, { filename: 'WitchQoL/script.js' });
const out = path.join(root, 'release', 'WitchQoL', 'script.js');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, bundle, 'utf8');
const sha = crypto.createHash('sha256').update(bundle).digest('hex');
process.stdout.write(JSON.stringify({ version: version, fingerprint: fingerprint, bundle: out, bytes: Buffer.byteLength(bundle), sha256: sha }, null, 2) + '\n');
