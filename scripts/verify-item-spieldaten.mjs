// verify-item-spieldaten.mjs — haelt jeden Spielwert des Item-Katalogs gegen
// die Spieldaten (Schiene B: braucht die lokale Data.p4k).
//
// WARUM ES DEN GIBT (Krisz 29.11.2026: „bei jedem item MUSS jede datenpunkt
// IMMER stimmen!"): Der Katalog assets/universal-items.json entsteht aus
// scripts/datamine-items.mjs, und bis dahin hielt ihn nichts gegen das Spiel.
// Eine Nachrechnung fand am 29.11.2026 Schrotflinten mit einem Zwoelftel
// ihres Schadens, Waffen mit Feuerfolge mit der Kadenz eines Laufs, 2.263
// Ruestungen mit Temperaturwerten aus veraltetem Text statt aus den
// Spielwerten, 1.974 Rucksaecke und Ruestungen ohne Stauraum und Kopfzeilen
// der Spielbeschreibung, die den Werten daneben widersprachen.
//
// Die Erwartung je Feld rechnet scripts/lib/item-feldpruefung.mjs aus dem
// Rohauszug (scripts/lib/item-rohwerte.mjs), ohne die Helfer des Datenlaufs.
//
// ZUSICHERUNGEN
//   1  Katalog und Spieldaten sind derselbe Stand (Changelist), sonst Exit 2.
//   2  Jedes Katalog-Item mit Spieldaten hat seinen Record (sonst FEHLER:
//      ein Item, das es so im Spiel nicht gibt).
//   3  Je Feld: kein Wert weicht vom Record ab, keiner steht ohne Beleg
//      im Katalog (unbelegt) — FEHLER, ausser benannt unter AUSNAHMEN
//      (Zombie-Waechter: eine Ausnahme ohne Treffer ist selbst FEHLER).
//   4  Datenluecken (das Spiel traegt einen Wert, der Katalog zeigt ihn
//      nicht): je Feld unter seiner Decke (DECKEN, Standard 0; Decken wandern
//      nur nach unten), sonst FEHLER.
//   5  Klinken fuer Records, gepruefte Felder und Pruefungen.
//   6  Sammelseiten: Fuehrt eine Seite (oder Ausfuehrung) weitere Records
//      unter guidAliases, vertritt sie kein Record, der kein Spieler-Item ist
//      (scripts/lib/record-art.mjs), solange ein Spieler-Record dahinter steht
//      (FEHLER). Weichen Spieler-Records in einem gezeigten Wert ab, haelt eine
//      Decke den Reststand (SAMMEL_DECKE); --sammel listet alle.
//   7  Namen (scripts/lib/namens-schluessel.mjs): Kein Record hinter dem
//      Katalog traegt einen geliehenen Namen — die Aufschrift einer
//      Bedienhandlung, eines Steckplatzes oder Missionsziels (FEHLER; bis zum
//      03.12.2026 stand die MedPen der Arena-Commander-Modi als „Treat
//      Injuries" im Katalog, Schluessel @medbed_heal der Medizinliege).
//      Benannte Ausnahmen ohne Treffer sind FEHLER (Zombie), Schluessel ohne
//      bekannte Familie WARNUNG; Klinke NAMEN_MIN fuer die gepruefen Records.
//   Gruen schreibt der Lauf scripts/lib/item-gegenprobe.json: je Item die
//   Pruefsumme der gepruefen Werte (schnittSumme in scripts/lib/
//   item-feldregister.mjs) und je Feld die Zahl der Pruefungen. Daran haelt
//   verify:item-felder (Schiene A) jede Auslieferung.
//
// Aufruf:
//   node scripts/verify-item-spieldaten.mjs                 Pruefung gegen die Data.p4k
//   node scripts/verify-item-spieldaten.mjs --roh-schreiben <datei.json.gz>
//                                                           nur den Rohauszug schreiben
//   node scripts/verify-item-spieldaten.mjs --roh <datei.json.gz>
//                                                           Pruefung gegen einen Rohauszug
//   --ohne-stempel                                          gruen, aber den Stempel nicht schreiben
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pruefeFelder, pruefeSammelseiten, pruefeNamen } from './lib/item-feldpruefung.mjs';
import { schnittSumme } from './lib/item-feldregister.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const argOf = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
// Optionen mit Pflichtangabe: ohne Dateinamen nicht still auf die Data.p4k
// ausweichen (das schriebe den Stempel aus einem anderen Lauf als gemeint)
for (const f of ['--roh', '--roh-schreiben', '--p4k']) {
  if (argv.includes(f) && (!argOf(f) || argOf(f).startsWith('--'))) {
    console.error(`verify:item-spieldaten: ${f} braucht einen Dateinamen (${f} <datei.json.gz>)`);
    process.exit(2);
  }
}
const katalog = JSON.parse(readFileSync(resolve(ROOT, 'assets', 'universal-items.json'), 'utf8'));

