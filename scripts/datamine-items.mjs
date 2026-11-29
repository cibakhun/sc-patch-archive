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
import { writeFileSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openP4k, DEFAULT_P4K, clientManifest } from './lib/p4k.mjs';
import { openDataCore } from './lib/datacore.mjs';
import { buildTagIndex, leafUnder } from './lib/tags.mjs';
import { resolveArmorSets, shortNamesByStem } from './lib/armor-sets.mjs';
import { parseGlobalIni } from './lib/global-ini.mjs';
import { ausfuehrungen, schadensarten } from './lib/item-ausfuehrung.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, '..', 'assets', 'items-gamefiles.json');
const GESCHWISTER_NACHWEIS = resolve(__dirname, '..', 'src', 'data', 'item-geschwister.json');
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
// Beschreibungen in global.ini tragen literale „\n"; für die Anzeige echte Zeilenumbrüche.
const cleanDesc = (s) => (s ? s.replace(/\\n/g, '\n').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : null);
// Grade ist im Spiel ein Buchstabe (1→A, 2→B, 3→C, 4→D …); die Beschreibungen bestätigen das.
const gradeLetter = (n) => (n && n >= 1 && n <= 8 ? String.fromCharCode(64 + n) : null);
// Klasse (Civilian/Military/Industrial/Competition/Stealth) steht CIG-seitig im Beschreibungskopf.
const classFrom = (d) => { const m = /(?:^|\n)\s*Class:\s*([A-Za-z][A-Za-z ]*?)\s*(?:\n|$)/.exec(d || ''); return m ? m[1].trim() : null; };
// Redundanten „Key: Value"-Kopf (Manufacturer/Size/Grade/Class/Temp/Strahlung …) entfernen —
// die Werte zeigen wir strukturiert als Chips/Stats; übrig bleibt der Prosa-Text.
const HEADER_KEYS = 'Item Type|Manufacturer|Size|Grade|Class|Type|Damage Reduction|Temp\\.?\\s*Rating|Temperature Rating|Radiation Protection|Radiation Scrub Rate|NDR|Effects?|Hersteller|Gegenstand|Größe|Stufe|Klasse|Schadensreduzierung|Temperaturtoleranz|Temperaturbewertung|Strahlungsschutz|Strahlungsreinigungsrate|Strahlungswert|Nährwert|Effekte?';
const HEADER_RE = new RegExp('^(?:\\s*(?:' + HEADER_KEYS + ')\\s*:\\s*[^\\n]*\\n?)+', 'i');
const stripHeader = (s) => (s ? s.replace(HEADER_RE, '').trim() || null : null);
// Rüstung: Temp-Rating (°C) + Strahlungsschutz (REM) aus dem game-authored EN-Beschreibungskopf.
function armorEnv(descEn) {
  const out = {};
  if (!descEn) return out;
  const t = /Temp\.?\s*Rating:\s*(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)/i.exec(descEn);
  if (t) { out.tempMin = round(+t[1]); out.tempMax = round(+t[2]); }
  const r = /Radiation\s*Protection:\s*([\d,]+(?:\.\d+)?)/i.exec(descEn);
  if (r) { const v = +r[1].replace(/,/g, ''); if (v) out.radiation = round(v); }
  return out;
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

// ---- Hersteller-Cache (SCItemManufacturer.<CODE> -> Anzeigename) ----
// Drei Herstellersaetze tragen im Spiel den Namensschluessel eines ANDEREN
// Herstellers (CL 13220821): FSKI, MXOX und PRAR zeigen auf
// „@manufacturer_NameAEGS“ — Raketenwerfer von Firestorm, Neutronenwaffen von
// MaxOx und die Verzerrungs-Scatterguns von Preacher standen so als „Aegis
// Dynamics“ im Katalog. Ihre eigenen Item-Texte nennen den richtigen
// Hersteller in der Kopfzeile „Manufacturer: …“ (Firestorm 14 von 15, MaxOx
// 7 von 7, Preacher 3 von 3). Fuer solche Saetze gilt, was die Item-Texte
// klar mehrheitlich nennen (Regel und Schwellen bei herstellerKorrektur
// unten); sonst bleibt der Spielname.
// Lackierungen haben je eigene „Hersteller“-Saetze (Paint_…_Logo), deren
// Schluessel der Schiffshersteller ist: die zaehlen nicht als fremd.
const manCache = new Map();
const fremdeHersteller = new Map(); // code -> { spielName, schluessel }
function manufacturer(ref) {
  if (!ref) return null;
  const code = (ref.name || '').replace(/^SCItemManufacturer\./, '') || null;
  const id = ref.__ref;
  if (id && manCache.has(id)) return manCache.get(id);
  let name = code;
  if (id) {
    const r = db.recordById.get(id);
    if (r) {
      const o = db.readRecord(r, { maxDepth: 3, typed: true });
      name = locEn(findKey(o, 'Name')) || code;
      const schluessel = typeof o?.Localization?.Name === 'string' ? o.Localization.Name : '';
      const fremd = /^@manufacturer_Name(.+)$/i.exec(schluessel)?.[1];
      if (code && fremd && !/^Paint_/i.test(code) && fremd.toLowerCase() !== code.toLowerCase())
        fremdeHersteller.set(code, { spielName: name, schluessel });
    }
  }
  const out = code ? { code, name: name || code } : null;
  if (id) manCache.set(id, out);
  return out;
}
// Kopfzeilen „Manufacturer: …“ der EN-Texte je Herstellercode (Pass 2 fuellt sie)
const herstellerKopf = new Map(); // code -> Map(name -> anzahl)
const kopfHersteller = (d) => /(?:^|\n)\s*Manufacturer:\s*([^\n]+?)\s*(?:\n|$)/i.exec(d || '')?.[1] ?? null;

// ---- Basisname -> Record (für Magazin-Follow bei Personenwaffen) ----
const ECD = db.records.filter((r) => db.structs[r.structIndex]?.name === 'EntityClassDefinition');
const byBasename = new Map();
for (const r of ECD) { const b = basename(norm(r.fileName), '.xml').toLowerCase(); if (!byBasename.has(b)) byBasename.set(b, r); }

// ---- Typ-Allowlist + Kategorie-Mapping (Site-Taxonomie beibehalten) ----
const TYPE_CAT = {
  WeaponPersonal: (s) => s === 'Knife' ? 'Weapons / Melee' : s === 'Grenade' ? 'Weapons / Grenades' : s === 'Gadget' ? 'Utility / Gadgets' : 'Weapons',
  Grenade: () => 'Weapons / Grenades',
  WeaponMining: () => 'Utility / Mining Tools',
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
const FLIGHT_BLADE = /\b(?:PHB|TSB) Flight Blade$/i;

// Junk-/Prop-/Debug-Dateien draußen halten
const isJunk = (f) => /_test|template|dummy|_debug|placeholder|tutorial|\/ai\/|_prop(\.|_)|_collector_|deprecated|_uneditable|_dstr|_destruct/i.test(f);

// ---- Schaden: DamageInfo -> {typ: wert} (nur Nicht-Null) ----
const DMG_MAP = { physical: 'DamagePhysical', energy: 'DamageEnergy', distortion: 'DamageDistortion', thermal: 'DamageThermal', biochemical: 'DamageBiochemical', stun: 'DamageStun' };
function damageObj(di) {
  if (!di || typeof di !== 'object') return null;
  const d = {};
  for (const [k, src] of Object.entries(DMG_MAP)) { const v = round(num(di[src])); if (v) d[k] = v; }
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
    const damage = damageObj(bp?.damage) ?? damageObj(bp?.detonationParams?.explosionParams?.damage) ?? (bp?.damage ? null : damageObj(first(ao, /DamageInfo/)));
    out = { damage, speed: num(ao.speed), lifetime: num(ao.lifetime) };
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
const RESOURCE_TYPES = new Set(['WeaponGun', 'Shield', 'Cooler', 'PowerPlant', 'QuantumDrive', 'Radar']);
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
    if (ecn && /_mag(_|azine|$)/i.test(ecn)) refs.push(ecn);
    for (const v of Object.values(x)) if (v && typeof v === 'object') walk(v);
  })(deep);
  for (const ecn of refs) {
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
  } else if (/^Char_Armor_/.test(type) || type === 'Armor' || type === 'Suit') {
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
    // Stauraum (Rücken/Core tragen Inventar)
    const inv = first(deep, /SCItemInventoryContainerComponentParams/);
    const capVol = num(findKey(inv || {}, 'microSCU'));
    if (capVol) s.storageScu = round(capVol / 1e6, 3);
    // (EVA-Tempo verworfen: MaxLinearVelocity ist konstant 6 über alle Anzüge → nicht differenzierend)
  } else if (type === 'Missile' || type === 'Bomb') {
    // Bomben tragen dieselben Felder als SCItemBombParams (ohne Lenkung/Aufschaltung)
    const p = first(deep, /SCItem(Missile|Bomb)Params/);
    if (p) Object.assign(s, clean({ lifetime: round(num(p.maxLifetime)), armTime: round(num(p.armTime)), igniteTime: round(num(p.igniteTime)) }));
    // Höchstgeschwindigkeit aus der Lenkung, Aufschaltung aus den Zielparametern
    const tp = p?.targetingParams;
    if (p) Object.assign(s, clean({ speed: round(num(p.GCSParams?.linearSpeed)), lockRange: round(num(tp?.lockRangeMax)), lockRangeMin: round(num(tp?.lockRangeMin)), lockTime: round(num(tp?.lockTime)), lockAngle: round(num(tp?.lockingAngle)) }));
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
  } else if (type === 'FlightController') {
    // Flugblatt: dieselben Flugwerte wie auf dem Schiffsblatt
    // (datamine-vehicles.mjs liest den Serien-Controller genauso).
    // maxAngularVelocity ist (x = Nicken, y = Rollen, z = Gieren).
    const p = first(deep, /^IFCSParams$/);
    const ang = p?.maxAngularVelocity;
    if (p) Object.assign(s, clean({ scmSpeed: round(num(p.scmSpeed)), maxSpeed: round(num(p.maxSpeed)), boostForward: round(num(p.boostSpeedForward)), pitch: round(num(ang?.x)), yaw: round(num(ang?.z)), roll: round(num(ang?.y)) }));
  }
  if (RESOURCE_TYPES.has(type)) resourceStats(s, deep);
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
  const fa = actions[0] ? (first(actions[0], /SWeaponActionFire(Single|Rapid|Burst|Charge)Params/) || actions[0]) : null;
  const heat = num(fa?.heatPerShot);
  if (heat) s.heatPerShot = round(heat, 3);
  const hp = wc?.connectionParams?.simplifiedHeatParams;
  if (hp) Object.assign(s, clean({ overheatTemperature: round(num(hp.overheatTemperature)), coolingPerSecond: round(num(hp.coolingPerSecond)), overheatFixTime: round(num(hp.overheatFixTime)) }));
  const sp = first(fa || {}, /^SProjectileLauncher$/)?.spreadParams;
  if (sp && (num(sp.min) || num(sp.max))) { s.spreadMin = round(num(sp.min), 3); s.spreadMax = round(num(sp.max), 3); }
  // Energiewaffen: Ladungen aus dem Kapazitor statt Magazin
  const rg = wc?.weaponRegenConsumerParams;
  if (rg) Object.assign(s, clean({ ammoLoad: round(num(rg.maxAmmoLoad)), regenPerSec: round(num(rg.maxRegenPerSec)), regenCooldown: round(num(rg.regenerationCooldown)) }));
  // Weitere Feuermodi; der erste ist der Standard und steht oben
  if (actions.length > 1) {
    const perShot = s.damage ? Object.values(s.damage).reduce((a, b) => a + b, 0) : 0;
    const modes = actions.slice(1).map((a) => {
      const inner = first(a, /SWeaponActionFire(Single|Rapid|Burst|Charge)Params/) || a;
      const rate = num(findKey(inner, 'fireRate'));
      const lp = first(inner, /^SProjectileLauncher$/);
      const mult = (num(lp?.pelletCount) || 1) * (num(lp?.damageMultiplier) ?? 1);
      // Laden verändert den Schaden je Schuss — dort keine DPS behaupten
      const charged = /Charge/.test(a.__type) || /Charge/.test(inner.__type);
      return clean({ name: a.name || inner.name || null, fireRate: round(rate), dps: !charged && rate && perShot ? round(perShot * mult * rate / 60) : null });
    }).filter((m) => m.name || m.fireRate);
    if (modes.length) s.modes = modes;
  }
}

