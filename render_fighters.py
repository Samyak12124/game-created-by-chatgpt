import bpy, math, pathlib, os, sys
from pathlib import Path
import numpy as np
from mathutils import Vector
ROOT=pathlib.Path(__file__).resolve().parent
OUT=ROOT/'public'/'fighters'
OUT.mkdir(parents=True,exist_ok=True)
POSES=os.environ.get('FIGHT_POSES','idle,punch,kick,charge,hit,step,step2').split(',')
CHARACTERS=os.environ.get('FIGHT_CHARS','goku,gojo,inosuke,jiraiya,itachi,pain,naruto,vegeta,madara').split(',')

def texture(mat,path):
    if not path or not path.exists(): return
    try:
        im=bpy.data.images.load(str(path),check_existing=True)
        mat.use_nodes=True
        nodes=mat.node_tree.nodes
        node=nodes.new('ShaderNodeTexImage'); node.image=im
        nodes.active=node
        bs=nodes.get('Principled BSDF')
        if bs: mat.node_tree.links.new(node.outputs['Color'],bs.inputs['Base Color'])
        mat.diffuse_color=(.65,.65,.65,1)
    except Exception as e: print('TEXTURE ERROR',path,e,flush=True)

def load_character(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    folder=ROOT/'source_assets'/name
    f=next(p for p in folder.iterdir() if p.suffix.lower() in ('.fbx','.glb','.obj'))
    if f.suffix=='.fbx': bpy.ops.import_scene.fbx(filepath=str(f),use_image_search=False)
    elif f.suffix=='.glb': bpy.ops.import_scene.gltf(filepath=str(f))
    else: bpy.ops.wm.obj_import(filepath=str(f),forward_axis='NEGATIVE_Z',up_axis='Y')
    files=sorted(p for p in folder.iterdir() if p.suffix.lower() in ('.png','.jpeg','.jpg'))
    if name in ('goku','naruto','madara'):
        mtl=folder/({'goku':'mesh.mtl','naruto':'Naruto.mtl','madara':'Madara_Uchiha.mtl'}[name])
        mapping={}; key=None
        for line in mtl.read_text(encoding='utf-8',errors='replace').splitlines():
            parts=line.split(maxsplit=1)
            if len(parts)<2: continue
            if parts[0]=='newmtl': key=parts[1]
            if parts[0]=='map_Kd' and key: mapping[key]=folder/Path(parts[1]).name
        for m in bpy.data.materials:
            if m.name in mapping: texture(m,mapping[m.name])
    elif name=='vegeta':
        for o in list(bpy.context.scene.objects):
            if o.type=='MESH':
                for slot in o.material_slots:
                    if slot.material:
                        m=slot.material.copy(); slot.material=m
                        texture(m,files[0])
    elif name!='gojo':
        for o in list(bpy.context.scene.objects):
            if o.type!='MESH': continue
            n=o.name.lower()
            if name=='inosuke':
                idx=0 if 'accessory' in n else 2 if 'top' in n else 1
            elif name=='itachi':
                idx=0 if 'mesh_0057' in n or 'top_cos_ds' in n else 1 if 'shoe' in n or 'bottom' in n else 2
            elif name=='jiraiya':
                idx=0 if 'accessory' in n else 1
            else:
                idx=0 if 'accessory' in n else 2 if 'top' in n and '002' not in n and '003' not in n else 1
            if idx>=len(files): idx=0
            for slot in o.material_slots:
                if slot.material:
                    m=slot.material.copy(); slot.material=m
                    texture(m,files[idx])
    bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get()
    originals=[o for o in bpy.context.scene.objects if o.type=='MESH' and len(o.data.materials)>0]
    baked=[]
    for o in originals:
        ev=o.evaluated_get(dg)
        mesh=bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
        mesh.transform(ev.matrix_world)
        obj=bpy.data.objects.new('Baked',mesh)
        bpy.context.collection.objects.link(obj)
        baked.append(obj)
    for o in list(bpy.context.scene.objects):
        if o not in baked: bpy.data.objects.remove(o,do_unlink=True)
    arrays=[]
    for o in baked:
        a=np.empty(len(o.data.vertices)*3,dtype=np.float32)
        o.data.vertices.foreach_get('co',a)
        arrays.append(a.reshape(-1,3))
    allv=np.concatenate(arrays)
    lo=allv.min(axis=0); hi=allv.max(axis=0)
    height=float(hi[2]-lo[2]); center=(lo+hi)/2
    offset=np.array([center[0],center[1],lo[2]],dtype=np.float32)
    bases=[(a-offset)*(1.8/height) for a in arrays]
    return baked,bases

def smooth(a,b,x):
    v=np.clip((x-a)/(b-a),0,1); return v*v*(3-2*v)

def rotate_between(a,b):
    q=Vector(a).rotation_difference(Vector(b).normalized())
    return np.array(q.to_matrix(),dtype=np.float32)

def pose_vertices(base,pose):
    v=base.copy(); x=base[:,0]; z=base[:,2]; h=z/1.8
    # Rotate the arms away from the imported T-pose.
    for side in (-1,1):
        if pose=='punch':
            target=(side*.18,-1,.08) if side==1 else (side*.36,-.65,-.55)
        elif pose=='kick':
            target=(side*.42,-.58,-.58)
        elif pose=='charge':
            target=(side*.30,-.86,-.34)
        elif pose in ('step','step2'):
            phase=1 if pose=='step' else -1
            target=(side*.28,-.38+side*phase*.18,-.90)
        elif pose=='hit':
            target=(side*.55,-.10,-.83)
        else:
            target=(side*.27,-.42,-.87)
        weight=smooth(.085,.205,side*x/1.8)*smooth(.38,.51,h)*(1-smooth(.78,.88,h))
        pivot=np.array([side*.205,0,1.33],dtype=np.float32)
        R=rotate_between((side,0,0),target)
        turned=(base-pivot)@R.T+pivot
        v+=(turned-base)*weight[:,None]
    # Stride and kick from the hip, blended through the waist.
    for side in (-1,1):
        if pose in ('step','step2'):
            phase=1 if pose=='step' else -1
            angle=math.radians(-23*side*phase)
        elif pose=='kick': angle=math.radians(-68 if side==1 else 10)
        elif pose=='punch': angle=math.radians(-14 if side==1 else 13)
        else: angle=math.radians(-9 if side==1 else 9)
        weight=smooth(-.055,.055,side*x)*(1-smooth(.43,.54,h))
        c,s=math.cos(angle),math.sin(angle)
        R=np.array([[1,0,0],[0,c,-s],[0,s,c]],dtype=np.float32)
        pivot=np.array([0,0,.88],dtype=np.float32)
        turned=(v-pivot)@R.T+pivot
        v+=(turned-v)*weight[:,None]
    lean={'idle':.04,'punch':.18,'kick':-.10,'charge':.15,'hit':-.23,'step':.09,'step2':.09}[pose]
    a=lean; c,s=math.cos(a),math.sin(a)
    R=np.array([[1,0,0],[0,c,-s],[0,s,c]],dtype=np.float32)
    pivot=np.array([0,0,.88],dtype=np.float32)
    weight=smooth(.42,.65,h)
    v+=(((v-pivot)@R.T+pivot)-v)*weight[:,None]
    return v

def setup_camera():
    scene=bpy.context.scene
    scene.render.engine='BLENDER_WORKBENCH'
    scene.display.shading.light='STUDIO'
    scene.display.shading.color_type='TEXTURE'
    scene.display.shading.show_shadows=True
    scene.display.shading.show_cavity=True
    scene.display.shading.cavity_type='BOTH'
    scene.display.shading.curvature_ridge_factor=1.15
    scene.display.shading.curvature_valley_factor=1.0
    scene.display.shading.show_specular_highlight=True
    scene.view_settings.view_transform='Standard'
    scene.render.film_transparent=True
    scene.render.resolution_x=400; scene.render.resolution_y=480
    scene.render.resolution_percentage=100
    bpy.ops.object.camera_add(location=(-5.6,-9,3.0))
    cam=bpy.context.object
    cam.rotation_euler=(Vector((0,0,.91))-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO'; cam.data.ortho_scale=2.6
    scene.camera=cam
    return scene

for name in CHARACTERS:
    try:
        print('START',name,flush=True)
        objs,bases=load_character(name)
        scene=setup_camera()
        for pose in POSES:
            for obj,base in zip(objs,bases):
                verts=pose_vertices(base,pose).astype(np.float32)
                obj.data.vertices.foreach_set('co',verts.ravel()); obj.data.update()
            dest=OUT/name
            dest.mkdir(exist_ok=True)
            scene.render.image_settings.file_format='PNG'
            scene.render.filepath=str(dest/(pose+'.png'))
            bpy.ops.render.render(write_still=True)
            print('DONE',name,pose,flush=True)
    except Exception as e:
        import traceback
        traceback.print_exc()
        print('FAILED',name,repr(e),flush=True)

