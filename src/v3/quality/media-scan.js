// Offline technical QA, independent of creative approval. No model, network,
// writes, arbitrary filter strings or provider credits.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {requireThat} from '../core.js';

const exec=promisify(execFile);
const number='(-?(?:\\d+(?:\\.\\d+)?|inf))';
const threshold=Object.freeze({blackSeconds:0.5,freezeSeconds:2,silenceSeconds:2.5});
const parseNumber=s=>s==='-inf'?-Infinity:s==='inf'?Infinity:Number(s);
const finite=n=>Number.isFinite(n);
const clamp=(n,d)=>Math.max(0,Math.min(d,n));

function interval(start,end,duration) {
  requireThat(finite(start)&&finite(end)&&start>=-0.1&&end>=start&&end<=duration+0.5,'Invalid media scan timestamp');
  return {start:clamp(start,duration),end:clamp(end,duration),duration:clamp(end,duration)-clamp(start,duration)};
}
function paired(log,kind,duration) {
  const re=new RegExp(kind+'_(start|end):\\s*'+number,'g');
  let start=null;const rows=[];
  for (const m of log.matchAll(re)) {
    const at=parseNumber(m[2]);
    if(m[1]==='start'){requireThat(start===null,'Unpaired media scan interval');start=at;}
    else {requireThat(start!==null,'Unpaired media scan interval');rows.push(interval(start,at,duration));start=null;}
  }
  if(start!==null)rows.push(interval(start,duration,duration));
  return rows;
}
const readMetric=(log,reg)=>{const match=log.match(reg);return match?parseNumber(match[1]):null;};

export function parseScanEvidence(stderr,stdout,info,{requireAudio=false}={}) {
  requireThat(info && finite(info.duration) && info.duration>0 && info.duration<=600,'Invalid scan duration');
  requireThat(/(?:^|\n)progress=end\r?(?:\n|$)/.test(stdout),'FFmpeg did not finish full scan');
  const counts=[...stdout.matchAll(/(?:^|\n)frame=(\d+)/g)];
  const frames=Number(counts.at(-1)?.[1]);
  requireThat(Number.isSafeInteger(frames)&&frames>0,'No decoded frames');
  const black=[];
  for(const m of stderr.matchAll(new RegExp('black_start:\\s*'+number+'\\s+black_end:\\s*'+number,'g'))) {
    black.push(interval(parseNumber(m[1]),parseNumber(m[2]),info.duration));
  }
  const freezes=paired(stderr,'freeze',info.duration);
  const silences=info.audio?paired(stderr,'silence',info.duration):[];
  const integrated=info.audio?readMetric(stderr,new RegExp('Integrated loudness:\\s*I:\\s*'+number+'\\s+LUFS')):null;
  const peak=info.audio?readMetric(stderr,new RegExp('True peak:\\s*Peak:\\s*'+number+'\\s+dBFS')):null;
  // Infinite peak is valid evidence of silence, represented explicitly in JSON.
  requireThat(!info.audio||integrated!==null&&peak!==null,'Audio metrics missing');
  const flags=[];
  if(black.some(x=>x.duration>=threshold.blackSeconds-0.05))flags.push('BLACK_INTERVAL');
  if(freezes.some(x=>x.duration>=threshold.freezeSeconds-0.05))flags.push('FREEZE_INTERVAL');
  if(silences.some(x=>x.duration>=threshold.silenceSeconds-0.05))flags.push('SILENCE_INTERVAL');
  if(requireAudio&&!info.audio)flags.push('NO_AUDIO_STREAM');
  if(info.audio&&(!finite(integrated)||integrated<-24||integrated>-12))flags.push('LOUDNESS_REVIEW');
  if(info.audio&&finite(peak)&&peak>-1)flags.push('TRUE_PEAK_REVIEW');
  return {schemaVersion:1,fullDecode:true,decodedFrames:frames,black,freezes,silences,
    audio:info.audio?{integratedLufs:finite(integrated)?integrated:null,truePeakDbfs:finite(peak)?peak:null,belowMeterFloor:!finite(peak)}:null,
    flags,status:flags.length?'review_required':'technical_pass',humanReviewRequired:true,ownerApproved:false};
}
export async function scanMediaQuality(path,info,options={}) {
  // Callers must obtain the path from verifyAsset or an explicit local CLI path.
  const args=['-nostdin','-hide_banner','-v','info','-xerror','-nostats','-progress','pipe:1',
    '-protocol_whitelist','file,pipe','-f','mov','-enable_drefs','0','-threads','1','-i',path,
    '-map','0:v:0','-filter_threads','1',
    '-vf','blackdetect=d=0.5:pix_th=0.10,freezedetect=n=-60dB:d=2',
    ...(info.audio?['-map','0:a:0','-af','silencedetect=n=-45dB:d=2.5,ebur128=peak=true:framelog=verbose']:['-an']),
    '-threads','1','-f','null','-'];
  let result;
  try {result=await exec('ffmpeg',args,{timeout:180000,maxBuffer:4*1024*1024,windowsHide:true});}
  catch {requireThat(false,'FFmpeg quality scan failed or timed out');}
  return parseScanEvidence(result.stderr,result.stdout,info,options);
}
