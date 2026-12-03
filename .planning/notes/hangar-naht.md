# Hangar: Naht zwischen Szene und Oberfläche (2026-10-07)

Absprache zwischen der Szenen-Arbeit (Halle, Schiffsmodelle, Licht, Crew in
`assets/hangar-viewer.js`) und der Oberfläche um die Szene (Schiffswahl,
Waffen, Systeme, Fracht, Vergleich, Flotte in `src/components/hangar/`).

## Was die Szene der Oberfläche zusagt

`initHangar()` liefert zusätzlich zu `show/setLivery/resetView/onProgress/dispose`:

| Methode | Vertrag |
| --- | --- |
| `project(points, out?)` | `points` = `[[x, y, z], …]` im Modellraum der geladenen `.glb` (glTF-Achsen, Meter). Liefert je Punkt `{ x, y, d }` in CSS-Pixeln relativ zum Container, `d` = Abstand zur Kamera in Metern, oder `null`, solange kein Schiff sichtbar ist oder der Punkt hinter der Kamera liegt. |
| `focus(point)` | Kamerafahrt auf den Punkt (gleicher Raum), Abstand ~0,6 × Spannweite. `focus(null)` = zurück in die Startansicht dieses Schiffs. Seit 2026-10-18 ruft die Oberfläche es nicht mehr (Betreiber: keine automatische Kameradrehung, auch kein Umlauf); ein gewählter Hardpoint hebt nur seinen Marker hervor. |
| `setCover(px)` | Die obersten `px` CSS-Pixel der Bühne verdeckt die Oberfläche. Die Szene rückt das Bild nach unten wie ein verschobenes Objektiv (`camera.setViewOffset`, gleicher Bildwinkel): im Abstand der Startansicht steht das Schiff über den ganzen Umlauf mittig im freien Teil. Ist es dafür zu hoch (von oben gesehen, kleine Telefone), rückt es nur so weit, dass unten 8 px Luft bleiben, und reicht oben unter den Titel; reicht es schon ohne Verschiebung näher als 8 px an den unteren Rand, bleibt das Bild mittig. `0` = mittig. `project()` rechnet die Verschiebung mit. |
| `onFrame(fn)` | `fn()` läuft nach jedem gezeichneten Bild, nur solange die Bühne sichtbar ist. Ein Aufruf ersetzt den vorigen. |
| `fit(list)` | Layout-Werkstatt: `list` = `[{ port, item, url }]`, je getauschte Bordwaffe der Port (`hardpoint_…`), der Index im Port und die URL ihres Modells (`/hangar/weapons/*.glb?v=`). Blendet die Serienwaffe dieser Ports aus und setzt das Modell an jede ihrer Wurzeln; `[]` stellt die Serie her. Gilt für das stehende Schiff; die Oberfläche ruft es nach jedem `show()` erneut. Ports ohne Tauschteile in der `.glb` und fehlende Modelle bleiben still in Serie. Liefert die Zahl gesetzter Waffen. |
| `paint(p)` | Lackierung der Layout-Werkstatt am geladenen Schiff. `p = { cols, base }`, je `[Haupt, Zweit, Akzent]` als `#rrggbb` (`base` = Serienpalette), oder `null` = Serienlack. Echter Lack: Materialien, deren Grundfarbe ein Ton der Serienpalette ist (bestätigt durch `extras.palette_tint`, wo vorhanden), bekommen den neuen Ton; Geometrie-Fassung: Shader-Lack. Gilt nur für das geladene Schiff; die Oberfläche ruft es nach jedem `show()` erneut (applyPaintSel). Liefert die Zahl umgefärbter Materialien. |
| `onProgress(fn)` | Meldet Schiff und Halle zusammen bis 90 %, dann 100, wenn das jüngste `show()` steht. Ein überholtes `show()` lädt still zu Ende (`fetchGltf(…, my)`), damit der Balken nur das gewählte Schiff zeigt. |
| `setSafe({ l, t, r, rects })` | Freie Fläche der Bühne in CSS-Pixeln (Ränder links, oben, rechts und Rechtecke der Knöpfe). Gilt für den Namen als Hologramm und die Stationen. |
| `canStation()` | `true`, wenn die Bühne Stationen in die Halle stellen kann (echte Halle, kein Telefon, `opts.holo.module`). Sonst bleibt die Tafel der Seite. |
| `station(s)` | `s = { name: 'uebersicht', data }` stellt die Station am ruhenden Schiff auf (lädt `assets/hangar-holo3d.js` beim ersten Mal), `null` nimmt sie weg. `data` ist fertig gesetzt (`holoData` im Controller). Liefert `false`, wenn die Bühne es nicht kann. |
| `onStation(fn)` | `fn({ act, row?, href?, a? })` bei einem Knopf auf einer Tafel in der Halle (`cmp`, `flat`), allem auf der Tafel „Ausrüstung“ und ihren Nummern am Schiff (`lo` mit `a`, der Handlung für `act()` der Werkstatt), einer Zeile der Systeme ohne Werkstatt (`sys` mit `row`) und einem Link (`go` mit `href`). Ein Aufruf ersetzt den vorigen. |

