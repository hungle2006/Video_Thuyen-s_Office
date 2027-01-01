import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createServer} from 'node:net';

const wait=ms=>new Promise(r=>setTimeout(r,ms));
const owner='local-owner-'+ 'a'.repeat(32);
async function freePort(){const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}

test('Owner-only REST: two scenes, actual PCM dialogue across cut, stale pin and final gates', {timeout:120000},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'thuyen-local-owner-'));let server;
 const ff=(args)=>execFileSync('ffmpeg',['-nostdin','-v','error','-y',...args]);
 try{
  const clip=join(dir,'clip.mp4'),refPath=join(dir,'ref.jpg'),voice=join(dir,'voice.wav'),tooLong=join(dir,'too-long.wav');
  ff(['-f','lavfi','-i','color=c=blue:s=360x640:r=24:d=1','-f','lavfi','-i','sine=frequency=170:sample_rate=48000:duration=1','-c:v','libx264','-threads','1','-pix_fmt','yuv420p','-c:a','aac',clip]);
  ff(['-i',clip,'-frames:v','1','-threads','1',refPath]);
  ff(['-f','lavfi','-i','sine=frequency=570:sample_rate=48000:duration=1.8','-c:a','pcm_s16le',voice]);
  ff(['-f','lavfi','-i','sine=frequency=570:sample_rate=48000:duration=2.4','-c:a','pcm_s16le',tooLong]);
  const port=await freePort(),env={...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,OWNER_TOKEN:owner,MCP_LOCAL_DISABLED:'1'};
  delete env.MCP_TOKEN;delete env.MCP_PROJECT_IDS;delete env.MCP_TOOL_SCOPES;
  server=spawn(process.execPath,['src/server.js'],{env,stdio:'ignore'});
  const base='http://127.0.0.1:'+port;
  let ready=false;for(let i=0;i<80;i++){try{ready=(await fetch(base+'/api/health')).ok;if(ready)break}catch{}await wait(100);}assert.ok(ready);
  const raw=(path,method='GET',data,token=owner,mime='application/json')=>fetch(base+path,{method,headers:{...(token?{authorization:'Bearer '+token}:{}),'content-type':mime},body:data===undefined?undefined:Buffer.isBuffer(data)?data:JSON.stringify(data)});
  const op=async(name,args)=>{const r=await raw('/api/v3/owner/'+name,'POST',args);assert.ok(r.ok,await r.clone().text());return r.json();};
  const status=async(id)=>{for(let i=0;i<150;i++){const s=await (await raw('/api/v3/state')).json(),j=s.jobs.find(x=>x.id===id);if(j.status==='succeeded')return j;if(j.status==='dead')assert.fail(j.error);await wait(200);}assert.fail('job timeout');};
  assert.equal((await raw('/mcp','POST',{})).status,404);
  assert.equal((await raw('/api/v3/owner/create_episode','POST',{},null)).status,401);
  assert.equal((await raw('/api/v3/owner/create_episode','POST',{},'mcp-wrong')).status,401);
  assert.equal((await raw('/studio-actions.js')).status,200);
  const shot={duration:1,prompt:'Synthetic frame',acceptance:'Visible frame'};
  const e=await op('create_episode',{title:'Owner UI test',series:'Local drama',script:'Synthetic test only',budgetCredits:0,shots:[shot,shot],pipelineId:'story-short'});
  assert.ok(await op('save_character_profile',{projectId:e.projectId,name:'Test',appearance:'Original test',voice:'Synthetic test',personality:'Test',expectedVersion:0}));
  assert.equal((await op('get_worker_health',{})).ready,true);
  const upload=async(path,file,mime)=>{const r=await raw(path,'PUT',await readFile(file),owner,mime);assert.equal(r.status,201,await r.clone().text());return r.json();};
  const ref=await upload('/api/v3/reference/'+e.id,refPath,'image/jpeg');
  const references=e.shots.map(s=>({shotId:s.id,assetIds:[ref.id]}));
  const preview=await op('preview_spec',{episodeId:e.id,references});
  await op('approve_spec',{episodeId:e.id,references,confirmed:true,expectedSha256:preview.sha256});
  assert.equal((await op('export_production_package',{episodeId:e.id})).packageSha256,preview.sha256);
  for(const s of e.shots){
   const v=await upload('/api/v3/upload/'+e.id+'/'+s.id,clip,'video/mp4');
   await op('record_source',{episodeId:e.id,shotId:s.id,versionId:v.id,kind:'generated_original',license:'Synthetic fixtures',confirmed:true});
   const j=await status((await op('inspect_video',{episodeId:e.id,shotId:s.id,versionId:v.id})).id);
   assert.equal(j.result.frames.length,3);
   assert.equal(j.result.qualityScan.fullDecode,true);
   await op('save_quality_review',{episodeId:e.id,shotId:s.id,versionId:v.id,jobId:j.id,score:95,issues:[],notes:'Synthetic frame checked'});
   await op('approve_shot',{episodeId:e.id,shotId:s.id,versionId:v.id,confirmed:true});
  }
  assert.equal((await raw('/api/v3/dialogue/'+e.id,'PUT',Buffer.from('not wav'),owner,'audio/wav')).status,400);
  const long=await upload('/api/v3/dialogue/'+e.id,tooLong,'audio/wav'),a=await upload('/api/v3/dialogue/'+e.id,voice,'audio/wav');
  const set={episodeId:e.id,assetId:a.id,mode:'replace',expectedRevision:0,rights:true,confirmed:true};
  assert.equal((await raw('/api/v3/owner/set_dialogue_track','POST',{...set,assetId:long.id})).status,400);
  assert.equal((await raw('/api/v3/owner/set_dialogue_track','POST',{...set,rights:false})).status,400);
  assert.equal((await op('set_dialogue_track',set)).revision,1);
  assert.equal((await raw('/api/v3/owner/set_dialogue_track','POST',set)).status,400);
  const j=await status((await op('assemble_video',{episodeId:e.id})).id);
  assert.equal(j.result.dialogueTrack.continuous,true);assert.equal(j.result.dialogueTrack.sha256,a.sha256);assert.ok(j.result.audio);assert.ok(Math.abs(j.result.duration-2)<.25);
  const audio=await raw('/api/v3/asset/'+a.id);assert.equal(audio.headers.get('content-type'),'audio/wav');assert.equal(audio.headers.get('x-content-sha256'),a.sha256);
  // Confirm sound actually exists on either side of the 1s scene cut.
  const master=join(dir,'media',j.result.assetId+'.mp4');
  for(const offset of ['0.9','1.1']){
    const {spawnSync}=await import('node:child_process');
    const probe=spawnSync('ffmpeg',['-nostdin','-hide_banner','-ss',offset,'-i',master,'-t','0.08','-vn','-af','volumedetect','-f','null','-'],{encoding:'utf8'});
    assert.equal(probe.status,0);const db=Number(probe.stderr.match(/mean_volume: (-?[\d.]+) dB/)[1]);assert.ok(db>-40);
  }
  const approve={episodeId:e.id,jobId:j.id,confirmed:true,rights:true,aiLabel:true};
  await op('set_dialogue_track',{...set,mode:'mix',expectedRevision:1});
  assert.equal((await raw('/api/v3/owner/approve_final','POST',approve)).status,400);
  const mixed=await status((await op('assemble_video',{episodeId:e.id})).id);assert.notEqual(mixed.id,j.id);assert.equal(mixed.result.dialogueTrack.mode,'mix');
  const audioPath=join(dir,'media',a.id+'.wav'),original=await readFile(audioPath);const tampered=Buffer.from(original);tampered[tampered.length-1]^=1;await writeFile(audioPath,tampered);
  assert.equal((await raw('/api/v3/owner/approve_final','POST',{...approve,jobId:mixed.id})).status,400);
  await writeFile(audioPath,original);
  assert.equal((await op('approve_final',{...approve,jobId:mixed.id})).phase,'final');
  const delivery=await (await raw('/api/v3/delivery/'+e.id)).json();assert.equal(delivery.dialogueTrack.sha256,a.sha256);assert.equal(delivery.publicationAuthorized,false);
  assert.equal((await raw('/api/v3/editorial/'+e.id,'GET',undefined,null)).status,401);
  const response=await raw('/api/v3/editorial/'+e.id);
  assert.equal(response.status,200,await response.clone().text());
  const editorial=await response.json();
  assert.equal(editorial.shots.length,2);assert.equal(editorial.durationFrames,60);
  assert.equal(editorial.dialogue.sha256,a.sha256);assert.equal(editorial.finalMixRecreated,false);
  assert.equal(editorial.publicationAuthorized,false);
  await writeFile(audioPath,tampered);
  assert.equal((await raw('/api/v3/editorial/'+e.id)).status,400);
  await writeFile(audioPath,original);
 }finally{if(server&&server.exitCode===null){const exited=once(server,'exit');server.kill();await exited;}await rm(dir,{recursive:true,force:true});}
});

