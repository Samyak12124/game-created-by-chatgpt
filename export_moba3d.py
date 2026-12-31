"""Convert the supplied MOBA map to a textured, static WebGL mesh."""
import base64
import json
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "source_assets" / "moba"
TEMP = ROOT / ".model-tmp"
TEMP.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(next(SOURCE.glob("*.fbx"))), use_image_search=False)
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
groups, textures = {}, {}


def packed(array, dtype):
    return base64.b64encode(np.asarray(array, dtype=dtype).tobytes()).decode("ascii")


def texture_for(mat):
    if not mat or not mat.use_nodes:
        return None
    nodes = mat.node_tree.nodes
    bs = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
    linked = bs.inputs["Base Color"].links if bs else []
    node = linked[0].from_node if linked and linked[0].from_node.type == "TEX_IMAGE" else None
    node = node or next((n for n in nodes if n.type == "TEX_IMAGE" and n.image), None)
    if not node or not node.image:
        return None
    filename = Path(node.image.filepath).name
    if filename not in textures:
        path = SOURCE / filename
        if not path.is_file():
            textures[filename] = None
        else:
            image = bpy.data.images.load(str(path), check_existing=False)
            w, h = image.size
            ratio = min(1, 768 / max(w, h))
            if ratio < 1:
                image.scale(max(1, round(w * ratio)), max(1, round(h * ratio)))
            out = TEMP / ("moba_" + str(len(textures)) + ".png")
            image.file_format = "PNG"
            image.filepath_raw = str(out)
            image.save()
            textures[filename] = "data:image/png;base64," + base64.b64encode(out.read_bytes()).decode("ascii")
            bpy.data.images.remove(image)
    return filename


for obj in list(bpy.context.scene.objects):
    if obj.type != "MESH":
        continue
    ev = obj.evaluated_get(dg)
    mesh = ev.to_mesh()
    mesh.calc_loop_triangles()
    uv_layer = mesh.uv_layers.active
    coords = []
    for v in mesh.vertices:
        p = ev.matrix_world @ v.co
        coords.append((p.x, p.z, -p.y))
    lookup = {}
    for tri in mesh.loop_triangles:
        mat = mesh.materials[tri.material_index] if tri.material_index < len(mesh.materials) else None
        key = mat.name if mat else "default"
        water = obj.name.lower() == "water"
        if key not in groups:
            groups[key] = {"texture": texture_for(mat), "water": water, "pos": [], "uv": [], "index": []}
        g = groups[key]
        for vi, li in zip(tri.vertices, tri.loops):
            uv = tuple(uv_layer.data[li].uv) if uv_layer else (0, 0)
            vertex = (key, vi, round(uv[0], 5), round(uv[1], 5))
            if vertex not in lookup:
                lookup[vertex] = len(g["pos"])
                g["pos"].append(coords[vi])
                g["uv"].append(uv)
            g["index"].append(lookup[vertex])
    ev.to_mesh_clear()

parts = []
for g in groups.values():
    parts.append({
        "texture": g["texture"], "water": g["water"],
        "pos": packed(g["pos"], "<f4"), "uv": packed(g["uv"], "<f4"),
        "index": packed(g["index"], "<u4")
    })
out = ROOT / "moba3d.js"
out.write_text("const MOBA_TEXTURES=" + json.dumps(textures, separators=(",", ":"))
               + ";\nconst MOBA_PARTS=" + json.dumps(parts, separators=(",", ":")) + ";\n", encoding="utf-8")
print("MOBA EXPORTED", len(parts), "parts", out.stat().st_size, "bytes", flush=True)
