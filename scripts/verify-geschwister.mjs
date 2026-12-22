/* ============================================================
   verify-geschwister.mjs — steht jeder Gegenstand eines mehrdeutigen
   Namens als eigene Ausfuehrung im Katalog, und traegt jeder seinen
   richtigen Hersteller?

   Das Spiel vergibt Namen locker: „Jericho XL“ ist ein Raketenwerfer von
   Hurston (Mustang Delta) und einer von Firestorm (Vanguard Harbinger),
   „ADP-mk4 Core Justified“ heissen Helm, Torso und Beine. Bis zum
   29.11.2026 legte scripts/datamine-items.mjs solche Records still zu
   einem Eintrag zusammen, der Beschreibung, Hersteller und Werte mischte.
   Seitdem entscheidet scripts/lib/item-ausfuehrung.mjs, was ein eigener
   Gegenstand ist; jede Ausfuehrung steht in `game.variants`, Mehrfach-
   Records eines Gegenstands als `guidAliases`.

   Was still kaputtgehen kann: ein Datenlauf mit altem Skript legt die
   Ausfuehrungen wieder zusammen; eine Regelaenderung laesst eine
   Turm- oder Arena-Fassung den Eintrag vertreten (Spielzeugpistole mit
   1.200 Schaden); zwei gleich grosse Ausfuehrungen stehen auf der Seite
   unter derselben Ueberschrift; die Herstellerkorrektur (FSKI, MXOX, PRAR
   tragen im Spiel den Namen „Aegis Dynamics“) faellt weg.

   Schiene A hat keine Spieldateien. Der Datenlauf schreibt deshalb je Name
   mit mehreren Records, was die Regel braucht, nach
   src/data/item-geschwister.json; dieses Tor rechnet daraus mit DERSELBEN
   Regel nach und vergleicht mit dem Katalog.

     [1] Nachweis passt zum Katalog: derselbe Datenstand (Changelist),
         Felder wie erwartet
     [2] Katalog (assets/ und das Artefakt dist/assets/): je Name genau die
         Ausfuehrungen der Regel — mehrere: je eine in `variants` mit der
         Record-Id ihres Vertreters und den uebrigen Records als
         `guidAliases`; eine: der Vertreter ist der Eintrag, die uebrigen
         Records seine `guidAliases`
     [3] Zeugen: Jericho XL (Firestorm + Hurston), ADP-mk4 Core Justified
         (Helm, Torso, Beine), M9A Cannon S7 (Laser + ballistisch), die
         Spielzeugpistole und der Feuerloescher mit dem Grundteil statt der
         Arena- bzw. Zuender-Fassung — haelt die Regel sie nicht mehr, ist
         sie es, die sich geaendert hat. Im Vorschau-Bau dazu der Hangar:
         PyroBurst der Sabre Comet mit den Werten ihrer Fassung, die zwei
         gleichnamigen Werfer der 100i in zwei Zeilen
     [4] Hersteller: jedes Item eines richtiggestellten Codes traegt den
         richtigen Namen; FSKI/MXOX/PRAR nie „Aegis Dynamics“. Neue oder
         weggefallene Richtigstellungen: WARNUNG (ansehen)
     [5] Seiten (dist/, EN und DE): jede Ausfuehrung einer Item-Seite hat
         ihre eigene Ueberschrift, keine zwei sind gleich
     [6] Serienbelegung: jedes Bauteil, das ein Schiff ab Werk traegt
         (src/data/ship-klassen.json) und das der Nachweis als Bauteil
         fuehrt (Waffe, Rakete, Tank, Werfer, Kraftwerk …), steht in der
         Belegung des Schiffs (src/data/ship-loadouts.json). Sonst fehlt es
         auf Schiffsseite und im Hangar, und die Summen stimmen nicht:
         03.12.2026 die Cutter Rambler (zwei „Internal Tank“ im Dach zu
         einem verschmolzen) und die Liberator (Decoy-Werfer als Einbau
         aussortiert), beide in scripts/datamine-ship-loadouts.mjs

   [7] Hologramm der Schiffsseiten (dist/, EN und DE): ein Teil, dessen
       Ausfuehrungen verschiedene Kategorien tragen („Internal Tank“ ist
       Wasserstoff- und Quantentank, „Turret“ auch ein Behaelter), zeigt die
       Kategorie SEINER Ausfuehrung (ueber die Record-Klasse, wie der
       Hangar) und die Art seines Knochens (im ausgelieferten Marker, nicht
       nur in der Quelle); und jeder Quantentank-Knochen in
       src/data/ship-hardpoints.json ist ein Tank (Art fuel), kein
       Quantenantrieb. Beides stand bis zum 03.12.2026 falsch: der Tank der
       Cutter hiess im Hologramm „Quantum drive“, Kategorie „Hydrogen Fuel
       Tank“.

   Seit dem 03.12.2026 trennt die Regel auch nach Werten: ein Spieler-Record
   mit anderen Kennzahlen ist eine eigene Ausfuehrung (PyroBurst Scattergun
   der Sabre Comet, Panzerung je Schiff). Der Nachweis traegt dafuer je
   Record die Kurzform seiner Werte (`werte`); [2] haelt dazu je Ausfuehrung
   die Schiffe, die sie ab Werk tragen (`schiffe`, gegen
   src/data/ship-loadouts.json und src/data/ship-klassen.json), [3] nennt die
   PyroBurst und die Bulldog der ATLS als Zeugen. ship-klassen.json fuehrt
   auch Panzerung, Tuerme und Halter, die ship-loadouts.json auslaesst; Zeuge
   dafuer ist „350r Ship Armor“ (drei Panzerungen, je ein Schiff). Die
   Tuerkanonen (Lafetten unter scitem/weaponmounts/) bezeugt die GT-210 in
   ihrer Fassung „Mounted“: ab Werk an vier Schiffen und dort in der Belegung
   als bemannter Turm.

   Selbstauskunft: Namensgruppen, Namen mit mehreren Ausfuehrungen, davon
   gleich grosse, Record-Ids, Seiten; Klinken. Kein git, kein Netz, kein
   Kindprozess.

     node scripts/verify-geschwister.mjs [--dist <Ordner>]
   ============================================================ */
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ausfuehrungen, stamm, schiffeJeKlasse, schiffeVon } from './lib/item-ausfuehrung.mjs';
import { katalogName } from './lib/item-namen-aliase.mjs';
import { hangarImArtefakt } from './lib/hangar-switch.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const DIST = arg('--dist') ? resolve(arg('--dist')) : resolve(ROOT, 'dist');
const NACHWEIS = resolve(ROOT, 'src', 'data', 'item-geschwister.json');

