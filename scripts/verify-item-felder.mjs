// verify-item-felder.mjs — jedes Feld des Item-Katalogs hat eine belegte
// Quelle, und jeder Wert, den die Seite zeigt, ist gegen die Spieldaten
// gegengeprueft (Schiene A: kein git, kein Netz, keine Spielinstallation).
//
// WARUM ES DEN GIBT (Krisz 29.11.2026: „bei jedem item MUSS jede datenpunkt
// IMMER stimmen!"): Die Gegenprobe gegen die Spieldaten (verify:item-spieldaten)
// braucht die Data.p4k und laeuft deshalb nur auf dem Betreiber-Rechner. Dieses
// Tor sorgt dafuer, dass keine Auslieferung an ihr vorbeikommt: Ein Wert, der
// seit der letzten gruenen Gegenprobe anders aussieht, ein Feld, das neu in den
// Katalog kommt, und eine Anzeige, die einen ungeprueften Wert liest, reissen
// hier.
//
// ZUSICHERUNGEN (alle FEHLER, wo nicht anders gesagt)
//   1  Register (scripts/lib/item-feldregister.mjs): jedes Feld, das der
//      Katalog fuehrt (Eintrag, game, game.stats, game.variants[] samt stats)
//      und jedes Feld der Typen in src/lib/items.ts steht dort mit Quelle.
//      Ein Tor-Feld nennt nur npm-Skripte, die es gibt; ein Regel-Feld ein
//      Modul, das es gibt. Eine Ausnahme ohne Katalogwert ist ein Zombie.
//      Registereintraege ohne Katalogwert: WARNUNG.
//   2  Anzeige: Datenblatt (src/lib/itemStats.ts) und Werkbank
//      (assets/items-werkbank.js) lesen in ihren Wertefunktionen nur Felder,
//      die das Register als angezeigt fuehrt. Angezeigte Felder, die keine
//      der Funktionen liest: WARNUNG.
//   3  Abgeleitete Werte rechnen auf: DPS = Schaden je Schuss x Feuerrate / 60
//      (und steht genau dann, wenn beides steht und keine Explosion), Reichweite
//      = Geschwindigkeit x Flugzeit, sizes = Groessen der Ausfuehrungen (size nur, wenn alle gleich gross);
//      Kugeln ganzzahlig ab 2, voll geladen nur mit Ladezeit.
//      Plaetze der Halter (ordnance): Form je Gruppe (ganze Zahlen ab 1,
//      Spanne nur sizeMin < size, bekannte Art) und nur an Haltern.
//   4  Keine Kopfzeile der Spielbeschreibung, deren Wert die Seite daneben
//      strukturiert zeigt (Hersteller, Groesse, Grade, Temperatur …).
//   5  Gegenprobe: Jedes Item mit Spieldaten traegt die Pruefsumme, die der
//      letzte gruene Lauf von verify:item-spieldaten in
//      scripts/lib/item-gegenprobe.json geschrieben hat (assets/ und dist/),
//      und jedes Spielfeld mit Katalogwerten wurde dort geprueft.
//   6  Halter-Seiten: jede gebaute Item-Seite (EN und DE) eines Halters mit
//      Plaetzen zeigt jede Gruppe als „8 × S1" (Krisz 03.12.2026: „es sollte
//      grundsätzlich dabei stehen"); gelesen wird dist/, nicht die Quelle.
//   Klinken fuer Items, Felder, gelesene Anzeigefelder, Rechnungen,
//   Stempel-Items und Halter-Seiten.
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAME_FELDER, STAT_FELDER, ITEM_FELDER, VARIANT_FELDER, schnittSumme } from './lib/item-feldregister.mjs';
import { KOPF_DOPPELT, KOPF_WENN_WERT } from './lib/item-feldpruefung.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lies = (rel) => readFileSync(resolve(ROOT, rel), 'utf8');
const fail = [];
const warn = [];
const need = (ok, msg) => { if (!ok) fail.push(msg); };
const liste = (xs, n = 5) => xs.slice(0, n).join('; ') + (xs.length > n ? ` … (+${xs.length - n})` : '');

