// Die Daten der Layout-Werkstatt im Hangar: welche Slots jedes Schiff zum
// Tauschen anbietet und welche Bauteile hineinpassen. Gebaut einmal je Build
// und ausgeliefert als /hangar-layouts.json (src/pages/hangar-layouts.json.ts);
// die Hangarseite nennt die Datei mit ?v=<Inhalts-Hash> (layoutDataHref), weil
// nginx JSON einen Tag lang cacht.
//
// EIN Format fuer beide Sprachen: jedes Bauteil traegt seinen englischen und,
// wo er abweicht, seinen deutschen Namen. Die Datei waechst damit nicht mit
// den Sprachen, und ein geteilter Link meint in beiden dasselbe Bauteil.
//
// Tauschbar ist, was ein Spieler am Terminal tauscht und was der Katalog mit
// Zahlen kennt: Waffen des Piloten und bemannter oder ferngesteuerter Tuerme,
// Raketenwerfer, Raketen, Torpedos und Bomben je Halterung, Generator, Kuehler, Schild,
// Quantum-Antrieb, Radar. Taeuschkoerper und Tanks sind im Spiel fest
// verbaut; Punktverteidigung und Bergbaulaser bleiben in Serie. Passend
// heisst: dieselbe Art und dieselbe Groesse wie das Serienteil. Bei Raketen
// ist die Art der Untertyp des Spiels (Rakete, Torpedo, Bodenrakete, Bombe):
// in eine Halterung kommt, was ihr Serienteil ist, nur ein anderes Modell.
// Traegt ein Schiff eine Halterung ab Werk leer (Eclipse, Gladiator), ist
// sie ein leerer Slot mit der Munition, die sie aufnimmt. Komponenten der
// Bodenfahrzeuge haben Groesse 0 und passen nur in Slots der Groesse 0.
// Einen Fernsteuer-Turm, den der Pilot mit seinem Abzug feuert (pilotSteers),
// fuehrt die Werkstatt bei den Waffen des Piloten.
//
// Neben dem Kennwert traegt jedes Bauteil seine weiteren Zahlen (Schaden je
// Art, Feuerrate, Magazin, Schildaufladung, Haltbarkeit, Preis); die Ansicht
// "Alle Werte" der Werkstatt zeigt sie je Teil und summiert sie je Layout.
//
// Dazu die Wege zum Bauteil (waysOf): wie viele Laeden es fuehren und wo es
// am guenstigsten ist, sein Rezept mit Bauzeit und der Adresse ins Crafting,
// und ob es eine eigene Item-Seite hat. Daraus setzt die Werkstatt das
// Datenblatt des Bauteils in der Halle (assets/hangar-layouts.js, sheetOf);
// den Platz in seiner Klasse rechnet sie selbst aus den Zahlen dieser Datei.

import { createHash } from 'node:crypto';
import hangarAssets from '../../data/hangar-assets.json';
import VEHICLES from '../../data/vehicles.json';
import { craftEntryPath, recipeForItem } from '../crafting';
import { items, pageItemIds, type Item, type ItemStats } from '../items';
import { HANGAR_IDS } from './catalog';
import { ausfuehrungsSchluessel } from '../../../scripts/lib/item-ausfuehrung.mjs';
import { klassenDerAusfuehrung } from '../ausfuehrungKlasse';
import { shipGeometry, type StockItem } from './ports';

/**
 * Art eines tauschbaren Slots. Die Werkstatt waehlt danach Gruppe, Kennwert und Kandidaten.
 * rocket: Raketenwerfer (Rocket Pods). Sie feuern wie Bordwaffen und zaehlen
 * zur Feuerkraft, tauschen aber nur gegen andere Werfer: welche Bordwaffen-
 * Ports Werfer aufnehmen, sagen die Daten nicht.
 */
export type LayoutType = 'gun' | 'rocket' | OrdnanceType | 'power' | 'cooler' | 'shield' | 'quantum' | 'radar';
/** Raketen und ihre Verwandten, getrennt nach dem Untertyp des Spiels (gmissile: Rakete fuer Bodenfahrzeuge). */
export type OrdnanceType = 'missile' | 'torpedo' | 'gmissile' | 'bomb';
/** Gruppe in der Werkstatt, dieselben Schluessel wie die Gruppen der Bucht (bay.ts GroupKey). */
export type LayoutGroup = 'pilot' | 'manned' | 'remote' | 'missile' | 'bomb' | 'power' | 'cooler' | 'shield' | 'quantum' | 'radar';

const CATEGORY: Readonly<Record<string, LayoutType>> = {
  'Vehiclegear / Weapons / Guns': 'gun',
  'Vehiclegear / Weapons / Rockets': 'rocket',
  'Vehiclegear / Powerplant': 'power',
  'Vehiclegear / Cooler': 'cooler',
  'Vehiclegear / Shield': 'shield',
  'Vehiclegear / Quantumdrive': 'quantum',
  'Vehiclegear / Radar': 'radar',
};
const ORDNANCE: Readonly<Record<string, OrdnanceType>> = { Missile: 'missile', Torpedo: 'torpedo', GroundVehicleMissile: 'gmissile' };
const isOrdnance = (t: LayoutType): t is OrdnanceType => t === 'missile' || t === 'torpedo' || t === 'gmissile' || t === 'bomb';

/** Art eines Katalog-Items; Raketen und Torpedos nach Untertyp, nicht nach Ordner (Reaper V ist ein Torpedo). */
function itemType(it: Item): LayoutType | null {
  const c = CATEGORY[it.category];
  if (c) return c;
  if (/^Vehiclegear \/ Weapons \/ (Missiles|Torpedoes)$/.test(it.category)) return ORDNANCE[it.game?.subType ?? ''] ?? null;
  return it.category === 'Vehiclegear / Weapons / Bombs' ? 'bomb' : null;
}

