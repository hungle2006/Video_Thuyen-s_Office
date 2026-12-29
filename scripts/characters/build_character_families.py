"""Original articulated animal, fruit and household-object characters.
Blender 4.3+ CPU, no external assets, providers or audio.
"""
import bpy, math, sys, json
from pathlib import Path
from mathutils import Vector
OUT=Path(sys.argv[sys.argv.index('--')+1]).resolve();OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def material(n,c,metal=0,rough=.36,emit=0,noise=False):
 m=bpy.data.materials.new(n);m.use_nodes=True;m.diffuse_color=(*c,1)
 b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=(*c,1);b.inputs['Metallic'].default_value=metal;b.inputs['Roughness'].default_value=rough
 if emit:b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=emit
 if noise:
  nt=m.node_tree;n=nt.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=35;n.inputs['Detail'].default_value=2
  bump=nt.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.16;bump.inputs['Distance'].default_value=.025;nt.links.new(n.outputs['Fac'],bump.inputs['Height']);nt.links.new(bump.outputs['Normal'],b.inputs['Normal'])
 return m
white=material('Goose | warm ivory',(.86,.81,.70),0,.42)
feather=material('Goose | cream wings',(.90,.88,.79),0,.46)
orange=material('Goose | amber beak and feet',(.98,.28,.035),0,.36)
black=material('Eyes | dark pupil',(.008,.012,.016),.01,.24)
eyeWhite=material('Eyes | ivory sclera',(.96,.94,.82),0,.24)
brown=material('Eyes | chestnut iris',(.21,.09,.04),0,.2)
teal=material('Fabric | faded jade',(.065,.31,.25),0,.55)
red=material('Apple | red wax',(.77,.055,.025),.04,.30,noise=True)
pink=material('Apple | warm blush',(.97,.21,.16),0,.38)
leaf=material('Leaf | green',(.14,.34,.035),0,.52)
stem=material('Stem | brown',(.16,.075,.025),0,.62)
cup=material('Cup | pale mint ceramic',(.24,.63,.54),.05,.22)
gold=material('Cup | brass rim',(.85,.48,.11),.6,.28)
coffee=material('Cup | dark cocoa',(.105,.044,.019),0,.23)
cream=material('Gloves | warm cream',(.78,.69,.51),0,.45)
navy=material('Shoes | midnight blue',(.035,.07,.11),.10,.40)
wood=material('Market | terracotta stone',(.25,.12,.058),0,.63)
floor=material('Market | deep blue floor',(.065,.12,.16),.12,.51)
wall=material('Market | olive wall',(.085,.16,.14),0,.65)
def setmat(o,m):
 o.data.materials.append(m)
 if o.type=='MESH':
  for f in o.data.polygons:f.use_smooth=True
 return o
def parent(o,p):
 if p:o.parent=p
 return o
def pivot(n,loc,p=None):
 o=bpy.data.objects.new(n,None);bpy.context.collection.objects.link(o);o.empty_display_type='PLAIN_AXES';o.empty_display_size=.11;o.location=loc;return parent(o,p)
def sphere(n,loc,sc,m,p=None,seg=32):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=20);o=bpy.context.object;o.name=n;o.location=loc;o.scale=sc;setmat(o,m);return parent(o,p)
def cube(n,loc,dim,m,p=None,r=.04):
 bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.name=n;o.dimensions=dim;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);b=o.modifiers.new('Soft edges','BEVEL');b.width=r;b.segments=5;o.modifiers.new('Normals','WEIGHTED_NORMAL');setmat(o,m);o.location=loc;return parent(o,p)