Der Raum ist derselbe wie `src/data/ship-hardpoints.json` nach der Achstausch
`(x, z, -y)` (CryEngine → glTF), für `/holo/*.glb` UND `/hangar/ships/*.glb`.
Gemessen am 07.10.: Gladius x ±8,69, Cutlass Black x ±13,06 und z −14,81…20,9,
300i deckungsgleich, C2 z deckungsgleich (x breiter durch Anbauten).

## Was die Szene dafür einhalten muss

- `current.model` bleibt das geladene `gltf.scene`, unter Drehung, Zentrierung
  und Ein-/Ausfahrt. Wer die Gruppen umbaut, lässt `project` weiter über
  `current.model.matrixWorld` rechnen.
- `homeTgt` hält das Blickziel der Startansicht; `resetView()` fliegt dorthin
  (nach `focus()` steht das Ziel sonst auf einem Hardpoint).
- `onFrame` wird NACH dem Zeichnen aufgerufen, damit die Weltmatrizen frisch sind.

## Was die Oberfläche nicht tut

Sie greift nicht in Szene, Licht, Modelle oder Kamera ein, außer über
`focus()`, `resetView()` und `setCover()`. Marker sind HTML-Elemente über der Leinwand,
nicht Teil der Szene. Die Stationen in der Halle zeichnet der Viewer; die
Oberfläche reicht nur Wörter und Zahlen (`station()`) und die freie Fläche
(`setSafe()`).

## Seitenvertrag seit dem Schnitt

`HangarApp.astro` ist seitdem nur die Szene. Die Oberfläche um sie herum steht
in `HangarPage.astro`; beide Seitenhüllen (`src/pages/hangar.astro`,
`src/pages/de/hangar.astro`) rendern `HangarPage.astro`.

| Sitzung | Dateien |
| --- | --- |
| Szene | `assets/hangar-viewer.js`, `src/components/hangar/HangarApp.astro`, `src/data/hangar-assets.json`, `public/hangar/**`, `scripts/extract-hangar-sources.mjs`, `scripts/build-hangar-assets.mjs` |
| Oberfläche | `src/components/hangar/HangarPage.astro`, `ShipBay.astro`, `BayDocument.astro`, `src/lib/hangar/*.ts`, `src/i18n/hangarText.ts`, `src/pages/hangar-bay/[id].astro` mit DE-Zwilling, `scripts/verify-hangar.mjs` |

### Was die Szene bereitstellt

1. `section.hg-stage[data-hg-stage]` mit `#hg-canvas`, `#hg-load` (Balken
   `<b><i>`, Breite über `--p`), `#hg-fallback` und danach einem `<slot />`.
   Die Oberfläche legt Titel, Werkzeuge und später die Marker in diesen Slot.
   Sie liegen damit im selben Kasten wie die Leinwand, und `project()`
   braucht keinen Versatz.
2. `<script type="application/json" id="hg-stage">` mit genau einer
   `StageConfig` (`src/lib/hangar/stage.ts`): `viewer` (versionierte URL),
   `opts` (wird unverändert in `initHangar` gespreizt) und
   `models[id] = [glb, Werkslack-glb oder null, Herstellerkürzel, Ort,
   Hangargröße]` für jede Id aus `HANGAR_IDS`. Ort ist `'werk'` für die
   Bodenfahrzeuge (`vehicles.json` `isSpaceship === false`, seit 24.10.2026):
   Sie stehen in der Werkhalle, die Kamera fährt hinüber. Sonst `'halle'`.
   Welche Halle die Werkhalle trägt, nennt `werkHalle` (seit 29.11.2026 die
   Stufe `'L'`, `WERK_SIZE` in `stage.ts`): Die Garage kommt dann in
   `halls[werkHalle].werk` und steht hinter der Drohnenbucht West, die Kamera
   fährt durch deren Tunnel hinein (Lage je Halle: `WERK_ORTE`, `werkOrt` im
   Viewer). Fehlt `werkHalle`, kommt sie wie bisher in `opts.hall.werk` und
   steht hinter der Westnische. `werk` trägt glb, Maße, Bühnen und `schild`
   (die Worte über der Zufahrt in der Sprache der Seite). Hangargröße (seit
   13.11.2026) ist `'S'`, `'M'`, `'L'` oder `'XL'` nach der Größenklasse des
   Schiffs (`hangarOfClass` in `stage.ts`), `null` in der Werkhalle und ohne
   Größenklasse.
3. Die Import-Map für three.js, vor jedem Modul-Skript der Seite.

