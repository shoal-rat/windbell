// node tools/film/songs.cjs [ids] : the trailer's songs as 48 kHz float WAVs with their loudness, and the file that the hand drags into the song page
const fs = require('fs'), path = require('path');
const WB = require('../../tests/load.cjs');
const ids = (process.argv[2] || 'wuxin,chengfeng,denghui,shishan,shaodao').split(','), OUT = path.join(__dirname, '../../.tmp/film/wav'); fs.mkdirSync(OUT, { recursive: true });
let t0 = 0;
for (const id of ids) {
  const c = WB.music.compile(id), r = WB.synth.renderAll(c, 48000, { block: 4096 }), L = r.mixL, R = r.mixR, n = L.length;
  let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  const b = Buffer.alloc(44 + n * 8); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(3, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(48000, 24); b.writeUInt32LE(48000 * 8, 28); b.writeUInt16LE(8, 32); b.writeUInt16LE(32, 34); b.write('data', 36); b.writeUInt32LE(n * 8, 40);
  for (let i = 0; i < n; i++) { b.writeFloatLE(L[i], 44 + i * 8); b.writeFloatLE(R[i], 48 + i * 8); } fs.writeFileSync(path.join(OUT, id + '.wav'), b);
  console.log(`${id} ${c.title} body ${c.dur.toFixed(2)} s · file ${(n / 48000).toFixed(2)} s · notes ${c.notes.length} · ${WB.synth.loudness(L, R, 48000).toFixed(1)} LUFS · peak ${pk.toFixed(2)}`);
  for (const s of c.sections) { const a = Math.floor(s.t0 * 48000), e = Math.min(n, Math.floor(s.t1 * 48000)); console.log(`   ${s.name.padEnd(8)} ${s.t0.toFixed(2)}–${s.t1.toFixed(2)}  ${WB.synth.loudness(L.subarray(a, e), R.subarray(a, e), 48000).toFixed(1)} LUFS`); }
  t0 += c.dur;
}
require('child_process').spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(OUT, 'shishan.wav'), '-t', '60', '-c:a', 'aac_at', '-b:a', '192k', path.join(OUT, 'shishan.m4a')], { stdio: 'inherit' });
console.log('sum of bodies', t0.toFixed(2), 's');
