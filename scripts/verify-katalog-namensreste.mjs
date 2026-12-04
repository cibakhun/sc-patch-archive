/* ============================================================
   verify-katalog-namensreste.mjs — steht im Item-Katalog noch ein Name,
   hinter dem im Spiel kein Gegenstand steht?

   Anlass (Krisz 03.12.2026): „seats sind gefühlt nur da um datenloch zu
   füllen, ich clicke was an und es kommt gar kein info wirklich“. Die 74
   Sitz-Eintraege waren Namenstexte der Sprachdatei ohne Record; ein Sitz
   ist im Spiel ein festes Schiffsteil, kein Item. Regeln und Messung:
   scripts/lib/katalog-namensreste.mjs. build-universal-db.mjs laesst die
   Reste beim Neubau aus, scripts/namensreste-nachziehen.mjs nimmt sie aus
   dem committeten Katalog.

   Zweite Stufe (Krisz 03.12.2026, „okay hab ausgewählt“): von 1.137
   weiteren Namen dieser Art hat Krisz 692 als „raus“ markiert und 445 als
   „bleibt“; die Auswahl steht Name fuer Name in
   scripts/lib/katalog-namensreste-auswahl.json.

   Was still kaputtgehen kann: ein Datenlauf mit altem Bauskript legt die
   Reste wieder an (die Werkbank zeigt dann wieder leere Kacheln); eine
   Kategorie-Listenseite fuehrt sie weiter als Zeile; die Regel verliert
   ihren Anlass (das Spiel streicht die Texte), und niemand merkt es.

     [1] Regeln in sich stimmig: jede mit Muster, Art und Anlass; die
         Auswahl mit Stand, ohne leeren, doppelten oder zugleich
         „raus“ und „bleibt“ markierten Namen, und kein „bleibt“-Name
         trifft ein Muster
     [2] Katalog (assets/ und das Artefakt dist/assets/, das die
         Items-Werkbank laedt): kein Eintrag ist ein Namensrest. Eintraege,
         die zur Regel passen, aber Daten tragen, bleiben und werden genannt.
     [3] Zombie-Waechter: der Kopf des Katalogs zaehlt ausgelassene Reste
         (counts.catalogNamensreste). Fehlt der Zaehler, stammt der Katalog
         aus einem Bauskript vor der Regel; ist er 0, hat die Regel ihren
         Anlass verloren und gehoert gestrichen.
     [4] Kategorie-Listenseiten in dist/ (EN und DE): keine Zeile traegt
         den Namen eines Namensrests.

   Selbstauskunft: Regeln, Katalog-Items je Datei, gelesene Listenseiten
   und Zeilen; Klinken fuer Katalog-Items und Listenzeilen.
   Kein git, kein Netz, kein Kindprozess.

     node scripts/verify-katalog-namensreste.mjs [--dist <Ordner>]
   ============================================================ */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAMENSRESTE, AUSWAHL, AUSWAHL_RAUS, namensrest, istNamensrest } from './lib/katalog-namensreste.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const DIST = arg('--dist') ? resolve(arg('--dist')) : resolve(ROOT, 'dist');

// Klinken (nur nach oben; nach unten nur per Commit, der die Ursache nennt).
// 04.12.2026 gesenkt (9.000 -> 8.500, 18.000 -> 17.000): Krisz' Auswahl vom
// 03.12.2026 nimmt 692 weitere Namen ohne Gegenstand aus dem Katalog
// (9.282 -> 8.595 Items; 5 der Namen hatte der Etiketten-Schritt schon ausgelassen).
const MIN_KATALOG = 8500; // 04.12.2026: 8.595 Items nach Sitzen und Auswahl
const MIN_ZEILEN = 17000; // Zeilen aller Kategorie-Listenseiten, EN + DE (04.12.2026: 2 x 8.595)
// Krisz' Auswahl vom 03.12.2026: 692 „raus“ und 445 „bleibt“, zusammen 1.137
// durchgesehene Namen. Faellt ein „raus“-Name still aus der Liste, kommt sein
// leerer Eintrag beim naechsten Bau zurueck, und [2]-[4] erkennen ihn nicht
// mehr. Kleiner wird die Auswahl nur per Commit, der Krisz' neue Entscheidung nennt.
const MIN_AUSWAHL_RAUS = 692;
const MIN_AUSWAHL_GESAMT = 1137;

const fehler = [];
const liste = (xs, n = 8) => xs.slice(0, n).join(', ') + (xs.length > n ? ` … (+${xs.length - n})` : '');

