/* ============================================================
   verify-3d-schalter.mjs — stehen die oeffentlichen 3D-Modelle genau dort,
   wo der Schalter sie hinstellt?

   Seit dem 22.12.2026 zeigt die Seite die 3D-Modelle (Items in 3D,
   Schiffs-Hologramm) nur, wenn mit VB_3D=1 gebaut wurde; Standard ist aus,
   live wie in der Vorschau (scripts/lib/public3d-switch.mjs). Dieses Tor
   prueft das am gebauten Artefakt, in beide Richtungen:

     Bau ohne 3D (dist/build.json public3d:false)
       [1] keine Modell-Liste und keine Betrachter in dist/; dist/holo/
           fehlt, ausser der Bau traegt den Hangar (der laedt dieselben
           Netze und bleibt unveraendert)
       [2] keine Seite ausser den Hangar-Seiten traegt einen 3D-Verweis
           (DREI_D_VERWEISE: Betrachter, Modell-Liste, 3D-Dialog, Knopf,
           Item-Modell im Speicher, Schiffsnetz, Hologramm-Umschalter)
       [3] die Datenblaetter behalten ihre Konsolendaten: #holodata mit
           Ports, aber ohne Modell-Adresse und Modellkasten (Klinke fuer
           Datenblaetter)
     Bau mit 3D (public3d:true)
       [4] Modell-Liste, beide Betrachter und die Schiffsnetze sind da,
           und die Datenblaetter nennen ihre Modell-Adresse (Klinke);
           wo die Item-Dialoge stehen, prueft verify:item3d

   Was es nicht sieht: die Item-Modelle liegen nicht in dist/, sondern im
   Speicher hinter items.verse-base.com. Ob der sie ausliefert, prueft
   check:3d-aus an der laufenden Seite.

   Selbstauskunft: wie viele Seiten und Datenblaetter gelesen wurden, mit
   Klinken. Kein git, kein Netz, kein Kindprozess — liest nur dist/.

     node scripts/verify-3d-schalter.mjs [--dist <Ordner>] [--klinke-seiten <n>] [--klinke-datenblaetter <n>]
   ============================================================ */
import { closeSync, existsSync, fstatSync, openSync, readFileSync, readSync, readdirSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DREI_D_DIST_FILES, DREI_D_HOLO_DIR, DREI_D_VERWEISE, oeffentlich3dImArtefakt } from './lib/public3d-switch.mjs';
import { hangarImArtefakt } from './lib/hangar-switch.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const DIST = arg('--dist') ? resolve(arg('--dist')) : resolve(ROOT, 'dist');

// Klinken (nur nach oben; nach unten nur per Commit mit Ursache).
const MIN_SEITEN = Number(arg('--klinke-seiten') ?? 15000); // gelesene HTML-Seiten (22.12.2026 live: 19 086)
// Datenblaetter EN+DE mit Konsolendaten (22.12.2026: 460 mit eigenem Schiffsnetz)
const MIN_DATENBLAETTER = Number(arg('--klinke-datenblaetter') ?? 440);

const fehler = [];
const fail = (m) => fehler.push(m);

if (!existsSync(resolve(DIST, 'build.json'))) {
  console.error('verify-3d-schalter: dist/build.json fehlt — erst bauen (npm run build).');
  process.exit(1);
}
let oeffentlich;
try { oeffentlich = oeffentlich3dImArtefakt(DIST); } catch (e) {
  console.error(`verify-3d-schalter: ${e.message}`);
  process.exit(1);
}
const hangar = hangarImArtefakt(DIST);
console.log(`verify-3d-schalter: ${oeffentlich ? 'Bau mit 3D (VB_3D=1) — Modelle muessen da sein' : 'Bau ohne 3D — keine oeffentlichen 3D-Modelle'}${hangar ? ', Hangar im Bau' : ''}`);

function alle(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) alle(p, out);
    else out.push(relative(DIST, p).split('\\').join('/'));
  }
  return out;
}
const dateien = alle(DIST);
const html = dateien.filter((f) => f.endsWith('.html'));
// Hangar-Seiten, -Ordner und -Skripte gibt es nur im Vorschau-Bau; sie laden
// die Netze weiter und sind von diesem Schalter ausgenommen.
const HANGAR_SEITE = /^(?:de\/)?hangar(?:[-./]|$)|^assets\/hangar-[\w-]+\.js$/;
const TEXT = /\.(?:html|js|mjs|json|css)$/;
const gelesen = dateien.filter((f) => TEXT.test(f) && !HANGAR_SEITE.test(f) && !f.startsWith('_csp/'));
const DATENBLATT = /^(?:de\/)?schiffe\/[^/]+\.html$/;
const HOLODATA = /<script[^>]*id="holodata"[^>]*>([\s\S]*?)<\/script>/;