// Klinken (nur nach oben; nach unten nur per Commit, der die Ursache nennt).
// 29.11.2026, CL 13220821: 316 Namensgruppen, 56 Namen mit mehreren
// Ausfuehrungen, 27 davon mit gleich grossen, 51 Item-Seiten je Sprache.
// 03.12.2026 (Namensregel, scripts/lib/namens-schluessel.mjs): 316 -> 315,
// 65 -> 64 gleich grosse und 315 -> 314 im Katalog. „Body“ war keine Gruppe
// gleichnamiger Items, sondern zehn Koerperteile der Medizin-Ansicht unter der
// Aufschrift eines Steckplatzes (@itemport_body_itemport); sie sind keine Items.
// 22.12.2026 (5.0-Datenlauf, 5.0.0-live.13468618): 315 -> 293 und 314 -> 292
// im Katalog. 37 Gruppen entfallen: 21 Schiffspanzerungen („350r Ship Armor“
// u. a.), weil das Spiel jede Panzerung „Hull Armor“ nennt (eine Gruppe), und
// 16 andere, deren Records nur noch einmal vorkommen oder entfallen sind (u. a.
// Amaris Shirt, Aves Core/Legs, EE16, FirmWear Hard Hat, Walesko). 15 kommen
// dazu (u. a. Hull Armor, Attrition-1/-3 Repeater, Carrion Maniac, FOS-M8 Turret).
const MIN_GRUPPEN = 293;
// 29.11.2026 (Hersteller-Regel, scripts/lib/hersteller-ordnung.mjs): 56 -> 54
// und 27 -> 25. „MSD-442 Missile Rack“ und „MSD-582 Missile Rack“ standen als
// gleich grosse Ausfuehrungen verschiedener Schiffshersteller (CNOU, GAMA,
// RSI, DRAK) — der Spieltext nennt fuer alle Behring, die Werte sind gleich:
// ein Produkt, keine zwei.
// 03.12.2026 (Werte-Trennung): 54 -> 89 und 25 -> 65. Danach 89 -> 87: Records,
// die den Namen nur leihen (record-art.mjs), eroeffnen keine eigene Ausfuehrung
// mehr — „Radar“ (radr_s02_fake) und „EE16 (16x Telescopic)“ (die Optik des
// Fernglases, behr_binoculars_01_fakeoptic) haben nur noch eine.
const MIN_MEHRERE = 87;
const MIN_GLEICH_GROSS = 64;
const MIN_SEITEN = 40;
const MIN_VERGLICHEN = 292; // 22.12.2026 (5.0): 314 -> 292, s. MIN_GRUPPEN. Namen der Gruppen, die im Katalog stehen (29.11.2026: 315 von 316, „TEST STRING NAME“ ist Platzhalter; 03.12.2026: 314 von 315, ohne „Body“)
// Ausfuehrungen, die nur ihre Werte von einer anderen trennen (03.12.2026: 221)
const MIN_NACH_WERTEN = 221;
// Seiten mit Varianten-Tabelle, EN + DE (03.12.2026: Interner Tank, Fernturm,
// Turm, Joker-Defcon-Stoerwerfer — je zwei Sprachen)
const MIN_TABELLEN = 8;
// Ausfuehrungen mit Schiffen ab Werk (03.12.2026: 193 nur aus
// ship-loadouts.json, 333 mit ship-klassen.json: Panzerung, Tuerme, Halter,
// Lebenserhaltung, Werkzeugarme; 334 mit den Tuerkanonen)
const MIN_MIT_SCHIFF = 334;
// [6] Bauteile ab Werk, deren Klasse der Nachweis kennt (03.12.2026: 1034,
// mit den Tuerkanonen von Asgard, Valkyrie, Cutlass Steel und Starlancer TAC 1038)
const MIN_BAUTEILE = 1038;
// [7] Knochen mit Quantentank im Namen (03.12.2026: 190) und Hologramm-Marker
// an Teilen mehrerer Kategorien, EN + DE (03.12.2026: 946).
// 946 -> 930 am 22.12.2026 (Alpha 5.0, gemessen 930): die Holo-Dateien sind
// unveraendert; 600i BIS2951, Reclaimer Showdown und die Ballista Dunestalker
// und Snowblind haben keinen Fahrzeug-Record mehr. Die sieben neuen Fahrzeuge
// haben (noch) kein Spielmesh und zeigen darum keine Marker; mit Spielmesh
// waren es 948 (18 Marker der neuen, EN + DE).
const MIN_TANK_KNOCHEN = 190;
const MIN_HOLO_TEILE = 930;
// Kategorien des Nachweises, die ship-loadouts.json als Bauteil fuehrt
// (REAL in scripts/datamine-ship-loadouts.mjs). Traeger und Einbauten
// (Tuerme, Halter, Panzerung, Lebenserhaltung, Werkzeugarme, Module) stehen
// nur in ship-klassen.json.
const BAUTEIL = new Set([
  'Vehiclegear / Weapons / Guns', 'Vehiclegear / Weapons / Missiles', 'Vehiclegear / Weapons / Rockets',
  'Vehiclegear / Powerplant', 'Vehiclegear / Shield', 'Vehiclegear / Cooler', 'Vehiclegear / Radar',
  'Vehiclegear / Countermeasures', 'Vehiclegear / EMP', 'Vehiclegear / Quantum Fuel Tank',
  'Vehiclegear / Hydrogen Fuel Tank', 'Utility / Mining Tools',
]);