Die Modellpolitik bleibt in der Szene: `HOLD`, die Werkslack-Fassungen, Halle
und Crew. Eine neue `initHangar`-Option kommt in `opts`; die Oberfläche
reicht sie ungelesen durch. Das CSS der Szene liest die `--hg-*`-Token, die
`HangarPage.astro` auf `.hg-stagewrap` setzt (die dunkle Insel).

Unter 760 px trägt die Leinwand `touch-action: pan-y`. Senkrechtes Wischen
scrollt die Seite, waagerechtes Ziehen dreht das Schiff. Die Regel braucht
`!important`, weil OrbitControls `touch-action: none` als Inline-Stil setzt.

### Was die Oberfläche damit tut

Sie importiert `stage.viewer`, ruft `initHangar(#hg-canvas, { reduceMotion,
...opts })`, zeigt `#hg-load` und setzt `--p` aus `onProgress`, zeigt bei
einem Fehler `#hg-fallback` und lädt Schiffe mit
`show(models[id][0], { maker: models[id][2], tex: models[id][1], ort: models[id][3], hangar: models[id][4] })`.

Die Halle rastet je Schiff auf eine von vier festen Hangargrößen ein
(`HALL_GROW.sizes` im Viewer, Small bis Extra Large wie im Spiel). `hangar`
ist die Stufe des Schiffs und die kleinste, die es bekommt; ragt sein Modell
über deren Feld, nimmt der Viewer die nächste, die es fasst, und für ein
Schiff, das keine fasst (Javelin), wächst die Halle auf sein Maß. Welche
Stufe die Halle hat, meldet `onHangar(fn)` mit `{ id, size, w, l, h }`
(`size` `''`: Halle nach Maß; `w` × `l` das Feld, `h` die freie Höhe in m).
Die Oberfläche schreibt daraus die letzte Zeile des Titelblocks (`#hgx-gr`)
und gibt sie dem Hologramm über dem Schiff mit (`label(id, { …, hangar })`).
`verify:hangar` [24] rechnet jedes Schiff nach.

Unter 760 px liegt der Titelblock samt Knöpfen über dem oberen Teil der
Bühne (390 × 844: 319 von 523 px). Dort meldet sie dessen Unterkante mit
`setCover()`, neu bei jeder Größenänderung des Titels (ResizeObserver,
etwa ein zweizeiliger Schiffsname); darüber 0, am Rechner bleibt das Bild
mittig.

Ohne GPU startet sie den Viewer gar nicht und zeigt gleich `#hg-fallback`.
Geprüft wird ein WebGL2-Kontext mit `failIfMajorPerformanceCaveat`, dazu der
Renderername gegen SwiftShader, llvmpipe und andere Software-Renderer.
Gemessen am 08.10. unter SwiftShader (1280×720): knapp 11 s je Bild, ein
Klick 17,6 s, die ganze Seite stand; der Browser-Rauchtest der
Staging-Pipeline lief daran 24 Minuten und riss. Eine Software-Stufe der
Szene müsste diese Weiche in `assets/hangar-overview.js` (`hasGpu`) mitbewegen.
Die Lage von `#hg-fallback` legt `HangarPage.astro` fest (zwischen Titel und
Tafel, am Telefon am Bühnenfuß).

`show`, `focus`, `project`, `setCover`, `onFrame` und `fit` gehören der Oberfläche. Braucht ein
szenenseitiges Skript den Viewer, etwa ein künftiger Hallenschalter, legen
beide Seiten den Weg dann fest; heute hört niemand zu.

### Marker und project()

Die Marker sind HTML-Elemente der Bucht-Region `marks` im Slot der Bühne.
Die Oberfläche setzt sie nur, wenn beides zum gewählten Schiff gehört: das
`show()` genau dieser Auswahl ist fertig (ein eigener Zähler, weil ein
überholtes `show()` ebenfalls auflöst) und die eingesetzte Region trägt die
Id dieses Schiffs. `project()` bleibt dafür an kein Schiff gebunden. Bitte
`current` weiter innerhalb von `show()` umschalten, oder der Oberfläche
Bescheid geben.

### focus() seit dem Fokus-Umbau

- Das Ziel entsteht in der Ruhelage: `focus()` setzt die Gruppe kurz auf
  `userData.baseY` und Drehung 0, rechnet den Punkt um und stellt die Lage
  zurück. Während der Einfahrt lag es vorher bis zu 18 % der Spannweite
  daneben (kalter Link auf die Bugkanone des Gladius: 247 px neben der
  Bildmitte).
- Die Blickrichtung läuft von der Schiffsmitte (`homeTgt`) durch den
  Hardpoint, zu 70 % gemischt mit der aktuellen Ansicht, mindestens rund
  10 Grad über dem Boden. Bauchtürme sieht man so von der Seite statt durch
  den Rumpf (C2, `hardpoint_remote_turret_bottom`: vorher hinter der
  Rumpfmitte, jetzt 4 m davor und mittig).
- Vor dem Wechsel auf ein anderes Schiff ruft die Oberfläche `focus(null)`,
  damit die Nahansicht nicht auf das nächste Schiff übergeht.

