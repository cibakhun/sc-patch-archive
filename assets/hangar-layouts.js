// Layout-Werkstatt im Hangar (/hangar.html, /de/hangar.html): Waffen und
// Bauteile eines Schiffs tauschen, das Layout im Browser speichern und als
// Link teilen. Der Controller der Seite (assets/hangar-overview.js) laedt
// dieses Modul erst, wenn jemand die Werkstatt oeffnet oder ein Link mit
// ?layout= kommt, und ruft initWorkshop(doc, bridge).
//
// Der Controller besitzt Zustand und Adresse. Das Layout in Arbeit steht dort
// als lo (URL-Form ?layout=<code>): offen ist die Werkstatt genau dann, wenn
// lo gesetzt ist, und jede Aenderung schreibt den Code neu. Neuladen,
// Zurueck und "Link kopieren" der Seite tragen das Layout so ohne eigenes
// Zutun mit. Der Slot in der Auswahl folgt hp, dem Hardpoint des Controllers:
// sein Marker hebt sich hervor, und ein Klick auf einen Marker oeffnet den Slot.
//
// Daten: /hangar-layouts.json (src/lib/hangar/layouts.ts). Woerter: #hgl-msg
// (src/components/hangar/LayoutWorkshop.astro), keines steht hier.
//
// Gespeichert wird in localStorage unter 'vb.layouts.v1'. Ein Layout ist
// { id, ship, name, slots: { <slot>: <bauteil> }, racks?: { <slot>: <halter> },
// paint?, created, updated }; slots nennt nur Abweichungen von der Serie,
// racks die getauschten Raketenhalterungen (dann steht die Rakete des Slots
// immer ausdruecklich in slots), paint die Lackierung, wenn es nicht der
// Serienlack ist. Dasselbe Format traegt spaeter den
// Kennwert-Ueberblick und den Vergleich zweier Layouts. Beim Import passiert
// nichts; die Tests rufen die reinen Funktionen.
//
// Konto (Krisz 10-29: "loadouts sollen accountgebunden gespeichert werden"):
// Ohne Anmeldung bleibt alles unter 'vb.layouts.v1' in diesem Browser. Mit
// Anmeldung liest und schreibt die Seite den Spiegel 'vb.layouts.v1.<uid>'
// (sofort, ohne Netz), und syncLayouts() gleicht ihn mit der Tabelle
// hangar_layouts ab: je Layout gewinnt der juengere Stand (rev), Loeschen
// laeuft als Grabstein, und die Gast-Layouts dieses Browsers wandern beim
// ersten Abgleich ins Konto. Wie die Flotte (assets/fleet.js) folgt der
// Schluessel der gespeicherten Sitzung bei jedem Zugriff, nicht erst dem Netz.

export const LAYOUT_VERSION = 1;
export const STORE_KEY = 'vb.layouts.v1';
export const MAX_SAVED = 200;
export const MAX_NAME = 60;
const SHIP_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const SLOT_RE = /^[a-z0-9][a-z0-9_.-]{0,99}$/;
const ITEM_RE = /^[a-z0-9][a-z0-9~._-]{0,119}$/;
const PAINT_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const CODE_RE = /^[A-Za-z0-9_-]{1,4000}$/;

/* ---------------------------------------------------------- Link-Code --- */

