// Fixed, original local animation profile and integrity-verifiable preview.
// No arbitrary paths, script invocation, remote provider or automatic approval.
import { readFile, lstat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { requireThat } from '../core.js';
import { verifyPinnedArtPack } from '../art/pack.js';
import { probe } from '../media.js';
import { bibleSnapshot } from '../series/continuity.js';
import { digest } from '../production.js';
const run=promisify(execFile);
const root = fileURLToPath(new URL('../../../public/animation-assets/',import.meta.url));
export const sceneId = 'energy-cell-v1';
export const artPackSha256 = 'a0a90080b0e8c6fe520b1b7e8f4b367196685285a0a42415e8892b262848ef5c';
export const sourceBlendSha256 = '0c46d4614e951457986e8f9c48201fd49df357f22f1298cb10c2ec2868e3f59d';
const files = Object.freeze(['manifest.json','motion-receipt.json','energy-cell-preview.mp4']);
const hash = b => createHash('sha256').update(b).digest('hex');
const hex = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const shots = Object.freeze([
 {id:'approach',startFrame:1,endFrame:48,description:'Workshop loses power; the robots react and step toward the cell.'},
 {id:'lift',startFrame:49,endFrame:102,description:'Miko raises the energy cell; Luna reaches toward it.'},
 {id:'share',startFrame:103,endFrame:144,description:'Luna accepts the cell; the light returns.'},
 {id:'joy',startFrame:145,endFrame:180,description:'Both react with a celebratory arm gesture.'}
]);
export function animationProfile(){
 return {sceneId,packId:'miko-luna-3d-v2',artPackSha256,sourceBlendSha256,device:'CPU',width:288,height:512,
 fps:12,frames:180,durationSeconds:15,samples:6,shots:structuredClone(shots),previewOnly:true,
 budgetUsdMicros:0,externalProviders:false,autonomousRender:false,requiresOwnerReview:true};
}
async function fixedRead(dir,name,max=5*1024*1024){
 requireThat(files.includes(name),'Unknown animation asset');
 const p=resolve(dir,name),s=await lstat(p);
 requireThat(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=max,'Animation file missing or oversized');
 const b=await readFile(p);requireThat(b.length===s.size,'Animation file changed');return b;
}
function parse(b){try{return JSON.parse(b.toString('utf8'));}catch{requireThat(false,'Invalid animation metadata');}}
export async function verifyAnimationPack(dir=root){
 const mb=await fixedRead(dir,'manifest.json',128*1024),m=parse(mb);
 requireThat(m.schemaVersion===1&&m.sceneId===sceneId&&m.artPackSha256===artPackSha256&&m.sourceBlendSha256===sourceBlendSha256&&hex(m.animatedBlendSha256)&&hex(m.authorScriptSha256)&&m.previewOnly===true&&m.externalProviders===false&&m.humanAnimationApproval===false,'Invalid animation manifest');
 await verifyPinnedArtPack(artPackSha256);
 const authorScript=await readFile(fileURLToPath(new URL('../../../scripts/animation/build_energy_cell.py',import.meta.url)));
 requireThat(hash(authorScript)===m.authorScriptSha256,'Animation author script hash mismatch');
 requireThat(Object.keys(m.assets??{}).sort().join(',')==='energy-cell-preview.mp4,motion-receipt.json','Unexpected animation assets');
 const receiptBytes=await fixedRead(dir,'motion-receipt.json',128*1024),video=await fixedRead(dir,'energy-cell-preview.mp4');
 for(const [name,b] of [['motion-receipt.json',receiptBytes],['energy-cell-preview.mp4',video]]){
  const a=m.assets?.[name];requireThat(a&&hex(a.sha256)&&a.sha256===hash(b)&&a.bytes===b.length,'Animation asset hash mismatch');
 }
 const r=parse(receiptBytes);
 requireThat(r.schemaVersion===1&&r.packId==='miko-luna-3d-v2'&&r.fps===12&&r.frames===180&&r.durationSeconds===15&&r.music===false&&r.externalProviders===false&&r.cameras?.map(x=>x.frame).join(',')==='1,49,103,145','Invalid motion receipt');
 for(const name of ['MIKO','LUNA'])for(const part of ['ROOT','head','shoulder_R','elbow_R','knee_R','eye_L'])requireThat(r.motionSampleUniqueTransforms?.[name+'_'+part]>1,'Missing sampled joint motion');
 const path=resolve(dir,'energy-cell-preview.mp4');
 const observed=await probe(path);
 const {stdout}=await run('ffprobe',['-v','error','-protocol_whitelist','file,pipe','-f','mov','-enable_drefs','0','-select_streams','v:0','-count_frames','-show_entries','stream=nb_read_frames','-of','json',path],{timeout:30000,maxBuffer:128*1024,windowsHide:true});
 const frameCount=Number(JSON.parse(stdout).streams?.[0]?.nb_read_frames);
 requireThat(frameCount===180,'Actual preview frame count mismatch');
 requireThat(observed.width===288&&observed.height===512&&observed.fps==='12/1'&&observed.codec==='h264'&&Math.abs(observed.duration-15)<=.05&&!observed.audio,'Actual preview metadata mismatch');
 return {profile:animationProfile(),manifestSha256:hash(mb),videoSha256:hash(video),technical:{...observed,frameCount},receipt:r,fileIntegrityVerified:true,productionReady:false,humanAnimationApproval:false};
}
export function isAnimationAction(action){return ['animation_catalog','animation_verify','animation_plan'].includes(action);}
export async function animationAction(project,a){
 requireThat(isAnimationAction(a.action)&&Object.keys(a).every(k=>['action','projectId','sceneId'].includes(k)),'Unsupported animation action');
 requireThat(a.sceneId===undefined||a.sceneId===sceneId,'Unknown animation scene');
 if(a.action==='animation_catalog')return {scenes:[animationProfile()]};
 const pack=await verifyAnimationPack();
 if(a.action==='animation_verify')return pack;
 const bible=bibleSnapshot(project);
 requireThat(bible&&bible.approval?.sha256===bible.sha256&&bible.artPackSha256===artPackSha256,'Approved V2 series bible required for animation plan');
 const payload={schemaVersion:1,projectId:project.id,bibleSha256:bible.sha256,previewManifestSha256:pack.manifestSha256,profile:pack.profile};
 return {payload,sha256:digest(payload),approved:false,executionAuthorized:false};
}
