const j=require('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json');
const ks=Object.keys(j); console.log('count',ks.length);
const groups={};for(const k of ks){const p=k.split('/').slice(0,3).join('/');groups[p]=(groups[p]||0)+1;} console.log(groups);
for(const k of ks.filter(k=>k.includes('/ui/')&&!k.includes('uiList')).slice(0,210)){console.log(k,typeof j[k],Array.isArray(j[k])?'array '+j[k].length:JSON.stringify(j[k]).slice(0,90));}
for(const k of ks.filter(k=>k.includes('/command/')).slice(0,12)){console.log(k,typeof j[k],Array.isArray(j[k])?'array '+j[k].length:JSON.stringify(j[k]).slice(0,90));}
console.log('custom sample');for(const k of ks.filter(k=>k.includes('/custom/')).slice(0,12)){console.log(k,typeof j[k],Array.isArray(j[k])?'array '+j[k].length:JSON.stringify(j[k]).slice(0,90));}