const guids = new Set();
for (const it of katalog.items) {
  const g = it.game;
  if (!g) continue;
  if (g.guid) guids.add(g.guid);
  for (const a of g.guidAliases || []) guids.add(a);
  for (const v of g.variants || []) {
    if (v.guid) guids.add(v.guid);
    for (const a of v.guidAliases || []) guids.add(a);
  }
}

let roh;
if (argOf('--roh')) {
  roh = JSON.parse(gunzipSync(readFileSync(argOf('--roh'))).toString('utf8'));
} else {
  const { openP4k, DEFAULT_P4K, clientManifest } = await import('./lib/p4k.mjs');
  const { openDataCore } = await import('./lib/datacore.mjs');
  const { buildTagIndex } = await import('./lib/tags.mjs');
  const { parseGlobalIni } = await import('./lib/global-ini.mjs');
  const { rohwerteAus } = await import('./lib/item-rohwerte.mjs');
  const pfad = argOf('--p4k') ?? DEFAULT_P4K;
  const t0 = Date.now();
  const p4k = openP4k(pfad);
  const dcb = p4k.read(/^Data[\\/]Game2\.dcb$/i);
  const en = parseGlobalIni(p4k.read(/Localization[\\/]english[\\/]global\.ini$/i).toString('utf8'));
  let deText = null;
  for (const rx of [/Localization[\\/]german[\\/]global\.ini$/i, /Localization[\\/]german_\(germany\)[\\/]global\.ini$/i]) {
    try { deText = p4k.read(rx).toString('utf8'); break; } catch { /* naechste */ }
  }
  p4k.close();
  const de = parseGlobalIni(deText);
  const db = openDataCore(dcb);
  const tags = buildTagIndex(db);
  const m = clientManifest(pfad);
  roh = { patch: m?.Branch && m?.RequestedP4ChangeNum ? `${m.Branch}@${m.RequestedP4ChangeNum}` : null, ...rohwerteAus(db, tags, en, de, [...guids]) };
  console.log(`Rohauszug: ${Object.keys(roh.items).length} Records, ${Object.keys(roh.neben).length} Neben-Records, ${roh.patch} · ${Date.now() - t0} ms`);
  if (argOf('--roh-schreiben')) {
    const buf = gzipSync(Buffer.from(JSON.stringify(roh)));
    writeFileSync(argOf('--roh-schreiben'), buf);
    console.log(`geschrieben: ${argOf('--roh-schreiben')} (${buf.length} Bytes)`);
    process.exit(0);
  }
}

/* ---------------- Regeln ---------------- */

// Felder, die nur berichtet werden: kein Katalogwert haengt an ihnen.
const NUR_BERICHT = {
  'kopf:size': 'Groesse im Kopf des Spieltexts gegen AttachDef.Size; die Seite zeigt die Groesse des Records, und der Kopf wird aus der Beschreibung genommen. Abweichungen pflegt das Spiel von Hand',
  'kopf:grade': 'doppelt zu grade, dessen Erwartung schon aus dem Kopf kommt',
  'kopf:manufacturer': 'Hersteller haelt verify:hersteller (Kopf mit bekanntem Hersteller gewinnt, unter dem kanonischen Namen); hier nur der Wortlaut des Kopfs',
};

// Benannte Ausnahmen: { feld, item, art: 'abweichend'|'unbelegt'|'luecke', grund }
// Eine Ausnahme ohne Treffer ist FEHLER (Zombie).
const AUSNAHMEN = [];

// Decken fuer Datenluecken je Feld (Standard 0). Nur nach UNTEN, nach oben nur
// per Commit, dessen Botschaft die Ursache nennt.
const DECKEN = {};