// Klinken (Stand 29.11.2026, CL 13220821; halterSeiten 03.12.2026: 76 Halter x EN/DE)
const KLINKEN = { items: 7000, felder: 100, anzeigeFelder: 40, rechnungen: 600, stempel: 7000, halterSeiten: 152 };

const REGISTER = { item: ITEM_FELDER, game: GAME_FELDER, stats: STAT_FELDER, variant: VARIANT_FELDER };
const pkg = JSON.parse(lies('package.json'));

/* ---------------- [1] Register ---------------- */
const katalog = JSON.parse(lies('assets/universal-items.json'));
const gesehen = { item: new Map(), game: new Map(), stats: new Map(), variant: new Map() };
const sieh = (ebene, k, it) => { const m = gesehen[ebene]; if (!m.has(k)) m.set(k, { n: 0, bsp: it.id }); m.get(k).n++; };
let mitSpieldaten = 0;
// Die Marke „ohne Werte" nimmt ein Item aus der Werteprobe der Gegenprobe
// (Moebel, Pflanzen …): neben Werten wuerde sie diese ungeprueft durchlassen
// (cubic zu PR #516). Werte und Marke zugleich: FEHLER.
let ohneWerteMarken = 0;
const ohneWerteMitWerten = [];
const hatWerte = (st) => !!st && Object.keys(st).length > 0;
for (const it of katalog.items) {
  for (const k of Object.keys(it)) sieh('item', k, it);
  const g = it.game;
  if (!g) continue;
  mitSpieldaten++;
  if (g.ohneWerte) {
    ohneWerteMarken++;
    if (hatWerte(g.stats) || (g.variants || []).some((v) => hatWerte(v?.stats))) ohneWerteMitWerten.push(it.id);
  }
  for (const k of Object.keys(g)) sieh('game', k, it);
  for (const k of Object.keys(g.stats || {})) sieh('stats', k, it);
  for (const v of g.variants || []) {
    for (const k of Object.keys(v || {})) sieh('variant', k, it);
    for (const k of Object.keys(v?.stats || {})) sieh('stats', k, it);
  }
}
let registerFelder = 0;
for (const [ebene, reg] of Object.entries(REGISTER)) {
  registerFelder += Object.keys(reg).length;
  for (const [k, { n, bsp }] of gesehen[ebene]) if (!reg[k]) fail.push(`[1] Feld ${ebene}.${k} (${n} Items, etwa ${bsp}) steht nicht im Register scripts/lib/item-feldregister.mjs — erst Quelle und Gegenprobe festlegen`);
  for (const [k, r] of Object.entries(reg)) {
    const n = gesehen[ebene].get(k)?.n ?? 0;
    if (r.quelle === 'ausnahme') {
      if (n) warn.push(`[1] Ausnahme ${ebene}.${k} in ${n} Items: ${r.grund}`);
      else fail.push(`[1] Ausnahme ${ebene}.${k} ohne Katalogwert (Zombie) — Registereintrag streichen (${r.grund})`);
    } else if (!n) warn.push(`[1] ${ebene}.${k} steht im Register, aber in keinem Item`);
    if (r.quelle === 'tor') {
      const tore = Array.isArray(r.pruefung) ? r.pruefung : [];
      need(tore.length > 0, `[1] Tor-Feld ${ebene}.${k} nennt kein Tor`);
      for (const t of tore) need(!!pkg.scripts?.[t], `[1] Tor-Feld ${ebene}.${k} nennt ${t}, das es in package.json nicht gibt — Feld ist ungeprueft`);
    }
    if (r.quelle === 'regel') need(!!r.modul && existsSync(resolve(ROOT, r.modul)), `[1] Regel-Feld ${ebene}.${k} nennt das Modul ${r.modul ?? '(keins)'}, das es nicht gibt`);
    need(['spieldaten', 'spieltext', 'abgeleitet', 'tor', 'regel', 'ausnahme', 'marke'].includes(r.quelle), `[1] ${ebene}.${k}: unbekannte Quelle ${r.quelle}`);
  }
}
// Typen der Anzeige: jedes benannte Feld steht im Register
const typen = lies('src/lib/items.ts');
const felderVon = (name) => {
  const m = new RegExp(`export interface ${name} \\{([\\s\\S]*?)\\n\\}`).exec(typen);
  if (!m) return null;
  return [...m[1].matchAll(/^\s{2}([A-Za-z_]\w*)\??:/gm)].map((x) => x[1]);
};
let typFelder = 0;
for (const [typ, ebene] of [['ItemStats', 'stats'], ['ItemGame', 'game'], ['ItemVariant', 'variant'], ['Item', 'item']]) {
  const fs = felderVon(typ);
  need(fs && fs.length, `[1] Typ ${typ} in src/lib/items.ts nicht gefunden — Leser anpassen`);
  for (const k of fs || []) { typFelder++; need(!!REGISTER[ebene][k], `[1] src/lib/items.ts ${typ}.${k} steht nicht im Register — ein Feld, das die Anzeige lesen kann, braucht eine Quelle`); }
}
console.log(`[1] Register: ${registerFelder} Felder (Klinke ${KLINKEN.felder}); Katalog ${katalog.items.length} Items, ${mitSpieldaten} mit Spieldaten (Klinke ${KLINKEN.items}), ${[...Object.values(gesehen)].reduce((a, m) => a + m.size, 0)} verschiedene Felder; ${typFelder} Typfelder in src/lib/items.ts`);
need(registerFelder >= KLINKEN.felder, `[1] nur ${registerFelder} Felder im Register, Klinke ${KLINKEN.felder}`);
need(mitSpieldaten >= KLINKEN.items, `[1] nur ${mitSpieldaten} Items mit Spieldaten, Klinke ${KLINKEN.items}`);
console.log(`[1] Marke „ohne Werte": ${ohneWerteMarken} Items, davon mit Werten — Soll: 0   Ist: ${ohneWerteMitWerten.length}`);
need(!ohneWerteMitWerten.length, `[1] ${ohneWerteMitWerten.length} Item(s) tragen die Marke „ohne Werte" UND Werte — die Marke nimmt sie aus der Gegenprobe, die Werte stuenden ungeprueft auf der Seite; Datenlauf (scripts/build-universal-db.mjs) pruefen — ${liste(ohneWerteMitWerten)}`);