/** UTF-8-Text nach base64url ohne Fuellzeichen. */
export function toB64url(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Umkehrung von toB64url; null bei kaputtem Code. */
export function fromB64url(code) {
  try {
    const bin = atob(String(code).replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

const cleanName = (name) => (typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) : '');
/** Kennung einer Lackierung oder null (Serienlack). */
const cleanPaint = (p) => (typeof p === 'string' && PAINT_RE.test(p) ? p : null);

/** Nur wohlgeformte Schluessel, sortiert: gleiche Layouts ergeben gleiche Codes. */
function cleanSlotMap(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const k of Object.keys(raw).sort()) {
    const v = raw[k];
    if (SLOT_RE.test(k) && typeof v === 'string' && ITEM_RE.test(v)) out[k] = v;
  }
  return out;
}

/**
 * Layout nach Link-Code: base64url von [1, name, slots] und, wenn nicht
 * Serienlack, der Lackierung als viertem Feld; getauschte Raketenhalterungen
 * als fuenftes (die Lackierung steht dann als '' davor, wenn es der
 * Serienlack ist). Aeltere Seiten lesen die hinteren Felder nicht und zeigen
 * den Rest. Das Schiff steht daneben in ?ship=, damit ein leeres Layout auf
 * jedes Schiff passt.
 *   encodeLayout({ name: '', slots: {} }) === 'WzEsIiIse31d'
 * @param {{ name?: string, slots?: Record<string, string>, racks?: Record<string, string>, paint?: string|null }} lo @returns {string}
 */
export function encodeLayout(lo) {
  const v = [LAYOUT_VERSION, cleanName(lo.name), cleanSlotMap(lo.slots)];
  const paint = cleanPaint(lo.paint);
  const racks = cleanSlotMap(lo.racks);
  const hasRacks = Object.keys(racks).length > 0;
  if (paint || hasRacks) v.push(paint ?? '');
  if (hasRacks) v.push(racks);
  return toB64url(JSON.stringify(v));
}

/** Das leere Layout: Serie, ohne Namen. Oeffnet die Werkstatt fuer jedes Schiff. */
export const EMPTY_CODE = encodeLayout({ name: '', slots: {} });

/**
 * Link-Code nach Layout; null, wenn der Code nicht von encodeLayout stammen kann.
 * @param {string} code @returns {{ name: string, slots: Record<string, string>, racks?: Record<string, string>, paint?: string }|null}
 */
export function decodeLayout(code) {
  if (typeof code !== 'string' || !CODE_RE.test(code)) return null;
  const text = fromB64url(code);
  if (text == null) return null;
  let v;
  try { v = JSON.parse(text); } catch { return null; }
  if (!Array.isArray(v) || v[0] !== LAYOUT_VERSION || typeof v[1] !== 'string') return null;
  const paint = cleanPaint(v[3]);
  const racks = cleanSlotMap(v[4]);
  return { name: cleanName(v[1]), slots: cleanSlotMap(v[2]), ...(Object.keys(racks).length ? { racks } : {}), ...(paint ? { paint } : {}) };
}

/* ---------------------------------------------------------- Datenmodell --- */

/**
 * Die Slots eines Schiffs aus /hangar-layouts.json als Objekte. racks: die
 * Halterungen, die das Spiel an diesem Raketenport erlaubt, Serie zuerst;
 * null, wenn es keine Wahl gibt. empty: die Halterung kommt ab Werk ohne
 * Munition (Eclipse, Gladiator); ohne Serienteil heisst der Slot dann "Leer".
 * @param {ReadonlyArray<readonly [string, string, number, string|0, string, number, (string[]|0)?, 1?]>} rows
 */
export function shipSlots(rows) {
  return (rows ?? []).map(([key, type, size, stock, group, count, racks, empty]) =>
    ({ key, type, size, stock: stock || null, group, count, racks: Array.isArray(racks) && racks.length > 1 ? racks : null, empty: empty === 1 && !stock }));
}

/** Passt das Bauteil in den Slot? Dieselbe Art, dieselbe Groesse (bei Raketen: derselbe Untertyp). */
export function fits(item, slot) {
  return !!item && item[2] === slot.type && item[3] === slot.size;
}

/**
 * Der Slot, wie die gewaehlte Halterung ihn formt: Art, Groesse und Anzahl
 * der Raketen kommen von ihr. Ohne Wahl, mit der Serienhalterung oder einer
 * Halterung, die hier nicht passt, der Slot selbst.
 * racks: { <halter>: [nameEn, nameDe|0, groesse, plaetze, raketengroesse, art, hersteller|0, preis|0] }
 */
export function rackSlot(slot, rack, racks) {
  const r = rack && rack !== slot.racks?.[0] && slot.racks?.includes(rack) ? racks?.[rack] : null;
  return r ? { ...slot, type: r[5], size: r[4], count: r[3] } : slot;
}

/**
 * Die Rakete fuer eine neu gewaehlte Halterung: die bisherige, wenn sie
 * passt, sonst die staerkste mit demselben Verfolgungssignal, sonst die
 * staerkste ueberhaupt; null, wenn keine passt.
 */
export function rackMissile(slot, items, prefer) {
  const keys = candidates(slot, items);
  if (prefer && keys.includes(prefer)) return prefer;
  const trk = items[prefer]?.[8]?.trk;
  return keys.find((k) => trk && items[k][8]?.trk === trk) ?? keys[0] ?? null;
}

/**
 * Bringt Abweichungen in die gueltige Form fuer dieses Schiff: unbekannte
 * Slots, unpassende Halterungen und unpassende Bauteile fallen weg (und
 * zaehlen als dropped), ein Eintrag gleich der Serie faellt still weg. Mit
 * getauschter Halterung steht die Rakete immer ausdruecklich da; fehlt sie
 * oder passt sie nicht, waehlt rackMissile eine (zaehlt als dropped, wenn
 * eine da war).
 * @returns {{ slots: Record<string, string>, racks: Record<string, string>, dropped: number }}
 */
export function cleanSlots(raw, slots, items, rawRacks = null, racks = null) {
  const byKey = new Map(slots.map((s) => [s.key, s]));
  const outR = {};
  let dropped = 0;
  for (const [k, v] of Object.entries(rawRacks ?? {})) {
    const slot = byKey.get(k);
    if (!slot?.racks?.includes(v) || !racks?.[v]) { dropped++; continue; }
    if (v !== slot.racks[0]) outR[k] = v;
  }
  const out = {};
  for (const [k, v] of Object.entries(raw ?? {})) {
    const slot = byKey.get(k);
    if (!slot || !fits(items[v], rackSlot(slot, outR[k], racks))) { dropped++; continue; }
    if (v !== slot.stock || outR[k]) out[k] = v;
  }
  for (const k of Object.keys(outR)) {
    if (out[k]) continue;
    const slot = byKey.get(k);
    const m = rackMissile(rackSlot(slot, outR[k], racks), items, slot.stock);
    if (m) out[k] = m;
    else { delete outR[k]; dropped++; }
  }
  return { slots: cleanSlotMap(out), racks: cleanSlotMap(outR), dropped };
}

/**
 * Alle Bauteile, die in den Slot passen, staerkster Kennwert zuerst, bei
 * Gleichstand nach Namen.
 * @returns {string[]}
 */
export function candidates(slot, items) {
  return Object.keys(items)
    .filter((k) => fits(items[k], slot))
    .sort((a, b) => items[b][7] - items[a][7] || items[a][0].localeCompare(items[b][0], 'en'));
}

/**
 * Abstand eines Kennwerts zum eingebauten Teil in ganzen Prozent; null ohne
 * Bezug. deltaPct(110, 100) === 10, deltaPct(5, 0) === null.
 */
export function deltaPct(value, base) {
  if (!Number.isFinite(value) || !Number.isFinite(base) || base <= 0) return null;
  return Math.round(((value - base) / base) * 100);
}

/**
 * Werte, bei denen weniger besser ist (Schluessel wie ihre Woerter sp.*): der
 * Pfeil zeigt die Richtung, die Farbe das Urteil. EINE Liste fuer Advanced
 * Loadout (assets/hangar-loadout.js) und das Datenblatt des Bauteils.
 */
export const LOWER = new Set(['sp.spread', 'sp.heat', 'sp.ovf', 'sp.chd', 'sp.lkT', 'sp.pw', 'sp.em', 'sp.ir', 'sp.spool',
  'sp.arm', 'sp.ign', 'sp.dly', 'sp.down', 'sp.cd', 'sp.fuel', 'sp.full', 'sp.price']);

/**
 * Platz eines Werts in seiner Klasse (Detail Pages 2.0, Richtung B
 * „Einordnung“): values = die Werte aller Teile der Klasse samt dem eigenen,
 * v der eigene. Platz 1 hat der beste Wert (lower: der kleinste); Teile mit
 * demselben Wert teilen den Platz, der naechste Wert steht entsprechend
 * weiter hinten (1, 1, 3). null ohne eigenen Wert.
 * classRank([5, 9, 9, 2], 9) -> { rank: 1, of: 4, same: 1, worse: 2 }
 * @returns {{ rank: number, of: number, same: number, worse: number } | null}
 */
export function classRank(values, v, lower = false) {
  const vs = values.filter(Number.isFinite);
  if (!Number.isFinite(v) || !vs.includes(v)) return null;
  const better = vs.filter((o) => (lower ? o < v : o > v)).length;
  const same = vs.filter((o) => o === v).length - 1;
  return { rank: better + 1, of: vs.length, same, worse: vs.length - better - same - 1 };
}

/**
 * Die Klasse als Streifen: x(v) legt einen Wert auf 0 (schlechtester) bis 100
 * (bester), bei lower gespiegelt, damit rechts immer besser ist; haben alle
 * denselben Wert, liegt er in der Mitte. med: Lage des Medians. dots: je
 * verschiedenem Wert ein Punkt [Lage, Anzahl der Teile], von links.
 * @returns {{ x: (v: number) => number, med: number, dots: [number, number][] } | null}
 */
export function classStrip(values, lower = false) {
  const vs = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!vs.length) return null;
  const lo = vs[0], hi = vs[vs.length - 1];
  const x = (v) => (hi === lo ? 50 : Math.round(((lower ? hi - v : v - lo) / (hi - lo)) * 1000) / 10);
  const mid = vs.length >> 1, med = vs.length % 2 ? vs[mid] : (vs[mid - 1] + vs[mid]) / 2;
  const n = new Map();
  for (const v of vs) n.set(v, (n.get(v) ?? 0) + 1);
  return { x, med: x(med), dots: [...n].map(([v, k]) => [x(v), k]).sort((a, b) => a[0] - b[0]) };
}

/** Gruppen, deren Summe etwas sagt: Feuerkraft, Raketenschaden, Leistung, Kuehlung, Schild. */
export const SUMMED = new Set(['pilot', 'manned', 'remote', 'missile', 'bomb', 'power', 'cooler', 'shield']);
/** Arten im Reiter Waffen: Bordwaffen, Raketenwerfer und alles, was eine Halterung abfeuert. */
export const WEAPON_TYPES = new Set(['gun', 'rocket', 'missile', 'torpedo', 'gmissile', 'bomb']);
/** Arten, die wie Bordwaffen feuern und rechnen (DPS, Salve); Raketenwerfer tauschen nur untereinander. */
export const GUN_TYPES = new Set(['gun', 'rocket']);
/**
 * Kennwert eines Teils zum Summieren: bei Bordwaffen die genaue DPS (der
 * Kennwert ist auf ganze Zahlen gerundet; 24 x 818 statt 24 x 817,88 waeren
 * 3 DPS zu viel), sonst der Kennwert.
 */
export const figure = (it) => (it ? (GUN_TYPES.has(it[2]) ? it[8]?.dps ?? it[7] : it[7]) : 0);
/**
 * Bordwaffe mit Schaden, aber ohne eindeutige DPS (Ladewaffe, offene
 * Feuerfolge, Treffer plus Explosion): sie zaehlt in der Feuerkraft 0, die
 * Summe ist dann nur eine Untergrenze und steht mit „≥“ (29.11.2026).
 */
export const feuerOffen = (it) => !!it && GUN_TYPES.has(it[2]) && it[8]?.offen === 1;
// Ihr Kennwert 0 heisst „nicht bestimmt", nicht „kein Schaden": die Zeile
// zeigt „–", und kein Prozentvergleich rechnet mit ihm (sonst stuende „▼ 100 %")
export const figOffen = (it) => !!it && !it[7] && feuerOffen(it);
// Komponenten, die der Hangar als Teil ans Schiff setzt (wie die Bordwaffen)
const COMPONENT_TYPES = new Set(['power', 'cooler', 'shield', 'quantum', 'radar']);

/**
 * Summe des Kennwerts je Gruppe, jetzt und in Serie (Kennwert mal Stueckzahl;
 * jetzt mit der Anzahl der gewaehlten Halterung). Slots ohne bekanntes Teil
 * zaehlen 0. offen (nur wenn > 0): Waffen ohne eindeutige DPS in der Summe
 * (jetzt), offenSerie dasselbe in Serie; die Summe ist dann eine Untergrenze.
 * offenTausch: ein getauschter Slot traegt auf einer Seite eine solche Waffe,
 * der Abstand jetzt − Serie ist dann unbekannt (sonst hebt sich die
 * Unbekannte auf, weil sie auf beiden Seiten dieselbe ist).
 * @returns {Map<string, { now: number, stock: number, offen?: number, offenSerie?: number, offenTausch?: true }>}
 */
export function groupTotals(slots, layout, items, rackSel = null, racks = null, shieldAct = 0) {
  const out = new Map();
  const gens = { now: [], stock: [] };
  for (const s of slots) {
    if (!SUMMED.has(s.group)) continue;
    const now = layout[s.key] ?? s.stock;
    const n = rackSlot(s, rackSel?.[s.key], racks).count;
    if (s.group === 'shield') {
      for (let i = 0; i < n; i++) gens.now.push([figure(items[now]), 0]);
      for (let i = 0; i < s.count; i++) gens.stock.push([figure(items[s.stock]), 0]);
      if (!out.has('shield')) out.set('shield', { now: 0, stock: 0 });
      continue;
    }
    const t = out.get(s.group) ?? { now: 0, stock: 0 };
    t.now += figure(items[now]) * n;
    t.stock += figure(items[s.stock]) * s.count;
    const oJetzt = feuerOffen(items[now]), oSerie = feuerOffen(items[s.stock]);
    if (oJetzt) t.offen = (t.offen ?? 0) + n;
    if (oSerie) t.offenSerie = (t.offenSerie ?? 0) + s.count;
    if ((oJetzt || oSerie) && (now !== s.stock || n !== s.count)) t.offenTausch = true;
    out.set(s.group, t);
  }
  if (out.has('shield')) out.set('shield', { now: activeShields(gens.now, shieldAct)[0], stock: activeShields(gens.stock, shieldAct)[0] });
  return out;
}

/**
 * Die Kacheln Feuerkraft der Halle, gezaehlt wie die Kennwerte des Schiffs,
 * an denen sie stehen: dps (pilotDps) nur die festen Bordwaffen des
 * Piloten, tdps (turretDps) alle Tuerme, auch die Fernsteuer-Tuerme, die
 * der Pilot feuert (turm: ihre Schluessel aus pilotTurm); beide ohne
 * Raketenwerfer, die der Kennwert nicht kennt. sum(slots) liefert
 * { now, stock } oder null.
 *   holoTiles([{ key: 'a', type: 'gun', group: 'pilot' }, { key: 't', type: 'gun', group: 'pilot' }], new Set(['t']), f)
 *   ruft f mit [a] fuer dps und mit [t] fuer tdps
 */
export function holoTiles(slots, turm, sum) {
  const t = turm ?? new Set();
  const gun = (slots ?? []).filter((s) => s.type === 'gun');
  const fest = gun.filter((s) => s.group === 'pilot' && !t.has(s.key));
  const tuerme = gun.filter((s) => s.group === 'manned' || s.group === 'remote' || (s.group === 'pilot' && t.has(s.key)));
  return { dps: fest.length ? sum(fest) : null, tdps: tuerme.length ? sum(tuerme) : null };
}

/**
 * Die Kacheln der Halle aus dem Stand der Werkstatt: Feuerkraft wie
 * holoTiles, je Kachel die Summe ueber alle Waffengruppen der Auswahl,
 * jetzt und in Serie, dazu der Schild wie in groupTotals. layout, items,
 * rackSel, racks und shieldAct wie dort; turm: die Schluessel aus pilotTurm.
 * board() reicht das Ergebnis unveraendert als tiles an die Tafel. Waffen
 * ohne eindeutige DPS stehen wie in groupTotals dabei (offen, offenSerie,
 * offenTausch): die Summe ist dann nur eine Untergrenze.
 * @returns {{ dps: {now:number,stock:number,offen?:number,offenSerie?:number,offenTausch?:true}|null, tdps: dasselbe|null, shield: {now:number,stock:number}|null }}
 */
export function holoKacheln(slots, layout, items, turm, rackSel = null, racks = null, shieldAct = 0) {
  const sum = (list) => {
    const m = groupTotals(list, layout, items, rackSel, racks);
    const ts = MAIN_WEAPON_GROUPS.map((g) => m.get(g)).filter(Boolean);
    if (!ts.length) return null;
    const r = { now: ts.reduce((a, t) => a + t.now, 0), stock: ts.reduce((a, t) => a + t.stock, 0) };
    const offen = ts.reduce((a, t) => a + (t.offen ?? 0), 0), offenSerie = ts.reduce((a, t) => a + (t.offenSerie ?? 0), 0);
    if (offen) r.offen = offen;
    if (offenSerie) r.offenSerie = offenSerie;
    if (ts.some((t) => t.offenTausch)) r.offenTausch = true;
    return r;
  };
  return { ...holoTiles(slots, turm, sum), shield: groupTotals(slots, layout, items, rackSel, racks, shieldAct).get('shield') ?? null };
}

/**
 * Schild eines Schiffs aus seinen Generatoren, gens = [HP, Aufladung] je
 * Stueck. act: wie viele zugleich arbeiten (layouts shieldAct; ein Raumschiff
 * nutzt hoechstens zwei, der Rest ist Reserve, Zaehlregel D-20 wie im
 * Schiffsblatt). Es zaehlen die staerksten; ohne act alle. Gibt [HP, Aufladung].
 */
export function activeShields(gens, act = 0) {
  const on = act > 0 ? [...gens].sort((a, b) => b[0] - a[0]).slice(0, act) : gens;
  return on.reduce((t, g) => [t[0] + g[0], t[1] + g[1]], [0, 0]);
}

/** Gleicher Inhalt: Schiff, Name, Abweichungen, Halterungen und Lackierung. */
export function sameLayout(a, b) {
  return !!a && !!b && a.ship === b.ship && cleanName(a.name) === cleanName(b.name)
    && JSON.stringify(cleanSlotMap(a.slots)) === JSON.stringify(cleanSlotMap(b.slots))
    && JSON.stringify(cleanSlotMap(a.racks)) === JSON.stringify(cleanSlotMap(b.racks))
    && cleanPaint(a.paint) === cleanPaint(b.paint);
}

/** Waffengruppen in der Reihenfolge, in der sie die Hauptwaffe stellen. */
export const MAIN_WEAPON_GROUPS = ['pilot', 'manned', 'remote'];

/**
 * Die Gruppe eines Slots als Platz: fuer die Hauptwaffe und die „gleichen
 * Plaetze“ des Advanced Loadout. Ein Fernsteuer-Turm, den der Pilot feuert
 * (turm: die Schluessel aus pilotTurm), steht bei den Pilotenwaffen, zaehlt
 * hier aber wie ein Fernsteuer-Turm: mit seinen Schwestertuermen (Reclaimer:
 * sechs), nicht mit den festen Waffen daneben (Starlite, Hermes).
 *   platzGruppe({ key: 't', group: 'pilot' }, new Set(['t'])) === 'remote'
 * @returns {string}
 */
export function platzGruppe(s, turm) {
  return s.group === 'pilot' && turm?.has(s.key) ? 'remote' : s.group;
}

/**
 * Die Hauptwaffe eines Loadouts: die groesste der Pilotenwaffen, ohne sie
 * die groesste der bemannten, dann der ferngesteuerten Tuerme; bei
 * Gleichstand die erste. current(slot) liefert das Bauteil im Slot. turm:
 * die Schluessel aus pilotTurm; ein Fernsteuer-Turm, den der Pilot feuert,
 * steht bei den Pilotenwaffen, stellt die Hauptwaffe aber wie ein
 * Fernsteuer-Turm (die Reclaimer heisst nach ihrer CF-557, nicht nach dem
 * kleinen Turm des Piloten).
 *   mainWeapon([{ group: 'pilot', size: 2, stock: 'a' }, { group: 'pilot', size: 3, stock: 'b' }], (s) => s.stock) === 'b'
 * @returns {string | null}
 */
export function mainWeapon(slots, current, turm = null) {
  for (const g of MAIN_WEAPON_GROUPS) {
    let best = null;
    // Eine Bordwaffe vor einem Raketenwerfer, auch wenn der Werfer groesser ist (Mustang Delta).
    const rank = (s) => (s.type === 'rocket' ? 0 : 100) + (Number(s.size) || 0);
    for (const s of slots ?? []) {
      if (!s || platzGruppe(s, turm) !== g || !current(s)) continue;
      if (!best || rank(s) > rank(best)) best = s;
    }
    if (best) return current(best);
  }
  return null;
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Standardname eines Loadouts ohne eigenen Namen: Schiff · Hauptwaffe · Tag,
 * etwa „Gladius · CF-337 Panther Repeater · 13.11.“ (EN „… · Nov 13“). Er
 * steht vorher als Platzhalter im Feld und wird genau einmal beim Speichern
 * vergeben, nie beim Zeichnen: sameLayout vergleicht den Namen, und am
 * naechsten Tag hiesse ein gespeichertes Loadout sonst „ungespeichert“.
 * Waere er laenger als MAX_NAME, faellt die Waffe weg, nie der Tag (ein
 * ueberlanger Schiffsname wird vor dem Tag gekuerzt).
 *   loadoutName('Gladius', 'Panther', new Date(2026, 10, 13), true) === 'Gladius · Panther · 13.11.'
 *   loadoutName('Gladius', null, new Date(2026, 10, 3), false) === 'Gladius · Nov 3'
 */
export function loadoutName(ship, weapon, when, de) {
  const d = when instanceof Date && !Number.isNaN(when.getTime()) ? when : new Date();
  const tag = de
    ? `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`
    : `${MONTHS_EN[d.getMonth()]} ${d.getDate()}`;
  const voll = [ship, weapon, tag].filter(Boolean).join(' · ');
  if (voll.length <= MAX_NAME) return cleanName(voll);
  // Ohne Waffe; reicht auch das nicht, wird das Schiff gekuerzt, der Tag bleibt.
  const ende = ' · ' + tag;
  const schiff = cleanName(ship).slice(0, MAX_NAME - ende.length).trim();
  return cleanName(schiff ? schiff + ende : tag);
}

/**
 * Schiffsname fuer den Standardnamen: ohne Herstellerkuerzel vorn, wenn es
 * dem Kuerzel der Schiffs-ID entspricht („MISC Prospector“, misc-prospector
 * → „Prospector“). Der Hersteller steht in der Schiffswahl daneben, und das
 * Namensfeld ist schmal. Andere Namen bleiben, wie sie sind („ATLS GEO“ hat
 * die ID argo-atls-geo).
 */
export function shipShort(name, id) {
  const n = String(name || '');
  const code = String(id || '').split('-')[0];
  const t = n.split(' ');
  return code && t.length > 1 && t[0].toLowerCase() === code ? t.slice(1).join(' ') : n;
}

/** Wie viele Slots vom Serienstand abweichen; eine Halterung samt Rakete zaehlt einmal, die Lackierung als eigener Slot. */
export function changeCount(lo) {
  return new Set([...Object.keys(lo.slots ?? {}), ...Object.keys(lo.racks ?? {})]).size + (lo.paint ? 1 : 0);
}

/* ---------------------------------------------------------- Ablage --- */

function cleanEntry(e) {
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !/^[a-z0-9]{4,32}$/.test(e.id) || !SHIP_RE.test(e.ship)) return null;
  const created = Number.isFinite(e.created) ? e.created : 0;
  const paint = cleanPaint(e.paint);
  const racks = cleanSlotMap(e.racks);
  return { id: e.id, ship: e.ship, name: cleanName(e.name), slots: cleanSlotMap(e.slots), ...(Object.keys(racks).length ? { racks } : {}), ...(paint ? { paint } : {}), created, updated: Number.isFinite(e.updated) ? e.updated : created };
}

/**
 * Gespeicherte Layouts in einem Speicher mit getItem/setItem (localStorage).
 * Jede Leseoperation liest neu: ein zweiter Tab schreibt mit. Ein Speicher,
 * der wirft (privates Fenster, voll), liefert eine leere Liste, und save()
 * meldet false. key ist der Schluessel oder eine Funktion, die ihn bei jedem
 * Zugriff nennt (Gast oder Spiegel des Kontos, siehe layoutKey()).
 *
 * Neben den Layouts fuehrt die Ablage rev (id -> Zeitpunkt der letzten
 * Aenderung hier, auch beim Zurueckholen) und gone (id -> Zeitpunkt des
 * Loeschens). Beides braucht nur der Abgleich mit dem Konto; updated bleibt
 * der Zeitstempel, den die Liste zeigt und nach dem sie sortiert.
 * @param {Pick<Storage, 'getItem'|'setItem'>|null} storage @param {() => number} [now]
 * @param {string|(() => string)} [key]
 */
export function createStore(storage, now = Date.now, key = STORE_KEY) {
  const keyNow = () => (typeof key === 'function' ? key() : key);
  const readAll = () => {
    let raw = null;
    try { raw = storage?.getItem(keyNow()) ?? null; } catch { return { list: [], rev: {}, gone: {} }; }
    let v;
    try { v = raw ? JSON.parse(raw) : null; } catch { return { list: [], rev: {}, gone: {} }; }
    const list = Array.isArray(v?.layouts) ? v.layouts.map(cleanEntry).filter(Boolean) : [];
    return { list, rev: cleanStamps(v?.rev), gone: cleanStamps(v?.gone) };
  };
  const read = () => readAll().list;
  const writeAll = ({ list, rev, gone }) => {
    try {
      const keep = list.slice(0, MAX_SAVED);
      const ids = new Set(keep.map((e) => e.id));
      const r = Object.fromEntries(Object.entries(rev).filter(([id]) => ids.has(id)));
      const g = Object.fromEntries(Object.entries(gone).filter(([id]) => !ids.has(id)));
      storage.setItem(keyNow(), JSON.stringify({ v: LAYOUT_VERSION, layouts: keep, ...(Object.keys(r).length ? { rev: r } : {}), ...(Object.keys(g).length ? { gone: g } : {}) }));
      return true;
    } catch {
      return false;
    }
  };
  return {
    /** Der Schluessel, unter dem die Ablage gerade liegt. */
    key: keyNow,
    /** Neueste zuerst. */
    list: () => read().sort((a, b) => b.updated - a.updated),
    get: (id) => read().find((e) => e.id === id) ?? null,
    /** Legt an oder ersetzt (gleiche id); liefert den Eintrag oder null. */
    save(entry) {
      const all = readAll();
      const { list } = all;
      const at = list.findIndex((e) => e.id === entry.id);
      const t = now();
      const e = cleanEntry({ ...entry, created: at >= 0 ? list[at].created : t, updated: t });
      if (!e) return null;
      if (at >= 0) list.splice(at, 1);
      list.unshift(e);
      all.rev[e.id] = t;
      delete all.gone[e.id];
      return writeAll(all) ? e : null;
    },
    remove(id) {
      const all = readAll();
      const at = all.list.findIndex((e) => e.id === id);
      if (at < 0) return null;
      const [gone] = all.list.splice(at, 1);
      all.gone[id] = now();
      return writeAll(all) ? gone : null;
    },
    /** Ein geloeschtes Layout zurueck, mit seinen alten Zeitstempeln. */
    restore(entry) {
      const all = readAll();
      all.list = all.list.filter((e) => e.id !== entry.id);
      const e = cleanEntry(entry);
      if (!e) return false;
      all.list.push(e);
      all.list.sort((a, b) => b.updated - a.updated);
      all.rev[e.id] = now();
      delete all.gone[e.id];
      return writeAll(all);
    },
    /** Rohzustand fuer den Abgleich: Layouts, rev, gone. */
    snapshot: readAll,
    /** Ersetzt den ganzen Zustand (nur der Abgleich). */
    replace: writeAll,
  };
}

const cleanStamps = (o) => {
  const out = {};
  if (o && typeof o === 'object') for (const [id, t] of Object.entries(o)) if (/^[a-z0-9]{4,32}$/.test(id) && Number.isFinite(t)) out[id] = t;
  return out;
};

/* ---------------------------------------------------------- Konto --- */

/** Benutzer-id der gespeicherten Sitzung (VBAccount.peek()) oder null. */
export function sessionUid(sess) {
  const uid = sess?.user?.id;
  return typeof uid === 'string' && /^[0-9a-f-]{36}$/i.test(uid) ? uid.toLowerCase() : null;
}

/** Gast: STORE_KEY; angemeldet: der Spiegel des Kontos. */
export const layoutKey = (uid) => (uid ? `${STORE_KEY}.${uid}` : STORE_KEY);

/**
 * Gleicht den Spiegel des angemeldeten Kontos mit hangar_layouts ab. Darf
 * beliebig oft laufen: jeder Schritt ist ein Upsert mit dem Stand, den er
 * zuletzt gesehen hat.
 *   1. Gast-Layouts dieses Browsers in den Spiegel (rev = jetzt).
 *   2. Server lesen. Je id gewinnt der groessere rev; ein Grabstein (deleted)
 *      mit groesserem oder gleichem rev nimmt das Layout hier weg, ein
 *      juengerer Grabstein von hier loescht es dort.
 *   3. Was hier juenger ist, in EINEM Upsert hochschicken; erst danach fallen
 *      die uebernommenen Gast-Layouts und die bestaetigten Grabsteine weg.
 * Liefert { ok, changed, migrated } — changed: der Spiegel hat sich durch den
 * Server geaendert (die Seite malt neu).
 * @param {{ storage: any, uid: string, rest: (method: string, path: string, body?: any, prefer?: string) => Promise<Response>, now?: () => number }} o
 */
export async function syncLayouts({ storage, uid, rest, now = Date.now }) {
  const mirror = createStore(storage, now, layoutKey(uid));
  const guest = createStore(storage, now, STORE_KEY);
  const t0 = now();

  // 1. Gast-Layouts uebernehmen.
  const g = guest.snapshot();
  const st = mirror.snapshot();
  const migrated = [];
  const seen = new Map(g.list.map((e) => [e.id, e.updated]));
  let moved = false;
  for (const e of g.list) {
    // Schon im Spiegel (ein frueherer Lauf scheiterte am Server): nur noch aufraeumen.
    migrated.push(e.id);
    if (st.list.some((x) => x.id === e.id) || e.id in st.gone) continue;
    st.list.push(e);
    st.rev[e.id] = t0;
    moved = true;
  }
  if (moved && !mirror.replace(st)) return { ok: false, changed: false, migrated: 0 };

  // 2. Server lesen.
  let rows;
  try {
    const r = await rest('GET', 'hangar_layouts?select=id,rev,deleted,entry');
    if (!r.ok) return { ok: false, changed: false, migrated: 0 };
    rows = await r.json();
  } catch {
    return { ok: false, changed: false, migrated: 0 };
  }
  // Waehrend des Lesens kann diese Seite gespeichert haben: frisch lesen.
  const cur = mirror.snapshot();
  const local = new Map(cur.list.map((e) => [e.id, e]));
  const remote = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row.id !== 'string' || !Number.isFinite(row.rev)) continue;
    const entry = row.deleted ? null : cleanEntry(row.entry);
    if (!row.deleted && (!entry || entry.id !== row.id)) continue;
    remote.set(row.id, { rev: row.rev, entry });
  }
  let changed = false;
  const push = [];
  for (const [id, r] of remote) {
    const mine = local.get(id);
    const myRev = mine ? (cur.rev[id] ?? 0) : (cur.gone[id] ?? -1);
    if (r.rev > myRev) {
      // Der Server ist juenger: sein Stand gilt hier.
      if (r.entry) {
        if (!mine || !sameEntry(mine, r.entry)) changed = true;
        local.set(id, r.entry);
        cur.rev[id] = r.rev;
        delete cur.gone[id];
      } else {
        if (mine) changed = true;
        local.delete(id);
        delete cur.rev[id];
        delete cur.gone[id];
      }
    } else if (r.rev === myRev && !r.entry && mine) {
      // Gleichstand zwischen Layout und Grabstein: der Grabstein gewinnt.
      changed = true;
      local.delete(id);
      delete cur.rev[id];
    } else if (r.rev === myRev && r.entry && !mine) {
      push.push({ id, rev: myRev, deleted: true, entry: null });
    } else if (r.rev < myRev) {
      push.push(mine ? { id, rev: myRev, deleted: false, entry: mine } : { id, rev: myRev, deleted: true, entry: null });
    } else if (!mine) {
      delete cur.gone[id]; // beide geloescht, bestaetigt
    }
  }
  for (const [id, mine] of local) {
    if (remote.has(id)) continue;
    cur.rev[id] ??= t0;
    push.push({ id, rev: cur.rev[id], deleted: false, entry: mine });
  }
  // Grabsteine von Layouts, die der Server nie kannte, sind erledigt.
  for (const id of Object.keys(cur.gone)) if (!remote.has(id)) delete cur.gone[id];
  // Was hochgeht, steht vorerst weiter als Grabstein hier (falls der Upsert scheitert).
  for (const p of push) if (p.deleted) cur.gone[p.id] = p.rev;
  cur.list = [...local.values()].sort((a, b) => b.updated - a.updated);
  mirror.replace(cur);

  // 3. Hochschicken.
  if (push.length) {
    let ok = false;
    try {
      const r = await rest('POST', 'hangar_layouts?on_conflict=user_id,id',
        push.map((p) => ({ user_id: uid, id: p.id, rev: p.rev, deleted: p.deleted, entry: p.entry })),
        'resolution=merge-duplicates,return=minimal');
      ok = r.ok;
    } catch { ok = false; }
    if (!ok) return { ok: false, changed, migrated: 0 };
    const after = mirror.snapshot();
    for (const p of push) if (p.deleted && after.gone[p.id] === p.rev) delete after.gone[p.id];
    mirror.replace(after);
  }
  if (migrated.length) {
    const left = guest.snapshot();
    // Nur, was seit dem Uebernehmen unveraendert ist (ein abgemeldeter Tab kann mitschreiben).
    left.list = left.list.filter((e) => !migrated.includes(e.id) || seen.get(e.id) !== e.updated);
    guest.replace(left);
  }
  return { ok: true, changed, migrated: migrated.length };
}

