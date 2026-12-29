"""Local 24-fps refinement renderer, using the exact V2 scene and official OIDN-enabled Blender.
No provider calls or automatic downloads. Resumable only for exact prepared scene and profile.
"""
import argparse,json,subprocess,shutil
from pathlib import Path
from render_preview import sha, SOURCE_SHA, ART_SHA, run
PROFILE={'width':360,'height':640,'fps':24,'frames':360,'durationSeconds':15,'samples':8,'device':'CPU','denoiser':'OIDN_RGB_ALBEDO_NORMAL'}
SCENE_ID='energy-cell-cinematic-v1'

def validate_frames(job):
    frames=job/'frames'
    names={f'frame-{i:04}.jpg' for i in range(1,361)}
    if {p.name for p in frames.iterdir()}!=names:raise SystemExit('Missing or unexpected 24 fps frames')
    for name in sorted(names):
        p=frames/name
        if p.is_symlink() or not p.is_file() or not 100<p.stat().st_size<2*1024*1024:raise SystemExit('Invalid frame: '+name)
        with p.open('rb') as f:
            if f.read(2)!=b'\xff\xd8':raise SystemExit('Invalid JPEG: '+name)
            f.seek(-2,2)
            if f.read()!=b'\xff\xd9':raise SystemExit('Incomplete JPEG: '+name)

def encode(job,ffmpeg='ffmpeg',ffprobe='ffprobe'):
    validate_frames(job);out=job/'energy-cell-preview.mp4'
    if out.exists():raise SystemExit('Preview exists; preserve prior result')
    run([ffmpeg,'-nostdin','-hide_banner','-loglevel','error','-n','-framerate','24','-start_number','1','-i',str(job/'frames'/'frame-%04d.jpg'),'-frames:v','360','-an','-c:v','libx264','-preset','medium','-crf','22','-threads','3','-pix_fmt','yuv420p','-movflags','+faststart',str(out)],300)
    data=json.loads(subprocess.check_output([ffprobe,'-v','error','-count_frames','-show_streams','-show_format','-of','json',str(out)],timeout=30))
    v=data['streams']
    if len(v)!=1 or v[0]['codec_name']!='h264' or int(v[0]['nb_read_frames'])!=360 or (v[0]['width'],v[0]['height'])!=(360,640) or v[0]['avg_frame_rate']!='24/1' or abs(float(data['format']['duration'])-15)>.05:raise SystemExit('Cinematic preview verification failed')
    run([ffmpeg,'-nostdin','-v','error','-xerror','-i',str(out),'-f','null','-'],60)
    return out

def main():
    p=argparse.ArgumentParser();p.add_argument('--source',required=True,type=Path);p.add_argument('--out',required=True,type=Path);p.add_argument('--blender',type=Path);p.add_argument('--resume',action='store_true');a=p.parse_args()
    source=a.source.resolve();job=a.out.resolve()
    if not source.is_file() or sha(source)!=SOURCE_SHA:raise SystemExit('Exact V2 source BLEND required')
    blender=str(a.blender.resolve()) if a.blender else shutil.which('blender')
    if not blender or not shutil.which('ffmpeg') or not shutil.which('ffprobe'):raise SystemExit('Install OIDN-enabled Blender and FFmpeg first')
    script=Path(__file__).with_name('build_energy_cell_cinematic.py').resolve()
    identity={'sceneId':SCENE_ID,'sourceBlendSha256':SOURCE_SHA,'artPackSha256':ART_SHA,'authorScriptSha256':sha(script),'profile':PROFILE}
    plan=job/'render-plan.json';prepared=job/'prepared-receipt.json';scene=job/'miko-luna-energy-cell.blend'
    if a.resume:
        if not plan.is_file() or json.loads(plan.read_text())!=identity or not prepared.is_file() or not scene.is_file() or json.loads(prepared.read_text()).get('animatedBlendSha256')!=sha(scene):raise SystemExit('Exact render plan/prepared scene required for resume')
    else:
        job.mkdir(parents=True,exist_ok=False);plan.write_text(json.dumps(identity,indent=2))
        run([blender,'-b',str(source),'-t','8','--disable-autoexec','--python',str(script),'--',str(job),'--prepare-only'],180)
        prepared.write_text(json.dumps({'animatedBlendSha256':sha(scene)}))
    run([blender,'-b',str(scene),'-t','8','--disable-autoexec','--python-expr','import bpy; s=bpy.context.scene; s.render.use_overwrite=False; bpy.ops.render.render(animation=True)'],3600)
    receipt=json.loads((job/'motion-receipt.json').read_text())
    if receipt.get('engine')!='Blender Cycles CPU + OIDN' or receipt.get('frames')!=360:raise SystemExit('Expected cinematic scene receipt')
    out=encode(job);print(json.dumps({'file':str(out),'sha256':sha(out),'bytes':out.stat().st_size,**identity}))
if __name__=='__main__':main()
