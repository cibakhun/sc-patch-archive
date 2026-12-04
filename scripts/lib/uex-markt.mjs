// uex-markt.mjs — Spielermarkt-Preise von UEX: welche Zeile zu welchem Item gehoert.
//
// WARUM ES DAS GIBT (Krisz 03.12.2026): „bei items die nicht in ingamestore zu
// kaufen sind, möchte ich gerne durchschnittspreis sehen von uex“. Fuer solche
// Items ist der UEX-Spielermarkt der einzige Preis, den es gibt: Spieler bieten
// sie dort an. Den Durchschnitt je Item und Qualitaetsstufe rechnet
// scripts/fetch-uex-markt.mjs selbst aus den einzelnen Angeboten (marktZeilen
// unten), und zwar nur aus offenen Angeboten der letzten 30 Tage — Krisz
// 04.12.2026: „es soll nur die aktuelsten angebote nehmen, nichts was länger
// als ein monat ist. die kommen ziemlich sicher aus alten patch.“ UEX selbst
// mittelt alle offenen Angebote, auch monatealte: gemessen 04.12.2026 waren
// von 7.804 offenen Verkaufsangeboten je Stueck 4.259 (55 %) aelter als 30
// Tage, das aelteste 527 Tage.
//
// Eine Regel fuer alle Leser: Seitenbau (src/lib/uexMarkt.ts: Datenblatt,
// Items-Werkbank, Datenstand) und das Tor verify:uex-markt rechnen hiermit.
//
// ZUORDNUNG, streng, weil jeder Datenpunkt stimmen muss (Krisz 29.11.2026):
//   1. Zeile MIT UEX-Kennung (item_uuid): das Item, dessen Record-Id (guid,
//      guidAliases, Ausfuehrungen) diese Kennung ist — UND der Name muss
//      passen. UEX verknuepft Kennungen manchmal falsch: am 03.12.2026 zeigten
//      77 von 1.361 Zeilen auf ein anderes Item („Quell Suppressor2“ auf das
//      Zielfernrohr „Tau Plus“, „Inquisitor Arms Dark Red“ auf „Dark Green“).
//      Kennung ohne passenden Namen: verworfen, gezaehlt.
//   2. Zeile OHNE Kennung: genau ein Item mit diesem Namen (ueber die
//      Namens-Aliase des Katalogs), das nicht mehrere Ausfuehrungen traegt —
//      sonst bliebe offen, fuer welche Groesse der Preis gilt.
//   3. Trifft eine Kennung eine Seite mit mehreren Ausfuehrungen, gilt der
//      Preis nur fuer EINE davon, nicht fuer die Seite: verworfen. Das gilt
//      auch fuer die Kennung der Seite selbst — sie ist immer eine der
//      Ausfuehrungen (gemessen 03.12.2026: 86 von 86 Seiten; cubic #530).
//   4. Fuehren zwei UEX-Eintraege (id_item) auf dasselbe Item, gewinnt der
//      ueber die Kennung; zwei gleichrangige: das Item bekommt keinen Preis.
//   5. Nur Items, die kein Shop im Spiel fuehrt (keine Bezugszeile shop oder
//      vehicle) — so hat Krisz es verlangt, und so steht der Spielerpreis nie
//      neben einem Ladenpreis.
//   6. Keine Waren und Rohstoffe: kein Item der Katalog-Kategorie Commodity
//      (das Spiel handelt sie an Terminals je SCU), und keine UEX-Zeile eines
//      Eintrags, den Spieler auch je SCU oder cSCU anbieten (`ware` in der
//      Datendatei). Gemessen 03.12.2026: „Aluminum“ kostete je „Stueck“ Q0
//      4.166.667, je SCU Q1 250.000 — eine Stueckzahl gibt es bei Waren nicht;
//      und „Tin“ (das Metall, in SCU gehandelt) traf ueber den Namen eine
//      Dose aus Utility / Foods.
//
// Nur reine Funktionen, kein Dateizugriff: das Tor (Schiene A) und der Bau
// reichen Katalog und Datendatei herein.
import { katalogName } from './item-namen-aliase.mjs';

