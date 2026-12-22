# 随游戏带的曲子

1. 准备一个音频文件（wav、mp3、m4a、ogg、flac 都行，浏览器能解码就行；不超过 20 分钟）。只放你有权使用的音乐。
2. 在项目根目录运行：`python3 tools/addmusic.py 文件路径 --title "曲名"`
3. 它会在这里生成 `music/<名字>.js`（音频的 base64），并在 `music/index.js` 里加一行。
4. 双击 `index.html`，在「选曲」里就能看到这首（标记「内置文件」）。第一次选它时会分析几秒，结果存在本机浏览器里。
5. 删除：`python3 tools/addmusic.py --remove <名字>`（同时删 `.js` 和 `index.js` 里那一行）。
6. 查看已有的：`python3 tools/addmusic.py --list`。
7. 单文件版（`python3 tools/bundle.py`）默认把这里的曲子一起打进去；加 `--no-music` 则不带。
8. 曲子越长 `.js` 越大（约为原文件的 1.34 倍），网页首次打开时只加载列表，选中才读音频。
9. 不想放进项目的音乐，直接拖进游戏窗口就行：只存在本机浏览器里，不进 `music/`。
10. 这里不联网、不上传任何东西。
