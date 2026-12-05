/* ============================================================
   verify-hersteller.mjs — traegt jedes Item den Hersteller, den das
   Spiel ihm gibt, und keinen zufaellig kopierten?

   Anlass (29.11.2026): 23 Items zeigten „Aegis Dynamics“, obwohl ihr Code
   FSKI (Firestorm Kinetics), MXOX (maxOx) oder PRAR (Preacher Armaments)
   war. Im Spiel tragen diese drei Hersteller-Eintraege den Namensschluessel
   von Aegis, aber ihr eigenes Logo — ein kopierter Eintrag. Genauso still:
   Lackierungen verweisen auf eigene Logo-Eintraege mit zufaellig kopierten
   Namen („Ace Astrogation“ fuer Avenger-Lacke, ein Beschreibungssatz als
   Hersteller der P-52-Lacke), Platzhalter (@LOC_PLACEHOLDER bei VOLT) und
   ein Laden („Casaba Outlet“ als Hersteller von microTech-Ware). Die Regel
   steht in scripts/lib/hersteller-ordnung.mjs; datamine-items.mjs und
   build-universal-db.mjs wenden sie an. Dieses Tor prueft das Ergebnis.

     [1] Ein Name, ein Kuerzel: kein Herstellername steht unter zwei
         Kuerzeln (so fiel „Aegis Dynamics“ unter FSKI auf), kein Kuerzel
         unter zwei Namen
     [2] Kein Platzhalter und kein Fremdtext als Hersteller, auch nicht in
         einer Ausfuehrung (game.variants): kein @-Schluessel, kein
         „Unknown“/„Consumable“, keine Leerzeichen am Rand, kein „PH “,
         kein Lack-Logo als Kuerzel, kein Satz, nicht der Itemname selbst,
         kein „Livery“
     [3] Lackierungen, die das Spiel einem Schiff zuordnet
         (src/data/ship-paints.json), tragen den Hersteller dieses Schiffs
         (src/data/vehicles.json; Name oder Kuerzel); Lack fuer Schiffe
         verschiedener Hersteller traegt einen davon oder keinen; Decke
         fuer Lackierungen ganz ohne Hersteller
     [4] Benannte Zeugen: je ein Item jeder Fehlerart traegt den richtigen
         Hersteller, und fuenf grosse Hersteller tragen ihr Kuerzel (der
         meistgenutzte Record, nicht ein leeres Geschwister wie TRAS bei
         Aegis). Zombie-Waechter: fehlt ein Zeuge im Katalog, reisst das
         Tor — ersetzen, nicht streichen.

   Gegen beide Kataloge: assets/universal-items.json (committet) und das
   Artefakt dist/assets/universal-items.json.

   Selbstauskunft: Items mit Hersteller, Namen, Kuerzel, Ausfuehrungen,
   Lackierungen (per Schiff geprueft, ohne Hersteller), Zeugen; Klinken
   fuer Items mit Hersteller, Namen und per Schiff gepruefte Lackierungen.
   Kein git, kein Netz, kein Kindprozess.

     node scripts/verify-hersteller.mjs [--dist <Ordner>]
   ============================================================ */
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brauchbarerName, herstellerSchluessel, istLackLogo } from './lib/hersteller-ordnung.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const DIST = arg('--dist') ? resolve(arg('--dist')) : resolve(ROOT, 'dist');
const lies = (p) => JSON.parse(readFileSync(p, 'utf8'));

// Klinken (nur nach oben; nach unten nur per Commit, der die Ursache nennt).
// 6550 -> 6545 am 03.12.2026: „Treat Injuries“ und „Mining Modules“ sind
// keine Items (geliehene Aufschriften, scripts/lib/namens-schluessel.mjs), und
// RN-7s fuehrt als Duese und Tankarm den Hersteller je Ausfuehrung (6548).
const MIN_MIT_HERSTELLER = 6545; // 29.11.2026: 6.592 Items mit Hersteller nach der Regel (Datenlauf 13220821)
const MIN_NAMEN = 108; // verschiedene Herstellernamen (29.11.2026: 111, Schreibweisen zusammengelegt, ohne Lack-Logos und Platzhalter)
const MIN_LACK_PER_SCHIFF = 950; // Lackierungen, die ship-paints einem Schiff zuordnet (29.11.2026: 966)
const MAX_LACK_OHNE = 12; // Decke: Lackierungen ganz ohne Hersteller (29.11.2026: 8, Hyun und Marauder ohne Schiff)

