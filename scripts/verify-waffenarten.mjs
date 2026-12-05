/* ============================================================
   verify-waffenarten.mjs — steht jede Handwaffe unter der Art, die das
   Spiel ihr gibt?

   Anlass (03.12.2026, Krisz: „bei waffen müssten mehr sein, nicht nur
   general, granades und meele, sondern halt sniper, shotguns, sideearms …“):
   493 Handwaffen standen unter „Waffen / Allgemein“, weil das Spiel im
   AttachDef nur Small/Medium/Large fuehrt. Die Art steht im Tag-Baum des
   Spiels (Weapon.FPS.Stocked.SniperRifle.A03 …); die Regel dafuer ist
   scripts/lib/waffen-klasse.mjs, datamine-items.mjs wendet sie an und
   schreibt je Handwaffen-Record den entscheidenden Tag nach
   src/data/waffen-klassen.json: je Katalog-Eintrag den Vertreter und jeden
   Record, der mit ihm reist (guidAliases, Ausfuehrungen; `zu` = Vertreter).
   Dieses Tor prueft das Ergebnis.

     [1] Nachweis: stammt aus demselben Datenlauf wie der Katalog; jede
         Handwaffe ist Messer, Werkzeug, Wurfgegenstand mit Beleg oder hat
         GENAU eine Art, und die Regel ergibt aus ihrem Tag ihre Kategorie.
         Wurfgegenstaende (Krisz 04.12.2026: die ADO-5 Laser Mine stand bei
         den Granaten) brauchen einen Beleg aus dem Spiel: Tag
         Weapon.FPS.Grenade (Granate), Item.Light.GlowStick (Leuchtstab ->
         Gadgets) oder die Komponente SSensorMineComponentParams (Mine);
         ohne Beleg reisst das Tor. Eine Waffe ohne
         Art (neuer Zweig im Spiel) reisst: Zweig in WAFFEN_KLASSEN
         eintragen. Groesse im AttachDef anders als die der Art: WARNUNG
         (Spieldaten widersprechen sich, die Art bleibt beim Tag).
     [2] Katalog (assets/ und das Artefakt dist/assets/): jeder Record des
         Nachweises gehoert (per Record-Id) zu einem Item, und das steht
         unter genau seiner Kategorie (eine Ausfuehrung mit eigener
         Kategorie unter dieser). Mitreisende Records ohne Waffenart
         (Messer, Granate, Werkzeug) werden gezaehlt, nicht verglichen.
     [3] Keine Waffenart aus dem Namen: jedes Item unter einer Waffenart ist
         eine Handwaffe des Nachweises mit Tag, jedes Item unter Granaten
         bzw. Minen hat einen Record, dessen Beleg genau dorthin fuehrt. Items unter der blossen
         Wurzel „Weapons“: mit Spieldaten FEHLER, ohne WARNUNG (Fremdquelle).
     [4] Seitenleiste der Items-Werkbank (dist/items.html und
         dist/de/items.html): jede Waffenart (und die Minen) mit Items steht
         dort mit ihrem Namen aus WAFFEN_KLASSEN bzw. MINEN und der Zahl des
         Katalogs; keine leere
         Sammelkategorie „Weapons“.
     [5] Benannte Zeugen je Art (und ParaMed bei den Gadgets, ein Name ohne
         Waffen-Record nicht unter Waffen). Zombie-Waechter: fehlt ein Zeuge
         im Katalog, reisst das Tor — ersetzen, nicht streichen.
     [7] Seiten (dist/items/<id>.html, dist/de/items/<id>.html) der Mine
         und der Leuchtstaebe: Beschreibung und Einleitung nennen sie nicht
         Granate (das Spiel fuehrt sie unter dem Typ „Grenade“; bis
         04.12.2026 stand dort „Small Grenade“). Klinke: 18 Seiten.
     [6] Die Art aus dem Namen (scripts/lib/waffen-art.mjs, ordnet
         „Ähnliche Items“) stimmt mit der Art des Spiels ueberein, bis auf
         ihre gewollten Sonderfaelle (Spielzeug, ParaMed): sonst WARNUNG.

   Selbstauskunft: Handwaffen im Nachweis, je Art die Zahl, Waffen mit Art,
   Leisten-Eintraege; Klinken fuer Waffen mit Art und belegte Arten.
   Kein git, kein Netz, kein Kindprozess.

     node scripts/verify-waffenarten.mjs [--dist <Ordner>]
   ============================================================ */
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WAFFEN_KLASSEN, KLASSE_NACH_KATEGORIE, waffenKlasse, wurfArt, WURF_ARTEN, MINEN, MINE_KOMPONENTE } from './lib/waffen-klasse.mjs';
import { waffenArt } from './lib/waffen-art.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const DIST = arg('--dist') ? resolve(arg('--dist')) : resolve(ROOT, 'dist');
const lies = (p) => JSON.parse(readFileSync(p, 'utf8'));
const liste = (a, n = 8) => a.slice(0, n).join('; ') + (a.length > n ? ` … (+${a.length - n})` : '');