// Richtiggestellte Hersteller-Records, wie sie der Datenlauf vom 29.11.2026
// fand (Regel in scripts/lib/hersteller-ordnung.mjs, Liste im Nachweis unter
// herstellerKorrekturen). Die Namen sind die des Herstellerverzeichnisses:
// „maxOx“ ist der Spielname von MXOX, ASD ohne den Vorsatz „PH “.
const BEKANNT = {
  // kopierter Namensschluessel von Aegis
  FSKI: 'Firestorm Kinetics',
  MXOX: 'maxOx',
  PRAR: 'Preacher Armaments',
  // Platzhalter im Spiel
  ASD: 'Associated Science and Development',
  LBCO: 'Lightning Bolt Co.',
  VOLT: 'Verified Offworld Laser Technologies',
  // Ladenname „Casaba Outlet“ als Schluessel, eigener Herstellerschluessel vorhanden
  ARCC: 'ArcCorp',
  HRST: 'Hurston Dynamics',
  MITE: 'microTech',
  // Leerzeichen am Ende des Spielnamens
  CLDA: 'Caldera',
  HWK: "Hawksworth's",
  KAP: 'Kilgore and Poole',
};
const FELDER = ['guid', 'datei', 'kategorie', 'groesse', 'grade', 'klasse', 'herstellerCode', 'hersteller', 'schaden', 'score', 'requisite', 'werte'];
const SCHIFFE = schiffeJeKlasse(
  JSON.parse(readFileSync(resolve(ROOT, 'src', 'data', 'ship-loadouts.json'), 'utf8')),
  JSON.parse(readFileSync(resolve(ROOT, 'src', 'data', 'vehicles.json'), 'utf8')),
  JSON.parse(readFileSync(resolve(ROOT, 'src', 'data', 'ship-klassen.json'), 'utf8')),
);

const fehler = [];
const warnungen = [];
const liste = (xs, n = 8) => xs.slice(0, n).join(', ') + (xs.length > n ? ` … (+${xs.length - n})` : '');
const k = (n) => String(n).toLowerCase().trim();
const gleicheMenge = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

// [1]
console.log('[1] Nachweis passt zum Katalog');
if (!existsSync(NACHWEIS)) {
  console.error('verify-geschwister: src/data/item-geschwister.json fehlt — npm run datamine:items schreibt ihn');
  process.exit(1);
}
const nw = JSON.parse(readFileSync(NACHWEIS, 'utf8'));
const katalog = JSON.parse(readFileSync(resolve(ROOT, 'assets', 'universal-items.json'), 'utf8'));
const cl = (s) => /(\d{6,})/.exec(String(s ?? ''))?.[1] ?? null;
console.log(`    Nachweis: ${nw.patch}   Katalog: ${katalog.gameVersion}   Gruppen: ${nw.gruppen?.length ?? 0} (Klinke ${MIN_GRUPPEN})`);
if (!cl(nw.patch) || cl(nw.patch) !== cl(katalog.gameVersion))
  fehler.push(`[1] Nachweis (${nw.patch}) und Katalog (${katalog.gameVersion}) stammen aus verschiedenen Datenstaenden — nach datamine:items auch sync:items laufen lassen und beides committen`);
if (JSON.stringify(nw.felder) !== JSON.stringify(FELDER))
  fehler.push(`[1] Felder des Nachweises sind ${JSON.stringify(nw.felder)}, erwartet ${JSON.stringify(FELDER)} — Format in datamine-items.mjs geaendert? Dann hier nachziehen`);
if ((nw.gruppen?.length ?? 0) < MIN_GRUPPEN)
  fehler.push(`[1] nur ${nw.gruppen?.length ?? 0} Namensgruppen (Klinke ${MIN_GRUPPEN}) — Nachweis leer oder gekuerzt?`);

// Regel nachrechnen
const rec = (r) => {
  const o = {};
  FELDER.forEach((f, i) => { o[f] = r[i]; });
  return {
    id: o.guid, file: o.datei, category: o.kategorie, size: o.groesse, grade: o.grade, class: o.klasse,
    manufacturerCode: o.herstellerCode, manufacturer: o.hersteller, schaden: o.schaden, score: o.score, requisite: o.requisite === 1,
    werte: o.werte,
  };
};
const gruppen = (nw.gruppen ?? []).map((g) => {
  const recs = g.recs.map(rec);
  const { ausf } = ausfuehrungen(recs, (r) => r.score, (r) => r.requisite);
  return { name: g.name, recs, ausf };
});
const mehrere = gruppen.filter((g) => g.ausf.length > 1);
const gleichGross = mehrere.filter((g) => new Set(g.ausf.map((a) => a.vertreter.size)).size < g.ausf.length);
const nurRequisiten = gruppen.filter((g) => !g.ausf.length);
const nachWerten = gruppen.reduce((n, g) => n + g.ausf.filter((a) => a.nachWerten).length, 0);
console.log(`    Regel: ${mehrere.length} Namen mit mehreren Ausfuehrungen (Klinke ${MIN_MEHRERE}), davon ${gleichGross.length} gleich gross (Klinke ${MIN_GLEICH_GROSS}), ${gruppen.length - mehrere.length - nurRequisiten.length} mit einer, ${nurRequisiten.length} nur Requisiten`);
console.log(`    nach Werten abgeteilt: ${nachWerten} Ausfuehrungen (Klinke ${MIN_NACH_WERTEN})`);
if (nachWerten < MIN_NACH_WERTEN) fehler.push(`[1] nur ${nachWerten} Ausfuehrungen nach Werten abgeteilt (Klinke ${MIN_NACH_WERTEN}) — Werte-Trennung in scripts/lib/item-ausfuehrung.mjs gelockert, oder fehlt \`werte\` im Nachweis?`);
if (mehrere.length < MIN_MEHRERE) fehler.push(`[1] nur ${mehrere.length} Namen mit mehreren Ausfuehrungen (Klinke ${MIN_MEHRERE}) — Regel in scripts/lib/item-ausfuehrung.mjs gelockert?`);
if (gleichGross.length < MIN_GLEICH_GROSS) fehler.push(`[1] nur ${gleichGross.length} Namen mit gleich grossen Ausfuehrungen (Klinke ${MIN_GLEICH_GROSS}) — Hersteller oder Teil wird nicht mehr verglichen?`);

