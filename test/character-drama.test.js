import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyCharacterPack,inspectCharacterGlb} from '../src/v3/characters/pack.js';
import {dramaCatalog,dramaClarify,dramaPlan,characterAction} from '../src/v3/characters/drama.js';
import {verifyPinnedArtPack} from '../src/v3/art/pack.js';
import {defs,validate} from '../src/v3/tool-catalog.js';
const dir=fileURLToPath(new URL('../public/character-assets/',import.meta.url));
test('three original distinct archetypes have shared mouth, head and limb controls',async()=>{
 const r=await verifyCharacterPack();assert.equal(r.fileIntegrityVerified,true);
 assert.deepEqual(r.characters.map(x=>x.family),['animal','fruit','object']);
 assert.equal(r.geometry.actors.length,3);assert.ok(r.geometry.nodes>100);assert.ok(r.geometry.meshes>80);
 for(const c of r.characters){assert.equal(c.joints.length,19);assert.equal(c.speechReady,false);assert.ok(c.mouthControl.endsWith('_jaw'));}
 assert.equal((await verifyPinnedArtPack(r.manifestSha256)).pack.packId,'character-families-v1');
 assert.equal((await verifyPinnedArtPack('a0a90080b0e8c6fe520b1b7e8f4b367196685285a0a42415e8892b262848ef5c')).pack.packId,'miko-luna-3d-v2');
 assert.throws(()=>inspectCharacterGlb(Buffer.alloc(24),r.characters),/GLB/);
});
test('all original pilot genres clarify missing input and produce exact serial-plan draft',async()=>{
 assert.equal(dramaClarify({}).missing.length,4);
 assert.equal(dramaCatalog().length,3);
 for(const t of dramaCatalog())for(const durationSeconds of [30,36,45]){
  const dramaBrief={templateId:t.id,durationSeconds,language:'vi',audience:'family'};
  validate({projectId:'project',action:'drama_plan',dramaBrief},defs.factory_workspace[2]);
  const p=await characterAction({id:'project'},{projectId:'project',action:'drama_plan',dramaBrief});
  assert.equal(p.payload.beats.length,6);assert.equal(p.payload.beats[0].role,'hook');
  assert.equal(p.payload.beats.at(-1).role,'hook-next');
  assert.equal(p.payload.beats.reduce((n,b)=>n+b.durationSeconds,0),durationSeconds);
  assert.equal(p.payload.seriesPlan.shots.reduce((n,b)=>n+b.duration,0),durationSeconds);
  validate({projectId:'project',action:'series_plan',episodePlan:p.payload.seriesPlan,expectedRevision:0},defs.factory_workspace[2]);
  assert.equal(p.approved,false);assert.equal(p.executionAuthorized,false);assert.equal(p.payload.lipSyncEnabled,false);
  assert.equal((await dramaPlan({id:'project'},dramaBrief)).sha256,p.sha256);
 }
 assert.throws(()=>dramaClarify({templateId:'unknown'}));
 assert.throws(()=>dramaClarify({durationSeconds:60}));
 assert.throws(()=>dramaClarify({language:'en'}));
 await assert.rejects(()=>characterAction({id:'project'},{action:'character_verify',projectId:'project',path:'/etc/passwd'}));
});
test('tampered character model fails closed',async()=>{
 const tmp=await mkdtemp(join(tmpdir(),'family-pack-'));try{
  await cp(dir,tmp,{recursive:true});const p=join(tmp,'character-families.glb.gz'),b=await readFile(p);b[20]^=1;await writeFile(p,b);
  await assert.rejects(()=>verifyCharacterPack(tmp),/hash mismatch/);
 }finally{await rm(tmp,{recursive:true,force:true});}
});
