// datamine-turret-control.mjs — wer einen Fernsteuer-Turm steuern kann: je Turm
// die Sitze (Pilot oder Crew) mit ihrer Steuerpriorität und ob der Turm nur über
// die Fernkamera bedienbar ist. Ausgabe: src/data/ship-turret-control.json
//   { generatedAt, source, gameVersion, ships: { <ship-id>: { <Turm-Port>: { by: [[<Sitz-Port>, "pilot"|"crew", <prio>], …], cam } } } }
//
// WARUM: datamine-ship-loadouts.mjs erkennt einen Fernsteuer-Turm am Turm-Item
// (SCItemTurretRemoteParams, turretKind "remote"), weiß aber nicht, WER ihn
// bedient. Das steht nicht am Turm, sondern in einer Steuerkette über drei
// Ports des Schiffs:
//   Sitz  --UserDef/PriorityGroup[itemType=WeaponController]-->  Waffen-Controller
//         --UsableDef/PriorityGroup[itemType=Turret]-->          Turm
// Jede Stufe nennt die Gegenseite über deren controllableTags: eine Tag-Zeile
// gibt ihre Priorität, sonst gilt die defaultPriority der Gruppe. Bemannt ist
// der Turm vom Sitz mit der höchsten Priorität; ein Crew-Sitz über dem Piloten
// übernimmt also, sobald jemand darin sitzt (Redeemer vorn: Pilot 10, Sitz 11).
//
// QUELLEN: die Implementation-XML des Schiffs
// (VehicleComponentParams.vehicleDefinition, Varianten per modification ->
// applyModification), Part/ItemPort/ControllerDef. Neuere Schiffe (Paladin,
// Idris, Polaris, Perseus, Reclaimer, Liberator) tragen dieselben Angaben
// statt dessen am Schiffs-Record im DataCore: SItemPortContainerComponentParams
// .Ports[].controllableTag/.control. Beide werden je Portname zusammengeführt;
// die XML gilt zuerst, der DataCore füllt, wo sie keine Steuerdaten hat.
//
// PRIORITÄTEN als Zahl: exclusive_control = 253, no_control = 255 und
// observe_only = 254 steuern nicht (der DataCore schreibt diese Zahlen an
// dieselben Stellen, an denen die XML die Wörter trägt; belegt am Paladin).
// ANNAHME: Eine fehlende defaultPriority (XML `<PriorityGroup itemType="Turret"/>`)
// und eine Tag-Zeile ohne Wert zählen als 10. Gemessen ist das nicht; 10 ist der
// Wert, den die Spieldaten ausgeschrieben als Standard tragen, und die Redeemer
// setzt ihren Frontturm-Sitz mit 11 genau darüber. Eine DataCore-Zusatztabelle
// (SCItemControlPriorities) ohne defaultPriority gilt dagegen nur für ihre Tags —
// sonst stünde am Paladin jeder Schützen-Controller auch an den fremden Türmen.
// Ein unbekanntes Prioritätswort zählt als "steuert nicht" und wird als WARNUNG
// gemeldet. Bekannt: drak_ironclad.xml schreibt am Sitz hardpoint_security_console
// "exlusive_control" (Tippfehler im Spiel); wie das Spiel das liest, ist nicht
// belegt, darum steht der Innenturm beider Ironclads mit "by": [].
//
// Welche Türme: genau die Stände, die datamine-ship-loadouts.mjs als
// turretKind "remote" führt (src/data/ship-loadouts.json, turretStations) —
// dieselben Schiffs-Ids, dieselbe Schiffsauswahl (preferGoldStandard, Power-Suits).
// Weggelassen werden Stände, deren Port nicht am Schiff selbst sitzt, sondern an
// einem Sub-Item; ihre Steuerkette ist hier nicht aufgelöst. Stand 4.10.3 sind das
// vier (SUBITEM_PORTS unten). Ein Turm ohne erreichbaren Sitz bleibt mit "by": [].
// Ein Sitz zählt nur, wenn sein Port im Stock-Loadout mit einem Sitz-Item
// (SCItemSeatParams) belegt ist.
//
// OFFEN (Review 28.11.2026, mit dem naechsten Lauf auf dem Spielrechner
// klaeren): Erreichen zwei Sitze den Turm ueber denselben Waffen-Controller,
// bekommen beide dessen Prioritaet am Turm; ihre Rangfolge am Controller (die
// Prioritaet des Sitzes dort) prueft das Skript nur auf ja/nein. Stand 4.10.3
// sind das 15 Gleichstaende. Fuer pilotSteers (src/lib/hangar/layouts.ts)
// zaehlt das nur an Tuermen fuer die Fernkamera: Reclaimer oben, Pilot und
// Konsole je 253. Varianten ueber <Modification patchFile=...> (Unterordner
// Modifications/) loest das Skript nicht auf, sie bekommen die ControllerDefs
// des Grundschiffs; Stand 4.10.3 trifft das einen Fernsteuer-Stand, den
// Traktorstrahl der 315p (kein Waffenslot). Der Lauf nennt sie als
// WARNUNG, ebenso Priority-Objekte ohne Zahl (als Standard
// gezaehlt), Pilotensitz-Ports ohne aufloesbares Stock-Item oder mit einem
// Item, das kein Sitz ist, Tuerme ohne aufloesbares Fernsteuer-Item (cam
// dort false) und Steuerarten im DataCore, die es nicht auswertet; wie
// oft die Prioritaet 10 angenommen wurde, nennt er als Zahl, nicht je Turm.
// Ebenfalls offen: der direkte Weg Sitz -> Turm zaehlt nur Tag-Zeilen, nicht
// die defaultPriority einer Turret-Gruppe am Sitz, und ein Sitz, dessen eigene
// UsableDef den Turm nennt, zaehlt nicht als sein eigener Controller. Fehlt so
// ein Pilot, bleibt sein Turm bei den Tuermen; fehlt so ein Schuetze ueber dem
// Piloten an einem Turm nur fuer die Fernkamera, kaeme der Turm zum Piloten
// (pilotSteers). Darum nennt der Lauf jeden Fernkamera-Turm, den danach der
// Pilot feuert, und als WARNUNG die, an denen ein Sitz auf einem dieser Wege
// oder ein Port, der nicht als Sitz zaehlt, auf irgendeinem den Turm mit
// hoeherer Prioritaet als der Pilot erreicht.
//
// Rolle "pilot" nur für Sitz-Ports namens /(^|_)(pilot|driver)(_|$)/, nicht co-pilot.
// cam = SCItemTurretRemoteParams.turretOnlyUsableInRemoteCamera am Turm-Item.
//
// Aufruf: node scripts/datamine-turret-control.mjs [--p4k <Data.p4k>]
// Voraussetzung: src/data/ship-loadouts.json aus datamine-ship-loadouts.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { openP4k, DEFAULT_P4K, clientManifest } from './lib/p4k.mjs';
import { preferGoldStandard } from './lib/vehicle-records.mjs';
import { powerSuitRecords } from './lib/power-suits.mjs';
import { openDataCore } from './lib/datacore.mjs';
import { parseCryXml, findAll, findAllLive, applyModification } from './lib/cryxml.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, '..', 'src', 'data', 'ship-turret-control.json');
const LOADOUTS = resolve(__dirname, '..', 'src', 'data', 'ship-loadouts.json');
const argv = process.argv.slice(2);
const argOf = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
const norm = (s) => (s || '').replace(/\\/g, '/');

