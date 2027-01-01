import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {probe} from '../src/v3/media.js';
import {scanMediaQuality,parseScanEvidence} from '../src/v3/quality/media-scan.js';

const ff=(args)=>execFileSync('ffmpeg',['-nostdin','-hide_banner','-v','error','-y',...args],{stdio:'pipe'});
test('actual black, frozen and silent synthetic MP4 is flagged; no approval inferred',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'office-qa-')),path=join(dir,'bad.mp4');
  try {
    ff(['-f','lavfi','-i','color=c=black:s=160x240:r=24:d=3','-f','lavfi','-i','anullsrc=r=48000:cl=mono','-t','3','-c:v','libx264','-threads','1','-c:a','aac',path]);
    const info=await probe(path),report=await scanMediaQuality(path,info,{requireAudio:true});
    assert.equal(report.status,'review_required');
    assert.equal(report.fullDecode,true);
    assert.equal(report.decodedFrames,72);
    assert.ok(report.flags.includes('BLACK_INTERVAL'));
    assert.ok(report.flags.includes('FREEZE_INTERVAL'));
    assert.ok(report.flags.includes('SILENCE_INTERVAL'));
    assert.equal(report.ownerApproved,false);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('moving video without sound is not falsely flagged as missing when sound is optional',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'office-qa-')),path=join(dir,'moving.mp4');
  try {
    ff(['-f','lavfi','-i','testsrc2=s=160x240:r=24:d=3','-an','-c:v','libx264','-threads','1',path]);
    const info=await probe(path);
    const report=await scanMediaQuality(path,info);
    assert.equal(report.status,'technical_pass');
    assert.equal(report.audio,null);
    assert.equal((await scanMediaQuality(path,info,{requireAudio:true})).status,'review_required');
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('truncated scan, impossible intervals and absent audio metrics fail closed',()=>{
  const info={audio:true,duration:3};
  assert.throws(()=>parseScanEvidence('','frame=3',info),/finish/);
  assert.throws(()=>parseScanEvidence('silence_end: 2','frame=72\nprogress=end\n',info),/Unpaired/);
  assert.throws(()=>parseScanEvidence('','frame=72\nprogress=end\n',info),/Audio metrics/);
});
