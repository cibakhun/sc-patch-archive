/* ============================================================
   _3d-switch.mjs — Bauschritt nach `astro build` und _hangar-switch.

   Ohne VB_3D=1 entfernt er aus dist/, was nur die oeffentlichen
   3D-Modelle brauchen: die Modell-Liste /item3d.json, die Betrachter
   assets/item3d.js und assets/holo-viewer.js und, wenn der Bau keinen
   Hangar traegt, die Schiffsnetze unter holo/ (Astro kopiert public/
   immer ganz). Die Seiten selbst verweisen ohne VB_3D=1 schon beim Bauen
   auf nichts davon (src/lib/public3d.ts). Begruendung:
   scripts/lib/public3d-switch.mjs.

   Mit VB_3D=1 tut er nichts und sagt das.

     node scripts/_3d-switch.mjs [--dist <Ordner>]
   ============================================================ */
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { oeffentlich3dImBau, DREI_D_DIST_FILES, DREI_D_HOLO_DIR } from './lib/public3d-switch.mjs';
import { hangarImBau } from './lib/hangar-switch.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const iDist = process.argv.indexOf('--dist');
const DIST = iDist > 0 ? resolve(process.argv[iDist + 1]) : resolve(ROOT, 'dist');

if (oeffentlich3dImBau()) {
  console.log('3d-switch: VB_3D=1 — oeffentliche 3D-Modelle bleiben drin.');
  process.exit(0);
}
if (!existsSync(DIST)) {
  console.error('3d-switch: kein dist/ — erst bauen.');
  process.exit(1);
}

let dateien = 0;
for (const sub of ['', 'assets']) {
  const dir = resolve(DIST, sub);
  if (!existsSync(dir)) continue;
  for (const name of readdirSync(dir)) {
    const rel = relative(DIST, join(dir, name)).split('\\').join('/');
    if (!DREI_D_DIST_FILES.test(rel)) continue;
    rmSync(join(dir, name), { force: true });
    dateien++;
  }
}

let netze = 0;
const holo = resolve(DIST, DREI_D_HOLO_DIR);
const hangar = hangarImBau();
if (!hangar && existsSync(holo)) {
  netze = readdirSync(holo).filter((f) => statSync(join(holo, f)).isFile()).length;
  rmSync(holo, { recursive: true, force: true });
}
console.log(`3d-switch: ohne oeffentliche 3D-Modelle — ${dateien} Dateien entfernt, ${hangar ? `${DREI_D_HOLO_DIR} bleibt fuer den Hangar` : `${DREI_D_HOLO_DIR} entfernt (${netze} Netze)`}.`);