/* ---------------- [2] Anzeige ---------------- */
/** Rumpf einer Funktion (Klammern gezaehlt; reicht fuer diese Dateien). */
function rumpf(src, name) {
  const m = new RegExp(`function ${name}\\s*\\(`).exec(src);
  if (!m) return null;
  let i = m.index + m[0].length, tiefe = 1;
  while (i < src.length && tiefe) { if (src[i] === '(') tiefe++; else if (src[i] === ')') tiefe--; i++; }
  const start = src.indexOf('{', i);
  if (start < 0) return null;
  tiefe = 0;
  for (let j = start; j < src.length; j++) {
    if (src[j] === '{') tiefe++;
    else if (src[j] === '}' && --tiefe === 0) return src.slice(start, j + 1);
  }
  return null;
}
const LESER = [
  { datei: 'src/lib/itemStats.ts', fn: 'statRows', v: 's', ebene: 'stats' },
  { datei: 'src/lib/itemStats.ts', fn: 'primaryStat', v: 's', ebene: 'stats' },
  { datei: 'src/lib/itemStats.ts', fn: 'specChips', v: 'g', ebene: 'game' },
  { datei: 'assets/items-werkbank.js', fn: 'statEntries', v: 's', ebene: 'stats' },
  { datei: 'assets/items-werkbank.js', fn: 'kennStats', v: 's', ebene: 'stats' },
  { datei: 'assets/items-werkbank.js', fn: 'primaryStatOhneArt', v: 's', ebene: 'stats' },
  { datei: 'assets/items-werkbank.js', fn: 'primaryStat', v: 's', ebene: 'stats' },
  // Kopfzeile je Ausfuehrung (Groesse, Hersteller, Grade, Teil, Klasse); ihre
  // Werte zeigt statRows wie oben (cubic zu PR #516: lag ausserhalb von [2])
  { datei: 'src/lib/itemStats.ts', fn: 'variantHeads', v: 'v', ebene: 'variant' },
  { datei: 'assets/items-werkbank.js', fn: 'variantKoepfe', v: 'v', ebene: 'variant' },
  // Grundkopf und Tabelle (ab VARIANT_TABELLE_AB) seit 03.12.2026: variantHeads
  // setzt auf grundKoepfe auf und trennt gleiche Koepfe mit Schiffen oder Werten
  { datei: 'src/lib/itemStats.ts', fn: 'grundKoepfe', v: 'v', ebene: 'variant' },
  { datei: 'assets/items-werkbank.js', fn: 'grundKoepfe', v: 'v', ebene: 'variant' },
  { datei: 'src/lib/itemStats.ts', fn: 'variantTabelle', v: 'v', ebene: 'variant' },
  { datei: 'assets/items-werkbank.js', fn: 'varTabelle', v: 'v', ebene: 'variant' },
];
const gelesen = { stats: new Set(), game: new Set(), variant: new Set() };
const quellen = {};
for (const l of LESER) {
  const r = rumpf((quellen[l.datei] ??= lies(l.datei)), l.fn);
  if (!r) { fail.push(`[2] ${l.datei}: Funktion ${l.fn} nicht gefunden — LESER anpassen`); continue; }
  // Punkt- und feste Klammerzugriffe (s.x, s?.x, s['x'], s?.['x']); ein
  // Klammerzugriff mit Variable laesst sich hier nicht lesen und ist FEHLER
  const ks = new Set([
    ...[...r.matchAll(new RegExp(`\\b${l.v}\\??\\.([A-Za-z_]\\w*)`, 'g'))].map((x) => x[1]),
    ...[...r.matchAll(new RegExp(`\\b${l.v}(?:\\?\\.)?\\[\\s*(['"\`])([A-Za-z_]\\w*)\\1\\s*\\]`, 'g'))].map((x) => x[2]),
  ]);
  for (const x of r.matchAll(new RegExp(`\\b${l.v}(?:\\?\\.)?\\[\\s*(?!(['"\`])[A-Za-z_]\\w*\\1\\s*\\])([^\\]]*)\\]`, 'g'))) fail.push(`[2] ${l.datei} ${l.fn}: Zugriff ${x[0]} mit veraenderlichem Schluessel — das Tor sieht nicht, welches Feld angezeigt wird; als feste Felder schreiben`);
  need(ks.size > 0, `[2] ${l.datei} ${l.fn}: liest kein Feld von ${l.v} — LESER anpassen`);
  for (const k of ks) {
    gelesen[l.ebene].add(k);
    const reg = REGISTER[l.ebene][k];
    if (!reg) fail.push(`[2] ${l.datei} ${l.fn} zeigt ${l.ebene}.${k}, das nicht im Register steht — Wert ohne Gegenprobe auf der Seite`);
    else if (!reg.anzeige) fail.push(`[2] ${l.datei} ${l.fn} zeigt ${l.ebene}.${k}, das Register fuehrt es als nicht angezeigt — Register oder Anzeige richtigstellen`);
  }
}
for (const [k, r] of Object.entries(STAT_FELDER)) if (r.anzeige && !gelesen.stats.has(k)) warn.push(`[2] stats.${k} gilt im Register als angezeigt, keine Wertefunktion liest es`);
const anzeigeFelder = gelesen.stats.size + gelesen.game.size + gelesen.variant.size;
console.log(`[2] Anzeige: ${LESER.length} Wertefunktionen lesen ${gelesen.stats.size} Wertefelder, ${gelesen.game.size} Angaben und ${gelesen.variant.size} Felder der Ausfuehrungen (Klinke ${KLINKEN.anzeigeFelder})`);
need(anzeigeFelder >= KLINKEN.anzeigeFelder, `[2] nur ${anzeigeFelder} gelesene Anzeigefelder, Klinke ${KLINKEN.anzeigeFelder}`);

