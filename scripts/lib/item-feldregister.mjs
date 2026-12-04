// item-feldregister.mjs — jedes Feld des Item-Katalogs mit seiner Quelle und
// der Pruefung, die es haelt.
//
// Krisz 29.11.2026: „bei jedem item MUSS jede datenpunkt IMMER stimmen!"
// Damit das auch fuer Felder gilt, die erst kuenftig dazukommen, steht hier
// jedes Feld, das assets/universal-items.json fuehrt. verify:item-felder
// (Schiene A) reisst, sobald der Katalog ein Feld traegt, das hier fehlt, oder
// eine Anzeige (Datenblatt, Werkbank) einen Wert liest, der hier nicht als
// gepruefter Wert steht. Ein neues Feld braucht also zuerst eine Gegenprobe.
//
// quelle:
//   'spieldaten'  aus dem Record; verify:item-spieldaten (Schiene B) rechnet
//                 den Wert unabhaengig aus dem Rohauszug nach
//                 (scripts/lib/item-feldpruefung.mjs)
//   'spieltext'   aus dem Kopf der Spielbeschreibung; ebenfalls dort geprueft
//   'abgeleitet'  aus anderen Feldern gerechnet; verify:item-felder rechnet nach
//   'tor'         haelt ein eigenes, benanntes Tor (pruefung: npm-Skripte;
//                 verify:item-felder reisst, wenn eins davon nicht existiert)
//   'regel'       keine Angabe des Spiels, sondern die Ordnung der Seite nach
//                 einer benannten Regel (modul: muss existieren)
//   'ausnahme'    ein Wert ohne belegte Quelle, der gerade gestrichen wird
//                 (grund: …); WARNUNG, solange der Katalog ihn fuehrt, FEHLER,
//                 sobald er weg ist und der Eintrag noch steht (Zombie)
//   'marke'       keine Angabe ueber das Item, sondern ueber die Seite
// anzeige: der Wert erscheint auf Datenblatt oder Werkbank.
//
// Dazu der Schnitt, den die Gegenprobe abzeichnet: schnittVon(item) sind genau
// die Werte eines Items, die verify:item-spieldaten gegen den Record haelt.
// Ein gruener Lauf schreibt je Item dessen Pruefsumme nach
// scripts/lib/item-gegenprobe.json; verify:item-felder vergleicht sie mit dem
// Katalog. So reisst die Auslieferung, sobald ein Wert nach der letzten
// Gegenprobe anders aussieht, auch ohne Spielinstallation.

import { createHash } from 'node:crypto';

const S = (anzeige = true) => ({ quelle: 'spieldaten', anzeige });

/** Felder unter item.game */
export const GAME_FELDER = {
  gameType: S(false), subType: S(false), size: S(), sizes: { quelle: 'abgeleitet', anzeige: true, aus: 'variants[].size' },
  grade: { quelle: 'spieltext', anzeige: true, rueckfall: 'AttachDef.Grade' },
  class: { quelle: 'spieltext', anzeige: true },
  manufacturer: { quelle: 'tor', pruefung: ['verify:hersteller'], anzeige: true },
  // Kuerzel folgt seit #509 der Hersteller-Ordnung (scripts/lib/hersteller-ordnung.mjs:
  // Kuerzel des meistgenutzten Records je Hersteller), nicht dem Record des Items
  manufacturerCode: { quelle: 'tor', pruefung: ['verify:hersteller'], anzeige: false }, volumeScu: S(), nameDe: S(), desc: S(), descDe: S(), guid: S(false), guidAliases: S(false),
  rarity: S(), lootable: S(), lootReason: S(), weight: S(), part: S(), color: S(), archetype: S(), specialization: S(),
  setId: { quelle: 'regel', modul: 'scripts/lib/armor-sets.mjs', anzeige: true },
  variants: S(), stats: S(),
  ohneWerte: { quelle: 'marke', anzeige: true },
};

