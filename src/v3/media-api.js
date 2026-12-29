// Owner-only streaming ingestion and integrity-checked downloads.
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {open,unlink} from 'node:fs/promises';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
import * as c from './core.js';
import {mediaPath,probe,probeImage,probeDialogue,verifyAsset,assetExtension} from './media.js';
import {mime} from './security.js';
export function createMediaApi({view,tx,dir,json,reserve,quota}){
 return async function mediaApi(req,res,path){
  const reference=path.match(/^\/api\/v3\/reference\/([\w-]+)$/),upload=path.match(/^\/api\/v3\/upload\/([\w-]+)\/([\w-]+)$/);
  const dialogue=path.match(/^\/api\/v3\/dialogue\/([\w-]+)$/);
  if(req.method==='PUT'&&(reference||upload||dialogue)){
   const e=c.find(view().episodes,(reference||upload||dialogue)[1]),ext=reference?'jpg':dialogue?'wav':'mp4';
   c.requireThat(reference?e.phase==='draft':e.phase==='production',reference?'Reference upload requires draft':'Spec approval required');
   if(upload)c.find(e.shots,upload[2]);
   c.requireThat(dialogue?['audio/wav','audio/x-wav','audio/wave','audio/vnd.wave'].includes(mime(req)):mime(req)===(reference?'image/jpeg':'video/mp4'),'Media Content-Type invalid');
   const reservation=reserve(req,reference?2*1024*1024:dialogue?128*1024*1024:150*1024*1024),id=c.uid(),file=mediaPath(dir,id,ext),hash=createHash('sha256');let bytes=0,created=false;
   try{
    const handle=await open(file,'wx',0o600);created=true;
    await pipeline(req,new Transform({transform(chunk,_,cb){bytes+=chunk.length;if(bytes>reservation.limit)return cb(new c.InputError('Upload exceeds reserved size'));hash.update(chunk);cb(null,chunk);}}),handle.createWriteStream());
    c.requireThat(bytes>0,'Empty upload');const sha256=hash.digest('hex');
    c.requireThat(!req.headers['x-content-sha256']||req.headers['x-content-sha256']===sha256,'Upload checksum mismatch');
    let info;
    try{info=reference?await probeImage(file):dialogue?await probeDialogue(file):await probe(file);}catch{throw new c.InputError(reference?'JPEG decoding failed':dialogue?'Invalid PCM WAV dialogue':'MP4 validation failed');}
    const asset={id,episodeId:e.id,kind:reference?'reference':dialogue?'dialogue':'video',bytes,sha256,integritySource:'upload_sha256',info};
    const result=await tx(s=>{quota(s,bytes,reservation.limit);if(reference){c.requireThat(c.find(s.episodes,e.id).phase==='draft','Already approved');s.assets.push(asset);return asset;}if(dialogue){c.requireThat(c.find(s.episodes,e.id).phase==='production','Production required');s.assets.push(asset);return asset;}return c.register(s,{episodeId:e.id,shotId:upload[2]},asset);});
    json(res,201,result);
   }catch(err){if(created)await unlink(file).catch(()=>{});throw err;}
   finally{reservation.close();}
   return true;
  }
  const download=path.match(/^\/api\/v3\/asset\/([\w-]+)$/);
  if(req.method==='GET'&&download){const a=c.find(view().assets,download[1]),file=await verifyAsset(dir,a);res.writeHead(200,{'content-type':a.kind==='video'?'video/mp4':assetExtension(a)==='wav'?'audio/wav':'image/jpeg','content-length':a.bytes,'cache-control':'no-store','x-content-type-options':'nosniff','x-content-sha256':a.sha256});await pipeline(createReadStream(file),res);return true;}

 return false;
 };
}
