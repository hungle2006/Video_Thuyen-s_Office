import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createR2FirestoreRepository} from '../src/cloud/r2-repository.js';

// Explicitly isolated emulator only; no cloud credentials/config are accepted.
const emulatorUrl=process.env.THUYEN_FIRESTORE_EMULATOR_URL;
test('real local Firestore REST emulator: quota race, verification CAS, tenant access', {skip:!emulatorUrl,timeout:90000}, async()=>{
 const {createFirestoreRest}=await import('../src/cloud/firestore.js');
 const db=createFirestoreRest({projectId:'demo-thuyen-r2',emulatorUrl});
 const repo=createR2FirestoreRepository({db});
 const pid=randomUUID(),p='projects/'+pid,actorId='firebase-owner-'+randomUUID(),reader='firebase-reader-'+randomUUID(),stranger='firebase-stranger-'+randomUUID();
 const quota=8*1024*1024;
 await db.transaction(async tx=>{
  tx.create(p,{id:pid,ownerId:actorId,storageQuotaBytes:quota,storageReservedBytes:0,storageUsedBytes:0});
  tx.create(p+'/members/'+reader,{role:'reader'});
 });
 const s=()=>{const id=randomUUID();return {id,actorId,projectId:pid,key:p+'/uploads/'+id,bytes:5*1024*1024+64,sha256:'a'.repeat(64),mime:'video/mp4',mode:'multipart',partSize:5*1024*1024,expiresAt:new Date(Date.now()+180000).toISOString()};};
 const [a,b]=[s(),s()];
 const out=await Promise.allSettled([repo.reserve(a),repo.reserve(b)]);
 assert.equal(out.filter(o=>o.status==='fulfilled').length,1,JSON.stringify(out.map(o=>o.status==='fulfilled'?'ok':o.reason?.code)));
 assert.equal(out.find(o=>o.status==='rejected').reason.code,'r2_repository_quota_exceeded');
 const saved=out.find(o=>o.status==='fulfilled').value;
 assert.equal((await db.get(p)).storageReservedBytes,saved.bytes);
 const u=await repo.setUploadId({...saved,uploadId:'fixture-only-r2-upload'});
 const verify=await repo.claimVerification(u);
 await assert.rejects(repo.claimVerification(u),/conflict/);
 await assert.rejects(repo.finalize({...verify,verifiedBytes:verify.bytes,verifiedSha256:'b'.repeat(64),verifiedMime:verify.mime,etag:'"'+'c'.repeat(32)+'"',media:{valid:true}}),/integrity_mismatch/);
 const final=await repo.finalize({...verify,verifiedBytes:verify.bytes,verifiedSha256:verify.sha256,verifiedMime:verify.mime,etag:'"'+'c'.repeat(32)+'"',media:{valid:true}});
 assert.equal((await db.get(p)).storageReservedBytes,0);
 assert.equal((await db.get(p)).storageUsedBytes,verify.bytes);
 assert.deepEqual(await repo.getAsset({actorId:reader,projectId:pid,id:final.id}),final);
 await assert.rejects(repo.getAsset({actorId:stranger,projectId:pid,id:final.id}),/access_denied/);
 assert.equal((await db.get(p+'/uploads/'+final.id)).state,'verified');
});
