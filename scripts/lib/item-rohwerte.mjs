// item-rohwerte.mjs — Rohwerte der Spieldaten je Katalog-Item, unabhaengig vom
// Datenlauf gelesen.
//
// Wozu: verify:item-spieldaten (Schiene B) haelt jeden Spielwert, den
// assets/universal-items.json fuehrt, gegen den Record, aus dem er stammen
// soll. Damit das eine echte Gegenprobe ist und kein Selbstgespraech, liest
// dieses Modul die Records NICHT ueber die Helfer von datamine-items.mjs,
// sondern legt nur die rohen Bausteine frei: die Komponenten des Records
// (mit Typnamen, auch leere Typ-Structs), die Records, auf die sie zeigen
// (Munition, Magazin, Ruestungsmakro, Hersteller), die Tag-Pfade und die
// Texte des Spiels UNVERAENDERT (Name und Beschreibung EN/DE, samt dem
// Kopf „Manufacturer: … / Size: …", den die Seite nicht zeigt, das Spiel aber
// sehr wohl). Was daraus folgt, rechnet scripts/lib/item-feldpruefung.mjs.
//
// Kein Netz, kein git; braucht den geoeffneten DataCore und die global.ini.

import { basename } from 'node:path';

const norm = (s) => (s || '').replace(/\\/g, '/');

// Komponenten, deren Werte ein Item-Blatt zeigt oder die eine Ableitung
// tragen. Bewusst grosszuegig: was hier fehlt, kann die Pruefung nicht sehen.
const KOMPONENTE = /Attachable|Weapon|Ammo|Health|Shield|Quantum|Cooler|Power|Radar|Suit|Helmet|Inventory|Missile|Bomb|EMP|Interdiction|IFCS|FlightController|Resource|Consumable|DefaultLoadout|Mining|Salvage|Tractor|Towing|Fuel|Container|Purchasable|Distortion|Durability|Temperature|Heat|Signature|Battery|Gadget|Medical|Grenade|Explosive|ToolArm|Module|Thruster|Food|Drink|Bottle|Paint|Jump|Scanner|Clothing|Armor/i;
// Records, auf die eine Komponente zeigt: gelesen wird alles ausser dem, was
// sicher keinen angezeigten Wert traegt (Klang, Animation, Rueckstoss, Blick).
const NEBEN_WEG = /Foley|Audio|Sound|Animation|Recoil|Procedural|LookLimits|AimLimits|MoveView|Interaction|RadarContact|Particle|Bezier|Effect|Tag$|BodyPart|Template$|Ruleset/i;
// Aeste, die keinen angezeigten Wert tragen, aber den Auszug aufblaehen.
const AST_WEG = /^(?:geometry|animation|animations|audio|sound|sounds|foley|particle|particles|effects?Ref|decal|material|materials|mesh|lens|hud|ui|display|interactions?|tint|tintPalette|helper|helpers|attachmentPoints?|localOffset|offset|rotation|position|controllerDef|cameraParams|zoomParams|recoilParams|aimModifier|aimRecoil|visualRecoil|spinParams)$/i;

// Listen kuerzt der Auszug auf 48 Eintraege; die Ports eines Halters zaehlen
// aber als Wert (Plaetze fuer Raketen/Bomben): der vordere Bombenhalter der
// Retaliator hat 64, ein gekuerzter Auszug haette dort 48 belegt.
const LISTE_LANG = new Set(['Ports']);
function stutzen(o, tiefe = 0, max = 48) {
  if (o == null || typeof o !== 'object') return o;
  if (tiefe > 18) return null;
  if (Array.isArray(o)) return o.slice(0, max).map((x) => stutzen(x, tiefe + 1));
  const aus = {};
  for (const [k, v] of Object.entries(o)) {
    if (AST_WEG.test(k)) continue;
    if (k === 'fileName') continue;
    aus[k] = stutzen(v, tiefe + 1, LISTE_LANG.has(k) ? 1024 : 48);
  }
  return aus;
}

const findeTypen = (o, rx, hits = []) => {
  if (!o || typeof o !== 'object') return hits;
  if (o.__type && rx.test(o.__type)) hits.push(o);
  for (const v of Object.values(o)) if (v && typeof v === 'object') findeTypen(v, rx, hits);
  return hits;
};
const refsIn = (o, out = new Set()) => {
  if (!o || typeof o !== 'object') return out;
  if (typeof o.__ref === 'string') out.add(o.__ref);
  for (const v of Object.values(o)) if (v && typeof v === 'object') refsIn(v, out);
  return out;
};
const klassenNamenIn = (o, out = new Set()) => {
  if (!o || typeof o !== 'object') return out;
  if (typeof o.entityClassName === 'string' && o.entityClassName) out.add(o.entityClassName);
  for (const v of Object.values(o)) if (v && typeof v === 'object') klassenNamenIn(v, out);
  return out;
};