// Klinken (nur nach oben; nach unten nur per Commit, der die Ursache nennt).
const MIN_NACHWEIS = 450; // Handwaffen-Records im Nachweis (03.12.2026: 453; 04.12.2026 mit den drei Minen-Records: 456, davon 419 Vertreter und 37 mitreisende; Datenlauf 13220821)
const MIN_MIT_ART = 340; // Waffen mit Art (03.12.2026: 347)
const MIN_ARTEN = 12; // belegte Arten (03.12.2026: alle 12)
const MIN_WURF = 11; // Wurfgegenstaende mit Beleg, Vertreter (04.12.2026: 2 Granaten, 1 Mine, 8 Leuchtstaebe)

const ZEUGEN = [
  ['LH86 Pistol', 'Weapons / Pistol'],
  ['P4-AR Rifle', 'Weapons / Rifle'],
  ['C54 SMG', 'Weapons / SMG'],
  ['Devastator Shotgun', 'Weapons / Shotgun'],
  ['A03 Sniper Rifle', 'Weapons / Sniper'],
  ['F55 LMG', 'Weapons / LMG'],
  ['GP-33 MOD Grenade Launcher', 'Weapons / Grenade Launcher'],
  ['Novian Crossbow', 'Weapons / Crossbow'],
  ['Vendetta HMG', 'Weapons / HMG'],
  ['Boomtube Rocket Launcher', 'Weapons / Rocket Launcher'],
  ['Animus Missile Launcher', 'Weapons / Missile Launcher'],
  ['Scourge Railgun', 'Weapons / Railgun'],
  // Werkzeug im Waffen-Baum, AttachDef Small: Gadget, keine Pistole
  ['ParaMed Medical Device', 'Utility / Gadgets'],
  // Wurfgegenstaende nach Beleg (04.12.2026): Granate, Mine, Leuchtstab
  ['MK-4 Frag Grenade', 'Weapons / Grenades'],
  ['ADO-5 Laser Mine', 'Weapons / Mines'],
  ['Luminalia Light Stick', 'Utility / Gadgets'],
];
// Namen ohne Waffen-Record: duerfen nicht unter Waffen stehen (frueher per Namensregel dort)
const OHNE_RECORD = ['Shutter Flashbang', 'LH86 Silenced Pistol', 'HP-284 Rocket Launcher'];

const fehler = [];
const warnungen = [];

/* ---- [1] Nachweis ---- */
const NW = resolve(ROOT, 'src/data/waffen-klassen.json');
if (!existsSync(NW)) {
  console.error('verify-waffenarten: src/data/waffen-klassen.json fehlt — datamine:items laufen lassen und committen');
  process.exit(1);
}
const nw = lies(NW);
const katalogQuelle = lies(resolve(ROOT, 'assets/universal-items.json'));
const cl = (s) => /(\d{6,})/.exec(String(s ?? ''))?.[1] ?? null;
console.log(`[1] Nachweis: ${nw.patch}   Katalog: ${katalogQuelle.gameVersion}   Handwaffen: ${nw.waffen?.length ?? 0} (Klinke ${MIN_NACHWEIS})`);
if (!cl(nw.patch) || cl(nw.patch) !== cl(katalogQuelle.gameVersion))
  fehler.push(`[1] Nachweis (${nw.patch}) und Katalog (${katalogQuelle.gameVersion}) stammen aus verschiedenen Datenstaenden — nach datamine:items auch sync:items laufen lassen und beides committen`);
