const j=require('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json');
const list=j['asset/json/ui/uiList.json']; console.log(Object.keys(list)); console.log(JSON.stringify(list).slice(0,1600));
const l=list.list; if(l)for(let i=0;i<l.length;i++){console.log(i,JSON.stringify(l[i]).slice(0,220));}
console.log('--- fonts'); console.log(JSON.stringify(j['asset/json/config.json'].FONTS));