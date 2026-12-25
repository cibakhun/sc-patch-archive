/* ============================================================
   gate-registry.mjs — EIN Verzeichnis aller Pruefstrecken.

   WARUM ES DEN GIBT: Bis zum 09.08.2026 existierte die Torliste genau
   einmal — als RUN-Zeile im Dockerfile. `package.json` wusste nichts von
   ihr, lokal gab es keinen Begriff von "dem Tor", und ein neues
   Pruefskript konnte lose liegen bleiben, ohne dass irgendetwas meckert.
   Genau so sind neun Pruefer entstanden, die an keinem Tor hingen; ein
   Messlauf am 09.08.2026 fand zwei davon ROT, ohne dass es jemand wusste
   (verify:mining meldete einen echten Patch-Verzug, verify:items einen
   Wiki-Verzug). Konzept: docs/maschinelle-validierung.md, Baustein B3.

   Diese Datei ist ab jetzt die Wahrheit. `scripts/run-gate.mjs` fuehrt
   aus, was hier steht (`npm run gate` / `npm run gate:data`), und
   `scripts/verify-wiring.mjs` haelt Verzeichnis, Dateibestand und
   package.json deckungsgleich. Ein Pruefskript ohne Eintrag ist damit
   selbst ein roter Befund.

   SCHIENEN (docs/maschinelle-validierung.md, § 5):
     A  Auslieferung — laeuft im Docker-Build vor dem Image und lokal vor
        jedem Push. Harte Umgebungsregeln: kein git, kein Netz, keine
        Data.p4k, deterministisch. Rot ⇒ kein Image ⇒ der letzte gute
        Stand bleibt online.
     B  Datenlauf — laeuft lokal auf der Betreiber-Maschine, wo Data.p4k,
        installierter Client und freier UEX-Zugang existieren. Diese
        Pruefungen koennen prinzipbedingt NIE in CI laufen (UEX sperrt
        Rechenzentren: 403, ein Token hilft nicht).
     C  Deploy — fragt die ausgelieferte Seite, nicht den Code.
     null  Werkzeug, kein Pruefer. Braucht `why`.

   FELDER:
     id        Anzeigename (= npm-Skript, wo es eins gibt)
     npm       npm-Skript; run-gate loest daraus den echten Befehl auf
     script    die Datei (Bijektionspruefung in verify-wiring)
     rail      'A' | 'B' | 'C' | null
     checks    was es prueft, in einem Satz
     env       PFLICHT, sobald ein Schiene-A-Skript git/Kindprozess/Netz
               beruehrt: wie ist es gegattert? Faellt das Muster im
               Skript weg, ist die Marke ein Zombie und das Tor reisst
               (verify-wiring Zusicherung 4). Anlass: cf58c76 — ein
               ungegatterter git-Aufruf riss am 08.08.2026 jeden
               staging-Build, und staging lieferte knapp vier Stunden
               still den Vortagsstand aus.
     disabled  Grund, warum diese Strecke MOMENTAN nicht scharf ist.
               Wird bei JEDEM Lauf als Schuldenposten gedruckt — ein
               ausgesetztes Tor darf nicht in Vergessenheit geraten.
     why       Begruendung fuer rail: null
     nurMitHangar  true: prueft den Hangar und laeuft nur gegen einen Bau,
               der ihn enthaelt (Vorschau, STAGING=1). Gegen den Live-Bau
               meldet run-gate die Strecke als "ohne Hangar" statt sie
               auszufuehren; dass dort wirklich kein Hangar steht, prueft
               verify:hangar-schalter (scripts/lib/hangar-switch.mjs).
   ============================================================ */

