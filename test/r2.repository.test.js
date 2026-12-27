import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createR2SupabaseRepository} from '../src/cloud/r2-repository.js';

const actorId=randomUUID(),projectId=randomUUID(),id=randomUUID(),key='projects/'+projectId+'/uploads/'+id,secretKey='sb_secret_fixture_abcdefghijklmnopqrstuv',supabaseUrl='https://abcdefghijklmnopqrst.supabase.co';
const etag='"'+'e'.repeat(32)+'"',sha256='a'.repeat(64),expiresAt=new Date(Date.now()+60_000).toISOString();
const session={id,actorId,projectId,key,bytes:123,sha256,mime:'image/jpeg',mode:'single',partSize:null,version:1,state:'reserved',expiresAt};
const row={id,actor_id:actorId,project_id:projectId,staging_key:key,byte_count:123,sha256,mime_type:session.mime,mode:'single',part_size:null,upload_id:null,state:'reserved',version:1,expires_at:expiresAt};
const asset={id,project_id:projectId,object_key:key,byte_count:123,sha256,mime_type:session.mime,etag,verified_at:new Date().toISOString()};
test('exact service-only Supabase storage RPC request contract and verified receipt',async()=>{
 const calls=[];
 const fetchImpl=async(url,opts)=>{
  assert.equal(opts.headers.apikey,secretKey);assert.equal(opts.headers.authorization,undefined);assert.equal(opts.headers['content-profile'],'thuyen');assert.equal(opts.headers['accept-profile'],'thuyen');assert.equal(opts.redirect,'error');assert.equal(opts.method,'POST');
  const method=url.split('/').at(-1),args=JSON.parse(opts.body);assert.equal(url,supabaseUrl+'/rest/v1/rpc/'+method);calls.push({method,args});
  assert.equal(args.p_actor_id,actorId);assert.equal(args.p_project_id,projectId);
  const results={get_actor_role:'owner',reserve_upload:row,get_upload:[row],claim_upload_verification:{...row,state:'verifying',version:2},release_upload_verification:true,finalize_upload:[asset],get_asset:asset,abort_upload:true,set_upload_id:{...row,state:'uploading',version:2,upload_id:'provider-upload'}};
  assert(method in results);
  return new Response(JSON.stringify(results[method]),{headers:{'content-type':'application/json'}});
 };
 const repo=createR2SupabaseRepository({supabaseUrl,secretKey,fetchImpl});
 assert.equal(await repo.authorize({actorId,projectId,permission:'write'}),true);
 const reserved=await repo.reserve(session);assert.equal(reserved.key,key);
 assert.deepEqual(calls[1].args,{p_actor_id:actorId,p_project_id:projectId,p_session_id:id,p_staging_key:key,p_byte_count:123,p_sha256:sha256,p_mime_type:session.mime,p_expires_at:expiresAt,p_mode:'single',p_part_size:null});
 assert.equal((await repo.get(session)).state,'reserved');
 const uploading=await repo.setUploadId({...session,uploadId:'provider-upload'});assert.equal(uploading.state,'uploading');
 const verifying=await repo.claimVerification(reserved);assert.equal(verifying.version,2);
 const result=await repo.finalize({...verifying,verifiedBytes:123,verifiedSha256:sha256,verifiedMime:session.mime,etag});assert.equal(result.state,'verified');
 assert.deepEqual(calls.at(-1).args,{p_actor_id:actorId,p_project_id:projectId,p_session_id:id,p_expected_version:2,p_object_key:key,p_verified_bytes:123,p_verified_sha256:sha256,p_verified_mime_type:session.mime,p_etag:etag});
 assert.deepEqual(await repo.getAsset(session),result);assert.equal(calls.at(-1).args.p_asset_id,id);assert.equal(calls.at(-1).args.p_session_id,undefined);
 assert.equal(await repo.releaseVerification(verifying),true);
 assert.equal(await repo.abort(reserved),true);
 assert.equal(repo.rpc,undefined);
});
test('repository rejects untrusted endpoints/key types and redacts service failures',async()=>{
 assert.throws(()=>createR2SupabaseRepository({supabaseUrl:'https://attacker.example',secretKey}),/configuration_invalid/);
 assert.throws(()=>createR2SupabaseRepository({supabaseUrl,secretKey:'eyJfake'}),/configuration_invalid/);
 const make=fetchImpl=>createR2SupabaseRepository({supabaseUrl,secretKey,fetchImpl});
 const denied=make(async()=>new Response(secretKey,{status:403}));await assert.rejects(denied.get(session),e=>e.message==='r2_repository_access_denied'&&!e.message.includes(secretKey));
 const bad=make(async()=>new Response(JSON.stringify({...row,staging_key:'malicious'})));await assert.rejects(bad.get(session),/bad_response/);
 const conflict=make(async()=>new Response('false'));await assert.rejects(conflict.abort(session),/conflict/);
 const failed=make(async()=>{throw new Error(secretKey);});await assert.rejects(failed.get(session),e=>e.message==='r2_repository_unavailable'&&!e.message.includes(secretKey));
 const huge=make(async()=>new Response('a'.repeat(600*1024)));await assert.rejects(huge.get(session),/response_too_large/);
 await assert.rejects(huge.get({...session,projectId:'../../rest'}),/invalid_identity/);
});
