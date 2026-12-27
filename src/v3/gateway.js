import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir,readFile,unlink,open} from 'node:fs/promises';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
import {resolve} from 'node:path';
import * as c from './core.js';
import * as p from './production.js';
import {execute,mediaPath,probe,probeImage,integrity,verifyAsset,workerHealth} from './media.js';
import {role,validateOrigin,mime} from './security.js';
const string={type:'string'},integer={type:'integer'};
const schema=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
const arr=items=>({type:'array',items});
const shot=schema({duration:integer,prompt:string,acceptance:string});
const issue=schema({startMs:integer,endMs:integer,severity:string,evidence:string,correction:string,category:string,confidence:integer},['startMs','endMs','severity','evidence','correction']);
const episodeId={episodeId:string},projectId={projectId:string},versionId={...episodeId,shotId:string,versionId:string};
const defs={
 create_episode:['Create episode in a project; optional requestId deduplicates retries','memory',schema({title:string,series:string,projectId:string,script:string,budgetCredits:integer,budgetUsdMicros:integer,shots:arr(shot),requestId:string},['title','series','script','budgetCredits','shots'])],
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
};
const owners={record_cost:c.ledger,approve_shot:c.approveShot,approve_final:c.finalize,create_project:p.createProject};
const protocols=['2025-11-25','2025-06-18','2025-03-26'];
function validate(a,sch,path='Arguments'){
 const t=sch.type; c.requireThat(t==='object'?a&&typeof a==='object'&&!Array.isArray(a):t==='array'?Array.isArray(a):t==='integer'?Number.isSafeInteger(a):typeof a===t,'Invalid '+path);
 if(t==='object'){
  for(const k of sch.required)c.requireThat(Object.hasOwn(a,k),'Missing '+path+'.'+k);
  for(const [k,v] of Object.entries(a)){c.requireThat(Object.hasOwn(sch.properties,k),'Unknown '+path+'.'+k);validate(v,sch.properties[k],path+'.'+k);}
 }else if(t==='array')for(let i=0;i<a.length;i++)validate(a[i],sch.items,path+'['+i+']');
}
function page(a,list,max=100){const limit=c.integer(a.limit??max,'limit',1,max),offset=c.integer(a.offset??0,'offset',0,1e8);return {items:list.slice(offset,offset+limit),total:list.length,nextOffset:offset+limit<list.length?offset+limit:null};}
const safeErr=err=>err instanceof c.InputError?err.message:'Internal operation failed';
export async function createV3({dataDir,mutate,getState,json,body,cfg}){
 const dir=resolve(dataDir,'media');await mkdir(dir,{recursive:true,mode:0o700});
 const tx=fn=>mutate(s=>{s.v3??=c.init();p.upgrade(s.v3);return fn(s.v3);});
 const view=()=>getState().v3??c.init();
 // Preserve historical rows; do not silently replace an existing digest.
 const backfill=[];
 for(const a of view().assets.filter(x=>!x.sha256||!Number.isSafeInteger(x.bytes))){
  try{backfill.push({id:a.id,integritySource:'migration_observed_bytes',...await integrity(mediaPath(dir,a.id,a.kind==='video'?'mp4':'jpg'))});}catch{/* missing stays unavailable */}
 }
 await tx(s=>{for(const a of backfill)Object.assign(c.find(s.assets,a.id),a);for(const j of s.jobs.filter(x=>x.status==='running')){j.status=j.attempts>=3?'dead':'queued';j.error='Interrupted worker recovered';j.nextAttemptAt=c.now();}});
 const used=s=>s.assets.reduce((n,x)=>n+(Number.isSafeInteger(x.bytes)?x.bytes:0),0);
 let reserved=0,inflight=0,busy=false,mcpBusy=0,healthCache=null,healthFlight=null;
 async function checkedHealth(){
  if(healthCache&&Date.now()-healthCache.checkedAtMs<30000)return healthCache.result;
  if(!healthFlight)healthFlight=workerHealth().then(result=>{healthCache={result:{...result,checkedAt:c.now()},checkedAtMs:Date.now()};return healthCache.result;}).finally(()=>{healthFlight=null;});
  return healthFlight;
 }
 function reserve(req,max){
  const length=req.headers['content-length'],n=length===undefined?max:Number(length);
  c.requireThat(Number.isSafeInteger(n)&&n>0&&n<=max,'Upload size invalid');
  c.requireThat(inflight<2&&used(view())+reserved+n<=cfg.maxStorage,'Storage quota or upload concurrency exceeded');
  inflight++;reserved+=n;let closed=false;
  return {limit:n,close(){if(!closed){closed=true;inflight--;reserved-=n;}}};
 }
 function gateScope(s,r){return r==='ai'?cfg.projects:null;}
 function hasScope(r,name){return r==='owner'||!cfg.scopes||cfg.scopes.has(defs[name][1]);}
 function quota(s,bytes,ownReservation=0){c.requireThat(used(s)+reserved-ownReservation+bytes<=cfg.maxStorage,'Storage quota exceeded');}
 const pump=async()=>{
  if(busy)return;busy=true;
  try{
   if(!view().jobs.some(x=>x.status==='queued'&&Date.parse(x.nextAttemptAt??x.createdAt)<=Date.now()))return;
   const j=await tx(s=>{const x=s.jobs.find(x=>x.status==='queued'&&Date.parse(x.nextAttemptAt??x.createdAt)<=Date.now());if(x){x.status='running';x.attempts++;x.startedAt=c.now();}return x;});
   if(!j)return;let out;
   try{
    out=await execute(dir,view(),j);
    await tx(s=>{const x=c.find(s.jobs,j.id);quota(s,out.assets.reduce((n,a)=>n+a.bytes,0));x.status='succeeded';x.result=out.result;x.error=null;x.finishedAt=c.now();s.assets.push(...out.assets);c.event(s,'job.succeeded',{episodeId:x.episodeId,jobId:x.id});});
   }catch(err){
    if(out)await Promise.all(out.assets.map(a=>unlink(mediaPath(dir,a.id,a.kind==='video'?'mp4':'jpg')).catch(()=>{})));
    await tx(s=>{const x=c.find(s.jobs,j.id);x.status=x.attempts>=3?'dead':'queued';x.error=err instanceof c.InputError?err.message:'Media operation failed';x.nextAttemptAt=new Date(Date.now()+1000*2**x.attempts).toISOString();c.event(s,'job.failed',{episodeId:x.episodeId,jobId:x.id,attempt:x.attempts});});
   }
  }finally{busy=false;}
 };
 const timer=setInterval(()=>pump().catch(()=>console.error('Worker persistence failure')),1000);timer.unref();
 async function verifyPackage(s,e){
  const pkg=p.approvedPackage(e),refs=[...pkg.payload.shots.flatMap(x=>x.referenceReceipts),...pkg.payload.characters.flatMap(x=>x.referenceReceipts)];
  for(const r of refs){const a=c.find(s.assets,r.assetId);c.requireThat(a.sha256===r.sha256&&a.bytes===r.bytes,'Reference changed since approval');await verifyAsset(dir,a);}
  return pkg;
 }
 async function call(name,a,r,requestId){
  c.requireThat(Object.hasOwn(defs,name),'Unknown MCP tool');c.requireThat(hasScope(r,name),'Tool scope denied');validate(a,defs[name][2]);
  const s=view(),scope=gateScope(s,r);
  const e=Object.hasOwn(a,'episodeId')?p.accessibleEpisode(s,scope,a.episodeId):null;
  const project=Object.hasOwn(a,'projectId')?p.accessibleProject(s,scope,a.projectId):null;
  const mutateTool=fn=>tx(s=>p.recurring(s,name,a,scope,()=>{const out=fn(s);if(out?.id)c.event(s,'mcp.mutated',{episodeId:e?.id??(name==='create_episode'?out.id:undefined),requestId,tool:name});return out;}));
  switch(name){
   case 'create_episode':return mutateTool(s=>{const project=p.chooseEpisodeProject(s,a,scope),e=c.episode(s,a);e.projectId=project.id;return e;});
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
   case 'assemble_video':return tx(s=>c.enqueue(s,{...a,type:'assemble'}));
   case 'get_job_status':return p.accessibleJob(s,scope,a.jobId);
   case 'get_worker_health':{const grouped={};for(const j of s.jobs.filter(j=>!scope||scope.has(c.find(s.episodes,j.episodeId).projectId)))grouped[j.status]=(grouped[j.status]??0)+1;return {...await checkedHealth(),busy:!!grouped.running,jobCounts:grouped,mode:'local-single-worker'};}
   case 'get_keyframe':{const asset=p.accessibleAsset(s,scope,a.assetId);c.requireThat(['frame','reference'].includes(asset.kind),'Not an image');return {image:(await readFile(await verifyAsset(dir,asset))).toString('base64'),atSeconds:asset.atSeconds??null};}
   case 'save_quality_review':return tx(s=>c.review(s,a));
   case 'compare_video_versions':{const shot=c.find(e.shots,a.shotId),v=c.find(shot.versions,a.versionId),w=c.find(shot.versions,a.otherVersionId);return {shotId:shot.id,first:{versionId:v.id,assetId:v.assetId,status:v.status,metadata:c.find(s.assets,v.assetId).info},second:{versionId:w.id,assetId:w.assetId,status:w.status,metadata:c.find(s.assets,w.assetId).info},visualComparison:'not_performed'};}
   case 'create_revision_package':{const shot=c.find(e.shots,a.shotId),v=c.find(shot.versions,a.versionId);c.requireThat(shot.versions.at(-1).id===v.id&&v.status==='revision'&&v.review,'Current revision findings required');return {episodeId:e.id,shotId:shot.id,versionId:v.id,assetId:v.assetId,review:v.review,productionPackageSha256:p.approvedPackage(e).sha256,externalSpendingAuthorized:false};}
   case 'get_production_cost':return p.costReport(e);
   case 'list_events':return s.events.filter(x=>x.episodeId===e.id).slice(-100);
  }
 }
 async function rpc(req,res,r){
  if(req.method==='GET'||req.method==='DELETE'){res.writeHead(405,{allow:'POST'});return res.end();}
  if(req.method!=='POST')return json(res,405,{error:'POST required'});
  if(mime(req)!=='application/json')return json(res,415,{error:'JSON required'});
  if(req.headers.accept&&!/(?:application\/json|\*\/\*)/i.test(req.headers.accept))return json(res,406,{error:'JSON response must be accepted'});
  if(req.headers['mcp-protocol-version']&&!protocols.includes(req.headers['mcp-protocol-version']))return json(res,400,{error:'Unsupported MCP protocol version'});
  let m;try{m=await body(req);}catch{return json(res,400,{jsonrpc:'2.0',id:null,error:{code:-32700,message:'Invalid JSON request'}});}
  const validId=typeof m.id==='string'||typeof m.id==='number'&&Number.isFinite(m.id);
  const id=validId?m.id:null,reply=result=>json(res,200,{jsonrpc:'2.0',id,result});
  const error=(code,message,status=200)=>json(res,status,{jsonrpc:'2.0',id,error:{code,message}});
  if(m.jsonrpc!=='2.0'||typeof m.method!=='string'||Object.hasOwn(m,'id')&&!validId)return error(-32600,'Invalid request',400);
  if(!Object.hasOwn(m,'id')){if(!m.method.startsWith('notifications/'))return error(-32600,'Unsupported notification',400);res.writeHead(202);return res.end();}
  if(m.method==='initialize')return reply({protocolVersion:protocols.includes(m.params?.protocolVersion)?m.params.protocolVersion:protocols[0],capabilities:{tools:{}},serverInfo:{name:'thuyens-office',version:'0.3.1'}});
  if(m.method==='ping')return reply({});
  if(m.method==='tools/list')return reply({tools:Object.entries(defs).filter(([name])=>hasScope(r,name)).map(([name,[description,,inputSchema]])=>({name,description,inputSchema}))});
  if(m.method==='tools/call'){
   try{const v=await call(m.params?.name,m.params?.arguments??{},r,res.getHeader('x-request-id'));return reply({content:v?.image?[{type:'image',mimeType:'image/jpeg',data:v.image},{type:'text',text:'Timestamp: '+v.atSeconds+'s'}]:[{type:'text',text:JSON.stringify(v)}]});}
   catch(err){return reply({isError:true,content:[{type:'text',text:safeErr(err)}]});}
  }
  return error(-32601,'Method not found');
 }
 return async(req,res,path)=>{
  if(path!=='/mcp'&&!path.startsWith('/api/v3/'))return false;
  if(!validateOrigin(req)){json(res,403,{error:'Origin rejected'});return true;}
  const r=role(req,cfg);
  if(!r){res.setHeader('www-authenticate','Bearer realm="thuyens-office-local"');json(res,401,{error:'Bearer token required'});return true;}
  if(path==='/mcp'){if(mcpBusy>=8){json(res,429,{error:'MCP concurrency limit'});return true;}mcpBusy++;try{await rpc(req,res,r);}finally{mcpBusy--;}return true;}
  if(r!=='owner'){json(res,403,{error:'Owner route'});return true;}
  if(req.method==='GET'&&path==='/api/v3/state'){json(res,200,view());return true;}
  const op=path.match(/^\/api\/v3\/owner\/(\w+)$/);
  if(req.method==='POST'&&op){
   if(['preview_spec','approve_spec','reseal_spec'].includes(op[1])){
    const a=await body(req),snapshot=structuredClone(view()),e=c.find(snapshot.episodes,a.episodeId);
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
   if(Object.hasOwn(owners,op[1])){const a=await body(req);json(res,200,await tx(s=>owners[op[1]](s,a)));return true;}
  }
  const reference=path.match(/^\/api\/v3\/reference\/([\w-]+)$/),upload=path.match(/^\/api\/v3\/upload\/([\w-]+)\/([\w-]+)$/);
  if(req.method==='PUT'&&(reference||upload)){
   const e=c.find(view().episodes,(reference||upload)[1]),ext=reference?'jpg':'mp4';
   c.requireThat(reference?e.phase==='draft':e.phase==='production',reference?'Reference upload requires draft':'Spec approval required');
   if(upload)c.find(e.shots,upload[2]);
   c.requireThat(mime(req)===(reference?'image/jpeg':'video/mp4'),'Media Content-Type invalid');
   const reservation=reserve(req,reference?2*1024*1024:150*1024*1024),id=c.uid(),file=mediaPath(dir,id,ext),hash=createHash('sha256');let bytes=0,created=false;
   try{
    const handle=await open(file,'wx',0o600);created=true;
    await pipeline(req,new Transform({transform(chunk,_,cb){bytes+=chunk.length;if(bytes>reservation.limit)return cb(new c.InputError('Upload exceeds reserved size'));hash.update(chunk);cb(null,chunk);}}),handle.createWriteStream());
    c.requireThat(bytes>0,'Empty upload');const sha256=hash.digest('hex');
    c.requireThat(!req.headers['x-content-sha256']||req.headers['x-content-sha256']===sha256,'Upload checksum mismatch');
    let info;
    try{info=reference?await probeImage(file):await probe(file);}catch{throw new c.InputError(reference?'JPEG decoding failed':'MP4 validation failed');}
    const asset={id,episodeId:e.id,kind:reference?'reference':'video',bytes,sha256,integritySource:'upload_sha256',info};
    const result=await tx(s=>{quota(s,bytes,reservation.limit);if(reference){c.requireThat(c.find(s.episodes,e.id).phase==='draft','Already approved');s.assets.push(asset);return asset;}return c.register(s,{episodeId:e.id,shotId:upload[2]},asset);});
    json(res,201,result);
   }catch(err){if(created)await unlink(file).catch(()=>{});throw err;}
   finally{reservation.close();}
   return true;
  }
  const download=path.match(/^\/api\/v3\/asset\/([\w-]+)$/);
  if(req.method==='GET'&&download){const a=c.find(view().assets,download[1]),file=await verifyAsset(dir,a);res.writeHead(200,{'content-type':a.kind==='video'?'video/mp4':'image/jpeg','content-length':a.bytes,'cache-control':'no-store','x-content-type-options':'nosniff','x-content-sha256':a.sha256});await pipeline(createReadStream(file),res);return true;}
  json(res,404,{error:'Not found'});return true;
 };
}