// Zeugen je Fehlerart. Fehlt ein Name im Katalog: einen anderen Zeugen derselben Art waehlen.
const ZEUGEN = [
  ['Arrester III Missile', 'Firestorm Kinetics', 'FSKI traegt im Spiel den Namensschluessel von Aegis'],
  ['Colossus Bomb', 'Firestorm Kinetics', 'FSKI, Kopf in anderer Schreibweise „FireStorm Kinetics“'],
  ['NDB-28 Repeater', 'maxOx', 'MXOX traegt im Spiel den Namensschluessel von Aegis'],
  ['NN-13 Cannon', 'maxOx', 'MXOX'],
  ['Absolution Distortion Scattergun', 'Preacher Armaments', 'PRAR traegt im Spiel den Namensschluessel von Aegis'],
  ['Avenger Copernicus Livery', 'Aegis Dynamics', 'Lack-Logo mit kopiertem Namen „Ace Astrogation“'],
  ['P-Series Fortuna Livery', 'Kruger Intergalactic', 'Lack-Logo mit einem Beschreibungssatz als Name'],
  ['Anvil Carrack PHB Flight Blade', 'Broad & Rabiee', 'Record des Schiffsherstellers, Kopf nennt den Teilehersteller'],
  ['Pico the Penguin Plushie', 'microTech', 'Record mit dem Ladennamen „Casaba Outlet“'],
  ['DR Model-XJ1 Repeater', 'Associated Science and Development', 'Name mit Vorsatz „PH “'],
  ['Fresnel Energy LMG', 'Verified Offworld Laser Technologies', 'Record von Klaus & Werner, Kopf nennt VOLT'],
];

// Kuerzel je Name: der Record, auf den die meisten Items verweisen. Ein leeres
// Geschwister mit gleichem Namen (TRAS bei Aegis, ROO bei Sakura Sun) ist es nie.
const KUERZEL = {
  'Aegis Dynamics': 'AEGS',
  'Sakura Sun': 'SASU',
  'Roberts Space Industries': 'RSI',
  'Greycat Industrial': 'GRIN',
  'Firestorm Kinetics': 'FSKI',
};

const fehler = [];
const liste = (xs, n = 8) => xs.slice(0, n).join(', ') + (xs.length > n ? ` … (+${xs.length - n})` : '');

// Fahrzeuge und Lack -> Schiff
const fahrzeuge = new Map((lies(resolve(ROOT, 'src/data/vehicles.json')).vehicles || []).map((v) => [v.id, v]));
const schiffeNachLack = new Map();
for (const [sid, s] of Object.entries(lies(resolve(ROOT, 'src/data/ship-paints.json')).ships || {})) {
  for (const p of s.paints || []) {
    if (!p.id) continue;
    if (!schiffeNachLack.has(p.id)) schiffeNachLack.set(p.id, new Set());
    schiffeNachLack.get(p.id).add(sid);
  }
}
console.log(`verify-hersteller: ${fahrzeuge.size} Fahrzeuge, ${schiffeNachLack.size} Lackierungen mit Schiff (src/data/ship-paints.json)`);

/** Warum dieser Herstellername kein Herstellername ist (null = in Ordnung). */
function mangel(name, code, itemName) {
  if (typeof name !== 'string') return 'kein Text';
  if (!brauchbarerName(name)) return 'Platzhalter';
  if (name !== name.trim()) return 'Leerzeichen am Rand';
  if (/^PH\s/.test(name)) return 'Vorsatz „PH “';
  if (code && istLackLogo(code)) return `Lack-Logo ${code} als Kuerzel`;
  if (name.length > 48 || name.split(/\s+/).length > 6 || /[.!?]\s+\S/.test(name)) return 'Satz statt Name';
  if (/\b(livery|lackierung|paint)\b/i.test(name)) return 'Lackname';
  if (itemName && name.trim().toLowerCase() === String(itemName).trim().toLowerCase()) return 'Itemname';
  return null;
}

