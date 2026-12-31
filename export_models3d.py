"""Export the supplied Blender models to the game's compact WebGL format."""
import base64
import json
from pathlib import Path
import numpy as np
import bpy

ROOT = Path(__file__).resolve().parent
TEMP = ROOT / ".model-tmp"
TEMP.mkdir(exist_ok=True)
scope = {"__file__": str(ROOT / "render_fighters.py")}
source = (ROOT / "render_fighters.py").read_text(encoding="utf-8-sig")
exec(compile(source.split("\nfor name in CHARACTERS:")[0], "render_fighters.py", "exec"), scope)
load_character = scope["load_character"]
pose_vertices = scope["pose_vertices"]
NAMES = ["goku", "gojo", "naruto", "itachi", "pain", "jiraiya", "inosuke", "vegeta", "madara"]
POSES = ["idle", "step", "step2", "punch", "kick", "charge", "hit"]


def encode(values, scale):
    a = np.clip(np.rint(np.asarray(values) * scale), -32767, 32767).astype("<i2")
    return base64.b64encode(a.tobytes()).decode("ascii")


def material_image(mat):
    if not mat or not mat.use_nodes or not mat.node_tree:
        return None
    nodes = mat.node_tree.nodes
    bs = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bs:
        links = bs.inputs["Base Color"].links
        if links and links[0].from_node.type == "TEX_IMAGE":
            return links[0].from_node.image
    active = nodes.active
    if active and active.type == "TEX_IMAGE" and active.image:
        return active.image
    return next((n.image for n in nodes if n.type == "TEX_IMAGE" and n.image
                 and not any(x in n.image.name.lower() for x in ("normal", "rough", "metal"))), None)


def image_data(image, serial):
    if not image or not image.size[0] or not image.size[1]:
        return None
    try:
        width, height = image.size
        ratio = min(1, 768 / max(width, height))
        if ratio < 1:
            image.scale(max(1, round(width * ratio)), max(1, round(height * ratio)))
        path = TEMP / f"texture_{serial}.png"
        image.file_format = "PNG"
        image.filepath_raw = str(path)
        image.save()
        return "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode("ascii")
    except Exception as exc:
        print("IMAGE ERROR", image.name, exc, flush=True)
        return None


models, textures = {}, {}
for name in NAMES:
    print("EXPORT", name, flush=True)
    objects, bases = load_character(name)
    triangle_count = 0
    for obj in objects:
        obj.data.calc_loop_triangles()
        triangle_count += len(obj.data.loop_triangles)
    ratio = min(1.0, 35000 / max(1, triangle_count))
    groups = {}
    for obj, base in zip(objects, bases):
        mesh = obj.data
        mesh.vertices.foreach_set("co", np.asarray(base, dtype=np.float32).ravel())
        mesh.update()
        if ratio < 1:
            mod = obj.modifiers.new("Game mesh", "DECIMATE")
            mod.ratio = ratio
            bpy.context.view_layer.update()
            depsgraph = bpy.context.evaluated_depsgraph_get()
            evaluated = obj.evaluated_get(depsgraph)
            reduced = bpy.data.meshes.new_from_object(evaluated, preserve_all_data_layers=True, depsgraph=depsgraph)
            obj.modifiers.remove(mod)
            obj.data = mesh = reduced
        coords = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
        mesh.vertices.foreach_get("co", coords)
        coords = coords.reshape(-1, 3)[:, [0, 2, 1]]
        coords[:, 2] *= -1
        mesh.calc_loop_triangles()
        uv_layer = mesh.uv_layers.active
        for tri in mesh.loop_triangles:
            index = tri.material_index
            mat = mesh.materials[index] if index < len(mesh.materials) else None
            key = mat.name if mat else "default"
            group = groups.setdefault(key, {"mat": mat, "pos": [], "uv": [], "indices": [], "lookup": {}})
            for vi, li in zip(tri.vertices, tri.loops):
                uv = tuple(uv_layer.data[li].uv) if uv_layer else (0, 0)
                # Include UV seams in the vertex key.
                vertex_key = (obj.name, vi, round(uv[0] * 8192), round(uv[1] * 8192))
                if vertex_key not in group["lookup"]:
                    group["lookup"][vertex_key] = len(group["pos"])
                    group["pos"].append(coords[vi].copy())
                    group["uv"].append(uv)
                group["indices"].append(group["lookup"][vertex_key])
    parts = []
    for group in groups.values():
        mat = group["mat"]
        image = material_image(mat)
        texkey = None
        if image:
            texkey = name + "/" + image.name
            if texkey not in textures:
                textures[texkey] = image_data(image, len(textures))
        color = list(mat.diffuse_color[:3]) if mat else [.6, .6, .6]
        color = [round(max(0, min(1, c)) ** (1 / 2.2), 4) for c in color]
        indices = np.asarray(group["indices"], dtype="<u2" if len(group["pos"]) < 65536 else "<u4")
        parts.append({
            "texture": texkey, "color": color,
            "pos": encode(group["pos"], 10000),
            "uv": encode(group["uv"], 8192),
            "index": base64.b64encode(indices.tobytes()).decode("ascii"),
            "wide": len(group["pos"]) >= 65536
        })
    models[name] = parts
    print("EXPORTED", name, len(parts), "parts", flush=True)

out = ROOT / "models3d.js"
out.write_text("const MODEL_TEXTURES=" + json.dumps(textures, separators=(",", ":"))
               + ";\nconst MODEL_DATA=" + json.dumps(models, separators=(",", ":")) + ";\n", encoding="utf-8")
print("WROTE", out, out.stat().st_size, flush=True)
