"""Package original character family rig, hero and metadata."""
import sys,gzip,hashlib,json,shutil
from pathlib import Path
src,dest=map(Path,sys.argv[1:3]);dest.mkdir(parents=True,exist_ok=True)
def sha(b):return hashlib.sha256(b).hexdigest()
for n in ('character-families-hero.jpg','character-metadata.json'):shutil.copyfile(src/n,dest/n)
raw=(src/'character-families.glb').read_bytes();(dest/'character-families.glb.gz').write_bytes(gzip.compress(raw,9,mtime=0))
assets=[]
for n in ('character-families-hero.jpg','character-metadata.json','character-families.glb.gz'):
 b=(dest/n).read_bytes();assets.append({'name':n,'bytes':len(b),'sha256':sha(b)})
m={'schemaVersion':1,'packId':'character-families-v1','originalAssets':True,'externalProviders':False,'humanArtApproval':False,'renderer':'Blender 4.3.2 Cycles CPU + OIDN','glbSha256':sha(raw),'glbBytes':len(raw),'assets':assets}
(dest/'manifest.json').write_text(json.dumps(m,indent=2)+'\n')
print('Family pack SHA256:',sha((dest/'manifest.json').read_bytes()))
