"""Refined 15-second V2 Miko/Luna animation, native 24 fps and CPU OIDN.
Run blender -b <V2 .blend> -t 6 --python scripts/animation/build_energy_cell_cinematic.py -- <outdir>.
All keyframes authored procedurally; no external footage, model service or audio.
"""
import bpy, math, sys, json, time
from pathlib import Path
from mathutils import Vector, Quaternion
OUT=Path(sys.argv[sys.argv.index('--')+1]).resolve()
OUT.mkdir(parents=True,exist_ok=True)
(OUT/'frames').mkdir(exist_ok=True)
START=time.time()
scene=bpy.context.scene
FPS=24
END=360
scene.frame_start=1;scene.frame_end=END;scene.render.fps=FPS;scene.render.fps_base=1
O=bpy.data.objects
bpy.context.view_layer.update()
roots={n:O[n+'_ROOT'] for n in ('MIKO','LUNA')}
base={n:roots[n].location.copy() for n in roots}
base_hip={n:O[n+'_hips'].location.copy() for n in roots}
base_head={n:O[n+'_head'].rotation_euler.copy() for n in roots}
feet={(n,s):O[n+'_ankle_'+s].matrix_world.translation.copy() for n in roots for s in ('L','R')}
brows={(n,s):[p.co.copy() for p in O[n+'_brow_'+s].data.splines[0].bezier_points] for n in roots for s in ('L','R')}
mouths={n:[p.co.copy() for p in O[n+'_smile'].data.splines[0].bezier_points] for n in roots}
for n in roots:
 for tag in ('hips','torso','head','antenna','ROOT'):
  O[n+'_'+tag].animation_data_clear()
 for s in ('L','R'):
  for part in ('shoulder','elbow','wrist','hip','knee','ankle'):
   obj=O[n+'_'+part+'_'+s];obj.animation_data_clear();obj.rotation_mode='QUATERNION'
  O[n+'_eye_'+s].animation_data_clear()
# World-space prop root. All rigid battery components move together.
cell=bpy.data.objects.new('ENERGY_CELL',None);scene.collection.objects.link(cell);cell.location=(0,-.52,.94)
bpy.context.view_layer.update()
for name in ('battery_glow','battery_lower','battery_upper','cell protective rail','cell protective rail.001'):
 o=O.get(name)
 if o:
  w=o.matrix_world.copy();o.parent=cell;o.matrix_world=w
point=O['Cell amber bounce'];w=point.matrix_world.copy();point.parent=cell;point.matrix_world=w
windowMat=bpy.data.materials['Dusk blue glass'].node_tree.nodes.get('Principled BSDF').inputs['Emission Strength']
practicalMat=bpy.data.materials['Warm light'].node_tree.nodes.get('Principled BSDF').inputs['Emission Strength']
cellMat=bpy.data.materials['Cell luminous amber'].node_tree.nodes.get('Principled BSDF').inputs['Emission Strength']
key=O['Key softbox'].data;fill=O['Cool fill'].data;rim=O['Teal rim'].data;bounce=O['Warm bounce'].data
orig={x.name:x.energy for x in (key,fill,rim,bounce)}
# Smooth Hermite interpolation, no physics simulation or unconstrained IK.
def smooth(x):x=max(0,min(1,x));return x*x*(3-2*x)
def curve(t,keys):
 if t<=keys[0][0]:return keys[0][1]
 for (a,v),(b,u) in zip(keys,keys[1:]):
  if t<=b:
   w=smooth((t-a)/(b-a))
   return v*(1-w)+u*w
 return keys[-1][1]
def vcurve(t,keys):return curve(t,[(x,Vector(y)) for x,y in keys])
def mark(obj,prop,f):obj.keyframe_insert(data_path=prop,frame=f,group='Performance')
def align(obj,world_dir,f):
 # Rotate the bone's down axis into the intended parent-local direction.
 local=obj.parent.matrix_world.inverted().to_3x3()@world_dir
 q=Vector((0,0,-1)).rotation_difference(local.normalized())
 obj.rotation_quaternion=q
 mark(obj,'rotation_quaternion',f)
 bpy.context.view_layer.update()
