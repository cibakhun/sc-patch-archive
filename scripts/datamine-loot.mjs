// datamine-loot.mjs — Woher kommt ein Item, das kein Shop fuehrt?
//
// Loest die Loot-Ketten des Spiels auf und schreibt, in welchen Behaeltern an
// welchen Ortsarten ein Item entstehen kann, und auf welchen Planeten, Monden
// und Stationen diese Ortsarten liegen. Grundlage fuer den Fundort-Status
// „laut Spiel möglich" (bis 29.11.2026 „bestaetigt") im Item Finder und
// auf den Itemseiten (Discord-Vorschlag „Loot-only Items – Find Locations &
// How to Get Them", 10.11.2026).
//
// Kette (gemessen am 10.11.2026 an der LIVE-Fassung sc-alpha-4.10.2@12913470,
// Platzierung, Varianten und poolFilter am 29.11.2026 an sc-alpha-4.10.3@13220821):
//   Ort: eine Harvestable-Entity im Level (.entxml eines socpaks; Klassen
//     HarvestableObjectContainer, HarvestableStreamableObjectContainer,
//     LocationHarvestableObjectContainer). HarvestableParams.looseSubConfigBase
//     nennt die Belegung, SObjectContainerComponentParams.objectContainer den
//     socpak, dessen Spawnpunkte sie fuellt.
//     -> Belegung: SubHarvestableMultiConfigRecord / SubHarvestableConfigRecord,
//        darunter HarvestablePreset, HarvestableProviderPreset …
//     -> Slot: subHarvestables[] = { harvestable (Behaelter-Preset),
//        harvestableEntityClass (lose liegendes Item), lootConfig.lootTable /
//        lootTableV3, lootConfig.lootConstraints.poolFilter }
//     -> Tabelle: LootTable (alt) / LootTableV3Record
//     -> Archetyp: LootArchetype (alt) / LootArchetypeV3Record
//     -> Tags -> Items
//   Varianten: Eine MultiConfig mit taggedConfigs ist ein Katalog (die
//   V3SlotPreset_* fuehren bis zu 125 Varianten, defaultConfig null). Das Spiel
//   fuellt je Spawnpunkt nur eine Variante, deren tagList ganz in den Tags des
//   Punktes steht; passt keine, gilt defaultConfig, und ohne sie entsteht dort
//   nichts. Eine Variante zaehlt deshalb nur, wenn ein Spawnpunkt unter dem
//   objectContainer einer Platzierung genau dieser Belegung sie waehlt
//   (Kind-socpaks eingeschlossen, ausser ein Kind fuellt eine eigene
//   Harvestable-Entity, auch eine ohne lesbare Belegung). Offen ist, wie das
//   Spiel die Tags des Punktes vergleicht (exakt oder samt Unter-Tags), welche
//   von mehreren passenden es nimmt (die spezifischste oder die erste der
//   Liste) und ob eine Variante ohne Tags immer oder nie passt: ein Punkt
//   zaehlt nur, wo alle diese Lesarten dieselbe Wahl treffen, ein Punkt mit
//   unlesbaren Tags nie. Gezeigt wird nur, was unter jeder offenen Lesart
//   gilt. Eine Platzierung, an der nichts gewaehlt wird, zaehlt nicht als Ort
//   ihrer Belegung, und die Himmelskoerper folgen der Variante: entsteht ein Item
//   nur an einem Teil der Platzierungen, steht es unter "<Belegung>#<kennung>"
//   mit genau deren Koerpern. Die Tags der Entity selbst zaehlen nicht
//   (Marke ignoreAttachableTagsForTaggedConfigs). Sie ist ein Feld der
//   MultiConfig (SubHarvestableMultiConfig); 4.10.3 tragen sie alle 104
//   MultiConfigs mit Varianten, und weder eine Platzierung (.entxml) noch die
//   Entity-Klasse ihrer looseSubConfigBase nennt sie. Ob ein Wert an der
//   Platzierung den der MultiConfig ersetzt, ist nicht belegt. Darum waehlt
//   eine Platzierung an einer MultiConfig mit Varianten nur, wenn die
//   MultiConfig die Marke traegt und der Wert an der Platzierung nicht „aus"
//   ist: das Attribut in der .entxml, sonst der Wert der Entity-Klasse (fuehrt
//   sie das Feld nicht, zaehlt nur die MultiConfig). Ist die Klasse nicht
//   aufloesbar, waehlt die Platzierung nichts, auch mit eigenem Attribut.
//   Zaehler: meta.counts.platzierungenMitVarianten (Grundmenge),
//   platzierungenOhneMarke, dazu als eigene Zaehler (keine Aufteilung davon:
//   KlasseUnbekannt liegt ganz darin, die anderen nur zum Teil)
//   platzierungenMitVariantenKlasseAus, -KlasseUnbekannt, -EigeneMarke und je
//   Klasse klassenMehrdeutig, klassenLesefehler.
//   Beispiel: LootContents.ShipWeapon/ShipMissiles und LootSize.S5/S9 traegt
//   kein Spawnpunkt, die Varianten „Ship Weapon S1-S6" und „S1-S9 Ship Missile"
//   waehlt das Spiel also nie. Spawnpunkte stehen in zwei Formen im socpak:
//   metadata/entitycomponentslotspawnpoint.xml (CryXmlB oder Text-XML) und
//   HarvestableTagPoint-Entities im CryXmlB-Block der .soc.
//   Semantik der Archetypen (Juli-Messung, .planning/archiv/item-finder-armor-sets-deep-dive.md
//   § 4.2): alt = ODER innerhalb einer Gruppe, UND zwischen den Gruppen,
//   negativeTags/excludedTags schliessen aus. V3 = alle positiven Tags eines
//   Eintrags noetig, keiner der negativen. poolFilter des Slots und der
//   Behaelter-Entity: Folge von Tag-Filtern; Cumulative engt den Pool ein,
//   Additive nimmt Items wieder auf.
//   Tag-Vergleich der Items (scripts/lib/loot-varianten.mjs): positive Tags
//   exakt, negative schliessen ihre Unter-Tags mit aus. Das ist die vorsichtige
//   Lesart, solange nicht belegt ist, wie das Spiel vergleicht. Nennt ein Slot
//   einen Behaelter und fuehrt selbst einen poolFilter oder eine Tabelle,
//   kommt der eigene Slot der Behaelter-Entity dort nicht hinzu.
//   Orte: Ein socpak verweist ueber seine .entxml auf Kind-socpaks. Von den
//   Wurzeln der Sternsysteme (pu/system/<system>/<koerper>.socpak und
//   pu/system/<system>/<system>system.socpak) abwaerts ergibt das je
//   Platzierung die Himmelskoerper, auf denen sie wirklich steht. Die
//   System-Wurzel erreicht auch alles auf den Koerpern; sie zaehlt deshalb nur
//   fuer Container, die kein Himmelskoerper erreicht (im All). Belegungen ohne
//   Weg von einer Wurzel stehen nur in Missions-, Arena- oder Testinhalten und
//   fallen heraus.
//
// Aufruf:  npm run datamine:loot           (Patch-Day-Schritt, braucht lokales SC;
//                                          traegt danach die Item-Datenbank nach)
//          SC_P4K=<pfad> node scripts/datamine-loot.mjs
//          node scripts/datamine-loot.mjs --out <datei>     (anderer Zielpfad)
//          node scripts/datamine-loot.mjs --roh <datei>     (zusaetzlich je Item
//                                          die Quellen mit Ort, Stufe, Behaelter)
//          node scripts/datamine-loot.mjs --trotz-lesefehler (schreibt auch, wenn
//                                          socpaks nicht lesbar waren; ihre Zahl
//                                          steht dann in meta.counts.scanFehler)
//          node scripts/datamine-loot.mjs --negativ-exakt --out <datei>
//                                          (Gegenprobe: negative Tags nur exakt;
//                                          nie in die getrackte Datei)
// Abbruch ohne Ausgabe: keine Patch-Kennung mit Changelist neben dem p4k, oder
// Lesefehler im Scan (ohne --trotz-lesefehler). Beides ergaebe einen Stand, der
// nicht zuzuordnen bzw. still lueckenhaft ist; geschrieben wird dann nichts.
// Als Lesefehler zaehlt auch eine Harvestable-Komponente (metadata/<id>/
// harvestablecomponent.xml), deren Entity nicht gelesen wurde: dann stuende
// eine Platzierung in einer Form, die der Scan nicht kennt. Traegt die Entity
// keine eigenen HarvestableParams, steht die Belegung in ihrer Klasse; das ist
// nicht ausgewertet und steht nur in meta.counts.platzierungenAusKlasse.
// Ausgabe: src/data/loot-fundorte.json (getrackter Schnappschuss; die Seite liest
//          nie das p4k): je Item die platzierten Belegungen, je Belegung die
//          Himmelskoerper. Die lesbaren Ortsnamen stehen NICHT hier, sondern
//          kuratiert in scripts/lib/loot-orte.mjs — so laesst sich die
//          Benennung ohne neuen PC-Lauf verbessern, und verify:loot-fundorte
//          prueft, dass jede Belegung einen Namen hat.
import { writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openP4k, DEFAULT_P4K, clientManifest } from './lib/p4k.mjs';
import { openDataCore } from './lib/datacore.mjs';
import { buildTagIndex } from './lib/tags.mjs';
import { readZip } from './lib/soc-objects.mjs';
import { parseCryXml } from './lib/cryxml.mjs';
import { schreibeFundorte } from './lib/loot-orte.mjs';
import { mitVorfahren, passtTags, waehleVarianten, poolFilterAus, poolFilterLaesst, belegungFuer } from './lib/loot-varianten.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const argOf = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
const OUT = resolve(argOf('--out') ?? resolve(__dirname, '..', 'src', 'data', 'loot-fundorte.json'));
const ROH = argOf('--roh') ? resolve(argOf('--roh')) : null;
const TAGREGEL = { negativExakt: argv.includes('--negativ-exakt') };
if (TAGREGEL.negativExakt && !argOf('--out')) {
  console.error('Abbruch: --negativ-exakt nur mit --out <datei> — die Gegenprobe ersetzt nie src/data/loot-fundorte.json.');
  process.exit(1);
}

