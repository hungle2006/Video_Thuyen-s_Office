import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {createQueueStore,dispatchTick,consumeTick} from '../../src/cloud/queue.js';
import {createAssetVerifier} from '../../src/cloud/verify-asset.js';
import {createR2SupabaseRepository} from '../../src/cloud/r2-repository.js';
import {createSupabaseReadBackend} from '../../src/cloud/supabase-read.js';
const A='00000000-0000-4000-8000-000000000001', B='00000000-0000-4000-8000-000000000002', C='00000000-0000-4000-8000-000000000003';
const P='10000000-0000-4000-8000-000000000001', Q='10000000-0000-4000-8000-000000000002';
const S='20000000-0000-4000-8000-000000000001', T='20000000-0000-4000-8000-000000000002';
const E='30000000-0000-4000-8000-000000000001', F='30000000-0000-4000-8000-000000000002';
const U='40000000-0000-4000-8000-000000000001', V='40000000-0000-4000-8000-000000000002';
const H='a'.repeat(64), K='b'.repeat(64);
let db;
const query=(q,args=[])=>db.query(q,args);
const rows=async(q,args=[]) =>(await query(q,args)).rows;
const scalar=async(q,args=[])=>Object.values((await rows(q,args))[0]??{})[0];
async function role(r,id='',anonymous=false) {
 await db.exec('reset role');
 await query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[id,JSON.stringify({is_anonymous:anonymous,user_metadata:{role:'owner'}})]);
 await db.exec('set role '+r);
}
test('actual PostgreSQL schema, grants and tenant RLS, immutable owner package approval',async()=>{
 db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}')$$;
 grant usage on schema auth to authenticated, service_role;
 grant execute on function auth.uid(),auth.jwt() to authenticated,service_role;`);
 const migration=await readFile(new URL('../../supabase/migrations/20261227045354_thuyen_v3_cloud_core.sql',import.meta.url),'utf8');
 await db.exec(migration);
 await query('insert into auth.users values($1),($2),($3)',[A,B,C]);
 await query("insert into thuyen.projects(id,owner_id,name,storage_quota_bytes) values($1,$2,'Alpha',100),($3,$4,'Beta',100)",[P,A,Q,B]);
 await query("insert into thuyen.project_members values($1,$2,'editor')",[P,C]);
 await query("insert into thuyen.series(id,project_id,title) values($1,$2,'Series A'),($3,$4,'Series B')",[S,P,T,Q]);
 await query("insert into thuyen.episodes(id,project_id,series_id,title,episode_number) values($1,$2,$3,'Ep1',1),($4,$5,$6,'Ep2',1)",[E,P,S,F,Q,T]);
 await assert.rejects(query("insert into thuyen.episodes(project_id,series_id,title,episode_number) values($1,$2,'cross tenant',2)",[P,T]),/foreign key/);
 await query("insert into thuyen.production_packages(id,project_id,episode_id,snapshot,sha256) values($1,$2,$3,'{}',$4)",[U,P,E,H]);
 const tables=await rows("select relname,relrowsecurity from pg_class join pg_namespace n on n.oid=relnamespace where n.nspname='thuyen' and relkind='r'");
 assert.ok(tables.length>=24); assert.ok(tables.every(t=>t.relrowsecurity));
 await role('anon'); await assert.rejects(query('select * from thuyen.projects'),/permission denied/);
 await role('authenticated',A); assert.deepEqual((await rows('select id from thuyen.projects')).map(x=>x.id),[P]);
 assert.equal(await scalar('select count(*)::int from thuyen.episodes where project_id=$1',[Q]),0);
 await assert.rejects(query("insert into thuyen.approvals(project_id,package_id,package_sha256,approved_by) values($1,$2,$3,$4)",[P,U,K,A]),/foreign key/);
 await query("insert into thuyen.approvals(project_id,package_id,package_sha256,approved_by) values($1,$2,$3,$4)",[P,U,H,A]);
 await assert.rejects(query('update thuyen.approvals set approved_by=$1',[B]),/permission denied/);
 await assert.rejects(query('delete from thuyen.approvals'),/permission denied/);
 await assert.rejects(query('select thuyen.get_actor_projects($1)',[B]),/permission denied/);
 await role('authenticated',C);assert.deepEqual((await rows('select id from thuyen.projects')).map(x=>x.id),[P]);
 await assert.rejects(query("insert into thuyen.approvals(project_id,package_id,package_sha256,approved_by) values($1,$2,$3,$4)",[P,U,H,C]),/row-level security/);
 await assert.rejects(query("update thuyen.projects set owner_id=$1",[C]),/permission denied/);
 await role('authenticated',A,true);assert.equal(await scalar('select count(*)::int from thuyen.projects'),0);
 await role('authenticated',B);assert.deepEqual((await rows('select id from thuyen.projects')).map(x=>x.id),[Q]);
 assert.equal(await scalar('select count(*)::int from thuyen.approvals'),0);
 await role('service_role'); await assert.rejects(query("update thuyen.production_packages set snapshot='{\"bad\":true}'"),/immutable_record/);
 await assert.rejects(query("delete from thuyen.approvals"),/immutable_record/);
 await query("insert into thuyen.oauth_identities values('https://issuer.example','subject-a',$1)",[A]);
 assert.equal((await scalar("select thuyen.get_actor_projects('https://issuer.example','subject-a')")).length,1);
 assert.equal(await scalar("select thuyen.get_actor_project_context('https://issuer.example','subject-a',$1)",[Q]),null);
 assert.equal((await scalar("select thuyen.get_actor_project_context('https://issuer.example','subject-a',$1)",[P])).project.id,P);
 assert.deepEqual(await scalar("select thuyen.get_actor_projects('https://other.example','subject-a')"),[]);
});
test('transactional outbox idempotency and lease fencing on PostgreSQL',async()=>{
 await role('service_role');
 const enqueue=async(key='idem',hash=H)=>scalar("select to_jsonb(thuyen.enqueue_job($1,$2,$3,'extract_keyframes',$4,'{}'))",[P,E,key,hash]);
 const j=await enqueue(); assert.equal(j.id,(await enqueue()).id);
 await assert.rejects(enqueue('idem',K),/idempotency_conflict/);
 assert.equal(await scalar('select count(*)::int from thuyen.job_outbox'),1);
 let [o]=await rows("select * from thuyen.claim_outbox('dispatcher',10,15)");
 assert.equal(o.job_id,j.id);
 assert.equal((await rows("select * from thuyen.claim_outbox('other',10,15)")).length,0);
 assert.equal(await scalar("select thuyen.ack_outbox($1,'other',$2)",[o.id,o.fence]),false);
 assert.equal(await scalar("select thuyen.ack_outbox($1,'dispatcher',$2)",[o.id,o.fence]),true);
 assert.equal(await scalar("select thuyen.get_job_dispatch_state($1,$2,$3)",[j.id,Q,H]),null);
 const claim=async(project=P,hash=H,worker='worker')=>scalar("select to_jsonb(thuyen.claim_job($1,$2,$3,$4,15))",[j.id,project,hash,worker]);
 assert.equal((await claim(Q))?.id??null,null);
 assert.equal((await claim(P,K))?.id??null,null);
 let c=await claim();assert.equal(c.attempts,1);assert.equal(c.fence,1);
 assert.equal((await claim(P,H,'other'))?.id??null,null);
 assert.equal(await scalar("select thuyen.heartbeat_job($1,'other',1,15)",[j.id]),false);
 assert.equal(await scalar("select thuyen.heartbeat_job($1,'worker',1,15)",[j.id]),true);
 await query("update thuyen.production_jobs set lease_until=clock_timestamp()-interval '1 second' where id=$1",[j.id]);
 c=await claim(P,H,'other'); assert.equal(c.fence,2);
 assert.equal(await scalar("select thuyen.complete_job($1,'worker',1,$2,'{}')",[j.id,H]),false);
 assert.equal(await scalar("select thuyen.fail_job($1,'other',2,true,'transient')",[j.id]),true);
 assert.equal(await scalar("select count(*)::int from thuyen.job_outbox where job_id=$1",[j.id]),2);
 await query("update thuyen.production_jobs set available_at=clock_timestamp()-interval '1 second' where id=$1",[j.id]);
 c=await claim(P,H,'third');assert.equal(c.fence,3);
 assert.equal(await scalar("select thuyen.complete_job($1,'third',3,$2,'{\"ok\":true}')",[j.id,K]),true);
 assert.equal(await scalar("select thuyen.complete_job($1,'third',3,$2,'{}')",[j.id,K]),false);
 assert.equal(await scalar("select thuyen.get_job_dispatch_state($1,$2,$3)",[j.id,P,H]),'succeeded');
});
test('storage quota, session CAS, exact R2 integrity and project isolation',async()=>{
 await role('service_role');
 const reserve=(id=V,actor=A,project=P,bytes=60)=>scalar("select to_jsonb(thuyen.reserve_upload($1,$2,$3,$4,$5,$6,'video/mp4',now()+interval '1 hour','single',null))",[actor,project,id,'projects/'+project+'/uploads/'+id,bytes,H]);
 let u=await reserve();assert.equal(u.state,'reserved');
 await assert.rejects(reserve(U,B,P),/not_authorized/);
 await assert.rejects(reserve(U,A,P,50),/quota_exceeded/);
 assert.equal((await scalar("select to_jsonb(thuyen.get_upload($1,$2,$3))",[B,P,V]))?.id??null,null);
 u=await scalar("select to_jsonb(thuyen.claim_upload_verification($1,$2,$3,1))",[A,P,V]);assert.equal(u.state,'verifying');assert.equal(u.version,2);
 assert.equal((await scalar("select to_jsonb(thuyen.claim_upload_verification($1,$2,$3,1))",[A,P,V]))?.id??null,null);
 const finish=(hash=H)=>scalar("select to_jsonb(thuyen.finalize_upload($1,$2,$3,2,$4,60,$5,'video/mp4',$6))",[A,P,V,u.staging_key,hash,JSON.stringify("0123456789abcdef0123456789abcdef")]);
 await assert.rejects(finish(K),/integrity_mismatch/);
 const asset=await finish();assert.equal(asset.id,V);assert.equal(asset.sha256,H);assert.equal(asset.project_id,P);
 assert.equal(await scalar("select count(*)::int from thuyen.assets"),1);
 assert.equal((await finish())?.id??null,null);
 assert.equal((await scalar("select to_jsonb(thuyen.get_asset($1,$2,$3))",[B,P,asset.id]))?.id??null,null);
 await assert.rejects(reserve(U,A,P,50),/quota_exceeded/);
 const j=await scalar("select to_jsonb(thuyen.enqueue_job($1,$2,'verify','verify_asset',$3,jsonb_build_object('asset_id',$4::text)))",[P,E,H,V]);
 const claim=await scalar("select to_jsonb(thuyen.claim_job($1,$2,$3,'verifier',15))",[j.id,P,H]);
 assert.equal((await scalar("select thuyen.get_job_asset($1,'verifier',$2,$3)",[j.id,claim.fence,V])).id,V);
 assert.equal(await scalar("select thuyen.get_job_asset($1,'other',$2,$3)",[j.id,claim.fence,V]),null);
 assert.equal(await scalar("select thuyen.get_job_asset($1,'verifier',$2,$3)",[j.id,claim.fence,U]),null);
 await role('authenticated',B);assert.equal(await scalar('select count(*)::int from thuyen.assets'),0);
 await role('authenticated',A);assert.equal(await scalar('select count(*)::int from thuyen.assets'),1);
 await assert.rejects(query('select * from thuyen.upload_sessions'),/permission denied/);
});
test('real SQL RPC integration across OAuth, upload repository, outbox and asset worker', async()=>{
 await role('service_role');
 // Synthetic PostgREST boundary; all procedures run against PGlite PostgreSQL
 // with the exact named arguments from the production adapters.
 const rpc = {
  get_actor_projects: 'select thuyen.get_actor_projects($1::text,$2::text)',
  get_actor_project_context: 'select thuyen.get_actor_project_context($1::text,$2::text,$3::uuid)',
  get_actor_role: 'select thuyen.get_actor_role($1,$2)',
  reserve_upload: 'select to_jsonb(thuyen.reserve_upload($1,$2,$3,$4,$5,$6,$7,$8,$9,$10))',
  claim_upload_verification: 'select to_jsonb(thuyen.claim_upload_verification($1,$2,$3,$4))',
  finalize_upload: 'select to_jsonb(thuyen.finalize_upload($1,$2,$3,$4,$5,$6,$7,$8,$9))',
  get_asset: 'select to_jsonb(thuyen.get_asset($1,$2,$3))',
  claim_outbox: "select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from thuyen.claim_outbox($1,$2,$3) t",
  ack_outbox: 'select thuyen.ack_outbox($1,$2,$3)',
  claim_job: 'select to_jsonb(thuyen.claim_job($1,$2,$3,$4,$5))',
  get_job_dispatch_state: 'select thuyen.get_job_dispatch_state($1,$2,$3)',
  get_job_asset: 'select thuyen.get_job_asset($1,$2,$3,$4)',
  complete_job: 'select thuyen.complete_job($1,$2,$3,$4,$5)'
 };
 const fetchImpl=async(url,opts)=>{
  assert.equal(new Headers(opts.headers).get('apikey'),'sb_secret_local_fixture_only_1234');
  assert.equal(new Headers(opts.headers).get('content-profile'),'thuyen');
  assert.equal(new Headers(opts.headers).get('authorization'),null);
  const op=new URL(url).pathname.split('/').at(-1);
  assert.ok(Object.hasOwn(rpc,op),op);
  try { const args=Object.values(JSON.parse(opts.body)); return Response.json(await scalar(rpc[op],args)); }
  catch { return Response.json({error:'test_rpc_refused'},{status:400}); }
 };
 const common={supabaseUrl:'https://abcdefghijklmnopqrst.supabase.co',secretKey:'sb_secret_local_fixture_only_1234',fetchImpl};
 const backend=createSupabaseReadBackend({url:common.supabaseUrl,key:common.secretKey,fetcher:fetchImpl});
 const actor={issuer:'https://issuer.example',subject:'subject-a',scopes:['office.read']};
 assert.equal((await backend.listProjects(actor))[0].id,P);
 assert.equal(await backend.getProjectContext(actor,Q),null);
 const repo=createR2SupabaseRepository(common), id='50000000-0000-4000-8000-000000000001';
 const data=Buffer.from('hash fixture'), hash=createHash('sha256').update(data).digest('hex');
 const etag='"'+ 'c'.repeat(32)+'"';
 const input={actorId:A,projectId:P,id,key:'projects/'+P+'/uploads/'+id,bytes:data.length,sha256:hash,mime:'video/mp4',mode:'single',partSize:null,expiresAt:new Date(Date.now()+600000).toISOString()};
 await assert.rejects(repo.reserve({...input,actorId:B}),/r2_repository_rejected/);
 let session=await repo.reserve(input);
 assert.equal(session.state,'reserved');
 session=await repo.claimVerification(session);assert.equal(session.state,'verifying');
 const asset=await repo.finalize({...session,verifiedBytes:data.length,verifiedSha256:hash,verifiedMime:input.mime,etag});
 assert.equal(asset.id,id);
 assert.equal(await repo.getAsset({actorId:B,projectId:P,id}),null);
 assert.equal((await repo.getAsset({actorId:A,projectId:P,id})).sha256,hash);
 const j=await scalar("select to_jsonb(thuyen.enqueue_job($1,$2,'integrated-verify','verify_asset',$3,jsonb_build_object('asset_id',$4::text)))",[P,E,hash,id]);
 const queueStore=createQueueStore({supabaseUrl:common.supabaseUrl,serviceKey:common.secretKey,fetchImpl});
 const published=[],acks=[];
 const queue={publish:async m=>published.push(m),pull:async()=>({lease:'synthetic-lease',body:published.find(m=>m.job_id===j.id)}),settle:async(_,ack)=>acks.push(ack)};
 await dispatchTick({store:queueStore,queue,dispatcher:'integration',limit:10});
 assert.ok(published.some(m=>m.job_id===j.id));
 const transport={read:async(key,tag)=>{assert.equal(key,input.key);assert.equal(tag,etag);return new Response(data,{headers:{etag,'content-type':input.mime,'content-length':String(data.length)}});}};
 const verify=createAssetVerifier({store:queueStore,transport,worker:'integration'});
 const params={store:queueStore,queue,worker:'integration',handlers:{verify_asset:verify}};
 assert.equal((await consumeTick(params)).status,'completed');
 assert.equal((await consumeTick(params)).status,'duplicate_terminal');
 assert.deepEqual(acks,[true,true]);
 assert.equal(await scalar("select status from thuyen.production_jobs where id=$1",[j.id]),'succeeded');
 assert.equal(await scalar("select output_sha256 from thuyen.production_jobs where id=$1",[j.id]),hash);
});
test.after(async()=>{await db?.close()});
