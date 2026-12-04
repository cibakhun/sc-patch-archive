/* ============================================================
   verify-laden-art.mjs — haengen die Laeden am Teil, das sie verkaufen?

   Die Kaufpreise kommen je Name aus src/data/item-prices.json, jede Zeile
   mit der Kategorie der Preisquelle. Der Name allein reicht nicht: im Spiel
   heissen zwei verschiedene Teile „RN-7s“, die Tankduese (DockingCollar) und
   der Tankarm der Starfarer (ToolArm). Bis zum 03.12.2026 standen die 48
   Laeden der Duese am Arm (Krisz: „kann man diesen Toolarm wirklich
   kaufen?“). Seitdem bindet scripts/build-universal-db.mjs die Laeden nach
   der Regel in scripts/lib/laden-art.mjs: eine Kategorie gehoert zu der Art
   im Spiel (AttachDef.Type), die ihre Items tragen.

     [1] Katalog (assets/ und das Artefakt dist/assets/): je Name und
         Kategorie der Preisquelle — passt keine Art, steht keiner ihrer
         Laeden am Eintrag (FEHLER); passt nur ein Teil der Ausfuehrungen,
         tragen genau diese die Marke `laden` (FEHLER sonst). Laeden ohne
         passendes Item und unbekannte Kategorien: WARNUNG (die Preisquelle
         ordnet anders ein als das Spiel, das ist nie unser Fehler)
     [2] Seiten (dist/, EN und DE): eine Item-Seite mit Ausfuehrungen nennt
         die Ausfuehrungen der Laeden (data-laden-ausf) genau dann, wenn eine
         die Marke traegt, und mit so vielen Namen, wie Marken da sind
     [3] Zeuge RN-7s: zwei Ausfuehrungen, die Duese (DockingCollar) mit Laeden,
         der Tankarm (ToolArm) ohne
     [4] Ausnahmen (AUSNAHMEN in laden-art.mjs): jede wird gebraucht, sonst
         FEHLER (Zombie)
     [5] Klinke fuer gepruefte Namen

   Schiene A: committete JSON und dist/, kein git, kein Netz.

   Aufruf:
     node scripts/verify-laden-art.mjs [--dist <Ordner>]
   ============================================================ */
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ladenZuordnung, LADEN_ARTEN, AUSNAHMEN } from './lib/laden-art.mjs';
import { katalogName } from './lib/item-namen-aliase.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const arg = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
const DIST = arg('--dist') ? resolve(arg('--dist')) : resolve(ROOT, 'dist');

// Klinke: Namen x Kategorie mit Laeden und Art im Spiel, gegen die Art geprueft
// (03.12.2026: 2825, Preisquelle vom 12.11.2026)
const LADEN_MIN = 2800;

const fehler = [];
const warnung = [];
const liste = (xs, n = 6) => xs.slice(0, n).join('; ') + (xs.length > n ? ` … (+${xs.length - n})` : '');

// Preisquelle: je Katalogname die Kategorien mit ihren Laden-Zeilen
const preise = JSON.parse(readFileSync(resolve(ROOT, 'src', 'data', 'item-prices.json'), 'utf8'));
const quelle = new Map();
for (const info of Object.values(preise.items)) {
  if (!info?.name || !info.rows?.length) continue;
  const k = katalogName(info.name).toLowerCase();
  if (!quelle.has(k)) quelle.set(k, new Map());
  const kats = quelle.get(k);
  if (!kats.has(info.category)) kats.set(info.category, new Set());
  for (const r of info.rows) kats.get(info.category).add(`${r.loc}\u0000${r.price}`);
}
console.log(`verify:laden-art — Preisquelle ${preise.fetchedAt ?? '?'}: ${quelle.size} Namen mit Laeden`);

