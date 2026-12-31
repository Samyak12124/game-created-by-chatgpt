import bpy, pathlib
from mathutils import Vector
root=pathlib.Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(next((root/'source_assets'/'moba').glob('*.fbx'))),use_image_search=False)
scene=bpy.context.scene
scene.render.engine='BLENDER_WORKBENCH'
scene.display.shading.light='STUDIO'
scene.display.shading.color_type='RANDOM'
scene.display.shading.show_cavity=True
scene.display.shading.cavity_type='BOTH'
scene.render.resolution_x=1000;scene.render.resolution_y=800;scene.render.resolution_percentage=100
for name,loc in [('top',(0,0,160)),('angle',(85,-110,90))]:
 bpy.ops.object.camera_add(location=loc)
 cam=bpy.context.object;cam.rotation_euler=(Vector((0,3,0))-cam.location).to_track_quat('-Z','Y').to_euler()
 cam.data.type='ORTHO';cam.data.ortho_scale=145 if name=='top' else 130;scene.camera=cam
 scene.render.filepath=str(root/('moba-'+name+'.png'))
 bpy.ops.render.render(write_still=True)
print('PREVIEW COMPLETE',flush=True)
