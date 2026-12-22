// datamine-items.mjs — Item-Finder-Datenbank direkt aus den Spieldateien (node-nativ
// über den DataCore-Reader, kein scmdb/unforge). Ersetzt das Namens-Raten des alten
// Katalogs durch die spiel-eigene Item-Taxonomie und ergänzt echte Stats.
//
// Grundsatz (wie build-universal-db): KEINE erfundenen Werte. Ein Feld, das ein Item
// nicht hat, bleibt weg — nichts wird aufgefüllt. Preise/Kauforte sind serverseitig
// (nicht in der p4k) und kommen weiter aus UEX; sie sind hier bewusst NICHT enthalten.
//
// Je Item: Identität (Typ→Kategorie, Size, Grade, Hersteller, EN+DE-Name/Beschreibung,
// Inventar-Volumen, stabile GUID) + typ-spezifische Kennzahlen (Schild/QD/Kühler/…,
// Waffen-Schaden via Magazin→Munition, Rüstungs-Resistenz via geteiltem Makro).
//
// Aufruf: node scripts/datamine-items.mjs [--p4k <Data.p4k>] [--debug]
// Ausgabe: assets/items-gamefiles.json
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openP4k, DEFAULT_P4K, clientManifest } from './lib/p4k.mjs';
import { openDataCore } from './lib/datacore.mjs';
import { buildTagIndex, leafUnder } from './lib/tags.mjs';
import { resolveArmorSets, shortNamesByStem } from './lib/armor-sets.mjs';
import { parseGlobalIni } from './lib/global-ini.mjs';
import { ausfuehrungen, schadensarten, werteKennung, schiffeJeKlasse, schiffeVon } from './lib/item-ausfuehrung.mjs';
import { herstellerOrdnen, kopfHersteller, kopierteKoepfe } from './lib/hersteller-ordnung.mjs';
import { primaerFeuerart, feuerart, abdrueckende, schadenJeSchuss, dpsAus } from './lib/waffen-feuer.mjs';
import { nichtSpieler } from './lib/record-art.mjs';
import { waffenKategorie, waffenKlasse, istWerkzeug, wurfArt, MINE_KOMPONENTE } from './lib/waffen-klasse.mjs';
import { bergbauAus, KOPF_BERGBAU, uebersetzungVeraltet } from './lib/bergbau-wirkung.mjs';
import { namensHerkunft } from './lib/namens-schluessel.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, '..', 'assets', 'items-gamefiles.json');
const GESCHWISTER_NACHWEIS = resolve(__dirname, '..', 'src', 'data', 'item-geschwister.json');
const WAFFEN_NACHWEIS = resolve(__dirname, '..', 'src', 'data', 'waffen-klassen.json');
const argv = process.argv.slice(2);
const argOf = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
const DEBUG = argv.includes('--debug');
const norm = (s) => (s || '').replace(/\\/g, '/');

// ---- p4k / DataCore / Localization (EN + DE) ----
const p4k = openP4k(argOf('--p4k') ?? DEFAULT_P4K);
const dcb = p4k.read(/^Data[\\/]Game2\.dcb$/i);
const iniEn = p4k.read(/Localization[\\/]english[\\/]global\.ini$/i).toString('utf8');
let iniDe = null;
for (const rx of [/Localization[\\/]german[\\/]global\.ini$/i, /Localization[\\/]german_\(germany\)[\\/]global\.ini$/i]) {
  try { iniDe = p4k.read(rx).toString('utf8'); break; } catch { /* nächste Variante */ }
}
p4k.close();
// Patch-Kennung aus build_manifest.id neben der p4k (best effort, wie
// datamine-crafting.mjs/extract-hardpoints.mjs). Vorher stand hier ein
// statischer Branch-String OHNE Changelist-Nummer — zwei Laeufe gegen
// verschiedene Builds desselben Branches waeren ununterscheidbar gewesen (D-16).
let patchLabel = 'sc-alpha-4.9.0'; // Fallback, falls build_manifest.id fehlt
{
  const d = clientManifest(argOf('--p4k') ?? DEFAULT_P4K);
  if (d?.Branch && d?.RequestedP4ChangeNum) patchLabel = `${d.Branch}@${d.RequestedP4ChangeNum}`;
}

const EN = parseGlobalIni(iniEn), DE = parseGlobalIni(iniDe);
// Nicht übersetzte Einträge liefert die deutsche global.ini als sichtbaren
// Fehlerstring („! GERMAN_(GERMANY) TRANSLATION NOT FOUND FOR LOCID: … !").
// Der muss weg — sonst steht er als Item-Name auf den DE-Seiten. In dem Fall
// gilt: kein DE-Name, die UI fällt auf den englischen zurück. Ein nacktes
// "PH" ist ebenfalls Platzhalter (rrs_specialist_light_helmet_01_05_01, 4.10.3).
const BAD_LOC = /^@|^PH$|PLACEHOLDER|LOC_EMPTY|\[PH\]|TRANSLATION NOT FOUND/;
const locFrom = (map, k) => { if (!k || typeof k !== 'string' || !k.startsWith('@')) return null; const v = map.get(k.slice(1).toLowerCase()); return v && !BAD_LOC.test(v) ? v : null; };
const locEn = (k) => locFrom(EN, k);
const locDe = (k) => locFrom(DE, k);

const db = openDataCore(dcb);
const TAGS = buildTagIndex(db);
const SHORT_SETS = shortNamesByStem(EN);

// ---- Tag-Facetten je Item ----
// Nur echte Blätter übernehmen: viele Items tragen den Kategorie-Knoten selbst
// (blankes `Armor.FPS.Set` ohne Set, `Global.Color` ohne Farbe) — das ist „nicht
// gesetzt" und darf nicht als Wert durchgereicht werden.
const RARITY_ORDER = { Common: 1, Uncommon: 2, Rare: 3, Epic: 4, Legendary: 5 };
function facetsFrom(paths) {
  const f = {};
  const weight = leafUnder(paths, 'Armor.FPS.Type.');
  if (weight) f.weight = weight;
  const part = leafUnder(paths, 'Armor.FPS.Part.');
  if (part) f.part = part;
  const rarity = leafUnder(paths, 'LootGeneration.LootRarity.');
  if (rarity && RARITY_ORDER[rarity]) f.rarity = rarity;
  const arche = leafUnder(paths, 'Armor.FPS.Archetype.');
  if (arche) f.archetype = arche;
  const spec = leafUnder(paths, 'Armor.FPS.Specialization.');
  if (spec) f.specialization = spec;
  const color = leafUnder(paths, 'Global.Color.');
  if (color) f.color = color;
  // Loot-Erzeugbarkeit: die einzige beweisbare Aussage über „kann das droppen?".
  // `CannotGenerateAsLoot.PromotionalItem` -> reason `PromotionalItem`; der blanke
  // Knoten `CannotGenerateAsLoot` bedeutet „gar nicht lootbar, ohne Begründung".
  const no = paths.find((p) => p.startsWith('LootGeneration.CannotGenerateAsLoot'));
  if (no) {
    f.lootable = false;
    const reason = no.slice('LootGeneration.CannotGenerateAsLoot'.length).replace(/^\./, '');
    if (reason) f.lootReason = reason;
  } else if (paths.some((p) => p.startsWith('LootGeneration.CanGenerateAsLoot'))) {
    f.lootable = true;
  }
  return f;
}

// ---- generische Reader-Helfer ----
const findType = (o, rx, hits = []) => { if (!o || typeof o !== 'object') return hits; if (o.__type && rx.test(o.__type)) hits.push(o); for (const v of Object.values(o)) if (v && typeof v === 'object') findType(v, rx, hits); return hits; };
const first = (o, rx) => findType(o, rx)[0] || null;
const findKey = (o, key) => { let r; (function w(x) { if (r !== undefined || !x || typeof x !== 'object') return; if (key in x && x[key] != null) { r = x[key]; return; } for (const v of Object.values(x)) w(v); })(o); return r; };
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : (typeof v === 'object' && v && typeof v.value === 'number' ? v.value : null));
const round = (v, p = 2) => (v == null ? null : Math.round(v * 10 ** p) / 10 ** p);
const clean = (obj) => { const o = {}; for (const [k, v] of Object.entries(obj)) if (v != null && v !== '' && !(typeof v === 'number' && v === 0 && ZERO_DROP.has(k))) o[k] = v; return o; };
const ZERO_DROP = new Set(); // Felder, bei denen 0 „nicht gesetzt" bedeutet (aktuell keine)
// Verfolgungssignale gelenkter Raketen, wie sie targetingParams.trackingSignalType fuehrt
const TRACKING = new Set(['Infrared', 'Electromagnetic', 'CrossSection']);
// Beschreibungen in global.ini tragen literale „\n"; für die Anzeige echte Zeilenumbrüche.
const cleanDesc = (s) => (s ? s.replace(/\\n/g, '\n').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : null);
// Grade ist im Spiel ein Buchstabe (1→A, 2→B, 3→C, 4→D …); die Beschreibungen bestätigen das.
const gradeLetter = (n) => (n && n >= 1 && n <= 8 ? String.fromCharCode(64 + n) : null);
// Klasse (Civilian/Military/Industrial/Competition/Stealth, bei Handwaffen
// „Energy (Laser)" o. ae.) steht CIG-seitig im Beschreibungskopf. Bis 29.11.2026
// liess das Muster keine Klammer zu, und 141 Energiewaffen blieben ohne Klasse.
// Geschuetztes Leerzeichen im Spieltext („Energy\u00a0(Laser)" bei 11 Custodian-SMG) zaehlt als Leerzeichen
const classFrom = (d) => { const m = /(?:^|\n)\s*Class:\s*([A-Za-z][A-Za-z ()/-]*?)\s*(?:\n|$)/.exec((d || '').replace(/\u00a0/g, ' ')); return m ? m[1].trim() : null; };
// Grade, wie ihn das Spiel zeigt: der Kopf der Beschreibung. AttachDef.Grade
// traegt bei 14 Bauteilen den Vorgabewert 1 ("A"), wo der Spieltext B, C oder
// „Bespoke" nennt (Draug: Text C; Algid: Bespoke). „Bespoke" ist keine Stufe
// A–D und bleibt ohne Grade-Chip, statt als "A" zu erscheinen.
function gradeAus(descRaw, attGrade) {
  const m = /(?:^|\n)\s*Grade:\s*([A-Za-z]+)\s*(?:\n|$)/.exec(descRaw || '');
  if (m) { const g = m[1].toUpperCase(); return /^[A-H]$/.test(g) ? g : null; }
  return gradeLetter(attGrade);
}
// Kopf der Beschreibung („Schluessel: Wert"-Zeilen vor dem Prosa-Text). Zeilen,
// deren Wert die Seite strukturiert zeigt und gegen die Spielwerte prueft,
// fliegen heraus — wo immer sie im Kopf stehen. Bis 29.11.2026 entfernte ein
// Muster nur einen ununterbrochenen Block bekannter Schluessel ab Textanfang;
// stand „Carrying Capacity" davor, blieben „Temp. Rating" und Strahlung als
// Text stehen (57 englische, 511 deutsche Seiten), und deutsche Schluessel wie
// „Temperatureignung" oder „Strahlenschutz" kannte es gar nicht. Bei
// Ruestung widersprachen diese Zeilen dann den Spielwerten daneben.
// Andere Kopfzeilen (Aufsaetze, Reichweite, Rucksaecke …) bleiben als Spieltext.
const KOPF_IMMER = 'I?tem Type|Manufacturer|Size|Grade|Class|Type|Damage Reduction|Temp\\.?\\s*Rating|Temperature Rating|Radiation Protection|Radiation Scrub Rate|NDR|Effects?'
  + '|Gegenstand|Gegenstandstyp|Hersteller|Größe|Stufe|Klasse|Art|Schadensreduktion|Schadensreduzierung|Temperatureignung|Temperaturtoleranz|Temperaturbewertung'
  + '|Strahlenschutz|Strahlungsschutz|Strahlungsabbaurate|Strahlungsreinigungsrate|Strahlungswert|NDW|Nährwert|Effekte?';
