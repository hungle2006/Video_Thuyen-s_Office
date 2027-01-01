// Explicit opt-in local CLI: no downloads, no worker start, no server secrets.
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
import {runRhubarb} from '../src/v3/dialogue/rhubarb.js';
const [binary,sha,wav,out,fps='24']=process.argv.slice(2);
if(!binary||!sha||!wav||!out){
  console.error('Usage: node scripts/rhubarb-cues.mjs BINARY SHA256 WAV OUTPUT.json [FPS]');
  process.exitCode=1;
}else{
  try{
    const report=await runRhubarb({binary:resolve(binary),binarySha256:sha,wav:resolve(wav),fps:Number(fps)});
    await writeFile(resolve(out),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
    console.log('Mouth cues saved for human review, not verified lip sync.');
  }catch(error){console.error('Rhubarb cue generation failed: '+error.message);process.exitCode=1;}
}