// Nur Zeichenketten sind Namen: null oder eine Zahl in der JSON wuerde mit
// String() zu „null“/„42“ und liefe am Leer-Check vorbei; sie zaehlen als leer.
const alsName = (n) => (typeof n === 'string' ? n.trim() : '');
const namenAus = (teil) => Object.values(AUSWAHL[teil] ?? {}).flatMap((v) => (Array.isArray(v) ? v.map(alsName) : []));
const auswahlBleibt = namenAus('bleibt');
const auswahlRausRoh = namenAus('raus');
const keineListe = ['raus', 'bleibt'].flatMap((teil) => Object.entries(AUSWAHL[teil] ?? {}).filter(([, v]) => !Array.isArray(v)).map(([k]) => `${teil}/${k}`));
console.log(`verify-katalog-namensreste: ${NAMENSRESTE.length} Regel(n) in scripts/lib/katalog-namensreste.mjs, Auswahl vom ${AUSWAHL.stand ?? '(ohne Stand)'}: ${AUSWAHL_RAUS.size} raus, ${auswahlBleibt.length} bleibt`);

// [1]
console.log('\n[1] Regeln in sich stimmig');
const regelFehler = [];
if (!NAMENSRESTE.length) regelFehler.push('keine Regel — dann gehoeren Modul, Nachzug und Tor gestrichen, nicht leer gelassen');
NAMENSRESTE.forEach((r, i) => {
  if (!(r.re instanceof RegExp)) regelFehler.push(`Regel ${i + 1}: kein Muster`);
  if (!String(r.art ?? '').trim()) regelFehler.push(`Regel ${i + 1}: keine Art`);
  if (String(r.anlass ?? '').trim().length < 20) regelFehler.push(`Regel ${i + 1}: Anlass fehlt oder ist zu knapp — jede Ausnahme nennt, warum sie gilt`);
});
// Stand als echtes Datum: „2026-99-99“ hat die Ziffernform, aber keinen Tag.
const stand = String(AUSWAHL.stand ?? '');
const standDatum = /^\d{4}-\d{2}-\d{2}$/.test(stand) ? new Date(`${stand}T00:00:00Z`) : null;
if (!standDatum || Number.isNaN(standDatum.valueOf()) || standDatum.toISOString().slice(0, 10) !== stand) regelFehler.push(`Auswahl ohne gueltigen Stand (JJJJ-MM-TT, ist: ${stand || '—'}) — wann hat Krisz entschieden?`);
if (!AUSWAHL_RAUS.size) regelFehler.push('Auswahl ohne „raus“-Namen — dann gehoert sie gestrichen, nicht leer gelassen');
else if (AUSWAHL_RAUS.size < MIN_AUSWAHL_RAUS) regelFehler.push(`Auswahl: nur ${AUSWAHL_RAUS.size} „raus“-Namen (Klinke ${MIN_AUSWAHL_RAUS}) — ein Name fiel aus der Liste, sein leerer Eintrag kaeme zurueck in den Katalog; senken nur mit Krisz' Entscheidung im Commit`);
const auswahlGesamt = AUSWAHL_RAUS.size + new Set(auswahlBleibt.filter(Boolean)).size;
if (auswahlGesamt < MIN_AUSWAHL_GESAMT) regelFehler.push(`Auswahl: nur ${auswahlGesamt} durchgesehene Namen (Klinke ${MIN_AUSWAHL_GESAMT}) — ein Name fiel aus der Liste; senken nur mit Krisz' Entscheidung im Commit`);
const leer = [...auswahlRausRoh, ...auswahlBleibt].filter((n) => !n).length;
if (leer) regelFehler.push(`Auswahl: ${leer} leere(r) oder nicht als Text geschriebene(r) Name(n)`);
if (keineListe.length) regelFehler.push(`Auswahl: keine Namensliste unter ${liste(keineListe)}`);
const doppelt = (xs) => xs.filter((n, i) => n && xs.indexOf(n) !== i);
const doppeltRaus = doppelt(auswahlRausRoh), doppeltBleibt = doppelt(auswahlBleibt);
if (doppeltRaus.length) regelFehler.push(`Auswahl: doppelt unter „raus“: ${liste(doppeltRaus)}`);
if (doppeltBleibt.length) regelFehler.push(`Auswahl: doppelt unter „bleibt“: ${liste(doppeltBleibt)}`);
const beides = auswahlBleibt.filter((n) => AUSWAHL_RAUS.has(n));
if (beides.length) regelFehler.push(`Auswahl: zugleich „raus“ und „bleibt“: ${liste(beides)}`);
const bleibtTrifft = auswahlBleibt.filter((n) => NAMENSRESTE.some((r) => r.re.test(n)));
if (bleibtTrifft.length) regelFehler.push(`Auswahl: „bleibt“-Name trifft ein Muster und fiele trotzdem: ${liste(bleibtTrifft)}`);
console.log(`    Regeln: ${NAMENSRESTE.length}   Auswahl: ${AUSWAHL_RAUS.size} raus (Klinke ${MIN_AUSWAHL_RAUS}), ${auswahlGesamt} durchgesehen (Klinke ${MIN_AUSWAHL_GESAMT})   Widersprueche — Soll: 0   Ist: ${regelFehler.length}`);
if (regelFehler.length) fehler.push(`[1] ${liste(regelFehler)}`);

