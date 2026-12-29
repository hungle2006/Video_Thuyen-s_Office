"""Package a verified, original preview for the local Office catalog."""
import json, hashlib, shutil, subprocess, sys
from pathlib import Path
from render_preview import sha, SOURCE_SHA, ART_SHA, validate_frames, tools
job,dest=map(Path,sys.argv[1:3])
validate_frames(job)
video=job/'energy-cell-preview.mp4'
metadata=json.loads(subprocess.check_output([tools()['ffprobe'],'-v','error','-count_frames','-show_streams','-show_format','-of','json',str(video)],timeout=30))
v=[s for s in metadata['streams'] if s['codec_type']=='video']
assert len(v)==1 and v[0]['codec_name']=='h264' and (v[0]['width'],v[0]['height'])==(288,512)
assert v[0]['avg_frame_rate']=='12/1' and int(v[0]['nb_read_frames'])==180
assert abs(float(metadata['format']['duration'])-15)<.05 and len(metadata['streams'])==1
receipt=json.loads((job/'motion-receipt.json').read_text())
assert receipt['packId']=='miko-luna-3d-v2' and receipt['frames']==180 and receipt['durationSeconds']==15
dest.mkdir(parents=True,exist_ok=True)
assets={}
for name in ('motion-receipt.json','energy-cell-preview.mp4'):
 p=job/name;shutil.copyfile(p,dest/name);assets[name]={'sha256':sha(p),'bytes':p.stat().st_size}
m={'schemaVersion':1,'sceneId':'energy-cell-v1','artPackSha256':ART_SHA,
   'sourceBlendSha256':SOURCE_SHA,'animatedBlendSha256':sha(job/'miko-luna-energy-cell.blend'),
   'authorScriptSha256':sha(Path(__file__).with_name('build_energy_cell.py')),
   'previewOnly':True,'externalProviders':False,'humanAnimationApproval':False,
   'assets':assets}
(dest/'manifest.json').write_text(json.dumps(m,indent=2)+'\n')
print('Animation manifest SHA256:',sha(dest/'manifest.json'))