// Nur dann entfernt, wenn die Seite den Wert selbst zeigt (sonst bleibt der Spieltext die einzige Angabe)
// Halter: „Missiles: 4xS5“, „Torpedoes: 12xS3“, „Torpedo: 7xS10“ (DE „Raketen: 4xS5“,
// „Torpedos: 12 (Gr. 3)“) stehen als Plaetze daneben; der Kopf widerspricht dem
// Record teils (Sabre Firebird: Kopf 12xS3, Record 24 Plaetze), s. ordnance unten.
const KOPF_WENN = { fireRate: 'Rate Of Fire|Fire Rate|Feuerrate', magazine: 'Magazine Size|Magazingröße|Rockets|Raketen', storageScu: 'Carrying Capacity|Tragekapazität', ordnance: 'Missiles?|Torpedo(?:es|s)?|Bombs?|Raketen|Bomben', tracking: 'Tracking Signal|Verfolgungssignal' };
// Bergbau-Module und -Gadgets: Wirkung, Wirkdauer, Einsaetze (scripts/lib/bergbau-wirkung.mjs)
const unterPfad = (o, pfad) => pfad.split('.').reduce((x, k) => (x && typeof x === 'object' ? x[k] : undefined), o);
const kopfBergbau = (stats) => KOPF_BERGBAU.filter((r) => [r.wert, r.plus].some((p) => p && unterPfad(stats, p) != null)).map((r) => r.muster);
const kopfMuster = (stats) => {
  const grund = new RegExp('^\\s*(?:' + [KOPF_IMMER, ...Object.entries(KOPF_WENN).filter(([k]) => stats?.[k] != null).map(([, v]) => v)].join('|') + ')\\s*:', 'i');
  const berg = stats ? kopfBergbau(stats) : [];
  return berg.length ? { test: (l) => grund.test(l) || berg.some((rx) => rx.test(l)) } : grund;
};
const KOPFZEILE = /^\s*[^:\n]{1,40}?:\s*\S/;
// Hinweis vor dem Kopf („ATTACHMENTS SOLD SEPARATELY!", 39 Texte): bleibt stehen, der Kopf darunter zaehlt
const KOPF_NOTIZ = /^[A-ZÄÖÜ0-9][A-ZÄÖÜ0-9 !,.'’&-]{2,60}$/;
// Kopfzeile ohne Doppelpunkt („Hersteller Lightning Power Ltd.", DuraJet DE), nur vor einer weiteren Kopfzeile;
// ebenso „Größe 3" (MSD-341 und MSD-423 DE, vor „Raketen: 4 (Gr. 1)"; die Groesse zeigt die Seite selbst)
const KOPF_OHNE_DP = /^\s*(?:(?:Manufacturer|Hersteller)\s+\S[^:]{0,60}|(?:Size|Größe)\s+S?\d+\s*)$/;
function stripHeader(s, stats = null) {
  if (!s) return null;
  const weg = kopfMuster(stats);
  const z = s.split('\n');
  const kopf = [];
  let i = 0;
  let imKopf = false;
  const naechste = (j) => { for (let k = j + 1; k < z.length; k++) if (z[k].trim()) return z[k]; return ''; };
  for (; i < z.length; i++) {
    const l = z[i];
    if (!l.trim()) { kopf.push(''); continue; }
    // weg: Schluessel, deren Wert die Seite zeigt — auch mit leerem Wert („Hersteller:")
    if (weg.test(l)) { imKopf = true; continue; }
    if (KOPF_OHNE_DP.test(l) && KOPFZEILE.test(naechste(i))) { imKopf = true; continue; }
    if (!imKopf && KOPF_NOTIZ.test(l.trim())) { kopf.push(l); continue; }
    if (!KOPFZEILE.test(l) || /[.!?]\s*$/.test(l.split(':')[0])) break;
    kopf.push(l);
    imKopf = true;
  }
  return [...kopf, ...z.slice(i)].join('\n').replace(/\n{3,}/g, '\n\n').trim() || null;
}
// Food/Drink: Nährwert (NDR) + Status-Effekte aus dem EN-Beschreibungskopf.
function foodInfo(descEn) {
  const out = {};
  if (!descEn) return out;
  const ndr = /\bNDR:\s*(-?\d+(?:\.\d+)?)/i.exec(descEn);
  if (ndr) out.ndr = round(+ndr[1]);
  const eff = /Effects?:\s*([^\n]+)/i.exec(descEn);
  if (eff) { const list = eff[1].split(/[,;]/).map((s) => s.trim()).filter((s) => s && s.length < 40 && !/^(none|keine?|n\/a|--|n\.a\.)$/i.test(s)); if (list.length) out.effects = list; }
  return out;
}

// ---- Hersteller ----
// Je Item zunaechst nur der referenzierte Record (SCItemManufacturer.<REC>)
// und die Zeile „Manufacturer: …“ des Spieltexts. Welcher Name daraus wird,
// entscheidet nach Pass 2 EINE Regel fuer alle (scripts/lib/hersteller-
// ordnung.mjs): Bis 29.11.2026 stand hier findKey(record, 'Name') — so kamen
// PRAR, FSKI und MXOX zu „Aegis Dynamics“ (ihr Namensschluessel ist im Spiel
// der von Aegis) und die Lackierungen zum zufaelligen Namen ihres Logo-Records.
const herstellerRec = (ref) => (ref?.name ? String(ref.name).replace(/^SCItemManufacturer\./, '') || null : null);
const MAN_RECORDS = db.records
  .filter((r) => db.structs[r.structIndex]?.name === 'SCItemManufacturer')
  .map((r) => {
    let o = null;
    try { o = db.readRecord(r, { maxDepth: 2 }); } catch { /* unlesbar: ohne Namen */ }
    return { rec: String(r.name || '').replace(/^SCItemManufacturer\./, ''), code: o?.Code || '', nameKey: o?.Localization?.Name || '', logo: o?.Logo || '' };
  });

// ---- Basisname -> Record (für Magazin-Follow bei Personenwaffen) ----
const ECD = db.records.filter((r) => db.structs[r.structIndex]?.name === 'EntityClassDefinition');
const byBasename = new Map();
for (const r of ECD) { const b = basename(norm(r.fileName), '.xml').toLowerCase(); if (!byBasename.has(b)) byBasename.set(b, r); }

// ---- Typ-Allowlist + Kategorie-Mapping (Site-Taxonomie beibehalten) ----
const TYPE_CAT = {
  // Handwaffen: die Art (Pistole, Gewehr, Schrotflinte …) steht nicht im
  // SubType, sondern im Tag-Baum des Records — Pass 2 ruft dafuer
  // waffenKategorie(SubType, Tags) auf (scripts/lib/waffen-klasse.mjs). Diese
  // Zeile ist nur der Rueckfall ohne Tags.
  WeaponPersonal: (s) => waffenKategorie(s, []),
  // AttachDef.Type „Grenade“ traegt im Spiel die Mine (ADO-5), nicht die
  // Granaten (die sind WeaponPersonal/Grenade): Pass 2 entscheidet ueber
  // wurfArt mit der Minen-Komponente. Diese Zeile ist nur der Rueckfall.
  Grenade: () => waffenKategorie('Grenade', []),
  WeaponMining: () => 'Utility / Mining Tools',
  // „Attachment / Missile“ (die Rakete des Animus) zieht bei der Ausgabe
  // nach „Ammo / Missiles“ um: scripts/lib/kategorie-ordnung.mjs.
  WeaponAttachment: (s) => s && s !== 'UNDEFINED' ? `Attachment / ${s}` : 'Attachment',
  WeaponGun: (s) => s === 'Rocket' ? 'Vehiclegear / Weapons / Rockets' : 'Vehiclegear / Weapons / Guns',
  Turret: () => 'Vehiclegear / Weapons / Turrets',
  WeaponDefensive: () => 'Vehiclegear / Countermeasures',
  MissileLauncher: () => 'Vehiclegear / Weapons / Missile Racks',
  GroundVehicleMissileLauncher: () => 'Vehiclegear / Weapons / Missile Racks',
  Missile: (s) => s === 'Torpedo' ? 'Vehiclegear / Weapons / Torpedoes' : 'Vehiclegear / Weapons / Missiles',
  Bomb: () => 'Vehiclegear / Weapons / Bombs',
  BombLauncher: () => 'Vehiclegear / Weapons / Bomb Racks',
  Char_Armor_Helmet: () => 'Armour / Helmets',
  Char_Armor_Torso: () => 'Armour / Core',
  Char_Armor_Arms: () => 'Armour / Arms',
  Char_Armor_Legs: () => 'Armour / Legs',
  Char_Armor_Backpack: () => 'Armour / Backpacks',
  Char_Armor_Undersuit: () => 'Armour / Undersuits',
  Armor: () => 'Armour',
  Suit: () => 'Armour / Undersuits',
  Char_Clothing_Torso_0: () => 'Clothing / Shirts',
  Char_Clothing_Torso_1: () => 'Clothing / Jackets',
  Char_Clothing_Torso_2: () => 'Clothing',
  Char_Clothing_Legs: () => 'Clothing / Legwear',
  Char_Clothing_Feet: () => 'Clothing / Footwear',
  Char_Clothing_Hat: () => 'Clothing / Hats',
  Char_Clothing_Hands: () => 'Clothing / Gloves',
  Char_Clothing_Backpack: () => 'Clothing / Backpacks',
  Shield: () => 'Vehiclegear / Shield',
  Cooler: () => 'Vehiclegear / Cooler',
  PowerPlant: () => 'Vehiclegear / Powerplant',
  QuantumDrive: () => 'Vehiclegear / Quantumdrive',
  JumpDrive: () => 'Vehiclegear / Jump Module',
  Radar: () => 'Vehiclegear / Radar',
  FuelTank: () => 'Vehiclegear / Hydrogen Fuel Tank',
  QuantumFuelTank: () => 'Vehiclegear / Quantum Fuel Tank',
  ExternalFuelTank: () => 'Vehiclegear / External Fuel Tank',
  EMP: () => 'Vehiclegear / EMP',
  QuantumInterdictionGenerator: () => 'Vehiclegear / Quantum Interdiction',
  LifeSupportGenerator: () => 'Vehiclegear / Life Support',
  Module: () => 'Vehiclegear / Module',
  TractorBeam: () => 'Vehiclegear / Tractor Beam',
  TowingBeam: () => 'Vehiclegear / Tractor Beam',
  SalvageHead: () => 'Vehiclegear / Salvage',
  SalvageModifier: () => 'Vehiclegear / Salvage',
  MiningModifier: () => 'Vehiclegear / Mining Module',
  ToolArm: () => 'Vehiclegear / Tool Arm',
  // Tankduesen (Bendix, Ezra, RN-7s …): im Spiel DockingCollar/Fuel. Bis zum
  // 03.12.2026 nur als Identitaet gefuehrt — dort fiel die RN-7s weg, weil der
  // Tankarm der Starfarer (ToolArm) denselben Namen traegt, und ihre Laeden
  // standen am Arm. Andockkragen (andere SubTypes) bleiben draussen, siehe erlaubt().
  DockingCollar: () => 'Vehiclegear / Refuelling / Nozzle',
  Food: () => 'Utility / Foods',
  Drink: () => 'Utility / Drinks',
  Bottle: () => 'Utility / Drinks',
  FPS_Consumable: () => 'Utility / Consumables',
  MobiGlas: () => 'Utility / mobiGlas',
  Gadget: () => 'Utility / Gadgets',
  Battery: () => 'Utility / Batteries',
  Container: () => 'Utility / Containers',
  Paints: () => 'Vehiclegear / Liveries',
  // Flugblaetter (PHB/TSB) sind im Spiel Flugcontroller — derselbe Typ wie der
  // Serien-Controller jedes Schiffs. Aufgenommen werden NUR die PHB- und
  // TSB-Blaetter (siehe Pass 1). Die Serien-Controller heissen im Spiel
  // ebenfalls „… Flight Blade" („Flight Blade" in 164 Records, „<Schiff>
  // Standard Flight Blade"), sind aber keine kaufbaren Items; der erste
  // Datenlauf mit „endet auf Flight Blade" hat sie mitgenommen (26.11.2026).
  // IA C8 (26.11.2026): 46 Blatt-Seiten hatten Preise, aber keine Werte.
  FlightController: () => 'Vehiclegear / Flight Blade',
};
const ALLOW = new Set(Object.keys(TYPE_CAT));
// Von DockingCollar nur die Tankduesen (SubType Fuel)
const erlaubt = (att) => ALLOW.has(att?.Type) && (att.Type !== 'DockingCollar' || att.SubType === 'Fuel');
const FLIGHT_BLADE = /\b(?:PHB|TSB) Flight Blade$/i;

// Junk-/Prop-/Debug-Dateien draußen halten
const isJunk = (f) => /_test|template|dummy|_debug|placeholder|tutorial|\/ai\/|_prop(\.|_)|_collector_|deprecated|_uneditable|_dstr|_destruct/i.test(f);

// ---- Schaden: DamageInfo -> {typ: wert} (nur Nicht-Null) ----
const DMG_MAP = { physical: 'DamagePhysical', energy: 'DamageEnergy', distortion: 'DamageDistortion', thermal: 'DamageThermal', biochemical: 'DamageBiochemical', stun: 'DamageStun' };
// genau: ungerundet (Schaden je Geschoss, aus dem Schaden je Schuss und DPS
// gerechnet werden; gerundet wird erst fuer die Anzeige). Was auf zwei Stellen
// 0 ist (Verzerrungstreffer 0,00009), zaehlt in beiden Faellen nicht.
function damageObj(di, genau = false) {
  if (!di || typeof di !== 'object') return null;
  const d = {};
  for (const [k, src] of Object.entries(DMG_MAP)) { const v = round(num(di[src])); if (v) d[k] = genau ? num(di[src]) : v; }
  return Object.keys(d).length ? d : null;
}

// ---- Waffen-Schaden: Munition -> DamageInfo (+ Flugbahn: speed m/s, lifetime s) ----
const ammoCache = new Map();
function ammoFromRef(ref) {
  if (!ref) return null;
  if (ammoCache.has(ref)) return ammoCache.get(ref);
  const rec = db.recordById.get(ref);
  let out = null;
  if (rec) {
    const ao = db.readRecord(rec, { maxDepth: 14, typed: true });
    // BulletProjectileParams.damage ODER erstes DamageInfo mit Schaden.
    // Verzerrungswaffen (Suckerpunch, Distortion Scattergun, DR Model-XJ,
    // ATVS/EVSD der Vanguard) tragen im Treffer selbst nur 0,00009 und den
    // ganzen Schaden in der Detonation (detonationParams.explosionParams):
    // Suckerpunch S1 81 Verzerrung je Schuss, wie im Spiel. Ohne diesen
    // Rueckfall hatten 12 Munitionsarten keinen Schaden, und ihre Waffen
    // fehlten im Advanced Loadout ganz (Hawk, Vanguard Sentinel, Cutlass Blue).
    // Traegt der Treffer Schaden, bleibt er allein der Wert (wie bisher).
    const bp = first(ao, /BulletProjectileParams|SProjectileParams/);
    const treffer = damageObj(bp?.damage, true);
    const exp = bp?.detonationParams?.explosionParams;
    const damage = treffer ?? damageObj(exp?.damage, true) ?? (bp?.damage ? null : damageObj(first(ao, /DamageInfo/), true));
    // Traegt der Treffer Schaden UND die Detonation (Granatwerfer GP-33, Boomtube,
    // Scourge, Nova-Kanone, IKTI …), stehen beide getrennt: der Treffer als
    // Schaden, die Explosion mit Radius daneben (29.11.2026, vorher fehlte die
    // Explosion — beim GP-33 waren das 75 von 80 Schaden je Granate).
    const explosion = treffer ? damageObj(exp?.damage, true) : null;
    out = { damage, explosion, blast: explosion ? num(exp?.maxRadius) : null, speed: num(ao.speed), lifetime: num(ao.lifetime) };
  }
  ammoCache.set(ref, out);
  return out;
}
const ammoDamageFromRef = (ref) => ammoFromRef(ref)?.damage ?? null;

// ---- Ressourcen-Zustand „Online“: Strombedarf + Signaturen ----
// Strom steht als Verbrauch (oder Umwandlung, beim Schild) der Ressource Power,
// je nach Bauteil in Segmenten (`units`) oder Standard-Einheiten.
function resourceStats(s, deep) {
  const rc = first(deep, /^ItemResourceComponentParams$/);
  const st = rc?.states?.find((x) => x?.name === 'Online') || rc?.states?.[0];
  if (!st) return;
  for (const d of st.deltas || []) {
    if (d?.consumption?.resource !== 'Power') continue;
    const a = d.consumption.resourceAmountPerSecond;
    const v = num(a?.units) ?? num(a?.standardResourceUnits);
    if (v) { s.powerDraw = round(v); break; }
  }
  const em = num(st.signatureParams?.EMSignature?.nominalSignature);
  const ir = num(st.signatureParams?.IRSignature?.nominalSignature);
  if (em) s.em = round(em);
  if (ir) s.ir = round(ir);
}
// Bis 29.11.2026 nur die sechs Bauteile des Energie-Dreiecks; Flugblaetter,
// Mininglaser, Traktor/Bergung, EMP, QED und Lebenserhaltung tragen denselben
// Zustand „Online" und blieben ohne Strombedarf und Signatur (118 Items).
const RESOURCE_TYPES = new Set(['WeaponGun', 'Shield', 'Cooler', 'PowerPlant', 'QuantumDrive', 'Radar',
  'FlightController', 'WeaponMining', 'SalvageHead', 'TractorBeam', 'TowingBeam', 'EMP', 'QuantumInterdictionGenerator', 'LifeSupportGenerator']);
// Reihenfolge der Schadensarten in ShieldResistance/ShieldAbsorption = DamageInfo
const SHIELD_KINDS = ['physical', 'energy', 'distortion'];
function shieldRanges(arr) {
  const o = {};
  SHIELD_KINDS.forEach((k, i) => { const e = arr?.[i]; const lo = round(num(e?.Min), 3), hi = round(num(e?.Max), 3); if (lo || hi) o[k] = [lo ?? 0, hi ?? 0]; });
  return Object.keys(o).length ? o : null;
}
// Default-Loadout -> Magazin-Item -> ammoParamsRecord (Personenwaffen)
function magazineAmmoRef(deep) {
  const refs = [];
  (function walk(x) {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) { x.forEach(walk); return; }
    const ecn = x.entityClassName;
    if (ecn) refs.push(ecn);
    for (const v of Object.values(x)) if (v && typeof v === 'object') walk(v);
  })(deep);
  // Magazine zuerst (…_mag…); danach jede andere Belegung mit eigener Munition:
  // die Rakete im Boomtube, die Ampulle im ParaMed (bis 29.11.2026 nur _mag —
  // der Boomtube stand ohne Schaden und Magazin da)
  const mags = refs.filter((e) => /_mag(_|azine|$)/i.test(e));
  for (const ecn of [...mags, ...refs.filter((e) => !mags.includes(e))]) {
    const rec = byBasename.get(String(ecn).toLowerCase());
    if (!rec) continue;
    const mo = db.readRecord(rec, { maxDepth: 12, typed: true });
    const ac = first(mo, /SAmmoContainerComponentParams/);
    const ref = ac?.ammoParamsRecord?.__ref;
    if (ref) return { ref, magSize: num(ac.maxAmmoCount) };
  }
  return null;
}

