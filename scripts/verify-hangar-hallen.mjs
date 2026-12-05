/* ============================================================
   verify-hangar-hallen.mjs — die Hallen fester Größe: je Hangargröße die
   Halle, die das Spiel für sie baut (Industrie-Bausatz), gegen dist/.

   WARUM ES DAS GIBT (14.11.2026): Krisz: „Baue mal alle Gangarten
   vollständig aus in vollste Tiefe, Assets Textur Materialien Szene npc ui
   deko alles“, als Baustil wählte er „Industrie wie Lorville und Area18“.
   Seither lädt die Seite je Schiff die Halle seiner Stufe (StageConfig
   halls, HALL_FEST im Viewer). verify:hangar-hall misst nur die Halle der
   Seite (Revel & York) mit ihrem Schacht und ihrer Werkstatt; von einer
   Halle fester Größe weiß es nichts. Was an der ersten (Large) brach, sah
   man jedes Mal erst im Bild:

   - Der Boden. Der Build lotet die Höhe des Bodens am geschriebenen Modell
     (floor im Manifest), die Bühne setzt die Halle danach. Als die Halle
     ihren eigenen Aufzug bekam, traf das Lot die Plattform statt der
     Torflügel darunter, der Boden stieg von 2,25 auf 2,501, und alles, was
     gegen die alte Höhe vermessen war, stand 25 cm zu hoch: Das Fenster des
     Terminals ragte über den Rahmen seines Bildschirms (verify:hangar-orte
     [8] fand es am Modell). [2] hält darum Boden, Plattform, Landefläche
     und Bahnen des Aufzugs am ausgelieferten Modell gegeneinander.
   - Schirme ohne Bild standen leuchtend weiß am Eingang, Schilder trugen
     in der leichteren Stufe des Spiels nur einen Teil ihrer Buchstaben
     (4 von 27 an der Tafel über dem Tor). [3] zählt beides am Modell.
   - Der Bau schnitt für die Halle eine Einrichtungsdatei mit, die die
     Seite nie lädt. [4] hält den Ordner frei davon.

   Geprüft wird jede Halle, die beide Hangarseiten als Halle einer Stufe
   ausliefern (hg-stage, halls). Welche Hallen es gibt, nennt der Viewer
   (HALL_FEST); eine, die dieser Bau nicht ausliefert, wird genannt und
   ist kein FEHLER (ihr Modell liegt dann noch nicht im Repo). Dass keine
   wieder verschwindet, hält die Klinke MIN_HALLEN.

   [1] Seite: je Stufe die Halle, die HALL_FEST für sie nennt, in beiden
       Sprachen gleich, mit Modell, Lampen und Aufzug in dist/, so groß,
       wie Seite und Manifest sagen; jede mit dem Gerätesatz des
       Wartungsplatzes am Schiff (dienst), den der Viewer für sie nimmt
       (dienstSatz)
   [2] Modell: der Boden der Seite ist der, den das Lot am ausgelieferten
       Modell trifft; die Plattform liegt auf dieser Höhe; Landefläche,
       Feld des Aufzugs und Raum liegen ineinander; jede Bahn hat ihren
       Knoten, und offen liegt kein Teil des Tors über dem Feld (ein Flügel,
       der falsch herum fährt: so am rechten der Medium-Halle, solange der
       Build die Drehung seines Halters nicht mitrechnete; offenImFeld in
       scripts/lib/aufzug-dreh.mjs); die Halle hat ihr Grundlicht (hallGrund, Klinke je Halle),
       und es steht im Lichtgitter: Das Tor rechnet das Gitter mit der
       Funktion des Viewers (hallGitter) ohne Lampen und liest jede Zelle
       zurück, alle sechs Richtungen und die Lichtfarbe; ohne den Namen
       der Halle bleibt es dunkel; die Bühne rechnet ihr Gitter mit
       derselben Funktion und reicht ihr die Halle; gitterDunkel des
       Viewers nennt am selben Gitter dessen dunkelste Stelle (daran
       misst check:hangar-shader, was die laufende Bühne geladen hat)
   [3] Bestand: Schrift, Schirme und die Zahlen des Manifests über ihren
       Klinken und unter ihren Obergrenzen (darunter die eingehängten
       Kind-Container: Frachtaufzüge und Türen); die Lampen aus der
       ausgelieferten Datei, so viele, wie das Manifest nennt, jede
       vollständig, und gezählt wird gegen die Klinke, was die Bühne
       davon nach ihrer eigenen Regel setzt (hallLampeGilt im Viewer);
       mit diesen Lampen gerechnet ist das Lichtgitter überall die Summe
       aus Lampenlicht und Grundlicht; die Flächenlichter strahlen
       entlang ihrer eigenen Achse, und die Lampen, die im Spiel in Ruhe
       dunkel sind, stehen nicht in der Datei (beides nennt die Datei
       selbst, Klinken je Halle). Seit Paket Q5 (29.11.2026) kommen Small
       und Medium aus der vollen Stufe LOD 0 (VOLLE_STUFE): Dreiecke über
       ihrer Klinke, und keine nachgeholten Schilder (die Klinke schilder
       gilt nur für Hallen aus LOD 1)
   [4] Kein Ballast: keine Einrichtungs-, Telefon- oder zweite Stufe einer
       solchen Halle in dist/, und keine Datei mit Bahnen eines Aufzugs,
       die keine Hangarseite nennt
   [5] Deko: die Arbeitsszenen einer Halle fester Größe (WORK_DEKO_FEST
       im Viewer). Diese Hallen messen im Browser keinen Grundriss (bei
       1,8 Mio. Dreiecken kostete er Ladezeit), die Bühne stellt jedes
       Stück so hin, wie der Block es nennt. Darum hier am ausgelieferten
       Modell, mit der Rechnung des Viewers (dekoGlieder) und
       scripts/lib/hall-deko.mjs: Der Block ist der Plan, den die Bühne
       für die Halle nimmt (dekoPlan), die Seite gibt ihr den Satz mit;
       jede Zone nennt Stufe, Wand, Bezugspunkt und eine Herkunft aus dem
       Katalog; jeder Knoten steht mit Geometrie im Satz; kein Stück im
       Feld des Aufzugs oder näher als 1 m daran, keines in einem
       anderen, keines schwebt, keines vor einem Fahrzeug in dessen
       Fahrspur; keines steckt in der Halle (Dreiecke des Modells gegen
       den Quader des Stücks, ohne die fahrenden Teile des Aufzugs), und
       unter jedem, das am Boden steht, liegt Boden. Gegenprobe im selben
       Lauf: Am Bezugspunkt jeder Zone (er liegt auf ihrer Wand) trifft
       dieselbe Messung die Halle; täte sie es nirgends, liefe sie leer.
       Klinken und Obergrenzen je Halle (KLINKE_DEKO, OBERGRENZE_DEKO)
   [6] Ankunft (22.11.2026, Hangar-Politur): Die Ladeszene zeigt beim
       ersten Laden und beim Hallenwechsel ein Standbild der Halle, in die
       das Schiff kommt (ankunftAn in hangar-overview.js). Fehlt es, steht
       sie vor leerem Grund, und niemand merkt es, bis er hinsieht. Je
       ausgelieferter Halle fester Größe und für die Werkhalle ('werk',
       sobald ein Fahrzeug dort steht) nennen beide Seiten dasselbe Bild,
       es liegt als WebP in dist/, seine Version ist die seines Inhalts,
       und es bleibt unter ANKUNFT_MAX; Klinke MIN_ANKUNFT. Ein Bild ohne
       ausgelieferte Halle ist nur eine WARNUNG. Neue Bilder:
       scripts/build-hangar-ankunft.mjs
   [7] Bilder (27.11.2026, Hangar-Leistung): Die Hallen fester Größe
       legen ihre Bilder in die gemeinsame Ablage dist/hangar/tex
       (HALL_ABLAGE in scripts/lib/glb-texpool.mjs). Bis dahin trug jede
       ihre WebP-Bilder im GLB, 7,8 bis 8,6 MB je Halle, die am PC bei
       jedem Erstbesuch mitkamen und ungenutzt blieben, weil der Viewer
       jedes Bild aus seinem komprimierten Zwilling lädt. Je ausgelieferter
       Halle: kein Bild mehr im GLB, jeder Verweis ../tex/<inhalt>.webp
       liegt in dist/ und trägt den Namen seines Inhalts (sonst gehörte der
       Zwilling zu einem anderen Bild), und beide Seiten nennen dem
       Ladebalken die Summe ihrer Bytes (opts.texBytes; ohne sie stünde
       der Teil Halle voll, während die Bilder noch laden). Klinke
       MIN_ABLAGE. Ein Bau, der eine Halle wieder mit eingebetteten Bildern
       schreibt, reißt hier.
   [8] Stücke (28.11.2026, Hangar-Leistung, Paket P3): Der Viewer
       entpackt jedes Draco-Stück in einem Worker (Entpacker in
       assets/hangar-viewer.js). Eines ab ENTPACKER.gross nimmt seinen
       Worker aus dem Pool und läuft auf einem Kern allein, und der
       Speicher eines Workers wächst mit dem größten Stück, das er je
       hatte. Die XL-Halle trug zwei solche Stücke (3,5 und 3,1 MiB, je
       ein Material über die ganze Halle), die noch liefen, als die
       anderen Kerne längst fertig waren. Der Bau teilt darum jedes Stück
       über TEIL_DREIECKE (scripts/lib/hall-teile.mjs), und jedes Teil
       packt mit dem Raster des ganzen Stücks
       (scripts/lib/draco-raster.mjs), sonst klafften die Kanten zwischen
       den Teilen (die Falle aus verify:hangar-hall [6]). Je
       ausgelieferter Halle aus GETEILT: kein Stück ab der Grenze, die
       der ausgelieferte Viewer nennt; je geteiltem Stück alle Teile da
       und richtig gezählt, ein Material, ein Raster in allen Teilen,
       jeder Lagewert auf diesem Raster (Schritt Kante/(2^16-1), so packt
       der Bau die Lage der vollen Hallen), und das Raster ist der Quader
       aller Teile zusammen, also das, womit Draco das ungeteilte Stück
       gepackt hätte. Eine Halle, die noch vor P3 gebaut ist, wird
       genannt und ist kein FEHLER; ein Eintrag in GETEILT ohne
       ausgelieferte Halle ist einer (Zombie). Klinke MIN_TEILE.
   [9] Werkhalle (28.11.2026, Large-Ausbau; Krisz zur Bildtafel „passt“):
       Die Werkhalle der Bodenfahrzeuge steht nicht mehr nur hinter der
       Westnische der Halle von Revel & York (verify:hangar-hall [18]),
       sondern hinter der Drohnenbucht West der Large-Halle; die Kamera
       fährt durch deren Tunnel hinein. Wo, nennt der Viewer je Halle
       (WERK_ORTE, werkOrt), die Bühne schneidet die Stirnwand auf
       (hgDoor), verwirft, was die Halle in die Garage ragen lässt
       (hgWerkG), und stellt Schild, Pfeile und Torlicht. Ob das am Modell
       passt, sieht man im Browser erst, wenn man hinfährt. Hier: Beide
       Seiten schicken Bodenfahrzeuge in dieselbe Stufe (werkHalle), nur
       deren Halle bekommt die Garage, der Viewer kennt für sie einen Ort,
       und jeder Ort hat seine Halle mit Garage (Zombie-Wächter). Am
       ausgelieferten Modell, in Hallenmetern wie die Bühne: Der Schnitt
       trifft die Stirnwand (Dreiecke über der Klinke), im Innenraum der
       Garage steht keine Fläche der Halle, die der Shader nicht verwirft,
       die Fahrt auf der Achse ist frei (je Strecke fünf Strahlen, ohne
       was der Shader verwirft, auch genau auf dem Punkt zwischen zwei
       Strecken; eine Selbstprobe hält das fest), das Schild ist von der Halle aus frei zu
       sehen und hat 0,6 m dahinter die Wand, das Torlicht ist aus dem
       Tunnel zu sehen und sitzt am Rahmen des Durchgangs, unter jedem
       Pfeil liegt Boden auf seiner Höhe. Klinken je Halle
       (KLINKE_WERK_FEST), MIN_WERK_FEST.
  [10] Crew an den Szenen (03.12.2026, Large-Ausbau; Krisz zur Bildtafel
       „passt“: Arbeiter auch an Fracht, Munition, Betankung, Wartung und
       am Tunnel). Die Crew mit Skelett geht nicht nur um das Schiff,
       einige stehen an festen Plätzen der Arbeitsszenen und an der
       Zufahrt zur Werkhalle (CREW_SZENEN im Viewer, setCount(alle,
       szenen) im Crew-Modul, wie viele je Stufe: CREW_ZAHL). Die Bühne
       stellt jede Figur dorthin, ohne zu messen. Hier am ausgelieferten
       Modell, mit der Rechnung des Viewers (szenePunkte, dekoGlieder):
       Der Block ist der, den die Bühne nimmt (crewSzenen); jeder Platz
       liegt in einer Zone der Deko oder an der Zufahrt, mit Standort,
       Blickpunkt und Abläufen, die das ausgelieferte Crew-Modul kennt
       (SZENE_ARBEIT, die Schlüssel von WORK); je Stufe stehen, wie das
       Modul teilt, so viele Figuren insgesamt und an den Szenen, wie
       CREW_ZAHL verspricht, und keine Stufe hat mehr als die darüber. Je Platz: nicht im Feld
       des Aufzugs (sonst führe die Figur mit hinab), nicht in der Halle,
       Boden darunter, nicht in einem Stück der Deko, 1 m zu jeder anderen
       Figur; in einer Zone am Blickpunkt ein Stück dieser Zone, an der
       Zufahrt vor der Mündung, neben der Fahrt durch den Durchgang und
       mit Blick zur Mündung. Gegenprobe im selben Lauf: hinter jedem
       Platz trifft dieselbe Messung die Wand (Quader vom Bezugspunkt der
       Zone zur Wand hin wie [5], an der Zufahrt die Wand neben der
       Mündung). Klinken je Halle (KLINKE_SZENEN), MIN_SZENEN_HALLEN.

   Schiene A: liest dist/ und für [3] das Manifest
   src/data/hangar-assets.json. Kein git, kein Netz, kein Kindprozess. Im
   Live-Bau gibt es keinen Hangar (nurMitHangar in der Registry).

   VORGEFUEHRT ROT (14.11.2026, a bis i am PC gegen die gebaute
   Large-Halle, bevor ihr Modell im Repo lag; k im Cloud-Rechner gegen den
   Vorschau-Bau mit ihr). Jede Gegenprobe verändert dist/ (b eine Kopie des
   Skripts, k dazu das Manifest) und stellt danach zurück; der Lauf danach
   war grün:
   (a) Einrichtungsdatei der Halle in dist/: „[4] dist/hangar/hall/ traegt
       util-lrgtop.furniture.glb: Die Seite laedt fuer eine Halle fester
       Groesse nur ihr Modell …“. So stand es ungestellt auch im ersten
       Lauf, bevor build-hall-furniture die Halle ausließ (dazu
       util-lrgtop.patch.glb).
   (b) Klinke der Schrift ein Dreieck über dem Modell: „[3] util-lrgtop:
       das Modell traegt 2089 Dreiecke Schrift, Klinke 2090 …“
   (c) beide Seiten nennen den Boden der ersten Fassung (floor 2.25):
       „[2] … das Lot trifft den Boden des ausgelieferten Modells bei
       2.501, die Seite nennt 2.25 … stuende um 0.251 m daneben“, „[2] …
       die Oberseite der Plattform liegt im Modell bei 2.5, der Boden der
       Seite bei 2.25 …“, „[3] … das Manifest nennt den Boden bei 2.501,
       die Seite bei 2.25“
   (d) die Bahnen nennen für die Plattform den Knoten aufzug_pax: „[2] …
       1 Bahn(en) ohne Knoten mit Netz im Modell (aufzug_pax) …“
   (e) util-lrgtop.lights.json aus dist/ genommen: „[1] util-lrgtop: die
       Lampen des Spiels (lights: …) fehlt in dist/ …“
   (f) HALL_FEST.pad.from -100 statt -108: „[2] … die Landeflaeche (Mitte
       -68, 112) sitzt nicht mitten im Feld des Aufzugs (Mitte -72.001,
       112) …“
   (g) ein Schirm ohne Bild hell (Grundfarbe 0.9 im JSON der GLB, gleich
       viele Zeichen, die Datei bleibt gleich groß): „[3] … das Modell
       traegt 188 Dreiecke ausgeschalteter Schirme (9 Materialien …),
       Klinke 196 …“ und „[3] … 1 Schirm(e) ohne Bild sind hell:
       lowtech_alpha_prop_screens_02_mtl_screen_01_03 (0.9, 0.9, 0.9, 8
       Dreiecke) …“
   (h) nur de/hangar.html nennt floor 2.25: „[1] hangar.html und
       de/hangar.html liefern verschiedene Hallen aus (Stufe L: floor) …“
   (i) screen_off_01_mtl__00 umgefärbt (hinter „_mtl_“ weist sein Name es
       nicht als Schirm aus): „[3] … 142 Dreiecke ausgeschalteter Schirme
       (9 Materialien …), Klinke 196 …“
   (k) 14.11.2026, mit den Frachtaufzügen im Modell (Kind-Container,
       scripts/lib/hall-kinder.mjs) und den Klinken dafür: die Halle des
       Stands davor, ohne die beiden Aufzüge (Modell, Lampen und Manifest
       getauscht, `bytes` der Seiten angepasst), 7 FEHLER: „[3] … 196
       Dreiecke ausgeschalteter Schirme …, Klinke 244 …“, „[3] … 2089
       Dreiecke Schrift, Klinke 2337 …“, „[3] … 678 Lampen des Spiels,
       Klinke 798“, „[3] … 10 vom Build ausgeschaltete Schirme, Klinke
       13“, „[3] … 7 Tafeln mit dem Logo des Betreibers, Klinke 9“, „[3] …
       130 Netze mit Aufklebern, Klinke 148“, „[3] … 1.27 % Blickstrahlen
       ins Leere, Obergrenze 0.3 …“ (an der Stelle jedes Aufzugs stand ein
       Loch von 48 x 32 m in der Längswand). Die Zahlen in (b), (g) und (i)
       sind die ihres Tages, vor den Aufzügen.
   (l) 14.11.2026, Befund von CodeRabbit an PR #371: Die Klinke der Lampen
       las ihre Zahl aus dem Manifest, die ausgelieferte Lampendatei
       wurde nur auf ihr Dasein geprüft. Mit einer leeren Liste in
       dist/hangar/hall/util-lrgtop.lights.json ({"v":2,"lights":[]})
       blieb das Tor grün („798 Lampen“), und die Halle hätte mit dem
       Bühnenlicht gestanden. Seither liest [3] die Datei selbst, an
       ihr fünfmal gebrochen:
       leere Liste: „[3] … die ausgelieferte Lampendatei traegt 0
       Lampen, das Manifest nennt 798 …“ und „[3] … 0 Lampen des
       Spiels, Klinke 798“;
       Fassung 1 statt 2: „[3] … nennt die Fassung 1, die Buehne nimmt
       Lampen erst ab Fassung 2 …“;
       einer Lampe den Ort genommen: „[3] … 1 von 798 Lampen der
       ausgelieferten Datei sind unvollstaendig …“ und „[3] … 797 Lampen
       des Spiels, die die Buehne setzt …, Klinke 798“ (Wortlaut seit m);
       nach 5000 Zeichen abgeschnitten: „[3] … die ausgelieferte
       Lampendatei laesst sich nicht lesen …“;
       auf 700 Lampen gekürzt: „[3] … traegt 700 Lampen, das Manifest
       nennt 798 …“ und „[3] … 700 Lampen des Spiels, Klinke 798“.
   (m) 14.11.2026, zweite Runde desselben Reviews: (l) zählte jeden
       wohlgeformten Eintrag. Die Bühne lässt aber Umgebungslicht,
       Einträge ohne Stärke und Flächenlicht unter 1 m weg; mit 798
       Einträgen der Art „ambient“ blieb das Tor von (l) grün, und die
       Halle hätte mit dem Bühnenlicht gestanden. Das Tor zählt seither
       mit der Regel des Viewers selbst (hallLampeGilt, aus dem
       ausgelieferten Modul), fünfmal gebrochen:
       alle 798 Einträge „ambient“: „[3] … 0 Lampen des Spiels, die die
       Buehne setzt (von 798 in der ausgelieferten Datei; 798 laesst sie
       weg: Umgebungslicht, ohne Staerke oder Flaechenlicht unter 1 m),
       Klinke 798“;
       die 50 Flächenlichter auf 0,5 m Reichweite: „[3] … 748 Lampen …
       (… 50 laesst sie weg …), Klinke 798“;
       einer Lampe die Stärke 0: „[3] … 797 Lampen … (… 1 laesst sie weg
       …), Klinke 798“;
       im ausgelieferten Viewer wählt loadHallLights wieder mit eigener
       Regel: „[3] … die Buehne waehlt ihre Lampen nicht mehr mit
       hallLampeGilt aus (loadHallLights) …“;
       der ausgelieferte Viewer gibt hallLampeGilt nicht mehr heraus:
       „[3] … der Viewer nennt nicht mehr, welche Lampen er setzt …“.
   (n) 14.11.2026, dritte Runde desselben Reviews: Die Seite nannte die
       Bahnen des Aufzugs, sobald die Datei <halle>.aufzug.json auf der
       Platte lag, auch wenn der letzte Bau der Halle keinen Aufzug mehr
       gemeldet hatte; die Datei eines früheren Baus blieb liegen. Jetzt
       fragt die Seite das Manifest (aufzugOf in HangarApp.astro), der
       Bau räumt die Datei weg, wenn er keinen Aufzug baut, und [4] hält
       den Ordner frei davon. Zweimal gebrochen:
       eine zweite Datei util-medtop.aufzug.json in dist/hangar/hall/:
       „[4] dist/hangar/hall/ traegt util-medtop.aufzug.json, und keine
       Hangarseite nennt sie: der Rest eines frueheren Baus …“;
       das Manifest ohne den Eintrag aufzug der Large-Halle, die Datei
       liegt weiter in public/, neu gebaut: Die Seite nennt sie nicht
       mehr, 3 FEHLER: „[1] util-lrgtop: die Bahnen ihres Aufzugs
       (aufzug: nicht genannt) fehlt in dist/ …“, „[1] nur 0 Halle(n)
       fester Groesse ausgeliefert, Klinke 1“ und „[4] dist/hangar/hall/
       traegt util-lrgtop.aufzug.json, und keine Hangarseite nennt sie
       …“.
   (o) 15.11.2026, mit den Türen der neun Personenaufzüge und der
       Abgabe-Nische im Modell und der Klinke kinder (der Build zählt die
       eingehängten Kind-Container am Rohmodell, kinderBestand in
       scripts/lib/hall-kinder.mjs), am Vorschau-Bau im Cloud-Rechner;
       verändert wurde das Manifest, danach zurückgestellt. Zweimal
       gebrochen:
       ohne den Eintrag kinder (so nennt es jeder Bau vor diesem Stand):
       „[3] util-lrgtop: keine Kind-Container mit Geometrie eingehaengt
       (das Manifest nennt keinen; …), Klinke 14“;
       mit den Zahlen der Halle ohne ihre Türen (kinder 4: die beiden
       Frachtaufzüge und ihre Kabinen; 148 Netze mit Aufklebern), 2
       FEHLER: „[3] … 148 Netze mit Aufklebern, Klinke 150“ und „[3] … 4
       Kind-Container mit Geometrie eingehaengt
       (elev_util_cargo_hangar_lrg_a 2,
       hangar_component_module_cargo_elevator_lrg 2; …), Klinke 14“.
   (p) 15.11.2026, mit dem Grundlicht der Halle (Krisz zur ausgelieferten
       Halle: „viel zu dunkel“, Wände und Decke standen im Schwarz),
       fünfmal am ausgelieferten Viewer gebrochen:
       HALL_FEST ohne grund: „[2] util-lrgtop: die Halle hat kein
       Grundlicht (HALL_FEST.grund null) — Waende und Decke stuenden im
       Schwarz …“;
       grund 2 statt 4.5: „[2] util-lrgtop: das Grundlicht am Boden ist 2
       (Waende) und 2 (Flaechen nach oben), Klinke 3 …“;
       loadHallLights reicht buildHallVolume die Halle nicht mehr durch:
       „[2] der ausgelieferte Viewer legt das Grundlicht der Hallen nicht
       ins Lichtgitter …“ (diese Naht las nur den Quelltext, (q) ersetzt
       sie);
       VOL_GRUND.decke 0 statt 0.4: „[2] util-lrgtop: das Grundlicht
       faellt unter der Decke oder an Unterseiten auf null (Decke 0, …)
       — die Decke staende schwarz“;
       hallGrund ohne export: „[2] util-lrgtop: der ausgelieferte Viewer
       nennt das Grundlicht seiner Hallen nicht mehr (hallGrund) …“.
   (q) 15.11.2026, nach dem Review zu PR #380 (CodeRabbit: Wer die
       Additionen ins Gitter streicht, lässt hallGrund und die
       durchgereichte Halle im Quelltext stehen, die Naht aus (p) blieb
       grün). Seither rechnet das Tor das Gitter selbst nach
       (scripts/lib/hall-gitter.mjs). Sechsmal am ausgelieferten Viewer
       gebrochen, dazu die vier übrigen Brüche aus (p) mit denselben
       Meldungen wie dort:
       der Fall aus dem Review, die drei Zeilen mit den Additionen
       gestrichen: „[2] util-lrgtop: das Grundlicht kommt im Lichtgitter
       des Viewers nicht so an, wie hallGrund es nennt (ohne Lampen
       gerechnet, 286452 Zellen): +x an 286452 Zellen, zuerst in der
       Schicht -1 m ueber dem Boden 0 statt 4.5; -x …; +y …; -y … 0 statt
       2.7; +z …; -z …; Lichtfarbe Rot … 1 statt 0.843; Lichtfarbe Blau …
       1 statt 1.1241 — …“;
       nur die Addition für Unterseiten gestrichen: dieselbe Meldung mit
       „-y an 286452 Zellen, … 0 statt 2.7“ allein;
       = statt += für +x: „[3] util-lrgtop: Lampenlicht und Grundlicht
       stehen nicht zusammen im Lichtgitter: An 89361 von 1718712 Werten
       ist das Gitter mit beidem nicht ihre Summe (zuerst +x: 3.666 statt
       0.0151 der Lampen plus 3.666 Grundlicht) — …“;
       Grundlicht 2 für jede Halle ohne Eintrag: „[2] util-lrgtop: ohne
       Lampen und ohne den Namen der Halle steht Licht im Gitter (1718712
       Werte ueber null, der hoechste 2) — …“;
       die Bühne reicht hallGitter nur den Raum ({ room: h.room }): „[2]
       die Buehne des ausgelieferten Viewers rechnet ihr Lichtgitter nicht
       mit hallGitter und ihrer Halle (1 Aufruf(e) in loadHallLights:
       Zeile 9207 hallGitter(…, { room: h.room }, f, slicer(12, rast)),
       das zweite Argument ist nicht die Halle; …) — …“;
       hallGitter ohne export: „[2] util-lrgtop: der ausgelieferte Viewer
       gibt sein Lichtgitter nicht mehr heraus (hallGitter, VOL_STEP,
       VOL_GRUND) — …“.
       Jede dieser Formen und weitere (jede Richtung einzeln, Höhe nicht
       beachtet, Farbe weiß, das größere statt der Summe, Lampenlicht
       gelöscht) bricht tests/e2e/hall-gitter.test.js am Viewer des Repos.
   (r) 15.11.2026, zweite Runde zu PR #380 (CodeRabbit: const vol = await
       hallGitter(…); vol.a = null; vol.b = null; galt der Naht aus (q)
       als geladen, ein Zuweisungsziel ist auch ein Feldzugriff). Die Naht
       zählt seither nur, wo der Wert eines Felds genommen wird. Wohin er
       danach geht, sagt kein Syntaxbaum: Das misst jetzt die laufende
       Bühne an ihren Uniformen (gitterDunkel, check:hangar-shader, dort
       im Kopf unter LICHTGITTER), und das Tor hält hier fest, dass
       gitterDunkel am nachgerechneten Gitter dessen dunkelste Stelle
       nennt. Dreimal am ausgelieferten Viewer gebrochen:
       der Fall aus dem Review, die Bühne lädt nichts und überschreibt
       das Ergebnis (vol.a = null; vol.b = null;): „[2] die Buehne des
       ausgelieferten Viewers rechnet ihr Lichtgitter nicht mit hallGitter
       und ihrer Halle (1 Aufruf(e) in loadHallLights: Zeile 9220
       hallGitter(…, h, f, slicer(12, rast)), sein Ergebnis wird nicht
       gewartet, benannt und mit a und b gelesen; …) — …“ (der Stand
       davor blieb mit demselben Eingriff grün);
       gitterDunkel zählt das Rot der Lichtfarbe mit: „[2] util-lrgtop:
       der ausgelieferte Viewer nennt die dunkelste Stelle seines
       Lichtgitters nicht so, wie sie in den Zellen steht (gitterDunkel:
       0.8428, in den Zellen: 1.0791) — an dieser Zahl misst
       check:hangar-shader, ob die laufende Buehne das Gitter mit dem
       Grundlicht geladen hat; die Messung dort sagte nichts mehr“;
       gitterDunkel ohne export: dieselbe Meldung mit „gitterDunkel:
       nichts“.
       Jede Form eines Feldzugriffs, der nicht liest (Ziel einer
       Zuweisung, Muster, Schleifenkopf, delete, ++, void, typeof, für
       sich stehend), steht mit ihrem echten Lauf in
       tests/e2e/hall-gitter.test.js, dazu die Grenze der Naht: Formen,
       die lesen und nichts laden.
   (s) 15.11.2026, gedämpfte Lichtgruppen (HALL_FEST.daempf): Die Lampen
       in den Kabinen der Frachtaufzüge hängen wenige Meter über ihrem
       Boden; mit der Stärke der Halle (licht 16) brannte er aus. Fünfmal
       am ausgelieferten Viewer gebrochen und einmal an einer Kopie des
       Tors, je 1 FEHLER:
       die Dämpfung nennt eine Gruppe, von der die ausgelieferte Datei
       keine Lampe trägt (…_lrg_b statt …_lrg_a): „[3] util-lrgtop:
       HALL_FEST.daempf nennt die Lichtgruppe
       lg_elev_util_cargo_hangar_lrg_b, die ausgelieferte Lampendatei
       traegt keine Lampe von ihr — die Daempfung hat ihren Anlass
       verloren (Gruppe umbenannt oder nicht mehr geholt): den Eintrag
       streichen oder an den neuen Namen anpassen“;
       Faktor 1,5: „[3] util-lrgtop:
       HALL_FEST.daempf.lg_elev_util_cargo_hangar_lrg_a ist 1.5, erwartet
       ein Faktor zwischen 0 und 1 — 1 und mehr daempft nicht, 0 und
       weniger loescht die Lampen der Gruppe“;
       hallLampenStaerke rechnet die Dämpfung nicht ein: „[3] util-lrgtop:
       114 von 114 Lampen der Lichtgruppe lg_elev_util_cargo_hangar_lrg_a
       bekommen vom Viewer nicht die gedaempfte Staerke
       (hallLampenStaerke: 16 fuer lg_elev_util_cargo_hangar_lrg_a-000,
       erwartet licht 16 mal 0.25) — der Boden unter ihnen wuerde wieder
       ausbrennen“;
       hallLampenStaerke ohne export: „[3] util-lrgtop: der Viewer nennt
       die Staerke seiner Lampen nicht mehr (hallLampenStaerke,
       lampenGruppe), HALL_FEST.daempf nennt aber 1 Lichtgruppe(n) — ob
       ihre Lampen gedaempft werden, liesse sich nur raten“;
       HALL_FEST ohne daempf (die Klinke gedaempft): „[3] util-lrgtop: der
       Viewer daempft 0 Lampen der ausgelieferten Datei, Klinke 114 —
       Lampen, die wenige Meter ueber ihrem Boden haengen, bekommen wieder
       die volle Staerke der Halle, der Boden unter ihnen brennt aus
       (HALL_FEST.daempf im Viewer; in util-lrgtop die Kabinen der
       Frachtaufzuege)“;
       die Halle dämpft und trägt keine Klinke gedaempft (Kopie des Tors
       ohne den Eintrag, der Viewer unverändert): „[3] util-lrgtop:
       HALL_FEST.daempf nennt 1 Lichtgruppe(n), die Halle hat keine Klinke
       gedaempft (KLINKE) — fiele die Daempfung wieder weg, bliebe das Tor
       gruen“.
       Bleibt hier grün und reißt im Test: lampenGruppe nimmt nur eine
       Nummer vom Namen (keine gedämpfte Gruppe dieser Halle trägt zwei);
       tests/e2e/hall-lampen.test.js hält die Regel am Viewer des Repos,
       dort viermal vorgeführt rot (eine Nummer, ohne Dämpfung gerechnet,
       Gruppe nach dem Anfang des Namens, HALL_FEST ohne daempf).
       Nicht hier geprüft: dass die Bühne ihre Lampen mit
       hallLampenStaerke hebt. Das misst check:hangar-shader an ihrer
       Zeile „… Spiellampen … gesetzt, N gedämpft“ (dort im Kopf unter
       GEDAEMPFTE LAMPEN).
   (t) 15.11.2026, Flächenlichter entlang ihrer eigenen Achse (Lesart
       achse, scripts/lib/hall-lights.mjs): Von der nächsten Fläche weg
       gedreht zeigten in der Large-Halle 22 von 58 ihrer eigenen Richtung
       entgegen. Viermal an der ausgelieferten Lampendatei gebrochen und
       einmal an einer Kopie des Tors, je 1 FEHLER:
       die Datei nennt keine Lesart (so stand sie bis zu diesem Tag):
       „[3] util-lrgtop: die ausgelieferte Lampendatei nennt fuer ihre
       Flaechenlichter die Lesart null, erwartet "achse" — in den Hallen
       fester Groesse strahlen sie entlang ihrer eigenen Achse; von der
       naechsten Flaeche weg gedreht zeigen die Deckenpaneele der Kabinen
       an die Decke und Lampen unter dem Dach in die Kehle
       (FLAECHEN_LESART in build-hangar-assets.mjs, die Halle am PC neu
       bauen)“;
       ein Flächenlicht trägt einen Abstand zu einer Fläche (den schreibt
       nur die alte Lesart): „[3] util-lrgtop: 1 von 58 Flaechenlichtern
       der ausgelieferten Datei tragen einen Abstand zu einer Flaeche
       (gap, zuerst lg_hangar_lrgtop-004), die Datei nennt aber die
       Lesart achse — Liste und Lesart stammen nicht aus demselben Bau“;
       ein Flächenlicht ohne Richtung, und eines mit halber Länge:
       „[3] util-lrgtop: 1 von 58 Flaechenlichtern der ausgelieferten
       Datei tragen keine Richtung der Laenge 1 (zuerst
       lg_hangar_lrgtop-004: null) — sie strahlten rundum, auch in die
       Wand, an der sie sitzen“ (im zweiten Lauf „… [0,-0.5,0]“);
       die Klinke flaechen um eins über dem Bestand (Kopie des Tors):
       „[3] util-lrgtop: 58 Flaechenlichter entlang ihrer eigenen Achse
       in der ausgelieferten Datei, Klinke 59“.
       Nicht hier geprüft: dass die Richtung die des Spiels ist. Die
       Achsen der Lichtknoten kennt nur der Build am PC;
       tests/e2e/hall-licht-richtung.test.js hält die Regel am echten
       Strahl gegen ein kleines Modell, dort viermal vorgeführt rot (die
       Lesart nicht beachtet, eine unbekannte still hingenommen, ein
       Licht ohne Richtung behält sie, hindurch als weg gezählt).
   (u) 15.11.2026, Lampen, die im Spiel in Ruhe dunkel sind
       (scripts/lib/hall-ruhe.mjs): Der Export schrieb sie mit ihrem
       nächsten Zustand, der Stärke hat, und so brannten in der
       Large-Halle 86 Warnleuchten, Notlichter und Strahler. Fünfmal an
       der ausgelieferten Lampendatei gebrochen und zweimal an einer Kopie
       des Tors, je 1 FEHLER:
       die Datei nennt die Regel nicht (ohne ruhe, und mit ruhe ohne
       gruppen): „[3] util-lrgtop: die ausgelieferte Lampendatei nennt
       nicht, welche Lampen im Spiel in Ruhe dunkel sind und wegblieben
       (ruhe mit weg und gruppen) — ohne die Liste des Extraktors brennen
       Warnleuchten, Notlicht und die Strahler in der Grube unter der
       Plattform, die das Spiel erst schaltet (<halle>.ruhe.json fehlt
       neben dem Rohmodell: Halle am PC neu holen und bauen)“;
       eine Lampe der Datei trägt einen der genannten Namen: „[3]
       util-lrgtop: 1 Lampe(n) der ausgelieferten Datei sind im Spiel in
       Ruhe dunkel (zuerst lg_hangar_lrgtop-008); die Datei nennt sie
       selbst unter ruhe — Liste und Lampen stammen nicht aus demselben
       Bau“;
       die Datei nennt eine Lampe weniger als das Manifest: „[3]
       util-lrgtop: die ausgelieferte Lampendatei nennt 85 in Ruhe dunkle
       Lampen, das Manifest 86 — Datei und Manifest stammen nicht aus
       demselben Bau (gemeinsam einchecken)“;
       die Datei nennt weniger Lampen als Namen: „[3] util-lrgtop: die
       ausgelieferte Lampendatei nennt 80 weggelassene Lampen, ihre
       Gruppen nennen 81 Namen — jeder Name steht fuer wenigstens eine
       Lampe“;
       die Klinke ruhe um eins über dem Bestand (Kopie des Tors): „[3]
       util-lrgtop: 86 in Ruhe dunkle Lampen blieben weg, Klinke 87 — die
       Liste nennt weniger als gemessen, ein Teil der Warnleuchten und
       des Notlichts brennt wieder (ein Container fehlt in
       <halle>.ruhe.json, oder das Spiel hat die Lampen geaendert: dann
       die Klinke per Commit mit Ursache senken)“;
       die Halle lässt Lampen weg und trägt keine Klinke ruhe (Kopie des
       Tors ohne den Eintrag): „[3] util-lrgtop: die ausgelieferte
       Lampendatei laesst in Ruhe dunkle Lampen weg (ruhe), die Halle hat
       keine Klinke ruhe (KLINKE) — fiele die Regel wieder weg, bliebe
       das Tor gruen“.
       Nicht hier geprüft: dass die Liste die richtigen Lampen nennt. Das
       hält der Extraktor am PC gegen das Protokoll seines Exports (jede
       Lampe jeder exportierten Gruppe mit der Stärke ihres Zustands,
       sonst bricht er ab), und der Build bricht ab, wenn ein genannter
       Lichtknoten nicht so oft im Modell steht, wie die Liste sagt.
       tests/e2e/hall-ruhe.test.js hält beides an kleinen Entities und
       Protokollen, dort sechsmal vorgeführt rot (auxiliary gilt als
       brennend, ohne die Probe am Protokoll, ohne Exemplare gezählt, ein
       Name öfter im Modell als in der Liste, Kinder ohne Lichter
       mitgezählt, dieselbe Gruppe in zwei Containern).
   (v) 18.11.2026, das Bodentor offen neben dem Feld (offenImFeld aus
       scripts/lib/aufzug-dreh.mjs): Die Bahnen der rechten Torflügel der
       Medium-Halle fuhren, als die Hallen S, M und XL dazukamen, nach
       innen, weil ihr Halter im Spiel um 180° gedreht steht; im Bild lag
       das Schiff auf ihnen. An einer Kopie von dist/ (alles verlinkt, nur
       die geänderte Datei kopiert) die Bahnen der fünf rechten Flügel
       gespiegelt, 1 FEHLER: „[2] util-medtop: offen liegen 5 Teile des
       Tors ueber dem Feld des Aufzugs (aufzug_tor_02 2.18 x 88 m,
       aufzug_tor_03 6 x 88 m, aufzug_tor_04 6 x 88 m, aufzug_tor_05 6 x
       88 m) — sie fahren falsch herum, das Schiff stuende auf ihnen;
       Bahnen aus scripts/lib/aufzug-dreh.mjs neu bauen“.
       Die Riegel am Tor der XL-Halle, die um ihren Knochen schwenken,
       rechnet dieselbe Regel mit Drehung um den Drehpunkt; das hält
       tests/e2e/aufzug-dreh.test.js an einem kleinen Tor (ein Riegel,
       der offen ins Feld schwenkt, wird genannt, einer, der hinaus
       schwenkt, nicht; der Flügel falsch herum wird genannt), und der Build bricht dort ab, wo eine Bahn
       nicht zur Ruhelage des Knotenbaums passt.
       Nach dem Review von CodeRabbit an PR #389 fallen unvollständige
       Teile nicht mehr still aus der Probe: Jedes Teil braucht, was
       ownLift im Viewer verlangt (box, je Richtung zwei Schlüssel), ein
       Teil mit Drehdaten dazu keysRot mit zwei Schlüsseln je Richtung und
       einen Drehpunkt. Zweimal an einer Kopie von dist/ gebrochen:
       box des ersten Torteils der Medium-Halle gelöscht, 1 FEHLER: „[2]
       util-medtop: 1 Teil(e) des Bodentors unvollstaendig (aufzug_tor_00:
       ohne box) — der Viewer baute den Aufzug nicht oder zoege einen
       Riegel ohne Schwenk; Bahnen neu bauen“;
       am ersten Riegel der XL-Halle nur der letzte Schlüssel von
       keysRot.open behalten, 1 FEHLER: „[2] util-xltop: 1 Teil(e) des
       Bodentors unvollstaendig (aufzug_tor_34: keysRot.open mit 1
       Schluessel(n)) — …“.
       Zweite Runde desselben Reviews: Jeder Schlüssel muss aus endlichen
       Zahlen bestehen (vier in keys, fünf in keysRot mit einer Drehung,
       die nicht aus lauter Nullen ist), und das Feld des Aufzugs aus zwei
       Ecken zu je zwei Zahlen mit from kleiner als to; sonst ergaben
       Mitte und Überdeckung NaN, und kein Vergleich schlug an. Viermal an
       einer Kopie von dist/ gebrochen, je 1 FEHLER:
       an die Öffnungsbahn des ersten Torteils der Medium-Halle ein
       Schlüssel [1] gehängt: „[2] util-medtop: 1 Teil(e) des Bodentors
       unvollstaendig (aufzug_tor_00: keys.open[61] ist kein Schluessel
       aus 4 Zahlen) — …“;
       am ersten Riegel der XL-Halle ein Schlüssel von keysRot.open mit
       der Drehung 0,0,0,0: „[2] util-xltop: 1 Teil(e) des Bodentors
       unvollstaendig (aufzug_tor_34: keysRot.open[3] ist kein Schluessel
       aus 5 Zahlen mit einer Drehung) — …“;
       feld.from der Small-Halle leer: „[2] util-smltop: die Bahnen nennen
       das Feld des Aufzugs nicht als zwei Ecken aus je zwei Zahlen (feld
       {"from":[],"to":[66,72]})“;
       from und to der Large-Halle vertauscht: „[2] util-lrgtop: das Feld
       des Aufzugs ist leer oder verkehrt herum (from -28.001, 192, to
       -116, 32)“.
   (w) 18.11.2026, der Wartungsplatz am Schiff in jeder Halle fester
       Größe (dienstSatz im Viewer, dienst in der Zeile der Seite). Krisz:
       „die assets wieder um die schiffe herum platzieren in den neuen
       hallen“; seit PR #371 stand dort kein Gerät mehr. Viermal an einer
       Kopie von dist/ gebrochen:
       dienst der Medium-Halle aus beiden Seiten genommen, 2 FEHLER: „[1]
       util-medtop: die Seite nennt keinen Geraetesatz fuer den
       Wartungsplatz am Schiff (dienst) — in dieser Halle stuende kein
       Geraet um das Schiff“ und „[1] nur 3 Halle(n) fester Groesse mit
       dem Geraetesatz des Wartungsplatzes, Klinke 4“;
       der Viewer exportiert dienstSatz nicht mehr, 1 FEHLER: „[1] der
       Viewer nennt nicht mehr, welchen Geraetesatz eine Halle fuer den
       Wartungsplatz am Schiff nimmt (dienstSatz) — ob in den Hallen
       fester Groesse Geraet am Schiff steht, liesse sich nur raten“;
       der Viewer nimmt auch für Hallen fester Größe nur den Satz der
       Werkstatt (wie vor diesem Tag), 5 FEHLER, je Halle „[1]
       util-smltop: die Seite nennt den Geraetesatz, der Viewer nimmt
       fuer diese Halle aber keinen (dienstSatz) — der Wartungsplatz
       bliebe leer“ und „[1] nur 0 Halle(n) fester Groesse mit dem
       Geraetesatz des Wartungsplatzes, Klinke 4“;
       die Seite nennt für die XL-Halle eine Datei, die dist/ nicht hat,
       2 FEHLER: „[1] util-xltop: der Geraetesatz des Wartungsplatzes
       (/hangar/props/dienst-fehlt.glb) fehlt in dist/ — in dieser Halle
       stuende kein Geraet um das Schiff“ und die Klinke wie oben.
       Nicht hier geprüft: ob die Geräte dann auch am Schiff stehen. Das
       zählt check:hangar-shader im Browser (Klinke plaetze je Halle in
       KLINKE_FEST, dort vorgeführt rot).
       Die Klinken und Obergrenzen der neuen Hallen laufen durch dieselben
       Zeilen wie die der Large-Halle; an einer Kopie des Tors je eine
       verschoben (Tor der XL-Halle 39 statt 38, Dreiecke der Small-Halle
       höchstens 900000), 2 FEHLER: „[3] util-smltop: 929357 Dreiecke,
       Obergrenze 900000 — die Halle ist schwerer oder offener geworden“
       und „[3] util-xltop: 38 Teile des Bodentors, Klinke 39“.
   (x) 18.11.2026, Hauptstrahler und Lampenlicht im Gitter
       (HALL_FEST.strahler, HALL_FEST.gitter; Krisz: „wie man das auf dem
       nbild sieht ist die beleuchtung super kacke“): Die sechs Fluter
       über der Landefläche strahlten türkis und von beiden Seiten gleich
       stark, die Wände standen im gleichmäßigen Grundlicht. Vierzehnmal
       am ausgelieferten Viewer gebrochen und zweimal an einer Kopie des
       Tors, je 1 FEHLER:
       der Eintrag strahler fehlt: „[3] util-lrgtop: die Halle hat eine
       Klinke strahler (6), HALL_FEST nennt fuer sie keine Hauptstrahler
       mehr — ihre Fluter strahlten wieder in der Farbe des Spiels und
       von beiden Seiten gleich stark (Krisz, 18.11.2026: „die
       beleuchtung [ist] super kacke“)“;
       weiss 1,5: „[3] util-lrgtop: HALL_FEST.strahler ist
       {"ab":300,"weiss":1.5,"seiten":[1,0.5]}, erwartet ab ueber null
       (Spielstaerke), weiss von 0 bis 1 und seiten aus zwei Faktoren
       ueber null bis 2 (+x, -x)“;
       hallStrahler ohne export: „[3] util-lrgtop: der Viewer nennt seine
       Hauptstrahler nicht mehr (hallStrahler), HALL_FEST.strahler stellt
       aber welche — ob er sie stellt, liesse sich nur raten“;
       ab 700 (über jeder Lampe der Datei): „[3] util-lrgtop:
       HALL_FEST.strahler stellt Lampen ab der Staerke 700, die
       ausgelieferte Lampendatei traegt davon 0 auf der Seite +x der
       Landeflaeche und 0 auf -x — die Einstellung hat ihren Anlass
       verloren (die Datei nennt die Staerke ihrer Fluter anders, oder
       sie fehlen): ab anpassen oder den Eintrag streichen“;
       hallStrahler übergeht die Seite: „[3] util-lrgtop: 3 von 6
       Hauptstrahlern stellt der Viewer nicht, wie HALL_FEST.strahler es
       nennt (hallStrahler fuer lg_hangar_lrgtop-343 bei x -115.638:
       Staerke mal 1, Farbe [0.832,0.981,0.988], erwartet mal 0.5 und
       [0.832,0.981,0.988]) — das Schiff stuende wieder farbstichig oder
       von beiden Seiten gleich hell da“;
       hallStrahler mischt die Farbe nicht: dieselbe Meldung mit „6 von
       6“, „Farbe [0.521,0.947,0.965], erwartet mal 1 und
       [0.832,0.981,0.988]“;
       hallStrahler übergeht die Schwelle: „[3] util-lrgtop: der Viewer
       stellt 864 Lampen unter der Staerke 300 als Hauptstrahler (zuerst
       lg_hangar_lrgtop-000 mit 5) — Wandleuchten bekaemen die Farbe und
       den Faktor der Fluter“;
       die Schleife der Bühne ohne den Faktor (… * (s?.staerke ?? 1)
       gestrichen), und getrennt davon die Rangfolge ohne die
       Hauptstrahler zuerst: beide Male „[3] util-lrgtop: die Buehne des
       ausgelieferten Viewers stellt ihre Lampen nicht mehr mit
       hallStrahler, bevor sie Rangfolge und Gitter rechnet (…) — die
       Regel stuende im Viewer, ohne dass eine Lampe sie bekommt“;
       gitter 0: „[3] util-lrgtop: HALL_FEST.gitter ist 0, erwartet ein
       Faktor ueber null“;
       hallGitterLampen ohne export: „[3] util-lrgtop: der Viewer hebt das
       Lampenlicht seines Gitters nicht mehr (hallGitterLampen),
       HALL_FEST.gitter nennt aber 3 — die Waende stuenden wieder im
       gleichmaessigen Grundlicht, ohne dass man sieht, woher ihr Licht
       kommt“;
       hallGitterLampen hebt auch die Hauptstrahler: „[3] util-lrgtop:
       hallGitterLampen hebt die Lampen nicht, wie HALL_FEST.gitter es
       nennt (aus Staerke 2 und einem Hauptstrahler mit 5 wird [6,15],
       erwartet [6, 5])“;
       hallGitterLampen ändert die übergebene Liste: dieselbe Meldung mit
       „wird [6,5], erwartet [6, 5]; die uebergebene Liste ist danach
       veraendert“ (die Bühne zählt danach ihre gedämpften Lampen an
       derselben Liste);
       die Bühne reicht ihrem Gitter die Lampen ohne hallGitterLampen:
       „[3] util-lrgtop: die Buehne des ausgelieferten Viewers reicht
       ihrem Lichtgitter die Lampen nicht durch hallGitterLampen (…) —
       HALL_FEST.gitter 3 kaeme bei den Waenden nicht an“;
       die Klinke strahler um eins über dem Bestand (Kopie des Tors): „[3]
       util-lrgtop: der Viewer stellt 6 Hauptstrahler der ausgelieferten
       Datei, Klinke 7 — ein Teil der Fluter strahlt wieder in der Farbe
       des Spiels und mit voller Staerke“;
       die Halle ohne Klinke strahler (Kopie des Tors): „[3] util-lrgtop:
       HALL_FEST.strahler stellt 6 Hauptstrahler, die Halle hat keine
       Klinke strahler (KLINKE) — fiele die Einstellung wieder weg,
       bliebe das Tor gruen“.
       Nicht hier geprüft: ob die Halle damit gut aussieht. Das ist ein
       Sichturteil (.planning/WINDOWS.md). Dass die Schwelle nur die
       Fluter trifft, hält tests/e2e/hall-lampen.test.js an der
       Lampendatei (die stärkste übrige Lampe liegt unter der halben
       Schwelle), dort sechsmal vorgeführt rot. Dass die Bühne im Browser
       wirklich sechs stellt, hält check:hangar-shader gegen seine Klinke
       strahler.
   (xi) 20.11.2026, Hauptstrahler der XL-Halle mit bis und mal
       (HALL_FEST.strahler; Krisz: „Alles beheben“ zu den Bildern vom PC
       vom 19.11.2026, die Polaris stand in der XL-Halle fast schwarz):
       Die Fluter über den Längsseiten hängen dort 105 m hoch und 146 m
       von der Mitte des Felds; bis 1000 lässt die vier Strahler der
       Stirnwände gewöhnliche Lampen bleiben, mal 12 hebt die Fluter.
       Viermal am ausgelieferten Viewer gebrochen und einmal an einer
       Kopie des Tors, je 1 FEHLER:
       hallStrahler übergeht bis: „[3] util-xltop: der Viewer stellt 4
       Lampen ausserhalb der Staerke 300 bis unter 1000 als
       Hauptstrahler (zuerst Light-123512 mit 1000) — die Strahler
       darueber bekaemen Farbe und Faktor der Fluter, mit dem Faktor mal
       einen gleissenden Fleck am Boden“;
       hallStrahler übergeht mal: „[3] util-xltop: 4 von 4
       Hauptstrahlern stellt der Viewer nicht, wie HALL_FEST.strahler es
       nennt (hallStrahler fuer lg_hangar_xltop-372 bei x -10.965:
       Staerke mal 1, …, erwartet mal 12 …)“;
       mal 25 (über MAL_MAX) und bis 300 (nicht über ab): beide Male
       „[3] util-xltop: HALL_FEST.strahler ist {…}, erwartet ab ueber
       null (Spielstaerke), bis (wenn es steht) ueber ab, …, und mal
       (wenn es steht) ueber null bis 20“;
       die XL-Halle ohne Klinke strahler (Kopie des Tors): „[3]
       util-xltop: HALL_FEST.strahler stellt 4 Hauptstrahler, die Halle
       hat keine Klinke strahler (KLINKE) — fiele die Einstellung wieder
       weg, bliebe das Tor gruen“.
       Dieselben Brüche in tests/e2e/hall-lampen.test.js, viermal rot:
       bis übergangen („util-xltop: ab bis (1000) ist eine Lampe kein
       Hauptstrahler“ und „der stärkste Hauptstrahler hat 1000, bis ist
       1000“), mal übergangen („eine Lampe auf der Seite +x bekommt den
       ersten Faktor (mal 12)“, 1 statt 12), bis 2000 („bis 2000 nimmt
       keine Lampe der Datei aus: eine Ausnahme ohne Anlass“), mal 0
       („strahler.mal ist 0, erwartet ein Faktor über null“).
       Nicht hier geprüft: ob die Polaris damit gut aussieht
       (.planning/WINDOWS.md), und dass die Bühne im Browser vier
       Hauptstrahler stellt (check:hangar-shader, Klinke strahler in
       KLINKE_FEST).
   (xii) 24.11.2026, Hauptstrahler auch in Small und Medium (Krisz auf
       die Frage, ob das Licht der Large-Halle passt: „Schau doch
       selber“; beim Urteil an Bildern vom PC gefunden: Dieselben
       türkisen Fluter färbten dort Lack und Deck von 300i, 400i und
       Cutlass Black). HALL_FEST.strahler mit den Werten der Large-Halle,
       Klinke strahler 2 (Small) und 4 (Medium). Am Vorschau-Bau des
       Commits „Hangar: Licht der Large-Halle auch in Small und Medium“
       (gebaut als b630d6c0, bevor er auf den neuesten staging-Stand
       gesetzt wurde; derselbe Viewer) auf dem PC dreimal rot, je 1 FEHLER, danach
       zurückgestellt (Läufer .cache/licht/rot.ps1, nicht im Repo):
       util-smltop ohne strahler im ausgelieferten Viewer: „[3]
       util-smltop: die Halle hat eine Klinke strahler (2), HALL_FEST
       nennt fuer sie keine Hauptstrahler mehr — ihre Fluter strahlten
       wieder in der Farbe des Spiels …“; util-medtop ohne strahler:
       dasselbe für util-medtop mit „(4)“; eine Kopie des Tors ohne die
       Klinke strahler von util-smltop: „[3] util-smltop:
       HALL_FEST.strahler stellt 2 Hauptstrahler, die Halle hat keine
       Klinke strahler (KLINKE) — fiele die Einstellung wieder weg,
       bliebe das Tor gruen“. Ohne Eingriff grün: „2 Hauptstrahler ab
       Staerke 300 (1 auf +x mal 1, 1 auf -x mal 0.5, Anteil Weiss 0.65;
       Klinke 2)“ und „4 Hauptstrahler ab Staerke 300 (2 auf +x mal 1, 2
       auf -x mal 0.5, …; Klinke 4)“. Dass die Bühne sie im Browser
       stellt, hält check:hangar-shader (dort unter HAUPTSTRAHLER).
   (y) 21.11.2026, die Arbeitsszenen der Large-Halle ([5]; Krisz auf
       der Karte vom 15.11.2026: „Alle vier einbauen“). Einundzwanzig
       Eingriffe in den ausgelieferten Viewer (Block WORK_DEKO_FEST,
       dekoPlan), in beide Hangarseiten oder in eine Kopie des Tors,
       jeder rot, der Lauf danach grün (Läufer .cache/rot5.mjs, nicht im
       Repo):
       ein Container 0,6 m in die Kabinenwand: „… 1 Stuecke stecken in
       der Halle (fracht-west fracht_hurston_freight_container_a …: 386
       Dreiecke der Halle)“ und „… stehen nicht auf dem Boden ihrer Zone
       (… 9 von 25 Messpunkten …)“;
       die Schlauchtrommel ins Feld des Aufzugs: „… stehen im Feld des
       Aufzugs oder naeher als 1 m daran …“, dazu ineinander und ohne
       Boden;
       ein zweiter Container 0,3 m neben dem ersten: „… 1 Paare von
       Stuecken stecken ineinander …“;
       ein gestapeltes Stück 0,5 m höher: „… 1 Stuecke schweben (… auf
       3.26 m) …“;
       eine Kiste 4 m vor den Stapler: „… stehen vor einem Fahrzeug in
       seiner Fahrspur von 8 m …“;
       boden 0,5 für die Gasse der Betankung: „… 10 Stuecke stehen nicht
       auf dem Boden ihrer Zone …“;
       deko aus halls der Seiten genommen: „… die Seite gibt der Halle
       den Satz der Hallendeko nicht mit (halls.L.deko) …“;
       dekoPlan gibt für feste Hallen keinen Plan: „… die Buehne nimmt
       fuer diese Halle keinen Plan, der Block WORK_DEKO_FEST nennt aber
       einen (dekoPlan) …“;
       ein Knoten, den der Satz nicht trägt: „… der Satz traegt 1 Knoten
       nicht oder ohne Geometrie …“;
       aus „munition+treibstoff“: „… ist weder ein Arbeitsplatz noch
       eine Kategorie noch eine Zone des Katalogs …“;
       die Messung erst ab 60 m über dem Boden (Kopie des Tors): „… 0
       Zonen, hinter deren Bezugspunkt die Messung die Wand der Halle
       trifft …, Klinke 5“;
       die Zone der Wartung entfernt: „… 4 Zonen, Klinke 5“, „… 100
       Stuecke, Klinke 119“ und die Gegenprobe 4 von 5;
       Obergrenzen 400.000 und 300.000 (Kopie): „… 466070 Dreiecke Deko,
       Obergrenze 400000 …“ und „… 339085 … auf der mittleren Stufe,
       Obergrenze 300000 …“;
       der Block umbenannt: „[5] der ausgelieferte Viewer traegt keinen
       Block work-deko-fest …“ (in der Meldung mit seinen
       Kommentarzeichen);
       der Block leer: „… KLINKE_DEKO haelt Arbeitsszenen fuer diese
       Halle, WORK_DEKO_FEST nennt sie nicht mehr …“;
       spuren in einer Zone: „… spuren prueft dieses Tor nicht …“;
       eine Halle, die HALL_FEST nicht kennt: „… WORK_DEKO_FEST nennt die
       Halle, HALL_FEST kennt sie nicht …“;
       die Halle ohne Klinke (Kopie): „… die Halle traegt
       Arbeitsszenen, hat aber keine Klinke (KLINKE_DEKO) …“;
       stufe niedrig: „… stufe niedrig ist weder mittel noch hoch …“;
       der Block kein JSON mehr: „[5] WORK_DEKO_FEST im ausgelieferten
       Viewer ist kein JSON mehr …“;
       der Block null (nach dem Review von CodeRabbit): „[5]
       WORK_DEKO_FEST ist keine Liste { Halle: { zonen } }, sondern
       null“. Die erste Fassung meldete hier „keine Halle fester Groesse
       traegt Arbeitsszenen, nichts zu messen“ und blieb grün.
       Ebenso aus dem Review: Was auf einem anderen Stück liegt, braucht
       darunter nach oben zeigende Dreiecke. Die erste Fassung ließ
       Oberkante und Mitte in der Hülle genügen, und eine Kiste über
       einem offenen Rahmen galt als getragen (vorgeführt in
       tests/e2e/hall-deko.test.js, gegen die alte Fassung rot). Mit der
       Regel bleiben alle 45 gestapelten Stücke getragen, und das um
       0,5 m gehobene meldet weiter „… schweben …“.
       Nicht hier geprüft: ob die Szenen gut aussehen (.planning/
       WINDOWS.md #185), und dass die Bühne im Browser alle 119 Stücke
       stellt (check:hangar-shader, Klinke szenen in KLINKE_FEST, dort
       viermal vorgeführt rot).
   (z) 23.11.2026, die Ankunftsbilder ([6]) im Cloud-Rechner gegen den
       Vorschau-Bau, jede Gegenprobe in dist/ und danach zurückgestellt:
       util-xltop.webp gelöscht, werk.webp durch das Bild der Medium-Halle
       ersetzt und in de/hangar.html die Version von util-smltop um eine
       Stelle geändert, 4 FEHLER: „[6] hangar.html und de/hangar.html
       nennen verschiedene Ankunftsbilder …“, „[6] util-xltop:
       /hangar/ankunft/util-xltop.webp?v=66e44123 fehlt in dist/ …“, „[6]
       werk: … traegt die Version 5a61ec87, der Inhalt 2713c2b9 …“, „[6]
       nur 3 Ankunftsbild(er) in Ordnung, Klinke 5“; dazu `ankunft` aus
       beiden Seiten gestrichen, 6 FEHLER: je Halle „[6] util-smltop: kein
       Ankunftsbild (StageConfig ankunft) …“ und „[6] nur 0 … Klinke 5“.
   (ä) 27.11.2026, die Bilder der Hallen ([7]) im Cloud-Rechner gegen den
       Vorschau-Bau, jede Gegenprobe in dist/ und danach zurückgestellt.
       Erste Runde: die alte util-medtop.glb mit eingebetteten Bildern
       zurück, ein Bild der Ablage gelöscht, das drei Hallen nennen, in
       hangar.html die Bildsumme von util-smltop um 1 geändert, unter
       anderem „[7] hangar.html und de/hangar.html nennen dem Ladebalken
       verschiedene Bildsummen …“, „[7] util-xltop: 1 Bild(er) fehlen in
       dist/hangar/tex (7f3f60d9a37939b3) …“ und „[7] nur 0 Halle(n) …,
       Klinke 4“ (die alte Medium-Halle fiel schon in [1] an ihrer Größe).
       Zweite Runde, die Bytes der alten Medium-Halle in beiden Seiten
       nachgezogen und ein Bild der Ablage mit fremdem Inhalt: „[7]
       util-medtop: 250 von 250 Bildern noch im GLB …“ und „[7]
       util-smltop: 1 Bild(er) der Ablage tragen nicht den Namen ihres
       Inhalts (22b2b3c1917fca1e) …“. Dritte Runde, nur die Seiten: „[7]
       util-smltop: die Seite nennt dem Ladebalken keine Bytes …“ und
       „[7] util-lrgtop: die Seite nennt dem Ladebalken 8892878 Bytes …,
       sie haben 8893878 …“, Klinke 2 von 4. Dazu verify:hangar [17] mit
       einem gelöschten Bild, das nur die Hallen nennen: je Halle „[17]
       hall/util-lrgtop.glb -> 005450171df51a1a.webp fehlt …“.
   (ö) 28./29.11.2026, die Stücke ([8]) im Cloud-Rechner gegen den
       Vorschau-Bau, jede Gegenprobe in dist/ (die Bytes der XL-Halle in
       beiden Seiten nachgezogen) und danach zurückgestellt. Die ersten
       vier gegen eine im Cloud-Rechner geteilte Probe der XL-Halle, die
       anderen gegen die am PC gebaute:
       die ausgelieferte, ungeteilte XL-Halle: „[8] util-xltop: 2
       Stueck(e) ab 1048576 Bytes (Netz 50.1 3.54 MB, Netz 63.1 3.10 MB)
       — jedes nimmt beim Laden einen Worker des Entpackers aus dem Pool
       …“ (die Meldung nennt seither MiB);
       geteilt ohne den Mantel um Draco, jedes Teil auf seinem eigenen
       Raster: je Stück „[8] util-xltop Netz 50, Stueck 2: 2150239 von
       2498715 Lagewerten liegen nicht auf dem Raster ihres Stuecks (bis
       0.48 Schritte daneben, Schritt 5.51 mm) …“ und „[8] nur 0 Teil(e)
       auf dem Raster ihres Stuecks, Klinke 17 …“;
       ein Teil mit einem anderen Raster in den extras: „[8] util-xltop
       Netz 50, Stueck 2: die Teile nennen verschiedene Raster …“;
       das Raster in allen Teilen eines Stücks um 5,5 cm verschoben: „[8]
       util-xltop Netz 50, Stueck 2: das Raster ist nicht der Quader des
       ganzen Stuecks (Raster ab -22.360, …; die Teile zusammen ab
       -22.305, …) …“;
       ein Teil entfernt: „[8] util-xltop Netz 63, Stueck 3: 4 Teil(e) im
       Modell, die Teile nennen 5 — ein Teil fehlt oder steht doppelt“;
       ENTPACKER im Viewer ohne gross: „[8] der ausgelieferte Viewer nennt
       die Grenze seines Entpackers nicht mehr (ENTPACKER.gross) …“;
       GETEILT um eine Halle util-xxl erweitert (Kopie des Tors): „[8]
       util-xxl steht unter GETEILT, wird aber nicht als Halle fester
       Groesse ausgeliefert — der Eintrag hat seinen Anlass verloren“.
       Die Fälle mit weniger Teilen auf dem Raster nannten dazu die Klinke
       (11 und 12 von 17). Ohne Eingriff: 5 geteilte Stücke in 17 Teilen
       auf dem Raster ihres Stücks, größtes Stück 0,71 MiB.
   (ü) 29.11.2026, die volle Stufe der Hallen S und M ([3], VOLLE_STUFE)
       im Cloud-Rechner gegen den Vorschau-Bau, jede Gegenprobe in dist/
       und danach zurückgestellt: die ausgelieferte LOD-1-Halle S mit
       ihrem alten Manifest-Eintrag zurück (ihre Bytes in beiden Seiten
       nachgezogen), 6 FEHLER, darunter die beiden neuen: „[3]
       util-smltop: 929357 Dreiecke, Klinke der vollen Stufe 2306760
       (VOLLE_STUFE) — die Halle kam aus einer leichteren Stufe zurueck
       …“ und „[3] util-smltop: das Manifest nennt 4 aus der vollen Stufe
       geholte Schilder (schriftVoll), eine Halle aus der vollen Stufe
       holt keine nach …“, die Selbstauskunft „1 von 2 Halle(n)“; dazu
       die alte Halle in [7] (Bildsumme) und [8] (ungeteilt, Klinke 41).
       VOLLE_STUFE um eine Halle util-xxl erweitert (Kopie des Tors): „[3]
       util-xxl steht unter VOLLE_STUFE, wird aber nicht als Halle fester
       Groesse ausgeliefert — der Eintrag hat seinen Anlass verloren“.
       Ohne Eingriff: 2 von 2 Hallen über ihrer Klinke, 13 geteilte
       Stücke in 41 Teilen, größtes 0,88 MiB.
   (üi) 28.11.2026, die Werkhalle in der Large-Halle ([9]) im Cloud-Rechner
       gegen den Vorschau-Bau, je Gegenprobe der Viewer in dist/ geändert
       und danach zurückgestellt: versatz 3 m in die Halle: „[9]
       util-lrgtop: 0 Dreiecke der Stirnwand im Schnitt des Durchgangs,
       Klinke 1752 …“ und je Leiste „… sitzt nicht am Rahmen des
       Durchgangs …“; das Torlicht an seiner ersten Stelle (x −71,12, in
       der Stirnwand): „… die Leiste des Torlichts (x -71.12, z 35.08, …)
       sitzt nicht am Rahmen …“; die Zeile mit hgWerkG aus dem Shader
       genommen: „[9] util-lrgtop: 18 Dreiecke der Halle stehen im
       Innenraum der Garage …, und der Shader der Halle verwirft sie nicht
       mehr“; der Ort der Large-Halle umbenannt: „[9] WERK_ORTE nennt
       util-lrgtop-alt, HALL_FEST kennt die Halle nicht …“ und „[9]
       util-lrgtop: die Seite gibt der Halle die Garage mit, der Viewer
       kennt keinen Ort dafuer …“; das Schild 1,7 m vor die Wand: „…
       hinter dem Schild (x -49.5) liegt auf 0,6 m keine Wand …“; ein
       Pfeil 0,4 m hoch: „… der Pfeil bei x -62 liegt an 25 von 25
       Messpunkten nicht auf dem Boden …“. Jedes Mal dazu „[9] nur 0
       Halle(n) fester Groesse mit Werkhalle in Ordnung, Klinke 1“.
       Ungestellt rot war die erste Fassung selbst: Sie fand das Torlicht
       in der Stirnwand, das Rohr der Halle in der Garage und eine Fahrt
       durch Flächen, die der Schnitt verwirft (seither zählen sie nicht).
       29.11.2026: Die Ränder von hgWerkG liest [9] aus der Zuweisung in
       werkBauen; deren Form im Viewer in dist/ geändert („- 0.3 - 0“):
       „[9] util-lrgtop: 18 Dreiecke der Halle stehen im Innenraum der
       Garage …, (hgWerkG: Zeile im Shader oder Zuweisung in werkBauen
       nicht gefunden)“ (seit dem Review unten: „(hgWerkG: die Zuweisung
       von hallWerkG in werkBauen fehlt oder hat eine andere Form)“). Seither muss der Quader den gezählten Innenraum
       decken; mit 0,5 m statt 0,02 m vor dem Tor: „… (hgWerkG: sein Quader
       deckt den Innenraum nicht, Raender in werkBauen vor 0.5, seitlich
       0.3, oben 0.5 m, erlaubt hoechstens 0.3 vor dem Tor …)“.
       29.11.2026, nach dem Review: Treffer im Türquader zählen nur nicht,
       wenn der Shader ihn wirklich verwirft. Gegenproben im Viewer in
       dist/: die Zeile mit hgDoor aus hgCutOut genommen: „[9]
       util-lrgtop: der Shader der Halle verwirft den Durchgang nicht (die
       Zeile mit hgDoor fehlt in hgCutOut oder steht hinter einem return
       oder #if)“, dazu fünf Fahrten durch die Wand mit „(Folge davon …)“; den Aufruf
       hgCutOut( vHgP ) aus hallShader genommen: „… (hallShader ruft
       hgCutOut( vHgP ) im Fragment-Shader nicht mehr)“, und die Garage
       „… verwirft sie nicht mehr (hgWerkG: hallShader ruft …)“; das
       return von hgCut vor die Zeile mit hgDoor gezogen: „… steht hinter
       einem return“ für Tür und Garage; hallDoorB ohne wkBase.y: „… (die
       Zuweisung von hallDoor und hallDoorB in werkBauen fehlt oder hat
       eine andere Form)“; die Scheibe 0,2 statt 0,6 m vor der Wand: „…
       1424 Dreiecke der Stirnwand im Schnitt des Durchgangs, Klinke 1752“
       und fünf Fahrten durch die Wand. Auskommentiert statt gelöscht (dist/
       trägt Kommentare mit; die erste Fassung blieb dabei grün): die Zeile
       mit hgDoor („… fehlt in hgCutOut …“), der Aufruf in hallShader
       („… ruft hgCutOut( vHgP ) … nicht mehr“), m.userData.cut („… setzen
       userData.cut nicht mehr …“), hallDoor.value.set („… Zuweisung …“),
       die Zeile mit hgWerkG („… (hgWerkG: die Zeile mit hgWerkG fehlt in
       hgCutOut …)“). In hgCutOut auch die Zeile mit hgDoor in einem
       Blockkommentar oder in #if 0 … #endif: „… steht hinter einem return
       oder #if“, nur für die Tür, die Garage dahinter bleibt; die Abfrage
       hgCutOn < 0.25 statt < 0.5: nur „(hgCutOut beginnt nicht mehr mit
       der Abfrage von hgCutOn …)“, ohne Tür und Garage fälschlich
       mitzunennen. KONTROLLE, bleibt grün: derselbe Viewer mit CRLF (so
       liegt dist/ unter Windows; die erste Fassung fand dort hallShader
       nicht), eine auskommentierte Kopie der Zeile mit hgDoor über der
       echten und eine Kommentarzeile mit „return“ darüber.
       30.11.2026, nach dem Review von CodeRabbit: Die Fahrt zählt Treffer
       auch genau auf dem Punkt, an dem zwei Strecken einander fortsetzen
       (Mündung, Nische; zu in streckeTrifft, aus gleichen Koordinaten
       abgeleitet, Klinke zu 5 Enden), dazu die Selbstprobe der Fahrt.
       Gegenproben in einer Kopie des Tors gegen den Vorschau-Bau: eine
       Wandfläche genau auf der Mündung ins Modell gelegt: „[9]
       util-lrgtop: die Fahrt von x -45.0 (y 4.34, z 40.03) nach x -51.0
       trifft 1 Dreiecke der Halle …“ und dieselbe für die Strecke
       dahinter ab x -51.0, „14 freie Strecken der Fahrt, Klinke 20“;
       dieselbe Fläche mit den alten offenen Enden: nur die drei Strahlen
       davor, „17 freie Strecken“ (die Lücke, die CodeRabbit fand: an der
       Mündung selbst sah sie keine Strecke); nur die offenen Enden: „[9]
       Selbstprobe der Fahrt: Die Fahrt trifft eine Wandflaeche genau auf
       dem Punkt zwischen zwei Strecken 0-mal (erwartet 2 …)“; ZU_RAND 0:
       „[9] Selbstprobe der Fahrt: Eine schraege Wandflaeche durch den
       Punkt zwischen zwei Strecken trifft die Fahrt 0-mal (erwartet 2) —
       die Rundung legt sie knapp hinter beide Enden …“; offene Enden mit
       t = 0 und 1 gezählt: „… Mit offenen Enden zaehlt streckeTrifft die
       Wandflaeche auf dem Endpunkt 2-mal (erwartet 0) …“; kein Ende
       geteilt: „[9] util-lrgtop: 0 geteilte Enden der Fahrt …, Klinke 5“,
       ebenso, wenn die Fahrt zu nicht an treffer() weitergibt (die
       Klinke zählt, was treffer() bekommt); der schräge Fall durch den
       geraden ersetzt: „[9] Selbstprobe der Fahrt: Im schraegen Fall
       liegt t nicht mehr hinter beiden Enden (1 und 0, …) — er prueft den
       Spielraum ZU_RAND nicht mehr …“; die dritte Ecke der schrägen
       Fläche verschoben, so dass sie km verfehlt: „… Die schraege
       Wandflaeche liegt nicht mehr auf dem Punkt zwischen den Strecken
       (t kein Treffer und kein Treffer …) — die Probe selbst ist
       verstellt …“, ebenso nur daneben (t 1.0733 und 0.0692); die Zahlen
       der schrägen Fläche ausgeschrieben (0.1 statt 0.3 - 0.2): „… Im
       schraegen Fall liegt t nicht mehr hinter beiden Enden
       (1.0000000000000002 und 6.4763009769800815e-18 …) …“. Die ersten
       beiden meldeten dazu fälschlich offene Enden (die schräge Fläche
       lag im Inneren einer Strecke); seither zählt dort nur der gerade
       Fall. KONTROLLE, bleibt grün: die
       Wegpunkte jeder Strecke als eigene Kopie (gleiche Zahlen, andere
       Felder), weiter 5 geteilte Enden. Ungestellt: 20 von 20 Strecken
       frei, die Selbstprobe 2, 2 und 0, t 1 + 2,2e-16 und -9,3e-18.
   (p) 03.12.2026, [10] im Cloud-Rechner gegen den Vorschau-Bau (dist/
       verändert, danach zurückgestellt, der Lauf danach grün). Fünf Plätze
       auf einmal verstellt, 11 FEHLER: fracht-stapler auf den Gabelstapler
       „[10] util-lrgtop: fracht-stapler steht in der Deko (fracht-west
       transport_machine_forklift_1_a)“ und mit dem Blick ins Leere „…
       schaut auf keinen Gegenstand ihrer Zone fracht-west …“; munition-ptv
       nur mit dem Blick ins Leere, ebenso; zufahrt-nord auf z 38 „…
       zufahrt-nord steht in der Fahrt durch den Durchgang (z 38, Achse
       40.03, frei ab 4.99 m daneben) …“ (dahinter fehlt dort auch die
       Wand: „5 Plaetze, hinter denen die Messung die Wand trifft …,
       Klinke 6“); zufahrt-sued auf das Feld (x -40): „… steht im Feld des
       Aufzugs oder naeher als 1 m daran …“, „… steht nicht auf dem Boden
       (0 von 25 Messpunkten …)“ (die Plattform zählt als fahrendes Teil
       nicht) und „… schaut nicht zur Zufahrt …“; wartung-kraftwerk 0,3 m
       hinter die Wandlinie der Zone: „… steht nicht auf dem Boden …“.
       Dazu „1 Plaetze ohne Befund, Klinke 6“ und „nur 0 Halle(n) mit
       Plaetzen der Crew ohne Befund, Klinke 1“. Ein Ablauf, den WORK nicht
       kennt (schweissen): „… arbeit nennt schweissen, das Crew-Modul kennt
       nur konsole, schrank, … (SZENE_ARBEIT, die Ablaeufe aus WORK) …“;
       einweisen in WORK umbenannt, als SZENE_ARBEIT noch eine feste Liste
       war: „[10] SZENE_ARBEIT nennt einweisen, WORK im Crew-Modul kennt
       ihn nicht …“; CREW_ZAHL.hoch 16: „[10] CREW_ZAHL.hoch verspricht 16
       Figuren, das Crew-Modul fuehrt nur 14 …“; den Platz an der Wartung
       gestrichen: „[10] util-lrgtop: auf der Stufe hoch verspricht
       CREW_ZAHL 14 Figuren, davon 6 an den Szenen; die Halle bietet auf
       dieser Stufe 5 Plaetze, so stuenden 8 am Schiff und 5 an den Szenen
       …“ und die Klinken „5 Plaetze, Klinke 6“, „3 Plaetze in Zonen der
       Deko, Klinke 4“; den Block auf util-lrgtopx umbenannt: „[10]
       util-lrgtop: KLINKE_SZENEN haelt Plaetze der Crew fuer diese Halle,
       CREW_SZENEN nennt sie nicht mehr …“ und „[10] util-lrgtopx:
       CREW_SZENEN nennt die Halle, HALL_FEST kennt sie nicht … (Zombie)
       …“. Gegenprobe in einer Kopie des Tors: das Band der Wand 80 m
       hoch gelegt (das Raster sähe die Halle an den Plätzen nicht, jede
       Figur gälte als frei): einzig „[10] util-lrgtop: 0 Plaetze, hinter
       denen die Messung die Wand trifft …, Klinke 6“; der Boden 5 m zu
       hoch: sechsmal „… steht nicht auf dem Boden …“. Ungestellt: 6 von 6
       Plätzen ohne Befund, 150 von 150 Messpunkten auf Boden, 6 mit Gerät
       oder Zufahrt am Blickpunkt, hinter 6 die Wand. Nach dem ersten
       Review (das Tor rechnet die Teilung jetzt mit crewTeilung des
       Moduls) im Crew-Modul crewTeilung ohne Abzug der Szenen und amSchiff
       an teil vorbei, dazu zufahrt-nord auf z 35, 5 FEHLER: „[10] das
       Crew-Modul teilt die Figuren nicht mehr mit crewTeilung …“, „[10]
       util-lrgtop: auf der Stufe mittel verspricht CREW_ZAHL 10 Figuren,
       davon 4 an den Szenen; … so stuenden 8 am Schiff und 4 an den
       Szenen …“, „[10] util-lrgtop: zufahrt-nord steht in der Fahrt durch
       den Durchgang (z 35, 5.03 m neben der Achse 40.03; ihre Mitte
       braucht wenigstens 5.29 m, halbe Tuer plus halbe Figur) …“ und die
       Klinken „5 Plaetze ohne Befund, Klinke 6“, „nur 0 Halle(n) …,
       Klinke 1“. Nach dem zweiten Review fiel die Textprobe „SZENE_ARBEIT
       nennt …, WORK kennt ihn nicht“: SZENE_ARBEIT ist seither
       Object.keys(WORK), sie konnte nur noch fälschlich reißen (ein
       Eintrag in WORK anders geschrieben als „name: (“); die Probe je
       Platz („arbeit nennt …“) bleibt.
       Nach dem Review von #517 (cubic: nur die Summe je Stufe war
       geprüft) vergleicht das Tor auch die Zahl an den Szenen: die Zone
       munition-ost auf die hohe Stufe gelegt, „[10] util-lrgtop: auf
       der Stufe mittel verspricht CREW_ZAHL 10 Figuren, davon 4 an den
       Szenen; die Halle bietet auf dieser Stufe 3 Plaetze, so stuenden
       7 am Schiff und 3 an den Szenen …“; die Fassung davor meldete
       dort nur „[5] util-lrgtop: 58 Stuecke auf der mittleren Stufe,
       Klinke 84“, [10] blieb grün.
   KONTROLLE, bleibt grün: das Gehäuse
   comms_screenroom_large_screens_1_mtl_plastic_black_02 hell (0.9). Die
   erste Fassung zählte jedes Material mit „screen“ im Namen und meldete
   hier „1 Schirm(e) ohne Bild sind hell“.
   Ungestellt rot war außerdem die erste Fassung der Schrift-Regel („114
   Dreiecke Schrift ohne Schnitt nach dem Alpha ihrer Karte“): Zwei
   Wandschriften mischt das Spiel (BLEND, Alpha 0,6). Die Regel verlangt
   seither nur, dass keine deckend oder ohne Farbkarte gezeichnet wird.

     node scripts/verify-hangar-hallen.mjs
   ============================================================ */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3d';