def tube(n,pts,r,m,p=None):
 c=bpy.data.curves.new(n,'CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=4;sp=c.splines.new('BEZIER');sp.bezier_points.add(len(pts)-1)
 for q,pt in zip(sp.bezier_points,pts):q.co=pt;q.handle_left_type='AUTO';q.handle_right_type='AUTO'
 o=bpy.data.objects.new(n,c);bpy.context.collection.objects.link(o);c.materials.append(m);return parent(o,p)
def torus(n,loc,major,minor,m,p=None,rot=(0,0,0)):
 bpy.ops.mesh.primitive_torus_add(major_segments=48,minor_segments=12,location=(0,0,0),major_radius=major,minor_radius=minor);o=bpy.context.object;o.name=n;o.location=loc;o.rotation_euler=rot;setmat(o,m);return parent(o,p)
def eye(n,loc,sc,p):
 o=pivot(n,loc,p);sphere(n+'_sclera',(0,0,0),sc,eyeWhite,o)
 sphere(n+'_iris',(0,-sc[1]*.84,.006),(sc[0]*.61,sc[1]*.42,sc[2]*.71),brown,o)
 sphere(n+'_pupil',(0,-sc[1]*1.12,.006),(sc[0]*.34,sc[1]*.23,sc[2]*.43),black,o)
 sphere(n+'_highlight',(-sc[0]*.19,-sc[1]*1.31,sc[2]*.28),(.025,.012,.025),eyeWhite,o)
 return o
def common_limbs(n,body,hips,s,armColor,legColor,armHeight,span,legLen=.32,web=False):
 for i in (-1,1):
  side='L' if i<0 else 'R';sh=pivot(n+'_shoulder_'+side,(i*span,0,armHeight),body)
  sphere(n+'_upper_arm_'+side,(0,0,-.13*s),(.11*s,.12*s,.19*s),armColor,sh)
  el=pivot(n+'_elbow_'+side,(0,0,-.28*s),sh);sphere(n+'_forearm_'+side,(0,0,-.12*s),(.11*s,.12*s,.17*s),armColor,el)
  wr=pivot(n+'_wrist_'+side,(0,0,-.25*s),el);sphere(n+'_hand_'+side,(0,0,-.065*s),(.11*s,.10*s,.11*s),cream if not web else armColor,wr)
  for j in (-1,0,1):sphere(n+'_finger_'+side+str(j),(j*.07*s,-.025*s,-.13*s),(.042*s,.055*s,.075*s),cream if not web else armColor,wr)
  sh.rotation_euler.y=-i*.34;el.rotation_euler.x=-.44
  hp=pivot(n+'_hip_'+side,(i*.22*s,0,0),hips);sphere(n+'_thigh_'+side,(0,0,-legLen*.24),(.10*s,.10*s,legLen*.30),legColor,hp)
  kn=pivot(n+'_knee_'+side,(0,0,-legLen*.48),hp);sphere(n+'_shin_'+side,(0,0,-legLen*.25),(.085*s,.085*s,legLen*.29),legColor,kn)
  an=pivot(n+'_ankle_'+side,(0,0,-legLen*.52),kn)
  if web:
   sphere(n+'_webfoot_'+side,(0,-.14*s,-.025*s),(.19*s,.23*s,.065*s),orange,an)
   for j in (-1,0,1):sphere(n+'_toe_'+side+str(j),(j*.10*s,-.24*s,-.03*s),(.072*s,.11*s,.05*s),orange,an)
  else:cube(n+'_shoe_'+side,(0,-.08*s,-.035*s),(.31*s,.40*s,.13*s),navy,an,.06*s)
def face(n,p,width,z,y,sc):
 for i in (-1,1):
  side='L' if i<0 else 'R';eye(n+'_eye_'+side,(i*width,y,z),sc,p)
  tube(n+'_brow_'+side,[(i*width-sc[0],y-.01,z+sc[2]+.07),(i*width,y-.02,z+sc[2]+.10),(i*width+sc[0],y-.01,z+sc[2]+.06)],.018,black,p)
 jaw=pivot(n+'_jaw',(0,y-.005,z-.28),p)
 tube(n+'_mouth',[(-.11,0,.015),(0,-.015,-.035),(.11,0,.015)],.019,black,jaw)
 return jaw
# Gạo — goose with a curved neck, layered feathers, poseable wings and a beak/jaw.
n='GOOSE';g=pivot(n+'_ROOT',(-1.37,.20,0));hips=pivot(n+'_hips',(0,0,.45),g);body=pivot(n+'_torso',(0,0,0),hips)
sphere(n+'_body',(0,.02,.44),(.57,.46,.57),white,body)
sphere(n+'_tail',(0,.36,.37),(.25,.31,.19),feather,body)
tube(n+'_neck',[(0,.09,.72),(0,.02,1.05),(0,-.13,1.23),(0,-.11,1.56)],.18,white,body)
head=pivot(n+'_head',(0,-.11,1.56),body);sphere(n+'_head_shell',(0,0,.16),(.36,.33,.34),white,head)
for i in (-1,1):
 side='L' if i<0 else 'R';eye(n+'_eye_'+side,(i*.15,-.27,.20),(.115,.055,.14),head)
 tube(n+'_brow_'+side,[(i*.15-.09,-.28,.38),(i*.15,-.31,.40),(i*.15+.09,-.28,.37)],.018,brown,head)
sphere(n+'_upper_beak',(0,-.39,.035),(.143,.27,.086),orange,head)
jaw=pivot(n+'_jaw',(0,-.31,-.04),head);sphere(n+'_lower_beak',(0,-.13,-.02),(.133,.21,.055),orange,jaw);jaw.rotation_euler.x=.13
for i in (-1,1):sphere(n+'_nostril_'+str(i),(i*.067,-.49,.089),(.022,.018,.012),brown,head)
for j in (-1,0,1):sphere(n+'_head_plume_'+str(j),(j*.075,.025,.44),(.07,.09,.15),feather,head)
common_limbs(n,body,hips,1,white,orange,.53,.45,.36,True)
for i in (-1,1):
 side='L' if i<0 else 'R';sh=bpy.data.objects[n+'_shoulder_'+side]
 for j in range(3):sphere(n+'_wing_feather_'+side+str(j),(i*.085,.025,-.10-j*.09),(.14,.085,.15),feather,sh)
# Tiny jade scarf distinguishes the original goose.
torus(n+'_scarf',(0,-.04,1.10),.23,.061,teal,body)
t=sphere(n+'_scarf_knot',(.17,-.21,1.06),(.12,.075,.10),teal,body);sphere(n+'_scarf_tail',(.20,-.21,.87),(.07,.075,.19),teal,body)
g.rotation_euler.z=-.08
# Táo Nhỏ — red apple with visible fruit silhouette, poseable arm and face.
n='APPLE';g=pivot(n+'_ROOT',(0,-.12,0));hips=pivot(n+'_hips',(0,0,.43),g);body=pivot(n+'_torso',(0,0,0),hips);head=pivot(n+'_head',(0,0,.55),body)
# Parametric five-lobe apple with depressed stem and bottom.
verts=[];faces=[];R=36;S=64
for i in range(R+1):
 th=math.pi*i/R
 for j in range(S):
  ph=2*math.pi*j/S
  rad=.63*math.sin(th)*(1+.055*math.cos(5*ph)*math.sin(th)**2)*(1+.12*math.cos(th))
  z=.63*math.cos(th)-.15*math.exp(-((th)/.34)**2)+.055*math.exp(-((th-math.pi)/.29)**2)
  verts.append((rad*math.cos(ph),rad*math.sin(ph),z))
for i in range(R):
 for j in range(S):a=i*S+j;b=i*S+(j+1)%S;faces.append((a,b,b+S,a+S))
mesh=bpy.data.meshes.new('APPLE lobed shell');mesh.from_pydata(verts,[],faces);mesh.update();ob=bpy.data.objects.new(n+'_shell',mesh);bpy.context.collection.objects.link(ob);setmat(ob,red);parent(ob,head)
tube(n+'_stem',[(0,.03,.48),(.035,.04,.65),(.12,.07,.75)],.046,stem,head)
l=sphere(n+'_leaf',(.24,.02,.67),(.19,.035,.079),leaf,head);l.rotation_euler.y=-.42
for i in (-1,1):
 side='L' if i<0 else 'R';eye(n+'_eye_'+side,(i*.212,-.635,.12),(.135,.062,.165),head);tube(n+'_brow_'+side,[(i*.212-.105,-.61,.35),(i*.212,-.625,.37),(i*.212+.105,-.61,.34)],.021,brown,head);sphere(n+'_blush_'+side,(i*.36,-.505,-.06),(.081,.016,.045),pink,head)
jaw=pivot(n+'_jaw',(0,-.64,-.18),head);tube(n+'_mouth',[(-.14,0,.015),(0,-.017,-.055),(.14,0,.015)],.026,black,jaw)
common_limbs(n,body,hips,1,red,stem,.57,.52,.33,False);g.rotation_euler.z=.04
# Bác Tách — anthropomorphic ceramic mug, hollow lathed body and articulated lips.
n='CUP';g=pivot(n+'_ROOT',(1.38,.19,0));hips=pivot(n+'_hips',(0,0,.43),g);body=pivot(n+'_torso',(0,0,0),hips);head=pivot(n+'_head',(0,0,.49),body)
profile=[(0,-.49),(.42,-.49),(.53,-.39),(.61,.33),(.59,.47),(.52,.47),(.49,.34),(.43,-.33),(0,-.35)]
verts=[];faces=[];S=72
for radius,z in profile:
 for j in range(S):ph=math.tau*j/S;verts.append((radius*math.cos(ph),radius*math.sin(ph),z))
for i in range(len(profile)-1):
 for j in range(S):a=i*S+j;b=i*S+(j+1)%S;faces.append((a,b,b+S,a+S))
mesh=bpy.data.meshes.new('CUP lathed hollow shell');mesh.from_pydata(verts,[],faces);mesh.update();ob=bpy.data.objects.new(n+'_shell',mesh);bpy.context.collection.objects.link(ob);setmat(ob,cup);parent(ob,head);be=ob.modifiers.new('Soft rim','BEVEL');be.width=.025;be.segments=3
torus(n+'_gold_rim',(0,0,.46),.555,.026,gold,head)
# The handle is behind the outside shoulder, not a substitute for an arm.
h=torus(n+'_handle',(.66,.13,.05),.265,.074,cup,head,(math.pi/2,0,0));h.scale.z=1.1
sphere(n+'_cocoa',(0,0,.33),(.505,.505,.033),coffee,head)
for i in (-1,1):
 side='L' if i<0 else 'R';eye(n+'_eye_'+side,(i*.21,-.535,.12),(.126,.055,.143),head)
 tube(n+'_brow_'+side,[(i*.21-.09,-.535,.32),(i*.21,-.55,.34),(i*.21+.09,-.535,.31)],.018,brown,head)
jaw=pivot(n+'_jaw',(0,-.58,-.15),head);tube(n+'_mouth',[(-.12,0,0),(0,-.008,-.035),(.12,0,0)],.021,black,jaw)
common_limbs(n,body,hips,1,cup,gold,.48,.50,.34,False);g.rotation_euler.z=.04
# Export only character geometry and pivots before constructing the original set.
robots=[o for o in bpy.context.scene.objects if o.name.startswith(('GOOSE','APPLE','CUP'))]
bpy.ops.object.select_all(action='DESELECT')
for o in robots:o.select_set(True)
bpy.context.view_layer.objects.active=bpy.data.objects['GOOSE_ROOT']
bpy.ops.export_scene.gltf(filepath=str(OUT/'character-families.glb'),export_format='GLB',use_selection=True,export_apply=True)
# Set: evening market stall, wooden counter and pastel architectural panels.
cube('floor',(0,0,-.08),(12,12,.14),floor,None,.02)
cube('backwall',(0,3.4,2.5),(13,.15,5),wall,None,.03)
for x in (-3,-1.5,1.5,3):cube('wall timber',(x,3.27,2.4),(.10,.17,4.8),wood,None,.02)
cube('market counter',(0,2.5,.75),(5.7,.85,.20),wood,None,.04)
for x in (-2.4,2.4):cube('market legs',(x,2.5,.35),(.12,.60,.65),wood,None,.03)
for x in (-1.9,1.75):
 cube('crate',(x,2.36,1.0),(.54,.40,.34),wood,None,.04)
 for j in range(3):sphere('crate orange',(x-.16+j*.16,2.31,1.20),(.11,.11,.11),orange)
cube('warm sign',(0,3.28,3.4),(2.35,.12,.40),material('Market | warm sign',(.5,.27,.07),0,.4,.75),None,.06)
def area(n,loc,energy,color,size,target):
 d=bpy.data.lights.new(n,'AREA');d.energy=energy;d.color=color;d.shape='DISK';d.size=size;o=bpy.data.objects.new(n,d);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
area('Amber key',(-3.2,-4.8,5.1),520,(1,.74,.50),3.0,(0,0,1.2))
area('Cool fill',(3,-3.8,3.6),210,(.45,.73,1),3,(0,0,1.2))
area('Gold rim',(-2,2.5,4.7),540,(1,.55,.23),2.2,(0,0,1.2))
area('Blue rim',(2,2.5,4),530,(.24,.65,1),2.5,(0,0,1.2))
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=16;scene.cycles.use_denoising=True;scene.cycles.denoiser='OPENIMAGEDENOISE';scene.cycles.denoising_use_gpu=False;scene.cycles.denoising_input_passes='RGB_ALBEDO_NORMAL';scene.cycles.adaptive_threshold=.12
scene.world.use_nodes=True;scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(.16,.21,.25,1);scene.world.node_tree.nodes.get('Background').inputs[1].default_value=.18
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
camD=bpy.data.cameras.new('Market portrait');cam=bpy.data.objects.new('Market portrait',camD);bpy.context.collection.objects.link(cam);cam.location=(.2,-9.4,3.1);aim=Vector((.10,.12,1.28));cam.rotation_euler=(aim-cam.location).to_track_quat('-Z','Y').to_euler();camD.type='ORTHO';camD.ortho_scale=5.35;camD.dof.use_dof=False;scene.camera=cam
scene.render.resolution_x=1000;scene.render.resolution_y=780;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=92;scene.render.threads_mode='FIXED';scene.render.threads=3
scene.render.filepath=str(OUT/'character-families-hero.jpg')
bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'character-families.blend'));bpy.ops.render.render(write_still=True)
records=[]
for n,t,name in [('GOOSE','animal','Gạo'),('APPLE','fruit','Táo Nhỏ'),('CUP','object','Bác Tách')]:
 keys=['ROOT','hips','torso','head','jaw','eye_L','eye_R']+[f'{part}_{side}' for side in ('L','R') for part in ('shoulder','elbow','wrist','hip','knee','ankle')]
 assert all(bpy.data.objects.get(n+'_'+x) is not None for x in keys)
 records.append({'id':n.lower(),'name':name,'family':t,'root':n+'_ROOT','joints':[n+'_'+x for x in keys],'rigType':'rigid_joint_hierarchy','speechReady':False,'mouthControl':n+'_jaw'})
(OUT/'character-metadata.json').write_text(json.dumps({'schemaVersion':1,'packId':'character-families-v1','originalAssets':True,'externalProviders':False,'characters':records},ensure_ascii=False,indent=2),encoding='utf-8')
print('CHARACTER_FAMILIES_COMPLETE',flush=True)
