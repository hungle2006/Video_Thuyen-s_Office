import {randomUUID} from 'node:crypto';
export const now=()=>new Date().toISOString();
export const uid=()=>randomUUID();
export class InputError extends Error {}
export function requireThat(ok,msg){if(!ok)throw new InputError(msg);}
export function str(v,n,max=2000){requireThat(typeof v==='string'&&v.trim()&&v.length<=max,n+' invalid');return v.trim();}
export function integer(v,n,min=0,max=1e9){requireThat(Number.isSafeInteger(v)&&v>=min&&v<=max,n+' invalid');return v;}
export const init=()=>({episodes:[],assets:[],jobs:[],events:[]});
export function find(list,id){const x=list.find(r=>r.id===id);requireThat(x,'Not found');return x;}
export const event=(s,kind,data)=>{s.events.push({id:uid(),kind,at:now(),...data});};
export function episode(s,a){
 const shots=a.shots;requireThat(Array.isArray(shots)&&shots.length>=1&&shots.length<=60,'1–60 shots required');
 const e={id:uid(),title:str(a.title,'title',200),series:str(a.series,'series',200),script:str(a.script,'script',40000),
  budget:integer(a.budgetCredits,'budgetCredits'),budgetUsdMicros:integer(a.budgetUsdMicros??0,'budgetUsdMicros',0,1e12),ledger:[],memory:[],phase:'draft',createdAt:now(),
  shots:shots.map((x,i)=>({id:uid(),number:i+1,duration:integer(x.duration,'duration',1,60),prompt:str(x.prompt,'prompt',8000),acceptance:str(x.acceptance,'acceptance',4000),versions:[]}))};
 requireThat(e.shots.reduce((n,x)=>n+x.duration,0)<=600,'Episode max 600s');s.episodes.push(e);event(s,'episode.created',{episodeId:e.id});return e;
}
export function gate(s,a){
 const e=find(s.episodes,a.episodeId);requireThat(e.phase==='draft','Not in draft');
 requireThat(a.confirmed===true,'Owner confirmation required');
 requireThat(Array.isArray(a.references)&&a.references.length===e.shots.length,'Provide approved reference for every shot');
 for(const shot of e.shots){
  const ref=a.references.find(x=>x.shotId===shot.id);requireThat(ref&&Array.isArray(ref.assetIds)&&ref.assetIds.length>=1&&ref.assetIds.length<=3&&new Set(ref.assetIds).size===ref.assetIds.length,'1–3 unique image references per shot required');
  for(const id of ref.assetIds){const asset=find(s.assets,id);requireThat(asset.kind==='reference'&&asset.episodeId===e.id,'Reference must belong to episode');}
  shot.references=[...ref.assetIds];
 }
 e.phase='production';e.approvedAt=now();event(s,'spec.approved',{episodeId:e.id});return e;
}
export function ledger(s,a){
 const e=find(s.episodes,a.episodeId);requireThat(e.phase==='production','Spec approval required');
 const key=str(a.key,'key',200), existing=e.ledger.find(x=>x.key===key);
 const credits=integer(a.credits,'credits'),usdMicros=integer(a.usdMicros??0,'usdMicros',0,1e12);
 if(existing){requireThat(existing.credits===credits&&existing.usdMicros===usdMicros,'Idempotency conflict');return existing;}
 requireThat(e.ledger.reduce((n,x)=>n+x.credits,credits)<=e.budget,'Credit cap exceeded');
 requireThat(e.ledger.reduce((n,x)=>n+x.usdMicros,usdMicros)<=e.budgetUsdMicros,'USD cap exceeded');
 const row={key,credits,usdMicros,note:str(a.note,'note',1000),at:now()};e.ledger.push(row);event(s,'cost.recorded',{episodeId:e.id});return row;
}
export function register(s,a,asset){
 const e=find(s.episodes,a.episodeId);requireThat(e.phase==='production','Spec approval required');
 requireThat(asset.kind==='video','Video required');const shot=find(e.shots,a.shotId);
 const v={id:uid(),assetId:asset.id,number:shot.versions.length+1,status:'submitted',at:now()};
 shot.versions.push(v);e.final=null;s.assets.push(asset);event(s,'shot.submitted',{episodeId:e.id,shotId:shot.id,versionId:v.id});return v;
}
export function review(s,a){
 const e=find(s.episodes,a.episodeId),shot=find(e.shots,a.shotId),v=find(shot.versions,a.versionId);
 requireThat(e.phase==='production'&&shot.versions.at(-1).id===v.id,'Only current version can be reviewed');
 requireThat(v.status==='submitted'||v.status==='revision','Review not allowed');
 const job=find(s.jobs,a.jobId);requireThat(job.status==='succeeded'&&job.type==='inspect'&&job.episodeId===e.id&&job.assetId===v.assetId,'Successful inspection of this exact asset required');
 const score=integer(a.score,'score',0,100);
 requireThat(Array.isArray(a.issues)&&a.issues.length<=100,'Issues array required');
 const issues=a.issues.map(x=>{requireThat(['minor','major','critical'].includes(x.severity),'Invalid severity');const startMs=integer(x.startMs,'startMs',0,shot.duration*1000),endMs=integer(x.endMs,'endMs',startMs,shot.duration*1000);return {startMs,endMs,severity:x.severity,evidence:str(x.evidence,'evidence',3000),correction:str(x.correction,'correction',3000),...(x.category===undefined?{}:{category:str(x.category,'category',120)}),...(x.confidence===undefined?{}:{confidence:integer(x.confidence,'confidence',0,100)})};});
 const pass=score>=90&&issues.every(i=>i.severity==='minor')&&job.result.technicalPass===true&&Math.abs(job.result.duration-shot.duration)<=0.25;
 v.review={score,issues,jobId:job.id,at:now(),notes:str(a.notes,'notes',4000)};v.status=pass?'reviewed':'revision';event(s,'shot.reviewed',{episodeId:e.id,versionId:v.id,pass});return v;
}
export function approveShot(s,a){
 const e=find(s.episodes,a.episodeId),shot=find(e.shots,a.shotId),v=find(shot.versions,a.versionId);
 requireThat(e.phase==='production'&&shot.versions.at(-1).id===v.id&&v.status==='reviewed'&&a.confirmed===true,'Current reviewed version and owner confirmation required');
 v.status='approved';event(s,'shot.approved',{episodeId:e.id,versionId:v.id});return v;
}
export function enqueue(s,a){
 const e=find(s.episodes,a.episodeId);requireThat(e.phase==='production','Production required');
 let assetId=null,versions=null,dialogueTrack=null;
 if(a.type==='inspect'){
  const shot=find(e.shots,a.shotId),v=find(shot.versions,a.versionId);assetId=v.assetId;
 }else if(a.type==='assemble'){
  dialogueTrack=e.dialogueTrack??null;
  versions=e.shots.map(x=>{const v=x.versions.at(-1);requireThat(v?.status==='approved','All current shots must be owner-approved');return {shotId:x.id,versionId:v.id,assetId:v.assetId,duration:x.duration};});
 }else throw new Error('Unsupported job');
 const old=s.jobs.find(j=>j.episodeId===e.id&&j.type===a.type&&j.assetId===assetId&&JSON.stringify(j.versions)===JSON.stringify(versions)&&JSON.stringify(j.dialogueTrack??null)===JSON.stringify(dialogueTrack)&&['queued','running','succeeded','dead','dead_letter'].includes(j.status));
 if(old)return old;
 const j={id:uid(),episodeId:e.id,type:a.type,assetId,versions,...(dialogueTrack?{dialogueTrack:structuredClone(dialogueTrack)}:{}),status:'queued',attempts:0,createdAt:now(),nextAttemptAt:now()};s.jobs.push(j);event(s,'job.queued',{episodeId:e.id,jobId:j.id});return j;
}
export function finalize(s,a){
 const e=find(s.episodes,a.episodeId),j=find(s.jobs,a.jobId);
 requireThat(e.phase==='production'&&a.confirmed===true&&j.episodeId===e.id&&j.type==='assemble'&&j.status==='succeeded','Successful assembly and owner confirmation required');
 requireThat(e.shots.every((x,i)=>x.versions.at(-1)?.id===j.versions[i]?.versionId&&x.versions.at(-1)?.status==='approved'),'Assembly stale');
 requireThat(JSON.stringify(j.dialogueTrack??null)===JSON.stringify(e.dialogueTrack??null),'Assembly dialogue revision is stale');
 requireThat(a.rights===true&&a.aiLabel===true,'Rights/AI disclosure must be checked');
 e.phase='final';e.final={assetId:j.result.assetId,jobId:j.id,at:now()};event(s,'episode.final',{episodeId:e.id});return e;
}