const ausnahmeGenutzt = new Set();
function pruefeKatalog(kat, wo) {
  let geprueft = 0, ungeprueft = 0, gebunden = 0;
  const falsch = [], marken = [], zurueck = [], unbekannt = new Set();
  for (const it of kat.items) {
    const kats = quelle.get(it.name.toLowerCase());
    if (!kats) continue;
    const zeilen = new Set((it.obtain || []).filter((o) => o.kind === 'shop').map((o) => `${o.loc}\u0000${o.price}`));
    const soll = new Set();
    for (const [kategorie, zs] of kats) {
      const z = ladenZuordnung(it.name, kategorie, it.game);
      if (!z.pruefbar) {
        ungeprueft++;
        if (!LADEN_ARTEN[kategorie]) unbekannt.add(kategorie);
        continue;
      }
      geprueft++;
      if (z.ausnahme) ausnahmeGenutzt.add(it.name);
      if (!z.passt) {
        const da = [...zs].filter((x) => zeilen.has(x)).length;
        // Teilt eine passende Kategorie dieselben Laeden, sind sie dort belegt
        const anders = [...kats].some(([k2, zs2]) => k2 !== kategorie && ladenZuordnung(it.name, k2, it.game).passt && [...zs].some((x) => zs2.has(x)));
        if (da && !anders) falsch.push(`${it.name} [${(it.game?.variants ?? []).map((v) => v.gameType ?? it.game.gameType).join('/') || it.game?.gameType}] zeigt ${da} Laeden der Kategorie „${kategorie}“`);
        else zurueck.push(`${it.name} (${kategorie}, Art ${[...new Set((it.game?.variants ?? [{}]).map((v) => v.gameType ?? it.game.gameType))].join('/')})`);
        continue;
      }
      if (z.ausf) { gebunden++; for (const i of z.ausf) soll.add(i); }
    }
    const ist = new Set((it.game?.variants ?? []).map((v, i) => (v.laden ? i : -1)).filter((i) => i >= 0));
    if ([...soll].sort().join() !== [...ist].sort().join()) marken.push(`${it.name}: Marke laden an Ausfuehrung [${[...ist].join(', ')}], Regel verlangt [${[...soll].join(', ')}]`);
  }
  // Marken an Eintraegen ohne Laeden der Preisquelle
  for (const it of kat.items) {
    if (quelle.has(it.name.toLowerCase())) continue;
    if ((it.game?.variants ?? []).some((v) => v.laden)) marken.push(`${it.name}: Marke laden ohne Laeden in der Preisquelle`);
  }
  console.log(`\n[1] ${wo}universal-items.json: ${geprueft} Namen x Kategorie gegen die Art im Spiel geprueft (Klinke ${LADEN_MIN}), ${ungeprueft} ohne Art im Spiel oder mit unbekannter Kategorie, ${gebunden} an einzelne Ausfuehrungen gebunden`);
  console.log(`    Laeden am falschen Teil — Soll: 0   Ist: ${falsch.length}`);
  console.log(`    Marken laden abweichend — Soll: 0   Ist: ${marken.length}`);
  if (falsch.length) fehler.push(`[1] ${wo}: ${falsch.length} Eintrag/Eintraege zeigen Laeden einer Kategorie, zu der keine ihrer Arten passt — ${liste(falsch)}`);
  if (marken.length) fehler.push(`[1] ${wo}: ${marken.length} Marke(n) laden weichen von der Regel ab — ${liste(marken)}`);
  if (geprueft < LADEN_MIN) fehler.push(`[1] ${wo}: nur ${geprueft} Namen gegen die Art geprueft, Klinke ${LADEN_MIN} — fehlt gameType im Katalog oder die Preisquelle?`);
  if (wo === 'assets/') {
    if (zurueck.length) warnung.push(`[1] ${zurueck.length} Name(n) mit Laeden, zu deren Kategorie keine Art im Spiel passt — zurueckgehalten (Preisquelle ordnet anders ein oder meint ein anderes Teil; ansehen, ggf. AUSNAHMEN) — ${liste(zurueck)}`);
    if (unbekannt.size) warnung.push(`[1] Kategorie(n) der Preisquelle ohne Eintrag in LADEN_ARTEN — ${[...unbekannt].join(', ')}`);
  }
  return kat;
}

const kAssets = pruefeKatalog(JSON.parse(readFileSync(resolve(ROOT, 'assets', 'universal-items.json'), 'utf8')), 'assets/');
const distKat = resolve(DIST, 'assets', 'universal-items.json');
let kDist = null;
if (existsSync(distKat)) kDist = pruefeKatalog(JSON.parse(readFileSync(distKat, 'utf8')), 'dist/assets/');
else fehler.push('[1] dist/assets/universal-items.json fehlt — erst bauen (npm run build), dann pruefen');