/**
 * Ein Bauteil in einer Groesse, als Tupel, damit die Datei klein bleibt:
 *   [nameEn, nameDe|0, art, groesse, hersteller|0, klasse|0, grade|0, kennwert|0, extra, preis|0]
 * kennwert: DPS (Waffe), Schaden (Rakete, Torpedo, Bombe), Leistung, Kuehlrate,
 * Schild-HP, Quantum Mm/s, Empfindlichkeit.
 * extra: zusaetzliche Zahlen fuer spaetere Kennwerte, nur gesetzte Schluessel;
 * dazu die Wege zum Bauteil: sn Zahl der Laeden, sl Ort des guenstigsten,
 * ct Bauzeit des Rezepts in Sekunden, cm Missionen, die seinen Bauplan
 * vergeben, cu Adresse ins Crafting (Basisform, ohne Sprachpraefix), pg 1 =
 * das Bauteil hat eine Item-Seite (/items/<id>.html, id = Schluessel ohne ~Groesse).
 * preis: niedrigster Ladenpreis in aUEC.
 */
export type LayoutItem = readonly [
  nameEn: string, nameDe: string | 0, type: LayoutType, size: number,
  maker: string | 0, cls: string | 0, grade: string | 0, figure: number | 0,
  extra: Readonly<Record<string, number | string>>, price: number | 0,
  // 1: Spieler kommen irgendwie dran (Laden, Beute, Belohnung, Fahrzeug,
  // exklusiv); 0: keine bekannte Quelle, meist an ein Fahrzeug gebunden
  // (Reign-3 nur am Storm). Die Kampfwerte der Werkstatt messen nur daran.
  source: 1 | 0,
];

/**
 * Ein tauschbarer Slot: [schluessel, art, groesse, serienteil|0, gruppe, anzahl, halter?, leer?].
 * schluessel = Portname ohne 'hardpoint_', bei mehreren Items im Port mit '.<i>'.
 * Er ist patch-stabil wie der Portname und steht so im geteilten Link.
 * halter: nur an Raketenports mit Wahl, die Halterungen, die das Spiel dort
 * erlaubt (Schluessel in racks), die Serienhalterung zuerst; 0 ohne Wahl,
 * wenn leer folgt.
 * leer: 1 = eine Halterung, die das Schiff ab Werk ohne Munition traegt
 * (Eclipse, Gladiator). Serienteil ist dann 0, die Werkstatt zeigt "Leer"
 * statt "Unbekanntes Bauteil" und bietet die Munition der Halterung an.
 */
export type LayoutSlot = readonly [key: string, type: LayoutType, size: number, stock: string | 0, group: LayoutGroup, count: number, racks?: readonly string[] | 0, empty?: 1];

/**
 * Eine Raketenhalterung: [nameEn, nameDe|0, groesse, plaetze, raketengroesse, art, hersteller|0, preis|0].
 * art: was die Werkstatt in ihre Plaetze anbietet (Untertyp wie bei LayoutItem).
 */
export type LayoutRack = readonly [nameEn: string, nameDe: string | 0, size: number, n: number, ms: number, type: OrdnanceType, maker: string | 0, price: number | 0];

export interface LayoutData {
  readonly v: 1;
  readonly items: Readonly<Record<string, LayoutItem>>;
  readonly ships: Readonly<Record<string, readonly LayoutSlot[]>>;
  /** 3D-Modell je Bordwaffe und Komponente (Schluessel wie items, URL mit ?v=): der Hangar setzt sie getauscht ans Schiff. */
  readonly models: Readonly<Record<string, string>>;
  /** Lackierungen je Schiff (nur Schiffe mit mindestens einer); fehlt die Datendatei, leer. */
  readonly paints: Readonly<Record<string, ShipPaints>>;
  /** Raketenhalterungen, die an mindestens einem Port eine Wahl bieten; fehlt die Datendatei, leer. */
  readonly racks: Readonly<Record<string, LayoutRack>>;
  /**
   * Punktverteidigung je Schiff (nur Schiffe mit PDC-Kanonen): [Zahl der
   * Kanonen, DPS zusammen auf zwei Stellen]. Kein Slot und nicht in der
   * Feuerkraft; die Seite zeigt sie als eigene Zeile darunter.
   */
  readonly pdc: Readonly<Record<string, readonly [n: number, dps: number]>>;
  /**
   * Gleichzeitig aktive Schildgeneratoren, nur bei Schiffen mit mehr
   * Generatoren: ein Raumschiff nutzt hoechstens zwei, die weiteren sind
   * Reserve (Zaehlregel D-20 in scripts/datamine-vehicles.mjs, dieselbe Zahl
   * wie shieldHp im Schiffsblatt). Schild und Aufladung zaehlen die staerksten.
   */
  readonly shieldAct: Readonly<Record<string, number>>;
  /**
   * Fernsteuer-Tuerme, die der Pilot feuert (pilotSteers), je Schiff als
   * Slot-Schluessel. Sie stehen in der Gruppe pilot; der Kennwert
   * Feuerkraft des Schiffs (pilotDps) zaehlt sie aber zu den Tuermen
   * (turretDps). Die Kachel der Halle rechnet ihre Abweichung damit dort.
   */
  readonly pilotTurm: Readonly<Record<string, readonly string[]>>;
}

/**
 * Lackierungen eines Schiffs: base = Serienpalette [Haupt, Zweit, Akzent] als
 * #rrggbb, list = [kennung, name, haupt, zweit, akzent, muster 1|0, glanz?].
 * muster: die Lackierung bringt eigene Texturen mit, die Vorschau zeigt nur
 * ihre Farben. glanz: je Kanal [Glanzfarbe #rrggbb, Glaette 0..255], wo die
 * Daten sie tragen; damit rechnet der Viewer Metall und Rauheit (palettePbr).
 */