test('Owner-only timed dialogue: actual WAV receipt, selected SRT, versioned assembly and measured-claim rejection', {timeout:120000},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'thuyen-timed-dialogue-'));let server;
 const ff=args=>execFileSync('ffmpeg',['-nostdin','-v','error','-y',...args]);
 try{
  const clip=join(dir,'clip.mp4'),picture=join(dir,'ref.jpg'),voice=join(dir,'voice.wav');
  ff(['-f','lavfi','-i','color=c=blue:s=360x640:r=24:d=2','-an','-c:v','libx264','-threads','1','-pix_fmt','yuv420p',clip]);
  ff(['-i',clip,'-frames:v','1','-threads','1',picture]);
  ff(['-f','lavfi','-i','sine=frequency=570:sample_rate=48000:duration=1.8','-c:a','pcm_s16le',voice]);
  const port=await freePort(),env={...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,OWNER_TOKEN:owner,MCP_LOCAL_DISABLED:'1'};
  delete env.MCP_TOKEN;delete env.MCP_PROJECT_IDS;delete env.MCP_TOOL_SCOPES;
  server=spawn(process.execPath,['src/server.js'],{env,stdio:'ignore'});
  const base='http://127.0.0.1:'+port;
  let ready=false;for(let i=0;i<80;i++){try{ready=(await fetch(base+'/api/health')).ok;if(ready)break}catch{}await wait(100);}assert.ok(ready);
  const raw=(path,method='GET',data,token=owner,mime='application/json')=>fetch(base+path,{method,headers:{...(token?{authorization:'Bearer '+token}:{}),'content-type':mime},body:data===undefined?undefined:Buffer.isBuffer(data)?data:JSON.stringify(data)});
  const request=(name,args,token=owner)=>raw('/api/v3/owner/'+name,'POST',args,token);
  const op=async(name,args)=>{const r=await request(name,args);assert.ok(r.ok,await r.clone().text());return r.json();};
  const upload=async(path,file,mime)=>{const r=await raw(path,'PUT',await readFile(file),owner,mime);assert.equal(r.status,201,await r.clone().text());return r.json();};
  const status=async(id)=>{for(let i=0;i<150;i++){const state=await (await raw('/api/v3/state')).json(),j=state.jobs.find(x=>x.id===id);if(j.status==='succeeded')return j;if(j.status==='dead')assert.fail(j.error);await wait(200);}assert.fail('job timeout');};
  const e=await op('create_episode',{title:'Timed dialogue test',series:'Synthetic test',script:'Synthetic only',budgetCredits:0,shots:[{duration:2,prompt:'Original test',acceptance:'Visible frame'}],pipelineId:'story-short'});
  const ref=await upload('/api/v3/reference/'+e.id,picture,'image/jpeg'),shot=e.shots[0];
  const references=[{shotId:shot.id,assetIds:[ref.id]}];
  const preview=await op('preview_spec',{episodeId:e.id,references});
  await op('approve_spec',{episodeId:e.id,references,confirmed:true,expectedSha256:preview.sha256});
  const v=await upload('/api/v3/upload/'+e.id+'/'+shot.id,clip,'video/mp4');
  await op('record_source',{episodeId:e.id,shotId:shot.id,versionId:v.id,kind:'generated_original',license:'Synthetic fixtures',confirmed:true});
  const inspection=await status((await op('inspect_video',{episodeId:e.id,shotId:shot.id,versionId:v.id})).id);
  await op('save_quality_review',{episodeId:e.id,shotId:shot.id,versionId:v.id,jobId:inspection.id,score:95,issues:[],notes:'Synthetic fixture checked'});
  await op('approve_shot',{episodeId:e.id,shotId:shot.id,versionId:v.id,confirmed:true});
  const a=await upload('/api/v3/dialogue/'+e.id,voice,'audio/wav');
  const timedManifest={schemaVersion:1,episodeId:e.id,wav:{assetId:a.id,sha256:a.sha256,bytes:a.bytes},speakers:[{id:'test',name:'Test',locale:'en'}],lines:[{id:'line-1',speakerId:'test',locale:'en',startMs:100,endMs:1400,utterance:'Synthetic test',emotion:'urgent',timing:{origin:'authored'},subtitles:[{locale:'vi',text:'Kiểm tra tổng hợp'}]}]};
  const set={episodeId:e.id,assetId:a.id,mode:'replace',expectedRevision:0,rights:true,confirmed:true,timedManifest};
  const forged=structuredClone(set);forged.timedManifest.lines[0].timing={origin:'measured',reportSha256:'a'.repeat(64)};
  assert.equal((await request('set_dialogue_track',forged)).status,400);
  const invalid=structuredClone(set);invalid.timedManifest.lines[0].endMs=1900;
  assert.equal((await request('set_dialogue_track',invalid)).status,400);
  assert.equal((await request('set_dialogue_track',set,null)).status,401);
  const approved=await op('set_dialogue_track',set);
  assert.equal(approved.track.timedManifest.payload.quality.lipSyncVerified,false);
  const exportArgs={episodeId:e.id,expectedRevision:1,locale:'vi'};
  assert.equal((await request('export_timed_dialogue_srt',exportArgs,null)).status,401);
  const first=await op('export_timed_dialogue_srt',exportArgs);
  assert.equal(first.subtitlesSrt,'1\n00:00:00,100 --> 00:00:01,400\nKiểm tra tổng hợp\n');
  assert.equal(first.manifestSha256,approved.track.timedManifest.sha256);
  assert.equal((await request('export_timed_dialogue_srt',{...exportArgs,locale:'de'})).status,400);
  const original=await status((await op('assemble_video',{episodeId:e.id})).id);
  assert.equal(original.dialogueTrack.timedManifest.sha256,first.manifestSha256);
  assert.equal(original.result.dialogueTrack.timedManifest.sha256,first.manifestSha256);
  const revised=structuredClone(set);revised.expectedRevision=1;revised.timedManifest.lines[0].subtitles[0].text='Bản sửa';
  const next=await op('set_dialogue_track',revised);assert.notEqual(next.track.timedManifest.sha256,first.manifestSha256);
  assert.equal((await request('export_timed_dialogue_srt',exportArgs)).status,400);
  const approve={episodeId:e.id,jobId:original.id,confirmed:true,rights:true,aiLabel:true};
  assert.equal((await request('approve_final',approve)).status,400);
  const rendered=await status((await op('assemble_video',{episodeId:e.id})).id);assert.notEqual(rendered.id,original.id);
  const voicePath=join(dir,'media',a.id+'.wav'),bytes=await readFile(voicePath),changed=Buffer.from(bytes);changed[changed.length-1]^=1;await writeFile(voicePath,changed);
  assert.equal((await request('export_timed_dialogue_srt',{...exportArgs,expectedRevision:2})).status,400);
  assert.equal((await request('approve_final',{...approve,jobId:rendered.id})).status,400);
  await writeFile(voicePath,bytes);
  assert.equal((await op('approve_final',{...approve,jobId:rendered.id})).phase,'final');
  const final=await op('export_timed_dialogue_srt',{...exportArgs,expectedRevision:2});assert.match(final.subtitlesSrt,/Bản sửa/);
  assert.equal(final.manifestSha256,next.track.timedManifest.sha256);
 }finally{if(server&&server.exitCode===null){const exited=once(server,'exit');server.kill();await exited;}await rm(dir,{recursive:true,force:true});}
});
