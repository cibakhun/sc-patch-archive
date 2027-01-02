// build-universal-db.mjs — baut assets/universal-items.json für den Universal Item Finder.
//
// Grundsatz: KEINE erfundenen Werte. Jeder Preis und jeder Fundort stammt aus einer
// benannten Quelle; Items ohne bekannte Bezugsquelle werden ehrlich als Katalog-
// Eintrag (obtain: []) ausgewiesen statt mit Fantasie-Shops/-Preisen befüllt.
// (Ersetzt den alten Python-Vorgaenger build_universal_db.py aus dem separaten
// Datamining-Werkzeug, das Preise/Orte per MD5-Hash fabrizierte — Shop-Preise
// sind seit ~3.20 serverseitig und NICHT in Data.p4k.)
//
// Quellen:
//   1) src/data/item-prices.json       — UEX-Kaufpreise + Kauforte (fetch-uex-item-
//      prices.mjs); dieselben Daten, die starcitizen.tools auf Item-Seiten zeigt.
//      Hat für ein Item Vorrang vor dem älteren Shop-Snapshot (2).
//   2) assets/dismantling-items.json   — kuratierter Shop-Snapshot (Name, Kategorie,
//      Kaufpreis, Kaufort, Zerlege-Rezept); Fallback, wenn UEX ein Item nicht führt.
//   3) src/data/loot-items.json        — eigene Loot-Recherche (Fundorte + Guide-Text).
//   4) src/data/vehicles.json + src/data/vehicle-prices.json — Schiffe/Fahrzeuge,
//      Kaufpreise von UEX Corp (uexcorp.space).
//   5) global.ini (aus der lokalen Data.p4k oder --global-ini, Pflicht) — echte
//      Anzeigenamen aller item_Name*-Klassen als Katalog-Einträge ohne Handelsdaten.
//   6) src/data/ship-klassen.json + ship-loadouts.json (datamine:loadouts) — auf
//      welchen Schiffen ein Item ab Werk sitzt (`werk`, alte Namen `werkAls`;
//      Regel in scripts/lib/ab-werk.mjs).
//
// Aufruf:
//   node scripts/build-universal-db.mjs [--global-ini <pfad>] [--allow-shrink]
//   Vorgabequelle fuer die global.ini ist die lokale Data.p4k (SC_P4K, wie
//   datamine-items.mjs/datamine-crafting.mjs); --global-ini bleibt als
//   ausdruecklicher Vorrang bestehen. Fehlt die Data.p4k, ist ein angegebener
//   --global-ini-Pfad nicht vorhanden oder AELTER als assets/items-gamefiles.json,
//   oder fehlt items-gamefiles.json selbst: lauter Abbruch (Exit 2), OHNE
//   assets/universal-items.json anzufassen. Ein stilles "Katalog-Teil
//   uebersprungen" gibt es nicht mehr — genau diese Warnung wurde in der
//   Vergangenheit ueberlesen und hat den Katalog um belegte 834 Items
//   verkleinert, 319 davon ohne Bezugsquellen (D-13, D-14). Ein zweiter
//   Riegel bricht zusaetzlich ab, wenn der neue Katalog gegenueber dem
//   vorhandenen um mehr als 5 % schrumpft; --allow-shrink erzwingt den Lauf
//   trotzdem (etwa falls CIG wirklich Items entfernt hat).
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openP4k, DEFAULT_P4K, clientKennung } from './lib/p4k.mjs';
import { ohneDoppelteZeilen } from './lib/hersteller-zeilen.mjs';
import { katalogName } from './lib/item-namen-aliase.mjs';
import { kategorieFuer, WAFFENWORT } from './lib/kategorie-ordnung.mjs';
import { lackHersteller } from './lib/hersteller-ordnung.mjs';
import { abWerkIndex, werkNachName, klasseAusSchluessel, werkAlsAlterName } from './lib/ab-werk.mjs';
import { ladenZuordnung } from './lib/laden-art.mjs';
import { istNamensrest } from './lib/katalog-namensreste.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const OUT = resolve(ROOT, 'assets', 'universal-items.json');

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

// Hausform des lauten Abbruchs (vgl. audit-site.mjs): console.error +
// process.exit(2), ohne vorherigen Schreibvorgang.
function abort(msg) {
  console.error(msg);
  process.exit(2);
}

const argIx = process.argv.indexOf('--global-ini');
const explicitIni = argIx >= 0 ? resolve(process.argv[argIx + 1]) : null;
const ALLOW_SHRINK = process.argv.includes('--allow-shrink');

// items-gamefiles.json ist Pflicht: ohne sie fehlen Kategorie/Size/Grade/
// Hersteller/Stats fuer den gesamten Katalog systematisch. Die Datei ist
// gitignored und entsteht bei 'npm run datamine:items' (braucht die lokale
// Data.p4k). Der fruehere stille Zweig "ÜBERSPRUNGEN (items-gamefiles.json
// nicht gefunden)" entfaellt damit (D-14).
const gameDbPath = resolve(ROOT, 'assets', 'items-gamefiles.json');
if (!existsSync(gameDbPath)) {
  abort(`ABBRUCH: ${gameDbPath} fehlt. Diese Datei entsteht bei 'npm run datamine:items' (braucht die lokale Data.p4k, SC_P4K) und ist gitignored. Ohne sie waere der Katalog systematisch unvollstaendig — kein stilles Weiterlaufen mehr.`);
}

