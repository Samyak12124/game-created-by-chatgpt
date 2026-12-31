import bpy, pathlib, json
from mathutils import Vector
root=pathlib.Path(__file__).resolve().parent/'source_assets'/'moba'
bpy.ops.wm.read_factory_settings(use_empty=True)
f=next(root.glob('*.fbx'))
bpy.ops.import_scene.fbx(filepath=str(f),use_image_search=False)
dg=bpy.context.evaluated_depsgraph_get()
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
print('SCENE',len(meshes),'meshes',len(bpy.data.materials),'materials',flush=True)
rows=[]
for o in meshes:
 ev=o.evaluated_get(dg)
 pts=[ev.matrix_world@Vector(v) for v in ev.bound_box]
 lo=[min(p[i] for p in pts) for i in range(3)]
 hi=[max(p[i] for p in pts) for i in range(3)]
 size=[hi[i]-lo[i] for i in range(3)]
 rows.append({'name':o.name,'lo':lo,'hi':hi,'size':size,'verts':len(o.data.vertices),'mats':[m.name if m else '' for m in o.data.materials]})
rows.sort(key=lambda a:a['verts'],reverse=True)
print('BOUNDS',[(min(r['lo'][i] for r in rows),max(r['hi'][i] for r in rows)) for i in range(3)],flush=True)
for r in rows[:55]:
 print('OBJECT',r['name'],r['verts'],[round(v,2) for v in r['size']],r['mats'][:4],flush=True)
(root.parent.parent/'moba-inspection.json').write_text(json.dumps(rows),encoding='utf-8')
