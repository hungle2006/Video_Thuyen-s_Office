import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {config,validateOrigin,rateLimiter} from '../src/v3/security.js';
import {init,episode,uid} from '../src/v3/core.js';
import {upgrade,ensureProject} from '../src/v3/production.js';
const owner='owner-'+ 'o'.repeat(32),ai='agent-'+ 's'.repeat(32);
const pause=ms=>new Promise(r=>setTimeout(r,ms));
test('security config denies incomplete, equal, malformed and ambiguous identities',()=>{
 assert.throws(()=>config({MCP_TOKEN:ai}));
 assert.throws(()=>config({OWNER_TOKEN:owner,MCP_TOKEN:owner}));
 assert.throws(()=>config({OWNER_TOKEN:owner,MCP_TOKEN:ai,MCP_PROJECT_IDS:'not-a-uuid'}));
 assert.throws(()=>config({OWNER_TOKEN:owner,MCP_TOKEN:ai,MCP_TOOL_SCOPES:'all'}));
 assert.equal(validateOrigin({headers:{host:'localhost:3000',origin:'http://localhost:3000'}}),true);
 assert.equal(validateOrigin({headers:{host:'localhost:3000',origin:'https://localhost:3000'}}),false);
 assert.equal(validateOrigin({headers:{host:'attacker@localhost:3000'}}),false);
 assert.equal(validateOrigin({headers:{host:'localhost:3000',origin:'null'}}),false);
 const rate=rateLimiter();for(let i=0;i<80;i++)assert.ok(rate('anonymous',0));assert.equal(rate('anonymous',0),false);
});
test('scope bound token cannot read or mutate another project, asset or job; legacy state protected', {timeout:30000},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'two-scope-'));let server;
 try{
  const v3=upgrade(init()),a=ensureProject(v3,'Project A'),b=ensureProject(v3,'Project B');
  const args={title:'Fixture',script:'Synthetic data only',budgetCredits:0,shots:[{duration:1,prompt:'Fixture',acceptance:'Fixture'}]};
  const ea=episode(v3,{...args,series:a.title}),eb=episode(v3,{...args,series:b.title});ea.projectId=a.id;eb.projectId=b.id;
  const assetId=uid(),jobId=uid();
  v3.assets.push({id:assetId,episodeId:eb.id,kind:'reference',sha256:'a'.repeat(64),bytes:10});
  v3.jobs.push({id:jobId,episodeId:eb.id,type:'inspect',status:'succeeded'});
  await writeFile(join(dir,'state.json'),JSON.stringify({trends:[],projects:[],v3}));
  const port=31418;
  server=spawn(process.execPath,['src/server.js'],{env:{...process.env,PORT:String(port),DATA_DIR:dir,OWNER_TOKEN:owner,MCP_TOKEN:ai,MCP_PROJECT_IDS:a.id,MCP_TOOL_SCOPES:'read,memory',MAX_STORAGE_BYTES:'1024'},stdio:['ignore','pipe','pipe']});
  const base='http://127.0.0.1:'+port;
  let ready=false;for(let i=0;i<50;i++){try{ready=(await fetch(base+'/api/health')).ok;if(ready)break;}catch{}await pause(100);}assert.ok(ready);
  const rpc=async(name,arguments_={},token=ai)=>{const r=await fetch(base+'/mcp',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json',accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:arguments_}})});assert.ok(r.ok);return (await r.json()).result;};
  assert.deepEqual(JSON.parse((await rpc('list_projects')).content[0].text).map(x=>x.id),[a.id]);
  assert.deepEqual(JSON.parse((await rpc('list_episodes')).content[0].text).map(x=>x.id),[ea.id]);
  for(const [name,toolArgs] of [['get_episode',{episodeId:eb.id}],['get_project_context',{projectId:b.id}],['get_asset',{assetId}],['get_keyframe',{assetId}],['get_job_status',{jobId}],['list_assets',{episodeId:eb.id}],['save_memory',{episodeId:eb.id,kind:'test',note:'no access'}],['create_episode',{...args,series:b.title}],['create_episode',{...args,series:'New Unauthorized Project'}],['assemble_video',{episodeId:ea.id}]]){
   const r=await rpc(name,toolArgs);assert.equal(r.isError,true,name);
  }
  assert.equal(JSON.parse((await rpc('get_episode',{episodeId:eb.id},owner)).content[0].text).projectId,b.id);
  const resp=await fetch(base+'/mcp',{method:'POST',headers:{authorization:'Bearer '+ai,'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})});
  assert.ok((await resp.json()).result.tools.every(x=>!['assemble_video','inspect_video','export_production_package','save_quality_review'].includes(x.name)));
  assert.ok((await fetch(base+'/factory')).ok);assert.ok((await fetch(base+'/factory.js')).ok);
  const parse=r=>{assert.equal(r.isError,undefined,JSON.stringify(r));return JSON.parse(r.content[0].text);};
  const call=async(action,extra={},projectId=a.id,token=ai)=>rpc('factory_workspace',{action,projectId,...extra},token);
  const brief={topic:'Synthetic test',goal:'education',audience:'VN viewers',tone:'clear',channel:'tiktok',deliverables:['short_video'],sourcePolicy:'fiction',durationSeconds:5};
  const campaign=parse(await call('create',{brief,requestId:'factory-test'}));assert.equal(campaign.status,'ready_for_owner_review');assert.equal(campaign.constraints.budgetUsdMicros,0);
  assert.equal(parse(await call('create',{brief,requestId:'factory-test'})).campaignId,campaign.campaignId);
  assert.equal((await call('get',{campaignId:campaign.campaignId},b.id)).isError,true);assert.equal((await call('series_get',{},b.id)).isError,true);
  const other=parse(await call('create',{brief},b.id,owner));assert.equal((await call('get',{campaignId:other.campaignId})).isError,true);
  const createLinked={...args,series:a.title,projectId:a.id,factoryCampaignId:campaign.campaignId,shots:[{duration:5,prompt:'Test',acceptance:'Test'}]};
  assert.equal((await rpc('create_episode',createLinked)).isError,true);
  const approvalArgs={projectId:a.id,campaignId:campaign.campaignId,expectedSha256:campaign.sha256,confirmed:true};
  const approve=token=>fetch(base+'/api/v3/owner/approve_factory_plan',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(approvalArgs)});
  assert.equal((await approve(ai)).status,403);const accepted=await approve(owner);assert.ok(accepted.ok);assert.equal((await accepted.json()).status,'approved');
  assert.equal((await rpc('create_episode',{...createLinked,budgetUsdMicros:1})).isError,true);
  assert.equal((await rpc('create_episode',{...createLinked,shots:args.shots})).isError,true);
  const linked=parse(await rpc('create_episode',createLinked));assert.equal(linked.factoryHandoff.sha256,campaign.sha256);
  assert.ok(JSON.parse((await rpc('save_memory',{episodeId:ea.id,kind:'test',note:'Granted A only'})).content[0].text).id);
  assert.equal((await fetch(base+'/api/state')).status,401);
  const quota=await fetch(base+'/api/v3/reference/'+ea.id,{method:'PUT',headers:{authorization:'Bearer '+owner,'content-type':'image/jpeg'},body:Buffer.alloc(2048)});assert.equal(quota.status,400);
  assert.match((await quota.json()).error,/quota/);
  assert.equal((await fetch(base+'/api/v3/state',{headers:{authorization:'Bearer '+ai}})).status,403);
  const persisted=JSON.parse(await readFile(join(dir,'state.json'),'utf8')).v3;assert.equal(persisted.episodes.length,3);assert.equal(persisted.assets.length,1);assert.equal(persisted.episodes.find(e=>e.id===eb.id).memory.length,0);assert.equal(persisted.episodes.find(e=>e.id===ea.id).memory.length,1);
 }finally{if(server&&server.exitCode===null){server.kill();await once(server,'exit');}await rm(dir,{recursive:true,force:true});}
});
test('migration preserves old episode IDs, requires owner reseal and persists after restart',{timeout:30000},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'two-migrate-'));let server;
 try{
  const {execFileSync}=await import('node:child_process'),{mkdir}=await import('node:fs/promises'),{createHash}=await import('node:crypto');
  const v3=init(),e=episode(v3,{title:'Legacy episode',series:'Existing Series',script:'Synthetic legacy fixture',budgetCredits:0,shots:[{duration:1,prompt:'Fixture',acceptance:'Synthetic'}]});
  const id=e.id,ref=uid();e.phase='production';e.shots[0].references=[ref];
  await mkdir(join(dir,'media'));
  const path=join(dir,'media',ref+'.jpg');
  execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i','color=c=blue:s=360x640:d=0.2','-frames:v','1','-threads','1',path]);
  v3.assets.push({id:ref,episodeId:id,kind:'reference'});
  await writeFile(join(dir,'state.json'),JSON.stringify({trends:[{id:'legacy-manual'}],projects:[],v3}));
  const base='http://127.0.0.1:31419';
  async function start(){
   server=spawn(process.execPath,['src/server.js'],{env:{...process.env,PORT:'31419',DATA_DIR:dir,OWNER_TOKEN:owner,MCP_TOKEN:ai},stdio:['ignore','pipe','pipe']});
   for(let i=0;i<50;i++){try{if((await fetch(base+'/api/health')).ok)return;}catch{}await pause(100);}assert.fail('Startup failed');
  }
  async function stop(){server.kill();await once(server,'exit');}
  const rpc=async(name,args={})=>(await (await fetch(base+'/mcp',{method:'POST',headers:{authorization:'Bearer '+ai,'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})})).json()).result;
  const op=async(name,args)=>{const r=await fetch(base+'/api/v3/owner/'+name,{method:'POST',headers:{authorization:'Bearer '+owner,'content-type':'application/json'},body:JSON.stringify(args)});assert.ok(r.ok,await r.clone().text());return r.json();};
  await start();
  const migrated=JSON.parse((await rpc('get_episode',{episodeId:id})).content[0].text);
  assert.equal(migrated.id,id);assert.ok(migrated.projectId);assert.equal(migrated.approvedPackage,undefined);
  const observed=JSON.parse((await rpc('get_asset',{assetId:ref})).content[0].text);
  assert.equal(observed.integritySource,'migration_observed_bytes');assert.equal(observed.sha256,createHash('sha256').update(await readFile(path)).digest('hex'));
  assert.equal((await rpc('export_production_package',{episodeId:id})).isError,true);
  const preview=await op('preview_spec',{episodeId:id});assert.equal(preview.mode,'reseal_spec');
  await op('reseal_spec',{episodeId:id,confirmed:true,expectedSha256:preview.sha256});
  const packageBefore=JSON.parse((await rpc('export_production_package',{episodeId:id})).content[0].text);
  await stop();await start();
  assert.deepEqual(JSON.parse((await rpc('export_production_package',{episodeId:id})).content[0].text),packageBefore);
  assert.equal(JSON.parse((await rpc('get_episode',{episodeId:id})).content[0].text).projectId,migrated.projectId);
  assert.equal(JSON.parse(await readFile(join(dir,'state.json'),'utf8')).trends[0].id,'legacy-manual');
 }finally{if(server&&server.exitCode===null){server.kill();await once(server,'exit');}await rm(dir,{recursive:true,force:true});}
});