### Bitte an die Szene: Halle nach dem Schiff

`loadRealHall` setzt `current.group.userData.baseY` auf 0,02, wenn die Halle
nach dem Schiff fertig wird. Ein Schiff, das in der gebauten Halle auf
`0.3 * S + 0.25` stand, sinkt dann unter eine bereits gezielte Kamera.
Gemessen mit verzögertem Hallenabruf: Gladius-Bugkanone 49 px, C2-Bauchturm
27 px neben der Bildmitte; kommt die Halle zuerst, 0 px. Seit das erste
`show()` bis zu 6 s auf die Halle wartet (`hallSettled`), trifft es nur noch
Hallen, die länger brauchen. Vorschlag: in
`loadRealHall` beim Ändern von `baseY` Kameraziel, Kamera und einen
laufenden Flug um dieselbe Differenz mitverschieben, wenn die Kamera
gezielt steht (`touched`). `focus()` allein kann das nicht, es läuft vor
dem Hallenwechsel.

Erledigt (Szene, 2026-10-08): `settleShip()` in `loadRealHall` setzt die
Standhöhe und verschiebt Ziel, Kamera und einen laufenden Flug um die
Differenz, aber nur, wenn das Ziel aus `focus(p)` kommt (`onPoint`), nicht
bei jedem `touched`. Startansicht und ein nur gedrehter Blick zielen auf
eine feste Höhe über dem Boden (`homeTgt`), die für die echte Halle gilt;
sie stimmen nach dem Absenken und bleiben stehen. Gemessen mit
zurückgehaltenem Hallenabruf, Gladius-Bugkanone: vorher 36 px unter der
Bildmitte, jetzt 0 px, auch bei laufendem Flug; das Ziel der Startansicht
bleibt auf 2,02 m.

### Was verify:hangar für die Szene prüft

Zusicherung 1 vergleicht Dock, `#hg-stage.models` und beide Buchtordner und
prüft die Form der `StageConfig`, dazu den Ort: `'werk'` genau für die
Bodenfahrzeuge (Klinke `werkhalle`). Zusicherung 7 prüft, dass der ausgelieferte
Viewer `project`, `focus`, `setCover` und `onFrame` liefert. Zusicherung 8 prüft die
Import-Map vor dem ersten Modul-Skript. Eine rote Zeile nennt diese Notiz.

### Stationen als Hologramme (seit 10.11.2026, ROADMAP Phase 22 H1)

Die Seite hält, welche Station steht (`?station=uebersicht|loadout`, das
alte `?pane=ship` heißt Übersicht) und ob als Tafel (`?tafel=1`). Kann die
Bühne Stationen in die Halle stellen (`canStation()`: echte Halle, kein
Telefon, `opts.holo.module` gesetzt) und steht kein Bodenfahrzeug in der
Werkhalle, weicht die Spalte rechts (`data-st3d` an `#main`) und die Seite
reicht dem Viewer `station({ name, data })`. `data` ist fertig gesetzt
(`holoData` im Controller): Kacheln mit Wert, Einheit, Platz in der Klasse
und Balken, Systemzeilen mit den Punkten ihrer Ports im Modellraum der .glb
(Region `marks`, wie `project()`), der Hüllquader aus `data-box` und die
Maße als Text. Der Viewer lädt `assets/hangar-holo3d.js` erst dann und
stellt die Tafeln nur am ruhenden Schiff auf (`stRest`: kein Wechsel, keine
Fahrt, Aufzug oben, nicht drinnen, nicht in der Werkhalle). Knöpfe auf den
Tafeln kommen als `onStation(({ act, row, href }) => …)` zurück (`cmp`,
`flat`, `sys`, `go`). Systemzeilen und ihre Nummern am Schiff wirken wie die
Zeilen der Tafel: Zeiger darüber hebt Zeile und Nummern zusammen hervor, ein
Klick setzt `tab=systems` und `hp` auf den Port der Zeile (oder nimmt `hp`
zurück); wie auf der Tafel klappen alle Zeilen, die diesen Port führen, im
Hologramm mit Werten und Links auf.
`setSafe()` gilt für Namen und Stationen. Zusicherung 21 von verify:hangar
hält Leiste, Modul, Naht und Adresse.

