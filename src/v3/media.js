import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir,lstat,unlink,open} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {validateStill} from './planning/still-job.js';
import {find,uid,requireThat} from './core.js';
import {scanMediaQuality} from './quality/media-scan.js';
const exec=promisify(execFile);
const run=(cmd,args)=>exec(cmd,args,{timeout:180000,maxBuffer:1024*1024,windowsHide:true});
export const mediaPath=(dir,id,ext='mp4')=>{requireThat(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)&&['mp4','jpg','wav'].includes(ext),'Invalid asset ID');return resolve(dir,id+'.'+ext);};
export const assetExtension=a=>a.kind==='video'?'mp4':a.kind==='dialogue'?'wav':'jpg';
export async function integrity(path){
 const st=await lstat(path);requireThat(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1,'Asset is not a private regular file');
 const h=createHash('sha256');let bytes=0;
 for await(const chunk of createReadStream(path)){bytes+=chunk.length;h.update(chunk);}
 return {bytes,sha256:h.digest('hex')};
}
export async function verifyAsset(dir,a){
 requireThat(typeof a.sha256==='string'&&Number.isSafeInteger(a.bytes),'Asset has no integrity receipt');
 const p=mediaPath(dir,a.id,assetExtension(a));
 let actual;try{actual=await integrity(p);}catch{requireThat(false,'Asset integrity mismatch');}requireThat(actual.sha256===a.sha256&&actual.bytes===a.bytes,'Asset integrity mismatch');return p;
}
export async function probeImage(path){
 try{
  const {stdout}=await run('ffprobe',['-v','error','-protocol_whitelist','file,pipe','-f','mjpeg','-show_streams','-of','json',path]);
  const v=JSON.parse(stdout).streams?.find(x=>x.codec_type==='video');
  requireThat(v&&v.codec_name==='mjpeg'&&v.width>0&&v.height>0&&v.width*v.height<=4096*2160,'JPEG dimensions invalid');
  await run('ffmpeg',['-nostdin','-v','error','-xerror','-protocol_whitelist','file,pipe','-f','mjpeg','-i',path,'-frames:v','1','-threads','1','-f','null','-']);
  return {width:v.width,height:v.height,codec:v.codec_name};
 }catch{throw new Error('JPEG decoding failed');}
}
export async function probe(path){
 const {stdout}=await run('ffprobe',['-v','error','-protocol_whitelist','file,pipe','-f','mov','-enable_drefs','0','-show_streams','-show_format','-of','json',path]);
 const m=JSON.parse(stdout),v=m.streams.find(x=>x.codec_type==='video'),a=m.streams.find(x=>x.codec_type==='audio'),duration=Number(m.format.duration);
 requireThat(v&&v.width>0&&v.height>0&&v.width*v.height<=4096*2160&&Number.isFinite(duration)&&duration>0&&duration<=600,'Invalid or oversized video duration');
 return {width:v.width,height:v.height,duration,fps:v.avg_frame_rate,codec:v.codec_name,audio:!!a,technicalPass:v.width>=360&&v.height>=640&&Math.abs(v.width/v.height-9/16)<0.02};
}
// Strict local PCM-only WAV decoder. No remote protocols or embedded streams.
export async function probeDialogue(path){
 const {stdout}=await run('ffprobe',['-v','error','-protocol_whitelist','file,pipe','-f','wav','-show_streams','-show_format','-of','json',path]);
 const m=JSON.parse(stdout),a=m.streams?.[0],duration=Number(m.format?.duration);
 requireThat(m.streams?.length===1&&a.codec_type==='audio'&&a.codec_name==='pcm_s16le'&&[1,2].includes(a.channels)&&[44100,48000].includes(Number(a.sample_rate))&&Number.isFinite(duration)&&duration>=0.15&&duration<=600,'Use PCM 16-bit WAV, mono/stereo, 44.1/48 kHz, 0.15–600 seconds');
 const {stderr}=await run('ffmpeg',['-nostdin','-hide_banner','-v','info','-xerror','-protocol_whitelist','file,pipe','-f','wav','-i',path,'-af','volumedetect','-threads','1','-f','null','-']);
 const evidence=volumeEvidence(stderr);
 return {duration,codec:a.codec_name,sampleRate:Number(a.sample_rate),channels:a.channels,audioEvidence:evidence};
}
function volumeEvidence(stderr){
 const get=k=>{const m=stderr.match(new RegExp(k+': (-?\\d+(?:\\.\\d+)?) dB'));return m?Number(m[1]):null;};
 const meanDb=get('mean_volume'),peakDb=get('max_volume');return {state:meanDb===null||peakDb===null?'unavailable':meanDb<=-60?'near_silent':peakDb>=-0.1?'near_full_scale':'measured',meanDb,peakDb};
}
// Technical evidence, not a judgment of narration, music rights or artistic quality.
async function audioEvidence(path,hasAudio){
 if(!hasAudio)return {state:'no_audio_stream',meanDb:null,peakDb:null};
 const {stderr}=await run('ffmpeg',['-nostdin','-hide_banner','-v','info','-protocol_whitelist','file,pipe','-f','mov','-enable_drefs','0','-i',path,'-vn','-af','volumedetect','-threads','1','-f','null','-']);
 return volumeEvidence(stderr);
}
export async function workerHealth(){
 try{const [{stdout:v},{stdout:p}]=await Promise.all([run('ffmpeg',['-version']),run('ffprobe',['-version'])]);return {ready:true,ffmpeg:v.split('\n')[0].slice(0,150),ffprobe:p.split('\n')[0].slice(0,150)};}catch{return {ready:false,reason:'FFmpeg/FFprobe unavailable'};}
}
export async function execute(dir,s,j){
 await mkdir(dir,{recursive:true});const ff=(args)=>run('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-y',...args]);
 const paths=[];const output=async(id,ext='mp4')=>{const p=mediaPath(dir,id,ext);const handle=await open(p,'wx',0o600);paths.push(p);await handle.close();return p;};
 try{
  if(j.type==='inspect'){
   const a=find(s.assets,j.assetId),p=await verifyAsset(dir,a);const result=await probe(p),frames=[];
   result.audioEvidence=await audioEvidence(p,result.audio);
   result.qualityScan=await scanMediaQuality(p,result);
   await verifyAsset(dir,a);
   for(const f of [0.05,0.5,0.95]){
    const id=uid(),time=Math.min(result.duration-0.02,result.duration*f),frame=await output(id,'jpg');
    await ff(['-ss',String(Math.max(0,time)),'-protocol_whitelist','file,pipe','-f','mov','-enable_drefs','0','-i',p,'-frames:v','1','-vf','scale=360:-2','-threads','1',frame]);
    await probeImage(frame);
    frames.push({id,kind:'frame',parentId:a.id,episodeId:j.episodeId,atSeconds:Math.max(0,time),integritySource:'generated_sha256',...(await integrity(frame))});
   }
   return {result:{...result,frames:frames.map(x=>({id:x.id,atSeconds:x.atSeconds,sha256:x.sha256}))},assets:frames};
  }
  if(j.type==='still_render'){
   const a=validateStill(s,j),input=await verifyAsset(dir,a),id=uid(),out=await output(id);await probeImage(input);
   const d=j.duration,base='scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1';
   const filter=j.motion==='static'?base:base+",zoompan=z='min(1.08,1+0.08*on/"+Math.max(1,d*30-1)+")':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d="+(d*30)+":s=720x1280:fps=30";
   const args=['-protocol_whitelist','file,pipe',...(j.motion==='static'?['-f','image2','-loop','1','-framerate','30','-pattern_type','none']:['-f','mjpeg']),'-i',input,'-vf',filter,'-t',String(d),'-r','30','-an','-c:v','libx264','-threads','2','-filter_threads','1','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart',out];
   await ff(args);const info=await probe(out);requireThat(info.technicalPass&&Math.abs(info.duration-d)<=0.25,'Still render validation failed');const receipt=await integrity(out);
   return {result:{assetId:id,...info,sha256:receipt.sha256,referenceSha256:a.sha256,motion:j.motion},assets:[{id,kind:'video',episodeId:j.episodeId,...receipt,integritySource:'generated_sha256',name:'still-render.mp4',info}]};
  }
  requireThat(j.type==='assemble','Unsupported media job');
  const inputs=await Promise.all(j.versions.map(v=>verifyAsset(dir,find(s.assets,v.assetId))));const id=uid(),out=await output(id);
  const args=[],filters=[];const targetSeconds=j.versions.reduce((n,v)=>n+v.duration,0),track=j.dialogueTrack??null;
  const replaceAudio=track?.mode==='replace';
  const current=find(s.episodes,j.episodeId).dialogueTrack??null;requireThat(JSON.stringify(current)===JSON.stringify(track),'Dialogue revision changed');
  for(let i=0;i<inputs.length;i++){
   const m=await probe(inputs[i]),d=j.versions[i].duration;
   args.push('-protocol_whitelist','file,pipe','-f','mov','-enable_drefs','0','-i',inputs[i]);
   filters.push('['+i+':v]scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,tpad=stop_mode=clone:stop_duration='+d+',trim=duration='+d+',setpts=PTS-STARTPTS[v'+i+']');
   if(!replaceAudio)filters.push((m.audio?'['+i+':a]aresample=48000,aformat=channel_layouts=stereo,apad,':'anullsrc=r=48000:cl=stereo,')+'atrim=duration='+d+',asetpts=PTS-STARTPTS[a'+i+']');
  }
  filters.push(j.versions.map((_,i)=>'[v'+i+']'+(replaceAudio?'':'[a'+i+']')).join('')+'concat=n='+inputs.length+':v=1:a='+(replaceAudio?'0[v]':'1[v]'+(track?'[amb]':'[a]')));
  if(track){
   const asset=find(s.assets,track.assetId);requireThat(asset.kind==='dialogue'&&asset.episodeId===j.episodeId&&asset.sha256===track.sha256&&asset.bytes===track.bytes,'Dialogue receipt mismatch');
   const file=await verifyAsset(dir,asset),info=await probeDialogue(file);
   requireThat(info.duration<=targetSeconds&&info.audioEvidence.state!=='near_silent'&&info.audioEvidence.state!=='unavailable','Dialogue would be truncated or silent');
   args.push('-protocol_whitelist','file,pipe','-f','wav','-i',file);
   const speech='['+inputs.length+':a]aresample=48000,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS,apad,atrim=duration='+targetSeconds;
   if(track.mode==='replace')filters.push(speech+'[a]');
   else{requireThat(track.mode==='mix','Invalid dialogue mode');filters.push('[amb]volume=0.125[quiet]',speech+'[voice]','[quiet][voice]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95:latency=1[a]');}
  }
  await ff([...args,'-filter_complex_threads','1','-filter_complex',filters.join(';'),'-map','[v]','-map','[a]','-c:v','libx264','-threads','2','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',out]);
  const p=await probe(out);
  requireThat(p.technicalPass&&Math.abs(p.duration-targetSeconds)<=0.25,'Rendered output fails duration or aspect validation');
  p.audioEvidence=await audioEvidence(out,p.audio);p.qualityScan=await scanMediaQuality(out,p,{requireAudio:!!track});p.targetSeconds=targetSeconds;if(track){requireThat(p.audio&&p.audioEvidence.state!=='near_silent'&&p.audioEvidence.state!=='unavailable','Dialogue output is silent');p.dialogueTrack={...track,continuous:true,verifiedDuration:track.duration,semanticQa:'human_required'};}
  const receipt=await integrity(out);return {result:{assetId:id,...p,sha256:receipt.sha256},assets:[{id,kind:'video',episodeId:j.episodeId,...receipt,integritySource:'generated_sha256',name:'assembled.mp4'}]};
 }catch(err){await Promise.all(paths.map(p=>unlink(p).catch(()=>{})));throw err;}
}
