/* ============================================================
   verify-uex-markt.mjs  (Krisz 03.12.2026)

   „bei items die nicht in ingamestore zu kaufen sind, möchte ich gerne
   durchschnittspreis sehen von uex“ — und seit dem 29.11.2026: „bei jedem
   item MUSS jede datenpunkt IMMER stimmen!“. Der Spielerpreis ist eine
   Fremdangabe (Durchschnitt der Spieler-Angebote auf UEX); dieses Tor haelt
   fest, dass er nur dort steht, wo er hingehoert, und dass er dort genau das
   sagt, was die Datendatei sagt.

   Gegen den gebauten Stand (dist/), je Sprache:
   [1] Datendatei src/data/uex-markt.json: Stand als ISO-Zeitpunkt, Spalten
       wie in scripts/lib/uex-markt.mjs, jede Zeile vollstaendig (UEX-Item-
       Nummer, Kennung oder null, Name, Stufe 0–7, Angebote >= 0, drei
       Durchschnitte > 0), keine Stufe eines UEX-Items doppelt; `ware` eine
       aufsteigende Liste von UEX-Nummern.
   [2] Kennungen: die Umrechnung Record-Id -> UEX-Kennung stimmt an dem am
       03.12.2026 gemessenen Paar (C-788 Cannon). Dreht jemand die Bytes
       anders, traefe keine Kennung mehr — oder die falsche.
   [3] Nie neben einem Ladenpreis: kein Item mit Spielerpreis hat eine
       Bezugszeile shop oder vehicle; keine Ware (Kategorie Commodity, oder
       ein UEX-Eintrag, den Spieler auch je SCU/cSCU anbieten) hat einen
       (eigene Pruefung, nicht die der Regel).
   [4] Datenblaetter: genau die Items mit Spielerpreis zeigen die Karte
       „Spielermarkt“ (data-weg="spielermarkt"); sie nennt die UEX-Item-
       Nummer, die Ueberschrift ist Ø der Hauptstufe im Zahlenformat der
       Sprache, die Zahl der Angebote stimmt (Attribut und sichtbarer Text
       samt Stufenname und Stand der Datendatei), die anderen Stufen stehen mit Name, Ø und Angeboten
       darunter, der Link fuehrt auf die Angebote bei UEX.
   [5] Items-Werkbank: /items-wege.json traegt mk genau fuer diese Items, in
       Katalog-Reihenfolge, mit UEX-Nummer und jeder Stufe [Stufe, Angebote, Ø];
       die Seite nennt den Stand der Datendatei.

   Selbstauskunft und Klinken: druckt Zeilen, Treffer je Weg (Kennung, Name),
   verworfene Zeilen je Grund, Items mit Spielerpreis, gepruefte Blaetter und
   Wege-Eintraege; reisst unter MIN_ITEMS (gemessen 03.12.2026: 988).
   Verzug von UEX ist nie FEHLER (Grundsatz 3): ein alter Stand steht mit
   Datum auf der Seite.

   Kein git, kein Netz, kein Kindprozess (Schiene A).
       node scripts/verify-uex-markt.mjs [--dist <ordner>]
   ============================================================ */

import { readFileSync, existsSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marktZuordnung, hauptStufe, uexUuid, uexMarktLink, SPALTEN, UEX_STUFEN } from './lib/uex-markt.mjs';
import { ohneKommentare } from './lib/textregeln.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const DIST = argv.includes('--dist') ? resolve(argv[argv.indexOf('--dist') + 1]) : resolve(ROOT, 'dist');
if (!existsSync(DIST)) { console.error(`verify:uex-markt: ${DIST} fehlt — erst npm run build.`); process.exit(2); }

