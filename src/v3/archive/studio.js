// Owner-local metadata only: no network, file reads, model calls or MCP operations.
import {requireThat,str,integer,event} from '../core.js';
import {digest} from '../production.js';

const kinds=['microdrama','animation','other'];
const artifacts=['source','video','screenplay','storyboard','checkpoint','render_input','manifest','subtitle','audio','other'];
function shape(v,keys,label){
 requireThat(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k)),label+' fields invalid');
 return v;
}
function one(v,values,label){requireThat(values.includes(v),label+' invalid');return v;}
function language(v,label,none=false){
 requireThat(typeof v==='string'&&((none&&v==='none')||(v!=='none'&&/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/.test(v))),label+' invalid');return v;
}
// A portable archive contains opaque identifiers and descriptive metadata, never
// live URLs, access tokens or private keys. This is a conservative detector,
// not a substitute for the owner's review (unknown credential formats exist).
const secretLike = /(?:\b(?:https?|file|ssh|ftp):\/\/|\b(?:gh[pousr]_[A-Za-z0-9_]{12,}|github_pat_[A-Za-z0-9_]{12,}|xox[baprs]-[A-Za-z0-9-]{8,}|(?:sk|ak|as)-[A-Za-z0-9_-]{16,}|AKIA[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{25,})\b|\bBearer\s+\S+|\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:api[_ -]?key|token[_ -]?(?:secret|id)|password|secret[_ -]?key|access[_ -]?token)\s*[:=]\s*\S+)/i;
function noSecrets(s,label){requireThat(!secretLike.test(s),label+' contains a URL or credential-like value');return s;}
function clean(v,label,max){const s=str(v,label,max).normalize('NFC');requireThat(!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v),label+' control characters');return noSecrets(s,label);}
function list(v,label,max,min=0){requireThat(Array.isArray(v)&&v.length>=min&&v.length<=max,label+' count invalid');return v;}
function opaque(v,label,max=200){requireThat(typeof v==='string'&&v.length<=max&&/^[A-Za-z0-9][A-Za-z0-9_~-]*$/.test(v),label+' must be an opaque reference, not a URL or path');return noSecrets(v,label);}
function normalizedArtifact(v){
 shape(v,['name','kind','ref','sha256','bytes'],'artifact');
 const a={name:clean(v.name,'artifact name',180),kind:one(v.kind,artifacts,'artifact kind')};
 if(v.ref!==undefined)a.ref=opaque(v.ref,'artifact ref',300);
 if(v.sha256!==undefined){requireThat(typeof v.sha256==='string'&&/^[a-f0-9]{64}$/.test(v.sha256),'artifact sha256 invalid');a.sha256=v.sha256;}
 if(v.bytes!==undefined)a.bytes=integer(v.bytes,'artifact bytes',1,Number.MAX_SAFE_INTEGER);
 return a;
}
function normalizedProduction(v){
 shape(v,['id','title','kind','status','episodeCount','language','subtitles','artifacts','note'],'production');
 const a={id:opaque(v.id,'production id',100),title:clean(v.title,'production title',200),kind:one(v.kind,kinds,'production kind'),status:one(v.status,['complete','in_progress'],'status'),episodeCount:integer(v.episodeCount,'episode count',1,1000),language:language(v.language,'language'),subtitles:language(v.subtitles,'subtitles',true),artifacts:list(v.artifacts,'artifacts',50).map(normalizedArtifact)};
 requireThat(new Set(a.artifacts.map(x=>x.name)).size===a.artifacts.length,'Duplicate artifact name');
 if(v.note!==undefined)a.note=clean(v.note,'production note',1500);
 return a;
}
export function normalizeManifest(v){
 shape(v,['schemaVersion','productions'],'manifest');
 requireThat(v.schemaVersion===1,'Unsupported archive schema');
 const productions=list(v.productions,'productions',100).map(normalizedProduction);
 requireThat(new Set(productions.map(x=>x.id)).size===productions.length,'Duplicate production id');
 // Single export must remain round-trip importable under the HTTP body limit.
 const manifest={schemaVersion:1,productions};
 requireThat(Buffer.byteLength(JSON.stringify(manifest))<=55000,'Archive exceeds 55 KB metadata limit');
 return manifest;
}
export function previewArchive(a){
 shape(a,['manifest'],'preview');
 const manifest=normalizeManifest(a.manifest);
 return {manifest,sha256:digest(manifest),verification:'declared_metadata_only',productionCount:manifest.productions.length};
}
export function exportArchive(s){return previewArchive({manifest:{schemaVersion:1,productions:s.archivedProductions??[]}});}
export function importArchive(s,a){
 shape(a,['manifest','confirmed','expectedSha256'],'import');
 const p=previewArchive({manifest:a.manifest});
 requireThat(a.confirmed===true&&a.expectedSha256===p.sha256,'Reviewed manifest changed; preview again');
 const current=exportArchive(s).manifest.productions, byId=new Map(current.map(x=>[x.id,x]));
 let inserted=0;
 for(const x of p.manifest.productions){
  const old=byId.get(x.id);
  requireThat(!old||digest(old)===digest(x),'Production ID already exists with different metadata; use a new revision ID');
  if(!old){byId.set(x.id,x);inserted++;}
 }
 const merged=normalizeManifest({schemaVersion:1,productions:[...byId.values()]});
 if(inserted){s.archivedProductions=merged.productions;event(s,'archive_import',{count:inserted,manifestSha256:p.sha256});}
 return {...previewArchive({manifest:merged}),inserted,unchanged:p.manifest.productions.length-inserted};
}