Die linke Tafel ist seit 10.11.2026 die Werkstatt selbst (Krisz: „loadouts
in das ui von overview direkt einbauen, damit haben wir eine zentrale
bedieneroberfläche“). Steht die Übersicht in der Halle, zählt `station`
nicht: die Leiste zeigt nur „Übersicht“ und „Als Tafel“, und `holoData`
trägt unter `loadout`, was `board()` der Werkstatt
(`assets/hangar-layouts.js`) liefert: fertige Wörter und Zahlen für Kopf
(Name des Layouts, Menü), Reiter mit Zahl der Tausche, Gruppen, Zeilen
(Symbol der Werkstatt als Pfad, Art für den Farbton, Größe, Wert, Abstand
zur Serie), die offene Auswahl (Halterungen, passende Bauteile mit Marke,
Abstand und Balken), Lackierungen und den Fuß (Stand, Speichern, Link
teilen, Alles auf Serie). Der Controller ergänzt je Zeile die Punkte ihres
Ports (`ps`, aus der Region `marks`) und für unveränderte Slots die Links
der Buchtzeile. Das Modul zeichnet nur; was geklickt wird, geht als
`{ act: 'lo', a: [...] }` an `act()` der Werkstatt und läuft dort über
dieselben Wege wie ihre Knöpfe (`cat`, `slot`, `opt`, `rack`, `revert`,
`paint`, `save`, `saveNew`, `share`, `reset`, `stock`, `open`, `dice`,
`name`, `nameEdit`). Die Werkstatt meldet jede Änderung über
`bridge.changed()`, der Controller reicht dann frische Daten nach. Zustand,
der nur das Bild betrifft (Rollstand der Tafel und der Auswahlliste, offenes
Menü), hält das Modul selbst; das Mausrad über der Tafel rollt sie und
zoomt die Kamera nicht. Umbenennen tippt in ein echtes, unsichtbares
Eingabefeld der Seite (Einfügen und Eingabehilfen bleiben), die Tafel
zeigt den Text. Bernstein heißt auf der Tafel nur „weicht von der Serie
ab“. Wer Tasten oder einen Vorleser braucht, nimmt „Als Tafel“: dort steht
die Werkstatt als Knöpfe, mit der Wahl „Übersicht | Loadout“ wie zuvor.
Zusicherung 21 hält die Naht (board, act, drawLoadout) und dass jedes Wort
der Werkstatt in `#hgl-msg` steht: die gezeichnete Tafel zeigte sonst den
rohen Schlüssel, und kein Textprüfer sähe ihn.

Die Auswahl eines offenen Slots steht seit 13.11.2026 nicht mehr unter seiner
Zeile, sondern als eigenes Fenster rechts neben der Tafel (Krisz: „wenn ich
ein slot anclicke soll ein fenster daneben erscheinen … genau so wie jetzt
nur nicht unten sondern extra kleines fenster an der seite“). Die Zeilen der
Tafel bleiben, wo sie sind; die offene trägt den Rahmen, und das Fenster
zeigt mit einer Nase auf sie. Es ist ein drittes Bild in der Ebene der
linken Tafel (`drawPick`), ohne eigenen Platz am Boden und ohne Projektor:
`placeFly` hängt es an ihre Lage, `pickTop` setzt seine Oberkante an die
Zeile und hält es innerhalb der Höhe der Tafel. Neben einer Tafel am Boden
steht es in dieser Ebene weiter hinten als sie und ist deshalb um `PICK_K`
(1,12) vergrößert, sonst läse sich seine Schrift kleiner als ihre. Eine
schwebende Tafel steht flach im Bild; dort gilt der Maßstab 1 (`pickK`),
sonst wäre die Schrift im Fenster größer als auf der Tafel (so gesehen an
der Carrack im Test vom 13.11.2026). Inhalt und Klicks sind
dieselben wie zuvor (`pickPaint` zeichnet beide Fassungen; ein Klick auf
ein Teil baut es ein und schließt die Auswahl), dazu ein Knopf
zum Schließen (derselbe Weg wie ein zweiter Klick auf die Zeile); das
Mausrad über dem Fenster rollt seine Liste. Ist zwischen Tafel und
Datenblatt kein Platz (`pickFits`: mit Seitenleiste unter 1321 px
Bildbreite), klappt die Auswahl wie bisher unter ihre Zeile. Die Rechnung
kennt nur die Plätze der Tafeln; eine Tafel rückt aber zur Mitte, wenn sie
seitlich hinausragte, und bleibt bis 70 px neben einem neuen Platz stehen
(nach einem Größenwechsel im Test 66 px). Deshalb misst `placeFly` je Bild
nach, sobald beide Tafeln stehen (`pickClear`: rechter Rand des Fensters,
linker Rand des Datenblatts): Liegt das Fenster an, klappt die Auswahl noch
vor dem Zeichnen unter ihre Zeile und bleibt dort, bis sich Bildgröße,
Ränder oder Schiff ändern (`splitOff`), damit sie nicht zwischen beiden
Fassungen springt. Der Name des Schiffs ist kein Bild der Halle, sondern
Text der Seite über der Leinwand, und läge deshalb vor dem Fenster (so
gesehen im niedrigen Bild 1440 x 620 im Test vom 13.11.2026). Der Viewer
meldet dem Modul, wo er im Bild steht (`name: () => holo.rect()`); steht er
in der Breite des Fensters, beginnt es `PICK_NAME_AIR` unter ihm
(`pickBelow` misst an der Oberkante nach, `min` in `pickTop`) und zeigt
dafür weniger Zeilen. Wie hoch es werden darf, bemisst `pickMaxH` an der
Tafel: was sie unter dem Namen hergibt, mit 8 px Luft, wenigstens 240 px,
aber nie mehr, als in sie passt. Eine Tafel mit einem einzigen Slot ist
220 px hoch (19 Schiffe, etwa die Mustang Alpha); dort zeigt das Fenster
drei Teile statt vier (im Review vom 13.11.2026 gefunden und in der Halle
nachgestellt: mit vier Teilen hing es 35 px unter der Tafel). Weniger als
drei Teile zeigt es nicht. Passt es auch so nicht in die Tafel (mit den
Halterungen eines Raketenslots ist es höher), klappt die Auswahl dieses
einen Slots unter ihre Zeile (`pickRoom`, `splitOffRow`), ob der Name im
Weg steht oder nicht; die anderen behalten ihr Fenster. Klappt die Auswahl
aus dem Fenster unter ihre Zeile zurück (auch
nach einem Größenwechsel), rollt die Tafel Zeile und Liste ins Bild
(`redraw`), sonst stünde die Liste unter dem unteren Rand. Zusicherung 21
rechnet Platz, Lage, Maßstab, Höhe und die Grenze unter dem Namen am
ausgelieferten Modul nach.