// Stände an Sub-Items (Port nicht am Schiff): bewusst weggelassen. Taucht ein
// anderer auf oder fehlt einer davon, meldet der Lauf es als WARNUNG.
const SUBITEM_PORTS = new Set([
  'espr-prowler-utility:hardpoint_tractor_beam_turret',
  'argo-srv:hardpoint_tractorbeam',
  'rsi-zeus-cl:hardpoint_tractor_beam_turret',
  'rsi-hermes:hardpoint_remote_turret',
]);

const EXCLUSIVE = 253;
const STANDARD = 10; // ANNAHME, s. Kopfkommentar
const PILOT = /(^|_)(pilot|driver)(_|$)/i;
const CO_PILOT = /co-?_?pilot/i;

const stations = JSON.parse(readFileSync(LOADOUTS, 'utf8')).turretStations;
const remoteOf = (id) => (stations[id] || []).filter((s) => s.turretKind === 'remote' && s.port);

const P4K = argOf('--p4k') ?? DEFAULT_P4K;
// gameVersion wie datamine-missile-racks.mjs: build_manifest.id neben der p4k.
let GAME_VERSION = null;
{
  const d = clientManifest(P4K);
  if (d?.Branch && d?.RequestedP4ChangeNum) GAME_VERSION = `${d.Branch}@${d.RequestedP4ChangeNum}`;
}
const p4k = openP4k(P4K);
const db = openDataCore(p4k.read(/^Data[\\/]Game2\.dcb$/i));
const implByPath = new Map();
for (const e of p4k.entries(/Implementations.Xml.[^\\/]+\.xml$/i)) implByPath.set(norm(e.name).toLowerCase(), e);
const findType = (o, rx) => { let r; (function w(x){ if(r!==undefined||!x||typeof x!=='object')return; if(x.__type&&rx.test(x.__type)){r=x;return;} for(const [k,v] of Object.entries(x)){ if(k==='__type')continue; if(v&&typeof v==='object')w(v);} })(o); return r; };
const component = (o, name) => (o?.Components || []).find((c) => c?.__type === name) ?? findType(o, new RegExp(`^${name}$`));

