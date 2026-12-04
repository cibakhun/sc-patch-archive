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

   Was still kaputtgehen kann: ein Datenlauf mit altem Bauskript legt die
   Reste wieder an (die Werkbank zeigt dann wieder leere Kacheln); eine
   Kategorie-Listenseite fuehrt sie weiter als Zeile; die Regel verliert
   ihren Anlass (das Spiel streicht die Texte), und niemand merkt es.

     [1] Regeln in sich stimmig: jede mit Muster, Art und Anlass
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
import { NAMENSRESTE, namensrest, istNamensrest } from './lib/katalog-namensreste.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const DIST = arg('--dist') ? resolve(arg('--dist')) : resolve(ROOT, 'dist');

// Klinken (nur nach oben; nach unten nur per Commit, der die Ursache nennt).
const MIN_KATALOG = 9000; // 03.12.2026: 9.388 Items nach dem Auslassen der 74 Sitz-Reste
const MIN_ZEILEN = 18000; // Zeilen aller Kategorie-Listenseiten, EN + DE (03.12.2026: 2 x 9.388)

const fehler = [];
const liste = (xs, n = 8) => xs.slice(0, n).join(', ') + (xs.length > n ? ` … (+${xs.length - n})` : '');

console.log(`verify-katalog-namensreste: ${NAMENSRESTE.length} Regel(n) in scripts/lib/katalog-namensreste.mjs`);

// [1]
console.log('\n[1] Regeln in sich stimmig');
const regelFehler = [];
if (!NAMENSRESTE.length) regelFehler.push('keine Regel — dann gehoeren Modul, Nachzug und Tor gestrichen, nicht leer gelassen');
NAMENSRESTE.forEach((r, i) => {
  if (!(r.re instanceof RegExp)) regelFehler.push(`Regel ${i + 1}: kein Muster`);
  if (!String(r.art ?? '').trim()) regelFehler.push(`Regel ${i + 1}: keine Art`);
  if (String(r.anlass ?? '').trim().length < 20) regelFehler.push(`Regel ${i + 1}: Anlass fehlt oder ist zu knapp — jede Ausnahme nennt, warum sie gilt`);
});
console.log(`    Regeln: ${NAMENSRESTE.length}   Widersprueche — Soll: 0   Ist: ${regelFehler.length}`);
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
