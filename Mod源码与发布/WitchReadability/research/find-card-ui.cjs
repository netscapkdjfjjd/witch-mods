const j=require('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json');
const ks=Object.keys(j).filter(k=>k.startsWith('asset/json/custom/'));
const g={};for(const k of ks){const p=k.split('/').slice(3,-1).join('/')||'(root)';g[p]=(g[p]||0)+1;} console.log(g);
for(const k of ks.filter(k=>/卡牌|状态|说明|tips/i.test(k)))console.log(k,JSON.stringify(j[k]).slice(0,200));
console.log('---UI trees containing card/tips names');
for(const k of Object.keys(j).filter(k=>k.includes('/ui/data/'))){const x=j[k];const hits=[];function walk(n){if(!n||typeof n!=='object')return;if(/卡牌|卡面|tips|提示|说明|描述|效果|词条|状态栏/.test(n.name||'')||(n.type==='UIString'&&/\$|卡牌|状态/.test(n.text||'')))hits.push((n.type||'')+':'+(n.name||'')+'@'+n.x+','+n.y+' w'+n.width+' h'+n.height+(n.fontSize?' font'+n.fontSize:'')+' '+(n.image||'').slice(0,90)+' '+(n.text||'').slice(0,40));for(const c of n.children||[])walk(c);}walk(x.root);if(hits.length)console.log(k, '\n  '+hits.slice(0,18).join('\n  '));}