import { floorLevel } from './lib/hall-hull.mjs';
import { offenImFeld } from './lib/aufzug-dreh.mjs';
import { SCHRIFT, SCHIRM_AUS } from './lib/hall-decals.mjs';
import { lampenName } from './lib/hall-ruhe.mjs';
import { ecken, drin, ueberdeckung, knotenFlaechen, pruefeLage, hallenRaster, hallImQuader, bodenUnter, LOSE_LEITUNG } from './lib/hall-deko.mjs';
import { DataUtils } from 'three';
import { gitterWerte, grundImGitter, gitterLicht, gitterDazu, gitterAufrufe, gitterDunkelste } from './lib/hall-gitter.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const STUFEN = ['S', 'M', 'L', 'XL'];

// Klinken (Grundsatz 5: nur nach oben; nach unten per Commit mit Ursache)
// [6] Ankunftsbilder: vier Hallen und die Werkhalle (22.11.2026); Obergrenze je Bild in Bytes
const MIN_ANKUNFT = 5, ANKUNFT_MAX = 100 * 1024;
const MIN_HALLEN = 4; // ausgelieferte Hallen fester Größe (14.11.2026: 1, die Large-Halle; 18.11.2026: 4, dazu Small, Medium und XL)
const MIN_ABLAGE = 4; // [7] davon mit allen Bildern in der gemeinsamen Ablage (27.11.2026: alle vier)
const MIN_DIENST = 4; // davon mit dem Gerätesatz des Wartungsplatzes am Schiff (18.11.2026: alle vier)
// [8] Hallen, in denen kein Stück die Grenze des Entpackers erreicht (28.11.2026: XL, Paket P3; wächst mit jedem
// Neubau einer Halle), und Teile auf dem Raster ihres Stücks im ganzen Bestand (28.11.2026: 17, alle in XL;
// 29.11.2026, Paket Q5: S und M in der vollen Stufe neu gebaut, S 3 Stücke in 9 Teilen, M 5 in 15, zusammen 41)
const GETEILT = ['util-smltop', 'util-medtop', 'util-xltop'];
const MIN_TEILE = 41;
// so packt der Bau die Lage der vollen Hallen (quantizePosition in scripts/build-hangar-assets.mjs)
const LAGE_BITS = 16;
// [9] Werkhalle in einer Halle fester Größe (28.11.2026: die Large-Halle, Krisz zur Bildtafel „passt“), und je
// Halle, gemessen am gebauten Stand: Dreiecke der Stirnwand im Schnitt des Durchgangs, freie Strecken der Fahrt
// (je Strecke fünf Strahlen), geteilte Enden der Fahrt (30.11.2026: 5, die Mündung zweimal, die Nische dreimal; so viele
// Enden bekam treffer() in der Fahrt geschlossen), Schild frei und an der Wand, Leisten des Torlichts, Pfeile auf dem Boden
const MIN_WERK_FEST = 1;
const KLINKE_WERK_FEST = { 'util-lrgtop': { schnitt: 1752, strecken: 20, zu: 5, schild: 1, torlicht: 2, pfeile: 2 } };
// je Halle, gemessen am gebauten Stand: Lampen des Spiels, Teile des Bodentors, Dreiecke der Schrift im Modell,
// Dreiecke ausgeschalteter Schirme im Modell, vom Build ausgeschaltete Schirme, Tafeln mit Logo, Netze mit
// Aufklebern, aus der vollen Stufe geholte Schilder, eingehängte Kind-Container mit Geometrie.
// util-lrgtop mit ihren beiden Frachtaufzügen (Kind-Container, scripts/lib/hall-kinder.mjs): 678 Lampen der
// Halle und 2 × 60 der Aufzüge, 7 Tafeln mit Logo und je eine am Bedienhäuschen. Fehlen die Aufzüge wieder,
// reißen Lampen, Tafeln, Schirme und die Obergrenze für Strahlen ins Leere zugleich.
// Seit dem 15.11.2026 trägt sie auch die Türen ihrer neun Personenaufzüge und der Abgabe-Nische (dieselbe
// Bibliothek, von jedem dieser Container steht nur die Tür). Sie sind klein: Fehlten sie wieder, bliebe jede
// andere Zahl über ihrer Klinke und die Hülle fast so dicht wie zuvor (7 statt 9 von 67 500 Strahlen gingen
// ohne sie ins Leere). Darum zählt der Build die Halter der Kinder am Rohmodell (kinderBestand, kinder im
// Manifest): 2 Frachtaufzüge, 2 Kabinen darin, 9 Türen der Personenaufzüge, 1 Tür der Abgabe. Beide Türnetze
// tragen Aufkleber, die Klinke dafür stieg mit ihnen von 148 auf 150.
// grund: Grundlicht der Halle am Boden (hallGrund im Viewer). Krisz am 15.11.2026 zur ausgelieferten Halle:
// „viel zu dunkel“, Wände und Decke standen im Schwarz. In der Messreihe an seiner Startansicht lagen bei 2
// noch 54 % des oberen Bildteils unter 16 von 255, bei 3 waren es 47 %; ausgeliefert wird 4,5 (37 %). Die
// Klinke hält die kleinste Stufe, die er zur Auswahl bekam.
// Seit dem 15.11.2026 brennen auch die Lampen in den Kabinen der beiden Frachtaufzüge (2 × 57; ihre Lichtgruppe
// hängt an der Plattform, und solche Gruppen ließ der Export weg): 912 statt 798 Lampen. Ein Netz mehr trägt
// Aufkleber (151 statt 150), seit Aufdrucke an gedrehten Knoten ihre Lage aus dem Knotenbaum bekommen.
// gedaempft: Lampen der ausgelieferten Datei, die der Viewer schwächer hebt als die Halle (HALL_FEST.daempf,
// hallLampenStaerke): die 114 in den Kabinen. Fällt die Dämpfung weg, brennt der Kabinenboden wieder aus.
// Eine Halle ohne diese Klinke dämpft keine Lampe; nennt HALL_FEST für sie doch eine Gruppe, reißt das Tor.
// flaechen: Flächenlichter der ausgelieferten Datei, die entlang ihrer eigenen Achse strahlen (Lesart achse,
// orientHallLights; die Messung steht in scripts/lib/hall-lights.mjs). Von der nächsten Fläche weg gedreht
// zeigten in der Large-Halle 22 von 58 ihrer eigenen Richtung entgegen: die Deckenpaneele der Kabinen an die
// Decke, acht Lampen unter dem Dach in die Kehle.
// ruhe: Lampen, die im Spiel in Ruhe dunkel sind und deshalb nicht in der ausgelieferten Datei stehen
// (scripts/lib/hall-ruhe.mjs): 76 der Hallengruppe (die Strahler in der Grube unter der Plattform, Drehlichter,
// Notlicht, Hololichter) und je Frachtaufzug 5 Warnleuchten. Der Export schrieb sie mit ihrem nächsten Zustand,
// der Stärke hat, und so brannten sie. Mit ihnen sank die Klinke lampen am 15.11.2026 von 912 auf 826: Die 86
// fehlen der Halle nicht, das Spiel zeigt sie in Ruhe dunkel. Eine Halle ohne diese Klinke lässt keine Lampe weg;
// nennt ihre Lampendatei doch welche, reißt das Tor.
// Am selben Tag kamen die Landeleuchten der Schiffsplattform dazu (44 der 55 Lampen ihrer Lichtgruppe brennen in
// Ruhe; sie hängt am Knochen der Plattform, wie die der Kabinen): 870 statt 826 Lampen.
// strahler: Hauptstrahler der ausgelieferten Datei, die der Viewer stellt (HALL_FEST.strahler, hallStrahler): in
// util-lrgtop die sechs Fluter unter der Decke (Stärke 600, drei über jeder Längsseite der Landefläche). Krisz am
// 18.11.2026 zur ausgelieferten Halle: „die beleuchtung [ist] super kacke“; sie strahlten türkis und von beiden
// Seiten gleich stark, das Schiff stand farbstichig und ohne Form da. Eine Halle ohne diese Klinke stellt keine;
// nennt HALL_FEST für sie doch welche, reißt das Tor.
// In util-xltop (20.11.2026) die vier Fluter über den Längsseiten (je 300, 105 m über dem Boden), mit bis 1000
// ohne die vier Strahler der Stirnwände und mit mal 12 so stark, dass aufs Schiff so viel Licht kommt wie in der
// Large-Halle; ohne sie stand die Polaris dort fast schwarz (Aufnahme vom PC, 19.11.2026).
// In util-smltop und util-medtop (24.11.2026) die Fluter über der Landefläche mit denselben Werten wie in
// Large (Small zwei je 300, Medium vier je 600, je zur Hälfte auf beiden Seiten): Sie färbten dort Lack und Deck
// türkis (Origin 300i, 400i und Cutlass Black am Bild vom PC). Krisz am 24.11.2026 zum Licht der Large-Halle:
// „Schau doch selber“.
// MAL_MAX: höchster Faktor mal; darüber brennt jeder Lack aus, auch im Abstand der XL-Halle.
const MAL_MAX = 20;
const KLINKE = {
  'util-lrgtop': { lampen: 870, tor: 18, schriftTris: 2337, schirmTris: 244, schirme: 13, tafeln: 9, aufkleber: 151, schilder: 5, kinder: 14, grund: 3, gedaempft: 114, flaechen: 58, ruhe: 86, strahler: 6 },
  // Small, Medium und XL (18.11.2026), gemessen am Vorschau-Bau mit ihren Modellen; dieselben Regeln wie Large.
  // Gedämpft sind auch dort die Lampen der Kabinen ihrer Frachtaufzüge (Small 1 Aufzug, Medium und XL je 2).
  'util-smltop': { lampen: 379, tor: 26, schriftTris: 1324, schirmTris: 190, schirme: 12, tafeln: 4, aufkleber: 92, schilder: 4, kinder: 7, grund: 3, gedaempft: 28, flaechen: 29, ruhe: 57, strahler: 2 },
  'util-medtop': { lampen: 653, tor: 12, schriftTris: 1893, schirmTris: 248, schirme: 13, tafeln: 9, aufkleber: 144, schilder: 5, kinder: 9, grund: 3, gedaempft: 86, flaechen: 52, ruhe: 75, strahler: 4 },
  'util-xltop': { lampen: 1339, tor: 38, schriftTris: 4348, schirmTris: 422, schirme: 13, tafeln: 12, aufkleber: 159, schilder: 5, kinder: 26, grund: 3, gedaempft: 126, flaechen: 107, ruhe: 162, strahler: 4 },
};
// Dreiecke und Bytes des Modells, Texturen, Anteil der Blickstrahlen, die ins Leere gehen (%).
// util-lrgtop: 1,70 Mio. Dreiecke galten für die Halle ohne ihre Frachtaufzüge (1 551 505); mit beiden sind es
// 1 783 379, mit den zehn Türen und ihren Aufdrucken 1 815 431 (22,8 MB, 263 Texturen). Ohne die Frachtaufzüge
// gingen 1,27 % der Strahlen ins Leere (zwei Löcher von 48 × 32 m in den Längswänden), mit ihnen 0,01 %: Die
// Grenze 0,3 % hält die Hülle geschlossen.
const OBERGRENZE = {
  'util-lrgtop': { tris: 1850000, bytes: 24e6, texturen: 270, leck: 0.3 },
  // 18.11.2026 gemessen: Small 929 357 Dreiecke, 16,1 MB, 245 Texturen, 0,16 % ins Leere; Medium 1 334 693, 19,1 MB,
  // 250, 0,02 %; XL 3 514 537, 35,7 MB, 258, 0,06 %. Die XL liegt über der Warnschwelle des Builds (1,6 Mio., nicht
  // dezimiert): Sie ist doppelt so lang wie Large und trägt zwei Kontrollräume, zwei Frachtaufzüge und 20 Türen.
  // 29.11.2026 (Paket Q5): Small und Medium in der vollen Stufe LOD 0 (VOLLE_STUFE), Small 2 306 760 Dreiecke,
  // 17,1 MB, 253 Texturen; Medium 3 432 897, 24,9 MB, 261. Vorher (LOD 1) 0,93 und 1,33 Mio. bei 7,9 und 10,7 MB.
  'util-smltop': { tris: 2400000, bytes: 18e6, texturen: 256, leck: 0.3 },
  'util-medtop': { tris: 3550000, bytes: 26e6, texturen: 265, leck: 0.3 },
  'util-xltop': { tris: 3550000, bytes: 37e6, texturen: 265, leck: 0.3 },
};
// [3] Hallen aus der vollen Stufe LOD 0 (lod in HALLS, scripts/extract-hangar-sources.mjs; Paket Q5 der
// zweiten Hangar-Runde, 29.11.2026): Fasen, Schrauben und Kantenprofile, die LOD 1 fehlen. Klinke je Halle:
// Dreiecke im Manifest (gemessen am Bau vom 29.11.2026). Ein Neubau aus LOD 1 fiele still auf 0,93 bzw.
// 1,33 Mio. zurück; die Obergrenzen allein sähen das nicht. Eine Halle aus der vollen Stufe holt keine Schilder
// nach (die Klinke schilder gilt für sie nicht): nennt ihr Manifest doch welche (schriftVoll), stammt sie aus
// LOD 1. Ein Eintrag ohne ausgelieferte Halle ist ein FEHLER (Zombie).
const VOLLE_STUFE = { 'util-smltop': 2306760, 'util-medtop': 3432897 };
// Arbeitsszenen je Halle (WORK_DEKO_FEST im Viewer, [5]): Zonen, Stücke, davon auf der mittleren Stufe (der
// Rest steht erst auf der hohen), Fahrzeuge mit freier Fahrspur, und Zonen, an deren Bezugspunkt die Messung
// gegen das Modell die Wand trifft (anWand, die Gegenprobe: 0 hieße, sie liefe leer).
// util-lrgtop, 15.11.2026: ankommende Fracht im westlichen Frachtaufzug, Treibstoff und Munition im östlichen,
// eine Betankung in der Westgasse, eine Wartung in der Ostgasse.
const KLINKE_DEKO = {
  'util-lrgtop': { zonen: 5, stuecke: 119, mittel: 84, fahrzeuge: 2, anWand: 5 },
};
// Dreiecke der Deko, alle und auf der mittleren Stufe. Die Halle selbst trägt 1,8 Mio.; Krisz am 13.11.2026:
// „braucht viel zu viele Ressourcen“. util-lrgtop steht bei 466 070 und 339 085.
const OBERGRENZE_DEKO = {
  'util-lrgtop': { tris: 480000, trisMittel: 350000 },
};
// Abstand zum Feld des Aufzugs (m); Fahrspur vor einem Fahrzeug (Länge und Rand, m); was ein Fahrzeug ist;
// ab dieser Höhe über dem Boden der Zone zählt Halle im Quader eines Stücks (darunter liegen Bodenleisten und
// Kabelrinnen); Boden unter einem Stück: Messpunkte, die Boden auf ± tol treffen, wenigstens dieser Anteil
// (die Kabelrinnen im Boden der Large-Halle liegen 8 bis 10 cm tief, einzelne Fugen haben keinen Boden).
const DEKO_ABSTAND = 1, DEKO_SPUR = { laenge: 8, rand: 0.3 }, DEKO_FAHRZEUG = /^prop_fahrzeug_|_forklift_/;
const DEKO_BAND = 0.15, DEKO_BODEN = { tol: 0.12, anteil: 0.6 };
// Gegenprobe: Quader vom Bezugspunkt einer Zone zur Wand hin, in dem die Messung die Halle treffen muss (m)
const DEKO_PROBE = { breite: 1, tiefe: 6 };
// [10] Crew an den Szenen (03.12.2026, Large-Ausbau; Krisz 28.11.2026 zur Bildtafel „passt“): Plätze je Halle,
// davon in Zonen der Deko und an der Zufahrt, ohne Befund, und Plätze, hinter denen die Gegenprobe die Wand
// trifft. util-lrgtop: Fracht, Munition, Betankung, Wartung und zwei an der Zufahrt zur Werkhalle.
const KLINKE_SZENEN = { 'util-lrgtop': { plaetze: 6, zone: 4, werk: 2, frei: 6, anWand: 6 } };
const MIN_SZENEN_HALLEN = 1;
// Grundfläche einer stehenden Figur (halbe Kante) und ihre Höhe (m); Abstand zweier Figuren (Mitte zu Mitte, etwas
// mehr als SEP im Crew-Modul, 0,9 m); Blickpunkt: so weit vom Standort, und so nah an der Grundfläche des Geräts,
// das sie ansieht
const SZ_FIGUR = { halb: 0.3, hoch: 1.85 }, SZ_ABSTAND = 1, SZ_BLICK = { min: 0.5, max: 8, geraet: 0.6 };
// Schirme ohne Bild. Aus ist ein Material ohne Farb- und Leuchtkarte in der Farbe, die das Spiel seinen
// ausgeschalteten Schirmen gibt und der Build denen ohne Bild (SCHIRM_AUS, 0,0048). Ihre Dreiecke im Modell
// hält eine Klinke: In der Large-Halle sind es 9 vom Build ausgeschaltete Materialien (der Rohexport nennt
// 10, zwei gleichnamige legt der Build zusammen; darum zählt die Klinke Dreiecke und vergleicht nicht mit
// der Zahl des Manifests) und screen_off_01 des Spiels. Hell (Grundfarbe oder Leuchten über SCHIRM_HELL,
// linear; der Export gab ihnen 1) darf keines sein, dessen eigener Name hinter „_mtl_“ es als Schirm
// ausweist. Der Name der Datei davor zählt nicht: comms_screenroom_large_screens_1_mtl_plastic_black_02
// ist das Gehäuse, kein Schirm.
const SCHIRM_HELL = 0.5;
const istSchirm = (name) => /screen/i.test(name.split(/_mtl_/i).pop());
// Höhen in m: Boden der Seite gegen das Lot am Modell, Plattform gegen den Boden
const TOL_LOT = 0.002, TOL_PAD = 0.01;

