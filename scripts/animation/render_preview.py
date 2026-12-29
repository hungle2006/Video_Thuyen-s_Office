"""Run the authored, bounded, local V2 scene on an owner-selected computer.
Requires Blender 4.3+, FFmpeg and FFprobe on PATH. No downloads, providers, scripts from users,
or arbitrary commands executed. Use the exact editable V2 Blender file previously delivered.
"""
import argparse, hashlib, json, shutil, subprocess
from pathlib import Path
SOURCE_SHA='0c46d4614e951457986e8f9c48201fd49df357f22f1298cb10c2ec2868e3f59d'
ART_SHA='a0a90080b0e8c6fe520b1b7e8f4b367196685285a0a42415e8892b262848ef5c'
FRAME_COUNT=180
PROFILE={'width':288,'height':512,'fps':12,'durationSeconds':15,'samples':6,'device':'CPU'}

def sha(p):
    h=hashlib.sha256()
    with p.open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
    return h.hexdigest()

def run(argv, timeout):
    subprocess.run(argv,check=True,timeout=timeout)

def tools():
    result={x:shutil.which(x) for x in ('blender','ffmpeg','ffprobe')}
    if not all(result.values()):raise SystemExit('Blender, FFmpeg and FFprobe must be installed')
    return result

def validate_frames(job):
    frames=job/'frames'
    actual={p.name for p in frames.iterdir() if p.is_file()}
    expected={f'frame-{i:04}.jpg' for i in range(1,FRAME_COUNT+1)}
    if actual!=expected:raise SystemExit('Missing or unexpected frames; resume the same job')
    for name in sorted(expected):
        p=frames/name
        if p.is_symlink() or not 100<p.stat().st_size<2*1024*1024:raise SystemExit('Invalid frame: '+name)
        with p.open('rb') as f:
            if f.read(2)!=b'\xff\xd8':raise SystemExit('Invalid JPEG: '+name)
            f.seek(-2,2)
            if f.read()!=b'\xff\xd9':raise SystemExit('Incomplete JPEG: '+name)

def encode(ffmpeg,ffprobe,job):
    validate_frames(job)
    out=job/'energy-cell-preview.mp4'
    if out.exists():raise SystemExit('Preview already exists; do not overwrite an existing receipt')
    run([ffmpeg,'-nostdin','-hide_banner','-loglevel','error','-n','-framerate','12','-start_number','1','-i',
         str(job/'frames'/'frame-%04d.jpg'),'-frames:v','180','-vf','hqdn3d=5:4:3:2,nlmeans=s=9:p=7:r=13',
         '-an','-c:v','libx264','-preset','medium','-crf','24','-threads','3','-pix_fmt','yuv420p','-movflags','+faststart',str(out)],300)
    probe=json.loads(subprocess.check_output([ffprobe,'-v','error','-count_frames','-show_streams','-show_format','-of','json',str(out)],timeout=30))
    v=[s for s in probe['streams'] if s['codec_type']=='video']
    a=[s for s in probe['streams'] if s['codec_type']=='audio']
    if len(v)!=1 or a or int(v[0]['nb_read_frames'])!=180 or (v[0]['width'],v[0]['height'])!=(288,512) or v[0]['avg_frame_rate']!='12/1' or abs(float(probe['format']['duration'])-15)>.05:
        raise SystemExit('Preview verification failed')
    run([ffmpeg,'-nostdin','-v','error','-xerror','-i',str(out),'-f','null','-'],60)
    return out

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--source',required=True,type=Path);ap.add_argument('--out',required=True,type=Path);ap.add_argument('--resume',action='store_true');a=ap.parse_args()
    source=a.source.resolve();job=a.out.resolve()
    if not source.is_file() or sha(source)!=SOURCE_SHA:raise SystemExit('Exact approved V2 source .blend hash required')
    binaries=tools();script=Path(__file__).with_name('build_energy_cell.py').resolve()
    identity={'sceneId':'energy-cell-v1','artPackSha256':ART_SHA,'sourceBlendSha256':SOURCE_SHA,'authorScriptSha256':sha(script),'profile':PROFILE}
    receipt=job/'render-plan.json'
    prepared=job/'prepared-receipt.json'
    if a.resume:
        if not receipt.is_file() or json.loads(receipt.read_text())!=identity or not (job/'miko-luna-energy-cell.blend').is_file() or not prepared.is_file():raise SystemExit('Render plan mismatch; use a new job directory')
        if json.loads(prepared.read_text()).get('animatedBlendSha256')!=sha(job/'miko-luna-energy-cell.blend'):raise SystemExit('Prepared scene hash mismatch')
    else:
        job.mkdir(parents=True,exist_ok=False)
        receipt.write_text(json.dumps(identity,indent=2))
        run([binaries['blender'],'-b',str(source),'-t','6','--disable-autoexec','--python',str(script),'--',str(job),'--prepare-only'],120)
        prepared.write_text(json.dumps({'animatedBlendSha256':sha(job/'miko-luna-energy-cell.blend')},indent=2))
    # A valid exact prior render may be resumed; invalid/incomplete frames fail closed at encode.
    run([binaries['blender'],'-b',str(job/'miko-luna-energy-cell.blend'),'-t','6','--disable-autoexec','--python-expr',
         'import bpy; s=bpy.context.scene; s.render.use_overwrite=False; bpy.ops.render.render(animation=True)'],1800)
    out=encode(binaries['ffmpeg'],binaries['ffprobe'],job)
    print(json.dumps({'file':str(out),'sha256':sha(out),'bytes':out.stat().st_size,**identity}))

if __name__=='__main__':main()