// [6] Sammelseiten: Saetze, deren Spieler-Records in einem gezeigten Wert
// abweichen (dieselbe Seite steht fuer Records mit verschiedenen Werten).
// Getrennt werden sie in ausfuehrungen() (scripts/lib/item-ausfuehrung.mjs,
// Thread „Falsch zusammengelegte Items im Katalog trennen", Folge-PR: Records
// mit anderen Kernwerten werden eigene Ausfuehrungen). Bis dahin haelt die
// Decke den Reststand. Nur nach UNTEN; nach oben nur per Commit mit Ursache.
// Gezaehlt wird je Satz (Eintrag oder Ausfuehrung, seit #507): 82 am 03.12.2026
// (4.10.3, CL 13220821); vorher 57 Eintraege ohne Ausfuehrungen. Liste: --sammel.
// 82 -> 0 (03.12.2026): die Regel trennt Spieler-Records mit anderen Werten
// in eigene Ausfuehrungen (221 neue), Fernansicht-Modelle („_lowpoly“) leihen
// den Namen nur (record-art.mjs), und datamine-items nimmt das Magazin wie
// munitionVon() hier (nur ein Behaelter, der seine Munition nennt).
const SAMMEL_DECKE = 0;
// Klasse und Hersteller je Sammel-Record aus dem Kopf des Spieltexts (cubic
// 4780007166 auf #516); Untergrenzen der Vergleiche je Art (03.12.2026), je
// eine Klinke, damit der Ausfall einer Art nicht im Zuwachs der anderen
// verschwindet (cubic 4782179424 auf #518)
const SAMMEL_KLASSE_MIN = 26;
const SAMMEL_HERSTELLER_MIN = 174;

// Klinken (Stand 29.11.2026, CL 13220821: 7.116 Records, 91 Felder, 114.906 Pruefungen)
// pruefungen 110000 -> 108000 (03.12.2026): das Herstellerkuerzel prueft seit #509
// verify:hersteller (Hersteller-Ordnung), hier entfielen dadurch rund 7.000 Pruefungen.
const KLINKEN = { records: 7000, felder: 85, pruefungen: 108000 };
// [7] Records mit gepruefter Namensherkunft (03.12.2026: 8349, davon 362 benannte Ausnahmen)
const NAMEN_MIN = 8300;

/* ---------------- Lauf ---------------- */
const cl = (s) => { const m = /(\d{6,})\s*$/.exec(String(s || '')); return m ? m[1] : null; };
const clKatalog = cl(katalog.gameVersion) ?? cl(katalog.fundorte?.patch);
const clRoh = cl(roh.patch);
console.log(`Katalog: ${katalog.gameVersion ?? '?'} (CL ${clKatalog ?? '?'})   Spieldaten: ${roh.patch ?? '?'} (CL ${clRoh ?? '?'})`);
if (!clKatalog || !clRoh || clKatalog !== clRoh) {
  console.error(`\nverify:item-spieldaten: NICHT geprueft — Katalog und Spieldaten sind verschiedene Staende (CL ${clKatalog ?? '?'} gegen ${clRoh ?? '?'}). Erst datamine:items und sync:items gegen diese Spielversion, oder --p4k auf die passende.`);
  process.exit(2);
}

const { felder, records, ohneRecord } = pruefeFelder(katalog, roh);
const fail = [];
const warn = [];
const zeig = (v) => (v == null ? 'leer' : JSON.stringify(v).slice(0, 60));
const liste = (xs, n = 5) => xs.slice(0, n).map((x) => (typeof x === 'string' ? x : `${x.item} (ist ${zeig(x.ist)}, soll ${zeig(x.soll)})`)).join('; ') + (xs.length > n ? ` … (+${xs.length - n})` : '');

// [2] Items ohne Record
console.log(`\n[2] Katalog-Items mit Spieldaten: ${records} mit Record, ohne Record — Soll: 0   Ist: ${ohneRecord.length}`);
if (ohneRecord.length) fail.push(`[2] ${ohneRecord.length} Katalog-Item(s) ohne Record in den Spieldaten — ${liste(ohneRecord)}`);

