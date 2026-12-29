const fs=require('fs');const j=JSON.parse(fs.readFileSync('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json','utf8'));
const ks=Object.keys(j).filter(k=>/vari|switch|game|save|global|list/i.test(k)&&!k.includes('customModule/'));console.log(ks.length,ks.join('\n'));
const depths={};for(const k of Object.keys(j)){const parts=k.split('/');let pre=parts.slice(0,Math.min(5,parts.length-1)).join('/');depths[pre]=(depths[pre]||0)+1;}console.log('\nGROUPS',Object.keys(depths).length);for(const [k,n] of Object.entries(depths))if(!k.includes('customModule/'))console.log(n,k);