/**
 * @param {object} db      geoeffneter DataCore (scripts/lib/datacore.mjs)
 * @param {object} tags    buildTagIndex(db)
 * @param {Map} en         parseGlobalIni(englisch)
 * @param {Map} de         parseGlobalIni(deutsch)
 * @param {string[]} guids Record-Ids der Katalog-Items (samt Aliasen/Ausfuehrungen)
 */
export function rohwerteAus(db, tags, en, de, guids) {
  const text = (map, key) => {
    if (!key || typeof key !== 'string' || !key.startsWith('@')) return null;
    const v = map.get(key.slice(1).toLowerCase());
    return v == null ? null : v;
  };
  const ecd = db.records.filter((r) => db.structs[r.structIndex]?.name === 'EntityClassDefinition');
  const nachBasis = new Map();
  for (const r of ecd) { const b = basename(norm(r.fileName), '.xml').toLowerCase(); if (!nachBasis.has(b)) nachBasis.set(b, r); }

  const neben = {}; // guid -> gestutzter Record (Munition, Makros, Hersteller)
  const nebenTypen = {}; // Struct-Name -> Zahl, auch der nicht gelesenen
  const nebenLesen = (gid, tiefe = 12, stufe = 0) => {
    if (!gid || neben[gid] !== undefined) return;
    const r = db.recordById.get(gid);
    if (!r) { neben[gid] = null; return; }
    const s = db.structs[r.structIndex]?.name || '?';
    nebenTypen[s] = (nebenTypen[s] || 0) + 1;
    if (NEBEN_WEG.test(s)) { neben[gid] = { struct: s, name: r.name }; return; }
    let o;
    try { o = db.readRecord(r, { maxDepth: tiefe, typed: true, leere: true }); } catch { neben[gid] = null; return; }
    const wert = stutzen(o);
    neben[gid] = { struct: s, name: r.name, datei: basename(norm(r.fileName)), wert };
    // eine Stufe weiter: Makros und Teil-Records, auf die der Neben-Record zeigt
    if (stufe < 2) for (const ref of refsIn(wert)) { const t = db.recordById.get(ref); const ts = t ? db.structs[t.structIndex]?.name : null; if (ts && ts !== 'EntityClassDefinition' && ts !== 'Tag') nebenLesen(ref, tiefe, stufe + 1); }
  };
  const typen = {};
  const items = {};
  for (const g of guids) {
    const r = db.recordById.get(g);
    if (!r) { items[g] = null; continue; }
    let o;
    try { o = db.readRecord(r, { maxDepth: 14, typed: true, leere: true }); } catch { items[g] = { fehler: 'unlesbar' }; continue; }
    const komps = (o.Components || []).filter(Boolean);
    for (const k of komps) typen[k.__type] = (typen[k.__type] || 0) + 1;
    const behalten = komps.filter((k) => KOMPONENTE.test(k.__type || '')).map((k) => stutzen(k));
    const att = (komps.find((k) => /SAttachableComponentParams/.test(k.__type || '')) || {}).AttachDef || null;
    const loc = att?.Localization || {};
    // Verweise der behaltenen Komponenten: Munition, Ruestungsmakro, Hersteller …
    for (const ref of refsIn(behalten)) {
      const t = db.recordById.get(ref);
      const s = t ? db.structs[t.structIndex]?.name : null;
      if (s && s !== 'EntityClassDefinition' && s !== 'Tag') nebenLesen(ref);
    }
    // Magazine/Standardbelegung: Klassen, die per Namen genannt werden
    const magazine = {};
    for (const ecn of klassenNamenIn(behalten)) {
      const mr = nachBasis.get(String(ecn).toLowerCase());
      if (!mr) continue;
      let mo;
      try { mo = db.readRecord(mr, { maxDepth: 10, typed: true, leere: true }); } catch { continue; }
      const mk = (mo.Components || []).filter((k) => /AmmoContainer|Attachable/.test(k?.__type || '')).map((k) => stutzen(k));
      if (!mk.length) continue;
      magazine[ecn] = { guid: mr.id, datei: basename(norm(mr.fileName)), komponenten: mk };
      for (const ref of refsIn(mk)) { const t = db.recordById.get(ref); const s = t ? db.structs[t.structIndex]?.name : null; if (s && s !== 'EntityClassDefinition' && s !== 'Tag') nebenLesen(ref); }
    }
    items[g] = {
      name: r.name,
      datei: basename(norm(r.fileName)),
      tags: tags.pathsOf(o.tags),
      nameEn: text(en, loc.Name),
      nameDe: text(de, loc.Name),
      descEn: text(en, loc.Description),
      descDe: text(de, loc.Description),
      komponenten: behalten,
      magazine,
    };
  }
  return { items, neben, komponentenTypen: typen, nebenTypen };
}
