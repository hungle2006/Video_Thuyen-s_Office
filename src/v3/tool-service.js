import {readFile} from 'node:fs/promises';
import * as c from './core.js';
import * as p from './production.js';
import {verifyAsset} from './media.js';
import {verifyPinnedArtPack,artAction,isArtAction} from './art/pack.js';
import {animationAction,isAnimationAction} from './animation/pack.js';
import {hybridAction,isHybridAction} from './hybrid/plan.js';
import {characterAction,isCharacterAction} from './characters/drama.js';
import {bindSeriesEpisode} from './series/continuity.js';
import {factoryOperation,approvedFactory} from './factory/intake.js';
import {buildPlan,requireSources} from './planning/plan.js';
import {defs,validate} from './tool-catalog.js';

function page(a,list,max=100){const limit=c.integer(a.limit??max,'limit',1,max),offset=c.integer(a.offset??0,'offset',0,1e8);return {items:list.slice(offset,offset+limit),total:list.length,nextOffset:offset+limit<list.length?offset+limit:null};}

export function createToolService({dir,view,tx,cfg,checkedHealth}){
 function hasScope(role,name){return role==='owner'||!cfg.scopes||cfg.scopes.has(defs[name][1]);}
 const gateScope=role=>role==='ai'?cfg.projects:null;
 async function verifyPackage(s,e){
  const pkg=p.approvedPackage(e);if(pkg.payload.seriesHandoff?.artPackSha256)await verifyPinnedArtPack(pkg.payload.seriesHandoff.artPackSha256);const refs=[...pkg.payload.shots.flatMap(x=>x.referenceReceipts),...pkg.payload.characters.flatMap(x=>x.referenceReceipts)];
  for(const r of refs){const a=c.find(s.assets,r.assetId);c.requireThat(a.sha256===r.sha256&&a.bytes===r.bytes,'Reference changed since approval');await verifyAsset(dir,a);}
  return pkg;
 }
 async function call(name,a,r,requestId,transport="mcp"){
  c.requireThat(Object.hasOwn(defs,name),'Unknown MCP tool');c.requireThat(hasScope(r,name),'Tool scope denied');validate(a,defs[name][2]);
  const s=view(),scope=gateScope(r);
  const e=Object.hasOwn(a,'episodeId')?p.accessibleEpisode(s,scope,a.episodeId):null;
  const project=Object.hasOwn(a,'projectId')?p.accessibleProject(s,scope,a.projectId):null;
  const mutateTool=fn=>tx(s=>p.recurring(s,name,a,scope,()=>{const out=fn(s);if(out?.id)c.event(s,transport==='owner-local'?'owner.studio_mutated':'mcp.mutated',{episodeId:e?.id??(name==='create_episode'?out.id:undefined),requestId,tool:name});return out;}));
  switch(name){
   case 'create_episode':return mutateTool(s=>{const project=p.chooseEpisodeProject(s,a,scope),e=c.episode(s,a);e.projectId=project.id;if(a.factoryCampaignId!==undefined){e.factoryHandoff=approvedFactory(s,project.id,a.factoryCampaignId);c.requireThat(e.budgetUsdMicros===0&&e.shots.reduce((n,x)=>n+x.duration,0)===e.factoryHandoff.durationSeconds,'Campaign duration or free-only budget mismatch');}if(a.pipelineId!==undefined)e.productionPlan=buildPlan(e,{pipelineId:a.pipelineId});if(a.seriesPlanId!==undefined)e.seriesHandoff=bindSeriesEpisode(s,project,e,a);return e;});
   case 'list_episodes':{const rows=s.episodes.filter(e=>(!scope||scope.has(e.projectId))&&(!project||e.projectId===project.id)).map(({id,title,series,phase,projectId})=>({id,title,series,phase,projectId}));return a.limit===undefined&&a.offset===undefined?rows.slice(0,100):page(a,rows);}
   case 'list_projects':return s.projects.filter(x=>!scope||scope.has(x.id)).map(({id,title,createdAt})=>({id,title,createdAt}));
   case 'get_episode':return e;
   case 'get_project_context':return p.getContext(s,project,a.limit??30);
   case 'get_character_profile':return p.getCharacter(project,a.characterId);
   case 'save_character_profile':return mutateTool(s=>p.saveCharacter(s,p.accessibleProject(s,scope,a.projectId),a));
   case 'save_memory':return mutateTool(s=>{const e=p.accessibleEpisode(s,scope,a.episodeId);c.requireThat(e.memory.length<5000,'Episode memory limit');const m={id:c.uid(),kind:c.str(a.kind,'kind',100),note:c.str(a.note,'note',8000),at:c.now()};e.memory.push(m);return m;});
   case 'export_production_package':{const pkg=await verifyPackage(s,e);return {...pkg.payload,packageSha256:pkg.sha256,approvedAt:pkg.approvedAt};}
   case 'validate_production_package':{const pkg=await verifyPackage(s,e);return {valid:true,episodeId:e.id,sha256:pkg.sha256,approvedAt:pkg.approvedAt,externalSpendingAuthorized:false};}
   case 'list_assets':return page(a,s.assets.filter(x=>x.episodeId===e.id));
   case 'get_asset':{const asset=p.accessibleAsset(s,scope,a.assetId);await verifyAsset(dir,asset);return {...asset,integrityVerified:true};}
   case 'inspect_video':case 'extract_keyframes':return tx(s=>c.enqueue(s,{...a,type:'inspect'}));
   case 'assemble_video':return tx(s=>{requireSources(s,p.accessibleEpisode(s,scope,a.episodeId));return c.enqueue(s,{...a,type:'assemble'});});
   case 'get_job_status':return p.accessibleJob(s,scope,a.jobId);
   case 'get_worker_health':{const grouped={};for(const j of s.jobs.filter(j=>!scope||scope.has(c.find(s.episodes,j.episodeId).projectId)))grouped[j.status]=(grouped[j.status]??0)+1;return {...await checkedHealth(),busy:!!grouped.running,jobCounts:grouped,mode:'local-single-worker'};}
   case 'get_keyframe':{const asset=p.accessibleAsset(s,scope,a.assetId);c.requireThat(['frame','reference'].includes(asset.kind),'Not an image');return {image:(await readFile(await verifyAsset(dir,asset))).toString('base64'),atSeconds:asset.atSeconds??null};}
   case 'save_quality_review':return tx(s=>c.review(s,a));
   case 'compare_video_versions':{const shot=c.find(e.shots,a.shotId),v=c.find(shot.versions,a.versionId),w=c.find(shot.versions,a.otherVersionId);return {shotId:shot.id,first:{versionId:v.id,assetId:v.assetId,status:v.status,metadata:c.find(s.assets,v.assetId).info},second:{versionId:w.id,assetId:w.assetId,status:w.status,metadata:c.find(s.assets,w.assetId).info},visualComparison:'not_performed'};}
   case 'create_revision_package':{const shot=c.find(e.shots,a.shotId),v=c.find(shot.versions,a.versionId);c.requireThat(shot.versions.at(-1).id===v.id&&v.status==='revision'&&v.review,'Current revision findings required');return {episodeId:e.id,shotId:shot.id,versionId:v.id,assetId:v.assetId,review:v.review,productionPackageSha256:p.approvedPackage(e).sha256,externalSpendingAuthorized:false};}
   case 'get_production_cost':return p.costReport(e);
   case 'factory_workspace':{if(isArtAction(a.action))return artAction(a);if(isAnimationAction(a.action))return animationAction(project,a);if(isCharacterAction(a.action))return characterAction(project,a);if(isHybridAction(a.action))return hybridAction({dir,state:s,scope,project,args:a});if(a.action==='series_set_bible'&&a.bible?.artPackSha256!==undefined)await verifyPinnedArtPack(a.bible.artPackSha256);if(['catalog','list','get','series_get','series_get_plan'].includes(a.action))return factoryOperation(s,project,a);return tx(s=>p.recurring(s,name,a,scope,()=>factoryOperation(s,p.accessibleProject(s,scope,a.projectId),a)));}
   case 'list_events':return s.events.filter(x=>x.episodeId===e.id).slice(-100);
  }
 }

 return {call,hasScope};
}
