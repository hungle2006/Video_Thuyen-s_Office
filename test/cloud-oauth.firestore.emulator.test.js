import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,generateKeyPairSync,sign} from 'node:crypto';
import {createFirestoreRest} from '../src/cloud/firestore.js';
import {createFirestoreReadBackend,oauthIdentityId} from '../src/cloud/firestore-read.js';
import {createRemoteMcp} from '../src/cloud/remote-mcp.js';
const emulatorUrl=process.env.THUYEN_FIRESTORE_EMULATOR_URL;
test('signed MCP OAuth requests through actual local Firestore REST emulator', {skip:!emulatorUrl,timeout:90000}, async()=>{
 const db=createFirestoreRest({projectId:'demo-thuyen-oauth',emulatorUrl});
 const issuer='https://fixture-issuer.test/',resource='https://fixture-mcp.test/mcp',jwksUrl=issuer+'jwks';
 const owner='owner-'+randomUUID(),uid='reader-'+randomUUID(),subject='subject-'+randomUUID(),unmapped='unmapped-'+randomUUID(),p=randomUUID(),other=randomUUID(),identity=await oauthIdentityId(issuer,subject);
 await db.transaction(async tx=>{
  tx.create(`oauthIdentities/${identity}`,{issuer,subject,uid});
  tx.create(`projects/${p}`,{ownerId:owner,name:'Allowed',private:'omit'});
  tx.create(`projects/${p}/members/${uid}`,{role:'reader'});
  tx.create(`projects/${other}`,{ownerId:owner,name:'Denied'});
  tx.create(`users/${uid}/projectMemberships/${p}`,{projectId:p,role:'reader'});
  tx.create(`users/${uid}/projectMemberships/${other}`,{projectId:other,role:'owner'});
  tx.create(`projects/${p}/episodes/ep`,{projectId:p,title:'Episode',revision:1,providerKey:'omit'});
  tx.create(`projects/${p}/characters/char`,{projectId:p,name:'Character',revision:1,profile:{opaque:true}});
  tx.create(`projects/${p}/worldEvents/event`,{projectId:p,event:'Fixture'});
 });
 const keys=generateKeyPairSync('rsa',{modulusLength:2048}),jwk={...keys.publicKey.export({format:'jwk'}),kid:'fixture',alg:'RS256',use:'sig'};
 const handler=createRemoteMcp({oauth:{resource,issuer,jwksUrl,allowedClientIds:['fixture-client'],fetcher:async url=>{assert.equal(url,jwksUrl);return Response.json({keys:[jwk]});}},data:createFirestoreReadBackend({issuer,db})});
 const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
 function token(sub=subject,changes={}){const now=Math.floor(Date.now()/1000),h=b64({typ:'at+jwt',alg:'RS256',kid:'fixture'}),pl=b64({iss:issuer,aud:resource,sub,client_id:'fixture-client',jti:randomUUID(),iat:now,exp:now+120,scope:'office.read',...changes});return `${h}.${pl}.${sign('sha256',Buffer.from(`${h}.${pl}`),keys.privateKey).toString('base64url')}`;}
 function req(name,args={},credential=token()){return handler(new Request(resource,{method:'POST',headers:{Authorization:`Bearer ${credential}`,'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}));}
 let result=await (await req('list_projects')).json();assert.deepEqual(result.result.structuredContent.projects,[{id:p,name:'Allowed'}]);
 result=await (await req('get_project_context',{projectId:p})).json();assert.deepEqual(result.result.structuredContent.episodes,[{id:'ep',title:'Episode',revision:1}]);assert.doesNotMatch(JSON.stringify(result),/providerKey|profile|private|omit/);
 assert.equal((await (await req('get_project_context',{projectId:other})).json()).result.isError,true);
 assert.deepEqual((await (await req('list_projects',{},token(unmapped))).json()).result.structuredContent.projects,[]);
 assert.equal((await req('list_projects',{},token(subject,{aud:'wrong'}))).status,401);
 await db.transaction(async tx=>{const m=await tx.get(`projects/${p}/members/${uid}`);tx.set(`projects/${p}/members/${uid}`,{...m,active:false});});
 assert.equal((await (await req('get_project_context',{projectId:p})).json()).result.isError,true);assert.deepEqual((await (await req('list_projects')).json()).result.structuredContent.projects,[]);
});