// ---- Schiff-Records + Ids: dieselbe Auswahl wie datamine-ship-loadouts.mjs ----
const isVariantJunk = (f) => /_ai_|_pu_|_test|_template|_dummy|_unmanned|_hijacked|_turretless|_debug|_showdown_scramble|_swarm|_simpod|_modifiers/i.test(f);
const shipRecs = db.records.filter((r) =>
  db.structs[r.structIndex]?.name === 'EntityClassDefinition' &&
  /\/(spaceships|groundvehicles)\/[^/]+\.xml$/i.test(norm(r.fileName)) && !isVariantJunk(norm(r.fileName)));
const recId = (r) => (r.name || '').replace(/^EntityClassDefinition\./, '').toLowerCase().replace(/_/g, '-');
const byId = new Map();
for (const r of shipRecs) { const id = recId(r); if (!byId.has(id)) byId.set(id, r); }
preferGoldStandard(byId);
const psFehlt = powerSuitRecords(db, byId);
if (psFehlt.length) throw new Error(`Power-Suit-Record fehlt im Spiel: ${psFehlt.join(', ')} — scripts/lib/power-suits.mjs pruefen`);

const recByNameIdx = new Map();
for (const r of db.records) { const n = r.name || ''; if (n && !recByNameIdx.has(n)) recByNameIdx.set(n, r); }
const recByName = (nm) => nm ? (recByNameIdx.get(nm) || recByNameIdx.get('EntityClassDefinition.' + nm)) : null;
function resolveEntryRecord(entry) {
  if (entry.entityClassReference?.__ref) { const r = db.recordById.get(entry.entityClassReference.__ref); if (r) return r; }
  if (entry.entityClassName) { const r = recByName(entry.entityClassName); if (r) return r; }
  if (entry.entityClassReference?.name) return recByName(entry.entityClassReference.name);
  return null;
}
const itemRead = new Map();
const readItem = (r) => { if (!itemRead.has(r.id)) itemRead.set(r.id, db.readRecord(r, { maxDepth: 12, typed: true })); return itemRead.get(r.id); };
const itemType = (r) => (r ? findType(readItem(r), /SAttachableComponentParams/)?.AttachDef?.Type : null) || null;

