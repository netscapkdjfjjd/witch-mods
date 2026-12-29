const j=require('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json');
const u=j['asset/json/ui/data/ui22.json'];
console.log(Object.keys(u));
console.log(Object.keys(u).slice(0,25));
function walk(v,path,depth){if(!v||!Array.isArray(v))return; for(const item of v){if(!item||typeof item!=='object')continue; const name=item.name||item.compName||''; const next=path.concat([name||'['+(item.type||item.compType||'?')+']']); const kind=item.type||item.compType||item.className||''; if(item.name||kind){ const txt=item.text===undefined?'':' text='+JSON.stringify(item.text).slice(0,85); const font=item.fontSize!==undefined?' fs='+item.fontSize:''; console.log(' '.repeat(depth)+next[next.length-1]+(item.x!==undefined?' @'+item.x+','+item.y:'')+(item.width!==undefined?' '+item.width+'x'+item.height:'')+(kind?' ['+kind+']':'')+font+txt); } for(const key of ['children','childrens','childList','sons']){ if(Array.isArray(item[key])) walk(item[key],next,depth+1); } }}
console.log('--- root shape');
const r=u; console.log('root',typeof r.root, Object.keys(r.root).slice(0,20));
walk([r.root],['root'],0);