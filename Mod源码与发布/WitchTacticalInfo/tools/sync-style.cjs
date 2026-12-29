'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const css=fs.readFileSync(path.join(root,'src','guide.css'),'utf8');
const file=path.join(root,'src','style.js');
const old=fs.readFileSync(file,'utf8');
const replaced=old.replace(/var BASE_CSS = (".*");/,()=> 'var BASE_CSS = '+JSON.stringify(css)+';');
if(replaced===old&&!old.includes(JSON.stringify(css)))throw new Error('BASE_CSS anchor not found');
fs.writeFileSync(file,replaced,'utf8');console.log('style.js synced',css.length,'bytes of CSS');