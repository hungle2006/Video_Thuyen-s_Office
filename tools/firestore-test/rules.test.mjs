import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, limit, serverTimestamp, Timestamp } from 'firebase/firestore';
const projectId = 'demo-thuyen-office';
const digest = 'a'.repeat(64);
let env;
const ref = (db, path) => doc(db, path);
const read = (db, path) => getDoc(ref(db,path));
const put = (db,path,value) => setDoc(ref(db,path),value);
const list = (db,path,n) => getDocs(n === undefined ? collection(db,path) : query(collection(db,path),limit(n)));
const account = (uid, provider='password',custom={}) => env.authenticatedContext(uid,{firebase:{sign_in_provider:provider},...custom}).firestore();
before(async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST?.startsWith('127.0.0.1:'),'Refuse any non-local Firestore test');
  env=await initializeTestEnvironment({ projectId, firestore:{rules:readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8')} });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context => {
    const db=context.firestore();
    for (const [id,ownerId] of [['alpha','alice'],['beta','bob'],['missingMember','alice']]) {
      await put(db,'projects/'+id,{ownerId,name:id,storageQuotaBytes:1000});
      await put(db,'projects/'+id+'/episodes/ep',{projectId:id,title:'episode'});
      await put(db,'projects/'+id+'/packages/pkg',{projectId:id,sha256:digest,snapshot:{v:1}});
      await put(db,'projects/'+id+'/assets/asset',{projectId:id,sha256:digest,byteCount:12});
      await put(db,'projects/'+id+'/uploads/upload',{projectId:id,state:'reserved'});
      await put(db,'projects/'+id+'/costLedger/cost',{projectId:id,micros:0});
      await put(db,'projects/'+id+'/auditEvents/event',{projectId:id});
      await put(db,'projects/'+id+'/episodes/ep/unexpected/private',{secret:'fixture'});
      await put(db,'projects/'+id+'/unclassified/data',{secret:'fixture'});
      await put(db,'projects/'+id+'/voiceProfiles/voice',{projectId:id,name:'consented'});
    }
    for(const [uid,role] of [['ed','editor'],['review','reviewer'],['reader','reader'],['bad','admin'],['anonMember','editor']]){
      await put(db,'projects/alpha/members/'+uid,{role});
      await put(db,'users/'+uid+'/projectMemberships/alpha',{projectId:'alpha',role});
    }
    await put(db,'projects/alpha/members/disabled',{role:'editor',active:false});
    await put(db,'projects/alpha/members/wrongType',{role:'editor',active:'false'});
    await put(db,'users/ed/projectMemberships/beta',{projectId:'beta', role:'owner'}); // stale index cannot grant access
    await put(db,'users/alice/projectMemberships/alpha',{projectId:'alpha',role:'owner'});
    await put(db,'projects/alpha/packages/cross',{projectId:'beta',sha256:digest});
    await put(db,'productionJobs/job',{projectId:'alpha',state:'queued'});
    await put(db,'jobOutbox/out',{jobId:'job'});
    await put(db,'jobIdempotency/key',{jobId:'job'});
    await put(db,'oauthIdentities/id',{uid:'alice'});
  });
});
after(async()=>{await env?.cleanup()});

test('owner/member scoped reads; unverified custom claim and stale index do not authorize', async()=>{
  for(const uid of ['alice','ed','review','reader']){
    const db=account(uid);
    assert.equal((await assertSucceeds(read(db,'projects/alpha'))).exists(),true);
    await assertSucceeds(read(db,'projects/alpha/episodes/ep'));
    await assertSucceeds(read(db,'projects/alpha/assets/asset'));
    await assertSucceeds(read(db,'projects/alpha/voiceProfiles/voice'));
    await assertFails(read(db,'projects/beta'));
    await assertFails(read(db,'projects/beta/episodes/ep'));
  }
  await assertSucceeds(read(account('bob'),'projects/beta'));
  await assertFails(read(account('stranger','password',{admin:true,role:'owner'}),'projects/alpha'));
  await assertFails(read(account('bad'),'projects/alpha'));
  await assertFails(read(account('disabled'),'projects/alpha'));
  await assertFails(read(account('wrongType'),'projects/alpha'));
  await assertFails(read(account('anonMember','anonymous'),'projects/alpha'));
  await assertFails(read(env.unauthenticatedContext().firestore(),'projects/alpha'));
  const ed=account('ed');
  await assertSucceeds(read(ed,'users/ed/projectMemberships/beta'));
  await assertFails(read(ed,'projects/beta'));
  await assertFails(read(ed,'users/alice/projectMemberships/alpha'));
  await assertSucceeds(read(ed,'projects/alpha/members/ed'));
  await assertFails(read(ed,'projects/alpha/members/reader'));
  await assertSucceeds(read(account('alice'),'projects/alpha/members/review'));
});