const fehler = [];
const fail = (m) => fehler.push(m);
const say = (m) => console.log(m);

const PAGES = ['hangar.html', 'de/hangar.html'].map((file) => ({ file, html: existsSync(join(DIST, file)) ? readFileSync(join(DIST, file), 'utf8') : null }));
if (PAGES.some((p) => p.html === null)) {
  console.error('verify-hangar-hallen: dist/hangar.html oder dist/de/hangar.html fehlt — erst als Vorschau bauen (STAGING=1 npm run build).');
  process.exit(1);
}
console.log('verify-hangar-hallen: prueft die Hallen fester Groesse, die dist/hangar.html und dist/de/hangar.html ausliefern\n');

const inDist = (url) => join(DIST, String(url).replace(/^\//, '').replace(/[?#].*$/, ''));
const viewerFile = join(DIST, 'assets/hangar-viewer.js');
const viewerSrc = existsSync(viewerFile) ? readFileSync(viewerFile, 'utf8') : '';
let viewer = null;
try { viewer = viewerSrc ? await import(pathToFileURL(viewerFile).href) : null; } catch (e) { fail(`dist/assets/hangar-viewer.js laedt nicht als Modul (${e.message})`); }
let FEST = null;
try { FEST = JSON.parse(/\/\* hall-fest \*\/([\s\S]*?)\/\* \/hall-fest \*\//.exec(viewerSrc)?.[1] ?? 'null'); } catch { /* unten */ }
if (!FEST || typeof FEST !== 'object') {
  console.error('verify-hangar-hallen: dist/assets/hangar-viewer.js nennt die Hallen fester Groesse nicht (Block zwischen /* hall-fest */ und /* /hall-fest */) — ohne ihn baut die Buehne keine davon.');
  process.exit(1);
}

/* ---------- [1] Seite ---------- */
say('[1] Seite: je Hangargroesse die Halle, die der Viewer fuer sie nennt, in beiden Sprachen gleich und vollstaendig in dist/');
const HALLEN = new Map();
const proSeite = PAGES.map((page) => {
  let cfg = null;
  try { cfg = JSON.parse(/<script type="application\/json" id="hg-stage">([\s\S]*?)<\/script>/.exec(page.html)?.[1] ?? 'null'); } catch { /* unten */ }
  if (!cfg) { fail(`[1] ${page.file}: keine StageConfig (#hg-stage) — die Seite startet keine Buehne`); return null; }
  // Die Worte des Schilds ueber der Zufahrt zur Werkhalle stehen in der Sprache der Seite (werk.schild); alles
  // andere ist in beiden Sprachen gleich. [9] prueft, dass beide Seiten Worte nennen
  const halls = JSON.parse(JSON.stringify(cfg.halls ?? {}));
  for (const h of Object.values(halls)) if (h?.werk) delete h.werk.schild;
  return halls;
});
if (proSeite.every(Boolean) && JSON.stringify(proSeite[0]) !== JSON.stringify(proSeite[1])) {
  const anders = [...new Set([...Object.keys(proSeite[0]), ...Object.keys(proSeite[1])])].map((s) => [s, [...new Set([...Object.keys(proSeite[0][s] ?? {}), ...Object.keys(proSeite[1][s] ?? {})])].filter((k) => JSON.stringify(proSeite[0][s]?.[k]) !== JSON.stringify(proSeite[1][s]?.[k]))]).filter(([, k]) => k.length);
  fail(`[1] ${PAGES[0].file} und ${PAGES[1].file} liefern verschiedene Hallen aus (${anders.map(([s, k]) => `Stufe ${s}: ${k.join(', ')}`).join('; ')}) — je nach Sprache stuende das Schiff in einer anderen Halle oder auf anderer Hoehe`);
}
for (const [stufe, hall] of Object.entries(proSeite[0] ?? {})) {
  const F = FEST[hall?.id];
  if (!STUFEN.includes(stufe)) { fail(`[1] halls nennt die Stufe „${stufe}“, die es nicht gibt (${STUFEN.join(', ')})`); continue; }
  if (!hall?.id || !F) { fail(`[1] Stufe ${stufe}: die Seite liefert die Halle ${hall?.id ?? '(ohne id)'} aus, die der Viewer nicht als Halle fester Groesse kennt (HALL_FEST) — die Buehne zoege sie wie die Halle von Revel & York auseinander`); continue; }
  if (F.size !== stufe) { fail(`[1] Stufe ${stufe}: die Seite liefert ${hall.id} aus, der Viewer nennt sie fuer ${F.size} (HALL_FEST.size)`); continue; }
  const fehlt = [['url', 'das Modell'], ['lights', 'die Lampen des Spiels'], ['aufzug', 'die Bahnen ihres Aufzugs']].filter(([k]) => !hall[k] || !existsSync(inDist(hall[k])));
  if (fehlt.length) { fail(`[1] ${hall.id}: ${fehlt.map(([k, was]) => `${was} (${k}: ${hall[k] ?? 'nicht genannt'})`).join(', ')} fehlt in dist/ — ${fehlt.some(([k]) => k === 'url') ? 'die Stufe bliebe ohne Halle' : 'die Halle stuende dunkel oder ohne Plattform'}`); continue; }
  const r = hall.room;
  if (!(Array.isArray(r?.center) && r.center.length === 3 && r.center.every(Number.isFinite) && r.halfW > 0 && r.halfL > 0 && r.height > 0)) { fail(`[1] ${hall.id}: die Seite nennt den Raum nicht vollstaendig (room: ${JSON.stringify(r ?? null)})`); continue; }
  if (!Number.isFinite(hall.floor)) { fail(`[1] ${hall.id}: die Seite nennt die Hoehe des Bodens nicht (floor) — die Buehne lotete sie erst am geladenen Modell, bei ueber einer Million Dreiecken spuerbar`); continue; }
  const bytes = statSync(inDist(hall.url)).size;
  if (hall.bytes !== bytes) { fail(`[1] ${hall.id}: das Modell in dist/ hat ${bytes} Bytes, die Seite nennt ${hall.bytes} — Seite und Modell stammen nicht aus demselben Bau (Manifest und Datei gemeinsam einchecken)`); continue; }
  HALLEN.set(hall.id, { stufe, hall, F, bytes });
}
const ohne = Object.keys(FEST).filter((id) => !HALLEN.has(id));
if (HALLEN.size < MIN_HALLEN) fail(`[1] nur ${HALLEN.size} Halle(n) fester Groesse ausgeliefert, Klinke ${MIN_HALLEN}`);
say(`    ${HALLEN.size} Halle(n) ausgeliefert (Klinke ${MIN_HALLEN})${HALLEN.size ? `: ${[...HALLEN.values()].map((h) => `${h.stufe} ${h.hall.id}`).join(', ')}` : ''}${ohne.length ? `; der Viewer nennt ausserdem ${ohne.join(', ')}, NICHT geprueft, weil dieser Bau sie nicht ausliefert` : ''}`);
// Wartungsplatz am Schiff (WORK_DIENST, layDienst im Viewer): Jede Halle fester Groesse nennt den Geraetesatz in
// ihrer Zeile (dienst), er liegt so gross in dist/, wie die Seite sagt, und der Viewer nimmt ihn fuer sie
// (dienstSatz). Krisz am 18.11.2026: „die assets wieder um die schiffe herum platzieren in den neuen hallen“; seit
// die Stufen ihre eigenen Hallen haben (PR #371), stand dort kein Geraet mehr am Schiff. Ob die Plaetze an einem
// Schiff wirklich stehen, sagt die laufende Buehne (Zeile "[hangar] Wartungsplatz bei", check:hangar-shader).
const satz = typeof viewer?.dienstSatz === 'function' ? viewer.dienstSatz : null;
let mitDienst = 0;
if (HALLEN.size && !satz) fail('[1] der Viewer nennt nicht mehr, welchen Geraetesatz eine Halle fuer den Wartungsplatz am Schiff nimmt (dienstSatz) — ob in den Hallen fester Groesse Geraet am Schiff steht, liesse sich nur raten');
for (const [id, { hall }] of HALLEN) {
  const D = hall.dienst;
  if (!D?.url) { fail(`[1] ${id}: die Seite nennt keinen Geraetesatz fuer den Wartungsplatz am Schiff (dienst) — in dieser Halle stuende kein Geraet um das Schiff`); continue; }
  if (!existsSync(inDist(D.url))) { fail(`[1] ${id}: der Geraetesatz des Wartungsplatzes (${D.url}) fehlt in dist/ — in dieser Halle stuende kein Geraet um das Schiff`); continue; }
  const b = statSync(inDist(D.url)).size;
  if (D.bytes !== b) { fail(`[1] ${id}: der Geraetesatz des Wartungsplatzes in dist/ hat ${b} Bytes, die Seite nennt ${D.bytes} — Seite und Datei stammen nicht aus demselben Bau`); continue; }
  const nimmt = satz?.(hall);
  if (satz && nimmt?.url !== D.url) { fail(`[1] ${id}: die Seite nennt den Geraetesatz, der Viewer nimmt fuer diese Halle aber ${nimmt?.url ?? 'keinen'} (dienstSatz) — der Wartungsplatz bliebe leer`); continue; }
  mitDienst++;
}
if (mitDienst < MIN_DIENST) fail(`[1] nur ${mitDienst} Halle(n) fester Groesse mit dem Geraetesatz des Wartungsplatzes, Klinke ${MIN_DIENST}`);
say(`    Wartungsplatz am Schiff: ${mitDienst} von ${HALLEN.size} Halle(n) mit Geraetesatz, den der Viewer fuer sie nimmt (Klinke ${MIN_DIENST})`);

/* ---------- [2] Modell ---------- */
say('[2] Modell: Boden der Seite wie das Lot am Modell, Plattform auf dieser Hoehe, Landeflaeche im Feld des Aufzugs und im Raum, jede Bahn mit Knoten, das Tor offen neben dem Feld, Grundlicht je Halle ueber der Klinke und im Lichtgitter');
const io = HALLEN.size ? new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() }) : null;
const DOCS = new Map(), AUFZUG = new Map();
let bahnen = 0, padFlaeche = 0, torOffen = 0, torSchwenk = 0;
// Das Grundlicht steht nur dann auf den Flaechen, wenn es im Lichtgitter ankommt. Das Tor rechnet das Gitter
// darum mit der Funktion des Viewers selbst (hallGitter; ihr Ergebnis laedt die Buehne als Textur) und liest
// zurueck, was in jeder Zelle steht (scripts/lib/hall-gitter.mjs, dort auch, warum nicht mehr am Quelltext):
//   ohne Lampen steht in jeder Zelle genau das Grundlicht ihrer Hoehe, in allen sechs Richtungen und in seiner
//   Farbe; dieselbe Halle ohne ihren Namen bleibt dunkel (das Licht stammt aus ihrem Eintrag in HALL_FEST, eine
//   Halle ohne Eintrag bekommt keins); und mit den Lampen der ausgelieferten Datei kommt es zu deren Licht
//   hinzu, statt es zu ersetzen ([3], dort liegen die Lampen).
// Am Quelltext bleibt eine Naht: Die Buehne rechnet ihr Gitter mit eben dieser Funktion und reicht ihr die Halle.
const NAHT = gitterAufrufe(viewerSrc);
const gitterNaht = !NAHT.fehler.length && NAHT.aufrufe.length === 1 && NAHT.aufrufe[0].halle && NAHT.aufrufe[0].genutzt;
if (HALLEN.size && !gitterNaht) fail(`[2] die Buehne des ausgelieferten Viewers rechnet ihr Lichtgitter nicht mit hallGitter und ihrer Halle (${NAHT.fehler[0] ?? (NAHT.aufrufe.length ? `${NAHT.aufrufe.length} Aufruf(e) in loadHallLights: ${NAHT.aufrufe.map((a) => `Zeile ${a.zeile} ${a.knoten}${a.halle ? '' : ', das zweite Argument ist nicht die Halle'}${a.genutzt ? '' : ', sein Ergebnis wird nicht gewartet, benannt und mit a und b gelesen'}`).join(' | ')}` : 'kein Aufruf in loadHallLights')}; erwartet genau einer: const … = await hallGitter(<Lampen>, <Halle>, …), dessen a und b die Buehne laedt) — das Tor rechnete ein Gitter nach, das die Buehne nicht laedt, und ob das Grundlicht auf den Flaechen ankommt, waere ungeprueft`);
const GITTER = new Map();
const m2 = (x) => +x.toFixed(2);
// Gitter der Halle ohne Lampen, mit und ohne ihren Namen; null nach einem FEHLER
async function grundProbe(id, hall) {
  if (typeof viewer?.hallGitter !== 'function' || !(viewer.VOL_STEP > 0) || !Array.isArray(viewer.VOL_GRUND?.farbe)) { fail(`[2] ${id}: der ausgelieferte Viewer gibt sein Lichtgitter nicht mehr heraus (hallGitter, VOL_STEP, VOL_GRUND) — ob das Grundlicht auf den Flaechen ankommt, laesst sich nicht nachrechnen`); return null; }
  let leer = null, fremd = null, roh = null;
  try {
    roh = await viewer.hallGitter([], hall, hall.floor);
    leer = gitterWerte(roh, DataUtils.fromHalfFloat);
    fremd = gitterWerte(await viewer.hallGitter([], { room: hall.room }, hall.floor), DataUtils.fromHalfFloat);
  } catch (e) { fail(`[2] ${id}: das Lichtgitter laesst sich nicht rechnen (hallGitter: ${e.message})`); return null; }
  if (!leer || !fremd) { fail(`[2] ${id}: hallGitter liefert kein Gitter (erwartet res und min aus je drei Zahlen und zwei Halbfloat-Felder a und b mit vier Werten je Zelle)`); return null; }
  const B = grundImGitter(leer, { boden: hall.floor, hoehe: hall.room.height, step: viewer.VOL_STEP, grund: (hoch) => viewer.hallGrund(id, hoch), farbe: viewer.VOL_GRUND.farbe });
  const F = gitterLicht(fremd);
  if (!B.reicht || B.ohneSoll) { fail(`[2] ${id}: das Lichtgitter deckt den Raum nicht vom Boden bis zur Decke (${B.schichten} Schichten von ${m2(B.von)} bis ${m2(B.bis)} m ueber dem Boden, der Raum ist ${hall.room.height} m hoch${B.ohneSoll ? `; fuer ${B.ohneSoll} Schichten nennt hallGrund nichts` : ''}) — Flaechen ausserhalb bekaemen weder Lampen- noch Grundlicht`); return null; }
  if (B.abweichungen.length) { fail(`[2] ${id}: das Grundlicht kommt im Lichtgitter des Viewers nicht so an, wie hallGrund es nennt (ohne Lampen gerechnet, ${B.zellen} Zellen): ${B.abweichungen.map((a) => `${a.was} an ${a.zahl} Zellen, zuerst in der Schicht ${m2(a.ueberBoden)} m ueber dem Boden ${+a.ist.toFixed(4)} statt ${+a.soll.toFixed(4)}`).join('; ')} — Flaechen in dieser Richtung stuenden dunkler oder heller als abgenommen, bei 0 im Schwarz wie am 15.11.2026`); return null; }
  if (F.ueberNull) { fail(`[2] ${id}: ohne Lampen und ohne den Namen der Halle steht Licht im Gitter (${F.ueberNull} Werte ueber null, der hoechste ${+F.hoechster.toFixed(4)}) — das Grundlicht kaeme nicht mehr aus HALL_FEST.${id}: Die Halle von Revel & York bekaeme es auch, und was das Tor oben gemessen hat, waere nicht das Grundlicht dieser Halle`); return null; }
  // Die laufende Buehne meldet nach dem Laden die dunkelste Stelle dessen, was ihre Uniformen tragen (gitterDunkel,
  // Zeile "[hangar] Lichtgitter … geladen (dunkelste Stelle …)"), und check:hangar-shader haelt sie gegen die Klinke
  // der Halle. Hier am selben Gitter: Die Funktion nennt, was in den Zellen steht.
  const D = typeof viewer.gitterDunkel === 'function' ? viewer.gitterDunkel(roh.a, roh.b) : null, S = gitterDunkelste(leer);
  if (D !== S) { fail(`[2] ${id}: der ausgelieferte Viewer nennt die dunkelste Stelle seines Lichtgitters nicht so, wie sie in den Zellen steht (gitterDunkel: ${D === null ? 'nichts' : +(+D).toFixed(4)}, in den Zellen: ${+S.toFixed(4)}) — an dieser Zahl misst check:hangar-shader, ob die laufende Buehne das Gitter mit dem Grundlicht geladen hat; die Messung dort sagte nichts mehr`); return null; }
  GITTER.set(id, leer);
  return { ...B, dunkel: S };
}
const grundlicht = [];
for (const [id, { hall, F }] of HALLEN) {
  let doc;
  try { doc = await io.read(inDist(hall.url)); } catch (e) { fail(`[2] ${id}: das Modell laesst sich nicht lesen (${e.message})`); continue; }
  DOCS.set(id, doc);
  const c = hall.room.center, P = F.pad;
  if (!(Array.isArray(P?.from) && Array.isArray(P?.to) && P.from[0] < P.to[0] && P.from[1] < P.to[1])) { fail(`[2] HALL_FEST.${id}.pad nennt keine Landeflaeche (from, to im Modellraum)`); continue; }
  const mitte = [(P.from[0] + P.to[0]) / 2, (P.from[1] + P.to[1]) / 2];
  if (P.from[0] < c[0] - hall.room.halfW || P.to[0] > c[0] + hall.room.halfW || P.from[1] < c[2] - hall.room.halfL || P.to[1] > c[2] + hall.room.halfL) fail(`[2] ${id}: die Landeflaeche (HALL_FEST.pad ${JSON.stringify(P)}) liegt nicht im Raum der Halle (Mitte ${c[0]}, ${c[2]}, halbe Breite ${hall.room.halfW}, halbe Laenge ${hall.room.halfL})`);
  if (!(F.clear > 0 && F.clear <= hall.room.height)) fail(`[2] ${id}: HALL_FEST.clear ${F.clear} m passt nicht in den Raum (Hoehe ${hall.room.height} m)`);
  // Grundlicht: am Boden ueber der Klinke, unter der Decke und an Unterseiten nicht null
  const G0 = viewer?.hallGrund?.(id, 0), G1 = viewer?.hallGrund?.(id, 1), GK = KLINKE[id]?.grund;
  if (!viewer?.hallGrund) fail(`[2] ${id}: der ausgelieferte Viewer nennt das Grundlicht seiner Hallen nicht mehr (hallGrund) — ob Waende und Decke zu sehen sind, laesst sich nicht pruefen`);
  else if (!G0 || !G1) fail(`[2] ${id}: die Halle hat kein Grundlicht (HALL_FEST.grund ${JSON.stringify(F.grund ?? null)}) — Waende und Decke stuenden im Schwarz, so wie Krisz sie am 15.11.2026 abgelehnt hat („viel zu dunkel“)`);
  else if (!(GK > 0)) fail(`[2] ${id}: keine Klinke fuer das Grundlicht (KLINKE.${id}.grund in diesem Skript) — eine neue Halle traegt die kleinste Stufe ein, die an ihren Bildern noch taugt`);
  else if (!(G0.seite >= GK && G0.oben >= GK)) fail(`[2] ${id}: das Grundlicht am Boden ist ${G0.seite} (Waende) und ${G0.oben} (Flaechen nach oben), Klinke ${GK} — darunter lag in der Messreihe wieder die Haelfte des oberen Bildteils im Schwarz`);
  else if (!(G1.seite > 0 && G1.unten > 0 && G0.unten > 0)) fail(`[2] ${id}: das Grundlicht faellt unter der Decke oder an Unterseiten auf null (Decke ${m2(G1.seite)}, Unterseiten ${m2(G0.unten)} am Boden und ${m2(G1.unten)} oben) — die Decke staende schwarz`);
  else {
    const B = await grundProbe(id, hall);
    if (B) grundlicht.push(`${id} ${G0.seite} am Boden, ${m2(G1.seite)} unter der Decke (Klinke ${GK}), im Lichtgitter nachgerechnet an ${B.zellen} Zellen in ${B.schichten} Schichten von ${m2(B.von)} bis ${m2(B.bis)} m ueber dem Boden, je sechs Richtungen und die Lichtfarbe, dunkelste Stelle ${+B.dunkel.toFixed(3)} (so meldet sie die Buehne nach dem Laden)`);
  }
  // der Ursprung, an den die Buehne das Modell setzt (ohne ihn lotet sie selbst)
  const O = viewer?.hallOrigin?.(hall);
  if (!Array.isArray(O) || Math.abs(O[0] - mitte[0]) > 1e-6 || Math.abs(O[2] - mitte[1]) > 1e-6 || O[1] !== hall.floor) fail(`[2] ${id}: die Buehne setzt die Halle nicht auf die Mitte ihrer Landeflaeche und den Boden der Seite (hallOrigin ${JSON.stringify(O ?? null)}, erwartet ${mitte[0]}, ${hall.floor}, ${mitte[1]})`);
  // Boden: dasselbe Lot wie im Build, am ausgelieferten Modell
  const lot = floorLevel(doc, hall.room);
  if (lot == null || Math.abs(lot - hall.floor) > TOL_LOT) fail(`[2] ${id}: das Lot trifft den Boden des ausgelieferten Modells bei ${lot ?? '(nichts)'}, die Seite nennt ${hall.floor} — Modell und Manifest stammen nicht aus demselben Bau; alles, was in Hallenmetern vermessen ist (Leitstand, Kamera, Deko), stuende um ${lot == null ? '?' : Math.abs(lot - hall.floor).toFixed(3)} m daneben`);
  // Bahnen des Aufzugs
  let A = null;
  try { A = JSON.parse(readFileSync(inDist(hall.aufzug), 'utf8')); } catch (e) { fail(`[2] ${id}: die Bahnen des Aufzugs lassen sich nicht lesen (${e.message})`); continue; }
  AUFZUG.set(id, A);
  const knoten = new Map(doc.getRoot().listNodes().map((n) => [n.getName(), n]));
  const netze = (n) => (n.getMesh() ? 1 : 0) + n.listChildren().reduce((s, k) => s + netze(k), 0);
  const teile = [...(A.tor?.teile ?? []), ...(A.plattform ? [A.plattform] : [])];
  const lose = teile.filter((t) => !t?.node || !knoten.has(t.node) || !netze(knoten.get(t.node)));
  if (!A.plattform?.node || !(A.tor?.teile?.length > 0)) fail(`[2] ${id}: die Bahnen nennen ${A.plattform?.node ? 'kein Bodentor' : 'keine Plattform'} — die Buehne baute den Aufzug nicht`);
  else if (lose.length) fail(`[2] ${id}: ${lose.length} Bahn(en) ohne Knoten mit Netz im Modell (${lose.slice(0, 4).map((t) => t?.node ?? '(ohne Namen)').join(', ')}) — dieses Teil bliebe stehen, waehrend der Aufzug faehrt`);
  else bahnen += teile.length;
  if (!(A.plattform?.weg > 0)) fail(`[2] ${id}: die Plattform hat keinen Fahrweg (plattform.weg ${A.plattform?.weg ?? '—'})`);
  const feld = A.feld;
  // je zwei endliche Zahlen und from kleiner als to: sonst ergaeben Mitte und Ueberdeckung NaN, und kein Vergleich schluege an
  const ecke = (v) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);
  if (!(ecke(feld?.from) && ecke(feld?.to))) fail(`[2] ${id}: die Bahnen nennen das Feld des Aufzugs nicht als zwei Ecken aus je zwei Zahlen (feld ${JSON.stringify(feld ?? null)})`);
  else if (!(feld.from[0] < feld.to[0] && feld.from[1] < feld.to[1])) fail(`[2] ${id}: das Feld des Aufzugs ist leer oder verkehrt herum (from ${feld.from.join(', ')}, to ${feld.to.join(', ')})`);
  else {
    const fm = [(feld.from[0] + feld.to[0]) / 2, (feld.from[1] + feld.to[1]) / 2];
    if (Math.hypot(fm[0] - mitte[0], fm[1] - mitte[1]) > 0.05) fail(`[2] ${id}: die Landeflaeche (Mitte ${mitte.join(', ')}) sitzt nicht mitten im Feld des Aufzugs (Mitte ${fm.map((v) => +v.toFixed(3)).join(', ')}) — das Schiff staende neben der Mitte der Plattform`);
    if (P.from[0] < feld.from[0] || P.to[0] > feld.to[0] || P.from[1] < feld.from[1] || P.to[1] > feld.to[1]) fail(`[2] ${id}: die Landeflaeche ${JSON.stringify(P)} ragt ueber das Feld des Aufzugs ${JSON.stringify(feld)} hinaus`);
    // jedes Teil so vollstaendig, wie der Viewer es verlangt (ownLift): box und je Richtung mindestens zwei
    // Schluessel, sonst baut er den ganzen Aufzug nicht; ein Riegel mit Drehdaten dazu keysRot mit zwei
    // Schluesseln je Richtung und einen Drehpunkt aus drei Zahlen, sonst zeichnet er ihn ohne Schwenk
    const zahlen = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
    // eine Bahn: ein Feld aus mindestens zwei Schluesseln, jeder aus n endlichen Zahlen (Zeit und Versatz bzw.
    // Zeit und Quaternion); eine Quaternion aus lauter Nullen ist keine Drehung
    const bahnMangel = (b, n, wo, dreh) => {
      if (!Array.isArray(b) || b.length < 2) return `${wo} mit ${Array.isArray(b) ? b.length : 0} Schluessel(n)`;
      const schlecht = b.findIndex((s) => !zahlen(s, n) || (dreh && !s.slice(1).some((v) => v !== 0)));
      return schlecht < 0 ? null : `${wo}[${schlecht}] ist kein Schluessel aus ${n} Zahlen${dreh ? ' mit einer Drehung' : ''}`;
    };
    const torMangel = (t) => {
      const m = [];
      if (!(Array.isArray(t?.box) && t.box.length === 2 && t.box.every((e) => zahlen(e, 3)))) m.push('ohne box');
      for (const k of ['close', 'open']) m.push(bahnMangel(t?.keys?.[k], 4, `keys.${k}`, false));
      if (t?.keysRot || t?.pivot) {
        for (const k of ['close', 'open']) m.push(bahnMangel(t.keysRot?.[k], 5, `keysRot.${k}`, true));
        if (!zahlen(t.pivot, 3)) m.push('pivot ist kein Punkt');
      }
      return m.filter(Boolean);
    };
    const mangel = (A.tor?.teile ?? []).map((t) => [t, torMangel(t)]).filter(([, m]) => m.length);
    if (mangel.length) fail(`[2] ${id}: ${mangel.length} Teil(e) des Bodentors unvollstaendig (${mangel.slice(0, 4).map(([t, m]) => `${t?.node ?? '(ohne Namen)'}: ${m.join(', ')}`).join('; ')}) — der Viewer baute den Aufzug nicht oder zoege einen Riegel ohne Schwenk; Bahnen neu bauen`);
    // offen liegt jedes Teil des Tors neben der Oeffnung (unter dem Boden, aus); geprueft werden die vollstaendigen
    const tt = (A.tor?.teile ?? []).filter((t) => !torMangel(t).length);
    const imFeld = offenImFeld(tt, feld);
    if (imFeld.length) fail(`[2] ${id}: offen liegen ${imFeld.length} Teile des Tors ueber dem Feld des Aufzugs (${imFeld.slice(0, 4).map((t) => `${t.node} ${t.x} x ${t.z} m`).join(', ')}) — sie fahren falsch herum, das Schiff stuende auf ihnen; Bahnen aus scripts/lib/aufzug-dreh.mjs neu bauen`);
    torOffen += tt.length;
    torSchwenk += tt.filter((t) => t.keysRot).length;
  }
  // Oberseite der Plattform: die Hoehe, auf der die meiste nach oben gewandte Flaeche ihres Knotens liegt
  const pad = A.plattform?.node ? knoten.get(A.plattform.node) : null;
  if (pad) {
    const je = new Map(), v = [0, 0, 0];
    pad.traverse((n) => {
      const m = n.getWorldMatrix();
      for (const prim of n.getMesh()?.listPrimitives() ?? []) {
        if (prim.getMaterial()?.getAlphaMode() === 'BLEND') continue;
        const pos = prim.getAttribute('POSITION'), idx = prim.getIndices(), cnt = idx ? idx.getCount() : pos.getCount();
        const at = (i) => { pos.getElement(i, v); return [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]]; };
        for (let i = 0; i + 2 < cnt; i += 3) {
          const [a, b, d] = [0, 1, 2].map((k) => at(idx ? idx.getScalar(i + k) : i + k));
          const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
          const n3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], len = Math.hypot(...n3);
          if (!(len > 1e-10) || n3[1] / len < 0.99) continue;
          const y = Math.round(((a[1] + b[1] + d[1]) / 3) * 200) / 200;
          je.set(y, (je.get(y) ?? 0) + len / 2);
        }
      }
    });
    const [oben, flaeche] = [...je].sort((p, q) => q[1] - p[1])[0] ?? [null, 0];
    const soll = (P.to[0] - P.from[0]) * (P.to[1] - P.from[1]);
    if (oben == null || Math.abs(oben - hall.floor) > TOL_PAD) fail(`[2] ${id}: die Oberseite der Plattform liegt im Modell bei ${oben ?? '(keine Flaeche)'}, der Boden der Seite bei ${hall.floor} — das Schiff stuende ${oben == null ? '' : `${Math.abs(oben - hall.floor).toFixed(3)} m `}ueber oder in seiner Plattform`);
    else if (flaeche < 0.5 * soll) fail(`[2] ${id}: auf der Hoehe des Bodens traegt die Plattform nur ${flaeche.toFixed(0)} m² (Landeflaeche ${soll.toFixed(0)} m²) — sie ist nicht mehr die Flaeche, auf der das Schiff steht`);
    else padFlaeche += flaeche;
  }
}
if (HALLEN.size && !torOffen) fail('[2] kein Teil eines Bodentors offen gegen das Feld geprueft — die Bahnen nennen keine Torteile mit Kasten und Schliessbahn');
say(`    ${DOCS.size} Modell(e) gelesen, ${bahnen} Bahnen mit Knoten, ${torOffen} Torteile offen neben dem Feld geprueft (${torSchwenk} davon schwenken um ihren Knochen), ${padFlaeche.toFixed(0)} m² Plattform auf der Hoehe des Bodens`);
say(`    Grundlicht in ${grundlicht.length} von ${HALLEN.size} Halle(n)${grundlicht.length ? `: ${grundlicht.join('; ')}` : ''}; die Buehne rechnet ihr Gitter mit derselben Funktion: ${gitterNaht ? 'ja' : 'NEIN'}`);