// Klinken (Grundsatz 5): nur nach oben; nach unten nur per Commit mit Ursache.
// Gemessen 03.12.2026 (UEX-Stand 2026-12-03T18:09Z, Katalog 4.10.3): 988
// Items mit Spielerpreis, davon 933 mit Datenblatt. Knapp darunter: ein
// neuer Abruf darf ein paar Items verlieren, die keiner mehr anbietet.
const MIN_ITEMS = 950;
const MIN_BLAETTER = 900;

const fail = [];
const rd = (p) => JSON.parse(readFileSync(p, 'utf8'));
const markt = rd(join(ROOT, 'src', 'data', 'uex-markt.json'));
const katalog = rd(join(DIST, 'assets', 'universal-items.json'));
const items = katalog.items ?? [];

console.log(`verify:uex-markt — gegen ${DIST}`);

/* [1] Datendatei */
if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(markt.stand ?? '')) fail.push(`[1] stand ${JSON.stringify(markt.stand)} ist kein ISO-Zeitpunkt`);
if (JSON.stringify(markt.spalten) !== JSON.stringify(SPALTEN)) fail.push(`[1] spalten ${JSON.stringify(markt.spalten)} passen nicht zu scripts/lib/uex-markt.mjs (${JSON.stringify(SPALTEN)})`);
const zeilen = Array.isArray(markt.zeilen) ? markt.zeilen : [];
const stufenJeItem = new Set();
let kaputt = 0;
for (const z of zeilen) {
  const [idItem, uuid, name, stufe, angebote, schnitt, woche, monat] = Array.isArray(z) ? z : [];
  const ok = Array.isArray(z) && z.length === SPALTEN.length && Number.isInteger(idItem) && idItem > 0
    && (uuid === null || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(uuid))
    && typeof name === 'string' && name.trim() === name && name.length > 0
    && Number.isInteger(stufe) && stufe >= 0 && stufe < UEX_STUFEN.length
    && Number.isInteger(angebote) && angebote >= 0 && [schnitt, woche, monat].every((n) => Number.isFinite(n) && n > 0);
  if (!ok) { if (kaputt++ < 5) fail.push(`[1] Zeile unvollstaendig: ${JSON.stringify(z)}`); continue; }
  const k = `${idItem}/${stufe}`;
  if (stufenJeItem.has(k)) fail.push(`[1] UEX-Item ${idItem} traegt Stufe ${UEX_STUFEN[stufe]} doppelt`);
  stufenJeItem.add(k);
}
if (kaputt > 5) fail.push(`[1] … und ${kaputt - 5} weitere unvollstaendige Zeilen`);
const zl = markt.zaehler ?? {};
if (zl.behalten !== zeilen.length || zl.geliefert !== zl.gefiltert + zl.behalten + zl.verworfen)
  fail.push(`[1] zaehler ${JSON.stringify(zl)} geht nicht auf (geliefert = gefiltert + behalten + verworfen, behalten = ${zeilen.length} Zeilen)`);
const ware = Array.isArray(markt.ware) ? markt.ware : null;
if (!ware || !ware.every((n, i) => Number.isInteger(n) && n > 0 && (i === 0 || n > ware[i - 1])))
  fail.push(`[1] ware ${JSON.stringify(markt.ware)?.slice(0, 60)} ist keine aufsteigende Liste von UEX-Nummern (scripts/fetch-uex-markt.mjs)`);
console.log(`[1] Datendatei: ${zeilen.length} Zeilen, Stand ${markt.stand}, Spielversion ${markt.spielversion ?? '?'}, ${kaputt} unvollstaendig, ${ware?.length ?? '?'} Waren (auch je SCU/cSCU angeboten)`);

/* [2] Kennung */
const PAAR = ['724bcddf5fdc356652038220368d9d9d', '6635dc5f-dfcd-4b72-9d9d-8d3620820352'];
if (uexUuid(PAAR[0]) !== PAAR[1]) fail.push(`[2] uexUuid(${PAAR[0]}) = ${uexUuid(PAAR[0])}, gemessen ${PAAR[1]} (C-788 Cannon)`);
console.log(`[2] Kennung: C-788 Cannon ${PAAR[0]} -> ${uexUuid(PAAR[0])}`);

