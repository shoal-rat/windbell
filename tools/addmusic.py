"""Embed an audio file into the game as music/<name>.js (base64) and list it in music/index.js.
Usage:
  python3 tools/addmusic.py <file> [--title "曲名"] [--name slug]
  python3 tools/addmusic.py --remove <name>
  python3 tools/addmusic.py --list
The game loads music/<name>.js lazily (a <script> tag, works from file://); tools/bundle.py inlines them.
Only add music you have the right to use. No network, no third-party code."""
import argparse
import base64
import json
import re
import sys
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MUSIC = ROOT / "music"
INDEX = MUSIC / "index.js"
MARK = "  // ENTRIES (one per line, managed by tools/addmusic.py)"
MIME = {".wav": "audio/wav", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".aac": "audio/aac", ".ogg": "audio/ogg",
        ".oga": "audio/ogg", ".opus": "audio/ogg", ".flac": "audio/flac", ".webm": "audio/webm"}
MAX_BYTES = 512 * 1024 * 1024  # [play 7b] the same caps as the in-game library (src/audio/library.js): ≤ 512 MB, 20 s – 12 min heard
LINE = re.compile(r"^\s*\{ name: '([a-z0-9_-]+)',.*\},\s*$")


def slug(s):
    s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
    return s[:40] or "track"


def entries():
    if not INDEX.exists():
        sys.exit("addmusic: music/index.js is missing")
    lines = INDEX.read_text(encoding="utf-8").split("\n")
    if MARK not in lines:
        sys.exit("addmusic: music/index.js has no ENTRIES marker")
    return lines


def write_index(lines):
    INDEX.write_text("\n".join(lines), encoding="utf-8")


def wav_seconds(path):
    try:
        with wave.open(str(path), "rb") as w:
            return round(w.getnframes() / float(w.getframerate()), 2)
    except Exception:
        return 0


def add(path, title, name):
    src = Path(path)
    if not src.is_file():
        sys.exit(f"addmusic: no such file: {src}")
    size = src.stat().st_size
    if size > MAX_BYTES:
        sys.exit("addmusic: file is over 512 MB")
    ext = src.suffix.lower()
    if ext not in MIME:
        sys.exit(f"addmusic: unknown audio type {ext} (use one of {' '.join(sorted(MIME))})")
    name = slug(name or src.stem)
    title = (title or src.stem).strip()[:60]
    dur = wav_seconds(src) if ext == ".wav" else 0
    if dur and dur < 20:
        sys.exit("addmusic: shorter than 20 s (the game cannot make a duel of it)")
    if dur > 12 * 60:
        print(f"addmusic: {dur / 60:.1f} min: the game hears the first 12 minutes")
    data = base64.b64encode(src.read_bytes()).decode("ascii")
    js = ("/* music/" + name + ".js — embedded audio, written by tools/addmusic.py. */\n"
          "(function (root) { const WB = root.WB = root.WB || {}; (WB.musicData = WB.musicData || {})[" + json.dumps(name) + "] = "
          "{ mime: " + json.dumps(MIME[ext]) + ", b64: '" + data + "' }; })(typeof globalThis !== 'undefined' ? globalThis : this);\n")
    (MUSIC / (name + ".js")).write_text(js, encoding="utf-8")
    lines = [l for l in entries() if not (LINE.match(l) and LINE.match(l).group(1) == name)]
    entry = ("  { name: '" + name + "', title: " + json.dumps(title, ensure_ascii=False) + ", file: 'music/" + name + ".js', mime: '"
             + MIME[ext] + "', dur: " + str(dur) + ", bytes: " + str(size) + " },")
    lines.insert(lines.index(MARK) + 1, entry)
    write_index(lines)
    total = sum(f.stat().st_size for f in MUSIC.glob("*.js"))
    print(f"addmusic: music/{name}.js · {size:,} bytes of audio → {len(js.encode('utf-8')):,} bytes added (base64 +33 %) · music/ now {total / 1048576:.1f} MB · listed as 「{title}」")


def remove(name):
    lines = entries()
    keep = [l for l in lines if not (LINE.match(l) and LINE.match(l).group(1) == name)]
    if len(keep) == len(lines):
        sys.exit(f"addmusic: '{name}' is not listed")
    write_index(keep)
    f = MUSIC / (name + ".js")
    if f.exists():
        f.unlink()
    print(f"addmusic: removed {name}")


def show():
    for l in entries():
        m = LINE.match(l)
        if m:
            print(l.strip())


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Embed audio into music/ for the game.")
    ap.add_argument("file", nargs="?")
    ap.add_argument("--title")
    ap.add_argument("--name")
    ap.add_argument("--remove")
    ap.add_argument("--list", action="store_true")
    a = ap.parse_args()
    if a.list:
        show()
    elif a.remove:
        remove(slug(a.remove))
    elif a.file:
        add(a.file, a.title, a.name)
    else:
        ap.print_help()
