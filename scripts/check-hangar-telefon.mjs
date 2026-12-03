#!/usr/bin/env node
/* ============================================================
   check-hangar-telefon.mjs — die Large-Halle am Telefon

   WARUM: Bildtafel zum Large-Ausbau, Punkt 4 „Handy“ (Krisz 28.11.2026
   22:34 UTC: „passt“): „Leichtere Halle: weniger Dreiecke, nichts, was
   hinter Wänden liegt, kleinere Bilder. Ziel: schneller da und stabil auf
   dem iPhone. Werkhalle per Leiste, Fahrt kürzer.“ Was davon im Code
   steht, sieht nur ein Telefon: Am Rechner lädt die Werkhalle mit der
   Halle, die Ortsleiste trägt Worte, und die Fahrt dauert länger. Jede
   Aufnahme am Rechner bliebe also grün, wenn das Telefon wieder alles
   lädt.

   WIE: lädt <base>/de/hangar.html?ship=<ship> (Standard anvl-carrack: die
   Large-Halle mit der Werkhalle) in Chromium im Telefonformat (390 × 844,
   Berührung, Kennung eines iPhone) mit Software-WebGL und vorgetäuschter
   Grafikkarte (sonst zeigt die Seite ihren Rückfall). Wartet, bis die
   Bühne steht und die Ortsleiste zu sehen ist, dann:
     1. Die Halle meldet die Werkhalle auf Abruf ("[hangar] Werkhalle auf
        Abruf (Telefon): Zufahrt steht (Schild ja, …"), und bis zum Tippen
        holt die Seite keine Datei unter /hangar/werkhalle/ (die Garage
        hinter dem Tor: am 03.12.2026 557.300 Dreiecke, 10,5 MB Download
        und rund 300 MB Arbeitsspeicher in Seite und Grafikprozess).
     2. Die Ortsleiste steht links vor den Reitern, Schiffsfeld und
        Werkhalle als Zeichen: höchstens 48 px breit, das Wort nur für
        Vorleser (sein Rahmen höchstens 1 px).
     3. Crew: höchstens so viele Figuren, wie CREW_ZAHL.telefon des
        ausgelieferten Viewers nennt.
     4. Tippen auf „Werkhalle“: Die Seite holt die Garage, der Viewer
        meldet "Werkhalle auf Abruf geladen" mit offenem Schnitt in der
        Stirnwand, der Umgebung der Halle an der Garage und genau einer
        Zufahrt, und fährt hinein ("Fahrt in
        die Werkhalle: L m in T s"), T höchstens WERK_TRIP_TEL.max des
        ausgelieferten Viewers und höchstens FAHRT_KLINKE_S; das Licht
        geht an.
     5. Tippen auf „Schiffsfeld“: Fahrt aus der Werkhalle.
     6. Noch einmal „Werkhalle“: Fahrt hinein, ohne dass die Seite die
        Garage noch einmal holt oder der Viewer sie noch einmal baut.
   Auf dem ganzen Weg: kein Fehler der Seite, kein Shaderfehler, kein
   freigegebenes Bild oder freigegebener Puffer noch einmal verlangt (die
   Garage leiht sich Karten der Halle, die zu der Zeit längst bei der
   Grafikkarte liegen), keine Meldung "Werkhalle nicht gebaut/geladen".
   Die Grenzen (Fahrzeit, Crew) liest der Lauf aus dem Viewer, den die
   Seite ausliefert, nicht aus dem Repo.

   SELBSTAUSKUNFT: Der Lauf druckt jeden Prüfpunkt mit Wert und zählt sie;
   unter PRUEF_MIN gezählten Punkten ist er rot (ein Lauf, der die
   Werkhalle nie erreicht, sähe sonst grün aus).

   DAUER: in der Cloud (Software-WebGL, vier Kerne) rund fünf Minuten; jede
   Stufe wartet höchstens WARTE_MS.

   Schiene C: braucht einen Browser und einen laufenden Server (Vorschau-Bau
   mit Hangar, STAGING=1). staging selbst lässt nur Tester ein; gegen den
   gebauten Stand: npx serve dist (oder ein anderer statischer Server) und
   --base http://127.0.0.1:<port>.

     node scripts/check-hangar-telefon.mjs --base http://127.0.0.1:4321 [--ship anvl-carrack]

   VORGEFUEHRT ROT (03.12.2026, Cloud, Vorschau-Bau des Zweigs
   claude/project-thread-r2iaqz; der Server lieferte statt des gebauten
   Viewers eine Fassung mit WERK_ABRUF = false und TRIP = WERK_TRIP, also
   der Werkhalle mit der Halle und der Fahrt vom Rechner):
     check-hangar-telefon: 3 FEHLER
       · am Telefon baut der Viewer die Werkhalle mit der Halle (Werkhalle:
         Garage ht-garage-lrg, 557300 Dreiecke, …): WERK_ABRUF in
         assets/hangar-viewer.js greift nicht
       · die Seite holt die Garage, bevor jemand „Werkhalle“ tippt
         (/hangar/werkhalle/ht-garage-lrg.glb, …json, …-buehne.glb): am
         Telefon lädt wieder, was hinter dem Tor liegt
       · die Fahrt in die Werkhalle dauert 6.4 s, am Telefon höchstens
         4.6 s (WERK_TRIP_TEL)
     9 Prüfpunkte ohne Befund (Klinke 14). Derselbe Bau mit dem gebauten
     Viewer: 14 Prüfpunkte, 0 FEHLER, 255 s (Abruf der Garage 82 s in
     Software-WebGL).
   Zustand nach dem Einhängen (03.12.2026, nach Review Runde 1): Viewer
   ohne hallDoor/hallWerkG.copy und ohne die Umgebung der Halle in
   werkLaden, werkBauen ohne die vorab gestellte Zufahrt:
     check-hangar-telefon: 3 FEHLER
       · nach dem Einhängen bleibt der Schnitt in der Stirnwand zu
         (hallDoor): die Kamera führe durch die geschlossene Wand in die
         Garage
       · die Garage steht nach dem Einhängen nicht im Licht der Halle
         (Umgebung Ersatz): …
       · nach dem Einhängen stehen 2 Zufahrten in der Halle statt einer:
         Schild und Pfeile doppelt, oder keine
     13 Prüfpunkte ohne Befund (Klinke 14).
   Klinke der Fahrt (03.12.2026, nach cubic zu PR #526): Viewer mit
   WERK_TRIP_TEL.max 5.0:
       · der ausgelieferte Viewer deckelt die Fahrt am Telefon bei 5 s
         (WERK_TRIP_TEL.max), die Klinke steht bei 4.6 s: die Fahrt wurde
         wieder länger
       · die Fahrt in die Werkhalle dauert 5 s, am Telefon höchstens 4.6 s
         (WERK_TRIP_TEL, Klinke 4.6 s)
   ============================================================ */
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const flag = (n, d) => {
  if (!argv.includes(n)) return d;
  const v = argv[argv.indexOf(n) + 1];
  if (v === undefined || v === '' || v.startsWith('--')) { console.error(`\n${n}: der Wert fehlt\n`); process.exit(2); }
  return v;
};
const BASE = flag('--base', process.env.SMOKE_BASE || 'http://localhost:4321').replace(/\/$/, '');
const SHIP = flag('--ship', 'anvl-carrack');
if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(SHIP)) { console.error(`\n--ship ${SHIP}: keine Schiffskennung\n`); process.exit(2); }
const WARTE_MS = 10 * 60 * 1000;
// Prüfpunkte eines vollen Laufs (14): Abruf gemeldet, keine Garage vor dem
// Tippen, Leiste (Lage, zwei Zeichen), Crew, Abruf geladen, Fahrt hinein, Licht,
// Garage geholt, Fahrt zurück, zweite Fahrt, kein zweiter Abruf, keine zweite
// Anfrage
const PRUEF_MIN = 14;
// Zeichen der Ortsleiste: so breit höchstens (min-width 44 px in HangarPage.astro)
const ZEICHEN_MAX = 48;
// Klinke der Fahrt am Telefon (Bildtafel: „Fahrt kürzer“; am Rechner
// höchstens 6,4 s): Der Lauf nimmt das kleinere von ihr und WERK_TRIP_TEL.max
// des ausgelieferten Viewers. Hebt der Viewer seinen Deckel darüber, ist das
// ein FEHLER; nach oben nur per Commit, der den Grund nennt (cubic zu PR #526)
const FAHRT_KLINKE_S = 4.6;

