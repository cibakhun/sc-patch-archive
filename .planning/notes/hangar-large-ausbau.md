# Übergabe: Large-Halle ausbauen (Crew, Weg zur Werkhalle, Bedienung, Handy)

Stand 2026-11-28, aus dem Thread „Hangar auf die nächste Stufe bringen“ (läuft seit 13.11., wird nach Krisz' Regel für schlanke Threads hier beendet).

## Auftrag

Krisz, 28.11.2026 20:20 UTC, Kommentar zu Punkt 12 der Entscheidungsliste („Soll die Large-Halle als Nächstes ausgebaut werden (Crew, Weg zur Werkhalle, Bedienung, Handy)?“):

> ja, zeig bild

Also: **zuerst ein Bild** des geplanten Ausbaus, dann bauen. Seine Regel seit 08.11.2026: kein größerer Hangar-Bau ohne Sichtfreigabe.

## Was die vier Punkte meinen (Stand meiner Planung, vor dem Bild am aktuellen staging prüfen)

1. **Crew:** Arbeiter am Schiff wie früher in der Revel-&-York-Halle (`opts.crew`, CREW_* im Viewer), jetzt in der Industriehalle `util-lrgtop` an den Wartungsplätzen und Arbeitsszenen (PR #397, `WORK_DEKO_FEST`).
2. **Weg zur Werkhalle:** Die Werkhalle für Bodenfahrzeuge (WERK im Viewer) hängt baulich an der Westnische der alten R&Y-Halle. In der Large-Halle fehlt ein sichtbarer Weg dorthin (Tor, Fahrt, Ortsleiste „Werkhalle“).
3. **Bedienung:** Oberfläche auf die feste Halle abstimmen (Tafeln, Ortsleiste, Leitstand-Schirm `HALL_LEIT['util-lrgtop']`, Hinweise). Bekannte Kleinigkeiten: falscher Konsolenhinweis „Monitore des Pults bei …“, Meldung zum verlorenen Kontext halb hinter der Erstbesuch-Hilfe, Hinweiskarte „1/3“ verdeckt lange Schiffsnamen und den Kopf der Loadout-Tafel (an den Politur-Thread gemeldet).
4. **Handy:** leichtere Stufe der Large-Halle fürs Telefon (lite/furniture/patch in `HallConfig`), zusammen mit dem Handy-Thread.

Danach dieselben Schritte für XL, Medium und Small.

## Wo der Stand liegt

Pfade unter `/mnt/project-files/…` liegen in der Projektablage, Pfade unter `G:\…` auf Krisz' PC, die Memory-Dateien im Projekt-Memory: alles nur lokal, nicht im Repo. Wer sie nicht erreicht, findet den Bau selbst vollständig im Repo (Viewer, Tor, diese Notiz).

- Projekt-Memory: `hangar-hallen-offen.md` (Status, Reihenfolge, PC), `hangar-hallen-ausbau.md` (Architektur `HALL_OF_SIZE`, `HALL_FEST`, Bildgalerie), `hangar-hallen-review-lehren.md` (vor jedem Hallen-PR lesen), `hangar-werkhalle*.md`, `hangar-handy-*.md`, `hangar-politur*.md`.
- Letzte Urteile: WINDOWS #159 und #164 behoben (PR #419). Bilder vom 24.11.: `/mnt/project-files/hangar-naechste-stufe/urteil-2026-11-24/`.
- Seit dem 24.11. haben andere Threads am Hangar weitergebaut (u. a. gemeinsame Bildablage der Hallen, Import-Map, Layout-Grenzen; staging bad045f2 am 28.11.). Vor dem Bild den aktuellen Stand lesen.

## Regeln für den neuen Thread

- Bild zuerst, Bau erst nach Krisz' Ja. Bilder an echter Grafik rendern (PC, headless Chrome mit ANGLE D3D11; Werkzeuge in `G:\Projects\games\Star Citizen\sc-patch-archive-hallen\.cache\sicht\`). Der Worktree `-hallen` dient dem Politur-Thread als Vorschau auf 4391: dort nicht neu bauen, ohne Bescheid zu sagen.
- Draft-PR sofort, Reviews nach Krisz' Arbeitsregeln (Opus-Schleife mit frischem Reviewer bis sauber, dann CodeRabbit), Build und Gate vor jedem Push, Hangar immer auch mit `STAGING=1`, vor der Fertig-Meldung `npm run check:hangar-shader -- --base …` (16 Texturen je Shader unter Windows).
- Erster Commit: diese Übergabe nach `.planning/notes/hangar-large-ausbau.md`, damit der Stand im Repo liegt.

## Stand 2026-11-28 (neuer Thread „Large-Halle ausbauen“)

- Bildtafel an Krisz am 28.11.2026 21:30 UTC: `/mnt/project-files/hangar-large-ausbau/entwurf/large-ausbau-entwurf.jpg` (Quelle `tafel.html`, Einzelbilder in `roh/`, Werkzeug in `../werkzeug/`). Gerendert in der Cloud (SwiftShader, mittlere Grafik) aus einem STAGING=1-Bau von staging bad045f2, Entwurfsstücke für das Bild hineingestellt.
- Krisz, 28.11.2026 22:34 UTC: „passt“. Gebaut wird, was die Tafel zeigt:
  1. **Weg zur Werkhalle:** Die Drohnenbucht West der Large-Halle (Tunnel x −53 … −72, Mitte z 40) wird die Zufahrt. Die Garage `ht-garage-lrg` steht hinter ihrer Stirnwand (Torebene x −72, Achse z 40), die Kamera fährt durch den Tunnel und die Tür hinein und dieselbe Fahrt zurück. Bodenfahrzeuge laden die Large-Halle statt der alten Halle von Revel & York. Schild „Werkhalle“ statt „Drone Repair“, Pfeile am Boden, Licht am offenen Tor.
  2. **Bedienung:** Überfahren nennt den Tunnel, ein Klick fährt hinein; „Werkhalle“ in der Ortsleiste nimmt denselben Weg. Hinweise und Meldungen überdecken sich nicht mehr; der falsche Konsolenhinweis „Monitore des Pults …“ fällt weg.
  3. **Crew** an Fracht, Munition, Betankung und Tunnel (Vorschlag hoch 14, mittel 10, Handy 4, vorher Bildrate messen).
  4. **Handy:** leichtere Large-Halle, Orte als Zeichen vor den Reitern, Test auf Krisz' iPhone.
- Vermessen (Koordinatenkarten der Halle, Hallenmeter, Feldmitte 0): Tunnelboden y −0,25 (Hallenboden 0 endet bei x ≈ −53), Seitenwände ab 2 m bei z 32,1 und 47,9, unten Bänke bis z 34,5 und 45,5; Stirnwand x −71,0, Tür darin bis x −71,8 vertieft, z 35,6 … 44,6, y bis 3,9; dahinter Rückplatte x −71,94, Außenhaut x −72, dahinter nichts.

## Stand 2026-11-29 (PR #498)

- PR #498 (Zweig `claude/project-thread-mp54kl`, Entwurf nach `staging`) baut die Punkte 1 und 2 der Tafel: Zufahrt zur Werkhalle und die Bedienung dazu. Crew (3) und Handy (4) folgen als eigene PRs, weil beide eine Messung am PC bzw. am iPhone brauchen und dieser Thread kein Gerät erreicht.
- Kern: `WERK_ORTE['util-lrgtop']` und `werkOrt(id)` in `assets/hangar-viewer.js` (Versatz der Garage `[-20, -0.25, 40.03]`, Schnitt in der Rückwand, Fahrweg, Mündung, Schild, Pfeile, Torlicht). `stage.ts`: `WERK_SIZE = 'L'`, `StageConfig.werkHalle`. Der Hallen-Shader verwirft den Türquader (`hgDoor`/`hgDoorB`) und alles, was in die Garage ragt (`hgWerkG`).
- Bedienung: Zeigen auf die Mündung nennt sie (nicht, wenn ein Schiff davor steht: 1×1-Pixel-Bild), ein Klick fährt hinein, danach 8 s Sperre bis zum Start der Fahrt. „Werkhalle“ in der Ortsleiste nimmt denselben Weg. Bei verlorener Grafik geht die Hilfe zu und die Hinweiskarte weg.
- Tor: `verify:hangar-hallen [9]` (Schnitt, vier Abschnitte des Fahrwegs × fünf Strahlen, Schild, Torlicht, Pfeile; Sperrklinken in `KLINKE_WERK_FEST`), sechsfach vorgeführt rot. `check:hangar-shader` kennt die Werkhalle (`--ship anvl-ballista`: höchstens 15 Texturen je Shader).
- Geprüft auf a68ae17a in der Cloud: `STAGING=1` Bau + Tor 60 von 60, Live-Bau + Tor 51 von 51. Fünf Opus-Runden, die fünfte ohne Befund. CodeRabbit im zugeteilten Platz 29.11. 07:33 UTC.
- Stand 03.12.: CodeRabbit fand auf 03cfd8e1 zwei kleine Lücken, beide behoben (6c9ea1f3): Ziehen verwirft den Klick (Finger und Stift 12 px Spielraum, Maus 6), und `[9]` zählt Treffer genau auf Wegpunkten, die zwei Strecken teilen (Klinke `zu` 5, Selbstprobe). Sechs frische Opus-Runden, die letzte ohne Befund. staging bis #507 geholt (e7b53948), Vorschau 63 von 63, Live 54 von 54, Shader ok. cubic (Kontingent seit 01.12. wieder da) prüft den ganzen PR.
- Bewusst gelassen: Die Garage (6,6 MB) lädt mit jeder Large-Halle mit; das gehört in den Handy-PR. Die Halle von Revel & York trägt weiter ihre Garage, lädt aber für kein Fahrzeug mehr.
- Nächste Schritte nach dem Merge: neuer Thread mit Zugriff auf den PC. Erst Bildrate der Large-Halle messen (sichtbares Fenster), dann Crew an Fracht, Munition, Betankung und Tunnel (Rig-Crew aus `assets/hangar-crew.js`, Vorschlag hoch 14 / mittel 10 / Handy 4), danach die leichtere Large-Halle fürs Telefon mit Orten als Zeichen und Test auf Krisz' iPhone. Danach XL, Medium, Small genauso.
- Werkzeug für Bilder aus der Cloud (nur lokal, in der Projektablage): `/mnt/project-files/hangar-large-ausbau/werkzeug/` (keeper.mjs mit CDP, lib-render.js). Die 1,8 Mio. Dreiecke der Halle nie in der Seite strahlen (Container stirbt), Klicks als synthetische PointerEvents, Bilder über `toDataURL`.

## Stand 2026-12-03 (Crew an den Szenen)

- PR #498 ist auf staging (89b0296a). Dieser Zweig baut Punkt 3 der Tafel: Crew an Fracht, Munition, Betankung, Wartung und am Tunnel.
- Zahlen je Stufe (`CREW_ZAHL` im Viewer): hoch 14 (8 am Schiff, 6 an den Szenen), mittel 10 (6 + 4), niedrig 4, jedes Telefon 4. Eine Halle ohne Plätze an den Szenen behält ihre 8 am Schiff (hoch und mittel). Fällt die Stufe beim Laufen, sinkt die Zahl mit (`stepDown`).
- Plätze (`CREW_SZENEN` im Viewer, in Rangfolge): zufahrt-nord (Einweiser neben der Mündung), fracht-stapler, munition-ptv, zufahrt-sued, betankung-generator, wartung-kraftwerk. Plätze in einer Zone stehen in deren Raum (rücken mit ihr), die an der Zufahrt in Hallenmetern. Auf mittel fehlen Betankung und Wartung (Zonen der hohen Stufe), also stehen dort die ersten vier.
- Crew-Modul (`assets/hangar-crew.js`): `CREW_SCHIFF` 8 + `CREW_SZENE` 6 Figuren, `setCount(alle, szenen)`; Figuren an den Szenen gehen nicht, sie drehen sich ein und spielen Abläufe aus `WORK` in Folge (`szeneAn`). Wer an den Szenen keinen Platz bekommt, geht ans Schiff, soweit dort unter 8 Platz ist (`crewTeilung`), sonst fehlt er.
- Tor: `verify:hangar-hallen [10]` (jeder Platz frei von Halle und Deko, Boden, außerhalb des Aufzugsfelds, neben der Tunnelfahrt, Gerät am Blickpunkt; Gegenprobe Wand; Zahlen je Stufe über `crewTeilung` und `dekoSteht` des ausgelieferten Codes), `verify:hangar-crew [7]` (Verkabelung, mit Halle und Zufahrt, aus denen `szenenWelt` die Plätze nimmt). Beide vorgeführt rot.
- Im Browser: Der Viewer meldet `[hangar] Crew steht: N am Schiff, M an den Szenen der Halle <id> (P Plätze), größte Abweichung vom Platz A m` bei jeder Änderung (`crewMeldung`): N und M zählen die sichtbaren Figuren, A misst jede Figur an einer Szene gegen ihren Platz ohne `szenenWelt` (`platzMass`: `szenePunkte` und `hallOrigin`). `check:hangar-shader` hält die letzte Zeile gegen 8 am Schiff, A ≤ 0,05 m und die Klinke `crew` der Halle (util-lrgtop 6). Grenzen stehen am Code bei `crewMeldung`. Die Sonde `hangar-last-messung.mjs` druckt die Zeile mit.
- Sichturteil: `.planning/WINDOWS.md` #197 (fixed, Bilder `/mnt/project-files/hangar-large-ausbau/crew/`).
- Gemessen am PC (03.12.2026, 06:57–07:16 MEZ, Vorschau-Bau von 23c7dd55 im Worktree `G:\Projects\games\Star Citizen\sc-patch-archive-crew`, sichtbares Fenster, Carrack, hoch, A = 8 Figuren, B = 14, je drei Läufe im Wechsel): B kostet rund +0,5 ms Hauptfaden je Bild (in Ruhe 12,6 → 13,1 ms, beim Drehen 10,8 → 11,3 ms), +124.800 Dreiecke (+2,8 %), +5 Zeichenaufrufe; Bild der Halle gleich (10,9 / 10,5 s). Logs unter `.cache\crew-messung\` im Hauptcheckout.
- Dabei gefunden: Die Schätzung des Schirmtakts kippte an seinem 240-Hz-Schirm (der Browser ruft dort alle 6 ms) zwischen 6 und 12 ms, der Deckel beim Bedienen sprang von 56 auf 83 Bilder je Sekunde (A und B, B öfter). Behoben in `schirmTakt` (Abstände nach einem gezeichneten Bild zählen nicht), am PC gemessen: Schätzung bleibt bei 6 ms, Drehen 55 Bilder je Sekunde; Tor `verify:hangar [29]`.
- Danach: leichtere Large-Halle fürs Telefon (eigener PR, Test auf Krisz' iPhone).

## Stand 2026-12-03 (Handy-Halle)

- Zweig `claude/project-thread-r2iaqz` baut Punkt 4 der Tafel. Am Telefon (`SMALL` im Viewer):
  - **Ortsleiste als Zeichen vor den Reitern** (`telOrte` in `assets/hangar-overview.js`, CSS in `HangarPage.astro`): Schiffsfeld und Werkhalle als 44-px-Knöpfe mit Titel, das Wort nur für Vorleser; Leitstand nur, wo es ihn gibt.
  - **Fahrt kürzer:** `WERK_TRIP_TEL` (höchstens 4,6 s statt 6,4 s), gemessen 179 m in 4,6 s.
  - **Kleinere Bilder:** Die Halle selbst trägt am Telefon Karten bis 128 px (`HALL_TEL_KANTE`, eigener Loader `hallBildLoader`); Schiff, Werkhalle und Rest bleiben bei `KTX_KLEIN` 256. Nur Grafikspeicher, der Download bleibt (die 128er Stufe steckt in derselben KTX-Datei).
  - **Werkhalle auf Abruf** (`WERK_ABRUF`, `werkLaden`): Die Garage hinter dem Tor (557.300 Dreiecke, 107 Materialien; ohne sie am Telefon 10,5 MB weniger Download, 66 statt 111 bis 140 Shaderprogramme und rund 300 MB weniger Arbeitsspeicher in Seite und Grafikprozess, je zwei Cloud-Läufe) lädt erst, wenn ein Fahrzeug hineinwill. Bis dahin steht nur die Zufahrt (Schild, Pfeile, Torlicht in `werkNach.vorab`), die Stirnwand bleibt zu. Beim ersten Tippen holt `showShip` sie neben dem Fahrzeug, `werkBauen` übernimmt die schon stehende Zufahrt, der Schnitt in der Stirnwand gilt erst mit der eingehängten Garage. Beim Einhängen bekommen die hallenbeleuchteten Materialien die Umgebungskugel der Halle (am Rechner verteilt `captureHallEnv` sie über `R.mats`, als sie schon dort lagen), der Rahmen die Umgebung des Stahls vom Laden der Halle (`stahlVor`), und die festen Schattenkarten der Halle werden mit offenem Schnitt neu gezeichnet. Scheitert das Holen, versucht es das nächste Fahrzeug noch einmal; scheitert das Übersetzen, geht die Garage samt eigenen Karten. Erster Abruf in der Cloud 82 s (Software-Rendering).
  - 4 Arbeiter: `CREW_ZAHL.telefon` stand schon (PR #517).
- **Verworfen: Sichtprobe der Halle.** Ein Skript hat per Sichtprobe im Browser (Würfelbilder von 2.394 erreichbaren Standpunkten, 11 Höhen, Gegenprobe von Zufallsstandpunkten) gesucht, welche Dreiecke der Halle man von nirgends sieht. Ergebnis: 7,9 % (143.633 Dreiecke), fast alles abgewandte Seiten sichtbarer Teile (ein Ring um die sichtbaren hielt 96 %), und trotz dichtem Raster Lücken bis 6 % einer Würfelseite an der Ostwand (knapp über dem Boden und bei 56 m). Zu wenig Gewinn für Löcher im Bild; die Werkzeuge liegen in `/mnt/project-files/hangar-large-ausbau/handy/sichtprobe/` (nicht im Repo).
- Prüfung: `check:hangar-telefon` (Schiene C, gegen einen Vorschau-Bau hinter einem Server): Abruf gemeldet, keine Datei unter `/hangar/werkhalle/` vor dem Tippen, Leiste, Crew, Garage einmal geholt, Zustand nach dem Einhängen (Schnitt offen, Umgebung Halle, 1 Zufahrt), Fahrt hinein unter `WERK_TRIP_TEL.max`, zurück, zweite Fahrt ohne neuen Abruf, keine Freigabe-Fehler.
- Offen: Test auf Krisz' iPhone. Möglicher Folgeschritt: kleinere Hallenbilder auch im Download (eigene 128er-Dateien), dieselbe Handy-Fassung für XL, Medium, Small.
