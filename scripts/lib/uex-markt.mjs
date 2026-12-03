// uex-markt.mjs — Spielermarkt-Preise von UEX: welche Zeile zu welchem Item gehoert.
//
// WARUM ES DAS GIBT (Krisz 03.12.2026): „bei items die nicht in ingamestore zu
// kaufen sind, möchte ich gerne durchschnittspreis sehen von uex“. Fuer solche
// Items ist der UEX-Spielermarkt der einzige Preis, den es gibt: Spieler bieten
// sie dort an, UEX mittelt die Angebote je Item und Qualitaetsstufe
// (/2.0/marketplace_prices_averages_all, geholt von scripts/fetch-uex-markt.mjs).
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
export const SPALTEN = ['idItem', 'uuid', 'name', 'stufe', 'angebote', 'schnitt', 'woche', 'monat'];

/**
 * Ordnet die Zeilen der Datendatei den Items des Katalogs zu.
 * @param {Array<object>} items  assets/universal-items.json `items`
 * @param {{zeilen: Array<Array>, ware?: number[]}} markt  src/data/uex-markt.json
 * @returns {{ je: Map<string, {idItem: number, ueber: 'uuid'|'name', stufen: Array<{stufe:number, angebote:number, schnitt:number, woche:number, monat:number}>}>, zaehler: Record<string, number> }}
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
    e.stufen.push({ stufe: r.stufe, angebote: r.angebote, schnitt: r.schnitt, woche: r.woche, monat: r.monat });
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