function weaponStats(s, deep, direct) {
  const wc = first(deep, /SCItemWeaponComponentParams/);
  // Feuerrate (rpm) aus der ersten Fire-Action
  const fa = first(deep, /SWeaponActionFire(Single|Rapid|Burst|Charge)Params/) || first(deep, /SWeaponActionFireParams/);
  const rof = num(findKey(fa || wc || {}, 'fireRate'));
  if (rof) s.fireRate = round(rof);
  // Schaden + Magazingröße
  const ac = first(deep, /SAmmoContainerComponentParams/);
  if (direct) {
    const dmg = ammoDamageFromRef(ac?.ammoParamsRecord?.__ref);
    if (dmg) s.damage = dmg;
    const mag = num(ac?.maxAmmoCount); if (mag) s.magazine = round(mag);
  } else {
    const m = magazineAmmoRef(deep);
    if (m) { const dmg = ammoDamageFromRef(m.ref); if (dmg) s.damage = dmg; if (m.magSize) s.magazine = round(m.magSize); }
  }
  // DPS = Gesamtschaden/Schuss × Schuss pro Sekunde (Standard-Vergleichswert, abgeleitet)
  if (s.damage && s.fireRate) {
    const perShot = Object.values(s.damage).reduce((a, b) => a + b, 0);
    if (perShot > 0) s.dps = round(perShot * s.fireRate / 60);
  }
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
const PLACEHOLDER_NAME = /PLACEHOLDER|<=|=>/;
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
      if (!ALLOW.has(jAtt.Type)) junkIdentityCandidates.push({ r, f, att: jAtt, nameEn: n, neben: true });
    }
    continue;
  }
  scanned++;
  let shallow; try { shallow = db.readRecord(r, { maxDepth: 4, typed: true }); } catch { continue; }
  const att = (first(shallow, /SAttachableComponentParams/) || {}).AttachDef;
  if (!att || !att.Type) { noAttach++; continue; }
  const nameEn = locEn(att.Localization?.Name);
  if (!ALLOW.has(att.Type)) {
    notAllowed++;
    if (nameEn && !PLACEHOLDER_NAME.test(nameEn)) identityCandidates.push({ r, f, att, nameEn });
    continue;
  }
  if (!nameEn) { noName++; continue; }
  // Serien-Flugcontroller der Schiffe: kein Item, siehe TYPE_CAT.FlightController
  if (att.Type === 'FlightController' && !FLIGHT_BLADE.test(nameEn)) { stockController++; continue; }
  // Tags hängen am Record-Wurzelknoten, sind also schon im flachen Read dabei.
  candidates.push({ r, f, att, nameEn, tagPaths: TAGS.pathsOf(shallow.tags) });
}
if (DEBUG) console.log(`Pass1: ${candidates.length} Kandidaten (scanned ${scanned}, noAttach ${noAttach}, notAllowed ${notAllowed} davon benannt ${identityCandidates.length}, noName ${noName}, Serien-Flugcontroller ${stockController}, junk ${junk} davon Ersatz-Identitaet ${junkIdentityCandidates.length}) · ${Date.now() - t0}ms`);