// ---- Rüstungs-Resistenz: geteiltes Makro (gecacht) ----
const resistCache = new Map();
function resistanceFromRef(ref) {
  if (!ref) return null;
  if (resistCache.has(ref)) return resistCache.get(ref);
  const rec = db.recordById.get(ref);
  let out = null;
  if (rec) {
    const ro = db.readRecord(rec, { maxDepth: 8, typed: true });
    const dr = findKey(ro, 'damageResistance') || ro.damageResistance;
    const mult = (k) => round(num(dr?.[k]?.Multiplier), 3);
    if (dr) {
      out = clean({
        physical: mult('PhysicalResistance'), energy: mult('EnergyResistance'),
        distortion: mult('DistortionResistance'), thermal: mult('ThermalResistance'),
        biochemical: mult('BiochemicalResistance'),
      });
      if (!Object.keys(out).length) out = null;
    }
  }
  resistCache.set(ref, out);
  return out;
}

// ---- Stauraum: InventoryContainer-Record (gecacht) -> µSCU ----
const containerCache = new Map();
function containerMicroScu(ref) {
  if (!ref) return null;
  if (containerCache.has(ref)) return containerCache.get(ref);
  const rec = db.recordById.get(ref);
  let out = null;
  if (rec) {
    try {
      const o = db.readRecord(rec, { maxDepth: 6, typed: true });
      out = num(o?.inventoryType?.capacity?.microSCU) ?? num(findKey(o?.inventoryType || {}, 'microSCU'));
    } catch { out = null; }
  }
  containerCache.set(ref, out);
  return out;
}

// ---- Halter: Plaetze fuer Raketen, Torpedos und Bomben ----
// Krisz 03.12.2026: „bei bomb racks könnte noch dabei stehen wie viele bombs da
// reinkönnen … es sollte grundsätzlich dabei stehen". Quelle sind die Ports des
// Halters (SItemPortContainerComponentParams.Ports), dieselben, an die das
// Spiel die Munition haengt (scripts/datamine-missile-racks.mjs zaehlt sie so
// fuer die Layout-Werkstatt). Ein Port zaehlt, wenn er Missile oder Bomb
// aufnimmt; die Klappe der Polaris-Torpedohalter (AttachedPart) nicht. Je
// Gruppe gleicher Groesse und Art: { count, sizeMin? (nur bei Spanne), size, kinds }.
// Ein Port mit unbekannter Art oder ohne Groesse laesst den ganzen Halter ohne
// Angabe; dann meldet verify:item-spieldaten die Luecke, statt dass die Seite
// eine halbe Zahl zeigt.
const HALTER = new Set(['MissileLauncher', 'BombLauncher', 'GroundVehicleMissileLauncher']);
const MUNITIONS_ART = { Missile: 'missile', Torpedo: 'torpedo', GroundVehicleMissile: 'groundMissile' };
const halterOffen = [];
function halterPlaetze(deep) {
  const ports = first(deep, /^SItemPortContainerComponentParams$/)?.Ports;
  if (!Array.isArray(ports)) return null;
  const gruppen = new Map();
  for (const p of ports) {
    const typen = (p?.Types || []).filter((t) => t?.Type === 'Missile' || t?.Type === 'Bomb');
    if (!typen.length) continue;
    const arten = new Set();
    let offen = null;
    for (const t of typen) {
      if (t.Type === 'Bomb') { arten.add('bomb'); continue; }
      const unter = (t.SubTypes || []).filter((x) => x && x !== 'UNDEFINED');
      if (!unter.length) offen = 'Missile ohne Untertyp';
      for (const x of unter) { if (MUNITIONS_ART[x]) arten.add(MUNITIONS_ART[x]); else offen = `Missile.${x}`; }
    }
    const lo = num(p.MinSize), hi = num(p.MaxSize);
    if (!offen && !(hi >= 1 && (lo == null || (lo >= 1 && lo <= hi)))) offen = `Groesse ${lo}–${hi}`;
    if (offen) { halterOffen.push(`${p?.Name ?? '?'}: ${offen}`); return null; }
    const g = { count: 0, ...(lo != null && lo < hi ? { sizeMin: lo } : {}), size: hi, kinds: [...arten].sort() };
    const k = JSON.stringify([g.sizeMin ?? null, g.size, g.kinds]);
    if (!gruppen.has(k)) gruppen.set(k, g);
    gruppen.get(k).count++;
  }
  if (!gruppen.size) return null;
  return [...gruppen.values()].sort((a, b) => a.size - b.size || (a.sizeMin ?? a.size) - (b.sizeMin ?? b.size) || a.kinds.join('+').localeCompare(b.kinds.join('+')));
}

