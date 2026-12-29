"""Package own Blender outputs into a bounded, hash-addressed preview pack."""
import sys, json, gzip, hashlib, shutil
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

source, dest = map(Path, sys.argv[1:3])
dest.mkdir(parents=True, exist_ok=True)
labels={'front':'FRONT','three-quarter':'3/4','back':'BACK','happy':'HAPPY','curious':'CURIOUS','worried':'WORRIED','surprised':'SURPRISED','determined':'DETERMINED','sad':'SAD'}
font_path='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
try:font=ImageFont.truetype(font_path, 24)
except OSError:font=ImageFont.load_default()

def sheet(keys,prefix,name,columns,cell):
    w,h=cell;rows=(len(keys)+columns-1)//columns
    im=Image.new('RGB',(w*columns,rows*(h+48)),(13,21,38));draw=ImageDraw.Draw(im)
    for i,key in enumerate(keys):
        x=i%columns*w;y=i//columns*(h+48);r=Image.open(source/f'{prefix}-{key}.jpg').convert('RGB');r.thumbnail((w-12,h-12),Image.Resampling.LANCZOS)
        im.paste(r,(x+(w-r.width)//2,y+(h-r.height)//2));draw.text((x+14,y+h+9),labels[key],font=font,fill=(238,232,227))
    im.save(dest/name,quality=88,optimize=True)

shutil.copyfile(source/'miko-luna-hero.jpg',dest/'miko-luna-hero.jpg')
sheet(['front','three-quarter','back'],'turnaround','turnaround-sheet.jpg',3,(470,390))
sheet(['happy','curious','worried','surprised','determined','sad'],'expression','expression-sheet.jpg',2,(600,420))
for n in ('rig-metadata.json','expression-presets.json'):shutil.copyfile(source/n,dest/n)
raw=(source/'miko-luna-rig.glb').read_bytes();(dest/'miko-luna-rig.glb.gz').write_bytes(gzip.compress(raw,9,mtime=0))
names=['miko-luna-hero.jpg','turnaround-sheet.jpg','expression-sheet.jpg','miko-luna-rig.glb.gz','rig-metadata.json','expression-presets.json']
meta=json.loads((source/'rig-metadata.json').read_text());assets=[]
for n in names:
    data=(dest/n).read_bytes();assets.append({'name':n,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
m={'schemaVersion':1,'packId':'miko-luna-3d-v1','style':'original cinematic 3D, family-friendly','renderer':'Blender '+meta['tool']+' Cycles CPU','originalAssets':True,'externalProviders':False,'humanArtApproval':False,'glbSha256':hashlib.sha256(raw).hexdigest(),'glbBytes':len(raw),'assets':assets}
(dest/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print('Pack SHA256:',hashlib.sha256((dest/'manifest.json').read_bytes()).hexdigest())