// global.ini: Vorgabequelle ist die lokale Data.p4k; --global-ini bleibt ein
// ausdruecklicher Vorrang. Beide Faelle brechen bei Problemen laut ab statt
// mit einer Warnung weiterzulaufen.
let GLOBAL_INI_TEXT;
let catalogSourceLabel;
// Patch-Kennung fuer den Katalogkopf (D-04). Schreibweise richtet sich nach
// assets/mining-db.json `game_version` (`4.9.0-live.12344265`, siehe
// scripts/build-mining-db.mjs Z. 43) — dieselbe Form, dieselbe Wortwahl, kein
// zweites Vokabular fuer denselben Spielstand. Best effort: bleibt null, wenn
// die p4k nicht geoeffnet wird (--global-ini-Pfad) oder build_manifest.id
// fehlt/unlesbar ist.
let gameVersion = null;
if (explicitIni) {
  if (!existsSync(explicitIni)) {
    abort(`ABBRUCH: --global-ini zeigt auf eine nicht vorhandene Datei: ${explicitIni}`);
  }
  const iniAge = statSync(explicitIni).mtimeMs;
  const gameAge = statSync(gameDbPath).mtimeMs;
  if (iniAge < gameAge) {
    abort(
      `ABBRUCH: --global-ini ist aelter als ${gameDbPath} — vermutlich ein veralteter Datenstand.\n` +
      `  global.ini:            ${new Date(iniAge).toISOString()}\n` +
      `  items-gamefiles.json:  ${new Date(gameAge).toISOString()}\n` +
      `Frische Extraktion liefern oder --global-ini weglassen (dann liest das Skript direkt aus der lokalen Data.p4k).`
    );
  }
  GLOBAL_INI_TEXT = readFileSync(explicitIni, 'utf8');
  // Nur die ART der Quelle, NIE ihr Pfad: das Feld wird in
  // assets/universal-items.json (7 MB, oeffentlich) ausgeliefert, und ein
  // absoluter Pfad verraet das Verzeichnislayout des Entwicklungsrechners.
  // Der Pfad steht weiterhin im Lauf-Protokoll auf der Konsole.
  catalogSourceLabel = 'uebergebener global.ini-Auszug (--global-ini)';
} else {
  let p4k;
  try {
    p4k = openP4k(DEFAULT_P4K);
  } catch (err) {
    abort(`ABBRUCH: lokale Data.p4k nicht erreichbar (erwarteter Pfad: ${DEFAULT_P4K}). SC_P4K setzen oder --global-ini <pfad> angeben.\n${err.message}`);
  }
  GLOBAL_INI_TEXT = p4k.read(/Localization[\\/]english[\\/]global\.ini$/i).toString('utf8');
  // Patch-Kennung aus der Build-Manifest-Datei neben dem p4k (best effort),
  // solange die p4k ohnehin schon offen ist — kein zweiter Pfad-Aufbau.
  gameVersion = clientKennung(p4k.path);
  p4k.close();
  catalogSourceLabel = 'der lokalen Data.p4k';  // ohne Pfad — siehe Kommentar oben
}

// --- Platzhalter-Filter: Wortgrenzen, damit „Testudo“/„Contest“ NICHT rausfliegen;
//     „(PH) …“ / „PH - …“ / nacktes „PH“ ist die CIG-Konvention für unfertige Einträge ---
const PLACEHOLDER = /placeholder|<=|=>|\btbd\b|\bunknown\b|\bmissing\b|\btest\b|\bdebug\b|\btemp\b|^\(?ph\)?\s*[-–]?\s|^\(?ph\)?$/i;
const isPlaceholder = (name) => !name || PLACEHOLDER.test(name) || name.startsWith('@');

// --- Kategorie-Ableitung (nur fürs Einsortieren; konservativ, sonst „Other“) ---
const CAT_RULES = [
  [/\b(helmet|undersuit|armor|armour|backpack|torso|visor|balaclava|mask)\b/i, 'Armour'],
  [/\b(jacket|pants|shirt|t-shirt|shoes|sneakers?|boots?|hat|cap|beanie|glasses|sunglasses|vest|slacks|skirt|dress|sweater|hoodie|jumpsuit|flightsuit|gloves?)\b/i, 'Clothing'],
  [/\b(magazine|scope|sight|suppressor|compensator|barrel|underbarrel|foregrip)\b/i, 'Attachment'],
  [/\b(ammo|ammunition)\b/i, 'Ammo'],
  // Keine Regel fuer „Weapons“ (03.12.2026): ob etwas eine Waffe ist und
  // welche Art, sagt nur der Waffen-Record des Spiels (scripts/lib/waffen-
  // klasse.mjs). Die Namensregel hatte 138 Eintraege ohne Record zu Waffen
  // gemacht, darunter „Vanduul Blade Cooler“ (wegen „Blade“) und „Pistol Ammo
  // Box“. Ein Waffenwort ohne Record bleibt „Other“ (WAFFENWORT in
  // scripts/lib/kategorie-ordnung.mjs), nach Aufsatz und Munition, vor den
  // Schiffsteilen.
  [WAFFENWORT, 'Other'],
  [/\b(cooler|power ?plant|quantum (drive|enforcement)|shield generator|radar|mining (laser|head|module)|tractor beam|salvage|thruster|missile|torpedo|turret|gimbal|fuel (tank|intake|pod)|nozzle|scanner module)\b/i, 'Vehiclegear'],
  [/\b(medpen|med-?gun|multi-?tool|gadget|cutter|beacon|flare|batter(y|ies)|oxypen|cruz|burrito|sandwich|coffee|water|whiskey|vodka|beer|snack|food|drink|bottle|flask)\b/i, 'Utility'],
];
function inferCategory(name) {
  for (const [re, cat] of CAT_RULES) if (re.test(name)) return cat;
  return 'Other';
}

// --- deterministische, lesbare IDs ---
const usedIds = new Set();
function slugId(name) {
  let base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';
  let id = base, n = 2;
  while (usedIds.has(id)) id = `${base}-${n++}`;
  usedIds.add(id);
  return id;
}

