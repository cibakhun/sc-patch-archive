/* ============================================================
   verify-hangar.mjs — Tor fuer die Hangar-Buchten (Schiene A).

   WARUM ES DEN GIBT: Die Ausstattung im Hangar ist ein Bau-Join aus fuenf
   Dateien (vehicles, holo-meshes, ship-loadouts, ship-hardpoints,
   universal-items), gerendert in 454 Buchtdokumente, die die Seite je Schiff
   holt (src/lib/hangar/bay.ts). Jeder Fehler eines Joins ist still: eine
   fehlende Bucht ist ein 404 nur fuer den, der genau dieses Schiff waehlt,
   eine falsche Achsregel setzt Marker in die Luft, ein gebrochener Item-Join
   laesst Zeilen ohne Zahlen. Die Seite baut trotzdem und sieht gut aus.
   Dieses Tor liest das ARTEFAKT (dist/), druckt jede Zahl und reisst bei
   gebrochenem Join oder unter einer Klinke. Kein git, kein Netz, keine
   Data.p4k, kein Kindprozess — schienenfaehig fuer Schiene A.

   NEUNUNDZWANZIG ZUSICHERUNGEN, jede mit Soll-/Ist-Zeile:
     1  Eine Id-Menge an vier Stellen, je Hangarseite: das Dock
        (li[data-id]), die Modellliste der Szene (#hg-stage, Form der
        StageConfig aus src/lib/hangar/stage.ts), die EN-Buchten, die
        DE-Buchten. Die Zahl selbst hat ihre Klinke in verify:metrics
        (seitenHangarBuchten), neben allen anderen Seitenzahlen. Seit
        24.10.2026 dazu der Ort: 'werk' (Werkhalle) genau fuer die
        Bodenfahrzeuge aus src/data/vehicles.json (isSpaceship === false),
        seit 25.10.2026 samt den Gravlev-Raedern (isGravlev, Krisz:
        „dragonfly undso gehört auch zur bodenfahrzeugen“), Klinke werkhalle.
     2  Buchtgestalt: main[data-bay-id] gleich Dateiname, genau die drei
        Regionen head, panel, marks und keine weitere (der Controller setzt
        nur diese ein), je Bucht ein Tab-Panel fuer genau die Tabs,
        die die Tab-Leiste der Hangarseite nennt (aus dist/hangar.html
        gelesen, keine eigene Liste), kein <style>, kein <script>, style= nur
        als Balkenbreite (die Kostenbremse: Buchten bleiben reines HTML).
     3  Marker am Rumpf, in zwei Haelften.
        3a Jedes data-p: drei endliche Zahlen in der data-box, je Achse um
           15 % (mindestens 1 m) erweitert; jede Zeile aus data-rows fuehrt
           den Port des Markers in data-ports und steht in seinem Tab. Faengt
           Punkte und Box, die verschieden umgerechnet wurden.
        3b Die Z-Ausdehnung der Box (glTF-Bugachse) liegt innerhalb 30 % der
           Schiffslaenge aus dem Dock (data-v unter len, aus vehicles.json,
           nicht aus der Hardpoint-Datei). Faengt eine falsche Achsregel,
           die Punkte UND Box verschiebt; die sieht 3a nicht.
     4  EN gleich DE je Schiff: Zeilen und Marker. verify:sync beweist schon
        die Elementfolge; diese Zeile nennt das Schiff.
     5  Zaehlungen gegen die Klinken (KLINKEN unten).
     6  Groessendeckel: groesste Bucht, Summe je Sprache.
     7  Viewer-Naht: dist/assets/hangar-viewer.js liefert project, focus,
        setCover, onFrame, fit und paint. Reisst sie, nennt die Meldung
        .planning/notes/hangar-naht.md.
     8  Import-Map vor dem ersten Modul-Skript auf beiden Hangarseiten: ein
        Modul-Skript davor laesst Chrome die Map verwerfen, und three.js
        laedt nicht mehr.
     9  Jede Vorlage, die der Controller verlangt, steht auf beiden Seiten.
        Die Ids kommen aus dem ausgelieferten Code selbst (jeder msg('…')-
        Aufruf in dist/assets/hangar-overview.js), nicht aus einer Liste
        hier: eine aus HangarPage.astro entfernte Vorlage hinterlaesst sonst
        still eine leere Stelle.
    10  Dock-Daten, so wie der Client sie liest. Jede Karte traegt data-v
        mit genau so vielen Werten, wie data-stats Schluessel nennt, jeder
        eine endliche Zahl oder '-'. data-stats nennt jede Zeile der
        Vergleichstabelle (#hgx-cmp-table tr[data-k], mindestens 13) und
        jede Sortieroption ausser dem Namen. Die Werte jeder Karte stimmen
        mit dem Ueberblick der EN-Bucht desselben Schiffs ueberein, fuer die
        Kennwerte, die er druckt. Sortierung, Vergleich und Flottenzeile
        rechnen nur mit data-v; eine verrutschte Folge vertauscht still
        Fracht und Besatzung, und Anzahl und Zahlform allein sehen das nicht.
    11  Jeder Port in data-ports und data-port der Buchten passt auf die
        Portregel des Controllers (PORT_RE, gelesen aus
        dist/assets/hangar-overview.js). Sonst verwirft parseState den
        tiefen Link ?hp= auf genau diesen Hardpoint still.
    12  Leistungsstufen (hoch, mittel, niedrig; Krisz 2026-10-15: „auf
        komplett potato fluessig“). Der ausgelieferte Viewer wird geladen
        und pickQuality an einer festen Liste von Grafikchips geprueft
        (schwache Laptops und Telefone niedrig, Mittelklasse mittel, starke
        hoch, Wahl von Hand gewinnt); der Viewer liefert quality und
        onQuality; der Controller gibt Chipname und Wahl an initHangar
        weiter; beide Hangarseiten tragen den Grafik-Schalter mit genau
        den Stufen des Viewers. Ohne das faellt ein schwaches Geraet still
        in die volle Stufe zurueck, und nur ein Ruckeln verriete es.
        Dazu das Telefon (Krisz 12. und 13.11.2026: „Auf dem Handy laedt
        es die ganze Zeit neu“, „versucht es immer noch die ganze Zeit zu
        laden“): Texturdeckel als Klinken (Automatik 256 px, von Hand
        512/384/256, unter dem Deckel des Waechters 192/128), die Bilder
        kommen schon verkleinert aus dem Loader
        (fitSize und limiter am Modul nachgerechnet), und der Waechter
        der Seite senkt dort beim ersten Abbruch und fuehrt eine Spur,
        deren Woerter auf beiden Hangarseiten stehen.
    13  Getauschte Bordwaffen am Modell (Layout-Werkstatt): jede URL unter
        models in dist/hangar-layouts.json traegt ?v= und liegt in dist/,
        und die Schiffs-GLBs in dist/hangar/ships tragen ihre Serienwaffen als
        Tauschteile (Knoten mit extras.swap und 16 endlichen Zahlen in
        extras.anchor, aus dem JSON-Block der Datei gelesen). Zwei Klinken:
        Modelle und Ports mit Tauschteilen.
    14  Lackierungen der Werkstatt: paints in dist/hangar-layouts.json je
        Schiff (auch ohne tauschbare Bauteile), Serienpalette und jede Lackierung mit drei
        #rrggbb-Toenen, eindeutiger Kennung und Namen, Glanz je Kanal
        wahlweise als [#glanzfarbe, glaette 0..255]. Je Schiff mit Lack
        (dist/hangar/ships) zaehlt die Pruefung die Palettenmaterialien wie
        der Viewer sie in paint() sucht: mit extras.palette nach dessen
        Kanal, sonst die, deren baseColorFactor ein Ton der Serienpalette
        ist (linear). Ohne Treffer faerbt die Lackierung am Modell nichts
        um. Klinken: Schiffe, Lackierungen, umfaerbbare Schiffe mit Lack.
    15  Raketen der Werkstatt: jeder Raketen-, Torpedo- und Bombenslot in
        dist/hangar-layouts.json hat ein Serienteil im Katalog derselben
        Art und Groesse, die Gruppe passt zur Art (Bombe zu bomb, sonst
        missile), und die Stueckzahl ist eine ganze Zahl ab 1. Bietet ein
        Slot Halterungen an, steht jede in racks, die erste (Serie) traegt
        genau Art, Raketengroesse und Anzahl des Slots, keine kommt doppelt
        vor, und in jede passt mindestens eine Rakete des Katalogs.
        Ausnahme mit Anlass: eine Halterung, die das Schiff ab Werk leer
        traegt (achtes Feld 1, Serienteil 0; Eclipse, Gladiator), hat in
        src/data/ship-missile-racks.json eine freie Halterung mit genau
        diesen Plaetzen, im Loadout keine Rakete am Port (sonst Zombie)
        und Munition im Katalog. Klinken: Schiffe mit Raketenslots,
        Raketenslots, Slots mit mindestens einer Alternative zum
        Serienteil, Slots mit Wahl der Halterung, leere Halterungen.
        Raketenwerfer (seit 28.11.2026) sind eine eigene Art rocket:
        Serienteil im Katalog als rocket derselben Groesse, Gruppe wie
        eine Bordwaffe, kein Kanonenslot mit einem Werfer als Serie.
        Klinke: Werfer-Slots.
    16  Bildlook, Ausgabe und Ton (Krisz 2026-10-20: „besseres Licht,
        Colorgrading, Geraeusche“). Die zwei Textstellen, mit denen der
        Viewer sich in three.js einhaengt (LOOK_HOOK in der Tonabbildung,
        OETF im OutputShader), stehen je genau einmal in dist/vendor/three;
        beide liest das Tor aus dem ausgelieferten Viewer. Die Lookwerte
        sind endliche Zahlen in der Form von LOOK_GLSL. Der Viewer liefert
        setSound und sound, der Controller gibt sound an initHangar, beide
        Hangarseiten tragen den Ton-Schalter. Ohne das faellt die Halle
        nach einem Update von three.js still auf den alten Look zurueck.
        Seit 20.10.2026 abends (Aufnahmen statt Synthese): Jeder Klang in
        SND_FILES liegt als MP3 in dem Ordner, den die Seite mitgibt
        (hall.lift.sound), und dessen Version ist der Inhalt der Dateien.
        Klinke: KLINKE_TON Klaenge. Seit 21.10.2026 (flotter Takt, Klaenge
        geschnitten): Der Anschlag beider Torklaenge (SND_HIT) liegt
        hoechstens TOR_TAKT_LUFT neben dem Ende der Bahn (HALL_GATE.ms).
    17  Bildablage der Schiffe (seit 25.10.2026, Krisz: alle Schiffe mit
        echten Texturen). Die Schiffs-GLBs in dist/hangar/ships tragen kein
        Bild mehr eingebettet, jeder Verweis ../tex/<inhalt>.<endung> liegt
        in dist/hangar/tex, und jeder Dateiname dort ist sha256 seines
        Inhalts (16 Zeichen; die URL steht ein Jahr im Cache). Deckel fuer
        GLB, Innenraeume und Ablage zusammen und je Datei, Klinke: Schiffe
        mit Ablage. Verwaiste Bilder: WARNUNG (Ballast, kein Schaden).
    18  Platzhaltermaterial (seit 27.10.2026, Krisz: weisses Cockpit der
        325a). Dreiecke der Schiffs-GLBs ohne Material oder mit namenlosem
        Material (Ersatz des Exports, im Hangar reinweiss) zaehlen. Seit dem
        Nachtrag keines mehr, ausser den Luecken im Spiel selbst
        (PLATZHALTER_AUSNAHMEN, je mit Anlass und Zombie-Waechter).
    19  Schiffswahl (seit 29.10.2026, Krisz: „painy“; Entwurf 2). Je
        Hangarseite: jede Karte zeigt ihr gerendertes Bild
        /hangar/cards/<id>.webp?v=, Bild und Umriss (top/) liegen in dist/,
        v ist sha256 beider Dateien (die URL steht lange im Cache), data-fp
        sind Breite und Laenge in Metern (zwei Zahlen > 0); eine Karte ohne
        eigenes Bild zeigt das des Wikis: WARNUNG, render-hangar-cards
        nachholen (Schiene C). data-q ist unter fold() des ausgelieferten
        Controllers unveraendert (sonst trifft die Suche diese Woerter nie),
        jeder Zweck aus data-p ist eine Stufe der Pille Wofuer, jede
        Unterrolle aus data-g eine Taste in #hgx-subs, jede Groesse eine
        Stufe der Pille Groesse, und jedes Schiff hat einen Zweck (sonst
        findet es keine Stufe der Pille Wofuer). Dazu Proben durch die ausgelieferte Suche
        (#hgx-vocab, parseQuery, findShip, dockSearch) ueber die Karten aus
        dist/, je Sprache: Spitzname, Zweck mit Crew, Fracht, Preis,
        Tippfehler. Klinken: Karten mit eigenem Bild, Proben.
    20  Begehbare Innenraeume (seit 29.10.2026, Krisz: „ja ich will auch
        in die innenräume“). Je Hangarseite: opts.interior nennt je
        Werkslack-Datei, die ein Schiff zeigt, einen Innenraum in
        dist/hangar/interior und seine Liste /hangar-innen/<id>.json (Lampen
        und Einstiegspunkte, jede mit Lage, Version gleich der des
        Innenraums); sein Hüllquader liegt im Hüllquader des Rumpfs (aus dem
        JSON-Teil beider GLB, Rand 0,5 m), der Knopf #hgx-walk steht auf der
        Seite. Ohne Einstiegspunkte: WARNUNG. Klinke: Innenraeume. [17]
        zaehlt die Innenraeume in Ablage und Deckel mit.
    21  Stationen (seit 10.11.2026, ROADMAP Phase 22 H1, Krisz: „okay baus
        mal“). Je Hangarseite: die Leiste #hgx-st traegt genau die Stationen
        des ausgelieferten Controllers (STATIONS) als Reiter, in seiner
        Folge, und den Knopf „Als Tafel“; opts.holo.module ist
        /assets/hangar-holo3d.js?v= mit dem Inhalt als Version, und das
        Modul exportiert holoLayer; der Viewer liefert station, canStation
        und onStation. Proben durch parseState/serializeState: jede Station
        hin und zurueck, mit ?tafel=1 und beim Teilen (bleibt daheim), das
        alte ?pane=ship als Uebersicht, Unsinn faellt auf die Vorgabe.
        Tafel „Ausruestung“ (Krisz 10.11.2026: Loadout in die Uebersicht,
        „eine zentrale Bedieneroberflaeche“): die Werkstatt gibt board und
        act heraus, der Controller reicht beides an die Halle, das Modul
        zeichnet sie; und jedes Wort, das die Werkstatt mit m('…') holt,
        steht auf beiden Seiten in #hgl-msg. Fehlt eines, zeigt die
        gezeichnete Tafel den rohen Schluessel, und kein Textpruefer sieht
        ihn. Tafeln am Boden schauen zur Kamera (Krisz 11.11.2026: „die
        sollen richtung kamera schauen“; ein verkehrtes Vorzeichen drehte
        sie bis dahin von der Bildmitte weg): panelYaw und panelSpread des
        ausgelieferten Moduls werden geladen und fuer drei Linsen (Jaeger,
        grosses Schiff mit weitem Blick, kleine Tafel) in vier
        Blickrichtungen je links, rechts und in der Mitte nachgerechnet.
        Die aeussere Kante steht naeher an der Kamera als die innere, im
        Bild um hoechstens FACE_RISE hoeher und um genau so viel, solange
        die Tafel der Kamera nicht ganz zugewandt ist; geradeaus dreht sie
        sich gar nicht, und die Breite im Bild stimmt mit einer eigenen
        Projektion ueberein. FACE_RISE selbst steht auf der angesehenen
        und abgenommenen Staerke (KANTE_ANGESEHEN).
        Auswahl als Fenster (seit 13.11.2026, Krisz: „wenn ich ein slot
        anclicke soll ein fenster daneben erscheinen … genau so wie jetzt
        nur nicht unten sondern extra kleines fenster an der seite“): die
        Liste der passenden Bauteile steht nicht mehr unter der offenen
        Zeile, sondern als eigenes Bild rechts neben der Tafel
        „Ausruestung“, in ihrer Ebene. Naht: drawPick steht im Modul und
        wird aufgestellt, die Tafel fragt am Bild, ob Platz ist. Rechnung
        am ausgelieferten Modul (pickFits, pickTop) mit eigener Geometrie:
        fuer jede Bildbreite von 761 bis 2600 px bleiben zwischen Fenster
        und Datenblatt wenigstens 40 px (Tafeln am Boden stehen geneigt,
        die innere obere Ecke des Datenblatts reicht so weit zur Mitte),
        bei 80 px Luft klappt es nie in die Liste, und es passt in Krisz'
        Fenster (1849 px). Dazu misst das Modul am Bild nach (pickClear):
        eine Tafel steht nicht immer an ihrem Platz (am Test vom
        13.11.2026 nach einem Groessenwechsel 66 px daneben), und liegt
        das Fenster am Datenblatt an, klappt die Auswahl unter ihre
        Zeile und bleibt dort, bis sich das Bild aendert. Senkrecht ragt es
        nie ueber die Tafel hinaus, beginnt nicht unter der offenen Zeile,
        und die Zeile liegt neben ihm, in beiden Massstaeben: neben einer
        Tafel am Boden ist es um PICK_K groesser gezeichnet (es steht dort
        weiter hinten), neben einer schwebenden so gross wie sie (pickK;
        am Test vom 13.11.2026 gesehen: an der Carrack war die Schrift im
        Fenster groesser als auf der Tafel). Der Name des Schiffs liegt
        als Text vor der Leinwand (am Test vom 13.11.2026 im niedrigen
        Bild 1440 x 620 ueber dem Kopf des Fensters gesehen): der Viewer
        meldet, wo er steht (name), das Fenster beginnt darunter
        (pickBelow, min in pickTop). Nachgerechnet: es beginnt nie ueber
        min, und pickBelow liefert die kleinste Stufe, mit der zwischen
        Name und Fenster PICK_NAME_AIR bleibt, auch an einer geneigten
        Tafel, die im Bild kuerzer ist. Platz an der Tafel: pickTop
        haelt nur die Oberkante, ein Fenster, das hoeher ist als die
        Tafel, hinge unten ueber sie hinaus (Review 13.11.2026: eine
        Tafel mit einem einzigen Slot ist 220 px hoch, das Fenster bekam
        wenigstens 240 px zugestanden, und nach dem Platz fragte das
        Modul nur unter dem Namen des Schiffs). pickMaxH gesteht ihm nie
        mehr zu, als in die Tafel passt (dort drei Teile statt vier), und
        was auch so nicht passt (mit Halterungen), klappt fuer diesen
        Slot unter seine Zeile (pickRoom), mit und ohne Namen. Klinken:
        Stationen, Proben, Woerter, Stellungen, Lagen des Fensters.
    22  Datenblatt des Bauteils (seit 11.11.2026, Krisz: „man koennte die
        itemdatenblatt seite direkt in das hangar reinbauen fuer komponente
        und waffen“). Steht ein Slot offen, zeigt die rechte Tafel sein
        Bauteil. Naht: die Werkstatt liefert sheet und nimmt peek, der
        Controller reicht item weiter, das Modul zeichnet drawItem, schickt
        peek und bekommt vom Viewer das Modell (part). Rang-Rechnung: das
        ausgelieferte Skript der Werkstatt wird geladen, und classRank,
        classStrip und LOWER bestehen Proben mit festen Zahlen (Platz mit
        Gleichstand, weniger ist besser, fehlender Wert, Streifen). Ein
        falscher Platz saehe auf der Tafel so glaubwuerdig aus wie ein
        richtiger. Wege: jedes Ziel von „Herstellen“ (cu) und jede
        Item-Seite (pg) liegt in dist/, in beiden Sprachen; sn und sl
        stehen genau an den Teilen mit Ladenpreis. Die Vorlagen der Links
        (data-item, data-pre) stehen an #hgl beider Seiten in ihrer
        Sprache. Klinken: Teile mit Laden, mit Rezept, mit Item-Seite,
        Proben.
    23  Raum der Kamera (seit 13.11.2026, Krisz: „es auch am glitchen wenn
        man zb grosse schiffe reinruft“). Die Grenze der Kamera war eine
        Kugel, die in die Breite der Halle passt; bei 21 Schiffen ragten
        Bug und Heck darueber hinaus, die Kamera stand ganz herausgezoomt
        im Rumpf, und bei 15 lag der Mindestabstand auf oder ueber der
        Kugel, also zoomte nichts. Kein Bild verriet es, solange niemand vor den Bug
        drehte. Der ausgelieferte Viewer wird geladen und camPlan rechnet
        jedes Schiff der Halle mit seinen Maszen aus dem Dock (Laenge und
        Breite: das Groessere aus data-v und dem Umriss data-fp; fehlt die
        Hoehe, wird sie geschaetzt): hinter Bug und Heck kommt die Kamera
        mindestens RAUM_LUFT m ueber die halbe Laenge, zwischen Mindest-
        abstand und Kugel bleiben mindestens RAUM_ZOOM m, der Gang zu den
        Stirnwaenden liegt im Raum (vor den Galerien, unter den Wannen,
        vor den Stirnwaenden), die Grenze ist rundum stetig (kein Sprung
        beim Drehen) und nirgends enger als die Kugel, und Schiffe bis
        34 m merken nichts (far = ball, Mindestabstand 0,45 x Spannweite). Dazu Proben mit festen Zahlen:
        die Grenzen von vier Schiffen, wie sie am 13.11.2026 gerendert und
        angesehen wurden. Wer CAM_AIR, CAM_SIDE, CAM_TOP, CAM_END oder
        CAM_NEAR aendert, rendert erst und zieht die Zahlen dann nach.
        Und am Rand des Gangs (Review der PR #354): Das Blickziel bleibt
        nicht in der Hallenmitte. Schieben traegt es bis neben den Gang
        (Carrack 5,75 m), ein Hardpoint liegt am Fluegelende. Dort sprang
        die Grenze beim Drehen von far auf die Kugel (Carrack 24,5 m,
        Idris 54,7 m bei 0,01 Grad), und bis dahin stand die Kamera ganz
        draussen neben dem Gang, wo der Federarm sie in einem Bild
        hereinriss (Carrack 37,6 m beim Schieben, 52,8 m beim Drehen).
        Je Schiff mit Gang werden 105 Ziele im, am und neben dem Gang
        gerechnet, je 2 859 Richtungen und 375 um 10 cm geschobene: Beim
        Drehen aendert sich die Grenze hoechstens um far² / Rand je
        Bogenmasz (Rand: Tiefe des Ziels der Startansicht im Gang), beim
        Schieben um far² / (Rand x Kugel) je Meter, am und neben dem Gang
        gilt die Kugel, jenseits der Kugel steht die Kamera im Gang, die
        Startansicht bleibt ungedaempft, und far ist hoechstens das
        RAUM_STEIL-Fache des Rands. Nicht endliche Zahlen sind
        ausdruecklich FEHLER: NaN besteht jeden Vergleich mit < und >,
        und eine Startansicht ohne Zahl (home: NaN) lief gruen durch.
        Und die Buehne nutzt den gerechneten Raum: Ihre Grenzen kommen
        aus camSpace, keepRoom laeuft nach controls.update vor keepFree.
        Und der Federarm ruht: Haelt eine Wand die Kamera vor dem
        gewuenschten Abstand, gleitet sie je Bild hinaus und camPull holt
        sie zurueck, je nach Start um Bruchteile eines Millimeters anders.
        Die Tafeln hielten sie darum nie fuer ruhend und fanden ihren
        Platz nicht (Ausruestung vor den Schiffswerten), der Viewer
        schlief nie ein. Mit der Raste (camRest) steht sie auf das Bit
        gleich: gerechnet an 16 Lagen ueber je 360 Bilder wechselnder
        Dauer, dazu rueckt die Wand heran und zurueck, und keepFree
        stellt die Kamera auf den Halt von camRest.
        Klinken: Schiffe, davon mit Gang, Proben, Lagen des Federarms,
        Ziele am Rand des Gangs.
    24  Hangargroessen (seit 13.11.2026, Krisz: „small Hangar, Medium,
        large und extra large einführen genau wie ingame, dann haben wir
        auch richtige grössenreferenzen“). Die Halle wuchs fuer jedes
        Schiff auf sein Masz, 19 verschiedene Hallen fuer 190 Schiffe.
        Jetzt rastet sie auf eine von vier Stufen ein (HALL_GROW.sizes im
        Viewer), und die Stufe eines Schiffs kommt aus seiner
        Groessenklasse (fuenftes Glied von models[id] in #hg-stage).
        Geprueft wird: (a) die Stufen selbst, vier in der Folge S, M, L,
        XL, die kleinste ohne Zuwachs, jede in jeder Richtung mindestens
        so grosz wie die vorige, je Seite in ganzen Schritten der
        Bodenkachel, und Feld und freie Hoehe jeder Stufe wie im Entwurf
        abgenommen (GROESSE_FELD: wer sie aendert, rendert erst); (b)
        jedes Schiff der Halle mit den Maszen wie in [23]: die Stufe der
        Seite ist die seiner Groessenklasse (vehicles.json), camPlan des
        ausgelieferten Viewers nennt eine Stufe und genau deren Zuwachs,
        nie eine kleinere als die des Schiffs, und das Schiff steht mit
        1 m Rand auf dem Feld und 4 m unter den Wannen (hier selbst
        nachgemessen, nicht dem Viewer geglaubt); (c) Abweichungen von der
        Groessenklasse sind benannt (GROESSE_AUSNAHMEN, je mit Anlass und
        Zombie-Waechter): Der Clipper ist breiter als das Feld seiner
        Stufe, die Javelin faszt keine. Eine neue Abweichung ohne Eintrag
        ist WARNUNG, kein FEHLER: Die Halle faszt das Schiff, und die
        Zeile nennt die Halle, in der es steht; (d) die Naht: growFor
        nimmt growPick und meldet die Stufe, show() traegt Id und Stufe
        in die Masze, der Controller gibt die Stufe mit und hoert auf
        onHangar, Titelblock und Hologramm bekommen die Zeile; dazu der
        Hallenwechsel ohne Neuladen (14.11.2026, eigene Halle je Stufe):
        Verlangt ein Schiff die Halle einer anderen Stufe, baut der
        Controller die Buehne um (umbauen), erst ab, dann neu, und eine
        abgebaute Buehne gibt ihren Zeichenkontext auf, meldet der Seite
        nichts mehr und laedt nichts mehr; (e) die
        Woerter der Zeile stehen auf beiden Seiten, mit ihren
        Platzhaltern, deutsch anders als englisch. Klinken: Schiffe, je
        Stufe, Stellen der Naht, Woerter.
    25  Schild der Werkstatt (seit 24.11.2026, UX-Prüfung P19: der
        Hangar zeigte bei der Prospector 4.320 HP, das Loadout 6.480 HP).
        Es laufen höchstens SCHILDE_AKTIV Generatoren, die stärksten
        (aktiveSchilde in assets/hangar-layouts.js). Geprüft wird mit den
        ausgelieferten Funktionen: Je Schiff mit Generatoren in
        dist/hangar-layouts.json ist die Serien-Summe von groupTotals
        gleich dem Schildwert des Schiffs (vehicles.json shieldHp), den
        Übersicht und Schiffsblatt zeigen. Reißt es, zeigten Hangar,
        Loadout und Schiffsblatt verschiedene Zahlen. Dazu: SCHILDE_AKTIV
        in src/lib/hangar/bay.ts (Zusatz „2 von 3 laufen“) ist dieselbe
        Zahl. Klinken: Schiffe mit Generatoren, Schiffe mit mehr
        Generatoren, als laufen. Schiffe, deren Generator in der
        Werkstatt kein Serienteil hat (Banu Defender, Javelin),
        summiert die Werkstatt nicht; sie werden gezählt und genannt.
        Seit 28.11.2026: jede Bucht, deren Schiff einen Schild hat
        (shieldHp > 0), hat in der Werkstatt einen Schildslot; die
        Generatoren der Bodenfahrzeuge haben Groesse 0 und fehlten.
        Klinke: Buchten mit Schild am Schiff.
    27  Dreiecksbudget der Schiffe (seit 29.11.2026, Paket Q3 der
        zweiten Hangar-Runde, Krisz: „mach alle“). Regel und Liste in
        scripts/lib/hangar-dreiecke.mjs: 200.000 Dreiecke, ab 60 m
        Länge 400.000, doppelt für die am stärksten gekürzten (DOPPELT).
        (a) Jedes Schiff im Manifest ist mit dem Budget seiner Länge
        gebaut (Fahrzeugdaten, ohne sie die vom Bau am Rumpf gemessene);
        Schiffe ganz ohne Länge haben einen Deckel, der nur sinkt.
        (b) Jedes Schiff in DOPPELT trägt im ausgelieferten GLB
        mindestens die Dreiecke seines Q3-Baus (Klinke je Schiff), und
        Manifest und GLB nennen dieselbe Zahl (bis auf 1 ‰ entartete
        Dreiecke, die Draco beim Packen verwirft). (c) Zombie-Wächter:
        braucht ein Schiff in DOPPELT nicht mehr als das Vierfache des
        normalen Budgets, ist der Anlass weg.
    28  Fernsteuer-Tuerme des Piloten (seit 28.11.2026): jeder
        Waffenslot an einem Fernsteuer-Turm (src/data/ship-loadouts.json
        turretKind remote) steht in der Gruppe pilot, wenn laut
        src/data/ship-turret-control.json ein Pilotensitz ihn steuert,
        sonst in remote. Ausnahme: ein Turm nur fuer die Fernkamera mit
        einem Schuetzensitz ueber dem Piloten bleibt in remote. Die
        Regel steht im Tor noch einmal, unabhaengig von pilotSteers.
        Port-Namen klein (turretStations schreibt sie wie das Spiel).
        pilotTurm in dist/hangar-layouts.json nennt genau diese Slots,
        und die Kachel Feuerkraft der Halle zieht sie bei dps ab und
        zaehlt sie bei tdps (der Kennwert des Schiffs fuehrt sie bei den
        Tuermen; Raketenwerfer in keiner): Proben der Regel, je Schiff
        die Aufteilung gegen die eigene Rechnung (FEHLER) und die Serie
        gegen pilotDps/turretDps in vehicles.json (Abweichung WARNUNG,
        Klinke ueber alle stimmigen Kacheln). Naehte im Code ohne
        Kommentare: board() reicht holoKacheln unveraendert als tiles,
        der Controller liest lo.tiles, mainWeapon und siblings fuehren
        pilotTurm (platzGruppe). Steuerdaten fuer einen Port, der kein
        Fernsteuer-Stand ist: WARNUNG (Datenlaeufe passen nicht
        zusammen). Klinken: Slots an Fernsteuer-Tuermen, davon beim
        Piloten, Schiffe damit, stimmige Kacheln.
    29  Takt des Schirms (seit 03.12.2026, Large-Ausbau, Messung auf
        Krisz' PC): schirmTakt im ausgelieferten Viewer schaetzt den Takt
        nur aus Abstaenden nach Aufrufen ohne Bild. Vier Folgen: 240-Hz-
        Schirm mit Aufrufen alle 6 ms, jedes zweite Bild gezeichnet und
        12 ms lang (die alte Schaetzung kippte hier auf 12 ms, der Deckel
        beim Bedienen sprang von 56 auf 83 Bilder je Sekunde); dieselbe
        mit kurzen Bildern; 60 Hz mit jedem Bild gezeichnet (Startwert
        bleibt); 144 Hz mit jedem sechsten. Jede Schaetzung auf 0,05 ms.
        Die Selbstauskunft zaehlt nur Folgen, die gelaufen sind (Review
        von #517: fehlte schirmTakt, stand dort trotzdem „4 von 4“).

   VORGEFUEHRT ROT (die Meldungen stehen in den Commit-Botschaften, ab ev
   in Klammern hinter der Vorfuehrung):
     a  dist/hangar-bay/aegs-gladius.html nach dem Bauen loeschen   -> [1]
     b  toGltf() in src/lib/hangar/ports.ts auf (x, y, z), bauen    -> [3b]
        ([3a] und [5] bleiben gruen: Punkte, Box und Zahlen wandern
        gemeinsam — genau dafuer gibt es 3b)
     c  joinItem() in src/lib/hangar/bay.ts ohne Namensnormalisierung,
        bauen                                                       -> [5]
     d  in dist/hangar.html einer Karte einen Wert aus data-v nehmen  -> [10]
     e  in dist/hangar.html zwei Werte einer Karte tauschen          -> [10]
     f  in einer gebauten Bucht einen Port gross schreiben           -> [11]
     g  in dist/assets/hangar-viewer.js GPU_WEAK ohne u?hd           -> [12]
     g2 dort TEX_PHONE_AUTO = 512 (13.11.2026: die Automatik am
        Telefon luede wieder 512 MB Texturen)                        -> [12]
     g3 dort TEX_PHONE mittel: 512 (die Stufen von Hand laegen
        wieder aufeinander)                                         -> [12]
     g4 dort dem Loader den Deckel nehmen (embeddedImages(8, …)
        ohne SMALL ? TEX_MAX : 0): alle Bilder wieder in voller
        Groesse zugleich im Speicher                                -> [12]
     g5 dort in limiter() den Platz nach einer Aufgabe nicht mehr
        freigeben (.finally(done) gestrichen): 3 von 12 Aufgaben,
        das Laden bliebe nach drei Bildern stehen                   -> [12]
     g6 dort in fitSize() Math.max durch Math.min ersetzen: ein
        Bild 1024 x 512 kaeme mit 512 x 256 statt 256 x 128         -> [12]
     g7 in dist/assets/hangar-overview.js sofort: TELEFON durch
        sofort: false ersetzen (am Telefon zaehlte der erste
        Abbruch wieder nur)                                         -> [12]
     g8 dort laufPhase('steht') streichen (die Spur hielte jeden
        Abbruch fuer einen beim Aufbau)                             -> [12]
     g9 in dist/de/hangar.html data-spur-kontext streichen (die
        Zeile liesse aus, was abbrach)                              -> [12]
     g10 dort WAECHTER.v auf 1 (alte Deckel gaelten wieder)         -> [12]
     g11 in dist/assets/hangar-viewer.js TEX_PHONE_CAP mittel: 256
        (unter dem Deckel des Waechters luede jede Stufe wieder
        dieselbe Kante)                                             -> [12]
     g12 in dist/assets/hangar-overview.js meldungPlatz(); nach
        fallback.hidden = false in noStage() streichen (am Telefon
        ragte die Meldung mit Verlauf in die Knoepfe des Titels)    -> [12]
     g13 dort in waechterOffen() die Pruefung o.v !== WAECHTER.v
        streichen (ein Lauf von vor einem Update setzte der neuen
        Halle am Telefon sofort einen Deckel)                       -> [12]
     g14 dort meldungPlatz(); nach dem Tausch der Regionen in
        showBay() streichen (ein laengerer Schiffsname schoebe die
        Knoepfe des Titels unter eine sichtbare Meldung)            -> [12]
     g15 in dist/assets/hangar-viewer.js in fitImage() return own
        durch return null ersetzen: ohne createImageBitmap bliebe
        jedes Bild gross, 903 statt 198 MB Texturen                 -> [12]
     g16 in dist/assets/hangar-overview.js in offenSetzen() die
        Zeile laeufeAendern(…) streichen (14.11.2026: der Vermerk
        stuende wieder nur in der Registerkarte, und ein Browser,
        der sie nach dem Absturz neu aufbaut, luede ohne Ende)      -> [12]
     g17 dort in waechterBefund() die Zeile mit wie: 'start'
        streichen (ohne Vermerk zaehlte am Telefon nichts mehr)     -> [12]
     g18 dort anlaufSetzen(); nach offenSetzen(); in startBuehne
        streichen (kein Start truege sich mehr ein)                 -> [12]
     g19 dort in waechterLeicht() !!telefon durch false ersetzen
        (unter dem Deckel luede das Telefon dreimal die echte
        Halle, rund 950 statt 340 MB)                               -> [12]
     g20 dort hall: null, crew: null aus dem Aufruf nehmen (die
        leichte Buehne bekaeme die echte Halle doch)                -> [12]
     g21 dort WAECHTER.anlauf.zahl auf 4 (ohne Vermerk liefe die
        Schleife zehn statt sechs Laeufe)                           -> [12]
     g22 dort WAECHTER.anlauf.ruhe auf 5e3 (die Liste der Starts
        waere leer, bevor der Speicher nach dem Laden faellt)       -> [12]
     g23 in dist/de/hangar.html den Knopf #hgx-leicht-voll
        streichen (aus der leichten Ansicht fuehrte kein Weg zur
        vollen Halle)                                               -> [12]
     g24 dort data-geraet an #hg-fallback streichen (die Meldung
        nennte das Geraet nicht mehr)                               -> [12]
     g25 in dist/assets/hangar-viewer.js if (!REAL) buildStage();
        streichen (ohne echte Halle stuende das Schiff im Leeren)   -> [12]
     g26 in dist/assets/hangar-overview.js anlaufAbschied(); aus
        dem pagehide-Lauscher nehmen (wer die Seite dreimal kurz
        besucht, bekaeme die leichte Ansicht)                       -> [12]
     g27 dort in abbruch() die Zeile anlaufWeg(); streichen
        (derselbe Abbruch zaehlte ueber die Starts noch einmal)     -> [12]
     g28 dort im Vermerk der Registerkarte v: WAECHTER.v streichen
        (kein Vermerk der Registerkarte zaehlte mehr)               -> [12]
     g29 dort in waechterStart() das return 'aus' nach einem
        nicht gemerkten Abbruch streichen                           -> [12]
     g30 dort anlaufAbschied(); aus laufEnde() nehmen (drei Starts
        mit Meldung zaehlten als Abbruch)                           -> [12]
     g31 dort im visibilitychange-Lauscher anlaufAbschied(); nehmen
        (Review zu PR 363, nachgestellt: drei Hangarseiten
        nacheinander in neuen Registerkarten, und die dritte bekam
        ohne jeden Abbruch die leichte Ansicht)                     -> [12]
     g32 dort in waechterBefund() den Filter nach lebt streichen
        (Starts lebender Laeufe zaehlten wieder als Abbruch)        -> [12]
     g33 dort in waechterStart() tot: meine durch tot: tot ersetzen
        (zwei Starts im selben Augenblick zaehlten denselben toten
        Lauf beide)                                                 -> [12]
     g34 dort in waechterAnspruch() den Filter durch tot ersetzen
        (dasselbe ueber das Modul)                                  -> [12]
     g35 dort im Vermerk der Registerkarte g streichen (ein Lauf,
        den ein anderer Start im Speicher des Geraets schon
        gezaehlt hat, zaehlte in der eigenen Registerkarte noch
        einmal)                                                     -> [12]
     g36 dort const GERAET = TELEFON && !!kanal; durch !!kanal
        ersetzen (am PC hielte ein zweites Hangar-Fenster eines,
        das gerade laedt, fuer abgebrochen)                         -> [12]
     g37 in dist/assets/hangar-viewer.js in renderMirror() die
        Zeile for (const n of small) n.visible = false; streichen
        (das Spiegelbild zeichnete wieder jedes Teil des Schiffs),
        und getrennt MIRROR_MIN_PX = 40 (ihm fehlten sichtbare
        Teile)                                                      -> [12]
     h  dist/hangar/weapons/ndb-30-repeater.glb loeschen             -> [13]
     i  in dist/hangar-layouts.json models leeren                    -> [13]
     i2 dist/hangar/components/POWR_AEGS_S04_Idris_SCItem.glb
        loeschen (Serienteil von 36 Ankern)                         -> [13]
     j  in dist/hangar-layouts.json einen Ton auf 'rot' setzen       -> [14]
     k  in dist/hangar-layouts.json die Serienpalette der Gladius
        verstellen (Ton trifft kein Material mehr)                   -> [14]
     l  in dist/hangar-layouts.json die Torpedos aus items nehmen    -> [15]
     m  in dist/hangar-layouts.json die Plaetze der MSD-322 auf 3
        setzen (Serie passt nicht mehr zum Slot)                     -> [15]
     n  in dist/vendor/three/three.module.min.js den Einhaengepunkt
        CustomToneMapping umbenennen                                -> [16]
     o  in dist/hangar.html data-off des Ton-Schalters entfernen    -> [16]
     p  dist/hangar/ton/tor-zu.mp3 loeschen                         -> [16]
     q  in dist/assets/hangar-viewer.js HALL_GATE.ms auf 15000        -> [16]
     r  dist/hangar/tex/00027238071d0638.webp loeschen               -> [17]
        (fehlt fuer rsi-constellation-andromeda.glb)
     s  dist/hangar/ships/orig-300i.glb durch die Fassung mit
        eingebetteten Bildern ersetzen                              -> [17]
        (147 Bilder eingebettet, und Klinke 9 < 10)
     t  ein Bild der Ablage mit dem Inhalt eines anderen
        ueberschreiben                                              -> [17]
     u  in dist/hangar/ships/aegs-gladius.glb dem Material
        metal_steel_025 den Namen nehmen (27.10.2026, nach dem
        Nachtrag: aegs-gladius 25072 Dreiecke)                      -> [18]
     v  in dist/hangar/ships/rsi-scorpius-antares.glb dem namenlosen
        Material einen Namen geben (Ausnahme ohne Anlass)            -> [18]
     w  dist/hangar/cards/top/aegs-gladius.webp loeschen             -> [19]
     x  in dist/hangar.html einem data-q ein „Jäger“ geben           -> [19]
     y  in dist/hangar.html im #hgx-vocab den Spitznamen cutty
        streichen (29.10.2026: „cutty“ -> drak-cutter vorn)          -> [19]
     z  Bau vor dem Nachtrag in finder.ts (Laufbahn, Boden ohne
        Rollendaten): 6 Schiffe ohne Zweck (vier ATLS, Clipper,
        Retaliator)                                                  -> [19]
    aa  in dist/hangar/interior/misc-freelancer.glb die Wurzeln um
        6 m nach hinten setzen (30.10.2026: ragt 1.81 m ueber den
        Rumpf)                                                       -> [20]
    bb  dist/hangar-innen/drak-cutlass-black.json loeschen           -> [20]
    cc  Bau mit 5 statt 26 Innenraeumen (30.10.2026, vor dem
        zweiten Stapel des PCs: Klinke 26)                          -> [20]
    dd  in dist/assets/hangar-overview.js ?pane=ship nicht mehr als
        Uebersicht lesen                                            -> [21]
    ee  dist/assets/hangar-holo3d.js nach dem Bauen aendern (Version
        passt nicht mehr zum Inhalt)                                -> [21]
    ff  den Schluessel station, aus dem Rueckgabeobjekt von
        dist/assets/hangar-viewer.js streichen (Kommentare nennen ihn
        weiter; bis cubic auf PR #327 hielten sie die Pruefung gruen) -> [21]
    gg  in dist/assets/hangar-holo3d.js beim Material der Tafel
        depthTest: false streichen (10.11.2026: Halle schnitt die
        Ironclad-Tafel an)                                          -> [21]
    hh  in dist/hangar.html das Wort data-m="holo.title" aus #hgl-msg
        streichen (10.11.2026: vor dem Neubau stand „HOLO.TITLE“ als
        Kopf der Tafel)                                             -> [21]
    ii  in dist/assets/hangar-layouts.js board aus der Rueckgabe von
        initWorkshop streichen                                      -> [21]
    jj  in dist/hangar-layouts.json dem Attrition-3 als Weg ins
        Crafting (cu) eine Seite geben, die es nicht gibt           -> [22]
    kk  in dist/assets/hangar-holo3d.js drawItem umbenennen (die
        rechte Tafel bliebe beim Schiff; [21] reisst mit, weil die
        Version nicht mehr zum Inhalt passt)                        -> [22]
    ll  in dist/assets/hangar-layouts.js classRank um eins
        verschieben (rank: better statt better + 1): jeder Platz
        auf der Tafel saehe richtig aus und waere falsch            -> [22]
    mm  in dist/hangar.html data-item von #hgl streichen (der Knopf
        „Item-Seite“ fehlte auf der englischen Tafel)               -> [22]
    nn  Neubau mit der Reparatur vertauschter Netze ohne leeren
        Anker (11.11.2026: Starlifter-Kraftwerke, Bugwaffe 300i und
        350r, 2212 statt 2220 Tausch-Ports)                         -> [13]
    oo  in dist/assets/hangar-holo3d.js panelYaw zur falschen Seite
        drehen (flat - statt flat +): die aeussere Kante stuende
        -7,6 % hoeher, die Tafel schaute weg                        -> [21]
    pp  dort den Export von panelYaw streichen: 0 statt 36
        Stellungen nachgerechnet                                    -> [21]
    qq  dort panelSpread immer 1 liefern lassen: die Tafel wuerde
        im Bild breiter als gezeichnet (1,0865)                     -> [21]
    ss  dort die Grenze aus panelYaw nehmen (immer ganz zur
        Kamera): 14,6 % am Jaeger, 30,4 % am grossen Schiff         -> [21]
    tt  dort FACE_RISE auf 0.08 setzen: die Stellungen bestuenden,
        die abgenommene Staerke gaelte nicht mehr                   -> [21]
    uu  in dist/assets/hangar-viewer.js die Grenzen von vor dem
        13.11.2026 (camSpace: min 0,45 x Spannweite, far = ball):
        kein Schiff mit Gang, kleinste Luft -23,50 m, kleinster
        Zoom 0 m, 100 Befunde                                       -> [23]
    vv  dort in camReach die Kugel nicht mehr als Untergrenze
        nehmen (return L): zur Seite stuende die Kamera naeher als
        bisher. Das Tor blieb dabei erst gruen; seither prueft es
        die Kugel als Untergrenze                                   -> [23]
    ww  dort CAM_SIDE auf [1, 0] setzen: der Gang reicht in die
        Galerien, und die abgenommenen Zahlen gelten nicht mehr     -> [23]
    xx  dort in camReach im Gang gleich far liefern (return L >
        sp.ball ? sp.far : sp.ball): die Grenze springt beim Drehen -> [23]
    yy  dort im Bild der Buehne keepRoom(); vor keepFree(); streichen:
        die Kamera bliebe nicht in dem Raum, den das Tor rechnet     -> [23]
    zz  dort die Raste des Federarms abstellen (camRest: same =
        false): 13 FEHLER, die Kamera stuende an 102 Stellen in 120
        Bildern, 0,38 mm auseinander (Carrack, Wand bei 75,98 m)    -> [23]
    ab  dort in keepFree die Kamera wieder nur auf das Ergebnis
        der Suche stellen (c.copy(keepAt(t, lo))): die gerechnete
        Ruhe gaelte im Hangar nicht                                 -> [23]
    ac  dort camReach wie im ersten Stand der PR #354 (let L =
        sp.far, ohne die Tiefe des Ziels): 197 Befunde, die Grenze
        springt beim Drehen (600i: 17,24 m bei 0,49 Grad, erlaubt
        1,48), neben dem Gang darf die Kamera bis far              -> [23]
    ad  dort neben dem Gang die Kugel, im Gang aber far ohne die
        Wurzel (let L = sp.far): 77 Befunde, 890 Jump 1,02 m vor dem
        Rand 57,87 m bei 0,49 Grad (erlaubt 4,84)                   -> [23]
    ae  dort statt der Wurzel die vierte Wurzel: 44 Befunde, die
        Grenze dreht steiler als um das Ziel der Startansicht
        (Carrack 3,62 m bei 0,49 Grad, erlaubt 3,21)                -> [23]
    af  dort in camSpace min = NaN: 190 Befunde „keine endliche
        Zahl“, alle 16 Proben rot. Das Tor von vor dem Review
        meldete dazu 0 Befunde, die 16 Proben bestanden mit NaN,
        nur die Klinke der Gaenge hielt                             -> [23]
    ag  dort in camSpace edge = 60: die Startansicht waere
        gedaempft (Carrack home 57,45 statt 74,03 m, 600i nur 0,16 m
        hinter Bug und Heck)                                        -> [23]
    ah  dort in camPlan home: NaN: 190 Befunde und 4 Proben rot.
        Das Tor von vor dem Review blieb dabei ganz gruen           -> [23]
    ai  in dist/assets/hangar-viewer.js die Zeile streichen, die
        capabilities.maxTextures anhebt (13.11.2026)                -> [12]
    aj  dort den Getter colorTexture von BatchedMesh streichen      -> [12]
    ak  in dist/assets/hangar-holo3d.js forceSinglePass aus basic()
        nehmen ([21] reisst mit: Version passt nicht mehr)          -> [12]
    al  in dist/assets/hangar-viewer.js plane.deleteAttribute('normal')
        aus buildComposer() streichen (13.11.2026; im Browser reisst
        check:hangar-shader: 12 von 12 erst beim Probebild)         -> [12]
    am  dort eine Umgebungskugel wieder mit eigenem
        new THREE.PMREMGenerator(renderer) bauen                    -> [12]
    an  dort in texBudget() p.fragmentShader streichen              -> [12]
    ao  dort in captureHallEnv() stLayer?.mirror(true) streichen
        (13.11.2026: die Kugel der Halle kaeme wieder mit den
        Hologrammen der Stationen)                                  -> [12]
    ap  dort in captureHallEnv() die Zeile const unrest = hallRest();
        streichen (13.11.2026: nach einem Schiffswechsel kaeme die
        Kugel wieder vom geschlossenen Tor statt vom Schiffsfeld,
        ein Viertel bis ein Drittel dunkler)                        -> [12]
    aq  dort in growStep() scaleLamps() am Ende des Gleitens wieder
        durch renderHallShadows() ersetzen (der Schatten des Schiffs
        bliebe nach dem Wechsel groeber als nach frischem Laden)    -> [12]
    ar  in dist/assets/hangar-holo3d.js pickFits immer true liefern
        lassen: bei 761 px laege das Fenster der Auswahl 390 px
        ueber dem Datenblatt                                        -> [21]
    as  dort pickFits immer false liefern lassen: die Auswahl
        klappte ueberall wieder unter ihre Zeile                    -> [21]
    at  dort in pickTop die Grenze an der Hoehe der Tafel
        streichen: das Fenster hinge bis zu 39 px unter der Tafel   -> [21]
    au  dort drawPick umbenennen (das Fenster stuende nicht mehr
        da; die Version passt dann auch nicht mehr zum Inhalt)      -> [21]
    av  dort pickK immer PICK_K liefern lassen: neben einer
        schwebenden Tafel waere das Fenster 12 % groesser als sie  -> [21]
    aw  dort pickClear immer true liefern lassen: das Fenster
        duerfte am Datenblatt anliegen oder darueber stehen         -> [21]
    ax  dort PICK_AIR auf 14 setzen: bei 1279 px blieben 14 px
        zwischen Fenster und der geneigten Ecke des Datenblatts    -> [21]
    ay  dort in placeFly die Messung am Bild streichen: eine
        verrueckte Tafel schoebe das Fenster ans Datenblatt         -> [21]
    az  dort in pickTop min nicht mehr beachten (untere Grenze 0):
        das Fenster beganne wieder unter dem Namen des Schiffs      -> [21]
    ba  dort in pickBelow den Massstab s nicht mehr teilen: an
        einer geneigten Tafel reichte der Name ins Fenster          -> [21]
    bc  in dist/assets/hangar-viewer.js "sizes" aus HALL_GROW nehmen
        (14.11.2026; die Halle wuechse wieder je Schiff: 7 Befunde,
        [23] reisst mit an den Proben Carrack, Idris-M und
        Constellation)                                              -> [24]
    bd  dort Medium 20 statt 24 m breiter: kein ganzer Kachelschritt,
        Feld 52 statt 56 m, die Ausnahme Clipper nennt die falsche
        Stufe; WARNUNG nennt Clipper und Star Runner in Large       -> [24]
    be  dort Large 72 statt 64 m laenger (Feld 88 x 168 m)          -> [24]
    bf  dort Medium und Large vertauscht                            -> [24]
    bg  dort in growPick die Stufe ohne Messen nehmen (if (true)):
        Clipper ragt 19,5 m ueber das Feld von Small, beide
        Ausnahmen verlieren ihren Anlass, [23] reisst an der Javelin -> [24]
    bh  dort growPick bei Small beginnen lassen statt bei der Stufe
        des Schiffs: 19 Befunde (600i in Medium statt Large), WARNUNG
        nennt 31 Schiffe                                            -> [24]
    bi  dort in growFor() die Zeile mit hangarTell() streichen      -> [24]
    bj  dort in show() hangar aus info nehmen                       -> [24]
    bk  in dist/assets/hangar-overview.js hangar aus dem Aufruf von
        viewer.show() nehmen                                        -> [24]
    bl  dort v.onHangar?.(onHangar) streichen                       -> [24]
    bm  in dist/hangar.html der Carrack in #hg-stage die Stufe S
        geben                                                       -> [24]
    bn  dort dem Clipper die Stufe M geben (Ausnahme ohne Anlass:
        Zombie-Waechter)                                            -> [24]
    bo  dort der Gladius das fuenfte Glied nehmen ([1] reisst mit:
        Form von models)                                            -> [24]
    bp  in dist/de/hangar.html data-own der Vorlage leeren          -> [24]
    bq  in dist/hangar.html die Zeile #hgx-gr streichen             -> [24]
    br  dort allen Schiffen der Stufe Medium S geben: 14 Befunde,
        WARNUNG nennt 22 Schiffe                                    -> [24]
    bs  in dist/assets/hangar-viewer.js t.hangar aus den Zeilen des
        Hologramms nehmen                                           -> [24]
    bt  in dist/assets/hangar-overview.js hangar aus labelOf() nehmen -> [24]
    bu  in dist/assets/hangar-holo3d.js pickRoom immer true liefern
        lassen: ein Fenster, das hoeher ist als die Tafel, hinge
        unten ueber sie hinaus                                      -> [21]
    bv  dort in placeFly vor !pickRoom( wieder min && setzen: ohne
        den Namen des Schiffs fragte niemand mehr nach dem Platz    -> [21]
    bw  dort pickMaxH wieder wenigstens PICK_MIN_H liefern lassen
        (Math.max(PICK_MIN_H, (boardH - min - 8) / k)): an einer
        Tafel mit einem Slot zeigte das Fenster vier Teile und
        hinge 35 px unter ihr                                       -> [21]
    bx  dort in redraw die Hoehe des Fensters wieder ohne pickMaxH
        setzen (P.ui.maxH = 600)                                    -> [21]
    by  in dist/assets/hangar-viewer.js name: () => holo.rect() aus
        dem Aufruf von holoLayer nehmen: das Fenster wuesste nicht
        mehr, wo der Name steht                                     -> [21]
    bz  in dist/assets/hangar-overview.js in viewerShow() statt
        umbauen() wieder location.reload() (14.11.2026,
        Hallenwechsel ohne Neuladen)                                -> [24]
    ca  dort in umbauen() die Zeile halter.ab() streichen           -> [24]
    cb  dort in halter.ab() das dispose() streichen                 -> [24]
    cd  in dist/assets/hangar-viewer.js in dispose() die Zeile
        streichen, die die Horcher der Seite loest                  -> [24]
    ce  dort in dispose() renderer.forceContextLoss() streichen     -> [24]
    cf  dort fetchGltf ohne die Frage nach tot                      -> [24]
    cg  in dist/assets/hangar-overview.js in umbauen() die Zeile
        loadEl.dataset.umbau = ''; streichen (14.11.2026, Wort
        des Hallenwechsels unter dem Ladebalken)                    -> [24]
    ch  dort in standbildWeg() delete loadEl.dataset.umbau; hinter
        die Frage nach dem Bild (if (!el) return;) setzen           -> [24]
    ci  in dist/hangar.html das <em> aus #hg-load nehmen            -> [24]
    cj  in dist/de/hangar.html das Wort englisch schreiben          -> [24]
    ck  in dist/hangar.html .hg-load em{display:none} streichen     -> [24]
    cl  in dist/assets/hangar-viewer.js in der Leuchtregel der
        Halle (fest ? /_mtl_.*glow/i : /light|glow/i) wieder durch
        /light|glow/i ersetzen (14.11.2026, Lampengehäuse der
        Industrie-Hallen leuchteten mit)                            -> [24]
    cm  dort an der Würfellage (boxProject) die Bedingung
        !(m.alphaTest > 0) streichen                                -> [24]
    cn  in dist/assets/hangar-overview.js im Stellvertreter der
        Bühne (buehnenHalter) die Zeile streichen, die sound() mit
        setSound mitführt (14.11.2026, Befund von CodeRabbit an
        PR #371: Ton während des Hallenwechsels nicht wieder
        abschaltbar). Das Verhalten selbst prüft
        tests/e2e/hangar-halter.test.js, dort ohne die Zeile
        5 von 6 grün                                                -> [24]
    co  dort in umbauen() die Frage nach dem verlorenen Kontext am
        Anfang des Durchgangs streichen (if (verloren()) …;
        14.11.2026, dritte Runde desselben Reviews: Abbau der
        Bühne mitten im Laden und Umbau nach einem verlorenen
        Zeichenkontext)                                             -> [24]
    cp  dort dieselbe Frage vor dem Abbau streichen (nach dem
        Warten auf das Standbild)                                   -> [24]
    cq  in dist/assets/hangar-viewer.js die Pause der Bühne ohne
        die Frage nach tot (rast: nur await nextTask())             -> [24], zweimal
    cr  dort die Maße des Schiffs wieder mit der bloßen Pause
        rechnen (robustBox mit slicer(12, nextTask))                -> [24]
    cs  dort im Takt von fertigUebersetzt if (tot) return;
        streichen                                                   -> [24]
    ct  dort in compileFor wieder mit renderer.compileAsync
        warten                                                      -> [24], zweimal
    cu  dort in dispose() renderer.dispose() hinter
        forceContextLoss streichen                                  -> [24]
        Was diese sieben Stellen im Browser bewirken, zeigte eine
        Probe außerhalb des Repos (Hallenwechsel mitten im Laden,
        Stand davor gegen diesen); die Zahlen stehen in der PR der
        Large-Halle.
    cv  dort in embeddedImages() die Frage am Anfang von bild()
        streichen (if (ende()) return nie();; 15.11.2026, vierte
        Runde desselben Reviews: Jeder Zwilling, den der Abbau
        abbricht, kam neben der neuen Halle noch einmal aus dem
        WebP)                                                       -> [24]
    cw  dort die Zeile streichen, mit der sich die Bühne dem
        Loader ihrer Bilder nennt (images.buehne = …)               -> [24]
    cx  dort in dispose() abbau.abort() streichen                   -> [24]
    cy  dort in embeddedImages() die Frage am Anfang von decode()
        streichen (ende() ? nie() : …; 15.11.2026, fünfte Runde
        desselben Reviews: Am Telefon warten die Bilder im
        Limiter, und was beim Abbau dort wartete, wurde neben
        der neuen Halle noch ausgepackt und verkleinert)            -> [24]
    cz  dort decode() nach dem Auspacken nicht mehr fragen lassen
        (.then((b) => { if (!ende()) return b; …) streichen)        -> [24]
    da  dort die Frage am Anfang von loadImageSource streichen      -> [24]
    db  dort vor einem Abruf im Rumpf von initHangar lebt(…)
        streichen (die Sonden der Halle, h.probes; 15.11.2026, sechste
        Runde desselben Reviews: Was von außen in die Bühne
        kommt, endet an lebt(), wenn sie abgebaut ist; gezählt
        wird jede Quelle im Rumpf)                                  -> [24]
    dc  dort die Ausnahme von fetchGltf unkenntlich machen
        (if (!tot) resolve(g) in if (tot) return; resolve(g)
        umschreiben: Die benannte Ausnahme verliert ihren Anlass)   -> [24]
    dd  dort in lebt() die Frage streichen ((v) => v statt
        (v) => (tot ? nieMehr() : v))                               -> [24]
    de  dort nach await probeReady die Frage streichen
        (if (tot) { probe?.tex.dispose(); await nieMehr(); })       -> [24]
    df  dort onLost(fn) wieder nur lostFn = fn setzen lassen (ein
        Kontextverlust während des Aufbaus erreichte die Seite
        nicht)                                                      -> [24]
    dg  dort die Zeile if (kontextWeg) { … } hinter den Horchern
        streichen (Verlust in den Pausen des Aufbaus)               -> [24]
    dh  dort in dispose() die drei clearTimeout streichen           -> [24]
    di  dort sleep wieder ohne lebt() (new Promise((r) =>
        setTimeout(r, ms)))                                         -> [24]
    dj  dort in still() die Frage nach dem Standbild streichen
        (if (tot) { bild.close(); return null; })                   -> [24]
    dk  dort eine Quelle neben statt in lebt( stellen (await
        lebt(null) ?? await … vor dem Abruf der Lampen; siebte
        Runde: Die Zählung nahm jedes lebt( weiter vorn auf der
        Zeile als Schutz)                                           -> [24]
    dl  dist/assets/hangar-overview.js: in umbauen() das Abwarten
        am Anfang des Durchgangs streichen (await null; siebte
        Runde, Nachfrage zum Kontextverlust: Gladius, Carrack,
        noch im Aufbau wieder Gladius. Die verlorene Bühne wurde
        abgebaut, bevor sie den Verlust nachreichen konnte)         -> [24]
    dm  dist/assets/hangar-viewer.js: vor dem Abruf der Lampen
        await lebt(Promise.resolve('(')); stellen und den Abruf
        selbst aus lebt( nehmen (achte Runde: Die Klammer in der
        Zeichenkette hielt den Schutz der Klammerzählung offen;
        gezählt wird seither am Syntaxbaum,
        scripts/lib/buehnen-quellen.mjs)                            -> [24]
    dn  dort hinter das Standbild in still() einen Abruf auf
        dieselbe Zeile stellen (… catch { return null; }
        gefolgt von einem Abruf; neunte Runde: Die benannte
        Ausnahme galt jeder Quelle ihrer Zeile, sie hängt seither
        am Knoten der Quelle)                                       -> [24]
    do  dort die Zeile des Standbilds in still() verdoppeln (eine
        Ausnahme deckt genau eine Quelle)                           -> [24]
    dp  dist/assets/hangar-holo3d.js: hinter scene.add(root) ein
        zweites Teil in die Szene legen (scene.add(dim); Krisz
        18.11.2026: „ändert sich die beleuchtung wenn man
        ziwschen panel an und ausmacht". Ein Rechteck über dem
        ganzen Bild lag nur mit Hologrammen vor Halle und Schiff
        und nahm ihnen gut ein Viertel der Helligkeit)              -> [12]
    dq  dort im Shader der Lichtlinien die Kamera streichen
        (gl_Position = vec4(position.xy, 0.0, 1.0): derselbe
        Schleier auf dem zweiten Weg, als Fläche in
        Bildschirmkoordinaten innerhalb der Gruppe)                 -> [12]
    dr  dort scene.add(root) umbenennen (szene.add: die Prüfung
        fände kein Teil mehr und liefe leer)                        -> [12]
    ds  dist/assets/hangar-overview.js: in buehneNeu wechsel: true
        aus dem Aufruf von bauen nehmen (20.11.2026, Hallenwechsel
        Gladius zu Carrack: Das Standbild ging mit dem Schiff, und
        die Carrack stand 8 bis 16 s allein auf Schwarz, bis die
        Halle nachkam)                                              -> [24]
    dt  dist/assets/hangar-viewer.js: in showShip die Zeile
        streichen, mit der das erste Bild beim Wechsel auf die
        Halle wartet (if (WECHSEL && !realHall …))                  -> [24]
    du  dist/assets/hangar-holo3d.js: in roomTop die Zeile des
        Titelblocks streichen (21.11.2026, Krisz' PC: Polaris und
        890 Jump im XL nach dem Drehen, die Ausrüstung lag über
        Name, Rolle und Knöpfen; 240 Lagen falsch)                  -> [21]
    dv  dist/assets/hangar-overview.js: titel auch melden, wenn
        das Hologramm steht (ohne main.dataset.holo !== 'on')      -> [21]
    dw  dort titel nicht mehr an setSafe geben                      -> [21]
    dx  dist/assets/hangar-viewer.js: das Namens-Hologramm nimmt
        titel zu seinen rects (es fände neben dem Block nie
        Platz, und der Block wiche nie)                             -> [21]
    dy  dist/assets/hangar-holo3d.js: roomOf nimmt die Oberkante
        wieder aus safe.t statt aus roomTop                         -> [21]
    dz  dort placeFly fragt nur ctx.name?.() (das Fenster der
        Auswahl ginge ohne Hologramm über den Titelblock)           -> [21]
    ea  dort in loBodyH wieder wenigstens 150 px (Math.max(150,
        room); CodeRabbit zu #396: in kurzen Bildern ragte die
        Tafel über den Namen)                                       -> [21]
    eb  dort safe.titel aus splitKey nehmen (CodeRabbit zu #396:
        die Sperre des Fensters für die offene Zeile bliebe,
        wenn der Titelblock geht)                                   -> [21]
    ec  dort splitFresh() aus canSplit nehmen (CodeRabbit zu
        #396: kehrt derselbe Block zurück, lebte eine alte Sperre
        wieder auf)                                                 -> [21]
    ed  dort die Liste wieder am ganzen freien Platz bemessen
        (loBodyH(contentH, room); Hangar-Politur 23.11.2026: die
        Tafel ist im Grundzustand kurz, „Alle zeigen“ gibt ihr den
        Platz)                                                      -> [21]
    ee  dort loKurz kürzt schon ab LO_KURZ (contentH >= LO_KURZ:
        eine Liste, die passt, bekäme „Alle zeigen“ ohne Gewinn)    -> [21]
    ef  dist/hangar-layouts.json: shieldAct leer (95 Abweichungen:
        31 Schiffe in Serie mit jedem Generator gezählt, dazu 64
        Buchten mit „2 von 3 laufen“ ohne Grund)                    -> [25]
    eg  dist/de/hangar-bay/misc-prospector.html ohne den Zusatz an
        der Schildsumme („es laufen 2 Generatoren, die Bucht sagt
        es nicht“)                                                  -> [25]
    eh  dist/assets/hangar-layouts.js: activeShields ohne
        .slice(0, act) (jeder Generator zählt wieder: 31 Schiffe
        abweichend)                                                 -> [25]
    ei  Buchten vom Stand vor P20 (Mining-Laser unter Pilotenwaffen
        und bemannten Türmen): 20 Abweichungen in 8 Buchten je
        Sprache, Mole mit drei Turm-Lasern                          -> [26]
    ej  dist/de/hangar-bay/misc-prospector.html mit „2 von 999
        laufen“ an der Schildsumme (1 Abweichung: die Gesamtzahl
        der Generatoren zählt mit)                                  -> [25]
    ek  dort data-g="shield" umbenannt (1 Abweichung, 423 statt 424
        Buchten mit Schild: Schildgruppe fehlt, obwohl 2 von 3
        laufen)                                                     -> [25]
    el  dort zusätzlich eine Zeile in der Gruppe pilot mit dem
        Port des Bergbaulasers (1 Abweichung: Laser doppelt, auch
        unter den Pilotenwaffen)                                    -> [26]
    em  dist/hangar-layouts.json: die Schildslots der Ballista
        streichen („1440 HP Schild, die Werkstatt keinen
        Schildslot“, 209 statt 210 Schiffe mit Generatoren)         -> [25]
    en  dort an der Eclipse das achte Feld (ab Werk leer) streichen
        („Serienteil 0 fehlt im Katalog“, 1 statt 2 leere)          -> [15]
    eo  dort die leeren Halterungen von Eclipse und Gladiator
        streichen (7 Halterungen ohne Slot, 0 leere, Klinke 2)      -> [15]
    ep  src/data/ship-loadouts.json: der Eclipse 3x Argos IX an
        hardpoint_torpedorack geben, ohne neu zu bauen (Zeichen
        leer ist ein Zombie; mit Neubau reisst die Klinke leer)     -> [15]
    eq  dist/hangar-layouts.json: einen Schildslot der Ballista als
        leer markieren („leer gibt es nur an Raketenhalterungen“)   -> [15]
    er  Stand vor dem Q3-Neubau (Galaxy und Liberator mit 200.000
        Dreiecken bei 110 und 119 m, die fünf Schiffe in DOPPELT
        normal gebaut, Javelin ohne Länge): 6 Abweichungen, 4 Schiffe
        ohne Länge über dem Deckel 3, 5 Schiffe nicht doppelt gebaut  -> [27]
    es  dist/hangar/ships/aegs-javelin.glb durch die Fassung vor Q3
        ersetzen (370.396 Dreiecke): GLB und Manifest verschieden,
        unter der Klinke 725.108                                    -> [27]
    et  in scripts/lib/hangar-dreiecke.mjs die Carrack Expedition aus
        DOPPELT nehmen: gebaut mit 800.000, die Regel gibt 400.000;
        Klinke ohne Eintrag; nur 4 Schiffe, Klinke 5                -> [27]
    eu  im Manifest trisRaw der Hammerhead auf 1.500.000 (nicht mehr
        als das Vierfache von 400.000): der Anlass ist weg           -> [27]
    ev  dort am cnou-mustang-delta rocket_wing_left die Art rocket
        auf gun setzen („Bordwaffen-Slot mit einem Raketenwerfer als
        Serienteil“, 2 statt 3 Werfer-Slots)                        -> [15]
    ew  dort den Heckturm der Redeemer in die Gruppe pilot, den
        Turm der Carrack in remote (2 Abweichungen, je mit der
        Begruendung aus der Steuerkette; Kacheln 236 unter 238, die
        Redeemer weicht vom Kennwert ab)                            -> [28]
    ex  src/data/ship-turret-control.json weglegen („fehlt“, 62
        Abweichungen: 34 Gruppen und 28 Mal pilotTurm, 0 statt 34
        beim Piloten unter der Klinke, WARNUNG 116 Staende ohne
        Steuerdaten)                                                -> [28]
    ey  dort einen Turm fuer einen Port ohne Fernsteuer-Stand
        (WARNUNG mit der Handlung, das Tor bleibt gruen)            -> [28]
    ez  dist/hangar-layouts.json: pilotTurm der Redeemer um den
        Heckturm erweitert („pilotTurm nennt …“, 1 Abweichung)      -> [28]
    fa  src/data/ship-turret-control.json: die Carrack streichen
        (WARNUNG 1 Stand ohne Steuerdaten, Gruppe und pilotTurm
        weichen ab, 33 statt 34 beim Piloten)                       -> [28]
    fb  dist/assets/hangar-layouts.js: holoTiles zaehlt jeden Slot
        der Gruppe pilot zur Feuerkraft ohne Tuerme (Probe „fest
        turm“, 28 Schiffe gegen die eigene Rechnung, Kacheln 229
        unter 238)                                                  -> [28]
    fc  dort in board() nach holoKacheln noch dps aus totals, in
        dist/assets/hangar-overview.js lo.totals statt lo.tiles
        (beide Naehte)                                              -> [28]
    fd  Klinke kacheln einmal auf 239 (238 unter der Klinke)        -> [28]
    fe  dort summiert holoKacheln nur die Gruppe pilot (56
        Abweichungen gegen die eigene Rechnung, Kacheln 185 unter
        238)                                                        -> [28]
    fg  dort rechnet holoKacheln ohne den Stand der Werkstatt
        (Probe: getauschte Kanone aendert jetzt um 0 statt -683)    -> [28]
    fh  dort reicht holoKacheln shieldAct nicht an groupTotals (31
        Schiffe mit mehr als zwei Generatoren, Starlifter A2 316800
        statt 211200)                                               -> [28]
    fi  dort laesst board() shieldAct beim Aufruf weg (Naht)        -> [28]
    fj  dist/assets/hangar-loadout.js: mainWeapon ohne pilotTurm
        („der Name eines Loadouts folgte dem Turm des Piloten“)     -> [28]
    fk  dort in siblings platzGruppe durch s.group === slot.group
        ersetzen („vergleicht die Plaetze nicht mit platzGruppe …“) -> [28]
    fl  dort tt = new Set(data?.pilotTurm…) in einem Block vor dem
        Aufruf, der davor schliesst, und mainWeapon(slots, current, tt)
        („mainWeapon ohne pilotTurm (slots, current, tt)“); dagegen
        bleibt tt gruen, wenn es in einer Komma-Liste ueber zwei
        Zeilen im selben Geltungsbereich zugewiesen wird            -> [28]
    fm  dist/assets/hangar-layouts.js: platzGruppe gibt nur s.group
        zurueck (Probe „pilot pilot manned remote“, mainWeapon nennt
        „gross“ statt „klein“)                                      -> [28]
    fn  dort den richtigen Aufruf in board() als // frueher: stehen
        lassen und darunter holoKacheln ohne pilotTurm und shieldAct
        („board() reicht … nicht unveraendert“, 1 Stellen); dagegen
        bleibt ein gross geschriebener Turm-Port in
        src/data/ship-loadouts.json gruen                           -> [28]
    fo  dist/assets/hangar-loadout.js: hinter einem Zeilenkommentar
        mit /* ein Aufruf mainWeapon(slots, current) („mainWeapon ohne
        pilotTurm (slots, current)“); dagegen bleibt ein Kommentar
        mit /* und dahinter einer mit mainWeapon(slots, current)
        gruen                                                       -> [28]
    fp  dort mainWeapon mit dem Array data.pilotTurm?.[draft.ship]
        ?? [] statt eines Sets („mainWeapon ohne pilotTurm“; der
        Client warf in platzGruppe); dagegen bleiben gruen: ein Aufruf
        in einer Zeichenkette, a++ / b vor einem // mainWeapon(slots,
        current) und eine ')' in einer Zeichenkette im ersten Argument
        eines richtigen Aufrufs                                     -> [28]
    fq  dort neben dem richtigen Aufruf ein zweiter mit Leerraum vor
        der Klammer, mainWeapon (slots, current) („mainWeapon ohne
        pilotTurm (slots, current)“), ebenso mainWeapon?.(slots,
        current); dagegen bleiben gruen: der richtige Aufruf mit
        Leerraum vor der Klammer und ein Name mit $, dem davor das Set
        zugewiesen wird                                             -> [28]
    fr  im Manifest der Gladius das Budget streichen: „aegs-gladius
        hat kein Budget im Manifest“ (Review von #504)             -> [27]
    fs  im Manifest die Länge der Javelin (am Rumpf gemessen) auf
        59,96 m: gebaut mit 800.000, die Regel gibt 400.000 (59,96 m);
        auf genau 60 m wieder grün (Review von #504)               -> [27]
    ft  src/data/vehicles.json: pilotDps der RSI Meteor (Leonids
        Cannon ohne eindeutige DPS) zurueck auf 5046,8 („rsi-meteor
        dps offen (Waffe ohne eindeutige DPS) statt 5047“, Kacheln
        243 unter 244)                                              -> [28]
    fu  dist/assets/hangar-viewer.js: in schirmTakt zaehlt der Abstand
        nach einem gezeichneten Bild wieder mit (wie vor dem
        03.12.2026): „240 Hz …: 12.00 ms statt 6.00 ms“, 3 von 4
        Folgen stimmen                                              -> [29]
    fv  dist/assets/hangar-viewer.js: schirmTakt umbenannt: „[29] der
        ausgelieferte Viewer nennt schirmTakt nicht mehr …“, Ist „0 von
        4 stimmen, 0 Aufrufe“ (vor dem Review von #517: „4 von 4“)  -> [29]

     node scripts/verify-hangar.mjs            Tor
     node scripts/verify-hangar.mjs --report   nur Ist-Werte, kein Urteil
                                               (zum bewussten Anheben)
   ============================================================ */

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buehnenQuellen } from './lib/buehnen-quellen.mjs';
import { DOPPELT, grundBudget, schiffDreiecke } from './lib/hangar-dreiecke.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const REPORT = process.argv.includes('--report');

/* Klinken in der Bauform von scripts/lib/metrics-baseline.mjs. 'min' darf
   wachsen, nie fallen; Senken nur per Commit, der die Ursache nennt. 'max'
   ist ein Deckel. Startwerte aus dem ersten gebauten dist/ am 07.10.2026
   (Build mit 17.962 Seiten), nicht geschaetzt. */

/* Buildgebundene Hangar-Klinken, nicht allgemeine Toleranzen.
   Gegenprobe (4.10.3 -> 5.0.0@13468618): Vier eigenstaendige Records wurden
   CIG-Lackierungen ihres Grundfahrzeugs. Verglichene Buchten/Layout-JSON:
   600i BIS verliert 4 Raketenports (4 tauschbar), 1 Innenraum und 1 DPS-Kachel;
   beide Ballista verlieren je 2 Raketenports (1 tauschbar), Werkhallenplatz,
   Innenraum, 1 Pilotenturm-Port und 1 DPS-Kachel; Reclaimer Showdown verliert
   6 Fernsteuerports (3 Pilot), XL und 1 DPS-Kachel. Alle vier haben Schild
   und Karte. Lack: 600i BIS und Reclaimer entfallen, Ballista kommt hinzu.
   Uebrige Schiffe behalten die geprueften Slot-/Schild-/Turm-Merkmale.
   Die drei sonstigen Laengenluecken bleiben weiterhin unter dem alten Deckel.
   Außer genau diesem Datensatz gelten unveraendert die alten Klinken. */
const KATALOG_STAND = JSON.parse(readFileSync(join(ROOT, 'src/data/vehicles.json'), 'utf8'));
const VARIANTEN_50 = {
  'orig-600i-bis2951': 'orig-600i',
  'anvl-ballista-dunestalker': 'anvl-ballista',
  'anvl-ballista-snowblind': 'anvl-ballista',
  'aegs-reclaimer-showdown': 'aegs-reclaimer',
};
const hatLackvarianten50 = (stand, ids) => stand === 'sc-alpha-5.0.0@13468618' &&
  Object.entries(VARIANTEN_50).every(([alt, basis]) => !ids.has(alt) && ids.has(basis));
const katalogIds = new Set(KATALOG_STAND.vehicles.map((v) => v.id));
const fruehereLackvarianten = hatLackvarianten50(KATALOG_STAND.gameVersion, katalogIds)
  ? new Set(Object.keys(VARIANTEN_50)) : new Set();
const buchttest50 = (ids) => ids.length === 227 &&
  createHash('sha256').update([...ids].sort().join('\n')).digest('hex') ===
    'd7447b366b9aaf4e5b15548ed0ecc449a748cbacf00b41f92d00ef9d2ea1c6a8';
const messwert50 = (alt, gemessen) => fruehereLackvarianten.size === 4 ? gemessen : alt;

const KLINKEN = [
  {
    id: 'slotZeilen', wert: 2410, regel: 'min', toleranzProzent: 2,
    anlass: 'Zeilen je (Art, Item, Groesse) ueber 223 Loadouts, EN. Atmet leicht mit jedem Datenlauf.',
  },
  {
    id: 'slotZeilenMitWerten', wert: 1980, regel: 'min', toleranzProzent: 2,
    anlass: 'Zeilen, deren Item per Name und Groesse Kennwerte findet (Details mit Werten). Ein gebrochener Item-Join faellt weit darunter.',
  },
  {
    id: 'marker', wert: 3389, regel: 'min', toleranzProzent: 2,
    anlass: '3.389 von 3.621 Loadout-Ports tragen einen Bone, keiner verteilt seine Items auf zwei Tabs. Faellt, wenn der Hardpoint-Join oder die Portnamen brechen.',
  },
  {
    id: 'werkhalle', wert: messwert50(41, 39), regel: 'min',
    anlass: 'Bodenfahrzeuge (vehicles.json isSpaceship === false, 31) und Gravlev-Raeder (isGravlev, 10: Dragonfly, Nox, X1, Pulse, HoverQuad; Krisz 25.10.2026) mit Hangar-Modell, die in der Werkhalle hinter der Westnische stehen (Krisz 24.10.2026). Faellt die Zahl, stehen sie still wieder auf dem Schiffsfeld.',
  },
  {
    id: 'schiffeMitWaffen', wert: 211, regel: 'min',
    anlass: '211 Schiffe zeigen mindestens eine Waffenzeile; 16 sind unbewaffnet oder ohne Loadout.',
  },
  {
    id: 'rumpfLaengeAufZ', wert: 200, regel: 'min', toleranzProzent: 2,
    anlass: 'Zusicherung 3b: bei 200 von 225 Schiffen mit bekannter Laenge liegt die Z-Ausdehnung der Rumpfbox innerhalb 30 % der Laenge aus vehicles.json. Eine falsche Achsregel drueckt die Zahl auf etwa 10. Toleranz, weil Rumpfbox und Wiki-Laenge aus verschiedenen Quellen stammen und ein einzelner Rumpf im Datenlauf kippen darf.',
  },
  {
    id: 'buchtMaxKB', wert: 48, regel: 'max',
    anlass: 'Kostenbremse: eine Bucht wird bei jedem Schiffswechsel geholt. Heute 20,5 KB (rsi-polaris, DE). Item-Beschreibungen oder Inline-CSS sprengen den Deckel.',
  },
  {
    id: 'buchtenSummeMB', wert: 4, regel: 'max',
    anlass: 'Kostenbremse fuer das Image und jedes Tor, das dist/ durchlaeuft (454 Dateien). Heute 3,09 MB DE.',
  },
];

const findings = [];
const fail = (msg) => findings.push(msg);
const say = (s = '') => console.log(s);
const sollIst = (soll, ist) => say(`    Soll: ${soll}   Ist: ${ist}`);

if (!existsSync(join(DIST, 'hangar.html'))) {
  console.error('verify-hangar: dist/hangar.html fehlt — erst `npm run build`.');
  process.exit(2);
}

const PAGES = [
  { lang: 'en', file: 'hangar.html' },
  { lang: 'de', file: 'de/hangar.html' },
].map((p) => ({ ...p, html: readFileSync(join(DIST, p.file), 'utf8') }));

const dockIds = (html) => [...html.matchAll(/<li data-id="([^"]+)"/g)].map((m) => m[1]);

// Die Modellliste der Seite: die StageConfig der Szene in #hg-stage
// (src/lib/hangar/stage.ts). Liefert die Ids, deren Eintrag die Form
// [glb, Werkslack oder null, Herstellerkuerzel, Ort] hat, und die Formfehler.
const GROESSEN = ['S', 'M', 'L', 'XL'];
function stageModels(html) {
  const m = /<script type="application\/json" id="hg-stage">([\s\S]*?)<\/script>/.exec(html);
  if (!m) return { ids: null, bad: ['kein #hg-stage'] };
  let cfg;
  try { cfg = JSON.parse(m[1]); } catch (e) { return { ids: null, bad: [`#hg-stage ist kein JSON (${e.message})`] }; }
  const bad = [];
  if (typeof cfg.viewer !== 'string' || !cfg.viewer.includes('hangar-viewer.js')) bad.push('viewer ist keine URL von hangar-viewer.js');
  if (!cfg.opts || typeof cfg.opts !== 'object') bad.push('opts fehlt');
  const ids = [], werk = [];
  for (const [id, e] of Object.entries(cfg.models ?? {})) {
    // fünftes Glied: Hangargröße des Schiffs ([24]), null in der Werkhalle und ohne Größenklasse
    const ok = Array.isArray(e) && e.length === 5 && typeof e[0] === 'string' && e[0] && (e[1] === null || typeof e[1] === 'string') && typeof e[2] === 'string' && (e[3] === 'halle' || e[3] === 'werk')
      && (e[4] === null || (e[3] === 'halle' && GROESSEN.includes(e[4])));
    if (ok) ids.push(id); else bad.push(`models["${id}"] hat nicht die Form [glb, tex|null, maker, 'halle'|'werk', ${GROESSEN.map((g) => `'${g}'`).join('|')}|null (nur auf dem Schiffsfeld)]`);
    if (ok && e[3] === 'werk') werk.push(id);
  }
  return { ids, werk, bad };
}

// Das Dock so gelesen, wie der Client es liest: data-stats und data-v je Karte.
function readDock(html) {
  const keys = (/id="hg-strip"[^>]*\sdata-stats="([^"]*)"/.exec(html)?.[1] ?? '').split(' ').filter(Boolean);
  const cards = [...html.matchAll(/<li data-id="([^"]+)"[^>]*\sdata-v="([^"]*)"/g)].map((m) => ({ id: m[1], v: m[2].split(' ') }));
  const figures = new Map(cards.map((c) => [c.id, Object.fromEntries(keys.map((k, i) => [k, c.v[i] === undefined || c.v[i] === '-' ? null : Number(c.v[i])]))]));
  return { keys, cards, figures };
}
const DOCK = { en: readDock(PAGES[0].html), de: readDock(PAGES[1].html) };

// Buchten per Regex gelesen, keine HTML-Bibliothek: wie audit-site.
const REGIONS = ['head', 'panel', 'marks'];
function parseBay(file, html) {
  const id = /<main class="hgx-baydoc" data-bay-id="([^"]+)"/.exec(html)?.[1] ?? null;
  const tabs = [...html.matchAll(/role="tabpanel" id="hgx-tp-([a-z]+)"/g)].map((m) => ({ tab: m[1], at: m.index }));
  const tabAt = (at) => {
    let t = null;
    for (const x of tabs) if (x.at < at) t = x.tab;
    return t;
  };
  const numbers = new Map([...html.matchAll(/<div class="hgx-d" id="hgx-d-([^"]+)" hidden>(<dl>)?/g)].map((m) => [m[1], !!m[2]]));
  const rows = [...html.matchAll(/<li class="hgx-slot" data-row="([^"]+)" data-kind="([^"]+)" data-ports="([^"]*)">/g)].map((m) => ({
    key: m[1], kind: m[2], ports: m[3].split(' ').filter(Boolean), tab: tabAt(m.index), numbers: numbers.get(m[1]) === true,
  }));
  const marks = [...html.matchAll(/<i class="hgx-mk" data-tab="([^"]+)" data-port="([^"]+)" data-rows="([^"]*)" data-p="([^"]*)">/g)].map((m) => ({
    tab: m[1], port: m[2], rows: m[3].split(' ').filter(Boolean), p: m[4].split(' ').map(Number),
  }));
  // Nur das Ueberblick-Panel: der Fracht-Tab traegt eigene hg-row-Zeilen (cargo, ore).
  const ovAt = html.indexOf('id="hgx-tp-overview"');
  const ovEnd = ovAt < 0 ? -1 : html.indexOf('role="tabpanel"', ovAt);
  const ovHtml = ovAt < 0 ? '' : html.slice(ovAt, ovEnd < 0 ? undefined : ovEnd);
  const overview = [...ovHtml.matchAll(/<div class="hg-row(?: is-na)?" data-k="([a-zA-Z0-9]+)"><dt>[^<]*<\/dt><dd>([^<]*)<\/dd>/g)].map((m) => ({ k: m[1], text: m[2] }));
  const box = (/data-box="([^"]*)"/.exec(html)?.[1] ?? '').split(' ').filter(Boolean).map(Number);
  const styleAttrs = [...html.matchAll(/\sstyle="([^"]*)"/g)].map((m) => m[1]);
  return {
    file, id, bytes: Buffer.byteLength(html),
    regions: [...html.matchAll(/\sdata-bay="([a-z]+)"/g)].map((m) => m[1]),
    tabs: tabs.map((x) => x.tab), rows, marks, overview,
    box: box.length === 6 ? box : null,
    styleTags: (html.match(/<style\b/g) || []).length,
    scriptTags: (html.match(/<script\b/g) || []).length,
    styleAttrs,
  };
}

function readBays(dir) {
  const abs = join(DIST, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs).filter((n) => n.endsWith('.html')).sort()
    .map((n) => parseBay(`${dir}/${n}`, readFileSync(join(abs, n), 'utf8')))
    .map((b, i, all) => ({ ...b, name: all[i].file.replace(/^.*\//, '').replace(/\.html$/, '') }));
}
const BAYS = { en: readBays('hangar-bay'), de: readBays('de/hangar-bay') };
// Die 227 erwarteten IDs kommen aus der vollstaendigen 5.0-Gegenprobe.
if (fruehereLackvarianten.size === 4) {
  for (const [sprache, buchten] of Object.entries(BAYS)) {
    if (!buchttest50(buchten.map((b) => b.name))) fail(`[1] ${sprache}: Buchtenbestand weicht von den 227 geprueften 5.0-Buchten ab`);
  }
}
const bayIds = (lang) => new Set(BAYS[lang].map((b) => b.name));

say('\n[1] Eine Id-Menge: Dock, Modellliste, EN-Buchten, DE-Buchten (je Hangarseite); Ort Werkhalle genau fuer Bodenfahrzeuge');
// Bodenfahrzeuge samt Gravlev-Raedern (Krisz 25.10.2026), wie HangarApp.astro
const BODEN = new Set(JSON.parse(readFileSync(join(ROOT, 'src/data/vehicles.json'), 'utf8')).vehicles.filter((v) => v.isSpaceship === false || v.isGravlev === true).map((v) => v.id));
const werkZahl = [];
for (const page of PAGES) {
  const stage = stageModels(page.html);
  if (stage.ids) {
    const werk = new Set(stage.werk), falsch = stage.ids.filter((id) => werk.has(id) !== BODEN.has(id));
    say(`    ${page.file}: Werkhalle ${werk.size}, Bodenfahrzeuge mit Modell ${stage.ids.filter((id) => BODEN.has(id)).length}`);
    sollIst('0 falsch zugeordnet', falsch.length);
    for (const id of falsch) fail(`[1] ${page.file}: ${id} steht ${werk.has(id) ? 'in der Werkhalle, ist aber kein Bodenfahrzeug' : 'auf dem Schiffsfeld, ist aber ein Bodenfahrzeug'} (vehicles.json isSpaceship, isGravlev) — HangarApp.astro`);
    werkZahl.push(werk.size);
  }
  const places = {
    Dock: new Set(dockIds(page.html)),
    Modelle: new Set(stage.ids ?? []),
    'EN-Bucht': bayIds('en'),
    'DE-Bucht': bayIds('de'),
  };
  for (const b of stage.bad) fail(`[1] ${page.file}: ${b} — Vertrag: src/lib/hangar/stage.ts, .planning/notes/hangar-naht.md`);
  const all = new Set(Object.values(places).flatMap((s) => [...s]));
  const diffs = [];
  for (const id of [...all].sort()) {
    const missing = Object.entries(places).filter(([, s]) => !s.has(id)).map(([k]) => k);
    if (!missing.length) continue;
    const present = Object.keys(places).filter((k) => !missing.includes(k));
    diffs.push(`${id}: ${present.join(' und ')}, aber keine ${missing.join(', keine ')}`);
  }
  say(`    ${page.file}: ${Object.entries(places).map(([k, s]) => `${k} ${s.size}`).join(' · ')}`);
  sollIst('0 Abweichungen', diffs.length);
  for (const d of diffs.slice(0, 10)) say(`      ${d}`);
  for (const d of diffs) fail(`[1] ${page.file}: ${d}`);
}

say('\n[2] Buchtgestalt: Id = Datei, drei Regionen, Tabs der Seite, reines HTML');
const pageTabs = (html) => [...html.matchAll(/role="tab" id="hgx-tab-([a-z]+)"/g)].map((m) => m[1]).join(' ');
const refTabs = pageTabs(PAGES[0].html);
if (!refTabs) fail('[2] hangar.html traegt keine Tab-Leiste (role="tab" id="hgx-tab-…")');
if (pageTabs(PAGES[1].html) !== refTabs) fail(`[2] de/hangar.html nennt die Tabs "${pageTabs(PAGES[1].html)}" statt "${refTabs}"`);
let shapeBad = 0, shapeChecked = 0;
for (const lang of ['en', 'de']) {
  for (const b of BAYS[lang]) {
    shapeChecked++;
    const bad = [];
    if (b.id !== b.name) bad.push(`main[data-bay-id]="${b.id}" statt "${b.name}"`);
    // Jede Region genau einmal und keine weitere: eine Region, die der Controller nicht einsetzt, ist totes Gewicht je Abruf.
    if (b.regions.join(' ') !== REGIONS.join(' ')) bad.push(`Regionen "${b.regions.join(' ')}" statt "${REGIONS.join(' ')}"`);
    if (b.tabs.join(' ') !== refTabs) bad.push(`Tabs "${b.tabs.join(' ')}" statt "${refTabs}"`);
    if (b.styleTags || b.scriptTags) bad.push(`${b.styleTags}× <style>, ${b.scriptTags}× <script>`);
    const foreign = b.styleAttrs.filter((s) => !/^--w:\d+%$/.test(s));
    if (foreign.length) bad.push(`style= ausser Balkenbreite: "${foreign[0]}"`);
    if (bad.length) { shapeBad++; fail(`[2] ${b.file}: ${bad.join('; ')}`); }
  }
}
say(`    Tab-Folge: ${refTabs}`);
sollIst(`0 abweichende von ${shapeChecked} Buchten`, shapeBad);
if (!refTabs.includes('overview')) fail('[2] keine Bucht traegt ein Ueberblick-Panel');

say('\n[3a] Marker in der Rumpfbox und an einer Zeile, die ihren Port fuehrt (EN)');
let markTotal = 0;
const outside = [];
for (const b of BAYS.en) {
  const rowBy = new Map(b.rows.map((r) => [r.key, r]));
  for (const m of b.marks) {
    markTotal++;
    const where = `${b.name} ${m.port}`;
    if (m.p.length !== 3 || !m.p.every(Number.isFinite)) { outside.push(`${where}: data-p ist kein Punkt`); continue; }
    if (!b.box) { outside.push(`${where}: Bucht ohne data-box`); continue; }
    for (let a = 0; a < 3; a++) {
      const lo = b.box[a], hi = b.box[a + 3];
      const pad = Math.max(1, (hi - lo) * 0.15);
      if (m.p[a] < lo - pad || m.p[a] > hi + pad) { outside.push(`${where}: Achse ${'xyz'[a]} ${m.p[a]} ausserhalb ${lo}…${hi} (±${pad.toFixed(2)})`); break; }
    }
    if (!m.rows.length) outside.push(`${where}: Marker ohne Zeile`);
    for (const key of m.rows) {
      const r = rowBy.get(key);
      if (!r) outside.push(`${where}: Zeile ${key} fehlt`);
      else if (!r.ports.includes(m.port)) outside.push(`${where}: Zeile ${key} fuehrt den Port nicht`);
      else if (r.tab !== m.tab) outside.push(`${where}: Zeile ${key} steht in ${r.tab}, der Marker in ${m.tab}`);
    }
  }
}
say(`    Marker geprueft: ${markTotal}`);
sollIst('0 ausserhalb oder ohne Zeile', outside.length);
for (const o of outside.slice(0, 10)) say(`      ${o}`);
for (const o of outside) fail(`[3a] ${o}`);

say('\n[3b] Z-Ausdehnung der Rumpfbox gegen die Schiffslaenge aus dem Dock (data-v len, EN)');
let withLen = 0, alongZ = 0;
for (const b of BAYS.en) {
  const len = DOCK.en.figures.get(b.name)?.len ?? null;
  if (!(len > 0) || !b.box) continue;
  withLen++;
  const ez = b.box[5] - b.box[2];
  if (Math.abs(ez - len) / len <= 0.3) alongZ++;
}
say(`    Schiffe mit Laenge und Box: ${withLen}   davon Laenge entlang Z (±30 %): ${alongZ}`);
const ist = {
  rumpfLaengeAufZ: alongZ,
  marker: markTotal,
  slotZeilen: BAYS.en.reduce((n, b) => n + b.rows.length, 0),
  slotZeilenMitWerten: BAYS.en.reduce((n, b) => n + b.rows.filter((r) => r.numbers).length, 0),
  schiffeMitWaffen: BAYS.en.filter((b) => b.rows.some((r) => r.tab === 'weapons')).length,
  werkhalle: werkZahl.length ? Math.min(...werkZahl) : 0,
};

say('\n[4] EN gleich DE je Schiff: Zeilen und Marker');
const deBy = new Map(BAYS.de.map((b) => [b.name, b]));
const parity = [];
for (const en of BAYS.en) {
  const de = deBy.get(en.name);
  if (!de) continue; // fehlt die DE-Bucht, meldet [1] das Schiff
  const sig = (b) => `${b.rows.map((r) => r.key).join(',')}|${b.marks.length}`;
  if (sig(en) !== sig(de)) parity.push(`${en.name}: EN ${en.rows.length} Zeilen/${en.marks.length} Marker, DE ${de.rows.length}/${de.marks.length}`);
}
say(`    Paare geprueft: ${BAYS.en.filter((b) => deBy.has(b.name)).length}`);
sollIst('0 Abweichungen', parity.length);
for (const p of parity.slice(0, 10)) say(`      ${p}`);
for (const p of parity) fail(`[4] ${p}`);

for (const lang of ['en', 'de']) {
  const sizes = BAYS[lang].map((b) => b.bytes);
  ist[`buchtMaxKB:${lang}`] = sizes.length ? Math.max(...sizes) / 1024 : 0;
  ist[`buchtenSummeMB:${lang}`] = sizes.reduce((a, b) => a + b, 0) / 1048576;
}
say('\n[5] Zaehlungen gegen die Klinken (EN; [4] haelt DE gleich)   [6] Groessendeckel je Sprache');
say(`    ${'Kennzahl'.padEnd(24)}${'Soll'.padStart(12)}${'Ist'.padStart(12)}`);
for (const k of KLINKEN) {
  const values = k.regel === 'max' ? ['en', 'de'].map((l) => [`${k.id} ${l.toUpperCase()}`, ist[`${k.id}:${l}`]]) : [[k.id, ist[k.id]]];
  for (const [label, v] of values) {
    const grenze = k.regel === 'max' ? k.wert : Math.floor(k.wert * (1 - (k.toleranzProzent ?? 0) / 100));
    const ok = k.regel === 'max' ? v <= grenze : v >= grenze;
    const shown = Number.isInteger(v) ? v : v.toFixed(2);
    say(`    ${label.padEnd(24)}${((k.regel === 'max' ? '<= ' : '>= ') + grenze).padStart(12)}${String(shown).padStart(12)}${ok ? '' : '   GERISSEN'}`);
    if (!ok) {
      fail(k.regel === 'max'
        ? `[6] ${label}: ${shown} ueber dem Deckel ${grenze} — Anlass: ${k.anlass}`
        : `[5] ${label}: ${v} liegt unter der Klinke ${grenze} (Baseline ${k.wert}${k.toleranzProzent ? `, Toleranz ${k.toleranzProzent} %` : ''}) — Ursache klaeren, nicht die Klinke senken. Anlass: ${k.anlass}`);
    }
  }
}

say('\n[7] Viewer-Naht: hangar-viewer.js liefert project, focus, setCover, onFrame, fit, paint');
const viewerFile = join(DIST, 'assets', 'hangar-viewer.js');
// auf LF: Unter Windows (core.autocrlf) kommt dist/ mit CRLF, und die Muster
// unten messen Abstaende in Zeichen ([\s\S]{0,1600}?) und erwarten \n.
const aufLf = (t) => t.replace(/\r\n/g, '\n');
const viewer = existsSync(viewerFile) ? aufLf(readFileSync(viewerFile, 'utf8')) : '';
const api = viewer.slice(viewer.lastIndexOf('return {'));
const SEAM = ['project', 'focus', 'setCover', 'onFrame', 'fit', 'paint'];
const seam = SEAM.filter((n) => new RegExp(`\\b${n}\\b`).test(api));
sollIst(SEAM.join(', '), seam.join(', ') || '—');
if (seam.length !== SEAM.length) fail(`[7] dist/assets/hangar-viewer.js liefert nicht mehr ${SEAM.filter((n) => !seam.includes(n)).join(', ')} — Absprache: .planning/notes/hangar-naht.md`);

say('\n[8] Import-Map vor dem ersten Modul-Skript (beide Hangarseiten)');
for (const page of PAGES) {
  const map = page.html.search(/<script\b[^>]*type="importmap"/);
  const mod = page.html.search(/<script\b[^>]*type="module"/);
  const ok = map >= 0 && (mod < 0 || map < mod);
  say(`    ${page.file}: Import-Map bei ${map}, erstes Modul-Skript bei ${mod}${ok ? '' : '   GERISSEN'}`);
  if (!ok) fail(`[8] ${page.file}: ${map < 0 ? 'keine Import-Map' : 'ein Modul-Skript steht vor der Import-Map'} — three.js laedt dann nicht`);
}

say('\n[9] Jede Vorlage aus msg(…) im Controller steht auf beiden Hangarseiten');
const ctrlFile = join(DIST, 'assets', 'hangar-overview.js');
const ctrl = existsSync(ctrlFile) ? aufLf(readFileSync(ctrlFile, 'utf8')) : '';
if (!ctrl) fail('[9] dist/assets/hangar-overview.js fehlt');
const msgIds = [...new Set([...ctrl.matchAll(/\bmsg\('([a-z-]+)'\)/g)].map((m) => m[1]))];
for (const page of PAGES) {
  const missing = msgIds.filter((id) => !page.html.includes(`data-msg="${id}"`));
  say(`    ${page.file}: ${msgIds.length - missing.length} von ${msgIds.length} (${msgIds.join(', ') || '—'})`);
  for (const id of missing) fail(`[9] ${page.file}: Vorlage data-msg="${id}" fehlt, der Controller verlangt sie`);
}
if (ctrl && !msgIds.length) fail('[9] keine msg(…)-Aufrufe im Controller gefunden — der Leser ist kaputt, nicht der Controller leer');

say('\n[10] Dock-Daten: data-v in der Folge von data-stats, gegen Vergleichstabelle, Sortierung und Ueberblick (beide Hangarseiten)');
// Zahl einer Zeile des EN-Ueberblicks ("48,552 kg", "226 m/s", "1"); der Strich ist unbekannt.
// Die Besatzung steht als Spanne wie bei CIG ("2–4"); data-v traegt die Hoechstbesatzung.
const enNumber = (text) => {
  if (text.trim() === '–') return null;
  const first = text.replace(/,/g, '').trim().split(' ')[0];
  const span = /^(\d+)–(\d+)$/.exec(first);
  return Number(span ? span[2] : first);
};
const overviewBy = new Map(BAYS.en.map((b) => [b.name, b.overview]));
for (const page of PAGES) {
  const { keys, cards, figures } = DOCK[page.lang];
  const bad = cards.filter((c) => c.v.length !== keys.length || c.v.some((x) => x !== '-' && !Number.isFinite(Number(x))));
  const total = dockIds(page.html).length;
  const cmpHtml = /id="hgx-cmp-table">([\s\S]*?)<\/table>/.exec(page.html)?.[1] ?? '';
  const cmpKeys = [...cmpHtml.matchAll(/<tr data-k="([a-zA-Z0-9]+)"/g)].map((m) => m[1]);
  const sortHtml = /<select id="hgx-sort"[^>]*>([\s\S]*?)<\/select>/.exec(page.html)?.[1] ?? '';
  const sortKeys = [...sortHtml.matchAll(/<option value="([a-zA-Z0-9]+)"/g)].map((m) => m[1]).filter((k) => k !== 'name');
  const missing = [...new Set([...cmpKeys, ...sortKeys])].filter((k) => !keys.includes(k));
  // Anzahl und Zahlform sehen eine verrutschte Folge nicht; der Ueberblick
  // derselben Bucht nennt die Werte mit Namen.
  let compared = 0;
  const off = [];
  for (const c of cards) {
    for (const row of overviewBy.get(c.id) ?? []) {
      if (!keys.includes(row.k)) continue;
      compared++;
      const v = figures.get(c.id)[row.k];
      const want = v === null || v <= 0 ? null : v; // fuer 0 druckt der Ueberblick den Strich
      if (enNumber(row.text) !== want) off.push(`${c.id} ${row.k}: data-v ${v ?? '-'}, Ueberblick "${row.text}"`);
    }
  }
  say(`    ${page.file}: ${keys.length} Schluessel, ${cards.length} von ${total} Karten mit data-v, Vergleichstabelle ${cmpKeys.length} Zeilen, Sortierung ${sortKeys.length} Kennwerte, ${compared} Werte gegen den Ueberblick`);
  sollIst(`0 abweichende Karten, alle ${total} mit data-v, 0 fehlende Schluessel, 0 Werte neben dem Ueberblick`, `${bad.length} abweichend, ${total - cards.length} ohne, ${missing.length} fehlend, ${off.length} daneben`);
  for (const c of bad.slice(0, 10)) say(`      ${c.id}: ${c.v.length} Werte "${c.v.join(' ')}"`);
  for (const o of off.slice(0, 10)) say(`      ${o}`);
  for (const c of bad) fail(`[10] ${page.file}: Karte ${c.id} traegt ${c.v.length} Werte statt ${keys.length} oder einen, der keine Zahl ist — catalog.ts dockFigures`);
  if (cards.length !== total) fail(`[10] ${page.file}: ${total - cards.length} Karten ohne data-v`);
  if (!keys.length) fail(`[10] ${page.file}: das Dock nennt keine Schluessel (data-stats)`);
  if (cmpKeys.length < 13) fail(`[10] ${page.file}: die Vergleichstabelle hat ${cmpKeys.length} Zeilen, mindestens 13`);
  if (!compared) fail(`[10] ${page.file}: kein Wert gegen den Ueberblick geprueft — der Leser ist kaputt, nicht das Dock leer`);
  for (const k of missing) fail(`[10] ${page.file}: ${k} steht in der Vergleichstabelle oder der Sortierung, aber nicht in data-stats`);
  for (const o of off) fail(`[10] ${page.file}: ${o} — data-v und data-stats laufen auseinander (catalog.ts dockFigures)`);
}

say('\n[11] Jeder Port der Buchten passt auf PORT_RE des Controllers (EN und DE)');
const portRule = /const PORT_RE = \/(.+)\/([a-z]*);/.exec(ctrl);
if (!portRule) fail('[11] dist/assets/hangar-overview.js nennt keine PORT_RE mehr — der Leser ist kaputt oder die Regel ist umgezogen');
else {
  const rule = new RegExp(portRule[1], portRule[2]);
  let ports = 0;
  const wrong = [];
  for (const lang of ['en', 'de']) {
    for (const b of BAYS[lang]) {
      for (const p of new Set([...b.rows.flatMap((r) => r.ports), ...b.marks.map((m) => m.port)])) {
        ports++;
        if (!rule.test(p)) wrong.push(`${b.file}: "${p}"`);
      }
    }
  }
  say(`    Regel /${portRule[1]}/${portRule[2]}   Ports geprueft: ${ports}`);
  sollIst('0 Ports neben der Regel', wrong.length);
  for (const w of wrong.slice(0, 10)) say(`      ${w}`);
  for (const w of wrong) fail(`[11] ${w} passt nicht auf PORT_RE; parseState verwirft ?hp= mit diesem Port`);
  if (!ports) fail('[11] keine Ports gelesen');
}

say('\n[12] Leistungsstufen: pickQuality gegen eine Liste von Grafikchips, Naht zu Controller und Seite');
// Erwartung je Chip, wie WEBGL_debug_renderer_info ihn meldet (Chrome/ANGLE,
// Firefox, Safari, Telefone). Wer die Einteilung bewusst aendert, aendert sie hier mit.
const CHIPS = [
  ['ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)', {}, 'niedrig'],
  ['ANGLE (Intel, Intel(R) HD Graphics 520 Direct3D11 vs_5_0 ps_5_0, D3D11)', {}, 'niedrig'],
  ['Mesa Intel(R) UHD Graphics 620 (KBL GT2)', {}, 'niedrig'],
  ['ANGLE (NVIDIA, NVIDIA GeForce GT 1030 Direct3D11 vs_5_0 ps_5_0, D3D11)', {}, 'niedrig'],
  ['ANGLE (AMD, AMD Radeon(TM) R7 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', {}, 'niedrig'],
  ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', {}, 'niedrig'],
  ['Mali-G52 MC2', { small: true }, 'niedrig'],
  ['Adreno (TM) 506', { small: true }, 'niedrig'],
  ['PowerVR Rogue GE8320', { small: true }, 'niedrig'],
  ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Direct3D11 vs_5_0 ps_5_0, D3D11)', { memory: 2 }, 'niedrig'],
  ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)', {}, 'mittel'],
  ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)', { cores: 12 }, 'mittel'],
  ['ANGLE (NVIDIA, NVIDIA GeForce MX450 Direct3D11 vs_5_0 ps_5_0, D3D11)', {}, 'mittel'],
  ['Adreno (TM) 640', { small: true, memory: 8, cores: 8 }, 'mittel'],
  ['Mali-G78 MP20', { small: true, memory: 8, cores: 8 }, 'mittel'],
  ['', { small: true, cores: 8 }, 'mittel'],
  ['', { cores: 4 }, 'mittel'],
  ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Direct3D11 vs_5_0 ps_5_0, D3D11)', { memory: 8, cores: 16 }, 'hoch'],
  ['ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 6GB Direct3D11 vs_5_0 ps_5_0, D3D11)', { memory: 8, cores: 8 }, 'hoch'],
  ['ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', { cores: 12 }, 'hoch'],
  ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', { cores: 8 }, 'hoch'],
  ['Apple GPU', { small: true }, 'hoch'],
  ['Adreno (TM) 730', { small: true, memory: 8, cores: 8 }, 'hoch'],
  ['', { memory: 8, cores: 8 }, 'hoch'],
  ['Mali-G52 MC2', { small: true, forced: 'hoch' }, 'hoch'],
  ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Direct3D11 vs_5_0 ps_5_0, D3D11)', { forced: 'niedrig' }, 'niedrig'],
  ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Direct3D11 vs_5_0 ps_5_0, D3D11)', { forced: 'ultra', memory: 8 }, 'hoch'],
  // cap: Deckel des Waechters der Seite (wiederholter Abbruch der Buehne,
  // assets/hangar-overview.js). Er senkt, auch unter eine Wahl von Hand, und
  // hebt nie.
  ['Apple GPU', { small: true, cap: 'mittel' }, 'mittel'],
  ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Direct3D11 vs_5_0 ps_5_0, D3D11)', { forced: 'hoch', cap: 'niedrig' }, 'niedrig'],
  ['Mali-G52 MC2', { small: true, cap: 'hoch' }, 'niedrig'],
  ['Adreno (TM) 640', { small: true, memory: 8, cores: 8, cap: 'mittel' }, 'mittel'],
  ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Direct3D11 vs_5_0 ps_5_0, D3D11)', { cap: 'aus' }, 'hoch'],
];
const CHIPS_MIN = 30;
const LEVELS = ['niedrig', 'mittel', 'hoch'];
{
  let mod = null;
  try { mod = await import(pathToFileURL(viewerFile).href); } catch (e) { fail(`[12] dist/assets/hangar-viewer.js laedt nicht als Modul (${e.message})`); }
  let checked = 0;
  const wrong = [];
  if (mod) {
    const lv = JSON.stringify(mod.QUALITY_LEVELS ?? null);
    sollIst(`QUALITY_LEVELS ${JSON.stringify(LEVELS)}`, lv);
    if (lv !== JSON.stringify(LEVELS)) fail(`[12] QUALITY_LEVELS ist ${lv} statt ${JSON.stringify(LEVELS)}: Schalter, Controller und dieses Tor nennen die drei Stufen`);
    if (typeof mod.pickQuality !== 'function') fail('[12] der Viewer exportiert pickQuality nicht mehr');
    else {
      for (const [gpu, o, want] of CHIPS) {
        checked++;
        const got = mod.pickQuality({ gpu, ...o })?.level;
        if (got !== want) wrong.push(`${gpu || '(kein Name)'} ${JSON.stringify(o)}: ${got} statt ${want}`);
      }
    }
  }
  sollIst(`${CHIPS.length} Chips in ihrer Stufe`, `${checked - wrong.length} von ${checked}`);
  for (const w of wrong) { say(`      ${w}`); fail(`[12] pickQuality: ${w}`); }
  if (checked < CHIPS_MIN) fail(`[12] nur ${checked} Grafikchips geprueft, Klinke ${CHIPS_MIN}`);
  const apiQ = ['quality', 'onQuality'].filter((n) => !new RegExp(`\\b${n}\\b`).test(api));
  sollIst('Viewer liefert quality, onQuality', apiQ.length ? `fehlt ${apiQ.join(', ')}` : 'ja');
  for (const n of apiQ) fail(`[12] dist/assets/hangar-viewer.js liefert ${n} nicht mehr: der Grafik-Schalter zeigt dann keine Stufe`);
  // Texturdeckel am Telefon (Krisz, 12.11.2026: „Auf dem Handy laedt es die
  // ganze Zeit neu“). Ohne ihn lud die Halle im Telefonformat 905 MB
  // Texturen, mehr als ein Telefon einer Seite gibt. Seit 13.11.2026 („Das
  // Handy versucht es immer noch die ganze Zeit zu laden“) startet die
  // Automatik am Telefon in jeder Stufe mit TEL_TEX.auto px (gemessen in der
  // hohen Stufe: 206 statt 518 MB Texturen); eine Wahl von Hand bekommt drei Stufen mit
  // echtem Abstand, und unter dem Deckel des Waechters (cap) sinkt die
  // Kante mit jeder Stufe weiter, sonst senkte er ins Leere. Klinken: Deckel
  // nur nach unten; groesser nur per Commit, der den Grafikspeicher neu
  // misst und die Zahl nennt.
  const TEL_TEX = { auto: 256, hoch: 512, mittel: 384, niedrig: 256, capMittel: 192, capNiedrig: 128 };
  const tp = /const TEX_PHONE = \{ hoch: (\d+), mittel: (\d+), niedrig: (\d+) \}, TEX_PHONE_AUTO = (\d+), TEX_PHONE_CAP = \{ mittel: (\d+), niedrig: (\d+) \};/.exec(viewer);
  const telZeile = /const TEX_MAX = SMALL \? \(FORCED \? TEX_PHONE\[Q0\] : \(opts\.cap === Q0 && TEX_PHONE_CAP\[Q0\]\) \|\| TEX_PHONE_AUTO\) :/.test(viewer);
  const telWirkt = /if \(TEX_MAX\) await shrinkTextures\(/.test(viewer);
  const [tHoch, tMittel, tNiedrig, tAuto, tCapM, tCapN] = tp ? tp.slice(1).map(Number) : [0, 0, 0, 0, 0, 0];
  const telOk = !!tp && telZeile && telWirkt && tAuto > 0 && tAuto <= TEL_TEX.auto && tNiedrig > 0 && tNiedrig <= TEL_TEX.niedrig
    && tMittel > tNiedrig && tMittel <= TEL_TEX.mittel && tHoch > tMittel && tHoch <= TEL_TEX.hoch
    && tCapN > 0 && tCapN <= TEL_TEX.capNiedrig && tCapM > tCapN && tCapM <= TEL_TEX.capMittel && tCapM < tAuto;
  sollIst(`Texturen am Telefon: Automatik hoechstens ${TEL_TEX.auto} px, unter dem Deckel des Waechters ${TEL_TEX.capMittel}/${TEL_TEX.capNiedrig} px, von Hand hoechstens ${TEL_TEX.hoch}/${TEL_TEX.mittel}/${TEL_TEX.niedrig} px, jede Stufe kleiner als die darueber`,
    !tp ? 'kein Deckel gefunden' : !telZeile ? 'Deckel da, aber TEX_MAX liest ihn nicht mehr so' : !telWirkt ? 'Deckel da, aber nicht mehr angewandt' : `Automatik ${tAuto} px, unter dem Deckel ${tCapM}/${tCapN} px, von Hand ${tHoch}/${tMittel}/${tNiedrig} px`);
  if (!telOk) fail(`[12] dist/assets/hangar-viewer.js: der Texturdeckel am Telefon fehlt, wirkt nicht mehr, liegt ueber der Klinke (Automatik ${TEL_TEX.auto} px, unter dem Deckel des Waechters ${TEL_TEX.capMittel}/${TEL_TEX.capNiedrig} px, von Hand ${TEL_TEX.hoch}/${TEL_TEX.mittel}/${TEL_TEX.niedrig} px) oder seine Stufen liegen nicht mehr auseinander: mit vollen Texturen brauchte die Halle am Telefon ueber 1 GB Grafikspeicher und lud in einer Schleife neu, und wo jede Stufe dieselbe Kante laedt, senkt der Waechter ins Leere`);
  // Am Telefon kommen die Bilder schon klein aus dem Loader (13.11.2026).
  // Vorher packte jede Datei alle ihre Bilder in voller Groesse aus, und
  // der Deckel verkleinerte erst danach: bis zu 818 MB ausgepackte Bilder
  // zugleich, in der niedrigen Stufe 698 MB (Telefonformat, Gladius). Der
  // Loader bekommt den Deckel, packt hoechstens FIT_MAX Bilder zugleich aus
  // und gibt das grosse frei, sobald das kleine steht. Die beiden Helfer
  // rechnet das Tor am ausgelieferten Modul nach.
  const FIT_MAX = 4;
  const ladeDeckel = /embeddedImages\(\d+, [^\n]*, SMALL \? TEX_MAX : 0(?:, ktxTwin)?\);/.test(viewer);   // seit 13.11.2026 folgt der Weg zu den komprimierten Zwillingen (verify:hangar-ktx)
  const fitZugleich = Number(/const FIT_AT_ONCE = (\d+);/.exec(viewer)?.[1] ?? NaN);
  // Seit 03.12.2026 (Handy-Halle) packt jeder Loader auf seinen eigenen
  // Deckel cap aus: max, für die Halle am Telefon höchstens HALL_TEL_KANTE,
  // nie größer als max und nur dort, wo max gilt. Vorgeführt rot am
  // 03.12.2026 mit cap = kante || max und mit fitImage(big, max) im
  // ausgelieferten Viewer: „am Telefon packt der Loader die Bilder nicht mehr
  // klein aus …“
  // (nur noch cap: mit max fiele der Deckel der Halle weg, cubic zu PR #526)
  const packZeile = /const big = await decode\(\), small = await fitImage\(big, (max|cap)\);[^}]{0,160}big\.close\(\);/.exec(viewer);
  const kleinPacken = /const gate = max \? limiter\(FIT_AT_ONCE\) : null;/.test(viewer)
    && packZeile?.[1] === 'cap' && /const cap = max && kante \? Math\.min\(max, kante\) : max;/.test(viewer);
  // Browser ohne createImageBitmap: fitImage gibt als letzten Ausweg eine
  // eigene Leinwand je Bild zurueck, nie die gemeinsame (fitCv), die das
  // naechste Bild ueberschreibt. Ohne den Ausweg blieb dort jedes Bild gross
  // (nachgestellt im Telefonformat: 903 statt 198 MB Texturen).
  const fitKoerper = /async function fitImage\(im, max\) \{[\s\S]*?\n\}\n/.exec(viewer)?.[0] ?? '';
  const eigeneLeinwand = /const own = document\.createElement\('canvas'\);[\s\S]{0,200}?drawImage\(fitCv, 0, 0\);\s*return own;/.test(fitKoerper) && !/return fitCv\b/.test(fitKoerper);
  let fitIst = 'fitSize fehlt', limIst = 'limiter fehlt', fitOk = false, limOk = false;
  if (typeof mod?.fitSize === 'function') {
    const soll = [[256, 128], [64, 256], null, null, [512, 1], [1, 256]];
    const ist = [[1024, 512, 256], [300, 1200, 256], [256, 256, 256], [0, 0, 256], [4096, 1, 512], [2, 2048, 256]].map((a) => mod.fitSize(...a));
    fitOk = JSON.stringify(ist) === JSON.stringify(soll);
    fitIst = fitOk ? `${soll.length} Groessen richtig` : `falsch: ${JSON.stringify(ist)}`;
  }
  if (typeof mod?.limiter === 'function' && fitZugleich >= 1) {
    const N = 12, lim = mod.limiter(fitZugleich), folge = [];
    let jetzt = 0, hoechst = 0, fehler = 0, frist = null;
    const alle = Promise.all(Array.from({ length: N }, (_, k) => lim(async () => {
      jetzt++; hoechst = Math.max(hoechst, jetzt); folge.push(k);
      await new Promise((r) => setTimeout(r, k % 3));
      jetzt--;
      // eine Aufgabe scheitert: ihr Platz muss trotzdem frei werden
      if (k === 4) throw new Error('Probe');
    }).catch(() => { fehler++; })));
    // Gibt der Limiter einen Platz nicht frei, wartet der Rest ewig: Frist statt haengendem Tor
    const fertig = await Promise.race([alle.then(() => true), new Promise((r) => { frist = setTimeout(() => r(false), 3000); })]);
    clearTimeout(frist);
    const inReihe = folge.join() === Array.from({ length: folge.length }, (_, k) => k).join();
    limOk = fertig && folge.length === N && hoechst === Math.min(N, fitZugleich) && fehler === 1 && inReihe;
    limIst = `${folge.length} von ${N} Aufgaben gelaufen${fertig ? '' : ' (der Rest wartet nach 3 s noch)'}, hoechstens ${hoechst} zugleich${inReihe ? '' : ', Reihenfolge vertauscht'}`;
  }
  const packOk = ladeDeckel && kleinPacken && fitZugleich >= 1 && fitZugleich <= FIT_MAX && fitOk && limOk;
  sollIst(`Telefon: Bilder kommen verkleinert aus dem Loader, hoechstens ${FIT_MAX} zugleich in voller Groesse`,
    !ladeDeckel ? 'der Loader bekommt den Deckel nicht' : !kleinPacken ? 'das Auspacken verkleinert nicht mehr oder gibt das grosse Bild nicht frei' : `${Number.isFinite(fitZugleich) ? fitZugleich : 'ohne Zahl'} zugleich; ${fitIst}; ${limIst}`);
  if (!packOk) fail(`[12] dist/assets/hangar-viewer.js: am Telefon packt der Loader die Bilder nicht mehr klein aus (erwartet: embeddedImages(…, SMALL ? TEX_MAX : 0), darin limiter(FIT_AT_ONCE) mit hoechstens ${FIT_MAX}, fitImage(big, cap) mit cap = max && kante ? Math.min(max, kante) : max, und big.close(); fitSize und limiter rechnen wie beschrieben): jede Datei laege wieder mit allen Bildern in voller Groesse im Speicher, 818 MB zugleich statt 129 MB, in jeder Stufe gleich`);
  sollIst('fitImage ohne createImageBitmap: eigene Leinwand je Bild als letzter Ausweg, nie die gemeinsame', !fitKoerper ? 'fitImage nicht gefunden' : eigeneLeinwand ? 'eigene Leinwand, fitCv bleibt intern' : 'kein Ausweg, oder die gemeinsame Leinwand wird selbst zurueckgegeben');
  if (!eigeneLeinwand) fail('[12] dist/assets/hangar-viewer.js: fitImage() hat keinen Ausweg mehr fuer Browser ohne createImageBitmap (erwartet: eine eigene Leinwand je Bild, gezeichnet von fitCv, und fitCv selbst wird nie zurueckgegeben): shrinkTextures() liesse dort jedes Bild in voller Groesse, im Telefonformat 903 statt 198 MB Texturen');
  // Drei Leerlaeufe des Zeichners (Krisz, 13.11.2026: „es braucht viel zu
  // viele Ressourcen“), gemessen mit der Gladius in der hohen Stufe auf
  // einer RTX 3070 Ti mit i5-13400F: three r185 warnte je Bild rund 100 Mal
  // vor der 17. Textureinheit (2 500 bis 7 000 Zeilen je Sekunde in der
  // Konsole), suchte fuer jedes BatchedMesh bei jedem Zeichnen das
  // Shaderprogramm neu (91 Mal je Bild) und zeichnete 30 Hologrammflaechen
  // in zwei Zuegen. Zusammen 13,2 statt 10,0 ms Rechenzeit je Bild beim
  // Drehen im sichtbaren Fenster: Der Hauptfaden war zu 90 statt zu 61 %
  // belegt, die 60 Bilder je Sekunde hielt er in beiden Faellen. (Ohne
  // Fenster, wo der Browser nur auf den E-Kernen rechnet, waren es 33
  // statt 25 ms und 28 statt 37 Bilder je Sekunde.) Faellt eine der drei
  // Stellen weg, aendert sich kein Bild, nur die Last: Darum haelt dieses
  // Tor sie fest. Wer three anhebt und eine Stelle dort behoben findet,
  // nimmt sie hier mit Begruendung heraus.
  const holoQ = existsSync(join(DIST, 'assets', 'hangar-holo3d.js')) ? readFileSync(join(DIST, 'assets', 'hangar-holo3d.js'), 'utf8') : '';
  const LEERLAUF = [
    ['Warnflut zur Textureinheit', /getParameter\(gl\.MAX_COMBINED_TEXTURE_IMAGE_UNITS\);\s*if \(units > renderer\.capabilities\.maxTextures\) renderer\.capabilities\.maxTextures = units;/.test(viewer),
      'dist/assets/hangar-viewer.js hebt renderer.capabilities.maxTextures nicht mehr auf MAX_COMBINED_TEXTURE_IMAGE_UNITS: three warnt dann wieder bei jedem Zeichnen mit mehr als 16 Textureinheiten, tausende Zeilen je Sekunde'],
    ['Shaderprogramm je BatchedMesh', /if \(!\('colorTexture' in THREE\.BatchedMesh\.prototype\)\) \{\s*Object\.defineProperty\(THREE\.BatchedMesh\.prototype, 'colorTexture', \{[^}]*get\(\) \{ return this\._colorsTexture; \}/.test(viewer),
      'dist/assets/hangar-viewer.js gibt BatchedMesh kein colorTexture mehr: three r185 sucht dann fuer Wartungsplatz, Hallendeko und Schachttor bei jedem Zeichnen das Shaderprogramm neu'],
    ['Hologrammflaechen in einem Zug', /const basic = \([^\n]*\n[^\n]*new THREE\.MeshBasicMaterial\(\{[^\n}]*side: THREE\.DoubleSide[^\n}]*forceSinglePass: true/.test(holoQ),
      'dist/assets/hangar-holo3d.js: basic() baut die Flaechen der Hologramme ohne forceSinglePass: three zeichnet sie dann in zwei Zuegen und setzt beide Male das Material neu auf'],
  ];
  sollIst('Leerlaeufe des Zeichners abgestellt (3 Stellen)', LEERLAUF.filter((l) => l[1]).length === LEERLAUF.length ? `${LEERLAUF.length} von ${LEERLAUF.length}` : `${LEERLAUF.filter((l) => l[1]).length} von ${LEERLAUF.length}, fehlt: ${LEERLAUF.filter((l) => !l[1]).map((l) => l[0]).join(', ')}`);
  for (const [, ok, msg] of LEERLAUF) if (!ok) fail(`[12] ${msg} (13.11.2026)`);
  // Bilder nach dem Hochladen aus dem Arbeitsspeicher (Krisz, 13.11.2026,
  // derselbe Anlass). Gemessen mit der Gladius in der hohen Stufe: 901
  // ausgepackte Bilder mit 1.055 MB lagen neben ihren Texturen bei der
  // Grafikkarte noch in der Seite, die damit 2,1 statt 1,0 GB hielt. Faellt
  // eine der Stellen weg, sieht kein Bild anders aus, nur der Speicher
  // waechst wieder (oder, bei der letzten, ein Verlust des Zeichenkontexts
  // fuellt die Konsole mit Fehlern). Ob auf einem Weg ein freigegebenes
  // Bild noch einmal verlangt wird, prueft check:hangar-shader im Browser.
  const FREI = [
    ['Texturen je Bildquelle gemerkt', /return \{ name: 'hg_embedded_images', afterRoot: noteTextures \};/.test(viewer) && /function noteTextures\(result\) \{/.test(viewer),
      'dist/assets/hangar-viewer.js: der Loader merkt sich die Texturen je Bildquelle nicht mehr (afterRoot: noteTextures): freeImages() gibt dann kein Bild mehr frei'],
    ['Freigabe nach dem Hochladen', /renderer\.initTexture\(t\);[\s\S]{0,160}?\}\s*freeImages\(tex\);/.test(viewer),
      'dist/assets/hangar-viewer.js: prepare() ruft freeImages(tex) nach dem Hochladen nicht mehr: die ausgepackten Bilder bleiben im Arbeitsspeicher, rund 1 GB in der hohen Stufe'],
    ['Bild geschlossen, Platzhalter an seiner Stelle', /im\.close\(\);\s*src\.data = goneImage\(/.test(viewer),
      'dist/assets/hangar-viewer.js: freeImages() schliesst das Bild nicht mehr oder setzt keinen Platzhalter: entweder bleibt der Speicher belegt, oder three.js laedt ein geschlossenes Bild hoch und das Zeichnen bricht ab'],
    ['still nach Verlust des Zeichenkontexts', /addEventListener\('webglcontextlost', \(\) => \{ texQuiet = true;/.test(viewer),
      'dist/assets/hangar-viewer.js stellt die Freigabe nach einem Verlust des Zeichenkontexts nicht mehr still (texQuiet): three.js laedt danach alles neu hoch, und jeder Platzhalter meldet einen Fehler'],
  ];
  sollIst(`Bilder nach dem Hochladen freigegeben (${FREI.length} Stellen)`, FREI.filter((l) => l[1]).length === FREI.length ? `${FREI.length} von ${FREI.length}` : `${FREI.filter((l) => l[1]).length} von ${FREI.length}, fehlt: ${FREI.filter((l) => !l[1]).map((l) => l[0]).join(', ')}`);
  for (const [, ok, msg] of FREI) if (!ok) fail(`[12] ${msg} (13.11.2026)`);
  // Geometrie der Halle nach dem Hochladen aus dem Arbeitsspeicher (Krisz,
  // 13.11.2026, derselbe Anlass). Gemessen mit der Gladius in der hohen
  // Stufe: 240 MB an Attribut- und Indexpuffern lagen neben ihren Kopien
  // bei der Grafikkarte noch in der Seite, 183 MB davon in einfachen Netzen
  // der Halle; die Freigabe nimmt 159 MB heraus. Faellt eine der Stellen
  // weg, sieht kein Bild anders aus, nur der Speicher waechst wieder (oder,
  // bei der zweiten, bleibt die Einrichtung nach einem Wechsel auf ein
  // groesseres Schiff in der falschen Groesse stehen; bei der dritten
  // verschwinden Netze der Halle beim Drehen, weil three ihre Kugel aus
  // einem leeren Puffer rechnet). Ob auf einem Weg ein
  // freigegebener Puffer noch einmal gelesen wird, prueft
  // check:hangar-shader im Browser.
  const GEO = [
    ['Halle und Werkhalle vor dem Hochladen angemeldet', /hallClosing = true;[\s\S]{0,300}?freeGeometry\(model\b[^\n]*\);\s*if \(werk\) freeGeometry\(werk\.group\);\s*await prepare\(model\);/.test(viewer),
      'dist/assets/hangar-viewer.js: der Bau der Halle meldet ihre Netze nicht mehr vor prepare(model) zur Freigabe an (freeGeometry(model), freeGeometry(werk.group)): die Kopien der Geometrie bleiben im Arbeitsspeicher, rund 160 MB in der hohen Stufe'],
    ['Ecken der Moebel bleiben', /freeGeometry\(model, new Set\(furniture\.map\(\(f\) => f\.mesh\.geometry\.attributes\.position\)\)\);/.test(viewer) && /\|\| keep\?\.has\(at\)\) continue;/.test(viewer),
      'dist/assets/hangar-viewer.js: freeGeometry() laesst die Ecken der Moebel nicht mehr stehen (keep): waechst die Halle mit einem groesseren Schiff, rechnet scaleFurniture() sie aus einem leeren Puffer, und die Einrichtung bleibt in der falschen Groesse stehen'],
    ['Kugel und Kasten vorher gerechnet', /if \(!g\.boundingBox\) g\.computeBoundingBox\(\);\s*if \(!g\.boundingSphere\) g\.computeBoundingSphere\(\);[\s\S]{0,400}?at\.onUpload\(/.test(viewer),
      'dist/assets/hangar-viewer.js: freeGeometry() rechnet Kugel und Kasten nicht mehr, bevor es die Freigabe anmeldet: three rechnet sie dann beim ersten Zeichnen aus einem schon leeren Puffer, und das Netz faellt aus der Sichtpruefung'],
    ['Freigabe im Moment des Hochladens, mit Falle', /at\.onUpload\(function \(\) \{\s*if \(texQuiet\) return;[\s\S]{0,300}?goneArray\(this, label\);/.test(viewer) && /console\.error\(`\[hangar\] Geometrie nach der Freigabe noch einmal verlangt/.test(viewer),
      'dist/assets/hangar-viewer.js: freeGeometry() gibt den Puffer nicht mehr beim Hochladen frei (onUpload, goneArray), oder die Falle meldet einen spaeteren Leser nicht mehr: entweder bleibt der Speicher belegt, oder ein Leser rechnet still mit einem leeren Puffer'],
    ['nur einfache Netze', /if \(!n\.isMesh \|\| n\.isBatchedMesh \|\| n\.isSkinnedMesh \|\| n\.isInstancedMesh\) return;\s*const g = n\.geometry;\s*if \(!g \|\| !g\.attributes\.position \|\| Object\.keys\(g\.morphAttributes\)\.length\) return;/.test(viewer),
      'dist/assets/hangar-viewer.js: freeGeometry() nimmt BatchedMesh, Netze mit Knochen, Instanzen oder Morphzielen nicht mehr aus: three liest deren Puffer nach dem Hochladen noch (Kugel je Teil, Knochenkasten, Morphziele)'],
  ];
  sollIst(`Geometrie der Halle nach dem Hochladen freigegeben (${GEO.length} Stellen)`, GEO.filter((l) => l[1]).length === GEO.length ? `${GEO.length} von ${GEO.length}` : `${GEO.filter((l) => l[1]).length} von ${GEO.length}, fehlt: ${GEO.filter((l) => !l[1]).map((l) => l[0]).join(', ')}`);
  for (const [, ok, msg] of GEO) if (!ok) fail(`[12] ${msg} (13.11.2026)`);
  // Stillstand beim Laden (Krisz, 13.11.2026, derselbe Anlass). Gemessen
  // im sichtbaren Fenster, jeder Aufruf am Zeichenkontext gestoppt: Die
  // Shader der Vollbildpaesse wurden vorab uebersetzt, aber mit einer
  // Geometrie mit Normalen, und three fuehrt das im Schluessel eines
  // Programms. Die zwoelf Programme benutzte nie jemand, das Probebild
  // uebersetzte die echten im Stehen (1,2 s, davon 1 s der Entrauscher der
  // Verdeckung). Jede Umgebungskugel baute ihren eigenen PMREM-Generator
  // und gab ihn frei, die zweite uebersetzte dessen Shader deshalb noch
  // einmal (0,4 s kurz nach dem ersten Bild). Und die Zaehlung der Texturen
  // fragte je Programm zweimal beim Grafikprozess nach dem Typ seiner
  // Shader. Faellt eine Stelle weg, sieht kein Bild anders aus, die Seite
  // steht nur wieder. Ob die Paesse wirklich vorab uebersetzt sind, prueft
  // check:hangar-shader im Browser.
  const pmremNeu = (viewer.match(/new THREE\.PMREMGenerator\(/g) ?? []).length;
  const STILLSTAND = [
    ['Vollbildpaesse ohne Normalen vorab', /plane\.deleteAttribute\('normal'\);[\s\S]{0,600}?await compileFor\(quad, rt, quad\);/.test(viewer) && /Vollbildpässe: \$\{spaet\} von/.test(viewer),
      'dist/assets/hangar-viewer.js: buildComposer() uebersetzt die Shader der Vollbildpaesse nicht mehr mit einer Geometrie ohne Normalen vorab (oder meldet es nicht mehr): das Probebild uebersetzt sie dann im Stehen, 1,2 s Stillstand bei jedem ersten Besuch'],
    ['ein PMREM-Generator fuer alle Kugeln', pmremNeu === 1 && /function pmremFor\(renderer\) \{/.test(viewer),
      `dist/assets/hangar-viewer.js baut ${pmremNeu} statt 1 PMREM-Generator (pmremFor): jeder eigene uebersetzt seine Shader neu, 0,4 s Stillstand kurz nach dem ersten Bild`],
    ['Texturzaehlung ohne Rueckfrage', /const frag = p\.fragmentShader \?\? /.test(viewer),
      'dist/assets/hangar-viewer.js: texBudget() nimmt den Bildshader nicht mehr von three (p.fragmentShader): die Suche ueber den Typ fragt je Programm zweimal beim Grafikprozess nach und wartet mitten im Laden auf die Antwort'],
    // Farbmittel nur, wo es jemand liest (13.11.2026). imageMean() lief fuer
    // jede Farbkarte jeder Datei: 439 Messungen beim Laden der Gladius in der
    // hohen Stufe, 324 davon fuer die Halle, zusammen 0,45 bis 0,5 s
    // Rechenzeit im Hauptfaden (im Viewer gestoppt, sichtbares Fenster);
    // gelesen wird das Mittel nur in dressTextured() (Schiff, Tauschteile,
    // Innenraum). Jetzt 115 Messungen und 0,11 s. Ob das Schiff seine Mittel
    // noch bekommt, prueft check:hangar-shader im Browser.
    ['Farbmittel nur fuer Dateien des Schiffs', /if \(mean && colour\.has\(i\)\) t\.userData\.mean = await imageMean\(bitmap\);/.test(viewer)
      // seit 27.11.2026 mit eigenem Zaehler fuer den Ladebalken (hallTex)
      && /const hallLoader = new GLTFLoader\(\)\.setDRACOLoader\(draco\)\.register\(images\(false, \(parser\) => hallTex\.count\(parser\)\)\);/.test(viewer)
      && /\((?:key === 'hall' \? hallBildLoader : )?HALL_FILES\.has\(key\) \? hallLoader : loader\)\.load\(url, /.test(viewer)
      // seit 03.12.2026 die Halle selbst am Telefon mit kleineren Bildern (Handy-Halle), ebenso ohne Mittel;
      // vorgeführt rot mit images(true, …) für hallBildLoader: „misst das Mittel der Farbkarten wieder …“
      && (!/hallBildLoader : HALL_FILES/.test(viewer) || /const hallBildLoader = SMALL \? new GLTFLoader\(\)\.setDRACOLoader\(draco\)\.register\(images\(false, \(parser\) => hallTex\.count\(parser\), HALL_TEL_KANTE\)\) : hallLoader;/.test(viewer))
      && ['hall', 'furniture', 'workshop', 'workshop-floor', 'dienst', 'werk', 'werkdecke', 'deko'].every((k) => new RegExp(`const HALL_FILES = new Set\\(\\[[^\\]]*'${k}'`).test(viewer)),
      'dist/assets/hangar-viewer.js misst das Mittel der Farbkarten wieder fuer die Dateien der Halle (hallLoader mit images(false), HALL_FILES in fetchGltf): 324 Messungen im Hauptfaden, die niemand liest, 0,35 s Rechenzeit bei jedem Laden'],
  ];
  sollIst(`Stillstand beim Laden abgestellt (${STILLSTAND.length} Stellen)`, STILLSTAND.filter((l) => l[1]).length === STILLSTAND.length ? `${STILLSTAND.length} von ${STILLSTAND.length}` : `${STILLSTAND.filter((l) => l[1]).length} von ${STILLSTAND.length}, fehlt: ${STILLSTAND.filter((l) => !l[1]).map((l) => l[0]).join(', ')}`);
  for (const [, ok, msg] of STILLSTAND) if (!ok) fail(`[12] ${msg} (13.11.2026)`);
  // Umgebungskugel der Halle ohne die Hologramme der Stationen (13.11.2026,
  // beim Bildvergleich derselben Runde gefunden). Ihr Schleier ist ein
  // Rechteck ueber dem ganzen Bild und lag ueber jeder Seite der Kugel:
  // Standen die Hologramme beim Aufnehmen schon (das Schiff war vor der Halle
  // fertig), kam sie halb so hell heraus (Mittel 0,094 statt 0,19), und wie
  // hell die Halle stand, hing an der Reihenfolge, in der Schiff und Halle
  // fertig wurden. Die Aufnahme blendet sie aus wie das Spiegelbild des
  // Bodens (mirror() in hangar-holo3d.js).
  // Seit der Hangar-Politur (23.11.2026, Stelle 4) entsteht die Kugel Seite
  // fuer Seite, eine je Bild (envSeite in eine Wuerfelkarte, danach
  // fromCubemap); vorher in einem Zug mit fromScene. Gefragt wird deshalb:
  // Jede Seite zeichnet zwischen mirror(true) und mirror(false), und
  // captureHallEnv baut die Kugel aus genau diesen sechs Seiten.
  const kugelSeiten = /async function captureHallEnv\([\s\S]{0,1500}?for \(let i = 0; i < 6; i\+\+\) \{[\s\S]{0,200}?envSeite\(cube\.children\[i\], i\);\s*\}\s*const rt = pmremFor\(renderer\)\.fromCubemap\(envCubeRT\.texture\);/.test(viewer);
  const kugelOhne = kugelSeiten
    && /function envSeite\(cam, i\) \{[\s\S]{0,3000}?stLayer\?\.mirror\(true\);[\s\S]{0,400}?renderer\.setRenderTarget\(envCubeRT, i\);\s*renderer\.render\(scene, cam\);\s*\} finally \{[\s\S]{0,200}?stLayer\?\.mirror\(false\);/.test(viewer)
    && /mirror\(on\) \{ root\.visible = !on && alpha > 0\.001; \}/.test(holoQ);
  // Spiegelbild des Bodens ohne Kleinteile des Schiffs (28.11.2026, Paket P2
  // der zweiten Leistungsrunde). Der Spiegelpass zeichnete jedes Teil des
  // Schiffs ein zweites Mal, mit der Polaris 715 Aufrufe je Bild (Zaehler am
  // Zeichenkontext, Cloud), fast so viele wie das Schiff im Bild selbst.
  // Jetzt bleibt draussen, was im halb so grossen Spiegelbild schmaler als
  // MIRROR_MIN_PX ausfiele: 134 Aufrufe, im Spiegelbild 0,12 bis 0,16 % der
  // Pixel anders. Faellt die Stelle weg, sieht kein Bild anders aus, die XL-Halle
  // braucht nur wieder rund 580 Aufrufe je Bild mehr. Die Grenze bleibt in
  // einem Band: darunter spart sie nichts, darueber fehlen sichtbare Teile.
  const spiegelPx = Number(/const MIRROR = !SMALL, MIRROR_SCALE = 0\.5, MIRROR_MIN_PX = (\d+(?:\.\d+)?);/.exec(viewer)?.[1] ?? NaN);
  const spiegelOhne = /const small = mirrorSmallParts\(h\);\s*for \(const n of small\) n\.visible = false;[\s\S]{0,600}?renderer\.render\(scene, mirrorCam\);[\s\S]{0,400}?for \(const n of small\) n\.visible = true;/.test(viewer)
    && /function mirrorSmallParts\(h\) \{[\s\S]{0,400}?const lim = MIRROR_MIN_PX \/ \(camera\.projectionMatrix\.elements\[5\] \* h \/ 2\);[\s\S]{0,700}?if \(2 \* s\.radius \* o\.matrixWorld\.getMaxScaleOnAxis\(\) < lim \* mS\.distanceTo\(mC\)\) mirrorSmall\.push\(o\);/.test(viewer);
  const SPIEGEL_PX = [3, 10];
  sollIst(`Spiegelbild ohne Kleinteile des Schiffs, Grenze ${SPIEGEL_PX[0]} bis ${SPIEGEL_PX[1]} px`, spiegelOhne ? `ja, ${spiegelPx} px` : 'nein');
  if (!spiegelOhne) fail('[12] dist/assets/hangar-viewer.js: renderMirror() laesst die Kleinteile des Schiffs nicht mehr aus (mirrorSmallParts(h) vor dem Zeichnen ausblenden und danach wieder einblenden, gemessen an Huellkugel und Abstand zur Kamera): das Spiegelbild zeichnet jedes Teil ein zweites Mal, mit der Polaris rund 580 Aufrufe je Bild mehr (28.11.2026)');
  else if (!(spiegelPx >= SPIEGEL_PX[0] && spiegelPx <= SPIEGEL_PX[1])) fail(`[12] dist/assets/hangar-viewer.js: MIRROR_MIN_PX ist ${spiegelPx}, erlaubt ${SPIEGEL_PX[0]} bis ${SPIEGEL_PX[1]} px: darunter spart das Spiegelbild kaum etwas, darueber fehlen ihm Teile, die man sieht (28.11.2026)`);
  sollIst('Umgebungskugel der Halle ohne Hologramme aufgenommen', kugelOhne ? 'ja' : 'nein');
  if (!kugelOhne) fail('[12] dist/assets/hangar-viewer.js: captureHallEnv() nimmt die Umgebungskugel nicht mehr ohne die Hologramme der Stationen auf (stLayer?.mirror um jede Seite in envSeite, captureHallEnv nicht mehr aus den sechs Seiten, oder mirror() in hangar-holo3d.js blendet die Tafeln nicht mehr aus): Tafeln und Lichtlinien stuenden im Licht, das die Halle zurueckwirft (13.11.2026)');
  // Die Halle steht mit und ohne Hologramme gleich hell (Krisz 18.11.2026:
  // "aendert sich die beleuchtung wenn man zwischen panel an und ausmacht").
  // Bis dahin legte die Schicht der Hologramme ein schwarzes Rechteck ueber
  // das ganze Bild (hoch: halb deckend vor der Tonabbildung, etwa 72 %
  // Helligkeit), mit "Als Tafel" fiel es weg. Gemessen am selben Bau,
  // Carrack, 1700 x 900: Lampen, Belichtung, Umgebungskugel und Zeichenflaeche
  // in beiden Zustaenden gleich, Bildmittel 37,4 gegen 44,9. Die Schicht legt
  // seither genau ein Ding in die Szene, ihre eigene Gruppe (root), und kein
  // Material von ihr zeichnet in Bildschirmkoordinaten (gl_Position ohne
  // Kamera): so kaeme ein Rechteck ueber alles zurueck.
  const holoLegt = [...holoQ.matchAll(/\bscene\.add\(([^)]*)\)/g)].map((m) => m[1].trim());
  const holoBild = [...holoQ.matchAll(/gl_Position\s*=\s*([^;]*);/g)].map((m) => m[1]);
  const holoFrei = holoBild.filter((z) => !/projectionMatrix/.test(z));
  sollIst('Hologramme legen nichts ueber die Halle', `${holoLegt.length} Teil in der Szene (${holoLegt.join(', ') || 'keins'}), ${holoBild.length} Shader mit Kamera geprueft, ${holoFrei.length} ohne`);
  if (holoQ && (holoLegt.length !== 1 || holoLegt[0] !== 'root')) fail(`[12] dist/assets/hangar-holo3d.js legt ${holoLegt.length ? holoLegt.join(', ') : 'nichts'} in die Szene statt genau seiner Gruppe (root): ein zweites Teil neben den Hologrammen ist der Weg, auf dem das Rechteck ueber dem ganzen Bild lag, und die Halle steht mit Hologrammen wieder anders hell da als mit "Als Tafel" (18.11.2026)`);
  if (holoQ && holoBild.length < 1) fail('[12] dist/assets/hangar-holo3d.js: kein Shader der Hologramme mehr gefunden (gl_Position), die Pruefung auf ein Rechteck ueber dem ganzen Bild laeuft leer (18.11.2026)');
  if (holoFrei.length) fail(`[12] dist/assets/hangar-holo3d.js: ${holoFrei.length} Shader der Hologramme setzt gl_Position ohne die Kamera (${holoFrei[0].slice(0, 60)}): das zeichnet in Bildschirmkoordinaten ueber die Halle, und sie steht mit Hologrammen wieder anders hell da als mit "Als Tafel" (18.11.2026)`);
  // Licht der Halle nach einem Schiffswechsel wie nach frischem Laden
  // (13.11.2026, im Bildvergleich Pisces <-> Carrack gefunden). Waechst die
  // Halle fuer das naechste Schiff, nimmt growSettled() die Kugel unter
  // geschlossenem Tor neu auf: Schiffsfeld und Wartungsplatz sind dort
  // ausgeblendet, unter der Kugel lag das Tor, und sie kam 25 bis 33 %
  // dunkler heraus (Carrack 0,137 statt 0,204) und blieb es bis zum naechsten
  // Wechsel der Hallengroesse. hallRest() stellt die Halle fuer die Aufnahme
  // in Ruhelage. Die Schattenkegel richtete scaleWorld() vor dem Gleiten, als
  // die Lampen noch am alten Ort standen (Carrack nach der Pisces: focus 1
  // statt 0,77): growStep() richtet sie am Ende des Gleitens neu.
  const kugelRuhe = /function hallRest\(\) \{[\s\S]{0,700}?\[\[lf, true\], \[dn, true\], \[sh\?\.gate\?\.group, false\]/.test(viewer)
    && kugelSeiten
    && /function envSeite\(cam, i\) \{[\s\S]{0,3500}?const unrest = hallRest\(\);\s*stLayer\?\.mirror\(true\);[\s\S]{0,400}?renderer\.render\(scene, cam\);\s*\} finally \{[\s\S]{0,200}?stLayer\?\.mirror\(false\);\s*unrest\(\);/.test(viewer);
  const kegelEnde = /function growStep\(now\) \{[\s\S]{0,900}?if \(t >= 1\) scaleLamps\(\);/.test(viewer);
  sollIst('Licht der Halle nach Schiffswechsel wie frisch geladen (Kugel in Ruhelage, Schattenkegel am Ende des Gleitens)', kugelRuhe && kegelEnde ? 'ja' : `nein (Kugel ${kugelRuhe ? 'ja' : 'nein'}, Kegel ${kegelEnde ? 'ja' : 'nein'})`);
  if (!kugelRuhe) fail('[12] dist/assets/hangar-viewer.js: captureHallEnv() nimmt die Umgebungskugel nicht mehr in Ruhelage auf (hallRest() um jede Seite in envSeite: Schiffsfeld und Wartungsplatz sichtbar, Tor und Schacht aus): nach einem Schiffswechsel kommt sie vom geschlossenen Tor und steht ein Viertel bis ein Drittel dunkler als nach frischem Laden (13.11.2026)');
  if (!kegelEnde) fail('[12] dist/assets/hangar-viewer.js: growStep() richtet die Schattenkegel am Ende des Gleitens nicht mehr neu (scaleLamps()): nach einem Schiffswechsel bleibt der Schatten des Schiffs groeber als nach frischem Laden (13.11.2026)');
  const ctrl = existsSync(join(DIST, 'assets', 'hangar-overview.js')) ? aufLf(readFileSync(join(DIST, 'assets', 'hangar-overview.js'), 'utf8')) : '';
  const call = /initHangar\([^{]*\{([^}]*)\}/.exec(ctrl)?.[1] ?? '';
  const passes = /\bgpu:/.test(call) && /\bquality:/.test(call);
  sollIst('Controller gibt gpu und quality an initHangar', passes ? 'ja' : `nein (${call.trim().slice(0, 80) || 'kein Aufruf'})`);
  if (!passes) fail('[12] dist/assets/hangar-overview.js gibt gpu und quality nicht mehr an initHangar: jedes Geraet bekaeme die Stufe ohne Chipnamen und ohne Wahl von Hand');
  // Waechter gegen die Neu-Lade-Schleife (Krisz, 12.11.2026: „Auf dem Handy
  // laedt es die ganze Zeit neu“): Sein Deckel muss beim Viewer ankommen,
  // und beide muessen dieselben Stufen meinen. Ohne das zaehlte die Seite
  // Abbrueche und luede trotzdem in derselben Stufe neu.
  const capDa = /\bcap:/.test(call);
  sollIst('Controller gibt den Deckel des Waechters (cap) an initHangar', capDa ? 'ja' : 'nein');
  if (!capDa) fail('[12] dist/assets/hangar-overview.js gibt cap nicht an initHangar: der Deckel des Waechters senkte keine Stufe, die Neu-Lade-Schleife kaeme zurueck');
  let ctrlMod = null;
  try { ctrlMod = await import(pathToFileURL(join(DIST, 'assets', 'hangar-overview.js')).href); } catch (e) { fail(`[12] dist/assets/hangar-overview.js laedt nicht als Modul (${e.message})`); }
  if (ctrlMod) {
    const ws = JSON.stringify(ctrlMod.WAECHTER?.stufen ?? null);
    sollIst(`Stufen des Waechters ${JSON.stringify(LEVELS)}`, ws);
    if (ws !== JSON.stringify(LEVELS)) fail(`[12] WAECHTER.stufen in dist/assets/hangar-overview.js ist ${ws} statt ${JSON.stringify(LEVELS)}: Waechter und Viewer muessen dieselben Stufen nennen`);
  }
  // Seit 13.11.2026 (WAECHTER.v 2): Am Telefon senkt schon der erste
  // Abbruch, und der Stand fuehrt eine Spur (Stufe, Phase, Art), die die
  // Meldung zeigt. Geprueft am ausgelieferten Modul und an den Naehten: Der
  // Controller nennt das Telefon mit derselben Abfrage wie der Viewer, gibt
  // sofort, Phase und Art an waechterAbbruch, der Vermerk traegt die Phase,
  // und sie rueckt beim Laden vor ('bauen' ab 90 %, 'steht' mit dem ersten
  // Schiff). v ist eine Klinke: Sinkt sie, gelten Deckel wieder, die fuer
  // eine schwerere Halle gemerkt wurden.
  // 14.11.2026 auf 4: Die volle Halle wurde leichter (Entpacker, unten).
  // 15.11.2026 auf 5: Am Telefon kommen die Texturen der vollen Halle aus den
  // kleinen komprimierten Zwillingen (verify:hangar-ktx [8]), und die Spur
  // fuehrt bei verlorenem Zeichenkontext Dauer und Herkunft der Bilder.
  const WAECHTER_V = 5;
  if (ctrlMod) {
    const W = ctrlMod.WAECHTER ?? {}, T = Date.UTC(2026, 10, 13, 12, 0, 0);
    const leer = ctrlMod.waechterStand?.(null, T);
    const erst = leer && ctrlMod.waechterAbbruch?.(leer, T, 'hoch', { phase: 'bauen', wie: 'seite' });
    const sofort = leer && ctrlMod.waechterAbbruch?.(leer, T, 'hoch', { sofort: true, phase: 'bauen', wie: 'seite' });
    // drei Laeufe am Telefon, jeder bricht ab: hoch, mittel, niedrig, dann aus
    let stand = leer, laeufe = 0;
    for (; stand && stand.deckel !== 'aus' && laeufe < 9; laeufe++) {
      stand = ctrlMod.waechterStand(ctrlMod.waechterText(ctrlMod.waechterAbbruch(stand, T + laeufe * 60e3, stand.deckel ?? 'hoch', { sofort: true, phase: 'bauen', wie: 'kontext' })), T + laeufe * 60e3);
    }
    const zeilen = stand ? ctrlMod.waechterVerlauf?.(stand.spur, (k) => k.toUpperCase()) ?? [] : [];
    // Vermerk „Lauf offen“: nur einer der eigenen Fassung zaehlt. Einer von
    // vor dem Update (ohne v) setzte der leichteren Halle sonst sofort einen
    // Deckel, von niedrig aus gleich „aus“ fuer 30 Tage.
    const vermerk = (o) => ctrlMod.waechterOffen?.(JSON.stringify({ t: T, id: 'x', stufe: 'niedrig', ...o }), T + 1000);
    const vermerkIst = `Vermerk der eigenen Fassung ${vermerk({ v: W.v }) ? 'zaehlt' : 'zaehlt nicht'}, einer ohne Fassung ${vermerk({}) ? 'zaehlt' : 'zaehlt nicht'}, einer aelteren ${vermerk({ v: W.v - 1 }) ? 'zaehlt' : 'zaehlt nicht'}`;
    const vermerkOk = !!vermerk({ v: W.v }) && vermerk({}) === null && vermerk({ v: W.v - 1 }) === null;
    const regelOk = W.v >= WAECHTER_V && erst?.deckel === null && sofort?.deckel === 'mittel' && laeufe === 3
      && zeilen.length === 3 && zeilen[0] === 'HOCH, BAUEN, KONTEXT' && zeilen[2] === 'NIEDRIG, BAUEN, KONTEXT' && vermerkOk;
    sollIst(`Waechter ab v ${WAECHTER_V}: am Telefon senkt der erste Abbruch, drei Laeufe bis aus, die Spur nennt Stufe, Phase und Art, ein Vermerk „Lauf offen“ zaehlt nur in der eigenen Fassung`,
      `v ${W.v}, erster Abbruch ohne sofort: Deckel ${erst?.deckel ?? 'keiner'}, mit sofort: ${sofort?.deckel ?? 'keiner'}; ${laeufe} Laeufe bis aus; Spur: ${zeilen.join(' | ') || 'leer'}; ${vermerkIst}`);
    if (!regelOk) fail(`[12] dist/assets/hangar-overview.js: der Waechter rechnet nicht mehr wie am 13.11.2026 abgenommen (v mindestens ${WAECHTER_V}; ohne sofort wird der erste Abbruch nur vermerkt, mit sofort senkt er auf mittel; am Telefon drei Laeufe bis aus; waechterVerlauf nennt je Abbruch Stufe, Phase und Art; waechterOffen nimmt nur Vermerke der eigenen Fassung): am Telefon liefe die Schleife laenger, die Meldung sagte nicht mehr, wie weit die Laeufe kamen, oder ein Lauf von vor einem Update setzte der neuen Halle einen Deckel`);
    // Dauer und Herkunft der Bilder (v 5): nur gueltige Werte kommen in den
    // Stand und in die Zeile; die Dauer steht hinter der Phase.
    const zeileVon = (mehr) => {
      const a = leer && ctrlMod.waechterAbbruch?.(leer, T, 'hoch', { sofort: true, phase: 'steht', wie: 'kontext', ...mehr });
      return a ? ctrlMod.waechterVerlauf?.(ctrlMod.waechterStand(ctrlMod.waechterText(a), T).spur, (k) => k.toUpperCase())?.[0] ?? null : null;
    };
    const mehrIst = [zeileVon({ dauer: 14, bilder: 'komprimiert' }), zeileVon({ dauer: -3, bilder: 'irgendwas' }), zeileVon({ dauer: 0, bilder: 'webp' }), zeileVon({ dauer: 2.5, bilder: 'gemischt' })];
    const mehrSoll = ['HOCH, STEHT (14 s), KONTEXT, KOMPRIMIERT', 'HOCH, STEHT, KONTEXT', 'HOCH, STEHT (0 s), KONTEXT, WEBP', 'HOCH, STEHT, KONTEXT, GEMISCHT'];
    const mehrOk = mehrIst.every((z, i) => z === mehrSoll[i]) && Array.isArray(W.bilder) && W.bilder.join() === 'komprimiert,gemischt,webp';
    sollIst('Spur bei verlorenem Zeichenkontext: Sekunden hinter der Phase, Herkunft der Bilder am Ende, Ungueltiges faellt weg', mehrIst.map((z) => z ?? 'keine Zeile').join(' | '));
    if (!mehrOk) fail(`[12] dist/assets/hangar-overview.js: die Spur nennt Dauer und Herkunft der Bilder nicht mehr wie am 15.11.2026 abgenommen (erwartet ${mehrSoll.join(' | ')}; WAECHTER.bilder komprimiert, gemischt, webp): Das Bild der leichten Ansicht sagte nicht mehr, ob die volle Halle sofort oder erst spaeter verloren ging und ob die komprimierten Texturen liefen`);
    const telQ = /const TELEFON = window\.matchMedia\('([^']+)'\)\.matches;/.exec(ctrl)?.[1] ?? null;
    const smallQ = /const SMALL = matchMedia\('([^']+)'\)\.matches;/.exec(viewer)?.[1] ?? null;
    const naht = [
      [telQ !== null && telQ === smallQ, `Telefon heisst im Controller „${telQ}“, im Viewer „${smallQ}“`],
      [/waechterAbbruch\(vor, Date\.now\(\), stufe, \{ sofort: TELEFON, phase, wie, \.\.\.mehr \}\)/.test(ctrl), 'abbruch() gibt sofort, phase, wie und mehr (Dauer, Bilder) nicht an waechterAbbruch'],
      [/const e = \{ id: lauf\.id, t: Date\.now\(\), stufe: lauf\.stufe, phase: lauf\.phase \};/.test(ctrl) && /JSON\.stringify\(\{ v: WAECHTER\.v, \.\.\.e(?:, g)? \}\)/.test(ctrl), 'der Vermerk „Lauf offen“ traegt Fassung oder Phase nicht'],
      [/if \(p >= 90\) laufPhase\('bauen'\);/.test(ctrl) && /placed = id;\s*laufPhase\('steht'\);/.test(ctrl), 'die Phase rueckt beim Laden nicht vor (bauen ab 90 %, steht mit dem ersten Schiff)'],
      [/abbruch\(was\.stufe, was\.wie, was\.phase\)/.test(ctrl) && /abbruch\(stufe, 'kontext', phase, mehr\)/.test(ctrl), 'die beiden Wege (Seite neu gestartet, Zeichenkontext verloren) nennen Art oder Phase nicht'],
      // v 5: Dauer der Phase und Herkunft der Bilder, gelesen vor laufEnde() (danach ist der Lauf weg)
      [/const mehr = \{ dauer: lauf \? Math\.round\(\(Date\.now\(\) - lauf\.seit\) \/ 1000\) : null, bilder: v\.bilder\?\.\(\) \?\? null \};\s*laufEnde\(\);/.test(ctrl) && /lauf\.phase = phase;\s*lauf\.seit = Date\.now\(\);/.test(ctrl) && /t0: Date\.now\(\), seit: Date\.now\(\), stufe: null, phase: 'laden' \};/.test(ctrl)
        && /const bilder = \(\) => \(!ktxStat\.n \? 'webp' : ktxStat\.miss \|\| ktxWach\.aus \? 'gemischt' : 'komprimiert'\);/.test(viewer) && /\n    bilder,\n/.test(viewer),
        'bei verlorenem Zeichenkontext gehen Dauer der Phase oder Herkunft der Bilder nicht in die Spur (mehr im Controller vor laufEnde(), lauf.seit je Phase, bilder() im Viewer)'],
      [/waechterVerlauf\(\(stand\.spur \?\? \[\]\)\.slice\(-letzte\),/.test(ctrl) && /notiz\(fallback, spurZeilen\(stand\)\);/.test(ctrl) && /if \(why === 'failed'\) grund\(fallback, detail\);/.test(ctrl) && /grund\(modelErr, e\);/.test(ctrl), 'die Meldungen zeigen Spur oder technischen Grund nicht mehr'],
      // Schmal waechst die Buehne mit der Meldung: mit Verlauf oder Grund ragte sie sonst in die Knoepfe unter dem Schiffsnamen
      [(ctrl.match(/(?:fallback|modelErr)\.hidden = false;\s*meldungPlatz\(\);/g) ?? []).length === 3 && /modelErr\.hidden = true;\s*meldungPlatz\(\);/.test(ctrl), 'eine Meldung der Buehne erscheint oder geht, ohne dass meldungPlatz() den Platz am Telefon nachmisst (erwartet nach jedem hidden = false von fallback und modelErr und nach modelErr.hidden = true)'],
      // ... und mit dem Titel: Ein neues Schiff tauscht ihn erst nach dem Laden der Bucht, ein laengerer Name macht ihn hoeher
      [/replaceWith\(doc\.importNode\(regions\[name\], true\)\);\s*(?:\/\/[^\n]*\n\s*)?meldungPlatz\(\);/.test(ctrl) && /bayErr\.hidden = false;\s*meldungPlatz\(\);/.test(ctrl), 'der Titel wechselt (showBay nach dem Tausch der Regionen, showBayError), ohne dass meldungPlatz() den Platz einer sichtbaren Meldung nachmisst'],
    ];
    const offen = naht.filter(([ok]) => !ok).map(([, was]) => was);
    sollIst(`${naht.length} Naehte von Spur und Sofort-Regel im Controller`, offen.length ? `${naht.length - offen.length} von ${naht.length}: ${offen.join('; ')}` : `${naht.length} von ${naht.length}`);
    for (const was of offen) fail(`[12] dist/assets/hangar-overview.js: ${was}. Vom Telefon kommt nichts zurueck ausser dieser Zeile unter der Meldung; ohne sie laesst sich von aussen nicht sagen, woran ein Lauf scheiterte`);
    // Die Woerter der Spur stehen auf jeder Hangarseite: je Phase und Art eines, dazu die beiden Einleitungen
    const woerter = ['data-spur', 'data-grund', 'data-geraet', ...[...(W.phasen ?? []), ...(W.arten ?? []), ...(W.bilder ?? [])].map((k) => `data-spur-${k}`)];
    let wortSeiten = 0;
    for (const page of PAGES) {
      const tag = /<div[^>]*id="hg-fallback"[^>]*>/.exec(page.html)?.[0] ?? '';
      const fehlt = woerter.filter((w) => !new RegExp(`\\s${w}="[^"]+"`).test(tag));
      if (!/<p[^>]*id="hgx-modelerr"[^>]*\sdata-grund="[^"]+"/.test(page.html)) fehlt.push('data-grund an #hgx-modelerr');
      if (fehlt.length) fail(`[12] dist/${page.file}: an der Meldung der Buehne fehlt ${fehlt.join(', ')}: die Zeile unter der Meldung bliebe leer oder liesse ein Wort aus`);
      else wortSeiten++;
    }
    sollIst(`${woerter.length} Woerter fuer Spur, Grund und Geraet auf jeder Hangarseite`, `${wortSeiten} von ${PAGES.length} Seiten`);
    if ((W.phasen ?? []).length < 3 || (W.arten ?? []).length < 3) fail(`[12] WAECHTER nennt ${(W.phasen ?? []).length} Phasen und ${(W.arten ?? []).length} Arten, erwartet mindestens 3 und 3`);
  }
  // Seit 14.11.2026 (WAECHTER.v 3, Krisz nach v 2: „Ne immer noch Dauer
  // Neulade Loop“). Nachgestellt: Baut der Browser die Registerkarte nach dem
  // Ende der Seite neu auf, ist ihr Speicher leer, kein Abbruch wurde
  // gezaehlt, 7 Laeufe in 55 s ohne Ende. Drei Zusicherungen:
  // 1. Der Vermerk „Lauf offen“ steht auch im Speicher des Geraets.
  // 2. Am Telefon zaehlen die Starts, auch wenn kein Vermerk ueberlebt: Eine
  //    Schleife endet dort ohne jeden Vermerk nach hoechstens LAEUFE_OHNE
  //    Laeufen (Klinken, nur abwaerts: ANLAUF_ZAHL Starts, die nicht standen,
  //    bevor einer zaehlt; RUHE_MIN nur aufwaerts: so lange muss eine Buehne
  //    stehen, bis die Starts vor ihr nicht mehr zaehlen, gemessen faellt der
  //    Arbeitsspeicher erst rund eine halbe Minute nach dem Laden).
  //    Seit dem Review zu PR 363 (nachgestellt: drei Hangarseiten
  //    nacheinander in neuen Registerkarten, die dritte bekam ohne Abbruch
  //    die leichte Buehne): Eine Seite im Hintergrund nimmt ihren Start
  //    heraus, Starts lebender Laeufe zaehlen nicht, und ein toter Lauf aus
  //    dem Speicher des Geraets gehoert dem Start, der ihn dort noch
  //    vorfindet (zwei Starts im selben Augenblick zaehlten ihn beide).
  // 3. Unter jedem Deckel laeuft am Telefon die leichte Buehne: Die Seite
  //    gibt dem Viewer weder echte Halle noch Besatzung, er baut seine eigene
  //    (gemessen im Telefonformat mit der Gladius: rund 340 statt 950 MB
  //    Arbeitsspeicher der Seite beim Laden). Sie sagt es in einer Zeile mit
  //    Knopf zur vollen Halle.
  const ANLAUF_ZAHL = 2, LAEUFE_OHNE = 6, RUHE_MIN = 30e3;
  if (ctrlMod) {
    const W = ctrlMod.WAECHTER ?? {}, T = Date.UTC(2026, 10, 14, 6, 0, 0);
    const befund = typeof ctrlMod.waechterBefund === 'function' ? ctrlMod.waechterBefund : () => undefined;
    const leichtFn = typeof ctrlMod.waechterLeicht === 'function' ? ctrlMod.waechterLeicht : () => undefined;
    const zahl = W.anlauf?.zahl ?? 0, ruhe = W.anlauf?.ruhe ?? 0, frist = W.anlauf?.frist ?? 0;
    const starts = Array.from({ length: zahl }, (_, i) => ({ id: `s${i}`, t: T + i * 20e3 }));
    const tot = befund({ tot: [{ t: T, stufe: 'hoch', phase: 'bauen' }], anlauf: [], telefon: true });
    const ohne = befund({ tot: [], anlauf: starts, telefon: true });
    const pc = befund({ tot: [], anlauf: starts, telefon: false });
    const einer = befund({ tot: [], anlauf: starts.slice(1), telefon: true });
    // Starts, deren Lauf lebt, zaehlen nicht; ein toter Lauf gehoert dem Start, der ihn im Geraet noch findet
    const lebend = zahl >= 1 ? befund({ tot: [], anlauf: starts, lebt: [starts[0].id], telefon: true }) : undefined;
    const anspruch = typeof ctrlMod.waechterAnspruch === 'function' ? ctrlMod.waechterAnspruch : () => undefined;
    const X = { id: 'x', t: T, stufe: 'mittel', phase: 'bauen' };
    const anspruchIst = [anspruch({ tot: [X], imGeraet: [X] }), anspruch({ tot: [X], imGeraet: [] }), anspruch({ tot: [X], offen: { ...X, geraet: true }, imGeraet: [] }), anspruch({ tot: [X], offen: { ...X, geraet: false }, imGeraet: [] }), anspruch({ tot: [X], offen: { ...X, geraet: true }, imGeraet: null })].map((l) => (Array.isArray(l) ? l.length : -1));
    const anspruchOk = anspruchIst.join(' ') === '1 0 0 1 1';
    // Telefon, an dem kein Vermerk ueberlebt und jeder Lauf abbricht, bevor er steht
    let stand = ctrlMod.waechterStand?.(null, T) ?? null, anlauf = [], now = T;
    const laeufe = [];
    for (let i = 0; stand && typeof ctrlMod.waechterAnlauf === 'function' && typeof ctrlMod.waechterAnlaufText === 'function' && i < 40 && stand.deckel !== 'aus'; i++) {
      now += 20e3;
      const was = befund({ tot: [], anlauf: ctrlMod.waechterAnlauf(ctrlMod.waechterAnlaufText(anlauf), now), telefon: true });
      if (was) {
        stand = ctrlMod.waechterAbbruch(ctrlMod.waechterStand(ctrlMod.waechterText(stand), now), now, was.stufe, { sofort: true, phase: was.phase, wie: was.wie });
        anlauf = [];
      }
      if (stand.deckel === 'aus') break;
      laeufe.push(leichtFn(stand.deckel, true) ? 'leicht' : 'voll');
      anlauf.push({ id: `l${i}`, t: now });
    }
    const voll = laeufe.filter((l) => l === 'voll').length;
    const durch = ctrlMod.waechterLaeufe?.(ctrlMod.waechterLaeufeText?.([{ id: 'x', t: T, stufe: 'mittel', phase: 'bauen' }]) ?? null, T + 1000) ?? [];
    const leichtIst = `Telefon mit Deckel mittel ${leichtFn('mittel', true) === true ? 'leicht' : 'voll'}, niedrig ${leichtFn('niedrig', true) === true ? 'leicht' : 'voll'}, ohne Deckel ${leichtFn(null, true) === false ? 'voll' : 'leicht'}, PC mit Deckel ${leichtFn('mittel', false) === false ? 'voll' : 'leicht'}`;
    const v3Ok = tot?.wie === 'seite' && tot.stufe === 'hoch' && tot.phase === 'bauen' && ohne?.wie === 'start' && pc === null && einer === null
      && zahl >= 1 && zahl <= ANLAUF_ZAHL && ruhe >= RUHE_MIN && (zahl + 1) * (ruhe + 60e3) <= frist
      && stand?.deckel === 'aus' && laeufe.length >= 1 && laeufe.length <= LAEUFE_OHNE && voll === zahl
      && leichtFn('mittel', true) === true && leichtFn('niedrig', true) === true && leichtFn('mittel', false) === false && leichtFn('aus', true) === false && leichtFn(null, true) === false
      && durch.length === 1 && durch[0].id === 'x' && durch[0].stufe === 'mittel' && durch[0].phase === 'bauen'
      && lebend === null && anspruchOk;
    sollIst(`Waechter ab v 3: ein toter Lauf zaehlt als Abbruch der Seite; am Telefon zaehlen hoechstens ${ANLAUF_ZAHL} Starts, die mindestens ${RUHE_MIN / 1000} s nicht standen, auch ohne Vermerk; ohne jeden Vermerk hoechstens ${LAEUFE_OHNE} Laeufe bis aus; unter dem Deckel am Telefon die leichte Buehne`,
      `toter Lauf: ${tot?.wie ?? 'nichts'}; ${zahl} Starts am Telefon: ${ohne?.wie ?? 'nichts'}, am PC: ${pc?.wie ?? 'nichts'}, ${Math.max(0, zahl - 1)} am Telefon: ${einer?.wie ?? 'nichts'}; Ruhe ${ruhe / 1000} s, Frist ${frist / 60e3} min; ohne Vermerk ${laeufe.length} Laeufe bis ${stand?.deckel ?? 'nichts'} (${laeufe.join(' ') || 'keiner'}); ${leichtIst}; Vermerk im Geraet ${durch.length === 1 ? 'geht durch den Speicher' : 'geht verloren'}; Starts mit einem lebenden Lauf: ${lebend === null ? 'nichts' : lebend?.wie ?? 'unbekannt'}; toter Lauf im Geraet vorgefunden, dort schon weg, eigener dort schon weg, eigener ohne Geraet, eigener ohne Kanal zaehlt ${anspruchIst.join(' ')}-mal (Soll 1 0 0 1 1)`);
    if (!v3Ok) fail(`[12] dist/assets/hangar-overview.js: der Waechter rechnet nicht mehr wie am 14.11.2026 abgenommen (waechterBefund: toter Lauf zaehlt als 'seite', am Telefon zaehlen hoechstens ${ANLAUF_ZAHL} Starts als 'start', am PC keine; WAECHTER.anlauf.ruhe mindestens ${RUHE_MIN / 1000} s und drei Laeufe in der Frist; ohne jeden Vermerk hoechstens ${LAEUFE_OHNE} Laeufe bis aus, davon so viele mit voller Halle wie Starts zaehlen; waechterLeicht: am Telefon unter jedem Deckel, sonst nie; waechterLaeufe liest, was waechterLaeufeText schreibt; Starts lebender Laeufe zaehlen nicht; waechterAnspruch: ein toter Lauf zaehlt nur fuer den Start, der ihn im Speicher des Geraets noch vorfindet): Ein Telefon, dessen Browser die Registerkarte nach dem Absturz neu aufbaut, luede wieder ohne Ende neu, oder es versuchte dreimal dieselbe Halle, oder ein Besucher ohne Abbruch bekaeme die leichte Ansicht`);
    const startTeil = ctrl.slice(Math.max(0, ctrl.indexOf('async function waechterStart()')), Math.max(0, ctrl.indexOf('async function waechterStart()')) + 2600);
    // je Naht: erfuellt, Datei, was fehlt, was daraus folgte
    const SCHLEIFE = 'ein Telefon, dessen Browser die Registerkarte nach dem Absturz neu aufbaut, luede wieder ohne Ende neu', DREIMAL = 'das Telefon versuchte nach einem Abbruch wieder dieselbe Halle (rund 950 statt 340 MB)', FALSCH = 'ein Besucher ohne Abbruch bekaeme die leichte Ansicht';
    const DOPPELT = 'zwei Registerkarten, die im selben Augenblick starten, zaehlten denselben Abbruch beide und senkten zwei Stufen (Review zu PR 363)';
    const naht3 = [
      [/const g = laeufeAendern\(\(l\) => \[\.\.\.l\.filter\(\(x\) => x\.id !== e\.id\), e\]\) \? 1 : 0;/.test(ctrl), 'hangar-overview.js', 'offenSetzen() vermerkt den Lauf nicht mehr im Speicher des Geraets', SCHLEIFE],
      [/waechterLaeufe\(lies\(\(\) => localStorage, LAEUFE_KEY\), now\)/.test(startTeil) && /waechterAnlauf\(lies\(\(\) => localStorage, ANLAUF_KEY\), now\)/.test(startTeil) && /waechterBefund\(\{ tot: [a-z]+, anlauf: starts, lebt, telefon: TELEFON \}\)/.test(startTeil), 'hangar-overview.js', 'waechterStart liest die offenen Laeufe des Geraets oder die Starts nicht mehr', SCHLEIFE],
      [/const meine = waechterAnspruch\(\{ tot, offen, imGeraet: GERAET \? waechterLaeufe\(lies\(\(\) => localStorage, LAEUFE_KEY\), Date\.now\(\)\) : null \}\);/.test(startTeil) && /waechterBefund\(\{ tot: meine, /.test(startTeil), 'hangar-overview.js', 'waechterStart zaehlt einen toten Lauf, ohne ihn im Speicher des Geraets noch vorzufinden (waechterAnspruch)', DOPPELT],
      [/JSON\.stringify\(\{[^}]*\.\.\.e, g \}\)/.test(ctrl) && /geraet: o\.g === 1 \}/.test(ctrl), 'hangar-overview.js', 'der Vermerk der Registerkarte sagt nicht mehr, ob sein Lauf auch im Speicher des Geraets steht (g)', 'ein Lauf, den ein anderer Start dort schon gezaehlt hat, zaehlte in der eigenen Registerkarte noch einmal (Review zu PR 363)'],
      [/const ids = \[\.\.\.new Set\(\[\.\.\.vermerkt, \.\.\.anlauf\]\.map\(\(e\) => e\.id\)\)\];/.test(startTeil) && /const lebt = ids\.filter\(\(_, i\) => antwort\[i\]\);/.test(startTeil) && /anlauf\.filter\(\(e\) => !lebt\.includes\(e\.id\)\)\.length >= WAECHTER\.anlauf\.zahl/.test(ctrl), 'hangar-overview.js', 'waechterStart fragt nicht mehr, ob die Laeufe der Starts noch leben, oder waechterBefund zaehlt sie trotzdem', 'drei Hangarseiten nebeneinander, keine bricht ab, und die dritte bekaeme die leichte Ansicht (Review zu PR 363)'],
      [/const GERAET = TELEFON && !!kanal;/.test(ctrl) && /function laeufeAendern\(fn\) \{\s*if \(!GERAET\) return false;/.test(ctrl) && /const laeufe = GERAET \? waechterLaeufe\(/.test(startTeil), 'hangar-overview.js', 'der Vermerk im Speicher des Geraets gilt nicht mehr nur am Telefon', 'am PC hielte ein zweites Hangar-Fenster eines, das gerade laedt, fuer abgebrochen und zaehlte einen Abbruch (Review zu PR 363, nachgestellt)'],
      [/if \(doc\.hidden\) \{ offenWeg\(\); anlaufAbschied\(\); \} else \{ offenSetzen\(\); anlaufSetzen\(\); \}/.test(ctrl) && /if \(!TELEFON \|\| !lauf \|\| lauf\.ruht \|\| meinStart \|\| doc\.hidden\) return;/.test(ctrl), 'hangar-overview.js', 'eine Seite im Hintergrund nimmt ihren Start nicht mehr heraus oder traegt sich dort ein', 'wer am Telefon drei Hangarseiten nacheinander in neuen Registerkarten oeffnet, bekaeme ohne jeden Abbruch die leichte Ansicht (Review zu PR 363, nachgestellt)'],
      [/lauf = \{ id: [^\n]+\};\s*offenSetzen\(\);\s*anlaufSetzen\(\);/.test(ctrl), 'hangar-overview.js', 'der Start der Buehne traegt sich nicht mehr in die Liste der Starts ein', 'ueberlebt kein Vermerk, zaehlte am Telefon nichts mehr, und es luede ohne Ende neu'],
      [/setTimeout\(\(\) => \{ if \(lauf\?\.id === id\) anlaufRuhe\(\); \}, WAECHTER\.anlauf\.ruhe\);/.test(ctrl) && /\.filter\(\(e\) => e\.id !== id && e\.t > t0\)/.test(ctrl), 'hangar-overview.js', 'eine Buehne, die steht, nimmt ihren Start und die davor nicht mehr aus der Liste', FALSCH],
      [/window\.addEventListener\('pagehide', \(\) => \{ offenWeg\(\); anlaufAbschied\(\); \}\);/.test(ctrl), 'hangar-overview.js', 'wer die Seite von sich aus verlaesst, nimmt Vermerk oder Start nicht mehr heraus', 'wer dreimal kurz hereinschaut oder von Hand neu laedt, zaehlte als Abbruch'],
      [/anlaufWeg\(\);\s*console\.warn\(`\[hangar\] Abbruch der Buehne/.test(ctrl), 'hangar-overview.js', 'ein gezaehlter Abbruch leert die Starts nicht', 'derselbe Abbruch zaehlte ueber die Starts ein zweites Mal und senkte zwei Stufen'],
      [/function laufEnde\(\) \{ lauf = null; offenWeg\(\); anlaufAbschied\(\); \}/.test(ctrl), 'hangar-overview.js', 'ein Lauf, der mit einer Meldung endet (kein Start, Kontext im Hintergrund verloren), bleibt als Start ohne Abschied stehen', FALSCH],
      [/const leicht = waechterLeicht\(deckel, TELEFON\);/.test(ctrl) && /const buehne = leicht \? \{ \.\.\.stageCfg\.opts, hall: null, crew: null \} : \{ \.\.\.stageCfg\.opts, hall: halle \};/.test(ctrl) && /hallNow = leicht \? null : halle\?\.id \?\? null;/.test(ctrl) && /\.\.\.buehne\b/.test(call), 'hangar-overview.js', 'unter einem Deckel bekommt der Viewer am Telefon weiter die echte Halle und die Besatzung', DREIMAL],
      [/const REAL = !!\(opts\.hall\?\.url && opts\.hall\.room\);/.test(viewer) && /if \(!REAL\) buildStage\(\);/.test(viewer) && /if \(opts\.crew\?\.module && REAL\) \{/.test(viewer), 'hangar-viewer.js', 'der Viewer baut ohne echte Halle keine eigene mehr (REAL, buildStage) oder laedt die Besatzung auch ohne sie', 'in der leichten Ansicht stuende das Schiff im Leeren'],
    ];
    const offen3 = naht3.filter(([ok]) => !ok);
    sollIst(`${naht3.length} Naehte von Vermerk im Geraet, Starts und leichter Buehne`, offen3.length ? `${naht3.length - offen3.length} von ${naht3.length}: ${offen3.map(([, , was]) => was).join('; ')}` : `${naht3.length} von ${naht3.length}`);
    for (const [, datei, was, folge] of offen3) fail(`[12] dist/assets/${datei}: ${was}: ${folge} (14.11.2026)`);
    // Die Zeile der leichten Ansicht steht auf jeder Hangarseite, mit Text und Knopf
    let leichtSeiten = 0;
    for (const page of PAGES) {
      const el = /<p[^>]*id="hgx-leicht"[^>]*>([\s\S]*?)<\/p>/.exec(page.html);
      const text = el ? (/<span>([^<]+)<\/span>/.exec(el[1])?.[1] ?? '').trim() : '';
      const knopf = el ? (/<button[^>]*id="hgx-leicht-voll"[^>]*>([^<]+)<\/button>/.exec(el[1])?.[1] ?? '').trim() : '';
      const zu = el ? /\shidden(?:[\s>=])/.test(el[0].slice(0, el[0].indexOf('>') + 1)) : false;
      if (!el || !text || !knopf || !zu) fail(`[12] dist/${page.file}: die Zeile der leichten Ansicht ${!el ? 'fehlt (#hgx-leicht)' : !text ? 'hat keinen Text' : !knopf ? 'hat keinen Knopf zur vollen Halle (#hgx-leicht-voll)' : 'ist nicht von Anfang an verborgen (hidden)'}: Am Telefon stuende das Schiff ohne Erklaerung in der gebauten Halle, oder kein Weg fuehrte zurueck`);
      else leichtSeiten++;
    }
    sollIst('Zeile der leichten Ansicht mit Text und Knopf, anfangs verborgen, auf jeder Hangarseite', `${leichtSeiten} von ${PAGES.length} Seiten`);
  }
  // Seit 14.11.2026 (Krisz waehlte „Volle Halle fuers Handy abspecken“): Die
  // Worker, die die Geometrie auspacken (Draco), hielten zusammen 343 MB,
  // solange die Seite offen war; ihr Speicher waechst mit dem groessten
  // Stueck und schrumpft nie. Der Viewer nimmt deshalb seinen eigenen
  // Entpacker (Klasse Entpacker): Worker ohne Arbeit enden nach
  // ENTPACKER.ruhe, ein Stueck ab ENTPACKER.gross nimmt seinen Worker aus
  // dem Pool, es leben hoechstens ENTPACKER.faeden Worker (am Telefon
  // ENTPACKER.telefon), und grosse Stuecke haben einen Platz weniger als
  // die Grenze: am Telefon laeuft eines nach dem anderen, am PC drei
  // zugleich. Gemessen im Telefonformat (Gladius, volle Halle): 633 statt
  // 946 MB beim Laden. Nachgerechnet am ausgelieferten Modul mit Workern,
  // die nur zaehlen; die vier Zahlen sind Klinken und wandern nur
  // abwaerts. Untere Klinke: telefon mindestens 2, denn bei einer Grenze
  // von 1 lebte neben dem Worker eines grossen Stuecks einer im Pool.
  const ENTPACKER_MAX = { faeden: 4, telefon: 2, gross: 1 << 20, ruhe: 1500 };
  {
    let vm = null;
    try { vm = await import(pathToFileURL(viewerFile).href); } catch { /* oben schon gemeldet */ }
    const K = vm?.ENTPACKER ?? {}, E = vm?.Entpacker;
    const klinkeOk = ['faeden', 'telefon', 'gross', 'ruhe'].every((k) => Number.isFinite(K[k]) && K[k] > 0 && K[k] <= ENTPACKER_MAX[k]) && K.telefon <= K.faeden && K.telefon >= 2;
    const ist = [];
    let rechnetOk = false;
    if (typeof E === 'function' && klinkeOk) {
      const echt = { Worker: globalThis.Worker, setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, info: console.info };
      const alle = [], groesse = new Map();
      let uhr = null;
      class Zaehler {
        constructor() { this.tot = false; this.post = []; this.grosse = 0; alle.push(this); }
        postMessage(m) { if (m?.type === 'decode') { this.post.push(m.id); groesse.set(m.id, m.buffer?.byteLength ?? 0); if (m.buffer?.byteLength >= K.gross) this.grosse++; } }
        terminate() { this.tot = true; }
        fertig(id) { this.onmessage({ data: { type: 'decode', id, geometry: { index: null, attributes: [] } } }); }
      }
      const ruck = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
      // Nie auf ein Versprechen des Entpackers selbst warten: Bleibt ein
      // Worker haengen, den die Reihe der grossen Stuecke abwartet, haenge
      // sonst das Tor (node endet dann mit 13 und ohne Meldung)
      const erledigt = async (ps) => { let ok = false; Promise.allSettled(ps).then(() => { ok = true; }); await ruck(); return ok; };
      // Seit dem Abbau-Vertrag lehnt dispose() jedes offene Stueck ab: Jedes
      // Versprechen bekommt deshalb gleich einen Abnehmer, sonst endete das
      // Tor an einer Ablehnung ohne Abnehmer statt mit seiner Meldung
      const still = (p) => { p.catch(() => {}); return p; };
      // begrenzt nachsehen, wie jedes Stueck steht
      const stand = async (ps) => { const st = ps.map(() => 'offen'); ps.forEach((p, i) => p.then(() => { st[i] = 'fertig'; }, () => { st[i] = 'Fehler'; })); await ruck(); return st; };
      const neuer = (telefon) => { const e = new E(telefon); e._initDecoder = () => Promise.resolve(); return e; };
      try {
        globalThis.Worker = Zaehler;
        globalThis.setTimeout = (fn, ms) => { uhr = { fn, ms }; return 1; };
        globalThis.clearTimeout = () => { uhr = null; };
        console.info = () => {};
        // (a) Ruhe: drei kleine Stuecke am Telefon, danach enden alle Worker
        const a = neuer(true);
        const wa = [];
        for (let id = 1; id <= 3; id++) wa.push(await a._getWorker(id, 1000));
        const gestartet = alle.length;
        for (let id = 1; id <= 3; id++) a._releaseTask(wa[id - 1], id);
        const frist = uhr?.ms ?? null;
        uhr?.fn();
        const nachRuhe = alle.filter((w) => !w.tot).length;
        const wieder = await a._getWorker(4, 1000);
        const neuNachRuhe = alle.length - gestartet;
        // ein Worker mit Arbeit ueberlebt die Ruhe
        const beiArbeit = a.ruhe();
        a._releaseTask(wieder, 4);
        ist.push(`Telefon: ${gestartet} Worker fuer 3 kleine Stuecke, Ruhe nach ${frist ?? 'nie'} ms, danach laufen ${nachRuhe}, das naechste Stueck startet ${neuNachRuhe} neuen, mit Arbeit beendet die Ruhe ${beiArbeit}`);
        const ruheOk = gestartet === K.telefon && frist === K.ruhe && nachRuhe === 0 && neuNachRuhe === 1 && beiArbeit === 0 && !wieder.tot;
        a.dispose();
        // (b) ein grosses Stueck nimmt seinen Worker aus dem Pool, er endet mit seiner Arbeit
        alle.length = 0;
        const b = neuer(false);
        const klein = await b._getWorker(1, K.gross - 1), kleinImPool = b.workerPool.includes(klein);
        b._releaseTask(klein, 1);
        const gross = await b._getWorker(2, K.gross), imPool = b.workerPool.includes(gross), vorher = gross.tot;
        b._releaseTask(gross, 2);
        ist.push(`Stueck knapp unter der Grenze: Worker ${kleinImPool ? 'bleibt im Pool' : 'verlaesst den Pool'}; an der Grenze: ${imPool ? 'bleibt im Pool' : 'verlaesst den Pool'}, ${vorher ? 'endet vor seiner Arbeit' : gross.tot ? 'endet mit seiner Arbeit' : 'laeuft danach weiter'}`);
        const grossOk = kleinImPool && !klein.tot && !imPool && !vorher && gross.tot;
        b.dispose();
        // (c) zwei grosse Stuecke: am Telefon nacheinander, am PC zugleich
        const zugleich = async (telefon) => {
          alle.length = 0;
          const e = neuer(telefon);
          const p = [still(e.decodeGeometry(new ArrayBuffer(K.gross), {})), still(e.decodeGeometry(new ArrayBuffer(K.gross), {}))];
          await ruck();
          const erst = alle.reduce((n, w) => n + w.post.length, 0);
          for (let runde = 0; runde < 2; runde++) {
            for (const w of alle) for (const id of w.post.splice(0)) w.fertig(id);
            await ruck();
          }
          const fertig = await erledigt(p);
          const leben = alle.filter((w) => !w.tot).length;
          e.dispose();
          return { erst, worker: alle.length, leben, fertig };
        };
        const tel = await zugleich(true), pc = await zugleich(false);
        const wort = (z) => `${z.worker} Worker, ${z.fertig ? 'beide fertig' : 'NICHT beide fertig'}, danach laufen ${z.leben}`;
        ist.push(`zwei grosse Stuecke: am Telefon ${tel.erst} zugleich in Arbeit (${wort(tel)}), am PC ${pc.erst} (${wort(pc)})`);
        // (d) die Grenze zaehlt alle lebenden Worker: Der Pool ist voll, ein
        // grosses Stueck nimmt einen Worker mit, das naechste kleine darf
        // keinen weiteren starten (Befund im Review der PR #364: three
        // fragt nur den Pool, am Telefon lebten drei statt zwei)
        const alleLeben = async (telefon) => {
          alle.length = 0;
          const e = neuer(telefon), grenze = telefon ? K.telefon : K.faeden;
          for (let id = 1; id <= grenze; id++) await e._getWorker(id, 5000 - id);
          await e._getWorker(90, K.gross);
          await e._getWorker(91, 10);
          const leben = alle.filter((w) => !w.tot).length;
          e.dispose();
          return leben;
        };
        const lebenTel = await alleLeben(true), lebenPc = await alleLeben(false);
        ist.push(`Pool voll, dann ein grosses und ein kleines Stueck: am Telefon leben ${lebenTel} Worker, am PC ${lebenPc}`);
        // (e) am Telefon wartet das naechste grosse Stueck, bis der Worker des
        // vorigen beendet ist: Hat er noch ein kleines Stueck offen, haelt er
        // so lange den Speicher seines grossen
        alle.length = 0;
        const f = neuer(true);
        const pf = [still(f.decodeGeometry(new ArrayBuffer(64), {})), still(f.decodeGeometry(new ArrayBuffer(65), {}))];
        await ruck();
        pf.push(still(f.decodeGeometry(new ArrayBuffer(K.gross), {})), still(f.decodeGeometry(new ArrayBuffer(K.gross + 1), {})));
        await ruck();
        // welches Stueck wo liegt, sagt seine Groesse (die Kennungen vergibt three)
        const mit = (bytes) => alle.find((w) => w.post.some((id) => groesse.get(id) === bytes));
        const x = mit(K.gross);
        let frueh = null, lebtNoch = null, spaet = null, alleVier = false;
        if (x && x.post.some((id) => groesse.get(id) < K.gross)) {
          x.fertig(x.post.find((id) => groesse.get(id) === K.gross));
          await ruck();
          frueh = mit(K.gross + 1) ? 1 : 0;
          lebtNoch = !x.tot;
          for (const id of x.post.filter((i) => groesse.get(i) < K.gross)) x.fertig(id);
          await ruck();
          spaet = mit(K.gross + 1) ? 1 : 0;
          for (const w of alle) if (w !== x) for (const id of w.post.splice(0)) w.fertig(id);
          alleVier = await erledigt(pf);
        }
        const lebenF = alle.filter((w) => !w.tot).length;
        f.dispose();
        ist.push(`zweites grosses Stueck am Telefon: ${lebtNoch === null ? 'kein Worker traegt ein kleines und ein grosses Stueck' : `solange der Worker des ersten ${lebtNoch ? 'lebt' : 'schon beendet ist'}, ${frueh} unterwegs, nach seinem Ende ${spaet}, ${alleVier ? 'alle vier Stuecke fertig' : 'NICHT alle vier Stuecke fertig'}`}`);
        // (f) Abbau (zweiter Befund im Review der PR #364): Was offen ist,
        // endet mit einem Fehler, ob es bei einem Worker liegt oder in der
        // Reihe wartet; Spaeteres wird abgewiesen, und kein Worker startet
        // mehr (three gibt die Quelle der Worker mit dispose() zurueck).
        // Zweimal: das erste grosse Stueck laeuft noch, und es ist fertig,
        // waehrend sein Worker noch ein kleines traegt (dann wartet das
        // zweite auf das Ende dieses Workers und liefe mit dem Abbau los).
        const abbau = async (erstesFertig) => {
          alle.length = 0;
          const h = neuer(true);
          const ph = [still(h.decodeGeometry(new ArrayBuffer(64), {})), still(h.decodeGeometry(new ArrayBuffer(65), {}))];
          await ruck();
          ph.push(still(h.decodeGeometry(new ArrayBuffer(K.gross), {})), still(h.decodeGeometry(new ArrayBuffer(K.gross + 1), {})));
          await ruck();
          const y = mit(K.gross);
          let lage = !!y && y.post.some((id) => groesse.get(id) < K.gross) && !mit(K.gross + 1);
          if (lage && erstesFertig) { y.fertig(y.post.splice(y.post.findIndex((id) => groesse.get(id) === K.gross), 1)[0]); await ruck(); lage = !y.tot && !mit(K.gross + 1); }
          const vorher = alle.length;
          h.dispose();
          const st = await stand(ph);
          const spaeter = await stand([still(h.decodeGeometry(new ArrayBuffer(66), {})), still(h.decodeGeometry(new ArrayBuffer(K.gross + 2), {}))]);
          // eine Antwort, die jetzt noch eintrifft, gilt nicht mehr und stellt keine Uhr
          uhr = null;
          for (const w of alle) for (const id of w.post.splice(0)) w.fertig(id);
          await ruck();
          const soll = erstesFertig ? 'Fehler,Fehler,fertig,Fehler' : 'Fehler,Fehler,Fehler,Fehler';
          return { lage, ok: lage && st.join() === soll && spaeter.join() === 'Fehler,Fehler' && alle.length === vorher && alle.every((w) => w.tot) && uhr === null,
            wort: `${st.filter((x) => x === 'Fehler').length} von ${st.filter((x) => x !== 'fertig').length} offenen Stuecken enden mit einem Fehler, ${spaeter.filter((x) => x === 'Fehler').length} von 2 spaeteren abgewiesen, danach ${alle.length - vorher} Worker gestartet, ${alle.filter((w) => !w.tot).length} leben, Uhr der Ruhe ${uhr === null ? 'steht' : 'laeuft'}` };
        };
        const abLauf = await abbau(false), abWart = await abbau(true);
        ist.push(`Abbau am Telefon, erstes grosses Stueck laeuft: ${abLauf.lage ? abLauf.wort : 'Lage nicht hergestellt'}; erstes fertig, zweites wartet auf das Ende des Workers: ${abWart.lage ? abWart.wort : 'Lage nicht hergestellt'}`);
        // three legt den Worker an, sobald der Decoder geladen ist, und fragt
        // nicht, ob noch gebaut wird: Kam der Abbau dazwischen, bliebe er
        alle.length = 0;
        const l = new E(true), geladen = [];
        l._initDecoder = () => new Promise((ok) => geladen.push(ok));
        const pl = [still(l.decodeGeometry(new ArrayBuffer(68), {})), still(l.decodeGeometry(new ArrayBuffer(K.gross + 3), {}))];
        await ruck();
        l.dispose();
        const stL = await stand(pl);
        for (const ok of geladen) ok();
        await ruck();
        const lebtL = alle.filter((w) => !w.tot).length;
        ist.push(`Abbau, waehrend der Decoder laedt: ${stL.filter((x) => x === 'Fehler').length} von ${pl.length} Stuecken enden mit einem Fehler, danach leben ${lebtL} Worker`);
        const ladeOk = geladen.length === pl.length && stL.join() === 'Fehler,Fehler' && lebtL === 0;
        // (g) grosse Stuecke haben auf jedem Geraet Plaetze (CodeRabbit nach
        // dem ersten Fix: Am PC lebten hier sechs Worker statt vier, wenn
        // fuenf grosse Stuecke nacheinander kamen; die Halle hat zwei,
        // Polaris und Ironclad haben drei)
        alle.length = 0;
        const q = neuer(false), pq = [];
        for (let i = 0; i <= K.faeden; i++) { pq.push(still(q.decodeGeometry(new ArrayBuffer(K.gross + 10 + i), {}))); await ruck(); }
        pq.push(still(q.decodeGeometry(new ArrayBuffer(67), {})));
        await ruck();
        const lebt = () => alle.filter((w) => !w.tot).length;
        const pcLeben = lebt(), pcGross = alle.filter((w) => !w.tot && w.post.some((id) => groesse.get(id) >= K.gross)).length;
        let pcHoechst = pcLeben;
        for (let runde = 0; runde < 6; runde++) {
          for (const w of alle) if (!w.tot) for (const id of w.post.splice(0)) w.fertig(id);
          await ruck();
          pcHoechst = Math.max(pcHoechst, lebt());
        }
        const pcFertig = (await stand(pq)).every((x) => x === 'fertig');
        q.dispose();
        ist.push(`${K.faeden + 1} grosse Stuecke nacheinander und ein kleines am PC: ${pcLeben} Worker leben, ${pcGross} grosse zugleich in Arbeit, bis zum Ende hoechstens ${pcHoechst}, ${pcFertig ? 'alle fertig' : 'NICHT alle fertig'}`);
        const pcOk = pcLeben === K.faeden && pcGross === K.faeden - 1 && pcHoechst === K.faeden && pcFertig;
        // (h) zwei oder drei grosse Stuecke im selben Augenblick beim selben
        // Worker (vierter Befund im Review der PR #364): three waehlt den
        // Worker fuer ein Stueck, bevor der Entpacker den des vorigen aus
        // dem Pool genommen hat. Traegt ein Worker deutlich weniger als die
        // anderen, landen beide bei ihm. Jedes haelt einen Platz, und alle
        // muessen mit dem Ende des Workers zurueckkommen: Sonst fehlte am PC
        // von da an ein Platz (bei drei Stuecken zwei), und grosse Stuecke
        // liefen bis zum Neuladen nur noch einzeln
        const selber = async (zahl) => {
          alle.length = 0;
          const e = neuer(false), schwer = Math.floor(K.gross * 0.85);
          // der Pool ist voll, jeder Worker traegt drei schwere kleine Stuecke
          for (let i = 0; i < 3 * K.faeden; i++) still(e.decodeGeometry(new ArrayBuffer(schwer + i), {}));
          await ruck();
          // einer arbeitet alles ab und bleibt ohne Arbeit im Pool
          const x = alle[0];
          if (x) for (const id of x.post.splice(0)) x.fertig(id);
          await ruck();
          const pg = [];
          for (let i = 0; i < zahl; i++) pg.push(still(e.decodeGeometry(new ArrayBuffer(K.gross + 20 + i), {})));
          await ruck();
          const bei = x ? x.post.filter((id) => groesse.get(id) >= K.gross).length : 0;
          if (x) for (const id of x.post.splice(0)) x.fertig(id);
          await ruck();
          const belegt = e.belegt, fertig = (await stand(pg)).every((st) => st === 'fertig');
          // danach laufen wieder so viele grosse Stuecke zugleich wie zuvor
          for (let i = 0; i < K.faeden - 1; i++) { still(e.decodeGeometry(new ArrayBuffer(K.gross + 30 + i), {})); await ruck(); }
          const danach = alle.filter((w) => !w.tot && w.post.some((id) => groesse.get(id) >= K.gross)).length;
          e.dispose();
          return { bei, belegt, danach, ok: bei === zahl && belegt === 0 && fertig && !!x?.tot && danach === K.faeden - 1,
            wort: `${bei} beim selben Worker, nach seinem Ende ${belegt} Plaetze belegt, ${fertig ? 'alle fertig' : 'NICHT alle fertig'}, danach ${danach} grosse zugleich in Arbeit` };
        };
        const sel2 = await selber(2), sel3 = await selber(3);
        ist.push(`zwei grosse Stuecke im selben Augenblick am PC, ein Worker ohne Arbeit neben drei vollen: ${sel2.wort}; drei: ${sel3.wort}`);
        // (i) die Art, nicht der Fall: Zufallsfolgen aus kleinen und grossen
        // Stuecken und Antworten der Worker, mal im selben Augenblick, mal
        // nacheinander. Nach jedem Zug leben hoechstens so viele Worker wie
        // zugesagt, am Ende ist jedes Stueck fertig und kein Platz belegt.
        // Fester Keim je Folge. Zwei Mischungen, weil eine allein die andere
        // Art nicht trifft: „dicht“ (viele grosse Stuecke einzeln, winzige
        // kleine) reizt die Grenze und die Plaetze aus; „dateien“ (zwei oder
        // drei grosse im selben Augenblick, kleine in Gruppen und
        // verschieden schwer, ein Worker arbeitet auch einmal alles ab)
        // legt grosse Stuecke zum selben Worker. Wie oft, zaehlt das Tor
        // mit: Unter DOPPELT_MIN prueften die Folgen den Fall (h) nicht mehr.
        const zufall = (keim) => () => {
          keim = (keim + 0x6D2B79F5) | 0;
          let t = Math.imul(keim ^ (keim >>> 15), 1 | keim);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        const FOLGEN = 40, ZUEGE = 50, DOPPELT_MIN = 8;
        const zieh = (art, r, zug, neu) => {
          const x = r();
          const mitArbeit = alle.filter((w) => !w.tot && w.post.length);
          const einer = () => mitArbeit[Math.floor(r() * mitArbeit.length)];
          const eineAntwort = () => { if (mitArbeit.length) { const w = einer(); w.fertig(w.post.splice(Math.floor(r() * w.post.length), 1)[0]); } };
          if (art === 'dicht') {
            if (x < 0.3) neu(K.gross + zug);
            else if (x < 0.65) neu(64 + zug);
            else eineAntwort();
          } else {
            const leicht = [64, Math.floor(K.gross * 0.57), Math.floor(K.gross * 0.85)];
            if (x < 0.05) neu(K.gross + 8 * zug);
            else if (x < 0.15) for (let i = 0, n = 2 + Math.floor(r() * 2); i < n; i++) neu(K.gross + 8 * zug + i);
            else if (x < 0.5) for (let i = 0, n = 1 + Math.floor(r() * 6); i < n; i++) neu(leicht[Math.floor(r() * 3)] + 8 * zug + i);
            else if (x < 0.75) { if (mitArbeit.length) { const w = einer(); for (const id of w.post.splice(0)) w.fertig(id); } }
            else eineAntwort();
          }
        };
        const folgen = async (telefon, art) => {
          const z = { grenze: telefon ? K.telefon : K.faeden, hoechst: 0, drueber: 0, offen: 0, belegt: 0, doppelt: 0, zuege: 0 };
          for (let keim = 1; keim <= FOLGEN; keim++) {
            alle.length = 0;
            const e = neuer(telefon), r = zufall(keim * (telefon ? 7919 : 104729)), ps = [];
            const neu = (bytes) => ps.push(still(e.decodeGeometry(new ArrayBuffer(bytes), {})));
            const sehen = () => { const n = lebt(); z.hoechst = Math.max(z.hoechst, n); if (n > z.grenze) z.drueber++; };
            for (let zug = 0; zug < ZUEGE; zug++) {
              zieh(art, r, zug, neu);
              if (r() < 0.5) await ruck();
              sehen();
              z.zuege++;
            }
            for (let runde = 0; runde <= ps.length; runde++) {
              await ruck();
              sehen();
              for (const w of alle) if (!w.tot) for (const id of w.post.splice(0)) w.fertig(id);
            }
            z.offen += (await stand(ps)).filter((x) => x !== 'fertig').length;
            z.belegt += Number.isFinite(e.belegt) ? Math.abs(e.belegt) : 1;
            z.doppelt += alle.filter((w) => w.grosse >= 2).length;
            e.dispose();
          }
          return z;
        };
        const zt = await folgen(true, 'dicht'), zp = await folgen(false, 'dicht'), dt = await folgen(true, 'dateien'), dp = await folgen(false, 'dateien');
        const alleFolgen = [zt, zp, dt, dp], zuege = alleFolgen.reduce((n, z) => n + z.zuege, 0);
        const wortZ = (z) => `hoechstens ${z.hoechst} Worker zugleich (${z.drueber} Mal ueber der Grenze, ${z.offen} Stuecke am Ende offen, ${z.belegt} Plaetze am Ende belegt)`;
        ist.push(`Zufallsfolgen (${FOLGEN} je Geraet und Mischung, ${zuege} Zuege): dicht am Telefon ${wortZ(zt)}, am PC ${wortZ(zp)}; wie Dateien am Telefon ${wortZ(dt)}, am PC ${wortZ(dp)}; dabei lagen am PC ${dp.doppelt} Mal grosse Stuecke beim selben Worker (mindestens ${DOPPELT_MIN}), am Telefon ${zt.doppelt + dt.doppelt} Mal`);
        const zufallOk = alleFolgen.every((z) => z.hoechst === z.grenze && z.drueber === 0 && z.offen === 0 && z.belegt === 0) && zuege >= 4 * FOLGEN * ZUEGE
          && dp.doppelt >= DOPPELT_MIN && zt.doppelt + dt.doppelt === 0 && sel2.ok && sel3.ok;
        rechnetOk = abLauf.ok && abWart.ok && ladeOk && pcOk && zufallOk && ruheOk && grossOk && tel.erst === 1 && tel.worker === 2 && tel.leben === 0 && tel.fertig && pc.erst === 2 && pc.leben === 0 && pc.fertig
          && lebenTel === K.telefon && lebenPc === K.faeden && lebtNoch === true && frueh === 0 && spaet === 1 && alleVier && lebenF <= K.telefon;
      } catch (e) {
        ist.push(`Fehler beim Nachrechnen: ${e.message}`);
      } finally {
        Object.assign(globalThis, { Worker: echt.Worker, setTimeout: echt.setTimeout, clearTimeout: echt.clearTimeout });
        console.info = echt.info;
      }
    }
    sollIst(`Entpacker der Geometrie: hoechstens ${ENTPACKER_MAX.faeden} Worker, am Telefon ${ENTPACKER_MAX.telefon}, die aus dem Pool genommenen mitgezaehlt; ohne Arbeit enden sie nach hoechstens ${ENTPACKER_MAX.ruhe} ms; ein Stueck ab hoechstens ${ENTPACKER_MAX.gross / 1024} KB nimmt seinen Worker mit; grosse Stuecke haben einen Platz weniger als die Grenze (Telefon nacheinander, PC drei zugleich), der Platz gilt bis zum Ende des Workers, und liegen mehrere beim selben Worker, kommen alle ihre Plaetze zurueck; nach dem Abbau endet Offenes mit einem Fehler, Spaeteres wird abgewiesen, kein Worker bleibt`,
      `${typeof E === 'function' ? `faeden ${K.faeden}, telefon ${K.telefon}, gross ${K.gross / 1024} KB, ruhe ${K.ruhe} ms` : 'Klasse Entpacker fehlt'}${ist.length ? `; ${ist.join('; ')}` : ''}`);
    if (!klinkeOk || !rechnetOk) fail(`[12] dist/assets/hangar-viewer.js: der Entpacker der Geometrie rechnet nicht mehr wie am 14.11.2026 abgenommen (ENTPACKER hoechstens ${JSON.stringify(ENTPACKER_MAX)}, telefon mindestens 2; Worker ohne Arbeit enden nach ENTPACKER.ruhe, ein Stueck ab ENTPACKER.gross nimmt seinen Worker aus dem Pool und beendet ihn danach, die Grenze zaehlt auf jedem Geraet alle lebenden Worker, grosse Stuecke haben einen Platz weniger als die Grenze und halten ihn bis zum Ende ihres Workers, mit dem Ende eines Workers kommt der Platz jedes grossen Stuecks zurueck, das bei ihm lag, nach dispose() endet jedes offene Stueck mit einem Fehler, jedes spaetere wird abgewiesen und kein Worker bleibt): Die Worker hielten wieder bis zu 343 MB, solange die Seite offen ist, und die volle Halle braeche am Telefon wieder beim Laden ab (946 statt 633 MB)`);
    const dracoFile = join(DIST, 'vendor', 'three', 'addons', 'loaders', 'DRACOLoader.js');
    const dracoSrc = existsSync(dracoFile) ? readFileSync(dracoFile, 'utf8') : '';
    const nahtE = [
      [/const draco = new Entpacker\(SMALL\)\.setDecoderPath\(/.test(viewer) && !/new DRACOLoader\(/.test(viewer), 'assets/hangar-viewer.js', 'der Viewer packt die Geometrie nicht mehr ueber seinen Entpacker aus (new Entpacker(SMALL), kein new DRACOLoader)', 'die Worker blieben wieder, solange die Seite offen ist (343 MB)'],
      [/\t_getWorker\( taskID, taskCost \) \{/.test(dracoSrc) && /\t_releaseTask\( worker, taskID \) \{/.test(dracoSrc) && /this\.workerPool\.length < this\.workerLimit/.test(dracoSrc) && /worker\._taskLoad \+= taskCost;/.test(dracoSrc), 'vendor/three/addons/loaders/DRACOLoader.js', 'der DRACOLoader von three.js hat _getWorker, _releaseTask, workerPool, workerLimit oder _taskLoad nicht mehr in der Form, auf die der Entpacker baut', 'im Browser liefe der Entpacker still an three.js vorbei, die Worker blieben'],
      [/notiz\(leichtEl, spurZeilen\(waechterStand\(lies\(\(\) => localStorage, STAND_KEY\), Date\.now\(\)\), 2\)\);/.test(ctrl) && /notiz\(fallback, spurZeilen\(stand\)\);/.test(ctrl), 'assets/hangar-overview.js', 'die Zeile der leichten Ansicht oder die Meldung zeigt die Spur der Abbrueche und das Geraet nicht mehr (spurZeilen)', 'vom Telefon kaeme nicht zurueck, in welcher Phase die volle Halle abbrach'],
    ];
    const offenE = nahtE.filter(([ok]) => !ok);
    sollIst(`${nahtE.length} Naehte von Entpacker und Spur an der leichten Ansicht`, offenE.length ? `${nahtE.length - offenE.length} von ${nahtE.length}: ${offenE.map(([, , was]) => was).join('; ')}` : `${nahtE.length} von ${nahtE.length}`);
    for (const [, datei, was, folge] of offenE) fail(`[12] dist/${datei}: ${was}: ${folge} (14.11.2026)`);
  }
  // Der einzige Weg, auf dem die Seite nach verlorenem Zeichenkontext von
  // selbst neu laedt, haengt am Waechter: im Rueckruf von onLost zaehlt
  // abbruch(), und neu geladen wird nur hinter „if (neuLaden)“.
  const lostAt = ctrl.indexOf('.onLost(');
  const lostFn = lostAt < 0 ? '' : ctrl.slice(lostAt, lostAt + 2000);
  const neu = lostFn.match(/[^\n]*(?:location\.reload\(\)|neuWennSichtbar\(\))/g) ?? [];
  const lostOk = /\babbruch\(/.test(lostFn) && neu.length === 1 && /if \(neuLaden\) neuWennSichtbar\(\)/.test(neu[0]);
  sollIst('Neuladen nach verlorenem Zeichenkontext nur ueber den Waechter', lostOk ? 'ja' : `nein (${lostFn ? `${neu.length} Neuladen im Rueckruf, erwartet eines hinter „if (neuLaden)“` : 'kein Rueckruf onLost gefunden'})`);
  if (!lostOk) fail('[12] dist/assets/hangar-overview.js: der Rueckruf von onLost zaehlt den Abbruch nicht mehr (abbruch()) oder laedt nicht mehr genau einmal und nur danach neu (if (neuLaden) neuWennSichtbar()): ungezaehltes Neuladen ist die Schleife vom 12.11.2026');
  // Der zweite Weg, ein Abbruch beim Start (die Seite wurde beendet und neu
  // geladen): Kann er nicht gemerkt werden, bleibt die Buehne fuer dieses
  // Laden aus. Sonst startete sie ungezaehlt wieder, und die Schleife liefe.
  // Dazu haelt ein Zeitgeber den Vermerk „Lauf offen“ frisch, sonst zaehlte
  // ein Abbruch nach langem Ansehen nicht.
  const startAt = ctrl.indexOf('async function waechterStart()');
  const startFn = startAt < 0 ? '' : ctrl.slice(startAt, startAt + 2600);
  const startOk = /if \(was && !abbruch\([^\n]*\)\) return 'aus';/.test(startFn);
  const pulsOk = /setInterval\(offenSetzen, WAECHTER\.puls\)/.test(ctrl) && ctrlMod && ctrlMod.WAECHTER?.puls > 0 && ctrlMod.WAECHTER.puls < ctrlMod.WAECHTER.frisch;
  sollIst('Start ohne gemerkten Abbruch bleibt ohne Buehne, Vermerk „Lauf offen“ wird frisch gehalten', startOk && pulsOk ? 'ja' : `nein (${[!startFn && 'waechterStart nicht gefunden', startFn && !startOk && 'Start prueft abbruch() nicht', !pulsOk && 'kein Zeitgeber unter der Frist'].filter(Boolean).join(', ')})`);
  if (!startOk) fail('[12] dist/assets/hangar-overview.js: waechterStart startet die Buehne auch dann, wenn der Abbruch des vorigen Laufs nicht gemerkt wurde (erwartet „if (was && !abbruch(…)) return \'aus\'“): ohne Speicher zaehlte kein Abbruch, die Neu-Lade-Schleife liefe weiter');
  if (!pulsOk) fail('[12] dist/assets/hangar-overview.js: der Vermerk „Lauf offen“ wird nicht mehr frisch gehalten (setInterval(offenSetzen, WAECHTER.puls), puls unter frisch): ein Abbruch nach langem Ansehen zaehlte nicht');
  for (const page of PAGES) {
    const sel = /<select id="hgx-gfx">([\s\S]*?)<\/select>/.exec(page.html)?.[1] ?? null;
    const vals = sel === null ? null : [...sel.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
    const okSel = vals && JSON.stringify(vals) === JSON.stringify(['auto', ...LEVELS.slice().reverse()]);
    say(`    ${page.file}: Grafik-Schalter ${vals ? vals.join(', ') : 'fehlt'}${okSel ? '' : '   GERISSEN'}`);
    if (!okSel) fail(`[12] ${page.file}: Grafik-Schalter #hgx-gfx ${vals ? `nennt ${vals.join(', ')}` : 'fehlt'} statt auto, hoch, mittel, niedrig`);
  }
  ist.chips = checked;
}

say('\n[13] Getauschte Bordwaffen: Modelle der Werkstatt und Tauschteile der Schiffe');
// Sperrklinken (Grundsatz 5), Startwerte aus dem ersten Bau am 18.10.2026:
// 112 der 125 gebauten Waffenmodelle passen in einen Werkstatt-Slot, die
// zehn Schiffe mit Lack tragen 37 Waffen-Ports als Tauschteile.
// ports nachgezogen am 11.11.2026 auf 2220 (Waffen und Komponenten, je
// Schiff, Port und Item; 231 Schiffe): Der Neubau mit der Reparatur
// vertauschter Netze nahm acht Ports den Anker, weil ihre Wurzel kein Netz
// mehr trug (Starlifter A2, C2, M2: beide Kraftwerke; 300i und 350r:
// Bugwaffe). Die alte Klinke von 37 sah das nicht.
const TAUSCH = { modelle: 112, ports: 2220 };
// Komponenten (Kraftwerk, Kühler, Schild, Quantum, Radar) tauschen seit dem
// 31.10.2026 wie die Bordwaffen; jeder Komponentenanker nennt in extras.stock
// das Modell seines Serienteils, das der Viewer an leeren Ankern einsetzt
// (.planning/notes/hangar-komponenten/probe.md). Gemessen 31.10.2026: 311
// Komponentenmodelle in der Werkstatt. Gezählt wird je Anker (Schiff, Port,
// Exemplar), nicht je Knoten: 1465 Anker mit Serienteil (die frühere Zahl
// 1783 zählte jeden Teilknoten eines eingebauten Teils mit). 18 Komponenten-
// Ports haben im Spiel kein Modell (890 Jump, MOLE, Idris M/P, Javelin,
// ROC-DS), mehr ohne Serienteil ist ein Rückfall im Bau.
// Werkstatt-Slots für Komponenten an Schiffen mit Modell: 1349 (01.11.2026;
// ein Slot fasst alle Exemplare eines Ports, darum weniger als Anker).
const KOMP = { modelle: 311, serie: 1465, ohneSerie: 18, slots: 1349 };
const KOMP_TYPES = new Set(['power', 'cooler', 'shield', 'quantum', 'radar']);
// Komponenten-Slots der Werkstatt (dist/hangar-layouts.json), für die das
// Schiffsmodell keinen Anker hat: der Tausch im Reiter Systeme bleibt dort im
// 3D unsichtbar. Benannte Ausnahmen (Grundsatz 6), Anlass für alle: der
// Rohexport hat für den Port keinen Helfer (gemessen 01.11.2026); behoben
// erst mit dem vollständigen Export. Ein Slot ohne Anker, der hier fehlt, ist
// FEHLER, ebenso ein Eintrag, dessen Slot inzwischen einen Anker hat.
const OHNE_ANKER = new Set([
  'aegs-redeemer power_plant_2', 'aegs-redeemer shield_generator_3', 'aegs-redeemer shield_generator_4', 'aegs-redeemer shield_generator_5', 'aegs-redeemer shield_generator_6',
  'anvl-hurricane powerplant_02', 'anvl-valkyrie shield_03', 'anvl-valkyrie shield_04',
  'argo-mpuv-transport scanner', 'argo-raft shield_generator_3', 'drak-vulture shield_generator_rear',
  'misc-hull-c rear_power_plant_b', 'misc-hull-c shield_generator03', 'misc-hull-c shield_generator04',
  'misc-prospector shield_generator_b', 'misc-prospector shield_generator_c',
  'misc-starfarer powerplant_b', 'misc-starfarer shield_generator_b', 'misc-starfarer shield_generator_c',
  'misc-starfarer-gemini powerplant_b', 'misc-starfarer-gemini shield_generator_b', 'misc-starfarer-gemini shield_generator_c',
  'orig-400i cooler_2', 'orig-400i power_plant_2',
  // Seit 28.11.2026 (Komponenten der Groesse 0 in der Werkstatt): der ATLS GEO
  // ist ein Power-Suit, sein Modell traegt gar keine Tauschteile, also auch
  // keinen Helfer fuer das Radar (gemessen am selben Tag).
  'argo-atls-geo radar', 'argo-atls-geo-collector-grad01 radar', 'argo-atls-geo-collector-grad03 radar',
]);
{
  const lf = join(DIST, 'hangar-layouts.json');
  const ld = existsSync(lf) ? JSON.parse(readFileSync(lf, 'utf8')) : {};
  const models = Object.entries(ld.models ?? {});
  const bad = models.filter(([, u]) => !/\?v=[0-9a-f]{6,}$/.test(u) || !existsSync(join(DIST, u.replace(/\?.*$/, ''))));
  for (const [k, u] of bad.slice(0, 10)) fail(`[13] Werkstatt-Modell ${k}: ${u} ohne ?v= oder nicht in dist/`);
  const notGun = models.filter(([k]) => ld.items?.[k]?.[2] !== 'gun' && !KOMP_TYPES.has(ld.items?.[k]?.[2]));
  for (const [k] of notGun.slice(0, 10)) fail(`[13] Werkstatt-Modell ${k} ist weder Bordwaffe noch Komponente der Werkstatt`);
  const komp = models.filter(([k]) => KOMP_TYPES.has(ld.items?.[k]?.[2]));
  const guns = models.length - komp.length;
  const shipDir = join(DIST, 'hangar', 'ships');
  let ports = 0, nodes = 0, badAnchor = 0;
  const serieFehlt = new Map();   // URL -> Schiffe
  // Komponentenanker (Schiff|Port|Exemplar) mit Serienteil, Komponenten-Ports ohne
  const serieAnker = new Set(), kompPorts = new Set(), kompPortsSerie = new Set();
  const perShip = [];
  for (const f of existsSync(shipDir) ? readdirSync(shipDir).filter((x) => x.endsWith('.glb')) : []) {
    const buf = readFileSync(join(shipDir, f));
    const len = buf.readUInt32LE(12);
    const gltf = buf.toString('utf8', 16, 20) === 'JSON' ? JSON.parse(buf.toString('utf8', 20, 20 + len)) : {};
    const mine = new Set();
    for (const n of gltf.nodes ?? []) {
      const x = n.extras;
      if (typeof x?.swap !== 'string') continue;
      nodes++;
      mine.add(`${x.swap}|${x.item ?? 0}`);
      if (!Array.isArray(x.anchor) || x.anchor.length !== 16 || !x.anchor.every(Number.isFinite)) badAnchor++;
      const isKomp = KOMP_TYPES.has(x.cat);
      if (isKomp) kompPorts.add(`${f}|${x.swap}|${x.item ?? 0}`);
      if (x.stock === undefined) continue;
      if (!isKomp) fail(`[13] ${f.replace(/\.glb$/, '')} ${x.swap}: Serienteil an einem Knoten ohne Komponentenart (cat ${x.cat ?? '—'}): der Viewer setzt dort ein Kraftwerk o. ae. ein`);
      else { serieAnker.add(`${f}|${x.swap}|${x.item ?? 0}|${x.inst ?? 0}`); kompPortsSerie.add(`${f}|${x.swap}|${x.item ?? 0}`); }
      const okUrl = typeof x.stock === 'string' && /^\/hangar\/components\/[A-Za-z0-9_.-]+\.glb\?v=[0-9a-f]{6,}$/.test(x.stock) && existsSync(join(DIST, x.stock.replace(/\?.*$/, '')));
      if (!okUrl) serieFehlt.set(String(x.stock), [...(serieFehlt.get(String(x.stock)) ?? []), f.replace(/\.glb$/, '')]);
    }
    ports += mine.size;
    perShip.push(`${f.replace(/\.glb$/, '')} ${mine.size}`);
  }
  if (badAnchor) fail(`[13] ${badAnchor} Tauschteil-Knoten ohne gueltige anchor-Matrix: der Viewer setzt die Waffe dort nicht`);
  // Slot der Werkstatt -> Anker im Modell: Schluessel = Port ohne hardpoint_,
  // bei mehreren Items im Port mit .<i> (src/lib/hangar/layouts.ts)
  const ankerKeys = new Set();
  for (const p of kompPorts) {
    const [f, swap, item] = p.split('|');
    const base = `${f.replace(/\.glb$/, '')} ${swap.replace(/^hardpoint_/, '')}`;
    ankerKeys.add(`${base}.${item}`);
    if (item === '0') ankerKeys.add(base);
  }
  const shipsMitModell = new Set(perShip.map((x) => x.split(' ')[0]));
  let kompSlots = 0;
  const ohneAnker = [];
  for (const [id, slots] of Object.entries(ld.ships ?? {})) {
    if (!shipsMitModell.has(id)) continue;
    for (const [key, type] of slots) {
      if (!KOMP_TYPES.has(type)) continue;
      kompSlots++;
      if (!ankerKeys.has(`${id} ${key}`)) ohneAnker.push(`${id} ${key}`);
    }
  }
  const ohneAnkerNeu = ohneAnker.filter((k) => !OHNE_ANKER.has(k));
  const ohneAnkerZombie = [...OHNE_ANKER].filter((k) => !ohneAnker.includes(k));
  const serie = serieAnker.size;
  const ohneSerie = [...kompPorts].filter((p) => !kompPortsSerie.has(p)).map((p) => p.replace(/\.glb\|/, ' ').replace(/\|\d+$/, ''));
  say(`    Werkstatt-Modelle: ${models.length} (${guns} Bordwaffen, ${komp.length} Komponenten; ${bad.length} ohne Datei/Version, ${notGun.length} weder noch)   Tauschteile: ${ports} Ports in ${perShip.length} Schiffen, ${nodes} Knoten, Komponentenanker mit Serienteil ${serie}, Komponenten-Ports ohne ${ohneSerie.length}; Komponenten-Slots der Werkstatt ${kompSlots}, ohne Anker ${ohneAnker.length} (benannt ${OHNE_ANKER.size})`);
  say(`      ${perShip.join(', ')}`);
  sollIst(`Bordwaffen-Modelle >= ${TAUSCH.modelle}, Ports >= ${TAUSCH.ports}, Komponenten-Modelle >= ${KOMP.modelle}, Anker mit Serienteil >= ${KOMP.serie}, Komponenten-Ports ohne Serienteil <= ${KOMP.ohneSerie}, jedes Serienteil in dist/, Komponenten-Slots >= ${KOMP.slots}, jeder mit Anker ausser ${OHNE_ANKER.size} benannten`, `${guns}, ${ports}, ${komp.length}, ${serie}, ${ohneSerie.length}, ${serieFehlt.size} fehlen, ${kompSlots}, ${ohneAnkerNeu.length} ohne Anker unbenannt, ${ohneAnkerZombie.length} Ausnahmen ohne Anlass`);
  for (const [u, ships] of [...serieFehlt].slice(0, 10)) fail(`[13] Serienteil ${u} (${ships.length} Anker, z. B. ${ships[0]}) ohne ?v= oder nicht in dist/hangar/components: der leere Anker bleibt leer`);
  if (guns < TAUSCH.modelle) fail(`[13] nur ${guns} Waffenmodelle in der Werkstatt (Klinke ${TAUSCH.modelle}): fehlt src/data/hangar-assets.json weapons oder der Schluessel-Join in src/lib/hangar/layouts.ts?`);
  if (komp.length < KOMP.modelle) fail(`[13] nur ${komp.length} Komponentenmodelle in der Werkstatt (Klinke ${KOMP.modelle}): fehlt src/data/hangar-assets.json components oder COMPONENT_MODELS in src/lib/hangar/layouts.ts?`);
  if (serie < KOMP.serie) fail(`[13] nur ${serie} Komponentenanker mit Serienteil (Klinke ${KOMP.serie}): Schiffe ohne extras.stock gebaut (scripts/build-hangar-assets.mjs)?`);
  if (ohneSerie.length > KOMP.ohneSerie) fail(`[13] ${ohneSerie.length} Komponenten-Ports ohne Serienteil (Klinke ${KOMP.ohneSerie}: ${ohneSerie.slice(0, 6).join(', ')}${ohneSerie.length > 6 ? ', …' : ''}): der Anker bleibt leer. Fehlt das Komponentenmodell im Manifest, als die Schiffe gebaut wurden (Komponenten vor den Schiffen bauen)?`);
  for (const k of ohneAnkerNeu.slice(0, 10)) fail(`[13] Komponenten-Slot ${k}: die Werkstatt bietet ihn an, das Schiffsmodell hat dort keinen Anker (Tausch bleibt im 3D unsichtbar). Port im Bau verloren (markSwapParts)? Stimmt es, in OHNE_ANKER mit Anlass benennen`);
  if (ohneAnkerNeu.length > 10) fail(`[13] … und ${ohneAnkerNeu.length - 10} weitere Komponenten-Slots ohne Anker`);
  for (const k of ohneAnkerZombie) fail(`[13] Ausnahme OHNE_ANKER ${k} ohne Anlass: der Slot hat jetzt einen Anker oder es gibt ihn nicht mehr, Eintrag streichen`);
  if (kompSlots < KOMP.slots) fail(`[13] nur ${kompSlots} Komponenten-Slots der Werkstatt an Schiffen mit Modell (Klinke ${KOMP.slots}): fehlt dist/hangar-layouts.json ships, oder bietet die Werkstatt Komponenten nicht mehr an (src/lib/hangar/layouts.ts)?`);
  if (ports < TAUSCH.ports) fail(`[13] nur ${ports} Tausch-Ports mit Anker, Waffen und Komponenten (Klinke ${TAUSCH.ports}): Schiffe ohne markSwapParts gebaut, oder eine Wurzel ohne Netz ohne leeren Anker (markSwapParts, scripts/build-hangar-assets.mjs)?`);
  ist.tauschModelle = guns; ist.tauschPorts = ports; ist.kompModelle = komp.length; ist.kompSerie = serie;
}

say('\n[14] Lackierungen: Daten der Werkstatt und Palettenmaterialien der Schiffe mit Lack');
// Sperrklinken (Grundsatz 5), Startwerte aus dem ersten Datenlauf am
// 18.10.2026 (datamine:paints): 207 Schiffe, 2068 Lackierungen; von den zehn
// Schiffen mit Lack sind neun umfaerbbar (die 300i hat keine Serienpalette
// und keine Lackierungen). 27.10.2026 nach Hangar-Alle: 2103 Lackierungen,
// 203 von 231 Schiffen mit Lack umfaerbbar.
const LACK = { schiffe: messwert50(207, 206), lackierungen: 2103, umfaerbbar: 203 };
{
  const lf = join(DIST, 'hangar-layouts.json');
  const ld = existsSync(lf) ? JSON.parse(readFileSync(lf, 'utf8')) : {};
  const HEXC = /^#[0-9a-f]{6}$/;
  const entries = Object.entries(ld.paints ?? {});
  let rows = 0, pattern = 0;
  for (const [ship, p] of entries) {
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(ship)) fail(`[14] Lackierungen unter der Schiffskennung ${JSON.stringify(ship)}, die der Controller nie meldet`);
    if (!Array.isArray(p.base) || p.base.length !== 3 || !p.base.every((c) => HEXC.test(c))) fail(`[14] ${ship}: Serienpalette ${JSON.stringify(p.base)} ist nicht drei #rrggbb`);
    const ids = new Set();
    for (const r of p.list ?? []) {
      rows++;
      if (r[5] === 1) pattern++;
      // Glanz je Kanal (optional): [[#glanzfarbe, glaette 0..255] x3]
      const fin = (f) => Array.isArray(f) && f.length === 3 && f.every((x) => Array.isArray(x) && x.length === 2 && HEXC.test(x[0]) && Number.isInteger(x[1]) && x[1] >= 0 && x[1] <= 255);
      const ok = Array.isArray(r) && (r.length === 6 || (r.length === 7 && fin(r[6]))) && /^[a-z0-9][a-z0-9-]{0,63}$/.test(r[0]) && typeof r[1] === 'string' && r[1].trim()
        && r.slice(2, 5).every((c) => HEXC.test(c)) && (r[5] === 0 || r[5] === 1);
      if (!ok) fail(`[14] ${ship}: Lackierung ${JSON.stringify(r).slice(0, 120)} hat nicht die Form [kennung, name, #haupt, #zweit, #akzent, 0|1, glanz?]`);
      if (ids.has(r[0])) fail(`[14] ${ship}: Kennung ${r[0]} doppelt`);
      ids.add(r[0]);
    }
  }
  // Wie der Viewer (hullTint): Traegt der Bau extras.palette, zaehlt allein
  // dessen Kanal. Sonst Ton der Serienpalette, sRGB nach linear, Summe der
  // Abstaende < 3e-3; traegt das Modell Lackkanaele, nur mit passendem Kanal.
  const lin = (h) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const shipDir = join(DIST, 'hangar', 'ships');
  const tex = existsSync(shipDir) ? readdirSync(shipDir).filter((x) => x.endsWith('.glb')).map((x) => x.replace(/\.glb$/, '')) : [];
  const perShip = [];
  let recolor = 0;
  for (const ship of tex) {
    const p = ld.paints?.[ship];
    if (!p) { perShip.push(`${ship} ohne Lackierungen`); continue; }
    const buf = readFileSync(join(shipDir, `${ship}.glb`));
    const len = buf.readUInt32LE(12);
    const gltf = buf.toString('utf8', 16, 20) === 'JSON' ? JSON.parse(buf.toString('utf8', 20, 20 + len)) : {};
    const want = p.base.map(lin);
    const hits = [0, 0, 0];
    const tagged = (gltf.materials ?? []).some((m) => m.extras?.palette_tint != null);
    const pal = (gltf.materials ?? []).some((m) => m.extras?.palette);
    for (const m of gltf.materials ?? []) {
      if (pal) { const ch = m.extras?.palette?.ch; if ([1, 2, 3].includes(ch)) hits[ch - 1]++; continue; }
      const f = m.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1];
      const pt = m.extras?.palette_tint;
      const i = want.findIndex((w, k) => (tagged ? pt === k + 1 : true) && Math.abs(w[0] - f[0]) + Math.abs(w[1] - f[1]) + Math.abs(w[2] - f[2]) < 3e-3);
      if (i >= 0) hits[i]++;
    }
    if (hits.some(Boolean)) recolor++;
    perShip.push(`${ship} ${hits.join('/')}`);
  }
  say(`    Schiffe mit Lackierungen: ${entries.length}   Lackierungen: ${rows} (${pattern} mit Muster)   umfaerbbar mit Lack: ${recolor} von ${tex.length}`);
  say(`      Palettenmaterialien Haupt/Zweit/Akzent: ${perShip.join(', ')}`);
  sollIst(`Schiffe >= ${LACK.schiffe}, Lackierungen >= ${LACK.lackierungen}, umfaerbbar >= ${LACK.umfaerbbar}`, `${entries.length}, ${rows}, ${recolor}`);
  if (entries.length < LACK.schiffe) fail(`[14] nur ${entries.length} Schiffe mit Lackierungen (Klinke ${LACK.schiffe}): fehlt src/data/ship-paints.json oder passt die Schiffskennung nicht?`);
  if (rows < LACK.lackierungen) fail(`[14] nur ${rows} Lackierungen (Klinke ${LACK.lackierungen})`);
  if (recolor < LACK.umfaerbbar) fail(`[14] nur ${recolor} Schiffe mit Lack, deren Palettenmaterialien die Serienpalette tragen (Klinke ${LACK.umfaerbbar}): die Lackierung faerbt am Modell nichts um`);
  ist.lackSchiffe = entries.length; ist.lackierungen = rows; ist.lackUmfaerbbar = recolor;
}

say('\n[15] Raketen der Werkstatt: Serienteil, Art, Groesse und Gruppe je Halterung');
// Sperrklinken (Grundsatz 5), Startwerte aus dem ersten Bau am 19.10.2026;
// leer seit 28.11.2026 (Eclipse 3x S9, Gladiator 4x S5).
const RAKETEN = { schiffe: messwert50(152, 150), slots: messwert50(464, 458), tauschbar: messwert50(458, 454), halterWahl: 210, leer: 2, werfer: 3 };
{
  const lf = join(DIST, 'hangar-layouts.json');
  const ld = existsSync(lf) ? JSON.parse(readFileSync(lf, 'utf8')) : {};
  // Ab Werk leere Halterungen (achtes Feld 1, Serienteil 0): das Spiel setzt
  // die Halterung, aber keine Munition. Die Ausnahme traegt ihren Anlass in
  // den Spieldaten: Halterung frei am Port, Loadout ohne Rakete dort. Kommt
  // im Loadout eine Rakete hinzu, ist das Zeichen ein Zombie und reisst.
  const srcOf = (f) => (existsSync(join(ROOT, f)) ? JSON.parse(readFileSync(join(ROOT, f), 'utf8')) : {});
  const rackSrc = srcOf('src/data/ship-missile-racks.json');
  const loSrc = srcOf('src/data/ship-loadouts.json').ships ?? {};
  let leer = 0;
  for (const [ship, rows] of Object.entries(ld.ships ?? {})) {
    for (const r of rows) {
      if (r.length > 8 || (r.length === 8 && r[7] !== 1)) fail(`[15] ${ship} ${r[0]}: achtes Feld ${JSON.stringify(r[7])}, erlaubt ist nur 1 (ab Werk leer)`);
      else if (r[7] === 1 && !['missile', 'torpedo', 'gmissile', 'bomb'].includes(r[1])) fail(`[15] ${ship} ${r[0]}: ${r[1]} als ab Werk leer markiert; leer gibt es nur an Raketenhalterungen`);
    }
  }
  const ORD = new Set(['missile', 'torpedo', 'gmissile', 'bomb']);
  const items = ld.items ?? {};
  // Kandidaten je Art und Groesse, wie candidates() im Client
  const pool = new Map();
  for (const it of Object.values(items)) if (ORD.has(it[2])) pool.set(`${it[2]}|${it[3]}`, (pool.get(`${it[2]}|${it[3]}`) ?? 0) + 1);
  let ships = 0, slots = 0, swappable = 0, rackPorts = 0;
  const byType = {};
  const racks = ld.racks ?? {};
  const usedRacks = new Set();
  for (const [ship, rows] of Object.entries(ld.ships ?? {})) {
    const mine = rows.filter((r) => ORD.has(r[1]));
    if (!mine.length) continue;
    ships++;
    for (const [key, type, size, stock, group, count, , empty] of mine) {
      slots++;
      byType[type] = (byType[type] ?? 0) + 1;
      const it = items[stock];
      if (empty === 1) {
        leer++;
        const port = `hardpoint_${key}`;
        const ports = Object.entries(rackSrc.ships?.[ship] ?? {}).filter(([k]) => k === port || k.startsWith(`${port}/`));
        const halter = ports.length === 1 ? rackSrc.racks?.[ports[0][1].rack] : null;
        const geladen = (loSrc[ship]?.[port] ?? []).filter((x) => x.cat === 'missile');
        if (stock !== 0) fail(`[15] ${ship} ${key}: ab Werk leer und zugleich Serienteil ${JSON.stringify(stock)}`);
        else if (geladen.length) fail(`[15] ${ship} ${key}: als ab Werk leer markiert, aber src/data/ship-loadouts.json traegt dort ${geladen.map((x) => `${x.count}x ${x.name}`).join(', ')}: das Serienteil gehoert in den Slot (Zeichen leer ist ein Zombie, src/lib/hangar/layouts.ts)`);
        else if (!halter || ports[0][1].locked) fail(`[15] ${ship} ${key}: als ab Werk leer markiert, aber src/data/ship-missile-racks.json hat dort ${ports.length > 1 ? `${ports.length} Halterungen (Port und Traeger)` : ports.length ? 'eine gesperrte oder unbekannte Halterung' : 'keine Halterung'}`);
        else if (halter.n !== count || halter.ms !== size) fail(`[15] ${ship} ${key}: leerer Slot ${count}x S${size}, die Halterung ${ports[0][1].rack} hat ${halter.n}x S${halter.ms}`);
        if (!pool.get(`${type}|${size}`)) fail(`[15] ${ship} ${key}: leere Halterung ${type} S${size}, aber keine passende Munition im Katalog: der Slot bietet nichts an`);
      } else if (!it) fail(`[15] ${ship} ${key}: Serienteil ${JSON.stringify(stock)} fehlt im Katalog der Werkstatt`);
      else if (it[2] !== type || it[3] !== size) fail(`[15] ${ship} ${key}: Serienteil ${stock} ist ${it[2]} S${it[3]}, der Slot ${type} S${size}`);
      if (group !== (type === 'bomb' ? 'bomb' : 'missile')) fail(`[15] ${ship} ${key}: Gruppe ${group} passt nicht zur Art ${type}`);
      if (!Number.isInteger(count) || count < 1) fail(`[15] ${ship} ${key}: Stueckzahl ${count}`);
      if ((pool.get(`${type}|${size}`) ?? 0) > 1) swappable++;
      const choice = mine.find((r) => r[0] === key)?.[6];
      if (!choice) continue;
      rackPorts++;
      if (!Array.isArray(choice) || choice.length < 2 || new Set(choice).size !== choice.length) fail(`[15] ${ship} ${key}: Halterungen ${JSON.stringify(choice)} sind keine Wahl aus mindestens zwei verschiedenen`);
      for (const rk of choice) {
        usedRacks.add(rk);
        const r = racks[rk];
        const form = Array.isArray(r) && r.length === 8 && typeof r[0] === 'string' && !!r[0].trim()
          && (r[1] === 0 || (typeof r[1] === 'string' && !!r[1].trim())) && Number.isInteger(r[2]) && r[2] >= 1
          && Number.isInteger(r[3]) && r[3] >= 1 && Number.isInteger(r[4]) && r[4] >= 1 && ORD.has(r[5])
          && (r[6] === 0 || (typeof r[6] === 'string' && !!r[6].trim())) && (r[7] === 0 || (Number.isFinite(r[7]) && r[7] > 0));
        if (!form) { fail(`[15] ${ship} ${key}: Halterung ${rk} fehlt in racks oder hat nicht die Form [name, nameDe|0, groesse, plaetze, raketengroesse, art, hersteller|0, preis|0]`); continue; }
        if (!pool.get(`${r[5]}|${r[4]}`)) fail(`[15] ${ship} ${key}: in Halterung ${rk} (${r[5]} S${r[4]}) passt keine Rakete des Katalogs`);
      }
      const st = racks[choice[0]];
      if (st && (st[5] !== type || st[4] !== size || st[3] !== count)) fail(`[15] ${ship} ${key}: Serienhalterung ${choice[0]} traegt ${st[3]}x ${st[5]} S${st[4]}, der Slot ${count}x ${type} S${size}`);
    }
  }
  // Raketenwerfer (Rocket Pods, seit 28.11.2026): eigene Art rocket, damit ein
  // Werfer nur gegen Werfer tauscht. Serienteil im Katalog als rocket derselben
  // Groesse (damit passt mindestens dieser Werfer), Gruppe wie eine Bordwaffe
  // (Pilot oder Turm). Klinke: Slots (Mustang Delta 2, Vanguard Harbinger 1).
  let werfer = 0;
  const werferPool = new Map();
  for (const it of Object.values(items)) if (it[2] === 'rocket') werferPool.set(it[3], (werferPool.get(it[3]) ?? 0) + 1);
  for (const [ship, rows] of Object.entries(ld.ships ?? {})) {
    for (const [key, type, size, stock, group, count] of rows) {
      if (type !== 'rocket') continue;
      werfer++;
      const it = items[stock];
      if (!it) fail(`[15] ${ship} ${key}: Raketenwerfer ohne Serienteil im Katalog der Werkstatt (${JSON.stringify(stock)})`);
      else if (it[2] !== 'rocket' || it[3] !== size) fail(`[15] ${ship} ${key}: Serienteil ${stock} ist ${it[2]} S${it[3]}, der Slot Raketenwerfer S${size}`);
      if (!['pilot', 'manned', 'remote'].includes(group)) fail(`[15] ${ship} ${key}: Raketenwerfer in der Gruppe ${group}, erwartet Pilot oder Turm`);
      if (!Number.isInteger(count) || count < 1) fail(`[15] ${ship} ${key}: Stueckzahl ${count}`);
    }
  }
  for (const [ship, rows] of Object.entries(ld.ships ?? {})) for (const r of rows) if (r[1] === 'gun' && items[r[3]]?.[2] === 'rocket') fail(`[15] ${ship} ${r[0]}: Bordwaffen-Slot mit einem Raketenwerfer als Serienteil: ein Werfer tauschte dort gegen Kanonen`);
  say(`    Raketenwerfer: ${werfer} Slots, im Katalog ${[...werferPool].sort((a, b) => a[0] - b[0]).map(([g, n]) => `S${g} ${n}`).join(', ') || 'keiner'}`);
  sollIst(`Raketenwerfer-Slots >= ${RAKETEN.werfer}`, `${werfer}`);
  if (werfer < RAKETEN.werfer) fail(`[15] nur ${werfer} Raketenwerfer-Slots (Klinke ${RAKETEN.werfer}): fehlt 'Vehiclegear / Weapons / Rockets' in CATEGORY oder der Zweig rocket in typeOf (src/lib/hangar/layouts.ts)? Hat ein Datenlauf Werfer aus dem Stock-Loadout genommen, die Klinke per Commit mit der Ursache senken`);
  ist.werfer = werfer;
  const idle = Object.keys(racks).filter((k) => !usedRacks.has(k));
  if (idle.length) fail(`[15] ${idle.length} Halterungen in racks, die kein Slot anbietet: ${idle.slice(0, 5).join(', ')}`);
  say(`    Schiffe mit Raketenslots: ${ships}   Slots: ${slots} (${Object.entries(byType).map(([k, v]) => `${k} ${v}`).join(', ')})   mit Alternative: ${swappable}   mit Wahl der Halterung: ${rackPorts} (${Object.keys(racks).length} Halterungen)   ab Werk leer: ${leer}`);
  sollIst(`Schiffe >= ${RAKETEN.schiffe}, Slots >= ${RAKETEN.slots}, mit Alternative >= ${RAKETEN.tauschbar}, mit Halterwahl >= ${RAKETEN.halterWahl}, ab Werk leer >= ${RAKETEN.leer}`, `${ships}, ${slots}, ${swappable}, ${rackPorts}, ${leer}`);
  if (leer < RAKETEN.leer) fail(`[15] nur ${leer} ab Werk leere Halterungen (Klinke ${RAKETEN.leer}): legt src/lib/hangar/layouts.ts die leeren Halterungen aus src/data/ship-missile-racks.json nicht mehr als Slot an? Traegt das Loadout nach einem Datenlauf dort Munition, ist die Halterung nicht mehr leer: dann die Klinke per Commit mit dieser Ursache senken.`);
  if (ships < RAKETEN.schiffe) fail(`[15] nur ${ships} Schiffe mit Raketenslots (Klinke ${RAKETEN.schiffe}): bricht der Join Rakete -> Katalog in src/lib/hangar/layouts.ts (itemType, typeOf)?`);
  if (slots < RAKETEN.slots) fail(`[15] nur ${slots} Raketenslots (Klinke ${RAKETEN.slots})`);
  if (swappable < RAKETEN.tauschbar) fail(`[15] nur ${swappable} Raketenslots mit einer Alternative zum Serienteil (Klinke ${RAKETEN.tauschbar}): fehlen Raketen oder Torpedos im Katalog?`);
  if (rackPorts < RAKETEN.halterWahl) fail(`[15] nur ${rackPorts} Raketenslots mit Wahl der Halterung (Klinke ${RAKETEN.halterWahl}): fehlt src/data/ship-missile-racks.json, oder passt die Serienhalterung nicht mehr zum Loadout (rackChoice in src/lib/hangar/layouts.ts)?`);
  ist.raketenSchiffe = ships; ist.raketenSlots = slots; ist.raketenTauschbar = swappable; ist.halterWahl = rackPorts; ist.raketenLeer = leer;
}

// Sperrklinke (Grundsatz 5), Startwert 20.10.2026: Klaenge des Hangars in
// SND_FILES (Plattform 3, Tor 2); am 21.10.2026 von 12 auf 6, die sechs
// Dampfklaenge sind raus (Krisz: „dampf sound ist super crappy“), dann von
// 6 auf 5, der Warnton ist raus (Krisz: „mach diesen alarm sound aus“)
const KLINKE_TON = 5;
// Anschlag der Torklaenge neben dem Ende der Bahn, Anteil der Bahn: Darüber
// liefe das Tor ein gutes Stück still, oder der Klang finge vor ihm an
const TOR_TAKT_LUFT = 0.25;
say('\n[16] Bildlook, Ausgabe und Ton: Einhaengepunkte in three.js, Naht zu Controller und Seite');
// Der Viewer haengt sich mit zwei Textstellen in three.js ein (Bildlook in
// die Tonabbildung, Rauschen hinter die sRGB-Umrechnung). Beide liest das Tor
// aus dem ausgelieferten Viewer selbst, keine Liste hier: nach einem Update
// von three.js fiele die Halle sonst still auf ACES zurueck, und nur ein
// Auge, das den alten Look kennt, saehe es.
{
  const vendor = (...p) => { const f = join(DIST, 'vendor', 'three', ...p); return existsSync(f) ? readFileSync(f, 'utf8') : ''; };
  const times = (text, needle) => (needle && text ? text.split(needle).length - 1 : 0);
  const anchors = [
    ['Bildlook', /const LOOK_HOOK = '([^']+)'/, 'three.module.min.js', vendor('three.module.min.js'), 'LOOK_GLSL an den neuen tonemapping_pars_fragment anpassen'],
    ['Ausgaberauschen', /OETF = '([^']+)'/, 'addons/shaders/OutputShader.js', vendor('addons', 'shaders', 'OutputShader.js'), 'die Zeile nach sRGBTransferOETF im OutputShader neu suchen'],
  ];
  for (const [name, re, file, text, fix] of anchors) {
    const needle = re.exec(viewer)?.[1] ?? null;
    const n = times(text, needle);
    sollIst(`${name}: Einhaengepunkt genau einmal in ${file}`, needle ? String(n) : 'der Viewer nennt keinen');
    if (!needle) fail(`[16] dist/assets/hangar-viewer.js nennt den Einhaengepunkt fuer ${name} nicht mehr — der Leser ist kaputt oder der Code ist umgezogen`);
    else if (n !== 1) fail(`[16] ${name}: der Einhaengepunkt steht ${n}-mal in dist/vendor/three/${file} statt einmal; three.js geaendert? ${fix}`);
    else ist.haken = (ist.haken ?? 0) + 1;
  }
  // Die Werte des Looks: von Hand gestimmt, also endliche Zahlen in der Form,
  // die LOOK_GLSL einsetzt (ein NaN baut und zeichnet schwarz).
  let look = null;
  try { look = JSON.parse(/\/\* hall-look \*\/ (\{[^}]*\}) \/\* \/hall-look \*\//.exec(viewer)?.[1] ?? 'null'); } catch { look = null; }
  const num = (x) => typeof x === 'number' && Number.isFinite(x);
  const shape = { exposure: 1, slope: 3, offset: 3, power: 3, sat: 1, curve: 1, shadow: 3, high: 3, balance: 1 };
  const badLook = look ? Object.entries(shape).filter(([k, n]) => !(n === 1 ? num(look[k]) && (look[k] > 0 || k === 'curve') : Array.isArray(look[k]) && look[k].length === n && look[k].every(num))).map(([k]) => k) : null;
  sollIst(`Lookwerte: ${Object.keys(shape).join(', ')}`, badLook === null ? 'nicht lesbar' : badLook.length ? `falsch: ${badLook.join(', ')}` : 'ja');
  if (badLook === null) fail('[16] dist/assets/hangar-viewer.js: der Block /* hall-look */ … /* /hall-look */ fehlt oder ist kein JSON');
  else if (badLook.length) fail(`[16] Lookwerte ${badLook.join(', ')} fehlen oder sind keine endlichen Zahlen in der Form von LOOK_GLSL`);
  // Ton: Viewer liefert Schalter und Abfrage, der Controller gibt die
  // gespeicherte Wahl an initHangar, beide Seiten tragen den Schalter.
  // Ohne Zeilenkommentare: der Kommentar über setSound nennt „sound():“ und
  // hielt die Prüfung grün, auch als das echte sound: fehlte.
  const apiCode = api.replace(/\/\/[^\n]*/g, '');
  const apiS = ['setSound', 'sound'].filter((n) => !new RegExp(`\\b${n}\\s*[(:]`).test(apiCode));
  sollIst('Viewer liefert setSound, sound', apiS.length ? `fehlt ${apiS.join(', ')}` : 'ja');
  for (const n of apiS) fail(`[16] dist/assets/hangar-viewer.js liefert ${n} nicht mehr: der Ton-Schalter bleibt verborgen`);
  const call = /initHangar\([^{]*\{([^}]*)\}/.exec(ctrl)?.[1] ?? '';
  sollIst('Controller gibt sound an initHangar', /\bsound:/.test(call) ? 'ja' : 'nein');
  if (!/\bsound:/.test(call)) fail('[16] dist/assets/hangar-overview.js gibt sound nicht mehr an initHangar: wer den Ton ausgeschaltet hat, hoert ihn beim naechsten Besuch wieder');
  for (const page of PAGES) {
    const btn = /<button\b[^>]*\bid="hgx-snd"[^>]*>/.exec(page.html)?.[0] ?? null;
    const ok = btn && /\bdata-on="[^"]+"/.test(btn) && /\bdata-off="[^"]+"/.test(btn) && /\bhidden\b/.test(btn) && page.html.includes('id="hgx-snd-now"');
    say(`    ${page.file}: Ton-Schalter ${btn ? (ok ? 'mit data-on, data-off, hidden und Anzeige' : 'unvollstaendig') : 'fehlt'}${ok ? '' : '   GERISSEN'}`);
    if (ok) ist.tonSeiten = (ist.tonSeiten ?? 0) + 1;
    if (!ok) fail(`[16] ${page.file}: Ton-Schalter #hgx-snd ${btn ? 'ohne data-on, data-off, hidden oder #hgx-snd-now' : 'fehlt'} (HangarPage.astro)`);
  }
  // Die Klänge selbst (seit 20.10.2026 abends Aufnahmen statt Synthese,
  // scripts/build-hangar-sound.mjs): Jeder Name in SND_FILES des Viewers
  // liegt als MP3 in dem Ordner, den die Seite mitgibt (hall.lift.sound),
  // und die Version dort ist der Inhalt dieser Dateien. Fehlt eine, bleibt
  // ihr Anlass still, und niemand merkt es, der den Ton nicht anhat; passt
  // die Version nicht, hört ein Besucher ein Jahr lang die alte Fassung.
  const sndNames = (() => { try { return JSON.parse((/const SND_FILES = (\[[^\]]*\]);/.exec(viewer)?.[1] ?? 'null').replace(/'/g, '"')); } catch { return null; } })();
  sollIst(`Klaenge: SND_FILES im Viewer, mindestens ${KLINKE_TON} Dateien`, sndNames ? String(sndNames.length) : 'nicht lesbar');
  if (!sndNames) fail('[16] dist/assets/hangar-viewer.js: const SND_FILES = [...] fehlt oder ist nicht lesbar — der Leser ist kaputt oder der Code ist umgezogen');
  else if (sndNames.length < KLINKE_TON) fail(`[16] der Viewer nennt ${sndNames.length} Klaenge, die Klinke ist ${KLINKE_TON}: KLINKE_TON nur per Commit mit Ursache senken`);
  // Tor und Klang im selben Takt (seit 21.10.2026): Die Torklaenge sind auf
  // eine Bahn geschnitten, der Viewer legt ihren Anschlag (SND_HIT) auf das
  // Ende der Bahn. Ist die Bahn viel laenger als der Schnitt, laeuft das Tor
  // erst still; ist sie viel kuerzer, faengt der Klang vor ihm an. So war
  // es vom 20. auf den 21.10., nur andersherum: Tor im Takt der ganzen
  // Aufnahme, 15 s je Bahn, und Krisz fand den Wechsel viel zu langsam.
  const gateMs = (() => { try { return JSON.parse(/\/\* hall-gate \*\/([\s\S]*?)\/\* \/hall-gate \*\//.exec(viewer)?.[1] ?? 'null')?.ms ?? null; } catch { return null; } })();
  const hits = (() => { try { return JSON.parse((/const SND_HIT = (\{[^}]*\});/.exec(viewer)?.[1] ?? 'null').replace(/'/g, '"')); } catch { return null; } })();
  const torHits = ['tor-auf', 'tor-zu'].map((n) => [n, hits?.[n]]);
  sollIst(`Torklaenge: Anschlag (SND_HIT) hoechstens ${TOR_TAKT_LUFT * 100} % der Bahn neben ihrem Ende (HALL_GATE.ms)`, gateMs && hits ? `Bahn ${gateMs} ms, Anschlag ${torHits.map(([n, h]) => `${n} ${h} s`).join(', ')}` : 'nicht lesbar');
  if (!hits) fail('[16] dist/assets/hangar-viewer.js: const SND_HIT = {...} fehlt oder ist nicht lesbar — der Leser ist kaputt oder der Code ist umgezogen');
  else if (!(gateMs > 0)) fail('[16] dist/assets/hangar-viewer.js: HALL_GATE.ms im Block /* hall-gate */ fehlt — der Leser ist kaputt oder der Code ist umgezogen');
  else for (const [n, h] of torHits) {
    if (!(h > 0)) fail(`[16] SND_HIT im Viewer nennt ${n} nicht: der Torklang saesse nirgends`);
    else if (Math.abs(h * 1000 - gateMs) > TOR_TAKT_LUFT * gateMs) fail(`[16] ${n} schlaegt ${h} s nach seinem Anfang an, eine Bahn des Tors dauert ${gateMs / 1000} s: ${h * 1000 < gateMs ? 'das Tor liefe erst still' : 'der Klang finge vor dem Tor an'}. Klaenge auf den Takt schneiden (scripts/build-hangar-sound.mjs) oder HALL_GATE.ms zurueck`);
  }
  for (const page of PAGES) {
    let snd = null;
    try { snd = JSON.parse(/<script type="application\/json" id="hg-stage">([\s\S]*?)<\/script>/.exec(page.html)?.[1] ?? 'null')?.opts?.hall?.lift?.sound ?? null; } catch { snd = null; }
    const dir = snd?.dir && /^\/[\w/-]+\/$/.test(snd.dir) ? join(DIST, ...snd.dir.split('/').filter(Boolean)) : null;
    const files = (sndNames ?? []).map((n) => join(dir ?? DIST, `${n}.mp3`));
    // MP3 ohne Kopf: Rahmensynchron 0xFFE am Anfang
    const bad = dir ? files.filter((f) => { if (!existsSync(f) || statSync(f).size < 2000) return true; const b = readFileSync(f); return !(b[0] === 0xff && (b[1] & 0xe0) === 0xe0); }) : files;
    // Version wie HangarApp.astro: über alle MP3 im Ordner, nach Namen
    // sortiert. Eine übrige Datei (in SND_FILES nicht mehr genannt) geht
    // mit hinein und ist nur Ballast: WARNUNG, kein FEHLER.
    const all = dir && existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.mp3')).sort() : [];
    const h = createHash('sha1');
    for (const f of all) h.update(readFileSync(join(dir, f)));
    const v = h.digest('hex').slice(0, 8), vOk = !!snd?.v && snd.v === v;
    const extra = all.filter((f) => !(sndNames ?? []).includes(f.slice(0, -4)));
    if (extra.length) say(`    WARNUNG: ${extra.join(', ')} in ${snd.dir} nennt der Viewer nicht (SND_FILES): wird mit ausgeliefert, aber nie gespielt`);
    sollIst(`${page.file}: Klaenge in ${snd?.dir ?? '?'}, je MP3 ab 2 KB, Version aus dem Inhalt`, !snd ? 'die Seite gibt keinen Ordner mit (hall.lift.sound)' : `${files.length - bad.length} von ${files.length} da, Version ${vOk ? 'passt' : `${snd.v} statt ${v}`}`);
    if (!snd) fail(`[16] ${page.file}: hall.lift.sound fehlt in #hg-stage (HangarApp.astro): der Ton-Schalter schaltet nichts ein`);
    else if (!dir) fail(`[16] ${page.file}: hall.lift.sound.dir "${snd.dir}" ist kein Ordnerpfad der Seite`);
    else {
      for (const f of bad) fail(`[16] ${f.slice(DIST.length + 1)} fehlt, ist kleiner als 2 KB oder kein MP3 ohne Kopf: dieser Klang bliebe still (scripts/build-hangar-sound.mjs)`);
      if (!vOk) fail(`[16] ${page.file}: Version der Klaenge ${snd.v} passt nicht zum Inhalt der Dateien (${v}, sha1 ueber alle MP3 im Ordner nach Namen sortiert wie HangarApp.astro)`);
      if (!bad.length && vOk) ist.tonDateien = files.length;
    }
  }
}

say('\n[17] Bildablage der Schiffe: jeder Verweis liegt in dist/, Name = Inhalt, kein Bild mehr eingebettet, Groessen');
// Seit 25.10.2026 tragen die Schiffs-GLBs ihre Bilder nicht mehr selbst,
// sondern verweisen auf /hangar/tex/<inhalt>.webp (scripts/lib/glb-texpool.mjs,
// .planning/notes/hangar-alle-schiffe.md): ein Bild, das viele Schiffe nutzen,
// liegt einmal da. Fehlt eine Datei, bleibt das Material ohne Karte, und das
// sieht nur, wer genau dieses Schiff waehlt. Klinke: Schiffe mit Bildablage
// (Start 10, waechst mit jedem Lauf des PCs). Deckel: zusammen BILDER.gesamtMB
// fuer GLB und Ablage (Repo und Auslieferungs-Image), je Datei BILDER.dateiMB
// (GitHub warnt ab 50 MB und lehnt ab 100 MB ab). Die begehbaren Innenräume
// (dist/hangar/interior, PC-Lauf Hangar-Innenleben) nutzen dieselbe Ablage
// und zählen mit. Deckel am 30.10.2026 von 1600 auf 2400 MB gehoben, Anlass:
// die Innenräume, nach 26 Schiffen 5,6 MB je Schiff samt Ablage, für rund
// 190 Schiffe mit Innenraum zusammen 2,0 bis 2,1 GB
// (.planning/notes/hangar-innenleben.md, Auftrag Teil A 4). Die Komponenten
// zum Tausch (dist/hangar/components, .planning/notes/hangar-komponenten/)
// legen ihre Bilder ebenso ab und zählen mit.
const BILDER = { schiffe: 231, gesamtMB: 2400, dateiMB: 50 };
{
  const shipDir = join(DIST, 'hangar', 'ships'), innerDir = join(DIST, 'hangar', 'interior'), compDir = join(DIST, 'hangar', 'components'), hallDir = join(DIST, 'hangar', 'hall'), texDir = join(DIST, 'hangar', 'tex');
  const NAME = /^\.\.\/tex\/([0-9a-f]{16})\.(webp|png|jpg|ktx2)$/;
  const glbs = existsSync(shipDir) ? readdirSync(shipDir).filter((x) => x.endsWith('.glb')).sort() : [];
  const inners = existsSync(innerDir) ? readdirSync(innerDir).filter((x) => x.endsWith('.glb')).sort() : [];
  const comps = existsSync(compDir) ? readdirSync(compDir).filter((x) => x.endsWith('.glb')).sort() : [];
  // Hallen (seit 27.11.2026 legen die Hallen fester Groesse ihre Bilder ebenso
  // ab, HALL_ABLAGE in scripts/lib/glb-texpool.mjs): ihre Verweise muessen da
  // sein und zaehlen als benutzt. Eingebettete Bilder einer Halle sind hier
  // kein FEHLER (Revel & York bleibt eingebettet); dass jede ausgelieferte
  // Halle fester Groesse ablegt, haelt verify:hangar-hallen [7].
  const halls = existsSync(hallDir) ? readdirSync(hallDir).filter((x) => x.endsWith('.glb')).sort() : [];
  const used = new Map();   // Datei -> Zahl der Dateien (Rumpf, Innenraum, Komponente, Halle je eins)
  let refs = 0, embedded = 0, pooledShips = 0, pooledHalls = 0, glbBytes = 0, innerBytes = 0, compBytes = 0, big = [];
  const missing = new Set(), foreign = [];
  for (const [dir, f] of [...glbs.map((f) => [shipDir, f]), ...inners.map((f) => [innerDir, `interior/${f}`]), ...comps.map((f) => [compDir, `components/${f}`]), ...halls.map((f) => [hallDir, `hall/${f}`])]) {
    const buf = readFileSync(join(dir, f.replace(/^(interior|components|hall)\//, '')));
    const hull = dir === shipDir, hall = dir === hallDir;
    if (hull) glbBytes += buf.length; else if (dir === innerDir) innerBytes += buf.length; else if (!hall) compBytes += buf.length;
    if (buf.length > BILDER.dateiMB * 1048576) big.push(`${f} ${(buf.length / 1048576).toFixed(1)} MB`);
    const len = buf.readUInt32LE(12);
    const gltf = buf.toString('utf8', 16, 20) === 'JSON' ? JSON.parse(buf.toString('utf8', 20, 20 + len)) : {};
    const mine = new Set();
    let emb = 0;
    for (const img of gltf.images ?? []) {
      if (img.bufferView !== undefined) { emb++; continue; }
      const m = NAME.exec(img.uri ?? '');
      if (!m) { foreign.push(`${f}: ${String(img.uri).slice(0, 60)}`); continue; }
      refs++;
      const file = img.uri.slice('../tex/'.length);
      mine.add(file);
      if (!existsSync(join(texDir, file))) missing.add(`${f} -> ${file}`);
    }
    for (const x of mine) used.set(x, (used.get(x) ?? 0) + 1);
    if (hall) { if (mine.size && !emb) pooledHalls++; continue; }
    embedded += emb;
    if (emb) fail(`[17] ${f}: ${emb} Bilder noch eingebettet: node scripts/pool-hangar-textures.mjs (verlustfrei) oder neu bauen (scripts/build-hangar-assets.mjs legt sie selbst ab)`);
    if (hull && mine.size && !emb) pooledShips++;
  }
  const files = existsSync(texDir) ? readdirSync(texDir) : [];
  let poolBytes = 0;
  const wrongName = [], orphans = [];
  for (const f of files) {
    const b = readFileSync(join(texDir, f));
    poolBytes += b.length;
    if (b.length > BILDER.dateiMB * 1048576) big.push(`tex/${f} ${(b.length / 1048576).toFixed(1)} MB`);
    if (createHash('sha256').update(b).digest('hex').slice(0, 16) !== f.replace(/\.\w+$/, '')) wrongName.push(f);
    if (!used.has(f)) orphans.push(f);
  }
  const shared = [...used.values()].filter((n) => n > 1).length;
  const totalMB = (glbBytes + innerBytes + compBytes + poolBytes) / 1048576;
  say(`    Schiffe: ${glbs.length} (mit Bildablage ${pooledShips})   Innenräume: ${inners.length}   Komponenten: ${comps.length}   Hallen: ${halls.length} (mit Bildablage ${pooledHalls})   Bildverweise: ${refs} auf ${used.size} Dateien (${shared} in mehr als einer Datei)   eingebettet: ${embedded}`);
  say(`    GLB ${(glbBytes / 1048576).toFixed(1)} MB + Innenräume ${(innerBytes / 1048576).toFixed(1)} MB + Komponenten ${(compBytes / 1048576).toFixed(1)} MB + Ablage ${files.length} Dateien ${(poolBytes / 1048576).toFixed(1)} MB = ${totalMB.toFixed(1)} MB`);
  if (orphans.length) say(`    WARNUNG: ${orphans.length} Bilder in dist/hangar/tex nennt kein Schiff, kein Innenraum, keine Komponente und keine Halle (${orphans.slice(0, 3).join(', ')}${orphans.length > 3 ? ', …' : ''}): Ballast im Image, der Bau entfernt sie (prunePool)`);
  sollIst(`Schiffe mit Bildablage >= ${BILDER.schiffe}, jeder Verweis da und Name = sha256 des Inhalts, zusammen <= ${BILDER.gesamtMB} MB, je Datei <= ${BILDER.dateiMB} MB`, `${pooledShips}, ${missing.size} fehlen, ${wrongName.length} falsch benannt, ${totalMB.toFixed(1)} MB, ${big.length} zu gross`);
  for (const x of [...missing].slice(0, 10)) fail(`[17] ${x} fehlt in dist/hangar/tex: das Material bleibt ohne diese Karte (Ablage nicht mit eingecheckt oder vom Bau zu frueh entfernt?)`);
  for (const x of wrongName.slice(0, 10)) fail(`[17] dist/hangar/tex/${x}: Name ist nicht der Inhalt (sha256, 16 Zeichen); die URL ist ein Jahr im Cache, ein geaenderter Inhalt unter altem Namen erreicht niemanden`);
  for (const x of foreign.slice(0, 10)) fail(`[17] ${x}: Bild mit URI ausserhalb der Ablage (../tex/<inhalt>.<endung>)`);
  for (const x of big.slice(0, 10)) fail(`[17] ${x} ueber ${BILDER.dateiMB} MB: GitHub lehnt ab 100 MB ab; Karten verkleinern oder Schiff teilen`);
  if (totalMB > BILDER.gesamtMB) fail(`[17] Schiffe, Innenräume, Komponenten und Ablage zusammen ${totalMB.toFixed(1)} MB ueber dem Deckel von ${BILDER.gesamtMB} MB (Repo und Image): Karten grosser Schiffe kleiner oder Innenraum weg, Budget in .planning/notes/hangar-alle-schiffe.md`);
  if (pooledShips < BILDER.schiffe) fail(`[17] nur ${pooledShips} Schiffe mit Bildablage (Klinke ${BILDER.schiffe}): fehlt dist/hangar/tex oder ein Schiff traegt seine Bilder wieder selbst?`);
  ist.bildSchiffe = pooledShips; ist.bildDateien = files.length; ist.bildMB = Math.round(totalMB);
}

say('\n[18] Schiffe ohne Platzhaltermaterial: keine Flaeche, fuer die der Export kein Spielmaterial fand');
// Findet der Export zu einer Geometrie kein Material, setzt er ein namenloses
// Ersatzmaterial ein (Grundfarbe 0,8, Rauheit 0,5, keine Karte). Im Hangar
// ist das reines Weiss: Krisz, 27.10.2026, Cockpit der 325a: „was ist mit
// schiff interior?“ Ursache und Nachtrag: .planning/notes/hangar-innenraum.md.
// Gezaehlt werden Dreiecke ohne Material oder mit namenlosem Material. Seit
// dem Nachtrag (pc/hangar-innenraum, 390151 -> 56) gilt: kein Schiff traegt
// welche, ausser den benannten Luecken im Spiel selbst. Eine Ausnahme mit
// mehr Dreiecken ist FEHLER, eine ohne (Zombie) auch: dann ist sie zu
// streichen.
const PLATZHALTER_AUSNAHMEN = {
  'drak-caterpillar': { dreiecke: 22, anlass: 'Camera02: DRAK_Caterpillar_Exterior.mtl hat kein Untermaterial 54 (nur 53)' },
  'drak-caterpillar-pirate': { dreiecke: 22, anlass: 'Camera02: DRAK_Caterpillar_Exterior.mtl hat kein Untermaterial 54 (nur 53)' },
  'rsi-scorpius-antares': { dreiecke: 12, anlass: 'TempBox: rsi_scorpius_antares_missile_turret.cga nennt kein .mtl (Platzhalterbox)' },
};
{
  const shipDir = join(DIST, 'hangar', 'ships');
  const glbs = existsSync(shipDir) ? readdirSync(shipDir).filter((x) => x.endsWith('.glb')).sort() : [];
  const hit = [];
  let tris = 0;
  for (const f of glbs) {
    const buf = readFileSync(join(shipDir, f));
    if (buf.toString('utf8', 16, 20) !== 'JSON') { fail(`[18] ${f}: kein JSON-Block am Anfang, Schiff nicht geprueft`); continue; }
    const gltf = JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));
    let t = 0, all = 0;
    for (const me of gltf.meshes ?? []) for (const p of me.primitives ?? []) {
      const acc = gltf.accessors?.[p.indices ?? p.attributes?.POSITION];
      const n = (acc?.count ?? 0) / 3;
      all += n;
      const m = p.material == null ? null : gltf.materials?.[p.material];
      if (!m?.name) t += n;
    }
    if (t) { hit.push({ slug: f.replace(/\.glb$/, ''), t: Math.round(t), pct: (100 * t) / all }); tris += t; }
  }
  hit.sort((a, b) => b.t - a.t);
  const erlaubt = Object.values(PLATZHALTER_AUSNAHMEN).reduce((n, a) => n + a.dreiecke, 0);
  say(`    Schiffe geprueft: ${glbs.length}   mit Platzhalter: ${hit.length}   Dreiecke mit Platzhalter: ${Math.round(tris)}   benannte Ausnahmen: ${Object.keys(PLATZHALTER_AUSNAHMEN).length} (${erlaubt} Dreiecke)`);
  for (const h of hit.slice(0, 8)) say(`      ${h.slug.padEnd(40)} ${String(h.t).padStart(7)} Dreiecke (${h.pct.toFixed(1)} %)${PLATZHALTER_AUSNAHMEN[h.slug] ? `  Ausnahme: ${PLATZHALTER_AUSNAHMEN[h.slug].anlass}` : ''}`);
  sollIst(`kein Schiff mit Platzhalter ausser ${Object.keys(PLATZHALTER_AUSNAHMEN).length} benannten (je hoechstens ihre Zahl), alle ${BILDER.schiffe} Schiffe geprueft`, `${Math.round(tris)} Dreiecke in ${hit.length} von ${glbs.length}`);
  if (glbs.length < BILDER.schiffe) fail(`[18] nur ${glbs.length} Schiffe in dist/hangar/ships geprueft (Klinke ${BILDER.schiffe})`);
  const fremd = hit.filter((h) => !PLATZHALTER_AUSNAHMEN[h.slug]);
  if (fremd.length) {
    fail(`[18] ${fremd.length} Schiffe tragen das Platzhaltermaterial des Exports (${fremd.slice(0, 4).map((h) => `${h.slug} ${h.t}`).join(', ')}${fremd.length > 4 ? ', …' : ''} Dreiecke): im Hangar reinweiss. Materialnachtrag: node scripts/extract-hangar-sources.mjs ships-matfix --ships <slug>, dann neu bauen (.planning/notes/hangar-innenraum.md)`);
  }
  for (const [slug, a] of Object.entries(PLATZHALTER_AUSNAHMEN)) {
    const h = hit.find((x) => x.slug === slug);
    if (!glbs.includes(`${slug}.glb`)) fail(`[18] Ausnahme ${slug}: Schiff nicht mehr in dist/hangar/ships, Ausnahme streichen`);
    else if (!h) fail(`[18] Ausnahme ${slug} (${a.anlass}) ohne Anlass: das Schiff traegt keinen Platzhalter mehr, Ausnahme in PLATZHALTER_AUSNAHMEN streichen`);
    else if (h.t > a.dreiecke) fail(`[18] ${slug}: ${h.t} Dreiecke mit Platzhalter, die Ausnahme deckt ${a.dreiecke} (${a.anlass})`);
  }
  ist.platzhalter = Math.round(tris); ist.platzhalterSchiffe = hit.length;
}

say('\n[19] Schiffswahl: Bilder und Umrisse der Karten, Woerter und Stufen der Suche, Proben durch die ausgelieferte Suche');
// Sperrklinken (Grundsatz 5), Startwerte aus dem ersten Bau am 29.10.2026:
// alle 231 Hangar-Schiffe mit eigenem Bild, 6 Proben je Sprache.
const WAHL = { karten: messwert50(231, 227), proben: 12 };
{
  const ent = (v) => v.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  let mod = null;
  try { mod = await import(pathToFileURL(ctrlFile).href); } catch (e) { fail(`[19] dist/assets/hangar-overview.js laedt nicht als Modul (${e.message})`); }
  for (const fn of ['fold', 'parseQuery', 'findShip', 'dockSearch', 'figuresOf']) if (mod && typeof mod[fn] !== 'function') { fail(`[19] der Controller exportiert ${fn} nicht mehr`); mod = null; }
  // Proben je Sprache: Suchtext und was jeder Treffer erfuellen muss. Wer
  // die Suche bewusst aendert, aendert sie hier mit.
  const PROBEN = {
    en: [
      ['cutty', 1, (hits, best) => best.includes('drak-cutlass-black'), 'Spitzname: die Cutlass Black unter den besten'],
      ['mining solo', 2, (hits, best, s) => hits.every((id) => s(id).pur.includes('bergbau') && s(id).stat.crew === 1), 'jeder Treffer Bergbau mit Crew 1'],
      ['100 scu', 10, (hits, best, s) => hits.every((id) => s(id).stat.cargo >= 100), 'jeder Treffer ab 100 SCU'],
      ['under 2m', 10, (hits, best, s) => hits.every((id) => s(id).stat.price != null && s(id).stat.price <= 2e6), 'jeder Treffer bis 2 Mio. aUEC'],
      ['prospecter', 1, (hits, best) => best.includes('misc-prospector'), 'Tippfehler: die Prospector vorn'],
      ['heavy fighter', 3, (hits, best, s) => hits.every((id) => s(id).grp.includes('kampf:schwer') || s(id).name.includes('heavy')), 'jeder Treffer schwerer Jaeger'],
    ],
    de: [
      ['cutty', 1, (hits, best) => best.includes('drak-cutlass-black'), 'Spitzname: die Cutlass Black unter den besten'],
      ['bergbau solo', 2, (hits, best, s) => hits.every((id) => s(id).pur.includes('bergbau') && s(id).stat.crew === 1), 'jeder Treffer Bergbau mit Crew 1'],
      ['ab 100 scu', 10, (hits, best, s) => hits.every((id) => s(id).stat.cargo >= 100), 'jeder Treffer ab 100 SCU'],
      ['unter 2 mio', 10, (hits, best, s) => hits.every((id) => s(id).stat.price != null && s(id).stat.price <= 2e6), 'jeder Treffer bis 2 Mio. aUEC'],
      ['prospektor', 1, (hits, best) => best.includes('misc-prospector'), 'Tippfehler: die Prospector vorn'],
      ['schwerer jäger', 3, (hits, best, s) => hits.every((id) => s(id).grp.includes('kampf:schwer') || s(id).name.includes('schwerer')), 'jeder Treffer schwerer Jaeger'],
    ],
  };
  let eigen = 0, proben = 0;
  for (const page of PAGES) {
    const html = page.html;
    const { keys } = DOCK[page.lang];
    const lis = [...html.matchAll(/<li data-id="([^"]+)"([^>]*)>\s*<a class="hg-card"[^>]*>\s*(?:<img src="([^"]*)"[^>]*>|<i class="hg-noimg"><\/i>)\s*<span class="hg-card__n">([^<]*)<\/span>/g)];
    const attr = (a, k) => ent(new RegExp(`\\sdata-${k}="([^"]*)"`).exec(a)?.[1] ?? '');
    const opts = (f) => new Set([...html.matchAll(new RegExp(`class="hgx-opt" data-f="${f}" data-v="([^"]*)"`, 'g'))].map((m) => ent(m[1])));
    const purs = opts('pur'), sizes = opts('size');
    const grps = new Set([...html.matchAll(/class="hgx-sub" data-of="([^"]+)" data-grp="([^"]+)"/g)].map((m) => `${m[1]}:${m[2]}`));
    const total = dockIds(html).length;
    let mine = 0;
    const ohne = [], bild = [], wort = [], stufe = [], zwecklos = [];
    const pool = [];
    for (const [, id, a, src, nameRaw] of lis) {
      const m = /^\/hangar\/cards\/([^/?]+)\.webp\?v=([0-9a-f]{8})$/.exec(src ?? '');
      if (!m || m[1] !== id) ohne.push(id);
      else {
        mine++;
        const card = join(DIST, 'hangar', 'cards', `${id}.webp`), top = join(DIST, 'hangar', 'cards', 'top', `${id}.webp`);
        if (!existsSync(card) || !existsSync(top)) bild.push(`${id}: ${!existsSync(card) ? 'Bild' : 'Umriss'} fehlt in dist/hangar/cards`);
        else if (createHash('sha256').update(readFileSync(card)).update(readFileSync(top)).digest('hex').slice(0, 8) !== m[2]) bild.push(`${id}: v=${m[2]} ist nicht der Inhalt von Bild und Umriss (src/data/hangar-cards.json veraltet?)`);
        const fpv = attr(a, 'fp').split(' ').map(Number);
        if (fpv.length !== 2 || !fpv.every((x) => Number.isFinite(x) && x > 0)) bild.push(`${id}: data-fp „${attr(a, 'fp')}“ sind nicht zwei Masze in Metern`);
      }
      const q = attr(a, 'q');
      if (mod && mod.fold(q) !== q) wort.push(`${id}: data-q „${q.slice(0, 60)}“ aendert sich unter fold()`);
      if (!attr(a, 'p')) zwecklos.push(id);
      for (const p of attr(a, 'p').split(' ').filter(Boolean)) if (!purs.has(p)) stufe.push(`${id}: Zweck ${p} ist keine Stufe der Pille Wofuer`);
      for (const g of attr(a, 'g').split(' ').filter(Boolean)) if (!grps.has(g)) stufe.push(`${id}: Unterrolle ${g} hat keine Taste in #hgx-subs`);
      const sz = attr(a, 'sz');
      if (sz && !sizes.has(sz)) stufe.push(`${id}: Groesse ${sz} ist keine Stufe der Pille Groesse`);
      if (mod) pool.push(mod.findShip({ id, name: ent(nameRaw), mk: attr(a, 'mk'), q, p: attr(a, 'p'), g: attr(a, 'g'), sz }, mod.figuresOf(keys, attr(a, 'v'))));
    }
    if (page.lang === 'en') eigen = mine;
    say(`    ${page.file}: ${lis.length} von ${total} Karten gelesen, ${mine} mit eigenem Bild, ${lis.length - zwecklos.length} mit Zweck, Stufen: ${purs.size} Zwecke, ${grps.size} Unterrollen, ${sizes.size} Groessen`);
    if (lis.length !== total) fail(`[19] ${page.file}: ${total - lis.length} Karten ohne die Form li > a.hg-card > img + .hg-card__n — der Leser ist kaputt oder die Karte umgebaut`);
    if (ohne.length) say(`    WARNUNG: ${ohne.length} Karten zeigen das Bild des Wikis statt eines eigenen (${ohne.slice(0, 4).join(', ')}${ohne.length > 4 ? ', …' : ''}): node scripts/render-hangar-cards.mjs --only <id> (Schiene C)`);
    for (const b of bild.slice(0, 6)) fail(`[19] ${page.file}: ${b}`);
    for (const w of wort.slice(0, 6)) fail(`[19] ${page.file}: ${w} (finder.ts tagsOf faltet anders als der Controller)`);
    for (const x of stufe.slice(0, 6)) fail(`[19] ${page.file}: ${x}`);
    if (zwecklos.length) fail(`[19] ${page.file}: ${zwecklos.length} Schiffe ohne Zweck (${zwecklos.slice(0, 6).join(', ')}): unter keiner Stufe der Pille Wofuer zu finden — shipFinder in src/lib/hangar/finder.ts (Familien, Laufbahn, Boden)`);
    if (!purs.size || !sizes.size || !grps.size) fail(`[19] ${page.file}: Pillen oder Unterrollen fehlen (Wofuer ${purs.size}, Groesse ${sizes.size}, Unterrollen ${grps.size})`);
    // Proben durch die ausgelieferte Suche, mit dem Vokabular dieser Seite.
    let vocab = null;
    try { vocab = JSON.parse(/<script type="application\/json" id="hgx-vocab">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? 'null'); } catch { vocab = null; }
    if (!vocab) { fail(`[19] ${page.file}: #hgx-vocab fehlt oder ist kein JSON`); continue; }
    if (!mod) continue;
    const crew = Object.fromEntries(vocab.crew.map((c) => [c.k, c]));
    const byId = new Map(pool.map((x) => [x.id, x]));
    for (const [text, min, ok, what] of PROBEN[page.lang]) {
      const p = mod.parseQuery(text, vocab);
      const res = mod.dockSearch(pool, { hits: p.hits, words: p.words }, crew);
      const hits = [...res.keys()];
      const top = Math.max(...res.values());
      const best = hits.filter((id) => res.get(id) === top);
      const pass = hits.length >= min && ok(hits, best, (id) => byId.get(id));
      say(`      „${text}“ -> ${hits.length} Treffer, vorn ${best.slice(0, 3).join(', ') || '–'}${pass ? '' : '   <- FALSCH'}`);
      if (pass) proben++;
      else fail(`[19] ${page.file}: Probe „${text}“: ${hits.length} Treffer (mindestens ${min}), erwartet: ${what} — parseQuery/dockSearch im Controller oder vocab() in finder.ts`);
    }
  }
  sollIst(`Karten mit eigenem Bild >= ${WAHL.karten}, Proben >= ${WAHL.proben}, kein Bild-, Wort- oder Stufenfehler`, `${eigen} Karten, ${proben} Proben`);
  if (eigen < WAHL.karten) fail(`[19] nur ${eigen} Karten mit eigenem Bild (Klinke ${WAHL.karten}): src/data/hangar-cards.json oder public/hangar/cards fehlen?`);
  if (proben < WAHL.proben && !findings.some((f) => f.startsWith('[19]'))) fail(`[19] nur ${proben} Proben bestanden (Klinke ${WAHL.proben})`);
  ist.wahlKarten = eigen; ist.wahlProben = proben;
}

say('\n[20] Begehbare Innenräume: Datei, Lampen und Einstiegspunkte je Schiff, im Modellraum des Rumpfs, Naht zu Controller und Seite');
// Seit 29.10.2026 (Krisz 20:49: „ja ich will auch in die innenräume“) gibt
// die Szene je Werkslack-Datei einen Innenraum mit (opts.interior, HangarApp
// .astro), den der Viewer beim Einsteigen lädt und neben das Modell des
// Rumpfs hängt, ohne eigene Verschiebung. Stimmt sein Modellraum nicht,
// steht der Innenraum neben dem Schiff; fehlt die Datei oder ihre Liste
// /hangar-innen/<id>.json, scheitert das Einsteigen, und das sieht nur, wer
// genau dieses Schiff betritt. Hüllquader aus dem JSON-Teil der GLB (Knoten
// und Eckwerte der Positionen): jeder Hüllquader des Innenraums im Hüllquader
// des Rumpfs mit INNEN.rand Spielraum. Klinke: Innenräume auf der Seite.
const INNEN = { min: messwert50(217, 214), randM: 0.5 };
{
  const glbJson = (file) => {
    const buf = readFileSync(file);
    return buf.toString('utf8', 16, 20) === 'JSON' ? JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12))) : null;
  };
  // Hüllquader einer Szene: je Knoten mit Netz die acht Ecken der Eckwerte
  // seiner Positionen, mit der Weltmatrix des Knotens (TRS oder matrix)
  const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
  const trs = (n) => {
    if (n.matrix) return n.matrix;
    const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0, 2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
  };
  const bounds = (j) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    const walk = (i, P) => {
      const n = j.nodes[i], M = mul(P, trs(n));
      for (const p of n.mesh !== undefined ? j.meshes[n.mesh].primitives : []) {
        const a = j.accessors[p.attributes.POSITION];
        if (!a?.min || !a?.max) continue;
        for (let c = 0; c < 8; c++) {
          const v = [c & 1 ? a.max[0] : a.min[0], c & 2 ? a.max[1] : a.min[1], c & 4 ? a.max[2] : a.min[2]];
          for (let k = 0; k < 3; k++) { const w = M[k] * v[0] + M[4 + k] * v[1] + M[8 + k] * v[2] + M[12 + k]; lo[k] = Math.min(lo[k], w); hi[k] = Math.max(hi[k], w); }
        }
      }
      for (const c of n.children ?? []) walk(c, M);
    };
    for (const i of j.scenes?.[j.scene ?? 0]?.nodes ?? []) walk(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    return { lo, hi };
  };
  const pathOf = (u) => String(u ?? '').split('?')[0];
  let innen = 0, imRumpf = 0, mitPunkten = 0, lampen = 0;
  const seen = new Set();
  for (const page of PAGES) {
    let cfg = null;
    try { cfg = JSON.parse(/<script type="application\/json" id="hg-stage">([\s\S]*?)<\/script>/.exec(page.html)?.[1] ?? 'null'); } catch { cfg = null; }
    const map = cfg?.opts?.interior;
    if (!map || typeof map !== 'object') { fail(`[20] ${page.file}: opts.interior fehlt in #hg-stage (HangarApp.astro): kein Schiff bietet Einsteigen an`); continue; }
    if (!/id="hgx-walk"/.test(page.html)) fail(`[20] ${page.file}: Knopf #hgx-walk fehlt (HangarPage.astro): Einsteigen ist nicht zu erreichen`);
    const tex = new Set(Object.values(cfg.models ?? {}).map((e) => pathOf(e?.[1])).filter(Boolean));
    const n = Object.keys(map).length;
    if (page.lang === 'de') innen = n;
    for (const [hull, e] of Object.entries(map)) {
      const id = hull.replace(/^\/hangar\/ships\//, '').replace(/\.glb$/, '');
      if (!tex.has(hull)) fail(`[20] ${page.file}: Innenraum zu ${hull}, aber kein Schiff zeigt diese Werkslack-Datei (models): der Viewer findet ihn nie`);
      const glb = join(DIST, pathOf(e?.url)), meta = join(DIST, pathOf(e?.meta));
      if (!e?.url || !existsSync(glb)) { fail(`[20] ${page.file}: ${id}: Innenraum ${pathOf(e?.url) || '(ohne url)'} fehlt in dist/: Einsteigen scheitert`); continue; }
      if (!e?.meta || !existsSync(meta)) { fail(`[20] ${page.file}: ${id}: Liste ${pathOf(e?.meta) || '(ohne meta)'} fehlt in dist/ (src/pages/hangar-innen/[id].json.ts)`); continue; }
      const v = /[?&]v=([^&]+)/.exec(e.url)?.[1], mv = /[?&]v=([^&]+)/.exec(e.meta)?.[1];
      if (v !== mv) fail(`[20] ${page.file}: ${id}: Version der Liste (${mv}) nicht die des Innenraums (${v}): der Jahres-Cache hielte alte Lampen und Punkte`);
      if (seen.has(id)) continue;
      seen.add(id);
      let m = null;
      try { m = JSON.parse(readFileSync(meta, 'utf8')); } catch { m = null; }
      if (!m || !Array.isArray(m.lights) || !Array.isArray(m.spots)) { fail(`[20] ${id}: ${pathOf(e.meta)} ist keine Liste { lights, spots }`); continue; }
      const badP = [...m.lights, ...m.spots].filter((x) => !Array.isArray(x?.p) || x.p.length !== 3 || !x.p.every(Number.isFinite)).length;
      if (badP) fail(`[20] ${id}: ${badP} Lampen oder Punkte ohne Lage [x, y, z]`);
      if (m.spots.length) mitPunkten++;
      else say(`    WARNUNG: ${id}: keine Einstiegspunkte, der Viewer steigt in der Mitte des Innenraums ein`);
      lampen += m.lights.length;
      const hullFile = join(DIST, hull);
      if (!existsSync(hullFile)) { fail(`[20] ${id}: Rumpf ${hull} fehlt in dist/`); continue; }
      const a = bounds(glbJson(glb)), h = bounds(glbJson(hullFile));
      const over = Math.max(0, ...[0, 1, 2].flatMap((k) => [h.lo[k] - INNEN.randM - a.lo[k], a.hi[k] - h.hi[k] - INNEN.randM]));
      if (over > 0) fail(`[20] ${id}: Innenraum ragt ${over.toFixed(2)} m über den Hüllquader des Rumpfs: Modellraum stimmt nicht (Wurzel wie beim Rumpf, scripts/build-hangar-assets.mjs --kind interior)`);
      else imRumpf++;
    }
  }
  sollIst(`Innenräume auf der Seite >= ${INNEN.min}, je Datei und Liste in dist/, Version gleich, Hüllquader im Rumpf (Rand ${INNEN.randM} m), Knopf da`, `${innen} Innenräume, ${imRumpf} im Rumpf, ${mitPunkten} mit Einstiegspunkten, ${lampen} Lampen`);
  if (innen < INNEN.min) fail(`[20] nur ${innen} Innenräume auf /de/hangar.html (Klinke ${INNEN.min}): opts.interior in HangarApp.astro oder interior im Manifest leer?`);
  ist.innen = innen; ist.innenLampen = lampen;
}

say('\n[21] Stationen (Phase 22, H1): Leiste je Seite, Hologramm-Modul mit Version, Viewer-Naht, ?station= hin und zurueck, ?pane=ship lesbar');
// Sperrklinken (Grundsatz 5), Startwerte aus dem ersten Bau am 10.11.2026:
// zwei Stationen (Uebersicht, Loadout; Kampf kommt mit H2), 14 Proben der
// Adresse je Seite. Woerter der Werkstatt: 47 mit der Tafel „Ausruestung“,
// 116 seit dem Datenblatt des Bauteils (11.11.2026), 118 mit seinem Weg in
// der flachen Werkstatt (sheet.open, sheet.back).
const STATIONEN = { stationen: 2, proben: 28, woerter: 118, stellungen: 36, fenster: 14943, titel: 5155 };
// Keine Klinke, ein Sichturteil (WINDOWS #156): wie stark sich die Tafeln zur
// Kamera drehen, ist am 11.11.2026 gerendert verglichen und so abgenommen.
// Die Stellungen unten rechnen gegen den Wert des Moduls; ohne diese Zahl
// bestuenden sie auch mit 0.3. Wer FACE_RISE aendert, rendert neu, sieht hin
// und zieht sie im selben Commit nach.
const KANTE_ANGESEHEN = 0.065;
{
  let mod = null;
  try { mod = await import(pathToFileURL(ctrlFile).href); } catch (e) { fail(`[21] dist/assets/hangar-overview.js laedt nicht als Modul (${e.message})`); }
  for (const fn of ['parseState', 'serializeState', 'shipClass', 'rankIn']) if (mod && typeof mod[fn] !== 'function') { fail(`[21] der Controller exportiert ${fn} nicht mehr`); mod = null; }
  const list = Array.isArray(mod?.STATIONS) ? mod.STATIONS : [];
  const vor = mod?.STATION_DEFAULT;
  if (mod && (!list.length || !list.includes(vor))) fail(`[21] STATIONS (${list.join(', ') || '—'}) nennt die Vorgabe STATION_DEFAULT (${vor}) nicht`);
  // Viewer-Naht und Modul
  const VNAHT = ['station', 'canStation', 'onStation'];
  // als Schluessel des Rueckgabeobjekts (station, / canStation: / onStation(),
  // ohne Zeilenkommentare: die nennen die Namen auch (wie [16])
  const apiOhneK = api.replace(/\/\/[^\n]*/g, '');
  const vfehlt = VNAHT.filter((n) => !new RegExp(`(?:^|[\\s,{])${n}\\s*(?:[(:,]|$)`, 'm').test(apiOhneK));
  if (vfehlt.length) fail(`[21] dist/assets/hangar-viewer.js liefert ${vfehlt.join(', ')} nicht: die Seite bleibt bei der Tafel, die Halle zeigt nie eine Station`);
  const holoFile = join(DIST, 'assets', 'hangar-holo3d.js');
  const holoSrc = existsSync(holoFile) ? readFileSync(holoFile) : null;
  if (!holoSrc) fail('[21] dist/assets/hangar-holo3d.js fehlt: Stationen in der Halle laden nicht');
  else if (!/export function holoLayer\(/.test(holoSrc.toString('utf8'))) fail('[21] dist/assets/hangar-holo3d.js exportiert holoLayer nicht mehr (Naht zum Viewer, station())');
  // Tafeln liegen im Bild immer über Halle, Deko und Schiff (Krisz 10.11.2026
  // zur Ironclad-Tafel, die eine Kante durchstieß: „das soll nicht passieren“)
  let ueber = '—';
  if (holoSrc) {
    const hs = holoSrc.toString('utf8');
    const an = /P\.mesh = new THREE\.Mesh\([^\n]*depthTest: false/.test(hs), zurueck = /P\.mesh\.material\.depthTest\s*=/.test(hs);
    if (!an) fail('[21] dist/assets/hangar-holo3d.js: das Material der Tafel (P.mesh) zeichnet nicht ohne Tiefentest: Wände, Decke oder Rumpf schneiden sie an');
    else if (zurueck) fail('[21] dist/assets/hangar-holo3d.js setzt P.mesh.material.depthTest nachträglich: die Tafel kann wieder angeschnitten werden');
    else ueber = 'ohne Tiefentest';
  }
  // Tafeln am Boden schauen zur Kamera (Krisz 11.11.2026: „die sollen
  // richtung kamera schauen“). Nachgerechnet am ausgelieferten Modul, mit
  // eigener Geometrie statt seiner Winkel: was das Auge sieht, ist, welche
  // Kante der Tafel naeher an der Kamera steht und um wie viel.
  let schaut = '—', stellungen = 0, fensterIst = '—', fensterLagen = 0, titelIst = '—', titelLagen = 0;
  if (holoSrc) {
    let hm = null;
    try { hm = await import(pathToFileURL(holoFile).href); } catch (e) { fail(`[21] dist/assets/hangar-holo3d.js laedt nicht als Modul (${e.message})`); }
    if (hm && (typeof hm.panelYaw !== 'function' || typeof hm.panelSpread !== 'function' || !(hm.FACE_RISE > 0))) {
      fail('[21] dist/assets/hangar-holo3d.js exportiert panelYaw, panelSpread oder FACE_RISE nicht mehr: wohin die Tafeln schauen, prueft dann nichts');
    } else if (hm) {
      if (Math.abs(hm.FACE_RISE - KANTE_ANGESEHEN) > 1e-9) fail(`[21] dist/assets/hangar-holo3d.js: FACE_RISE ist ${hm.FACE_RISE}, angesehen und abgenommen sind ${KANTE_ANGESEHEN} (WINDOWS #156): erst rendern und hinsehen, dann die Zahl im Tor nachziehen`);
      const NEIG = 0.22, WEIT = 14, EPS = 1e-4, c = { x: 3, y: 5, z: -7 };
      // Linsen: halbe Tafelbreite im Bild je Bildweite (reach) und wie weit die
      // Tafel neben der Blickachse steht. Startansicht eines Jaegers, weiter
      // Blick eines grossen Schiffs (64 Grad), und eine kleine Tafel, die sich
      // ganz zuwenden darf.
      const LINSEN = [['Jäger', 0.162, 0.55], ['großes Schiff', 0.264, 0.88], ['kleine Tafel', 0.02, 0.5]];
      const falsch = [];
      for (const [linse, reach, seitlich] of LINSEN) for (const kurs of [0, 1.1, 2.6, -2]) {
        const fh = { x: Math.sin(kurs), z: -Math.cos(kurs) }, r = { x: -fh.z, z: fh.x };   // Blick und rechts im Grundriss
        const f = { x: fh.x * Math.cos(NEIG), y: -Math.sin(NEIG), z: fh.z * Math.cos(NEIG) };
        const tiefe = (q) => (q.x - c.x) * f.x + (q.y - c.y) * f.y + (q.z - c.z) * f.z;
        const quer = (q) => (q.x - c.x) * r.x + (q.z - c.z) * r.z;
        const bildX = (q) => quer(q) / tiefe(q);
        for (const seite of [-1, 0, 1]) {
          stellungen++;
          const at = { x: c.x + fh.x * WEIT + r.x * WEIT * seitlich * seite, y: 0, z: c.z + fh.z * WEIT + r.z * WEIT * seitlich * seite };
          const yaw = hm.panelYaw(f, c, at, reach), flach = Math.atan2(-f.x, -f.z);
          const wo = `${linse}, Blick ${kurs} rad, Tafel ${seite < 0 ? 'links' : seite > 0 ? 'rechts' : 'mittig'}`;
          if (!Number.isFinite(yaw)) { falsch.push(`${wo}: panelYaw liefert ${yaw}`); continue; }
          const dreh = Math.atan2(Math.sin(yaw - flach), Math.cos(yaw - flach));
          const u = { x: Math.cos(yaw), z: -Math.sin(yaw) };                 // Breite der Tafel
          const kante = (k) => ({ x: at.x + u.x * k, y: 0, z: at.z + u.z * k });
          // Breite im Bild gegen eine eigene Projektion: Steigung von bildX entlang der Tafel, gemessen an einer Tafel quer zum Blick
          const mass = ((bildX(kante(EPS)) - bildX(kante(-EPS))) / (2 * EPS)) * tiefe(at), spr = hm.panelSpread(f, c, at, yaw);
          if (!(Math.abs(spr - mass) < 1e-3)) { falsch.push(`${wo}: panelSpread ${Number(spr).toFixed(4)}, die Projektion ergibt ${mass.toFixed(4)}: die Tafel stünde breiter oder schmaler im Bild als gezeichnet`); continue; }
          if (seite === 0) {
            if (Math.abs(dreh) > 1e-9) falsch.push(`${wo}: um ${dreh.toFixed(3)} rad gedreht, obwohl sie vor der Kamera steht`);
            continue;
          }
          // so breit, wie place() sie stellt; aussen = weiter von der Blickachse
          const halb = (reach * tiefe(at)) / spr;
          const a = kante(halb), b = kante(-halb), aussen = Math.abs(quer(a)) > Math.abs(quer(b)) ? a : b, innen = aussen === a ? b : a;
          const hoeher = tiefe(innen) / tiefe(aussen) - 1;                    // um so viel steht die aeussere Kante im Bild hoeher
          const ganz = Math.atan2(c.x - at.x, c.z - at.z), bisGanz = Math.abs(Math.atan2(Math.sin(ganz - yaw), Math.cos(ganz - yaw)));
          if (!(hoeher > 0.01)) falsch.push(`${wo}: die äußere Kante steht im Bild ${(hoeher * 100).toFixed(1)} % höher als die innere, sie schaut nicht zur Kamera`);
          else if (hoeher > hm.FACE_RISE + 1e-6) falsch.push(`${wo}: die äußere Kante steht ${(hoeher * 100).toFixed(1)} % höher als die innere, mehr als FACE_RISE ${hm.FACE_RISE}: die Zeilen laufen zu schräg`);
          else if (hoeher < hm.FACE_RISE - 1e-6 && bisGanz > 1e-6) falsch.push(`${wo}: die äußere Kante steht nur ${(hoeher * 100).toFixed(1)} % höher, obwohl die Tafel der Kamera noch ${bisGanz.toFixed(3)} rad abgewandt ist und FACE_RISE ${hm.FACE_RISE} erlaubt`);
        }
      }
      for (const t of falsch) fail(`[21] Tafel am Boden, ${t}`);
      schaut = falsch.length ? `${falsch.length} von ${stellungen} Stellungen falsch` : `zur Kamera in ${stellungen} Stellungen (äußere Kante höchstens ${hm.FACE_RISE * 100} % höher)`;
    }
    // Auswahl als Fenster neben der Tafel „Ausruestung“ (Krisz 13.11.2026:
    // „nicht unten sondern extra kleines fenster an der seite“). Die Tafel
    // steht links am Rand, das Datenblatt rechts, das Fenster in der Ebene
    // der Tafel daneben, um PICK_K vergroessert. Nachgerechnet mit eigener
    // Geometrie statt seiner Formel: Luft zwischen Fenster und Datenblatt,
    // und wo das Fenster an der Tafel haengt.
    if (hm) {
      const src = holoSrc.toString('utf8');
      const zahl = (name) => Number(new RegExp(`\\b${name} = (\\d+)\\b`).exec(src)?.[1] ?? NaN);
      const bT = zahl('LO_W'), bF = zahl('PK_W'), bD = zahl('ITEM_W');
      const naht = [
        [/function drawPick\(/.test(src) && /makePanel\(drawPick\b/.test(src), 'zeichnet die Auswahl nicht mehr als eigenes Fenster (drawPick) oder stellt es nicht auf: die Auswahl stünde wieder unter ihrer Zeile oder gar nicht da'],
        [/ui\.split\b/.test(src) && /pickFits\(ctx\.W\(\)/.test(src), 'fragt nicht mehr am Bild, ob das Fenster Platz hat (ui.split, pickFits): im schmalen Bild stünde es über dem Datenblatt'],
        [/!pickClear\(/.test(src) && /splitOff = splitKey\(\)/.test(src) && /splitOff !== splitKey\(\) &&/.test(src), 'misst nicht mehr am Bild nach, ob das Fenster am Datenblatt anliegt (pickClear), oder merkt es sich nicht (splitOff): eine verrückte Tafel schöbe es ans Datenblatt, oder die Auswahl spränge zwischen beiden Fassungen'],
        [/ctx\.name\?\.\(\)/.test(src) && /pickBelow\(f\.t,/.test(src) && /splitOffRow !== rowKey\(/.test(src) && /name:\s*\(\)\s*=>\s*holo\.rect\(\)/.test(viewer) && /rect\(\)\s*\{\s*return box;?\s*\}/.test(viewer), 'erfährt nicht mehr, wo der Name des Schiffs steht (ctx.name, pickBelow; in dist/assets/hangar-viewer.js name: () => holo.rect() und rect()), oder merkt sich nicht, an welchem Slot das Fenster unter ihm keinen Platz hatte (splitOffRow): der Name läge im niedrigen Bild über dem Kopf des Fensters, oder die Auswahl spränge zwischen beiden Fassungen'],
        [/if \(!pickRoom\(L\.cssH, F\.cssH, K, min\)\) return noSplit\(L, F, true\);/.test(src), 'fragt in placeFly nicht mehr, ob das Fenster an der Tafel Platz hat (pickRoom), oder nur noch unter dem Namen des Schiffs: ein Fenster, das höher ist als die Tafel, hinge unten über sie hinaus'],
        [/if \(P\.fly\) P\.ui\.maxH = pickMaxH\(built\?\.left\.cssH \?\? 560, P\.kf \?\? PICK_K, P\.minTop \?\? 0\);/.test(src), 'bemisst die Höhe des Fensters nicht mehr an der Tafel (pickMaxH in redraw): an einer kurzen Tafel bekäme es mehr Zeilen, als in sie passen'],
      ].filter(([ok]) => !ok).map(([, text]) => text);
      for (const text of naht) fail(`[21] dist/assets/hangar-holo3d.js ${text}`);
      if (typeof hm.pickFits !== 'function' || typeof hm.pickTop !== 'function' || typeof hm.pickK !== 'function' || typeof hm.pickClear !== 'function' || typeof hm.pickBelow !== 'function' || typeof hm.pickRoom !== 'function' || typeof hm.pickMaxH !== 'function' || !(hm.PICK_MIN_H >= 192) || !(hm.PICK_K >= 1) || !(hm.PICK_GAP >= 0) || !(hm.PICK_NAME_AIR >= 8) || ![bT, bF, bD].every(Number.isFinite)) {
        fail('[21] dist/assets/hangar-holo3d.js exportiert pickFits, pickTop, pickK, pickClear, pickBelow, pickRoom, pickMaxH, PICK_MIN_H (wenigstens 192 px, drei Teile), PICK_K, PICK_GAP oder PICK_NAME_AIR (wenigstens 8 px) nicht mehr, oder die Breiten LO_W, PK_W, ITEM_W stehen dort nicht mehr als Zahl: wo das Fenster der Auswahl steht, prueft dann nichts');
      } else {
        const falsch = [], RAND = 18, breit = bF * hm.PICK_K;
        // waagrecht, je Bildbreite und verdecktem Rand (114 px = Seitenleiste)
        for (const [l, r] of [[0, 0], [114, 0], [114, 60]]) {
          let vorher = false;
          for (let W = 761; W <= 2600; W++) {
            fensterLagen++;
            const passt = hm.pickFits(W, l, r) === true;
            const frei = (W - r - RAND - bD) - (l + RAND + bT + hm.PICK_GAP + breit);   // Luft zwischen Fenster und Datenblatt
            const wo = `Bild ${W} px (Rand links ${l}, rechts ${r})`;
            if (passt && frei < 0) { falsch.push(`${wo}: das Fenster läge ${Math.ceil(-frei)} px über dem Datenblatt rechts`); break; }
            if (passt && frei < 40) { falsch.push(`${wo}: nur ${Math.floor(frei)} px Luft zwischen Fenster und Datenblatt, die geneigte Ecke des Datenblatts reicht weiter`); break; }
            if (!passt && vorher) { falsch.push(`${wo}: kein Fenster mehr, obwohl es bei ${W - 1} px passte`); break; }
            if (!passt && frei >= 80) { falsch.push(`${wo}: ${Math.floor(frei)} px Luft neben dem Fenster, und die Auswahl klappt trotzdem unter ihre Zeile`); break; }
            vorher = passt;
          }
        }
        if (hm.pickFits(1849, 114, 0) !== true) falsch.push('Bild 1849 px (Krisz’ Fenster): die Auswahl klappt unter ihre Zeile statt ins Fenster');
        // am Bild gemessen: frei ist das Fenster erst mit etwas Abstand zum Datenblatt
        for (const [a, b, soll] of [[800, 880, true], [874, 880, true], [877, 880, false], [880, 880, false], [940, 880, false]]) {
          fensterLagen++;
          if (hm.pickClear(a, b) !== soll) falsch.push(`Fenster bis ${a} px, Datenblatt ab ${b} px: gilt als ${soll ? 'anliegend' : 'frei'}`);
        }
        // Massstab: am Boden groesser, schwebend wie die Tafel
        const kBoden = hm.pickK(false), kSchwebt = hm.pickK(true);
        if (kBoden !== hm.PICK_K) falsch.push(`neben einer Tafel am Boden ist das Fenster im Maßstab ${kBoden} gezeichnet statt ${hm.PICK_K}: pickFits rechnet mit einer anderen Breite, als im Bild steht`);
        if (kSchwebt !== 1) falsch.push(`neben einer schwebenden Tafel ist das Fenster im Maßstab ${kSchwebt} gezeichnet: die Tafel steht dort flach im Bild, seine Schrift wäre ${Math.round((kSchwebt - 1) * 100)} % größer als ihre`);
        // senkrecht: Tafeln und Fenster verschiedener Hoehe, die offene Zeile von weit ueber bis weit unter dem rollenden Teil
        for (const K of [kBoden, kSchwebt]) for (const hT of [300, 420, 560, 700]) for (const hF of [150, 240, 338, 420]) {
          const y0 = 78, y1 = hT - 68, h = 42, hoch = hF * K;
          for (let y = y0 - 300; y <= y1 + 300; y += 7) {
            fensterLagen++;
            const top = hm.pickTop({ y, h, y0, y1 }, hT, hF, K), wo = `Tafel ${hT} px, Fenster ${hF} px im Maßstab ${K}, Zeile bei ${y} px`;
            if (!Number.isFinite(top)) { falsch.push(`${wo}: pickTop liefert ${top}`); break; }
            if (top < -1e-6) { falsch.push(`${wo}: das Fenster ragt ${Math.ceil(-top)} px über die Oberkante der Tafel`); break; }
            if (hoch <= hT && top + hoch > hT + 1e-6) { falsch.push(`${wo}: das Fenster hängt ${Math.ceil(top + hoch - hT)} px unter der Tafel`); break; }
            const sichtbar = y >= y0 && y + h <= y1, mitte = y + h / 2;
            if (sichtbar && top > y + 1e-6) { falsch.push(`${wo}: das Fenster beginnt ${Math.ceil(top - y)} px unter der offenen Zeile`); break; }
            if (sichtbar && hoch <= hT && !(mitte > top && mitte < top + hoch)) { falsch.push(`${wo}: die offene Zeile liegt nicht neben dem Fenster (${Math.round(top)} bis ${Math.round(top + hoch)} px)`); break; }
          }
        }
        const leer = hm.pickTop(null, 560, 338);
        if (!(leer >= 0) || leer + 338 * hm.PICK_K > 560) falsch.push(`ohne offene Zeile liefert pickTop ${leer}`);
        // unter dem Namen des Schiffs: nie ueber min, sonst wie ohne ihn; und nie unter die Tafel, solange es darunter passt
        for (const K of [kBoden, kSchwebt]) for (const hT of [420, 560, 700]) for (const hF of [150, 240, 338]) for (const min of [8, 48, 120, 200]) {
          const y0 = 78, y1 = hT - 68, h = 42, hoch = hF * K;
          for (let y = y0 - 100; y <= y1 + 100; y += 13) {
            fensterLagen++;
            const at = { y, h, y0, y1 }, top = hm.pickTop(at, hT, hF, K, min), ohne = hm.pickTop(at, hT, hF, K), wo = `Tafel ${hT} px, Fenster ${hF} px im Maßstab ${K}, Zeile bei ${y} px, Name bis ${min} px unter der Oberkante`;
            if (!Number.isFinite(top)) { falsch.push(`${wo}: pickTop liefert ${top}`); break; }
            if (top < min - 1e-6) { falsch.push(`${wo}: das Fenster beginnt ${Math.ceil(min - top)} px über der Grenze, der Name läge darüber`); break; }
            if (ohne >= min && Math.abs(top - ohne) > 1e-6) { falsch.push(`${wo}: der Name ist nicht im Weg, und das Fenster steht trotzdem bei ${Math.round(top)} statt ${Math.round(ohne)} px`); break; }
            if (min + hoch <= hT && top + hoch > hT + 1e-6) { falsch.push(`${wo}: das Fenster hängt ${Math.ceil(top + hoch - hT)} px unter der Tafel`); break; }
          }
        }
        // wie weit unter die Oberkante: die kleinste Stufe von 8 px, mit der unter dem Namen PICK_NAME_AIR bleibt
        for (const s of [1, 0.93, 0.86, 1.05]) for (const oben of [40, 96.5, 180]) for (let nameB = oben - 120; nameB <= oben + 260; nameB += 3.5) {
          fensterLagen++;
          const m = hm.pickBelow(oben, s, nameB), wo = `Oberkante der Tafel bei ${oben} px, ${s} Bildpunkte je Pixel, Name bis ${nameB} px`;
          const luft = (v) => oben + v * s - nameB;   // im Bild zwischen Name und Fenster, wenn es v Pixel tiefer hängt
          if (!Number.isInteger(m) || m < 0 || m % 8) { falsch.push(`${wo}: pickBelow liefert ${m}, keine Stufe von 8 px`); break; }
          if (luft(m) < hm.PICK_NAME_AIR - 1e-6) { falsch.push(`${wo}: das Fenster beginnt nur ${Math.floor(luft(m))} px unter dem Namen (soll ${hm.PICK_NAME_AIR})`); break; }
          if (m > 0 && luft(m - 8) >= hm.PICK_NAME_AIR + 1e-6) { falsch.push(`${wo}: das Fenster hängt ${m} px tiefer, ${m - 8} px hätten gereicht`); break; }
        }
        if (hm.pickBelow(100, NaN, 150) !== hm.pickBelow(100, 1, 150) || hm.pickBelow(100, 0, 150) !== hm.pickBelow(100, 1, 150)) falsch.push('pickBelow rechnet mit einem unbrauchbaren Maßstab (0 oder keine Zahl) statt mit 1');
        // Platz an der Tafel: ein Fenster nur, wenn es unter min ganz in sie passt (mit und ohne Namen);
        // und wo pickRoom Platz meldet, haelt pickTop es auch an der untersten Zeile in der Tafel
        for (const K of [kBoden, kSchwebt]) for (const hT of [220, 300, 420, 560, 700]) for (const hF of [150, 230, 240, 338, 420]) for (const min of [0, 8, 48, 120, 200]) {
          fensterLagen++;
          const hoch = hF * K, soll = min + hoch <= hT, ist = hm.pickRoom(hT, hF, K, min), wo = `Tafel ${hT} px, Fenster ${hF} px im Maßstab ${K}, Name bis ${min} px unter der Oberkante`;
          if (ist !== soll) { falsch.push(soll ? `${wo}: das Fenster passt an die Tafel, und pickRoom meldet keinen Platz (die Auswahl klappte unter ihre Zeile)` : `${wo}: das Fenster hinge ${Math.ceil(min + hoch - hT)} px unter der Tafel, und pickRoom meldet Platz`); break; }
          if (!soll) continue;
          const top = hm.pickTop({ y: hT, h: 42, y0: 78, y1: hT - 68 }, hT, hF, K, min);
          if (top < min - 1e-6 || top + hoch > hT + 1e-6) { falsch.push(`${wo}: pickRoom meldet Platz, pickTop stellt das Fenster aber von ${Math.round(top)} bis ${Math.round(top + hoch)} px`); break; }
        }
        // Hoehe, die das Fenster zugestanden bekommt: nie mehr, als unter min in die Tafel passt (220 px = Tafel mit
        // einem Slot, 262 px = mit zweien); 8 px Luft, wo die Tafel reicht; sonst wenigstens PICK_MIN_H, soweit sie reicht
        for (const K of [kBoden, kSchwebt]) for (const hT of [220, 262, 300, 420, 560, 700]) for (const min of [0, 8, 48, 120, 200]) {
          fensterLagen++;
          const frei = hT - min, m = hm.pickMaxH(hT, K, min), wo = `Tafel ${hT} px, Maßstab ${K}, Name bis ${min} px unter der Oberkante`;
          if (!Number.isFinite(m)) { falsch.push(`${wo}: pickMaxH liefert ${m}`); break; }
          if (m * K > frei + 1e-6) { falsch.push(`${wo}: das Fenster bekommt ${Math.round(m)} px zugestanden, im Maßstab ${Math.ceil(m * K - frei)} px mehr, als in die Tafel passt: es hinge unten über sie hinaus`); break; }
          if ((frei - 8) / K >= hm.PICK_MIN_H && m * K > frei - 8 + 1e-6) { falsch.push(`${wo}: das Fenster bekommt ${Math.round(m)} px zugestanden, unter ihm bleiben keine 8 px Luft in der Tafel`); break; }
          if (m < Math.min(hm.PICK_MIN_H, frei / K) - 1e-6 || m < (frei - 8) / K - 1e-6) { falsch.push(`${wo}: das Fenster bekommt nur ${Math.round(m)} px zugestanden, obwohl die Tafel mehr hergibt: es zeigte weniger Teile als nötig`); break; }
        }
        if (hm.pickRoom(220, 230) !== false || hm.pickRoom(560, 338) !== true) falsch.push('pickRoom rechnet ohne Angabe nicht mit PICK_K und ohne Namen (Tafel 220 px, Fenster 230 px muss keinen Platz haben, Tafel 560 px, Fenster 338 px muss Platz haben)');
        for (const t of falsch) fail(`[21] Fenster der Auswahl, ${t}`);
        let ab = 761; while (ab <= 2600 && hm.pickFits(ab, 114, 0) !== true) ab++;
        fensterIst = falsch.length ? `${falsch.length} Lagen falsch` : `Naht ${naht.length ? 'mit Lücke' : 'ganz'}, neben der Tafel ab ${ab} px Bildbreite (mit Seitenleiste), darunter unter der Zeile; ${fensterLagen} Lagen nachgerechnet`;
      }
    }
    // Tafeln unter dem Titelblock der Seite (WINDOWS #184): Findet das
    // Hologramm des Namens keinen Platz, steht der Name samt Rolle, Groesse
    // und Knoepfen oben links, und die Ausruestung beginnt darunter. Auf
    // Krisz' PC lag sie am 21.11.2026 nach dem Drehen (Polaris, 890 Jump im
    // XL) ueber Name und Knoepfen, weil die Seite vom Block nur die
    // Knopfreihe an ihrem oberen Platz meldete. Nachgerechnet an roomTop
    // mit eigener Erwartung, dazu die Naht: die Seite meldet den Block nur
    // ohne Hologramm (titel), das Modul nimmt ihn fuer Hoehe, Schilder und
    // Fenster der Auswahl, das Hologramm selbst sieht ihn nicht.
    if (hm) {
      const src = holoSrc.toString('utf8'), falsch = [];
      const nameHolo = /safe\(s\) \{\s*for \(const k of \['l', 't', 'r'\]\)[^\n]*\n\s*if \(Array\.isArray\(s\?\.rects\)\) safe\.rects = s\.rects;\s*\}/.test(viewer) && !/\btitel\b/.test(viewer);
      const tnaht = [
        [/return \{ x, x0, x1, bottom, top: roomTop\(safe, x0, x1, H\) \};/.test(src), 'dist/assets/hangar-holo3d.js: roomOf nimmt die Oberkante nicht mehr aus roomTop: die Höhe der Tafel fragt den Titelblock nicht'],
        [/const nb = ctx\.name\?\.\(\) \?\? safe\.titel \?\? null;/.test(src), 'dist/assets/hangar-holo3d.js: das Fenster der Auswahl bleibt nicht mehr unter dem Namen im Titelblock (ctx.name ?? safe.titel in placeFly)'],
        [/\.\.\.\(safe\.titel \? \[safe\.titel\] : \[\]\)\]\.some\(/.test(src), 'dist/assets/hangar-holo3d.js: die Schilder an den Maßlinien (placeLabels) meiden den Titelblock nicht mehr'],
        [/const splitKey = \(\) => `[^`\n]*\$\{safe\.titel \? \[safe\.titel\.l, safe\.titel\.r, safe\.titel\.b\]\.map\(Math\.round\)\.join\(','\) : ''\}`;/.test(src), 'dist/assets/hangar-holo3d.js: splitKey fragt Lage und Unterkante des Titelblocks nicht mehr: hatte das Fenster unter ihm keinen Platz, bliebe die Auswahl unter ihrer Zeile, auch wenn er geht oder sich verschiebt (CodeRabbit zu #396)'],
        [/const canSplit = \(P\) => \(splitFresh\(\), /.test(src) && /const noSplit = \(L, F, row\) => \{\s*splitFresh\(\);/.test(src) && /if \(k !== splitAt\) \{ splitAt = k; splitOff = splitOffRow = ''; \}/.test(src), 'dist/assets/hangar-holo3d.js: alte Sperren des Fensters verfallen nicht mehr, wenn sich der Schlüssel ändert (splitFresh in canSplit und noSplit): kehrt derselbe Titelblock zurück, lebte eine alte Sperre wieder auf (CodeRabbit zu #396)'],
        [/const titel = t && main\.dataset\.holo !== 'on' && t\.height > 2 \? t : null;/.test(ctrl) && /titel: titel \? px\(titel\) : null,/.test(ctrl), 'dist/assets/hangar-overview.js: die Seite meldet den sichtbaren Titelblock nicht mehr an setSafe (titel), oder auch dann, wenn das Hologramm steht'],
        [nameHolo, 'dist/assets/hangar-viewer.js: das Hologramm des Namens nimmt aus setSafe mehr als l, t, r und rects (titel): neben dem ganzen Block fände es nie Platz, und der Block wiche nie'],
      ].filter(([ok]) => !ok).map(([, text]) => text);
      for (const text of tnaht) fail(`[21] Tafel unter dem Titelblock, ${text}`);
      if (typeof hm.roomTop !== 'function' || !(hm.TITEL_AIR >= 8)) {
        fail('[21] dist/assets/hangar-holo3d.js exportiert roomTop oder TITEL_AIR (wenigstens 8 px) nicht mehr: ob die Tafel unter dem Titelblock beginnt, prueft dann nichts');
      } else {
        const A = hm.TITEL_AIR;
        // Bild 1920 x 793 (Krisz' Fenster ohne Kopfzeile), Kopfzeile bis 14 px,
        // Knopfreihe des Titels oben links (92..236, 30..70)
        for (const H of [560, 793, 1200]) for (const st of [0, 14]) for (const knopf of [null, { l: 92, t: 30, r: 236, b: 70 }]) {
          const sf0 = { t: st, rects: knopf ? [knopf, { l: 60, t: H - 60, r: 300, b: H - 20 }] : [] };
          for (let x0 = 0; x0 <= 1700; x0 += 50) for (const breite of [300, 420]) {
            const x1 = x0 + breite;
            const ohne = hm.roomTop(sf0, x0, x1, H);
            const soll0 = Math.max(st, knopf && knopf.r > x0 && knopf.l < x1 ? knopf.b + A : -Infinity);
            titelLagen++;
            if (ohne !== soll0) { falsch.push(`Bild ${H} px, Streifen ${x0} bis ${x1} px ohne Titelblock: Oberkante ${ohne} statt ${soll0} px`); break; }
            if (hm.roomTop({ ...sf0, titel: null }, x0, x1, H) !== ohne) { falsch.push(`Bild ${H} px, Streifen ${x0} bis ${x1} px: titel null verschiebt die Oberkante`); break; }
            if (hm.roomTop({ ...sf0, titel: { l: 30, t: 20, r: 500, b: NaN } }, x0, x1, H) !== ohne) { falsch.push(`Bild ${H} px, Streifen ${x0} bis ${x1} px: ein Titelblock ohne Unterkante verschiebt die Oberkante`); break; }
            for (const tb of [120, 228, 300, H * 0.6]) {
              titelLagen++;
              const T = { l: 30, t: 20, r: 500, b: tb }, mit = hm.roomTop({ ...sf0, titel: T }, x0, x1, H), trifft = T.r > x0 && T.l < x1;
              const soll = trifft ? Math.max(soll0, tb + A) : soll0;
              if (mit !== soll) { falsch.push(`Bild ${H} px, Streifen ${x0} bis ${x1} px, Titelblock bis ${tb} px: Oberkante ${mit} statt ${soll} px${trifft && mit < tb ? ', die Tafel läge über dem Namen' : ''}`); break; }
            }
          }
        }
        // Hoehe der Liste (loBodyH): in kurzen Bildern so kurz, wie unter dem
        // Block frei ist, bis hinab zu einer Gruppe mit einer Zeile (CodeRabbit
        // zu #396: mit wenigstens 150 px ragte sie dort wieder ueber den Namen)
        if (typeof hm.loBodyH !== 'function' || !(hm.LO_MIN_BODY >= 40 && hm.LO_MIN_BODY <= 120)) falsch.push('dist/assets/hangar-holo3d.js exportiert loBodyH oder LO_MIN_BODY (40 bis 120 px, eine Gruppe mit einer Zeile) nicht mehr');
        // Kurz im Grundzustand (Hangar-Politur 22.11.2026): höchstens LO_KURZ,
        // nie mehr als frei ist; „Alle zeigen“ gibt den ganzen Platz
        else if (!/const room = \(ui\.maxH \?\? 640\) - yBody - LO\.foot;\s*let H = yBody \+ loBodyH\(contentH, mehr && !ui\.full \? Math\.min\(room, LO_KURZ\) : room\) \+ LO\.foot;/.test(src)) falsch.push('dist/assets/hangar-holo3d.js: loLayout bemisst die Liste nicht mehr mit loBodyH am freien Platz (ui.maxH, kurz höchstens LO_KURZ)');
        else if (!(hm.LO_KURZ >= hm.LO_MIN_BODY && hm.LO_KURZ <= 400) || typeof hm.loKurz !== 'function' || hm.loKurz(hm.LO_KURZ) || !hm.loKurz(hm.LO_KURZ + 200)) falsch.push('dist/assets/hangar-holo3d.js exportiert LO_KURZ (zwischen einer Zeile und 400 px) oder loKurz nicht mehr, oder loKurz kürzt eine Liste, die schon passt');
        else for (const inhalt of [20, 68, 110, 300, 900]) for (let room = -60; room <= 700; room += 4) {
          titelLagen++;
          const b = hm.loBodyH(inhalt, room), wo = `Liste mit ${inhalt} px Inhalt, ${room} px frei`;
          if (!Number.isFinite(b) || b > inhalt + 1e-9) { falsch.push(`${wo}: ${b} px hoch, mehr als ihr Inhalt`); break; }
          if (b < Math.min(inhalt, hm.LO_MIN_BODY) - 1e-9) { falsch.push(`${wo}: nur ${b} px hoch, nicht einmal eine Zeile`); break; }
          if (room >= hm.LO_MIN_BODY && b > room + 1e-9) { falsch.push(`${wo}: ${b} px hoch, die Tafel ragte ${Math.ceil(b - room)} px über den Titelblock`); break; }
          if (room >= hm.LO_MIN_BODY && b < Math.min(inhalt, room) - 1e-9) { falsch.push(`${wo}: nur ${b} px hoch, obwohl ${Math.min(inhalt, room)} px Platz haben`); break; }
        }
        for (const t of falsch.slice(0, 5)) fail(`[21] Tafel unter dem Titelblock, ${t}`);
        titelIst = falsch.length ? `${falsch.length} Lagen falsch` : `Naht ${tnaht.length ? 'mit Lücke' : 'ganz'}, ${titelLagen} Lagen nachgerechnet`;
      }
    }
  }
  // Tafel „Ausruestung“ in der Halle: Werkstatt, Controller und Modul halten
  // dieselbe Naht (board hin, act zurueck)
  const wsFile = join(DIST, 'assets', 'hangar-layouts.js');
  const ohneK = (t) => t.replace(/\/\/[^\n]*/g, '');
  const ws = existsSync(wsFile) ? ohneK(readFileSync(wsFile, 'utf8')) : '';
  const wsAus = /return\s*\{([^{}]*)\};?\s*\}\s*$/.exec(ws)?.[1] ?? '';
  const nahtFehlt = [
    [/\bboard\b/.test(wsAus) && /\bact\b/.test(wsAus), 'dist/assets/hangar-layouts.js gibt board und act nicht mehr heraus'],
    [/workshop\?\.board\(\)/.test(ohneK(ctrl)) && /workshop\?\.act\(/.test(ohneK(ctrl)), 'dist/assets/hangar-overview.js reicht board und act der Werkstatt nicht mehr an die Halle'],
    [!!holoSrc && /function drawLoadout\(/.test(holoSrc.toString('utf8')) && /act: 'lo'/.test(holoSrc.toString('utf8')), 'dist/assets/hangar-holo3d.js zeichnet die Tafel nicht mehr (drawLoadout) oder meldet ihre Klicks nicht (act lo)'],
  ].filter(([ok]) => !ok).map(([, text]) => text);
  for (const text of nahtFehlt) fail(`[21] ${text}: die Tafel „Ausrüstung“ in der Halle bleibt leer oder stumm`);
  // Woerter der Werkstatt: jedes m('…') des Skripts steht in #hgl-msg
  const wsKeys = [...new Set([...ws.matchAll(/\bm\('([A-Za-z0-9_.]+)'/g)].map((m) => m[1]))];
  let woerterSeiten = 0;
  for (const page of PAGES) {
    const box = /id="hgl-msg"[^>]*>([\s\S]*?)<\/div>/.exec(page.html)?.[1] ?? '';
    const da = new Set([...box.matchAll(/<span[^>]*\bdata-m="([^"]+)"[^>]*>([^<]*)</g)].filter((m) => m[2].trim()).map((m) => m[1]));
    const ohne = wsKeys.filter((k) => !da.has(k));
    if (ohne.length) fail(`[21] ${page.file}: #hgl-msg fehlt ${ohne.length === 1 ? 'das Wort' : 'Wörter'} ${ohne.join(', ')}: die Werkstatt zeigt den rohen Schlüssel (LAYOUT_MSG in src/components/hangar/LayoutWorkshop.astro)`);
    else woerterSeiten++;
  }
  const holoV = holoSrc ? createHash('sha1').update(holoSrc).digest('hex').slice(0, 8) : '';
  let proben = 0, leisten = 0;
  for (const page of PAGES) {
    // Leiste: genau die Stationen des Controllers als Reiter, in seiner Folge, dazu „Als Tafel“
    const bar = /id="hgx-st"[\s\S]*?id="hgx-tafel"[^>]*>/.exec(page.html)?.[0] ?? '';
    const tabs = [...bar.matchAll(/data-station="([a-z]+)"/g)].map((m) => m[1]);
    if (!bar) fail(`[21] ${page.file}: keine Stationen-Leiste #hgx-st mit dem Knopf „Als Tafel“ (#hgx-tafel)`);
    else if (tabs.join() !== list.join()) fail(`[21] ${page.file}: Reiter der Leiste (${tabs.join(', ') || '—'}) sind nicht die Stationen des Controllers (${list.join(', ')})`);
    else leisten++;
    // Modul der Halle: versionierte URL, Version ist der Inhalt
    const cfgRaw = /<script type="application\/json" id="hg-stage">([\s\S]*?)<\/script>/.exec(page.html)?.[1];
    let mUrl = '';
    try { mUrl = JSON.parse(cfgRaw ?? '{}').opts?.holo?.module ?? ''; } catch { mUrl = ''; }
    const v = /^\/assets\/hangar-holo3d\.js\?v=([0-9a-f]{8})$/.exec(mUrl)?.[1];
    if (!v) fail(`[21] ${page.file}: opts.holo.module ist keine versionierte URL von /assets/hangar-holo3d.js (${mUrl || '—'})`);
    else if (holoV && v !== holoV) fail(`[21] ${page.file}: Version des Hologramm-Moduls ${v}, Inhalt ${holoV}: der Cache hielte den alten Stand`);
    // Adresse: jede Station hin und zurueck, die alte Form, „Als Tafel“, Teilen
    if (!mod) continue;
    const ids = dockIds(page.html);
    const def = /data-default-ship="([^"]+)"/.exec(page.html)?.[1] ?? ids[0];
    const ctx = { ids: new Set(ids), defaultShip: def, tabs: ['overview'], sorts: ['name'], purs: new Set(), grps: new Set(), sizes: [], crews: new Set(), cargos: new Set(), prices: new Set(), makers: new Set() };
    const rund = (q, scope = 'location') => mod.serializeState(mod.parseState(q, '', ctx), ctx, scope);
    const probe = (q, soll, scope) => {
      proben++;
      const ist = rund(q, scope);
      if (ist !== soll) fail(`[21] ${page.file}: ${q || '(leer)'}${scope ? ` (${scope})` : ''} ergibt ${ist || '(leer)'}, erwartet ${soll || '(leer)'}`);
    };
    for (const st of list) {
      probe(`?station=${st}`, st === vor ? '' : `?station=${st}`);
      probe(`?station=${st}&tafel=1`, st === vor ? '?tafel=1' : `?station=${st}&tafel=1`);
      probe(`?ship=${def}&station=${st}`, `?ship=${def}`, 'share');
    }
    probe('', '');
    probe('?station=nope', '');
    probe('?pane=ship', list.includes('uebersicht') ? '?station=uebersicht' : '');
    probe('?pane=layout', '');
    probe('?pane=ship&station=loadout', list.includes('loadout') && vor === 'loadout' ? '' : '?station=loadout');
    probe('?tafel=ja', '');
    probe('?tafel=1', '?tafel=1');
    probe(`?ship=${def}&station=uebersicht&tafel=1`, `?ship=${def}`, 'share');
  }
  sollIst(`Stationen >= ${STATIONEN.stationen}, Leiste mit genau ihnen auf beiden Seiten, Modul ${holoV || '—'} versioniert, Viewer liefert ${VNAHT.join(', ')}, Tafeln ohne Tiefentest und zur Kamera in >= ${STATIONEN.stellungen} Stellungen, Proben der Adresse >= ${STATIONEN.proben}`,
    `${list.length} Stationen (${list.join(', ') || '—'}, Vorgabe ${vor ?? '—'}), Leiste auf ${leisten} von ${PAGES.length} Seiten, Tafeln ${ueber}, ${schaut}, ${proben} Proben`);
  sollIst(`Tafel „Ausrüstung“: Naht Werkstatt, Controller, Modul ganz; Wörter der Werkstatt >= ${STATIONEN.woerter}, alle in #hgl-msg auf beiden Seiten`,
    `Naht ${nahtFehlt.length ? `mit ${nahtFehlt.length === 1 ? 'einer Lücke' : `${nahtFehlt.length} Lücken`}` : 'ganz'}, ${wsKeys.length} Wörter, vollständig auf ${woerterSeiten} von ${PAGES.length} Seiten`);
  if (wsKeys.length < STATIONEN.woerter) fail(`[21] nur ${wsKeys.length} Wörter im Skript der Werkstatt gefunden (Klinke ${STATIONEN.woerter}): heisst m() dort anders, prüft diese Stelle nichts mehr`);
  if (list.length < STATIONEN.stationen) fail(`[21] nur ${list.length} Stationen im Controller (Klinke ${STATIONEN.stationen})`);
  if (proben < STATIONEN.proben) fail(`[21] nur ${proben} Proben der Adresse (Klinke ${STATIONEN.proben}): der Controller laedt nicht oder STATIONS ist kuerzer geworden`);
  if (stellungen < STATIONEN.stellungen) fail(`[21] nur ${stellungen} Stellungen der Tafeln nachgerechnet (Klinke ${STATIONEN.stellungen}): das Modul laedt nicht oder exportiert die Rechnung nicht mehr`);
  sollIst(`Auswahl als Fenster neben der Tafel „Ausrüstung“: Naht ganz, nie über dem Datenblatt, an der offenen Zeile, innerhalb der Tafel; Lagen >= ${STATIONEN.fenster}`, fensterIst);
  if (fensterLagen < STATIONEN.fenster) fail(`[21] nur ${fensterLagen} Lagen des Fensters der Auswahl nachgerechnet (Klinke ${STATIONEN.fenster}): das Modul laedt nicht oder exportiert pickFits und pickTop nicht mehr`);
  sollIst(`Tafeln unter dem Titelblock, wenn der Name nicht als Hologramm steht: Naht Seite, Modul, Viewer ganz; Lagen >= ${STATIONEN.titel}`, titelIst);
  if (titelLagen < STATIONEN.titel) fail(`[21] nur ${titelLagen} Lagen der Tafel unter dem Titelblock nachgerechnet (Klinke ${STATIONEN.titel}): das Modul laedt nicht oder exportiert roomTop nicht mehr`);
  ist.stationen = list.length; ist.stationenProben = proben; ist.werkstattWoerter = wsKeys.length;
}

say('\n[22] Datenblatt des Bauteils in der Halle: Naht Werkstatt, Controller, Modul, Viewer; Rang-Rechnung am ausgelieferten Skript; Wege mit Zielen in dist/');
// Sperrklinken (Grundsatz 5). Erster Bau am 11.11.2026: 499 Bauteile, 340
// mit Laden, 388 mit Rezept, 499 mit Item-Seite. Laeden und Rezepte kommen
// aus Fremddaten und duerfen nach einem Datenlauf schwanken (Grundsatz 3),
// darum liegen ihre Klinken mit Abstand darunter: sie fangen, dass layouts.ts
// die Felder nicht mehr schreibt, nicht jeden Laden, der schliesst. Die
// Proben der Rang-Rechnung zaehlen genau.
const BLATT = { kauf: 250, rezept: 300, seite: 450, proben: 9 };
{
  const ohneK = (t) => t.replace(/\/\/[^\n]*/g, '');
  const wsFile = join(DIST, 'assets', 'hangar-layouts.js');
  const ws = existsSync(wsFile) ? ohneK(readFileSync(wsFile, 'utf8')) : '';
  const holoFile = join(DIST, 'assets', 'hangar-holo3d.js');
  const holo = existsSync(holoFile) ? ohneK(readFileSync(holoFile, 'utf8')) : '';
  // Naht: Werkstatt liefert das Blatt (board().sheet), der Controller reicht
  // es als item weiter, das Modul zeichnet es rechts und holt das Modell
  // des Bauteils beim Viewer (ctx.part)
  const naht = [
    [/function sheetOf\(/.test(ws) && /\bpaints, sheet,/.test(ws) && /what === 'peek'/.test(ws), 'dist/assets/hangar-layouts.js baut das Datenblatt nicht mehr (sheetOf), gibt es mit board() nicht heraus (sheet) oder nimmt das Teil unter dem Zeiger nicht an (act peek)'],
    [/item:\s*lo\?\.sheet/.test(ohneK(ctrl)), 'dist/assets/hangar-overview.js reicht das Datenblatt der Werkstatt nicht mehr an die Halle (item: lo?.sheet)'],
    [/function drawItem\(/.test(holo) && /d\.item\s*\?\s*\[drawItem/.test(holo) && /\['peek',/.test(holo), 'dist/assets/hangar-holo3d.js zeichnet das Datenblatt nicht mehr (drawItem), stellt es nicht rechts auf (rightOf) oder meldet das Teil unter dem Zeiger nicht (peek)'],
    [/ctx\.part\(/.test(holo) && /part:\s*loadPartRaw/.test(ohneK(viewer)), 'das Modell des Bauteils kommt nicht mehr an: dist/assets/hangar-holo3d.js fragt ctx.part nicht oder dist/assets/hangar-viewer.js reicht loadPartRaw nicht hinein'],
  ].filter(([ok]) => !ok).map(([, text]) => text);
  for (const text of naht) fail(`[22] ${text}: die rechte Tafel bleibt beim Schiff oder das Bauteil-Hologramm fehlt`);
  // Rang-Rechnung am ausgelieferten Skript: Platz, Gleichstand, weniger ist
  // besser, Lage auf dem Streifen
  let proben = 0;
  let lib = null;
  try { lib = await import(pathToFileURL(wsFile).href); } catch (e) { fail(`[22] dist/assets/hangar-layouts.js laedt nicht als Modul (${e.message})`); }
  if (lib && (typeof lib.classRank !== 'function' || typeof lib.classStrip !== 'function' || !(lib.LOWER instanceof Set))) { fail('[22] dist/assets/hangar-layouts.js exportiert classRank, classStrip oder LOWER nicht mehr: Datenblatt und Advanced Loadout rechnen ohne sie nicht'); lib = null; }
  if (lib) {
    const gleich = (was, ist2, soll) => { proben++; if (JSON.stringify(ist2) !== JSON.stringify(soll)) fail(`[22] Rang-Rechnung: ${was} ergibt ${JSON.stringify(ist2)}, erwartet ${JSON.stringify(soll)}`); };
    const v = [2041.67, 877.5, 683.63, 683.63, 562.5, 501.67, 455.25, 105, 105, 34.67];
    gleich('classRank(v, 501.67)', lib.classRank(v, 501.67), { rank: 6, of: 10, same: 0, worse: 4 });
    gleich('classRank(v, 683.63)', lib.classRank(v, 683.63), { rank: 3, of: 10, same: 1, worse: 6 });
    gleich('classRank(v, 562.5) nach zwei Teilen auf Platz 3', lib.classRank(v, 562.5)?.rank, 5);
    gleich('classRank(v, 34.67, lower)', lib.classRank(v, 34.67, true), { rank: 1, of: 10, same: 0, worse: 9 });
    gleich('classRank ohne eigenen Wert', lib.classRank(v, 7), null);
    const st = lib.classStrip([10, 20, 20, 50]), lo = lib.classStrip([10, 20, 20, 50], true);
    gleich('classStrip Punkte', st?.dots, [[0, 1], [25, 2], [100, 1]]);
    gleich('classStrip Lage des Besten', [st?.x(50), lo?.x(10)], [100, 100]);
    gleich('classStrip Median', st?.med, 25);
    gleich('LOWER', ['sp.dly', 'sp.lkT', 'sp.em', 'sp.regen'].map((k) => lib.LOWER.has(k)), [true, true, true, false]);
  }
  // Wege: was das Blatt nennt, gibt es. Jede Adresse ins Crafting und jede
  // Item-Seite liegt in dist/, in beiden Sprachen (die Seite setzt /de davor)
  const lf = join(DIST, 'hangar-layouts.json');
  const ld = existsSync(lf) ? JSON.parse(readFileSync(lf, 'utf8')) : {};
  let kauf = 0, rezept = 0, seite = 0;
  const tot = [];
  const da = (pfad) => existsSync(join(DIST, pfad.replace(/^\//, '').replace(/[?#].*$/, '')));
  for (const [k, it] of Object.entries(ld.items ?? {})) {
    const x = it[8] ?? {};
    if (it[9]) {
      if (Number.isInteger(x.sn) && x.sn > 0 && typeof x.sl === 'string' && x.sl.trim()) kauf++;
      else tot.push(`${k}: Ladenpreis ohne Zahl der Läden (sn) oder Ort (sl)`);
    } else if (x.sn || x.sl) tot.push(`${k}: Läden genannt (sn, sl), aber kein Ladenpreis`);
    if (x.ct || x.cu) {
      if (!(x.ct > 0) || typeof x.cu !== 'string' || !x.cu.startsWith('/')) tot.push(`${k}: Rezept ohne Bauzeit (ct) oder ohne Adresse (cu)`);
      else if (!da(x.cu) || !da(`/de${x.cu}`)) tot.push(`${k}: Adresse ins Crafting ${x.cu} liegt nicht in dist/ (EN und DE)`);
      else rezept++;
    }
    if (x.pg) {
      const id = k.split('~')[0];
      if (!da(`/items/${id}.html`) || !da(`/de/items/${id}.html`)) tot.push(`${k}: Item-Seite /items/${id}.html liegt nicht in dist/ (EN und DE)`);
      else seite++;
    }
  }
  for (const t of tot.slice(0, 10)) fail(`[22] ${t}: das Datenblatt zeigt einen Weg, der ins Leere führt`);
  if (tot.length > 10) fail(`[22] … und ${tot.length - 10} weitere Wege ins Leere`);
  // Vorlagen der Seite: Adresse der Item-Seite mit Platzhalter, Sprachpräfix
  let vorlagen = 0;
  for (const page of PAGES) {
    const tag = /<aside[^>]*\bid="hgl"[^>]*>/.exec(page.html)?.[0] ?? '';
    const item = /\bdata-item="([^"]*)"/.exec(tag)?.[1], pre = /\bdata-pre(?:="([^"]*)")?/.exec(tag);
    const soll = page.lang === 'de' ? '/de/items/ITEMID.html' : '/items/ITEMID.html', sollPre = page.lang === 'de' ? '/de' : '';
    if (item !== soll) fail(`[22] ${page.file}: data-item an #hgl ist ${item ?? 'nicht gesetzt'}, erwartet ${soll}: der Knopf „Item-Seite“ fehlt oder führt in die falsche Sprache`);
    else if (!pre || (pre[1] ?? '') !== sollPre) fail(`[22] ${page.file}: data-pre an #hgl ist ${pre ? `„${pre[1] ?? ''}“` : 'nicht gesetzt'}, erwartet „${sollPre}“: „Herstellen“ führt in die falsche Sprache`);
    else vorlagen++;
  }
  sollIst(`Naht ganz; Bauteile mit Laden >= ${BLATT.kauf}, mit Rezept >= ${BLATT.rezept}, mit Item-Seite >= ${BLATT.seite}, jedes Ziel in dist/; Proben der Rang-Rechnung >= ${BLATT.proben}; Vorlagen auf beiden Seiten`,
    `Naht ${naht.length ? `mit ${naht.length === 1 ? 'einer Lücke' : `${naht.length} Lücken`}` : 'ganz'}, ${Object.keys(ld.items ?? {}).length} Bauteile, ${kauf} mit Laden, ${rezept} mit Rezept, ${seite} mit Item-Seite, ${tot.length} Wege ins Leere, ${proben} Proben, Vorlagen auf ${vorlagen} von ${PAGES.length} Seiten`);
  if (kauf < BLATT.kauf) fail(`[22] nur ${kauf} Bauteile mit Laden (Klinke ${BLATT.kauf}): schreibt layouts.ts sn und sl nicht mehr?`);
  if (rezept < BLATT.rezept) fail(`[22] nur ${rezept} Bauteile mit Rezept (Klinke ${BLATT.rezept}): findet recipeForItem die Rezepte der Schiffsteile nicht mehr?`);
  if (seite < BLATT.seite) fail(`[22] nur ${seite} Bauteile mit Item-Seite (Klinke ${BLATT.seite})`);
  if (proben < BLATT.proben) fail(`[22] nur ${proben} Proben der Rang-Rechnung (Klinke ${BLATT.proben}): das Skript der Werkstatt lädt nicht`);
  ist.blattKauf = kauf; ist.blattRezept = rezept; ist.blattSeite = seite; ist.blattProben = proben;
}

say('\n[23] Raum der Kamera: jedes Schiff der Halle durch camPlan des ausgelieferten Viewers (Luft hinter Bug und Heck, Zoom, Gang im Raum, stetig), Proben mit festen Zahlen');
// Sperrklinken (Grundsatz 5). Erster Bau am 13.11.2026: 190 Schiffe der
// Halle gerechnet (184 mit Maszen im Dock, 6 nur mit Umriss), 60 davon mit
// Gang zu den Stirnwaenden, 16 Proben. Die Masze kommen aus dem Katalog und
// duerfen nach einem Datenlauf leicht schwanken, darum etwas Abstand.
// Gesenkt am 13.11.2026 mit den festen Hangargroessen ([24]): gang von 56
// auf 30, rand von 5880 auf 3150 (105 Ziele je Schiff mit Gang). Ursache:
// Die Hallen der Stufen sind breiter als die Halle nach Masz (Medium 96 m
// statt 72 m im Raum), und die Kugel der Kamera waechst mit der Breite
// (Medium 45,96 m statt 34,47 m, Large 61,28 m, Extra Large 107,23 m). Einen
// Gang braucht nur, wessen halbe Laenge plus 17,4 m ueber die Kugel reicht:
// vorher 60 Schiffe, jetzt 33. Den uebrigen 27 gibt die Kugel selbst mehr
// Luft hinter Bug und Heck als vorher der Gang (die Pruefung der Luft gilt
// weiter fuer alle 190).
const RAUM = { schiffe: 188, gang: 30, proben: 16, ruhe: 16, rand: 3150 };
// m hinter Bug und Heck (CAM_AIR 17,4 abzueglich Rand vor der Stirnwand am
// Tor: gebaut 13,2) und m Zoom zwischen Mindestabstand und Kugel (gebaut 4,47)
const RAUM_LUFT = 10, RAUM_ZOOM = 4;
// Rand des Gangs: Ziele im, am und neben dem Gang, je Schiff mit Gang
// (Anteile der halben Breite, der Hoehe und der halben Laenge des Gangs, von
// seiner Mitte aus), und far hoechstens so viele Male die Tiefe des Ziels
// der Startansicht im Gang (gebaut 8,39 am Javelin, 252 m ueber 30 m unter
// den Wannen: je Grad Drehung dort hoechstens 14,7 % von far; Carrack 4,68,
// Idris 4,24)
const RAND_X = [-1.04, -0.98, 0, 0.75, 0.98, 1, 1.04], RAND_Y = [0.45, 0.97, 1.02], RAND_Z = [-1.02, -0.97, 0, 0.97, 1.02];
const RAUM_STEIL = 9;
// Angesehen und abgenommen am 13.11.2026 (Masze wie in der Halle gemessen):
// Mindestabstand, Kugel, Hoechstabstand hinter Bug und Heck, Startansicht.
// Aendern sich die Zahlen, stehen die Kameras anders: erst rendern und
// hinsehen, dann hier nachziehen.
// Nachgezogen am 13.11.2026 mit den festen Hangargroessen ([24]), nach neuen
// Bildern der vier Startansichten: Jedes Schiff steht in der Halle seiner
// Stufe (hangar), die breiter ist als die Halle nach Masz. Kugel und
// Startansicht ruecken mit: Carrack in Large 57,45 auf 61,28 m und 74,03 auf
// 79,68 m, Idris-M in Extra Large 84,26 auf 107,23 m und 113,52 auf 138,99 m,
// Constellation in Medium 34,47 auf 45,96 m und 40,19 auf 49,35 m. Der
// Hoechstabstand hinter Bug und Heck und der Mindestabstand bleiben, die
// Gladius in Small aendert sich nicht.
const RAUM_PROBEN = [
  ['Carrack', { len: 129.13, halfW: 36.19, height: 28.76, hangar: 'L' }, { min: 30, ball: 61.28, far: 81.97, home: 79.68 }],
  ['Idris-M', { len: 243.18, halfW: 63.34, height: 53.71, hangar: 'XL' }, { min: 30, ball: 107.23, far: 138.99, home: 138.99 }],
  ['Constellation Andromeda', { len: 63.9, halfW: 13.25, height: 14.84, hangar: 'M' }, { min: 28.76, ball: 45.96, far: 49.35, home: 49.35 }],
  ['Gladius', { len: 22.42, halfW: 8.69, height: 5.59, hangar: 'S' }, { min: 10.09, ball: 34.47, far: 34.47, home: 34.47 }],
];
{
  let mod = null;
  try { mod = await import(pathToFileURL(viewerFile).href); } catch (e) { fail(`[23] dist/assets/hangar-viewer.js laedt nicht als Modul (${e.message})`); }
  if (mod && (typeof mod.camPlan !== 'function' || typeof mod.camReach !== 'function' || typeof mod.camSpace !== 'function')) { fail('[23] der Viewer exportiert camPlan, camReach oder camSpace nicht mehr: den Raum der Kamera prüft dann nichts'); mod = null; }
  let hall = null, models = {};
  try { const cfg = JSON.parse(/<script type="application\/json" id="hg-stage">([\s\S]*?)<\/script>/.exec(PAGES[0].html)?.[1] ?? 'null'); hall = cfg?.opts?.hall ?? null; models = cfg?.models ?? {}; } catch { hall = null; }
  const clear = (() => { try { return JSON.parse(/\/\* hall-grow \*\/([\s\S]*?)\/\* \/hall-grow \*\//.exec(viewer)?.[1] ?? 'null')?.[hall?.id]?.clear ?? null; } catch { return null; } })();
  let schiffe = 0, gang = 0, geschaetzt = 0, proben = 0, luftMin = Infinity, zoomMin = Infinity, rand = 0, randR = 0, steil = 0, randMin = Infinity, farRand = 0;
  // Richtungen fuer den Rand des Gangs, einmal fuer alle Schiffe: drei
  // Umlaeufe (1,8, 12 und 40 Grad Hoehe) und vier Boegen vom Boden bis fast
  // senkrecht, je halbes Grad; c: Sehne zur vorigen Richtung
  const RAND_DIRS = (() => {
    const G = Math.PI / 180, at = (az, e) => ({ x: Math.cos(e * G) * Math.sin(az * G), y: Math.sin(e * G), z: Math.cos(e * G) * Math.cos(az * G) }), out = [];
    for (const e of [1.8, 12, 40]) out.push(Array.from({ length: 721 }, (_, i) => at(i / 2, e)));
    for (const az of [0, 37, 90, 233]) out.push(Array.from({ length: 174 }, (_, i) => at(az, 1.8 + i / 2)));
    for (const b of out) for (let i = 1; i < b.length; i++) b[i].c = Math.hypot(b[i].x - b[i - 1].x, b[i].y - b[i - 1].y, b[i].z - b[i - 1].z);
    return out;
  })();
  const bad = [];
  if (mod && !hall?.room) fail('[23] #hg-stage nennt keine Halle mit Raum (opts.hall.room): die Grenzen der Kamera sind nicht zu rechnen');
  else if (mod && !mod.camPlan(hall, { len: 20, halfW: 8, height: 5 })) fail(`[23] camPlan rechnet die Halle ${hall.id} nicht (kein Feld in HALL_LIFT oder kein Zuwachs in HALL_GROW)`);
  else if (mod) {
    const { figures } = DOCK.en;
    const fps = new Map([...PAGES[0].html.matchAll(/<li data-id="([^"]+)"([^>]*)>/g)].map((m) => [m[1], (/\sdata-fp="([^"]*)"/.exec(m[2])?.[1] ?? '').split(' ').map(Number)]));
    const el = (5 * Math.PI) / 180, f2 = (x) => x.toFixed(2);
    for (const [id, e] of Object.entries(models)) {
      if (!Array.isArray(e) || e[3] !== 'halle') continue;
      const fig = figures.get(id) ?? {}, fp = fps.get(id) ?? [];
      const len = Math.max(fig.len ?? 0, fp[1] || 0), wid = Math.max(fig.wid ?? 0, fp[0] || 0);
      if (!(len > 0 && wid > 0)) continue;
      // ohne Hoehe im Dock: geschaetzt, sie aendert nur den Zuwachs nach oben
      const hgt = fig.hgt > 0 ? fig.hgt : Math.max(3, wid / 4);
      if (!(fig.hgt > 0)) geschaetzt++;
      // mit der Hangargröße des Schiffs von der Seite ([24]): der Raum der Halle, in der es steht
      const info = { len, halfW: wid / 2, height: hgt, hangar: e[4] ?? null }, span = Math.max(len, wid, 6), p = mod.camPlan(hall, info);
      // NaN besteht jeden Vergleich mit < und >: nicht endliche Grenzen
      // ausdruecklich, sonst gaelte eine kaputte Rechnung als bestanden
      const krank = p ? Object.entries({ min: p.min, Kugel: p.ball, far: p.far, Startansicht: p.home, Rand: p.edge, 'Gang x': p.box?.x?.[0] + p.box?.x?.[1], 'Gang oben': p.box?.y, 'Gang z': p.box?.z?.[0] + p.box?.z?.[1] }).filter(([, v]) => !Number.isFinite(v)).map(([k]) => k) : ['alles (camPlan liefert nichts)'];
      if (krank.length) { bad.push(`${id}: camPlan liefert keine endliche Zahl für ${krank.join(', ')}: die Grenzen der Kamera sind nicht zu prüfen, im Hangar stünde sie irgendwo`); continue; }
      schiffe++;
      const t = { x: 0, y: Math.max(1.2, hgt * 0.45 + 0.3), z: 0 };
      const hin = (az) => ({ x: Math.cos(el) * Math.sin(az), y: Math.sin(el), z: Math.cos(el) * Math.cos(az) });
      // hinter Bug (-z) und Heck (+z)
      for (const [was, az] of [['Bug', Math.PI], ['Heck', 0]]) {
        const luft = mod.camReach(p, t, hin(az)) - len / 2;
        luftMin = Math.min(luftMin, luft);
        if (!(luft >= RAUM_LUFT)) bad.push(`${id}: vor dem ${was} kommt die Kamera nur ${f2(luft)} m über die halbe Länge (${f2(len / 2)} m) hinaus, verlangt sind ${RAUM_LUFT}: ganz herausgezoomt stünde sie im oder am Rumpf`);
      }
      const zoom = p.ball - p.min;
      zoomMin = Math.min(zoomMin, zoom);
      if (!(zoom >= RAUM_ZOOM) || !(p.far >= p.ball)) bad.push(`${id}: zwischen Mindestabstand ${f2(p.min)} m und Kugel ${f2(p.ball)} m bleiben ${f2(zoom)} m Zoom, verlangt sind ${RAUM_ZOOM} (Höchstabstand ${f2(p.far)} m)`);
      if (!(p.home >= p.ball - 1e-9 && p.home <= p.far + 1e-9)) bad.push(`${id}: Startansicht ${f2(p.home)} m liegt nicht zwischen Kugel ${f2(p.ball)} m und Höchstabstand ${f2(p.far)} m`);
      // der Gang im Raum: vor den Galerien (7 m vor der Wand), unter den Wannen, vor den Stirnwänden
      const hx = (p.box.x[1] - p.box.x[0]) / 2, hz = (p.box.z[1] - p.box.z[0]) / 2, oben = (clear ?? p.room.height - p.grow[1]) + p.grow[1];
      if (hx > p.room.halfW - 7.6 || hz > p.room.halfL - 3.9 || p.box.y > oben - 4 || p.ball > 0.96 * Math.min(p.room.halfW, p.room.halfL))
        bad.push(`${id}: der Raum der Kamera reicht aus der Halle (Gang halb ${f2(hx)} x ${f2(hz)} m, bis ${f2(p.box.y)} m hoch, Kugel ${f2(p.ball)} m; Raum halb ${p.room.halfW} x ${p.room.halfL} m, frei bis ${f2(oben)} m)`);
      // stetig: rundum je Grad kein Sprung über 6 % des Höchstabstands; und
      // nirgends, auch nicht nach oben, enger als die Kugel
      let prev = mod.camReach(p, t, hin(0)), sprung = 0, eng = Math.min(prev, mod.camReach(p, t, { x: 0, y: 1, z: 0 }));
      for (let g = 1; g <= 360; g++) { const r = mod.camReach(p, t, hin((g * Math.PI) / 180)); sprung = Math.max(sprung, Math.abs(r - prev)); eng = Math.min(eng, r); prev = r; }
      if (!(sprung <= 0.06 * p.far)) bad.push(`${id}: die Grenze springt beim Drehen um ${f2(sprung)} m je Grad (Höchstabstand ${f2(p.far)} m): die Kamera ruckt`);
      if (!(eng >= p.ball - 1e-9)) bad.push(`${id}: die Grenze fällt auf ${f2(eng)} m unter die Kugel (${f2(p.ball)} m): zur Seite und nach oben stünde die Kamera näher als bisher`);
      if (p.far > p.ball + 1e-9) {
        gang++;
        // Rand des Gangs (Review PR #354). Das Blickziel bleibt nicht in der
        // Hallenmitte: Schieben trägt es bis vor die Wände (Carrack: 5,75 m
        // neben den Gang), ein Hardpoint liegt am Flügelende. Dort sprang die
        // Grenze: Ziel 1 cm neben dem Gang, Kamera längs der Halle, 0,01 Grad
        // Drehung, und sie fiel von far auf die Kugel (Carrack 24,5 m, Idris
        // 54,7 m), die Kamera stand bis dahin ganz draußen neben dem Gang.
        // Für jedes Ziel gilt: beim Drehen ändert sich die Grenze höchstens
        // um far² / Rand je Bogenmaß (Rand: Tiefe des Ziels der Startansicht
        // im Gang, p.edge), beim Schieben um far² / (Rand · Kugel) je Meter,
        // am und neben dem Gang gilt die Kugel, und jenseits der Kugel steht
        // die Kamera im Gang.
        const B = p.box, K = p.far ** 2 / p.edge, mx = (B.x[0] + B.x[1]) / 2, mz = (B.z[0] + B.z[1]) / 2, bx = (B.x[1] - B.x[0]) / 2, bz = (B.z[1] - B.z[0]) / 2;
        const tief = (q) => Math.min(q.x - B.x[0], B.x[1] - q.x, B.y - q.y, q.z - B.z[0], B.z[1] - q.z), ort = (q) => `(${f2(q.x)}, ${f2(q.y)}, ${f2(q.z)})`;
        randMin = Math.min(randMin, p.edge); farRand = Math.max(farRand, p.far / p.edge);
        if (!(tief(t) >= p.edge - 1e-9)) bad.push(`${id}: das Ziel der Startansicht liegt ${f2(tief(t))} m tief im Gang, gerechnet wird mit ${f2(p.edge)} m: die Startansicht stünde näher als abgenommen`);
        if (!(p.far <= RAUM_STEIL * p.edge)) bad.push(`${id}: far ${f2(p.far)} m ist mehr als das ${RAUM_STEIL}-Fache der Tiefe des Ziels der Startansicht im Gang (${f2(p.edge)} m): beim Drehen rückte die Kamera um mehr als ${(RAUM_STEIL * 1.745).toFixed(1)} % von far je Grad`);
        const w = { dreh: null, schub: null, neben: null, aus: null, wert: null };
        for (const fx of RAND_X) for (const fy of RAND_Y) for (const fz of RAND_Z) {
          const q = { x: mx + fx * bx, y: fy * B.y, z: mz + fz * bz }, tq = tief(q), wo = tq > 0 ? `${f2(tq)} m tief im Gang` : `${f2(-tq)} m neben dem Gang`;
          rand++;
          for (const bogen of RAND_DIRS) {
            let prev = NaN;
            for (let i = 0; i < bogen.length; i++) {
              const d = bogen[i], r = mod.camReach(p, q, d);
              randR++;
              if (!(r >= p.ball - 1e-9 && r <= p.far + 1e-9)) { w.wert ??= `am Ziel ${ort(q)} (${wo}) ist die Grenze ${f2(r)} m, außerhalb von Kugel ${f2(p.ball)} m und far ${f2(p.far)} m`; prev = r; continue; }
              if (i) { const x = Math.abs(r - prev) / (K * d.c); steil = Math.max(steil, x); if (x > 1 + 1e-9 && !(w.dreh?.x >= x)) w.dreh = { x, s: `am Ziel ${ort(q)} (${wo}) ändert sich die Grenze bei ${(d.c * 180 / Math.PI).toFixed(2)} Grad Drehung um ${f2(Math.abs(r - prev))} m (${f2(prev)} auf ${f2(r)} m), erlaubt sind ${f2(K * d.c)} m: die Kamera springt beim Drehen` }; }
              prev = r;
              if (!(tq > 0) && r > p.ball + 1e-9) w.neben ??= `das Ziel ${ort(q)} liegt ${wo}, und die Kamera darf doch ${f2(r)} m weit (Kugel ${f2(p.ball)} m): sie stünde neben dem Gang vor Galerien und Wänden`;
              if (r > p.ball + 1e-9) { const cx = q.x + d.x * r, cy = q.y + d.y * r, cz = q.z + d.z * r; if (cx < B.x[0] - 1e-6 || cx > B.x[1] + 1e-6 || cy > B.y + 1e-6 || cz < B.z[0] - 1e-6 || cz > B.z[1] + 1e-6) w.aus ??= `am Ziel ${ort(q)} (${wo}) steht die Kamera bei ${f2(r)} m jenseits der Kugel außerhalb des Gangs (${f2(cx)}, ${f2(cy)}, ${f2(cz)})`; }
              // 10 cm schieben, längs jeder Achse
              if (i % 24 === 0) for (const a of ['x', 'y', 'z']) {
                const r2 = mod.camReach(p, { ...q, [a]: q[a] + 0.1 }, d), x = Math.abs(r2 - r) / ((K / p.ball) * 0.1);
                randR++;
                if (!(x <= 1 + 1e-9) && !(w.schub?.x >= x)) w.schub = { x, s: `am Ziel ${ort(q)} (${wo}) ändert sich die Grenze bei 10 cm Schieben (${a}) um ${f2(Math.abs(r2 - r))} m (${f2(r)} auf ${f2(r2)} m), erlaubt sind ${f2((K / p.ball) * 0.1)} m: die Kamera springt beim Schieben` };
              }
            }
          }
        }
        for (const v of Object.values(w)) if (v) bad.push(`${id}: ${v.s ?? v}`);
      }
      // kleine Schiffe merken nichts
      if (span <= 34 && (Math.abs(p.far - p.ball) > 1e-9 || Math.abs(p.min - Math.max(4, span * 0.45)) > 1e-9)) bad.push(`${id}: ${f2(span)} m Spannweite, und doch ändern sich die Grenzen (min ${f2(p.min)}, Kugel ${f2(p.ball)}, far ${f2(p.far)}): Schiffe bis 34 m sollen nichts merken`);
    }
    for (const [name, info, soll] of RAUM_PROBEN) {
      const p = mod.camPlan(hall, info);
      for (const k of Object.keys(soll)) {
        proben++;
        if (!(Math.abs(p?.[k] - soll[k]) <= 0.02)) fail(`[23] Probe ${name}: ${k} ist ${Number.isFinite(p?.[k]) ? p[k].toFixed(2) : String(p?.[k])} m, angesehen und abgenommen sind ${soll[k]} m: erst rendern und hinsehen, dann die Zahl im Tor nachziehen (RAUM_PROBEN)`);
      }
    }
  }
  // Die Bühne nutzt, was hier gerechnet wird: Ihre Grenzen kommen aus
  // camSpace, und nach controls.update hält keepRoom die Kamera im Raum,
  // bevor der Federarm (keepFree) sie vor Wände und Rumpf stellt
  const draht = [
    [/camSp = camSpace\(shipInfo,/, 'die Bühne rechnet ihren Raum nicht mehr mit camSpace'],
    [/controls\.minDistance = camSp\.min;\s*controls\.maxDistance = camSp\.far;/, 'Mindest- und Höchstabstand der Bühne kommen nicht mehr aus camSpace'],
    [/controls\.update\(dt\);[\s\S]{0,400}?keepRoom\(\);\s*keepFree\(\);/, 'keepRoom läuft nicht mehr nach controls.update und vor keepFree'],
    [/function keepRoom\(\) \{[\s\S]{0,300}?camReach\(camSp,/, 'keepRoom fragt camReach nicht mehr'],
  ];
  let verdrahtet = 0;
  for (const [re, was] of draht) { if (re.test(viewer)) verdrahtet++; else fail(`[23] ${was}: der hier geprüfte Raum gälte im Hangar nicht`); }
  // Der Federarm ruht. Hält eine Wand die Kamera vor dem gewünschten Abstand
  // (Carrack hinter dem Heck: 75,98 m vor 81,97 m), gleitet sie je Bild das
  // Fünffache der Bilddauer des Wegs hinaus, und der Federarm holt sie zurück
  // (camPull). Ohne Raste landete er je nach Start um Bruchteile eines
  // Millimeters daneben: Die Tafeln hielten die Kamera nie für ruhend und
  // fanden ihren Platz nicht, der Viewer schlief nie ein (13.11.2026). Mit
  // der Raste (camRest) steht sie ab dem zweiten Bild auf das Bit gleich,
  // bei jeder Bilddauer; rückt die Wand, folgt sie.
  let ruhe = 0, ruht = 0;
  if (mod && (typeof mod.camPull !== 'function' || typeof mod.camRest !== 'function')) fail('[23] der Viewer exportiert camPull oder camRest nicht mehr: ob der Federarm ruht, prüft dann nichts');
  else if (mod) {
    const el = (10 * Math.PI) / 180, t = { x: 0, y: 12.88, z: 0 }, d = { x: 0, y: Math.sin(el), z: Math.cos(el) };
    for (const [name, , soll] of RAUM_PROBEN) for (const vor of [0.37, 2.11, 5.99, 9.83]) {
      const want = soll.far, H = { t: [0, 0, 0], d: [0, 0, 0], x: -1 }, genau = (6 * want) / 48 / 4096;
      let wand = want - vor, r = wand - 0.25, f = 0, gut = true;
      // n Bilder mit wechselnder Dauer (8 bis 24 ms), wie die Bühne sie rechnet:
      // hinausgleiten, und nur wo die Kamera dann nicht frei steht, holt der
      // Federarm sie zurück. Gibt die Stellen der letzten 120 Bilder zurück.
      const bilder = (n) => {
        const orte = new Set();
        for (let i = 0; i < n; i++, f++) {
          const dt = (8 + ((f * 7919) % 17)) / 1000, L = r + (want - r) * Math.min(1, dt * 5);
          if (L <= wand) r = L;
          else {
            const lo = mod.camPull(L, (x) => x <= wand);
            if (lo < 0) { orte.add(NaN); break; }
            r = mod.camRest(H, t, d, lo, L) ? H.x : lo;
          }
          if (i >= n - 120) orte.add(r);
        }
        return orte;
      };
      ruhe++;
      const orte = bilder(360);
      if (orte.size !== 1 || !Number.isFinite(r)) { gut = false; bad.push(`${name}: hält eine Wand die Kamera bei ${wand.toFixed(2)} m vor ${want} m, steht sie nicht still (${orte.size} Stellen in 120 Bildern, ${((Math.max(...orte) - Math.min(...orte)) * 1000).toFixed(2)} mm auseinander): die Tafeln fänden ihren Platz nicht, der Viewer schliefe nie ein`); }
      else if (r > wand || wand - r > genau) { gut = false; bad.push(`${name}: der Federarm stellt die Kamera auf ${r.toFixed(4)} m, die Wand steht bei ${wand.toFixed(4)} m (erlaubt bis ${(genau * 1000).toFixed(2)} mm davor)`); }
      // die Wand rückt 5 cm heran, dann 10 cm zurück: die Kamera folgt beide Male und ruht wieder
      for (const schritt of [-0.05, 0.1]) {
        wand += schritt;
        const o2 = bilder(360);
        if (gut && (o2.size !== 1 || r > wand || wand - r > genau)) { gut = false; bad.push(`${name}: rückt die Wand um ${schritt * 100} cm auf ${wand.toFixed(2)} m, steht die Kamera bei ${r.toFixed(4)} m (${o2.size} Stellen in 120 Bildern): die Raste hält sie fest oder in der Wand`); }
      }
      if (gut) ruht++;
    }
    const kf = /function keepFree\(\) \{[\s\S]{0,3000}?camPull\(L, [\s\S]{0,600}?camRest\(H, t, keepD, lo, L\)\) c\.set\(H\.t\[0\] \+ H\.d\[0\] \* H\.x,/;
    if (!kf.test(viewer)) fail('[23] keepFree sucht nicht mehr mit camPull oder stellt die Kamera nicht mehr auf den Halt von camRest: die hier gerechnete Ruhe gälte im Hangar nicht');
  }
  for (const t of bad.slice(0, 12)) fail(`[23] ${t}`);
  if (bad.length > 12) fail(`[23] … und ${bad.length - 12} weitere Befunde am Raum der Kamera`);
  sollIst(`Schiffe der Halle >= ${RAUM.schiffe}, davon mit Gang >= ${RAUM.gang}; hinter Bug und Heck >= ${RAUM_LUFT} m, Zoom >= ${RAUM_ZOOM} m, Gang im Raum, stetig; am Rand des Gangs >= ${RAUM.rand} Ziele ohne Sprung, far <= ${RAUM_STEIL} x Rand; Proben >= ${RAUM.proben}; Federarm ruht in allen Lagen (>= ${RAUM.ruhe})`,
    `${schiffe} Schiffe (${geschaetzt} mit geschätzter Höhe), ${gang} mit Gang, kleinste Luft ${Number.isFinite(luftMin) ? luftMin.toFixed(2) : '—'} m, kleinster Zoom ${Number.isFinite(zoomMin) ? zoomMin.toFixed(2) : '—'} m, ${bad.length} Befunde, am Rand des Gangs ${rand} Ziele und ${randR} Richtungen (steilste Stelle ${(steil * 100).toFixed(1)} % des Erlaubten, kleinster Rand ${Number.isFinite(randMin) ? randMin.toFixed(2) : '—'} m, far höchstens ${farRand.toFixed(2)} x Rand), ${proben} Proben, ${verdrahtet} von ${draht.length} Stellen der Bühne, Federarm ruht in ${ruht} von ${ruhe} Lagen`);
  if (schiffe < RAUM.schiffe) fail(`[23] nur ${schiffe} Schiffe der Halle gerechnet (Klinke ${RAUM.schiffe}): lädt der Viewer nicht, fehlt #hg-stage oder nennt das Dock keine Maße mehr?`);
  if (gang < RAUM.gang) fail(`[23] nur ${gang} Schiffe mit Gang zu den Stirnwänden (Klinke ${RAUM.gang}): große Schiffe stünden wieder in der Kugel`);
  if (proben < RAUM.proben) fail(`[23] nur ${proben} Proben am Raum der Kamera (Klinke ${RAUM.proben})`);
  if (mod && rand < RAUM.rand) fail(`[23] nur ${rand} Ziele am Rand des Gangs gerechnet (Klinke ${RAUM.rand}): ob die Grenze dort springt, prüft dann nichts`);
  if (mod && ruhe < RAUM.ruhe) fail(`[23] nur ${ruhe} Lagen des Federarms gerechnet (Klinke ${RAUM.ruhe})`);
  ist.raumSchiffe = schiffe; ist.raumGang = gang; ist.raumProben = proben; ist.raumRuhe = ruht; ist.raumRand = rand;
}

say('\n[24] Hangargrößen: vier feste Stufen im Viewer, jedes Schiff der Halle in seiner Stufe und ganz auf dem Feld, Zeile im Titelblock');
// Feste Hangargrößen (13.11.2026, Krisz: „small Hangar, Medium, large und
// extra large einführen genau wie ingame, dann haben wir auch richtige
// grössenreferenzen“). Sperrklinken (Grundsatz 5), erster Bau: 190 Schiffe
// der Halle, davon 107 in Small, 48 in Medium, 27 in Large, 7 in Extra
// Large, eines (Javelin) in einer Halle nach Maß. Die Stufe kommt aus der
// Größenklasse im Katalog und darf nach einem Datenlauf für einzelne
// Schiffe wechseln, darum etwas Abstand.
const GROESSE = { schiffe: 188, S: 100, M: 44, L: 24, XL: messwert50(6, 5), draht: 38, worte: 16, quellen: 23 };
// Stufe je Größenklasse (vehicles.json sizeClass), wie src/lib/hangar/stage.ts
// sie der Bühne mitgibt: hier ein zweites Mal, damit ein Dreher dort auffällt
const GROESSE_KLASSE = { 1: 'S', 2: 'S', 3: 'M', 4: 'M', 5: 'L', 6: 'XL' };
// Feld (Breite x Länge) und freie Höhe darüber in m je Stufe, wie am
// 13.11.2026 gerendert und von Krisz im Entwurf abgenommen („Ja“ zu „vier
// feste Stufen bauen“, Bilder G-1 und G-2). Ändern sich die Zahlen, steht
// jedes Schiff der Stufe in einer anderen Halle: erst rendern und hinsehen,
// dann hier nachziehen.
const GROESSE_FELD = { S: [32, 96, 35.48], M: [56, 96, 35.48], L: [88, 160, 59.48], XL: [184, 304, 99.48] };
// Schiffe, deren Halle nicht die Stufe ihrer Größenklasse ist (Grundsatz 6:
// benannt, mit Anlass und Zombie-Wächter). von: Stufe der Seite, auf: Stufe
// der Halle ('' = keine fasst es, Halle nach Maß).
const GROESSE_AUSNAHMEN = {
  'drak-clipper': { von: 'S', auf: 'M', anlass: 'Größenklasse 2, sein Modell ist aber 49,5 m breit und das Feld der Stufe Small 32 m: Der Viewer nimmt die nächste Stufe, die es fasst' },
  'aegs-javelin': { von: 'XL', auf: '', anlass: '469,9 m lang und 218,8 m breit, das Feld der Stufe Extra Large misst 184 x 304 m: Kein Hangar fasst es, die Halle wächst auf sein Maß wie vor den Stufen' },
};
{
  const R = /\/\* hall-grow \*\/([\s\S]*?)\/\* \/hall-grow \*\//.exec(viewer), RL = /\/\* hall-lift \*\/([\s\S]*?)\/\* \/hall-lift \*\//.exec(viewer);
  let cfg = null, G = null, LIFT = null;
  try { cfg = JSON.parse(/<script type="application\/json" id="hg-stage">([\s\S]*?)<\/script>/.exec(PAGES[0].html)?.[1] ?? 'null'); } catch { cfg = null; }
  const hall = cfg?.opts?.hall ?? null, models = cfg?.models ?? {};
  try { G = JSON.parse(R?.[1] ?? 'null')?.[hall?.id] ?? null; LIFT = JSON.parse(RL?.[1] ?? 'null')?.[hall?.id] ?? null; } catch { G = LIFT = null; }
  const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : String(x));
  // (a) die Stufen im Viewer
  const sizes = Array.isArray(G?.sizes) ? G.sizes : null, step = G?.step, feld = LIFT && [LIFT.to?.[0] - LIFT.from?.[0], LIFT.to?.[1] - LIFT.from?.[1]];
  let stufen = 0;
  const formOk = !!sizes && sizes.length === GROESSEN.length && sizes.every((z, i) => Array.isArray(z) && z.length === 4 && z[0] === GROESSEN[i] && z.slice(1).every((v) => Number.isFinite(v) && v >= 0));
  if (!hall?.id || !G) fail('[24] HALL_GROW im Viewer nennt die Halle der Seite nicht: ohne ihren Eintrag gibt es keine Hangargrößen');
  else if (!formOk) fail(`[24] HALL_GROW["${hall.id}"].sizes braucht genau ${GROESSEN.length} Stufen [Name, x, y, z] in der Folge ${GROESSEN.join(', ')} (gefunden ${JSON.stringify(G.sizes ?? null)}): Ohne sie wächst die Halle wieder für jedes Schiff auf sein Maß`);
  else if (!(Number.isFinite(step) && step > 0) || !(feld?.every((v) => Number.isFinite(v) && v > 0)) || !Number.isFinite(G.clear)) fail(`[24] step, clear oder das Feld (HALL_LIFT) der Halle ${hall.id} fehlen: die Stufen sind nicht nachzurechnen`);
  else {
    sizes.forEach((z, i) => {
      const [name, x, y, zz] = z, vor = i ? sizes[i - 1] : null;
      // je Seite ganze Schritte (x und z wachsen nach beiden Seiten, y nur nach oben): sonst läuft die Textur an der Kante der gestreckten Platten versetzt weiter
      const ganz = (v, n) => Math.abs(v / (n * step) - Math.round(v / (n * step))) < 1e-9;
      if (!ganz(x, 2) || !ganz(y, 1) || !ganz(zz, 2)) fail(`[24] Stufe ${name} [${x}, ${y}, ${zz}]: x und z brauchen Vielfache von ${2 * step} m (je Seite ein ganzer Schritt von ${step} m), y von ${step} m: sonst läuft die Textur des Bodens an den Streifen versetzt weiter`);
      if (i === 0 && (x || y || zz)) fail(`[24] Stufe ${name} [${x}, ${y}, ${zz}] ist nicht die Halle ohne Zuwachs: Die kleinste Stufe ist die Halle, wie sie gebaut ist`);
      if (vor && !(x >= vor[1] && y >= vor[2] && zz >= vor[3] && x + y + zz > vor[1] + vor[2] + vor[3])) fail(`[24] Stufe ${name} [${x}, ${y}, ${zz}] ist nicht in jeder Richtung mindestens so groß wie ${vor[0]} [${vor.slice(1).join(', ')}] und in einer größer: Ein Schiff, das in ${vor[0]} nicht passt, fände auch hier keinen Platz`);
      const ist = [feld[0] + x, feld[1] + zz, G.clear + y], soll = GROESSE_FELD[name];
      if (!soll.every((v, k) => Math.abs(v - ist[k]) <= 0.02)) fail(`[24] Stufe ${name}: Feld ${f2(ist[0])} x ${f2(ist[1])} m, ${f2(ist[2])} m frei; angesehen und abgenommen sind ${soll[0]} x ${soll[1]} m und ${soll[2]} m: erst rendern und hinsehen, dann die Zahl im Tor nachziehen (GROESSE_FELD)`);
      else stufen++;
    });
  }
  // (b) jedes Schiff der Halle: Stufe der Seite gegen die Größenklasse, Stufe der Halle aus camPlan des ausgelieferten Viewers, und ob es auf dem Feld steht
  let mod = null;
  try { mod = await import(pathToFileURL(viewerFile).href); } catch (e) { fail(`[24] dist/assets/hangar-viewer.js laedt nicht als Modul (${e.message})`); }
  const zahl = { S: 0, M: 0, L: 0, XL: 0, '': 0 }, bad = [], fremd = [], hallen = new Set(), gesehen = new Map();
  let schiffe = 0, luftMin = Infinity, ohneStufe = 0;
  if (mod && formOk && feld && hall?.room) {
    const KL = new Map(JSON.parse(readFileSync(join(ROOT, 'src/data/vehicles.json'), 'utf8')).vehicles.map((v) => [v.id, v.sizeClass ?? null]));
    const { figures } = DOCK.en;
    const fps = new Map([...PAGES[0].html.matchAll(/<li data-id="([^"]+)"([^>]*)>/g)].map((m) => [m[1], (/\sdata-fp="([^"]*)"/.exec(m[2])?.[1] ?? '').split(' ').map(Number)]));
    for (const [id, e] of Object.entries(models)) {
      if (!Array.isArray(e) || e[3] !== 'halle') continue;
      const seite = e[4] ?? null, klasse = GROESSE_KLASSE[KL.get(id)] ?? null;
      if (seite !== klasse) bad.push(`${id}: die Seite gibt der Bühne die Stufe ${JSON.stringify(seite)} mit, nach seiner Größenklasse ${KL.get(id) ?? '–'} gehört es in ${JSON.stringify(klasse)} (hangarOfClass in src/lib/hangar/stage.ts, GROESSE_KLASSE hier)`);
      if (seite === null) ohneStufe++;
      // Maße wie [23]: das Größere aus Katalog und Umriss, die Höhe notfalls geschätzt
      const fig = figures.get(id) ?? {}, fp = fps.get(id) ?? [];
      const len = Math.max(fig.len ?? 0, fp[1] || 0), wid = Math.max(fig.wid ?? 0, fp[0] || 0);
      if (!(len > 0 && wid > 0)) continue;
      const hgt = fig.hgt > 0 ? fig.hgt : Math.max(3, wid / 4);
      const p = mod.camPlan(hall, { len, halfW: wid / 2, height: hgt, hangar: seite });
      if (!p || typeof p.size !== 'string' || !(p.size === '' || GROESSEN.includes(p.size)) || !Array.isArray(p.grow) || !p.grow.every(Number.isFinite)) { bad.push(`${id}: camPlan nennt keine Hangargröße (size ${JSON.stringify(p?.size)}, Zuwachs ${JSON.stringify(p?.grow)}): Die Halle rastet nicht ein`); continue; }
      schiffe++;
      zahl[p.size]++;
      gesehen.set(id, { seite, halle: p.size });
      hallen.add(p.grow.join('/'));
      const z = sizes.find((x) => x[0] === p.size);
      if (z && !p.grow.every((v, k) => v === z[k + 1])) bad.push(`${id}: Stufe ${p.size}, der Zuwachs der Halle ist aber [${p.grow.join(', ')}] statt [${z.slice(1).join(', ')}]: Die Halle steht nicht auf der Stufe`);
      if (seite && p.size !== '' && GROESSEN.indexOf(p.size) < GROESSEN.indexOf(seite)) bad.push(`${id}: die Halle steht auf ${p.size}, kleiner als seine Stufe ${seite}: Die Stufe des Schiffs ist die kleinste, die es bekommt`);
      // selbst nachgemessen, nicht dem Viewer geglaubt: mit 1 m Rand auf dem Feld, 4 m unter den Wannen
      const luft = [feld[0] + p.grow[0] - wid - 2, feld[1] + p.grow[2] - len - 2, G.clear + p.grow[1] - hgt - 4];
      luftMin = Math.min(luftMin, ...luft);
      if (!luft.every((v) => v >= -1e-6)) bad.push(`${id}: ${f2(len)} x ${f2(wid)} x ${f2(hgt)} m ragt in ${p.size || 'seiner Halle nach Maß'} über das Feld ${f2(feld[0] + p.grow[0])} x ${f2(feld[1] + p.grow[2])} m oder unter die Wannen bei ${f2(G.clear + p.grow[1])} m (Luft quer ${f2(luft[0])}, längs ${f2(luft[1])}, oben ${f2(luft[2])} m bei 1 m Rand und 4 m unter den Wannen): Es stünde über dem Rand des Aufzugs oder in den Lichtwannen`);
      const a = GROESSE_AUSNAHMEN[id];
      if (p.size !== seite && !(a && a.auf === p.size && a.von === seite)) fremd.push(`${id} (${seite ?? 'ohne Stufe'} nach Größenklasse, die Halle steht auf ${p.size || 'Maß'}; ${f2(len)} x ${f2(wid)} x ${f2(hgt)} m)`);
    }
    // Zombie-Wächter: Jede Ausnahme braucht ihren Anlass
    for (const [id, a] of Object.entries(GROESSE_AUSNAHMEN)) {
      const g = gesehen.get(id);
      if (!g) fail(`[24] Ausnahme ${id} (${a.anlass}) ohne Schiff: Es steht nicht mehr auf dem Feld oder hat keine Maße; Ausnahme in GROESSE_AUSNAHMEN streichen`);
      else if (g.halle === g.seite) fail(`[24] Ausnahme ${id} (${a.anlass}) ohne Anlass: Es steht jetzt in der Stufe seiner Größenklasse (${g.seite}); Ausnahme in GROESSE_AUSNAHMEN streichen`);
      else if (g.halle !== a.auf || g.seite !== a.von) fail(`[24] Ausnahme ${id} nennt ${a.von} auf ${a.auf || 'Maß'}, gebaut ist ${g.seite ?? 'ohne Stufe'} auf ${g.halle || 'Maß'}: Ausnahme in GROESSE_AUSNAHMEN nachziehen (mit Anlass)`);
    }
    // so viele verschiedene Hallen wie Stufen in Gebrauch, dazu je Halle nach Maß eine
    const erlaubt = GROESSEN.filter((g) => zahl[g]).length + zahl[''];
    if (hallen.size > erlaubt) bad.push(`${hallen.size} verschiedene Hallen für ${schiffe} Schiffe, mit ${GROESSEN.filter((g) => zahl[g]).length} Stufen und ${zahl['']} Hallen nach Maß dürften es höchstens ${erlaubt} sein: Die Halle wächst wieder je Schiff`);
  }
  // Abweichung von der Größenklasse ohne Eintrag: kein Schaden (die Halle
  // fasst das Schiff, die Zeile nennt die Halle), aber benannt gehört sie
  if (fremd.length) say(`    WARNUNG: ${fremd.length} Schiffe stehen nicht in der Stufe ihrer Größenklasse und nicht in GROESSE_AUSNAHMEN: ${fremd.slice(0, 4).join('; ')}${fremd.length > 4 ? '; …' : ''}. Maße im Katalog prüfen, sonst dort mit Anlass eintragen`);
  // (c) die Naht: Bühne, Controller und Seite
  const draht = [
    [viewer, /function growFor\(info\) \{[\s\S]{0,300}?const pick = growPick\(info, L, G\.s, realHall\.room\.height\);[\s\S]{0,400}?hangarTell\(info\.id \?\? null, pick\.size,[\s\S]{0,300}?return out\.fromArray\(pick\.grow\);/, 'growFor im Viewer nimmt den Zuwachs nicht mehr aus growPick oder meldet die Stufe nicht (hangarTell): Die Halle wüchse wieder je Schiff, oder die Zeile bliebe leer'],
    [viewer, /for \(let i = Math\.max\(0, s\.sizes\.findIndex\(\(z\) => z\[0\] === info\.hangar\)\); i < s\.sizes\.length; i\+\+\)/, 'growPick beginnt nicht mehr bei der Stufe des Schiffs (info.hangar): Ein Schiff der Stufe Medium, das in Small passte, stünde in Small'],
    [viewer, /id: o\.id \?\? null, hangar: o\.hangar \?\? null \};/, 'show() im Viewer gibt Id und Stufe des Schiffs nicht mehr in die Maße (info.id, info.hangar)'],
    [viewer, /onHangar\(fn\) \{ hangarFn = fn; if \(hangarNow\) fn\(\{ \.\.\.hangarNow \}\); \}/, 'der Viewer bietet onHangar nicht mehr an'],
    [viewer, /\[null, t\.maker, t\.name, t\.role, t\.hangar\]\.forEach\(/, 'das Hologramm über dem Schiff zeigt die Zeile der Hangargröße nicht mehr (t.hangar)'],
    [ctrl, /const \[glb, tex, maker, ort, hangar\] = stageCfg\.models\[id\];[\s\S]{0,900}?viewer\.show\(glb, \{ maker, tex, ort, id, hangar, label: labelOf\(id\), sitz: startSitz \}\)/, 'der Controller gibt show() die Stufe des Schiffs nicht mehr mit (models[id][4]): Jedes Schiff bekäme die kleinste Halle, die es fasst'],
    [ctrl, /v\.onHangar\?\.\(onHangar\);/, 'der Controller hört nicht mehr auf onHangar: Die Zeile der Hangargröße bliebe leer'],
    [ctrl, /function onHangar\(e\) \{[\s\S]{0,300}?grOf\.set\(e\.id, e\);[\s\S]{0,200}?paintGr\(\);\s*viewer\?\.label\?\.\(e\.id, labelOf\(e\.id\)\);/, 'onHangar im Controller schreibt die Zeile nicht mehr in den Titelblock und ins Hologramm'],
    [ctrl, /role: txt\('\.hg-role'\), hangar: grText\(id\) \};/, 'labelOf im Controller gibt dem Hologramm die Hangargröße nicht mehr mit'],
    // Hallenwechsel ohne Neuladen (14.11.2026): eigene Halle je Stufe, die Bühne wird umgebaut
    [ctrl, /if \(hallNow && hallWant && hallWant !== hallNow && buehneNeu\) \{ umbauen\(\); return; \}/, 'ein Schiff einer anderen Stufe baut die Bühne nicht mehr um (viewerShow): Es stünde in der Halle der vorigen Stufe'],
    [ctrl, /viewer = null;\s*halter\.ab\(\);[\s\S]{0,500}?const roh = await buehneNeu\(halle\);\s*viewer = halter\.auf\(roh\);/, 'der Umbau baut die alte Bühne nicht mehr ab, bevor die neue lädt (umbauen): zwei Hallen zugleich im Grafikspeicher'],
    [ctrl, /ab\(\) \{ const b = cur; cur = null; b\?\.dispose\(\); \}/, 'der Stellvertreter der Bühne baut die alte nicht mehr ab (halter.ab): Sie zeichnete und lüde hinter der neuen weiter'],
    [ctrl, /const verloren = \(\) => main\.dataset\.lost === 'on';[\s\S]{0,300}?for \(;;\) \{[\s\S]{0,700}?if \(verloren\(\)\) \{ umbauAus\(\); return; \}[\s\S]{0,1800}?if \(verloren\(\)\) \{ umbauAus\(\); return; \}\s*\}\s*viewer = null;\s*halter\.ab\(\);/, 'der Umbau fragt nicht mehr vor jedem Durchgang und vor dem Abbau, ob die Bühne ihren Zeichenkontext verloren hat (verloren in umbauen): Unter der Meldung entstünde eine neue Bühne, und die Seite lüde nie neu'],
    [ctrl, /if \(k === 'setSound'\) antwort\.set\('sound', \{ \.\.\.antwort\.get\('sound'\), on: !!a\[0\] \}\);\s*if \(!cur\) return antwort\.get\(k\);/, 'der Stellvertreter der Bühne führt die Antwort von sound() nicht mehr mit setSound mit (buehnenHalter): Während eines Hallenwechsels ließe sich der Ton an-, aber nicht wieder ausschalten'],
    [viewer, /dispose\(\) \{\s*if \(tot\) return;\s*tot = true;[\s\S]{0,400}?lostFn = frameFn = progressFn = qualityFn = walkFn = placeFn = hangarFn = stAct = holo\.onShow = null;/, 'eine abgebaute Bühne meldet der Seite weiter (dispose): Der Kontext, den sie selbst aufgibt, zählte beim Hallenwechsel als Abbruch'],
    [viewer, /renderer\.forceContextLoss\(\);\s*renderer\.dispose\(\);/, 'dispose gibt den Zeichenkontext nicht mehr auf oder lässt dem Renderer seine Tabellen: Der Grafikspeicher der alten Halle bliebe belegt, während die neue lädt'],
    // Abbau mitten im Laden (14.11.2026, dritte Runde des Reviews an PR #371): Was die alte Bühne noch tut, endet an ihrer nächsten Pause
    [viewer, /const rast = async \(\) => \{ await nextTask\(\); if \(tot\) await nieMehr\(\); \};/, 'die Pause der Bühne fragt nicht mehr, ob sie abgebaut ist (rast): Was beim Hallenwechsel noch rechnet oder hochlädt, arbeitete am aufgegebenen Renderer weiter'],
    [viewer.slice(Math.max(0, viewer.indexOf('export async function initHangar('))), /^(?![\s\S]*(?:slicer\(\d+, nextTask\)|await nextTask\(\)(?!; if \(tot\))|yieldToBrowser))[\s\S]*?slicer\(12, rast\)/, 'in der Bühne pausiert wieder etwas mit der bloßen Pause (nextTask, yieldToBrowser statt rast): Diese Schleife liefe nach dem Abbau der Bühne weiter'],
    [viewer, /const takt = \(\) => \{\s*if \(tot\) return;[\s\S]{0,300}?if \(mats\.size\) setTimeout\(takt, 10\); else fertig\(\);[\s\S]{0,4000}?try \{ for \(const m of renderer\.compile\(teil, camera, welt\)\) mats\.add\(m\); \} finally \{ renderer\.setRenderTarget\(prev\); \}\s*if \(performance\.now\(\) - t > 8\) \{ await rast\(\); t = performance\.now\(\); \}\s*\}\s*await fertigUebersetzt\(mats\);/, 'das Warten auf die Übersetzung endet nicht mehr mit dem Abbau (fertigUebersetzt, takt), oder das Übersetzen in Häppchen pausiert nicht mehr mit rast (compileFor, seit 23.11.2026): Beim Hallenwechsel fragte die alte Bühne ihre Programme alle 10 ms für immer weiter ab'],
    [viewer, /^(?![\s\S]*renderer\.compileAsync\()[\s\S]*?fertigUebersetzt/, 'der Viewer wartet wieder mit compileAsync von three.js auf seine Programme: Dessen Abfrage hat kein Ende, wenn die Bühne währenddessen abgebaut wird'],
    [viewer, /const fetchGltf = \(url, key = 'ship', guess = 8e6, my = null\) => \(tot \? nieMehr\(\) :/, 'eine abgebaute Bühne lädt weiter Modelle (fetchGltf): Sie baute in eine Szene, die es nicht mehr gibt'],
    // Bilder (15.11.2026, vierte Runde desselben Reviews): Was der Abbau abbricht, fällt nicht mehr auf sein WebP zurück
    [viewer, /const pause = slicer\(ms, \(\) => \(fabrik\.buehne\?\.rast \?\? nextTask\)\(\)\);\s*const ende = \(\) => !!fabrik\.buehne\?\.tot\(\);[\s\S]{0,1600}?const bild = \(\) => \{\s*if \(ende\(\)\) return nie\(\);[\s\S]{0,1200}?\.then\(\(blob\) => \{\s*if \(ende\(\)\) return nie\(\);[\s\S]{0,800}?\.then\(async \(bitmap\) => \{\s*if \(ende\(\)\) \{ bitmap\.close\?\.\(\); return nie\(\); \}[\s\S]{0,1500}?\.then\(\(z\) => \{\s*if \(ende\(\)\) \{ z\?\.t\.dispose\(\); return nie\(\); \}\s*if \(!z\) return bild\(\);/, 'die Bilder einer abgebauten Bühne laufen weiter (embeddedImages fragt die Bühne nicht mehr vor dem Abruf, vor und nach dem Auspacken und nach dem Zwilling): Jeder Zwilling, den der Abbau abbricht, käme neben der neuen Halle noch einmal aus dem WebP'],
    [viewer, /images\.buehne = \{ rast, tot: \(\) => tot, signal: abbau\.signal \};[\s\S]*?dispose\(\) \{\s*if \(tot\) return;\s*tot = true;\s*abbau\.abort\(\);/, 'die Bühne nennt sich dem Loader ihrer Bilder nicht mehr oder bricht beim Abbau nicht mehr ab, was er holt (images.buehne, abbau.abort in dispose): Die Fragen in embeddedImages liefen leer'],
    // fünfte Runde (15.11.2026): Am Telefon wartet das Auspacken im Limiter; die Frage steht deshalb in decode() selbst und am Anfang jedes Bildes
    [viewer, /const decode = \(\) => \(ende\(\) \? nie\(\) : createImageBitmap\(blob, \{ \.\.\.loader\.options, colorSpaceConversion: 'none' \}\)\.then\(\(b\) => \{ if \(!ende\(\)\) return b; b\.close\(\); return nie\(\); \}\)\);\s*if \(!gate\) return decode\(\);\s*return gate\(async \(\) => \{\s*const big = await decode\(\),/, 'am Telefon arbeitet eine abgebaute Bühne die Schlange ihrer Bilder weiter ab (decode in embeddedImages fragt die Bühne nicht mehr, wenn der Limiter das Bild an die Reihe lässt, oder nicht mehr nach dem Auspacken): Was beim Abbau im Limiter wartete, würde neben der neuen Halle Bild für Bild ausgepackt und verkleinert'],
    [viewer, /parser\.loadImageSource = \(i, loader\) => \{\s*if \(ende\(\)\) return nie\(\);\s*const def = parser\.json\.images\[i\];/, 'eine abgebaute Bühne beginnt wieder Bilder (loadImageSource in embeddedImages fragt die Bühne nicht mehr als Erstes): Für ein Modell, das erst nach dem Abbau ankommt, rechnete sie die Kennung jedes Bildes aus dessen Bytes'],
    // sechste Runde (15.11.2026): Was von außen in die Bühne kommt, endet an lebt(); die Quellen selbst zählt QUELLE unten
    [viewer, /const lebt = \(p\) => Promise\.resolve\(p\)\.then\(\(v\) => \(tot \? nieMehr\(\) : v\), \(e\) => \{ if \(tot\) return nieMehr\(\); throw e; \}\);/, 'lebt() fragt nicht mehr, ob die Bühne abgebaut ist: Was über die Leitung, als Modul oder nach einer Frist ankommt, liefe in einer abgebauten Bühne weiter (Antwort wie Fehler)'],
    [viewer, /const sleep = \(ms\) => lebt\(new Promise\(\(r\) => setTimeout\(r, ms\)\)\);/, 'die Frist der Bühne (sleep) geht nicht mehr durch lebt(): Ein Schiff, das auf seine Halle wartet, machte Sekunden nach dem Abbau in der abgebauten Bühne weiter'],
    [viewer, /const probe = await probeReady;[\s\S]{0,400}?if \(tot\) \{ probe\?\.tex\.dispose\(\); await nieMehr\(\); \}\s*if \(probe\) useHallProbe\(probe\);\s*else \{ await envVorab\(\); await captureHallEnv\(true\); \}/, 'nach dem Warten auf die Spiegelungssonde fragt die Halle nicht mehr, ob die Bühne abgebaut ist (loadRealHall): Sie nähme am aufgegebenen Renderer eine Umgebungskugel auf, und das Bild der Sonde bliebe liegen'],
    [viewer, /let kontextWeg = 0;\s*renderer\.domElement\.addEventListener\('webglcontextlost', \(\) => \{ kontextWeg\+\+; \}\);[\s\S]*?if \(lostFn\) lostFn\(lost\);\s*else if \(tot\) return;\s*else if \(lost\) lostOffen = \[true\];\s*else lostOffen\?\.push\(false\);[\s\S]{0,400}?if \(kontextWeg\) \{ texQuiet = true; lostSag\(true\); if \(!renderer\.getContext\(\)\.isContextLost\(\)\) lostSag\(false\); \}/, 'die Bühne merkt sich einen Kontextverlust nicht mehr, solange niemand zuhört (kontextWeg, lostSag, lostOffen): Was während ihres Aufbaus verloren geht, erführe die Seite nie'],
    [viewer, /onLost\(fn\) \{\s*lostFn = fn;\s*if \(!fn \|\| !lostOffen\) return;\s*const was = lostOffen;\s*lostOffen = null;\s*queueMicrotask\(\(\) => \{ for \(const lost of was\) if \(lostFn === fn\) fn\(lost\); \}\);/, 'onLost reicht dem Horcher nicht mehr nach, was vor ihm geschah: Nach einem Kontextverlust während des Hallenwechsels stünde die Seite ohne Meldung vor einer leeren Bühne und lüde auch bei der Rückkehr des Kontexts nicht neu'],
    [ctrl, /for \(;;\) \{[\s\S]{0,700}?await null;\s*if \(verloren\(\)\) \{ umbauAus\(\); return; \}\s*const halle = hallOf\(wunsch\);/, 'der Umbau wartet vor einem Durchgang nicht mehr ab, was die Bühne dem Horcher nachreicht (await null vor der Frage nach dem verlorenen Kontext in umbauen): Verlöre die neue Bühne ihren Zeichenkontext während ihres Aufbaus und verlangte das inzwischen gewählte Schiff wieder eine andere Halle, baute der nächste Durchgang sie ab, bevor Seite und Wächter davon erfahren'],
    [viewer, /lostFn = frameFn = progressFn = qualityFn = walkFn = placeFn = hangarFn = stAct = holo\.onShow = null;[\s\S]{0,400}?clearTimeout\(ktxStat\.timer\); clearTimeout\(texStat\.timer\); clearTimeout\(geoStat\.timer\);/, 'eine abgebaute Bühne schreibt ihre verzögerten Zeilen weiter auf die Konsole (clearTimeout in dispose): check:hangar-shader zählte sie nach einem Hallenwechsel zur neuen Bühne'],
    // Material der Industrie-Hallen (HALL_FEST): Namen <Datei>_mtl_<Teil>, Schnitt nach dem Alpha der Karte
    [viewer, /if \(!sticker && \(fest \? \/_mtl_\.\*glow\/i : \/light\|glow\/i\)\.test\(m\.name\) && !\/glass\/i\.test\(m\.name\) && m\.map\) \{/, 'in den Industrie-Hallen leuchtet wieder jedes Material, dessen Datei „light“ heißt (Leuchtregel der Halle ohne fest): Gehäuse, Lack und Gummi der Lampen stünden als helle Flächen im Raum'],
    [viewer, /&& !sticker && !\(m\.alphaTest > 0\) && !\/decal\|logo\|glow\|leak\/i\.test\(m\.name\)\) \{ boxProject\(m, us\.mPerUv\);/, 'Material, das nach Alpha schneidet, bekommt wieder die Würfellage (boxProject ohne !(m.alphaTest > 0)): Der Pfeil am Tor der Large-Halle zerfiele in Bruchstücke'],
    // das Wort unter dem Ladebalken: Der Umbau dauert so lang wie ein erstes Laden, darunter steht das alte Bild still
    [ctrl, /async function umbauen\(\) \{[\s\S]{0,1500}?loadEl\.dataset\.umbau = '';\s*loadEl\.hidden = false;/, 'der Umbau nennt sich unter dem Ladebalken nicht mehr beim Wort (loadEl.dataset.umbau in umbauen): Die Seite stünde beim Hallenwechsel still, ohne zu sagen, warum'],
    [ctrl, /function standbildWeg\(sofort = false\) \{[\s\S]{0,200}?delete loadEl\.dataset\.umbau;\s*const el = standbild;\s*if \(!el\) return;/, 'das Wort des Hallenwechsels geht nicht mehr mit dem Standbild (standbildWeg, vor der Frage nach dem Bild): Es stünde über dem nächsten Schiffswechsel, oder bliebe ohne Standbild für immer'],
    // erstes Bild nach dem Umbau (20.11.2026): Die neue Bühne wartet mit dem Schiff auf ihre Halle, das Standbild der alten deckt die Lücke
    [ctrl, /buehneNeu = leicht \? null : \(h\) => bauen\(\{ hall: h, wechsel: true \}\);/, 'der Umbau sagt der neuen Bühne nicht mehr, dass sie für einen Hallenwechsel entsteht (bauen ohne wechsel): Nach 6 s stünde das Schiff allein auf Schwarz, bis die Halle nachkommt'],
    [viewer, /const WECHSEL = REAL && opts\.wechsel === true;[\s\S]*?await Promise\.race\(\[hallSettled, sleep\(o\.sitz && LEIT \? SITZ_FRIST : 6000\)\]\);\s*(?:\/\/[^\n]*\n\s*)*if \(WECHSEL && !\(o\.sitz && LEIT\) && !realHall && !hallFailed\) await Promise\.race\(\[hallSettled, sleep\(SITZ_FRIST - 6000\)\]\);/, 'das erste Bild einer Bühne, die für einen Hallenwechsel entstand, wartet nicht mehr auf die Halle (WECHSEL in showShip): Das Standbild ginge mit dem Schiff, und die Carrack stünde 8 bis 16 s allein auf Schwarz'],
  ];
  let verdrahtet = 0;
  for (const [text, re, was] of draht) { if (re.test(text)) verdrahtet++; else fail(`[24] ${was}`); }
  // Quellen der Bühne (15.11.2026, sechste Runde): Jede Stelle im Rumpf von initHangar, an der etwas von außen
  // kommt (Leitung, Modul, Bild, Schrift), steht in einem Aufruf von lebt(…). Sechs Runden lang fand das
  // Review je eine andere Fortsetzung, die nach dem Abbau der Bühne weiterlief; gefragt wird deshalb an der
  // Quelle, und eine neue Quelle ohne lebt() reißt hier. Ausnahmen sind benannt und tragen ihren Anlass. Eine
  // Ausnahme gilt genau einer Quelle und hängt an deren Knoten im Syntaxbaum (knoten: so beginnt der Text der
  // Quelle selbst), nicht an der Zeile: Bis zur neunten Runde des Reviews galt jeder weitere Abruf auf der Zeile
  // einer Ausnahme mit. umfeld: was auf der Zeile der Quelle außerdem stehen muss, wo der Anlass daran hängt.
  // Deckt eine Ausnahme keine Quelle mehr oder mehr als eine, reißt das Tor ebenfalls.
  const rumpf = viewer.slice(Math.max(0, viewer.indexOf('export async function initHangar(')));
  const QUELLE_OHNE = [
    { knoten: "import('three/addons/loaders/KTX2Loader.js')", umfeld: "ktxLoader ??= import('three/addons/loaders/KTX2Loader.js')", anlass: 'ktxTot ersetzt den Loader beim Abbau durch null' },
    // das Wort des Abrufs steht für sich: Mit der Klammer dahinter läse verify:wiring es in diesem Skript als Griff ins Netz
    { knoten: 'fetch' + "(`${KTX_ORT}${id}.ktx2?v=${KTX_V}`, { credentials: 'same-origin', signal: ktxWach.ab.signal })", anlass: 'ktxTot bricht die Anfrage beim Abbau ab' },
    { knoten: "(key === 'hall' ? hallBildLoader : HALL_FILES.has(key) ? hallLoader : loader).load(url, (g) => { if (!tot) resolve(g); }", anlass: 'fetchGltf fragt tot selbst, davor und bei der Ankunft' },
    { knoten: 'createImageBitmap(renderer.domElement)', umfeld: 'try { bild = await createImageBitmap(renderer.domElement); } catch { return null; }', anlass: 'still() antwortet der Seite und fragt tot gleich danach' },
  ];
  // Gezählt wird am Syntaxbaum (scripts/lib/buehnen-quellen.mjs): Eine Quelle ist geschützt, wenn sie in einem
  // Argument eines Aufrufs von lebt steht. Die Zählung über Zeilen und Klammern davor ließ sich zweimal täuschen
  // (siebte Runde des Reviews: ein lebt( daneben; eine Klammer in einer Zeichenkette). Liest der Baum den Viewer
  // nicht ganz, ist nichts gezählt, und das Tor reißt.
  const zaehlung = buehnenQuellen(viewer);
  for (const f of zaehlung.fehler.slice(0, 3)) fail(`[24] dist/assets/hangar-viewer.js: die Zählung der Quellen liest den Viewer nicht ganz (${f}): Was der Syntaxbaum nicht kennt, ist nicht gezählt`);
  let quellen = 0, quellenOhne = 0;
  const gedeckt = QUELLE_OHNE.map(() => 0);
  for (const q of zaehlung.quellen) {
    if (q.geschuetzt) { quellen++; continue; }
    const i = QUELLE_OHNE.findIndex((a) => q.knoten.startsWith(a.knoten) && (!a.umfeld || q.text.includes(a.umfeld)));
    if (i >= 0) { gedeckt[i]++; quellenOhne++; }
    else fail(`[24] dist/assets/hangar-viewer.js: eine Quelle der Bühne geht nicht durch lebt() („${q.knoten.replace(/\s+/g, ' ').slice(0, 70)}“ in Zeile ${q.zeile}: „${q.text.trim().slice(0, 110)}“): Kommt sie nach dem Abbau an, arbeitet die abgebaute Bühne neben der neuen Halle weiter. In lebt(…) fassen, oder die Ausnahme in QUELLE_OHNE benennen`);
  }
  QUELLE_OHNE.forEach((a, i) => {
    if (!gedeckt[i]) fail(`[24] die Ausnahme von lebt() „${a.knoten.slice(0, 60)}…“ (${a.anlass}) hat ihren Anlass verloren: Keine ungeschützte Quelle im Rumpf von initHangar beginnt mehr so${a.umfeld ? ', oder sie steht nicht mehr in ihrem Umfeld' : ''}. Ausnahme streichen oder an der neuen Stelle neu begründen`);
    else if (gedeckt[i] > 1) fail(`[24] die Ausnahme von lebt() „${a.knoten.slice(0, 60)}…“ (${a.anlass}) deckt ${gedeckt[i]} Quellen der Bühne: Eine Ausnahme gilt einer Stelle. Die weitere Quelle in lebt(…) fassen, oder eigens benennen und begründen`);
  });
  if (!/if \(tot\) \{ bild\.close\(\); return null; \}/.test(rumpf)) fail('[24] still() fragt nach dem Standbild nicht mehr, ob die Bühne abgebaut ist (if (tot) { bild.close(); return null; }): Die Ausnahme von lebt() gilt nur mit dieser Frage');
  sollIst(`Quellen der Bühne hinter lebt() >= ${GROESSE.quellen}, jede weitere benannt`, `${quellen} hinter lebt(), ${quellenOhne} benannte Ausnahmen (${QUELLE_OHNE.length} Stellen)`);
  if (quellen < GROESSE.quellen) fail(`[24] nur ${quellen} Quellen der Bühne hinter lebt() gefunden (Klinke ${GROESSE.quellen}): Liest die Suche den Rumpf von initHangar nicht mehr, oder sind Quellen aus der Bühne gewandert?`);
  // Wörter der Zeile je Sprache: alle da, die mit Maßen tragen ihre Platzhalter, und Deutsch ist nicht Englisch
  let worte = 0;
  const wort = PAGES.map((page) => {
    const tag = /<span data-msg="gr"([^>]*)>/.exec(page.html)?.[1] ?? null, o = {};
    if (tag === null) fail(`[24] ${page.file}: die Wörter der Hangargröße fehlen (#hgx-msg [data-msg="gr"])`);
    for (const k of ['s', 'm', 'l', 'xl', 'own', 'feld', 'frei']) {
      o[k] = (new RegExp(`\\sdata-${k}="([^"]*)"`).exec(tag ?? '')?.[1] ?? '').trim();
      if (tag !== null && !o[k]) fail(`[24] ${page.file}: data-${k} der Hangargröße ist leer`);
      else if (tag !== null) worte++;
    }
    if (tag !== null && !['{w}', '{l}'].every((x) => o.feld.includes(x))) fail(`[24] ${page.file}: data-feld („${o.feld}“) trägt nicht {w} und {l}: Die Zeile nennte das Feld nicht`);
    if (tag !== null && !['{w}', '{l}', '{h}'].every((x) => o.frei.includes(x))) fail(`[24] ${page.file}: data-frei („${o.frei}“) trägt nicht {w}, {l} und {h}`);
    // das Wort des Hallenwechsels unter dem Ladebalken (umbauen, .hg-load[data-umbau] em)
    o.umbau = (/<div class="hg-load" id="hg-load" hidden>[\s\S]{0,300}?<em>([^<]*)<\/em><\/div>/.exec(page.html)?.[1] ?? '').trim();
    if (!o.umbau) fail(`[24] ${page.file}: das Wort des Hallenwechsels fehlt unter dem Ladebalken (#hg-load em): Beim Wechsel der Halle stünde das alte Bild still, ohne zu sagen, warum`);
    else worte++;
    if (!/\.hg-load em\{display:none\}/.test(page.html) || !/\.hg-load\[data-umbau\] em\{display:block/.test(page.html)) fail(`[24] ${page.file}: das Wort des Hallenwechsels ist nicht mehr an data-umbau gebunden (.hg-load em verborgen, .hg-load[data-umbau] em sichtbar): Es stünde bei jedem Schiffswechsel oder nie`);
    if (!/<header class="hg-title">[\s\S]{0,4000}?<p class="hg-role hg-gr" id="hgx-gr" hidden><\/p>[\s\S]{0,200}?<div class="hgx-actions"/.test(page.html)) fail(`[24] ${page.file}: die Zeile #hgx-gr steht nicht mehr leer und verborgen im Titelblock (.hg-title, vor der Knopfreihe): Ohne Hologramm und für Vorleser fehlte die Hangargröße`);
    return o;
  });
  for (const k of ['s', 'm', 'l', 'xl', 'own', 'frei']) if (wort[0][k] && wort[0][k] === wort[1][k]) fail(`[24] data-${k} der Hangargröße lautet deutsch wie englisch („${wort[0][k]}“): vergessene Übersetzung`);
  if (wort[0].umbau && wort[0].umbau === wort[1].umbau) fail(`[24] das Wort des Hallenwechsels lautet deutsch wie englisch („${wort[0].umbau}“): vergessene Übersetzung`);
  for (const t of bad.slice(0, 12)) fail(`[24] ${t}`);
  if (bad.length > 12) fail(`[24] … und ${bad.length - 12} weitere Befunde an den Hangargrößen`);
  sollIst(`${GROESSEN.length} Stufen mit den abgenommenen Maßen; Schiffe der Halle >= ${GROESSE.schiffe}, jedes auf dem Feld seiner Halle, nie kleiner als seine Stufe; Small >= ${GROESSE.S}, Medium >= ${GROESSE.M}, Large >= ${GROESSE.L}, Extra Large >= ${GROESSE.XL}; Abweichungen von der Größenklasse nur benannt (${Object.keys(GROESSE_AUSNAHMEN).length}); Naht >= ${GROESSE.draht} Stellen, Wörter >= ${GROESSE.worte}`,
    `${stufen} Stufen, ${schiffe} Schiffe (${zahl.S} Small, ${zahl.M} Medium, ${zahl.L} Large, ${zahl.XL} Extra Large, ${zahl['']} nach Maß; ${ohneStufe} ohne Stufe von der Seite), ${hallen.size} verschiedene Hallen, knappste Luft ${Number.isFinite(luftMin) ? luftMin.toFixed(2) : '—'} m, ${bad.length} Befunde, ${fremd.length} unbenannte Abweichungen, Naht ${verdrahtet} von ${draht.length}, ${worte} Wörter`);
  if (mod && formOk) {
    if (schiffe < GROESSE.schiffe) fail(`[24] nur ${schiffe} Schiffe der Halle gerechnet (Klinke ${GROESSE.schiffe}): lädt der Viewer nicht, fehlt #hg-stage oder nennt das Dock keine Maße mehr?`);
    for (const g of GROESSEN) if (zahl[g] < GROESSE[g]) fail(`[24] nur ${zahl[g]} Schiffe in der Stufe ${g} (Klinke ${GROESSE[g]}): Fällt die Größenklasse im Katalog weg, oder rastet die Halle anders ein?`);
  }
  if (verdrahtet < GROESSE.draht) fail(`[24] nur ${verdrahtet} Stellen der Naht geprüft (Klinke ${GROESSE.draht})`);
  if (worte < GROESSE.worte) fail(`[24] nur ${worte} Wörter der Hangargröße auf den Seiten (Klinke ${GROESSE.worte})`);
  ist.grStufen = stufen; ist.grSchiffe = schiffe; ist.grZahl = zahl; ist.grHallen = hallen.size; ist.grDraht = verdrahtet; ist.grWorte = worte; ist.grQuellen = quellen;
}

say('\n[25] Schild: Serie der Werkstatt gleich dem Schildwert, die Bucht sagt, wie viele laufen');
// UX-Pruefung P19: Werkstatt und Loadout zaehlten jeden Generator (Prospector
// 6.480 statt 4.320 HP). Seit #441 rechnen sie mit shieldAct aus
// /hangar-layouts.json (ein Raumschiff nutzt hoechstens zwei, Zaehlregel D-20
// wie im Schiffsblatt); die Bucht nennt dieselbe Zahl („2 von 3 laufen“).
// Sperrklinken (Grundsatz 5), Startwerte aus dem Bau am 24.11.2026.
// Seit 28.11.2026 jede Bucht, deren Schiff einen Schild hat, mit Schildslot:
// 21 Bodenfahrzeuge und der X1 Force fehlten, ihre Generatoren haben
// Groesse 0 und fielen in src/lib/hangar/layouts.ts heraus.
// schiffe am 28.11.2026 von 188 auf 210 (dieselben 22 Fahrzeuge).
const SCHILD = { schiffe: messwert50(210, 206), mehr: 31, buchtSchiffe: messwert50(212, 208) };
{
  const wsFile = join(DIST, 'assets', 'hangar-layouts.js');
  let lib = null;
  try { lib = await import(pathToFileURL(wsFile).href); } catch (e) { fail(`[25] dist/assets/hangar-layouts.js laedt nicht als Modul (${e.message})`); }
  const lf = join(DIST, 'hangar-layouts.json');
  const ld = existsSync(lf) ? JSON.parse(readFileSync(lf, 'utf8')) : {};
  const act = ld.shieldAct;
  if (!act || typeof act !== 'object') fail('[25] dist/hangar-layouts.json traegt kein shieldAct: Werkstatt und Loadout zaehlten wieder jeden Generator');
  const schiffswert = new Map(JSON.parse(readFileSync(join(ROOT, 'src/data/vehicles.json'), 'utf8')).vehicles.map((v) => [v.id, v.shieldHp]));
  let schiffe = 0, mehr = 0, buchten = 0;
  const bad = [], ohneSerie = [], gesamt = new Map();
  if (lib && (typeof lib.groupTotals !== 'function' || typeof lib.shipSlots !== 'function' || typeof lib.activeShields !== 'function')) {
    fail('[25] dist/assets/hangar-layouts.js liefert groupTotals, shipSlots und activeShields nicht mehr');
    lib = null;
  }
  if (lib && act) {
    for (const [id, rows] of Object.entries(ld.ships ?? {})) {
      const slots = lib.shipSlots(rows).filter((x) => x.group === 'shield');
      if (!slots.length) continue;
      const n = slots.reduce((a, x) => a + x.count, 0);
      gesamt.set(id, n);
      // Ohne Serienteil an einem Generator hat die Werkstatt keine Serie zu
      // summieren; das ist eine Luecke der Teileliste, kein Widerspruch der
      // Regel. Gezaehlt und genannt, die Klinke haelt den Rest.
      if (slots.some((x) => !ld.items?.[x.stock])) { ohneSerie.push(id); continue; }
      schiffe++;
      if (act[id]) mehr++;
      const serie = lib.groupTotals(slots, {}, ld.items ?? {}, null, null, act[id] ?? 0).get('shield')?.stock ?? 0;
      const soll = schiffswert.get(id);
      if (typeof soll !== 'number') bad.push(`${id}: ${n} Generatoren in der Werkstatt, aber kein Schildwert des Schiffs`);
      else if (Math.abs(serie - soll) > 0.5) bad.push(`${id}: in Serie ${serie} HP aus ${n} Generatoren (${act[id] ? `es laufen ${act[id]}` : 'alle zaehlen'}), das Schiff ${soll} HP`);
    }
    // Die Bucht: der Zusatz an der Schildsumme genau dort, wo shieldAct steht,
    // mit beiden Zahlen der Werkstatt („2 von 3 laufen“ / „2 of 3 running“).
    // Fehlt die Schildgruppe einer Bucht, deren Schiff laufende Generatoren
    // hat, ist das ebenso ein Befund wie ein falscher Zusatz.
    for (const lang of ['en', 'de']) {
      for (const b of BAYS[lang]) {
        const html = readFileSync(join(DIST, b.file), 'utf8');
        const i = html.indexOf('data-g="shield"');
        const a = act[b.name] ?? 0;
        const m = gesamt.get(b.name);
        if (i < 0) {
          if (a) bad.push(`${b.file}: keine Schildgruppe, obwohl in der Werkstatt ${a} von ${m ?? '?'} Generatoren laufen`);
          continue;
        }
        buchten++;
        const kopf = html.slice(i, html.indexOf('</h3>', i));
        const zusatz = /<small> · ([^<]*)<\/small>/.exec(kopf)?.[1] ?? null;
        const z = zusatz ? /^(\d+)\D+(\d+)\D*$/.exec(zusatz) : null;
        if (!a && zusatz) bad.push(`${b.file}: Zusatz „${zusatz}“ an der Schildsumme, aber in der Werkstatt zaehlen alle Generatoren`);
        else if (a && !zusatz) bad.push(`${b.file}: es laufen ${a} von ${m ?? '?'} Generatoren, die Bucht sagt es nicht`);
        else if (a && (!z || Number(z[1]) !== a || Number(z[2]) !== m)) bad.push(`${b.file}: Zusatz „${zusatz}“, in der Werkstatt laufen ${a} von ${m ?? '?'}`);
      }
    }
  }
  // Jede Bucht, deren Schiff einen Schild hat (vehicles.json shieldHp), hat in
  // der Werkstatt einen Schildslot. Sonst zeigten Uebersicht und Schiffsblatt
  // einen Schild, den Hangar und Loadout weder summieren noch tauschen.
  const mitSchild = [...new Set(BAYS.en.map((b) => b.name))].filter((id) => (schiffswert.get(id) ?? 0) > 0);
  const ohneSlot = mitSchild.filter((id) => !(ld.ships?.[id] ?? []).some((r) => r[1] === 'shield'));
  for (const id of ohneSlot.slice(0, 8)) fail(`[25] ${id}: das Schiff hat ${schiffswert.get(id)} HP Schild, die Werkstatt keinen Schildslot. Passt die Groesse des Generators (minSize, Groesse 0 bei Bodenfahrzeugen) oder sein Name nicht zum Katalog (src/lib/hangar/layouts.ts)?`);
  if (ohneSlot.length > 8) fail(`[25] … und ${ohneSlot.length - 8} weitere Schiffe mit Schild ohne Schildslot`);
  say(`    Buchten mit Schild am Schiff: ${mitSchild.length}   davon ohne Schildslot in der Werkstatt: ${ohneSlot.length}`);
  sollIst(`Buchten mit Schild am Schiff >= ${SCHILD.buchtSchiffe}, ohne Schildslot 0`, `${mitSchild.length}, ${ohneSlot.length}`);
  if (BAYS.en.length && mitSchild.length < SCHILD.buchtSchiffe) fail(`[25] nur ${mitSchild.length} Buchten, deren Schiff einen Schild hat (Klinke ${SCHILD.buchtSchiffe}): liest das Tor die Buchten und vehicles.json noch?`);
  ist.schildBuchten = mitSchild.length;
  for (const t of bad.slice(0, 8)) fail(`[25] ${t}: Hangar, Loadout und Schiffsblatt zeigten verschiedene Zahlen. activeShields und shieldAct (assets/hangar-layouts.js, src/lib/hangar/layouts.ts) oder bay.ts pruefen`);
  if (bad.length > 8) fail(`[25] … und ${bad.length - 8} weitere`);
  say(`    Schiffe mit Generatoren: ${schiffe}   davon mit mehr, als laufen: ${mehr}   Buchten mit Schild (EN, DE): ${buchten}   abweichend: ${bad.length}   ohne Serienteil (nicht geprüft): ${ohneSerie.length}${ohneSerie.length ? ` (${ohneSerie.join(', ')})` : ''}`);
  sollIst(`Schiffe >= ${SCHILD.schiffe}, mit mehr Generatoren, als laufen, >= ${SCHILD.mehr}, abweichend 0`, `${schiffe}, ${mehr}, ${bad.length}`);
  if (lib && schiffe < SCHILD.schiffe) fail(`[25] nur ${schiffe} Schiffe mit Schildgeneratoren in dist/hangar-layouts.json (Klinke ${SCHILD.schiffe})`);
  if (lib && mehr < SCHILD.mehr) fail(`[25] nur ${mehr} Schiffe mit mehr Generatoren, als laufen (Klinke ${SCHILD.mehr}): prüft das Tor die Regel noch, wo sie zählt?`);
  ist.schildSchiffe = schiffe; ist.schildMehr = mehr;
}

say('\n[26] Mining-Laser: eigene Gruppe in jeder Bucht, keine Pilotenwaffe');
// UX-Pruefung P20: Der Bergbaulaser der Prospector stand unter den
// Pilotenwaffen, die Turm-Laser der Mole unter den bemannten Tuermen. Die
// Regel ist die des Datenblatts (src/lib/shipFacts.ts isMiningLaser); das Tor
// liest sie aus den Serienteilen und prueft jede ausgelieferte Bucht dagegen.
// Klinke aus dem Bau am 24.11.2026.
const MINING = { schiffe: 8, ports: 10 };
{
  const facts = readFileSync(join(ROOT, 'src/lib/shipFacts.ts'), 'utf8');
  const REGEL = ['/^mining_laser/i', '/\\bmining laser\\b/i'];
  const fehlt = REGEL.filter((r) => !facts.includes(r));
  if (fehlt.length) fail(`[26] src/lib/shipFacts.ts isMiningLaser nennt ${fehlt.join(' und ')} nicht mehr: Regel hier und dort angleichen`);
  const istLaser = (it) => /^mining_laser/i.test(it.cls ?? '') || /\bmining laser\b/i.test(it.name ?? '');
  const LO = JSON.parse(readFileSync(join(ROOT, 'src/data/ship-loadouts.json'), 'utf8')).ships;
  const soll = new Map();
  for (const [id, ports] of Object.entries(LO)) {
    const laser = Object.entries(ports).filter(([, its]) => its.some(istLaser)).map(([p]) => p);
    if (laser.length) soll.set(id, new Set(laser));
  }
  const bad = [];
  let schiffe = 0, ports = 0;
  for (const lang of ['en', 'de']) {
    for (const b of BAYS[lang]) {
      const html = readFileSync(join(DIST, b.file), 'utf8');
      const zeilen = [];
      for (const sec of html.split(/<section class="hgx-grp" data-g="/).slice(1)) {
        const g = sec.slice(0, sec.indexOf('"'));
        for (const m of sec.matchAll(/<li class="hgx-slot"[^>]*\bdata-kind="([^"]+)"[^>]*\bdata-ports="([^"]*)"/g)) zeilen.push({ g, kind: m[1], ports: m[2].split(' ').filter(Boolean) });
      }
      const erwartet = soll.get(b.name) ?? new Set();
      const inGruppe = new Set(zeilen.filter((z) => z.g === 'mining' && z.kind === 'miningLaser').flatMap((z) => z.ports));
      for (const p of erwartet) if (!inGruppe.has(p)) bad.push(`${b.file}: Port ${p} trägt einen Mining-Laser, steht aber nicht in der Gruppe „mining“ (${zeilen.find((z) => z.ports.includes(p))?.g ?? 'nirgends'})`);
      for (const z of zeilen) {
        // Derselbe Port zusätzlich in einer anderen Zeile: die Mining-Zeile
        // erfüllt die Mengenprüfung oben, der Laser stünde trotzdem doppelt da.
        if (!(z.g === 'mining' && z.kind === 'miningLaser')) for (const p of z.ports) if (erwartet.has(p)) bad.push(`${b.file}: Port ${p} trägt einen Mining-Laser, steht aber auch in der Gruppe ${z.g} (${z.kind})`);
        if ((z.g === 'mining') !== (z.kind === 'miningLaser')) bad.push(`${b.file}: Zeile ${z.kind} in Gruppe ${z.g}`);
        if (z.kind === 'miningLaser') for (const p of z.ports) if (!erwartet.has(p)) bad.push(`${b.file}: Port ${p} steht als Mining-Laser da, trägt aber keinen`);
      }
      if (lang === 'en' && erwartet.size) { schiffe++; ports += erwartet.size; }
    }
  }
  for (const t of bad.slice(0, 8)) fail(`[26] ${t} — src/lib/hangar/bay.ts kindOf`);
  if (bad.length > 8) fail(`[26] … und ${bad.length - 8} weitere`);
  say(`    Buchten mit Mining-Laser (EN, DE geprüft): ${schiffe}   Ports: ${ports}   abweichend: ${bad.length}`);
  sollIst(`Schiffe >= ${MINING.schiffe}, Ports >= ${MINING.ports}, abweichend 0`, `${schiffe}, ${ports}, ${bad.length}`);
  if (schiffe < MINING.schiffe || ports < MINING.ports) fail(`[26] nur ${schiffe} Buchten mit ${ports} Laser-Ports (Klinke ${MINING.schiffe} und ${MINING.ports}): prüft das Tor noch, wo die Regel greift?`);
  ist.miningSchiffe = schiffe; ist.miningPorts = ports;
}

say('\n[27] Dreiecksbudget der Schiffe: Regel nach Länge, doppelt für die am stärksten gekürzten');
// Paket Q3 der zweiten Hangar-Runde (Krisz 28.11.2026: „mach alle“). Regel
// und Liste stehen in scripts/lib/hangar-dreiecke.mjs, der Bau
// (scripts/build-hangar-assets.mjs) schreibt Budget und Länge ins Manifest.
// (a) Jedes Schiff ist mit dem Budget seiner Länge gebaut: die Länge aus
// src/data/vehicles.json, ohne sie die vom Bau am Rumpf gemessene. Ein
// Schiff, das vor der Regel gebaut wurde (Galaxy und Liberator standen mit
// 110 und 119 m auf 200.000), oder eine Länge, die die Daten nachtragen,
// reißt hier, bis es neu gebaut ist. Schiffe ohne jede Länge (nie neu
// gebaut, seit der Bau misst) zählt das Tor und nennt sie; ihre Zahl hat
// einen Deckel, der nur sinkt.
// (b) Jedes Schiff in DOPPELT trägt im ausgelieferten GLB mindestens die
// Dreiecke seines Q3-Baus (Klinke je Schiff, wandert nur nach oben), und
// das Manifest nennt dieselbe Zahl wie das GLB (bis auf 1 ‰: Draco
// verwirft beim Packen einzelne entartete Dreiecke).
// (c) Zombie-Wächter: braucht ein Schiff in DOPPELT nicht mehr als das
// Vierfache des normalen Budgets (trisRaw), behielte es auch normal ein
// Viertel seines Exports, und der Anlass ist weg.
const Q3 = { doppelt: 5, ohneLaenge: 3 };
// Dreiecke im GLB, Bau auf Krisz' PC vom 29.11.2026 (vorher 370.396,
// 593.057, 612.816, 605.497 und 605.509)
const Q3_KLINKE = {
  'aegs-javelin': 725108,
  'aegs-hammerhead': 845577,
  'aegs-tiburon': 853206,
  'anvl-carrack': 850715,
  'anvl-carrack-expedition': 850715,
};
{
  const ships = JSON.parse(readFileSync(join(ROOT, 'src/data/hangar-assets.json'), 'utf8')).ships ?? {};
  const laengeDaten = new Map(JSON.parse(readFileSync(join(ROOT, 'src/data/vehicles.json'), 'utf8')).vehicles.map((v) => [v.id, v.lengthM ?? 0]));
  const glbDreiecke = (slug) => {
    const f = join(DIST, 'hangar', 'ships', `${slug}.glb`);
    if (!existsSync(f)) return null;
    const buf = readFileSync(f);
    const gltf = JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));
    let t = 0;
    for (const m of gltf.meshes ?? []) for (const p of m.primitives) t += (p.indices != null ? gltf.accessors[p.indices].count : gltf.accessors[p.attributes.POSITION].count) / 3;
    return Math.round(t);
  };
  const falsch = [], ohne = [], zeilen = [];
  let geprueft = 0, ausModell = 0;
  for (const [slug, x] of Object.entries(ships)) {
    // ohne Budget liefe ein Schiff still an der Regel vorbei (Review von #504)
    if (!x.budget) { fail(`[27] ${slug} hat kein Budget im Manifest: neu bauen (node scripts/build-hangar-alle.mjs --only ${slug} --redo auf dem Rohbestand)`); continue; }
    const daten = laengeDaten.get(slug) ?? 0;
    const m = daten > 0 ? daten : x.budget.laenge?.m ?? 0;
    if (!(m > 0)) { if (!fruehereLackvarianten.has(slug)) ohne.push(slug); continue; }
    if (!(daten > 0)) ausModell++;
    geprueft++;
    const soll = schiffDreiecke(slug, m);
    if (x.budget.tris !== soll) falsch.push(`${slug}: gebaut mit ${x.budget.tris.toLocaleString('de-DE')} Dreiecken, die Regel gibt ${soll.toLocaleString('de-DE')} (${m.toLocaleString('de-DE', { maximumFractionDigits: 3 })} m${daten > 0 ? '' : ', am Rumpf gemessen'}${Object.hasOwn(DOPPELT, slug) ? ', doppelt' : ''})`);
  }
  for (const t of falsch.slice(0, 8)) fail(`[27] ${t}: neu bauen (node scripts/build-hangar-alle.mjs --only <slug> --redo auf dem Rohbestand)`);
  if (falsch.length > 8) fail(`[27] … und ${falsch.length - 8} weitere`);
  say(`    Schiffe gegen die Regel geprüft: ${geprueft} (Länge am Rumpf gemessen: ${ausModell})   abweichend: ${falsch.length}   ohne Länge: ${ohne.length}${ohne.length ? ` (${ohne.join(', ')})` : ''}`);
  sollIst(`abweichend 0, ohne Länge <= ${Q3.ohneLaenge}`, `${falsch.length}, ${ohne.length}`);
  if (ohne.length > Q3.ohneLaenge) fail(`[27] ${ohne.length} Schiffe ohne Länge in den Fahrzeugdaten und ohne gemessene im Manifest (Deckel ${Q3.ohneLaenge}): ${ohne.join(', ')}. Neu bauen, der Bau misst die Länge selbst`);
  for (const [slug, anlass] of Object.entries(DOPPELT)) {
    const x = ships[slug];
    if (!x) { fail(`[27] ${slug} steht in DOPPELT (scripts/lib/hangar-dreiecke.mjs), ist aber kein Hangar-Schiff mehr: Eintrag streichen`); continue; }
    const daten = laengeDaten.get(slug) ?? 0;
    const grund = grundBudget(daten > 0 ? daten : x.budget?.laenge?.m ?? 0);
    if (x.trisRaw <= 4 * grund) fail(`[27] ${slug}: Rohexport ${x.trisRaw.toLocaleString('de-DE')} Dreiecke, nicht mehr als das Vierfache des normalen Budgets (${grund.toLocaleString('de-DE')}). Der Anlass (${anlass}) ist weg: aus DOPPELT streichen`);
    if (!x.budget?.doppelt) fail(`[27] ${slug} steht in DOPPELT, das Manifest nennt den Bau nicht doppelt: neu bauen`);
    const glb = glbDreiecke(slug), klinke = Q3_KLINKE[slug];
    if (glb == null) { fail(`[27] dist/hangar/ships/${slug}.glb fehlt`); continue; }
    // Draco verwirft beim Packen einzelne entartete Dreiecke (Javelin: 29 von 725.137)
    if (Math.abs(glb - x.tris) > Math.max(1, x.tris / 1000)) fail(`[27] ${slug}: das GLB trägt ${glb.toLocaleString('de-DE')} Dreiecke, das Manifest nennt ${x.tris.toLocaleString('de-DE')}: GLB und Manifest stammen nicht aus demselben Bau`);
    if (klinke == null) fail(`[27] ${slug} steht in DOPPELT ohne Klinke in Q3_KLINKE (verify-hangar.mjs): Dreiecke aus dem Bau eintragen`);
    else if (glb < klinke) fail(`[27] ${slug}: ${glb.toLocaleString('de-DE')} Dreiecke im GLB, unter der Klinke ${klinke.toLocaleString('de-DE')} aus dem Q3-Bau: mit dem doppelten Budget neu bauen`);
    zeilen.push(`${slug} ${glb.toLocaleString('de-DE')} von ${x.trisRaw.toLocaleString('de-DE')} (${(glb / x.trisRaw * 100).toFixed(1).replace('.', ',')} %, Budget ${(x.budget?.tris ?? 0).toLocaleString('de-DE')}, ${(x.bytes / 1048576).toFixed(1).replace('.', ',')} MB)`);
  }
  for (const slug of Object.keys(Q3_KLINKE)) if (!Object.hasOwn(DOPPELT, slug)) fail(`[27] Klinke für ${slug} in Q3_KLINKE, das Schiff steht nicht mehr in DOPPELT: Klinke streichen`);
  const n = Object.keys(DOPPELT).length;
  say(`    doppeltes Budget: ${n} Schiffe (Klinke ${Q3.doppelt})${zeilen.map((z) => `\n      ${z}`).join('')}`);
  sollIst(`Schiffe mit doppeltem Budget >= ${Q3.doppelt}, je Schiff Dreiecke im GLB >= Klinke`, `${n}, ${zeilen.length} geprüft`);
  if (n < Q3.doppelt) fail(`[27] nur ${n} Schiffe in DOPPELT (scripts/lib/hangar-dreiecke.mjs), Klinke ${Q3.doppelt}`);
  ist.q3Geprueft = geprueft; ist.q3Doppelt = n; ist.q3Ohne = ohne.length;
}

say('\n[28] Fernsteuer-Türme des Piloten: Gruppe je Turm nach der Steuerkette des Spiels');
// Seit 28.11.2026: Einen Fernsteuer-Turm, den ein Pilotensitz steuert, feuert
// der Pilot mit seinem Abzug (Redeemer vorn, Carrack, A2-Nase, Paladin); die
// Werkstatt fuehrt ihn bei den Waffen des Piloten. Ausnahme: ein Turm nur fuer
// die Fernkamera mit einem Schuetzensitz ueber dem Piloten (Redeemer hinten,
// Spirit-Heck, Scorpius) bleibt beim Schuetzen. Die Regel steht hier noch
// einmal, unabhaengig von src/lib/hangar/layouts.ts (pilotSteers); das Tor
// prueft jeden Waffenslot an einem Fernsteuer-Turm in dist/hangar-layouts.json
// dagegen. Daten: src/data/ship-turret-control.json (npm run datamine:turrets).
// Klinken aus dem Bau am 28.11.2026; kacheln am 03.12.2026 auf 244, seit
// offene Kacheln (Waffe ohne eindeutige DPS, Kennwert null) mitzaehlen.
const TUERME = { slots: messwert50(89, 81), pilot: messwert50(34, 29), schiffe: messwert50(28, 25), kacheln: messwert50(244, 243) };
// Wohin eine Kachel gehoert, die den Kennwert nicht trifft: der Reihe nach pruefen.
const KACHEL_WEG = 'erst die Befunde zu Gruppe, pilotTurm und holoTiles hier und in [15] (Art des Slots) beheben; bleibt sie, rechnet entweder holoTiles anders als der Kennwert in vehicles.json (dann angleichen) oder ein Datenlauf hat Teileliste oder Kennwert nur auf einer Seite geaendert (dann beide Laeufe nachziehen oder die Klinke per Commit mit der Ursache senken)';
{
  const cf = join(ROOT, 'src/data/ship-turret-control.json');
  // Ports klein wie die Schluessel in ship-loadouts.json ships; turretStations
  // und aeltere Steuerdaten schreiben sie, wie das Spiel sie schreibt
  // (hardpoint_GRIN_MTC_Turret), und still faende keiner den anderen.
  const klein = (o) => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  const ctl = existsSync(cf) ? Object.fromEntries(Object.entries(JSON.parse(readFileSync(cf, 'utf8')).ships ?? {}).map(([id, ps]) => [id, klein(ps)])) : null;
  if (!ctl) fail('[28] src/data/ship-turret-control.json fehlt: ohne die Datei stuende jeder Fernsteuer-Turm bei den Tuermen, auch der des Piloten (aus git wiederherstellen; neu erzeugt sie npm run datamine:turrets auf dem Spielrechner)');
  const LOF = JSON.parse(readFileSync(join(ROOT, 'src/data/ship-loadouts.json'), 'utf8'));
  const LO = LOF.ships;
  const lf = join(DIST, 'hangar-layouts.json');
  const ld = existsSync(lf) ? JSON.parse(readFileSync(lf, 'utf8')) : {};
  const steuert = (t) => {
    const by = Array.isArray(t?.by) ? t.by : [];
    const pilot = by.find((b) => b[1] === 'pilot');
    if (!pilot) return false;
    return !(t.cam && by.some((b) => b[1] === 'crew' && b[2] > pilot[2]));
  };
  // Je Befund die Stelle, an der er zu beheben ist: Regel und Daten (Gruppe),
  // die Liste pilotTurm (build), die Naehte der Kachel (Werkstatt, Controller).
  const REGEL = 'Regel in src/lib/hangar/layouts.ts (pilotSteers, typeOf) und ihr Abbild steuert hier in [28] (beide gleich halten), Port-Schluessel in src/data/ship-turret-control.json oder ein veraltetes dist/ (neu bauen)';
  const bad = [], fremd = [];
  let slots = 0, pilot = 0;
  const schiffe = new Set(), turm = new Map();
  for (const [id, rows] of Object.entries(ld.ships ?? {})) {
    // Ports klein wie im Build (die Steuerdaten liest er mit toLowerCase)
    const ports = klein(LO?.[id]);
    for (const [key, type, , , group] of rows) {
      if (type !== 'gun' && type !== 'rocket') continue;
      const [b, idx] = key.split('.');
      const base = b.toLowerCase();
      const port = ports[`hardpoint_${base}`] ? `hardpoint_${base}` : base;
      // je Item wie typeOf: der Schluessel traegt den Platz im Port (.N), sonst das einzige Item
      const it = (ports[port] ?? [])[Number(idx ?? 0)];
      if (!(it?.carrier === 'turret' && it.turretKind === 'remote')) continue;
      slots++;
      const soll = ctl && steuert(ctl[id]?.[port]) ? 'pilot' : 'remote';
      if (soll === 'pilot') { pilot++; schiffe.add(id); turm.set(id, [...(turm.get(id) ?? []), key]); }
      if (group !== soll) bad.push(`${id} ${key}: Gruppe ${group}, nach der Steuerkette ${soll === 'pilot' ? 'beim Piloten (ein Pilotensitz steuert den Turm)' : 'bei den Fernsteuer-Tuermen (kein Pilotensitz, oder nur Fernkamera mit einem Schuetzen ueber dem Piloten)'} — ${REGEL}`);
    }
  }
  // Verzug der eigenen Datenlaeufe, kein Fehler der Seite: WARNUNG mit der
  // Handlung, in beide Richtungen. Steuerdaten fuer einen Port, den das
  // Loadout nicht als Fernsteuer-Stand fuehrt (turretStations), und ein
  // Fernsteuer-Stand mit Slot-Port (ships), fuer den die Steuerdaten fehlen;
  // die Staende an Sub-Items, die datamine:turrets bewusst weglaesst, haben
  // keinen solchen Port.
  const staende = new Map(Object.entries(LOF.turretStations ?? {}).map(([id, st]) => [id, new Set(st.filter((x) => x.turretKind === 'remote' && x.port).map((x) => x.port.toLowerCase()))]));
  for (const [id, ps] of Object.entries(ctl ?? {})) for (const port of Object.keys(ps)) if (!staende.get(id)?.has(port)) fremd.push(`${id} ${port}`);
  const ohne = [...staende].flatMap(([id, st]) => [...st].filter((p) => !ctl?.[id]?.[p]).map((p) => [id, p]));
  const ohneSlot = ohne.filter(([id, p]) => klein(LO?.[id])[p]).map(([id, p]) => `${id} ${p}`);
  if (fremd.length) say(`    WARNUNG: ${fremd.length} Tuerme in src/data/ship-turret-control.json fuehrt das Loadout nicht als Fernsteuer-Stand (${fremd.slice(0, 4).join(', ')}${fremd.length > 4 ? ', …' : ''}): nach datamine:loadouts auch datamine:turrets laufen lassen`);
  if (ohneSlot.length) say(`    WARNUNG: ${ohneSlot.length} Fernsteuer-Staende mit Port im Loadout (Waffe, Traktorstrahl, …) ohne Steuerdaten: ihre Waffen stehen bei den Tuermen, auch wenn der Pilot sie feuert (${ohneSlot.slice(0, 4).join(', ')}${ohneSlot.length > 4 ? ', …' : ''}): nach datamine:loadouts auch datamine:turrets laufen lassen`);
  say(`    Fernsteuer-Staende im Loadout: ${[...staende.values()].reduce((n, st) => n + st.size, 0)}   ohne Steuerdaten: ${ohne.length} (davon mit Port im Loadout: ${ohneSlot.length})`);
  // pilotTurm nennt genau diese Slots: die Kachel Feuerkraft der Halle
  // rechnet mit dem Kennwert des Schiffs, der sie zu den Tuermen zaehlt.
  const pt = ld.pilotTurm;
  if (!pt || typeof pt !== 'object') bad.push('dist/hangar-layouts.json traegt kein pilotTurm: die Kachel Feuerkraft der Halle zaehlte getauschte Tuerme des Piloten zur Feuerkraft ohne Tuerme — build() in src/lib/hangar/layouts.ts');
  else for (const id of new Set([...turm.keys(), ...Object.keys(pt)])) {
    const a = [...(turm.get(id) ?? [])].sort().join(' '), b = [...(pt[id] ?? [])].sort().join(' ');
    if (a !== b) bad.push(`${id}: pilotTurm nennt „${b}“, beim Piloten stehen „${a}“ — build() in src/lib/hangar/layouts.ts (turmKeys)`);
  }
  // Die Kachel selbst, mit dem ausgelieferten holoTiles und holoKacheln (dem,
  // was board() als tiles an die Tafel reicht): (a) eine Probe der Regel mit
  // festen Slots, (b) eine Probe, dass ein getauschtes Teil in „jetzt“
  // ankommt, (c) je Schiff die Serie gegen den Kennwert, an dem die Kachel
  // steht (pilotDps, turretDps in vehicles.json). Abweichungen der Teileliste
  // (Katalog ohne Wert, andere Zaehlung im Kennwert) sind WARNUNG; die Klinke
  // haelt die Zahl aller stimmigen Kacheln mit Feuerkraft (0 gleich 0 zaehlt
  // gesondert: ohne Waffen dieser Art prueft sie nichts). Sie zaehlt ueber alle
  // Schiffe, damit ein Datenlauf, der einem Schiff einen Turm des Piloten oder
  // einen Werfer gibt oder nimmt, sie nicht verschiebt.
  // Eine Kachel mit einer Waffe ohne eindeutige DPS in Serie (feuerOffen)
  // ist stimmig, wenn auch der Kennwert offen ist (null): die Halle zeigt
  // dann „—“, die Werkstatt „≥“. Traegt der Kennwert trotzdem eine Zahl,
  // weicht sie ab (29.11.2026, Krisz: jeder Datenpunkt muss stimmen).
  let kacheln = 0, kachelnRegel = 0, kachelnOffen = 0, leer = 0, regelSchiffe = 0, schildKacheln = 0;
  const kachelAb = [], regelAb = [];
  let lib = null;
  try { lib = await import(pathToFileURL(join(DIST, 'assets', 'hangar-layouts.js')).href); } catch (e) { bad.push(`dist/assets/hangar-layouts.js laedt nicht als Modul (${e.message})`); }
  for (const fn of ['holoTiles', 'holoKacheln', 'groupTotals', 'shipSlots', 'figure', 'feuerOffen', 'platzGruppe', 'mainWeapon']) if (lib && typeof lib[fn] !== 'function') { bad.push(`dist/assets/hangar-layouts.js liefert ${fn} nicht — assets/hangar-layouts.js`); lib = null; }
  if (lib) {
    const probe = lib.holoTiles([
      { key: 'fest', type: 'gun', group: 'pilot' }, { key: 'turm', type: 'gun', group: 'pilot' }, { key: 'werfer', type: 'rocket', group: 'pilot' },
      { key: 'bemannt', type: 'gun', group: 'manned' }, { key: 'fern', type: 'gun', group: 'remote' }, { key: 'turmwerfer', type: 'rocket', group: 'manned' },
      { key: 'rakete', type: 'missile', group: 'missile' },
    ], new Set(['turm']), (list) => list.map((x) => x.key).sort().join(' '));
    if (probe.dps !== 'fest' || probe.tdps !== 'bemannt fern turm') bad.push(`holoTiles zaehlt dps „${probe.dps}“ und tdps „${probe.tdps}“, erwartet „fest“ und „bemannt fern turm“ — assets/hangar-layouts.js holoTiles`);
    // Platz und Hauptwaffe: ein Turm des Piloten zaehlt dort wie ein Fernsteuer-Turm
    const pt1 = new Set(['turm']);
    const platz = ['turm', 'fest', 'bemannt', 'fern'].map((k, i) => lib.platzGruppe({ key: k, group: ['pilot', 'pilot', 'manned', 'remote'][i] }, pt1)).join(' ');
    if (platz !== 'remote pilot manned remote') bad.push(`platzGruppe gibt „${platz}“, erwartet „remote pilot manned remote“ (Turm des Piloten wie ein Fernsteuer-Turm) — assets/hangar-layouts.js platzGruppe`);
    const haupt = lib.mainWeapon([{ key: 'turm', type: 'gun', group: 'pilot', size: 5, stock: 'gross' }, { key: 'fest', type: 'gun', group: 'pilot', size: 1, stock: 'klein' }], (x) => x.stock, pt1);
    if (haupt !== 'klein') bad.push(`mainWeapon nennt mit dem Turm des Piloten „${haupt}“, erwartet die feste Waffe „klein“ — assets/hangar-layouts.js mainWeapon (platzGruppe)`);
    const items = ld.items ?? {};
    // (b) die erste feste Bordwaffe des Piloten (nach Schiff sortiert) gegen
    // ein anderes Teil derselben Groesse mit anderem Kennwert
    let tausch = null;
    for (const id of Object.keys(ld.ships ?? {}).sort()) {
      const turmSet = new Set(pt?.[id] ?? []);
      const s = lib.shipSlots(ld.ships[id]).find((x) => x.type === 'gun' && x.group === 'pilot' && !turmSet.has(x.key) && x.stock && items[x.stock]);
      const alt = s && Object.keys(items).sort().find((k) => items[k][2] === 'gun' && items[k][3] === s.size && Math.abs(lib.figure(items[k]) - lib.figure(items[s.stock])) > 1);
      if (alt) { tausch = { id, s, alt }; break; }
    }
    if (!tausch) bad.push('keine feste Bordwaffe mit einem Tauschteil gefunden: liest das Tor dist/hangar-layouts.json noch?');
    else {
      const { id, s, alt } = tausch;
      const t = lib.holoKacheln(lib.shipSlots(ld.ships[id]), { [s.key]: alt }, items, new Set(pt?.[id] ?? []));
      const soll = (lib.figure(items[alt]) - lib.figure(items[s.stock])) * s.count;
      const ist = (t.dps?.now ?? 0) - (t.dps?.stock ?? 0);
      if (Math.abs(ist - soll) > 0.5) bad.push(`holoKacheln: ${id} ${s.key} getauscht auf ${alt} aendert dps jetzt um ${Math.round(ist)}, erwartet ${Math.round(soll)} — assets/hangar-layouts.js holoKacheln (Stand der Werkstatt)`);
    }
    // (c) je Schiff: erst die Aufteilung gegen die eigene Rechnung (Kennwert
    // mal Stueckzahl ueber die Serie, mit den Tuermen des Piloten aus pilotTurm,
    // das oben gegen die Steuerkette steht): das ist Code, FEHLER. Dann gegen
    // den Kennwert in vehicles.json: die Klinke haelt die stimmigen Kacheln,
    // jede Abweichung steht als WARNUNG, getrennt nach Schiffen, an denen die
    // Regel etwas aendert (Turm des Piloten, Raketenwerfer), und den uebrigen.
    const vf = join(ROOT, 'src/data/vehicles.json');
    const veh = new Map(existsSync(vf) ? JSON.parse(readFileSync(vf, 'utf8')).vehicles.map((v) => [v.id, v]) : []);
    if (!veh.size) bad.push('src/data/vehicles.json fehlt oder ist leer: ohne Kennwerte prueft [28] keine Kachel');
    const serie = (list) => (list.length ? list.reduce((n, x) => n + lib.figure(items[x.stock]) * x.count, 0) : null);
    for (const [id, rows] of Object.entries(ld.ships ?? {})) {
      const sl = lib.shipSlots(rows);
      const meine = new Set(pt?.[id] ?? []);
      const t = lib.holoKacheln(sl, {}, items, meine);
      const gun = sl.filter((x) => x.type === 'gun');
      const liste = {
        dps: gun.filter((x) => x.group === 'pilot' && !meine.has(x.key)),
        tdps: gun.filter((x) => x.group === 'manned' || x.group === 'remote' || (x.group === 'pilot' && meine.has(x.key))),
      };
      const eigen = { dps: serie(liste.dps), tdps: serie(liste.tdps) };
      // Der Schild der Kachel ist der von groupTotals mit shieldAct ([25] prueft den)
      const sa = ld.shieldAct?.[id] ?? 0;
      const ks = lib.holoKacheln(sl, {}, items, meine, null, null, sa).shield?.stock ?? null;
      const gs = lib.groupTotals(sl, {}, items, null, null, sa).get('shield')?.stock ?? null;
      if (gs !== null && ks === gs) schildKacheln++;
      if (ks !== gs) bad.push(`${id} Schild: holoKacheln ${ks ?? 'ohne Kachel'}, groupTotals mit shieldAct ${gs ?? 'ohne Kachel'} — assets/hangar-layouts.js holoKacheln (shieldAct weiterreichen)`);
      const regel = meine.size > 0 || sl.some((x) => x.type === 'rocket');
      if (regel) regelSchiffe++;
      for (const [k, f] of [['dps', 'pilotDps'], ['tdps', 'turretDps']]) {
        const a = t[k]?.stock ?? null, e = eigen[k];
        if ((a === null) !== (e === null) || Math.abs((a ?? 0) - (e ?? 0)) > 0.01) bad.push(`${id} ${k}: holoKacheln ${a === null ? 'ohne Kachel' : Math.round(a)}, nach der Regel ${e === null ? 'ohne Kachel' : Math.round(e)} — assets/hangar-layouts.js holoTiles/holoKacheln`);
        const kw = veh.get(id)?.[f] ?? null, b = kw ?? 0;
        if (liste[k].some((x) => lib.feuerOffen(items[x.stock]))) {
          // Stimmig nur, wenn auch die Kachel sich als offen ausweist (sonst
          // naehme die Halle die Teilsumme fuer die Feuerkraft) — das ist Code
          if (!(t[k]?.offenSerie > 0)) bad.push(`${id} ${k}: Waffe ohne eindeutige DPS in Serie, holoKacheln weist die Kachel nicht als offen aus (offenSerie) — assets/hangar-layouts.js holoKacheln/groupTotals`);
          if (kw === null && t[k]?.offenSerie > 0) { kacheln++; kachelnOffen++; if (regel) kachelnRegel++; }
          else (regel ? regelAb : kachelAb).push(`${id} ${k} offen (Waffe ohne eindeutige DPS) statt ${Math.round(b)}`);
        } else if ((a ?? 0) === 0 && b === 0) leer++;
        else if (Math.abs((a ?? 0) - b) <= 1) { kacheln++; if (regel) kachelnRegel++; }
        else (regel ? regelAb : kachelAb).push(`${id} ${k} ${Math.round(a ?? 0)} statt ${Math.round(b)}`);
      }
    }
  }
  // Faellt eine stimmige Kachel heraus, reisst die Klinke (unten, mit beiden
  // Listen); eine Abweichung an einem neuen Schiff laesst sie stehen, WARNUNG.
  if (regelAb.length) say(`    WARNUNG: ${regelAb.length} Kacheln an Schiffen mit Turm des Piloten oder Werfer treffen den Kennwert nicht (${regelAb.join(', ')}): ${KACHEL_WEG}`);
  if (kachelAb.length) say(`    WARNUNG: ${kachelAb.length} Kacheln Feuerkraft an Schiffen ohne Turm des Piloten und ohne Raketenwerfer, deren Serie nicht den Kennwert trifft (${kachelAb.slice(0, 4).join(', ')}${kachelAb.length > 4 ? ', …' : ''}): Teileliste oder Zaehlung im Kennwert`);
  // Naehte, im Code ohne Kommentare (ein auskommentierter alter Aufruf zaehlt
  // nicht, weder fuer noch gegen): die Werkstatt reicht holoKacheln mit
  // pilotTurm unveraendert an die Tafel, der Controller liest daraus.
  // Ein Durchgang von links: Zeichenketten, Template-Literale (mit ${…}) und
  // Regex-Literale bleiben stehen, auch wenn sie // oder /* enthalten; texte
  // leert zudem ihren Inhalt (fuer die Klammerzaehlung in sichtbar).
  const ohneKommentare = (src, texte = false) => {
    let out = '', i = 0, last = '';
    const n = src.length, tiefe = [];
    const put = (t) => { out += texte ? t.replace(/[^\n]/g, ' ') : t; };
    const tmpl = () => {
      while (i < n) {
        const c = src[i];
        if (c === '\\') { put(src.slice(i, i + 2)); i += 2; continue; }
        if (c === '`') { out += c; i++; last = '`'; return; }
        if (c === '$' && src[i + 1] === '{') { out += '${'; i += 2; tiefe.push(0); last = '{'; return; }
        put(c); i++;
      }
    };
    // nach a++ oder a-- teilt ein /, nach cfg.in ebenso (Eigenschaft, kein Schluesselwort)
    const regexDavor = () => !last || (/[(,=:[!&|?{};+\-*%<>~^]/.test(last) && !/(?:\+\+|--)\s*$/.test(out.slice(-24))) || /(?:^|[^\w$.])(?:return|typeof|case|do|else|in|of|void|yield|await|delete|throw|new)\s*$/.test(out.slice(-24));
    while (i < n) {
      const c = src[i], d = src[i + 1];
      if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2), end = e < 0 ? n : e + 2; out += src.slice(i, end).replace(/[^\n]+/g, ' '); i = end; continue; }
      if (c === '"' || c === "'") { let j = i + 1; while (j < n && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1; out += c; put(src.slice(i + 1, j)); out += src.slice(j, j + 1); i = j + 1; last = c; continue; }
      if (c === '`') { out += c; i++; tmpl(); continue; }
      if (tiefe.length && c === '{') tiefe[tiefe.length - 1]++;
      if (tiefe.length && c === '}') {
        if (!tiefe[tiefe.length - 1]) { tiefe.pop(); out += c; i++; tmpl(); continue; }
        tiefe[tiefe.length - 1]--;
      }
      if (c === '/' && regexDavor()) {
        let j = i + 1, klasse = false;
        while (j < n && src[j] !== '\n') {
          const r = src[j];
          if (r === '\\') { j += 2; continue; }
          if (r === '[') klasse = true; else if (r === ']') klasse = false; else if (r === '/' && !klasse) break;
          j++;
        }
        out += '/'; put(src.slice(i + 1, j)); i = j + 1; out += '/';
        while (i < n && /[a-z]/i.test(src[i])) out += src[i++];
        last = '/'; continue;
      }
      out += c; i++;
      if (!/\s/.test(c)) last = c;
    }
    return out;
  };
  const roh = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
  const ovSrc = ohneKommentare(roh(join(DIST, 'assets', 'hangar-overview.js'))), wsSrc = ohneKommentare(roh(join(DIST, 'assets', 'hangar-layouts.js')));
  const kachelRufe = wsSrc.match(/tiles:\s*holoKacheln\s*(?:\?\.\s*)?\(/g) ?? [];
  if (kachelRufe.length !== 1 || !/tiles:\s*holoKacheln\(slots,\s*draft\.slots,\s*data\.items,\s*new Set\(data\.pilotTurm\?\.\[draft\.ship\] \?\? \[\]\),\s*draft\.racks,\s*data\.racks,\s*data\.shieldAct\?\.\[draft\.ship\]\),/.test(wsSrc)) bad.push(`dist/assets/hangar-layouts.js: board() reicht holoKacheln mit Stand, pilotTurm, Halterungen und shieldAct nicht unveraendert als tiles weiter (${kachelRufe.length} Stellen tiles: holoKacheln; die Naht erwartet genau einen Aufruf mit dieser Argumentliste, ist er richtig und nur anders gebaut, sie in scripts/verify-hangar.mjs [28] mitziehen) — assets/hangar-layouts.js board`);
  // Der Name eines Loadouts: beide Clients reichen pilotTurm an mainWeapon (ein Turm des Piloten stellt die Hauptwaffe wie ein Fernsteuer-Turm)
  const loRoh = roh(join(DIST, 'assets', 'hangar-loadout.js')), loSrc = ohneKommentare(loRoh);
  // Jeder Aufruf ausser der Definition, mit geschachtelten Klammern und seiner
  // Stelle: gesucht und gezaehlt im Text mit geleerten Literalen (ein Aufruf
  // oder eine Klammer in einer Zeichenkette zaehlt nicht), das Argument aus
  // derselben Stelle des Quelltexts (beide gleich lang).
  // auch mit Leerraum vor der Klammer und als optionaler Aufruf: name (…), name?.(…)
  const aufrufe = (leer, src, name) => [...leer.matchAll(new RegExp(`\\b${name}\\s*(?:\\?\\.\\s*)?\\(`, 'g'))].flatMap((m) => {
    const vor = leer.slice(leer.lastIndexOf('\n', m.index) + 1, m.index);
    if (/function\s*$/.test(vor)) return [];
    let d = 1, i = m.index + m[0].length;
    for (; i < leer.length && d; i++) if (leer[i] === '(') d++; else if (leer[i] === ')') d--;
    return [{ a: src.slice(m.index + m[0].length, i - 1), al: leer.slice(m.index + m[0].length, i - 1), at: m.index }];
  });
  // n-tes Argument: Kommas und Klammern gezaehlt im geleerten Text al, der Text aus a
  const argNr = (a, al, n) => { let d = 0, k = 0, out = ''; for (let j = 0; j < al.length; j++) { const c = al[j]; if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; if (c === ',' && !d) { k++; continue; } if (k === n) out += a[j]; } return out.trim(); };
  // Was an einer Stelle an Deklarationen sichtbar ist: der Code davor ohne die
  // Bloecke, die vorher schon schliessen (Inhalt der Literale geleert, damit
  // eine Klammer in einem Text nicht zaehlt).
  const sichtbar = (leer, bis) => {
    let out = '';
    const st = [];
    for (let i = 0; i < bis; i++) {
      const c = leer[i];
      if (c === '{') { st.push(out.length); out += c; } else if (c === '}') { if (st.length) out = out.slice(0, st.pop()); } else out += c;
    }
    return out;
  };
  // Das dritte Argument ist new Set(…pilotTurm?.[…]…) oder ein Name, dem davor
  // im selben Geltungsbereich so ein Set zugewiesen wird (auch in einer
  // Komma-Liste oder ueber Zeilen). Eine Formprobe: ein Helfer, ein Parameter
  // oder ein spaeteres Ueberschreiben sieht sie nicht; die Meldung sagt das.
  const SET_TURM = String.raw`new Set\(\s*(?:[\w$]+\??\.)*pilotTurm(?:\?\.)?\[`;
  for (const [f, rohSrc, src] of [['hangar-layouts.js', roh(join(DIST, 'assets', 'hangar-layouts.js')), wsSrc], ['hangar-loadout.js', loRoh, loSrc]]) {
    const leer = ohneKommentare(rohSrc, true);
    const rufe = aufrufe(leer, src, 'mainWeapon');
    const traegt = ({ a, al, at }) => {
      const t = argNr(a, al, 2);
      if (new RegExp(`^${SET_TURM}`).test(t)) return true;
      return /^[A-Za-z_$][\w$]*$/.test(t) && new RegExp(`(?:^|[^\\w$.])(?:const|let|var)\\s(?:[^;]*?[\\s,])?${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*=\\s*${SET_TURM}`).test(sichtbar(leer, at));
    };
    const ohne = rufe.filter((r) => !traegt(r));
    if (!rufe.length || ohne.length) bad.push(`dist/assets/${f}: mainWeapon ohne pilotTurm (${ohne.map((r) => r.a).join(' | ') || 'kein Aufruf'}): der Name eines Loadouts folgte dem Turm des Piloten. Die Naht erwartet als drittes Argument new Set(…pilotTurm?.[…]…) oder einen Namen, dem davor im selben Geltungsbereich so ein Set zugewiesen wird; ist der Aufruf richtig und nur anders gebaut (Helfer, Parameter), die Naht in scripts/verify-hangar.mjs [28] mitziehen — assets/${f}`);
  }
  // „Gleiche Plaetze“ im Advanced Loadout: ein Turm des Piloten mit seinen Schwestertuermen (platzGruppe mit pilotTurm)
  const sib = /const siblings = \(slot, k\) => \{([\s\S]*?)\n\};/.exec(loSrc)?.[1] ?? '';
  if (!/turm = new Set\(data\.pilotTurm\?\.\[draft\.ship\]/.test(sib) || !/platzGruppe\(s, turm\) === platzGruppe\(slot, turm\)/.test(sib)) bad.push('dist/assets/hangar-loadout.js: siblings vergleicht die Plaetze nicht mit platzGruppe und pilotTurm: Tuerme des Piloten verloeren ihre Schwestertuerme (Reclaimer: sechs) oder liefen mit den festen Waffen (Starlite, Hermes); die Naht erwartet turm = new Set(data.pilotTurm?.[draft.ship] …) und platzGruppe(s, turm) === platzGruppe(slot, turm), ist siblings richtig und nur anders gebaut, sie in scripts/verify-hangar.mjs [28] mitziehen — assets/hangar-loadout.js siblings');
  if (!/const t = lo\?\.tiles\?\.\[k\]/.test(ovSrc)) bad.push('dist/assets/hangar-overview.js: die Kachel liest lo.tiles nicht — assets/hangar-overview.js holoData');
  for (const t of bad.slice(0, 8)) fail(`[28] ${t}`);
  if (bad.length > 8) fail(`[28] … und ${bad.length - 8} weitere`);
  say(`    Waffenslots an Fernsteuer-Tuermen: ${slots}   davon beim Piloten: ${pilot} (${schiffe.size} Schiffe)   Kacheln gleich dem Kennwert: ${kacheln} (${kachelnOffen} offen gleich offen), davon ${kachelnRegel} an ${regelSchiffe} Schiffen mit Turm des Piloten oder Werfer (dazu ${leer} mit 0 gleich 0)   Schild-Kacheln gleich groupTotals: ${schildKacheln}   abweichend: ${bad.length}`);
  sollIst(`Slots >= ${TUERME.slots}, beim Piloten >= ${TUERME.pilot} auf >= ${TUERME.schiffe} Schiffen, Kacheln >= ${TUERME.kacheln}, abweichend 0`, `${slots}, ${pilot}, ${schiffe.size}, ${kacheln}, ${bad.length}`);
  if (slots < TUERME.slots || pilot < TUERME.pilot || schiffe.size < TUERME.schiffe) fail(`[28] nur ${slots} Slots an Fernsteuer-Tuermen, ${pilot} beim Piloten auf ${schiffe.size} Schiffen (Klinken ${TUERME.slots}, ${TUERME.pilot}, ${TUERME.schiffe}): erst die WARNUNG oben zu Staenden ohne Steuerdaten pruefen (nach datamine:loadouts auch datamine:turrets laufen lassen) und ob das Tor Loadout und Steuerdaten noch liest; hat ein Datenlauf Tuerme oder Sitze wirklich geaendert, die Klinke per Commit mit der Ursache senken`);
  if (kacheln < TUERME.kacheln) fail(`[28] nur ${kacheln} Kacheln Feuerkraft treffen in Serie den Kennwert (Klinke ${TUERME.kacheln}; abweichend an Schiffen mit Turm des Piloten oder Werfer: ${regelAb.join(', ') || 'keine'}; an den uebrigen: ${kachelAb.slice(0, 6).join(', ') || 'keine'}${kachelAb.length > 6 ? ', …' : ''}): ${KACHEL_WEG}`);
  ist.turmSlots = slots; ist.turmPilot = pilot;
}

say('\n[29] Takt des Schirms: Abstaende nach einem gezeichneten Bild zaehlen nicht');
// Seit 03.12.2026 (Kopf [29]). Die Folgen spielen requestAnimationFrame nach: Aufrufe im Takt, nach einem
// gezeichneten Bild der naechste erst nach `bild` ms (ein Bild ueber einem Takt kostet einen Aufruf).
{
  let mod = null;
  try { mod = await import(pathToFileURL(viewerFile).href); } catch (e) { fail(`[29] dist/assets/hangar-viewer.js laedt nicht als Modul (${e.message})`); }
  const FOLGEN = [
    { name: '240 Hz (Aufrufe alle 6 ms), jedes zweite Bild gezeichnet und 12 ms lang', takt: 6, jedes: 2, bild: 12, soll: 6 },
    { name: '240 Hz, jedes zweite Bild gezeichnet und kuerzer als ein Takt', takt: 6, jedes: 2, bild: 6, soll: 6 },
    { name: '60 Hz, jedes Bild gezeichnet', takt: 1000 / 60, jedes: 1, bild: 1000 / 60, soll: 1000 / 60 },
    { name: '144 Hz, jedes sechste Bild gezeichnet (Leerlauf)', takt: 1000 / 144, jedes: 6, bild: 1000 / 144, soll: 1000 / 144 },
  ];
  const falsch = [];
  let aufrufe = 0, gelaufen = 0;
  if (mod && typeof mod.schirmTakt !== 'function') fail('[29] der ausgelieferte Viewer nennt schirmTakt nicht mehr: wie die Buehne den Takt des Schirms schaetzt, laesst sich nicht pruefen');
  else if (mod) for (const f of FOLGEN) {
    const t = mod.schirmTakt();
    let ts = 1000;
    for (let i = 0; i < 400; i++) {
      t.aufruf(ts); aufrufe++;
      const zeichnet = i % f.jedes === 0;
      if (zeichnet) t.gezeichnet();
      ts += zeichnet ? f.bild : f.takt;
    }
    gelaufen++;
    if (!(Math.abs(t.ms - f.soll) < 0.05)) falsch.push(`${f.name}: ${t.ms.toFixed(2)} ms statt ${f.soll.toFixed(2)} ms`);
  }
  sollIst(`${FOLGEN.length} Folgen, jede Schaetzung auf 0,05 ms`, `${gelaufen - falsch.length} von ${FOLGEN.length} stimmen, ${aufrufe} Aufrufe`);
  for (const x of falsch) fail(`[29] Takt des Schirms: ${x} — zaehlt ein Abstand nach einem gezeichneten Bild mit, kippt die Schaetzung zwischen einem und zwei Takten, und der Deckel beim Bedienen springt; zaehlt keiner, bleibt der Startwert (schirmTakt in assets/hangar-viewer.js)`);
  ist.taktFolgen = gelaufen - falsch.length;
}

say('\n[Selbstauskunft]');
say(`    Hangarseiten: ${PAGES.length}   Buchten: EN ${BAYS.en.length}, DE ${BAYS.de.length}   Zeilen EN: ${ist.slotZeilen}   Marker EN: ${ist.marker}   Grafikchips: ${ist.chips}   Waffenmodelle: ${ist.tauschModelle}   Tauschports: ${ist.tauschPorts}   Komponentenmodelle: ${ist.kompModelle}   Serienanker: ${ist.kompSerie}   Lackierungen: ${ist.lackierungen} in ${ist.lackSchiffe} Schiffen   Raketenslots: ${ist.raketenSlots} in ${ist.raketenSchiffe} Schiffen   Einhaengepunkte: ${ist.haken ?? 0} von 2   Ton-Schalter: ${ist.tonSeiten ?? 0} Seiten   Klaenge: ${ist.tonDateien ?? 0} Dateien   Schiffe mit Bildablage: ${ist.bildSchiffe ?? 0} (${ist.bildDateien ?? 0} Bilder, ${ist.bildMB ?? 0} MB)   Platzhalter: ${ist.platzhalter ?? 0} Dreiecke in ${ist.platzhalterSchiffe ?? 0} Schiffen   Karten mit Bild: ${ist.wahlKarten ?? 0}   Proben der Suche: ${ist.wahlProben ?? 0}   Innenräume: ${ist.innen ?? 0} (${ist.innenLampen ?? 0} Lampen)   Stationen: ${ist.stationen ?? 0} (${ist.stationenProben ?? 0} Proben der Adresse)   Wörter der Werkstatt: ${ist.werkstattWoerter ?? 0}   Datenblatt: ${ist.blattKauf ?? 0} Bauteile mit Laden, ${ist.blattRezept ?? 0} mit Rezept, ${ist.blattSeite ?? 0} mit Item-Seite (${ist.blattProben ?? 0} Proben der Rang-Rechnung)   Raum der Kamera: ${ist.raumSchiffe ?? 0} Schiffe, ${ist.raumGang ?? 0} mit Gang (${ist.raumProben ?? 0} Proben, ${ist.raumRand ?? 0} Ziele am Rand), Federarm ruht in ${ist.raumRuhe ?? 0} Lagen   Mining-Laser: ${ist.miningPorts ?? 0} Ports in ${ist.miningSchiffe ?? 0} Buchten   Dreiecksbudget: ${ist.q3Geprueft ?? 0} Schiffe geprüft, ${ist.q3Doppelt ?? 0} doppelt, ${ist.q3Ohne ?? 0} ohne Länge   Fernsteuer-Türme: ${ist.turmSlots ?? 0} Slots, ${ist.turmPilot ?? 0} beim Piloten   Hangargrößen: ${ist.grStufen ?? 0} Stufen, ${ist.grSchiffe ?? 0} Schiffe (S ${ist.grZahl?.S ?? 0}, M ${ist.grZahl?.M ?? 0}, L ${ist.grZahl?.L ?? 0}, XL ${ist.grZahl?.XL ?? 0}, nach Maß ${ist.grZahl?.[''] ?? 0}), ${ist.grHallen ?? 0} Hallen, Naht ${ist.grDraht ?? 0}, ${ist.grWorte ?? 0} Wörter`);

if (REPORT) {
  say('\n(--report: nur Ist-Werte, kein Urteil)\n');
  process.exit(0);
}
if (findings.length) {
  console.error(`\nverify-hangar: ${findings.length} FEHLER\n`);
  for (const f of findings.slice(0, 40)) console.error(`  · ${f}`);
  if (findings.length > 40) console.error(`  … +${findings.length - 40} weitere`);
  console.error('');
  process.exit(1);
}
say('\nverify-hangar: ALLE ZUSICHERUNGEN ERFUELLT ✓\n');
