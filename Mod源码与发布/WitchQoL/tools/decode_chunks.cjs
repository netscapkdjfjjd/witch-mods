const fs=require('fs'); const s=fs.readFileSync(process.argv[2],'utf8'); const out=process.argv[3];
const re=/`([^`]*)`/g; let m,parts=[]; while((m=re.exec(s))){let raw=m[1]; let dec; try{dec=decodeURIComponent(raw)}catch(e){dec='DECODE_ERR '+e.message+' '+raw.slice(0,100)} parts.push({rawLen:raw.length,dec,at:m.index});}
console.log('template parts',parts.length,'decoded total',parts.reduce((a,p)=>a+p.dec.length,0));
for(let i=0;i<parts.length;i++){console.log(i,'raw',parts[i].rawLen,'dec',parts[i].dec.length,'at',parts[i].at,'HEAD',JSON.stringify(parts[i].dec.slice(0,180)),'TAIL',JSON.stringify(parts[i].dec.slice(-160)));}
fs.writeFileSync(out,parts.map(p=>p.dec).join(''),'utf8');