const j=require('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json'); const ks=Object.keys(j);
const groups={}; for(const k of ks){const a=k.split('/'); const g=a.slice(0,4).join('/'); groups[g]=(groups[g]||0)+1;} console.log(groups);
console.log('non-numeric custom', ks.filter(k=>k.includes('/custom/')&&!/\/cmd\/cmd|\/cmd\/[^/]*\d+\.json$/.test(k)).slice(0,80));
console.log('ui list',ks.filter(k=>k.includes('/ui/data/')).length);
for(const k of ks.filter(k=>/ui\/data\/ui(?:1|2|3|4|5|6|7|8|9|10|11|12)\.json$/.test(k))){console.log(k,Object.keys(j[k]));}