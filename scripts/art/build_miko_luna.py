"""Original Miko & Luna rigid-joint robot kit, Blender 4.3+.
Run: blender -b -t 6 --python scripts/art/build_miko_luna.py -- <output_dir>
No outside assets or model calls. Produces poseable .blend, GLB, and preview images.
"""
import bpy, math, sys, json, os, time
from mathutils import Vector
from pathlib import Path

OUT=Path(sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else '/tmp/office-art')
OUT.mkdir(parents=True,exist_ok=True)
start=time.time()
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
for m in list(bpy.data.materials): bpy.data.materials.remove(m)


def mat(name,color,metal=0,rough=.4,emit=0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1);m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1)
    bs.inputs['Metallic'].default_value=metal;bs.inputs['Roughness'].default_value=rough
    if emit:bs.inputs['Emission Color'].default_value=(*color,1);bs.inputs['Emission Strength'].default_value=emit
    return m
teal=mat('Miko | teal ceramic',(.025,.42,.39),.28,.25)
rose=mat('Luna | rose ceramic',(.72,.16,.29),.20,.28)
navy=mat('Midnight joints',(.017,.025,.042),.4,.33)
face=mat('Smoked glass',(.012,.027,.045),.35,.18)
white=mat('Warm porcelain',(.86,.85,.78),.05,.32)
metal=mat('Brushed steel',(.22,.28,.33),.82,.32)
gold=mat('Honey brass',(.83,.42,.08),.56,.28)
cyan=mat('Miko eye',(.12,.92,1),.08,.18,1.8)
pink=mat('Luna eye',(1,.48,.70),.03,.20,1.7)
light_m=mat('Warm light',(.95,.51,.12),.05,.28,2.5)
wall=mat('Workshop dark teal',(.026,.061,.077),.0,.65)
wood=mat('Warm bench',(.26,.12,.055),.07,.5)
floor_m=mat('Slate floor',(.055,.073,.091),.15,.52)
blue=mat('Toolbox blue',(.035,.12,.27),.25,.32)


def parent(obj,p):
    if p:obj.parent=p
    return obj

def pivot(name,loc,p=None):
    o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o);o.empty_display_type='PLAIN_AXES';o.empty_display_size=.15;o.location=loc;return parent(o,p)

def cube(name,loc,dim,material,p=None,bevel=.075):
    bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.name=name;o.dimensions=dim
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        b=o.modifiers.new('Rounded edges','BEVEL');b.width=bevel;b.segments=8
        b.harden_normals=True
        for poly in o.data.polygons:poly.use_smooth=True
        w=o.modifiers.new('Normals','WEIGHTED_NORMAL');w.keep_sharp=True
    o.data.materials.append(material);o.location=loc;return parent(o,p)

def sphere(name,loc,scale,material,p=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=16);o=bpy.context.object;o.name=name;o.scale=scale
    for f in o.data.polygons:f.use_smooth=True
    o.data.materials.append(material);o.location=loc;return parent(o,p)

def cyl(name,loc,r,d,material,p=None,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=r,depth=d);o=bpy.context.object;o.name=name;o.rotation_euler=rot
    b=o.modifiers.new('Round rim','BEVEL');b.width=min(.025,r*.2);b.segments=3;o.modifiers.new('Normals','WEIGHTED_NORMAL')
    o.data.materials.append(material);o.location=loc;return parent(o,p)

def tube(name,points,r,material,p=None):
    cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.bevel_depth=r;cu.bevel_resolution=3
    sp=cu.splines.new('BEZIER');sp.bezier_points.add(len(points)-1)
    for q,pt in zip(sp.bezier_points,points):q.co=pt;q.handle_left_type='AUTO';q.handle_right_type='AUTO'
    o=bpy.data.objects.new(name,cu);bpy.context.collection.objects.link(o);cu.materials.append(material);return parent(o,p)

