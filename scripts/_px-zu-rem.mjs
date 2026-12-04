// Stellt px-Maße, die mit der Seite wachsen sollen, auf calc(Nrem / 18) um.
// Welche das sind und warum: scripts/lib/css-skala.mjs. Das Tor
// verify:skala zählt danach mit demselben Leser, was noch px ist.
//
//   node scripts/_px-zu-rem.mjs            # zeigt nur, was es täte
//   node scripts/_px-zu-rem.mjs --schreib  # schreibt
//
// Bei 18-px-Wurzel (bis 1920 px Fensterbreite) ist calc(Nrem / 18) exakt
// N px: Das Werkzeug ändert dort keinen Pixel.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stelleUm, cssStuecke } from './lib/css-skala.mjs';
import { skalaDateien } from './lib/skala-dateien.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const schreib = process.argv.includes('--schreib');
let summe = 0, dateien = 0;
for (const f of skalaDateien(ROOT)) {
  const text = readFileSync(f, 'utf8');
  const stuecke = cssStuecke(f, text).sort((a, b) => b[0] - a[0]);
  let out = text, n = 0;
  for (const [a, e] of stuecke) {
    const r = stelleUm(out.slice(a, e));
    if (!r.n) continue;
    out = out.slice(0, a) + r.css + out.slice(e);
    n += r.n;
  }
  if (!n) continue;
  summe += n; dateien++;
  console.log(`${String(n).padStart(5)}  ${relative(ROOT, f)}`);
  if (schreib) writeFileSync(f, out);
}
console.log(`${summe} Maße in ${dateien} Dateien${schreib ? ' umgestellt' : ' (nur angezeigt, --schreib schreibt)'}`);
