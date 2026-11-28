# Übergabe: Detailansicht der Items-Werkbank klarer machen

> Ablage: die Übergabe, mit der der Thread „Items-Werkbank übersichtlicher
> machen“ am 28.11.2026 begann; darunter unverändert. Sie beschreibt den Stand
> **vor** dem Umbau. Was daraus wurde (Wege als Knöpfe, Abschnitte
> eingeklappt, Seite steht am Schreibtisch, Schadensart als Zeichen,
> 3D-Raster für Pistolen), steht im Commit und in der PR dazu. Pfade auf
> `G:\` und `/mnt/project-files/` sind Ablagen außerhalb des Repos.

Stand 2026-11-28 20:45 UTC, aus dem Thread „Items und Item Finder zusammenlegen“.
Dieser Thread endet hier (Krisz' Regel: schlanke Threads, eine Aufgabe je Thread).
Bitte diese Datei mit dem ersten PR ins Repo übernehmen (z. B. `docs/uebergaben/`).

## Auftrag

Krisz, 2026-11-28 20:38 UTC, Kommentar auf `/mnt/project-files/abnahme-2026-11-28/2-items-werkbank-alles.jpg`
(Markierung 93 % von links, 74 % von oben, also rechts unten im Detailfeld, bei „So bekommst du es“ und „Bezugsquellen“):

> ich hab nicht geprüft ob alle infos vorhadnen sind aber es ist zu unübersichtlich, zu viel keine ahnung

Laut Koordinator: Die Detailansicht ist damit nicht abgenommen. Sie soll klarer werden:
weniger auf einmal, klare Abschnitte, Nebensachen eingeklappt. Danach bekommt Krisz neue Vorher-Nachher-Bilder.

## Was jetzt auf staging steht (f9a4c7cf, ausgeliefert 2026-11-28 09:46 UTC)

Die Detailansicht baut `blattItem(it)` in `assets/items-werkbank.js` (ES5-IIFE, ~2.600 Zeilen). Die Reihenfolge ist:

1. Kopf: Emblem, Pfad, Name, deutscher Zweitname, Chips (Hersteller, Größe, Grade, Klasse, Gewicht, Seltenheit, SCU).
2. Kennwerte: bis zu vier Kacheln (Spielwerte, dann Preis).
3. Handlungen: Erz zur Mining-Werkbank, Set ansehen, 3D, Crafting.
4. `#wzb-wege` „So bekommst du es“: Karten Kaufen, Finden, Herstellen. Gefüllt von `wegeEinsetzen()`, sobald `/items-wege.json` geladen ist.
5. `quellenHtml(it)` Bezugsquellen: System-Chips und eine Zeile je Ort. Die Liste ist lang (P4-AR: 25 Zeilen).
6. Technische Werte (`hWerte`), Beschreibung (`hText`), Varianten (`hVar`), Set-Teile, Guide.
7. `#wzb-craft` und `#wzb-mehr`: Fahrzeug, ab Werk, Werkzeuge, Ähnliches, Melden.

Die Texte stehen im `W`-Block von `src/components/items/ItemsWerkbank.astro`.

## Was nicht verloren gehen darf

- `verify:werkbank-items` (`scripts/verify-werkbank-items.mjs`) verlangt, dass jede Antwort des alten Datenblatts in der Werkbank steht. Das sind [1] bis [13]: Wege, Missionen, ab Werk, Ähnliche, Gleichnamige, Set-Preis, Werkzeuge, Fahrzeug, Preisspanne, Kaufen nach System, kein Link aufs Blatt, Melden und technische Daten.
- Einklappen (`<details>`) ist erlaubt, Löschen nicht. Das Tor liest das gebaute HTML. Ob es eingeklappte Inhalte mitzählt, vorher prüfen.
- Auch `verify:nur-werkbank` gilt: kein sichtbarer Link auf Datenblätter oder Verzeichnisse.
- Tests: `tests/e2e/items-werkbank.test.js`, `items-werkbank-3d.test.js`, `werkbank-suche.test.js`.

## Was Krisz bisher an dieser Seite wollte und nicht wollte

- 27.11. 12:33 UTC: „wofür sollte ein User den Datenblatt öffnen?“ Daraus wurde PR #487: alle Blattantworten direkt in der Werkbank. Das Ergebnis ist jetzt „zu viel“.
- 27.11. 15:46 UTC: die doppelte Gruppenliste in der Übersicht kam weg („das ist doch nur das was links schon ist“).
- Crafting-Werkbank, 27.11. 12:25 UTC: der Wege-Block je Material kam auf sein Wort wieder weg, die Namenslinks reichen. Er mag also weniger, nicht mehr.
- 3D-Auswahl (PR #490) und Smart-Suche (#489) sind ausgeliefert. Auf die 3D-Auswahl wartet noch sein Blick. Bilder: `/mnt/project-files/items-eine-seite/3d-auswahl/`.
- Memory: `items-datenblatt-luecken.md`, `items-3d-auswahl.md`, `items-smart-suche.md`, `nur-werkbank-fuer-menschen.md`, `crafting-werkbank-luecken.md`.

## Ablauf

- Nur staging. Merge nur im Fenster :00 bis :05 UTC (`staging-merge-fenster.md`).
- Bau und Tor live und mit `STAGING=1` auf Krisz' PC, im Worktree `G:\Projects\games\Star Citizen\sc-patch-archive-d05` (`lange-laeufe.md`, `pc-lauf-warten.md`). Vorlagen für Lauf und Warter: `G:\Projects\games\Star Citizen\vb-pruefung\lauf-r6.ps1` und `warte-r6.ps1`. Commits kommen als Bundle hin, base64 und sha256 geprüft.
- Nach CSS-Änderungen in der Cloud `node scripts/verify-typo-motion.mjs` ausführen. Es verlangt Tokens `--fs-*` und `--ls-*`.
- Reviews nach Skill `krisz-arbeitsregeln`: erst Opus-Review in Schleife, frische Reviewer nur mit dem Diff, bis ohne Befund. Danach CodeRabbit mit dem Kommentar `@coderabbitai review`. Dazu jeden Befund nachmessen, beantworten und den Thread schließen. Auch die Code-Analyse (CodeQL) muss grün sein. Kommentare in HTML nicht per Regex herausschneiden, sondern beim Lesen überspringen.
- Vorher-Nachher-Bilder: Vorher ist der heutige staging-Stand (rechte Hälfte von `2-items-werkbank-alles.jpg`, Einzelbilder in `abnahme-2026-11-28/einzelbilder/`). Nachher ist der gebaute Vorschau-Stand, Schreibtisch und Handy, dasselbe Item (P4-AR Rifle) und dazu eine Rüstung mit Set. Vor dem Bericht selbst hinsehen.

## Vorschlag zum Einstieg

Erst eine Skizze der neuen Gliederung, mit zwei Bildern des Prototyps, bevor gebaut wird:

1. Kopf und Kennwerte.
2. Ein Block „So bekommst du es“ mit einer Zeile je Weg.
3. Bezugsquellen eingeklappt mit „N Orte“, nach System gefiltert.
4. Technische Werte, Beschreibung, Varianten, Set und Mehr als eingeklappte Abschnitte.

Dann bauen, sobald Krisz die Skizze kurz bestätigt hat, oder gleich bauen, wenn sie seinen bisherigen Hinweisen klar folgt.
