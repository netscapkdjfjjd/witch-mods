const fs=require('fs'),vm=require('vm'); const raw=fs.readFileSync(process.argv[2],'utf8'); const cap=fs.readFileSync(process.argv[3],'utf8');
const at=raw.indexOf(cap); console.log({at,len:cap.length,rawlen:raw.length,total:at+cap.length});
console.log('AFTER CAPTURE:\n'+raw.slice(at+cap.length,at+cap.length+3500)); console.log('\n---END RAW---\n'+raw.slice(-1200));