// =========================================================
//  Quellen einlesen und per Name (case-insensitiv) mergen
// =========================================================
// Warum hier der Name und kein Schluessel (Stand 07.08.2026):
// dieser Merge fuehrt VERSCHIEDENE Quellen auf denselben Eintrag zusammen —
// Spieldaten, UEX-Preise, Loot-Listen, Fahrzeugdaten, global.ini-Katalog. Nur
// die Spieldaten haben eine Record-Id; UEX und die Loot-Quellen kennen
// ausschliesslich Anzeigenamen (serverseitig, nicht in der p4k). Ein
// guid-Join waere hier also gar nicht durchfuehrbar.
//
// ⚠ Wer nach dem Ort sucht, an dem gleichnamige Items zusammenfallen: der ist
// NICHT hier, sondern eine Stufe frueher in `scripts/datamine-items.mjs`
// (Dedupe ueber `byName`, Regel in scripts/lib/item-ausfuehrung.mjs). Seit
// dem 29.11.2026 geht dort keine Record-Id mehr verloren: verschiedene
// Gegenstaende gleichen Namens stehen je als Ausfuehrung in `variants`,
// Mehrfach-Records eines Gegenstands als `guidAliases`. Diese Datei sieht nur
// noch das Ergebnis und kann es nicht rueckgaengig machen.
const byName = new Map(); // key: name.toLowerCase()
// Alte oder abweichende Namen einer Quelle landen beim Namen im Spiel
// (scripts/lib/item-namen-aliase.mjs, IA C8 24.11.2026). Ohne das entstanden
// zwei Seiten fuer ein Item: Preise und Fundorte auf der einen, Spielwerte auf
// der anderen.
function entry(name) {
  const ziel = katalogName(name);
  const k = ziel.toLowerCase();
  if (!byName.has(k)) {
    byName.set(k, {
      name: ziel, category: null, catSource: 99,
      obtain: [],      // loot- + vehicle-Zeilen
      shopUex: [],     // Shop-Zeilen aus UEX (Vorrang)
      shopSnap: [],    // Shop-Zeilen aus dem Dismantling-Snapshot (Fallback)
      guide: null,
    });
  }
  return byName.get(k);
}
// catSource: kleiner = vertrauenswürdiger (-1 DataCore/Spieldateien, 0 Shop-Snapshot,
// 1 UEX/Vehicle, 2 Inferenz)
function setCategory(e, cat, rank) {
  if (cat && rank < e.catSource) { e.category = cat; e.catSource = rank; }
}

// 0) DataCore-Items (Spieldateien, scripts/datamine-items.mjs) — Identitäts-Basis:
//    echte Kategorie (spiel-eigene Taxonomie statt Namens-Regex) + Size/Grade/Hersteller/
//    Volumen + typ-spezifische Stats. Höchste Kategorie-Priorität (rank -1). Preise/Orte
//    kommen weiter aus UEX (serverseitig, nicht in der p4k) und werden per Name gejoint.
//    Existenz von gameDbPath ist oben bereits Pflicht-geprueft (lauter Abbruch sonst).
let gameRows = 0, gameStats = 0, gameSets = [];
// Identitaet benannter Spiel-Items ohne ausgewertete Werte und die Namen, die
// das Spiel nur in Neben-Dateien fuehrt (datamine-items.mjs, IA C8). Fehlen
// beide (Spieldaten aelter als der 26.11.2026), bleibt der Schritt unten aus —
// sonst hielte er jeden Namen ohne Werte fuer „gibt es im Spiel nicht".
let gameIdentity = null, gameJunkNames = null;
// Herstellerverzeichnis des Datenlaufs (ein Name je Record, 29.11.2026)
let gameHersteller = null;
// Namen aus der global.ini, die das Spiel nur als Etikett eines anderen
// Records fuehrt (Kurzform, alter Name, Serien-Flugcontroller; datamine-items.mjs)
let gameEtiketten = null;
{
  const gameDb = readJson(gameDbPath);
  gameSets = gameDb.sets || [];
  if (Array.isArray(gameDb.hersteller)) gameHersteller = gameDb.hersteller;
  if (Array.isArray(gameDb.etiketten)) gameEtiketten = new Map(gameDb.etiketten.map((x) => [x.name.toLowerCase().trim(), x]));
  if (Array.isArray(gameDb.identity) && Array.isArray(gameDb.junkOnlyNames)) {
    gameIdentity = gameDb.identity;
    gameJunkNames = new Set(gameDb.junkOnlyNames);
  }
  for (const g of gameDb.items) {
    if (isPlaceholder(g.name)) continue;
    const e = entry(g.name);
    setCategory(e, g.category, -1);
    const gm = {};
    // Tag-Facetten (weight/rarity/part/color/setId/lootable) reisen im selben Block
    // wie die Stats — die UI liest alles unter `item.game`.
    // `sizes`/`variants` stehen nur an Namen, hinter denen mehrere Spiel-
    // Gegenstaende stecken („Revenant Gatling“ als S3/S4/S6, „Jericho XL“ von
    // Hurston und Firestorm). Jede Ausfuehrung traegt dort eigene Record-Id
    // (`guid`), Record-Klasse (`cls`), Hersteller, Werte und `guidAliases`;
    // oben bleiben nur die gemeinsamen Angaben. `guidAliases` am Eintrag sind
    // die Record-Ids weiterer Records DESSELBEN Gegenstands (Sonderfassungen,
    // Starter-Pakete). Wer ueber eine dieser Ids sucht, meint ihn.
    for (const k of ['gameType', 'subType', 'size', 'sizes', 'variants', 'guidAliases', 'grade', 'class', 'manufacturer', 'manufacturerCode', 'volumeScu', 'stats', 'nameDe', 'desc', 'descDe',
      'weight', 'part', 'rarity', 'archetype', 'specialization', 'color', 'lootable', 'lootReason', 'setId']) {
      if (g[k] != null) gm[k] = g[k];
    }
    gm.guid = g.id;
    // Eine Feuerrate je Waffe (UX-Audit D3): Kopfzeilen der Beschreibung, die
    // eine gemessene Kennzahl doppeln, fallen weg (scripts/lib/hersteller-zeilen.mjs).
    for (const f of ['desc', 'descDe']) if (gm[f]) gm[f] = ohneDoppelteZeilen(gm[f], gm);
    e.game = gm;
    gameRows++;
    if (g.stats) gameStats++;
  }
}

