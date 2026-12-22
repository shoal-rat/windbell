"""Bundle the runtime into a self-contained HTML file, with no external assets."""
import re
from pathlib import Path
src = Path(__file__).resolve().parents[1]
html = (src / "index.html").read_text(encoding="utf-8")
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + (src / "style.css").read_text(encoding="utf-8") + '\n</style>')
html = re.sub(r'<script defer src="([^"]+)"></script>', '', html)
scripts = "".join(f'\n<script>\n{(src / name).read_text(encoding="utf-8")}\n</script>' for name in ('sim.js', 'scene.js', 'game.js'))
html = html.replace("</body>", scripts + "\n</body>")
(src / "Windbell_Play.html").write_text(html, encoding="utf-8")
