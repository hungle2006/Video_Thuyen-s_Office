import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {randomUUID,createHash} from 'node:crypto';
import {join} from 'node:path';
import {hybridCatalog,hybridClarify,hybridPlan,hybridAction} from '../src/v3/hybrid/plan.js';
import {defs,validate} from '../src/v3/tool-catalog.js';
test('hybrid pilot is timed, model-neutral, and requires real imported refs',()=>{
 const c=hybridCatalog();assert.equal(c.automaticGeneration,false);assert.equal(c.budgetUsdMicros,0);
 assert.equal(c.pilot.shots.length,6);assert.equal(c.pilot.shots.reduce((n,s)=>n+s.durationSeconds,0),33);
 assert.equal(hybridClarify({}).missing.length,2);
 const x=structuredClone(c.pilot);x.shots[0].speaker='Absent';assert.throws(()=>hybridClarify({story:x}),/Speaker/);
 assert.throws(()=>hybridClarify({story:{...c.pilot,shots:[]}}),/3–8/);
 assert.throws(()=>hybridClarify({provider:'paid'}),/Invalid hybrid/);
});
test('exact private reference bytes and tenancy are checked before planning',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'hybrid-'));
 try{
  const project={id:'p1'},state={episodes:[{id:'e1',projectId:'p1'},{id:'e2',projectId:'p2'}],assets:[]};
  const jpg=await readFile(new URL('../public/character-assets/character-families-hero.jpg',import.meta.url));
  const ref=async(episodeId='e1')=>{const id=randomUUID(),sha256=createHash('sha256').update(jpg).digest('hex');await writeFile(join(dir,id+'.jpg'),jpg);state.assets.push({id,episodeId,kind:'reference',bytes:jpg.length,sha256});return {assetId:id,sha256};};
  const identity=await ref(),shotReferences=[];for(let i=1;i<=6;i++)shotReferences.push({shot:i,start:await ref()});
  const brief={identityReferences:[identity],shotReferences};
  const args={projectId:'p1',action:'hybrid_plan',hybridBrief:brief};
  validate(args,defs.factory_workspace[2]);
  const plan=()=>hybridAction({dir,state,project,scope:new Set(['p1']),args});
  const p=await plan();assert.equal(p.sha256,(await plan()).sha256);assert.equal(p.approved,false);assert.equal(p.videoGenerated,false);assert.equal(p.executionAuthorized,false);
  assert.equal(p.payload.durationSeconds,33);assert.equal(p.payload.shots.at(-1).endMs,33000);
  assert.equal(p.payload.shots[0].start.sha256,shotReferences[0].start.sha256);
  validate({projectId:'p1',action:'series_plan',episodePlan:p.seriesPlan},defs.factory_workspace[2]);
  const cross=await ref('e2');args.hybridBrief.identityReferences=[cross];await assert.rejects(plan,/Not found/);
  await assert.rejects(()=>hybridPlan({dir,state,project,scope:null,brief:args.hybridBrief}),/match exact project/);
  args.hybridBrief.identityReferences=[identity];
  await writeFile(join(dir,identity.assetId+'.jpg'),Buffer.from('tampered'));
  await assert.rejects(plan,/integrity mismatch/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
