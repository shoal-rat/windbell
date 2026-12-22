#!/usr/bin/env python3
"""The bundle as a page of a website: python3 tools/site.py <site root>   (run tools/bundle.py first)

Writes <site root>/windbell/index.html = Windbell_Play.html with a title people can read, the tags that make a link show its
picture, and the site's own visit counter. The pictures beside it (cover.jpg, cover.webp) belong to the site and stay as they are."""
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
HEAD = '''<title>风铃结界 Wind Bell Barrier</title>
<link rel="canonical" href="https://weikezhang.cn/windbell/">
<meta property="og:type" content="website">
<meta property="og:title" content="风铃结界 Wind Bell Barrier">
<meta property="og:description" content="一本能飞进去的立体书，也是一款用翅膀打拍子的音游。打开就能玩。">
<meta property="og:image" content="https://weikezhang.cn/windbell/cover.jpg">
<meta property="og:url" content="https://weikezhang.cn/windbell/">
<meta name="twitter:card" content="summary_large_image">
<script defer src="/js/tide.js"></script>
'''

if len(sys.argv) != 2:
    sys.exit(__doc__)
page = (ROOT / 'Windbell_Play.html').read_text(encoding='utf-8')
mark = '<title>Windbell</title>\n'
if page.count(mark) != 1:
    sys.exit('the bundle has no such title: ' + mark.strip())
out = pathlib.Path(sys.argv[1]) / 'windbell' / 'index.html'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(page.replace(mark, HEAD), encoding='utf-8')
print(f'{out} ({out.stat().st_size // 1024} KB)')
