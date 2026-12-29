const fs=require('fs'),path=require('path');
const source='D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json';
const raw=JSON.parse(fs.readFileSync(source,'utf8'));
const entries=Object.keys(raw).filter(k=>/^asset\/json\/custom\/customModule\/12\/cm\d+\.json$/.test(k)).map(k=>({id:raw[k].id,raw:raw[k]})).filter(e=>e.raw&&e.raw.attrs).sort((a,b)=>a.id-b.id);
const val=(r,f)=>{const x=r.raw.attrs[f];return x&&typeof x.value==='string'?x.value.replace(/\r\n/g,'\n').trim():''};
const cards=entries.filter(e=>val(e,'intro')).map(e=>({id:e.id,name:path.basename(val(e,'icon')||'').replace(/\.png$/i,'')||('卡牌 #'+e.id),intro:val(e,'intro'),icon:val(e,'icon')}));
const defs=new Map();
for(const e of entries){for(const [flag,inf] of [['gjc1','intro1'],['gjc2','intro2']]){if(e.raw.attrs[flag]&&e.raw.attrs[flag].value===true){const s=val(e,inf);const m=/^【([^】]+)】(.+)$/s.exec(s);if(m&&!defs.has(m[1]))defs.set(m[1],{term:m[1],definition:m[2].trim(),firstId:e.id});}}}
const keywords=[];for(const [term,d] of defs){const sources=entries.filter(e=>{const a=e.raw.attrs;return (a.gjc1&&a.gjc1.value===true&&val(e,'intro1')===('【'+term+'】'+d.definition))||(a.gjc2&&a.gjc2.value===true&&val(e,'intro2')===('【'+term+'】'+d.definition));}).map(e=>e.id);keywords.push({term,definition:d.definition,defined:true,definitionCards:sources,cards:cards.filter(c=>c.intro.includes(term)).map(c=>c.id)});}
keywords.sort((a,b)=>a.term.localeCompare(b.term,'zh-Hans-CN'));
for(const c of cards)c.keywords=keywords.filter(k=>c.intro.includes(k.term)).map(k=>k.term);
const catalog={meta:{schema:1,title:'魔女黏糊笔记',observedVersion:'v1.14',source:'静态解密项目数据副本 startup-research.json；只读取资产，不连接游戏进程',snapshot:'2026-12-27',cardSlots:entries.length,describedCards:cards.length},keywords,cards};
for(const [out,obj] of [['D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchDeckRead/src/catalog.json',catalog],['D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchDeckRead/tests/fixtures/catalog.json',catalog]]){fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(obj,null,2)+'\n','utf8');}
console.log('entries',entries.length,'cards',cards.length,'with icon',cards.filter(c=>c.icon).length,'keywords',keywords.length,'defined',keywords.filter(k=>k.defined).length);for(const k of keywords)console.log((k.defined?'DEF':'USE')+' '+k.term+' | '+(k.definition||'').slice(0,105)+' | defs='+k.definitionCards.length+' uses='+k.cards.length);
console.log('MULTILINE_DEFS',keywords.filter(k=>k.definition.includes('\n')).map(k=>k.term));
console.log('ODD_DEFS',keywords.filter(k=>k.defined&&k.definition.length>170).map(k=>k.term+':'+k.definition.length));