// [3] und [4] je Feld
const genutzt = new Set();
const ausnahme = (feld, art, eintrag) => {
  const i = AUSNAHMEN.findIndex((a) => a.feld === feld && a.art === art && a.item === eintrag.item);
  if (i < 0) return false;
  genutzt.add(i);
  return true;
};
let pruefungen = 0;
let gleich = 0;
const zeilen = [];
for (const [feld, f] of Object.entries(felder).sort(([a], [b]) => a.localeCompare(b))) {
  pruefungen += f.geprueft;
  gleich += f.gleich;
  const abw = f.abweichend.filter((x) => !ausnahme(feld, 'abweichend', x));
  const unb = f.unbelegt.filter((x) => !ausnahme(feld, 'unbelegt', x));
  const lue = f.luecke.filter((x) => !ausnahme(feld, 'luecke', x));
  const decke = DECKEN[feld] ?? 0;
  zeilen.push(`    ${feld.padEnd(24)} ${String(f.geprueft).padStart(6)} geprueft  ${String(f.gleich).padStart(6)} gleich   abweichend ${abw.length}  unbelegt ${unb.length}  Luecken ${lue.length}/${decke}`);
  if (NUR_BERICHT[feld]) continue;
  if (abw.length) fail.push(`[3] ${feld}: ${abw.length} Wert(e) weichen vom Record ab — ${liste(abw)}`);
  if (unb.length) fail.push(`[3] ${feld}: ${unb.length} Wert(e) ohne Beleg im Record — ${liste(unb)}`);
  if (lue.length > decke) fail.push(`[4] ${feld}: ${lue.length} Datenluecke(n), Decke ${decke} — das Spiel traegt den Wert, der Katalog zeigt ihn nicht — ${liste(lue)}`);
  else if (lue.length < decke) warn.push(`[4] ${feld}: ${lue.length} Datenluecke(n), Decke ${decke} — Decke auf ${lue.length} senken`);
}
console.log(`\n[3] [4] je Feld (Ist / Decke der Luecken):`);
for (const z of zeilen) console.log(z);
for (const [feld, grund] of Object.entries(NUR_BERICHT)) {
  const f = felder[feld];
  if (f && (f.abweichend.length || f.luecke.length)) console.log(`    HINWEIS ${feld}: ${f.abweichend.length} abweichend, ${f.luecke.length} ohne Katalogwert — nur Bericht: ${grund}`);
}
AUSNAHMEN.forEach((a, i) => { if (!genutzt.has(i)) fail.push(`[3] Ausnahme ohne Anlass: ${a.feld} ${a.art} „${a.item}" (${a.grund}) — streichen`); });
for (const feld of Object.keys(DECKEN)) if (!felder[feld]) fail.push(`[4] Decke fuer ${feld}, aber das Feld wird nicht mehr geprueft — streichen`);

// [6] Sammelseiten
const sammel = pruefeSammelseiten(katalog, roh);
console.log(`\n[6] Sammelseiten: ${sammel.seiten} Saetze mit weiteren Records, ${sammel.records} Spieler-Records verglichen, ${sammel.ausgenommen} Nicht-Spieler-Records ausgenommen (scripts/lib/record-art.mjs)`);
console.log(`    Klasse und Hersteller aus dem Kopf des Spieltexts verglichen: ${sammel.mitKlasse} bzw. ${sammel.mitHersteller} Records (Klinken ${SAMMEL_KLASSE_MIN} bzw. ${SAMMEL_HERSTELLER_MIN})`);
console.log(`    vertreten von einem Nicht-Spieler-Record — Soll: 0   Ist: ${sammel.vorneFalsch.length}`);
console.log(`    Spieler-Records mit anderen Werten als die Seite — Decke: ${SAMMEL_DECKE}   Ist: ${sammel.abweichend.length}`);
const sammelZeile = (x) => `${x.item} [${x.vorne} / ${x.records.slice(0, 2).join(', ')}${x.records.length > 2 ? ' …' : ''}: ${x.felder.slice(0, 4).join(', ')}]`;
if (sammel.mitKlasse < SAMMEL_KLASSE_MIN) fail.push(`[6] nur ${sammel.mitKlasse} Klasse-Vergleiche aus dem Kopf (Klinke ${SAMMEL_KLASSE_MIN}) — liest erwartung() die Kopfzeile „Class“ nicht mehr?`);
if (sammel.mitHersteller < SAMMEL_HERSTELLER_MIN) fail.push(`[6] nur ${sammel.mitHersteller} Hersteller-Vergleiche aus dem Kopf (Klinke ${SAMMEL_HERSTELLER_MIN}) — liest erwartung() die Kopfzeile „Manufacturer“ nicht mehr, oder trifft bekannterKopfHersteller() keinen?`);
if (sammel.vorneFalsch.length) fail.push(`[6] ${sammel.vorneFalsch.length} Seite(n) zeigen die Werte eines Records, der kein Spieler-Item ist, obwohl ein Spieler-Record gleichen Namens dahinter steht — in ausfuehrungen() vertreten lassen — ${sammel.vorneFalsch.slice(0, 5).map((x) => `${x.item} (${x.datei}: ${x.grund}; statt ${x.statt})`).join('; ')}`);
if (sammel.abweichend.length > SAMMEL_DECKE) fail.push(`[6] ${sammel.abweichend.length} Saetze stehen fuer Spieler-Records mit verschiedenen Werten, Decke ${SAMMEL_DECKE} — die Seite stimmt nur fuer einen davon; in ausfuehrungen() trennen — ${sammel.abweichend.slice(0, 6).map(sammelZeile).join('; ')}`);
else if (sammel.abweichend.length < SAMMEL_DECKE) warn.push(`[6] ${sammel.abweichend.length} Sammelsaetze mit abweichenden Records, Decke ${SAMMEL_DECKE} — Decke auf ${sammel.abweichend.length} senken`);
if (argv.includes('--sammel')) for (const x of sammel.abweichend) console.log(`    ${sammelZeile(x)}`);