// [2] + [3]
console.log('\n[2] Katalog: kein Eintrag ist ein Namensrest');
const kataloge = [['assets/universal-items.json', resolve(ROOT, 'assets/universal-items.json')]];
const distKatalog = resolve(DIST, 'assets/universal-items.json');
if (existsSync(distKatalog)) kataloge.push(['dist/assets/universal-items.json', distKatalog]);
else fehler.push('[2] dist/assets/universal-items.json fehlt — erst bauen (npm run build), dann pruefen');
let kopf = null;
let datenNamen = null; // Namen, die zur Regel passen und Daten tragen (bleiben)
for (const [name, pfad] of kataloge) {
  const db = JSON.parse(readFileSync(pfad, 'utf8'));
  const items = Array.isArray(db.items) ? db.items : [];
  const reste = items.filter(istNamensrest);
  const mitDaten = items.filter((i) => namensrest(i.name) && !istNamensrest(i));
  console.log(`    ${name}: ${items.length} Items (Klinke ${MIN_KATALOG})   Namensreste — Soll: 0   Ist: ${reste.length}   passen zur Regel, tragen Daten und bleiben: ${mitDaten.length}`);
  if (items.length < MIN_KATALOG) fehler.push(`[2] ${name}: nur ${items.length} Items (Klinke ${MIN_KATALOG}) — leerer oder gekuerzter Katalog? Dann prueft [2] nichts`);
  if (reste.length) fehler.push(`[2] ${name}: ${reste.length} Namensrest(e) im Katalog — Datenlauf mit altem build-universal-db? node scripts/namensreste-nachziehen.mjs laufen lassen: ${liste(reste.map((i) => `"${i.name}" (${i.category})`))}`);
  if (mitDaten.length) console.log(`      bleiben: ${liste(mitDaten.map((i) => `"${i.name}"`))}`);
  if (!kopf) { kopf = db.counts ?? {}; datenNamen = new Set(mitDaten.map((i) => i.name)); }
}

console.log('\n[3] Zombie-Waechter: der Katalog zaehlt ausgelassene Reste');
const gezaehlt = kopf?.catalogNamensreste;
console.log(`    counts.catalogNamensreste — Soll: > 0   Ist: ${gezaehlt ?? '(fehlt)'}`);
if (gezaehlt == null) fehler.push('[3] counts.catalogNamensreste fehlt im Kopf von assets/universal-items.json — Katalog aus einem Bauskript vor der Regel? build-universal-db.mjs von staging nehmen oder node scripts/namensreste-nachziehen.mjs laufen lassen');
else if (!(gezaehlt > 0)) fehler.push('[3] counts.catalogNamensreste ist 0: kein Name der Sprachdatei trifft die Regel mehr — die Regel hat ihren Anlass verloren, in scripts/lib/katalog-namensreste.mjs streichen');

// [4]
console.log('\n[4] Kategorie-Listenseiten (EN + DE): keine Zeile mit dem Namen eines Namensrests');
const ZEILE = /<tr>\s*<td>\s*(?:<a [^>]*>([^<]*)<\/a>|<span [^>]*>([^<]*)<\/span>)\s*<\/td>/g;
// &amp; zuletzt, sonst wird „&amp;lt;“ doppelt entschluesselt.
const ent = (s) => s.replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
let seiten = 0, zeilen = 0;
const treffer = [];
for (const rel of ['items/category', 'de/items/category']) {
  const dir = join(DIST, rel);
  if (!existsSync(dir)) { fehler.push(`[4] ${rel}/ fehlt in dist — erst bauen`); continue; }
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.html'))) {
    const html = readFileSync(join(dir, f), 'utf8');
    if (!html.includes('dp-table--liste')) continue; // Weiterleitungs- oder Fremdseite
    seiten++;
    for (const m of html.matchAll(ZEILE)) {
      zeilen++;
      const n = ent(m[1] ?? m[2] ?? '');
      if (namensrest(n) && !datenNamen?.has(n)) treffer.push(`${rel}/${f}: "${n}"`);
    }
  }
}
console.log(`    Listenseiten: ${seiten}   Zeilen: ${zeilen} (Klinke ${MIN_ZEILEN})   Zeile mit Namensrest — Soll: 0   Ist: ${treffer.length}`);
if (zeilen < MIN_ZEILEN) fehler.push(`[4] nur ${zeilen} Zeilen auf den Listenseiten gelesen (Klinke ${MIN_ZEILEN}) — Markup von src/components/ItemListing.astro geaendert? Dann liest [4] nichts mehr`);
if (treffer.length) fehler.push(`[4] ${treffer.length} Listenzeile(n) mit Namensrest: ${liste(treffer)}`);

if (fehler.length) {
  console.error(`\nverify-katalog-namensreste: ${fehler.length} FEHLER`);
  for (const f of fehler) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`\nverify-katalog-namensreste gruen — kein Name ohne Gegenstand im Spiel steht als Item im Katalog (${gezaehlt} ausgelassen).`);
