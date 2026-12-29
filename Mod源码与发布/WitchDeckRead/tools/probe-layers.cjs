const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = path.resolve(__dirname, '..');
const srcPath = 'D:/steam/steamapps/common/魔女黏糊笔记/script.js';
const s = fs.readFileSync(srcPath, 'utf8');
let captured = [];
const injected = [];
function fakeNode(tag,text) { const node = {tag, text: text || '', children: [], attrs: {}, style: {}, appendChild(c) { node.children.push(c); if(c && c.text) node.text += c.text; return c; }, setAttribute(k,v){node.attrs[k]=v;}, getAttribute(k){return node.attrs[k];}, addEventListener(){}, removeChild(c){ const i=node.children.indexOf(c); if(i>=0) node.children.splice(i,1); return c; }}; if(tag==='script') injected.push(node); return node; }
const sandbox = {}; sandbox.document = { createElement(tag){ return fakeNode(tag); }, createTextNode(t){ return fakeNode('#text', t); }, body: fakeNode('body'), documentElement: fakeNode('html'), addEventListener(){}, getElementsByTagName(){ return []; }, head: fakeNode('head') }; sandbox.setTimeout = function(){}; sandbox.console = console;
const ctx = vm.createContext(sandbox);
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox;
sandbox.eval = function(code) {
  captured.push(String(code));
  // Only evaluate decoder preambles / expressions, never a complete game bundle wholesale.
  if (String(code).includes('function main()') && String(code).length > 100000) return undefined;
  return vm.runInContext(String(code), ctx, {timeout: 3000});
};
try { vm.runInContext(s, ctx, {timeout: 8000, filename:'gc-wrapper.js'}); } catch(e) { console.log('stopped:', e.name, String(e.message).slice(0,180)); }
console.log('captures', captured.length, captured.map(x=>x.length).join(','));
captured.forEach((code,i)=>fs.writeFileSync(path.join(root,'research','eval-'+String(i).padStart(2,'0')+'.txt'), code));
for (let i=0;i<captured.length;i++) console.log(i, captured[i].length, JSON.stringify(captured[i].slice(0,130)));
for (let i=0;i<injected.length;i++){ console.log('SCRIPT', i, injected[i].text.length, JSON.stringify(injected[i].text.slice(0,100))); fs.writeFileSync(path.join(root,'research','decoded-'+i+'.js'), injected[i].text); }
console.log('injected count', injected.length);
for (const k of Object.getOwnPropertyNames(sandbox)) { let v; try{v=sandbox[k];}catch(e){continue;} if(typeof v==='string'&&v.length>500) console.log('LONGPROP',k,v.length,JSON.stringify(v.slice(0,80))); }
