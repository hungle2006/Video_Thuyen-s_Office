"""Seal the verified original cinematic preview and its motion evidence."""
import json,shutil,subprocess,sys
from pathlib import Path
from render_preview import sha,SOURCE_SHA,ART_SHA
from render_cinematic import validate_frames,SCENE_ID
job,dest=map(Path,sys.argv[1:3]);validate_frames(job)
video=job/'energy-cell-preview.mp4'
m=json.loads(subprocess.check_output(['ffprobe','-v','error','-count_frames','-show_streams','-show_format','-of','json',str(video)],timeout=30));v=m['streams']
assert len(v)==1 and v[0]['codec_name']=='h264' and (v[0]['width'],v[0]['height'])==(360,640) and v[0]['avg_frame_rate']=='24/1' and int(v[0]['nb_read_frames'])==360 and abs(float(m['format']['duration'])-15)<.05
r=json.loads((job/'motion-receipt.json').read_text());assert r['nativeFrames'] and r['frames']==360 and r['denoising']=='RGB_ALBEDO_NORMAL'
dest.mkdir(parents=True,exist_ok=True);assets={}
for name in ('motion-receipt.json','energy-cell-preview.mp4'):
 p=job/name;shutil.copyfile(p,dest/name);assets[name]={'sha256':sha(p),'bytes':p.stat().st_size}
m={'schemaVersion':1,'sceneId':SCENE_ID,'artPackSha256':ART_SHA,'sourceBlendSha256':SOURCE_SHA,'animatedBlendSha256':sha(job/'miko-luna-energy-cell.blend'),'authorScriptSha256':sha(Path(__file__).with_name('build_energy_cell_cinematic.py')),'previewOnly':True,'externalProviders':False,'humanAnimationApproval':False,'assets':assets}
(dest/'manifest.json').write_text(json.dumps(m,indent=2)+'\n');print('Cinematic manifest SHA256:',sha(dest/'manifest.json'))
