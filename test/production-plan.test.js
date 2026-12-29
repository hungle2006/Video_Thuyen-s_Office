import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../src/v3/planning/catalog.js';
import {buildPlan,setPlan,recordSource,requireSources,srt} from '../src/v3/planning/plan.js';
import {init,episode} from '../src/v3/core.js';
const setup=()=>{const s=init(),e=episode(s,{title:'Synthetic',series:'Test',script:'Test',budgetCredits:0,shots:[{duration:3,prompt:'A',acceptance:'A'},{duration:2,prompt:'B',acceptance:'B'}]});return {s,e};};
test('all 12 distinct profiles produce bounded 9:16 plans without paid or publish permissions',()=>{
 const {e}=setup();assert.equal(new Set(catalog.map(x=>x.id)).size,12);
 for(const p of catalog){const b=buildPlan(e,{pipelineId:p.id});assert.equal(b.durationMs,5000);assert.equal(b.timeline[1].startMs,3000);assert.equal(b.timeline[1].endMs,5000);assert.deepEqual(b.execution,{mode:'local_reviewed_media',automaticGeneration:false,externalSpendingAuthorized:false,automaticPublication:false});}
 assert.throws(()=>buildPlan(e,{pipelineId:'unknown'}));assert.throws(()=>buildPlan(e,{pipelineId:'story-short',externalSpendingAuthorized:true}));
});
test('subtitle cues bounded, ordered, nonoverlapping and safe as plain SRT',()=>{
 const {e}=setup(),a={pipelineId:'localize',captions:[{startMs:0,endMs:900,text:'Xin chào'},{startMs:900,endMs:5000,text:'Tập thử'}]};
 assert.match(srt(buildPlan(e,a).captions),/00:00:00,900 --> 00:00:05,000/);
 for(const captions of [[{startMs:0,endMs:5001,text:'too long'}],[{startMs:4,endMs:2,text:'reversed'}],[{startMs:0,endMs:2,text:'<i>unsafe</i>'}],[{startMs:0,endMs:100,text:'x'},{startMs:50,endMs:100,text:'overlap'}]])assert.throws(()=>buildPlan(e,{...a,captions}));
});
test('plan optimistic revision, draft only and source receipt exact ownership',()=>{
 const {s,e}=setup(),a={episodeId:e.id,expectedRevision:0,pipelineId:'documentary'};assert.equal(setPlan(s,a).revision,1);assert.throws(()=>setPlan(s,a));e.phase='production';assert.throws(()=>setPlan(s,{...a,expectedRevision:1}));
 const shot=e.shots[0],v={id:'version',assetId:'asset'};shot.versions.push(v);s.assets.push({id:'asset',kind:'video',episodeId:e.id,sha256:'a'.repeat(64)});
 const source={episodeId:e.id,shotId:shot.id,versionId:v.id,kind:'licensed_stock',license:'CC-BY',confirmed:true};assert.throws(()=>recordSource(s,source));assert.throws(()=>recordSource(s,{...source,sourceUrl:'file:///secret'}));assert.throws(()=>recordSource(s,{...source,sourceUrl:'https://example.com/clip',confirmed:false}));
 const ok=recordSource(s,{...source,sourceUrl:'https://example.com/clip'});assert.equal(ok.sha256,'a'.repeat(64));assert.throws(()=>requireSources(s,e));
});

test('still-render worker accepts static and motion JPEGs, refuses changed reference',async()=>{
 const {mkdtemp,rm,readFile}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {execFileSync}=await import('node:child_process');
 const {integrity,execute,mediaPath}=await import('../src/v3/media.js');
 const {uid,gate}=await import('../src/v3/core.js');const {ensureProject,sealPackage}=await import('../src/v3/production.js');
 const {queueStill}=await import('../src/v3/planning/still-job.js');
 const dir=await mkdtemp(join(tmpdir(),'office-still-'));
 try{
  for(const motion of ['static','gentle_zoom']){
   const {s,e}=setup();s.projects=[];e.projectId=ensureProject(s,e.series).id;const id=uid(),file=mediaPath(dir,id,'jpg');
   execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','color=c=blue:s=360x640','-frames:v','1','-threads','1',file]);s.assets.push({id,kind:'reference',episodeId:e.id,...await integrity(file)});
   gate(s,{episodeId:e.id,confirmed:true,references:e.shots.map(x=>({shotId:x.id,assetIds:[id]}))});sealPackage(s,e);
   const job=queueStill(s,{episodeId:e.id,shotId:e.shots[0].id,assetId:id,motion,confirmed:true});
   const result=await execute(dir,s,job);assert.equal(result.result.width,720);assert.equal(result.result.height,1280);assert.ok(Math.abs(result.result.duration-3)<=.25);assert.ok((await readFile(mediaPath(dir,result.result.assetId))).length>0);
   s.assets[0].sha256='b'.repeat(64);await assert.rejects(()=>execute(dir,s,job));
  }
 }finally{await rm(dir,{recursive:true,force:true});}
});
