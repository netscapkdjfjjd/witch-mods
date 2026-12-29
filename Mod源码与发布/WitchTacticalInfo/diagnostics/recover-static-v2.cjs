'use strict';
// Diagnostic-only: capture the exact URL-encoded s=`...` payloads from the recorded layer.
const fs=require('node:fs'); const raw=fs.readFileSync('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/stages/readable_stage1.js','utf8');
const re=/(?:s=|s = )`([^`]*)`/g; let m; const chunks=[];
while((m=re.exec(raw))){try{chunks.push(decodeURIComponent(m[1]));}catch(e){chunks.push('/*decodefail:'+e.message+'*/');}}
const txt=chunks.join(''); console.log('chunks',chunks.length,'chars',txt.length,'lines',txt.split('\n').length);
console.log('HEAD',JSON.stringify(txt.slice(0,120))); console.log('TAIL',JSON.stringify(txt.slice(-250)));
for(const needle of ['oldGUI_BattleInit','mod_start','showHitEffect = isHit','String.fromCharCode','battleCommandType','%ue','\\u003c']){console.log(needle,txt.includes(needle));}
const lines=txt.split('\n'); for(let i=0;i<lines.length;i++){if(lines[i].includes('String.fromCharCode'))console.log('CHARCODE line',i+1,'len',lines[i].length,JSON.stringify(lines[i].slice(0,80)));}
fs.writeFileSync('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchTacticalInfo/diagnostics/original-static-source-v2.txt',txt,'utf8');