export type PaintFinish = readonly [specular: string, gloss: number];
export interface ShipPaints {
  readonly base: readonly [string, string, string];
  readonly list: readonly (readonly [id: string, name: string, a: string, b: string, c: string, pattern: 1 | 0, fin?: readonly [PaintFinish, PaintFinish, PaintFinish]])[];
}

// Optional: src/data/ship-paints.json entsteht auf dem Rechner mit den
// Spieldaten (npm run datamine:paints). Ohne die Datei baut die Seite weiter,
// die Werkstatt zeigt dann keinen Reiter Lackierung.
// finish (optional, je Kanal): Glanzfarbe und Glaette der Palette, Schluessel
// wie palette.finish in den Lack-Bauplaenen (public/hangar/paints/<schiff>.json).
type Finish = Partial<Record<'a' | 'b' | 'c', { specular?: string; gloss?: number }>>;
type PaintRow = { id: string; name: string; a: string; b: string; c: string; pattern?: boolean; finish?: Finish };
type PaintFile = { ships?: Record<string, { base: { a: string; b: string; c: string }; paints: PaintRow[] }> };
// Die Spieldateien (diese, die Halterungen und die Turmsteuerung unten) liest erst build(),
// nicht das Laden des Moduls: import.meta.glob gibt es nur im Vite-Bau.
// bay.ts zieht diese Datei herein, und Tests buendeln bay.ts mit esbuild;
// auf Modulebene brach dort schon der Import ab, und die Suite lief still
// nicht mehr (24.11.2026, tests/e2e/schiff-vergleich.test.js).
const paintFile = (): PaintFile => (Object.values(import.meta.glob('../../data/ship-paints.json', { eager: true, import: 'default' }))[0] ?? {}) as PaintFile;
const HEX = /^#[0-9a-f]{6}$/;

// Optional wie die Lackierungen: src/data/ship-missile-racks.json entsteht auf
// dem Rechner mit den Spieldaten (npm run datamine:racks). Je Raketenport die
// Serienhalterung und die Halterungen, die das Spiel dort erlaubt (fit: Typ,
// Groesse und Tags wie im Spiel), je Halterung Plaetze, Raketengroesse und
// erlaubte Munition. locked: das Spiel sperrt den Port (die Halterung bleibt,
// die Raketen darin nicht). Ports unter einem Traeger (Turm, Modul) heissen
// '<schiffsport>/<traegerport>'. Ohne die Datei bleiben die Halterungen in
// Serie, die Raketen darin sind trotzdem tauschbar.
type RackPort = { rack?: string; fit?: string[]; locked?: boolean };
type RackRow = { name?: string; size?: number; n?: number; ms?: number; types?: string[] };
type RackFile = { ships?: Record<string, Record<string, RackPort>>; racks?: Record<string, RackRow> };
const rackFile = (): RackFile => (Object.values(import.meta.glob('../../data/ship-missile-racks.json', { eager: true, import: 'default' }))[0] ?? {}) as RackFile;
const RACK_CATEGORIES = new Set(['Vehiclegear / Weapons / Missile Racks', 'Vehiclegear / Weapons / Bomb Racks']);

// Optional wie die Halterungen: src/data/ship-turret-control.json entsteht auf
// dem Rechner mit den Spieldaten (npm run datamine:turrets). Je Fernsteuer-Turm
// die Sitze, die ihn steuern koennen, mit Rolle und Steuerprioritaet (der Sitz
// mit der hoeheren uebernimmt, sobald jemand darin sitzt), und cam: der Turm
// laesst sich nur ueber die Fernkamera bedienen. Ohne die Datei bleiben alle
// Fernsteuer-Tuerme in ihrer eigenen Gruppe.
type TurretSeat = readonly [port: string, role: 'pilot' | 'crew', prio: number];
type TurretControl = { by?: readonly TurretSeat[]; cam?: boolean };
type TurretFile = { ships?: Record<string, Record<string, TurretControl>> };
const turretFile = (): TurretFile => (Object.values(import.meta.glob('../../data/ship-turret-control.json', { eager: true, import: 'default' }))[0] ?? {}) as TurretFile;

/**
 * Feuert der Pilot diesen Fernsteuer-Turm mit seinem Abzug? Ja, wenn ein
 * Pilotensitz ihn steuert. Ausnahme: ein Turm nur fuer die Fernkamera, an dem
 * ein Schuetzensitz ueber dem Piloten steht (Redeemer hinten, Spirit-Heck,
 * Scorpius). Dort reicht nur der Sammelgriff des Piloten-Controllers an den
 * Turm, mit der Standardprioritaet; dass das Spiel ihn den Turm damit feuern
 * laesst, ist nicht belegt. Er bleibt beim Schuetzen.
 */
export function pilotSteers(t: TurretControl | undefined): boolean {
  const by = t?.by ?? [];
  const pilot = by.find((b) => b[1] === 'pilot');
  if (!pilot) return false;
  return !(t?.cam && by.some((b) => b[1] === 'crew' && b[2] > pilot[2]));
}

/** Munitionstypen des Spiels (Port-Typ 'Missile.Torpedo', 'Bomb', ...) als Arten der Werkstatt; ohne Untertyp jede Rakete. */
function ammoTypes(types: readonly string[] | undefined): Set<OrdnanceType> {
  const out = new Set<OrdnanceType>();
  for (const t of types ?? []) {
    const [main, sub] = String(t).split('.');
    if (/^bomb/i.test(main)) out.add('bomb');
    else if (/^missile$/i.test(main)) {
      if (!sub || /^(missile|undefined)$/i.test(sub)) out.add('missile');
      if (!sub || /^torpedo$/i.test(sub)) out.add('torpedo');
      if (!sub || /^groundvehiclemissile$/i.test(sub)) out.add('gmissile');
    }
  }
  return out;
}

