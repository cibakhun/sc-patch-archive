/* ============================================================
   item-ausfuehrung.mjs — wann zwei gleichnamige Spiel-Records
   DERSELBE Gegenstand sind und wann nicht.

   Der Katalog ist nach Anzeigenamen geschluesselt (Preise und Kauforte
   kennen nur den Namen). Das Spiel vergibt Namen aber locker: „Jericho XL“
   ist ein Raketenwerfer von Hurston (18 Raketen S1, Mustang Delta) UND einer
   von Firestorm (9 Raketen S3, Vanguard Harbinger); „ADP-mk4 Core Justified“
   heissen Helm, Torso und Beine; „M9A Cannon“ S7 ist die Laserkanone und die
   ballistische der Javelin. Bis zum 29.11.2026 verglich datamine-items.mjs
   nur Groesse, Grade und Klasse — der Eintrag mischte dann Beschreibung des
   einen mit Hersteller und Magazin des anderen.

   Eine AUSFUEHRUNG ist hier, was ein Spieler als eigenen Gegenstand erlebt:
     Kategorie | Groesse | Grade | Klasse | Hersteller | Schadensarten.
   Ein unbekannter Hersteller (null) widerspricht keinem bekannten. Verglichen
   wird der HerstellerNAME, nicht der Code: dieselbe Firma fuehrt im Spiel
   oft mehrere Codes (XIAN/XNAA „Aopoa“, GRIN/GRIN_Weapons, CRLF/CRLF_Medgun),
   und die sind fuer den Spieler kein anderer Hersteller.

   Nicht jede Wertabweichung ist ein eigener Gegenstand. Das Spiel fuehrt
   zu vielen Teilen Sonderfassungen: fuer Geschuetztuerme, NPC, Arena
   Commander, Starter-Pakete, Low-Poly-Modelle („klwe_laserrepeater_s5_turret“,
   „_idris_m“, „_ai_exclusive“, „_ea_elim“, „_carrack“). Ihr Dateiname ist der
   des Grundteils plus Zusatz. Ein solcher ABLEGER gehoert immer zur
   Ausfuehrung seines Grundteils, und er vertritt sie nie, solange das
   Grundteil da ist: die Spielzeugpistole zeigte sonst den Schaden der
   Arena-Commander-Fassung (1.200 statt keinem), der Feuerloescher den eines
   Zuenders.

   Seit dem 03.12.2026 gilt zusaetzlich: Ein SPIELER-Record mit anderen
   Werten ist ein eigener Gegenstand, auch als Ableger. Die Seite zeigte
   sonst die Werte EINES Records fuer alle (PyroBurst Scattergun: 40 statt
   70 Schuss/min an der Sabre Comet; CF-117 Bulldog der ATLS IKTI; die
   Bauteil-HP der Rumpfpanzerung je Schiff). Records, die nur den Namen
   leihen (scripts/lib/record-art.mjs: Referenz, KI, Schadensmodell …),
   trennt das nicht ab; sie reisen weiter als Alias mit. Gezaehlt wird, was
   verify:item-spieldaten [6] vergleicht (WERTE_OHNE bleibt draussen).

   Benutzt von scripts/datamine-items.mjs (Dedupe) und
   scripts/verify-geschwister.mjs (Tor, rechnet aus
   src/data/item-geschwister.json nach). EINE Regel, zwei Leser.
   ============================================================ */

import { createHash } from 'node:crypto';
import { nichtSpieler } from './record-art.mjs';

/** Dateistamm ohne Endung, klein. */
export const stamm = (file) => String(file || '').replace(/\.xml$/i, '').toLowerCase();

/** Schadensarten eines Wertesatzes, sortiert ('physical+energy' …), '' ohne Schaden. */
export const schadensarten = (stats) => Object.keys(stats?.damage ?? {}).sort().join('+');

/** Hersteller als Vergleichsschluessel: Name (klein), sonst Code; null = unbekannt. */
export const herstellerSchluessel = (r) =>
  String(r.manufacturer || r.manufacturerCode || '').trim().toLowerCase() || null;

/**
 * Alles ausser dem Hersteller, was eine Ausfuehrung ausmacht. Anders als beim
 * Hersteller (fehlt er, passt er zu jedem) ist hier ein fehlender Wert ein
 * eigener Wert: Als Platzhalter koennte ein unbekannter Wert zwei Records mit
 * widersprechenden bekannten Werten in eine Ausfuehrung ziehen. Zu viel
 * getrennt zeigt eine Ausfuehrung mehr, zu viel zusammengelegt zeigt falsche
 * Werte — genau den Fehler, den diese Regel behebt. Ableger (siehe grundteil)
 * gehen an der Kennung vorbei zu ihrem Grundteil. Gemessen 29.11.2026
 * (CL 13220821): keine zwei Ausfuehrungen eines Namens, die nur ein fehlender
 * Wert trennt.
 */
