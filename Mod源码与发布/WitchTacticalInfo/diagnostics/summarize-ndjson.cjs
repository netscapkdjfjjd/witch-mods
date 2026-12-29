const fs=require('fs'),readline=require('readline');
const file=process.argv[2]; const kinds=new Map(); let n=0;
const rl=readline.createInterface({input:fs.createReadStream(file),crlfDelay:Infinity});
rl.on('line',function(line){n++;let o;try{o=JSON.parse(line);}catch(e){return;}const k=o.kind||o.type||'?';if(!kinds.has(k))kinds.set(k,{count:0,samples:[]});const v=kinds.get(k);v.count++;if(v.samples.length<2)v.samples.push(line);});
rl.on('close',function(){console.log('lines',n);for(const [k,v] of kinds){console.log('\n### '+k+' count='+v.count);for(const s of v.samples)console.log(s.slice(0,2400));}});