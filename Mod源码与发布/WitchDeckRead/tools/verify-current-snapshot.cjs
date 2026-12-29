'use strict';
// Read-only provenance audit. Writes nothing to stdout except one JSON report; caller may redirect it.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const G=process.argv[2]||'D:/steam/steamapps/common/魔女黏糊笔记/asset/json';
const snapPath=process.argv[3]||'D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json';
const raw=fs.readFileSync(snapPath),snap=JSON.parse(raw),keys=Object.keys(snap);
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const loose=[];
function walk(dir){for(const d of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,d.name);if(d.isDirectory())walk(p);else loose.push({p,rel:'asset/json/'+path.relative(G,p).split(path.sep).join('/')});}}
walk(G);
const snapSet=new Set(keys),diskSet=new Set(loose.map(f=>f.rel));
const overlap=loose.filter(f=>snapSet.has(f.rel)).map(f=>f.rel),snapshotOnly=keys.filter(k=>!diskSet.has(k));
const countPrefixes=arr=>{const out={};for(const k of arr){const p=k.split('/').slice(0,3).join('/');out[p]=(out[p]||0)+1;}return out;};
const cfg=snap['asset/json/config.json']||{},resource=path.join(G,'startup.json'),resourceStat=fs.statSync(resource),snapStat=fs.statSync(snapPath);
console.log(JSON.stringify({
  auditedAt:new Date().toISOString(),
  snapshot:{path:snapPath,bytes:raw.length,sha256:sha(raw),modified:snapStat.mtime.toISOString(),topLevelKeys:keys.length,namespaces:countPrefixes(keys)},
  currentResource:{path:resource,bytes:resourceStat.size,sha256:sha(fs.readFileSync(resource)),modified:resourceStat.mtime.toISOString(),decryptedByThisAudit:false},
  looseInstalledAssets:{root:G,files:loose.length,plaintextJson:loose.filter(f=>f.rel!=='asset/json/startup.json').length,namespaces:countPrefixes(loose.map(f=>f.rel))},
  directComparison:{overlapKeys:overlap.length,valuesCompared:0,reason:'Loose files are animation/avatar/scene/data and server/scene; snapshot keys are config/dialog/custom/ui and other server paths. No shared archive record can be independently compared.'},
  metadataConsistency:{snapshotRecordedAfterResourceModificationSeconds:Math.round((snapStat.mtimeMs-resourceStat.mtimeMs)/1000),hashTieToCurrentEncryptedResource:false},
  embeddedConfig:{CREATED_GC_VERSION:cfg.CREATED_GC_VERSION,RELEASE_TEMPLATE_GC_VERSION:cfg.RELEASE_TEMPLATE_GC_VERSION,gameVersion:cfg.gameVersion,gameProjectName:cfg.gameProjectName,templateVersionID:cfg.templateVersionID,note:'These are project-template fields, not a verified vendor release semver.'}
},null,2));
