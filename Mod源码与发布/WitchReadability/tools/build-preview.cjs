'use strict';
// Developer-only preview builder. Reads the installed game's encrypted textures in memory,
// writes decoded preview copies under this project, and never writes to the game or sibling mods.
const fs=require('node:fs'), path=require('node:path');
const mod=require('../src/witch-readability.js');
const I=mod._internals, G='D:/steam/steamapps/common/魔女黏糊笔记';
const out=path.join(__dirname,'..','preview','assets'); fs.mkdirSync(out,{recursive:true});
for(const [src,dst] of [['asset/image/UI/状态说明框.png','status-frame.png'],['asset/image/UI/深灰圆角矩形.png','dark-rounded.png']]){
 const raw=fs.readFileSync(path.join(G,src)); const bytes=I.decodeTexture(raw); if(!bytes) throw Error('decode failed: '+src); fs.writeFileSync(path.join(out,dst),bytes);
}
for(const f of ['Source_Han_Sans.ttf','站酷快乐体2016修订版.ttf','荆南波波黑-Bold.ttf']) fs.copyFileSync(path.join(G,'asset/font',f),path.join(out,f));
console.log('preview assets ready in '+out);
