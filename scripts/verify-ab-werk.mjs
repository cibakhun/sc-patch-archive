/* ============================================================
   verify-ab-werk.mjs — sagt jedes Item, das ab Werk auf einem Schiff
   sitzt, das auch?

   Krisz 03.12.2026, mit Bild der Werkbank: „hier sollte stehen ist im
   cyclon AA drin. wieso stehts nicht? löse das problem kategoriell auf der
   ganze seite“. Der EMP im Cyclone AA stand mit „Keine Handelsdaten“ da.
   Zwei Luecken: Die Seite verknuepfte die Serienbelegung nur ueber Name plus
   Groesse und nur fuer sieben Arten (Tanks, Werfer, Tuerme, Panzerung,
   Halter, Werkzeugarme, Teile ohne Werte fielen durch), und der Katalog-
   Eintrag „Tumbril Cyclone EMP Device“ ist ein alter Name — das Teil heisst
   im Spiel heute „TroMag Burst Generator“.

   Seitdem traegt der Katalog die Schiffe selbst (`werk`, alte Namen mit
   `werkAls`; Regel in scripts/lib/ab-werk.mjs, gerechnet in
   build-universal-db.mjs), und Seite, Werkbank, Kategorielisten und Wikelo
   lesen nur noch diese Angabe. Dieses Tor rechnet die Namensregel aus der
   Serienbelegung nach und prueft das gebaute Artefakt:

     [1] Serienbelegung: src/data/ship-klassen.json traegt je Klasse den
         Namen im Spiel (`namen`, datamine:loadouts), Klinke
     [2] Katalog (assets/ und dist/assets/universal-items.json): jedes Item,
         dessen Name ein Teil am Schiff traegt, nennt genau diese Schiffe;
         keins nennt Schiffe ohne Grund; jeder Schiffsname steht in
         src/data/vehicles.json (sonst verschwindet er still von der Seite)
     [3] Alte Namen: `werkAls` nur an Eintraegen ohne Spieldaten, der Name
         ist der eines Teils am Schiff, die Schiffe tragen dieses Teil
     [4] Zeugen: Tumbril Cyclone EMP Device (alter Name, Cyclone AA),
         TroMag Burst Generator, Internal Tank, Joker Defcon - Noise Launcher
     [5] Item-Seiten (dist/items, dist/de/items): Abschnitt „Ab Werk
         verbaut“ mit genau diesen Schiffen und der Weg „Ab Werk“ unter „So
         bekommst du es“; ohne `werk` kein solcher Abschnitt; alter Name mit
         Hinweis auf den heutigen
     [6] Werkbank (dist/items-wege.json, dist/de/items-wege.json): je Item
         dieselben Schiffe wie im Katalog

   Die Karte der Werkbank („Ab Werk“ statt „Keine Handelsdaten“) zeichnet
   erst das Skript im Browser; die prueft tests/e2e/items-werkbank.test.js.

   Schiene A: committete JSON und dist/, kein git, kein Netz, keine
   Spieldateien. Die Klasse eines alten Namens (Schluessel der global.ini)
   kennt nur der Datenlauf; [3] prueft deshalb, was ohne sie belegbar ist.

   Aufruf: node scripts/verify-ab-werk.mjs [--dist <pfad>]
   ============================================================ */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abWerkIndex, werkNachName, nameSchluessel } from './lib/ab-werk.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const DIST = arg('--dist') ? resolve(arg('--dist')) : resolve(ROOT, 'dist');
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

