'use strict';
// Offline design review only: embeds the BUILT release artifact, never contacts the game.
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const script = fs.readFileSync(path.join(root, 'release/DeckRead/mod/DeckRead/script.js'), 'utf8');
const html = [
'<!doctype html>', '<html lang="zh-CN"><head><meta charset="utf-8"><title>牌意速查 · 离线预览</title>',
'<style>html,body{margin:0;min-height:100%;background:#160f1d}body:after{content:"离线浏览器预览 · 非游戏运行截图";position:fixed;left:18px;bottom:12px;color:#a794ae;font:12px sans-serif}</style>',
'</head><body>', '<script>', script.replace(/<\/script/gi, '<\\/script'), '</script>',
'<script>setTimeout(function(){window.WitchDeckRead.open();},0);</script>', '</body></html>'
].join('\n');
const out = path.join(root, 'release/DeckRead/preview.html'); fs.writeFileSync(out, html, 'utf8'); console.log(out);