// ---- typ-spezifische Stats ----
function extractStats(type, deep) {
  const s = {};
  const health = num(findKey(first(deep, /SHealthComponentParams/) || {}, 'Health'));
  if (health) s.health = round(health);

  if (type === 'Shield') {
    const p = first(deep, /SCItemShieldGeneratorParams/);
    if (p) Object.assign(s, clean({ shieldHp: round(num(p.MaxShieldHealth)), regen: round(num(p.MaxShieldRegen)), decayRatio: round(num(p.DecayRatio), 3), downedRegenDelay: round(num(p.DownedRegenDelay)), damagedRegenDelay: round(num(p.DamagedRegenDelay)), resist: shieldRanges(p?.ShieldResistance), absorb: shieldRanges(p?.ShieldAbsorption) }));
  } else if (type === 'QuantumDrive') {
    const p = first(deep, /SCItemQuantumDriveParams/);
    const pp = p?.params || {};
    if (p) Object.assign(s, clean({ driveSpeed: round(num(pp.driveSpeed)), cooldown: round(num(pp.cooldownTime)), fuelPerGm: round(num(p.quantumFuelRequirement), 4), stageOneAccel: round(num(pp.stageOneAccelRate)), stageTwoAccel: round(num(pp.stageTwoAccelRate)), spoolTime: round(num(pp.spoolUpTime)) }));
  } else if (type === 'Cooler') {
    // Kühlleistung = erzeugte Standard-Resource/s aus der Wärme-Konvertierung
    // (variiert je Kühler; CoolingEqualizationRate ist dagegen eine geteilte Konstante).
    const conv = first(deep, /ItemResourceDeltaConversion/);
    const rate = num(conv?.generation?.resourceAmountPerSecond?.standardResourceUnits) || num(findKey(conv?.generation || {}, 'standardResourceUnits'));
    if (rate) s.coolingRate = round(rate);
  } else if (type === 'PowerPlant') {
    // Leistungsabgabe = erzeugte Einheiten/s
    const gen = first(deep, /ItemResourceDeltaGeneration/);
    const out = num(gen?.generation?.resourceAmountPerSecond?.units) || num(findKey(gen?.generation || {}, 'units'));
    if (out) s.powerOutput = round(out);
  } else if (type === 'Radar') {
    // Kein Reichweitenwert am Item — Detektion ist signaturbasiert. Der einzige echte,
    // differenzierende Wert ist die Signatur-Empfindlichkeit (Multiplikator, ~0,8–1,0).
    const rc = first(deep, /SCItemRadarComponentParams/);
    const sens = num(rc?.signatureDetection?.[0]?.sensitivity) || num(findKey(rc?.signatureDetection || {}, 'sensitivity'));
    if (sens) s.sensitivity = round(sens, 2);
  } else if (type === 'FuelTank' || type === 'ExternalFuelTank' || type === 'QuantumFuelTank') {
    // Kapazität = Resource-Container-Fassungsvermögen (Flow-Multiplikatoren sind konstant 1)
    const rc = first(deep, /ResourceContainer/);
    const cap = num(rc?.capacity?.standardCargoUnits) || num(findKey(rc?.capacity || {}, 'standardCargoUnits'));
    if (cap) s.fuelCapacity = round(cap);
  } else if (type === 'EMP') {
    const p = first(deep, /SCItemEMPParams/);
    if (p) Object.assign(s, clean({ empRadius: round(num(p.empRadius)), distortionDamage: round(num(p.distortionDamage)), chargeTime: round(num(p.chargeTime)), cooldown: round(num(p.cooldownTime)) }));
  } else if (type === 'QuantumInterdictionGenerator') {
    const p = first(deep, /SCItemQuantumInterdictionGeneratorParams/);
    const jr = num(findKey(p || {}, 'jammerRange'));
    const ct = num(findKey(p || {}, 'chargeTimeSecs'));
    if (jr) s.jammerRange = round(jr);
    if (ct) s.chargeTime = round(ct);
  } else if (/^Char_(Armor|Clothing)_/.test(type) || type === 'Armor' || type === 'Suit') {
    const sa = first(deep, /SCItemSuitArmorParams/);
    if (sa) {
      const res = resistanceFromRef(sa.damageResistance?.__ref);
      if (res) s.resist = res;
      const integ = round(num(sa.integrityMilestoneToBreak), 3); if (integ != null) s.integrityToBreak = integ;
    }
    if (type === 'Char_Armor_Helmet') {
      const h = first(deep, /SCItemSuitHelmetParams/);
      if (h) Object.assign(s, clean({ oxygen: round(num(h.atmosphereCapacity), 4), fovMin: round(num(h.minFOV)), fovMax: round(num(h.maxFOV)) }));
    }
    // Temperatur und Strahlung: die Werte, mit denen das Spiel rechnet
    // (SCItemClothingParams), auch bei Kleidung. Bis 29.11.2026 stammten sie aus
    // dem Kopf der Beschreibung — der weicht bei 440 Ruestungsteilen ab
    // (ADP-mk4 Core Justified: Text 52.800 REM, Spielwert 26.800; Stirling
    // Exploration Suit: Text -75/225 °C, Spielwert -150/175), und Kleidung
    // (1.789 Teile) blieb ganz ohne Angabe.
    const cp = first(deep, /^SCItemClothingParams$/);
    const tr = cp?.TemperatureResistance;
    const tMin = num(tr?.MinResistance), tMax = num(tr?.MaxResistance);
    if (tMin != null && tMax != null && (tMin !== 0 || tMax !== 0)) { s.tempMin = round(tMin); s.tempMax = round(tMax); }
    const rad = num(cp?.RadiationResistance?.MaximumRadiationCapacity);
    if (rad && rad > 0) s.radiation = round(rad);
    // Stauraum: das Bauteil zeigt auf einen eigenen InventoryContainer-Record;
    // bis 29.11.2026 suchte findKey das Feld im Bauteil selbst und fand es nie.
    const inv = first(deep, /SCItemInventoryContainerComponentParams/);
    const cap = containerMicroScu(inv?.containerParams?.__ref);
    if (cap) s.storageScu = round(cap / 1e6, 6);
    // (EVA-Tempo verworfen: MaxLinearVelocity ist konstant 6 über alle Anzüge → nicht differenzierend)
  } else if (type === 'Missile' || type === 'Bomb' || (type === 'WeaponAttachment' && first(deep, /^SCItemMissileParams$/))) {
    // (Handwaffen-Raketen wie Boomtube-Rakete und Animus-Rakete sind im Spiel
    // Aufsaetze vom Typ Magazin/Missile mit denselben Raketen-Werten)
    // Bomben tragen dieselben Felder als SCItemBombParams (ohne Lenkung/Aufschaltung)
    const p = first(deep, /SCItem(Missile|Bomb)Params/);
    if (p) Object.assign(s, clean({ lifetime: round(num(p.maxLifetime)), armTime: round(num(p.armTime)), igniteTime: round(num(p.igniteTime)) }));
    // Höchstgeschwindigkeit aus der Lenkung, Aufschaltung aus den Zielparametern
    const tp = p?.targetingParams;
    // lockRangeMax -1: ungelenkt (Venom-, Boomtube-, Animus-Rakete) — dann
    // gibt es keine Aufschaltung, und keiner der Werte gilt
    const lenkt = num(tp?.lockRangeMax) > 0;
    if (p) Object.assign(s, clean({ speed: round(num(p.GCSParams?.linearSpeed)), ...(lenkt ? { lockRange: round(num(tp?.lockRangeMax)), lockRangeMin: round(num(tp?.lockRangeMin)), lockTime: round(num(tp?.lockTime)), lockAngle: round(num(tp?.lockingAngle)) } : {}) }));
    // Verfolgungssignal (Krisz 03.12.2026: „ob die nach crosssection,
    // electromagnetic emission oder heat gehen"): targetingParams.trackingSignalType,
    // nur bei gelenkten Raketen. Ungelenkte (Venom-Rakete, Boomtube, Animus)
    // tragen dort auch einen Wert, das Spiel nutzt ihn aber nicht. Bomben
    // haben keine targetingParams. Der Record gewinnt gegen den Text: bei
    // Thunderbolt III-G nennt der Text Electromagnetic, der Record CrossSection.
    const signal = lenkt ? tp?.trackingSignalType : null;
    if (typeof signal === 'string' && TRACKING.has(signal)) s.tracking = signal;
    // Schaden = Sprengkopf (SCItemMissile/BombParams.explosionParams; Missiles haben keinen
    // Ammo-Container). Das erste typisierte ExplosionParams ist die Todes-Explosion
    // der Health-Komponente (Abschuss der Rakete) — nur Rückfall, wenn kein Sprengkopf steht.
    const exp = (p?.explosionParams?.damage ? p.explosionParams : null) || first(deep, /ExplosionParams/);
    const dmg = damageObj(exp?.damage);
    if (dmg) { s.damage = dmg; const rad = round(num(exp.maxRadius)); if (rad) s.blastRadius = rad; }
  } else if (type === 'WeaponGun' || type === 'Turret' || type === 'WeaponDefensive' || type === 'MissileLauncher') {
    weaponStats(s, deep, /* direct */ true);
    if (type === 'WeaponGun') gunStats(s, deep);
  } else if (type === 'WeaponPersonal' || type === 'WeaponMining') {
    weaponStats(s, deep, /* direct */ false);
  } else if (type === 'MiningModifier' || type === 'Gadget') {
    // Bergbau-Module und -Gadgets: Wirkung auf Laser und Gestein (Krisz 03.12.2026)
    const mod = first(deep, /^EntityComponentAttachableModifierParams$/);
    if (mod) {
      const w = bergbauAus(mod);
      // Etwas nicht gelesen: keine halben Werte ausliefern (wie die Halter oben).
      // Die Tore fangen die Luecke: verify:item-spieldaten rechnet die Wirkung
      // unabhaengig und findet sie im Katalog nicht mehr (wert:bergbau), und
      // verify:bergbau-wirkung kennt kein Modul ohne Wirkung ausser benannt.
      if (w.offen.length) console.warn(`  WARNUNG Bergbau-Wirkung offen (${type}): ${w.offen.join('; ')} — keine Werte geschrieben; Lesart in scripts/lib/bergbau-wirkung.mjs nachtragen`);
      else Object.assign(s, clean({ bergbau: w.bergbau, bergbauPlus: w.bergbauPlus, modDuration: w.modDuration, modUses: w.modUses }));
    }
  } else if (type === 'FlightController') {
    // Flugblatt: dieselben Flugwerte wie auf dem Schiffsblatt
    // (datamine-vehicles.mjs liest den Serien-Controller genauso).
    // maxAngularVelocity ist (x = Nicken, y = Rollen, z = Gieren).
    const p = first(deep, /^IFCSParams$/);
    const ang = p?.maxAngularVelocity;
    if (p) Object.assign(s, clean({ scmSpeed: round(num(p.scmSpeed)), maxSpeed: round(num(p.maxSpeed)), boostForward: round(num(p.boostSpeedForward)), pitch: round(num(ang?.x)), yaw: round(num(ang?.z)), roll: round(num(ang?.y)) }));
  }
  if (HALTER.has(type)) { const o = halterPlaetze(deep); if (o) s.ordnance = o; }
  if (RESOURCE_TYPES.has(type)) resourceStats(s, deep);
  // Stauraum auch ausserhalb von Ruestung und Kleidung (Kisten, Geschenkbox):
  // jedes Item mit eigenem Inventar traegt seine Kapazitaet
  if (s.storageScu == null) {
    const inv = first(deep, /^SCItemInventoryContainerComponentParams$/);
    const cap = containerMicroScu(inv?.containerParams?.__ref);
    if (cap) s.storageScu = round(cap / 1e6, 6);
  }
  delete s._geschoss;
  return s;
}

// Schiffswaffen: Flugbahn, Hitze, Streuung, Kapazitor, weitere Feuermodi
function gunStats(s, deep) {
  const wc = first(deep, /^SCItemWeaponComponentParams$/);
  const ac = first(deep, /SAmmoContainerComponentParams/);
  const ammo = ammoFromRef(ac?.ammoParamsRecord?.__ref);
  if (ammo?.speed) s.speed = round(ammo.speed);
  if (ammo?.lifetime) s.lifetime = round(ammo.lifetime, 3);
  if (ammo?.speed && ammo?.lifetime) s.range = round(ammo.speed * ammo.lifetime, 0);
  const actions = (wc?.fireActions || []).filter(Boolean);
  // Hitze und Streuung der Feuerart, die tatsaechlich abdrueckt (bei einer
  // bedingten Feuerart die Standard-, nicht die Hitze-Variante)
  const fa = actions[0] ? abdrueckende(actions[0]) : null;
  const heat = num(fa?.heatPerShot);
  if (heat) s.heatPerShot = round(heat, 3);
  const hp = wc?.connectionParams?.simplifiedHeatParams;
  if (hp) Object.assign(s, clean({ overheatTemperature: round(num(hp.overheatTemperature)), coolingPerSecond: round(num(hp.coolingPerSecond)), overheatFixTime: round(num(hp.overheatFixTime)) }));
  const sp = first(fa || {}, /^SProjectileLauncher$/)?.spreadParams;
  if (sp && (num(sp.min) || num(sp.max))) { s.spreadMin = round(num(sp.min), 3); s.spreadMax = round(num(sp.max), 3); }
  // Energiewaffen: Ladungen aus dem Kapazitor statt Magazin
  const rg = wc?.weaponRegenConsumerParams;
  if (rg) Object.assign(s, clean({ ammoLoad: round(num(rg.maxAmmoLoad)), regenPerSec: round(num(rg.maxRegenPerSec)), regenCooldown: round(num(rg.regenerationCooldown)) }));
  // Weitere Feuermodi; der erste ist der Standard und steht oben. Schaden je
  // Schuss und DPS mit den Kugeln des jeweiligen Modus (scripts/lib/waffen-feuer.mjs)
  if (actions.length > 1) {
    const modes = actions.slice(1).map((a) => {
      const f = feuerart(a);
      const inner = abdrueckende(a);
      // DPS je Modus nach derselben Regel wie oben: nicht neben einer Explosion
      return clean({ name: a.name || inner?.name || null, fireRate: round(f.rate), dps: s._geschoss && !s.explosionDamage ? dpsAus(s._geschoss, f) : null });
    }).filter((m) => m.name || m.fireRate);
    if (modes.length) s.modes = modes;
  }
}

