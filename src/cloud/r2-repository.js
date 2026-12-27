/**
 * Private, service-side Supabase PostgREST adapter for the upload RPCs.
 * Never export the generic RPC function or place this key in an MCP/client
 * bundle. Caller identity is the verified server-side OAuth subject UUID.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HASH=/^[0-9a-f]{64}$/;
const ETAG=/^"[0-9a-f]{32}(-[0-9]+)?"$/i;
const fail=(code,status=502)=>Object.assign(new Error(code),{code,status});
const requireThat=(x,c,s)=>{if(!x)throw fail(c,s);};
const unwrap=x=>Array.isArray(x)?(x.length===1?x[0]:x.length===0?null:undefined):x;

export function createR2SupabaseRepository({supabaseUrl,secretKey,fetchImpl=fetch}){
 requireThat(typeof supabaseUrl==='string'&&/^https:\/\/[a-z0-9]{20}\.supabase\.co\/?$/.test(supabaseUrl)&&typeof secretKey==='string'&&/^sb_secret_[A-Za-z0-9_-]{16,}$/.test(secretKey),'r2_repository_configuration_invalid',500);
 const origin=supabaseUrl.replace(/\/$/,'');
 async function rpc(name,args){
  let r;
  try{r=await fetchImpl(origin+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:secretKey,'content-type':'application/json','content-profile':'thuyen','accept-profile':'thuyen',accept:'application/json'},body:JSON.stringify(args),redirect:'error',signal:AbortSignal.timeout(15000)});}
  catch{throw fail('r2_repository_unavailable');}
  if(!r.ok){await r.body?.cancel().catch(()=>{});throw fail(r.status===401||r.status===403?'r2_repository_access_denied':'r2_repository_rejected',r.status===401||r.status===403?403:409);}
  let chunks=[],bytes=0;
  try{
   for await(const chunk of r.body||[]){bytes+=chunk.length;if(bytes>512*1024)throw fail('r2_repository_response_too_large');chunks.push(chunk);}
   const x=unwrap(JSON.parse(Buffer.concat(chunks).toString('utf8')));requireThat(x!==undefined,'r2_repository_bad_response');return x;
  }catch(e){await r.body?.cancel().catch(()=>{});throw fail(e?.code==='r2_repository_response_too_large'?e.code:'r2_repository_bad_response');}
 }
 const identity=({actorId,projectId,id})=>{
  requireThat(UUID.test(actorId)&&UUID.test(projectId)&&(id===undefined||UUID.test(id)),'r2_repository_invalid_identity',400);
  return {p_actor_id:actorId,p_project_id:projectId,...(id===undefined?{}:{p_session_id:id})};
 };
 const version=s=>{requireThat(Number.isSafeInteger(s.version)&&s.version>0,'r2_repository_invalid_version',400);return {...identity(s),p_expected_version:s.version};};
 function session(row){
  if(!row?.id)return null;
  const s={id:row.id,actorId:row.actor_id,projectId:row.project_id,key:row.staging_key,bytes:Number(row.byte_count),sha256:row.sha256,mime:row.mime_type,mode:row.mode,partSize:row.part_size===null?null:Number(row.part_size),uploadId:row.upload_id,state:row.state,version:row.version,expiresAt:row.expires_at};
  requireThat(UUID.test(s.id)&&UUID.test(s.actorId)&&UUID.test(s.projectId)&&s.key==='projects/'+s.projectId+'/uploads/'+s.id&&Number.isSafeInteger(s.bytes)&&s.bytes>0&&HASH.test(s.sha256)&&Number.isSafeInteger(s.version)&&s.version>0&&Number.isFinite(Date.parse(s.expiresAt)),'r2_repository_bad_response');
  return s;
 }
 function asset(row){
  if(!row?.id)return null;
  const a={id:row.id,projectId:row.project_id,key:row.object_key,bytes:Number(row.byte_count),sha256:row.sha256,mime:row.mime_type,etag:row.etag,state:'verified',verifiedAt:row.verified_at};
  requireThat(UUID.test(a.id)&&UUID.test(a.projectId)&&a.key==='projects/'+a.projectId+'/uploads/'+a.id&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&HASH.test(a.sha256)&&ETAG.test(a.etag)&&Number.isFinite(Date.parse(a.verifiedAt)),'r2_repository_bad_response');
  return a;
 }
 return {
  authorize:async({actorId,projectId,permission})=>{
   const role=await rpc('get_actor_role',identity({actorId,projectId}));
   return permission==='write'?['owner','editor'].includes(role):permission==='read'&&['owner','editor','reviewer','reader'].includes(role);
  },
  reserve:async s=>session(await rpc('reserve_upload',{...identity(s),p_staging_key:s.key,p_byte_count:s.bytes,p_sha256:s.sha256,p_mime_type:s.mime,p_expires_at:s.expiresAt,p_mode:s.mode,p_part_size:s.partSize})),
  get:async s=>session(await rpc('get_upload',identity(s))),
  setUploadId:async s=>session(await rpc('set_upload_id',{...version(s),p_upload_id:s.uploadId})),
  claimVerification:async s=>session(await rpc('claim_upload_verification',version(s))),
  releaseVerification:async s=>{const ok=await rpc('release_upload_verification',version(s));requireThat(ok===true,'r2_repository_conflict',409);return ok;},
  finalize:async s=>asset(await rpc('finalize_upload',{...version(s),p_object_key:s.key,p_verified_bytes:s.verifiedBytes,p_verified_sha256:s.verifiedSha256,p_verified_mime_type:s.verifiedMime,p_etag:s.etag})),
  getAsset:async s=>{
   const {p_session_id,...args}=identity(s);requireThat(p_session_id,'r2_repository_invalid_identity',400);
   return asset(await rpc('get_asset',{...args,p_asset_id:p_session_id}));
  },
  abort:async s=>{const ok=await rpc('abort_upload',version(s));requireThat(ok===true,'r2_repository_conflict',409);return ok;}
 };
}