/** UEX-Qualitaetsstufen (Doku /marketplace_prices_averages_all, 03.12.2026). */
export const UEX_STUFEN = ['Q0', 'Q1–499', 'Q500–599', 'Q600–699', 'Q700–799', 'Q800–899', 'Q900–949', 'Q950–1000'];

/** Seite der Angebote auf UEX (Liste der Inserate zu einem Item); {id} = UEX-Item-Nummer. */
export const UEX_MARKT_LINK = 'https://uexcorp.space/marketplace/home/?id_item={id}&mode=list';
export const uexMarktLink = (idItem) => UEX_MARKT_LINK.replace('{id}', String(idItem));

/**
 * Record-Id des Katalogs (16 Bytes als Hex, wie sie in der Datei stehen) ->
 * Star-Citizen-UUID, wie UEX sie fuehrt: je acht Bytes umgedreht, dann
 * 8-4-4-4-12. Gemessen an C-788 Cannon (03.12.2026):
 * 724bcddf5fdc356652038220368d9d9d -> 6635dc5f-dfcd-4b72-9d9d-8d3620820352.
 */
export function uexUuid(guid) {
  if (typeof guid !== 'string' || !/^[0-9a-f]{32}$/i.test(guid)) return null;
  const b = guid.toLowerCase().match(/../g);
  const s = [...b.slice(0, 8).reverse(), ...b.slice(8).reverse()].join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

/** Namen vergleichbar machen: Leerzeichenarten, typografische Anfuehrungszeichen, Gross/Klein. */
export const marktName = (s) => String(s ?? '').normalize('NFKC')
  .replace(/[\s ]+/g, ' ').replace(/[“”„]/g, '"').replace(/[‘’]/g, "'").trim().toLowerCase();

/** Fuehrt ein Shop im Spiel das Item (UEX-Ladenpreis oder eigener Shop-Schnappschuss)? */
export const imShop = (item) => (item.obtain ?? []).some((o) => o.kind === 'shop' || o.kind === 'vehicle');

/** Ware oder Rohstoff des Katalogs (Regel 6): Kategorie Commodity. */
export const istWare = (item) => /^Commodity(?:\s*\/|$)/.test(String(item.category ?? ''));

/** Einheiten, in denen UEX-Angebote eine Ware ausweisen (Regel 6). */
export const WAREN_EINHEITEN = ['scu', 'cscu'];

/** Spalten einer Zeile in src/data/uex-markt.json (`zeilen`); daneben `ware`: UEX-Nummern, die auch je SCU/cSCU angeboten werden. */
export const SPALTEN = ['idItem', 'uuid', 'name', 'stufe', 'angebote', 'schnitt'];

/** Nur Angebote, die hoechstens so viele Tage vor dem Abruf eingestellt wurden (Krisz 04.12.2026). */
export const FENSTER_TAGE = 30;

/**
 * `jetzt` ist der Beginn des Abrufs; Angebote, die waehrend der gut
 * viertelstuendigen Abfrage eingestellt werden, liegen danach und sind echt.
 * Ein Lauf darf hoechstens eine Stunde dauern (Aufgabe in scripts/markt-lauf/).
 * Was spaeter eingestellt sein will, traegt kein lesbares Datum (CodeRabbit #542).
 */
export const NACHLAUF_S = 3600;

/**
 * Qualitaetswert eines Angebots (0–1000, leer = ohne Qualitaet) -> UEX-Stufe
 * 0–7, Grenzen wie UEX_STUFEN. Alles andere: null (Angebot unvollstaendig).
 * Die Skala ist die des Spiels, 0–1000 (gemessen 04.12.2026 an 9.933
 * Angeboten: 2.585 Werte ueber 100, am haeufigsten 500, 1000, 900, 959).
 */
export function stufeAus(q) {
  if (q === null || q === undefined || q === '') return 0;
  // Nur Zahlen und Ziffernfolgen: Number(true) === 1 stuende sonst als Q1–499 da (CodeRabbit #542).
  const n = typeof q === 'number' ? q : typeof q === 'string' && /^\d+$/.test(q) ? Number(q) : NaN;
  if (!Number.isInteger(n) || n < 0 || n > 1000) return null;
  if (n === 0) return 0;
  if (n < 500) return 1;
  if (n < 900) return 2 + Math.floor((n - 500) / 100);
  return n < 950 ? 6 : 7;
}

/**
 * Durchschnitt je UEX-Item und Qualitaetsstufe aus den einzelnen Angeboten.
 * Behalten wird nur, was die Seite als „Spielerpreis zum Kaufen“ zeigen darf:
 *   operation sell, currency UEC, unit unit   Verkauf je Stueck in der Spielwaehrung
 *   nicht ausverkauft, freigegeben             ein offenes, sichtbares Angebot
 *   eingestellt hoechstens FENSTER_TAGE vor `jetzt` (und nicht nach dem Abruf)
 *   Preis mindestens 1 UEC, Qualitaet lesbar
 * @param {{jetzt: number, eintraege: Array<{idItem:number, uuid:string|null, name:string}>, angebote: Array<object>}} roh
 *   jetzt in Sekunden (Abrufzeit); angebote: {idItem, quality, price, isSoldOut, dateAdded, dateApproved, operation, currency, unit}
 * @returns {{zeilen: Array<Array>, zaehler: Record<string, number>}}
 */
export function marktZeilen({ jetzt, eintraege, angebote }) {
  const z = { angebote: 0, andereArt: 0, ausverkauft: 0, nichtFreigegeben: 0, zuAlt: 0, unvollstaendig: 0, behalten: 0 };
  const ab = jetzt - FENSTER_TAGE * 86400;
  const kopf = new Map(eintraege.map((e) => [e.idItem, e]));
  const summe = new Map();
  for (const a of angebote) {
    z.angebote++;
    if (a.operation !== 'sell' || a.currency !== 'UEC' || a.unit !== 'unit') { z.andereArt++; continue; }
    const stufe = stufeAus(a.quality);
    const preis = Number(a.price), seit = Number(a.dateAdded);
    // Ein fehlender Verkaufsstand ist kein „offen“ (Number(null) === 0, cubic #542).
    const verkauft = a.isSoldOut === null || a.isSoldOut === undefined || a.isSoldOut === '' ? NaN : Number(a.isSoldOut);
    // UEX-Preise sind ganze UEC; unter 1 rundete der Schnitt auf 0 (CodeRabbit #542).
    if (!kopf.has(a.idItem) || stufe === null || !(preis >= 1) || !Number.isFinite(seit) || seit <= 0 || seit > jetzt + NACHLAUF_S || (verkauft !== 0 && verkauft !== 1)) { z.unvollstaendig++; continue; }
    if (verkauft === 1) { z.ausverkauft++; continue; }
    if (!(Number(a.dateApproved) > 0)) { z.nichtFreigegeben++; continue; }
    if (seit < ab) { z.zuAlt++; continue; }
    z.behalten++;
    const k = `${a.idItem}/${stufe}`;
    const s = summe.get(k) ?? { idItem: a.idItem, stufe, n: 0, preis: 0 };
    s.n++; s.preis += preis;
    summe.set(k, s);
  }
  const zeilen = [...summe.values()]
    .map((s) => { const e = kopf.get(s.idItem); return [s.idItem, e.uuid, e.name, s.stufe, s.n, Math.round(s.preis / s.n)]; })
    .sort((a, b) => a[0] - b[0] || a[3] - b[3]);
  return { zeilen, zaehler: z };
}

/**
 * Ordnet die Zeilen der Datendatei den Items des Katalogs zu.
 * @param {Array<object>} items  assets/universal-items.json `items`
 * @param {{zeilen: Array<Array>, ware?: number[]}} markt  src/data/uex-markt.json
 * @returns {{ je: Map<string, {idItem: number, ueber: 'uuid'|'name', stufen: Array<{stufe:number, angebote:number, schnitt:number}>}>, zaehler: Record<string, number> }}
 */
export function marktZuordnung(items, markt) {
  const z = {
    zeilen: 0, mitKennung: 0, kennungTreffer: 0, kennungFremd: 0, nameWeicht: 0, nurAusfuehrung: 0,
    ohneKennung: 0, nameTreffer: 0, nameMehrdeutig: 0, nameAusfuehrungen: 0,
    ware: 0, doppelt: 0, imShop: 0, warenKategorie: 0, items: 0,
  };
  const ware = new Set(markt?.ware ?? []);
  const perGuid = new Map();
  const perName = new Map();
  items.forEach((it) => {
    const g = it.game || {};
    const mehrere = (g.variants?.length ?? 0) > 1;
    const add = (id) => { const u = uexUuid(id); if (u && !perGuid.has(u)) perGuid.set(u, { it, ausfuehrung: mehrere }); };
    add(g.guid);
    for (const a of g.guidAliases ?? []) add(a);
    for (const v of g.variants ?? []) { add(v.guid); for (const a of v.guidAliases ?? []) add(a); }
    const n = marktName(it.name);
    perName.set(n, [...(perName.get(n) ?? []), it]);
  });

  // je Item: id_item -> { ueber, stufen }
  const kandidaten = new Map();
  const nimm = (it, ueber, r) => {
    let m = kandidaten.get(it.id);
    if (!m) kandidaten.set(it.id, (m = new Map()));
    let e = m.get(r.idItem);
    if (!e) m.set(r.idItem, (e = { idItem: r.idItem, ueber, stufen: [] }));
    e.stufen.push({ stufe: r.stufe, angebote: r.angebote, schnitt: r.schnitt });
  };
  for (const roh of markt?.zeilen ?? []) {
    const r = Object.fromEntries(SPALTEN.map((k, i) => [k, roh[i]]));
    z.zeilen++;
    if (ware.has(r.idItem)) { z.ware++; continue; }
    const name = marktName(katalogName(r.name));
    if (r.uuid) {
      z.mitKennung++;
      const h = perGuid.get(String(r.uuid).toLowerCase());
      if (!h) { z.kennungFremd++; continue; }
      if (marktName(h.it.name) !== name) { z.nameWeicht++; continue; }
      if (h.ausfuehrung) { z.nurAusfuehrung++; continue; }
      z.kennungTreffer++;
      nimm(h.it, 'uuid', r);
    } else {
      z.ohneKennung++;
      const c = perName.get(name);
      if (!c) continue;
      if (c.length > 1) { z.nameMehrdeutig++; continue; }
      if ((c[0].game?.variants?.length ?? 0) > 1) { z.nameAusfuehrungen++; continue; }
      z.nameTreffer++;
      nimm(c[0], 'name', r);
    }
  }

  const je = new Map();
  for (const it of items) {
    const m = kandidaten.get(it.id);
    if (!m) continue;
    if (imShop(it)) { z.imShop++; continue; }
    if (istWare(it)) { z.warenKategorie++; continue; }
    let wahl = [...m.values()];
    if (wahl.length > 1) {
      const perKennung = wahl.filter((e) => e.ueber === 'uuid');
      wahl = perKennung.length ? perKennung : wahl;
    }
    if (wahl.length !== 1) { z.doppelt++; continue; }
    const e = wahl[0];
    // Eine Stufe je Eintrag (UEX: ein Datensatz je Kombination); kaeme eine
    // doppelt, waere die Zeile nicht eindeutig — dann lieber kein Preis.
    if (new Set(e.stufen.map((s) => s.stufe)).size !== e.stufen.length) { z.doppelt++; continue; }
    e.stufen.sort((a, b) => a.stufe - b.stufe);
    je.set(it.id, e);
  }
  z.items = je.size;
  return { je, zaehler: z };
}

/**
 * Die Stufe, die als Ueberschrift steht: Q0, wo es sie gibt (das Item ohne
 * Qualitaetswert), sonst die Stufe mit den meisten Angeboten (bei Gleichstand
 * die niedrigere).
 */
export function hauptStufe(e) {
  const q0 = e.stufen.find((s) => s.stufe === 0);
  if (q0) return q0;
  return [...e.stufen].sort((a, b) => b.angebote - a.angebote || a.stufe - b.stufe)[0];
}

/** Kompakte Form fuer /items-wege.json: [idItem, [stufe, angebote, schnitt] …]. */
export const marktKompakt = (e) => [e.idItem, ...e.stufen.map((s) => [s.stufe, s.angebote, s.schnitt])];
