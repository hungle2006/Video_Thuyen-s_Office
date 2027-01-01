// Owner-only state and approval operations. HTTP routing stays separate from domain rules.
import * as c from './core.js';
import * as p from './production.js';
import {verifyAsset} from './media.js';
import {catalog} from './planning/catalog.js';
import {setPlan,recordSource,requireSources,requireSource,delivery} from './planning/plan.js';
import {verifyArtVersion,verifyPinnedArtPack,isArtAction,artAction} from './art/pack.js';
import {verifyAnimationVersion,animationAction,isAnimationAction} from './animation/pack.js';
import {verifyCharacterPack} from './characters/pack.js';
import {hybridAction,isHybridAction} from './hybrid/plan.js';
import {characterAction,isCharacterAction,dramaCatalog} from './characters/drama.js';
import {approveBible,approveSeriesPlan,checkpoint,bibleSnapshot} from './series/continuity.js';
import {factoryOperation,approveFactory} from './factory/intake.js';
import {queueStill} from './planning/still-job.js';
import {mime} from './security.js';
import {setDialogueTrack, exportTimedDialogueSrt, verifyTimedDialogueTrack} from './dialogue/track.js';
import {exportArchive,previewArchive,importArchive} from './archive/studio.js';
import {buildEditorialManifest} from './editorial/manifest.js';
// Explicit local owner operations use the same domain validation as MCP, with
// no JSON-RPC connection, AI credential or remote provider.
const localStudioTools=new Set(['create_episode','save_character_profile','save_memory','inspect_video','save_quality_review','assemble_video','export_production_package','get_worker_health','create_revision_package']);
const owners={record_cost:c.ledger,approve_shot:c.approveShot,approve_final:c.finalize,create_project:p.createProject,retry_job:c.retryJob,set_dialogue_track:setDialogueTrack,set_production_plan:setPlan,record_source:recordSource,render_still:queueStill,approve_factory_plan:approveFactory,approve_series_bible:(s,a)=>approveBible(s,p.accessibleProject(s,null,a.projectId),a),approve_series_plan:(s,a)=>approveSeriesPlan(s,p.accessibleProject(s,null,a.projectId),a),series_checkpoint:(s,a)=>checkpoint(s,p.accessibleProject(s,null,a.projectId),a),factory_workspace:(s,a)=>p.recurring(s,'owner_factory',a,null,()=>factoryOperation(s,p.accessibleProject(s,null,a.projectId),a))};
export function createOwnerApi({view,tx,dir,json,body,callTool}){
 return async function ownerApi(req,res,path){
  if(req.method==='GET'&&path==='/api/v3/character-pack'){json(res,200,await verifyCharacterPack());return true;}
  if(req.method==='GET'&&path==='/api/v3/drama-templates'){json(res,200,{templates:dramaCatalog()});return true;}
  if(req.method==='GET'&&(path==='/api/v3/animation-pack'||path.startsWith('/api/v3/animation-pack/'))){const id=path==='/api/v3/animation-pack'?undefined:path.slice('/api/v3/animation-pack/'.length);json(res,200,await verifyAnimationVersion(id));return true;}
  if(req.method==='GET'&&(path==='/api/v3/art-pack'||path.startsWith('/api/v3/art-pack/'))){const id=path==='/api/v3/art-pack'?undefined:path.slice('/api/v3/art-pack/'.length);json(res,200,await verifyArtVersion(id));return true;}
  if(req.method==='GET'&&path==='/api/v3/owner/archive'){json(res,200,exportArchive(view()));return true;}
  if(req.method==='GET'&&path==='/api/v3/state'){json(res,200,view());return true;}
  if(req.method==='GET'&&path==='/api/v3/pipelines'){json(res,200,{pipelines:catalog});return true;}
  const editorialPath=path.match(/^\/api\/v3\/editorial\/([\w-]+)$/);
  if(req.method==='GET'&&editorialPath){const snapshot=view(),episode=c.find(snapshot.episodes,editorialPath[1]);const report=await buildEditorialManifest(dir,snapshot,episode);c.requireThat(view()===snapshot,'State changed during editorial export');json(res,200,report);return true;}
  const deliveryPath=path.match(/^\/api\/v3\/delivery\/([\w-]+)$/);
  if(req.method==='GET'&&deliveryPath){const s=view(),e=c.find(s.episodes,deliveryPath[1]),report=delivery(s,e);await verifyAsset(dir,c.find(s.assets,report.assetId));json(res,200,report);return true;}
  const op=path.match(/^\/api\/v3\/owner\/(\w+)$/);
  if(req.method==='POST'&&op){
   if(mime(req)!=='application/json'){json(res,415,{error:'JSON required'});return true;}
   if(op[1]==='archive_preview'){json(res,200,previewArchive(await body(req)));return true;}
   if(op[1]==='archive_import'){const a=await body(req);json(res,200,await tx(s=>importArchive(s,a)));return true;}
   if(op[1]==='export_timed_dialogue_srt'){
    const a=await body(req),s=view(),report=exportTimedDialogueSrt(s,a),track=c.find(s.episodes,a.episodeId).dialogueTrack;
    const asset=c.find(s.assets,track.assetId);c.requireThat(asset.sha256===track.sha256&&asset.bytes===track.bytes,'Dialogue receipt changed');
    await verifyAsset(dir,asset);
    const current=exportTimedDialogueSrt(view(),a);c.requireThat(current.wavSha256===report.wavSha256&&current.manifestSha256===report.manifestSha256,'Dialogue changed during export');
    json(res,200,current);return true;
   }
   if(localStudioTools.has(op[1])){json(res,200,await callTool(op[1],await body(req),'owner',req.headers['x-request-id'],'owner-local'));return true;}
   if(['preview_spec','approve_spec','reseal_spec'].includes(op[1])){
    const a=await body(req),snapshot=structuredClone(view()),e=c.find(snapshot.episodes,a.episodeId);
    if(e.seriesHandoff?.artPackSha256)await verifyPinnedArtPack(e.seriesHandoff.artPackSha256);
    const draft=e.phase==='draft';
    if(draft)c.gate(snapshot,{...a,confirmed:true});
    else c.requireThat(e.phase==='production'&&!e.approvedPackage,'No legacy spec to reseal');
    const payload=p.packagePayload(snapshot,e),sha256=p.digest(payload);c.requireThat(Buffer.byteLength(JSON.stringify(payload))<=1024*1024,'Production package exceeds 1 MiB metadata limit');
    const refs=[...payload.shots.flatMap(x=>x.referenceReceipts),...payload.characters.flatMap(x=>x.referenceReceipts)];
    for(const ref of refs)await verifyAsset(dir,c.find(snapshot.assets,ref.assetId));
    if(op[1]==='preview_spec'){json(res,200,{payload,sha256,mode:draft?'approve_spec':'reseal_spec'});return true;}
    c.requireThat(a.confirmed===true&&a.expectedSha256===sha256&&op[1]===(draft?'approve_spec':'reseal_spec'),'Reviewed package changed; preview again');
    const out=await tx(s=>{
      const current=c.find(s.episodes,a.episodeId);
      if(draft)c.gate(s,a);else c.requireThat(current.phase==='production'&&!current.approvedPackage,'Legacy spec changed');
      c.requireThat(p.digest(p.packagePayload(s,current))===sha256,'Reviewed package changed; preview again');
      p.sealPackage(s,current);return current;
    });
    json(res,200,out);return true;
   }
   if(Object.hasOwn(owners,op[1])){
    const a=await body(req),s=view();
    if(op[1]==='set_dialogue_track'&&a.mode!=='none')await verifyAsset(dir,c.find(s.assets,a.assetId));
    if(op[1]==='factory_workspace'&&isHybridAction(a.action)){json(res,200,await hybridAction({dir,state:s,scope:null,project:p.accessibleProject(s,null,a.projectId),args:a}));return true;}
    if(op[1]==='factory_workspace'&&isCharacterAction(a.action)){json(res,200,await characterAction(p.accessibleProject(s,null,a.projectId),a));return true;}
    if(op[1]==='factory_workspace'&&isAnimationAction(a.action)){json(res,200,await animationAction(p.accessibleProject(s,null,a.projectId),a));return true;}
    if(op[1]==='factory_workspace'&&isArtAction(a.action)){p.accessibleProject(s,null,a.projectId);json(res,200,await artAction(a));return true;}
    if(op[1]==='factory_workspace'&&a.action==='series_set_bible'&&a.bible?.artPackSha256!==undefined){await verifyPinnedArtPack(a.bible.artPackSha256);}
    if(op[1]==='factory_workspace'&&['catalog','list','get','series_get','series_get_plan'].includes(a.action)){json(res,200,factoryOperation(s,p.accessibleProject(s,null,a.projectId),a));return true;}
    if(op[1]==='approve_series_bible'){const bible=bibleSnapshot(p.accessibleProject(s,null,a.projectId));if(bible?.artPackSha256)await verifyPinnedArtPack(bible.artPackSha256);c.requireThat(bible&&bible.sha256===a.expectedSha256,'Bible hash changed');for(const pin of bible.characters)for(const r of pin.referenceReceipts){const asset=c.find(s.assets,r.assetId);c.requireThat(asset.sha256===r.sha256&&asset.bytes===r.bytes,'Pinned character image changed');await verifyAsset(dir,asset);}}
    if(op[1]==='series_checkpoint'){const e=c.find(s.episodes,a.episodeId);c.requireThat(e.projectId===a.projectId&&e.phase==='final','Final episode required');const asset=c.find(s.assets,e.final.assetId);c.requireThat(asset.sha256===a.expectedFinalSha256,'Final SHA changed');await verifyAsset(dir,asset);}
    // Re-check actual bytes at the final human gate, not just on download.
    if(op[1]==='approve_shot'){
     const e=c.find(s.episodes,a.episodeId),shot=c.find(e.shots,a.shotId),v=c.find(shot.versions,a.versionId);
     requireSource(s,e,shot);
     c.requireThat(v.status==='reviewed'&&v.review,'Current reviewed version required');
     const j=c.find(s.jobs,v.review.jobId);
     c.requireThat(j.status==='succeeded'&&j.assetId===v.assetId&&j.result?.frames?.length===3,'Inspection evidence missing');
     await verifyAsset(dir,c.find(s.assets,v.assetId));
     for(const f of j.result.frames){
      const frame=c.find(s.assets,f.id);
      c.requireThat(frame.parentId===v.assetId&&frame.sha256===f.sha256,'Inspection evidence changed');
      await verifyAsset(dir,frame);
     }
    }
    if(op[1]==='approve_final'){
     const j=c.find(s.jobs,a.jobId);
     c.requireThat(j.episodeId===a.episodeId&&j.type==='assemble'&&j.status==='succeeded','Successful assembly required');
     const asset=c.find(s.assets,j.result.assetId);
     c.requireThat(asset.episodeId===a.episodeId&&asset.sha256===j.result.sha256,'Assembly receipt mismatch');
     requireSources(s,c.find(s.episodes,a.episodeId));
     if(j.dialogueTrack){verifyTimedDialogueTrack(c.find(s.episodes,a.episodeId),j.dialogueTrack);const track=c.find(s.assets,j.dialogueTrack.assetId);c.requireThat(track.sha256===j.dialogueTrack.sha256&&track.bytes===j.dialogueTrack.bytes,'Dialogue receipt changed');await verifyAsset(dir,track);}
     await verifyAsset(dir,asset);
    }
    json(res,200,await tx(s=>{if(op[1]==='approve_shot'){const e=c.find(s.episodes,a.episodeId);requireSource(s,e,c.find(e.shots,a.shotId));}if(op[1]==='approve_final')requireSources(s,c.find(s.episodes,a.episodeId));return owners[op[1]](s,a);}));return true;
   }
  }

 return false;
 };
}
