// fetch-uex-markt.mjs — holt die Verkaufsangebote des UEX-Spielermarkts, rechnet
// den Durchschnitt je Item und Qualitaetsstufe aus den offenen Angeboten der
// letzten 30 Tage und schreibt deterministisch src/data/uex-markt.json.
//
// Wofuer (Krisz 03.12.2026): Items, die kein Shop im Spiel fuehrt, bekommen den
// Durchschnittspreis der Spieler-Angebote auf UEX — klar als solcher benannt,
// mit Zahl der Angebote und Stand. Seit 04.12.2026 nur aus Angeboten der
// letzten 30 Tage: „es soll nur die aktuelsten angebote nehmen, nichts was
// länger als ein monat ist. die kommen ziemlich sicher aus alten patch.“
// Welche Zeile zu welchem Item gehoert, entscheidet scripts/lib/uex-markt.mjs
// beim Bau, nicht hier: der Katalog aendert sich mit jedem Datenlauf, die
// Zuordnung soll immer zum gebauten Katalog passen.
//
// QUELLE (gemessen 04.12.2026, Doku uexcorp.space/api/documentation):
//   1. GET /2.0/marketplace_prices_averages_all — ein Abruf: Name und Kennung
//      je UEX-Item, welche Items Spieler je Stueck verkaufen (Kandidaten) und
//      welche auch je SCU/cSCU (Waren, Regel 6). Die Durchschnitte dort mitteln
//      ALLE offenen Angebote, auch monatealte — die nimmt die Seite nicht.
//   2. GET /2.0/marketplace_listings?operation=sell&id_item=N — je Kandidat
//      (ausser Waren) alle Verkaufsangebote mit date_added, date_approved,
//      is_sold_out, quality (0–1000 wie im Spiel), price. Gemessen 04.12.2026:
//      mit operation=sell genau die Verkaufsangebote der ungefilterten Liste
//      (4741: 156 von 168, 4453: 102 von 117), das groesste Item 165 Angebote.
//      Rund 1.550 Abrufe, mit 0,6 s Abstand (UEX erlaubt 120 je Minute,
//      172.800 am Tag) gut eine Viertelstunde.
//   Ohne Schluessel abrufbar; freie Nutzung laut Doku, die Werte sind Meldungen
//   der Community. UEX steht hinter Cloudflare und sperrt Rechenzentren (Cloud,
//   CI): der Lauf gehoert auf einen Rechner mit gewoehnlicher IP
//   (scripts/markt-lauf/, taeglich).
//   Angebote tragen Namen und Bild des Anbieters — davon wird NICHTS gelesen
//   oder gespeichert, auch nicht in --roh.
//
// Was in den Schnitt kommt, rechnet marktZeilen (scripts/lib/uex-markt.mjs):
// Verkauf je Stueck in UEC, offen, freigegeben, hoechstens 30 Tage alt.
//
// Aufruf: node scripts/fetch-uex-markt.mjs                 (npm run sync:markt)
//         node scripts/fetch-uex-markt.mjs --roh <datei>   (Abruf zusaetzlich ohne Personenfelder sichern)
//         node scripts/fetch-uex-markt.mjs --aus <datei>   (aus einer --roh-Datei rechnen, ohne Netz)
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPALTEN, WAREN_EINHEITEN, FENSTER_TAGE, marktZeilen } from './lib/uex-markt.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, '..', 'src', 'data', 'uex-markt.json');
const API = 'https://api.uexcorp.space';
const KATALOG = '/2.0/marketplace_prices_averages_all';
const ANGEBOTE = '/2.0/marketplace_listings?operation=sell&id_item=';
// Liefert UEX so viele Angebote, ist die Liste womoeglich abgeschnitten (laut
// Doku hoechstens 1.000 je Abfrage) — ein Schnitt daraus waere falsch.
const GRENZE = 1000;
const ABSTAND_MS = 600;
const VERSUCHE = 4;

