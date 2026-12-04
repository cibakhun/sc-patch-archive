/* ============================================================
   verify-bergbau-wirkung.mjs — der Filter „Wirkung“ der Items-Werkbank
   und die Wirkungen der Bergbau-Module und -Gadgets, am gebauten Stand.

   WARUM ES DEN GIBT (Krisz 03.12.2026): „bei mining modules, sollte noch
   eine filter option geben wofür die da sind. zb Rieger module ist für
   laser power, oder focus module für optimal charge window size etc. dann
   gibts noch module für extraction laser power“. Die Wirkungen kommen aus
   den Modifikatoren der Records (scripts/lib/bergbau-wirkung.mjs), gegen den
   Record gehalten von verify:item-spieldaten (Schiene B, wert:bergbau, dazu
   bergbau:richtung gegen die Vorteil-/Nachteil-Bloecke der Spieltexte).
   Dieses Tor haelt, was davon ausgeliefert wird:

   [1] Katalog (dist/assets/universal-items.json): Jede Wirkung eines
       Bergbau-Moduls oder -Gadgets traegt einen bekannten Schluessel und eine
       endliche Zahl ungleich 0; Wirkdauer und Verwendungen nur neben einer
       Wirkung. Ein Bergbau-Modul ohne Wirkung steht in OHNE_WIRKUNG, mit
       Anlass (Zombie-Waechter: gibt es es nicht mehr oder wirkt es, FEHLER).
       Eine deutsche Beschreibung mit Zahlen im Kopf ist veraltet oder doppelt
       (FEHLER). Klinken fuer Items mit Wirkung, Module, Gadgets, Wirkungen.
   [2] Krisz' Beispiele als Anker: Rieger verbessert die Bergbaulaser-
       Leistung, Focus das optimale Aufladungsfenster, Vaux den Abbaustrahl.
       Jede Wirkung verbessert mindestens ein Item (sonst fehlt ihr Chip:
       WARNUNG).
   [3] Werkbank (dist/items.html, dist/de/items.html): Konfiguration traegt
       die Wirkungen in der Folge und Richtung von WIRKUNGEN, je Wirkung
       Datenblatt-, Karten- und Filter-Label (nicht leer, je Sprache
       verschieden), die Gruppe #wz-f-wk mit data-ev-filter="merkmal" und
       Hilfe. Dann bedient der Lauf die ausgelieferte Werkbank mit dem
       ausgelieferten Katalog (scripts/lib/pruefstand.mjs): je Wirkung ein
       Klick auf ihren Chip; die Karten sind genau die Items, die sie
       verbessern, das Staerkste zuerst, die Marke oben zeigt deren Wert, und
       jede Karte traegt je Wirkung eine Marke (Vorteile zuerst).
   [4] Datenblatt (dist/[de/]items/<id>.html): die Wertezeilen eines Items
       mit Wirkung nennen jede Wirkung mit Label und Vorzeichen in der Folge
       von WIRKUNGEN, dazu Wirkdauer und Verwendungen.

   VORGEFUEHRT ROT: siehe Registry-Eintrag verify:bergbau-wirkung.

   Kein git, kein Netz: alles aus dist/. Einziger Kindprozess ist esbuilds
   Dienst beim Buendeln (wie verify:werkbank-items).

       node scripts/verify-bergbau-wirkung.mjs [--dist <ordner>]
   ============================================================ */