const KANDIDATEN = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/opt/pw-browsers/chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
].filter(Boolean);
const BROWSER = KANDIDATEN.find((p) => existsSync(p));
if (!BROWSER) {
  console.error('\nKein Browser gefunden; einen Pfad ueber CHROME_PATH setzen.\n');
  process.exit(2);
}

// Im Browser vor jedem Skript der Seite: Grafikkarte vortaeuschen und die
// Leistungsbremse aus getContext nehmen (wie check-hangar-shader.mjs)
function vorSeite() {
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, o) {
    if (o && typeof o === 'object') { o = { ...o }; delete o.failIfMajorPerformanceCaveat; }
    return gc.call(this, t, o);
  };
  const C = WebGL2RenderingContext.prototype, gp = C.getParameter;
  C.getParameter = function (p) { return p === 0x9246 ? 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Direct3D11 vs_5_0 ps_5_0)' : gp.call(this, p); };
}

// Baukennung (build.txt ist JSON: sha, kurz, staging, gebautAm)
let stempel = '';
try {
  const roh = (await (await fetch(`${BASE}/build.txt`)).text()).trim();
  let j = null;
  try { j = JSON.parse(roh); } catch { /* kein JSON */ }
  stempel = j && typeof j === 'object' ? `${j.kurz ?? j.sha ?? '?'} · ${j.staging ? 'Vorschau-Bau' : 'Live-Bau'} · gebaut ${j.gebautAm ?? '?'}` : roh.split('\n')[0].slice(0, 160);
} catch { stempel = '(kein build.txt)'; }
console.log(`\n=== Hangar am Telefon gegen ${BASE} (Schiff ${SHIP}) ===`);
console.log(`Stand: ${stempel}`);
console.log(`Browser: ${BROWSER} (Software-WebGL, 390 × 844, Berührung)\n`);

