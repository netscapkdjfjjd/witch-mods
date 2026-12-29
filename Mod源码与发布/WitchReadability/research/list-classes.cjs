const fs=require('fs');const L=fs.readFileSync('D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt','utf8').split(/\r?\n/);
let counts={};for(let i=67000;i<L.length;i++){let m=L[i].trim().match(/^([A-Za-z_$][\w$]*)\.prototype\.([\w$]+)\s*=/);if(m){counts[m[1]]=(counts[m[1]]||0)+1;}}
console.log(Object.entries(counts).filter(([k,v])=>v>=5).map(([k,v])=>k+':'+v).join(', '));
console.log('--- class names 90000+');for(let i=90000;i<L.length;i++){let m=L[i].trim().match(/^var ([A-Za-z_$][\w$]*) = \(function \(_super\)/);if(m)console.log((i+1)+' '+m[1]);}