/* Zuordnung (die Regel) */
const { je, zaehler: z } = marktZuordnung(items, markt);
console.log(`    Zuordnung: ${z.kennungTreffer} ueber Kennung + Name, ${z.nameTreffer} ueber den Namen; verworfen: ${z.nameWeicht} Kennung zeigt auf anderes Item, ${z.kennungFremd} Kennung nicht im Katalog, ${z.nurAusfuehrung + z.nameAusfuehrungen} nur eine von mehreren Ausfuehrungen, ${z.nameMehrdeutig} Name mehrdeutig, ${z.doppelt} Item doppelt belegt, ${z.ware} Zeilen einer Ware, ${z.warenKategorie} Items der Kategorie Commodity, ${z.imShop} Items mit Shop im Spiel`);
console.log(`    Items mit Spielerpreis: ${je.size} (Klinke ${MIN_ITEMS})`);
if (je.size < MIN_ITEMS) fail.push(`[2] nur ${je.size} Items mit Spielerpreis, Klinke ${MIN_ITEMS} — Zuordnung oder Datenlauf kaputt?`);

/* [3] nie neben einem Ladenpreis */
const perId = new Map(items.map((it) => [it.id, it]));
let mitShop = 0, waren = 0;
const wareSet = new Set(ware ?? []);
for (const [id, e] of je) {
  const it = perId.get(id);
  if (!it) { fail.push(`[3] ${id}: Spielerpreis fuer ein Item, das der Katalog nicht kennt`); continue; }
  if ((it.obtain ?? []).some((o) => o.kind === 'shop' || o.kind === 'vehicle')) { mitShop++; fail.push(`[3] ${id}: Spielerpreis, obwohl ein Shop im Spiel das Item fuehrt`); }
  // Waren handelt das Spiel je SCU an Terminals; ein Stueckpreis waere dort keine Antwort.
  if (String(it.category ?? '').startsWith('Commodity') || wareSet.has(e.idItem)) { waren++; fail.push(`[3] ${id}: Spielerpreis fuer eine Ware (Kategorie ${it.category}, UEX ${e.idItem})`); }
}
console.log(`[3] Ladenpreis daneben: ${mitShop} (Soll 0)   Waren mit Spielerpreis: ${waren} (Soll 0)`);