// [7] Namen
const namen = pruefeNamen(katalog, roh);
console.log(`\n[7] Namen: ${namen.geprueft} Records (Klinke ${NAMEN_MIN}): eigener Namensschluessel ${namen.eigen}, benannte Ausnahme ${namen.ausnahme}`);
console.log(`    geliehene Aufschrift — Soll: 0   Ist: ${namen.geliehen.length}`);
if (namen.geprueft < NAMEN_MIN) fail.push(`[7] nur ${namen.geprueft} Namen geprueft, Klinke ${NAMEN_MIN} — liest pruefeNamen() den Schluessel noch (AttachDef.Localization.Name)?`);
if (namen.geliehen.length) fail.push(`[7] ${namen.geliehen.length} Record(s) stehen unter einer geliehenen Aufschrift statt eines Namens — in datamine-items draussen lassen (scripts/lib/namens-schluessel.mjs) — ${liste(namen.geliehen, 8)}`);
for (const z of namen.zombies) fail.push(`[7] Namens-Ausnahme ohne Treffer: „${z.name}" (${z.schluessel}, ${z.anlass}) — streichen`);
if (namen.unklar.length) warn.push(`[7] ${namen.unklar.length} Name(n) aus einem Schluessel ohne bekannte Familie — ansehen und in scripts/lib/namens-schluessel.mjs einordnen — ${liste(namen.unklar, 8)}`);

// [5] Klinken
const zahlFelder = Object.values(felder).filter((f) => f.geprueft > 0).length;
console.log(`\n[5] Records ${records} (Klinke ${KLINKEN.records}), Felder ${zahlFelder} (Klinke ${KLINKEN.felder}), Pruefungen ${pruefungen} (Klinke ${KLINKEN.pruefungen}), davon gleich ${gleich}`);
if (records < KLINKEN.records) fail.push(`[5] nur ${records} Records geprueft, Klinke ${KLINKEN.records}`);
if (zahlFelder < KLINKEN.felder) fail.push(`[5] nur ${zahlFelder} Felder geprueft, Klinke ${KLINKEN.felder}`);
if (pruefungen < KLINKEN.pruefungen) fail.push(`[5] nur ${pruefungen} Pruefungen, Klinke ${KLINKEN.pruefungen}`);

for (const w of warn) console.log(`  WARNUNG ${w}`);
if (fail.length) {
  console.error(`\nverify:item-spieldaten: ${fail.length} FEHLER`);
  for (const f of fail) console.error(`  ✗ ${f}`);
  process.exit(1);
}

// Stempel fuer verify:item-felder (Schiene A)
const STEMPEL = resolve(ROOT, 'scripts', 'lib', 'item-gegenprobe.json');
if (!argv.includes('--ohne-stempel')) {
  const items = {};
  for (const it of [...katalog.items].sort((a, b) => a.id.localeCompare(b.id))) { const h = schnittSumme(it); if (h) items[it.id] = h; }
  const stempel = {
    hinweis: 'Geschrieben von verify:item-spieldaten (Schiene B) nach einem gruenen Lauf gegen die Spieldaten; verify:item-felder haelt den Katalog daran. Nicht von Hand aendern.',
    patch: roh.patch,
    katalog: katalog.gameVersion,
    records,
    pruefungen,
    felder: Object.fromEntries(Object.entries(felder).sort(([a], [b]) => a.localeCompare(b)).map(([k, f]) => [k, f.geprueft])),
    items,
  };
  const text = JSON.stringify(stempel, null, 0).replace(/,"items":\{/, ',\n"items":{\n').replace(/,"(?=[^"]+":"[0-9a-f]{12}")/g, ',\n"') + '\n';
  let alt = null;
  try { alt = readFileSync(STEMPEL, 'utf8'); } catch { /* neu */ }
  if (alt !== text) { writeFileSync(STEMPEL, text); console.log(`\nStempel geschrieben: scripts/lib/item-gegenprobe.json (${Object.keys(items).length} Items) — mit dem Katalog committen`); }
  else console.log(`\nStempel unveraendert (${Object.keys(items).length} Items)`);
}
console.log(`\nOK — ${records} Records, ${zahlFelder} Felder, ${pruefungen} Pruefungen gegen die Spieldaten (${roh.patch})`);
