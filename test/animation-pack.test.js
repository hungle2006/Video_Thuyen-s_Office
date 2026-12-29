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

test('cinematic revision preserves immutable V3.9 and measures 24 fps contact and foot plants',async()=>{
 const {verifyAnimationVersion,cinematicId,animationProfile}=await import('../src/v3/animation/pack.js');
 const old=await verifyAnimationVersion(),high=await verifyAnimationVersion(cinematicId);
 assert.equal(old.manifestSha256,'22c3d5d593d4914d3bac31f2272cd527cf6bfba8a395a0b92e8b248656c00cf4');
 assert.equal(old.technical.frameCount,180);
 assert.equal(high.profile.fps,24);assert.equal(high.technical.frameCount,360);
 assert.equal(high.technical.width,360);assert.equal(high.technical.height,640);
 assert.equal(high.receipt.nativeFrames,true);assert.equal(high.receipt.denoising,'RGB_ALBEDO_NORMAL');
 assert.ok(high.receipt.footPlantSamples.length>=100);
 assert.ok(high.receipt.footPlantSamples.every(x=>x.ankleTargetError<=.025));
 assert.notEqual(old.manifestSha256,high.manifestSha256);
 assert.equal(high.productionReady,false);
 await assert.rejects(()=>verifyAnimationVersion('../'));
 const catalog=await animationAction({id:'example'},{action:'animation_catalog',projectId:'example'});
 assert.equal(catalog.scenes.length,2);assert.equal(animationProfile(cinematicId).shots[3].endFrame,360);
});