/* [4] Datenblaetter */
const NF = { de: 'de-DE', en: 'en-US' };
const preis = (n, lang) => `Ø ${n.toLocaleString(NF[lang])} aUEC`;
// Was die Karte ueber die Angebote sagt, hier unabhaengig von
// src/i18n/bezugswegeText.ts festgehalten: nur die Attribute zu pruefen
// liesse einen falschen sichtbaren Text durch (cubic #530).
const ANGEBOTE = {
  de: { 0: 'kein aktuelles Angebot, Schnitt der letzten 30 Tage', 1: '1 aktuelles Angebot', n: '{n} aktuelle Angebote' },
  en: { 0: 'no current offer, average of the last 30 days', 1: '1 current offer', n: '{n} current offers' },
};
const angebote = (n, lang) => ANGEBOTE[lang][n] ?? ANGEBOTE[lang].n.replace('{n}', n.toLocaleString(NF[lang]));
// Stand der Datendatei, wie ihn die Karte und die Werkbank nennen (Form wie
// datumLang in src/lib/datenstand.ts, hier unabhaengig festgehalten; cubic #530).
const MONATE = {
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const standTag = (lang) => {
  const [, j, mo, t] = /^(\d{4})-(\d{2})-(\d{2})/.exec(markt.stand ?? '') ?? [];
  const mon = MONATE[lang][Number(mo) - 1];
  return !mon ? '?' : lang === 'de' ? `${Number(t)}. ${mon} ${j}` : `${mon} ${Number(t)}, ${j}`;
};
const STAND_WORT = { de: 'Stand', en: 'as of' };
// Ein Durchgang fuer beide Formen: nacheinander ersetzt, wuerde aus &amp;#38; ein & (CodeQL, doppelt entschluesselt).
const text = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&(?:amp|#38);/g, '&').replace(/\s+/g, ' ').trim();
// Ganzes <li> samt verschachtelter Listen (die anderen Stufen stehen in einem
// inneren <ul>), ab dem ersten <li> mit dem Merkmal.
function liBlock(html, merkmal) {
  const start = html.search(new RegExp(`<li\\b[^>]*\\b${merkmal}`));
  if (start < 0) return null;
  const rx = /<li\b|<\/li>/g;
  rx.lastIndex = start;
  let tiefe = 0, m;
  while ((m = rx.exec(html))) {
    tiefe += m[0] === '</li>' ? -1 : 1;
    if (tiefe === 0) return [html.slice(start, m.index + 5)];
  }
  return null;
}
let blaetter = 0;
const karten = { de: 0, en: 0 };
for (const lang of ['en', 'de']) {
  for (const it of items) {
    const f = join(DIST, lang === 'de' ? 'de' : '', 'items', `${it.id}.html`);
    if (!existsSync(f)) continue;
    blaetter++;
    // Was in einem HTML-Kommentar steht, sieht niemand (CodeRabbit #530).
    const html = ohneKommentare(readFileSync(f, 'utf8'));
    const karte = liBlock(html, 'data-weg="spielermarkt"');
    const e = je.get(it.id);
    const rel = `${lang === 'de' ? 'de/' : ''}items/${it.id}.html`;
    if (!e) { if (karte) fail.push(`[4] ${rel}: Karte „Spielermarkt“, die Regel kennt fuer dieses Item keinen Spielerpreis`); continue; }
    if (!karte) { fail.push(`[4] ${rel}: Spielerpreis bekannt (UEX ${e.idItem}), die Karte „Spielermarkt“ fehlt`); continue; }
    karten[lang]++;
    const k = karte[0];
    const id = /\bdata-markt="(\d+)"/.exec(k)?.[1];
    if (Number(id) !== e.idItem) fail.push(`[4] ${rel}: Karte nennt UEX-Item ${id}, Soll ${e.idItem}`);
    const h = hauptStufe(e);
    const kopf = /<strong class="bw-haupt" data-markt-stufe="(\d+)"[^>]*>([\s\S]*?)<\/strong>/.exec(k);
    if (!kopf || Number(kopf[1]) !== h.stufe || text(kopf[2]) !== preis(h.schnitt, lang)) fail.push(`[4] ${rel}: Ueberschrift ${kopf ? `Stufe ${kopf[1]} „${text(kopf[2])}“` : 'fehlt'}, Soll Stufe ${h.stufe} „${preis(h.schnitt, lang)}“`);
    const neben = /<span class="bw-neben" data-markt-angebote="(\d+)"[^>]*>([\s\S]*?)<\/span>/.exec(k);
    if (Number(neben?.[1]) !== h.angebote) fail.push(`[4] ${rel}: ${neben?.[1]} Angebote in der Ueberschrift, Soll ${h.angebote}`);
    // Sichtbar: Stufe (bei mehreren oder einer einzigen ausser Q0, cubic #530),
    // Angebote, dann der Stand der Datendatei.
    const nebenSoll = `${e.stufen.length > 1 || h.stufe !== 0 ? `${UEX_STUFEN[h.stufe]} · ` : ''}${angebote(h.angebote, lang)} · ${STAND_WORT[lang]} ${standTag(lang)}`;
    if (!neben || text(neben[2]) !== nebenSoll) fail.push(`[4] ${rel}: unter der Ueberschrift „${neben ? text(neben[2]) : '—'}“, Soll „${nebenSoll}“`);
    const andere = [...k.matchAll(/<li data-markt-stufe="(\d+)" data-markt-angebote="(\d+)"[^>]*>([\s\S]*?)<\/li>/g)].map((m) => `${m[1]}/${m[2]}/${text(m[3])}`).join('|');
    const andereSoll = e.stufen.filter((s) => s.stufe !== h.stufe).map((s) => `${s.stufe}/${s.angebote}/${UEX_STUFEN[s.stufe]} · ${preis(s.schnitt, lang)} · ${angebote(s.angebote, lang)}`).join('|');
    if (andere !== andereSoll) fail.push(`[4] ${rel}: andere Stufen [${andere}], Soll [${andereSoll}]`);
    const link = /<a class="bw-link" href="([^"]+)"/.exec(k)?.[1]?.replace(/&amp;|&#38;/g, '&');
    if (link !== uexMarktLink(e.idItem)) fail.push(`[4] ${rel}: Link ${link}, Soll ${uexMarktLink(e.idItem)}`);
  }
}
const mitBlatt = [...je.keys()].filter((id) => existsSync(join(DIST, 'items', `${id}.html`))).length;
console.log(`[4] Datenblaetter: ${blaetter} geprueft, Karte „Spielermarkt“ EN ${karten.en} / DE ${karten.de} (Items mit Spielerpreis und Datenblatt: ${mitBlatt}, Klinke ${MIN_BLAETTER})`);
if (karten.en < MIN_BLAETTER || karten.de < MIN_BLAETTER) fail.push(`[4] nur ${karten.en} (EN) / ${karten.de} (DE) Datenblaetter mit Spielermarkt, Klinke ${MIN_BLAETTER}`);