Steht auf der linken Tafel ein Slot offen, zeigt die rechte seit 11.11.2026
statt des Schiffs das Datenblatt seines Bauteils (Krisz 10.11.2026: „man
könnte die itemdatenblatt seite direkt in das hangar reinbauen für
komponente und waffen“; Skizze freigegeben 11.11.). `board()` trägt es
unter `sheet`, der Controller reicht es als `item` weiter, und das Modul
zeichnet es mit `drawItem`; schließt der Slot, steht wieder das Schiff da.
Inhalt ist Richtung B der Detailseiten 2.0 („Einordnung“): ein Satz zum
Platz in der Klasse, je Kennwert ein Streifen (jedes Teil der Klasse ein
Punkt, dieses hell, das eingebaute als Ring, Strich am Median, „17. von
28“), die Wege, die es gibt (Kaufen, Herstellen, Ab Werk), was der Tausch
am Schiff ändert, und Knöpfe (Einbauen, Im Crafting öffnen, Item-Seite).
Die Klasse ist die Auswahlliste des Slots: alle Teile, die dort passen,
also auch Waffen, die es in mehreren Größen gibt. `classRank` und
`classStrip` (Export der Werkstatt) rechnen Platz und Streifen; rechts
heißt besser, bei „weniger ist besser“ (`LOWER`, dieselbe Menge wie im
Advanced Loadout) gespiegelt. Gerechnet wird mit den genauen Werten
(`dps`, `lkT`, `dly` auf zwei Stellen in `/hangar-layouts.json`): auf
ganze Zahlen gerundet teilten sich Teile einen Platz, die keiner teilt.
Die Wege stehen je Teil in denselben Daten (`sn` Zahl der Läden, `sl` Ort
des günstigsten, `ct` Bauzeit, `cm` Missionen mit dem Bauplan, `cu` Weg in
die Werkbank, `pg` hat eine Item-Seite); „Ab Werk“ zählt die Werkstatt aus
der Serienausstattung aller Schiffe.
Der Zeiger über einer Zeile der Auswahlliste schaut das Teil nur an: das
Modul schickt `['peek', slot, item]`, die Werkstatt merkt es sich bis zum
nächsten Tausch oder Slotwechsel, und das Blatt vergleicht dann mit dem
eingebauten Teil (▲▼ je Streifen, „Am Schiff“ mit der Summe davor und
danach). Klicks auf dem Blatt tragen die Vorsilbe `it|` (Wege mit Ziel,
Knöpfe); `Einbauen` läuft als `opt` durch die Werkstatt, Links als `go`.
Über dem Blatt schwebt das Teil selbst: `ctx.part` (Viewer: `loadPartRaw`)
lädt das Modell roh, das Modul gibt ihm ein eigenes Material (dunkler
Körper, Kantenschein, Zeilen), zeichnet es vor allem anderen und hält
höchstens sechs Modelle vor. Bleibt über der Tafel zu wenig Platz, fehlt
es, das Blatt steht trotzdem. Zusicherung 22 hält Naht, Rang-Rechnung
(Proben gegen das gebaute Skript), dass jeder Weg auf eine gebaute Seite
zeigt, und die Vorlagen der Links auf beiden Seiten.