// 1) UEX-Kaufpreise (wie auf starcitizen.tools angezeigt)
const uexDb = readJson(resolve(ROOT, 'src', 'data', 'item-prices.json'));
let uexRows = 0;
for (const info of Object.values(uexDb.items)) {
  if (isPlaceholder(info.name)) continue;
  const e = entry(info.name);
  setCategory(e, info.category, 1);
  for (const r of info.rows) {
    // _kat: Kategorie der Preisquelle, fuer die Zuordnung unten (laden-art.mjs); wird vor dem Schreiben entfernt
    e.shopUex.push({ kind: 'shop', loc: r.loc, price: r.price, _kat: info.category });
    uexRows++;
  }
}

// 2) Shop-Snapshot (dismantling-items) — Fallback für Items ohne UEX-Preis
const shopItems = readJson(resolve(ROOT, 'assets', 'dismantling-items.json'));
let snapRows = 0;
for (const it of shopItems) {
  if (isPlaceholder(it.name)) continue;
  const e = entry(it.name);
  setCategory(e, it.category, 0);
  if (it.purchaseLocation && Number(it.purchasePrice_aUEC) > 0) {
    // src markiert die Herkunft: die Seiten nennen fuer diese Zeilen nicht UEX,
    // sondern den eigenen Shop-Schnappschuss (Datenstand, verify:patch-angaben [6]).
    e.shopSnap.push({ kind: 'shop', loc: it.purchaseLocation, price: Number(it.purchasePrice_aUEC), src: 'schnappschuss' });
    snapRows++;
  }
}

// 3) Loot-Recherche
const lootDb = readJson(resolve(ROOT, 'src', 'data', 'loot-items.json'));
let lootRows = 0;
for (const [name, info] of Object.entries(lootDb)) {
  if (isPlaceholder(name)) continue;
  const e = entry(name);
  setCategory(e, inferCategory(name), 2);
  // 5.0: Die frueheren Schiffspanzerungsnamen sind Aliasquellen, keine
  // Hangar-Dekoration. Ihre alten Loot-Angaben nicht auf Hull Armor uebertragen.
  if (e.name === 'Hull Armor' && name !== e.name) continue;
  for (const loc of info.locations || []) { e.obtain.push({ kind: 'loot', loc }); lootRows++; }
  if (info.guide && !e.guide) e.guide = info.guide;
}

// 4) Fahrzeuge (Namen) + UEX-Kaufpreise
const vehicles = readJson(resolve(ROOT, 'src', 'data', 'vehicles.json')).vehicles || [];
const vehPrices = readJson(resolve(ROOT, 'src', 'data', 'vehicle-prices.json')).prices || {};
let vehicleRows = 0;
const fahrzeugNamen = new Set();
for (const v of vehicles) {
  if (!v.name || isPlaceholder(v.name)) continue;
  const e = entry(v.name);
  fahrzeugNamen.add(e.name.toLowerCase());
  setCategory(e, 'Vehicle', 1);
  for (const p of vehPrices[v.id]?.buy || []) {
    if (Number(p.price) > 0) { e.obtain.push({ kind: 'vehicle', loc: `${p.shop} - ${p.where}`, price: Number(p.price) }); vehicleRows++; }
  }
}

// 5) Katalog aus global.ini: echte Namen, bewusst OHNE Preis/Ort.
//    item_Name* = Ausrüstungs-Klassen; items_commodities_* = Handelswaren
//    (Erze, Ernte-/Jagd-Güter wie Valakkar Fang, Kopion Horn, Carinite —
//    u. a. die Wikelo-Materialien). Desc-Schlüssel (…desc/…_des) sind Prosa
//    und werden übersprungen, zur Sicherheit zusätzlich per Wert-Länge.
//    GLOBAL_INI_TEXT ist oben bereits Pflicht-geladen (lauter Abbruch sonst).
let catalogAdded = 0, catalogSkipped = 0;
const etikettSkipped = {};
if (!gameEtiketten) console.warn('⚠ items-gamefiles.json ohne etiketten (aelterer Datenlauf) — Kurzformen und alte Namen landen als leere Eintraege im Katalog. npm run datamine:items neu laufen lassen.');
{
  const seen = new Set();
  for (const line of GLOBAL_INI_TEXT.split(/\r?\n/)) {
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    let key = line.slice(0, eq).trim();
    const comma = key.indexOf(',');
    if (comma >= 0) key = key.slice(0, comma);
    // ACHTUNG `…_short`: Diese Schluessel tragen die Kurzform fuer enge
    // UI-Stellen —
    //     item_NameMXOX_NeutronRepeater_S1       = NDB-26 Repeater   <- das Item
    //     item_NameMXOX_NeutronRepeater_S1_short = NDB-26            <- das Etikett
    // — und erzeugen hier leere Doppel-Eintraege („NDB-26" neben „NDB-26
    // Repeater", ohne Kategorie, Fundort oder Preis).
    //
    // Sie hier pauschal zu ueberspringen waere FALSCH und wurde geprueft:
    // 363 der 695 Kurzform-Werte sind vollwertige Item-Namen (u. a. „A03
    // Sniper Rifle" mit 11 Bezugsquellen, „Arclight BY Pistol", diverse
    // Turrets). Ein Filter am Schluessel wirft die mit weg.
    //
    // Die Unterscheidung gelingt erst am fertigen Katalog, wo Kategorie und
    // Bezugsquellen bekannt sind — das erledigt scripts/prune-short-name-stubs.mjs
    // im Anschluss (haengt in `npm run sync:items` dahinter).
    const isItemName = /^item_name/i.test(key);
    const isCommodity = /^items_commodities_/i.test(key) && !/desc$|_des$/i.test(key);
    if (!isItemName && !isCommodity) continue;
    const val = line.slice(eq + 1).trim();
    if (isPlaceholder(val)) { catalogSkipped++; continue; }
    if (isCommodity && (val.length > 60 || val.includes('\\n'))) { catalogSkipped++; continue; }
    const k = katalogName(val).toLowerCase();
    // Klasse aus dem Schluessel: Grundlage fuer alte Namen ab Werk (Schritt 6),
    // auch fuer Eintraege, die eine fruehere Quelle (UEX, Loot) schon angelegt
    // hat — ein alter Name kann dort genauso stehen. NICHT aus `…_short`: dessen
    // Wert ist das Etikett des HEUTIGEN Teils, kein alter Name. Mit der Klasse
    // hinter dem Kurzform-Schluessel stuenden 94 Etiketten als alte Namen da
    // („Panther" -> CF-337 Panther Repeater, „M5A" -> M5A Cannon; gemessen
    // 03.12.2026, Review #534).
    const klasse = isItemName && !/_short$/i.test(key) ? klasseAusSchluessel(key) : null;
    if (seen.has(k)) continue;
    seen.add(k);
    if (byName.has(k)) { // echte Quelle gewinnt
      const alt = byName.get(k);
      if (klasse && !alt.schluesselKlasse) alt.schluesselKlasse = klasse;
      continue;
    }
    // Etikett eines Records, der schon unter seinem Spielnamen im Katalog
    // steht (oder bewusst keiner ist, Serien-Flugcontroller): kein eigener
    // Eintrag (03.12.2026) — AUSSER er sitzt ab Werk auf einem Schiff, auch
    // unter altem Namen (Schritt 6, #534). Deshalb hier vorgemerkt, in der Art
    // seines Records statt nach dem Namen („Arrow Standard Flight Blade" ist
    // ein Flugcontroller, keine Waffe; datamine-items.mjs gibt sie mit); Schritt 6b nimmt die ohne Ab-Werk raus.
    const etikett = gameEtiketten?.get(val.toLowerCase()) ?? gameEtiketten?.get(k);
    const e = entry(val);
    if (etikett) {
      e.etikett = etikett.art;
      const ziel = etikett.item ? byName.get(katalogName(etikett.item).toLowerCase()) : null;
      setCategory(e, etikett.kategorie ?? ziel?.category, -1);
    }
    setCategory(e, isCommodity ? 'Commodity' : inferCategory(val), 2);
    if (klasse) e.schluesselKlasse = klasse;
    if (!etikett) catalogAdded++;
  }
}
console.log(`Katalog-Namen: ${catalogAdded} aufgenommen (Etiketten anderer Records vorgemerkt, Schritt 6b)`);

