const fs=require('fs'); const s=fs.readFileSync('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchTacticalInfo/diagnostics/original-static-source.js','utf8'); const lines=s.split('\n');
for(let i=86700;i<Math.min(lines.length,86800);i++){console.log(i+1,'len='+lines[i].length,JSON.stringify(lines[i].slice(0,350)));}
console.log('TOTAL',lines.length);