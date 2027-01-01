import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeRhubarb,runRhubarb} from '../src/v3/dialogue/rhubarb.js';
const wav={sha256:'a'.repeat(64),bytes:24000,duration:1.004};
const raw={metadata:{duration:1,soundFile:'/private/test.wav'},mouthCues:[{start:0,end:0.08,value:'X'},{start:0.08,end:0.24,value:'D'},{start:0.24,end:1,value:'A'}]};
test('phonetic cues normalize to bounded frame spans and omit private paths',()=>{
  const r=normalizeRhubarb(raw,wav,24);
  assert.equal(r.cues[1].startFrame,2);assert.equal(r.cues[1].endFrameExclusive,6);
  assert.equal(r.lipSyncVerified,false);assert.equal(r.wav.sha256,wav.sha256);
  assert.doesNotMatch(JSON.stringify(r),/private/);
});
test('reject invalid visemes, missing cues, overlaps and stale audio duration',()=>{
  for(const change of [
    x=>{x.mouthCues[1].value='Z'},x=>{x.mouthCues[1].start=0.02},x=>{x.mouthCues.pop()},x=>{x.metadata.duration=0.1}
  ]) {const input=structuredClone(raw);change(input);assert.throws(()=>normalizeRhubarb(input,wav));}
  assert.throws(()=>normalizeRhubarb(raw,wav,100));
});
test('runtime fails closed without pinned owner-supplied binary',async()=>{
  await assert.rejects(runRhubarb({binary:'rhubarb',wav:'/tmp/voice.wav'}),/approved absolute/);
});