/** Felder unter item.game.stats (und variants[].stats) */
export const STAT_FELDER = {
  // Waffen
  damage: S(), pellets: S(), damageCharged: S(), explosionDamage: S(), blastRadius: S(), fireRate: S(),
  dps: { quelle: 'abgeleitet', anzeige: true, aus: 'damage x fireRate / 60' },
  magazine: S(), chargeTime: S(), speed: S(false), lifetime: S(),
  range: { quelle: 'abgeleitet', anzeige: false, aus: 'speed x lifetime' },
  spreadMin: S(false), spreadMax: S(false), ammoLoad: S(false), regenPerSec: S(false), regenCooldown: S(false),
  heatPerShot: S(false), overheatTemperature: S(false), coolingPerSecond: S(false), overheatFixTime: S(false),
  // weitere Feuermodi: fuehrt CL 13220821 bei keinem Item; die Gegenprobe kennt
  // dafuer noch keine Erwartung und meldet jeden Wert als unbelegt (FEHLER)
  modes: S(false),
  // Halter: Plaetze fuer Raketen, Torpedos, Bomben je Groesse und Art (Ports des Halters)
  ordnance: S(),
  // Raketen, Bomben
  armTime: S(false), igniteTime: S(false), lockRange: S(false), lockRangeMin: S(false), lockTime: S(false), lockAngle: S(false),
  // Verfolgungssignal gelenkter Raketen und Torpedos (targetingParams.trackingSignalType)
  tracking: S(),
  // Bauteile
  health: S(), powerDraw: S(false), em: S(false), ir: S(false), shieldHp: S(), regen: S(), decayRatio: S(false),
  downedRegenDelay: S(false), damagedRegenDelay: S(false), absorb: S(false), sensitivity: S(), coolingRate: S(),
  powerOutput: S(), driveSpeed: S(), cooldown: S(), fuelPerGm: S(false), stageOneAccel: S(false), stageTwoAccel: S(false),
  spoolTime: S(false), fuelCapacity: S(), jammerRange: S(), empRadius: S(), distortionDamage: S(),
  scmSpeed: S(), maxSpeed: S(), boostForward: S(), pitch: S(), yaw: S(), roll: S(),
  // Ruestung, Kleidung
  resist: S(), integrityToBreak: S(false), oxygen: S(false), fovMin: S(false), fovMax: S(false),
  tempMin: S(), tempMax: S(), radiation: S(), storageScu: S(),
  // Essen, Trinken
  ndr: { quelle: 'spieltext', anzeige: true }, effects: { quelle: 'spieltext', anzeige: true },
  // Bergbau-Module und -Gadgets (03.12.2026, scripts/lib/bergbau-wirkung.mjs):
  // Wirkung in Prozent bzw. additiv je Wirkung, Wirkdauer und Einsaetze aktiver Module
  bergbau: S(), bergbauPlus: S(), modDuration: S(), modUses: S(),
};

/** Felder je Ausfuehrung (game.variants[]) */
export const VARIANT_FELDER = {
  guid: S(false), guidAliases: S(false), cls: S(false), size: S(), grade: { quelle: 'spieltext', anzeige: true, rueckfall: 'AttachDef.Grade' },
  class: { quelle: 'spieltext', anzeige: true },
  manufacturer: { quelle: 'tor', pruefung: ['verify:hersteller'], anzeige: true }, manufacturerCode: { quelle: 'tor', pruefung: ['verify:hersteller'], anzeige: false },
  // nur, wo die Ausfuehrung ein anderes Teil ist als der Eintrag (Helm/Beine)
  category: { quelle: 'regel', modul: 'scripts/datamine-items.mjs', anzeige: true },
  // Art im Spiel (AttachDef.Type), nur wo sie sich vom Eintrag unterscheidet (RN-7s: Duese und Tankarm)
  gameType: S(false),
  // Die Laeden der Preisquelle gehoeren zu dieser Ausfuehrung (Kategorie passt zur Art)
  laden: { quelle: 'regel', modul: 'scripts/lib/laden-art.mjs', anzeige: true },
  stats: S(),
  // Schiffe, die einen Record der Ausfuehrung ab Werk tragen (src/data/ship-loadouts.json, ship-klassen.json);
  // verify:geschwister [2] rechnet sie aus dem Nachweis nach
  schiffe: { quelle: 'tor', pruefung: ['verify:geschwister'], anzeige: true },
};

