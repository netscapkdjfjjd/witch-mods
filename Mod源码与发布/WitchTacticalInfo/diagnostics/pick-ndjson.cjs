const fs=require('fs'),readline=require('readline');
const file=process.argv[2];const kinds=new Map();const picks=(process.argv[3]||'').split(',').filter(Boolean);
const rl=readline.createInterface({input:fs.createReadStream(file),crlfDelay:Infinity});
rl.on('line',line=>{let o;try{o=JSON.parse(line);}catch(e){return;}const k=o.kind||o.type||'?';if(!kinds.has(k))kinds.set(k,{count:0,samples:[]});const v=kinds.get(k);v.count++;if(picks.includes(k)&&v.samples.length<4)v.samples.push(line);});
rl.on('close',()=>{for(const [k,v] of kinds){console.log(k+' '+v.count);if(picks.includes(k)){for(const s of v.samples)console.log('  '+s.slice(0,2000));}}});