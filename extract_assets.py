from pathlib import Path
from zipfile import ZipFile
from io import BytesIO

ROOT = Path(__file__).resolve().parent
DOWNLOADS = Path.home() / "Downloads"
ARCHIVES = {
    "goku": "dragon-ball-z-budokai-tenkaichi-3-goku-early.zip",
    "gojo": "rigged-gojo.zip",
    "inosuke": "inosuke-free-fire-original-rig.zip",
    "jiraiya": "jiraiya-free-fire-skin-original-rig.zip",
    "itachi": "itachi-free-fire-original-rig.zip",
    "pain": "pain-free-fire-original-rig.zip",
    "naruto": "naruto-sage.zip",
    "vegeta": "ultra-eigo-vegita.zip",
    "madara": "madara-uchiha.zip",
}
EXTENSIONS = {".fbx", ".glb", ".obj", ".mtl", ".png", ".jpeg", ".jpg"}
for fighter, archive in ARCHIVES.items():
    destination = ROOT / "source_assets" / fighter
    destination.mkdir(parents=True, exist_ok=True)
    with ZipFile(DOWNLOADS / archive) as outer:
        for entry in outer.infolist():
            path = Path(entry.filename)
            if entry.is_dir():
                continue
            if path.suffix.lower() in EXTENSIONS:
                name = "vegeta.glb" if fighter == "vegeta" and path.suffix.lower() == ".glb" else path.name
                (destination / name).write_bytes(outer.read(entry))
            elif path.suffix.lower() == ".zip":
                with ZipFile(BytesIO(outer.read(entry))) as inner:
                    for item in inner.infolist():
                        sub = Path(item.filename)
                        if item.is_dir() or sub.suffix.lower() not in EXTENSIONS:
                            continue
                        if fighter == "goku" and sub.name not in {"mesh.obj", "mesh.mtl"} and not (len(sub.parts) == 1 and sub.suffix.lower() == ".png" and not sub.name.startswith("palette")):
                            continue
                        if fighter == "naruto" and sub.name not in {"Naruto.obj", "Naruto.mtl", "nr2_eye.png", "nr2_tex01.png", "nr2_tex02.png"}:
                            continue
                        if fighter == "madara" and sub.suffix.lower() not in {".obj", ".mtl", ".png", ".jpg"}:
                            continue
                        (destination / sub.name).write_bytes(inner.read(item))
    print(f"Extracted {fighter}")
