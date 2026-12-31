import bpy,pathlib
root=pathlib.Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(next((root/'source_assets'/'moba').glob('*.fbx'))),use_image_search=False)
for m in bpy.data.materials:
 nodes=[(n.type,n.image.name if n.type=='TEX_IMAGE' and n.image else '') for n in m.node_tree.nodes] if m.use_nodes else []
 print('MAT',m.name,tuple(round(x,3) for x in m.diffuse_color),[a for a in nodes if a[0]=='TEX_IMAGE'],flush=True)
for i in bpy.data.images:print('IMAGE',i.name,i.filepath,tuple(i.size),flush=True)