// =========================================================
//  Pass 2: Deep-Read + Stats
// =========================================================
const NEED_DEEP = new Set(['WeaponPersonal', 'WeaponMining', 'WeaponGun', 'Turret', 'WeaponDefensive', 'MissileLauncher', 'Missile', 'Bomb', 'FuelTank', 'QuantumFuelTank', 'ExternalFuelTank', 'EMP', 'QuantumInterdictionGenerator', 'Radar', 'FlightController', ...RESOURCE_TYPES]);
const built = [];
for (const c of candidates) {
  const { r, f, att, nameEn, tagPaths } = c;
  const depth = NEED_DEEP.has(att.Type) ? 14 : 8;
  let deep; try { deep = db.readRecord(r, { maxDepth: depth, typed: true }); } catch { deep = null; }
  const catFn = TYPE_CAT[att.Type];
  const category = (typeof catFn === 'function' ? catFn(att.SubType) : catFn) || 'Other';
  const man = manufacturer(att.Manufacturer);
  const volMicro = num(findKey(att, 'inventoryOccupancyVolume') && att.inventoryOccupancyVolume?.microSCU);
  const stats = deep ? extractStats(att.Type, deep) : {};
  const descRaw = cleanDesc(locEn(att.Localization?.Description));
  const itemClass = classFrom(descRaw);
  const kopf = man?.code ? kopfHersteller(descRaw) : null;
  if (kopf) {
    const m = herstellerKopf.get(man.code) ?? new Map();
    m.set(kopf, (m.get(kopf) || 0) + 1);
    herstellerKopf.set(man.code, m);
  }
  // Rüstung: Temp/Strahlung stehen nur im Beschreibungskopf (kein Struct-Feld)
  if (/^Char_Armor_/.test(att.Type) || att.Type === 'Armor' || att.Type === 'Suit') Object.assign(stats, armorEnv(descRaw));
  // Food/Drink: Nährwert + Effekte ebenfalls nur im Beschreibungskopf
  if (att.Type === 'Food' || att.Type === 'Drink' || att.Type === 'Bottle' || att.Type === 'FPS_Consumable') Object.assign(stats, foodInfo(descRaw));
  built.push({
    id: r.id,
    name: nameEn,
    nameDe: locDe(att.Localization?.Name) || null,
    desc: stripHeader(descRaw),
    descDe: stripHeader(cleanDesc(locDe(att.Localization?.Description))),
    category,
    gameType: att.Type,
    subType: att.SubType && att.SubType !== 'UNDEFINED' ? att.SubType : null,
    size: num(att.Size),
    grade: gradeLetter(num(att.Grade)),
    class: itemClass,
    manufacturer: man?.name || null,
    manufacturerCode: man?.code || null,
    volumeScu: volMicro ? round(volMicro / 1e6, 4) : null,
    stats: Object.keys(stats).length ? stats : null,
    file: basename(f),
    ...facetsFrom(tagPaths),
    // nur für die Set-Auflösung unten, wird vor dem Schreiben entfernt
    _tags: tagPaths,
  });
}
if (DEBUG) console.log(`Pass2: ${built.length} gebaut · ${Date.now() - t0}ms`);