// ---- Prioritäten ----
const unknownWords = new Map();
// Wie oft STANDARD angenommen statt gelesen wurde (ANNAHME im Kopf), je Quelle;
// die Selbstauskunft nennt es, damit gemessene von angenommenen Zahlen zu trennen sind.
const angenommen = { xml: 0, dcb: 0 };
// XML: Wort oder Zahl -> Zahl; null = steuert nicht
function prioXml(v) {
  if (v == null || v === '') { angenommen.xml++; return STANDARD; }
  if (v === 'exclusive_control') return EXCLUSIVE;
  if (v === 'no_control' || v === 'observe_only') return null;
  const n = Number(v);
  if (Number.isFinite(n)) return n >= 254 ? null : n;
  unknownWords.set(v, (unknownWords.get(v) || 0) + 1);
  return null;
}
// DataCore: Byte (255 no_control, 254 observe_only, 253 exclusive) bzw. Priority-Objekt
// Eine Zahl erwartet; was keine ist, meldet der Lauf als WARNUNG (Wert unveraendert).
const keineZahl = new Map();
const prioDcb = (n) => {
  if (n == null) { angenommen.dcb++; return STANDARD; }
  if (typeof n !== 'number') keineZahl.set(String(n), (keineZahl.get(String(n)) || 0) + 1);
  return n >= 254 ? null : n;
};
// Ein Priority-Objekt ohne Zahl und ausser NoControl/ObserveOnly/Exclusive
// zaehlt als STANDARD (ANNAHME wie oben): ein Objekt ohne Zahl setzt keinen
// eigenen Rang, und als "steuert nicht" naehme es einem Sitz still einen Turm,
// den er im Spiel bedient. Seine Klasse steht am Ende als WARNUNG, damit der
// naechste Lauf sie benennt. Beobachten steuert nicht, wie observe_only im XML.
const unknownDcb = new Map();
const prioValue = (x) => {
  if (!x) { angenommen.dcb++; return STANDARD; }
  if (/NoControl|Observe/i.test(x.__type)) return null;
  if (/Exclusive/i.test(x.__type)) return EXCLUSIVE;
  if (x.priority == null) unknownDcb.set(String(x.__type), (unknownDcb.get(String(x.__type)) || 0) + 1);
  return prioDcb(x.priority);
};