export const kennung = (r) =>
  [r.category ?? '-', r.size ?? '-', r.grade ?? '-', r.class ?? '-', r.schaden ?? schadensarten(r.stats)].join('|');

/** Werte, die verify:item-spieldaten [6] nicht je Record vergleicht. */
export const WERTE_OHNE = new Set(['effects', 'ndr', 'modes']);

/**
 * Nachkommastellen, auf die der Katalog ein Feld rundet (Rest: 2). Auf
 * dieselben Stellen vergleicht verify:item-spieldaten (item-feldpruefung.mjs)
 * Seite und Record; hier stehen sie, damit Trennung und Pruefung EINE
 * Gleichheit haben (cubic 4782179410 auf #518).
 */
export const WERTE_STELLEN = { range: 0, storageScu: 6, volumeScu: 4, lifetime: 3, decayRatio: 3, integrityToBreak: 3, spreadMin: 3, spreadMax: 3, heatPerShot: 3, fuelPerGm: 4, oxygen: 4, resist: 3, absorb: 3 };

const rund = (x, stellen) => (typeof x === 'number' ? Math.round(x * 10 ** stellen) / 10 ** stellen + 0 : x);
const ordne = (o, stellen) => {
  if (Array.isArray(o)) return o.map((x) => ordne(x, stellen));
  if (o && typeof o === 'object') return Object.fromEntries(Object.keys(o).sort().map((k) => [k, ordne(o[k], stellen)]));
  return rund(o, stellen);
};
/**
 * Die Spielwerte eines Records als Vergleichsschluessel: alle Kennzahlen
 * ausser WERTE_OHNE, Schluessel sortiert, jede Zahl auf die Stellen ihres
 * Felds gerundet (WERTE_STELLEN, wie die Seite sie zeigt und [6] sie
 * vergleicht). Gleicher Schluessel = die Seite stimmt fuer beide Records;
 * zwei Records, die sich erst hinter diesen Stellen unterscheiden, sind
 * keine zwei Ausfuehrungen.
 */
export const werteSchluessel = (stats) => {
  const felder = Object.keys(stats ?? {}).filter((k) => !WERTE_OHNE.has(k)).sort();
  return JSON.stringify(Object.fromEntries(felder.map((k) => [k, ordne(stats[k], WERTE_STELLEN[k] ?? 2)])));
};

/** Kurzform von werteSchluessel fuer den Nachweis (src/data/item-geschwister.json). */
export const werteKennung = (stats) => createHash('sha1').update(werteSchluessel(stats)).digest('hex').slice(0, 12);

/** Wertesatz eines Records: aus dem Nachweis (`werte`) oder aus seinen Kennzahlen. */
const werteVon = (r) => r.werte ?? werteKennung(r.stats);

/**
 * Schiffe je Record-Klasse aus der Serienausstattung (src/data/ship-loadouts.json
 * und src/data/ship-klassen.json, beide datamine:loadouts) mit den Anzeigenamen
 * aus src/data/vehicles.json. ship-klassen.json fuehrt auch, was ship-loadouts.json
 * als Traeger oder Einbau auslaesst: Panzerung, Tuerme, Raketenhalter.
 * @returns {Map<string, Set<string>>} Klasse (klein) -> Schiffsnamen
 */
export function schiffeJeKlasse(loadouts, vehicles, klassen) {
  const name = new Map((vehicles?.vehicles ?? []).map((v) => [v.id, v.name]));
  const out = new Map();
  const trage = (cls, id) => {
    if (typeof cls !== 'string') return;
    const k = cls.toLowerCase();
    if (!out.has(k)) out.set(k, new Set());
    out.get(k).add(name.get(id) ?? id);
  };
  for (const [id, ports] of Object.entries(loadouts?.ships ?? {})) {
    for (const teile of Object.values(ports ?? {})) {
      for (const t of Array.isArray(teile) ? teile : []) trage(t?.cls, id);
    }
  }
  for (const [id, liste] of Object.entries(klassen?.ships ?? {})) {
    for (const cls of Array.isArray(liste) ? liste : []) trage(cls, id);
  }
  return out;
}

/** Schiffe, die einen der Records ab Werk tragen, sortiert; null ohne. */
export function schiffeVon(recs, jeKlasse) {
  const s = new Set();
  for (const r of recs) for (const n of jeKlasse.get(stamm(r.file)) ?? []) s.add(n);
  return s.size ? [...s].sort((a, b) => a.localeCompare(b, 'en')) : null;
}