const waffen = nw.waffen || [];
if (waffen.length < MIN_NACHWEIS) fehler.push(`[1] nur ${waffen.length} Handwaffen im Nachweis (Klinke ${MIN_NACHWEIS}) — Datenlauf unvollstaendig?`);

// Granaten stehen NICHT mehr hier: SubType „Grenade“ tragen auch Leuchtstaebe,
// und die Mine fuehrt das Spiel als Typ „Grenade“ — sie brauchen einen Beleg (wurf).
const SONDER = { Knife: 'Weapons / Melee', Gadget: 'Utility / Gadgets' };
const istMine = (beleg) => beleg === MINE_KOMPONENTE;
// Wurf-Kategorien unter Waffen (Leuchtstaebe stehen bei den Gadgets)
const WURF_WAFFEN = new Set([...WURF_ARTEN.map((a) => a.kategorie), MINEN.kategorie].filter((k) => k.startsWith('Weapons /')));
const ohneArt = [], regelWeicht = [], groesseWeicht = [], ohneBeleg = [];
const jeArt = new Map(WAFFEN_KLASSEN.map((k) => [k.kategorie, 0]));
const jeWurf = new Map([...new Set([...WURF_ARTEN.map((a) => a.kategorie), MINEN.kategorie])].map((k) => [k, 0]));
for (const w of waffen) {
  const vertreter = !w.zu;
  if (w.werkzeug) {
    if (w.kategorie !== 'Utility / Gadgets') regelWeicht.push(`${w.name}: Werkzeug unter ${w.kategorie}`);
    continue;
  }
  if (w.wurf) {
    if (!w.beleg) { ohneBeleg.push(`${w.name} (${w.guid}) unter ${w.kategorie}`); continue; }
    const soll = wurfArt([w.beleg], istMine(w.beleg)).kategorie;
    if (soll !== w.kategorie) regelWeicht.push(`${w.name}: Beleg ${w.beleg} ergibt ${soll}, Nachweis sagt ${w.kategorie}`);
    else if (vertreter) jeWurf.set(soll, jeWurf.get(soll) + 1);
    continue;
  }
  if (SONDER[w.groesse]) {
    if (w.kategorie !== SONDER[w.groesse]) regelWeicht.push(`${w.name}: ${w.groesse} unter ${w.kategorie} statt ${SONDER[w.groesse]}`);
    continue;
  }
  if (!w.tag) { ohneArt.push(`${w.name} (${w.guid}; Arten: ${(w.arten || []).join(', ') || 'keine'})`); continue; }
  const { klasse } = waffenKlasse([w.tag]);
  if (!klasse || klasse.kategorie !== w.kategorie) { regelWeicht.push(`${w.name}: Tag ${w.tag} ergibt ${klasse?.kategorie ?? 'keine Art'}, Nachweis sagt ${w.kategorie}`); continue; }
  if (vertreter) jeArt.set(klasse.kategorie, jeArt.get(klasse.kategorie) + 1);
  if (vertreter && w.groesse !== klasse.groesse) groesseWeicht.push(`${w.name}: AttachDef ${w.groesse}, Art ${klasse.en} sonst ${klasse.groesse}`);
}
const mitArt = [...jeArt.values()].reduce((a, b) => a + b, 0);
const belegt = [...jeArt.values()].filter((n) => n > 0).length;
console.log(`    davon Vertreter: ${waffen.filter((w) => !w.zu).length}, mitreisende Records: ${waffen.filter((w) => w.zu).length}`);
console.log(`    je Art (Vertreter): ${WAFFEN_KLASSEN.map((k) => `${k.en} ${jeArt.get(k.kategorie)}`).join(', ')}`);
console.log(`    mit Art: ${mitArt} (Klinke ${MIN_MIT_ART}), belegte Arten: ${belegt}/${WAFFEN_KLASSEN.length} (Klinke ${MIN_ARTEN}), ohne Art Soll: 0 Ist: ${ohneArt.length}, Regel weicht ab Soll: 0 Ist: ${regelWeicht.length}`);
console.log(`    Wurfgegenstaende nach Beleg (Vertreter): ${[...jeWurf].map(([k, n]) => `${k} ${n}`).join(', ')} (Klinke ${MIN_WURF} zusammen), ohne Beleg Soll: 0 Ist: ${ohneBeleg.length}`);
const mitBeleg = [...jeWurf.values()].reduce((a, b) => a + b, 0);
if (mitBeleg < MIN_WURF) fehler.push(`[1] nur ${mitBeleg} Wurfgegenstaende mit Beleg (Klinke ${MIN_WURF}) — Datenlauf unvollstaendig?`);
if (ohneBeleg.length) fehler.push(`[1] ${ohneBeleg.length} Wurfgegenstand/-gegenstaende ohne Beleg aus dem Spiel (Tag ${WURF_ARTEN.map((a) => a.beleg).join(' oder ')}, Komponente ${MINE_KOMPONENTE}) — Regel in scripts/lib/waffen-klasse.mjs (WURF_ARTEN) ergaenzen: ${liste(ohneBeleg)}`);
if (ohneArt.length) fehler.push(`[1] ${ohneArt.length} Handwaffe(n) ohne eindeutige Art — Zweig des Tag-Baums in WAFFEN_KLASSEN (scripts/lib/waffen-klasse.mjs) eintragen: ${liste(ohneArt)}`);
if (regelWeicht.length) fehler.push(`[1] ${regelWeicht.length} Nachweis-Eintrag/-Eintraege passen nicht zur Regel — datamine:items neu laufen lassen: ${liste(regelWeicht)}`);
if (mitArt < MIN_MIT_ART) fehler.push(`[1] nur ${mitArt} Waffen mit Art (Klinke ${MIN_MIT_ART})`);
if (belegt < MIN_ARTEN) fehler.push(`[1] nur ${belegt} Arten belegt (Klinke ${MIN_ARTEN}): leer ${WAFFEN_KLASSEN.filter((k) => !jeArt.get(k.kategorie)).map((k) => k.en).join(', ')}`);
if (groesseWeicht.length) warnungen.push(`[1] ${groesseWeicht.length} Waffe(n), deren Groesse im AttachDef nicht zur Art passt (Art bleibt beim Tag): ${liste(groesseWeicht)}`);