// =========================================================
//  Dedupe je Item (identische obtain-Zeilen), sortieren, schreiben
// =========================================================
// --- Widerlegte Fundorte entfernen ---------------------------------------
// Die Spieldaten markieren per Tag, ob ein Item ueberhaupt als Loot entstehen
// kann. Ist das ausgeschlossen (`LootGeneration.CannotGenerateAsLoot.*`), sind
// Loot-Zeilen aus der kuratierten Recherche NACHWEISLICH falsch — sie schicken
// Spieler auf Farm-Jagden nach Items, die dort nie fallen (gemessen: 289 Zeilen,
// u. a. „ADP-mk4 Helmet Exec" = Concierge-Belohnung, „Dust Devil … Epoque" = Promo).
// Statt der Falschangabe kommt die echte Bezugsart rein.
const EXCLUSIVE_LABEL = {
  PromotionalItem: 'Promotional item — not obtainable in-game',
  Concierge: 'Concierge reward',
  SubscriberFlair: 'Subscriber flair',
  TwitchDrop: 'Twitch drop',
  ReferralProgram: 'Referral program reward',
  // 5.0: Tag LootGeneration.CannotGenerateAsLoot.Unique (Geodusk Boots, RB-CX4 Prosthetics)
  Unique: 'Unique item',
  'InGameReward.Wikelo': "Wikelo's Emporium reward",
  'InGameReward.GoblinGathering': 'Goblin Gathering event reward',
  'InGameReward.Luminalia': 'Luminalia event reward',
  'InGameReward.CleanAir': 'Clean Air event reward',
  // Nur „InGameReward": Event ODER Mission — „event" behauptete mehr (21.12.2026).
  InGameReward: 'In-game reward',
};
let purgedLootRows = 0, purgedGuides = 0, exclusiveRows = 0;
for (const e of byName.values()) {
  if (e.game?.lootable !== false) continue;
  const before = e.obtain.length;
  e.obtain = e.obtain.filter((o) => o.kind !== 'loot');
  purgedLootRows += before - e.obtain.length;
  if (e.guide) { e.guide = null; purgedGuides++; }
  const reason = e.game.lootReason || null;
  e.obtain.push({
    kind: 'exclusive',
    loc: (reason && EXCLUSIVE_LABEL[reason]) || 'Not obtainable as loot',
    ...(reason ? { reason } : {}),
  });
  exclusiveRows++;
}

