/** Server-only Firestore transactional repository for private verified assets. */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UID=/^[A-Za-z0-9_-]{1,128}$/;
const HASH=/^[0-9a-f]{64}$/;
const ETAG=/^"[0-9a-f]{32}(-[0-9]+)?"$/i;
const MIME=new Set(['image/jpeg','video/mp4']);
const READ=new Set(['owner','editor','reviewer','reader']);
const WRITE=new Set(['owner','editor']);
const MiB=1024*1024,MAX=100*MiB,PART=5*MiB;
const fail=(code,status=409)=>Object.assign(new Error(code),{code,status});
const requireThat=(x,c,s)=>{if(!x)throw fail(c,s);};
const uuid=x=>typeof x==='string'&&UUID.test(x);
const uid=x=>typeof x==='string'&&UID.test(x);
const pathProject=p=>'projects/'+p;
const pathUpload=(p,i)=>pathProject(p)+'/uploads/'+i;
const pathAsset=(p,i)=>pathProject(p)+'/assets/'+i;
const keyFor=(p,i)=>pathUpload(p,i);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const identity=({actorId,projectId,id},needsId=true)=>requireThat(uid(actorId)&&uuid(projectId)&&(!needsId||uuid(id)),'r2_repository_invalid_identity',400);
const uploadValid=s=>s&&uuid(s.id)&&uid(s.actorId)&&uuid(s.projectId)&&s.key===keyFor(s.projectId,s.id)&&int(s.bytes)&&s.bytes>0&&s.bytes<=MAX&&MIME.has(s.mime)&&typeof s.sha256==='string'&&HASH.test(s.sha256)&&int(s.expiresAtMs)&&int(s.version)&&s.version>=1&&(['reserved','uploading','verifying','verified','aborted'].includes(s.state))&&(s.mode==='single'?s.bytes<=10*MiB&&s.partSize===null:s.mode==='multipart'&&s.bytes>PART&&s.partSize===PART);
const assetValid=a=>a&&uuid(a.id)&&uuid(a.projectId)&&a.key===keyFor(a.projectId,a.id)&&int(a.bytes)&&a.bytes>0&&a.bytes<=MAX&&MIME.has(a.mime)&&typeof a.sha256==='string'&&HASH.test(a.sha256)&&typeof a.etag==='string'&&ETAG.test(a.etag)&&a.state==='verified'&&int(a.verifiedAtMs);
const viewSession=s=>s?{...s,expiresAt:new Date(s.expiresAtMs).toISOString()}:null;
const viewAsset=a=>a?{...a,verifiedAt:new Date(a.verifiedAtMs).toISOString()}:null;

/** db: trusted server adapter with get and serializable transaction. Firestore
 * transactions can retry; callbacks do no external I/O and all reads precede writes.
 * Upload state, quota, and membership are checked inside the same transaction.
 */