// [2]
function pruefeKatalog(db, name) {
  const byName = new Map(db.items.map((i) => [k(i.name), i]));
  const abw = [];
  let ids = 0, fehlt = 0, verglichen = 0, mitSchiff = 0;
  for (const g of gruppen) {
    if (!g.ausf.length) continue;
    const it = byName.get(k(katalogName(g.name)));
    if (!it?.game) { fehlt++; continue; }
    verglichen++;
    const gm = it.game;
    const anders = (was) => abw.push(`${it.id}: ${was}`);
    if (gm.guid !== g.ausf[0].vertreter.id) anders(`Eintrag ${gm.guid} statt ${g.ausf[0].vertreter.id} (${g.ausf[0].vertreter.file})`);
    if (g.ausf.length === 1) {
      if (gm.variants?.length) anders(`${gm.variants.length} Ausfuehrungen, die Regel kennt eine`);
      const soll = new Set(g.ausf[0].recs.filter((r) => r !== g.ausf[0].vertreter).map((r) => r.id));
      if (!gleicheMenge(new Set(gm.guidAliases ?? []), soll)) anders(`guidAliases ${(gm.guidAliases ?? []).length} statt ${soll.size}`);
      ids += 1 + soll.size;
      continue;
    }
    const vs = gm.variants ?? [];
    if (vs.length !== g.ausf.length) { anders(`${vs.length} Ausfuehrungen statt ${g.ausf.length} (${g.ausf.map((a) => stamm(a.vertreter.file)).join(', ')})`); continue; }
    if (gm.guidAliases?.length) anders(`traegt ${gm.guidAliases.length} guidAliases am Eintrag, obwohl jede Ausfuehrung eigene fuehrt`);
    const nachGuid = new Map(vs.map((v) => [v.guid, v]));
    for (const a of g.ausf) {
      const v = nachGuid.get(a.vertreter.id);
      if (!v) { anders(`Ausfuehrung ${stamm(a.vertreter.file)} (${a.vertreter.id}) fehlt`); continue; }
      const soll = new Set(a.recs.filter((r) => r !== a.vertreter).map((r) => r.id));
      if (!gleicheMenge(new Set(v.guidAliases ?? []), soll)) anders(`Ausfuehrung ${stamm(a.vertreter.file)}: guidAliases ${(v.guidAliases ?? []).length} statt ${soll.size}`);
      if (v.cls && v.cls !== stamm(a.vertreter.file)) anders(`Ausfuehrung ${v.guid}: cls ${v.cls} statt ${stamm(a.vertreter.file)}`);
      const schiffe = schiffeVon(a.recs, SCHIFFE);
      if (JSON.stringify(v.schiffe ?? null) !== JSON.stringify(schiffe)) anders(`Ausfuehrung ${stamm(a.vertreter.file)}: Schiffe ${JSON.stringify(v.schiffe ?? null)} statt ${JSON.stringify(schiffe)} (src/data/ship-loadouts.json, src/data/ship-klassen.json)`);
      if (schiffe) mitSchiff++;
      ids += 1 + soll.size;
    }
  }
  console.log(`    ${name}: ${verglichen} Namen verglichen, ${ids} Record-Ids zugeordnet, ${mitSchiff} Ausfuehrungen mit Schiffen ab Werk (Klinke ${MIN_MIT_SCHIFF}), ${fehlt} nicht im Katalog (Platzhalter, Stuempfe)   abweichend — Soll: 0   Ist: ${abw.length}`);
  if (mitSchiff < MIN_MIT_SCHIFF) fehler.push(`[2] ${name}: nur ${mitSchiff} Ausfuehrungen mit Schiffen ab Werk (Klinke ${MIN_MIT_SCHIFF}) — fehlt src/data/ship-klassen.json, oder passt die Record-Klasse nicht mehr (schiffeJeKlasse in scripts/lib/item-ausfuehrung.mjs)?`);
  if (verglichen < MIN_VERGLICHEN) fehler.push(`[2] ${name}: nur ${verglichen} Namen im Katalog gefunden (Klinke ${MIN_VERGLICHEN}) — Katalog leer oder Namen geaendert?`);
  if (abw.length) fehler.push(`[2] ${name}: ${abw.length} Name(n) weichen von der Regel ab — datamine:items und sync:items neu laufen lassen: ${liste(abw)}`);
  return byName;
}
console.log('\n[2] Katalog: je Name die Ausfuehrungen der Regel');
const katAssets = pruefeKatalog(katalog, 'assets/');
const distKatPfad = resolve(DIST, 'assets', 'universal-items.json');
let katDist = null;
if (existsSync(distKatPfad)) katDist = pruefeKatalog(JSON.parse(readFileSync(distKatPfad, 'utf8')), 'dist/assets/');
else fehler.push('[2] dist/assets/universal-items.json fehlt — erst bauen (npm run build), dann pruefen');

// [3]
console.log('\n[3] Zeugen');
const zeugen = [];
const zeuge = (text, ok) => { zeugen.push(text); if (!ok) fehler.push(`[3] ${text} — haelt nicht mehr; Regel in scripts/lib/item-ausfuehrung.mjs geaendert?`); };
const v = (id) => katAssets.get(k(id))?.game ?? null;
const jericho = v('Jericho XL');
zeuge('Jericho XL: Firestorm (9x S3) und Hurston (18x S1) als zwei Ausfuehrungen',
  jericho?.variants?.length === 2 && gleicheMenge(new Set(jericho.variants.map((x) => x.cls)), new Set(['rpod_s3_fski_9x_s3', 'rpod_s3_hrst_18x_s1']))
  && gleicheMenge(new Set(jericho.variants.map((x) => x.manufacturer)), new Set(['Firestorm Kinetics', 'Hurston Dynamics'])));
const adp = v('ADP-mk4 Core Justified');
const adpTeile = new Set((adp?.variants ?? []).map((x) => x.category ?? katAssets.get(k('ADP-mk4 Core Justified'))?.category));
zeuge('ADP-mk4 Core Justified: Helm, Torso und Beine als drei Ausfuehrungen',
  adp?.variants?.length === 3 && gleicheMenge(adpTeile, new Set(['Armour / Helmets', 'Armour / Core', 'Armour / Legs'])));
