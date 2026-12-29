// Local single-owner production context. Every approved package freezes the
// exact script, image hashes, memory and character revision IDs reviewed.
import {createHash} from 'node:crypto';
import {uid,now,str,integer,requireThat,find} from './core.js';
const nameKey=v=>v.normalize('NFC').toLocaleLowerCase('en-US');
const ordered=v=>Array.isArray(v)?v.map(ordered):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordered(v[k])])):v;
export const digest=v=>createHash('sha256').update(JSON.stringify(ordered(v))).digest('hex');
export function upgrade(s){
 s.projects??=[];s.requests??=[];
 for(const e of s.episodes){if(!e.projectId){e.projectId=ensureProject(s,e.series).id;}}
 return s;
}
export function ensureProject(s,title){
 title=str(title,'series',200);const key=nameKey(title);let p=s.projects.find(x=>x.key===key);
 if(!p){p={id:uid(),title,key,characters:[],createdAt:now()};s.projects.push(p);}
 return p;
}
export function projectFor(s,e){return find(s.projects,e.projectId);}
export function createProject(s,a){return ensureProject(s,a.title);}
export function accessibleEpisode(s,scope,id){const e=find(s.episodes,id);requireThat(!scope||scope.has(e.projectId),'Not found');return e;}
export function accessibleProject(s,scope,id){const p=find(s.projects,id);requireThat(!scope||scope.has(p.id),'Not found');return p;}
export function chooseEpisodeProject(s,a,scope){
 const title=str(a.series,'series',200);
 if(a.projectId){const p=accessibleProject(s,scope,a.projectId);requireThat(nameKey(p.title)===nameKey(title),'Series does not match project');return p;}
 const p=s.projects.find(x=>x.key===nameKey(title));
 if(scope){requireThat(p&&scope.has(p.id),'Specify an authorized existing project');return p;}
 return p||ensureProject(s,title);
}
export function accessibleAsset(s,scope,id){
 const a=find(s.assets,id);accessibleEpisode(s,scope,a.episodeId);return a;
}
export function accessibleJob(s,scope,id){const j=find(s.jobs,id);accessibleEpisode(s,scope,j.episodeId);return j;}
export function getContext(s,p,limit=30){
 integer(limit,'limit',1,50);
 const es=s.episodes.filter(e=>e.projectId===p.id).slice(-limit);
 return {project:{id:p.id,title:p.title,createdAt:p.createdAt},characters:p.characters.map(c=>({...c.versions.at(-1),characterId:c.id,name:c.name})),episodes:es.map(e=>({id:e.id,title:e.title,phase:e.phase,createdAt:e.createdAt,approvedPackageSha256:e.approvedPackage?.sha256??null,memory:e.memory.slice(-20)})),truncated:s.episodes.filter(e=>e.projectId===p.id).length>limit};
}
export function getCharacter(p,id){const c=find(p.characters,id);return {id:c.id,name:c.name,versions:c.versions};}
export function saveCharacter(s,p,a){
 const name=str(a.name,'name',120),key=nameKey(name);
 const version=integer(a.expectedVersion,'expectedVersion',0,1000000);
 let c=p.characters.find(x=>x.key===key);
 requireThat((c?.versions.length??0)===version,'Character version changed; retrieve current profile');
 requireThat(!c||c.versions.length<1000,'Character version limit');
 requireThat(c||p.characters.length<200,'Character count limit');
 const refs=a.referenceAssetIds??[];requireThat(Array.isArray(refs)&&refs.length<=12&&new Set(refs).size===refs.length,'Invalid reference IDs');
 for(const id of refs){const r=find(s.assets,id),e=find(s.episodes,r.episodeId);requireThat(r.kind==='reference'&&e.projectId===p.id,'Reference must belong to project');}
 const record={id:uid(),version:version+1,appearance:str(a.appearance,'appearance',6000),voice:str(a.voice,'voice',4000),personality:str(a.personality,'personality',4000),referenceAssetIds:[...refs],createdAt:now()};
 if(!c){c={id:uid(),name,key,versions:[]};p.characters.push(c);}
 c.versions.push(record);return {...record,characterId:c.id,name:c.name};
}
export function packagePayload(s,e){
 const p=projectFor(s,e);
 const characters=e.seriesHandoff?e.seriesHandoff.characters.map(pin=>{const c=find(p.characters,pin.characterId),v=find(c.versions,pin.versionId);requireThat(digest(v)===pin.profileSha256,'Pinned character revision changed');for(const receipt of pin.referenceReceipts){const a=find(s.assets,receipt.assetId);requireThat(a.kind==='reference'&&a.sha256===receipt.sha256&&a.bytes===receipt.bytes&&find(s.episodes,a.episodeId).projectId===p.id,'Pinned character image changed');}return {c,v};}):p.characters.map(c=>({c,v:c.versions.at(-1)}));
 return {schemaVersion:3,projectId:p.id,episodeId:e.id,title:e.title,series:e.series,script:e.script,
  shots:e.shots.map(({id,number,duration,prompt,acceptance,references})=>({id,number,duration,prompt,acceptance,references:[...references],referenceReceipts:references.map(id=>{const a=find(s.assets,id);requireThat(a.kind==='reference'&&a.episodeId===e.id&&typeof a.sha256==='string','Reference missing integrity metadata');return {assetId:a.id,sha256:a.sha256,bytes:a.bytes};})})),
  characters:characters.map(({c,v})=>({...v,characterId:c.id,name:c.name,referenceReceipts:v.referenceAssetIds.map(id=>{const a=find(s.assets,id);requireThat(typeof a.sha256==='string','Character reference integrity missing');return {assetId:a.id,sha256:a.sha256,bytes:a.bytes};})})),memory:structuredClone(e.memory),
  ...(e.seriesHandoff?{seriesHandoff:structuredClone(e.seriesHandoff)}:{}),...(e.factoryHandoff?{factoryHandoff:structuredClone(e.factoryHandoff)}:{}),...(e.productionPlan?{productionPlan:structuredClone(e.productionPlan)}:{}),budgetCredits:e.budget,budgetUsdMicros:e.budgetUsdMicros,externalSpendingAuthorized:false};
}
export function sealPackage(s,e){
 requireThat(!e.approvedPackage,'Package already sealed');const payload=packagePayload(s,e);requireThat(Buffer.byteLength(JSON.stringify(payload))<=1024*1024,'Production package exceeds 1 MiB metadata limit');
 e.approvedPackage={payload,sha256:digest(payload),approvedAt:now()};return e.approvedPackage;
}
export function approvedPackage(e){
 requireThat(e.phase!=='draft','Owner approval required');
 requireThat(e.approvedPackage,'Legacy approval needs owner reseal before export');
 requireThat(e.approvedPackage.sha256===digest(e.approvedPackage.payload),'Approved package integrity mismatch');
 return structuredClone(e.approvedPackage);
}
export function reseal(s,a){
 const e=find(s.episodes,a.episodeId);requireThat(e.phase==='production'&&a.confirmed===true,'Owner confirmation and production required');
 return sealPackage(s,e);
}
export function recurring(s,name,args,scope,fn){
 if(args.requestId===undefined)return fn();
 const key=str(args.requestId,'requestId',120),scopeKey=scope?[...scope].sort().join(','):'all';
 // Scoping is part of the receipt; changed arguments cannot replay a mutation.
 const hash=digest(args),old=s.requests.find(x=>x.name===name&&x.key===key&&x.scopeKey===scopeKey);
 if(old){requireThat(old.hash===hash,'Idempotency conflict');return structuredClone(old.result);}
 requireThat(s.requests.length<1000,'Idempotency ledger full; owner maintenance required');
 const result=fn();requireThat(Buffer.byteLength(JSON.stringify(result))<=131072,'Idempotency receipt too large');s.requests.push({name,key,scopeKey,hash,result:structuredClone(result),createdAt:now()});return result;
}
export function costReport(e){const spentCredits=e.ledger.reduce((n,x)=>n+x.credits,0),spentUsdMicros=e.ledger.reduce((n,x)=>n+x.usdMicros,0);
 return {episodeId:e.id,budgetCredits:e.budget,spentCredits,remainingCredits:e.budget-spentCredits,budgetUsdMicros:e.budgetUsdMicros,spentUsdMicros,remainingUsdMicros:e.budgetUsdMicros-spentUsdMicros,externalSpendingAuthorized:false,ledger:e.ledger};}
