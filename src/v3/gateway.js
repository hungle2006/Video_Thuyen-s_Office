import {timingSafeEqual,createHash} from 'node:crypto';
import {createWriteStream,createReadStream} from 'node:fs';
import {mkdir,readFile,unlink,stat} from 'node:fs/promises';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
import {resolve} from 'node:path';
import * as c from './core.js';
import {execute,mediaPath,probe} from './media.js';
const string={type:'string'}, integer={type:'integer'}, bool={type:'boolean'}, object={type:'object'}, array={type:'array'};
const schema=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
const defs={
 create_episode:['Create versioned script and shot ledger',schema({title:string,series:string,script:string,budgetCredits:integer,budgetUsdMicros:integer,shots:array},['title','series','script','budgetCredits','shots'])],
 list_episodes:['List project episodes',schema({})],
 get_episode:['Read script, shot versions, budget and memory',schema({episodeId:string})],
 save_memory:['Append timestamped world-state or production evidence',schema({episodeId:string,kind:string,note:string})],
 export_production_package:['Read approved production brief for external factory; no provider call',schema({episodeId:string})],
 inspect_video:['Queue real FFprobe and keyframe extraction',schema({episodeId:string,shotId:string,versionId:string})],
 get_job_status:['Read durable job status and result',schema({jobId:string})],
 get_keyframe:['Return actual JPEG frame or approved reference for AI inspection',schema({assetId:string})],
 save_quality_review:['Save evidence-based independent review for exact inspected version',schema({episodeId:string,shotId:string,versionId:string,jobId:string,score:integer,issues:array,notes:string})],
 assemble_video:['Queue assembly of owner-approved versions only',schema({episodeId:string})],
 list_events:['Read recent audit events',schema({episodeId:string})],
};
const owners={
 approve_spec:c.gate, record_cost:c.ledger, approve_shot:c.approveShot, approve_final:c.finalize
};
function equal(a,b){if(typeof a!=='string'||!b)return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
export function role(req){
 const token=req.headers.authorization?.replace(/^Bearer /,'');
 if(equal(token,process.env.OWNER_TOKEN))return 'owner';
 if(equal(token,process.env.MCP_TOKEN))return 'ai';
 return null;
}
export function validateOrigin(req){
 const origin=req.headers.origin;if(!origin)return true;
 try{const u=new URL(origin);return ['127.0.0.1','localhost','[::1]'].includes(u.hostname)&&u.host===req.headers.host;}catch{return false;}
}
function validate(a,sch){
 c.requireThat(a&&typeof a==='object'&&!Array.isArray(a),'Arguments must be object');
 for(const k of sch.required)c.requireThat(Object.hasOwn(a,k),'Missing '+k);
 for(const [k,v] of Object.entries(a)){const t=sch.properties[k]?.type;c.requireThat(t&&(t==='array'?Array.isArray(v):t==='integer'?Number.isSafeInteger(v):typeof v===t),'Invalid '+k);}
}
export async function createV3({dataDir,mutate,getState,json,body}){
 const dir=resolve(dataDir,'media');await mkdir(dir,{recursive:true,mode:0o700});
 const tx=fn=>mutate(s=>{s.v3??=c.init();return fn(s.v3);});
 const view=()=>getState().v3??c.init();
 await tx(s=>{for(const j of s.jobs.filter(x=>x.status==='running')){j.status=j.attempts>=3?'dead':'queued';j.error='Interrupted worker recovered';}});
 let busy=false;
 const pump=async()=>{
  if(busy)return;busy=true;
  try{
   if(!view().jobs.some(x=>x.status==='queued'))return;
   const j=await tx(s=>{const x=s.jobs.find(x=>x.status==='queued');if(x){x.status='running';x.attempts++;x.startedAt=c.now();}return x;});
   if(!j)return;
   try{const out=await execute(dir,view(),j);await tx(s=>{const x=c.find(s.jobs,j.id);x.status='succeeded';x.result=out.result;x.finishedAt=c.now();s.assets.push(...out.assets);c.event(s,'job.succeeded',{episodeId:x.episodeId,jobId:x.id});});}
   catch(err){await tx(s=>{const x=c.find(s.jobs,j.id);x.status=x.attempts>=3?'dead':'queued';x.error=String(err.message).slice(0,1000);c.event(s,'job.failed',{episodeId:x.episodeId,jobId:x.id,attempt:x.attempts});});}
  }finally{busy=false;}
 };
 const timer=setInterval(()=>pump().catch(e=>console.error('Worker:',e.message)),1000);timer.unref();
 async function call(name,a){
  c.requireThat(Object.hasOwn(defs,name),'Unknown MCP tool');validate(a,defs[name][1]);
  switch(name){
   case 'create_episode':return tx(s=>c.episode(s,a));
   case 'list_episodes':return view().episodes.map(({id,title,series,phase})=>({id,title,series,phase}));
   case 'get_episode':return c.find(view().episodes,a.episodeId);
   case 'save_memory':return tx(s=>{const e=c.find(s.episodes,a.episodeId);const m={id:c.uid(),kind:c.str(a.kind,'kind',100),note:c.str(a.note,'note',8000),at:c.now()};e.memory.push(m);return m;});
   case 'export_production_package':{const e=c.find(view().episodes,a.episodeId);c.requireThat(e.phase!=='draft','Owner approval required');return {schemaVersion:3,episodeId:e.id,title:e.title,script:e.script,shots:e.shots.map(({id,number,duration,prompt,acceptance,references})=>({id,number,duration,prompt,acceptance,references})),memory:e.memory,budgetCredits:e.budget,budgetUsdMicros:e.budgetUsdMicros};}
   case 'inspect_video':return tx(s=>c.enqueue(s,{...a,type:'inspect'}));
   case 'assemble_video':return tx(s=>c.enqueue(s,{...a,type:'assemble'}));
   case 'get_job_status':return c.find(view().jobs,a.jobId);
   case 'get_keyframe':{const asset=c.find(view().assets,a.assetId);c.requireThat(['frame','reference'].includes(asset.kind),'Not an image');return {image:(await readFile(mediaPath(dir,asset.id,'jpg'))).toString('base64'),atSeconds:asset.atSeconds??null};}
   case 'save_quality_review':return tx(s=>c.review(s,a));
   case 'list_events':return view().events.filter(x=>x.episodeId===a.episodeId).slice(-100);
  }
 }
 async function rpc(req,res){
  if(req.method==='GET'||req.method==='DELETE'){res.writeHead(405,{allow:'POST'});return res.end();}
  if(req.method!=='POST')return json(res,405,{error:'POST required'});
  if(!req.headers['content-type']?.startsWith('application/json'))return json(res,415,{error:'JSON required'});
  const m=await body(req),id=m.id??null;
  const reply=(result)=>json(res,200,{jsonrpc:'2.0',id,result});
  const error=(code,message)=>json(res,200,{jsonrpc:'2.0',id,error:{code,message}});
  if(m.jsonrpc!=='2.0'||typeof m.method!=='string')return error(-32600,'Invalid request');
  if(!Object.hasOwn(m,'id')){res.writeHead(202);return res.end();}
  if(m.method==='initialize')return reply({protocolVersion:['2025-11-25','2025-06-18','2025-03-26'].includes(m.params?.protocolVersion)?m.params.protocolVersion:'2025-11-25',capabilities:{tools:{}},serverInfo:{name:'thuyens-office',version:'0.3.0'}});
  if(m.method==='ping')return reply({});
  if(m.method==='tools/list')return reply({tools:Object.entries(defs).map(([name,[description,inputSchema]])=>({name,description,inputSchema}))});
  if(m.method==='tools/call'){
   try{const v=await call(m.params?.name,m.params?.arguments??{});return reply({content:v?.image?[{type:'image',mimeType:'image/jpeg',data:v.image},{type:'text',text:'Timestamp: '+v.atSeconds+'s'}]:[{type:'text',text:JSON.stringify(v)}]});}
   catch(err){return reply({isError:true,content:[{type:'text',text:err.message}]});}
  }
  return error(-32601,'Method not found');
 }
 return async(req,res,path)=>{
  if(path!=='/mcp'&&!path.startsWith('/api/v3/'))return false;
  if(!validateOrigin(req)){json(res,403,{error:'Origin rejected'});return true;}
  const r=role(req);
  if(!r){json(res,401,{error:'Bearer token required'});return true;}
  if(path==='/mcp'){await rpc(req,res);return true;}
  if(r!=='owner'){json(res,403,{error:'Owner route'});return true;}
  if(req.method==='GET'&&path==='/api/v3/state'){json(res,200,view());return true;}
  const op=path.match(/^\/api\/v3\/owner\/(\w+)$/);
  if(req.method==='POST'&&op&&Object.hasOwn(owners,op[1])){const a=await body(req);json(res,200,await tx(s=>owners[op[1]](s,a)));return true;}
  const reference=path.match(/^\/api\/v3\/reference\/([\w-]+)$/);
  if(req.method==='PUT'&&reference){
   const e=c.find(view().episodes,reference[1]);c.requireThat(e.phase==='draft','Reference upload requires draft');
   let bytes=0;const chunks=[];for await(const chunk of req){bytes+=chunk.length;c.requireThat(bytes<=2*1024*1024,'Reference exceeds 2 MiB');chunks.push(chunk);}
   const image=Buffer.concat(chunks);c.requireThat(image.length>4&&image[0]===255&&image[1]===216&&image.at(-2)===255&&image.at(-1)===217,'JPEG required');
   const asset={id:c.uid(),kind:'reference',episodeId:e.id,bytes,sha256:createHash('sha256').update(image).digest('hex')};
   const p=mediaPath(dir,asset.id,'jpg');
   try{await pipeline((await import('node:stream')).Readable.from([image]),createWriteStream(p,{flags:'wx',mode:0o600}));await tx(s=>{c.requireThat(c.find(s.episodes,e.id).phase==='draft','Already approved');s.assets.push(asset);});}catch(err){await unlink(p).catch(()=>{});throw err;}
   json(res,201,asset);return true;
  }
  const upload=path.match(/^\/api\/v3\/upload\/([\w-]+)\/([\w-]+)$/);
  if(req.method==='PUT'&&upload){
   const e=c.find(view().episodes,upload[1]);c.requireThat(e.phase==='production','Spec approval required');c.find(e.shots,upload[2]);
   const id=c.uid(),p=mediaPath(dir,id),hash=createHash('sha256');let bytes=0;
   try{
    await pipeline(req,new Transform({transform(chunk,_,cb){bytes+=chunk.length;if(bytes>150*1024*1024)return cb(new Error('Upload exceeds 150 MiB'));hash.update(chunk);cb(null,chunk);}}),createWriteStream(p,{flags:'wx',mode:0o600}));
    const info=await probe(p);const v=await tx(s=>c.register(s,{episodeId:upload[1],shotId:upload[2]},{id,episodeId:upload[1],kind:'video',bytes,sha256:hash.digest('hex'),info}));json(res,201,v);
   }catch(err){await unlink(p).catch(()=>{});throw err;}
   return true;
  }
  const download=path.match(/^\/api\/v3\/asset\/([\w-]+)$/);
  if(req.method==='GET'&&download){const a=c.find(view().assets,download[1]),p=mediaPath(dir,a.id,a.kind==='video'?'mp4':'jpg');const size=(await stat(p)).size;res.writeHead(200,{'content-type':a.kind==='video'?'video/mp4':'image/jpeg','content-length':size,'cache-control':'no-store','x-content-type-options':'nosniff'});await pipeline(createReadStream(p),res);return true;}
  json(res,404,{error:'Not found'});return true;
 };
}
