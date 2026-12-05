# scripts/probes — Einmal-Sonden gegen die Data.p4k und die gerenderte Seite

Diese Skripte sind **keine** Teil der Build-Kette und werden von keinem `npm run`-Ziel
aufgerufen. Sie sind Untersuchungswerkzeuge: einmal geschrieben, um eine konkrete Frage
zu beantworten, und hier abgelegt, damit die Antwort reproduzierbar bleibt. Die meisten
fragen die Spieldaten; eine Sonde (seit Phase 12) misst stattdessen gegen die
**gerenderte Seite** in einem echten Browser — dieselbe Erweiterung, die
`scripts/browser-smoke.mjs` fürs Rauchtesten schon vollzogen hat.

| Skript | Frage, die es beantwortet | Ergebnis liegt in |
|---|---|---|
| `census.mjs` | Was steckt überhaupt in der Data.p4k? Alle Record-Typen, Zählungen, Feldformen. | [`.planning/archiv/spieldaten-bestandsaufnahme.md`](../../.planning/archiv/spieldaten-bestandsaufnahme.md) |
| `dustdevil-all.mjs` | Wie viel lässt sich über **ein** Item aus den Spieldaten wirklich zusammentragen? | [`.planning/archiv/spieldaten-dustdevil-referenz.md`](../../.planning/archiv/spieldaten-dustdevil-referenz.md) |
| `recipe.mjs` | Wie hängen `CraftingBlueprintRecord` und Materialien zusammen? | — (nur Konsolenausgabe) |
| `mining-locview-messung.mjs` | Halten die neun 🧪-backstop-Zusicherungen der Fundort-Ansicht (Phase 12, UI-SPEC „UI Considerations") am GERENDERTEN Bildpunkt — Spurenzeilen-Kontrast in beiden Farbmodi, Kopf-/Zeilenhöhen, Bildlauf, Dreifach-Überlagerung auf der Kachel? Braucht `playwright-core` + einen installierten Chrome/Edge gegen eine echte Vorschau. | [`.planning/phases/12-fundorte-in-der-mining-werkbank-anklickbar/12-03-SUMMARY.md`](../../.planning/phases/12-fundorte-in-der-mining-werkbank-anklickbar/12-03-SUMMARY.md) |
| `schiffskarte-messung.mjs` | Haelt die Schiffs-Detailseite (Phase 14, „Schiffs-Datenkarte entstapeln") die Hoehen-Sperrklinke (Carrack bei 1280×720 dunkel ≤ 4.200 px), die Sprungleisten-Backstops bei 360 px und den Kontrast des Kapitel-Zahl-Chips — am gerenderten Bildpunkt, in drei aus den Daten gewaehlten Schiffen, zwei Sprachen, zwei Breiten, zwei Farbmodi? `--baseline` reproduziert stattdessen nur die Ausgangsmessung (kein Urteil). Braucht `playwright-core` + einen installierten Chrome/Edge gegen eine echte Vorschau. | [`.planning/phases/14-schiffs-datenkarte-entstapeln/14-01-SUMMARY.md`](../../.planning/phases/14-schiffs-datenkarte-entstapeln/14-01-SUMMARY.md) und spaeter [`14-04-SUMMARY.md`](../../.planning/phases/14-schiffs-datenkarte-entstapeln/14-04-SUMMARY.md) |
| `schiffskonsole-messung.mjs` | Belegen die drei bindenden Punkte P-1/P-2/P-3 aus `16-UI-SPEC.md` § 3a (Phase 16, „Das Schiff ist die Navigation") am ARTEFAKT statt aus der Konfiguration: `--census` (kein Browser) zaehlt am ausgelieferten `#holodata` in `dist/`, rechnet drei P-3-Varianten aus der Quelle nach und prueft sie gegen; ohne `--census` misst sie am gerenderten Bildpunkt (Fuellgrad, Markergroesse, Dauerlabels, Buehnenbreite) gegen einen laufenden Vorschau-Server. Braucht `playwright-core` + einen installierten Chrome/Edge fuer den Browser-Teil. | [`16-01-SUMMARY.md`](../../.planning/phases/16-das-schiff-ist-die-navigation/16-01-SUMMARY.md) |
| `missionsorte-messung.mjs` | Wie viele der 1.347 Missionsfamilien in `src/data/missions.json` tragen eine Ortsangabe (Phase 18, „Missionen wissen, wo sie spielen"), und wie sieht der Ortskatalog/die Token-Haeufigkeit aus? Liest AUSSCHLIESSLICH die committete `missions.json` — kein p4k, kein Browser, keine lokale Spielinstallation noetig. Erste Sonde des Bestands, die nur ein committetes Artefakt liest. | [`18-01-SUMMARY.md`](../../.planning/phases/18-missionen-wissen-wo-sie-spielen/18-01-SUMMARY.md) |
| `hangar-waffentausch.mjs` | Laesst sich eine Waffe im 3D-Hangar wirklich tauschen? (A) Haelt der rohe Schiffsexport in `.cache/hangar-src/ships/` die `hardpoint_*`-Knoten mit der Serienwaffe als eigenem Teilbaum? (B) Laesst sich eine einzelne Waffe per StarBreaker `entity export` als eigenes Modell holen, und wo liegt ihr Ursprung? Braucht StarBreaker + `Data.p4k` und den Rohexport aus `extract-hangar-sources.mjs`; schreibt nur in den gitignorierten Cache. | — (nur Konsolenausgabe; Grundlage fuer den Waffentausch im Hangar) |
| `hangar-last-messung.mjs` | Was kostet der 3D-Hangar beim Laden und je Bild? Zählt am echten Browser: Download je Gruppe (Halle, Schiff, Requisiten, three.js …), Zeit bis zum ersten Bild, Sperrzeiten des Hauptfadens, Grafikspeicher nach Art (Texturen, Geometrie, Zielbilder), Shaderprogramme, Zeichenaufrufe und Dreiecke je Bild, Rechenzeit je Bild. `--grafik hoch\|mittel\|niedrig\|auto`, `--telefon` (Handyformat), `--netz <Mbit>` (gedrosselte Leitung), `--soft` (Software-WebGL: Mengen stimmen, Zeiten nicht), `--headed` (sichtbares Fenster: Zeiten und Takt nur so; ohne Fenster rechnet der Browser auf Prozessoren mit E-Kernen als Hintergrundarbeit und war am 13.11.2026 um das Zweieinhalbfache zu langsam), `--ersetze /assets/…=<datei>` (liefert eine lokale Datei statt der ausgelieferten, um eine Änderung vor dem Bau gegen staging zu messen; mehrfach, jeder Pfad einmal). Braucht `playwright-core` + Chrome gegen eine Vorschau, die mit `STAGING=1` gebaut ist. Schwester: `hangar-gpu-messung.mjs` misst die Zeit der Grafikkarte je Durchgang. | — (Konsolenausgabe, `--json` schreibt die Zahlen in eine Datei) |
| `klebeleisten-messung.mjs` | Liegt irgendwo eine klebende Leiste unter einer anderen (Anlass 24.11.2026: die Hersteller-Sprungleiste der Rüstungs-Sets klebte bei `top:0` hinter der Kopfleiste)? Nimmt aus `dist/` jede Seite der obersten Ebene und je Unterordner zwei, bringt in vier Fenstergrößen jede am Fenster klebende Leiste zum Kleben und misst per `elementFromPoint`, ob sie unter einer anderen liegt oder eine zudeckt; trägt sie Sprunglinks, prüft sie, ob die Ziele unter den Leisten verschwinden. `--seiten`, `--fenster`, `--bilder <ordner>` (Bild je Befund), `--json`. Braucht `playwright-core` + Chrome/Chromium gegen eine laufende Vorschau. | — (Konsolenausgabe; Ergebnis im PR der Sprungleiste) |

Aufruf, jeweils aus dem Projektwurzelverzeichnis:

```
node scripts/probes/census.mjs
node scripts/probes/mining-locview-messung.mjs --base http://localhost:4321
node scripts/probes/schiffskarte-messung.mjs --base http://localhost:4321 --baseline
node scripts/probes/schiffskonsole-messung.mjs --census
node scripts/probes/schiffskonsole-messung.mjs --base http://localhost:4321
node scripts/probes/missionsorte-messung.mjs
node scripts/probes/hangar-waffentausch.mjs --ship aegs-gladius --gun ndb-30-repeater
node scripts/probes/hangar-last-messung.mjs --base http://localhost:4391 --grafik hoch --headed
node scripts/probes/klebeleisten-messung.mjs --base http://localhost:4321 --bilder .cache/kleb
```

Die datengetriebenen Sonden lesen über `scripts/lib/p4k.mjs` und `scripts/lib/datacore.mjs`
direkt aus der installierten `Data.p4k` und schreiben **nichts** in den Arbeitsbaum — die
Ausgabe geht auf die Konsole und wurde von Hand in die obigen Dokumente übernommen. Die
seitengetriebene Sonde startet stattdessen einen echten, installierten Browser gegen eine
laufende Vorschau (kein Bau-Container hat einen Browser) und liest Bildpunkte über `sharp`;
auch sie schreibt nichts in den Arbeitsbaum.

Nach einem Spiel-Patch bzw. einer Layout-/Farbänderung geben sie andere Zahlen aus. Das
ist der Zweck: die Dokumente tragen ihren Stand im Kopf, und ein erneuter Lauf zeigt, was
sich verschoben hat.