/* ---- [2] + [3] + [5] je Katalog ---- */
const kataloge = [['assets/universal-items.json', katalogQuelle]];
const distKatalog = resolve(DIST, 'assets/universal-items.json');
if (existsSync(distKatalog)) kataloge.push(['dist/assets/universal-items.json', lies(distKatalog)]);
else fehler.push('[2] dist/assets/universal-items.json fehlt — erst bauen (npm run build), dann pruefen');

const nachGuid = new Map(waffen.map((w) => [w.guid, w]));
let zahlenAusDist = null;
for (const [rel, db] of kataloge) {
  console.log(`\n== ${rel} ==`);
  const items = db.items || [];
  // Record-Id -> Item (auch Aliase und Ausfuehrungen)
  const idx = new Map();
  const reg = (g, it) => { if (g && !idx.has(g)) idx.set(g, it); };
  for (const it of items) {
    const g = it.game;
    if (!g) continue;
    reg(g.guid, it);
    (g.guidAliases || []).forEach((x) => reg(x, it));
    (g.variants || []).forEach((v) => { reg(v.guid, it); (v.guidAliases || []).forEach((x) => reg(x, it)); });
  }

  // [2] Eine Ausfuehrung mit eigener Kategorie (variants[].category) steht
  // unter dieser, sonst gilt die des Items.
  const katVon = (it, guid) => {
    const v = (it.game?.variants || []).find((x) => x.guid === guid || (x.guidAliases || []).includes(guid));
    return v?.category ?? it.category;
  };
  const fehlt = [], falsch = [];
  let verglichen = 0, ohneArtMit = 0;
  for (const w of waffen) {
    const it = idx.get(w.guid);
    if (!it) { fehlt.push(`${w.name} (${w.guid})`); continue; }
    if (w.zu && !w.tag && !w.beleg) { ohneArtMit++; continue; }
    verglichen++;
    const ist = katVon(it, w.guid);
    if (ist !== w.kategorie) falsch.push(`${it.name}${w.zu ? ` (Record ${w.guid}, reist mit ${w.zu})` : ''}: ${ist} statt ${w.kategorie}`);
  }
  console.log(`[2] ${waffen.length - fehlt.length} Records per Record-Id gefunden, ${verglichen} verglichen (${ohneArtMit} mitreisende ohne Waffenart nicht), Kategorie falsch Soll: 0 Ist: ${falsch.length}, nicht im Katalog: ${fehlt.length}`);
  if (falsch.length) fehler.push(`[2] ${rel}: ${falsch.length} Handwaffe(n) nicht unter ihrer Art — sync:items laufen lassen: ${liste(falsch)}`);
  if (fehlt.length) fehler.push(`[2] ${rel}: ${fehlt.length} Handwaffe(n) des Nachweises fehlen im Katalog — Nachweis und Katalog aus einem Lauf committen: ${liste(fehlt)}`);

  // [3]
  const ausNamen = [], wurfOhneBeleg = [], wurzelMitSpiel = [], wurzelOhne = [];
  const jeKat = new Map();
  const idsVon = (it) => [it.game?.guid, ...(it.game?.guidAliases || []), ...(it.game?.variants || []).flatMap((v) => [v.guid, ...(v.guidAliases || [])])].filter(Boolean);
  for (const it of items) {
    if (KLASSE_NACH_KATEGORIE.has(it.category)) {
      jeKat.set(it.category, (jeKat.get(it.category) || 0) + 1);
      if (!idsVon(it).some((g) => nachGuid.get(g)?.tag)) ausNamen.push(`${it.name} (${it.category})`);
    } else if (WURF_WAFFEN.has(it.category)) {
      // Granaten und Minen: ein Record, dessen Beleg genau hierher fuehrt
      jeKat.set(it.category, (jeKat.get(it.category) || 0) + 1);
      const passt = idsVon(it).some((g) => { const w = nachGuid.get(g); return w?.beleg && wurfArt([w.beleg], istMine(w.beleg)).kategorie === it.category; });
      if (!passt) wurfOhneBeleg.push(`${it.name} (${it.category})`);
    } else if (it.category === 'Weapons') {
      (it.game ? wurzelMitSpiel : wurzelOhne).push(it.name);
    }
  }
  console.log(`[3] ${[...jeKat.values()].reduce((a, b) => a + b, 0)} Items unter einer Waffenart, Granaten oder Minen; ohne Tag bzw. Beleg im Nachweis Soll: 0 Ist: ${ausNamen.length + wurfOhneBeleg.length}; unter „Weapons“: ${wurzelMitSpiel.length} mit, ${wurzelOhne.length} ohne Spieldaten`);
  if (wurfOhneBeleg.length) fehler.push(`[3] ${rel}: ${wurfOhneBeleg.length} Item(s) unter Granaten/Minen ohne Record, dessen Beleg aus dem Spiel dorthin fuehrt (Granate = Tag Weapon.FPS.Grenade, Mine = ${MINE_KOMPONENTE}) — datamine:items + sync:items laufen lassen: ${liste(wurfOhneBeleg)}`);
  if (ausNamen.length) fehler.push(`[3] ${rel}: ${ausNamen.length} Item(s) unter einer Waffenart ohne Waffen-Record mit Tag — Art nie aus dem Namen: ${liste(ausNamen)}`);
  if (wurzelMitSpiel.length) fehler.push(`[3] ${rel}: ${wurzelMitSpiel.length} Item(s) mit Spieldaten unter der Sammelkategorie „Weapons“: ${liste(wurzelMitSpiel)}`);
  if (wurzelOhne.length) warnungen.push(`[3] ${rel}: ${wurzelOhne.length} Name(n) ohne Spieldaten unter „Weapons“: ${liste(wurzelOhne)}`);
  if (rel.startsWith('dist/')) zahlenAusDist = jeKat;

  // [5]
  const nachName = new Map();
  for (const it of items) { const k = it.name.toLowerCase(); if (!nachName.has(k)) nachName.set(k, []); nachName.get(k).push(it); }
  const zeugenFehler = [];
  for (const [name, soll] of ZEUGEN) {
    const t = nachName.get(name.toLowerCase());
    if (!t) { zeugenFehler.push(`„${name}“ fehlt im Katalog (Zombie: anderen Zeugen derselben Art waehlen)`); continue; }
    const f = t.filter((it) => it.category !== soll);
    if (f.length) zeugenFehler.push(`„${name}“ unter ${f.map((it) => it.category).join(', ')} statt ${soll}`);
  }
  for (const name of OHNE_RECORD) {
    const t = nachName.get(name.toLowerCase());
    if (!t) continue; // ein verschwundener Name ohne Record ist kein Fehler
    const f = t.filter((it) => /^Weapons\b/.test(it.category));
    if (f.length) zeugenFehler.push(`„${name}“ (ohne Waffen-Record) unter ${f.map((it) => it.category).join(', ')}`);
  }
  console.log(`[5] ${ZEUGEN.length} Zeugen + ${OHNE_RECORD.length} Namen ohne Record — falsch oder fehlend Soll: 0 Ist: ${zeugenFehler.length}`);
  if (zeugenFehler.length) fehler.push(`[5] ${rel}: ${liste(zeugenFehler, 16)}`);

  // [6] Art aus dem Namen gegen die Art des Spiels (nur im committeten Katalog;
  // dist/assets ist dieselbe Datei, eine Warnung genuegt einmal)
  if (rel.startsWith('assets/')) {
    const NAMENSART = { pistol: ['Weapons / Pistol'], rifle: ['Weapons / Rifle'], smg: ['Weapons / SMG'], shotgun: ['Weapons / Shotgun'], sniper: ['Weapons / Sniper'], mg: ['Weapons / LMG', 'Weapons / HMG'], launcher: ['Weapons / Grenade Launcher', 'Weapons / Rocket Launcher', 'Weapons / Missile Launcher'], crossbow: ['Weapons / Crossbow'], railgun: ['Weapons / Railgun'] };
    const SONDERFALL = { toy: 'Weapons / Pistol', medgun: 'Utility / Gadgets' };
    const kippt = [];
    let verglichen = 0;
    for (const it of items) {
      const art = waffenArt(it);
      const spiel = KLASSE_NACH_KATEGORIE.has(it.category) ? it.category : null;
      if (!art && !spiel) continue;
      verglichen++;
      if (art && SONDERFALL[art] === it.category) continue;
      if (!art || !spiel || !NAMENSART[art]?.includes(spiel)) kippt.push(`${it.name}: Name ${art ?? '—'}, Spiel ${spiel ?? it.category}`);
    }
    console.log(`[6] ${verglichen} Handwaffen: Art aus dem Namen gegen die des Spiels, abweichend ${kippt.length}`);
    if (kippt.length) warnungen.push(`[6] ${kippt.length} Handwaffe(n), deren Name eine andere Art nennt als das Spiel — „Ähnliche Items“ ordnet nach dem Namen (scripts/lib/waffen-art.mjs): ${liste(kippt)}`);
  }
}

