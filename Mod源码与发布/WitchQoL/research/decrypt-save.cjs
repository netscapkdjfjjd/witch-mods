'use strict';
const fs=require('fs'),crypto=require('crypto'),zlib=require('zlib');
function decryptZipAes(buf,password){
  if(buf.readUInt32LE(0)!==0x04034b50) throw Error('not local zip');
  const flags=buf.readUInt16LE(6), method=buf.readUInt16LE(8), usize=buf.readUInt32LE(22), nl=buf.readUInt16LE(26), el=buf.readUInt16LE(28);
  let csize=buf.readUInt32LE(18);
  if((flags&8)||csize===0){let e=buf.length-22; while(e>=0&&buf.readUInt32LE(e)!==0x06054b50)e--; if(e<0)throw Error('no zip directory'); let c=buf.readUInt32LE(e+16); if(buf.readUInt32LE(c)!==0x02014b50)throw Error('bad zip central directory'); csize=buf.readUInt32LE(c+20);}
  if(!(flags&1)||method!==99) throw Error('not encrypted AES zip');
  let off=30+nl, end=off+el, aes=null;
  while(off+4<=end){const id=buf.readUInt16LE(off),sz=buf.readUInt16LE(off+2);if(id===0x9901)aes={version:buf.readUInt16LE(off+4),vendor:buf.slice(off+6,off+8).toString(),strength:buf[off+8],method:buf.readUInt16LE(off+9)};off+=4+sz;}
  if(!aes||aes.vendor!=='AE') throw Error('unsupported AES');
  const dataOff=30+nl+el, saltLen=aes.strength===3?16:aes.strength===2?12:8, keyLen=aes.strength===3?32:aes.strength===2?24:16;
  const salt=buf.slice(dataOff,dataOff+saltLen), verifier=buf.slice(dataOff+saltLen,dataOff+saltLen+2);
  const cipher=buf.slice(dataOff+saltLen+2,dataOff+csize-10), auth=buf.slice(dataOff+csize-10,dataOff+csize);
  const k=crypto.pbkdf2Sync(Buffer.from(password,'utf8'),salt,1000,keyLen*2+2,'sha1');
  const aesKey=k.slice(0,keyLen), hmacKey=k.slice(keyLen,keyLen*2);
  if(!k.slice(keyLen*2).equals(verifier)) throw Error('password verifier mismatch');
  const mac=crypto.createHmac('sha1',hmacKey).update(cipher).digest().slice(0,10); if(!mac.equals(auth)) throw Error('auth mismatch');
  const blocks=Math.ceil(cipher.length/16), counters=Buffer.alloc(blocks*16); for(let i=0;i<blocks;i++)counters.writeUInt32LE(i+1,i*16);
  const ecb=crypto.createCipheriv('aes-256-ecb',aesKey,null); ecb.setAutoPadding(false); const stream=Buffer.concat([ecb.update(counters),ecb.final()]);
  const plain=Buffer.alloc(cipher.length); for(let i=0;i<cipher.length;i++)plain[i]=cipher[i]^stream[i];
  if(aes.method===8)return zlib.inflateRawSync(plain); if(aes.method===0)return plain; throw Error('method '+aes.method);
}
if(require.main===module){if(process.argv.length>=4){try{const out=decryptZipAes(fs.readFileSync(process.argv[2]),process.argv[4]||'gc_zip'); fs.writeFileSync(process.argv[3],out); console.log('decoded bytes',out.length,'head',JSON.stringify(out.toString('utf8',0,170)));}catch(e){console.error(e.message);process.exitCode=1;}}else{console.log('usage: input output [password]');}}
module.exports={decryptZipAes};