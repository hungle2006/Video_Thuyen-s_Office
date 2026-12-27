import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createR2FirestoreRepository} from '../src/cloud/r2-repository.js';

/** Serializable transaction fixture; not a live Firebase or emulator test.
 * Stages writes and commits only after successful callback; enforces reads
 * before writes like Firestore. The same scenarios can exercise the real adapter.
 */
function memory(){
 const docs=new Map;let tail=Promise.resolve();
 const clone=x=>x===undefined?null:structuredClone(x);
 return {
  seed:(p,d)=>docs.set(p,clone(d)),
  get:async p=>clone(docs.get(p)),
  transaction(fn){
   const run=tail.then(async()=>{
    const view=new Map(docs),reads=new Set;let writes=false;
    const tx={
     async get(p){assert(!writes,'read after write');reads.add(p);return clone(view.get(p));},
     async create(p,d){writes=true;assert(!view.has(p),'create conflict');view.set(p,clone(d));},
     async set(p,d){writes=true;assert(reads.has(p),'replace without read');assert(view.has(p));view.set(p,clone(d));}
    };
    const result=await fn(tx);docs.clear();for(const [p,d] of view)docs.set(p,d);return result;
   });tail=run.catch(()=>{});return run;
  }
 };
}
const MiB=1024*1024;
const actorId='firebase_UID_owner01',editor='editor-UID',reader='reader_UID',other='other_UID';
const pid=randomUUID(),pid2=randomUUID(),etag='"'+'e'.repeat(32)+'"',sha256='a'.repeat(64);
const path='projects/'+pid,up=s=>path+'/uploads/'+s.id,asset=s=>path+'/assets/'+s.id;
function fixture(quota=20*MiB){
 const db=memory();let time=Date.now();
 db.seed(path,{id:pid,ownerId:actorId,storageQuotaBytes:quota,storageReservedBytes:0,storageUsedBytes:0,otherField:'preserved'});
 db.seed(path+'/members/'+editor,{role:'editor'});db.seed(path+'/members/'+reader,{role:'reader'});db.seed(path+'/members/'+other,{role:'owner'});db.seed('projects/'+pid2,{id:pid2,ownerId:other,storageQuotaBytes:20*MiB,storageReservedBytes:0,storageUsedBytes:0});
 const repo=createR2FirestoreRepository({db,now:()=>time});
 const session=(bytes=123,mode='single',id=randomUUID(),actor=actorId,project=pid)=>({id,actorId:actor,projectId:project,key:'projects/'+project+'/uploads/'+id,bytes,sha256,mime:'image/jpeg',mode,partSize:mode==='multipart'?5*MiB:null,expiresAt:new Date(time+60000).toISOString()});
 const verify=s=>({...s,verifiedBytes:s.bytes,verifiedSha256:s.sha256,verifiedMime:s.mime,etag,media:{valid:true}});
 return {db,repo,session,verify,advance:n=>time+=n};
}
test('Firestore upload CAS, quota reservation and durable immutable receipt',async()=>{
 const {db,repo,session,verify}=fixture(),s=session();
 assert.equal(await repo.authorize({actorId,projectId:pid,permission:'write'}),true);
 const saved=await repo.reserve(s);assert.equal(saved.state,'reserved');assert.equal((await db.get(path)).storageReservedBytes,123);assert.equal((await db.get(up(s))).expiresAtMs,Date.parse(s.expiresAt));
 assert.deepEqual(await repo.reserve(s),saved);assert.equal((await db.get(path)).storageReservedBytes,123);
 await assert.rejects(repo.reserve({...s,bytes:124}),/conflict/);
 const v=await repo.claimVerification(saved);assert.equal(v.version,2);
 await assert.rejects(repo.claimVerification(saved),/conflict/);
 await assert.rejects(repo.finalize({...verify(v),verifiedBytes:124}),/integrity_mismatch/);assert.equal(await db.get(asset(s)),null);
 await assert.rejects(repo.finalize({...verify(v),media:{valid:false}}),/integrity_mismatch/);
 const a=await repo.finalize(verify(v));assert.equal(a.id,s.id);assert.equal(a.key,s.key);assert.equal(a.sha256,sha256);assert.equal(a.state,'verified');
 assert.equal((await db.get(path)).storageUsedBytes,123);assert.equal((await db.get(path)).storageReservedBytes,0);assert.equal((await db.get(path)).otherField,'preserved');assert.equal((await db.get(up(s))).state,'verified');
 await assert.rejects(repo.finalize(verify(v)),/conflict/);assert.deepEqual(await repo.getAsset({actorId:reader,projectId:pid,id:s.id}),a);
 await assert.rejects(repo.abort(v),/conflict/);assert.equal((await db.get(path)).storageUsedBytes,123);
});
test('Firestore concurrent quota reservations, multipart persistence and abort preserve quota',async()=>{
 const {db,repo,session}=fixture(12*MiB);
 const results=await Promise.allSettled([repo.reserve(session(7*MiB,'multipart')),repo.reserve(session(7*MiB,'multipart'))]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.code,'r2_repository_quota_exceeded');
 const reserved=results.find(r=>r.status==='fulfilled').value;
 assert.equal((await db.get(path)).storageReservedBytes,7*MiB);
 await assert.rejects(repo.claimVerification(reserved),/conflict/);
 const uploading=await repo.setUploadId({...reserved,uploadId:'R2-multipart-provider-ID'});
 assert.equal(uploading.state,'uploading');assert.equal(await repo.setUploadId({...reserved,uploadId:'replay'}),null);
 const v=await repo.claimVerification(uploading);assert.equal(v.state,'verifying');
 assert.equal(await repo.releaseVerification(v),true);
 const ready=await repo.get(uploading);assert.equal(ready.state,'uploading');
 await assert.rejects(repo.abort(uploading),/conflict/);
 assert.equal(await repo.abort(ready),true);
 assert.equal((await db.get(path)).storageReservedBytes,7*MiB);assert.equal((await db.get(path)).storageUsedBytes,0);
 await assert.rejects(repo.reserve(session(6*MiB,'multipart')),/quota_exceeded/);
});
test('Firestore membership, expiry, wrong owner, path and corrupt project fail closed',async()=>{
 const {db,repo,session,verify,advance}=fixture(),s=session();
 await assert.rejects(repo.reserve({...s,actorId:reader}),/access_denied/);
 assert.equal(await repo.authorize({actorId:other,projectId:pid,permission:'write'}),false);
 const saved=await repo.reserve(s);
 assert.equal(await repo.get({...s,actorId:editor}),null);
 await assert.rejects(repo.get({...saved,actorId:other}),/access_denied/);
 await assert.rejects(repo.get({...saved,actorId:'../x'}),/invalid_identity/);
 assert.equal(await repo.get({...saved,projectId:pid2,actorId:other}),null);
 const v=await repo.claimVerification(saved);
 advance(61000);await assert.rejects(repo.finalize(verify(v)),/conflict/);
 assert.equal(await repo.releaseVerification(v),true);
 await assert.rejects(repo.claimVerification(await repo.get(saved)),/conflict/);
 assert.equal((await db.get(path)).storageReservedBytes,123);
 db.seed(path,{...(await db.get(path)),storageReservedBytes:-1});await assert.rejects(repo.reserve(session()),/quota_invalid/);
 const good=fixture(),e=good.session(123,'single',randomUUID(),editor);const er=await good.repo.reserve(e);
 good.db.seed(path+'/members/'+editor,{role:'reader'});await assert.rejects(good.repo.claimVerification(er),/access_denied/);
});
