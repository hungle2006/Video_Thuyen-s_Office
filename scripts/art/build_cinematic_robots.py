"""Original cinematic Miko & Luna V2 rigid-joint robot kit, Blender 4.3+.
Run: blender -b -t 6 --python scripts/art/build_cinematic_robots.py -- <output_dir>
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
teal=mat('Miko | teal ceramic',(.018,.27,.25),.34,.31)
rose=mat('Luna | rose ceramic',(.66,.12,.20),.22,.33)
navy=mat('Midnight joints',(.017,.025,.042),.4,.33)
face=mat('Smoked glass',(.012,.027,.045),.35,.18)
white=mat('Warm porcelain',(.74,.69,.56),.17,.33)
metal=mat('Brushed steel',(.16,.21,.24),.76,.29)
gold=mat('Honey brass',(.83,.42,.08),.56,.28)
cyan=mat('Miko eye',(.10,.79,.87),.08,.18,1.6)
pink=mat('Luna eye',(1,.36,.52),.03,.20,1.4)
rubber=mat('Graphite rubber',(.026,.033,.04),.12,.65)
pupil=mat('Deep pupil',(.002,.007,.014),.1,.25)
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
    cube(name+'_body',(0,0,.52),(.89 if name=='LUNA' else .91,.77,1.02),color,torso,.34 if name=='LUNA' else .19)
    cube(name+'_waist',(0,0,.04),(.66,.62,.20),navy,torso,.08)
    for z in (.02,.10):cube(name+'_waist_rail_'+str(z),(0,-.32,z),(.46,.055,.035),metal,torso,.012)
    cube(name+'_backpack',(0,.39,.56),(.65,.28,.72),navy,torso,.12)
    for i in range(3):cube(name+'_back_vent_'+str(i),(0,.54,.39+i*.15),(.39,.035,.055),metal,torso,.016)
    for side in (-1,1):
        cyl(name+'_body_bolt_'+str(side),(side*.34,-.36,.79),.038,.055,metal,torso,(math.pi/2,0,0))
    cube(name+'_chest_panel',(0,-.398,.54),(.55,.09,.62),navy,torso,.15)
    cyl(name+'_chest_ring',(0,-.464,.62),.15,.048,gold,torso,(math.pi/2,0,0))
    sphere(name+'_chest_core',(0,-.493,.62),(.105,.035,.105),eye_color,torso)
    for i in (-1,0,1):cube(name+'_status_led',(i*.11,-.461,.32),(.052,.025,.026),eye_color if i==0 else navy,torso,.01)
    cyl(name+'_neck',(0,0,1.09),.17,.24,metal,torso)
    head=pivot(name+'_head',(0,0,1.22),torso)
    cube(name+'_head_shell',(0,0,.43),(1.36 if name=='LUNA' else 1.18,.97,1.04),color,head,.43 if name=='LUNA' else .22)
    cube(name+'_head_top_cap',(0,.01,.88),(.64 if name=='LUNA' else .72,.67,.08),metal,head,.035)
    for side in (-1,1):
        cube(name+'_side_trim_'+str(side),(side*(.59 if name=='MIKO' else .67),.14,.66),(.035,.28,.075),gold,head,.012)
    cube(name+'_face_bezel',(0,-.46,.43),(1.07 if name=='MIKO' else 1.17,.105,.77),metal,head,.23 if name=='LUNA' else .14)
    cube(name+'_face_glass',(0,-.515,.45),(.97 if name=='MIKO' else 1.07,.08,.68),face,head,.21 if name=='LUNA' else .13)
    eyes=[]
    for s in (-1,1):
        side='L' if s<0 else 'R'; ep=pivot(name+'_eye_'+side,(s*.235,-.57,.505),head)
        sphere(name+'_eyeGlow_'+side,(0,0,0),(.145,.040,.17),eye_color,ep)
        sphere(name+'_pupil_'+side,(.006,-.035,-.008),(.075,.026,.10),pupil,ep)
        sphere(name+'_eyeSpec_'+side,(-.039,-.059,.048),(.035,.013,.035),white,ep)
        sphere(name+'_eyeSpecSmall_'+side,(.042,-.057,-.046),(.012,.008,.012),white,ep)
        tube(name+'_brow_'+side,[(s*.235-.114,-.574,.715),(s*.235,-.585,.752),(s*.235+.114,-.574,.715)],.020,eye_color,head)
        eyes.append(ep)
        # Earpieces and metallic bolts
        cyl(name+'_ear_'+side,(s*(.61 if name=='MIKO' else .69),0,.47),.18,.10,metal,head,(0,math.pi/2,0))
        cyl(name+'_earAccent_'+side,(s*(.67 if name=='MIKO' else .75),0,.47),.12,.03,gold,head,(0,math.pi/2,0))
        cube(name+'_cheek_'+side,(s*.365,-.557,.303),(.10,.023,.025),eye_color,head,.012)
    mouth=tube(name+'_smile',[(-.13,-.57,.33),(0,-.585,.29),(.13,-.57,.33)],.018,eye_color,head)
    antenna=pivot(name+'_antenna',(0,0,.90),head);
    cyl(name+'_antennaStem',(0,0,.115),.035,.23,metal,antenna)
    sphere(name+'_antennaTip',(0,0,.25),(.065,.065,.065),light_m,antenna)
    if name=='LUNA':
        for side in (-1,1):
            fin=sphere(name+'_petalFin_'+str(side),(side*.30,0,.92),(.115,.115,.245),color,head);fin.rotation_euler.y=side*.55
            insert=sphere(name+'_fin_inset_'+str(side),(side*.35,-.085,.99),(.061,.036,.145),gold,head);insert.rotation_euler.y=side*.55
    # Articulated limbs: rigid parts parented to named movable pivots.
    limbs={}
    for s in (-1,1):
        side='L' if s<0 else 'R'; sh=pivot(name+'_shoulder_'+side,(s*.56,0,.83),torso)
        sphere(name+'_shoulderBall_'+side,(0,0,0),(.17,.17,.17),metal,sh)
        cube(name+'_upperArm_'+side,(0,0,-.23),(.24,.25,.40),color,sh,.10)
        cyl(name+'_arm_collar_'+side,(0,0,-.10),.139,.055,navy,sh)
        el=pivot(name+'_elbow_'+side,(0,0,-.44),sh)
        sphere(name+'_elbowBall_'+side,(0,0,0),(.125,.125,.125),navy,el)
        cube(name+'_forearm_'+side,(0,0,-.20),(.27,.29,.35),color,el,.10)
        cyl(name+'_wrist_collar_'+side,(0,0,-.35),.13,.06,gold,el)
        cube(name+'_forearm_plate_'+side,(0,-.146,-.20),(.12,.035,.20),metal,el,.028)
        hand=pivot(name+'_wrist_'+side,(0,0,-.40),el)
        sphere(name+'_hand_'+side,(0,0,-.045),(.14,.105,.108),navy,hand)
        for k in (-1,0,1):cube(name+'_finger_'+side+'_'+str(k),(k*.079,-.018,-.13),(.068,.10,.15),white,hand,.032)
        sphere(name+'_thumb_'+side,(-s*.115,-.025,-.055),(.075,.075,.085),white,hand)
        hip=pivot(name+'_hip_'+side,(s*.26,0,.02),hips)
        cube(name+'_upperLeg_'+side,(0,0,-.17),(.32,.31,.36),color,hip,.10)
        knee=pivot(name+'_knee_'+side,(0,0,-.34),hip)
        sphere(name+'_kneeBall_'+side,(0,0,0),(.12,.12,.12),metal,knee)
        cube(name+'_shin_'+side,(0,0,-.14),(.30,.32,.28),color,knee,.08)
        foot=pivot(name+'_ankle_'+side,(0,0,-.29),knee)
        cube(name+'_shoe_'+side,(0,-.09,-.07),(.42,.65,.18),color,foot,.08)
        cube(name+'_sole_'+side,(0,-.09,-.15),(.43,.66,.075),rubber,foot,.028)
        cube(name+'_toe_'+side,(0,-.32,-.068),(.35,.17,.13),metal,foot,.055)
        for i in (-1,1):cube(name+'_shoe_detail_'+side+str(i),(i*.105,-.235,.025),(.055,.14,.025),gold,foot,.009)
        limbs[side]={'shoulder':sh,'elbow':el,'wrist':hand,'hip':hip,'knee':knee,'ankle':foot}
        sh.rotation_euler.y=s*.20;el.rotation_euler.x=-.12
    RIGS[name]={'root':root,'hips':hips,'torso':torso,'head':head,'eyes':eyes,'mouth':mouth,'antenna':antenna,'limbs':limbs}
    return RIGS[name]

miko=robot('MIKO',(-.87,-.02,.08),teal,cyan,1.0)
luna=robot('LUNA',(.82,.03,.075),rose,pink,.86)
# Character specific accents and pose
miko['head'].rotation_euler=(.08,-.18,.20)
luna['head'].rotation_euler=(.04,.16,-.24)
miko['limbs']['R']['shoulder'].rotation_euler=(-.66,-.50,-.16)
miko['limbs']['R']['elbow'].rotation_euler.x=-.70
luna['limbs']['L']['shoulder'].rotation_euler=(-.50,.53,.12)
luna['limbs']['L']['elbow'].rotation_euler.x=-.80
# Luna's asymmetric ear accessory and Miko's silver chest plate ensure distinct silhouettes.
sphere('LUNA_side_charm',(.65,-.06,.72),(.07,.07,.10),gold,luna['head'])

# Actual render room. Only the robots will be exported to GLB.
robot_objects=[o for o in bpy.context.scene.objects if o.name.startswith(('MIKO','LUNA'))]
# Save canonical neutral/hero pose and export glTF rig hierarchy now.
bpy.ops.object.select_all(action='DESELECT')
for o in robot_objects:o.select_set(True)
bpy.context.view_layer.objects.active=miko['root']
bpy.ops.export_scene.gltf(filepath=str(OUT/'miko-luna-rig.glb'),export_format='GLB',use_selection=True,export_apply=True)

# Dim industrial observatory workshop. Keep set geometry separate from exported robots.
cube('floor',(0,0,-.08),(14,14,.12),floor_m,None,.02)
cube('backWall',(0,4.0,3),(14,.18,6),wall,None,.04)
for x in (-4,-2,2,4):
    cube('wall rib',(x,3.85,3),(.14,.22,6),navy,None,.035)
for x in (-3,-1.8,1.8,3):
    cube('floor seam',(x,0,-.016),(.018,14,.012),navy,None,.004)
cube('bench left',(-2.85,2.8,.58),(2.3,1.0,.18),wood,None,.065)
cube('bench right',(2.85,2.8,.58),(2.3,1.0,.18),wood,None,.065)
for x in (-3.7,-2,2,3.7):cube('bench leg',(x,2.8,.25),(.13,.7,.5),metal,None,.035)
for x in (-3.5,2.8,3.3):
    cube('tool case',(x,2.65,.86),(.43,.53,.38),blue,None,.06)
    cube('case latch',(x,2.36,.89),(.12,.04,.10),gold,None,.025)
# circular backlit observation port.
cyl('window frame',(0,3.83,2.98),1.13,.23,metal,None,(math.pi/2,0,0))
cyl('window shadow',(0,3.68,2.98),.98,.12,face,None,(math.pi/2,0,0))
cyl('window glow',(0,3.59,2.98),.91,.055,mat('Dusk blue glass',(.055,.18,.31),0,.38,.70),None,(math.pi/2,0,0))
for j in range(8):
    ang=j*math.tau/8;cyl('window rivet',(1.05*math.cos(ang),3.68,2.98+1.05*math.sin(ang)),.036,.04,gold,None,(math.pi/2,0,0))
for x in (-2.6,2.6):
    cube('practical light',(x,3.77,2.5),(.07,.06,1.5),light_m,None,.025)
# Raised pedestal and energy cell positioned between actors.
cube('energy_pedestal',(0,-.52,.32),(.48,.47,.64),navy,None,.09)
cube('energy_pedestal_top',(0,-.52,.65),(.63,.59,.11),metal,None,.04)
cyl('battery_lower',(0,-.52,.77),.156,.11,gold)
cyl('battery_glow',(0,-.52,.94),.121,.28,mat('Cell luminous amber',(1,.44,.055),.05,.20,4.3))
cyl('battery_upper',(0,-.52,1.11),.156,.10,gold)
for x in (-.14,.14):cube('cell protective rail',(x,-.52,.94),(.025,.07,.30),gold,None,.012)
# practical lamp, kick and rim lights

def area(name,loc,energy,color,size,target):
    ld=bpy.data.lights.new(name,'AREA');ld.energy=energy;ld.color=color;ld.shape='DISK';ld.size=size;ob=bpy.data.objects.new(name,ld);bpy.context.collection.objects.link(ob);ob.location=loc;ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler();return ob
area('Key softbox',(-3.4,-4.0,5.1),540,(1.0,.68,.40),3.0,(0,0,1.65))
area('Cool fill',(3.3,-3.0,3.5),155,(.32,.57,1.0),3.1,(0,0,1.6))
area('Teal rim',(1.0,2.5,4.5),900,(.26,.65,1),2.5,(0,0,1.85))
area('Warm bounce',(-1.5,1.6,2.7),290,(1,.43,.17),1.8,(0,0,1.3))
celllight=bpy.data.lights.new('Cell amber bounce','POINT');celllight.energy=22;celllight.color=(1,.37,.08);celllight.shadow_soft_size=.22
cl=bpy.data.objects.new('Cell amber bounce',celllight);bpy.context.collection.objects.link(cl);cl.location=(0,-.62,1.02)
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=96;scene.cycles.adaptive_threshold=.025;scene.cycles.use_denoising=False
scene.render.resolution_x=900;scene.render.resolution_y=1200;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=92
scene.render.fps=30;scene.render.threads_mode='FIXED';scene.render.threads=6
scene.world.use_nodes=True;scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(.13,.17,.22,1);scene.world.node_tree.nodes.get('Background').inputs[1].default_value=.14
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
camData=bpy.data.cameras.new('Portrait Camera');cam=bpy.data.objects.new('Portrait Camera',camData);bpy.context.collection.objects.link(cam);cam.location=(.8,-7.9,2.9);target=Vector((0,.1,1.5));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();camData.lens=39;camData.sensor_fit='VERTICAL';camData.dof.use_dof=True;camData.dof.focus_distance=(target-cam.location).length;camData.dof.aperture_fstop=3.5;scene.camera=cam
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
 'happy':{'eyeZ':.83,'eyeTilt':.09,'headTilt':-.08,'mouthY':.27},
 'curious':{'eyeZ':1.08,'eyeTilt':.12,'headTilt':.18,'mouthY':.32},
 'worried':{'eyeZ':.95,'eyeTilt':-.35,'headTilt':-.09,'mouthY':.40},
 'surprised':{'eyeZ':1.25,'eyeTilt':0,'headTilt':.015,'mouthY':.38},
 'determined':{'eyeZ':.56,'eyeTilt':.30,'headTilt':-.06,'mouthY':.33},
 'sad':{'eyeZ':.57,'eyeTilt':-.25,'headTilt':.22,'mouthY':.42},
}
scene.render.resolution_x=650;scene.render.resolution_y=450;scene.cycles.samples=12;camData.ortho_scale=3.15
cam.location=(0,-6,2.6);cam.rotation_euler=(Vector((0,0,2.26))-cam.location).to_track_quat('-Z','Y').to_euler()
for label,v in expressions.items():
    for name,r in RIGS.items():
        r['head'].rotation_euler=(.025,v['headTilt'],0)
        for i,ep in enumerate(r['eyes']):
            ep.scale.z=v['eyeZ'];ep.rotation_euler.y=(1 if i==0 else -1)*v['eyeTilt']
            brow=bpy.data.objects[name+'_brow_'+('L' if i==0 else 'R')]
            # Curve coordinates are head-local: adjust each brow point around its own center.
            for j,bp in enumerate(brow.data.splines[0].bezier_points):
                sign=-1 if i==0 else 1
                bp.co.z=.72 + (.042 if j==1 else 0)+(j-1)*sign*v['eyeTilt']*.16
        points=r['mouth'].data.splines[0].bezier_points;points[1].co.z=v['mouthY']
    scene.render.filepath=str(OUT/('expression-'+label+'.jpg'));bpy.ops.render.render(write_still=True)
(OUT/'expression-presets.json').write_text(json.dumps(expressions,indent=2),encoding='utf-8')
# Pose structure and authored expressions as explicit transforms, no auto claim of human artistic approval.
rig=[]
for name,r in RIGS.items():
    rig.append({'name':name,'root':r['root'].name,'joints':[r[k].name for k in ['hips','torso','head','antenna']]+[o.name for o in r['eyes']]+[o.name for side in r['limbs'].values() for o in side.values()]})
(OUT/'rig-metadata.json').write_text(json.dumps({'schemaVersion':1,'model':'miko-luna-3d-v2','tool':bpy.app.version_string,'rigType':'rigid_joint_hierarchy','characters':rig,'expressions':list(expressions),'originalAssets':True,'externalProviders':False,'renderSeconds':round(time.time()-start,2)},indent=2),encoding='utf-8')
print('OFFICE_ART_COMPLETE',OUT,flush=True)