const sameEntry = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Verdrahtet Ablage und Konto fuer eine Seite. account ist window.VBAccount
 * (oder null, solange account-lite fehlt). Liefert
 *   store          die Ablage; ihr Schluessel folgt der Sitzung
 *   signedIn()     ob gerade ein Konto angemeldet ist
 *   sync()         Abgleich jetzt (bei Gast nichts); ruft onChange, wenn sich
 *                  die Liste durch den Server geaendert hat
 *   touched()      nach jedem Speichern/Loeschen: Abgleich kurz danach
 * @param {{ storage: any, account: any, onChange: () => void, win?: any }} o
 */
export function accountStore({ storage, account, onChange, win = globalThis }) {
  const acct = () => account ?? win.VBAccount ?? null;
  const uid = () => sessionUid(acct()?.peek?.());
  const base = createStore(storage, Date.now, () => layoutKey(uid()));
  // Jede Aenderung stoesst kurz danach den Abgleich an (bei Gast tut er nichts).
  const after = (fn) => (...args) => { const r = fn(...args); if (r) touched(); return r; };
  const store = { ...base, save: after(base.save), remove: after(base.remove), restore: after(base.restore) };
  let running = null;
  let again = false;
  let last = null; // Ergebnis des letzten Abgleichs dieses Kontos
  let lastUid = null;
  let timer = 0;
  // Aenderungen dieses Browsers, gezaehlt; `bestaetigt` = so viele hat ein
  // gelungener Abgleich mitgenommen. Was dazwischen liegt, ist noch unterwegs
  // (Frist, wartender oder LAUFENDER Abgleich) und nicht „gespeichert".
  let aenderungen = 0;
  let bestaetigt = 0;
  const run = async () => {
    const a = acct();
    const id = uid();
    if (!a || !id) return null;
    // Vor dem Lesen der Ablage gezaehlt: was danach kommt, nimmt dieser Lauf
    // vielleicht mit, zaehlt aber erst beim naechsten (lieber zu lange offen).
    const bis = aenderungen;
    const sess = await a.session();
    if (!sessionUid(sess) || sessionUid(sess) !== id) {
      // Die gespeicherte Sitzung gehoert noch diesem Konto, ist aber gerade
      // nicht nutzbar (Refresh scheiterte an 5xx, am Netz oder an der Frist):
      // nichts kam an. Ohne diesen Zweig blieb das Ergebnis des VORIGEN Laufs
      // stehen, und die Anzeige sagte „In deinem Konto gespeichert" ueber ein
      // Layout, das nur in diesem Browser lag. Ein Kontowechsel, der gerade
      // passiert, malt die Seite ueber vb-account-session selbst neu.
      if (uid() === id) {
        last = false;
        lastUid = id;
        onChange();
      }
      return null;
    }
    const res = await syncLayouts({ storage, uid: id, rest: (method, path, body, prefer) => a.rest(sess, method, path, body, prefer) });
    last = res.ok;
    lastUid = id;
    if (res.ok) bestaetigt = Math.max(bestaetigt, bis);
    onChange();
    return res;
  };
  const sync = () => {
    if (running) { again = true; return running; }
    running = (async () => {
      try {
        const lock = win.navigator?.locks;
        return lock ? await lock.request('vb.layouts.sync', run) : await run();
      } catch {
        last = false;
        lastUid = uid();
        try { onChange(); } catch { /* Seite malt beim naechsten Mal */ }
        return null;
      } finally {
        running = null;
        if (again) { again = false; sync(); }
      }
    })();
    return running;
  };
  function touched() {
    aenderungen++;
    clearTimeout(timer);
    timer = 0;
    if (uid()) timer = setTimeout(() => { timer = 0; sync(); }, 400);
  }
  // Ein anderer Tab hat den Spiegel dieses Kontos geaendert (gespeichert,
  // geloescht, abgeglichen). Ob das schon im Konto liegt, weiss nur er, und
  // schliesst er vor seinem Abgleich, laege es nur in diesem Browser. Also wie
  // eine eigene Aenderung: offen, bis ein Abgleich HIER es bestaetigt. Steht
  // vor den Ereignissen der Seite (die malt danach neu und liest schon
  // 'pending'); der Abgleich ist idempotent, ein zweiter Tab kostet ein GET.
  if (typeof win.addEventListener === 'function') {
    win.addEventListener('storage', (e) => { if (e?.key && uid() && e.key === base.key()) touched(); });
  }
  /**
   * 'guest' | 'synced' (letzter Abgleich ok und seither nichts offen)
   * | 'pending' (angemeldet, eine Aenderung ist noch unterwegs) | 'error'.
   * `again`: waehrend des laufenden Abgleichs wurde gespeichert, und was
   * danach kam, nimmt erst der naechste mit. Bis der durch ist, ist das
   * Konto nicht auf dem Stand, auch wenn der laufende gelang.
   * `bestaetigt < aenderungen` ohne Frist und ohne `again`: der Abgleich mit
   * der Aenderung laeuft gerade. Ein Abgleich OHNE eigene Aenderung (Tab
   * kehrt zurueck) laesst „gespeichert" stehen: was dieser Browser hatte,
   * liegt schon im Konto; scheitert er, zeigt die Anzeige „error".
   */
  const state = () => {
    const id = uid();
    if (!id) return 'guest';
    if (lastUid !== id || last === null || timer || again) return 'pending';
    if (!last) return 'error';
    return bestaetigt < aenderungen ? 'pending' : 'synced';
  };
  return { store, signedIn: () => !!uid(), state, sync, touched };
}