/* ---------- [3] Bestand ---------- */
say('[3] Bestand: Schrift und Schirme am Modell, Lampen in der ausgelieferten Datei, Zahlen des Manifests ueber ihren Klinken und unter ihren Obergrenzen');
let manifest = null;
try { manifest = JSON.parse(readFileSync(join(ROOT, 'src/data/hangar-assets.json'), 'utf8')); } catch (e) { if (HALLEN.size) fail(`[3] src/data/hangar-assets.json ist nicht lesbar (${e.message})`); }
const zeilen = [];
let vollGut = 0;
for (const v of Object.keys(VOLLE_STUFE)) if (HALLEN.size && !HALLEN.has(v)) fail(`[3] ${v} steht unter VOLLE_STUFE, wird aber nicht als Halle fester Groesse ausgeliefert — der Eintrag hat seinen Anlass verloren`);
for (const [id, { bytes }] of HALLEN) {
  const K = KLINKE[id], G = OBERGRENZE[id], doc = DOCS.get(id), M = manifest?.hall?.[id];
  if (!K || !G) { fail(`[3] ${id}: keine Klinken und Obergrenzen fuer diese Halle (KLINKE, OBERGRENZE in diesem Skript) — eine neue Halle traegt ihre gemessenen Zahlen ein`); continue; }
  if (!doc || !M) { if (doc) fail(`[3] ${id}: das Manifest nennt die Halle nicht (src/data/hangar-assets.json, hall.${id})`); continue; }
  // am Modell: Dreiecke der Schrift, Schirme ohne Bild
  const tris = new Map();
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const m = p.getMaterial();
    if (m) tris.set(m, (tris.get(m) ?? 0) + (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3);
  }
  let schrift = 0, schriftOffen = 0, aus = 0, ausTris = 0;
  const hell = [];
  for (const [m, n] of tris) {
    const name = m.getName();
    if (SCHRIFT.test(name)) { schrift += n; if (m.getAlphaMode() === 'OPAQUE' || !m.getBaseColorTexture()) schriftOffen += n; }
    if (m.getBaseColorTexture() || m.getEmissiveTexture()) continue;
    const f = m.getBaseColorFactor(), e = Math.max(...m.getEmissiveFactor());
    if (e === 0 && f.slice(0, 3).every((x) => Math.abs(x - SCHIRM_AUS) < 1e-4)) { aus++; ausTris += n; }
    else if (istSchirm(name) && (Math.max(f[0], f[1], f[2]) > SCHIRM_HELL || e > SCHIRM_HELL)) hell.push(`${name} (${f.slice(0, 3).map((x) => +x.toFixed(2)).join(', ')}, ${n} Dreiecke)`);
  }
  if (ausTris < K.schirmTris) fail(`[3] ${id}: das Modell traegt ${ausTris} Dreiecke ausgeschalteter Schirme (${aus} Materialien ohne Karte in der Farbe ${SCHIRM_AUS}), Klinke ${K.schirmTris} — ein Schirm ohne Bild ist umgefaerbt oder fehlt (hallScreensOff schaltet sie aus, nach ihm darf kein Schritt ihre Farbe anfassen)`);
  if (schrift < K.schriftTris) fail(`[3] ${id}: das Modell traegt ${schrift} Dreiecke Schrift, Klinke ${K.schriftTris} — Schilder haben Buchstaben verloren (die leichtere Stufe des Spiels duennt sie aus; swapHallText setzt die der vollen Stufe ein)`);
  if (schriftOffen) fail(`[3] ${id}: ${schriftOffen} Dreiecke Schrift, die deckend oder ohne Farbkarte gezeichnet werden (erwartet: Schnitt oder Mischung nach dem Alpha der Karte, MASK oder BLEND) — die Buchstaben stuenden als dunkle Bloecke da`);
  if (hell.length) fail(`[3] ${id}: ${hell.length} Schirm(e) ohne Bild sind hell: ${hell.slice(0, 4).join('; ')} — das Spiel malt sie zur Laufzeit, ohne Bild gehoeren sie ausgeschaltet (hallScreensOff)`);
  // die Lampen, wie sie ausgeliefert werden: Die Buehne liest diese Datei, nicht das Manifest. Gezaehlt wird, was
  // sie davon wirklich setzt, mit der Regel des Viewers selbst (hallLampeGilt: mit Ort und Staerke, kein
  // Umgebungslicht, kein Flaechenlicht unter LAMP_MIN_RADIUS). Eine zweite, hier nachgebaute Regel liefe
  // auseinander: Die erste Fassung zaehlte jeden wohlgeformten Eintrag, auch die, die der Viewer weglaesst.
  let L = null;
  try { L = JSON.parse(readFileSync(inDist(HALLEN.get(id).hall.lights), 'utf8')); } catch (e) { fail(`[3] ${id}: die ausgelieferte Lampendatei laesst sich nicht lesen (${e.message}) — die Halle stuende mit dem Buehnenlicht statt mit den Lampen des Spiels`); }
  const lampenRoh = Array.isArray(L?.lights) ? L.lights : null;
  const gilt = typeof viewer?.hallLampeGilt === 'function' ? viewer.hallLampeGilt : null;
  if (!gilt) fail(`[3] ${id}: der Viewer nennt nicht mehr, welche Lampen er setzt (hallLampeGilt) — das Tor koennte nur raten, was von der Datei leuchtet`);
  else if (!/const all = \(d\.lights \|\| \[\]\)\.filter\(hallLampeGilt\);/.test(viewerSrc)) fail(`[3] ${id}: die Buehne waehlt ihre Lampen nicht mehr mit hallLampeGilt aus (loadHallLights) — Tor und Buehne zaehlten wieder nach verschiedenen Regeln`);
  const wohlgeformt = (l) => l && typeof l.type === 'string' && Array.isArray(l.pos) && l.pos.length === 3 && l.pos.every(Number.isFinite) && Number.isFinite(l.intensity);
  const kaputt = (lampenRoh ?? []).filter((l) => !wohlgeformt(l)).length;
  const lampen = (lampenRoh ?? []).filter((l) => wohlgeformt(l) && gilt?.(l));
  if (L && !lampenRoh) fail(`[3] ${id}: die ausgelieferte Lampendatei traegt keine Liste (lights) — die Halle stuende mit dem Buehnenlicht`);
  if (L && !((L.v ?? 1) >= 2)) fail(`[3] ${id}: die ausgelieferte Lampendatei nennt die Fassung ${L.v ?? 'nicht'}, die Buehne nimmt Lampen erst ab Fassung 2 (Richtungen im Raum des Modells) — die Halle stuende mit dem Buehnenlicht`);
  if (kaputt) fail(`[3] ${id}: ${kaputt} von ${lampenRoh.length} Lampen der ausgelieferten Datei sind unvollstaendig (ohne Art, ohne Ort aus drei Zahlen oder ohne Staerke)`);
  if (lampenRoh && lampenRoh.length !== M.lights?.total) fail(`[3] ${id}: die ausgelieferte Lampendatei traegt ${lampenRoh.length} Lampen, das Manifest nennt ${M.lights?.total ?? 'keine'} — Datei und Manifest stammen nicht aus demselben Bau (gemeinsam einchecken)`);
  const lampenAus = (lampenRoh?.length ?? 0) - kaputt - lampen.length;
  // Flaechenlichter: In den Hallen fester Groesse strahlen sie entlang ihrer eigenen Achse, wie im Spiel. Die
  // Lampendatei nennt die Lesart, mit der der Build sie ausgerichtet hat (flaechen), und unter achse traegt jedes
  // eine Richtung der Laenge 1 und keinen Abstand zu einer Flaeche (gap schreibt nur die Lesart flaeche). Nicht
  // geprueft wird hier, dass die Richtung die des Spiels ist: Die Achsen der Lichtknoten kennt nur der Build am PC
  // (orientHallLights, tests/e2e/hall-licht-richtung.test.js; seine Zeile "… Flaechenlichter entlang ihrer
  // eigenen Achse" nennt, wie viele von ihrer Flaeche weg zeigen).
  let flaechen = null;
  if (lampenRoh) {
    const fl = lampenRoh.filter((l) => wohlgeformt(l) && l.type === 'area');
    const gerichtet = (l) => Array.isArray(l.dir) && l.dir.length === 3 && l.dir.every(Number.isFinite) && Math.abs(Math.hypot(...l.dir) - 1) < 0.01;
    const mitAbstand = fl.filter((l) => l.gap !== undefined), ohne = fl.filter((l) => !gerichtet(l));
    if (L.flaechen !== 'achse') fail(`[3] ${id}: die ausgelieferte Lampendatei nennt fuer ihre Flaechenlichter die Lesart ${JSON.stringify(L.flaechen ?? null)}, erwartet "achse" — in den Hallen fester Groesse strahlen sie entlang ihrer eigenen Achse; von der naechsten Flaeche weg gedreht zeigen die Deckenpaneele der Kabinen an die Decke und Lampen unter dem Dach in die Kehle (FLAECHEN_LESART in build-hangar-assets.mjs, die Halle am PC neu bauen)`);
    else if (mitAbstand.length) fail(`[3] ${id}: ${mitAbstand.length} von ${fl.length} Flaechenlichtern der ausgelieferten Datei tragen einen Abstand zu einer Flaeche (gap, zuerst ${mitAbstand[0].name}), die Datei nennt aber die Lesart achse — Liste und Lesart stammen nicht aus demselben Bau`);
    else if (ohne.length) fail(`[3] ${id}: ${ohne.length} von ${fl.length} Flaechenlichtern der ausgelieferten Datei tragen keine Richtung der Laenge 1 (zuerst ${ohne[0].name}: ${JSON.stringify(ohne[0].dir ?? null)}) — sie strahlten rundum, auch in die Wand, an der sie sitzen`);
    else if (!(fl.length >= K.flaechen)) fail(`[3] ${id}: ${fl.length} Flaechenlichter entlang ihrer eigenen Achse in der ausgelieferten Datei, Klinke ${K.flaechen}`);
    else flaechen = fl.length;
  }
  // In Ruhe dunkle Lampen: Der Export schreibt auch die Lampen, deren Ruhezustand im Spiel keine Staerke hat
  // (Warnleuchten, Notlicht, die Strahler in der Grube unter der Plattform), mit ihrem naechsten Zustand, der
  // Staerke hat. Der Build laesst sie nach der Liste des Extraktors weg (scripts/lib/hall-ruhe.mjs) und schreibt
  // die Regel in die Lampendatei: wie viele wegblieben (weg) und je Lichtgruppe ihre Stellen. Hier geprueft an der
  // ausgelieferten Datei: Sie nennt die Regel, keine ihrer Lampen traegt einen der genannten Namen, Datei und
  // Manifest nennen dieselbe Zahl, und die Zahl haelt ihre Klinke. Nicht hier geprueft wird, dass die Liste die
  // richtigen Lampen nennt: Das haelt der Extraktor am PC gegen das Protokoll seines Exports (jede Lampe jeder
  // Gruppe, sonst bricht er ab) und tests/e2e/hall-ruhe.test.js an der Regel selbst.
  let ruhe = null;
  if (lampenRoh && K.ruhe === undefined && L.ruhe !== undefined) fail(`[3] ${id}: die ausgelieferte Lampendatei laesst in Ruhe dunkle Lampen weg (ruhe), die Halle hat keine Klinke ruhe (KLINKE) — fiele die Regel wieder weg, bliebe das Tor gruen`);
  if (lampenRoh && K.ruhe !== undefined) {
    const R = L.ruhe, G = R && R.gruppen && typeof R.gruppen === 'object' && !Array.isArray(R.gruppen) ? Object.entries(R.gruppen) : null;
    const heil = G && G.length > 0 && Number.isInteger(R.weg) && G.every(([, d]) => Array.isArray(d) && d.length > 0 && d.every((i) => Number.isInteger(i) && i >= 0));
    if (!heil) fail(`[3] ${id}: die ausgelieferte Lampendatei nennt nicht, welche Lampen im Spiel in Ruhe dunkel sind und wegblieben (ruhe mit weg und gruppen) — ohne die Liste des Extraktors brennen Warnleuchten, Notlicht und die Strahler in der Grube unter der Plattform, die das Spiel erst schaltet (<halle>.ruhe.json fehlt neben dem Rohmodell: Halle am PC neu holen und bauen)`);
    else {
      const namen = new Set(G.flatMap(([g, d]) => d.map((i) => lampenName(g, i))));
      const brennt = lampenRoh.filter((l) => namen.has(l?.name));
      if (brennt.length) fail(`[3] ${id}: ${brennt.length} Lampe(n) der ausgelieferten Datei sind im Spiel in Ruhe dunkel (zuerst ${brennt[0].name}); die Datei nennt sie selbst unter ruhe — Liste und Lampen stammen nicht aus demselben Bau`);
      else if (!(R.weg >= namen.size)) fail(`[3] ${id}: die ausgelieferte Lampendatei nennt ${R.weg} weggelassene Lampen, ihre Gruppen nennen ${namen.size} Namen — jeder Name steht fuer wenigstens eine Lampe`);
      else if (R.weg !== M.lights?.ruhe?.weg) fail(`[3] ${id}: die ausgelieferte Lampendatei nennt ${R.weg} in Ruhe dunkle Lampen, das Manifest ${M.lights?.ruhe?.weg ?? 'keine'} — Datei und Manifest stammen nicht aus demselben Bau (gemeinsam einchecken)`);
      else if (!(R.weg >= K.ruhe)) fail(`[3] ${id}: ${R.weg} in Ruhe dunkle Lampen blieben weg, Klinke ${K.ruhe} — die Liste nennt weniger als gemessen, ein Teil der Warnleuchten und des Notlichts brennt wieder (ein Container fehlt in <halle>.ruhe.json, oder das Spiel hat die Lampen geaendert: dann die Klinke per Commit mit Ursache senken)`);
      else ruhe = { weg: R.weg, namen: namen.size, gruppen: G.length };
    }
  }
  // Gedaempfte Lichtgruppen (HALL_FEST.daempf, hallLampenStaerke): Jede nennt einen Faktor zwischen 0 und 1 und
  // Lampen, die die ausgelieferte Datei wirklich traegt. Eine Daempfung ohne Lampen ist eine Ausnahme ohne Anlass
  // (Gruppe umbenannt oder nicht mehr geholt) und reisst. Fuer die Lampen der Datei gibt der Viewer licht mal
  // Faktor zurueck, fuer alle anderen licht. Nicht geprueft wird hier, dass die Buehne ihre Lampen mit dieser
  // Funktion hebt: Sie nennt die Zahl der gedaempften in ihrer Zeile "… Spiellampen … gesetzt, N gedämpft",
  // und check:hangar-shader haelt sie gegen seine Klinke gedaempft (vorgefuehrt rot im Kopf unter (s)).
  let gedaempft = '', gedaempftN = 0, daempfHeil = true;
  const daempf = Object.entries(FEST[id]?.daempf ?? {});
  if (daempf.length) {
    const staerke = typeof viewer?.hallLampenStaerke === 'function' && typeof viewer?.lampenGruppe === 'function' ? viewer.hallLampenStaerke : null;
    if (!staerke) { daempfHeil = false; fail(`[3] ${id}: der Viewer nennt die Staerke seiner Lampen nicht mehr (hallLampenStaerke, lampenGruppe), HALL_FEST.daempf nennt aber ${daempf.length} Lichtgruppe(n) — ob ihre Lampen gedaempft werden, liesse sich nur raten`); }
    else {
      const licht = FEST[id].licht ?? 1, teile = [];
      for (const [gruppe, f] of daempf) {
        const ihre = lampen.filter((l) => viewer.lampenGruppe(l.name) === gruppe);
        if (!(Number.isFinite(f) && f > 0 && f < 1)) { daempfHeil = false; fail(`[3] ${id}: HALL_FEST.daempf.${gruppe} ist ${JSON.stringify(f)}, erwartet ein Faktor zwischen 0 und 1 — 1 und mehr daempft nicht, 0 und weniger loescht die Lampen der Gruppe`); }
        else if (!ihre.length) { daempfHeil = false; fail(`[3] ${id}: HALL_FEST.daempf nennt die Lichtgruppe ${gruppe}, die ausgelieferte Lampendatei traegt keine Lampe von ihr — die Daempfung hat ihren Anlass verloren (Gruppe umbenannt oder nicht mehr geholt): den Eintrag streichen oder an den neuen Namen anpassen`); }
        else {
          const falsch = ihre.filter((l) => staerke(id, l.name) !== licht * f);
          if (falsch.length) { daempfHeil = false; fail(`[3] ${id}: ${falsch.length} von ${ihre.length} Lampen der Lichtgruppe ${gruppe} bekommen vom Viewer nicht die gedaempfte Staerke (hallLampenStaerke: ${staerke(id, falsch[0].name)} fuer ${falsch[0].name}, erwartet licht ${licht} mal ${f}) — der Boden unter ihnen wuerde wieder ausbrennen`); }
          else { teile.push(`${ihre.length} der Gruppe ${gruppe} auf ${f}`); gedaempftN += ihre.length; }
        }
      }
      const andere = lampen.filter((l) => !Object.hasOwn(FEST[id].daempf, viewer.lampenGruppe(l.name)) && staerke(id, l.name) !== licht);
      if (andere.length) { daempfHeil = false; fail(`[3] ${id}: ${andere.length} Lampen ausserhalb der gedaempften Gruppen bekommen vom Viewer nicht die Staerke der Halle (hallLampenStaerke: ${staerke(id, andere[0].name)} fuer ${andere[0].name}, erwartet licht ${licht})`); }
      gedaempft = teile.join(', ');
    }
  }
  // Klinke: so viele Lampen daempft der Viewer in dieser Halle. Ohne Klinke und ohne Daempfung gibt es nichts zu halten;
  // ist die Daempfung oben schon gerissen, steht ihr Grund dort.
  if (daempfHeil && (daempf.length || K.gedaempft !== undefined) && !(gedaempftN >= K.gedaempft)) fail(K.gedaempft === undefined ? `[3] ${id}: HALL_FEST.daempf nennt ${daempf.length} Lichtgruppe(n), die Halle hat keine Klinke gedaempft (KLINKE) — fiele die Daempfung wieder weg, bliebe das Tor gruen` : `[3] ${id}: der Viewer daempft ${gedaempftN} Lampen der ausgelieferten Datei, Klinke ${K.gedaempft} — Lampen, die wenige Meter ueber ihrem Boden haengen, bekommen wieder die volle Staerke der Halle, der Boden unter ihnen brennt aus (HALL_FEST.daempf im Viewer; in util-lrgtop die Kabinen der Frachtaufzuege)`);
  // Hauptstrahler (HALL_FEST.strahler, hallStrahler): Die Schwelle ab trifft Lampen der ausgelieferten Datei auf
  // beiden Seiten der Landeflaeche (eine Einstellung ohne Lampen ist eine Ausnahme ohne Anlass und reisst), der
  // Viewer gibt fuer jede den Faktor ihrer Seite und ihre Farbe mit dem Anteil weiss zu Weiss gemischt zurueck, fuer
  // jede andere Lampe nichts, und die Buehne stellt ihre Lampen mit dieser Funktion, bevor sie Rangfolge und Gitter
  // rechnet. Wie viele sie gestellt hat, nennt sie in ihrer Zeile "…, N Hauptstrahler"; check:hangar-shader haelt
  // das gegen seine Klinke strahler (dort im Kopf unter HAUPTSTRAHLER; dieses Tor vorgefuehrt rot im Kopf unter (x)).
  let strahler = '';
  const ST = FEST[id]?.strahler;
  if (ST !== undefined || K.strahler !== undefined) {
    const H = typeof viewer?.hallStrahler === 'function' ? viewer.hallStrahler : null;
    const pad = FEST[id]?.pad, mitte = pad ? (pad.from[0] + pad.to[0]) / 2 : NaN;
    const heil = ST && Number.isFinite(ST.ab) && ST.ab > 0 && (ST.bis === undefined || (Number.isFinite(ST.bis) && ST.bis > ST.ab)) && Number.isFinite(ST.weiss) && ST.weiss >= 0 && ST.weiss <= 1 && Array.isArray(ST.seiten) && ST.seiten.length === 2 && ST.seiten.every((f) => Number.isFinite(f) && f > 0 && f <= 2) && (ST.mal === undefined || (Number.isFinite(ST.mal) && ST.mal > 0 && ST.mal <= MAL_MAX));
    if (ST === undefined) fail(`[3] ${id}: die Halle hat eine Klinke strahler (${K.strahler}), HALL_FEST nennt fuer sie keine Hauptstrahler mehr — ihre Fluter strahlten wieder in der Farbe des Spiels und von beiden Seiten gleich stark (Krisz, 18.11.2026: „die beleuchtung [ist] super kacke“)`);
    else if (!heil) fail(`[3] ${id}: HALL_FEST.strahler ist ${JSON.stringify(ST)}, erwartet ab ueber null (Spielstaerke), bis (wenn es steht) ueber ab, weiss von 0 bis 1, seiten aus zwei Faktoren ueber null bis 2 (+x, -x) und mal (wenn es steht) ueber null bis ${MAL_MAX}`);
    else if (!H) fail(`[3] ${id}: der Viewer nennt seine Hauptstrahler nicht mehr (hallStrahler), HALL_FEST.strahler stellt aber welche — ob er sie stellt, liesse sich nur raten`);
    else if (!Number.isFinite(mitte)) fail(`[3] ${id}: HALL_FEST nennt Hauptstrahler, aber keine Landeflaeche (pad): ihre Seiten haben keine Mitte`);
    else {
      const traf = (l) => l.intensity >= ST.ab && !(l.intensity >= (ST.bis ?? Infinity));
      const haupt = lampen.filter(traf), plus = haupt.filter((l) => l.pos[0] > mitte).length, minus = haupt.length - plus;
      const soll = (l) => ({ staerke: ST.seiten[l.pos[0] > mitte ? 0 : 1] * (ST.mal ?? 1), farbe: (l.color || [1, 1, 1]).map((v) => v + (1 - v) * ST.weiss) });
      const falsch = haupt.filter((l) => { const r = H(id, l, mitte), w = soll(l); return !r || r.staerke !== w.staerke || !Array.isArray(r.farbe) || r.farbe.length !== 3 || r.farbe.some((v, i) => !(Math.abs(v - w.farbe[i]) < 1e-9)); });
      const fremd = lampen.filter((l) => !traf(l) && H(id, l, mitte) !== null);
      const naht = /const s = hallStrahler\(h\.id, l, o\[0\]\);\s*l\.intensity \*= hallLampenStaerke\(h\.id, l\.name\) \* \(s\?\.staerke \?\? 1\);\s*if \(s\) \{ l\.color = s\.farbe; l\.haupt = true; haupt\+\+; \}/.test(viewerSrc)
        && /cand\.sort\(\(a, b\) => \(b\.haupt \? 1 : 0\) - \(a\.haupt \? 1 : 0\) \|\| b\.score - a\.score\);/.test(viewerSrc);
      if (!plus || !minus) fail(`[3] ${id}: HALL_FEST.strahler stellt Lampen ab der Staerke ${ST.ab}${ST.bis ? ` unter ${ST.bis}` : ''}, die ausgelieferte Lampendatei traegt davon ${plus} auf der Seite +x der Landeflaeche und ${minus} auf -x — die Einstellung hat ihren Anlass verloren (die Datei nennt die Staerke ihrer Fluter anders, oder sie fehlen): ab anpassen oder den Eintrag streichen`);
      else if (falsch.length) { const l = falsch[0], r = H(id, l, mitte), w = soll(l); fail(`[3] ${id}: ${falsch.length} von ${haupt.length} Hauptstrahlern stellt der Viewer nicht, wie HALL_FEST.strahler es nennt (hallStrahler fuer ${l.name} bei x ${l.pos[0]}: ${r ? `Staerke mal ${r.staerke}, Farbe ${JSON.stringify(r.farbe?.map?.((v) => +v.toFixed(3)) ?? r.farbe)}` : 'nichts'}, erwartet mal ${w.staerke} und ${JSON.stringify(w.farbe.map((v) => +v.toFixed(3)))}) — das Schiff stuende wieder farbstichig oder von beiden Seiten gleich hell da`); }
      else if (fremd.length) fail(`[3] ${id}: der Viewer stellt ${fremd.length} Lampen ausserhalb der Staerke ${ST.ab}${ST.bis ? ` bis unter ${ST.bis}` : ''} als Hauptstrahler (zuerst ${fremd[0].name} mit ${fremd[0].intensity}) — ${fremd[0].intensity >= ST.ab ? 'die Strahler darueber bekaemen Farbe und Faktor der Fluter, mit dem Faktor mal einen gleissenden Fleck am Boden' : 'Wandleuchten bekaemen die Farbe und den Faktor der Fluter'}`);
      else if (!naht) fail(`[3] ${id}: die Buehne des ausgelieferten Viewers stellt ihre Lampen nicht mehr mit hallStrahler, bevor sie Rangfolge und Gitter rechnet (in loadHallLights erwartet: const s = hallStrahler(h.id, l, o[0]); l.intensity *= hallLampenStaerke(h.id, l.name) * (s?.staerke ?? 1); if (s) { l.color = s.farbe; l.haupt = true; haupt++; } und die Rangfolge mit den Hauptstrahlern zuerst) — die Regel stuende im Viewer, ohne dass eine Lampe sie bekommt`);
      else if (K.strahler === undefined) fail(`[3] ${id}: HALL_FEST.strahler stellt ${haupt.length} Hauptstrahler, die Halle hat keine Klinke strahler (KLINKE) — fiele die Einstellung wieder weg, bliebe das Tor gruen`);
      else if (!(haupt.length >= K.strahler)) fail(`[3] ${id}: der Viewer stellt ${haupt.length} Hauptstrahler der ausgelieferten Datei, Klinke ${K.strahler} — ein Teil der Fluter strahlt wieder in der Farbe des Spiels und mit voller Staerke`);
      else strahler = `${haupt.length} Hauptstrahler ab Staerke ${ST.ab}${ST.bis ? ` unter ${ST.bis}` : ''} (${plus} auf +x mal ${ST.seiten[0]}, ${minus} auf -x mal ${ST.seiten[1]}${ST.mal ? `, beide mal ${ST.mal}` : ''}, Anteil Weiss ${ST.weiss}; Klinke ${K.strahler})`;
    }
  }
  // Lampenlicht im Gitter (HALL_FEST.gitter, hallGitterLampen): ein Faktor ueber null, der Viewer hebt damit die
  // Staerke jeder Lampe ausser den Hauptstrahlern und laesst die Liste, wie sie ist, und die Buehne reicht ihrem
  // Gitter die Lampen durch diese Funktion.
  let gitterMal = '';
  const GF = FEST[id]?.gitter;
  if (GF !== undefined) {
    const G = typeof viewer?.hallGitterLampen === 'function' ? viewer.hallGitterLampen : null;
    const probe = [{ name: 'a', intensity: 2, pos: [0, 0, 0] }, { name: 'b', intensity: 5, pos: [1, 0, 0], haupt: true }], vorher = JSON.stringify(probe);
    let aus = null;
    try { aus = G ? G(id, probe) : null; } catch { /* unten */ }
    if (!(Number.isFinite(GF) && GF > 0)) fail(`[3] ${id}: HALL_FEST.gitter ist ${JSON.stringify(GF)}, erwartet ein Faktor ueber null`);
    else if (!G) fail(`[3] ${id}: der Viewer hebt das Lampenlicht seines Gitters nicht mehr (hallGitterLampen), HALL_FEST.gitter nennt aber ${GF} — die Waende stuenden wieder im gleichmaessigen Grundlicht, ohne dass man sieht, woher ihr Licht kommt`);
    else if (!Array.isArray(aus) || aus.length !== 2 || aus[0]?.intensity !== 2 * GF || aus[1]?.intensity !== 5 || JSON.stringify(probe) !== vorher) fail(`[3] ${id}: hallGitterLampen hebt die Lampen nicht, wie HALL_FEST.gitter es nennt (aus Staerke 2 und einem Hauptstrahler mit 5 wird ${JSON.stringify(aus?.map?.((l) => l?.intensity) ?? aus)}, erwartet [${2 * GF}, 5]${JSON.stringify(probe) !== vorher ? '; die uebergebene Liste ist danach veraendert' : ''})`);
    else if (!/await hallGitter\(hallGitterLampen\(h\.id, all\.filter\(\(l\) => !lit\.has\(l\)\)\), h, /.test(viewerSrc)) fail(`[3] ${id}: die Buehne des ausgelieferten Viewers reicht ihrem Lichtgitter die Lampen nicht durch hallGitterLampen (in loadHallLights erwartet: await hallGitter(hallGitterLampen(h.id, all.filter((l) => !lit.has(l))), h, …)) — HALL_FEST.gitter ${GF} kaeme bei den Waenden nicht an`);
    else gitterMal = `Lampenlicht im Gitter mal ${GF}`;
  }
  // Grundlicht und Lampenlicht im selben Gitter: mit den Lampen der ausgelieferten Datei gerechnet, einmal mit
  // und einmal ohne den Namen der Halle. Das Gitter mit beidem ist ueberall die Summe; wo eines das andere
  // ersetzte, fehlte sie. (Die Buehne verschiebt die Lampen im Boden von Feld und Streifen, hebt alle um
  // HALL_FEST.licht und nimmt ihre sechs echten aus; fuer die Summe ist das gleich.)
  const leerG = GITTER.get(id);
  let dazu = null;
  if (leerG && lampen.length) {
    const hall = HALLEN.get(id).hall;
    let mit = null, nur = null;
    try {
      mit = gitterWerte(await viewer.hallGitter(lampen, hall, hall.floor), DataUtils.fromHalfFloat);
      nur = gitterWerte(await viewer.hallGitter(lampen, { room: hall.room }, hall.floor), DataUtils.fromHalfFloat);
    } catch (e) { fail(`[3] ${id}: das Lichtgitter laesst sich mit den Lampen der ausgelieferten Datei nicht rechnen (hallGitter: ${e.message})`); }
    const D = mit && nur ? gitterDazu(mit, nur, leerG) : null;
    if (!D) fail(`[3] ${id}: hallGitter liefert mit den Lampen der ausgelieferten Datei kein Gitter in der Groesse des leeren (${leerG.res.join(' x ')})`);
    else if (!(mit.used > 0 && mit.used === nur.used)) fail(`[3] ${id}: von ${lampen.length} Lampen stehen ${mit.used ?? 'keine'} im Gitter mit Grundlicht und ${nur.used ?? 'keine'} im Gitter ohne — erwartet in beiden dieselben und mehr als keine`);
    else if (!D.staerker) fail(`[3] ${id}: an keiner Stelle des Gitters haben die ${mit.used} Lampen mehr Licht als das Grundlicht — ob es ihr Licht ersetzt, laesst sich so nicht pruefen (die Staerken der Lampendatei oder HALL_FEST.grund stimmen nicht)`);
    else if (D.abweichend) fail(`[3] ${id}: Lampenlicht und Grundlicht stehen nicht zusammen im Lichtgitter: An ${D.abweichend} von ${D.werte} Werten ist das Gitter mit beidem nicht ihre Summe (zuerst ${D.erstes.was}: ${+D.erstes.mit.toFixed(4)} statt ${+D.erstes.nur.toFixed(4)} der Lampen plus ${+D.erstes.leer.toFixed(4)} Grundlicht) — eines ersetzt oder daempft das andere, die Halle stuende flacher oder dunkler als abgenommen`);
    else dazu = `im Lichtgitter ${mit.used} davon, an ${D.staerker} von ${D.werte} Werten staerker als das Grundlicht, ueberall kommt es dazu`;
  }
  // im Manifest: was der Build gezaehlt hat (die Lampen aus der ausgelieferten Datei)
  const ist = { lampen: lampen.length, tor: M.aufzug?.teile, schirme: M.schirme?.aus, tafeln: M.logo?.tafeln, aufkleber: M.aufkleber?.netze, schilder: M.schriftVoll?.teilnetze, kinder: M.kinder?.exemplare };
  for (const [k, was] of [['lampen', gilt ? `Lampen des Spiels, die die Buehne setzt (von ${lampenRoh?.length ?? 0} in der ausgelieferten Datei${lampenAus ? `; ${lampenAus} laesst sie weg: Umgebungslicht, ohne Staerke oder Flaechenlicht unter ${viewer?.LAMP_MIN_RADIUS ?? '?'} m` : ''})` : 'Lampen des Spiels gezaehlt (ohne die Regel des Viewers zaehlt das Tor keine)'], ['tor', 'Teile des Bodentors'], ['schirme', 'vom Build ausgeschaltete Schirme'], ['tafeln', 'Tafeln mit dem Logo des Betreibers'], ['aufkleber', 'Netze mit Aufklebern'], ['schilder', 'aus der vollen Stufe geholte Schilder'], ['kinder', `Kind-Container mit Geometrie eingehaengt (${Object.entries(M.kinder?.je ?? {}).map(([k, e]) => `${k} ${e?.exemplare}`).join(', ') || 'das Manifest nennt keinen'}; es sind Frachtaufzuege, ihre Kabinen und die Tueren der Personenaufzuege und der Abgabe, wo einer fehlt, steht ein Loch in der Wand)`]]) {
    if (k === 'schilder' && Object.hasOwn(VOLLE_STUFE, id)) continue;
    if (!(ist[k] >= K[k])) fail(`[3] ${id}: ${ist[k] ?? 'keine'} ${was}, Klinke ${K[k]}`);
  }
  if (Object.hasOwn(VOLLE_STUFE, id)) {
    if (!(M.tris >= VOLLE_STUFE[id])) fail(`[3] ${id}: ${M.tris} Dreiecke, Klinke der vollen Stufe ${VOLLE_STUFE[id]} (VOLLE_STUFE) — die Halle kam aus einer leichteren Stufe zurueck; lod 0 in HALLS (scripts/extract-hangar-sources.mjs) und neu exportieren`);
    if (M.schriftVoll) fail(`[3] ${id}: das Manifest nennt ${M.schriftVoll.teilnetze ?? '?'} aus der vollen Stufe geholte Schilder (schriftVoll), eine Halle aus der vollen Stufe holt keine nach — sie stammt aus LOD 1`);
    else vollGut++;
  }
  const fremd = [...(M.aufkleber?.fremd ?? []), ...(M.schriftVoll?.fremd ?? [])];
  if (fremd.length) fail(`[3] ${id}: ${fremd.length} Netz(e), an denen Aufkleber oder Schrift ihren Platz nicht fanden (${fremd.slice(0, 4).join(', ')}) — der Extraktor und der Build sehen nicht dasselbe Modell`);
  if (M.aufkleber?.karten?.ohneKarte?.length) fail(`[3] ${id}: ${M.aufkleber.karten.ohneKarte.length} Aufkleber-Material(ien) ohne Karte (${M.aufkleber.karten.ohneKarte.slice(0, 4).join(', ')})`);
  if (!(M.hallPalette?.materials > 0) || M.hallPalette?.missing) fail(`[3] ${id}: die Farben der Halle fehlen an ${M.hallPalette?.missing ?? 'allen'} Material(ien) (hallPalette ${JSON.stringify(M.hallPalette ?? null)})`);
  if (M.bytes !== bytes) fail(`[3] ${id}: das Manifest nennt ${M.bytes} Bytes, das Modell in dist/ hat ${bytes} — die Zahlen des Manifests gehoeren zu einem anderen Bau`);
  if (M.floor !== HALLEN.get(id).hall.floor) fail(`[3] ${id}: das Manifest nennt den Boden bei ${M.floor}, die Seite bei ${HALLEN.get(id).hall.floor}`);
  const ueber = [['tris', M.tris, 'Dreiecke'], ['bytes', bytes, 'Bytes'], ['texturen', M.textures, 'Texturen'], ['leck', M.hull?.pct, '% Blickstrahlen ins Leere']].filter(([k, v]) => !(v <= G[k]));
  for (const [k, v, was] of ueber) fail(`[3] ${id}: ${v ?? 'keine Zahl fuer'} ${was}, Obergrenze ${G[k]} — die Halle ist schwerer oder offener geworden`);
  zeilen.push(`    ${id}: ${schrift} Dreiecke Schrift (Klinke ${K.schriftTris}), ${aus} Schirme ohne Bild aus mit ${ausTris} Dreiecken (Klinke ${K.schirmTris}), 0 hell; ${lampenRoh?.length ?? 0} Lampen in der ausgelieferten Datei, davon setzt die Buehne ${ist.lampen}${dazu ? ` (${dazu})` : ''}${gedaempft ? `, gedaempft ${gedaempft} (Klinke ${K.gedaempft})` : ''}${strahler ? `, ${strahler}` : ''}${gitterMal ? `, ${gitterMal}` : ''}${flaechen !== null ? `, ${flaechen} Flaechenlichter entlang ihrer eigenen Achse (Klinke ${K.flaechen})` : ''}${ruhe ? `, ${ruhe.weg} in Ruhe dunkle Lampen weggelassen (${ruhe.namen} Namen in ${ruhe.gruppen} Lichtgruppen, Klinke ${K.ruhe})` : ''}, Bodentor ${ist.tor} Teile, ${ist.schirme} Schirme vom Build ausgeschaltet, ${ist.tafeln} Tafeln mit Logo, ${ist.aufkleber} Netze mit Aufklebern, ${ist.schilder} Schilder aus der vollen Stufe, ${ist.kinder} Kind-Container eingehaengt; ${M.tris} Dreiecke, ${(bytes / 1e6).toFixed(1)} MB, ${M.textures} Texturen, ${M.hull?.pct} % ins Leere`);
}
for (const z of zeilen) say(z);
say(`    volle Stufe LOD 0 (VOLLE_STUFE): ${vollGut} von ${Object.keys(VOLLE_STUFE).length} Halle(n) ueber ihrer Klinke und ohne nachgeholte Schilder${Object.keys(VOLLE_STUFE).length ? ` (${Object.entries(VOLLE_STUFE).map(([k, v]) => `${k} ${manifest?.hall?.[k]?.tris ?? '?'} >= ${v}`).join(', ')})` : ''}`);
if (!zeilen.length) say(`    ${HALLEN.size ? 'keine Halle vollstaendig gemessen' : 'keine Halle ausgeliefert, nichts zu messen'}`);

/* ---------- [4] Kein Ballast ---------- */
say('[4] Kein Ballast: keine Einrichtungs-, Telefon- oder zweite Stufe einer Halle fester Groesse in dist/');
let frei = 0;
for (const id of Object.keys(FEST)) {
  const zuviel = [`${id}.furniture.glb`, `${id}.patch.glb`, `${id}-lod1.glb`].filter((n) => existsSync(join(DIST, 'hangar/hall', n)));
  if (zuviel.length) fail(`[4] dist/hangar/hall/ traegt ${zuviel.join(', ')}: Die Seite laedt fuer eine Halle fester Groesse nur ihr Modell (die Moebel stehen darin), diese Dateien gingen ungenutzt mit hinaus (scripts/build-hall-furniture.mjs schneidet nur neben einer dichten Kopie)`);
  else frei++;
}
// Bahnen eines Aufzugs, die keine Seite nennt: der Rest eines frueheren Baus. Die Seite nennt die Datei nur,
// wenn der Bau der Halle sie gemeldet hat (aufzugOf in HangarApp.astro fragt das Manifest).
const hallOrdner = join(DIST, 'hangar/hall');
const genannt = new Set(proSeite.flatMap((h) => Object.values(h ?? {}).map((x) => (x?.aufzug ? inDist(x.aufzug) : ''))).filter(Boolean));
const bahnDateien = existsSync(hallOrdner) ? readdirSync(hallOrdner).filter((n) => n.endsWith('.aufzug.json')) : [];
const lose = bahnDateien.filter((n) => !genannt.has(join(hallOrdner, n)));
if (lose.length) fail(`[4] dist/hangar/hall/ traegt ${lose.join(', ')}, und keine Hangarseite nennt sie: der Rest eines frueheren Baus, das Manifest meldet fuer diese Halle keinen Aufzug (mehr). Die Datei gehoert geloescht, oder die Halle neu gebaut (scripts/build-hangar-assets.mjs --kind hall)`);
say(`    ${frei} von ${Object.keys(FEST).length} Halle(n) ohne ungenutzte Dateien; ${bahnDateien.length} Datei(en) mit Bahnen eines Aufzugs, ${bahnDateien.length - lose.length} davon von der Seite genannt`);

/* ---------- [5] Deko ---------- */
say('[5] Deko: die Arbeitsszenen der Hallen fester Groesse am ausgelieferten Modell: jedes Stueck mit Knoten im Satz, auf dem Boden oder auf einem anderen Stueck, keines im Feld des Aufzugs, in der Halle, in einem anderen oder vor einem Fahrzeug');
const dfm = /\/\* work-deko-fest \*\/([\s\S]*?)\/\* \/work-deko-fest \*\//.exec(viewerSrc);
// gelesen: der Block war JSON. Erst dann zaehlt seine Form; ein Lesefehler ist schon gemeldet und wird nicht doppelt
let DEKO_FEST = null, dekoGelesen = false;
try { if (dfm) { DEKO_FEST = JSON.parse(dfm[1]); dekoGelesen = true; } } catch (e) { fail(`[5] WORK_DEKO_FEST im ausgelieferten Viewer ist kein JSON mehr (${e.message})`); }
if (!dfm) fail('[5] der ausgelieferte Viewer traegt keinen Block /* work-deko-fest */ … /* /work-deko-fest */ — umbenannt oder entfernt? Dann dieses Tor mitnehmen');
// auch null: dekoPlan im Viewer griffe dann ins Leere (TypeError beim Laden jeder Halle), und [5] liefe ohne diese Pruefung still leer
if (dekoGelesen && (DEKO_FEST === null || typeof DEKO_FEST !== 'object' || Array.isArray(DEKO_FEST))) { fail(`[5] WORK_DEKO_FEST ist keine Liste { Halle: { zonen } }, sondern ${JSON.stringify(DEKO_FEST).slice(0, 60)}`); DEKO_FEST = null; }
for (const id of Object.keys(KLINKE_DEKO)) if (DEKO_FEST && !DEKO_FEST[id]) fail(`[5] ${id}: KLINKE_DEKO haelt Arbeitsszenen fuer diese Halle, WORK_DEKO_FEST nennt sie nicht mehr — die Halle stuende wieder leer; soll sie das, den Eintrag in KLINKE_DEKO per Commit mit Ursache entfernen`);
let dekoKat = null;
if (DEKO_FEST && Object.keys(DEKO_FEST).length) {
  try { dekoKat = JSON.parse(readFileSync(join(DIST, 'hangar/props/katalog.json'), 'utf8')); } catch (e) { fail(`[5] dist/hangar/props/katalog.json ist nicht lesbar (${e.message})`); }
}
// Herkunft wie verify:hangar-hall [17]: ein Arbeitsplatz, eine Kategorie oder eine Zone, wie das Spiel sie stellt
const dekoHerkunft = new Set([...(dekoKat?.arbeitsplaetze ?? []).map((a) => a.name), ...Object.keys(dekoKat?.kategorien ?? {}), ...(dekoKat?.zonen ?? []).map((z) => z.name)]);
const dekoImKatalog = new Set((dekoKat?.props ?? []).map((q) => q.node));
const SAETZE = new Map(), dekoZeilen = [];
for (const [id, plan] of Object.entries(DEKO_FEST ?? {})) {
  const K = KLINKE_DEKO[id], G = OBERGRENZE_DEKO[id], H = HALLEN.get(id), tag = `[5] ${id}`;
  if (!FEST[id]) { fail(`${tag}: WORK_DEKO_FEST nennt die Halle, HALL_FEST kennt sie nicht — Deko ohne Halle (Zombie): den Eintrag entfernen oder an den neuen Namen anpassen`); continue; }
  const zonen = Array.isArray(plan?.zonen) ? plan.zonen : [];
  if (!zonen.length) { fail(`${tag}: WORK_DEKO_FEST nennt die Halle ohne Zonen — ein Eintrag ohne Anlass, herausnehmen`); continue; }
  if (!H) { dekoZeilen.push(`    ${id}: ${zonen.length} Zonen, NICHT geprueft, weil dieser Bau die Halle nicht ausliefert`); continue; }
  if (!K || !G) { fail(`${tag}: die Halle traegt Arbeitsszenen, hat aber keine ${!K ? 'Klinke (KLINKE_DEKO)' : 'Obergrenze (OBERGRENZE_DEKO)'} — ${!K ? 'fielen sie wieder weg' : 'wuechsen sie'}, bliebe das Tor gruen`); continue; }
  // Seite und Viewer: Die Buehne laedt den Satz, den die Seite der Halle mitgibt, und stellt den Plan, den dekoPlan nennt
  const DK = H.hall.deko, file = DK?.url ? inDist(DK.url) : null;
  if (!file || !existsSync(file)) { fail(`${tag}: ${DK?.url ? `der Satz der Hallendeko (${DK.url.split('?')[0]}) fehlt in dist/` : `die Seite gibt der Halle den Satz der Hallendeko nicht mit (halls.${H.stufe}.deko)`} — die Buehne stellte ${zonen.length} Zonen nicht auf, die Halle stuende still leer (HangarApp.astro, public/hangar/props/deko.glb)`); continue; }
  if (typeof viewer?.dekoPlan !== 'function' || typeof viewer?.dekoGlieder !== 'function') { fail(`${tag}: der ausgelieferte Viewer nennt den Plan seiner Deko nicht mehr (dekoPlan, dekoGlieder) — wo die Buehne die Stuecke hinstellt, liesse sich nur raten`); continue; }
  const P = viewer.dekoPlan(id);
  if (JSON.stringify(P) !== JSON.stringify(plan)) { fail(`${tag}: die Buehne nimmt fuer diese Halle ${P ? 'einen anderen Plan als den Block WORK_DEKO_FEST' : 'keinen Plan, der Block WORK_DEKO_FEST nennt aber einen'} (dekoPlan) — geprueft wuerde, was nicht steht`); continue; }
  // Der Block: je Zone Name, Stufe, Herkunft, Wand, Bezugspunkt, Hoehe ihres Bodens und Glieder
  const paar = (q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite), namen = new Set();
  let heil = true;
  const bruch = (m) => { heil = false; fail(m); };
  for (const z of zonen) {
    if (typeof z?.name !== 'string' || !z.name || namen.has(z.name)) { bruch(`${tag}: Zone ohne oder mit doppeltem Namen (${z?.name})`); continue; }
    namen.add(z.name);
    if (!['mittel', 'hoch'].includes(z.stufe)) bruch(`${tag} ${z.name}: stufe ${z.stufe} ist weder mittel noch hoch — die Buehne stellte die Zone nie oder auch auf der niedrigsten Stufe`);
    if (!['w', 'o', 'n', 's'].includes(z.wand) || !paar(z.at)) bruch(`${tag} ${z.name}: wand ${z.wand} (w, o, n oder s) und at [x, z] im Modellraum noetig`);
    if (z.boden !== undefined && !Number.isFinite(z.boden)) bruch(`${tag} ${z.name}: boden ${JSON.stringify(z.boden)} ist keine Hoehe in Metern ueber dem Hallenboden`);
    if (dekoKat && !dekoHerkunft.has(z.aus)) bruch(`${tag} ${z.name}: aus „${z.aus}“ ist weder ein Arbeitsplatz noch eine Kategorie noch eine Zone des Katalogs — woher die Zusammenstellung kommt, ist nicht belegt`);
    if (!(Array.isArray(z.glieder) && z.glieder.length)) { bruch(`${tag} ${z.name}: Zone ohne Glieder`); continue; }
    for (const g of z.glieder) if (!(Array.isArray(g) && typeof g[0] === 'string' && g.length >= 3 && g.length <= 5 && g.slice(1).every(Number.isFinite) && (g[4] ?? 0) >= 0)) bruch(`${tag} ${z.name}: Glied ${JSON.stringify(g)} braucht [Knoten, x, z, Drehung, Hoehe ab 0]`);
    const fremd = Object.keys(z).filter((k) => !['name', 'stufe', 'aus', 'wand', 'at', 'boden', 'glieder'].includes(k));
    if (fremd.length) bruch(`${tag} ${z.name}: ${fremd.join(', ')} prueft dieses Tor nicht (Spuren, Leitungen und Gehwege kennt bisher nur die Halle von Revel & York, verify:hangar-hall [17]) — erst das Tor erweitern, dann stellen`);
  }
  if (!heil) continue;
  // Der Satz: Masse, Dreiecke und nach oben zeigende Flaechen je Knoten (wie kitParts im Viewer: die Huelle der Geometrie)
  let satz = SAETZE.get(file);
  if (!satz) {
    let sd = null;
    try { sd = await io.read(file); } catch (e) { fail(`${tag}: der Satz der Hallendeko laesst sich nicht lesen (${e.message})`); continue; }
    satz = new Map();
    for (const node of (sd.getRoot().getDefaultScene() ?? sd.getRoot().listScenes()[0])?.listChildren() ?? []) {
      const teile = (node.getMesh()?.listPrimitives() ?? []).map((p) => ({ pos: p.getAttribute('POSITION')?.getArray(), idx: p.getIndices()?.getArray() ?? null })).filter((t) => t.pos);
      if (teile.length) satz.set(node.getName(), knotenFlaechen(teile));
    }
    SAETZE.set(file, satz);
  }
  const knotenNamen = [...new Set(zonen.flatMap((z) => z.glieder.map((g) => g[0])))];
  const lost = knotenNamen.filter((n) => !satz.has(n));
  if (lost.length) { fail(`${tag}: der Satz traegt ${lost.length} Knoten nicht oder ohne Geometrie, die WORK_DEKO_FEST nennt (${lost.slice(0, 3).join(', ')}) — die Buehne liesse das Stueck still weg (der Packer nimmt bisher nur die Knoten aus WORK_DEKO: scripts/build-hangar-dienst.mjs um diesen Block erweitern und neu packen)`); continue; }
  const ohneKat = knotenNamen.filter((n) => !dekoImKatalog.has(n));
  if (dekoKat && ohneKat.length) fail(`${tag}: ${ohneKat.length} Requisiten stehen nicht im Katalog (${ohneKat.slice(0, 3).join(', ')}) — ihre Bedeutung (wofuer, wo im Spiel) ist nicht belegt`);
  const lose = knotenNamen.filter((n) => LOSE_LEITUNG.test(n));
  if (lose.length) fail(`${tag}: ${lose.length} lose Kabel und Schlaeuche (${lose.slice(0, 3).join(', ')}) — ihre Enden laegen frei (Krisz: „kabel connected nicht“); Leitungen von Geraet zu Geraet stellt bisher nur die Halle von Revel & York`);
  // Lage jedes Stuecks, mit der Rechnung des Viewers
  const stuecke = [];
  let krumm = 0;
  for (const z of zonen) {
    const gl = viewer.dekoGlieder(z, (n) => { const e = satz.get(n); return e ? { x: e.size[0], y: e.size[1], z: e.size[2] } : null; });
    krumm += gl?.ohne ?? 0;
    for (const g of gl?.glieder ?? []) {
      if (!(Array.isArray(g.at) && [...g.at, g.a, g.y, g.top, g.hx, g.hz].every(Number.isFinite))) { krumm++; continue; }
      stuecke.push({ name: `${z.name} ${String(g.node).replace(/^prop_/, '')} (${(g.lokal ?? []).join(', ')})`, node: g.node, zone: z.name, stufe: z.stufe, c: g.at, a: g.a, hx: g.hx, hz: g.hz, y: g.y, top: g.top, auf: !!g.auf, fahrzeug: DEKO_FAHRZEUG.test(g.node), bo: z.boden ?? 0, tris: satz.get(g.node)?.tris ?? 0 });
    }
  }
  const soll = zonen.reduce((s, z) => s + z.glieder.length, 0);
  if (krumm || stuecke.length !== soll) { fail(`${tag}: der Viewer nennt die Lage von ${stuecke.length} der ${soll} Stuecke (dekoGlieder), ${krumm} ohne Lage oder ohne Knoten — was die Buehne mit ihnen taete, ist ungeprueft`); continue; }
  const A = AUFZUG.get(id), doc = DOCS.get(id);
  if (!(Array.isArray(A?.feld?.from) && Array.isArray(A?.feld?.to)) || !doc) { fail(`${tag}: ohne ${doc ? 'das Feld des Aufzugs' : 'das Modell der Halle'} ([2]) laesst sich nicht pruefen, ob die Deko frei steht`); continue; }
  const L = pruefeLage(stuecke, { oben: (n) => satz.get(n)?.oben, feld: A.feld, abstand: DEKO_ABSTAND, spur: DEKO_SPUR });
  const drei = (l) => l.slice(0, 3).join('; ');
  if (L.imFeld.length) fail(`${tag}: ${L.imFeld.length} Stuecke stehen im Feld des Aufzugs oder naeher als ${DEKO_ABSTAND} m daran (${drei(L.imFeld)}) — dort faehrt die Plattform mit dem Schiff: x/z in WORK_DEKO_FEST nachziehen`);
  if (L.ineinander.length) fail(`${tag}: ${L.ineinander.length} Paare von Stuecken stecken ineinander (${drei(L.ineinander)}) — x/z in WORK_DEKO_FEST nachziehen`);
  if (L.schwebt.length) fail(`${tag}: ${L.schwebt.length} Stuecke schweben (${drei(L.schwebt)}) — darunter hat kein Stueck derselben Zone auf dieser Hoehe eine tragende Flaeche (nach oben zeigende Dreiecke, nicht nur die Huelle)`);
  if (L.imSpur.length) fail(`${tag}: ${L.imSpur.length} Stuecke stehen vor einem Fahrzeug in seiner Fahrspur von ${DEKO_SPUR.laenge} m (${drei(L.imSpur)}) — neben oder hinter das Fahrzeug stellen`);
  // Die Halle am Ort der Deko: alle Dreiecke im Band ueber dem Boden und die nach oben zeigenden auf Bodenhoehe,
  // ohne die Teile, die mit dem Aufzug fahren (Torfluegel und Plattform stehen im Modell in Ruhe)
  // (der Quader der Gegenprobe je Zone, mit der Rechnung des Viewers gelegt: von 0,5 m vor dem Bezugspunkt zur Wand hin)
  const proben = zonen.map((z) => {
    const g = viewer.dekoGlieder({ ...z, glieder: [['gegenprobe', 0, DEKO_PROBE.tiefe / 2 - 0.5, 0, 0]] }, () => ({ x: DEKO_PROBE.breite, y: 2, z: DEKO_PROBE.tiefe })).glieder[0];
    return { c: g.at, a: g.a, hx: g.hx, hz: g.hz };
  });
  const F = H.hall.floor, punkte = [...stuecke.flatMap(ecken), ...proben.flatMap(ecken)], xs = punkte.map((p) => p[0]), zs = punkte.map((p) => p[1]);
  const bereich = [Math.min(...xs) - 1.5, Math.min(...zs) - 1.5, Math.max(...xs) + 1.5, Math.max(...zs) + 1.5];
  const bos = zonen.map((z) => z.boden ?? 0), hoch = Math.max(...stuecke.map((m) => m.top), ...bos.map((b) => b + 2));
  const wand = hallenRaster({ zelle: 2, bereich, band: [F + Math.min(...bos) + DEKO_BAND, F + hoch + 0.1] });
  const boden = hallenRaster({ zelle: 1, bereich, band: [F + Math.min(...bos) - 0.15, F + Math.max(...bos) + 0.15] });
  const beweglich = new Set([...(A.tor?.teile ?? []).map((t) => t.node), A.plattform?.node].filter(Boolean));
  let hallTris = 0;
  const lauf = (node, weg) => {
    weg ||= beweglich.has(node.getName());
    const mesh = node.getMesh();
    if (mesh && !weg) {
      const m = node.getWorldMatrix();
      for (const prim of mesh.listPrimitives()) {
        const Pa = prim.getAttribute('POSITION')?.getArray(), I = prim.getIndices()?.getArray();
        if (!Pa) continue;
        const cnt = I ? I.length : Pa.length / 3;
        const at = (i) => { const x = Pa[i * 3], y = Pa[i * 3 + 1], z = Pa[i * 3 + 2]; return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; };
        for (let i = 0; i + 2 < cnt; i += 3) {
          const a = at(I ? I[i] : i), b = at(I ? I[i + 1] : i + 1), c = at(I ? I[i + 2] : i + 2);
          hallTris++;
          wand.dazu(a, b, c);
          const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
          const ny = uz * wx - ux * wz, len = Math.hypot(uy * wz - uz * wy, ny, ux * wy - uy * wx);
          if (len > 1e-10 && ny / len >= 0.7) boden.dazu(a, b, c);
        }
      }
    }
    for (const k of node.listChildren()) lauf(k, weg);
  };
  for (const sz of doc.getRoot().listScenes()) for (const k of sz.listChildren()) lauf(k, false);
  const inHalle = [], ohneBoden = [];
  let auf = 0, bodenTrifft = 0, bodenVon = 0;
  for (const m of stuecke) {
    const y0 = F + (m.auf ? m.y + 0.02 : m.bo + DEKO_BAND), y1 = F + m.top;
    const n = y1 > y0 ? hallImQuader(m, y0, y1, wand) : 0;
    if (n) inHalle.push(`${m.name}: ${n} Dreiecke der Halle`);
    if (m.auf) { auf++; continue; }
    const b = bodenUnter(m, F + m.bo, boden, { tol: DEKO_BODEN.tol });
    bodenTrifft += b.auf; bodenVon += b.von;
    if (b.auf < DEKO_BODEN.anteil * b.von) ohneBoden.push(`${m.name}: ${b.auf} von ${b.von} Messpunkten`);
  }
  if (inHalle.length) fail(`${tag}: ${inHalle.length} Stuecke stecken in der Halle (${drei(inHalle)}) — gemessen am ausgelieferten Modell ab ${DEKO_BAND} m ueber dem Boden der Zone, ohne die fahrenden Teile des Aufzugs: x/z in WORK_DEKO_FEST nachziehen`);
  if (ohneBoden.length) fail(`${tag}: ${ohneBoden.length} Stuecke stehen nicht auf dem Boden ihrer Zone (${drei(ohneBoden)}; erwartet Boden auf ± ${DEKO_BODEN.tol} m unter wenigstens ${DEKO_BODEN.anteil * 100} % der Messpunkte) — sie hingen ueber einer Kante oder in der Luft: x/z oder boden der Zone nachmessen`);
  // Gegenprobe: Hinter dem Bezugspunkt einer Zone steht ihre Wand. Dieselbe Messung trifft sie mit einem Quader,
  // der vom Bezugspunkt DEKO_PROBE.tiefe m zur Wand hin reicht; traefe sie nirgends, saehe das Raster die Halle
  // nicht (falsches Band, falscher Raum, falsche Drehung der Zone), und jedes Stueck gaelte als frei.
  const ohneWand = zonen.filter((z, i) => !hallImQuader(proben[i], F + (z.boden ?? 0) + DEKO_BAND, F + (z.boden ?? 0) + 2, wand)).map((z) => z.name), anWand = zonen.length - ohneWand.length;
  const ist = { zonen: zonen.length, stuecke: stuecke.length, mittel: stuecke.filter((m) => m.stufe === 'mittel').length, fahrzeuge: stuecke.filter((m) => m.fahrzeug).length, anWand };
  for (const [k, was] of [['zonen', 'Zonen'], ['stuecke', 'Stuecke'], ['mittel', 'Stuecke auf der mittleren Stufe'], ['fahrzeuge', 'Fahrzeuge'], ['anWand', `Zonen, hinter deren Bezugspunkt die Messung die Wand der Halle trifft (von ${zonen.length}${ohneWand.length ? `, nicht bei ${ohneWand.join(', ')}` : ''}; traefe sie nirgends, saehe sie die Halle nicht, und jedes Stueck gaelte als frei; liegt der Bezugspunkt einer neuen Zone frei im Raum, die Klinke per Commit mit Ursache anpassen)`]]) {
    if (!(ist[k] >= K[k])) fail(`${tag}: ${ist[k]} ${was}, Klinke ${K[k] ?? 'fehlt'}`);
  }
  const tris = Math.round(stuecke.reduce((s, m) => s + m.tris, 0)), trisMittel = Math.round(stuecke.filter((m) => m.stufe === 'mittel').reduce((s, m) => s + m.tris, 0));
  const schwer = () => [...new Map(stuecke.map((m) => [m.node, m.tris])).entries()].sort((p, q) => q[1] - p[1]).slice(0, 3).map(([n, t]) => `${n.replace(/^prop_/, '')} ${Math.round(t)}`).join(', ');
  if (!(tris <= G.tris)) fail(`${tag}: ${tris} Dreiecke Deko, Obergrenze ${G.tris} — die Halle wird schwerer (die schwersten Stuecke: ${schwer()})`);
  if (!(trisMittel <= G.trisMittel)) fail(`${tag}: ${trisMittel} Dreiecke Deko auf der mittleren Stufe, Obergrenze ${G.trisMittel} — Zonen auf die hohe Stufe legen oder leichtere Stuecke nehmen (die schwersten: ${schwer()})`);
  dekoZeilen.push(`    ${id}: ${ist.zonen} Zonen (Klinke ${K.zonen}), ${ist.stuecke} Stuecke (Klinke ${K.stuecke}), davon ${ist.mittel} auf der mittleren Stufe (Klinke ${K.mittel}); ${tris} Dreiecke (Obergrenze ${G.tris}), ${trisMittel} auf der mittleren Stufe (Obergrenze ${G.trisMittel}); ${L.zahlen ? `Lage: ${JSON.stringify(L.zahlen)}; ` : ''}${ist.fahrzeuge} Fahrzeuge mit ${DEKO_SPUR.laenge} m freier Fahrspur (Klinke ${K.fahrzeuge}); gegen ${wand.tris.length / 9} von ${hallTris} Dreiecken der Halle am Ort der Deko gemessen (ohne ${beweglich.size} fahrende Teile des Aufzugs), ${inHalle.length} Stuecke darin; ${stuecke.length - auf} am Boden, ${bodenTrifft} von ${bodenVon} Messpunkten treffen Boden (${boden.tris.length / 9} Bodenflaechen), ${auf} auf einem anderen Stueck; Gegenprobe: hinter ${anWand} von ${zonen.length} Bezugspunkten trifft die Messung die Wand (Klinke ${K.anWand})`);
}
for (const z of dekoZeilen) say(z);
if (!dekoZeilen.length) say(`    ${DEKO_FEST && Object.keys(DEKO_FEST).length ? 'keine Halle vollstaendig gemessen' : 'keine Halle fester Groesse traegt Arbeitsszenen, nichts zu messen'}`);

/* ---------- [6] Ankunft ---------- */
say('[6] Ankunft: je ausgelieferter Halle fester Groesse und fuer die Werkhalle ein Standbild der Ladeszene, in beiden Sprachen gleich, als WebP in dist/ mit der Version seines Inhalts');
const ankSeiten = PAGES.map((page) => {
  try { return JSON.parse(/<script type="application\/json" id="hg-stage">([\s\S]*?)<\/script>/.exec(page.html)?.[1] ?? 'null'); } catch { return null; }
});
if (JSON.stringify(ankSeiten[0]?.ankunft ?? null) !== JSON.stringify(ankSeiten[1]?.ankunft ?? null)) fail(`[6] ${PAGES[0].file} und ${PAGES[1].file} nennen verschiedene Ankunftsbilder — je nach Sprache kaeme ein anderes Bild`);
const ank = ankSeiten[0]?.ankunft ?? {};
const mitWerk = Object.values(ankSeiten[0]?.models ?? {}).some((e) => e?.[3] === 'werk');
const ankBrauchen = [...HALLEN.keys(), ...(mitWerk ? ['werk'] : [])];
let ankGut = 0, ankBytes = 0;
for (const key of ankBrauchen) {
  const url = ank[key];
  const neu = `node scripts/build-hangar-ankunft.mjs --only ${key}`;
  if (typeof url !== 'string' || !url) { fail(`[6] ${key}: kein Ankunftsbild (StageConfig ankunft) — die Ladeszene stuende vor leerem Grund; ${neu}`); continue; }
  const f = inDist(url);
  if (!existsSync(f)) { fail(`[6] ${key}: ${url} fehlt in dist/ — die Ladeszene stuende vor leerem Grund; ${neu}`); continue; }
  const buf = readFileSync(f);
  const v = /\?v=([0-9a-f]+)$/.exec(url)?.[1] ?? null;
  const sha = createHash('sha1').update(buf).digest('hex').slice(0, 8);
  if (v !== sha) { fail(`[6] ${key}: ${url} traegt die Version ${v ?? '(keine)'}, der Inhalt ${sha} — der Jahres-Cache hielte ein altes Bild`); continue; }
  if (buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WEBP') { fail(`[6] ${key}: ${url} ist kein WebP`); continue; }
  if (buf.length > ANKUNFT_MAX) { fail(`[6] ${key}: ${(buf.length / 1024).toFixed(1)} KB, Obergrenze ${ANKUNFT_MAX / 1024} KB — das Bild kaeme spaet neben der Halle, auf die es wartet; BILD in build-hangar-ankunft.mjs kleiner`); continue; }
  ankGut++;
  ankBytes += buf.length;
}
const ankLose = Object.keys(ank).filter((k) => !ankBrauchen.includes(k));
if (ankGut < MIN_ANKUNFT) fail(`[6] nur ${ankGut} Ankunftsbild(er) in Ordnung, Klinke ${MIN_ANKUNFT}`);
say(`    ${ankGut} von ${ankBrauchen.length} Ankunftsbild(ern) in Ordnung (Klinke ${MIN_ANKUNFT}), zusammen ${(ankBytes / 1024).toFixed(1)} KB, das groesste hoechstens ${ANKUNFT_MAX / 1024} KB${ankBrauchen.length ? `: ${ankBrauchen.join(', ')}` : ''}`);
if (ankLose.length) say(`    WARNUNG: Ankunftsbild(er) ohne ausgelieferte Halle: ${ankLose.join(', ')} (public/hangar/ankunft/), laedt niemand`);

/* ---------- [7] Bilder ---------- */
say('[7] Bilder: jede ausgelieferte Halle fester Groesse traegt keine Bilder mehr selbst, jeder Verweis liegt in dist/hangar/tex unter seinem Inhalt, und die Seite nennt dem Ladebalken ihre Summe');
const texSeiten = ankSeiten.map((c) => c?.opts?.texBytes ?? null);
if (JSON.stringify(texSeiten[0]) !== JSON.stringify(texSeiten[1])) fail(`[7] ${PAGES[0].file} und ${PAGES[1].file} nennen dem Ladebalken verschiedene Bildsummen (opts.texBytes) — je nach Sprache liefe er anders`);
const ABLAGE_URI = /^\.\.\/tex\/([0-9a-f]{16})\.webp$/;
let ablageGut = 0, ablageBilder = 0, ablageBytes = 0;
const ablageZeilen = [];
for (const [id, { hall }] of HALLEN) {
  const pfad = String(hall.url).split('?')[0];
  const neu = `node scripts/pool-hangar-textures.mjs (verlustfrei) oder die Halle neu bauen (scripts/build-hangar-assets.mjs legt sie selbst ab, HALL_ABLAGE in scripts/lib/glb-texpool.mjs)`;
  const buf = readFileSync(inDist(hall.url));
  let json = null;
  try { json = buf.readUInt32LE(16) === 0x4e4f534a ? JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12))) : null; } catch { /* unten */ }
  if (!json) { fail(`[7] ${id}: ${pfad} hat keinen lesbaren JSON-Teil`); continue; }
  const imgs = json.images ?? [];
  const drin = imgs.filter((i) => i.bufferView !== undefined);
  const fremd = imgs.filter((i) => i.bufferView === undefined && !ABLAGE_URI.test(i.uri ?? ''));
  const fehlt = [], falsch = [];
  let summe = 0;
  for (const i of imgs) {
    const m = ABLAGE_URI.exec(i.uri ?? '');
    if (!m) continue;
    const f = join(DIST, 'hangar/tex', `${m[1]}.webp`);
    if (!existsSync(f)) { fehlt.push(m[1]); continue; }
    const b = readFileSync(f);
    if (createHash('sha256').update(b).digest('hex').slice(0, 16) !== m[1]) { falsch.push(m[1]); continue; }
    summe += b.length;
  }
  if (!imgs.length) { fail(`[7] ${id}: ${pfad} nennt gar keine Bilder — die Halle stuende ohne Karten, oder die Pruefung liefe leer`); continue; }
  if (drin.length) { fail(`[7] ${id}: ${drin.length} von ${imgs.length} Bildern noch im GLB — am PC kaemen sie bei jedem Erstbesuch mit und blieben ungenutzt (der Viewer laedt die Zwillinge); ${neu}`); continue; }
  if (fremd.length) { fail(`[7] ${id}: ${fremd.length} Bild(er) mit einem Verweis ausserhalb der Ablage (${String(fremd[0].uri).slice(0, 60)}), erwartet ../tex/<inhalt>.webp`); continue; }
  if (fehlt.length) { fail(`[7] ${id}: ${fehlt.length} Bild(er) fehlen in dist/hangar/tex (${fehlt.slice(0, 3).join(', ')}${fehlt.length > 3 ? ', …' : ''}) — das Material bliebe ohne diese Karte, wo es keinen Zwilling gibt (Ablage nicht mit eingecheckt?)`); continue; }
  if (falsch.length) { fail(`[7] ${id}: ${falsch.length} Bild(er) der Ablage tragen nicht den Namen ihres Inhalts (${falsch.slice(0, 3).join(', ')}) — ihr Zwilling gehoert zu einem anderen Bild`); continue; }
  const nennt = texSeiten[0]?.[pfad];
  if (nennt !== summe) { fail(`[7] ${id}: die Seite nennt dem Ladebalken ${nennt ?? 'keine'} Bytes fuer die Bilder von ${pfad}, sie haben ${summe} — der Teil Halle des Balkens stuende ${nennt == null ? 'voll, solange die Bilder noch laden' : 'falsch'} (HangarApp.astro texBytes, Manifest hall.${id}.pool)`); continue; }
  ablageGut++; ablageBilder += imgs.length; ablageBytes += summe;
  ablageZeilen.push(`${id} ${imgs.length} Bilder ${(summe / 1048576).toFixed(1)} MB`);
}
if (ablageGut < MIN_ABLAGE) fail(`[7] nur ${ablageGut} Halle(n) fester Groesse mit allen Bildern in der Ablage, Klinke ${MIN_ABLAGE}`);
say(`    ${ablageGut} von ${HALLEN.size} Halle(n) mit allen Bildern in der Ablage (Klinke ${MIN_ABLAGE}), ${ablageBilder} Verweise, ${(ablageBytes / 1048576).toFixed(1)} MB, die am PC nicht mehr im GLB mitkommen${ablageZeilen.length ? `: ${ablageZeilen.join(', ')}` : ''}`);