const kataloge = [['assets/universal-items.json', resolve(ROOT, 'assets/universal-items.json')]];
const distKatalog = resolve(DIST, 'assets/universal-items.json');
if (existsSync(distKatalog)) kataloge.push(['dist/assets/universal-items.json', distKatalog]);
else fehler.push('dist/assets/universal-items.json fehlt — erst bauen (npm run build), dann pruefen');

for (const [rel, pfad] of kataloge) {
  const items = lies(pfad).items || [];
  console.log(`\n${rel}: ${items.length} Items`);

  // [1] Ein Name, ein Kuerzel
  const kuerzelJeName = new Map(), namenJeKuerzel = new Map();
  let mitHersteller = 0;
  const paar = (name, kuerzel) => {
    const code = kuerzel || '(ohne)';
    if (!kuerzelJeName.has(name)) kuerzelJeName.set(name, new Map());
    const k = kuerzelJeName.get(name);
    k.set(code, (k.get(code) || 0) + 1);
    if (kuerzel) {
      if (!namenJeKuerzel.has(code)) namenJeKuerzel.set(code, new Map());
      const n = namenJeKuerzel.get(code);
      n.set(name, (n.get(name) || 0) + 1);
    }
  };
  for (const it of items) {
    const g = it.game;
    if (!g) continue;
    if (g.manufacturer) { mitHersteller++; paar(g.manufacturer, g.manufacturerCode); }
    // Ausfuehrungen tragen seit dem 29.11.2026 ihr Kuerzel mit (verify:geschwister);
    // eine ohne Kuerzel zaehlt als „(ohne)“ und faellt neben einer mit Kuerzel auf
    for (const v of g.variants || []) if (v.manufacturer) paar(v.manufacturer, v.manufacturerCode);
  }
  const haeufigste = (m) => { const xs = [...m].sort((a, b) => b[1] - a[1]); return xs.slice(0, 3).map(([x, z]) => `${x} (${z})`).join(' / ') + (xs.length > 3 ? ` / … ${xs.length - 3} weitere` : ''); };
  const mehrKuerzel = [...kuerzelJeName].filter(([, m]) => m.size > 1).map(([n, m]) => `„${n}“ unter ${m.size} Kuerzeln: ${haeufigste(m)}`);
  const mehrNamen = [...namenJeKuerzel].filter(([, m]) => m.size > 1).map(([c, m]) => `${c} unter ${m.size} Namen: ${haeufigste(m)}`);
  // Schreibweisen: zwei Namen, die nur in Gross-/Kleinschreibung, „&“/„and“ oder Zeichen abweichen
  const jeSchluessel = new Map();
  for (const n of kuerzelJeName.keys()) {
    const s = herstellerSchluessel(n);
    if (!jeSchluessel.has(s)) jeSchluessel.set(s, []);
    jeSchluessel.get(s).push(n);
  }
  const schreibweisen = [...jeSchluessel.values()].filter((ns) => ns.length > 1).map((ns) => ns.map((n) => `„${n}“`).join(' = '));
  console.log(`[1] ${mitHersteller} Items mit Hersteller (Klinke ${MIN_MIT_HERSTELLER}), ${kuerzelJeName.size} Namen (Klinke ${MIN_NAMEN}), ${namenJeKuerzel.size} Kuerzel — Name unter mehreren Kuerzeln Soll: 0 Ist: ${mehrKuerzel.length}; Kuerzel mit mehreren Namen Soll: 0 Ist: ${mehrNamen.length}; Schreibweisen eines Namens Soll: 0 Ist: ${schreibweisen.length}`);
  if (mehrKuerzel.length) fehler.push(`[1] ${rel}: ${mehrKuerzel.length} Herstellername(n) unter mehreren Kuerzeln — kopierter Eintrag im Spiel? Regel in scripts/lib/hersteller-ordnung.mjs — ${liste(mehrKuerzel, 5)}`);
  if (mehrNamen.length) fehler.push(`[1] ${rel}: ${mehrNamen.length} Kuerzel mit mehreren Namen — ${liste(mehrNamen, 5)}`);
  if (schreibweisen.length) fehler.push(`[1] ${rel}: ${schreibweisen.length} Hersteller in mehreren Schreibweisen — ${liste(schreibweisen, 5)}`);
  if (mitHersteller < MIN_MIT_HERSTELLER) fehler.push(`[1] ${rel}: nur ${mitHersteller} Items mit Hersteller (Klinke ${MIN_MIT_HERSTELLER}) — Datenlauf ohne Herstellerverweise?`);
  if (kuerzelJeName.size < MIN_NAMEN) fehler.push(`[1] ${rel}: nur ${kuerzelJeName.size} Herstellernamen (Klinke ${MIN_NAMEN})`);

  // [2] Kein Platzhalter, kein Fremdtext
  const maengel = [];
  let ausfuehrungen = 0;
  for (const it of items) {
    const g = it.game;
    if (!g) continue;
    if (g.manufacturer != null || g.manufacturerCode != null) {
      if (g.manufacturer == null) maengel.push(`${it.name}: Kuerzel ${g.manufacturerCode} ohne Namen`);
      else { const m = mangel(g.manufacturer, g.manufacturerCode, it.name); if (m) maengel.push(`${it.name}: „${g.manufacturer}“ (${m})`); }
    }
    for (const v of g.variants || []) {
      if (v.manufacturer == null && v.manufacturerCode == null) continue;
      ausfuehrungen++;
      if (v.manufacturer == null) { maengel.push(`${it.name} S${v.size ?? '?'}: Kuerzel ${v.manufacturerCode} ohne Namen`); continue; }
      const m = mangel(v.manufacturer, v.manufacturerCode, it.name);
      if (m) maengel.push(`${it.name} S${v.size ?? '?'}: „${v.manufacturer}“ (${m})`);
    }
  }
  console.log(`[2] Hersteller geprueft: ${mitHersteller} Items + ${ausfuehrungen} Ausfuehrungen — Platzhalter oder Fremdtext Soll: 0 Ist: ${maengel.length}`);
  if (maengel.length) fehler.push(`[2] ${rel}: ${maengel.length} Hersteller sind kein Herstellername — ${liste(maengel, 6)}`);

  // [3] Lackierung = Hersteller ihres Schiffs
  let lack = 0, perSchiff = 0, mehrdeutig = 0;
  const lackOhne = [], lackFalsch = [];
  for (const it of items) {
    const g = it.game;
    if (g?.gameType !== 'Paints') continue;
    lack++;
    if (!g.manufacturer) lackOhne.push(it.name);
    const schiffe = new Set();
    for (const guid of [g.guid, ...(g.guidAliases || [])]) for (const s of schiffeNachLack.get(guid) || []) schiffe.add(s);
    const hersteller = new Map();
    for (const s of schiffe) { const f = fahrzeuge.get(s); if (f?.manufacturer) hersteller.set(herstellerSchluessel(f.manufacturer), f); }
    if (!hersteller.size) continue;
    const passt = (f) => g.manufacturer && (herstellerSchluessel(g.manufacturer) === herstellerSchluessel(f.manufacturer)
      || (f.makerCode && g.manufacturerCode && f.makerCode.toLowerCase() === g.manufacturerCode.toLowerCase()));
    if (hersteller.size > 1) {
      // Lack fuer Schiffe verschiedener Hersteller: lackHersteller vergibt dann
      // keinen Schiffshersteller. Ein Hersteller, der keines dieser Schiffe
      // baut, ist trotzdem falsch; ohne Hersteller zaehlt er in die Decke.
      mehrdeutig++;
      if (g.manufacturer && ![...hersteller.values()].some(passt)) lackFalsch.push(`${it.name}: „${g.manufacturer}“, Schiffe von ${[...hersteller.values()].map((f) => `„${f.manufacturer}“`).join(' / ')}`);
      continue;
    }
    perSchiff++;
    const f = [...hersteller.values()][0];
    if (!passt(f)) lackFalsch.push(`${it.name}: „${g.manufacturer ?? '—'}“ statt „${f.manufacturer}“ (${f.id})`);
  }
  console.log(`[3] ${lack} Lackierungen, ${perSchiff} per Schiff geprueft (Klinke ${MIN_LACK_PER_SCHIFF}), ${mehrdeutig} fuer Schiffe verschiedener Hersteller (Hersteller muss einer davon sein) — anderer Hersteller als das Schiff Soll: 0 Ist: ${lackFalsch.length}; ohne Hersteller ${lackOhne.length} (Decke ${MAX_LACK_OHNE})`);
  if (lackFalsch.length) fehler.push(`[3] ${rel}: ${lackFalsch.length} Lackierung(en) mit anderem Hersteller als ihr Schiff — Bau mit scripts/build-universal-db.mjs (lackHersteller) — ${liste(lackFalsch, 5)}`);
  if (perSchiff < MIN_LACK_PER_SCHIFF) fehler.push(`[3] ${rel}: nur ${perSchiff} Lackierungen per Schiff geprueft (Klinke ${MIN_LACK_PER_SCHIFF}) — ship-paints.json oder guid der Lackierungen verloren?`);
  if (lackOhne.length > MAX_LACK_OHNE) fehler.push(`[3] ${rel}: ${lackOhne.length} Lackierungen ohne Hersteller (Decke ${MAX_LACK_OHNE}) — ${liste(lackOhne, 6)}`);

  // [4] Benannte Zeugen
  const nachName = new Map();
  for (const it of items) { const k = it.name.toLowerCase(); if (!nachName.has(k)) nachName.set(k, []); nachName.get(k).push(it); }
  const zeugenFehler = [];
  for (const [name, soll, anlass] of ZEUGEN) {
    const treffer = nachName.get(name.toLowerCase());
    if (!treffer) { zeugenFehler.push(`„${name}“ fehlt im Katalog (Zombie: Zeugen derselben Art waehlen — ${anlass})`); continue; }
    const falsch = treffer.filter((it) => it.game?.manufacturer !== soll);
    if (falsch.length) zeugenFehler.push(`„${name}“: ${falsch.map((it) => `„${it.game?.manufacturer ?? '—'}“`).join(', ')} statt „${soll}“ (${anlass})`);
  }
  for (const [name, soll] of Object.entries(KUERZEL)) {
    const k = kuerzelJeName.get(name);
    if (!k) { zeugenFehler.push(`„${name}“ steht an keinem Item (Zombie: anderen grossen Hersteller waehlen)`); continue; }
    const ist = [...k.keys()];
    if (ist.length !== 1 || ist[0] !== soll) zeugenFehler.push(`„${name}“ unter ${ist.join(' / ')} statt ${soll} (Kuerzel = meistgenutzter Record)`);
  }
  console.log(`[4] ${ZEUGEN.length} Zeugen + ${Object.keys(KUERZEL).length} Kuerzel-Zeugen (${Object.values(KUERZEL).join(', ')}) — falsch oder fehlend Soll: 0 Ist: ${zeugenFehler.length}`);
  if (zeugenFehler.length) fehler.push(`[4] ${rel}: ${liste(zeugenFehler, 16)}`);
}

if (fehler.length) {
  console.error(`\nverify-hersteller: ${fehler.length} FEHLER`);
  for (const f of fehler) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log('\nverify-hersteller gruen — jeder vergebene Hersteller ist ein echter Herstellername, je Name ein Kuerzel, Lackierungen tragen den Hersteller ihres Schiffs; Items ohne Hersteller prueft dieses Tor nicht.');
