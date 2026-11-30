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

   Benutzt von scripts/datamine-items.mjs (Dedupe) und
   scripts/verify-geschwister.mjs (Tor, rechnet aus
   src/data/item-geschwister.json nach). EINE Regel, zwei Leser.
   ============================================================ */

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
  const echt = recs.filter((r) => !nurAlias(r));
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
  // Requisiten: an die erste Ausfuehrung mit gleicher Kennung, sonst draussen
  const draussen = [];
  for (const r of recs.filter(nurAlias)) {
    const h = herstellerSchluessel(r);
    const a = ausf.find((x) => x.k === kennung(r) && (!h || !x.hersteller || x.hersteller === h));
    if (a) a.recs.push(r); else draussen.push(r);
  }
  return { ausf: ausf.map(({ vertreter, recs: rs, hersteller }) => ({ vertreter, recs: rs, hersteller })), draussen };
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
