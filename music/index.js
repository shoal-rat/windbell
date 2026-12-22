/* music/index.js — the embedded tracks (written by tools/addmusic.py; edit by hand only to remove a line).
   Each entry points at music/<name>.js, a classic script that sets WB.musicData[<name>] = {mime, b64}; the library
   loads it on demand. Keep one entry per line: tools/bundle.py and tools/addmusic.py read this file line by line. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const tracks = [
  // ENTRIES (one per line, managed by tools/addmusic.py)
];
if (WB.library && WB.library.register) WB.library.register(tracks);
})(typeof globalThis !== 'undefined' ? globalThis : this);