const browser = await chromium.launch({ executablePath: BROWSER, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE',
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
});
const page = await ctx.newPage();
await page.addInitScript(vorSeite);

const fehler = [], punkte = [];
const ok = (was, wert) => { punkte.push(was); console.log(`  ✓ ${was}${wert ? `: ${wert}` : ''}`); };
const rot = (was) => { fehler.push(was); console.log(`  ✗ ${was}`); };
const t0 = Date.now();
const sek = () => `${((Date.now() - t0) / 1000).toFixed(0)} s`;

// Anfragen an die Garage (Dateien unter /hangar/werkhalle/), mit der Stufe, in der sie kamen
let stufe = 'laden';
const garage = [];
page.on('request', (r) => { try { const p = new URL(r.url()).pathname; if (p.startsWith('/hangar/werkhalle/')) garage.push({ p, stufe }); } catch { /* keine Adresse */ } });
// der ausgelieferte Viewer: aus ihm kommen die Grenzen
let viewerQuelle = null;
page.on('response', (r) => { try { if (/\/assets\/hangar-viewer\.js$/.test(new URL(r.url()).pathname)) viewerQuelle = r.text().catch(() => null); } catch { /* keine Adresse */ } });
const zeilen = [], stoerung = [];
const warter = new Set();
page.on('console', (m) => {
  const t = m.text();
  if (!t.startsWith('[hangar]') && !/Shader Error/.test(t)) return;
  zeilen.push(t);
  if (/^\[hangar\] (Bild|Geometrie) nach der Freigabe noch einmal verlangt|^\[hangar\] Werkhalle nicht (gebaut|geladen)|Shader Error/.test(t)) stoerung.push(t.split('\n')[0].slice(0, 220));
  for (const w of warter) if (w.re.test(t)) { warter.delete(w); w.ja(t); }
});
page.on('pageerror', (e) => stoerung.push(`Fehler der Seite: ${String(e?.message ?? e).slice(0, 200)}`));
// Wartet auf eine Zeile des Viewers ab jetzt (oder findet sie unter den schon gekommenen, ab ab)
function zeile(re, ab = zeilen.length) {
  const da = zeilen.slice(ab).find((t) => re.test(t));
  if (da) return Promise.resolve(da);
  return new Promise((ja) => {
    // die Frist geht mit der Zeile (sonst hielte sie Node nach einem
    // grünen Lauf bis zu WARTE_MS am Leben; cubic zu PR #526)
    const w = { re, ja: (t) => { clearTimeout(w.frist); ja(t); } };
    w.frist = setTimeout(() => { if (warter.delete(w)) ja(null); }, WARTE_MS);
    warter.add(w);
  });
}
const tippe = (ort) => page.locator(`#hgx-orte [data-ort="${ort}"]`).tap({ timeout: 60e3 });

