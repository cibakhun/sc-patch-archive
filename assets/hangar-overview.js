// Controller der Hangarseite (/hangar.html, /de/hangar.html). Er besitzt den
// Zustand der Seite und seine URL-Form, holt die Buchtdokumente je Schiff
// (/hangar-bay/<id>.html, gebaut von src/lib/hangar/bay.ts) und setzt ihre
// Regionen ein, und er steuert den Viewer der Szene ueber die Naht in
// #hg-stage (src/lib/hangar/stage.ts, .planning/notes/hangar-naht.md).
//
// Er uebersetzt nichts: jedes Wort kommt als gebautes Markup oder als Vorlage
// aus #hgx-msg. Zahlen formatiert er nur dort, wo sie von der Auswahl des
// Besuchers abhaengen: Trefferzahl des Docks, Flottenzeile (fillMessage),
// Vergleichszellen und Werte der sortierten Karten (compareCell, figureText;
// Einheit und Stellen stehen gebaut an den Zeilen der Vergleichstabelle).
// Die Flotte gehoert assets/fleet.js (window.VBFleet); hier wird sie gelesen
// und gezeichnet.
//
// Eine Datei mit Absicht, bis auf den Suchkern: ein statischer Import eines
// Geschwistermoduls traegt kein ?v= und koennte einen Tag lang eine alte
// Fassung ausfuehren (nginx cached JS einen Tag). Der einzige, den es gibt,
// ./smart-suche.js (geteilt mit der Items-Werkbank), steht deshalb in der
// Import-Map der Hangarseite mit seiner versionierten URL (HangarApp.astro);
// verify:smart-suche [1] haelt beides zusammen. Der Viewer wird ueber seine
// versionierte URL aus #hg-stage geladen. Beim Import passiert nichts; die
// Seite ruft boot(document), die Tests importieren die reinen Funktionen.

import { fold, editDistance, erkenne, preisMuster, menge, wortWert, ohneBegriff } from './smart-suche.js';

export { fold, editDistance };

/**
 * Der ganze Zustand der Seite. Ein Besitzer: der Speicher in boot(). Jeder
 * Schluessel hat eine URL-Form, Vorgaben fehlen in der URL.
 * @typedef {{
 *   ship: string, tab: string, hp: string|null, cmp: string[], view: 'stage'|'compare',
 *   lo: string|null, station: 'uebersicht'|'loadout', flat: boolean, fleetOnly: boolean, sort: string, q: string,
 *   pur: string, grp: string, size: string[], crew: string, cargo: number, price: number, maker: string,
 * }} HangarState
 */
/**
 * Wogegen parseState prueft. boot() liest es aus dem gebauten DOM, damit der
 * Client keine zweite Liste von Schiffen, Tabs, Sortierungen, Zwecken,
 * Unterrollen oder Filterstufen fuehrt. Der erste Tab und die erste
 * Sortierung sind die Vorgabe. grps nennt Unterrollen als 'zweck:rolle'.
 * @typedef {{
 *   ids: ReadonlySet<string>, defaultShip: string, tabs: readonly string[], sorts: readonly string[],
 *   purs: ReadonlySet<string>, grps: ReadonlySet<string>, sizes: readonly string[], crews: ReadonlySet<string>,
 *   cargos: ReadonlySet<number>, prices: ReadonlySet<number>, makers: ReadonlySet<string>,
 * }} StateContext
 */

export const MAX_COMPARE = 3;
const PORT_RE = /^[a-z0-9_]{1,100}$/;
// lo ist das Layout in der Werkstatt (assets/hangar-layouts.js), als dessen
// Link-Code; null heisst Serie ohne Namen. Welche Slots und Bauteile der Code
// nennt, prueft erst die Werkstatt mit ihren Daten. EMPTY_LAYOUT ist dort
// EMPTY_CODE und faellt hier auf null, damit Serie keine Adresse kostet; der
// Test haelt beide gleich.
const LAYOUT_RE = /^[A-Za-z0-9_-]{1,4000}$/;
export const EMPTY_LAYOUT = 'WzEsIiIse31d';
// Stationen (ROADMAP Phase 22) in der Folge ihrer Leiste. Ab 761 px steht
// die Uebersicht als Hologramm in der Halle und traegt die Werkstatt in sich
// (Tafel „Ausruestung“, Krisz 10.11.2026: „eine zentrale bedieneroberflaeche“);
// welche Station gewaehlt ist, zaehlt dann nicht. flat (?tafel=1, „Als
// Tafel“) legt die Tafeln rechts ab wie am Telefon: dort waehlt station
// zwischen Schiffsdaten und Werkstatt, die Werkstatt (Loadout) bleibt die
// Vorgabe wie vor den Stationen. Das alte ?pane=ship heisst Uebersicht.
export const STATIONS = ['uebersicht', 'loadout'];
export const STATION_DEFAULT = 'loadout';

// Orte der Halle (13.11.2026): Schiffsfeld, Werkhalle, Leitstand. Wo das
// Fahrzeug steht, sagt es selbst (Schiff: Feld, Bodenfahrzeug: Werkhalle,
// models[id][3]); der Zustand nennt nur, ob die Kamera im Leitstand vor dem
// Terminal steht (?ort=leit). Das gibt es nur bei einem Schiff: Aus der
// Werkhalle fuehrt der Weg erst zurueck aufs Feld.
/**
 * Der Ort, an dem die Buehne fuer diesen Zustand steht.
 *   placeOf({ ship: 'anvl-ballista', ort: 'halle' }, new Set(['anvl-ballista'])) === 'werk'
 * @param {{ ship: string, ort: string }} s @param {ReadonlySet<string>} werk Ids der Bodenfahrzeuge
 * @returns {'halle'|'werk'|'leit'}
 */
export const placeOf = (s, werk) => (s.ort === 'leit' ? 'leit' : werk.has(s.ship) ? 'werk' : 'halle');
/**
 * Das Fahrzeug, das ein Ort zeigt: Wer schon passt, bleibt. Sonst das zuletzt
 * dort gezeigte (memo), sonst das Startschiff bzw. das erste Bodenfahrzeug
 * der Liste. null, wenn es fuer den Ort keines gibt.
 *   placeShip('werk', 'aegs-gladius', { werk: 'anvl-ballista' }, { ids: ['aegs-gladius', 'anvl-ballista'], werk: new Set(['anvl-ballista']), defaultShip: 'aegs-gladius' }) === 'anvl-ballista'
 * @param {'halle'|'werk'|'leit'} to @param {string} ship das gezeigte Fahrzeug
 * @param {{ halle?: string, werk?: string }} memo
 * @param {{ ids: readonly string[], werk: ReadonlySet<string>, defaultShip: string }} c ids in der Folge der Liste
 * @returns {string|null}
 */
export function placeShip(to, ship, memo, c) {
  const ground = to === 'werk', fits = (id) => c.ids.includes(id) && c.werk.has(id) === ground;
  if (fits(ship)) return ship;
  const last = ground ? memo?.werk : memo?.halle;
  if (fits(last)) return last;
  if (!ground && fits(c.defaultShip)) return c.defaultShip;
  return c.ids.find(fits) ?? null;
}

// Einstieg (Krisz 15.11.2026, Konzept „VerseBase in der Halle“): Beim ersten
// Besuch einer Sitzung beginnt die Halle am Bildschirm im Leitstand, dort
// meldet das Terminal an. Eine Adresse, die selbst etwas nennt, behaelt ihre
// Bedeutung: Wer einem Link auf ein Schiff, ein Layout oder einen Vergleich
// folgt, sieht zuerst das Schiff. START_NENNT sind die Schluessel, die das
// tun: alles, was parseState liest, und die Schalter der Buehne (?grafik,
// ?boden, ?bilder: wer sie setzt, vergleicht oder prueft die Halle und
// beginnt wie bisher auf dem Feld). Fremde Schluessel (etwa ?utm_source)
// nennen nichts. tests/e2e/hangar-state.test.js haelt die Liste an allen
// Stellen fest, an denen dieses Modul die Adresse liest.
export const START_NENNT = ['ship', 'tab', 'hp', 'cmp', 'view', 'layout', 'station', 'pane', 'tafel', 'ort', 'fleet', 'sort', 'q', 'pur', 'grp', 'size', 'crew', 'cargo', 'price', 'maker', 'grafik', 'boden', 'bilder'];
/**
 * Beginnt dieser Aufruf am Bildschirm im Leitstand?
 *   startAmSchirm('', '', true) === true
 *   startAmSchirm('?utm_source=x', '', true) === true
 *   startAmSchirm('?ship=aegs-gladius', '', true) === false
 *   startAmSchirm('', '#aegs-gladius', true) === false
 *   startAmSchirm('', '', false) === false
 * @param {string} search @param {string} hash
 * @param {boolean} erster der erste Besuch dieser Sitzung
 * @returns {boolean}
 */