// Port-Modell: { name, types: [Basistyp], ctags: [], user: [Gruppe], usable: [Gruppe] }
// Gruppe: { itemType, def: Zahl|null, tags: [[tag, Zahl|null]] }
function xmlPorts(root) {
  const out = [];
  for (const part of findAllLive(root, 'Part')) {
    if (part.attr.class !== 'ItemPort') continue;
    const ip = part.children.find((c) => c.tag === 'ItemPort');
    if (!ip) continue;
    const cd = ip.children.find((c) => c.tag === 'ControllerDef');
    const groups = (defTag) => {
      const def = cd?.children.find((c) => c.tag === defTag);
      return def ? findAll(def, 'PriorityGroup').map((g) => ({
        itemType: g.attr.itemType,
        def: prioXml(g.attr.defaultPriority),
        tags: g.children.filter((t) => t.tag === 'tags').map((t) => [t.attr.tag, prioXml(t.children.find((c) => c.tag === 'Priority')?.attr.value)]),
      })) : [];
    };
    out.push({
      name: part.attr.name,
      types: findAll(ip, 'Type').map((t) => t.attr.type),
      ctags: String(cd?.attr.controllableTags || '').split(/[,\s]+/).filter(Boolean),
      user: groups('UserDef'),
      usable: groups('UsableDef'),
    });
  }
  return out;
}
const dcbGroups = (c) => (Array.isArray(c?.priorityGroups) ? c.priorityGroups : []).map((g) => ({
  itemType: g.itemType, def: prioDcb(g.defaultPriority), tags: (g.tags || []).map((t) => [t.tag, prioDcb(t.priority)]),
}));
// Andere Steuerarten tragen keine Prioritaeten, die das Skript kennt; der Lauf
// nennt sie als WARNUNG, statt sie still ohne Gruppen zu lassen.
const steuerartUnbekannt = new Map();
function dcbPorts(container) {
  return (container?.Ports || []).filter((p) => p?.Name).map((p) => {
    const c = p.control;
    let user = [], usable = [];
    if (c?.__type === 'SCItemControlSeatParams') { user = dcbGroups(c.userControl); usable = dcbGroups(c.usableControl); }
    else if (c?.__type === 'SCItemControlUsableParams') usable = dcbGroups(c.usableControl);
    else if (c?.__type === 'SCItemControlPriorities') usable = (c.itemControlPriorities || []).map((t) => ({
      itemType: t.itemType,
      def: t.defaultPriority ? prioValue(t.defaultPriority) : null, // ohne Default nur für die genannten Tags
      tags: (t.tagPrioritiesTable || []).map((x) => [x.tag, prioValue(x.priorityValue)]),
    }));
    else if (c?.__type) steuerartUnbekannt.set(c.__type, (steuerartUnbekannt.get(c.__type) || 0) + 1);
    return { name: p.Name, types: (p.Types || []).map((t) => t?.Type).filter(Boolean), ctags: String(p.controllableTag || '').split(/[,\s]+/).filter(Boolean), user, usable };
  });
}

// Höchste Priorität, mit der `groups` ein Item vom Typ `type` mit den Tags `ctags`
// steuern; eine passende Tag-Zeile schlägt die defaultPriority. null = gar nicht.
function prioFor(groups, type, ctags, { tagOnly = false } = {}) {
  let best = null;
  for (const g of groups) {
    if (g.itemType !== type) continue;
    const hits = g.tags.filter(([t]) => ctags.includes(t));
    const vals = hits.length ? hits.map(([, p]) => p) : tagOnly ? [] : [g.def];
    for (const v of vals) if (v != null && (best == null || v > best)) best = v;
  }
  return best;
}