const t0 = Date.now();
const sek = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s';
const p4k = openP4k(argOf('--p4k') ?? DEFAULT_P4K);
console.log(`p4k: ${p4k.path} (${(p4k.size / 2 ** 30).toFixed(1)} GiB)${TAGREGEL.negativExakt ? '  [Gegenprobe: negative Tags exakt]' : ''}`);
let patch = null;
{
  // Patch-Kennung wie datamine-missions.mjs: Branch + Changelist (D-16).
  const d = clientManifest(p4k.path);
  patch = d?.Branch && d?.RequestedP4ChangeNum ? `${d.Branch}@${d.RequestedP4ChangeNum}` : (d?.Branch ?? d?.Version ?? null);
}
// Ohne Changelist ist der Stand keinem Patch zuzuordnen; verify:loot-fundorte
// verwirft ihn ohnehin. Abbrechen, bevor etwas geschrieben oder in den Katalog
// getragen wird (npm run datamine:loot haengt apply mit && an).
if (!patch || !/@\d{6,}$/.test(patch)) {
  console.error(`Abbruch: keine Patch-Kennung mit Changelist (${patch ?? 'build_manifest.id fehlt oder ist nicht lesbar'}) neben ${p4k.path} — nichts geschrieben.`);
  process.exit(1);
}
const db = openDataCore(p4k.read(/^Data[\\/]Game2\.dcb$/i));
const TAGS = buildTagIndex(db);
console.log(`DataCore v${db.version}: ${db.records.length} Records, ${TAGS.count} Tags (${sek()})`);

/* ---------------- Helfer ---------------- */
const sName = (r) => db.structs[r.structIndex]?.name || '?';
const kurz = (r) => r.name.replace(/^[A-Za-z0-9]+\./, '');
const rd = (r, d = 14) => db.readRecord(r, { typed: true, maxDepth: d });
const refId = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v.__ref ?? null : null);
const refsIn = (o) => [...new Set([...JSON.stringify(o).matchAll(/"__ref":"([0-9a-f]{32})"/g)].map((m) => m[1]))];
const tagIds = (arr) => (arr || []).map(refId).filter(Boolean);
const byId = db.recordById;
const isScItem = (r) => sName(r) === 'EntityClassDefinition' && /entities[\\/]scitem[\\/]/i.test(r.fileName || '');
// Wert der Marke ignoreAttachableTagsForTaggedConfigs: null = nicht genannt,
// sonst an (true, 1, "1", "true") oder aus (jeder andere Wert).
const alsMarke = (v) => (v == null ? null : v === true || v === 1 || /^(1|true)$/i.test(String(v)));
// Die socpaks nennen GUIDs in der ueblichen Schreibweise (8-4-4-4-12); der
// DataCore fuehrt sie als 32 Hex in Byte-Reihenfolge. Gegenprobe: ein
// Tag-Record traegt seine GUID im Namen (Tag.<guid>).
const kanon = (h) => {
  const s = h.slice(0, 16).match(/../g).reverse().join('') + h.slice(16).match(/../g).reverse().join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
};
{
  const tag = db.records.find((r) => sName(r) === 'Tag');
  if (`Tag.${kanon(tag.id)}` !== tag.name) throw new Error(`GUID-Schreibweise stimmt nicht: ${kanon(tag.id)} vs ${tag.name}`);
}

/* ---------------- 1) Items und ihre Tags ---------------- */
// Tag-Baum: Eltern je Tag, fuer die Huelle (Tags samt Vorfahren), an der
// negative Tags ihre Unter-Tags mit ausschliessen.
const elternVon = new Map();
for (const r of db.records) {
  if (sName(r) !== 'Tag') continue;
  let o; try { o = db.readRecord(r, { maxDepth: 2 }); } catch { continue; }
  for (const k of tagIds(o?.children)) elternVon.set(k, r.id);
}
const items = new Map(); // id -> { tags:Set, huelle:Set, lootable }
for (const r of db.records) {
  if (!isScItem(r)) continue;
  let o; try { o = db.readRecord(r, { maxDepth: 2 }); } catch { continue; }
  const tags = new Set(tagIds(o?.tags));
  const paths = TAGS.pathsOf(o?.tags);
  const lootable = paths.some((p) => p.startsWith('LootGeneration.CannotGenerateAsLoot')) ? false
    : paths.some((p) => p.startsWith('LootGeneration.CanGenerateAsLoot')) ? true : null;
  items.set(r.id, { tags, huelle: mitVorfahren(tags, elternVon), lootable });
}
console.log(`Items: ${items.size} (${sek()})`);
const passt = (it, positiv, negativ) => passtTags(it, positiv, negativ, TAGREGEL);

/* ---------------- 2) Archetypen -> Items ---------------- */
const archItems = new Map(); // archetype record id -> Set(itemId)
function altArchetyp(o) {
  const excl = tagIds(o?.excludedTags?.tags);
  const entryOk = (it, e) => {
    const t = refId(e?.tag);
    const pos = tagIds(e?.additionalTags?.positiveTags);
    return (Boolean(t) || pos.length > 0) && passt(it, t ? [t, ...pos] : pos, tagIds(e?.additionalTags?.negativeTags));
  };
  const gruppen = [o?.primaryOrGroup?.entries || [], ...(o?.secondaryOrGroups || []).map((g) => g?.entries || [])].filter((g) => g.length);
  const set = new Set();
  if (!gruppen.length) return set;
  for (const [id, it] of items) {
    if (!passt(it, [], excl)) continue;
    if (gruppen.every((g) => g.some((e) => entryOk(it, e)))) set.add(id);
  }
  return set;
}
function v3Eintraege(entries) {
  const set = new Set();
  for (const e of entries || []) {
    const sel = e?.selector;
    const pos = tagIds(sel?.tags?.positiveTags), neg = tagIds(sel?.tags?.negativeTags);
    if (pos.length) for (const [id, it] of items) if (passt(it, pos, neg)) set.add(id);
    // Andere Selektoren nennen Items direkt (heute gibt es nur den Tag-Selektor).
    for (const g of refsIn(sel)) if (items.has(g)) set.add(g);
  }
  return set;
}
let archAlt = 0, archV3 = 0;
for (const r of db.records) {
  const s = sName(r);
  if (s === 'LootArchetype') { archItems.set(r.id, altArchetyp(rd(r))); archAlt++; }
  else if (s === 'LootArchetypeV3Record') { archItems.set(r.id, v3Eintraege(rd(r)?.lootArchetype?.entries)); archV3++; }
}
console.log(`Archetypen: ${archAlt} alt + ${archV3} V3 (${sek()})`);

/* ---------------- 3) Tabellen -> Archetypen ---------------- */
const tabArch = new Map(); // table record id -> Set(archetype id) (inline V3 als eigene Pseudo-Id)
let inlineN = 0;
for (const r of db.records) {
  const s = sName(r);
  if (s !== 'LootTable' && s !== 'LootTableV3Record') continue;
  const o = rd(r);
  const set = new Set();
  if (s === 'LootTable') {
    for (const g of refsIn(o)) if (archItems.has(g)) set.add(g);
  } else {
    for (const la of o?.lootTable?.lootArchetypes || []) {
      const a = la?.archetype;
      const ref = refId(a?.lootArchetypeRecord);
      if (ref) { if (archItems.has(ref)) set.add(ref); continue; }
      const inl = a?.lootArchetype?.entries || a?.entries;
      if (inl) { const pid = `inline:${r.id}:${inlineN++}`; archItems.set(pid, v3Eintraege(inl)); set.add(pid); }
    }
  }
  tabArch.set(r.id, set);
}
console.log(`Tabellen: ${tabArch.size} (${sek()})`);

/* ---------------- 4) Behaelter-Entities mit eigener Tabelle ---------------- */
// Nicht-Item-Entities, die selbst eine Loot-Tabelle nennen (Kisten, Leichen,
// Regale). Sie stehen entweder in einem Slot (HarvestablePreset.entityClass)
// oder direkt im Level (per Klassenname in der .entxml). Ihr lootConfig traegt
// wie ein Slot einen poolFilter neben der Tabelle.
const entTabs = new Map(); // entity id -> Map(table id -> poolFilter|null)
const lootConfigsIn = (o, acc = []) => {
  if (!o || typeof o !== 'object') return acc;
  if (Array.isArray(o)) { for (const x of o) lootConfigsIn(x, acc); return acc; }
  if (o.lootConstraints && ('lootTable' in o || 'lootTableV3' in o)) acc.push(o);
  for (const v of Object.values(o)) if (v && typeof v === 'object' && !v.__ref) lootConfigsIn(v, acc);
  return acc;
};
for (const r of db.records) {
  if (sName(r) !== 'EntityClassDefinition' || isScItem(r)) continue;
  let o; try { o = db.readRecord(r, { maxDepth: 10 }); } catch { continue; }
  const t = refsIn(o).filter((g) => tabArch.has(g));
  if (!t.length) continue;
  const m = new Map(t.map((g) => [g, null]));
  for (const lc of lootConfigsIn(o)) {
    const pf = lc.lootConstraints?.poolFilter ?? null;
    if (pf) for (const g of [refId(lc.lootTable), refId(lc.lootTableV3)]) if (g && m.has(g)) m.set(g, pf);
  }
  entTabs.set(r.id, m);
}
console.log(`Behaelter-Entities mit Tabelle: ${entTabs.size} (${sek()})`);