import { readFileSync, existsSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { oeffneSeite } from './lib/pruefstand.mjs';
import { WIRKUNGEN, WIRKUNG, verbessert, kopfZahlen } from './lib/bergbau-wirkung.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? resolve(argv[i + 1]) : null; };
const DIST = opt('--dist') || resolve(ROOT, 'dist');
if (!existsSync(DIST)) { console.error(`verify:bergbau-wirkung: ${DIST} fehlt — erst npm run build.`); process.exit(2); }

/* ---------- Klinken (gemessen 03.12.2026, CL 13220821) ---------- */
const KLINKE = {
  mitWirkung: 36, // Items mit Wirkung (36: 30 Module, 6 Gadgets)
  module: 30,
  gadgets: 6,
  wirkungen: 10, // verschiedene Wirkungen im Katalog
  karten: 58, // [3] Karten im Filter, je Sprache (Summe ueber alle Chips = Summe der Verbesserer aus [2], Stand 03.12.2026)
  blaetter: 36, // [4] Datenblaetter mit Wirkungszeilen, je Sprache (Stand 03.12.2026)
};
// Bergbau-Module ohne Wirkung, mit Anlass (Grundsatz 6)
// Leer seit 04.12.2026: „Mining Modules“ (Vorlage mining_modules.xml, alle
// Modifikatoren neutral) ist kein Katalog-Item mehr, seit der Datenlauf
// geliehene Namen auslaesst (#535, „Namen geliehen, kein Item: Mining Modules
// (@ui_Mining_Consumables)“). Der Zombie-Waechter unten hat das gemeldet.
const OHNE_WIRKUNG = {};
// Krisz' Beispiele: Item -> Wirkung, die es verbessern muss
const ANKER = { 'Rieger Module': 'laserPower', 'Focus Module': 'chargeWindow', 'Vaux Module': 'extractionPower' };

const fail = [];
const warn = [];
const need = (ok, msg) => { if (!ok) fail.push(msg); };
const liste = (a, n = 6) => a.slice(0, n).join('; ') + (a.length > n ? ` … (+${a.length - n})` : '');

const kat = JSON.parse(readFileSync(join(DIST, 'assets', 'universal-items.json'), 'utf8'));
const istBergbauTyp = (g) => g && /^(MiningModifier|Gadget)$/.test(g.gameType || '');
const wirkungen = (st) => {
  const out = [];
  for (const w of WIRKUNGEN) {
    if (typeof st?.bergbau?.[w.k] === 'number') out.push({ k: w.k, v: st.bergbau[w.k], plus: false });
    if (typeof st?.bergbauPlus?.[w.k] === 'number') out.push({ k: w.k, v: st.bergbauPlus[w.k], plus: true });
  }
  return out;
};
console.log(`verify:bergbau-wirkung — Artefakt: ${DIST} (Katalog ${kat.gameVersion ?? '?'})`);

/* ---------------- [1] Katalog ---------------- */
const mitWirkung = [];
const zahl = { module: 0, gadgets: 0 };
const schluessel = new Set();
const ohne = [];
for (const it of kat.items) {
  const g = it.game;
  const st = g?.stats;
  const voll = (o) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length > 0;
  const hat = !!st && (voll(st.bergbau) || voll(st.bergbauPlus));
  for (const feld of ['bergbau', 'bergbauPlus']) if (st && st[feld] != null && !voll(st[feld])) fail.push(`[1] ${it.name}: stats.${feld} ist leer oder kein Objekt — ein Item ohne diese Wirkung traegt das Feld nicht`);
  if (hat && !istBergbauTyp(g)) fail.push(`[1] ${it.name}: Wirkung an einem ${g?.gameType ?? 'Item ohne Typ'} — nur Bergbau-Module und -Gadgets tragen sie`);
  if (!istBergbauTyp(g)) continue;
  if (!hat) {
    if (st && (st.modDuration != null || st.modUses != null)) fail.push(`[1] ${it.name}: Wirkdauer oder Verwendungen ohne Wirkung`);
    if (g.gameType === 'MiningModifier') ohne.push(it.name);
    continue;
  }
  for (const feld of ['bergbau', 'bergbauPlus']) {
    const o = st[feld];
    if (o == null) continue;
    if (!voll(o)) continue; // leer oder kein Objekt: steht oben schon als FEHLER
    for (const [k, v] of Object.entries(o)) {
      if (!WIRKUNG[k]) fail.push(`[1] ${it.name}: stats.${feld}.${k} ist keine bekannte Wirkung — WIRKUNGEN in scripts/lib/bergbau-wirkung.mjs`);
      else if (typeof v !== 'number' || !Number.isFinite(v) || v === 0 || Math.round(v * 100) / 100 !== v) fail.push(`[1] ${it.name}: stats.${feld}.${k} = ${JSON.stringify(v)} (erwartet: Zahl ungleich 0, hoechstens 2 Nachkommastellen)`);
      else schluessel.add(k);
    }
  }
  for (const k of ['modDuration', 'modUses']) if (st[k] != null && !(typeof st[k] === 'number' && st[k] > 0)) fail.push(`[1] ${it.name}: stats.${k} = ${JSON.stringify(st[k])}`);
  // Deutsche Beschreibung: Zahlen im Kopf sind veraltet (uebersetzungVeraltet) oder doppeln einen gezeigten Wert
  if (g.descDe && kopfZahlen(g.descDe).length) fail.push(`[1] ${it.name}: die deutsche Beschreibung nennt im Kopf Zahlen (${kopfZahlen(g.descDe).join(', ')}) — veraltet oder doppelt zu den Werten; Datenlauf bzw. scripts/bergbau-nachziehen.mjs`);
  mitWirkung.push(it);
  if (g.gameType === 'MiningModifier') zahl.module++; else zahl.gadgets++;
}
for (const n of ohne) if (!OHNE_WIRKUNG[n]) fail.push(`[1] Bergbau-Modul ohne Wirkung: ${n} — Lesart in scripts/lib/bergbau-wirkung.mjs pruefen oder mit Anlass in OHNE_WIRKUNG`);
for (const [n, anlass] of Object.entries(OHNE_WIRKUNG)) {
  if (!ohne.includes(n)) fail.push(`[1] Ausnahme OHNE_WIRKUNG „${n}“ (${anlass}) trifft nicht mehr: das Item fehlt oder wirkt jetzt — Ausnahme streichen`);
}
console.log(`[1] Katalog: ${mitWirkung.length} Items mit Wirkung (Klinke ${KLINKE.mitWirkung}): ${zahl.module} Module (Klinke ${KLINKE.module}), ${zahl.gadgets} Gadgets (Klinke ${KLINKE.gadgets}); ${schluessel.size} Wirkungen (Klinke ${KLINKE.wirkungen}); Module ohne Wirkung ${ohne.length}, davon benannt ${ohne.filter((n) => OHNE_WIRKUNG[n]).length}`);
need(mitWirkung.length >= KLINKE.mitWirkung, `[1] nur ${mitWirkung.length} Items mit Wirkung, Klinke ${KLINKE.mitWirkung}`);
need(zahl.module >= KLINKE.module, `[1] nur ${zahl.module} Bergbau-Module mit Wirkung, Klinke ${KLINKE.module}`);
need(zahl.gadgets >= KLINKE.gadgets, `[1] nur ${zahl.gadgets} Gadgets mit Wirkung, Klinke ${KLINKE.gadgets}`);
need(schluessel.size >= KLINKE.wirkungen, `[1] nur ${schluessel.size} verschiedene Wirkungen, Klinke ${KLINKE.wirkungen}`);

/* ---------------- [2] Anker und Chips ---------------- */
const hilft = (it, k) => wirkungen(it.game.stats).some((x) => x.k === k && verbessert(k, x.v));
const tabelle = [];
for (const w of WIRKUNGEN) {
  const besser = mitWirkung.filter((it) => hilft(it, w.k)).length;
  const schlechter = mitWirkung.filter((it) => wirkungen(it.game.stats).some((x) => x.k === w.k && !verbessert(w.k, x.v))).length;
  tabelle.push(`${w.k} ${besser}/${schlechter}`);
  if (!besser) warn.push(`[2] ${w.k}: kein Item verbessert diese Wirkung — ihr Chip fehlt in der Werkbank`);
}
console.log(`[2] verbessert/verschlechtert je Wirkung: ${tabelle.join(', ')}`);
for (const [n, k] of Object.entries(ANKER)) {
  const it = mitWirkung.find((x) => x.name === n);
  need(it && hilft(it, k), `[2] ${n} steht nicht unter „${k}“ — Krisz' Beispiel (03.12.2026); Wirkung im Katalog und Richtung in WIRKUNGEN pruefen`);
}
console.log(`[2] Anker: ${Object.entries(ANKER).map(([n, k]) => `${n} -> ${k}`).join(', ')}`);

/* ---------------- [3] Werkbank ---------------- */
const KONFIG = /window\.__WZI=(\{[\s\S]*?\});<\/script>/;
const SKRIPT = '/assets/items-werkbank.js';
const esbuild = await import('esbuild');
const buendel = new Map();
const zahlFmt = (v, lang) => v.toLocaleString(lang === 'de' ? 'de-DE' : 'en-US');
const wirkText = (x, lang) => `${x.v > 0 ? '+' : '−'}${zahlFmt(Math.abs(x.v), lang)}${x.plus ? '' : ' %'}`;
const labels = {};
const karten = {};
for (const lang of ['en', 'de']) {
  const seite = lang === 'de' ? 'de/items.html' : 'items.html';
  const html = readFileSync(join(DIST, seite), 'utf8');
  const m = KONFIG.exec(html);
  if (!m) { fail.push(`[3] ${seite}: Konfiguration window.__WZI nicht gefunden`); continue; }
  let cfg;
  try { cfg = JSON.parse(m[1]); } catch (e) { fail.push(`[3] ${seite}: Konfiguration nicht lesbar — ${e.message}`); continue; }
  const soll = WIRKUNGEN.map((w) => ({ k: w.k, r: w.richtung, zeile: w.zeile, kurz: w.kurz, filter: w.filter }));
  need(JSON.stringify(cfg.wirkungen) === JSON.stringify(soll), `[3] ${seite}: window.__WZI.wirkungen weicht von WIRKUNGEN ab (Folge, Richtung oder Label-Schluessel)`);
  const t = cfg.t || {};
  const L = (labels[lang] = {});
  for (const w of soll) for (const f of ['zeile', 'kurz', 'filter']) {
    const s = t[w[f]];
    if (typeof s !== 'string' || !s.trim()) fail.push(`[3] ${seite}: Label ${w[f]} fehlt (src/i18n/itemText.ts)`);
    (L[f] ||= []).push(s);
  }
  for (const f of ['zeile', 'kurz', 'filter']) need(new Set(L[f]).size === L[f].length, `[3] ${seite}: zwei Wirkungen tragen dasselbe ${f}-Label (${L[f].join(' | ')})`);
  for (const k of ['statModDuration', 'statModUses']) need(typeof t[k] === 'string' && t[k].trim(), `[3] ${seite}: Label ${k} fehlt`);
  for (const k of ['fWirkung', 'wirkBesser', 'wirkSchlechter']) need(typeof cfg.w?.[k] === 'string' && cfg.w[k].trim(), `[3] ${seite}: Text ${k} fehlt (ItemsWerkbank.astro)`);
  const gruppe = /<div class="wz-fg" data-help="([^"]*)"[^>]*>\s*<h3>[^<]*<\/h3>\s*<div class="wz-fchips" id="wz-f-wk" data-ev-filter="merkmal">/.exec(html);
  need(gruppe && gruppe[1].trim(), `[3] ${seite}: Gruppe #wz-f-wk mit Hilfe und data-ev-filter="merkmal" fehlt in der Filterschublade`);

  // Die ausgelieferte Werkbank mit dem ausgelieferten Katalog bedienen
  let p;
  try {
    p = await oeffneSeite({ dist: DIST, seite, esbuild, buendel, importe: true, sprache: lang === 'de' ? 'de-DE' : 'en-US' });
  } catch (err) { fail.push(`[3] ${seite} laesst sich nicht oeffnen — ${err.message}`); continue; }
  await p.settle(3000);
  const doc = p.document;
  const klick = async (el) => { p.fire(el, 'click'); await p.settle(400); };
  const sichtbar = () => [...doc.querySelectorAll('#wz-gitter .wz-k')].map((k) => k.getAttribute('data-id'));
  const nachId = new Map(kat.items.map((it) => [it.id, it]));
  karten[lang] = 0;
  for (const w of WIRKUNGEN) {
    const chip = doc.querySelector(`#wz-f-wk .wz-f[data-wk="${w.k}"]`);
    const soll2 = mitWirkung.filter((it) => hilft(it, w.k));
    if (!soll2.length) { need(!chip, `[3] ${lang}: Chip „${w.k}“ ohne Item, das die Wirkung verbessert`); continue; }
    if (!chip) { fail.push(`[3] ${lang}: kein Chip fuer „${w.k}“, obwohl ${soll2.length} Item(s) die Wirkung verbessern`); continue; }
    await klick(chip);
    // Alle Karten laden (die Werkbank zeichnet in Schritten zu 60)
    for (let i = 0; i < 5 && sichtbar().length < soll2.length; i++) { const mehr = doc.querySelector('#wz-gitter .wz-mehr, #wz-gitter [data-mehr]'); if (!mehr) break; await klick(mehr); }
    const ist = sichtbar();
    const idsSoll = new Set(soll2.map((it) => it.id));
    const fremd = ist.filter((id) => !idsSoll.has(id));
    const fehlt = soll2.filter((it) => !ist.includes(it.id)).map((it) => it.name);
    if (fremd.length) fail.push(`[3] ${lang} ${w.k}: Karten, die die Wirkung nicht verbessern — ${liste(fremd)}`);
    if (fehlt.length) fail.push(`[3] ${lang} ${w.k}: es fehlen Karten — ${liste(fehlt)}`);
    // Das Staerkste zuerst: Prozent vor additiv, je Art absteigend
    const rang = ist.map((id) => wirkungen(nachId.get(id)?.game?.stats).find((x) => x.k === w.k)).filter(Boolean);
    const stark = (x) => (x.plus ? -1e6 : 0) + x.v * w.richtung;
    for (let i = 1; i < rang.length; i++) if (stark(rang[i]) > stark(rang[i - 1])) { fail.push(`[3] ${lang} ${w.k}: nicht nach Staerke sortiert (${ist[i - 1]} ${wirkText(rang[i - 1], lang)} vor ${ist[i]} ${wirkText(rang[i], lang)})`); break; }
    for (const id of ist) {
      const it = nachId.get(id);
      if (!it || !idsSoll.has(id)) continue; // fremde Karten stehen schon oben als FEHLER
      karten[lang]++;
      const k = doc.querySelector(`#wz-gitter .wz-k[data-id="${id}"]`);
      const x = wirkungen(it.game?.stats).find((y) => y.k === w.k);
      const marke = k.querySelector('.wz-k__wert')?.textContent;
      if (x && marke !== wirkText(x, lang)) fail.push(`[3] ${lang} ${w.k}: Marke von ${it.name} zeigt „${marke}“, Wert ${wirkText(x, lang)}`);
      const alle = wirkungen(it.game?.stats);
      const tags = [...k.querySelectorAll('.wz-wirk')];
      const gut = alle.filter((y) => verbessert(y.k, y.v)).length;
      if (tags.length !== alle.length) fail.push(`[3] ${lang}: Karte ${it.name} traegt ${tags.length} Wirkungsmarken, das Item hat ${alle.length} Wirkungen`);
      else if (tags.some((tg, i) => tg.classList.contains('is-besser') !== i < gut)) fail.push(`[3] ${lang}: Karte ${it.name}: Vorteile nicht zuerst oder falsch gefaerbt`);
    }
  }
  p.schliesse();
  console.log(`[3] ${lang}: ${WIRKUNGEN.length} Wirkungen bedient, ${karten[lang]} Karten geprueft (Klinke ${KLINKE.karten}), Fehler im Pruefstand ${p.fehler?.length ?? 0}`);
  need(karten[lang] >= KLINKE.karten, `[3] ${lang}: nur ${karten[lang]} Karten im Filter geprueft, Klinke ${KLINKE.karten}`);
  if (p.fehler?.length) fail.push(`[3] ${lang}: Skriptfehler im Pruefstand — ${liste(p.fehler.map(String))}`);
}