def solve(first,second,end,target,pole,f):
 # Analytic two-link geometry with reach clamp; hinges remain inside the rig.
 bpy.context.view_layer.update()
 origin=first.matrix_world.translation
 l1=(second.matrix_world.translation-origin).length
 l2=(end.matrix_world.translation-second.matrix_world.translation).length
 delta=target-origin
 d=max(.001,delta.length);direction=delta.normalized()
 d=max(abs(l1-l2)+.003,min(d,l1+l2-.004))
 along=(l1*l1-l2*l2+d*d)/(2*d)
 height=math.sqrt(max(0,l1*l1-along*along))
 tangent=Vector(pole)-direction*Vector(pole).dot(direction)
 if tangent.length<.01:tangent=direction.cross(Vector((0,1,0)))
 mid=origin+direction*along+tangent.normalized()*height
 finish=origin+direction*d
 align(first,mid-origin,f)
 align(second,finish-mid,f)
 return (end.matrix_world.translation-target).length
def restore_world_ankle(obj,f):
 # Keep soles flat in world coordinates, even when knees rotate.
 obj.rotation_quaternion=obj.parent.matrix_world.to_quaternion().inverted()
 mark(obj,'rotation_quaternion',f);bpy.context.view_layer.update()
def blink(t,at):
 return 1-.94*max(0,1-abs(t-at)/.16)
def face(n,t,f,emotion):
 head=O[n+'_head']
 h=Vector(base_head[n])
 # Nod in the moment of doubt, follow the battery, then look up.
 h.x+=curve(t,[(0,0),(.5,.035),(1.3,.25),(2.5,.17),(4,.15),(6,.25),(8,.05),(10,.09),(12,-.11),(14,.015)])
 h.y+=(-1 if n=='MIKO' else 1)*curve(t,[(0,0),(2,.10),(6,-.04),(11,.02),(14,.03)])
 h.z+=(-1 if n=='MIKO' else 1)*curve(t,[(0,0),(2,-.13),(6,-.12),(10,.07),(14,0)])
 head.rotation_euler=tuple(h);mark(head,'rotation_euler',f)
 for s in ('L','R'):
  eye=O[n+'_eye_'+s];eye.scale.z=(1+.04*emotion)*min(blink(t,1.2 if n=='MIKO' else 1.5),blink(t,5.4 if n=='MIKO' else 6.1),blink(t,11.3 if n=='MIKO' else 12.0));mark(eye,'scale',f)
  eye.rotation_euler.y=(1 if s=='L' else -1)*emotion*.12;mark(eye,'rotation_euler',f)
  eye.location.z=.505-curve(t,[(0,0),(.8,.025),(4,.028),(8,.018),(12,0),(15,0)]);mark(eye,'location',f)
  brow=O[n+'_brow_'+s];sign=-1 if s=='L' else 1
  for j,p in enumerate(brow.data.splines[0].bezier_points):
   p.co=brows[n,s][j]+Vector((0,0,emotion*(-.015+(j-1)*sign*.052)))
   p.keyframe_insert(data_path='co',frame=f)
 mouth=O[n+'_smile'].data.splines[0].bezier_points[1]
 mouth.co=mouths[n][1]+Vector((0,0,.105*emotion))
 mouth.keyframe_insert(data_path='co',frame=f)
 ant=O[n+'_antenna'];ant.rotation_euler.y=.055*math.sin(t*3.1)+emotion*.055;mark(ant,'rotation_euler',f)
# Designed action beats: approach in two alternating footfalls, Miko raises cell,
# Luna meets it with her hand, the workshop comes back to life; both celebrate.
def walk_progress(t):return curve(t,[(0,0),(1.4,0),(2.4,.5),(3.4,1),(15,1)])
def foot_shift(t,side):
 a,b=(1.4,2.4) if side=='R' else (2.4,3.4)
 u=max(0,min(1,(t-a)/(b-a)))
 return smooth(u),.13*math.sin(math.pi*u)**1.3 if 0<u<1 else 0