const items = [];
let snapFallbackRows = 0;
for (const e of byName.values()) {
  // Shop-Zeilen: UEX hat Vorrang, der ältere Snapshot greift nur ohne UEX-Treffer
  const shopRows = e.shopUex.length ? e.shopUex : e.shopSnap;
  if (!e.shopUex.length) snapFallbackRows += e.shopSnap.length;
  e.obtain = shopRows.concat(e.obtain);

  const seen = new Set();
  e.obtain = e.obtain.filter((o) => {
    const k = `${o.kind}|${o.loc}|${o.price ?? ''}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  // Kaufbares zuerst (billigster zuerst), dann Loot alphabetisch
  e.obtain.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || a.loc.localeCompare(b.loc));
  items.push(e);
}
items.sort((a, b) => a.name.localeCompare(b.name, 'en'));
for (const e of items) e.id = slugId(e.name);

// --- Items mit eigener Seite, aber ohne Spieldaten (IA C8, 26.11.2026) ----
// Eine Seite entsteht schon mit einem Bezugsweg oder einem Fundort-Guide
// (isIndexable in src/lib/items.ts). Fehlen die Spieldaten, fehlte bisher der
// ganze Abschnitt „Technische Daten". Zwei ehrliche Faelle:
//   1. Das Spiel kennt den Namen, wertet aber keine Werte dafuer aus (Moebel,
//      Pflanzen, Pluesch, Tankduesen …): Hersteller, Groesse, Volumen und
//      Beschreibung aus dem Spiel, markiert mit `ohneWerte` — die Seite sagt,
//      dass es dafuer keine Leistungswerte gibt.
//   2. Kein Record im Spiel traegt den Namen: `nichtImSpiel`, die Seite sagt
//      genau das. Ein Name, den das Spiel nur in einer Neben-Datei fuehrt,
//      zaehlt NICHT dazu: Moebel und Co. bekommen die Angaben aus diesem
//      Record (Fall 1, datamine-items nimmt ihn nur als Ersatz), alles
//      andere bleibt ohne Marke und faellt im Tor auf.
// Fahrzeuge sind ausgenommen: ihre Werte stehen auf dem Schiffsblatt.
let identityRows = 0, identityAusNeben = 0;
const notInGame = [], nurNebenDatei = [];
if (gameIdentity) {
  // Erst der exakte Name, dann derselbe Name ohne Satz- und Leerzeichen
  // („Self-Storage" = „Self Storage"): lieber ein Treffer ueber die
  // Schreibweise als ein falsches „gibt es im Spiel nicht".
  const lose = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const nachName = new Map(gameIdentity.map((g) => [katalogName(g.name).toLowerCase(), g]));
  const nachLose = new Map();
  for (const g of gameIdentity) { const k = lose(katalogName(g.name)); if (!nachLose.has(k)) nachLose.set(k, g); }
  const nebenLose = new Set([...gameJunkNames].map(lose));
  for (const e of items) {
    if (e.game || (!e.obtain.length && !e.guide)) continue;
    const k = e.name.toLowerCase();
    if (fahrzeugNamen.has(k)) continue;
    const g = nachName.get(k) ?? nachLose.get(lose(e.name));
    if (g) {
      const gm = {};
      for (const f of ['gameType', 'subType', 'size', 'class', 'manufacturer', 'manufacturerCode', 'volumeScu', 'nameDe', 'desc', 'descDe',
        'rarity', 'lootable', 'lootReason', 'color', 'weight', 'part']) if (g[f] != null) gm[f] = g[f];
      gm.guid = g.id;
      gm.ohneWerte = true;
      for (const f of ['desc', 'descDe']) if (gm[f]) gm[f] = ohneDoppelteZeilen(gm[f], gm);
      e.game = gm;
      identityRows++;
      if (g.nebenDatei) identityAusNeben++;
    } else if (gameJunkNames.has(k) || nebenLose.has(lose(e.name))) {
      nurNebenDatei.push(e.name);
    } else {
      e.nichtImSpiel = true;
      notInGame.push(e.name);
    }
  }
  console.log(`Seiten ohne Spielwerte: ${identityRows} mit Angaben aus dem Spiel (ohneWerte, davon ${identityAusNeben} aus Neben-Dateien), ${notInGame.length} nicht im Spiel, ${nurNebenDatei.length} nur in Neben-Dateien`);
  if (notInGame.length) console.log(`  nicht im Spiel: ${notInGame.join(' | ')}`);
  if (nurNebenDatei.length) console.log(`  ⚠ nur in Neben-Dateien (kein Abschnitt „Technische Daten", verify:bezugswege meldet sie): ${nurNebenDatei.join(' | ')}`);
} else {
  console.warn('⚠ items-gamefiles.json ohne identity/junkOnlyNames (aelterer Datenlauf) — Seiten ohne Spieldaten bleiben ohne Abschnitt „Technische Daten". npm run datamine:items neu laufen lassen.');
}

// --- Laeden nur am passenden Item (scripts/lib/laden-art.mjs, 03.12.2026) ---
// Kaufpreise kommen je Name. Traegt ein Name im Spiel verschiedene Teile
// (RN-7s: Tankduese und Tankarm der Starfarer), gehoeren die Laeden nur zu dem,
// dessen Art zur Kategorie der Preisquelle passt: bei Ausfuehrungen bekommt
// die passende die Marke `laden`, passt keine Art, bleiben die Zeilen weg
// (verify:laden-art nennt sie). Ohne Art im Spiel oder bei unbekannter
// Kategorie bleibt alles, wie es ist — pruefen laesst sich dort nichts.
const ladenZurueck = [], ladenAusf = [];
let ladenGeprueft = 0, ladenUngeprueft = 0;
for (const e of items) {
  const kats = [...new Set(e.obtain.map((o) => o._kat).filter(Boolean))];
  for (const kat of kats) {
    const z = ladenZuordnung(e.name, kat, e.game);
    if (!z.pruefbar) { ladenUngeprueft++; continue; }
    ladenGeprueft++;
    if (!z.passt) {
      const n = e.obtain.filter((o) => o._kat === kat).length;
      e.obtain = e.obtain.filter((o) => o._kat !== kat);
      ladenZurueck.push(`${e.name} (${kat}, ${n} Laeden)`);
    } else if (z.ausf) {
      for (const i of z.ausf) e.game.variants[i].laden = true;
      ladenAusf.push(e.name);
    }
  }
  for (const o of e.obtain) delete o._kat;
}
console.log(`Laeden: ${ladenGeprueft} Namen mit Kategorie gegen die Art im Spiel geprueft, ${ladenUngeprueft} ohne Art/Kategorie, an Ausfuehrungen gebunden: ${ladenAusf.length}${ladenAusf.length ? ` (${ladenAusf.join(', ')})` : ''}`);
if (ladenZurueck.length) console.log(`  ⚠ Laeden ohne passendes Item zurueckgehalten: ${ladenZurueck.join(' | ')}`);

// --- Hersteller der Lackierungen (scripts/lib/hersteller-ordnung.mjs, 29.11.2026) ---
// Eine Lackierung verweist im Spiel auf einen eigenen Logo-Record, dessen
// Name zufaellig kopiert ist (Avenger-Lacke als „Ace Astrogation“). Es gilt
// der Hersteller des Schiffs: ueber die Zuordnung Lack -> Schiff aus den
// Spieldaten (src/data/ship-paints.json), sonst ueber den Schiffsnamen vorn
// im Lacknamen. Ohne Schiff kein Hersteller — lieber keiner als ein falscher.
let lackRows = 0;
const lackQuellen = {};
{
  if (!gameHersteller) console.warn('⚠ items-gamefiles.json ohne Herstellerverzeichnis (aelterer Datenlauf) — Lackierungen bekommen den Herstellernamen des Fahrzeugs. npm run datamine:items neu laufen lassen.');
  const schiffeNachLack = new Map();
  for (const [sid, s] of Object.entries(readJson(resolve(ROOT, 'src', 'data', 'ship-paints.json')).ships || {})) {
    for (const p of s.paints || []) {
      if (!p.id) continue;
      if (!schiffeNachLack.has(p.id)) schiffeNachLack.set(p.id, []);
      schiffeNachLack.get(p.id).push(sid);
    }
  }
  const fahrzeuge = new Map(vehicles.map((v) => [v.id, v]));
  for (const e of items) {
    if (e.game?.gameType !== 'Paints') continue;
    const h = lackHersteller(e, { schiffeNachLack, fahrzeuge, verzeichnis: gameHersteller || [] });
    if (h) { e.game.manufacturer = h.name; if (h.code) e.game.manufacturerCode = h.code; else delete e.game.manufacturerCode; }
    else { delete e.game.manufacturer; delete e.game.manufacturerCode; }
    lackRows++;
    lackQuellen[h?.quelle ?? 'ohne'] = (lackQuellen[h?.quelle ?? 'ohne'] || 0) + 1;
  }
  console.log(`Lackierungen: ${lackRows}, Hersteller je Quelle ${JSON.stringify(lackQuellen)}`);
}

// --- Namensreste (scripts/lib/katalog-namensreste.mjs, Krisz 03.12.2026) ---
// Namen der Sprachdatei, hinter denen im Spiel kein Gegenstand steht (Sitze).
// Geprueft am fertigen Eintrag, mit derselben Regel wie
// scripts/namensreste-nachziehen.mjs und verify:katalog-namensreste: ein
// Eintrag faellt nur, wenn sein Name passt UND er weder Spieldaten noch
// Bezugsweg, Guide oder Fundort traegt. Ein Name, den das Spiel nur als
// Identitaet fuehrt, haengt an keinem Eintrag ohne Bezugsweg (siehe IA C8
// oben) und zaehlt deshalb nicht als Beleg.
const namensresteAusgelassen = [];
for (let i = items.length - 1; i >= 0; i--) {
  if (istNamensrest(items[i])) namensresteAusgelassen.push(items.splice(i, 1)[0].name);
}
console.log(`Namensreste ausgelassen (kein Gegenstand im Spiel, scripts/lib/katalog-namensreste.mjs): ${namensresteAusgelassen.length}`);

// --- 6) Ab Werk (Krisz 03.12.2026, scripts/lib/ab-werk.mjs) -------------
// Jedes Item, dessen Name ein Teil der Serienbelegung traegt, sitzt ab Werk
// auf diesen Schiffen — jede Art, auch ohne ausgewertete Werte. Katalog-
// Eintraege ohne Spieldaten, deren Name heute kein Teil traegt, koennen der
// alte Name eines Teils sein (Schluessel item_Name<Klasse>): dann `werkAls`
// mit dem heutigen Namen. Fahrzeuge selbst sind ausgenommen.
let abWerkRows = 0;
const abWerkAls = [];
{
  const klassenDb = readJson(resolve(ROOT, 'src', 'data', 'ship-klassen.json'));
  if (!klassenDb.namen) console.warn('⚠ src/data/ship-klassen.json ohne `namen` (aelterer Datenlauf) — ab Werk nur ueber die Teile aus ship-loadouts.json. npm run datamine:loadouts neu laufen lassen.');
  const idx = abWerkIndex(klassenDb, readJson(resolve(ROOT, 'src', 'data', 'ship-loadouts.json')), { vehicles });
  for (const e of items) {
    if (fahrzeugNamen.has(e.name.toLowerCase())) continue;
    const werk = werkNachName(e.name, idx);
    if (werk.length) { e.werk = werk; abWerkRows++; continue; }
    if (e.game || !e.schluesselKlasse) continue;
    const alt = werkAlsAlterName(e.name, e.schluesselKlasse, idx);
    if (!alt) continue;
    e.werk = alt.werk;
    e.werkAls = alt.werkAls;
    abWerkRows++;
    abWerkAls.push(`${e.name} -> ${alt.werkAls} (${alt.werk.length})`);
  }
  console.log(`Ab Werk: ${abWerkRows} Items, davon ${abWerkAls.length} unter altem Namen`);
  if (abWerkAls.length) console.log(`  alte Namen: ${abWerkAls.join(' | ')}`);
}

// --- 6b) Etiketten ohne Ab-Werk (03.12.2026) --------------------------------
// Ein Etikett (Kurzform, alter Name, Serien-Flugcontroller) ist kein eigener
// Gegenstand. Es bleibt nur, wenn es ab Werk auf einem Schiff sitzt (Schritt 6):
// dann sagt sein Eintrag, wo, und unter altem Namen, wie das Teil heute heisst.
// Alle anderen waren leere Namens-Eintraege ohne Daten und ohne Seite.
const etikettAbWerk = {};
for (let i = items.length - 1; i >= 0; i--) {
  const art = items[i].etikett;
  if (!art) continue;
  if (items[i].werk) { etikettAbWerk[art] = (etikettAbWerk[art] || 0) + 1; continue; }
  etikettSkipped[art] = (etikettSkipped[art] || 0) + 1;
  items.splice(i, 1);
}
console.log(`Etiketten anderer Records: ${Object.values(etikettSkipped).reduce((a, b) => a + b, 0)} ausgelassen ${JSON.stringify(etikettSkipped)}, ${Object.values(etikettAbWerk).reduce((a, b) => a + b, 0)} bleiben, weil sie ab Werk sitzen ${JSON.stringify(etikettAbWerk)}`);

const counts = {
  items: items.length,
  withObtain: items.filter((i) => i.obtain.length).length,
  withDetails: items.filter((i) => i.game).length,
  withGameStats: items.filter((i) => i.game && i.game.stats).length,
  gameRows, gameStats,
  uexRows, snapFallbackRows, lootRows, vehicleRows,
  catalogOnly: items.filter((i) => !i.obtain.length).length,
  catalogSkippedPlaceholders: catalogSkipped,
  // Etiketten anderer Records (Kurzform, alter Name, Serien-Flugcontroller):
  // ausgelassen, und die, die ab Werk sitzen und deshalb bleiben (Schritt 6b)
  catalogSkippedLabels: etikettSkipped,
  catalogLabelsAbWerk: etikettAbWerk,
  // Namen ohne Gegenstand im Spiel, ausgelassen (verify:katalog-namensreste [3])
  catalogNamensreste: namensresteAusgelassen.length,
  // Bereinigung: widerlegte Loot-Angaben (siehe EXCLUSIVE_LABEL oben)
  purgedLootRows, purgedGuides, exclusiveRows,
  armorSets: gameSets.length,
  inSet: items.filter((i) => i.game?.setId).length,
  withWeight: items.filter((i) => i.game?.weight).length,
  withRarity: items.filter((i) => i.game?.rarity).length,
  // IA C8: Seiten ohne ausgewertete Spielwerte (siehe oben)
  identityRows,
  notInGame: notInGame.length,
  junkOnlyPages: nurNebenDatei.length,
  // Hersteller der Lackierungen je Quelle (schiff, schiffsname, record, ohne)
  lackRows, lackQuellen,
  // Ab Werk auf Schiffen (Schritt 6), davon unter altem Namen
  abWerk: abWerkRows, abWerkAls: abWerkAls.length,
  // Laeden gegen die Art im Spiel (laden-art.mjs)
  ladenGeprueft, ladenUngeprueft, ladenAusf: ladenAusf.length, ladenZurueck: ladenZurueck.length,
};

const db = {
  generator: 'scripts/build-universal-db.mjs',
  generatedAt: new Date().toISOString().slice(0, 10),
  gameVersion,
  pricesAsOf: uexDb.fetchedAt,
  note: 'Keine fabrizierten Werte: Items ohne bekannte Quelle haben obtain:[] (Katalog). Preise/Orte Patch-volatil — ingame prüfen.',
  sources: {
    gamefiles: 'Eigene Aufbereitung (Kategorie, Size/Grade/Hersteller, Stats)',
    prices: `src/data/item-prices.json — UEX Corp, Stand ${uexDb.fetchedAt}; identisch mit den Kaufpreis-Tabellen auf starcitizen.tools`,
    shopsFallback: 'assets/dismantling-items.json — kuratierter Shop-Snapshot, greift nur ohne UEX-Treffer; diese Zeilen tragen src: "schnappschuss"',
    loot: 'src/data/loot-items.json — eigene Loot-Recherche (Fundorte + Guides)',
    vehicles: 'src/data/vehicles.json + vehicle-prices.json — UEX Corp (uexcorp.space)',
    catalog: 'Katalog der Item-Namen',
  },
  counts,
  // Ruestungs-Sets (Dreier-Kette aus scripts/lib/armor-sets.mjs) — Grundlage der
  // Set-Seite; der Finder verlinkt je Item ueber `game.setId` hierher.
  sets: gameSets,
  items: items.map((e) => {
    // Kategorie-Ordnung (Krisz 24.11.2026): „Other“ nach Art, Ruestung in die Slots.
    const o = { id: e.id, name: e.name, category: kategorieFuer(e.category || 'Other', e.name), obtain: e.obtain };
    if (e.guide) o.guide = e.guide;
    if (e.game) o.game = e.game; // Spieldaten: size/grade/manufacturer/volumeScu/subType/stats/… (nur belegte Felder)
    if (e.nichtImSpiel) o.nichtImSpiel = true; // kein Record im Spiel traegt den Namen (IA C8)
    if (e.werk) o.werk = e.werk; // Schiffe, auf denen es ab Werk sitzt (Namen wie vehicles.json)
    if (e.werkAls) o.werkAls = e.werkAls; // alter Name: so heisst das Teil heute
    return o;
  }),
};

// Schrumpf-Riegel, unmittelbar vor dem Schreiben: eine veraltete global.ini
// von ausserhalb des Repos hat den Katalog frueher unbemerkt um 834 Items
// verkleinert, 319 davon verloren ihre Bezugsquellen (D-13). Mehr als 5 %
// Verlust gegenueber dem committeten Bestand bricht ab; --allow-shrink ist
// der einzige Weg daran vorbei (z. B. wenn CIG tatsaechlich Items entfernt hat).
if (existsSync(OUT) && !ALLOW_SHRINK) {
  const prevCount = readJson(OUT).items?.length ?? 0;
  const newCount = items.length;
  if (prevCount > 0 && (prevCount - newCount) / prevCount > 0.05) {
    const dropPct = (((prevCount - newCount) / prevCount) * 100).toFixed(1);
    abort(`ABBRUCH: neuer Katalog waere ${prevCount} -> ${newCount} Items geschrumpft (-${prevCount - newCount}, ${dropPct} %, mehr als 5 %). Vermutlich eine veraltete/unvollstaendige Quelle. Mit --allow-shrink erzwingen, falls CIG wirklich Items entfernt hat.`);
  }
}

// kompakt (kein Pretty-Print): ~20 % kleiner auf der Leitung; Diffs sind bei
// generierten Snapshots ohnehin nicht zeilenweise lesbar.
writeFileSync(OUT, JSON.stringify(db));
console.log(`OK: ${OUT}`);
console.log(counts);
