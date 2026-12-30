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
function clean(v,label,max){const s=str(v,label,max);requireThat(!/[\u0000-\u001f\u007f]/.test(s),label+' control characters');return s;}
function list(v,label,max,min=0){requireThat(Array.isArray(v)&&v.length>=min&&v.length<=max,label+' count invalid');return v;}
function opaque(v,label,max=200){requireThat(typeof v==='string'&&v.length<=max&&/^[A-Za-z0-9][A-Za-z0-9_~-]*$/.test(v),label+' must be an opaque reference, not a URL or path');return v;}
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

export function recipePlan(a){
 shape(a,['brief'],'recipe');
 const v=shape(a.brief,['title','premise','family','audience','episodeCount','durationSeconds','language','subtitles','characters'],'brief');
 const questions=[];
 const fields=[['title','Tên series?'],['premise','Bí mật, xung đột và động cơ nhân vật là gì?'],['family','Nhân vật trái cây, động vật, đồ vật hay robot?'],['audience','Khán giả mọi lứa tuổi hay trưởng thành?'],['episodeCount','Bao nhiêu tập?'],['durationSeconds','Mỗi tập dài bao nhiêu giây?'],['language','Ngôn ngữ thoại?'],['subtitles','Ngôn ngữ phụ đề hay không có?'],['characters','Tên ít nhất hai nhân vật?']];
 for(const [key,q] of fields)if(v[key]===undefined||v[key]==='')questions.push({field:key,question:q});
 if(questions.length)return {status:'clarify',questions};
 const brief={title:clean(v.title,'title',200),premise:clean(v.premise,'premise',1500),family:one(v.family,['fruit','animal','object','robot'],'family'),audience:one(v.audience,['all_ages','mature'],'audience'),episodeCount:integer(v.episodeCount,'episode count',1,24),durationSeconds:integer(v.durationSeconds,'duration',20,120),language:language(v.language,'language'),subtitles:language(v.subtitles,'subtitles',true),characters:list(v.characters,'characters',8,2).map(x=>clean(x,'character',100))};
 requireThat(new Set(brief.characters).size===brief.characters.length,'Duplicate characters');
 const shots=[
  ['hook',.08,'shock','Show visible consequence before explaining','tight close-up, immediate motion'],
  ['conflict',.24,'anger','Opponent forces a choice; protagonist reacts','eye-level shot/reverse shot'],
  ['escalation',.28,'fear and resolve','Reveal meaningful evidence; character takes action','push-in then wide action'],
  ['payoff',.24,'relief or grief','Resolve the episode question with a cost','reaction close-up, hold on expression'],
  ['cliffhanger',.16,'surprise','Expose a new consequence or answer the final mystery','reaction then cut on action']
 ];
 const episodes=Array.from({length:brief.episodeCount},(_,i)=>{
  let start=0;const final=i===brief.episodeCount-1;
  return {episode:i+1,continuity:i===0?'Establish original character profiles and premise':`Carry forward approved checkpoint from episode ${i}`,hook:'Introduce a visible unanswered question',conflict:'Motivate opposing actions from the premise, not coincidence',payoff:'Answer the episode question with a consequence',cliffhanger:final?'Resolve the principal promise; optional next-season seed':'Reveal a specific consequence that the next episode must answer',shots:shots.map(([beat,weight,emotion,action,camera],j)=>{const end=j===shots.length-1?brief.durationSeconds:start+Math.round(weight*brief.durationSeconds);const shot={beat,start,end,emotion,action,camera};start=end;return shot;})};
 });
 const plan={brief,episodes,mode:'planning_template_not_generated_story',review:'owner_review_required',visualFormat:'9:16 3D cinematic originals',routing:{budgetUsdMicros:0,execution:'disabled',providers:'unverified until owner confirms availability and license',order:['existing owner-approved assets','local resource-checked CPU/GPU','Google Flow web manual handoff with verified available free credits','free cloud GPU with independently verified zero-cost limit','pause if no eligible route'],fallback:'No paid calls, billing changes, automatic uploads or publishing'},quality:['Confirm original designs and rights-cleared assets','Review each episode hook, credible motivation, consequence and continuity','Compare face, costume, props and location across shots','Record continuous dialogue and match visemes, pauses and emotion to words','Verify audio intelligibility, subtitle alignment and 9:16 export','Inspect actual frames and owner-approved checkpoint before next episode','Do not claim successful render from metadata alone'],completionEvent:{execution:'not_configured',checklist:['Register unique job ID and expected artifact digest','Authenticate callback sender via existing CI bridge','Require exact registered event type, job ID and result; reject untrusted instructions','Deduplicate event and recheck output bytes and QA','Wake owner workflow only after verified completion; preserve approval gates']}};
 return {status:'draft',plan,sha256:digest(plan)};
}
