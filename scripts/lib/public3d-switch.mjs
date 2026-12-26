/* ============================================================
   public3d-switch.mjs — oeffentliche 3D-Modelle nur auf ausdruecklichen Wunsch.

   ANLASS (22.12.2026): Krisz laesst die oeffentlichen 3D-Modelle vorerst
   ausblenden und nicht mehr ausliefern. Code und Dateien bleiben im Repo
   und im Speicher; zurueck kommt alles ueber diesen Schalter beim Bauen,
   nie ueber einen Schalter fuer Besucher.

     VB_3D=1   Items in 3D (Item-, Blueprint-Seite, Items-Werkbank) und das
               Schiffs-Hologramm auf dem Datenblatt wie bis zum 22.12.2026
     sonst     (Standard in BEIDEN Bauten, live und Vorschau):
               · kein „In 3D ansehen“, kein 3D-Dialog, keine Modell-Liste
                 /item3d.json, kein Betrachter assets/item3d.js
               · Datenblatt ohne Hologramm-Modus, ohne Modell-Adresse in
                 #holodata (die Daten der Konsole bleiben) und ohne
                 assets/holo-viewer.js
               · dist/holo/ (die Schiffsnetze) faellt weg, ausser der Bau
                 traegt den Hangar: der laedt dieselben Netze und bleibt im
                 Vorschau-Bau unveraendert (scripts/lib/hangar-switch.mjs)

   Was bleibt: Vorschaubilder der Item-Karten (/item-bilder.json, 2D),
   Schiffsbilder, Videos und alle Datenblaetter.

   Die Modelle der Items liegen nicht in dist/, sondern im Speicher hinter
   items.verse-base.com. Ob sie dort ausgeliefert werden, entscheidet kein
   Bau, sondern die Einstellung des Speichers bei Cloudflare
   (docs/entwicklung.md, Abschnitt „Oeffentliche 3D-Modelle“); check:3d-aus
   prueft Seite und Speicher von aussen.

   Gelesen von: src/lib/public3d.ts (Bauzeit der Seiten),
   scripts/_3d-switch.mjs (raeumt dist/ nach dem Bau),
   scripts/_write-build-stamp.mjs (dist/build.json public3d),
   scripts/verify-3d-schalter.mjs und scripts/verify-item3d.mjs (Tore).
   ============================================================ */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** true, wenn dieser Bau die oeffentlichen 3D-Modelle zeigt. */
export const oeffentlich3dImBau = (env = process.env) => env?.VB_3D === '1';

/** Was ohne 3D nicht in dist/ stehen darf, relativ zu dist/. */
export const DREI_D_DIST_FILES = /^item3d\.json$|^assets\/(?:item3d|holo-viewer)\.js$/;
/** Die Schiffsnetze; fallen nur weg, wenn auch der Hangar fehlt. */
export const DREI_D_HOLO_DIR = 'holo/';

/** Verweise einer Seite auf ein 3D-Modell oder einen 3D-Betrachter. Ohne
 *  3D darf keine ausgelieferte Seite einen davon tragen (Hangar-Seiten
 *  ausgenommen, die gibt es nur im Vorschau-Bau). */
export const DREI_D_VERWEISE = [
  ['Item-Betrachter', /\/assets\/item3d\.js/],
  ['Modell-Liste', /\/item3d\.json/],
  ['Alte Hangar-Modell-Liste', /\/(?:assets\/)?hangar-item3d\.(?:json|js)/],
  ['3D-Dialog', /<dialog\b[^>]*\bdata-i3d\b/],
  ['Knopf „In 3D ansehen“', /\bdata-i3d-auf\b/],
  ['Item-Modell im Speicher', /items\.verse-base\.com\/m\//],
  ['Hologramm-Betrachter', /\/assets\/holo-viewer\.js/],
  ['Schiffsnetz', /\/holo\/[\w.-]+\.glb/],
  ['Hologramm von FleetYards', /flight_holo\.glb/],
  ['3D-Umschalter', /\bid="btn3d"/],
];

/** Liest den Stempel dist/build.json. Ohne eindeutigen Wert (true/false)
 *  bricht er ab: ein Tor, das den falschen Zweig waehlt, prueft nichts. */
export function oeffentlich3dImArtefakt(distDir = 'dist') {
  const wert = JSON.parse(readFileSync(join(distDir, 'build.json'), 'utf8')).public3d;
  if (typeof wert !== 'boolean') {
    throw new Error(`dist/build.json nennt public3d=${JSON.stringify(wert)} statt true/false — Stempel aus einem Bau vor dem 3D-Schalter? Neu bauen.`);
  }
  return wert;
}