try {
  await page.goto(`${BASE}/de/hangar.html?ship=${SHIP}`, { waitUntil: 'domcontentloaded', timeout: 180e3 });
  const bereit = await page.waitForFunction(() => {
    const fb = document.getElementById('hg-fallback');
    if (fb && !fb.hidden) return `Rückfall: ${fb.textContent.trim().slice(0, 120)}`;
    return document.getElementById('hg-load')?.hidden && !document.getElementById('hgx-orte')?.hidden ? 'ja' : false;
  }, null, { timeout: WARTE_MS, polling: 500 }).then((h) => h.jsonValue(), () => null);
  if (bereit !== 'ja') throw new Error(bereit ? `die Seite zeigt ihren ${bereit}` : `nach ${WARTE_MS / 60000} min steht die Bühne nicht oder die Ortsleiste ist nicht zu sehen`);
  console.log(`Bühne steht nach ${sek()}\n`);
  const Q = (await viewerQuelle) ?? '';
  const tripMax = Number(/const WERK_TRIP_TEL = \{[^}]*\bmax:\s*([\d.]+)/.exec(Q)?.[1] ?? NaN);
  const crewMax = Number(/CREW_ZAHL = \{[^;]*?\btelefon:\s*\{\s*alle:\s*(\d+)/.exec(Q)?.[1] ?? NaN);
  if (!Number.isFinite(tripMax)) rot('im ausgelieferten Viewer steht kein WERK_TRIP_TEL mit max: die Fahrt am Telefon ist nicht mehr eigens gedeckelt');
  else if (tripMax > FAHRT_KLINKE_S) rot(`der ausgelieferte Viewer deckelt die Fahrt am Telefon bei ${tripMax} s (WERK_TRIP_TEL.max), die Klinke steht bei ${FAHRT_KLINKE_S} s: die Fahrt wurde wieder länger`);
  const fahrtMax = Number.isFinite(tripMax) ? Math.min(tripMax, FAHRT_KLINKE_S) : FAHRT_KLINKE_S;
  if (!Number.isFinite(crewMax)) rot('im ausgelieferten Viewer steht kein CREW_ZAHL.telefon.alle');

  // 1. Werkhalle auf Abruf, die Garage bleibt weg. Gewartet wird auf die
  // erste der beiden Zeilen, mit denen die Halle ihre Werkhalle meldet: auf
  // Abruf, oder mit der Halle gebaut ("Werkhalle: Garage …", werkMeldung)
  const abruf = await zeile(/^\[hangar\] Werkhalle(?: auf Abruf \(Telefon\): Zufahrt steht|: Garage )/, 0);
  const aufAbruf = !!abruf && abruf.startsWith('[hangar] Werkhalle auf Abruf');
  if (!abruf) rot('der Viewer meldet keine Werkhalle, weder auf Abruf noch gebaut: die Seite gibt der Halle keine Werkhalle');
  else if (!aufAbruf) rot(`am Telefon baut der Viewer die Werkhalle mit der Halle (${abruf.slice(9, 80)} …): WERK_ABRUF in assets/hangar-viewer.js greift nicht`);
  else if (!/Schild ja, [1-9]\d* Pfeile, Torlicht ja/.test(abruf)) rot(`die Zufahrt steht am Telefon nicht ganz: ${abruf.slice(9, 200)}`);
  else ok('Werkhalle auf Abruf, Zufahrt steht', abruf.slice(9, 160));
  // die Halle ruht ein wenig: kommt die Garage doch noch nach, zählt sie hier
  await page.waitForTimeout(8000);
  const vorher = garage.filter((g) => g.stufe === 'laden');
  if (vorher.length) rot(`die Seite holt die Garage, bevor jemand „Werkhalle“ tippt (${vorher.map((g) => g.p).join(', ')}): am Telefon lädt wieder, was hinter dem Tor liegt`);
  else ok('keine Datei der Werkhalle vor dem Tippen');

  // 2. Ortsleiste
  const L = await page.evaluate(() => {
    const box = document.getElementById('hgx-orte'), tabs = document.querySelector('.hgx-st__tabs');
    const r = box?.getBoundingClientRect(), t = tabs && !tabs.hidden ? tabs.getBoundingClientRect() : null;
    const knopf = (o) => {
      const b = box?.querySelector(`[data-ort="${o}"]`);
      if (!b || b.hidden || !b.offsetWidth) return null;
      const s = b.querySelector('span'), sr = s?.getBoundingClientRect();
      return { breit: Math.round(b.getBoundingClientRect().width), wort: s ? Math.max(sr.width, sr.height) : null, text: b.textContent.trim(), titel: b.title };
    };
    return { rechts: r ? Math.round(r.right) : null, tabsLinks: t ? Math.round(t.left) : null, halle: knopf('halle'), werk: knopf('werk') };
  });
  if (L.rechts === null || L.tabsLinks === null) rot('Ortsleiste oder Reiter der Bühnenleiste fehlen');
  else if (L.rechts > L.tabsLinks + 1) rot(`die Ortsleiste steht nicht vor den Reitern (rechte Kante ${L.rechts} px, Reiter ab ${L.tabsLinks} px)`);
  else ok('Ortsleiste vor den Reitern', `bis ${L.rechts} px, Reiter ab ${L.tabsLinks} px`);
  for (const o of ['halle', 'werk']) {
    const k = L[o];
    if (!k) rot(`kein sichtbarer Knopf „${o}“ in der Ortsleiste`);
    else if (k.breit > ZEICHEN_MAX || !(k.wort !== null && k.wort <= 1)) rot(`„${k.text}“ in der Ortsleiste ist kein Zeichen: ${k.breit} px breit (höchstens ${ZEICHEN_MAX}), Wort ${k.wort === null ? 'ohne eigenes Element' : `${Math.round(k.wort)} px groß`} (nur für Vorleser: höchstens 1 px)`);
    else if (!k.titel) rot(`„${k.text}“ in der Ortsleiste trägt keinen Titel: wer das Zeichen nicht kennt, erfährt das Wort nicht`);
    else ok(`Zeichen „${k.text}“`, `${k.breit} px, Titel „${k.titel}“`);
  }

  // 3. Crew
  const crew = zeilen.filter((t) => t.startsWith('[hangar] Crew steht:')).at(-1);
  const m = crew && /Crew steht: (\d+) am Schiff, (\d+) an den Szenen/.exec(crew);
  if (!m) rot('der Viewer meldet keine Zeile "[hangar] Crew steht: …"');
  else if (Number.isFinite(crewMax) && Number(m[1]) + Number(m[2]) > crewMax) rot(`${Number(m[1]) + Number(m[2])} Figuren am Telefon, CREW_ZAHL.telefon nennt ${crewMax}`);
  else ok('Crew', `${m[1]} am Schiff, ${m[2]} an den Szenen (höchstens ${crewMax})`);

  // 4. Werkhalle antippen
  stufe = 'hin';
  let ab = zeilen.length;
  await tippe('werk');
  // (steht sie schon, gibt es nichts zu laden: das hat Punkt 1 gemeldet)
  const geladen = aufAbruf ? await zeile(/^\[hangar\] Werkhalle auf Abruf geladen:/, ab) : null;
  if (aufAbruf && !geladen) rot(`nach dem Tippen auf „Werkhalle“ meldet der Viewer in ${WARTE_MS / 60000} min keine geladene Werkhalle ("[hangar] Werkhalle auf Abruf geladen: …")`);
  else if (geladen) {
    // Zustand nach dem späten Einhängen, wie am Rechner nach dem Laden der
    // Halle: Schnitt in der Stirnwand offen (sonst fährt die Kamera durch die
    // geschlossene Wand), die Garage im Licht der Halle (ihre Kugel, nicht
    // die Ersatzkugel), genau eine Zufahrt (die vorab gestellte, umgezogen)
    const z = /; Schnitt (\S+), Umgebung (.+?), (\d+) Zufahrt/.exec(geladen);
    const vor = fehler.length;
    if (!z) rot(`die Zeile „Werkhalle auf Abruf geladen“ nennt den Zustand nach dem Einhängen nicht (Schnitt, Umgebung, Zufahrten): ${geladen.slice(9, 200)}`);
    else {
      if (z[1] !== 'offen') rot('nach dem Einhängen bleibt der Schnitt in der Stirnwand zu (hallDoor): die Kamera führe durch die geschlossene Wand in die Garage');
      if (z[2] !== 'Halle') rot(`die Garage steht nach dem Einhängen nicht im Licht der Halle (Umgebung ${z[2]}): am Rechner trägt sie die Kugel der Halle, am Telefon wäre das Tor heller und farbstichig`);
      if (z[3] !== '1') rot(`nach dem Einhängen stehen ${z[3]} Zufahrten in der Halle statt einer: Schild und Pfeile doppelt, oder keine`);
    }
    if (fehler.length === vor) ok('Werkhalle geladen und eingehängt', geladen.slice(9, 220));
  }
  const hin = await zeile(/^\[hangar\] Fahrt in die Werkhalle: /, ab);
  const T = Number(/ in ([\d.]+) s,/.exec(hin ?? '')?.[1] ?? NaN);
  if (!hin) rot('keine Fahrt in die Werkhalle ("[hangar] Fahrt in die Werkhalle: …")');
  else if (!(T <= fahrtMax + 1e-9)) rot(`die Fahrt in die Werkhalle dauert ${T} s, am Telefon höchstens ${fahrtMax} s (WERK_TRIP_TEL, Klinke ${FAHRT_KLINKE_S} s)`);
  else ok('Fahrt hinein', hin.slice(9, 120));
  const licht = await zeile(/^\[hangar\] Werkhalle: Licht an /, ab);
  if (!licht) rot('in der Werkhalle geht das Licht nicht an ("[hangar] Werkhalle: Licht an …")');
  else ok('Licht in der Werkhalle', licht.slice(9, 100));
  const geholt = garage.filter((g) => g.stufe === 'hin');
  if (!aufAbruf) { /* geholt hat sie schon die Halle (Punkt 1) */ }
  else if (!geholt.some((g) => /\.glb$/.test(g.p))) rot('nach dem Tippen holt die Seite kein Modell der Werkhalle (/hangar/werkhalle/*.glb)');
  else ok('Garage nach dem Tippen geholt', geholt.map((g) => g.p).join(', '));

  // 5. zurück aufs Schiffsfeld
  stufe = 'zurueck';
  ab = zeilen.length;
  await page.waitForTimeout(3000);
  await tippe('halle');
  const zurueck = await zeile(/^\[hangar\] Fahrt aus der Werkhalle: /, ab);
  if (!zurueck) rot('nach dem Tippen auf „Schiffsfeld“ keine Fahrt aus der Werkhalle');
  else ok('Fahrt zurück', zurueck.slice(9, 120));
  // bis das Schiff wieder steht (die Fahrt zurück endet mit dem Aufzug)
  await page.waitForTimeout(25000);

  // 6. noch einmal hinein: ohne neuen Abruf
  stufe = 'wieder';
  ab = zeilen.length;
  await tippe('werk');
  const wieder = await zeile(/^\[hangar\] Fahrt in die Werkhalle: /, ab);
  if (!wieder) rot('beim zweiten Tippen auf „Werkhalle“ keine Fahrt hinein');
  else ok('zweite Fahrt hinein', wieder.slice(9, 120));
  const neu = zeilen.slice(ab).filter((t) => /^\[hangar\] Werkhalle auf Abruf geladen:/.test(t)).length, neuGeholt = garage.filter((g) => g.stufe === 'wieder' && /\.glb$/.test(g.p));
  if (neu) rot(`beim zweiten Mal baut der Viewer die Werkhalle noch einmal (${neu} Zeile(n) "Werkhalle auf Abruf geladen")`);
  else ok('kein zweiter Abruf');
  if (neuGeholt.length) rot(`beim zweiten Mal holt die Seite die Garage noch einmal (${neuGeholt.map((g) => g.p).join(', ')})`);
  else ok('keine zweite Anfrage an die Garage');
} catch (e) {
  rot(`Lauf abgebrochen: ${String(e?.message ?? e).split('\n')[0].slice(0, 240)}`);
} finally {
  await browser.close().catch(() => {});
}

for (const s of stoerung.slice(0, 8)) rot(s);
console.log(`\n  ${punkte.length} Prüfpunkte ohne Befund (Klinke ${PRUEF_MIN}), ${fehler.length} FEHLER, ${sek()}`);
if (!fehler.length && punkte.length < PRUEF_MIN) fehler.push(`nur ${punkte.length} Prüfpunkte erreicht, Klinke ${PRUEF_MIN}: der Lauf kam nicht bis zum Ende`);
if (fehler.length) {
  console.error(`\ncheck-hangar-telefon: ${fehler.length} FEHLER\n`);
  for (const f of fehler) console.error(`  · ${f}`);
  console.error('');
  process.exit(1);
}
console.log('\ncheck-hangar-telefon: Werkhalle am Telefon auf Abruf und nur einmal geholt, Ortsleiste als Zeichen vor den Reitern, Crew und Fahrzeit in den Grenzen des ausgelieferten Viewers ✓\n');
