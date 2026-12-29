const fs=require('fs');
const j=JSON.parse(fs.readFileSync('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json','utf8'));
for(const id of [4002,4001,4005,3003]){const k='asset/json/ui/data/ui'+id+'.json';if(!j[k])continue;const v=j[k];console.log('\nUI',id,JSON.stringify(v).slice(0,1300));}
const a=j['asset/json/ui/uiList.json'].list;for(const [g,ar] of Object.entries(a)){if(g==='4'||g==='5')console.log('GROUP',g,JSON.stringify(ar).slice(0,1800));}
for(const k of Object.keys(j).filter(k=>/language|lang|text|string/i.test(k)).slice(0,50))console.log('LOC?',k,JSON.stringify(j[k]).slice(0,100));