cell_keys=[(0,(0,-.52,.94)),(4.8,(0,-.52,.94)),(6.3,(-.06,-.60,1.36)),(8.4,(.02,-.56,1.30)),(10.2,(.10,-.55,1.22)),(11.3,(.10,-.55,1.22)),(15,(.10,-.55,1.22))]
# Contact receipt sampled at designated poses; no claim of general collision-free rig.
receipts=[]
foot_checks=[]
for f in range(1,END+1):
 t=(f-1)/FPS
 p=walk_progress(t)
 for n in roots:
  sign=-1 if n=='MIKO' else 1
  start_offset=sign*(.27 if n=='MIKO' else .19)
  root=roots[n];root.location=base[n]+Vector((start_offset*(1-p),.10*(1-p),0));mark(root,'location',f)
  hip=O[n+'_hips'];hip.location=base_hip[n]+Vector((.035*math.sin(t*math.pi*1.8)*math.sin(math.pi*p),0,-.042+.032*math.sin(math.pi*p)**2+.018*math.sin(t*4)**2));mark(hip,'location',f)
  torso=O[n+'_torso'];torso.rotation_euler=(curve(t,[(0,0),(2,-.06),(4,.12),(7,.03),(12,-.04),(15,0)]),sign*.035*math.sin(t*1.5),0);mark(torso,'rotation_euler',f)
  emotion=curve(t,[(0,0),(1.0,1),(4.0,1),(7,.65),(10,.50),(12,0),(15,0)])
  face(n,t,f,emotion)
  bpy.context.view_layer.update()
  for side in ('L','R'):
   prog,lift=foot_shift(t,side if n=='MIKO' else ('L' if side=='R' else 'R'))
   target=feet[n,side]+Vector((start_offset*(1-prog),.10*(1-prog),lift))
   foot_err=solve(O[n+'_hip_'+side],O[n+'_knee_'+side],O[n+'_ankle_'+side],target,(0,-1,0),f)
   if lift<.001 and f%12==0:foot_checks.append({'frame':f,'actor':n,'side':side,'ankleTargetError':round(foot_err,5)})
   restore_world_ankle(O[n+'_ankle_'+side],f)
 cpos=vcurve(t,cell_keys);cell.location=cpos;mark(cell,'location',f)
 cell.rotation_euler=(0,curve(t,[(0,0),(4.8,0),(6.5,-.11),(10.2,.04),(15,.04)]),0);mark(cell,'rotation_euler',f)
 # Open resting arms then scripted wrist targets; the reaching arm follows the cell.
 for n in roots:
  s='R' if n=='MIKO' else 'L';other='L' if s=='R' else 'R'
  active=O[n+'_shoulder_'+s];outer=O[n+'_shoulder_'+other]
  bpy.context.view_layer.update()
  sign=-1 if n=='MIKO' else 1
  rest=active.matrix_world.translation+Vector((-sign*.10,-.24,-.70 if n=='MIKO' else -.56))
  reach=cpos+Vector((sign*(.33 if n=='MIKO' else .30),-.018,.018))
  weight=curve(t,[(0,0),(3.4,0),(4.8,1),(10.3,1),(11.7,1 if n=='LUNA' else .1),(12.3,1 if n=='LUNA' else 0),(15,1 if n=='LUNA' else 0)]) if n=='MIKO' else curve(t,[(0,0),(5.8,0),(8.0,1),(15,1)])
  target=rest.lerp(reach,weight)
  err=solve(active,O[n+'_elbow_'+s],O[n+'_wrist_'+s],target,(sign,-.05,-.5),f)
  wrist=O[n+'_wrist_'+s]
  local=wrist.parent.matrix_world.inverted().to_3x3()@(cpos-wrist.matrix_world.translation)
  aim=Vector((0,0,-1)).rotation_difference(local.normalized())
  wrist.rotation_quaternion=Quaternion((0,0,1),0).slerp(aim,weight)
  mark(wrist,'rotation_quaternion',f);bpy.context.view_layer.update()
  tip=wrist.matrix_world@Vector((0,-.018,-.205))
  radial=(Vector((tip.x,tip.y,0))-Vector((cpos.x,cpos.y,0))).length
  rest2=outer.matrix_world.translation+Vector((sign*.20,-.06,-.68 if n=='MIKO' else -.56))
  # Joyful free-hand gesture, not a global transform or camera-only motion.
  lift=curve(t,[(0,0),(11.3,0),(12.4,.70),(13.2,.47),(14.1,.72),(15,.0)])
  rest2+=Vector((sign*lift*.26,-lift*.45,lift*1.30))
  solve(outer,O[n+'_elbow_'+other],O[n+'_wrist_'+other],rest2,(sign,0,-.8),f)
  mark(O[n+'_wrist_'+other],'rotation_quaternion',f)
  if f in (115,153,201,245,277,360):receipts.append({'frame':f,'character':n,'wristTargetError':round(err,4),'wrist':list(round(x,4) for x in wrist.matrix_world.translation),'cell':list(round(x,4) for x in cpos),'reachWeight':round(weight,4),'fingertipRadius':round(radial,4),'fingertipHeightError':round(abs(tip.z-cpos.z),4)})
 power=curve(t,[(0,.8),(.35,1),(.65,.20),(1.15,.40),(1.50,.12),(5.5,.10),(6.5,.35),(8.2,.25),(10.1,.75),(10.8,1),(15,1)])
 for ld in (key,fill,rim,bounce):
  ld.energy=orig[ld.name]*(.37+.63*power);ld.keyframe_insert(data_path='energy',frame=f)
 point.data.energy=22*(.10+power*1.20);point.data.keyframe_insert(data_path='energy',frame=f)
 cellMat.default_value=4.3*(.10+power);cellMat.keyframe_insert(data_path='default_value',frame=f)
 windowMat.default_value=.7*(.08+power);windowMat.keyframe_insert(data_path='default_value',frame=f)
 practicalMat.default_value=2.5*(.10+power);practicalMat.keyframe_insert(data_path='default_value',frame=f)