function weaponStats(s, deep, direct) {
  const wc = first(deep, /^SCItemWeaponComponentParams$/);
  // Kadenz, Kugeln und Ladung aus der ERSTEN Feuerart (scripts/lib/waffen-feuer.mjs)
  const f = primaerFeuerart(wc);
  if (f.rate) s.fireRate = round(f.rate);
  // Schaden + Magazingröße
  const ac = first(deep, /SAmmoContainerComponentParams/);
  let ammo = null;
  // Ein Behaelter ist nur dann das Magazin, wenn er seine Munition nennt
  // (wie verify:item-spieldaten, scripts/lib/item-feldpruefung.mjs munitionVon):
  // eigener Behaelter zuerst, bei Handwaffen sonst das Magazin der Belegung.
  // Bis 03.12.2026 nahm eine Schiffswaffe auch einen Behaelter ohne Munition
  // (M9A-Fernansicht: „Magazin 276"), eine Handwaffe nie den eigenen
  // (Multitool mit Ladungsabzug: 100 statt 300). Beides traf nur
  // Neben-Records, bis die Werte-Trennung sie zu Ausfuehrungen machte.
  const eigen = ac?.ammoParamsRecord?.__ref ? ac : null;
  if (direct || eigen) {
    ammo = ammoFromRef(eigen?.ammoParamsRecord?.__ref);
    const mag = num(eigen?.maxAmmoCount); if (mag) s.magazine = round(mag);
  } else {
    const m = magazineAmmoRef(deep);
    if (m) { ammo = ammoFromRef(m.ref); if (m.magSize) s.magazine = round(m.magSize); }
  }
  const geschoss = ammo?.damage ?? null;
  // Schaden je Schuss = je Geschoss x Kugeln x Schadensfaktor (x Laeufe bei Parallel)
  // Parallel mit ungleichen Laeufen (f.uneinheitlich): kein Schaden je Schuss,
  // das Spiel traegt dafuer keinen eindeutigen Wert
  if (geschoss && f.wirft && !f.uneinheitlich) {
    s.damage = schadenJeSchuss(geschoss, f);
    s._geschoss = geschoss; // nur fuer die Feuermodi in gunStats, wird vor dem Schreiben entfernt
    const kugeln = (f.kugeln || 1) * (f.laeufe || 1);
    if (kugeln > 1) s.pellets = kugeln;
    if (f.art === 'geladen') {
      if (f.ladezeit) s.chargeTime = round(f.ladezeit, 2);
      if (f.ladeFaktor && f.ladeFaktor !== 1) s.damageCharged = schadenJeSchuss(geschoss, { ...f, faktor: (f.faktor ?? 1) * f.ladeFaktor });
    }
  }
  if (ammo?.explosion && f.wirft) {
    // der Radius kommt aus dem Geschoss und gilt auch bei ungleichen Laeufen
    if (!f.uneinheitlich) s.explosionDamage = schadenJeSchuss(ammo.explosion, f);
    if (ammo.blast) s.blastRadius = round(ammo.blast);
  }
  // DPS = Schaden je Schuss x Schuss je Sekunde, nur bei eindeutiger Kadenz —
  // und nicht neben einer Explosion (ob sie zum Treffer zaehlt, ist offen)
  const dps = ammo?.explosion || !(geschoss && f.wirft) ? null : dpsAus(geschoss, f);
  if (dps) s.dps = round(dps);
}

// =========================================================
//  Pass 1: Kandidaten (Typ erlaubt + auflösbarer EN-Name)
// =========================================================
const t0 = Date.now();
let scanned = 0, noAttach = 0, notAllowed = 0, noName = 0, junk = 0, stockController = 0;
const candidates = [];
// Benannte Spiel-Items AUSSERHALB der Allowlist (Moebel, Pflanzen, Pluesch,
// Tankduesen …): sie tragen keine Werte, die dieses Skript liest, aber einen
// echten Namen, Hersteller, Volumen und eine Beschreibung. build-universal-db
// haengt diese Angaben an Katalog-Eintraege, die sonst gar keine Spieldaten
// haetten, und erkennt daran auch, welche Namen es im Spiel nicht mehr gibt
// (IA C8, 26.11.2026). Werte werden daraus NIE abgeleitet.
const identityCandidates = [];
// Dasselbe aus Neben-Dateien (Requisite, Vorlage, Test): nur ERSATZ, wenn kein
// regulaerer Record den Namen fuehrt. Erster Datenlauf (26.11.2026): „Drake
// Ship Chair" hat eine Seite, steht im Spiel aber nur in einer Requisiten-
// Datei — ohne Ersatz blieb die Seite ohne Abschnitt „Technische Daten".
// Nur Typen ausserhalb der Allowlist: eine Waffe, die es nur als Requisite
// gibt, bekommt keinen Hinweis „keine Werte-Übersicht".
const junkIdentityCandidates = [];
const junkNames = new Set();
// Namen der Serien-Flugcontroller (unten uebersprungen) — fuer `etiketten`
const serienControllerNamen = new Map();
const PLACEHOLDER_NAME = /PLACEHOLDER|<=|=>/;
// Items, die sich ihren Namen nur leihen (Aufschrift einer Bedienhandlung,
// eines Steckplatzes, eines Missionsziels), bleiben draussen. Regel und
// benannte Ausnahmen in scripts/lib/namens-schluessel.mjs. Gezaehlt je Name
// und Schluessel. Die Identitaeten (ohne Werte, unten) beruehrt die Regel nicht.
const geliehen = new Map();
const nameGeliehen = (att, n) => {
  if (!n || namensHerkunft(att?.Localization?.Name, n) !== 'geliehen') return false;
  const k = `${n} (${att.Localization.Name})`;
  geliehen.set(k, (geliehen.get(k) || 0) + 1);
  return true;
};
for (const r of ECD) {
  const f = norm(r.fileName);
  if (isJunk(f)) {
    junk++;
    // Der Name: build-universal-db soll einen Namen, den das Spiel allein
    // in einer Neben-Datei fuehrt, nicht fuer „gibt es im Spiel nicht" halten.
    let sh; try { sh = db.readRecord(r, { maxDepth: 4, typed: true }); } catch { continue; }
    const jAtt = (first(sh, /SAttachableComponentParams/) || {}).AttachDef;
    const n = locEn(jAtt?.Localization?.Name);
    if (n && !PLACEHOLDER_NAME.test(n)) {
      junkNames.add(n.toLowerCase().trim());
      if (!erlaubt(jAtt)) junkIdentityCandidates.push({ r, f, att: jAtt, nameEn: n, neben: true, tagPaths: TAGS.pathsOf(sh.tags) });
    }
    continue;
  }
  scanned++;
  let shallow; try { shallow = db.readRecord(r, { maxDepth: 4, typed: true }); } catch { continue; }
  const att = (first(shallow, /SAttachableComponentParams/) || {}).AttachDef;
  if (!att || !att.Type) { noAttach++; continue; }
  const nameEn = locEn(att.Localization?.Name);
  if (!erlaubt(att)) {
    notAllowed++;
    if (nameEn && !PLACEHOLDER_NAME.test(nameEn)) identityCandidates.push({ r, f, att, nameEn, tagPaths: TAGS.pathsOf(shallow.tags) });
    continue;
  }
  if (!nameEn) { noName++; continue; }
  if (nameGeliehen(att, nameEn)) continue;
  // Serien-Flugcontroller der Schiffe: kein Item, siehe TYPE_CAT.FlightController
  if (att.Type === 'FlightController' && !FLIGHT_BLADE.test(nameEn)) { stockController++; serienControllerNamen.set(nameEn.toLowerCase().trim(), nameEn.trim()); continue; }
  // Tags hängen am Record-Wurzelknoten, sind also schon im flachen Read dabei.
  candidates.push({ r, f, att, nameEn, tagPaths: TAGS.pathsOf(shallow.tags) });
}
console.log(`Namen geliehen, kein Item: ${[...geliehen].map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).join(', ') || 'keiner'}`);
if (DEBUG) console.log(`Pass1: ${candidates.length} Kandidaten (scanned ${scanned}, noAttach ${noAttach}, notAllowed ${notAllowed} davon benannt ${identityCandidates.length}, noName ${noName}, Serien-Flugcontroller ${stockController}, junk ${junk} davon Ersatz-Identitaet ${junkIdentityCandidates.length}) · ${Date.now() - t0}ms`);

// =========================================================
//  Pass 2: Deep-Read + Stats
// =========================================================
const NEED_DEEP = new Set(['MiningModifier', 'Gadget', 'WeaponPersonal', 'WeaponMining', 'WeaponGun', 'Turret', 'WeaponDefensive', 'MissileLauncher', 'Missile', 'Bomb', 'FuelTank', 'QuantumFuelTank', 'ExternalFuelTank', 'EMP', 'QuantumInterdictionGenerator', 'Radar', 'FlightController', ...RESOURCE_TYPES]);
const built = [];
for (const c of candidates) {
  const { r, f, att, nameEn, tagPaths } = c;
  const depth = NEED_DEEP.has(att.Type) ? 14 : 8;
  let deep; try { deep = db.readRecord(r, { maxDepth: depth, typed: true }); } catch { deep = null; }
  const catFn = TYPE_CAT[att.Type];
  // Mine: erkennbar an ihrer Sensor-Komponente, nicht am Typ (scripts/lib/waffen-klasse.mjs)
  const wurf = att.Type === 'Grenade' || (att.Type === 'WeaponPersonal' && att.SubType === 'Grenade');
  const mine = wurf && !!(deep && first(deep, new RegExp(`^${MINE_KOMPONENTE}$`)));
  const category = att.Type === 'WeaponPersonal' || att.Type === 'Grenade'
    ? waffenKategorie(att.Type === 'Grenade' ? 'Grenade' : att.SubType, tagPaths, mine)
    : (typeof catFn === 'function' ? catFn(att.SubType) : catFn) || 'Other';
  const manRec = herstellerRec(att.Manufacturer);
  const volMicro = num(findKey(att, 'inventoryOccupancyVolume') && att.inventoryOccupancyVolume?.microSCU);
  const stats = deep ? extractStats(att.Type, deep) : {};
  const descRaw = cleanDesc(locEn(att.Localization?.Description));
  const itemClass = classFrom(descRaw);
  // Food/Drink: Nährwert + Effekte ebenfalls nur im Beschreibungskopf
  if (att.Type === 'Food' || att.Type === 'Drink' || att.Type === 'Bottle' || att.Type === 'FPS_Consumable') Object.assign(stats, foodInfo(descRaw));
  built.push({
    id: r.id,
    name: nameEn,
    nameDe: locDe(att.Localization?.Name) || null,
    desc: stripHeader(descRaw, stats),
    // Bergbau: der deutsche Kopf nennt andere Zahlen als der englische -> veraltet, die Seite zeigt den englischen
    descDe: (stats.bergbau || stats.bergbauPlus) && uebersetzungVeraltet(descRaw, cleanDesc(locDe(att.Localization?.Description))) ? null : stripHeader(cleanDesc(locDe(att.Localization?.Description)), stats),
    category,
    gameType: att.Type,
    subType: att.SubType && att.SubType !== 'UNDEFINED' ? att.SubType : null,
    size: num(att.Size),
    grade: gradeAus(descRaw, num(att.Grade)),
    class: itemClass,
    // gesetzt nach Pass 2 (herstellerOrdnen), siehe unten
    manufacturer: null,
    manufacturerCode: null,
    volumeScu: volMicro ? round(volMicro / 1e6, 4) : null,
    stats: Object.keys(stats).length ? stats : null,
    file: basename(f),
    ...facetsFrom(tagPaths),
    // nur für die Set-Auflösung unten, wird vor dem Schreiben entfernt
    _tags: tagPaths,
    // Wurfgegenstand bzw. Mine (Nachweis waffen-klassen.json), ebenso
    _wurf: wurf || undefined,
    _mine: mine || undefined,
    // nur für die Hersteller-Regel und den Dedupe, ebenso
    _manRec: manRec,
    _kopf: kopfHersteller(descRaw),
  });
}
if (DEBUG) console.log(`Pass2: ${built.length} gebaut · ${Date.now() - t0}ms`);
{
  const halter = built.filter((it) => HALTER.has(it.gameType));
  const mit = halter.filter((it) => it.stats?.ordnance);
  console.log(`Halter: ${halter.length} Records, ${mit.length} mit Plaetzen (Raketen/Torpedos/Bomben), ${halter.length - mit.length} ohne (Kappen, Klingen)${halterOffen.length ? ` — WARNUNG ${halterOffen.length} Port(s) unbekannter Art oder Groesse, Halter ohne Angabe: ${halterOffen.slice(0, 5).join('; ')}` : ''}`);
}