const m9a = (v('M9A Cannon')?.variants ?? []).filter((x) => x.size === 7);
const schadenVon = (x) => Object.keys(x.stats?.damage ?? {}).filter((d) => x.stats.damage[d] > 0).sort().join('+');
// Seit der Werte-Trennung (03.12.2026) stehen in S7 auch die Fassungen der
// Idris-M und des Turms; jede traegt genau eine Schadensart.
zeuge('M9A Cannon S7: Laser (energy) und ballistisch (physical) getrennt',
  m9a.length >= 2 && gleicheMenge(new Set(m9a.map(schadenVon)), new Set(['energy', 'physical'])));
const grundteilIst = (name, datei) => {
  const g = gruppen.find((x) => k(x.name) === k(name));
  const r = g?.recs.find((x) => x.file === datei);
  return !!r && v(name)?.guid === r.id;
};
const ausfMit = (name, cls) => (v(name)?.variants ?? []).find((x) => x.cls === cls);
const pyro = ausfMit('PyroBurst Scattergun', 'amrs_scattergun_s3');
zeuge('PyroBurst Scattergun: die Fassung der Sabre Comet (70 Schuss/min) als eigene Ausfuehrung',
  (v('PyroBurst Scattergun')?.variants?.length ?? 0) >= 2 && pyro?.stats?.fireRate === 70 && !!pyro?.schiffe?.includes('Sabre Comet'));
const bulldog = ausfMit('CF-117 Bulldog Repeater', 'klwe_laserrepeater_s1_atls');
zeuge('CF-117 Bulldog Repeater: die Fassung der ATLS IKTI als eigene Ausfuehrung',
  (v('CF-117 Bulldog Repeater')?.variants?.length ?? 0) >= 2 && !!bulldog?.schiffe?.some((s) => /ATLS/.test(s)));
// 5.0 (22.12.2026): Das Spiel nennt jede Schiffspanzerung „Hull Armor“; die
// frueheren Namen wie „350r Ship Armor“ gibt es nicht mehr. Gleiche Werte
// teilen eine Ausfuehrung: die 350r steht bei armr_orig_325a mit der ganzen
// 300er-Reihe.
const panzerung = (cls) => ausfMit('Hull Armor', cls)?.schiffe ?? [];
zeuge('Hull Armor: jede Panzerung mit ihren Schiffen ab Werk (600i, 890 Jump, 350r bei der 325a; src/data/ship-klassen.json)',
  (v('Hull Armor')?.variants?.length ?? 0) >= 100 && panzerung('armr_orig_600i').includes('600i')
  && panzerung('armr_orig_890j').join() === '890 Jump' && panzerung('armr_orig_325a').includes('350r'));
// Tuerkanonen (03.12.2026): die Lafette unter scitem/weaponmounts/ ist ein
// Traeger, ihre Kanone kommt aus der eigenen Standardbelegung und steht als
// bemannter Turm in der Belegung (itemCat, turretKind in
// scripts/datamine-ship-loadouts.mjs). Vorher fehlten 11 Kanonen auf 4 Schiffen.
// Alle 11 Ports, nicht Stichproben: [6] vergleicht je Schiff nur, OB die
// Klasse in der Belegung steht, und faende vier verlorene Kanonen der Cutlass
// Steel nicht (cubic auf #525).
const belegungAnfang = JSON.parse(readFileSync(resolve(ROOT, 'src', 'data', 'ship-loadouts.json'), 'utf8')).ships ?? {};
const TUERKANONE = 'gats_ballisticgatling_mounted_s1_drak_cutlass_steel';
const TUERPORTS = [
  'anvl-asgard hardpoint_turret_door_left', 'anvl-asgard hardpoint_turret_door_right',
  'anvl-valkyrie hardpoint_turret_door_left', 'anvl-valkyrie hardpoint_turret_door_right',
  'drak-cutlass-steel hardpoint_mountedgun_left_01', 'drak-cutlass-steel hardpoint_mountedgun_left_02',
  'drak-cutlass-steel hardpoint_mountedgun_rear', 'drak-cutlass-steel hardpoint_mountedgun_right_01',
  'drak-cutlass-steel hardpoint_mountedgun_right_02',
  'misc-starlancer-tac hardpoint_mountedgun_left', 'misc-starlancer-tac hardpoint_mountedgun_right',
];
const tuerIst = Object.entries(belegungAnfang).flatMap(([id, ports]) => Object.entries(ports)
  .filter(([, teile]) => teile.some((x) => String(x.cls ?? '').toLowerCase() === TUERKANONE
    && x.cat === 'weapon' && x.carrier === 'turret' && x.turretKind === 'manned' && x.count === 1))
  .map(([port]) => `${id} ${port}`));
const gt210 = ausfMit('YellowJacket GT-210 Gatling', 'gats_ballisticgatling_mounted_s1');
zeuge(`YellowJacket GT-210 Gatling: die Tuerkanone („Mounted“) ab Werk an Asgard, Cutlass Steel, Starlancer TAC und Valkyrie, an genau ${TUERPORTS.length} Ports als bemannter Turm in der Belegung (itemCat in scripts/datamine-ship-loadouts.mjs)`,
  gleicheMenge(new Set(gt210?.schiffe ?? []), new Set(['Asgard', 'Cutlass Steel', 'MISC Starlancer TAC', 'Valkyrie']))
  && tuerIst.length === TUERPORTS.length && gleicheMenge(new Set(tuerIst), new Set(TUERPORTS)));
