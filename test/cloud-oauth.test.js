import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createRemoteMcp} from '../src/cloud/remote-mcp.js';
import {createSupabaseReadBackend} from '../src/cloud/supabase-read.js';
import worker from '../src/cloud/worker.js';
const resource='https://office.test/mcp',issuer='https://issuer.test/',jwksUrl=issuer+'keys',now=Date.now();
const project='a0000000-0000-4000-8000-000000000001',other='a0000000-0000-4000-8000-000000000002';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const jwk={...publicKey.export({format:'jwk'}),kid:'key-1',alg:'RS256',use:'sig'};
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
function token(changes={},headerChanges={},corrupt=false){
 const h=b64({typ:'at+jwt',alg:'RS256',kid:jwk.kid,...headerChanges}), p=b64({iss:issuer,aud:resource,sub:'member-a',client_id:'chatgpt-approved',jti:'fixture-only',iat:Math.floor(now/1000)-10,exp:Math.floor(now/1000)+120,scope:'office.read',...changes});
 const sig=sign('sha256',Buffer.from(h+'.'+p),privateKey);if(corrupt)sig[0]^=1;return h+'.'+p+'.'+sig.toString('base64url');
}
function setup(){
 let calls=[];const fetcher=async(url,opts)=>{calls.push({url:String(url),options:opts});if(String(url)===jwksUrl)return Response.json({keys:[jwk]});
  const body=JSON.parse(opts.body),visible=body.p_subject==='member-a'&&body.p_issuer===issuer;
  if(String(url).endsWith('/get_actor_projects'))return Response.json(visible?[{id:project,name:'Fixture A'}]:[]);
  if(String(url).endsWith('/get_actor_project_context'))return Response.json(visible&&body.p_project_id===project?{project:{id:project,name:'Fixture A'},episodes:[]}:null);
  throw Error('Unexpected outbound URL');
 };
 const handler=createRemoteMcp({oauth:{resource,issuer,jwksUrl,allowedClientIds:['chatgpt-approved'],now:()=>now,fetcher},data:createSupabaseReadBackend({url:'https://sample.supabase.co',key:'sb_secret_fixture_only',fetcher}),allowedOrigins:['https://chatgpt.com']});return {handler,calls};
}
function call(handler,method,params={},t=token(),headers={},url=resource){return handler(new Request(url,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',...(t?{Authorization:'Bearer '+t}:{}),...headers},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}));}
test('OAuth challenge and RFC 9728 metadata; other resources and origins denied',async()=>{
 const {handler,calls}=setup();const unauth=await call(handler,'initialize',{protocolVersion:'2025-11-25'},null);assert.equal(unauth.status,401);assert.match(unauth.headers.get('www-authenticate'),/https:\/\/office.test\/\.well-known\/oauth-protected-resource\/mcp/);
 const metadata=await handler(new Request(resource.replace('/mcp','/.well-known/oauth-protected-resource/mcp')));assert.deepEqual(await metadata.json(),{resource,authorization_servers:[issuer],scopes_supported:['office.read'],bearer_methods_supported:['header'],resource_name:"THUYEN'S OFFICE"});
 assert.equal((await call(handler,'ping',{},token(),{},'http://office.test/mcp')).status,421);assert.equal((await call(handler,'ping',{},token(),{Origin:'https://evil.test'})).status,403);assert.equal(calls.length,0);
});
test('JWT signed token, strict issuer/audience/expiry/scope/client/type/signature and no downstream calls on rejection',async()=>{
 const {handler,calls}=setup();const cases=[['wrong audience',token({aud:'authenticated'}),401],['multiple audiences',token({aud:[resource,'https://other.test']}),401],['wrong issuer',token({iss:'https://evil.test/'}),401],['expired',token({exp:Math.floor(now/1000)}),401],['future nbf',token({nbf:Math.floor(now/1000)+90}),401],['unapproved client',token({client_id:'unknown'}),401],['ID token',token({}, {typ:'JWT'}),401],['untrusted JKU',token({}, {jku:'https://evil.test/keys'}),401],['invalid signature',token({}, {}, true),401],['missing scope',token({scope:'office.write'}),403],['missing token',null,401]];
 for(const [label,t,status] of cases){const res=await call(handler,'tools/call',{name:'list_projects'},t);assert.equal(res.status,status,label);assert.doesNotMatch(await res.text(),/sb_secret|fixture-only|member-a/);}
 assert.ok(calls.every(x=>x.url===jwksUrl));
 const res=await call(handler,'initialize',{protocolVersion:'2025-11-25'});assert.equal((await res.json()).result.protocolVersion,'2025-11-25');
});
test('read-only MCP tools use verified subject, no client-supplied identity/token forwarding; cross-project denied',async()=>{
 const {handler,calls}=setup();const list=await (await call(handler,'tools/list')).json();assert.deepEqual(list.result.tools.map(t=>t.name),['list_projects','get_project_context']);assert.ok(list.result.tools.every(t=>t.annotations.readOnlyHint));
 const read=await (await call(handler,'tools/call',{name:'list_projects'})).json();assert.equal(read.result.structuredContent.projects[0].id,project);
 const context=await (await call(handler,'tools/call',{name:'get_project_context',arguments:{projectId:project}})).json();assert.equal(context.result.structuredContent.project.id,project);
 const denied=await (await call(handler,'tools/call',{name:'get_project_context',arguments:{projectId:other}})).json();assert.equal(denied.result.isError,true);assert.equal(denied.result.structuredContent,undefined);
 const unknown=await (await call(handler,'tools/call',{name:'list_projects'},token({sub:'member-b'}))).json();assert.deepEqual(unknown.result.structuredContent.projects,[]);
 const forged=await (await call(handler,'tools/call',{name:'get_project_context',arguments:{projectId:other,subject:'member-a'}})).json();assert.equal(forged.error.code,-32602);
 const dbCalls=calls.filter(c=>c.url.includes('supabase.co'));assert.equal(dbCalls.length,4);for(const c of dbCalls){assert.equal(c.options.headers.Authorization,undefined);assert.equal(c.options.headers.apikey,'sb_secret_fixture_only');assert.equal(c.options.redirect,'error');assert.equal(c.options.headers['Content-Profile'],'thuyen');}
});
test('protocol, malformed requests, notifications, missing backend config and backend errors fail closed',async()=>{
 const {handler,calls}=setup();assert.equal((await call(handler,'ping',{},token(),{'MCP-Protocol-Version':'bad'})).status,400);assert.equal((await call(handler,'ping',{},token(),{'Content-Type':'text/plain'})).status,415);
 const note=await handler(new Request(resource,{method:'POST',headers:{Authorization:'Bearer '+token(),'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',method:'tools/call',params:{name:'list_projects'}})}));assert.equal(note.status,202);assert.ok(calls.every(x=>x.url===jwksUrl));
 assert.equal((await handler(new Request(resource,{headers:{Authorization:'Bearer '+token()}}))).status,405);
 assert.equal((await worker.fetch(new Request(resource),{})).status,503);
 assert.throws(()=>createSupabaseReadBackend({url:'https://evil.test',key:'sb_secret_fixture_only'}));
 assert.throws(()=>createRemoteMcp({oauth:{resource,issuer,jwksUrl,allowedClientIds:['approved']}}));
});
test('ES256 verification and JWKS rotation use only issuer-pinned HTTPS key source',async()=>{
 const primary=generateKeyPairSync('ec',{namedCurve:'prime256v1'}),replacement=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 let clock=now, current={...primary.publicKey.export({format:'jwk'}),kid:'ec-1',alg:'ES256'},fetchCount=0;
 const handler=createRemoteMcp({oauth:{resource,issuer,jwksUrl,allowedClientIds:['chatgpt-approved'],now:()=>clock,fetcher:async(url,opts)=>{assert.equal(url,jwksUrl);assert.equal(opts.redirect,'error');fetchCount++;return Response.json({keys:[current]});}},data:{listProjects:async()=>[],getProjectContext:async()=>null}});
 function ecToken(keys,kid){const ts=Math.floor(clock/1000),h=b64({typ:'at+jwt',alg:'ES256',kid}),p=b64({iss:issuer,aud:resource,sub:'member-a',client_id:'chatgpt-approved',jti:'ec-fixture',iat:ts-10,exp:ts+120,scope:'office.read'});return h+'.'+p+'.'+sign('sha256',Buffer.from(h+'.'+p),{key:keys.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');}
 assert.equal((await call(handler,'ping',{},ecToken(primary,'ec-1'))).status,200);assert.equal(fetchCount,1);
 current={...replacement.publicKey.export({format:'jwk'}),kid:'ec-2',alg:'ES256'};
 assert.equal((await call(handler,'ping',{},ecToken(replacement,'ec-2'))).status,401);assert.equal(fetchCount,1);
 clock+=31000;assert.equal((await call(handler,'ping',{},ecToken(replacement,'ec-2'))).status,200);assert.equal(fetchCount,2);
 assert.throws(()=>createRemoteMcp({oauth:{resource,issuer,jwksUrl:'https://evil.test/keys',allowedClientIds:['approved']},data:{listProjects(){},getProjectContext(){}}}));
});