// Klinken (nur nach oben; nach unten nur per Commit, der die Ursache nennt).
// 03.12.2026, Datenlauf CL 13220821: 2.612 von 5.269 Klassen ab Werk mit
// Namen, 578 Items ab Werk, 16 davon unter altem Namen, 296 ohne jeden
// anderen Bezugsweg.
// 578 -> 577 (03.12.2026): „Seat" faellt mit #533 als Namensrest aus dem
// Katalog (Sitze sind im Spiel feste Schiffsteile, kein Item;
// scripts/lib/katalog-namensreste.mjs).
// 577 -> 565 und 16 -> 4 (03.12.2026): Krisz' Auswahl nimmt 692 Namen ohne
// Gegenstand im Spiel aus dem Katalog (scripts/lib/katalog-namensreste-
// auswahl.json), darunter 12 alte Namen mit `werkAls` (Werfer und Halter wie
// „Anvil Hornet F7A - Decoy Launcher“, „SNT-481 Missile Rack“, „EcoFlow“).
// Kein Ab-Werk-Wissen geht verloren: jedes ihrer Ziele („Anvil Decoy
// Launcher“, „MSD-481 Missile Rack“, „Eco-Flow“ …) steht mit Daten im Katalog
// und sitzt ab Werk auf denselben Schiffen. Der Neubau laesst sie ohnehin
// vor Schritt 6 aus (build-universal-db.mjs, Schritt 5).
// 565 -> 535 (22.12.2026, 5.0-Datenlauf 5.0.0-live.13468618): das Spiel nennt
// jede Schiffspanzerung „Hull Armor“; 41 Seiten „<Schiff> Ship Armor“ sind dort
// zusammengelegt (scripts/lib/item-namen-aliase.mjs), dazu „MPUV-1T/-1C Standard
// Flight Blade“ -> „MPUV Standard Flight Blade“ (43 weg). Neu ab Werk 13, u. a.
// Hull Armor, Pelican Cargo Bed, Raptor Rubbish Pod, Salvage Arm Left/Right.
// Kein Ab-Werk-Wissen geht verloren: „Hull Armor“ fuehrt je Ausfuehrung ihre Schiffe.
// Gleiche Ursache fuer MIN_SEITEN 986 -> 918 und MIN_WEGE 1130 -> 1070 (EN + DE).
const MIN_KLASSEN_NAMEN = 2612;
const MIN_AB_WERK = 535;
const MIN_ALTE_NAMEN = 4;
// [5] Item-Seiten mit Abschnitt „Ab Werk verbaut“, EN + DE (03.12.2026: 982,
// vorher 554 ueber Name plus Groesse; 986 nach dem Merge von #529/#533)
const MIN_SEITEN = 918;
// [6] Eintraege der Werkbank mit Schiffen ab Werk, EN + DE. 1156 -> 1154
// (03.12.2026): „Seat" faellt mit #533 als Namensrest aus dem Katalog, EN + DE.
// 1154 -> 1130 (03.12.2026): die 12 alten Namen aus Krisz' Auswahl (oben), EN + DE.
const MIN_WEGE = 1070;

const fehler = [];
const warnungen = [];
const liste = (a, n = 5) => a.slice(0, n).join(', ') + (a.length > n ? ` … (+${a.length - n})` : '');
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// --- [1] Serienbelegung -------------------------------------------------
const klassen = readJson(resolve(ROOT, 'src', 'data', 'ship-klassen.json'));
const loadouts = readJson(resolve(ROOT, 'src', 'data', 'ship-loadouts.json'));
const vehicles = readJson(resolve(ROOT, 'src', 'data', 'vehicles.json'));
const nNamen = Object.keys(klassen.namen ?? {}).length;
console.log(`[1] Serienbelegung: ${Object.keys(klassen.ships ?? {}).length} Schiffe, ${klassen.klassen} Klassen, ${nNamen} mit Namen im Spiel (Klinke ${MIN_KLASSEN_NAMEN})`);
if (nNamen < MIN_KLASSEN_NAMEN) fehler.push(`[1] src/data/ship-klassen.json nennt nur fuer ${nNamen} Klassen den Namen im Spiel (Klinke ${MIN_KLASSEN_NAMEN}) — npm run datamine:loadouts mit dem aktuellen Skript laufen lassen (Feld \`namen\`)`);
const idx = abWerkIndex(klassen, loadouts, vehicles);
const fahrzeugNamen = new Set((vehicles.vehicles ?? []).map((v) => v.name));
const fahrzeugSchluessel = new Set([...fahrzeugNamen].map(nameSchluessel));