/* ---------------- [3] Abgeleitete Werte ---------------- */
const summe = (d) => (d && typeof d === 'object' ? Object.values(d).reduce((a, b) => a + (typeof b === 'number' ? b : 0), 0) : 0);
let rechnungen = 0;
const r3 = { dps: [], range: [], sizes: [], pellets: [], geladen: [], ordnance: [] };
// Plaetze der Halter: Form je Gruppe (scripts/datamine-items.mjs, halterPlaetze)
const HALTER = new Set(['MissileLauncher', 'BombLauncher', 'GroundVehicleMissileLauncher']);
const ORD_ARTEN = new Set(['bomb', 'missile', 'torpedo', 'groundMissile']);
const ganz = (x) => Number.isInteger(x) && x >= 1;
const ordFormOk = (o) => Array.isArray(o) && o.length > 0 && o.every((g) => g && typeof g === 'object'
  && Object.keys(g).every((k) => ['count', 'sizeMin', 'size', 'kinds'].includes(k))
  && ganz(g.count) && ganz(g.size) && (g.sizeMin === undefined || (ganz(g.sizeMin) && g.sizeMin < g.size))
  && Array.isArray(g.kinds) && g.kinds.length > 0 && g.kinds.every((k) => ORD_ARTEN.has(k)) && g.kinds.join() === [...new Set(g.kinds)].sort().join());