Die flache Werkstatt („Als Tafel“, Telefon, Hangar ohne 3D, Bodenfahrzeuge)
hat keine zweite Tafel und am Telefon keinen Zeiger. Dort trägt jede Zeile
der Auswahl ein i (`.hgl-info`): es stellt dasselbe Datenblatt an die Stelle
der Liste (`sheetView` zeichnet, was `sheetOf` liefert, es gibt keine zweite
Rechnung), „Zur Auswahl“ führt zurück, Suchwort und Zeile bleiben. Der Klick
auf die Zeile baut weiter sofort ein; „Einbauen“ auf dem Blatt läuft durch
dasselbe `equip`. Was offen steht, merkt sich die Werkstatt in `detail`,
getrennt von `peek` der Halle, und vergisst es mit dem Slot. Damit das i
Platz hat, stehen Zahl und Abstand in der Zeile rechts untereinander. Die
Browser-Probe der Werkstatt (smoke, `hangar-layout`) geht den Weg einmal,
und zwar aus einer gefilterten Liste: Suchwort mit mindestens zwei Treffern,
das i einer Zeile, die nicht der erste Treffer ist, Blatt mit Streifen und
Satz, kein rohes Wort, zurück (Suchwort, Trefferzahl und der Fokus auf dem i
derselben Zeile stehen wieder), einbauen. Ohne Suchwort bliebe sie grün, wenn
der Rückweg Suchwort oder Zeile verliert; mit nur einem Treffer bestünde ein
Rückweg, der stets das erste sichtbare i ansteuert. Sichtbar ist, was der
Browser selbst als sichtbar ausweist, nicht was kein `hidden`-Attribut trägt:
die Probe nimmt `SICHTBAR` aus `browser-smoke.mjs`, die eine Bestimmung des
Skripts (Kasten mit Fläche, `checkVisibility` mit `visibility` und Opazität
über alle Vorfahren), statt einer eigenen. Lage, Beschnitt und Überdeckung
prüft sie nicht. Verglichen werden die Teile der sichtbaren Zeilen mit den
erwarteten Treffern, nicht ihre Zahl (Befunde von CodeRabbit an #341 und
#345). Nach „Einbauen“ bleibt die Zeile des Slots im Blick (`keepSlot`, wie
beim Öffnen des Blatts: in der Spalte rollt die Liste, am Telefon die Seite).
„Einbauen“ steht auf dem Blatt weit unten; schloss die Auswahl, blieb die
Zeile sonst oberhalb des Sichtbaren (Test vom 11.11.2026). Die Probe misst
dafür die Lage der Zeile im Fenster der Liste unter den klebenden Reitern.

