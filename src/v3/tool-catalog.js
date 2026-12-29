// Public local MCP contract. Keep names and schemas backward-compatible.
import {requireThat} from './core.js';
const string={type:'string'},integer={type:'integer'};
const schema=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
const arr=items=>({type:'array',items});
const shot=schema({duration:integer,prompt:string,acceptance:string});
const issue=schema({startMs:integer,endMs:integer,severity:string,evidence:string,correction:string,category:string,confidence:integer},['startMs','endMs','severity','evidence','correction']);
const brief=schema({topic:string,goal:string,audience:string,deliverables:arr(string),channel:string,tone:string,sourcePolicy:string,language:string,durationSeconds:integer},[]);
const bible=schema({title:string,premise:string,visualStyle:string,setting:string,audience:string,initialWorldState:string,characters:arr(schema({characterId:string,versionId:string})),artPackSha256:string},['title','premise','visualStyle','setting','audience','initialWorldState','characters']);
const dramaBrief=schema({templateId:string,durationSeconds:integer,language:string,audience:string},[]);
const hybridRef=schema({assetId:string,sha256:string});
const hybridShot=schema({durationSeconds:integer,cast:arr(string),action:string,camera:string,emotion:string,speaker:string,dialogue:string});
const hybridBrief=schema({story:schema({title:string,synopsis:string,continuity:string,shots:arr(hybridShot)}),identityReferences:arr(hybridRef),shotReferences:arr(schema({shot:integer,start:hybridRef,end:hybridRef},['shot','start']))},[]);
const serialPlan=schema({title:string,synopsis:string,script:string,shots:arr(shot),endingIntent:string});
const factoryEvidence=schema({url:string,claim:string,note:string,observedAt:string,views:integer,baselineViews:integer},['url','claim','note','observedAt']);
const episodeId={episodeId:string},projectId={projectId:string},versionId={...episodeId,shotId:string,versionId:string};
export const defs={
 create_episode:['Create episode in a project; optional requestId deduplicates retries','memory',schema({title:string,series:string,projectId:string,script:string,budgetCredits:integer,budgetUsdMicros:integer,shots:arr(shot),pipelineId:string,factoryCampaignId:string,seriesPlanId:string,requestId:string},['title','series','script','budgetCredits','shots'])],
 list_episodes:['List accessible project episodes','read',schema({projectId:string,limit:integer,offset:integer},[])],
 get_episode:['Read script, shot versions, budget and memory','read',schema(episodeId)],
 save_memory:['Append timestamped world-state or production evidence; optional requestId deduplicates retries','memory',schema({...episodeId,kind:string,note:string,requestId:string},['episodeId','kind','note'])],
 list_projects:['List projects authorized for this token','read',schema({})],
 get_project_context:['Retrieve project character revisions and recent episode memory','read',schema({...projectId,limit:integer},['projectId'])],
 get_character_profile:['Read character and immutable revision history','read',schema({...projectId,characterId:string})],
 save_character_profile:['Append a character revision with optimistic version check','memory',schema({...projectId,name:string,appearance:string,voice:string,personality:string,expectedVersion:integer,referenceAssetIds:arr(string),requestId:string},['projectId','name','appearance','voice','personality','expectedVersion'])],
 export_production_package:['Read immutable owner-approved production package; no provider call','production',schema(episodeId)],
 validate_production_package:['Validate approved package digest and actual reference files','production',schema(episodeId)],
 list_assets:['List metadata records in an authorized episode; get_asset checks bytes','read',schema({...episodeId,limit:integer,offset:integer},['episodeId'])],
 get_asset:['Read asset metadata after SHA-256 verification','read',schema({assetId:string})],
 inspect_video:['Queue real FFprobe and keyframe extraction','jobs',schema(versionId)],
 extract_keyframes:['Queue exact video inspection and extract three real keyframes','jobs',schema(versionId)],
 compare_video_versions:['Compare technical metadata of two versions; no visual inference','read',schema({...episodeId,shotId:string,versionId:string,otherVersionId:string})],
 get_job_status:['Read durable job progress and result','read',schema({jobId:string})],
 get_worker_health:['Verify FFmpeg and FFprobe availability and scoped job counts','read',schema({})],
 get_keyframe:['Return actual SHA-256-verified JPEG frame or reference','read',schema({assetId:string})],
 save_quality_review:['Save evidence-based independent review of exact inspection','production',schema({...versionId,jobId:string,score:integer,issues:arr(issue),notes:string})],
 create_revision_package:['Return exact current revision findings for manual correction','production',schema(versionId)],
 get_production_cost:['Read actual manual ledger totals; no external spending','read',schema(episodeId)],
 assemble_video:['Queue assembly of owner-approved versions only','jobs',schema(episodeId)],
 list_events:['Read recent audit events','read',schema(episodeId)],
 factory_workspace:['Project-scoped Specify/Clarify, evidence and workflow planning. Actions catalog/list/get/create/clarify/add_evidence, series_get/series_get_plan/series_set_bible/series_plan, art_catalog/art_verify, animation_catalog/animation_verify/animation_plan, character_catalog/character_verify, drama_catalog/drama_clarify/drama_plan, hybrid_catalog/hybrid_clarify/hybrid_plan; no provider calls or approval','memory',schema({projectId:string,action:string,campaignId:string,expectedRevision:integer,brief,evidence:factoryEvidence,bible,episodePlan:serialPlan,planId:string,packId:string,sceneId:string,dramaBrief,hybridBrief,requestId:string},['projectId','action'])],
};
export function validate(a,sch,path='Arguments'){
 const t=sch.type; requireThat(t==='object'?a&&typeof a==='object'&&!Array.isArray(a):t==='array'?Array.isArray(a):t==='integer'?Number.isSafeInteger(a):typeof a===t,'Invalid '+path);
 if(t==='object'){
  for(const k of sch.required)requireThat(Object.hasOwn(a,k),'Missing '+path+'.'+k);
  for(const [k,v] of Object.entries(a)){requireThat(Object.hasOwn(sch.properties,k),'Unknown '+path+'.'+k);validate(v,sch.properties[k],path+'.'+k);}
 }else if(t==='array')for(let i=0;i<a.length;i++)validate(a[i],sch.items,path+'['+i+']');
}