for (const it of katalog.items) {
  const g = it.game;
  if (!g) continue;
  const saetze = [g.stats, ...(g.variants || []).map((v) => v?.stats)].filter(Boolean);
  for (const s of saetze) {
    const soll = s.damage && s.fireRate && !s.explosionDamage ? Math.round(((summe(s.damage) * s.fireRate) / 60) * 100) / 100 : null;
    if (s.dps != null || soll != null) {
      rechnungen++;
      if (s.dps == null) r3.dps.push(`${it.id} (fehlt, soll ${soll})`);
      else if (soll == null) r3.dps.push(`${it.id} (${s.dps} ohne Schaden und Feuerrate oder mit Explosion)`);
      else {
        // Schaden und Feuerrate stehen auf 2 Stellen gerundet, die DPS ist aus
        // den ungerundeten Werten gerechnet (Bulldog: 17,496 x 750/min = 218,70,
        // aus dem gezeigten 17,5 waeren es 218,75): so viel Spiel hat die Rechnung
        const spiel = (0.005 * Object.keys(s.damage).length * s.fireRate + 0.005 * summe(s.damage)) / 60 + 0.011;
        if (Math.abs(s.dps - soll) > spiel) r3.dps.push(`${it.id} (${s.dps}, soll ${soll})`);
      }
    }
    if (s.range != null || (s.speed && s.lifetime && g.gameType === 'WeaponGun')) {
      rechnungen++;
      const sr = s.speed && s.lifetime ? s.speed * s.lifetime : null;
      if (s.range == null) r3.range.push(`${it.id} (fehlt, soll ${Math.round(sr)})`);
      else if (sr == null || Math.abs(s.range - sr) > Math.max(1, sr * 2e-3)) r3.range.push(`${it.id} (${s.range}, soll ${sr == null ? 'keine' : Math.round(sr)})`);
    }
    if (s.pellets != null) { rechnungen++; if (!(Number.isInteger(s.pellets) && s.pellets >= 2)) r3.pellets.push(`${it.id} (${s.pellets})`); }
    if (s.damageCharged != null) { rechnungen++; if (!s.chargeTime || !s.damage) r3.geladen.push(`${it.id} (ohne Ladezeit oder Schaden)`); }
    if (s.ordnance != null) {
      rechnungen++;
      if (!ordFormOk(s.ordnance)) r3.ordnance.push(`${it.id} (Form ${JSON.stringify(s.ordnance).slice(0, 60)})`);
      else if (!HALTER.has(g.gameType)) r3.ordnance.push(`${it.id} (Plaetze an ${g.gameType}, kein Halter)`);
      // Mehrere Gruppen verschiedener Art: ordnanceRow (itemStats.ts) und
      // ordnanceZeile (items-werkbank.js) zeigen eine Bezeichnung fuer alle
      // Gruppen, die Zuordnung Art -> Gruppe ginge verloren (CodeRabbit auf
      // #529). CL 13220821: kein Halter mit mehr als einer Gruppe. Erst die
      // Anzeige je Gruppe beschriften, dann diese Sperre lockern.
      else if (new Set(s.ordnance.map((x) => x.kinds.join('+'))).size > 1) r3.ordnance.push(`${it.id} (Gruppen verschiedener Art, die Anzeige beschriftet nicht je Gruppe)`);
    }
  }
  if (g.sizes || g.variants) {
    rechnungen++;
    const vs = (g.variants || []).map((v) => v.size);
    const soll = [...new Set(vs.filter((x) => x != null))].sort((a, b) => a - b);
    // Die Groesse des Eintrags steht nur, wenn alle Ausfuehrungen gleich gross sind
    const sollSize = soll.length === 1 && vs.every((x) => x === soll[0]) ? soll[0] : null;
    if (JSON.stringify(g.sizes || null) !== JSON.stringify(soll.length ? soll : null) || (g.size ?? null) !== sollSize) r3.sizes.push(`${it.id} (sizes ${JSON.stringify(g.sizes)}, Ausfuehrungen ${JSON.stringify(soll)}, size ${g.size ?? '–'})`);
  }
}
for (const [k, xs] of Object.entries(r3)) need(!xs.length, `[3] ${k}: ${xs.length} Wert(e) rechnen nicht auf — ${liste(xs)}`);
console.log(`[3] Abgeleitete Werte: ${rechnungen} Rechnungen (Klinke ${KLINKEN.rechnungen}) — DPS ${r3.dps.length}, Reichweite ${r3.range.length}, Groessen ${r3.sizes.length}, Kugeln ${r3.pellets.length}, voll geladen ${r3.geladen.length}, Halter-Plaetze ${r3.ordnance.length} abweichend`);
need(rechnungen >= KLINKEN.rechnungen, `[3] nur ${rechnungen} Rechnungen, Klinke ${KLINKEN.rechnungen}`);

