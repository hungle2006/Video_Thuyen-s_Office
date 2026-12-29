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
export const cinematicId = 'energy-cell-cinematic-v1';
const sceneIds=Object.freeze([sceneId,cinematicId]);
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
export function animationProfile(id=sceneId){
 requireThat(sceneIds.includes(id),'Unknown animation scene');
 const high=id===cinematicId, sceneShots=high?shots.map(x=>({...x,startFrame:(x.startFrame-1)*2+1,endFrame:x.endFrame*2})):structuredClone(shots);
 return {sceneId:id,packId:'miko-luna-3d-v2',artPackSha256,sourceBlendSha256,device:'CPU',width:high?360:288,height:high?640:512,
 fps:high?24:12,frames:high?360:180,durationSeconds:15,samples:high?8:6,...(high?{denoising:'OIDN_RGB_ALBEDO_NORMAL'}:{}),shots:sceneShots,previewOnly:true,
 budgetUsdMicros:0,externalProviders:false,autonomousRender:false,requiresOwnerReview:true};
}
async function fixedRead(dir,name,max=5*1024*1024){
 requireThat(files.includes(name),'Unknown animation asset');
 const p=resolve(dir,name),s=await lstat(p);
 requireThat(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=max,'Animation file missing or oversized');
 const b=await readFile(p);requireThat(b.length===s.size,'Animation file changed');return b;
}
function parse(b){try{return JSON.parse(b.toString('utf8'));}catch{requireThat(false,'Invalid animation metadata');}}
export async function verifyAnimationPack(dir=root,id=sceneId){
 const profile=animationProfile(id),high=id===cinematicId;
 const mb=await fixedRead(dir,'manifest.json',128*1024),m=parse(mb);
 requireThat(m.schemaVersion===1&&m.sceneId===id&&m.artPackSha256===artPackSha256&&m.sourceBlendSha256===sourceBlendSha256&&hex(m.animatedBlendSha256)&&hex(m.authorScriptSha256)&&m.previewOnly===true&&m.externalProviders===false&&m.humanAnimationApproval===false,'Invalid animation manifest');
 await verifyPinnedArtPack(artPackSha256);
 const authorScript=await readFile(fileURLToPath(new URL(high?'../../../scripts/animation/build_energy_cell_cinematic.py':'../../../scripts/animation/build_energy_cell.py',import.meta.url)));
 requireThat(hash(authorScript)===m.authorScriptSha256,'Animation author script hash mismatch');
 requireThat(Object.keys(m.assets??{}).sort().join(',')==='energy-cell-preview.mp4,motion-receipt.json','Unexpected animation assets');
 const receiptBytes=await fixedRead(dir,'motion-receipt.json',128*1024),video=await fixedRead(dir,'energy-cell-preview.mp4');
 for(const [name,b] of [['motion-receipt.json',receiptBytes],['energy-cell-preview.mp4',video]]){
  const a=m.assets?.[name];requireThat(a&&hex(a.sha256)&&a.sha256===hash(b)&&a.bytes===b.length,'Animation asset hash mismatch');
 }
 const r=parse(receiptBytes);
 requireThat(r.schemaVersion===1&&r.packId==='miko-luna-3d-v2'&&r.fps===profile.fps&&r.frames===profile.frames&&r.durationSeconds===15&&r.music===false&&r.externalProviders===false&&r.cameras?.map(x=>x.frame).join(',')===profile.shots.map(x=>x.startFrame).join(','),'Invalid motion receipt');
 for(const name of ['MIKO','LUNA'])for(const part of ['ROOT','head','shoulder_R','elbow_R','knee_R','eye_L'])requireThat(r.motionSampleUniqueTransforms?.[name+'_'+part]>1,'Missing sampled joint motion');
 if(high){
  requireThat(r.nativeFrames===true&&r.denoising==='RGB_ALBEDO_NORMAL'&&r.engine==='Blender Cycles CPU + OIDN','Cinematic denoising receipt missing');
  const grips=r.contactSamples?.filter(x=>x.reachWeight>=.95)??[], feet=r.footPlantSamples??[];
  requireThat(grips.length>=6&&grips.every(x=>Number.isFinite(x.fingertipRadius)&&x.fingertipRadius>=.105&&x.fingertipRadius<=.155&&x.fingertipHeightError<.06),'Grip contact evidence invalid');
  requireThat(feet.length>=100&&feet.every(x=>Number.isFinite(x.ankleTargetError)&&x.ankleTargetError<=.025),'Foot-plant evidence invalid');
 }
 const path=resolve(dir,'energy-cell-preview.mp4');
 const observed=await probe(path);
 const {stdout}=await run('ffprobe',['-v','error','-protocol_whitelist','file,pipe','-f','mov','-enable_drefs','0','-select_streams','v:0','-count_frames','-show_entries','stream=nb_read_frames','-of','json',path],{timeout:30000,maxBuffer:128*1024,windowsHide:true});
 const frameCount=Number(JSON.parse(stdout).streams?.[0]?.nb_read_frames);
 requireThat(frameCount===profile.frames,'Actual preview frame count mismatch');
 requireThat(observed.width===profile.width&&observed.height===profile.height&&observed.fps===profile.fps+'/1'&&observed.codec==='h264'&&Math.abs(observed.duration-15)<=.05&&!observed.audio,'Actual preview metadata mismatch');
 return {profile,manifestSha256:hash(mb),videoSha256:hash(video),technical:{...observed,frameCount},receipt:r,fileIntegrityVerified:true,productionReady:false,humanAnimationApproval:false};
}
export function animationRoot(id=sceneId){requireThat(sceneIds.includes(id),'Unknown animation scene');return id===cinematicId?resolve(root,'cinematic'):root;}
export async function verifyAnimationVersion(id=sceneId){return verifyAnimationPack(animationRoot(id),id);}
export function isAnimationAction(action){return ['animation_catalog','animation_verify','animation_plan'].includes(action);}
export async function animationAction(project,a){
 requireThat(isAnimationAction(a.action)&&Object.keys(a).every(k=>['action','projectId','sceneId'].includes(k)),'Unsupported animation action');
 requireThat(a.sceneId===undefined||sceneIds.includes(a.sceneId),'Unknown animation scene');
 if(a.action==='animation_catalog')return {scenes:sceneIds.map(animationProfile)};
 const pack=await verifyAnimationVersion(a.sceneId);
 if(a.action==='animation_verify')return pack;
 const bible=bibleSnapshot(project);
 requireThat(bible&&bible.approval?.sha256===bible.sha256&&bible.artPackSha256===artPackSha256,'Approved V2 series bible required for animation plan');
 const payload={schemaVersion:1,projectId:project.id,bibleSha256:bible.sha256,previewManifestSha256:pack.manifestSha256,profile:pack.profile};
 return {payload,sha256:digest(payload),approved:false,executionAuthorized:false};
}