/** Felder direkt am Katalog-Eintrag (ausserhalb von game) */
export const ITEM_FELDER = {
  id: { quelle: 'marke', anzeige: false },
  name: S(),
  category: { quelle: 'regel', modul: 'scripts/lib/kategorie-ordnung.mjs', anzeige: true },
  // Bezugswege und Preise: Shop-Zeilen gegen die Fremdquelle (Schiene B, mit Verzug), Blaetter gegen den Katalog
  obtain: { quelle: 'tor', pruefung: ['verify:items', 'verify:bezugswege'], anzeige: true },
  fund: { quelle: 'tor', pruefung: ['verify:loot-fundorte'], anzeige: true },
  // Fundort-Prosa aus der alten Recherche, keine Spieldaten (Krisz 29.11.2026
  // „Streichen, Belegtes zeigen"); faellt im Thread „Items-Werkbank
  // uebersichtlicher machen" weg, danach gehoert dieser Eintrag gestrichen.
  guide: { quelle: 'ausnahme', grund: 'Fundort-Guide ohne Spielbeleg, wird gestrichen (Krisz 29.11.2026)', anzeige: true },
  game: S(),
  nichtImSpiel: { quelle: 'marke', anzeige: true },
  // Ab Werk (Krisz 03.12.2026, Cyclone-EMP): Schiffe aus der Serienbelegung
  // ueber den Namen im Spiel, alte Namen ueber die Klasse ihres Schluessels
  // (scripts/lib/ab-werk.mjs); verify:ab-werk rechnet nach und prueft Seiten
  // und Werkbank
  werk: { quelle: 'tor', pruefung: ['verify:ab-werk'], anzeige: true },
  werkAls: { quelle: 'tor', pruefung: ['verify:ab-werk'], anzeige: true },
};

/** Quellen, deren Werte die Gegenprobe gegen den Record haelt. */
const GEPRUEFT = new Set(['spieldaten', 'spieltext', 'abgeleitet']);
const nimm = (o, reg) => {
  if (!o || typeof o !== 'object') return null;
  const aus = {};
  for (const k of Object.keys(o).sort()) {
    const r = reg[k];
    // Unbekannte Felder kommen mit: verify:item-felder meldet sie ohnehin,
    // und ein Wert ohne Registereintrag darf die Summe nicht unveraendert lassen.
    if (r && !GEPRUEFT.has(r.quelle) && k !== 'ohneWerte') continue;
    aus[k] = o[k];
  }
  return aus;
};

/** Die Werte eines Items, die verify:item-spieldaten prueft (ohne Bezugswege, Kategorie, Hersteller, Set). */
export function schnittVon(item) {
  const g = item?.game;
  if (!g) return null;
  const game = nimm(g, GAME_FELDER);
  if (Array.isArray(g.variants)) game.variants = g.variants.map((v) => nimm(v, VARIANT_FELDER));
  return { name: item.name, game };
}

/** Kurze Pruefsumme des Schnitts (stabil gegen die Reihenfolge der Schluessel). */
export function schnittSumme(item) {
  const s = schnittVon(item);
  if (!s) return null;
  const ordne = (x) => (Array.isArray(x) ? x.map(ordne) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, ordne(x[k])])) : x);
  return createHash('sha1').update(JSON.stringify(ordne(s))).digest('hex').slice(0, 12);
}
