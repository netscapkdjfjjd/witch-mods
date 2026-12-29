const fs=require('fs');const j=JSON.parse(fs.readFileSync('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json','utf8'));
for(const k of Object.keys(j).filter(k=>k.includes('/variable/')||k.includes('customPlayerData')||k.includes('customWorldData')||k.includes('customGlobalData')||k.includes('dataStructure'))){const s=JSON.stringify(j[k]);console.log(k,s.length,s.slice(0,260));}
