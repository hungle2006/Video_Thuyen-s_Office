import {find,integer,requireThat,str,now,event} from '../core.js';
import {profile,stages} from './catalog.js';
const clean=(v,n,max)=>str(v,n,max);
const optional=(v,n,max)=>v===undefined||v===''?'':clean(v,n,max);
const fields=(obj,allowed)=>{requireThat(obj&&typeof obj==='object'&&!Array.isArray(obj),'Object required');requireThat(Object.keys(obj).every(k=>allowed.includes(k)),'Unknown plan field');};
export function buildPlan(e,a){
 fields(a,['pipelineId','audience','objective','style','language','captions','episodeId','expectedRevision']);
 const p=profile(a.pipelineId);requireThat(p,'Unknown pipeline');
 const duration=e.shots.reduce((n,s)=>n+s.duration*1000,0),language=a.language??'vi';
 requireThat(/^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(language),'Invalid language tag');
 const cues=a.captions??[];requireThat(Array.isArray(cues)&&cues.length<=300,'Caption limit');
 let end=0;const captions=cues.map(x=>{fields(x,['startMs','endMs','text']);const startMs=integer(x.startMs,'caption start',end,duration-1),endMs=integer(x.endMs,'caption end',startMs+1,duration);end=endMs;const text=clean(x.text,'caption',180);requireThat(!/[\r\n\u0000-\u001f<>]/u.test(text),'Caption contains control characters or markup');return {startMs,endMs,text};});
 let offset=0;const timeline=e.shots.map(s=>{const startMs=offset;offset+=s.duration*1000;return {shotId:s.id,startMs,endMs:offset};});
 return {schemaVersion:1,revision:(e.productionPlan?.revision??0)+1,pipelineId:p.id,audience:optional(a.audience,'audience',300),objective:optional(a.objective,'objective',1200),style:optional(a.style,'style',800),language,aspectRatio:'9:16',durationMs:duration,timeline,captions,stages:[...stages],execution:{mode:'local_reviewed_media',automaticGeneration:false,externalSpendingAuthorized:false,automaticPublication:false}};
}
export function setPlan(s,a){
 const e=find(s.episodes,a.episodeId);requireThat(e.phase==='draft','Plan locked after spec approval');
 if(e.seriesHandoff)requireThat(['character','story-short'].includes(a.pipelineId),'Serial animation pipeline required');
 requireThat(integer(a.expectedRevision,'expectedRevision',0,10000)===(e.productionPlan?.revision??0),'Plan revision changed');
 e.productionPlan=buildPlan(e,a);event(s,'production.plan_saved',{episodeId:e.id,revision:e.productionPlan.revision});return e.productionPlan;
}
const kinds=['owner_recorded','owner_uploaded','licensed_stock','public_domain','generated_original'];
export function recordSource(s,a){
 fields(a,['episodeId','shotId','versionId','kind','license','sourceUrl','credit','confirmed']);
 const e=find(s.episodes,a.episodeId),shot=find(e.shots,a.shotId),v=find(shot.versions,a.versionId),asset=find(s.assets,v.assetId);
 requireThat(e.productionPlan&&e.phase==='production'&&shot.versions.at(-1)?.id===v.id,'Current planned production version required');
 requireThat(a.confirmed===true&&kinds.includes(a.kind),'Owner source confirmation required');
 requireThat(typeof asset.sha256==='string'&&asset.episodeId===e.id,'Source asset receipt missing');
 const sourceUrl=optional(a.sourceUrl,'source URL',1500);if(sourceUrl){let u;try{u=new URL(sourceUrl);}catch{}requireThat(u?.protocol==='https:'&&!u.username&&!u.password,'HTTPS source URL required');}
 requireThat(!['licensed_stock','public_domain'].includes(a.kind)||sourceUrl,'Stock/archive source URL required');
 const record={assetId:asset.id,sha256:asset.sha256,kind:a.kind,license:clean(a.license,'license/rights basis',400),sourceUrl,credit:optional(a.credit,'credit',300),ownerAttested:true};
 if(v.source){requireThat(JSON.stringify({...v.source,at:undefined})===JSON.stringify(record),'Source receipt already locked; submit a new version');return v.source;}
 v.source={...record,at:now()};event(s,'production.source_attested',{episodeId:e.id,versionId:v.id});return v.source;
}
export function requireSources(s,e){
 if(!e.productionPlan)return;
 for(const shot of e.shots)requireSource(s,e,shot);
}
export function requireSource(s,e,shot){
 if(!e.productionPlan)return;
 const v=shot.versions.at(-1),asset=v&&find(s.assets,v.assetId);requireThat(v?.source?.ownerAttested===true&&v.source.assetId===asset?.id&&v.source.sha256===asset.sha256,'Source rights receipt required for current version');
}
const time=ms=>{const n=Math.floor(ms/1000),pad=(x,l=2)=>String(x).padStart(l,'0');return `${pad(Math.floor(n/3600))}:${pad(Math.floor(n/60)%60)}:${pad(n%60)},${pad(ms%1000,3)}`;};
export function srt(captions){return captions.map((x,i)=>`${i+1}\n${time(x.startMs)} --> ${time(x.endMs)}\n${x.text}\n`).join('\n');}
export function delivery(s,e){
 requireThat(e.phase==='final'&&e.final,'Final owner approval required');requireSources(s,e);
 const j=find(s.jobs,e.final.jobId),asset=find(s.assets,e.final.assetId);requireThat(j.result.sha256===asset.sha256,'Final receipt mismatch');
 return {episodeId:e.id,title:e.title,approvedPackageSha256:e.approvedPackage?.sha256??null,assetId:asset.id,assetSha256:asset.sha256,bytes:asset.bytes,technical:j.result,dialogueTrack:j.dialogueTrack??null,plan:e.approvedPackage?.payload.productionPlan??null,sources:e.shots.map(x=>({shotId:x.id,versionId:x.versions.at(-1).id,source:x.versions.at(-1).source??null})),subtitlesSrt:srt(e.approvedPackage?.payload.productionPlan?.captions??[]),publicationAuthorized:false};
}
