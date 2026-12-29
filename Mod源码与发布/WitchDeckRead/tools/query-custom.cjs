const fs=require('fs');const j=JSON.parse(fs.readFileSync('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json','utf8'));
for(const pre of ['asset/json/custom/','asset/json/custom/cmd/','asset/json/custom/dataStructure/']){const ks=Object.keys(j).filter(k=>k.startsWith(pre)&&k.slice(pre.length).indexOf('/')<0);console.log(pre,ks.length,ks.slice(0,30));}
for(const k of Object.keys(j).filter(k=>k.startsWith('asset/json/custom/cmd/')).slice(0,4)){let s=JSON.stringify(j[k]);console.log('\n',k,s.length,s.slice(0,900));}
for(const k of Object.keys(j).filter(k=>k.startsWith('asset/json/custom/')&&k.split('/').length===5)){let s=JSON.stringify(j[k]);console.log(k,s.length,s.slice(0,200));}
