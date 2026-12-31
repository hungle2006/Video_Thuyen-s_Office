import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {once} from 'node:events';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function port(){const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
test('archive owner-only REST auth, persistence and immutable import', {timeout:30000},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'office-archive-'));let server;
 const p=await port(),owner='owner-'+ 'a'.repeat(32),mcp='mcp-'+ 'b'.repeat(32),base='http://127.0.0.1:'+p;
 const env={...process.env,HOST:'127.0.0.1',PORT:String(p),DATA_DIR:dir,OWNER_TOKEN:owner,MCP_TOKEN:mcp};
 delete env.MCP_LOCAL_DISABLED;delete env.MCP_PROJECT_IDS;delete env.MCP_TOOL_SCOPES;
 const start=async()=>{server=spawn(process.execPath,['src/server.js'],{env,stdio:'ignore'});for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)return;}catch{}await wait(100);}assert.fail('server not ready');};
 const stop=async()=>{if(server&&server.exitCode===null){const done=once(server,'exit');server.kill();await done;}};
 const call=(name,{body,token=owner,origin}={})=>fetch(base+'/api/v3/owner/'+name,{method:body===undefined?'GET':'POST',headers:{...(token?{authorization:'Bearer '+token}:{}),'content-type':'application/json',...(origin?{origin}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 try{
  await start();
  assert.equal((await fetch(base+'/archive')).status,200);assert.equal((await fetch(base+'/archive.js')).status,200);
  assert.equal((await call('archive',{token:null})).status,401);
  assert.equal((await call('archive',{token:mcp})).status,403);
  assert.equal((await call('archive',{origin:'https://example.test'})).status,403);
  const manifest={schemaVersion:1,productions:[{id:'synthetic',title:'Synthetic',kind:'animation',status:'complete',episodeCount:1,language:'en',subtitles:'vi',artifacts:[{name:'demo',kind:'other'}]}]};
  assert.equal((await call('archive_preview',{body:{manifest},token:mcp})).status,403);
  const preview=await (await call('archive_preview',{body:{manifest}})).json();
  assert.equal((await call('archive_import',{body:{manifest,expectedSha256:'wrong',confirmed:true}})).status,400);
  assert.equal((await call('archive_import',{body:{manifest,expectedSha256:preview.sha256,confirmed:false}})).status,400);
  assert.equal((await (await call('archive')).json()).productionCount,0);
  const accepted=await call('archive_import',{body:{manifest,expectedSha256:preview.sha256,confirmed:true}});assert.equal(accepted.status,200,await accepted.clone().text());
  assert.equal((await accepted.json()).inserted,1);
  const repeat=await call('archive_import',{body:{manifest,expectedSha256:preview.sha256,confirmed:true}});assert.equal(repeat.status,200);assert.equal((await repeat.json()).unchanged,1);
  const leaked={schemaVersion:1,productions:[{...manifest.productions[0],id:'bad',note:'Authorization: Bearer synthetic_example_secret'}]};
  assert.equal((await call('archive_preview',{body:{manifest:leaked}})).status,400);
  assert.equal((await call('archive_import',{body:{manifest,expectedSha256:preview.sha256,confirmed:true},token:mcp})).status,403);
  const wrongMime=await fetch(base+'/api/v3/owner/archive_preview',{method:'POST',headers:{authorization:'Bearer '+owner,'content-type':'text/plain'},body:JSON.stringify({manifest})});assert.equal(wrongMime.status,415);
  const state=await (await fetch(base+'/api/v3/state',{headers:{authorization:'Bearer '+owner}})).json();
  assert.equal(state.archivedProductions.length,1); assert.equal(state.episodes.length,0); assert.equal(state.jobs.length,0);
  assert.equal(state.events.filter(x=>x.kind==='archive_import').length,1);
  await stop();await start();
  const out=await (await call('archive')).json();assert.equal(out.sha256,preview.sha256);assert.deepEqual(out.manifest,manifest);
 }finally{await stop();await rm(dir,{recursive:true,force:true});}
});