Die Tafeln stehen auf Projektoren am Boden unter den unteren Bildecken,
außerhalb des Fußabdrucks und nicht hinter dem Schiff (Sehlinie zu Fuß und
Oberkante frei vom Hüllquader). Sie schauen zur Kamera (Krisz 11.11.2026:
„die sollen richtung kamera schauen“): im Grundriss dreht sich jede zum
Kamerapunkt hin. Im Bild ist dann die äußere Kante die höhere, die Zeilen
laufen zur Bildmitte hin zusammen. Ganz zugewandt liefen sie am Rand eines
breiten Fensters so schräg, dass die kleine Schrift litt und die Tafel aus
ihrem Streifen ragte. Die Grenze ist deshalb, was man sieht: die äußere
Kante steht im Bild um höchstens `FACE_RISE` (6,5 %) höher als die innere.
Das sind am Gladius 0,22 rad, am weiten Blick der großen Schiffe (64 Grad)
0,14 rad, und eine kleine Tafel dürfte sich ganz zuwenden. Bis dahin drehte
ein verkehrtes Vorzeichen die Tafeln um 0,12 rad von der Bildmitte weg. Was
sich der Kamera zuwendet, zieht die Projektion neben der Blickachse in die
Breite; `panelSpread` nimmt das heraus, damit die Tafel im Bild so breit
bleibt wie gezeichnet. `panelYaw` und `panelSpread` rechnen ohne Szene,
`verify:hangar` [21] rechnet beide am ausgelieferten Modul nach und hält
die abgenommene Stärke fest (`KANTE_ANGESEHEN`, Sichturteil WINDOWS #156).
Findet sich dort kein Boden vor der Kamera
(großes Schiff, Kamera knapp neben oder über dem Rumpf), schweben sie ohne
Projektor 3 m vor der Kamera und folgen ihr. Im Bild liegen die Tafeln
immer über Halle, Deko und Schiff (ohne Tiefentest; Krisz 10.11.2026: eine
Kante schnitt die Ironclad-Tafel an). Ragte eine Tafel am Boden seitlich aus
dem freien Bild (von schräg oben kippt sie am Bildrand; `overhang`), rückt sie
einmal um das Stück zur Mitte. Reicht das nicht, ragt sie oben oder unten
hinaus oder blickt die Kamera steiler als `STEEP` nach unten, schwebt sie
ebenso fest im Bild; am Boden lag sie von oben flach, schief und halb unter
der Seitenleiste. Nach
einer Kamerafahrt rücken sie an den neuen Platz: kurze Wege gleitend, quer
durchs Bild oder hinter dem Rumpf hervor aus- und wieder eingeblendet. Liegt
der neue Platz keine 70 Pixel neben dem alten, bleibt die Tafel stehen,
solange sie dort ganz im Bild steht; wird sie höher (Datenblatt statt
Schiffswerte), ragte ihre äußere obere Ecke sonst über den Rand. Maßschilder ohne freien Platz
entfallen. Der Bodenspiegel („hoch“) zeigt die Ebene nicht.

## Leichte Bühne am Telefon (2026-11-14)

Am Telefon (schmal oder Touch, dieselbe Abfrage wie `SMALL` in der Szene)
startet die Oberfläche die Szene unter jedem Deckel ihres Wächters ohne echte
Halle und ohne Besatzung: Sie übergibt `hall: null` und `crew: null`
(`waechterLeicht` in `assets/hangar-overview.js`), der Deckel kommt wie immer
als `cap`. Die Szene sagt dafür zu: Ohne `opts.hall` baut sie ihre eigene
Halle (`REAL` falsch, `buildStage()`), lädt keine Datei aus `/hangar/hall/`,
`/hangar/npc/` oder der Werkhalle und stellt weder Stationen noch Orte auf
(`canStation()` und `canPlace()` falsch). Schiffe, Bodenfahrzeuge, Marker,
das Hologramm mit dem Namen, Grafik-Schalter, Ton und Einsteigen bleiben.
Eine Hangargröße meldet sie dort nicht (`onHangar` schweigt ohne echte
Halle): Die Zeile `#hgx-gr` und die letzte Zeile des Hologramms bleiben leer.

Anlass: Im Telefonformat braucht die Seite mit der echten Halle beim Laden
rund 950 MB Arbeitsspeicher, ohne sie rund 340 MB (gemessen mit der Gladius).
Die Oberfläche zeigt dazu die Zeile `#hgx-leicht` mit dem Knopf
`#hgx-leicht-voll`, der den Deckel aufhebt und die volle Halle lädt, und
setzt `data-leicht="on"` an `#main`. `verify:hangar` [12] hält beide Seiten
der Abmachung fest.

### Volle Halle am Telefon, erster Schritt (2026-11-14)

Krisz wählte am 14.11.2026 „Volle Halle fürs Handy abspecken“. Die Abmachung
oben bleibt, wie sie ist; neu ist nur, was die Szene mit ihrem Speicher tut,
und was die Oberfläche unter der Zeile zeigt:

- Die Szene packt Geometrie über ihren eigenen Entpacker aus (`Entpacker` in
  `assets/hangar-viewer.js`, baut auf dem `DRACOLoader` von three.js). Worker
  ohne Arbeit enden nach `ENTPACKER.ruhe`, ein Stück ab `ENTPACKER.gross`
  nimmt seinen Worker aus dem Pool. Es leben höchstens `ENTPACKER.faeden`
  Worker, am Telefon `ENTPACKER.telefon`; die Grenze zählt alle lebenden,
  auch die aus dem Pool genommenen (three.js fragt nur den Pool; Befunde im
  Review der PR #364). Große Stücke haben dafür Plätze, einen weniger als
  die Grenze (Telefon 1, PC 3), und halten ihren Platz bis zum Ende ihres
  Workers: Am Telefon läuft damit ein großes Stück nach dem anderen. Gezählt
  wird je Stück, nicht je Worker: Am PC können zwei große Stücke beim selben
  Worker liegen, und mit seinem Ende kommen beide Plätze zurück. Gemessen
  im Telefonformat mit der Gladius: 620 bis 711 statt 946 MB beim Laden. Am
  PC gilt die Ruhe genauso (dort hielten die vier Worker 343 MB).
- Abbau des Entpackers (Befund im selben Review), gehalten wie beim
  Umwandler der Bilder: Nach `dispose()` endet jedes Stück, das noch offen
  ist, mit dem Fehler `Entpacker.AB`, ob es bei einem Worker liegt oder auf
  einen Platz wartet; jedes spätere wird abgewiesen, und kein Worker bleibt.
  Die Oberfläche ruft `dispose()` der Szene heute nirgends; wer das ändert,
  bekommt für Dateien, die noch laden, einen Ladefehler und muss ihn als
  Abbau lesen, nicht als Ausfall.
- Der Wächter der Oberfläche steht auf v 4: Alte Deckel verfallen, jedes
  Telefon versucht die volle Halle einmal neu.
- Schmal zeigt die Zeile `#hgx-leicht` darunter die letzten zwei Abbrüche
  (Stufe, Phase, Art) und das Gerät, mit denselben Worten wie die Meldung
  (`spurZeilen`). Breit bleibt es bei der einen Zeile.

Offen für den zweiten Schritt: die zwei sehr großen Stücke der Halle teilen
(3.988 und 2.554 KB, ihr Entpacker braucht 187 und 100 MB) und die Bilder
erst zum Hochladen auspacken (bis zu 130 MB warten ausgepackt auf ihr
`prepare()`). `verify:hangar` [12] rechnet den Entpacker am ausgelieferten
Modul nach und hält seine vier Zahlen als Klinken.