// ---- Lauf ----
const ships = {};
const skipped = [];
let turrets = 0, withPilot = 0, noSeat = 0;
const modFehlt = [], xmlFehlt = [], patchOffen = [];
// Turm-Port ohne aufloesbares Item mit SCItemTurretRemoteParams: cam steht dann
// als false, und die Ausnahme Fernkamera (pilotSteers) gilt dort nicht
const camOffen = [];
const camPilot = [], camPilotOffen = []; // Fernkamera-Tuerme beim Piloten; davon die, an denen ein Schuetze fehlen kann
const viaEmpty = new Set(); // Ketten über einen Controller-Port ohne Stock-Item
const notSeat = new Set(); // Ports mit UserDef und Stock-Item, das kein Sitz ist
const seatOhneItem = new Set(); // Ports mit UserDef ohne aufloesbares Stock-Item
for (const [id] of Object.entries(stations)) {
  const remotes = remoteOf(id);
  if (!remotes.length) continue;
  const rec = byId.get(id);
  if (!rec) { console.log(`WARNUNG: ${id} hat Fernsteuer-Stände, aber keinen Schiffs-Record`); continue; }
  const o = db.readRecord(rec, { maxDepth: 20, typed: true });
  const veh = component(o, 'VehicleComponentParams');
  // Implementation-XML (+ Variante)
  let ports = [];
  const key = ('data/' + norm(veh?.vehicleDefinition)).toLowerCase();
  const e = veh?.vehicleDefinition ? (implByPath.get(key) ?? [...implByPath.entries()].find(([k]) => k.endsWith(`/${key.split('/').pop()}`))?.[1]) : null;
  if (e) {
    const root = parseCryXml(p4k.extract(e));
    if (veh.modification && applyModification(root, veh.modification) === null) modFehlt.push(`${id} (${veh.modification})`);
    // patchFile-Varianten loest das Skript nicht auf (OFFEN oben): laut sagen, statt still das Grundschiff zu schreiben
    const mod = veh.modification ? findAll(root, 'Modification').find((m) => (m.attr.name || '').toLowerCase() === String(veh.modification).toLowerCase()) : null;
    const patch = mod ? Object.entries(mod.attr).find(([k]) => k.toLowerCase() === 'patchfile')?.[1] : null;
    if (patch) patchOffen.push(`${id} (${veh.modification} -> ${patch})`);
    ports = xmlPorts(root);
  } else xmlFehlt.push(id);
  // DataCore-Ports gleichen Namens ergänzen
  for (const d of dcbPorts(component(o, 'SItemPortContainerComponentParams'))) {
    const x = ports.find((p) => p.name.toLowerCase() === d.name.toLowerCase());
    if (!x) ports.push(d);
    else {
      if (!x.user.length && !x.usable.length) { x.user = d.user; x.usable = d.usable; }
      if (!x.ctags.length) x.ctags = d.ctags;
    }
  }
  const byName = new Map(ports.map((p) => [p.name.toLowerCase(), p]));
  // Stock-Loadout: Port -> Item-Record
  const stock = new Map();
  for (const en of component(o, 'SEntityComponentDefaultLoadoutParams')?.loadout?.entries || []) {
    const r = en?.itemPortName ? resolveEntryRecord(en) : null;
    if (r) stock.set(en.itemPortName.toLowerCase(), r);
  }
  const typeOf = (p) => itemType(stock.get(p.name.toLowerCase())) || p.types[0] || null;
  // Sitz = Port mit UserDef, dessen Stock-Item ein Sitz ist (SCItemSeatParams). Ohne
  // diese Probe zählte z. B. ein Turm-Port mit verirrter UserDef als sein eigener Schütze.
  const seats = ports.filter((s) => {
    if (!s.user.length) return false;
    const r = stock.get(s.name.toLowerCase());
    if (r && findType(readItem(r), /^SCItemSeatParams$/)) return true;
    if (r) notSeat.add(`${id}:${s.name}`);
    else seatOhneItem.add(`${id}:${s.name}`);
    return false;
  });

  const out = {};
  for (const { port } of remotes) {
    const T = byName.get(port.toLowerCase());
    if (!T) { skipped.push(`${id}:${port}`); continue; }
    const tRec = stock.get(port.toLowerCase());
    const remote = tRec ? findType(readItem(tRec), /^SCItemTurretRemoteParams$/) : null;
    if (!remote) camOffen.push(`${id}:${port}`);
    const tType = typeOf(T);
    const best = new Map(); // Sitz -> höchste Priorität
    const take = (seat, prio) => { if (prio != null && (!best.has(seat.name) || prio > best.get(seat.name))) best.set(seat.name, prio); };
    for (const C of ports) {
      const pc = prioFor(C.usable, tType, T.ctags);
      if (pc == null) continue;
      const cType = typeOf(C);
      for (const S of seats) if (S !== C && prioFor(S.user, cType, C.ctags) != null) { take(S, pc); if (!stock.has(C.name.toLowerCase())) viaEmpty.add(`${id}:${port}<-${C.name}`); }
    }
    // direkt: der Sitz nennt den Turm selbst per Tag
    for (const S of seats) take(S, prioFor(S.user, tType, T.ctags, { tagOnly: true }));
    const by = [...best].map(([seat, prio]) => [seat, PILOT.test(seat) && !CO_PILOT.test(seat) ? 'pilot' : 'crew', prio])
      .sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0]));
    // klein wie die Ports in ship-loadouts.json ships (turretStations schreibt
    // sie, wie das Spiel sie schreibt: hardpoint_GRIN_MTC_Turret)
    out[port.toLowerCase()] = { by, cam: !!remote?.turretOnlyUsableInRemoteCamera };
    // Fernkamera-Turm beim Piloten (Regel wie pilotSteers): haette ihn ein
    // Schuetze ueber dem Piloten, den die Kette nicht zaehlt?
    const pil = by.find((x) => x[1] === 'pilot');
    if (remote?.turretOnlyUsableInRemoteCamera && pil && !by.some((x) => x[1] === 'crew' && x[2] > pil[2])) {
      const istPilot = (n) => PILOT.test(n) && !CO_PILOT.test(n);
      // Hoechste Prioritaet am Turm auf den Wegen, die die Kette nicht zaehlt
      // (defaultPriority direkt, eigene UsableDef), mit kette auch ueber einen
      // Controller; -1 = gar nicht. Ueber dem Piloten haette P den Turm.
      const maxP = (xs) => Math.max(-1, ...xs.filter((x) => x != null));
      const rang = (P, kette) => maxP([prioFor(P.user, tType, T.ctags), prioFor(P.usable, tType, T.ctags),
        ...(kette ? ports.filter((C) => C !== P && prioFor(P.user, typeOf(C), C.ctags) != null).map((C) => prioFor(C.usable, tType, T.ctags)) : [])]);
      const turmPorts = new Set(remotes.map((r) => r.port.toLowerCase()));
      const offen = seats.filter((S) => !istPilot(S.name) && rang(S, false) > pil[2]).map((S) => S.name);
      // Ports mit UserDef, die nicht als Sitz zaehlen (kein Sitz-Item oder keins aufloesbar), aber den Turm ueber dem Piloten erreichten; Tuerme selbst sind keine Sitze
      const keinSitz = ports.filter((P) => P.user.length && !seats.includes(P) && !istPilot(P.name) && !turmPorts.has(P.name.toLowerCase()) && rang(P, true) > pil[2]).map((P) => P.name);
      camPilot.push(`${id}:${port}`);
      if (offen.length || keinSitz.length) camPilotOffen.push(`${id}:${port} (${[offen.length ? `auf einem nicht gezaehlten Weg ueber dem Piloten: ${offen.join(' ')}` : '', keinSitz.length ? `nicht als Sitz gezaehlt: ${keinSitz.join(' ')}` : ''].filter(Boolean).join('; ')})`);
    }
    turrets++;
    if (by.some((x) => x[1] === 'pilot')) withPilot++;
    if (!by.length) noSeat++;
  }
  if (Object.keys(out).length) ships[id] = out;
}
p4k.close();