export const newId = (rnd = Math.random) => Array.from({ length: 10 }, () => '0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(rnd() * 36)]).join('');

/* ---------------------------------------------------------- Werkstatt --- */

/**
 * Verdrahtet die Werkstatt. bridge kommt vom Controller:
 *   state()        der Zustand der Seite (ship, tab, hp, lo, …)
 *   set(patch)     aendert ihn (und damit die Adresse)
 *   shipName(id)   Name des Schiffs von seiner Dock-Karte
 *   say(text)      hoefliche Live-Region der Seite
 *   holo()         steht die Uebersicht als Hologramm in der Halle? Dann
 *                  arbeitet die Werkstatt weiter, gezeichnet wird sie dort
 *   changed()      der Stand der Tafel hat sich geaendert (neu zeichnen)
 *   ready()        die Daten sind geladen, die Slots gebaut (optional)
 * Liefert render(state); der Controller ruft es nach jeder Aenderung von
 * ship, hp, lo oder station. lo null ist Serie ohne Namen (EMPTY_CODE).
 * Dazu board() und act(a) fuer die Tafel in der Halle (siehe unten): EINE
 * Werkstatt, ein Layout, zwei Ansichten.
 * @param {Document} doc
 */
export function initWorkshop(doc, bridge) {
  const $ = (id) => doc.getElementById(id);
  const aside = $('hgl');
  const main = doc.getElementById('main');
  const loc = main.dataset.loc;
  const de = aside.dataset.lang === 'de';
  const nf = new Intl.NumberFormat(loc);
  const f1 = new Intl.NumberFormat(loc, { maximumFractionDigits: 1 });
  const f2 = new Intl.NumberFormat(loc, { maximumFractionDigits: 2 });
  const pr = new Intl.PluralRules(loc);
  const m = (k) => doc.querySelector(`#hgl-msg [data-m="${k}"]`)?.textContent ?? k;
  const fill = (tpl, vals) => tpl.replace(/\{(\w+)\}/g, (x, k) => (k in vals ? String(vals[k]) : x));
  const plural = (base, n) => fill(m(`${base}.${pr.select(n) === 'one' ? 'one' : 'other'}`), { n: nf.format(n) });
  let storage = null;
  try { storage = window.localStorage; } catch { storage = null; }
  // Angemeldet: Spiegel des Kontos + Abgleich (siehe Kopf). repaint ist weiter unten definiert.
  const acct = accountStore({ storage, account: null, onChange: () => repaint() });
  const store = acct.store;

  const nameIn = $('hgl-name');
  const slotsHost = $('hgl-slots');
  const list = $('hgl-list');
  const toast = $('hgl-toast');
  const undoBtn = $('hgl-undo');
  const copyField = $('hgl-copyfield');

  /** @type {{ items: Record<string, any[]>, ships: Record<string, any[]>, racks?: Record<string, any[]>, models?: Record<string, string> }|null} */
  let data = null;
  let loading = null;
  // Das Layout in Arbeit, sein Code (wie in der Adresse) und die Slots seines Schiffs.
  let draft = { ship: '', name: '', slots: {} };
  let code = null;
  let slots = [];
  let savedId = null;
  let pendingSaved = null;
  let openKey = null;
  // Datenblatt in der flachen Werkstatt: { slot, item, q }, solange es statt
  // der Auswahlliste im offenen Slot steht (sheetView); q ist deren Suchwort
  let detail = null;
  let firstAdopt = true;
  let view = 'build';

  const itemName = (k) => {
    const it = data.items[k];
    return it ? (de && it[1]) || it[0] : m('slot.unknown');
  };
  // Name eines Slots mit Anzahl; eine ab Werk leere Halterung heisst "Leer".
  const slotName = (slot, k, n) => (!data.items[k] && slot.empty ? m('slot.empty') : `${times(n)}${itemName(k)}`);
  const portOf = (key) => `hardpoint_${key.split('.')[0]}`;
  const tabOf = (slot) => (WEAPON_TYPES.has(slot.type) ? 'weapons' : 'systems');
  const dmg = () => m('unit.damage');
  const UNIT = { gun: () => 'DPS', rocket: () => 'DPS', missile: dmg, torpedo: dmg, gmissile: dmg, bomb: dmg, power: () => m('unit.power'), cooler: () => m('unit.cooling'), shield: () => 'HP', quantum: () => 'Mm/s', radar: () => m('unit.sensitivity') };
  const CLS = { Military: 'cls.military', Civilian: 'cls.civilian', Industrial: 'cls.industrial', Stealth: 'cls.stealth', Competition: 'cls.competition' };
  function subLine(k, withPrice) {
    const it = data.items[k];
    if (!it) return '';
    // Waffen: Hersteller und Schadensart; Raketen: Hersteller und Verfolgungssignal.
    const parts = GUN_TYPES.has(it[2])
      ? [it[4] || null, it[8]?.dt ? m(`dt.${it[8].dt}`) : null]
      : WEAPON_TYPES.has(it[2])
        ? [it[4] || null, it[8]?.trk ? m(`trk.${it[8].trk}`) : null]
        : [it[5] ? (CLS[it[5]] ? m(CLS[it[5]]) : it[5]) : null, it[6] ? fill(m('grade'), { g: it[6] }) : null];
    if (withPrice) parts.push(it[9] ? fill(m('pick.price'), { n: nf.format(it[9]) }) : m('pick.noshop'));
    return parts.filter(Boolean).join(' · ');
  }
  const current = (slot) => draft.slots[slot.key] ?? slot.stock;
  // Der Slot mit der gewaehlten Halterung (Anzahl und Groesse der Raketen).
  const eff = (slot) => rackSlot(slot, draft.racks?.[slot.key], data.racks);
  const isChanged = (slot) => slot.key in draft.slots || !!draft.racks?.[slot.key];
  // Die Lackierung zaehlt wie im Spiel als eigener Slot.
  const changedCount = () => changeCount(draft);
  const rackName = (k) => {
    const r = data.racks?.[k];
    return r ? (de && r[1]) || r[0] : m('slot.unknown');
  };
  // Ohne eigenen Namen: Schiff · Hauptwaffe · Tag (loadoutName), als
  // Platzhalter gezeigt und beim Speichern einmal vergeben.
  const placeholder = () => {
    const w = mainWeapon(slots, current, new Set(data?.pilotTurm?.[draft.ship] ?? []));
    return loadoutName(shipShort(bridge.shipName(draft.ship), draft.ship), w && data?.items[w] ? itemName(w) : null, new Date(), de);
  };

  /** Element mit Attributen; Kinder als Knoten oder Text, nie als Markup. */
  function el(tag, attrs, ...kids) {
    const e = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs ?? {})) if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
    e.append(...kids.filter((x) => x != null && x !== false));
    return e;
  }

  function ensureData() {
    if (data) return Promise.resolve(data);
    if (!loading) {
      $('hgl-loading').hidden = false;
      $('hgl-failed').hidden = true;
      loading = fetch(aside.dataset.src, { credentials: 'same-origin' })
        .then((r) => {
          if (!r.ok || r.redirected) throw new Error(`Werkstatt: HTTP ${r.status}`);
          return r.json();
        })
        .then((d) => {
          if (d?.v !== LAYOUT_VERSION || !d.items || !d.ships) throw new Error('Werkstatt: fremde Datei');
          data = d;
          $('hgl-loading').hidden = true;
          return d;
        })
        .catch((e) => {
          loading = null;
          $('hgl-loading').hidden = true;
          $('hgl-failed').hidden = false;
          throw e;
        });
    }
    return loading;
  }
  $('hgl-retry').addEventListener('click', () => ensureData().then(() => { render(bridge.state()); bridge.ready?.(); }).catch(() => {}));

  // Ein Layout setzen, wie es aus der Adresse kommt (Neuladen, Zurueck,
  // geteilter Link, Schiffswechsel, ein geoeffnetes gespeichertes Layout).
  function adopt(state) {
    const raw = decodeLayout(state.lo) ?? { name: '', slots: {} };
    if (state.ship !== draft.ship) $('hgl-scroll').scrollTop = 0;
    slots = shipSlots(data.ships[state.ship]);
    const { slots: clean, racks: rk, dropped: lost } = cleanSlots(raw.slots, slots, data.items, raw.racks, data.racks);
    // eine Lackierung, die dieses Schiff nicht kennt, faellt weg wie ein unpassendes Teil
    const paint = raw.paint && data.paints?.[state.ship]?.list.some((r) => r[0] === raw.paint) ? raw.paint : null;
    const dropped = lost + (raw.paint && !paint ? 1 : 0);
    draft = { ship: state.ship, name: raw.name, slots: clean, ...(Object.keys(rk).length ? { racks: rk } : {}), ...(paint ? { paint } : {}) };
    detail = null;
    code = encodeLayout(draft);
    const pending = pendingSaved ? store.get(pendingSaved) : null;
    const match = pending && sameLayout(pending, draft) ? pending : store.list().find((e) => sameLayout(e, draft));
    savedId = match ? match.id : null;
    pendingSaved = null;
    $('hgl-shared').hidden = !(firstAdopt && changedCount() > 0 && !savedId);
    firstAdopt = false;
    buildSlots();
    paintHead();
    paintSaved();
    if (dropped) showToast(plural('msg.dropped', dropped));
    if (code !== (state.lo ?? EMPTY_CODE)) bridge.set({ lo: code });
  }

  /** Nach jeder eigenen Aenderung: Code neu, Adresse neu. */
  let urlTimer = 0;
  function commit({ soon = false, patch = {} } = {}) {
    code = encodeLayout(draft);
    $('hgl-shared').hidden = true;
    clearTimeout(urlTimer);
    // Tippen im Namen schreibt die Adresse erst nach einer Pause (WebKit wirft
    // nach 100 replaceState-Aufrufen in 10 s).
    if (soon) urlTimer = setTimeout(() => bridge.set({ lo: code }), 350);
    else bridge.set({ ...patch, lo: code });
    paintHead();
  }

  /* ---- Kopf: Name und Stand ---- */
  function paintHead() {
    if (doc.activeElement !== nameIn) nameIn.value = draft.name;
    nameIn.placeholder = placeholder();
    const n = changedCount();
    const saved = savedId ? store.get(savedId) : null;
    const isSaved = !!saved && sameLayout(saved, draft);
    const st = $('hgl-state');
    st.dataset.s = isSaved ? 'saved' : n ? 'changed' : 'stock';
    $('hgl-state-txt').textContent = n ? plural('state.changed', n) : m('state.stock');
    const sub = $('hgl-state-sub');
    sub.textContent = isSaved ? `· ${m('state.saved')}` : n || draft.name ? `· ${m('state.unsaved')}` : '';
    sub.className = isSaved ? 'is-saved' : '';
    const none = !slots.length && !hasPaints();
    $('hgl-save').disabled = none;
    $('hgl-share').disabled = none;
    $('hgl-reset').disabled = none || n === 0;
    loLink(draft.ship, code);
  }
  // Das Advanced Loadout ist eine eigene Seite: der Weg dorthin traegt Schiff und Layout mit.
  function loLink(ship, lo) {
    const a = $('hgl-allbtn');
    if (a && ship) a.href = `${aside.dataset.lo}?ship=${encodeURIComponent(ship)}${lo && lo !== EMPTY_CODE ? `&layout=${lo}` : ''}`;
  }
  nameIn.addEventListener('input', () => {
    draft.name = cleanName(nameIn.value);
    commit({ soon: true });
  });
  nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
  nameIn.addEventListener('blur', () => { nameIn.value = draft.name; });
  function rollName() {
    const names = m('name.fun').split('|').filter((x) => x && x !== draft.name);
    draft.name = names[Math.floor(Math.random() * names.length)] ?? draft.name;
    nameIn.value = draft.name;
    commit();
  }
  $('hgl-dice').addEventListener('click', (e) => {
    rollName();
    const b = e.currentTarget;
    b.classList.remove('is-roll');
    void b.offsetWidth;
    b.classList.add('is-roll');
  });

  /* ---- Slots ---- */
  const GROUPS = ['pilot', 'manned', 'remote', 'missile', 'bomb', 'power', 'cooler', 'shield', 'quantum', 'radar'];
  const slotEls = new Map();
  // Zeichen je Bauteilart, wie die Sockel im Ausruestungsmenue eines Spiels:
  // Fadenkreuz, Rakete, Schild, Blitz, Kuehlrippen, Sprung, Peilung.
  const MISSILE = 'M14.5 4.5l5-1-1 5-8.8 8.8-4-4zM9.7 17.3l-2.2 3.2-1-3-3-1 3.2-2.2M14 10h.01';
  const ICON = {
    gun: 'M12 4.5a7.5 7.5 0 110 15 7.5 7.5 0 010-15zM12 2v5M12 17v5M2 12h5M17 12h5',
    rocket: MISSILE, missile: MISSILE, torpedo: MISSILE, gmissile: MISSILE, bomb: 'M10.5 8.5a6 6 0 110 12 6 6 0 010-12zM14.5 9.5l2.5-2.5M17 4v2M19.5 6.5h-2',
    shield: 'M12 3l7.5 3v5.5c0 4.6-3.1 8-7.5 9.5-4.4-1.5-7.5-4.9-7.5-9.5V6z',
    power: 'M13 2.5L5 13.5h6l-1 8 8-11h-6z',
    cooler: 'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5',
    quantum: 'M4.5 6l6 6-6 6M12 6l6 6-6 6',
    radar: 'M4 13a8 8 0 0116 0M7.5 13a4.5 4.5 0 019 0M12 13l4-6M12 14.5a1.5 1.5 0 100-3',
  };
  const SVG = 'http://www.w3.org/2000/svg';
  function pathIco(d, cls) {
    const svg = doc.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', cls);
    const path = doc.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    svg.append(path);
    return svg;
  }
  const ico = (type) => pathIco(ICON[type] ?? ICON.gun, 'hgl-ico');
  // i im Kreis: der Weg zum Datenblatt eines Teils der Auswahl
  const infoIco = () => pathIco('M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM12 11v5.5M12 7.5v.2', 'hgl-info__i');
  function buildSlots() {
    slotEls.clear();
    // Fuer welches Schiff die Zeilen stehen: der Controller laesst ein hp,
    // das nur die Werkstatt kennt, bis dahin stehen (applyHp).
    aside.dataset.slots = draft.ship;
    // Ohne tauschbare Bauteile (Bodenfahrzeuge, Frachtmodule) bleibt die
    // Lackierung, wenn das Schiff welche hat.
    if (!slots.length) {
      slotsHost.replaceChildren(el('p', { class: 'hgl-empty' }, m('noslots')), ...[paintSection()].filter(Boolean));
      paintPaints();
      paintCat();
      paintMods();
      paintModel();
      return;
    }
    const groups = GROUPS.map((g) => {
      const mine = slots.filter((s) => s.group === g);
      if (!mine.length) return null;
      const total = el('b', { 'data-total': g });
      const gd = el('i', { class: 'hgl-gd', 'data-gd': g });
      return el('section', { class: 'hgl-grp', 'data-cat': tabOf(mine[0]) },
        el('h3', {}, el('span', {}, m(`grp.${g}`)), SUMMED.has(g) ? gd : null, SUMMED.has(g) ? total : null),
        el('ul', {}, ...mine.map(slotEl)));
    }).filter(Boolean);
    slotsHost.replaceChildren(...groups, ...[paintSection()].filter(Boolean));
    for (const s of slots) paintSlot(s);
    paintPaints();
    paintCat();
    paintTotals();
    syncOpen();
  }

  function slotEl(slot) {
    const id = `hgl-pick-${slot.key.replace(/[^a-z0-9_-]/g, '-')}`;
    const btn = el('button', { type: 'button', class: 'hgl-slot__btn', 'aria-expanded': 'false', 'aria-controls': id, 'data-key': slot.key },
      el('span', { class: 'hgl-sock' }, ico(slot.type), el('b', { class: 'hgl-sz' }, `S${slot.size}`)),
      el('span', { class: 'hgl-nm' }, el('strong', {}), el('small', { class: 'hgl-sub' }), el('small', { class: 'hgl-was', hidden: true })),
      el('span', { class: 'hgl-fig' }),
      el('span', { class: 'hgl-chev', 'aria-hidden': 'true' }, '›'));
    const pick = el('div', { class: 'hgl-pick', id, hidden: true });
    const li = el('li', { class: 'hgl-slot', 'data-type': slot.type, 'data-key': slot.key }, btn, pick);
    slotEls.set(slot.key, li);
    return li;
  }

  const times = (n) => (n > 1 ? `${n}× ` : '');
  function paintSlot(slot, flash = false) {
    const li = slotEls.get(slot.key);
    if (!li) return;
    const now = current(slot);
    const it = data.items[now];
    const e = eff(slot);
    const changed = isChanged(slot);
    li.toggleAttribute('data-changed', changed);
    li.dataset.type = e.type;
    const name = slotName(slot, now, e.count);
    li.querySelector('.hgl-sz').textContent = `S${e.size}`;
    if (li.dataset.ico !== e.type) {
      li.querySelector('.hgl-ico').replaceWith(ico(e.type));
      li.dataset.ico = e.type;
    }
    li.querySelector('strong').textContent = name;
    // Mit getauschter Halterung nennt die Unterzeile sie zuerst.
    const rk = draft.racks?.[slot.key];
    li.querySelector('.hgl-sub').textContent = [rk ? rackShort(rk) || rackName(rk) : null, subLine(now, false)].filter(Boolean).join(' · ');
    const was = li.querySelector('.hgl-was');
    was.hidden = !changed;
    was.textContent = changed ? fill(m('slot.was'), { name: slot.stock ? `${times(slot.count)}${itemName(slot.stock)}` : m(slot.empty ? 'slot.empty' : 'slot.unknown') }) : '';
    const fig = li.querySelector('.hgl-fig');
    fig.replaceChildren(it && !figOffen(it) ? nf.format(it[7]) : '–', el('small', {}, UNIT[e.type]()));
    li.querySelector('.hgl-slot__btn').setAttribute('aria-label', `${fill(m('slot.swap'), { slot: `S${e.size} ${name}` })}`);
    if (flash) {
      li.classList.remove('is-flash');
      void li.offsetWidth;
      li.classList.add('is-flash');
    }
  }

  /* ---- Reiter: Waffen | Systeme ---- */
  // Wie die Kategorien im Spiel: die Liste zeigt nur die Gruppen des Reiters,
  // und am Schiff tragen nur seine getauschten Teile ihren Namen. Der Reiter
  // ist tab des Controllers (Uebersicht zaehlt als Waffen), damit Reiter,
  // Slot- und Markerklicks dieselbe Wahl teilen. Hat das Schiff nur eine
  // Kategorie (unbewaffnet), entfaellt die Leiste.
  // Der Reiter Lackierung hat keinen Zustand im Controller (kein Ausstattungs-
  // Tab, keine Marker): paintMode, bis jemand Waffen oder Systeme waehlt oder
  // ein Klick am Schiff den tab des Controllers aendert.
  const catBar = $('hgl-cats');
  const catBtns = [...catBar.querySelectorAll('[role="tab"]')];
  let cat = null;
  let paintMode = false;
  let seenTab = null;
  const hasPaints = () => !!data?.paints?.[draft.ship];
  function wantCat() {
    if ((paintMode || !slots.length) && hasPaints()) return 'paint';
    const want = bridge.state().tab === 'systems' ? 'systems' : 'weapons';
    const other = want === 'weapons' ? 'systems' : 'weapons';
    return slots.some((s) => tabOf(s) === want) || !slots.some((s) => tabOf(s) === other) ? want : other;
  }
  function paintCat() {
    const next = wantCat();
    const moved = next !== cat;
    cat = next;
    const present = new Set(slots.map(tabOf));
    if (hasPaints()) present.add('paint');
    const bar = present.size > 1;
    catBar.hidden = !bar;
    for (const b of catBtns) {
      const on = b.dataset.cat === cat;
      b.hidden = !present.has(b.dataset.cat);
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    if (bar) {
      slotsHost.setAttribute('role', 'tabpanel');
      slotsHost.setAttribute('aria-labelledby', `hgl-c-${cat}`);
    } else {
      slotsHost.removeAttribute('role');
      slotsHost.removeAttribute('aria-labelledby');
    }
    for (const sec of slotsHost.querySelectorAll('.hgl-grp')) sec.hidden = sec.dataset.cat !== cat;
    if (moved) paintMods();
    paintHint();
  }
  // Ein Satz ueber der Liste sagt, was zu tun ist; er geht, sobald ein Slot offen ist.
  function paintHint() {
    const open = openKey && slots.find((s) => s.key === openKey);
    $('hgl-hint').hidden = cat === 'paint' || !slots.length || (!!open && tabOf(open) === cat);
  }
  const catCount = (c) => (c === 'paint' ? (draft.paint ? 1 : 0) : slots.filter((s) => tabOf(s) === c && isChanged(s)).length);
  function paintCatCounts() {
    for (const b of catBtns) {
      const n = catCount(b.dataset.cat);
      b.querySelector('[data-cat-n]').textContent = n ? nf.format(n) : '';
    }
  }
  function pickCat(to) {
    if (to === cat) return;
    openKey = null;
    paintMode = to === 'paint';
    bridge.set(paintMode ? { hp: null } : { tab: to, hp: null });
    paintCat();
    syncOpen();
  }
  catBar.addEventListener('click', (e) => {
    const b = e.target.closest('[role="tab"]');
    if (b) pickCat(b.dataset.cat);
  });
  catBar.addEventListener('keydown', (e) => {
    const vis = catBtns.filter((b) => !b.hidden);
    const i = vis.findIndex((b) => b.dataset.cat === cat);
    const n = vis.length;
    const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    pickCat(vis[to].dataset.cat);
    vis[to].focus();
  });

  /* ---- Lackierung ---- */
  // Serienlack zuerst, dann die Lackierungen des Schiffs mit ihren drei Toenen.
  // Muster (eigene Texturen im Spiel) zeigt die Vorschau nicht, nur die Farben.
  function paintSection() {
    const sp = data.paints?.[draft.ship];
    if (!sp) return null;
    const rows = [['', m('paint.stock'), ...sp.base, 0], ...sp.list];
    return el('section', { class: 'hgl-grp', 'data-cat': 'paint' },
      el('h3', {}, el('span', {}, m('grp.paint'))),
      el('ul', { class: 'hgl-paints' }, ...rows.map(([id, name, a, b, c, pattern]) => el('li', {},
        el('button', { type: 'button', class: 'hgl-paint', 'data-paint': id, 'aria-pressed': 'false' },
          el('span', { class: 'hgl-sw', 'aria-hidden': 'true' }, ...[a, b, c].map((col) => el('i', { style: `background:${col}` }))),
          el('span', { class: 'hgl-nm' }, el('strong', {}, name), pattern ? el('small', { class: 'hgl-sub' }, m('paint.pattern')) : null),
          el('span', { class: 'hgl-tick', 'aria-hidden': 'true' }))))));
  }
  function paintPaints() {
    for (const b of slotsHost.querySelectorAll('.hgl-paint')) b.setAttribute('aria-pressed', String(b.dataset.paint === (draft.paint ?? '')));
  }
  function pickPaint(id) {
    if ((draft.paint ?? '') === id) return;
    if (id) draft.paint = id;
    else delete draft.paint;
    commit();
    paintPaints();
    paintTotals();
    const row = data.paints[draft.ship].list.find((r) => r[0] === id);
    bridge.say(row ? row[1] : m('paint.stock'));
  }
  // Am Modell: die Toene der Lackierung samt Serienpalette, nach der der
  // Viewer die Palettenmaterialien erkennt, und Glanz je Kanal, wo die Daten
  // ihn tragen; null = Serienlack.
  function paintModel() {
    const sp = data.paints?.[draft.ship];
    const row = draft.paint && sp?.list.find((r) => r[0] === draft.paint);
    bridge.paint?.(draft.ship, row ? { cols: row.slice(2, 5), base: sp.base, fin: row[6] ?? null } : null);
  }

  // Marker am Schiff im Werkstatt-Modus: nur die Hardpoints mit Slot im
  // gewaehlten Reiter (keine Gegenmassnahmen, keine Fracht). Getauschte
  // Bordwaffen gross und mit dem Namen des neuen Teils; Raketenwerfer,
  // Raketen, Torpedos, Bomben und Komponenten bleiben schlichte Punkte ohne
  // Namen, auch getauscht (Krisz: Name und Hervorhebung nur bei Bordwaffen). Der
  // Namenszettel der Seite (b) traegt das Serienteil und faellt deshalb
  // bei diesen ganz weg. Als Stilregeln statt als
  // Klassen, weil der Controller die Marker bei jedem Schiffswechsel neu
  // einsetzt (Region marks) und die Regeln das ueberleben; #main hebt sie
  // ueber die Tab-Regel der Seite und die Grundregel der Werkstatt
  // (LayoutWorkshop.astro).
  const modStyle = doc.head.appendChild(el('style', { id: 'hgl-mods' }));
  const cssStr = (t) => `"${String(t).replace(/[\\"]/g, '\\$&').replace(/[\n\r]/g, ' ')}"`;
  function paintMods() {
    const byPort = new Map();
    for (const s of slots) {
      if (tabOf(s) !== cat) continue;
      const sel = `#main.hg[data-station="loadout"] .hgx-mk[data-tab="${cat}"][data-port="${CSS.escape(portOf(s.key))}"]`;
      const p = byPort.get(sel) ?? { gun: false, names: [] };
      byPort.set(sel, p);
      if (s.type !== 'gun') continue;
      p.gun = true;
      const k = draft.slots[s.key];
      if (k) p.names.push(itemName(k));
    }
    modStyle.textContent = [...byPort].map(([sel, { gun, names }]) => (!names.length ? `${sel}{display:block}${gun ? '' : `${sel} b{display:none}`}`
      : `${sel}{display:block;width:calc(22rem / 18);height:calc(22rem / 18);margin:calc(-11rem / 18) 0 0 calc(-11rem / 18);opacity:1;background:var(--hg-amber);box-shadow:0 0 0 3px color-mix(in srgb,var(--hg-amber) 35%,transparent),0 0 18px var(--hg-amber)}`
      + `${sel} b{display:none}${sel}::after{content:${cssStr([...new Set(names)].join(' + '))}}`)).join('\n');
    // Am Modell: getauschte Bordwaffen und Komponenten, deren 3D-Modell es
    // gibt (der Viewer laesst Ports ohne Tauschteile von selbst in Serie und
    // setzt Serienkomponenten selbst ein)
    const fits = [];
    for (const s of slots) {
      const k = draft.slots[s.key];
      const url = k && (s.type === 'gun' || COMPONENT_TYPES.has(s.type)) ? data.models?.[k] : null;
      if (url) fits.push({ port: portOf(s.key), item: Number(s.key.split('.')[1] ?? 0), url });
    }
    bridge.fit?.(draft.ship, fits);
  }

  const groupUnit = (g) => (g === 'pilot' || g === 'manned' || g === 'remote' ? 'DPS' : g === 'missile' || g === 'bomb' ? dmg() : UNIT[g]());
  function paintTotals() {
    paintMods();
    paintModel();
    paintCatCounts();
    const totals = groupTotals(slots, draft.slots, data.items, draft.racks, data.racks, data.shieldAct?.[draft.ship]);
    for (const [g, t] of totals) {
      const b = slotsHost.querySelector(`[data-total="${g}"]`);
      if (b) {
        b.textContent = `${t.offen ? '≥ ' : ''}${nf.format(Math.round(t.now))} ${groupUnit(g)}`;
        if (t.offen) b.title = m('tot.offen');
        else b.removeAttribute('title');
      }
      const gd = slotsHost.querySelector(`[data-gd="${g}"]`);
      if (!gd) continue;
      // Abstand zur Serie nur, wo kein Tausch eine Waffe ohne eindeutige DPS beruehrt
      const d = t.offenTausch ? 0 : Math.round(t.now - t.stock);
      gd.textContent = d ? new Intl.NumberFormat(loc, { signDisplay: 'exceptZero' }).format(d) : '';
      gd.className = `hgl-gd ${d > 0 ? 'is-up' : d < 0 ? 'is-down' : ''}`;
    }
  }

  function savedCards() {
    const all = store.list();
    if (!all.length) return [el('li', { class: 'hgl-empty' }, m('saved.empty'))];
    const here = all.filter((e) => e.ship === draft.ship);
    const rest = all.filter((e) => e.ship !== draft.ship);
    return [...here, ...rest].map((e) => {
      const n = changeCount(e);
      const isHere = e.ship === draft.ship;
      return el('li', { class: `hgl-card${isHere ? ' is-here' : ''}${e.id === savedId ? ' is-current' : ''}`, 'data-id': e.id },
        el('h4', {}, e.name || fill(m('name.placeholder'), { ship: bridge.shipName(e.ship) }), isHere ? el('span', { class: 'hgl-card__tag' }, m('saved.here')) : null),
        el('p', {}, el('b', {}, bridge.shipName(e.ship)), ` · ${n ? plural('state.changed', n) : m('saved.stock')}`),
        el('span', { class: 'hgl-card__acts' },
          el('button', { type: 'button', class: 'hgl-mini is-main', 'data-open': e.id }, m('saved.open')),
          el('button', { type: 'button', class: 'hgl-mini', 'data-share': e.id }, m('saved.share')),
          el('button', { type: 'button', class: 'hgl-mini', 'data-del': e.id, 'aria-label': fill(m('saved.deleteLabel'), { name: e.name }), title: m('saved.delete') }, '×')));
    });
  }

  // Auswahl eines Slots: folgt hp des Controllers. Ein Port mit mehreren
  // Items behaelt den gewaehlten Slot, solange hp sein Port bleibt.
  function syncOpen() {
    const hp = bridge.state().hp;
    if (!hp) openKey = null;
    else if (!openKey || portOf(openKey) !== hp) openKey = slots.find((s) => portOf(s.key) === hp)?.key ?? null;
    if (detail && detail.slot !== openKey) detail = null;
    for (const s of slots) {
      const li = slotEls.get(s.key);
      const on = s.key === openKey;
      if (li.classList.contains('is-open') === on) continue;
      li.classList.toggle('is-open', on);
      li.querySelector('.hgl-slot__btn').setAttribute('aria-expanded', String(on));
      const pick = li.querySelector('.hgl-pick');
      pick.hidden = !on;
      if (on) {
        buildPicker(s, pick);
        revealSlot(li);
      } else pick.replaceChildren();
    }
    paintHint();
  }

  function revealSlot(li) {
    const host = $('hgl-scroll');
    if (host.scrollHeight <= host.clientHeight) return;
    const r = li.getBoundingClientRect(), h = host.getBoundingClientRect();
    // Die Reiter kleben oben in der Liste: der Slot gehoert darunter, nicht dahinter.
    const cats = $('hgl-cats'), top = h.top + (cats.hidden ? 0 : cats.offsetHeight);
    if (r.top < top || r.bottom > h.bottom) host.scrollTop += r.top - top - 8;
  }
  // Der Slot bleibt im Blick: in der Spalte rollt die Liste, am Telefon die Seite.
  function keepSlot(li) {
    const host = $('hgl-scroll');
    if (host.scrollHeight > host.clientHeight) revealSlot(li);
    else {
      const cats = $('hgl-cats'), top = cats.hidden ? 0 : cats.getBoundingClientRect().bottom, r = li.getBoundingClientRect();
      if (r.top < top) window.scrollBy(0, r.top - top - 8);
    }
  }

  // Halterungen eines Raketenports: je eine Taste mit Anzahl und Groesse der
  // Raketen, darunter Name und Preis der gewaehlten; die Serie traegt ihr Etikett.
  function rackBar(slot) {
    const on = draft.racks?.[slot.key] ?? slot.racks[0];
    const btns = rackOrder(slot).map((k) => {
      const r = data.racks[k];
      const tags = [k === slot.racks[0] && k !== on ? el('em', {}, m('slot.stock')) : null];
      return el('button', { type: 'button', class: 'hgl-rack', 'data-rack': k, 'aria-pressed': String(k === on), title: rackName(k) },
        el('b', {}, `${r[3]}× S${r[4]}`), el('small', {}, rackShort(k)), ...tags);
    });
    return el('div', { class: 'hgl-racks', role: 'group', 'aria-label': m('rack.label') },
      el('span', { class: 'hgl-racks__h' }, m('rack.label')),
      el('div', { class: 'hgl-racks__row' }, ...btns),
      el('small', { class: 'hgl-racks__info' }, rackInfo(on)));
  }
  // kleine Raketen zuerst, bei gleicher Groesse die mit mehr Plaetzen
  const rackOrder = (slot) => [...slot.racks].sort((a, b) => data.racks[a][4] - data.racks[b][4] || data.racks[b][3] - data.racks[a][3]);
  const rackInfo = (k) => [rackName(k), data.racks[k]?.[7] ? fill(m('pick.price'), { n: nf.format(data.racks[k][7]) }) : m('pick.noshop')].join(' · ');
  // Kurzname einer Halterung fuer die Taste: ohne Art, Bauweise und Belegung ("MSD-322", "Gatac").
  const rackShort = (k) => (data.racks[k]?.[0] ?? '')
    .replace(/\b\d+\s*x\s*S?\d+\b/gi, '')
    .replace(/\b(missile|torpedo|bomb)\b/gi, '').replace(/\b(racks?|launchers?)\b/gi, '')
    .replace(/\s+-\s*$/, '').replace(/\s{2,}/g, ' ').trim();

  function buildPicker(slot, pick) {
    if (detail?.slot === slot.key && sheetView(slot, pick, detail.item)) return;
    detail = null;
    const keys = candidates(eff(slot), data.items);
    const now = current(slot);
    const base = data.items[now]?.[7] ?? null;
    const max = Math.max(1, ...keys.map((k) => data.items[k][7]));
    const q = el('input', { type: 'search', class: 'hgl-q', placeholder: m('pick.search'), 'aria-label': m('pick.searchLabel'), autocomplete: 'off' });
    const count = el('span', { class: 'hgl-n', 'aria-live': 'polite' });
    const ul = el('ul', { class: 'hgl-opts' });
    const empty = el('p', { class: 'hgl-msgline', hidden: true }, m('pick.empty'));
    const opts = keys.map((k) => {
      const it = data.items[k];
      const d = k === now || figOffen(it) || figOffen(data.items[now]) ? null : deltaPct(it[7], base);
      const tags = [k === now ? el('em', { class: 'is-fit' }, m('slot.fitted')) : null, k === slot.stock && k !== now ? el('em', {}, m('slot.stock')) : null];
      const b = el('button', { type: 'button', class: 'hgl-opt', 'data-item': k, 'aria-pressed': String(k === now) },
        el('span', { class: 'hgl-opt__nm' }, el('span', {}, itemName(k)), ...tags),
        el('span', { class: 'hgl-opt__sub' }, subLine(k, true)),
        el('span', { class: 'hgl-opt__fig' }, figOffen(it) ? '–' : nf.format(it[7])),
        el('span', { class: `hgl-opt__d ${d == null ? '' : d > 0 ? 'is-up' : d < 0 ? 'is-down' : 'is-flat'}` }, d == null ? '' : `${d > 0 ? '▲ ' : d < 0 ? '▼ ' : ''}${nf.format(Math.abs(d))} %`),
        el('span', { class: 'hgl-opt__bar', 'aria-hidden': 'true' }, el('i', { style: `--w:${Math.round((it[7] / max) * 100)}%` })));
      // daneben der Weg zum Datenblatt des Teils: die Zeile selbst baut weiter ein
      const label = fill(m('sheet.open'), { name: itemName(k) });
      const info = el('button', { type: 'button', class: 'hgl-info', 'data-info': k, 'aria-label': label, title: label }, infoIco());
      const li = el('li', { 'data-q': `${it[0]} ${it[1] || ''} ${it[4] || ''}`.toLowerCase() }, b, info);
      return li;
    });
    ul.append(...opts);
    const filter = () => {
      const s = q.value.trim().toLowerCase();
      let n = 0;
      for (const li of opts) { const ok = !s || li.dataset.q.includes(s); li.hidden = !ok; if (ok) n++; }
      count.textContent = plural('pick.count', n);
      empty.hidden = n > 0;
    };
    q.addEventListener('input', filter);
    filter();
    const revert = el('button', { type: 'button', class: 'hgl-revert', hidden: !isChanged(slot) || !(slot.stock || slot.empty) }, m('slot.revert'));
    revert.addEventListener('click', () => equip(slot, slot.stock, slot.racks?.[0]));
    pick.replaceChildren(el('p', { class: 'hgl-pickhead' }, m('pick.head')), ...[slot.racks ? rackBar(slot) : null].filter(Boolean), el('div', { class: 'hgl-pickbar' }, q, count), ul, empty, revert);
    // Die gewaehlte Zeile in Sicht, ohne die Seite zu rollen.
    const on = ul.querySelector('[aria-pressed="true"]');
    if (on) ul.scrollTop = on.parentElement.offsetTop - ul.clientHeight / 2 + on.offsetHeight / 2;
  }

  /** Setzt die Halterung eines Slots (undefined: bleibt); mit getauschter Halterung steht die Rakete ausdruecklich da. */
  function setRack(slot, rack) {
    if (rack === undefined || !slot.racks) return;
    const racks = { ...(draft.racks ?? {}) };
    if (rack === slot.racks[0]) delete racks[slot.key];
    else racks[slot.key] = rack;
    if (Object.keys(racks).length) draft.racks = cleanSlotMap(racks);
    else delete draft.racks;
  }
  function setItem(slot, item) {
    if (item === slot.stock && !draft.racks?.[slot.key]) delete draft.slots[slot.key];
    else draft.slots[slot.key] = item;
    draft.slots = cleanSlotMap(draft.slots);
  }

  // Eine andere Halterung: die Rakete folgt (rackMissile), die Auswahl bleibt
  // offen, damit gleich die Rakete gewaehlt werden kann.
  function equipRack(slot, rack) {
    if ((draft.racks?.[slot.key] ?? slot.racks[0]) === rack) return;
    const prev = current(slot);
    setRack(slot, rack);
    const next = rackMissile(eff(slot), data.items, prev) ?? rackMissile(eff(slot), data.items, slot.stock);
    if (!next) return;
    setItem(slot, next);
    bridge.say(fill(m('msg.fitted'), { item: `${rackName(rack)}, ${times(eff(slot).count)}${itemName(next)}` }));
    commit();
    paintSlot(slot, true);
    paintTotals();
    const li = slotEls.get(slot.key);
    if (li && openKey === slot.key) {
      buildPicker(slot, li.querySelector('.hgl-pick'));
      li.querySelector(`.hgl-rack[data-rack="${CSS.escape(rack)}"]`)?.focus({ preventScroll: true });
    }
  }

  function equip(slot, item, rack) {
    // Ohne Teil nur zurueck auf eine ab Werk leere Halterung.
    if (!item && !slot.empty) return;
    setRack(slot, rack);
    setItem(slot, item ?? null);
    bridge.say(item ? fill(m('msg.fitted'), { item: itemName(item) }) : `${m('slot.revert')}: ${m('slot.empty')}`);
    // Zu: die Auswahl schliesst, die Kamera faehrt zurueck, der Slot leuchtet.
    openKey = null;
    peek = null;
    detail = null;
    commit({ patch: { hp: null } });
    paintSlot(slot, true);
    paintTotals();
    const li = slotEls.get(slot.key);
    if (!li) return;
    li.querySelector('.hgl-slot__btn').focus({ preventScroll: true });
    // Vom Datenblatt aus steht „Einbauen“ weit unten: schliesst die Auswahl,
    // blieb die Zeile des Slots oberhalb des Sichtbaren, und man sah nicht,
    // was nun eingebaut ist (Test 11.11.2026).
    keepSlot(li);
  }

  slotsHost.addEventListener('click', (e) => {
    const pb = e.target.closest('.hgl-paint');
    if (pb) { pickPaint(pb.dataset.paint); return; }
    const rb = e.target.closest('.hgl-rack');
    if (rb) {
      const slot = slots.find((s) => s.key === rb.closest('.hgl-slot').dataset.key);
      if (slot) equipRack(slot, rb.dataset.rack);
      return;
    }
    const opt = e.target.closest('.hgl-opt');
    if (opt) {
      const slot = slots.find((s) => s.key === opt.closest('.hgl-slot').dataset.key);
      if (slot) equip(slot, opt.dataset.item);
      return;
    }
    // Datenblatt: auf (i an der Zeile), zu (zurueck zur Auswahl), einbauen
    const sb = e.target.closest('.hgl-info,.hgl-sheet__back,.hgl-sheet__fit');
    if (sb) {
      const slot = slots.find((s) => s.key === sb.closest('.hgl-slot').dataset.key);
      if (!slot) return;
      if (sb.classList.contains('hgl-sheet__fit')) equip(slot, sb.dataset.item);
      else showSheet(slot, sb.classList.contains('hgl-info') ? sb.dataset.info : null);
      return;
    }
    const btn = e.target.closest('.hgl-slot__btn');
    if (!btn) return;
    const slot = slots.find((s) => s.key === btn.dataset.key);
    if (!slot) return;
    toggleSlot(slot);
    if (openKey === slot.key) slotEls.get(slot.key).querySelector('.hgl-q')?.focus({ preventScroll: true });
  });
  function toggleSlot(slot) {
    peek = null;
    detail = null;
    if (openKey === slot.key) {
      openKey = null;
      bridge.set({ hp: null });
    } else {
      openKey = slot.key;
      bridge.set({ tab: tabOf(slot), hp: portOf(slot.key) });
    }
    syncOpen();
  }
  // Pfeile in der Auswahl: Suche -> erste Zeile, dann Zeile fuer Zeile.
  slotsHost.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const pick = e.target.closest('.hgl-pick');
    if (!pick) return;
    // nur die Zeilen, die die Suche stehen laesst (li allein traefe auch den Slot darueber)
    const opts = [...pick.querySelectorAll('.hgl-opts li:not([hidden]) .hgl-opt')];
    if (!opts.length) return;
    e.preventDefault();
    // vom i einer Zeile aus zaehlt ihre Zeile
    const i = opts.indexOf(e.target.closest('.hgl-opts li')?.querySelector('.hgl-opt') ?? e.target);
    const to = e.key === 'ArrowDown' ? (i < 0 ? 0 : Math.min(opts.length - 1, i + 1)) : i <= 0 ? -1 : i - 1;
    (to < 0 ? pick.querySelector('.hgl-q') : opts[to]).focus();
  });
  // Der Hardpoint unter dem Zeiger leuchtet am Schiff.
  const hot = (key) => {
    const port = key ? portOf(key) : null;
    for (const mk of doc.querySelectorAll('.hgx-mk')) mk.classList.toggle('is-hot', !!port && mk.dataset.port === port);
  };
  slotsHost.addEventListener('pointerover', (e) => hot(e.target.closest('.hgl-slot')?.dataset.key ?? null));
  slotsHost.addEventListener('pointerleave', () => hot(null));
  slotsHost.addEventListener('focusin', (e) => hot(e.target.closest('.hgl-slot')?.dataset.key ?? null));
  slotsHost.addEventListener('focusout', () => hot(null));

  /* ---- Speichern, Teilen, Serie ---- */
  function save() {
    if (!slots.length && !hasPaints()) return;
    const entry = store.save({ id: savedId && store.get(savedId) ? savedId : newId(), ship: draft.ship, name: draft.name || placeholder(), slots: draft.slots, racks: draft.racks, paint: draft.paint });
    if (!entry) { showToast(m('msg.full')); return; }
    savedId = entry.id;
    if (!draft.name) {
      draft.name = entry.name;
      commit();
    }
    $('hgl-shared').hidden = true;
    paintHead();
    paintSaved();
    done($('hgl-save'));
    showToast(m('msg.saved'));
  }
  $('hgl-save').addEventListener('click', save);

  const linkFor = (lo) => `${location.origin}${location.pathname}?ship=${encodeURIComponent(lo.ship)}&layout=${encodeLayout(lo)}`;
  async function share(lo, btn) {
    const url = linkFor(lo);
    try {
      await navigator.clipboard.writeText(url);
      copyField.hidden = true;
      done(btn);
      showToast(m('msg.copied'));
    } catch {
      copyField.value = url;
      copyField.hidden = false;
      copyField.focus();
      copyField.select();
      showToast(m('msg.copyFallback'));
    }
  }
  $('hgl-share').addEventListener('click', (e) => share(draft, e.currentTarget));

  function reset() {
    draft.slots = {};
    delete draft.racks;
    delete draft.paint;
    openKey = null;
    commit({ patch: { hp: null } });
    for (const s of slots) paintSlot(s, true);
    paintPaints();
    paintTotals();
    syncOpen();
    showToast(m('msg.reset'));
  }
  $('hgl-reset').addEventListener('click', reset);

  function done(btn) {
    btn.classList.add('is-done');
    setTimeout(() => btn.classList.remove('is-done'), 1400);
  }
  let toastTimer = 0;
  let undo = null;
  let toastTxt = '';
  const toastOff = () => { toast.classList.remove('is-on'); undo = null; toastTxt = ''; bridge.changed?.(); };
  function showToast(text, onUndo = null) {
    $('hgl-toast-txt').textContent = text;
    undo = onUndo;
    undoBtn.hidden = !onUndo;
    toast.classList.add('is-on');
    toastTxt = text;
    bridge.say(text);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(toastOff, onUndo ? 6000 : 2600);
    bridge.changed?.();
  }
  undoBtn.addEventListener('click', () => {
    const f = undo;
    clearTimeout(toastTimer);
    toastOff();
    f?.();
  });

  /* ---- Ansichten: Bauen und Meine Layouts ---- */
  // Ein Schalter im Kopf: gedrueckt zeigt die Tafel die gespeicherten
  // Layouts, ein zweiter Klick (oder Oeffnen eines Layouts) fuehrt zum Bauen.
  const savedBtn = $('hgl-v-saved');
  function setView(v) {
    view = v;
    savedBtn.setAttribute('aria-pressed', String(v === 'saved'));
    $('hgl-build').hidden = v !== 'build';
    $('hgl-saved').hidden = v !== 'saved';
    if (v === 'saved') paintSaved();
  }
  savedBtn.addEventListener('click', () => setView(view === 'saved' ? 'build' : 'saved'));

  function paintSaved() {
    const all = store.list();
    $('hgl-count').textContent = nf.format(all.length);
    if (view !== 'saved') return;
    paintWhere($('hgl-where'));
    if (!all.length) {
      list.replaceChildren(el('li', { class: 'hgl-empty' }, m('saved.empty')));
      return;
    }
    list.replaceChildren(...savedCards());
  }
  // Wo die Layouts liegen: im Konto, oder nur hier mit dem Weg zur Anmeldung.
  function paintWhere(p) {
    if (!p) return;
    const st = acct.state();
    if (st !== 'guest') { p.replaceChildren(m(st === 'synced' ? 'saved.account' : st === 'error' ? 'saved.error' : 'saved.pending')); return; }
    const href = window.VBAccount?.loginHref() ?? `${de ? '/de' : ''}/account/login.html`;
    p.replaceChildren(`${m('saved.guest')} `, el('a', { href }, m('saved.login')));
  }
  // Oeffnen, Teilen, Loeschen eines gespeicherten Layouts; Panel und Fenster teilen sich das.
  function savedClick(b) {
    const entry = store.get(b.dataset.open || b.dataset.share || b.dataset.del);
    if (!entry) { paintSaved(); return; }
    if (b.dataset.open) {
      pendingSaved = entry.id;
      setView('build');
      bridge.set({ ship: entry.ship, lo: encodeLayout(entry), hp: null });
    } else if (b.dataset.share) share(entry, b);
    else if (b.dataset.del) {
      const gone = store.remove(entry.id);
      if (!gone) return;
      if (savedId === gone.id) savedId = null;
      paintSaved();
      paintHead();
        (list.querySelector('button') ?? savedBtn).focus();
      showToast(fill(m('msg.deleted'), { name: gone.name }), () => {
        store.restore(gone);
        paintSaved();
        paintHead();
          });
    }
  }
  list.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) savedClick(b);
  });
  // Ein zweiter Tab speichert mit: Liste und Stand ziehen nach. Meldet er
  // sich an oder ab, wechselt die Ablage, und das Konto wird abgeglichen.
  function repaint() {
    if (!data) return;
    paintSaved();
    paintHead();
    bridge.changed?.();
  }
  window.addEventListener('storage', (e) => {
    if (e.key === store.key()) repaint();
    else if (e.key && /^sb-.*-auth-token$/.test(e.key)) { repaint(); acct.sync(); }
  });
  window.addEventListener('vb-account-session', () => { repaint(); acct.sync(); });
  if (window.VBAccount) acct.sync();
  else window.addEventListener('vb-account-ready', () => acct.sync(), { once: true });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') acct.sync(); });

  /* ---- Tafel in der Halle ---- */
  // Steht die Uebersicht als Hologramm in der Halle, zeichnet der Viewer die
  // Werkstatt dort auf die Tafel „Ausruestung“ (assets/hangar-holo3d.js,
  // Krisz 10.11.2026: Loadout direkt in die Uebersicht, „eine zentrale
  // Bedienoberflaeche“, mit den Zeichen und Farben von hier). board() liefert,
  // was zu sehen ist, als fertige Woerter und Zahlen; act() fuehrt aus, was
  // dort geklickt wird, ueber dieselben Wege wie die Knoepfe dieser Tafel.
  const MENU_SAVED = 8;
  let nameEdit = false;
  const txtOf = (id) => ($(id).querySelector('span') ?? $(id)).textContent.trim();
  // Abstand in Prozent als „▲ 12 %“; flat: auch 0 % nennen (Auswahlliste)
  function pctOf(value, base, flat = false) {
    const d = deltaPct(value, base);
    if (d == null || (!d && !flat)) return { delta: '', dir: 0 };
    return { delta: `${d > 0 ? '▲ ' : d < 0 ? '▼ ' : ''}${nf.format(Math.abs(d))} %`, dir: Math.sign(d) };
  }

  /* ---- Datenblatt des Bauteils (rechte Tafel der Halle) ---- */
  // Krisz 10.11.2026: das Item-Datenblatt fuer Waffen und Komponenten direkt
  // in den Hangar; Freigabe der Skizze 11.11. („ja so ungefaehr einbauen“).
  // Solange ein Slot offen steht, zeigt die rechte Tafel statt des Schiffs
  // das Bauteil: das unter dem Zeiger in der Auswahl (peek), sonst das
  // eingebaute. Inhalt ist die Einordnung aus Detail Pages 2.0 (Richtung B):
  // jeder Wert gegen seine Klasse, hier die Teile, die in diesen Slot passen
  // (dieselbe Art und Groesse, also genau die Auswahlliste). Der Platz wird
  // hier gerechnet (classRank, classStrip) und gilt spaeter auch fuer die
  // Item-Seiten. Dazu die Wege, die es gibt (Kaufen, Herstellen, Ab Werk),
  // und was der Tausch an der Summe der Gruppe aendert.
  let peek = null;   // { slot, item }: bleibt, bis ein anderes Teil gemeint ist oder der Slot schliesst
  const itemTpl = aside.dataset.item ?? '';
  const sitePre = aside.dataset.pre ?? '';
  const xv = (k) => (it) => it[8]?.[k];
  // Streifen je Art: [Schluessel fuer LOWER, Wort, Wert, Einheit, Nachkommastellen]; der erste ist der Kennwert
  const ORD_STRIPS = [
    ['main', () => m('unit.damage'), (it) => it[7], '', 0],
    ['sp.mspeed', () => m('sheet.s.tempo'), xv('spd'), 'm/s', 0],
    ['sp.lkR', () => m('sheet.s.lkR'), xv('lkR'), 'm', 0],
    ['sp.lkT', () => m('sp.lkT'), xv('lkT'), 's', 2],
  ];
  const STRIPS = {
    gun: [
      ['main', () => m('tot.fire'), (it) => it[8]?.dps ?? it[7], 'DPS', 1],
      ['sp.range', () => m('sp.range'), xv('rng'), 'm', 0],
      ['sp.speed', () => m('sheet.s.speed'), xv('spd'), 'm/s', 0],
      ['sp.rate', () => m('sp.rate'), xv('rate'), '/min', 0],
    ],
    missile: ORD_STRIPS, torpedo: ORD_STRIPS, gmissile: ORD_STRIPS,
    bomb: [
      ['main', () => m('unit.damage'), (it) => it[7], '', 0],
      ['sp.blast', () => m('sheet.s.blast'), xv('blast'), 'm', 1],
      ['sp.arm', () => m('sp.arm'), xv('arm'), 's', 1],
    ],
    shield: [
      ['main', () => m('tot.shield'), (it) => it[7], 'HP', 0],
      ['sp.regen', () => m('sp.regen'), xv('regen'), 'HP/s', 0],
      ['sp.dly', () => m('sheet.s.dly'), xv('dly'), 's', 2],
      ['sp.em', () => m('sp.em'), xv('em'), '', 0],
    ],
    power: [
      ['main', () => m('unit.power'), (it) => it[7], '', 0],
      ['sp.em', () => m('sp.em'), xv('em'), '', 0],
      ['sp.hp', () => m('sp.hp'), xv('hp'), 'HP', 0],
    ],
    cooler: [
      ['main', () => m('unit.cooling'), (it) => it[7], '', 0],
      ['sp.pw', () => m('sp.pw'), xv('pw'), '', 0],
      ['sp.ir', () => m('sp.ir'), xv('ir'), '', 0],
      ['sp.em', () => m('sp.em'), xv('em'), '', 0],
    ],
    quantum: [
      ['main', () => m('sheet.s.tempo'), (it) => it[7], 'Mm/s', 0],
      ['sp.spool', () => m('sp.spool'), xv('spool'), 's', 1],
      ['sp.cd', () => m('sp.cd'), xv('cd'), 's', 1],
      ['sp.fuel', () => m('sheet.s.fuel'), xv('fuel'), '', 1],
    ],
    radar: [
      ['main', () => m('unit.sensitivity'), (it) => it[7], '', 0],
      ['sp.pw', () => m('sp.pw'), xv('pw'), '', 0],
      ['sp.em', () => m('sp.em'), xv('em'), '', 0],
      ['sp.hp', () => m('sp.hp'), xv('hp'), 'HP', 0],
    ],
  };
  // Raketenwerfer zeigen dieselben Streifen wie Bordwaffen (DPS, Reichweite, Tempo, Feuerrate),
  // dazu das Magazin: darin unterscheiden sich die Werfer einer Groesse meist erst.
  STRIPS.rocket = [...STRIPS.gun, ['sp.mag', () => m('sp.mag'), xv('mag'), '', 0]];
  // Die Klasse im Satz („Unter den 26 Schiffswaffen der Groesse 3“) und der Kennwert darin („bei der Feuerkraft“)
  const CLASS_WORD = {
    gun: () => m('sheet.cls.gun'), rocket: () => m('sheet.cls.rocket'), missile: () => m('sheet.cls.missile'), torpedo: () => m('sheet.cls.torpedo'), gmissile: () => m('sheet.cls.gmissile'),
    bomb: () => m('sheet.cls.bomb'), power: () => m('sheet.cls.power'), cooler: () => m('sheet.cls.cooler'), shield: () => m('sheet.cls.shield'),
    quantum: () => m('sheet.cls.quantum'), radar: () => m('sheet.cls.radar'),
  };
  const ordAt = () => m('sheet.at.ord');
  const AT_WORD = {
    gun: () => m('sheet.at.gun'), rocket: () => m('sheet.at.gun'), missile: ordAt, torpedo: ordAt, gmissile: ordAt, bomb: ordAt, power: () => m('sheet.at.power'),
    cooler: () => m('sheet.at.cooler'), shield: () => m('sheet.at.shield'), quantum: () => m('sheet.at.quantum'), radar: () => m('sheet.at.radar'),
  };
  // Einzahl oder Mehrzahl, beide Woerter woertlich genannt (verify:hangar [21] liest sie hier)
  const one = (n) => pr.select(n) === 'one';
  const placesTxt = (n) => fill(one(n) ? m('sheet.places.one') : m('sheet.places.other'), { n: nf.format(n) });
  const planTxt = (n) => (n ? fill(one(n) ? m('sheet.bp.one') : m('sheet.bp.other'), { n: nf.format(n) }) : m('sheet.bp.none'));
  // Vorlage mit {platz} in Stuecke [Text, fett] zerlegen; vals: { platz: [Text, fett] }
  const segs = (tpl, vals) => tpl.split(/(\{\w+\})/).filter(Boolean).map((part) => {
    const k = /^\{(\w+)\}$/.exec(part)?.[1];
    return k && k in vals ? vals[k] : [part, 0];
  });
  // Fahrzeuge, die ein Teil ab Werk tragen (jedes Schiff der Datei, je Teil einmal)
  let stockOn = null;
  function shipsWith(k) {
    if (!stockOn) {
      stockOn = new Map();
      for (const [ship, rows] of Object.entries(data.ships)) for (const r of rows) if (r[3]) stockOn.set(r[3], (stockOn.get(r[3]) ?? new Set()).add(ship));
    }
    return [...(stockOn.get(k) ?? [])];
  }
  const waysCount = (k) => (data.items[k]?.[9] ? 1 : 0) + (data.items[k]?.[8]?.ct ? 1 : 0) + (shipsWith(k).length ? 1 : 0);
  // Bauzeit als [Zahl, Einheit]: unter einer Stunde Minuten, sonst Stunden und Minuten
  function craftTime(sec) {
    const min = Math.max(1, Math.round(sec / 60));
    if (min < 60) return [nf.format(min), 'min'];
    return min % 60 ? [`${nf.format(Math.floor(min / 60))} h ${min % 60}`, 'min'] : [nf.format(min / 60), 'h'];
  }
  /**
   * Das Datenblatt des Teils k am offenen Slot os (Zeile n der Tafel), als
   * fertige Woerter und Zahlen fuer drawItem (assets/hangar-holo3d.js).
   * Verglichen wird mit dem eingebauten Teil; ist k selbst eingebaut und der
   * Slot getauscht, mit dem Serienteil.
   */
  function sheetOf(os, k, n, totals) {
    const it = data.items[k];
    const e = eff(os);
    if (!it || !fits(it, e) || !STRIPS[it[2]]) return null;
    const now = current(os), peeked = k !== now, x = it[8] ?? {};
    const keys = candidates(e, data.items), klass = keys.map((id) => data.items[id]);
    const refKey = peeked ? now : isChanged(os) && os.stock && os.stock !== now ? os.stock : null;
    const ref = refKey && fits(data.items[refKey], e) ? data.items[refKey] : null;
    const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
    const strips = STRIPS[it[2]].map(([id, label, get, unit, digits]) => {
      const lower = LOWER.has(id), v = num(get(it));
      const vals = klass.map((o) => num(get(o))).filter((o) => o != null);
      const rank = v == null ? null : classRank(vals, v, lower), st = rank ? classStrip(vals, lower) : null;
      if (!rank) return { label: label(), value: '–', unit: '', short: '', hint: '', med: null, dots: [], me: null, fit: null, delta: '', dir: 0, rank: null };
      const rv = ref ? num(get(ref)) : null;
      let delta = '', dir = 0;
      if (rv != null) {
        const d = deltaPct(v, rv);
        if (v === rv) delta = m('sheet.same');
        else { delta = `${v > rv ? '▲' : '▼'} ${d ? nf.format(Math.abs(d)) : '<1'} %`; dir = (v > rv) !== lower ? 1 : -1; }
      }
      return {
        // der Kennwert steht wie in seiner Zeile links (Radar 0,8), die uebrigen auf ihre Stellen gerundet
        label: label(), value: digits === 2 ? f2.format(v) : digits === 1 ? f1.format(v) : nf.format(id === 'main' ? v : Math.round(v)), unit,
        // ein Platz nur, wo sich die Klasse unterscheidet: haben alle denselben Wert, steht der Punkt allein in der Mitte
        short: rank.same < rank.of - 1 ? fill(m('sheet.nth'), { r: nf.format(rank.rank), n: nf.format(rank.of) }) : '', hint: lower && rank.same < rank.of - 1 ? m('sheet.lower') : '',
        med: st.med, dots: st.dots, me: st.x(v), fit: rv != null ? st.x(rv) : null, delta, dir, rank,
      };
    });
    // Einordnung in einem Satz: Platz des Kennwerts, dazu jeder weitere Wert, bei dem das Teil vorn liegt
    const main = strips[0].rank;
    const cls = [fill(CLASS_WORD[it[2]](), { n: nf.format(klass.length), s: e.size }), 1];
    let lead;
    if (!main || main.of < 2) lead = [[m('sheet.only'), 0]];
    else if (main.same === main.of - 1) lead = segs(m('sheet.even'), { cls, at: [AT_WORD[it[2]](), 0] });
    else {
      const f = (main.rank - 1) / (main.of - 1);
      const pos = main.rank === 1 ? m('sheet.pos.top') : !main.worse ? m('sheet.pos.last') : f < 1 / 3 ? m('sheet.pos.high') : f > 2 / 3 ? m('sheet.pos.low') : m('sheet.pos.mid');
      lead = segs(m('sheet.lead'), { cls, at: [AT_WORD[it[2]](), 0], pos: [pos, 0], rank: [fill(m('sheet.rank'), { r: nf.format(main.rank) }) + (main.same ? `, ${m('sheet.shared')}` : ''), 1] });
    }
    const best = strips.slice(1).filter((s) => s.rank && s.rank.rank === 1 && s.rank.worse > 0);
    if (best.length && main && main.of > 1) {
      const [a, b] = m('sheet.best').split('{list}');
      lead.push([` ${a}`, 0]);
      best.forEach((s, i) => { lead.push([s.label, 1]); if (s.rank.same) lead.push([` (${m('sheet.shared')})`, 0]); if (i < best.length - 1) lead.push([', ', 0]); });
      lead.push([b ?? '', 0]);
    }
    // Wege: nur, die es gibt
    const ways = [];
    if (it[9]) ways.push({ k: m('sheet.way.buy'), v: fill(m('sheet.way.from'), { n: nf.format(it[9]) }), u: 'aUEC', s: [x.sl || null, x.sn ? placesTxt(x.sn) : null].filter(Boolean).join(' · '), s2: x.sn ? placesTxt(x.sn) : '' });
    if (x.ct) {
      const [v, u] = craftTime(x.ct);
      ways.push({ k: m('sheet.way.craft'), v, u, s: planTxt(x.cm ?? 0), tone: 'craft', href: x.cu ? sitePre + x.cu : '' });
    }
    const on = shipsWith(k).map((id) => bridge.shipName(id)).sort((p, q) => p.localeCompare(q, loc));
    if (on.length) ways.push({ k: m('sheet.way.stock'), v: nf.format(on.length), u: one(on.length) ? m('sheet.veh.one') : m('sheet.veh.other'), s: on.join(', ') });
    // Am Schiff: die Summe der Gruppe mit diesem Teil gegen die mit dem eingebauten; am eingebauten Teil ihr Stand gegen die Serie
    let effect = null;
    const t = SUMMED.has(os.group) ? totals.get(os.group) : null;
    if (t) {
      const unit = groupUnit(os.group), title = m(`grp.${os.group}`);
      if (peeked) {
        const to = groupTotals(slots, { ...draft.slots, [os.key]: k }, data.items, draft.racks, data.racks, data.shieldAct?.[draft.ship]).get(os.group);
        effect = { label: m('sheet.effect'), text: `${title} ${nf.format(Math.round(t.now))} → ${nf.format(Math.round(to.now))} ${unit}`, ...pctOf(Math.round(to.now), Math.round(t.now), true) };
      } else effect = { label: m('sheet.effect'), text: `${title} ${nf.format(Math.round(t.now))} ${unit}`, ...pctOf(Math.round(t.now), Math.round(t.stock)) };
    }
    const buttons = [];
    if (peeked) buttons.push({ label: m('lo.fit'), main: true, a: ['opt', os.key, k] });
    if (x.cu) buttons.push({ label: m('sheet.craftOpen'), craft: true, href: sitePre + x.cu });
    if (x.pg && itemTpl) buttons.push({ label: `${m('slot.page')} ›`, href: itemTpl.replace('ITEMID', encodeURIComponent(k.split('~')[0])) });
    return {
      key: `${os.key}|${k}`, head: fill(m('sheet.head'), { n: nf.format(n) }),
      tag: peeked ? (k === os.stock ? m('slot.stock') : m('sheet.preview')) : m('slot.fitted'),
      type: it[2], dt: x.dt ?? '', size: `S${e.size}`, icon: ICON[it[2]] ?? ICON.gun, name: itemName(k),
      line: (WEAPON_TYPES.has(it[2]) ? [subLine(k, false)] : [it[4] || null, subLine(k, false)]).filter(Boolean).join(' · '),
      lead, strips: strips.map(({ rank, ...s }) => s),
      legend: { me: m('sheet.me'), fit: ref ? (peeked ? m('slot.fitted') : m('slot.stock')) : '', all: fill(m('sheet.all'), { n: nf.format(klass.length), s: e.size }) },
      ways, rows: Math.max(0, ...keys.map(waysCount)), effect, buttons,
      model: data.models?.[k] ?? '',
    };
  }

  /* ---- Datenblatt in der flachen Werkstatt („Als Tafel“, Telefon, ohne 3D) ---- */
  // Dort gibt es keine zweite Tafel und am Telefon keinen Zeiger: das i an
  // einer Zeile der Auswahl stellt das Datenblatt des Teils an die Stelle der
  // Liste, „Zur Auswahl“ fuehrt zurueck. Die Zeile selbst baut weiter ein.
  // Woerter und Zahlen sind dieselben wie an der Tafel der Halle (sheetOf).
  function showSheet(slot, item) {
    const li = slotEls.get(slot.key), was = detail;
    if (!li || openKey !== slot.key) return;
    const pick = li.querySelector('.hgl-pick');
    detail = item ? { slot: slot.key, item, q: pick.querySelector('.hgl-q')?.value ?? '' } : null;
    buildPicker(slot, pick);
    if (detail) pick.querySelector('.hgl-sheet__back')?.focus({ preventScroll: true });
    else if (was) {
      // zurueck in der Liste: ihr Suchwort wieder da, die Zeile des Teils in Sicht, der Fokus auf ihrem i
      const q = pick.querySelector('.hgl-q');
      if (was.q) { q.value = was.q; q.dispatchEvent(new Event('input')); }
      const b = pick.querySelector(`.hgl-info[data-info="${CSS.escape(was.item)}"]`), ul = pick.querySelector('.hgl-opts');
      if (b) {
        ul.scrollTop = b.parentElement.offsetTop - ul.clientHeight / 2 + b.parentElement.offsetHeight / 2;
        b.focus({ preventScroll: true });
      }
    }
    keepSlot(li);
  }
  /** Das Datenblatt des Teils k an der Stelle der Auswahlliste des offenen Slots; false, wenn es keines gibt. */
  function sheetView(slot, pick, k) {
    const d = sheetOf(slot, k, 0, groupTotals(slots, draft.slots, data.items, draft.racks, data.racks, data.shieldAct?.[draft.ship]));
    if (!d) return false;
    const tone = (dir) => (dir > 0 ? 'is-up' : dir < 0 ? 'is-down' : 'is-flat');
    // Streifen der Klasse: Lage in Prozent, rechts ist besser (classStrip)
    const at = (x, more = '') => `--x:${x}%${more}`;
    const strips = d.strips.map((s) => el('li', { class: 'hgl-strip' },
      el('span', { class: 'hgl-strip__l' }, s.label),
      el('small', { class: 'hgl-strip__r' }, [s.short, s.hint].filter(Boolean).join(' · ')),
      el('span', { class: 'hgl-strip__v' }, el('b', {}, s.value), s.unit ? ` ${s.unit}` : null),
      s.delta ? el('em', { class: `hgl-strip__d ${tone(s.dir)}` }, s.delta) : null,
      el('span', { class: 'hgl-strip__t', 'aria-hidden': 'true' }, ...(s.me == null ? [] : [
        el('i', { class: 'is-med', style: at(s.med) }),
        ...s.dots.map(([x, n]) => el('i', { class: 'is-dot', style: at(x, `;--d:calc(${5 + Math.min(4, n - 1) * 1.2}rem / 18)`) })),
        s.fit == null ? null : el('i', { class: 'is-ring', style: at(s.fit) }),
        el('i', { class: 'is-me', style: at(s.me) }),
      ]))));
    const ways = d.ways.map((w) => el('li', {}, el(w.href ? 'a' : 'div', { class: `hgl-way${w.tone === 'craft' ? ' is-craft' : ''}`, href: w.href || null },
      el('span', { class: 'hgl-way__k' }, w.k),
      el('span', { class: 'hgl-way__v' }, el('b', {}, w.v), w.u ? ` ${w.u}` : null),
      w.href ? el('span', { class: 'hgl-way__go', 'aria-hidden': 'true' }, '›') : null,
      w.s ? el('small', {}, w.s) : null)));
    const btns = d.buttons.map((b) => (b.a
      ? el('button', { type: 'button', class: 'hgl-mini hgl-sheet__fit', 'data-item': k }, b.label)
      : el('a', { class: `hgl-mini${b.craft ? ' is-craft' : ''}`, href: b.href }, b.label)));
    pick.replaceChildren(el('section', { class: 'hgl-sheet', 'aria-label': fill(m('sheet.open'), { name: d.name }) },
      el('button', { type: 'button', class: 'hgl-sheet__back' }, `‹ ${m('sheet.back')}`),
      el('div', { class: 'hgl-sheet__top' }, el('strong', {}, d.name), el('em', { class: 'hgl-sheet__tag' }, d.tag), el('small', {}, d.line)),
      el('p', { class: 'hgl-sheet__lead' }, ...d.lead.map(([t, b]) => (b ? el('b', {}, t) : t))),
      el('ul', { class: 'hgl-strips' }, ...strips),
      el('p', { class: 'hgl-sheet__leg', 'aria-hidden': 'true' },
        el('span', {}, el('i', { class: 'is-me' }), d.legend.me),
        d.legend.fit ? el('span', {}, el('i', { class: 'is-ring' }), d.legend.fit) : null,
        el('span', {}, el('i', { class: 'is-dot' }), d.legend.all)),
      ways.length ? el('ul', { class: 'hgl-ways' }, ...ways) : null,
      d.effect ? el('p', { class: 'hgl-sheet__eff' }, el('span', {}, d.effect.label), el('b', {}, d.effect.text), d.effect.delta ? el('em', { class: tone(d.effect.dir) }, d.effect.delta) : null) : null,
      btns.length ? el('div', { class: 'hgl-sheet__btns' }, ...btns) : null));
    return true;
  }

  function board() {
    if (!data || !draft.ship || draft.ship !== bridge.state().ship || !cat) return null;
    const n = changedCount();
    const saved = savedId ? store.get(savedId) : null;
    const isSaved = !!saved && sameLayout(saved, draft);
    const present = new Set(slots.map(tabOf));
    if (hasPaints()) present.add('paint');
    const totals = groupTotals(slots, draft.slots, data.items, draft.racks, data.racks, data.shieldAct?.[draft.ship]);
    let num = 0;
    const groups = cat === 'paint' ? [] : GROUPS.map((gid) => {
      const mine = slots.filter((s) => s.group === gid && tabOf(s) === cat);
      if (!mine.length) return null;
      const t = SUMMED.has(gid) ? totals.get(gid) : null;
      return {
        id: gid, title: m(`grp.${gid}`),
        // Waffen ohne eindeutige DPS: Untergrenze („≥“) und kein Prozentvergleich
        total: t ? `${t.offen ? '≥ ' : ''}${nf.format(Math.round(t.now))} ${groupUnit(gid)}` : '',
        ...(t && !t.offen && !t.offenSerie ? pctOf(Math.round(t.now), Math.round(t.stock)) : { delta: '', dir: 0 }),
        rows: mine.map((s) => {
          const now = current(s), it = data.items[now], st = s.stock ? data.items[s.stock] : null;
          const e = eff(s), changed = isChanged(s), rk = draft.racks?.[s.key];
          return {
            key: s.key, n: ++num, port: portOf(s.key), type: e.type, dt: it?.[8]?.dt ?? '', size: `S${e.size}`,
            name: slotName(s, now, e.count),
            sub: [rk ? rackShort(rk) || rackName(rk) : null, subLine(now, false)].filter(Boolean).join(' · '),
            was: changed ? fill(m('slot.was'), { name: s.stock ? `${times(s.count)}${itemName(s.stock)}` : m(s.empty ? 'slot.empty' : 'slot.unknown') }) : '',
            figure: it && !figOffen(it) ? nf.format(it[7]) : '–', unit: UNIT[e.type](),
            ...(changed && it && st && !figOffen(it) && !figOffen(st) ? pctOf(it[7] * e.count, st[7] * s.count) : { delta: '', dir: 0 }),
            changed,
          };
        }),
      };
    }).filter(Boolean);
    const os = openKey && cat !== 'paint' ? slots.find((s) => s.key === openKey && tabOf(s) === cat) : null;
    let pick = null;
    if (os) {
      const keys = candidates(eff(os), data.items), now = current(os), base = data.items[now]?.[7] ?? null;
      const max = Math.max(1, ...keys.map((k) => data.items[k][7]));
      const rackOn = os.racks ? draft.racks?.[os.key] ?? os.racks[0] : null;
      pick = {
        key: os.key, head: m('pick.head'), count: plural('pick.count', keys.length),
        racks: os.racks ? {
          label: m('rack.label'), info: rackInfo(rackOn),
          list: rackOrder(os).map((k) => ({ id: k, top: `${data.racks[k][3]}× S${data.racks[k][4]}`, sub: rackShort(k), on: k === rackOn, tag: k === os.racks[0] && k !== rackOn ? m('slot.stock') : '' })),
        } : null,
        opts: keys.map((k) => {
          const it = data.items[k];
          return {
            id: k, name: itemName(k), sub: subLine(k, true), type: it[2], dt: it[8]?.dt ?? '', figure: nf.format(it[7]),
            ...(k === now ? { delta: '', dir: 0 } : pctOf(it[7], base, true)), bar: it[7] / max,
            tag: k === now ? m('slot.fitted') : k === os.stock ? m('slot.stock') : '', on: k === now,
          };
        }),
        revert: isChanged(os) && (os.stock || os.empty) ? m('slot.revert') : '',
      };
    }
    // Datenblatt: das Teil unter dem Zeiger, sonst das eingebaute. Ein
    // gemerktes Teil gilt nur, solange sein Slot offen steht (er schliesst
    // auch ueber die Adresse, den Reiter oder ein geladenes Layout).
    if (peek && peek.slot !== os?.key) peek = null;
    const peekOn = peek && fits(data.items[peek.item], eff(os)) ? peek.item : null;
    const sheet = os ? sheetOf(os, peekOn ?? current(os), groups.flatMap((g) => g.rows).find((r) => r.key === os.key)?.n ?? 0, totals) : null;
    const sp = data.paints?.[draft.ship];
    const paints = cat === 'paint' && sp ? {
      title: m('grp.paint'),
      list: [['', m('paint.stock'), ...sp.base, 0], ...sp.list].map(([id, name, a, b, c, pattern]) => ({ id, name, cols: [a, b, c], note: pattern ? m('paint.pattern') : '', on: id === (draft.paint ?? '') })),
    } : null;
    const none = !slots.length && !hasPaints();
    const mine = store.list().filter((e) => e.ship === draft.ship);
    const stateTxt = (k) => (k ? plural('state.changed', k) : m('saved.stock'));
    return {
      title: m('holo.title'), icons: ICON, more: m('holo.more'), less: m('holo.less'),
      // Name des Layouts: getippt, sonst der, unter dem Speichern es ablegt, sonst Serie
      chip: draft.name || (n ? placeholder() : m('saved.stock')), nameEdit, name: draft.name,
      cats: present.size > 1 ? catBtns.filter((b) => present.has(b.dataset.cat)).map((b) => ({ id: b.dataset.cat, label: b.firstChild.textContent.trim(), n: catCount(b.dataset.cat), on: b.dataset.cat === cat })) : [],
      cat, groups, open: os?.key ?? null, pick, paints, sheet,
      empty: !slots.length && cat !== 'paint' ? m('noslots') : '',
      state: { s: isSaved ? 'saved' : n ? 'changed' : 'stock', text: n ? plural('state.changed', n) : m('state.stock'), sub: isSaved ? m('state.saved') : n || draft.name ? m('state.unsaved') : '' },
      note: $('hgl-shared').hidden ? '' : $('hgl-shared').textContent.trim(),
      btns: [
        { id: 'save', label: txtOf('hgl-save'), main: true, off: none },
        { id: 'share', label: txtOf('hgl-share'), off: none },
        { id: 'reset', label: txtOf('hgl-reset'), off: none || n === 0 },
      ],
      menu: [
        { label: m('state.stock'), on: !n && !draft.name, act: ['stock'] },
        { head: txtOf('hgl-v-saved') },
        ...(mine.length
          ? mine.slice(0, MENU_SAVED).map((e) => ({ label: e.name || fill(m('name.placeholder'), { ship: bridge.shipName(e.ship) }), sub: stateTxt(changeCount(e)), on: e.id === savedId && isSaved, act: ['open', e.id] }))
          : [{ note: m('saved.empty') }]),
        ...(mine.length > MENU_SAVED ? [{ note: fill(m('holo.moreSaved'), { n: nf.format(mine.length - MENU_SAVED) }) }] : []),
        { sep: true },
        { label: m('holo.rename'), act: ['rename'] },
        { label: $('hgl-dice').title, act: ['dice'] },
        ...(savedId && store.get(savedId) && !none ? [{ label: m('holo.saveNew'), act: ['saveNew'] }] : []),
        { label: `${txtOf('hgl-allbtn')} ›`, href: $('hgl-allbtn').getAttribute('href') },
      ],
      toast: toastTxt,
      // Was die Kacheln der Halle am Kennwert des Schiffs aendern (holoKacheln)
      tiles: holoKacheln(slots, draft.slots, data.items, new Set(data.pilotTurm?.[draft.ship] ?? []), draft.racks, data.racks, data.shieldAct?.[draft.ship]),
    };
  }
  /** Ein Klick auf der Tafel in der Halle: a = [was, womit, …]. Unbekanntes und Unpassendes faellt still weg. */
  function act(a) {
    if (!data || !Array.isArray(a)) return;
    const [what, x, y] = a;
    const slot = typeof x === 'string' ? slots.find((s) => s.key === x) : null;
    if (what === 'cat' && catBtns.some((b) => b.dataset.cat === x && !b.hidden)) pickCat(x);
    else if (what === 'slot' && slot) toggleSlot(slot);
    else if (what === 'peek') {
      // der Zeiger steht auf einem Teil der offenen Auswahl: sein Datenblatt zeigen
      if (!slot || slot.key !== openKey || !fits(data.items[y], eff(slot)) || (peek?.slot === x && peek.item === y)) return;
      peek = { slot: x, item: y };
    } else if (what === 'opt' && slot && fits(data.items[y], eff(slot))) equip(slot, y);
    else if (what === 'rack' && slot?.racks?.includes(y)) equipRack(slot, y);
    else if (what === 'revert' && (slot?.stock || slot?.empty)) equip(slot, slot.stock, slot.racks?.[0]);
    else if (what === 'paint' && hasPaints() && (x === '' || data.paints[draft.ship].list.some((r) => r[0] === x))) pickPaint(x);
    else if (what === 'save') save();
    else if (what === 'saveNew') { savedId = null; save(); }
    else if (what === 'share') share(draft, $('hgl-share'));
    else if (what === 'reset') reset();
    else if (what === 'stock') { openKey = null; bridge.set({ lo: null, hp: null }); }
    else if (what === 'open') {
      const entry = store.get(x);
      if (entry) { pendingSaved = entry.id; openKey = null; bridge.set({ ship: entry.ship, lo: encodeLayout(entry), hp: null }); }
    } else if (what === 'dice') rollName();
    else if (what === 'name') { draft.name = cleanName(typeof x === 'string' ? x : ''); if (nameEdit) nameEdit = true; commit({ soon: true }); }
    else if (what === 'nameEdit') nameEdit = x === 'all' ? 'all' : !!x;
    bridge.changed?.();
  }

  /* ---- Takt des Controllers ---- */
  function render(state) {
    // Als Hologramm (bridge.holo) bleibt die Tafel hier zu, die Werkstatt
    // arbeitet aber: board() liest denselben Entwurf.
    const open = state.station === 'loadout';
    aside.hidden = !open;
    if (!open && !bridge.holo?.()) {
      hot(null);
      return;
    }
    if (!data) {
      loLink(state.ship, state.lo);
      ensureData().then(() => { render(bridge.state()); bridge.changed?.(); bridge.ready?.(); }).catch(() => {});
      return;
    }
    // Ein neuer tab (Klick am Schiff, Slot, Reiter) beendet den Reiter Lackierung.
    if (state.tab !== seenTab) {
      if (seenTab !== null) paintMode = false;
      seenTab = state.tab;
    }
    if (state.ship !== draft.ship || (state.lo ?? EMPTY_CODE) !== code) adopt(state);
    else {
      paintCat();
      syncOpen();
    }
  }

  return { render, board, act };
}