// --- [2] + [3] Katalog --------------------------------------------------
function pruefeKatalog(pfad, wo) {
  const db = readJson(pfad);
  const items = db.items ?? [];
  let mitWerk = 0, alt = 0, nurWerk = 0;
  const fehlt = [], zuviel = [], anders = [], unbekannt = [], altFalsch = [];
  for (const it of items) {
    const soll = fahrzeugSchluessel.has(nameSchluessel(it.name)) ? [] : werkNachName(it.name, idx);
    const ist = it.werk ?? [];
    if (ist.length) mitWerk++;
    if (ist.length && !(it.obtain ?? []).length) nurWerk++;
    for (const s of ist) if (!fahrzeugNamen.has(s)) unbekannt.push(`${it.id}: ${s}`);
    if (it.werkAls) {
      alt++;
      // [3] Alter Name: nur ohne Spieldaten, ohne eigenes Teil gleichen
      // Namens, und die Schiffe tragen ein Teil des heutigen Namens.
      const heute = werkNachName(it.werkAls, idx);
      if (it.game) altFalsch.push(`${it.id}: traegt Spieldaten, ist also kein alter Name`);
      else if (soll.length) altFalsch.push(`${it.id}: ein Teil traegt den Namen heute noch (${soll.length} Schiffe)`);
      else if (nameSchluessel(it.werkAls) === nameSchluessel(it.name)) altFalsch.push(`${it.id}: heutiger Name gleich dem alten`);
      else if (!heute.length) altFalsch.push(`${it.id}: „${it.werkAls}“ traegt kein Teil am Schiff`);
      else if (!ist.length || ist.some((s) => !heute.includes(s))) altFalsch.push(`${it.id}: Schiffe [${liste(ist, 3)}] tragen kein „${it.werkAls}“`);
      continue;
    }
    if (gleich(ist, soll)) continue;
    if (!ist.length) fehlt.push(`${it.name} (${soll.length} Schiffe, z. B. ${soll[0]})`);
    else if (!soll.length) zuviel.push(`${it.name} (${ist.length})`);
    else anders.push(`${it.name}: ${ist.length} statt ${soll.length}`);
  }
  console.log(`[2] ${wo}: ${items.length} Items, ${mitWerk} ab Werk (Klinke ${MIN_AB_WERK}), davon ${nurWerk} ohne anderen Bezugsweg   ohne Schiffe, obwohl ein Teil so heisst — Soll: 0   Ist: ${fehlt.length}`);
  console.log(`[3] ${wo}: ${alt} unter altem Namen (Klinke ${MIN_ALTE_NAMEN})   unbelegt — Soll: 0   Ist: ${altFalsch.length}`);
  if (fehlt.length) fehler.push(`[2] ${wo}: ${fehlt.length} Item(s) sitzen ab Werk auf Schiffen und sagen es nicht — npm run sync:items neu laufen lassen (build-universal-db.mjs, Schritt 6): ${liste(fehlt)}`);
  if (zuviel.length) fehler.push(`[2] ${wo}: ${zuviel.length} Item(s) nennen Schiffe ab Werk, obwohl kein Teil am Schiff so heisst: ${liste(zuviel)}`);
  if (anders.length) fehler.push(`[2] ${wo}: ${anders.length} Item(s) nennen andere Schiffe als die Serienbelegung — Katalog und src/data/ship-klassen.json aus verschiedenen Laeufen? ${liste(anders)}`);
  if (unbekannt.length) fehler.push(`[2] ${wo}: ${unbekannt.length} Schiffsname(n) stehen nicht in src/data/vehicles.json und fielen auf der Seite still weg: ${liste(unbekannt)}`);
  if (altFalsch.length) fehler.push(`[3] ${wo}: ${altFalsch.length} alte(r) Name(n) nicht belegt (Regel werkAlsAlterName in scripts/lib/ab-werk.mjs): ${liste(altFalsch)}`);
  if (mitWerk < MIN_AB_WERK) fehler.push(`[2] ${wo}: nur ${mitWerk} Items ab Werk (Klinke ${MIN_AB_WERK}) — Feld \`werk\` weggefallen oder Serienbelegung geschrumpft?`);
  if (alt < MIN_ALTE_NAMEN) fehler.push(`[3] ${wo}: nur ${alt} alte Namen (Klinke ${MIN_ALTE_NAMEN}) — Feld \`werkAls\` weggefallen?`);
  return items;
}