/* ---------- [8] Stücke ---------- */
say('[8] Stuecke: in den geteilten Hallen keines ab der Grenze des Entpackers, jedes Teil auf dem Raster seines ganzen Stuecks');
const grenze = viewer?.ENTPACKER?.gross;
if (HALLEN.size && !(grenze > 0)) fail(`[8] der ausgelieferte Viewer nennt die Grenze seines Entpackers nicht mehr (ENTPACKER.gross) — ob ein Stueck einen Worker allein haelt, laesst sich nicht pruefen`);
let stueckeGelesen = 0, teileGut = 0, familien = 0, groesstes = 0;
const ungeteilt = [], geteiltZeilen = [], unterGrenze = [];
for (const gid of GETEILT) if (!HALLEN.has(gid)) fail(`[8] ${gid} steht unter GETEILT, wird aber nicht als Halle fester Groesse ausgeliefert — der Eintrag hat seinen Anlass verloren`);
for (const [id, { hall }] of HALLEN) {
  const buf = readFileSync(inDist(hall.url));
  let json = null;
  try { json = buf.readUInt32LE(16) === 0x4e4f534a ? JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12))) : null; } catch { /* unten */ }
  if (!json) { fail(`[8] ${id}: ${hall.url} hat keinen lesbaren JSON-Teil`); continue; }
  const st = [];
  (json.meshes ?? []).forEach((m, mi) => m.primitives.forEach((pr, pi) => {
    const d = pr.extensions?.KHR_draco_mesh_compression;
    if (d) st.push({ mi, pi, bytes: json.bufferViews[d.bufferView]?.byteLength ?? 0 });
  }));
  stueckeGelesen += st.length;
  if (!st.length) { fail(`[8] ${id}: kein Stueck mit Draco im Modell — die Pruefung liefe leer`); continue; }
  const ueber = grenze > 0 ? st.filter((x) => x.bytes >= grenze) : [];
  const mb = (b) => (b / 1048576).toFixed(2);  // MiB, wie die Grenze
  if (GETEILT.includes(id)) {
    groesstes = Math.max(groesstes, ...st.map((x) => x.bytes));
    if (!ueber.length) unterGrenze.push(id);
    if (ueber.length) fail(`[8] ${id}: ${ueber.length} Stueck(e) ab ${grenze} Bytes (${ueber.map((x) => `Netz ${x.mi}.${x.pi} ${mb(x.bytes)} MiB`).join(', ')}) — jedes nimmt beim Laden einen Worker des Entpackers aus dem Pool, haelt dessen Speicher und laeuft auf einem Kern allein; die Halle mit scripts/build-hangar-assets.mjs --kind hall --only ${id} neu bauen (teileStuecke, scripts/lib/hall-teile.mjs)`);
  } else if (ueber.length) ungeteilt.push(`${id} ${ueber.length} (${ueber.map((x) => `${mb(x.bytes)} MiB`).join(', ')})`);
  // Teile eines Stücks: gleiche Zahl, gleiches Material, gleiches Raster, jede Ecke darauf
  const doc = DOCS.get(id);
  if (!doc) continue;
  const fam = new Map();
  doc.getRoot().listMeshes().forEach((m, mi) => m.listPrimitives().forEach((pr) => {
    const x = pr.getExtras();
    if (!x?.teil) return;
    const k = `${mi}/${x.stueck}`;
    if (!fam.has(k)) fam.set(k, []);
    fam.get(k).push({ pr, x });
  }));
  let gut = 0;
  for (const [k, ps] of fam) {
    const n = ps[0].x.teil?.[1], wo = `${id} Netz ${k.split('/')[0]}, Stueck ${k.split('/')[1]}`;
    const nummern = new Set(ps.map((t) => t.x.teil?.[0]));
    if (ps.length !== n || nummern.size !== n || ps.some((t) => t.x.teil?.[1] !== n)) { fail(`[8] ${wo}: ${ps.length} Teil(e) im Modell, die Teile nennen ${[...new Set(ps.map((t) => t.x.teil?.[1]))].join('/')} — ein Teil fehlt oder steht doppelt`); continue; }
    // die Nummern laufen von 0 bis n-1 (teileStuecke zaehlt ab 0): mit Anzahl und Eindeutigkeit genau diese Reihe
    const ausser = [...nummern].filter((i) => !Number.isInteger(i) || i < 0 || i >= n);
    if (ausser.length) { fail(`[8] ${wo}: Teilnummer(n) ${ausser.join('/')} ausserhalb 0 bis ${n - 1} — die Teile eines Stuecks zaehlen ab 0`); continue; }
    const r0 = JSON.stringify(ps[0].x.raster), mat0 = ps[0].pr.getMaterial();
    if (ps.some((t) => JSON.stringify(t.x.raster) !== r0)) { fail(`[8] ${wo}: die Teile nennen verschiedene Raster — Kanten, die sie sich teilen, klafften (verify:hangar-hall [6])`); continue; }
    if (ps.some((t) => t.pr.getMaterial() !== mat0)) { fail(`[8] ${wo}: die Teile tragen verschiedene Materialien — ein Stueck ist ein Material`); continue; }
    const r = ps[0].x.raster?.POSITION;
    if (!Array.isArray(r) || r.length !== 4 || !r.every(Number.isFinite) || !(r[3] > 0)) { fail(`[8] ${wo}: kein Raster der Lage in den extras (raster.POSITION [min x, y, z, Kante])`); continue; }
    const q = r[3] / (2 ** LAGE_BITS - 1);
    let schief = 0, ecken = 0, worst = 0;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const { pr } of ps) {
      const P = pr.getAttribute('POSITION')?.getArray();
      if (!P) continue;
      for (let i = 0; i < P.length; i++) {
        const c = i % 3, v = P[i];
        if (v < lo[c]) lo[c] = v;
        if (v > hi[c]) hi[c] = v;
        const f = Math.abs((v - r[c]) / q - Math.round((v - r[c]) / q));
        if (f > worst) worst = f;
        if (f > 0.05) schief++;
      }
      ecken += P.length / 3;
    }
    if (schief) { fail(`[8] ${wo}: ${schief} von ${ecken * 3} Lagewerten liegen nicht auf dem Raster ihres Stuecks (bis ${worst.toFixed(2)} Schritte daneben, Schritt ${(q * 1000).toFixed(2)} mm) — die Teile packten auf eigene Raster, und wo sie sich eine Kante teilen, klafft sie (scripts/lib/draco-raster.mjs greift nicht)`); continue; }
    const kante = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    if (lo.some((v, c) => Math.abs(v - r[c]) > q) || Math.abs(kante - r[3]) > q) { fail(`[8] ${wo}: das Raster ist nicht der Quader des ganzen Stuecks (Raster ab ${r.slice(0, 3).map((v) => v.toFixed(3)).join(', ')}, Kante ${r[3].toFixed(3)}; die Teile zusammen ab ${lo.map((v) => v.toFixed(3)).join(', ')}, Kante ${kante.toFixed(3)}) — so packte Draco das ungeteilte Stueck nicht`); continue; }
    gut += ps.length;
    familien++;
  }
  teileGut += gut;
  if (fam.size) geteiltZeilen.push(`${id} ${fam.size} Stuecke in ${gut} Teilen`);
}
if (HALLEN.size && teileGut < MIN_TEILE) fail(`[8] nur ${teileGut} Teil(e) auf dem Raster ihres Stuecks, Klinke ${MIN_TEILE} — eine geteilte Halle kam ungeteilt zurueck, oder die Pruefung liefe leer`);
say(`    ${stueckeGelesen} Stuecke in ${HALLEN.size} Halle(n) gelesen; ${unterGrenze.length} von ${GETEILT.length} geteilten Halle(n) ohne Stueck ab ${grenze} Bytes${unterGrenze.length ? ` (${unterGrenze.join(', ')})` : ''}, ihr groesstes ${(groesstes / 1048576).toFixed(2)} MiB; ${familien} geteilte Stuecke in ${teileGut} Teilen auf dem Raster ihres Stuecks (Klinke ${MIN_TEILE})${geteiltZeilen.length ? `: ${geteiltZeilen.join(', ')}` : ''}${ungeteilt.length ? `; noch ungeteilt, Bau vor Paket P3 (kein FEHLER): ${ungeteilt.join('; ')}` : ''}`);
/* ---------- [9] Werkhalle ---------- */
say('[9] Werkhalle: die Halle der Stufe werkHalle traegt die Garage hinter ihrer Zufahrt, gemessen am ausgelieferten Modell: Schnitt in der Stirnwand, Garage und Fahrt frei von der Halle, Schild und Torlicht sichtbar und an der Wand, Pfeile auf dem Boden');
const worteM = /\/\* werk-orte \*\/([\s\S]*?)\/\* \/werk-orte \*\//.exec(viewerSrc), werkM = /\/\* werk \*\/([\s\S]*?)\/\* \/werk \*\//.exec(viewerSrc);
let ORTE = null, WERKB = null;
try { ORTE = worteM ? JSON.parse(worteM[1]) : null; } catch (e) { fail(`[9] WERK_ORTE im ausgelieferten Viewer ist kein JSON mehr (${e.message})`); }
try { WERKB = werkM ? JSON.parse(werkM[1]) : null; } catch (e) { fail(`[9] WERK im ausgelieferten Viewer ist kein JSON mehr (${e.message})`); }
const werkHallen = ankSeiten.map((c) => c?.werkHalle ?? null);
if (werkHallen[0] !== werkHallen[1]) fail(`[9] ${PAGES[0].file} nennt die Werkhalle in Stufe ${werkHallen[0] ?? '(keiner)'}, ${PAGES[1].file} in ${werkHallen[1] ?? '(keiner)'} — je nach Sprache stuenden Bodenfahrzeuge in einer anderen Halle`);
const werkHalle = werkHallen[0];
const hallenMitWerk = [...HALLEN].filter(([, H]) => H.hall.werk);
const werkZeilen = [];
let werkGut = 0;
if (werkHalle != null && !STUFEN.includes(werkHalle)) fail(`[9] werkHalle nennt die Stufe „${werkHalle}“, die es nicht gibt (${STUFEN.join(', ')})`);
if (werkHalle != null && !hallenMitWerk.some(([, H]) => H.stufe === werkHalle)) fail(`[9] die Seite schickt Bodenfahrzeuge in die Halle der Stufe ${werkHalle} (werkHalle), gibt dieser Halle aber keine Garage mit (halls.${werkHalle}.werk) — sie stuenden in der leeren Halle`);
for (const [id, H] of hallenMitWerk) if (H.stufe !== werkHalle) fail(`[9] ${id}: die Seite gibt der Halle der Stufe ${H.stufe} die Garage mit, Bodenfahrzeuge gehen aber in ${werkHalle ?? 'die Halle von Revel & York'} (werkHalle) — die Garage luede mit dieser Halle, ohne dass je ein Fahrzeug hineinkommt`);
if (hallenMitWerk.length && !worteM) fail('[9] die Seite gibt einer Halle fester Groesse die Garage mit, der ausgelieferte Viewer traegt keinen Block /* werk-orte */ … /* /werk-orte */ — umbenannt oder entfernt? Dann dieses Tor mitnehmen');
if (hallenMitWerk.length && typeof viewer?.werkOrt !== 'function') fail('[9] der ausgelieferte Viewer nennt die Lage der Werkhalle je Halle nicht mehr (werkOrt) — wo die Buehne Garage, Schild und Fahrt hinstellt, liesse sich nur raten');
// Zombie-Waechter: jeder Eintrag ausser der Halle von Revel & York (WERK.halle, verify:hangar-hall [18]) hat seine Halle mit Garage
for (const id of Object.keys(ORTE ?? {})) {
  if (id === WERKB?.halle) continue;
  if (!FEST[id]) fail(`[9] WERK_ORTE nennt ${id}, HALL_FEST kennt die Halle nicht — ein Ort ohne Halle (Zombie): Eintrag entfernen oder an den neuen Namen anpassen`);
  else if (HALLEN.has(id) && !HALLEN.get(id).hall.werk) fail(`[9] WERK_ORTE nennt ${id}, die Seite gibt der Halle aber keine Garage mit — ein Eintrag ohne Anlass (Zombie): herausnehmen, oder HangarApp.astro gibt sie wieder mit (WERK_SIZE)`);
}
// Dreieck gegen Strecke (Moeller-Trumbore), T im Raster (je 9 Zahlen). Die Enden zaehlen nicht (t = 0 oder 1: ein
// Auge, ein Schild, ein Licht an der Wand beruehrt sie), ausser zu[0] oder zu[1]: Dort setzt die Fahrt in einer
// zweiten Strecke fort, und eine Wand genau auf diesem Punkt laege sonst fuer beide auf dem offenen Ende (bis ZU_RAND
// darueber hinaus, damit Rundung sie nicht zwischen beide fallen laesst)
const ZU_RAND = 1e-6;
const streckeTrifft = (T, o, a, b, zu = [false, false], rand = ZU_RAND) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const e1x = T[o + 3] - T[o], e1y = T[o + 4] - T[o + 1], e1z = T[o + 5] - T[o + 2], e2x = T[o + 6] - T[o], e2y = T[o + 7] - T[o + 1], e2z = T[o + 8] - T[o + 2];
  const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-12) return false;
  const inv = 1 / det, sx = a[0] - T[o], sy = a[1] - T[o + 1], sz = a[2] - T[o + 2], u = (sx * px + sy * py + sz * pz) * inv;
  if (u < 0 || u > 1) return false;
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) * inv;
  if (v < 0 || u + v > 1) return false;
  const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
  return (zu[0] ? t >= -rand : t > 0) && (zu[1] ? t <= 1 + rand : t < 1) ? t : false;
};
// Treffer, die der Shader der Halle verwirft, zaehlen nicht (verworfen(p): Schnitt des Durchgangs, Innenraum der Garage)
// zuGesehen zaehlt die geschlossenen Enden, die treffer() bekommt: Die Fahrt misst daran, dass sie zu wirklich weitergibt
let zuGesehen = 0;
const treffer = (R, a, b, verworfen = () => false, zu = [false, false]) => {
  let n = 0;
  zuGesehen += !!zu[0] + !!zu[1];
  for (const id of R.nahe(Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[2], b[2]))) {
    const t = streckeTrifft(R.tris, id * 9, a, b, zu);
    if (t !== false && !verworfen([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])) n++;
  }
  return n;
};
// Selbstprobe der Fahrt (Review von #498): eine einzelne Wandflaeche genau auf dem Punkt, an dem zwei Strecken einander
// fortsetzen. genau: eine Wand quer zur Fahrt, t kommt als 1 und 0 heraus; mit zu trifft die Fahrt sie in beiden
// Strecken, mit offenen Enden in keiner. rund: eine schraege Wand durch den Punkt (0,3; 0; 0), die Strecken schraeg
// dazu; die Rundung legt t auf 1 + 2,2e-16 und -9,3e-18, beide Strecken verfehlten sie ohne den Spielraum ZU_RAND
const zuProbe = (() => {
  const zaehle = (T, a, m, b) => {
    const P = hallenRaster({ zelle: 1, bereich: [-2, -2, 2, 2], band: [-2, 2] });
    P.dazu(...T);
    return { zu: treffer(P, a, m, undefined, [false, true]) + treffer(P, m, b, undefined, [true, false]), offen: treffer(P, a, m) + treffer(P, m, b) };
  };
  const genau = zaehle([[0, -1, -1], [0, 1, -1], [0, 0, 1]], [-1, 0, 0], [0, 0, 0], [1, 0, 0]);
  // Die Zahlen stehen absichtlich als Summen (0.3 - 0.2 statt 0.1): Erst ihre Rundung legt t hinter beide Enden.
  // Ausgeschrieben laege t2 bei +6,5e-18, und die Probe meldete, sie pruefe den Spielraum nicht mehr
  const kipp = [[0.3 - 0.2, -1, -1 - 0.7], [0.3 + 0.2, 1, -1 + 0.7], [0.3, 0, 1]], ka = [-1, 0.5, 0], km = [0.3, 0, 0], kb = [1.7, -0.5, 0.2];
  const rund = zaehle(kipp, ka, km, kb);
  // t des schraegen Falls ohne Grenze an den Enden: liegt es nicht hinter beiden Enden, prueft der Fall den Spielraum
  // nicht mehr; trifft er die Flaeche nicht bei km (t weiter als 1e-9 von 1 und 0), ist die Probe selbst verstellt
  const T = kipp.flat(), t1 = streckeTrifft(T, 0, ka, km, [true, true], Infinity), t2 = streckeTrifft(T, 0, km, kb, [true, true], Infinity);
  return { zu: genau.zu, offen: genau.offen, rund: rund.zu, t: [t1, t2], liegt: t1 !== false && t2 !== false && Math.abs(t1 - 1) < 1e-9 && Math.abs(t2) < 1e-9, kippt: t1 > 1 && t2 < 0 };
})();
// Die Bühne verwirft Flächen der Halle im Innenraum der Garage (hgWerkG im Shader der Halle): sonst stünde, was
// die Halle hinter ihre Außenhaut ragen lässt, in der Werkhalle
// Die Raender des Quaders liest das Tor aus der Zuweisung in werkBauen (vor dem Tor, seitlich, ueber der Decke): Aendert
// sie jemand, misst verworfen() unten mit den neuen Werten, statt mit eigenen Zahlen gruen zu bleiben
const werkGSet = /^[ \t]*if \(wkOrt\.zufahrt && Array\.isArray\(gz\) && gz\.length === 2 && Number\.isFinite\(top\)\) hallWerkG\.value\.set\(GC\.x \+ wkBase\.x - ([\d.]+), wkBase\.z \+ \(\(gz\[0\] \+ gz\[1\]\) \/ 2\) \* gs, \(\(gz\[1\] - gz\[0\]\) \/ 2\) \* gs \+ ([\d.]+), wkBase\.y \+ \(top - \(D\.floorY \?\? 0\)\) \* gs \+ ([\d.]+)\)/m.exec(viewerSrc);
const werkGRand = werkGSet ? { vor: +werkGSet[1], seite: +werkGSet[2], oben: +werkGSet[3] } : null;
// Der Quader des Shaders muss den gezaehlten Innenraum (0,3 m innen) ganz decken: x bis hoechstens 0,3 m vor dem Tor,
// seitlich und oben hoechstens 0,3 m enger. Sonst stuenden gezaehlte Dreiecke ausserhalb dessen, was er verwirft
const werkGDeckt = !!werkGRand && werkGRand.vor <= 0.3 && werkGRand.seite >= -0.3 && werkGRand.oben >= -0.3;
// Beides verwirft hgCutOut nur, wenn die Materialien der Halle es rufen: userData.cut beim Laden, daraus hgCutOn in
// hallShader, und der Aufruf im Fragment-Shader. Fehlt eines, stuende die Wand im Durchgang und die Halle in der Garage.
// Die Stuecke liest das Tor zeilenweise aus dem Text (CRLF wie LF: dist/ ist eine Kopie der Quelle, unter Windows mit
// CRLF), jedes am Anfang seiner Zeile: Auskommentiert mit // (dist/ traegt die Kommentare mit) zaehlt es nicht, in
// hgCutOut auch nicht in /* */ oder hinter #if. Bekannte Luecke: ein Block /* */ im JavaScript (der Viewer traegt /*
// auch in Zeichenketten, das Zaehlen waere unsicher). Im Befund nennt es nur, was fehlt
const abschnitt = (anfang, ende) => { const m = anfang.exec(viewerSrc); if (!m) return ''; ende.lastIndex = m.index; const e = ende.exec(viewerSrc); return e ? viewerSrc.slice(m.index, e.index) : ''; };
const hallShaderSrc = abschnitt(/^[ \t]*const hallShader = \(m\) => \(sh\) => \{/m, /\r?\n  \};\r?\n/g);
// Kommentare in hgCutOut (Block und Zeile) werden Leerzeichen, die Zeilen bleiben, wo sie sind
const cutSrc = abschnitt(/^void hgCutOut\( vec3 p \) \{/m, /\r?\n\}/g).replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g, (k) => k.replace(/[^\r\n]/g, ' '));
const cutKopf = /^void hgCutOut\( vec3 p \) \{\s*if \( hgCutOn < 0\.5 \) return;/.exec(cutSrc);
// eine Zeile in hgCutOut, die erste am Anfang ihrer Zeile (eine auskommentierte Kopie davor zaehlt nicht), ohne return
// und ohne offenes #if davor nach der Abfrage von hgCutOn (sonst erreichte der Shader sie nicht immer)
const inCut = (re) => {
  if (!cutKopf) return null;
  for (const m of cutSrc.matchAll(new RegExp(re.source, 'g'))) {
    if (!/(^|\n)[ \t]*$/.test(cutSrc.slice(0, m.index))) continue;
    const vor = cutSrc.slice(cutKopf[0].length, m.index), offen = (vor.match(/^[ \t]*#\s*if/gm) ?? []).length - (vor.match(/^[ \t]*#\s*endif/gm) ?? []).length;
    return /\breturn\b/.test(vor) || offen > 0 ? null : m;
  }
  return null;
};
const cutFehlt = [
  [!!cutSrc, 'hgCutOut steht nicht mehr als void hgCutOut( vec3 p ) { … } im Viewer'],
  [!cutSrc || !!cutKopf, 'hgCutOut beginnt nicht mehr mit der Abfrage von hgCutOn (void hgCutOut( vec3 p ) { if ( hgCutOn < 0.5 ) return;)'],
  [/^[ \t]*m\.userData\.cut = true;\s*m\.userData\.grow = !!gs;\s*m\.onBeforeCompile = hallShader\(m\);/m.test(viewerSrc), 'die Materialien der Halle setzen userData.cut nicht mehr vor onBeforeCompile = hallShader(m)'],
  [!!hallShaderSrc, 'hallShader steht nicht mehr als const hallShader = (m) => (sh) => { … } im Viewer'],
  [!hallShaderSrc || /^[ \t]*sh\.uniforms\.hgCut = hallCut; sh\.uniforms\.hgDoor = hallDoor; sh\.uniforms\.hgDoorB = hallDoorB; sh\.uniforms\.hgWerkG = hallWerkG;\s*sh\.uniforms\.hgCutOn = \{ value: m\.userData\.cut \? 1 : 0 \};/m.test(hallShaderSrc), 'hallShader gibt hgDoor, hgDoorB, hgWerkG und hgCutOn (aus userData.cut) nicht mehr weiter'],
  [!hallShaderSrc || /^[ \t]*\.replace\('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\\n\\thgCutOut\( vHgP \);'\)/m.test(hallShaderSrc), 'hallShader ruft hgCutOut( vHgP ) im Fragment-Shader nicht mehr'],
].filter(([ok]) => !ok).map(([, was]) => was).join('; ');
const cutVerdrahtet = !cutFehlt;
const garageZeile = inCut(/if \( hgWerkG\.z > 0\.0 && p\.x < hgWerkG\.x && abs\( p\.z - hgWerkG\.y \) < hgWerkG\.z && p\.y < hgWerkG\.w \) discard;/);
const garageVerworfen = cutVerdrahtet && werkGDeckt && !!garageZeile;
const garageFehlt = [!werkGRand && 'die Zuweisung von hallWerkG in werkBauen fehlt oder hat eine andere Form', werkGRand && !werkGDeckt && `sein Quader deckt den Innenraum nicht, Raender in werkBauen vor ${werkGRand.vor}, seitlich ${werkGRand.seite}, oben ${werkGRand.oben} m, erlaubt hoechstens 0.3 vor dem Tor und mindestens -0.3`, cutFehlt, cutKopf && !garageZeile && 'die Zeile mit hgWerkG fehlt in hgCutOut oder steht hinter einem return oder #if'].filter(Boolean).join('; ');
// Der Durchgang: die Zeile in hgCutOut (die Scheibe vor und hinter der Wand liest das Tor aus ihr) und die Zuweisung
// in werkBauen. Nur wenn beides steht, zaehlen Treffer in der Scheibe nicht; sonst fuehre die Kamera durch die Wand
const tuerGlsl = inCut(/if \( hgDoor\.w > 0\.0 && p\.x > hgDoor\.x - ([\d.]+) && p\.x < hgDoor\.x \+ ([\d.]+) && abs\( p\.z - hgDoorB\.x \) < hgDoor\.y && p\.y > hgDoorB\.y && p\.y < hgDoor\.z \) discard;/);
const tuerSet = /^[ \t]*hallDoor\.value\.set\(T\.x \+ wkBase\.x, T\.b \/ 2, T\.h \+ wkBase\.y, 1\);\s*hallDoorB\.value\.set\(wkBase\.z, T\.unten \+ wkBase\.y\);/m.test(viewerSrc);
const tuerRand = tuerGlsl ? { vor: +tuerGlsl[1], hinter: +tuerGlsl[2] } : { vor: 0.6, hinter: 0.12 };
const tuerVerworfen = cutVerdrahtet && !!tuerGlsl && tuerSet;
const tuerFehlt = [cutFehlt, cutKopf && !tuerGlsl && 'die Zeile mit hgDoor fehlt in hgCutOut oder steht hinter einem return oder #if', !tuerSet && 'die Zuweisung von hallDoor und hallDoorB in werkBauen fehlt oder hat eine andere Form'].filter(Boolean).join('; ');
// Verwirft der Shader den Durchgang nicht, treffen auch Strahlen durch ihn die Wand. Den Hinweis tragen nur Befunde,
// die ohne die Treffer im Durchgang weniger Treffer haetten
const FOLGE = ' (Folge davon, dass der Shader den Durchgang nicht verwirft: erst diesen Befund beheben)';
const quader = (x0, x1, z0, z1) => ({ c: [(x0 + x1) / 2, (z0 + z1) / 2], a: 0, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 });
for (const [id, H] of hallenMitWerk) {
  const tag = `[9] ${id}`, hall = H.hall, K = KLINKE_WERK_FEST[id];
  const O = typeof viewer?.werkOrt === 'function' ? viewer.werkOrt(id) : null;
  if (!O) { fail(`${tag}: die Seite gibt der Halle die Garage mit, der Viewer kennt keinen Ort dafuer (WERK_ORTE, werkOrt) — die Buehne baute keine Werkhalle, Bodenfahrzeuge stuenden in der leeren Halle`); continue; }
  if (!K) { fail(`${tag}: die Halle traegt die Werkhalle, hat aber keine Klinke (KLINKE_WERK_FEST) — schnitte der Durchgang wieder ins Leere, bliebe das Tor gruen`); continue; }
  const fin = (...v) => v.every(Number.isFinite), paar = (q) => Array.isArray(q) && q.length === 2 && fin(...q) && q[0] < q[1];
  const T = O.tuer, B = O.bahn, Z = O.zufahrt, V = O.versatz, GA = WERKB?.garage;
  const form = Array.isArray(V) && V.length === 3 && fin(...V) && T && fin(T.x, T.b, T.h, T.tief, T.vor, T.unten) && B && fin(B.vor, B.nische, B.y, B.aus) && (B.mund === undefined || fin(B.mund)) && Array.isArray(B.zurueck) && B.zurueck.length === 2 && fin(...B.zurueck)
    && Z && fin(Z.x) && paar(Z.z) && paar(Z.y) && (!Z.schild || fin(Z.schild.x, Z.schild.y, Z.schild.z, Z.schild.b)) && (!Z.pfeile || (Array.isArray(Z.pfeile) && Z.pfeile.every((p) => Array.isArray(p) && p.length === 5 && fin(...p))))
    && (!Z.torlicht || (fin(Z.torlicht.x) && Array.isArray(Z.torlicht.z) && Z.torlicht.z.length === 2 && fin(...Z.torlicht.z) && paar(Z.torlicht.y)));
  if (!form) { fail(`${tag}: WERK_ORTE.${id} braucht versatz [x, y, z], tuer {x, b, h, tief, unten}, bahn {vor, mund?, nische, y, aus, zurueck [x, y]} und zufahrt {x, z [von, bis], y [von, bis], schild? {x, y, z, b}, pfeile? [[x, y, z, Laenge, Breite]], torlicht? {x, z [zwei], y [von, bis]}}: Block im Viewer nachziehen`); continue; }
  const worte = ankSeiten.map((c) => c?.halls?.[H.stufe]?.werk?.schild ?? null);
  if (Z.schild && !worte.every((w) => typeof w?.wort === 'string' && w.wort.trim())) { fail(`${tag}: ${PAGES.filter((_, i) => !worte[i]?.wort?.trim()).map((p) => p.file).join(' und ')} nennt keine Worte fuer das Schild ueber der Zufahrt (halls.${H.stufe}.werk.schild.wort) — die Buehne stellte kein Schild, ueber dem Tunnel stuende weiter das des Spiels`); continue; }
  if (T.x - T.tief - GA?.x > 0.01 || T.x - T.tief - GA?.x < -0.01) { fail(`${tag}: der Durchgang endet bei x ${(T.x - T.tief).toFixed(2)}, die Torebene der Garage steht bei x ${GA?.x} (beides vor dem Versatz): Dazwischen klafft ein Spalt oder die Garage steckt im Rahmen. tuer.tief nachziehen`); continue; }
  if (!GA || !fin(GA.x) || hall.werk.id !== GA.id) { fail(`${tag}: die Seite gibt die Garage ${hall.werk.id} mit, WERK.garage nennt ${GA?.id ?? 'keine'} — die Buehne baute die Werkhalle nicht (HangarApp.astro, Manifest werkhalle)`); continue; }
  let GD = null;
  try { GD = JSON.parse(readFileSync(inDist(hall.werk.json), 'utf8')); } catch (e) { fail(`${tag}: die Masse der Garage (${String(hall.werk.json).split('?')[0]}) fehlen in dist/ oder sind kein JSON (${e.message})`); continue; }
  if (!(paar(GD?.interior?.x) && paar(GD?.interior?.z) && fin(GD?.ceiling?.max))) { fail(`${tag}: ${String(hall.werk.json).split('?')[0]} nennt Innenraum (interior x, z) und Decke (ceiling.max) der Garage nicht`); continue; }
  const doc = DOCS.get(id), Og = typeof viewer?.hallOrigin === 'function' ? viewer.hallOrigin(hall) : null;
  if (!doc || !Og) { fail(`${tag}: ohne ${doc ? 'den Ursprung der Halle (hallOrigin)' : 'das Modell der Halle ([2])'} laesst sich die Zufahrt nicht am Modell messen`); continue; }
  // Alles in Hallenmetern wie in der Buehne: Modell minus hallOrigin, die Werkhalle um versatz gerueckt
  const [vx, vy, vz] = V, sG = GA.s ?? 1, tx = T.x + vx, gx1 = GA.x + vx, gx0 = gx1 - GD.interior.z[1] * sG;
  const gz = GD.interior.x.map((v) => v * sG + vz), gTop = vy + (GD.ceiling.max - (GD.floorY ?? 0)) * sG;
  const S = Z.schild, sH = S ? (S.b * 480) / 1700 : 0;
  const yHoch = Math.max(gTop, S ? S.y + sH / 2 : 0, Z.y[1]) + 1.5;
  const bereich = [gx0 - 1, Math.min(Z.z[0], gz[0]) - 3, Z.x + 16, Math.max(Z.z[1], gz[1]) + 3];
  const R = hallenRaster({ zelle: 1, bereich, band: [vy - 1, yHoch] });
  const boden = hallenRaster({ zelle: 1, bereich, band: [vy - 0.3, 0.3] });
  const lauf = (node) => {
    const mesh = node.getMesh();
    if (mesh) {
      const m = node.getWorldMatrix();
      for (const prim of mesh.listPrimitives()) {
        const Pa = prim.getAttribute('POSITION')?.getArray(), I = prim.getIndices()?.getArray();
        if (!Pa) continue;
        const cnt = I ? I.length : Pa.length / 3;
        const at = (i) => { const x = Pa[i * 3], y = Pa[i * 3 + 1], z = Pa[i * 3 + 2]; return [m[0] * x + m[4] * y + m[8] * z + m[12] - Og[0], m[1] * x + m[5] * y + m[9] * z + m[13] - Og[1], m[2] * x + m[6] * y + m[10] * z + m[14] - Og[2]]; };
        for (let i = 0; i + 2 < cnt; i += 3) {
          const a = at(I ? I[i] : i), b = at(I ? I[i + 1] : i + 1), c = at(I ? I[i + 2] : i + 2);
          R.dazu(a, b, c);
          const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
          const ny = uz * wx - ux * wz, len = Math.hypot(uy * wz - uz * wy, ny, ux * wy - uy * wx);
          if (len > 1e-10 && ny / len >= 0.7) boden.dazu(a, b, c);
        }
      }
    }
    for (const k of node.listChildren()) lauf(k);
  };
  for (const sz of doc.getRoot().listScenes()) for (const k of sz.listChildren()) lauf(k);
  const ist = { schnitt: 0, garage: 0, fahrt: 0, geprueft: 0, strecken: 0, zu: 0, schild: 0, torlicht: 0, pfeile: 0 }, bruch = [];
  // Schnitt: so viele Dreiecke der Stirnwand liegen in der Scheibe, die der Shader verwirft (hgDoor, hgDoorB);
  // fast keine hiesse, der Durchgang laege neben der Wand und die Garage stuende unsichtbar dahinter
  ist.schnitt = hallImQuader(quader(tx - tuerRand.vor, tx + tuerRand.hinter, vz - T.b / 2, vz + T.b / 2), vy + T.unten, vy + T.h, R, 0);
  if (!tuerVerworfen) bruch.push(`der Shader der Halle verwirft den Durchgang nicht (${tuerFehlt}) — die Stirnwand stuende im Tor, die Kamera fuehre durch sie hindurch`);
  // Garage: kein Dreieck der Halle in ihrem Innenraum (ab 0,3 m hinter der Torebene, 0,3 m von Waenden, Boden und Decke)
  ist.garage = hallImQuader(quader(gx0 + 0.3, gx1 - 0.3, gz[0] + 0.3, gz[1] - 0.3), vy + 0.3, gTop - 0.3, R, 0);
  if (ist.garage && !garageVerworfen) bruch.push(`${ist.garage} Dreiecke der Halle stehen im Innenraum der Garage (x ${gx0.toFixed(1)}..${gx1.toFixed(1)}, z ${gz.map((v) => v.toFixed(1)).join('..')}, bis ${gTop.toFixed(1)} m), und der Shader der Halle verwirft sie nicht mehr (hgWerkG: ${garageFehlt}) — man saehe sie in der Werkhalle`);
  const imTuer = (p) => p[0] > tx - tuerRand.vor && p[0] < tx + tuerRand.hinter && Math.abs(p[2] - vz) < T.b / 2 && p[1] > vy + T.unten && p[1] < vy + T.h;
  const folgeArt = new Set(), folgeVon = (art, a, b, n, zu) => { if (tuerVerworfen || treffer(R, a, b, (p) => imTuer(p) || verworfen(p), zu) >= n) return ''; folgeArt.add(art); return FOLGE; };
  const verworfen = (p) => (tuerVerworfen && imTuer(p)) || (garageVerworfen && p[0] < gx1 - werkGRand.vor && Math.abs(p[2] - (gz[0] + gz[1]) / 2) < (gz[1] - gz[0]) / 2 + werkGRand.seite && p[1] < gTop + werkGRand.oben);
  // Fahrt auf der Achse wie werkPath: vor der Muendung knapp ueber Tuerhoehe, durch den Tunnel, durch den Durchgang; hinaus von bahn.zurueck.
  // Je Strecke ein Buendel aus fuenf Strahlen (Mitte und je 0,5 m seitlich und hoch): frei von der Halle. zu nennt die
  // Enden, an denen die Fahrt in der naechsten Strecke weitergeht (Muendung, Nische): Dort zaehlt auch ein Treffer genau
  // auf dem Punkt. Offen bleiben nur Anfang und Ende der ganzen Fahrt (vor der Muendung, hinter dem Durchgang, bahn.zurueck)
  // (ein Ende ist geteilt, wenn eine andere Strecke einen Punkt mit denselben Koordinaten nennt: so traegt ein neuer
  // Wegpunkt seine Enden selbst richtig, auch als zweimal geschriebene Zahlen. Die Kamera faehrt durch jeden Wegpunkt,
  // ein Treffer dort ist also immer echt. Wie viele Enden so zaehlen, nennt die Zeile, mit Klinke zu)
  const yd = Math.min(B.y, vy + T.h * 0.55), nP = [tx + B.nische, yd, vz], durch = [tx - 1.5, yd, vz], mP = [(B.mund ?? B.vor) + vx, yd + 0.6, vz];
  const wege = [[[B.vor + vx, yd + 2, vz], mP], [mP, nP], [nP, durch], [[B.zurueck[0] + vx, B.zurueck[1], vz], nP]];
  const gleich = (p, q) => p[0] === q[0] && p[1] === q[1] && p[2] === q[2];
  const geteilt = (p, i) => wege.some((w, j) => j !== i && (gleich(w[0], p) || gleich(w[1], p)));
  for (const [i, [a, b]] of wege.entries()) for (const [dy, dz] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
    const zu = [geteilt(a, i), geteilt(b, i)];
    ist.geprueft++;
    const vorher = zuGesehen;
    const a2 = [a[0], a[1] + dy, a[2] + dz], b2 = [b[0], b[1] + dy, b[2] + dz], n = treffer(R, a2, b2, verworfen, zu);
    if (!dy && !dz) ist.zu += zuGesehen - vorher;
    if (!n) ist.strecken++;
    else { ist.fahrt += n; bruch.push(`die Fahrt von x ${a[0].toFixed(1)} (y ${(a[1] + dy).toFixed(2)}, z ${(a[2] + dz).toFixed(2)}) nach x ${b[0].toFixed(1)} trifft ${n} Dreiecke der Halle — die Kamera fuehre durch die Wand; bahn in WERK_ORTE nachziehen${folgeVon('strecken', a2, b2, n, zu)}`); }
  }
  // Schild: von der Halle aus frei zu sehen (Mitte und Ecken, 12 m davor, 3 m tiefer), dahinter auf 0,6 m die Wand
  if (S) {
    const vorn = [S.x + 12, S.y - 3, S.z], punkte = [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [S.x + 0.03, S.y + (v * sH) / 2 * 0.9, S.z + (u * S.b) / 2 * 0.9]);
    const zuP = punkte.filter((p) => treffer(R, vorn, p, verworfen)), zu = zuP.length, wand = treffer(R, [S.x + 0.02, S.y, S.z], [S.x - 0.6, S.y, S.z], verworfen);
    const fo = zuP.map((p) => folgeVon('schild', vorn, p, treffer(R, vorn, p, verworfen))).find(Boolean) ?? '';
    if (zu) bruch.push(`das Schild ist an ${zu} von 5 Punkten von der Halle aus verdeckt — Teile der Halle stehen davor; schild in WERK_ORTE nachziehen${fo}`);
    if (!wand) bruch.push(`hinter dem Schild (x ${S.x}) liegt auf 0,6 m keine Wand — es schwebte; schild.x nachziehen`);
    if (!zu && wand) ist.schild = 1;
  }
  // Torlicht: jede Leiste aus dem Tunnel frei zu sehen, und sie sitzt am Rahmen, den die Buehne um den Schnitt
  // baut (werkBauen: von der Torebene der Garage bis tuer.vor vor die Wand, innen bei ± tuer.b / 2)
  if (Z.torlicht) {
    const L = Z.torlicht, ym = (L.y[0] + L.y[1]) / 2, auge = [Z.x - 4, yd, vz];
    for (const z of L.z) {
      const seite = Math.sign(z - vz) || 1, p = [L.x + 0.08, ym, z - seite * 0.08];
      const zu = treffer(R, auge, p, verworfen), amRahmen = Math.abs(Math.abs(z - vz) - T.b / 2) <= 0.15 && L.x >= gx1 - 0.01 && L.x <= tx + T.vor + 0.01 && L.y[0] >= vy - 0.05 && L.y[1] <= vy + T.h + 0.05;
      if (zu) bruch.push(`die Leiste des Torlichts bei z ${z} ist aus dem Tunnel nicht zu sehen (${zu} Dreiecke davor) — steckt sie in der Wand? torlicht in WERK_ORTE nachziehen${folgeVon('torlicht', auge, p, zu)}`);
      else if (!amRahmen) bruch.push(`die Leiste des Torlichts (x ${L.x}, z ${z}, y ${L.y.join('..')}) sitzt nicht am Rahmen des Durchgangs (innen bei z ${(vz + (seite * T.b) / 2).toFixed(2)}, x ${gx1.toFixed(2)}..${(tx + T.vor).toFixed(2)}, bis ${(vy + T.h).toFixed(2)} m) — sie stuende frei oder steckte in der Wand`);
      else ist.torlicht++;
    }
  }
  // Pfeile: unter jedem liegt Boden auf seiner Hoehe (± 2 cm), unter wenigstens 90 % der Messpunkte
  for (const [x, y, z, l, b] of Z.pfeile ?? []) {
    const r = bodenUnter(quader(x - l / 2, x + l / 2, z - b / 2, z + b / 2), y - 0.006, boden, { tol: 0.02 });
    if (r.auf < 0.9 * r.von) bruch.push(`der Pfeil bei x ${x} liegt an ${r.von - r.auf} von ${r.von} Messpunkten nicht auf dem Boden (Hoehe ${y}) — er hinge in der Luft oder laege im Boden`);
    else ist.pfeile++;
  }
  for (const b of bruch) fail(`${tag}: ${b}`);
  for (const [k, was] of [['schnitt', 'Dreiecke der Stirnwand im Schnitt des Durchgangs'], ['strecken', 'freie Strecken der Fahrt'], ['zu', 'geteilte Enden der Fahrt, an denen auch ein Treffer genau auf dem Wegpunkt zaehlt (wege in [9] dieses Tors: jeden Wegpunkt einmal benennen, in beiden Strecken verwenden und zu an treffer() weitergeben)'], ['schild', 'Schild frei und an der Wand'], ['torlicht', 'Leisten des Torlichts frei und am Rahmen'], ['pfeile', 'Pfeile auf dem Boden']]) {
    if (!(ist[k] >= (K[k] ?? Infinity))) fail(`${tag}: ${ist[k]} ${was}, Klinke ${K[k] ?? 'fehlt'}${k === 'schnitt' ? ' — der Durchgang schnitte nicht in die Stirnwand, die Garage stuende unsichtbar dahinter: tuer.x und versatz in WERK_ORTE nachziehen' : folgeArt.has(k) ? FOLGE : ''}`);
  }
  if (!bruch.length) werkGut++;
  werkZeilen.push(`    ${id} (Stufe ${H.stufe}): ${ist.schnitt} Dreiecke im Schnitt (Klinke ${K.schnitt}); Garage ${GA.id} mit ${ist.garage} Dreiecken der Halle im Innenraum${ist.garage ? (garageVerworfen ? ', die der Shader verwirft' : ', NICHT verworfen') : ''}; Durchgang ${tuerVerworfen ? 'vom Shader verworfen' : 'NICHT verworfen'}; ${ist.strecken} von ${ist.geprueft} Strecken der Fahrt frei, ${ist.zu} geteilte Enden (Klinke ${K.zu}); Schild ${ist.schild ? 'frei und an der Wand' : 'NICHT in Ordnung'}; ${ist.torlicht} Leisten des Torlichts, ${ist.pfeile} Pfeile auf dem Boden; gegen ${R.tris.length / 9} Dreiecke der Halle um die Zufahrt gemessen`);
}
if (werkGut < MIN_WERK_FEST) fail(`[9] nur ${werkGut} Halle(n) fester Groesse mit Werkhalle in Ordnung, Klinke ${MIN_WERK_FEST}`);
if (zuProbe.zu !== 2) fail(`[9] Selbstprobe der Fahrt: Die Fahrt trifft eine Wandflaeche genau auf dem Punkt zwischen zwei Strecken ${zuProbe.zu}-mal (erwartet 2, einmal je Strecke) — streckeTrifft zaehlt die geteilten Enden nicht mehr nach zu, oder treffer() reicht zu nicht weiter, und eine Fahrt durch eine Wand an der Muendung oder Nische bliebe gruen`);
else if (!zuProbe.liegt) fail(`[9] Selbstprobe der Fahrt: Die schraege Wandflaeche liegt nicht mehr auf dem Punkt zwischen den Strecken (t ${zuProbe.t.map((t) => (t === false ? 'kein Treffer' : t)).join(' und ')} ohne Grenze an den Enden, erwartet knapp 1 und 0) — die Probe selbst ist verstellt: kipp, ka, km und kb in zuProbe so waehlen, dass die Flaeche durch km geht`);
else if (!zuProbe.kippt) fail(`[9] Selbstprobe der Fahrt: Im schraegen Fall liegt t nicht mehr hinter beiden Enden (${zuProbe.t.join(' und ')}, erwartet ueber 1 und unter 0) — er prueft den Spielraum ZU_RAND nicht mehr: einen Fall waehlen, den die Rundung hinter beide Enden legt`);
else if (zuProbe.rund !== 2) fail(`[9] Selbstprobe der Fahrt: Eine schraege Wandflaeche durch den Punkt zwischen zwei Strecken trifft die Fahrt ${zuProbe.rund}-mal (erwartet 2) — die Rundung legt sie knapp hinter beide Enden, und ZU_RAND (${ZU_RAND}) faengt das nicht mehr auf`);
if (zuProbe.offen) fail(`[9] Selbstprobe der Fahrt: Mit offenen Enden zaehlt streckeTrifft die Wandflaeche auf dem Endpunkt ${zuProbe.offen}-mal (erwartet 0) — Augen, Schilder und Lichter an der Wand zaehlten dann als verdeckt`);
say(`    Selbstprobe der Fahrt: Wand genau auf dem Punkt zwischen zwei Strecken ${zuProbe.zu}-mal getroffen, schraeg und gerundet ${zuProbe.rund}-mal (je 2 erwartet; t ${zuProbe.t.map((t) => (t === false ? 'kein Treffer' : t)).join(' und ')}), mit offenen Enden ${zuProbe.offen}-mal (0 erwartet)`);
for (const z of werkZeilen) say(z);
if (!werkZeilen.length) say('    keine Halle fester Groesse traegt die Werkhalle');

/* ---------- [10] Crew an den Szenen ---------- */
say('[10] Crew an den Szenen: jeder Platz frei von Halle und Deko, mit Boden, ausserhalb des Aufzugs und neben der Fahrt in die Werkhalle, mit einem Geraet am Blickpunkt; je Stufe so viele Figuren, wie CREW_ZAHL nennt');
const csm = /\/\* crew-szenen \*\/([\s\S]*?)\/\* \/crew-szenen \*\//.exec(viewerSrc);
let SZENEN = null;
try { SZENEN = csm ? JSON.parse(csm[1]) : null; } catch (e) { fail(`[10] CREW_SZENEN im ausgelieferten Viewer ist kein JSON mehr (${e.message})`); }
if (!csm) fail('[10] der ausgelieferte Viewer traegt keinen Block /* crew-szenen */ … /* /crew-szenen */ — umbenannt oder entfernt? Dann dieses Tor mitnehmen');
if (csm && SZENEN !== null && (typeof SZENEN !== 'object' || Array.isArray(SZENEN))) { fail(`[10] CREW_SZENEN ist keine Liste { Halle: [Plaetze] }, sondern ${JSON.stringify(SZENEN).slice(0, 60)}`); SZENEN = null; }
// Das ausgelieferte Crew-Modul, wie die Seite es nennt (opts.crew.module): wie viele Figuren es am Schiff und an den
// Szenen fuehrt und welche Ablaeufe an einem festen Platz laufen
const crewUrl = ankSeiten[0]?.opts?.crew?.module ?? null;
let crewMod = null, crewSrc = '';
if (!crewUrl) fail('[10] die Seite nennt kein Crew-Modul (opts.crew.module) — die Plaetze der Szenen blieben leer');
else {
  try { crewSrc = readFileSync(inDist(crewUrl), 'utf8'); crewMod = await import(pathToFileURL(inDist(crewUrl)).href); } catch (e) { fail(`[10] das Crew-Modul ${String(crewUrl).split('?')[0]} laedt nicht (${e.message})`); }
}
const C_SCHIFF = crewMod?.CREW_SCHIFF, C_SZENE = crewMod?.CREW_SZENE, ARBEIT = Array.isArray(crewMod?.SZENE_ARBEIT) ? crewMod.SZENE_ARBEIT : null;
// Teilung auf Szenen und Schiff aus dem ausgelieferten Modul selbst (crewTeilung, damit rechnen setCount und layout)
const teilen = typeof crewMod?.crewTeilung === 'function' ? crewMod.crewTeilung : null;
if (crewMod && !teilen) fail('[10] das Crew-Modul nennt nicht mehr, wie es die Figuren auf Schiff und Szenen teilt (crewTeilung) — ob jede Stufe ihre Zahl zeigt, liesse sich nur raten');
if (crewMod && !(Number.isInteger(C_SCHIFF) && C_SCHIFF > 0 && Number.isInteger(C_SZENE) && C_SZENE >= 0)) fail(`[10] das Crew-Modul nennt nicht, wie viele Figuren es am Schiff und an den Szenen fuehrt (CREW_SCHIFF ${C_SCHIFF}, CREW_SZENE ${C_SZENE})`);
// SZENE_ARBEIT sind die Schluessel von WORK (Object.keys im Modul): ein Platz, dessen arbeit darin steht, spielt einen Ablauf, den es gibt (unten je Platz)
if (crewMod && !ARBEIT?.length) fail('[10] das Crew-Modul nennt keine Ablaeufe fuer feste Plaetze (SZENE_ARBEIT)');
// setCount und layout des Moduls teilen mit crewTeilung (sonst prüfte das Tor eine Rechnung, die die Crew nicht nimmt)
if (crewMod && !(/^\s*const anSzenen = \(\) => teil\.szenen, amSchiff = \(\) => teil\.schiff;/m.test(crewSrc) && (crewSrc.match(/^\s*teil = crewTeilung\(alle, szN, szenen\.length\);/gm) ?? []).length === 2)) fail('[10] das Crew-Modul teilt die Figuren nicht mehr mit crewTeilung (teil in setCount und layout, anSzenen und amSchiff daraus) — das Tor rechnete anders, als die Crew steht');
// Figuren je Stufe: alle zusammen, davon an den Szenen
const ZAHL = viewer?.CREW_ZAHL;
const STUFEN_CREW = ['hoch', 'mittel', 'niedrig', 'telefon'];
const zahlGut = !!ZAHL && STUFEN_CREW.every((k) => Number.isInteger(ZAHL[k]?.alle) && Number.isInteger(ZAHL[k]?.szenen) && ZAHL[k].szenen >= 0 && ZAHL[k].szenen <= ZAHL[k].alle);
if (!zahlGut) fail(`[10] der ausgelieferte Viewer nennt nicht je Stufe (${STUFEN_CREW.join(', ')}) die Figuren insgesamt und an den Szenen (CREW_ZAHL { alle, szenen }) — wie viele gingen, liesse sich nur raten`);
else {
  if (Number.isInteger(C_SCHIFF)) for (const k of STUFEN_CREW) {
    if (ZAHL[k].alle > C_SCHIFF + C_SZENE) fail(`[10] CREW_ZAHL.${k} verspricht ${ZAHL[k].alle} Figuren, das Crew-Modul fuehrt nur ${C_SCHIFF + C_SZENE} (CREW_SCHIFF + CREW_SZENE)`);
    if (ZAHL[k].szenen > C_SZENE) fail(`[10] CREW_ZAHL.${k} stellt ${ZAHL[k].szenen} Figuren an die Szenen, das Crew-Modul fuehrt dort nur ${C_SZENE} (CREW_SZENE)`);
  }
  for (const [a, b] of [['hoch', 'mittel'], ['mittel', 'niedrig']]) if (ZAHL[b].alle > ZAHL[a].alle || ZAHL[b].szenen > ZAHL[a].szenen) fail(`[10] CREW_ZAHL: die Stufe ${b} zeigt mehr Figuren als ${a} (${JSON.stringify(ZAHL[b])} gegen ${JSON.stringify(ZAHL[a])}) — beim Abstieg kaemen Figuren dazu`);
}
// Grundflaeche einer stehenden Figur (halbe Kante, m), ihre Hoehe, Abstand zweier Figuren, Blick zum Geraet
const szZeilen = [];
let szHallen = 0;
for (const id of Object.keys(KLINKE_SZENEN)) if (SZENEN && !SZENEN[id]) fail(`[10] ${id}: KLINKE_SZENEN haelt Plaetze der Crew fuer diese Halle, CREW_SZENEN nennt sie nicht mehr — die Szenen stuenden wieder ohne Leute; soll das so sein, den Eintrag in KLINKE_SZENEN per Commit mit Ursache entfernen`);
for (const [id, liste] of Object.entries(SZENEN ?? {})) {
  const tag = `[10] ${id}`, K = KLINKE_SZENEN[id], H = HALLEN.get(id);
  if (!FEST[id]) { fail(`${tag}: CREW_SZENEN nennt die Halle, HALL_FEST kennt sie nicht — Plaetze ohne Halle (Zombie): den Eintrag entfernen oder an den neuen Namen anpassen`); continue; }
  if (!Array.isArray(liste) || !liste.length) { fail(`${tag}: CREW_SZENEN nennt die Halle ohne Plaetze — ein Eintrag ohne Anlass, herausnehmen`); continue; }
  if (!H) { szZeilen.push(`    ${id}: ${liste.length} Plaetze, NICHT geprueft, weil dieser Bau die Halle nicht ausliefert`); continue; }
  if (!K) { fail(`${tag}: die Halle traegt Plaetze der Crew, hat aber keine Klinke (KLINKE_SZENEN) — fielen sie wieder weg, bliebe das Tor gruen`); continue; }
  if (typeof viewer?.crewSzenen !== 'function' || typeof viewer?.szenePunkte !== 'function') { fail(`${tag}: der ausgelieferte Viewer nennt die Plaetze nicht mehr (crewSzenen, szenePunkte) — wo die Buehne die Figuren hinstellt, liesse sich nur raten`); continue; }
  if (JSON.stringify(viewer.crewSzenen(id)) !== JSON.stringify(liste)) { fail(`${tag}: die Buehne nimmt fuer diese Halle andere Plaetze als den Block CREW_SZENEN (crewSzenen) — geprueft wuerde, was nicht steht`); continue; }
  // Form: Name, Ort (Zone der Deko oder Zufahrt), Standort, Blickpunkt, Ablaeufe
  const zonen = DEKO_FEST?.[id]?.zonen ?? [], Zf = ORTE?.[id]?.zufahrt ?? null, Wo = typeof viewer?.werkOrt === 'function' ? viewer.werkOrt(id) : null;
  const paar = (q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite), namen = new Set();
  let heil = true;
  const bruch = (m) => { heil = false; fail(m); };
  if (Number.isInteger(C_SZENE) && liste.length > C_SZENE) bruch(`${tag}: ${liste.length} Plaetze, das Crew-Modul fuehrt an den Szenen nur ${C_SZENE} Figuren (CREW_SZENE) — die letzten blieben immer leer`);
  for (const s of liste) {
    const wer = `${tag} ${s?.name}`;
    if (typeof s?.name !== 'string' || !s.name || namen.has(s.name)) { bruch(`${tag}: Platz ohne oder mit doppeltem Namen (${s?.name})`); continue; }
    namen.add(s.name);
    if (!!s.zone === !!s.werk) bruch(`${wer}: nennt ${s.zone ? 'zone und werk' : 'weder zone noch werk'} — ein Platz liegt entweder in einer Zone der Deko oder an der Zufahrt`);
    else if (s.zone && !zonen.some((z) => z.name === s.zone)) bruch(`${wer}: zone „${s.zone}“ steht nicht in WORK_DEKO_FEST.${id} — der Platz bliebe immer leer`);
    else if (s.werk && (s.werk !== true || !Zf || !Wo?.tuer)) bruch(`${wer}: werk ${JSON.stringify(s.werk)} an einer Halle ${Zf ? '' : 'ohne Zufahrt (WERK_ORTE.zufahrt)'} — nur true an einer Halle mit Werkhalle`);
    if (!paar(s.at) || !paar(s.blick)) bruch(`${wer}: at und blick [x, z] noetig`);
    else if (!(Math.hypot(s.blick[0] - s.at[0], s.blick[1] - s.at[1]) >= SZ_BLICK.min && Math.hypot(s.blick[0] - s.at[0], s.blick[1] - s.at[1]) <= SZ_BLICK.max)) bruch(`${wer}: der Blickpunkt liegt ${Math.hypot(s.blick[0] - s.at[0], s.blick[1] - s.at[1]).toFixed(2)} m vom Standort, erlaubt ${SZ_BLICK.min} bis ${SZ_BLICK.max} m — die Figur saehe ins Leere oder drehte sich zufaellig`);
    if (!(Array.isArray(s.arbeit) && s.arbeit.length && s.arbeit.every((k) => typeof k === 'string'))) bruch(`${wer}: arbeit braucht wenigstens einen Ablauf`);
    else if (ARBEIT && s.arbeit.some((k) => !ARBEIT.includes(k))) bruch(`${wer}: arbeit nennt ${s.arbeit.filter((k) => !ARBEIT.includes(k)).join(', ')}, das Crew-Modul kennt nur ${ARBEIT.join(', ')} (SZENE_ARBEIT, die Ablaeufe aus WORK) — die Figur bliebe beim ersten Wechsel mit einem Fehler stehen`);
    const fremd = Object.keys(s).filter((k) => !['name', 'zone', 'werk', 'at', 'blick', 'arbeit'].includes(k));
    if (fremd.length) bruch(`${wer}: ${fremd.join(', ')} prueft dieses Tor nicht — erst das Tor erweitern, dann stellen`);
  }
  if (!heil) continue;
  // Je Stufe: Figuren insgesamt und an den Szenen, wie das ausgelieferte Crew-Modul sie teilt (crewTeilung). Welche Zonen eine Stufe
  // stellt, sagt der Viewer (dekoSteht: hohe Zonen nur auf hoch, auf niedrig und am Telefon keine Deko); die
  // Zufahrt steht immer
  const zoneVon = (s) => zonen.find((z) => z.name === s.zone);
  if (typeof viewer?.dekoSteht !== 'function') { fail(`${tag}: der ausgelieferte Viewer nennt nicht mehr, welche Zonen der Deko eine Stufe stellt (dekoSteht) — welche Plaetze je Stufe besetzt werden, liesse sich nur raten`); continue; }
  const frei = Object.fromEntries(STUFEN_CREW.map((k) => [k, liste.filter((s) => s.werk || viewer.dekoSteht(zoneVon(s), k === 'telefon' ? 'hoch' : k, k === 'telefon')).length]));
  const proStufe = [];
  if (zahlGut && teilen) for (const k of STUFEN_CREW) {
    const t = teilen(ZAHL[k].alle, ZAHL[k].szenen, frei[k]);
    proStufe.push(`${k} ${t.schiff} + ${t.szenen}`);
    // beide Zahlen: faellt ein Platz weg, schoebe crewTeilung die Figur ans Schiff, und die Summe stimmte weiter
    if (t.schiff + t.szenen !== ZAHL[k].alle || t.szenen !== ZAHL[k].szenen) fail(`${tag}: auf der Stufe ${k} verspricht CREW_ZAHL ${ZAHL[k].alle} Figuren, davon ${ZAHL[k].szenen} an den Szenen; die Halle bietet auf dieser Stufe ${frei[k]} Plaetze, so stuenden ${t.schiff} am Schiff und ${t.szenen} an den Szenen — Plaetze dazu oder CREW_ZAHL anpassen`);
  }
  // Lage im Modellraum: Zone mit der Rechnung des Viewers (szenePunkte), Zufahrt in Hallenmetern plus Ursprung der Halle
  const A = AUFZUG.get(id), doc = DOCS.get(id), Og = typeof viewer?.hallOrigin === 'function' ? viewer.hallOrigin(H.hall) : null;
  if (!(Array.isArray(A?.feld?.from) && Array.isArray(A?.feld?.to)) || !doc || !Og) { fail(`${tag}: ohne ${!doc ? 'das Modell der Halle ([2])' : !Og ? 'den Ursprung der Halle (hallOrigin)' : 'das Feld des Aufzugs'} laesst sich nicht pruefen, ob die Crew frei steht`); continue; }
  const F = H.hall.floor, plaetze = liste.map((s) => {
    const P = viewer.szenePunkte(s.zone ? zoneVon(s) : null, s), dx = s.werk ? Og[0] : 0, dz = s.werk ? Og[2] : 0;
    return { s, c: [P.at[0] + dx, P.at[1] + dz], blick: [P.blick[0] + dx, P.blick[1] + dz], bo: P.boden ?? 0, a: 0, hx: SZ_FIGUR.halb, hz: SZ_FIGUR.halb };
  });
  // Die Deko derselben Halle, wie [5] sie misst (dekoGlieder mit dem Satz der Seite)
  const DKf = H.hall.deko?.url ? inDist(H.hall.deko.url) : null, satz = DKf ? SAETZE.get(DKf) : null, stuecke = [];
  if (zonen.length && !satz) { fail(`${tag}: ohne den Satz der Hallendeko ([5]) laesst sich nicht pruefen, ob die Crew frei von der Deko steht`); continue; }
  for (const z of zonen) for (const g of viewer.dekoGlieder(z, (n) => { const e = satz?.get(n); return e ? { x: e.size[0], y: e.size[1], z: e.size[2] } : null; }).glieder) stuecke.push({ name: `${z.name} ${String(g.node).replace(/^prop_/, '')}`, zone: z.name, c: g.at, a: g.a, hx: g.hx, hz: g.hz, y: g.y, top: g.top });
  // Gegenprobe je Platz: Hinter einem Platz in einer Zone steht ihre Wand (Quader vom Bezugspunkt der Zone zur Wand
  // hin, wie [5]), hinter einem an der Zufahrt die Wand neben der Muendung (zwischen Muendung und Durchgang, auf der
  // Hoehe des Platzes). Trifft dieselbe Messung sie nicht, saehe das Raster die Halle dort nicht
  const proben = plaetze.map((m) => {
    if (m.s.zone) { const g = viewer.dekoGlieder({ ...zoneVon(m.s), glieder: [['gegenprobe', 0, DEKO_PROBE.tiefe / 2 - 0.5, 0, 0]] }, () => ({ x: DEKO_PROBE.breite, y: 2, z: DEKO_PROBE.tiefe })).glieder[0]; return { c: g.at, a: g.a, hx: g.hx, hz: g.hz }; }
    const x1 = Zf.x + Og[0], x0 = Wo.tuer.x + Wo.versatz[0] + Og[0];
    return { c: [(x0 + x1) / 2, m.c[1]], a: 0, hx: (x1 - x0) / 2, hz: SZ_FIGUR.halb };
  });
  // Raster je Platz (klein, die Plaetze liegen ueber die ganze Halle verteilt): alle Dreiecke im Band, die nach oben
  // zeigenden auf Bodenhoehe; ohne die Teile, die mit dem Aufzug fahren
  const fenster = plaetze.map((m, i) => {
    const pts = [...ecken(m), ...ecken(proben[i])], xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
    const bereich = [Math.min(...xs) - 1, Math.min(...zs) - 1, Math.max(...xs) + 1, Math.max(...zs) + 1];
    return { wand: hallenRaster({ zelle: 1, bereich, band: [F + m.bo + DEKO_BAND, F + m.bo + Math.max(SZ_FIGUR.hoch, 2)] }), boden: hallenRaster({ zelle: 1, bereich, band: [F + m.bo - 0.15, F + m.bo + 0.15] }) };
  });
  const beweglich = new Set([...(A.tor?.teile ?? []).map((t) => t.node), A.plattform?.node].filter(Boolean));
  const lauf = (node, weg) => {
    weg ||= beweglich.has(node.getName());
    const mesh = node.getMesh();
    if (mesh && !weg) {
      const m = node.getWorldMatrix();
      for (const prim of mesh.listPrimitives()) {
        const Pa = prim.getAttribute('POSITION')?.getArray(), I = prim.getIndices()?.getArray();
        if (!Pa) continue;
        const cnt = I ? I.length : Pa.length / 3;
        const at = (i) => { const x = Pa[i * 3], y = Pa[i * 3 + 1], z = Pa[i * 3 + 2]; return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; };
        for (let i = 0; i + 2 < cnt; i += 3) {
          const a = at(I ? I[i] : i), b = at(I ? I[i + 1] : i + 1), c = at(I ? I[i + 2] : i + 2);
          const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
          const ny = uz * wx - ux * wz, len = Math.hypot(uy * wz - uz * wy, ny, ux * wy - uy * wx), oben = len > 1e-10 && ny / len >= 0.7;
          for (const f of fenster) { f.wand.dazu(a, b, c); if (oben) f.boden.dazu(a, b, c); }
        }
      }
    }
    for (const k of node.listChildren()) lauf(k, weg);
  };
  for (const sz of doc.getRoot().listScenes()) for (const k of sz.listChildren()) lauf(k, false);
  const L = A.feld, feld = { c: [(L.from[0] + L.to[0]) / 2, (L.from[1] + L.to[1]) / 2], a: 0, hx: (L.to[0] - L.from[0]) / 2 + DEKO_ABSTAND, hz: (L.to[1] - L.from[1]) / 2 + DEKO_ABSTAND };
  const ist = { plaetze: plaetze.length, zone: 0, werk: 0, frei: 0, geraet: 0, anWand: 0 }, bruchZ = [];
  let bodenTrifft = 0, bodenVon = 0;
  plaetze.forEach((m, i) => {
    const wer = m.s.name, vorher = bruchZ.length;
    ist[m.s.zone ? 'zone' : 'werk']++;
    if (ueberdeckung(m, feld) > 0.01) bruchZ.push(`${wer} steht im Feld des Aufzugs oder naeher als ${DEKO_ABSTAND} m daran — die Figur fuehre mit der Plattform hinab`);
    const n = hallImQuader(m, F + m.bo + DEKO_BAND, F + m.bo + SZ_FIGUR.hoch, fenster[i].wand);
    if (n) bruchZ.push(`${wer} steckt in der Halle (${n} Dreiecke im Quader der Figur, ${SZ_FIGUR.halb * 2} × ${SZ_FIGUR.halb * 2} m bis ${SZ_FIGUR.hoch} m hoch)`);
    const b = bodenUnter(m, F + m.bo, fenster[i].boden, { tol: DEKO_BODEN.tol });
    bodenTrifft += b.auf; bodenVon += b.von;
    if (b.auf < DEKO_BODEN.anteil * b.von) bruchZ.push(`${wer} steht nicht auf dem Boden (${b.auf} von ${b.von} Messpunkten treffen Boden auf ± ${DEKO_BODEN.tol} m)`);
    const im = stuecke.filter((q) => q.y < m.bo + SZ_FIGUR.hoch && q.top > m.bo + DEKO_BAND && ueberdeckung(m, q) > 0.01);
    if (im.length) bruchZ.push(`${wer} steht in der Deko (${im.slice(0, 3).map((q) => q.name).join(', ')})`);
    for (const [j, o] of plaetze.entries()) if (j > i && Math.hypot(o.c[0] - m.c[0], o.c[1] - m.c[1]) < SZ_ABSTAND) bruchZ.push(`${wer} und ${o.s.name} stehen ${Math.hypot(o.c[0] - m.c[0], o.c[1] - m.c[1]).toFixed(2)} m auseinander, mindestens ${SZ_ABSTAND} m — die Figuren liefen ineinander`);
    if (m.s.zone) {
      // am Blickpunkt ein Geraet ihrer Zone (auf SZ_BLICK.geraet m an seiner Grundflaeche)
      if (stuecke.some((q) => q.zone === m.s.zone && drin(q, m.blick[0], m.blick[1], SZ_BLICK.geraet))) ist.geraet++;
      else bruchZ.push(`${wer} schaut auf keinen Gegenstand ihrer Zone ${m.s.zone} (Blickpunkt ${m.s.blick.join(', ')} im Raum der Zone, kein Stueck auf ${SZ_BLICK.geraet} m) — sie arbeitete ins Leere`);
    } else {
      // an der Zufahrt: auf der Seite der Halle, neben der Fahrt durch den Durchgang, mit Blick zur Muendung
      const vz = Wo.versatz[2], ax = m.s.at[0], bz = m.s.blick, rand = (Zf.z[1] - Zf.z[0]) / 2;
      if (ax - SZ_FIGUR.halb <= Zf.x) bruchZ.push(`${wer} steht nicht vor der Muendung (x ${ax}, Muendung bei ${Zf.x}) — im Tunnel stuende sie der Kamera im Weg`);
      if (Math.abs(m.s.at[1] - vz) - SZ_FIGUR.halb < Wo.tuer.b / 2) bruchZ.push(`${wer} steht in der Fahrt durch den Durchgang (z ${m.s.at[1]}, ${Math.abs(m.s.at[1] - vz).toFixed(2)} m neben der Achse ${vz}; ihre Mitte braucht wenigstens ${(Wo.tuer.b / 2 + SZ_FIGUR.halb).toFixed(2)} m, halbe Tuer plus halbe Figur) — die Kamera fuehre durch sie hindurch`);
      if (!(bz[0] >= Zf.x && bz[0] <= Zf.x + SZ_BLICK.max && Math.abs(bz[1] - vz) <= rand)) bruchZ.push(`${wer} schaut nicht zur Zufahrt (Blickpunkt ${bz.join(', ')}, Muendung x ${Zf.x}, z ${Zf.z.join('..')})`);
      else ist.geraet++;
    }
    if (hallImQuader(proben[i], F + m.bo + DEKO_BAND, F + m.bo + 2, fenster[i].wand)) ist.anWand++;
    if (bruchZ.length === vorher) ist.frei++;
  });
  for (const b of bruchZ) fail(`${tag}: ${b} — at/blick in CREW_SZENEN nachziehen`);
  for (const [k, was] of [['plaetze', 'Plaetze'], ['zone', 'Plaetze in Zonen der Deko'], ['werk', 'Plaetze an der Zufahrt'], ['frei', 'Plaetze ohne Befund'], ['anWand', `Plaetze, hinter denen die Messung die Wand trifft (Gegenprobe; 0 hiesse, sie saehe die Halle nicht, und jede Figur gaelte als frei)`]]) {
    if (!(ist[k] >= (K[k] ?? Infinity))) fail(`${tag}: ${ist[k]} ${was}, Klinke ${K[k] ?? 'fehlt'}`);
  }
  if (!bruchZ.length) szHallen++;
  szZeilen.push(`    ${id}: ${ist.plaetze} Plaetze (Klinke ${K.plaetze}), ${ist.zone} in Zonen der Deko, ${ist.werk} an der Zufahrt, ${ist.frei} ohne Befund; je Stufe am Schiff + an den Szenen: ${proStufe.join(', ')}; je Platz gegen ${stuecke.length} Stuecke der Deko, zusammen gegen ${fenster.reduce((s, f) => s + f.wand.tris.length / 9, 0)} Dreiecke der Halle an den Plaetzen gemessen (ohne ${beweglich.size} fahrende Teile des Aufzugs), ${bodenTrifft} von ${bodenVon} Messpunkten treffen Boden; ${ist.geraet} mit Geraet oder Zufahrt am Blickpunkt; Gegenprobe: hinter ${ist.anWand} von ${ist.plaetze} Plaetzen trifft die Messung die Wand (Klinke ${K.anWand})`);
}
if (szHallen < MIN_SZENEN_HALLEN) fail(`[10] nur ${szHallen} Halle(n) mit Plaetzen der Crew ohne Befund, Klinke ${MIN_SZENEN_HALLEN}`);
if (zahlGut) say(`    Figuren je Stufe (CREW_ZAHL, insgesamt / an den Szenen): ${STUFEN_CREW.map((k) => `${k} ${ZAHL[k].alle}/${ZAHL[k].szenen}`).join(', ')}; Crew-Modul: ${C_SCHIFF} am Schiff, ${C_SZENE} an den Szenen, ${ARBEIT?.length ?? 0} Ablaeufe fuer feste Plaetze`);
for (const z of szZeilen) say(z);

if (fehler.length) {
  console.error(`\nverify-hangar-hallen: ${fehler.length} FEHLER`);
  for (const f of fehler) console.error(`  · ${f}`);
  process.exit(1);
}
console.log('\nverify-hangar-hallen: ALLE ZUSICHERUNGEN ERFUELLT ✓');