// [2] Seiten
let seiten = 0, mitZeile = 0;
const seitenFehler = [];
if (existsSync(resolve(DIST, 'items'))) {
  for (const it of (kDist ?? kAssets).items) {
    const vs = it.game?.variants ?? [];
    if (vs.length < 2) continue;
    const n = vs.filter((v) => v.laden).length;
    for (const p of ['', 'de/']) {
      const f = resolve(DIST, `${p}items/${it.id}.html`);
      if (!existsSync(f)) continue;
      seiten++;
      const html = readFileSync(f, 'utf8');
      // Die Zeile nennt jede Ausfuehrung in einem eigenen <b data-laden-kopf>:
      // ein Kopf darf selbst „ / “ tragen (Schiffe „325a / Arrow +27“).
      const m = /<p[^>]*data-laden-ausf[^>]*>([\s\S]*?)<\/p>/.exec(html);
      if (!n && m) seitenFehler.push(`/${p}items/${it.id}.html nennt Ausfuehrungen der Laeden, aber keine traegt die Marke`);
      if (n && !m) seitenFehler.push(`/${p}items/${it.id}.html nennt die Ausfuehrung der Laeden nicht (${n} Marke(n))`);
      if (n && m) {
        mitZeile++;
        const namen = (m[1].match(/<b[^>]*data-laden-kopf[^>]*>[^<]+<\/b>/g) ?? []).length;
        if (namen !== n) seitenFehler.push(`/${p}items/${it.id}.html nennt ${namen} Ausfuehrung(en) der Laeden, Marken: ${n}`);
      }
    }
  }
  console.log(`\n[2] Seiten mit Ausfuehrungen: ${seiten} (EN und DE), davon ${mitZeile} mit Zeile „Die Läden führen“`);
  if (seitenFehler.length) fehler.push(`[2] ${seitenFehler.length} Seite(n) — ${liste(seitenFehler)}`);
} else fehler.push('[2] dist/items fehlt — erst bauen (npm run build), dann pruefen');

// [3] Zeuge RN-7s
{
  const it = (kDist ?? kAssets).items.find((x) => x.name === 'RN-7s');
  const vs = it?.game?.variants ?? [];
  const art = (v) => v.gameType ?? it.game.gameType;
  const duese = vs.find((v) => art(v) === 'DockingCollar');
  const arm = vs.find((v) => art(v) === 'ToolArm');
  const laeden = (it?.obtain ?? []).filter((o) => o.kind === 'shop').length;
  console.log(`\n[3] Zeuge RN-7s: ${vs.length} Ausfuehrungen, Duese ${duese ? (duese.laden ? 'mit' : 'ohne') : 'fehlt'} Marke, Tankarm ${arm ? (arm.laden ? 'mit' : 'ohne') : 'fehlt'} Marke, ${laeden} Laeden`);
  if (!it || vs.length !== 2 || !duese || !arm) fehler.push('[3] RN-7s steht nicht als Duese und Tankarm im Katalog — fuehrt der Datenlauf die Tankduesen (DockingCollar/Fuel) nicht mehr?');
  else if (!duese.laden || arm.laden || !laeden) fehler.push(`[3] RN-7s: Laeden ${laeden}, Marke an der Duese ${!!duese.laden}, am Tankarm ${!!arm.laden} — die Laeden gehoeren zur Duese`);
}

// [4] Ausnahmen
const zombies = Object.keys(AUSNAHMEN).filter((n) => !ausnahmeGenutzt.has(n));
console.log(`\n[4] Ausnahmen: ${Object.keys(AUSNAHMEN).length}, davon gebraucht ${Object.keys(AUSNAHMEN).length - zombies.length}`);
for (const n of zombies) fehler.push(`[4] Ausnahme ohne Anlass: „${n}“ (${AUSNAHMEN[n].kategorie} / ${AUSNAHMEN[n].art}) — passt regulaer oder ist weggefallen, streichen`);

for (const w of warnung) console.log(`  WARNUNG ${w}`);
if (fehler.length) {
  console.error(`\nverify:laden-art: ${fehler.length} FEHLER`);
  for (const f of fehler) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log('\nOK — Laeden haengen am Teil ihrer Art');