/* ---- [4] Seitenleiste im Artefakt ---- */
console.log('\n[4] Seitenleiste der Items-Werkbank');
// weiches Trennzeichen der Leiste (trennbar in src/lib/itemKategorien.ts) zaehlt nicht zum Namen
// Ein Durchgang: \u201E&amp;lt;\u201C wird zu \u201E&lt;\u201C, nicht doppelt zu \u201E<\u201C.
const ENTITAET = { shy: '', '#173': '', '#xad': '', amp: '&', '#39': "'", '#x27': "'", quot: '"', lt: '<', gt: '>' };
const entities = (s) => s.replace(/\u00AD/g, '').replace(/&(shy|#173|#xad|amp|#39|#x27|quot|lt|gt);/gi, (_, e) => ENTITAET[e.toLowerCase()]);
let leistenEintraege = 0;
for (const [lang, datei] of [['en', 'items.html'], ['de', 'de/items.html']]) {
  const p = resolve(DIST, datei);
  if (!existsSync(p)) { fehler.push(`[4] dist/${datei} fehlt — erst bauen (npm run build), dann pruefen`); continue; }
  const html = readFileSync(p, 'utf8');
  const blaetter = new Map();
  for (const m of html.matchAll(/<a\b[^>]*\bdata-kat="([^"]+)"[^>]*>\s*<span>([^<]*)<\/span>\s*<em>([^<]*)<\/em>/g)) {
    blaetter.set(m[1], { name: entities(m[2]).trim(), n: Number(m[3].replace(/\D/g, '')) });
  }
  const probleme = [];
  let geprueft = 0;
  for (const k of [...WAFFEN_KLASSEN, MINEN]) {
    const soll = zahlenAusDist?.get(k.kategorie) || 0;
    const slug = k.kategorie.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const b = blaetter.get(slug);
    if (!soll) { if (b) probleme.push(`${k.en}: in der Leiste (${b.n}), aber ohne Items im Katalog`); continue; }
    geprueft++;
    if (!b) { probleme.push(`${k.en} (${slug}) fehlt in der Leiste`); continue; }
    if (b.name !== k[lang]) probleme.push(`${slug}: „${b.name}“ statt „${k[lang]}“`);
    if (b.n !== soll) probleme.push(`${slug}: ${b.n} statt ${soll} Items`);
  }
  if (blaetter.has('weapons')) probleme.push(`Sammelkategorie „weapons“ steht noch in der Leiste (${blaetter.get('weapons').n})`);
  leistenEintraege += geprueft;
  console.log(`    ${datei}: ${blaetter.size} Eintraege gelesen, ${geprueft} Waffenarten geprueft, Abweichungen Soll: 0 Ist: ${probleme.length}`);
  if (blaetter.size < 50) fehler.push(`[4] dist/${datei}: nur ${blaetter.size} Leisten-Eintraege gelesen — Aufbau der Leiste geaendert? Muster in verify-waffenarten.mjs nachziehen`);
  if (probleme.length) fehler.push(`[4] dist/${datei}: ${liste(probleme)}`);
}
if (leistenEintraege < 2 * MIN_ARTEN && !fehler.some((f) => f.startsWith('[4]'))) fehler.push(`[4] nur ${leistenEintraege} Waffenarten in beiden Leisten geprueft (Klinke ${2 * MIN_ARTEN})`);

/* ---- [7] Seiten der Wurfgegenstaende im Artefakt ---- */
// Das Spiel fuehrt die Mine als Typ „Grenade“ und die Leuchtstaebe mit
// Untertyp „Grenade“; bis 04.12.2026 stand das auch im Einleitungssatz
// („ADO-5 Laser Mine — Small Grenade“). Wer nicht unter den Granaten steht,
// heisst auf seiner Seite nicht Granate (ausser im eigenen Namen).
console.log('\n[7] Seiten der Wurfgegenstaende ausserhalb der Granaten (Einleitung, Beschreibung; beide Sprachen)');
const GRANATEN = WURF_ARTEN.find((a) => a.beleg === 'Weapon.FPS.Grenade').kategorie;
const distDb = kataloge.find(([rel]) => rel.startsWith('dist/'))?.[1];
const seitenProbleme = [], seitenAufbau = [];
let seitenGeprueft = 0;
if (distDb) {
  const idx = new Map();
  for (const it of distDb.items || []) {
    const g = it.game;
    if (!g) continue;
    // wie [2]: auch Ausfuehrungen und ihre Aliase (Review #543)
    for (const x of [g.guid, ...(g.guidAliases || []), ...(g.variants || []).flatMap((v) => [v.guid, ...(v.guidAliases || [])])]) if (x && !idx.has(x)) idx.set(x, it);
  }
  // Beschreibung (meta, og) und Einleitung getrennt: jede muss da sein, sonst
  // traegt die doppelte Beschreibung eine fehlende Einleitung (Review #543).
  // Die Einleitung ist reiner Text; gelesen wird bis zum ersten Tag (kein
  // Entfernen von Tags per Regex). Ein leerer Fund zaehlt nicht als Text.
  const voll = (t) => t.trim().length > 20;
  const textVon = (html) => ({
    meta: [...html.matchAll(/<meta\s+(?:name="description"|property="og:description")\s+content="([^"]*)"/g)].map((m) => m[1]).filter(voll),
    lead: [...html.matchAll(/<p\b[^>]*\bclass="dp-lead"[^>]*>([^<]*)/g)].map((m) => m[1]).filter(voll),
  });
  for (const w of waffen) {
    if (!w.wurf || w.zu || w.kategorie === GRANATEN) continue;
    const it = idx.get(w.guid);
    if (!it) continue; // fehlt im Katalog: [2] meldet das
    for (const pfad of [`items/${it.id}.html`, `de/items/${it.id}.html`]) {
      const p = resolve(DIST, pfad);
      if (!existsSync(p)) { seitenAufbau.push(`dist/${pfad} fehlt`); continue; }
      const { meta, lead } = textVon(readFileSync(p, 'utf8'));
      if (!meta.length || !lead.length) { seitenAufbau.push(`dist/${pfad}: ${meta.length ? 'Einleitung' : 'Beschreibung'} nicht gefunden — Muster in verify-waffenarten.mjs nachziehen`); continue; }
      const texte = [...meta, ...lead];
      seitenGeprueft++;
      const namen = [it.name, it.game?.nameDe].filter(Boolean);
      const treffer = texte.map((t) => namen.reduce((s, n) => s.split(n).join(' '), entities(t))).filter((t) => /\b(grenade|granate)/i.test(t));
      if (treffer.length) seitenProbleme.push(`${it.name} (${w.kategorie}, dist/${pfad}): „${treffer[0].trim().slice(0, 90)}“`);
    }
  }
}
const MIN_WURF_SEITEN = 18; // 04.12.2026: 1 Mine + 8 Leuchtstaebe, je zwei Sprachen
console.log(`    ${seitenGeprueft} Seiten geprueft (Klinke ${MIN_WURF_SEITEN}), als Granate bezeichnet Soll: 0 Ist: ${seitenProbleme.length}, Seite oder Text fehlt Soll: 0 Ist: ${seitenAufbau.length}`);
if (seitenAufbau.length) fehler.push(`[7] ${seitenAufbau.length} Seite(n) eines Wurfgegenstands fehlen oder haben keine Beschreibung bzw. Einleitung: ${liste(seitenAufbau)}`);
if (seitenProbleme.length) fehler.push(`[7] ${seitenProbleme.length} Seite(n) eines Wurfgegenstands ausserhalb der Granaten nennen ihn Granate (Spieltyp statt Kategorie, src/lib/itemSeo.ts) — neu bauen: ${liste(seitenProbleme)}`);
if (!seitenProbleme.length && !seitenAufbau.length && distDb && seitenGeprueft < MIN_WURF_SEITEN) fehler.push(`[7] nur ${seitenGeprueft} Seiten von Wurfgegenstaenden geprueft (Klinke ${MIN_WURF_SEITEN})`);

for (const w of warnungen) console.warn(`  ⚠ WARNUNG ${w}`);
if (fehler.length) {
  console.error(`\nverify-waffenarten: ${fehler.length} FEHLER`);
  for (const f of fehler) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`\nverify-waffenarten gruen — ${mitArt} Handwaffen stehen unter ihrer Art aus dem Tag-Baum des Spiels (${belegt} Arten), keine Art aus einem Namen, die Leiste beider Sprachen zeigt sie mit den Zahlen des Katalogs.`);
