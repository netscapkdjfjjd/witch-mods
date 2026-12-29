const fs=require('fs'); const o=JSON.parse(fs.readFileSync('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchPace/diagnostics/runtime-source-dump.json','utf8'));
console.log('NAMES',o.names.join(', '));
for(const k of Object.keys(o.data)){const v=o.data[k]; console.log('KEY',k,typeof v, v&&typeof v==='object'?Object.keys(v).length:0); }
for(const k of ['battleProps','actionConstants']){console.log('=== '+k+' ==='); console.log(JSON.stringify(o.data[k]).slice(0,5500));}
for(const k of ['battle','action']){const v=o.data[k]; console.log('=== '+k+' ==='); for(const n of Object.keys(v)){console.log(n, String(v[n]).length, String(v[n]).slice(0,100).replace(/\n/g,' '));}}