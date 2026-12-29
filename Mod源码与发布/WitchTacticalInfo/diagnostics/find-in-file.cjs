const fs=require('fs');
const [file,pat,width='160',max='12']=process.argv.slice(2); const s=fs.readFileSync(file,'utf8');
const re=new RegExp(pat,'g'); let m,n=0; const seen=[];
while((m=re.exec(s))&&n<Number(max)){n++;const a=Math.max(0,m.index-Number(width)); console.log('HIT '+n+' @'+m.index+': '+s.slice(a,m.index+m[0].length+Number(width)).replace(/\r?\n/g,' ⏎ ').slice(0,Number(width)*2+120));}
console.log('HITS_SHOWN',n,'LEN',s.length);