// =========================================================
//  Hersteller: eine Regel fuer alle (scripts/lib/hersteller-ordnung.mjs)
// =========================================================
// Abgestimmt wird ueber die Spieltexte aller regulaeren Records (Items und
// benannte Dinge ausserhalb der Allowlist), nicht ueber Neben-Dateien: die
// wiederholen nur dieselben Texte.
// Ein Kopf zaehlt nur, wenn er einen bekannten Hersteller nennt (ein Record
// mit Namen oder die Mehrheit eines namenlosen Records). Sonst bleibt der
// Name des Records: bei XIAN nennen zwei Texte (Thlilye Laser Gatling,
// Yeng'tu Repeater) Torral Aggregate, das keinen eigenen Record hat, und die
// Items bleiben Aopoa. Lieber der Spielname als ein Hersteller, den nur
// einzelne Texte belegen.
// Kopierte Texte zuerst: gleichnamige, gleich grosse Items mit wortgleichem
// Text, aber anderem Record und anderen Werten (der Firestorm-Werfer „Jericho
// XL“ traegt den Text des Hurston-Werfers) — ihr Kopf belegt nichts.
// Die Plaetze der Halter zaehlen dabei nicht als Wert (03.12.2026): Behring
// fertigt die MSD-Halter in Fassungen je Schiff mit anderer Bestueckung (die
// MSD-442 der Redeemer hat 8 Plaetze, die der Nomad 4), alle mit dem Text
// „Manufacturer: Behring“. Mit den Plaetzen galt der Kopf aller Fassungen
// als kopiert, und die Nomad-Fassung wechselte zu Consolidated Outland.
const ohnePlaetze = (st) => { if (!st?.ordnance) return st ?? null; const { ordnance: _o, ...rest } = st; return rest; };
const kopiert = kopierteKoepfe(built.map((it) => ({
  name: it.name, size: it.size, rec: it._manRec,
  text: it._kopf ? `${it._kopf}|${it.desc ?? ''}` : null,
  werte: JSON.stringify(ohnePlaetze(it.stats)),
})));
const kopiertNamen = new Set();
for (const i of kopiert) { if (built[i]._kopf) kopiertNamen.add(built[i].name); built[i]._kopf = null; }
if (kopiertNamen.size) console.log(`Hersteller: ${kopiert.size} Items mit kopiertem Text eines gleichnamigen Gegenstands, ihr Kopf zaehlt nicht — ${[...kopiertNamen].sort().join(', ')}`);
const identKopf = (c) => ({ rec: herstellerRec(c.att.Manufacturer), kopf: kopfHersteller(cleanDesc(locEn(c.att.Localization?.Description))) });
const HERSTELLER = herstellerOrdnen({
  records: MAN_RECORDS,
  text: (k) => EN.get(k) ?? null,
  items: [...built.map((it) => ({ rec: it._manRec, kopf: it._kopf })), ...identityCandidates.map(identKopf)],
});
const herstellerQuellen = {};
for (const it of built) {
  const h = HERSTELLER.fuerItem(it._manRec, it._kopf);
  it.manufacturer = h?.name ?? null;
  it.manufacturerCode = h?.code ?? null;
  const q = h?.quelle ?? (it._manRec ? 'ohne (Record ohne Namen)' : 'ohne');
  herstellerQuellen[q] = (herstellerQuellen[q] || 0) + 1;
}
{
  const auffaellig = [...HERSTELLER.records.values()].filter((x) => !x.lack && (x.fremd || x.quelle !== 'record' || x.konsens));
  console.log(`Hersteller: ${MAN_RECORDS.length} Records (${[...HERSTELLER.records.values()].filter((x) => x.lack).length} Lack-Logos), Quellen je Item ${JSON.stringify(herstellerQuellen)}`);
  for (const x of auffaellig) console.log(`   ${x.rec}: ${x.quelle}${x.name ? ` -> ${x.name}` : ''}${x.konsens ? `, Mehrheit der Spieltexte ${x.konsens.stimmen}/${x.konsens.von} -> ${x.konsens.name}` : ''}`);
}
// Richtiggestellte Hersteller-Records fuer den Nachweis (verify:geschwister [4]):
// jeder Record, dessen Name im Katalog nicht der Spielname seines Schluessels
// ist (kopierter Schluessel, Platzhalter, „PH “-Vorsatz, Ladenname).
const herstellerKorrekturen = [];
for (const x of HERSTELLER.records.values()) {
  if (x.lack) continue;
  const name = x.name ?? x.konsens?.name ?? null;
  if (!name) continue;
  const schluessel = String(x.nameKey || '');
  const spielName = schluessel.startsWith('@') ? EN.get(schluessel.slice(1).toLowerCase()) ?? null : null;
  if (spielName === name) continue;
  const code = x.name ? HERSTELLER.fuerItem(x.rec, null)?.code ?? x.rec : x.konsens.code;
  herstellerKorrekturen.push({
    code, rec: x.rec, spielName, schluessel, name,
    quelle: x.name ? x.quelle : `Mehrheit der Spieltexte ${x.konsens.stimmen}/${x.konsens.von}`,
  });
}
herstellerKorrekturen.sort((a, b) => a.rec.localeCompare(b.rec));

// =========================================================
//  Dedup je Anzeigename (Ausfuehrungen) + sortieren
// =========================================================
// Der Anzeigename bleibt der Schlüssel — die Preise/Kauforte aus UEX kennen
// auch nur ihn, ein Aufsplitten würde den Join zerreißen. Er ist aber KEINE
// Identität: das Spiel fuehrt unter einem Namen oft mehrere Gegenstaende —
// verschieden gross („Revenant Gatling“ S3/S4/S6), aber auch gleich gross von
// verschiedenen Herstellern („Jericho XL“: Hurston und Firestorm), andere
// Teile („ADP-mk4 Core Justified“ ist Helm, Torso und Beine) oder andere
// Schadensart („M9A Cannon“ S7 Laser und ballistisch). Was ein eigener
// Gegenstand ist, entscheidet scripts/lib/item-ausfuehrung.mjs (EINE Regel,
// die auch das Tor verify:geschwister nachrechnet).
//
// Je Name:
//  - EINE Ausfuehrung: der Vertreter ist der Eintrag, die uebrigen Records
//    (gleicher Gegenstand: Sonderfassungen, Starter-Pakete, Requisiten)
//    reisen als `guidAliases` mit.
//  - MEHRERE: der Eintrag traegt nur noch die gemeinsamen Angaben; Groesse
//    (wenn sie sich unterscheidet), Grade, Hersteller, Kennzahlen stehen je
//    Ausfuehrung in `variants`, mit eigener Record-Id, Klasse des Records
//    (`cls`, wie in ship-loadouts.json) und eigenen `guidAliases`.
// Seit dem 03.12.2026 trennt die Regel auch nach Werten: ein Spieler-Record
// mit anderen Kennzahlen (Turm-Fassung, Panzerung je Schiff, die PyroBurst
// der Sabre Comet) ist eine eigene Ausfuehrung. Uebrig bleiben in einer
// Ausfuehrung nur Records mit gleichen Werten und solche, die den Namen nur
// leihen (record-art.mjs); `counts.wertAbweichend` zaehlt Ausfuehrungen, in
// denen trotzdem Spieler-Records verschiedene Werte tragen (Soll 0).
// Je Ausfuehrung stehen die Schiffe, die einen ihrer Records ab Werk tragen
// (`schiffe`, aus src/data/ship-loadouts.json und ship-klassen.json); daran unterscheidet die Seite
// gleich grosse Ausfuehrungen eines Herstellers.
const JUNK_FILE = /_pob_|_hologram|_generic/i;
const SCHIFFE = schiffeJeKlasse(
  JSON.parse(readFileSync(resolve(__dirname, '..', 'src', 'data', 'ship-loadouts.json'), 'utf8')),
  JSON.parse(readFileSync(resolve(__dirname, '..', 'src', 'data', 'vehicles.json'), 'utf8')),
  JSON.parse(readFileSync(resolve(__dirname, '..', 'src', 'data', 'ship-klassen.json'), 'utf8')),
);
// Die Werte-Erweiterung (Flugbahn, Hitze, Strom, Signaturen …) zählt hier nicht mit:
// sie würde sonst bei Gleichstand einen anderen Repräsentanten wählen (GVSR Repeater
// sprang so auf einen Record mit 120 SCU Volumen).
// Ebenso die Werte der Nachrechnung vom 29.11.2026 (Kugeln, geladener Schuss,
// Explosion, Stauraum): ohne sie sprang „BR-2 Shotgun" auf einen Referenz-Record.
// Und die Plaetze der Halter (03.12.2026): Halter und Abdeckkappe gleichen
// Namens (MSD-683 an der Talon) trennt die Werte-Regel in zwei Ausfuehrungen,
// der Vertreter des Namens bleibt derselbe wie vorher.
// Und die Bergbau-Wirkungen (03.12.2026): sie kamen nach der Wahl der Vertreter dazu.
const DETAIL_KEYS = new Set(['tracking', 'speed', 'lifetime', 'range', 'heatPerShot', 'overheatTemperature', 'coolingPerSecond', 'overheatFixTime', 'spreadMin', 'spreadMax', 'ammoLoad', 'regenPerSec', 'regenCooldown', 'modes', 'powerDraw', 'em', 'ir', 'lockRange', 'lockRangeMin', 'lockTime', 'lockAngle', 'absorb', 'spoolTime', 'pellets', 'chargeTime', 'damageCharged', 'explosionDamage', 'blastRadius', 'storageScu', 'ordnance', 'bergbau', 'bergbauPlus', 'modDuration', 'modUses']);
// `lifetime` führten Raketen schon vorher, `resist` die Rüstungen — dort zählen sie weiter.
const isDetail = (k, it) => (k === 'lifetime' ? it.gameType === 'WeaponGun' : k === 'resist' ? it.gameType === 'Shield' : DETAIL_KEYS.has(k));
const scoreKeys = (it) => (it.stats ? Object.keys(it.stats).filter((k) => !isDetail(k, it)).length : 0);
// Hersteller zaehlt als „Record vorhanden“, nicht als Name: so waehlt der
// Dedupe denselben Repraesentanten wie vor der Hersteller-Regel (29.11.2026).
// Referenz-, Test-, KI- und Schadensmodell-Records (scripts/lib/record-art.mjs)
// vertreten einen Namen nie, solange ein Spieler-Record ihn traegt.
const score = (it) => scoreKeys(it) * 10 + (it._manRec ? 2 : 0) + (it.desc ? 1 : 0) - (JUNK_FILE.test(it.file) ? 5 : 0) - (nichtSpieler(it.file) ? 1000 : 0);
const istRequisite = (it) => JUNK_FILE.test(it.file);
const byName = new Map();
for (const it of built) {
  const k = it.name.toLowerCase().trim();
  const e = byName.get(k);
  if (!e) { byName.set(k, { all: [it] }); continue; }
  e.all.push(it);
}
for (const e of byName.values()) {
  if (e.all.length === 1) { e.best = e.all[0]; e.ausf = null; continue; }
  const { ausf, draussen } = ausfuehrungen(e.all, score, istRequisite);
  e.ausf = ausf;
  e.draussen = draussen;
  // Nur Requisiten unter diesem Namen: die beste bleibt, ohne Geschwister-Ids
  e.best = ausf.length ? ausf[0].vertreter : e.all.reduce((x, y) => (score(y) > score(x) ? y : x));
}
// Nachmessen der Geschwister-Regel: `--geschwister <datei>` schreibt jede
// Namensgruppe mit mehr als einem Record samt allem, worin sich ihre Records
// unterscheiden koennen — VOR dem Umschreiben des Vertreters unten.
const GESCHWISTER_OUT = argOf('--geschwister');
if (GESCHWISTER_OUT) {
  const gruppen = [...byName.values()].filter((e) => e.all.length > 1).map((e) => ({
    name: e.best.name,
    best: e.best.id,
    ausf: (e.ausf ?? []).map((a) => a.recs.map((x) => x.id)),
    all: e.all.map((x) => ({
      id: x.id, file: x.file, junk: JUNK_FILE.test(x.file) || undefined,
      gameType: x.gameType, subType: x.subType, category: x.category,
      size: x.size, grade: x.grade, class: x.class,
      manufacturerCode: x.manufacturerCode, manufacturer: x.manufacturer,
      volumeScu: x.volumeScu, stats: x.stats, desc: x.desc, descDe: x.descDe, nameDe: x.nameDe,
      score: score(x),
    })),
  }));
  writeFileSync(GESCHWISTER_OUT, JSON.stringify(gruppen, null, 1));
  console.log(`Geschwister-Protokoll: ${gruppen.length} Namensgruppen -> ${GESCHWISTER_OUT}`);
}

