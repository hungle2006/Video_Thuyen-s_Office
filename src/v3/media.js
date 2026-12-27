import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir,stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {find,uid,requireThat} from './core.js';
const exec=promisify(execFile);
const run=(cmd,args)=>exec(cmd,args,{timeout:180000,maxBuffer:1024*1024,windowsHide:true});
export const mediaPath=(dir,id,ext='mp4')=>{requireThat(/^[0-9a-f-]{36}$/.test(id),'Invalid asset ID');return resolve(dir,id+'.'+ext);};
export async function probe(path){
 const {stdout}=await run('ffprobe',['-v','error','-protocol_whitelist','file,pipe','-f','mov','-enable_drefs','0','-show_streams','-show_format','-of','json',path]);
 const m=JSON.parse(stdout),v=m.streams.find(x=>x.codec_type==='video'),a=m.streams.find(x=>x.codec_type==='audio'),duration=Number(m.format.duration);
 requireThat(v&&v.width>0&&v.height>0&&v.width*v.height<=4096*2160&&Number.isFinite(duration)&&duration>0&&duration<=600,'Invalid or oversized video duration');
 return {width:v.width,height:v.height,duration,fps:v.avg_frame_rate,codec:v.codec_name,audio:!!a,technicalPass:v.width>=360&&v.height>=640&&Math.abs(v.width/v.height-9/16)<0.02};
}
export async function execute(dir,s,j){
 await mkdir(dir,{recursive:true});const ff=(args)=>run('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-y',...args]);
 if(j.type==='inspect'){
  const a=find(s.assets,j.assetId),p=mediaPath(dir,a.id);const result=await probe(p),frames=[];
  for(const f of [0.05,0.5,0.95]){
   const id=uid(),time=Math.min(result.duration-0.02,result.duration*f);
   await ff(['-ss',String(Math.max(0,time)),'-protocol_whitelist','file,pipe','-f','mov','-enable_drefs','0','-i',p,'-frames:v','1','-vf','scale=360:-2','-threads','1',mediaPath(dir,id,'jpg')]);
   frames.push({id,kind:'frame',parentId:a.id,episodeId:j.episodeId,atSeconds:time});
  }
  return {result:{...result,frames:frames.map(x=>({id:x.id,atSeconds:x.atSeconds}))},assets:frames};
 }
 const inputs=j.versions.map(v=>mediaPath(dir,v.assetId));const id=uid(),out=mediaPath(dir,id);
 const args=[],filters=[];
 for(let i=0;i<inputs.length;i++){
  const m=await probe(inputs[i]),d=j.versions[i].duration;
  args.push('-protocol_whitelist','file,pipe','-f','mov','-enable_drefs','0','-i',inputs[i]);
  filters.push('['+i+':v]scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,tpad=stop_mode=clone:stop_duration='+d+',trim=duration='+d+',setpts=PTS-STARTPTS[v'+i+']');
  filters.push((m.audio?'['+i+':a]aresample=48000,aformat=channel_layouts=stereo,apad,':'anullsrc=r=48000:cl=stereo,')+'atrim=duration='+d+',asetpts=PTS-STARTPTS[a'+i+']');
 }
 filters.push(j.versions.map((_,i)=>'[v'+i+'][a'+i+']').join('')+'concat=n='+inputs.length+':v=1:a=1[v][a]');
 await ff([...args,'-filter_complex_threads','1','-filter_complex',filters.join(';'),'-map','[v]','-map','[a]','-c:v','libx264','-threads','2','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',out]);
 const p=await probe(out);return {result:{assetId:id,...p},assets:[{id,kind:'video',episodeId:j.episodeId,bytes:(await stat(out)).size,name:'assembled.mp4'}]};
}