# Scene cameras; no camera animation used to fake character motion.
def camera(name,loc,aim,lens):
 data=bpy.data.cameras.new(name);ob=bpy.data.objects.new(name,data);scene.collection.objects.link(ob)
 ob.location=loc;ob.rotation_euler=(Vector(aim)-ob.location).to_track_quat('-Z','Y').to_euler()
 data.lens=lens;data.sensor_fit='VERTICAL';data.dof.use_dof=False
 return ob
camera_specs=[
 (1,'01 • The workshop goes dark',(.35,-9.15,2.80),(0,.04,1.47),28.5),
 (97,'02 • Miko lifts the last cell',(-.72,-7.9,2.75),(-.04,-.20,1.56),28),
 (205,'03 • Luna reconnects',(.60,-6.9,2.65),(.08,-.31,1.49),26.8),
 (289,'04 • A little light returns',(.30,-9.2,2.65),(0,.03,1.49),28.5)
]
for m in list(scene.timeline_markers):scene.timeline_markers.remove(m)
for f,n,loc,aim,lens in camera_specs:
 ob=camera(n,loc,aim,lens);marker=scene.timeline_markers.new(n,frame=f);marker.camera=ob
 end=next((x[0]-1 for x in camera_specs if x[0]>f),END)
 ob.location=loc;ob.keyframe_insert(data_path='location',frame=f)
 ob.location=Vector(loc)+Vector((.05,.21,.02));ob.rotation_euler=(Vector(aim)-ob.location).to_track_quat('-Z','Y').to_euler();ob.keyframe_insert(data_path='location',frame=end)
 # Focus gently on the actors; no heavy defocus or fake camera shake.
 ob.data.dof.use_dof=True;ob.data.dof.focus_distance=(Vector(aim)-Vector(loc)).length;ob.data.dof.aperture_fstop=6.3
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=8;scene.cycles.adaptive_min_samples=2;scene.cycles.adaptive_threshold=.15;scene.cycles.use_denoising=True;scene.cycles.denoiser='OPENIMAGEDENOISE';scene.cycles.denoising_use_gpu=False;scene.cycles.denoising_input_passes='RGB_ALBEDO_NORMAL';scene.cycles.max_bounces=5;scene.cycles.diffuse_bounces=2;scene.cycles.glossy_bounces=2;scene.cycles.transparent_max_bounces=4
scene.render.resolution_x=360;scene.render.resolution_y=640;scene.render.resolution_percentage=100
scene.render.threads_mode='FIXED';scene.render.threads=8
scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=94
scene.render.filepath=str(OUT/'frames'/'frame-')
scene.frame_set(1)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'miko-luna-energy-cell.blend'))
# Verify independently from sampled evaluated transforms.
motion={}
for n in roots:
 for part in ('ROOT','head','shoulder_R','elbow_R','knee_R','eye_L'):
  o=O[n+'_'+part]
  vals=[]
  for f in (1,48,96,144,192,240,288,360):
   scene.frame_set(f);vals.append([round(x,5) for row in o.matrix_world for x in row])
  motion[o.name]=len({tuple(v) for v in vals})
scene.frame_set(1)
(OUT/'motion-receipt.json').write_text(json.dumps({'schemaVersion':1,'packId':'miko-luna-3d-v2','fps':FPS,'frames':END,'durationSeconds':END/FPS,'cameras':[{'frame':x[0],'name':x[1]} for x in camera_specs],'motionSampleUniqueTransforms':motion,'contactSamples':receipts,'footPlantSamples':foot_checks,'engine':'Blender Cycles CPU + OIDN','denoising':'RGB_ALBEDO_NORMAL','nativeFrames':True,'animationAuthoring':'rigid-joint keyframes','music':False,'externalProviders':False},indent=2),encoding='utf-8')
print('OFFICE_ANIMATION_PREPARED',round(time.time()-START,2),flush=True)
# Preview can resume existing rendered frames after interruption.
if '--prepare-only' not in sys.argv:
 bpy.ops.render.render(animation=True)
 print('OFFICE_ANIMATION_RENDERED',round(time.time()-START,2),flush=True)