const argv = process.argv.slice(2);
const wert = (flag) => {
  if (!argv.includes(flag)) return null;
  const v = argv[argv.indexOf(flag) + 1];
  // Ohne Datei holte --aus sonst still live und ueberschriebe die Datendatei (cubic #530).
  if (!v || v.startsWith('--')) { console.error(`${flag} braucht eine Datei: node scripts/fetch-uex-markt.mjs ${flag} <datei>`); process.exit(2); }
  return resolve(v);
};
const ausDatei = wert('--aus');
const rohDatei = wert('--roh');
// Die Rohdaten wuerden sonst gleich wieder von der Datendatei ueberschrieben
// (CodeRabbit #542). Verglichen wird die Datei selbst, nicht der Pfad: unter
// Windows ist UEX-MARKT.JSON dieselbe Datei, ebenso ein Verweis (Symlink).
const dieDatendatei = (p) => {
  if (!p) return false;
  if (p === OUT) return true;
  try {
    const a = statSync(p, { bigint: true }), b = statSync(OUT, { bigint: true });
    return a.dev === b.dev && a.ino === b.ino;
  } catch { return false; }
};
if (dieDatendatei(rohDatei) || dieDatendatei(ausDatei)) { console.error(`--roh und --aus brauchen eine eigene Datei, nicht ${OUT}`); process.exit(2); }
const abbruch = (text) => { console.error(`${text} — Datei bleibt unveraendert.`); process.exit(1); };

