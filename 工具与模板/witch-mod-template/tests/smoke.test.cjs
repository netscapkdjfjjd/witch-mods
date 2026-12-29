'use strict';
const vm = require('vm'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-'));
const root = { console: console };
let nativeCalls = 0;
const nativeSave = function (onFin, gd) { nativeCalls++; if (onFin) onFin(true); };
root.SinglePlayerGame = { saveGlobalData: nativeSave };
const sandbox = { window: root, require: require, process: { execPath: path.join(tmp, 'game.exe'), cwd: function(){ return tmp; } },
  console: { log: function(){}, warn: function(){}, error: console.error }, setInterval: function(){ return 0; }, clearInterval: function(){},
  setTimeout: function(){ return 0; }, clearTimeout: function(){} };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('D:/360/魔女黏糊笔记Mod工作区/工具与模板/witch-mod-template/template/script.js', 'utf8'), sandbox, { filename: 'script.js' });
const wt = root.WitchTemplate;
assert.ok(wt, 'WitchTemplate API present');
let info = wt.info();
assert.strictEqual(info.installed, true); assert.strictEqual(info.hooks.saveGlobalData, true);
root.SinglePlayerGame.saveGlobalData(function(){}, null);
root.SinglePlayerGame.saveGlobalData(function(){}, { explicit: 1 });
assert.strictEqual(nativeCalls, 2, 'native called for both requests');
assert.strictEqual(wt.info().counters.hookCalls, 2, 'hook counted both');
assert.strictEqual(wt.uninstall(), true);
assert.strictEqual(root.SinglePlayerGame.saveGlobalData, nativeSave, 'native restored');
root.SinglePlayerGame.saveGlobalData(function(){}, null);
assert.strictEqual(nativeCalls, 3); assert.strictEqual(wt.info().counters.hookCalls, 2, 'no hook after uninstall');
assert.ok(fs.existsSync(path.join(tmp, 'mod', 'WitchTemplate', 'config.json')), 'default config created');
console.log('PASS template smoke test: installs, counts hooks, uninstall restores original, default config generated');
