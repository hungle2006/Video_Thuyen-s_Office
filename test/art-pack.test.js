import {test} from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,cp,readFile,writeFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {fileURLToPath} from 'node:url';import {gunzipSync} from 'node:zlib';
import {verifyArtPack,inspectGlb,artAction} from '../src/v3/art/pack.js';
const source=fileURLToPath(new URL('../public/art-assets/',import.meta.url));
test('actual original Blender GLB, parented joints, JPEG sheets and expression receipts verify',async()=>{
 const r=await verifyArtPack();assert.equal(r.fileIntegrityVerified,true);assert.equal(r.humanArtApproval,false);assert.equal(r.motionModelEnabled,false);assert.equal(r.rig.characters.length,2);assert.equal(Object.keys(r.presets).length,6);assert.ok(r.geometry.meshes>20);assert.match(r.manifestSha256,/^[a-f0-9]{64}$/);assert.equal(r.pack.originalAssets,true);assert.equal(r.pack.externalProviders,false);assert.equal((await artAction({action:'art_verify',projectId:'example'})).manifestSha256,r.manifestSha256);
 await assert.rejects(()=>artAction({action:'art_verify',projectId:'example',path:'/etc/passwd'}));
});
test('art tampering and malformed GLB are refused',async()=>{const dir=await mkdtemp(join(tmpdir(),'office-art-'));try{await cp(source,dir,{recursive:true});const p=join(dir,'miko-luna-hero.jpg'),b=await readFile(p);b[20]^=1;await writeFile(p,b);await assert.rejects(()=>verifyArtPack(dir),/hash mismatch/);const glb=gunzipSync(await readFile(join(source,'miko-luna-rig.glb.gz')));assert.throws(()=>inspectGlb(glb.subarray(0,100)),/header/);assert.throws(()=>inspectGlb(Buffer.alloc(32)),/header/);}finally{await rm(dir,{recursive:true,force:true});}});
