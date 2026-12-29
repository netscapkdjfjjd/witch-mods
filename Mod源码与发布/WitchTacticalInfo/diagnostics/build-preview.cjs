'use strict';
// NON-GAME visual QA only. Renders the real overlay modules over a recorded
// third-party battle screenshot. The output stays in diagnostics/, never ships.
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..');
const Rules = require('../src/rules.js'), Style = require('../src/style.js'), Art = require('../src/art.js'), Guide = require('../src/guide.js');
const fonts = Art.loadFonts({ fs: fs, path: path, gameRoot: 'D:/steam/steamapps/common/魔女黏糊笔记' });
const safe = function (s) { return s.replace(/<\/script/gi, '<\\/script'); };
const cwd = function (rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); };
const shot = 'file:///D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/diagnostics/pacing/52-attack-500.png';
function html(open) {
  return [
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>WTI diagnostics only - non-game mockup</title>',
    '<style>html,body{margin:0;width:1600px;height:900px;overflow:hidden}body{background:#2b1b15 url("' + shot + '") no-repeat 0 -30px;background-size:1616px 939px} .diag-label{position:fixed;right:8px;bottom:6px;z-index:2147483000;color:#ffe9a8;background:rgba(30,18,14,.82);padding:3px 8px;border-radius:8px;font:12px sans-serif}</style>',
    '</head><body><div class="diag-label">诊断用非实机版式图 · 背景取自只读历史截图 · 非模组实机验证</div>',
    '<script>window.__WTI_FONTS__ = ' + JSON.stringify(fonts) + ';</script>',
    '<script>' + safe(cwd('src/rules.js')) + '</script>',
    '<script>' + safe(cwd('src/style.js')) + '</script>',
    '<script>' + safe(cwd('src/guide.js')) + '</script>',
    '<script>',
    'window.GameBattle = { state: 0 };',
    'window.addEventListener("load", function () {',
    '  var rt = window.WitchTacticalInfoGuide.createGuide({ root: window, fonts: window.__WTI_FONTS__, rules: window.WitchTacticalInfoRules, style: window.WitchTacticalInfoStyle, pollMs: 0 });',
    '  window.__wtiPreview = rt; rt.start(); window.GameBattle.state = 2; rt.tick();',
    open ? '  rt.toggle(); var s = document.getElementById("witch-tactical-info-root").shadowRoot; var ins = s.querySelectorAll(".wti-input"); ins[0].value = "4"; ins[0].dispatchEvent(new Event("input", {bubbles:true})); ins[1].value = "2"; ins[1].dispatchEvent(new Event("input", {bubbles:true}));' : '',
    '});',
    '</script></body></html>'
  ].join('\n');
}
const outDir = path.join(root, 'diagnostics');
fs.writeFileSync(path.join(outDir, 'preview-open.html'), html(true), 'utf8');
fs.writeFileSync(path.join(outDir, 'preview-closed.html'), html(false), 'utf8');
console.log('diagnostic previews written; native fonts embedded in diagnostics only', !!fonts.bold, !!fonts.body);