// A failed job remains auditable. Only the owner may explicitly reopen it,
// without creating duplicate jobs or bypassing the current production gate.
export function retryJob(s,a){
 const j=find(s.jobs,a.jobId),e=find(s.episodes,j.episodeId);
 requireThat(a.confirmed===true&&e.phase==='production'&&['dead','dead_letter'].includes(j.status),'Owner confirmation and dead production job required');
 requireThat((j.manualRetries??0)<3,'Manual retry limit exceeded');
 if(j.type==='inspect'){
  requireThat(e.shots.some(x=>x.versions.at(-1)?.assetId===j.assetId),'Inspection version is stale');
 }else if(j.type==='assemble'){
  requireThat(Array.isArray(j.versions)&&j.versions.length===e.shots.length&&e.shots.every((x,i)=>x.versions.at(-1)?.id===j.versions[i].versionId&&x.versions.at(-1)?.status==='approved'),'Assembly is stale');
  requireThat(JSON.stringify(j.dialogueTrack??null)===JSON.stringify(e.dialogueTrack??null),'Assembly dialogue revision is stale');
 }else requireThat(false,'Unsupported retry type');
 j.manualRetries=(j.manualRetries??0)+1;
 j.status='queued';j.attempts=0;j.nextAttemptAt=now();j.error=null;
 delete j.startedAt;delete j.finishedAt;delete j.result;
 event(s,'job.retried',{episodeId:e.id,jobId:j.id,retry:j.manualRetries});
 return j;
}