/* [5] Wege-Datei der Werkbank */
for (const lang of ['en', 'de']) {
  const f = join(DIST, lang === 'de' ? 'de' : '', 'items-wege.json');
  if (!existsSync(f)) { fail.push(`[5] ${f} fehlt`); continue; }
  const w = rd(f);
  if (!Array.isArray(w.i) || w.i.length !== items.length) { fail.push(`[5] ${lang}: items-wege.json hat ${w.i?.length} Eintraege, der Katalog ${items.length}`); continue; }
  let mk = 0;
  items.forEach((it, i) => {
    const e = je.get(it.id);
    const ist = w.i[i]?.mk ?? null;
    const soll = e ? [e.idItem, ...e.stufen.map((s) => [s.stufe, s.angebote, s.schnitt])] : null;
    if (JSON.stringify(ist) !== JSON.stringify(soll)) fail.push(`[5] ${lang}: ${it.id} mk ${JSON.stringify(ist)}, Soll ${JSON.stringify(soll)}`);
    if (ist) mk++;
  });
  // Stand, den das Item-Blatt der Werkbank nennt (Konfiguration der Seite).
  const seite = join(DIST, lang === 'de' ? 'de' : '', 'items.html');
  const stand = existsSync(seite) ? /"marktStand":"([^"]*)"/.exec(readFileSync(seite, 'utf8'))?.[1] : undefined;
  if (stand !== standTag(lang)) fail.push(`[5] ${lang}: Werkbank nennt Stand „${stand}“, Soll „${standTag(lang)}“ (src/data/uex-markt.json)`);
  console.log(`[5] Werkbank ${lang}: ${mk} Eintraege mit Spielerpreis (Soll ${je.size}), Stand „${stand}“`);
}

if (fail.length) {
  console.error(`\nverify:uex-markt: ${fail.length} FEHLER`);
  for (const f of fail.slice(0, 40)) console.error(`  FEHLER ${f}`);
  if (fail.length > 40) console.error(`  … und ${fail.length - 40} weitere`);
  process.exit(1);
}
console.log('\nverify:uex-markt: ALLE ZUSICHERUNGEN ERFUELLT ✓');