// ---- Selbstauskunft ----
console.log(`Schiffe: ${Object.keys(ships).length} · Fernsteuer-Türme: ${turrets} · davon mit Pilot: ${withPilot} · ohne Sitz: ${noSeat}`);
console.log(`weggelassen (Port an Sub-Item): ${skipped.length}  ${skipped.join(', ')}`);
for (const s of skipped) if (!SUBITEM_PORTS.has(s)) console.log(`WARNUNG: unerwarteter Sub-Item-Port ${s} — SUBITEM_PORTS pruefen`);
for (const s of SUBITEM_PORTS) if (!skipped.includes(s)) console.log(`WARNUNG: ${s} steht in SUBITEM_PORTS, ist aber kein Sub-Item-Port mehr — Eintrag entfernen`);
console.log(`nicht als Sitz gezählt (UserDef, aber Item ohne SCItemSeatParams): ${notSeat.size}`);
const pilotKeinSitz = [...notSeat].filter((x) => PILOT.test(x.split(':')[1]) && !CO_PILOT.test(x.split(':')[1]));
if (pilotKeinSitz.length) console.log(`WARNUNG: Pilotensitz-Ports, deren Stock-Item kein Sitz ist (was dieser Sitz steuert, steht ohne Pilot): ${pilotKeinSitz.join(', ')}`);
console.log(`Prioritaet ${STANDARD} angenommen statt gelesen (ANNAHME, s. Kopf): XML ${angenommen.xml}, DataCore ${angenommen.dcb} Stellen`);
console.log(`nicht als Sitz gezählt (UserDef, aber kein aufloesbares Stock-Item): ${seatOhneItem.size}`);
const pilotOhneItem = [...seatOhneItem].filter((x) => PILOT.test(x.split(':')[1]) && !CO_PILOT.test(x.split(':')[1]));
if (pilotOhneItem.length) console.log(`WARNUNG: Pilotensitz-Ports ohne aufloesbares Stock-Item (was dieser Sitz steuert, steht ohne Pilot): ${pilotOhneItem.join(', ')}`);
console.log(`Fernkamera-Tuerme beim Piloten (kein Schuetzensitz ueber ihm): ${camPilot.length}  ${camPilot.join(', ')}`);
if (camPilotOffen.length) console.log(`WARNUNG: Fernkamera-Turm beim Piloten, an dem ein Schuetze ueber dem Piloten fehlen kann (die Kette zaehlt seinen Weg nicht oder sein Port zaehlt nicht als Sitz; dann gehoert der Turm zu ihm): ${camPilotOffen.join(', ')}`);
if (camOffen.length) console.log(`WARNUNG: Turm ohne aufloesbares Fernsteuer-Item, cam als false geschrieben (die Ausnahme Fernkamera gilt dort nicht): ${camOffen.join(', ')}`);
if (patchOffen.length) console.log(`WARNUNG: Variante ueber patchFile nicht aufgeloest, ControllerDefs des Grundschiffs geschrieben: ${patchOffen.join(', ')}`);
if (keineZahl.size) console.log(`WARNUNG: Prioritaet im DataCore ohne Zahl: ${[...keineZahl].map(([w, n]) => `${w}×${n}`).join(', ')}`);
if (steuerartUnbekannt.size) console.log(`WARNUNG: Steuerarten an Ports ohne ausgewertete Prioritaeten (dort keine Gruppen): ${[...steuerartUnbekannt].map(([w, n]) => `${w}×${n}`).join(', ')}`);
if (unknownDcb.size) console.log(`WARNUNG: Prioritaets-Klassen ohne Zahl (als Standard ${STANDARD} gezaehlt): ${[...unknownDcb].map(([w, n]) => `${w}×${n}`).join(', ')}`);
if (viaEmpty.size) console.log(`Hinweis: ${viaEmpty.size} Ketten laufen über einen Controller-Port ohne Stock-Item: ${[...viaEmpty].join(', ')}`);
if (modFehlt.length) console.log(`WARNUNG: Variante nicht in der XML: ${modFehlt.join(', ')}`);
if (xmlFehlt.length) console.log(`WARNUNG: keine Implementation-XML (nur DataCore-Ports): ${xmlFehlt.join(', ')}`);
if (unknownWords.size) console.log(`WARNUNG: unbekannte Prioritätswörter (als "steuert nicht" gezählt): ${[...unknownWords].map(([w, n]) => `${w}×${n}`).join(', ')}`);

// eine Zeile je Turm: lesbar und diff-freundlich
const lines = Object.entries(ships).map(([id, t]) =>
  `    ${JSON.stringify(id)}: {\n` + Object.entries(t).map(([p, v]) => `      ${JSON.stringify(p)}: ${JSON.stringify(v)}`).join(',\n') + '\n    }');
writeFileSync(OUT, `{\n  "generatedAt": ${JSON.stringify(new Date().toISOString().slice(0, 10))},\n  "source": "Implementation-XML + DataCore (Steuerkette Sitz -> Waffen-Controller -> Turm)",\n  "gameVersion": ${JSON.stringify(GAME_VERSION)},\n  "ships": {\n${lines.join(',\n')}\n  }\n}\n`);
console.log(`-> ${OUT} geschrieben`);
