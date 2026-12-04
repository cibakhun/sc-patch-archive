// fetch-uex-markt.mjs — holt die Durchschnittspreise des UEX-Spielermarkts und
// schreibt deterministisch src/data/uex-markt.json.
//
// Wofuer (Krisz 03.12.2026): Items, die kein Shop im Spiel fuehrt, bekommen den
// Durchschnittspreis der Spieler-Angebote auf UEX — klar als solcher benannt,
// mit Zahl der Angebote und Stand. Welche Zeile zu welchem Item gehoert,
// entscheidet scripts/lib/uex-markt.mjs beim Bau, nicht hier: der Katalog
// aendert sich mit jedem Datenlauf, die Zuordnung soll immer zum gebauten
// Katalog passen.
//
// QUELLE (gemessen 03.12.2026, Doku uexcorp.space/api/documentation):
//   GET https://api.uexcorp.space/2.0/marketplace_prices_averages_all
//   ein Datensatz je id_item + quality_tier + operation + currency + unit,
//   stuendlich neu. price_avg = Schnitt der aktiven Angebote, bei
//   listings_count 0 der Schnitt der letzten 30 Tage; price_avg_week /
//   price_avg_month = gleitende 7- und 30-Tage-Schnitte. Ohne Schluessel
//   abrufbar, ein Abruf je Lauf (Kontingent 172.800 am Tag). Freie Nutzung
//   laut Doku; die Werte sind Meldungen der Community.
//   UEX steht hinter Cloudflare und sperrt Rechenzentren (Cloud, CI): der
//   Lauf gehoert wie sync:item-prices auf einen Rechner mit gewoehnlicher IP.
//
// BEHALTEN wird nur, was die Seite als „Spielerpreis zum Kaufen“ zeigen darf:
//   operation sell   Angebote zum Verkauf (was ein Kaeufer zahlt), keine Gesuche
//   currency UEC     die Spielwaehrung (Verkaeufer schreiben „aUEC“ dazu)
//   unit unit        Preis je Stueck, keine Sets, Paare, Kisten
//
// Aufruf: node scripts/fetch-uex-markt.mjs              (npm run sync:markt)
//         node scripts/fetch-uex-markt.mjs --aus <datei> (gespeicherte Antwort)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPALTEN, WAREN_EINHEITEN } from './lib/uex-markt.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, '..', 'src', 'data', 'uex-markt.json');
const ENDPUNKT = '/2.0/marketplace_prices_averages_all';
const argv = process.argv.slice(2);
const ausDatei = argv.includes('--aus') ? argv[argv.indexOf('--aus') + 1] : null;
// --aus ohne Datei holte sonst still live und ueberschriebe die Datendatei (cubic #530).
if (argv.includes('--aus') && (!ausDatei || ausDatei.startsWith('--'))) {
  console.error('--aus braucht eine Datei: node scripts/fetch-uex-markt.mjs --aus <antwort.json>');
  process.exit(2);
}

let body;
if (ausDatei) {
  body = JSON.parse(readFileSync(resolve(ausDatei), 'utf8'));
} else {
  const res = await fetch(`https://api.uexcorp.space${ENDPUNKT}`);
  if (!res.ok) {
    console.error(`UEX ${ENDPUNKT}: HTTP ${res.status}${res.status === 403 ? ' — Cloudflare sperrt Rechenzentren; vom eigenen Rechner aus starten.' : ''}`);
    process.exit(1);
  }
  body = await res.json();
}
if (body?.status !== 'ok' || !Array.isArray(body.data)) {
  console.error(`UEX ${ENDPUNKT}: status ${body?.status ?? '?'} — Datei bleibt unveraendert.`);
  process.exit(1);
}

// null und '' sind keine Null (Number(null) === 0): sonst stuende eine fehlende
// Stufe als Q0 und eine fehlende Angebotszahl als 0 da (CodeRabbit #530).
const zahl = (v) => { if (v === null || v === undefined || (typeof v === 'string' && v.trim() === '')) return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
// UEX-Nummern sind ganze Zahlen > 0; eine kaputte Zeile kaeme sonst in Zuordnung
// und Link (cubic #530).
const uexNr = (v) => { const n = zahl(v); return Number.isInteger(n) && n > 0 ? n : null; };
const zeilen = [];
let verworfen = 0;
let neuester = 0;
const versionen = new Map();
// Waren (Regel 6 in scripts/lib/uex-markt.mjs): UEX-Eintraege, die Spieler
// auch je SCU oder cSCU anbieten, ueber alle Zeilen, nicht nur die behaltenen.
const ware = new Set();
for (const r of body.data) {
  if (WAREN_EINHEITEN.includes(r.unit) && uexNr(r.id_item)) ware.add(uexNr(r.id_item));
  if (r.operation !== 'sell' || r.currency !== 'UEC' || r.unit !== 'unit') continue;
  const idItem = uexNr(r.id_item), stufe = zahl(r.quality_tier), angebote = zahl(r.listings_count);
  const schnitt = zahl(r.price_avg), woche = zahl(r.price_avg_week), monat = zahl(r.price_avg_month);
  const name = typeof r.item_name === 'string' ? r.item_name.trim() : '';
  const uuid = typeof r.item_uuid === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r.item_uuid) ? r.item_uuid.toLowerCase() : null;
  if (!idItem || !name || !Number.isInteger(stufe) || stufe < 0 || stufe > 7 || !Number.isInteger(angebote) || angebote < 0 || !(schnitt > 0) || !(woche > 0) || !(monat > 0)) { verworfen++; continue; }
  zeilen.push([idItem, uuid, name, stufe, angebote, Math.round(schnitt), Math.round(woche), Math.round(monat)]);
  const t = zahl(r.date_modified);
  if (t && t > neuester) neuester = t;
  if (r.game_version) versionen.set(r.game_version, (versionen.get(r.game_version) ?? 0) + 1);
}
if (zeilen.length === 0 || !neuester) {
  console.error('UEX lieferte keine verwertbare Zeile — Datei bleibt unveraendert.');
  process.exit(1);
}
zeilen.sort((a, b) => a[0] - b[0] || a[3] - b[3]);
if (SPALTEN.length !== zeilen[0].length) throw new Error('Spalten passen nicht zu scripts/lib/uex-markt.mjs');

const out = {
  // Stand = juengste Aenderung bei UEX (date_modified), nicht der Abruf.
  stand: new Date(neuester * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z'),
  quelle: 'UEX Corp (uexcorp.space) — Spielermarkt, Durchschnitt der Verkaufsangebote je Item und Qualitätsstufe',
  endpunkt: ENDPUNKT,
  spielversion: [...versionen.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
  filter: 'operation=sell, currency=UEC, unit=unit',
  spalten: SPALTEN,
  // geliefert = gefiltert (andere operation/currency/unit) + behalten + verworfen
  zaehler: { geliefert: body.data.length, gefiltert: body.data.length - zeilen.length - verworfen, behalten: zeilen.length, verworfen },
  ware: [...ware].sort((a, b) => a - b),
  zeilen,
};
writeFileSync(OUT, JSON.stringify(out, null, 0).replace(/\],\[/g, '],\n[') + '\n');
console.log(`OK: ${OUT}`);
console.log(`  Stand ${out.stand} · Spielversion ${out.spielversion} · ${zeilen.length} Zeilen behalten (von ${body.data.length}: ${out.zaehler.gefiltert} andere Art/Waehrung/Einheit, ${verworfen} unvollstaendig) · ${out.ware.length} Waren (auch je SCU angeboten)`);