let datenblaetter = 0;
let mitAdresse = 0;
let mitKasten = 0;
let mitPorts = 0;
const verweise = new Map(DREI_D_VERWEISE.map(([w]) => [w, []]));
for (const f of gelesen) {
  const t = readFileSync(resolve(DIST, f), 'utf8');
  if (!oeffentlich) for (const [w, re] of DREI_D_VERWEISE) if (re.test(t)) verweise.get(w).push(f);
  if (!DATENBLATT.test(f)) continue;
  const roh = HOLODATA.exec(t)?.[1];
  if (!roh) continue;
  let d = null;
  try { d = JSON.parse(roh); } catch { fail(`${f}: #holodata ist kein JSON`); continue; }
  datenblaetter++;
  if (d.url) mitAdresse++;
  if (d.mesh) mitKasten++;
  if (d.ports?.length) mitPorts++;
}

if (!oeffentlich) {
  // [1]
  const reste = dateien.filter((f) => DREI_D_DIST_FILES.test(f));
  for (const f of reste) fail(`[1] dist/${f} gehoert nicht in einen Bau ohne VB_3D=1`);
  const holo = existsSync(resolve(DIST, DREI_D_HOLO_DIR));
  if (holo && !hangar) fail(`[1] dist/${DREI_D_HOLO_DIR} gehoert nicht in einen Bau ohne VB_3D=1 und ohne Hangar`);
  if (!holo && hangar) fail(`[1] dist/${DREI_D_HOLO_DIR} fehlt, aber der Hangar im Bau laedt seine Netze von dort`);
  console.log(`  [1] ${dateien.length} Dateien durchgesehen: ${reste.length} 3D-Dateien, ${DREI_D_HOLO_DIR} ${holo ? (hangar ? 'da (fuer den Hangar)' : 'DA') : 'fehlt'}`);

  // [2]
  let summe = 0;
  for (const [w, l] of verweise) {
    summe += l.length;
    if (l.length) fail(`[2] ${l.length} Dateien mit ${w}, z. B. ${l.slice(0, 3).join(', ')}`);
  }
  console.log(`  [2] ${gelesen.length} Seiten, Skripte und Listen gelesen (Hangar ausgenommen): ${summe} 3D-Verweise in ${DREI_D_VERWEISE.length} Arten`);

  // [3]
  if (mitAdresse) fail(`[3] ${mitAdresse} Datenblaetter nennen in #holodata noch eine Modell-Adresse`);
  if (mitKasten) fail(`[3] ${mitKasten} Datenblaetter tragen in #holodata noch den Modellkasten (mesh)`);
  if (mitPorts < MIN_DATENBLAETTER) fail(`[3] ${mitPorts} Datenblaetter mit Konsolendaten (#holodata mit Ports), Klinke ${MIN_DATENBLAETTER} — Daten der Konsole mit dem Hologramm verloren?`);
  console.log(`  [3] ${datenblaetter} Datenblaetter mit #holodata: ${mitPorts} mit Ports (Klinke ${MIN_DATENBLAETTER}), ${mitAdresse} mit Modell-Adresse, ${mitKasten} mit Modellkasten`);
} else {
  // [4]
  for (const f of ['item3d.json', 'assets/item3d.js', 'assets/holo-viewer.js']) {
    if (!existsSync(resolve(DIST, f))) fail(`[4] dist/${f} fehlt im Bau mit VB_3D=1`);
  }
  const netzDateien = dateien.filter((f) => f.startsWith(DREI_D_HOLO_DIR) && f.endsWith('.glb'));
  let netze = 0;
  for (const f of netzDateien) {
    const fd = openSync(resolve(DIST, f), 'r');
    try {
      const header = Buffer.alloc(20);
      const n = readSync(fd, header, 0, header.length, 0);
      if (n !== header.length || header.toString('ascii', 0, 4) !== 'glTF' ||
          header.readUInt32LE(4) !== 2 || header.readUInt32LE(8) !== fstatSync(fd).size ||
          header.readUInt32LE(12) < 4 || header.readUInt32LE(12) + 20 > header.readUInt32LE(8) ||
          header.toString('ascii', 16, 20) !== 'JSON') {
        fail('[4] Ungültiger GLB-Kopf: dist/' + f);
      } else {
        netze++;
      }
    } finally {
      closeSync(fd);
    }
  }
  if (netze < 200) fail(`[4] dist/${DREI_D_HOLO_DIR} hat ${netze} Netze, Klinke 200`);
  if (mitAdresse < MIN_DATENBLAETTER) fail(`[4] ${mitAdresse} Datenblaetter mit Modell-Adresse, Klinke ${MIN_DATENBLAETTER}`);
  console.log(`  [4] Betrachter und Liste nachgesehen, ${netze} Netze, ${mitAdresse} von ${datenblaetter} Datenblaettern mit Modell-Adresse (Klinke ${MIN_DATENBLAETTER})`);
}

if (html.length < MIN_SEITEN) fail(`gelesen: ${html.length} Seiten, Klinke ${MIN_SEITEN} — unvollstaendiger Bau?`);
console.log(`  Selbstauskunft: ${html.length} Seiten (Klinke ${MIN_SEITEN}), ${datenblaetter} Datenblaetter mit #holodata`);

if (fehler.length) {
  console.error(`\nFEHLER: ${fehler.length}`);
  for (const m of fehler) console.error('  ✗ ' + m);
  process.exit(1);
}
console.log('verify-3d-schalter: ALLE ZUSICHERUNGEN ERFUELLT ✓');
