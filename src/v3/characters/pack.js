// Original articulated animal, fruit and object kit. No user-controlled paths.
import {lstat,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {requireThat} from '../core.js';
export const characterPackId='character-families-v1';
const dir=fileURLToPath(new URL('../../../public/character-assets/',import.meta.url));
const names=Object.freeze(['character-families-hero.jpg','character-metadata.json','character-families.glb.gz']);
export const characterFiles=Object.freeze(['manifest.json',...names]);
const hash=b=>createHash('sha256').update(b).digest('hex');
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const families=Object.freeze({goose:'animal',apple:'fruit',cup:'object'});
const joints=['ROOT','hips','torso','head','jaw','eye_L','eye_R',...['L','R'].flatMap(s=>['shoulder','elbow','wrist','hip','knee','ankle'].map(p=>p+'_'+s))];
function parse(b){try{return JSON.parse(b.toString('utf8'));}catch{requireThat(false,'Invalid character metadata');}}
async function fixedRead(root,name,max=5*1024*1024){
 requireThat(characterFiles.includes(name),'Unknown character file');
 const p=resolve(root,name),s=await lstat(p);
 requireThat(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=max,'Invalid character asset');
 const b=await readFile(p);requireThat(b.length===s.size,'Character file changed');return b;
}
export function inspectCharacterGlb(b,metadata){
 requireThat(b.length>=20&&b.length<=12*1024*1024&&b.subarray(0,4).toString()==='glTF'&&b.readUInt32LE(4)===2&&b.readUInt32LE(8)===b.length,'Invalid character GLB');
 const len=b.readUInt32LE(12);requireThat(b.readUInt32LE(16)===0x4e4f534a&&len>0&&len<=b.length-20,'Invalid GLB chunk');
 const g=parse(b.subarray(20,20+len));
 requireThat(g.asset?.version==='2.0'&&Array.isArray(g.nodes)&&g.nodes.length<=500&&Array.isArray(g.meshes)&&g.meshes.length>0,'Invalid GLB geometry');
 requireThat([...(g.buffers??[]),...(g.images??[])].every(x=>!Object.hasOwn(x,'uri')),'External GLB resources forbidden');
 const nameMap=new Map(g.nodes.map((n,i)=>[n.name,i]));requireThat(nameMap.size===g.nodes.length,'Duplicate GLB node names');
 const walk=(i,seen)=>{requireThat(Number.isInteger(i)&&i>=0&&i<g.nodes.length&&!seen.has(i),'Invalid character hierarchy');seen.add(i);for(const c of g.nodes[i].children??[])walk(c,seen);return seen;};
 requireThat(metadata.length===3&&new Set(metadata.map(c=>c.id)).size===3,'Three distinct archetypes required');
 const all=new Set();
 for(const c of metadata){
  requireThat(Object.hasOwn(families,c.id)&&c.family===families[c.id]&&typeof c.name==='string'&&c.rigType==='rigid_joint_hierarchy'&&c.speechReady===false,'Unknown character family');
  const p=c.id.toUpperCase();requireThat(c.root===p+'_ROOT'&&c.mouthControl===p+'_jaw'&&Array.isArray(c.joints)&&c.joints.length===joints.length,'Invalid rig metadata');
  const seen=walk(nameMap.get(c.root),new Set());
  requireThat(joints.every(j=>c.joints.includes(p+'_'+j)&&seen.has(nameMap.get(p+'_'+j))),'Missing shared actor rig control');
  for(const i of seen){requireThat(!all.has(i),'Actor rigs overlap');all.add(i);}
 }
 return {nodes:g.nodes.length,meshes:g.meshes.length,actors:metadata.map(x=>({id:x.id,family:x.family,jointCount:x.joints.length,mouthControl:x.mouthControl}))};
}
export async function verifyCharacterPack(root=dir){
 const mb=await fixedRead(root,'manifest.json',128*1024),m=parse(mb);
 requireThat(m.schemaVersion===1&&m.packId===characterPackId&&m.originalAssets===true&&m.externalProviders===false&&m.humanArtApproval===false&&Array.isArray(m.assets)&&m.assets.length===names.length,'Invalid character manifest');
 const assets=new Map();
 for(const a of m.assets){
  requireThat(names.includes(a.name)&&!assets.has(a.name)&&hex(a.sha256)&&Number.isSafeInteger(a.bytes),'Invalid character asset receipt');
  const b=await fixedRead(root,a.name);requireThat(hash(b)===a.sha256&&b.length===a.bytes,'Character asset hash mismatch');assets.set(a.name,b);
 }
 const image=assets.get('character-families-hero.jpg');requireThat(image[0]===255&&image[1]===216&&image.at(-2)===255&&image.at(-1)===217,'Invalid character JPEG');
 let glb;try{glb=gunzipSync(assets.get('character-families.glb.gz'),{maxOutputLength:12*1024*1024});}catch{requireThat(false,'Invalid character gzip');}
 requireThat(hex(m.glbSha256)&&hash(glb)===m.glbSha256&&glb.length===m.glbBytes,'Character GLB hash mismatch');
 const meta=parse(assets.get('character-metadata.json'));
 requireThat(meta.schemaVersion===1&&meta.packId===characterPackId&&meta.originalAssets===true&&meta.externalProviders===false&&Array.isArray(meta.characters),'Invalid character metadata');
 return {pack:m,manifestSha256:hash(mb),geometry:inspectCharacterGlb(glb,meta.characters),characters:meta.characters,fileIntegrityVerified:true,humanArtApproval:false,lipSyncEnabled:false};
}
export async function verifyCharacterPin(sha){
 const mb=await fixedRead(dir,'manifest.json',128*1024);
 if(hash(mb)!==sha)return null;
 const result=await verifyCharacterPack();requireThat(result.manifestSha256===sha,'Character manifest changed');return result;
}