// ---- Hersteller mit fremdem Namensschluessel richtigstellen (siehe manCache) ----
// Ein fremder Schluessel allein ist kein Fehler: viele Hersteller fuehren
// mehrere Codes mit demselben Namen (ORIG -> „Origin“, GAMA_2026 -> GAMA,
// RSI_2025 -> RSI, GRIN_Weapons -> GRIN, XIAN -> XNAA „Aopoa“). Richtig-
// gestellt wird nur, wo die eigenen Item-Texte dem Spielnamen klar
// widersprechen: mindestens drei Kopfzeilen mit demselben anderen Namen, und
// die machen mindestens zwei Drittel aller Kopfzeilen des Kuerzels aus. Zwei
// gleiche Texte (auch 2 von 3) reichen nicht: bei XIAN nennen zwei Texte
// Torral Aggregate, und das Kuerzel ist trotzdem Aopoa. Lieber eine Luecke
// als ein falscher Hersteller (Gross-/Kleinschreibung zusammengefasst; reine
// Schreibweise wie „Curelife“/„CureLife“ aendert nichts). Ein einzelner
// abweichender Text (der Firestorm-Werfer „Jericho XL“ traegt den Text des
// Hurston-Werfers) kippt das nicht. Ohne solche Texte bleibt der Spielname.
// Gemessen CL 13220821: FSKI 14/15 Firestorm Kinetics, MXOX 7/7 MaxOx, PRAR
// 3/3 Preacher Armaments, ASD 3/3 Associated Science & Development (im Spiel
// der Platzhalter „PH Associated Science and Development“). XIAN hat nur zwei
// Texte (beide Torral Aggregate, die uebrigen XIAN-Teile sind keine) und
// bleibt „Aopoa“. Neue Faelle meldet verify:geschwister als WARNUNG.
const herstellerKorrektur = new Map(); // code -> richtiger Name
const herstellerKorrekturen = [];
for (const [code, f] of fremdeHersteller) {
  const kopf = herstellerKopf.get(code) ?? new Map();
  const gruppen = new Map();
  let alle = 0;
  for (const [n, k] of kopf) {
    alle += k;
    const g = gruppen.get(n.toLowerCase()) ?? { n: 0, schreib: new Map() };
    g.n += k;
    g.schreib.set(n, (g.schreib.get(n) || 0) + k);
    gruppen.set(n.toLowerCase(), g);
  }
  const top = [...gruppen.entries()].sort((a, b) => b[1].n - a[1].n)[0];
  if (!top || top[1].n < 3 || top[1].n * 3 < alle * 2 || top[0] === String(f.spielName || '').toLowerCase()) {
    if (DEBUG) console.log(`Hersteller ${code}: Schluessel ${f.schluessel}, bleibt „${f.spielName}“ (Kopfzeilen ${top ? top[1].n : 0}/${alle})`);
    continue;
  }
  const name = [...top[1].schreib].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
  herstellerKorrektur.set(code, name);
  herstellerKorrekturen.push({ code, spielName: f.spielName, schluessel: f.schluessel, name, quelle: `Item-Texte ${top[1].n}/${alle}` });
}
const herstellerName = (code, name) => (code && herstellerKorrektur.has(code) ? herstellerKorrektur.get(code) : name);
for (const it of built) if (it.manufacturerCode) it.manufacturer = herstellerName(it.manufacturerCode, it.manufacturer);
for (const k of herstellerKorrekturen) console.log(`Hersteller ${k.code}: im Spiel „${k.spielName}“ (${k.schluessel}) -> „${k.name}“ (${k.quelle})`);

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
// Wertabweichungen INNERHALB einer Ausfuehrung (NPC-, Turm-, Arena-Fassung)
// werden gezaehlt (`counts.wertAbweichend`), aber nicht getrennt.
const JUNK_FILE = /_pob_|_hologram|_generic/i;
// Die Werte-Erweiterung (Flugbahn, Hitze, Strom, Signaturen …) zählt hier nicht mit:
// sie würde sonst bei Gleichstand einen anderen Repräsentanten wählen (GVSR Repeater
// sprang so auf einen Record mit 120 SCU Volumen).
const DETAIL_KEYS = new Set(['speed', 'lifetime', 'range', 'heatPerShot', 'overheatTemperature', 'coolingPerSecond', 'overheatFixTime', 'spreadMin', 'spreadMax', 'ammoLoad', 'regenPerSec', 'regenCooldown', 'modes', 'powerDraw', 'em', 'ir', 'lockRange', 'lockRangeMin', 'lockTime', 'lockAngle', 'absorb', 'spoolTime']);
// `lifetime` führten Raketen schon vorher, `resist` die Rüstungen — dort zählen sie weiter.
const isDetail = (k, it) => (k === 'lifetime' ? it.gameType === 'WeaponGun' : k === 'resist' ? it.gameType === 'Shield' : DETAIL_KEYS.has(k));
const scoreKeys = (it) => (it.stats ? Object.keys(it.stats).filter((k) => !isDetail(k, it)).length : 0);
const score = (it) => scoreKeys(it) * 10 + (it.manufacturer ? 2 : 0) + (it.desc ? 1 : 0) - (JUNK_FILE.test(it.file) ? 5 : 0);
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
let variantNames = 0, gleicheGroesse = 0, wertAbweichend = 0, aliasIds = 0, draussenIds = 0;
const collapsed = [];
for (const e of byName.values()) {
  if (!e.ausf) continue;
  const { best, ausf, draussen } = e;
  geschwisterNachweis.push({
    name: best.name,
    recs: e.all.map((x) => [x.id, x.file, x.category, x.size ?? null, x.grade ?? null, x.class ?? null, x.manufacturerCode ?? null, x.manufacturer ?? null, schadensarten(x.stats), score(x), istRequisite(x) ? 1 : 0]),
  });
  draussenIds += draussen.length;
  for (const a of ausf) {
    const werte = new Set(a.recs.filter((x) => !istRequisite(x)).map((x) => JSON.stringify(x.stats ?? null)));
    if (werte.size > 1) wertAbweichend++;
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
        stats: v.stats ?? null,
        guidAliases: aliases.length ? aliases : null,
      });
    });
  // Variantenabhängig ist nicht nur die Größe: die S3-Revenant ist eine Anvil
  // mit 1054 DPS, die S4 eine Apocalypse Arms mit 1266. Diese Felder oben stehen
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
if (wertAbweichend)
  console.log(`${wertAbweichend} Ausfuehrungen haben Records mit abweichenden Werten (Sonderfassungen fuer NPC, Tuerme, Arena) — gezeigt wird das Grundteil.`);

