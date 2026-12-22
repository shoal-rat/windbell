// node tools/film/cover.mjs : the two covers, 3840 × 2160 and 2880 × 2160 → .tmp/film/cover/16x9.jpg, 4x3.jpg (needs ImageMagick)
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const HERE = path.dirname(new URL(import.meta.url).pathname), OUT = path.resolve(HERE, '../../.tmp/film/cover'), F = (f) => path.join(HERE, f), run = (...a) => execFileSync('node', a, { stdio: 'inherit' });
run(F('film.mjs'), F('stills.mjs'), '--only', 'cover', '--still', '0.6', '--out', OUT);
run(F('cap.mjs'), '--caps', F('stills.mjs'), '--still', '--out', OUT);
const put = (to, ids, crop) => { const a = [path.join(OUT, 'cover@0.6.png')]; for (const id of ids) { const j = JSON.parse(fs.readFileSync(path.join(OUT, id + '.json'), 'utf8')); a.push(path.join(OUT, id, 'in001.png'), '-geometry', `+${j.x}+${j.y}`, '-composite'); } execFileSync('magick', [...a, ...(crop ? ['-crop', crop, '+repage'] : []), '-quality', '93', path.join(OUT, to)]); console.log(path.join(OUT, to)); };
put('16x9.jpg', ['wide-name', 'wide-line']); put('4x3.jpg', ['slim-name', 'slim-line-1', 'slim-line-2'], '2880x2160+960+0');