type WeaponAsset = { url: string; v: string; key?: string };
const WEAPON_MODELS = ((hangarAssets as unknown as { weapons?: Record<string, WeaponAsset> }).weapons) ?? {};
// Komponenten als Tauschteile wie die Bordwaffen (.planning/notes/hangar-komponenten/probe.md)
const COMPONENT_MODELS = ((hangarAssets as unknown as { components?: Record<string, WeaponAsset> }).components) ?? {};
const COMPONENT_TYPES = new Set<LayoutType>(['power', 'cooler', 'shield', 'quantum', 'radar']);
/** Kleinste Groesse je Art: Komponenten gibt es ab Groesse 0 (Bodenfahrzeuge), alles andere ab 1. */
const minSize = (t: LayoutType): number => (COMPONENT_TYPES.has(t) ? 0 : 1);

const norm = (s: string) => s.toLowerCase().replace(/["'`„“”‚‘’]/g, '').replace(/\s+/g, ' ').trim();
const PLACEHOLDER = /placeholder|<=|=>|\bTBD\b/i;
const r1 = (x: number) => Math.round(x * 10) / 10;

/**
 * Art und Gruppe eines Serienteils; bei Raketen entscheidet das Katalog-Item (stock) die Art.
 * pilot: der Pilot feuert diesen Fernsteuer-Turm mit seinem Abzug (pilotSteers).
 */
function typeOf(it: StockItem, stock: LayoutItem | undefined, pilot = false): { type: LayoutType; group: LayoutGroup } | null {
  switch (it.cat) {
    case 'weapon': {
      // Raketenwerfer fuehrt das Loadout als Waffe; das Katalogteil sagt, was er ist.
      const type = stock?.[2] === 'rocket' ? 'rocket' : 'gun';
      if (it.carrier !== 'turret') return { type, group: 'pilot' };
      if (it.turretKind === 'pdc') return null;
      if (it.turretKind !== 'remote') return { type, group: 'manned' };
      return { type, group: pilot ? 'pilot' : 'remote' };
    }
    case 'missile':
      if (!stock || !isOrdnance(stock[2])) return null;
      return { type: stock[2], group: stock[2] === 'bomb' ? 'bomb' : 'missile' };
    case 'power': case 'cooler': case 'shield': case 'quantum': case 'radar':
      return { type: it.cat, group: it.cat };
    default:
      return null;
  }
}

/**
 * Verfolgungssignal aus dem Record (stats.tracking, targetingParams.trackingSignalType);
 * i, e, c oder null. Bis 03.12.2026 las der Hangar die Zeile „Tracking Signal:"
 * der Beschreibung; die steht nicht mehr im Text, seit die Seite den Wert
 * strukturiert zeigt, und bei Thunderbolt III-G widersprach sie dem Record.
 */
function tracking(s: ItemStats): 'i' | 'e' | 'c' | null {
  const t = s.tracking;
  return t === 'Infrared' ? 'i' : t === 'Electromagnetic' ? 'e' : t === 'CrossSection' ? 'c' : null;
}

/** Schaden aller Kanaele zusammen, wie der Kennwert der Bucht (bay.ts totalDamage). */
const totalDamage = (s: ItemStats): number => Object.values(s.damage ?? {}).reduce((a, b) => a + (typeof b === 'number' && b > 0 ? b : 0), 0);

/** Der Kennwert der Werkstatt und die Zahlen fuer spaeter, je Art. */
function figures(type: LayoutType, s: ItemStats): { f: number | 0; x: Record<string, number | string> } {
  const x: Record<string, number | string> = {};
  const put = (k: string, v: unknown) => { if (typeof v === 'number' && Number.isFinite(v)) x[k] = r1(v); };
  // Kleine Werte (Hitze je Schuss, Streuung) brauchen zwei Stellen.
  const put2 = (k: string, v: unknown) => { if (typeof v === 'number' && Number.isFinite(v)) x[k] = Math.round(v * 100) / 100; };
  // Fuer den Reiter "Erweitert": Haltbarkeit jedes Teils, Schaden je Art je
  // Schuss bzw. Sprengkopf (dP physisch, dE Energie, dD Distortion, dT thermisch).
  put('hp', s.health);
  // Strom und Signatur, wo das Teil sie setzt (Strom nur innerhalb einer Art vergleichbar).
  put('pw', s.powerDraw); put('em', s.em); put('ir', s.ir);
  const dm = s.damage ?? {};
  for (const [k, short] of [['physical', 'dP'], ['energy', 'dE'], ['distortion', 'dD'], ['thermal', 'dT']] as const) {
    if ((dm[k] ?? 0) > 0) put(short, dm[k]);
  }
  switch (type) {
    case 'missile': case 'torpedo': case 'gmissile': case 'bomb': {
      const trk = tracking(s);
      if (trk) x.trk = trk;
      put('blast', s.blastRadius);
      put('arm', s.armTime);
      put('ign', s.igniteTime);
      put('life', s.lifetime);
      put('spd', s.speed);
      // Aufschaltzeit auf zwei Stellen: auf eine gerundet fielen 0,80 s und
      // 0,84 s zusammen, und der Rang im Datenblatt stimmte nicht mehr
      put('lkR', s.lockRange); put2('lkT', s.lockTime); put('lkA', s.lockAngle);
      return { f: Math.round(totalDamage(s)), x };
    }
    case 'gun': case 'rocket': {
      const d = s.damage ?? {};
      const ch = (['physical', 'energy', 'distortion'] as const).filter((k) => (d[k] ?? 0) > 0)
        .sort((a, b) => (d[b] ?? 0) - (d[a] ?? 0))[0];
      if (ch) x.dt = ch === 'physical' ? 'p' : ch === 'energy' ? 'e' : 'd';
      // DPS genau: der Kennwert ist gerundet (455,25 und 455,40 waeren
      // gleichauf), der Rang im Datenblatt zaehlt mit dieser Zahl
      put2('dps', s.dps);
      // Schaden, aber keine eindeutige DPS (Ladewaffe, offene Feuerfolge,
      // Treffer plus Explosion; scripts/lib/waffen-feuer.mjs): Summen der
      // Feuerkraft sind dann nur eine Untergrenze
      if (s.damage && s.dps == null) x.offen = 1;
      put('rate', s.fireRate);
      put('mag', s.magazine);
      put('spd', s.speed); put('rng', s.range);
      put2('spr', s.spreadMax);
      put2('hps', s.heatPerShot); put('ovh', s.overheatTemperature); put('cps', s.coolingPerSecond); put('ovf', s.overheatFixTime);
      // Energiewaffen: Ladungen statt Magazin
      put('chg', s.ammoLoad); put('chr', s.regenPerSec); put2('chd', s.regenCooldown);
      return { f: s.dps ? Math.round(s.dps) : 0, x };
    }
    case 'power': return { f: s.powerOutput ?? 0, x };
    case 'cooler': return { f: s.coolingRate ?? 0, x };
    case 'shield':
      // Pause nach Treffer auf zwei Stellen (3,85 s und 3,86 s sind zwei Raenge)
      put('regen', s.regen); put2('dly', s.damagedRegenDelay); put('down', s.downedRegenDelay);
      // Widerstand und Absorption je Art als Spanne in Prozent, "min|max"
      for (const [key, src] of [['r', s.resist], ['a', s.absorb]] as const) {
        for (const [k, short] of [['physical', 'P'], ['energy', 'E'], ['distortion', 'D']] as const) {
          const v = (src as Record<string, unknown> | undefined)?.[k];
          if (Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number')) x[key + short] = `${Math.round(v[0] * 100)}|${Math.round(v[1] * 100)}`;
        }
      }
      return { f: s.shieldHp ?? 0, x };
    case 'quantum':
      put('cd', s.cooldown); put('fuel', typeof s.fuelPerGm === 'number' ? s.fuelPerGm * 1000 : undefined);
      // Beschleunigung in Mm/s² wie die Geschwindigkeit in Mm/s
      put('a1', typeof s.stageOneAccel === 'number' ? s.stageOneAccel / 1e6 : undefined);
      put('a2', typeof s.stageTwoAccel === 'number' ? s.stageTwoAccel / 1e6 : undefined);
      put('spool', s.spoolTime);
      return { f: s.driveSpeed ? Math.round(s.driveSpeed / 1e6) : 0, x };
    case 'radar': return { f: s.sensitivity ?? 0, x };
  }
}

const shopPrice = (it: Item): number | 0 => {
  const p = it.obtain.filter((o) => o.kind === 'shop' && typeof o.price === 'number' && o.price > 0).map((o) => o.price as number);
  return p.length ? Math.min(...p) : 0;
};

/** Die Wege zum Bauteil als Schluessel fuer extra (siehe LayoutItem); nur, was es gibt. */
function waysOf(it: Item): Record<string, number | string> {
  const w: Record<string, number | string> = {};
  const shops = it.obtain.filter((o) => o.kind === 'shop' && typeof o.price === 'number' && o.price > 0);
  if (shops.length) {
    const min = shops.reduce((a, b) => ((b.price as number) < (a.price as number) ? b : a));
    w.sn = shops.length;
    // "Laden - Bereich - Ort": der Ort steht hinten
    w.sl = min.loc.split(' - ').pop()!.trim();
  }
  const recipe = recipeForItem(it);
  if (recipe) {
    w.ct = recipe.craft_time_seconds;
    w.cm = recipe.missions?.length ?? 0;
    w.cu = craftEntryPath(recipe);
  }
  if (pageItemIds.has(it.id)) w.pg = 1;
  return w;
}

let memo: { data: LayoutData; json: string; hash: string } | null = null;

function build(): LayoutData {
  const PAINT_FILE = paintFile();
  const RACK_FILE = rackFile();
  // Ports klein wie im Loadout: der Datenlauf schreibt sie so, aeltere Staende nicht.
  const TURRETS = Object.fromEntries(Object.entries(turretFile().ships ?? {}).map(([id, ps]) => [id, Object.fromEntries(Object.entries(ps).map(([k, v]) => [k.toLowerCase(), v]))]));
  // Katalog: je Art und Groesse ein Eintrag; Namen mit mehreren Groessen
  // bekommen je Groesse einen eigenen Schluessel '<id>~<groesse>'.
  const out: Record<string, LayoutItem> = {};
  const byName = new Map<string, Map<number, string>>();
  // Record-Klasse -> Schluessel der Ausfuehrung: die Serienbelegung nennt die
  // Klasse, und gleich grosse Ausfuehrungen eines Namens unterscheiden sich
  // seit dem 03.12.2026 auch nur in ihren Werten (src/lib/ausfuehrungKlasse.ts)
  const byCls = new Map<string, string>();
  for (const it of items) {
    const type = itemType(it);
    if (!type || PLACEHOLDER.test(it.name)) continue;
    const g = it.game ?? {};
    const ways = waysOf(it);
    // Gleich grosse Ausfuehrungen („Jericho XL“ von Hurston und Firestorm)
    // bekommen eigene Schluessel; die erste je Groesse behaelt den bisherigen
    // (scripts/lib/item-ausfuehrung.mjs), gespeicherte Loadouts bleiben gueltig.
    // Unterscheiden sich die Klassen der Ausfuehrungen, steht sie nur an der
    // Ausfuehrung (`class`), und die gemeinsame Klasse des Eintrags ist leer.
    const vkeys = g.variants?.length ? ausfuehrungsSchluessel(it.id, g.variants) : [];
    const variants = g.variants?.length
      ? g.variants.map((v, vi) => ({ size: v.size, grade: v.grade, maker: v.manufacturer, klasse: v.class ?? g.class ?? null, stats: v.stats, key: vkeys[vi], klassen: klassenDerAusfuehrung(v) }))
      : [{ size: g.size, grade: g.grade ?? null, maker: g.manufacturer ?? null, klasse: g.class ?? null, stats: g.stats ?? null, key: it.id, klassen: [] as string[] }];
    for (const v of variants) {
      // Groesse 0 sind die Komponenten der Bodenfahrzeuge und der kleinsten
      // Gleiter (PIN, Radix, Frost-Star SL); sie passen nur in Slots der
      // Groesse 0. Waffen und Raketen der Groesse 0 kennt kein Slot.
      if (typeof v.size !== 'number' || v.size < minSize(type) || !v.stats) continue;
      const { f, x } = figures(type, v.stats);
      // Bordwaffen ohne eindeutige DPS (x.offen) bleiben in der Werkstatt:
      // sie sitzen ab Werk an Schiffen (Singe, Sledge, WAR …), ihr Kennwert
      // ist 0 und die Anzeige sagt „–" (assets/hangar-layouts.js figOffen)
      if (!f && !x.offen) continue;
      const de = g.nameDe?.trim();
      out[v.key] = [it.name, de && de !== it.name ? de : 0, type, v.size, v.maker || 0, v.klasse || 0, v.grade || 0, f, { ...x, ...ways }, shopPrice(it), it.obtain.length || g.lootable ? 1 : 0];
      const n = norm(it.name);
      const sizes = byName.get(n) ?? new Map<number, string>();
      if (!sizes.has(v.size)) sizes.set(v.size, v.key);
      byName.set(n, sizes);
      for (const c of v.klassen) if (!byCls.has(c)) byCls.set(c, v.key);
    }
  }

  // Halterungen aus dem Katalog: deutscher Name, Hersteller, Ladenpreis.
  const rackCat = new Map<string, Item>();
  for (const it of items) if (RACK_CATEGORIES.has(it.category)) rackCat.set(norm(it.name), it);
  // Das Spiel vergibt Namen locker: "MSD-481 Missile Rack" heisst auch eine
  // Halterung mit 8x S3, "Missile Rack" ist bei Kruger 4x S1 und an der
  // Aurora 1x S2. Der Katalogeintrag (deutscher Name, Ladenpreis) gilt nur
  // fuer die Klasse, deren Belegung er nennt ("Missiles: 2xS2"); nennt er
  // keine, nur wenn der Name eindeutig ist. Jede andere Klasse bekommt ihren
  // eigenen Schluessel ohne Katalogdaten.
  const sigs = new Map<string, Set<string>>();
  for (const r of Object.values(RACK_FILE.racks ?? {})) {
    if (!r?.name) continue;
    const n = norm(r.name);
    sigs.set(n, (sigs.get(n) ?? new Set()).add(`${r.size}|${r.n}|${r.ms}|${[...(r.types ?? [])].sort().join(',')}`));
  }
  const capOf = (it: Item): string | null => {
    const d = it.game?.desc ?? '';
    const m = /\b(\d+)\s*x\s*S0?(\d+)\b/i.exec(d) ?? /\bcarries\s+(\d+)\s+S(\d+)\b/i.exec(d);
    return m ? `${Number(m[1])}|${Number(m[2])}` : null;
  };
  const catFor = (r: RackRow): Item | undefined => {
    const it = rackCat.get(norm(r.name ?? ''));
    if (!it) return undefined;
    const cap = capOf(it);
    if (cap) return cap === `${r.n}|${r.ms}` ? it : undefined;
    return sigs.get(norm(r.name ?? ''))?.size === 1 ? it : undefined;
  };
  const pool = new Set(Object.values(out).map((x) => `${x[2]}|${x[3]}`));
  const racks: Record<string, LayoutRack> = {};
  const ORDER: readonly OrdnanceType[] = ['missile', 'torpedo', 'gmissile', 'bomb'];
  /**
   * Halterung der Spieldatei als Eintrag der Werkstatt; null, wenn ihre
   * Plaetze nichts aus dem Katalog aufnehmen. Nimmt sie mehrere Arten, gilt
   * die des Serienteils (want), sonst die erste; jede weitere Art bekommt
   * einen eigenen Schluessel '<halter>~<art>', damit ein Schluessel genau
   * eine Art meint.
   */
  function rackOf(cls: string, want: OrdnanceType): string | null {
    const r = RACK_FILE.racks?.[cls];
    // Ohne Namen im Spiel traegt die Datei die Klasse; die zeigt die Werkstatt nicht.
    if (!r?.name || /^[A-Za-z0-9]+_[A-Za-z0-9_]+$/.test(r.name) || !Number.isInteger(r.n) || !Number.isInteger(r.ms) || (r.n as number) < 1 || (r.ms as number) < 1) return null;
    const ok = ammoTypes(r.types);
    const accepted = ORDER.filter((t) => ok.has(t) && pool.has(`${t}|${r.ms}`));
    if (!accepted.length) return null;
    const type = accepted.includes(want) ? want : accepted[0];
    const cat = catFor(r);
    const key = (cat?.id ?? cls.toLowerCase().replace(/[^a-z0-9._-]/g, '-')) + (type === accepted[0] ? '' : `~${type}`);
    if (!racks[key]) {
      const de = cat?.game?.nameDe?.trim();
      racks[key] = [r.name, de && de !== r.name ? de : 0, typeof r.size === 'number' ? r.size : 0, r.n as number, r.ms as number, type, cat?.game?.manufacturer || 0, cat ? shopPrice(cat) : 0];
    }
    return key;
  }
  /**
   * Die Halterungen eines Raketenports, Serie zuerst; undefined ohne Wahl,
   * an einem gesperrten Port oder wenn die Serie nicht zum Loadout passt.
   * Ein Port unter einem Traeger zaehlt, wenn er der einzige Raketenport
   * darunter ist.
   */
  function rackChoice(id: string, port: string, type: OrdnanceType, size: number, count: number): string[] | undefined {
    const all = RACK_FILE.ships?.[id] ?? {};
    const under = Object.keys(all).filter((k) => k.startsWith(`${port}/`));
    const p = all[port] ?? (under.length === 1 ? all[under[0]] : undefined);
    const stock = p?.rack ? RACK_FILE.racks?.[p.rack] : undefined;
    // Datenstand der Halterungen und des Loadouts muessen zusammenpassen.
    if (!p?.rack || p.locked || !stock || stock.n !== count || stock.ms !== size) return undefined;
    const first = rackOf(p.rack, type);
    if (!first || racks[first][5] !== type) return undefined;
    // Die Serie steht in fit nicht immer (das Spiel prueft Serien-Loadouts nicht): rack und fit zusammen.
    // Gleiche Halterungen unter zwei Klassen (MSD-322 und seine Meteor-Fassung) bieten sich einmal an.
    const same = (k: string) => JSON.stringify(racks[k].slice(0, 6));
    const seen = new Set([same(first)]);
    const rest: string[] = [];
    for (const c of p.fit ?? []) {
      const k = c === p.rack ? null : rackOf(c, type);
      if (!k || seen.has(same(k))) continue;
      seen.add(same(k));
      rest.push(k);
    }
    return rest.length ? [first, ...rest] : undefined;
  }

  // Slots: je Schiff die tauschbaren Items in Loadout-Reihenfolge.
  const ships: Record<string, LayoutSlot[]> = {};
  const turmKeys = new Map<string, string[]>();
  for (const id of HANGAR_IDS) {
    const slots: LayoutSlot[] = [];
    for (const port of shipGeometry(id).ports) {
      const base = port.name.replace(/^hardpoint_/, '');
      // Halterungen nur, wo eine einzige Rakete im Port sitzt: eine gemischte
      // Serienbelegung (Buccaneer) hat keinen Slot, der die Halterung traegt.
      const ordnance = port.items.filter((x) => x.cat === 'missile').length;
      port.items.forEach((it, i) => {
        // Groesse 0 kommt durch: Komponenten der Bodenfahrzeuge finden ihr
        // Katalogteil (minSize), Waffen und Raketen der Groesse 0 finden keins
        // und fallen unten heraus.
        if (typeof it.size !== 'number' || it.size < 0) return;
        // Ein Platzhalter des Spiels (RADR_S00_Fake am Radarturm der ROC-DS,
        // RADR_S02_Fake an der Mole) ist kein Bauteil und kein Slot.
        if (/_fake$/i.test(it.cls)) return;
        const stock = byCls.get(it.cls.toLowerCase()) ?? (it.name ? byName.get(norm(it.name))?.get(it.size) : undefined);
        const t = typeOf(it, stock ? out[stock] : undefined, pilotSteers(TURRETS[id]?.[port.name.toLowerCase()]));
        if (!t) return;
        // Eine Waffe, die der Katalog nicht als Bordwaffe fuehrt (Bergbau-,
        // Bergungs- oder Traktorlaser), ist kein Slot der Werkstatt; eine
        // Rakete ohne Katalog-Item hat schon in typeOf keine Art.
        if (!stock && t.type === 'gun') return;
        if (stock && out[stock][2] !== t.type) return;
        const key = port.items.length > 1 ? `${base}.${i}` : base;
        const rk = ordnance === 1 && isOrdnance(t.type) ? rackChoice(id, port.name, t.type, it.size, it.count) : undefined;
        slots.push(rk ? [key, t.type, it.size, stock ?? 0, t.group, it.count, rk] : [key, t.type, it.size, stock ?? 0, t.group, it.count]);
        if (t.group === 'pilot' && it.carrier === 'turret') turmKeys.set(id, [...(turmKeys.get(id) ?? []), key]);
      });
    }
    // Halterungen, die das Schiff ab Werk leer traegt: das Spiel setzt die
    // Halterung an den Port, aber keine Munition hinein (Eclipse 3x S9,
    // Gladiator 4x S5). Das Loadout kennt den Port dann gar nicht. Die
    // Werkstatt bietet ihn als leeren Slot an, mit den Plaetzen der
    // Halterung; eine Serienrakete erfindet sie nicht.
    const armed = new Set<string>(shipGeometry(id).ports.filter((p) => p.items.some((x) => x.cat === 'missile')).map((p) => p.name));
    const rackPorts = Object.entries(RACK_FILE.ships?.[id] ?? {});
    for (const [pname, p] of rackPorts) {
      const port = pname.split('/')[0];
      // Wie rackChoice: unter einem Traeger nur, wenn er genau eine Halterung traegt.
      if (rackPorts.filter(([k]) => k.split('/')[0] === port).length !== 1) continue;
      if (armed.has(port) || p.locked || !p.rack) continue;
      const r = RACK_FILE.racks?.[p.rack];
      const ok = ammoTypes(r?.types);
      const want = ORDER.find((t) => ok.has(t) && pool.has(`${t}|${r?.ms}`));
      const rk = want ? rackOf(p.rack, want) : null;
      if (!rk) continue;
      const [, , , n, ms, type] = racks[rk];
      const key = port.replace(/^hardpoint_/, '');
      if (slots.some((x) => x[0] === key)) continue;
      const choice = rackChoice(id, port, type, ms, n);
      slots.push([key, type, ms, 0, type === 'bomb' ? 'bomb' : 'missile', n, choice ?? 0, 1]);
    }
    if (slots.length) ships[id] = slots;
  }

  // Nur Bauteile, die in mindestens einen Slot passen: die Datei traegt keine
  // Teile, die niemand einbauen kann.
  const fits = new Set<string>();
  for (const slots of Object.values(ships)) for (const s of slots) fits.add(`${s[1]}|${s[2]}`);
  for (const r of Object.values(racks)) fits.add(`${r[5]}|${r[4]}`);
  const used: Record<string, LayoutItem> = {};
  for (const k of Object.keys(out).sort()) if (fits.has(`${out[k][2]}|${out[k][3]}`)) used[k] = out[k];
  const models: Record<string, string> = {};
  for (const [file, a] of Object.entries(WEAPON_MODELS)) {
    const key = a.key ?? file;
    if (used[key]?.[2] === 'gun') models[key] = `${a.url}?v=${a.v}`;
  }
  for (const [file, a] of Object.entries(COMPONENT_MODELS)) {
    const key = a.key ?? file;
    if (used[key] && COMPONENT_TYPES.has(used[key][2])) models[key] = `${a.url}?v=${a.v}`;
  }
  const paints: Record<string, ShipPaints> = {};
  const hx = (c: unknown) => (typeof c === 'string' && HEX.test(c.toLowerCase()) ? c.toLowerCase() : null);
  for (const id of HANGAR_IDS) {
    const p = PAINT_FILE.ships?.[id];
    const base = p ? [hx(p.base?.a), hx(p.base?.b), hx(p.base?.c)] : [];
    if (!p || base.length !== 3 || base.some((c) => !c)) continue;
    const list = (p.paints ?? []).flatMap((r) => {
      const col = [hx(r.a), hx(r.b), hx(r.c)];
      const id = String(r.id ?? '').toLowerCase();
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id) || typeof r.name !== 'string' || !r.name.trim() || col.some((c) => !c)) return [];
      const fin = (['a', 'b', 'c'] as const).map((k) => {
        const f = r.finish?.[k], sp = hx(f?.specular), g = f?.gloss;
        return sp && Number.isFinite(g) && g! >= 0 && g! <= 255 ? ([sp, Math.round(g!)] as const) : null;
      });
      const row = [id, r.name.trim(), col[0]!, col[1]!, col[2]!, r.pattern ? 1 : 0] as const;
      return [fin.every(Boolean) ? ([...row, fin as [PaintFinish, PaintFinish, PaintFinish]] as const) : row];
    });
    if (list.length) paints[id] = { base: base as [string, string, string], list };
  }
  // Punktverteidigung: die PDC-Kanonen der Tuerme mit ihrer DPS aus dem
  // Katalog (genau, nicht der gerundete Kennwert). Eine Kanone ohne
  // Katalogeintrag zaehlt nicht mit, statt eine Zahl zu erfinden.
  const pdc: Record<string, readonly [number, number]> = {};
  for (const id of HANGAR_IDS) {
    let n = 0, dps = 0;
    for (const port of shipGeometry(id).ports) {
      for (const it of port.items) {
        if (it.cat !== 'weapon' || it.carrier !== 'turret' || it.turretKind !== 'pdc' || typeof it.size !== 'number') continue;
        const key = byCls.get(it.cls.toLowerCase()) ?? (it.name ? byName.get(norm(it.name))?.get(it.size) : undefined);
        const row = key ? out[key] : undefined;
        const d = row?.[2] === 'gun' ? (typeof row[8].dps === 'number' ? row[8].dps : row[7]) : 0;
        if (!d) continue;
        n += it.count;
        dps += d * it.count;
      }
    }
    if (n) pdc[id] = [n, Math.round(dps * 100) / 100];
  }
  // Nur Halterungen, die ein Slot anbietet (rackOf legt auch verworfene an).
  const offered = new Set(Object.values(ships).flatMap((slots) => slots.flatMap((s) => (Array.isArray(s[6]) ? s[6] : []))));
  const rackOut: Record<string, LayoutRack> = {};
  for (const k of Object.keys(racks).sort()) if (offered.has(k)) rackOut[k] = racks[k];
  // Aktive Schildgeneratoren: Raumschiffe zaehlen hoechstens zwei (D-20).
  // Bodenfahrzeuge zaehlen alle, wie im Schiffsblatt.
  const spaceship = new Map((VEHICLES as unknown as { vehicles: { id: string; isSpaceship?: boolean }[] }).vehicles.map((v) => [v.id, v.isSpaceship !== false]));
  const shieldAct: Record<string, number> = {};
  for (const [id, slots] of Object.entries(ships)) {
    const n = slots.reduce((a, s) => a + (s[1] === 'shield' ? s[5] : 0), 0);
    if (n > 2 && spaceship.get(id) !== false) shieldAct[id] = 2;
  }

  const pilotTurm: Record<string, string[]> = {};
  for (const id of HANGAR_IDS) {
    const keys = turmKeys.get(id);
    if (keys?.length) pilotTurm[id] = keys;
  }
  return { v: 1, items: used, ships, models, paints, racks: rackOut, pdc, shieldAct, pilotTurm };
}

function ensure() {
  if (!memo) {
    const data = build();
    const json = JSON.stringify(data);
    memo = { data, json, hash: createHash('sha1').update(json).digest('hex').slice(0, 8) };
  }
  return memo;
}

/** Die ganze Datei als Objekt; je Build einmal gerechnet. */
export const layoutData = (): LayoutData => ensure().data;
/** Der ausgelieferte Text von /hangar-layouts.json. */
export const layoutJson = (): string => ensure().json;
/** Die URL der Datei mit Inhalts-Hash: ein Datenlauf ist sofort sichtbar, nicht erst nach einem Tag Cache. */
export const layoutDataHref = (): string => `/hangar-layouts.json?v=${ensure().hash}`;
