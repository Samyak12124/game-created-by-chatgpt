"""Build the portable, offline game from the editable source files."""
from pathlib import Path
import base64, json

ROOT = Path(__file__).resolve().parent
html = (ROOT / "index.html").read_text(encoding="utf-8-sig")
css = (ROOT / "style.css").read_text(encoding="utf-8-sig")
world = (ROOT / "world.js").read_text(encoding="utf-8-sig")
js = (ROOT / "game.js").read_text(encoding="utf-8-sig")
images = {}
for folder in sorted((ROOT / "public" / "fighters").iterdir()):
    if not folder.is_dir():
        continue
    for image in sorted(folder.glob("*.png")):
        images[f"{folder.name}/{image.stem}"] = "data:image/png;base64," + base64.b64encode(image.read_bytes()).decode("ascii")
js = js.replace('im.src = "public/fighters/"+f.id+"/"+pose+".png";', 'im.src = EMBEDDED[f.id+"/"+pose];')
js = "const EMBEDDED = " + json.dumps(images, separators=(",", ":")) + ";\n" + js
html = html.replace('<link rel="stylesheet" href="style.css">', "<style>\n" + css + "\n</style>")
html = html.replace('<script defer src="game.js"></script>', "")
html = html.replace('<script defer src="world.js"></script>', "")
# Inline at the end of the body so the DOM is ready.
html = html.replace("</body>", "<script>\n" + world + "\n" + js.replace("</script", "<\\/script") + "\n</script>\n</body>")
output = ROOT / "Rift Arena.html"
output.write_text(html, encoding="utf-8")
print(f"Built {output.name} with {len(images)} embedded frames")