// =========================================================
//  Rüstungs-Sets (Dreier-Kette, siehe lib/armor-sets.mjs)
// =========================================================
// Bewusst NACH dem Dedupe: die Set-Seite zeigt genau die Teile, die der Finder
// auch führt. Farbvarianten haben eigene Anzeigenamen und überleben den Dedupe.
const armorParts = items
  .filter((i) => /^Char_Armor_/.test(i.gameType) && !/PLACEHOLDER|<=/.test(i.name))
  .map((i) => ({ key: i.id, name: i.name, gameType: i.gameType, file: i.file.replace(/\.xml$/i, ''), tagPaths: i._tags || [], manufacturer: i.manufacturer }));
const { sets, setIdByKey, conflicts, stats: setStats } = resolveArmorSets(armorParts, SHORT_SETS);
for (const it of items) {
  const sid = setIdByKey.get(it.id);
  if (sid) it.setId = sid;
  delete it._tags;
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
  const man = manufacturer(c.att.Manufacturer);
  const volMicro = num(findKey(c.att, 'inventoryOccupancyVolume') && c.att.inventoryOccupancyVolume?.microSCU);
  const descRaw = cleanDesc(locEn(c.att.Localization?.Description));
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
    manufacturer: herstellerName(man?.code, man?.name) || null,
    manufacturerCode: man?.code || null,
    volumeScu: volMicro ? round(volMicro / 1e6, 4) : null,
    file: basename(c.f),
    nebenDatei: c.neben || null,
  });
  const rang = (x) => (x.nebenDatei ? 0 : 4) + (x.manufacturer ? 2 : 0) + (x.desc ? 1 : 0);
  const e = identityByName.get(k);
  if (!e || rang(it) > rang(e) || (rang(it) === rang(e) && it.id < e.id)) identityByName.set(k, it);
}
const identity = [...identityByName.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'));
// Namen, die NUR in Neben-Dateien stehen (weder Item noch Identitaet)
const junkOnlyNames = [...junkNames].filter((k) => !byName.has(k) && !identityByName.has(k)).sort();
const identityByType = {};
for (const it of identity) identityByType[it.gameType] = (identityByType[it.gameType] || 0) + 1;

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
    // Ausfuehrung. `wertAbweichend`: Ausfuehrungen mit Sonderfassungen
    // anderer Werte (gezeigt wird das Grundteil).
    variantNames,
    gleicheGroesse,
    collapsedNames: collapsed.length,
    aliasIds,
    draussen: draussenIds,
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
  },
  // Namen mit mehreren Records EINES Gegenstands (Protokoll, liest niemand)
  collapsed,
  // Hersteller, deren Satz im Spiel den Namen eines anderen traegt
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
};
writeFileSync(OUT, JSON.stringify(payload));
console.log(`OK: ${OUT}`);
// Nachweis fuer verify:geschwister (eingecheckt; Schiene A hat keine Spieldaten)
writeFileSync(GESCHWISTER_NACHWEIS, JSON.stringify({
  generator: 'scripts/datamine-items.mjs',
  patch: patchLabel,
  felder: ['guid', 'datei', 'kategorie', 'groesse', 'grade', 'klasse', 'herstellerCode', 'hersteller', 'schaden', 'score', 'requisite'],
  herstellerKorrekturen,
  gruppen: geschwisterNachweis,
}, null, 0).replace(/\{"name"/g, '\n{"name"') + '\n');
console.log(`Nachweis: ${geschwisterNachweis.length} Namensgruppen -> ${GESCHWISTER_NACHWEIS}`);
console.log(JSON.stringify(payload.counts, null, 1));
console.log(`Fertig in ${Date.now() - t0}ms`);