export function createR2FirestoreRepository({db,now=()=>Date.now()}){
 requireThat(db&&typeof db.get==='function'&&typeof db.transaction==='function'&&typeof now==='function','r2_repository_configuration_invalid',500);
 async function role(tx,actorId,projectId){
  const p=await tx.get(pathProject(projectId));
  if(!p)return {p:null,role:null};
  if(p.ownerId===actorId)return {p,role:'owner'};
  const m=await tx.get(pathProject(projectId)+'/members/'+actorId);
  // A membership record cannot invent another owner; only the root ownerId can.
  return {p,role:(m?.active===undefined||m?.active===true)&&['editor','reviewer','reader'].includes(m?.role)?m.role:null};
 }
 function quota(p){
  requireThat(int(p?.storageQuotaBytes)&&int(p?.storageReservedBytes)&&int(p?.storageUsedBytes)&&Number.isSafeInteger(p.storageReservedBytes+p.storageUsedBytes)&&p.storageReservedBytes+p.storageUsedBytes<=p.storageQuotaBytes,'r2_repository_quota_invalid',500);
 }
 function owned(row,s){
  if(!row)return null;
  requireThat(uploadValid(row),'r2_repository_bad_response',500);
  return row.actorId===s.actorId&&row.projectId===s.projectId&&row.id===s.id?row:null;
 }
 async function run(fn){
  try{return await db.transaction(fn);}
  catch(e){if(typeof e?.code==='string'&&/^r2_repository_[a-z_]+$/.test(e.code))throw e;throw fail('r2_repository_unavailable',502);}
 }
 async function change(s,states,patch,{expires=true,refuse=false}={}){
  identity(s);requireThat(int(s.version)&&s.version>=1,'r2_repository_invalid_version',400);
  return run(async tx=>{
   const r=await role(tx,s.actorId,s.projectId);
   requireThat(WRITE.has(r.role),'r2_repository_access_denied',403);
   const path=pathUpload(s.projectId,s.id),row=owned(await tx.get(path),s);
   if(!row||row.version!==s.version||!states.includes(row.state)||(expires&&row.expiresAtMs<=now())){
    if(refuse)return null;
    throw fail('r2_repository_conflict');
   }
   const next={...row,...patch(row),version:row.version+1};
   requireThat(uploadValid(next),'r2_repository_bad_response',500);
   await tx.set(path,next);return viewSession(next);
  });
 }
 return {
  authorize:async s=>{
   identity(s,false);
   return run(async tx=>{const r=await role(tx,s.actorId,s.projectId);return s.permission==='write'?WRITE.has(r.role):s.permission==='read'&&READ.has(r.role);});
  },
  reserve:async s=>{
   identity(s);const expiresAtMs=Date.parse(s.expiresAt);
   // Persist only intended fields: no caller-supplied permissions/counters.
   const row={id:s.id,projectId:s.projectId,actorId:s.actorId,key:s.key,bytes:s.bytes,mime:s.mime,sha256:s.sha256,mode:s.mode,partSize:s.partSize,uploadId:null,state:'reserved',version:1,expiresAtMs};
   requireThat(uploadValid(row)&&expiresAtMs>now()&&expiresAtMs<=now()+15*60*1000,'r2_repository_invalid_reservation',400);
   return run(async tx=>{
    const {p,role:r}=await role(tx,s.actorId,s.projectId);
    requireThat(WRITE.has(r),'r2_repository_access_denied',403);quota(p);
    const path=pathUpload(s.projectId,s.id),old=owned(await tx.get(path),s);
    if(old){
     requireThat(['id','actorId','projectId','key','bytes','mime','sha256','mode','partSize','expiresAtMs'].every(k=>old[k]===row[k]),'r2_repository_conflict');
     return viewSession(old);
    }
    const size=p.storageReservedBytes+p.storageUsedBytes+row.bytes;
    requireThat(Number.isSafeInteger(size)&&size<=p.storageQuotaBytes,'r2_repository_quota_exceeded');
    await tx.create(path,row);await tx.set(pathProject(s.projectId),{...p,storageReservedBytes:p.storageReservedBytes+row.bytes});
    return viewSession(row);
   });
  },
  get:async s=>{
   identity(s);return run(async tx=>{
    requireThat(WRITE.has((await role(tx,s.actorId,s.projectId)).role),'r2_repository_access_denied',403);
    return viewSession(owned(await tx.get(pathUpload(s.projectId,s.id)),s));
   });
  },
  setUploadId:async s=>{
   requireThat(typeof s.uploadId==='string'&&s.uploadId.length>0&&s.uploadId.length<=1024&&!/[\u0000-\u001f]/.test(s.uploadId),'r2_repository_invalid_upload_id',400);
   return change(s,['reserved'],row=>{requireThat(row.mode==='multipart'&&row.uploadId===null,'r2_repository_conflict');return {uploadId:s.uploadId,state:'uploading'};},{refuse:true});
  },
  claimVerification:async s=>change(s,['reserved','uploading'],row=>{
   requireThat(row.mode==='single'?row.state==='reserved':row.state==='uploading'&&typeof row.uploadId==='string'&&row.uploadId.length>0,'r2_repository_conflict');
   return {state:'verifying'};
  }),
  releaseVerification:async s=>!!await change(s,['verifying'],row=>({state:row.uploadId===null?'reserved':'uploading'}),{expires:false}),
  abort:async s=>!!await change(s,['reserved','uploading'],()=>({state:'aborted'}),{expires:false}),
  finalize:async s=>{
   identity(s);requireThat(int(s.version)&&s.version>=1,'r2_repository_invalid_version',400);
   return run(async tx=>{
    const {p,role:r}=await role(tx,s.actorId,s.projectId);
    requireThat(WRITE.has(r),'r2_repository_access_denied',403);quota(p);
    const upload=pathUpload(s.projectId,s.id),asset=pathAsset(s.projectId,s.id);
    const row=owned(await tx.get(upload),s),existing=await tx.get(asset);
    if(!row||row.state!=='verifying'||row.version!==s.version||row.expiresAtMs<=now())throw fail('r2_repository_conflict');
    requireThat(!existing&&s.key===row.key&&s.verifiedBytes===row.bytes&&s.verifiedSha256===row.sha256&&s.verifiedMime===row.mime&&typeof s.etag==='string'&&ETAG.test(s.etag)&&s.media?.valid===true,'r2_repository_integrity_mismatch');
    requireThat(p.storageReservedBytes>=row.bytes&&Number.isSafeInteger(p.storageUsedBytes+row.bytes),'r2_repository_quota_invalid',500);
    const result={id:row.id,projectId:row.projectId,key:row.key,bytes:row.bytes,sha256:row.sha256,mime:row.mime,etag:s.etag,state:'verified',verifiedAtMs:now()};
    requireThat(assetValid(result),'r2_repository_bad_response',500);
    await tx.create(asset,result);
    await tx.set(upload,{...row,state:'verified',version:row.version+1});
    await tx.set(pathProject(s.projectId),{...p,storageReservedBytes:p.storageReservedBytes-row.bytes,storageUsedBytes:p.storageUsedBytes+row.bytes});
    return viewAsset(result);
   });
  },
  getAsset:async s=>{
   identity(s);return run(async tx=>{
    requireThat(READ.has((await role(tx,s.actorId,s.projectId)).role),'r2_repository_access_denied',403);
    const a=await tx.get(pathAsset(s.projectId,s.id));
    if(!a)return null;
    requireThat(assetValid(a)&&a.id===s.id&&a.projectId===s.projectId,'r2_repository_bad_response',500);
    return viewAsset(a);
   });
  }
 };
}
