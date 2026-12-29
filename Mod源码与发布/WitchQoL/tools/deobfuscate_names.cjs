const fs=require('fs'),vm=require('vm'),path=require('path');
const raw=fs.readFileSync(process.argv[2],'utf8'); const cap=fs.readFileSync(process.argv[3],'utf8'); const out=process.argv[4];
const sandbox={}; const ctx=vm.createContext(sandbox); vm.runInContext(cap,ctx,{timeout:5000});
const map={}; for(const k of Object.getOwnPropertyNames(sandbox)){if(typeof sandbox[k]==='string') map[k]=sandbox[k];}
console.log('string mapping',Object.keys(map).length);
const at=raw.indexOf(cap); let rest=raw.slice(at+cap.length); console.log('marker',JSON.stringify(rest.slice(0,4))); rest=rest.slice(3);
rest=rest.replace(/[A-Za-z_$][\w$]*/g,(name)=>Object.prototype.hasOwnProperty.call(map,name)?JSON.stringify(map[name]):name);
fs.writeFileSync(out,rest,'utf8'); console.log('wrote',out,'chars',rest.length); console.log(rest.slice(0,4500));