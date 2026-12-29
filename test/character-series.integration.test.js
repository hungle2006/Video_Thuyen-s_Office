import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
const owner='owner-'+'o'.repeat(32),ai='agent-'+'a'.repeat(32);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
test('real local MCP creates a six-shot drama only after exact family bible and series-plan owner approval',{timeout:90000},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'character-series-')),base='http://127.0.0.1:31451';let server;
 try{
  server=spawn(process.execPath,['src/server.js'],{env:{...process.env,PORT:'31451',DATA_DIR:dir,OWNER_TOKEN:owner,MCP_TOKEN:ai},stdio:['ignore','pipe','pipe']});
  let ready=false;for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok){ready=true;break;}}catch{}await sleep(100);}assert.ok(ready);
  const post=(path,data,token=owner)=>fetch(base+path,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(data)});
  async function tool(name,args,fail=false){const r=await post('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}},ai);const v=(await r.json()).result;assert.equal(!!v.isError,fail,JSON.stringify(v));return fail?v:JSON.parse(v.content[0].text);}
  async function op(name,args){const r=await post('/api/v3/owner/'+name,args);assert.ok(r.ok,await r.clone().text());return r.json();}
  const series='Chợ tí hon – synthetic test',library=await tool('create_episode',{title:'Reference library',series,script:'Original model',budgetCredits:0,shots:[{duration:1,prompt:'Character reference',acceptance:'Characters visible'}]});
  const projectId=library.projectId,cw=(action,extra={},fail=false)=>tool('factory_workspace',{projectId,action,...extra},fail);
  const pack=await cw('character_verify');assert.equal(pack.characters.length,3);
  const api=await fetch(base+'/api/v3/character-pack',{headers:{authorization:'Bearer '+owner}});assert.equal(api.status,200);
  assert.equal((await api.json()).manifestSha256,pack.manifestSha256);
  assert.equal((await fetch(base+'/api/v3/character-pack')).status,401);
  const glb=await fetch(base+'/character-assets/character-families.glb');assert.equal(Buffer.from(await glb.arrayBuffer()).subarray(0,4).toString(),'glTF');
  const ref=await fetch(base+'/api/v3/reference/'+library.id,{method:'PUT',headers:{authorization:'Bearer '+owner,'content-type':'image/jpeg'},body:await readFile('public/character-assets/character-families-hero.jpg')});
  assert.ok(ref.ok,await ref.clone().text());const asset=await ref.json(),profiles=[];
  for(const c of pack.characters)profiles.push(await tool('save_character_profile',{projectId,name:c.name,appearance:'Original '+c.family+' articulated model',voice:'Unassigned',personality:'Family friendly',expectedVersion:0,referenceAssetIds:[asset.id]}));
  const proposal=await cw('drama_plan',{dramaBrief:{templateId:'goose-misunderstood',durationSeconds:36,language:'vi',audience:'family'}});
  assert.equal(proposal.payload.characterPackSha256,pack.manifestSha256);assert.equal(proposal.approved,false);
  const bible=await cw('series_set_bible',{expectedRevision:0,bible:{title:series,premise:'Anthropomorphic market',visualStyle:'Original original 3D family kit',setting:'Market',audience:'Family',initialWorldState:'Fruit basket missing',artPackSha256:pack.manifestSha256,characters:profiles.map(x=>({characterId:x.characterId,versionId:x.id}))}});
  await cw('series_plan',{expectedRevision:0,episodePlan:proposal.payload.seriesPlan},true);
  await op('approve_series_bible',{projectId,expectedSha256:bible.sha256,confirmed:true});
  const plan=await cw('series_plan',{expectedRevision:0,episodePlan:proposal.payload.seriesPlan});
  const draft={projectId,series,title:plan.content.title,script:plan.content.script,budgetCredits:0,pipelineId:'character',seriesPlanId:plan.planId,shots:plan.content.shots};
  await tool('create_episode',draft,true);
  await op('approve_series_plan',{projectId,planId:plan.planId,expectedSha256:plan.sha256,confirmed:true});
  const episode=await tool('create_episode',draft);assert.equal(episode.shots.length,6);assert.equal(episode.seriesHandoff.artPackSha256,pack.manifestSha256);
 }finally{if(server){server.kill('SIGTERM');await Promise.race([once(server,'exit'),sleep(2000)]);}await rm(dir,{recursive:true,force:true});}
});