const katalog = pruefeKatalog(resolve(ROOT, 'assets', 'universal-items.json'), 'assets/universal-items.json');
const distKatalogPfad = resolve(DIST, 'assets', 'universal-items.json');
const distKatalog = existsSync(distKatalogPfad) ? pruefeKatalog(distKatalogPfad, 'dist/assets/universal-items.json') : null;
if (!distKatalog) fehler.push('dist/assets/universal-items.json fehlt — erst bauen (npm run build), dann pruefen');

// --- [4] Zeugen ---------------------------------------------------------
{
  const nach = new Map(katalog.map((it) => [it.name, it]));
  const zeuge = (name, pruef, was) => {
    const it = nach.get(name);
    const ok = it && pruef(it);
    console.log(`[4] Zeuge ${name}: ${ok ? 'ok' : 'FEHLT'} (${was})`);
    if (!ok) fehler.push(`[4] Zeuge ${name}: erwartet ${was}, gefunden ${it ? `werk [${liste(it.werk ?? [], 3)}], werkAls ${it.werkAls ?? '—'}` : 'kein Eintrag'}`);
  };
  zeuge('Tumbril Cyclone EMP Device', (it) => it.werkAls === 'TroMag Burst Generator' && (it.werk ?? []).includes('Cyclone AA'), 'alter Name von „TroMag Burst Generator“, ab Werk im Cyclone AA');
  zeuge('TroMag Burst Generator', (it) => (it.werk ?? []).includes('Cyclone AA'), 'ab Werk im Cyclone AA');
  zeuge('Internal Tank', (it) => (it.werk ?? []).length >= 150, 'ab Werk auf mindestens 150 Schiffen');
  zeuge('Joker Defcon - Noise Launcher', (it) => (it.werk ?? []).length >= 50, 'ab Werk auf mindestens 50 Schiffen');
}

