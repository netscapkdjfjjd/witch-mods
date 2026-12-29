const fs=require('fs');
const p=process.argv[2]; const o=JSON.parse(fs.readFileSync(p,'utf8'));
if(Array.isArray(o)){ console.log('ARRAY',o.length); for(const [i,v] of o.entries()) console.log(i,typeof v, v&&typeof v==='object'?Object.keys(v).slice(0,30):String(v).slice(0,110)); }
else { console.log('OBJECT keys',Object.keys(o).length); for(const k of Object.keys(o)){ const v=o[k]; let d=v&&typeof v==='object'?(Array.isArray(v)?'array '+v.length:'object '+Object.keys(v).slice(0,16).join(',')):String(v).slice(0,160).replace(/\s+/g,' '); console.log(k,typeof v,d); } }