// Hangar (nur wo das Artefakt ihn traegt, hangarImArtefakt): ein Serienteil
// zeigt die Werte SEINER Ausfuehrung (ueber die Record-Klasse, bay.ts), und
// zwei gleichnamige Teile verschiedener Ausfuehrung stehen in zwei Zeilen
// (cubic 4782179414 auf #518: die 100i zeigte 2x 48 Ladungen).
if (hangarImArtefakt(DIST)) {
  const bucht = (id) => { const f = resolve(DIST, 'hangar-bay', `${id}.html`); return existsSync(f) ? readFileSync(f, 'utf8') : ''; };
  const zeilenWert = (html, name) => [...html.matchAll(/<li class="hgx-slot"[^>]*>[\s\S]*?<span class="hgx-nm">(?:\d+× )?([^<]+)<small>[\s\S]*?<span class="hgx-v">([^<]*)/g)]
    .filter((m) => m[1].trim() === name).map((m) => m[2].trim());
  const comet = zeilenWert(bucht('aegs-sabre-comet'), 'PyroBurst Scattergun');
  // 5.0 (22.12.2026): 462 -> 1.132 DPS. Die Fassung amrs_scattergun_s3 macht
  // jetzt 970,24 Energie je Schuss bei weiter 70/min (vorher ~396); die
  // Grundfassung 1.019,2 bei 40/min = 679 DPS. Der Zeuge bleibt scharf:
  // zeigte der Hangar die Grundfassung, stuende dort 679.
  zeuge('Hangar, Sabre Comet: die PyroBurst zeigt die Werte ihrer Fassung (1,132 DPS; joinItem in src/lib/hangar/bay.ts)', comet.length === 1 && comet[0] === '1,132');
  const werfer = zeilenWert(bucht('orig-100i'), 'Origin Jumpworks Noise Launcher');
  zeuge('Hangar, 100i: zwei gleichnamige Werfer verschiedener Ausfuehrung in zwei Zeilen mit eigenen Werten (Zeilenschluessel in src/lib/hangar/bay.ts)', werfer.length === 2 && new Set(werfer).size === 2);
}
zeuge('WowBlast Desperado Toy Pistol Red: Grundteil sasu_pistol_toy_01, nicht die Arena-Fassung (ohne Schaden)',
  grundteilIst('WowBlast Desperado Toy Pistol Red', 'sasu_pistol_toy_01.xml') && !v('WowBlast Desperado Toy Pistol Red')?.stats?.damage);
zeuge('APX Fire Extinguisher: Grundteil kegr_fire_extinguisher_01, nicht der Zuender',
  grundteilIst('APX Fire Extinguisher', 'kegr_fire_extinguisher_01.xml'));
for (const z of zeugen) console.log(`    ${fehler.some((f) => f.includes(z)) ? '✗' : '✓'} ${z}`);

// [4]
console.log('\n[4] Hersteller');
const korr = new Map((nw.herstellerKorrekturen ?? []).map((x) => [x.code, x]));
for (const [code, name] of Object.entries(BEKANNT)) {
  const x = korr.get(code);
  if (!x) warnungen.push(`[4] ${code} wird nicht mehr richtiggestellt — traegt der Herstellersatz im Spiel jetzt seinen eigenen Namen? Dann aus BEKANNT streichen`);
  else if (x.name !== name) warnungen.push(`[4] ${code} wird zu „${x.name}“ richtiggestellt statt „${name}“ — Item-Texte ansehen`);
}
for (const [code, x] of korr) if (!BEKANNT[code]) warnungen.push(`[4] neue Richtigstellung ${code}: „${x.spielName}“ -> „${x.name}“ (${x.quelle}) — ansehen, ob die Item-Texte recht haben, dann in BEKANNT aufnehmen`);
function pruefeHersteller(db, name) {
  const falsch = [];
  let n = 0;
  const sieh = (it, x, wo) => {
    const code = x.manufacturerCode;
    const soll = korr.get(code)?.name;
    if (code && korr.has(code)) { n++; if (x.manufacturer !== soll) falsch.push(`${it.id}${wo}: „${x.manufacturer}“ statt „${soll}“`); }
    if (code && BEKANNT[code] && x.manufacturer === 'Aegis Dynamics') falsch.push(`${it.id}${wo}: ${code} als „Aegis Dynamics“`);
  };
  for (const it of db.items) {
    if (!it.game) continue;
    sieh(it, it.game, '');
    for (const x of it.game.variants ?? []) sieh(it, x, ` S${x.size}`);
  }
  console.log(`    ${name}: ${n} Items/Ausfuehrungen mit richtiggestelltem Hersteller   falsch — Soll: 0   Ist: ${falsch.length}`);
  if (falsch.length) fehler.push(`[4] ${name}: ${falsch.length} Hersteller falsch — sync:items neu laufen lassen: ${liste(falsch)}`);
  return n;
}
console.log(`    Richtigstellungen im Nachweis: ${[...korr].map(([c, x]) => `${c} -> ${x.name}`).join(', ') || '(keine)'}`);
const nHersteller = pruefeHersteller(katalog, 'assets/');
if (nHersteller < 20) fehler.push(`[4] nur ${nHersteller} Items mit richtiggestelltem Hersteller (29.11.2026: 25) — Korrektur weggefallen?`);
if (existsSync(distKatPfad)) pruefeHersteller(JSON.parse(readFileSync(distKatPfad, 'utf8')), 'dist/assets/');