RIGS={}
def robot(name,loc,color,eye_color,scale=1.0):
    root=pivot(name+'_ROOT',loc);root.scale=(scale,)*3
    hips=pivot(name+'_hips',(0,0,.75),root)
    torso=pivot(name+'_torso',(0,0,0),hips)
    cube(name+'_body',(0,0,.52),(.88 if name=='LUNA' else .98,.79,1.02),color,torso,.24 if name=='LUNA' else .21)
    cube(name+'_chest_panel',(0,-.398,.54),(.62,.10,.58),white,torso,.12)
    cyl(name+'_chest_ring',(0,-.464,.62),.15,.048,gold,torso,(math.pi/2,0,0))
    sphere(name+'_chest_core',(0,-.493,.62),(.105,.035,.105),eye_color,torso)
    for i in (-1,0,1):cube(name+'_status_led',(i*.11,-.461,.32),(.052,.025,.026),eye_color if i==0 else navy,torso,.01)
    cyl(name+'_neck',(0,0,1.09),.17,.24,metal,torso)
    head=pivot(name+'_head',(0,0,1.22),torso)
    cube(name+'_head_shell',(0,0,.43),(1.20,.95,.95),color,head,.31 if name=='LUNA' else .25)
    cube(name+'_face_bezel',(0,-.46,.43),(1.03,.105,.73),white,head,.16)
    cube(name+'_face_glass',(0,-.515,.45),(.91,.08,.60),face,head,.14)
    eyes=[]
    for s in (-1,1):
        side='L' if s<0 else 'R'; ep=pivot(name+'_eye_'+side,(s*.228,-.568,.515),head)
        sphere(name+'_eyeGlow_'+side,(0,0,0),(.105,.028,.13),eye_color,ep)
        sphere(name+'_eyeSpec_'+side,(-.025,-.022,.039),(.022,.014,.022),white,ep)
        eyes.append(ep)
        # Earpieces and metallic bolts
        cyl(name+'_ear_'+side,(s*.62,0,.47),.18,.10,metal,head,(0,math.pi/2,0))
        cyl(name+'_earAccent_'+side,(s*.68,0,.47),.12,.03,gold,head,(0,math.pi/2,0))
        cube(name+'_cheek_'+side,(s*.365,-.557,.303),(.10,.023,.025),eye_color,head,.012)
    mouth=tube(name+'_smile',[(-.13,-.57,.33),(0,-.585,.29),(.13,-.57,.33)],.018,eye_color,head)
    antenna=pivot(name+'_antenna',(0,0,.90),head);
    cyl(name+'_antennaStem',(0,0,.115),.035,.23,metal,antenna)
    sphere(name+'_antennaTip',(0,0,.25),(.075,.075,.075),light_m,antenna)
    if name=='LUNA':
        for side in (-1,1):
            fin=sphere(name+'_petalFin_'+str(side),(side*.30,0,.92),(.11,.11,.215),color,head);fin.rotation_euler.y=side*.42
    # Articulated limbs: rigid parts parented to named movable pivots.
    limbs={}
    for s in (-1,1):
        side='L' if s<0 else 'R'; sh=pivot(name+'_shoulder_'+side,(s*.56,0,.83),torso)
        sphere(name+'_shoulderBall_'+side,(0,0,0),(.17,.17,.17),metal,sh)
        cube(name+'_upperArm_'+side,(0,0,-.23),(.23,.25,.40),color,sh,.10)
        el=pivot(name+'_elbow_'+side,(0,0,-.44),sh)
        sphere(name+'_elbowBall_'+side,(0,0,0),(.125,.125,.125),navy,el)
        cube(name+'_forearm_'+side,(0,0,-.20),(.26,.28,.34),color,el,.11)
        hand=pivot(name+'_wrist_'+side,(0,0,-.40),el)
        sphere(name+'_hand_'+side,(0,0,-.065),(.15,.115,.14),white,hand)
        sphere(name+'_thumb_'+side,(-s*.115,-.025,-.055),(.075,.075,.085),white,hand)
        hip=pivot(name+'_hip_'+side,(s*.26,0,.02),hips)
        cube(name+'_upperLeg_'+side,(0,0,-.17),(.32,.31,.36),color,hip,.10)
        knee=pivot(name+'_knee_'+side,(0,0,-.34),hip)
        sphere(name+'_kneeBall_'+side,(0,0,0),(.12,.12,.12),metal,knee)
        cube(name+'_shin_'+side,(0,0,-.14),(.30,.32,.28),color,knee,.08)
        foot=pivot(name+'_ankle_'+side,(0,0,-.29),knee)
        cube(name+'_shoe_'+side,(0,-.09,-.07),(.42,.65,.18),white,foot,.08)
        cube(name+'_sole_'+side,(0,-.09,-.15),(.42,.65,.075),navy,foot,.028)
        limbs[side]={'shoulder':sh,'elbow':el,'wrist':hand,'hip':hip,'knee':knee,'ankle':foot}
        sh.rotation_euler.y=s*.20;el.rotation_euler.x=-.12
    RIGS[name]={'root':root,'hips':hips,'torso':torso,'head':head,'eyes':eyes,'mouth':mouth,'antenna':antenna,'limbs':limbs}
    return RIGS[name]