/* ---------------- 5) Belegungen: Slots, Kanten, Varianten ---------------- */
// Knoten = Belegungs-Records. Kanten Eltern -> Kind, damit Orte nach unten
// vererbt werden (eine MultiConfig im Level gibt ihren Ort an jede SubConfig
// weiter, die sie nennt). Quellen haengen am Slot-Eigentuemer.
// Eine Kante oder ein Slot aus einer Variante gilt nur, wenn ein Spawnpunkt
// die Variante waehlt (Abschnitt 8): bed = Nummer der Variante, 'default' fuer
// die Grundbelegung einer MultiConfig mit Varianten, null = gilt immer.
const BELEGUNG = /^(SubHarvestableMultiConfigRecord|SubHarvestableConfigRecord|HarvestablePreset|HarvestableProviderPreset|HarvestableClusterPreset|HarvestableSetup)$/;
const kinder = new Map(); // id -> Set(id)
const eltern = new Map();
const bedingung = new Map(); // `${a}>${b}` -> null (gilt immer) | Set(bed)
const kante = (a, b, bed = null) => {
  if (!a || !b || a === b) return;
  if (!kinder.has(a)) kinder.set(a, new Set()); kinder.get(a).add(b);
  if (!eltern.has(b)) eltern.set(b, new Set()); eltern.get(b).add(a);
  const k = `${a}>${b}`;
  if (bed == null) bedingung.set(k, null);
  else if (bedingung.get(k) !== null) { if (!bedingung.has(k)) bedingung.set(k, new Set()); bedingung.get(k).add(bed); }
};
const varianten = new Map(); // MultiConfig id -> [{ name, tags:[tag] }]
const mitGrund = new Map(); // MultiConfig id mit Varianten -> hat defaultConfig
// MultiConfig id mit Varianten -> ignoreAttachableTagsForTaggedConfigs gesetzt.
// Ohne die Marke zaehlten bei der Wahl einer Variante auch die Tags der Entity
// selbst; das ist nicht ausgewertet (Abschnitt 8: dann waehlt sie nichts).
const mitMarke = new Map();
function variantenVon(owner, o) {
  if (varianten.has(owner)) throw new Error(`${kurz(byId.get(owner))}: zwei Variantenlisten unter einer Belegung — die Spawnpunkte waeren nicht eindeutig zuzuordnen`);
  mitMarke.set(owner, alsMarke(o.ignoreAttachableTagsForTaggedConfigs) === true);
  varianten.set(owner, o.taggedConfigs.map((tc) => {
    const tl = tc?.tagList;
    if (tl && tl.__type !== 'HarvestableTagListTagEditor') throw new Error(`${kurz(byId.get(owner))}: Variante „${tc?.name}" nennt ihre Tags als ${tl.__type} — dieser Vergleich ist nicht nachgemessen`);
    // Eine Kennung, die zu keinem Tag-Record fuehrt (leer, verwaist oder ein
    // Record anderer Art), faellt weg; die Variante gilt dann als unklar
    // (loot-varianten.mjs, Lesart „leer"). Spawnpunkte tragen nur Tag-Records
    // (tagGuid), eine solche Kennung passte sonst still nie.
    const roh = Array.isArray(tl?.tags) ? tl.tags : [];
    const tags = roh.map(refId).filter((id) => id && byId.get(id) && sName(byId.get(id)) === 'Tag');
    return { name: tc?.name || null, tags, unklar: tags.length < roh.length, laenge: roh.length };
  }));
  mitGrund.set(owner, Boolean(o.defaultConfig));
}
const pfRecord = (id) => { const r = byId.get(id); return r && sName(r) === 'PoolFilterRecord' ? rd(r) : null; };
// Behaelter-Wege: Nennt ein Slot einen Behaelter (Preset) und fuehrt selbst
// einen poolFilter oder eine eigene Tabelle, gelten die Tabellen der
// Behaelter-Entity dort nur, wie der Slot sie fuehrt: mit seinem Filter bzw.
// (eigene Tabelle) gar nicht. Ob Filter oder eigene Tabelle auch fuer das
// gelten, was tiefer unter dem Behaelter haengt, ist nicht belegt. Darum
// klettert kein Slot unter dem Behaelter (der eigene der Entity wie jeder
// tiefere) ueber eine solche Kante zum Ort: sonst kaeme, was der Filter
// ausschliesst, von unten wieder herein. Offen ist eine Kante, sobald ein
// Slot ohne Filter und ohne eigene Tabelle den Behaelter nennt, und nur unter
// dessen Bedingung (Variante, Grundbelegung oder immer): sonst oeffnete der
// bare Slot einer Variante den Weg auch fuer die gefilterte einer anderen.
const wegOffen = new Map(); // `${owner}>${preset}` -> { a, b, immer: boolean, beds: Set }
const wegVermerk = (a, b, bed, offen) => {
  const k = `${a}>${b}`;
  if (!wegOffen.has(k)) wegOffen.set(k, { a, b, immer: false, beds: new Set() });
  const w = wegOffen.get(k);
  if (offen) { if (bed == null) w.immer = true; else w.beds.add(bed); }
};
// Bedingungen, unter denen ein Slot ueber a>b klettern darf: null = wie die
// Kante selbst (kein Slot nennt den Behaelter dort),
// 'immer', oder die offenen Bedingungen.
const wegFrei = (a, b) => { const w = wegOffen.get(`${a}>${b}`); return !w ? null : w.immer ? 'immer' : w.beds; };
const slots = []; // { owner, stufe, bed, behaelter (preset id|null), tabs: Map(table -> [poolFilter]), lose: itemId|null, entitaet? }
let slotTabellenUnbekannt = 0;
function slotsIn(owner, o, stufe, bed) {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) { for (const x of o) slotsIn(owner, x, stufe, bed); return; }
  // MultiConfig: je benannter Variante ("GRADE D - COMMON", "Ship Weapon S5 Rare" …)
  if (Array.isArray(o.taggedConfigs)) {
    const mitVarianten = o.taggedConfigs.length > 0;
    if (mitVarianten) variantenVon(owner, o);
    o.taggedConfigs.forEach((tc, n) => {
      kante(owner, refId(tc?.subConfig?.subConfigRef), n);
      slotsIn(owner, tc?.subConfig, tc?.name || stufe, n);
    });
    // Grundbelegung: ohne Varianten gilt sie ueberall, mit Varianten nur auf
    // Spawnpunkten, die keine Variante waehlen.
    const grund = mitVarianten ? 'default' : bed;
    kante(owner, refId(o.defaultConfig?.subConfigRef), grund);
    slotsIn(owner, o.defaultConfig, stufe, grund);
    return;
  }
  if (Array.isArray(o.subHarvestables)) {
    for (const h of o.subHarvestables) {
      const preset = refId(h?.harvestable);
      const lose = refId(h?.harvestableEntityClass);
      const pf = h?.lootConfig?.lootConstraints?.poolFilter ?? null;
      // Tabelle -> poolFilter, die alle gelten (der des Slots, bei Tabellen der
      // Behaelter-Entity auch deren eigener)
      const eigene = [h?.lootConfig?.lootTable, h?.lootConfig?.lootTableV3].filter((v) => v != null);
      const tabs = new Map(eigene.map(refId).filter((g) => g && tabArch.has(g)).map((g) => [g, pf ? [pf] : []]));
      // Nennt der Slot eine Tabelle, die keine bekannte ist (verwaiste
      // Kennung, anderer Record, eingebettete Form), fuehrt er sie trotzdem
      // selbst: ihr Inhalt ist unbekannt (nichts daraus), und die Tabellen der
      // Behaelter-Entity gelten dort nicht.
      if (eigene.some((v) => !tabArch.has(refId(v)))) slotTabellenUnbekannt++;
      if (preset) { kante(owner, preset, bed); wegVermerk(owner, preset, bed, !pf && !eigene.length); }
      if (!eigene.length && preset) {
        // Behaelter ohne Tabelle im Slot: die Entity des Presets kann eine eigene haben.
        const ent = refId(byId.get(preset) && presetEntity.get(preset));
        if (ent && entTabs.has(ent)) for (const [t, epf] of entTabs.get(ent)) tabs.set(t, [pf, epf].filter(Boolean));
      }
      if (tabs.size || (lose && items.has(lose))) {
        slots.push({ owner, stufe: stufe ?? null, bed, behaelter: preset, tabs, lose: lose && items.has(lose) ? lose : null });
      }
    }
  }
  for (const [k, v] of Object.entries(o)) if (k !== 'subHarvestables' && k !== 'taggedConfigs' && v && typeof v === 'object') slotsIn(owner, v, stufe, bed);
}
const presetEntity = new Map(); // HarvestablePreset id -> entityClass ref
const belegRecs = db.records.filter((r) => BELEGUNG.test(sName(r)));
const belegDaten = new Map();
for (const r of belegRecs) {
  let o; try { o = rd(r); } catch { continue; }
  belegDaten.set(r.id, o);
  if (sName(r) === 'HarvestablePreset') presetEntity.set(r.id, o?.entityClass ?? null);
}
for (const r of belegRecs) {
  const o = belegDaten.get(r.id);
  if (!o) continue;
  slotsIn(r.id, o, null, null);
  // Provider/Cluster nennen ihre Presets in eigenen Listen (harvestables[].harvestable …)
  if (!/^SubHarvestable/.test(sName(r))) for (const g of refsIn(o)) if (belegDaten.has(g)) kante(r.id, g);
}
// Entities mit eigener Tabelle, die direkt als Preset-Entity dienen, sind
// Kinder ihres Presets; direkt im Level stehende kommen ueber den Scan.
for (const [pid, ent] of presetEntity) { const e = refId(ent); if (e && entTabs.has(e)) kante(pid, e); }
for (const [eid, tabs] of entTabs) {
  slots.push({ owner: eid, stufe: null, bed: null, behaelter: eid, tabs: new Map([...tabs].map(([t, epf]) => [t, epf ? [epf] : []])), lose: null, entitaet: true });
}
const mitPoolFilter = slots.filter((s) => [...s.tabs.values()].some((pfs) => pfs.length)).length;
console.log(`Slots mit Loot: ${slots.length} (mit poolFilter ${mitPoolFilter}), Kanten: ${[...kinder.values()].reduce((n, s) => n + s.size, 0)}, MultiConfigs mit Varianten: ${varianten.size} (${sek()})`);
// Selbstauskunft: nur Wege zu einem Behaelter, unter dem (direkt oder tiefer,
// Kanten ohne Bedingung gezaehlt) ein Slot haengt; nur dort trifft die Sperre.
const ueberSlots = new Set(slots.map((s) => s.owner));
for (const st = [...ueberSlots]; st.length;) for (const p of eltern.get(st.pop()) || []) if (!ueberSlots.has(p)) { ueberSlots.add(p); st.push(p); }
const wegeAlle = [...wegOffen.values()].filter((w) => ueberSlots.has(w.b));
const wegeGesperrt = wegeAlle.filter((w) => !w.immer && !w.beds.size).length;
const wegeTeil = wegeAlle.filter((w) => {
  if (w.immer || !w.beds.size) return false;
  const alle = bedingung.get(`${w.a}>${w.b}`);
  return alle == null || [...alle].some((x) => !w.beds.has(x));
}).length;
console.log(`Behaelter-Wege mit Slots darunter: ${wegeAlle.length}, fuer diese Slots gesperrt ${wegeGesperrt}, nur unter einem Teil der Bedingungen offen ${wegeTeil}; Slots mit unbekannter eigener Tabelle: ${slotTabellenUnbekannt}`);