// Nachweis fuer das Tor (Schiene A hat keine Spieldateien): je Name mit mehr
// als einem Record, was die Regel braucht — ohne Werte, mit Schadensarten.
const geschwisterNachweis = [];
const cls = (x) => basename(x.file, '.xml');
let variantNames = 0, gleicheGroesse = 0, wertAbweichend = 0, nachWerten = 0, aliasIds = 0, draussenIds = 0;
const collapsed = [];
for (const e of byName.values()) {
  if (!e.ausf) continue;
  const { best, ausf, draussen } = e;
  geschwisterNachweis.push({
    name: best.name,
    recs: e.all.map((x) => [x.id, x.file, x.category, x.size ?? null, x.grade ?? null, x.class ?? null, x.manufacturerCode ?? null, x.manufacturer ?? null, schadensarten(x.stats), score(x), istRequisite(x) ? 1 : 0, werteKennung(x.stats)]),
  });
  draussenIds += draussen.length;
  for (const a of ausf) {
    const werte = new Set(a.recs.filter((x) => !istRequisite(x) && !nichtSpieler(x.file)).map((x) => werteKennung(x.stats)));
    if (werte.size > 1) wertAbweichend++;
    if (a.nachWerten) nachWerten++;
  }
  if (ausf.length < 2) {
    if (!ausf.length) continue;
    const ids = ausf[0].recs.filter((x) => x !== best).map((x) => x.id);
    if (ids.length) best.guidAliases = ids;
    aliasIds += ids.length;
    collapsed.push({ name: best.name, kept: best.id, aliases: ids, dropped: draussen.map((x) => x.id) });
    continue;
  }
  variantNames++;
  const sizes = [...new Set(ausf.map((a) => a.vertreter.size).filter((x) => x != null))].sort((x, y) => x - y);
  if (sizes.length < ausf.length) gleicheGroesse++;
  const klassen = new Set(ausf.map((a) => a.vertreter.class ?? null));
  // erst lesen, dann `best` entschaerfen — `best` ist selbst ein Vertreter
  const variants = ausf
    .map((a, i) => ({ a, i }))
    .sort((x, y) => (x.a.vertreter.size ?? 99) - (y.a.vertreter.size ?? 99) || x.i - y.i)
    .map(({ a }) => {
      const v = a.vertreter;
      const aliases = a.recs.filter((x) => x !== v).map((x) => x.id);
      aliasIds += aliases.length;
      return clean({
        size: v.size ?? null,
        // Record-Id der Ausfuehrung — MUSS hier gelesen werden, solange `best`
        // noch seine Werte hat (unten werden sie geleert).
        guid: v.id ?? null,
        cls: cls(v),
        grade: v.grade ?? null,
        class: klassen.size > 1 ? v.class ?? null : null,
        manufacturer: v.manufacturer ?? null,
        manufacturerCode: v.manufacturerCode ?? null,
        // nur, wo die Ausfuehrung ein anderes Teil ist als der Eintrag (Helm/Beine)
        category: v.category !== best.category ? v.category : null,
        // ebenso die Art im Spiel (RN-7s: Tankduese und Tankarm der Starfarer);
        // daran haengt build-universal-db die Laeden an die passende Ausfuehrung
        gameType: v.gameType !== best.gameType ? v.gameType : null,
        stats: v.stats ?? null,
        // Schiffe, die einen Record dieser Ausfuehrung ab Werk tragen
        schiffe: schiffeVon(a.recs, SCHIFFE),
        guidAliases: aliases.length ? aliases : null,
      });
    });
  // Variantenabhängig ist nicht nur die Größe: die S3-Revenant hat 1054 DPS,
  // die S4 1266; der „Jericho XL“ ist einmal von Hurston, einmal von
  // Firestorm (scripts/lib/hersteller-ordnung.mjs, kopierteKoepfe). Diese Felder oben stehen
  // zu lassen hieße, die Werte EINER Variante als die des Items auszugeben.
  // Die Groesse bleibt nur stehen, wenn alle Ausfuehrungen gleich gross sind.
  best.sizes = sizes;
  best.size = sizes.length === 1 && ausf.every((a) => a.vertreter.size === sizes[0]) ? sizes[0] : null;
  best.grade = null;
  best.manufacturer = null;
  best.manufacturerCode = null;
  if (klassen.size > 1) best.class = null;
  best.stats = null;
  best.variants = variants;
}

const items = [...byName.values()].map((e) => e.best).sort((a, b) => a.name.localeCompare(b.name, 'en'));
geschwisterNachweis.sort((a, b) => a.name.localeCompare(b.name, 'en'));
if (variantNames)
  console.log(`${variantNames} Anzeigenamen stehen für mehrere Gegenstände — je Ausführung ein Eintrag in variants (${gleicheGroesse} davon mit gleich großen Ausführungen)`);
if (collapsed.length)
  console.log(`${collapsed.length} Anzeigenamen fuehren mehrere Records EINES Gegenstands — ${aliasIds} Record-Ids reisen als guidAliases mit, ${draussenIds} Requisiten ohne passende Ausfuehrung bleiben draussen.`);
if (nachWerten)
  console.log(`${nachWerten} Ausfuehrungen sind nach Werten abgeteilt (Spieler-Records mit anderen Kennzahlen als der Vertreter).`);
if (wertAbweichend)
  console.log(`⚠ ${wertAbweichend} Ausfuehrungen fuehren Spieler-Records mit verschiedenen Werten — Regel in scripts/lib/item-ausfuehrung.mjs pruefen.`);

// =========================================================
//  Rüstungs-Sets (Dreier-Kette, siehe lib/armor-sets.mjs)
// =========================================================
// Bewusst NACH dem Dedupe: die Set-Seite zeigt genau die Teile, die der Finder
// auch führt. Farbvarianten haben eigene Anzeigenamen und überleben den Dedupe.
const armorParts = items
  .filter((i) => /^Char_Armor_/.test(i.gameType) && !/PLACEHOLDER|<=/.test(i.name))
  .map((i) => ({ key: i.id, name: i.name, gameType: i.gameType, file: i.file.replace(/\.xml$/i, ''), tagPaths: i._tags || [], manufacturer: i.manufacturer }));
const { sets, setIdByKey, conflicts, helmZuordnung, helmStrittig, stats: setStats } = resolveArmorSets(armorParts, SHORT_SETS);
// Nachweis der Waffenart je Handwaffen-Record (verify:waffenarten; Schiene A
// hat keine Spieldateien): welcher Tag die Kategorie entschieden hat. Bewusst
// VOR dem Loeschen der Tags und nach dem Dedupe: je Katalog-Eintrag der
// Vertreter und dazu jeder Record, der mit ihm reist (guidAliases, Ausfuehrungen
// und deren Aliase) — mit `zu` = Record-Id des Vertreters (cubic-Review #539:
// sonst prueft das Tor eine falsch eingeordnete Ausfuehrung nie).
const waffenNachweis = [];
const nachweisZeile = (x, vertreter) => {
  const { tag, treffer } = waffenKlasse(x._tags);
  // Granate, Leuchtstab, Mine: Beleg ist der Tag bzw. die Minen-Komponente
  const wurf = x._wurf ? wurfArt(x._tags, x._mine) : null;
  return clean({
    guid: x.id,
    name: x.name.trim(), // einige Spielnamen tragen ein Leerzeichen am Ende („Tripledown Pistol “)
    groesse: x.subType ?? null,
    kategorie: x.category,
    tag: wurf ? null : tag,
    wurf: wurf ? true : null,
    beleg: wurf?.beleg ?? null,
    werkzeug: istWerkzeug(x._tags) || null,
    // nur, wenn KEINE oder MEHRERE Arten passen (dann bleibt „Weapons")
    arten: !wurf && !tag && !istWerkzeug(x._tags) && !['Knife', 'Gadget'].includes(x.subType) ? treffer.map((k) => k.kategorie) : null,
    zu: x === vertreter ? null : vertreter.id,
  });
};
for (const e of [...byName.values()].sort((a, b) => a.best.name.localeCompare(b.best.name, 'en'))) {
  const handwaffe = (x) => x.gameType === 'WeaponPersonal' || x.gameType === 'Grenade';
  if (!handwaffe(e.best)) continue;
  const mit = e.ausf?.length ? e.ausf.flatMap((a) => a.recs) : [e.best];
  // Records, die den Namen nur leihen (record-art.mjs), stehen nicht im
  // Nachweis: sie vertreten keine Seite und werden nicht eingeordnet (5.0:
  // die Level-Falle gpi_tripmine_laser_behr unter „ADO-5 Laser Mine").
  for (const x of [e.best, ...mit.filter((x) => x !== e.best && !nichtSpieler(x.file))]) if (handwaffe(x)) waffenNachweis.push(nachweisZeile(x, e.best));
}

for (const it of items) {
  const sid = setIdByKey.get(it.id);
  if (sid) it.setId = sid;
  delete it._tags;
  delete it._wurf;
  delete it._mine;
  delete it._manRec;
  delete it._kopf;
}

// Helme mit eigenem Namen, die ihrem Set nach Stamm und Farbnummer zugeordnet
// wurden (Schritt 2a in lib/armor-sets.mjs): sichtbar im Log, damit ein Patch,
// der eine neue Helm-Reihe in einen Stamm legt, beim naechsten Lauf auffaellt.
if (helmZuordnung.length) {
  console.log(`\n${helmZuordnung.length} Helm-Reihen ihrem Set zugeordnet (Stamm + Farbnummer):`);
  for (const z of helmZuordnung) console.log(`   „${z.helm}" -> ${z.set} · ${z.teile} Teile · ${z.stamm ?? 'ohne Stamm, nach Name'} · Belege ${z.belege}`);
}
// Mehrere Helm-Reihen eines Stamms zeigen auf dasselbe Set: keine geht hinein,
// sie bleiben eigene Sets. Hier entscheidet ein Mensch, welche dazugehoert.
if (helmStrittig.length) {
  console.log(`\n⚠ ${helmStrittig.length} Helm-Reihen strittig (mehrere Reihen fuer ein Set, keine zugeordnet):`);
  for (const z of helmStrittig) console.log(`   „${z.helm}" -> ${z.set}? · ${z.stamm}`);
}

// Tag-vs-`_short`-Widersprüche sind Datenfehler bei CIG. Sie gehören ins Log,
// damit ein NEUER Fehl-Tag nach einem Patch auffällt — nicht in die UI.
if (conflicts.length) {
  const show = DEBUG ? conflicts : conflicts.slice(0, 10);
  console.warn(`\n⚠ ${conflicts.length} Set-Widersprüche (Anzeigename ≠ Set-Tag) — Tag ignoriert${DEBUG ? '' : `, zeige ${show.length} (--debug für alle)`}:`);
  for (const c of show) console.warn(`   „${c.name}" (${c.source}) vs. Tag ${c.tagPath} · ${c.tagCoverage} Teile · z. B. ${c.sample.join(', ')}`);
}

