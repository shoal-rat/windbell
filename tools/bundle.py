"""Bundle the game into one self-contained HTML file (Windbell_Play.html): style.css and every script listed in
src/manifest.js are inlined in manifest order. The manifest itself is inlined first with data-manual, so it
does not load anything. Usage: python3 tools/bundle.py [out.html] [--no-music]
[audio] Embedded tracks (music/<name>.js listed in music/index.js) are inlined after the game scripts so the library finds
WB.musicData[<name>] without loading anything; --no-music leaves them out (the bundle then lists only the built-in pieces)."""
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
manifest = (root / "src/manifest.js").read_text(encoding="utf-8")
body = manifest.split("const files = {", 1)[1].split("};", 1)[0]
body = re.sub(r"//[^\n]*", "", body)  # [play] owner comments like // [actors] held a "]" that ended the group early
files = []
for group in ("pure", "render", "game"):
    m = re.search(group + r"\s*:\s*\[(.*?)\]", body, re.S)
    if m:
        files += re.findall(r"'([^']+\.js)'", m.group(1))
if not files or files[-1] != "src/game/game.js":
    sys.exit("bundle: could not read the manifest (game.js must be last)")

def inline(src):
    return src.replace("</script", "<\\/script")

html = (root / "index.html").read_text(encoding="utf-8")
css = (root / "style.css").read_text(encoding="utf-8")
html = html.replace('<link rel="stylesheet" href="style.css">', "<style>\n" + css + "\n</style>")
tag = '<script src="src/manifest.js"></script>'
if tag not in html:
    sys.exit("bundle: manifest tag not found in index.html")
parts = ["<script data-manual>\n" + inline(manifest) + "\n</script>"]
for f in files:
    parts.append("<script>/* " + f + " */\n" + inline((root / f).read_text(encoding="utf-8")) + "\n</script>")
# [audio] embedded tracks: music/index.js is in the manifest; their data scripts are inlined too (unless --no-music)
args = [a for a in sys.argv[1:] if not a.startswith("--")]
music = []
if "--no-music" not in sys.argv and (root / "music/index.js").exists():
    for m in re.finditer(r"file: '(music/[a-z0-9_-]+\.js)'", (root / "music/index.js").read_text(encoding="utf-8")):
        if (root / m.group(1)).exists():
            music.append(m.group(1))
            parts.append("<script>/* " + m.group(1) + " */\n" + inline((root / m.group(1)).read_text(encoding="utf-8")) + "\n</script>")
if "--no-music" in sys.argv:  # an empty list: the library shows built-ins only
    parts = [p for p in parts if not p.startswith("<script>/* music/index.js */")]
html = html.replace(tag, "\n".join(parts))
out = Path(args[0]) if args else root / "Windbell_Play.html"
out.write_text(html, encoding="utf-8")
print(f"bundle: {len(files)} scripts + {len(music)} embedded tracks → {out} ({out.stat().st_size // 1024} KB)")