export const CHECKS = [
  // ---------------------------------------------------------------
  // Schiene A — das Auslieferungs-Tor.
  // Reihenfolge = Laufreihenfolge: erst der Meta-Waechter, dann der
  // Bestand in seiner gewachsenen Ordnung (vertraut, schnellste
  // Diagnose), dann die Neuzugaenge schnell -> langsam.
  // ---------------------------------------------------------------
  {
    id: 'verify:wiring',
    npm: 'verify:wiring',
    script: 'scripts/verify-wiring.mjs',
    rail: 'A',
    checks: 'Verzeichnis, Dateibestand und package.json sind deckungsgleich; kein Pruefskript liegt lose herum',
  },
  {
    id: 'verify:metrics',
    npm: 'verify:metrics',
    script: 'scripts/verify-metrics.mjs',
    rail: 'A',
    checks:
      'die Bestandszahlen (Items, Fahrzeuge, Blueprints, Wikelo-Vertraege und -Warenposten, gebaute Seiten je Bereich, Sitemaps) liegen ueber ihren Klinken — ein Datenlauf darf den Bestand nicht still verkleinern',
  },
  {
    // Laeuft ueber scripts/run-e2e.mjs statt `node --test`: node zaehlt eine
    // Suite, die beim Laden abbricht, nicht als Fehler (Anlass 24.11.2026,
    // tests/e2e/schiff-vergleich.test.js). Der Laeufer zaehlt selbst.
    id: 'test:e2e',
    npm: 'test:e2e',
    script: 'scripts/run-e2e.mjs',
    rail: 'A',
    checks: 'Verhalten der echten Inline-Skripte gegen ein Mock-DOM (node:vm) plus Integritaet der Item-DB (jede .test.js unter tests/e2e/); rot auch, wenn eine Suite beim Laden abbricht, und unter den Klinken fuer Dateien und bestandene Tests',
  },
  {
    id: 'verify',
    npm: 'verify',
    script: 'scripts/_verify.mjs',
    rail: 'A',
    checks: 'jede lokale href/src/url() in dist/ zeigt auf eine Datei, die es gibt',
  },
  {
    id: 'verify:vendor',
    npm: 'verify:vendor',
    script: 'scripts/verify-vendor-three.mjs',
    rail: 'A',
    checks: 'das handkopierte three.js passt zur devDependency und ist Datei fuer Datei (SHA-256) bitgleich zu node_modules/three, bis auf benannte Korrekturen',
  },
  {
    // Direkt nach verify:vendor — beide betreffen die Herkunft fremden Codes.
    // Liest .github/ mit: deshalb steht .github NICHT mehr in .dockerignore.
    id: 'verify:supply-chain',
    npm: 'verify:supply-chain',
    script: 'scripts/verify-supply-chain.mjs',
    rail: 'A',
    checks: 'Pakete nur von registry.npmjs.org mit sha512, Actions per Commit-SHA und Basis-Images per Digest angeheftet, jeder Workflow mit eigenen Rechten und Checkouts ohne hinterlegtes Token, kein Compiler im Bot-Laufzeit-Image, Dependabot zieht alles nach',
  },
  {
    id: 'audit:csp',
    npm: 'audit:csp',
    script: 'scripts/audit-csp.mjs',
    rail: 'A',
    checks: 'die Content-Security-Policy in nginx/default.conf deckt alles ab, was der Build wirklich laedt — eine zu enge CSP bricht nicht beim Deploy, sondern still im Browser des Besuchers; dazu: jedes ausgefuehrte Inline-Skript aus dist/ hat seinen Hash in der Richtlinie, wie nginx sie mit den include-Dateien aus dist/_csp/ ausliefert, script-src ohne \'unsafe-inline\', \'unsafe-eval\', * und reine Schema-Quellen, jeder Inline-Handler ist eine benannte Ausnahme (Zombie-Waechter), jede Seite mit data-img-fail traegt den Bild-Hoerer davor, der Zaehl-Host steht nur in connect-src, kein add_header ausserhalb des server-Blocks oder ohne always, und die Rahmen-Regel je Bau (scripts/lib/rahmen.mjs): die drei nginx-Maps fallen ohne Datei auf zu, die Dateien aus dist/_csp/ tragen genau den Wert des geprueften Artefakts (Vorschau mit Hangar: nur die eigene Seite, Live: niemand), X-Frame-Options und frame-ancestors folgen ihnen',
  },
  {
    // Direkt nach audit:csp — beide betreffen nginx/default.conf.
    id: 'verify:gate',
    npm: 'verify:gate',
    script: 'scripts/verify-gate.mjs',
    rail: 'A',
    checks:
      'die Ausnahmeliste des Testpilot-Tors (nginx/default.conf, GATE-AUSNAHME-Zeilen) traegt jeden Anlass, deckt genau das, was dist/gate.html anfordert, hat keinen erfundenen Eintrag, die Torseite bleibt ungepaart und ohne /_astro/-Buendel, nginx/gate.js traegt kein eingebautes Geheimnis, der $vb_gate_on-Schalter steht in der Form, auf die der Dockerfile-sed zielt, jeder location-Block fragt das Tor ab, ist eine benannte Ausnahme oder leitet nur weiter, und die Vorschau sendet Cache-Control private ohne eigenes add_header in einer location (D-06, D-09, D-12)',
    // Kein env-Feld: kein git, kein Netz, kein Kindprozess — liest
    // ausschliesslich dist/ und die beiden nginx-Dateien als Text.
  },
  {
    // Direkt nach verify:gate — dieselben beiden nginx-Dateien.
    id: 'verify:redirects',
    npm: 'verify:redirects',
    script: 'scripts/verify-redirects.mjs',
    rail: 'A',
    checks:
      'jede Weiterleitung in nginx/default.conf bleibt auf dieser Seite: server-weiter Riegel gegen Steuerzeichen und Rueckstriche, keine roh eingesetzte Pfadvariable, jedes umleitende rewrite gegen eine Angriffsliste nachgespielt, die alte /en/-Adresse jeder gebauten Seite leitet auf sie, und $vb_next ist prozentkodiert und gibt die angefragte Adresse samt Query zurueck, auch nach einem internen rewrite wie /pilot/<handle> (gate.next in node:vm ausgefuehrt), und jedes Paar in nginx/umzuege.conf fuehrt von einer nicht mehr gebauten Seite auf eine gebaute, ohne Kette',
    // Kein env-Feld: kein git, kein Netz, kein Kindprozess — liest
    // dist/ (nur die Dateinamen) und die drei nginx-Dateien als Text.
  },
  {
    // Direkt nach verify:gate, weil beide dasselbe Muster haben: sie messen
    // eine Datei, die voellig normal AUSSIEHT, waehrend ein Werkzeug an ihr
    // scheitert.
    id: 'verify:windows',
    npm: 'verify:windows',
    script: 'scripts/verify-windows.mjs',
    rail: 'A',
    checks:
      '.planning/WINDOWS.md bleibt fuer gsd-tools lesbar — geprueft mit gsd-cores EIGENEM parseLedger (keine zweite, nachgebaute Auslegung), dazu die drei Muster, die es am 20.08.2026 je einmal zerlegt haben: kind "sight" (kein gueltiger Wert), CRLF (bricht die Frontmatter) und null statt Zeichenkette bei description/reason. Ausserdem stimmen Tabelle, JSON-Spiegel und Kopfzaehlung ueberein (jede Zeile hat ihren JSON-Eintrag mit demselben Status, die Zaehler folgen dem JSON; zweimal bezahlt: #137 nur in der Tabelle, #169/#176/#178 im JSON offen). Ein unlesbares Register liefert GAR KEINE Eintraege, nicht die uebrigen — der Ausfall ist total und faellt beim Lesen der Datei nicht auf',
    // Kein env-Feld: kein git, kein Netz, kein Kindprozess — liest eine
    // Textdatei und laedt ein lokales Modul.
  },
  {
    id: 'verify:crafting',
    npm: 'verify:crafting',
    script: 'scripts/verify-crafting-specs.mjs',
    rail: 'A',
    checks: 'die Kennwerte auf den Crafting-Karten stimmen mit den Spieldaten ueberein, und gleichnamige Blueprints, die in Wahrheit verschiedene Items sind, bleiben gesperrt',
    // Tankduesen-Liste (IA C8, Review #476), VORGEFUEHRT ROT am 26.11.2026:
    // erwartete Groesse im Skript auf 2 gestellt -> 6 Abweichungen, BEFUND
    // „Tankduesen-Bauplaene: 6 abweichend“, exit 1; zurueckgestellt, gruen.
  },
  {
    id: 'verify:typo',
    npm: 'verify:typo',
    script: 'scripts/verify-typo-motion.mjs',
    rail: 'A',
    checks: 'Schriftgrad, Laufweite und Uebergangsdauer kommen site-weit aus der Skala in assets/theme.css statt aus seitenlokalen Einzelwerten',
  },
  {
    id: 'verify:responsive',
    npm: 'verify:responsive',
    script: 'scripts/verify-responsive.mjs',
    rail: 'A',
    checks:
      'Spaltenrezepte koennen unter ihre eigene Mindestbreite schrumpfen (minmax(min(x,100%),…)) und jede eigenstaendige Seite unter public/ traegt eigene Mobilregeln — beides gemessene Ursachen abgeschnittener Seiten auf 320px',
  },
  {
    id: 'verify:skala',
    npm: 'verify:skala',
    script: 'scripts/verify-skala.mjs',
    rail: 'A',
    checks:
      'Grossbild: Platz-, Abstands- und Schriftmasse stehen als calc(Nrem / 18) und wachsen ab 1921 px mit der Wurzelschrift; kein px-Rest ab 3 px, benannte Ausnahmen ohne Leichen, Skripte lesen mitwachsende Stilvariablen ueber cssPx statt parseFloat (Krisz 03.12.2026: auf 2560 px war alles zu klein)',
  },
  {
    id: 'verify:sprachpaar-css',
    npm: 'verify:sprachpaar-css',
    script: 'scripts/verify-sprachpaar-css.mjs',
    rail: 'A',
    checks:
      'EN- und DE-Fassung derselben Seite tragen dieselben Media-Queries — Seiten-CSS ist je Sprache dupliziert und ist zweimal nachweislich auseinandergelaufen, ohne dass verify:sync (das die Geruestform vergleicht) es sah',
  },
  {
    id: 'verify:layers',
    npm: 'verify:layers',
    script: 'scripts/verify-layers.mjs',
    rail: 'A',
    checks: 'WCAG-AA-Kontrast an jeder Stelle, an der eine dekorative Schicht am Hintergrund von Text beteiligt ist — aus echten Bildpunkten gerechnet, nicht aus CSS abgeleitet',
  },
  {
    // Ausnahme X-zwilling-je-sprache am 24.11.2026 entfernt: seit Paket C4
    // heissen Items in beiden Sprachen englisch, der Zwillingshinweis steht
    // auf EN und DE gleich (ohne die Ausnahme 0 unerklaerte Paare).
    // VORGEFUEHRT ROT am selben Tag: p.dp-zwilling aus
    // dist/de/items/deadrig-noxious-shotgun-2.html entfernt -> „Unerklaerter
    // Rest (Soll 0): 1", EN p.dp-note.dp-zwilling gegen DE ul.dp-keys;
    // mit der alten Ausnahme blieb derselbe Bruch gruen (79 Paare
    // geschnitten). Datei zurueck, sha256 150c1023… wie vorher.
    id: 'verify:sync',
    npm: 'verify:sync',
    script: 'scripts/verify-sync.mjs',
    rail: 'A',
    checks: 'EN und DE tragen dieselbe Geruestform ueber alle gebauten Seitenpaare',
  },
  {
    id: 'verify:shipcard',
    npm: 'verify:shipcard',
    script: 'scripts/verify-shipcard.mjs',
    rail: 'A',
    checks:
      'die Schiffs-Detailseite traegt genau ein Kapitelgeruest mit Sprungleiste, keinen Einheitsrahmen mehr, Balken nur beim Leistungsprofil, und jeder Wert steht an genau einer Stelle (D-01/D-02/D-03)',
  },
  {
    id: 'verify:patch-ships',
    npm: 'verify:patch-ships',
    script: 'scripts/verify-patch-ships.mjs',
    rail: 'A',
    checks:
      'jedes Schiff einer Patch-Seite trifft einen Katalogeintrag oder eine benannte Ausnahme (sonst WARNUNG), und jede verknuepfte Schiffsseite in dist/ (EN+DE) traegt den Verweis auf ihre Patch-Seiten (sonst FEHLER) — das Patch-Rueckgrat rechnet seit 08.10.2026 der Build, nicht mehr der Datenlauf',
  },
  {
    id: 'verify:shipconsole',
    npm: 'verify:shipconsole',
    script: 'scripts/verify-shipconsole.mjs',
    rail: 'A',
    checks:
      'die Schiffs-Konsole (Rail, Systemabschnitte, Marker-Zaehlung, Textbestand) steht vollstaendig im ausgelieferten HTML, ohne JavaScript sichtbar, mit Bijektion Rail<->System und Sprachparitaet (Phase 16, D-01/D-02/P-1/P-2/P-3)',
    // SCHARF seit 16-05-PLAN.md Task 1: bei der Anlage (15-02) noch AUSGESETZT
    // (vorgefuehrt rot gegen den nach Welle 1 gebauten Stand, Meldung siehe
    // 16-02-SUMMARY.md — Konsole existierte damals noch nicht), Wellen 3/4
    // haben den Zielzustand gebaut. Vor der Scharfschaltung erneut gruen
    // gelaufen (alle acht Zusicherungen, Zombie-Waechter meldet "0
    // Ausnahmen registriert" -- explizit, keine stille Leere), Praezedenz
    // verify:shipcard (14-01 -> 14-04): erst beheben/gruen, dann scharf.
  },
  {
    // Neuzugang (31.10.2026, Krisz: live alles ausser dem Hangar): direkt vor
    // den Hangar-Strecken, weil erst diese Pruefung es zulaessig macht, dass
    // run-gate sie gegen den Live-Bau weglaesst. Liest jede gebaute Seite
    // einmal als Text, wenige Sekunden. Kein env-Feld: kein git, kein Netz,
    // kein Kindprozess — nur dist/.
    id: 'verify:hangar-schalter',
    npm: 'verify:hangar-schalter',
    script: 'scripts/verify-hangar-schalter.mjs',
    rail: 'A',
    checks:
      'der Hangar steht genau im Vorschau-Bau: live keine Hangar-Seiten, -Ordner, -Modelle und -Skripte in dist/ und keine Seite, die eine Hangar-Seite verlinkt oder etwas aus /hangar/ laedt; in der Vorschau beide Sprachen, die Buchtdokumente (Klinke) und die Modelle (Klinke), und das Menue fuehrt hin; Klinke fuer gelesene Seiten',
  },
  {
    // Neuzugang (22.12.2026): oeffentliche 3D-Modelle nur mit VB_3D=1
    // (scripts/lib/public3d-switch.mjs, Krisz 22.12.2026). Kein env-Feld:
    // nur dist/. Die Item-Modelle im Speicher sieht es nicht, die prueft
    // check:3d-aus an der laufenden Seite. VORGEFUEHRT ROT am Live-Bau
    // derselben Lieferung: mit noch gefuelltem Modellkasten in #holodata ->
    // 1 FEHLER [3] (460 Datenblaetter), exit 1; die erste Fassung der
    // Schiffsseite mit Rueckfall auf /assets/holo-viewer.js haette [2] auf
    // 470 Seiten gerissen. Gruen: 19.223 Dateien gelesen, 0 Verweise.
    id: 'verify:3d-schalter',
    npm: 'verify:3d-schalter',
    script: 'scripts/verify-3d-schalter.mjs',
    rail: 'A',
    checks:
      'die oeffentlichen 3D-Modelle stehen genau dort, wo der Schalter VB_3D sie hinstellt (dist/build.json public3d): ohne ihn keine Modell-Liste und keine Betrachter in dist/, dist/holo/ nur, wenn der Bau den Hangar traegt, keine Seite ausser den Hangar-Seiten mit einem 3D-Verweis (Betrachter, Modell-Liste, 3D-Dialog, Knopf, Item-Modell im Speicher, Schiffsnetz, Hologramm von FleetYards, 3D-Umschalter), und die Datenblaetter behalten ihre Konsolendaten (#holodata mit Ports, ohne Modell-Adresse, Klinke); mit ihm Liste, Betrachter und Netze da und Datenblaetter mit Modell-Adresse (Klinke); Klinke fuer gelesene Seiten',
  },
  {
    // Neuzugang (15.11.2026): Patch-Seiten vor der Abnahme, derselbe
    // STAGING-Schalter am Artefakt. Kein env-Feld: nur dist/.
    id: 'verify:vorschau-patches',
    npm: 'verify:vorschau-patches',
    script: 'scripts/verify-vorschau-patches.mjs',
    rail: 'A',
    checks:
      'Patch-Seiten vor der Abnahme (scripts/lib/vorschau-patches.mjs) stehen genau im Vorschau-Bau: live keine dieser Seiten und kein Verweis darauf in Seiten, Suchregister und Sitemaps; in der Vorschau beide Sprachen, die weiteren Vorschauseiten (Chronik 4.10.3) mit noindex und in keiner Sitemap; Klinke fuer gelesene Seiten',
  },
  {
    // Neuzugang (28.11.2026): der 3-Minuten-Menuetest der Testpiloten,
    // derselbe STAGING-Schalter am Artefakt. Kein env-Feld: nur dist/.
    // VORGEFUEHRT ROT am 28.11.2026 gegen den Vorschau-Bau: im ersten Lauf
    // von selbst (Feedback traegt im Menue ?seite=, die Testseite nicht; der
    // Vergleich laesst den Parameter seitdem weg), dann absichtlich in
    // dist/: „Refinery“ in der Testliste zu „Raffinerie“ -> [4] Zeile 10 und
    // [6] Stand; Ziel von Aufgabe 6 zu wikelo-x -> [5]; ein Link auf
    // /menuetest.html in archiv.html -> [8]. Je exit 1, zurueckgestellt gruen.
    // Zweite Runde (Review #492): Kennung in de/menuetest.html um ein Zeichen
    // geaendert -> [6] Kennung und [6] DE ≠ EN; relativer Link
    // href="menuetest.html" in archiv.html -> [8] (vorher nicht erkannt).
    // exit 1, zurueckgestellt gruen. Dritte Runde: href="menuetest&#46;html"
    // in archiv.html des Live-Baus -> [2]; exit 1, zurueckgestellt gruen;
    // ebenso href="menuetest&#46html" (ohne Semikolon) -> [2].
    id: 'verify:menuetest',
    npm: 'verify:menuetest',
    script: 'scripts/verify-menuetest.mjs',
    rail: 'A',
    checks:
      'der Menuetest (scripts/lib/menuetest.mjs) steht genau im Vorschau-Bau: live keine Seite und kein Verweis; in der Vorschau beide Sprachen mit noindex, ohne echtes Menue, Suche und Zaehler, seine Liste gleich dem ausgelieferten Menue derselben Sprache (Gruppe, Adresse, Name, Unterzeile, Reihenfolge), jede Aufgabe mit Text und einem Ziel in der Liste, Stand passend zu Liste und Aufgaben, Kennung ohne Namen und Sprache in beiden Sprachen gleich, Wertung an Probefaellen, und keine andere Seite verlinkt ihn (auch nicht relativ oder mit Zeichenreferenzen); Klinken fuer Gruppen, Seiten und gelesene Seiten',
  },
  {
    // Neuzugang (24.11.2026, UX-Audit Paket C1): direkt nach den beiden
    // Schaltern, weil der Fehler genau an ihren eingehaengten Seiten lag —
    // DE/EN auf Hangar, Advanced Loadout, Patch 4.10.3 und Chronik 4.10.3
    // fuehrte auf die Startseite der anderen Sprache (src/lib/routeTwins.ts
    // kannte nur src/pages/). Kein env-Feld: nur dist/.
    id: 'verify:sprachweiche',
    npm: 'verify:sprachweiche',
    script: 'scripts/verify-sprachweiche.mjs',
    rail: 'A',
    checks:
      'jede Option des Sprachumschalters (Seitenkopf und Datenblatt) zeigt aufs Gegenstueck in der anderen Sprache, wenn es im Bau steht, sonst auf eine Seite der anderen Sprache, die es gibt; die hreflang-Paare im Kopf nennen genau Seite und Gegenstueck, beide im Bau; im Vorschau-Bau sind die eingehaengten Seiten (Hangar, Patch-Seiten vor der Abnahme) unter den geprueften; Klinken fuer Seiten mit Umschalter und eingehaengte Seiten',
    // VORGEFUEHRT ROT am 24.11.2026 gegen den Vorschau-Bau von origin/staging
    // 6e984ac8 (vor der Reparatur): 16 FEHLER [1] — beide Umschalter
    // (Kopfleiste und Menue) auf /hangar, /hangar-loadout, /patches/sc-4-10-3
    // und /patches/4-10-3-film in beiden Sprachen zeigten auf /index.html
    // bzw. /de.html. Ueber die anderen 18.650 Seiten kein Fund. Gruen nach
    // der Reparatur derselben Lieferung (21.996 Optionen aufs Gegenstueck).
  },
  {
    // Neuzugang (22.11.2026): Items in 3D, derselbe STAGING-Schalter am
    // Artefakt, aber in beiden Bauten mit eigener Aussage — darum ohne
    // nurMitHangar. Kein env-Feld: nur dist/, src/data/item-3d.json und
    // src/data/item-bild.json.
    id: 'verify:item3d',
    npm: 'verify:item3d',
    script: 'scripts/verify-item3d.mjs',
    rail: 'A',
    checks:
      'seit 22.12.2026 nur in einem Bau mit VB_3D=1 (dist/build.json public3d); ohne ihn nur die wohlgeformte Modell-Liste, die Vorschaubilder und keine Modell-Liste an der Werkbank (i3dListe null), die Abwesenheit des Rests prueft verify:3d-schalter. Mit VB_3D=1: „In 3D ansehen“ steht in beiden Bauten (seit 05.12.2026; vorher nur Vorschau wie der Hangar): ein 3D-Dialog steht nur auf Item-, Blueprint- und Werkbank-Seiten und laedt den Betrachter /assets/item3d.js mit passender Kennung, keine Seite nennt die alten Hangar-Adressen (hangar-item3d), die der Live-Bau wegraeumt; eine wohlgeformte Modell-Liste (Dateiname = Id des Items oder eine fruehere, die nginx/umzuege.conf auf das Item umleitet), auf jeder Item-Seite (EN und DE) eines gelisteten Items genau ein Dialog mit genau dieser Datei und auf keiner anderen, Blueprint-Seiten genau mit dem Modell ihres Ergebnis-Items (data-bp-item) oder ohne Dialog, Betrachter und Umgebungslicht in dist/; die Items-Werkbank (EN und DE) mit genau einem Dialog ohne festes Modell, der wie ihre Seiten-Einstellung auf die Modell-Liste dist/item3d.json zeigt (Kennung passt zum Inhalt, Inhalt = genau base und items aus src/data/item-3d.json mit der Ablage des Baus), der Dialog der Werkbank mit der Auswahl (data-i3d-wahl), keine andere Seite mit Liste; die Bildliste dist/item-bilder.json der Vorschaubilder (genau base, ordner, bilder; je Item Kennung oder Stamm, nie ein Pfad oder Modell) genau wie aus src/data/item-3d.json und src/data/item-bild.json folgt, beide Werkbank-Seiten zeigen mit passender Kennung darauf (bilderListe), item-bild.json wohlgeformt (kein Stamm zugleich mit Bild und benannt leer), Items ohne Bild (ausser benannt leer: gerendert ohne sichtbares Pixel) und veraltete Staemme als WARNUNG; Klinken fuer Item-Seiten, Blueprint-Seiten mit Ergebnis-Item, Modelle und Items mit Vorschaubild',
    // [2] seit IA C8 (24.11.2026): ein Modell darf die fruehere Id seines
    // Items im Dateinamen tragen, wenn nginx/umzuege.conf genau diese Adresse
    // auf das Item umleitet (6 nach dem Zusammenlegen, z. B. lynx-legs ->
    // m/lynx-legs-2.….glb). VORGEFUEHRT ROT im Vorschau-Bau derselben
    // Lieferung: den EN-Umzug lynx-legs-2 -> lynx-legs entfernt -> 1 FEHLER
    // [2] lynx-legs; oracle-helmet auf m/lynx-legs-2.….glb gesetzt (fremde
    // fruehere Id) -> 1 FEHLER [2] oracle-helmet; je exit 1, zurueckgespielt,
    // sha256 wie vorher. Die Fassung vor der Lockerung meldet am selben Stand
    // alle 6 als FEHLER. Gruen: 2.965 Eintraege, 6 unter frueherer Adresse.
    // [6] seit dem 26.11.2026 (3D-Ansicht in der Items-Werkbank). VORGEFUEHRT
    // ROT im Vorschau-Bau derselben Lieferung: data-i3d-liste am Dialog der
    // Werkbank (EN und DE) entfernt -> 2 FEHLER [6]; einen Eintrag in
    // dist/hangar-item3d.json geaendert -> 3 FEHLER [6] (Eintrag weicht ab,
    // Kennung passt auf EN und DE nicht mehr); je exit 1, zurueckgespielt,
    // sha256 wie vorher. Gruen: 2 Werkbank-Seiten, 0 andere mit Liste.
    // Nach Review #478 durchsucht [6] alle Seiten rekursiv (vorher nur dist/
    // und de/): data-i3d-liste an den Dialog von items/corbel-helmet-raider-
    // camo.html gesetzt -> 1 FEHLER [6], exit 1; die Fassung davor blieb am
    // selben Stand gruen. Zurueckgespielt, sha256 wie vorher. Gruen: 19.044
    // andere Seiten durchsucht (Klinke 18.500), 0 mit Liste.
    // Seit dem 27.11.2026 verlangt [6] die Auswahl im Dialog der Werkbank
    // (andere Farben, Set getragen, Einzelteile). VORGEFUEHRT ROT im
    // Vorschau-Bau derselben Lieferung: data-i3d-wahl in items.html und
    // de/items.html entfernt -> 2 FEHLER [6] („Dialog ohne Auswahl“), exit 1;
    // zurueckgespielt, sha256 wie vorher. Gruen: 2 Werkbank-Seiten mit
    // Auswahl (Soll je 2).
    // Nach Review #490 zaehlt ein auskommentierter Container nicht mehr:
    // in beiden Seiten <!-- … --> um den Container gesetzt -> die Fassung
    // davor blieb gruen („2 mit Auswahl“), die neue gibt 2 FEHLER [6], exit 1;
    // zurueckgespielt, sha256 wie vorher, wieder gruen. Danach liest [6]
    // Kommentare beim Durchgang mit, statt sie herauszuschneiden (Hinweis
    // der Code-Analyse auf #490, wie verify:sprachweiche): auskommentiert
    // und hinter </dialog> verschoben je 2 FEHLER [6], exit 1; ein
    // Kommentar mit </dialog> vor dem Container bleibt gruen.
    // [7] seit dem 03.12.2026 (Vorschaubilder auf den Karten der Werkbank).
    // VORGEFUEHRT ROT im Vorschau-Bau derselben Lieferung: mit der Probe-
    // Liste von 12 Bildern -> 1 FEHLER [7] („12 Items mit Vorschaubild,
    // Klinke 6000“; nach dem ersten vollen Lauf, 6127 von 6128, steht sie
    // auf 6100); in dist/hangar-item3d.json einen Eintrag aus
    // bilder.ohne gestrichen -> FEHLER [7] („bilder.ohne weicht ab … 1
    // fehlen“, dazu [6] Kennung je Sprache); dazu bilder.ordner auf "../x/"
    // -> zusaetzlich FEHLER [7] („bilder.ordner "../x/", erwartet "b1/"“);
    // je exit 1, zurueckgespielt, wieder nur die Klinke rot.
    // Seit dem 05.12.2026 (Krisz: „die vorschaubilder sollen live gehen“)
    // prueft [7] in beiden Bauten die eigene Bildliste dist/item-bilder.json
    // statt bilder in der Modell-Liste. VORGEFUEHRT ROT im Live-Bau derselben
    // Lieferung (je exit 1, zurueckgespielt, sha256 wie vorher): in
    // dist/item-bilder.json einen Eintrag gestrichen und einen auf eine
    // andere Kennung gesetzt -> 3 FEHLER [7] („1 fehlen … 1 mit anderem
    // Bild“, dazu die Kennung beider Werkbank-Seiten); einen Wert auf
    // m/….glb gesetzt -> 4 FEHLER [7] (dazu „1 Werte sind kein Bildname“);
    // bilderListe in de/items.html auf null -> 1 FEHLER [7]; die Liste
    // entfernt -> 2 FEHLER [7] („dist/item-bilder.json fehlt“). Gruen: 6127
    // Bilder, 2 von 2 Werkbank-Seiten zeigen darauf. Im Vorschau-Bau
    // derselben Lieferung: dist/hangar-item3d.json wieder ein bilder-Feld
    // gegeben -> 3 FEHLER [6] („hat die Felder base,bilder,items, erwartet
    // genau base,items“, dazu die Kennung je Sprache), exit 1,
    // zurueckgespielt, sha256 wie vorher.
    // Seit dem 05.12.2026 (Krisz: „wieso kein 3d?“, Karte „Ja, alles in
    // einem Release“) laufen [2]-[6] auch gegen den Live-Bau, und [1] prueft
    // in beiden Bauten den Betrachter (assets/item3d.js, frueher
    // hangar-item3d.js). VORGEFUEHRT ROT im Live-Bau derselben Lieferung
    // (je exit 1, zurueckgespielt, sha256 wie vorher): data-src einer
    // Item-Seite auf /assets/hangar-item3d.js -> 2 FEHLER [1] (alte
    // Adresse, anderer Betrachter); Kennung auf 00000000 -> 1 FEHLER [1];
    // dist/hangar-item3d.json angelegt -> 1 FEHLER [1]. Gruen: 19.086 Seiten,
    // 13.734 mit 3D-Dialog (10.692 Item-, 3.040 Blueprint-, 2 Werkbank-Seiten).
    // Nach Review #549 verlangt [1] den Dialog nur auf Item-, Blueprint- und
    // Werkbank-Seiten (vorher sah keine Pruefung eine andere Seite mit
    // Dialog). VORGEFUEHRT ROT im Live-Bau derselben Lieferung: den Dialog
    // einer Item-Seite in dist/schiffe.html gesetzt -> 1 FEHLER [1]
    // („schiffe.html: 3D-Dialog ausserhalb …“), exit 1; zurueckgespielt,
    // sha256 wie vorher. Gruen: 0 Seiten mit Dialog am falschen Ort.
  },
  {
    // Neuzugang (24.11.2026): Items in 3D, die Modelle selbst. Anlass: ein
    // dem Baecker unbekannter Schalter (%DECALS) machte die Prism
    // "Irradiated" zu Chrom, und kein Tor sah es. Kein env-Feld: kein git,
    // kein Netz, kein Kindprozess — liest nur src/data/item-3d.json, den
    // Befundbericht daneben und die Merkmal-Tabelle.
    id: 'verify:item3d-befunde',
    npm: 'verify:item3d-befunde',
    script: 'scripts/verify-item3d-befunde.mjs',
    rail: 'A',
    checks:
      'jedes Modell der 3D-Liste hat Befunde aus dem Massenlauf (src/data/item-3d-befunde.json) und keins steht zugleich unter „angehalten“; kein gelistetes Item traegt ein Spielmaterial-Merkmal, das die Tabelle scripts/lib/item3d-merkmale.mjs nicht kennt oder als Fehler fuehrt; jedes Merkmal ist heute so eingeordnet wie beim Lauf (sonst neu backen); jede benannte Ausnahme haengt an mindestens einem gelisteten Item; jedes Item des Katalogs (assets/universal-items.json) hat genau ein Schicksal (Liste, angehalten oder Luecke mit Grund), Katalog seit dem Lauf geaendert nur WARNUNG; Klinke fuer gepruefte Modelle und je Katalog-Bereich, gezaehlt nach den Bereichen des Laufs (bei gleichem Katalog muessen sie den heutigen gleichen)',
  },
  {
    // Neuzugang (04.11.2026, Plan Supabase-Trennung, Phase 3): direkt nach
    // dem Hangar-Schalter, derselbe STAGING-Schalter am Artefakt. Liest jede
    // Textdatei in dist/ einmal, wenige Sekunden. Kein env-Feld: kein git,
    // kein Netz, kein Kindprozess — nur dist/ und die Ziel-Tabelle.
    id: 'verify:supabase-ziel',
    npm: 'verify:supabase-ziel',
    script: 'scripts/verify-supabase-ziel.mjs',
    rail: 'A',
    checks:
      'der Bau spricht genau ein Supabase-Projekt an, und zwar das seines Ziels (Vorschau-Bau "vorschau", sonst "live", Tabelle scripts/lib/supabase-ziel.mjs): dist/build.json nennt Ziel und Ref passend zur Tabelle, jede Textdatei in dist/ nennt nur dessen Host, Sitzungsschluessel und Publishable Key und keinen geheimen Schluessel, und account-lite.js, die CSP-Dateien, gate.html, ein Client-Bundle und die Datenschutzerklaerung tragen es; Klinken fuer gelesene und tragende Dateien',
  },
  {
    // Direkt nach den beiden Schiffstoren: dieselbe Datenfamilie, und unter
    // einer Sekunde schnell genug, dass ein gebrochener Hangar-Join vor dem
    // langen audit:site auffaellt. Kein env-Feld: kein git, kein Netz, kein
    // Kindprozess — liest nur dist/.
    id: 'verify:hangar',
    npm: 'verify:hangar',
    nurMitHangar: true,
    script: 'scripts/verify-hangar.mjs',
    rail: 'A',
    checks:
      'die 454 Hangar-Buchten sind vollstaendig und stimmig: eine Id-Menge in Dock, Modellliste und beiden Sprachen, Marker auf dem Rumpf und die Achsregel gegen die Schiffslaenge, Zeilen mit Kennwerten ueber ihren Klinken, Groessendeckel, die Viewer-Naht und die Import-Map vor dem ersten Modul-Skript; getauschte Bordwaffen: jedes Werkstatt-Modell liegt versioniert in dist/, die Schiffs-GLBs tragen ihre Serienwaffen als Tauschteile mit Befestigungsmatrix (Klinken fuer Modelle und Ports); Lackierungen: Form und Toene je Schiff, und die Palettenmaterialien der Schiffe mit Lack tragen die Serienpalette, sonst faerbt eine Lackierung nichts um (Klinken fuer Schiffe, Lackierungen, umfaerbbare Schiffe); Bildablage der Schiffe: kein Bild mehr eingebettet, jeder Verweis liegt in dist/hangar/tex und heisst nach seinem Inhalt, Deckel fuer die Gesamtgroesse und je Datei (Klinke Schiffe mit Ablage); Schiffswahl: jede Karte mit eigenem Bild und Umriss in dist/ (Version = Inhalt, Klinke), Suchwoerter unter fold() stabil, jeder Zweck, jede Unterrolle und Groesse eine Stufe der Pillen, und Proben je Sprache durch die ausgelieferte Suche ueber die Karten aus dist/ (Spitzname, Zweck mit Crew, Fracht, Preis, Tippfehler, Unterrolle; Klinke); Datenblatt des Bauteils in der Halle: Naht zwischen Werkstatt, Controller, Modul und Viewer, die Rang-Rechnung des ausgelieferten Werkstatt-Skripts besteht feste Proben, und jeder Weg des Blatts (Herstellen, Item-Seite) zeigt in beiden Sprachen auf eine gebaute Seite (Klinken fuer Teile mit Laden, Rezept, Item-Seite und fuer die Proben); Hangargroessen: vier feste Stufen im Viewer mit den abgenommenen Maszen, jedes Schiff der Halle steht in der Stufe seiner Groessenklasse oder einer benannten Ausnahme und ganz auf dem Feld, und die Zeile mit der Stufe erreicht Titelblock und Hologramm (Klinken fuer Schiffe je Stufe, Naht und Woerter); Hologramme der Stationen: das Modul legt nur seine eigene Gruppe in die Szene, und kein Shader darin zeichnet ohne die Kamera in Bildschirmkoordinaten, sonst laege wieder ein Schleier ueber dem ganzen Bild, und die Halle stuende mit Hologrammen anders hell da als mit "Als Tafel" (18.11.2026); Schild der Werkstatt: die Serie zaehlt mit shieldAct nur die laufenden Generatoren und trifft den Schildwert jedes Schiffs, jede Bucht sagt genau dort, wie viele laufen, und jedes Schiff mit Schild hat einen Schildslot, auch Bodenfahrzeuge mit Generatoren der Groesse 0 (Klinken fuer Schiffe, Schiffe mit mehr Generatoren und Buchten mit Schild); Raketen der Werkstatt: ab Werk leere Halterungen nur mit Anlass in den Spieldaten (freie Halterung, keine Rakete im Loadout, Munition im Katalog; Klinke); Mining-Laser: jeder Laser-Port aus der Serienbelegung steht in jeder Bucht beider Sprachen in der eigenen Gruppe, nie unter den Waffen (Klinken fuer Buchten und Ports); Dreiecksbudget der Schiffe: jedes Schiff ist mit dem Budget seiner Laenge gebaut (Deckel fuer Schiffe ohne Laenge), die am staerksten gekuerzten mit dem doppelten, ihr ausgeliefertes GLB traegt mindestens die Dreiecke ihres Baus (Klinke je Schiff), und braucht eines nicht mehr als das Vierfache des normalen Budgets, reisst der Zombie-Waechter (Paket Q3); Raketenwerfer: eigene Art, tauschen nur gegen Werfer (Klinke); Fernsteuer-Tuerme: beim Piloten genau dort, wo laut src/data/ship-turret-control.json ein Pilotensitz sie steuert, ausser Nur-Kamera-Tuermen mit einem Schuetzen ueber dem Piloten; die Kacheln Feuerkraft der Halle rechnen wie pilotDps/turretDps des Schiffs, und Werkstatt, Tafel, Hauptwaffe und gleiche Plaetze fuehren pilotTurm (Klinken fuer Slots, Slots beim Piloten, Schiffe und stimmige Kacheln); der Takt des Schirms (schirmTakt) zaehlt keine Abstaende nach gezeichneten Bildern, vier Folgen von 60 bis 240 Hz',
  },
  {
    id: 'verify:vehicle-roles',
    npm: 'verify:vehicle-roles',
    script: 'scripts/verify-vehicle-roles.mjs',
    rail: 'A',
    checks: 'die Rollen-Momentaufnahme ist in sich stimmig und die Join-Rate faellt nicht unter die Klinke (223 von 227)',
  },
  {
    id: 'verify:weapons',
    npm: 'verify:weapons',
    script: 'scripts/verify-weapon-sizes.mjs',
    rail: 'A',
    checks: 'die Waffengroessen im Fahrzeug-Katalog stimmen mit dem Stock-Loadout ueberein — Join ueber die Item-Klasse, nie ueber den Anzeigenamen',
  },
  {
    // Neuzugang 04.11.2026 — direkt nach verify:weapons, dieselbe Datei.
    // Anlass: die Gladius Valiant stand am 29.10.2026 auf 0 kg; gefangen hat
    // es nur die Deckungs-Klinke in verify:vehicles auf Schiene B. Bewusst
    // KEIN Ausreisser-Test: gemessen haetten die echten Fehler der letzten
    // Laeufe (Andromeda-Huelle, X1-Force-DPS) ihn nicht ausgeloest
    // (z = 1,3 und -0,5), Begruendung im Skriptkopf.
    id: 'verify:fahrzeugwerte',
    npm: 'verify:fahrzeugwerte',
    script: 'scripts/verify-fahrzeugwerte.mjs',
    rail: 'A',
    checks:
      'im Fahrzeug-Katalog ist keine Zahl NaN oder negativ, jedes Fahrzeug hat Huelle und Masse groesser 0 (benannte Ausnahmen mit Zombie-Waechter), Piloten- und Turm-DPS sind die Summe ihrer Waffen, die Raketenzahl die Summe der Werfer und SCM nicht ueber der Hoechstgeschwindigkeit; Nullen, die Bauteile nicht erklaeren, als WARNUNG',
    // VORGEFUEHRT ROT am 04.11.2026 gegen eine Kopie des Katalogs mit dem
    // Fehler vom 29.10. (Gladius Valiant 0 kg) und einem Steuerzeichen im
    // Zahlwert (Arrow scmSpeed "2\u000030"): 2 FEHLER. Gegen den echten
    // Katalog gruen (231 Fahrzeuge, 5.896 Zahlwerte, 572 Summen, 4 ATLS-
    // Ausnahmen, 7 WARNUNGEN). Grenze, ehrlich vermerkt: eine doppelt
    // gezaehlte Waffe mit mitgezaehlter DPS (X1 Force, 4.10.2-Lauf) bleibt
    // gruen — die Summe stimmt ja; das faengt nur der Abgleich mit einer
    // zweiten Quelle im Datenlauf.
  },
  {
    id: 'verify:help',
    npm: 'verify:help',
    script: 'scripts/verify-help.mjs',
    rail: 'A',
    checks: 'die Hilfe-Mechanik kostet vor dem Klick nichts, setzt kein Markup per innerHTML, ist in DE und EN deckungsgleich und deckt alle elf Werkzeuge ab',
  },
  {
    id: 'verify:fx',
    npm: 'verify:fx',
    script: 'scripts/verify-fx.mjs',
    rail: 'A',
    checks: 'der Mauszeiger-Schein ist getilgt, der FX-Umschalter-Vertrag haelt, und beide Sprachfassungen tragen ihn gleich',
  },
  {
    // Neuzugang (24.11.2026, Heuristik P13), schnell: liest dist/ als Text.
    // Kein env-Feld: kein git, kein Netz, kein Kindprozess.
    id: 'verify:rechtsfuss',
    npm: 'verify:rechtsfuss',
    script: 'scripts/verify-rechtsfuss.mjs',
    rail: 'A',
    checks:
      'jede gebaute Seite verlinkt Impressum und Datenschutz (Rechtsfuss aus Layout.astro, wo die Seite keinen eigenen Fuss mit beiden Links hat); ausgenommen nur benannte Seiten ohne Layout mit Anlass und Zombie-Waechter (Hangar-Bucht, Onepager; das Tor verlinkt die Live-Seiten), Klinke 17.000 Seiten',
  },
  {
    // Neuzugang (29.10.2026), schnell (wenige Sekunden): liest src/, assets/
    // und dist/ als Text. Kein env-Feld: kein git, kein Netz, kein
    // Kindprozess im Skript — die Helfer aus src/lib/ werden wie bei
    // verify:crafting mit esbuild gebuendelt und importiert.
    id: 'verify:ausgabe',
    npm: 'verify:ausgabe',
    script: 'scripts/verify-ausgabe.mjs',
    rail: 'A',
    checks:
      'Ausgabekodierung: JSON in <script>-Bloecken laeuft ueber jsonForScript (src/lib/safeJson.ts; maskiert <, U+2028, U+2029 und ist fuer Daten ohne diese Zeichen byte-gleich mit JSON.stringify), kein set:html-Ausdruck ruft JSON.stringify auf (benannte Ausnahmen mit Zombie-Waechter), jede HTML-Maskierer-Kopie deckt & < > " \' ab, und in dist/ ist jeder application/(ld+)json- und window.__X-Block gueltiges JSON ohne rohes < (Klinken fuer Helferstellen, Maskierer und Bloecke)',
  },
  {
    // Neuzugang, vor dem langen audit:site: dekodiert die ausgelieferte
    // Halle (gut 10 MB, wenige Sekunden). Kein env-Feld: kein git, kein
    // Netz, kein Kindprozess — liest dist/ und fuer [12] dazu das Manifest
    // src/data/hangar-assets.json (nennt es die Werkstatt, muss die Seite
    // sie mitgeben).
    id: 'verify:hangar-hall',
    npm: 'verify:hangar-hall',
    nurMitHangar: true,
    script: 'scripts/verify-hangar-hall.mjs',
    rail: 'A',
    checks:
      'jede Ausnahme der echten Halle (HALL_DROP im ausgelieferten Viewer) gehoert zur Halle der Seite, trifft in jeder ausgelieferten Hallenstufe mindestens ihre Klinke an Dreiecken, nur ganze Teile, und nimmt hoechstens 2 % der Halle; die Moebel kommen mit (Klinke), nicht doppelt, und aus der ausgelieferten vollen Stufe; die Naehte jeder Hallenstufe halten (klaffende Randecken unter ihrer Obergrenze, dichte ueber ihrer Klinke); was der leichteren Stufe an Glas und Rohren fehlt, bringt die Moebeldatei aus der vollen (Klinke), ersetzt jedes Material der leichteren Stufe unter der Regel und nichts im Bereich einer Ausnahme; was die leichtere Stufe an einer Stelle ganz weglaesst, setzt die Moebeldatei dazu (Klinke je Bereich, gegen die ausgelieferte leichtere Stufe gerechnet, nichts ganz oder teilweise auf ihr aufliegend, nichts im Bereich einer Ausnahme); Ergaenzung und Fuellung tragen je Material einen Attributsatz der leichteren Stufe; am Telefon (ohne Moebeldatei) bringt eine eigene kleine Datei aus genau der ausgelieferten Moebeldatei dieselben Teile der Ergaenzung und Fuellung (je Primitive gleich in Schluessel, Material, Attributen und Geometrie), ohne Moebel und Texturen, und der Viewer laedt sie dort; unter dem Aufzugsfeld steht der Schacht aus dem Spiel (HALL_SHAFT): die Seite gibt genau den genannten Bausatz samt Lampenliste mit, jedes Wandteil liegt in seinem Rahmen (Laenge und Hoehe ab 0), Laengs- und Querwand sind ohne Luecke bedeckt, die Randleiste reicht bis ans Ende, jede Rippe traegt genau eine Warnlampe, Dreiecke zwischen Klinke und Obergrenze, Lampen ueber ihrer Klinke, jedes Teil mit Texturkoordinaten, die Wear-Schicht (wear_0) vorhanden und genug Dreiecke mit ihrer Maske (Klinke), das Beiwerk aus SHAFT_DECO mit Knoten und genug Exemplaren (Klinke), mit seinen Dreiecken unter der Obergrenze; die Werkstatt aus anderen Spielhallen kommt mit (Seite gibt sie mit, wenn das Manifest sie nennt, Dateien in dist/, jeder Platz der Anordnung und jede Spur auf dem Feld aus WORK_FIELD hat seinen Knoten, Decals flach, Klinken fuer Geraet, Decals, Plaetze und Feldspuren, Obergrenzen fuer Dreiecke und Bytes; der Feldboden aus WORK_PAD hat Knoten und Kachel, und genug fahrende Dreiecke tragen seine Materialien); das Schachttor schliesst die Oeffnung ohne Spalt und liegt offen draussen, seine Palettenlacke tragen die Farbe des Spiels (Klinke); der feste Rand des Spiels liegt um das Feld (HALL_RAND): Stege decken jede Seite ohne Luecke und Ueberlappung buendig mit dem Boden, Ecken, Leuchten und Schriftzug im Rand, gleichnamige Schachtmaterialien mit denselben Karten, Teile ueber der Klinke, Dreiecke, Materialien und Bytes unter der Obergrenze; die Hallendeko (WORK_DEKO) gehoert zur Halle der Seite, jede Zone mit Stufe, Wand, Bezugspunkt und Herkunft aus dem Katalog, ihr Satz passt zu Block und Quellen, jedes Stueck im Raum, frei von Feld samt Rand, feste Stuecke frei voneinander (flache unter 0,35 m und Spuren duerfen sich ueberlagern; was im Fach eines Regals steht, steht auf einem aus der Geometrie gemessenen Regalboden und passt unter den naechsten), frei von Wand und Einrichtung im Grundriss, im Band und darueber bis zur eigenen Hoehe, auch in groesseren Hallen (Massstab bis 6, ohne dabei in die Stuecke anderer Zonen zu geraten), Gestapeltes liegt auf, Klinken fuer Zonen, Glieder, Spuren, Arten, Regalfaecher, Schichten und die Selbstauskunft der Grundrissprobe, Obergrenzen fuer Materialien, Dreiecke je Stufe und Bytes',
  },
  {
    // Neuzugang (14.11.2026) hinter verify:hangar-hall: die Hallen fester
    // Groesse, je Hangargroesse die Halle des Spiels (Industrie-Bausatz).
    // Dekodiert jedes ausgelieferte Modell einer solchen Halle (Large: 21 MB,
    // 1,55 Mio. Dreiecke) und lotet seinen Boden mit der Funktion des Builds.
    // Kein env-Feld: kein git, kein Netz, kein Kindprozess — liest dist/ und
    // fuer [3] das Manifest src/data/hangar-assets.json. Solange kein Modell
    // einer solchen Halle im Repo liegt, meldet es „0 Hallen“ (Klinke
    // MIN_HALLEN 0) und nennt, welche der Viewer kennt. VORGEFUEHRT ROT am PC
    // gegen die gebaute Large-Halle (Liste im Kopf des Skripts).
    id: 'verify:hangar-hallen',
    npm: 'verify:hangar-hallen',
    nurMitHangar: true,
    script: 'scripts/verify-hangar-hallen.mjs',
    rail: 'A',
    checks:
      'Hallen fester Groesse: jede Halle, die beide Hangarseiten fuer eine Hangargroesse ausliefern, ist die, die der Viewer fuer diese Stufe nennt (HALL_FEST), in beiden Sprachen gleich, mit Modell, Lampen und Bahnen des Aufzugs in dist/ und so gross, wie die Seite sagt (Klinke Hallen); der Boden der Seite ist der, den das Lot des Builds am ausgelieferten Modell trifft, die Plattform liegt auf dieser Hoehe, die Landeflaeche mitten im Feld des Aufzugs und im Raum, die Buehne setzt die Halle dorthin (hallOrigin), und jede Bahn des Aufzugs hat ihren Knoten im Modell; jede Halle hat ihr Grundlicht (hallGrund im Viewer, am Boden ueber der Klinke je Halle, unter der Decke und an Unterseiten nicht null), und es steht im Lichtgitter: mit hallGitter des Viewers ohne Lampen nachgerechnet und in jeder Zelle zurueckgelesen (sechs Richtungen und die Lichtfarbe, ohne den Namen der Halle dunkel, mit den Lampen der ausgelieferten Datei die Summe aus beidem), und die Buehne rechnet ihr Gitter mit derselben Funktion und ihrer Halle (dass sie das Gerechnete auch laedt, liest das Tor am Syntaxbaum nur als fruehe Warnung: Feldzugriffe, die nur Ziel sind oder deren Wert an Ort und Stelle wegfaellt, zaehlen nicht als gelesen; gemessen wird es an der laufenden Buehne, check:hangar-shader, mit gitterDunkel des Viewers, das hier am selben Gitter dessen dunkelste Stelle nennen muss); die Schrift der Schilder traegt ihre Dreiecke (Klinke je Halle) und wird nie deckend oder ohne Farbkarte gezeichnet, die ausgeschalteten Schirme tragen ihre Dreiecke (Klinke je Halle), kein Schirm ohne Bild ist hell; die ausgelieferte Lampendatei traegt so viele Lampen, wie das Manifest nennt, jede vollstaendig (Fassung, Art, Ort, Staerke), und was die Buehne davon nach ihrer eigenen Regel setzt (hallLampeGilt aus dem ausgelieferten Viewer), liegt ueber der Klinke; jede gedaempfte Lichtgruppe (HALL_FEST.daempf) nennt einen Faktor zwischen 0 und 1 und Lampen, die die ausgelieferte Datei wirklich traegt, und der Viewer gibt fuer sie die Staerke der Halle mal diesen Faktor zurueck, fuer alle anderen die Staerke der Halle (hallLampenStaerke), die Zahl der so gedaempften Lampen liegt ueber der Klinke, und eine Halle, die daempft, traegt diese Klinke (dass die Buehne ihre Lampen damit hebt, misst check:hangar-shader an der Zahl der gedaempften, die sie in ihrer Zeile nennt); nennt eine Halle Hauptstrahler (HALL_FEST.strahler: Schwelle ab, Anteil weiss, Faktoren der beiden Seiten der Landeflaeche), traegt die ausgelieferte Lampendatei Lampen ab dieser Staerke auf beiden Seiten, der Viewer gibt fuer jede den Faktor ihrer Seite und die zu Weiss gemischte Farbe zurueck und fuer jede andere Lampe nichts (hallStrahler), die Buehne stellt ihre Lampen damit und reiht die Hauptstrahler vor alle anderen, und ihre Zahl liegt ueber der Klinke (dass die Buehne sie stellt, misst check:hangar-shader an der Zahl in ihrer Zeile); nennt eine Halle einen Faktor fuer das Lampenlicht im Lichtgitter (HALL_FEST.gitter), hebt der Viewer damit jede Lampe ausser den Hauptstrahlern, ohne die uebergebene Liste zu aendern (hallGitterLampen), und die Buehne reicht ihrem Gitter die Lampen durch diese Funktion; die Flaechenlichter der Lampendatei strahlen entlang ihrer eigenen Achse (die Datei nennt die Lesart achse, jedes traegt eine Richtung der Laenge 1 und keinen Abstand zu einer Flaeche, Klinke je Halle); die Lampendatei nennt, welche Lampen im Spiel in Ruhe dunkel sind und deshalb wegblieben (ruhe: Zahl und je Lichtgruppe die Stellen), keine ihrer Lampen traegt einen dieser Namen, Datei und Manifest nennen dieselbe Zahl, und sie liegt ueber der Klinke (dass die Liste die richtigen Lampen nennt, haelt der Extraktor am PC gegen das Protokoll seines Exports); Bodentor, Schirme, Logo-Tafeln, Aufkleber, geholte Schilder und eingehaengte Kind-Container (Frachtaufzuege, Tueren) des Manifests ueber ihren Klinken, Dreiecke, Bytes, Texturen und offene Blickstrahlen unter ihren Obergrenzen; keine ungenutzte Einrichtungs-, Telefon- oder zweite Stufe einer solchen Halle in dist/; jede solche Halle traegt keine Bilder mehr selbst, jeder Verweis liegt in dist/hangar/tex unter dem Namen seines Inhalts, und beide Seiten nennen dem Ladebalken dieselbe Summe ihrer Bytes (opts.texBytes, Klinke Ablage); in jeder Halle aus GETEILT liegt kein Draco-Stueck ab der Grenze des Entpackers im ausgelieferten Viewer (ENTPACKER.gross), und jedes geteilte Stueck ist vollstaendig da (alle Teile, ein Material), jedes Teil liegt auf dem Raster seines Stuecks (16 Bit Lage) und das Raster ist der Quader aller Teile zusammen, so dass geteilte Ecken in beiden Teilen gleich entpacken (Klinke Teile); die Werkhalle in einer Halle fester Groesse (werkHalle, WERK_ORTE mit Zombie-Waechter, werkOrt des Viewers): Schnitt in der Stirnwand ueber der Klinke, den der Shader der Halle verwirft (Zeile in hgCutOut vor jedem return, Zuweisung in werkBauen, Aufruf aus hallShader), keine Flaeche der Halle im Innenraum der Garage, die der Shader nicht verwirft, Fahrt auf der Achse frei (auch genau auf dem Punkt zwischen zwei Strecken, mit Selbstprobe), Schild frei und an der Wand, Torlicht frei und am Rahmen, Pfeile auf dem Boden, gemessen am ausgelieferten Modell; die Plaetze der Crew an den Szenen einer Halle (CREW_SZENEN mit Zombie-Waechter, crewSzenen und szenePunkte des Viewers, Ablaeufe aus SZENE_ARBEIT des ausgelieferten Crew-Moduls, je Stufe so viele Figuren wie CREW_ZAHL): jeder ausserhalb des Aufzugsfelds, frei von Halle und Deko, mit Boden, 1 m zur naechsten Figur, mit einem Geraet der Zone oder der Zufahrt am Blickpunkt, an der Zufahrt neben der Fahrt durch den Durchgang, mit Gegenprobe gegen die Wand hinter jedem Platz (Klinken je Halle)',
  },
  {
    // Neuzugang (25.10.2026), vor dem langen audit:site: dekodiert die
    // Geometrie-Fassungen, die die Seite aufs Fahrwerk stellt (rund 60 MB
    // Draco). Kein env-Feld: kein git, kein Netz, kein Kindprozess — liest
    // dist/ und fuer [4] das Manifest src/data/hangar-assets.json.
    id: 'verify:hangar-gear',
    npm: 'verify:hangar-gear',
    nurMitHangar: true,
    script: 'scripts/verify-hangar-gear.mjs',
    rail: 'A',
    checks: 'jedes Schiff, das die Hangarseite aufs Fahrwerk stellt, steht mit der Ebene des ausgelieferten Viewers auf Ecken seiner Datei (kein Bein schwebt, kein Teil steckt tiefer als die Grenze im Boden), Fahrzeuge ohne Fahrwerk stehen waagrecht auf ihrer tiefsten Ecke, jedes andere Schiff hat einen Grund aus dem Manifest, Klinken fuer beide Arten',
  },
  {
    id: 'verify:hangar-cockpit',
    npm: 'verify:hangar-cockpit',
    nurMitHangar: true,
    script: 'scripts/verify-hangar-cockpit.mjs',
    rail: 'A',
    checks: 'durch die Haube jedes Schiffs der Hangarseite sieht man nicht durch das Schiff in die Halle: Strahlen durch das Haubenglas, die hinter einer Rueckseite nichts mehr treffen, was der Viewer zeichnet, je Schiff unter seiner Klinke (Krisz 29.10.2026: Gladius von innen hohl)',
  },
  {
    // Neuzugang (31.10.2026): mit Fingerabdruck-Klinke wie verify:hangar-cockpit
    // 2 s; nach einem Neubau misst es mit allen Kernen (231 Schiffe gut 2
    // Minuten auf 4 Kernen). Kein env-Feld: kein git, kein Netz, kein
    // Kindprozess (Worker-Faeden) — liest dist/. [5] seit 10.11.2026,
    // vorgefuehrt rot mit dem alten Medivac (interior_part_23, 1,5 m ueber
    // der Huelle, ohne Ausnahme; dazu die Klinke mitRagt 6 statt 5).
    id: 'verify:hangar-lage',
    npm: 'verify:hangar-lage',
    nurMitHangar: true,
    script: 'scripts/verify-hangar-lage.mjs',
    rail: 'A',
    checks: 'jeder begehbare Innenraum der Hangarseite liegt im Rumpf (Anteil der Dreiecke ausserhalb je Schiff unter seiner Klinke, ab 1 % nur mit benannter Ausnahme) und mit Dreiecken am Pilotensitz (ohne Sitzangabe nur mit benannter Ausnahme), kein Rumpf hat Teile, die getrennt neben ihm haengen, und kein Innenraumteil im Rumpf ragt mehr als 0,5 m ueber dessen Huelle, beides nur mit benannter Ausnahme (Krisz 30.10.2026: jedes Schiff innen und aussen ansehen; 10.11.2026: Ursa Medivac mit zweiter Huelle aus dem Innenraum-Container)',
  },
  {
    // Neuzugang (30.10.2026), vor dem langen audit:site: entpackt die
    // Crew-Figur (1,7 MB Draco) und laedt das ausgelieferte Crew-Modul in
    // Node (three aus node_modules), Sekunden. Kein env-Feld: kein git, kein
    // Netz, kein Kindprozess — liest dist/ und das Manifest
    // src/data/hangar-crew.json.
    id: 'verify:hangar-crew',
    npm: 'verify:hangar-crew',
    nurMitHangar: true,
    script: 'scripts/verify-hangar-crew.mjs',
    rail: 'A',
    checks:
      'die Hangarseite gibt die Crew mit Skelett mit (Figur des Manifests und Modul versioniert in dist/); die Figur ist ein Netz mit Haut, Gelenke wie die Knochenliste, jede Ecke an hoechstens 4 Knochen mit Summe 1, Teilmaterial in der Farbtafel, Texturkoordinaten im Atlas, Farbtafel passend zu Stellungen und Teilmaterialien, unter den Obergrenzen fuer Bytes, Dreiecke und Knochen; der Animationsblock ist stimmig (Clips, Spuren an Knochen, Bilder in der Dauer, Einheitsquaternionen, Bahnen der Wurzel); jeder Clip, den das Modul spielen kann, steht in der Datei, mit Dauer nur Schleifen; jeder Einhaengepunkt des Materials steht im Shader von three.js; Wege im Raster des Moduls nur ueber freie Zellen (Probelauf); die Verkabelung im ausgelieferten Viewer (Arbeitsplaetze, Aufstandspunkte, Uebergabe, Ladezweig, Plaetze an den Szenen der Halle mit Halle und Zufahrt, Zahl je Stufe beim Laden und beim Abstieg); Klinken fuer Clips und Farbstellungen (Krisz 30.10.2026: „bau npcs komplett aus“)',
  },
  {
    // Neuzugang (13.11.2026), nach den uebrigen Hangar-Toren: liest die
    // gebauten Hangarseiten als Text und laedt die ausgelieferten Module
    // (Viewer fuer die reine Rechnung leitFit, Terminal fuer seine reinen
    // Funktionen) in Node, unter einer Sekunde. Kein env-Feld: kein git, kein
    // Netz, kein Kindprozess — liest nur dist/. VORGEFUEHRT ROT in dreizehn
    // Laeufen, je ein Eingriff in dist/ (Liste im Kopf des Skripts, Meldungen
    // in der PR): unter anderem Ortsleiste ohne Werkhalle, ein Bereich der
    // Umschaltleiste auf eine Seite, die es nicht gibt, ein Link zum Hangar,
    // der im Fenster bliebe, die Kamera ohne Abstand zur Decke und
    // frame-ancestors.conf auf 'none'.
    // Erweitert (14.11.2026): Das Terminal liegt auf dem Glas des mittleren
    // Monitors am Pult und meldet den Besucher an. Dazu liest das Tor die
    // ausgelieferte Einrichtung der Halle (dist/hangar/hall/<id>.furniture.glb,
    // in Node entpackt wie in verify:hangar-hall, unter einer Sekunde) und misst
    // das Glas nach. Weiter ohne git, Netz und Kindprozess. VORGEFUEHRT ROT in
    // elf weiteren Laeufen (Buchstaben e bis g im Kopf des Skripts).
    // Nach dem Review der PR #365: Die Lage des Monitors ist absolut gemessen,
    // der Ursprung der Halle kommt aus der Buehne (hallOrigin) und aus der
    // StageConfig der Seite, nicht mehr aus den Monitoren selbst. Zwei Eingriffe,
    // die vorher gruen blieben (Halle 4 m in x, 1 m in y versetzt), reissen
    // jetzt; VORGEFUEHRT ROT in sieben Laeufen (Buchstabe h).
    id: 'verify:hangar-orte',
    npm: 'verify:hangar-orte',
    nurMitHangar: true,
    script: 'scripts/verify-hangar-orte.mjs',
    rail: 'A',
    checks:
      'Orte der Halle und Terminal im Leitstand: die Hangarseite traegt in beiden Sprachen die Ortsleiste mit Schiffsfeld, Werkhalle und Leitstand samt Ansagen und das Fenster des Terminals mit versioniertem Modul und leerem Rahmen; jeder Bereich der Umschaltleiste zeigt auf eine gebaute Seite derselben Sprache, bleibt im Fenster und markiert sich selbst (Klinke Bereiche je Seite); die reinen Funktionen des ausgelieferten Terminal-Moduls bestehen feste Proben (Massstab, Wege nach innen, in einen neuen Tab und zurueck in den Hangar, Zuordnung zum Bereich); die Kamera vor dem Monitor: leitFit aus dem ausgelieferten Viewer legt das Fenster der Seite fuer ein Raster von Fenstergroessen in das freie Rechteck, laesst es auf dem Glas des Monitors und bleibt mit Abstand im Raum des Leitstands, suedlich des Pults (Klinke Proben); die Naht zwischen Seite, Controller, Terminal und Viewer; die Rahmen-Dateien des Baus lassen die eigene Seite zu; die Anmeldung am Terminal: Blende und Platz in der Leiste stehen in beiden Sprachen mit allen Worten und Zielen im Markup, termIdent laesst aus der Profilzeile nur durch, was in Stil und Adresse gehoert (Klinke Profilzeilen), und die Blende bleibt kurz; und der Monitor im Modell: die ausgelieferte Einrichtung der Halle traegt das Glas des Monitors dort, wo HALL_LEIT es nennt, mit den Ecken, die auch das Bild des Terminals traegt (Klinke Hallen), und die Marke der Blende steht, wo der Monitor sie in Ruhe zeigt; seit der zweiten Runde (14.11.2026) dazu das Sperrbild: Monitor und Blende zeichnen es beide mit leitFenster (auf einer mitschreibenden Leinwand nachgeprueft: beschnitten auf sein Fenster, Uhr und Sitzung nur auf Verlangen, Marke und Wortmarke an ihrem Platz), aufs Glas kommen nur Name, Zeichen und eine Farbe #rrggbb, die Karte der Anmeldung nennt hoechstens drei Fakten in den Worten und der Zahlschreibung der Seite (Klinken Karten und Sperrbild), und die Blende oeffnet sich ueber eine einzige angemeldete Zahl in der Zeit, nach der das Modul sie wegnimmt',
  },
  {
    // Neuzugang (13.11.2026) hinter verify:hangar-orte: komprimierte
    // Zwillinge der Hangar-Bilder (KTX2). Liest jedes GLB unter dist/hangar/
    // (nur Kopf und JSON-Teil), die Bilder der Ablage und die Zwillinge,
    // gut 15 s. Kein env-Feld: kein git, kein Netz, kein Kindprozess, kein
    // Browser. Vorgeführt rot in neun Fällen: ein Zwilling gelöscht, eine
    // fremde Datei im Ordner, der Zwilling eines anderen Bildes, falsche
    // Art, falsches Rezept, Grundfarben-Karte ohne Farbmittel, abgeschnittene
    // Datei, anderes Rezept im Viewer, Umwandler nicht in dist/.
    // 15.11.2026: [8] kleine Fassungen fürs Telefon (ktx-klein/, beim Bau
    // aus den Zwillingen abgeleitet). Das Tor liest dafür beide Ordner ganz,
    // gut 600 MB: einige Sekunden mehr. Vorgeführt rot in zehn Fällen (Kopf
    // des Skripts, k1 bis k10).
    id: 'verify:hangar-ktx',
    npm: 'verify:hangar-ktx',
    nurMitHangar: true,
    script: 'scripts/verify-hangar-ktx.mjs',
    rail: 'A',
    checks:
      'komprimierte Hangar-Texturen: jedes Bild, das ein GLB unter dist/hangar/ benutzt, hat genau einen Zwilling unter dist/hangar/ktx/ und der Ordner trägt nichts anderes; jeder Zwilling ist eine lesbare KTX2-Datei im Basis-Format, so groß wie sein WebP, mit Mip-Stufen, der Art des Bestands (Normal-Karten UASTC mit RDO ab Rezept d3 und zusammen unter einem Deckel, sonst ETC1S), dem Rezept und der Byte-Zahl seines WebP; jede Grundfarben-Karte trägt ihr Farbmittel; der ausgelieferte Viewer hängt dasselbe Rezept an die URL, liest die Schlüssel wie das Tor und findet Loader und Umwandler in dist/; zu jedem Zwilling liegt unter dist/hangar/ktx-klein/ die kleine Fassung fürs Telefon, Byte für Byte wie aus ihm gekürzt, und gekürzte Fassungen ergeben im ausgelieferten Umwandler je Stufe dasselbe Bild wie ihr Zwilling; die schärferen Schiffskarten unter dist/hangar/ktx-gross/ stimmen mit ihrer Liste überein, gehören je zu einer Farbkarte, die ein Schiff jetzt trägt, haben 2.048 px im Seitenverhältnis der Karte, ein gültiges Rezept und einen belegten Abgleich, bleiben mit den Zwillingen unter ihrem Deckel, tragen ausgepackt das Bild ihrer Karte, und Viewer und Seite holen sie nur am PC nach dem Stehen',
  },
  {
    // Neuzugang (29.10.2026, Sicherheitsbefund OPS-3), vor dem langen
    // audit:site: liest jede gebaute Seite einmal als Text, wenige Sekunden.
    // Kein env-Feld: kein git, kein Netz, kein Kindprozess — nur dist/.
    id: 'verify:vorklick',
    npm: 'verify:vorklick',
    script: 'scripts/verify-vorklick.mjs',
    rail: 'A',
    checks:
      'keine gebaute Seite laedt oder verbindet sich vor einem Klick mit einem Anbieter, fuer den die Datenschutzerklaerung „erst nach Klick" oder „nie" zusagt (YouTube, Google Fonts, Stripe, PayPal, Web3Forms) — weder per script/iframe/img/srcset/poster/data-src noch per link preconnect/preload/stylesheet oder CSS-url(); Inline-Skripte und JS-Dateien duerfen diese Hosts nur an benannten Klick-Bindungen nennen (mit Zombie-Waechter); Klinken fuer Seitenzahl und YouTube-Klick-Fassaden',
  },
  {
    // Neuzugang (29.10.2026), vor dem langen audit:site: liest die
    // gebauten Seiten als Text (rund 20 s am 28.11.2026, der Klicklauf der
    // Ruestungs-Sets davon unter 1 s). Kein env-Feld: kein git, kein
    // Netz, kein Kindprozess — node:vm fuehrt nur den Haken aus dist/ aus.
    id: 'verify:zaehler',
    npm: 'verify:zaehler',
    script: 'scripts/verify-zaehler.mjs',
    rail: 'A',
    checks:
      'die Reichweitenmessung laeuft auf jeder Layout-Seite ausser den benannten Konto- und Anmeldeseiten (Ausnahmeliste mit Anlass und Zombie-Waechter: jede Ausnahme existiert und laedt den Zaehler nicht), keine Seite unter account/ laedt ihn, jeder Zaehler-Tag schliesst Fragment und Abfrage aus und hat seinen Haken auf der Seite, und der ausgelieferte Haken schneidet Abfrage und Fragment von Adresse und Herkunft ab, als volle Adresse wie als Pfad und liefert mit dem Widerspruchs-Cookie null (in node:vm ausgefuehrt); das Zaehlskript kommt als gepinnte Kopie vom eigenen Ursprung (Pruefsumme im Kopf) und schickt in node:vm genau einen POST an data-host-url, mit Widerspruchs-Cookie oder auf fremdem Hostnamen keinen, und kein Mess-Skript (Zaehler-Kopie, Ereignis-Skript) liegt unter einem Pfad, den Werbeblocker-Standardlisten sperren (Wort umami, EasyPrivacy); und [7] die Messereignisse: jede gezaehlte Seite laedt assets/ereignisse.js nach dem Zaehler und keine andere, die Liste in der Datei gleicht dem SOLL in scripts/lib/ereignisse.mjs (Freigabe 06.11.2026), Marken data-ev-* nur auf Werkzeugseiten und nur mit freigegebenen Filternamen (jeder Name in Gebrauch), jeder Aufruf von vbEreignis nennt ein freigegebenes Ereignis, jede Detailseite (Item, Blueprint, Schiff, Mission) traegt genau einen Link „Falschen Wert melden" mit data-ev-melden auf das Formular ihrer Sprache mit ihrem eigenen Pfad (?wert=) und keine andere Seite einen, das Ereignis extern (Klick nach draussen) kennt nur Hosts, auf die der gebaute Stand verlinkt (Zombie-Waechter), und Ziel-Marken data-ev-extern nur mit freigegebenem Ziel, Hilfe-Marken data-ev-hilfe nur mit freigegebener Art, Trefferbereiche data-ev-treffer nur auf Werkzeugseiten, jeder Aufruf von vbEreignis mit merken (auch in _astro/) nur mit einem Wert aus MERKEN und jeder Wert in Gebrauch, eigenes-fenster mit seinem Aufruf aus der Mining-Werkbank, die Set-Teile der Ruestungs-Sets (Werkzeug ruestung, Seite aus WERKZEUG_SEITEN): jeder Link der Set-Teil-Listen auf der gebauten Seite in node:vm einzeln angeklickt, gesendete treffer-offen unter einer Klinke je Sprache, Treffer von anderen Links der Seite als WARNUNG, und 56 Proben in node:vm mit Zaehler und Haken (feste Werte, kein Titel, keine Herkunft, keine Einzelseiten-Adresse, bei Links nach draussen nur die Art des Ziels, nur echte Bedienung, einmal je Aufruf, nichts mit Widerspruchs-Cookie oder auf fremdem Host); Klinken fuer Layout-Seiten, Zaehler-Seiten, Haken-Fassungen, Zaehler-Kopien, Ereignis-Seiten, Ereignis-Marken, Ereignis-Laeufe, Melde-Links, Ziel-Marken, Hilfe-Marken, Trefferbereiche, Set-Teil-Links, Video-Fassaden und Bild-Ausloeser (900 in beiden 3D-Modi; ohne 3D zaehlt ein fehlender Umschalter „Bilder“ nur mit, wenn die Schiffsseite sofort mit einem Bild startet, Schiffe mit Video und Bildern behalten ihn, und die Leuchtkasten-Bilder haben eine eigene Klinke); Skripte fremder Hosts auf Kontoseiten als WARNUNG',
    // [6] Werbeblocker-Muster (Neuzugang 10.11.2026), VORGEFUEHRT ROT gegen
    // den Live-Bau der Umbenennung: support.html zeigt in dist/ wieder auf
    // /vendor/umami/script.js (Datei dorthin kopiert) -> "Pfad trifft das
    // Werbeblocker-Muster /umami/i … gesperrt — Soll: 0 Ist: 1", exit 1.
    // [7] Messereignisse (Neuzugang 06.11.2026), VORGEFUEHRT ROT gegen den
    // Live-Bau der Ereignis-Aenderung, je ein Eingriff in dist/:
    // Ereignis-Skript auf support.html entfernt -> "laedt den Zaehler, aber
    // nicht assets/ereignisse.js"; Liste in der Datei um ein Feld q erweitert
    // -> "weicht vom SOLL ab" + Probe "0 gesendet, Soll 1"; p.title = ''
    // gestrichen -> 8 Proben "Seitentitel geht mit"; data-ev-filter="typ-name"
    // -> "steht nicht in FILTER"; isTrusted-Pruefung gestrichen -> Probe
    // "Filter aus ?Parametern: 1 gesendet, Soll 0"; Rechner-Marken auf
    // fracturing.html entfernt -> Klinke 102 < 104 (Klinke seit der
    // Review-Korrektur 112).
    // Melde-Links (C2, Neuzugang 06.11.2026), VORGEFUEHRT ROT gegen den
    // Live-Bau der Melde-Aenderung, je ein Eingriff in dist/: Link einer
    // Item-Seite auf den Pfad einer anderen Item-Seite -> "Melde-Link zeigt
    // auf ..., Soll ... eigener Pfad"; data-ev-melden auf items.html -> "auf
    // einer Seite, die keine Detailseite ist"; Ereignis in
    // assets/ereignisse.js umbenannt (wert-meldung) -> "weicht vom SOLL ab";
    // Detailseiten-Pruefung vor senden('wert-melden') gestrichen -> Probe
    // "Wert melden von einer Werkzeugseite (keine Detailseite): 1
    // Ereignis(se) gesendet, Soll 0". Danach wiederhergestellt und gruen.
    // Ereignis extern (Neuzugang 11.11.2026), VORGEFUEHRT ROT gegen den
    // Live-Bau der Aenderung, je ein Eingriff: data-ev-extern am Stripe-Knopf
    // in dist/support.html gestrichen -> "nur 1 Ziel-Marken data-ev-extern,
    // Klinke 2"; dist/assets/ereignisse.js schickt den Host statt der Art ->
    // 4 Proben "0 Ereignis(se) gesendet, Soll 1" (die Liste verwirft jede
    // Adresse); discord.gg in der Datei auf „sonst“ -> "EXTERN_HOSTS weicht
    // vom SOLL ab" + Probe "Daten … ziel sonst statt discord"; youtu.be ins
    // SOLL ohne Link im Bau -> "nennt youtu.be, aber keine gezaehlte Seite
    // verlinkt dorthin (Zombie)". Danach wiederhergestellt und gruen.
    // Bedienung auf der Seite (Neuzugang 11.11.2026, treffer-offen, merken,
    // video, bilder, hilfe), VORGEFUEHRT ROT gegen den Live-Bau, je ein
    // Eingriff: Hilfe-Marke auf de/missionen.html gestrichen -> Klinke 43 <
    // 44; Knopf in der Trefferkarte zaehlt mit -> Probe "3 gesendet, Soll 2";
    // Schliessen der Hilfe zaehlt mit -> Probe "1 gesendet, Soll 0";
    // fleet.js meldet was: 'flotten' -> "kein Wert aus MERKEN" + "MERKEN
    // flotte: kein Aufruf"; data-ev-treffer auf support.html -> "kein
    // gezaehltes Werkzeug, die Marke waere tot". Danach gruen.
    // Review-Korrektur (CodeRabbit, 11.11.2026), VORGEFUEHRT ROT: Kuerzung
    // der Pilotenprofile gestrichen -> Probe "url /de/pilot/probe-handle
    // statt /de/pilot/"; auxclick-Horcher gestrichen -> 2 Proben "0
    // gesendet". Danach gruen.
  },
  {
    id: 'audit:site',
    npm: 'audit:site',
    script: 'scripts/audit-site.mjs',
    rail: 'A',
    checks: 'Publish-Audit ueber alle gebauten Seiten: tote Links und Anker, Sprachumschalter-Ziele, Sitemap gegen Build, Platzhalter, Rohtext je Textstelle (NaN, undefined, null neben Vergleichs- und Mengenzeichen, rohe {Spielplatzhalter}, ungefuellte %schluessel%, interne Rangschluessel; Klinke fuer die Zahl der Textstellen), Platzhalterwert "-1" als ganzer Textknoten, Mojibake, A11y-Basics — und die Datenherkunfts-Regel, die es als einziges Tor traegt',
    // Platzhalterwert "-1" (Neuzugang 04.11.2026), VORGEFUEHRT ROT gegen den
    // Live-Bau von origin/staging d76478f2: 182 Missionsseiten (91 je
    // Sprache) mit "Spieler je Instanz: -1". Die erste Fassung meldete dazu
    // 2 Raffinerie-Zellen "−1" (U+2212, bewusst gesetztes Delta neben "+2")
    // und wurde auf den ASCII-Bindestrich verengt, den String(-1) liefert.
  },
  {
    id: 'verify:mining',
    npm: 'verify:mining',
    script: 'scripts/verify-mining.mjs',
    rail: 'A',
    checks: 'die Mining-Daten sind in sich stimmig und kein interner Klassenname wird ausgeliefert; der Abstand zum installierten Client wird gemeldet, blockt aber nicht',
    env: 'Data.p4k nur als Pfadableitung: der Client-Abgleich haengt hinter existsSync(build_manifest.id) und wird ohne lokale Spielinstallation still uebersprungen — das Skript oeffnet das Archiv selbst nie',
    // 27.08.2026 — NACHGELASSEN, Grundsatz 5 verlangt die Ursache im Klartext:
    // der Client-Abgleich war ein FEHLER und ist jetzt eine WARNUNG. Am
    // 26.08. kam 4.10.0 (CL 12519617) auf die Betreiber-Maschine, waehrend
    // alle sechs Datenstaende auf 4.9.0/12344265 stehen. Ab diesem Moment war
    // `npm run gate` lokal rot und jeder Push blockiert — bei gruener CI, weil
    // im Container kein Client liegt. Ein Tor, das nur auf einer Maschine
    // reisst, meldet "veraltet", nicht "kaputt": das ist Grundsatz 3, und
    // Schiene A darf ohnehin keine Spielinstallation voraussetzen
    // (Grundsatz 4). verify:datastand bewertet dieselbe Tatsache seit seiner
    // Anlage als WARNUNG — die beiden Tore widersprachen sich.
    // Die Aussage geht NICHT verloren: sie steht jetzt zweimal als WARNUNG
    // (hier und in verify:datastand) und der Datenlauf gehoert auf Schiene B.
    // SCHARF seit 11.08.2026. Der Schuldenposten vom 09.08. ist abgetragen:
    // `npm run sync:mining` gegen die installierte Data.p4k hat die Daten von
    // 4.9.0-live.12326004 auf 12344265 gehoben, der Pruefer laeuft gruen
    // (38 Elemente, 211 Komp., 14 Laser, 37 Minerale, 45 Bodies).
    // Bemerkenswert und fuer den naechsten Patch-Tag wissenswert: zwischen den
    // beiden Changelists hat sich an den Mining-Daten NICHTS geaendert —
    // Resistenz, Instabilitaet, Dichte, Signaturen, Seltenheit, Laser-DPS,
    // Fundortzahl (273) und Koerper (45) sind byte-gleich. Es war ein
    // Etikettenverzug, kein Datenverzug. Der Pruefer hat trotzdem recht
    // gehabt, ihn zu melden: ob die Werte gleich bleiben, weiss man erst
    // NACH dem Lauf.
  },
  {
    // Direkt nach verify:mining — beide bilden dieselbe Torfamilie
    // (Patch-Kennung gegen Verzug), aber verify:mining prueft EINEN
    // Datenstand gegen den EINEN installierten Client, dieses Tor haelt
    // ALLE Datenstaende committeter Kennungen GEGENEINANDER — der Vergleich,
    // der missions.json 18.261 Changelists unbemerkt zurueckfallen liess.
    id: 'verify:datastand',
    npm: 'verify:datastand',
    script: 'scripts/verify-datastand.mjs',
    rail: 'A',
    checks:
      'die committeten Patch-Kennungen aller Datenstaende (Missionen, Mining, Crafting, Item-Katalog, Refinery, Zerlegung, Wikelo) stimmen im Kreuzvergleich ueberein und liegen ueber ihrer Klinke',
    env: 'Data.p4k nur als Pfadableitung: der Client-Abgleich haengt hinter existsSync(build_manifest.id) und wird ohne lokale Spielinstallation still uebersprungen — das Skript oeffnet das Archiv selbst nie',
    // SCHARF seit Anlage (18-04-PLAN.md): die Wellen 1 bis 3 haben den
    // Zielzustand bereits hergestellt (alle sechs maschinellen Datenstaende
    // auf CL 12344265), das Tor lief beim ersten Lauf gruen.
    // 28.08.2026 (20-03-PLAN.md, D-04): Wikelo ist aus HANDPFLEGE in STANDS
    // gewandert — die Kennung kommt jetzt aus scripts/build-wikelo-trades.mjs
    // (Datenlauf) statt aus einer menschlichen Sichtung. Damit ist
    // Register-Eintrag id 51 aufloesbar.
  },
  {
    // Neuzugang 15.11.2026, neben verify:datastand (Datenstaende und ihre
    // Vergleiche). Die Patchseiten lesen ueber src/lib/patchVergleich.ts,
    // was sich zwischen zwei Datenstaenden geaendert hat; das Tor haelt die
    // committeten Vergleiche in sich stimmig. Neu gerechnet wird mit git auf
    // der Betreiber-Maschine (scripts/patch-vergleich.mjs), hier nicht.
    // VORGEFUEHRT ROT am 15.11.2026: zuerst echt (FoxFire-Bauplaene mit
    // gleicher guid zweimal je Datei, der Erzeuger vergibt seitdem <guid>#2),
    // dann absichtlich in 4.10.2__4.10.3.json (Zaehler ship.new 6 -> 7,
    // Hoplite turretDps vorher = nachher): 3 FEHLER, Datei per sha256
    // zurueckgespielt, wieder gruen.
    // Abschnitt [6] Hand-Ergaenzungen, VORGEFUEHRT ROT am 15.11.2026: eine
    // Ergaenzung "radars" an der Carrack (das Feld rechnet der Vergleich
    // selbst) gab 2 FEHLER, Datei zurueckkopiert, wieder gruen.
    id: 'verify:patch-vergleich',
    npm: 'verify:patch-vergleich',
    script: 'scripts/verify-patch-vergleich.mjs',
    rail: 'A',
    checks:
      'die Patch-Vergleiche in src/data/patch-vergleich/ sind in sich stimmig: uebersicht.json deckt sich mit den Paardateien, die Paare bilden eine Kette, Zaehler = Eintraege, keine Feldaenderung ohne Unterschied oder Beschriftung, Bestand nachher - vorher = neu - entfernt; Klinken fuer Paare und Eintraege; Hand-Ergaenzungen (ergaenzt/<nach>.json) vollstaendig, belegt und ohne Feld, das der Vergleich selbst fuehrt; WARNUNG, wenn der juengste Vergleich nicht auf dem Fahrzeug-Datenstand endet',
  },
  {
    // Neuzugang 10.11.2026, neben verify:datastand (dieselbe Familie: eine
    // Datendatei gegen ihre Verwendung). Anlass: Vorschlag aus #feedback
    // „Loot-only Items – Find Locations" — Item-Seiten und Item Finder zeigen
    // seit dieser Lieferung bestaetigte Fundorte (Ortsart + Himmelskoerper).
    // Die Kette Datenlauf -> Ortsarten-Zuordnung -> Katalog kann an jedem
    // Glied still reissen und sieht dann aus wie „kein Fundort".
    // Kein git, kein Netz, kein Kindprozess: committete JSON und dist/.
    id: 'verify:loot-fundorte',
    npm: 'verify:loot-fundorte',
    script: 'scripts/verify-loot-fundorte.mjs',
    rail: 'A',
    checks:
      'jede Belegung aus src/data/loot-fundorte.json hat eine Ortsart mit Spielernamen oder steht benannt unter VERSTECKT, jede Zuordnung in scripts/lib/loot-orte.mjs kommt in den Daten noch vor (Zombie-Waechter), jeder Himmelskoerper hat einen Namen; assets/universal-items.json steht auf dem Stand der Rechnung (Kopf fundorte, fund je Item, Kennzahlen), kein Fundort an einem Item, das laut Spiel kein Loot ist, und dist/ traegt denselben Stand (Kopf, Zahl und `fund` je Item); Klinken fuer Belegungen, Spiel-Items, Katalog-Items mit Fundort und Ortsarten',
    // VORGEFUEHRT ROT am 10./11.11.2026 am Stand dieser Lieferung, drei
    // Gegenproben, je Datei zurueckgespielt und per sha256 geprueft:
    // (1) vor dem Bau gegen das alte dist/: 1 FEHLER „dist/assets/universal-
    //     items.json weicht ab" (dist/: 0 Items mit Profil, assets/: 3.068);
    // (2) Belegung V3SlotPreset_Loot_Military in den Daten umbenannt (wie ein
    //     Patch es taete): 3 FEHLER — neue Belegung ohne Ortsart, Zuordnung
    //     bunker zeigt ins Leere, Ortsart bunker ohne Belegung;
    // (3) im Katalog `fund` an Gamma LL entfernt und an einem Item mit
    //     lootable false gesetzt: 2 FEHLER — 2 Items weichen von der Rechnung
    //     ab, 1 Fundort an einem Item, das laut Spiel kein Loot ist.
    // Gruen danach: 54 Belegungen, 3.068 Katalog-Items, 20 Ortsarten.
    // [7] je Item (Nachpruefung von #338 durch CodeRabbit, PR #343,
    // 11.11.2026): Kopf und Zahl allein liessen ein vertauschtes Profil
    // durch. VORGEFUEHRT ROT: in dist/ `fund` von quantainium-water-bottle
    // (0) und a03-sniper-rifle (1) getauscht, Kopf und Zahl gleich: 1 FEHLER
    // „2 Item(s) mit anderem Fundort-Profil". Zurueckgespielt, gruen: 9.412
    // Items je Item verglichen, 0 abweichend.
  },
  {
    // IA C8 (24.11.2026, Krisz: „Zusammenlegen mit 301“): 56 Items standen
    // doppelt, unter einem alten Namen mit Bezugswegen und unter dem
    // Spielnamen mit Spielwerten. Die Paare stehen in
    // scripts/lib/item-namen-aliase.mjs. Still kaputt gehen kann: ein
    // Datenlauf mit altem Bauskript legt die Doppel wieder an, eine Quelle
    // benennt um und das Paar laeuft leer, eine alte Adresse verliert ihre
    // Weiterleitung. Kein git, kein Netz, kein Kindprozess: committete JSON,
    // nginx/umzuege.conf und dist/assets.
    id: 'verify:namen-aliase',
    npm: 'verify:namen-aliase',
    script: 'scripts/verify-namen-aliase.mjs',
    rail: 'A',
    checks:
      'die Namenstabelle ist in sich stimmig (kein alter Name doppelt, keine Kette, alt und Ziel verschieden); weder assets/ noch dist/assets/universal-items.json fuehrt einen alten Namen als eigenes Item, jedes Ziel ist ein Item mit Spieldaten, und jedes Ziel einer verschwundenen Adresse (ALTE_ADRESSEN) steht im Katalog; jeder alte Name kommt noch in Loot-Recherche, Preisliste oder Shop-Schnappschuss vor (Zombie-Waechter, sonst Paar streichen); die Seite jedes Ziels empfaengt in EN und DE eine Weiterleitung aus nginx/umzuege.conf, und die Adresse des alten Namens ist die Zielseite selbst oder leitet dorthin; jede beim Zusammenlegen verschwundene Item-Id (ALTE_ADRESSEN, auch die „-2“-Ids der Zwillinge) leitet in EN und DE auf die Seite des Spielnamens; Klinken fuer Paare, verschwundene Adressen und gelesene Quellennamen',
    // VORGEFUEHRT ROT am 24.11.2026 gegen den Live-Bau dieser Lieferung, vier
    // Eingriffe, je Datei zurueckgespielt und per sha256 geprueft:
    // „Xanthule Helmet“ als eigenes Item in dist/assets/universal-items.json
    // -> [2] 1 FEHLER (nur dist, assets/ blieb 0); ein Paar „Gibt Es Nicht
    // Helmet“ -> Xanthule Flight Helmet -> [3] 1 Paar ohne Quelle und [4]
    // 2 Adressen ohne Weiterleitung; das Paar „Xanthule Helmet“ doppelt ->
    // [1] 1 Widerspruch; die DE-Weiterleitung von xanthule-helmet entfernt
    // -> [4] 2 (Zielseite empfaengt keine, alte Adresse fuehrt nirgends hin).
    // Je exit 1. Gegen den Bau VOR dem Zusammenlegen: [2] 56 alte Namen als
    // eigenes Item. Gruen danach: 56 Paare, 9.462 Items in assets/ und
    // dist/assets/, 4.111 Quellennamen, 318 Weiterleitungen, 112 Paare x
    // Sprachen mit Weg zur Zielseite.
    // Nach dem Review (CodeRabbit, PR #471) prueft [4] auch jede verschwundene
    // Item-Id aus ALTE_ADRESSEN. Gegenprobe: nur /items/oracle-helmet-2.html
    // aus nginx/umzuege.conf entfernt -> die vorige Fassung blieb gruen
    // (Ist: 0, der alte Name „Oracle“ fuehrt weiter hin), die neue 1 Befund,
    // exit 1; zurueckgespielt, sha256 0d710655… wie vorher, gruen: 112
    // verschwundene Adressen x Sprachen.
    // Review-Runde 2 (PR #471): das Ziel einer verschwundenen Adresse prueft
    // [2] gegen den Katalog, nicht mehr gegen die Paare, sonst blockte [1]
    // das Streichen eines Paars, das [3] verlangt. Gegenprobe: Paar
    // „Xanthule Helmet“ gestrichen, Paar-Klinke 55 -> vorige Fassung [1]
    // „ist kein Ziel der Tabelle“, exit 1; neue gruen. Dazu das Ziel von
    // xanthule-helmet auf „Gibt Es Nicht Helmet“ -> neue [2] je 1 FEHLER in
    // assets/ und dist/assets/, exit 1. Id „Oracle Helm“ statt oracle ->
    // [1] „keine Item-Id“. Zurueckgespielt, gruen.
  },
  {
    // Namensreste (03.12.2026, Krisz: „seats sind gefühlt nur da um
    // datenloch zu füllen“): 74 Sitz-Eintraege waren Namenstexte der
    // Sprachdatei ohne Record, ein Sitz ist im Spiel kein Item. Regeln und
    // Messung in scripts/lib/katalog-namensreste.mjs. Kein git, kein Netz,
    // kein Kindprozess: committete JSON und dist/.
    id: 'verify:katalog-namensreste',
    npm: 'verify:katalog-namensreste',
    script: 'scripts/verify-katalog-namensreste.mjs',
    rail: 'A',
    checks:
      'jede Namensrest-Regel hat Muster, Art und Anlass; Krisz\' Auswahl (scripts/lib/katalog-namensreste-auswahl.json) hat einen gueltigen Stand, mindestens 692 „raus“- und zusammen 1.137 Namen (Klinken: kein Name faellt still aus der Liste), je Kategorie eine Liste aus Texten und keinen leeren, doppelten, zugleich „raus“ und „bleibt“ markierten oder von einem Muster getroffenen „bleibt“-Namen; weder assets/ noch dist/assets/universal-items.json (das die Items-Werkbank laedt) fuehrt einen Eintrag, dessen Name zu einer Regel passt und der weder Spieldaten noch Bezugsweg, Guide oder Fundort traegt; der Katalogkopf zaehlt die ausgelassenen Reste (fehlt der Zaehler: Bauskript vor der Regel; 0: Regel ohne Anlass, streichen); keine Zeile der Kategorie-Listenseiten in dist/ (EN und DE) traegt einen solchen Namen; Klinken fuer Katalog-Items und gelesene Listenzeilen',
    // VORGEFUEHRT ROT am 03.12.2026 gegen den Bau vor dem Nachzug: 4 FEHLER,
    // exit 1 — [2] je 74 Namensreste in assets/ und dist/assets/, [3]
    // counts.catalogNamensreste fehlt, [4] 148 Listenzeilen mit Namensrest
    // auf 286 Seiten (18.924 Zeilen gelesen). Nach dem Nachzug gruen.
    // Zweite Stufe (Krisz' Auswahl, 692 Namen) VORGEFUEHRT ROT am 03.12.2026:
    // gegen den Bau vor dem Nachzug 3 FEHLER, exit 1 — [2] je 692
    // Namensreste in assets/ und dist/assets/, [4] 1.384 Listenzeilen mit
    // Namensrest auf 284 Seiten (18.770 Zeilen); mit absichtlich verdorbener
    // Auswahl [1] 3 Widersprueche (Name doppelt unter „raus“, Name zugleich
    // „raus“ und „bleibt“, „bleibt“-Name trifft das Sitz-Muster), exit 1.
    // Klinken der Auswahl (692 „raus“, 1.137 zusammen) VORGEFUEHRT ROT am
    // 04.12.2026: je ein Name aus „raus“ („10mm Ammo“) und „bleibt“ entfernt ->
    // [1] „nur 691 raus-Namen (Klinke 692)“ und „nur 1135 durchgesehene Namen
    // (Klinke 1137)“, exit 1; Datei byte-gleich zurueck, gruen.
    // Namen nur als Text, VORGEFUEHRT ROT am 04.12.2026: null und 42 unter
    // „bleibt“, null unter „raus“, eine Kategorie als Text statt Liste ->
    // [1] „3 leere(r) oder nicht als Text geschriebene(r) Name(n)“ und „keine
    // Namensliste unter raus/Kaputt“, exit 1; byte-gleich zurueck, gruen.
  },
  {
    // Gleichnamige Items (29.11.2026, Krisz: „Eine Seite mit Ausführungen“):
    // „Jericho XL“ (Hurston und Firestorm), „ADP-mk4 Core Justified“ (Helm,
    // Torso, Beine) und 25 weitere Namen standen als EIN Eintrag mit Werten
    // des einen und Hersteller des anderen. Die Regel steht in
    // scripts/lib/item-ausfuehrung.mjs; der Datenlauf schreibt den Nachweis
    // src/data/item-geschwister.json, dieses Tor rechnet ihn mit derselben
    // Regel nach. Kein git, kein Netz, kein Kindprozess: committete JSON,
    // dist/assets und dist/items.
    id: 'verify:geschwister',
    npm: 'verify:geschwister',
    script: 'scripts/verify-geschwister.mjs',
    rail: 'A',
    checks:
      'der Nachweis src/data/item-geschwister.json stammt aus demselben Datenstand wie der Katalog; assets/ und dist/assets/universal-items.json fuehren je mehrdeutigem Spielnamen genau die Ausfuehrungen, die scripts/lib/item-ausfuehrung.mjs aus dem Nachweis errechnet (je Ausfuehrung ein Eintrag in variants mit der Record-Id ihres Vertreters, Klasse und den uebrigen Records als guidAliases; bei einer der Vertreter als Eintrag mit seinen guidAliases); Zeugen Jericho XL, ADP-mk4 Core Justified, M9A Cannon S7, Spielzeugpistole und Feuerloescher mit Grundteil; jedes Item eines richtiggestellten Herstellercodes traegt den richtigen Namen (FSKI/MXOX/PRAR nie „Aegis Dynamics“), neue oder weggefallene Richtigstellungen als WARNUNG; jede Item-Seite beider Sprachen nennt jede Ausfuehrung unter einer eigenen Ueberschrift; Klinken fuer Namensgruppen, Namen mit mehreren und mit gleich grossen Ausfuehrungen, verglichene Namen und Seiten',
    // VORGEFUEHRT ROT am 29.11.2026 gegen den Live-Bau vom PC (Seiten und
    // dist/assets aus diesem Bau), je ein Eingriff, danach byte-gleich
    // zurueckgeschrieben: [1] Nachweis auf Patch 4.10.2 gesetzt -> „stammen
    // aus verschiedenen Datenstaenden“; [2]+[3] Ausfuehrungen von Jericho XL
    // aus assets/ geloescht -> „jericho-xl: 0 Ausfuehrungen statt 2“ und Zeuge
    // Jericho XL rot; [4] zwei FSKI-Items als „Aegis Dynamics“ -> „4
    // Hersteller falsch“; [5] zweite Ueberschrift der Jericho-XL-Seite gleich
    // der ersten -> „S3 · Firestorm Kinetics mehrfach“ und „nennt nicht beide
    // Hersteller“. Zurueckgespielt: gruen, 316 Gruppen, 104 Seiten.
  },
  {
    // Ab Werk (Krisz 03.12.2026, mit Bild der Werkbank: „hier sollte stehen
    // ist im cyclon AA drin. wieso stehts nicht? löse das problem kategoriell
    // auf der ganze seite“). Die Seite verknuepfte die Serienbelegung nur
    // ueber Name plus Groesse fuer sieben Arten; der Katalog-Eintrag
    // „Tumbril Cyclone EMP Device“ ist zudem ein alter Name. Jetzt traegt der
    // Katalog `werk`/`werkAls` (scripts/lib/ab-werk.mjs), und alle Stellen
    // lesen nur das. Kein git, kein Netz, kein Kindprozess: committete JSON,
    // dist/assets, dist/items und dist/items-wege.json.
    id: 'verify:ab-werk',
    npm: 'verify:ab-werk',
    script: 'scripts/verify-ab-werk.mjs',
    rail: 'A',
    checks:
      'src/data/ship-klassen.json nennt je Klasse ab Werk den Namen im Spiel (Klinke); assets/ und dist/assets/universal-items.json: jedes Item, dessen Name ein Teil am Schiff traegt, nennt genau diese Schiffe (`werk`), keins nennt Schiffe ohne Grund, jeder Schiffsname steht in vehicles.json; alte Namen (`werkAls`) nur ohne Spieldaten, mit einem heutigen Namen, den ein Teil auf genau diesen Schiffen traegt; Zeugen Tumbril Cyclone EMP Device (alter Name von TroMag Burst Generator, Cyclone AA), TroMag Burst Generator, Internal Tank, Joker Defcon - Noise Launcher; jede Item-Seite beider Sprachen zeigt im Abschnitt „Ab Werk verbaut“ genau diese Schiffe und den Weg „Ab Werk“, ohne `werk` keins von beiden, alter Name mit Hinweis; dist/[de/]items-wege.json nennt je Item dieselben Schiffe; Klinken fuer Klassen mit Namen, Items ab Werk, alte Namen, Seiten und Werkbank-Eintraege',
    // VORGEFUEHRT ROT am 03.12.2026 gegen den Bau VOR dieser Aenderung
    // (dist/ von staging a53c2bd8, Katalog ohne `werk`): 7 FEHLER, exit 1 —
    // [2] „dist/assets/universal-items.json: 562 Item(s) sitzen ab Werk auf
    // Schiffen und sagen es nicht … 'Arrow' I Missile (2 Schiffe, z. B.
    // Blade)“, [3] „nur 0 alte Namen“, [5] „Weg Ab Werk ohne Schiffe im
    // Katalog“, [6] „/items-wege.json arrow-i-missile: [Blade, Vanduul
    // Scythe] statt []“.
  },
  {
    // Laeden am falschen Teil (03.12.2026, Krisz: „kann man diesen Toolarm
    // wirklich kaufen?“): die Kaufpreise kommen je Name, und „RN-7s“ heissen
    // im Spiel die Tankduese und der Tankarm der Starfarer. Die 48 Laeden der
    // Duese standen am Arm. scripts/lib/laden-art.mjs ordnet jeder Kategorie
    // der Preisquelle die Arten im Spiel zu; build-universal-db bindet danach.
    // Kein git, kein Netz: committete JSON, dist/assets und dist/items.
    id: 'verify:laden-art',
    npm: 'verify:laden-art',
    script: 'scripts/verify-laden-art.mjs',
    rail: 'A',
    checks:
      'jede Kategorie der Preisquelle (src/data/item-prices.json) passt zur Art im Spiel des Eintrags, an dem ihre Laeden stehen (assets/ und dist/assets/universal-items.json): passt keine Art, steht keiner ihrer Laeden dort; passt ein Teil der Ausfuehrungen, tragen genau diese die Marke laden; Laeden ohne passendes Item und unbekannte Kategorien als WARNUNG; jede Seite mit Ausfuehrungen (EN und DE) nennt die Ausfuehrung der Laeden genau dann, wenn eine die Marke traegt; Zeuge RN-7s (Duese mit Laeden, Tankarm ohne); jede Ausnahme in laden-art.mjs wird gebraucht (Zombie-Waechter); Klinke fuer gepruefte Namen',
    // VORGEFUEHRT ROT am 03.12.2026: gegen den Katalog davor „[1] assets/:
    // ... RN-7s [ToolArm] zeigt 48 Laeden der Kategorie „Vehiclegear / Docking
    // Collars““ und „[3] Zeuge RN-7s“ rot; Marke data-laden-ausf aus
    // dist/de/items/rn-7s.html genommen -> „[2] 1 Seite(n) —
    // /de/items/rn-7s.html nennt die Ausfuehrung der Laeden nicht“; erfundene
    // Ausnahme -> „[4] Ausnahme ohne Anlass: „Gibt Es Nicht“ ...“; Exit 1.
    // Beides zurueckgespielt: gruen, 2825 Namen, 5 an Ausfuehrungen gebunden.
  },
  {
    // Falsche Hersteller (29.11.2026): 23 Items zeigten „Aegis Dynamics“,
    // obwohl ihr Code FSKI, MXOX oder PRAR war — im Spiel tragen diese drei
    // Hersteller-Eintraege den Namensschluessel von Aegis, aber ihr eigenes
    // Logo. Ebenso still: Lackierungen mit zufaellig kopierten Namen ihrer
    // Logo-Eintraege, Platzhalter, „PH “-Vorsaetze, ein Ladenname. Die Regel
    // steht in scripts/lib/hersteller-ordnung.mjs (datamine-items.mjs und
    // build-universal-db.mjs). Kein git, kein Netz, kein Kindprozess:
    // committete JSON und dist/assets.
    id: 'verify:hersteller',
    npm: 'verify:hersteller',
    script: 'scripts/verify-hersteller.mjs',
    rail: 'A',
    checks:
      'in assets/ und dist/assets/universal-items.json steht kein Herstellername unter zwei Kuerzeln, kein Kuerzel unter zwei Namen und kein Name in zwei Schreibweisen; kein Hersteller (auch keiner einer Ausfuehrung in game.variants) ist ein Platzhalter, „Unknown“/„Consumable“, ein Satz, ein Lackname, der Itemname selbst, traegt Leerzeichen am Rand oder den Vorsatz „PH “, und kein Kuerzel ist ein Lack-Logo; kein Kuerzel ohne Namen, auch nicht in einer Ausfuehrung; jede Lackierung, die src/data/ship-paints.json einem Schiff zuordnet, traegt den Hersteller dieses Schiffs (src/data/vehicles.json, Name oder Kuerzel), eine fuer Schiffe verschiedener Hersteller einen davon oder keinen; elf benannte Zeugen je Fehlerart (FSKI, MXOX, PRAR, kopierte Lack-Logos, Teilehersteller im Spieltext, Ladenname, „PH “, VOLT unter Klaus & Werner) tragen den richtigen Hersteller, und fuenf grosse Hersteller ihr Kuerzel (der meistgenutzte Record: AEGS, SASU, RSI, GRIN, FSKI), ein fehlender Zeuge reisst (Zombie-Waechter); Klinken fuer Items mit Hersteller, Herstellernamen und per Schiff gepruefte Lackierungen, Decke fuer Lackierungen ohne Hersteller',
    // VORGEFUEHRT ROT am 29.11.2026 gegen den committeten Katalog VOR der
    // Regel (Datenlauf 13220821): 4 FEHLER — [1] 23 Namen unter mehreren
    // Kuerzeln („Aegis Dynamics“ unter AEGS, FSKI, MXOX, PRAR und 84
    // Lack-Logos; „Consumable“ unter GEND/GENF), [2] 1.414 Hersteller kein
    // Herstellername (Lack-Logos als Kuerzel, „Consumable“, ein
    // Beschreibungssatz als Hersteller der P-52-Lacke), [3] 261 Lackierungen
    // mit anderem Hersteller als ihr Schiff, [4] 11 von 11 Zeugen falsch;
    // exit 1. Gruen gegen den mit der Regel simulierten Katalog: 6.639 Items
    // mit Hersteller, 111 Namen, 110 Kuerzel, 966 Lackierungen per Schiff,
    // 8 ohne Hersteller.
    // Gegen den Katalog des ersten Datenlaufs mit der Regel rot durch die
    // Kuerzel-Zeugen: „Aegis Dynamics“ unter TRAS, „Sakura Sun“ unter ROO
    // (leere Geschwister-Records) — behoben in hersteller-ordnung.mjs.
    // Danach je ein Eingriff in eine Kopie von dist/assets (dist selbst per
    // sha256 unveraendert), je exit 1: Arrester III als „Aegis Dynamics“ ->
    // [1] „Aegis Dynamics“ unter 2 Kuerzeln, FSKI unter 2 Namen, [4] Zeuge;
    // Avenger Copernicus Livery zurueck auf „Ace Astrogation“ mit Lack-Logo
    // -> [1], [2] Lack-Logo als Kuerzel, [3] anderer Hersteller als das
    // Schiff, [4]; „NN-13 Cannon“ umbenannt -> [4] Zeuge fehlt (Zombie);
    // eine Ausfuehrung von ADP-mk4 Core Justified mit „PH “ -> [1] CDS
    // unter 2 Namen, [2] Vorsatz „PH “. Gruen: 6.592 Items mit Hersteller,
    // 111 Namen, 110 Kuerzel, 162 Ausfuehrungen, 966 Lackierungen per Schiff,
    // 8 ohne Hersteller.
    // Nachtrag cubic-Review #509 (03.12.2026): [2] meldet auch eine
    // Ausfuehrung mit Kuerzel ohne Namen, [3] prueft Lackierungen fuer Schiffe
    // verschiedener Hersteller, statt sie zu ueberspringen. VORGEFUEHRT ROT in
    // einer Kopie von dist/assets: Ausfuehrung S1 von ADP-mk4 Core Justified
    // ohne Namen -> [2] „Kuerzel CDS ohne Namen“; Avenger Copernicus Livery
    // zusaetzlich einem Anvil-Schiff zugeordnet und als Drake -> [3] „Schiffe
    // von Aegis Dynamics / Anvil Aerospace“; exit 1. Gegenprobe: Avenger
    // Ironweave Livery ebenso Aegis und Anvil zugeordnet, Hersteller Anvil
    // -> gruen.
    // Nachtrag CodeRabbit-Review #509 (Folge-PR): [1] zaehlt Ausfuehrungen
    // ohne Kuerzel als „(ohne)“ mit. VORGEFUEHRT ROT in einer Kopie von
    // dist/assets: Kuerzel der Ausfuehrung S1 von ADP-mk4 Core Justified
    // entfernt -> [1] „Clark Defense Systems“ unter 2 Kuerzeln: CDS (557) /
    // (ohne) (1); vorher blieb das gruen. exit 1, Kopie geloescht.
  },
  {
    // Waffenarten (03.12.2026, Krisz: „bei waffen müssten mehr sein … sniper,
    // shotguns, sideearms …“): 493 Handwaffen standen unter „Waffen /
    // Allgemein“, weil das AttachDef nur Small/Medium/Large kennt. Die Art
    // steht im Tag-Baum des Spiels; Regel in scripts/lib/waffen-klasse.mjs,
    // Nachweis je Handwaffe in src/data/waffen-klassen.json (datamine-items).
    // Kein git, kein Netz, kein Kindprozess: committete JSON und dist/.
    id: 'verify:waffenarten',
    npm: 'verify:waffenarten',
    script: 'scripts/verify-waffenarten.mjs',
    rail: 'A',
    checks:
      'der Nachweis src/data/waffen-klassen.json (je Katalog-Eintrag der Vertreter und jeder mitreisende Record) stammt aus demselben Datenlauf wie der Katalog; jeder Handwaffen-Record darin ist Messer, Werkzeug, Wurfgegenstand mit Beleg aus dem Spiel (Granate = Tag Weapon.FPS.Grenade, Leuchtstab = Tag Item.Light.GlowStick bei den Gadgets, Mine = Komponente SSensorMineComponentParams unter Weapons / Mines; ohne Beleg FEHLER) oder hat genau eine Art, und die Regel ergibt aus Tag bzw. Beleg ihre Kategorie (Groesse im AttachDef anders als die der Art: WARNUNG); in assets/ und dist/assets/universal-items.json steht jeder Record des Nachweises mit Waffenart per Record-Id unter genau dieser Kategorie (eine Ausfuehrung mit eigener Kategorie unter dieser), jedes Item unter einer Waffenart ist eine Handwaffe des Nachweises mit Tag (keine Art aus dem Namen), jedes Item unter Granaten oder Minen hat einen Record, dessen Beleg genau dorthin fuehrt, unter der Sammelkategorie „Weapons“ steht kein Item mit Spieldaten (ohne Spieldaten: WARNUNG); die Leiste der Items-Werkbank (dist/items.html, dist/de/items.html) nennt jede belegte Art mit ihrem Namen und der Zahl des Katalogs und keine Sammelkategorie „Weapons“; 16 benannte Zeugen (je Art eine Waffe, ParaMed und ein Leuchtstab bei den Gadgets, eine Granate, eine Mine) und drei Namen ohne Waffen-Record nicht unter Waffen, ein fehlender Zeuge reisst (Zombie-Waechter); die Art aus dem Namen (scripts/lib/waffen-art.mjs, Rangfolge „Ähnliche Items“) weicht von der des Spiels nur in ihren Sonderfaellen ab, sonst WARNUNG; die Seiten der Mine und der Leuchtstaebe (dist/items/<id>.html, dist/de/items/<id>.html) nennen sie in Beschreibung und Einleitung nicht Granate (ausser im eigenen Namen); Klinken fuer Handwaffen im Nachweis, Waffen mit Art, belegte Arten, Wurfgegenstaende mit Beleg und gepruefte Seiten der Wurfgegenstaende',
    // VORGEFUEHRT ROT am 03.12.2026 gegen eine Kopie von dist/items.html,
    // dist/de/items.html und dist/assets (Nachweis per sha256 byte-gleich
    // zurueckgeschrieben). Lauf 1, exit 1, 6 FEHLER: Tag einer A03 auf
    // „…DMR.A03“ -> [1] „ergibt keine Art, Nachweis sagt Weapons / Sniper“;
    // A03 Sniper Rifle als Rifle, Novian Crossbow unter „Weapons“, Shutter
    // Flashbang unter Granaten -> [2] zwei Waffen nicht unter ihrer Art, [3]
    // Item mit Spieldaten unter „Weapons“, [5] drei Zeugen; Leiste nicht neu
    // gebaut -> [4] „weapons-rifle: 81 statt 82“ in beiden Sprachen. Lauf 2,
    // exit 1: Nachweis-Eintrag ohne Tag -> [1] „ohne eindeutige Art — Zweig
    // in WAFFEN_KLASSEN eintragen“ und [3] „Art nie aus dem Namen“; „Vendetta
    // HMG“ umbenannt -> [5] Zeuge fehlt (Zombie). Gruen: 418 Handwaffen, 347
    // mit Art, 12 Arten, je Sprache 12 Leisten-Eintraege.
    // Nachtrag cubic-Review #539: der Nachweis fuehrt auch jeden Record, der
    // mit einem Vertreter reist (guidAliases, Ausfuehrungen; `zu`), [2]
    // vergleicht ihn mit der Kategorie seines Items. VORGEFUEHRT ROT: der
    // mitreisende Record 404c28ae… der BR-2 Shotgun im Nachweis als Rifle
    // (Tag und Kategorie) -> [2] „BR-2 Shotgun (Record 404c28ae…, reist mit
    // 3e4be17d…): Weapons / Shotgun statt Weapons / Rifle“, exit 1; Nachweis
    // per sha256 byte-gleich zurueck. Gruen: 453 Records, 35 mitreisend,
    // 432 verglichen.
    // Nachtrag 04.12.2026 (Krisz: ADO-5 Laser Mine „steht bei granaten?“):
    // das Spiel fuehrt die Mine als Typ „Grenade“ und acht Leuchtstaebe mit
    // SubType „Grenade“; Granate ist nur, was den Tag Weapon.FPS.Grenade
    // traegt. VORGEFUEHRT ROT mit dem neuen Tor gegen den alten Katalog und
    // Nachweis (staging 217b5d48), exit 1: [1] 15 Records ohne Art, [3]
    // 11 Items unter Granaten ohne Beleg (ADO-5, Leuchtstaebe), [5] „ADO-5
    // Laser Mine unter Weapons / Grenades statt Weapons / Mines“ und
    // „Luminalia Light Stick … statt Utility / Gadgets“; gegen ein altes
    // dist/ zusaetzlich [2] 16 Records nicht unter ihrer Art. Gruen: 456
    // Records, 11 Wurfgegenstaende mit Beleg (2 Granaten, 1 Mine, 8 Gadgets).
    // [7] dazu: der Einleitungssatz nannte die Mine „Small Grenade“ und die
    // Leuchtstaebe „Grenade Personal Weapon“ (Spieltyp statt Kategorie).
    // VORGEFUEHRT ROT gegen dist/ vor dem Fix in src/lib/itemSeo.ts, exit 1:
    // [7] „18 Seite(n) … nennen ihn Granate“, u. a. „ADO-5 Laser Mine —
    // Small Grenade in Star Citizen 4.10.3“. Gruen nach dem Neubau: 18 Seiten.
    // Nachtrag cubic-Review #543: [7] findet Records auch in Ausfuehrungen
    // und verlangt Beschreibung UND Einleitung je Seite (vorher trug die
    // doppelte Beschreibung eine fehlende Einleitung). VORGEFUEHRT ROT gegen
    // eine Kopie von dist/ (Einleitung der DE-Seite der ADO-5 umbenannt,
    // Pink QuikFlare als „Grenade Personal Weapon“), exit 1: [7] „Einleitung
    // nicht gefunden“ und „Pink QuikFlare … nennen ihn Granate“.
  },
  {
    // UX-Audit 24.11.2026, Paket D (Item- und Bauplan-Blaetter): Item ->
    // Mission war 0 %, 940 Bauplaene endeten in einer Vermutung, 190
    // Waffenblaetter zeigten zwei Feuerraten. Alle drei Luecken entstehen
    // still (Join bricht im Datenlauf, Block geht im Umbau verloren, altes
    // Bauskript schreibt den Herstellerkopf zurueck).
    // Kein git, kein Netz, kein Kindprozess: dist/ und committete JSON.
    id: 'verify:bezugswege',
    npm: 'verify:bezugswege',
    script: 'scripts/verify-bezugswege.mjs',
    rail: 'A',
    checks:
      'jedes Item-Blatt beider Sprachen zeigt „So bekommst du es" mit mindestens einem Weg oder Hinweis-Link; verlinkt der Block einen Bauplan, dessen Seite Missionen verlinkt, nennt er selbst mindestens eine Mission; jede Bauplan-Seite verlinkt Missionen oder sagt ihre Quelle ehrlich (data-quelle) mit Hinweis-Link auf genau diese Seite, die alte Vermutung „evtl. über Shop oder Reputation" steht nirgends; kein Blatt zeigt Feuerrate oder Magazin als Kennzahl und noch einmal im Beschreibungstext; assets/ und dist/assets/universal-items.json stehen auf dem Stand der Regel in scripts/lib/hersteller-zeilen.mjs und tragen dieselbe Feuerrate und dasselbe Magazin je Item; jedes Fahrzeug-Itemblatt verlinkt sichtbar sein eigenes Schiffsblatt (gleiche Ueberschrift wie src/lib/vehicleItems.ts zuordnet), und sein Abschnitt „Technische Daten“ sagt, dass die Werte dort stehen, und verlinkt dasselbe Schiffsblatt (IA C8); Klinken fuer Item-Blaetter, Item-Blaetter mit Missionslink, Bauplan-Seiten, Fahrzeug-Itemblaetter und Katalog-Items; zweite Stufe: [7] jede Zeile der Missionstabelle eines Bauplans nennt ihren Pool (data-pool), keine Zelle sagt nur „100 %“, und jede Zahl der Spalte (auch jedes Ende einer Spanne) ist die Groesse eines Pools genau dieser Mission, gezaehlt als verschiedene Bauplaene (src/data/missions.json), nicht die Summe der Familie und nicht die Zahl ihrer Bauplan-Seiten, und Zeile fuer Zeile im Tabellenkoerper (jede traegt data-mission, auch ohne Link, und die Mission hat Pool-Daten; geprueft = Zeilen der Tabellen) sagt der sichtbare Text der Zelle („1 von 8“, „1 von 5–8“, „nur dieser“) dieselbe Zahl wie data-pool/data-pool-min, und eine Spanne steigt auf; [8] der Planer-Knopf steht je Bauplan- und Crafting-Kategorieseite hoechstens einmal; [9] kein Seitentitel doppelt unter den Item- und Bauplan-Seiten einer Sprache; gleichnamige Seiten (aus der Ueberschrift ermittelt, nicht aus dem Hinweis) tragen alle den Hinweis data-zwilling und verlinken alle anderen, keine Seite ohne Zwilling traegt ihn; [10] Schiffsteile verlinken ihr Schiff, Decke fuer Item-Blaetter ganz ohne Weg; [11] Bezugsquellen ohne Ø-Preis je Zeile, Preisspalte nur mit Preis, keine Zelle nur mit „—“, Systemfilter genau dann, wenn die Zeilen mehr als ein System (oder „ohne“) nennen; [12] Bauplan-Seiten nennen fuer JEDES Material Abbau und Kauf, jeden fuer sich (als Weg data-mat-weg oder ausdrueckliches „nein“/„unbekannt“ data-mat-ohne; Zerlegen ersetzt keinen der beiden) und schlagen nie vor, das herzustellende Item selbst zu zerlegen; Klinken fuer Pool-Tabellen, Material-Seiten, Schiffsteile und Bezugstabellen; [13] Blueprint-Verzeichnis und Werkbank nennen je Sprache dieselbe Zahl wie die Bauplan-Seiten, gezeigt + ohne Item ergibt den Spielbestand in crafting-db.json, und die ausgelieferte Crafting-Datenbank zeigt Mengen in SCU, nirgends als cSCU; [14] „Ähnliche Items“ einer Handwaffe: gleiche Waffenart (scripts/lib/waffen-art.mjs) vor jeder anderen, erste Karte mit dieser Art, sobald die Kategorie eine zweite Waffe dieser Art kennt, hoechstens drei Ausfuehrungen je Modell, Klinke fuer Handwaffen-Blaetter; [15] jeder Link auf eine Missionsseite in der Missionstabelle eines Bauplans und im Block „So bekommst du es“ traegt denselben Namen wie die Missionsseite (ihr <title> vor „ — “: Titel samt unterscheidendem Zusatz), Klinke fuer die Zahl der Missionslinks; [16] jedes Item-Blatt beider Sprachen traegt den Abschnitt „Technische Daten“ (#technische-daten), und er ist nicht leer: Werte, Angaben (Hersteller, Beschreibung), der Link aufs Schiffsblatt oder ein benannter Hinweis „keine Leistungswerte“ (data-specs-ohne-werte) bzw. „kein Item dieses Namens im Spiel“ (data-specs-nicht-im-spiel) im Wortlaut von src/i18n/itemText.ts, genau wo der Katalog game.ohneWerte bzw. nichtImSpiel setzt (IA C8), Klinke fuer Flugblatt-Seiten mit Flugwerten, Decke fuer Blaetter „nicht im Spiel“; [17] in der Crafting-Werkbank (window.__CRAFT beider Sprachen) fuehrt der Name jedes Materials, das auf den Bauplan-Seiten einen Fundort hat, genau dorthin, wohin „Abbauen“ auf dem Blatt fuehrt (Mining-Seite mit diesem Mineral; eine eigene Materialwege-Liste hat die Werkbank nicht mehr), die Werkbank kennt so viele Rezepte ohne Mission mit Weg zum Item und Wikelo-Bauplaene wie die Seiten, alle Texte, und das ausgelieferte Skript zeichnet Fundort-Link und Quelle (Klinken fuer Materialien mit Fundort und Rezepte ohne Mission mit Weg); Kaufzeilen ohne Systemangabe nur als Selbstauskunft',
    // VORGEFUEHRT ROT am 24.11.2026 gegen den Bau dieser Lieferung, sieben
    // Eingriffe in dist/, je Datei zurueckgespielt und per sha256 geprueft:
    // Block auf /items/karna-rifle.html umbenannt, Missionslinks im Block von
    // /de/items/karna-rifle.html entfernt, die alte Vermutung in
    // /crafting/p4-ar-rifle.html eingesetzt, data-hinweis auf
    // /de/crafting/p4-ar-rifle.html entfernt, „Rate Of Fire: 120 rpm" in die
    // Beschreibung von /de/items/a03-sniper-rifle.html gesetzt, den
    // Schiffslink auf /items/100i.html entfernt und den Katalog vor der Regel
    // nach dist/assets gelegt: 7 FEHLER, je einer pro Eingriff ([5]: 764
    // doppelte Kopfzeilen). Gruen danach: 11.642 Item-Blaetter, 1.372 mit
    // Missionslink (vorher 0), 3.252 Bauplan-Seiten (1.870 mit „Quelle
    // unbekannt"), 1.030 Blaetter mit Kennzahl Feuerrate, 356
    // Fahrzeug-Itemblaetter, 9.518 Katalog-Items.
    // Nach dem Review (CodeRabbit, PR #423) drei Zusicherungen geschaerft und
    // je einmal rot gefahren, zurueckgespielt und per sha256 geprueft: der
    // Hinweis-Link auf /crafting/p4-ar-rifle.html zeigte auf die Karna, der
    // Schiffslink von /items/100i.html auf die 125a, die Karna trug in
    // dist/assets 500 statt 600 Schuss/min: 3 FEHLER, je einer pro Eingriff.
    // Zweite Stufe [7]-[12] (P2, D4-D8 und D10), VORGEFUEHRT ROT am
    // 24.11.2026 gegen den Bau der zweiten Lieferung, je Datei
    // zurueckgespielt und per sha256 geprueft: eine Pool-Zelle auf
    // /crafting/karna-rifle.html zu nacktem „100 %", der Titel von
    // /items/lynx-legs-2.html auf den seines Zwillings /items/lynx-legs.html,
    // data-weg-schiff auf /items/aegis-eclipse-torpedo-rack.html gestrichen,
    // eine Ø-Preis-Spalte in /items/karna-rifle.html, die Materialliste von
    // /crafting/p4-ar-rifle.html entfernt und /de/items/karna-rifle.html als
    // Zerlege-Quelle auf /de/crafting/karna-rifle.html: 6 FEHLER, je einer
    // pro Eingriff; getrennt ein zweiter Planer-Knopf auf
    // /crafting/category/weapons-rifle.html: 1 FEHLER. Gruen danach: 1.382
    // Pool-Tabellen, 0 doppelte Planer-Knoepfe (3.252 Bauplan-, 124
    // Kategorieseiten), 14.894 Titel ohne Doppel (84 Zwillingsseiten), 218
    // Schiffsteile, 278 Blaetter ohne Weg (Decke 290, vor D6 430), 10.994
    // Bezugstabellen (7.072 mit Filter), 3.252 Material-Seiten.
    // [11] „—“-Zellen: eine Loot-Zelle auf /items/karna-rifle.html wieder mit
    // „—“ gefuellt: 1 FEHLER, zurueckgespielt.
    // [13] und [14] (P52, P64), VORGEFUEHRT ROT am 24.11.2026 gegen den Bau
    // vor dieser Aenderung: [13] 6 FEHLER (je Sprache Verzeichnis 1.634 gegen
    // Werkbank 1.626 und „1.626 + 0 ohne Item“ gegen 1.634; „ cSCU“ zweimal
    // in der Crafting-Datenbank und nur 1 Mengenanzeige in SCU), [14] alle
    // 712 Handwaffen-Blaetter (Block ohne data-aehnlich). Gegen den neuen Bau
    // drei Eingriffe, je Datei zurueckgespielt und per sha256 geprueft: die
    // alte Liste auf /items/karna-rifle.html (sieben Devastator-
    // Schrotflinten, kein Gewehr), eine vierte Devastator-Ausfuehrung auf
    // /items/devastator-shotgun.html, die Karna an Stelle 2 von
    // /de/items/arrowhead-sniper-rifle.html: 3 Befunde, je einer pro
    // Eingriff. Gruen danach: je Sprache 1.626 / 1.626 / 1.626 + 8 ohne Item
    // = 1.634, 3 Mengenanzeigen in SCU, 712 Handwaffen-Blaetter.
    // Nach dem Review (CodeRabbit, PR #434) [7] [9] [11] [12] [14] geschaerft.
    // [7] gegen den Bau davor: 3.596 Zeilen zu 83 Missionen mit mehreren Pools
    // nannten mehr Bauplaene als deren groesster Pool („1 von 25“ bei 7 + 5 +
    // 5 + 8). Gegen den neuen Bau vier Eingriffe, je Datei zurueckgespielt und
    // per sha256 geprueft: Zwillingshinweis auf /items/lynx-legs.html
    // entfernt, Wege des zweiten Materials auf /crafting/p4-ar-rifle.html
    // geleert, data-item der ersten Karte auf /items/karna-rifle.html
    // gestrichen, Systemfilter auf /de/items/coda-pistol.html entfernt: 4
    // FEHLER, je einer pro Eingriff. Gruen danach: 84 gleichnamige Seiten mit
    // Hinweis, 3.596 Pool-Zeilen unter ihrem groessten Pool.
    // Zweite Review-Runde (CodeRabbit, PR #434): [7] prueft jede Zeile mit
    // Pool-Daten gegen die Poolgroessen ihrer Mission (verschiedene
    // Bauplaene). Gegen den Bau davor rot: 114 Zeilen, etwa
    // /crafting/bendix.html (critical-fleet-refuel: 7, Pools 8; ein Pool, der
    // Seitenindex kannte nur 7) und /crafting/bellator-jacket.html
    // (bounty-assignment-hrt: 12, Pools 11/4; ein Bauplan doppelt im Pool).
    // [12] prueft Abbau und Kauf getrennt (data-mat-weg / data-mat-ohne):
    // auf /crafting/p4-ar-rifle.html nur den Abbau-Link von Aluminum
    // entfernt -> „(Aluminum: abbauen)“, 1 FEHLER; zurueckgespielt, sha256
    // fbf1645d… wie vorher. Gruen danach: 7.580 Pool-Zeilen (3.596 zu
    // Missionen mit mehreren Pools), 3.252 Bauplan-Seiten mit Zutaten.
    // Dritte Runde: [7] vergleicht den sichtbaren Zelltext mit den
    // Attributen. Auf /crafting/10-series-greatsword-cannon.html nur den Text
    // der ersten Zelle von „1 of 5–8“ auf „1 of 999“ gesetzt -> „1 Pool-
    // Zelle(n) zeigen eine andere Zahl als ihre Attribute“, exit 1;
    // zurueckgespielt, sha256 4663841b… wie vorher, 7.580 Zellen gruen.
    // Vierte Runde: [7] geht Zeile fuer Zeile (data-mission an jeder Zeile),
    // nicht mehr ueber Missionslinks. Gegen den Bau davor rot: „7580
    // Zeile(n) ohne data-mission“. Gegen den neuen Bau auf
    // /crafting/10-series-greatsword-cannon.html zwei Zeilen auf „1 of 999“
    // gesetzt, die erste mit #details am Link, die zweite ohne Link -> 2
    // Befunde, exit 1; zurueckgespielt, sha256 21af0c07… wie vorher, 7.580
    // von 7.580 Zeilen gruen.
    // Fuenfte Runde: Mission ohne Pool-Daten und absteigende Spanne sind
    // Befunde, Zeilen kommen aus dem Tabellenkoerper. Im Vorschau-Bau auf
    // derselben Seite data-mission der ersten Zeile auf „unbekannte-mission“
    // und die zweite auf data-pool 5 / data-pool-min 8 („1 of 8–5“) gesetzt
    // -> 2 Befunde + Zaehlschutz 7.579 von 7.580, exit 1; zurueckgespielt,
    // sha256 99256da3… wie vorher, gruen.
    // [15] Missionsnamen (Folge zu Paket F1), VORGEFUEHRT ROT am 24.11.2026
    // gegen den neuen Bau, zwei Eingriffe: auf
    // /de/crafting/10-series-greatsword-cannon.html „Wanted (Region A,
    // Region B +2)“ auf den alten Namen „Wanted“ gekuerzt, auf
    // /items/karna-rifle.html den Missionslink im Block umbenannt -> 2
    // Befunde, exit 1; zurueckgespielt, sha256 681208f3… und 11264d88… wie
    // vorher, gruen: 10.816 Missionslinks auf 648 Missionsseiten.
    // Nach dem Review (CodeRabbit, PR #451) liest [15] jeden Anker und dann
    // sein href, gleich in welcher Reihenfolge die Attribute stehen. Gegenprobe
    // auf derselben DE-Seite: der Wanted-Link als <a class="x"
    // href="…/wanted.html#details">Wanted</a> -> die alte Fassung zaehlte
    // 10.815 Links und blieb gruen, die neue 10.816 und 1 Befund, exit 1;
    // zurueckgespielt, sha256 540410d8… wie vorher, gruen.
    // Zweite Runde (PR #451): Anker werden mit Anfuehrungszeichen gelesen
    // („>“ in einem Attributwert beendet den Anker nicht mehr), href auch in
    // einfachen Anfuehrungszeichen und mit Abstand um „=“. Gegenprobe im
    // Live-Bau: Wanted-Link auf /de/crafting/10-series-greatsword-cannon.html
    // als <a href = '…/wanted.html'>Wanted</a>, Missionslink auf
    // /items/karna-rifle.html mit title="Pool &gt; 1 > 0" vor href und
    // falschem Namen -> die vorige Fassung zaehlte 10.814 Links und blieb
    // gruen, die neue 10.816 und 2 Befunde, exit 1; zurueckgespielt, sha256
    // 81b68ac8… und d796c592… wie vorher, gruen.
    // Dritte Runde (PR #451): das Ziel ist das echte href-Attribut, gelesen
    // wie im HTML-Tokenizer (Werte in Anfuehrungszeichen am Stueck, erstes
    // gleichnamiges gilt), nicht ein „href=“ im Wert eines anderen Attributs.
    // Gegenprobe im Vorschau-Bau: Wanted-Link als <a title='
    // href="/de/missionen/kill-order.html"' href="/de/missionen/wanted.html">
    // Kill Order</a>, dazu der karna-Link aus Runde 2 -> die vorige Fassung
    // fand nur den karna-Link (1 Befund), die neue beide (2 Befunde), exit 1;
    // zurueckgespielt, sha256 540410d8… und 6e531ce0… wie vorher, gruen.
    // [6] Abschnitt „Technische Daten“ der Fahrzeug-Items (IA C8),
    // VORGEFUEHRT ROT am 24.11.2026: gegen den Bau davor alle 356
    // Fahrzeug-Itemblaetter (Abschnitt fehlte), exit 1. Gegen den neuen
    // Live-Bau zwei Eingriffe, je einzeln: auf /items/100i.html den Link auf
    // /schiffe/orig-125a.html umgebogen -> „/items/100i.html ->
    // /schiffe/orig-125a.html statt /schiffe/orig-100i.html“, auf
    // /de/items/135c.html den Hinweis samt Link entfernt -> 1 Befund; je exit
    // 1, zurueckgespielt, sha256 0545dda3… und a75be5f2… wie vorher, gruen:
    // 356 von 356.
    // Nach dem Review (CodeRabbit, PR #465) liest [6] das Ziel aus einem
    // echten <a> (attribute() wie [15]) und prueft den Hinweis im Wortlaut
    // von src/i18n/itemText.ts. Gegenprobe im Vorschau-Bau: auf
    // /items/100i.html den Link zu <span href=… data-specs-schiff> gemacht,
    // auf /de/items/135c.html nur den Satz entfernt -> die vorige Fassung
    // blieb gruen (Ist: 0), die neue 2 Befunde, exit 1; zurueckgespielt,
    // sha256 e0dde24c… und 9b96f8bd… wie vorher, gruen.
    // [16] Technische Daten auf jedem Item-Blatt (IA C8, Rest), VORGEFUEHRT
    // ROT am 26.11.2026 gegen den Live-Bau vor dem Datenlauf (232 Blaetter
    // ohne Abschnitt = Decke), fuenf Eingriffe auf einmal: den Abschnitt von
    // /items/karna-rifle.html umbenannt, den von /de/items/karna-rifle.html
    // bis auf die Ueberschrift geleert, auf /items/a03-sniper-rifle.html den
    // Hinweis „nicht im Spiel“ eingesetzt, auf /de/items/container.html den
    // Hinweis „keine Leistungswerte“ umformuliert und im Katalog TruBarrier
    // Cinnabar zum Flugcontroller gemacht -> 4 FEHLER: 233 ohne Abschnitt
    // (Decke 232), 1 leerer Abschnitt, 2 Hinweise passen nicht zu Katalog
    // oder Wortlaut, 2 Flugblatt-Seiten ohne Flugwerte; exit 1. Zurueckgespielt,
    // sha256 402df490…, fa5a4322…, 2bbacbed…, 4e4b7a06… und 5ffc5a25… wie vorher, gruen.
    // Nachgeschaerft nach Review #476 (Angaben nach Inhalt statt Klasse,
    // Hinweis „keine Werte-Übersicht“ auch ohne Katalog-Marke, Flugblatt nur
    // mit allen sechs Flugwerten), VORGEFUEHRT ROT am 26.11.2026 gegen den
    // Vorschau-Bau mit Daten: auf /items/2949-intergalactic-aerospace-expo-hat.html
    // Chips und Beschreibung geleert, auf /items/2954-luck-s-favor-tankard.html
    // den Hinweis eingesetzt, auf /items/arrow-phb-flight-blade.html die Zeile
    // „Yaw“ entfernt -> 4 FEHLER: 1 leerer Abschnitt, 1 Hinweis ohne
    // Katalog-Marke, 127 Flugblatt-Seiten (Klinke 128), 1 Flugblatt ohne
    // Flugwerte („fehlt: Yaw“); exit 1. Zurueckgespielt, sha256 394dc47c…,
    // 6913d11d… und 9a979faf… wie vorher, gruen.
    // [17] Crafting-Werkbank wie das Bauplan-Blatt (Krisz 27.11.2026 im
    // Bericht „Datenblätter und Werkbänke“), VORGEFUEHRT ROT am 27.11.2026
    // gegen den Vorschau-Bau: in /topics/crafting.html „Iron“ in
    // window.__CRAFT.wege.mat umbenannt, Titanium auf „nicht kaufbar“,
    // Riccite von „nie zurueck“ auf null, den ersten Eintrag von wege.ohne
    // gestrichen, in dist/assets/crafting-app.js data-mat-zerlegen ersetzt
    // -> 5 FEHLER, je einer pro Eingriff (Iron fehlt, Titanium Blatt ja /
    // Werkbank nein, Riccite Blatt nie / Werkbank null, 845 statt 846
    // Rezepte ohne Mission mit Weg, Skript zeichnet data-mat-zerlegen
    // nicht); exit 1. Zurueckgespielt, beide Dateien per sha256 wie vorher,
    // gruen: 36 Materialien je Sprache, 846 Rezepte ohne Mission mit Weg
    // (Klinke 820), 1 Wikelo-Bauplan.
    // [17] umgestellt am 27.11.2026 (Krisz: „einfach auf den Namen der
    // Material [klicken] und man kommt bei der Mining Seite raus“): die
    // Werkbank hat keine Materialwege-Liste mehr, das Tor prueft statt Kaufen
    // und Zerlegen, dass der Materialname zum selben Fundort fuehrt wie
    // „Abbauen“ auf dem Blatt. VORGEFUEHRT ROT am 27.11.2026 gegen den
    // Live-Bau: in /topics/crafting.html window.__CRAFT.mine „Iron“ auf das
    // Mineral Copper gesetzt, in /de/topics/crafting.html „Gold“ aus
    // mine.names gestrichen, in dist/assets/crafting-app.js „cdb-mine“
    // ersetzt, auf /crafting/10-series-greatsword-cannon.html den Fundort von
    // Titanium auf Tin gesetzt -> 4 FEHLER, je einer pro Eingriff (Skript
    // zeichnet cdb-mine nicht, Blaetter uneins bei Titanium, Iron fuehrt
    // woanders hin, Gold ohne Fundort-Link); exit 1. Zurueckgespielt, alle
    // vier Dateien per sha256 wie vorher (8980bf21, 0d754afb, 8aac8a14,
    // cddb8433), gruen: 36 Materialien mit Fundort (Klinke 34), Name als
    // Fundort-Link 36 von 36 je Sprache.
  },
  {
    // Direkt nach verify:datastand — dasselbe Thema, die andere Seite der
    // Kette: verify:datastand haelt die Datendateien gegeneinander, dieses Tor
    // haelt die GEBAUTEN SEITEN gegen ihre Datendatei (Grundsatz 7). Anlass:
    // am 03.11.2026 war verify:datastand gruen (alles 4.10.2), waehrend die
    // Mining-Datenbank "Star Citizen 4.9" hiess, der Item Finder "Patch 4.9"
    // zeigte und Wikelo "Star Citizen 4.1" — von Hand geschriebene Literale,
    // die kein Datenlauf mithebt. Kein git, kein Netz, kein Kindprozess: nur
    // dist/ und committete JSON.
    id: 'verify:patch-angaben',
    npm: 'verify:patch-angaben',
    script: 'scripts/verify-patch-angaben.mjs',
    rail: 'A',
    checks:
      'jede Stand-Angabe ("Star Citizen X", "Patch X", "Spielversion X") in Titel, Beschreibung, Vorschau-Tags, JSON-LD und Text der Datenseiten (Items, Crafting, Mining, Missionen, Schiffe, Refinery, Wikelo) passt zur Kennung ihrer Datendatei, jede Schiffsseite zeigt die Spielversion ihres Datensatzes, und jeder Fahrzeug-Stempel passt zum Katalogkopf; jede Datenseite (Items-Seite, Item-Datenblaetter, Blueprints, Crafting-Werkzeug, Missionen, Schiffe, Refinery, Mining, Fracturing) traegt genau einen Datenstand-Baustein und keine alte Fusszeile „Daten-Stand" am Ende ihres Inhalts, dessen Zeilen nach Quelle, Art, Wert, Wertegruppe, Quellname und Link, wortgleichem Text und Etikett „älterer Stand" zur Datendatei passen (Pflichtzeilen, bedingte Zeilen genau dort, wo die Seite die Werte zeigt: Kaufpreise von UEX, Kaufpreise aus dem eigenen Shop-Schnappschuss, Fundorte, FleetYards-Teile, 3D-Hülle; jedes Item-Datenblatt markiert so viele Bezugszeilen als Shop-Schnappschuss und so viele als bestaetigten Fundort, wie der Katalog fuehrt, und jedes Item mit Fundort-Profil hat ein Datenblatt; mining-model.json und mining-db.json auf derselben Fassung; keine fremden oder doppelten Zeilen, kein ISO-Datum im Text; Alter der Fremdquellen nur genannt), und auf Item-, Blueprint-, Missions- und Schiffsseiten genau ein Link „Falschen Wert melden" im Baustein auf das Formular ihrer Sprache mit dem eigenen Pfad, auf allen anderen Datenseiten keiner; und [7] die Schiffstabelle im Patch-Dossier: jede Zeile mit eigener Schiffsseite zeigt Crew, Fracht und Pledge-Preis ihres Datensatzes in vehicles.json (formatiert wie die Schiffsseite), Zeilen ohne eigene Seite zeigen keine Werte, und die Quellenzeile darunter nennt genau die Spielversion der gezeigten Datensaetze und den Wiki-Schnappschuss (je mit Art, Wert, Text und Link) (nur wo Pledge-Preis oder Hoechstcrew dastehen), nie FleetYards; Ausnahmen benannt mit Zombie-Waechter, Klinken je Familie, je Seitengruppe, fuer Melde-Links und fuer das Dossier',
    // VORGEFUEHRT ROT am 04.11.2026 gegen den ausgelieferten Stand 4f4f4ddd
    // (Live-Bau): 35 FEHLER — Mining-Titel/Beschreibung/Vorschau "4.9" und
    // JSON-LD "4.8.0" (DE+EN), Item Finder "Patch 4.9" (DE+EN), Wikelo-Titel
    // "4.1" und JSON-LD "4.1.0", Crafting-JSON-LD "4.7.0", acht ATLS-
    // Schiffsseiten ohne Spielversion. SCHARF seit derselben Lieferung, die
    // die Seiten korrigiert hat (Angaben aus der Kennung, patchFromKennung in
    // src/lib/patchPages.ts). Gegenprobe danach: Item-Kennung in
    // assets/universal-items.json auf 4.11.0 gehoben, ohne neu zu bauen — rot,
    // genau der Fall "Datenlauf hebt die Datei, die Seite bleibt".
    // [6] Datenstand-Baustein (Neuzugang 06.11.2026), VORGEFUEHRT ROT gegen
    // den Live-Bau der Baustein-Aenderung, je ein Eingriff in dist/:
    // Baustein auf einer Item-Seite entfernt -> "kein Datenstand-Baustein";
    // UEX-Datum im Text auf 12. Oktober -> "zeigt ..., Soll enthaelt as of
    // October 11, 2026"; Spielversion einer Schiffsseite auf 4.10.1 ->
    // "nennt 4.10.1, Stempel ... steht auf 4.10.2" + Textbefund; Etikett am
    // Wiki-Schnappschuss gestrichen -> "das Etikett älterer Stand fehlt";
    // Etikett an die Spielwerte-Zeile gesetzt -> "traegt älterer Stand ohne
    // Tatsache"; Pflichtzeile items gestrichen -> "Pflichtzeile fehlt";
    // ISO-Datum in den Text -> "ISO-Datum 2026-10-11 im sichtbaren
    // Datenstand"; Bild-Zeile doppelt -> "doppelt". Danach wiederhergestellt
    // und gruen.
    // Nachgeschaerft nach dem Review zu #306 (06.11.2026), VORGEFUEHRT ROT
    // gegen den Live-Bau der Korrektur: Absatz nach dem Baustein -> "nach dem
    // Datenstand steht noch Inhalt"; Fundorte-Zeile auf einer Liste mit
    // Loot-Ort gestrichen -> "die Seite zeigt Loot-Fundorte, die Zeile
    // fundorte fehlt"; Fundorte-Zeile auf einer Seite ohne Loot -> "steht im
    // Datenstand, die Seite zeigt diese Werte aber nicht"; Wertegruppe
    // umbenannt -> "heisst Prices:, Soll Purchase prices:"; UEX-Link
    // umgebogen -> "nennt die Quelle ... Soll UEX Corp -> uexcorp.space";
    // UEX-Datum auf 12. Oktober -> "zeigt ..., Soll ... October 11, 2026"
    // (jetzt wortgleich statt enthaelt); Huellen-Zeile auf einer Schiffsseite
    // mit eigenem Modell gestrichen -> "zeigt die eigene 3D-Hülle, die Zeile
    // huelle fehlt"; Lackierungen aus der FleetYards-Zeile gestrichen ->
    // "heisst variants:, Soll Paints, variants:"; Fundorte-Zeile im Item
    // Finder gestrichen -> "Pflichtzeile fehlt". Danach wiederhergestellt und
    // gruen.
    // Bestaetigte Fundorte je Datenblatt (Nachpruefung von #338 durch
    // CodeRabbit, PR #343, 11.11.2026): vorher nur Seiten gezaehlt, und die
    // Kategorielisten fuellten die Zahl auf. VORGEFUEHRT ROT gegen den
    // Live-Bau: auf de/items/gamma-ll-1x-holographic.html eine von 9
    // bestaetigten Zeilen ohne Marke -> „8 Zeile(n) als bestätigter Fundort,
    // der Katalog ... fuehrt 9" (die alte Zaehlung blieb dabei gruen: 6.276
    // Seiten gegen Soll 6.136). Zurueckgespielt, gruen: 3.068 Items, 6.136
    // Datenblaetter, 66.830 Zeilen.
    // Melde-Link im Baustein (C2, 06.11.2026), VORGEFUEHRT ROT gegen den
    // Live-Bau der Melde-Aenderung: Link auf einer Item-Seite entfernt -> "0
    // Links ... (Soll: genau einer auf Detailseiten)"; Link auf eine fremde
    // Seite -> "zeigt auf ..., Soll ..."; Linktext "Report" -> "heisst
    // Report, Soll Report a wrong value"; Link auf items.html -> "auf einer
    // Seite, die keine Detailseite ist". Danach wiederhergestellt und gruen.
    // [7] Patch-Dossier (C1b, Neuzugang 06.11.2026), VORGEFUEHRT ROT gegen
    // den Live-Bau der Dossier-Aenderung, je ein Eingriff in dist/: Fracht
    // einer Zeile 2.200 -> 2.100 SCU -> "Fracht „2.100 SCU", der Datensatz
    // ... sagt „2.200 SCU""; Wert in einer Zeile ohne eigene Schiffsseite ->
    // "hat keine eigene Schiffsseite, zeigt aber Werte"; Quellenzeile
    // entfernt -> "die Quellenzeile darunter fehlt"; Spielversion der
    // Quellenzeile auf 4.10.1 -> "ohne ... 4.10.2" + "nennt ... 4.10.1, die
    // Tabelle zeigt dazu keine Werte"; Wiki-Angabe gestrichen -> "ohne
    // „Pledge-Preis, Höchstcrew ..."; FleetYards in die Zeile -> "nennt
    // FleetYards" + "beginnt ..."; Etikett älterer Stand gestrichen -> "zeigt
    // ..., Soll ... älterer Stand"; Tabelle einer Seite umbenannt -> Klinken
    // 33 < 34, 62 < 64, 54 < 56. Danach wiederhergestellt und gruen.
    // Nach dem Review von #308 prueft [7] auch data-stand-art (Spielversion
    // "spiel", Wiki "schnappschuss"), VORGEFUEHRT ROT: Art der Spielversion
    // auf "wert" -> "hat data-stand-art "wert", Soll "spiel""; Art der
    // Wiki-Angabe entfernt -> "hat data-stand-art null, Soll
    // "schnappschuss"". Danach wiederhergestellt und gruen.
    // Reste aus C1 (06.11.2026): Shop-Schnappschuss als eigene Zeile, Crafting-
    // Werkzeug und Fracturing mit Baustein. VORGEFUEHRT ROT gegen den Live-Bau
    // der Aenderung, je ein Eingriff: Schnappschuss-Zeilen eines Datenblatts
    // als uex-items markiert -> "0 Bezugszeile(n) als Shop-Schnappschuss
    // markiert, der Katalog ... fuehrt 1" + "steht im Datenstand, die Seite
    // zeigt diese Werte aber nicht" + "Zeile uex-items fehlt"; Marke am Preis
    // entfernt -> "die Seite zeigt Kaufpreise, die Zeile uex-items fehlt";
    // Schnappschuss-Zeile auf einer Kategorieliste und im Finder gestrichen ->
    // "zeigt Kaufpreise aus dem eigenen Shop-Schnappschuss, die Zeile fehlt";
    // Text der Zeile geaendert -> "zeigt ..., Soll ..."; alte Fusszeile in
    // fracturing.html -> "Fusszeile Daten-Stand neben dem Datenstand";
    // Baustein auf topics/crafting.html entfernt -> "kein Datenstand-
    // Baustein"; Ausbeute-Zeile in de/fracturing.html -> "gehoert nicht auf
    // Fracturing"; de/fracturing.html umbenannt -> "nur 1 Seiten ..., Klinke
    // 2"; mining-model.json auf 4.10.1 -> "steht auf 4.10.1, mining-db.json
    // auf 4.10.2". Danach wiederhergestellt und gruen.
    // Gruppe „Items-Seite" (26.11.2026, statt „Item-Finder": /items.html ist
    // die Items-Werkbank) VORGEFUEHRT ROT am Vorschau-Bau desselben Abends:
    // Zeile fundorte aus dem Datenstand von dist/de/items.html entfernt ->
    // "[6] de/items.html: Pflichtzeile „fundorte" fehlt im Datenstand".
    // Danach per Sicherung wiederhergestellt (sha256 gleich) und gruen.
  },

  {
    // Neuzugang 04.11.2026 — direkt nach den Patch-Angaben: dieselbe Frage
    // ("stimmt, was die Seite sagt?"), andere Achse (Sprache statt Stand).
    // Anlass: alle 231 deutschen Schiffsseiten zeigten Leistungsprofil,
    // Quantum, Versicherung und Kaufpreise englisch und im englischen
    // Zahlformat, 284 deutsche Seiten insgesamt englische Oberflaechentexte;
    // verify:sync vergleicht nur die Geruestform, audit:site nur <html lang>.
    // Kein git, kein Netz. Liest dist/, src/ und die i18n-Kataloge; die
    // Kataloge buendelt esbuild (wie bei verify:crafting und verify:ausgabe),
    // das ist der einzige Kindprozess (esbuilds eigener Dienst, kein
    // node:child_process im Skript) und schreibt einen Temp-Ordner, der danach
    // geloescht wird.
    id: 'verify:sprache',
    npm: 'verify:sprache',
    script: 'scripts/verify-sprache.mjs',
    rail: 'A',
    checks:
      'jede gebaute Seite spricht ihre Sprache: kein mehrwortiger Katalogtext der anderen Sprache, Zahlen im eigenen Format (eindeutige Formen), Datum und Dezimalzahl (als ganze Stelle oder mit Einheit mitten im Text) im eigenen Format, kein Katalogschluessel als Text, kein interner Bezeichner aus den Spieldaten im sichtbaren Text (offene Stellen als benannte Ausnahmen mit Zombie-Waechter), kein "The The" aus einer Satzvorlage, kein deutsches Funktionswort, kein Wort mit Umlaut und kein deutsches Bedien-/Zeitwort auf EN-Seiten (fester Text im Markup, den kein Katalog kennt; Eigennamen als benannte Ausnahme), kein englischer Wertname des Craftings auf DE-Seiten (Katalog WERTE aus src/i18n/craftingWerte.ts), kein Absatz (p, li, td, dd) in der anderen Sprache ohne passendes lang-Attribut (Spieltext gekennzeichnet, eigener Text uebersetzt, docs/sprachregel.md; offene Stellen als benannte Ausnahmen mit Zombie-Waechter), die Ueberschrift eines Itemblatts auf /de/items/<id>.html zeichengleich mit /items/<id>.html (Eigenname englisch wie im Spiel, Klinke fuer die Namenspaare), und in src/ keine stille Standardsprache (lang = \'en\' / = DEFAULT_LOCALE; assertLocale statt Vorgabe); deutsches Katalog-Einzelwort auf EN-Seiten und ein Anteil englischen Spieltexts auf DE-Seiten ueber der Decke als WARNUNG; Klinken fuer Seiten, Textstellen, Katalogtexte, Quelldateien und Absaetze',
    // VORGEFUEHRT ROT am 04.11.2026 gegen den Live-Bau von origin/staging
    // d76478f2: 3.027 Befunde — 2.202 Katalogtexte der anderen Sprache
    // (deutsche Kategorielisten "Promotional item — not obtainable in-game",
    // deutsche Schiffsseiten "Claim time", "Quantum speed" …), 805 englische
    // Zahlen auf deutschen Schiffsseiten ("1,508,220 aUEC"), 4 "The The",
    // 16 stille Standardsprachen in src/. Gruen nach der Korrektur derselben
    // Lieferung. Regel 4 (Rohschluessel) vorgefuehrt am gruenen Bau mit
    // zwei eingesetzten Textknoten "ship.sheet.title" (/de/schiffe/…) und
    // "breadcrumbItems" (/item-finder.html): 2 FEHLER, beide Formen
    // (Punkt-Schluessel und camelCase-Katalogschluessel). Den Weg dorthin
    // versperrt seit derselben Lieferung der Bau selbst: t()/itemT() brechen
    // bei unbekanntem Schluessel ab (tests/e2e/i18n-strikt.test.js, gegen
    // den alten Rueckfall rot: "Missing expected exception").
    // Regel 7 (deutsches Funktionswort auf EN-Seite) kam in derselben
    // Lieferung dazu, rot am eigenen Zwischenbau: 1 FEHLER, „0 Items
    // gefunden" als Startwert des Zerlege-Rechners auf /topics/crafting.html
    // — ueber 8.880 EN-Seiten der einzige Fund.
    // Gegenprobe gegen den Stand vor PR #289 (4f4f4ddd, Live-Bau): 3.033
    // FEHLER, dieselben Klassen plus 5 deutsche Zweitnamen auf EN-Item-
    // Seiten ohne lang-Attribut (seitdem lang="de" am Zweitnamen).
    // Regeln 8-10 (Datum, Dezimalzahl, deutsches Wort auf EN) kamen am
    // 04.11.2026 mit der Inhaltsvalidierung der Werkzeuge dazu. VORGEFUEHRT
    // ROT gegen den Live-Bau von origin/staging 286f28c6: 460 FEHLER — 34
    // Daten ("9. Oktober 2026" in der Zeitleiste von 31 EN-Schiffsseiten,
    // "28. Jan – 28. Feb 2025" und "16.09.2026 bis 4.10.2" als Event-
    // Zeitraum der EN-Patch-Seiten), 394 Dezimalzahlen auf DE-Seiten ("0.01
    // SCU" Item-Volumen, "8.75 m" in der Schiffsliste, "0.2 s" auf 4.10.2),
    // 32 deutsche Woerter auf EN ("Stabilität & Save Stanton II", "saisonal",
    // "Ressource suchen..."). Gruen nach der Korrektur derselben Lieferung;
    // die eine Ausnahme (Schlossstraße, Anbieteranschrift) ist in Gebrauch.
    // Positiv- und Gegenbeispiele je Ausdruck: tests/e2e/textregeln.test.js.
    // Luecken aus der Staging-Abnahme am selben Abend: Regel 9 sah nur die
    // ganze Stelle, Regel 11 (interner Bezeichner) gab es nicht. Erweitert
    // VORGEFUEHRT ROT gegen den Vorschau-Bau von 0db33536: 1.275 FEHLER
    // Dezimalzahl — 691 auf /de/schiffe ("L 20 m · B 15 m · H 6.5 m",
    // "Grundriss 6.5 m lang", "Agilität: 97.0 °/s Ø" im aria-label), 584
    // englische Spieltexte auf DE-Itemseiten ohne lang="en" ("Carrying
    // Capacity: 8.0 µSCU"). Regel 11 im selben Lauf: 9.154 Stellen in genau
    // den drei benannten offenen Klassen (Angebote-Spalte "Eintrag" 7.512,
    // Orte als Code 1.624, Platzhalter-Bauteile 18), sonst keine.
    // Regel 12 und der Katalog WERTE kamen am 24.11.2026 mit der Sprachregel
    // (UX-Audit Paket C, docs/sprachregel.md). VORGEFUEHRT ROT gegen den
    // Vorschau-Bau von origin/staging 6e984ac8 mit der Sprachweiche (6cb3efc0):
    // 7.976 Befunde — 4.785 englische Wertnamen auf den DE-Bauplanseiten
    // ("Max Temp", "Damage Mitigation", "Recoil Smoothness"), 3.191
    // englische Absaetze ohne lang="en" auf DE-Seiten (1.108 Missionsseiten,
    // 1.034 Missionskarten, 952 Fundhinweise der Itemblaetter, 97
    // Schiffsbeschreibungen). Gruen nach der Korrektur derselben Lieferung;
    // die eine Ausnahme (Microid Battle Suit, Beschreibung als Name) ist in
    // Gebrauch. Auf den EN-Seiten kein deutscher Absatz.
    // Regel 13 (Itemblatt traegt auf DE dieselbe Ueberschrift wie auf EN, den
    // englischen Namen aus dem Client) kam am 24.11.2026 mit Paket C4.
    // VORGEFUEHRT ROT gegen den Vorschau-Bau von ead9ecfb: 2.571 von 5.821
    // DE-Itemblaettern mit deutschem Namen ("10er-Serie-Greatsword-Kanone"
    // statt "10-Series Greatsword Cannon", "Origin Jumpworks 300i:
    // Schiffspanzerung" statt "300i Ship Armor"). Gruen nach der Korrektur.
    // Ein Blatt ohne h1 zaehlt nicht als Paar und ist FEHLER (Review PR
    // #448): rot gegen den Vorschau-Bau von 6e984ac8 mit drei entfernten Ueberschriften
    // (100i in beiden Sprachen, 125a nur DE): 5.819 statt 5.821 Paare und
    // "/de/items/100i.html: Itemblatt ohne Ueberschrift (h1)".
  },
  {
    // Neuzugang 04.11.2026, gleich danach: dieselben Textregeln, aber fuer
    // den Text, den die Werkzeuge erst im Browser bauen — Teil 1 der Item
    // Finder vollstaendig, Teil 2 (seit der Inhaltsvalidierung am selben
    // Abend) jede Seitenart bedient, mit dem Pruefstand
    // scripts/lib/pruefstand.mjs (linkedom-DOM, Skripte in node:vm). Kein
    // git, kein Netz — fuehrt die ausgelieferten Skripte aus und liest
    // dist/; fuer die Kataloge und die Astro-Module wie verify:sprache
    // esbuild (dessen Dienst ist der einzige Kindprozess, Temp-Ordner wird
    // geloescht). Laufzeit gut 95 s, davon 55 s der Crafting-Rechner;
    // seit der Items-Werkbank (26.11.2026) gut 230 s in der Cloud (Teil 1
    // 62 s, Teil 2 168 s).
    id: 'verify:clienttext',
    npm: 'verify:clienttext',
    script: 'scripts/verify-clienttext.mjs',
    rail: 'A',
    checks:
      'die Items-Seite (Items-Werkbank auf /items.html, seit 26.11.2026 statt des Item Finders) rendert im Pruefstand aus dem ausgelieferten Skript, Katalog und Datenstand jede Kachel, jedes Blatt (mit Crafting-Abschnitt) und jedes Set als Kachel und Blatt beider Sprachen; dazu laedt der Pruefstand je Sprache eine Seite jeder Seitenart (gleiche Skripte, gleiche Inline-Form), fuehrt ihre Skripte aus und bedient Auswahllisten, Regler, Haken, Knoepfe, Reiter, Suchfelder und die Klickziele der Skripte; jeder geschriebene Text und jedes gelesene Attribut ohne Rohtext (NaN, undefined, null neben Zeichen, {Platzhalter} beider Schreibweisen, Vorlagenrest, ungerundete Zahl, "-1" als Wert), ohne Katalogtext oder deutsches Wort der anderen Sprache, mit Zahl, Dezimalzahl und Datum im eigenen Format, ohne Rohschluessel und ohne internen Bezeichner aus den Spieldaten; kein Skript bricht beim Laden oder Bedienen ab; jeder woertliche tr()-Schluessel der Items-Seite und des Crafting-Rechners steht im Katalog beider Sprachen, jeder woertliche oder beim Rendern gefragte w()-Schluessel im Textsatz der Werkbank beider Sprachen, und jeder beim Rendern gefragte (auch zusammengesetzte) tr()-Schluessel steht in beiden oder in keinem; Klinken fuer Items, Blaetter mit Crafting, Sets, Textstellen, Schluessel, Seitenarten, Bedienschritte, geschriebene Texte und je Werkzeug',
    // VORGEFUEHRT ROT am 04.11.2026 mit dem Skript vor dem Schild-Fix
    // (ab3ada96^:assets/item-finder-app.js) gegen den aktuellen Bau: 122
    // "Physical NaN% · Distortion NaN%" (61 Schilde je Sprache) — der Fehler
    // vom 03.11.2026, den bis dahin keine Pruefung sehen konnte. Gegen
    // origin/staging d76478f2 dazu 597 englische Bezugsarten im Tooltip der
    // deutschen Karten. Gruen nach der Korrektur. Gegenprobe gegen den
    // ganzen Stand vor PR #289 (4f4f4ddd, Skript und Bau): 719 FEHLER =
    // 122 NaN + 597 Bezugsarten.
    // Laufzeit-Paritaet (Review 04.11.2026, zusammengesetzte Schluessel wie
    // tr('slot' + k)): rot am gruenen Bau mit "slotTorso" aus dem EN-Katalog
    // von dist/item-finder.html entfernt — 1 FEHLER "tr('slotTorso') beim
    // Rendern gefragt, steht nur im DE-Katalog"; die woertliche Regel 5 sah
    // ihn nicht. Gruen mit dem unveraenderten Bau.
    // Teil 2 VORGEFUEHRT ROT gegen den Live-Bau von origin/staging 286f28c6:
    // 526 FEHLER — 20 Missionstitel mit Spielplatzhaltern im Blueprint-
    // Fenster des Crafting-Rechners ("Wanted: {TargetName}"), 199 deutsche
    // Vorlesetexte auf EN-Seiten ("Bild öffnen: Pyro", "… Trailer
    // abspielen" aus assets/detail.js und assets/a11y.js), 297 Dezimalzahlen
    // im Finder-Modal der DE-Seite ("4.2 SCU"), 10 Abbrueche (Pruefstand
    // ohne document.currentScript und form.reset, ein versteckter Knopf
    // geklickt — im Pruefstand behoben). Gruen nach der Korrektur.
    // Rohtext-Erweiterung, Abbruch und Werkzeug-Klinke rot am gruenen Bau
    // mit einer Hardlink-Kopie von dist/, darin eingesetzt: Qualitaetsrechner
    // ohne Rundung, mit 1e21 und mit '${k}' in einfachen Anfuehrungszeichen,
    // Trefferzahl ohne .replace('{count}'), und mining-workbench.js wirft
    // beim Start: 20 FEHLER — "110.00000000000001", "1e+23", "${",
    // "{count} kompatible Items gefunden", "-82.5" (Dezimalpunkt auf DE),
    // 2 Abbrueche, /topics/mining.html 3 und /de/topics/mining.html 8 Texte
    // unter der Klinke 1.000, Summe 9.464 unter 10.500. Pruefstand-Zusagen:
    // tests/e2e/pruefstand.test.js.
    // Vorschau-Bau (STAGING=1) am selben Tag: 4 Abbrueche auf den Hangar-
    // Seiten (Import "/assets/hangar-overview.js?v=…", top-level await mit
    // import(root.dataset.lib) in hangar-loadout.js), danach 6 mit <dialog>
    // ohne showModal/close — Luecken des Pruefstands, dort behoben; gruen
    // mit unveraendertem Bau.
    // Dezimalzahl mitten im Text und interner Bezeichner (Luecken aus der
    // Staging-Abnahme, Regeln aus scripts/lib/textregeln.mjs) VORGEFUEHRT
    // ROT gegen den Live-Bau desselben Abends: 726 FEHLER — 100 Stellen von
    // 25 Lackierungen mit dem Logo-Schluessel als Hersteller im Finder
    // ("Paint_Defender_Silver_Red_Logo"), 605 englische Spieltexte im
    // DE-Modal ohne lang="en" ("Carrying Capacity: 8.0 µSCU"), 21
    // "Kreuzungsfaktor 0.810 · 35.9° von radial" auf /de/precision-jump.html.
    // Gruen nach der Korrektur derselben Lieferung.
    // Woertliche Schluessel des Crafting-Rechners (Regel 5 auch fuer
    // assets/crafting-app.js gegen window.__CRAFT.t) VORGEFUEHRT ROT am
    // 11.11.2026 gegen den Bau von a57d76df: 4 FEHLER — tr('category') und
    // tr('calcLocation') in keinem der beiden Kataloge; die Ergebniskarten
    // des Zerlege-Rechners zeigten auf der englischen Seite "Kategorie: … ·
    // Kaufort: …", auch live. Teil 2 sah es nicht: die Karten entstehen erst
    // mit angekreuztem Material und geladener Rezept-DB, und keines der
    // Woerter traegt einen Umlaut. Gruen mit beiden Schluesseln im Katalog.
    // Teil 1 an der Items-Werkbank (26.11.2026, der Item Finder ist darin
    // aufgegangen) VORGEFUEHRT ROT am Vorschau-Bau desselben Abends mit
    // --js auf eine Kopie von items-werkbank.js mit w('hCraftX') und
    // tr('craftTimeX', …): 4 FEHLER, je Sprache "tr('craftTimeX') steht
    // nicht im ausgelieferten Katalog" und "w('hCraftX') steht nicht im
    // Textsatz der Werkbank". Gruen mit dem ausgelieferten Skript. Zwei
    // Pruefstand-Luecken beim Umzug behoben: der IntersectionObserver-Ersatz
    // meldete eine neu beobachtete Nachlade-Marke endlos sichtbar (jetzt
    // hoechstens 4 Mal, tests/e2e/pruefstand.test.js, rot mit unbegrenzter
    // Zahl: "Schub 2000"), und ohne Ernte je Blatt hielt Teil 1 alle
    // ersetzten Blaetter fest (3,7 GB, Teil 2 kam danach nicht voran).
  },
  {
    // Neuzugang 24.11.2026 (UX-Audit Paket F1, Missionen lesbar machen).
    // Kein env-Feld: liest nur dist/.
    // VORGEFUEHRT ROT am 24.11.2026 zweimal: (a) gegen den Bau vor F1
    // (staging-Stand des Tages): [1] „Marke als Pille im Titel" auf den
    // Vorlagen-Titeln („Active Bounty: Target (ERT)" u. a.), [3] und [4]
    // je Sprache 260 Seiten bzw. Karten mit gleichem Namen (Klinke 8);
    // (b) gegen den neuen Bau mit von Hand eingesetztem „{TargetName}" in
    // einer Ueberschrift: [1] FEHLER 1. Gruen mit 8 Doppeln je Sprache —
    // vier Paare ohne sichtbaren Unterschied in den Daten.
    // [4] seit dem Review von #428 ueber die Kartenlinks: vorgefuehrt rot
    // mit einer umgebogenen Karte (A Challenging Task -> Salvage
    // Contractor): FEHLER 3 (Name passt nicht, ein Blatt ohne, eines mit
    // zwei Karten).
    id: 'verify:missionstitel',
    npm: 'verify:missionstitel',
    script: 'scripts/verify-missionstitel.mjs',
    rail: 'A',
    checks:
      'jede Mission traegt auf ihrem Blatt, im Seitentitel und auf ihrer Karte in der Liste einen lesbaren Namen ohne Marke ({…}, Pille, interner Bezeichner), und hoechstens 8 Seiten je Sprache teilen Namen samt Zusatzzeile mit einer anderen (Sperrklinke); jede Karte verlinkt genau ein Blatt und traegt dessen Namen samt Zusatz, jedes Blatt hat genau eine Karte; Klinke fuer gelesene Blaetter je Sprache',
  },
  {
    // Neuzugang 21.12.2026 (Most Special Wolf): liest dist/ als Text und
    // src/data/missions.json. Kein env-Feld: kein git, kein Netz, kein
    // Kindprozess.
    // VORGEFUEHRT ROT am 21.12.2026 gegen den Live-Bau dieser Lieferung,
    // sechs Eingriffe, je Datei zurueckgelegt und per sha256 geprueft:
    // #lohn-items auf /missionen/most-special-wolf umbenannt, Karte
    // Missionsbelohnung auf /items/antium-arms-midnight-sun entfernt und
    // „In-game event reward" eingesetzt, data-quelle auf
    // /de/crafting/antium-arms-midnight-sun umgesetzt, Missionslink auf
    // /de/items/antium-core-midnight-sun auf salvage-contractor umgebogen,
    // Tutorial-Lohn auf „not listed" gesetzt, armor-with-vanduul in den
    // Daten ohne Item-Lohn (alter Importer): 20 FEHLER, jeder Eingriff
    // gefangen, dazu die Klinke [4] (77 < 80). Gruen danach.
    // Fall [7] „nur aUEC" seit 22.12.2026 auf black-box-recover (der
    // Tutorial-Fall gehoerte zu einem getrennt gelieferten Lohn-Fix):
    // vorgefuehrt rot, 9.000 -> 8.000 aUEC in beiden Blaettern, 2 FEHLER.
    // Nach Review (PR #557) geschaerft und vorgefuehrt rot: Missionslink mit
    // fremdem Ziel bei richtigem Marker, Lohn-Eintrag mit zweitem Item-Link,
    // Karte ohne eine der zahlenden Missionen — 4 FEHLER, alle gefangen.
    // Rueckweg [7] liest seither den Link IN der Karte: Wolf-Link umgebogen,
    // Wolf-Marker ausserhalb der Karte eingesetzt — 2 FEHLER. Ein Link nur
    // mit data-href statt href gilt nicht als Link: vorgefuehrt rot, 5 FEHLER.
    id: 'verify:missionslohn',
    npm: 'verify:missionslohn',
    script: 'scripts/verify-missionslohn.mjs',
    rail: 'A',
    checks:
      'jede Item-Belohnung einer Mission traegt Record-Referenz, Klasse und Menge (Klinke fuer Missionen mit Item-Lohn), „Most Special Wolf" zahlt auf 4.10.3 genau seine sechs Items und kein aUEC; jedes Missionsblatt beider Sprachen listet im Abschnitt #lohn-items genau die Referenzen der Daten und verlinkt ein Item-Blatt genau dann, wenn die Referenz eins hat (kein Namensraten); jedes Item-Blatt hat die Karte Missionsbelohnung genau dann, wenn eine Mission es auszahlt, und verlinkt nur solche Missionen; kein Item-Blatt sagt „In-game event reward"; Item-Lohn steht nie im Blueprint-Abschnitt, und /crafting/antium-arms-midnight-sun bleibt „Quelle unbekannt"; die Belohnung im Kopf stimmt fuer nur aUEC, nichts genannt, nur Items und Items mit Bauplan; Klinken fuer Missions- und Item-Blaetter',
  },
  {
    // Neuzugang 24.11.2026 (UX-Audit A9, IA-Vorschlag V13), ~12 s: liest
    // dist/ als Text und buendelt src/lib/bereiche.ts mit esbuild (dessen
    // Dienst ist der einzige Kindprozess, wie bei verify:crafting). Kein
    // env-Feld: kein git, kein Netz.
    // VORGEFUEHRT ROT am 24.11.2026 gegen den Live-Bau von staging 01e1b0f9
    // mit von Hand verbogenen Dateien in dist/: Precision-Jump-Links der
    // Startseiten umgebogen, „Refinery“ im Datenblatt-Menue eines Items
    // umbenannt, data-area einer Bereichsleiste geaendert, ein Werkzeug im
    // Suchregister umbenannt, ein Inhaltslink aufs Impressum eingesetzt,
    // id="topbar" einer Seite entfernt: 7 FEHLER (2 Waisen, Zombie-Ausnahme
    // Impressum, Seite ohne Navigation, beide Menues, Bereichsleiste,
    // Suchregister). Zweiter Lauf: robots-noindex auf /refinery.html und die
    // lokale Leiste von /fracturing.html entfernt: 2 FEHLER ([1c] und die
    // fehlende Leiste). Dritter Lauf gegen den Vorschau-Bau: id="topbar" und
    // class="dp-bar" je einer Seite umbenannt (geaendertes Markup): 2 FEHLER
    // (Rahmen-Filter greift nicht, Seiten ohne Navigation). Gruen nach dem
    // Zuruecklegen. Der erste Vorschau-Lauf fand die 462 Hangar-Bucht-Seiten
    // ohne Navigation; sie stehen jetzt als benannte Ausnahme (nur Vorschau).
    // Nach dem CodeRabbit-Review von #463 vorgefuehrt rot: zweite
    // Bereichsleiste in einer Kopfleiste („steht 2-mal da“), Link vor der
    // ersten Menuegruppe („Link ausserhalb der Gruppen“), robots-noindex nur
    // noch im Kommentar ([1c]), Feedback-Zeile ohne href (Befund statt
    // Absturz), dist/build.json ohne staging (abgelehnt); robots mit
    // vertauschten Attributen blieb richtig gruen.
    // Nach der zweiten Runde (Vorschau-Bau): Bereichsleiste aus nav#topbar
    // in den Fuss verschoben („steht nicht in nav#topbar“), letzter Link der
    // ersten Menuegruppe hinter deren </section> („Link ausserhalb der
    // Gruppen“, vorher gruen), echter Inhaltslink aufs Impressum (Zombie):
    // 3 FEHLER. Richtig gruen blieben: &#x110000; in einem href (kein
    // Absturz), „<a href>“ im Wert eines anderen Attributs und
    // href="/impres&lt;b&gt;sum.html" (beide kein Link aufs Impressum), eine
    // Weiterleitung hinter „<!-- <body> -->“ im Kopf (erkannt). Gleiche
    // Linkzahl wie vorher (636 832): der Tag-Lauf weicht im Bau nirgends ab.
    // Datenblatt-Menue ebenso: letzter Link hinter dem </div> seiner Gruppe
    // auf einem Item-Blatt -> „Link ausserhalb der Gruppen“. Dritte Runde
    // (Live-Bau): „<a href>“ in <textarea> und <iframe> zaehlt nicht (Zombie
    // still), ein echter Link daneben weckt ihn; Linkzahl gleich (598 732).
    // Vierte Runde (Vorschau-Bau): „</textarea-x>“ beendet die textarea
    // nicht mehr (Tagnamen enden wie im Parser an Leerraum, / oder >): der
    // Link dahinter weckte mit dem Stand davor den Zombie-Waechter, jetzt
    // nicht; Zaehlungen unveraendert (636 832 Links, 18 662 Rahmen).
    id: 'verify:ia',
    npm: 'verify:ia',
    script: 'scripts/verify-ia.mjs',
    rail: 'A',
    checks:
      'Informationsarchitektur: jede indexierbare Seite hat mindestens einen eingehenden Inhaltslink von einer anderen indexierbaren Seite (Menue, Leisten, Brotkrumen, Zurueck-Marke, Fuss, Skripte zaehlen nicht; Startseiten sind die Wurzel; Impressum als benannte Ausnahme mit Zombie-Waechter), im Live-Bau decken sich Indexier-Regel und robots-Marken; jedes Menue, jede lokale Leiste, die Bereichs-Pillen der Startseiten und die Werkzeuge beider Suchregister zeigen genau src/lib/bereiche.ts, jede genau einmal und in ihrem Rahmen (Adresse, Name, Reihenfolge; dazu der Schluessel, wo das Markup ihn traegt: Pillen; die markierte Seite der lokalen Leiste; Unterzeile der Suchwerkzeuge), keine Seite traegt mehr eine Bereichsleiste in der Kopfzeile (ul.snav__areas, ul.dp-areas; seit 05.12.2026 raus, Krisz), keine Links ausserhalb der Menuegruppen, jede Seite ohne Navigation ist benannt (404, Testpiloten-Tor, Onepager, im Vorschau-Bau die Hangar-Bucht), und kein Leisten-Teil bleibt nach dem Schnitt im Inhalt stehen; die Items-Seite (/items.html je Sprache, seit 26.11.2026 die Items-Werkbank) ist nach der Regel indexierbar, traegt ItemPage-JSON-LD und verlinkt im Inhalt die erste Seite jeder indexierbaren Kategorieliste, im Live-Bau ohne noindex-Marke und in einer Sitemap; Klinken fuer Seiten, Zielseiten, Inhaltslinks, Seiten mit Navigation, lokale Leisten und Kategorielisten; ein Bau ohne lesbaren Stempel (dist/build.json) wird abgelehnt',
    // [2] Kopfzeile ohne Bereichsleiste (05.12.2026, Krisz waehlte auf der
    // Karte „Welches Menue oben im Header soll weg?“ die Antwort „Die
    // Linkleiste in der Mitte“; bis dahin prueft [2] die Leiste gegen
    // bereiche.ts). VORGEFUEHRT ROT am Live-Bau von staging 990bd2dd, der die
    // Leisten noch traegt: 2 FEHLER, "Bereichsleiste in der Kopfzeile (volle
    // Navigation, ul.snav__areas) ... an 3336 Stelle(n)" und "(Datenblatt,
    // ul.dp-areas) ... an 15744 Stelle(n)", Selbstauskunft "geprueft: 19080
    // Kopfzeilen ohne Bereichsleiste". Am Bau ohne Leiste gruen. Seit cubic
    // auf #546 wird JEDE Seite geprueft, auch die ohne Rahmen: im
    // Vorschau-Bau eine Leiste in dist/404.html eingesetzt -> FEHLER "(volle
    // Navigation, ul.snav__areas) ... /404.html: steht 1-mal da", Selbst-
    // auskunft "19556 Seiten auf eine Bereichsleiste in der Kopfzeile";
    // Datei danach zurueckgesetzt (cmp gleich).
    // [3] (Neuzugang 26.11.2026, mit der Umstellung von /items.html auf die
    // Items-Werkbank; Zusage an Krisz: der Crawlweg zu den Kategorielisten
    // bleibt) VORGEFUEHRT ROT am Vorschau-Bau desselben Abends: in
    // dist/items.html den Leisten-Link auf armour-helmets entfernt und
    // ItemPage zu WebPage gemacht -> 2 FEHLER: "[3] /items.html verlinkt 1
    // Kategorieliste(n) nicht im Inhalt: /items/category/armour-helmets.html"
    // und "[3] /items.html traegt kein ItemPage-JSON-LD". Danach per
    // Sicherung wiederhergestellt (sha256 gleich) und gruen. Erster Lauf
    // zaehlte auch die 65 Folgeseiten (-2, -3 …) als unverlinkt; geprueft
    // wird deshalb die erste Seite jeder Liste, die Folgeseiten erreicht
    // Seite 1, und [1] deckt sie.
  },
  {
    // Neuzugang 26.11.2026 (Krisz: „braucht ja kein mensch sehen, soll auch
    // nicht verlinkt werden. werkbank ist das einzige für menschen“, „keine
    // verlinkung“). Fuer Menschen gibt es die Werkbaenke; das
    // Blueprint-Verzeichnis und seine Kategorieseiten sind nur fuer Google da:
    // gebaut, indexierbar, in der Sitemap, aber kein Link von einer Seite fuer
    // Menschen und kein Sucheintrag fuehrt hinein. Liest nur dist/.
    // VORGEFUEHRT ROT am 26.11.2026 (Vorschau-Bau von staging 6e0b4afa mit
    // dieser Lieferung) mit einem Sucheintrag mit u auf
    // /de/crafting/category/armour.html. Meldungen: [3] „de/search-index.json:
    // … u -> /de/crafting/category/armour.html“, dazu [2] die sechs Knoepfe
    // „Blueprint-Verzeichnis“ der Items-Seiten, die die Items-Umstellung
    // entfernt (Stand vor deren Merge), Exit 1. (Derselbe Lauf prueft noch
    // einen Teil [4] fuer das Blatt in der Werkbank; den hat Krisz am
    // 27.11.2026 zurueckgenommen, „es soll nichts eingebacken werden“.)
    // Review #482: Links werden gegen die Seite aufgeloest, auf der sie stehen
    // (relative Ziele, „/x/../“), und das href als ganzes Attribut gelesen.
    // VORGEFUEHRT ROT am 27.11.2026 (Live-Bau dieses Stands) mit vier Links
    // in /topics/mining.html: title="Pool > 1" vor href="/crafting.html",
    // "../crafting.html", "/topics/../crafting/category/ammo-ballistic.html"
    // und ein Koeder mit href="/crafting.html" im title-Wert vor dem echten
    // href auf die Werkbank. Meldungen: drei FEHLER [2] (/crafting.html
    // zweimal, /crafting/category/ammo-ballistic.html), der Koeder keiner,
    // Exit 1; Seite per Sicherung zurueck (sha256 gleich).
    // Zweite Runde Review #482: Anker in einem Durchgang wie der
    // HTML-Tokenizer gelesen (Kommentare nur, wo der Browser welche sieht,
    // kein Anker aus einem Attributwert), Zeichenreferenzen im href mit dem
    // HTML-Parser von linkedom entschluesselt (volle Tabelle benannter
    // Referenzen, Regeln fuer Attributwerte), Verschachteltes nur einmal wie
    // im Browser. Am echten Bau keine Aenderung (Live-Bau 1.371.856 Links,
    // Vorschau-Bau 1.458.412, vorher wie nachher).
    // VORGEFUEHRT ROT am 27.11.2026 (Live-Bau von 3a277d62) mit sieben
    // Links in /topics/mining.html: href="&#47;crafting.html",
    // href="&#x2F;de&#x2f;crafting.html", href="&bsol;crafting&period;html",
    // title="<!--" vor href="/crafting.html" mit einem Kommentar dahinter,
    // als Koeder ein Anker in einem echten Kommentar,
    // href="&amp;#47;crafting.html" und ein Anker im title-Wert eines <div>.
    // Meldungen: vier FEHLER [2] (/crafting.html dreimal, /de/crafting.html),
    // die drei Koeder keiner, Exit 1. Der Stand vor dieser Runde meldete auf
    // derselben Seite einen FEHLER, und zwar den falschen (den Anker im
    // Attributwert). Seite per Sicherung zurueck (sha256 gleich).
    // Dritte Runde Review #482: Grundsatz „nur echte Kommentare fallen weg,
    // im Zweifel zaehlt ein Anker“. Tagnamen enden nur an Leerraum, „/“
    // oder „>“ (<title-card> ist kein <title>), Anfuehrungszeichen schliessen
    // nur direkt nach „=“ einen Wert ein, und Rohtext (script, style,
    // textarea, title, xmp, iframe, noembed, noframes) wird nach Ankern
    // durchsucht, nur nicht nach Kommentaren. Am echten Bau keine Aenderung
    // (Vorschau-Bau 1.458.412 Links vorher wie nachher).
    // VORGEFUEHRT ROT am 27.11.2026 (Vorschau-Bau von 02babc45) mit den
    // sieben Links von oben und drei neuen in /topics/mining.html: ein Anker
    // in <title-card>, ein Anker hinter <div class=a'b> (vorher verschluckt
    // bis zum naechsten „'“) und ein Anker in <svg><title>. Meldungen:
    // sieben FEHLER [2], die drei Koeder keiner, Exit 1. Der Stand 02babc45
    // meldete auf derselben Seite vier und uebersah die drei neuen. Seite
    // per Sicherung zurueck (sha256 gleich).
    id: 'verify:nur-werkbank',
    npm: 'verify:nur-werkbank',
    script: 'scripts/verify-nur-werkbank.mjs',
    rail: 'A',
    checks:
      'Verzeichnisse nur fuer Google: das Blueprint-Verzeichnis (/crafting.html) und seine Kategorieseiten (/crafting/category/*) sind je Sprache gebaut (Klinken 1 und 60) und stehen im Live-Bau in der Sitemap (im Vorschau-Bau sind die Sitemaps absichtlich leer, der Teil entfaellt und die Kopfzeile sagt es); kein <a href> einer anderen gebauten Seite (in einem Durchgang wie der HTML-Tokenizer gelesen: nur echte Kommentare fallen weg, keine Anker aus Attributwerten, Tagnamen ganz verglichen, Anker in Rohtext wie Skriptvorlagen mitgezaehlt; href als ganzes Attribut gelesen, Zeichenreferenzen wie im HTML-Parser entschluesselt, gegen die Seite aufgeloest und normalisiert, Pfad ohne Abfrage und Sprungmarke, eigene Domain wie ein Pfad) zeigt auf eine dieser Seiten; kein Eintrag beider Suchregister je Sprache zeigt mit u oder c hinein; Klinken fuer gepruefte Seiten, Links und Sucheintraege; ein Bau ohne lesbaren Stempel (dist/build.json) wird abgelehnt',
  },
  {
    // Neuzugang 27.11.2026 (Krisz: „Da steht wieder ganz fett Datenblatt
    // öffnen. Aber wofür sollte ein User den Datenblatt öffnen?“). Die
    // Items-Werkbank fuehrt nicht mehr aufs Item-Datenblatt; was nur das
    // Blatt wusste, steht im Blatt der Werkbank, aus denselben Funktionen
    // gerechnet (/items-wege.json, src/lib/itemsWerkbankWege.ts). Dieses Tor
    // haelt beide gegeneinander: Werkbank im Pruefstand aus dem
    // ausgelieferten Skript, Blatt aus dist/. Kein git, kein Netz; esbuild
    // wie verify:clienttext. Laufzeit gut 65 s in der Cloud.
    // VORGEFUEHRT ROT am 27.11.2026 (Live-Bau dieses Stands) zweimal:
    // (a) --js auf das Skript von origin/staging 5a85f600 (vor dieser
    // Lieferung): 89.760 FEHLER, darunter „/items-wege.json ist nicht
    // geladen“, [11] Datenblatt- und Kategorielisten-Links, [12] kein
    // „Melden“, [1] [3] [4] [10] fehlende Antworten; Exit 1.
    // (b) --js auf eine Kopie des neuen Skripts mit Missionszahl minus eins
    // und einem Link aufs Item-Datenblatt neben „Melden“: 20.296 FEHLER =
    // 1.372 [2] „Blatt 12, Werkbank 11“ (686 Blaetter je Sprache) und
    // 18.924 [11] (9.462 Items je Sprache); Exit 1. Gruen mit dem
    // ausgelieferten Skript. Erster Lauf fand einen Lesefehler des Tors
    // selbst ([2] las auf dem Blatt nur bis zur ersten Missionszeile).
    // (c) nach dem CodeRabbit-Review (PR #487): [10] vergleicht Paare
    // Ort=System statt der sortierten Systeme, [11] liest jedes href (auch
    // einfach zitiert) und loest es gegen die Seite auf. --js auf eine Kopie,
    // die die Systeme der Bezugszeilen um eine Zeile verschiebt (gleiche
    // Menge, falsche Zuordnung) und „items/<id>.html“ einfach zitiert neben
    // „Melden“ setzt: 26.014 FEHLER = 7.090 [10] und 18.924 [11]; Exit 1.
    // Der erste Lauf der Paare fand 1.057 echte FEHLER auf DE: Ortsarten
    // ohne bestaetigten Ort standen in der Werkbank englisch, auf dem Blatt
    // deutsch (behoben: C.lootOrte aus src/i18n/lootText.ts).
    // (d) zweites CodeRabbit-Review (PR #487, 7196ef3c): [3] vergleicht
    // die Schiffsnamen, neu [13] die Werte-Zeilen (Bezeichnung=Wert, auch je
    // Variante). --js auf das ausgelieferte Skript von 7196ef3c (ohne
    // Flugwerte): 128 FEHLER, alle [13], alle Flugblaetter (64 je Sprache,
    // „Blatt [SCM-Geschwindigkeit=205 m/s|…], Werkbank []“); jede andere der
    // 11.285 Wertezeilen je Sprache stimmte schon. --js auf eine Kopie, deren
    // Chips ab Werk alle das erste Schiff nennen (Zahl gleich): 384 FEHLER,
    // alle [3], z. B. „Blatt [Blade|Vanduul Scythe], Werkbank [Blade|Blade]“;
    // Exit 1 beide Male, gruen mit dem neuen Skript.
    // (e) Paarschluessel (zugesagt im CodeRabbit-Review zu PR #487): im
    // Vorschau-Bau die Bezugszeile „Ship Weapons - HUR-L3“ auf
    // de/items/10-series-greatsword-cannon.html ein zweites Mal, als Pyro:
    // 2 FEHLER = [10] Paare weichen ab und [10] „Paarschluessel nicht
    // eindeutig“; Exit 1. Blatt per Sicherung zurueck (sha1 gleich). Am
    // echten Bau „Orte doppelt 0“ in beiden Sprachen.
    id: 'verify:werkbank-items',
    npm: 'verify:werkbank-items',
    script: 'scripts/verify-werkbank-items.mjs',
    rail: 'A',
    checks:
      'die Items-Werkbank beantwortet fuer jedes Item mit Datenblatt beider Sprachen, was das gebaute Blatt beantwortet: dieselben Bezugswege, dieselbe Zahl Missionen zum Bauplan, dieselben Schiffe ab Werk (Namen, mehrfache mehrfach, jedes verlinkt), dieselben aehnlichen Items in derselben Reihenfolge, dieselben gleichnamigen Items, derselbe Set-Preis-Text, gleich viele Wege in die Werkzeuge, der Fahrzeug-Hinweis, dieselbe Preisspanne, je Bezugszeile (gepaart ueber ihren Ort) dasselbe Sternsystem, ein Ort mit zwei Systemen auf einem Blatt als eigener FEHLER, und dieselben technischen Daten (Bezeichnung und Wert in Folge, Varianten eingeschlossen); kein Blatt der Werkbank (jedes Item, jedes Set) verlinkt ein Item-, Schiffs-, Missions- oder Bauplan-Datenblatt, eine Kategorieliste oder ein Verzeichnis, gleich wie das href zitiert ist und aufgeloest gegen die Werkbank-Seite; jedes Item-Blatt der Werkbank traegt „Falschen Wert melden“; /items-wege.json passt zum Katalog; Klinken je Sprache fuer Items, Blaetter, Wege, Missionen, ab Werk, aehnliche, Set-Preise, Werkzeuge, Fahrzeuge, Spannen, Systemzeilen, Werte-Blaetter, Wertezeilen und Sets',
  },
  {
    // Neuzugang 03.12.2026 (Krisz: „bei items die nicht in ingamestore zu
    // kaufen sind, möchte ich gerne durchschnittspreis sehen von uex“). Der
    // Spielerpreis ist eine Fremdangabe (UEX-Spielermarkt, Durchschnitt der
    // Angebote); das Tor haelt ihn auf Items ohne Shop im Spiel und haelt
    // Datenblatt und Werkbank gegen die Datendatei src/data/uex-markt.json
    // (Regel: scripts/lib/uex-markt.mjs). Kein git, kein Netz, kein
    // Kindprozess; liest dist/ und die Datendatei.
    // VORGEFUEHRT ROT am 03.12.2026 (Live-Bau dieses Stands) zweimal:
    // (a) dist/de/items/600i-flight-jacket.html, Ueberschrift der Karte von
    // „Ø 5.000.000 aUEC“ auf „Ø 5.000.001 aUEC“: 1 FEHLER [4] „Ueberschrift
    // Stufe 0 … Soll …“; Exit 1; Blatt per Sicherung zurueck. (b) uexUuid in
    // scripts/lib/uex-markt.mjs ohne das Umdrehen der Bytes: 2273 FEHLER,
    // darunter [2] das gemessene Paar, [2] „nur 472 Items mit Spielerpreis,
    // Klinke 950“ und [4] je Blatt „Karte … die Regel kennt fuer dieses Item
    // keinen Spielerpreis“; Exit 1; Datei per Sicherung zurueck. Nach Regel 6
    // (keine Waren) zweimal: (c) Tor gegen den Bau von davor: 100 FEHLER,
    // [4] items/tin.html „Karte … die Regel kennt … keinen Spielerpreis“ und
    // [5] mk fuer agricium, aluminum … „Soll null“; Exit 1. (d) Regel 6 aus
    // scripts/lib/uex-markt.mjs genommen: 49 FEHLER [3] „Spielerpreis fuer
    // eine Ware (Kategorie Commodity, UEX 5848)“ …; Exit 1; Datei per
    // Sicherung zurueck. Nach Review #530 (cubic) dreimal: (e) Tor gegen den
    // Bau von davor, Regel 3 auch fuer die Kennung der Seite: 12 FEHLER, [4]
    // und [5] fuer adp-mk4-core-justified, antium-core-jet, slayer-cannon;
    // (f) dist/de/items/ace-interceptor-helmet.html mit „54 aktuelle
    // Angebote“ und „Q900–949“ statt „Q950–1000“: 2 FEHLER [4] „unter der
    // Ueberschrift … Soll beginnt mit …“ und „andere Stufen …“; (g) zaehler
    // gefiltert 745 statt 746: 1 FEHLER [1] „zaehler … geht nicht auf“; je
    // Exit 1, Dateien per Sicherung zurueck. Zweite Runde cubic: (h) Stand
    // „2. Dezember 2026“ in einem Blatt und „December 2, 2026“ in der
    // Konfiguration von dist/items.html: 2 FEHLER, [4] „unter der
    // Ueberschrift … Soll …“ und [5] „Werkbank nennt Stand …“; Exit 1,
    // Dateien per Sicherung zurueck. Review #530 (CodeRabbit): (i) in
    // dist/de/items/ace-interceptor-helmet.html die Marke data-stand-q der
    // Karte und die Zeile „uex-markt“ im Datenstand entfernt:
    // verify:patch-angaben 1 FEHLER [6] „die Seite zeigt
    // Spielermarkt-Preise, die Zeile „uex-markt“ fehlt im Datenstand“;
    // (j) dieselbe Karte in einen HTML-Kommentar gelegt: 1 FEHLER [4]
    // „Spielerpreis bekannt (UEX 4453), die Karte „Spielermarkt“ fehlt“;
    // je Exit 1, Datei per Sicherung zurueck. Vierte Runde cubic: (k) die
    // Zeile „uex-markt“ im Datenstand desselben Blatts in einen
    // HTML-Kommentar gelegt: verify:patch-angaben vorher Exit 0, nachher
    // 1 FEHLER [6] „… die Zeile „uex-markt“ fehlt im Datenstand“; eine
    // auskommentierte Karte auf einem Blatt ohne Spielerpreis
    // (a03-akuma-sniper-rifle) verlangt die Zeile nicht mehr; Ausgabe am
    // echten Bau unveraendert; Datei per Sicherung zurueck. Beide Tore
    // entfernen Kommentare ueber ohneKommentare (scripts/lib/textregeln.mjs),
    // wiederholt bis nichts mehr wegfaellt (CodeQL). (l) „<!-->“ vor den
    // Datenstand desselben Blatts gesetzt: vorher 1 FEHLER [6] „kein
    // Datenstand-Baustein“, obwohl der Browser ihn zeigt; jetzt schliesst
    // „<!-->“ wie „<!--->“ sofort (CodeRabbit #530), Exit 0; Datei per
    // Sicherung zurueck. Gesamtreview cubic: (m) eine einzige Stufe ausser
    // Q0 nennt ihren Namen; auf dist/de/items/artimex-helmet-elysium.html
    // „Q500–599 · “ vor den Angeboten entfernt: 1 FEHLER [4] „unter der
    // Ueberschrift „1 aktuelles Angebot · Stand …“, Soll „Q500–599 · …““;
    // Exit 1, Datei per Sicherung zurueck. Am echten Bau: 988 Items mit
    // Spielerpreis.
    // 04.12.2026 (Krisz: „nur die aktuelsten angebote …, nichts was länger
    // als ein monat ist“, dazu taeglicher Abruf): eigener Schnitt aus den
    // offenen Angeboten der letzten 30 Tage, sechs Spalten, Zaehler je Grund.
    // Vorgefuehrt rot: (n) erste Zeile mit 0 Angeboten: 2 FEHLER [1] „Zeile
    // unvollstaendig … Omnisky XII Cannon …“ und „zaehler … behalten = 3543
    // Angebote der Zeilen“; (o) zaehler zuAlt + 1: 1 FEHLER [1] „zaehler …
    // geht nicht auf“; (q) fenster 31: 1 FEHLER [1] „fenster 31 /
    // FENSTER_TAGE 30, Soll 30“; (p) auf dist/de/items/antium-legs.html die
    // alte Erklaerung ohne 30 Tage: 1 FEHLER [4] „Erklaerung … fehlt
    // (gefunden: „Durchschnitt der Verkaufsangebote …“)“; je Exit 1, Dateien
    // per Sicherung zurueck. (r) Uhr 5 Tage vorgestellt: WARNUNG „Stand … ist
    // 5 Tage alt“, Exit 0 (Verzug ist nie FEHLER). Am echten Bau: 578 Items
    // mit Spielerpreis, 541 Blaetter je Sprache; Klinken gesenkt (Ursache im
    // Skript). (s) Review #542: Erklaerung auf de/items/antium-legs.html mit
    // `hidden`, (t) `HIDDEN`, (u) style="color:red; display: none" (je eine
    // Kopie von dist): je 1 FEHLER [4] „Erklaerung … fehlt (gefunden: —)“,
    // Exit 1; am echten Bau gruen.
    id: 'verify:uex-markt',
    npm: 'verify:uex-markt',
    script: 'scripts/verify-uex-markt.mjs',
    rail: 'A',
    checks:
      'die Spielermarkt-Preise von UEX (src/data/uex-markt.json) sind vollstaendig (Stand als ISO-Zeitpunkt, Fenster 30 Tage, Spalten wie die Regel, jede Zeile mit UEX-Nummer, Kennung oder null, Name, Stufe 0–7, mindestens einem Angebot und einem Durchschnitt, keine Stufe doppelt, Zaehler gehen auf: jedes abgerufene Angebot genau einem Grund zugeordnet, die behaltenen = Angebote aller Zeilen; Stand aelter als drei Tage = WARNUNG); die Umrechnung Record-Id -> UEX-Kennung trifft das gemessene Paar; kein Item mit Spielerpreis hat eine Shop- oder Haendlerzeile oder ist eine Ware (Kategorie Commodity, oder ein UEX-Eintrag, den Spieler auch je SCU/cSCU anbieten); jedes Datenblatt beider Sprachen zeigt die Karte „Spielermarkt“ genau dann, wenn die Regel einen Spielerpreis kennt, mit UEX-Nummer, Ø der Hauptstufe im Zahlenformat der Sprache, Zahl der Angebote (Attribut und sichtbarer Text samt Stufenname), der Erklaerung mit dem 30-Tage-Fenster, den anderen Stufen (Name, Ø, Angebote) und dem Link auf die Angebote bei UEX; /items-wege.json beider Sprachen traegt mk genau fuer diese Items; Klinken fuer Items mit Spielerpreis und Datenblaetter mit Karte',
  },
  {
    // Neuzugang 03.12.2026 (Krisz: „bei mining modules, sollte noch eine
    // filter option geben wofür die da sind. zb Rieger module ist für laser
    // power, oder focus module für optimal charge window size etc. dann gibts
    // noch module für extraction laser power“). Die Werte haelt
    // verify:item-spieldaten gegen den Record (wert:bergbau, bergbau:richtung);
    // hier, was davon ausgeliefert wird. Kein git, kein Netz; Kindprozess
    // nur esbuilds Dienst beim Buendeln (Pruefstand, wie verify:werkbank-items).
    // Vorgefuehrt rot (03.12.2026, Live-Bau dieses Zweigs, dist/ danach per
    // Sicherung zurueck, cmp gleich):
    // (a) im ausgelieferten items-werkbank.js die Filterzeile fuer S.wk
    // entfernt und im ausgelieferten Katalog Rieger laserPower +15 -> -15:
    // 25 FEHLER, u. a. „[2] Rieger Module steht nicht unter „laserPower““,
    // je Sprache und Wirkung „[3] … Karten, die die Wirkung nicht
    // verbessern — … (+286)“, „[3] en: nur 57 Karten im Filter geprueft,
    // Klinke 58“ und „[4] en/items/rieger-module.html: Wertezeilen [Mining
    // laser power=+15 % | …], erwartet [Mining laser power=−15 % | …]“.
    // (b) nur die Sortierung umgedreht: 20 FEHLER, je Sprache und Wirkung
    // „[3] … nicht nach Staerke sortiert (overrun-module +2 % vor
    // clearcut-module +15 %)“.
    // (c) Rieger bekommt einen deutschen Text mit Zahlen im Kopf zurueck:
    // 1 FEHLER „[1] Rieger Module: die deutsche Beschreibung nennt im Kopf
    // Zahlen (-5, 10)“. Exit 1 jedes Mal; gruen am echten Bau.
    id: 'verify:bergbau-wirkung',
    npm: 'verify:bergbau-wirkung',
    script: 'scripts/verify-bergbau-wirkung.mjs',
    rail: 'A',
    checks:
      'die Wirkungen der Bergbau-Module und -Gadgets (scripts/lib/bergbau-wirkung.mjs) im ausgelieferten Katalog: nur bekannte Schluessel mit Zahlen ungleich 0, Wirkdauer und Verwendungen nur neben einer Wirkung, kein Bergbau-Modul ohne Wirkung ausser benannt (Zombie-Waechter), keine deutsche Beschreibung mit Zahlen im Kopf; Krisz\' Beispiele als Anker (Rieger: Bergbaulaser, Focus: Aufladungsfenster, Vaux: Abbaustrahl); die Werkbank beider Sprachen traegt Wirkungen, Richtungen und Labels und die Filtergruppe mit Hilfe und Messmarke, und im Pruefstand zeigt jeder Chip der ausgelieferten Werkbank mit dem ausgelieferten Katalog genau die Items, die die Wirkung verbessern, das Staerkste zuerst, mit deren Wert in der Marke und je Wirkung einer Marke auf der Karte (Vorteile zuerst); die Datenblaetter nennen jede Wirkung mit Label und Vorzeichen, Wirkdauer und Verwendungen; Klinken fuer Items mit Wirkung, Module, Gadgets, Wirkungen, gepruefte Karten und Datenblaetter',
  },
  {
    // Neuzugang 27.11.2026 (Krisz: „können wir bei items dieses smart search
    // was wir bei den schiffen schon haben in der hangar?“). Schiffsfinder
    // und Items-Werkbank teilen seitdem den Suchkern assets/smart-suche.js:
    // der Hangar importiert ihn statisch (die Import-Map legt die
    // Versionsadresse darueber), die Werkbank laedt ihn mit import(C.sucheUrl)
    // und faellt still auf Teilstuecke zurueck, wenn er nicht kommt. Beides
    // sieht kein Test im Pruefstand, nur der gebaute Stand. Kein git, kein
    // Netz, kein Kindprozess; unter 1 s.
    // VORGEFUEHRT ROT am 27.11.2026 (Vorschau-Bau dieses Stands, Dateien in
    // dist/ geaendert und per Sicherung zurueck, sha1 gleich) fuenfmal:
    // (a) Import-Map auf hangar.html ohne /assets/smart-suche.js: 1 FEHLER
    // [1]; Exit 1. (b) dist/assets/smart-suche.js geaendert und ohneBegriff
    // umbenannt: 5 FEHLER = 2 [1] und 2 [2] (Hash e0888421 gegen fe1b5bce),
    // 1 [3] „Hangar und Werkbank nutzen ohneBegriff“; Exit 1. (c) Vokabular
    // der deutschen Werkbank mit „pyro“ als Kategoriewort, einer Kategorie
    // ausserhalb des Baums und dem Blatt „Arme“ ohne deutschen Namen: 4
    // FEHLER [4] (Sprachen weichen ab, zwei Bedeutungen, Zombie, Name);
    // Exit 1. (d) nach den deutschen Waffenwoertern: C.suche.nick beider
    // Sprachen mit „pyro“ -> rifle (zugleich Systemwort) und „flammenwerfer“
    // -> flamethrower (in keinem Item-Namen): 2 FEHLER [4]; Exit 1.
    // (e) CodeRabbit-Review zu PR #489: [1] vergleicht das Importziel samt
    // Abfrage. dist/assets/hangar-overview.js mit
    // from './smart-suche.js?v=00000000': 4 FEHLER = 2 [1] „mit fester
    // Abfrage“ (je Hangar-Seite; vorher hielt [1] die Map fuer
    // /assets/smart-suche.js fuer passend), dazu [3] und Klinke exporte;
    // Exit 1. Datei per Sicherung zurueck, gruen.
    id: 'verify:smart-suche',
    npm: 'verify:smart-suche',
    script: 'scripts/verify-smart-suche.mjs',
    rail: 'A',
    checks:
      'jeder relative Import in dist/assets/*.js (hangar-overview.js -> smart-suche.js) steht auf jeder Seite, die das importierende Skript laedt, mit seinem Ziel samt Abfrage in einer Import-Map vor dem ersten Modul mit der Versionsadresse, deren Hash zum Inhalt in dist/ passt; C.sucheUrl der Items-Werkbank beider Sprachen zeigt auf denselben Kern in dist/ mit passendem Hash; jeder Name, den Hangar und Werkbank vom Kern nutzen, ist in der gebauten Datei eine exportierte Funktion; das Vokabular der Werkbank ist in beiden Sprachen gleich, erkennt jedes Blatt des Kategoriebaums mit deutschem und englischem Namen und jede Gruppe ausser Sonstiges, meint keine Kategorie ausserhalb des Baums und gibt keinem gefalteten Wort zwei Bedeutungen; jedes deutsche Wort fuer einen englischen Namensteil (Gewehr -> rifle) ist kein Begriff des Vokabulars, und sein Ziel steht als Wort in einem Item-Namen des Katalogs; Klinken fuer Hangar-Seiten (nur Vorschau), Sprachen, genutzte Namen (Vorschau 7, live ohne Hangar 5), Eintraege, Blaetter, Gruppen, Woerter und deutsche Namenswoerter',
  },
  {
    // Neuzugang 28.11.2026 (Krisz: „auf der crafting seite gehen die stats
    // teilweise hoch wenn man quality runtermacht … diese art von
    // fehlerkategorie soll nie wieder passieren“). Rueckstossglaettung und
    // -kontrolle stiegen bei weniger Qualitaet: das Spiel zeigt sie negiert
    // an, der Datenleser verschluckte diese Anweisung (Struct ohne Felder,
    // scripts/lib/datacore.mjs, Option leere), und die Werkbank rechnete den
    // Faktor stumpf auf 100. Rechenweg seitdem einmal in
    // assets/crafting-qualitaet.js. Kindprozess nur esbuilds Dienst (im
    // Pruefstand wie verify:clienttext, dazu fuer die Wertnamen-Tabelle);
    // kein git, kein Netz.
    // VORGEFUEHRT ROT 28.11.2026 am Live-Bau, sechs Eingriffe in dist/, jede
    // Datei danach per Sicherung zurueck (sha1 vorher = nachher), gruen:
    // (a) crafting-app.js von staging (alter Rechenweg): 11 FEHLER, [6] ruft
    // simuliere nicht und rechnet selbst mit modifier_at, [8] keine Zeile.
    // (b) crafting-db.json mit negated_percent_change -> value (Stand vor
    // dem Datenleser-Fix): [5] Recoil Smoothness und Recoil Handling je 248
    // von 248 gegen die Tabelle, dazu [7] auf 334 Blaettern (Vorzeichen, ‡).
    // (c) crafting-qualitaet.js ohne Negation (return m - 1): 38 FEHLER,
    // [3] Seite 20 % statt −20 % und Ergebnis 120 statt 80, dazu [5], [8].
    // (d) Tabelle ohne Quantum Speed und Recoil Kick als hoch: [2] fehlt,
    // [5] 248 von 248, [6] Hash passt nicht mehr, [7] 334 Blaetter.
    // (e) DE-Blatt Warhawk mit altem Faktor "× 1,4" und ohne Zusatz:
    // 1 FEHLER [7]. (f) /topics/crafting.html laedt den Rechenweg nach
    // crafting-app.js und mit v=00000000: 2 FEHLER [6]. Alle Exit 1.
    // NACHGESCHAERFT 29.11.2026 nach dem CodeRabbit-Review von PR #495, am
    // neuen Bau wieder je Eingriff vorgefuehrt rot (Exit 1, sha1 zurueck
    // gleich, danach gruen): (g) grundwert ohne Null-Abfang: [3] „Grundwert
    // undefined statt null" an Arrowhead "Boneyard" Sniper Rifle, deren
    // erster Feuermodus keine fire_rate traegt (1.298 Meldungen; so fand
    // das Tor den Fall im Bestand). (h) zweite Zeile durch die erste
    // ersetzt: [3] „Integrity steht zweimal", „Impact Force fehlt", [8].
    // (i) Spanne ueberschrieben statt ueber die Zutaten addiert: [3] 659
    // Spannen gegen die eigene Abtastung. (j) Hinweis ‡ nie gesetzt: [5]
    // an den drei Aztalan-Beinteilen. (k) Urteil fuer Screenreader leer:
    // [8] 96 Zeilen. (l) /topics/crafting.html laedt crafting-db.json mit
    // dem Patch-Stand statt des Inhaltshashs: 1 FEHLER [6]. (m) DE-Blatt
    // Warhawk mit Rueckstosskontrolle statt -glaettung bzw. ohne Platz FRAME:
    // je 1 FEHLER [7]. Wertnamen liest das Tor als Erwartung aus
    // src/i18n/craftingWerte.ts (esbuild streift den Typ-Import ab).
    // Zweite Runde desselben Reviews: [3k] Kunstrezepte fuer mehrere
    // Wirkungen je Zutat und Wert (der Bestand hat keine), [6] Datenverweise
    // ueber alle Seiten in dist/. Vorgefuehrt rot am Vorschau-Bau: (n) ‡ je
    // Wirkung statt je Summe: [3k] „Hinweis steht" an „gegenlaeufig, Summe
    // gleich". (o) Spanne nur an den Enden 0/1000: [3k] -0,1..0,2 statt
    // -0,1..0,5 an „versetzte Anker". (p) neue Seite dist/items/… mit
    // crafting-db.json ohne Version: 1 FEHLER [6]. Alle Exit 1, gruen danach.
    id: 'verify:crafting-richtung',
    npm: 'verify:crafting-richtung',
    script: 'scripts/verify-crafting-richtung.mjs',
    rail: 'A',
    checks:
      'jede Qualitaetswirkung der Rezepte traegt eine Anzeigeart aus dem Datenlauf (value, percent_change, negated_percent_change) mit gueltigen Ankern, je Wert genau eine Anzeigeart und eine Art; jeder Wert steht in der Richtungstabelle von assets/crafting-qualitaet.js (hoch, niedrig, offen); fuer jedes Rezept und jede Zutat mit Wirkung zeigt der gebaute Rechenweg ueber den ganzen Regler (11 Schritte, die anderen Zutaten auf 500) je Wert genau eine Zeile mit derselben Veraenderung wie die Anzeige des Spiels (eigene Gegenrechnung), dem Grundwert aus den Item-Werten des Rezepts (eigene Abschrift) und der erreichbaren Spanne (je Zutat aus der Summe ihrer Wirkungen), dazu fuenf Kunstrezepte mit mehreren Wirkungen je Zutat und Wert gegen Werte von Hand, gleichsinnig und in dieselbe Richtung, mit Urteil besser/schlechter/gleich nach der Tabelle; mehr Qualitaet macht keine Zeile ohne Hinweis schlechter, jeder Wert, dessen Wirkungen an einer Zutat zusammen mit mehr Qualitaet schlechter werden, traegt den Hinweis (einzeln WARNUNG mit Namen, als Mehrheit eines Werts FEHLER); jede Seite mit crafting-app.js laedt crafting-qualitaet.js davor mit dem Hash ihres Inhalts, crafting-app.js ruft VBCraftQualitaet.simuliere, keine andere Datei in dist/assets rechnet mit den Ankern, jeder Verweis einer Seite in dist/ auf crafting-db.json und dismantling-items.json traegt den Hash ihres Inhalts; jedes Bauplan-Blatt beider Sprachen zeigt je Zeile Platz und Wertnamen der Sprache (Erwartung aus src/i18n/craftingWerte.ts), bei Q0 und Q1000 Zahl und Vorzeichen des Spiels und die Zusaetze weniger-ist-besser und ‡ genau dort, wo sie hingehoeren; die bediente Werkbank (Pruefstand) zeigt je Sprache fuer jeden Wert an einem Rezept bei Q0 und Q1000 Prozent, Farbe, Urteil als Text fuer Screenreader und Zusatz wie das Spiel und die Tabelle; Klinken fuer Rezepte, Wirkungen, Werte, Reglerlaeufe, Zeilen, Werkbank-Seiten, Datenverweise, Blaetter, Blattzeilen und bediente Werte',
  },
  {
    // Neuzugang 04.11.2026, ans Ende von Schiene A: mit ~90 s die langsamste
    // Strecke, und sie braucht dist/ nicht. Anlass: tsconfig.json stand seit
    // Beginn auf strict, aber kein Tor fuhr einen Typcheck; der erste Lauf fand
    // 93 Fehler, darunter einen sichtbaren (Suchfeld ohne Platzhalter im
    // Zerlege-Rechner). Benannte Abweichung von Grundsatz 7 (gegen das
    // Artefakt pruefen): Typen gibt es im gebauten Stand nicht mehr, also
    // bleibt nur die Quelle.
    // Kein git, kein Netz, kein Kindprozess: astro sync und der Pruefer von
    // @astrojs/check laufen im eigenen Prozess. Speicher: bis ~3 GB, das
    // npm-Skript hebt Nodes Grenze (Vorgabe ~2 GB, darunter bricht V8 ab).
    id: 'verify:typen',
    npm: 'verify:typen',
    script: 'scripts/verify-typen.mjs',
    rail: 'A',
    checks:
      'astro check ueber das Programm aus tsconfig.json (.astro samt <script>, .ts, JS mit @ts-check) meldet 0 Fehler; tsconfig.json erbt von astro/tsconfigs/strict und schaltet kein strict-Glied ab; kein @ts-ignore/@ts-nocheck/@ts-expect-error in src/ und astro.config.mjs ausser als benannte Ausnahme; jeder exclude-Eintrag ist eine benannte Ausnahme mit Zombie-Waechter (supabase/functions: Deno-Laufzeit, deren deno check kein Tor faehrt); jede .astro- und .ts-Datei unter src/ steht im geprueften Programm; Klinken fuer Dateien gesamt, .astro und .ts; Warnungen gezaehlt, nicht blockierend',
    // VORGEFUEHRT ROT am 04.11.2026 gegen den Stand von PR #292 (8f24ff7a,
    // Fehlerbild gleich origin/staging d76478f2) mit diesem Skript: 93 FEHLER
    // in 21 Dateien — 30 in supabase/functions (Deno), 63 in src/, darunter
    // das Suchfeld ohne Platzhalter (CraftingApp.astro, TS2339) und der
    // Aufruf vor der Deklaration (account-dashboard.ts, TS2448). Dazu der
    // Zombie "supabase/functions steht nicht in exclude". Gruen nach der
    // Korrektur derselben Lieferung (0 Fehler, 661 Dateien).
    // Regeln einzeln, am gruenen Stand in einem Lauf: noImplicitAny:false in
    // tsconfig.json, ein @ts-ignore in src/lib/sitemap.ts, ein unbenanntes
    // exclude "src/pages/de/downloads.astro", supabase/functions umbenannt und
    // ein Typfehler in MissionDetail.astro — 6 FEHLER: abgeschaltetes strict-
    // Glied, Unterdrueckung, unbenannte Ausnahme, Zombie-Ausnahme, 31
    // Typfehler (1 + die 30 der nun mitgeprueften Deno-Funktionen) und die
    // Datei, die still aus dem Programm fiel.
  },

  {
    // Neuzugang 29.11.2026 (Krisz: „bei jedem item MUSS jede datenpunkt IMMER
    // stimmen!“). Die Gegenprobe gegen die Spieldaten (verify:item-spieldaten)
    // laeuft nur auf dem Betreiber-Rechner; dieses Tor haelt jede Auslieferung
    // an ihrem Stempel scripts/lib/item-gegenprobe.json und am Feldregister
    // scripts/lib/item-feldregister.mjs. Kein git, kein Netz, kein
    // Kindprozess; unter 2 s.
    // VORGEFUEHRT ROT (29.11.2026, Katalog des Probelaufs 3 mit Stempel):
    // ein Schadenswert der BR-2 Shotgun um 1 erhoeht -> „[5] 1 Item(s) mit
    // Werten, die seit der letzten Gegenprobe ... anders aussehen — br-2-shotgun";
    // DPS der BR-2 „Blacklist" auf 140 -> „[3] dps: 1 Wert(e) rechnen nicht
    // auf (140, soll 132)"; Feld stats.ruecklauf eingefuegt -> „[1] Feld
    // stats.ruecklauf ... steht nicht im Register"; statEntries liest
    // s.verborgenerWert -> „[2] ... zeigt stats.verborgenerWert, das nicht im
    // Register steht"; Exit 1.
    id: 'verify:item-felder',
    npm: 'verify:item-felder',
    script: 'scripts/verify-item-felder.mjs',
    rail: 'A',
    checks:
      'jedes Feld des Item-Katalogs (Eintrag, game, game.stats, game.variants[] samt stats) und jedes Feld der Typen in src/lib/items.ts steht mit Quelle im Feldregister scripts/lib/item-feldregister.mjs; ein Tor-Feld nennt nur npm-Skripte, die es gibt, ein Regel-Feld ein Modul, das es gibt, und eine Ausnahme ohne Katalogwert ist ein Zombie; Datenblatt (statRows, primaryStat, specChips) und Werkbank (statEntries, kennStats, primaryStat, primaryStatOhneArt) lesen nur Felder, die das Register als angezeigt fuehrt; DPS = Schaden je Schuss x Feuerrate / 60 und steht genau dann, wenn beides steht und keine Explosion, Reichweite = Geschwindigkeit x Flugzeit, sizes = Groessen der Ausfuehrungen, Kugeln ganzzahlig ab 2, voll geladen nur mit Ladezeit, Plaetze der Halter (ordnance) in fester Form und nur an Haltern; keine Kopfzeile der Spielbeschreibung neben einem Wert, den die Seite strukturiert zeigt; jede gebaute Item-Seite eines Halters (dist/items und dist/de/items) zeigt jede Gruppe seiner Plaetze als „8 × S1“; jedes Item mit Spieldaten in assets/ und dist/assets/universal-items.json traegt die Pruefsumme des letzten gruenen Laufs von verify:item-spieldaten (Stempel scripts/lib/item-gegenprobe.json, gleicher Katalogstand), und jedes Spielfeld mit Katalogwerten wurde dort geprueft; Klinken fuer Items, Registerfelder, Anzeigefelder, Rechnungen, Stempel-Items und Halter-Seiten; Registereintraege ohne Katalogwert und angezeigte Felder ohne Leser als WARNUNG',
  },

  // ---------------------------------------------------------------
  // Schiene B — der Datenlauf. Laeuft NUR lokal (npm run gate:data),
  // nach jedem datamine:*/sync:*-Lauf.
  // ---------------------------------------------------------------
  {
    id: 'verify:items',
    npm: 'verify:items',
    script: 'scripts/verify-item-prices.mjs',
    rail: 'B',
    checks: 'Voll-Abgleich aller Shop-Zeilen gegen UEX live, Stichprobe gegen die Wiki, Audit auf tote Locations',
    env: 'Netz: fetch() gegen api.uexcorp.space und die Wiki-API — UEX sperrt Rechenzentren (403, Cloudflare); aus GitHub Actions ist diese Pruefung prinzipbedingt nicht erreichbar, ein API-Token hilft nicht',
  },
  {
    id: 'verify:vehicles',
    npm: 'verify:vehicles',
    script: 'scripts/verify-vehicles.mjs',
    rail: 'B',
    checks: 'Feld fuer Feld: was ein frischer Extraktionslauf gegenueber dem committeten Katalog aendert',
    env: 'liest src/data/vehicles-gamefiles.json — die Zwischenstufe ist unversioniert und entsteht erst durch npm run datamine:vehicles',
  },
  {
    id: 'verify:vehicle-gap',
    npm: 'verify:vehicle-gap',
    script: 'scripts/verify-vehicle-gap.mjs',
    rail: 'B',
    checks:
      'flugfaehige /spaceships/- und /groundvehicles/-Records im DataCore (nach dem isVariantJunk-Filter aus datamine-vehicles.mjs) ohne Katalog-Eintrag und ohne benannte Ausnahme — WARNUNG; FEHLER nur bei Zombie-Ausnahmen oder Leser unter der Klinke',
    env: 'Data.p4k: oeffnet das Archiv selbst (DataCore + englische Lokalisierung) — gibt es nur auf dem Betreiber-Rechner, deshalb Schiene B. Anlass: Sabre Raven EX und S-65 Stingray fehlten still im zirkulaer geschlossenen Katalog (07.10.2026)',
  },
  {
    // Neuzugang 29.11.2026 (Krisz: „bei jedem item MUSS jede datenpunkt IMMER
    // stimmen!“). Anlass: eine Nachrechnung fand Schrotflinten mit einem
    // Zwoelftel ihres Schadens, Feuerfolgen mit der Kadenz eines Laufs,
    // Temperaturwerte aus veraltetem Text und fehlenden Stauraum.
    // VORGEFUEHRT ROT: gegen den Katalog vor dem Datenlauf (CL 13220821,
    // Rohauszug /mnt/project-files/item-felder/rohwerte-13220821.json.gz):
    // 42 FEHLER, darunter wert:dps 63 abweichend (BR-2 Shotgun 16.5 statt
    // 132), wert:tempMin 213 abweichend, wert:storageScu 1974 Luecken; Exit 1.
    // Gegen den neuen Katalog: Magazin der BR-2 „Blacklist" auf 15 -> „[3]
    // wert:magazine: 1 Wert(e) weichen vom Record ab (ist 15, soll 12)";
    // erfundenes Feld -> „[3] wert:ruecklauf: ... ohne Beleg im Record";
    // [6] gegen den Katalog vor der Repraesentanten-Regel: „4 Seite(n) zeigen
    // die Werte eines Records, der kein Spieler-Item ist ... BR-2 Shotgun
    // (vlk_spewgun_ballistic_reference.xml: Referenz-Record ...)"; Exit 1.
    // [7] (03.12.2026, „Treat Injuries“ = MedPen unter der Aufschrift der
    // Medizinliege) gegen den Katalog davor: „14 Record(s) stehen unter einer
    // geliehenen Aufschrift statt eines Namens — Body
    // (@itemport_body_itemport, med_skeleton_armr.xml) ..."; Exit 1.
    id: 'verify:item-spieldaten',
    npm: 'verify:item-spieldaten',
    script: 'scripts/verify-item-spieldaten.mjs',
    rail: 'B',
    checks:
      'jeder Spielwert des Item-Katalogs gegen seinen Record, unabhaengig vom Datenlauf nachgerechnet (scripts/lib/item-feldpruefung.mjs aus dem Rohauszug scripts/lib/item-rohwerte.mjs): Name, Texte (jede gezeigte Zeile steht im Spieltext, keine Kopfzeile neben strukturiertem Wert), Identitaet, Tag-Facetten, Grade und Klasse aus dem Kopf des Spieltexts, Naehrwert und Effekte, jeder Wert je Ausfuehrung (Schaden je Schuss mit Kugeln und Schadensfaktor, Kadenz aus der abdrueckenden Feuerart, Explosion getrennt, DPS nur bei eindeutiger Kadenz, Ruestung, Temperatur, Strahlung, Stauraum, Bauteile, Raketen, Plaetze der Halter aus ihren Ports) samt der Art im Spiel je Ausfuehrung; jeder Record hinter dem Katalog heisst nach einem eigenen Namensschluessel, nicht nach einer geliehenen Aufschrift (Bedienhandlung, Steckplatz, HUD, Missionsziel; scripts/lib/namens-schluessel.mjs, benannte Ausnahmen mit Zombie-Waechter, unklare Schluessel als WARNUNG, Klinke); Plaetze laut Kopf des Spieltexts gegen die Seite nur als Bericht (benannte Widersprueche); FEHLER fuer abweichende und unbelegte Werte und fuer Datenluecken ueber der Decke je Feld (Decken nur nach unten), benannte Ausnahmen mit Zombie-Waechter, Klinken fuer Records, Felder und Pruefungen, je Feld fuer die Plaetze der Halter; Sammelseiten: kein Nicht-Spieler-Record (scripts/lib/record-art.mjs) vertritt eine Seite vor einem Spieler-Record, Spieler-Records unter einer Seite mit anderen Werten unter einer Decke; Katalog und Spieldaten verschiedener Changelist: Exit 2 „nicht geprueft“. Gruen schreibt es den Stempel scripts/lib/item-gegenprobe.json, an dem verify:item-felder jede Auslieferung haelt',
    env:
      'Data.p4k: oeffnet das Archiv selbst (DataCore, englische und deutsche Lokalisierung) — gibt es nur auf dem Betreiber-Rechner, deshalb Schiene B. Offline: --roh <datei.json.gz> mit einem Rohauszug derselben Changelist (geschrieben mit --roh-schreiben)',
  },
  {
    id: 'datamine:paints',
    npm: 'datamine:paints',
    script: 'scripts/datamine-ship-paints.mjs',
    rail: 'B',
    checks:
      'zieht je Hangar-Schiff die Lackierungen mit ihren Palettenfarben A/B/C nach src/data/ship-paints.json und reisst, wenn der Leser kein Schiff oder keine Lackierung findet',
    env: 'Data.p4k: oeffnet das Archiv selbst (DataCore + englische Lokalisierung) — gibt es nur auf dem Betreiber-Rechner, deshalb Schiene B',
  },
  {
    // Kein Datenlauf, aber dieselbe Umgebung: Zugang, den es nur auf dem
    // Betreiber-Rechner gibt. Anlass: 20261029123218 (Profil-Views fuer
    // Anonyme beschreibbar, Ursache Supabase-Standardrechte) und
    // 20261030100000 (Rechte nur nach Bedarf). Vorgefuehrt rot gegen den
    // Live-Stand vor der Migration, gruen gegen die lokale Replik danach.
    id: 'verify:db-rights',
    npm: 'verify:db-rights',
    script: 'scripts/verify-db-rights.mjs',
    rail: 'B',
    checks:
      'die wirksamen Datenbankrechte von anon, authenticated und PUBLIC (Tabellen, Views, Sequenzen, Funktionen, Spalten, Schemas, Standardrechte fuer neue Objekte, Rollenattribute) gehen nicht ueber supabase/rights.expected.json hinaus (sonst FEHLER), fehlende Soll-Rechte sind WARNUNG, benannte Ausnahmen tragen ihren Anlass (Zombie-Waechter), Klinke fuer die Zahl der geprueften Objekte',
    env:
      'Netz: fetch() gegen https://api.supabase.com (Management API, POST /v1/projects/<ref>/database/query/read-only, Abfrage aus supabase/rights.snapshot.sql) mit SUPABASE_ACCESS_TOKEN aus der Umgebung — ein persoenliches Zugriffstoken des Betreibers, das es weder im Build-Container noch in CI gibt, deshalb Schiene B. Ohne Token: Exit 2 "nicht geprueft", nie still gruen. Offline: --snapshot <datei> mit dem JSON-Ergebnis derselben Abfrage.',
  },
  {
    // Anlass: Gesamtaudit 05.11.2026. Edge Functions rollt kein Workflow aus,
    // und Repository und Anlage wichen voneinander ab (Einzelheiten im Bericht
    // des Audits). Vorgefuehrt rot gegen eine Momentaufnahme der Anlage (Exit 1)
    // und gegen einen flachen Klon (Exit 2, nicht geprueft).
    id: 'verify:functions',
    npm: 'verify:functions',
    script: 'scripts/verify-functions.mjs',
    rail: 'B',
    checks:
      'jede Edge Function aus supabase/functions laeuft auf der Anlage, ihr letzter Commit ist nicht juenger als der letzte Deploy, und verify_jwt entspricht supabase/config.toml (Standard true) — sonst FEHLER; Functions nur auf der Anlage sind WARNUNG; Klinke fuer die Zahl der Functions',
    env:
      'Netz und git: fetch() gegen https://api.supabase.com (Management API, GET /v1/projects/<ref>/functions) mit SUPABASE_ACCESS_TOKEN aus der Umgebung — dasselbe persoenliche Zugriffstoken wie verify:db-rights, das es weder im Build-Container noch in CI gibt — und git log (Kindprozess per execFileSync) fuer den letzten Commit je Function-Verzeichnis; deshalb Schiene B. Ohne Token oder ohne git: Exit 2 "nicht geprueft", nie still gruen. Offline: --snapshot <datei> mit der Function-Liste als JSON.',
  },

  {
    // Anlass: Durchsicht des oeffentlichen Repos (27.11.2026). verify:supply-chain
    // prueft nur die Form eines Pins; ein Commit, der nur in einem Fork liegt,
    // hat dieselbe Form. Vorgefuehrt rot (28.11.2026) mit actions/checkout auf
    // einem Commit dieses Repos und auf dem Kopf von refs/pull/2588 dort
    // (verify:supply-chain dabei gruen; die erste Fassung mit cat-file war
    // fuer den PR-Commit still gruen, weil git ihn nachlud) und mit der
    // WARNUNG am Kommentar "# v4" eines Commits von v5.0.1 (pr-check.yml).
    id: 'verify:action-pins',
    npm: 'verify:action-pins',
    script: 'scripts/verify-action-pins.mjs',
    rail: 'B',
    checks:
      'jeder per Commit-SHA angeheftete Action-Commit aus .github/workflows/ und den Vorlagen liegt auf einem Zweig oder Tag im Repo der Action selbst (sonst FEHLER: Fork-Commit oder geloeschter Stand); ohne Tag am Commit oder mit einer Version im Kommentar, die zu keinem seiner Tags passt, WARNUNG; Klinken fuer Pins und Repos',
    env:
      'git als Kindprozess (execFileSync): holt je Action-Repo alle Zweige und Tags ohne Inhalte (git fetch --filter=tree:0 von github.com/<repo>, Nachladen aus mit GIT_NO_LAZY_FETCH) in ein Zeitverzeichnis -- im Build-Container gibt es weder git noch einen Weg zu github.com, deshalb Schiene B. Den Abruf macht git selbst, das Skript spricht keine Schnittstelle direkt an. Laeuft ausserdem in .github/workflows/pr-check.yml (Job action-pins), wo beides da ist. Ohne git oder bei einem nicht abrufbaren Repo: Exit 2 "nicht geprueft", nie still gruen.',
  },

  // ---------------------------------------------------------------
  // Schiene C — gegen das LAUFENDE Artefakt, nicht gegen Dateien.
  // ---------------------------------------------------------------
  {
    id: 'smoke',
    npm: 'smoke',
    script: 'scripts/browser-smoke.mjs',
    rail: 'C',
    checks:
      'die Leitseiten in einem echten Browser: keine JS-Ausnahme, keine eigene Ressource >= 400, kein CSP-Verstoss (alle drei auch nach dem Aufbau der Seite, waehrend der Proben und in Seiten in einem Rahmen), jedes eigene Stilblatt geladen (auch in Seiten, die eine Probe im Rahmen wieder verlaesst), Leitelement wirklich sichtbar, kein waagerechter Ueberlauf, und die Werkzeuge filtern wirklich; dazu Grossbild: ab 1921 px waechst die Wurzelschrift, Kopfleiste und Logo-Zeichen wachsen im selben Verhaeltnis mit, kein Ueberlauf bis 3840 x 2160',
    env:
      'Netz: laedt die Seiten ueber http gegen das Ziel aus --base/SMOKE_BASE und holt vorab dessen robots.txt per fetch(), um Vorschau- von Live-Build zu unterscheiden. Braucht ausserdem einen laufenden Server UND einen installierten Browser — beides gibt es im Build-Container (node:22-alpine) nicht, deshalb Schiene C statt A. Laeuft im Workflow gegen den frisch gebauten Container (vor dem Push), lokal gegen astro preview oder eine URL. FREMDE Hosts werden abgebrochen und nicht gewertet: CI hat keinen verlaesslichen Weg ins Netz, und der Ausfall eines Dritten ist kein Fehler dieser Seite.',
  },

  {
    id: 'check:hangar-shader',
    npm: 'check:hangar-shader',
    script: 'scripts/check-hangar-shader.mjs',
    rail: 'C',
    checks:
      'kein Bildshader des 3D-Hangars braucht mehr als 16 Texturen (die Grenze von Chrome unter Windows; darueber linkt das Programm dort nicht und sein Material bleibt unsichtbar): auf hoch mit ganzer Hallendeko je gelinktem Programm selbst gezaehlt, kein Programm linkt nicht, die Zeile des Viewers ist da, Klinken fuer Programme und Programme mit Schichttafel. Dazu die Freigabe der Bilder nach dem Hochladen (13.11.2026, rund 1 GB Arbeitsspeicher in der hohen Stufe): der Viewer verlangt auf dem gefahrenen Weg kein freigegebenes Bild noch einmal (sonst zeigte die Flaeche eine Farbe statt ihrer Karte), und er gibt mindestens so viele Bilder frei wie die Klinke. Dazu die Freigabe der Geometrie der Halle nach dem Hochladen (13.11.2026, 159 MB Arbeitsspeicher in der hohen Stufe): auf dem gefahrenen Weg liest niemand einen freigegebenen Puffer noch einmal (sonst rechnete er mit einem leeren), und der Viewer gibt mindestens so viele MB frei wie die Klinke. Dazu die Shader der Vollbildpaesse (13.11.2026): Verdeckung, Entrauscher und Schein sind vorab im Hintergrund uebersetzt, das Probebild zeichnet jeden Pass mit einem Programm, das es vorher schon gab (sonst steht die Seite beim Laden 1,2 s, und kein Bild sieht anders aus). Dazu die Hallen fester Groesse (14.11.2026, mit --ship und einem Schiff ihrer Groesse, etwa anvl-carrack fuer die Large-Halle): dort gibt es keine Hallendeko, der Lauf erkennt die Halle an der Zeile zu ihrem eigenen Aufzug und am geholten Modell und wertet gegen ihre eigenen Klinken aus (KLINKE_FEST); eine Halle ohne Eintrag ist ein FEHLER. Wechselt --wechsel die Halle (anvl-carrack von der Gladius aus), wertet der Lauf jede Halle fuer sich: den Stand vor dem Wechsel gegen die Klinken der ersten, was danach kam, gegen die der neuen; FEHLER, wenn die Seite fuer das Schiff eine andere Halle nennt und die Buehne nicht wechselt. Dazu das Lichtgitter der Hallen fester Groesse (15.11.2026): Die Buehne liest nach dem Laden an den Uniformen, die der Hallenshader liest, die dunkelste Stelle ihres Lichtgitters zurueck und meldet sie; der Lauf haelt sie gegen die Klinke grund der Halle (nur mit dem Grundlicht steht in jeder Zelle Licht, ohne es stehen Waende und Decke im Schwarz). FEHLER, wenn die Zeile fehlt, das Gitter nicht geladen ist oder seine dunkelste Stelle unter der Klinke liegt. Dazu die gedaempften Lampen (15.11.2026): Die Buehne zaehlt nach dem Laden an der Staerke, mit der Rangfolge und Lichtgitter gerechnet haben, die Lampen, die sie schwaecher gehoben hat als die Halle, und nennt die Zahl in ihrer Zeile zu den Spiellampen; der Lauf haelt sie gegen die Klinke gedaempft der Halle (in der Large-Halle die Lampen in den Kabinen der Frachtaufzuege, mit der vollen Staerke brennt ihr Boden aus). FEHLER, wenn die Zeile fehlt, die Zahl unter der Klinke liegt oder die Buehne einer Halle ohne diese Klinke gedaempfte Lampen meldet. Dazu die Hauptstrahler (18.11.2026): Die Buehne nennt in derselben Zeile, wie viele Lampen sie als Hauptstrahler gestellt hat (Farbe zu Weiss gemischt, Staerke nach der Seite der Landeflaeche); der Lauf haelt die Zahl gegen die Klinke strahler der Halle (in der Large-Halle die sechs Fluter unter der Decke, ohne die Einstellung steht das Schiff tuerkis und ohne Form da). FEHLER, wenn die Zeile fehlt, die Zahl unter der Klinke liegt oder die Buehne einer Halle ohne diese Klinke Hauptstrahler meldet. Dazu die schaerferen Schiffskarten (29.11.2026, Paket Q4): steht das Schiff, meldet der Viewer je Schiff eine Zeile zu den Karten mit 2.048 px; FEHLER, wenn sie fehlt, wo Zwillinge laden, wenn nicht jede Karte mit Fassung getauscht ist, eine nicht laedt, die Liste nicht kommt oder der Tausch abbricht',
    env:
      'Browser und laufender Server: laedt <base>/hangar.html in einem installierten Chromium mit Software-WebGL und vorgetaeuschter Grafikkarte (sonst zeigt die Seite ihren Rueckfall) und wartet, bis die Hallendeko steht (in einer Halle fester Groesse: ihr Aufzug), das Schiff auf dem Feld steht und die Halle ruht: 10 Abfragen im Abstand von 2 s ohne neues Programm, neue Textur, neuen Puffer, neue Zeile des Viewers oder Datei unterwegs (in Software-WebGL einige Minuten; bis 14.11.2026 feste 20 s nach der Hallendeko, auf einem langsamen Rechner 4 falsche FEHLER). Kommt die Halle in 15 min nicht zur Ruhe, ist das ein HINWEIS, und die Klinken werten einen Zwischenstand aus. Beides gibt es im Build-Container nicht, deshalb Schiene C. Anlass: Wartungsplatz und Hallendeko waren auf staging unter Windows unsichtbar, waehrend jede Aufnahme mit Software-WebGL (32 Texturen erlaubt) und der Rauchtest (sieht nur den Rueckfall) gruen waren (Krisz, 21.10.2026).',
  },

  {
    // Handy-Halle (03.12.2026, Bildtafel Large-Ausbau Punkt 4, Krisz 28.11.2026 „passt“)
    id: 'check:hangar-telefon',
    npm: 'check:hangar-telefon',
    script: 'scripts/check-hangar-telefon.mjs',
    rail: 'C',
    checks:
      'die Large-Halle am Telefon (390 x 844, Beruehrung): die Garage der Werkhalle hinter dem Tor laedt erst, wenn jemand „Werkhalle“ tippt (der Viewer meldet die Werkhalle auf Abruf mit ganzer Zufahrt, bis zum Tippen holt die Seite keine Datei unter /hangar/werkhalle/), dann einmal (Garage geholt, gebaut, Fahrt hinein, Licht an; zurueck aufs Schiffsfeld und noch einmal hinein ohne neuen Abruf und ohne neue Anfrage); die Fahrt hinein dauert hoechstens WERK_TRIP_TEL.max und die Crew zaehlt hoechstens CREW_ZAHL.telefon.alle, beides aus dem ausgelieferten Viewer gelesen; die Ortsleiste steht vor den Reitern, Schiffsfeld und Werkhalle als Zeichen (hoechstens 48 px, das Wort nur fuer Vorleser, mit Titel); auf dem ganzen Weg kein Fehler der Seite, kein Shaderfehler, kein freigegebenes Bild oder freigegebener Puffer noch einmal verlangt; Selbstauskunft mit Klinke der Pruefpunkte',
    env:
      'Netz: fetch() gegen <base>/build.txt fuer den Stand in der Kopfzeile (ohne ihn nennt sie keinen). Browser und laufender Server: laedt <base>/de/hangar.html?ship=anvl-carrack in einem installierten Chromium im Telefonformat mit Software-WebGL und vorgetaeuschter Grafikkarte (sonst zeigt die Seite ihren Rueckfall) und tippt die Ortsleiste an; rund fuenf Minuten in der Cloud. Braucht einen Vorschau-Bau mit Hangar (STAGING=1) hinter einem Server; staging selbst laesst nur Tester ein. Beides gibt es im Build-Container nicht, deshalb Schiene C.',
  },

  {
    id: 'check:staging',
    npm: 'check:staging',
    script: 'scripts/check-deployed.mjs',
    rail: 'C',
    checks:
      'die Vorschau-Domain liefert wirklich den zuletzt gebauten Stand aus (dist/build.json gegen origin/staging) und traegt einen Vorschau-Build, keinen Live-Build',
    env:
      'Netz: fetch() gegen <base>/build.json; weist der Bot-Schutz das ab (401/403/429), gegen <base>/build.txt (derselbe Stempel unter einer Endung, die Cloudflare als statisch fuehrt); kommt /build.txt aus Cloudflares Zwischenspeicher, zaehlt die Antwort nicht. Kindprozess + git: execFileSync("git", ["rev-parse", …]) ermittelt die Soll-Kennung — das laeuft auf dem Entwicklungsrechner, NICHT im Build-Container (dort gibt es weder git noch ein Repository, siehe cf58c76). Faellt der Aufruf aus, wird nur berichtet statt geurteilt.',
  },

  {
    id: 'check:headers',
    npm: 'check:headers',
    script: 'scripts/check-headers.mjs',
    rail: 'C',
    checks:
      'die AUSGELIEFERTEN Antworten (eine je location-Block, 200, 301, auf der Vorschau 302, live 404) tragen Strict-Transport-Security, Content-Security-Policy, X-Frame-Options, X-Content-Type-Options und Referrer-Policy; die Richtlinie steht auf Hashes statt \'unsafe-inline\' (sonst ist nginx auf den Rueckfall gefallen), ohne \'unsafe-eval\', * und reine Schema-Quellen in script-src, mit default-src, object-src \'none\' und base-uri/frame-ancestors \'self\' oder \'none\', und jedes Inline-Skript der ausgelieferten HTML-Antworten hat seinen Hash in der Richtlinie genau dieser Antwort',
    env:
      'Netz: fetch() gegen <base>/… mit redirect:"manual" (die Kopfzeilen der 301/302 selbst zaehlen) — nur eine laufende Seite zeigt, was Cloudflare und nginx wirklich ausliefern, deshalb Schiene C. Dieselbe Cloudflare-Sperre gegen Rechenzentrums-IPs wie bei check:gate (401/403/429): --weich macht daraus eine WARNUNG, vom Entwicklungsrechner aus laeuft es streng. ZWEI ZIELE, wie check:staging/check:live beim selben Pruefer: npm-Skript check:headers fragt die Vorschau, check:headers:live die Live-Domain. Nur die Vorschau laeuft im Workflow mit (deploy-staging.yml, dort kommt der Runner durch). Vor verse-base.com sperrt Cloudflare den Runner nicht bloss, es antwortet auch SELBST — in Lauf 41294060039 kamen 10 von 14 Stichproben mit 403 zurueck und die vier uebrigen vom Cloudflare-Rand statt von nginx, was drei falsche FEHLER ergab. --weich deckt das nicht ab (es entschuldigt nur, was gar nicht durchkommt), deshalb ist der Schritt am 01.11.2026 aus deploy-image.yml entfernt worden und check:headers:live laeuft von Hand.',
  },

  {
    // Neuzugang (22.12.2026): Gegenstueck zu verify:3d-schalter an der
    // laufenden Seite, nach jedem Live-Deploy von hier aus.
    id: 'check:3d-aus',
    npm: 'check:3d-aus',
    script: 'scripts/check-3d-aus.mjs',
    rail: 'C',
    checks:
      'die laufende Seite liefert keine oeffentlichen 3D-Modelle aus: der Stempel nennt public3d:false, die bekannten alten Adressen (Schiffsnetz mit und ohne Kennung, Hologramm-Betrachter, Item-Betrachter, Modell-Liste mit und ohne Kennung, gemessen am 22.12.2026 auf verse-base.com) und ein Item-Modell im Speicher antworten nicht mit 200, Datenblatt und Item-Seite (EN und DE) antworten mit 200 ohne 3D-Verweis, das Datenblatt traegt seine Konsolendaten ohne Modell-Adresse, und 2D bleibt (Bildliste der Werkbank und ein Vorschaubild im Speicher antworten mit 200); Klinke fuer gefragte Adressen',
    env:
      'Netz: fetch() gegen die laufende Seite und den Speicher items.verse-base.com, deshalb Schiene C. npm-Skript fragt die Live-Domain; gegen die Vorschau mit --base und --cookie (Ausweis des Testpilot-Tors). Vor dem Deploy und solange die Einstellung des Speichers fehlt, ist es rot: so wurde es am 22.12.2026 vorgefuehrt (14 FEHLER gegen den Stand bc94ef0, die 2D-Proben gruen). Vom Entwicklungsrechner aus fahren; aus Rechenzentren sperrt Cloudflare (siehe check:headers).',
  },

  {
    id: 'check:gate',
    npm: 'check:gate',
    script: 'scripts/check-gate.mjs',
    rail: 'C',
    checks:
      'die AUSGELIEFERTE Zugriffskontrolle des Testpilot-Tors: gesperrte Stichproben aus dist/ antworten ohne Cookie mit 302 auf /gate.html mit no-store und ohne Cache-Zeit, /pilot/<handle>?probe=1 behaelt Pfad und Query als next=, jeder Eintrag der Ausnahmeliste aus nginx/default.conf antwortet mit 200, /build.json traegt eine Commit-Kennung (D-07) und /build.txt dieselbe mit Cache-Control no-cache, ein gewuerfelter Wert in der Bypass-Kopfzeile oeffnet das Tor NICHT (T-14-56/T-14-57), und mit dem echten Bypass traegt die Antwort Cache-Control private',
    env:
      'Netz: fetch() gegen <base>/…, redirect:"manual" (der 302 muss SICHTBAR bleiben, nicht gefolgt werden) — dieselbe Cloudflare-Sperre gegen Rechenzentrums-IPs wie bei check:staging (401/403/429), deshalb --weich im Workflow, streng vom Entwicklungsrechner aus. Sonst beruehrt es nichts ausserhalb der Umgebung: die Stichproben kommen ausschliesslich aus dist/ und aus dem Text von nginx/default.conf, nicht aus einer zweiten, handgepflegten Liste.',
  },

  // ---------------------------------------------------------------
  // Werkzeuge — keine Pruefer, brauchen `why`.
  // ---------------------------------------------------------------
  {
    id: 'audit-typo-motion',
    script: 'scripts/audit-typo-motion.mjs',
    rail: null,
    checks: 'zaehlt Schriftgrade, Laufweiten und Uebergaenge im Quellbestand',
    why: 'Erhebungswerkzeug aus Phase 2 (Grundlage der Skala), kein Pruefer — es faellt kein Urteil und hat bewusst keinen Exit-Code',
  },
  {
    id: 'measure-hangar-cockpit',
    script: 'scripts/measure-hangar-cockpit.mjs',
    rail: null,
    checks: 'misst je Schiffsmodell eines Ordners, wie viele Blicke durch das Haubenglas auf eine Rueckseite treffen (hohl) und wie viele dahinter in die Halle gehen (durch)',
    why:
      'Erhebungswerkzeug fuer .planning/notes/hangar-cockpit-hohl.md (Krisz, 29.10.2026: Gladius von innen hohl): vergleicht Rohexport und Web-Fassung auf dem PC, auch ausserhalb von dist/. ' +
      'Dieselbe Rechnung (scripts/lib/cockpit-rays.mjs) prueft verify:hangar-cockpit als Tor gegen die ausgelieferten Modelle.',
  },
  {
    id: 'measure-hangar-innenlage',
    script: 'scripts/measure-hangar-innenlage.mjs',
    rail: null,
    checks: 'misst je begehbarem Innenraum (oder je Container eines Rohexports), wie viele Dreiecke ausserhalb des Rumpfs liegen, und sucht den Versatz, mit dem er hineinpasst',
    why:
      'Erhebungswerkzeug fuer .planning/notes/hangar-innenlage.md (Krisz, 30.10.2026: Innenraeume dabei, jedes Schiff innen und aussen ansehen): Roentgenbilder zeigten Innenraeume, die aus dem Rumpf ragen. ' +
      'Laeuft auf dem PC auch gegen Rohexporte (--roh), um die Lage der Container zu klaeren. Dieselbe Rechnung (scripts/lib/hangar-lage.mjs) prueft verify:hangar-lage als Tor gegen die ausgelieferten Modelle.',
  },
  {
    id: 'measure-hangar-inseln',
    script: 'scripts/measure-hangar-inseln.mjs',
    rail: null,
    checks: 'sucht je Rumpf (oder je Rohexport) Teile, die mehr als 1 m vom Rumpf getrennt ausserhalb seines Huellquaders in der Luft haengen, und nennt Material und (roh) Knotenpfad',
    why:
      'Erhebungswerkzeug fuer .planning/notes/hangar-inseln.md (Krisz, 30.10.2026: jedes Schiff innen und aussen ansehen): Hornet-Fluegelwaffen, ein Feuerloescherschrank ueber dem Avenger und Kleinteile unter der 300i-Reihe hingen frei in der Luft. ' +
      'Laeuft auf dem PC auch gegen Rohexporte (--roh, --mit-ausgeblendet), um zu sehen, ob der Bau ein verbindendes Teil weglaesst. Dieselbe Rechnung (scripts/lib/hangar-lage.mjs) prueft verify:hangar-lage als Tor gegen die ausgelieferten Modelle.',
  },
  {
    id: 'verify-hardpoints',
    script: 'scripts/verify-hardpoints.mjs',
    rail: null,
    checks: 'vergleicht Huellenmasse und Komponentenzahlen der Hardpoint-Extraktion gegen unabhaengige Quellen',
    why:
      'HEUTE ein Bericht, kein Pruefer: kein process.exit, kein npm-Skript, und der Ground-Truth-Pfad fuer Teil C zeigt in ein geloeschtes Sitzungsverzeichnis. ' +
      'Wird in Stufe 1c zum Schiene-B-Pruefer umgebaut (Exit-Logik ab Huellen-Verwechslung, Pfad nach .cache/) — die heutigen 34 Verdachtsfaelle muessen davor einzeln beurteilt werden.',
  },
  {
    // Anlass: Live lief auf dem Free-Plan ohne ein einziges Backup
    // (docs/betrieb/datenbank-backup.md). Vorgefuehrt rot am 05.11.2026 mit
    // sechs Gegenproben (ohne vorbereitung.sql, ohne zusatz.sql, eine Zeile
    // entfernt, Rolle ohne BYPASSRLS, Klinke, falsches Projekt); die Sonde
    // probe-backup.yml fuehrt drei davon in jedem Lauf erneut vor
    // (Pruefsumme, Inhalt der Probe, Katalog).
    id: 'verify:backup',
    npm: 'verify:backup',
    script: 'scripts/verify-backup.mjs',
    rail: null,
    checks:
      'eine Datenbanksicherung ist vollstaendig (jede Tabelle der Quelle mit Datenblock, eigene Tabellen in schema.sql, eigene Trigger und Policies in auth/storage sowie die Realtime-Publikation in zusatz.sql, Klinken fuer Konten, Tabellen und Katalogobjekte) und ihre Wiederherstellung gleicht der Quelle (sha256 jeder Datei gegen das Manifest, jedes Katalogobjekt samt Rechten und Policies, Zeilenzahl und sortiert gehashter Inhalt je Tabelle, Sequenzstaende)',
    why:
      'Pruefer ohne Torkette: er braucht einen frischen Dump und eine wiederhergestellte Probe, die es nur im Backup-Lauf gibt (scripts/backup/lauf.sh — taeglich im privaten Backup-Repo gegen Live, bei jeder Aenderung an Skripten oder Migrationen in .github/workflows/probe-backup.yml gegen eine erfundene Quelle). ' +
      'Dort urteilt er per Exit-Code, und ohne Gruen entsteht kein Archiv. Ohne Argumente Exit 2 "nicht geprueft". Liest nur Dateien.',
  },
];

/** Die Strecken einer Schiene, in Laufreihenfolge. */
export const rail = (r) => CHECKS.filter((c) => c.rail === r);

/** Strecken, die momentan ausgesetzt sind — Schuldenposten, immer sichtbar. */
export const disabled = () => CHECKS.filter((c) => c.disabled);

/** Was tatsaechlich laeuft: die Schiene ohne ihre ausgesetzten Strecken. */
export const plan = (r) => rail(r).filter((c) => !c.disabled);