/**
 * Zusaetze, die KEINE Sonderfassung bezeichnen, sondern das Nachfolgemodell:
 * „_mk2“ (Hornet Mk II) und „_gs“ (Gold-Standard-Ueberarbeitung von
 * Constellation, Aurora, Hammerhead). Dort ist der Stamm ohne Zusatz das
 * aeltere Modell und darf den Nachfolger nicht verdraengen; beide bleiben
 * gleichrangig, und die Wertigkeit entscheidet wie vor dem 29.11.2026.
 */
const NACHFOLGER = /^_(?:mk\d+|gs)(?:_|$)/;

/**
 * Grundteil eines Records unter seinen Geschwistern: gleiche Groesse, und der
 * eigene Dateistamm ist der des Grundteils plus „_…“ (ausser NACHFOLGER). Bei
 * mehreren Kandidaten der kuerzeste Stamm (der allgemeinste). null = selbst
 * ein Grundteil.
 */
export function grundteil(r, geschwister) {
  const s = stamm(r.file);
  let best = null;
  for (const g of geschwister) {
    if (g === r || g.size !== r.size) continue;
    const gs = stamm(g.file);
    if (!gs || !s.startsWith(gs + '_') || NACHFOLGER.test(s.slice(gs.length))) continue;
    if (!best || gs.length < stamm(best.file).length) best = g;
  }
  return best;
}

/**
 * Teilt die Records EINES Anzeigenamens in Ausfuehrungen.
 *
 * @param recs  Records mit { id, file, category, size, grade, class,
 *              manufacturer, manufacturerCode, stats | schaden }. Requisiten/Hologramme
 *              (`nurAlias`) bilden nie eine eigene Ausfuehrung; sie haengen
 *              sich an eine passende an oder bleiben draussen.
 * @param score Wertigkeit eines Records (mehr Werte = besser), fuer die Wahl
 *              des Vertreters; Gleichstand: der fruehere Record gewinnt.
 * @returns {{ausf: {vertreter, recs, hersteller}[], draussen: object[]}}
 *          ausf in Reihenfolge ihrer Vertreter (bester zuerst).
 */