/* ---------------- [4] Kopfzeilen ---------------- */
const kopf = [];
let texte = 0;
for (const it of katalog.items) {
  const g = it.game;
  if (!g) continue;
  const stats = [g.stats, ...(g.variants || []).map((v) => v?.stats)].filter(Boolean);
  for (const feld of ['desc', 'descDe']) {
    if (typeof g[feld] !== 'string') continue;
    texte++;
    const z = g[feld].split('\n').find((x) => KOPF_DOPPELT.test(x) || KOPF_WENN_WERT.some(([k, rx]) => stats.some((s) => s[k] != null) && rx.test(x)));
    if (z) kopf.push(`${it.id} ${feld} „${z.trim().slice(0, 50)}"`);
  }
}
console.log(`[4] Beschreibungen: ${texte} Texte, Kopfzeilen neben strukturiertem Wert — Soll: 0   Ist: ${kopf.length}`);
need(!kopf.length, `[4] ${kopf.length} Beschreibung(en) tragen eine Kopfzeile, deren Wert die Seite strukturiert zeigt (sie widersprach dort den Spielwerten) — Datenlauf mit scripts/datamine-items.mjs (stripHeader) — ${liste(kopf)}`);

/* ---------------- [5] Gegenprobe ---------------- */
const STEMPEL = 'scripts/lib/item-gegenprobe.json';
if (!existsSync(resolve(ROOT, STEMPEL))) fail.push(`[5] ${STEMPEL} fehlt — npm run verify:item-spieldaten auf dem Betreiber-Rechner (Schiene B) schreibt ihn`);
else {
  const st = JSON.parse(lies(STEMPEL));
  // Klinke nur ueber Items, die es im Katalog noch gibt: ein Eintrag zu einem
  // gestrichenen Item zeigt nichts, darf die Zahl aber nicht tragen
  const ids = new Set(katalog.items.map((it) => it.id));
  const stempelIds = Object.keys(st.items || {});
  const anzahl = stempelIds.filter((id) => ids.has(id)).length;
  console.log(`[5] Stempel: ${anzahl} Items des Katalogs, ${stempelIds.length - anzahl} Eintraege zu Items, die es nicht mehr gibt`);
  need(anzahl >= KLINKEN.stempel, `[5] Stempel traegt nur ${anzahl} Items des Katalogs, Klinke ${KLINKEN.stempel}`);
  need(st.katalog === katalog.gameVersion, `[5] Stempel gilt fuer ${st.katalog}, der Katalog ist ${katalog.gameVersion} — npm run verify:item-spieldaten gegen diesen Stand`);
  // Items mit Spieldaten im Quellkatalog: jedes muss auch im ausgelieferten stehen
  const mitSumme = new Set(katalog.items.filter((it) => schnittSumme(it)).map((it) => it.id));
  // Gegengeprueft und noch im Katalog, aber ohne Spieldaten: die Werte sind
  // seit der Gegenprobe verloren gegangen (ein Datenlauf, der ein Item
  // wirklich verliert, schreibt mit gate:data auch den Stempel neu)
  const verloren = stempelIds.filter((id) => ids.has(id) && !mitSumme.has(id));
  console.log(`[5] gegengeprueft, aber ohne Spieldaten im Katalog — Soll: 0   Ist: ${verloren.length}`);
  need(!verloren.length, `[5] ${verloren.length} Item(s) hatten bei der letzten Gegenprobe Spieldaten und haben im Katalog keine mehr — Datenlauf pruefen, dann npm run gate:data (schreibt den Stempel) — ${liste(verloren)}`);
  for (const rel of ['assets/universal-items.json', 'dist/assets/universal-items.json']) {
    if (!existsSync(resolve(ROOT, rel))) { fail.push(`[5] ${rel} fehlt`); continue; }
    const db = rel.startsWith('assets/') ? katalog : JSON.parse(lies(rel));
    const anders = [];
    const da = new Set();
    let geprueft = 0;
    for (const it of db.items) {
      const h = schnittSumme(it);
      if (!h) continue;
      geprueft++;
      da.add(it.id);
      if (st.items?.[it.id] !== h) anders.push(st.items?.[it.id] ? it.id : `${it.id} (neu)`);
    }
    const fehlen = [...mitSumme].filter((id) => !da.has(id));
    console.log(`[5] ${rel}: ${geprueft} Items gegen den Stempel (${st.patch}) — ohne gruene Gegenprobe Soll: 0   Ist: ${anders.length}; fehlen gegen den Quellkatalog Soll: 0   Ist: ${fehlen.length}`);
    need(!anders.length, `[5] ${rel}: ${anders.length} Item(s) mit Werten, die seit der letzten Gegenprobe gegen die Spieldaten anders aussehen — npm run verify:item-spieldaten auf dem Betreiber-Rechner (Schiene B) und den Stempel ${STEMPEL} mitcommitten — ${liste(anders)}`);
    need(!fehlen.length, `[5] ${rel}: ${fehlen.length} Item(s) mit Spieldaten aus assets/universal-items.json fehlen dort oder ohne Spieldaten — ausgelieferter Katalog unvollstaendig, Bau pruefen — ${liste(fehlen)}`);
  }
  // Jedes Spielfeld mit Katalogwerten ist in der Gegenprobe geprueft worden
  const pruefname = (ebene, k) => (ebene === 'stats' ? `wert:${k}` : k);
  const ohne = [];
  for (const ebene of ['item', 'game', 'stats', 'variant']) {
    for (const [k, { n }] of gesehen[ebene]) {
      const r = REGISTER[ebene][k];
      if (!r || !['spieldaten', 'spieltext'].includes(r.quelle)) continue;
      if ((ebene === 'item' && k === 'game') || (ebene === 'game' && ['stats', 'variants', 'guid'].includes(k)) || (ebene === 'variant' && ['stats', 'guid'].includes(k))) continue; // Behaelter und Record-Id
      if (!(st.felder?.[pruefname(ebene, k)] > 0)) ohne.push(`${ebene}.${k} (${n} Items)`);
    }
  }
  console.log(`[5] Spielfelder mit Katalogwerten ohne Pruefung in der Gegenprobe — Soll: 0   Ist: ${ohne.length}`);
  need(!ohne.length, `[5] ${ohne.length} Spielfeld(er) stehen im Katalog, die die Gegenprobe nicht prueft — Erwartung in scripts/lib/item-feldpruefung.mjs ergaenzen, dann verify:item-spieldaten — ${liste(ohne, 10)}`);
}

