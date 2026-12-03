/* ============================================================
   browser-smoke.mjs — die Leitseiten in einem ECHTEN Browser.

   WARUM ES DEN GIBT: Bis zum 09.08.2026 hat kein einziges Tor je eine Seite
   in einen Browser geladen. Alle Pruefungen lesen dist/ als TEXT oder fuehren
   Inline-Skripte gegen ein Mock-DOM aus. Damit ist eine ganze Fehlerklasse
   unbewacht — „HTML korrekt, Browser macht trotzdem etwas anderes":

     · clip-path ueber backdrop-filter (Menue-Eintritt 840 ms statt 320)
     · :global() in <style is:inline> — der Browser wirft die Regel still weg
     · assets/theme.css killt jede Scrollbar mit !important
     · stale ?v=-Cache-Busts zeigen auf Dateien, die es nicht mehr gibt
     · eine klebende Filterspalte ohne max-height macht sticky wirkungslos
     · Kontrast 1,74:1 im (inzwischen entfernten) Hellmodus, waehrend das
       Kontrast-Tor gruen meldete

   Jede dieser Fallen ist real passiert. Konzept: docs/maschinelle-
   validierung.md, Baustein B6.

   ABSICHTLICH KEIN zweiter E2E-Testbestand: das Verhalten pruefen bereits 234
   node:vm-Tests gegen die ECHTEN Inline-Skripte, deterministisch und ohne
   Browserstart. Was denen fehlt, ist die UMGEBUNG — CSS-Wirkung, CSP-Header,
   Ladefehler. Genau die und nicht mehr prueft dieses Skript, mit wenigen
   scharfen Zusicherungen statt einer breiten Suite.

   ⚠ LAEUFT NICHT IM BUILD-CONTAINER (node:22-alpine hat keinen Browser) und
   gehoert deshalb NICHT in `npm run gate`. Es prueft eine LAUFENDE Seite:
   in CI den frisch gebauten Container vor dem Push, lokal `astro preview`
   oder eine beliebige URL.

   Acht Zusicherungen je Seitenaufruf:
     1  keine unbehandelte JS-Ausnahme (pageerror)
     2  keine eigene Ressource antwortet mit >= 400 (faengt tote ?v=-Verweise)
     3  kein CSP-Verstoss (securitypolicyviolation am Dokument)
     4  das Leitelement der Seite ist WIRKLICH sichtbar, nicht nur im DOM
     5  kein waagerechter Ueberlauf (die wiederkehrende 360-px-Falle)
     6  kein Element mit hidden-Attribut wird gezeichnet
     7  Selbstauskunft + Klinke: wie viele Aufrufe wurden wirklich gefahren
     8  1, 2 und 3 auch nach dem ersten Blick (nachgeladene Dateien, alles,
        was eine Probe bedient, Seiten in einem Rahmen), und jedes eigene
        Stilblatt ist geladen (ein gescheitertes meldet der Browser nie als
        Antwort). Stilblaetter und CSP melden die Dokumente selbst, jedes in
        jedem Rahmen und sofort: auch eines, das es am Ende nicht mehr gibt

     node scripts/browser-smoke.mjs --base http://localhost:4321
     node scripts/browser-smoke.mjs --base https://staging.verse-base.com
   ============================================================ */
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { hangarImArtefaktUeberNetz } from './lib/hangar-switch.mjs';

const argv = process.argv.slice(2);
const flag = (n, d) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
const BASE = (flag('--base', process.env.SMOKE_BASE || 'http://localhost:8080')).replace(/\/$/, '');
const NUR = flag('--only', null);          // Teilmenge zur Diagnose
const KOPF = argv.includes('--headed');    // zum Zusehen

// Testpilot-Tor (Plan 09, Aufgabe 3): steht das Tor auf dem Ziel scharf
// (CI-Pruef-Container, VB_GATE_BYPASS gesetzt), kaeme der Rauchtest ohne
// diesen Wert nicht an einer einzigen Leitseite vorbei — jeder Aufruf
// liefe auf /gate.html statt auf die echte Seite. Der Wert wandert an
// ZWEI Stellen: in jeden Browser-Kontext (extraHTTPHeaders, damit jeder
// Seitenaufruf ihn traegt) und an den robots.txt-Abruf VOR dem Lauf unten
// (sonst bricht der ohne den Wert schon mit Exit 2 ab, bevor der Browser
// ueberhaupt startet). Ist die Variable nicht gesetzt (lokal gegen astro
// preview, wo es kein Tor gibt), aendert sich am Verhalten nichts.
const GATE_BYPASS = process.env.SMOKE_GATE_BYPASS || '';
const GATE_BYPASS_HEADERS = GATE_BYPASS ? { 'X-VB-Gate-Bypass': GATE_BYPASS } : {};

// Untergrenze der Aufrufe. Wie ueberall im Projekt: darf nur nach OBEN
// wandern. Ohne sie waere eine leergeraeumte Seitenliste von einem
// vollstaendigen Lauf nicht zu unterscheiden — beide melden gruen.
const MIN_AUFRUFE = 40;
// [6] Wie viele Elemente mit hidden-Attribut der Lauf je angesehen hat.
// Gemessen 07.11.2026: 1128 im Vorschau-Bau, davon 790 auf den beiden
// Hangar-Szenarien; ohne sie (Live-Bau) bleiben 338. Die Untergrenze gilt
// fuer beide Artefakte. Ohne Klinke waere ein Lauf, dessen Abfrage still
// nichts findet, von einem echten nicht zu unterscheiden.
const MIN_HIDDEN = 300;
// [7] Filter-Schubladen am Telefon: Crafting-Seite und Missionen je EN/DE.
const MIN_SCHUBLADEN = 4;

/* ---------- Browser finden ---------- */
// playwright-core bringt bewusst KEINEN Browser mit (~5 MB statt ~300).
// Genommen wird der installierte — dieselbe Loesung wie bei den
// Sichtpruefungen der Phasen 2-4.
const KANDIDATEN = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
].filter(Boolean);
const BROWSER = KANDIDATEN.find((p) => existsSync(p));
// Zusatzschalter fuer den Browser, z. B. wie im CI-Container ohne GPU:
// SMOKE_CHROME_ARGS="--disable-gpu" (Software-WebGL als Rueckfall) oder
// "--use-angle=swiftshader --enable-unsafe-swiftshader" (erzwungen).
const BROWSER_ARGS = (process.env.SMOKE_CHROME_ARGS || '').split(/\s+/).filter(Boolean);
if (!BROWSER) {
  console.error('\nKein Browser gefunden. Gesucht wurde an diesen Stellen:\n');
  for (const k of KANDIDATEN) console.error(`  ${k}`);
  console.error('\nEinen Pfad ueber CHROME_PATH setzen, dann laeuft es.\n');
  process.exit(2);
}

/* ---------- Die Leitseiten ----------
   Nicht alle 17.361 Seiten, sondern je einmal jede BAUART: Startseite,
   die vier JS-schweren Werkzeuge, ein Themen-Koerper mit zwei
   Hilfe-Instanzen, eine Patch-Seite mit Ambiente, eine erzeugte
   Detailseite, der 3D-Hangar und der 404-Fall. Was hier laeuft, laeuft auf den
   Geschwisterseiten mit — sie entstehen aus demselben Koerper.
   `leit` ist bewusst ein Bedienelement oder ein Inhaltstraeger, KEIN
   Kopfleisten-Element: die Kopfleiste steht auch auf einer Seite, deren
   Inhalt gar nicht geladen hat. */
const SEITEN = [
  { id: 'start', en: '/', de: '/de.html', leit: 'main', schwer: true, probe: async (page) => (await probeSuche(page)) ?? (await probeMenueKnopf(page)) ?? (await probeGrossbild(page)) },
  // Die Items-Seite ist die Items-Werkbank (seit 26.11.2026; bis dahin
  // stand hier der Item Finder unter /item-finder.html, der jetzt dorthin
  // umleitet). Leitelement die Kachel: das Suchfeld steht auch, wenn der
  // Katalog nicht geladen hat. Bis dahin stehen 12 leere Platzhalter
  // (.wz-k--leer) im Gitter; die zaehlen nicht, und auf die erste echte
  // Kachel wird gewartet — sonst hing das Ergebnis davon ab, ob der Katalog
  // vor dem Zaehlen da war (Staging-Bau 03.12.2026: „nur 12x“, die
  // Platzhalter, beim ersten kalten Aufruf).
  {
    id: 'items', en: '/items.html', de: '/de/items.html',
    leit: '#wz-gitter .wz-k:not(.wz-k--leer)', warteLeit: 30000, minAnzahl: 20, schwer: true, probe: probeItems,
  },
  {
    id: 'schiffe', en: '/schiffe.html', de: '/de/schiffe.html',
    leit: '#sf-q', schwer: true, probe: probeSchiffe,
  },
  { id: 'crafting', en: '/crafting.html', de: '/de/crafting.html', leit: '.dp-card--cat', minAnzahl: 50, schwer: true },
  // Die Crafting-Seite ist die Werkbank (Skizze 016-3; vom 09.11. bis
  // 13.11.2026 ein Prototyp nur im Vorschau-Bau, seit Krisz' Abnahme in
  // beiden Bauten). probeWerkbank misst Stellung, Rezept, Planer, Zerlege-
  // Rechner und das Telefon; probeCraftingSync die Konto-Anzeige. Am Handy
  // stand dort „Synced to your account" neben „Sign in" und „Retry" (Krisz,
  // 07.11.2026): die Logik setzte hidden richtig, mobile-ux.css hob es auf.
  // Die Probe spielt jeden Zustand der Anzeige bei 360 und 1280 px durch.
  {
    id: 'crafting-planer', en: '/topics/crafting.html', de: '/de/topics/crafting.html',
    leit: '#cdb-grid .cbp', minAnzahl: 50, schwer: true,
    probe: async (page) => (await probeWerkbank(page)) ?? (await probeCraftingSync(page)),
  },
  { id: 'archiv', en: '/archiv.html', de: '/de/archiv.html', leit: 'main' },
  // schwer: auch bei 360 px, wegen der Filter-Schublade ([7]).
  { id: 'missionen', en: '/missionen.html', de: '/de/missionen.html', leit: 'main', schwer: true },
  { id: 'armor-sets', en: '/armor-sets.html', de: '/de/armor-sets.html', leit: 'main' },
  { id: 'precision-jump', en: '/precision-jump.html', de: '/de/precision-jump.html', leit: 'main' },
  { id: 'support', en: '/support.html', de: '/de/support.html', leit: 'main' },
  { id: 'downloads', en: '/downloads.html', de: '/de/downloads.html', leit: 'main' },
  // Zwei unabhaengige ToolHelp-Instanzen auf EINER Seite (Phase 1.2, Plan 02).
  // Traegt die Probe der lokalen Leiste (UX-Audit A6): der Kopf des Bereichs
  // Mining zeigt die vier Seiten seines Kreislaufs unter der Kopfleiste.
  // Und die Signaturen-Spalte am Telefon (probeMiningHandy): dort war sie
  // bis 24.11.2026 0 px hoch, obwohl Erze angeheftet waren.
  { id: 'mining-thema', en: '/topics/mining.html', de: '/de/topics/mining.html', leit: '[data-tool-id]', minAnzahl: 2, probe: async (page) => (await probeLokaleLeiste(page, 'Mining-Thema', 5)) ?? (await probeMiningHandy(page)) ?? (await probeMiningFundorteVorlagen(page)) },
  // Einstieg „Mining in fuenf Schritten" (UX-Audit 24.11.2026, G12): fuenf
  // Schritte, und die Seite steht selbst in der lokalen Mining-Leiste.
  { id: 'mining-start', en: '/mining-guide.html', de: '/de/mining-guide.html', leit: '.mg-step', minAnzahl: 5, probe: (page) => probeLokaleLeiste(page, 'Mining-Einstieg', 5) },
  // Refinery: der Tracker laeuft seit G11 auch ohne Konto (probeRefineryGast).
  // Seit F06 zusaetzlich der Netto-pro-Stunde-Vergleich (probeRefineryVergleich).
  { id: 'refinery', en: '/refinery.html', de: '/de/refinery.html', leit: '#rf-rank li', minAnzahl: 10, probe: async (page) => (await probeRefineryGast(page)) ?? (await probeRefineryVergleich(page)) },
  // Patch-Koerper: eigenes Ambiente, eigener .reveal-Beobachter, eigenes body::after.
  // Traegt auch die Probe der Zurueck-Marke unter der Kopfleiste: die Seite
  // steht fuer die gut hundert Blattseiten, die sie behalten (probeZurueckMarke).
  // Und die der Zeile beim Lesen (P47): die Seite ist lang genug zum Rollen.
  { id: 'patch', en: '/patches/sc-4-9-0.html', de: '/de/patches/sc-4-9-0.html', leit: 'main', schwer: true, probe: async (page) => (await probeZurueckMarke(page, 'Patchseite')) ?? (await probeZeileBeimLesen(page, 'Patchseite')) },
  // Erzeugte Detailseite (eine von ~17.000) — stellvertretend fuer die Masse.
  { id: 'item-detail', en: '/items/hardy-boots.html', de: '/de/items/hardy-boots.html', leit: 'main' },
  // Der 3D-Hangar, als tiefer Link auf ein Schiff, das nicht das Startschiff
  // ist: die Ausstattung kommt dann als Buchtdokument per Abruf.
  {
    id: 'hangar',
    // station=uebersicht&tafel=1: die Vorgabe ist die Station Loadout (Werkstatt), geprueft werden hier
    // die Schiffsdaten als Tafel; ohne tafel=1 stuende die Uebersicht ab 761 px als Hologramm in der Halle.
    en: '/hangar.html?ship=drak-cutlass-black&tab=weapons&hp=hardpoint_turret&station=uebersicht&tafel=1',
    de: '/de/hangar.html?ship=drak-cutlass-black&tab=weapons&hp=hardpoint_turret&station=uebersicht&tafel=1',
    leit: '#hgx-panelhost .hgx-slot', schwer: true, probe: probeHangar,
    // spieltEin: Die Probe „Wiederholen nach gescheiterter Bucht“ beantwortet
    // einen Buchtabruf selbst mit 500. Genau so viele Fehlantworten ohne Server
    // nimmt [8] diesem Szenario ab, keine mehr, und fehlt sie nach einer Probe
    // ohne Befund, reisst das Tor (die Ausnahme haette ihren Anlass verloren).
    spieltEin: 1,
    nurMitHangar: true,
  },
  // Die Layout-Werkstatt, die Vorgabe der Tafel: ihre Slots kommen aus
  // /hangar-layouts.json und stehen erst, wenn Datei und Skript geladen sind.
  // tafel=1: ohne steht die Ausruestung ab 761 px als Hologramm in der Halle
  // (dieselbe Werkstatt, gezeichnet statt als Knoepfe), und #hgl-slots bleibt zu.
  { id: 'hangar-layout', en: '/hangar.html?tafel=1', de: '/de/hangar.html?tafel=1', leit: '#hgl-slots .hgl-slot', minAnzahl: 3, warteLeit: 30000, probe: async (page) => (await probeWerkstatt(page)) ?? (await probeTerminal(page)) ?? (await probeFussleiste(page)) ?? (await probeLeitTastatur(page)), minRahmenAntworten: 8, minRahmenBlaetter: 8, nurMitHangar: true },
  // Der 404-Fall: nginx muss die EIGENE Seite ausliefern, nicht sein
  // Standardblatt. Als Marke dient der Heimweg-Link — ein `h1` haette auch
  // die nginx-Standardseite („404 Not Found"), dieser Link nur unserer.
  // ⚠ Bewusst NICHT `main`: die 404-Seite hat keine solche Landmarke
  // (gemessen 09.08.2026, sie traegt nur h1 + Text). Das ist eine kleine
  // A11y-Luecke und gehoert zu audit:site, nicht hierher — dieser Test soll
  // sie nicht heimlich mit erledigen.
  { id: '404', en: '/gibtsnicht-abcxyz.html', de: null, leit: 'a.home', erwarteterStatus: 404 },
];

/* ---------- Varianten ----------
   Alles einmal bei 1280x720 (der Normalfall). Die JS-schweren Seiten
   zusaetzlich schmal — dort sitzt die dokumentierte Falle (360-px-
   Ueberlauf) — und mit einer alten Hell-Wahl im Browser: den hellen Modus
   gibt es seit dem 02.11.2026 nicht mehr, wer ihn vorher gewaehlt hatte,
   muss trotzdem die dunkle Seite bekommen (siehe alteHellwahl()). Das
   Betriebssystem steht in dieser Variante auf hell, damit auch ein
   Rueckfall auf prefers-color-scheme auffiele. */
const VARIANTEN = [
  { id: 'dunkel-1280', breite: 1280, hoehe: 720, schema: 'dark', alle: true },
  { id: 'dunkel-360', breite: 360, hoehe: 740, schema: 'dark', alle: false },
  { id: 'alte-hellwahl-1280', breite: 1280, hoehe: 720, schema: 'light', alteHellwahl: true, alle: false },
];

/* ---------- Benannte Ausnahmen ----------
   Jede Zeile ist eine BEKANNTE, gemessene Abweichung — kein Freibrief. Sie
   nennt ihren Anlass, und der Zombie-Waechter am Ende reisst, sobald der
   Befund verschwunden ist: eine Ausnahme, die niemand mehr braucht, muss
   raus. Verfahren wie scripts/lib/sync-exclusions.mjs.

   ⚠ Ausnahmen sind SCHULDEN, keine Dauerzustaende. Sie erscheinen bei jedem
   Lauf in der Bilanz. */
const AUSNAHMEN = [
  // Leer — und das ist der Normalzustand. Der einzige Eintrag, den es je
  // gab (X-de-patch-360-ueberlauf), ist am 09.08.2026 durch den Fix in
  // src/components/patches/sc-4-9-0.astro entfallen; der Zombie-Waechter
  // unten haette ihn sonst selbst eingefordert.
];
const benutzteAusnahmen = new Set();
const erklaert = [];

// Der selbst gehostete Zaehler (Umami). Auf dem Vorschau-Build absichtlich
// aus der CSP genommen, auf dem Live-Build absichtlich erlaubt — siehe [3].
const ZAEHLER_HOST = /stats\.verse-base\.com/;

const fehler = [];
let refineryGast = 0, refineryVergleich = 0, nebenPfeile = 0, craftKnoepfe = 0, craftRueckwege = 0, miningFundorte = 0, miningHandy = 0, aufrufe = 0, geprueftePunkte = 0, erwarteteCsp = 0, hiddenGeprueft = 0, syncAnzeigen = 0, schubladen = 0, fussBreiten = 0, fussEng = 0, itemsFenster = 0, itemsRollen = 0, fussNeben = 0, probenLaeufe = 0, probenAntworten = 0, probenRahmen = 0, probenEingespielt = 0, leitKnoepfe = 0, menueBreiten = 0, grossFenster = 0, stilblaetter = 0, stilDokumente = 0, stilGehoert = 0, stilRahmen = 0, cspGehoertGesamt = 0, cspSpaetGesamt = 0;

/* ---------- Was „sichtbar“ heisst ----------
   EINE Bestimmung fuer die Frage „sieht man das?“, damit keine Probe ihre
   eigene, schwaechere schreibt (Anlass: drei Review-Runden an #345, jede fand
   an der eigenen Fassung der Werkstatt-Probe eine Luecke weiter:
   hidden-Attribut, visibility, Opazitaet, dann an dieser hier der Kasten
   ohne Flaeche). Sichtbar ist ein Element, das einen Kasten MIT FLAECHE hat
   (Breite und Hoehe ueber null: transform:scale(0) oder eine auf null
   zusammengeschobene Zeile behalten ihren Kasten) und das der Browser selbst
   als sichtbar ausweist: Element.checkVisibility mit visibility und
   Opazitaet, beides ueber alle Vorfahren. checkVisibility gibt es erst ab
   Chrome 105 (die Optionsnamen ab 121, davor checkVisibilityCSS/
   checkOpacity); ohne es entscheidet der berechnete Stil des Elements und
   seiner Vorfahren.
   NICHT geprueft sind Lage, Beschnitt und Ueberdeckung (aus dem Bild
   geschoben, clip-path, von einem Vorfahren abgeschnitten, etwas liegt
   darueber). Das ist eine andere Frage und bekommt, wo sie zaehlt, eine
   eigene Probe wie kreuzVerdeckt.
   SICHTBAR laeuft im Browser und darf nichts von hier draussen benutzen. */
const SICHTBAR = (el) => {
  if (!el || ![...el.getClientRects()].some((r) => r.width > 0 && r.height > 0)) return false;
  if (typeof el.checkVisibility === 'function') {
    return el.checkVisibility({ visibilityProperty: true, opacityProperty: true, checkVisibilityCSS: true, checkOpacity: true });
  }
  if (getComputedStyle(el).visibility !== 'visible') return false;
  for (let n = el; n; n = n.parentElement) if (getComputedStyle(n).opacity === '0') return false;
  return true;
};
/* fn laeuft im Browser und bekommt SICHTBAR als zweites Argument. Eine
   Funktion laesst sich einer Seite nicht als Argument mitgeben, deshalb reist
   ihr Quelltext im Ausdruck mit. */
const mitSichtbar = (page, fn, arg = null) => page.evaluate(`(${fn})(${JSON.stringify(arg)}, ${SICHTBAR})`);

/* ---------- Alte Hell-Wahl im Browser ----------
   Bis zum 02.11.2026 konnten Admins hell waehlen; die Wahl lag als
   vb.theme im localStorage und bleibt dort liegen, bis die Seite sie
   raeumt (Kopfskript in Layout.astro). Nachgespielt wird genau das:
   Admin-Rolle im Sitzungs-Cache, vb.theme=light, dann NEU laden —
   addInitScript traefe beim ersten Aufruf den leeren Ursprung.
   Geprueft wird am Ergebnis, nicht am Code: die Wahl ist weg, <html>
   traegt kein data-theme, die Seite rechnet mit color-scheme dark, und
   die Seitenflaeche ist wirklich dunkel. */
async function alteHellwahl(page) {
  await page.evaluate(() => {
    sessionStorage.setItem('vb_user_role', '{"role":"admin"}');
    localStorage.setItem('vb.theme', 'light');
    localStorage.setItem('vb.help.seen', '{"all":1}'); // Erstbesuch-Hilfe wegraeumen
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const st = await page.evaluate(() => {
    const deckend = (el) => {
      const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g) || [];
      return m.length >= 3 && (m[3] === undefined || +m[3] > 0.5) ? m.slice(0, 3).map(Number) : null;
    };
    return {
      rest: localStorage.getItem('vb.theme'),
      attr: document.documentElement.getAttribute('data-theme'),
      schema: getComputedStyle(document.documentElement).colorScheme,
      grund: deckend(document.body) || deckend(document.documentElement),
    };
  });
  if (st.rest !== null) return `die alte Wahl vb.theme="${st.rest}" liegt nach dem Laden noch im Browser`;
  if (st.attr !== null) return `<html> traegt data-theme="${st.attr}"`;
  if (!/dark/.test(st.schema)) return `color-scheme ist "${st.schema}", erwartet dark`;
  if (st.grund) {
    const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const L = 0.2126 * lin(st.grund[0]) + 0.7152 * lin(st.grund[1]) + 0.0722 * lin(st.grund[2]);
    if (L > 0.1) return `die Seitenflaeche ist hell (rgb ${st.grund.join(',')}, Leuchtdichte ${L.toFixed(2)})`;
  }
  return null;
}

/* ---------- Interaktionsproben ----------
   Wenige, dafuer scharfe: filtert das Werkzeug wirklich, oder sieht es nur
   so aus? Beides liest den Ergebniszaehler der Seite, nicht ein Textfeld. */
async function probeItems(page) {
  // Krisz 28.11.2026: „dass man auf der items seite nicht nach unten scrollen
  // kann nur in den listen halt“. Am Schreibtisch (ab 821 x 720 px) passt die
  // Seite ins Fenster: nichts ragt darunter hinaus, Impressum und Datenschutz
  // stehen sichtbar in der Fusszeile, und „Über diese Seite“ oeffnet das Feld
  // mit Einleitung, Datenstand und vollem Fuss. Die Probe laeuft im Fenster
  // 1280 x 720; ist es kleiner, sagt sie das, statt still zu schweigen.
  const fest = await mitSichtbar(page, (_, da) => {
    if (innerWidth < 821 || innerHeight < 720) return { klein: `${innerWidth} x ${innerHeight}` };
    const imBild = (sel) => {
      const a = document.querySelector(sel);
      if (!a || !da(a)) return false;
      const r = a.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight;
    };
    return {
      ueber: document.documentElement.scrollHeight - innerHeight,
      fehlt: [['Impressum', '/impressum.html'], ['Datenschutz', '/datenschutz.html']].filter(([, p]) => !imBild(`.wz-fuss a[href$="${p}"]`)).map(([n]) => n),
    };
  });
  if (fest.klein) return `die Pruefung der stehenden Items-Seite braucht ein Fenster ab 821 x 720, die Probe hat ${fest.klein}`;
  if (fest.ueber > 1) return `die Items-Seite ragt am Schreibtisch ${fest.ueber} px unter das Fenster und rollt als Ganzes; nur Liste, Leiste und Blatt sollen rollen`;
  if (fest.fehlt.length) return `am Schreibtisch steht ${fest.fehlt.join(' und ')} nicht sichtbar im Fenster (Fusszeile .wz-fuss)`;
  await page.click('.wz-fuss button[popovertarget="wz-info"]');
  // Rolle und Fokus setzt das Skript beim „toggle“, und das kommt erst im
  // naechsten Takt nach dem Oeffnen: kurz darauf warten, nicht raten.
  await page.waitForFunction(() => {
    const f = document.getElementById('wz-info');
    return !!f && f.matches(':popover-open') && f.getAttribute('role') === 'dialog' && f.contains(document.activeElement);
  }, null, { timeout: 2000 }).catch(() => {});
  const feld = await mitSichtbar(page, (_, da) => {
    const f = document.getElementById('wz-info');
    const imFeld = (sel) => { const x = f && f.querySelector(sel); return !!x && da(x); };
    return {
      offen: !!f && f.matches(':popover-open'), about: imFeld('.wz-about'), fuss: imFeld('footer.site-attr'),
      dialog: !!f && f.getAttribute('role') === 'dialog' && !!f.getAttribute('aria-label'), fokus: !!f && f.contains(document.activeElement),
    };
  });
  // Die Tasten gehoeren dem offenen Feld (Review zu PR #496): ein Pfeil
  // ohne Fokus darf dahinter kein Item aufschlagen. Geht der Fokus aus dem
  // Feld in die Seite, klappt es zu, statt verdeckt offen zu bleiben.
  const blattVor = await page.evaluate(() => { document.activeElement?.blur?.(); return location.search; });
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  const blattNach = await page.evaluate(() => location.search);
  await page.focus('#wz-q');
  const nochOffen = await page.evaluate(() => !!document.getElementById('wz-info')?.matches(':popover-open'));
  if (nochOffen) await page.keyboard.press('Escape');
  if (!feld.offen) return '„Über diese Seite“ in der Fusszeile oeffnet das Feld #wz-info nicht';
  if (!feld.dialog || !feld.fokus) return `das offene Feld „Über diese Seite“ ${feld.dialog ? '' : 'traegt keine Rolle dialog mit Namen'}${!feld.dialog && !feld.fokus ? ' und ' : ''}${feld.fokus ? '' : 'bekommt den Fokus nicht'}`;
  if (blattNach !== blattVor) return `ein Pfeil bei offenem Feld „Über diese Seite“ schlug dahinter ein Item auf (${blattVor || 'ohne Item'} -> ${blattNach})`;
  if (nochOffen) return 'das Feld „Über diese Seite“ bleibt offen, wenn der Fokus in die Seite dahinter geht';
  if (!feld.about || !feld.fuss) return `das Feld „Über diese Seite“ zeigt ${feld.about ? '' : 'die Einleitung (.wz-about)'}${!feld.about && !feld.fuss ? ' und ' : ''}${feld.fuss ? '' : 'den Seitenfuss'} nicht`;
  const zaehler = page.locator('#wz-n');
  const vorher = (await zaehler.textContent().catch(() => '')) ?? '';
  await page.fill('#wz-q', 'arrow');
  await page.waitForTimeout(600); // die Liste baut sich clientseitig neu auf
  const nachher = (await zaehler.textContent().catch(() => '')) ?? '';
  const treffer = await page.locator('#wz-gitter .wz-k').count();
  if (nachher === vorher) return `Suche "arrow" aenderte den Ergebniszaehler nicht (${vorher})`;
  if (!treffer) return 'Suche "arrow" ergab 0 gerenderte Treffer';
  return (await probeNebenPfeile(page)) ?? probeCraftKnopf(page);
}

/* ---------- Pfeile der Nebenknoepfe im Blatt der Items-Werkbank ----------
   Krisz 03.12.2026 zu „View in 3D“, „View set“ und „Open in crafting“: „die
   pfeile sind iwi einfach an inem random ort, nicht an der seite, nicht in
   der mitte“. Die Regel fuer die Textzeile (.wzb-neben > span) traf auch die
   Zeichen davor und dahinter (span.wi); der freie Platz verteilte sich auf
   bis zu vier automatische Raender, und der Pfeil stand je nach Textlaenge
   irgendwo. Gemessen wird am Ergebnis, nicht an der Regel: ueber den Reiter
   Sets in das erste Set, von dort in sein erstes Teil, dessen Blatt immer
   den Knopf zum Rüstungsset (Zeichen, Text, Pfeil) traegt. Jeder sichtbare Nebenknopf
   im Blatt, der mit einem Zeichen endet, muss es buendig am Innenrand
   tragen. Selbstauskunft: nebenPfeile zaehlt die gemessenen Knoepfe. */
async function probeNebenPfeile(page) {
  await page.fill('#wz-q', '');
  await page.click('#wz-tab-sets');
  const satz = page.locator('#wz-gitter .wz-k[data-satz]').first();
  try { await satz.waitFor({ state: 'visible', timeout: 10000 }); } catch { return 'Reiter Sets: keine Set-Kachel im Gitter, die Pfeile der Nebenknoepfe blieben ungemessen'; }
  await satz.click();
  const teil = page.locator('#wz-blatt .wzb-zeile[data-oeffne]').first();
  try { await teil.waitFor({ state: 'visible', timeout: 10000 }); } catch { return 'Blatt eines Sets: kein Teil zum Oeffnen, die Pfeile der Nebenknoepfe blieben ungemessen'; }
  await teil.click();
  try { await page.locator('#wzb-akt [data-satz]').waitFor({ state: 'visible', timeout: 10000 }); } catch { return 'Blatt eines Set-Teils: kein Knopf „Set ansehen“, die Pfeile der Nebenknoepfe blieben ungemessen'; }
  // Was spaeter kommt (Herstellen, 3D), steht nach kurzer Zeit im Blatt.
  // Der Zeiger geht aus dem Blatt: ueber einem Knopf ruckt sein Pfeil
  // gewollt 3 px nach rechts.
  await page.mouse.move(0, 0);
  await page.waitForTimeout(800);
  const m = await mitSichtbar(page, (_, da) => {
    const schief = [];
    let n = 0;
    for (const k of document.querySelectorAll('#wz-blatt .wzb-neben')) {
      const z = k.lastElementChild;
      if (!da(k) || !z || !z.classList.contains('wi')) continue;
      const r = k.getBoundingClientRect(), s = getComputedStyle(k);
      const luecke = r.right - parseFloat(s.borderRightWidth) - parseFloat(s.paddingRight) - z.getBoundingClientRect().right;
      n++;
      if (Math.abs(luecke) > 1.5) schief.push(`„${k.textContent.trim()}“ ${Math.round(luecke)} px vor dem Rand`);
    }
    return { n, schief };
  });
  nebenPfeile += m.n;
  if (!m.n) return 'Blatt eines Set-Teils: kein sichtbarer Nebenknopf mit Zeichen am Ende gemessen';
  if (m.schief.length) return `Nebenknoepfe im Blatt: das Zeichen am Ende steht nicht buendig rechts (${m.schief.join(', ')})`;
  return null;
}

/* ---------- Crafting-Knopf im Blatt und der Weg zurueck ----------
   Krisz 03.12.2026: „wenn es kein crafting gibt soll trotzdem der crafting
   button da sein nur halt ausgegraut“ und „wenn ich ein item in crafting
   öffne und dann auf zurück drücke komme ich zwar auf die items seite aber
   nicht zum item“. Jedes Blatt traegt genau einen Crafting-Knopf: den Link
   ins Rezept oder, ohne bekannten Bauplan, den ausgegrauten mit Grund, der
   nirgends hinfuehrt. Und EIN Zurueck aus dem Rezept fuehrt auf dasselbe
   Item: am Schreibtisch mit Filtern und der Liste so weit gerollt wie
   verlassen, am Telefon mit offenem Blatt (bis 03.12.2026 landete das erste
   Zurueck dort in der Rezeptliste, weil das Rezept einen eigenen
   Verlaufseintrag anlegte). Eigene Seiten, damit die Rueckwege die Seite
   der uebrigen Pruefungen nicht umladen.
   Selbstauskunft: craftKnoepfe (Blaetter je Art), craftRueckwege. */
async function probeCraftKnopf(page) {
  const start = new URL(page.url());
  start.search = '';
  start.hash = '';
  const KNOPF = '#wzb-akt a.wzb-neben[href*="crafting"], #wzb-akt [data-craft-aus]';
  const tisch = await page.context().newPage();
  let id = null, titel = '';
  try {
    await tisch.goto(start.href, { waitUntil: 'domcontentloaded', timeout: 60000 });
    const karten = tisch.locator('#wz-gitter .wz-k[data-id]');
    try { await karten.first().waitFor({ state: 'visible', timeout: 30000 }); } catch { return 'Crafting-Knopf: die Items-Werkbank zeigt keine Kachel, die Probe kam in kein Blatt'; }
    let an = 0, aus = 0;
    for (let i = 0; i < 60 && i < (await karten.count()) && !(an && aus); i++) {
      const kid = await karten.nth(i).getAttribute('data-id');
      await karten.nth(i).click();
      // Der Knopf kommt mit der Rezeptdatei, beim ersten Blatt also spaeter.
      try {
        await tisch.waitForFunction((k) => document.querySelector('#wz-gitter .wz-k.is-sel')?.getAttribute('data-id') === k &&
          !!document.querySelector('#wzb-akt a.wzb-neben[href*="crafting"], #wzb-akt [data-craft-aus]'), kid, { timeout: 15000 });
      } catch { return `Blatt von ${kid}: kein Crafting-Knopf, weder als Link ins Rezept noch ausgegraut`; }
      const k = await tisch.evaluate((sel) => {
        const ks = [...document.querySelectorAll(sel)];
        const x = ks[0];
        return {
          n: ks.length, aus: x.matches('[data-craft-aus]'), link: x.tagName === 'A', ariaAus: x.getAttribute('aria-disabled'),
          grund: (x.querySelector('small')?.textContent || '').trim(), titel: document.querySelector('#wz-blatt h2')?.textContent?.trim() || '',
        };
      }, KNOPF);
      if (k.n !== 1) return `Blatt von ${kid}: ${k.n} Crafting-Knoepfe statt genau einem`;
      if (k.aus) {
        if (k.link || k.ariaAus !== 'true' || !k.grund) return `Blatt von ${kid}: der ausgegraute Crafting-Knopf ${k.link ? 'ist ein Link' : k.ariaAus !== 'true' ? 'traegt kein aria-disabled="true"' : 'nennt keinen Grund'}`;
        aus++;
      } else {
        an++;
        if (!id) { id = kid; titel = k.titel; }
      }
    }
    craftKnoepfe += an + aus;
    if (!an || !aus) return `Crafting-Knopf: in den ersten Blaettern ${an ? 'kein ausgegrauter' : 'kein Link ins Rezept'} gesehen (${an} Links, ${aus} ausgegraut); die Probe braucht beide Arten`;
    // Schreibtisch: zurueck aufs Item, dann die Liste 150 px weiterrollen,
    // damit der Rollstand nicht zufaellig dort steht, wo die Auswahl ihn
    // hinziehen wuerde. Er muss ueber 0 liegen: 0 gegen 0 bewiese nichts.
    await tisch.locator(`#wz-gitter .wz-k[data-id="${id}"]`).click();
    await tisch.waitForFunction(() => !!document.querySelector('#wzb-akt a.wzb-neben[href*="crafting"]'), null, { timeout: 15000 });
    const rollstand = await tisch.evaluate(() => {
      const g = document.getElementById('wz-gitter');
      const max = g.scrollHeight - g.clientHeight;
      g.scrollTop = g.scrollTop > 150 ? g.scrollTop - 150 : Math.min(g.scrollTop + 150, max);
      return Math.round(g.scrollTop);
    });
    if (rollstand <= 0) return 'Schreibtisch: die Liste liess sich fuer den Rueckweg nicht rollen (Rollstand 0); ohne Rollstand prueft der Vergleich nichts';
    await tisch.waitForTimeout(300);
    const vor = await tisch.evaluate(() => ({ suche: location.search, oben: Math.round(document.getElementById('wz-gitter').scrollTop) }));
    await tisch.click('#wzb-akt a.wzb-neben[href*="crafting"]');
    try { await tisch.waitForURL(/crafting/, { timeout: 20000 }); await tisch.locator('#cdb-grid .cbp').first().waitFor({ state: 'attached', timeout: 30000 }); } catch { return `„Im Crafting öffnen“ im Blatt von ${id} fuehrt nicht ins Crafting (${tisch.url().slice(BASE.length)})`; }
    await tisch.waitForTimeout(800);
    await tisch.goBack({ waitUntil: 'domcontentloaded' });
    try {
      await tisch.waitForFunction((t) => document.querySelector('#wz-blatt h2')?.textContent?.trim() === t && !!document.querySelector('#wz-gitter .wz-k.is-sel'), titel, { timeout: 30000 });
    } catch { return `Schreibtisch: ein Zurueck aus dem Crafting fuehrt nicht auf ${id} zurueck (steht auf ${tisch.url().slice(BASE.length)})`; }
    await tisch.waitForTimeout(500);
    const nach = await tisch.evaluate(() => ({ suche: location.search, oben: Math.round(document.getElementById('wz-gitter').scrollTop) }));
    if (nach.suche !== vor.suche) return `Schreibtisch: nach dem Zurueck aus dem Crafting steht ${nach.suche} statt ${vor.suche} in der Adresse`;
    if (Math.abs(nach.oben - vor.oben) > 2) return `Schreibtisch: nach dem Zurueck aus dem Crafting steht die Liste bei ${nach.oben} px statt ${vor.oben} px, wie verlassen`;
    craftRueckwege++;
  } finally {
    await tisch.close();
  }
  // Telefon: das Blatt liegt ueber der Liste, das Rezept ebenso.
  const kontext = await page.context().browser().newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
    colorScheme: 'dark', ignoreHTTPSErrors: true, extraHTTPHeaders: GATE_BYPASS_HEADERS,
  });
  await kontext.route('**/*', (route) => { route.request().url().startsWith(BASE) ? route.continue() : route.abort(); });
  await kontext.addInitScript(() => { try { localStorage.setItem('vb.help.seen', '{"all":1}'); } catch { /* ohne Ablage nur die Hilfe */ } });
  try {
    const p = await kontext.newPage();
    const ziel = new URL(start.href);
    ziel.searchParams.set('item', id);
    await p.goto(ziel.href, { waitUntil: 'domcontentloaded', timeout: 60000 });
    const link = p.locator('#wz-blatt.is-offen #wzb-akt a.wzb-neben[href*="crafting"]');
    try { await link.waitFor({ state: 'visible', timeout: 30000 }); } catch { return `Telefon: das Blatt von ${id} zeigt keinen Link ins Crafting`; }
    await link.click();
    try { await p.waitForURL(/crafting/, { timeout: 20000 }); await p.locator('#cdb-grid .cbp').first().waitFor({ state: 'attached', timeout: 30000 }); } catch { return `Telefon: „Im Crafting öffnen“ fuehrt nicht ins Crafting (${p.url().slice(BASE.length)})`; }
    await p.waitForTimeout(800);
    await p.goBack({ waitUntil: 'domcontentloaded' });
    try {
      await p.waitForFunction((t) => location.pathname.endsWith('/items.html') && document.querySelector('#wz-blatt.is-offen h2')?.textContent?.trim() === t, titel, { timeout: 30000 });
    } catch { return `Telefon: ein Zurueck aus dem Crafting fuehrt nicht auf das offene Blatt von ${id} zurueck (steht auf ${p.url().slice(BASE.length)})`; }
    craftRueckwege++;
  } finally {
    await kontext.close();
  }
  return null;
}

async function probeSchiffe(page) {
  const zaehler = page.locator('#sf-count');
  const vorher = parseInt((await zaehler.textContent().catch(() => '')) ?? '', 10);
  // Erste echte Rollenfamilie waehlen (Index 1, weil 0 die Alle-Option ist).
  const werte = await page.locator('#sf-rolefam option').evaluateAll((os) => os.map((o) => o.value));
  const wahl = werte.find((v) => v);
  if (!wahl) return 'Rollenfilter #sf-rolefam hat keine auswaehlbare Option';
  await page.selectOption('#sf-rolefam', wahl);
  await page.waitForTimeout(400);
  const nachher = parseInt((await zaehler.textContent().catch(() => '')) ?? '', 10);
  if (!Number.isFinite(vorher) || !Number.isFinite(nachher))
    return `Ergebniszaehler #sf-count ist keine Zahl (vorher "${vorher}", nachher "${nachher}")`;
  if (nachher >= vorher) return `Rollenfilter "${wahl}" senkte die Trefferzahl nicht (${vorher} -> ${nachher})`;
  if (nachher === 0) return `Rollenfilter "${wahl}" liess 0 Schiffe uebrig`;
  return null;
}

/* Die Suche (Strg+K) von der Startseite aus, zweimal: am Desktop und auf
   einem Telefon mit Touch (isMobile setzt hover:none + pointer:coarse).
   Anlass 07.11.2026: Krisz tippte am iPhone auf staging "Panther" und sah
   nur einen leeren Streifen und Tastenhinweise (Pfeile, Enter, Esc), die es
   dort nicht gibt. "Panther" steht nur im ZWEITEN Index-Teil (Items) — ein
   Treffer der Art Item belegt, dass beide Teile durch die echte Auslieferung
   (nginx, CSP, Tor) ankommen und durchsucht werden. Auf Touch muessen die
   Fusszeile mit den Tastenhinweisen weg sein und der Schliessen-Knopf ein
   Wort statt "Esc" zeigen; am Desktop bleibt beides. Wie die Liste Laden und Scheitern zeigt,
   prueft tests/e2e/suche-status.test.js. */
async function probeSuche(page) {
  const WORT = 'Panther';
  // Sichtbare Zeilen einer Trefferliste als Text: so vergleicht der
  // Rauchtest Startseiten-Feld und Dialog (ein Suchkern, Skizze 016).
  const zeilenText = (p, liste) =>
    p.$$eval(`${liste} > li[role="option"]`, (ls) => ls.map((l) => `${l.className.replace(/\s*\bsel\b/, '')} | ${l.innerText.replace(/\s+/g, ' ').trim()}`));
  const pruefen = async (p, touch) => {
    const wo = touch ? 'Telefon' : 'Desktop';
    // 1. Das grosse Feld der Startseite sucht selbst — kein zweites Fenster.
    await (touch ? p.tap('#hs-in') : p.click('#hs-in'));
    if (!(await p.locator('#hs.is-open').count())) return `${wo}: das Startseiten-Feld klappt beim Antippen keine Treffer auf`;
    if (!(await p.locator('#scs').isHidden())) return `${wo}: das Startseiten-Feld oeffnete den Dialog statt selbst zu suchen`;
    await p.locator('#hs-in').fill(WORT);
    const feldItem = p.locator('#hs-list .scs__hit--item');
    await feldItem.first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
    if (!(await feldItem.count())) {
      const liste = ((await p.locator('#hs-list').innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
      return `${wo}: Startseiten-Feld, "${WORT}" zeigte keinen Item-Treffer (Liste: "${liste.slice(0, 120) || 'leer'}")`;
    }
    // Liegt die Liste im Bild? (Der Hero schneidet sein Bild zu, nicht die
    // Treffer; ein abgeschnittenes Panel saehe aus wie "nur eine Zeile".)
    const panel = await p.locator('.hs__panel').boundingBox();
    if (!panel || panel.height < 120) return `${wo}: die Trefferliste unter dem Feld ist nur ${panel ? Math.round(panel.height) : 0} px hoch`;
    const tasten = await p.locator('#hs-list .scs__keys').isVisible().catch(() => false);
    if (touch && tasten) return `${wo}: Tastenhinweise im Startseiten-Feld stehen auf einem Touch-Geraet`;
    if (!touch && !tasten) return `${wo}: Tastenhinweise im Startseiten-Feld fehlen`;
    if (touch) {
      // Auf dem Telefon steht das Feld oben, die Kopfleiste ist weg.
      await p.waitForTimeout(700);
      const feld = await p.locator('#hs-field').boundingBox();
      if (!feld || feld.y > 40) return `${wo}: das Feld rueckt beim Suchen nicht nach oben (y=${feld ? Math.round(feld.y) : '?'})`;
      const leiste = await p.locator('#topbar').boundingBox();
      if (leiste && leiste.y + leiste.height > 4) return `${wo}: die Kopfleiste liegt beim Suchen ueber dem Feld`;
    }
    const feldZeilen = await zeilenText(p, '#hs-list');
    const hx = p.locator('.hs__x');
    const hk = await hx.boundingBox();
    if (!hk) return `${wo}: Schliessen-Knopf des Startseiten-Felds nicht sichtbar`;
    const haufschrift = ((await hx.innerText().catch(() => '')) || '').trim();
    if (touch) {
      if (!haufschrift || /\besc\b/i.test(haufschrift)) return `${wo}: Schliessen im Startseiten-Feld zeigt "${haufschrift}" statt eines Worts`;
      if (hk.width < 44 || hk.height < 44) return `${wo}: Schliessen im Startseiten-Feld nur ${Math.round(hk.width)}x${Math.round(hk.height)} px (Ziel 44x44)`;
    } else if (!/^esc$/i.test(haufschrift)) return `${wo}: Schliessen im Startseiten-Feld zeigt "${haufschrift}" statt "Esc"`;
    await (touch ? hx.tap() : hx.click());
    if (await p.locator('#hs.is-open').count()) return `${wo}: das Startseiten-Feld schliesst nicht ueber den Knopf`;

    // 2. Weiter unten auf der Seite oeffnet der Knopf der Kopfleiste den
    //    Dialog — mit DERSELBEN Liste fuer dasselbe Wort.
    await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await p.waitForTimeout(400);
    await (touch ? p.tap('.snav__search') : p.click('.snav__search'));
    if (await p.locator('#scs').isHidden()) return `${wo}: der Suchknopf der Kopfleiste oeffnet unten auf der Startseite keinen Dialog`;
    await p.locator('#scs-in').fill(WORT);
    const item = p.locator('#scs-list .scs__hit--item');
    await item.first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
    if (!(await item.count())) {
      const liste = ((await p.locator('#scs-list').innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
      return `${wo}: Suche "${WORT}" zeigte keinen Item-Treffer (Liste: "${liste.slice(0, 120) || 'leer'}")`;
    }
    const dialogZeilen = await zeilenText(p, '#scs-list');
    if (JSON.stringify(dialogZeilen) !== JSON.stringify(feldZeilen)) {
      const i = dialogZeilen.findIndex((z, n) => z !== feldZeilen[n]);
      return `${wo}: Dialog und Startseiten-Feld zeigen fuer "${WORT}" verschiedene Listen (Zeile ${i + 1}: Feld "${feldZeilen[i] ?? '—'}", Dialog "${dialogZeilen[i] ?? '—'}")`;
    }
    const fuss = await p.locator('.scs__foot').isVisible();
    if (touch && fuss) return `${wo}: Tastenhinweise (↑↓ ↵ Esc) stehen auf einem Touch-Geraet`;
    if (!touch && !fuss) return `${wo}: Tastenhinweise der Suche fehlen`;
    const x = p.locator('.scs__x');
    const kasten = await x.boundingBox();
    if (!kasten) return `${wo}: Schliessen-Knopf der Suche nicht sichtbar`;
    // Sichtbarer Text (innerText laesst display:none weg): "Esc" nur mit
    // Tastatur, auf Touch das Wort fuer Schliessen.
    const aufschrift = ((await x.innerText().catch(() => '')) || '').trim();
    if (touch) {
      if (!aufschrift || /\besc\b/i.test(aufschrift)) return `${wo}: Schliessen-Knopf zeigt "${aufschrift}" statt eines Worts fuer Schliessen`;
      if (kasten.width < 44 || kasten.height < 44)
        return `${wo}: Schliessen-Knopf nur ${Math.round(kasten.width)}x${Math.round(kasten.height)} px (Ziel 44x44)`;
    } else if (!/^esc$/i.test(aufschrift)) return `${wo}: Schliessen-Knopf zeigt "${aufschrift}" statt "Esc"`;
    await (touch ? x.tap() : x.click());
    if (!(await p.locator('#scs').isHidden())) return `${wo}: Suche schliesst nicht ueber den Knopf`;
    return null;
  };

  const desktop = await pruefen(page, false);
  if (desktop) return desktop;

  // Eigener Kontext fuer das Telefon: isMobile/hasTouch lassen sich an einem
  // bestehenden nicht umstellen. Tor-Kopfzeile, Fremdhost-Sperre und die
  // Grundpruefungen [1]-[3] von pruefe() (JS-Ausnahme, eigene Ressource
  // >= 400, CSP) wie im Hauptlauf (Review #312): sonst ginge ein Fehler, der
  // nur auf Touch auftritt, durch, solange die Suche selbst noch findet.
  const kontext = await page.context().browser().newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'dark',
    ignoreHTTPSErrors: true,
    extraHTTPHeaders: GATE_BYPASS_HEADERS,
  });
  await kontext.route('**/*', (route) => {
    route.request().url().startsWith(BASE) ? route.continue() : route.abort();
  });
  await kontext.addInitScript(() => {
    window.__cspVerstoesse = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__cspVerstoesse.push(`${e.violatedDirective} ${e.blockedURI || ''}`.trim());
    });
  });
  try {
    const p = await kontext.newPage();
    const befunde = [];
    p.on('pageerror', (e) => befunde.push(`JS-Ausnahme: ${e.message.split('\n')[0]}`));
    p.on('response', (r) => {
      if (r.url().startsWith(BASE) && r.status() >= 400) befunde.push(`${r.status()} ${r.url().slice(BASE.length)}`);
    });
    await p.goto(page.url(), { waitUntil: 'load', timeout: 60000 });
    const such = await pruefen(p, true);
    if (such) return such;
    // Der Zaehl-Host folgt seiner eigenen, artefakt-abhaengigen Regel in
    // pruefe() [3] und wird dort schon fuer diese Seite beurteilt.
    const csp = [...new Set(await p.evaluate(() => window.__cspVerstoesse ?? []))].filter((v) => !ZAEHLER_HOST.test(v));
    if (csp.length) befunde.push(`CSP-Verstoss: ${csp.slice(0, 3).join(', ')}`);
    if (befunde.length) return `Telefon: ${befunde.slice(0, 3).join(' | ')}`;
    return null;
  } finally {
    await kontext.close();
  }
}

/* Menueknopf oben rechts, offen: X, Menuetext und die Kappe „Esc“ teilen
   sich einen Knopf, dessen Breite je Stufe wechselt (bis 420 px nur das
   Zeichen, darueber Zeichen und Text, ab 1280 px wieder nur das Zeichen).
   Anlass 03.12.2026: Krisz schickte ein Bild aus dem Hangar, auf dem das X
   ueber dem C von „ESC“ lag. Ab 1280 px stand die Kappe absolut am rechten
   Rand, war breiter als der Knopf ohne Text und ragte links aus dem Rahmen
   ueber das X, auf jeder Seite. Kein Tor sah das: alle Teile standen im
   Dokument und waren sichtbar. Gemessen wird deshalb, was der Browser setzt,
   beidseits jeder Stufe und erst, wenn die Uebergaenge des Knopfs fertig
   sind: jedes sichtbare Teil (Zeichen, Text, Kappe) liegt im Rahmen des
   Knopfs, und keine zwei sichtbaren Teile ueberdecken sich. Selbstauskunft:
   menueBreiten zaehlt die gemessenen offenen Knoepfe. */
const MENUE_BREITEN = [360, 420, 421, 860, 861, 1279, 1280, 1920];
async function probeMenueKnopf(page) {
  const fenster = page.viewportSize();
  const knopf = page.locator('#snavMenuBtn');
  const offen = (soll) => page.waitForFunction((s) => document.getElementById('snavMenuBtn')?.getAttribute('aria-expanded') === s, soll, { timeout: 5000 }).then(() => true, () => false);
  // Uebergaenge im Knopf abwarten (Deckkraft, Verschiebung); die Seite hat
  // eigene Dauer-Animationen, deshalb nur die im Knopf.
  const ruhig = () => page.evaluate(() => Promise.all(document.getElementById('snavMenuBtn').getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))).then(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))));
  let befund = null;
  try {
    for (const breite of MENUE_BREITEN) {
      const wo = `Menueknopf ${breite} px`;
      await page.setViewportSize({ width: breite, height: fenster.height });
      if (!(await knopf.isVisible())) { befund = `${wo}: nicht sichtbar`; break; }
      if (!(await knopf.click({ timeout: 5000 }).then(() => true, () => false))) { befund = `${wo}: laesst sich nicht anklicken`; break; }
      if (!(await offen('true'))) { befund = `${wo}: oeffnet das Menue nicht (aria-expanded bleibt false)`; break; }
      await ruhig();
      // Sichtbar nach der einen Regel (SICHTBAR): ein Kasten mit Flaeche, dazu
      // visibility und Opazitaet ueber alle Vorfahren. Ein auf scale(0)
      // geschrumpftes X zaehlt damit als nicht da (Review CodeRabbit #528).
      // Dazu hier eine Deckkraft von mindestens 5 %, multipliziert ueber alle
      // Vorfahren: SICHTBAR laesst jede Deckkraft ueber null gelten, ein X auf
      // opacity 0.01 gaelte sonst als zu sehen (Review cubic #536). Nur hier
      // und nicht in SICHTBAR, weil 17 andere Proben die Regel teilen und ein
      // neuer Schwellwert dort jede von ihnen neu beurteilen wuerde. Diese
      // Probe wartet die Uebergaenge ab (ruhig), ein Wert zwischen null und
      // 5 % ist hier also ein Endstand und kein Einblenden.
      const m = await mitSichtbar(page, (_, da) => {
        const b = document.getElementById('snavMenuBtn');
        const deckt = (e) => {
          let o = 1;
          for (let x = e; x; x = x.parentElement) o *= Number(getComputedStyle(x).opacity);
          return o >= 0.05;
        };
        const teile = [
          ['das Zeichen (Burger)', b.querySelector('.snav__menu-svg--burger')],
          ['das X', b.querySelector('.snav__menu-svg--close')],
          ['der Menuetext', b.querySelector('.snav__menu-txt--open')],
          ['die Kappe „Esc“', b.querySelector('.snav__menu-txt--close kbd')],
        ].filter(([, e]) => da(e) && deckt(e)).map(([name, e]) => {
          const r = e.getBoundingClientRect();
          return { name, l: r.left, r: r.right, o: r.top, u: r.bottom };
        });
        const k = b.getBoundingClientRect();
        return { teile, knopf: { l: k.left, r: k.right, o: k.top, u: k.bottom } };
      });
      const px = (v) => Math.round(v * 10) / 10;
      const kasten = (t) => `${px(t.l)}–${px(t.r)}`;
      if (!m.teile.some((t) => t.name === 'das X')) befund = `${wo}: offen ist kein X zu sehen (sichtbar: ${m.teile.map((t) => t.name).join(', ') || 'nichts'})`;
      for (const t of m.teile) {
        if (befund) break;
        const raus = Math.max(m.knopf.l - t.l, t.r - m.knopf.r, m.knopf.o - t.o, t.u - m.knopf.u);
        if (raus > 0.5) befund = `${wo}: ${t.name} ragt ${px(raus)} px aus dem Rahmen des Knopfs (Teil ${kasten(t)} px, Knopf ${kasten(m.knopf)} px)`;
      }
      for (let i = 0; i < m.teile.length && !befund; i++) {
        for (let j = i + 1; j < m.teile.length && !befund; j++) {
          const a = m.teile[i], c = m.teile[j];
          const w = Math.min(a.r, c.r) - Math.max(a.l, c.l), h = Math.min(a.u, c.u) - Math.max(a.o, c.o);
          if (w > 0.5 && h > 0.5) befund = `${wo}: ${a.name} (${kasten(a)} px) und ${c.name} (${kasten(c)} px) ueberdecken sich auf ${px(w)} px`;
        }
      }
      await knopf.click({ timeout: 5000 }).catch(() => {});
      if (!(await offen('false'))) {
        await page.keyboard.press('Escape');
        if (!befund && !(await offen('false'))) befund = `${wo}: schliesst das Menue weder per Klick noch per Esc`;
      }
      if (befund) break;
      // Das Deck geht erst 200 ms nach dem Schliessen auf hidden; ein Klick
      // davor schliesst nur noch einmal und oeffnet nicht (closeDeck).
      if (!(await page.waitForFunction(() => document.getElementById('snavDeck')?.hidden === true, null, { timeout: 5000 }).then(() => true, () => false))) { befund = `${wo}: das Menue ist zu, sein Deck bleibt aber im Dokument sichtbar`; break; }
      menueBreiten++;
    }
  } finally {
    await page.setViewportSize(fenster);
  }
  return befund;
}

/* Grossbild (03.12.2026): ab 1921 px waechst die Wurzelschrift mit der
   Breite (Layout.astro), Masse stehen als calc(Nrem / 18) und wachsen mit.
   Anlass: Krisz, „kumpel hat zb 2k und bei ihm ist alles klein“; auf
   2560 px stand die Seite in 1080p-Groesse da. verify:skala prueft die
   Quelle; hier misst der Browser das Artefakt, je Fenster: die
   Wurzelschrift, die Kopfleiste und ihr Logo-Zeichen (Groesse im Attribut)
   wachsen im selben Verhaeltnis mit (ein px-Rest bliebe stehen), und die
   Seite laeuft nicht seitlich ueber. 1920 x 1080 ist der Bezug und bleibt
   bei 18 px. Selbstauskunft: grossFenster zaehlt die gemessenen Fenster.
   Vorgefuehrt rot (03.12.2026), gegen zwei aeltere Builds: vor dem Umbau
   „Grossbild 2560 x 1440: Wurzelschrift 18 px, erwartet 22.5 px“; mit
   Umbau, aber ohne die Regeln fuer Groessen im Attribut „Grossbild
   2560 x 1440: Logo-Zeichen 24 px breit, erwartet 30 px“. */
const GROSS_FENSTER = [
  // Breite, Hoehe, Wurzelschrift in px (Hoehe deckelt: 1,77vh)
  [1920, 1080, 18],
  [2560, 1440, 22.5],
  [3840, 2160, 31.5],
  [3440, 1440, 25.488],
];
async function probeGrossbild(page) {
  const fenster = page.viewportSize();
  const mass = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const leiste = document.querySelector('.snav');
    const zeichen = document.querySelector('.snav__brand svg');
    const d = document.documentElement;
    ok({
      wurzel: parseFloat(getComputedStyle(d).fontSize),
      leiste: leiste ? leiste.getBoundingClientRect().height : 0,
      zeichen: zeichen ? zeichen.getBoundingClientRect().width : 0,
      // body, nicht html: html und body schneiden mit overflow-x: clip, dort
      // steht immer die Fensterbreite (siehe [5] unten).
      ueber: Math.round(document.body.scrollWidth - window.innerWidth),
    });
  }))));
  let befund = null, bezug = null;
  try {
    for (const [breite, hoehe, soll] of GROSS_FENSTER) {
      const wo = `Grossbild ${breite} x ${hoehe}`;
      await page.setViewportSize({ width: breite, height: hoehe });
      const m = await mass();
      if (Math.abs(m.wurzel - soll) > 0.05) { befund = `${wo}: Wurzelschrift ${m.wurzel} px, erwartet ${soll} px (Layout.astro, Grossbild)`; break; }
      if (!m.leiste || !m.zeichen) { befund = `${wo}: Kopfleiste oder Logo-Zeichen nicht gefunden (.snav, .snav__brand svg)`; break; }
      if (m.ueber > 4) { befund = `${wo}: die Seite laeuft ${m.ueber} px seitlich ueber`; break; }
      if (!bezug) bezug = m;
      const s = soll / bezug.wurzel;
      const abw = (ist, ref) => Math.abs(ist / (ref * s) - 1);
      if (abw(m.leiste, bezug.leiste) > 0.015) { befund = `${wo}: Kopfleiste ${Math.round(m.leiste * 10) / 10} px hoch, erwartet ${Math.round(bezug.leiste * s * 10) / 10} px (x${s} von ${Math.round(bezug.leiste * 10) / 10} px bei 1920) — ein Mass in px waechst nicht mit`; break; }
      if (abw(m.zeichen, bezug.zeichen) > 0.02) { befund = `${wo}: Logo-Zeichen ${Math.round(m.zeichen * 10) / 10} px breit, erwartet ${Math.round(bezug.zeichen * s * 10) / 10} px — Groesse im Attribut ohne Regel in Layout.astro?`; break; }
      grossFenster++;
    }
  } finally {
    await page.setViewportSize(fenster);
  }
  return befund;
}

/* Der Hangar: der tiefe Link landet im Waffen-Tab mit offener Zeile und
   Markern aus der Bucht, Pfeil rechts wechselt das Schiff, der Vergleich
   oeffnet und Zurueck schliesst ihn, und "Zur Flotte" schreibt ohne Konto in
   diesen Browser. Lebende Marker brauchen WebGL; ohne (ein Browser ohne
   GPU) zeigt die Seite ihren Rueckfall, und genau dieser eine Teil entfaellt
   — ein fehlendes WebGL ist kein Fehler dieser Seite.
   Klicks und Wartezeiten mit langer Frist: das Laden von Halle und Modell
   blockiert den Hauptfaden (beim ersten Aufruf mit kaltem Cache laenger als
   5 s), eine Taste wartet so lange in der Schlange, und Playwright klickt
   erst auf ein ruhiges Bild.
   Danach die Wettlaeufe des Controllers, je auf einer frischen Seite:
   gehaltene Pfeiltaste, Pfeile im Feld fuer den Link, ein werfendes
   replaceState, die Adresse beim Tippen, ein Wechsel waehrend eines
   haengenden Abrufs, Wiederholen nach einer gescheiterten Bucht, zweimal
   Schliessen des Vergleichs und ein tiefer Link mit langsamer Bucht. Was
   haengen oder scheitern soll, haelt eine Route. */
async function probeHangar(page) {
  const KLICK = { timeout: 30000 };
  const warte = (fn, ms = 20000, arg = null) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);

  if (!(await warte(() => document.querySelector('[data-bay="panel"]')?.dataset.id === 'drak-cutlass-black')))
    return 'tiefer Link: die Bucht der Cutlass Black wurde nicht eingesetzt';
  const tief = await page.evaluate(() => ({
    tab: document.getElementById('hgx-tab-weapons')?.getAttribute('aria-selected'),
    zeilen: document.querySelectorAll('#hgx-tp-weapons .hgx-slot').length,
    offen: [...document.querySelectorAll('#hgx-tp-weapons .hgx-slot__btn[aria-expanded="true"]')].map((b) => b.closest('.hgx-slot').dataset.ports),
    marker: document.querySelectorAll('.hgx-marks[data-id="drak-cutlass-black"] .hgx-mk[data-tab="weapons"]').length,
  }));
  if (tief.tab !== 'true' || tief.zeilen < 1 || !tief.offen.some((p) => p.split(' ').includes('hardpoint_turret')))
    return `tiefer Link: Waffen-Tab ${tief.tab}, ${tief.zeilen} Zeilen, offen ${JSON.stringify(tief.offen)} statt hardpoint_turret`;
  if (tief.marker < 1) return 'tiefer Link: die Bucht bringt keine Waffen-Marker mit';

  if (!(await warte(() => document.querySelector('.hgx-marks')?.hasAttribute('data-live') || !document.getElementById('hg-fallback').hidden, 45000)))
    return 'Halle: nach 45 s weder lebende Marker noch der Rueckfall';
  // Erst nach der Einfahrt: in den ersten Bildern nach dem Aufsetzen ist das
  // Schiff noch unsichtbar, project() liefert null, und die Marker warten zu
  // Recht (gemessen: alle acht nach weniger als 700 ms sichtbar).
  if (await page.evaluate(() => document.getElementById('hg-fallback').hidden)) {
    const sichtbar = () => [...document.querySelectorAll('.hgx-mk[data-tab="weapons"]')]
      .some((el) => getComputedStyle(el).display !== 'none' && el.style.visibility !== 'hidden');
    if (!(await warte(sichtbar, 15000))) return 'Halle laeuft, aber nach 15 s ist kein Waffen-Marker sichtbar';
  }

  const vorher = await page.evaluate(() => document.querySelector('.hg-card[aria-current="true"]')?.dataset.id);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('ArrowRight');
  if (!(await warte(() => document.querySelector('.hg-card[aria-current="true"]')?.dataset.id !== 'drak-cutlass-black', 30000)))
    return `Pfeil rechts wechselte das Schiff nicht (${vorher})`;

  await page.goto(page.url().replace(/\?.*$/, '') + '?cmp=aegs-gladius,drak-cutlass-black', { waitUntil: 'domcontentloaded' });
  await page.locator('#hgx-cmp-open').click(KLICK);
  if (!(await warte(() => document.getElementById('hgx-cmp').open && location.search.includes('view=compare'), 30000)))
    return 'Vergleich: der Dialog oeffnete nicht';
  await page.goBack();
  if (!(await warte(() => !document.getElementById('hgx-cmp').open && !location.search.includes('view=compare'), 30000)))
    return 'Vergleich: Zurueck schloss den Dialog nicht';

  await page.evaluate(() => localStorage.removeItem('vb.fleet.v1'));
  const schiff = await page.evaluate(() => document.getElementById('hgx-fleet').dataset.fleetShip);
  await page.locator('#hgx-fleet').click(KLICK);
  const an = await page.evaluate(() => ({ p: document.getElementById('hgx-fleet').getAttribute('aria-pressed'), s: localStorage.getItem('vb.fleet.v1') }));
  if (an.p !== 'true' || !String(an.s).includes(`"${schiff}"`)) return `Flotte: Klick ergab aria-pressed ${an.p}, Ablage ${an.s}`;
  await page.locator('#hgx-fleet').click(KLICK);
  const aus = await page.evaluate(() => ({ p: document.getElementById('hgx-fleet').getAttribute('aria-pressed'), s: localStorage.getItem('vb.fleet.v1') }));
  if (aus.p !== 'false' || aus.s !== null) return `Flotte: zweiter Klick ergab aria-pressed ${aus.p}, Ablage ${aus.s}`;

  return probeHangarRennen(page, page.url().replace(/\?.*$/, ''), KLICK, warte);
}

async function probeHangarRennen(page, hangar, KLICK, warte) {
  const START = 'aegs-gladius';
  const jetzt = () => page.evaluate(() => document.querySelector('.hg-card[aria-current="true"]')?.dataset.id);
  const waehle = (id) => page.evaluate((id) => document.querySelector(`.hg-card[data-id="${id}"]`).click(), id);
  // Frisch auf dem Startschiff; liefert, ob der Viewer laeuft (sonst Rueckfall
  // ohne WebGL). Danach zweimal Leerlauf: die Halle laedt noch nach und blockiert
  // den Hauptfaden sekundenlang, und jeder Fall misst Zeitgeber von 150 ms.
  const frisch = async (q = '') => {
    await page.goto(hangar + (q ? `${q}&station=uebersicht&tafel=1` : '?station=uebersicht&tafel=1'), { waitUntil: 'domcontentloaded' });
    await warte(() => document.querySelector('.hgx-marks')?.hasAttribute('data-live') || !document.getElementById('hg-fallback').hidden, 45000);
    await page.evaluate(() => new Promise((ok) => requestIdleCallback(() => requestIdleCallback(ok, { timeout: 5000 }), { timeout: 5000 })));
    return page.evaluate(() => document.getElementById('hg-fallback').hidden);
  };
  const buchtPfad = (id) => new RegExp(`/hangar-bay/${id}\\.html$`);
  const gehalten = [];
  const halte = async (match, handler = () => {}) => { await page.route(match, handler); gehalten.push(match); };
  const gibFrei = async () => { for (const m of gehalten.splice(0)) await page.unroute(m); };

  let mitGl = await frisch();
  const reihe = await page.evaluate(() => [...document.getElementById('hg-strip').children].map((li) => li.dataset.id));
  const modelle = await page.evaluate(() => JSON.parse(document.getElementById('hg-stage').textContent).models);
  const modellPfade = (id) => new Set(modelle[id].slice(0, 2).filter(Boolean).map((u) => new URL(u, hangar).pathname));

  // Jeder Fall prueft fuer sich und meldet; die ersten vier teilen sich die erste Seite.
  const faelle = [
    ['gehaltene Pfeiltaste', async () => {
      await page.evaluate(() => document.activeElement?.blur());
      for (let i = 0; i < 3; i++) await page.keyboard.down('ArrowRight');
      await page.keyboard.up('ArrowRight');
      const naechstes = reihe[(reihe.indexOf(START) + 1) % reihe.length];
      if (!(await warte((s) => document.querySelector('.hg-card[aria-current="true"]')?.dataset.id !== s, 30000, START))) return 'kein Wechsel';
      await page.waitForTimeout(400);
      const ist = await jetzt();
      return ist === naechstes ? null : `${ist} statt ${naechstes}, eine Wiederholung wechselte weiter`;
    }],
    ['Pfeil im Feld fuer den Link', async () => {
      await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
        configurable: true, value: { writeText: () => Promise.reject(new Error('verweigert')) },
      }));
      await page.locator('#hgx-copy').click(KLICK);
      if (!(await warte(() => document.activeElement?.id === 'hgx-copyfield', 10000))) return 'ohne Zwischenablage kein Feld mit Fokus';
      const vor = await jetzt();
      await page.keyboard.press('ArrowLeft');
      await page.waitForTimeout(400);
      const nach = await jetzt();
      return nach === vor ? null : `das Schiff wechselte (${vor} -> ${nach}) statt des Cursors`;
    }],
    ['replaceState wirft', async () => {
      // WebKit wirft nach 100 replaceState in 10 s; die Seite folgt dem Klick trotzdem.
      await page.evaluate(() => {
        window.__rs = history.replaceState;
        history.replaceState = () => { throw new DOMException('Attempt to use history.replaceState() more than 100 times per 10 seconds', 'SecurityError'); };
      });
      await page.locator('#hgx-tab-systems').click(KLICK);
      const ist = await page.evaluate(() => ({
        tab: document.getElementById('hgx-tab-systems').getAttribute('aria-selected'),
        panel: document.getElementById('hgx-tp-systems')?.hidden === false,
      }));
      await page.evaluate(() => { history.replaceState = window.__rs; });
      return ist.tab === 'true' && ist.panel ? null : `Tab Systeme aria-selected ${ist.tab}, Panel sichtbar ${ist.panel}`;
    }],
    ['Adresse beim Tippen', async () => {
      await page.evaluate(() => {
        window.__rsN = 0;
        const echt = history.replaceState.bind(history);
        history.replaceState = (...a) => { window.__rsN++; return echt(...a); };
      });
      // Die Suche steht im Dock, und das ist zu, bis jemand es aufklappt.
      if (await page.evaluate(() => document.getElementById('main').dataset.dock === 'closed')) await page.locator('#hgx-docktog').click(KLICK);
      await page.locator('#hg-q').focus();
      await page.keyboard.type('cut', { delay: 60 });
      const beimTippen = await page.evaluate(() => window.__rsN);
      await page.waitForTimeout(900);
      const nach = await page.evaluate(() => ({ n: window.__rsN, q: new URLSearchParams(location.search).get('q') }));
      return beimTippen === 0 && nach.n === 1 && nach.q === 'cut' ? null
        : `${beimTippen} Adresswechsel beim Tippen, ${nach.n} nach der Pause, q=${nach.q} (erwartet 0, 1, cut)`;
    }],
    ['Wechsel waehrend eines haengenden Abrufs', async () => {
      // Beide Wahlen in einer Aufgabe: die Bucht des Startschiffs steht im Cache
      // und ist in Mikroaufgaben fertig, also immer vor dem 150-ms-Zeitgeber des
      // ueberholten Schiffs. Sein Modell scheitert sofort, meist vor den 180 ms.
      mitGl = await frisch();
      const fern = reihe[Math.floor(reihe.length / 2)];
      const fernModell = modellPfade(fern);
      const startModell = modellPfade(START);
      await halte(buchtPfad(fern));
      await halte((url) => fernModell.has(url.pathname));
      await halte((url) => startModell.has(url.pathname), (r) => r.abort());
      await page.evaluate(([f, s]) => {
        document.querySelector(`.hg-card[data-id="${f}"]`).click();
        document.querySelector(`.hg-card[data-id="${s}"]`).click();
      }, [fern, START]);
      await page.waitForTimeout(1200);
      const ist = await page.evaluate(() => ({
        busy: document.getElementById('hgx-panelhost').getAttribute('aria-busy'),
        gedimmt: document.querySelector('.hg-title').classList.contains('is-busy'),
        laden: !document.getElementById('hg-load').hidden,
        bucht: document.querySelector('[data-bay="panel"]').dataset.id,
      }));
      await gibFrei();
      const funde = [];
      if (ist.busy !== 'false' || ist.gedimmt || ist.bucht !== START) funde.push(`aria-busy ${ist.busy}, gedimmt ${ist.gedimmt}, Bucht ${ist.bucht}`);
      if (mitGl && ist.laden) funde.push('die Ladeanzeige des ueberholten Schiffs bleibt stehen');
      return funde.length ? `${fern} -> ${START}: ${funde.join('; ')}` : null;
    }],
    ['Wiederholen nach gescheiterter Bucht', async () => {
      // Nur show() bewegt den Balken: bleibt er stehen, lud das Modell nicht neu.
      // Vorher muss das erste show() fertig sein, und das zeigt nur sein 100 %:
      // Die Ladeanzeige erscheint erst nach 180 ms, die Bucht scheitert schneller
      // (gemessen 50 ms), und die Abfahrt im Aufzug allein dauert 1,9 s.
      mitGl = await frisch();
      const kaputt = reihe[Math.floor(reihe.length / 3)];
      await halte(buchtPfad(kaputt), (r) => r.fulfill({ status: 500, body: 'kaputt' }));
      await waehle(kaputt);
      if (!(await warte(() => !document.getElementById('hgx-bayerr').hidden, 15000))) return `Bucht ${kaputt} mit 500: keine Fehlermeldung`;
      await gibFrei();
      if (mitGl && !(await warte(() => document.querySelector('#hg-load i').style.getPropertyValue('--p') === '100%' || !document.getElementById('hgx-modelerr').hidden, 30000)))
        return `das Modell von ${kaputt} war nach 30 s nicht fertig`;
      await page.evaluate(() => document.querySelector('#hg-load i').style.setProperty('--p', '7%'));
      await page.locator('#hgx-bayretry').click(KLICK);
      if (!(await warte((k) => document.querySelector('[data-bay="panel"]')?.dataset.id === k && document.getElementById('hgx-bayerr').hidden, 15000, kaputt)))
        return `die Bucht von ${kaputt} kam nicht`;
      await page.waitForTimeout(1500);
      const balken = await page.evaluate(() => document.querySelector('#hg-load i').style.getPropertyValue('--p'));
      return !mitGl || balken === '7%' ? null : `das Modell von ${kaputt} lud neu (Balken ${balken}), es soll nur die Bucht kommen`;
    }],
    ['zweimal Schliessen des Vergleichs', async () => {
      const korb = '?cmp=aegs-gladius,drak-cutlass-black&station=uebersicht&tafel=1';
      await page.goto(hangar + korb, { waitUntil: 'domcontentloaded' });
      await page.locator('#hgx-cmp-open').click(KLICK);
      if (!(await warte(() => document.getElementById('hgx-cmp').open, 30000))) return 'der Vergleich oeffnete nicht';
      await page.evaluate(() => { const b = document.getElementById('hgx-cmp-close'); b.click(); b.click(); });
      await page.waitForTimeout(1500);
      const zu = await page.evaluate(() => ({ href: location.href, offen: document.getElementById('hgx-cmp')?.open ?? null }))
        .catch((e) => ({ href: `(Navigation: ${e.message.split('\n')[0]})`, offen: null }));
      return zu.href.endsWith(korb) && zu.offen === false ? null : `${zu.href} (Dialog offen ${zu.offen}) statt ${korb}`;
    }],
    ['Ansage nur nach eigenem Klick', async () => {
      // Ein anderer Tab nimmt ein Schiff in die Flotte: die Live-Region schweigt.
      await frisch();
      const vorher = await page.evaluate(() => document.getElementById('hgx-live').textContent);
      const anderer = await page.context().newPage();
      try {
        await anderer.goto(new URL(hangar).origin + '/robots.txt');
        await anderer.evaluate(() => localStorage.setItem('vb.fleet.v1', '{"ships":[{"id":"anvl-arrow","label":"Arrow"}]}'));
      } finally {
        await anderer.close();
      }
      if (!(await warte(() => document.querySelector('.hg-card[data-id="anvl-arrow"]')?.parentElement.classList.contains('is-fleet'), 10000)))
        return 'die Flotte aus dem anderen Tab kam nicht an';
      const still = await page.evaluate(() => document.getElementById('hgx-live').textContent);
      await page.locator('#hgx-fleet').click(KLICK);
      const nachKlick = await page.evaluate(() => ({
        live: document.getElementById('hgx-live').textContent,
        name: document.getElementById('hgx-fleet').dataset.fleetLabel,
      }));
      await page.evaluate(() => localStorage.removeItem('vb.fleet.v1'));
      if (still !== vorher) return `der Abgleich wurde angesagt: "${still}"`;
      return nachKlick.live.includes(nachKlick.name) ? null : `der eigene Klick wurde nicht angesagt: "${nachKlick.live}"`;
    }],
    ['tiefer Link mit langsamer Bucht', async () => {
      // Die Bucht kommt nach dem Modell; hp haelt, bis sie da ist.
      await halte(buchtPfad('anvl-arrow'), async (r) => { await new Promise((ok) => setTimeout(ok, 2500)); await r.continue(); });
      await page.goto(hangar + '?ship=anvl-arrow&tab=weapons&hp=hardpoint_weapon_wing_left&station=uebersicht&tafel=1', { waitUntil: 'domcontentloaded' });
      const kam = await warte(() => document.querySelector('[data-bay="panel"]')?.dataset.id === 'anvl-arrow', 30000);
      await gibFrei();
      if (!kam) return 'die Bucht der Arrow kam nicht';
      const ist = await page.evaluate(() => ({
        hp: new URLSearchParams(location.search).get('hp'),
        offen: [...document.querySelectorAll('#hgx-tp-weapons .hgx-slot__btn[aria-expanded="true"]')].map((b) => b.closest('.hgx-slot').dataset.ports),
      }));
      if (ist.hp !== 'hardpoint_weapon_wing_left' || !ist.offen.some((p) => p.split(' ').includes('hardpoint_weapon_wing_left')))
        return `hp=${ist.hp}, offen ${JSON.stringify(ist.offen)}`;
      if (mitGl && !(await warte(() => document.querySelector('.hgx-mk.is-sel[data-port="hardpoint_weapon_wing_left"]'), 15000)))
        return 'der Marker des Hardpoints ist nicht gewaehlt';
      return null;
    }],
  ];
  const funde = [];
  for (const [name, fall] of faelle) {
    const fund = await fall().catch((e) => e.message.split('\n')[0]);
    if (fund) funde.push(`${name}: ${fund}`);
    await gibFrei();
  }
  return funde.length ? funde.join(' | ') : null;
}

/* Die Werkstatt nach Kategorien wie im Spiel: je ein Tausch unter Waffen und
   unter Systeme, dann zeigt jeder Reiter nur seine Gruppen, zaehlt seine
   Tausche und benennt am Schiff nur seine getauschten Teile (#hgl-mods). */
async function probeWerkstatt(page) {
  const KLICK = { timeout: 15000 };
  const cats = page.locator('#hgl-cats');
  if (!(await cats.isVisible())) return 'Werkstatt: Reiterleiste #hgl-cats fehlt beim bewaffneten Startschiff';
  async function tausche(c) {
    await page.click(`#hgl-cats [data-cat="${c}"]`, KLICK);
    await page.click('#hgl-slots .hgl-grp:not([hidden]) .hgl-slot__btn', KLICK);
    await page.click('#hgl-slots .hgl-slot.is-open .hgl-opt[aria-pressed="false"]', KLICK);
  }
  // Die Waffe tauscht das Datenblatt der flachen Werkstatt: das i an einer
  // Zeile der Auswahl stellt es an die Stelle der Liste, „Zur Auswahl“ fuehrt
  // zurueck, sein Knopf baut ein. Platz und Streifen rechnet die Werkstatt
  // (verify:hangar [22] prueft sie am gebauten Skript); hier zaehlt, dass der
  // Weg im Browser traegt und kein rohes Wort auf dem Blatt steht.
  // Das Blatt oeffnet sich aus einer GEFILTERTEN Liste: nur so faellt auf,
  // wenn „Zur Auswahl“ das Suchwort oder die Zeile verliert. Das Suchwort
  // trifft mindestens zwei Zeilen, und geoeffnet wird NICHT die erste davon:
  // ein Rueckweg, der stets das erste sichtbare i ansteuert, bestuende sonst.
  // Unter den Paaren aus Zeile und Wort gewinnt das mit den wenigsten Treffern.
  const OFFEN = '#hgl-slots .hgl-slot.is-open';
  const I = `${OFFEN} li:has(.hgl-opt[aria-pressed="false"]) .hgl-info`;
  await page.click('#hgl-cats [data-cat="weapons"]', KLICK);
  await page.click('#hgl-slots .hgl-grp:not([hidden]) .hgl-slot__btn', KLICK);
  if (!(await page.locator(I).count())) return 'Werkstatt: die Zeilen der Auswahl tragen kein i zum Datenblatt (.hgl-info)';
  const wahl = await page.locator(`${OFFEN} .hgl-opts`).evaluate((ul) => {
    const zeilen = [...ul.children];
    const teil = (li) => li.querySelector('.hgl-opt')?.dataset.item ?? '';
    const trifft = (w) => zeilen.filter((li) => li.dataset.q.includes(w));
    let wahl = null;
    for (const li of zeilen) {
      if (!li.querySelector('.hgl-info') || li.querySelector('.hgl-opt')?.getAttribute('aria-pressed') !== 'false') continue;
      for (const w of new Set(li.dataset.q.split(/\s+/).filter((x) => x.length >= 3))) {
        const t = trifft(w);
        if (t.length < 2 || t.length >= zeilen.length || t[0] === li) continue;
        if (!wahl || t.length < wahl.treffer.length) wahl = { item: teil(li), suche: w, treffer: t.map(teil) };
      }
    }
    return { ...wahl, gefunden: !!wahl, alle: zeilen.length };
  });
  if (!wahl.gefunden) return `Werkstatt: keine der ${wahl.alle} Zeilen der Auswahl taugt fuer die Probe des Rueckwegs (gesucht: nicht eingebaut, mit einem Suchwort ab 3 Zeichen, das mindestens zwei und nicht alle Zeilen trifft und dessen erster Treffer eine andere Zeile ist)`;
  const IT = `${OFFEN} .hgl-info[data-info=${JSON.stringify(wahl.item)}]`;
  // sichtbar nennt die Zeilen, die zu sehen sind (SICHTBAR, oben: die eine
  // Bestimmung dieses Skripts, dieselbe wie beim Crafting-Planer), nicht die
  // ohne hidden-Attribut: eine Stilregel mit display kann [hidden] schlagen,
  // dann stuende die ganze Liste da, obwohl jede verborgene Zeile ihr
  // Attribut traegt. Verglichen werden die Teile, nicht ihre Zahl: zwei
  // falsche Zeilen sind auch zwei.
  const liste = () => mitSichtbar(page, (offen, da) => {
    const slot = document.querySelector(offen), a = document.activeElement;
    return {
      zeilen: slot?.querySelectorAll('.hgl-opt').length ?? 0,
      sichtbar: slot ? [...slot.querySelectorAll('.hgl-opts > li')].filter(da).map((li) => li.querySelector('.hgl-opt')?.dataset.item ?? '') : [],
      suche: slot?.querySelector('.hgl-q')?.value ?? null,
      fokus: a?.classList.contains('hgl-info') && da(a) ? a.dataset.info : null,
      blatt: !!document.querySelector('#hgl-slots .hgl-sheet'),
    };
  }, OFFEN);
  const gleich = (a, b) => a.length === b.length && a.every((x, k) => x === b[k]);
  const kurz = (a) => `${a.length} (${a.slice(0, 4).join(', ')}${a.length > 4 ? ', …' : ''})`;
  await page.fill(`${OFFEN} .hgl-q`, wahl.suche, KLICK);
  const gefiltert = await liste();
  if (!gleich(gefiltert.sichtbar, wahl.treffer)) return `Werkstatt: die Suche "${wahl.suche}" zeigt nicht genau ihre Treffer (sichtbar: ${kurz(gefiltert.sichtbar)}; erwartet: ${kurz(wahl.treffer)} von ${wahl.alle} Zeilen)`;
  await page.click(IT, KLICK);
  const blatt = await page.evaluate(() => {
    const s = document.querySelector('#hgl-slots .hgl-slot.is-open .hgl-sheet');
    if (!s) return null;
    const streifen = [...s.querySelectorAll('.hgl-strip')];
    return {
      streifen: streifen.length,
      gezeichnet: streifen.filter((li) => li.querySelectorAll('.hgl-strip__t .is-me').length === 1 && li.querySelector('.hgl-strip__t .is-dot')).length,
      text: s.textContent.replace(/\s+/g, ' ').trim(),
      satz: s.querySelector('.hgl-sheet__lead')?.textContent.trim() ?? '',
      bau: !!s.querySelector('.hgl-sheet__fit'),
      liste: !!document.querySelector('#hgl-slots .hgl-slot.is-open .hgl-opts'),
    };
  });
  if (!blatt) return 'Werkstatt: das i an einer Zeile der Auswahl oeffnet kein Datenblatt (.hgl-sheet)';
  if (blatt.liste) return 'Werkstatt: neben dem Datenblatt steht die Auswahlliste weiter';
  if (blatt.streifen < 3 || blatt.gezeichnet < 3) return `Werkstatt: Datenblatt mit ${blatt.streifen} Streifen, davon ${blatt.gezeichnet} mit Punkten der Klasse und dem eigenen Punkt (erwartet je >= 3 bei einer Bordwaffe)`;
  if (blatt.satz.length < 20) return `Werkstatt: dem Datenblatt fehlt der Satz der Einordnung ("${blatt.satz}")`;
  const roh = /\{\w+\}|\b(?:sheet|slot|sp|tot|unit|grp|lo)\.[a-z][\w.]*/.exec(blatt.text);
  if (roh) return `Werkstatt: auf dem Datenblatt steht ein rohes Wort ("${roh[0]}"): fehlt sein Schluessel in LAYOUT_MSG (LayoutWorkshop.astro)?`;
  if (!blatt.bau) return 'Werkstatt: dem Datenblatt eines nicht eingebauten Teils fehlt der Knopf zum Einbauen (.hgl-sheet__fit)';
  await page.click(`${OFFEN} .hgl-sheet__back`, KLICK);
  const zurueck = await liste();
  if (!zurueck.zeilen || zurueck.blatt) return 'Werkstatt: „Zur Auswahl“ fuehrt vom Datenblatt nicht zurueck in die Liste';
  if (zurueck.suche !== wahl.suche || !gleich(zurueck.sichtbar, wahl.treffer)) return `Werkstatt: „Zur Auswahl“ stellt das Suchwort der Liste nicht wieder her (Feld: "${zurueck.suche}", erwartet "${wahl.suche}"; sichtbar: ${kurz(zurueck.sichtbar)}; erwartet: ${kurz(wahl.treffer)})`;
  if (zurueck.fokus !== wahl.item) return `Werkstatt: nach „Zur Auswahl“ liegt der Fokus nicht auf dem i derselben Zeile (Fokus: ${zurueck.fokus ?? 'kein i einer sichtbaren Zeile'}, erwartet ${wahl.item}; erster Treffer der Suche: ${wahl.treffer[0]})`;
  await page.click(IT, KLICK);
  await page.click(`${OFFEN} .hgl-sheet__fit`, KLICK);
  const gebaut = await page.evaluate(() => {
    const neu = [...document.querySelectorAll('#hgl-slots .hgl-slot[data-changed]')];
    // Lage der Zeile des getauschten Slots (das prueft SICHTBAR nicht): im
    // Fenster der Liste unter den klebenden Reitern, am Telefon im Fenster
    // der Seite. Der echte Klick hat „Einbauen“ erst ins Bild gerollt.
    const r = neu[0]?.querySelector('.hgl-slot__btn')?.getBoundingClientRect();
    const host = document.getElementById('hgl-scroll'), cats = document.getElementById('hgl-cats');
    const rollt = !!host && host.scrollHeight > host.clientHeight, h = host?.getBoundingClientRect();
    const oben = rollt ? h.top + (cats && !cats.hidden ? cats.offsetHeight : 0) : (cats && !cats.hidden ? cats.getBoundingClientRect().bottom : 0);
    const unten = rollt ? h.bottom : innerHeight;
    return {
      offen: !!document.querySelector('#hgl-slots .hgl-slot.is-open'), neu: neu.length,
      zeile: r ? [Math.round(r.top), Math.round(r.bottom)] : null, fenster: [Math.round(oben), Math.round(unten)],
      imBlick: !!r && r.height > 0 && r.top >= oben - 1 && r.bottom <= unten + 1,
    };
  });
  if (gebaut.offen || gebaut.neu !== 1) return `Werkstatt: „Einbauen“ auf dem Datenblatt tauscht nicht (Slot offen: ${gebaut.offen}, getauschte Slots: ${gebaut.neu}, erwartet zu und 1)`;
  if (!gebaut.imBlick) return `Werkstatt: nach „Einbauen“ auf dem Datenblatt steht die Zeile des getauschten Slots nicht im sichtbaren Teil der Liste (Zeile ${gebaut.zeile?.join('–') ?? 'fehlt'} px, sichtbar ${gebaut.fenster.join('–')} px): man sieht nicht, was nun eingebaut ist`;
  await tausche('systems');
  for (const c of ['systems', 'weapons']) {
    await page.click(`#hgl-cats [data-cat="${c}"]`, KLICK);
    const st = await page.evaluate((c) => ({
      sel: document.querySelector(`#hgl-cats [data-cat="${c}"]`)?.getAttribute('aria-selected'),
      fremd: [...document.querySelectorAll('#hgl-slots .hgl-grp')].filter((s) => (s.dataset.cat === c) === s.hidden).length,
      n: ['weapons', 'systems'].map((k) => document.querySelector(`#hgl-cats [data-cat-n="${k}"]`)?.textContent).join('|'),
      mods: document.getElementById('hgl-mods')?.textContent ?? '',
    }), c);
    if (st.sel !== 'true') return `Werkstatt: Reiter ${c} nach Klick nicht gewaehlt`;
    if (st.fremd) return `Werkstatt: unter ${c} stehen ${st.fremd} Gruppe(n) falsch sichtbar oder verborgen`;
    if (st.n !== '1|1') return `Werkstatt: Reiterzaehler "${st.n}", erwartet "1|1"`;
    // Name und Leuchten nur fuer getauschte Waffen; Komponenten bleiben auch
    // getauscht schlichte Punkte ohne Namenszettel (Wunsch Krisz).
    const anderer = c === 'weapons' ? 'systems' : 'weapons';
    const namen = (st.mods.match(/::after/g) ?? []).length;
    if (!st.mods.includes(`[data-tab="${c}"]`)) return `Werkstatt: unter ${c} markiert das Schiff keinen Hardpoint`;
    if (c === 'weapons' && !namen) return 'Werkstatt: unter weapons traegt keine getauschte Waffe am Schiff ihren Namen';
    if (c === 'systems' && namen) return `Werkstatt: unter systems tragen ${namen} Komponente(n) am Schiff einen Namen`;
    if (c === 'systems' && st.mods.includes('box-shadow')) return 'Werkstatt: unter systems leuchtet eine getauschte Komponente am Schiff';
    if (st.mods.includes(`[data-tab="${anderer}"]`)) return `Werkstatt: unter ${c} markiert das Schiff auch ${anderer}`;
  }
  // Raketen bleiben wie Komponenten schlichte Punkte, auch getauscht (Wunsch
  // Krisz); der Port ist markiert, traegt aber weder Namen noch Leuchten.
  await page.click('#hgl-cats [data-cat="weapons"]', KLICK);
  const rakete = page.locator('#hgl-slots .hgl-slot[data-type="missile"] .hgl-slot__btn').first();
  if (!(await rakete.count())) return 'Werkstatt: das Startschiff hat keinen Raketenslot (Startschiff in catalog.ts gewechselt? dann hier eines mit Raketen waehlen)';
  await rakete.click(KLICK);
  await page.click('#hgl-slots .hgl-slot.is-open .hgl-opt[aria-pressed="false"]', KLICK);
  const rk = await page.evaluate(() => {
    const li = document.querySelector('#hgl-slots .hgl-slot[data-changed][data-type="missile"]');
    const port = li ? `hardpoint_${li.dataset.key.split('.')[0]}` : null;
    const mods = document.getElementById('hgl-mods')?.textContent ?? '';
    return { port, regel: port ? mods.split('\n').filter((r) => r.includes(`[data-port="${CSS.escape(port)}"]`)).join('\n') : '' };
  });
  if (!rk.port) return 'Werkstatt: die getauschte Rakete steht nicht als geaendert in der Liste';
  if (!rk.regel) return `Werkstatt: der Raketenport ${rk.port} ist am Schiff nicht markiert`;
  if (rk.regel.includes('::after') || rk.regel.includes('box-shadow')) return `Werkstatt: die getauschte Rakete an ${rk.port} leuchtet oder traegt am Schiff einen Namen`;
  // Lackierung, sofern das Startschiff welche hat: nur ihre Liste, keine
  // Marker am Schiff, Zaehler 1, und der Link traegt sie als viertes Feld.
  const lack = page.locator('#hgl-cats [data-cat="paint"]');
  if (await lack.isVisible()) {
    await lack.click(KLICK);
    await page.click('#hgl-slots .hgl-grp[data-cat="paint"] .hgl-paint[aria-pressed="false"]', KLICK);
    await page.waitForTimeout(500);
    const st = await page.evaluate(() => {
      const code = new URL(location.href).searchParams.get('layout') ?? '';
      let felder = 0;
      try { felder = JSON.parse(atob(code.replace(/-/g, '+').replace(/_/g, '/'))).length; } catch { felder = -1; }
      return {
        sichtbar: [...document.querySelectorAll('#hgl-slots .hgl-grp')].filter((s) => !s.hidden).map((s) => s.dataset.cat).join('|'),
        n: document.querySelector('#hgl-cats [data-cat-n="paint"]')?.textContent,
        mods: document.getElementById('hgl-mods')?.textContent ?? '',
        felder,
      };
    });
    if (st.sichtbar !== 'paint') return `Werkstatt: unter Lackierung stehen die Gruppen "${st.sichtbar}"`;
    if (st.n !== '1') return `Werkstatt: Reiterzaehler Lackierung "${st.n}", erwartet "1"`;
    if (st.mods) return 'Werkstatt: unter Lackierung markiert das Schiff Hardpoints';
    if (st.felder !== 4) return `Werkstatt: der Link traegt die Lackierung nicht (${st.felder} Felder statt 4)`;
  }
  return null;
}

/* ---------- Konto-Anzeige des Crafting-Planers ----------
   Text und Aktionen beider Anzeigen (Kopfleiste und Planer) muessen zu
   EINEM Zustand passen: „Anmelden" nur ohne Konto, „Erneut versuchen" nur
   nach einem Fehler. Jeder Zustand bekommt einen eigenen Kontext mit
   gefaelschter Sitzung und einem Supabase, das hier im Browser antwortet:
     local    keine Sitzung
     syncing  Sitzung, das Lesen haengt
     synced   Sitzung, das Lesen liefert eine leere Liste
     error    Sitzung, das Lesen scheitert (503)
   Bei 360 px (dort sass der Fehler) und 1280 px. Gefragt wird, was der
   Browser zeichnet, nicht das hidden-Attribut: das stand auch im Fehlerfall
   richtig (tests/e2e/crafting-sync.test.js sah ihn deshalb nie).
   Sitzungsschluessel und Supabase-Adresse kommen aus dem ausgelieferten
   account-lite.js: Vorschau und live sprechen mit verschiedenen Projekten. */
const SYNC_ZUSTAENDE = [
  { state: 'local', sitzung: false, lesen: 200, login: true, retry: false },
  { state: 'syncing', sitzung: true, lesen: 'haengt', login: false, retry: false },
  { state: 'synced', sitzung: true, lesen: 200, login: false, retry: false },
  { state: 'error', sitzung: true, lesen: 503, login: false, retry: true },
];
const SYNC_BREITEN = [360, 1280];

/* Terminal im Leitstand (assets/hangar-terminal.js, 13.11.2026): die Seiten
   der Website in einem Fenster der Hangarseite. Der Weg dorthin ist eine
   Kamerafahrt der 3D-Buehne, und die laeuft nicht in jeder Umgebung (ohne
   GPU steht der Rueckfall). Die Probe setzt das Fenster deshalb selbst auf,
   mit demselben Kasten und demselben Modul, die der Controller naehme, und
   prueft, was nur ein echter Browser gegen den echten Server zeigt:

     · der Server laesst die eigene Seite im Rahmen zu (frame-src,
       frame-ancestors und X-Frame-Options aus dist/_csp/, nginx/default.conf)
       — sonst bleibt das Fenster leer, und kein Tor, das dist/ als Text
       liest, sieht es;
     · die Seite steht im Fenster ohne ihre eigene Kopfzeile, die schlanken
       Datenseiten mit ihrem Pfad;
     · ein Bereich der Leiste wechselt die Seite, ohne der Hangarseite einen
       Eintrag im Verlauf zu geben (sonst fuehrte „Zurueck“ des Browsers durch
       jede Seite des Fensters statt aus dem Hangar), der Pfeil fuehrt zurueck;
     · „Suche“ oeffnet die Suche der Seite im Fenster, auf Datenseiten ueber
       deren eigenen Knopf;
     · ein Link zum Hangar laedt keine zweite Halle ins Fenster, einer nach
       draussen verlaesst es nicht;
     · (vierte Runde, 23.11.2026) eine neue Sitzung beginnt beim Ueberblick
       (#hgx-ts): der Knopf „Überblick“ ist aktiv, kein Bereich markiert, der
       Pfeil gesperrt, das Fenster darunter nicht bedienbar (inert), „In
       eigenem Tab öffnen“ zeigt auf die Startseite der Website. Strg+K setzt
       den Fokus in seine Suche, ein Treffer kommt auf den Schirm, ohne die
       Hangarseite zu verlassen, der Pfeil fuehrt zurueck zum Ueberblick.
       Eine Kachel oeffnet ihren Bereich; „Überblick“ legt ihn ueber eine
       Seite, und der Pfeil zeigt dieselbe Seite wieder, ohne sie neu zu
       laden. Nach dem Review von PR #407: Die Kachel der Seite, die unter
       dem Ueberblick liegt, gibt dem Pfeil den Weg zu ihm zurueck, und
       Kachel B, gleich danach Kachel A, laesst A vorn (B antwortet erst
       nach 1,5 s). Bei „weniger Bewegung“ steht die Ladelinie still.
     Vorgefuehrt rot (23.11.2026), je ein Eingriff in
     dist/assets/hangar-terminal.js, jeder in beiden Sprachen mit der
     Meldung, die ihn meint: place misst die Leiste nicht neu (angemeldet bei
     840 bis 1013 px Kasten 74 bis 175 px abgeschnitten, s. probeAnmeldung);
     vbSucheWeg nimmt keinen Treffer (im ersten Lauf nur „Aufruf
     fehlgeschlagen“, weil die Hangarseite ging; seither nennt die Probe den
     Weg); die Sitzung beginnt bei einer Seite; die Seite unter dem
     Ueberblick wird beim Zurueck neu geladen. Dazu nach dem Review: die
     Abkuerzung in go schreibt keinen Verlauf („der Pfeil bleibt
     gesperrt“), sie beendet keine Navigation, die unterwegs ist („nach 3 s
     steht /items.html … statt /topics/crafting.html“); die Ladelinie
     bei „weniger Bewegung“ mit der alten Gegenregel in beiden Hangarseiten
     („laeuft … weiter (animation-name hgxTermLauf)“).

   Alle Klicks kommen per Skript: der Kasten liegt hier nicht auf dem Schirm
   der Halle, sondern ueber Tafel und Werkstatt, und ein Zeigerklick traefe,
   was gerade darueber liegt. */
const TERM_PROBE_KASTEN = { l: 96, t: 110, r: 1176, b: 650 };
// Breiten des Monitors im Bild, an denen die Leiste angemeldet keinen Bereich abschneiden darf (23.11.2026: vom schmalsten Kasten 840 px bis 1324 px, dem Monitor bei 1600 x 900)
const TERM_LEISTE_BREITEN = [560, 700, 760, 1000, 1080, 1240, 1324];
// Kaesten, in denen die Items-Werkbank im Fenster steht (probeItemsImFenster): der der Probe
// (Seite 1184 x 546 px, drei Spalten) und der kleinste, den leitFit und termFrame ergeben (1024 x 600
// mit offener Schiffsauswahl: Bild 676 x 402, Seite 901 x 490 px, zwei Spalten mit Gruppenchips)
const TERM_ITEMS_KAESTEN = [TERM_PROBE_KASTEN, { l: 96, t: 110, r: 772, b: 512 }];

/* Die Items-Werkbank im Fenster des Terminals (Krisz 03.12.2026: „in der
   halle im control room, auf der items seite die seite an sich nicht
   scrollen kann nur die einzelne listen, und achte drauf dass nichts
   abgeschnitten ist“). Das Fenster ist fast nie 720 px hoch, die Grenze,
   ab der die Seite am Schreibtisch steht; vorher rollte sie dort als Ganzes
   (7.581 px bei 1454 x 681), und Leiste und Blatt endeten unter dem Rand.
   Je Kasten: die Seite ragt nicht unter das Fenster, Liste, Leiste und
   Blatt enden darin, die Liste rollt fuer sich, und Leiste und Blatt
   rollen fuer sich bis ganz unten, wo ihr Inhalt hoeher ist als sie (cubic,
   PR #522), Impressum und Datenschutz
   stehen sichtbar in der Fusszeile. Danach steht der Kasten der Probe
   wieder. */
async function probeItemsImFenster(page, warte, wo) {
  for (const kasten of TERM_ITEMS_KAESTEN) {
    await page.evaluate((k) => window.__term.place(k), kasten);
    if (!(await warte(() => {
      const d = document.getElementById('hgx-term-frame').contentDocument;
      return !!d?.querySelector('.wz-seite--fest #wz-gitter .wz-k:not(.wz-k--leer)');
    }, 30000))) return `${wo}: die Items-Werkbank im Fenster zeigt nach 30 s keine Karten`;
    // Die Werkbank misst nach dem neuen Kasten im naechsten Bild nach (resize, messen)
    await page.waitForTimeout(500);
    const m = await page.evaluate(() => {
      const f = document.getElementById('hgx-term-frame'), w = f.contentWindow, d = f.contentDocument, H = w.innerHeight;
      const unten = (s) => { const e = d.querySelector(s); const r = e?.getBoundingClientRect(); return r && r.height > 0 ? Math.round(r.bottom) : null; };
      const imBild = (s) => { const e = d.querySelector(s); const r = e?.getBoundingClientRect(); return !!r && r.height > 0 && r.top >= 0 && r.bottom <= H + 0.5 && w.getComputedStyle(e).visibility !== 'hidden'; };
      // Jeder sichtbare Kasten, dessen Inhalt hoeher ist als er selbst, muss fuer sich rollen
      // und bis ganz unten reichen (cubic, PR #522: Leiste und Blatt nicht nur die Liste);
      // passt der Inhalt hinein, verlangt die Probe keinen Ueberlauf
      const kaesten = { Liste: '#wz-gitter', Leiste: '.wz-rail', Blatt: '.wz-blatt__box' };
      const rollen = Object.entries(kaesten).map(([n, s]) => {
        const e = d.querySelector(s);
        if (!e || e.getBoundingClientRect().height <= 0) return null;
        const mehr = e.scrollHeight - e.clientHeight, oy = w.getComputedStyle(e).overflowY, vorher = e.scrollTop;
        e.scrollTop = e.scrollHeight;
        const reicht = e.scrollTop;
        e.scrollTop = vorher;
        return { n, mehr, oy, reicht, rollt: /^(auto|scroll)$/.test(oy) && mehr > 1 && reicht >= mehr - 1 };
      }).filter(Boolean);
      return {
        fenster: `${w.innerWidth} x ${H}`, H, ueber: d.documentElement.scrollHeight - H,
        unten: Object.entries(kaesten).map(([n, s]) => [n, unten(s)]).filter(([, b]) => b !== null),
        rollen,
        fehlt: [['Impressum', '/impressum.html'], ['Datenschutz', '/datenschutz.html']].filter(([, p]) => !imBild(`.wz-fuss a[href$="${p}"]`)).map(([n]) => n),
      };
    });
    const hier = `${wo}, Items-Werkbank im Fenster ${m.fenster} px`;
    if (m.ueber > 1) return `${hier}: die Seite ragt ${m.ueber} px unter das Fenster (sie rollt als Ganzes oder ist unten abgeschnitten) — im Leitstand sollen nur Liste, Leiste und Blatt rollen`;
    const raus = m.unten.filter(([, b]) => b > m.H + 1);
    if (raus.length) return `${hier}: ${raus.map(([n, b]) => `${n} endet bei ${b} px`).join(', ')}, unter dem Rand des Fensters — abgeschnitten`;
    if (!m.unten.some(([n]) => n === 'Liste')) return `${hier}: die Liste (#wz-gitter) ist nicht zu sehen`;
    const liste = m.rollen.find((r) => r.n === 'Liste');
    if (!liste?.rollt) return `${hier}: die Liste rollt nicht fuer sich (overflow-y ${liste?.oy ?? '?'}, ${liste?.mehr ?? '?'} px Ueberlauf, gerollt bis ${liste?.reicht ?? '?'} px) — die Karten unter dem Rand waeren unerreichbar`;
    const fest = m.rollen.filter((r) => r.mehr > 1 && !r.rollt);
    if (fest.length) return `${hier}: ${fest.map((r) => `${r.n}: ${r.mehr} px Inhalt unter dem Rand, aber ${/^(auto|scroll)$/.test(r.oy) ? `rollt nur bis ${r.reicht} px` : `rollt nicht fuer sich (overflow-y ${r.oy})`}`).join('; ')} — der Rest waere unerreichbar`;
    if (m.fehlt.length) return `${hier}: ${m.fehlt.join(' und ')} steht nicht sichtbar in der Fusszeile (.wz-fuss)`;
    itemsFenster++;
    itemsRollen += m.rollen.filter((r) => r.n !== 'Liste' && r.rollt).length;
  }
  await page.evaluate((k) => window.__term.place(k), TERM_PROBE_KASTEN);
  return null;
}

/* Anmeldung am Terminal (14.11.2026, Krisz: „son user anmeldung kurz loadin
   animation beim bildschirm also wenn man sich davor hockt, und dann soll
   dargestellt werden dass der echte user angemeldet wird“). Die Blende
   #hgx-term-login und der Platz in der Leiste #hgx-term-who haengen an
   Zeitgebern, am Konto der Seite (window.VBAccount) und an dessen Ereignis
   vb-account-session; kein Tor, das dist/ als Text liest, sieht, ob die
   Blende wieder aufgeht oder wessen Name dasteht. Die Probe laeuft im schon
   gestarteten Terminal (probeTerminal).
   Zweite Runde (14.11.2026, Krisz: „es geht aber besser alles“): Die Probe
   gibt dem Terminal dieselben Haken wie der Controller und verlangt:
     · die Blende zeichnet ihr Sperrbild mit leitFenster aus der Datei der
       Buehne auf ihre Leinwand (in den Pixeln des Schirms, mit Uhr, die
       Marke in Bernstein an ihrem Platz);
     · die Karte nennt die Fakten der Seite (Flotte, Schiff auf dem Feld,
       Halle beim Gast, Beitritt beim Konto), laesst aus dem Profil Bild und
       Farbe fallen, die nicht durchgehen duerfen;
     · der Monitor der Halle erfaehrt jede Sitzung (Haken wer): den Gast,
       das Konto mit geprueftem Zeichen und Farbe, den Gast nach dem
       Abmelden.
   Dritte Runde (15.11.2026, Krisz: „wenn kein konto angemeldet ist soll man
   da direkt registrieren können und gleich anmelden können“, „anmelde
   animation nur beim 1x mal pro session“):
     · ohne Konto bleibt das Sperrbild stehen und bietet drei Wege, die im
       Bild stehen (im Fenster zwei zu eins lagen sie schon unter dem Rand);
       ein Klick daneben nimmt es dem Gast nicht, „Als Gast weiter“ gibt die
       Seite frei, und die Sitzung merkt sich, dass er begruesst ist;
     · meldet sich jemand an oder ab, waehrend die Seite offen steht, faehrt
       die Blende erst zu (Schritt „zu“), statt in einem Bild ueber der Seite
       zu stehen; ein Konto gibt sie nach der Karte von selbst frei, ein Klick
       ueberspringt den Rest;
     · „Willkommen“ gilt dem Konto, das eben entstanden ist, jedem anderen
       „Willkommen zurück“.
   Die Probe schreibt jeden Schritt der Blende mit (window.__termSchritte).
   Vorgefuehrt rot (15.11.2026): 19 Eingriffe am gebauten Modul und am Stil
   der Hangarseite, jeder fuer sich gegen eine Kopie des Baus, jeder mit der
   Meldung, die ihn meint (dies und probeKontoImFenster). Zwei erst im
   zweiten Lauf: Ein Eingriff strich mit den Regeln der engen Karte das Ende
   eines Kommentars und damit den Stil der Wege, die so 1 px ueber der Linie
   der Eckwinkel blieben; und die Anmeldung in einer Spalte passt weiter ins
   Fenster (510 von 546 px), rot wird die Zusicherung erst mit der
   Mindesthoehe des Kopfs. Die Liste steht in der PR der dritten Runde.
   Dazu nach dem Review (probeKontoImFenster 3b): ohne das Schliessen der
   Blende im stillen Zweig von hinsetzen() bleibt die Karte stehen, wenn
   jemand waehrend ihr aufsteht und sich sofort wieder setzt. */
async function probeAnmeldung(page, warte) {
  const lies = () => page.evaluate(() => {
    const l = document.getElementById('hgx-term-login'), w = document.getElementById('hgx-term-who');
    if (!l || !w) return null;
    const av = l.querySelector('.hgx-term__av');
    const kasten = (el) => { const r = el?.getBoundingClientRect(); return r ? { o: r.top, u: r.bottom, h: r.height, b: r.width } : null; };
    const wahl = document.getElementById('hgx-term-lwahl');
    return {
      zu: l.hidden, schritt: l.dataset.step ?? '', name: document.getElementById('hgx-term-lname')?.textContent ?? '', sub: document.getElementById('hgx-term-lsub')?.textContent ?? '',
      bild: av?.querySelector('img')?.getAttribute('src') ?? '', farbe: av?.style.getPropertyValue('--av') ?? '', zeichen: av?.querySelector('span')?.textContent ?? '',
      wer: w.dataset.who ?? '', ziel: w.getAttribute('href'), text: w.querySelector('b')?.textContent ?? '', ansage: w.getAttribute('aria-label') ?? '',
      soll: { login: w.dataset.login, dash: w.dataset.dash, lLogin: w.dataset.lLogin, gast: l.dataset.lGast, hallo: l.dataset.lHallo, zurueck: l.dataset.lZurueck, flotte: l.dataset.fFlotte, schiffn: l.dataset.fSchiffn, feld: l.dataset.fFeld, halle: l.dataset.fHangar, seit: l.dataset.fSeit },
      // zweite Runde: Gruss, Faktenzeilen, das Sperrbild auf der Leinwand, und was die Buehne erfaehrt
      hallo: document.getElementById('hgx-term-lhallo')?.textContent ?? '',
      fakten: [...document.querySelectorAll('#hgx-term-lfakt li')].map((li) => [li.querySelector('span')?.textContent ?? '', li.querySelector('b')?.textContent ?? '']),
      grund: l.hasAttribute('data-bild'), leinwand: window.__termBild, gemeldet: window.__termWer.at(-1), meldungen: window.__termWer.length,
      breit: Math.round(l.getBoundingClientRect().width * Math.min(2, window.devicePixelRatio || 1)),
      // der Punkt der Marke im Bild (Mitte, LEIT_MARKE.y der Hoehe): Bernstein, wenn wirklich gezeichnet wurde
      punkt: (() => {
        const cv = document.getElementById('hgx-term-lbild'), b = window.__termBild;
        if (!cv || !b) return null;
        try { return [...cv.getContext('2d').getImageData(Math.round(cv.width / 2), Math.round(cv.height * b.marke), 1, 1).data]; } catch { return null; }
      })(),
      // dritte Runde: die drei Wege des Gasts, wie der Browser sie setzt, und was die Sitzung sich merkt
      blende: kasten(l), karte: kasten(document.getElementById('hgx-term-lid')),
      wege: [...(wahl?.querySelectorAll('[data-weg]') ?? [])].map((el) => {
        const cs = getComputedStyle(el), ws = getComputedStyle(wahl);
        return { weg: el.dataset.weg, art: el.tagName, ziel: el.getAttribute('href'), rahmen: el.getAttribute('target'), ...kasten(el), da: cs.display !== 'none' && ws.visibility !== 'hidden' && Number(ws.opacity) > 0.9 && ws.pointerEvents !== 'none' };
      }),
      an: (() => { try { return sessionStorage.getItem('hg-term-an'); } catch { return null; } })(),
      schritte: [...(window.__termSchritte ?? [])],
    };
  });
  const blendeZu = (ms) => warte(() => document.getElementById('hgx-term-login').hidden, ms);
  const beiSchritt = (schritt, ms) => warte((s) => { const l = document.getElementById('hgx-term-login'); return !l.hidden && l.dataset.step === s; }, ms, schritt);
  const neuZaehlen = () => page.evaluate(() => { window.__termSchritte.length = 0; });
  const daneben = () => page.evaluate(() => document.getElementById('hgx-term-login').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  const weg = (w) => page.evaluate((w) => document.querySelector(`#hgx-term-lwahl [data-weg="${w}"]`)?.click(), w);
  const melde = (konto) => page.evaluate((k) => {
    window.__termKonto ??= { echt: window.VBAccount };
    if (!k) window.VBAccount = window.__termKonto.echt;
    else {
      const sess = { user: { id: k.uid, created_at: k.seit }, access_token: 'probe' };
      window.VBAccount = { ...(window.__termKonto.echt ?? {}), peek: () => sess, session: () => Promise.resolve(sess), rest: () => Promise.resolve(new Response(JSON.stringify([k.zeile]), { status: 200, headers: { 'Content-Type': 'application/json' } })) };
    }
    window.dispatchEvent(new Event('vb-account-session'));
  }, konto);

  // 1 · der Gast vom Hinsetzen: das Sperrbild bleibt stehen und bietet drei Wege
  if (!(await beiSchritt('guest', 15000))) { const s0 = await lies(); return s0 ? `15 s nach dem Hinsetzen bietet die Blende dem Gast seine drei Wege nicht (zu ${s0.zu}, Schritt „${s0.schritt}“)` : '#hgx-term-login oder #hgx-term-who fehlt im Terminal'; }
  // die Wege blenden ein: gemessen wird, wenn sie stehen
  await warte(() => { const w = document.getElementById('hgx-term-lwahl'); return !!w && Number(getComputedStyle(w).opacity) > 0.9; }, 4000);
  let s = await lies();
  if (s.wer !== 'guest' || s.ziel !== s.soll.login || s.text !== s.soll.lLogin) return `ohne Konto nennt die Leiste „${s.text}“ (${s.wer || '—'}) mit Ziel ${s.ziel} — Soll: „${s.soll.lLogin}“ zur Anmeldung ${s.soll.login}`;
  // das Sperrbild: gezeichnet von leitFenster aus der Datei der Buehne, mit Uhr, die Marke in Bernstein an ihrem Platz
  const bernstein = (p) => !!p && p[0] > 200 && p[1] > 120 && p[1] < 200 && p[2] < 90;
  if (!s.grund || !s.leinwand) return 'die Blende hat ihr Sperrbild nicht gezeichnet (data-bild fehlt) — sie zeigte ein anderes Bild als der Monitor der Halle; liefert die Datei der Buehne leitFenster noch?';
  if (!/^\d\d:\d\d$/.test(s.leinwand.uhr) || !bernstein(s.punkt)) return `im Sperrbild der Blende fehlt die Uhr („${s.leinwand.uhr}“) oder die Marke steht nicht an ihrem Platz (Farbe dort ${JSON.stringify(s.punkt)}, Soll Bernstein)`;
  const gastKarte = [[s.soll.flotte, (s.soll.schiffn ?? '').replace('{n}', '3')], [s.soll.feld, 'Probe Schiff'], [s.soll.halle, 'Probe Halle']];
  if (s.name !== s.soll.gast || s.hallo || JSON.stringify(s.fakten) !== JSON.stringify(gastKarte)) return `die Karte des Gasts nennt „${s.name}“ (Gruss „${s.hallo}“) mit ${JSON.stringify(s.fakten)} — Soll: „${s.soll.gast}“ ohne Gruss mit ${JSON.stringify(gastKarte)}`;
  if (s.meldungen < 1 || s.gemeldet !== null) return `der Monitor der Halle erfaehrt nicht, dass ein Gast davor sitzt (gemeldet ${JSON.stringify(s.gemeldet)} nach ${s.meldungen} Meldungen)`;
  // die drei Wege: Anmelden und Konto erstellen als Links ins Fenster, „Als Gast weiter“ als Knopf, alle im Bild und unter der Karte
  const wege = s.wege.map((w) => `${w.art === 'A' ? 'a' : 'button'}:${w.weg}`).join(',');
  if (wege !== 'a:an,a:neu,button:gast') return `der Gast bekommt die Wege „${wege}“ — Soll: Anmelden und Konto erstellen als Links, „Als Gast weiter“ als Knopf`;
  if (s.wege[0].ziel !== s.soll.login || !/\/account\/register\.html$/.test(s.wege[1].ziel ?? '') || s.wege.slice(0, 2).some((w) => w.rahmen !== 'hgx-term-frame')) return `die Wege des Gasts fuehren nach ${s.wege[0].ziel} und ${s.wege[1].ziel} (Rahmen ${s.wege[0].rahmen}, ${s.wege[1].rahmen}) — Soll: Anmeldung ${s.soll.login} und Registrierung, beide ins Fenster des Terminals`;
  // unten begrenzt die Linie der Eckwinkel des Sperrbilds (leitFenster: 2,2 % der Breite ueber dem Rand)
  const winkel = s.blende.u - 0.022 * s.blende.b;
  const draussen = s.wege.find((w) => !w.da || w.h < 12 || w.u > winkel || w.o < s.karte.u - 1);
  if (draussen) return `der Weg „${draussen.weg}“ des Gasts steht nicht im Bild: ${Math.round(draussen.o)}..${Math.round(draussen.u)} px (zu sehen ${draussen.da}), die Karte endet bei ${Math.round(s.karte.u)}, die Eckwinkel des Sperrbilds stehen bei ${Math.round(winkel)}, die Blende endet bei ${Math.round(s.blende.u)} — im breiten Fenster (zwei zu eins) lagen die Wege schon unter den Winkeln`;
  if (s.an !== '-') return `nach der Begruessung des Gasts merkt sich die Sitzung „${s.an}“ statt „-“ (sessionStorage hg-term-an) — die Anmeldung kaeme bei jedem Hinsetzen wieder`;
  // ein Klick daneben nimmt dem Gast das Sperrbild nicht, „Als Gast weiter“ gibt die Seite frei
  await daneben();
  await page.waitForTimeout(900);
  s = await lies();
  if (s.zu || s.schritt !== 'guest') return `ein Klick neben die drei Wege nimmt dem Gast das Sperrbild (zu ${s.zu}, Schritt „${s.schritt}“) — die Wege waeren weg, bevor er einen waehlen kann`;
  await weg('gast');
  if (!(await blendeZu(2500))) return '„Als Gast weiter“ gibt die Seite nicht frei: Die Blende steht 2,5 s danach noch darueber';

  // 2 · jemand meldet sich an, waehrend die Seite offen steht: die Blende faehrt zu, nennt ihn und gibt die Seite von selbst frei
  const konto = { uid: 'probe-konto', seit: '2026-10-03T09:00:00Z', zeile: { display_name: 'Probe Pilot', handle: 'probe', avatar_url: 'javascript:void(0)', avatar_color: 'red', avatar_icon: 'P' } };
  await neuZaehlen();
  await melde(konto);
  if (!(await beiSchritt('user', 12000))) { s = await lies(); return `nach der Anmeldung (vb-account-session) nennt die Blende niemanden (zu ${s.zu}, Schritt „${s.schritt}“)`; }
  s = await lies();
  if (s.schritte[0] !== 'zu') return `nach der Anmeldung steht die Blende mit dem Schritt „${s.schritte[0]}“ ueber der offenen Seite (Folge ${s.schritte.join(' → ')}) — Soll: Sie faehrt erst zu (Schritt „zu“), statt in einem Bild da zu sein`;
  if (s.name !== 'Probe Pilot' || s.sub !== '@probe') return `die Blende nennt „${s.name}“ / „${s.sub}“ statt „Probe Pilot“ / „@probe“`;
  if (s.bild || s.farbe !== '#2dd4ff' || s.zeichen !== 'P') return `die Blende nimmt aus dem Profil, was nicht durchgehen darf: Bild „${s.bild}“, Farbe „${s.farbe}“, Zeichen „${s.zeichen}“ — Soll: kein Bild (nur https), #2dd4ff, „P“`;
  // die Karte: ein Konto, das es schon gab, wird zurueck begruesst; die Fakten der Seite, der Beitritt statt der Halle; das Bild in den Pixeln des Schirms
  if (s.hallo !== s.soll.zurueck) return `die Karte gruesst ein Konto vom Oktober mit „${s.hallo}“ statt „${s.soll.zurueck}“`;
  if (s.fakten.length !== 3 || s.fakten[0][0] !== s.soll.flotte || s.fakten[1].join('|') !== `${s.soll.feld}|Probe Schiff` || s.fakten[2][0] !== s.soll.seit || !s.fakten[2][1].includes('2026')) return `die Karte des Kontos zeigt ${JSON.stringify(s.fakten)} — Soll: Flotte, „Probe Schiff“ auf dem Feld und der Beitritt im Jahr 2026 („${s.soll.seit}“)`;
  if (!s.grund || Math.abs(s.leinwand.w - s.breit) > 2) return `das Sperrbild der Blende ist ${s.leinwand?.w} px breit, der Kasten steht ${s.breit} px breit im Bild: Es stuende unscharf oder gar nicht da (data-bild ${s.grund})`;
  if (!(await blendeZu(8000))) return 'die Blende schliesst sich nach der Anmeldung nicht';
  s = await lies();
  if (s.wer !== 'user' || s.ziel !== s.soll.dash || s.text !== 'Probe Pilot' || !s.ansage.includes('Probe Pilot') || s.ansage.includes('{name}')) return `angemeldet nennt die Leiste „${s.text}“ (${s.wer || '—'}, Ansage „${s.ansage}“) mit Ziel ${s.ziel} — Soll: der Name zum Konto ${s.soll.dash}`;
  if (s.gemeldet?.name !== 'Probe Pilot' || s.gemeldet.zeichen !== 'P' || s.gemeldet.farbe !== '#2dd4ff') return `der Monitor der Halle erfaehrt als Sitzung ${JSON.stringify(s.gemeldet)} statt „Probe Pilot“ mit Zeichen „P“ in #2dd4ff`;
  if (s.an !== 'probe-konto') return `nach der Begruessung des Kontos merkt sich die Sitzung „${s.an}“ statt „probe-konto“ (sessionStorage hg-term-an)`;
  // die Leiste schneidet angemeldet keinen Bereich ab, vom schmalsten Kasten
  // bis zum breiten (passeLeiste: Spielversion, Name, Wort „Überblick“ weichen)
  const abgeschnitten = await page.evaluate(async ({ kasten, breiten }) => {
    const box = document.getElementById('hgx-term'), nav = box.querySelector('.hgx-term__nav'), weg = [];
    for (const b of breiten) {
      window.__term.place({ l: kasten.l, t: kasten.t, r: kasten.l + b, b: kasten.t + Math.round(b / 2) });
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      if (nav.scrollWidth > nav.clientWidth + 1) weg.push(`${b} px (Kasten ${box.style.width}, Stufe ${box.dataset.leiste ?? '—'}): ${nav.scrollWidth - nav.clientWidth} px`);
    }
    window.__term.place(kasten);
    return weg;
  }, { kasten: TERM_PROBE_KASTEN, breiten: TERM_LEISTE_BREITEN });
  if (abgeschnitten.length) return `angemeldet („Probe Pilot“) schneidet die Leiste ihre letzten Bereiche ab: ${abgeschnitten.join('; ')} — Soll: Spielversion, Name und das Wort „Überblick“ weichen vorher (data-leiste)`;

  // 3 · abgemeldet: die Blende faehrt zu und bleibt beim Gast stehen, bis er einen Weg waehlt
  await neuZaehlen();
  await melde(null);
  if (!(await beiSchritt('guest', 12000))) { s = await lies(); return `nach dem Abmelden steht die Blende nicht mit den drei Wegen des Gasts da (zu ${s.zu}, Schritt „${s.schritt}“) — die Leiste nennte weiter das alte Konto`; }
  s = await lies();
  if (s.schritte[0] !== 'zu') return `nach dem Abmelden steht die Blende mit dem Schritt „${s.schritte[0]}“ ueber der offenen Seite (Folge ${s.schritte.join(' → ')}) — Soll: Sie faehrt erst zu`;
  if (s.wer !== 'guest' || s.ziel !== s.soll.login || s.bild) return `nach dem Abmelden fuehrt die Leiste nach ${s.ziel} („${s.text}“, ${s.wer}, Bild „${s.bild}“) statt zur Anmeldung ${s.soll.login}`;
  if (s.gemeldet !== null) return `nach dem Abmelden nennt der Monitor der Halle weiter ${JSON.stringify(s.gemeldet)}`;
  await weg('gast');
  if (!(await blendeZu(2500))) return 'nach dem Abmelden gibt „Als Gast weiter“ die Seite nicht frei';

  // 4 · ein Konto, das eben entstanden ist: „Willkommen“; ein Klick ueberspringt den Rest. Danach abgemeldet, wie die Probe begann
  await melde({ ...konto, uid: 'probe-neu', seit: new Date().toISOString() });
  if (!(await beiSchritt('user', 12000))) return 'beim Anmelden eines neuen Kontos nennt die Blende niemanden';
  s = await lies();
  if (s.hallo !== s.soll.hallo) return `die Karte gruesst ein Konto, das eben entstanden ist, mit „${s.hallo}“ statt „${s.soll.hallo}“`;
  await daneben();
  if (!(await blendeZu(1500))) return 'ein Klick auf die Blende ueberspringt die Begruessung eines Kontos nicht';
  await melde(null);
  if (!(await beiSchritt('guest', 12000))) return 'nach dem zweiten Abmelden steht die Blende nicht beim Gast';
  if (!(await warte(() => document.getElementById('hgx-term-who').dataset.who === 'guest', 4000))) return 'nach dem zweiten Abmelden nennt die Leiste weiter das Konto';
  await weg('gast');
  if (!(await blendeZu(2500))) return 'nach dem zweiten Abmelden bleibt die Blende ueber der Seite stehen';
  return null;
}

/* Konto im Fenster des Terminals (15.11.2026, Krisz: „konto seite direkt auf
   das bildschirm einbauen“). Laeuft am Ende von probeTerminal, wenn der Kasten
   schon einmal zu war, und verlangt:
     · beim zweiten Hinsetzen derselben Sitzung kommt die Anmeldung nicht
       wieder (sessionStorage hg-term-an, gelesen beim Start des Terminals:
       hier zaehlt das Gedaechtnis des Seitenaufrufs);
     · der Knopf des Kontos in der Leiste bringt die Anmeldeseite ins Fenster,
       nicht in einen eigenen Tab und nicht in den Verlauf der Hangarseite;
       sie steht ohne ihre Kopfzeile, und ihr Formular endet ueber dem
       Fensterrand (das Fenster ist breit, nicht hoch: zwei zu eins);
     · entsteht eine Sitzung, waehrend die Anmeldeseite offen steht, wartet
       die Begruessung, bis die Seite geht: Sie laege sonst ueber der Frage
       nach dem zweiten Faktor;
     · steht jemand waehrend der Karte auf und setzt sich sofort wieder,
       geht die Blende zu, statt ueber der Seite stehen zu bleiben;
     · „Konto erstellen“ vom Sperrbild des Gasts bringt die Registrierung
       ins Fenster, ebenfalls ohne Scrollen. */
async function probeKontoImFenster(page, warte, steht, start) {
  const stand = () => page.evaluate(() => {
    const l = document.getElementById('hgx-term-login'), w = document.getElementById('hgx-term-who');
    let d = null;
    try { d = document.getElementById('hgx-term-frame').contentDocument; } catch { /* fremder Ursprung */ }
    const v = d?.defaultView, u = (sel) => { const e = d?.querySelector(sel); return e ? Math.round(e.getBoundingClientRect().bottom) : null; };
    return {
      zu: l.hidden, schritt: l.dataset.step ?? '', schritte: [...(window.__termSchritte ?? [])],
      pfad: d?.location.pathname ?? null, hoehe: v?.innerHeight ?? 0, rollt: v ? Math.round(v.scrollY) : 0,
      kopf: !!d?.getElementById('topbar') && v.getComputedStyle(d.getElementById('topbar')).display !== 'none',
      karte: u('.acx-card'), knopf: u('#loBtn') ?? u('#rgBtn'), links: u('.acx-links'),
      aktiv: w.getAttribute('aria-current') === 'page', bereiche: document.querySelectorAll('#hgx-term a[data-term][aria-current="page"]').length,
      tab: window.__termTab, verlauf: history.length, text: w.querySelector('b')?.textContent ?? '',
    };
  });
  const blendeZu = (ms) => warte(() => document.getElementById('hgx-term-login').hidden, ms);
  const beiSchritt = (schritt, ms) => warte((s) => { const l = document.getElementById('hgx-term-login'); return !l.hidden && l.dataset.step === s; }, ms, schritt);
  const melde = (konto) => page.evaluate((k) => {
    window.__termKonto ??= { echt: window.VBAccount };
    if (!k) window.VBAccount = window.__termKonto.echt;
    else {
      const sess = { user: { id: k.uid, created_at: k.seit }, access_token: 'probe' };
      window.VBAccount = { ...(window.__termKonto.echt ?? {}), peek: () => sess, session: () => Promise.resolve(sess), rest: () => Promise.resolve(new Response(JSON.stringify([k.zeile]), { status: 200, headers: { 'Content-Type': 'application/json' } })) };
    }
    window.dispatchEvent(new Event('vb-account-session'));
  }, konto);
  const passt = (s, was) => (s.kopf ? `${was} steht im Fenster mit der Kopfzeile der Seite (#topbar)`
    : s.rollt !== 0 || [s.knopf, s.links, s.karte].some((u) => u === null || u > s.hoehe) ? `${was} passt nicht ins Fenster: Knopf bis ${s.knopf} px, Links bis ${s.links} px, Karte bis ${s.karte} px bei ${s.hoehe} px Hoehe (gerollt ${s.rollt} px) — auf dem Schirm der Halle muss das Formular ohne Scrollen dastehen`
    : null);

  // 1 · wieder hingesetzt: keine zweite Anmeldung in dieser Sitzung
  await page.evaluate((kasten) => { window.__termSchritte.length = 0; window.__termTab = null; window.__term.place(kasten); }, TERM_PROBE_KASTEN);
  if (!(await steht(start.home))) return `nach dem zweiten Hinsetzen steht ${start.home} nicht mehr im Fenster (dort steht ${(await stand()).pfad})`;
  await page.waitForTimeout(900);
  let s = await stand();
  if (!s.zu || s.schritte.length) return `beim zweiten Hinsetzen derselben Sitzung kommt die Anmeldung wieder (Schritte ${s.schritte.join(' → ') || '—'}, zu ${s.zu}) — Soll: einmal je Sitzung, danach gleich die Seite`;
  const verlauf = s.verlauf;

  // 2 · der Knopf des Kontos: die Anmeldung im Fenster
  const anmelden = new URL(await page.evaluate(() => document.getElementById('hgx-term-who').href)).pathname;
  await page.evaluate(() => document.getElementById('hgx-term-who').click());
  if (!(await steht(anmelden))) { s = await stand(); return `der Knopf des Kontos brachte ${anmelden} nicht ins Fenster (dort steht ${s.pfad}, eigener Tab ${JSON.stringify(s.tab)}) — Soll: Kontoseiten laufen im Bildschirm`; }
  s = await stand();
  if (s.tab) return `der Knopf des Kontos oeffnete ausserdem einen eigenen Tab (${JSON.stringify(s.tab)})`;
  if (s.verlauf !== verlauf) return `die Anmeldung im Fenster schrieb in den Verlauf der Hangarseite (${verlauf} → ${s.verlauf} Eintraege)`;
  if (!s.aktiv || s.bereiche) return `auf der Anmeldeseite ist in der Leiste nicht der Knopf des Kontos der aktive Bereich (Konto ${s.aktiv}, markierte Bereiche ${s.bereiche})`;
  let f = passt(s, 'die Anmeldeseite');
  if (f) return f;

  // 3 · eine Sitzung entsteht, waehrend die Anmeldeseite offen steht: die Begruessung wartet, bis die Seite geht
  const konto = { uid: 'probe-konto', seit: '2026-10-03T09:00:00Z', zeile: { display_name: 'Probe Pilot', handle: 'probe', avatar_icon: 'P' } };
  await melde(konto);
  await page.waitForTimeout(1200);
  s = await stand();
  if (!s.zu || s.schritte.length) return `die Begruessung legt sich ueber die Anmeldeseite, sobald die Sitzung im Speicher steht (Schritte ${s.schritte.join(' → ')}) — Soll: Sie wartet, bis die Seite weitergeht; darunter fragt die Seite noch nach dem zweiten Faktor`;
  await page.evaluate((h) => document.querySelector(`#hgx-term a[data-term="${h}"]`).click(), await page.evaluate(() => document.getElementById('hgx-term').dataset.home));
  if (!(await beiSchritt('user', 12000))) { s = await stand(); return `nachdem die Anmeldeseite gegangen ist, begruesst die Blende das Konto nicht (zu ${s.zu}, Schritt „${s.schritt}“, Folge ${s.schritte.join(' → ') || '—'})`; }
  if (!(await blendeZu(8000))) return 'nach der Begruessung aus dem Fenster schliesst sich die Blende nicht';
  s = await stand();
  if (s.text !== 'Probe Pilot') return `nach der Anmeldung im Fenster nennt die Leiste „${s.text}“ statt „Probe Pilot“`;

  // 3b · ein anderes Konto meldet sich an; waehrend seine Karte steht, steht
  // jemand auf und setzt sich in derselben Drittelsekunde wieder (der Kasten
  // verliert und findet sein Rechteck, etwa beim Ziehen am Fensterrand):
  // place(null) nimmt der Blende ihren Abschluss, das Wiedersetzen nimmt
  // loginOff die Frist. Die Sitzung ist begruesst, also kommt keine zweite
  // Anmeldung, und die Blende darf nicht ueber der Seite stehen bleiben.
  await melde({ uid: 'probe-zwei', seit: '2026-10-03T09:00:00Z', zeile: { display_name: 'Zweiter Pilot', handle: 'zwei', avatar_icon: 'Z' } });
  if (!(await beiSchritt('user', 12000))) { s = await stand(); return `ein anderes Konto meldet sich an, und die Blende begruesst es nicht (zu ${s.zu}, Schritt „${s.schritt}“, Folge ${s.schritte.join(' → ') || '—'})`; }
  await page.evaluate((kasten) => { window.__term.place(null); window.__term.place(kasten); }, TERM_PROBE_KASTEN);
  await page.waitForTimeout(1200);
  s = await stand();
  if (!s.zu) return `wer waehrend der Karte aufsteht und sich sofort wieder setzt, behaelt die Blende ueber der Seite (Schritt „${s.schritt}“, 1,2 s danach) — Soll: Die Sitzung ist begruesst, die Blende geht zu`;
  if (s.text !== 'Zweiter Pilot') return `nach dem Wiedersetzen nennt die Leiste „${s.text}“ statt „Zweiter Pilot“`;

  // 4 · abgemeldet, dann „Konto erstellen“: die Registrierung im Fenster
  await melde(null);
  if (!(await beiSchritt('guest', 12000))) return 'nach dem Abmelden steht die Blende nicht beim Gast';
  const neu = new URL(await page.evaluate(() => document.querySelector('#hgx-term-lwahl [data-weg="neu"]').href)).pathname;
  await page.evaluate(() => document.querySelector('#hgx-term-lwahl [data-weg="neu"]').click());
  if (!(await blendeZu(2500))) return '„Konto erstellen“ gibt die Seite nicht frei: Die Blende steht 2,5 s danach noch ueber der Registrierung';
  if (!(await steht(neu))) return `„Konto erstellen“ brachte ${neu} nicht ins Fenster (dort steht ${(await stand()).pfad})`;
  s = await stand();
  if (s.tab) return `„Konto erstellen“ oeffnete einen eigenen Tab (${JSON.stringify(s.tab)})`;
  f = passt(s, 'die Registrierung');
  if (f) return f;

  // 5 · zu, und nichts bleibt in der Sitzung der Probe zurueck
  await page.evaluate(() => window.__term.place(null));
  if (!(await warte(() => document.getElementById('hgx-term').hidden, 5000))) return 'place(null) nimmt den Kasten nach den Kontoseiten nicht aus dem Layout';
  await page.evaluate(() => { try { sessionStorage.removeItem('hg-term'); sessionStorage.removeItem('hg-term-an'); } catch { /* ohne Speicher bleibt nichts zurueck */ } });
  return null;
}

async function probeTerminal(page) {
  const wo = 'Terminal';
  const warte = (fn, ms = 30000, arg = null) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
  const start = await page.evaluate(async (kasten) => {
    const box = document.getElementById('hgx-term');
    if (!box) return { fehlt: '#hgx-term' };
    const home = box.querySelector(`a[data-term="${box.dataset.home}"]`);
    if (!home) return { fehlt: `der Bereich „${box.dataset.home}“ aus data-home` };
    // ohne Gedaechtnis der Sitzung: die letzte Seite und wer hier schon begruesst wurde
    try { sessionStorage.removeItem('hg-term'); sessionStorage.removeItem('hg-term-an'); } catch { /* ohne Speicher gilt die Startseite */ }
    window.__termShip = null;
    window.__termTab = null;
    window.open = (...a) => { window.__termTab = a; return null; };
    const m = await import(box.dataset.js);
    // Haken wie im Controller (assets/hangar-overview.js): das Sperrbild aus
    // der Datei der Buehne, die Fakten der Karte, und wer angemeldet ist
    const buehne = await import(JSON.parse(document.getElementById('hg-stage').textContent).viewer).catch(() => null);
    window.__termWer = [];
    window.__termBild = null;
    // jeder Schritt der Blende, in seiner Folge (probeAnmeldung)
    window.__termSchritte = [];
    const blende = document.getElementById('hgx-term-login');
    if (blende) new MutationObserver(() => { const jetzt = blende.hidden ? '(zu)' : blende.dataset.step ?? ''; if (window.__termSchritte.at(-1) !== jetzt) window.__termSchritte.push(jetzt); }).observe(blende, { attributes: true, attributeFilter: ['data-step', 'hidden'] });
    window.__term = m.initTerminal(box, {
      ship: (id) => { window.__termShip = id ?? '(ohne)'; },
      bild: (cv, o) => {
        if (typeof buehne?.leitFenster !== 'function') return false;
        buehne.leitFenster(cv.getContext('2d'), 0, 0, cv.width, cv.height, o);
        window.__termBild = { w: cv.width, h: cv.height, uhr: o?.uhr ?? '', marke: buehne.LEIT_MARKE?.y ?? 0 };
        return true;
      },
      fakten: () => ({ flotte: 3, schiff: 'Probe Schiff', halle: 'Probe Halle' }),
      wer: (id) => { window.__termWer.push(id); },
    });
    window.__term.place(kasten);
    return {
      home: new URL(home.href).pathname,
      bereiche: Object.fromEntries([...box.querySelectorAll('a[data-term]')].map((a) => [a.dataset.term, new URL(a.href).pathname])),
      kacheln: Object.fromEntries([...box.querySelectorAll('#hgx-ts a[data-term-zu]')].map((a) => [a.dataset.termZu, new URL(a.href).pathname])),
      verlauf: history.length,
      hangar: location.pathname,
    };
  }, TERM_PROBE_KASTEN);
  if (start.fehlt) return `${wo}: ${start.fehlt} fehlt auf der Hangarseite`;

  const stand = () => page.evaluate(() => {
    const box = document.getElementById('hgx-term'), f = document.getElementById('hgx-term-frame');
    let d = null;
    try { d = f.contentDocument; } catch { /* fremder Ursprung: die Fehlerseite des Browsers */ }
    const zeigt = (el) => !!el && getComputedStyle(el).display !== 'none';
    const r = box.getBoundingClientRect(), b = box.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
    const scs = d?.getElementById('scs');
    return {
      bereit: box.classList.contains('is-ready'), zu: box.hidden,
      pfad: d ? d.location.pathname : null,
      kleid: !!d?.documentElement.hasAttribute('data-vb-terminal'),
      kopf: d ? zeigt(d.getElementById('topbar')) : null,
      daten: d?.querySelector('.dp-bar')
        ? { start: zeigt(d.querySelector('.dp-bar>.dp-home')), knopf: zeigt(d.querySelector('.dp-bar>.dp-search')), sprache: zeigt(d.querySelector('.dp-bar>.dp-lang')), pfad: zeigt(d.querySelector('.dp-bar>.dp-crumbs')) }
        : null,
      suche: !!scs && !scs.hidden && zeigt(scs),
      marke: [...box.querySelectorAll('a[data-term][aria-current="page"]')].map((a) => a.dataset.term).join(' '),
      zurueck: !document.getElementById('hgx-term-back').disabled,
      eigen: (() => { try { return new URL(document.getElementById('hgx-term-ext').href).pathname; } catch { return null; } })(),
      kasten: [r.left - b.left, r.top - b.top, r.right - b.left, r.bottom - b.top].map(Math.round),
      text: document.getElementById('hgx-term-load')?.textContent.trim() ?? '',
      verlauf: history.length, schiff: window.__termShip, tab: window.__termTab,
      rahmenCsp: (window.__cspVerstoesse ?? []).filter((v) => /frame/.test(v)),
      // der Ueberblick (vierte Runde): was vorn steht, ob er zu sehen ist, ob das Fenster darunter ruht
      zeigt: box.dataset.zeigt ?? '', ueb: (() => { const t = document.getElementById('hgx-ts'); return !!t && getComputedStyle(t).visibility === 'visible'; })(),
      start: document.getElementById('hgx-term-start')?.getAttribute('aria-current') === 'page',
      inert: !!f.inert, site: document.getElementById('hgx-ts')?.dataset.site ?? null, hier: location.pathname,
    };
  });
  const steht = (pfad, ms = 45000) => warte((p) => {
    const box = document.getElementById('hgx-term');
    let d = null;
    try { d = document.getElementById('hgx-term-frame').contentDocument; } catch { /* s. o. */ }
    return !!d && d.location.pathname === p && d.readyState !== 'loading' && box.classList.contains('is-ready') && d.documentElement.hasAttribute('data-vb-terminal');
  }, ms, pfad);
  const klick = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
  const imFenster = (href) => page.evaluate((h) => {
    const d = document.getElementById('hgx-term-frame').contentDocument;
    const a = d.createElement('a');
    a.href = h;
    a.textContent = 'Probe';
    d.body.append(a);
    a.click();
    a.remove();
  }, href);

  const homeKey = Object.keys(start.bereiche).find((k) => start.bereiche[k] === start.home);
  // vorn steht, was data-zeigt sagt, und der Ueberblick ist zu sehen oder fertig ausgeblendet (er geht in --dur-fast)
  const vorn = (was, ms) => warte((w) => { const b = document.getElementById('hgx-term'), t = document.getElementById('hgx-ts'); return b.dataset.zeigt === w && !!t && getComputedStyle(t).visibility === (w === 'start' ? 'visible' : 'hidden'); }, ms, was);

  // 1 · eine neue Sitzung beginnt beim Ueberblick
  if (!(await vorn('start', 15000))) {
    const s = await stand();
    return `${wo}: nach dem Start steht der Ueberblick (#hgx-ts) nicht vorn (data-zeigt „${s.zeigt}“, zu sehen ${s.ueb}, im Fenster ${s.pfad}) — eine neue Sitzung beginnt bei ihm`;
  }
  let s = await stand();
  if (s.zu) return `${wo}: der Kasten ist nach place() noch verborgen`;
  if (!s.start || s.marke) return `${wo}: vor dem Ueberblick ist ${s.marke ? `„${s.marke}“` : 'kein Knopf'} markiert${s.start ? ' neben „Überblick“' : ''} — Soll: nur „Überblick“`;
  if (s.zurueck) return `${wo}: der Zurueck-Pfeil ist auf dem Ueberblick einer neuen Sitzung bedienbar`;
  if (!s.inert) return `${wo}: das Fenster unter dem Ueberblick ist bedienbar (inert fehlt) — Tab und Vorleser liefen in eine Seite, die nicht zu sehen ist`;
  if (!s.site || s.eigen !== new URL(s.site, 'https://x.test').pathname) return `${wo}: „In eigenem Tab öffnen“ zeigt vor dem Ueberblick auf ${s.eigen} statt auf die Startseite der Website (${s.site})`;
  if (!homeKey || start.kacheln[homeKey] !== start.home) return `${wo}: der Ueberblick hat keine Kachel fuer den Startbereich „${homeKey}“ (${JSON.stringify(start.kacheln)})`;
  const soll = [TERM_PROBE_KASTEN.l, TERM_PROBE_KASTEN.t, TERM_PROBE_KASTEN.r, TERM_PROBE_KASTEN.b];
  if (s.kasten.some((v, i) => Math.abs(v - soll[i]) > 2)) return `${wo}: der Kasten liegt bei ${s.kasten.join(', ')} statt auf dem genannten Rechteck ${soll.join(', ')}`;

  // 1b · die Anmeldung: wer vor dem Terminal sitzt
  const anmeldung = await probeAnmeldung(page, warte);
  if (anmeldung) return `${wo}, Anmeldung: ${anmeldung}`;

  // 1c · die Suche des Ueberblicks: Strg+K setzt den Fokus in ihr Feld, ein
  // Treffer kommt auf den Schirm (window.vbSucheWeg), die Hangarseite bleibt
  await page.evaluate(() => { document.activeElement?.blur?.(); });
  await page.keyboard.press('Control+k');
  if (!(await warte(() => document.activeElement?.id === 'hs-in', 3000))) return `${wo}: Strg+K vor dem Ueberblick setzt den Fokus nicht in dessen Suchfeld (Fokus auf ${await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName)}) — oeffnete die Suche der Hangarseite?`;
  await page.keyboard.type('gladius');
  if (!(await warte(() => !!document.querySelector('#hs-list .scs__hit'), 20000))) return `${wo}: die Suche des Ueberblicks findet zu „gladius“ nach 20 s nichts`;
  await klick('#hs-list .scs__hit');
  if (!(await warte(() => {
    const b = document.getElementById('hgx-term');
    let d = null;
    try { d = document.getElementById('hgx-term-frame').contentDocument; } catch { /* s. o. */ }
    return b.dataset.zeigt === 'seite' && b.classList.contains('is-ready') && !!d && d.location.href !== 'about:blank' && d.readyState !== 'loading' && d.documentElement.hasAttribute('data-vb-terminal');
  }, 45000))) {
    // ohne vbSucheWeg ginge der Treffer wie auf jeder Seite: die Halle verlassen
    const jetzt = new URL(page.url()).pathname;
    if (jetzt !== start.hangar) return `${wo}: ein Treffer der Suche im Ueberblick verliess die Hangarseite (jetzt ${jetzt}) — nimmt window.vbSucheWeg ihn nicht mehr auf den Schirm?`;
    s = await stand();
    return `${wo}: der erste Treffer der Suche im Ueberblick kam nicht auf den Schirm (vorn „${s.zeigt}“, im Fenster ${s.pfad}, Hangarseite ${s.hier}, Schiff ${s.schiff})`;
  }
  s = await stand();
  if (s.hier !== start.hangar || s.verlauf !== start.verlauf) return `${wo}: ein Treffer der Suche im Ueberblick verliess die Hangarseite oder schrieb in ihren Verlauf (${s.hier}, ${start.verlauf} → ${s.verlauf} Eintraege)`;
  if (!s.zurueck || s.start || s.inert) return `${wo}: nach dem Treffer ist der Pfeil ${s.zurueck ? 'frei' : 'gesperrt'}, „Überblick“ ${s.start ? 'noch markiert' : 'frei'}, das Fenster ${s.inert ? 'inert' : 'bedienbar'} — Soll: Pfeil frei, Fenster bedienbar`;
  await klick('#hgx-term-back');
  if (!(await vorn('start', 5000))) return `${wo}: der Pfeil fuehrt vom Treffer nicht zurueck zum Ueberblick (vorn „${(await stand()).zeigt}“)`;
  s = await stand();
  if (s.zurueck || !s.start) return `${wo}: zurueck auf dem Ueberblick ist der Pfeil ${s.zurueck ? 'noch frei' : 'gesperrt'} und „Überblick“ ${s.start ? 'markiert' : 'nicht markiert'}`;

  // 1d · eine Kachel des Ueberblicks oeffnet ihren Bereich auf dem Schirm
  await klick(`#hgx-ts a[data-term-zu="${homeKey}"]`);
  if (!(await steht(start.home)) || !(await vorn('seite', 5000))) {
    const s = await stand();
    return `${wo}: die Kachel „${homeKey}“ des Ueberblicks brachte ${start.home} nicht auf den Schirm (vorn „${s.zeigt}“, Pfad ${s.pfad}, bereit ${s.bereit}, Meldung „${s.text}“${s.rahmenCsp.length ? `, CSP ${s.rahmenCsp.join(', ')}` : ''}) — laesst der Server die eigene Seite im Rahmen zu (dist/_csp/, X-Frame-Options)?`;
  }
  s = await stand();
  if (s.kopf) return `${wo}: die Kopfzeile der Seite (#topbar) steht im Fenster unter der Leiste des Terminals`;
  if (s.marke !== homeKey || s.start) return `${wo}: nach der Kachel ist „${s.marke}“${s.start ? ' und „Überblick“' : ''} markiert statt „${homeKey}“`;
  if (!s.zurueck) return `${wo}: nach der Kachel bleibt der Zurueck-Pfeil gesperrt — darunter liegt der Ueberblick`;
  if (s.inert || s.ueb) return `${wo}: nach der Kachel ist das Fenster ${s.inert ? 'nicht bedienbar (inert)' : 'bedienbar'}, der Ueberblick ${s.ueb ? 'noch zu sehen' : 'weg'}`;
  if (s.verlauf !== start.verlauf) return `${wo}: die Kachel schrieb in den Verlauf der Hangarseite (${start.verlauf} → ${s.verlauf} Eintraege)`;

  // 2 · Bereich wechseln, ohne Eintrag im Verlauf. Seit dem 26.11.2026 ist
  // /items.html die Items-Werkbank, eine Seite mit voller Navigation: Ihre
  // Kopfzeile (#topbar) bleibt im Fenster verborgen wie die des Startbereichs.
  if (!start.bereiche.items) return `${wo}: die Leiste nennt den Bereich „items“ nicht mehr — die Probe braucht ihn`;
  await klick('#hgx-term a[data-term="items"]');
  if (!(await steht(start.bereiche.items))) return `${wo}: „Items“ in der Leiste brachte ${start.bereiche.items} nicht ins Fenster (dort steht ${(await stand()).pfad})`;
  s = await stand();
  if (s.marke !== 'items') return `${wo}: nach dem Wechsel ist „${s.marke}“ markiert statt „items“`;
  if (!s.zurueck) return `${wo}: nach dem Wechsel bleibt der Zurueck-Pfeil gesperrt`;
  if (s.verlauf !== start.verlauf) return `${wo}: der Wechsel im Fenster schrieb in den Verlauf der Hangarseite (${start.verlauf} → ${s.verlauf} Eintraege)`;
  if (s.kopf) return `${wo}: die Kopfzeile von ${start.bereiche.items} (#topbar) steht im Fenster unter der Leiste des Terminals`;
  // „In eigenem Tab öffnen“ meint die Seite im Fenster, ohne dass jemand den Link schon geklickt hat:
  // Mittelklick und Kontextmenue kennen kein click (Review PR #355). Dasselbe fuer eine Adresse, die
  // die Seite aendert, ohne neu zu laden: nachgezogen wird, bevor der Link ausgeloest wird.
  if (s.eigen !== start.bereiche.items) return `${wo}: „In eigenem Tab öffnen“ zeigt nach dem Wechsel auf ${s.eigen} statt auf ${start.bereiche.items} — Mittelklick und Kontextmenue oeffneten die alte Seite`;
  const anker = await page.evaluate(() => {
    const w = document.getElementById('hgx-term-frame').contentWindow, a = document.getElementById('hgx-term-ext');
    w.history.replaceState(null, '', '#probe');
    a.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 1 }));
    const h = new URL(a.href).hash;
    w.history.replaceState(null, '', w.location.pathname + w.location.search);
    return h;
  });
  if (anker !== '#probe') return `${wo}: „In eigenem Tab öffnen“ folgt einer Adresse nicht, die die Seite im Fenster ohne Neuladen aendert (Anker „${anker}“ statt „#probe“)`;

  // 2b · die Items-Werkbank steht im Fenster, nur ihre Listen rollen
  const itemsFest = await probeItemsImFenster(page, warte, wo);
  if (itemsFest) return itemsFest;

  // 2a · eine schlanke Datenseite (Kopfleiste .dp-bar, Suche ueber
  // data-scs-boot) im Fenster. Keine Seite der Leiste ist mehr eine; die
  // Kategorielisten der Items sind es und gehoeren zum Bereich „items“. Die
  // Werkbank nennt sie im Quelltext (verify:ia [3]), ein Link im Fenster
  // bringt die erste hin.
  const datenPfad = await page.evaluate(() => {
    const a = document.getElementById('hgx-term-frame').contentDocument?.querySelector('a[href*="/items/category/"]');
    return a ? new URL(a.href).pathname : null;
  });
  if (!datenPfad) return `${wo}: ${start.bereiche.items} nennt keine Kategorieliste (a[href*="/items/category/"]) — die Probe braucht eine schlanke Datenseite`;
  await imFenster(datenPfad);
  if (!(await steht(datenPfad))) return `${wo}: ein Link im Fenster brachte ${datenPfad} nicht ins Fenster (dort steht ${(await stand()).pfad})`;
  s = await stand();
  if (s.marke !== 'items') return `${wo}: auf ${datenPfad} ist „${s.marke}“ markiert statt „items“`;
  if (s.verlauf !== start.verlauf) return `${wo}: der Link im Fenster schrieb in den Verlauf der Hangarseite (${start.verlauf} → ${s.verlauf} Eintraege)`;
  if (!s.daten) return `${wo}: ${datenPfad} traegt keine Kopfleiste .dp-bar mehr`;
  if (s.daten.start || s.daten.knopf || s.daten.sprache || !s.daten.pfad)
    return `${wo}: Datenseite im Fenster zeigt Startlink ${s.daten.start}, Suchknopf ${s.daten.knopf}, Sprachschalter ${s.daten.sprache}, Pfad ${s.daten.pfad} — Soll: nur der Pfad`;
  if (s.eigen !== datenPfad) return `${wo}: „In eigenem Tab öffnen“ zeigt nach dem Link auf ${s.eigen} statt auf ${datenPfad}`;

  // 3 · Suche auf der Datenseite (holt sie erst ueber data-scs-boot)
  await klick('#hgx-term-search');
  if (!(await warte(() => { const x = document.getElementById('hgx-term-frame').contentDocument?.getElementById('scs'); return !!x && !x.hidden; }, 20000)))
    return `${wo}: „Suche“ oeffnete auf der Datenseite nichts`;

  // 3b · „Überblick“ legt den Ueberblick ueber die Seite; der Pfeil zeigt
  // dieselbe Seite wieder, ohne sie neu zu laden (die Abkuerzung in go)
  await page.evaluate(() => { document.getElementById('hgx-term-frame').contentWindow.__probeDok = 1; });
  await klick('#hgx-term-start');
  if (!(await vorn('start', 3000))) return `${wo}: „Überblick“ in der Leiste zeigt den Ueberblick nicht (vorn „${(await stand()).zeigt}“)`;
  s = await stand();
  if (!s.start || s.marke || !s.inert || !s.zurueck) return `${wo}: nach „Überblick“ ist ${s.start ? '' : 'der Knopf nicht markiert, '}${s.marke ? `„${s.marke}“ noch markiert, ` : ''}das Fenster ${s.inert ? 'inert' : 'bedienbar'}, der Pfeil ${s.zurueck ? 'frei' : 'gesperrt'} — Soll: „Überblick“ markiert, Fenster inert, Pfeil frei`;
  await klick('#hgx-term-back');
  if (!(await vorn('seite', 2000))) return `${wo}: der Pfeil vom Ueberblick zurueck zu ${datenPfad} braucht laenger als 2 s — die Seite liegt schon darunter`;
  s = await stand();
  if (s.pfad !== datenPfad || s.marke !== 'items') return `${wo}: der Pfeil vom Ueberblick zurueck zeigt ${s.pfad} („${s.marke}“) statt ${datenPfad}`;
  if (!(await page.evaluate(() => document.getElementById('hgx-term-frame').contentWindow.__probeDok === 1))) return `${wo}: der Pfeil vom Ueberblick zurueck lud ${datenPfad} neu, statt die Seite darunter zu zeigen`;

  // 4 · der Pfeil fuehrt Schritt fuer Schritt zurueck: zur Werkbank, dann
  // zum Startbereich; darunter liegt noch der Ueberblick
  await klick('#hgx-term-back');
  if (!(await steht(start.bereiche.items))) return `${wo}: der Zurueck-Pfeil brachte von ${datenPfad} nicht ${start.bereiche.items} zurueck (dort steht ${(await stand()).pfad})`;
  await klick('#hgx-term-back');
  if (!(await steht(start.home))) return `${wo}: der Zurueck-Pfeil brachte ${start.home} nicht zurueck (dort steht ${(await stand()).pfad})`;
  s = await stand();
  if (!s.zurueck) return `${wo}: nach dem Rueckweg auf ${start.home} ist der Pfeil gesperrt — darunter liegt noch der Ueberblick`;
  if (s.verlauf !== start.verlauf) return `${wo}: der Rueckweg schrieb in den Verlauf der Hangarseite (${start.verlauf} → ${s.verlauf} Eintraege)`;

  // 4b · der Pfeil noch einmal: der Ueberblick. Seine Kachel zeigt die Seite
  // darunter ohne Neuladen und gibt dem Pfeil den Weg zu ihm zurueck
  // (Review PR #407: die Abkuerzung in go schrieb keinen Verlauf)
  const dok = (n) => page.evaluate((x) => {
    const w = document.getElementById('hgx-term-frame').contentWindow;
    if (x) w.__probeDok = x;
    return w.__probeDok ?? 0;
  }, n);
  await dok(2);
  await klick('#hgx-term-back');
  if (!(await vorn('start', 3000))) return `${wo}: der Pfeil von ${start.home} fuehrt nicht zum Ueberblick zurueck (vorn „${(await stand()).zeigt}“)`;
  await klick(`#hgx-ts a[data-term-zu="${homeKey}"]`);
  if (!(await vorn('seite', 2000))) return `${wo}: die Kachel „${homeKey}“ zeigt ${start.home} nicht binnen 2 s — die Seite liegt schon darunter`;
  s = await stand();
  if ((await dok()) !== 2) return `${wo}: die Kachel „${homeKey}“ lud ${start.home} neu, statt die Seite darunter zu zeigen`;
  if (!s.zurueck) return `${wo}: die Kachel „${homeKey}“ zeigt ${start.home} wieder, aber der Pfeil bleibt gesperrt — er fuehrt zum Ueberblick zurueck`;

  // 4c · Kachel B, gleich danach Kachel A (die Seite darunter): A bleibt
  // vorn, B kommt nicht nach. B antwortet dafuer erst nach 1,5 s.
  await klick('#hgx-term-start');
  if (!(await vorn('start', 3000))) return `${wo}: „Überblick“ in der Leiste zeigt den Ueberblick nicht (vorn „${(await stand()).zeigt}“)`;
  const bPfad = start.bereiche.items;
  const spaet = (u) => u.pathname === bPfad;
  const langsam = async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    try { await route.continue(); } catch { /* abgebrochen: so soll es sein */ }
  };
  await page.route(spaet, langsam);
  await page.evaluate((zu) => {
    document.querySelector('#hgx-ts a[data-term-zu="items"]').click();
    document.querySelector(`#hgx-ts a[data-term-zu="${zu}"]`).click();
  }, homeKey);
  await page.waitForTimeout(3000);
  await page.unroute(spaet, langsam);
  s = await stand();
  if (s.pfad !== start.home || s.zeigt !== 'seite' || (await dok()) !== 2)
    return `${wo}: Kachel „items“, gleich danach „${homeKey}“: nach 3 s steht ${s.pfad} (vorn „${s.zeigt}“${(await dok()) !== 2 ? ', neu geladen' : ''}) statt ${start.home} — die Navigation nach ${bPfad} lief weiter und kam spaeter nach vorn`;

  // 4d · weniger Bewegung: Die Ladelinie steht still (Review PR #407: die
  // Gegenregel verlor gegen die Spezifitaet der Regel, die sie animiert)
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const lauf = await page.evaluate(() => {
    const b = document.getElementById('hgx-term'), i = b.querySelector('.hgx-term__lauf i');
    b.setAttribute('data-wechsel', '');
    const n = i ? getComputedStyle(i).animationName : 'fehlt';
    b.removeAttribute('data-wechsel');
    return n;
  });
  await page.emulateMedia({ reducedMotion: null });
  if (lauf !== 'none') return `${wo}: bei „weniger Bewegung“ laeuft die Ladelinie oben am Schirm weiter (animation-name ${lauf})`;

  // 5 · ein Link zum Hangar holt das Schiff, statt eine zweite Halle zu laden
  await imFenster(`${start.hangar}?ship=aegs-gladius`);
  await page.waitForTimeout(600);
  s = await stand();
  if (s.schiff !== 'aegs-gladius') return `${wo}: ein Link zum Hangar im Fenster meldete das Schiff nicht (${s.schiff})`;
  if (s.pfad !== start.home) return `${wo}: ein Link zum Hangar lud ${s.pfad} ins Fenster`;

  // 6 · ein Link nach draussen geht in einen neuen Tab; danach die Suche der
  // Seiten mit voller Navigation (data-scs-open)
  await imFenster('https://example.org/probe');
  await page.waitForTimeout(600);
  s = await stand();
  if (s.tab?.[0] !== 'https://example.org/probe' || s.tab?.[1] !== '_blank') return `${wo}: ein Link nach draussen oeffnete keinen neuen Tab (${JSON.stringify(s.tab)})`;
  if (s.pfad !== start.home) return `${wo}: ein Link nach draussen ersetzte die Seite im Fenster (${s.pfad})`;
  if (s.rahmenCsp.length) return `${wo}: CSP-Verstoss am Rahmen: ${s.rahmenCsp.join(', ')}`;
  await klick('#hgx-term-search');
  if (!(await warte(() => { const x = document.getElementById('hgx-term-frame').contentDocument?.getElementById('scs'); return !!x && !x.hidden; }, 20000)))
    return `${wo}: „Suche“ oeffnete auf ${start.home} nichts`;

  // 7 · zu: aus dem Layout, die letzte Seite gemerkt
  await page.evaluate(() => window.__term.place(null));
  if (!(await warte(() => document.getElementById('hgx-term').hidden, 5000))) return `${wo}: place(null) nimmt den Kasten nicht aus dem Layout`;
  if (!(await page.evaluate(() => document.getElementById('hgx-term-login').hidden))) return `${wo}: nach place(null) steht die Blende der Anmeldung noch offen`;
  const gemerkt = await page.evaluate(() => { const v = sessionStorage.getItem('hg-term'); sessionStorage.removeItem('hg-term'); return v; });
  if (!String(gemerkt).startsWith(start.home)) return `${wo}: die letzte Seite wurde nicht gemerkt (${gemerkt})`;

  // 8 · wieder hingesetzt: einmal je Sitzung, und die Kontoseiten im Fenster
  const konto = await probeKontoImFenster(page, warte, steht, start);
  if (konto) return `${wo}, Konto im Fenster: ${konto}`;
  return null;
}

/* Fussleiste der Hangar-Buehne (Orte, Reiter, „Als Tafel“): Sie steht im
   freien Streifen zwischen Schiffsauswahl und Tafel, rechts der Zeichen der
   Buehne (#hg-tools: Zuruecksetzen, Einsteigen, Grafik, Ton). Anlass
   13.11.2026: Mit den drei Orten wurde sie breiter als dieser Streifen. Bei
   800 px lief sie neben der offenen Schiffsauswahl 132 px aus dem Fenster
   („Als Tafel“ nicht mehr zu erreichen), mit flacher Tafel lag sie bis
   1600 px ueber der Tafel und bei 1280 px ueber dem Ton-Knopf. Kein Tor sah
   das: alle Knoepfe standen im Dokument. Gemessen wird deshalb, was der
   Browser setzt. Je Breite misst die Probe selbst, wie breit die Leiste mit
   Namen, ohne die Namen der Orte (data-eng 1) und nur mit Zeichen
   (data-eng 2) ist, und verlangt:
     · die Leiste traegt die groesste Form, die rechts der Zeichen in den
       Streifen passt: nicht dauernd Zeichen, nicht mehr Namen weg als noetig;
     · passt eine Form, steht die Leiste im Streifen und nicht ueber den
       Zeichen der Buehne;
     · ein Knopf, der nur sein Zeichen zeigt, behaelt seinen Namen im
       Dokument und traegt ihn als title.
   Die Probe oeffnet die Schiffsauswahl und zeigt die Orte und die vier
   Zeichen selbst (ohne 3D gibt es sie nicht), damit sie in jeder Umgebung
   die volle Besetzung misst. Wo die Leiste auch als Zeichen nicht passt
   (beide Spalten offen im schmalen Fenster, schon vor den Orten so),
   verlangt sie nur die kleinste Form. */
const FUSS_BREITEN = [1920, 1600, 1440, 1280, 1100, 900];
const FUSS_MIN_ENG = 2; // je Sprache: Breiten, an denen Namen weichen muessen und die Leiste dann passt
const FUSS_LUFT = 12; // px zwischen den Zeichen der Buehne und der Leiste (fitBar)
async function probeFussleiste(page) {
  const wo = 'Fußleiste';
  const fenster = page.viewportSize();
  const bilder = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 60)))));
  // volle Besetzung zeigen; true, wenn dafuer etwas einzublenden war
  const besetze = () => page.evaluate(() => {
    let neu = false;
    for (const e of [document.getElementById('hgx-orte'), ...document.getElementById('hg-tools').children]) if (e.hidden) { e.hidden = false; neu = true; }
    return neu;
  });
  const auf = await page.evaluate(() => {
    const need = ['hgx-st', 'hgx-stagebar', 'hgx-orte', 'hgx-docktog', 'hg-tools'].filter((id) => !document.getElementById(id));
    if (need.length) return { fehlt: need.map((id) => `#${id}`).join(', ') };
    const tog = document.getElementById('hgx-docktog');
    const war = { dock: tog.getAttribute('aria-expanded'), zu: [document.getElementById('hgx-orte'), ...document.getElementById('hg-tools').children].filter((e) => e.hidden).map((e) => e.id) };
    if (war.dock !== 'true') tog.click();
    return { war };
  });
  if (auf.fehlt) return `${wo}: ${auf.fehlt} fehlt auf der Hangarseite`;
  let befund = null, eng = 0, weit = 0, neben = 0;
  for (const breite of FUSS_BREITEN) {
    await page.setViewportSize({ width: breite, height: fenster.height });
    await bilder();
    // die Buehne darf beim Neuzeichnen wieder ausblenden, was es ohne 3D nicht gibt
    if (await besetze()) await bilder();
    const m = await page.evaluate((luft) => {
      const st = document.getElementById('hgx-st'), bar = document.getElementById('hgx-stagebar'), tools = document.getElementById('hg-tools');
      const b = bar.getBoundingClientRect(), t = tools.getBoundingClientRect(), z = st.getBoundingClientRect();
      const ab = t.width && t.top < b.bottom && t.bottom > b.top ? Math.max(b.left, t.right + luft) : b.left;
      const ist = st.dataset.eng ?? '';
      const knoepfe = [...st.querySelectorAll('button')].filter((k) => k.offsetParent).map((k) => {
        const span = k.querySelector('span');
        return { name: k.textContent.trim(), zeichen: !!span && span.getBoundingClientRect().width <= 1, title: k.title };
      });
      const r = { ist, platz: Math.floor(b.right - ab), streifen: Math.round(b.width), zeichen: tools.querySelectorAll(':scope > :not([hidden])').length, links: Math.round(z.left - ab), rechts: Math.round(z.right - b.right), knoepfe, dock: document.getElementById('hgx-docktog').getAttribute('aria-expanded') };
      // Bedarf der drei Formen: die Leiste schrumpft nicht unter ihren Inhalt
      r.bedarf = ['', '1', '2'].map((v) => { if (v) st.dataset.eng = v; else delete st.dataset.eng; return Math.ceil(st.getBoundingClientRect().width); });
      if (ist) st.dataset.eng = ist; else delete st.dataset.eng;
      return r;
    }, FUSS_LUFT);
    fussBreiten++;
    const passt = m.bedarf.findIndex((w) => w <= m.platz);
    const soll = passt < 0 ? '2' : ['', '1', '2'][passt];
    const lage = `Bedarf ${m.bedarf.join(' / ')} px mit Namen / ohne die der Orte / nur Zeichen, Platz ${m.platz} px rechts von ${m.zeichen} Zeichen der Buehne`;
    if (m.dock !== 'true') befund = `${wo} ${breite} px: die Schiffsauswahl liess sich nicht oeffnen, gemessen wuerde der weite Streifen`;
    else if (m.knoepfe.length < 4) befund = `${wo} ${breite} px: nur ${m.knoepfe.length} Knoepfe in der Leiste, mit den drei Orten sind es mindestens 4`;
    else if (m.zeichen < 4) befund = `${wo} ${breite} px: nur ${m.zeichen} Zeichen der Buehne im Bild, gemessen wird mit allen vier`;
    else if (!(m.bedarf[0] > m.bedarf[1] && m.bedarf[1] > m.bedarf[2])) befund = `${wo} ${breite} px: data-eng macht die Leiste nicht schmaler (${m.bedarf.join(' / ')} px mit Namen / Stufe 1 / Stufe 2) — die Stufen nehmen keinem Knopf den Namen aus dem Bild`;
    else if (m.ist !== soll) befund = soll === ''
      ? `${wo} ${breite} px: die Leiste zeigt nur Zeichen (data-eng „${m.ist}“), obwohl die Namen in den Streifen passen (${lage})`
      : `${wo} ${breite} px: data-eng ist „${m.ist}“ statt „${soll}“ (${lage})${m.rechts > 0 ? ` — die Leiste laeuft ${m.rechts} px ueber den Streifen, sie liegt dann ueber der Tafel oder laeuft aus dem Fenster` : m.links < 0 ? ` — die Leiste liegt ${-m.links} px ueber den Zeichen der Buehne` : ' — sie gibt mehr Namen ab als noetig'}`;
    else if (passt >= 0 && m.rechts > 0) befund = `${wo} ${breite} px: die Leiste laeuft ${m.rechts} px ueber den freien Streifen, obwohl sie mit data-eng „${m.ist}“ hineinpasst (${lage})`;
    else if (passt >= 0 && m.links < 0) befund = `${wo} ${breite} px: die Leiste liegt ${-m.links} px ueber den Zeichen der Buehne, obwohl sie daneben passt (${lage})`;
    else {
      const stumm = m.knoepfe.find((k) => !k.name), ohne = m.knoepfe.find((k) => k.zeichen && k.title !== k.name), zuviel = m.knoepfe.find((k) => !k.zeichen && k.title);
      if (stumm) befund = `${wo} ${breite} px: ein Knopf der Leiste hat keinen Namen im Dokument`;
      else if (ohne) befund = `${wo} ${breite} px: „${ohne.name}“ zeigt nur sein Zeichen und traegt den Namen nicht als title („${ohne.title}“)`;
      else if (zuviel) befund = `${wo} ${breite} px: „${zuviel.name}“ zeigt seinen Namen und traegt ihn noch einmal als title`;
    }
    if (befund) break;
    if (soll && passt >= 0) eng++;
    if (!soll) weit++;
    // stuende die Leiste in der Mitte des Streifens, laege sie ueber den Zeichen: hier musste sie ruecken
    if (passt >= 0 && (m.streifen - m.bedarf[passt]) / 2 < m.streifen - m.platz) neben++;
  }
  await page.evaluate((war) => {
    for (const id of war.zu) document.getElementById(id).hidden = true;
    const tog = document.getElementById('hgx-docktog');
    if (tog.getAttribute('aria-expanded') !== war.dock) tog.click();
  }, auf.war);
  await page.setViewportSize(fenster);
  await bilder();
  if (befund) return befund;
  fussEng += eng;
  fussNeben += neben;
  if (eng < FUSS_MIN_ENG) return `${wo}: nur an ${eng} von ${FUSS_BREITEN.length} Breiten mussten Namen weichen und passte die Leiste dann, Untergrenze ${FUSS_MIN_ENG} — die Probe misst den engen Streifen nicht mehr`;
  if (!weit) return `${wo}: an keiner der ${FUSS_BREITEN.length} Breiten passten die Namen — die Probe sieht nicht mehr, ob die Leiste sie zeigt, wo Platz ist`;
  if (!neben) return `${wo}: an keiner der ${FUSS_BREITEN.length} Breiten musste die Leiste neben die Zeichen der Buehne ruecken — die Probe sieht nicht mehr, ob sie ueber ihnen liegt`;
  return null;
}

/* Im Leitstand (data-ort="leit" an #main) nimmt das Stilblatt Tafel, Marker
   und Titelblock aus dem Bild. Der Titelblock bleibt fuer Vorleser im
   Dokument und ist nur auf 1 px beschnitten: Seine Knopfreihe (Flotte,
   Vergleich, Link) blieb damit in der Tab-Reihenfolge, und der Fokus stand
   dann nirgends im Bild (Review PR #355). Die Probe setzt den Zustand am
   Dokument, wie paintStation es tut (braucht kein 3D), und verlangt von jedem
   Bedienelement der Hangarseite, das dann mit Tab erreichbar ist, einen Platz
   im Bild: weder es selbst noch ein Vorfahr ist auf einen Punkt beschnitten. */
const LEIT_MIN_KNOEPFE = 5; // je Sprache: Bedienelemente, die im Leitstand in der Tab-Reihenfolge stehen
async function probeLeitTastatur(page) {
  const wo = 'Leitstand';
  const r = await page.evaluate(() => {
    const main = document.getElementById('main');
    if (!main) return { fehlt: '#main' };
    const vor = main.dataset.ort;
    main.dataset.ort = 'leit';
    const name = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/)[0]}` : ''}`;
    // auf einen Punkt beschnitten: der Kasten ist hoechstens 1 px gross und zeigt nichts darueber hinaus
    const punkt = (n) => {
      const cs = getComputedStyle(n), b = n.getBoundingClientRect();
      return b.width <= 1 && b.height <= 1 && (cs.overflowX !== 'visible' || cs.clipPath !== 'none');
    };
    const ausDemBild = (el) => {
      for (let n = el; n && n !== main.parentElement; n = n.parentElement) if (punkt(n)) return n;
      return null;
    };
    const erreichbar = [...main.querySelectorAll('a[href],button,input:not([type="hidden"]),select,textarea,summary,[tabindex]')]
      .filter((el) => el.tabIndex >= 0 && !el.disabled && !el.closest('[inert]') && el.checkVisibility({ visibilityProperty: true }));
    const aus = erreichbar.map((el) => [el, ausDemBild(el)]).filter(([, n]) => n).map(([el, n]) => (n === el ? name(el) : `${name(el)} in ${name(n)}`));
    const titel = main.querySelector('.hg-title'), h1 = titel?.querySelector('h1');
    const out = { n: erreichbar.length, aus, titel: !!titel && punkt(titel), h1: !!h1 && h1.checkVisibility() };
    if (vor === undefined) delete main.dataset.ort;
    else main.dataset.ort = vor;
    return out;
  });
  if (r.fehlt) return `${wo}: ${r.fehlt} fehlt auf der Hangarseite`;
  leitKnoepfe += r.n;
  // die Voraussetzung der Probe: der Titelblock ist im Leitstand wirklich aus dem Bild und noch im Dokument
  if (!r.titel) return `${wo}: mit data-ort="leit" steht der Titelblock (.hg-title) noch im Bild — die Probe prueft die Tab-Reihenfolge eines Zustands, den es so nicht mehr gibt`;
  if (!r.h1) return `${wo}: mit data-ort="leit" ist die Ueberschrift der Seite nicht mehr im Dokument (display none) — Vorleser faenden im Leitstand keine Ueberschrift`;
  if (r.aus.length) return `${wo}: ${r.aus.length} Bedienelement(e) stehen mit data-ort="leit" in der Tab-Reihenfolge, aber nicht im Bild: ${r.aus.slice(0, 4).join(', ')} — der Fokus stuende dort nirgends sichtbar`;
  if (r.n < LEIT_MIN_KNOEPFE) return `${wo}: nur ${r.n} Bedienelemente in der Tab-Reihenfolge gefunden, Untergrenze ${LEIT_MIN_KNOEPFE} — die Probe sieht die Hangarseite nicht mehr`;
  return null;
}

/* Zerlege-Rechner (zweiter Reiter des Crafting-Werkzeugs): die
   Ergebniskarten stehen in voller Hoehe im Kasten.
   Anlass 11.11.2026: #calc-results ist eine Flex-Spalte mit begrenzter Hoehe
   (.vb-scrollbox), die Karten tragen overflow:hidden und durften deshalb
   schrumpfen. Ab etwa fuenf Treffern drueckte der Kasten jede Karte auf
   einen Streifen zusammen (1440x900, 17 Treffer: 45 px hoch, der Inhalt
   braucht 180). Kein Tor sah das: der Text stand ja im Dokument. Gemessen
   wird deshalb, was der Browser zeichnet. Die Probe sucht sich selbst ein
   Material mit mindestens acht Treffern, damit sie nicht an einem Namen
   aus den Spieldaten haengt. */
const ZERLEGEN_MIN_TREFFER = 8;
async function probeZerlegen(page, wo) {
  const reiter = page.locator('.cdb-tab-btn[data-tab="dismantle"]').first();
  if (!(await reiter.count())) return `${wo}: der Reiter des Zerlege-Rechners fehlt`;
  await reiter.click();
  await page.locator('.calc-mat-list .calc-mat-cb').first().waitFor({ state: 'attached', timeout: 20000 }).catch(() => {});
  const bild = await page.evaluate(async (min) => {
    const warte = (ms) => new Promise((r) => setTimeout(r, ms));
    const haken = [...document.querySelectorAll('.calc-mat-list .calc-mat-cb')];
    let fund = null;
    for (const h of haken.slice(0, 20)) {
      h.click();
      await warte(150);
      const karten = [...document.querySelectorAll('#calc-results .calc-card')];
      if (karten.length >= min) {
        fund = {
          treffer: karten.length,
          gestaucht: karten.slice(0, min).filter((k) => k.clientHeight < k.scrollHeight - 2).length,
          hoehe: karten[0].clientHeight, braucht: karten[0].scrollHeight,
        };
      }
      h.click();
      await warte(60);
      if (fund) break;
    }
    return { stoffe: haken.length, fund };
  }, ZERLEGEN_MIN_TREFFER);
  await page.locator('.cdb-tab-btn[data-tab="db"]').first().click();
  if (!bild.stoffe) return `${wo}: der Zerlege-Rechner listet keine Materialien`;
  if (!bild.fund) return `${wo}: unter den ersten 20 von ${bild.stoffe} Materialien hat keines ${ZERLEGEN_MIN_TREFFER} Treffer, die Probe kann die Ergebniskarten nicht messen`;
  if (bild.fund.gestaucht)
    return `${wo}: der Zerlege-Rechner staucht seine Ergebniskarten (${bild.fund.treffer} Treffer, ${bild.fund.gestaucht} der ersten ${ZERLEGEN_MIN_TREFFER} abgeschnitten, die erste ${bild.fund.hoehe} px hoch bei ${bild.fund.braucht} px Inhalt)`;
  return null;
}

/* Das Rezept als Dialog (unter 821 px; darueber steht es als Mitte im Fluss).
   Die Box sagt aria-modal="true", der Fokus blieb aber auf der Karte hinter
   dem Fenster, und die Tabulatortaste lief dort weiter (Hinweis von
   CodeRabbit an #349, 11.11.2026). Gemessen mit echten Tasten: Enter auf dem
   Namen einer Karte oeffnet, der Fokus steht im Fenster, Tab bleibt darin
   (einmal ganz herum und weiter), Esc schliesst und gibt ihn dem Namen
   zurueck. */
async function probeRezeptDialog(p, wo) {
  const NAME = '#cdb-grid .cbp:nth-of-type(3) .cbp__name a';
  if (!(await p.locator(NAME).count())) return `${wo}: die dritte Karte hat keinen Namenslink, die Probe kann das Rezept nicht per Tastatur oeffnen`;
  const stand = () => p.evaluate((sel) => {
    const a = document.activeElement, m = document.querySelector('#cdb-modal'), box = m?.querySelector('.cdb-modal__box');
    return {
      offen: !!m && !m.hidden && !m.classList.contains('is-leer') && m.getBoundingClientRect().height > 0,
      drin: !!box && box.contains(a),
      amNamen: a === document.querySelector(sel),
      halte: box ? box.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),summary').length : 0,
      auf: !a || a === document.body ? '<body>' : `<${a.tagName.toLowerCase()}${a.className && typeof a.className === 'string' ? '.' + a.className.split(' ')[0] : ''}>`,
    };
  }, NAME);
  await p.locator(NAME).focus();
  await p.keyboard.press('Enter');
  await p.waitForTimeout(300);
  const auf = await stand();
  if (!auf.offen) return `${wo}: Enter auf dem Namen einer Karte oeffnet das Rezept nicht`;
  if (!auf.drin) return `${wo}: per Tastatur geoeffnet steht der Fokus auf ${auf.auf} statt im Rezeptfenster`;
  const schritte = Math.min(Math.max(auf.halte + 3, 6), 60);
  for (let k = 1; k <= schritte; k++) {
    await p.keyboard.press('Tab');
    const s = await stand();
    if (!s.drin) return `${wo}: die Tabulatortaste verlaesst das offene Rezeptfenster (nach ${k} von ${schritte} Schritten auf ${s.auf})`;
  }
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);
  const zu = await stand();
  if (zu.offen) return `${wo}: Esc schliesst das Rezeptfenster nicht`;
  if (!zu.amNamen) return `${wo}: nach Esc steht der Fokus auf ${zu.auf} statt auf dem Namen der Karte, die das Rezept geoeffnet hat`;
  return null;
}

/* Die Zurueck-Marke unter der Kopfleiste („← ALPHA 4.10.2“) faellt nur auf
   der Crafting-Seite weg (backMark an SiteNav, Krisz 11.11.2026 23:44 UTC
   „Kann weg“). Auf jeder anderen Blattseite bleibt sie stehen: sichtbar, mit
   Ziel und Text. Kippt die Vorgabe des Schalters, verloeren gut hundert
   Seiten ihren Rueckweg, und kein anderes Tor saehe es. Gemessen wird an einer
   Patchseite („← Patch-Archiv“). Bis zur Abnahme der Werkbank (13.11.2026)
   stand die Probe an der bisherigen Crafting-Seite, bis zum 24.11.2026 an der
   Mining-Themenseite: seit UX-Audit A3 ist die der Kopf des Bereichs Mining
   und keine Blattseite eines Patches mehr, ihr Rueckweg ist die Bereichsleiste.
   Sichtbar heisst hier wie ueberall im Skript SICHTBAR (oben): eine Marke
   mit visibility:hidden oder opacity:0 hat noch ihren Kasten und gaelte
   sonst als da (Hinweis von CodeRabbit an #349). */
async function probeZurueckMarke(page, wo) {
  const m = await mitSichtbar(page, (_, da) => {
    const a = document.querySelector('#topbar .snav__back');
    if (!da(a)) return null;
    return { text: a.textContent.replace(/\s+/g, ' ').trim(), ziel: a.getAttribute('href') || '' };
  });
  if (!m) return `${wo}: die Zurueck-Marke unter der Kopfleiste ist nicht zu sehen (sie faellt nur auf der Crafting-Seite weg)`;
  if (!m.ziel || m.text.length < 3) return `${wo}: die Zurueck-Marke unter der Kopfleiste hat ${m.ziel ? 'keinen Text' : 'kein Ziel'} („${m.text}“)`;
  return null;
}

/* Grundpruefungen fuer eine Seite in einem eigenen Kontext (Review PR #435):
   die Lauscher in pruefe() haengen nur an `page`, eine Zusatzseite saehe
   ohne sie weder JS-Ausnahmen noch eigene HTTP-Fehler noch CSP-Verstoesse.
   Dieselben drei wie in probeSuche und probeWerkbank; der Zaehl-Host folgt
   seiner eigenen Regel in pruefe() [3] und bleibt hier draussen. Vor
   newPage aufrufen, weil der CSP-Lauscher als Init-Skript am Kontext haengt.
   `grund()` liefert die Befunde als Text oder null. */
async function zusatzSeite(ctx) {
  await ctx.addInitScript(() => {
    window.__cspVerstoesse = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__cspVerstoesse.push(`${e.violatedDirective} ${e.blockedURI || ''}`.trim());
    });
  });
  const p = await ctx.newPage();
  const befunde = [];
  p.on('pageerror', (e) => befunde.push(`JS-Ausnahme: ${e.message.split('\n')[0]}`));
  p.on('response', (r) => {
    if (r.url().startsWith(BASE) && r.status() >= 400) befunde.push(`${r.status()} ${r.url().slice(BASE.length)}`);
  });
  const grund = async () => {
    const csp = [...new Set(await p.evaluate(() => window.__cspVerstoesse ?? []).catch(() => []))].filter((v) => !ZAEHLER_HOST.test(v));
    if (csp.length) befunde.push(`CSP-Verstoss: ${csp.slice(0, 3).join(', ')}`);
    return befunde.length ? befunde.slice(0, 3).join(' | ') : null;
  };
  return { p, grund };
}

/* Mining-Werkbank am Telefon: angeheftete Erze im Reiter „Signaturen".
   UX-Audit 24.11.2026 (Task-Flow F02, Befund M1): bei 390 und 412 px war
   #wb-pins 0 px hoch bei 177 px Inhalt, beide Listen samt Ueberschrift
   unsichtbar. Die Spalte steht dort auf height:auto, und Kaesten mit
   Grundhoehe 0 (.wb__sec2) ergeben dann 0. Ab 761 px war es nie falsch —
   deshalb faengt es keine der Varianten oben (1280, und 360 nur fuer
   `schwer`). Die Probe heftet wie ein Nutzer ein Erz an, wechselt in den
   Reiter und misst: Ueberschrift und Eintrag muessen innerhalb der Spalte
   gezeichnet sein, nicht nur im DOM stehen. */
const MINING_HANDY = [{ breite: 390, hoehe: 844 }, { breite: 412, hoehe: 915 }];
async function probeMiningHandy(page) {
  const ziel = page.url();
  const probleme = [];
  for (const g of MINING_HANDY) {
    const ctx = await page.context().browser().newContext({
      viewport: { width: g.breite, height: g.hoehe }, colorScheme: 'dark', ignoreHTTPSErrors: true, extraHTTPHeaders: GATE_BYPASS_HEADERS,
    });
    try {
      await ctx.route('**/*', (route) => (route.request().url().startsWith(BASE) ? route.continue() : route.abort()));
      await ctx.addInitScript(() => {
        try { localStorage.setItem('vb.help.seen', '{"all":1}'); } catch { /* ohne Speicher steht die Hilfe offen, die Probe klickt per DOM */ }
      });
      const { p, grund } = await zusatzSeite(ctx);
      await p.goto(ziel, { waitUntil: 'load' });
      await p.waitForSelector('.wb__tile .wb__pin', { timeout: 15000 });
      const m = await mitSichtbar(p, async (_, da) => {
        const naechstesBild = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const nadel = document.querySelector('.wb__tile .wb__pin');
        const reiter = document.querySelector('[data-seg="sig"]');
        if (!nadel || !reiter) return { fehlt: !nadel ? 'Anheft-Knopf einer Kachel' : 'Reiter „Signaturen"' };
        const erz = nadel.getAttribute('data-pin');
        nadel.click();
        reiter.click();
        await naechstesBild();
        const spalte = document.querySelector('.wb__pane--sig');
        const liste = document.getElementById('wb-pins');
        const kopf = document.getElementById('wb-pinsh');
        const eintrag = liste?.querySelector('.wb__pin-item');
        const r = (el) => el?.getBoundingClientRect();
        const rs = r(spalte), rl = r(liste), rk = r(kopf), re = r(eintrag);
        // Gezeichnet heisst: eigene Hoehe UND innerhalb der Spalte, die mit
        // overflow:hidden alles darunter abschneidet. Der Eintrag zusaetzlich
        // innerhalb der Liste selbst: eine 20 px hohe Liste schnitte ihn ab,
        // obwohl er noch in der Spalte laege (Review PR #420). Und sichtbar
        // nach der einen Bestimmung oben (SICHTBAR): visibility:hidden oder
        // Opazitaet 0 lassen die Geometrie stehen (Review PR #429).
        const im = (x, r) => !!x && !!r && x.height > 0 && x.top >= r.top - 1 && x.bottom <= r.bottom + 1;
        const drin = (x) => im(x, rs);
        return {
          erz,
          spalteDa: !!rs && rs.height > 0 && getComputedStyle(spalte).display !== 'none',
          liste: rl ? Math.round(rl.height) : -1,
          inhalt: liste ? liste.scrollHeight : -1,
          kopfDrin: drin(rk) && da(kopf),
          eintragDrin: drin(re) && im(re, rl) && da(eintrag),
          name: eintrag?.querySelector('.nm')?.textContent || '',
        };
      });
      const befund = await grund();
      if (befund) probleme.push(`${g.breite} px: ${befund}`);
      if (m.fehlt) { probleme.push(`${g.breite} px: ${m.fehlt} fehlt`); continue; }
      miningHandy++;
      if (!m.spalteDa) probleme.push(`${g.breite} px: Reiter „Signaturen" zeigt keine Spalte`);
      else if (m.liste <= 0 || !m.eintragDrin || !m.kopfDrin)
        probleme.push(`${g.breite} px: „${m.erz}" angeheftet, aber die Signaturenliste ist ${m.liste} px hoch bei ${m.inhalt} px Inhalt (Ueberschrift ${m.kopfDrin ? 'sichtbar' : 'abgeschnitten oder unsichtbar'}, Eintrag ${m.eintragDrin ? 'sichtbar' : 'abgeschnitten oder unsichtbar'})`);
      else if (m.name !== m.erz) probleme.push(`${g.breite} px: angeheftet „${m.erz}", die Liste zeigt „${m.name}"`);
    } finally {
      await ctx.close();
    }
  }
  return probleme.length ? `Mining-Werkbank am Telefon: ${probleme.join('; ')}` : null;
}

/* Refinery-Tracker ohne Konto (UX-Audit 24.11.2026, Paket G11): Gaeste sahen
   bis dahin nur ein Schloss mit Anmelde-Knopf. Jetzt laeuft der Tracker im
   Browser (src/lib/refineryGast.ts). Gespielt wird der ganze Weg in einem
   frischen Kontext ohne Speicher: Tracker und Gast-Hinweis sichtbar, die
   Konto-Schalter nicht; ein Auftrag geht ueber das Formular hinein, steht in
   der Liste und in der Ablage, ueberlebt das Neuladen (dann mit dem Tracker
   oben, weil der Gast-Riegel die Ablage kennt) und landet nach „Abholen" in
   der Historie. Selbstauskunft: refineryGast zaehlt die durchgespielten Wege. */
async function probeRefineryGast(page) {
  const ziel = page.url();
  const ctx = await page.context().browser().newContext({
    viewport: { width: 1280, height: 800 }, colorScheme: 'dark', ignoreHTTPSErrors: true, extraHTTPHeaders: GATE_BYPASS_HEADERS,
  });
  try {
    await ctx.route('**/*', (route) => (route.request().url().startsWith(BASE) ? route.continue() : route.abort()));
    await ctx.addInitScript(() => {
      try { localStorage.setItem('vb.help.seen', '{"all":1}'); } catch { /* ohne Speicher bleibt die Hilfe zu */ }
    });
    const { p, grund } = await zusatzSeite(ctx);
    const lage = () => mitSichtbar(p, (_, da) => {
      const t = document.getElementById('tracker');
      const nach = (a, b) => !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING));
      let ablage = null;
      try { ablage = JSON.parse(localStorage.getItem('vb.refinery.v1') || 'null'); } catch { ablage = 'kaputt'; }
      return {
        tracker: da(document.getElementById('rfd')),
        gast: da(document.getElementById('rfd-gast')),
        schalter: da(document.getElementById('rfd-notify')),
        schloss: !!document.getElementById('rfd-out'),
        oben: nach(t, document.getElementById('erze')),
        aktiv: [...document.querySelectorAll('#rfd-active .rf-job')].filter((x) => da(x)).length,
        historie: [...document.querySelectorAll('#rfd-history .rf-hrow')].filter((x) => da(x)).length,
        gespeichert: ablage && Array.isArray(ablage.jobs) ? ablage.jobs.map((j) => j.status) : [],
        meldung: [document.getElementById('rfd-form-status'), document.getElementById('rfd-sync')].filter((x) => da(x)).map((x) => x.textContent.trim()),
      };
    });
    await p.goto(ziel, { waitUntil: 'load' });
    await p.waitForSelector('#rfd:not([hidden])', { timeout: 15000 }).catch(() => {});
    const a = await lage();
    const probleme = [];
    if (a.schloss) probleme.push('das alte Schloss (#rfd-out) steht wieder im Tracker');
    if (!a.tracker) return `Refinery als Gast: der Tracker ist nicht zu sehen${(await grund()) ? ` (${await grund()})` : ''}`;
    if (!a.gast) probleme.push('der Hinweis „Gespeichert in diesem Browser" fehlt');
    if (a.schalter) probleme.push('die Konto-Schalter (Benachrichtigungen) stehen fuer Gaeste da');
    if (a.oben) probleme.push('ohne Auftraege steht der Tracker vor den Erzen statt am Ende (Gast-Riegel)');
    await p.selectOption('#rfd-station', { index: 1 });
    await p.selectOption('#rfd-method', { index: 1 });
    await p.selectOption('#rfd-ores .rf-ore [data-role="ore"]', { index: 1 });
    await p.fill('#rfd-ores .rf-ore [data-role="raw"]', '12');
    await p.fill('#rfd-ores .rf-ore [data-role="yield"]', '9');
    await p.fill('#rfd-hours', '2');
    await p.click('#rfd-submit');
    await p.waitForTimeout(300);
    const b = await lage();
    if (b.aktiv !== 1 || b.gespeichert.length !== 1) probleme.push(`nach „Tracking starten" ${b.aktiv} aktive Auftraege und ${b.gespeichert.length} in der Ablage statt je 1${b.meldung.length ? ` (Meldung: ${b.meldung.join(' / ')})` : ''}`);
    await p.reload({ waitUntil: 'load' });
    await p.waitForSelector('#rfd:not([hidden])', { timeout: 15000 }).catch(() => {});
    const c = await lage();
    if (c.aktiv !== 1) probleme.push(`nach dem Neuladen ${c.aktiv} aktive Auftraege statt 1`);
    if (!c.oben) probleme.push('mit gespeichertem Auftrag steht der Tracker nach dem Neuladen nicht vor den Erzen');
    if (c.aktiv === 1) {
      await p.click('#rfd-active .rf-job .btn.ok');
      await p.waitForTimeout(300);
      const d = await lage();
      if (d.aktiv !== 0 || d.historie !== 1 || d.gespeichert.join() !== 'done') probleme.push(`nach „Abholen" ${d.aktiv} aktiv, ${d.historie} in der Historie, Ablage [${d.gespeichert.join(', ')}] statt 0, 1, [done]`);
    }
    const befund = await grund();
    if (befund) probleme.push(befund);
    refineryGast++;
    return probleme.length ? `Refinery als Gast: ${probleme.join('; ')}` : null;
  } finally {
    await ctx.close();
  }
}

/* Netto pro Stunde je Methode (UX-Audit Task-Flow F06): drei Zeilen mit
   Terminal-Werten fuellen; jede Zeile muss ein Ergebnis in aUEC/h zeigen,
   und genau die mit dem hoechsten Wert traegt die Markierung. Laeuft auf der
   Seite selbst (kein Speicher, nichts zurueckzusetzen). Selbstauskunft:
   refineryVergleich zaehlt die durchgerechneten Vergleiche. */
async function probeRefineryVergleich(page) {
  if (!(await page.$('#rf-vgl'))) return 'Refinery: der Vergleich „Netto pro Stunde" (#rf-vgl) fehlt';
  // Ausbeute, Dauer, Kosten je Zeile; welche gewinnt, haengt am Preis und wird unten nachgerechnet.
  const werte = [['20', '10h', '1000'], ['18', '2:30', '1500'], ['15', '45m', '9000']];
  const zeilen = await page.$$('#rf-vgl [data-vgl-row]');
  if (zeilen.length !== 3) return `Refinery-Vergleich: ${zeilen.length} Zeilen statt 3`;
  if (!(await page.inputValue('#rf-vgl-price'))) await page.fill('#rf-vgl-price', '1000');
  for (let i = 0; i < 3; i++) {
    await zeilen[i].$eval('[data-vgl="yield"]', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, werte[i][0]);
    await zeilen[i].$eval('[data-vgl="time"]', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, werte[i][1]);
    await zeilen[i].$eval('[data-vgl="cost"]', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, werte[i][2]);
  }
  const r = await mitSichtbar(page, (_, da) => {
    const z = [...document.querySelectorAll('#rf-vgl [data-vgl-row]')];
    const preis = parseFloat(document.getElementById('rf-vgl-price').value) || 0;
    return {
      sichtbar: da(document.getElementById('rf-vgl')),
      preis,
      raus: z.map((x) => ({ text: x.querySelector('[data-vgl="out"]').textContent.trim(), best: x.classList.contains('is-best'), da: da(x.querySelector('[data-vgl="out"]')) })),
    };
  });
  const probleme = [];
  if (!r.sichtbar) probleme.push('der Vergleich ist nicht zu sehen');
  r.raus.forEach((o, i) => {
    if (!o.da) probleme.push(`Zeile ${i + 1}: Ergebnis nicht zu sehen`);
    if (!/aUEC\/h/.test(o.text)) probleme.push(`Zeile ${i + 1}: kein Netto pro Stunde („${o.text}")`);
  });
  // Erwartung aus denselben Zahlen, unabhaengig von der Seite gerechnet
  const std = [10, 2.5, 0.75];
  const netto = werte.map((w, i) => (Number(w[0]) * r.preis - Number(w[2])) / std[i]);
  const soll = netto.indexOf(Math.max(...netto));
  const ist = r.raus.map((o) => o.best);
  if (ist.filter(Boolean).length !== 1 || !ist[soll]) probleme.push(`markiert ist [${ist.map((b) => (b ? 'x' : '-')).join('')}], erwartet Zeile ${soll + 1}`);
  refineryVergleich++;
  return probleme.length ? `Refinery-Vergleich: ${probleme.join('; ')}` : null;
}

/* Mining-Werkbank (UX-Audit Task-Flows F01 und 9.3), frischer Kontext ohne
   Konto: (1) bei einem Erz mit verschiedenen Zahlen je Ort steht der
   Umschalter Ertrag/Chance da, und „Chance" ordnet die Orte nach fallender
   Chance; bei Quantainium (ueberall gleich) fehlt er, und die Lesehilfe sagt
   es einmal. (2) Ein Gast speichert eine Vorlage, sie steht in der Liste,
   in der Ablage und nach dem Neuladen noch da. Selbstauskunft:
   miningFundorte zaehlt die durchgespielten Wege. */
async function probeMiningFundorteVorlagen(page) {
  const ziel = page.url().split('?')[0];
  const ctx = await page.context().browser().newContext({
    viewport: { width: 1440, height: 900 }, colorScheme: 'dark', ignoreHTTPSErrors: true, extraHTTPHeaders: GATE_BYPASS_HEADERS,
  });
  try {
    await ctx.route('**/*', (route) => (route.request().url().startsWith(BASE) ? route.continue() : route.abort()));
    await ctx.addInitScript(() => {
      try { localStorage.setItem('vb.help.seen', '{"all":1}'); } catch { /* ohne Speicher bleibt die Hilfe zu */ }
    });
    const { p, grund } = await zusatzSeite(ctx);
    const probleme = [];
    await p.goto(ziel + '?mineral=Gold', { waitUntil: 'load' });
    await p.waitForSelector('#wb-locs .wb__row2', { timeout: 15000 });
    const fundorte = () => mitSichtbar(p, (_, da) => ({
      umschalter: da(document.getElementById('wb-locsort')),
      gedrueckt: [...document.querySelectorAll('#wb-locsort button')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.getAttribute('data-locsort')),
      lesehilfe: (document.getElementById('wb-lockey') || {}).textContent || '',
      zeilen: [...document.querySelectorAll('#wb-locs .wb__row2')].filter((x) => da(x)).length,
      rechts: [...document.querySelectorAll('#wb-locs .wb__row2 em')].map((x) => parseFloat(x.textContent.replace(',', '.'))),
    }));
    const a = await fundorte();
    if (!a.umschalter) probleme.push('bei Gold fehlt der Umschalter Ertrag/Chance');
    else {
      await p.click('#wb-locsort [data-locsort="ch"]');
      const b = await fundorte();
      if (b.gedrueckt.join() !== 'ch') probleme.push(`nach „Chance" gedrueckt: [${b.gedrueckt.join()}]`);
      if (b.lesehilfe === a.lesehilfe) probleme.push('die Lesehilfe folgt der Sortierung nicht');
      const r = b.rechts.filter((x) => Number.isFinite(x));
      if (r.length < 2 || r.some((x, i) => i && r[i - 1] < x)) probleme.push(`nach „Chance" rechts nicht fallend: ${r.join(', ')}`);
      await p.click('#wb-locsort [data-locsort="ef"]');
    }
    await p.goto(ziel + '?mineral=Quantainium', { waitUntil: 'load' });
    await p.waitForSelector('#wb-locs .wb__row2', { timeout: 15000 });
    const q = await fundorte();
    if (q.umschalter) probleme.push('bei Quantainium (ueberall dieselben Zahlen) steht der Umschalter da');
    if (!q.lesehilfe.includes(String(q.zeilen))) probleme.push(`bei Quantainium nennt die Lesehilfe die ${q.zeilen} Orte nicht („${q.lesehilfe}")`);

    // Vorlage als Gast
    await p.waitForSelector('#wb-pre-pick:not([hidden])', { timeout: 15000 }).catch(() => {});
    if (!(await p.$('#wb-pre-pick:not([hidden])'))) probleme.push('die Vorlagen-Liste ist fuer Gaeste nicht zu sehen');
    else {
      await p.click('#wb-pinsel');
      await p.click('#wb-pre-new');
      await p.fill('#wb-pre-name', 'Rauchtest');
      await p.click('#wb-pre-ok');
      await p.waitForTimeout(300);
      // Sichtbar nach der einen Regel (SICHTBAR), nicht nur im DOM; die Ablage getrennt.
      const liste = () => mitSichtbar(p, (_, da) => {
        let ablage = null;
        try { ablage = JSON.parse(localStorage.getItem('vb.mining.presets.v1') || 'null'); } catch { ablage = 'kaputt'; }
        return {
          namen: [...document.querySelectorAll('#wb-preset-list .wb__pre-item')].filter((x) => da(x)).map((x) => x.getAttribute('data-preset')),
          ablage: ablage && Array.isArray(ablage.presets) ? ablage.presets.map((x) => x.name) : [],
        };
      });
      const v = await liste();
      if (!v.namen.includes('Rauchtest') || !v.ablage.includes('Rauchtest')) probleme.push(`nach dem Speichern Liste [${v.namen.join(', ')}], Ablage [${v.ablage.join(', ')}]`);
      await p.reload({ waitUntil: 'load' });
      await p.waitForSelector('#wb-preset-list .wb__pre-item', { timeout: 15000 }).catch(() => {});
      const w = await liste();
      if (!w.namen.includes('Rauchtest')) probleme.push('nach dem Neuladen ist die Vorlage in der Liste nicht zu sehen');
    }
    const befund = await grund();
    if (befund) probleme.push(befund);
    miningFundorte++;
    return probleme.length ? `Mining-Werkbank (Fundorte, Vorlagen): ${probleme.join('; ')}` : null;
  } finally {
    await ctx.close();
  }
}

/* Lokale Leiste (UX-Audit A6, 24.11.2026): auf den Seiten eines Bereichs mit
   mehreren Seiten steht deren Abfolge unter der Kopfleiste, die eigene als
   aktuelle markiert (aria-current). Faellt sie weg, fehlt auf diesen Seiten
   der Weg zur Nachbarseite, und kein Datei-Tor saehe es, weil die Leiste
   im HTML stuende und nur die Darstellung sie verschluckte. */
async function probeLokaleLeiste(page, wo, mindestens) {
  const l = await mitSichtbar(page, (_, da) => {
    const ul = document.querySelector('#topbar .snav__local');
    if (!da(ul)) return null;
    const links = [...ul.querySelectorAll('a')].filter((a) => da(a));
    const akt = [...ul.querySelectorAll('a[aria-current="page"]')].map((a) => a.getAttribute('href'));
    return { n: links.length, akt, pfad: location.pathname };
  });
  if (!l) return `${wo}: die lokale Leiste unter der Kopfleiste ist nicht zu sehen`;
  if (l.n < mindestens) return `${wo}: die lokale Leiste zeigt ${l.n} Links statt ${mindestens}`;
  if (l.akt.length !== 1 || l.akt[0] !== l.pfad) return `${wo}: in der lokalen Leiste ist ${l.akt.length ? l.akt.join(', ') : 'keine Seite'} als aktuelle markiert statt ${l.pfad}`;
  return null;
}

/* Zeile beim Lesen (Heuristik P47, 24.11.2026): die Zeile unter der
   Kopfleiste (Zurueck-Marke, lokale Leiste) geht beim Herunterrollen weg und
   kommt ein Stueck nach oben wieder. Gemessen an der Klasse, die das
   Rollskript setzt, nicht am Bild: die Blende dauert, die Klasse nicht. */
async function probeZeileBeimLesen(page, wo) {
  const weg = () => page.evaluate(() => document.querySelector('#topbar').classList.contains('snav--sub-weg'));
  const warte = (soll) => page.waitForFunction((s) => document.querySelector('#topbar').classList.contains('snav--sub-weg') === s, soll, { timeout: 2000 }).then(() => true, () => false);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  if (await weg()) return `${wo}: die Zeile unter der Kopfleiste ist ganz oben schon weg`;
  await page.evaluate(() => window.scrollTo(0, 900));
  if (!(await warte(true))) return `${wo}: beim Herunterrollen bleibt die Zeile unter der Kopfleiste stehen (P47)`;
  await page.evaluate(() => window.scrollBy(0, -200));
  if (!(await warte(false))) return `${wo}: ein Stueck nach oben kommt die Zeile unter der Kopfleiste nicht wieder (P47)`;
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  return null;
}

async function probeCraftingSync(page) {
  const pfad = new URL(page.url()).pathname;
  const ziel = await page.evaluate(async () => {
    const src = document.querySelector('script[src*="account-lite"]')?.src;
    if (!src) return null;
    const t = await (await fetch(src)).text();
    const key = t.match(/STORE\s*=\s*'(sb-[a-z0-9]+-auth-token)'/);
    const url = t.match(/SB_URL\s*=\s*'(https:\/\/[a-z0-9.-]+)'/);
    return key && url ? { key: key[1], url: url[1] } : null;
  });
  if (!ziel) return 'Crafting-Planer: account-lite.js nennt keinen Sitzungsschluessel';
  const texte = new Map();
  // Alle Abweichungen sammeln, nicht nur die erste: der gemeldete Fall
  // (synced mit beiden Aktionen) soll im Protokoll stehen, auch wenn schon
  // local scheitert.
  const probleme = [];
  for (const breite of SYNC_BREITEN) {
    for (const z of SYNC_ZUSTAENDE) {
      const ctx = await page.context().browser().newContext({
        viewport: { width: breite, height: 740 }, colorScheme: 'dark', ignoreHTTPSErrors: true, extraHTTPHeaders: GATE_BYPASS_HEADERS,
      });
      try {
        await ctx.route('**/*', (route) => {
          const u = route.request().url();
          if (u.startsWith(BASE)) return route.continue();
          if (!u.startsWith(ziel.url)) return route.abort();
          if (/\/rest\/v1\/crafting_entries/.test(u)) {
            if (z.lesen === 'haengt') return undefined; // nie beantwortet: der Abgleich laeuft
            return route.fulfill({ status: z.lesen, contentType: 'application/json', body: z.lesen === 200 ? '[]' : '{}' });
          }
          // Profil, Rolle, Puls, Zaehler am Konto-Knopf: leer und gut.
          return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
        });
        await ctx.addInitScript(([key, mit]) => {
          try {
            localStorage.setItem('vb.help.seen', '{"all":1}'); // Erstbesuch-Hilfe wegraeumen
            if (mit) {
              localStorage.setItem(key, JSON.stringify({
                access_token: 'smoke', refresh_token: 'smoke', token_type: 'bearer',
                expires_at: Math.floor(Date.now() / 1000) + 3600,
                user: { id: '00000000-0000-4000-8000-00000000c0de' },
              }));
            }
          } catch { /* ohne Ablage bleibt der Planer lokal, und die Probe sagt es */ }
        }, [ziel.key, z.sitzung]);
        const p = await ctx.newPage();
        await p.goto(BASE + pfad, { waitUntil: 'domcontentloaded', timeout: 30000 });
        const da = await p.waitForFunction((st) => {
          const h = [...document.querySelectorAll('.cdb-sync')];
          return h.length > 0 && h.every((x) => x.dataset.state === st);
        }, z.state, { timeout: 15000 }).then(() => true, () => false);
        const wo = `${breite} px, ${z.state}`;
        if (!da) {
          const st = await p.evaluate(() => [...document.querySelectorAll('.cdb-sync')].map((x) => x.dataset.state).join('/'));
          probleme.push(`${wo}: die Konto-Anzeige erreicht den Zustand nicht (steht auf "${st}")`);
          continue;
        }
        // Den Planer oeffnen, wo er zu ist (am Telefon die Leiste unten): seine
        // Anzeige soll so gemessen werden, wie man sie sieht. Am Schreibtisch
        // steht er als Spalte offen, der Knopf ist dort nicht zu sehen. Fehlt
        // der Knopf auch am Telefon, bleibt der Planer zu, und die Anzeige
        // darin faellt unten als „nicht zu sehen“ auf.
        // Der Auftakt blendet Leiste und Planer-Spalte ein (gut eine Sekunde,
        // die Spalte beginnt bei Deckkraft 0). Am Schreibtisch misst die Probe
        // ohne Klick; ein Zustand, der sofort erreicht ist (synced), fiele
        // sonst in die Einblendung und gaelte als „nicht zu sehen“.
        if (!(await auftaktVorbei(p))) {
          probleme.push(`${wo}: der Auftakt endet nicht (${AUFTAKT_HAENGT})`);
          continue;
        }
        const planerKnopf = p.locator('#cdb-planner-open');
        if (await planerKnopf.isVisible()) {
          await planerKnopf.click({ timeout: 15000 });
          await p.waitForTimeout(400);
        }
        // zu ist SICHTBAR (oben), die eine Bestimmung dieses Skripts.
        const anzeigen = await mitSichtbar(p, (_, zu) => [...document.querySelectorAll('.cdb-sync')].map((h) => ({
          wo: h.classList.contains('cdb-sync--drawer') ? 'Planer' : 'Kopfleiste',
          state: h.dataset.state,
          text: (h.querySelector('.cdb-sync__txt')?.textContent ?? '').trim(),
          zu: zu(h),
          login: zu(h.querySelector('.cdb-sync__login')),
          retry: zu(h.querySelector('.cdb-sync__retry')),
        })));
        if (anzeigen.length !== 2) { probleme.push(`${wo}: ${anzeigen.length} Konto-Anzeigen statt 2 (Kopfleiste und Planer)`); continue; }
        for (const a of anzeigen) {
          const hier = `${wo}, ${a.wo}`;
          // Die Anzeige steht einmal, im Planer (dort liegt, was gespeichert
          // wird). In der Kopfleiste meldet sich nur ein Fehler, und nur
          // unter 1180 px: darueber steht der Planer als Spalte daneben.
          // Eine zu Recht verborgene Anzeige zaehlt als geprueft.
          const sollZu = a.wo === 'Planer' || (z.state === 'error' && breite < 1180);
          if (!sollZu) {
            if (a.zu) { probleme.push(`${hier}: die Konto-Anzeige steht ein zweites Mal in der Kopfleiste („${a.text}"), dort meldet sich nur ein Fehler unter 1180 px`); continue; }
            syncAnzeigen++;
            continue;
          }
          if (!a.zu) { probleme.push(`${hier}: die Konto-Anzeige ist nicht zu sehen`); continue; }
          if (!a.text) { probleme.push(`${hier}: die Konto-Anzeige hat keinen Text`); continue; }
          if (a.login !== z.login || a.retry !== z.retry) {
            const zeigt = [a.login && '„Anmelden"', a.retry && '„Erneut versuchen"'].filter(Boolean).join(' und ') || 'keine Aktion';
            const soll = [z.login && '„Anmelden"', z.retry && '„Erneut versuchen"'].filter(Boolean).join(' und ') || 'keine Aktion';
            probleme.push(`${hier}: „${a.text}" zeigt ${zeigt}, erwartet ${soll}`);
            continue;
          }
          const vorher = texte.get(z.state);
          if (vorher && vorher !== a.text) { probleme.push(`${hier}: Text „${a.text}", an anderer Stelle im selben Zustand „${vorher}"`); continue; }
          texte.set(z.state, a.text);
          syncAnzeigen++;
        }
      } finally {
        await ctx.close();
      }
    }
  }
  if (!probleme.length && new Set(texte.values()).size !== SYNC_ZUSTAENDE.length)
    probleme.push(`verschiedene Zustaende teilen sich einen Text (${[...texte].map(([k, v]) => `${k}=„${v}"`).join(', ')})`);
  if (!probleme.length) return null;
  return `Crafting-Planer, ${probleme.length} Abweichung(en): ${probleme.join(' | ')}`;
}

/* Der Auftakt der Werkbank ist vorbei, wenn #cdb die Klasse wb-auftakt
   verloren hat (crafting-app.js nimmt sie 1300 ms mal --zt nach dem Start
   des Skripts weg, seit Runde 8 also nach knapp zwei Sekunden). Solange sie
   steht, verschiebt der Auftakt Leiste, Kacheln und Spalten um wenige Pixel,
   und die Seite setzt nichts neu an: weder das Raster nach einem
   Ansichtswechsel noch ein zurueckkehrender Reiter bekommt .is-frisch.
   Das gilt nach JEDEM frischen Laden, auch nach einem page.goto mitten in
   einer Probe. Wer danach misst oder .is-frisch erwartet, wartet deshalb
   hier, an der Bedingung und nicht an einer Zeit: wie lange die Schritte
   davor dauern, haengt an der Maschine (Anlass 15.11.2026: nach dem tiefen
   Link kam die Probe auf einem schnellen Runner vor dem Ende des Auftakts
   am Ansichtswechsel an und meldete ein fehlendes .is-frisch, obwohl die
   Seite in Ordnung war). false, wenn die Klasse nach der Frist noch steht. */
const AUFTAKT_FRIST = 6000;
const AUFTAKT_HAENGT = `#cdb traegt nach ${AUFTAKT_FRIST / 1000} s noch wb-auftakt`;
function auftaktVorbei(p) {
  return p.waitForFunction(() => !document.querySelector('#cdb.wb-auftakt'), null, { timeout: AUFTAKT_FRIST }).then(() => true, () => false);
}

/* Liegt etwas ueber dem ✕ der offenen Filter-Schublade? Gibt null zurueck,
   wenn das ✕ an seiner Mitte das oberste Element ist, sonst den Verdecker
   (Anlass 09.11.2026: die Site-Nav, z 9600, lag ueber der Schublade, 9250). */
async function kreuzVerdeckt(page) {
  return page.evaluate(() => {
    const x = document.querySelector('#cdb-filter-close');
    if (!x) return 'nichts (✕ fehlt)';
    const r = x.getBoundingClientRect();
    if (!r.width || !r.height) return 'nichts (✕ unsichtbar)';
    const oben = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (!oben || x.contains(oben)) return null;
    const nav = oben.closest('#topbar');
    return nav ? 'der Site-Nav' : `${oben.tagName}${oben.id ? '#' + oben.id : ''}${oben.className && typeof oben.className === 'string' ? '.' + oben.className.split(' ')[0] : ''}`;
  });
}

/* Die Crafting-Werkbank (Skizze 016-3; als Prototyp gebaut, seit Krisz'
   Abnahme am 13.11.2026 die Crafting-Seite). Am Schreibtisch steht
   das Rezept als feste Mitte neben der Liste und der Planer als Spalte
   rechts; Waehlen, Schliessen und ein tiefer Link muessen dort ohne Dialog
   gehen. Seit der zweiten Runde (11.11.2026) traegt sie Kacheln,
   Bedienleiste und Rezeptfenster der bisherigen Seite: die Leiste steht
   ueber allen Spalten, und auf hohen Fenstern passen die drei Spalten
   darunter ins Bild, ohne dass beim Weiterrollen etwas ueberdeckt wird.
   Am Telefon ist die Mitte zu, ein Antippen oeffnet das Fenster der
   bisherigen Seite, ✕ fuehrt zurueck, und der Planer sitzt als Leiste
   unten. Seit der dritten Runde (Krisz 11.11.2026: „das tool die ganze
   seite füllt, überschrift und sowas brauchen wir eig gar nicht“) steht
   kein Kopfband mehr darueber, die Werkbank nimmt die Breite, die Spalten
   reichen bis an den unteren Rand, und die Hilfe ist eine Tafel, die
   nichts schiebt. Gemessen an Lage und Inhalt, nicht am Markup.
   Vierte Runde (Krisz 11.11.2026: „das design auf dem höchsten niveou“,
   „grafik ui animations“): jede Kachel traegt das Zeichen ihrer Bauteilart,
   das Rezept hat einen Kopf mit Emblem und Kennwerten, der Regler bewegt
   Wert und Balken an Ort und Stelle, beim Rollen bleibt eine kleine Leiste
   mit dem Namen stehen, und der Planer zaehlt mit. Der Auftakt beim Laden
   muss enden, bevor gemessen wird. */
const WB_MIN_ZEICHEN = 20; // verschiedene Zeichen der Bauteilart, gemessen 26 am 11.11.2026
const WB_PLANER_VOLL = 12; // so viele Zeilen braucht der Planer, damit seine Spalte bei 740 px Hoehe rollt
const WB_NAV_FREI = 68; // Freiraum unter der Kopfleiste ohne Zurueck-Marke (--nav-h, SiteNav.astro)
async function probeWerkbank(page) {
  const kasten = (p, sel) => p.locator(sel).first().boundingBox();
  const zuSehen = (p, sel) => p.locator(sel).first().isVisible().catch(() => false);
  const bpi = (p) => new URL(p.url()).searchParams.get('bpi');
  const wahl = (p) => p.$$eval('#cdb-grid .cbp.is-sel', (c) => c.map((x) => x.dataset.i));
  const titel = async (p) => ((await p.locator('#cdb-modal .cbm__name').first().innerText().catch(() => '')) || '').trim();
  // Wartet, bis in sel nichts Endliches mehr laeuft (Auftritt, Uebergang);
  // was endlos dreht, zaehlt nicht. false, wenn es nach ms noch laeuft.
  const ruht = (p, sel, ms = 3000) => p.waitForFunction((s) => {
    const e = document.querySelector(s);
    return !!e && e.getAnimations({ subtree: true }).every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity);
  }, sel, { timeout: ms }).then(() => true, () => false);

  // Der Auftakt verschiebt Leiste, Kacheln und Spalten fuer eine gute
  // Sekunde um wenige Pixel; gemessen wird danach. Bleibt die Klasse
  // haengen, spielte er bei jedem Sortieren und Filtern neu.
  if (!(await auftaktVorbei(page))) return `Werkbank 1280 px: der Auftakt endet nicht (${AUFTAKT_HAENGT})`;
  // 1. Schreibtisch (1280 px): Liste | leere Mitte | Planer.
  if (!(await zuSehen(page, '#cdb-modal .cdb-wb-leer'))) return 'Werkbank 1280 px: die leere Mitte („Rezept waehlen“) ist nicht zu sehen';
  // Der Zaehler ueber der Liste nennt, was in der Liste steht: beide Zahlen
  // sind die der Kacheln (Runde 6: „1.626 / 1634“, die Gesamtzahl kam aus
  // der Datenbank samt der acht Blueprints ohne Item).
  const zaehler = await page.evaluate(() => {
    const ziffern = (t) => (t || '').replace(/\D/g, '');
    const zeile = document.querySelector('.cdb-count-row');
    return {
      karten: document.querySelectorAll('#cdb-grid .cbp').length,
      zeigt: ziffern(document.querySelector('#cdb-count')?.textContent),
      von: ziffern(((zeile ? zeile.textContent : '').split('/')[1] || '')),
      band: ziffern(document.querySelector('.cr-about .qbar b')?.textContent),
    };
  });
  if (zaehler.zeigt !== String(zaehler.karten) || zaehler.von !== String(zaehler.karten))
    return `Werkbank 1280 px: der Zaehler nennt „${zaehler.zeigt} / ${zaehler.von}“, in der Liste stehen ${zaehler.karten} Kacheln`;
  // Die Kennzahl „Blueprints“ unter dem Werkzeug ist dieselbe Zahl: bis
  // 14.11.2026 stand dort der Spielbestand (1634) unter „1.626 / 1.626“.
  if (zaehler.band !== String(zaehler.karten))
    return `Werkbank 1280 px: unter dem Werkzeug steht „Blueprints ${zaehler.band}“, in der Liste stehen ${zaehler.karten} Kacheln`;
  // Runde 7: die Farbe der Gruppe (Vehiclegear blau, Ammo gelb) haengt an
  // data-cat. Das setzte bis dahin erst das Skript: der erste Blick malte
  // alle Kacheln orange, ein Drittel faerbte sich um, sobald es lief. Jetzt
  // traegt das ausgelieferte Markup es selbst, bei genau den Kacheln, die das
  // Skript so einordnet (es liest die Gruppe aus dem Text der Kachel).
  const farbe = await page.evaluate(async () => {
    const roh = await fetch(location.pathname, { cache: 'no-store' }).then((r) => r.text());
    return {
      imMarkup: (roh.match(/<article\b[^>]*\bclass="cbp[ "][^>]*\bdata-cat="(?:Vehiclegear|Ammo)"/g) || []).length,
      imBild: [...document.querySelectorAll('#cdb-grid .cbp')].filter((k) => k.dataset.cat === 'Vehiclegear' || k.dataset.cat === 'Ammo').length,
    };
  });
  if (!farbe.imBild) return 'Werkbank 1280 px: keine Kachel der Gruppen Vehiclegear oder Ammo, die Probe kann die Farbe im Markup nicht pruefen';
  if (farbe.imMarkup !== farbe.imBild)
    return `Werkbank 1280 px: ${farbe.imBild} Kacheln tragen eine Gruppenfarbe, im ausgelieferten Markup steht sie nur bei ${farbe.imMarkup} (der Rest faerbt sich um, sobald das Skript laeuft)`;
  const liste = await kasten(page, '#cdb-grid');
  const mitte = await kasten(page, '#cdb-modal .cdb-modal__box');
  const planer = await kasten(page, '#cdb-planner');
  if (!liste || !mitte || !planer) return `Werkbank 1280 px: Spalten fehlen (Liste ${!!liste}, Mitte ${!!mitte}, Planer ${!!planer})`;
  if (!(liste.x + liste.width <= mitte.x + 1 && mitte.x + mitte.width <= planer.x + 1))
    return `Werkbank 1280 px: die Spalten stehen nicht nebeneinander (Liste x=${Math.round(liste.x)}, Mitte x=${Math.round(mitte.x)}, Planer x=${Math.round(planer.x)})`;
  if (mitte.width < 300) return `Werkbank 1280 px: die Mitte ist nur ${Math.round(mitte.width)} px breit`;
  if (await zuSehen(page, '#cdb-planner-open')) return 'Werkbank 1280 px: der Planer-Knopf steht noch da, obwohl der Planer eine Spalte ist';
  // Der Speicherstand steht einmal, im Planer; die Anzeige in der Leiste ist
  // ausgeblendet. Was zu sehen ist, muss Aenderungen auch ansagen: bis
  // 14.11.2026 trug nur die ausgeblendete Anzeige aria-live, ein Fehler beim
  // Speichern blieb fuer Vorleser stumm (Hinweis von CodeRabbit an #367).
  // Zu sehen heisst nicht erreichbar: der Planer ist als Schublade gebaut und
  // traegt im Markup aria-hidden="true"; crafting-app.js stellt es erst um,
  // wenn er als Spalte steht. Bliebe das aus, stuende die Anzeige im Bild,
  // und Vorleser kaemen nicht hin (zweiter Hinweis von CodeRabbit an #367).
  const speicher = await mitSichtbar(page, (_, da) => [...document.querySelectorAll('.cdb-sync')].filter((h) => da(h)).map((h) => {
    const zu = h.closest('[aria-hidden="true"], [inert]');
    return { live: h.getAttribute('aria-live') || '', zu: zu ? `${zu.id ? '#' + zu.id : zu.tagName.toLowerCase()} traegt ${zu.hasAttribute('inert') ? 'inert' : 'aria-hidden="true"'}` : '' };
  }));
  if (speicher.length !== 1) return `Werkbank 1280 px: ${speicher.length} Speicheranzeigen zu sehen statt einer (im Planer)`;
  if (speicher[0].live !== 'polite') return `Werkbank 1280 px: die sichtbare Speicheranzeige sagt Aenderungen nicht an (aria-live „${speicher[0].live}“ statt polite)`;
  if (speicher[0].zu) return `Werkbank 1280 px: die sichtbare Speicheranzeige ist fuer Vorleser nicht erreichbar (${speicher[0].zu})`;
  // Die Werkbank fuellt die Seite: kein Kopfband (die Ueberschrift bleibt
  // fuer Vorleser im Dokument), die Reiterzeile direkt unter der Kopfleiste,
  // die Werkbank ueber die Breite, und Liste, Mitte und Planer enden am
  // unteren Rand des Fensters (hohes Fenster, nichts gerollt).
  const fuellt = await mitSichtbar(page, (_, da) => {
    const r = (sel) => { const e = document.querySelector(sel); return e ? e.getBoundingClientRect() : null; };
    const kopf = r('main .hero'), h1 = document.querySelector('main h1'), tabs = r('.cdb-tabs'), cdb = r('#cdb');
    const spalten = { Liste: r('#cdb-grid'), Mitte: r('#cdb-modal .cdb-modal__box'), Planer: r('#cdb-planner') };
    const marke = [...document.querySelectorAll('#topbar .snav__back')].find((a) => da(a));
    return {
      rollt: Math.round(window.scrollY), hoehe: innerHeight, breite: document.documentElement.clientWidth,
      nav: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 68,
      marke: marke ? marke.textContent.replace(/\s+/g, ' ').trim() || '←' : '',
      kopf: kopf ? Math.round(kopf.width * kopf.height) : 0,
      foto: !!document.querySelector('main .hero__photo[style*="background-image"]'),
      h1: h1 ? h1.textContent.trim() : '',
      tabsOben: tabs ? Math.round(tabs.top) : -1,
      rand: cdb ? [Math.round(cdb.left), Math.round(document.documentElement.clientWidth - cdb.right)] : [-1, -1],
      unten: Object.entries(spalten).map(([n, k]) => [n, k ? Math.round(k.bottom) : -1]),
    };
  });
  if (fuellt.kopf > 4 || fuellt.foto) return `Werkbank 1280 px: das Kopfband steht noch ueber dem Werkzeug (Flaeche ${fuellt.kopf} px², Foto ${fuellt.foto})`;
  if (!/Crafting/.test(fuellt.h1)) return `Werkbank 1280 px: die Ueberschrift fehlt im Dokument (h1 „${fuellt.h1}“), Vorleser haetten keinen Seitentitel`;
  // Die Zurueck-Marke („← ALPHA 4.10.2“) steht in der Werkbank nicht mehr
  // unter der Kopfleiste (Krisz 11.11.2026 23:44 UTC „Kann weg“), und ihr
  // Platz ist nicht mehr freigehalten: --nav-h bleibt bei 68 px.
  if (fuellt.marke) return `Werkbank 1280 px: unter der Kopfleiste steht noch die Zurueck-Marke („${fuellt.marke}“)`;
  if (fuellt.nav > WB_NAV_FREI) return `Werkbank 1280 px: unter der Kopfleiste sind ${fuellt.nav} px freigehalten statt ${WB_NAV_FREI} (Platz der Zurueck-Marke)`;
  if (fuellt.rollt === 0 && fuellt.tabsOben > fuellt.nav + 24) return `Werkbank 1280 px: zwischen Kopfleiste (${fuellt.nav} px) und Werkzeug (Reiter bei ${fuellt.tabsOben} px) liegt noch etwas`;
  if (fuellt.rand[0] > 40 || fuellt.rand[1] > 40) return `Werkbank 1280 px: die Werkbank nutzt die Breite nicht (Rand links ${fuellt.rand[0]} px, rechts ${fuellt.rand[1]} px)`;
  const kurz = fuellt.unten.filter(([, u]) => u < fuellt.hoehe - 40 || u > fuellt.hoehe + 1);
  if (fuellt.rollt === 0 && kurz.length)
    return `Werkbank 1280 px: die Spalten enden nicht am unteren Rand (${fuellt.hoehe} px): ${kurz.map(([n, u]) => `${n} bei ${u}`).join(', ')}`;
  // Bei 1280 px bliebe eine Breitengrenze oberhalb von etwa 1200 px
  // unbemerkt (Hinweis von CodeRabbit an #349): dieselbe Messung noch einmal
  // bei 1920 px, danach zurueck auf die Groesse der Variante.
  const fenster = page.viewportSize();
  const zweiBilder = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  await page.setViewportSize({ width: 1920, height: fenster.height });
  await zweiBilder();
  const breit = await page.evaluate(() => {
    const c = document.querySelector('#cdb').getBoundingClientRect();
    return [Math.round(c.left), Math.round(document.documentElement.clientWidth - c.right)];
  });
  await page.setViewportSize(fenster);
  await zweiBilder();
  if (breit[0] > 40 || breit[1] > 40) return `Werkbank 1920 px: die Werkbank nutzt die Breite nicht (Rand links ${breit[0]} px, rechts ${breit[1]} px)`;
  // Jede Kachel traegt das Zeichen ihrer Bauteilart (data-g), und der Stil
  // kennt zu jeder Art ein Bild (Maske am Kopf der Kachel).
  const zeichen = await page.evaluate(() => {
    const k = [...document.querySelectorAll('#cdb-grid .cbp')];
    const mit = k.filter((c) => c.dataset.g);
    const arten = [...new Set(mit.map((c) => c.dataset.g))];
    const ohneBild = arten.filter((g) => {
      const kopf = mit.find((c) => c.dataset.g === g).querySelector('.cbp__top');
      const st = kopf ? getComputedStyle(kopf, '::after') : null;
      return !st || !/^url\(/.test(st.maskImage || st.webkitMaskImage || '');
    });
    return { alle: k.length, mit: mit.length, arten: arten.length, ohneBild };
  });
  if (zeichen.mit < zeichen.alle) return `Werkbank 1280 px: ${zeichen.alle - zeichen.mit} von ${zeichen.alle} Kacheln tragen kein Zeichen der Bauteilart (data-g)`;
  if (zeichen.arten < WB_MIN_ZEICHEN) return `Werkbank 1280 px: nur ${zeichen.arten} verschiedene Zeichen der Bauteilart (Klinke ${WB_MIN_ZEICHEN})`;
  if (zeichen.ohneBild.length) return `Werkbank 1280 px: zu ${zeichen.ohneBild.length} Bauteilart(en) fehlt das Bild im Stil (${zeichen.ohneBild.slice(0, 5).join(', ')})`;
  // Die Hilfe ist eine Tafel ueber den Spalten: sie schiebt nichts, und ein
  // Klick daneben schliesst sie. Beim ersten Besuch steht sie schon offen
  // (tool-help.js), sonst oeffnet die Probe sie selbst.
  const hilfe = '#cdb-tab-db-content > .tool-help';
  const mitteOben = async () => Math.round((await kasten(page, '#cdb-modal .cdb-modal__box')).y);
  if (!(await page.$eval(hilfe, (d) => d.open))) await page.locator(`${hilfe} > summary`).click();
  const tafel = await page.$eval(hilfe, (d) => ({ offen: d.open, hoehe: Math.round(d.querySelector('.tool-help__body').getBoundingClientRect().height) }));
  if (!tafel.offen || tafel.hoehe < 60) return `Werkbank 1280 px: die Hilfe geht nicht auf (offen ${tafel.offen}, ${tafel.hoehe} px hoch)`;
  const mitHilfe = await mitteOben();
  await page.locator('.cdb-count-row').click();
  if (await page.$eval(hilfe, (d) => d.open)) return 'Werkbank 1280 px: ein Klick neben die Hilfe schliesst sie nicht';
  if ((await mitteOben()) !== mitHilfe) return `Werkbank 1280 px: die offene Hilfe schiebt die Spalten (Mitte offen bei ${mitHilfe}, zu bei ${await mitteOben()} px)`;
  // „Elemente erklaeren“ per Tastatur: die Tafel schliesst sich und nimmt
  // den Knopf mit. Der Fokus muss dann auf der Zeile der Hilfe stehen, nicht
  // auf <body> (Hinweis von CodeRabbit an #349). Esc beendet den Modus
  // wieder, damit die weiteren Schritte ohne Erklaerblasen laufen.
  await page.locator(`${hilfe} > summary`).click();
  await page.locator(`${hilfe} .js-tool-help`).focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(80);
  const erkl = await page.$eval(hilfe, (d) => ({
    offen: d.open, an: d.querySelector('.js-tool-help').getAttribute('aria-pressed'),
    fokus: document.activeElement === d.querySelector('summary') ? 'summary' : (document.activeElement ? document.activeElement.tagName.toLowerCase() : 'nichts'),
  }));
  await page.keyboard.press('Escape');
  const erklAus = await page.$eval(`${hilfe} .js-tool-help`, (b) => b.getAttribute('aria-pressed'));
  if (erkl.an !== 'true' || erkl.offen) return `Werkbank 1280 px: „Elemente erklaeren“ per Tastatur schaltet nicht um oder laesst die Tafel offen (aria-pressed ${erkl.an}, offen ${erkl.offen})`;
  if (erkl.fokus !== 'summary') return `Werkbank 1280 px: nach „Elemente erklaeren“ per Tastatur steht der Fokus auf <${erkl.fokus}> statt auf der Zeile der Hilfe`;
  if (erklAus !== 'false') return `Werkbank 1280 px: Esc beendet „Elemente erklaeren“ nicht (aria-pressed ${erklAus})`;
  // Bedienleiste wie auf der bisherigen Seite: eine Zeile ueber allen
  // Spalten, mit Raster/Liste-Umschalter; die Liste zeigt Kacheln.
  const leiste = await kasten(page, '.cdb-bar');
  if (!leiste || leiste.x > liste.x + 1 || leiste.x + leiste.width < planer.x + planer.width - 1 || leiste.y + leiste.height > mitte.y + 1)
    return `Werkbank 1280 px: die Bedienleiste steht nicht ueber allen Spalten (${leiste ? `x=${Math.round(leiste.x)}, b=${Math.round(leiste.width)}, unten ${Math.round(leiste.y + leiste.height)}, Mitte oben ${Math.round(mitte.y)}` : 'fehlt'})`;
  if (!(await zuSehen(page, '.cdb-viewtog'))) return 'Werkbank 1280 px: der Raster/Liste-Umschalter fehlt';
  // Der Umschalter muss auch schalten (Hinweis von CodeRabbit an #339):
  // Liste, dann Raster, danach der Stand von vorher (er wird gespeichert).
  const ansicht = () => page.evaluate(() => ({
    liste: !!document.querySelector('#cdb-grid')?.classList.contains('is-list'),
    gedrueckt: [...document.querySelectorAll('.cdb-view')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.view).join(','),
  }));
  const vorher = await ansicht();
  for (const v of ['list', 'grid']) {
    await page.locator(`.cdb-view[data-view="${v}"]`).click();
    const a = await ansicht();
    if (a.liste !== (v === 'list') || a.gedrueckt !== v)
      return `Werkbank 1280 px: der Raster/Liste-Umschalter schaltet nicht auf ${v === 'list' ? 'Liste' : 'Raster'} (is-list ${a.liste}, gedrueckt „${a.gedrueckt}“)`;
  }
  if (vorher.liste) await page.locator('.cdb-view[data-view="list"]').click();
  if (!(await zuSehen(page, '#cdb-grid .cbp >> nth=0 >> .cbp__res'))) return 'Werkbank 1280 px: die Kacheln zeigen keine Ressourcen (kompakte Zeilen statt Kacheln?)';
  // Filter: Schublade von links. Geschlossen weder fokussierbar noch
  // vorlesbar (inert), offen bedienbar, Esc schliesst.
  const inert = () => page.$eval('#cdb-sidebar', (el) => el.inert === true);
  if (!(await inert())) return 'Werkbank 1280 px: die geschlossene Filter-Schublade ist nicht inert (per Tab erreichbar)';
  await page.locator('#cdb-filter-toggle').click();
  await page.waitForTimeout(400);
  const fk = await kasten(page, '#cdb-sidebar');
  if ((await inert()) || !fk || fk.x < -1) return `Werkbank 1280 px: die Filter-Schublade oeffnet nicht (x=${fk ? Math.round(fk.x) : '?'}, inert ${await inert()})`;
  // Der Fokus geht mit hinein (offcanvas.js setup); blieb er auf dem Knopf
  // hinter dem Verdunkler, lief inert noch, als fokussiert wurde.
  const fokus = await page.evaluate(() => {
    const a = document.activeElement;
    return { drin: !!document.querySelector('#cdb-sidebar')?.contains(a), wo: a ? a.tagName + (a.id ? '#' + a.id : '') : '-' };
  });
  if (!fokus.drin) return `Werkbank 1280 px: beim Oeffnen der Filter bleibt der Fokus draussen (${fokus.wo})`;
  const deckt = await kreuzVerdeckt(page);
  if (deckt) return `Werkbank 1280 px: das ✕ der Filter-Schublade liegt unter ${deckt}`;
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  if (!(await inert())) return 'Werkbank 1280 px: Esc schliesst die Filter-Schublade nicht';
  // Fuss der Schublade (Runde 6): „N anzeigen“ nennt die Treffer der
  // laufenden Auswahl, steht buendig am unteren Rand (auch wenn die Filter
  // darueber rollen) und schliesst die Schublade.
  await page.locator('#cdb-filter-toggle').click();
  await page.waitForTimeout(400);
  const fuss = () => page.evaluate(() => {
    const k = document.querySelector('#cdb-filter-show'), lade = document.querySelector('#cdb-sidebar');
    if (!k) return null;
    const f = k.closest('.cdb-side-ft').getBoundingClientRect(), l = lade.getBoundingClientRect();
    return {
      zahl: k.textContent.replace(/\D/g, ''), luft: Math.round(l.bottom - f.bottom),
      sichtbar: document.querySelectorAll('#cdb-grid .cbp:not([hidden])').length, rollt: lade.scrollHeight - lade.clientHeight,
    };
  });
  const fuss0 = await fuss();
  if (!fuss0) return 'Werkbank 1280 px: der Filter-Schublade fehlt der Fuss mit „N anzeigen“ (#cdb-filter-show)';
  if (fuss0.zahl !== String(fuss0.sichtbar)) return `Werkbank 1280 px: der Fuss der Filter nennt ${fuss0.zahl || 'keine Zahl'}, in der Liste stehen ${fuss0.sichtbar} Kacheln`;
  if (Math.abs(fuss0.luft) > 1) return `Werkbank 1280 px: der Fuss der Filter steht nicht am unteren Rand der Schublade (${fuss0.luft} px Abstand, die Filter rollen ${fuss0.rollt} px)`;
  await page.$eval('#cdb-sidebar .cdb-cat', (c) => c.click());
  await page.waitForTimeout(150);
  const fuss1 = await fuss();
  if (fuss1.sichtbar >= fuss0.sichtbar || fuss1.zahl !== String(fuss1.sichtbar))
    return `Werkbank 1280 px: nach dem Ankreuzen einer Kategorie nennt der Fuss der Filter ${fuss1.zahl}, in der Liste stehen ${fuss1.sichtbar} von ${fuss0.sichtbar} Kacheln`;
  await page.locator('#cdb-filter-show').click();
  await page.waitForTimeout(400);
  if (!(await inert())) return 'Werkbank 1280 px: „N anzeigen“ schliesst die Filter-Schublade nicht';
  // Leere Liste (Runde 6): eine Suche ohne Treffer zeigt einen Hinweis mit
  // einem Knopf, der Suche und Filter zuruecksetzt und den Fokus ins
  // Suchfeld legt. Die Kategorie von eben ist dabei noch angekreuzt.
  await page.locator('#cdb-search').fill('xqzvxqzv');
  await page.waitForTimeout(250);
  const ohne = await mitSichtbar(page, (_, da) => ({
    hinweis: da(document.querySelector('#cdb-empty')), knopf: da(document.querySelector('#cdb-empty-reset')),
    sichtbar: document.querySelectorAll('#cdb-grid .cbp:not([hidden])').length,
  }));
  if (ohne.sichtbar || !ohne.hinweis || !ohne.knopf)
    return `Werkbank 1280 px: eine Suche ohne Treffer zeigt ${ohne.sichtbar} Kacheln, Hinweis ${ohne.hinweis ? 'da' : 'fehlt'}, Knopf zum Zuruecksetzen ${ohne.knopf ? 'da' : 'fehlt'}`;
  await page.locator('#cdb-empty-reset').click();
  await page.waitForTimeout(250);
  const wieder = await mitSichtbar(page, (_, da) => ({
    hinweis: da(document.querySelector('#cdb-empty')), suche: document.querySelector('#cdb-search').value,
    sichtbar: document.querySelectorAll('#cdb-grid .cbp:not([hidden])').length, alle: document.querySelectorAll('#cdb-grid .cbp').length,
    angekreuzt: document.querySelectorAll('#cdb-sidebar input[type="checkbox"]:checked').length,
    fokus: document.activeElement === document.querySelector('#cdb-search'),
  }));
  if (wieder.hinweis || wieder.suche || wieder.angekreuzt || wieder.sichtbar !== wieder.alle)
    return `Werkbank 1280 px: der Knopf in der leeren Liste setzt nicht alles zurueck (Suche „${wieder.suche}“, ${wieder.angekreuzt} Filter angekreuzt, ${wieder.sichtbar} von ${wieder.alle} Kacheln)`;
  if (!wieder.fokus) return 'Werkbank 1280 px: nach dem Zuruecksetzen aus der leeren Liste steht der Fokus nicht im Suchfeld';

  // Waehlen: die zweite Karte (die erste koennte zufaellig schon passen).
  const karte = page.locator('#cdb-grid .cbp').nth(1);
  const i = await karte.getAttribute('data-i');
  const name = ((await karte.locator('.cbp__name').textContent()) || '').trim();
  await karte.scrollIntoViewIfNeeded();
  const y0 = await page.evaluate(() => window.scrollY);
  await karte.locator('.cbp__name').click();
  await page.waitForTimeout(250);
  const y1 = await page.evaluate(() => window.scrollY);
  if (Math.abs(y1 - y0) > 2) return `Werkbank 1280 px: das Waehlen schiebt die Seite um ${Math.round(y1 - y0)} px`;
  if (await page.locator('#cdb-modal [aria-modal="true"]').count())
    return 'Werkbank 1280 px: das Rezept steht als Dialog statt als Mitte (aria-modal)';
  const t1 = await titel(page);
  if (t1 !== name) return `Werkbank 1280 px: nach Klick auf „${name}“ zeigt die Mitte „${t1 || 'nichts'}“`;
  if (JSON.stringify(await wahl(page)) !== JSON.stringify([i])) return `Werkbank 1280 px: markiert sind Karten ${JSON.stringify(await wahl(page))}, erwartet ["${i}"]`;
  if (bpi(page) !== i) return `Werkbank 1280 px: die Adresse traegt bpi=${bpi(page)}, erwartet ${i}`;
  const gesperrt = await page.evaluate(() => getComputedStyle(document.body).overflow === 'hidden' || document.body.style.position === 'fixed' || document.documentElement.classList.contains('is-locked'));
  if (gesperrt) return 'Werkbank 1280 px: mit gewaehltem Rezept laesst sich die Seite nicht mehr scrollen';
  // Passform (hohes Fenster, die Liste rollt fuer sich): steht die Leiste
  // direkt unter der Kopfleiste, liegen Liste, Mitte und Planer ganz im
  // Bild. Rollt die Seite weiter, wandert alles gemeinsam; die Leiste legt
  // sich nicht ueber die Mitte (so sah es aus, als sie klebte).
  const passt = await page.evaluate(async () => {
    const bild = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 68;
    const bar = document.querySelector('.cdb-bar');
    // instant: die Seite rollt sonst weich, und gemessen wuerde mitten im Lauf.
    window.scrollTo({ top: bar.getBoundingClientRect().top + window.scrollY - nav, behavior: 'instant' });
    await bild();
    const r = (sel) => document.querySelector(sel).getBoundingClientRect();
    const unten = r('.cdb-bar').bottom;
    const spalten = { Liste: r('#cdb-grid'), Mitte: r('#cdb-modal .cdb-modal__box'), Planer: r('#cdb-planner') };
    const raus = Object.entries(spalten).filter(([, k]) => k.top < unten - 1 || k.bottom > innerHeight + 1)
      .map(([n, k]) => `${n} ${Math.round(k.top)}–${Math.round(k.bottom)}`);
    window.scrollTo({ top: window.scrollY + 240, behavior: 'instant' });
    await bild();
    const deckt = r('.cdb-bar').bottom > r('#cdb-modal .cdb-modal__box').top + 1;
    window.scrollTo({ top: 0, behavior: 'instant' });
    await bild();
    return { raus, unten: Math.round(unten), hoehe: innerHeight, deckt };
  });
  if (passt.raus.length)
    return `Werkbank 1280 px: unter der Leiste (unten ${passt.unten} px) passen nicht alle Spalten ins Bild (${passt.hoehe} px hoch): ${passt.raus.join(', ')}`;
  if (passt.deckt) return 'Werkbank 1280 px: beim Weiterrollen legt sich die Bedienleiste ueber die Mitte';
  // Zum Planer: die Spalte rechnet sofort mit. Erst den Auftritt des Rezepts
  // abwarten: er schiebt die Zeile mit dem Knopf eine halbe Sekunde lang um
  // 10 px. Einen Zeigerklick auf ein bewegtes Element setzt Playwright neu
  // an und rollt es beim ersten ruhigen Versuch je nach Zaehler ans Ende,
  // in die Mitte oder an den Anfang (scrollIntoView). Gemessen an der Probe
  // ohne dieses Warten: nach zwei unruhigen Versuchen war die Mitte 44 px
  // gerollt, nach dreien 266 px, der Rezeptkopf damit weg, und die Probe der
  // kleinen Leiste weiter unten meldete sie als „schon ohne Rollen aktiv“.
  // Ein Fehlalarm, gesehen am 12.11.2026 einmal in rund siebzig Laeufen;
  // ein oder zwei unruhige Versuche gab es in fast jedem.
  if (!(await ruht(page, '#cdb-modal .cdb-modal__box')))
    return 'Werkbank 1280 px: der Auftritt des Rezepts endet nicht (nach 3 s bewegt sich in der Mitte noch etwas)';
  await page.locator('#cdb-modal .cbm__plan').first().click();
  const imPlaner = await page.locator('#cdb-plan-list .cdb-plan-item .pi__n').allInnerTexts();
  if (!imPlaner.map((s) => s.trim()).includes(name)) return `Werkbank 1280 px: „Zum Planer“ zeigt „${name}“ nicht in der Planer-Spalte (dort: ${JSON.stringify(imPlaner)})`;
  // Die Zeile traegt das Zeichen der Bauteilart, und der Zaehler am Kopf des
  // Planers nennt die Stueckzahl.
  const zeile = await page.evaluate(() => {
    const z = [...document.querySelectorAll('#cdb-plan-list .cdb-plan-item')];
    const n = document.querySelector('#wbp-n');
    return {
      ohneZeichen: z.filter((x) => !(x.querySelector('.wg') && x.querySelector('.wg').dataset.g)).length,
      stueck: z.reduce((s, x) => s + (parseInt(x.querySelector('.pi__ctrl span')?.textContent ?? '', 10) || 0), 0),
      zahl: n && !n.hidden && n.getBoundingClientRect().width > 0 ? n.textContent.trim() : '',
    };
  });
  if (zeile.ohneZeichen) return `Werkbank 1280 px: ${zeile.ohneZeichen} Zeile(n) im Planer ohne Zeichen der Bauteilart`;
  if (zeile.zahl !== String(zeile.stueck)) return `Werkbank 1280 px: der Zaehler am Planer-Kopf zeigt „${zeile.zahl}“, im Planer liegen ${zeile.stueck} Stueck`;
  // Rollt das Rezept, bleibt oben eine kleine Leiste mit Name und „Zum
  // Planer“ stehen; solange sie weg ist, ist sie inert (kein Tabulator-Halt
  // auf einem Knopf, den niemand sieht).
  const fest = await page.evaluate(async () => {
    const warte = () => new Promise((r) => setTimeout(r, 500));
    const box = document.querySelector('#cdb-modal .cdb-modal__box'), l = document.querySelector('#cdb-modal .wbr-fest__in');
    if (!l) return { fehlt: true };
    if (box.scrollHeight < box.clientHeight + 300) return { kurz: box.scrollHeight - box.clientHeight };
    const stand = () => ({ inert: l.inert === true, rollt: box.classList.contains('is-rollt'), deckt: +getComputedStyle(l).opacity, oben: Math.round(l.getBoundingClientRect().top - box.getBoundingClientRect().top) });
    const vor = stand();
    box.scrollTop = 300; await warte();
    const an = stand();
    const kn = l.querySelector('[data-plan]');
    const knopf = !!kn, text = (l.querySelector('.wbr-fest__n')?.textContent ?? '').trim();
    // „Zum Planer“ in der Leiste: die Bestaetigung steht am gedrueckten
    // Knopf, der im Rezept darunter ist weggerollt (Hinweis von CodeRabbit
    // an #349).
    if (kn) kn.click();
    await new Promise((r) => setTimeout(r, 60));
    const ok = !!kn && kn.classList.contains('is-ok');
    box.scrollTop = 0; await warte();
    return { vor, an, nach: stand(), knopf, text, ok };
  });
  if (fest.fehlt) return 'Werkbank 1280 px: dem Rezept fehlt die kleine Leiste fuer das Rollen (.wbr-fest)';
  if (fest.kurz != null) return `Werkbank 1280 px: das Rezept „${name}“ rollt nur ${fest.kurz} px, die Probe braucht ein laengeres`;
  if (!fest.vor.inert || fest.vor.rollt) return 'Werkbank 1280 px: die kleine Leiste ist schon ohne Rollen aktiv';
  if (fest.an.inert || !fest.an.rollt || fest.an.deckt < 0.95 || fest.an.oben < -2 || fest.an.oben > 8)
    return `Werkbank 1280 px: nach dem Rollen steht die kleine Leiste nicht oben in der Mitte (${JSON.stringify(fest.an)})`;
  if (fest.text !== name || !fest.knopf) return `Werkbank 1280 px: die kleine Leiste zeigt „${fest.text}“ statt „${name}“ oder traegt keinen Planer-Knopf`;
  if (!fest.nach.inert || fest.nach.rollt) return 'Werkbank 1280 px: zurueckgerollt bleibt die kleine Leiste stehen';
  if (!fest.ok) return 'Werkbank 1280 px: „Zum Planer“ in der kleinen Leiste bestaetigt nicht am gedrueckten Knopf (der im Rezept ist weggerollt)';
  // Planer per Tastatur: nach dem Neuzeichnen bleibt der Fokus auf demselben
  // Knopf. Verschwindet dessen Zeile (entfernt, oder von eins auf null
  // gezaehlt), geht er auf die nachgerueckte Zeile, im leeren Planer auf den
  // Hinweis, nie auf <body> (Hinweis von CodeRabbit an #349). Dazu kommen
  // zwei weitere Rezepte in den Planer; am Ende ist er leer.
  await page.$$eval('#cdb-grid .cbp .cbp__add', (b) => b.slice(3, 5).forEach((x) => x.click()));
  const planerFokus = () => page.evaluate(() => {
    const a = document.activeElement, z = [...document.querySelectorAll('#cdb-plan-list .cdb-plan-item')];
    const auf = !a || a === document.body ? '<body>'
      : a.matches('#cdb-plan-list .cdb-plan-empty') ? 'Hinweis'
        : a.matches('#cdb-plan-list .cdb-plan-item') ? `Zeile ${z.indexOf(a) + 1}`
          : a.closest('#cdb-plan-list') ? `Knopf ${Object.keys(a.dataset)[0] ?? '?'} in Zeile ${z.indexOf(a.closest('.cdb-plan-item')) + 1}`
            : `<${a.tagName.toLowerCase()}>`;
    return { zeilen: z.length, auf };
  });
  const druecke = async (sel) => {
    await page.locator(sel).first().focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(80);
    return planerFokus();
  };
  const pf0 = await planerFokus();
  if (pf0.zeilen < 3) return `Werkbank 1280 px: die Probe braucht drei Zeilen im Planer, es sind ${pf0.zeilen}`;
  const pfMehr = await druecke('#cdb-plan-list .cdb-plan-item:nth-child(2) [data-inc]');
  if (pfMehr.auf !== 'Knopf inc in Zeile 2') return `Werkbank 1280 px: nach „mehr“ per Tastatur steht der Fokus auf ${pfMehr.auf} statt auf demselben Knopf`;
  const pfWeg = await druecke('#cdb-plan-list .cdb-plan-item:nth-child(1) [data-rm]');
  if (pfWeg.zeilen !== 2 || pfWeg.auf !== 'Zeile 1') return `Werkbank 1280 px: nach dem Entfernen der ersten Planer-Zeile per Tastatur (${pfWeg.zeilen} uebrig) steht der Fokus auf ${pfWeg.auf} statt auf der nachgerueckten Zeile`;
  const pfNull = await druecke('#cdb-plan-list .cdb-plan-item:nth-child(2) [data-dec]');
  if (pfNull.zeilen !== 1 || pfNull.auf !== 'Zeile 1') return `Werkbank 1280 px: nach „weniger“ von eins auf null per Tastatur (${pfNull.zeilen} uebrig) steht der Fokus auf ${pfNull.auf} statt auf der letzten Zeile`;
  const pfLeer = await druecke('#cdb-plan-list .cdb-plan-item [data-rm]');
  if (pfLeer.zeilen !== 0 || pfLeer.auf !== 'Hinweis') return `Werkbank 1280 px: nach dem Entfernen der letzten Planer-Zeile per Tastatur steht der Fokus auf ${pfLeer.auf} statt auf dem Hinweis des leeren Planers`;
  // Runde 7: die Liste wird bei jeder Aenderung neu geschrieben, vorher
  // sprang dabei alles. Jetzt blendet die entfernte Zeile als Abbild aus
  // (.wbp-geist, ausserhalb der Liste), und die naechste steht im ersten
  // Augenblick noch, wo sie stand, und gleitet dann nach. Gemessen wird im
  // selben Zug wie der Klick (die Bewegung steht dann bei null), und danach,
  // dass nichts uebrig bleibt: kein Abbild, keine verschobene Zeile.
  const fluss = await page.evaluate(async () => {
    [...document.querySelectorAll('#cdb-grid .cbp .cbp__add')].slice(0, 3).forEach((x) => x.click());
    await new Promise((r) => setTimeout(r, 700));
    const lade = document.querySelector('#cdb-planner');
    const zeilen = () => [...lade.querySelectorAll('#cdb-plan-list .cdb-plan-item')];
    const oben = (e) => Math.round(e.getBoundingClientRect().top);
    const vorher = zeilen();
    if (vorher.length < 3) return { vorher: vorher.length };
    const stand = oben(vorher[1]), ziel = oben(vorher[0]);
    vorher[0].querySelector('[data-rm]').click();
    const sofort = { geister: lade.querySelectorAll('.wbp-geist').length, y: oben(zeilen()[0]) };
    await new Promise((r) => setTimeout(r, 900));
    const z = zeilen();
    const danach = { geister: lade.querySelectorAll('.wbp-geist').length, zeilen: z.length, y: oben(z[0]), schief: z.filter((e) => getComputedStyle(e).transform !== 'none').length };
    // Aufraeumen: die naechste Messung zaehlt ihre Zeilen selbst.
    z.forEach((e) => e.querySelector('[data-rm]').click());
    await new Promise((r) => setTimeout(r, 700));
    return { vorher: vorher.length, stand, ziel, sofort, danach, rest: zeilen().length, restGeister: lade.querySelectorAll('.wbp-geist').length };
  });
  if (fluss.vorher < 3) return `Werkbank 1280 px: die Probe braucht drei Zeilen im Planer, es sind ${fluss.vorher}`;
  if (fluss.rest || fluss.restGeister) return `Werkbank 1280 px: nach dem Leeren stehen im Planer noch ${fluss.rest} Zeile(n) und ${fluss.restGeister} Abbild(er) entfernter Zeilen`;
  if (fluss.sofort.geister !== 1) return `Werkbank 1280 px: beim Entfernen einer Planer-Zeile blenden ${fluss.sofort.geister} Abbilder aus statt einem (die Zeile verschwindet hart)`;
  if (Math.abs(fluss.sofort.y - fluss.stand) > 1) return `Werkbank 1280 px: die nachrueckende Planer-Zeile springt (stand bei ${fluss.stand} px, steht im selben Augenblick bei ${fluss.sofort.y} px)`;
  if (fluss.danach.geister) return `Werkbank 1280 px: das Abbild einer entfernten Planer-Zeile bleibt stehen (${fluss.danach.geister} nach 0,9 s)`;
  if (fluss.danach.zeilen !== fluss.vorher - 1 || fluss.danach.schief || Math.abs(fluss.danach.y - fluss.ziel) > 1)
    return `Werkbank 1280 px: nach dem Entfernen einer Planer-Zeile steht die Liste nicht (${fluss.danach.zeilen} Zeilen, ${fluss.danach.schief} verschoben, erste bei ${fluss.danach.y} statt ${fluss.ziel} px)`;
  // Voller Planer (Runde 6): rollt die Spalte, bleibt ihr Kopf oben und
  // deckt die Zeilen darunter (vorher schienen Zeichen und Zaehler durch),
  // und in keiner Zeile liegt der Papierkorb auf Zeit oder Zaehler.
  const voll = await page.evaluate(async (soll) => {
    [...document.querySelectorAll('#cdb-grid .cbp .cbp__add')].slice(0, soll).forEach((x) => x.click());
    const bild = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await new Promise((r) => setTimeout(r, 700));
    const lade = document.querySelector('#cdb-planner'), kopf = lade.querySelector('.cdb-drawer__hd');
    const zeilen = [...lade.querySelectorAll('#cdb-plan-list .cdb-plan-item')];
    const schneidet = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const eng = zeilen.filter((z) => {
      const rm = z.querySelector('.pi__rm')?.getBoundingClientRect(), t = z.querySelector('.pi__z')?.getBoundingClientRect(), c = z.querySelector('.pi__ctrl')?.getBoundingClientRect();
      return !rm || !t || !c || schneidet(rm, t) || schneidet(rm, c) || schneidet(t, c);
    }).length;
    const rollbar = lade.scrollHeight - lade.clientHeight;
    lade.scrollTop = 0; await bild();
    const k0 = kopf.getBoundingClientRect().top;
    // So weit rollen, dass das Zeichen einer Zeile hinter dem Kopf liegt.
    const z2 = zeilen[1]?.querySelector('.wg');
    let durch = '';
    if (z2 && rollbar > 60) {
      const k = kopf.getBoundingClientRect();
      lade.scrollTop = Math.round(z2.getBoundingClientRect().top - k.top - (k.height - z2.getBoundingClientRect().height) / 2);
      await bild();
      const g = z2.getBoundingClientRect(), kk = kopf.getBoundingClientRect();
      const punkt = [g.left + g.width / 2, g.top + g.height / 2];
      const hinter = punkt[1] > kk.top && punkt[1] < kk.bottom;
      const oben = document.elementFromPoint(punkt[0], punkt[1]);
      durch = !hinter ? 'nicht gemessen' : (oben && kopf.contains(oben) ? '' : (oben ? oben.className || oben.tagName : 'nichts'));
    }
    const k1 = kopf.getBoundingClientRect().top;
    lade.scrollTop = 0; await bild();
    return { zeilen: zeilen.length, eng, rollbar, wandert: Math.round(k1 - k0), durch };
  }, WB_PLANER_VOLL);
  // Erst leeren, dann urteilen: der Planer liegt im Speicher des Browsers,
  // und die naechste Sprache faehrt im selben Kontext. Ein voller Planer
  // liesse dort die Tastaturprobe oben an etwas anderem scheitern.
  await page.$$eval('#cdb-plan-list .cdb-plan-item [data-rm]', (b) => b.forEach((x) => x.click()));
  await page.waitForTimeout(150);
  const planerRest = await page.locator('#cdb-plan-list .cdb-plan-item').count();
  if (voll.zeilen < WB_PLANER_VOLL) return `Werkbank 1280 px: die Probe braucht ${WB_PLANER_VOLL} Zeilen im Planer, es sind ${voll.zeilen}`;
  if (voll.eng) return `Werkbank 1280 px: in ${voll.eng} von ${voll.zeilen} Planer-Zeilen liegen Papierkorb, Zeit und Zaehler aufeinander`;
  if (voll.rollbar <= 60) return `Werkbank 1280 px: der Planer rollt mit ${voll.zeilen} Zeilen nicht (${voll.rollbar} px), die Probe kann den Kopf nicht messen`;
  if (voll.wandert) return `Werkbank 1280 px: der Kopf des Planers rollt mit (${voll.wandert} px)`;
  if (voll.durch === 'nicht gemessen') return 'Werkbank 1280 px: die Probe bekommt kein Zeichen einer Planer-Zeile hinter den Kopf, sie kann nicht messen, ob er deckt';
  if (voll.durch) return `Werkbank 1280 px: hinter dem Kopf des Planers scheint eine Zeile durch (oben liegt „${voll.durch}“)`;
  if (planerRest) return 'Werkbank 1280 px: der Planer laesst sich nach der Probe nicht leeren';
  // Schliessen: zurueck zur leeren Mitte, Adresse und Markierung frei.
  await page.locator('#cdb-modal .cdb-modal__x').first().click();
  if (!(await zuSehen(page, '#cdb-modal .cdb-wb-leer'))) return 'Werkbank 1280 px: nach ✕ kommt die leere Mitte nicht zurueck';
  if (bpi(page) !== null || (await wahl(page)).length) return 'Werkbank 1280 px: nach ✕ bleiben Adresse oder Markierung stehen';
  if (!(await zuSehen(page, '#cdb-planner'))) return 'Werkbank 1280 px: ✕ hat die Planer-Spalte mit geschlossen';
  // Tiefer Link: dieselbe Wahl in einer frischen Seite.
  const tief = new URL(page.url());
  tief.searchParams.set('bp', name);
  tief.searchParams.set('bpi', i);
  await page.goto(tief.href, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.locator('#cdb-modal .cbm__name').first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
  // Frisch geladen, der Auftakt laeuft also noch einmal: gemessen wird danach.
  if (!(await auftaktVorbei(page))) return `Werkbank 1280 px: nach dem tiefen Link ?bpi=${i} endet der Auftakt nicht (${AUFTAKT_HAENGT})`;
  const t2 = await titel(page);
  if (t2 !== name) return `Werkbank 1280 px: der tiefe Link ?bpi=${i} zeigt „${t2 || 'nichts'}“ statt „${name}“`;
  if (JSON.stringify(await wahl(page)) !== JSON.stringify([i])) return 'Werkbank 1280 px: der tiefe Link markiert die Karte nicht';
  // Kopf des Rezepts: Emblem der Bauteilart (dasselbe Zeichen wie auf der
  // gewaehlten Kachel) und die Kennwerte als Felder.
  const kopf = await page.evaluate(() => {
    const e = document.querySelector('#cdb-modal .wbr-emb .wg'), r = e ? e.getBoundingClientRect() : null;
    const st = e ? getComputedStyle(e) : null;
    const karte = document.querySelector('#cdb-grid .cbp.is-sel');
    return {
      emblem: r ? Math.round(Math.min(r.width, r.height)) : 0, art: e ? e.dataset.g : '', karte: karte ? karte.dataset.g : '',
      bild: !!st && /^url\(/.test(st.maskImage || st.webkitMaskImage || ''),
      felder: document.querySelectorAll('#cdb-modal .wbr-kenn > div').length,
    };
  });
  if (kopf.emblem < 28 || !kopf.bild) return `Werkbank 1280 px: der Rezeptkopf zeigt kein Emblem (${kopf.emblem} px, Bild ${kopf.bild})`;
  if (kopf.art !== kopf.karte) return `Werkbank 1280 px: das Emblem zeigt „${kopf.art}“, die gewaehlte Kachel „${kopf.karte}“`;
  if (kopf.felder < 3) return `Werkbank 1280 px: der Rezeptkopf hat nur ${kopf.felder} Kennwert-Felder`;
  // Zutaten: der Materialname ist der Weg zu den Fundorten (Krisz 27.11.2026:
  // „einfach auf den Namen der Material [klicken] und man kommt bei der
  // Mining Seite raus“; eine eigene Materialwege-Liste hat die Werkbank nicht
  // mehr). Im gezeichneten Rezept fuehrt jeder Name mit Mineral in
  // window.__CRAFT.mine genau dorthin, keiner ohne Mineral ist ein Link.
  // verify:bezugswege [17] haelt diese Ziele gegen „Abbauen“ auf dem Blatt;
  // erst beides zusammen sichert den Sprung vom Rezept zum Fundort (Hinweis
  // von CodeRabbit an #486). Vorgefuehrt rot (27.11.2026) mit je einem
  // Eingriff in dist/assets/crafting-app.js, jeder in beiden Sprachen mit
  // der Meldung, die ihn meint: Zutatenname als <span> statt
  // mineNameHtml() („3 von 3 Materialnamen ... kein Link“); Item-Knopf auf
  // /items/<id>.html („fuehrt nicht in die Items-Werkbank“); ein zusaetzlicher
  // Datenblatt-Link im Rezept („verlinkt 1 Item-Datenblatt“). Zurueckgespielt
  // per sha256, gruen. Nach dem Review (zweite Runde, gegen den Vorschau-Bau):
  // EN „Iron“ ohne Mineral in mine.names und der Name ohne Mineral als
  // gewoehnlicher Link -> „Iron (anderer Link (/items.html) statt keinem
  // Link)“; DE items.base auf /items.html (Konfiguration und Knopf gemeinsam
  // in der falschen Sprache) -> „... erwartet /de/items.html“. Zurueckgespielt
  // per sha256 (64a6edb0, 84008ce5, 36abe0c6), gruen.
  // Die Ziele haengen an der Sprache der Seite, nicht an window.__CRAFT:
  // stuenden Konfiguration und Link gemeinsam in der falschen Sprache, saehe
  // ein Vergleich nur untereinander nichts (Review #486).
  const zutaten = await page.evaluate(() => {
    const mine = window.__CRAFT?.mine || {};
    const mining = (location.pathname.startsWith('/de/') ? '/de' : '') + '/topics/mining.html';
    return [...document.querySelectorAll('#cdb-modal .cbm__opt')].map((o) => {
      const el = o.querySelector('.on');
      const n = el ? [...el.childNodes].filter((k) => k.nodeType === 3).map((k) => k.textContent).join('').trim() : '';
      const mineral = mine.names?.[n];
      // Jeder Link zaehlt, nicht nur a.cdb-mine: ein Name ohne Mineral darf
      // gar keiner sein, einer mit Mineral nur der Fundort-Link (Review #486).
      const link = !!el && (el.tagName === 'A' || !!el.closest('a') || !!el.querySelector('a'));
      return {
        n,
        ist: !link ? null : el.matches('a.cdb-mine') ? el.getAttribute('href') : `anderer Link (${(el.closest('a') || el.querySelector('a') || el).getAttribute('href') || 'ohne Ziel'})`,
        soll: mineral ? `${mining}?mineral=${encodeURIComponent(mineral)}#db` : null,
      };
    });
  });
  if (!zutaten.length) return 'Werkbank 1280 px: das Rezept zeigt keine Zutaten (#cdb-modal .cbm__opt)';
  const zutatFalsch = zutaten.filter((z) => z.ist !== z.soll);
  if (zutatFalsch.length) return `Werkbank 1280 px: ${zutatFalsch.length} von ${zutaten.length} Materialnamen im Rezept fuehren nicht zu ihren Fundorten — ${zutatFalsch.slice(0, 3).map((z) => `${z.n || '?'} (${z.ist || 'kein Link'} statt ${z.soll || 'keinem Link'})`).join(', ')}`;
  if (!zutaten.some((z) => z.ist)) return `Werkbank 1280 px: keiner der ${zutaten.length} Materialnamen im Rezept ist ein Fundort-Link`;
  // Das fertige Item oeffnet die Items-Werkbank, nicht das Datenblatt (Krisz
  // 27.11.2026: „statt item-datenblatt soll es zum neuen item seite
  // leiten“): der Knopf zeigt auf /items.html?item= der Sprache der Seite,
  // und kein Link im Rezept fuehrt auf ein Item-Datenblatt (/items/<id>.html).
  const itemZiel = await page.evaluate(() => {
    const a = document.querySelector('#cdb-modal a[data-item-link]');
    return {
      href: a ? a.getAttribute('href') : null,
      base: window.__CRAFT?.items?.base || '',
      soll: (location.pathname.startsWith('/de/') ? '/de' : '') + '/items.html',
      blaetter: [...document.querySelectorAll('#cdb-modal a[href]')].map((x) => x.getAttribute('href')).filter((h) => /\/items\/[^/?#]+\.html(?:[?#]|$)/.test(h)),
    };
  });
  if (itemZiel.base !== itemZiel.soll || !itemZiel.href || !itemZiel.href.startsWith(itemZiel.soll + '?item='))
    return `Werkbank 1280 px: der Item-Knopf im Rezept fuehrt nicht in die Items-Werkbank dieser Sprache (${itemZiel.href || 'kein Knopf'}, Werkbank-Adresse „${itemZiel.base}“, erwartet ${itemZiel.soll})`;
  if (itemZiel.blaetter.length) return `Werkbank 1280 px: das Rezept verlinkt ${itemZiel.blaetter.length} Item-Datenblatt/-blaetter statt der Items-Werkbank — ${itemZiel.blaetter.slice(0, 3).join(', ')}`;
  // Der Regler bewegt Wert und Balken, und die Zeile bleibt dabei dieselbe
  // (ein neu geschriebener Balken spraenge, statt zu gleiten). Hat dieses
  // Rezept keinen Regler, nimmt die Probe das naechste mit einem.
  let regler = null;
  for (let versuch = 0; versuch < 12 && !regler; versuch++) {
    regler = await page.evaluate(async () => {
      const s = document.querySelector('#cdb-modal .cbm__slider');
      if (!s) return null;
      const warte = (ms) => new Promise((r) => setTimeout(r, ms));
      const zeilen = () => [...document.querySelectorAll('#cbm-out .wbo')];
      const stand = () => zeilen().map((z) => [z.querySelector('.cbm__b1')?.textContent ?? '', Math.round(z.querySelector('.wbo__fill')?.getBoundingClientRect().width ?? -1)]);
      const erste = zeilen()[0], vorher = stand();
      s.value = s.max;
      s.dispatchEvent(new Event('input', { bubbles: true }));
      await warte(450);
      const nachher = stand();
      return {
        zeilen: vorher.length, text: vorher.some((v, n) => v[0] !== nachher[n]?.[0]), balken: vorher.some((v, n) => Math.abs(v[1] - (nachher[n]?.[1] ?? v[1])) > 2),
        steht: !!erste && zeilen()[0] === erste, spur: s.style.getPropertyValue('--v').trim(),
      };
    });
    if (!regler) {
      const weiter = page.locator('#cdb-grid .cbp:not([hidden])').nth(versuch + 2).locator('.cbp__name');
      if (!(await weiter.count())) break;
      await weiter.click();
      await page.waitForTimeout(250);
    }
  }
  if (!regler) return 'Werkbank 1280 px: unter den ersten Rezepten hat keines einen Qualitaetsregler, die Probe kann ihn nicht messen';
  if (!regler.zeilen) return 'Werkbank 1280 px: das Rezept zeigt keine simulierten Werte (#cbm-out .wbo)';
  if (!regler.text || !regler.balken) return `Werkbank 1280 px: der Regler bewegt ${regler.text ? '' : 'den Wert '}${regler.balken ? '' : 'den Balken '}nicht`;
  if (!regler.steht) return 'Werkbank 1280 px: beim Ziehen des Reglers entstehen die Wertezeilen neu (der Balken springt statt zu gleiten)';
  if (regler.spur !== '1.000') return `Werkbank 1280 px: die Spur des Reglers folgt dem Griff nicht (--v „${regler.spur}“ bei vollem Ausschlag)`;
  // Ein Rezept weit unten in der Liste: die Liste rollt zu ihm, die Seite nicht.
  const weit = await page.$$eval('#cdb-grid .cbp', (c) => {
    const k = c[Math.floor(c.length * 0.6)];
    // textContent: die Karte liegt ausserhalb des Bildes, content-visibility
    // laesst sie ungerendert, und innerText gaebe dann "".
    return { i: k.dataset.i, name: k.querySelector('.cbp__name').textContent.trim() };
  });
  tief.searchParams.set('bp', weit.name);
  tief.searchParams.set('bpi', weit.i);
  await page.goto(tief.href, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.locator('#cdb-modal .cbm__name').first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
  // Wieder frisch geladen. Alles bis zum Ende dieser Probe steht auf dieser
  // Ladung, auch der Ansichtswechsel weiter unten, der am Raster .is-frisch
  // erwartet: das setzt die Seite erst, wenn der Auftakt vorbei ist.
  if (!(await auftaktVorbei(page))) return `Werkbank 1280 px: nach dem tiefen Link auf „${weit.name}“ endet der Auftakt nicht (${AUFTAKT_HAENGT})`;
  await page.waitForTimeout(150);
  const lage = await page.evaluate((n) => {
    const g = document.querySelector('#cdb-grid').getBoundingClientRect();
    const k = document.querySelector(`#cdb-grid .cbp[data-i="${n}"]`).getBoundingClientRect();
    const m = document.querySelector('#cdb-modal .cdb-modal__box').getBoundingClientRect();
    return { drin: k.top >= g.top - 1 && k.bottom <= g.bottom + 1, imBild: k.top >= 0 && k.bottom <= innerHeight, mitte: m.top >= 0 && m.top < innerHeight / 2 };
  }, weit.i);
  if ((await titel(page)) !== weit.name) return `Werkbank 1280 px: der tiefe Link auf „${weit.name}“ zeigt „${await titel(page)}“`;
  // Der tiefe Link bringt die Werkbank ins Bild (sonst laege das Rezept
  // unter Kopfbild und Hilfe), und die Liste rollt zur Karte.
  if (!lage.mitte) return `Werkbank 1280 px: der tiefe Link auf „${weit.name}“ bringt das Rezept nicht ins Bild`;
  if (!lage.drin || !lage.imBild) return `Werkbank 1280 px: der tiefe Link auf „${weit.name}“ rollt die Liste nicht zu seiner Karte`;

  // Wird das Fenster mit offenem Rezept schmal (Tablet gedreht, Fenster
  // verkleinert), liegt das Rezept ab da als Fenster ueber der Liste: die
  // Seite dahinter rollt nicht mehr, der Fokus steht im Fenster, und Esc
  // gibt ihn der gewaehlten Karte (Hinweis von CodeRabbit an #349).
  await page.setViewportSize({ width: 800, height: fenster.height });
  await zweiBilder();
  const schmal = await page.evaluate(() => {
    const box = document.querySelector('#cdb-modal .cdb-modal__box'), a = document.activeElement;
    return {
      dialog: box.getAttribute('role') === 'dialog' && box.getAttribute('aria-modal') === 'true',
      drin: box.contains(a), sperrt: getComputedStyle(document.body).overflow === 'hidden',
      auf: !a || a === document.body ? '<body>' : `<${a.tagName.toLowerCase()}>`,
    };
  });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const schmalZu = await page.evaluate((n) => {
    const a = document.activeElement;
    return {
      zu: document.querySelector('#cdb-modal').classList.contains('is-leer'), frei: getComputedStyle(document.body).overflow !== 'hidden',
      amNamen: a === document.querySelector(`#cdb-grid .cbp[data-i="${n}"] .cbp__name a`),
      auf: !a || a === document.body ? '<body>' : `<${a.tagName.toLowerCase()}>`,
    };
  }, weit.i);
  await page.setViewportSize(fenster);
  await zweiBilder();
  if (!schmal.dialog) return 'Werkbank 800 px: nach dem Schmalerwerden ist das offene Rezept kein Dialog (role/aria-modal)';
  if (!schmal.sperrt) return 'Werkbank 800 px: nach dem Schmalerwerden mit offenem Rezept rollt die Seite hinter dem Rezeptfenster weiter';
  if (!schmal.drin) return `Werkbank 800 px: nach dem Schmalerwerden mit offenem Rezept steht der Fokus auf ${schmal.auf} statt im Rezeptfenster`;
  if (!schmalZu.zu || !schmalZu.frei) return `Werkbank 800 px: Esc schliesst das schmal gewordene Rezeptfenster nicht sauber (zu ${schmalZu.zu}, Seite rollt ${schmalZu.frei})`;
  if (!schmalZu.amNamen) return `Werkbank 800 px: nach Esc steht der Fokus auf ${schmalZu.auf} statt auf dem Namen der gewaehlten Karte`;

  // Zweiter Reiter: der Zerlege-Rechner staucht seine Ergebniskarten nicht.
  const zerlegen = await probeZerlegen(page, 'Werkbank 1280 px');
  if (zerlegen) return zerlegen;
  // Rechner im Ruhezustand (Runde 6): ohne Auswahl steht keine Trefferzahl da
  // („0 gefunden“), und die linke Spalte springt nicht, wenn Ergebnisse
  // kommen (vorher 16 px).
  await page.locator('.cdb-tab-btn[data-tab="dismantle"]').first().click();
  const ruhe = await page.evaluate(async () => {
    const bild = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const da = (e) => !!e && !e.hidden && e.getBoundingClientRect().width > 0;
    const spalte = () => Math.round(document.querySelector('.calc-sidebar').getBoundingClientRect().top + window.scrollY);
    await bild();
    // Runde 7: der Reiter kommt kurz herein (.is-frisch, wenige Pixel von
    // unten). Die Lage der Spalte sagt erst etwas, wenn das steht.
    await Promise.all(document.querySelector('#cdb-tab-dismantle-content').getAnimations().map((a) => a.finished.catch(() => {})));
    const zahl = document.querySelector('#calc-results-count'), haken = document.querySelector('.calc-mat-list .calc-mat-cb');
    const leer = { zahl: da(zahl), oben: spalte() };
    haken.click(); await new Promise((r) => setTimeout(r, 200)); await bild();
    const mit = { zahl: da(zahl), oben: spalte() };
    haken.click(); await new Promise((r) => setTimeout(r, 100));
    return { leer, mit };
  });
  await page.locator('.cdb-tab-btn[data-tab="db"]').first().click();
  if (ruhe.leer.zahl) return 'Werkbank 1280 px: der Zerlege-Rechner zeigt ohne Auswahl eine Trefferzahl';
  if (!ruhe.mit.zahl) return 'Werkbank 1280 px: der Zerlege-Rechner zeigt mit gewaehltem Material keine Trefferzahl';
  if (ruhe.leer.oben !== ruhe.mit.oben) return `Werkbank 1280 px: die linke Spalte des Zerlege-Rechners springt mit den Ergebnissen (${ruhe.leer.oben} px leer, ${ruhe.mit.oben} px mit Treffern)`;
  // Runde 7: was eben hereinkam, traegt seine Klasse noch (.is-neu am
  // Rezept, .is-tick an einer Zahl). Kehrt der Reiter aus display:none
  // zurueck, spielte sich das alles noch einmal ab: das Rezept baute sich
  // nach jedem Reiterwechsel neu auf. Nach dem Wechsel traegt nichts mehr
  // eine solche Klasse, nur der Reiter selbst kommt herein (.is-frisch).
  const wechsel = await page.evaluate(async () => {
    const bild = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const marken = () => [...document.querySelectorAll('#cdb .is-neu, #cdb .is-tick, #cdb .is-puls')].map((e) => e.className.toString().trim().split(/\s+/)[0] || e.tagName.toLowerCase());
    document.querySelector('#cdb-grid .cbp .cbp__name').click();
    await bild();
    const vorher = marken().length;
    // Das Raster traegt .is-frisch nach jedem Ansichtswechsel weiter. Kehrt
    // der Reiter zurueck, setzte es deshalb selbst noch einmal an, mitten in
    // der Bewegung des Reiters (Befund am Review zu #370).
    const raster = document.querySelector('#cdb-grid');
    const eigene = () => raster.getAnimations().filter((a) => a.effect && a.effect.target === raster && a.playState === 'running').length;
    const ansicht = [...document.querySelectorAll('.cdb-view')];
    const war = ansicht.find((x) => x.getAttribute('aria-pressed') === 'true');
    const andere = ansicht.find((x) => x !== war);
    if (andere) andere.click();
    await bild();
    const rasterVorher = raster.classList.contains('is-frisch');
    await new Promise((r) => setTimeout(r, 500));
    document.querySelector('.cdb-tab-btn[data-tab="dismantle"]').click(); await bild();
    document.querySelector('.cdb-tab-btn[data-tab="db"]').click(); await bild();
    const nachher = marken();
    const herein = document.querySelectorAll('#cdb .is-frisch').length;
    const rasterNachher = { klasse: raster.classList.contains('is-frisch'), laeuft: eigene() };
    await new Promise((r) => setTimeout(r, 300));
    if (war && andere) war.click();
    document.querySelector('#cdb-modal .cdb-modal__x').click();
    return { vorher, nachher, herein, rasterVorher, rasterNachher };
  });
  if (!wechsel.vorher) return 'Werkbank 1280 px: nach der Rezeptwahl traegt nichts .is-neu, die Probe kann den Reiterwechsel nicht pruefen';
  if (wechsel.nachher.length) return `Werkbank 1280 px: nach dem Reiterwechsel spielt sich noch einmal ab, was vorher hereinkam (${wechsel.nachher.length} Element(e) mit is-neu, is-tick oder is-puls, zuerst „${wechsel.nachher[0]}“)`;
  if (!wechsel.herein) return 'Werkbank 1280 px: der zurueckgekehrte Reiter kommt nicht herein (nichts traegt .is-frisch)';
  if (!wechsel.rasterVorher) return 'Werkbank 1280 px: nach dem Ansichtswechsel traegt das Raster kein .is-frisch, die Probe kann die Rueckkehr des Reiters nicht pruefen';
  if (wechsel.rasterNachher.klasse || wechsel.rasterNachher.laeuft) return `Werkbank 1280 px: nach dem Reiterwechsel setzt das Raster selbst noch einmal an (.is-frisch ${wechsel.rasterNachher.klasse ? 'steht noch' : 'fehlt'}, ${wechsel.rasterNachher.laeuft} eigene Bewegung(en) laufen), obwohl nur der Reiter hereinkommen soll`;

  // Runde 8 (Krisz 15.11.2026: „in der crafting workbench kann man nicht
  // scrollen wenn die maus über der missionen ist wo man ein blueprint
  // herbekommen kann“). Ein Kasten mit overflow:auto und
  // overscroll-behavior:contain haelt in Chrome das Rad fest, auch wenn er
  // selbst nichts zu rollen hat: darueber rollte nichts, weder das Rezept
  // noch die Seite. Geprueft wird mit dem echten Rad, je einmal ueber einem
  // Kasten, der selbst nichts zu rollen hat, und in jedem Zustand darf kein
  // sichtbarer Rollkasten ohne Ueberlauf die Sperre noch tragen
  // (assets/scroll-affordance.js, SEL_DURCH).
  const radUeber = async (sel) => {
    const l = await page.evaluate((s) => {
      const e = document.querySelector(s);
      if (!e || !e.getClientRects().length) return null;
      const r = e.getBoundingClientRect();
      let punkt = null;
      for (const fy of [0.5, 0.3, 0.7, 0.15, 0.85]) {
        const x = r.left + r.width / 2, y = r.top + r.height * fy;
        if (y < 4 || y > innerHeight - 4) continue;
        const t = document.elementFromPoint(x, y);
        if (t && e.contains(t)) { punkt = { x, y }; break; }
      }
      // Was das Rad von hier aus rollen koennte: jeder Rollkasten vom Ziel
      // aufwaerts, zuletzt das Fenster. Das Rad nimmt den ersten, der nach
      // unten noch Platz hat; gemerkt wird die Lage aller.
      const kette = [];
      let platz = 0;
      for (let n = e; n && n !== document.documentElement; n = n.parentElement) {
        if (!/(auto|scroll)/.test(getComputedStyle(n).overflowY)) continue;
        kette.push([n, n.scrollTop]);
        platz = Math.max(platz, n.scrollHeight - n.clientHeight - n.scrollTop);
      }
      kette.push([window, scrollY]);
      platz = Math.max(platz, document.documentElement.scrollHeight - innerHeight - scrollY);
      window.__radKette = kette;
      return { punkt, selbst: /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight - e.clientHeight > 1, kann: platz > 20 };
    }, sel);
    if (!l || !l.punkt) return { fehlt: true };
    if (l.selbst || !l.kann) return { leer: true, selbst: l.selbst };
    await page.mouse.move(l.punkt.x, l.punkt.y);
    await page.waitForTimeout(150);
    await page.mouse.wheel(0, 200);
    const rollt = await page.waitForFunction(() => window.__radKette.some(([n, t]) => (n === window ? scrollY : n.scrollTop) !== t), null, { timeout: 1500 }).then(() => true, () => false);
    await page.mouse.wheel(0, -200);
    await page.waitForTimeout(250);
    await page.mouse.move(4, 4);
    return { rollt };
  };
  const radBefund = (r, wo, was) => {
    if (r.fehlt) return `Werkbank 1280 px: ${wo} ist nicht im Bild, die Probe kann das Mausrad dort nicht pruefen`;
    if (r.leer) return `Werkbank 1280 px: ${r.selbst ? `${wo} rollt selbst` : `unter ${wo} hat nichts mehr Platz zum Rollen`}, die Probe kann das Mausrad dort nicht pruefen`;
    if (!r.rollt) return `Werkbank 1280 px: mit der Maus ueber ${wo} rollt das Mausrad nichts, ${was}`;
    return null;
  };
  // Sichtbare Rollkaesten ohne Ueberlauf, die das Weiterrollen noch sperren.
  // Kaesten in einer festgestellten Ebene zaehlen nicht: dort ist die Sperre
  // die Grenze zur Seite dahinter.
  const sperrtLeer = (p) => p.evaluate(() => {
    const aus = [];
    for (const e of document.querySelectorAll('#cdb *')) {
      const s = getComputedStyle(e);
      if (!/(auto|scroll)/.test(s.overflowY) || s.overscrollBehaviorY === 'auto' || !e.getClientRects().length) continue;
      if (e.scrollHeight - e.clientHeight > 1) continue;
      let fest = false;
      for (let n = e; n && n !== document.documentElement; n = n.parentElement) if (getComputedStyle(n).position === 'fixed') { fest = true; break; }
      if (!fest) aus.push(e.id ? `#${e.id}` : `.${e.className.toString().trim().split(/\s+/)[0] || e.tagName.toLowerCase()}`);
    }
    return { aus, frei: document.querySelectorAll('#cdb [data-rad-durch]').length };
  });
  const sperrBefund = async (zustand) => {
    await page.waitForTimeout(600);
    const s = await sperrtLeer(page);
    if (s.aus.length) return `Werkbank 1280 px (${zustand}): ${s.aus.length} Kasten ohne Ueberlauf haelt das Mausrad fest (${s.aus.join(', ')}); darueber rollt nichts, weder der Kasten noch die Seite`;
    if (!s.frei) return `Werkbank 1280 px (${zustand}): kein Kasten traegt data-rad-durch, die Probe kann nicht sagen, ob assets/scroll-affordance.js die Kaesten noch misst`;
    return null;
  };
  // Leere Mitte: sie hat nichts zu rollen.
  let rad = await sperrBefund('leere Mitte');
  if (rad) return rad;
  // Rezept mit Missionen, die Liste mitten im Bild, darunter noch Rezept.
  const mitMission = await page.evaluate(() => {
    const k = [...document.querySelectorAll('#cdb-grid .cbp')].find((c) => !c.hidden && c.dataset.mis === '1');
    if (!k) return '';
    k.querySelector('.cbp__name a, .cbp__name').click();
    return k.querySelector('.cbp__name').textContent.trim();
  });
  if (!mitMission) return 'Werkbank 1280 px: keine Kachel mit Missionen, die Probe kann das Mausrad ueber der Missionsliste nicht pruefen';
  await page.locator('#cdb-modal .cbm__mis').first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  await ruht(page, '#cdb-modal');
  await page.evaluate(() => {
    const box = document.querySelector('#cdb-modal .cdb-modal__box'), mis = document.querySelector('#cdb-modal .cbm__mis');
    if (!box || !mis) return;
    box.scrollTop += mis.getBoundingClientRect().top - box.getBoundingClientRect().top - 200;
    box.scrollTop = Math.min(box.scrollTop, box.scrollHeight - box.clientHeight - 160);
  });
  await page.waitForTimeout(200);
  rad = radBefund(await radUeber('#cdb-modal .cbm__mis'), `der Missionsliste von „${mitMission}“`, 'das Rezept laesst sich dort nicht weiterrollen')
    ?? (await sperrBefund('Rezept offen'));
  if (rad) return rad;
  // Planer mit einer Zeile: die Einkaufsliste ist kurz und rollt nicht selbst.
  const planVorher = await page.$$eval('#cdb-plan-list .cdb-plan-item', (z) => z.length);
  if (!planVorher) {
    await page.evaluate(() => { const k = [...document.querySelectorAll('#cdb-grid .cbp')].find((c) => !c.hidden); k?.querySelector('.cbp__add')?.click(); });
    await page.waitForTimeout(700);
  }
  rad = radBefund(await radUeber('#cdb-plan-shop'), 'der Einkaufsliste des Planers', 'Planer und Seite bleiben stehen')
    ?? (await sperrBefund('Planer mit Zeile'));
  if (!planVorher) {
    await page.evaluate(() => document.querySelectorAll('#cdb-plan-list .cdb-plan-item [data-rm]').forEach((x) => x.click()));
    await page.waitForTimeout(400);
  }
  if (rad) return rad;
  // Suche mit wenigen Treffern: die Liste ist kuerzer als ihr Kasten.
  // Erst die Sperre, dann das Rad: der Zeiger steht noch ueber der Mitte
  // (Schliessen-Knopf), die Trefferliste hat ihn seit der Eingabe nicht
  // gesehen. Frei ist sie hier also allein, weil assets/scroll-affordance.js
  // nach der Eingabe neu misst; kaeme zuerst das Rad, haette der Zeiger sie
  // auf dem Weg dorthin schon gemessen, und die Probe saehe den Weg nie.
  await page.locator('#cdb-modal .cdb-modal__x').first().click();
  await page.locator('#cdb-search').fill(mitMission);
  await page.waitForTimeout(500);
  rad = (await sperrBefund('Suche mit wenigen Treffern, vor dem Zeiger'))
    ?? radBefund(await radUeber('#cdb-grid'), `der kurzen Trefferliste (Suche „${mitMission}“)`, 'die Seite bleibt stehen');
  await page.locator('#cdb-search').fill('');
  await page.waitForTimeout(300);
  if (rad) return rad;
  // Zerlege-Rechner im Ruhezustand: linke Spalte und Ergebnisfeld.
  await page.locator('.cdb-tab-btn[data-tab="dismantle"]').first().click();
  rad = await sperrBefund('Zerlege-Rechner');
  await page.locator('.cdb-tab-btn[data-tab="db"]').first().click();
  await page.waitForTimeout(300);
  if (rad) return rad;

  // 1c. Auftakt auf jedem Bildschirm: jede Kachel, die beim Laden im Bild
  // steht, laeuft mit. Bis zum 15.11.2026 waren es fest die ersten zehn; das
  // faellt bis 1440 px nicht auf (zwei Spalten, sechs Kacheln), auf einem
  // grossen Bildschirm standen aber alle ab der elften sofort da, waehrend die
  // ersten noch einblendeten (Krisz: „die ersten 2 reihen der blueprints
  // [haben] eine animation die restilchen nicht“). Die Regel hat zwei Stufen
  // (werkbankDesign.ts, AUF_GROSS_AB: ab 1500 px Breite ODER 1000 px Hoehe die
  // ersten 120 Kacheln, darunter die ersten zwoelf), deshalb fuenf Fenster:
  //   2160 x 3840  hochkant gedrehter 4K-Schirm, der groesste gemessene Fall
  //                (60 Kacheln im Bild). Bis zum Grossbild-Umbau (03.12.2026)
  //                war das 3840 x 2160 mit 96 bis 108 Kacheln; seitdem waechst
  //                die Seite dort mit (Wurzel 31,5 px) und zeigt 20, waehrend
  //                ein Hochkant-Schirm nur auf 19,7 px waechst, weil die
  //                Breite die Wurzel bestimmt,
  //   3840 x 2160  4K quer, 20 Kacheln: die grosse Stufe muss auch hier greifen,
  //   2560 x 900   nur breit, 18 Kacheln: reisst, wenn aus dem ODER ein UND wird,
  //   1080 x 1920  nur hoch (hochkant gedrehter Bildschirm), 16 Kacheln: ebenso,
  //   1499 x 999   das groesste Fenster der kleinen Stufe, acht Kacheln.
  // Bei den drei mittleren muessen mehr als zwoelf Kacheln im Bild stehen,
  // sonst sagen sie ueber die grosse Stufe nichts. Im kleinen Fenster gilt
  // zusaetzlich ein Deckel: laufen dort mehr als 30 Kacheln mit, greift die
  // kleine Stufe nicht mehr, und ein Telefon bewegt Kacheln, die es nie zeigt.
  // Gelesen wird, was die Regeln mit der Klasse wb-auftakt tun, nicht ein
  // Zeitpunkt im Ablauf: die Klasse faellt nach dem Auftakt weg, die Probe
  // setzt sie deshalb selbst.
  const AUFTAKT_FENSTER = [
    // Breite, Hoehe, Kacheln mindestens im Bild, Kacheln hoechstens im Auftakt (0: ohne Deckel)
    [2160, 3840, 40, 0],
    [3840, 2160, 13, 0],
    [2560, 900, 13, 0],
    [1080, 1920, 13, 0],
    [1499, 999, 6, 30],
  ];
  const gross = await page.context().browser().newContext({
    viewport: { width: 3840, height: 2160 }, deviceScaleFactor: 1,
    colorScheme: 'dark', ignoreHTTPSErrors: true, extraHTTPHeaders: GATE_BYPASS_HEADERS,
  });
  await gross.route('**/*', (route) => { route.request().url().startsWith(BASE) ? route.continue() : route.abort(); });
  await gross.addInitScript(() => { try { localStorage.setItem('vb.help.seen', '{"all":1}'); } catch { /* ohne Ablage nur die Hilfe */ } });
  try {
    const g = await gross.newPage();
    const ziel = new URL(page.url());
    ziel.search = '';
    await g.goto(ziel.href, { waitUntil: 'load', timeout: 60000 });
    await g.locator('#cdb-grid .cbp').first().waitFor({ state: 'visible', timeout: 20000 });
    for (const [breite, hoehe, mindestens, deckel] of AUFTAKT_FENSTER) {
      await g.setViewportSize({ width: breite, height: hoehe });
      const auf = await g.evaluate(async () => {
        const wurzel = document.querySelector('.cdb--wb');
        wurzel.classList.remove('wb-auftakt');
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const feld = document.querySelector('#cdb-grid').getBoundingClientRect();
        const unten = Math.min(feld.bottom, innerHeight);
        // Im Bild: wenigstens 24 px der Kachel stehen im Feld (eine laufende
        // Kachel ist bis zu 10 px versetzt, ein Streifen am Rand zaehlt nicht).
        const kacheln = [...document.querySelectorAll('#cdb-grid .cbp')].filter((k) => !k.hidden);
        const imBild = [];
        for (const k of kacheln) {
          const r = k.getBoundingClientRect();
          if (r.top >= unten) break;
          if (r.top < unten - 24 && r.bottom > feld.top + 24) imBild.push(k);
        }
        wurzel.classList.add('wb-auftakt');
        const hat = (el, name) => getComputedStyle(el).animationName.split(', ').includes(name);
        let ohne = 0, erste = 0, ohneKnopf = 0;
        imBild.forEach((k, i) => {
          if (!hat(k, 'wb-auf')) { ohne++; if (!erste) erste = i + 1; }
          const kn = k.querySelector('.cbp__btns');
          if (kn && !hat(kn, 'wb-blende')) ohneKnopf++;
        });
        // Wie viele laufen ueberhaupt mit? Die ersten 400 reichen: mehr als 120
        // nimmt keine Stufe mit, und der Deckel liegt weit darunter.
        const gesamt = kacheln.slice(0, 400).filter((k) => hat(k, 'wb-auf')).length;
        wurzel.classList.remove('wb-auftakt');
        return { imBild: imBild.length, ohne, erste, ohneKnopf, gesamt };
      });
      const wo = `Werkbank ${breite} x ${hoehe}`;
      if (auf.imBild < mindestens) return `${wo}: die Probe sieht nur ${auf.imBild} Kacheln im Bild (erwartet mindestens ${mindestens}) und kann den Auftakt bei dieser Groesse nicht beurteilen`;
      if (auf.ohne) return `${wo}: beim ersten Laden laufen ${auf.ohne} von ${auf.imBild} sichtbaren Kacheln im Auftakt nicht mit (ab der ${auf.erste}.); sie stehen sofort da, waehrend die ersten noch einblenden`;
      if (auf.ohneKnopf) return `${wo}: an ${auf.ohneKnopf} von ${auf.imBild} sichtbaren Kacheln springen Stern und Plus beim Laden auf, statt einzublenden`;
      if (deckel && auf.gesamt > deckel) return `${wo}: im Auftakt laufen ${auf.gesamt} Kacheln mit, im Bild stehen ${auf.imBild}; die Stufe fuer kleine Bildschirme (hoechstens ${deckel}) greift nicht, ein Telefon bewegt so Kacheln, die es nie zeigt`;
    }
  } finally {
    await gross.close();
  }

  // 2. Telefon (390 px, Touch): eigener Kontext, wie probeSuche.
  const kontext = await page.context().browser().newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
    colorScheme: 'dark', ignoreHTTPSErrors: true, extraHTTPHeaders: GATE_BYPASS_HEADERS,
  });
  await kontext.route('**/*', (route) => { route.request().url().startsWith(BASE) ? route.continue() : route.abort(); });
  await kontext.addInitScript(() => {
    try { localStorage.setItem('vb.help.seen', '{"all":1}'); } catch { /* ohne Ablage nur die Hilfe */ }
    window.__cspVerstoesse = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__cspVerstoesse.push(`${e.violatedDirective} ${e.blockedURI || ''}`.trim());
    });
  });
  try {
    const p = await kontext.newPage();
    const befunde = [];
    // Grundpruefungen [1]-[3] von pruefe() wie in probeSuche: JS-Ausnahme,
    // eigene Ressource >= 400, CSP (der Zaehl-Host folgt dort seiner Regel).
    p.on('pageerror', (e) => befunde.push(`JS-Ausnahme: ${e.message.split('\n')[0]}`));
    p.on('response', (r) => {
      if (r.url().startsWith(BASE) && r.status() >= 400) befunde.push(`${r.status()} ${r.url().slice(BASE.length)}`);
    });
    const leer = new URL(page.url());
    leer.search = '';
    await p.goto(leer.href, { waitUntil: 'load', timeout: 60000 });
    await p.locator('#cdb-grid .cbp').first().waitFor({ state: 'visible', timeout: 20000 });
    if (await zuSehen(p, '#cdb-modal')) return 'Werkbank 390 px: das Rezeptfenster liegt schon ohne Wahl ueber der Liste';
    // Auch am Telefon steht die Zurueck-Marke nicht mehr unter der Kopfleiste
    // (dort hielt sie 116 px frei).
    const oben = await mitSichtbar(p, (_, da) => {
      const m = [...document.querySelectorAll('#topbar .snav__back')].find((a) => da(a));
      return { marke: m ? m.textContent.replace(/\s+/g, ' ').trim() || '←' : '', nav: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 68 };
    });
    if (oben.marke) return `Werkbank 390 px: unter der Kopfleiste steht noch die Zurueck-Marke („${oben.marke}“)`;
    if (oben.nav > WB_NAV_FREI) return `Werkbank 390 px: unter der Kopfleiste sind ${oben.nav} px freigehalten statt ${WB_NAV_FREI} (Platz der Zurueck-Marke)`;
    // Die Planer-Leiste sitzt unten, nach dem Auftakt und waehrend er laeuft
    // (Runde 6: dessen Verschiebung an .cdb-bar machte die Bedienleiste zum
    // Bezugsrahmen der festen Planer-Leiste, die sass eine Sekunde lang ueber
    // der Sortierung und sprang dann nach unten). Der Auftakt wird dafuer
    // noch einmal angestossen: wann die Probe nach dem Laden ankommt, haengt
    // an der Maschine, die Messung soll es nicht.
    const leisteLage = async (wann) => {
      const l = await kasten(p, '#cdb-planner-open');
      if (!l || l.y + l.height < 844 - 40 || l.y + l.height > 844 || l.height < 44)
        return `Werkbank 390 px: die Planer-Leiste sitzt ${wann} nicht unten (${l ? `y=${Math.round(l.y)}, h=${Math.round(l.height)}` : 'fehlt'})`;
      return null;
    };
    if (!(await auftaktVorbei(p)))
      return `Werkbank 390 px: der Auftakt endet nicht (${AUFTAKT_HAENGT})`;
    const lageRuhe = await leisteLage('nach dem Auftakt');
    if (lageRuhe) return lageRuhe;
    const laeuft = await p.evaluate(async () => {
      const w = document.querySelector('#cdb');
      w.classList.add('wb-auftakt');
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      // Runde 7: am Telefon bewegt sich die Leiste selbst gar nicht mehr,
      // ihre Teile kommen einzeln, und die Planer-Leiste hebt sich von unten
      // herein. Gezaehlt wird deshalb getrennt: was in der Leiste laeuft, und
      // was an ihr selbst laeuft (das muss null sein, sonst ist sie wieder
      // der Bezugsrahmen der festen Planer-Leiste).
      const leiste = document.querySelector('.cdb-bar');
      const an = (liste) => liste.filter((a) => a.playState === 'running').length;
      return { teile: an(leiste.getAnimations({ subtree: true })), selbst: an(leiste.getAnimations()) };
    });
    const lageAuftakt = await leisteLage('waehrend des Auftakts');
    await p.evaluate(() => document.querySelector('#cdb').classList.remove('wb-auftakt'));
    if (!laeuft.teile) return 'Werkbank 390 px: der Auftakt der Bedienleiste laeuft nicht an, die Probe kann die Planer-Leiste nicht waehrenddessen messen';
    if (laeuft.selbst) return `Werkbank 390 px: im Auftakt bewegt sich die Bedienleiste selbst (${laeuft.selbst} Animation(en)); das macht sie zum Bezugsrahmen der festen Planer-Leiste`;
    if (lageAuftakt) return lageAuftakt;
    // Runde 7: Stern und Plus setzt das Skript in die Kachel. Bis dahin hielt
    // die Kopfzeile am Telefon nur 32 px frei, die Knoepfe sind 44 px hoch:
    // jede Kachel wuchs um 12 px, die Liste rutschte unter dem Finger weg.
    // Mit und ohne Knoepfe muss die Kachel gleich hoch sein, als Kacheln und
    // als Liste.
    const wuchs = await p.evaluate(async () => {
      const bild = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const g = document.querySelector('#cdb-grid'), k = g.querySelector('.cbp'), weit = g.querySelectorAll('.cbp')[9];
      const knoepfe = [...g.querySelectorAll('.cbp__btns')];
      const lage = () => ({ h: Math.round(k.getBoundingClientRect().height), y: Math.round(weit.getBoundingClientRect().top) });
      const messen = async () => {
        const mit = lage();
        knoepfe.forEach((x) => { x.style.display = 'none'; });
        const ohne = lage();
        knoepfe.forEach((x) => { x.style.display = ''; });
        await bild();
        return { mit, ohne };
      };
      const aus = { knoepfe: knoepfe.length, kacheln: await messen() };
      document.querySelector('.cdb-view[data-view="list"]').click(); await bild();
      aus.liste = await messen();
      document.querySelector('.cdb-view[data-view="grid"]').click(); await bild();
      return aus;
    });
    if (wuchs.knoepfe < 10) return `Werkbank 390 px: nur ${wuchs.knoepfe} Kacheln tragen Stern und Plus, die Probe kann ihr Wachsen nicht messen`;
    for (const [art, m] of [['Kacheln', wuchs.kacheln], ['Liste', wuchs.liste]]) {
      if (m.mit.h !== m.ohne.h || m.mit.y !== m.ohne.y)
        return `Werkbank 390 px (${art}): die Kachel waechst, wenn Stern und Plus dazukommen (${m.ohne.h} px ohne, ${m.mit.h} px mit; die zehnte Kachel rutscht von ${m.ohne.y} auf ${m.mit.y} px)`;
    }
    // Runde 7: der Planer ist am Telefon ein Blatt, das von unten kommt (die
    // Planer-Leiste sitzt unten, die Schublade kam vorher von rechts): volle
    // Breite, am unteren Rand, oben bleibt die Seite zu sehen. Geht eine
    // Zeile, gleitet das Blatt auf seine neue Hoehe statt zu springen: im
    // selben Zug wie der Klick steht seine Oberkante noch, wo sie stand.
    const blatt = await p.evaluate(async () => {
      const warte = (ms) => new Promise((r) => setTimeout(r, ms));
      [...document.querySelectorAll('#cdb-grid .cbp .cbp__add')].slice(0, 2).forEach((x) => x.click());
      await warte(700);
      document.querySelector('#cdb-planner-open').click();
      await warte(600);
      const lade = document.querySelector('#cdb-planner');
      const r = () => { const x = lade.getBoundingClientRect(); return { x: Math.round(x.left), b: Math.round(x.width), oben: Math.round(x.top), unten: Math.round(x.bottom) }; };
      const zeilen = () => [...lade.querySelectorAll('#cdb-plan-list .cdb-plan-item')];
      const offen = { ...r(), auf: lade.classList.contains('is-open'), zeilen: zeilen().length, fenster: window.innerHeight };
      zeilen()[0]?.querySelector('[data-rm]').click();
      const sofort = { ...r(), gleitet: lade.getAnimations().filter((a) => a.playState === 'running').length };
      await warte(900);
      const danach = { ...r(), geister: lade.querySelectorAll('.wbp-geist').length, zeilen: zeilen().length };
      // Aufraeumen: Planer leer und zu, wie ihn die naechsten Schritte erwarten.
      zeilen().forEach((e) => e.querySelector('[data-rm]').click());
      await warte(300);
      lade.querySelector('[data-planner-close]').click();
      await warte(500);
      return { offen, sofort, danach, rest: zeilen().length, zu: !lade.classList.contains('is-open') };
    });
    if (blatt.rest || !blatt.zu) return `Werkbank 390 px: der Planer laesst sich nach der Probe nicht leeren und schliessen (${blatt.rest} Zeilen, zu ${blatt.zu})`;
    if (!blatt.offen.auf || blatt.offen.zeilen !== 2) return `Werkbank 390 px: die Probe braucht den offenen Planer mit zwei Zeilen (offen ${blatt.offen.auf}, ${blatt.offen.zeilen} Zeilen)`;
    if (blatt.offen.x !== 0 || blatt.offen.b !== 390 || Math.abs(blatt.offen.unten - blatt.offen.fenster) > 1 || blatt.offen.oben < 40)
      return `Werkbank 390 px: der offene Planer ist kein Blatt am unteren Rand (x=${blatt.offen.x}, Breite ${blatt.offen.b}, oben ${blatt.offen.oben}, unten ${blatt.offen.unten} von ${blatt.offen.fenster} px)`;
    if (blatt.danach.zeilen !== 1 || blatt.danach.geister) return `Werkbank 390 px: nach dem Entfernen einer Zeile stehen im Planer ${blatt.danach.zeilen} Zeile(n) und ${blatt.danach.geister} Abbild(er)`;
    if (blatt.danach.oben <= blatt.offen.oben + 20) return `Werkbank 390 px: das Blatt wird mit einer Zeile weniger nicht niedriger (oben ${blatt.offen.oben} px, danach ${blatt.danach.oben} px), die Probe kann sein Gleiten nicht messen`;
    if (!blatt.sofort.gleitet || Math.abs(blatt.sofort.oben - blatt.offen.oben) > 2)
      return `Werkbank 390 px: das Blatt des Planers springt, wenn eine Zeile geht (Oberkante ${blatt.offen.oben} px, im selben Augenblick ${blatt.sofort.oben} px, Ziel ${blatt.danach.oben} px, ${blatt.sofort.gleitet} Bewegung(en) am Blatt)`;
    const k = p.locator('#cdb-grid .cbp').nth(1);
    const n2 = ((await k.locator('.cbp__name').textContent()) || '').trim();
    await k.locator('.cbp__name').tap();
    await p.waitForTimeout(300);
    // Das Fenster der bisherigen Seite: ueber der Liste, im Bild, mit ✕.
    const fenster = await kasten(p, '#cdb-modal .cdb-modal__box');
    if (!fenster || fenster.x < 0 || fenster.x + fenster.width > 390 || fenster.width < 300 || fenster.y > 120)
      return `Werkbank 390 px: das Rezeptfenster liegt nicht im Bild (${fenster ? `x=${Math.round(fenster.x)}, y=${Math.round(fenster.y)}, b=${Math.round(fenster.width)}` : 'nicht zu sehen'})`;
    if ((await titel(p)) !== n2) return `Werkbank 390 px: nach Antippen von „${n2}“ zeigt das Fenster „${await titel(p)}“`;
    await p.locator('#cdb-modal .cdb-modal__x').first().tap();
    await p.waitForTimeout(300);
    if (await zuSehen(p, '#cdb-modal')) return 'Werkbank 390 px: ✕ fuehrt nicht zur Liste zurueck';
    if (bpi(p) !== null) return 'Werkbank 390 px: nach ✕ traegt die Adresse noch bpi';
    // Unter 821 px ist das Rezept ein Dialog: Fokus hinein, Tab bleibt
    // darin, Esc gibt ihn zurueck (probeRezeptDialog).
    const dialog = await probeRezeptDialog(p, 'Werkbank 390 px');
    if (dialog) return dialog;
    // Runde 8: dieselbe tote Zone mit dem Finger. Setzte er auf der
    // Missionsliste auf, liess sich das Rezeptfenster nicht wischen (die
    // Liste fuellt bei vielen Missionen das ganze Bild). Echter Finger ueber
    // das Protokoll des Browsers: aufsetzen, ziehen, loslassen.
    const finger = await (async () => {
      const offen = await p.evaluate(() => {
        const k = [...document.querySelectorAll('#cdb-grid .cbp')].find((c) => !c.hidden && c.dataset.mis === '1');
        if (!k) return false;
        k.querySelector('.cbp__name a, .cbp__name').click();
        return true;
      });
      if (!offen) return { fehlt: 'keine Kachel mit Missionen' };
      await p.locator('#cdb-modal .cbm__mis').first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      await p.waitForTimeout(600);
      const l = await p.evaluate(() => {
        const mis = document.querySelector('#cdb-modal .cbm__mis');
        if (!mis) return null;
        // der Kasten, in dem das Rezept am Telefon rollt
        let r = mis.parentElement;
        while (r && !(/(auto|scroll)/.test(getComputedStyle(r).overflowY) && r.scrollHeight - r.clientHeight > 1)) r = r.parentElement;
        if (!r) return null;
        r.scrollTop += mis.getBoundingClientRect().top - r.getBoundingClientRect().top - 260;
        r.scrollTop = Math.min(r.scrollTop, r.scrollHeight - r.clientHeight - 200);
        window.__fingerKasten = r;
        const q = mis.getBoundingClientRect();
        const y = Math.max(q.top + 30, 120);
        const t = document.elementFromPoint(q.left + q.width / 2, y);
        return { x: q.left + q.width / 2, y, auf: !!t && mis.contains(t), top: r.scrollTop, rest: r.scrollHeight - r.clientHeight - r.scrollTop };
      });
      if (!l || !l.auf || l.y > 760 || l.rest < 100) return { fehlt: l ? `Liste bei y=${Math.round(l.y)}, darunter ${Math.round(l.rest)} px Rezept` : 'kein rollender Kasten um die Missionsliste' };
      const cdp = await kontext.newCDPSession(p);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: l.x, y: l.y, id: 1 }] });
      for (let i = 1; i <= 12; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: l.x, y: l.y - (i * 180) / 12, id: 1 }] });
        await p.waitForTimeout(16);
      }
      await p.waitForTimeout(120);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await p.waitForTimeout(400);
      const danach = await p.evaluate(() => window.__fingerKasten.scrollTop);
      await cdp.detach().catch(() => {});
      await p.locator('#cdb-modal .cdb-modal__x').first().tap();
      await p.waitForTimeout(300);
      return { vorher: l.top, danach };
    })();
    if (finger.fehlt) return `Werkbank 390 px: die Probe kann das Wischen ueber der Missionsliste nicht pruefen (${finger.fehlt})`;
    if (finger.danach <= finger.vorher + 20) return `Werkbank 390 px: setzt der Finger auf der Missionsliste auf, laesst sich das Rezeptfenster nicht wischen (vorher ${Math.round(finger.vorher)} px, danach ${Math.round(finger.danach)} px)`;
    // Filter-Schublade: das ✕ oben muss antippbar sein (nicht unter der
    // Site-Nav) und schliesst. Gilt fuer die klassische Seite genauso, die
    // Werkbank erbt die Telefon-Regel von CraftingApp.
    await p.locator('#cdb-filter-toggle').tap();
    await p.waitForTimeout(400);
    const deckt = await kreuzVerdeckt(p);
    if (deckt) return `Werkbank 390 px: das ✕ der Filter-Schublade liegt unter ${deckt}`;
    await p.locator('#cdb-filter-close').tap();
    await p.waitForTimeout(400);
    if (!(await p.$eval('#cdb-sidebar', (el) => el.inert === true))) return 'Werkbank 390 px: ✕ schliesst die Filter-Schublade nicht';
    // Kopf am Telefon (Runde 6): beide Reiter in einer Zeile, jeder gross
    // genug zum Antippen.
    const reiter = await p.$$eval('.cdb-tabs .cdb-tab-btn', (b) => b.map((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height), Math.round(r.right)]; }));
    if (reiter.length !== 2 || Math.abs(reiter[0][0] - reiter[1][0]) > 1 || reiter.some((r) => r[1] < 44 || r[2] > 390))
      return `Werkbank 390 px: die beiden Reiter stehen nicht in einer Zeile oder sind zu klein (oben/Hoehe/rechts: ${JSON.stringify(reiter)})`;
    // Seitenende (Runde 6): die feste Planer-Leiste verdeckt die letzte Zeile
    // der Fusszeile nicht.
    const ende = await p.evaluate(async () => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const f = document.querySelector('footer.site-attr'), l = document.querySelector('#cdb-planner-open');
      if (!f || !l) return null;
      let text = 0;
      f.querySelectorAll('a, p, span, small, li').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.height && e.textContent.trim()) text = Math.max(text, r.bottom); });
      const aus = { text: Math.round(text), leiste: Math.round(l.getBoundingClientRect().top), rollt: Math.round(window.scrollY) };
      window.scrollTo({ top: 0, behavior: 'instant' });
      return aus;
    });
    if (!ende || !ende.text) return 'Werkbank 390 px: Fusszeile oder Planer-Leiste fehlen, die Probe kann das Seitenende nicht messen';
    if (ende.text > ende.leiste + 1) return `Werkbank 390 px: die Planer-Leiste verdeckt das Seitenende (Fusszeile bis ${ende.text} px, Leiste ab ${ende.leiste} px)`;
    const breit = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (breit > 1) return `Werkbank 390 px: die Seite laeuft ${breit} px seitlich ueber`;
    const csp = [...new Set(await p.evaluate(() => window.__cspVerstoesse ?? []))].filter((v) => !ZAEHLER_HOST.test(v));
    if (csp.length) befunde.push(`CSP-Verstoss: ${csp.slice(0, 3).join(', ')}`);
    if (befunde.length) return `Werkbank 390 px: ${befunde.slice(0, 3).join(' | ')}`;
    return null;
  } finally {
    await kontext.close();
  }
}

/* ---------- Ein Seitenaufruf ---------- */
async function pruefe(kontext, variante, seite, pfad, sprache) {
  const page = await kontext.newPage();
  const jsFehler = [];
  const schlechteAntworten = [];
  page.on('pageerror', (e) => jsFehler.push(e.message.split('\n')[0]));
  let eigeneAntworten = 0, rahmenAntworten = 0;
  // wie viel der beiden Listen [1] und [2] schon ausgewertet haben; den Rest holt [8] am Ende
  let gesehenJs = 0, gesehenHttp = 0;
  // Eine Antwort ohne Server hat eine Probe selbst eingespielt (route.fulfill,
  // etwa die 500 fuer „Wiederholen nach gescheiterter Bucht“): Sie sagt nichts
  // ueber das Artefakt. [8] nimmt sie aber nur dem Szenario ab, das sie
  // erklaert (spieltEin), und nur so viele, wie es erklaert. Die Frage nach dem
  // Server ist asynchron, [8] wartet auf alle Antworten (herkunft).
  const herkunft = [], eingespielt = new Set();
  let probeOhneBefund = false;
  page.on('response', (r) => {
    if (!r.url().startsWith(BASE)) return;
    eigeneAntworten++;
    // aus einer Seite in einem Rahmen (das Terminal des Hangars); frame() wirft bei Antworten ohne Rahmen
    try { if (r.frame() !== page.mainFrame()) rahmenAntworten++; } catch { /* zaehlt nur oben */ }
    if (r.status() >= 400 && r.status() !== (seite.erwarteterStatus ?? -1)) {
      const i = schlechteAntworten.push(`${r.status()} ${r.url().slice(BASE.length)}`) - 1;
      herkunft.push(r.serverAddr().then((a) => { if (!a) eingespielt.add(i); }, () => {}));
    }
  });

  // Was der Browser nur dem Dokument sagt (ein Stilblatt ist geladen oder
  // gescheitert, ein CSP-Verstoss), melden die Dokumente selbst heraus: ueber
  // den Meldeweg unten, aus jedem Rahmen und in dem Augenblick, in dem es
  // geschieht. gescheitert und csp tragen den Pfad ihres Dokuments.
  const gehoert = { blaetter: 0, blaetterImRahmen: 0, gescheitert: [], csp: new Map() };
  // die Verstoesse, die [3] am ersten Blick schon gewertet hat
  let cspGesehen = new Set();

  const marke = `${seite.id}/${sprache} [${variante.id}]`;
  // Ein Befund ist ein FEHLER — es sei denn, genau diese Stelle steht als
  // benannte Ausnahme mit Grund in AUSNAHMEN. Dann wird sie als erklaert
  // verbucht UND als benutzt vermerkt; der Zombie-Waechter am Ende reisst,
  // sobald eine Ausnahme ihren Anlass verloren hat. Gleiches Verfahren wie
  // scripts/lib/sync-exclusions.mjs.
  const melde = (punkt, m) => {
    const a = AUSNAHMEN.find(
      (x) => x.seite === seite.id && x.sprache === sprache && x.variante === variante.id && x.punkt === punkt,
    );
    if (a) { benutzteAusnahmen.add(a.id); erklaert.push(`${marke} ${punkt}: ${m}`); return; }
    fehler.push(`${marke}: ${m}`);
  };

  try {
    // Der Meldeweg aus den Dokumenten. Ein Blick ins Dokument am Ende des
    // Seitenaufrufs sieht nur die Dokumente, die es dann noch gibt, und darin
    // nur die Links, die noch dastehen. Die Probe des Terminals wechselt die
    // Seite im Rahmen aber mehrmals, und die Suche nimmt den Link ihres
    // nachgeladenen Blatts selbst wieder heraus, wenn es scheitert
    // (assets/data-search.js): Beides blieb gruen (Review PR #355, dritte
    // Runde). Deshalb haengt in JEDEM Dokument jedes Rahmens ein Lauscher,
    // bevor dort irgendetwas laedt, und meldet sofort nach draussen. Was er
    // gehoert hat, bleibt gehoert, auch wenn Link oder Dokument danach weg
    // sind. load und error eines Links steigen nicht auf, kommen in der
    // Fangphase aber am Dokument vorbei. Ein Seitenwechsel mitten im Laden
    // loest kein error aus (gemessen: 18 Wechsel zwischen 0 und 400 ms, 71
    // load, kein error), die abgebrochenen Anfragen des Terminals sind also
    // kein Fehlalarm.
    await page.exposeBinding('__vbRauch', ({ frame }, art, was, wo) => {
      const imRahmen = frame !== page.mainFrame();
      if (art === 'blatt-load') { gehoert.blaetter++; if (imRahmen) gehoert.blaetterImRahmen++; }
      else if (art === 'blatt-error') gehoert.gescheitert.push({ was: String(was), wo: String(wo), imRahmen });
      else if (art === 'csp' && !gehoert.csp.has(String(was))) gehoert.csp.set(String(was), { wo: String(wo), imRahmen });
    });
    await page.addInitScript(() => {
      const eigenesBlatt = (t) => t instanceof HTMLLinkElement && t.relList.contains('stylesheet') && !t.relList.contains('alternate')
        && new URL(t.href, location.href).origin === location.origin;
      for (const art of ['load', 'error'])
        document.addEventListener(art, (e) => {
          if (eigenesBlatt(e.target)) window.__vbRauch?.(`blatt-${art}`, e.target.getAttribute('href'), location.pathname);
        }, true);
      document.addEventListener('securitypolicyviolation', (e) => {
        window.__vbRauch?.('csp', `${e.violatedDirective} ${e.blockedURI || ''}`.trim(), location.pathname);
      });
    });

    const antwort = await page.goto(BASE + pfad, { waitUntil: 'domcontentloaded', timeout: 30000 });
    aufrufe++;
    if (seite.erwarteterStatus && antwort?.status() !== seite.erwarteterStatus)
      melde('status', `Status ${antwort?.status()} statt ${seite.erwarteterStatus}`);

    if (variante.alteHellwahl) {
      geprueftePunkte++;
      const p = await alteHellwahl(page);
      if (p) melde('dunkel', p);
    }

    // [1] keine unbehandelte JS-Ausnahme
    geprueftePunkte++;
    if (jsFehler.length) melde('js', `JS-Ausnahme: ${jsFehler.slice(0, 2).join(' | ')}`);
    gesehenJs = jsFehler.length;

    // [2] keine eigene Ressource >= 400
    geprueftePunkte++;
    if (schlechteAntworten.length)
      melde('http', `${schlechteAntworten.length} eigene Ressource(n) >= 400: ${schlechteAntworten.slice(0, 3).join(', ')}`);
    gesehenHttp = schlechteAntworten.length;

    // [3] CSP — und zwar artefakt-abhaengig, in BEIDE Richtungen.
    //
    // Der Vorschau-Build nimmt den Zaehl-Host absichtlich aus der CSP
    // (Dockerfile: der sed auf die $vb_rum_-Map), damit die Vorschau nicht
    // in die Live-Statistik zaehlt. Der daraus folgende CSP-Verstoss ist
    // dort GEWOLLT und im Dockerfile so beschrieben — ihn als Fehler zu
    // melden waere ein Dauer-Fehlalarm auf 47 von 47 Aufrufen (genau das
    // ist beim ersten CI-Lauf am 09.08.2026 passiert).
    //
    // Auf dem LIVE-Build kehrt sich die Erwartung um: dort MUSS der Zaehler
    // laden duerfen. Ein Verstoss waere dann eine abgeschaltete Statistik —
    // dieselbe Sorte stiller Schaden, gegen die audit:csp gebaut ist.
    geprueftePunkte++;
    const csp = [...new Set(await page.evaluate(() => window.__cspVerstoesse ?? []))];
    const erwartet = csp.filter((v) => ZAEHLER_HOST.test(v));
    const unerwartet = csp.filter((v) => !ZAEHLER_HOST.test(v));
    cspGesehen = new Set(csp);
    if (unerwartet.length) melde('csp', `CSP-Verstoss: ${unerwartet.slice(0, 3).join(', ')}`);
    if (erwartet.length) {
      if (IST_VORSCHAU) erwarteteCsp++;
      else melde('csp', `der Zaehl-Host ist auf dem LIVE-Build blockiert: ${erwartet[0]} — die Besucherstatistik laedt nicht`);
    }

    // [4] Leitelement wirklich sichtbar
    geprueftePunkte++;
    const leit = page.locator(seite.leit);
    // warteLeit: das Leitelement zeichnet erst ein nachgeladenes Skript.
    if (seite.warteLeit) await leit.first().waitFor({ state: 'attached', timeout: seite.warteLeit }).catch(() => {});
    const anzahl = await leit.count();
    if (!anzahl) melde('leit', `Leitelement "${seite.leit}" fehlt`);
    else {
      if (!(await leit.first().isVisible())) melde('leit', `Leitelement "${seite.leit}" ist im DOM, aber unsichtbar`);
      if (seite.minAnzahl && anzahl < seite.minAnzahl)
        melde('leit', `nur ${anzahl}x "${seite.leit}", erwartet >= ${seite.minAnzahl}`);
    }

    // [5] kein waagerechter Ueberlauf
    //
    // Gemessen wird `document.body.scrollWidth` — und zwar genau der, nach
    // zwei verworfenen Anlaeufen, die beide die Negativkontrolle aufgedeckt
    // hat (09.08.2026):
    //
    //   · `documentElement.scrollWidth` ist NUTZLOS: die Seite setzt
    //     `overflow-x: clip` auf html UND body, der Wert wird dort auf die
    //     Fensterbreite gedeckelt. Ein eingeschobenes 3000px-Element blieb
    //     unbemerkt — die Zusicherung war unfaelschbar gruen.
    //   · Die „rechte Kante des breitesten Elements" ist ZU SCHARF: sie
    //     ignoriert, dass ein Elternelement beschneidet. Das Hero-Motiv
    //     (.hero__photo) ist absichtlich 1510px breit und wird vom
    //     Container geschnitten — es meldete 115px „Ueberlauf", den kein
    //     Besucher je sieht. Ein Dauer-Fehlalarm auf jeder Seite mit Hero.
    //
    // body.scrollWidth trifft beides richtig: es sieht echten Ueberlauf
    // (3000 gegen 1280) und respektiert das Beschneiden durch Vorfahren.
    // Waagerecht scrollende Kaesten (.vb-scrollbox) faelschen es ebenfalls
    // nicht — ihr Inhalt haengt an ihrem eigenen Scrollbereich.
    // Schwelle 4px, nicht 0: /archiv meldet 1281 statt 1280, ohne dass ein
    // einziges unbeschnittenes Element uebersteht (in einem isolierten
    // Rahmen nachgemessen, 09.08.2026) — Subpixel-Rundung aus Raendern und
    // Rastern. Was diese Pruefung finden SOLL, ist abgeschnittener Inhalt,
    // und der faengt bei zweistelligen Werten an (der DE-Patch-Fall unten:
    // 31px). Eine Schwelle, die Rauschen von Inhalt trennt, ist kein
    // aufgeweichter Test — eine bei 0 waere ein Dauer-Fehlalarm.
    geprueftePunkte++;
    const ueber = await page.evaluate(() =>
      Math.round(document.body.scrollWidth - window.innerWidth),
    );
    if (ueber > 4) melde('ueberlauf', `waagerechter Ueberlauf: ${ueber}px breiter als das Fenster`);

    // [6] Kein Element mit hidden-Attribut wird gezeichnet.
    //
    // Die UA-Regel [hidden]{display:none} verliert gegen JEDE Autor-Regel,
    // die display setzt. mobile-ux.css hebt unter 821 px jeden <button> auf
    // inline-flex, und der Crafting-Planer zeigte am Handy „Synced to your
    // account" neben „Sign in" und „Retry" (07.11.2026): die Skripte setzten
    // hidden richtig, der Browser zeichnete trotzdem. Seitdem gewinnt
    // [hidden] in assets/theme.css mit !important; diese Zusicherung haelt
    // das fest, auf jeder Leitseite und in jeder Variante, egal welches
    // Skript gerade was versteckt. Gemeldet wird nur das oberste gezeichnete
    // [hidden]-Element einer Kette. hidden="until-found" ist ausgenommen.
    geprueftePunkte++;
    const versteckt = await page.evaluate(() => {
      const alle = [...document.querySelectorAll('[hidden]:not([hidden="until-found"])')];
      const gezeichnet = alle
        .filter((el) => el.getClientRects().length > 0 && !el.parentElement?.closest('[hidden]:not([hidden="until-found"])'))
        .map((el) => {
          const name = el.tagName.toLowerCase() + (el.id ? `#${el.id}` : '') +
            (typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).join('.')}` : '');
          return `${name} („${(el.textContent || '').trim().slice(0, 30)}", display:${getComputedStyle(el).display})`;
        });
      return { n: alle.length, gezeichnet };
    });
    hiddenGeprueft += versteckt.n;
    if (versteckt.gezeichnet.length)
      melde('hidden', `${versteckt.gezeichnet.length} Element(e) mit hidden-Attribut gezeichnet: ${versteckt.gezeichnet.slice(0, 4).join(', ')}`);

    // [7] Filter-Schubladen am Telefon (assets/offcanvas.js). Gemessen
    // 09.11.2026: der Fokus blieb beim Oeffnen auf dem Knopf (inert lief noch),
    // und die Site-Nav (z 9600) lag ueber dem Kopf der Schublade (9250), ihr ✕
    // war nicht antippbar. Jede sichtbare Schublade auf jeder Leitseite: offen
    // geht der Fokus hinein, das erste Bedienelement liegt oben, Esc schliesst
    // und macht sie wieder inert.
    if (variante.breite <= 820) {
      const knoepfe = page.locator('[data-offcanvas-toggle]');
      for (let i = 0; i < (await knoepfe.count()); i++) {
        const knopf = knoepfe.nth(i);
        if (!(await knopf.isVisible())) continue;
        const id = await knopf.getAttribute('data-offcanvas-toggle');
        geprueftePunkte++;
        schubladen++;
        await knopf.click();
        await page.waitForTimeout(450);
        const offen = await page.evaluate((id) => {
          const panel = document.getElementById(id);
          if (!panel) return { fehlt: true };
          const a = document.activeElement;
          const erstes = [...panel.querySelectorAll('button, [href], input, select, textarea')].find((el) => el.getClientRects().length);
          let oben = null;
          if (erstes) {
            const r = erstes.getBoundingClientRect();
            const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            if (el && !erstes.contains(el)) oben = el.closest('#topbar') ? 'der Site-Nav' : el.tagName + (el.id ? `#${el.id}` : '');
          }
          return {
            offen: panel.classList.contains('is-open') && !panel.inert,
            fokusDrin: panel.contains(a),
            fokus: a ? a.tagName + (a.id ? `#${a.id}` : '') : '-',
            erstes: erstes ? erstes.tagName + (erstes.id ? `#${erstes.id}` : '') : null,
            oben,
          };
        }, id);
        if (offen.fehlt) { melde('schublade', `#${id}: Panel zum Knopf fehlt`); continue; }
        if (!offen.offen) { melde('schublade', `#${id} oeffnet nicht (is-open/inert)`); continue; }
        if (!offen.fokusDrin) melde('schublade', `#${id}: beim Oeffnen bleibt der Fokus draussen (${offen.fokus})`);
        if (offen.oben) melde('schublade', `#${id}: ${offen.erstes} liegt unter ${offen.oben}`);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(450);
        const zu = await page.evaluate((id) => {
          const panel = document.getElementById(id);
          return !panel.classList.contains('is-open') && panel.inert === true;
        }, id);
        if (!zu) melde('schublade', `#${id}: Esc schliesst nicht oder laesst sie bedienbar (inert fehlt)`);
      }
    }

    // Interaktionsprobe nur im Normalfall — sie soll das Verhalten belegen,
    // nicht dreimal dasselbe.
    if (seite.probe && variante.id === 'dunkel-1280') {
      geprueftePunkte++;
      const vor = { antworten: eigeneAntworten, rahmen: rahmenAntworten };
      const p = await seite.probe(page);
      if (p) melde('probe', p);
      else probeOhneBefund = true;
      probenLaeufe++;
      const imRahmen = rahmenAntworten - vor.rahmen;
      probenAntworten += eigeneAntworten - vor.antworten;
      probenRahmen += imRahmen;
      // Selbstauskunft je Szenario: Laedt die Probe Seiten in einen Rahmen
      // (minRahmenAntworten), muss der Lauscher deren Antworten gesehen haben.
      // Sonst waere [8] fuer genau diese Seiten taub und trotzdem gruen. Nur
      // nach einer Probe ohne Befund: Bricht sie vorher ab, hat sie die
      // Seiten gar nicht geladen.
      if (seite.minRahmenAntworten && !p && imRahmen < seite.minRahmenAntworten)
        melde('probe-lauscher', `waehrend der Probe nur ${imRahmen} Antworten aus Seiten in einem Rahmen mitgelesen, Untergrenze ${seite.minRahmenAntworten} — der Lauscher hoert die Seiten im Terminal nicht mehr; Ursache klaeren, nicht die Untergrenze senken`);
    }

    // [8] Nach dem ersten Blick. [1] und [2] werten aus, was beim Aufbau des
    // Dokuments angekommen war. Was spaeter kam (nachgeladene Dateien, alles,
    // was eine Probe bedient, im Hangar ganze Seiten im Fenster des
    // Terminals), stand danach nur noch in den Listen und nie in der Bilanz
    // (Review PR #355). pageerror und response melden alle Rahmen der Seite,
    // die Seiten im Terminal zaehlen also mit.
    geprueftePunkte++;
    await Promise.all(herkunft);
    const ohneServer = [...eingespielt].filter((i) => i >= gesehenHttp).sort((x, y) => x - y);
    const abgenommen = new Set(ohneServer.slice(0, variante.id === 'dunkel-1280' ? (seite.spieltEin ?? 0) : 0));
    probenEingespielt += abgenommen.size;
    if (seite.spieltEin && probeOhneBefund && ohneServer.length < seite.spieltEin)
      melde('probe-eingespielt', `das Szenario erklaert ${seite.spieltEin} selbst eingespielte Fehlantwort(en), die Probe hat ${ohneServer.length} eingespielt — die Ausnahme hat ihren Anlass verloren; spieltEin am Szenario anpassen`);
    const jsSpaet = jsFehler.slice(gesehenJs), httpSpaet = schlechteAntworten.filter((_, i) => i >= gesehenHttp && !abgenommen.has(i));
    if (jsSpaet.length) melde('js-spaet', `JS-Ausnahme nach dem Aufbau der Seite: ${jsSpaet.slice(0, 2).join(' | ')}`);
    if (httpSpaet.length) melde('http-spaet', `${httpSpaet.length} eigene Ressource(n) >= 400 nach dem Aufbau der Seite: ${httpSpaet.slice(0, 3).join(', ')}`);
    // Ein Stilblatt, das mit 404 oder 500 antwortet, taucht in [2] nie auf:
    // Die Fehlerseite ist text/html, mit nosniff verwirft der Browser sie, und
    // die Anfrage endet als abgebrochen statt als Antwort (gemessen am
    // 13.11.2026 beim Rotlauf zu dieser Zusicherung; ein Skript meldet seine
    // 404 dagegen). Abgebrochene Anfragen sind als Signal unbrauchbar, jeder
    // Seitenwechsel im Fenster des Terminals bricht welche ab. Das Urteil
    // kommt deshalb aus den Dokumenten, auf zwei Wegen:
    //   · gehoert: das error, das der Meldeweg oben in irgendeinem Dokument
    //     des Seitenaufrufs gehoert hat, wann auch immer;
    //   · gesehen: in den Dokumenten, die es jetzt noch gibt, sind die Regeln
    //     jedes eingebundenen eigenen Blatts lesbar. Ein Blatt (link.sheet)
    //     bekommt auch das gescheiterte, erst der Griff nach cssRules wirft
    //     dort (gemessen). Dieser Blick wartet zugleich auf Blaetter, die
    //     noch unterwegs sind, und er haelt den Meldeweg ehrlich: Was er
    //     findet, zaehlt auch dann, wenn der Meldeweg es nicht gehoert hat.
    geprueftePunkte++;
    const ohneBlatt = new Map(); // je Dokument die Blaetter, die dort nicht geladen sind
    const merke = (wo, imRahmen, was) => {
      const k = `${imRahmen ? 'rahmen' : 'oben'} ${wo}`;
      if (!ohneBlatt.has(k)) ohneBlatt.set(k, { wo, imRahmen, was: new Set() });
      ohneBlatt.get(k).was.add(was);
    };
    for (const rahmen of page.frames()) {
      // Fehlen darf hier nur ein Dokument, das es nachweislich nicht mehr gibt
      // (der Rahmen ist weg oder zeigt keine eigene Seite mehr). Ein Dokument,
      // das noch da ist und sich nicht lesen laesst (nach 10 s nicht fertig
      // geladen, oder die Abfrage wirft), wurde bis zur dritten Review-Runde
      // von PR #355 still uebersprungen, und die Blaetter der anderen
      // Seitenaufrufe hielten die Untergrenze trotzdem. Jetzt ist das ein
      // Befund. Zwei Anlaeufe: Wechselt das Dokument waehrend des Lesens,
      // gilt der zweite dem neuen.
      let b = null, grund = '';
      for (let anlauf = 0; anlauf < 2 && !b; anlauf++) {
        if (rahmen.isDetached() || !rahmen.url().startsWith(BASE)) { grund = ''; break; }
        try {
          await rahmen.waitForFunction(() => document.readyState === 'complete', null, { timeout: 10000 });
          b = await rahmen.evaluate(async () => {
            const alle = [...document.querySelectorAll('link[rel~="stylesheet"]:not([rel~="alternate"])')]
              .filter((l) => !l.disabled && new URL(l.href, location.href).origin === location.origin);
            // Ein Blatt, das ein Skript eben erst eingehaengt hat (die Suche laedt
            // ihres beim ersten Oeffnen), ist noch unterwegs und hat noch kein
            // sheet: auf sein load oder error warten, hoechstens 5 s, statt es
            // als gescheitert zu lesen.
            await Promise.all(alle.filter((l) => !l.sheet).map((l) => new Promise((fertig) => {
              l.addEventListener('load', fertig, { once: true });
              l.addEventListener('error', fertig, { once: true });
              setTimeout(fertig, 5000);
            })));
            const geladen = (l) => { try { return !!l.sheet && l.sheet.cssRules.length >= 0; } catch { return false; } };
            return { n: alle.length, ohne: alle.filter((l) => !geladen(l)).map((l) => l.getAttribute('href')), wo: location.pathname };
          });
        } catch (e) {
          grund = e.message.split('\n')[0];
        }
      }
      const imRahmen = rahmen !== page.mainFrame();
      if (!b) {
        if (grund && !rahmen.isDetached() && rahmen.url().startsWith(BASE))
          melde('stilblatt-blick', `die Stilblaetter von ${new URL(rahmen.url()).pathname}${imRahmen ? ' (Seite im Rahmen)' : ''} liessen sich am Ende nicht lesen: ${grund} — das Dokument ist noch da, sein Blick fehlt in der Bilanz`);
        continue;
      }
      stilDokumente++;
      stilblaetter += b.n - b.ohne.length;
      for (const was of b.ohne) merke(b.wo, imRahmen, was);
    }
    for (const g of gehoert.gescheitert) merke(g.wo, g.imRahmen, g.was);
    for (const d of ohneBlatt.values())
      melde('stilblatt', `${d.was.size} Stilblatt/Stilblaetter nicht geladen${d.imRahmen ? ` in ${d.wo} (Seite im Rahmen)` : ''}: ${[...d.was].slice(0, 3).join(', ')}`);
    stilGehoert += gehoert.blaetter;
    stilRahmen += gehoert.blaetterImRahmen;
    // Selbstauskunft je Szenario, wie minRahmenAntworten oben: Laedt die Probe
    // Seiten in einen Rahmen, muss der Meldeweg dort Blaetter laden gehoert
    // haben. Sonst hinge er nur noch im Dokument oben und waere fuer die
    // Seiten im Terminal taub und trotzdem gruen.
    if (seite.minRahmenBlaetter && probeOhneBefund && gehoert.blaetterImRahmen < seite.minRahmenBlaetter)
      melde('stil-lauscher', `nur ${gehoert.blaetterImRahmen} geladene Stilblaetter aus Seiten in einem Rahmen gehoert, Untergrenze ${seite.minRahmenBlaetter} — der Meldeweg aus den Dokumenten hoert die Seiten im Terminal nicht mehr; Ursache klaeren, nicht die Untergrenze senken`);

    // CSP wie [3], fuer den Rest: [3] liest einmal, am ersten Blick, und nur
    // im Dokument oben. Was der Meldeweg darueber hinaus gehoert hat, kam
    // spaeter oder aus einer Seite in einem Rahmen. Gleiche Erwartung wie
    // dort: Der Zaehl-Host darf nur im Vorschau-Bau verstossen.
    geprueftePunkte++;
    const cspNeu = [...gehoert.csp].filter(([v]) => !cspGesehen.has(v));
    cspGehoertGesamt += gehoert.csp.size;
    cspSpaetGesamt += cspNeu.length;
    const woher = ([v, d]) => `${v}${d.imRahmen ? ` in ${d.wo} (Seite im Rahmen)` : ''}`;
    const cspUnerwartet = cspNeu.filter(([v]) => !ZAEHLER_HOST.test(v));
    if (cspUnerwartet.length)
      melde('csp-spaet', `CSP-Verstoss nach dem Aufbau der Seite oder in einer Seite in einem Rahmen: ${cspUnerwartet.slice(0, 3).map(woher).join(', ')}`);
    const cspZaehler = cspNeu.filter(([v]) => ZAEHLER_HOST.test(v));
    if (cspZaehler.length && !IST_VORSCHAU)
      melde('csp-spaet', `der Zaehl-Host ist auf dem LIVE-Build blockiert: ${woher(cspZaehler[0])} — die Besucherstatistik laedt nicht`);
    // Selbstauskunft: Was [3] im Dokument gelesen hat, muss auch der Meldeweg
    // gehoert haben, es ist dasselbe Ereignis. Sonst waere er fuer CSP taub.
    const cspTaub = [...cspGesehen].filter((v) => !gehoert.csp.has(v));
    if (cspTaub.length)
      melde('csp-lauscher', `[3] hat im Dokument ${cspTaub.length} CSP-Verstoss/Verstoesse gelesen, die der Meldeweg aus den Dokumenten nicht gehoert hat (${cspTaub[0]}) — [8] waere fuer CSP taub; Ursache klaeren`);
  } catch (e) {
    melde('aufruf', `Aufruf fehlgeschlagen: ${e.message.split('\n')[0]}`);
  } finally {
    await page.close();
  }
}

/* ---------- Welches Artefakt liegt da? ----------
   Am ARTEFAKT erkannt (gesperrte robots.txt), nicht an einer Umgebungs-
   variablen — dasselbe Signal, das deploy-staging.yml am fertigen Image
   prueft und das audit:site seit dem 09.08.2026 nutzt. Der Unterschied ist
   nicht kosmetisch: Vorschau- und Live-Build erwarten beim Zaehl-Host das
   GEGENTEIL voneinander. */
let IST_VORSCHAU = false;
try {
  const r = await fetch(`${BASE}/robots.txt`, { headers: GATE_BYPASS_HEADERS });
  IST_VORSCHAU = /^Disallow:\s*\/\s*$/m.test(await r.text());
} catch (e) {
  console.error(`\n${BASE}/robots.txt ist nicht erreichbar (${e.message}) — laeuft der Server?\n`);
  process.exit(2);
}

/* ---------- Traegt dieses Artefakt den Hangar? ----------
   Der Live-Bau laesst die Hangar-Routen weg (hangar-switch.mjs: der Betreiber
   hat am 31.10.2026 entschieden, dass live alles AUSSER dem Hangar bekommt).
   Die zwei Hangar-Szenarien liefen trotzdem und fanden 404 — das hat am
   01.11.2026 den Live-Deploy von 2b43b068 gerissen, nachdem Schiene A gruen
   war: die sechs Hangar-Tore dort kennen nurMitHangar, dieser Test nicht.
   Gefragt wird deshalb dieselbe Stelle wie dort, nur ueber das Netz. */
const MIT_HANGAR = await hangarImArtefaktUeberNetz(BASE, GATE_BYPASS_HEADERS);

/* ---------- Lauf ---------- */
console.log(`\n=== Browser-Rauchtest gegen ${BASE} ===`);
console.log(`Artefakt: ${IST_VORSCHAU ? 'Vorschau-Build (site-weit noindex)' : 'Live-Build'}`);
console.log(`Hangar im Artefakt: ${MIT_HANGAR ? 'ja' : 'nein — Hangar-Szenarien entfallen'}`);
// Selbstauskunft, unter welcher Bedingung dieser Lauf gruen war (Grundsatz
// 7) — und dieselbe Zeile macht sichtbar, wenn jemand lokal versehentlich
// MIT Bypass misst.
console.log(`Testpilot-Tor-Bypass: ${GATE_BYPASS ? 'MIT Bypass geprueft (SMOKE_GATE_BYPASS gesetzt)' : 'ohne Bypass'}`);
console.log(`Browser: ${BROWSER}${BROWSER_ARGS.length ? ` (${BROWSER_ARGS.join(' ')})` : ''}\n`);

const browser = await chromium.launch({ executablePath: BROWSER, headless: !KOPF, args: BROWSER_ARGS });
const gewaehlt = NUR ? SEITEN.filter((s) => s.id === NUR) : SEITEN;
if (!gewaehlt.length) {
  console.error(`Unbekannte Seite "${NUR}". Bekannt: ${SEITEN.map((s) => s.id).join(', ')}`);
  await browser.close();
  process.exit(2);
}
const seiten = gewaehlt.filter((s) => MIT_HANGAR || !s.nurMitHangar);
const entfallen = gewaehlt.length - seiten.length;
if (entfallen) console.log(`${entfallen} Szenario(en) entfallen: nicht im Artefakt (nurMitHangar).`);
if (!seiten.length) {
  // Ausdruecklich NICHT gruen: hier wurde nichts geprueft (Grundsatz 2).
  console.error(`\n"${NUR}" gehoert zum Hangar, und dieses Artefakt traegt ihn nicht — nichts geprueft.\n`);
  await browser.close();
  process.exit(2);
}

for (const variante of VARIANTEN) {
  const dran = seiten.filter((s) => variante.alle || s.schwer);
  if (!dran.length) continue;
  console.log(`\n──────── Variante ${variante.id} (${dran.length} Seiten) ────────`);
  const kontext = await browser.newContext({
    viewport: { width: variante.breite, height: variante.hoehe },
    colorScheme: variante.schema,
    ignoreHTTPSErrors: true,
    extraHTTPHeaders: GATE_BYPASS_HEADERS,
  });
  // CSP-Verstoesse am Dokument mitschreiben — das ist das einzige Signal,
  // das den echten nginx-Header prueft. Muss VOR dem ersten Laden haengen.
  await kontext.addInitScript(() => {
    window.__cspVerstoesse = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__cspVerstoesse.push(`${e.violatedDirective} ${e.blockedURI || ''}`.trim());
    });
  });
  // Fremde Hosts abbrechen: CI hat keinen verlaesslichen Weg ins Netz, und
  // der Ausfall eines Dritten ist kein Fehler dieser Seite.
  await kontext.route('**/*', (route) => {
    route.request().url().startsWith(BASE) ? route.continue() : route.abort();
  });

  for (const s of dran) {
    const fassungen = [['en', s.en]];
    if (s.de) fassungen.push(['de', s.de]);
    for (const [sprache, pfad] of fassungen) {
      process.stdout.write(`  ${s.id}/${sprache} … `);
      const vorher = fehler.length;
      await pruefe(kontext, variante, s, pfad, sprache);
      console.log(fehler.length === vorher ? 'ok' : 'FEHLER');
    }
  }
  await kontext.close();
}
await browser.close();

/* ---------- Urteil ---------- */
console.log(`\n=== Bilanz ===`);
console.log(`  Seitenaufrufe: ${aufrufe}   Untergrenze: ${MIN_AUFRUFE}`);
console.log(`  gepruefte Einzelpunkte: ${geprueftePunkte}`);
console.log(`  [6] Elemente mit hidden-Attribut angesehen: ${hiddenGeprueft}   Untergrenze: ${MIN_HIDDEN}`);
const SYNC_SOLL = SYNC_BREITEN.length * SYNC_ZUSTAENDE.length * 2 * 2; // je Breite und Zustand zwei Anzeigen, zwei Sprachen
const mitPlaner = seiten.some((s) => s.id === 'crafting-planer');
if (mitPlaner) console.log(`  Konto-Anzeigen des Crafting-Planers geprueft: ${syncAnzeigen} von ${SYNC_SOLL}`);
console.log(`  [7] Filter-Schubladen am Telefon geprueft: ${schubladen}   Untergrenze: ${MIN_SCHUBLADEN}`);
// Signaturen-Spalte der Mining-Werkbank am Telefon: je Breite und Sprache
// eine Messung. Ohne Klinke liefe eine Probe, die den Knopf nicht mehr
// findet und still nichts misst, gruen durch.
const MINING_HANDY_SOLL = MINING_HANDY.length * 2;
const mitMining = seiten.some((x) => x.id === 'mining-thema');
if (mitMining) console.log(`  Mining-Werkbank am Telefon: Signaturen-Spalte ${miningHandy}-mal gemessen   Untergrenze: ${MINING_HANDY_SOLL}`);
// Refinery als Gast: je Sprache ein durchgespielter Weg (Formular, Ablage,
// Neuladen, Abholen). Weniger heisst, die Probe brach vor dem Weg ab.
const REFINERY_GAST_SOLL = 2;
if (seiten.some((x) => x.id === 'refinery')) {
  console.log(`  Refinery als Gast: ${refineryGast} Wege durchgespielt   Untergrenze: ${REFINERY_GAST_SOLL}`);
  if (refineryGast < REFINERY_GAST_SOLL && !fehler.some((f) => f.includes('Refinery als Gast')))
    fehler.push(`Refinery als Gast: nur ${refineryGast} von ${REFINERY_GAST_SOLL} Wegen durchgespielt — leerlaufende Probe? Ursache klaeren, nicht die Untergrenze senken`);
  // Netto pro Stunde (F06): je Sprache ein durchgerechneter Vergleich.
  console.log(`  Refinery-Vergleich Netto pro Stunde: ${refineryVergleich}-mal durchgerechnet   Untergrenze: ${REFINERY_GAST_SOLL}`);
  if (refineryVergleich < REFINERY_GAST_SOLL && !fehler.some((f) => f.includes('Refinery-Vergleich') || f.includes('Refinery: der Vergleich') || f.includes('Refinery als Gast')))
    fehler.push(`Refinery-Vergleich: nur ${refineryVergleich} von ${REFINERY_GAST_SOLL} Vergleichen durchgerechnet — leerlaufende Probe? Ursache klaeren, nicht die Untergrenze senken`);
}
// Pfeile der Nebenknoepfe im Blatt der Items-Werkbank: je Sprache
// mindestens „Set ansehen“. Weniger heisst, die Probe kam nicht ins Blatt.
const NEBEN_PFEILE_SOLL = 2;
if (seiten.some((x) => x.id === 'items')) {
  console.log(`  Items-Werkbank: ${nebenPfeile} Nebenknoepfe auf ihren Pfeil am rechten Rand gemessen   Untergrenze: ${NEBEN_PFEILE_SOLL}`);
  // Bricht die Probe vorher ab (eigener Befund unter items/…), kam sie nie
  // ins Blatt; das steht dann schon dort und nicht noch einmal hier.
  if (nebenPfeile < NEBEN_PFEILE_SOLL && !fehler.some((f) => f.startsWith('items/')))
    fehler.push(`Items-Werkbank: nur ${nebenPfeile} Nebenknoepfe gemessen, Untergrenze ${NEBEN_PFEILE_SOLL} — leerlaufende Probe? Ursache klaeren, nicht die Untergrenze senken`);
}
// Crafting-Knopf im Blatt und der Weg zurueck (probeCraftKnopf): je Sprache
// mindestens ein Blatt je Art (Link, ausgegraut) und je ein Rueckweg am
// Schreibtisch und am Telefon.
const CRAFT_KNOEPFE_SOLL = 4, CRAFT_RUECKWEGE_SOLL = 4;
if (seiten.some((x) => x.id === 'items')) {
  console.log(`  Items-Werkbank: ${craftKnoepfe} Blaetter auf ihren Crafting-Knopf geprueft   Untergrenze: ${CRAFT_KNOEPFE_SOLL}`);
  console.log(`  Items-Werkbank: ${craftRueckwege} Rueckwege aus dem Crafting aufs Item gemessen   Untergrenze: ${CRAFT_RUECKWEGE_SOLL}`);
  if ((craftKnoepfe < CRAFT_KNOEPFE_SOLL || craftRueckwege < CRAFT_RUECKWEGE_SOLL) && !fehler.some((f) => f.startsWith('items/')))
    fehler.push(`Items-Werkbank: nur ${craftKnoepfe} Crafting-Knoepfe und ${craftRueckwege} Rueckwege geprueft, Untergrenzen ${CRAFT_KNOEPFE_SOLL} und ${CRAFT_RUECKWEGE_SOLL} — leerlaufende Probe? Ursache klaeren, nicht die Untergrenze senken`);
}
// Menueknopf oben rechts: je Sprache jede Breite aus MENUE_BREITEN offen
// gemessen. Weniger heisst, die Probe brach vorher ab oder lief nicht.
const MENUE_SOLL = 2 * MENUE_BREITEN.length;
if (seiten.some((x) => x.id === 'start')) {
  console.log(`  Menueknopf: offen an ${menueBreiten} Breiten gemessen (X und Kappe im Rahmen, nichts uebereinander)   Untergrenze: ${MENUE_SOLL}`);
  if (menueBreiten < MENUE_SOLL && !fehler.some((f) => f.includes('Menueknopf')))
    fehler.push(`Menueknopf: nur ${menueBreiten} von ${MENUE_SOLL} Breiten gemessen — leerlaufende Probe? Ursache klaeren, nicht die Untergrenze senken`);
}
// Grossbild: je Sprache jedes Fenster aus GROSS_FENSTER gemessen.
const GROSS_SOLL = 2 * GROSS_FENSTER.length;
if (seiten.some((x) => x.id === 'start')) {
  console.log(`  Grossbild: an ${grossFenster} Fenstern gemessen (Wurzelschrift, Kopfleiste und Logo-Zeichen wachsen mit, kein Ueberlauf)   Untergrenze: ${GROSS_SOLL}`);
  if (grossFenster < GROSS_SOLL && !fehler.some((f) => f.includes('Grossbild')))
    fehler.push(`Grossbild: nur ${grossFenster} von ${GROSS_SOLL} Fenstern gemessen — leerlaufende Probe? Ursache klaeren, nicht die Untergrenze senken`);
}
// Fundorte-Umschalter und Gast-Vorlagen (F01, 9.3): je Sprache ein Weg.
const MINING_FUNDORTE_SOLL = 2;
if (mitMining) {
  console.log(`  Mining-Werkbank: Fundorte und Gast-Vorlagen ${miningFundorte}-mal durchgespielt   Untergrenze: ${MINING_FUNDORTE_SOLL}`);
  if (miningFundorte < MINING_FUNDORTE_SOLL && !fehler.some((f) => f.includes('Mining-Werkbank (Fundorte')))
    fehler.push(`Mining-Werkbank (Fundorte, Vorlagen): nur ${miningFundorte} von ${MINING_FUNDORTE_SOLL} Wegen durchgespielt — leerlaufende Probe? Ursache klaeren, nicht die Untergrenze senken`);
}
if (mitMining && miningHandy < MINING_HANDY_SOLL && !fehler.some((f) => f.includes('Mining-Werkbank am Telefon')))
  fehler.push(`Mining-Werkbank am Telefon: nur ${miningHandy} von ${MINING_HANDY_SOLL} Messungen der Signaturen-Spalte — leerlaufende Probe? Ursache klaeren, nicht die Untergrenze senken`);
if (seiten.some((x) => x.id === 'hangar-layout')) console.log(`  Fussleiste des Hangars: ${fussBreiten} Breiten gemessen, an ${fussEng} wichen Namen den Zeichen (Untergrenze ${FUSS_MIN_ENG} je Sprache), an ${fussNeben} rueckte sie neben die Zeichen der Buehne (Untergrenze 1 je Sprache)`);
if (seiten.some((x) => x.id === 'hangar-layout')) {
  console.log(`  Items-Werkbank im Fenster des Terminals: ${itemsFenster} Kaesten gemessen, ohne Seitenrollen und Anschnitt   Untergrenze: ${TERM_ITEMS_KAESTEN.length}; Leiste oder Blatt mit Ueberlauf bis unten gerollt: ${itemsRollen}   Untergrenze: ${TERM_ITEMS_KAESTEN.length}`);
  if (itemsFenster < TERM_ITEMS_KAESTEN.length && !fehler.some((f) => f.includes('Terminal')))
    fehler.push(`Terminal: die Items-Werkbank im Fenster wurde nur in ${itemsFenster} Kaesten gemessen, Untergrenze ${TERM_ITEMS_KAESTEN.length} — leerlaufende Probe? Ursache klaeren, nicht die Untergrenze senken`);
  if (itemsFenster >= TERM_ITEMS_KAESTEN.length && itemsRollen < TERM_ITEMS_KAESTEN.length && !fehler.some((f) => f.includes('Terminal')))
    fehler.push(`Terminal: in der Items-Werkbank im Fenster rollten nur ${itemsRollen} Mal Leiste oder Blatt mit Ueberlauf bis unten, Untergrenze ${TERM_ITEMS_KAESTEN.length} (das Blatt ist in jedem Kasten hoeher als das Fenster) — misst die Probe noch? Ursache klaeren, nicht die Untergrenze senken`);
}
if (seiten.some((x) => x.id === 'hangar-layout')) console.log(`  Leitstand: ${leitKnoepfe} Bedienelemente in der Tab-Reihenfolge auf ihren Platz im Bild geprueft (Untergrenze ${LEIT_MIN_KNOEPFE} je Sprache)`);
if (probenLaeufe) console.log(`  Proben: ${probenLaeufe} gefahren, dabei ${probenAntworten} Antworten eigener Ressourcen mitgelesen, ${probenRahmen} davon aus Seiten in einem Rahmen; ${probenEingespielt} Fehlantwort(en) hat eine Probe selbst eingespielt, wie am Szenario erklaert (nicht gewertet)`);
console.log(`  [8] Stilblaetter: ${stilGehoert} beim Laden gehoert, ${stilRahmen} davon in Seiten in einem Rahmen; am Ende ${stilblaetter} mit lesbarem Blatt in ${stilDokumente} Dokumenten   Untergrenze beider Zaehler: eines je Seitenaufruf (${aufrufe})`);
if (stilblaetter < aufrufe)
  fehler.push(`[8] nur ${stilblaetter} geladene Stilblaetter bei ${aufrufe} Seitenaufrufen gezaehlt — leerlaufende Abfrage? Ursache klaeren, nicht die Untergrenze senken`);
if (stilGehoert < aufrufe)
  fehler.push(`[8] der Meldeweg aus den Dokumenten hat nur ${stilGehoert} Stilblaetter laden gehoert bei ${aufrufe} Seitenaufrufen — taub? Ursache klaeren, nicht die Untergrenze senken`);
console.log(`  [8] CSP-Verstoesse ueber den Meldeweg aus den Dokumenten: ${cspGehoertGesamt} gehoert, ${cspSpaetGesamt} davon nach dem ersten Blick oder aus einer Seite in einem Rahmen`);
if (schubladen < MIN_SCHUBLADEN && !NUR)
  fehler.push(`[7] nur ${schubladen} Filter-Schubladen geprueft, Untergrenze ist ${MIN_SCHUBLADEN} — leerlaufende Abfrage? Ursache klaeren, nicht die Untergrenze senken`);
if (hiddenGeprueft < MIN_HIDDEN && !NUR)
  fehler.push(`[6] nur ${hiddenGeprueft} Elemente mit hidden-Attribut angesehen, Untergrenze ist ${MIN_HIDDEN} — leerlaufende Abfrage? Ursache klaeren, nicht die Untergrenze senken`);
if (mitPlaner && syncAnzeigen < SYNC_SOLL && !fehler.some((f) => f.includes('Crafting-Planer')))
  fehler.push(`Crafting-Planer: nur ${syncAnzeigen} von ${SYNC_SOLL} Konto-Anzeigen geprueft`);
if (IST_VORSCHAU)
  console.log(`  erwartete CSP-Verstoesse (Zaehl-Host, im Vorschau-Build gewollt): ${erwarteteCsp}`);
if (aufrufe < MIN_AUFRUFE && !NUR)
  fehler.push(`nur ${aufrufe} Seitenaufrufe, Untergrenze ist ${MIN_AUFRUFE} — Ursache klaeren, nicht die Untergrenze senken`);

// Ausnahmen sichtbar halten — und den Zombie-Waechter fahren.
if (erklaert.length) {
  console.log(`\n  ⚠ Durch benannte Ausnahmen erklaert (${erklaert.length}) — offene Schulden:`);
  for (const e of erklaert) console.log(`    · ${e}`);
}
if (!NUR) {
  for (const a of AUSNAHMEN) {
    if (benutzteAusnahmen.has(a.id)) continue;
    fehler.push(
      `Ausnahme "${a.id}" hat in diesem Durchgang nichts erklaert — der Befund ist weg. Ausnahme ersatzlos entfernen (Zombie-Waechter).`,
    );
  }
}

if (fehler.length) {
  console.error(`\nbrowser-smoke: ${fehler.length} FEHLER\n`);
  for (const f of fehler) console.error(`  · ${f}`);
  console.error('');
  process.exit(1);
}
console.log('\nbrowser-smoke: ALLE ZUSICHERUNGEN ERFUELLT ✓\n');
