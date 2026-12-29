'use strict';
// Diagnostic-only: run the two self-contained string-decoder blocks from the recovered layer
// with a capturing eval; no game/app/DOM main is launched.
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const lines=fs.readFileSync('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchTacticalInfo/diagnostics/original-static-source-v2.txt','utf8').split('\n');
const ctx=vm.createContext({console,decodeURIComponent,encodeURIComponent,decodeURI,encodeURI,setTimeout(){},clearTimeout(){},document:{createElement(){return {appendChild(){}};},body:{appendChild(){},removeChild(){}}},createTextNode(t){return {text:String(t)};}});
ctx.window=ctx;ctx.self=ctx;ctx.globalThis=ctx; const cap=[];
ctx.__eval=function(code){if(typeof code!=='string')return code;cap.push(code);return vm.runInContext(code,ctx,{timeout:10000});}; ctx.eval=ctx.__eval;
for(const n of [86706,86768]){const line=lines[n-1].replace(/\r$/,'');const before=cap.length;try{vm.runInContext('(function(){\n'+line+'\n})',ctx,{timeout:30000});console.log('line',n,'ok new evals',cap.length-before);}catch(e){console.log('line',n,'ERR',String(e.message).slice(0,200),'evals',cap.length-before);}}
const ks=Object.keys(ctx).filter(k=>/^_/.test(k));console.log('keys',ks.length,'captured evals',cap.length,'chars',cap.reduce((a,b)=>a+b.length,0));
const big=ks.map(k=>[k,typeof ctx[k]==='string'?ctx[k].length:typeof ctx[k]]).sort((a,b)=>b[1]-a[1]);console.log('big',JSON.stringify(big.slice(0,8)));
const out=path.join(__dirname,'decoded-custom');fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'decoded-all.txt'),cap.map((c,i)=>'\n/* ===== captured eval #'+i+' len='+c.length+' ===== */\n'+c).join('\n'),'utf8');
let i=0;for(const [k,v] of big){if(typeof ctx[k]==='string'&&ctx[k].length>800){fs.writeFileSync(path.join(out,'ctx-'+k+'.txt'),ctx[k],'utf8');console.log('saved',k,ctx[k].length,JSON.stringify(ctx[k].slice(0,110)),JSON.stringify(ctx[k].slice(-110)));}}