import {createHash,randomUUID} from 'node:crypto';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SHA=/^[a-f0-9]{64}$/;
const UID=/^[A-Za-z0-9_-]{1,128}$/;
const WORKER=/^[A-Za-z0-9_.-]{1,64}$/;
const TERMINAL=new Set(['succeeded','failed','cancelled']);
const PRODUCTION_KINDS=new Set(['verify_asset']); // no paid provider jobs
const failure=code=>Object.assign(new Error(code),{code});
const need=(ok,code)=>{if(!ok)throw failure(code);};
const jp=id=>'productionJobs/'+id,op=id=>'jobOutbox/'+id;
const projectPath=id=>'projects/'+id;
const valid=(p,v)=>typeof v==='string'&&p.test(v);
const digest=s=>createHash('sha256').update(s).digest('hex');
const canonical=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canonical).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
function exact(row,msg){return row&&row.id===msg.job_id&&row.project_id===msg.project_id&&row.input_sha256===msg.input_sha256;}
function sameLease(row,worker,fence,time){return row&&row.status==='running'&&row.worker_id===worker&&row.fence===fence&&row.lease_until_ms>time;}
function checkMessage(m){need(m&&valid(UUID,m.job_id)&&valid(UUID,m.project_id)&&valid(SHA,m.input_sha256),'invalid_dispatch_message');}
function checkLease(worker,seconds){need(valid(WORKER,worker)&&Number.isInteger(seconds)&&seconds>=5&&seconds<=300,'invalid_worker_lease');}
function outbox(j,id,time){return {id,job_id:j.id,project_id:j.project_id,input_sha256:j.input_sha256,dispatch_generation:j.generation,dispatchState:'pending',claimAfter:time,fence:0,dispatcher:null,lease_until_ms:null,dispatched_at_ms:null};}
export function createFirestoreQueueStore({db,now=()=>Date.now()}){
 need(db&&typeof db.transaction==='function'&&typeof db.query==='function','firestore_store_required');
 return Object.freeze({
  /** Invoked only by trusted owner/editor server code, NOT remote MCP writes. */
  async enqueue({actorId,projectId,episodeId,idempotencyKey,kind,inputSha256,payload}){
   need(valid(UID,actorId)&&valid(UUID,projectId)&&valid(UUID,episodeId)&&typeof idempotencyKey==='string'&&/^[A-Za-z0-9_.-]{1,128}$/.test(idempotencyKey)&&PRODUCTION_KINDS.has(kind)&&valid(SHA,inputSha256)&&payload&&Object.keys(payload).length===1&&valid(UUID,payload.asset_id),'invalid_job_request');
   const key=digest(JSON.stringify([projectId,idempotencyKey])),kid='jobIdempotency/'+key,id=randomUUID(),oid=randomUUID();
   const requestHash=digest(canonical({projectId,episodeId,kind,inputSha256,payload}));
   return db.transaction(async tx=>{
    const p=await tx.get(projectPath(projectId)), member=await tx.get(projectPath(projectId)+'/members/'+actorId), ep=await tx.get(projectPath(projectId)+'/episodes/'+episodeId),asset=await tx.get(projectPath(projectId)+'/assets/'+payload.asset_id),old=await tx.get(kid);
    need(p&&(p.ownerId===actorId||member?.role==='editor'&&(member.active===undefined||member.active===true)),'project_access_denied');
    need(ep&&ep.projectId===projectId&&asset&&asset.projectId===projectId&&asset.id===payload.asset_id&&asset.state==='verified'&&asset.sha256===inputSha256,'invalid_job_asset');
    if(old){need(old.requestHash===requestHash,'idempotency_conflict');const prior=await tx.get(jp(old.jobId));need(prior&&prior.project_id===projectId,'idempotency_record_invalid');return prior;}
    const t=now(),j={id,project_id:projectId,episode_id:episodeId,kind,input_sha256:inputSha256,payload,status:'queued',available_at_ms:t,attempts:0,generation:0,fence:0,worker_id:null,lease_until_ms:null,error_code:null,output_sha256:null,result:null,created_at_ms:t,updated_at_ms:t};
    tx.create(jp(id),j);tx.create(kid,{projectId,requestHash,jobId:id});tx.create(op(oid),outbox(j,oid,t));return j;
   });
  },
  async claimOutbox(dispatcher,limit,seconds){
   checkLease(dispatcher,seconds);need(Number.isInteger(limit)&&limit>=1&&limit<=10,'invalid_outbox_limit');
   const t=now();const rows=await db.query('jobOutbox',{where:[{field:'dispatchState',op:'eq',value:'pending'},{field:'claimAfter',op:'lte',value:t}],orderBy:[{field:'claimAfter',direction:'ASCENDING'}],limit});
   const claims=[];
   for(const candidate of rows){
    if(!valid(UUID,candidate.id))continue;
    const claimed=await db.transaction(async tx=>{
      const r=await tx.get(op(candidate.id)),time=now();
      if(!r||r.id!==candidate.id||r.dispatchState!=='pending'||r.claimAfter>time)return null;
      checkMessage(r);const next={...r,dispatcher,fence:r.fence+1,lease_until_ms:time+seconds*1000,claimAfter:time+seconds*1000};tx.set(op(r.id),next);return next;
    });if(claimed)claims.push(claimed);
   }return claims;
  },
  async ackOutbox(row,dispatcher){
   need(valid(UUID,row?.id)&&valid(WORKER,dispatcher)&&Number.isSafeInteger(row.fence),'invalid_outbox_ack');
   return db.transaction(async tx=>{const r=await tx.get(op(row.id)),t=now();if(!r||r.dispatchState!=='pending'||r.dispatcher!==dispatcher||r.fence!==row.fence||r.lease_until_ms<=t)return false;tx.set(op(r.id),{...r,dispatchState:'dispatched',dispatched_at_ms:t,lease_until_ms:null});return true;});
  },
  async claimJob(msg,worker,seconds){
   checkMessage(msg);checkLease(worker,seconds);
   return db.transaction(async tx=>{
    const r=await tx.get(jp(msg.job_id)),t=now();
    if(!exact(r,msg)||TERMINAL.has(r.status))return null;
    if(r.status==='running'&&r.lease_until_ms>t||r.status==='queued'&&r.available_at_ms>t)return null;
    if(!['running','queued'].includes(r.status))return null;
    if(r.attempts>=5){tx.set(jp(r.id),{...r,status:'failed',error_code:'attempt_limit',worker_id:null,lease_until_ms:null,updated_at_ms:t});return null;}
    const next={...r,status:'running',attempts:r.attempts+1,fence:r.fence+1,worker_id:worker,lease_until_ms:t+seconds*1000,updated_at_ms:t};
    tx.set(jp(r.id),next);return next;
   });
  },
  async state(msg){checkMessage(msg);const r=await db.get(jp(msg.job_id));return exact(r,msg)?r.status:null;},
  async heartbeat(row,worker,seconds){
   checkLease(worker,seconds);need(valid(UUID,row?.id)&&Number.isSafeInteger(row.fence),'invalid_worker_lease');
   return db.transaction(async tx=>{const r=await tx.get(jp(row.id)),t=now();if(!sameLease(r,worker,row.fence,t))return false;tx.set(jp(r.id),{...r,lease_until_ms:t+seconds*1000,updated_at_ms:t});return true;});
  },
  async complete(row,worker,output){
   need(valid(UUID,row?.id)&&valid(WORKER,worker)&&Number.isSafeInteger(row.fence)&&valid(SHA,output?.sha256)&&output.result&&typeof output.result==='object'&&!Array.isArray(output.result)&&Buffer.byteLength(JSON.stringify(output.result),'utf8')<=65536,'invalid_job_result');
   return db.transaction(async tx=>{const r=await tx.get(jp(row.id)),t=now();if(!sameLease(r,worker,row.fence,t))return false;
    // Integrity job receipt must equal the exact immutable asset input.
    if(r.kind==='verify_asset'&&(output.sha256!==r.input_sha256||output.result.verified_sha256!==r.input_sha256||output.result.asset_id!==r.payload.asset_id))throw failure('job_integrity_mismatch');
    tx.set(jp(r.id),{...r,status:'succeeded',output_sha256:output.sha256,result:output.result,error_code:null,worker_id:null,lease_until_ms:null,updated_at_ms:t});return true;});
  },
  async fail(row,worker,retryable,code){
   need(valid(UUID,row?.id)&&valid(WORKER,worker)&&Number.isSafeInteger(row.fence)&&typeof retryable==='boolean'&&typeof code==='string'&&/^[a-z0-9_]{1,64}$/.test(code),'invalid_job_failure');
   const oid=randomUUID();
   return db.transaction(async tx=>{const r=await tx.get(jp(row.id)),t=now();if(!sameLease(r,worker,row.fence,t))return false;
    const retry=retryable&&r.attempts<5,available=t+Math.min(60000,2**r.attempts*1000),next={...r,status:retry?'queued':'failed',available_at_ms:available,generation:r.generation+1,error_code:code,worker_id:null,lease_until_ms:null,updated_at_ms:t};
    tx.set(jp(r.id),next);if(retry)tx.create(op(oid),outbox(next,oid,available));return true;});
  },
  async getJobAsset(row,worker,assetId){
   need(valid(UUID,row?.id)&&valid(WORKER,worker)&&Number.isSafeInteger(row.fence)&&valid(UUID,assetId),'invalid_job_asset');
   return db.transaction(async tx=>{const r=await tx.get(jp(row.id)),t=now();if(!sameLease(r,worker,row.fence,t)||r.kind!=='verify_asset'||r.payload.asset_id!==assetId)return null;
    const a=await tx.get(projectPath(r.project_id)+'/assets/'+assetId);
    if(!a||a.id!==assetId||a.projectId!==r.project_id||a.state!=='verified'||a.sha256!==r.input_sha256)return null;
    return {id:a.id,project_id:a.projectId,object_key:a.key,bytes:a.bytes,sha256:a.sha256,mime:a.mime,etag:a.etag};});
  }
 });
}