miko=robot('MIKO',(-.75,-.10,.08),teal,cyan,1.0)
luna=robot('LUNA',(.77,.13,.075),rose,pink,.86)
# Character specific accents and pose
miko['head'].rotation_euler=(.035,-.075,-.07)
luna['head'].rotation_euler=(.045,.10,.13)
miko['limbs']['R']['shoulder'].rotation_euler=(.0,.50,-.08)
miko['limbs']['R']['elbow'].rotation_euler.x=-.55
luna['limbs']['L']['shoulder'].rotation_euler.y=-.55
luna['limbs']['L']['elbow'].rotation_euler.x=-.67
# Luna's asymmetric ear accessory and Miko's silver chest plate ensure distinct silhouettes.
sphere('LUNA_side_charm',(.65,-.06,.72),(.07,.07,.10),gold,luna['head'])

# Actual render room. Only the robots will be exported to GLB.
robot_objects=[o for o in bpy.context.scene.objects if o.name.startswith(('MIKO','LUNA'))]
# Save canonical neutral/hero pose and export glTF rig hierarchy now.
bpy.ops.object.select_all(action='DESELECT')
for o in robot_objects:o.select_set(True)
bpy.context.view_layer.objects.active=miko['root']
bpy.ops.export_scene.gltf(filepath=str(OUT/'miko-luna-rig.glb'),export_format='GLB',use_selection=True,export_apply=True)

# Intimate cinematic workshop: geometric fixtures, ambient warm practical lights.
cube('floor',(0,0,-.08),(14,14,.12),floor_m,None,.02)
cube('backWall',(0,3.5,3),(12,.16,6),wall,None,.04)
cube('bench',(0,2.5,.64),(5.1,1.0,.18),wood,None,.065)
for x in (-2.2,2.2):cube('bench leg',(x,2.5,.27),(.14,.70,.58),metal,None,.04)
for x,col in [(-1.85,blue),(-1.37,rose),(1.55,teal)]:
    cube('small storage box',(x,2.38,.91),(.43,.53,.39),col,None,.04)
    cube('handle',(x,2.085,.94),(.18,.055,.07),metal,None,.025)
for z in (2.65,3.55):cube('shelf',(0,3.12,z),(5.6,.50,.12),wood,None,.04)
for x,z,col in [(-2,2.94,blue),(-1.35,2.94,gold),(1.45,2.94,rose),(2.1,3.85,teal),(-.8,3.85,metal)]:
    cyl('shelf bottle',(x,3,z),.15,.46,col)
# Window composition behind robots: a softly emissive back panel and brass frame.
cube('window',(0,3.39,3.13),(1.55,.09,1.45),navy,None,.15)
cube('window_glow',(0,3.32,3.13),(1.30,.055,1.22),mat('cool window',(.11,.31,.50),0,.34,.9),None,.12)
for x in (-.72,.72):cube('window_vertical_frame',(x,3.27,3.13),(.075,.12,1.42),metal,None,.02)
# Story prop: gold energy cell, glowing center held between them on a tiny platform.
cube('energy_pedestal',(0,-.35,.10),(.58,.57,.20),navy,None,.07)
cyl('battery_lower',(0,-.35,.23),.145,.11,gold)
cyl('battery_glow',(0,-.35,.42),.115,.30,light_m)
cyl('battery_upper',(0,-.35,.61),.145,.10,gold)
# practical lamp, kick and rim lights

def area(name,loc,energy,color,size,target):
    ld=bpy.data.lights.new(name,'AREA');ld.energy=energy;ld.color=color;ld.shape='DISK';ld.size=size;ob=bpy.data.objects.new(name,ld);bpy.context.collection.objects.link(ob);ob.location=loc;ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler();return ob