// =========================================================
//  Identitaet benannter Items ausserhalb der Allowlist (IA C8)
// =========================================================
// Je Name EIN Eintrag, und nur fuer Namen, die oben kein echtes Item tragen.
// Ein regulaerer Record schlaegt immer einen aus einer Neben-Datei; danach
// bevorzugt der mit Hersteller und Beschreibung, bei Gleichstand der mit der
// kleinsten Record-Id (reproduzierbar ueber Laeufe hinweg).
// Bewusst ohne Grade und ohne Werte: hier steht nur, WAS das Ding im Spiel ist.
const identityByName = new Map();
for (const c of [...identityCandidates, ...junkIdentityCandidates]) {
  const k = c.nameEn.toLowerCase().trim();
  if (byName.has(k)) continue;
  const manRec = herstellerRec(c.att.Manufacturer);
  const volMicro = num(findKey(c.att, 'inventoryOccupancyVolume') && c.att.inventoryOccupancyVolume?.microSCU);
  const descRaw = cleanDesc(locEn(c.att.Localization?.Description));
  const man = HERSTELLER.fuerItem(manRec, kopfHersteller(descRaw));
  // Platzhalter-Texte („<= PLACEHOLDER =>") sind keine Beschreibung
  const echt = (t) => (t && !PLACEHOLDER_NAME.test(t) ? t : null);
  const it = clean({
    id: c.r.id,
    name: c.nameEn,
    nameDe: echt(locDe(c.att.Localization?.Name)),
    desc: echt(stripHeader(descRaw)),
    descDe: echt(stripHeader(cleanDesc(locDe(c.att.Localization?.Description)))),
    gameType: c.att.Type,
    subType: c.att.SubType && c.att.SubType !== 'UNDEFINED' ? c.att.SubType : null,
    size: num(c.att.Size),
    class: classFrom(descRaw),
    manufacturer: man?.name || null,
    manufacturerCode: man?.code || null,
    volumeScu: volMicro ? round(volMicro / 1e6, 4) : null,
    file: basename(c.f),
    nebenDatei: c.neben || null,
    // Seltenheit, Loot-Faehigkeit und Farbe stehen als Tags am Record wie bei
    // jedem Item (bis 29.11.2026 fehlten sie hier: 24 Seiten ohne Seltenheit)
    ...facetsFrom(c.tagPaths || []),
  });
  // Record vorhanden zaehlt, nicht der Name (wie beim Dedupe oben)
  it._rangRec = manRec ? 2 : 0;
  const rang = (x) => (x.nebenDatei ? 0 : 4) + x._rangRec + (x.desc ? 1 : 0);
  const e = identityByName.get(k);
  if (!e || rang(it) > rang(e) || (rang(it) === rang(e) && it.id < e.id)) identityByName.set(k, it);
}
const identity = [...identityByName.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'));
for (const it of identity) delete it._rangRec;
// Namen, die NUR in Neben-Dateien stehen (weder Item noch Identitaet)
const junkOnlyNames = [...junkNames].filter((k) => !byName.has(k) && !identityByName.has(k)).sort();
const identityByType = {};
for (const it of identity) identityByType[it.gameType] = (identityByType[it.gameType] || 0) + 1;

// =========================================================
//  Etiketten: Namen, die KEIN eigener Gegenstand sind (03.12.2026)
// =========================================================
// build-universal-db.mjs nimmt jeden `item_Name…`-Text der global.ini als
// Katalog-Namen. Manche davon nennt das Spiel nur als Etikett eines Records,
// der hier schon unter seinem Spielnamen steht, oder als Namen eines Records,
// der bewusst kein Item ist. Ohne diese Liste standen sie als leere Eintraege
// im Katalog, einsortiert nur nach ihrem Namen — 138 davon unter „Waffen":
//   kurz  — `item_Name<Record>_short`: die Kurzform eines Items
//           („A03 AKM Sniper Rifle" = A03 Akuma Sniper Rifle)
//   alt   — `item_Name<Record>`, der Record heisst heute anders
//           („Aegis Avenger - Noise Launcher" = Aegis Gladius - Noise Launcher)
//   serie — Name eines Serien-Flugcontrollers (oben uebersprungen)
// Der Record wird ueber seinen Dateinamen gefunden, den der Schluessel traegt
// (item_NameAEGS_Avenger_CML_Chaff -> aegs_avenger_cml_chaff.xml). Ein Text,
// den ein anderer Record als eigenen Namen fuehrt, ist nie ein Etikett.
const itemNachRecord = new Map();
for (const it of items) {
  const ids = [it.id, ...(it.guidAliases || []), ...(it.variants || []).flatMap((v) => [v.guid, ...(v.guidAliases || [])])];
  for (const g of ids) if (g) itemNachRecord.set(g, it.name);
}
// Mehrere Records koennen denselben Dateinamen tragen (Ordner): alle zaehlen.
const recordsNachBasis = new Map();
for (const r of ECD) {
  const b = basename(norm(r.fileName), '.xml').toLowerCase();
  if (!recordsNachBasis.has(b)) recordsNachBasis.set(b, []);
  recordsNachBasis.get(b).push(r);
}
const etiketten = new Map();
const eigenerName = (k) => byName.has(k) || identityByName.has(k);
for (const [key, roh] of EN) {
  if (!/^item_?name/.test(key)) continue;
  const text = String(roh || '').trim();
  const k = text.toLowerCase();
  if (!text || BAD_LOC.test(text) || PLACEHOLDER_NAME.test(text) || etiketten.has(k) || eigenerName(k)) continue;
  const kurz = /_short$/.test(key);
  const recs = recordsNachBasis.get(key.replace(/^item_?name_?/, '').replace(/_short$/, '')) || [];
  const item = recs.map((r) => itemNachRecord.get(r.id)).find(Boolean) ?? null;
  if (item && item.toLowerCase() !== k) etiketten.set(k, { name: text, art: kurz ? 'kurz' : 'alt', item });
}
// Die Art des Records reist mit: ein Etikett, das ab Werk auf einem Schiff sitzt,
// bleibt im Katalog (build-universal-db.mjs, Schritt 6b) und steht dort bei
// seiner Art, nicht bei der, die sein Name nahelegt.
for (const [k, name] of serienControllerNamen) if (!eigenerName(k) && !etiketten.has(k)) etiketten.set(k, { name, art: 'serie', kategorie: TYPE_CAT.FlightController() });
const etikettenListe = [...etiketten.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'));
const etikettenJeArt = {};
for (const e of etikettenListe) etikettenJeArt[e.art] = (etikettenJeArt[e.art] || 0) + 1;

// Zählungen
const byCat = {};
for (const it of items) { const root = it.category.split('/')[0].trim(); byCat[root] = (byCat[root] || 0) + 1; }
const withStats = items.filter((i) => i.stats).length;
const withDmg = items.filter((i) => i.stats?.damage).length;
const withResist = items.filter((i) => i.stats?.resist).length;
const facetCount = (k) => items.filter((i) => i[k] != null).length;

const payload = {
  generator: 'scripts/datamine-items.mjs',
  generatedAt: new Date().toISOString().slice(0, 10),
  patch: patchLabel,
  source: 'Star Citizen Data.p4k → Game2.dcb (DataCore v8, node-nativ) — eigene Extraktion',
  note: 'Nur echte Werte; fehlende Felder weggelassen. Preise/Kauforte sind serverseitig (UEX), hier NICHT enthalten.',
  counts: {
    items: items.length, rawCandidates: built.length, withStats, withDamage: withDmg, withResist, byCategoryRoot: byCat,
    withWeight: facetCount('weight'), withRarity: facetCount('rarity'), withColor: facetCount('color'),
    withArchetype: facetCount('archetype'), lootableKnown: items.filter((i) => i.lootable != null).length,
    notLootable: items.filter((i) => i.lootable === false).length,
    inSet: items.filter((i) => i.setId).length,
    // Gleichnamige Records (scripts/lib/item-ausfuehrung.mjs). `variantNames`:
    // Namen fuer mehrere Gegenstaende (je Ausfuehrung ein Eintrag in
    // `variants`), `gleicheGroesse` davon mit gleich grossen Ausfuehrungen
    // (vor dem 29.11.2026 still verschmolzen). `collapsedNames`: Namen mit
    // mehreren Records EINES Gegenstands, deren Ids als `guidAliases`
    // mitreisen (`aliasIds`). `draussen`: Requisiten ohne passende
    // Ausfuehrung. `nachWerten`: Ausfuehrungen, die nur ihre Werte von einer
    // anderen trennen (seit 03.12.2026). `wertAbweichend`: Ausfuehrungen, in
    // denen Spieler-Records trotzdem verschiedene Werte tragen (Soll 0).
    variantNames,
    gleicheGroesse,
    collapsedNames: collapsed.length,
    aliasIds,
    draussen: draussenIds,
    nachWerten,
    wertAbweichend,
    herstellerKorrigiert: herstellerKorrekturen.length,
    sets: setStats,
    // Flugblaetter (PHB/TSB) als eigene Items; die Serien-Flugcontroller der
    // Schiffe bleiben draussen (kein „PHB/TSB Flight Blade" am Namensende).
    flightBlades: items.filter((i) => i.gameType === 'FlightController').length,
    flightBladesWithStats: items.filter((i) => i.gameType === 'FlightController' && i.stats).length,
    stockFlightControllersSkipped: stockController,
    // Benannte Items ausserhalb der Allowlist, nur Identitaet (siehe `identity`)
    identity: identity.length,
    identityFromSideFiles: identity.filter((i) => i.nebenDatei).length,
    identityByType,
    junkOnlyNames: junkOnlyNames.length,
    etiketten: etikettenJeArt,
    waffen: waffenNachweis.length,
    waffenOhneArt: waffenNachweis.filter((w) => w.arten).length,
    waffenNebenrecords: waffenNachweis.filter((w) => w.zu).length,
    // Records mit geliehenem Namen, draussen (scripts/lib/namens-schluessel.mjs)
    nameGeliehen: [...geliehen.values()].reduce((a, b) => a + b, 0),
  },
  // Namen mit mehreren Records EINES Gegenstands (Protokoll, liest niemand)
  collapsed,
  // Hersteller-Records, deren Name im Katalog nicht ihr Spielname ist
  // (kopierter Schluessel, Platzhalter, „PH “, Ladenname; scripts/lib/hersteller-ordnung.mjs)
  herstellerKorrekturen,
  sets,
  items,
  // Name, Hersteller, Volumen, Beschreibung benannter Spiel-Items, deren Typ
  // dieses Skript nicht auswertet. KEINE Werte. Liest build-universal-db.mjs
  // (Katalog-Eintraege ohne Spieldaten, und welche Namen das Spiel kennt).
  identity,
  // Kleingeschriebene Namen, die das Spiel nur in Neben-Dateien fuehrt
  // (isJunk oben) — fuer build-universal-db: diese Namen gibt es im Spiel.
  junkOnlyNames,
  // Namen aus der global.ini, die kein eigener Gegenstand sind (Kurzform,
  // alter Name eines Records, Serien-Flugcontroller) — build-universal-db
  // nimmt sie nicht als Katalog-Eintrag (siehe oben).
  etiketten: etikettenListe,
  // Je Hersteller-Record der eine Name nach der Regel (ohne Lack-Logos) —
  // build-universal-db bildet damit den Hersteller eines Schiffs auf den
  // Namen ab, den der Katalog fuehrt (Lackierungen).
  hersteller: HERSTELLER.verzeichnis,
};
writeFileSync(OUT, JSON.stringify(payload));
console.log(`OK: ${OUT}`);
// Nachweis fuer verify:geschwister (eingecheckt; Schiene A hat keine Spieldaten)
writeFileSync(GESCHWISTER_NACHWEIS, JSON.stringify({
  generator: 'scripts/datamine-items.mjs',
  patch: patchLabel,
  felder: ['guid', 'datei', 'kategorie', 'groesse', 'grade', 'klasse', 'herstellerCode', 'hersteller', 'schaden', 'score', 'requisite', 'werte'],
  herstellerKorrekturen,
  gruppen: geschwisterNachweis,
}, null, 0).replace(/\{"name"/g, '\n{"name"') + '\n');
console.log(`Nachweis: ${geschwisterNachweis.length} Namensgruppen -> ${GESCHWISTER_NACHWEIS}`);
// Nachweis fuer verify:waffenarten (eingecheckt): je Handwaffe der Tag, der
// ihre Art entschieden hat — eine Zeile je Waffe, damit ein Datenlauf im Diff
// zeigt, welche Waffe ihre Art gewechselt hat.
writeFileSync(WAFFEN_NACHWEIS, JSON.stringify({
  generator: 'scripts/datamine-items.mjs',
  patch: patchLabel,
  regel: 'scripts/lib/waffen-klasse.mjs',
  waffen: waffenNachweis,
}, null, 0).replace(/\{"guid"/g, '\n{"guid"') + '\n');
console.log(`Nachweis: ${waffenNachweis.length} Handwaffen-Records (${waffenNachweis.filter((w) => w.zu).length} reisen mit einem Vertreter, ${waffenNachweis.filter((w) => w.arten).length} ohne eindeutige Art) -> ${WAFFEN_NACHWEIS}`);
console.log(JSON.stringify(payload.counts, null, 1));
console.log(`Fertig in ${Date.now() - t0}ms`);
