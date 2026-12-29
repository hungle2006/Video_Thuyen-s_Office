import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyAnimationPack,animationAction,animationProfile} from '../src/v3/animation/pack.js';
const source=fileURLToPath(new URL('../public/animation-assets/',import.meta.url));
test('original 180-frame animation has real pose transform receipts and decodable H264 preview',async()=>{
 const r=await verifyAnimationPack();assert.ok(r.fileIntegrityVerified);
 assert.equal(r.technical.frameCount,180);assert.equal(r.technical.duration,15);
 assert.equal(r.technical.audio,false);assert.equal(r.productionReady,false);
 assert.equal(r.profile.shots.length,4);assert.equal(r.profile.autonomousRender,false);
 assert.ok(r.receipt.motionSampleUniqueTransforms.MIKO_head>1);
 assert.ok(r.receipt.contactSamples.some(c=>c.reachWeight===1&&c.wristTargetError<.01));
 await assert.rejects(()=>animationAction({id:'example'},{action:'animation_plan',projectId:'example'}),/Approved V2/);
 await assert.rejects(()=>animationAction({id:'example'},{action:'animation_verify',projectId:'example',path:'/etc/passwd'}));
 assert.equal(animationProfile().previewOnly,true);
});
test('tampered video and motion receipts fail closed',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'office-animation-'));
 try{
  await cp(source,dir,{recursive:true});
  const p=join(dir,'energy-cell-preview.mp4'),b=await readFile(p);b[20]^=1;await writeFile(p,b);
  await assert.rejects(()=>verifyAnimationPack(dir),/hash mismatch/);
  await cp(source,dir,{recursive:true});
  const m=join(dir,'motion-receipt.json');await writeFile(m,'{}');
  await assert.rejects(()=>verifyAnimationPack(dir),/hash mismatch/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