area('Key softbox',(-3.4,-4.6,5.1),620,(1.0,.78,.56),3.3,(0,0,1.65))
area('Cool fill',(3.3,-3.0,3.5),350,(.43,.72,1.0),3.1,(0,0,1.6))
area('Teal rim',(1.0,2.5,4.5),800,(.31,.75,1),2.5,(0,0,1.85))
area('Warm bounce',(-1.5,1.6,2.7),170,(1,.57,.28),1.8,(0,0,1.3))
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=64;scene.cycles.adaptive_threshold=.04;scene.cycles.use_denoising=False
scene.render.resolution_x=900;scene.render.resolution_y=1200;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=92
scene.render.fps=30;scene.render.threads_mode='FIXED';scene.render.threads=6
scene.world.use_nodes=True;scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(.13,.17,.22,1);scene.world.node_tree.nodes.get('Background').inputs[1].default_value=.28
scene.view_settings.view_transform='AgX'
camData=bpy.data.cameras.new('Portrait Camera');cam=bpy.data.objects.new('Portrait Camera',camData);bpy.context.collection.objects.link(cam);cam.location=(2.6,-8.5,3.9);target=Vector((0,.12,1.5));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();camData.lens=44;camData.sensor_fit='VERTICAL';camData.dof.use_dof=True;camData.dof.focus_distance=(target-cam.location).length;camData.dof.aperture_fstop=5.6;scene.camera=cam
scene.render.filepath=str(OUT/'miko-luna-hero.jpg');bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'miko-luna-studio.blend'));bpy.ops.render.render(write_still=True)
# Turnaround orthographic views in the same model/lighting; hide scene furnishings.
for o in bpy.context.scene.objects:
    if o.type=='MESH' and o not in robot_objects and o.name!='floor':o.hide_render=True
scene.cycles.samples=16;scene.render.resolution_x=900;scene.render.resolution_y=720;camData.type='ORTHO';camData.ortho_scale=4.05;camData.dof.use_dof=False
for label,pos in [('front',(0,-7,2.05)),('three-quarter',(4.7,-5.4,2.5)),('back',(0,7,2.1))]:
    cam.location=pos;aim=Vector((0,0,1.42));cam.rotation_euler=(aim-cam.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(OUT/('turnaround-'+label+'.jpg'));bpy.ops.render.render(write_still=True)
# Six expression presets on the exact same rig; eye shapes, tilt and mouth curve
# are editable in Blender. No face generation, identity changes or text overlay.
expressions={
 'happy':{'eyeZ':.78,'eyeTilt':.08,'headTilt':-.06,'mouthY':.29},
 'curious':{'eyeZ':1.08,'eyeTilt':.12,'headTilt':.18,'mouthY':.32},
 'worried':{'eyeZ':1.10,'eyeTilt':-.20,'headTilt':-.09,'mouthY':.38},
 'surprised':{'eyeZ':1.25,'eyeTilt':0,'headTilt':.015,'mouthY':.38},
 'determined':{'eyeZ':.70,'eyeTilt':.19,'headTilt':-.06,'mouthY':.32},
 'sad':{'eyeZ':.65,'eyeTilt':-.18,'headTilt':.22,'mouthY':.38},
}
scene.render.resolution_x=650;scene.render.resolution_y=450;scene.cycles.samples=12;camData.ortho_scale=3.15
cam.location=(0,-6,2.6);cam.rotation_euler=(Vector((0,0,2.26))-cam.location).to_track_quat('-Z','Y').to_euler()
for label,v in expressions.items():
    for name,r in RIGS.items():
        r['head'].rotation_euler=(.025,v['headTilt'],0)
        for i,ep in enumerate(r['eyes']):ep.scale.z=v['eyeZ'];ep.rotation_euler.y=(1 if i==0 else -1)*v['eyeTilt']
        points=r['mouth'].data.splines[0].bezier_points;points[1].co.z=v['mouthY']
    scene.render.filepath=str(OUT/('expression-'+label+'.jpg'));bpy.ops.render.render(write_still=True)
(OUT/'expression-presets.json').write_text(json.dumps(expressions,indent=2),encoding='utf-8')
# Pose structure and authored expressions as explicit transforms, no auto claim of human artistic approval.
rig=[]
for name,r in RIGS.items():
    rig.append({'name':name,'root':r['root'].name,'joints':[r[k].name for k in ['hips','torso','head','antenna']]+[o.name for o in r['eyes']]+[o.name for side in r['limbs'].values() for o in side.values()]})
(OUT/'rig-metadata.json').write_text(json.dumps({'schemaVersion':1,'model':'miko-luna-3d-v1','tool':bpy.app.version_string,'rigType':'rigid_joint_hierarchy','characters':rig,'expressions':list(expressions),'originalAssets':True,'externalProviders':False,'renderSeconds':round(time.time()-start,2)},indent=2),encoding='utf-8')
print('OFFICE_ART_COMPLETE',OUT,flush=True)
