// Optional CPU phonetic mouth-cue sidecar. Exact WAV identity is preserved;
// phonetic recognition is heuristic (not verified Vietnamese lipsync).
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {resolve,isAbsolute} from 'node:path';
import {integrity,probeDialogue} from '../media.js';
import {requireThat} from '../core.js';
const exec=promisify(execFile);
const SHAPES=new Set(['A','B','C','D','E','F','G','H','X']);
const sha=/^[a-f0-9]{64}$/;
const validFPS=new Set([24,25,30,60]);

export function normalizeRhubarb(raw,wav,fps=24) {
  requireThat(validFPS.has(fps)&&sha.test(wav?.sha256??'')&&Number.isSafeInteger(wav?.bytes)&&wav.bytes>0&&Number.isFinite(wav.duration)&&wav.duration>=0.15&&wav.duration<=600,'Invalid WAV receipt or FPS');
  const reported=raw?.metadata?.duration,cues=raw?.mouthCues;
  requireThat(typeof reported==='number'&&Number.isFinite(reported)&&Math.abs(reported-wav.duration)<=0.02,'Rhubarb WAV duration mismatch');
  requireThat(Array.isArray(cues)&&cues.length>=1&&cues.length<=20000,'Invalid mouth cue list');
  let cursor=0;
  const normalized=cues.map((cue,i)=>{
    const {start,end,value}=cue??{};
    requireThat(Number.isFinite(start)&&Number.isFinite(end)&&start>=0&&end>start&&Math.abs(start-cursor)<=0.002&&end<=reported+0.002&&SHAPES.has(value),'Invalid or noncontiguous mouth cue');
    if(i===0)requireThat(start===0,'Cues must start at zero');
    cursor=end;
    return {startMs:Math.round(start*1000),endMs:Math.round(end*1000),startFrame:Math.round(start*fps),endFrameExclusive:Math.round(end*fps),viseme:value};
  });
  requireThat(Math.abs(cursor-reported)<=0.002,'Incomplete cue coverage');
  return {schemaVersion:1,wav:{sha256:wav.sha256,bytes:wav.bytes,duration:wav.duration},fps,recognizer:'phonetic',
    cues:normalized,origin:'heuristic_audio_recognition',humanReviewRequired:true,lipSyncVerified:false};
}
export async function runRhubarb({binary,binarySha256,wav,fps=24}) {
  requireThat(typeof binary==='string'&&isAbsolute(binary)&&sha.test(binarySha256??''),'Supply approved absolute Rhubarb binary and SHA');
  requireThat(typeof wav==='string'&&isAbsolute(wav)&&validFPS.has(fps),'Invalid WAV path or FPS');
  const executable=await integrity(resolve(binary));
  requireThat(executable.sha256===binarySha256,'Rhubarb binary SHA mismatch');
  const before=await integrity(resolve(wav)),info=await probeDialogue(resolve(wav));
  requireThat(info.audioEvidence.state==='measured'||info.audioEvidence.state==='near_full_scale','WAV must be audible');
  let result;
  try {result=await exec(resolve(binary),['-r','phonetic','-f','json','--extendedShapes','GHX','--threads','4',resolve(wav)],{timeout:120000,maxBuffer:4*1024*1024,windowsHide:true});}
  catch{requireThat(false,'Rhubarb failed or timed out');}
  const after=await integrity(resolve(wav));
  requireThat(before.sha256===after.sha256&&before.bytes===after.bytes,'WAV changed during recognition');
  return normalizeRhubarb(JSON.parse(result.stdout),{...before,duration:info.duration},fps);
}