// --- [5] Item-Seiten ----------------------------------------------------
const SERIE = /<section class="dp-sec" id="serie"[^>]*>([\s\S]*?)<\/section>/;
const CHIP = /<a class="dp-chip"[^>]*>([\s\S]*?)<\/a>/g;
const ENT = { '&amp;': '&', '&#39;': "'", '&quot;': '"', '&lt;': '<', '&gt;': '>' };
// Sichtbarer Text eines Chips, nur zum Vergleichen und Melden (die Ausgabe geht
// in die Konsole, nie zurueck in eine Seite). Tags fallen per Zeichenlauf weg
// statt per Regex (CodeQL haelt <[^>]+> fuer unvollstaendig bereinigt), wie in
// verify-missionstitel.mjs; sichtbare spitze Klammern werden zu ‹ ›.
const ohneTags = (h) => {
  let aus = '';
  let drin = false;
  for (const c of h) {
    if (c === '<') drin = true;
    else if (c === '>') drin = false;
    else if (!drin) aus += c;
  }
  return aus;
};
const text = (s) => ohneTags(s).replace(/&(?:amp|#39|quot|lt|gt);/g, (e) => ENT[e])
  .replace(/</g, '‹').replace(/>/g, '›').trim();
if (distKatalog && existsSync(resolve(DIST, 'items'))) {
  let seiten = 0, mitSerie = 0;
  const abw = [];
  for (const p of ['', 'de/']) {
    for (const it of distKatalog) {
      const f = resolve(DIST, `${p}items`, `${it.id}.html`);
      if (!existsSync(f)) continue;
      seiten++;
      const html = readFileSync(f, 'utf8');
      const m = SERIE.exec(html);
      const ist = m ? [...m[1].matchAll(CHIP)].map((x) => text(x[1])).sort((a, b) => a.localeCompare(b, 'en')) : [];
      const soll = [...(it.werk ?? [])].sort((a, b) => a.localeCompare(b, 'en'));
      const seite = `/${p}items/${it.id}.html`;
      if (m) mitSerie++;
      if (!gleich(ist, soll)) { abw.push(`${seite}: Ab Werk [${liste(ist, 3)}] statt [${liste(soll, 3)}]`); continue; }
      const weg = /data-weg="ab-werk"/.test(html);
      if (soll.length && !weg) abw.push(`${seite}: kein Weg „Ab Werk“ unter „So bekommst du es“`);
      if (!soll.length && weg) abw.push(`${seite}: Weg „Ab Werk“ ohne Schiffe im Katalog`);
      if (it.werkAls && !/data-werk-als/.test(html)) abw.push(`${seite}: alter Name ohne Hinweis auf „${it.werkAls}“`);
    }
  }
  console.log(`[5] Item-Seiten EN + DE: ${seiten}, mit Abschnitt „Ab Werk verbaut“: ${mitSerie} (Klinke ${MIN_SEITEN})   abweichend — Soll: 0   Ist: ${abw.length}`);
  if (abw.length) fehler.push(`[5] ${abw.length} Item-Seite(n) zeigen ab Werk anders als der Katalog — stockShips() in src/lib/itemLinks.ts, Bezugswege.astro, ItemDetail.astro: ${liste(abw, 4)}`);
  if (mitSerie < MIN_SEITEN) fehler.push(`[5] nur ${mitSerie} Item-Seiten mit Abschnitt „Ab Werk verbaut“ (Klinke ${MIN_SEITEN}) — id="serie" umbenannt oder stockShips() leer?`);
} else if (distKatalog) {
  fehler.push('[5] dist/items fehlt — erst bauen (npm run build), dann pruefen');
}

// --- [6] Werkbank -------------------------------------------------------
if (distKatalog) {
  let eintraege = 0;
  const abw = [];
  for (const p of ['', 'de/']) {
    const f = resolve(DIST, `${p}items-wege.json`);
    if (!existsSync(f)) { fehler.push(`[6] dist/${p}items-wege.json fehlt — die Items-Werkbank ist nicht im Bau`); continue; }
    const wege = readJson(f);
    if (wege.i.length !== distKatalog.length) { fehler.push(`[6] dist/${p}items-wege.json: ${wege.i.length} Eintraege, Katalog ${distKatalog.length}`); continue; }
    distKatalog.forEach((it, k) => {
      const ist = (wege.i[k]?.s ?? []).map((x) => x[0]).sort((a, b) => a.localeCompare(b, 'en'));
      const soll = [...(it.werk ?? [])].sort((a, b) => a.localeCompare(b, 'en'));
      if (ist.length) eintraege++;
      if (!gleich(ist, soll)) abw.push(`/${p}items-wege.json ${it.id}: [${liste(ist, 3)}] statt [${liste(soll, 3)}]`);
    });
  }
  console.log(`[6] Werkbank EN + DE: ${eintraege} Eintraege mit Schiffen ab Werk (Klinke ${MIN_WEGE})   abweichend — Soll: 0   Ist: ${abw.length}`);
  if (abw.length) fehler.push(`[6] ${abw.length} Eintrag/Eintraege der Werkbank nennen andere Schiffe als der Katalog — eintrag() in src/lib/itemsWerkbankWege.ts: ${liste(abw, 4)}`);
  if (eintraege < MIN_WEGE) fehler.push(`[6] nur ${eintraege} Eintraege der Werkbank mit Schiffen ab Werk (Klinke ${MIN_WEGE}) — Feld \`s\` in items-wege.json weggefallen?`);
}

for (const w of warnungen) console.warn(`  WARNUNG ${w}`);
if (fehler.length) {
  console.error(`\nverify-ab-werk: ${fehler.length} FEHLER`);
  for (const f of fehler) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`\nverify-ab-werk gruen — ${katalog.filter((i) => i.werk).length} Items ab Werk, ${katalog.filter((i) => i.werkAls).length} unter altem Namen, ${warnungen.length} Warnung(en).`);
