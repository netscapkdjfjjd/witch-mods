const fs=require('fs');
const j=JSON.parse(fs.readFileSync('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json','utf8'));
const groups={};for(const k of Object.keys(j)){const parts=k.split('/');const g=parts.slice(0,Math.min(parts.length-1,5)).join('/');groups[g]=(groups[g]||0)+1;}
console.log(Object.entries(groups).filter(([k])=>k.includes('server')||k.includes('custom')).slice(0,100).map(x=>x.join(': ')).join('\n'));
const terms=process.argv.slice(2);
for(const term of terms){let hits=[];for(const k of Object.keys(j)){const s=JSON.stringify(j[k]);let idx=s.indexOf(term);if(idx>=0)hits.push([k,s.length,idx,s.slice(Math.max(0,idx-70),idx+160)]);}console.log('\nTERM',term,'KEYS',hits.length);for(const h of hits.slice(0,12))console.log(h[0],h[1],'@',h[2],h[3]);}