// null und '' sind keine Null (Number(null) === 0): sonst stuende eine fehlende
// Stufe als Q0 und eine fehlende Angebotszahl als 0 da (CodeRabbit #530).
const zahl = (v) => { if (v === null || v === undefined || (typeof v === 'string' && v.trim() === '')) return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
// UEX-Nummern sind ganze Zahlen > 0; eine kaputte Zeile kaeme sonst in Zuordnung
// und Link (cubic #530).
const uexNr = (v) => { const n = zahl(v); return Number.isInteger(n) && n > 0 ? n : null; };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

// Mindestabstand zwischen zwei Anfragen, gemessen ab dem Start der letzten —
// auch nach einem Wiederholungsversuch (CodeRabbit #542).
let letzterStart = 0;
async function hole(pfad) {
  let letzter = '';
  for (let v = 1; v <= VERSUCHE; v++) {
    const rest = ABSTAND_MS - (Date.now() - letzterStart);
    if (rest > 0) await warte(rest);
    letzterStart = Date.now();
    try {
      const res = await fetch(API + pfad);
      if (res.ok) {
        const body = await res.json();
        if (body?.status === 'ok' && Array.isArray(body.data)) return body.data;
        letzter = `status ${body?.status ?? '?'}`;
      } else {
        letzter = `HTTP ${res.status}${res.status === 403 ? ' (Cloudflare sperrt Rechenzentren; vom eigenen Rechner aus starten)' : ''}`;
        if (res.status === 403) break;
      }
    } catch (e) {
      letzter = String(e?.message ?? e);
    }
    // Zuruecktreten: 5, 10, 20 s, dann aufgeben.
    if (v < VERSUCHE) await warte(5000 * 2 ** (v - 1));
  }
  abbruch(`UEX ${pfad}: ${letzter}`);
}

let roh;
if (ausDatei) {
  roh = JSON.parse(readFileSync(ausDatei, 'utf8'));
} else {
  const jetzt = Math.floor(Date.now() / 1000);
  const liste = await hole(KATALOG);
  const eintraege = new Map();
  const ware = new Set();
  const versionen = new Map();
  let verworfen = 0;
  for (const r of liste) {
    const idItem = uexNr(r.id_item);
    if (WAREN_EINHEITEN.includes(r.unit) && idItem) ware.add(idItem);
    if (r.operation !== 'sell' || r.currency !== 'UEC' || r.unit !== 'unit') continue;
    const name = typeof r.item_name === 'string' ? r.item_name.trim() : '';
    const uuid = typeof r.item_uuid === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r.item_uuid) ? r.item_uuid.toLowerCase() : null;
    if (!idItem || !name) { verworfen++; continue; }
    const alt = eintraege.get(idItem);
    // Ein UEX-Item hat einen Namen und eine Kennung; zwei verschiedene waeren
    // nicht zuzuordnen — dann lieber kein Preis.
    if (alt) { if (alt.name !== name || alt.uuid !== uuid) alt.widerspruch = true; continue; }
    eintraege.set(idItem, { idItem, uuid, name });
    if (r.game_version) versionen.set(r.game_version, (versionen.get(r.game_version) ?? 0) + 1);
  }
  const alle = [...eintraege.values()];
  const widerspruch = alle.filter((e) => e.widerspruch).length;
  const kandidaten = alle.filter((e) => !e.widerspruch && !ware.has(e.idItem)).map(({ idItem, uuid, name }) => ({ idItem, uuid, name })).sort((a, b) => a.idItem - b.idItem);
  console.log(`UEX: ${liste.length} Durchschnittszeilen, ${alle.length} Items je Stueck im Verkauf, davon ${alle.filter((e) => ware.has(e.idItem)).length} Waren, ${widerspruch} mit zwei Namen, ${verworfen} Zeilen ohne Nummer oder Namen; hole Angebote fuer ${kandidaten.length} Items …`);
  const angebote = [];
  let fremd = 0;
  for (let i = 0; i < kandidaten.length; i++) {
    const id = kandidaten[i].idItem;
    const liste = await hole(ANGEBOTE + id);
    if (liste.length >= GRENZE) abbruch(`UEX-Item ${id}: ${liste.length} Angebote, die Liste ist womoeglich abgeschnitten`);
    for (const a of liste) {
      // Nur diese Felder — keine Anbieter-Namen, -Bilder oder Freitexte.
      if (uexNr(a.id_item) !== id) { fremd++; continue; }
      angebote.push({
        idItem: id, quality: a.quality ?? null, price: zahl(a.price), isSoldOut: zahl(a.is_sold_out),
        dateAdded: zahl(a.date_added), dateApproved: zahl(a.date_approved),
        operation: a.operation, currency: a.currency, unit: a.unit,
      });
    }
    if ((i + 1) % 250 === 0) console.log(`  ${i + 1}/${kandidaten.length} Items, ${angebote.length} Angebote`);
  }
  if (fremd) abbruch(`UEX lieferte ${fremd} Angebote eines anderen Items als abgefragt`);
  roh = {
    jetzt,
    endpunkte: [KATALOG, ANGEBOTE + '{id}'],
    spielversion: [...versionen.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    ware: [...ware].sort((a, b) => a - b),
    eintraege: kandidaten,
    angebote,
  };
  if (rohDatei) { writeFileSync(rohDatei, JSON.stringify(roh)); console.log(`Abruf gesichert: ${rohDatei}`); }
}

if (!Number.isInteger(roh?.jetzt) || !Array.isArray(roh.eintraege) || !Array.isArray(roh.angebote) || !Array.isArray(roh.ware)) abbruch('Rohdaten unvollstaendig');
const { zeilen, zaehler } = marktZeilen(roh);
if (zeilen.length === 0) abbruch('Kein offenes Angebot der letzten 30 Tage');
if (SPALTEN.length !== zeilen[0].length) throw new Error('Spalten passen nicht zu scripts/lib/uex-markt.mjs');

const out = {
  // Stand = Abruf: der Schnitt gilt fuer die Angebote, die zu dem Zeitpunkt offen und hoechstens 30 Tage alt waren.
  stand: new Date(roh.jetzt * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z'),
  quelle: 'UEX Corp (uexcorp.space) — Spielermarkt, Durchschnitt der offenen Verkaufsangebote der letzten 30 Tage je Item und Qualitätsstufe',
  // Wie abgerufen wurde, steht in den Rohdaten. Aeltere --roh-Dateien kennen es
  // nicht: dann null statt einer Anfrage, die womoeglich nie so lief (cubic #542).
  endpunkte: roh.endpunkte ?? null,
  spielversion: roh.spielversion ?? null,
  fenster: FENSTER_TAGE,
  filter: 'operation=sell, currency=UEC, unit=unit, is_sold_out=0, date_approved gesetzt, date_added höchstens 30 Tage vor dem Stand, price mindestens 1',
  spalten: SPALTEN,
  // angebote = andereArt + unvollstaendig + ausverkauft + nichtFreigegeben + zuAlt + behalten;
  // behalten = Summe der Angebote ueber alle Zeilen.
  zaehler: { items: roh.eintraege.length, ...zaehler, zeilen: zeilen.length },
  ware: roh.ware,
  zeilen,
};
writeFileSync(OUT, JSON.stringify(out, null, 0).replace(/\],\[/g, '],\n[') + '\n');
console.log(`OK: ${OUT}`);
console.log(`  Stand ${out.stand} · ${roh.eintraege.length} Items abgefragt · ${zaehler.angebote} Angebote, davon ${zaehler.behalten} im Schnitt (${zaehler.zuAlt} aelter als ${FENSTER_TAGE} Tage, ${zaehler.ausverkauft} ausverkauft, ${zaehler.nichtFreigegeben} nicht freigegeben, ${zaehler.andereArt} andere Art/Waehrung/Einheit, ${zaehler.unvollstaendig} unvollstaendig) · ${zeilen.length} Zeilen · ${out.ware.length} Waren`);