/* ---------------- 6) Orte: socpaks scannen ---------------- */
// Harvestable-Entities (Belegung + objectContainer), Spawnpunkte mit Tags,
// Kind-socpaks; dazu Behaelter-Entities per Klassenname in Text-.entxml.
const zielGuid = new Map();
for (const r of belegRecs) zielGuid.set(kanon(r.id), r.id);
const zielKlasse = new Map();
for (const eid of entTabs.keys()) zielKlasse.set(kurz(byId.get(eid)).toLowerCase(), eid);
const tagGuid = new Map();
for (const r of db.records) if (sName(r) === 'Tag') tagGuid.set(kanon(r.id), r.id);
const KLASSERX = /EntityClass="([^"]+)"/g;
const KINDRX = /(?:data[\\/])?objectcontainers[\\/][^"<>\s]*?\.socpak/gi;
const normPfad = (p) => p.toLowerCase().replace(/\\/g, '/').replace(/^data\//, '').replace(/^objectcontainers\//, '');
// Tags eines Spawnpunkts; null, wenn sie nicht lesbar sind (Attribut tags
// bzw. Element <Tags> fehlt, oder eine Kennung fuehrt zu keinem Tag): ein
// solcher Punkt waehlt weder eine Variante noch die Grundbelegung (Zahl in
// meta.counts.spawnpunkteUnlesbar). Ein leeres tags="" bzw. <Tags/> ist lesbar.
const tagsAus = (ids) => { const t = ids.map((g) => tagGuid.get(g)); return t.every(Boolean) ? new Set(t) : null; };
const tagsAusListe = (s) => (s == null ? null : tagsAus(String(s).split(',').map((g) => g.trim().toLowerCase()).filter(Boolean)));
const tagsDerEntity = (n) => {
  const listen = n.children.filter((c) => c.tag === 'Tags');
  return listen.length ? tagsAus(listen.flatMap((c) => c.children.map((t) => String(t.attr.TagId || '').toLowerCase()))) : null;
};
// Harvestable-Entity: welche Belegung (looseSubConfigBase) fuellt welchen objectContainer?
function harvestableEntity(x) {
  let base = null;
  const oc = [];
  const walk = (n) => {
    if (n.attr.__type === 'HarvestableParams') base = n.children.find((c) => c.tag === 'looseSubConfigBase') ?? { attr: {} };
    if (n.attr.__type === 'SObjectContainerComponentParams' && n.attr.objectContainer) oc.push(normPfad(n.attr.objectContainer));
    for (const c of n.children) if (c.tag !== 'Entity') walk(c);
  };
  walk(x);
  if (!base) return null;
  const g = base.attr.multiConfigRef ?? base.attr.subConfigRef ?? null;
  // Die Marke steht an der MultiConfig (mitMarke). Angenommen, eine .entxml
  // speichert nur, was von der Entity-Klasse abweicht (nicht nachgemessen):
  // der Wert an der Platzierung ist ihr eigenes Attribut, die Klasse
  // (markeDerKlasse, Abschnitt 8) nur, wenn die .entxml ihn nicht selbst
  // nennt (4.10.3: keine). Ob dieser Wert den der MultiConfig ersetzt, ist
  // nicht belegt: steht er auf „aus", waehlt die Platzierung nichts. Ist die
  // Klasse nicht aufloesbar, waehlt die Platzierung auch mit eigenem Attribut
  // nichts.
  const markeOrt = alsMarke(base.attr.ignoreAttachableTagsForTaggedConfigs);
  return { cry: String(x.attr.EntityCryGUID || '').toLowerCase(), ziel: g ? zielGuid.get(g.toLowerCase()) ?? null : null, oc, klasse: x.attr.EntityClass ?? null, markeOrt };
}

const socs = p4k.entries(/objectcontainers[\\/].*\.socpak$/i);
console.log(`socpaks: ${socs.length}`);
const platziert = new Map(); // record id -> Set(socpakPfad)
const treffer = (id, pfad) => { if (!platziert.has(id)) platziert.set(id, new Set()); platziert.get(id).add(pfad); };
const kindSoc = new Map();   // socpakPfad -> Set(kindPfad)
const spawn = new Map();     // socpakPfad -> [{ tags:Set, huelle:Set } | null]
let unlesbarN = 0;
const punkt = (pfad, tags) => {
  if (!spawn.has(pfad)) spawn.set(pfad, []);
  if (tags == null) unlesbarN++;
  spawn.get(pfad).push(tags == null ? null : { tags, huelle: mitVorfahren(tags, elternVon) });
};
// Zaun: objectContainer jeder Harvestable-Entity, die in einem socpak steht
// (auch ohne lesbare Belegung oder mit Belegung aus der Klasse). Ihre
// Spawnpunkte fuellt sie selbst, nie die umschliessende Platzierung.
const zaun = new Map();      // socpakPfad -> Set(objectContainer)
const umzaeunt = (pfad, oc) => { if (!zaun.has(pfad)) zaun.set(pfad, new Set()); zaun.get(pfad).add(oc); };
// Eine Entity, deren objectContainer nicht gelesen ist: jedes Kind-socpak,
// das ihr Text nennt, bleibt fuer die umschliessende Platzierung umzaeunt.
const kinderUmzaeunen = (pfad, text) => { for (const m of text.matchAll(KINDRX)) { const k = normPfad(m[0]); if (k !== pfad) umzaeunt(pfad, k); } };
const plaetze = [];          // { soc, ziel, oc: [socpakPfad], klasse: EntityClass|null, markeOrt: boolean|null, fuellt?, nr? } je Harvestable-Entity mit bekannter Belegung
let dateien = 0, fehler = 0, i = 0, entities = 0, ohneZiel = 0, punkteN = 0, ausKlasse = 0, ohneContainer = 0;
const fehlerOrte = []; // die ersten unlesbaren socpaks/Dateien fuer die Abbruchmeldung
const fehlerBei = (wo) => { fehler++; if (fehlerOrte.length < 5) fehlerOrte.push(wo); };
for (const e of socs) {
  if (++i % 1000 === 0) console.log(`  ${i}/${socs.length} socpaks (${sek()})`);
  const pfad = normPfad(e.name);
  let files; try { files = readZip(p4k.extract(e)); } catch { fehlerBei(pfad); continue; }
  const kids = new Set();
  const komponenten = new Set(), gelesen = new Set(), entxmlOhne = [], entxmlFehler = [];
  for (const [name, get] of files) {
    if (/\.(cgf|cga|cgam|cgfm|dds|\d+|skin|chr|cdf|mtl|png|tif)$/i.test(name)) continue;
    let b; try { b = get(); } catch { fehlerBei(`${pfad}:${name}`); continue; }
    const s = b.toString('latin1');
    const bin = s.startsWith('CryXmlB');
    dateien++;
    for (const m of s.matchAll(KINDRX)) { const k = normPfad(m[0]); if (k !== pfad) kids.add(k); }
    if (/metadata[\\/]entitycomponentslotspawnpoint\.xml$/i.test(name)) {
      let tagListen;
      try {
        tagListen = bin ? parseCryXml(b).children.map((c) => c.attr.tags)
          : [...s.matchAll(/<Entity\b[^>]*>/g)].map((m) => /\btags="([^"]*)"/.exec(m[0])?.[1]);
      } catch { fehlerBei(`${pfad}:${name}`); continue; }
      for (const t of tagListen) { punkt(pfad, tagsAusListe(t)); punkteN++; }
    } else if (/metadata[\\/][^\\/]+[\\/]harvestablecomponent\.xml$/i.test(name)) {
      let guids;
      try { guids = bin ? parseCryXml(b).children.map((c) => c.attr.CryGUID) : [...s.matchAll(/CryGUID="([^"]+)"/g)].map((m) => m[1]); } catch { fehlerBei(`${pfad}:${name}`); continue; }
      for (const g of guids) if (g) komponenten.add(g.toLowerCase());
    } else if (/\.soc$/i.test(name) && s.includes('HarvestableTagPoint')) {
      for (let at = b.indexOf('CryXmlB'); at >= 0; at = b.indexOf('CryXmlB', at + 7)) {
        let x; try { x = parseCryXml(b.subarray(at, at + b.readUInt32LE(at + 8))); } catch { fehlerBei(`${pfad}:${name}@${at}`); continue; }
        const walk = (n) => {
          if (n.tag === 'Entity' && n.attr.EntityClass === 'HarvestableTagPoint') { punkt(pfad, tagsDerEntity(n)); punkteN++; }
          for (const c of n.children) walk(c);
        };
        walk(x);
      }
    } else if (/\.entxml$/i.test(name)) {
      if (!bin && s.includes('HarvestableParams')) {
        // Eine Platzierung in Text-XML liest der Scan nicht: unbekannte Form.
        fehlerBei(`${pfad}:${name} (Text-.entxml mit HarvestableParams)`); kinderUmzaeunen(pfad, s); entxmlFehler.push(s); continue;
      } else if (bin && s.includes('HarvestableParams')) {
        let h; try { h = harvestableEntity(parseCryXml(b)); } catch { fehlerBei(`${pfad}:${name}`); kinderUmzaeunen(pfad, s); entxmlFehler.push(s); continue; }
        if (h) {
          entities++;
          gelesen.add(h.cry);
          for (const oc of h.oc) umzaeunt(pfad, oc);
          // Kein objectContainer gelesen (etwa unter einer verschachtelten
          // Entity): jedes Kind-socpak, das die Datei nennt, umzaeunen.
          if (!h.oc.length) { ohneContainer++; kinderUmzaeunen(pfad, s); }
          if (h.ziel) plaetze.push({ soc: pfad, ziel: h.ziel, oc: h.oc, klasse: h.klasse, markeOrt: h.markeOrt }); else ohneZiel++;
        }
      } else entxmlOhne.push(s);
      for (const m of s.matchAll(KLASSERX)) { const id = zielKlasse.get(m[1].toLowerCase()); if (id) treffer(id, pfad); }
    }
  }
  for (const g of komponenten) {
    if (gelesen.has(g)) continue;
    // Schon als Lesefehler gezaehlt und umzaeunt (Text-.entxml oder unlesbar).
    if (entxmlFehler.some((t) => t.toLowerCase().includes(g))) continue;
    // Entity ohne eigene HarvestableParams: die Belegung steht in ihrer Klasse
    // (4.10.3: drei Fleet-Week-2022-Kisten auf Orison). Nicht ausgewertet, nur gezaehlt.
    const texte = entxmlOhne.filter((t) => t.toLowerCase().includes(g));
    if (texte.length) {
      ausKlasse++;
      // Ihr objectContainer ist nicht gelesen: jedes Kind-socpak, das ihr
      // Text nennt, bleibt fuer die umschliessende Platzierung umzaeunt.
      for (const t of texte) kinderUmzaeunen(pfad, t);
    } else {
      fehlerBei(`${pfad}: Harvestable-Komponente ${g} ohne gelesene Entity`);
      // Welche Datei sie traegt, ist unbekannt: alle Kinder dieses socpaks
      // umzaeunen (wirkt nur unter --trotz-lesefehler).
      for (const k of kids) umzaeunt(pfad, k);
    }
  }
  kindSoc.set(pfad, kids);
}
p4k.close();
console.log(`Scan fertig: ${dateien} Dateien, ${fehler} Fehler, ${entities} Harvestable-Entities (${plaetze.length} mit Belegung, ${ohneZiel} ohne, ${ohneContainer} ohne gelesenen objectContainer; ${ausKlasse} weitere mit Belegung aus der Klasse, nicht ausgewertet), ${punkteN} Spawnpunkte in ${spawn.size} socpaks, davon ${unlesbarN} mit unlesbaren Tags (${sek()})`);
// Ein unlesbares socpak nimmt seine Belegungen und Kind-socpaks still mit; die
// Klinken in verify:loot-fundorte sehen den Verlust einzelner Orte nicht.
if (fehler && !argv.includes('--trotz-lesefehler')) {
  console.error(`Abbruch: ${fehler} Lesefehler im Scan, z. B. ${fehlerOrte.join(', ')}${fehler > fehlerOrte.length ? ' …' : ''} — nichts geschrieben.`);
  console.error('Erst den Leser reparieren. Bewusst trotzdem schreiben: node scripts/datamine-loot.mjs --trotz-lesefehler, danach npm run apply:loot-fundorte (die Zahl steht dann in meta.counts.scanFehler).');
  process.exit(1);
}

/* ---------------- 7) Welt-Wurzeln ---------------- */
// Wurzeln der Welt: Himmelskoerper und Systeme, Levski, Stationen.
// Arena-Commander-/Star-Marine-Karten (ea/) und Editor-Setups zaehlen nicht.
function wurzelVon(p) {
  let m;
  if ((m = /^pu\/system\/(stanton|pyro|nyx)\/([a-z0-9_]+)\.socpak$/.exec(p))) return `${m[1]}/${m[2]}`;
  if ((m = /^pu\/system\/(stanton|pyro|nyx)\.socpak$/.exec(p))) return `${m[1]}/${m[1]}`;
  return null;
}
// Fuer jeden socpak: welche Welt-Wurzeln erreichen ihn (BFS von den Wurzeln abwaerts).
const erreicht = new Map(); // pfad -> Set(wurzel)
for (const [p] of kindSoc) {
  const w = wurzelVon(p);
  if (!w) continue;
  const stack = [p];
  const gesehen = new Set([p]);
  while (stack.length) {
    const cur = stack.pop();
    if (!erreicht.has(cur)) erreicht.set(cur, new Set());
    erreicht.get(cur).add(w);
    for (const k of kindSoc.get(cur) || []) if (!gesehen.has(k)) { gesehen.add(k); stack.push(k); }
  }
}
console.log(`Welt-Wurzeln: ${new Set([...erreicht.values()].flatMap((s) => [...s])).size}, erreichte socpaks: ${erreicht.size} (${sek()})`);
// Die System-Wurzel erreicht alles, auch was auf einem Himmelskoerper steht.
// Sie zaehlt deshalb nur, wo kein Koerper desselben Systems den Container
// erreicht: dann steht er im All (Station, Asteroidenbasis).
const istSystemWurzel = (w) => { const [s, k] = w.split('/'); return k === s || k === `${s}system`; };
function wurzelnVon(p) {
  const alle = [...(erreicht.get(p) || [])];
  return alle.filter((w) => !istSystemWurzel(w) || !alle.some((x) => !istSystemWurzel(x) && x.split('/')[0] === w.split('/')[0]));
}

/* ---------------- 8) Varianten: was waehlen die Spawnpunkte? ---------------- */
// Spawnpunkte unter einem objectContainer, Kind-socpaks eingeschlossen. Ein
// Kind, das selbst objectContainer einer Harvestable-Entity im Teilbaum ist,
// fuellt deren Belegung, nicht diese (Zaun, auch fuer Entities ohne lesbare
// Belegung).
function punkteUnter(oc) {
  const out = [];
  const gesehen = new Set([oc]);
  const stack = [oc];
  while (stack.length) {
    const p = stack.pop();
    for (const pt of spawn.get(p) || []) out.push(pt);
    const fremd = zaun.get(p) || new Set();
    for (const k of kindSoc.get(p) || []) if (!gesehen.has(k) && !fremd.has(k)) { gesehen.add(k); stack.push(k); }
  }
  return out;
}
// Je Platzierung einer MultiConfig mit Varianten: gewaehlte Varianten und ob
// ein Punkt keine fand (dort gilt die Grundbelegung, falls es eine gibt).
const wahl = new Map(); // MultiConfig id -> { varianten:Set(n), grund:boolean }
let gleichstandN = 0, uneinigN = 0, unlesbarGezaehlt = 0;
const uneinigNachN = { unterTags: 0, wahl: 0, leer: 0 };
// Marke an der Entity-Klasse einer Platzierung: das Feld an jeder
// looseSubConfigBase ihrer EntityClassDefinition-Records (gleicher Kurzname,
// Verweise nicht verfolgt). Gesehen ist eine looseSubConfigBase nur als
// Struct-Instanz (kein Array, kein Verweis {__ref}, kein WeakPointer {__weak},
// kein Zyklus-Platzhalter {__cycle}, nicht null); nur dort wird das Feld
// gelesen. Ergebnis:
//   undefined = nicht aufloesbar: kein Record mit dem Namen, ein Lesefehler,
//               ein Record ohne gesehene looseSubConfigBase oder eine in
//               anderer Form (die Platzierung waehlt dann nichts);
//   null      = gesehen, Feld fehlt (4.10.3 bei allen drei Klassen: ihre
//               looseSubConfigBase ist ein SubHarvestableConfigRef);
//   false     = an mindestens einer Stelle aus, sonst true.
const klassenNachName = new Map();
for (const r of db.records) {
  if (sName(r) !== 'EntityClassDefinition') continue;
  const k = kurz(r).toLowerCase();
  if (!klassenNachName.has(k)) klassenNachName.set(k, []);
  klassenNachName.get(k).push(r);
}
const markeKlasse = new Map(); // Kurzname -> { wert, mehrdeutig, lesefehler }
function klasseLesen(k) {
  const recs = klassenNachName.get(k) ?? [];
  const info = { wert: recs.length ? null : undefined, mehrdeutig: recs.length > 1, lesefehler: false };
  const werte = [];
  for (const r of recs) {
    let o;
    try { o = rd(r, 12); } catch { info.lesefehler = true; info.wert = undefined; continue; }
    let gesehen = 0, andereForm = 0;
    const suche = (x) => {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) { for (const y of x) suche(y); return; }
      for (const [key, v] of Object.entries(x)) {
        if (key === 'looseSubConfigBase') {
          // Nur eine Struct-Instanz zaehlt: kein Array, kein Verweis, kein
          // WeakPointer ({__weak}) und kein Zyklus-Platzhalter ({__cycle}).
          if (v && typeof v === 'object' && !Array.isArray(v) && !v.__ref && !('__weak' in v) && !('__cycle' in v)) {
            gesehen++;
            const m = alsMarke(v.ignoreAttachableTagsForTaggedConfigs);
            if (m != null) werte.push(m);
          } else andereForm++;
        }
        if (v && typeof v === 'object' && !v.__ref) suche(v);
      }
    };
    suche(o);
    // Alle Records lesen (kein Abbruch), damit ein Lesefehler in einem
    // spaeteren Record mitgezaehlt wird.
    if (!gesehen || andereForm) info.wert = undefined;
  }
  if (info.wert === null && werte.length) info.wert = werte.every(Boolean);
  return info;
}
function markeDerKlasse(name) {
  const k = String(name ?? '').toLowerCase();
  if (!markeKlasse.has(k)) markeKlasse.set(k, klasseLesen(k));
  return markeKlasse.get(k).wert;
}
// Je Platzierung an einer MultiConfig mit Varianten (nur diese zaehlen hier):
let mitVariantenN = 0, ohneMarkeN = 0, klasseAusN = 0, klasseUnbekanntN = 0, eigeneMarkeN = 0;
for (const p of plaetze) {
  const vs = varianten.get(p.ziel);
  if (!vs) continue;
  if (!wahl.has(p.ziel)) wahl.set(p.ziel, { varianten: new Set(), grund: false });
  mitVariantenN++;
  const mk = markeDerKlasse(p.klasse);
  // Eigene Zaehler, keine Aufteilung von ohneMarkeN: klasseUnbekanntN liegt
  // ganz darin, klasseAusN und eigeneMarkeN nur zum Teil (klasseAusN zaehlt
  // auch, wo ein „an" in der .entxml die Klasse schlaegt).
  if (mk === false) klasseAusN++;
  if (mk === undefined) klasseUnbekanntN++;
  if (p.markeOrt != null) eigeneMarkeN++;
  // Wert an der Platzierung: das Attribut der .entxml; nur wenn sie ihn nicht
  // selbst nennt, der der Klasse. null (keiner nennt ihn) laesst allein die
  // MultiConfig entscheiden; eine nicht aufloesbare Klasse waehlt nie.
  const amOrt = p.markeOrt ?? mk ?? null;
  if (!mitMarke.get(p.ziel) || amOrt === false || mk === undefined) { p.fuellt = { varianten: new Set(), grund: false }; ohneMarkeN++; continue; }
  const { gewaehlt, ohneTreffer, gleichstand, uneinig, unlesbar, uneinigNach } = waehleVarianten(vs, p.oc.flatMap((oc) => punkteUnter(oc)));
  gleichstandN += gleichstand;
  uneinigN += uneinig;
  unlesbarGezaehlt += unlesbar;
  for (const d of Object.keys(uneinigNachN)) uneinigNachN[d] += uneinigNach[d];
  p.fuellt = { varianten: gewaehlt, grund: ohneTreffer > 0 && mitGrund.get(p.ziel) };
  const w = wahl.get(p.ziel);
  for (const n of gewaehlt) w.varianten.add(n);
  w.grund ||= p.fuellt.grund;
}
const giltBed = (m, bed) => bed == null || (bed === 'default' ? wahl.get(m)?.grund === true : wahl.get(m)?.varianten.has(bed) === true);
const kanteGilt = (a, b) => { const bed = bedingung.get(`${a}>${b}`); return bed == null || [...bed].some((x) => giltBed(a, x)); };
// Eine Platzierung, an der nichts gewaehlt wird, ist kein Ort ihrer Belegung.
const fuelltEtwas = (p) => !p.fuellt || p.fuellt.varianten.size > 0 || p.fuellt.grund;
for (const p of plaetze) if (fuelltEtwas(p)) treffer(p.ziel, p.soc);
let variantenN = 0, variantenGewaehlt = 0, variantenUnklar = 0, enger = 0;
const engerBel = new Set();
console.log('MultiConfigs mit Varianten im Level (Platzierungen fuellend/gesamt, Varianten gewaehlt/gesamt, Grundbelegung):');
for (const [m, vs] of [...varianten].sort((a, b) => kurz(byId.get(a[0])).localeCompare(kurz(byId.get(b[0]))))) {
  const pl = plaetze.filter((p) => p.ziel === m);
  if (!pl.length) continue;
  const w = wahl.get(m);
  variantenN += vs.length;
  variantenUnklar += vs.filter((v) => v.unklar).length;
  variantenGewaehlt += w.varianten.size;
  // Varianten, die nur an einem Teil der Orte ihrer Belegung gewaehlt werden
  // (ihre Items bekommen in Abschnitt 10 einen eigenen Schluessel).
  const voll = pl.filter(fuelltEtwas);
  const alle = new Set(voll.flatMap((p) => wurzelnVon(p.soc)));
  for (const n of w.varianten) {
    const nur = new Set(voll.filter((p) => p.fuellt.varianten.has(n)).flatMap((p) => wurzelnVon(p.soc)));
    if (nur.size < alle.size) { enger++; engerBel.add(kurz(byId.get(m))); }
  }
  console.log(`  ${kurz(byId.get(m))}: ${voll.length}/${pl.length}, ${w.varianten.size}/${vs.length}, ${mitGrund.get(m) ? (w.grund ? 'ja' : 'nie') : '—'}`);
}
console.log(`Varianten gewaehlt: ${variantenGewaehlt} von ${variantenN} (unklare Varianten ${variantenUnklar}); Spawnpunkte je Platzierung (ein Punkt unter mehreren Platzierungen zaehlt mehrfach), an denen die Lesarten uneins sind: ${uneinigN} (es kippt, mehrfach moeglich: Unter-Tags ${uneinigNachN.unterTags}, spezifischste/erste ${uneinigNachN.wahl}, Varianten ohne oder mit unklaren Tags ${uneinigNachN.leer}; mit Gleichstand ${gleichstandN}), mit unlesbaren Tags ${unlesbarGezaehlt}; Varianten nur an einem Teil der Himmelskoerper ihrer Belegung: ${enger} (${[...engerBel].join(', ') || '—'})`);
const klassenGesehen = [...new Set(plaetze.filter((p) => varianten.has(p.ziel)).map((p) => String(p.klasse ?? '').toLowerCase()))].map((k) => markeKlasse.get(k));
const klassenMehrdeutig = klassenGesehen.filter((i) => i.mehrdeutig).length;
const klassenLesefehler = klassenGesehen.filter((i) => i.lesefehler).length;
console.log(`Marke ignoreAttachableTagsForTaggedConfigs, je Platzierung an einer MultiConfig mit Varianten (${mitVariantenN}): waehlen ihretwegen nichts ${ohneMarkeN}. Eigene Zaehler, keine Aufteilung davon (nicht aufloesbar liegt ganz darin, die anderen nur zum Teil): Entity-Klasse auf aus ${klasseAusN}; Entity-Klasse nicht aufloesbar ${klasseUnbekanntN}; eigene Marke an der Platzierung ${eigeneMarkeN}. Klassen dieser Platzierungen: ${klassenGesehen.length}, mehrdeutig ${klassenMehrdeutig}, mit Lesefehler ${klassenLesefehler}`);

/* ---------------- 9) Orte je Belegung (nach unten vererbt) ---------------- */
const ortDirekt = new Map(); // id -> { socpaks:Set, wurzeln:Map(w->n) }
for (const [id, socpaks] of platziert) {
  const w = new Map();
  for (const p of socpaks) for (const x of wurzelnVon(p)) w.set(x, (w.get(x) || 0) + 1);
  ortDirekt.set(id, { socpaks, wurzeln: w });
}
// Eine Kante zaehlt, wenn ihre Bedingung gilt; fuer einen Slot (sperre)
// nicht ueber einen gesperrten Behaelter-Weg. Ohne sperre nur zum Vergleich
// (wem erst die Sperre den Ort nimmt) und fuer variantenUnterOrt.
const geht = (p, x, sperre) => {
  if (!kanteGilt(p, x)) return false;
  const frei = sperre ? wegFrei(p, x) : null;
  return frei == null || frei === 'immer' || [...frei].some((b) => giltBed(p, b));
};
// Varianten nur im Kopf einer platzierten Belegung (gemessen 29.11.2026):
// haengt eine MultiConfig mit Varianten ueber eine geltende Kante unter
// einer anderen Belegung mit Ort, waehlte sie dort an Spawnpunkten, die
// dieser Lauf nicht ausrechnet; erzeugendePlaetze gaebe ihren Items dann
// alle Koerper dieses Orts. Abbruch statt still zu breit.
function variantenUnterOrt() {
  const out = [];
  for (const m of varianten.keys()) for (const p of eltern.get(m) || []) {
    if (kanteGilt(p, m) && platzierteVorfahren(p).length) out.push(`${kurz(byId.get(m))} unter ${kurz(byId.get(p))}`);
  }
  return out;
}
// Platzierte Vorfahren eines Knotens (inkl. selbst) ueber Kanten, die gelten.
function platzierteVorfahren(id, sperre = false, gesehen = new Set()) {
  if (gesehen.has(id)) return [];
  gesehen.add(id);
  const out = [];
  if (ortDirekt.has(id)) out.push(id);
  for (const p of eltern.get(id) || []) if (geht(p, id, sperre)) out.push(...platzierteVorfahren(p, sperre, gesehen));
  return [...new Set(out)];
}
// Ohne platzierten Vorfahren: die obersten Vorfahren, ebenfalls nur ueber
// Kanten, die gelten. Sonst landete ein Slot einer nie gewaehlten Variante
// wieder bei ihrer platzierten MultiConfig. Mit sperre (Vorgabe) geht es
// ueber einen gesperrten Behaelter-Weg nicht weiter, und der Knoten davor ist
// kein oberster: der Weg endet dort ohne Ort. Ohne sperre nur zum Vergleich.
function oberste(id, sperre = true, gesehen = new Set()) {
  if (gesehen.has(id)) return [];
  gesehen.add(id);
  const ps = [...(eltern.get(id) || [])].filter((p) => kanteGilt(p, id));
  if (!ps.length) return [id];
  return [...new Set(ps.filter((p) => geht(p, id, sperre)).flatMap((p) => oberste(p, sperre, gesehen)))];
}
// Stufe einer Quelle: die gewaehlten Varianten auf der Kante vom Ort zum
// Slot-Eigentuemer; ist die Kante ein Behaelter-Weg, nur die offenen.
const stufeAuf = (o, owner) => {
  const bed = bedingung.get(`${o}>${owner}`);
  if (!bed) return null;
  const frei = wegFrei(o, owner);
  const namen = [...bed].filter((x) => x !== 'default' && giltBed(o, x) && (frei == null || frei === 'immer' || frei.has(x)))
    .map((x) => varianten.get(o)[x].name).filter(Boolean);
  return namen.length ? namen.join(' | ') : null;
};
// Himmelskoerper folgen der Variante: An welchen Platzierungen eines Ortes mit
// Varianten entsteht ein Slot? An denen, die eine der Varianten (oder die
// Grundbelegung) waehlen, ueber die der Slot am Ort haengt. Varianten stehen
// nur im Kopf einer platzierten MultiConfig (gemessen 29.11.2026: keine ist
// Kind einer anderen Belegung), die Bedingung sitzt also auf der ersten Kante.
const plaetzeVon = new Map(); // Ort-id -> fuellende Platzierungen
plaetze.forEach((p, nr) => { p.nr = nr; if (fuelltEtwas(p)) { if (!plaetzeVon.has(p.ziel)) plaetzeVon.set(p.ziel, []); plaetzeVon.get(p.ziel).push(p); } });
const vorfahrenC = new Map();
function vorfahren(id, sperre = false) {
  const k = `${id}|${sperre}`;
  if (vorfahrenC.has(k)) return vorfahrenC.get(k);
  const out = new Set();
  const stack = [id];
  while (stack.length) {
    const x = stack.pop();
    for (const p of eltern.get(x) || []) if (!out.has(p) && geht(p, x, sperre)) { out.add(p); stack.push(p); }
  }
  vorfahrenC.set(k, out);
  return out;
}
const unterOrt = variantenUnterOrt();
if (unterOrt.length) throw new Error(`MultiConfig mit Varianten unter einer Belegung mit Ort: ${unterOrt.slice(0, 5).join('; ')}${unterOrt.length > 5 ? ' …' : ''} — die Wahl dort ist nicht ausgewertet`);
const mengen = []; const mengeIdx = new Map(); // gleiche Platzierungs-Mengen teilen eine Nummer
// 'alle' oder Nummer einer Menge von Platzierungs-Nummern
function erzeugendePlaetze(o, s) {
  if (!varianten.has(o)) return 'alle';
  let beds;
  if (s.owner === o) beds = new Set([s.bed]);
  else {
    const vf = vorfahren(s.owner, true);
    beds = new Set();
    for (const c of kinder.get(o) || []) {
      if (!(c === s.owner || vf.has(c)) || !geht(o, c, true)) continue;
      // Ueber einen Behaelter-Weg nur die offenen Bedingungen.
      const frei = wegFrei(o, c);
      const b = frei == null ? bedingung.get(`${o}>${c}`) : frei === 'immer' ? null : frei;
      if (b === null) return 'alle';
      for (const x of b) beds.add(x);
    }
  }
  const nrs = (plaetzeVon.get(o) || []).filter((p) => [...beds].some((b) => (b === 'default' ? p.fuellt.grund : p.fuellt.varianten.has(b)))).map((p) => p.nr);
  const k = nrs.join(',');
  if (!mengeIdx.has(k)) { mengeIdx.set(k, mengen.length); mengen.push(nrs); }
  return mengeIdx.get(k);
}

/* ---------------- 10) Quellen und Items ---------------- */
// Quelle = (Ort-Belegung, Stufe, Behaelter). Ort-Belegung ist die platzierte
// Belegung, unter der der Slot haengt; ohne platzierten Vorfahren die oberste
// (dann steht sie nur in Missions-/Arena-Inhalten: ohne Himmelskoerper).
// Die Items eines Slots: alles, was seine Tabellen waehlen koennen und jeder
// ihrer poolFilter zulaesst, dazu das lose liegende Item.
const quellen = [];
const quelleIdx = new Map();
const quelle = (ort, stufe, behaelter) => {
  const k = `${ort}|${stufe ?? ''}|${behaelter ?? ''}`;
  if (!quelleIdx.has(k)) { quelleIdx.set(k, quellen.length); quellen.push({ ort, stufe: stufe ?? null, behaelter: behaelter ?? null }); }
  return quelleIdx.get(k);
};
const tabItemsC = new Map();
const tabItems = (t) => {
  if (!tabItemsC.has(t)) { const s = new Set(); for (const a of tabArch.get(t) || []) for (const it of archItems.get(a) || []) s.add(it); tabItemsC.set(t, s); }
  return tabItemsC.get(t);
};
const poolC = new Map(); // `${t}|${poolFilter…}` -> Set(item)
let poolAus = 0;
function slotItems(s) {
  const out = new Set();
  for (const [t, pfs] of s.tabs) {
    const alle = tabItems(t);
    let erlaubt = alle;
    if (pfs.length) {
      const k = `${t}|${JSON.stringify(pfs)}`;
      if (!poolC.has(k)) {
        const filter = pfs.map((pf) => poolFilterAus(pf, pfRecord));
        poolC.set(k, new Set([...alle].filter((it) => filter.every((f) => poolFilterLaesst(f, items.get(it), TAGREGEL)))));
      }
      erlaubt = poolC.get(k);
      poolAus += alle.size - erlaubt.size;
    }
    for (const it of erlaubt) out.add(it);
  }
  return out;
}
const itemQuellen = new Map(); // item id -> Set(quelleIdx)
const zuQuelle = (it, q) => { if (!itemQuellen.has(it)) itemQuellen.set(it, new Set()); itemQuellen.get(it).add(q); };
const itemOrt = new Map(); // item id -> Map(Ort-id -> 'alle' | Set(Mengen-Nummer))
const zuOrt = (it, o, m) => {
  if (!itemOrt.has(it)) itemOrt.set(it, new Map());
  const om = itemOrt.get(it);
  const bisher = om.get(o);
  if (bisher === 'alle') return;
  if (m === 'alle') om.set(o, 'alle');
  else if (bisher) bisher.add(m);
  else om.set(o, new Set([m]));
};
const loseItems = new Set(), tabellenGenutzt = new Set();
let ohneOrt = 0, slotsNichtGewaehlt = 0, entitaetGesperrt = 0, entitaetOhneOrt = 0, slotsGesperrt = 0, slotsImKreis = 0;
for (const s of slots) {
  if (!giltBed(s.owner, s.bed)) { slotsNichtGewaehlt++; continue; }
  let orte = platzierteVorfahren(s.owner, true);
  // Ein Slot ohne offenen Weg zu einem Ort fuehrt nichts, auch nicht unter dem
  // Knoten vor der Sperre (entitaetGesperrt/slotsGesperrt: wem erst die
  // Sperre den Ort oder den obersten Vorfahren nimmt). Der Slot einer Behaelter-Entity auch nicht als
  // Missions-/Arena-Inhalt: der Preset-Slot traegt die Tabelle dort selbst.
  if (!orte.length) {
    if (platzierteVorfahren(s.owner).length) { if (s.entitaet) entitaetGesperrt++; else slotsGesperrt++; continue; }
    if (s.entitaet) { entitaetOhneOrt++; continue; }
    orte = oberste(s.owner);
    // Leer: erst die Sperre schneidet den Weg nach oben ab, oder die
    // Vorfahren bilden nur einen Kreis ohne obersten Knoten.
    if (!orte.length) { if (oberste(s.owner, false).length) slotsGesperrt++; else slotsImKreis++; continue; }
    ohneOrt++;
  }
  const ausTabellen = s.tabs.size ? slotItems(s) : null;
  for (const t of s.tabs.keys()) tabellenGenutzt.add(t);
  for (const o of orte) {
    // Stufe: steht der Slot direkt in der MultiConfig, traegt er sie selbst;
    // haengt er in einer SubConfig darunter, nennt die Kante die Variante.
    const stufe = s.stufe ?? stufeAuf(o, s.owner);
    const m = erzeugendePlaetze(o, s);
    if (ausTabellen) {
      const q = quelle(o, stufe, s.behaelter && byId.get(s.behaelter) ? kurz(byId.get(s.behaelter)) : null);
      for (const it of ausTabellen) { zuQuelle(it, q); zuOrt(it, o, m); }
    }
    if (s.lose) { zuQuelle(s.lose, quelle(o, stufe, 'lose')); zuOrt(s.lose, o, m); loseItems.add(s.lose); }
  }
}
const itemIds = [...itemQuellen.keys()].sort();
console.log(`Slots nicht gewaehlt (Variante ohne Spawnpunkt): ${slotsNichtGewaehlt}; erst durch die Behaelter-Sperre ohne Ort: Entity-Slots ${entitaetGesperrt}, andere ${slotsGesperrt}; Entity-Slots ganz ohne Ort ${entitaetOhneOrt}; Slots, deren Vorfahren nur einen Kreis bilden, ${slotsImKreis}; vom poolFilter ausgeschlossen (Slot x Tabelle x Item): ${poolAus} (${sek()})`);

// Orte: nur die, die an einer Quelle haengen. Name = Record-Name ohne Struktur.
// Platziert, aber von keiner Welt-Wurzel erreicht: die obersten socpaks nennen,
// unter denen die Belegung steht (Missions-, Arena- oder Event-Inhalte).
const socEltern = new Map();
for (const [p, ks] of kindSoc) for (const k of ks) { if (!socEltern.has(k)) socEltern.set(k, new Set()); socEltern.get(k).add(p); }
function obersteSoc(p, gesehen = new Set()) {
  if (gesehen.has(p)) return [];
  gesehen.add(p);
  const ps = [...(socEltern.get(p) || [])];
  if (!ps.length) return [p];
  return [...new Set(ps.flatMap((x) => obersteSoc(x, gesehen)))];
}
const ortIds = [...new Set(quellen.map((q) => q.ort))];
const ortName = new Map(ortIds.map((id) => [id, byId.get(id) ? kurz(byId.get(id)) : id]));
if (new Set(ortName.values()).size !== ortName.size) throw new Error('Zwei Orte tragen denselben Namen — Schluessel waere nicht eindeutig');
const orte = {};
for (const id of [...ortIds].sort((a, b) => ortName.get(a).localeCompare(ortName.get(b)))) {
  const rec = byId.get(id);
  const d = ortDirekt.get(id);
  const wurzeln = d ? Object.fromEntries([...d.wurzeln].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) : {};
  const o = {
    typ: rec ? sName(rec) : null,
    socpaks: d ? d.socpaks.size : 0,
    wurzeln,
    beispiele: d ? [...d.socpaks].sort().slice(0, 3) : [],
  };
  if (d && !Object.keys(wurzeln).length) o.oberste = [...new Set([...d.socpaks].flatMap((p) => obersteSoc(p)))].sort().slice(0, 4);
  orte[ortName.get(id)] = o;
}
const ortNamen = Object.keys(orte);

// Volle Kette (je Item die Quellen mit Ort, Stufe, Behaelter) nur auf Wunsch:
// zum Nachmessen, nicht fuer die Seite.
const counts = {
  items: itemIds.length,
  itemsLose: loseItems.size,
  quellen: quellen.length,
  tabellen: tabellenGenutzt.size,
  orte: ortNamen.length,
  orteMitWelt: ortNamen.filter((n) => Object.keys(orte[n].wurzeln).length).length,
  slotsOhnePlatzierung: ohneOrt,
  socpaks: socs.length,
  socpakDateien: dateien,
  scanFehler: fehler,
};
if (ROH) {
  const roh = {
    meta: { patch, generated: new Date().toISOString().slice(0, 10), generator: 'scripts/datamine-loot.mjs --roh', counts },
    orte,
    quellen: quellen.map((q) => [ortName.get(q.ort), q.stufe, q.behaelter]),
    // guid -> [Quellen-Indizes]
    items: Object.fromEntries(itemIds.map((id) => [id, [...itemQuellen.get(id)].sort((a, b) => a - b)])),
  };
  writeFileSync(ROH, JSON.stringify(roh) + '\n');
  console.log(`roh geschrieben: ${ROH}`);
}

// Fuer die Seite: je Item die platzierten Belegungen (nur solche mit
// Himmelskoerper oder System), gebuendelt zu Profilen, weil viele Items
// dieselben Orte teilen. Alles sortiert: derselbe Lauf ergibt dieselbe Datei.
// Entsteht ein Item nur an einem Teil der Platzierungen einer Belegung und
// liegen diese auf weniger Himmelskoerpern, steht es unter einem abgeleiteten
// Schluessel "<Belegung>#<kennung>" mit genau diesen Koerpern.
const inWelt = (n) => Object.keys(orte[n].wurzeln).length > 0;
const teilBelegungen = new Map(); // Schluessel -> { basis, teil:Set(wurzel) }
let paareTeil = 0;
const itemBelegungen = new Map();
for (const id of itemIds) {
  const bel = new Set();
  for (const [o, wo] of itemOrt.get(id) || []) {
    const n = ortName.get(o);
    if (!inWelt(n)) continue;
    if (wo === 'alle') { bel.add(n); continue; }
    const teil = new Set([...new Set([...wo].flatMap((m) => mengen[m]))].flatMap((nr) => wurzelnVon(plaetze[nr].soc)));
    if (!teil.size) continue;
    const k = belegungFuer(n, Object.keys(orte[n].wurzeln), teil);
    if (k !== n) {
      paareTeil++;
      const vorher = teilBelegungen.get(k);
      if (vorher && [...vorher.teil].sort().join() !== [...teil].sort().join()) throw new Error(`Kennung ${k} steht fuer zwei Koerper-Mengen`);
      teilBelegungen.set(k, { basis: n, teil });
    }
    bel.add(k);
  }
  if (bel.size) itemBelegungen.set(id, [...bel].sort());
}
// Eintrag einer abgeleiteten Belegung: die Koerper des Teils mit den Zahlen der
// ganzen Belegung, socpaks = Platzierungs-socpaks, die einen dieser Koerper erreichen.
const eintrag = (k) => {
  if (!teilBelegungen.has(k)) return { wurzeln: orte[k].wurzeln, socpaks: orte[k].socpaks };
  const { basis, teil } = teilBelegungen.get(k);
  const d = ortDirekt.get([...ortName].find(([, n]) => n === basis)[0]);
  return {
    wurzeln: Object.fromEntries(Object.entries(orte[basis].wurzeln).filter(([w]) => teil.has(w))),
    socpaks: [...d.socpaks].filter((p) => wurzelnVon(p).some((w) => teil.has(w))).length,
  };
};
console.log(`Himmelskoerper je Variante: ${paareTeil} Item-Belegung-Paare unter ${teilBelegungen.size} abgeleiteten Schluesseln`);
const profilSchluessel = [...new Set([...itemBelegungen.values()].map((b) => JSON.stringify(b)))].sort();
const profilIdx = new Map(profilSchluessel.map((k, i) => [k, i]));
const genutzt = [...new Set([...itemBelegungen.values()].flat())].sort();
const fd = {
  meta: {
    patch,
    generated: new Date().toISOString().slice(0, 10),
    generator: 'scripts/datamine-loot.mjs',
    aussage: 'Ein Item steht unter einer Belegung, wenn ein Slot es per Tags waehlen kann, den das Spiel an einem ihrer Orte auch fuellt: von einer Belegung mit Varianten waehlt ein Spawnpunkt nur, wo alle offenen Lesarten dieselbe Variante waehlen (Tags des Punktes exakt oder samt Unter-Tags, die spezifischste oder die erste passende, eine Variante ohne oder mit unklaren Tags passt immer oder nie), und jeder poolFilter von Slot und Behaelter gilt, auch fuer den Slot der Behaelter-Entity; was unter einem Behaelter haengt, den ein Slot nur gefiltert oder mit eigener Tabelle nennt, zaehlt ueber diesen Slot nicht. Negative Tags schliessen ihre Unter-Tags mit aus, positive gelten exakt. Die Himmelskoerper folgen der Variante: entsteht ein Item nur an einem Teil der Orte einer Belegung, steht es unter <Belegung>#<kennung> mit genau diesen Koerpern. Gezeigt wird nur, was unter jeder offenen Lesart gilt. Gewichte sind bewusst nicht mitgefuehrt: die Aussage ist „kann dort entstehen", nicht „faellt oft".',
    counts: {
      items: itemBelegungen.size,
      itemsOhneWelt: itemIds.length - itemBelegungen.size,
      belegungen: genutzt.length,
      belegungenTeil: genutzt.filter((n) => teilBelegungen.has(n)).length,
      paareTeil,
      profile: profilSchluessel.length,
      belegungenOhneWelt: ortNamen.filter((n) => !inWelt(n)).length,
      slotsOhnePlatzierung: ohneOrt,
      slotsNichtGewaehlt,
      platzierungen: plaetze.length,
      platzierungenOhneFuellung: plaetze.filter((p) => !fuelltEtwas(p)).length,
      platzierungenAusKlasse: ausKlasse,
      // je Platzierung an einer MultiConfig mit Varianten (Marke
      // ignoreAttachableTagsForTaggedConfigs); OhneMarke: waehlt ihretwegen
      // nichts. KlasseAus, KlasseUnbekannt und EigeneMarke sind eigene Zaehler,
      // keine Aufteilung von OhneMarke: KlasseUnbekannt liegt ganz darin, die
      // anderen beiden nur zum Teil:
      platzierungenMitVarianten: mitVariantenN,
      platzierungenOhneMarke: ohneMarkeN,
      platzierungenMitVariantenKlasseAus: klasseAusN,
      platzierungenMitVariantenKlasseUnbekannt: klasseUnbekanntN,
      platzierungenMitVariantenEigeneMarke: eigeneMarkeN,
      // je Entity-Klasse dieser Platzierungen (Kurzname): mehrere Records mit
      // dem Namen (zusammengelegt) bzw. ein Lesefehler (dann nicht aufloesbar):
      klassenMehrdeutig,
      klassenLesefehler,
      entitaetSlotsGesperrt: entitaetGesperrt,
      entitaetSlotsOhneOrt: entitaetOhneOrt,
      slotsGesperrt,
      slotsImKreis,
      slotTabellenUnbekannt,
      behaelterWegeGesperrt: wegeGesperrt,
      behaelterWegeTeil: wegeTeil,
      spawnpunkte: punkteN,
      varianten: variantenN,
      variantenGewaehlt,
      // je Spawnpunkt im Scan:
      spawnpunkteUnlesbar: unlesbarN,
      // je Platzierung x Spawnpunkt (ein Punkt unter mehreren Platzierungen
      // zaehlt mehrfach); uneinigNach: Dimensionen, die kippen (mehrfach moeglich):
      platzierungsPunkteUneinig: uneinigN,
      platzierungsPunkteUneinigNach: uneinigNachN,
      platzierungsPunkteGleichstand: gleichstandN,
      platzierungsPunkteUnlesbar: unlesbarGezaehlt,
      variantenUnklar,
      entitaetenOhneContainer: ohneContainer,
      socpaks: socs.length,
      socpakDateien: dateien,
      scanFehler: fehler,
    },
  },
  belegungen: Object.fromEntries(genutzt.map((n) => [n, eintrag(n)])),
  profile: profilSchluessel.map((k) => JSON.parse(k)),
  items: Object.fromEntries([...itemBelegungen.keys()].sort().map((id) => [id, profilIdx.get(JSON.stringify(itemBelegungen.get(id)))])),
};
const text = schreibeFundorte(fd);
writeFileSync(OUT, text);
console.log(`\ngeschrieben: ${OUT} (${(text.length / 1024).toFixed(0)} KB, ${sek()})`);
console.log({ ...counts, ...fd.meta.counts });