/* ---------------- [6] Halter-Seiten ---------------- */
// Gegen das Artefakt: die gebaute Seite, nicht itemStats.ts. Eine Seite fehlt
// nur, wo das Item keine eigene hat (hasPage); das zaehlt der Lauf mit.
// Gezaehlt, nicht nur gesucht (cubic auf #529): jede Ausfuehrung zeigt ihre
// Plaetze in einer eigenen Zeile (li.dp-stat), dazu der Eintrag selbst, wenn
// er sie traegt. MSD-543 hat drei Ausfuehrungen mit „4 × S3"; fehlte eine
// Zeile, faende ein „steht es irgendwo" das nicht. Ab VARIANT_TABELLE_AB
// Ausfuehrungen (Tabelle, src/lib/itemStats.ts) stehen gleiche Werte nur einmal;
// dort bleibt es beim Vorkommen (Seiten mit Tabelle zaehlt der Lauf mit).
{
  const ordText = (g) => `${g.count} × ${g.sizeMin !== undefined ? `S${g.sizeMin}–S${g.size}` : `S${g.size}`}`;
  const zeile = (o) => o.map(ordText).join(' + ');
  const rx = (t) => new RegExp(`<li class="dp-stat"[^>]*><b[^>]*>[^<]*</b><span[^>]*>${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</span>`, 'g');
  let seiten = 0, ohneSeite = 0, mitTabelle = 0;
  const fehlt = [];
  for (const it of katalog.items) {
    const g = it.game;
    if (!g) continue;
    const saetze = [g.stats, ...(g.variants || []).map((v) => v?.stats)].filter((x) => x?.ordnance && ordFormOk(x.ordnance));
    if (!saetze.length) continue;
    const soll = new Map();
    for (const x of saetze) soll.set(zeile(x.ordnance), (soll.get(zeile(x.ordnance)) ?? 0) + 1);
    for (const rel of [`dist/items/${it.id}.html`, `dist/de/items/${it.id}.html`]) {
      if (!existsSync(resolve(ROOT, rel))) { ohneSeite++; continue; }
      seiten++;
      const html = lies(rel);
      const tabelle = html.includes('dp-vartab');
      if (tabelle) { mitTabelle++; warn.push(`[6] ${rel}: Halter mit Variantentabelle, die Plaetze sind dort nur auf Vorkommen geprueft, nicht je Zeile — Zaehlregel fuer Tabellen ergaenzen (CodeRabbit auf #529)`); }
      const nicht = [...soll].filter(([t, n]) => (tabelle ? (html.includes(t) ? n : 0) : (html.match(rx(t)) || []).length) !== n)
        .map(([t, n]) => `${t}: ${tabelle ? 'fehlt' : `${(html.match(rx(t)) || []).length} statt ${n} Zeilen`}`);
      if (nicht.length) fehlt.push(`${rel} (${nicht.join(', ')})`);
    }
  }
  console.log(`[6] Halter-Seiten: ${seiten} Seiten mit Plaetzen gelesen (Klinke ${KLINKEN.halterSeiten}), ${mitTabelle} mit Tabelle, ${ohneSeite} ohne eigene Seite — Plaetze nicht je Ausfuehrung Soll: 0   Ist: ${fehlt.length}`);
  need(!fehlt.length, `[6] ${fehlt.length} Halter-Seite(n) zeigen die Plaetze nicht je Ausfuehrung („8 × S1") — itemStats.ts ordnanceRow/statRows und ItemDetail.astro pruefen — ${liste(fehlt)}`);
  need(seiten >= KLINKEN.halterSeiten, `[6] nur ${seiten} Halter-Seiten gelesen, Klinke ${KLINKEN.halterSeiten} — fehlt dist/ oder der Katalog ohne Plaetze?`);
}

for (const w of warn) console.log(`  WARNUNG ${w}`);
if (fail.length) {
  console.error(`\nverify:item-felder: ${fail.length} FEHLER`);
  for (const f of fail) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`\nOK — ${mitSpieldaten} Items, ${registerFelder} Felder mit Quelle, ${anzeigeFelder} Anzeigefelder, ${rechnungen} Rechnungen, alle Werte gegen die Spieldaten gegengeprueft`);