export function startAmSchirm(search, hash, erster) {
  if (erster !== true) return false;
  // das alte '#<id>' waehlt ein Schiff (parseState)
  if (String(hash ?? '').replace(/^#/, '')) return false;
  const p = new URLSearchParams(search);
  return !START_NENNT.some((k) => p.has(k));
}

/**
 * Bringt einen beliebigen Zustandsentwurf in die gueltige Form. Unbekannte Ids
 * fallen weg, cmp wird entdoppelt und auf drei gekappt, unbekannte Tabs und
 * Sortierungen fallen auf die Vorgabe. Ein Hardpoint gibt es nur auf einem
 * Ausstattungs-Tab; ob die Bucht ihn kennt, entscheidet erst die Bucht. Der
 * Vergleich steht offen erst ab zwei Schiffen; cmp[0] ist seine Basis.
 * @param {Partial<HangarState>} s @param {StateContext} ctx @returns {HangarState}
 */
export function normalize(s, ctx) {
  const tab = ctx.tabs.includes(s.tab) ? s.tab : ctx.tabs[0];
  const pur = ctx.purs.has(s.pur) ? s.pur : '';
  const cmp = [...new Set((s.cmp ?? []).filter((id) => ctx.ids.has(id)))].slice(0, MAX_COMPARE);
  const ship = ctx.ids.has(s.ship) ? s.ship : ctx.defaultShip;
  return {
    ship,
    tab,
    hp: tab !== ctx.tabs[0] && typeof s.hp === 'string' && PORT_RE.test(s.hp) ? s.hp : null,
    cmp,
    view: s.view === 'compare' && cmp.length >= 2 ? 'compare' : 'stage',
    lo: typeof s.lo === 'string' && LAYOUT_RE.test(s.lo) && s.lo !== EMPTY_LAYOUT ? s.lo : null,
    station: STATIONS.includes(s.station) ? s.station : STATION_DEFAULT,
    flat: s.flat === true,
    // In den Leitstand nur von einem Schiff aus (ctx.werk: die Bodenfahrzeuge)
    ort: s.ort === 'leit' && !ctx.werk?.has(ship) ? 'leit' : 'halle',
    fleetOnly: s.fleetOnly === true,
    sort: ctx.sorts.includes(s.sort) ? s.sort : ctx.sorts[0],
    q: String(s.q ?? '').trim().slice(0, 80),
    pur,
    // Eine Unterrolle gibt es nur unter ihrem Zweck.
    grp: pur && ctx.grps.has(`${pur}:${s.grp}`) ? s.grp : '',
    size: ctx.sizes.filter((z) => (s.size ?? []).includes(z)),
    crew: ctx.crews.has(s.crew) ? s.crew : '',
    cargo: ctx.cargos.has(Number(s.cargo)) ? Number(s.cargo) : 0,
    price: ctx.prices.has(Number(s.price)) ? Number(s.price) : 0,
    maker: ctx.makers.has(s.maker) ? s.maker : '',
  };
}

/**
 * Grenze: location.search und location.hash nach HangarState. Ein altes
 * '#<id>' (die einzige Zustandsform vor dieser Seite) waehlt das Schiff, wenn
 * ?ship fehlt.
 *   parseState('?ship=drak-cutlass-black&tab=weapons', '', ctx)
 *   -> { ship: 'drak-cutlass-black', tab: 'weapons', hp: null, cmp: [], view: 'stage', … }
 * @param {string} search @param {string} hash @param {StateContext} ctx @returns {HangarState}
 */
export function parseState(search, hash, ctx) {
  const p = new URLSearchParams(search);
  let legacy = '';
  try { legacy = decodeURIComponent(String(hash ?? '').replace(/^#/, '')); } catch { legacy = ''; }
  return normalize({
    ship: p.get('ship') ?? legacy,
    tab: p.get('tab'),
    hp: p.get('hp'),
    cmp: (p.get('cmp') ?? '').split(','),
    view: p.get('view'),
    lo: p.get('layout'),
    station: p.get('station') ?? (p.get('pane') === 'ship' ? 'uebersicht' : null),
    flat: p.get('tafel') === '1',
    ort: p.get('ort'),
    fleetOnly: p.get('fleet') === '1',
    sort: p.get('sort'),
    q: p.get('q') ?? '',
    pur: p.get('pur') ?? '',
    grp: p.get('grp') ?? '',
    size: (p.get('size') ?? '').split(','),
    crew: p.get('crew') ?? '',
    cargo: p.get('cargo'),
    price: p.get('price'),
    maker: p.get('maker') ?? '',
  }, ctx);
}

/**
 * HangarState nach '?…', Vorgaben weggelassen, feste Schluesselfolge (ship,
 * tab, hp, cmp, view, layout, station, tafel, ort, fleet, sort, q, pur, grp, size, crew,
 * cargo, price, maker): gleiche Zustaende
 * ergeben gleiche URLs. scope 'share' (Link kopieren) nennt immer das Schiff
 * und laesst die persoenlichen Dock-Filter weg; der Empfaenger hat eine andere
 * Flotte. Das Layout der Werkstatt reist mit: es ist, was geteilt werden soll.
 * @param {HangarState} s @param {StateContext} ctx @param {'location'|'share'} [scope]
 * @returns {string}
 */
export function serializeState(s, ctx, scope = 'location') {
  const share = scope === 'share';
  const out = [];
  const put = (k, v) => out.push(`${k}=${encodeURIComponent(v)}`);
  if (share || s.ship !== ctx.defaultShip) put('ship', s.ship);
  if (s.tab !== ctx.tabs[0]) put('tab', s.tab);
  if (s.hp) put('hp', s.hp);
  // Ids sind [a-z0-9-]: die Kommas bleiben lesbar statt %2C.
  if (s.cmp.length) out.push(`cmp=${s.cmp.join(',')}`);
  if (s.view !== 'stage') put('view', s.view);
  // base64url braucht keine Maskierung.
  if (s.lo) out.push(`layout=${s.lo}`);
  if (!share) {
    // Wer ein Layout teilt, teilt die Werkstatt: die Ansicht bleibt beim Empfaenger Vorgabe.
    if (s.station !== STATION_DEFAULT) put('station', s.station);
    if (s.flat) put('tafel', '1');
    // Wo die Kamera steht, ist Sache dessen, der schaut: nicht im geteilten Link
    if (s.ort === 'leit') put('ort', 'leit');
    if (s.fleetOnly) put('fleet', '1');
    if (s.sort !== ctx.sorts[0]) put('sort', s.sort);
    if (s.q) put('q', s.q);
    if (s.pur) put('pur', s.pur);
    if (s.grp) put('grp', s.grp);
    if (s.size.length) out.push(`size=${s.size.join(',')}`);
    if (s.crew) put('crew', s.crew);
    if (s.cargo) put('cargo', s.cargo);
    if (s.price) put('price', s.price);
    if (s.maker) put('maker', s.maker);
  }
  return out.length ? `?${out.join('&')}` : '';
}

/**
 * Fuellt eine gebaute Vorlage: Mehrzahlform ueber Intl.PluralRules, Zahlen
 * ueber Intl.NumberFormat.
 *   fillMessage({ one: '{n} ship', other: '{n} ships' }, { n: 1227 }, 'en-US') === '1,227 ships'
 * @param {{ one?: string, other: string }} forms @param {Record<string, number|string>} values @param {string} loc
 */
export function fillMessage(forms, values, loc) {
  const nf = new Intl.NumberFormat(loc);
  const tpl = forms[new Intl.PluralRules(loc).select(Number(values.n ?? 0))] ?? forms.other;
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in values ? (typeof values[k] === 'number' ? nf.format(values[k]) : String(values[k])) : m));
}

/**
 * Grenze: data-v einer Dock-Karte in der Schluesselfolge von data-stats
 * (src/lib/hangar/catalog.ts dockFigures). '-' und fehlende Stellen sind
 * unbekannt, eine echte 0 bleibt 0.
 *   figuresOf(['cargo', 'crew', 'price'], '46 2 -') -> { cargo: 46, crew: 2, price: null }
 * @param {readonly string[]} keys @param {string} raw @returns {Record<string, number|null>}
 */
export function figuresOf(keys, raw) {
  const v = String(raw ?? '').split(' ');
  return Object.fromEntries(keys.map((k, i) => {
    const x = v[i] === undefined || v[i] === '-' || v[i] === '' ? NaN : Number(v[i]);
    return [k, Number.isFinite(x) ? x : null];
  }));
}

/**
 * Summen der Flottenzeile aus den Dock-Daten. Ids ohne Karte zaehlen nicht;
 * ein unbekannter Frachtraum oder eine unbekannte Besatzung zaehlt 0, Rollen
 * sind die verschiedenen Rollenfamilien.
 * @param {Iterable<string>} ids
 * @param {ReadonlyMap<string, { stat: Record<string, number|null>, fam: readonly string[] }>} ships
 * @returns {{ n: number, scu: number, crew: number, roles: number }}
 */
export function fleetSummary(ids, ships) {
  let n = 0, scu = 0, crew = 0;
  const fams = new Set();
  for (const id of ids) {
    const s = ships.get(id);
    if (!s) continue;
    n++;
    scu += s.stat.cargo ?? 0;
    crew += s.stat.crew ?? 0;
    for (const f of s.fam) fams.add(f);
  }
  return { n, scu, crew, roles: fams.size };
}

/**
 * Eine Zelle des Vergleichs: der Wert in der Genauigkeit und Einheit des
 * Kennwert-Verzeichnisses, darunter die vorzeichenbehaftete Abweichung zur
 * Basis und ihr Ton nach der Richtung von "besser" (better: 1 mehr, -1 weniger,
 * 0 keine). Ohne Basis, ohne einen der Werte oder bei 0 gibt es keine
 * Abweichung. Die Spalte der Basis selbst ruft mit base = null.
 *   compareCell(1150, 1193, { digits: 0, unit: 'm/s', better: 1 }, 'en-US')
 *   -> { value: '1,150 m/s', delta: '-43 m/s', tone: 'down' }
 * @param {number|null} value @param {number|null} base
 * @param {{ digits: number, unit: string, better: number }} row @param {string} loc
 * @returns {{ value: string, delta: string|null, tone: 'up'|'down'|'flat'|null }}
 */
export function compareCell(value, base, row, loc) {
  const out = { value: figureText(value, row, loc), delta: null, tone: null };
  if (value == null || base == null) return out;
  const d = roundTo(value - base, row.digits);
  if (d === 0) return out;
  out.delta = withUnit(new Intl.NumberFormat(loc, { signDisplay: 'exceptZero' }).format(d), row.unit);
  out.tone = row.better === 0 ? 'flat' : Math.sign(d) === row.better ? 'up' : 'down';
  return out;
}

/**
 * Die Teile einer Bucht je Gruppe, so wie die Tabs Waffen und Systeme sie
 * zeigen: Stueckzahl, Groesse und Name je Zeile, gelesen aus dem Markup von
 * ShipBay.astro (.hgx-grp[data-g] .hgx-slot mit .hgx-sz und .hgx-nm; der
 * Name traegt ab zwei Stueck das Praefix „2× “, die Unterzeile steht in
 * <small>). Ohne Groesse steht dort ein Punkt, hier ''.
 *   bayParts(panel).get('pilot')
 *   -> [{ n: 1, size: 'S3', name: 'Mantis GT-220 Gatling' }, { n: 2, size: 'S3', name: 'CF-337 Panther Repeater' }]
 * @param {ParentNode} panel
 * @returns {Map<string, { n: number, size: string, name: string }[]>}
 */
export function bayParts(panel) {
  const out = new Map();
  for (const grp of panel.querySelectorAll('.hgx-grp[data-g]')) {
    out.set(grp.dataset.g, [...grp.querySelectorAll('.hgx-slot')].map((li) => {
      const nm = li.querySelector('.hgx-nm');
      const raw = nm ? [...nm.childNodes].filter((x) => x.nodeType === 3).map((x) => x.textContent).join('').trim() : '';
      const m = /^(\d+)× (.+)$/.exec(raw);
      const size = li.querySelector('.hgx-sz')?.textContent.trim() ?? '';
      return { n: m ? Number(m[1]) : 1, size: size === '·' ? '' : size, name: m ? m[2] : raw };
    }));
  }
  return out;
}

const roundTo = (x, digits) => Math.round(x * 10 ** digits) / 10 ** digits;
const withUnit = (s, unit) => (unit ? `${s} ${unit}` : s);

/**
 * Ein Kennwert in Genauigkeit und Einheit des Verzeichnisses, wie die Tafel
 * ihn druckt (src/lib/hangar/catalog.ts formatStat); unbekannt ist der Strich.
 *   figureText(29760, { digits: 0, unit: 'HP' }, 'de-DE') === '29.760 HP'
 * @param {number|null} x @param {{ digits: number, unit: string }} row @param {string} loc
 */
export function figureText(x, row, loc) {
  return x == null ? '–' : withUnit(new Intl.NumberFormat(loc).format(roundTo(x, row.digits)), row.unit);
}

/**
 * Wert einer Kachel der Halle mit dem Stand der Werkstatt. x ist der
 * Kennwert in Serie (null, wenn eine Waffe der Serie keine eindeutige DPS
 * hat), t die Summen aus holoKacheln (hangar-layouts.js). Ohne Tausch an
 * einer solchen Waffe gilt x plus der Abstand der Summen (d). Beruehrt ein
 * Tausch eine (offenTausch), gibt es keinen Abstand: der Wert ist die Summe
 * des Stands, eine Untergrenze (ab), solange der Stand selbst eine traegt,
 * und ohne Zahl, wenn er nur solche Waffen traegt.
 *   holoWert(null, { now: 900, stock: 300, offenSerie: 1, offenTausch: true }) -> { wert: 900, ab: false, d: 0 }
 * @param {number|null} x
 * @param {{ now: number, stock: number, offen?: number, offenSerie?: number, offenTausch?: true }|null} t
 * @returns {{ wert: number|null, ab: boolean, d: number }}
 */
export function holoWert(x, t) {
  const fest = Number.isFinite(x);
  if (t?.offenTausch) {
    const wert = fest ? x + Math.round(t.now) - Math.round(t.stock) : Math.round(t.now);
    if (t.offen && !wert) return { wert: null, ab: false, d: 0 };
    return { wert, ab: !!t.offen, d: 0 };
  }
  const d = t && fest ? Math.round(t.now) - Math.round(t.stock) : 0;
  return { wert: fest ? x + d : null, ab: false, d };
}

/**
 * Die Klasse eines Schiffs fuer den Rang der Uebersicht: seine erste
 * Unterrolle der Schiffswahl ('kampf:leicht'), mit weniger als min Schiffen
 * seine Groesse, darunter keine (dann steht kein Rang). Klassen kommen aus
 * den Daten der Karten (data-g, data-sz), nie aus Anzeigenamen.
 *   shipClass(dock, 'aegs-gladius') -> { kind: 'grp', key: 'kampf:leicht', ids: [...] }
 * @param {ReadonlyMap<string, { id: string, find: { grp: readonly string[], size: string } }>} ships
 * @param {string} id @param {number} [min]
 * @returns {{ kind: 'grp'|'size', key: string, ids: string[] }|null}
 */
export function shipClass(ships, id, min = 5) {
  const me = ships.get(id);
  if (!me) return null;
  const all = [...ships.values()];
  for (const [kind, key, has] of [['grp', me.find.grp[0], (s) => s.find.grp.includes(me.find.grp[0])], ['size', me.find.size, (s) => s.find.size === me.find.size]]) {
    if (!key) continue;
    const ids = all.filter(has).map((s) => s.id);
    if (ids.length >= min) return { kind, key, ids };
  }
  return null;
}

/**
 * Platz eines Schiffs unter ids fuer einen Kennwert, groesser ist besser;
 * Gleichstand teilt den Platz. Nur Schiffe mit bekanntem Wert zaehlen, unter
 * min von ihnen gibt es keinen Platz.
 *   rankIn(dock, ['a', 'b', 'c', 'd', 'e'], 'b', 'scm') -> { n: 2, of: 5 }
 * @param {ReadonlyMap<string, { stat: Record<string, number|null> }>} ships
 * @param {readonly string[]} ids @param {string} id @param {string} key @param {number} [min]
 * @returns {{ n: number, of: number }|null}
 */
export function rankIn(ships, ids, id, key, min = 5) {
  const x = ships.get(id)?.stat[key];
  if (x == null) return null;
  const vals = ids.map((i) => ships.get(i)?.stat[key]).filter((v) => v != null);
  if (vals.length < min) return null;
  return { n: 1 + vals.filter((v) => v > x).length, of: vals.length };
}

/**
 * Reihenfolge des Docks. 'name' ist die gebaute Namensfolge; ein Kennwert
 * sortiert absteigend, Schiffe ohne den Wert ans Ende, Gleichstand in
 * Namensfolge.
 *   dockOrder([{ id: 'a', stat: { cargo: 46 } }, { id: 'b', stat: { cargo: null } }, { id: 'c', stat: { cargo: 96 } }], 'cargo')
 *   -> ['c', 'a', 'b']
 * @param {ReadonlyArray<{ id: string, stat: Record<string, number|null> }>} ships  in Namensfolge
 * @param {string} key @returns {string[]}
 */
export function dockOrder(ships, key) {
  const rows = ships.map((s, i) => ({ id: s.id, i, v: key === 'name' ? null : s.stat[key] ?? null }));
  if (key !== 'name') rows.sort((a, b) => (a.v === null) - (b.v === null) || (b.v ?? 0) - (a.v ?? 0) || a.i - b.i);
  return rows.map((r) => r.id);
}

/**
 * Zufallsschiff unter den sichtbaren Karten, nie das gezeigte; null, wenn
 * kein anderes sichtbar ist. rnd liefert [0, 1), wie Math.random.
 * @param {readonly string[]} ids @param {string} current @param {() => number} [rnd]
 * @returns {string|null}
 */
export function pickRandom(ids, current, rnd = Math.random) {
  const pool = ids.filter((id) => id !== current);
  return pool.length ? pool[Math.floor(rnd() * pool.length)] : null;
}

// ---- Schiffssuche (Krisz 29.10.2026: „man kann ohne manufacturer name oder
// schiff name kaum nach etwas suchen“). Das Vokabular (Zwecke, Unterrollen,
// Groessen, Crew, Hersteller, Spitznamen) baut src/lib/hangar/finder.ts und
// legt es als JSON in #hgx-vocab; hier steht nur, wie gelesen und gesucht wird.

/**
 * Liest die Suche. Was das Vokabular kennt (Zweck, Unterrolle, Groesse, Crew,
 * Hersteller) und Zahlen mit Einheit („100 scu“, „unter 2 mio“) werden
 * Treffer einer Art (hits); der Rest bleibt als Woerter fuer Name, Hersteller
 * und Rolle (words). Laengere Wendungen gehen vor („schwerer jäger“ vor
 * „jäger“). Spitznamen werden zum Wort im Namen („cutty“ -> „cutlass“). Ein
 * Treffer behaelt seinen Text (t, gefaltet), damit die Seite ihn als Chip
 * zeigen und wieder aus der Suche nehmen kann.
 *   parseQuery('bergbau solo', vocab)
 *   -> { hits: [{ kind: 'pur', key: 'bergbau', t: 'bergbau' }, { kind: 'crew', key: 'solo', t: 'solo' }], words: [] }
 * @param {string} q
 * @param {{ pur?: {k:string,w:string[]}[], grp?: {k:string,w:string[]}[], size?: {k:string,w:string[]}[], crew?: {k:string,w:string[]}[], maker?: {k:string,w:string[]}[], nick?: Record<string,string> }} vocab
 * @returns {{ hits: { kind: string, key: string|number, t: string }[], words: string[] }}
 */
export function parseQuery(q, vocab) {
  return erkenne(q, vocab, ['grp', 'pur', 'size', 'crew', 'maker'], [FRACHT, PREIS]);
}

/** „100 scu“, „ab 32 scu“, „>500scu“: Laderaum mindestens so gross. */
const FRACHT = {
  kind: 'cargo',
  re: /(?:\s(?:ab|uber|ueber|mind|mindestens|min|over|from|at least)\s*|\s|>=?)\s*(\d+(?:[.,]\d+)?)\s*(k|tsd)?\s*\+?\s*scu(?=\s)/g,
  key: (n, u) => menge(n, u),
};
// „unter 3“ ohne Einheit meint Millionen: kein Schiff kostet unter 1000 aUEC.
const PREIS = preisMuster((n) => (Number(n) < 1000 ? 'm' : ''));

/**
 * Ein Schiff, wie die Suche es liest: Name und Hersteller als gefaltete
 * Woerter (Bindestrich-Teile einzeln dazu, „f7c-m“ trifft „f7c“), data-q als
 * Rollenwoerter beider Sprachen.
 *   findWords('F7C-M Super Hornet', 'Anvil Aerospace', 'jager schwerer')
 *   -> { name: ['f7c-m', 'super', 'hornet', 'f7c', 'm'], makerW: ['anvil', 'aerospace'], tags: ['jager', 'schwerer'], full: 'f7c-m super hornet anvil aerospace' }
 * @param {string} name @param {string} maker @param {string} tags
 */
export function findWords(name, maker, tags) {
  const raw = fold(name).split(' ').filter(Boolean);
  return {
    name: [...new Set([...raw, ...raw.flatMap((w) => w.split(/[-/.]/))])].filter(Boolean),
    makerW: fold(maker).split(' ').filter(Boolean),
    tags: String(tags ?? '').split(' ').filter(Boolean),
    full: fold(`${name} ${maker}`),
  };
}

/**
 * Eine Dock-Karte als Eintrag der Suche: aus ihren Attributen (data-mk,
 * data-q, data-p, data-g, data-sz), dem Namen und den Kennwerten. Dieselbe
 * Abbildung liest verify-hangar [19] aus dem gebauten dist/.
 * @param {{ id: string, name: string, mk?: string, q?: string, p?: string, g?: string, sz?: string }} a
 * @param {Record<string, number|null>} stat
 * @returns {FindShip}
 */
export function findShip(a, stat) {
  const words = (v) => (v ? v.split(' ') : []);
  return { id: a.id, ...findWords(a.name, a.mk ?? '', a.q ?? ''), maker: a.mk ?? '', pur: words(a.p), grp: words(a.g), size: a.sz ?? '', stat };
}

/**
 * Trifft ein Wort ein Schiff, und wie gut? Name vor Hersteller vor Rolle;
 * ganzes Wort vor Wortanfang vor Teilstueck vor Tippfehler. 0 = nein.
 * Tippfehler zaehlen nur mit typos (dockSearch fragt erst ohne).
 *   wordScore('cutlass', findWords('Cutlass Black', 'Drake Interplanetary', ''), false) === 100
 * @param {string} w @param {{ name: string[], makerW: string[], tags: string[], full: string }} ship @param {boolean} [typos]
 */
export function wordScore(w, ship, typos = true) {
  return wortWert(w, [[ship.name, 100, 80, 35], [ship.makerW, 60, 45, 20], [ship.tags, 40, 30, 15]], ship.full, typos);
}

/**
 * Die Treffer des Docks mit ihrer Guete (Id -> Punkte, nur Treffer). Die
 * Filter aus Kacheln und Pillen grenzen hart ein. Treffer der Suche einer Art
 * gelten als „oder“ („klein mittel“), verschiedene Arten als „und“; ein
 * erkanntes Wort zaehlt auch, wenn es im Namen steht („expedition“ findet die
 * Pisces Expedition, auch wenn sie keine Expeditionsrolle hat). Jedes freie
 * Wort muss treffen; Tippfehler zaehlen nur fuer ein Wort, das ohne sie gar
 * nichts traefe (sonst faende „mole“ auch die Mule).
 * @param {ReadonlyArray<FindShip>} ships
 * @param {FindSpec} f
 * @param {Readonly<Record<string, { min: number, max: number|null }>>} crew  Stufen der Crew je Schluessel
 * @returns {Map<string, number>}
 *
 * @typedef {{ id: string, name: string[], makerW: string[], tags: string[], full: string, maker: string,
 *   pur: readonly string[], grp: readonly string[], size: string, stat: Record<string, number|null> }} FindShip
 * @typedef {{ pur?: string, grp?: string, size?: readonly string[], crew?: string, cargo?: number, price?: number,
 *   maker?: string, only?: ReadonlySet<string>|null, hits?: ReturnType<typeof parseQuery>['hits'], words?: readonly string[] }} FindSpec
 */
export function dockSearch(ships, f, crew) {
  const inCrew = (s, k) => {
    const c = crew[k];
    const n = s.stat.crew;
    return !!c && n != null && n >= c.min && (c.max == null || n <= c.max);
  };
  const cargoOk = (s, n) => s.stat.cargo != null && s.stat.cargo >= n;
  const priceOk = (s, n) => s.stat.price != null && s.stat.price <= n;
  const fits = (s, h) => (h.kind === 'pur' ? s.pur.includes(h.key) : h.kind === 'grp' ? s.grp.includes(h.key)
    : h.kind === 'size' ? s.size === h.key : h.kind === 'crew' ? inCrew(s, h.key) : h.kind === 'maker' ? s.maker === h.key
      : h.kind === 'cargo' ? cargoOk(s, h.key) : h.kind === 'price' ? priceOk(s, h.key) : false);
  const named = (s, h) => h.kind !== 'cargo' && h.kind !== 'price' && h.t.split(' ').every((x) => s.name.includes(x));
  const kinds = new Map();
  for (const h of f.hits ?? []) kinds.set(h.kind, [...(kinds.get(h.kind) ?? []), h]);
  const base = [];
  for (const s of ships) {
    if ((f.pur && !s.pur.includes(f.pur)) || (f.grp && !s.grp.includes(f.grp)) || (f.size?.length && !f.size.includes(s.size))
      || (f.crew && !inCrew(s, f.crew)) || (f.cargo && !cargoOk(s, f.cargo)) || (f.price && !priceOk(s, f.price))
      || (f.maker && s.maker !== f.maker) || (f.only && !f.only.has(s.id))) continue;
    let score = 0;
    let ok = true;
    for (const group of kinds.values()) {
      const v = Math.max(...group.map((h) => (named(s, h) ? 100 : fits(s, h) ? 10 : 0)));
      if (!v) { ok = false; break; }
      score += v;
    }
    if (ok) base.push([s, score]);
  }
  const per = (f.words ?? []).map((w) => {
    const exact = base.map(([s]) => wordScore(w, s, false));
    return exact.some(Boolean) ? exact : base.map(([s]) => wordScore(w, s, true));
  });
  const out = new Map();
  base.forEach(([s, score], i) => {
    let sum = score;
    for (const m of per) {
      if (!m[i]) return;
      sum += m[i];
    }
    out.set(s.id, sum);
  });
  return out;
}

// Waechter gegen die Neu-Lade-Schleife der Buehne (Krisz, 12.11.2026: „Auf
// dem Handy laedt es die ganze Zeit neu“). Die Halle kann ein Geraet
// ueberfordern: Der Browser nimmt der Seite dann den Zeichenkontext oder
// beendet sie und laedt sie neu, und der naechste Lauf endet genauso. Bis
// dahin lud die Seite nach jedem verlorenen Kontext von selbst neu, in
// derselben Stufe.
//
// Ein Abbruch ist: der Zeichenkontext geht verloren, oder die Seite startet,
// waehrend ihr voriger Lauf in dieser Registerkarte noch als offen vermerkt
// ist (sie wurde weder verlassen noch in den Hintergrund gelegt). Der erste
// Abbruch wird nur vermerkt, er kann Zufall sein (Treiber zurueckgesetzt,
// Browser abgestuerzt). Der zweite binnen WAECHTER.zweimal senkt den Deckel
// eine Stufe unter die, die lief; jeder weitere in der Frist wieder eine.
// Unter 'niedrig' steht 'aus': die Seite startet die Buehne nicht mehr und
// bietet einen Knopf an. So endet jede Schleife nach hoechstens vier
// Laeufen. Der Deckel gilt WAECHTER.deckel lang auf diesem Geraet; wer im
// Grafik-Schalter eine Stufe waehlt, hebt ihn auf.
//
// Wird die Halle spuerbar leichter, WAECHTER.v erhoehen: alte Deckel
// verfallen dann sofort.
//
// Seit 13.11.2026 (Krisz: „Das Handy versucht es immer noch die ganze Zeit
// zu laden und iwann kommt die Meldung“), v 2:
// - Am Telefon senkt schon der erste Abbruch (sofort). Dort beendet der
//   Browser eine Seite im Vordergrund so gut wie nur aus Speichernot, und
//   jeder Lauf, der nur zaehlt, ist eine halbe Minute Warten fuer nichts.
//   Eine Schleife endet dort nach hoechstens drei Laeufen.
// - Der Stand fuehrt eine Spur der letzten Abbrueche: Stufe, wie weit der
//   Lauf war (WAECHTER.phasen) und was abbrach (WAECHTER.arten: die Seite
//   wurde beendet oder der Zeichenkontext ging verloren). Die Meldung zeigt
//   sie als Zeile (waechterVerlauf). Vom Telefon kommt sonst nichts zurueck,
//   keine Konsole, kein Protokoll, und ohne sie laesst sich von aussen nicht
//   sagen, ob das Laden oder das Stehen das Geraet ueberfordert.
//
// Seit 14.11.2026 (Krisz nach v 2: „Ne immer noch Dauer Neulade Loop“), v 3:
// - Der Vermerk „Lauf offen“ lag nur im Speicher der Registerkarte. Baut der
//   Browser sie nach dem Ende der Seite neu auf, statt sie nur neu zu laden,
//   ist der Vermerk weg, kein Abbruch wird gezaehlt, und die Schleife laeuft
//   ohne Ende (nachgestellt: 7 Laeufe in 55 s, alle in der hohen Stufe). Der
//   Vermerk steht am Telefon deshalb zusaetzlich im Speicher des Geraets, je
//   Lauf einer (waechterLaeufe); ob ein dort vermerkter Lauf in einer anderen
//   Registerkarte noch lebt, sagt der Kanal. Am PC bleibt es beim Vermerk
//   der Registerkarte: Dort stehen Fenster nebeneinander, und eines, das
//   gerade laedt, antwortet dem Kanal nicht in der Frist.
// - Am Telefon zaehlt ausserdem jeder Start der Buehne (waechterAnlauf): Wer
//   dort startet und WAECHTER.anlauf.zahl Starts vor sich findet, von denen
//   keiner WAECHTER.anlauf.ruhe lang stand, zaehlt einen Abbruch, auch wenn
//   kein Vermerk ueberlebt hat (Art 'start'). Das ist der Gurt zum
//   Hosentraeger: Er haengt an keinem Ereignis und an keinem Speicher der
//   Registerkarte. Wer die Seite von sich aus verlaesst (pagehide) oder in
//   den Hintergrund legt, nimmt seinen Start wieder heraus, und ein Start,
//   dessen Lauf in einer anderen Registerkarte nachweislich lebt, zaehlt
//   nicht: Sonst bekaeme die leichte Buehne, wer drei Hangarseiten
//   nacheinander in neuen Registerkarten oeffnet (nachgestellt beim Review
//   zu PR 363).
// - Ein toter Lauf gehoert dem Start, der ihn im Speicher des Geraets noch
//   vorfindet (waechterAnspruch): Starten zwei Registerkarten im selben
//   Augenblick, zaehlt ihn nur eine.
// - Am Telefon laeuft unter jedem Deckel die leichte Buehne (waechterLeicht):
//   das Schiff in der gebauten Halle statt in der echten. Gemessen im
//   Telefonformat mit der Gladius braucht die Seite mit der echten Halle beim
//   Laden rund 950 MB Arbeitsspeicher, ohne sie rund 340 MB; dreimal dieselbe
//   Halle mit kleineren Bildern zu versuchen sparte dagegen kaum etwas.
//
// Seit 14.11.2026 (Krisz waehlte „Volle Halle fuers Handy abspecken“), v 4:
// - Die volle Halle ist leichter geworden (Entpacker der Geometrie im Viewer:
//   im Telefonformat 633 statt 946 MB beim Laden, danach rund 520 statt
//   809 MB). Alte Deckel verfallen, jedes Telefon versucht die volle Halle
//   einmal neu.
// - Die Zeile der leichten Ansicht zeigt schmal darunter die letzten
//   Abbrueche und das Geraet, wie die Meldung (spurZeilen): Ein Bildschirmfoto
//   der leichten Ansicht sagt dann, in welcher Phase die volle Halle abbrach.
//
// Seit 15.11.2026 (Krisz' Bild der leichten Ansicht nach v 4: „Hoch, nach dem
// Laden, Grafik verloren“ auf dem iPhone 12), v 5:
// - Die volle Halle haelt am Telefon weniger Grafikspeicher (Texturen aus den
//   kleinen komprimierten Zwillingen, KTX_TEL im Viewer: im Telefonformat
//   82 statt 198 MB). Alte Deckel verfallen, jedes Telefon versucht die volle
//   Halle einmal neu.
// - Geht der Zeichenkontext verloren, lebt die Seite noch und kann mehr
//   sagen als bei ihrem Ende: Die Spur fuehrt dann, wie viele Sekunden die
//   Phase schon lief (d) und woher die Bilder kamen (b, WAECHTER.bilder;
//   bilder() des Viewers). Im Bild der leichten Ansicht steht dann, ob die
//   Halle sofort oder erst spaeter verloren ging und ob die Zwillinge liefen.
export const WAECHTER = { v: 5, stufen: ['niedrig', 'mittel', 'hoch'], zweimal: 30 * 60e3, frisch: 30 * 60e3, puls: 5 * 60e3, deckel: 30 * 864e5, spur: 6, phasen: ['laden', 'bauen', 'steht'], arten: ['seite', 'kontext', 'start'], bilder: ['komprimiert', 'gemischt', 'webp'], anlauf: { zahl: 2, frist: 10 * 60e3, ruhe: 45e3 }, laeufe: 8 };
const DECKEL = ['aus', ...WAECHTER.stufen];
const istZeit = (t, now, frist) => Number.isFinite(t) && t <= now && now - t < frist;
const eins = (liste, x) => (liste.includes(x) ? x : null);
// Ein Eintrag der Spur: t wann, s Stufe, p Phase, w was abbrach; Unbekanntes
// wird null. Dazu, nur wenn bekannt (verlorener Zeichenkontext): d Sekunden,
// die die Phase schon lief (ganze Zahl bis zu einem Tag), b woher die Bilder
// kamen (WAECHTER.bilder).
const spurDauer = (d) => Number.isInteger(d) && d >= 0 && d <= 86400;
const spurEintrag = (e, now) => (e && typeof e === 'object' && istZeit(e.t, now, WAECHTER.deckel)
  ? { t: e.t, s: eins(WAECHTER.stufen, e.s), p: eins(WAECHTER.phasen, e.p), w: eins(WAECHTER.arten, e.w), ...(spurDauer(e.d) ? { d: e.d } : null), ...(eins(WAECHTER.bilder, e.b) ? { b: e.b } : null) }
  : null);
const spurVon = (liste, now) => (Array.isArray(liste) ? liste : []).map((e) => spurEintrag(e, now)).filter(Boolean).slice(-WAECHTER.spur);

/**
 * Gemerkter Stand aus dem Speicher des Geraets, Abgelaufenes und Kaputtes
 * faellt weg. ab: Zeit des letzten Abbruchs in der Frist oder null; deckel:
 * 'mittel' | 'niedrig' | 'aus' oder null, seit: seit wann; spur: die letzten
 * Abbrueche (sie lebt mit dem Stand: ohne Abbruch in der Frist und ohne
 * Deckel ist sie leer).
 * @param {string|null} raw
 * @param {number} now
 */
export function waechterStand(raw, now) {
  const leer = { ab: null, deckel: null, seit: 0, spur: [] };
  let o = null;
  try { o = JSON.parse(raw ?? 'null'); } catch { return leer; }
  if (!o || typeof o !== 'object' || o.v !== WAECHTER.v) return leer;
  const deckel = DECKEL.indexOf(o.deckel) >= 0 && o.deckel !== 'hoch' && istZeit(o.seit, now, WAECHTER.deckel);
  const ab = istZeit(o.ab, now, WAECHTER.zweimal) ? o.ab : null;
  return { ab, deckel: deckel ? o.deckel : null, seit: deckel ? o.seit : 0, spur: ab !== null || deckel ? spurVon(o.spur, now) : [] };
}

/**
 * Stand nach einem Abbruch. stufe: in welcher Stufe der abgebrochene Lauf
 * geladen hatte; null, wenn er abbrach, bevor sie feststand (dann gilt der
 * Deckel, ohne Deckel die hoechste). was.sofort: schon der erste Abbruch
 * senkt (Telefon); was.phase und was.wie gehen in die Spur, ebenso
 * was.dauer (Sekunden in der Phase) und was.bilder (WAECHTER.bilder), wenn
 * die Seite sie kennt.
 * @param {{ ab: number|null, deckel: string|null, seit: number, spur?: object[] }} stand
 * @param {number} now
 * @param {string|null} stufe
 * @param {{ sofort?: boolean, phase?: string|null, wie?: string|null, dauer?: number|null, bilder?: string|null }} [was]
 */
export function waechterAbbruch(stand, now, stufe, { sofort = false, phase = null, wie = null, dauer = null, bilder = null } = {}) {
  const spur = [...spurVon(stand.spur, now), spurEintrag({ t: now, s: stufe, p: phase, w: wie, d: dauer, b: bilder }, now)].slice(-WAECHTER.spur);
  if (stand.ab === null && !sofort) return { ...stand, ab: now, spur };
  const lief = WAECHTER.stufen.includes(stufe) ? stufe : stand.deckel && stand.deckel !== 'aus' ? stand.deckel : 'hoch';
  const tiefer = DECKEL[Math.max(0, DECKEL.indexOf(lief) - 1)];
  // nie nach oben: ein Deckel unter der gelaufenen Stufe bleibt
  const deckel = stand.deckel && DECKEL.indexOf(stand.deckel) < DECKEL.indexOf(tiefer) ? stand.deckel : tiefer;
  return { ab: now, deckel, seit: now, spur };
}

/** @param {{ ab: number|null, deckel: string|null, seit: number, spur?: object[] }} stand */
export const waechterText = (stand) => JSON.stringify({ v: WAECHTER.v, ab: stand.ab, deckel: stand.deckel, seit: stand.seit, spur: stand.spur ?? [] });

/**
 * Die Spur als Zeilen fuer die Meldung, eine je Abbruch, aelteste zuerst:
 * „Hoch, beim Aufbau der Halle, Seite beendet“, mit Dauer und Bildern
 * „Hoch, nach dem Laden (14 s), Grafik verloren, Texturen komprimiert“.
 * wort(k) gibt das Wort der Seite zu einer Stufe, Phase, Art oder Herkunft
 * der Bilder, '' wenn sie keins hat; Unbekanntes faellt aus der Zeile, und
 * die Dauer steht nur hinter einer Phase, die ein Wort hat.
 * @param {object[]} spur
 * @param {(k: string) => string} wort
 */
export const waechterVerlauf = (spur, wort) => (spur ?? [])
  .map((e) => {
    const [stufe, phase, art, bilder] = [e.s, e.p, e.w, e.b].map((k) => (k ? wort(k) : ''));
    return [stufe, phase && spurDauer(e.d) ? `${phase} (${e.d} s)` : phase, art, bilder].filter(Boolean).join(', ');
  })
  .filter(Boolean);

/**
 * Der Vermerk „Lauf offen“ einer Registerkarte: { id, t, stufe, phase,
 * geraet } oder null, wenn keiner da ist, er kaputt ist, aelter als WAECHTER.frisch (dann
 * liegt der Lauf zu lange zurueck, um an der Halle zu haengen) oder von
 * einer anderen Fassung des Waechters stammt (v): Ein Lauf der schwereren
 * Halle von vorher darf der neuen keinen Deckel setzen, am Telefon senkt
 * schon der erste Abbruch. phase: wie weit der Lauf war, null bei einem
 * Vermerk ohne. geraet: Der Lauf steht auch im Speicher des Geraets
 * (waechterLaeufe); wem sein Abbruch dann gehoert, sagt waechterAnspruch.
 * @param {string|null} raw
 * @param {number} now
 */
export function waechterOffen(raw, now) {
  let o = null;
  try { o = JSON.parse(raw ?? 'null'); } catch { return null; }
  if (!o || typeof o !== 'object' || o.v !== WAECHTER.v || typeof o.id !== 'string' || !o.id || !istZeit(o.t, now, WAECHTER.frisch)) return null;
  return { id: o.id, t: o.t, stufe: eins(WAECHTER.stufen, o.stufe), phase: eins(WAECHTER.phasen, o.phase), geraet: o.g === 1 };
}

/**
 * Die offenen Laeufe dieses Geraets aus seinem Speicher, aelteste zuerst:
 * [{ id, t, stufe, phase }]. Dieselben Regeln wie beim Vermerk der
 * Registerkarte (waechterOffen): Kaputtes, Altes und andere Fassungen fallen
 * weg; hoechstens WAECHTER.laeufe bleiben.
 * @param {string|null} raw
 * @param {number} now
 */
export function waechterLaeufe(raw, now) {
  let o = null;
  try { o = JSON.parse(raw ?? 'null'); } catch { return []; }
  if (!o || typeof o !== 'object' || o.v !== WAECHTER.v || !o.l || typeof o.l !== 'object' || Array.isArray(o.l)) return [];
  return Object.entries(o.l)
    .filter(([id, e]) => id && e && typeof e === 'object' && istZeit(e.t, now, WAECHTER.frisch))
    .map(([id, e]) => ({ id, t: e.t, stufe: eins(WAECHTER.stufen, e.s), phase: eins(WAECHTER.phasen, e.p) }))
    .sort((a, b) => a.t - b.t)
    .slice(-WAECHTER.laeufe);
}

/** @param {{ id: string, t: number, stufe: string|null, phase: string|null }[]} laeufe */
export const waechterLaeufeText = (laeufe) => JSON.stringify({ v: WAECHTER.v, l: Object.fromEntries(laeufe.map((e) => [e.id, { t: e.t, s: e.stufe, p: e.phase }])) });

/**
 * Die Starts der Buehne an diesem Telefon, die weder standen noch verlassen
 * wurden: [{ id, t }] in der Frist WAECHTER.anlauf.frist, aelteste zuerst.
 * id: die Kennung des Laufs, an ihr fragt ein spaeterer Start, ob er noch
 * lebt.
 * @param {string|null} raw
 * @param {number} now
 */
export function waechterAnlauf(raw, now) {
  let o = null;
  try { o = JSON.parse(raw ?? 'null'); } catch { return []; }
  if (!o || typeof o !== 'object' || o.v !== WAECHTER.v || !Array.isArray(o.s)) return [];
  return o.s
    .filter((e) => Array.isArray(e) && typeof e[0] === 'string' && e[0] && istZeit(e[1], now, WAECHTER.anlauf.frist))
    .map(([id, t]) => ({ id, t }))
    .sort((a, b) => a.t - b.t)
    .slice(-WAECHTER.laeufe);
}

/** @param {{ id: string, t: number }[]} starts */
export const waechterAnlaufText = (starts) => JSON.stringify({ v: WAECHTER.v, s: starts.map((e) => [e.id, e.t]) });

/**
 * Welche toten Laeufe dieser Start zaehlen darf. Ein Lauf aus dem Speicher
 * des Geraets gehoert dem Start, der ihn dort noch vorfindet: Starten zwei
 * Registerkarten im selben Augenblick, lesen beide denselben toten Lauf, und
 * nur die erste nimmt ihn heraus. Der Vermerk der eigenen Registerkarte
 * zaehlt ohne den Speicher des Geraets immer; stand sein Lauf auch dort
 * (offen.geraet) und ist dort weg, hat ihn ein anderer Start schon gezaehlt.
 * tot: die vermerkten Laeufe, die nicht mehr leben; offen: der Vermerk der
 * eigenen Registerkarte oder null; imGeraet: was jetzt im Speicher des
 * Geraets steht, null, wenn dort nichts vermerkt wird (kein Kanal).
 * @param {{ tot?: { id: string }[], offen?: { id: string, geraet?: boolean }|null, imGeraet?: { id: string }[]|null }} was
 */
export function waechterAnspruch({ tot = [], offen = null, imGeraet = null } = {}) {
  const da = new Set((imGeraet ?? []).map((e) => e.id));
  return tot.filter((e) => da.has(e.id) || (!!offen && e.id === offen.id && (imGeraet === null || !offen.geraet)));
}

/**
 * Was ein Start zaehlt: null oder der Abbruch { stufe, phase, wie }. tot: die
 * vermerkten Laeufe, die nicht mehr leben und diesem Start gehoeren
 * (waechterAnspruch; der juengste gilt, gezaehlt wird einer); anlauf: die
 * Starts vor diesem (waechterAnlauf), sie zaehlen nur am Telefon und nur
 * ohne toten Lauf; lebt: Kennungen von Laeufen, die in einer anderen
 * Registerkarte nachweislich leben, ihre Starts zaehlen nicht.
 * @param {{ tot?: { t: number, stufe: string|null, phase: string|null }[], anlauf?: { id: string, t: number }[], lebt?: string[], telefon?: boolean }} was
 */
export function waechterBefund({ tot = [], anlauf = [], lebt = [], telefon = false } = {}) {
  if (tot.length) {
    const e = tot.reduce((a, b) => (b.t > a.t ? b : a));
    return { stufe: e.stufe ?? null, phase: e.phase ?? null, wie: 'seite' };
  }
  if (telefon && anlauf.filter((e) => !lebt.includes(e.id)).length >= WAECHTER.anlauf.zahl) return { stufe: null, phase: null, wie: 'start' };
  return null;
}

/**
 * Leichte Buehne: am Telefon unter jedem Deckel des Waechters, also nach dem
 * ersten Abbruch. Die Seite gibt dem Viewer dann weder die echte Halle noch
 * die Besatzung mit, er baut seine eigene Halle (REAL in hangar-viewer.js).
 * @param {string|null} deckel
 * @param {boolean} telefon
 */
export const waechterLeicht = (deckel, telefon) => !!telefon && WAECHTER.stufen.includes(deckel);

/**
 * Das Geraet als Zeile fuer die Meldung: Art und System aus der Kennung des
 * Browsers, dazu Bildschirm und Pixeldichte („iPhone, iOS 17.5, 390 × 844 @3“).
 * Am Bildschirm laesst sich die Baureihe ablesen, die das Telefon selbst
 * nicht verraet. '' ohne Angaben.
 * @param {string} ua
 * @param {{ w?: number, h?: number, dpr?: number }} [schirm]
 */
export function waechterGeraet(ua, { w = 0, h = 0, dpr = 0 } = {}) {
  const u = String(ua ?? '');
  const ios = /\b(iPhone|iPad|iPod)\b[^)]*?\bOS (\d+)[_.](\d+)/.exec(u);
  const android = /\bAndroid (\d+(?:\.\d+)?)/.exec(u);
  const teile = [];
  if (ios) teile.push(ios[1], `iOS ${ios[2]}.${ios[3]}`);
  else if (android) teile.push(`Android ${android[1]}`);
  if (w > 0 && h > 0) teile.push(`${Math.round(Math.min(w, h))} × ${Math.round(Math.max(w, h))}${dpr > 0 ? ` @${Math.round(dpr * 100) / 100}` : ''}`);
  return teile.join(', ');
}

/**
 * Stellvertreter der Buehne: Die Seite spricht nur mit ihm. Beim
 * Hallenwechsel wird die Buehne abgebaut und mit der anderen Halle neu
 * aufgebaut; der Stellvertreter gibt der neuen, was die Seite der alten
 * gesagt hat: ihre Horcher (on…) und die letzten Einstellungen (set…).
 * Dazwischen, ohne Buehne, merkt er sich beides nur, beantwortet Fragen mit
 * der letzten Antwort (sound, quality) und laesst alles andere fallen. Ein
 * Horcher hoert nur die Buehne, die gerade steht: Was eine abgebaute noch
 * meldet, erreicht die Seite nicht.
 * Der Ton ist die eine Einstellung, nach der die Seite auch fragt: Der Knopf
 * dreht um, was sound() nennt. Deshalb geht die gemerkte Antwort mit jedem
 * setSound mit; sonst nennte sie waehrend eines Hallenwechsels den Stand von
 * vorher, und der Ton liesse sich dort an-, aber nicht wieder ausschalten.
 * v: der Stellvertreter, auf(b): Buehne b steht, ab(): die stehende abbauen.
 */
export function buehnenHalter() {
  let cur = null;
  const horcher = new Map(), gesetzt = new Map(), antwort = new Map(), kennt = new Set();
  const nur = (b, a) => a.map((f) => (typeof f === 'function' ? (...e) => (cur === b ? f(...e) : undefined) : f));
  const ruf = (k, a) => {
    const on = /^on[A-Z]/.test(k);
    if (on) horcher.set(k, a);
    else if (/^set[A-Z]/.test(k)) gesetzt.set(k, a);
    if (k === 'setSound') antwort.set('sound', { ...antwort.get('sound'), on: !!a[0] });
    if (!cur) return antwort.get(k);
    const r = cur[k](...(on ? nur(cur, a) : a));
    if (k === 'sound' || k === 'quality') antwort.set(k, r);
    return r;
  };
  // then: ein Versprechen, das den Stellvertreter traegt, haelt ihn sonst selbst fuer eines
  const v = new Proxy({}, {
    get: (_, k) => (typeof k === 'string' && k !== 'then' && (cur ? typeof cur[k] === 'function' : kennt.has(k)) ? (...a) => ruf(k, a) : undefined),
  });
  return {
    v,
    auf(b) {
      cur = b;
      for (const k of Object.keys(b)) if (typeof b[k] === 'function') kennt.add(k);
      for (const [k, a] of horcher) b[k]?.(...nur(b, a));
      for (const [k, a] of gesetzt) b[k]?.(...a);
      return v;
    },
    ab() { const b = cur; cur = null; b?.dispose(); },
  };
}

/**
 * Lage eines Hinweises der Ersten Schritte (tipps) entlang seiner Achse: Er
 * zeigt mit der Spitze auf seinen Knopf und darf so weit rücken, wie die
 * Spitze ihn noch trifft (lo bis hi, mitte: mittig daneben wie bisher). Bis
 * 24.11.2026 stand er immer mittig und deckte bei 1600 × 900 den Anfang
 * langer Namen im Hologramm, bei 1280 × 720 den Kopf der Ausrüstung und
 * Stern, Vergleich und Link, bei 820 × 900 den Namen der Carrack
 * (Sichturteile am Stand 6e984ac8). Gewählt wird die Lage, die am wenigsten
 * Knöpfe der Seite deckt (hart), unter ihnen eine ohne Teile der Bühne
 * (weich: Name als Hologramm, Tafeln), sonst die nächste zur Mitte; was dann
 * noch darunter läge, weicht dem Hinweis (er zählt in setSafe als Knopf).
 * Flächen { l, t, r, b } in px des Fensters, luft: Abstand, der frei bleibt.
 * @returns {{ p: number, hart: number, weich: number }} hart, weich: gedeckte Fläche in px²
 */
export function hinweisPlatz({ lo, hi, mitte, rect, hart = [], weich = [], schritt = 4, luft = 8 }) {
  const deckt = (a, qs) => qs.reduce((s, q) => s + Math.max(0, Math.min(a.r, q.r + luft) - Math.max(a.l, q.l - luft)) * Math.max(0, Math.min(a.b, q.b + luft) - Math.max(a.t, q.t - luft)), 0);
  const lagen = [Math.min(hi, Math.max(lo, mitte))];
  for (let p = lo; p < hi; p += schritt) lagen.push(p);
  lagen.push(hi);
  let best = null;
  for (const p of lagen) {
    const a = rect(p), h = deckt(a, hart), w = deckt(a, weich), d = Math.abs(p - mitte);
    if (!best || h < best.hart || (h === best.hart && ((w === 0) > (best.weich === 0) || ((w === 0) === (best.weich === 0) && d < best.d)))) best = { p, hart: h, weich: w, d };
  }
  return { p: best.p, hart: best.hart, weich: best.weich };
}

/** Verdrahtet die Seite; einmal aufgerufen vom Inline-Modul in HangarPage.astro. @param {Document} doc */
export function boot(doc) {
  const $ = (id) => doc.getElementById(id);
  const main = $('main');
  const strip = $('hg-strip');
  const items = [...strip.children];
  const tablist = doc.querySelector('.hgx-tabs');
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  const host = $('hgx-panelhost');
  const title = doc.querySelector('.hg-title');
  const live = $('hgx-live');
  const bayErr = $('hgx-bayerr');
  const modelErr = $('hgx-modelerr');
  const loc = main.dataset.loc;
  const stageCfg = JSON.parse($('hg-stage').textContent);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Vorhersage, ob die Buehne Stationen in 3D und Orte haben wird (dieselben
  // Bedingungen wie im Viewer); gilt, bis sie selbst antwortet (buehneKann)
  const guess3d = () => !!(stageCfg.opts?.hall?.url && stageCfg.opts.hall.room && stageCfg.opts.holo?.module)
    && !doc.defaultView.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  const msg = (id) => doc.querySelector(`#hgx-msg [data-msg="${id}"]`).dataset;
  // Die hoefliche Live-Region (#hgx-live). Derselbe Satz zweimal hintereinander
  // aendert sonst nichts im DOM und bliebe stumm; das angehaengte geschuetzte
  // Leerzeichen macht ihn zur Aenderung.
  const say = (text) => { live.textContent = live.textContent === text ? `${text}\u00a0` : text; };

  const opts = (f) => [...doc.querySelectorAll(`.hgx-opt[data-f="${f}"]`)].map((b) => b.dataset.v);
  /** @type {StateContext} */
  const ctx = {
    ids: new Set(items.map((li) => li.dataset.id)),
    defaultShip: main.dataset.defaultShip,
    tabs: tabs.map((b) => b.dataset.tab),
    sorts: [...$('hgx-sort').options].map((o) => o.value),
    purs: new Set(opts('pur')),
    grps: new Set([...doc.querySelectorAll('#hgx-subs [data-of]')].map((b) => `${b.dataset.of}:${b.dataset.grp}`)),
    sizes: opts('size'),
    crews: new Set(opts('crew')),
    cargos: new Set(opts('cargo').map(Number)),
    prices: new Set(opts('price').map(Number)),
    makers: new Set(opts('maker')),
    // Bodenfahrzeuge stehen in der Werkhalle (StageConfig.models, Ort)
    werk: new Set(Object.keys(stageCfg.models).filter((id) => stageCfg.models[id][3] === 'werk')),
  };

  // Die Dock-Karten tragen die Zahlen fuer Flotte, Vergleich und Sortierung
  // und die Woerter der Suche; einmal gelesen, danach nur noch diese Abbildung.
  const statKeys = strip.dataset.stats.split(' ');
  const words = (v) => (v ? v.split(' ') : []);
  const dock = new Map(items.map((li) => {
    const name = li.querySelector('.hg-card__n').textContent;
    const stat = figuresOf(statKeys, li.dataset.v);
    const fp = words(li.dataset.fp).map(Number);
    const find = findShip({ ...li.dataset, name }, stat);
    return [li.dataset.id, { id: li.dataset.id, li, name, fam: words(li.dataset.fam), stat, find, fp: fp.length === 2 ? { w: fp[0], l: fp[1] } : null }];
  }));
  const pool = [...dock.values()].map((s) => s.find);

  // Leistungsstufe von Hand: ?grafik=hoch|mittel|niedrig (auto = Automatik)
  // oder die gemerkte Wahl aus dem Grafik-Schalter der Buehne
  const GRAFIK_KEY = 'hg-grafik';
  function grafikWahl() {
    const q = new URLSearchParams(location.search).get('grafik');
    if (q) return q === 'auto' ? null : q;
    try { return localStorage.getItem(GRAFIK_KEY); } catch { return null; }
  }
  // Jetzt lesen: writeUrl() schreibt die Adresse aus dem Zustand neu,
  // ohne ?grafik=
  const GRAFIK = grafikWahl();
  // Feldboden zum Vergleich: ?boden=beton, ?boden=asphalt oder ?boden=lack
  // statt des gewaehlten (WORK_PAD im Viewer). Anders als ?grafik= bleibt
  // er in der Adresse (urlOf), damit Neuladen und Kopieren ihn behalten.
  const BODEN = new URLSearchParams(location.search).get('boden');
  // Bilder zum Vergleich: ?bilder=webp laedt jede Textur aus dem WebP statt
  // aus ihrem komprimierten Zwilling (ktxTwin im Viewer). Wie ?grafik= nur
  // fuer diesen Aufruf, writeUrl() schreibt es nicht zurueck.
  const BILDER = new URLSearchParams(location.search).get('bilder');
  let state = parseState(location.search, location.hash, ctx);
  // Einstieg am Bildschirm (startAmSchirm): Der erste Besuch einer Sitzung
  // beginnt im Leitstand. Die Sitzung ist die der Registerkarte, wie bei der
  // Anmeldung am Terminal (hg-term-an); gemerkt wird der Besuch, nicht der
  // Ort, ein Neuladen folgt also der Adresse. Nur wo die Halle voraussichtlich
  // einen Leitstand hat (guess3d): Am Telefon stuende die Seite sonst erst
  // ohne Werkstatt da und fiele dann zurueck. Sagt die Buehne spaeter, dass
  // sie keinen hat, faellt der Zustand aufs Feld wie bei einem ?ort=leit aus
  // der Adresse (buehneKann, noStage).
  const BESUCH_KEY = 'hg-besuch';
  let ersterBesuch = false;
  try {
    ersterBesuch = sessionStorage.getItem(BESUCH_KEY) === null;
    sessionStorage.setItem(BESUCH_KEY, '1');
  } catch { ersterBesuch = false; /* ohne Speicher beginnt die Halle auf dem Feld */ }
  if (startAmSchirm(location.search, location.hash, ersterBesuch) && guess3d()) state = normalize({ ...state, ort: 'leit' }, ctx);
  // startSitz: Beginnt der Aufruf im Leitstand (Einstieg, oder die Adresse
  // nennt ihn: ein Neuladen dort, ein Link mit ?ort=leit), sitzt die Kamera
  // mit dem ersten Bild vor dem Bildschirm, statt vom Feld hinaufzufahren
  // (applyOrt): Der Startpunkt ist eine Wahl beim Ankommen, keine Fahrt von
  // selbst. Gilt nur fuer diesen einen Wunsch: Wer vorher woandershin will,
  // faehrt danach wie nach jedem Klick (commit).
  let startSitz = state.ort === 'leit';

  // Auf- und Zuklappen des Docks. Gemerkt wird nur der Klick auf den Schalter
  // (das Inline-Skript in HangarPage.astro liest ihn vor dem ersten Bild). Ein
  // Filter klappt es ohne Merken auf: zugeklappt lenkte er die Pfeiltasten
  // und den Zufall, ohne dass man ihn sieht.
  const DOCK_KEY = 'hg-dock';
  const dockTog = $('hgx-docktog');
  const narrowed = () => !!(state.q || state.pur || state.size.length || state.crew || state.cargo || state.price || state.maker);
  const filtered = () => narrowed() || state.fleetOnly;
  function setDock(open, remember) {
    const was = main.dataset.dock !== 'closed';
    main.dataset.dock = open ? 'open' : 'closed';
    dockTog.setAttribute('aria-expanded', String(open));
    if (!open && was) hideQv();
    if (!remember) return;
    try {
      if (open) localStorage.setItem(DOCK_KEY, 'open');
      else localStorage.removeItem(DOCK_KEY);
    } catch { /* ohne Speicher gilt die Wahl bis zum Neuladen */ }
  }
  // Aufgeklappt mit Maus oder Tastatur geht der Fokus gleich ins Suchfeld,
  // Tippen filtert (UX-Prüfung P83). Am Handy nicht: Dort schöbe sich die
  // Tastatur über die Liste, bevor man sie gesehen hat.
  const feinZeiger = window.matchMedia('(pointer: fine)');
  dockTog.addEventListener('click', () => {
    const auf = main.dataset.dock === 'closed';
    setDock(auf, true);
    if (auf && feinZeiger.matches) $('hg-q').focus({ preventScroll: true });
  });
  // Schmal: Der Knopf unter dem Namen führt zur Schiffsauswahl am Seitenende
  // und klappt sie auf (UX-Prüfung P22). Ohne Skript springt der Link hin.
  $('hgx-wahl')?.addEventListener('click', (e) => {
    e.preventDefault();
    setDock(true, true);
    // unter die Kopfleiste der Seite, die am Handy oben stehen bleibt
    const kopf = Math.max(0, $('topbar')?.getBoundingClientRect().bottom ?? 0);
    window.scrollTo({ top: $('hgx-dock').getBoundingClientRect().top + window.scrollY - kopf - 8, behavior: reduce ? 'auto' : 'smooth' });
  });

  // Markiert den Verlaufseintrag, den das Oeffnen des Vergleichs anlegt:
  // Schliessen geht dorthin zurueck, statt einen zweiten Eintrag zu stapeln.
  const CMP_ENTRY = 'hgx-cmp';
  // Nur ein Eintrag, den DIESES Dokument anlegte, wird per back() verlassen:
  // nach einem Neuladen gehoert der Eintrag davor zum alten Dokument, back()
  // laedt dann neu und verwirft, was im Dialog geaendert wurde.
  let pushedHere = false;
  const urlOf = (s) => {
    const q = serializeState(s, ctx);
    return `${location.pathname}${BODEN ? `${q ? `${q}&` : '?'}boden=${encodeURIComponent(BODEN)}` : q}`;
  };

  // Die Adresse folgt dem Zustand, so gut es geht: WebKit wirft nach 100
  // replaceState-Aufrufen in 10 s. Die Seite steht dann trotzdem richtig, nur
  // die Adresse hinkt nach. Tippen in der Suche schreibt sie erst nach einer Pause.
  const URL_PAUSE_MS = 400;
  let urlTimer = 0;
  function writeUrl(push = false) {
    clearTimeout(urlTimer);
    const url = urlOf(state);
    try {
      if (push) {
        history.pushState(CMP_ENTRY, '', url);
        pushedHere = true;
      } else if (url !== `${location.pathname}${location.search}${location.hash}`) history.replaceState(history.state, '', url);
    } catch { /* siehe oben */ }
  }

  /**
   * Zustand aendern. push legt einen Verlaufseintrag an; das tut nur das
   * Oeffnen des Vergleichs, damit Zurueck ihn schliesst.
   * @param {Partial<HangarState>} patch @param {boolean} [push]
   */
  function setState(patch, push = false) {
    // Ein Layout gehoert zu seinem Schiff: wer das Schiff wechselt, beginnt dort mit der Serie.
    if (patch.ship && patch.ship !== state.ship && !('lo' in patch)) patch = { ...patch, lo: null };
    // Wer im Leitstand ein anderes Schiff waehlt, will es sehen: zurueck aufs Feld
    if (patch.ship && patch.ship !== state.ship && !('ort' in patch)) patch = { ...patch, ort: 'halle' };
    commit(normalize({ ...state, ...patch }, ctx), push ? 'push' : 'replace');
  }
  /**
   * Der einzige Schreiber des Zustands: erst zeichnen, dann die Adresse. Ein
   * Wurf beim Schreiben der Adresse laesst so keinen Zustand ohne Bild zurueck.
   * 'keep' laesst die Adresse, wie sie ist (popstate hat sie schon gesetzt).
   * @param {HangarState} next @param {'push'|'replace'|'keep'} how
   */
  function commit(next, how) {
    const prev = state;
    state = next;
    // der Einstieg ohne Fahrt gilt nur, solange niemand etwas anderes gewaehlt hat
    if (state.ort !== 'leit') startSitz = false;
    render(prev);
    if (how === 'keep') return;
    if (how === 'replace' && prev.q !== state.q) {
      clearTimeout(urlTimer);
      urlTimer = setTimeout(writeUrl, URL_PAUSE_MS);
    } else writeUrl(how === 'push');
  }

  function render(prev) {
    // Das Schild an der Muendung des Tunnels (onZufahrt) gilt dem Zeiger ueber
    // dieser Buehne: Ein anderes Schiff oder ein anderer Ort, auch per Taste,
    // nimmt es mit, bevor die Buehne es selbst zuruecknehmen koennte. Den
    // Umbau auf eine andere Halle (umbauen) loest nur ein anderes Schiff aus;
    // die alte Buehne misst unter dem stehenden Zeiger bis zu ihrem Abbau
    // weiter nach, darf das Schild aber nur zuruecknehmen: onZufahrt fragt
    // umbau, und das gilt ueber alle Durchgaenge bis zur neuen Buehne.
    if (prev.ship !== state.ship || prev.ort !== state.ort) zufahrtWeg();
    if (prev.ship !== state.ship) {
      syncFleetBtn();
      showShip(state.ship);
    } else {
      if (prev.tab !== state.tab) applyTab();
      if (prev.tab !== state.tab || prev.hp !== state.hp) applyHp();
    }
    if (prev.fleetOnly !== state.fleetOnly) paintFleetFilter();
    const finding = ['q', 'pur', 'grp', 'crew', 'cargo', 'price', 'maker', 'fleetOnly'].some((k) => prev[k] !== state[k]) || prev.size.join() !== state.size.join();
    if (finding) {
      applyDock();
      if (filtered()) setDock(true, false);
      // Neue Treffer beginnen oben.
      rail.scrollTop = 0;
    } else if (prev.sort !== state.sort) applySort();
    if (prev.ship !== state.ship && !finding) paintRandom();
    const cmpChanged = prev.cmp.join() !== state.cmp.join();
    if (prev.ship !== state.ship) rememberPlace();
    if (prev.lo !== state.lo || prev.ship !== state.ship || prev.tab !== state.tab || prev.hp !== state.hp || prev.station !== state.station || prev.flat !== state.flat || prev.ort !== state.ort) paintStation();
    else if (cmpChanged) paintHolo();
    // Bei einem Wechsel des Schiffs holt die Buehne die Kamera selbst zurueck (viewer.show)
    if (prev.ort !== state.ort && prev.ship === state.ship) applyOrt();
    if (cmpChanged || prev.ship !== state.ship) paintTray();
    if (prev.view !== state.view || (cmpChanged && state.view === 'compare')) paintView();
  }

  // Die Bucht ist eine Momentaufnahme; eingesetzt wird immer eine Kopie,
  // weil die eingesetzte Region danach Zustand traegt (offene Zeilen).
  const REGIONS = ['head', 'panel', 'marks'];
  const regionNow = (name) => doc.querySelector(`[data-bay="${name}"]`);
  const cache = new Map();
  const CACHE_MAX = 16;

  function regionsOf(root, id) {
    const out = {};
    for (const name of REGIONS) {
      const el = root.querySelector(`[data-bay="${name}"]`);
      if (!el || el.dataset.id !== id) throw new Error(`Bucht ${id}: Region ${name} fehlt`);
      out[name] = el;
    }
    return out;
  }

  function loadBay(id) {
    const hit = cache.get(id);
    if (hit) {
      cache.delete(id);
      cache.set(id, hit);
      return hit;
    }
    const p = fetch(`${main.dataset.bayBase}${encodeURIComponent(id)}.html`, { credentials: 'same-origin' })
      .then((r) => {
        // Auf staging leitet das Testpilot-Tor auf seine eigene Seite um.
        if (!r.ok || r.redirected) throw new Error(`Bucht ${id}: HTTP ${r.status}${r.redirected ? ' nach Umleitung' : ''}`);
        return r.text();
      })
      .then((html) => {
        const d = new DOMParser().parseFromString(html, 'text/html');
        if (d.querySelector('main[data-bay-id]')?.dataset.bayId !== id) throw new Error(`Bucht ${id}: fremdes Dokument`);
        return regionsOf(d, id);
      });
    p.catch(() => { if (cache.get(id) === p) cache.delete(id); });
    cache.set(id, p);
    while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    return p;
  }
  cache.set(ctx.defaultShip, Promise.resolve(Object.fromEntries(REGIONS.map((n) => [n, regionNow(n).cloneNode(true)]))));

  function prefetchNeighbours(id) {
    if (navigator.connection?.saveData) return;
    const idle = window.requestIdleCallback ?? ((f) => setTimeout(f, 400));
    idle(() => {
      const ids = visibleIds();
      const i = ids.indexOf(id);
      if (i < 0) return;
      for (const d of [-1, 1]) {
        const n = ids[(i + d + ids.length) % ids.length];
        if (n !== id) loadBay(n).catch(() => {});
      }
    });
  }

  function showShip(id) {
    markCards(id);
    modelErr.hidden = true;
    meldungPlatz();
    viewerShow(id);
    showBay(id);
  }

  let selTok = 0;
  async function showBay(id) {
    const my = ++selTok;
    bayErr.hidden = true;
    // Erst nach 150 ms dimmen: ein Treffer im Cache soll nicht flackern. Der
    // Zeitgeber eines ueberholten Abrufs dimmt nichts mehr; sein finally
    // nimmt das Dimmen nicht zurueck, das gehoert dem neuen.
    const busy = setTimeout(() => { if (my === selTok) setBusy(true); }, 150);
    try {
      const regions = await loadBay(id);
      if (my !== selTok) return;
      for (const name of REGIONS) regionNow(name).replaceWith(doc.importNode(regions[name], true));
      // der neue Titel kann hoeher sein als der alte: Platz einer sichtbaren Meldung nachmessen
      meldungPlatz();
      applyTab();
      syncMarks();
      applyHp();
      title.classList.remove('is-swap');
      void title.offsetWidth;
      title.classList.add('is-swap');
      paintGr();
      viewer?.label?.(id, labelOf(id));
      say(regionNow('head').dataset.announce);
      paintHolo();
      prefetchNeighbours(id);
    } catch {
      if (my !== selTok) return;
      showBayError(id);
    } finally {
      clearTimeout(busy);
      if (my === selTok) setBusy(false);
    }
  }

  function setBusy(on) {
    host.setAttribute('aria-busy', String(on));
    title.classList.toggle('is-busy', on);
  }

  // Ohne Bucht darf die alte nicht als Daten des neuen Schiffs stehen bleiben:
  // Name und Hersteller kommen von der Dock-Karte, die Ausstattung weicht der
  // Fehlermeldung mit Wiederholen.
  function showBayError(id) {
    const card = cardOf(id);
    const head = regionNow('head');
    head.querySelector('.hg-name').textContent = card?.querySelector('span')?.textContent ?? id;
    head.querySelector('.hg-maker').textContent = card?.querySelector('small')?.textContent ?? '';
    head.querySelector('.hg-role').textContent = '';
    paintGr();
    viewer?.label?.(id, labelOf(id));
    regionNow('panel').hidden = true;
    bayErr.hidden = false;
    meldungPlatz();
  }
  // Nur die Bucht: das Modell steht, seine Einfahrt soll nicht noch einmal laufen.
  $('hgx-bayretry').addEventListener('click', () => showBay(state.ship));

  // Tabs nach dem WAI-ARIA-Muster: Pfeile, Pos1 und Ende wechseln, nur der
  // gewaehlte Tab steht in der Tab-Folge.
  function applyTab() {
    for (const b of tabs) {
      const on = b.dataset.tab === state.tab;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    for (const k of ctx.tabs) {
      const panel = $(`hgx-tp-${k}`);
      if (panel) panel.hidden = k !== state.tab;
    }
    main.dataset.tabActive = state.tab;
  }
  tablist.addEventListener('click', (e) => {
    const b = e.target.closest('[role="tab"]');
    if (b) setState({ tab: b.dataset.tab, hp: null });
  });
  tablist.addEventListener('keydown', (e) => {
    const i = ctx.tabs.indexOf(state.tab), n = ctx.tabs.length;
    const to = { ArrowLeft: (i - 1 + n) % n, ArrowRight: (i + 1) % n, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setState({ tab: ctx.tabs[to], hp: null });
    tabs[to].focus();
  });

  // hp ist der Port, den die geoeffnete Zeile meint. Traegt ein Port mehrere
  // Items, oeffnen alle Zeilen, die ihn fuehren: der Hardpoint traegt sie alle.
  function applyHp() {
    // Ob die Bucht den Hardpoint kennt, sagt erst die Bucht dieses Schiffs; bis
    // sie da ist, steht noch die des vorigen.
    if (regionNow('panel').dataset.id !== state.ship) return;
    const panel = $(`hgx-tp-${state.tab}`);
    const rows = [...host.querySelectorAll('.hgx-slot')];
    const open = new Set(state.hp ? rows.filter((li) => li.closest('[role="tabpanel"]') === panel && li.dataset.ports.split(' ').includes(state.hp)) : []);
    // Die Werkstatt kennt Ports, die die Bucht nicht zeigt (eine ab Werk leere
    // Halterung wie die der Eclipse): deren Auswahl bleibt offen. Ihre Zeilen
    // baut sie erst, wenn Modul und Daten geladen sind (Neuladen, geteilter
    // Link); bis dahin bleibt hp stehen, und danach fragt sie hier noch
    // einmal (bridge.ready). Ob sie steht, sagt der Zustand wie in
    // paintStation, nicht st3d: render() fragt hier vor paintStation, und beim
    // Blaettern im Verlauf stuende in st3d noch der vorige Eintrag.
    const shopOn = state.station === 'loadout' || holoOn();
    const built = shopOn && $('hgl')?.dataset.slots === state.ship;
    const inShop = built && state.hp && [...doc.querySelectorAll('.hgl-slot[data-key]')].some((li) => `hardpoint_${li.dataset.key.split('.')[0]}` === state.hp);
    if (state.hp && !open.size && !inShop && !(shopOn && !built)) {
      setState({ hp: null });
      return;
    }
    for (const li of rows) {
      li.querySelector('.hgx-slot__btn').setAttribute('aria-expanded', String(open.has(li)));
      li.querySelector('.hgx-d').hidden = !open.has(li);
    }
    for (const el of regionNow('marks').querySelectorAll('.hgx-mk')) {
      el.classList.toggle('is-sel', !!state.hp && el.dataset.port === state.hp && el.dataset.tab === state.tab);
    }
    if (open.size) revealOpenRow();
  }
  // Ein Link oder ein Markerklick oeffnet eine Zeile, die womoeglich weit
  // unten in der Tafel steht: nur die Tafel rollt, nie die Seite.
  function revealOpenRow() {
    const li = host.querySelector('.hgx-slot__btn[aria-expanded="true"]')?.closest('.hgx-slot');
    if (!li || host.scrollHeight <= host.clientHeight) return;
    const r = li.getBoundingClientRect(), h = host.getBoundingClientRect();
    if (r.top < h.top || r.bottom > h.bottom) host.scrollTop += r.top - h.top - 8;
  }
  // Das Fokusziel einer Zeile ist ihr erster Port mit Punkt in diesem Tab.
  function portFor(li, tab = state.tab) {
    const ports = li.dataset.ports.split(' ');
    const marked = new Set([...regionNow('marks').querySelectorAll(`.hgx-mk[data-tab="${tab}"]`)].map((el) => el.dataset.port));
    return ports.find((p) => marked.has(p)) ?? ports[0];
  }
  host.addEventListener('click', (e) => {
    const btn = e.target.closest('.hgx-slot__btn');
    if (!btn) return;
    setState({ hp: btn.getAttribute('aria-expanded') === 'true' ? null : portFor(btn.closest('.hgx-slot')) });
  });

  // HTML ueber der Leinwand, im Slot der Buehne (Region marks). Sie leben erst,
  // wenn BEIDES zum gewaehlten Schiff gehoert: das Modell steht (show() genau
  // dieser Auswahl ist fertig) und die Region ist eingesetzt. Sonst saessen
  // Punkte des alten Schiffs auf dem neuen.
  let placed = null;
  let pins = null;
  const buf = [];

  function syncMarks() {
    const region = regionNow('marks');
    const live = !!viewer && placed === state.ship && region.dataset.id === state.ship;
    region.toggleAttribute('data-live', live);
    if (!live) { pins = null; return; }
    const els = [...region.querySelectorAll('.hgx-mk')];
    const pts = els.map((el) => el.dataset.p.split(' ').map(Number));
    // Die Rumpfmitte reist als letzter Punkt mit: was hinter ihr liegt, dimmt.
    const c = region.dataset.c ? region.dataset.c.split(' ').map(Number) : null;
    pins = { els, pts: c ? [...pts, c] : pts, center: !!c };
    // gleich setzen: In der Ruhe (20 s ohne Eingabe) zeichnet der Viewer kein Bild, das es täte
    placeMarks();
  }

  function placeMarks() {
    if (!pins) return;
    const out = viewer.project(pins.pts, buf);
    const c = pins.center ? out[out.length - 1] : null;
    pins.els.forEach((el, i) => {
      const o = out[i];
      if (!o) { el.style.visibility = 'hidden'; return; }
      el.style.visibility = '';
      el.style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px)`;
      el.classList.toggle('is-far', !!c && o.d > c.d);
    });
  }

  // Keine Kamerafahrt zum gewaehlten Hardpoint (Krisz, 2026-10-18: keine
  // automatische Kameradrehung): hp hebt nur seinen Marker hervor (is-sel),
  // die Kamera bewegt allein, wer sie zieht. viewer.focus() bleibt Teil der
  // Naht, die Oberflaeche ruft es nicht mehr.

  function setHot(row) {
    for (const el of regionNow('marks').querySelectorAll('.hgx-mk')) el.classList.toggle('is-hot', !!row && el.dataset.rows.split(' ').includes(row));
  }
  host.addEventListener('pointerover', (e) => setHot(e.target.closest('.hgx-slot')?.dataset.row ?? null));
  host.addEventListener('pointerleave', () => setHot(null));
  host.addEventListener('focusin', (e) => setHot(e.target.closest('.hgx-slot')?.dataset.row ?? null));
  host.addEventListener('focusout', () => setHot(null));

  doc.querySelector('[data-hg-stage]').addEventListener('click', (e) => {
    const mk = e.target.closest('.hgx-mk');
    if (mk) setState({ tab: mk.dataset.tab, hp: mk.dataset.port });
  });
  // Am Fenster, nicht am Dokument: das Menue der Leiste schliesst dort mit
  // Escape und preventDefault, und sein Escape soll den Hardpoint halten.
  // Bei offenem Vergleich gehoert Escape dem Dialog (cancel), nicht dem Hardpoint.
  doc.defaultView.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.hp && !e.defaultPrevented && !dlg.open) setState({ hp: null });
  });

  const cardOf = (id) => strip.querySelector(`.hg-card[data-id="${CSS.escape(id)}"]`);
  // Titelblock als Hologramm ueber dem Fahrzeug (hangar-viewer.js, buildHolo):
  // der Text aus der Bucht, solange sie noch laedt Name und Hersteller von
  // der Dock-Karte. Oben das Herstellerlogo (opts.logos je Kuerzel, aus
  // HangarApp.astro) statt der Seitenueberschrift (Krisz 25.10.2026: „HANGAR“
  // kann raus)
  const logoOf = (id) => stageCfg.opts?.logos?.[stageCfg.models[id]?.[2]] ?? null;
  function labelOf(id) {
    const head = regionNow('head');
    if (head?.dataset.id === id) {
      const txt = (sel) => head.querySelector(sel)?.textContent.trim() ?? '';
      return { logo: logoOf(id), maker: txt('.hg-maker'), name: txt('.hg-name'), role: txt('.hg-role'), hangar: grText(id) };
    }
    const card = cardOf(id);
    return { logo: logoOf(id), maker: card?.querySelector('small')?.textContent.trim() ?? '', name: card?.querySelector('span')?.textContent.trim() ?? id, role: '', hangar: grText(id) };
  }
  // Hangargroesse (hangar-viewer.js onHangar, 13.11.2026). Krisz: „small
  // Hangar, Medium, large und extra large einführen genau wie ingame, dann
  // haben wir auch richtige grössenreferenzen“. Die Halle rastet je Schiff auf
  // eine der vier Stufen ein, und die Buehne meldet, auf welche: Das steht als
  // letzte Zeile des Titelblocks, im Hologramm und in #hgx-gr, mit dem Feld
  // der Halle in Metern. Die Zeile folgt der Buehne, nicht der Schiffsliste:
  // Ragt ein Modell ueber das Feld seiner Stufe, steht es eine groesser, und
  // das soll sie sagen. size '': Kein Hangar fasst das Schiff (Javelin).
  // Fahrzeuge der Werkhalle bekommen keine Meldung und keine Zeile.
  const grBox = $('hgx-gr');
  const grOf = new Map();
  const grFill = (tpl, e) => tpl.replace('{w}', String(Math.round(e.w))).replace('{l}', String(Math.round(e.l))).replace('{h}', String(Math.round(e.h)));
  function grText(id) {
    const e = grOf.get(id), m = msg('gr');
    if (!e) return '';
    return e.size === '' ? m.own : m[e.size.toLowerCase()] ? `${m[e.size.toLowerCase()]} · ${grFill(m.feld, e)}` : '';
  }
  function paintGr() {
    if (!grBox) return;
    const e = grOf.get(state.ship), text = grText(state.ship);
    grBox.textContent = text;
    grBox.hidden = !text;
    grBox.title = text ? grFill(msg('gr').frei, e) : '';
  }
  function onHangar(e) {
    if (!e?.id || typeof e.size !== 'string') return;
    grOf.set(e.id, e);
    if (e.id !== state.ship) return;
    paintGr();
    viewer?.label?.(e.id, labelOf(e.id));
  }
  // In der Folge des Docks, also der Sortierung: Pfeile und Vorabruf folgen ihr.
  const visibleIds = () => [...strip.children].filter((li) => !li.hidden).map((li) => li.dataset.id);
  const visibleCards = () => [...strip.children].filter((li) => !li.hidden).map((li) => li.firstElementChild);

  function markCards(id) {
    for (const a of strip.querySelectorAll('.hg-card')) a.setAttribute('aria-current', a.dataset.id === id ? 'true' : 'false');
  }
  // Die Liste rollt in der Rolle des Docks (ab 761 px die Spalte links,
  // schmal ein Kasten unter der Tafel). Gerollt wird nur, wenn die Zeile
  // nicht ohnehin zu sehen ist, und nie unter den klebenden Kopf der Liste.
  const rail = $('hg-rail');
  function scrollToCard(id, behavior = reduce ? 'auto' : 'smooth') {
    const li = cardOf(id)?.parentElement;
    if (!li || li.hidden || !rail.clientHeight || rail.scrollHeight <= rail.clientHeight) return;
    const head = rail.querySelector('.hgx-listhead').offsetHeight;
    const top = li.offsetTop;
    const bottom = top + li.offsetHeight;
    if (top < rail.scrollTop + head) rail.scrollTo({ top: top - head - 6, behavior });
    else if (bottom > rail.scrollTop + rail.clientHeight) rail.scrollTo({ top: bottom - rail.clientHeight + 6, behavior });
  }
  function select(id, { scroll = true } = {}) {
    if (scroll) scrollToCard(id);
    hideQv();
    setState({ ship: id, hp: null });
  }
  function step(d) {
    const ids = visibleIds();
    if (!ids.length) return;
    const i = ids.indexOf(state.ship);
    select(ids[(i < 0 ? 0 : i + d + ids.length) % ids.length]);
  }

  // ---- Suche, Zweck und Filter -------------------------------------------
  const vocab = JSON.parse($('hgx-vocab').textContent);
  const crewDefs = Object.fromEntries(vocab.crew.map((c) => [c.k, c]));
  const nf = new Intl.NumberFormat(loc);
  const compact = new Intl.NumberFormat(loc, { notation: 'compact', maximumFractionDigits: 1 });
  let parsed = { q: null, hits: [], words: [] };
  const parse = () => {
    if (parsed.q !== state.q) parsed = { q: state.q, ...parseQuery(state.q, vocab) };
    return parsed;
  };
  /** Die Suche, wie der Zustand sie verlangt; over ersetzt einzelne Filter (fuer die Zahlen an Kacheln und Stufen). */
  const specOf = (over = {}) => {
    const p = parse();
    return {
      pur: state.pur, grp: state.grp ? `${state.pur}:${state.grp}` : '', size: state.size, crew: state.crew, cargo: state.cargo,
      price: state.price, maker: state.maker, only: state.fleetOnly ? fleetIds : null, hits: p.hits, words: p.words, ...over,
    };
  };
  const countOf = (over) => dockSearch(pool, specOf(over), crewDefs).size;
  let scores = new Map();

  function applyDock() {
    scores = dockSearch(pool, specOf(), crewDefs);
    for (const li of items) li.hidden = !scores.has(li.dataset.id);
    const n = scores.size;
    $('hg-count').textContent = fillMessage(msg('count'), { n }, loc);
    // Leer, weil die Flotte leer ist, sagt etwas anderes als ein zu enger Filter.
    const noFleet = state.fleetOnly && fleetSummary(fleetIds, dock).n === 0;
    $('hgx-empty-fleet').hidden = !noFleet;
    $('hg-empty').hidden = n > 0 || noFleet;
    applySort();
    paintFind();
    paintRandom();
  }

  // Die Karten wandern im DOM. Mit Suchwoertern und der Vorgabe 'name' stehen
  // die besten Treffer oben (die Option heisst dann „Beste Treffer“); nach
  // einem Kennwert sortiert traegt jede Karte ihren Wert (data-sv), damit
  // die Folge sich selbst erklaert.
  const sortSel = $('hgx-sort');
  function applySort() {
    const key = state.sort;
    const row = key === 'name' ? null : rowOf.get(key);
    let order = dockOrder(items.map((li) => dock.get(li.dataset.id)), key);
    const best = key === 'name' && !!state.q;
    if (best) {
      const at = new Map(order.map((id, i) => [id, i]));
      order = [...order].sort((a, b) => (scores.get(b) ?? -1) - (scores.get(a) ?? -1) || at.get(a) - at.get(b));
    }
    strip.append(...order.map((id) => dock.get(id).li));
    for (const s of dock.values()) {
      const v = row ? s.stat[key] : null;
      if (v == null) delete s.li.firstElementChild.dataset.sv;
      else s.li.firstElementChild.dataset.sv = figureText(v, row, loc);
    }
    const first = sortSel.options[0];
    first.textContent = best ? first.dataset.best : first.dataset.name;
  }

  const subs = $('hgx-subs');
  const subBtns = [...subs.querySelectorAll('[data-grp]')];
  const pills = [...doc.querySelectorAll('.hgx-pill')];
  const pops = [...doc.querySelectorAll('.hgx-pop')];
  const optBtns = [...doc.querySelectorAll('.hgx-opt')];
  const listTitle = $('hgx-listtitle');
  const listAll = listTitle.textContent;
  const optLabel = (f, v) => optBtns.find((b) => b.dataset.f === f && b.dataset.v === String(v))?.querySelector('span').textContent ?? String(v);
  const vocabLabel = (kind, key) => vocab[kind]?.find((e) => e.k === key)?.l ?? String(key);
  const hitLabel = (h) => {
    const m = msg('find');
    if (h.kind === 'cargo') return fillMessage({ other: m.cargo }, { n: nf.format(h.key) }, loc);
    if (h.kind === 'price') return fillMessage({ other: m.price }, { n: compact.format(h.key) }, loc);
    return vocabLabel(h.kind, h.key);
  };
  const facetValue = (f) => (f === 'size' ? state.size : state[f]);
  const facetOn = (f) => (f === 'size' ? state.size.length > 0 : !!state[f]);

  /** Nimmt einen erkannten Begriff aus der Suche, im Wortlaut des Besuchers. */
  const dropFromQuery = (t) => ohneBegriff(state.q, t);

  // Chips, Unterrollen, Pillen und Titel der Liste aus dem Zustand.
  function paintFind() {
    const m = msg('find');
    const p = parse();
    const chips = [];
    for (const h of p.hits) {
      const name = hitLabel(h);
      chips.push(el('li', {}, name, el('button', { type: 'button', class: 'hgx-x', 'data-drop': 'q', 'data-t': (h.alle ?? [h.t]).join('\n'), 'aria-label': fillMessage({ other: m.remove }, { name }, loc) }, '×')));
    }
    $('hgx-active-list').replaceChildren(...chips);
    const facets = pills.some((b) => facetOn(b.dataset.facet));
    $('hgx-active').hidden = !chips.length && !facets && !state.q;
    const ofPur = subBtns.filter((b) => b.dataset.of === state.pur);
    subs.hidden = !ofPur.length;
    if (!subs.hidden) {
      for (const b of subBtns) {
        b.hidden = !!b.dataset.of && b.dataset.of !== state.pur;
        if (b.hidden) continue;
        b.setAttribute('aria-pressed', String(b.dataset.grp === state.grp));
        b.querySelector('.hgx-n').textContent = nf.format(countOf({ grp: b.dataset.grp ? `${state.pur}:${b.dataset.grp}` : '' }));
      }
    }
    for (const b of pills) {
      const f = b.dataset.facet;
      const on = facetOn(f);
      b.classList.toggle('is-on', on);
      const pv = b.querySelector('.hgx-pv');
      pv.hidden = !on;
      pv.textContent = on ? (f === 'size' ? state.size.map((z) => optLabel('size', z)).join(', ') : optLabel(f, state[f])) : '';
    }
    for (const b of optBtns) {
      const v = facetValue(b.dataset.f);
      b.setAttribute('aria-pressed', String(Array.isArray(v) ? v.includes(b.dataset.v) : String(v) === b.dataset.v));
    }
    const open = pops.find((x) => !x.hidden);
    if (open) countOpts(open);
    listTitle.textContent = narrowed() || state.fleetOnly ? fillMessage(msg('find-hits'), { n: scores.size }, loc) : listAll;
  }

  // Die Zahl je Stufe: wie viele Schiffe blieben, gaelte statt der Wahl
  // dieser Pille diese Stufe.
  function countOpts(pop) {
    const f = pop.dataset.facet;
    for (const b of pop.querySelectorAll('.hgx-opt')) {
      const v = b.dataset.v;
      const n = countOf({ [f]: f === 'size' ? [v] : f === 'cargo' || f === 'price' ? Number(v) : v, ...(f === 'pur' && { grp: '' }) });
      b.querySelector('.hgx-n').textContent = nf.format(n);
      b.classList.toggle('is-zero', n === 0);
    }
  }
  function openPop(f) {
    for (const pop of pops) {
      const on = pop.dataset.facet === f && pop.hidden;
      if (on) countOpts(pop);
      pop.hidden = !on;
    }
    for (const b of pills) b.setAttribute('aria-expanded', String(!pops.find((x) => x.dataset.facet === b.dataset.facet).hidden));
  }
  for (const b of pills) b.addEventListener('click', () => openPop(b.dataset.facet));
  for (const b of optBtns) b.addEventListener('click', () => {
    const f = b.dataset.f;
    const v = b.dataset.v;
    if (f === 'size') {
      setState({ size: state.size.includes(v) ? state.size.filter((z) => z !== v) : [...state.size, v] });
      return;
    }
    const now = String(state[f]) === v;
    // Ein neuer Zweck beginnt ohne Unterrolle.
    setState({ [f]: now ? (f === 'cargo' || f === 'price' ? 0 : '') : f === 'cargo' || f === 'price' ? Number(v) : v, ...(f === 'pur' && { grp: '' }) });
    openPop(null);
    $(`hgx-pill-${f}`).focus({ preventScroll: true });
  });
  // Zu geht eine Tafel mit Escape, einem Klick daneben oder dem Fokus woanders.
  doc.addEventListener('pointerdown', (e) => {
    if (!e.target.closest?.('.hgx-pop, .hgx-pill')) openPop(null);
  });
  $('hgx-active').parentElement.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = pops.find((x) => !x.hidden);
    if (!open) return;
    e.preventDefault();
    openPop(null);
    $(`hgx-pill-${open.dataset.facet}`).focus({ preventScroll: true });
  });
  $('hgx-active').parentElement.addEventListener('focusout', (e) => {
    if (!e.relatedTarget?.closest?.('.hgx-find')) openPop(null);
  });

  $('hgx-active-list').addEventListener('click', (e) => {
    const x = e.target.closest('[data-drop]');
    if (!x) return;
    setState({ q: dropFromQuery(x.dataset.t) });
    $('hg-q').value = state.q;
    $('hg-q').focus({ preventScroll: true });
  });
  $('hgx-reset').addEventListener('click', () => {
    setState({ q: '', pur: '', grp: '', size: [], crew: '', cargo: 0, price: 0, maker: '' });
    $('hg-q').value = '';
    openPop(null);
    $('hg-q').focus({ preventScroll: true });
  });
  for (const b of subBtns) b.addEventListener('click', () => {
    setState({ grp: b.dataset.grp });
    b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  });

  // ---- Schnellansicht (ab 761 px, nur mit Maus oder Tastatur) ------------
  // Zeigt das Schiff unter der Maus oder dem Fokus der Liste neben dem Dock:
  // Kennzahlen mit der Abweichung zum Schiff in der Halle und beide
  // Draufsichten im selben Massstab. Ein Wechsel in der Halle dauert
  // Sekunden; ansehen kostet hier nichts. Mit der Maus traegt die Karte
  // „In die Halle“, „+ Vergleich“ und den Stern der Flotte.
  const qv = $('hgx-qv');
  const qvWide = window.matchMedia('(min-width: 761px)');
  const dockEl = main.querySelector('.hg-dock');
  let qvId = null;
  let qvAnchor = null;
  let qvTimer = 0;
  const topSrc = (id) => {
    const src = dock.get(id).li.querySelector('img')?.getAttribute('src') ?? '';
    return /\/hangar\/cards\/[^/?]+\.webp/.test(src) ? src.replace('/hangar/cards/', '/hangar/cards/top/') : null;
  };
  // Knoepfe der Karte; den Stern zeichnet fleet.js nach data-fleet-ship.
  function paintQvActs() {
    if (!qvId) return;
    const go = qv.querySelector('[data-qv="go"]');
    go.disabled = qvId === state.ship;
    qv.querySelector('[data-qv="cmp"]').setAttribute('aria-pressed', String(state.cmp.includes(qvId)));
    const fav = qv.querySelector('[data-fleet-ship]');
    fav.dataset.fleetLabel = dock.get(qvId).name;
    fav.dataset.fleetShip = qvId;
  }
  function fillQv(id) {
    const s = dock.get(id);
    const hall = dock.get(state.ship);
    paintQvActs();
    qv.querySelector('.hgx-qv__pic').src = s.li.querySelector('img')?.getAttribute('src') ?? '';
    qv.querySelector('.hgx-qv__maker').textContent = s.li.querySelector('small').textContent;
    qv.querySelector('.hgx-qv__name').textContent = s.name;
    qv.querySelector('.hgx-qv__role').textContent = s.li.querySelector('.hg-card__s em')?.textContent ?? '';
    for (const box of qv.querySelectorAll('.hgx-qv__figs [data-k]')) {
      const k = box.dataset.k;
      const row = rowOf.get(k);
      const cell = compareCell(s.stat[k] ?? null, id === state.ship ? null : hall.stat[k] ?? null, row, loc);
      const b = box.querySelector('b');
      b.textContent = cell.value;
      // Preise kurz: „8,4 Mio.“ mit kleiner Einheit passt in die Spalte,
      // „8.398.000 aUEC“ nicht.
      if (k === 'price' && s.stat.price != null) {
        b.textContent = compact.format(s.stat.price);
        b.append(Object.assign(doc.createElement('small'), { textContent: row.unit }));
        if (cell.delta) cell.delta = `${s.stat.price > hall.stat.price ? '+' : '-'}${compact.format(Math.abs(s.stat.price - hall.stat.price))}`;
      }
      const d = box.querySelector('i');
      d.textContent = cell.delta ?? '';
      d.className = cell.tone ? `is-${cell.tone}` : '';
    }
    const size = qv.querySelector('.hgx-qv__size');
    const both = [[s, 'this'], [hall, 'hall']];
    size.hidden = !s.fp || !hall.fp || !topSrc(s.id) || !topSrc(hall.id);
    if (size.hidden) return;
    const figs = qv.querySelector('.hgx-qv__sils');
    const same = id === state.ship;
    const box = { w: figs.clientWidth / (same ? 1 : 2) - 12, h: figs.clientHeight - 44 };
    const scale = Math.min(box.h / Math.max(s.fp.l, same ? 0 : hall.fp.l), box.w / Math.max(s.fp.w, same ? 0 : hall.fp.w));
    for (const [x, who] of both) {
      const fig = figs.querySelector(`[data-who="${who}"]`);
      fig.hidden = who === 'hall' && same;
      if (fig.hidden) continue;
      const sil = fig.querySelector('.hgx-sil');
      sil.style.setProperty('--w', `${Math.max(3, x.fp.w * scale).toFixed(1)}px`);
      sil.style.setProperty('--h', `${Math.max(3, x.fp.l * scale).toFixed(1)}px`);
      sil.style.setProperty('--m', `url("${topSrc(x.id)}")`);
      const [name, len] = fig.querySelectorAll('figcaption span');
      name.textContent = who === 'hall' || same ? fillMessage({ other: msg('find').here }, { name: x.name }, loc) : x.name;
      len.textContent = figureText(x.stat.len ?? x.fp.l, rowOf.get('len'), loc);
    }
  }
  function placeQv() {
    if (qv.hidden || !qvAnchor?.isConnected) return;
    const d = dockEl.getBoundingClientRect();
    const r = qvAnchor.getBoundingClientRect();
    const h = qv.offsetHeight;
    const top = Math.min(Math.max(r.top - d.top + r.height / 2 - h / 2, 0), Math.max(0, d.height - h));
    qv.style.setProperty('--qv-top', `${Math.round(top)}px`);
  }
  function showQv(anchor) {
    clearTimeout(qvTimer);
    const id = anchor.dataset.id;
    if (!qvWide.matches || main.dataset.dock === 'closed' || dlg.open || !dock.has(id)) return;
    qvAnchor = anchor;
    if (qv.hidden || qvId !== id) {
      qvId = id;
      qv.hidden = false;
      fillQv(id);
    }
    placeQv();
  }
  function hideQv() {
    clearTimeout(qvTimer);
    qv.hidden = true;
    qvId = null;
    qvAnchor = null;
  }
  // Mit der Maus zeigt die Karte das Schiff, auf dem der Zeiger ruht:
  // vorbeifahren zeigt nichts, und wer schraeg ueber andere Zeilen zu den
  // Knoepfen der Karte faehrt, behaelt sein Schiff.
  rail.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(qvTimer);
    const a = e.target.closest('.hg-card');
    if (!a) return;
    if (!qv.hidden && a.dataset.id === qvId) { qvAnchor = a; return; }
    qvTimer = setTimeout(() => showQv(a), qv.hidden ? 220 : 110);
  }, { passive: true });
  const leave = (e) => {
    if (e.pointerType !== 'mouse' || e.relatedTarget?.closest?.('#hgx-qv, #hg-rail')) return;
    clearTimeout(qvTimer);
    qvTimer = setTimeout(hideQv, 160);
  };
  rail.addEventListener('pointerleave', (e) => {
    if (e.relatedTarget?.closest?.('#hgx-qv')) clearTimeout(qvTimer);
    leave(e);
  });
  qv.addEventListener('pointerenter', () => clearTimeout(qvTimer));
  qv.addEventListener('pointerleave', leave);
  qv.addEventListener('click', (e) => {
    const b = e.target.closest('[data-qv]');
    if (!b || !qvId) return;
    if (b.dataset.qv === 'go') {
      const id = qvId;
      hideQv();
      select(id, { scroll: false });
    } else toggleCompare(qvId);
  });
  rail.addEventListener('focusin', (e) => {
    const a = e.target.closest('.hg-card');
    if (a?.matches(':focus-visible')) showQv(a);
  });
  rail.addEventListener('focusout', (e) => {
    if (!e.relatedTarget?.closest?.('.hg-card')) hideQv();
  });
  rail.addEventListener('scroll', placeQv, { passive: true });
  qvWide.addEventListener('change', hideQv);

  function paintRandom() {
    $('hgx-random').disabled = !visibleIds().some((id) => id !== state.ship);
  }
  $('hgx-random').addEventListener('click', () => {
    const id = pickRandom(visibleIds(), state.ship);
    if (id) select(id);
  });

  // Die Blase am Zeichen (.hgx-tip) steht linksbuendig am Knopf. Wo sie so
  // aus dem Fenster liefe, steht sie rechtsbuendig (is-end): Auch
  // unsichtbar zaehlt sie zur Breite der Seite, am Zufallsknopf am
  // Zeilenende machte sie die Seite bei 360 px 32 px breiter als das Fenster.
  // Neu gemessen, sobald die Kopfzeile anders umbricht.
  const tips = [...main.querySelectorAll('.hgx-tip')];
  const fitTips = () => {
    for (const t of tips) t.classList.remove('is-end');
    const w = doc.documentElement.clientWidth;
    for (const t of tips) { const r = t.getBoundingClientRect(); if (r.width && r.right > w - 4) t.classList.add('is-end'); }
  };
  new ResizeObserver(fitTips).observe(dockTog.parentElement);

  function syncControls() {
    $('hg-q').value = state.q;
    sortSel.value = state.sort;
  }

  strip.addEventListener('click', (e) => {
    const a = e.target.closest('.hg-card');
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    select(a.dataset.id, { scroll: false });
  });
  // Die Unterrollen laufen waagerecht weiter: das Mausrad schiebt sie, am Rand
  // gibt es an die Rolle weiter.
  subs.addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    const max = subs.scrollWidth - subs.clientWidth;
    if (max <= 1 || (e.deltaY < 0 && subs.scrollLeft <= 0) || (e.deltaY > 0 && subs.scrollLeft >= max - 1)) return;
    e.preventDefault();
    subs.scrollBy({ left: e.deltaY * (e.deltaMode === 1 ? 40 : 1) * 1.5, behavior: reduce ? 'auto' : 'smooth' });
  }, { passive: false });
  const q = $('hg-q');
  q.addEventListener('input', () => setState({ q: q.value }));
  sortSel.addEventListener('change', () => setState({ sort: sortSel.value }));

  // Tastatur: / sucht, aus der Suche fuehrt ↓ in die Liste, Enter nimmt den
  // ersten Treffer, Escape leert die Suche. In der Liste blaettern ↑ ↓ den
  // Fokus (die Schnellansicht folgt), Enter waehlt wie ein Klick.
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      const first = visibleCards()[0];
      if (!first) return;
      e.preventDefault();
      first.focus();
    } else if (e.key === 'Enter') {
      const first = visibleIds()[0];
      if (!first) return;
      e.preventDefault();
      select(first);
    } else if (e.key === 'Escape' && q.value) {
      e.preventDefault();
      q.value = '';
      setState({ q: '' });
    }
  });
  strip.addEventListener('keydown', (e) => {
    const a = e.target.closest('.hg-card');
    if (!a || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'Escape') { hideQv(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const cards = visibleCards();
    const i = cards.indexOf(a);
    const next = cards[i + (e.key === 'ArrowDown' ? 1 : -1)];
    if (next) {
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') q.focus();
  });
  // In der Einfangphase am Fenster: vor der Seitensuche (SearchOverlay.astro),
  // die / sonst fuer sich nimmt und eine verhinderte Vorgabe stehen laesst.
  // Strg+K bleibt die Seitensuche.
  doc.defaultView.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.altKey || e.ctrlKey || e.metaKey || dlg.open) return;
    const t = e.target;
    if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.closest?.('[role="dialog"]:not([hidden])')) return;
    e.preventDefault();
    setDock(true, false);
    q.focus();
    q.select();
  }, true);

  // Pfeiltasten wechseln das Schiff nur, wenn der Fokus auf der Seite, der
  // Buehne oder einer Dock-Karte liegt: jedes Bedienelement, das Pfeile selbst
  // braucht, behaelt sie, ohne sich hier abmelden zu muessen.
  doc.addEventListener('keydown', (e) => {
    // Ein Klick auf Text im offenen Vergleich legt den Fokus auf den Body; das
    // Schiff hinter dem Dialog wechselt trotzdem nicht.
    if (dlg.open || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const t = e.target;
    if (t !== doc.body && t !== doc.documentElement && !t.closest?.('.hg-card, [data-hg-stage]')) return;
    // Im Feld fuer den Link (ohne Zwischenablage) bewegen die Pfeile den Cursor.
    if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    e.preventDefault();
    // Eine gehaltene Taste wechselt einmal, nicht dreissigmal je Sekunde mit je
    // einem Abruf und einer neuen Adresse.
    if (e.repeat) return;
    hintSeen();
    step(e.key === 'ArrowLeft' ? -1 : 1);
  });

  window.addEventListener('popstate', () => {
    closing = false;
    const prevShip = state.ship;
    let next = parseState(location.search, location.hash, ctx);
    // Ein Schliessen aus dem Vergleich ging einen Eintrag zurueck; was im
    // Dialog geaendert wurde (Basis, entfernte Schiffe, gewaehltes Schiff), kommt mit.
    const carried = carry;
    carry = null;
    if (carried) next = normalize({ ...next, ...carried, view: 'stage' }, ctx);
    commit(next, carried ? 'replace' : 'keep');
    syncControls();
    if (prevShip !== state.ship) scrollToCard(state.ship);
  });

  // Klicks auf [data-fleet-ship] und [data-fleet-retry] bindet fleet.js
  // selbst; hier wird nur der Schnappschuss gezeichnet.
  const fleetBtn = $('hgx-fleet');
  const fleetChip = $('hgx-fleetonly');
  const fleetSum = $('hgx-fleetsum');
  const fleetLine = $('hgx-fleetline');
  const fleetSync = $('hgx-fleetsync');
  const mergedNote = $('hgx-merged');
  let fleet = { ids: [], mode: 'guest', sync: 'local', error: null, merged: 0 };
  let fleetIds = new Set();

  // Der Knopf folgt dem gewaehlten Schiff; fleet.js liest Schiff und Name erst
  // beim Klick. aria-pressed sofort, nicht erst nach dem naechsten Bild.
  function syncFleetBtn() {
    fleetBtn.dataset.fleetShip = state.ship;
    fleetBtn.dataset.fleetLabel = dock.get(state.ship).name;
    const on = !!window.VBFleet?.has(state.ship);
    fleetBtn.setAttribute('aria-pressed', String(on));
    fleetBtn.querySelector('.js-fleet-txt').textContent = on ? fleetBtn.dataset.fleetOn : fleetBtn.dataset.fleetOff;
  }

  function paintFleet() {
    const sum = fleetSummary(fleetIds, dock);
    for (const [id, s] of dock) {
      const on = fleetIds.has(id);
      s.li.classList.toggle('is-fleet', on);
      if (on) s.li.firstElementChild.setAttribute('aria-describedby', 'hgx-fleet-mark');
      else s.li.firstElementChild.removeAttribute('aria-describedby');
    }
    $('hgx-fleetn').textContent = new Intl.NumberFormat(loc).format(sum.n);
    fleetSum.hidden = sum.n === 0;
    $('hgx-fleetsum-txt').textContent = [
      fillMessage(msg('fleet-ships'), { n: sum.n }, loc),
      fillMessage(msg('fleet-scu'), { n: sum.scu }, loc),
      fillMessage(msg('fleet-crew'), { n: sum.crew }, loc),
      fillMessage(msg('fleet-roles'), { n: sum.roles }, loc),
    ].join(' · ');
    // Wo die Flotte liegt, sagt die Zeile erst, wenn dort etwas liegt oder ein Konto abgleicht.
    fleetSync.hidden = fleet.mode !== 'account' && sum.n === 0;
    for (const el of fleetSync.querySelectorAll('[data-when]')) el.hidden = el.dataset.when !== fleet.sync;
    // Der Hinweis zur Uebernahme steht, bis er weggeklickt ist, auch nach einer
    // Anmeldung auf einem Datenblatt: fleet.js haelt die Zahl im Spiegel des Kontos.
    const wasHidden = mergedNote.hidden;
    mergedNote.hidden = !(fleet.merged > 0);
    if (!mergedNote.hidden) {
      const text = fillMessage(msg('fleet-merged'), { n: fleet.merged }, loc);
      $('hgx-merged-txt').textContent = text;
      if (wasHidden) say(text);
    }
    paintFleetLine();
  }

  // Die Zeile im Dock steht, solange das Dock nur die Flotte zeigt. Eine
  // Uebernahme oder ein Fehler im Abgleich braucht den Besucher: dann steht
  // sie von selbst, auch bei zugeklapptem Dock (is-alert).
  function paintFleetLine() {
    const alert = fleet.merged > 0 || fleet.sync === 'error';
    fleetLine.classList.toggle('is-alert', alert);
    fleetLine.hidden = !(alert || (state.fleetOnly && (!fleetSum.hidden || !fleetSync.hidden)));
  }

  // Die Live-Region sagt nur an, was der Besucher hier geklickt hat. Ein
  // Abgleich mit einem anderen Tab oder Geraet aendert die Flotte still; der
  // Zaehler im Dock und die Sterne der Karten zeigen ihn. Dieser Hoerer am
  // Knopf laeuft vor dem von fleet.js am Dokument, und fleet.js meldet den
  // Klick noch im selben Ereignis.
  let clicked = null;
  fleetBtn.addEventListener('click', () => {
    clicked = fleetBtn.dataset.fleetShip;
    setTimeout(() => { clicked = null; }, 0);
  });
  function announceFleet(before, after) {
    if (!clicked || before.has(clicked) === after.has(clicked)) return;
    const m = msg('fleet-note');
    say(fillMessage({ other: after.has(clicked) ? m.added : m.removed }, { name: dock.get(clicked).name }, loc));
    clicked = null;
  }

  function paintFleetFilter() {
    fleetChip.setAttribute('aria-pressed', String(state.fleetOnly));
    paintFleetLine();
  }
  fleetChip.addEventListener('click', () => setState({ fleetOnly: !state.fleetOnly }));
  $('hgx-merged-x').addEventListener('click', () => {
    mergedNote.hidden = true;
    window.VBFleet?.dismissMerged();
  });

  // Der Anmelde-Link nimmt den Zustand der Seite mit; loginHref() liest die
  // Adresse erst beim Aufruf, deshalb kurz vor dem Folgen.
  const login = $('hgx-login');
  const freshLogin = () => { if (window.VBAccount) login.href = window.VBAccount.loginHref(); };
  for (const ev of ['pointerdown', 'focus', 'click']) login.addEventListener(ev, freshLogin);

  function onFleet(snap) {
    const before = fleetIds;
    fleet = snap;
    fleetIds = new Set(snap.ids);
    paintFleet();
    syncFleetBtn();
    if (state.fleetOnly) applyDock();
    announceFleet(before, fleetIds);
    // die Flotte im Ueberblick des Schirms
    terminal?.auffrischen?.();
  }

  // Spalten aus den Dock-Daten, keine Bucht; cmp[0] ist die Basis. Jedes
  // Schliessen aus dem Dialog geht ueber closeCompare(), damit der Eintrag,
  // den das Oeffnen anlegte, wieder verschwindet und Zurueck nichts doppelt.
  const cmpToggle = $('hgx-cmp-toggle');
  const cmpOpen = $('hgx-cmp-open');
  const tray = $('hgx-tray');
  const trayMsg = $('hgx-tray-msg');
  const dlg = $('hgx-cmp');
  const cmpTable = $('hgx-cmp-table');
  // Einheit, Stellen und Richtung je Kennwert, gebaut an den Zahlenzeilen der
  // Tabelle; die Werte auf den sortierten Dock-Karten lesen dieselben.
  const cmpRows = [...cmpTable.querySelectorAll('tbody tr')];
  const rowOf = new Map(cmpRows.filter((tr) => tr.dataset.k).map((tr) => [tr.dataset.k, { digits: Number(tr.dataset.d), unit: tr.dataset.u, better: Number(tr.dataset.better) }]));
  const sizeLabel = new Map(vocab.size.map((e) => [e.k, e.l]));
  let carry = null;
  let opener = null;

  /** Element mit Attributen; Kinder als Knoten oder Text, nie als Markup. */
  function el(tag, attrs, ...kids) {
    const e = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    e.append(...kids);
    return e;
  }
  const removeBtn = (id, m) => el('button', { type: 'button', class: 'hgx-x', 'data-cmp-remove': id, 'aria-label': fillMessage({ other: m.remove }, { name: dock.get(id).name }, loc) }, '×');

  function paintTray() {
    const m = msg('cmp');
    tray.hidden = !state.cmp.length;
    trayMsg.hidden = true;
    $('hgx-tray-list').replaceChildren(...state.cmp.map((id) => el('li', {}, el('span', {}, dock.get(id).name), removeBtn(id, m))));
    $('hgx-tray-hint').hidden = state.cmp.length !== 1;
    cmpOpen.hidden = state.cmp.length < 2;
    cmpOpen.textContent = fillMessage(msg('cmp-open'), { n: state.cmp.length }, loc);
    cmpToggle.setAttribute('aria-pressed', String(state.cmp.includes(state.ship)));
    paintQvActs();
  }

  function paintCompare() {
    const m = msg('cmp');
    const [base] = state.cmp;
    // Der Neuaufbau nimmt den fokussierten Knopf mit; danach steht der Fokus
    // wieder auf demselben Knopf derselben Spalte, sonst auf der ersten.
    const f = dlg.contains(doc.activeElement) ? doc.activeElement : null;
    const again = f?.dataset.cmpBase ? `[data-cmp-base="${f.dataset.cmpBase}"]` : f?.dataset.cmpShow ? `[data-cmp-show="${f.dataset.cmpShow}"]` : null;
    const head = cmpTable.tHead.rows[0];
    while (head.cells.length > 1) head.deleteCell(-1);
    for (const id of state.cmp) {
      const s = dock.get(id);
      head.append(el('th', { scope: 'col', class: id === base ? 'is-base' : '' },
        el('button', { type: 'button', class: 'hgx-cmp__name', 'data-cmp-base': id, 'aria-pressed': String(id === base), 'aria-describedby': 'hgx-cmp-basedesc' }, s.name),
        el('small', { class: 'hgx-cmp__maker' }, s.li.dataset.mk),
        ...(id === base ? [el('span', { class: 'hgx-cmp__badge' }, m.base)] : []),
        el('span', { class: 'hgx-cmp__acts' }, el('button', { type: 'button', class: 'hgx-linkbtn', 'data-cmp-show': id }, m.show), removeBtn(id, m)),
      ));
    }
    const cls = (id) => (id === base ? 'is-base' : '');
    for (const tr of cmpRows) {
      if (tr.classList.contains('hgx-cmp__sec')) {
        tr.cells[0].colSpan = state.cmp.length + 1;
        continue;
      }
      while (tr.cells.length > 1) tr.deleteCell(-1);
      // Wortzeilen (Fokus, Groesse) aus dem Dock, ohne Abweichung.
      if (tr.dataset.t) {
        for (const id of state.cmp) {
          const li = dock.get(id).li;
          const text = tr.dataset.t === 'role' ? li.querySelector('.hg-card__s em')?.textContent : sizeLabel.get(li.dataset.sz);
          tr.append(el('td', { class: cls(id) }, el('span', { class: 'hgx-cmp__v' }, text || '–')));
        }
        continue;
      }
      // Hardpoints und Bauteile kommen aus den Buchten (paintParts).
      if (tr.dataset.g) {
        for (const id of state.cmp) tr.append(el('td', { class: `${cls(id)} is-wait`.trim() }, m.loading));
        continue;
      }
      const row = rowOf.get(tr.dataset.k);
      const b = dock.get(base).stat[tr.dataset.k];
      for (const id of state.cmp) {
        const c = compareCell(dock.get(id).stat[tr.dataset.k], id === base ? null : b, row, loc);
        const td = el('td', { class: cls(id) }, el('span', { class: 'hgx-cmp__v' }, c.value));
        if (c.delta) {
          const word = c.tone === 'up' ? m.better : c.tone === 'down' ? m.worse : null;
          td.append(el('span', { class: `hgx-delta is-${c.tone}` }, c.delta, ...(word ? [el('span', { class: 'hgx-sr' }, ` ${word}`)] : [])));
        }
        tr.append(td);
      }
    }
    paintParts();
    if (f && !f.isConnected) ((again && cmpTable.querySelector(again)) || dlg.querySelector('.hgx-cmp__name') || $('hgx-cmp-close')).focus();
  }

  // Bewaffnung und Systeme je Schiff aus seiner Bucht (dieselben Gruppen wie
  // in den Tabs Waffen und Systeme), geholt ueber den Cache des Hallenwechsels.
  // Eine Zeile, die keines der Schiffe fuehrt (Bomben, PDC), faellt weg;
  // eine Bucht, die nicht kommt, zeigt den Strich statt ewig „Laedt“.
  let partsTok = 0;
  function paintParts() {
    const my = ++partsTok;
    const ids = state.cmp;
    Promise.allSettled(ids.map((id) => loadBay(id))).then((res) => {
      if (my !== partsTok) return;
      const parts = res.map((r) => (r.status === 'fulfilled' ? bayParts(r.value.panel) : null));
      for (const tr of cmpRows) {
        if (!tr.dataset.g) continue;
        const lists = parts.map((p) => p?.get(tr.dataset.g) ?? []);
        tr.hidden = parts.every(Boolean) && lists.every((l) => !l.length);
        lists.forEach((list, i) => {
          const td = tr.cells[i + 1];
          td.classList.remove('is-wait');
          td.replaceChildren(...(list.length
            ? list.map((x) => el('span', { class: 'hgx-cmp__hp' }, el('b', {}, `${x.n}×${x.size ? ` ${x.size}` : ''}`), ' ', el('span', {}, x.name)))
            : ['–']));
        });
      }
      for (const body of cmpTable.tBodies) {
        const rows = [...body.rows].filter((tr) => !tr.classList.contains('hgx-cmp__sec'));
        body.hidden = rows.length > 0 && rows.every((tr) => tr.hidden);
        const jump = dlg.querySelector(`[data-cmp-jump="${body.dataset.sec}"]`);
        if (jump) jump.hidden = body.hidden;
      }
    });
  }

  function paintView() {
    if (state.view === 'compare') {
      paintCompare();
      if (!dlg.open) {
        opener = doc.activeElement;
        dlg.showModal();
      }
    } else if (dlg.open) {
      dlg.close();
      // Zurueck auf den Oeffner; der kann mit dem Korb verschwunden sein.
      [opener, cmpOpen, cmpToggle].find((b) => b && b !== doc.body && b.isConnected && b.getClientRects().length > 0)?.focus();
      opener = null;
    }
  }

  // back() kommt erst mit popstate an. Ein zweites Schliessen davor (Escape
  // und Knopf, ein Doppelklick) ginge einen Eintrag weiter zurueck und
  // womoeglich aus der Seite hinaus.
  let closing = false;
  function closeCompare(patch = {}) {
    if (closing) return;
    if (history.state === CMP_ENTRY && pushedHere) {
      closing = true;
      carry = { cmp: state.cmp, ...patch };
      history.back();
    } else setState({ ...patch, view: 'stage' });
  }

  // Vom Knopf an der Buehne fuer das Schiff in der Halle, von der
  // Schnellansicht fuer das gezeigte.
  function toggleCompare(id) {
    if (state.cmp.includes(id)) setState({ cmp: state.cmp.filter((x) => x !== id) });
    else if (state.cmp.length < MAX_COMPARE) setState({ cmp: [...state.cmp, id] });
    else {
      trayMsg.hidden = false;
      say(trayMsg.textContent);
    }
  }
  cmpToggle.addEventListener('click', () => toggleCompare(state.ship));
  tray.addEventListener('click', (e) => {
    const x = e.target.closest('[data-cmp-remove]');
    if (!x) return;
    setState({ cmp: state.cmp.filter((id) => id !== x.dataset.cmpRemove) });
    // Der Knopf ist mit seinem Chip weg: weiter zum naechsten, sonst zum Schalter.
    (tray.querySelector('[data-cmp-remove]') ?? cmpToggle).focus();
  });
  cmpOpen.addEventListener('click', () => setState({ view: 'compare' }, true));
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeCompare();
  });
  dlg.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.cmpJump) {
      // Unter den klebenden Kopf der Spalten, nicht dahinter.
      const sec = cmpTable.querySelector(`tbody[data-sec="${b.dataset.cmpJump}"]`);
      const box = sec?.closest('.hgx-cmp__scroll');
      if (box && !sec.hidden) box.scrollTo({ top: sec.offsetTop - cmpTable.tHead.offsetHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    } else if (b.id === 'hgx-cmp-close') closeCompare();
    else if (b.dataset.cmpShow) closeCompare({ ship: b.dataset.cmpShow, hp: null });
    else if (b.dataset.cmpBase && b.dataset.cmpBase !== state.cmp[0]) setState({ cmp: [b.dataset.cmpBase, ...state.cmp.filter((id) => id !== b.dataset.cmpBase)] });
    else if (b.dataset.cmpRemove) {
      const cmp = state.cmp.filter((id) => id !== b.dataset.cmpRemove);
      if (cmp.length < 2) closeCompare({ cmp });
      else setState({ cmp });
    }
  });

  const copyBtn = $('hgx-copy');
  const copyField = $('hgx-copyfield');
  let copyTimer = 0;
  copyBtn.addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}${serializeState(state, ctx, 'share')}`;
    const m = msg('copy');
    try {
      await navigator.clipboard.writeText(url);
      copyField.hidden = true;
      say(m.ok);
      copyBtn.classList.add('is-done');
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => copyBtn.classList.remove('is-done'), 1600);
    } catch {
      copyField.value = url;
      copyField.hidden = false;
      copyField.focus();
      copyField.select();
      say(m.fallback);
    }
  });

  // Die Tafel rechts: Werkstatt (Vorgabe) oder Schiffsdaten. Die Werkstatt
  // laedt ihre Datei erst, wenn sie zu sehen ist, ueber ihre versionierte URL
  // wie der Viewer. Sie bekommt eine schmale Bruecke statt des Speichers:
  // lesen, aendern, Schiffsnamen, Ansage.
  const stBtns = [...doc.querySelectorAll('#hgx-st [data-station]')];
  const tafelBtn = $('hgx-tafel');
  let workshop = null;
  let workshopLoad = null;
  const bridge = {
    state: () => state,
    set: (patch) => setState(patch),
    shipName: (id) => dock.get(id)?.name ?? id,
    say,
    // Getauschte Bordwaffen ans Modell: gilt fuer das genannte Schiff und
    // wird nach jedem Laden erneut angelegt (applyFit in viewerShow)
    fit: (ship, list) => { fitting = { ship, list }; applyFit(); },
    // Lackierung ans Modell ({ cols, base } oder null), ebenso je Schiff
    paint: (ship, p) => { painting = { ship, p }; applyPaintSel(); },
    // Steht die Uebersicht als Hologramm, zeichnet die Halle die Werkstatt
    // (holoData liest workshop.board()); changed: ihr Stand ist neu
    holo: () => holoOn(),
    changed: () => paintHolo(),
    // Die Daten sind da und die Zeilen gebaut: ein hp, das nur sie kennen, bleibt offen
    ready: () => applyHp(),
  };
  let fitting = { ship: '', list: [] };
  let fitKey = '';
  function applyFit() {
    if (!viewer?.fit || placed !== fitting.ship) return;
    const key = `${placed}|${JSON.stringify(fitting.list)}`;
    if (key === fitKey) return;
    fitKey = key;
    viewer.fit(fitting.list).catch(() => {});
  }
  let painting = { ship: '', p: null };
  let paintKey = '';
  function applyPaintSel() {
    if (!viewer?.paint || placed !== painting.ship) return;
    const key = `${placed}|${JSON.stringify(painting.p)}`;
    if (key === paintKey) return;
    paintKey = key;
    viewer.paint(painting.p);
  }
  // Stationen: kann die Buehne die Uebersicht als Hologramm in die Halle
  // stellen (viewer.canStation: echte Halle, ab 761 px), ist sie die eine
  // Oberflaeche: Datenblatt rechts, links die Werkstatt als Tafel
  // „Ausruestung“. Die Tafeln der Seite weichen, die Station Loadout faellt
  // aus der Leiste. Mit „Als Tafel“, am Telefon, ohne 3D und drinnen waehlt
  // die Leiste wie bisher, was rechts steht (Loadout: die Werkstatt,
  // Uebersicht: die Schiffsdaten). In der Werkhalle stehen die Tafeln wie auf
  // dem Schiffsfeld (Hangar-Politur, Stelle 6: vorher hing dort als einziger
  // Ort das flache Panel).
  // Bis die Buehne antwortet, gilt die Vorhersage (dieselben Bedingungen wie
  // im Viewer): sonst stuende beim Laden erst die flache Werkstatt da und
  // wiche nach Sekunden dem Hologramm. Ohne Buehne (noStage) gilt die Tafel.
  // (guess3d steht oben beim Einstieg, der sie als Erster fragt)
  let stage3d = null;
  // Drinnen (data-walk) stellt der Viewer keine Station auf: dann die Tafel
  // und im Leitstand keine: dort steht das Terminal im Bild
  const canHolo = () => (stage3d ?? guess3d()) && main.dataset.walk !== 'on' && state.ort !== 'leit';
  const holoOn = () => canHolo() && !state.flat;
  // Orte (placeOf): die Leiste nennt Schiffsfeld, Werkhalle und Leitstand,
  // sobald die Buehne einen Leitstand hat (viewer.canPlace, bis sie
  // antwortet die Vorhersage wie bei den Stationen); nicht drinnen. Steht
  // die Uebersicht als Hologramm, ersetzen die Orte ihren einen Reiter; im
  // Leitstand gibt es weder Reiter noch Tafel.
  const ortBox = $('hgx-orte');
  const ortBtns = [...(ortBox?.querySelectorAll('[data-ort]') ?? [])];
  let stageOrte = null;
  // Am Telefon (Handy-Halle, Large-Ausbau 03.12.2026) hat keine Buehne einen
  // Leitstand; dort stehen Schiffsfeld und Werkhalle als Zeichen vor den
  // Reitern, sobald die Seite eine Halle mit Werkhalle und Bodenfahrzeuge
  // hat (StageConfig.werkHalle). Nicht in der leichten Ansicht: Dort steht
  // jedes Fahrzeug in der gebauten Halle, eine Werkhalle gibt es nicht.
  const ortTelefon = doc.defaultView.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  // ohne Buehne (noStage) keine Orte; buehneKann setzt das mit jeder neuen zurueck
  let ortOhneBuehne = false;
  const telOrte = () => ortTelefon && !ortOhneBuehne && !!stageCfg.werkHalle && ctx.werk.size > 0 && main.dataset.leicht !== 'on';
  const leitOrt = () => !!(stageOrte ?? guess3d());
  const canOrte = () => !!ortBox && (leitOrt() || telOrte()) && main.dataset.walk !== 'on';
  const placeNow = () => placeOf(state, ctx.werk);
  // Fuss der Buehne: Passt die Leiste nicht in den freien Streifen zwischen
  // Schiffsauswahl und Tafel (offene Auswahl im schmalen Fenster, flache
  // Tafel), geben erst die Orte, dann auch Reiter und „Als Tafel“ ihre Namen
  // ab und zeigen nur ihr Zeichen: data-eng 1 | 2 an #hgx-st. Der Name bleibt
  // im Dokument (Vorleser) und steht als title am Knopf. Links im Streifen
  // stehen die Zeichen der Buehne (#hg-tools, zwei bis vier): Der Platz
  // zaehlt erst rechts von ihnen, und laege die Leiste in der Mitte des
  // Streifens ueber ihnen, rueckt sie daneben (padding-left). Gemessen statt
  // an Fensterbreiten geknuepft, weil Sprache, Korb, Tafel und die Zahl der
  // Zeichen den Bedarf aendern. Passt auch die kleinste Form nicht (beide
  // Spalten offen im schmalen Fenster), bleibt sie stehen wie zuvor.
  // Anlass 13.11.2026: Mit den drei Orten lief die Leiste bei 800 px neben
  // der offenen Auswahl 132 px aus dem Fenster, „Als Tafel“ war nicht mehr
  // zu erreichen; bei 1280 px mit flacher Tafel lag sie ueber dem Ton-Knopf.
  const stBar = $('hgx-stagebar'), stBox = $('hgx-st'), stTools = $('hg-tools');
  function fitBar() {
    if (!stBar || !stBox) return;
    stBar.style.paddingLeft = '';
    const bar = stBar.getBoundingClientRect(), t = stTools?.getBoundingClientRect();
    const ab = t && t.width && t.top < bar.bottom && t.bottom > bar.top ? Math.max(bar.left, t.right + 12) : bar.left;
    const pad = ab > bar.left ? `${Math.ceil(ab - bar.left)}px` : '';
    let eng = '', passt = false;
    for (const v of ['', '1', '2']) {
      eng = v;
      if (v) stBox.dataset.eng = v;
      else delete stBox.dataset.eng;
      stBar.style.paddingLeft = pad;
      passt = stBar.scrollWidth <= stBar.clientWidth;
      if (passt) break;
    }
    // in der Mitte des Streifens bleibt sie, solange sie dort frei steht
    stBar.style.paddingLeft = '';
    if (passt && pad && stBox.getBoundingClientRect().left < ab) stBar.style.paddingLeft = pad;
    for (const b of stBox.querySelectorAll('button')) {
      // am Telefon zeigen die Orte immer nur ihr Zeichen (HangarPage.astro)
      if (eng === '2' || ((eng === '1' || ortTelefon) && b.closest('.hgx-st__orte'))) b.title = b.textContent.trim();
      else b.removeAttribute('title');
    }
  }
  if (stBar && stBox) {
    // border-box: der eigene Einzug (padding-left) loest keine neue Meldung aus
    const ro = new ResizeObserver(fitBar);
    ro.observe(stBar, { box: 'border-box' });
    if (stTools) ro.observe(stTools);
    // Orte, Reiter, „Als Tafel“ und der Korb kommen und gehen ueber hidden
    new MutationObserver(fitBar).observe(stBar, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
    doc.fonts?.ready.then(fitBar);
  }
  let stageSafe = null;
  // Der zuletzt gemalte Ort. Nicht aus main.dataset.ort gelesen: Das setzt
  // beim Einstieg am Bildschirm schon das Seitengeruest vor dem ersten Bild
  // (Vorentscheid in HangarPage.astro), und der erste Durchlauf hielte den
  // Leitstand dann fuer den alten Ort: Die Erklaerung bliebe ueber dem Monitor
  // offen (gesehen 15.11.2026 in der echten Halle).
  let ortGemalt;
  // ob die zuletzt gemalte Station die Werkstatt zeigte (Station Loadout oder Tafel in 3D)
  let shopGemalt = false;
  function paintStation() {
    main.dataset.station = state.station;
    const holo = holoOn(), orte = canOrte(), at = placeNow(), leit = at === 'leit';
    if (ortBox) {
      ortBox.hidden = !orte;
      const leitDa = leitOrt();
      for (const b of ortBtns) {
        b.hidden = b.dataset.ort === 'leit' && !leitDa;
        const on = b.dataset.ort === at;
        if (on) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      }
    }
    const before = ortGemalt;
    ortGemalt = at;
    main.dataset.ort = at;
    // Vor dem Terminal weicht die Erklaerung der Schiffsauswahl, wenn sie
    // offen ist: Sie laege sonst ueber dem Monitor. Von selbst geht sie am
    // Schreibtisch nicht mehr auf (data-help-auto am Geruest, tool-help.js;
    // dort zeigen die kurzen Hinweise, tipps).
    if (leit && before !== 'leit') main.querySelector('.hg-dock details.tool-help[open]')?.removeAttribute('open');
    for (const b of stBtns) {
      const on = holo ? b.dataset.station === 'uebersicht' : b.dataset.station === state.station;
      b.hidden = leit || (holo && (!on || orte));
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    stBtns[0].parentElement.hidden = stBtns.every((b) => b.hidden);
    tafelBtn.hidden = !canHolo();
    tafelBtn.setAttribute('aria-pressed', String(state.flat));
    const was = main.dataset.st3d === '1';
    if (holo) main.dataset.st3d = '1';
    else delete main.dataset.st3d;
    if (was !== holo || before !== at) stageSafe?.();
    // erst die Werkstatt, dann die Halle: holoData liest ihren Stand
    if (workshop) workshop.render(state);
    else if (state.station === 'loadout' || holo) {
      workshopLoad ??= import(main.dataset.layoutJs).then((m) => { workshop = m.initWorkshop(doc, bridge); });
      workshopLoad.then(() => { workshop.render(state); paintHolo(); }, () => { workshopLoad = null; });
    }
    paintHolo();
    // Verschwindet die Werkstatt (andere Station, „Als Tafel“, Einsteigen,
    // Buehne weg), verliert ein hp, das nur sie kannte, seinen Halt.
    const shop = state.station === 'loadout' || holo;
    const shopWar = shopGemalt;
    shopGemalt = shop;
    if (shopWar && !shop) applyHp();
  }
  stBtns[0]?.parentElement.addEventListener('click', (e) => {
    const b = e.target.closest('[data-station]');
    if (b) setState({ station: b.dataset.station, hp: null });
  });
  stBtns[0]?.parentElement.addEventListener('keydown', (e) => {
    const vis = stBtns.filter((b) => !b.hidden);
    const i = vis.findIndex((b) => b.getAttribute('aria-selected') === 'true'), n = vis.length;
    const to = { ArrowLeft: (i - 1 + n) % n, ArrowRight: (i + 1) % n, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setState({ station: vis[to].dataset.station, hp: null });
    vis[to].focus();
  });
  tafelBtn.addEventListener('click', () => setState({ flat: !state.flat }));

  // Orte: Ein Klick waehlt, was dort steht (placeShip), und ob die Kamera in
  // den Leitstand faehrt. Je Ort merkt sich die Registerkarte das zuletzt
  // gezeigte Fahrzeug (hg-orte): Schiffsfeld und Werkhalle fuehren dorthin
  // zurueck, wo man war.
  const ORTE_KEY = 'hg-orte';
  let ortMemo = {};
  try { ortMemo = JSON.parse(sessionStorage.getItem(ORTE_KEY) ?? '{}') ?? {}; } catch { ortMemo = {}; }
  function rememberPlace() {
    ortMemo = { ...ortMemo, [ctx.werk.has(state.ship) ? 'werk' : 'halle']: state.ship };
    try { sessionStorage.setItem(ORTE_KEY, JSON.stringify(ortMemo)); } catch { /* ohne Speicher gilt das Startschiff */ }
  }
  // Auch das Fahrzeug, mit dem die Seite beginnt, ist ein Ort, an dem man
  // war: Ohne diesen Eintrag fuehrte „Schiffsfeld“ nach einem Direktlink auf
  // ein anderes Schiff und einem Abstecher in die Werkhalle zum Startschiff
  // der Seite statt zurueck (Review PR #355).
  rememberPlace();
  function goPlace(to) {
    if (to === placeNow()) return;
    const ship = placeShip(to, state.ship, ortMemo, { ids: items.map((li) => li.dataset.id), werk: ctx.werk, defaultShip: ctx.defaultShip });
    if (!ship) return;
    setState({ ship, ort: to === 'leit' ? 'leit' : 'halle', hp: null });
  }
  ortBox?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ort]');
    if (b) goPlace(b.dataset.ort);
  });
  // Zufahrt zur Werkhalle in der Halle (viewer.onZufahrt, Large-Ausbau
  // 28.11.2026): Steht der Zeiger über der Mündung des Tunnels, nennt ein
  // Schild am Zeiger den Ort; ein Klick dort nimmt denselben Weg wie
  // „Werkhalle“ in der Ortsleiste (goPlace).
  const zufahrtEl = $('hg-zufahrt');
  function zufahrtWeg() {
    const el = doc.getElementById('hg-zufahrt');
    if (el) el.hidden = true;
  }
  function onZufahrt(e) {
    if (e.klick) {
      if (zufahrtEl) zufahrtEl.hidden = true;
      // ohne Schild auch keine Fahrt: im Umbau gilt die alte Buehne nicht mehr
      if (!umbau) goPlace('werk');
      return;
    }
    if (!zufahrtEl) return;
    // waehrend eines Umbaus auf eine andere Halle nur zurueck: Die alte Buehne
    // misst unter dem stehenden Zeiger bis zu ihrem Abbau weiter nach
    zufahrtEl.hidden = !e.an || umbau;
    if (zufahrtEl.hidden) return;
    // rechts und unten am Rand der Buehne klappt das Schild auf die andere
    // Seite des Zeigers (14 px Abstand wie der Versatz im CSS), sonst schnitte
    // die Buehne es ab
    const box = zufahrtEl.offsetParent, w = zufahrtEl.offsetWidth, h = zufahrtEl.offsetHeight;
    // passt es auf keiner Seite (schmale Buehne), bleibt es am linken bzw. oberen Rand
    const x = box && e.x + 14 + w > box.clientWidth ? Math.max(-14, e.x - 28 - w) : e.x;
    const y = box && e.y + 14 + h > box.clientHeight ? Math.max(-14, e.y - 28 - h) : e.y;
    zufahrtEl.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
  }
  // Escape fuehrt aus dem Leitstand zurueck aufs Feld (nicht, wenn es schon
  // etwas anderes geschlossen hat, und nicht aus dem Fenster der Seite heraus:
  // dort gehoert die Taste der Seite)
  doc.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || state.ort !== 'leit' || state.view === 'compare') return;
    setState({ ort: 'halle' });
  });
  // Die Kamera folgt dem Zustand: hinauf erst, wenn das Schiff steht
  // (viewerShow ruft dann erneut), zurueck sofort. Kann die Buehne nicht
  // (false), faellt der Zustand zurueck aufs Feld. Das darf nur die Antwort
  // auf den juengsten Wunsch: Auch ein ueberholter loest mit false auf
  // („Leitstand, Schiffsfeld, Leitstand“ waehrend der Rueckfahrt), und seine
  // Antwort naehme sonst den juengeren zurueck (Review PR #355).
  let ortTok = 0;
  function applyOrt() {
    if (!viewer?.place) return;
    const my = ++ortTok;
    if (state.ort !== 'leit') { viewer.place('halle'); return; }
    if (placed !== state.ship) return;
    const ship = state.ship, sitz = startSitz;
    startSitz = false;
    viewer.place('leit', sitz).then((ok) => {
      if (!ok && my === ortTok && state.ort === 'leit' && state.ship === ship) setState({ ort: 'halle' });
    }, () => {});
  }
  // Das Terminal im Leitstand (assets/hangar-terminal.js): geladen, wenn die
  // Kamera zum ersten Mal hinauffaehrt. Die Buehne nennt das Rechteck des
  // Schirms im Bild (viewer.onPlace), das Fenster der Seite liegt genau
  // darauf, solange die Kamera davor steht.
  const termBox = $('hgx-term');
  let terminal = null, terminalLoad = null, termRect = null, warOben = false;
  function onPlace(e) {
    if (e.ort === 'leit') main.dataset.fahrt = e.state;
    else delete main.dataset.fahrt;
    // Ansage fuer Vorleser, wenn die Kamera oben steht und wenn sie zurueck ist
    const oben = e.ort === 'leit' && e.state === 'an';
    if (oben && !warOben) say(ortBox?.dataset.anLeit ?? '');
    else if (e.ort !== 'leit' && warOben) say(ortBox?.dataset.anHalle ?? '');
    if (oben || e.ort !== 'leit') warOben = oben;
    termRect = oben ? e.rect : null;
    if (!termBox) return;
    // Geht das Fenster zu, waehrend der Fokus in ihm steht, wandert er auf den
    // Ort in der Leiste statt in einem verborgenen Rahmen zu bleiben.
    if (!oben && termBox.contains(doc.activeElement)) (ortBox?.querySelector('[aria-current="true"]') ?? ortBtns[0])?.focus({ preventScroll: true });
    // Ueber dem Schirm liegt noch die Ankunft (Aufruf im Leitstand): Das
    // Fenster geht erst auf, wenn sie weg ist, mit dem Rechteck von dann
    if (terminal) { if (termRect) nachAnkunft(() => terminal.place(termRect)); else terminal.place(null); return; }
    if (e.ort !== 'leit' || terminalLoad) return;
    // Das Modul der Buehne ist laengst geladen (sie steht); von ihm kommt das
    // Sperrbild des Monitors als reine Funktion (leitFenster), damit die
    // Anmeldung denselben Grund zeichnet wie das Glas der Halle.
    terminalLoad = Promise.all([import(termBox.dataset.js), import(stageCfg.viewer).catch(() => null)]).then(([m, buehne]) => {
      terminal = m.initTerminal(termBox, {
        // Ein Link zum Hangar auf dem Schirm („Im Hangar ansehen“): Das Schiff
        // kommt aufs Feld, ohne die Halle neu zu laden; ohne bekanntes Schiff
        // fuehrt er nur zurueck aufs Feld.
        ship: (id) => setState(id && ctx.ids.has(id) ? { ship: id, ort: 'halle', hp: null } : { ort: 'halle' }),
        bild: (cv, o) => {
          if (typeof buehne?.leitFenster !== 'function') return false;
          buehne.leitFenster(cv.getContext('2d'), 0, 0, cv.width, cv.height, o);
          return true;
        },
        fakten: termRoh,
        // Wer angemeldet ist, nennt auch der Monitor der Halle (setTerminal:
        // eine Einstellung, die eine neu gebaute Buehne wieder bekommt)
        wer: (id) => viewer?.setTerminal?.(id),
        // Der Ueberblick des Schirms (23.11.2026): was an den Orten steht,
        // ein Ort als Klick (wie in der Leiste der Buehne), die Flotte
        orte: termOrte,
        ort: (to) => goPlace(to),
        flotte: () => [...fleetIds].filter((id) => dock.has(id)).map((id) => ({ id, name: dock.get(id).name, feld: id === state.ship })),
      });
      nachAnkunft(() => terminal.place(termRect));
    }, () => { terminalLoad = null; });
  }
  // Was die Seite fuer die Karte der Anmeldung weiss (termFakten in
  // assets/hangar-terminal.js setzt die Zeilen): wie viele Schiffe der Flotte
  // die Seite kennt, welches gerade auf dem Feld steht und in welcher
  // Hangargroesse die Halle dafuer steht.
  function termRoh() {
    const e = grOf.get(state.ship), m = msg('gr');
    return {
      flotte: fleetSummary(fleetIds, dock).n,
      schiff: dock.get(state.ship)?.name ?? '',
      halle: e?.size ? m[e.size.toLowerCase()] ?? '' : '',
    };
  }
  // Was die Orte der Halle im Ueberblick nennen: das Fahrzeug, das ein Klick
  // dorthin holte (placeShip, wie goPlace), und die Hangargroesse des Felds
  function termOrte() {
    const c = { ids: items.map((li) => li.dataset.id), werk: ctx.werk, defaultShip: ctx.defaultShip };
    const feld = placeShip('halle', state.ship, ortMemo, c), werk = placeShip('werk', state.ship, ortMemo, c);
    const e = feld ? grOf.get(feld) : null, m = msg('gr');
    return { feld: dock.get(feld)?.name ?? '', halle: e?.size ? m[e.size.toLowerCase()] ?? '' : '', werk: dock.get(werk)?.name ?? '' };
  }

  // Die Uebersicht als Hologramm (viewer.station): Woerter und Zahlen aus der
  // eingesetzten Bucht und den Dock-Karten, fertig gesetzt; der Viewer
  // zeichnet nur. null, solange die Bucht des Schiffs fehlt. Kacheln wie in
  // den Entwuerfen (Tafel 7): Tempo, Feuerkraft, Schild, Rumpf mit dem Platz
  // in der Klasse; links die Systeme mit Nummern, die am Port wiederkehren.
  const HOLO_TILES = [['scm', 'speed'], ['dps', 'fire'], ['shield', 'shield'], ['hull', 'hull']];
  // Schiffe ohne Pilotenwaffen (Carrack, Polaris, Hull …): statt „Feuerkraft —“
  // zeigt die Kachel die Feuerkraft der Tuerme, wenn es welche gibt.
  const holoTile = (k, w, stat) => (k === 'dps' && !(stat.dps > 0) && stat.tdps > 0 ? ['tdps', 'fireT'] : [k, w]);
  // Kacheln ohne Wert (Bodenfahrzeuge ohne Tempo, Fahrzeuge ohne Waffen, die
  // ATLS ohne Rumpfwert) standen als „—“ da; sie nehmen der Reihe nach einen
  // Kennwert, den das Fahrzeug hat und keine andere Kachel zeigt.
  const HOLO_SPARE = [['cargo', 'cargo'], ['crew', 'crew'], ['mass', 'mass'], ['len', 'len']];
  const holoKeys = (stat) => {
    const ks = HOLO_TILES.map(([k, w]) => holoTile(k, w, stat));
    const used = new Set(ks.map(([k]) => k));
    const spare = HOLO_SPARE.filter(([k]) => stat[k] > 0 && !used.has(k));
    return ks.map(([k, w]) => (stat[k] == null && spare.length ? spare.shift() : [k, w]));
  };
  const HOLO_SYS_MAX = 8, HOLO_DETAIL_MAX = 6;
  const textOf = (n) => (n?.nodeType === 3 ? n.textContent.trim() : '');
  const nums = (v) => String(v ?? '').trim().split(/\s+/).map(Number);
  function holoData() {
    const id = state.ship, me = dock.get(id);
    const head = regionNow('head'), panel = regionNow('panel'), marks = regionNow('marks');
    if (!me || [head, panel, marks].some((r) => r?.dataset.id !== id) || panel.hidden) return null;
    const m = msg('holo');
    const cls = shipClass(dock, id);
    // Die Werkstatt auf der Tafel „Ausruestung“; null, solange sie laedt oder
    // ihre Daten fehlen: dann stehen links wie zuvor die Systeme.
    const lo = workshop?.board() ?? null;
    const nf = new Intl.NumberFormat(loc);
    const tiles = holoKeys(me.stat).map(([k, w]) => {
      const row = rowOf.get(k) ?? { digits: 0, unit: '', better: 1 };
      const x = me.stat[k];
      // Rang nur, wo mehr besser ist: „3. von 9“ bei Masse oder Laenge
      // laese sich als Wertung, die es nicht gibt
      const r = cls && row.better !== 0 && rankIn(dock, cls.ids, id, k);
      // Was das Layout aendert: Feuerkraft (Pilotenwaffen) und Schild mit
      // dem Abstand zur Serie statt des Rangs, der nur fuer die Serie gilt
      // gezaehlt wie der Kennwert der Kachel (holoTiles in der Werkstatt)
      const t = lo?.tiles?.[k] ?? null;
      // Beruehrt ein Tausch eine Waffe ohne eindeutige DPS, steht die Summe des
      // Stands ohne Abstand zur Serie: „≥“, solange er selbst eine traegt; ist
      // die offene Waffe der Serie ersetzt, die Zahl (holoWert)
      const hw = holoWert(x, t);
      if (t?.offenTausch) {
        return {
          label: m[w], value: `${hw.ab ? '≥ ' : ''}${figureText(hw.wert, { digits: row.digits, unit: '' }, loc)}`, unit: hw.wert == null ? '' : row.unit,
          rank: '', pct: r ? (r.of - r.n + 1) / r.of : 0,
        };
      }
      const d = hw.d;
      if (d) {
        const p = x > 0 ? Math.round((Math.abs(d) / x) * 100) : 0;
        return {
          label: m[w], value: figureText(hw.wert, { digits: row.digits, unit: '' }, loc), unit: row.unit,
          rank: `${d > 0 ? '▲' : '▼'} ${p ? `${nf.format(p)} %` : nf.format(Math.abs(d))}`, tone: d > 0 ? 'up' : 'down',
          pct: r ? (r.of - r.n + 1) / r.of : 0,
        };
      }
      return {
        label: m[w], value: figureText(x, { digits: row.digits, unit: '' }, loc), unit: x == null ? '' : row.unit,
        rank: r ? fillMessage({ other: m.rank }, r, loc) : '', pct: r ? (r.of - r.n + 1) / r.of : 0,
      };
    });
    const maker = head.querySelector('.hg-maker')?.textContent ?? '', role = head.querySelector('.hg-role')?.textContent ?? '';
    const sheet = {
      name: head.querySelector('.hg-name')?.textContent ?? me.name,
      line: [maker, role].filter(Boolean).join(' · '),
      tiles,
      note: cls ? fillMessage({ other: cls.kind === 'grp' ? m.cls : m.size }, { cls: vocabLabel(cls.kind, cls.key) }, loc) : m.none,
      buttons: [
        { label: state.cmp.includes(id) ? m.cmpOn : m.cmp, act: 'cmp' },
        { label: m.all, act: 'flat', main: true },
      ],
    };
    // Komponenten der Systeme, je Zeile die Punkte ihrer Ports (Region marks)
    const at = new Map();
    for (const mk of marks.querySelectorAll('.hgx-mk[data-tab="systems"]')) {
      const p = nums(mk.dataset.p);
      if (p.length !== 3 || !p.every(Number.isFinite)) continue;
      for (const r of (mk.dataset.rows ?? '').split(' ')) if (r) at.set(r, [...(at.get(r) ?? []), p]);
    }
    const slots = [...panel.querySelectorAll('#hgx-tp-systems .hgx-slot')];
    const shown = slots.slice(0, HOLO_SYS_MAX);
    // gewählt wie auf der Tafel (applyHp): alle Zeilen, die den Port
    // state.hp führen; aufgeklappt mit ihren Werten und Links
    const selLis = state.tab === 'systems' && state.hp ? shown.filter((li) => li.dataset.ports.split(' ').includes(state.hp)) : [];
    const systems = {
      title: m.sys,
      sel: selLis.map((li) => li.dataset.row),
      detail: Object.fromEntries(selLis.map((li) => [li.dataset.row, {
        lines: [...li.querySelectorAll('.hgx-d dl > dt')].slice(0, HOLO_DETAIL_MAX).map((dt) => [dt.textContent.trim(), dt.nextElementSibling?.textContent.trim() ?? '']),
        links: [...li.querySelectorAll('.hgx-links a')].map((a) => ({ label: `${a.textContent.trim()} ›`, href: a.getAttribute('href') })),
      }])),
      rows: shown.map((li, i) => {
        const nm = li.querySelector('.hgx-nm'), v = li.querySelector('.hgx-v');
        return {
          id: li.dataset.row, n: i + 1, name: textOf(nm?.firstChild), kind: nm?.querySelector('small')?.textContent ?? '',
          size: li.querySelector('.hgx-sz')?.textContent ?? '', figure: textOf(v?.firstChild), unit: v?.querySelector('small')?.textContent ?? '',
          ps: at.get(li.dataset.row) ?? [],
        };
      }),
      more: slots.length > HOLO_SYS_MAX ? fillMessage({ other: m.more }, { n: slots.length - HOLO_SYS_MAX }, loc) : '',
    };
    const dim = (k) => {
      const t = panel.querySelector(`#hgx-tp-overview .hgx-tile[data-k="${k}"] dd`)?.textContent ?? '';
      return t === '–' ? '' : t;
    };
    const b = nums(marks.dataset.box);
    const box = b.length === 6 && b.every(Number.isFinite) ? [b.slice(0, 3), b.slice(3)] : null;
    // item: das Datenblatt des Bauteils am offenen Slot (Werkstatt, sheetOf);
    // steht es, zeigt die rechte Tafel das Bauteil statt des Schiffs
    return { key: id, sheet, item: lo?.sheet ?? null, systems, loadout: lo && holoLoadout(lo, panel, marks), dims: { box, len: dim('len'), wid: dim('wid'), hgt: dim('hgt') } };
  }
  // Die Tafel „Ausruestung“: der Stand der Werkstatt, dazu je Zeile der Punkt
  // ihres Ports am Schiff (Region marks) und am offenen Serienteil die Links
  // seiner Zeile in der Bucht (Item Finder, Item-Seite).
  function holoLoadout(lo, panel, marks) {
    const { tiles, sheet, ...out } = lo;
    const at = new Map();
    for (const mk of marks.querySelectorAll(`.hgx-mk[data-tab="${lo.cat}"]`)) {
      const p = nums(mk.dataset.p);
      if (p.length === 3 && p.every(Number.isFinite)) at.set(mk.dataset.port, p);
    }
    out.groups = lo.groups.map((g) => ({ ...g, rows: g.rows.map((r) => ({ ...r, ps: at.has(r.port) ? [at.get(r.port)] : [] })) }));
    const open = lo.pick && lo.groups.flatMap((g) => g.rows).find((r) => r.key === lo.pick.key);
    if (open && !open.changed) {
      const li = [...panel.querySelectorAll(`#hgx-tp-${lo.cat} .hgx-slot`)].find((el) => (el.dataset.ports ?? '').split(' ').includes(open.port));
      out.pick = { ...lo.pick, links: [...(li?.querySelectorAll('.hgx-links a') ?? [])].map((a) => ({ label: `${a.textContent.trim()} ›`, href: a.getAttribute('href') })) };
    }
    return out;
  }
  let holoKey = '';
  function paintHolo() {
    if (!viewer?.station) return;
    const data = holoOn() ? holoData() : null;
    const key = data ? JSON.stringify(data) : '';
    if (key === holoKey) return;
    holoKey = key;
    viewer.station(data ? { name: 'uebersicht', data } : null);
  }
  // Knoepfe auf den Tafeln in der Halle. sys: eine Zeile der Systeme oder
  // ihre Nummer am Schiff, wie ein Klick auf die Zeile der Tafel (auf- und
  // zuklappen, state.hp im Reiter Systeme); go: ein Link der offenen Zeile.
  function onStationAct({ act, row, href, a }) {
    if (act === 'cmp') toggleCompare(state.ship);
    // „Alle Werte“: die Schiffsdaten als Tafel
    else if (act === 'flat') setState({ flat: true, station: 'uebersicht' });
    // ein Klick auf der Tafel „Ausruestung“: die Werkstatt fuehrt ihn aus
    else if (act === 'lo') {
      if (a?.[0] === 'rename') startRename();
      else workshop?.act(a);
    } else if (act === 'sys') {
      const li = [...regionNow('panel').querySelectorAll('#hgx-tp-systems .hgx-slot')].find((el) => el.dataset.row === row);
      if (!li) return;
      const open = state.tab === 'systems' && !!state.hp && li.dataset.ports.split(' ').includes(state.hp);
      setState(open ? { hp: null } : { tab: 'systems', hp: portFor(li, 'systems') });
    } else if (act === 'go' && href) doc.defaultView.location.assign(href);
  }

  // Name des Layouts auf der Tafel tippen: ein echtes Eingabefeld ausserhalb
  // des Bilds nimmt die Tasten (auch Einfuegen und Eingabehilfen), die Tafel
  // zeigt den Text. Enter, Escape oder ein Klick daneben beenden.
  let nameBox = null;
  function startRename() {
    if (!workshop) return;
    if (!nameBox) {
      nameBox = doc.createElement('input');
      nameBox.type = 'text';
      nameBox.maxLength = 60;
      nameBox.autocomplete = 'off';
      nameBox.spellcheck = false;
      nameBox.tabIndex = -1;
      nameBox.setAttribute('aria-label', $('hgl-name')?.getAttribute('aria-label') ?? '');
      Object.assign(nameBox.style, { position: 'absolute', left: '0', top: '0', width: '1px', height: '1px', padding: '0', border: '0', opacity: '0', pointerEvents: 'none', fontSize: '16px' });
      nameBox.addEventListener('input', () => workshop.act(['name', nameBox.value]));
      nameBox.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== 'Escape') return;
        e.preventDefault();
        nameBox.blur();
      });
      nameBox.addEventListener('blur', () => workshop.act(['nameEdit', false]));
      $('hg-canvas').parentElement.append(nameBox);
    }
    nameBox.value = workshop.board()?.name ?? '';
    workshop.act(['nameEdit', 'all']);
    nameBox.focus({ preventScroll: true });
    nameBox.select();
  }

  let viewer = null;
  // Halle je Hangargroesse (stage.ts HALL_OF_SIZE, 14.11.2026). Krisz: „Baue
  // mal alle Gangarten vollständig aus“. Jede Stufe hat die Halle, die das
  // Spiel fuer sie baut; die Buehne laeuft immer mit genau einer (vier Hallen
  // zugleich hielte keine Grafikkarte). hallOf: die Halle fuer ein Fahrzeug,
  // die seiner Stufe oder, ohne eigene, die der Seite; ein Bodenfahrzeug die
  // Halle mit der Werkhalle (stageCfg.werkHalle, seit 28.11.2026 die
  // Large-Halle: der Weg dorthin fuehrt durch ihren Tunnel, ohne Wechsel),
  // ohne sie wie bisher die der Seite.
  // hallNow: mit welcher die Buehne laeuft (null: ohne echte Halle, etwa die
  // leichte Buehne am Telefon). Verlangt ein Schiff eine andere, baut die
  // Seite die Buehne um (umbauen), ohne selbst neu zu laden.
  const hallOf = (id) => {
    const m = stageCfg.models[id];
    return (m && m[3] === 'halle' && m[4] && stageCfg.halls?.[m[4]])
      || (m && m[3] === 'werk' && stageCfg.werkHalle && stageCfg.halls?.[stageCfg.werkHalle])
      || stageCfg.opts.hall || null;
  };
  let hallNow = null;
  // Stellvertreter der Buehne (buehnenHalter, oben): Die Seite spricht nur mit ihm
  const halter = buehnenHalter();
  // buehneNeu(halle): baut eine Buehne mit dieser Halle (startBuehne setzt es;
  // null, solange keine steht, und auf der leichten Buehne, die keine Halle hat)
  let buehneNeu = null;
  const loadEl = $('hg-load');
  const bar = loadEl.querySelector('i');

  // Ankunft (Hangar-Politur 22.11.2026; Krisz: „alles noch sehr alpha vibey“):
  // Beim ersten Laden und beim Hallenwechsel stand ein leeres Bild mit einem
  // 2 px duennen Balken. Jetzt steht dort ein Standbild der Halle
  // (stageCfg.ankunft), darauf Hersteller und Name des Schiffs und drei
  // benannte Schritte: Halle und Schiff fuellen sich je fuer sich aus dem
  // zweiten Argument von onProgress, Licht (Auspacken, Hochladen, erstes
  // Bild) laeuft ohne Groesse, bis das Schiff steht. Dann blendet sie ins
  // Live-Bild. Ein Schiffswechsel in derselben Halle bleibt beim leisen Balken.
  const ankunftEl = $('hg-ankunft');
  const ankunftImg = ankunftEl?.querySelector('img');
  const ankunftSchritte = ankunftEl ? Object.fromEntries([...ankunftEl.querySelectorAll('[data-s]')].map((li) => [li.dataset.s, li])) : {};
  // Stand der Schritte: was einmal geladen war, bleibt es (der Viewer nimmt
  // fertige Dateien aus seiner Liste, dann meldet er null statt 1)
  let ank = null, ankWeg = 0;
  const ankunftBild = (id) => {
    const m = stageCfg.models[id];
    const key = m?.[3] === 'werk' ? 'werk' : hallOf(id)?.id;
    return (key && stageCfg.ankunft?.[key]) || null;
  };
  function ankunftMalen() {
    if (!ank) return;
    const { halle, schiff, licht } = ankunftSchritte;
    const setz = (li, p, an, fertig) => {
      if (!li) return;
      li.style.setProperty('--p', String(Math.max(0, Math.min(1, p))));
      li.toggleAttribute('data-an', an);
      li.toggleAttribute('data-fertig', fertig);
    };
    const hFertig = ank.ohneHalle || ank.halle >= 1, sFertig = ank.schiff >= 1;
    setz(halle, ank.halle, true, hFertig);
    setz(schiff, ank.schiff, hFertig || ank.schiff > 0, sFertig);
    setz(licht, 0, hFertig && sFertig, ank.steht);
  }
  // Name und Hersteller des Schiffs, das kommt; waehlt jemand waehrend der
  // Ankunft ein anderes in derselben Halle, beginnt sein Schritt von vorn
  // Beginnt der Aufruf im Leitstand (Einstieg am Schirm), nennt sie den Ort
  // statt des Schiffs, und ohne das Standbild des Felds: Das erste Bild sitzt
  // vor dem Monitor, nicht ueber dem Feld (Befund vom 23.11.2026 beim Pruefen
  // des Einstiegs: Feld-Standbild mit „Gladius“, waehrend die Leiste schon
  // „Leitstand“ nannte).
  const ankunftLeit = () => state.ort === 'leit';
  function ankunftSchiff(id) {
    const l = id && stageCfg.models[id] ? labelOf(id) : null;
    const leit = ankunftLeit() && ortBtns.find((b) => b.dataset.ort === 'leit')?.textContent.trim();
    ankunftEl.querySelector('.hg-ankunft__m').textContent = leit ? '' : l?.maker ?? '';
    ankunftEl.querySelector('.hg-ankunft__n').textContent = leit || (l?.name ?? '');
    // die Halle beim Namen, wie das Hologramm sie spaeter nennt (gr.*)
    const stufe = stageCfg.models[id]?.[4];
    ankunftEl.querySelector('.hg-ankunft__g').textContent = (stufe && msg('gr')[stufe.toLowerCase()]) || '';
    const wort = ankunftSchritte.schiff?.querySelector('span');
    if (wort) wort.textContent = ankunftSchritte.schiff.dataset[stageCfg.models[id]?.[3] === 'werk' ? 'werk' : 'halle'] ?? wort.textContent;
    if (ank) { ank.schiff = 0; ank.sahSchiff = false; ankunftMalen(); }
  }
  // Mitte des freien Bilds: Links liegt die Schiffsauswahl ueber der Buehne,
  // rechts oft eine Tafel der Seite (Werkhalle, Als Tafel). Der Block steht
  // in der Mitte dazwischen, nicht in der Mitte der Leinwand.
  function ankunftMitte() {
    if (!ankunftEl || ankunftEl.hidden) return;
    const b = ankunftEl.getBoundingClientRect();
    let l = b.left, r = b.right;
    const dock = doc.querySelector('.hg-dock')?.getBoundingClientRect();
    if (dock && dock.width > 0 && dock.right < b.left + b.width / 2 && dock.bottom > b.top) l = Math.max(l, dock.right);
    for (const el of doc.querySelectorAll('.hg-side > *')) {
      const q = el.getBoundingClientRect();
      if (q.width > 0 && q.height > 0 && q.left > b.left + b.width / 2 && getComputedStyle(el).visibility !== 'hidden') r = Math.min(r, q.left);
    }
    ankunftEl.style.setProperty('--ank-dx', `${Math.round((l + r) / 2 - (b.left + b.right) / 2)}px`);
    // und nicht breiter als das freie Bild: bei schmalen Fenstern lag der Block sonst ueber Dock und Tafel
    ankunftEl.style.setProperty('--ank-w', `${Math.max(0, Math.round(r - l))}px`);
  }
  window.addEventListener('resize', ankunftMitte, { passive: true });
  // alt: Hallenwechsel (umbauen). Bis halter.ab() spricht noch die alte
  // Buehne; was sie an Fortschritt meldet, gehoert nicht zur neuen Ankunft.
  function ankunftAn(id, mitHalle, alt = false) {
    if (!ankunftEl) return;
    clearTimeout(ankWeg);
    // ein Ausblenden, das noch auf ruhige Bilder wartet, gilt nicht mehr
    ankTok++;
    ankunftSchiff(id);
    const src = mitHalle && !ankunftLeit() ? ankunftBild(id) : null;
    if (src && ankunftImg) {
      if (ankunftImg.getAttribute('src') !== src) {
        delete ankunftImg.dataset.da;
        ankunftImg.onload = () => { ankunftImg.dataset.da = ''; };
        ankunftImg.src = src;
      }
      ankunftImg.hidden = false;
    } else if (ankunftImg) ankunftImg.hidden = true;
    ankunftEl.toggleAttribute('data-ohne-halle', !mitHalle);
    ank = { halle: 0, schiff: 0, sahHalle: false, sahSchiff: false, ohneHalle: !mitHalle, steht: false, alt };
    ankunftMalen();
    delete ankunftEl.dataset.geht;
    ankunftEl.hidden = false;
    main.dataset.ankunft = 'on';
    ankunftMitte();
    // die Tafel der Seite kann erst nach dem naechsten Bild stehen (Station, Werkhalle)
    requestAnimationFrame(ankunftMitte);
  }
  function ankunftSchritt(teile) {
    if (!ank || !teile || ank.alt) return;
    for (const k of ['halle', 'schiff']) {
      const sah = k === 'halle' ? 'sahHalle' : 'sahSchiff';
      if (teile[k] != null) { ank[k] = Math.max(ank[k], teile[k]); ank[sah] = true; } else if (ank[sah]) ank[k] = 1;
    }
    ankunftMalen();
  }
  // Ausblenden abbrechen und die Ankunft dem naechsten Schiff derselben Halle
  // geben: die Halle steht schon, Schiff und Licht beginnen von vorn
  function ankunftWeiter() {
    ++ankTok;
    clearTimeout(ankWeg);
    delete ankunftEl.dataset.geht;
    ank = { halle: 1, schiff: 0, sahHalle: true, sahSchiff: false, ohneHalle: ankunftEl.hasAttribute('data-ohne-halle'), steht: false, alt: false };
  }
  // steht: das Schiff steht, die Schritte enden gefuellt; sonst (Fehler,
  // Abbruch) geht die Ankunft, wie sie ist. sofort: ohne Ausblenden.
  // Steht das Schiff, blendet sie erst, wenn das Bild ruhig laeuft: Gleich
  // nach dem ersten Bild stand es am PC jedes Mal rund 0,4 s (Messung vom
  // 22.11.2026), und mitten im Ueberblenden sah das aus wie ein Ruckeln des
  // Hangars. ANK_RUHIG Bilder hintereinander unter ANK_BILD ms, hoechstens
  // ANK_WARTE ms gewartet (ohne Grafikkarte ist kein Bild so schnell).
  // eilig: ohne auf ruhige Bilder zu warten. Im Leitstand steht die Kamera
  // still vor dem Monitor, und die Anmeldung am Schirm wartet, bis die
  // Ankunft weg ist (nachAnkunft): Sonst lag sie bis gut 2 s darueber.
  const ANK_RUHIG = 8, ANK_BILD = 40, ANK_WARTE = 1500;
  let ankTok = 0;
  const ankWarten = [];
  const nachAnkunft = (f) => { if (ankunftEl && !ankunftEl.hidden) ankWarten.push(f); else f(); };
  function ankunftAus({ steht = false, sofort = false, eilig = false } = {}) {
    if (!ankunftEl || ankunftEl.hidden) return;
    if (ank && steht) { ank.halle = ank.schiff = 1; ank.steht = true; ankunftMalen(); }
    ank = null;
    clearTimeout(ankWeg);
    const tok = ++ankTok;
    const fort = () => { ankunftEl.hidden = true; delete ankunftEl.dataset.geht; delete main.dataset.ankunft; for (const r of ankWarten.splice(0)) r(); };
    if (sofort || reduce) { fort(); return; }
    const blenden = () => {
      if (tok !== ankTok) return;
      ankunftEl.dataset.geht = '';
      ankWeg = setTimeout(() => { if (tok === ankTok) fort(); }, 650);
    };
    if (!steht || eilig) { blenden(); return; }
    let n = 0, last = performance.now();
    const t0 = last;
    const tick = (t) => {
      if (tok !== ankTok) return;
      n = t - last < ANK_BILD ? n + 1 : 0;
      last = t;
      if (n >= ANK_RUHIG || t - t0 > ANK_WARTE) blenden();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // Drehen (Hangar-Modus, Politur 23.11.2026): Solange man die Kamera zieht
  // oder zoomt, tritt der Seitenkopf zurueck (data-dreh, CSS in
  // HangarPage.astro), wie die Tafeln in der Halle (MOVE_K in
  // hangar-holo3d.js). Ein Klick ohne Weg zaehlt nicht; nach dem Loslassen
  // kommt der Kopf wieder.
  {
    const box = $('hg-canvas');
    let x0 = 0, y0 = 0, unten = false, uhr = 0;
    const an = () => { clearTimeout(uhr); main.dataset.dreh = 'on'; };
    // Die Uhr nimmt den Zustand nur, solange keine Taste unten ist: ein
    // zweites Ziehen kurz nach dem ersten (oder das Rad waehrend des Ziehens)
    // liess ihn sonst mitten im Ziehen fallen; pointerdown haelt sie an.
    const aus = (ms) => { clearTimeout(uhr); uhr = setTimeout(() => { if (!unten) delete main.dataset.dreh; }, ms); };
    box?.addEventListener('pointerdown', (e) => { clearTimeout(uhr); unten = true; x0 = e.clientX; y0 = e.clientY; }, { passive: true });
    box?.addEventListener('pointermove', (e) => { if (unten && !main.dataset.dreh && Math.hypot(e.clientX - x0, e.clientY - y0) > 6) an(); }, { passive: true });
    // Verlaesst der Fokus das Fenster mitten im Ziehen, kommt kein pointerup:
    // blur gilt dann als Loslassen, sonst bliebe der Kopf zurueckgetreten
    for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, () => { if (!unten) return; unten = false; if (main.dataset.dreh) aus(500); }, { passive: true });
    box?.addEventListener('wheel', () => { an(); aus(700); }, { passive: true });
  }

  // show() loest auch auf, wenn ein neueres show() es ueberholt hat: nur der
  // eigene Zaehler sagt, ob das Modell dieser Auswahl wirklich steht.
  let showTok = 0;
  // wunsch: das zuletzt verlangte Fahrzeug; ein Umbau zeigt am Ende dieses
  let wunsch = null, umbau = false;
  function viewerShow(id) {
    wunsch = id;
    // ohne Buehne und waehrend eines Umbaus nur der Wunsch: Der Umbau zeigt ihn am Ende.
    // Die Ankunft nennt ihn schon jetzt (eine andere Halle bringt der Umbau mit ankunftAn).
    if (!viewer || umbau) { if (ank && !ankunftEl.hidden) ankunftSchiff(id); return; }
    const hallWant = hallOf(id)?.id ?? null;
    if (hallNow && hallWant && hallWant !== hallNow && buehneNeu) { umbauen(); return; }
    const my = ++showTok;
    placed = null;
    syncMarks();
    // Ist die Ankunft noch zu sehen, gilt sie dem neuen Schiff, auch wenn sie
    // fuer das vorige schon ausblendete (ank null): sie bleibt, bis es steht
    if (ankunftEl && !ankunftEl.hidden) { if (!ank) ankunftWeiter(); ankunftSchiff(id); }
    const [glb, tex, maker, ort, hangar] = stageCfg.models[id];
    // Der Balken beginnt fuer jedes Schiff bei null. Wie bei der Bucht zeigt
    // der Zeitgeber eines ueberholten show() nichts mehr an; sein finally
    // blendet nur aus, was ihm gehoert.
    bar.style.setProperty('--p', '0%');
    // Nur ein leiser Balken ohne Wort, und erst wenn das Laden spuerbar
    // dauert: ein schneller Wechsel zeigt gar nichts.
    const t = setTimeout(() => { if (my === showTok) loadEl.hidden = false; }, 1200);
    // sitz: Der Aufruf beginnt im Leitstand, das erste Bild wartet dafuer laenger auf die Halle (startSitz)
    let ankLeit = false;
    viewer.show(glb, { maker, tex, ort, id, hangar, label: labelOf(id), sitz: startSitz })
      .then(() => {
        if (my !== showTok) return;
        placed = id;
        laufPhase('steht');
        fitKey = '';
        paintKey = '';
        syncMarks();
        applyFit();
        applyPaintSel();
        // der Leitstand aus der Adresse oder von der Werkhalle aus: jetzt
        // steht das Schiff. Die Kamera sitzt vor dem Monitor, die Ankunft
        // geht gleich (die Anmeldung am Schirm wartet auf sie, onPlace).
        if (state.ort === 'leit') {
          applyOrt();
          ankLeit = true;
          ankunftAus({ steht: true, eilig: true });
        }
      })
      .catch((e) => {
        if (my !== showTok) return;
        grund(modelErr, e);
        modelErr.hidden = false;
        meldungPlatz();
        console.warn('[hangar] Modell nicht geladen', e);
      })
      .finally(() => {
        clearTimeout(t);
        if (my !== showTok) return;
        loadEl.hidden = true;
        standbildWeg();
        if (!ankLeit) ankunftAus({ steht: placed === id });
      });
  }

  // Hallenwechsel ohne Neuladen (14.11.2026): Verlangt ein Schiff die Halle
  // einer anderen Stufe, wird die Buehne abgebaut und mit der neuen Halle neu
  // aufgebaut. Zwei Hallen zugleich hielte kein Grafikspeicher: erst geht die
  // alte (ihr Zeichenkontext gleich mit), dann laedt die neue. Die Seite
  // bleibt stehen, mit Auswahl, Tafeln und allem, was nicht in der Adresse
  // steht. Ueber der Luecke liegt das letzte Bild der alten Halle, abgedunkelt
  // (standbild), bis das Schiff in der neuen steht. Waehlt jemand waehrenddessen
  // weiter, zeigt der Umbau am Ende das zuletzt gewaehlte Schiff und baut
  // noch einmal um, wenn es wieder eine andere Halle verlangt.
  const canvasBox = $('hg-canvas');
  let standbild = null;
  // so lange wartet der Umbau auf das Standbild der alten Buehne (ms)
  const STANDBILD_MS = 350;
  function standbildWeg(sofort = false) {
    // das Wort unter dem Ladebalken gilt nur dem Umbau
    delete loadEl.dataset.umbau;
    const el = standbild;
    if (!el) return;
    standbild = null;
    if (sofort || reduce) { el.remove(); return; }
    el.dataset.geht = '';
    setTimeout(() => el.remove(), 600);
  }
  // Was die Buehne kann, sagt jede neu: Stationen in 3D und einen Leitstand
  // hat nicht jede Halle. Ohne Leitstand gilt ein ?ort=leit nicht.
  function buehneKann(v) {
    stage3d = v.canStation?.() === true;
    stageOrte = stage3d && v.canPlace?.('leit') === true;
    ortOhneBuehne = false;
    if (!stageOrte && state.ort === 'leit') setState({ ort: 'halle' });
  }
  // Hat die Buehne ihren Zeichenkontext verloren (onLost unten: Meldung,
  // data-lost, Waechter), baut niemand um. Der Umbau naehme der alten Buehne
  // das Wort, bevor sie die Rueckkehr des Kontexts melden kann (halter.ab),
  // die Seite luede also nie neu, und unter der Meldung stuende eine neue
  // Buehne, die niemand sieht und die der Waechter nicht gezaehlt hat. Das
  // Schiff steht in der Adresse: Das Neuladen von onLost zeigt es in seiner
  // Halle. Gefragt wird vor jedem Durchgang und noch einmal nach dem Warten
  // auf das Standbild, der letzten Pause vor dem Abbau.
  const verloren = () => main.dataset.lost === 'on';
  const umbauAus = () => { umbau = false; standbildWeg(true); ankunftAus({ sofort: true }); loadEl.hidden = true; };
  async function umbauen() {
    if (umbau) return;
    umbau = true;
    try {
      for (;;) {
        // Erst abwarten, was die Buehne dem Horcher nachreicht: Verlor sie ihren
        // Zeichenkontext schon waehrend ihres Aufbaus, erfaehrt die Seite es als
        // Mikroaufgabe, gleich nachdem sie zuhoert (onLost in hangar-viewer.js,
        // gesetzt von halter.auf am Ende des vorigen Durchgangs). Ohne das
        // fragte der naechste Durchgang zu frueh, baute, liegt das Standbild
        // schon, die verlorene Buehne ohne Pause ab (halter.ab nimmt ihr das
        // Wort), und weder die Seite noch der Waechter erfuehren vom Verlust.
        await null;
        if (verloren()) { umbauAus(); return; }
        const halle = hallOf(wunsch);
        // ein show(), das noch laeuft, gehoert der alten Buehne
        showTok++;
        placed = null;
        syncMarks();
        modelErr.hidden = true;
        bar.style.setProperty('--p', '0%');
        // der Balken nennt den Hallenwechsel beim Wort (.hg-load[data-umbau] em), bis das Schiff steht
        loadEl.dataset.umbau = '';
        loadEl.hidden = false;
        // die neue Halle kuendigt sich an: ihr Bild, der Name des gewaehlten Schiffs
        ankunftAn(wunsch, !!halle, true);
        if (!standbild) {
          // Hoechstens kurz darauf warten: Mit Grafikkarte steht es sofort, ohne
          // sie (Software-GL) kaeme es zu spaet, dann geht der Umbau ohne.
          const bild = await Promise.race([Promise.resolve(viewer?.still?.() ?? null).catch(() => null), new Promise((r) => setTimeout(r, STANDBILD_MS, null))]);
          if (bild && !standbild) {
            bild.className = 'hg-still';
            bild.setAttribute('aria-hidden', 'true');
            canvasBox.append(standbild = bild);
          }
          if (verloren()) { umbauAus(); return; }
        }
        viewer = null;
        halter.ab();
        if (ank) ank.alt = false;
        // der Ort der alten Buehne gilt nicht mehr: Fenster des Terminals zu, bis die neue ihren nennt
        onPlace({ ort: 'halle', state: 'an', rect: null });
        // was der alten Buehne gehoerte: ihr Hologramm und die Tafeln, die sie zeigte
        delete main.dataset.holo;
        holoKey = '';
        hallNow = halle?.id ?? null;
        laufLaden();
        const roh = await buehneNeu(halle);
        viewer = halter.auf(roh);
        if (lauf) { lauf.stufe = roh.quality().start; offenSetzen(); }
        grafikMalen?.(roh.quality());
        buehneKann(viewer);
        if ((hallOf(wunsch)?.id ?? null) === hallNow) break;
      }
    } catch (e) {
      umbau = false;
      standbildWeg(true);
      ankunftAus({ sofort: true });
      noStage('failed', e);
      return;
    }
    umbau = false;
    viewerShow(wunsch);
    paintStation();
  }

  // Waechter gegen die Neu-Lade-Schleife (waechterStand, waechterAbbruch oben).
  // Der Stand liegt im Speicher des Geraets, der Vermerk „Lauf offen“ in dem
  // der Registerkarte: er steht, solange die Buehne laeuft und die Seite
  // sichtbar ist, und geht beim Verlassen und im Hintergrund. Findet ein
  // Start ihn vor, ist der vorige Lauf abgebrochen, es sei denn, die
  // Registerkarte wurde verdoppelt (der Vermerk wird mitkopiert): dann
  // meldet sich der noch laufende Lauf ueber den Kanal.
  const STAND_KEY = 'vb.hangar.waechter', OFFEN_KEY = 'vb.hangar.offen', LAEUFE_KEY = 'vb.hangar.laeufe', ANLAUF_KEY = 'vb.hangar.anlauf';
  const lies = (wo, key) => { try { return wo().getItem(key); } catch { return null; } };
  function standSchreiben(stand) {
    try {
      if (stand.ab === null && stand.deckel === null) localStorage.removeItem(STAND_KEY);
      else localStorage.setItem(STAND_KEY, waechterText(stand));
      return true;
    } catch { return false; }
  }
  // Telefon wie SMALL im Viewer (schmal oder Touch): dort senkt schon der
  // erste Abbruch (WAECHTER oben).
  const TELEFON = window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  const WIE = { seite: 'Seite neu gestartet', kontext: 'Zeichenkontext verloren', start: 'mehrere Starts, keiner stand' };
  // Die Starts der Buehne an diesem Telefon (waechterAnlauf): Jeder Start
  // traegt sich mit der Kennung seines Laufs ein; steht die Buehne
  // WAECHTER.anlauf.ruhe lang, nimmt sie ihn und alle davor heraus
  // (anlaufRuhe), und wer die Seite von sich aus verlaesst (pagehide) oder in
  // den Hintergrund legt, nimmt seinen Eintrag ebenfalls heraus. Was stehen
  // bleibt, sind Starts, die ohne Abschied endeten. Ein gezaehlter Abbruch
  // leert die Liste, und was die Seite selbst neu laedt (Grafik-Schalter,
  // Knoepfe), auch. Im Hintergrund traegt sich nichts ein: Kommt die Seite
  // wieder nach vorn, bevor ihr Lauf geruht hat, steht ihr Start wieder da.
  let meinStart = null;
  const anlaufWeg = () => { meinStart = null; try { localStorage.removeItem(ANLAUF_KEY); } catch { /* ohne Speicher gab es keine Liste */ } };
  const anlaufSchreiben = (rest) => {
    if (rest.length) localStorage.setItem(ANLAUF_KEY, waechterAnlaufText(rest));
    else localStorage.removeItem(ANLAUF_KEY);
  };
  function anlaufSetzen() {
    if (!TELEFON || !lauf || lauf.ruht || meinStart || doc.hidden) return;
    try {
      const e = { id: lauf.id, t: Date.now() };
      anlaufSchreiben([...waechterAnlauf(localStorage.getItem(ANLAUF_KEY), e.t).filter((x) => x.id !== e.id), e]);
      meinStart = e;
    } catch { meinStart = null; }
  }
  function anlaufAbschied() {
    if (!meinStart) return;
    const id = meinStart.id;
    meinStart = null;
    try { anlaufSchreiben(waechterAnlauf(localStorage.getItem(ANLAUF_KEY), Date.now()).filter((e) => e.id !== id)); } catch { /* dann bleibt der Eintrag und verfaellt mit der Frist */ }
  }
  // Der Lauf steht WAECHTER.anlauf.ruhe lang, das Geraet traegt ihn: Sein
  // Start und alle davor zaehlen nicht mehr. Spaetere bleiben: Sie gehoeren
  // anderen Registerkarten, ueber die dieser Lauf nichts sagt.
  function anlaufRuhe() {
    if (!lauf) return;
    lauf.ruht = true;
    meinStart = null;
    const { id, t0 } = lauf;
    try { anlaufSchreiben(waechterAnlauf(localStorage.getItem(ANLAUF_KEY), Date.now()).filter((e) => e.id !== id && e.t > t0)); } catch { /* dann verfallen sie mit der Frist */ }
  }
  // Ein Abbruch in der Stufe stufe: vermerken, und was der Besucher von Hand
  // gewaehlt hatte, gilt nicht weiter, wenn der Deckel darunter liegt.
  // wie: 'seite' oder 'kontext', phase: wie weit der Lauf war (beides fuer die Spur).
  // mehr: { dauer, bilder } fuer die Spur, wenn die Seite sie kennt (waechterAbbruch)
  function abbruch(stufe, wie, phase, mehr = null) {
    const vor = waechterStand(lies(() => localStorage, STAND_KEY), Date.now());
    const stand = waechterAbbruch(vor, Date.now(), stufe, { sofort: TELEFON, phase, wie, ...mehr });
    const ok = standSchreiben(stand);
    if (stand.deckel && GRAFIK && (stand.deckel === 'aus' || WAECHTER.stufen.indexOf(GRAFIK) > WAECHTER.stufen.indexOf(stand.deckel))) {
      try { localStorage.removeItem(GRAFIK_KEY); } catch { /* dann gilt der Deckel ueber der Wahl */ }
    }
    // gezaehlt ist gezaehlt: die Starts davor zaehlen kein zweites Mal
    anlaufWeg();
    console.warn(`[hangar] Abbruch der Buehne (${WIE[wie] ?? wie}, Stufe ${stufe ?? 'unbekannt'}, ${phase ?? 'Phase unbekannt'}): ${stand.deckel === vor.deckel ? 'vermerkt' : `Deckel ${stand.deckel}`}${ok ? '' : ', ohne Speicher nicht gemerkt'}`);
    return ok ? stand : null;
  }
  let lauf = null;
  let kanal = null;
  try { kanal = typeof BroadcastChannel === 'function' ? new BroadcastChannel('vb.hangar.lauf') : null; } catch { kanal = null; }
  kanal?.addEventListener('message', (e) => {
    if (lauf && e.data?.frage === lauf.id) kanal.postMessage({ lebt: lauf.id });
  });
  // Fragt, ob der Lauf id in einer anderen Registerkarte noch laeuft
  const lebtNoch = (id) => new Promise((done) => {
    if (!kanal) { done(false); return; }
    const t = setTimeout(() => { kanal.removeEventListener('message', on); done(false); }, 300);
    const on = (e) => {
      if (e.data?.lebt !== id) return;
      clearTimeout(t);
      kanal.removeEventListener('message', on);
      done(true);
    };
    kanal.addEventListener('message', on);
    kanal.postMessage({ frage: id });
  });
  // Die offenen Laeufe im Speicher des Geraets (waechterLaeufe): lesen,
  // aendern, schreiben. Nur mit Kanal: ohne ihn kann kein Start sagen, ob ein
  // dort vermerkter Lauf in einer anderen Registerkarte noch laeuft. Und nur
  // am Telefon (GERAET): Dort ist eine Registerkarte zu sehen, und ein Lauf,
  // der im Vordergrund vermerkt wurde und sich nicht abgemeldet hat, ist
  // abgebrochen. Am PC stehen Fenster nebeneinander, und eines, das gerade
  // laedt, antwortet dem Kanal nicht in der Frist: Ein zweites Fenster
  // hielte es fuer tot (nachgestellt beim Review zu PR 363). Dort bleibt es
  // beim Vermerk der Registerkarte, den der Browser beim Neuladen behaelt.
  // true: geschrieben.
  const GERAET = TELEFON && !!kanal;
  function laeufeAendern(fn) {
    if (!GERAET) return false;
    try {
      const l = fn(waechterLaeufe(localStorage.getItem(LAEUFE_KEY), Date.now()));
      if (l.length) localStorage.setItem(LAEUFE_KEY, waechterLaeufeText(l));
      else localStorage.removeItem(LAEUFE_KEY);
      return true;
    } catch { return false; /* ohne Speicher bleibt der Vermerk der Registerkarte */ }
  }
  // unter welcher Kennung der Vermerk dieser Seite im Speicher des Geraets steht
  let offenId = null;
  const offenWeg = () => {
    try { sessionStorage.removeItem(OFFEN_KEY); } catch { /* ohne Speicher gab es keinen Vermerk */ }
    if (!offenId) return;
    const id = offenId;
    offenId = null;
    laeufeAendern((l) => l.filter((e) => e.id !== id));
  };
  function offenSetzen() {
    if (!lauf || doc.hidden) return;
    const e = { id: lauf.id, t: Date.now(), stufe: lauf.stufe, phase: lauf.phase };
    // g: Der Lauf steht auch im Speicher des Geraets; sein Abbruch gehoert
    // dann dem Start, der ihn dort herausnimmt (waechterAnspruch).
    const g = laeufeAendern((l) => [...l.filter((x) => x.id !== e.id), e]) ? 1 : 0;
    if (g) offenId = e.id;
    try { sessionStorage.setItem(OFFEN_KEY, JSON.stringify({ v: WAECHTER.v, ...e, g })); } catch { /* dann zaehlt der Vermerk im Speicher des Geraets */ }
  }
  // Ein Lauf, der mit einer Meldung endet (kein Start, Kontext verloren), ist
  // kein Start, der ohne Abschied endete: Er nimmt sich aus der Liste.
  function laufEnde() { lauf = null; offenWeg(); anlaufAbschied(); }
  // Wie weit der Lauf ist (WAECHTER.phasen), nur vorwaerts: 'laden' bis die
  // Dateien da sind, 'bauen' bis das erste Schiff steht, dann 'steht'.
  function laufPhase(phase) {
    if (!lauf || WAECHTER.phasen.indexOf(phase) <= WAECHTER.phasen.indexOf(lauf.phase)) return;
    lauf.phase = phase;
    lauf.seit = Date.now();
    offenSetzen();
    // Steht die Buehne WAECHTER.anlauf.ruhe lang, traegt das Geraet sie: Die
    // Starts bis zu ihrem eigenen zaehlen nicht mehr (anlaufRuhe).
    if (phase === 'steht') {
      const id = lauf.id;
      setTimeout(() => { if (lauf?.id === id) anlaufRuhe(); }, WAECHTER.anlauf.ruhe);
    }
  }
  // Hallenwechsel: Die Buehne laedt wieder, und der Vermerk des Laufs sagt es
  // (bricht die Seite jetzt ab, war es beim Laden).
  function laufLaden() {
    if (!lauf) return;
    lauf.phase = 'laden';
    offenSetzen();
  }
  // Seit wann die Seite sichtbar ist (0: im Hintergrund, 1: seit dem Start).
  // Einer Seite im Hintergrund nimmt das Telefon den Zeichenkontext auch ohne
  // Not, und sie erfaehrt es erst beim Zurueckkommen: Das ist kein Abbruch
  // (imVordergrund). Ein Verlust gleich nach dem Start zaehlt dagegen.
  let sichtbarSeit = doc.hidden ? 0 : 1;
  const imVordergrund = () => sichtbarSeit > 0 && Date.now() - sichtbarSeit >= 5000;
  window.addEventListener('pagehide', () => { offenWeg(); anlaufAbschied(); });
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    sichtbarSeit = doc.hidden ? 0 : Date.now();
    offenSetzen();
    anlaufSetzen();
  });
  // Im Hintergrund gehen Vermerk und Start: Was dort mit der Seite geschieht,
  // ist kein Abbruch der Buehne, und eine Registerkarte, die das Telefon im
  // Hintergrund anhaelt, koennte ihren Start sonst nie mehr herausnehmen.
  doc.addEventListener('visibilitychange', () => {
    sichtbarSeit = doc.hidden ? 0 : Date.now();
    if (doc.hidden) { offenWeg(); anlaufAbschied(); } else { offenSetzen(); anlaufSetzen(); }
  });
  // Der Vermerk bleibt frisch, solange der Lauf zu sehen ist: Sonst gaelte
  // er nach WAECHTER.frisch als alt, und ein Abbruch nach langem Ansehen
  // zaehlte nicht. offenSetzen tut ohne Lauf und im Hintergrund nichts.
  setInterval(offenSetzen, WAECHTER.puls);
  // Deckel fuer diesen Start: null, eine Stufe oder 'aus'. Zaehlt vorher den
  // Abbruch des vorigen Laufs, wenn dessen Vermerk noch steht. Konnte er
  // nicht gemerkt werden (der Speicher des Geraets nimmt nichts an, der der
  // Registerkarte schon), bleibt die Buehne fuer dieses Laden aus: Sonst
  // zaehlte kein Abbruch, und die Schleife liefe weiter. Der Knopf oder ein
  // Neuladen von Hand versucht es wieder, einmal je Mal.
  // Vermerkt sind Laeufe an zwei Orten: im Speicher der Registerkarte (der
  // eigene vorige Lauf) und am Telefon in dem des Geraets (alle offenen, seit
  // v 3). Wer
  // davon nicht mehr lebt, ist abgebrochen; gezaehlt wird je Start einer.
  // Findet sich keiner, zaehlen am Telefon die Starts (waechterBefund), ohne
  // die, deren Lauf noch lebt.
  // Nach der Frage an den Kanal liest der Start beide Listen noch einmal und
  // zaehlt im selben Zug: Ein toter Lauf, den ein anderer Start inzwischen
  // aus dem Speicher des Geraets genommen hat, ist dort gezaehlt
  // (waechterAnspruch), und Starts, die der andere dabei geleert hat, zaehlen
  // nicht noch einmal. Eine Sperre ueber Registerkarten hinweg (Web Locks)
  // gibt es hier mit Absicht nicht: Wartete ein Start hinter einer
  // Registerkarte, die das Telefon im Hintergrund angehalten hat, bliebe die
  // Buehne aus.
  async function waechterStart() {
    const now = Date.now();
    const offen = waechterOffen(lies(() => sessionStorage, OFFEN_KEY), now);
    const laeufe = GERAET ? waechterLaeufe(lies(() => localStorage, LAEUFE_KEY), now) : [];
    const vermerkt = [...(offen ? [offen] : []), ...laeufe.filter((e) => e.id !== offen?.id)];
    const anlauf = TELEFON ? waechterAnlauf(lies(() => localStorage, ANLAUF_KEY), now) : [];
    // jede Kennung einmal fragen: Vermerk und Start eines Laufs teilen sie
    const ids = [...new Set([...vermerkt, ...anlauf].map((e) => e.id))];
    const antwort = await Promise.all(ids.map((id) => lebtNoch(id)));
    const lebt = ids.filter((_, i) => antwort[i]);
    const tot = vermerkt.filter((e) => !lebt.includes(e.id));
    const meine = waechterAnspruch({ tot, offen, imGeraet: GERAET ? waechterLaeufe(lies(() => localStorage, LAEUFE_KEY), Date.now()) : null });
    if (tot.length) {
      if (offen && tot.includes(offen)) { try { sessionStorage.removeItem(OFFEN_KEY); } catch { /* dann gab es ihn nicht */ } }
      laeufeAendern((l) => l.filter((e) => !tot.some((x) => x.id === e.id)));
    }
    // was in der Wartezeit dazukam, ist ein Start von eben und lebt
    const starts = TELEFON ? waechterAnlauf(lies(() => localStorage, ANLAUF_KEY), Date.now()).filter((e) => ids.includes(e.id)) : [];
    const was = waechterBefund({ tot: meine, anlauf: starts, lebt, telefon: TELEFON });
    if (was && !abbruch(was.stufe, was.wie, was.phase)) return 'aus';
    return waechterStand(lies(() => localStorage, STAND_KEY), Date.now()).deckel;
  }

  // Ohne Buehne gibt es nichts zu drehen: Zuruecksetzen und Bedienhinweis gehen mit.
  // why waehlt den Text (data-blocked, -soft, -failed an #hg-fallback), ohne
  // passenden Text bleibt der allgemeine; die Konsole nennt die Ursache.
  const fallback = $('hg-fallback');
  // Kleine Zeilen unter einer Meldung der Buehne (eine je Eintrag); ersetzt die vorigen
  function notiz(el, zeilen) {
    el.querySelector('.hgx-spur')?.remove();
    if (!zeilen.length) return;
    const box = doc.createElement('small');
    box.className = 'hgx-spur';
    for (const z of zeilen) {
      const row = doc.createElement('span');
      row.textContent = z;
      box.append(row);
    }
    el.append(box);
  }
  // Der technische Grund eines Fehlers als kleine Zeile unter der Meldung:
  // Vom Telefon kommt keine Konsole zurueck, und „konnte nicht geladen
  // werden“ allein sagt nicht, woran es lag. Adressen kuerzt er auf den
  // Dateinamen.
  function grund(el, e) {
    const text = String(e?.message ?? e ?? '').replace(/\bhttps?:\/\/[^\s"'<>]*\/([^\s"'<>/?#]+)[^\s"'<>]*/g, '$1').replace(/\s+/g, ' ').trim().slice(0, 140);
    notiz(el, text && el.dataset.grund ? [`${el.dataset.grund} ${text}`] : []);
  }
  // Schmal stehen die Meldungen der Buehne an ihrem Fuss und der Titelblock
  // oben. Mit Knopf, Verlauf oder Grund ist eine Meldung hoeher als der Platz
  // dazwischen und laege ueber den Knoepfen des Titels: Dann waechst die
  // Buehne um das, was fehlt, und geht mit der Meldung wieder zurueck.
  // offset* wie bei cover(): der Titel faehrt beim Wechsel mit translateY ein.
  // Liest nur das Dokument (keine Namen von weiter unten): showShip() ruft
  // sie auch.
  function meldungPlatz() {
    const fb = $('hg-fallback'), buehne = fb.parentElement, title = doc.querySelector('.hg-title');
    buehne.style.minHeight = '';
    if (!title || !window.matchMedia('(max-width: 760px)').matches) return;
    const oben = title.offsetTop + title.offsetHeight - $('hg-canvas').offsetTop + 12;
    let need = 0;
    for (const el of [fb, $('hgx-modelerr')]) {
      // unten: Abstand zum Fuss der Buehne, wie ihn das Stilblatt setzt
      if (el && !el.hidden) need = Math.max(need, oben + el.offsetHeight + (parseFloat(getComputedStyle(el).bottom) || 0));
    }
    if (need > buehne.offsetHeight) buehne.style.minHeight = `${Math.ceil(need)}px`;
  }
  window.addEventListener('resize', meldungPlatz, { passive: true });
  // Leichte Ansicht (waechterLeicht): Die Zeile #hgx-leicht sagt, dass das
  // Schiff in der gebauten Halle steht und warum; ihr Knopf hebt den Deckel
  // auf und laedt die volle Halle. data-leicht an der Seite fuer Stil und
  // Pruefer.
  const leichtEl = $('hgx-leicht');
  // Kleine Zeilen zu einem Stand des Waechters: die letzten `letzte` Abbrueche
  // (Stufe, Phase, Art) und das Geraet. Welches Telefon es ist und wo die
  // Halle abbrach, sagt sonst nur sein Besitzer.
  function spurZeilen(stand, letzte = WAECHTER.spur) {
    const stufenWort = (k) => $('hgx-gfx')?.querySelector(`option[value="${k}"]`)?.textContent ?? '';
    const zeilen = waechterVerlauf((stand.spur ?? []).slice(-letzte), (k) => (WAECHTER.stufen.includes(k) ? stufenWort(k) : fallback.dataset[`spur${k[0].toUpperCase()}${k.slice(1)}`] ?? ''));
    const geraet = waechterGeraet(navigator.userAgent, { w: window.screen?.width, h: window.screen?.height, dpr: window.devicePixelRatio });
    return [
      ...(zeilen.length && fallback.dataset.spur ? [fallback.dataset.spur, ...zeilen] : []),
      ...(geraet && fallback.dataset.geraet ? [`${fallback.dataset.geraet} ${geraet}`] : []),
    ];
  }
  function leichtZeigen() {
    main.dataset.leicht = 'on';
    // die Orte am Telefon gelten nur der echten Halle (telOrte)
    paintStation();
    if (!leichtEl) return;
    leichtEl.hidden = false;
    notiz(leichtEl, spurZeilen(waechterStand(lies(() => localStorage, STAND_KEY), Date.now()), 2));
  }
  function leichtWeg() {
    const war = main.dataset.leicht === 'on';
    delete main.dataset.leicht;
    if (war) paintStation();
    if (leichtEl) leichtEl.hidden = true;
  }
  $('hgx-leicht-voll')?.addEventListener('click', () => {
    standSchreiben({ ab: null, deckel: null, seit: 0 });
    anlaufWeg();
    location.reload();
  });
  function noStage(why, detail) {
    loadEl.hidden = true;
    standbildWeg(true);
    ankunftAus({ sofort: true });
    delete main.dataset.holo;
    laufEnde();
    leichtWeg();
    // ohne Buehne keine Stationen in der Halle: die Tafeln der Seite gelten
    // und keine Orte: ein ?ort=leit aus der Adresse faellt zurueck aufs Feld
    const telWar = telOrte();
    ortOhneBuehne = true;
    if (stage3d !== false || stageOrte !== false) {
      stage3d = false; stageOrte = false;
      queueMicrotask(() => { if (state.ort === 'leit') setState({ ort: 'halle' }); else paintStation(); });
    } else if (telWar) queueMicrotask(paintStation);
    if (why && fallback.dataset[why]) fallback.textContent = fallback.dataset[why];
    // Vom Waechter abgestellt: ein Knopf versucht es in der niedrigen Stufe,
    // darunter die Spur der Abbrueche (sie bleibt ueber den Versuch stehen)
    if (why === 'crash' && fallback.dataset.retry) {
      const stand = waechterStand(lies(() => localStorage, STAND_KEY), Date.now());
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'hgx-retry';
      b.textContent = fallback.dataset.retry;
      // Ohne Speicher laedt der Knopf trotzdem neu: ein Versuch je Druck
      b.addEventListener('click', () => {
        standSchreiben({ ab: null, deckel: 'niedrig', seit: Date.now(), spur: stand.spur });
        anlaufWeg();
        location.reload();
      });
      fallback.append(b);
      // Darunter die Spur der Abbrueche und das Geraet
      notiz(fallback, spurZeilen(stand));
    }
    // Nicht gestartet: der Grund in Kurzform darunter
    if (why === 'failed') grund(fallback, detail);
    fallback.hidden = false;
    meldungPlatz();
    $('hg-reset').hidden = true;
    const hint = doc.querySelector('.hg-hint');
    if (hint) hint.hidden = true;
    console.warn(`[hangar] ohne 3D-Ansicht: ${why || 'kein WebGL2'}`, detail ?? '');
  }
  // Ohne GPU zeichnet der Browser WebGL in Software: gemessen knapp 11 s je
  // Bild (SwiftShader, 1280x720), und die ganze Seite steht, Panel und Dock
  // mit. Dann gilt der Rueckfall, Werte, Dock und Flotte bleiben bedienbar.
  // failIfMajorPerformanceCaveat lehnt den Software-Rueckfall ab; ein per
  // Schalter erzwungener SwiftShader meldet sich nur ueber seinen Namen.
  // Der Name des Chips geht an den Viewer: Er waehlt danach die
  // Leistungsstufe (pickQuality in hangar-viewer.js).
  const SOFT_GL = /swiftshader|llvmpipe|softpipe|software|basic render/i;
  let gpuName = '';
  // Was der Buehne fehlt: '' nichts, 'none' WebGL2 kennt der Browser nicht,
  // 'blocked' WebGL2 gibt es, aber keinen Kontext. So antwortet Chrome, wenn
  // die Seite den Grafiktreiber einmal zurueckgesetzt hat: Er sperrt sie bis
  // zum Neustart des Browsers („Web page caused context loss and was
  // blocked“). Gibt es den Kontext nur ohne den Vorbehalt: 'soft', wenn der
  // Name nach Software klingt, sonst 'caveat' (ein Chip, den der Browser nur
  // bremst, etwa ein Treiber auf seiner Sperrliste; allgemeiner Text).
  let gpuWhy = '';
  const chipOf = (gl) => {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  };
  function gpuMiss() {
    if (typeof WebGL2RenderingContext === 'undefined') return 'none';
    try {
      const c = doc.createElement('canvas');
      c.addEventListener('webglcontextcreationerror', (e) => { gpuWhy = e.statusMessage || gpuWhy; });
      const gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
      if (!gl) {
        const any = doc.createElement('canvas').getContext('webgl2');
        if (!any) return 'blocked';
        gpuWhy = chipOf(any);
        return SOFT_GL.test(gpuWhy) ? 'soft' : 'caveat';
      }
      gpuName = gpuWhy = chipOf(gl);
      return SOFT_GL.test(gpuName) ? 'soft' : '';
    } catch (e) {
      gpuWhy = String(e?.message || e);
      return 'blocked';
    }
  }
  // Grafik-Schalter: Automatisch zeigt dahinter die Stufe, die gerade
  // laeuft (sinkt sie beim Nachregeln, wandert die Anzeige mit). Eine Wahl
  // gilt ab dem naechsten Laden, weil Lampen, Texturen und Moebel beim Laden
  // entstehen; die Seite laedt deshalb gleich neu.
  let grafikMalen = null;
  function grafikSchalter(v) {
    const wrap = $('hgx-gfx-wrap'), sel = $('hgx-gfx');
    if (!wrap || !sel || typeof v.quality !== 'function') return;
    const auto = sel.querySelector('option[value="auto"]');
    const autoText = auto.textContent;
    const textOf = (l) => sel.querySelector(`option[value="${l}"]`)?.textContent ?? l;
    // Unter einem Deckel des Waechters laeuft nicht die gewaehlte Stufe: dann steht Automatisch da
    const wahl = v.quality().forced ? GRAFIK : null;
    sel.value = v.quality().levels.includes(wahl) ? wahl : 'auto';
    // Von Hand gewaehlt, steht hinter Automatisch nichts: welche Stufe es waere, weiss erst ein Laden ohne Wahl
    // Die Blase am Zeichen nennt, was gerade gilt, wie die offene Liste.
    const paint = (q) => {
      auto.textContent = q.forced ? autoText : `${autoText} · ${textOf(q.level)}`;
      $('hgx-gfx-now').textContent = sel.selectedOptions[0]?.textContent ?? '';
    };
    paint(v.quality());
    v.onQuality(paint);
    // nach einem Hallenwechsel: die Stufe, mit der die neue Buehne startet
    grafikMalen = paint;
    wrap.hidden = false;
    sel.addEventListener('change', () => {
      try {
        if (sel.value === 'auto') localStorage.removeItem(GRAFIK_KEY);
        else localStorage.setItem(GRAFIK_KEY, sel.value);
      } catch { /* ohne Speicher gilt die Wahl nur ueber die Adresse */ }
      // Eine Wahl von Hand hebt den Deckel des Waechters auf
      standSchreiben({ ab: null, deckel: null, seit: 0 });
      anlaufWeg();
      const u = new URL(location.href);
      if (!canStore()) {
        if (sel.value === 'auto') u.searchParams.delete('grafik'); else u.searchParams.set('grafik', sel.value);
        location.replace(u.href);
      } else location.reload();
    });
  }
  // Ton-Schalter: Geraeusche von Plattform, Tor und Dampf an oder aus,
  // gemerkt unter hg-ton (nur 'an' wird gespeichert). Vorgabe aus, bis die
  // Geraeusche aus dem Spiel kommen statt gerechnet (Krisz, 20.10.2026:
  // „wtf sind das denn für geräusche?“).
  const TON_KEY = 'hg-ton';
  const tonAn = () => { try { return localStorage.getItem(TON_KEY) === 'an'; } catch { return false; } };
  function tonSchalter(v) {
    const btn = $('hgx-snd');
    if (!btn || typeof v.sound !== 'function' || !v.sound().can) return;
    const paint = (on) => {
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      $('hgx-snd-now').textContent = on ? btn.dataset.on : btn.dataset.off;
    };
    paint(v.sound().on);
    btn.hidden = false;
    btn.addEventListener('click', () => {
      const on = !v.sound().on;
      v.setSound(on);
      paint(on);
      try {
        if (on) localStorage.setItem(TON_KEY, 'an');
        else localStorage.removeItem(TON_KEY);
      } catch { /* ohne Speicher gilt die Wahl bis zum Neuladen */ }
    });
  }
  // Einsteigen (hangar-viewer.js enter/leave): sichtbar, solange das gezeigte
  // Schiff einen begehbaren Innenraum hat; drinnen heisst der Knopf
  // Aussteigen, und statt des Bedienhinweises steht der zum Gehen
  // (data-walk). Ein Klick waehrend des Ladens steigt gleich wieder aus.
  function walkSchalter(v) {
    const btn = $('hgx-walk');
    if (!btn || typeof v.onWalk !== 'function') return;
    const txt = $('hgx-walk-now');
    v.onWalk((s) => {
      btn.hidden = !s.can && !s.on;
      btn.setAttribute('aria-pressed', s.on ? 'true' : 'false');
      txt.textContent = s.busy ? btn.dataset.load : s.on ? btn.dataset.out : btn.dataset.in;
      // sitzend (Jaeger) nennt der Hinweis das Gehen nicht
      const wh = $('hgx-walkhint');
      if (wh?.dataset.gehen) wh.textContent = s.sit ? wh.dataset.sitzen : wh.dataset.gehen;
      const was = main.dataset.walk === 'on';
      if (s.on) main.dataset.walk = 'on';
      else delete main.dataset.walk;
      if (was !== !!s.on) paintStation();
    });
    btn.addEventListener('click', () => {
      if (btn.getAttribute('aria-pressed') === 'true') v.leave();
      else { hintSeen(); v.enter(); }
    });
  }
  function canStore() {
    try { localStorage.setItem('hg-probe', '1'); localStorage.removeItem('hg-probe'); return true; } catch { return false; }
  }
  // Der Bedienhinweis geht beim ersten Anfassen der Halle oder dem ersten
  // Schiffswechsel per Pfeiltaste und bleibt weg
  // (das Inline-Skript in HangarPage.astro liest hg-hint vor dem ersten Bild).
  const HINT_KEY = 'hg-hint';
  function hintSeen() {
    if (main.dataset.hint === 'seen') return;
    main.dataset.hint = 'seen';
    try { localStorage.setItem(HINT_KEY, '1'); } catch { /* ohne Speicher kommt er beim naechsten Laden wieder */ }
  }
  for (const ev of ['pointerdown', 'wheel']) $('hg-canvas').addEventListener(ev, hintSeen, { once: true, passive: true });

  // Erste Schritte (Hangar-Politur 22.11.2026, Stelle 9): Statt der langen
  // Erklaerung, die beim ersten Besuch ueber der halben Halle aufging, zeigen
  // drei kurze Hinweise nacheinander auf die echten Knoepfe: Schiffsauswahl,
  // Tafeln, Orte. Einmal je Browser (TIPP_KEY), nur auf dem Feld, wenn die
  // Halle steht, nicht am Telefon (dort geht die Erklaerung wie bisher auf:
  // Das Geruest schiebt sie nur am Schreibtisch auf, data-help-auto). Die
  // lange Erklaerung bleibt hinter dem „?“ der Schiffsauswahl.
  const TIPP_KEY = 'hg-tipps';
  function tipps() {
    const box = $('hgx-tipp');
    if (!box || TELEFON) return;
    try { if (localStorage.getItem(TIPP_KEY)) return; } catch { return; }
    const sichtbar = (el) => { const r = el?.getBoundingClientRect(); return r && r.width > 4 && r.height > 4 && getComputedStyle(el).visibility !== 'hidden' ? r : null; };
    const ziele = [
      { text: box.dataset.tDock, el: () => $('hgx-docktog') },
      { text: box.dataset.tTafel, el: () => (sichtbar($('hgx-tafel')) ? $('hgx-tafel') : doc.querySelector('#hgx-st .hgx-st__tabs')) },
      { text: box.dataset.tOrte, el: () => $('hgx-orte') },
    ];
    const txt = $('hgx-tipp-t'), num = $('hgx-tipp-n'), weiter = $('hgx-tipp-weiter');
    // seit: wann die Halle zuletzt bereit und unberührt wurde (0: gerade
    // nicht). Gedrueckt ist, was noch keinen Loslass-Ruf hatte, Tasten und
    // Finger je fuer sich: Das keyup von Tab loest kein gehaltenes Shift und
    // keinen Finger auf der Buehne.
    let i = -1, ziel = null, seit = 0, uhr = 0;
    const t0 = Date.now(), RUHE = 1500, TASTE_HAENGT = 3000;
    const tasten = new Map(), finger = new Set(); // Taste -> letztes keydown
    const canvas = $('hg-canvas');
    // Umschalttasten wiederholen beim Halten kein keydown (je nach System),
    // ihr Zustand steht aber in jedem Tasten- und Zeigerereignis: Faellt dort
    // das Flag, ist die Taste los, auch wenn ihr keyup fehlte.
    const UMSCHALT = { Shift: 'shiftKey', Control: 'ctrlKey', Alt: 'altKey', Meta: 'metaKey', OS: 'metaKey' };
    const umschalt = (k) => UMSCHALT[k.replace(/(Left|Right)$/, '')];
    const abgleich = (e) => { for (const k of [...tasten.keys()]) { const flag = umschalt(k); if (flag && !e[flag]) tasten.delete(k); } };
    const fingerAn = (e) => { abgleich(e); finger.add(e.pointerId); seit = 0; };
    const fingerLos = (e) => { if (finger.delete(e.pointerId)) seit = 0; abgleich(e); };
    const tasteAn = (e) => { tasten.set(e.code || e.key, Date.now()); abgleich(e); seit = 0; };
    const tasteLos = (e) => { if (tasten.delete(e.code || e.key)) seit = 0; abgleich(e); };
    const allesLos = () => { tasten.clear(); finger.clear(); seit = 0; };
    const rad = () => { seit = 0; };
    // Eine gewoehnliche Taste wiederholt keydown, solange sie liegt. Bleibt das
    // aus, obwohl sie noch als gedrueckt gilt, hat das System ihr keyup
    // verschluckt (unter macOS jede Taste, die mit Cmd zusammen fiel): nach 3 s
    // ohne eigenes keydown gilt sie als los, sonst kaemen die Hinweise nie;
    // jede Taste zaehlt dabei fuer sich. Eine Umschalttaste haelt bis zu
    // ihrem keyup, dem Abgleich oben oder blur.
    const druck = () => finger.size > 0 || [...tasten].some(([k, t]) => umschalt(k) || Date.now() - t < TASTE_HAENGT);
    // Tasten zaehlen wie ein Finger auf der Buehne: Wer in der Suche tippt
    // oder mit Tab durch die Knoepfe geht, ist beschaeftigt. Gedrueckt haelt
    // die Frist an, Loslassen beginnt sie neu; verliert das Fenster den
    // Fokus, kommt kein keyup mehr, dann gilt alles als losgelassen.
    const lauschen = (on) => {
      const f = on ? 'addEventListener' : 'removeEventListener';
      canvas?.[f]('pointerdown', fingerAn, { passive: true });
      canvas?.[f]('wheel', rad, { passive: true });
      doc[f]('keydown', tasteAn);
      for (const ev of ['pointerup', 'pointercancel']) window[f](ev, fingerLos, { passive: true });
      window[f]('keyup', tasteLos, { passive: true });
      window[f]('blur', allesLos, { passive: true });
    };
    // bereit: die Halle steht und das gewaehlte Schiff auch. Beim Wechsel
    // bleibt holo noch an und der Ladebalken kommt erst nach einer Weile,
    // placed faellt aber sofort (wie in syncMarks).
    const bereit = () => ortGemalt === 'halle' && placed === state.ship && main.dataset.holo === 'on' && main.dataset.walk !== 'on' && loadEl.hidden && !doc.hidden;
    const markieren = (el) => { ziel?.classList.remove('hgx-tipp-ziel'); ziel = el; ziel?.classList.add('hgx-tipp-ziel'); };
    const ende = () => {
      clearInterval(uhr);
      lauschen(false);
      box.hidden = true;
      markieren(null);
      delete main.dataset.tipp;
      doc.removeEventListener('keydown', taste);
      try { localStorage.setItem(TIPP_KEY, '1'); } catch { /* ohne Speicher kommen sie beim naechsten Laden wieder */ }
    };
    const taste = (e) => { if (e.key === 'Escape') ende(); };
    // an den Knopf legen: neben eine hohe, schmale Leiste am linken Rand (die
    // zugeklappte Schiffsauswahl), sonst ueber ihn, wenn er in der unteren
    // Haelfte steht, und darunter, wenn in der oberen; die Spitze zeigt auf ihn.
    // Entlang der Leiste oder des Knopfs rueckt er weg von Knoepfen der Seite
    // und von Name und Tafeln der Buehne (hinweisPlatz). Steht er oben im Bild,
    // weicht ihm, was dann noch darunter laege (er zaehlt in safe als Knopf,
    // data-platz): Der Name rueckt zur Seite, die Tafeln beginnen unter ihm.
    // Unten nicht: Dort muessten die Tafeln ueber das Schiff und an den Namen
    // steigen (820 × 900, beide Tafeln unter dem zweiten Hinweis), er deckt dann
    // eine Ecke der Tafel, von der er spricht. Gelegt wird einmal je Schritt
    // und Lage des Knopfs, danach steht er: Sonst rueckte er der Buehne nach,
    // die gerade ihm ausgewichen ist.
    const flaechen = (els) => els.filter((el) => el && !el.contains(ziel)).map(sichtbar).filter(Boolean).map((q) => ({ l: q.left, t: q.top, r: q.right, b: q.bottom }));
    const buehnenTeile = () => {
      const c = canvas?.getBoundingClientRect(), teile = c ? halter.v.bildTeile?.() : null;
      return Array.isArray(teile) ? teile.map((q) => ({ l: q.l + c.left, t: q.t + c.top, r: q.r + c.left, b: q.b + c.top })) : [];
    };
    let gelegt = '';
    const legen = () => {
      const r = sichtbar(ziel), o = box.offsetParent;
      if (!r || !o) return false;
      const b = o.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, ow = o.clientWidth, oh = o.clientHeight;
      // Zur Lage gehoeren die Knoepfe der Seite: Kommt die Ablage oder klappt
      // die Auswahl auf, waehrend der Hinweis steht, legt er sich neu, statt
      // sie zu decken (CodeRabbit zu #424). Name und Tafeln nicht, die weichen ihm.
      const hart = flaechen([$('topbar'), doc.querySelector('.hg-title .hgx-actions'), $('hg-tools'), $('hgx-st'), $('hgx-tray'), doc.querySelector('.hg-dock')]);
      const lage = [i, r.left, r.top, r.width, r.height, b.left, b.top, w, h, ow, oh, ...hart.flatMap((q) => [q.l, q.t, q.r, q.b])].map(Math.round).join();
      if (lage === gelegt) return true;
      gelegt = lage;
      const klemm = (v, lo, hi) => Math.round(Math.min(Math.max(lo, v), hi));
      const weich = buehnenTeile();
      // die Spitze trifft den Knopf, solange sie 10 px vor seinen Enden bleibt
      const platz = (lo, hi, mitte, rect) => (hi >= lo ? hinweisPlatz({ lo: Math.round(lo), hi: Math.round(hi), mitte: Math.round(mitte), rect, hart, weich }).p : null);
      if (r.height > r.width * 2 && r.left + r.width / 2 < innerWidth / 3) {
        const my = r.top + r.height / 2 - b.top, x = Math.round(r.right - b.left + 14);
        const t = platz(Math.max(12, r.top - b.top + 26 - h), Math.min(oh - h - 12, r.bottom - b.top - 26), my - h / 2, (p) => ({ l: b.left + x, t: b.top + p, r: b.left + x + w, b: b.top + p + h })) ?? klemm(my - h / 2, 12, oh - h - 12);
        box.style.left = `${x}px`;
        box.style.top = `${t}px`;
        box.style.setProperty('--y', `${klemm(my - t, 16, h - 16)}px`);
        box.dataset.seite = 'rechts';
      } else {
        const oben = r.top + r.height / 2 > innerHeight / 2;
        const mx = r.left + r.width / 2 - b.left, t = Math.round(oben ? r.top - b.top - h - 14 : r.bottom - b.top + 14);
        const l = platz(Math.max(12, r.left - b.left + 26 - w), Math.min(ow - w - 12, r.right - b.left - 26), mx - w / 2, (p) => ({ l: b.left + p, t: b.top + t, r: b.left + p + w, b: b.top + t + h })) ?? klemm(mx - w / 2, 12, ow - w - 12);
        box.style.left = `${l}px`;
        box.style.top = `${t}px`;
        box.style.setProperty('--x', `${klemm(mx - l, 16, w - 16)}px`);
        box.dataset.seite = oben ? 'oben' : 'unten';
      }
      // oben: wie roomTop der Tafeln (hangar-holo3d.js), Oberkante in den oberen 45 %
      const c = canvas?.getBoundingClientRect();
      if (c && b.top + parseFloat(box.style.top) - c.top <= c.height * 0.45) box.dataset.platz = 'ja';
      else delete box.dataset.platz;
      stageSafe?.();
      return true;
    };
    const zeige = () => {
      for (i++; i < ziele.length; i++) {
        const el = ziele[i].el();
        if (!sichtbar(el)) continue;
        markieren(el);
        txt.textContent = ziele[i].text ?? '';
        num.textContent = `${i + 1} / ${ziele.length}`;
        weiter.textContent = i === ziele.length - 1 ? box.dataset.fertig : box.dataset.weiter;
        box.hidden = false;
        main.dataset.tipp = String(i + 1);
        legen();
        return;
      }
      ende();
    };
    weiter.addEventListener('click', zeige);
    $('hgx-tipp-zu').addEventListener('click', ende);
    // warten, bis die Halle steht und RUHE ms ununterbrochen unberuehrt
    // bleibt (Ziehen und Zoomen fangen von vorn an; CodeRabbit zu #399: mit
    // drei gezaehlten Abfragen reichte gut eine Sekunde, auch mitten im
    // Drehen); offen: dem Knopf folgen, und wer das Feld verlaesst
    // (Werkhalle, Leitstand, Einsteigen), ist schon unterwegs
    lauschen(true);
    uhr = setInterval(() => {
      if (i < 0) {
        const jetzt = Date.now();
        if (jetzt - t0 > 180000) { clearInterval(uhr); lauschen(false); return; }
        if (!bereit() || druck()) { seit = 0; return; }
        if (!seit) seit = jetzt;
        if (jetzt - seit >= RUHE) { doc.addEventListener('keydown', taste); zeige(); }
        return;
      }
      if (ortGemalt !== 'halle' || main.dataset.walk === 'on') { ende(); return; }
      if (!legen()) zeige();
    }, 500);
  }

  // Erst der Waechter, dann der Zeichenkontext: Was er abgestellt hat,
  // fasst die Grafik gar nicht erst an.
  const startBuehne = async () => {
    const deckel = await waechterStart();
    if (deckel === 'aus') { noStage('crash'); return; }
    const miss = gpuMiss();
    if (miss) { noStage(miss, gpuWhy); return; }
    loadEl.hidden = false;
    // Lauf offen, die Stufe folgt, sobald der Viewer sie gewaehlt hat
    lauf = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, t0: Date.now(), seit: Date.now(), stufe: null, phase: 'laden' };
    offenSetzen();
    anlaufSetzen();
    // Am Telefon unter einem Deckel die leichte Buehne: ohne echte Halle und
    // ohne Besatzung baut der Viewer seine eigene Halle (waechterLeicht)
    const leicht = waechterLeicht(deckel, TELEFON);
    if (leicht) leichtZeigen();
    const halle = hallOf(state.ship);
    hallNow = leicht ? null : halle?.id ?? null;
    ankunftAn(state.ship, !leicht && !!halle);
    const buehne = leicht ? { ...stageCfg.opts, hall: null, crew: null } : { ...stageCfg.opts, hall: halle };
    // mit: was ein Umbau anders gibt (umbauen: die Halle der neuen Stufe)
    const bauen = (mit) => import(stageCfg.viewer)
      .then((m) => m.initHangar($('hg-canvas'), { reduceMotion: reduce, ...buehne, ...mit, gpu: gpuName, quality: GRAFIK, cap: deckel, pad: BODEN, bilder: BILDER, sound: tonAn() }));
    bauen(null)
      .then((roh) => {
        // ab hier spricht die Seite mit dem Stellvertreter (halter)
        const v = halter.auf(roh);
        viewer = v;
        // wechsel: Die neue Bühne zeigt ihr erstes Bild erst mit der Halle,
        // bis dahin liegt das Standbild der alten darüber (umbauen)
        buehneNeu = leicht ? null : (h) => bauen({ hall: h, wechsel: true });
        if (lauf) { lauf.stufe = v.quality().start; offenSetzen(); }
        // ab 90 % sind die Dateien da, der Rest ist Auspacken, Uebersetzen und Hochladen
        v.onProgress((p, teile) => {
          bar.style.setProperty('--p', `${p}%`);
          if (p >= 90) laufPhase('bauen');
          ankunftSchritt(teile);
        });
        v.onFrame(placeMarks);
        // Kontext weg: die Meldung steht ueber der Buehne, und der Waechter
        // zaehlt einen Abbruch. Kommt der Kontext zurueck, laedt die Seite
        // neu (wie beim Grafik-Schalter): Umgebung und Hallenschatten
        // entstehen nur beim Laden, der Zustand steht in der Adresse. Der
        // naechste Lauf startet unter dem Deckel des Waechters, also nach
        // dem zweiten Verlust eine Stufe tiefer und zuletzt gar nicht mehr.
        // Konnte der Abbruch nicht gemerkt werden (kein Speicher), bleibt die
        // Meldung stehen: ungezaehlt neu zu laden waere wieder die Schleife.
        // Ein Verlust im Hintergrund zaehlt nicht (sichtbarSeit): er laedt
        // neu, ohne den Deckel zu senken, aber erst, wenn die Seite wieder zu
        // sehen ist. Im Hintergrund neu zu laden waere dort die Schleife, und
        // der naechste Lauf im Vordergrund zaehlt wieder.
        let neuLaden = false;
        const neuWennSichtbar = () => {
          if (doc.hidden) doc.addEventListener('visibilitychange', neuWennSichtbar, { once: true });
          else location.reload();
        };
        v.onLost((lost) => {
          if (lost) {
            delete main.dataset.holo;
            fallback.textContent = fallback.dataset.lost;
            fallback.hidden = false;
            meldungPlatz();
            // Ladebalken, Knoepfe und Bedienhinweis der Buehne gehen mit
            // (data-lost in HangarPage.astro): Sie steuern nichts mehr, am
            // Telefon lagen die Knoepfe ueber der Meldung, und was noch laedt,
            // blendete sie sonst wieder ein.
            main.dataset.lost = 'on';
            // Die Erklaerung der Schiffsauswahl geht ebenso zu: Beim ersten
            // Besuch steht sie offen neben dem Dock und lag zur Haelfte ueber
            // der Meldung. Wer sie danach selbst oeffnet, sieht sie.
            main.querySelector('.hg-dock details.tool-help[open]')?.removeAttribute('open');
            const stufe = lauf?.stufe ?? v.quality().start, phase = lauf?.phase ?? null;
            // fuer die Spur: wie lange die Phase lief und woher die Bilder kamen
            const mehr = { dauer: lauf ? Math.round((Date.now() - lauf.seit) / 1000) : null, bilder: v.bilder?.() ?? null };
            laufEnde();
            if (imVordergrund()) neuLaden = !!abbruch(stufe, 'kontext', phase, mehr);
            else {
              neuLaden = true;
              console.warn('[hangar] Zeichenkontext im Hintergrund verloren, nicht als Abbruch gezaehlt');
            }
            return;
          }
          if (neuLaden) neuWennSichtbar();
        });
        // Schmal (Umbruch wie in HangarPage.astro) liegt der Titelblock samt
        // Knoepfen ueber dem oberen Teil der Buehne: das Schiff rueckt darunter.
        // offset* statt getBoundingClientRect: beim Wechsel faehrt der Titel
        // mit translateY ein (hg-swap), gemessen wird in diesem Augenblick.
        const title = doc.querySelector('.hg-title'), canvas = $('hg-canvas'), narrow = window.matchMedia('(max-width: 760px)');
        const cover = () => v.setCover(narrow.matches && title ? title.offsetTop + title.offsetHeight - canvas.offsetTop : 0);
        if (title) new ResizeObserver(cover).observe(title);
        narrow.addEventListener('change', cover);
        cover();
        // Steht das Hologramm, weicht der Titelblock der Seite (fuer Vorleser
        // bleibt er da); findet es am stehenden Fahrzeug keinen Platz, kommt
        // er zurueck, damit der Name sichtbar bleibt. Es bleibt im Bild unter der Kopfzeile, links neben
        // der Tafel der Seite und neben den Knoepfen auf der Buehne. Vom
        // Titelblock zaehlt nur, was danach bleibt: die Knopfreihe oben an
        // seinem Platz. Sonst fand das Hologramm neben dem ganzen Block oft
        // keinen Platz und erschien nie, und der Block wich nie.
        // Ab 761 px liegt links die Schiffsauswahl ueber der Buehne, offen oder
        // als schmale Spalte; schmal steht sie unter der Tafel und zaehlt nicht.
        const side = doc.querySelector('.hg-side'), dockEl = doc.querySelector('.hg-dock'), nav = $('topbar'), acts = title?.querySelector('.hgx-actions');
        // dazu der Hinweis der Ersten Schritte, solange er oben steht (tipps,
        // legen, data-platz): Name und Tafeln weichen ihm wie den Knoepfen
        const hint = $('hg-hint'), tipp = $('hgx-tipp'), keep = [$('hg-tools'), hint, $('hgx-tray'), $('hgx-st'), tipp];
        const safe = () => {
          const c = canvas.getBoundingClientRect();
          const on = (el) => {
            if (el === hint && main.dataset.hint === 'seen') return null;
            if (el === tipp && tipp.dataset.platz !== 'ja') return null;
            const r = el?.getBoundingClientRect();
            return r && r.width && r.height && r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top ? r : null;
          };
          const p = on(side), d = on(dockEl), b = on(nav), t = on(title), a = t && on(acts);
          const rects = keep.map(on);
          // samt ihrem Abstand nach oben (margin-top): Bis 22.11.2026 endete
          // das Rechteck 15 px über den Knöpfen, und bei 1280 × 720 lag der
          // Kopf der Ausrüstung unter Stern, Vergleich und Link (Hangar-Politur, Stelle 5)
          if (a) rects.push({ left: a.left, right: a.right, top: t.top, bottom: t.top + (parseFloat(getComputedStyle(acts).marginTop) || 0) + a.height });
          // Fand das Hologramm keinen Platz, steht der ganze Block im Bild:
          // Name, Rolle, Groesse und darunter die Knoepfe. Die Tafeln bleiben
          // darunter (titel, roomTop in hangar-holo3d.js); das Hologramm sieht
          // nur rects, sonst faende es neben dem Block nie Platz (s. o.).
          // Polaris und 890 Jump im XL nach dem Drehen lag die Ausruestung
          // ueber Name und Knoepfen (Krisz' PC, 21.11.2026, WINDOWS #184).
          const titel = t && main.dataset.holo !== 'on' && t.height > 2 ? t : null;
          const px = (r) => ({ l: r.left - c.left, t: r.top - c.top, r: r.right - c.left, b: r.bottom - c.top });
          v.setSafe?.({
            l: d ? d.right - c.left + 14 : 0, t: b ? b.bottom - c.top + 14 : 0, r: p ? c.right - p.left + 14 : 0,
            rects: rects.filter(Boolean).map(px),
            titel: titel ? px(titel) : null,
          });
        };
        v.onHolo?.((on) => {
          if (on) main.dataset.holo = 'on';
          else delete main.dataset.holo;
          safe();
        });
        stageSafe = safe;
        for (const el of [side, dockEl, canvas, title, ...keep]) if (el) new ResizeObserver(safe).observe(el);
        window.addEventListener('scroll', safe, { passive: true });
        // der Bedienhinweis geht nach dem ersten Anfassen aus (data-hint)
        new MutationObserver(safe).observe(main, { attributes: true, attributeFilter: ['data-hint'] });
        safe();
        $('hg-reset').addEventListener('click', () => {
          if (state.hp) setState({ hp: null });
          else v.resetView();
        });
        grafikSchalter(v);
        tonSchalter(v);
        walkSchalter(v);
        tipps();
        // Stationen in 3D, wenn die Buehne sie kann, und Orte, wenn sie einen
        // Leitstand hat (buehneKann)
        v.onStation?.(onStationAct);
        v.onPlace?.(onPlace);
        v.onZufahrt?.(onZufahrt);
        v.onHangar?.(onHangar);
        buehneKann(v);
        viewerShow(state.ship);
        paintStation();
      })
      .catch((e) => noStage('failed', e));
  };
  startBuehne().catch((e) => noStage('failed', e));

  writeUrl();
  syncControls();
  setDock(main.dataset.dock !== 'closed' || filtered(), false);
  syncFleetBtn();
  paintFleetFilter();
  // fleet.js laeuft vor diesem Modul (beide verzoegert, in Dokumentfolge);
  // das Ereignis faengt nur den Fall, dass es spaeter kommt.
  if (window.VBFleet) window.VBFleet.subscribe(onFleet);
  else window.addEventListener('vb-fleet-ready', () => window.VBFleet.subscribe(onFleet), { once: true });
  paintTray();
  paintStation();
  if (state.view === 'compare') paintView();
  applyDock();
  // Mit einem Filter aus der Adresse steht das gezeigte Schiff oft weiter
  // unten in der Liste; ohne steht oben „Wofür?“, und dort bleibt die Rolle.
  if (narrowed()) scrollToCard(state.ship, 'auto');
  if (state.ship !== ctx.defaultShip) showShip(state.ship);
  else {
    markCards(state.ship);
    applyTab();
    applyHp();
    prefetchNeighbours(state.ship);
  }
}