/* ---------------- [4] Datenblatt ---------------- */
const ENT = { '&amp;': '&', '&#39;': "'", '&quot;': '"', '&lt;': '<', '&gt;': '>' };
const text = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&(?:amp|#39|quot|lt|gt);/g, (e) => ENT[e]).replace(/\s+/g, ' ').trim();
const ZEILE = /<li class="dp-stat"[^>]*>\s*<b[^>]*>([\s\S]*?)<\/b>\s*<span[^>]*>([\s\S]*?)<\/span>/g;
for (const lang of ['en', 'de']) {
  const L = labels[lang];
  if (!L) continue;
  const t = (k) => L.zeile[WIRKUNGEN.findIndex((w) => w.k === k)];
  const cfgT = JSON.parse(KONFIG.exec(readFileSync(join(DIST, lang === 'de' ? 'de/items.html' : 'items.html'), 'utf8'))[1]).t;
  let blaetter = 0;
  for (const it of mitWirkung) {
    const datei = join(DIST, lang === 'de' ? 'de/items' : 'items', `${it.id}.html`);
    if (!existsSync(datei)) continue;
    blaetter++;
    const zeilen = [...readFileSync(datei, 'utf8').matchAll(ZEILE)].map((m) => `${text(m[1])}=${text(m[2])}`);
    const st = it.game.stats;
    const soll = wirkungen(st).map((x) => `${t(x.k)}=${wirkText(x, lang)}`);
    if (st.modDuration) soll.push(`${cfgT.statModDuration}=${zahlFmt(st.modDuration, lang)} s`);
    if (st.modUses) soll.push(`${cfgT.statModUses}=${zahlFmt(st.modUses, lang)}`);
    const ist = zeilen.filter((z) => soll.some((s) => s.split('=')[0] === z.split('=')[0]) || L.zeile.includes(z.split('=')[0]));
    if (JSON.stringify(ist) !== JSON.stringify(soll)) fail.push(`[4] ${lang}/items/${it.id}.html: Wertezeilen [${ist.join(' | ')}], erwartet [${soll.join(' | ')}]`);
  }
  console.log(`[4] ${lang}: ${blaetter} Datenblaetter mit Wirkungszeilen verglichen (Klinke ${KLINKE.blaetter})`);
  need(blaetter >= KLINKE.blaetter, `[4] ${lang}: nur ${blaetter} Datenblaetter mit Wirkung, Klinke ${KLINKE.blaetter}`);
}

for (const w of warn) console.log(`  WARNUNG ${w}`);
if (fail.length) {
  console.error(`\nverify:bergbau-wirkung: ${fail.length} FEHLER`);
  for (const f of fail) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`\nOK — ${mitWirkung.length} Bergbau-Items mit Wirkung, Filter je Sprache bedient (${karten.en ?? 0}/${karten.de ?? 0} Karten), Datenblaetter stimmen`);
