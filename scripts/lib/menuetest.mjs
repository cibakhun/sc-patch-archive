/* ============================================================
   menuetest.mjs — der 3-Minuten-Menuetest fuer die Testpiloten.

   ANLASS (28.11.2026): Krisz will wissen, ob Spieler ueber das neue Menue
   finden, was sie suchen („wir brauchen ein test der insgesamt so 3 min
   geht. alles andere ist turture“, „nur die neue seite testen“; Ja zur
   Testseite auf staging um 20:46 UTC). Plan:
   ux-audit/informationsarchitektur/nutzertest/testplan-3-minuten.md im
   Projektordner.

   Ablauf: sechs Aufgaben in zufaelliger Reihenfolge; das Menue steht als
   reine Textliste da (Bereich › Seite, wie im echten Menue, ohne Design und
   ohne Suche). Je Aufgabe zaehlen: richtig gefunden, ohne Umweg, der erste
   Klick, die Zeit. Dazu eine freiwillige Schlussfrage.

   Die Seite gibt es NUR im Vorschau-Bau (STAGING=1): staging liegt hinter
   dem Testpiloten-Tor, live bekommt sie nie. Die Routen haengt
   astro.config.mjs (menuetestRoutes) nur dann ein; sie liegen bewusst
   NICHT unter src/pages/. verify:menuetest prueft am Artefakt, dass das
   Menue der Testseite dem ausgelieferten Menue gleicht, dass jede Aufgabe
   ein Ziel darin hat, dass nichts auf die Seite verlinkt und dass der
   Live-Bau sie nicht traegt.

   Ist der Test vorbei, faellt die Seite mit dieser Datei wieder heraus.

   Kein Netz, kein git, kein Kindprozess, kein node:-Modul: das Skript der
   Testseite buendelt `wertung` von hier, damit Seite und Tor dieselbe
   Regel haben.
   ============================================================ */

/** Die Routen: Muster und Datei (relativ zum Projektordner). */
export const MENUETEST_ROUTES = [
  { pattern: '/menuetest', entrypoint: './src/menuetest-routes/menuetest.astro' },
  { pattern: '/de/menuetest', entrypoint: './src/menuetest-routes/de/menuetest.astro' },
];

/** Was der Vorschau-Bau tragen muss und der Live-Bau nicht tragen darf (relativ zu dist/). */
export const MENUETEST_DIST_FILES = ['menuetest.html', 'de/menuetest.html'];

/**
 * Die sechs Aufgaben aus dem Testplan (Stand 28.11.2026, 21:45 Uhr). `ziel`
 * ist der Schluessel einer Seite in src/lib/bereiche.ts: dort ist die
 * Aufgabe richtig geloest.
 */
export const MENUETEST_AUFGABEN = [
  {
    nr: 1,
    ziel: 'items',
    text: {
      de: 'Du willst wissen, wo man den Antium-Torso bekommt.',
      en: 'You want to know where to get the Antium torso.',
    },
  },
  {
    nr: 2,
    ziel: 'crafting',
    text: {
      de: 'Welche Materialien brauchst du für eine schwere Rüstung?',
      en: 'Which materials do you need for a heavy armor?',
    },
  },
  {
    nr: 3,
    ziel: 'items',
    text: {
      de: 'Du willst alle Helme sehen.',
      en: 'You want to see all helmets.',
    },
  },
  {
    nr: 4,
    ziel: 'loadout',
    text: {
      de: 'Welche Komponenten hat die Gladius, mit allen Werten?',
      en: 'Which components does the Gladius have, with every stat?',
    },
  },
  {
    nr: 5,
    ziel: 'refinery',
    text: {
      de: 'Lohnt sich die Raffinerie in Pyro für Quantanium?',
      en: 'Is the refinery in Pyro worth it for Quantanium?',
    },
  },
  {
    nr: 6,
    ziel: 'wikelo',
    text: {
      de: 'Was will Wikelo für die Polaris?',
      en: 'What does Wikelo want for the Polaris?',
    },
  },
];

/** Hoechstzeit je Aufgabe, die gespeichert wird (10 Minuten). */
export const MAX_MS = 600000;

/** Hoechstlaenge der freiwilligen Antwort auf die Schlussfrage. */
export const MAX_ANMERKUNG = 1000;

/**
 * Was in den Stand von Menue und Aufgaben eingeht. Seite und Tor bilden
 * daraus SHA-256 und nehmen die ersten 8 Hexzeichen. Jeder Lauf traegt den
 * Stand mit: Aendert sich ein Name oder eine Aufgabe und wird nur diese
 * Aufgabe noch einmal getestet (Testplan, „Entscheidung danach“), trennt er
 * die Laeufe.
 * @param {unknown} baum  die Gruppen der Testseite (siehe MenueTest.astro)
 * @param {'de'|'en'} sprache
 */
export function standQuelle(baum, sprache) {
  const aufgaben = MENUETEST_AUFGABEN.map((a) => [a.nr, a.ziel, a.text[sprache]]);
  return JSON.stringify([sprache, baum, aufgaben]);
}

/**
 * Was in die Kennung des Tests eingeht: nur Schluessel (Bereiche, Seiten,
 * Ziele der Aufgaben), keine Namen und keine Sprache. Die Seite merkt sich
 * damit im Browser, dass dieser Test hier schon gemacht wurde, auch wenn
 * der zweite Lauf in der anderen Sprache startet (CodeRabbit, #492).
 * @param {{ key: string, seiten: { key: string }[] }[]} baum
 */
export function kennungQuelle(baum) {
  return JSON.stringify([baum.map((g) => [g.key, g.seiten.map((p) => p.key)]), MENUETEST_AUFGABEN.map((a) => [a.nr, a.ziel])]);
}

/**
 * Die Wertung einer Aufgabe aus dem, was der Tester getan hat. Laeuft im
 * Browser (das Skript von MenueTest.astro buendelt sie) und im Tor
 * (verify:menuetest fuehrt sie mit Probefaellen aus).
 *
 * `weg` ist die Folge der Klicks: ['g', <Bereich>] Bereich geoeffnet,
 * ['z'] zurueck zur Bereichsliste, ['s', <Seite>] Seite angetippt.
 * `gewaehlt` ist die bestaetigte Seite oder null („Weiß ich nicht“).
 *
 * - richtig: die bestaetigte Seite ist das Ziel der Aufgabe.
 * - direkt (ohne Umweg): richtig, genau ein Bereich geoeffnet, kein Zurueck.
 * - erster: der erste geoeffnete Bereich, sonst null.
 */
export function wertung(ziel, weg, gewaehlt) {
  let erster = null;
  let bereiche = 0;
  let zurueck = 0;
  for (const schritt of weg) {
    if (schritt[0] === 'g') {
      bereiche++;
      if (erster === null) erster = schritt[1];
    } else if (schritt[0] === 'z') zurueck++;
  }
  const richtig = gewaehlt !== null && gewaehlt === ziel;
  return { richtig, direkt: richtig && bereiche === 1 && zurueck === 0, erster };
}