test('bounded list queries only and no recursive or unknown paths', async()=>{
  const ed=account('ed'), alice=account('alice');
  assert.equal((await assertSucceeds(list(ed,'projects/alpha/episodes',20))).size,1);
  await assertFails(list(ed,'projects/alpha/episodes'));
  await assertFails(list(ed,'projects/alpha/episodes',101));
  await assertFails(list(ed,'projects/beta/episodes',20));
  await assertFails(list(alice,'projects',20));
  await assertSucceeds(list(ed,'users/ed/projectMemberships',20));
  await assertFails(list(ed,'users/ed/projectMemberships'));
  await assertFails(list(ed,'users/alice/projectMemberships',20));
  await assertSucceeds(list(alice,'projects/alpha/members',20));
  await assertFails(list(ed,'projects/alpha/members',20));
  await assertFails(read(alice,'projects/alpha/unclassified/data'));
  await assertFails(read(alice,'projects/alpha/episodes/ep/unexpected/private'));
  await assertFails(getDocs(query(collectionGroup(alice,'episodes'),limit(20))));
});

test('direct client mutations and internal queue/upload/identity reads denied even to owner', async()=>{
  const alice=account('alice'), ed=account('ed');
  const internal=['projects/alpha/uploads/upload','projects/alpha/auditEvents/event','productionJobs/job','jobOutbox/out','jobIdempotency/key','oauthIdentities/id'];
  for(const path of internal){await assertFails(read(alice,path));await assertFails(put(alice,path,{projectId:'alpha'}));}
  const immutable=['projects/alpha','projects/alpha/packages/pkg','projects/alpha/assets/asset','projects/alpha/episodes/ep','projects/alpha/members/ed','users/alice/projectMemberships/alpha','projects/alpha/costLedger/cost'];
  for(const path of immutable){
    await assertFails(updateDoc(ref(alice,path),{attempt:'rewrite'}));
    await assertFails(deleteDoc(ref(alice,path)));
  }
  await assertFails(put(alice,'projects/new',{ownerId:'alice'}));
  await assertFails(put(ed,'projects/alpha/members/ed',{role:'owner'}));
  await assertFails(put(ed,'users/ed/projectMemberships/beta',{role:'owner'}));
  await assertSucceeds(read(alice,'projects/alpha/costLedger/cost'));
  await assertFails(read(ed,'projects/alpha/costLedger/cost'));
});

test('owner approval exact hash, path, uid and server timestamp, no replay or overwrite', async()=>{
  const alice=account('alice');
  const approval=(overrides={})=>({projectId:'alpha',packageId:'pkg',packageSha256:digest,approvedBy:'alice',approvedAt:serverTimestamp(),...overrides});
  const path='projects/alpha/approvals/pkg';
  for(const uid of ['ed','review','reader','bob','bad']){
    await assertFails(put(account(uid),path,approval({approvedBy:uid})));
  }
  await assertFails(put(account('alice','anonymous'),path,approval()));
  await assertFails(put(alice,path,approval({packageSha256:'b'.repeat(64)})));
  await assertFails(put(alice,path,approval({packageSha256:'A'.repeat(64)})));
  await assertFails(put(alice,path,approval({approvedBy:'ed'})));
  await assertFails(put(alice,path,approval({approvedAt:Timestamp.fromMillis(0)})));
  await assertFails(put(alice,path,approval({projectId:'beta'})));
  await assertFails(put(alice,path,approval({extra:'untrusted'})));
  await assertFails(put(alice,'projects/alpha/approvals/missing',approval({packageId:'missing'})));
  await assertFails(put(alice,'projects/alpha/approvals/cross',approval({packageId:'cross'})));
  await assertFails(put(alice,'projects/alpha/approvals/notPkg',approval()));
  await assertSucceeds(put(alice,path,approval()));
  assert.equal((await assertSucceeds(read(account('reader'),path))).data().packageSha256,digest);
  await assertFails(put(alice,path,approval()));
  await assertFails(updateDoc(ref(alice,path),{packageSha256:'b'.repeat(64)}));
  await assertFails(deleteDoc(ref(alice,path)));
  await assertFails(read(account('bob'),path));
});

test('revoked membership cannot use a stale index and orphaned tenant fails closed', async()=>{
  await env.withSecurityRulesDisabled(async context=>{
    await deleteDoc(ref(context.firestore(),'projects/alpha/members/ed'));
    await deleteDoc(ref(context.firestore(),'projects/missingMember'));
  });
  const ed=account('ed');
  await assertSucceeds(read(ed,'users/ed/projectMemberships/alpha'));
  await assertFails(read(ed,'projects/alpha'));
  await assertFails(read(ed,'projects/alpha/episodes/ep'));
  await assertFails(read(account('alice'),'projects/missingMember/episodes/ep'));
});
