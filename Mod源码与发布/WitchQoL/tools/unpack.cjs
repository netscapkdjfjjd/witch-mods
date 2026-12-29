// Static unpacker. Shadow direct eval with a recording wrapper that delegates indirectly, so decoder layers can run without starting the game.
const fs=require('fs'), path=require('path'), vm=require('vm');
const input=process.argv[2], outDir=process.argv[3];
fs.mkdirSync(outDir,{recursive:true});
let src=fs.readFileSync(input,'utf8').replace(/^\uFEFF/,'');
const max=Number(process.argv[4]||12); let calls=[];
const hook=function(x){
  let s=String(x); let i=calls.length; calls.push(s);
  console.log('eval call',i,'chars',s.length,'head',JSON.stringify(s.slice(0,160)));
  fs.writeFileSync(path.join(outDir,'capture_'+String(i).padStart(2,'0')+'.js'),s,'utf8');
  if(i>=max-1) return undefined;
  return (0,eval)(s);
};
const wrapped='(function(eval){\n'+src+'\n})';
try{ const fn=vm.runInThisContext(wrapped,{filename:'obfuscated-stage.js',timeout:20000}); fn(hook); }catch(e){ console.log('run error',e.name,e.message,(e.stack||'').split('\n').slice(0,4).join(' | ')); }
console.log('total calls',calls.length);
fs.writeFileSync(path.join(outDir,'manifest.json'),JSON.stringify(calls.map((x,i)=>({capture:i,chars:x.length,head:x.slice(0,120)})),null,2));