// [5]
console.log('\n[5] Seiten: jede Ausfuehrung mit eigener Ueberschrift oder Tabellenzeile');
const seitenFehler = [];
let seiten = 0, koepfe = 0, tabellen = 0, tabZeilen = 0;
const KOPF = /<h3 class="dp-variant-h"[^>]*>([^<]*)<\/h3>/g;
// Ab VARIANT_TABELLE_AB (src/lib/itemStats.ts) eine Zeile je Ausfuehrung:
// eindeutig ist dort die ganze Zeile (Kopf, Schiffe, Werte), nicht der Kopf allein
const ZEILE = /<tr data-variante[^>]*>([\s\S]*?)<\/tr>/g;
const zeilenText = (s) => s.replace(/<[^>]+>/g, ' | ').replace(/\s+/g, ' ').replace(/(?: \| )+/g, ' | ').trim();
// Ein Durchgang, damit „&amp;lt;“ nicht zweimal entschluesselt wird.
const ENTITAET = { '&amp;': '&', '&#39;': "'", '&quot;': '"', '&lt;': '<', '&gt;': '>' };
const entity = (s) => s.replace(/&(?:amp|#39|quot|lt|gt);/g, (m) => ENTITAET[m]);
const jerichoKoepfe = {};
for (const it of katalog.items) {
  if (!it.game?.variants?.length) continue;
  // Items ohne Detailseite fallen heraus; hat ein Item eine Seite in nur
  // EINER Sprache, fehlt die andere — das ist ein Befund, kein Grund zum
  // Ueberspringen.
  const da = ['', 'de/'].filter((p) => existsSync(resolve(DIST, `${p}items/${it.id}.html`)));
  if (da.length === 1) seitenFehler.push(`/${da[0] ? '' : 'de/'}items/${it.id}.html fehlt, /${da[0]}items/${it.id}.html ist da`);
  for (const p of da) {
    const datei = resolve(DIST, `${p}items/${it.id}.html`);
    seiten++;
    const html = readFileSync(datei, 'utf8');
    const zs = [...html.matchAll(ZEILE)].map((m) => entity(zeilenText(m[1])));
    const ks = [...[...html.matchAll(KOPF)].map((m) => entity(m[1]).trim()), ...zs];
    if (zs.length) { tabellen++; tabZeilen += zs.length; }
    koepfe += ks.length;
    if (ks.length !== it.game.variants.length) seitenFehler.push(`/${p}items/${it.id}.html: ${ks.length} Ueberschriften fuer ${it.game.variants.length} Ausfuehrungen`);
    const doppelt = ks.filter((x, i) => ks.indexOf(x) !== i);
    if (doppelt.length) seitenFehler.push(`/${p}items/${it.id}.html: „${doppelt[0]}“ mehrfach`);
    if (it.id === 'jericho-xl') jerichoKoepfe[p || 'en'] = ks;
  }
}
console.log(`    Seiten mit Ausfuehrungen (EN + DE): ${seiten} (Klinke ${MIN_SEITEN * 2}), Ueberschriften und Zeilen: ${koepfe}, davon ${tabZeilen} in ${tabellen} Tabellen (Klinke ${MIN_TABELLEN})   doppelt oder fehlend — Soll: 0   Ist: ${seitenFehler.length}`);
for (const [l, ks] of Object.entries(jerichoKoepfe)) console.log(`    jericho-xl (${l}): ${ks.join(' | ')}`);
if (existsSync(resolve(DIST, 'items')) && tabellen < MIN_TABELLEN) fehler.push(`[5] nur ${tabellen} Seiten mit Varianten-Tabelle (Klinke ${MIN_TABELLEN}) — variantTabelle() in src/lib/itemStats.ts abgeschaltet oder Zeilen ohne data-variante?`);
if (existsSync(resolve(DIST, 'items')) && seiten < MIN_SEITEN * 2) fehler.push(`[5] nur ${seiten} Seiten mit Ausfuehrungen (Klinke ${MIN_SEITEN * 2}) — Abschnitt umbenannt oder Seiten weggefallen?`);
if (!existsSync(resolve(DIST, 'items'))) fehler.push('[5] dist/items fehlt — erst bauen (npm run build), dann pruefen');
if (seitenFehler.length) fehler.push(`[5] ${seitenFehler.length} Seite(n) ohne eindeutige Ueberschrift je Ausfuehrung — variantHeads() in src/lib/itemStats.ts: ${liste(seitenFehler)}`);
for (const [l, ks] of Object.entries(jerichoKoepfe))
  if (!ks.some((x) => x.includes('Firestorm')) || !ks.some((x) => x.includes('Hurston'))) fehler.push(`[5] jericho-xl (${l}) nennt nicht beide Hersteller: ${ks.join(' | ')}`);

// [6]
console.log('\n[6] Serienbelegung: jedes Bauteil ab Werk steht in der Belegung des Schiffs');
{
  const belegung = JSON.parse(readFileSync(resolve(ROOT, 'src', 'data', 'ship-loadouts.json'), 'utf8')).ships ?? {};
  const klassen = JSON.parse(readFileSync(resolve(ROOT, 'src', 'data', 'ship-klassen.json'), 'utf8')).ships ?? {};
  const kategorie = new Map();
  for (const g of gruppen) for (const r of g.recs) kategorie.set(stamm(r.file), r.category);
  let geprueft = 0;
  const fehlend = [];
  for (const [id, liste] of Object.entries(klassen)) {
    const drin = new Set(Object.values(belegung[id] ?? {}).flat().map((t) => String(t?.cls ?? '').toLowerCase()));
    for (const cls of liste) {
      if (!BAUTEIL.has(kategorie.get(cls))) continue;
      geprueft++;
      if (!drin.has(cls)) fehlend.push(`${id}: ${cls} (${kategorie.get(cls)})`);
    }
  }
  console.log(`    ${Object.keys(klassen).length} Schiffe, ${geprueft} Bauteile ab Werk mit bekannter Klasse (Klinke ${MIN_BAUTEILE})   nicht in der Belegung — Soll: 0   Ist: ${fehlend.length}`);
  if (geprueft < MIN_BAUTEILE) fehler.push(`[6] nur ${geprueft} Bauteile ab Werk geprueft (Klinke ${MIN_BAUTEILE}) — fehlt src/data/ship-klassen.json, oder fuehrt der Nachweis die Kategorie nicht mehr?`);
  if (fehlend.length) fehler.push(`[6] ${fehlend.length} Bauteil(e) traegt das Schiff ab Werk, die Belegung nennt sie nicht — gleichnamige Teile verschmolzen oder als Einbau aussortiert (extractLoadout/itemCat in scripts/datamine-ship-loadouts.mjs), danach datamine:loadouts und datamine:vehicles: ${liste(fehlend)}`);
}

// [7]
console.log('\n[7] Hologramm: Art und Kategorie je Ausfuehrung');
{
  // (a) Knochen-Regel (KINDS in scripts/extract-hardpoints.mjs): acht Schiffe
  // nennen den Tank hardpoint_quantum_tank, die uebrigen
  // hardpoint_quantum_fuel_tank und Verwandte.
  const knochen = JSON.parse(readFileSync(resolve(ROOT, 'src', 'data', 'ship-hardpoints.json'), 'utf8')).ships ?? {};
  const TANK = /quantum_?(?:fuel|tank)|fuel_?tank_?quantum/i;
  let tanks = 0;
  const falscheArt = [];
  for (const [id, s] of Object.entries(knochen)) for (const h of s.hp ?? []) {
    if (!TANK.test(h.n)) continue;
    tanks++;
    if (h.k !== 'fuel') falscheArt.push(`${id}: ${h.n} (${h.k})`);
  }
  console.log(`    Quantentank-Knochen: ${tanks} (Klinke ${MIN_TANK_KNOCHEN})   nicht als Tank — Soll: 0   Ist: ${falscheArt.length}`);
  if (tanks < MIN_TANK_KNOCHEN) fehler.push(`[7] nur ${tanks} Quantentank-Knochen (Klinke ${MIN_TANK_KNOCHEN}) — src/data/ship-hardpoints.json gekuerzt?`);
  if (falscheArt.length) fehler.push(`[7] ${falscheArt.length} Quantentank-Knochen nicht als Tank eingeordnet — KINDS in scripts/extract-hardpoints.mjs, dann extract:hardpoints --add <id>: ${liste(falscheArt)}`);

  // (b) Kategorie je Ausfuehrung: dieselbe Zuordnung wie src/lib/holoDaten.ts
  // (Knochen = Portname, ein Teil je Port) und src/lib/holoItems.ts (Name,
  // sonst kuerzer; Ausfuehrung ueber die Record-Klasse, src/lib/ausfuehrungKlasse.ts).
  const belegung = JSON.parse(readFileSync(resolve(ROOT, 'src', 'data', 'ship-loadouts.json'), 'utf8')).ships ?? {};
  const kat = katalog.items ?? [];
  const norm = (x) => String(x).toLowerCase().replace(/["'`„“”‚‘’]/g, '').replace(/\s+/g, ' ').trim();
  const nachName = new Map();
  for (const it of kat) if (it.category?.startsWith('Vehiclegear') && !nachName.has(norm(it.name))) nachName.set(norm(it.name), it);
  const finde = (name) => {
    let it = nachName.get(norm(name));
    const t = norm(name).split(' ');
    for (let i = t.length - 1; i >= 1 && !it; i--) it = nachName.get(t.slice(0, i).join(' '));
    return it ?? null;
  };
  const mehrKat = new Set(kat.filter((it) => new Set((it.game?.variants ?? []).map((v) => v.category ?? it.category)).size > 1).map((it) => it.id));
  const stammVon = new Map();
  for (const g of gruppen) for (const r of g.recs) stammVon.set(r.id, stamm(r.file));
  const katDerKlasse = (it, cls) => {
    const c = String(cls ?? '').toLowerCase();
    const v = (it.game?.variants ?? []).find((x) => x.cls === c || (x.guidAliases ?? []).some((gd) => stammVon.get(gd) === c));
    return (v?.category ?? it.category).replace(/^Vehiclegear \/\s*/, '');
  };
  const HOLO = /<script type="application\/json" id="holodata">([\s\S]*?)<\/script>/;
  let teile = 0, seitenMitHolo = 0;
  const abw = [];
  // Ohne Spielmesh (kein Eintrag in src/data/holo-meshes.json) gibt holoDaten
  // null zurueck, und die Seite zeigt den Rueckfall ohne Marker (mesh null,
  // ports leer). Dort gibt es nichts zu vergleichen; gezaehlt und genannt.
  // Traegt eine solche Seite doch Marker, wird sie wie jede andere geprueft.
  const holoMeshes = JSON.parse(readFileSync(resolve(ROOT, 'src', 'data', 'holo-meshes.json'), 'utf8')).meshes ?? {};
  const ohneMesh = new Set();
  for (const p of ['', 'de/']) for (const id of Object.keys(knochen)) {
    const f = resolve(DIST, `${p}schiffe`, `${id}.html`);
    if (!existsSync(f)) continue;
    const m = HOLO.exec(readFileSync(f, 'utf8'));
    if (!m) continue;
    const daten = JSON.parse(m[1]);
    if (!holoMeshes[id] && daten.mesh === null && !daten.ports.length) { ohneMesh.add(id); continue; }
    seitenMitHolo++;
    const ist = daten.ports.filter((x) => mehrKat.has(x.iid)).map((x) => `${x.iid}: ${x.k}: ${x.cat}`).sort();
    const soll = [];
    for (const h of knochen[id].hp ?? []) {
      const teil = belegung[id]?.[String(h.n).toLowerCase()];
      if (teil?.length !== 1 || !teil[0].name) continue;
      const it = finde(teil[0].name);
      if (it && mehrKat.has(it.id)) soll.push(`${it.id}: ${h.k}: ${katDerKlasse(it, teil[0].cls)}`);
    }
    soll.sort();
    teile += ist.length;
    if (JSON.stringify(ist) !== JSON.stringify(soll)) abw.push(`/${p}schiffe/${id}.html zeigt [${ist.join(', ')}] statt [${soll.join(', ')}]`);
  }
  console.log(`    Seiten mit Hologramm (EN + DE): ${seitenMitHolo}, Marker an Teilen mehrerer Kategorien: ${teile} (Klinke ${MIN_HOLO_TEILE})   andere Art oder Kategorie — Soll: 0   Ist: ${abw.length}`);
  console.log(`    Schiffe ohne Spielmesh (Rueckfall ohne Marker, nicht verglichen): ${ohneMesh.size}${ohneMesh.size ? ` (${[...ohneMesh].join(', ')})` : ''}`);
  if (existsSync(resolve(DIST, 'schiffe')) && teile < MIN_HOLO_TEILE) fehler.push(`[7] nur ${teile} Hologramm-Marker an Teilen mehrerer Kategorien (Klinke ${MIN_HOLO_TEILE}) — Hologramm-Daten (id="holodata") umbenannt oder weggefallen?`);
  if (!existsSync(resolve(DIST, 'schiffe'))) fehler.push('[7] dist/schiffe fehlt — erst bauen (npm run build), dann pruefen');
  if (abw.length) fehler.push(`[7] ${abw.length} Hologramm(e) zeigen eine andere Art als der Knochen oder eine andere Kategorie als die Ausfuehrung des Teils — Art: holoDaten in src/lib/holoDaten.ts und ship-hardpoints.json; Kategorie: itemInfo(name, cls) in src/lib/holoItems.ts: ${liste(abw, 4)}`);
}

for (const w of warnungen) console.warn(`  WARNUNG ${w}`);
if (fehler.length) {
  console.error(`\nverify-geschwister: ${fehler.length} FEHLER`);
  for (const f of fehler) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`\nverify-geschwister gruen — ${gruppen.length} Namensgruppen, ${mehrere.length} mit mehreren Ausfuehrungen (${gleichGross.length} gleich gross), ${seiten} Seiten, ${warnungen.length} Warnung(en).`);