export function ausfuehrungen(recs, score, nurAlias = () => false) {
  // Records, die den Namen nur leihen (record-art.mjs), eroeffnen keine eigene
  // Ausfuehrung, solange es unter dem Namen einen Spieler-Record gibt: sie
  // haengen sich unten an eine passende an (03.12.2026, EE16 — sonst stand ein
  // Fernglas-Okular als zweite Ausfuehrung neben dem Zielfernrohr).
  const spielerDa = recs.some((r) => !nurAlias(r) && !nichtSpieler(r.file));
  const leihtNur = (r) => spielerDa && !nurAlias(r) && !!nichtSpieler(r.file);
  const echt = recs.filter((r) => !nurAlias(r) && !leihtNur(r));
  const wurzel = new Map();
  for (const r of echt) {
    let w = r, schritte = 0;
    for (let g = grundteil(w, echt); g && schritte < 16; g = grundteil(w, echt), schritte++) w = g;
    wurzel.set(r, w);
  }
  // Grundteile zuerst, darin die mit bekanntem Hersteller, dann nach Wert —
  // so legt ein Teil mit Hersteller die Ausfuehrung an, und ein namenloses
  // schliesst sich an statt eine eigene zu eroeffnen.
  const reihe = echt.map((r, i) => ({ r, i }));
  const ord = (a, b) =>
    (wurzel.get(a.r) === a.r ? 0 : 1) - (wurzel.get(b.r) === b.r ? 0 : 1) ||
    (herstellerSchluessel(a.r) ? 0 : 1) - (herstellerSchluessel(b.r) ? 0 : 1) ||
    score(b.r) - score(a.r) || a.i - b.i;
  reihe.sort(ord);
  const ausf = [];
  const von = new Map();
  for (const { r } of reihe) {
    const w = wurzel.get(r);
    if (w !== r) continue;
    const k = kennung(r);
    const h = herstellerSchluessel(r);
    let a = ausf.find((x) => x.k === k && (!h || !x.hersteller || x.hersteller === h));
    if (!a) ausf.push((a = { k, hersteller: h, recs: [] }));
    else if (!a.hersteller && h) a.hersteller = h;
    a.recs.push(r);
    von.set(r, a);
  }
  for (const { r } of reihe) if (!von.has(r)) { const a = von.get(wurzel.get(r)); a.recs.push(r); von.set(r, a); }
  // Vertreter: bestes Grundteil der Ausfuehrung (Ableger nur, wenn es keins gibt)
  for (const a of ausf) {
    const grund = a.recs.filter((r) => wurzel.get(r) === r);
    a.vertreter = [...grund].sort((x, y) => score(y) - score(x) || echt.indexOf(x) - echt.indexOf(y))[0];
  }
  ausf.sort((x, y) => score(y.vertreter) - score(x.vertreter) || echt.indexOf(x.vertreter) - echt.indexOf(y.vertreter));
  // Werte (03.12.2026): Spieler-Records mit anderen Werten als der Vertreter
  // bilden je Wertesatz eine eigene Ausfuehrung, direkt hinter ihrer —
  // Reihenfolge und Hangar-Schluessel der bisherigen bleiben so stehen.
  // Records, die nur den Namen leihen (record-art.mjs), bleiben beim Satz
  // mit gleichen Werten, sonst beim Vertreter.
  const geteilt = [];
  for (const a of ausf) {
    const vk = werteVon(a.vertreter);
    const saetze = new Map([[vk, []]]);
    const leiher = [];
    for (const r of a.recs) {
      if (nichtSpieler(r.file)) { leiher.push(r); continue; }
      const k = werteVon(r);
      if (!saetze.has(k)) saetze.set(k, []);
      saetze.get(k).push(r);
    }
    for (const r of leiher) (saetze.get(werteVon(r)) ?? saetze.get(vk)).push(r);
    let erster = true;
    for (const rs of saetze.values()) {
      if (erster) { geteilt.push({ ...a, recs: rs }); erster = false; continue; }
      // Vertreter des abgeteilten Satzes: sein bestes Grundteil, sonst sein bester Ableger
      const grund = rs.filter((r) => wurzel.get(r) === r);
      const vertreter = [...(grund.length ? grund : rs)].sort((x, y) => score(y) - score(x) || echt.indexOf(x) - echt.indexOf(y))[0];
      geteilt.push({ k: a.k, hersteller: a.hersteller, recs: rs, vertreter, nachWerten: true });
    }
  }
  // Namensleiher: an die Ausfuehrung mit gleicher Kennung und gleichen Werten,
  // sonst gleicher Kennung, sonst an die erste — ihre Record-Id bleibt so dem
  // Item zugeordnet, ihre Werte zaehlen nirgends.
  for (const r of recs.filter(leihtNur)) {
    const h = herstellerSchluessel(r);
    const passt = geteilt.filter((x) => x.k === kennung(r) && (!h || !x.hersteller || x.hersteller === h));
    const w = werteVon(r);
    (passt.find((x) => x.recs.some((y) => werteVon(y) === w)) ?? passt[0] ?? geteilt[0]).recs.push(r);
  }
  // Requisiten: an die erste Ausfuehrung mit gleicher Kennung, sonst draussen
  const draussen = [];
  for (const r of recs.filter(nurAlias)) {
    const h = herstellerSchluessel(r);
    const a = geteilt.find((x) => x.k === kennung(r) && (!h || !x.hersteller || x.hersteller === h));
    if (a) a.recs.push(r); else draussen.push(r);
  }
  return { ausf: geteilt.map(({ vertreter, recs: rs, hersteller, nachWerten }) => ({ vertreter, recs: rs, hersteller, nachWerten: !!nachWerten })), draussen };
}

/**
 * Schluessel je Ausfuehrung fuer die Hangar-Werkstatt (src/lib/hangar/
 * layouts.ts, scripts/extract-hangar-sources.mjs). Gespeicherte Loadouts
 * tragen diese Schluessel, sie muessen also stabil bleiben:
 *   - mehrere Groessen: '<id>~<groesse>' wie seit jeher,
 *   - nur eine Groesse: '<id>' wie zuvor fuer den einzelnen Eintrag.
 * Die erste Ausfuehrung einer Groesse (der Vertreter, siehe Sortierung in
 * datamine-items.mjs) behaelt diesen Schluessel; jede weitere gleich grosse
 * haengt ihre Record-Klasse an ('jericho-xl~rpod_s3_hrst_18x_s1').
 *
 * @param {string} id
 * @param {{ size: number|null, cls?: string|null, guid?: string|null }[]} variants
 * @returns {string[]} in der Reihenfolge von `variants`
 */
export function ausfuehrungsSchluessel(id, variants) {
  const groessen = new Set(variants.map((v) => v.size));
  const vergeben = new Set();
  return variants.map((v, i) => {
    const grund = groessen.size > 1 ? `${id}~${v.size}` : id;
    if (!vergeben.has(grund)) { vergeben.add(grund); return grund; }
    let k = `${grund}~${String(v.cls || v.guid || i).toLowerCase()}`;
    while (vergeben.has(k)) k += `-${i}`;
    vergeben.add(k);
    return k;
  });
}
