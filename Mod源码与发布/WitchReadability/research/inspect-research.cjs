const fs=require('fs'); const p='D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json';
const j=JSON.parse(fs.readFileSync(p,'utf8'));
function show(v,d=0){ if(d>2) return typeof v; if(Array.isArray(v)) return {array:v.length,first:v.slice(0,3).map(x=>show(x,d+1))}; if(v&&typeof v==='object'){const o={}; for(const k of Object.keys(v).slice(0,30)) o[k]=show(v[k],d+1); return o;} if(typeof v==='string') return v.slice(0,100)+'...('+v.length+')'; return v;}
console.log(JSON.stringify(show(j),null,2).slice(0,15000));