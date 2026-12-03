/* ============================================================
   verify-hangar-ktx.mjs — Tor fuer die komprimierten Zwillinge der
   Hangar-Bilder (Schiene A, nur mit Hangar).

   WARUM ES DEN GIBT: Seit dem 13.11.2026 laedt der Hangar am PC jede
   Textur aus einer KTX2-Datei unter /hangar/ktx/ statt aus ihrem WebP,
   seit dem 15.11.2026 am Telefon aus deren kleiner Fassung unter
   /hangar/ktx-klein/ ([8])
   (Krisz: „es braucht viel zu viele Ressourcen um das Hangar laufen zu
   lassen"; Grafikspeicher 2,0 GB -> 1,0 GB, scripts/lib/hangar-ktx.mjs).
   Die Zwillinge haengen an nichts als an ihrem Namen: der Viewer rechnet
   ihn aus dem Inhalt des WebP und fragt die Datei ab. Fehlt sie, laedt er
   still das WebP — das Bild stimmt, und der Gewinn ist weg, ohne dass es
   jemand sieht. Baut jemand Schiffe oder Halle neu und vergisst
   build-hangar-ktx, ist genau das der Stand. Und eine Datei mit falschem
   Inhalt (anderes Bild, andere Art, kein Farbmittel) zeigte ein Schiff
   fleckig oder schwarz.

   Dieses Tor liest das ARTEFAKT: jedes GLB unter dist/hangar/, die Bilder
   der Ablage dist/hangar/tex/, die Zwillinge dist/hangar/ktx/, ihre
   kleinen Fassungen dist/hangar/ktx-klein/ und den ausgelieferten Viewer
   dist/assets/hangar-viewer.js (in Node geladen).

   ZUSICHERUNGEN
     [1] Bestand: Jedes Bild, das ein GLB ueber eine Textur benutzt, ist
         lesbar (Ablage oder eingebettet, WebP); mindestens MIN_GLB Dateien
         und MIN_BILDER verschiedene Bilder.
     [2] Vollstaendig: Zu jedem Bild liegt genau ein Zwilling, und im
         Ordner liegt nichts anderes (kein Zwilling ohne Bild).
     [3] Inhalt: Jeder Zwilling ist eine lesbare KTX2-Datei im
         Basis-Format (vkFormat 0; eine unkomprimierte KTX2 liesse den
         Loader einen zweiten Dekoder holen, den die Richtlinie der Seite
         nicht deckt, audit:csp), mit Mip-Stufen bis 1 x 1, so gross wie
         sein WebP, mit der Art, die der Bestand verlangt (Normal-Karten
         UASTC mit Zstandard, Daten ETC1S, Farbe ETC1S oder, seit Rezept
         d2, UASTC), einem gueltigen Rezept (BAUTEN) und der Byte-Zahl
         seines WebP. Eine Farbkarte als UASTC traegt ihren Anlass: HGpsnr
         unter FARBE_UASTC_DB (ihre ETC1S-Fassung am BC7-Umwandler; als
         Messwert zaehlt nur die Form 27.43, psnrWert) und ein Rezept ab
         d2; eine als ETC1S traegt kein HGpsnr. Klinke
         MIN_FARBE_UASTC: so viele Farbkarten mit feiner Schrift stehen als
         UASTC (baut jemand mit einem Rezept ohne die Messung, fallen sie
         still auf ETC1S zurueck). Seit d3 (29.11.2026, Paket P4) traegt
         jede Normal-Karte ein Rezept ab d3 (UASTC mit RDO), und alle
         zusammen wiegen hoechstens MAX_NORMAL_MB (Klinke nach unten: ein
         Bau ohne RDO legte gut ein Fuenftel zu).
     [4] Farbmittel: Jede Grundfarben-Karte traegt HGmittel, drei Zahlen
         zwischen 0 und 1; nicht jede dieselben (mindestens MIN_MITTEL
         verschiedene Werte).
     [5] Viewer: Der ausgelieferte Viewer haengt dasselbe Rezept an die
         URL (KTX_BAU), nimmt genau die gueltigen Rezepte an (KTX_BAUTEN
         gleich BAUTEN), liest die Schluessel einer Datei dieses Baus so wie
         das Tor (ktxKv) und holt Loader und Umwandler von dort, wo sie in
         dist/ liegen.
     [6] Nahtstellen im Viewer: Stellen, an denen kein Bild anders aussieht,
         wenn sie reissen, nur der Speicher wieder waechst oder ein Schiff
         fleckig wird: der Zwilling wird zuerst gefragt und ohne ihn das
         WebP geladen; Ladebalken, Farbmittel und die Merkmale des Bildes
         kommen an den Zwilling; der Weg ist mit ?bilder=webp aus, am
         Telefon unter einem Deckel des Waechters und mit gewaehlter Stufe
         auch (dort laeuft er sonst mit zwei Workern), und verlangt BC7
         oder ASTC; die Schluessel werden
         gelesen, bevor der Puffer zum Umwandler geht; die Mip-Stufen gehen
         nach dem Hochladen aus dem Arbeitsspeicher (mit Falle); ein
         Sampler ohne Mips laedt nur die groesste Stufe; die niedrige Stufe
         laesst die grossen Stufen weg; antwortet der Umwandler nicht,
         stellt ein Waechter den Weg ab, statt den Hangar warten zu
         lassen; der Umwandler wird vor den Bildern angefordert, und der
         Waechter zaehlt erst, wenn er angekommen ist (ueber 16 Mbit/s
         stellte er sonst ab, obwohl nichts kaputt war); das Aus gilt fuer
         alles, was noch laedt oder umwandeln will; beim Abbau wird der
         Loader samt Workern frei, auch wenn sein Start erst danach fertig
         wird. Ob die Zwillinge im Browser wirklich laden, prueft
         check:hangar-shader.
     [7] Umwandler ohne Code aus Zeichenketten: Die Seite erlaubt kein
         'unsafe-eval', und der Umwandler, wie three ihn ausliefert, baut
         seine Aufrufer mit new Function — unter der Richtlinie startet
         er nicht (13.11.2026: der Hangar blieb gegen den echten nginx
         beim Laden stehen, in der Vorschau ohne Richtlinie lief alles).
         Der ausgelieferte Umwandler wandelt deshalb hier, in einem
         Kontext ohne Code aus Zeichenketten, mindestens MIN_PROBEN
         Zwillinge jeder Art nach BC7 und ASTC um, und jedes Ergebnis ist
         bitgleich mit dem des unveraenderten Umwandlers aus
         node_modules/three (scripts/lib/hangar-basis.mjs).
     [8] Kleine Fassungen fuers Telefon (15.11.2026): Zu jedem Zwilling
         liegt unter dist/hangar/ktx-klein/ genau eine Datei gleichen
         Namens, und der Ordner traegt nichts anderes. Jede ist Byte fuer
         Byte, was ktxKlein (scripts/lib/hangar-ktx.mjs) aus ihrem
         Zwilling macht: dieselbe Datei ohne die Mip-Stufen ueber
         KTX_KLEIN_MAX. Dass eine so gekuerzte Datei dasselbe Bild traegt,
         zeigt der ausgelieferte Umwandler: Er wandelt je Art mindestens
         MIN_PROBEN gekuerzte Fassungen in die Formate eines Telefons um,
         und jede Stufe ist bitgleich mit derselben Stufe des Zwillings.
         Der Viewer holt am Telefon aus diesem Ordner, mit Rezept und
         Kante an der URL, und seine Automatik am Telefon laedt genau
         diese Kante ([5]). Fehlte eine Fassung, luede das Telefon fuer
         das Bild still das WebP, viermal so schwer bei der Grafikkarte;
         genau dieser Speicher hat Krisz' iPhone 12 am 15.11.2026 den
         Zeichenkontext gekostet.
     [9] Volles Texturbudget der grossen Schiffe (28.11.2026, Paket Q1):
         Die Schiffe in VOLL_TEX (scripts/lib/hangar-texturbudget.mjs)
         baut build-hangar-alle.mjs ohne die Sparstufen gegen die 16 MB.
         Im Artefakt traegt jedes so viele Farbkarten in der Kante seines
         Baus mit vollem Budget wie VOLL_KANTE nennt (Klinke je Schiff,
         gemessen am Bau vom 29.11.2026). Vorher lag die Polaris auf
         256 px, die Ironclads auf 512 px; ein Neubau ohne die Ausnahme
         fiele still dorthin zurueck. Klinke MIN_VOLL Schiffe in der
         Liste; ein Schiff in VOLL_TEX ohne Klinke und eine Klinke ohne
         Schiff sind FEHLER. Dazu nennt das Manifest fuer jedes Schiff in
         VOLL_TEX das volle Kantenbudget (budget.tex 1024) und keine
         abgesenkte Qualitaet (budget.q): so faellt auch ein Rueckfall der
         vier Schiffe mit Quellen bis 512 px auf (Kante gleich, Qualitaet
         72 statt 82).
    [10] Schaerfere Schiffskarten mit 2.048 px (29.11.2026, Paket Q4):
         Die Liste dist/hangar/ktx-gross.json ({ kante 2048, ids }) nennt
         sortiert und eindeutig jede Kennung mit einer Fassung, und der
         Ordner dist/hangar/ktx-gross/ traegt genau diese. Jede Fassung
         gehoert zu einer Farbkarte, die ein Schiff jetzt traegt, mit
         1.024 oder 512 px (sonst Zombie: nach einem Neubau raeumt
         build-hangar-ktx-gross --uebernehmen sie weg). Sie ist eine
         lesbare KTX2-Datei im Basis-Format mit 2.048 px an der laengeren
         Kante, im Seitenverhaeltnis der Karte, mit voller Mip-Kette (jede
         Stufe hinter Kopf, Stufenliste, DFD, KVD und SGD), Art c
         und einem gueltigen Rezept, als UASTC nur mit Anlass (HGpsnr wie
         [3]), und HGabgleich belegt ab GROSS_MIN_DB, dass sie verkleinert
         die Karte trifft. Klinken MIN_GROSS (Liste) und MIN_GROSS_1024
         (Farbkarten der Schiffe mit 1.024 px, die eine Fassung haben),
         Deckel MAX_GROSS_MB (Krisz' Ja: bis +380 MB) und MAX_MB fuer
         Zwillinge und Fassungen zusammen. Bild: MIN_PROBEN_GROSS Fassungen
         (dazu bis zu fuenf als UASTC) wandelt der ausgelieferte Umwandler
         ([7]) in der Stufe mit der Groesse der Karte nach RGBA um, und sie
         trifft den ausgepackten Zwilling der Karte mit GROSS_BILD_DB, ihr
         Alpha (wo eines von beiden welches traegt) seines mit
         GROSS_ALPHA_DB (Review von #510).
         Viewer: neun Nahtstellen (Ort und Rezept an der URL; nur am PC,
         ohne Deckel, mit Zwillingen; erst nach dem Stehen und nur in der
         hohen Stufe, Schluss bei der Wahl eines anderen Schiffs; ein
         neues Schiff, der Fall aus der hohen Stufe, das Aus des Waechters
         und das Ende der Buehne brechen laufende Abrufe ab; die Ruhezeit
         ab dem Stillstand; Schluessel vor dem Umwandeln; erst hochgeladen,
         dann getauscht, der Zwilling frei; der Tausch weckt die ruhende
         Bildschleife; die Kennung an der Textur). Seite: beide
         Hangar-Seiten gibt es, und beide geben dem Viewer die Liste mit
         der Version ihres Inhalts.

   VORGEFUEHRT ROT (13.11.2026; [8] und die Stellen des Telefons am
   15.11.2026), jede Meldung im Commit:
     a  einen Zwilling loeschen                         -> [2]
     b  eine fremde Datei in den Ordner legen           -> [2]
     c  einen Zwilling durch den eines anderen Bildes
        ersetzen (anderes Mass, andere Bytes)           -> [3]
     d  HGart einer Normal-Karte auf c setzen            -> [3]
     e  HGbau auf ein anderes Rezept setzen             -> [3]
     f  HGmittel einer Grundfarben-Karte entfernen      -> [4]
     g  eine Datei nach den ersten 60 Byte abschneiden  -> [3]
     g2 eine Datei mitten in den Mip-Stufen abschneiden -> [3]
     h  KTX_BAU im Viewer aendern                       -> [5]
     h2 (28.11.2026, Rezept d2) KTX_BAUTEN im Viewer ohne
        d1                                              -> [5]
     e2 einer Farbkarte als UASTC HGpsnr 35 geben       -> [3]
     e3 einer Farbkarte als UASTC HGbau d1 geben        -> [3]
     e4 eine Farbkarte als UASTC durch ihre ETC1S-
        Fassung ersetzen (Klinke MIN_FARBE_UASTC
        dabei auf die Zahl davor)                       -> [3]
     e5 einer Farbkarte als ETC1S HGpsnr geben          -> [3]
     i  basis_transcoder.wasm aus dist/ nehmen          -> [5], [7]
     j  bis t (mit n2 und t2, dreizehn Faelle): je eine der
        ersten elf Nahtstellen im Viewer oder Controller
        in dist/ aendern                                -> [6]
     w  bis y (mit w2, w3, x2, x3, y2, acht Faelle): die
        drei Nahtstellen aus dem Review zu PR #361: der
        Waechter zaehlt vor dem Umwandler, der Umwandler
        kommt erst mit dem ersten Bild, das Aus laesst
        weiter laden oder umwandeln, der Abbau gibt den
        Loader nicht frei                               -> [6]
     u  den Umwandler in dist/ durch den unveraenderten
        aus node_modules/three ersetzen                 -> [7]
     v  im Umwandler in dist/ eine der beiden Korrekturen
        verfaelschen (Empfaenger eines Aufrufs gestrichen;
        ebenso: `this` nicht uebergeben, Rueckgabe
        gestrichen)                                     -> [7]
     k1 eine kleine Fassung loeschen                     -> [8]
     k2 eine fremde Datei in ktx-klein/ legen            -> [8]
     k3 eine kleine Fassung durch ihren ganzen Zwilling
        ersetzen                                        -> [8]
     k4 in einer kleinen Fassung ein Byte einer Stufe
        aendern                                         -> [8]
     k5 kleine Fassungen mit einem ktxKlein bauen, das die
        Bildbeschreibungen der falschen Stufen behaelt
        (die ersten statt der letzten)                  -> [8]
     k6 KTX_KLEIN im Viewer auf 512                     -> [5]
     k7 den Ordner der kleinen Fassungen im Viewer
        aendern                                         -> [5]
     k8 TEX_PHONE_AUTO im Viewer auf 128                 -> [5]
     k9 KTX_TEL im Viewer ohne !opts.cap (die leichte
        Ansicht bekaeme die Zwillinge auch)              -> [6]
     k10 am Telefon vier statt zwei Worker               -> [6]
     q1 (29.11.2026) gegen dist/ von staging vor Paket Q1
        (Polaris mit 256, Ironclads mit 512 px)         -> [9]
     q2 VOLL_TEX um ein Schiff gekuerzt                  -> [9]
     q3 Schiff in VOLL_TEX ohne Klinke in VOLL_KANTE     -> [9]
     q4 eine UASTC-Farbkarte in dist/ ohne HGpsnr        -> [3]
     p4a (29.11.2026, Rezept d3) einer Normal-Karte HGbau
         d2 geben                                       -> [3]
     p4b alle Normal-Karten durch ihre Fassung ohne RDO
         ersetzen, als d3 beschriftet                   -> [3], [8]
     p4c KTX_BAUTEN im Viewer ohne d3                   -> [5]
     p4d (29.11.2026, CodeRabbit auf PR #500) einer
         UASTC-Farbkarte HGpsnr '' geben                -> [3]
     p4e einer UASTC-Farbkarte HGpsnr '0x1A' geben      -> [3]
     p4f im Manifest der Idris-M budget.q 72 geben      -> [9]
     p4g im Manifest der Perseus budget.tex 512 geben   -> [9]
     g1  (29.11.2026, Paket Q4, gegen dist/ des Vorschau-
         Baus) eine schaerfere Fassung loeschen          -> [10]
     g2  eine fremde Fassung und eine Notiz in
         ktx-gross/ legen                               -> [10]
     g3  eine Fassung durch die einer anderen Karte
         gleicher Groesse ersetzen (7,4 dB)              -> [10]
     g4  HGabgleich 24.99; g5 HGabgleich entfernt        -> [10]
     g6  HGart n; g7 HGbau d9                           -> [10]
     g8  eine Fassung durch den Zwilling mit 1.024 px
         ersetzen                                       -> [10]
     g9  einer Fassung als ETC1S HGpsnr geben            -> [10]
     g10 eine Farbkarte, die nur eine Halle traegt, in
         Liste und Ordner (Zombie)                      -> [10]
     g11 kante 1024 und zwei Kennungen vertauscht       -> [10]
     g12 bis g17 je eine der sechs Nahtstellen im Viewer
         in dist/ aendern                               -> [10]
     g18 beide Seiten ohne ?v= an der Liste              -> [10]
     g19 MIN_GROSS und MIN_GROSS_1024 je eins ueber dem
         Bau, MAX_GROSS_MB 345, MAX_MB 779              -> [10]
     g20 (Review von #510) eine Fassung mit Alpha
         ausgepackt und mit Alpha 128 ueber der ganzen
         Flaeche neu gepackt, Schluessel wie zuvor      -> [10]
     g21 im Viewer in dist/ die Ruhezeit wieder ab der
         Uebernahme (ohne scharfSteht)                  -> [10]
     g22 im Viewer in dist/ weiter() ohne token        -> [10]
     g23 (drittes Review von #510) im Viewer in dist/
         den Tausch ohne wake fuer die ruhende Schleife -> [10]
     g24 (Review von cubic zu #510) im Viewer in dist/
         showShip ohne scharfHalt                       -> [10]
     g25 (Review von cubic zu #510) dist/de/hangar.html
         entfernt                                       -> [10]
     g26 (viertes Review von #510) in einer Fassung in
         dist/ die Stufe 0 auf Offset 80 gelegt         -> [10]
     g27 im Viewer in dist/ scharfNach in adopt
         gestrichen                                     -> [10]
     g28 im Viewer in dist/ gilt() ohne die Stufe       -> [10]
     g29 (cubic zu #510) im Viewer in dist/ scharfNach
         aus adopt an das Ende einer anderen Funktion
         verlegt (zählte vorher als zweiter Treffer)    -> [10]
   NICHT ERFASST [9]: die WebP-Qualitaet in den Bildern selbst. Die
   Quellen von Idris-M, Idris-P, Perseus und Constellation Mk5 Centaurus
   tragen hoechstens 512 px; einen Rueckfall auf die Stufe mit 512 px und
   Qualitaet 72 sieht [9] bei ihnen nur am Manifest (budget.tex,
   budget.q), an den Bildern nur bei Polaris und Ironclads; gegen die
   Stufe mit 256 px alle sieben.
   NICHT ERFASST: ob ein echtes Telefon die Zwillinge traegt (ASTC und ETC2
   auf seinem Grafikchip, Speicher des Umwandlers). Das Tor wandelt mit dem
   ausgelieferten Umwandler in Node um; ein Telefon gibt es hier nicht
   (.planning/WINDOWS.md).
   NICHT ERFASST: der Abbau von Argumenten nach einem Aufruf
   (runDestructors, destructorFunction in der ersten Korrektur). Kein
   Aufruf des Umwandlers hat ein Argument, das abgebaut werden muss; ohne
   diese Zeilen bleibt jedes Ergebnis gleich (13.11.2026 probiert). Sie
   stehen dort, weil emscripten sie an der Stelle fuehrt.
   ============================================================ */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { BAU, BAUTEN, FARBE_UASTC_DB, GROSS_ALPHA_DB, GROSS_MIN_DB, KTX_GROSS_KANTE, KTX_GROSS_LISTE, KTX_GROSS_ORDNER, KTX_KLEIN_MAX, KTX_KLEIN_ORDNER, KTX_NAME, KTX_ORDNER, bestand, dateiAnfang, ktxKlein, ktxKleinWeg, ktxKopf, alphaDb, psnrWert, uastcBegruendet } from './lib/hangar-ktx.mjs';
import { BASIS_FORMATE, BASIS_FORMATE_TELEFON, basisStart } from './lib/hangar-basis.mjs';
import { VOLL_TEX } from './lib/hangar-texturbudget.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist'), HANGAR = join(DIST, 'hangar'), ZIEL = join(HANGAR, KTX_ORDNER), KLEIN = join(HANGAR, KTX_KLEIN_ORDNER);

// Klinken (13.11.2026: 1.195 GLB, 9.621 Bilder, davon 1.809 Normal-Karten
// und 5.296 Grundfarben-Karten)
const MIN_GLB = 1150, MIN_BILDER = 9300, MIN_NORMAL = 1700, MIN_GRUND = 5000, MIN_MITTEL = 2000;
// Deckel (Repo und Image): die Zwillinge wogen am 13.11.2026 zusammen
// 459 MB (ihre WebP 310 MB), der größte 1,0 MB. Krisz hat der Umstellung mit
// der Schätzung „rund 460 MB" aus der Probe zugestimmt; was darüber wächst,
// soll jemand entscheiden und nicht still passieren.
// Gehoben auf 950 MB am 29.11.2026 (Paket Q4, schärfere Schiffskarten mit
// 2.048 px, [10]): Krisz' Ja auf der Karte „Sollen die Schiffe schärfere
// Texturen mit 2.048 px bekommen?“ nannte „Repo und Image bis +380 MB,
// Deckel 560 auf 950 MB“. Der Deckel gilt seitdem Zwillingen und Fassungen
// zusammen ([10]); [3] hält die Zwillinge allein weiter darunter.
const MAX_MB = 950, MAX_DATEI_MB = 8;
// [10]: schärfere Schiffskarten (29.11.2026, Paket Q4). Klinken aus dem Bau
// vom 29.11.2026: 1.007 Fassungen (345,4 MB), davon 858 der 1.574
// Farbkarten der Schiffe mit 1.024 px und 149 der 485 mit 512 px auf den
// Schiffen aus der Viertelstufe; die übrigen sind fast einfarbig (715),
// ohne passende Quelle (86) oder kleiner. Gehoben am 30.11.2026 (drittes
// Review von #510: die Suche je Schiff fand die Quelle von 12 Karten erst
// bei einem anderen Schiff mit derselben Karte): 1.019 Fassungen
// (354,2 MB), 870 mit 1.024 px; fast einfarbig 717, ohne Quelle 72.
// MAX_GROSS_MB ist Krisz' Ja (bis +380 MB).
const MIN_GROSS = 1019, MIN_GROSS_1024 = 870, MAX_GROSS_MB = 380, MIN_PROBEN_GROSS = 40, GROSS_BILD_DB = 20;
// [8]: die kleinen Fassungen wogen am 15.11.2026 zusammen 163,5 MB (nur im
// Image, nicht im Repo: public/hangar/ktx-klein/ ist gitignored), 5.447 von
// 9.621 sind gekürzt, der Rest war schon klein
const MAX_KLEIN_MB = 200, MIN_GEKUERZT = 5200;
// [7]: so viele Zwillinge je Art wandelt das Tor mit dem ausgelieferten Umwandler um
// (Farbkarten als UASTC sind eine eigene Gruppe)
const MIN_PROBEN = 40;
// [3]: Farbkarten als UASTC (Rezept d2, 28.11.2026: 305 von 5627 unter 28 dB;
// zuerst 638 unter 31 dB, gesenkt mit der Schwelle, siehe FARBE_UASTC_DB)
// Gesenkt auf 293 mit Paket Q1 (29.11.2026): Die sieben großen Schiffe tragen
// ihre Farbkarten jetzt mit 1.024 px. Mit den 512-px-Bildern gingen 35
// UASTC-Farbkarten, unter den 427 neuen Farbkarten liegen 23 unter 28 dB.
const MIN_FARBE_UASTC = 293;
// [3]: Normal-Karten zusammen (Rezept d3 mit RDO, 29.11.2026: 198,2 MB, vorher
// ohne RDO 246,9 MB); wandert nur nach unten
const MAX_NORMAL_MB = 205;
// [9]: Schiffe mit vollem Texturbudget (28.11.2026: Polaris, Idris-M, Idris-P,
// Perseus, Ironclad, Ironclad Assault, Constellation Mk5 Centaurus)
const MIN_VOLL = 7;
// [9]: je Schiff die Kante seiner größten Farbkarte im Bau mit vollem Budget
// und wie viele Farbkarten sie tragen (29.11.2026). Idris-M, Idris-P, Perseus
// und Centaurus haben in der Quelle keine größere Farbkarte als 512 px.
const VOLL_KANTE = {
  'rsi-polaris': [1024, 81],
  'drak-ironclad': [1024, 1],
  'drak-ironclad-assault': [1024, 1],
  'aegs-idris-m': [512, 69],
  'aegs-idris-p': [512, 68],
  'rsi-perseus': [512, 85],
  'rsi-constellation-mk5-centaurus': [512, 89],
};
// [9]: das volle Kantenbudget eines Schiffs (BUDGET.ships.tex im Bau)
const VOLL_BUDGET_TEX = 1024;
const ANFANG = 4096;

const fehler = [];
const fail = (m) => fehler.push(m);
const say = (m) => console.log(m);
const mb = (n) => (n / 1048576).toFixed(1);

if (!existsSync(HANGAR)) {
  console.error('verify-hangar-ktx: dist/hangar/ fehlt — erst als Vorschau bauen (STAGING=1 npm run build).');
  process.exit(1);
}
say('Geprüftes Artefakt: dist/hangar/ (GLB, Ablage tex/, Zwillinge ktx/, kleine Fassungen ktx-klein/) und dist/assets/hangar-viewer.js');

// Breite und Höhe eines WebP aus seinem Kopf (VP8, VP8L, VP8X)
function webpMass(b) {
  if (b.length < 30 || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null;
  const art = b.toString('latin1', 12, 16);
  if (art === 'VP8 ') return b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff] : null;
  if (art === 'VP8L') { if (b[20] !== 0x2f) return null; const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1]; }
  if (art === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  return null;
}

/* ---------- [1] Bestand ---------- */
say('[1] Bestand der Bilder');
const inv = bestand(HANGAR);
for (const f of inv.fehler.slice(0, 12)) fail(`[1] ${f}`);
if (inv.fehler.length > 12) fail(`[1] … und ${inv.fehler.length - 12} weitere Bilder nicht lesbar`);
const zahl = { n: 0, c: 0, d: 0 };
for (const b of inv.bilder.values()) zahl[b.art]++;
const grund = [...inv.bilder.values()].filter((b) => b.grund).length;
say(`    ${inv.glbs} GLB (Klinke ${MIN_GLB}), ${inv.verweise} Verweise, ${inv.bilder.size} verschiedene Bilder (Klinke ${MIN_BILDER}): ${zahl.n} Normal-Karten (Klinke ${MIN_NORMAL}), ${zahl.c} Farbe, ${zahl.d} Daten; ${grund} Grundfarben-Karten (Klinke ${MIN_GRUND})`);
if (inv.glbs < MIN_GLB) fail(`[1] nur ${inv.glbs} GLB unter dist/hangar/, Klinke ${MIN_GLB} — Bau unvollständig? Ursache klären, nicht die Klinke senken`);
if (inv.bilder.size < MIN_BILDER) fail(`[1] nur ${inv.bilder.size} verschiedene Bilder, Klinke ${MIN_BILDER}`);
if (zahl.n < MIN_NORMAL) fail(`[1] nur ${zahl.n} Normal-Karten erkannt, Klinke ${MIN_NORMAL} — liest der Bestand die Materialien noch?`);
if (grund < MIN_GRUND) fail(`[1] nur ${grund} Grundfarben-Karten erkannt, Klinke ${MIN_GRUND}`);

/* ---------- [2] Vollstaendig ---------- */
say('[2] Jedes Bild hat seinen Zwilling, der Ordner trägt nichts anderes');
const da = existsSync(ZIEL) ? readdirSync(ZIEL) : [];
const fremd = da.filter((n) => !KTX_NAME.test(n)), waisen = da.filter((n) => KTX_NAME.test(n) && !inv.bilder.has(n.slice(0, 16)));
const fehlt = [...inv.bilder].filter(([id]) => !existsSync(join(ZIEL, `${id}.ktx2`)));
say(`    ${inv.bilder.size - fehlt.length} von ${inv.bilder.size} Zwillingen da, ${waisen.length} ohne Bild, ${fremd.length} fremde Dateien`);
const BAUEN = 'node scripts/build-hangar-ktx.mjs --basisu <pfad> baut sie (Kopf des Skripts), dann neu bauen';
for (const [id, b] of fehlt.slice(0, 8)) fail(`[2] Zwilling ktx/${id}.ktx2 fehlt (Bild in ${[...b.in][0]}${b.in.size > 1 ? ` und ${b.in.size - 1} weiteren` : ''}): der Hangar lüde dieses Bild still aus dem WebP, unkomprimiert`);
if (fehlt.length) fail(`[2] ${fehlt.length} Zwilling${fehlt.length === 1 ? '' : 'e'} fehl${fehlt.length === 1 ? 't' : 'en'} — ${BAUEN}`);
for (const n of waisen.slice(0, 5)) fail(`[2] ktx/${n} gehört zu keinem Bild mehr`);
if (waisen.length) fail(`[2] ${waisen.length} Zwilling${waisen.length === 1 ? '' : 'e'} ohne Bild — ${BAUEN} (der Lauf räumt sie weg)`);
for (const n of fremd.slice(0, 5)) fail(`[2] ktx/${n} ist kein Zwilling (Name <16 Hex>.ktx2)`);

/* ---------- [3] Inhalt, [4] Farbmittel ---------- */
say('[3] Inhalt jedes Zwillings, [4] Farbmittel der Grundfarben-Karten');
let gut = 0, mitMittel = 0, bytes = 0, webpBytes = 0, schlecht = 0;
const groesse = { n: 0, c: 0, d: 0 }, mittelWerte = new Set(), gross = [];
const farbeUastc = [];   // Kennungen der Farbkarten als UASTC, für [7]
let farbeUastcBytes = 0;
const AB_D2 = BAUTEN.indexOf('d2'), AB_D3 = BAUTEN.indexOf('d3');
let erster = null;   // Bytes eines guten Zwillings mit Farbmittel, für [5]
const gekuerzt = new Map();   // Kennung -> gestrichene Stufen, für [8] (nur gute Zwillinge, die gekürzt werden)
const melde = (id, text) => { if (++schlecht <= 12) fail(text); };
for (const [id, b] of inv.bilder) {
  const f = join(ZIEL, `${id}.ktx2`);
  if (!existsSync(f)) continue;
  // Kopf, Index und Schlüssel stehen am Anfang; die Stufen prüft ktxKopf
  // gegen die Länge der Datei. Ganz gelesen wären es 770 MB je Lauf.
  const laenge = statSync(f).size, buf = dateiAnfang(f, ANFANG), k = ktxKopf(buf, laenge), wo = `ktx/${id}.ktx2`;
  if (!k) { melde(id, `[3] ${wo} ist keine lesbare KTX2-Datei (${laenge} Bytes; Kopf, Schlüssel oder eine Mip-Stufe liegen nicht in der Datei)`); continue; }
  const mass = webpMass(b.lies(32));
  // Superkompression: 2 Zstandard (UASTC), 1 BasisLZ (ETC1S); Farbe seit d2 beides
  const soll = b.art === 'n' ? [2] : b.art === 'c' ? [1, 2] : [1];
  // ohne HGpsnr null, ein Wert, der kein Messwert ist, NaN (psnrWert); null < 28
  // ist in JavaScript wahr, darum prüft uastcBegruendet mit Number.isFinite
  // (CodeRabbit auf PR #499 und #500, 29.11.2026)
  const psnr = psnrWert(k.kv.HGpsnr);
  const stufen = mass ? Math.floor(Math.log2(Math.max(mass[0], mass[1]))) + 1 : 0;
  const mangel =
    k.vkFormat !== 0 ? `vkFormat ${k.vkFormat} statt 0 (Basis)`
    : !mass ? 'sein WebP hat keinen lesbaren Kopf'
    : k.breite !== mass[0] || k.hoehe !== mass[1] ? `${k.breite} x ${k.hoehe}, sein WebP ist ${mass[0]} x ${mass[1]}`
    : k.stufen !== stufen ? `${k.stufen} Mip-Stufen, erwartet ${stufen}`
    : k.ebenen.some((e) => e.len < 1) ? 'eine Mip-Stufe ist leer'
    : !BAUTEN.includes(k.kv.HGbau) ? `Rezept ${k.kv.HGbau ?? 'fehlt'}, gültig sind ${BAUTEN.join(', ')}`
    : k.kv.HGart !== b.art ? `Art ${k.kv.HGart ?? 'fehlt'}, der Bestand verlangt ${b.art}`
    : !soll.includes(k.super) ? `Superkompression ${k.super}, für Art ${b.art} erwartet ${soll.join(' oder ')}`
    : b.art === 'c' && k.super === 2 && !uastcBegruendet(k.kv) ? `Farbkarte als UASTC ohne Anlass (HGpsnr ${k.kv.HGpsnr ?? 'fehlt'}, UASTC nur unter ${FARBE_UASTC_DB} dB der ETC1S-Fassung): viermal so schwer wie nötig`
    : b.art === 'c' && k.super === 2 && BAUTEN.indexOf(k.kv.HGbau) < AB_D2 ? `Farbkarte als UASTC mit Rezept ${k.kv.HGbau}, das erst d2 kennt: ihre URL hätte sich nicht geändert, der Browser zeigte ein Jahr lang die alte Datei`
    : b.art === 'n' && BAUTEN.indexOf(k.kv.HGbau) < AB_D3 ? `Normal-Karte mit Rezept ${k.kv.HGbau}, seit d3 packen sie mit RDO (rund ein Fünftel kleiner)`
    : k.super === 1 && psnr !== null ? `HGpsnr ${k.kv.HGpsnr} an einer Datei als ETC1S: der Wert ist der Anlass für UASTC, hier stimmt eines von beidem nicht`
    : Number(k.kv.HGwebp) !== b.webp ? `HGwebp ${k.kv.HGwebp}, sein WebP hat ${b.webp} Bytes`
    : null;
  if (mangel) { melde(id, `[3] ${wo}: ${mangel} — ${BAUEN}`); continue; }
  if (laenge > MAX_DATEI_MB * 1048576) gross.push(`${wo} ${mb(laenge)} MB`);
  gut++; bytes += laenge; webpBytes += b.webp; groesse[b.art] += laenge;
  if (b.art === 'c' && k.super === 2) { farbeUastc.push(id); farbeUastcBytes += laenge; }
  if (ktxKleinWeg(k) > 0) gekuerzt.set(id, ktxKleinWeg(k));
  if (b.grund) {
    const m = (k.kv.HGmittel ?? '').split(',').map(Number);
    if (m.length !== 3 || !m.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) { melde(id, `[4] ${wo}: Grundfarben-Karte ohne Farbmittel (HGmittel ${k.kv.HGmittel ?? 'fehlt'}): der dunkelste Lack würde nicht mehr angehoben, das Schiff stünde fleckig schwarz da — ${BAUEN}`); continue; }
    mitMittel++; mittelWerte.add(k.kv.HGmittel);
    erster ??= { id, buf: readFileSync(f), kv: k.kv };
  }
}
if (schlecht > 12) fail(`[3] … und ${schlecht - 12} weitere Zwillinge mit Mangel`);
say(`    ${gut} von ${inv.bilder.size} Zwillingen in Ordnung: ${mb(bytes)} MB (Deckel ${MAX_MB} MB; ihre WebP ${mb(webpBytes)} MB); Normal ${mb(groesse.n)} MB, Farbe ${mb(groesse.c)} MB, Daten ${mb(groesse.d)} MB`);
say(`    ${mitMittel} von ${grund} Grundfarben-Karten mit Farbmittel, ${mittelWerte.size} verschiedene Werte (Klinke ${MIN_MITTEL})`);
say(`    ${farbeUastc.length} Farbkarten als UASTC (ETC1S unter ${FARBE_UASTC_DB} dB, Klinke ${MIN_FARBE_UASTC}), ${mb(farbeUastcBytes)} MB`);
say(`    Normal-Karten zusammen ${mb(groesse.n)} MB (Deckel ${MAX_NORMAL_MB} MB, Rezept d3 mit RDO)`);
if (groesse.n > MAX_NORMAL_MB * 1048576) fail(`[3] die Normal-Karten wiegen zusammen ${mb(groesse.n)} MB, Deckel ${MAX_NORMAL_MB} MB: gebaut ohne RDO (Rezept n in scripts/build-hangar-ktx.mjs)? — ${BAUEN}`);
if (farbeUastc.length < MIN_FARBE_UASTC) fail(`[3] nur ${farbeUastc.length} Farbkarten als UASTC, Klinke ${MIN_FARBE_UASTC}: Farbkarten mit feiner Schrift sind auf ETC1S zurückgefallen (gebaut ohne die Messung des Rezepts d2?) — node scripts/build-hangar-ktx.mjs --basisu <pfad> --farbe-nachpruefen`);
if (bytes > MAX_MB * 1048576) fail(`[3] die Zwillinge wiegen zusammen ${mb(bytes)} MB, Deckel ${MAX_MB} MB (Repo und Image): neue Bilder kleiner bauen oder den Deckel mit Krisz heben`);
for (const g of gross.slice(0, 5)) fail(`[3] ${g} über ${MAX_DATEI_MB} MB: so groß wird kein Zwilling einer Karte bis 2048 px`);
if (mittelWerte.size < MIN_MITTEL && mitMittel >= MIN_MITTEL) fail(`[4] nur ${mittelWerte.size} verschiedene Farbmittel, Klinke ${MIN_MITTEL} — misst build-hangar-ktx noch am Bild?`);

/* ---------- [5] Viewer ---------- */
say('[5] Der ausgelieferte Viewer und sein Loader');
let naht = 0;
const VIEWER = join(DIST, 'assets', 'hangar-viewer.js');
const aufLf = (t) => t.replace(/\r\n/g, '\n');
if (!existsSync(VIEWER)) fail('[5] dist/assets/hangar-viewer.js fehlt');
else {
  // auf LF: Unter Windows (core.autocrlf) kommt dist/ mit CRLF, die Muster erwarten \n
  const src = aufLf(readFileSync(VIEWER, 'utf8'));
  const bau = /^export const KTX_BAU = '([^']+)';$/m.exec(src)?.[1];
  if (bau !== BAU) fail(`[5] der Viewer hängt Rezept ${bau ?? '(keins gefunden)'} an die URL, die Zwillinge tragen ${BAU}: nach einem Rezeptwechsel lüde der Browser ein Jahr lang die alten Dateien aus seinem Cache (KTX_BAU in assets/hangar-viewer.js und BAU in scripts/lib/hangar-ktx.mjs gehören zusammen)`);
  else naht++;
  // die gültigen Rezepte: der Viewer verwirft jede Datei eines anderen (28.11.2026, d2)
  const bauten = /^export const KTX_BAUTEN = \[([^\]]*)\];$/m.exec(src)?.[1]?.split(',').map((x) => x.trim().replace(/^'|'$/g, '')) ?? null;
  if (JSON.stringify(bauten) !== JSON.stringify(BAUTEN)) fail(`[5] der Viewer nimmt Zwillinge der Rezepte ${bauten ? bauten.join(', ') : '(KTX_BAUTEN nicht gefunden)'} an, gültig sind ${BAUTEN.join(', ')}: jede Datei eines fehlenden Rezepts käme aus dem WebP (KTX_BAUTEN in assets/hangar-viewer.js und BAUTEN in scripts/lib/hangar-ktx.mjs gehören zusammen)`);
  else naht++;
  // Ort und Fassung an der URL: am PC der ganze Zwilling mit dem Rezept, am
  // Telefon (KTX_TEL) die kleine Fassung mit Rezept und Kante
  const ort = /const KTX_ORT = KTX_TEL \? '([^']+)' : '([^']+)', KTX_V = KTX_TEL \? `\$\{KTX_BAU\}-\$\{KTX_KLEIN\}` : KTX_BAU;/.exec(src);
  const holt = /fetch\(`\$\{KTX_ORT\}\$\{id\}\.ktx2\?v=\$\{KTX_V\}`/.test(src);
  const ziel = holt ? ort?.[2] : null, zielKlein = holt ? ort?.[1] : null;
  if (ziel !== `/hangar/${KTX_ORDNER}/`) fail(`[5] der Viewer holt die Zwillinge von ${ziel ?? '(keine Stelle gefunden)'}, sie liegen unter /hangar/${KTX_ORDNER}/`);
  else naht++;
  if (zielKlein !== `/hangar/${KTX_KLEIN_ORDNER}/`) fail(`[5] der Viewer holt am Telefon die kleinen Fassungen von ${zielKlein ?? '(keine Stelle gefunden)'}, sie liegen unter /hangar/${KTX_KLEIN_ORDNER}/, oder ihre URL trägt Rezept und Kante nicht mehr (ändert sich die Kante, lüde der Browser sonst ein Jahr lang die alten Dateien): jedes Bild käme am Telefon aus dem WebP`);
  else naht++;
  const kante = Number(/^export const KTX_KLEIN = (\d+);$/m.exec(src)?.[1] ?? NaN), auto = Number(/TEX_PHONE_AUTO = (\d+),/.exec(src)?.[1] ?? NaN);
  if (kante !== KTX_KLEIN_MAX) fail(`[5] der Viewer nennt für die kleinen Fassungen ${Number.isFinite(kante) ? `${kante} px` : '(keine Kante gefunden)'}, gebaut sind sie bis ${KTX_KLEIN_MAX} px (KTX_KLEIN in assets/hangar-viewer.js und KTX_KLEIN_MAX in scripts/lib/hangar-ktx.mjs gehören zusammen)`);
  else naht++;
  if (auto !== KTX_KLEIN_MAX) fail(`[5] die Automatik am Telefon lädt ${Number.isFinite(auto) ? `${auto} px` : '(TEX_PHONE_AUTO nicht gefunden)'} Kante, die kleinen Fassungen tragen ${KTX_KLEIN_MAX} px: Darüber fehlten dem Telefon die Stufen (das Bild bliebe unschärfer als verlangt), darunter lüde es Stufen, die es nicht hochlädt`);
  else naht++;
  const pfad = /setTranscoderPath\('([^']+)'\)/.exec(src)?.[1];
  for (const n of ['basis_transcoder.js', 'basis_transcoder.wasm']) {
    if (!pfad || !existsSync(join(DIST, pfad, n))) fail(`[5] der Umwandler ${pfad ?? '(kein Pfad im Viewer)'}${n} liegt nicht in dist/: kein Zwilling ließe sich auspacken, jedes Bild käme aus dem WebP`);
    else naht++;
  }
  const lader = /import\('three\/addons\/(loaders\/KTX2Loader\.js)'\)/.exec(src)?.[1];
  if (!lader || !existsSync(join(DIST, 'vendor', 'three', 'addons', lader))) fail('[5] der Viewer lädt KTX2Loader nicht mehr von three/addons/loaders/, oder die Datei fehlt in dist/vendor/three/');
  else naht++;
  // ktxKv des Viewers liest eine Datei dieses Baus wie das Tor. Der Viewer
  // importiert three über die Import-Map der Seite; in Node gibt es die
  // nicht, darum wird nur die eine Funktion aus dem Quelltext gerufen.
  const fn = /^export function ktxKv\(buf\) \{\n[\s\S]*?\n\}\n/m.exec(src)?.[0];
  if (!fn) fail('[5] ktxKv steht nicht mehr als eigene Funktion im Viewer');
  else if (!erster) fail('[5] kein guter Zwilling mit Farbmittel da, an dem sich ktxKv prüfen ließe');
  else {
    try {
      const mod = await import(`data:text/javascript;base64,${Buffer.from(fn).toString('base64')}`);
      const ab = erster.buf.buffer.slice(erster.buf.byteOffset, erster.buf.byteOffset + erster.buf.byteLength);
      const kv = mod.ktxKv(ab);
      const anders = Object.keys(erster.kv).filter((key) => kv[key] !== erster.kv[key]);
      if (anders.length) fail(`[5] ktxKv des Viewers liest ktx/${erster.id}.ktx2 anders als das Tor (${anders.join(', ')})`);
      else naht++;
      if (Object.keys(mod.ktxKv(new ArrayBuffer(40))).length || Object.keys(mod.ktxKv(ab.slice(0, 90))).length) fail('[5] ktxKv des Viewers liest Schlüssel aus einer abgeschnittenen Datei');
      else naht++;
    } catch (e) { fail(`[5] ktxKv des Viewers läuft nicht (${e.message})`); }
  }
}
say(`    ${naht} von 11 Stellen in Ordnung`);

/* ---------- [6] Nahtstellen im Viewer ---------- */
say('[6] Nahtstellen im Viewer');
{
  const src = existsSync(VIEWER) ? aufLf(readFileSync(VIEWER, 'utf8')) : '';
  const ctrlFile = join(DIST, 'assets', 'hangar-overview.js');
  const ctrl = existsSync(ctrlFile) ? aufLf(readFileSync(ctrlFile, 'utf8')) : '';
  const V = 'dist/assets/hangar-viewer.js';
  const NAHT = [
    ['Zwilling zuerst gefragt', /const images = embeddedImages\(8, \(parser\) => shipTex\.count\(parser\), SMALL \? TEX_MAX : 0, ktxTwin\);/.test(src) && /const p = id === null \? bild\(\) : Promise\.resolve\(id\)\.then\(\(k\) => \(k \? twin\.load\(k, cap\) : null\)\)/.test(src),
      `${V}: embeddedImages() bekommt ktxTwin nicht mehr oder fragt den Zwilling nicht mehr zuerst: jede Textur kommt aus dem WebP und liegt unkomprimiert bei der Grafikkarte`],
    ['ohne Zwilling das WebP', /if \(!z\) return bild\(\);/.test(src) && /ktxStat\.miss\+\+;[\s\S]{0,260}?return null;/.test(src),
      `${V}: fehlt ein Zwilling, lädt der Viewer nicht mehr das WebP an seiner Stelle (oder zählt ihn nicht mehr): das Material bliebe ohne diese Karte`],
    ['Ladebalken und Farbmittel aus der Datei', /if \(pooled\) count\?\.\(z\.webp\);\s*if \(mean && colour\.has\(i\)\) t\.userData\.mean = z\.mean;/.test(src) && /webp: Number\(kv\.HGwebp\) \|\| 0, mean: /.test(src),
      `${V}: der Zwilling meldet dem Ladebalken die Bytes seines WebP nicht mehr oder trägt sein Farbmittel nicht mehr an die Textur: der Balken bliebe stehen, oder der dunkelste Lack würde nicht mehr angehoben`],
    ['Merkmale des Bildes am Zwilling', /const t = dress\(z\.t\);/.test(src) && /const dress = \(t\) => \{\s*if \(def\.extras && typeof def\.extras === 'object'\) Object\.assign\(t\.userData, def\.extras\);/.test(src),
      `${V}: der Zwilling bekommt die Merkmale seines Bildes nicht mehr (images[].extras, etwa neutral): eine neutrale Karte gälte als echte, und ihr Farbmittel dunkelte das Material ab`],
    ['am Telefon nur in der Automatik ohne Deckel, mit ?bilder=webp aus', /const KTX_TEL = SMALL && !FORCED && !opts\.cap;/.test(src) && /const KTX_AN = \(!SMALL \|\| KTX_TEL\) && opts\.bilder !== 'webp' && !!globalThis\.crypto\?\.subtle;/.test(src) && /const BILDER = new URLSearchParams\(location\.search\)\.get\('bilder'\);/.test(ctrl) && /pad: BODEN, bilder: BILDER,/.test(ctrl) && /cap: deckel,/.test(ctrl),
      `${V} oder dist/assets/hangar-overview.js: am Telefon laufen die Zwillinge auch unter einem Deckel des Wächters oder mit gewählter Stufe (die leichte Ansicht, die auf Krisz' iPhone steht, wäre nicht mehr der unveränderte Weg zurück), oder ?bilder=webp stellt den Weg nicht mehr ab (Vergleich beider Wege) (15.11.2026)`],
    ['am Telefon zwei Worker', /\.setWorkerLimit\(KTX_TEL \? 2 : Math\.max\(2, Math\.min\(4, \(navigator\.hardwareConcurrency \|\| 4\) - 1\)\)\)/.test(src),
      `${V}: am Telefon startet der Loader der Zwillinge wieder bis zu vier Worker, jeder mit seinem eigenen Umwandler im Arbeitsspeicher (15.11.2026: zwei)`],
    ['nur mit BC7 oder ASTC', /if \(!\(L\.workerConfig\.bptcSupported \|\| L\.workerConfig\.astcSupported\)\) \{ L\.dispose\(\); throw new Error\(/.test(src),
      `${V}: der Viewer verlangt für die Zwillinge kein BC7 oder ASTC mehr: ohne ein solches Format packt der Umwandler nach RGBA aus, nichts ist gewonnen und das Laden dauert länger`],
    ['Schlüssel vor dem Umwandeln gelesen', /const kv = ktxKv\(buf\);\s*if \(!KTX_BAUTEN\.includes\(kv\.HGbau\)\) throw[^\n]*\n\s*stage = 'Umwandeln';\s*const t = await ktxWandle\(L, buf\);/.test(src),
      `${V}: die Schlüssel des Zwillings werden nicht mehr gelesen, bevor der Puffer zum Umwandler geht (danach ist er leer), oder das Rezept wird nicht mehr verglichen`],
    ['Mip-Stufen nach dem Hochladen frei, mit Falle', /Object\.defineProperty\(mm, 'data', \{ get: ask, configurable: true \}\)/.test(src) && /\(isBitmap\(t\.source\?\.data\) \|\| t\.isCompressedTexture\)\) return;/.test(src),
      `${V}: die Bytes einer komprimierten Textur bleiben nach dem Hochladen im Arbeitsspeicher (freeImages, noteTextures), oder die Falle meldet einen späteren Leser nicht mehr`],
    ['Sampler ohne Mips lädt nur die größte Stufe', /if \(t\.isCompressedTexture && t\.mipmaps\.length > 1 && \(t\.minFilter === THREE\.LinearFilter \|\| t\.minFilter === THREE\.NearestFilter\)\) t\.mipmaps = \[t\.mipmaps\[0\]\];/.test(src),
      `${V}: eine komprimierte Textur, deren Sampler keine Mip-Stufen liest, lädt wieder alle hoch: ein Drittel mehr Grafikspeicher für diese Karten`],
    // seit 03.12.2026 (Handy-Halle) mit dem Deckel des Loaders (kante, nie über TEX_MAX: cap in embeddedImages);
    // vorgeführt rot mit deckel = kante und mit cap = kante || max: „[6] … gehen die großen Mip-Stufen … wieder zur Grafikkarte“
    // (nur noch diese Form: die alte mit TEX_MAX allein ließe den Deckel der Halle fallen, cubic zu PR #526;
    // vorgeführt rot mit der alten Form, und „Zwilling zuerst gefragt“ mit twin.load(k) ohne cap)
    ['niedrige Stufe ohne die großen Stufen', /const deckel = kante \|\| TEX_MAX;\s*if \(deckel\) while \(t\.mipmaps\.length > 1 && Math\.max\(t\.mipmaps\[0\]\.width, t\.mipmaps\[0\]\.height\) > deckel\) t\.mipmaps\.shift\(\);/.test(src)
      && /const cap = max && kante \? Math\.min\(max, kante\) : max;/.test(src),
      `${V}: in der niedrigen Stufe oder unter dem Deckel eines Loaders (die Halle am Telefon, HALL_TEL_KANTE) gehen die großen Mip-Stufen der Zwillinge wieder zur Grafikkarte: viermal so viel Grafikspeicher wie mit dem verkleinerten WebP (03.12.2026)`],
    ['Wächter des Umwandlers', Number(/const KTX_STILL_S = (\d+);/.exec(src)?.[1] ?? NaN) <= 30 && /if \(\+\+ktxWach\.still >= KTX_STILL_S\) ktxTot\(/.test(src) && /L\.parse\(buf, \(t\) => fertig\(ja, t\), \(e\) => fertig\(nein, e\)\);/.test(src)
      && /ktxLoader = Promise\.resolve\(null\);[\s\S]{0,260}?for \(const nein of offen\) nein\(new Error\(why\)\);/.test(src),
      `${V}: antwortet der Umwandler nicht (Worker scheitert beim Start), wartet der Viewer wieder ohne Ende auf ihn, statt nach höchstens 30 s auf das WebP zurückzufallen: der Hangar bliebe beim Laden stehen`],
    // Die drei folgenden kamen mit dem Review zu PR #361 (13.11.2026). Über
    // eine Leitung mit 16 Mbit/s stellte die erste Fassung des Wächters den
    // Weg nach 15 s ab, obwohl nichts kaputt war: Der Umwandler stand hinter
    // Hunderten von Zwillingen in der Schlange. 451 Bilder kamen aus dem
    // WebP, der Rest lief danach doch noch durch den Umwandler.
    ['Umwandler zuerst angefordert, Wächter zählt erst danach', /L\.init\(\)\.then\(\(\) => \{ ktxWach\.bereit = true; \}, \(e\) => ktxTot\(/.test(src) && /if \(!ktxWach\.bereit\) return;\s*if \(ktxWach\.fertig !== ktxWach\.gesehen\)/.test(src) && /\n  if \(KTX_AN\) ktxStart\(\);\n/.test(src),
      `${V}: der Umwandler wird nicht mehr vor den Bildern angefordert, oder der Wächter zählt schon, bevor er angekommen ist: über eine langsame Leitung stellt der Wächter die komprimierten Texturen ab, obwohl nichts kaputt ist (16 Mbit/s: nach 15 s, 451 Bilder aus dem WebP)`],
    ['das Aus gilt für alles', /if \(ktxWach\.aus\) return;\s*ktxWach\.aus = true;/.test(src) && /ktxWach\.ab\.abort\(\);/.test(src) && /credentials: 'same-origin', signal: ktxWach\.ab\.signal \}\);/.test(src) && /if \(ktxWach\.aus\) \{ nein\(new Error\(/.test(src),
      `${V}: nach dem Aus laden Zwillinge weiter, oder ein Bild geht noch an den abgestellten Loader: der Wächter stellt jede Sekunde neu ab, Bilder laden doppelt, und ein Teil der Texturen kommt doch noch komprimiert an`],
    ['Loader beim Abbau frei, auch bei spätem Start', /ktxTot\('der Hangar ist abgebaut', false\);\s*draco\.dispose\(\);/.test(src) && /alt\?\.then\(ktxFrei\)/.test(src) && /L\.setWorkerLimit\(0\);\s*L\.dispose\(\);\s*L\.transcoderPending\?\.then\(\(\) => \{ L\.workerPool\.dispose\(\); if \(L\.workerSourceURL\) URL\.revokeObjectURL\(L\.workerSourceURL\); \}\)/.test(src),
      `${V}: der Viewer gibt den Loader der Zwillinge beim Abbau nicht mehr frei, oder ein Start, der erst nach der Freigabe fertig wird, legt wieder Worker an und wandelt die wartenden Bilder um`],
  ];
  const gutN = NAHT.filter((l) => l[1]).length;
  say(`    ${gutN} von ${NAHT.length} Nahtstellen${gutN === NAHT.length ? '' : `, fehlt: ${NAHT.filter((l) => !l[1]).map((l) => l[0]).join(', ')}`}`);
  for (const [, ok, msg] of NAHT) if (!ok) fail(`[6] ${msg}${/\(\d\d\.\d\d\.\d{4}[^)]*\)$/.test(msg) ? '' : ' (13.11.2026)'}`);
}

/* ---------- [7] Umwandler ohne Code aus Zeichenketten ---------- */
say('[7] Der ausgelieferte Umwandler läuft ohne Code aus Zeichenketten und wandelt wie der unveränderte');
let mein = null;   // der ausgelieferte Umwandler, auch für [8]
{
  const ORT = join(DIST, 'vendor', 'three', 'addons', 'libs', 'basis'), QUELLE = join(ROOT, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'basis');
  const jsF = join(ORT, 'basis_transcoder.js'), wasmF = join(ORT, 'basis_transcoder.wasm');
  if (!existsSync(jsF) || !existsSync(wasmF)) fail('[7] basis_transcoder.js oder .wasm fehlt in dist/vendor/three/addons/libs/basis/');
  else if (!existsSync(join(QUELLE, 'basis_transcoder.js'))) fail('[7] node_modules/three fehlt: erst `npm ci`, dann prüfen (der Vergleich braucht den unveränderten Umwandler)');
  else {
    const glue = readFileSync(jsF, 'utf8'), wasm = readFileSync(wasmF);
    // statisch: keine der Stellen, an denen embind Code aus einer Zeichenkette baut
    const stellen = [...glue.matchAll(/newFunc\(Function\b|\bnew Function\(|\beval\(/g)].length;
    if (stellen) fail(`[7] dist/vendor/three/addons/libs/basis/basis_transcoder.js baut an ${stellen} Stelle(n) Code aus einer Zeichenkette (newFunc(Function, …), new Function, eval): die Richtlinie der Seite verbietet das, der Umwandler startete im Browser nicht (benannte Korrektur in scripts/verify-vendor-three.mjs, PATCHED)`);
    // Proben: je Art gleichmäßig über die sortierten Kennungen
    const proben = [];
    const alsUastc = new Set(farbeUastc);
    for (const art of ['n', 'c', 'd', 'cu']) {
      const ids = art === 'cu' ? [...alsUastc].sort() : [...inv.bilder].filter(([id, b]) => b.art === art && !alsUastc.has(id) && existsSync(join(ZIEL, `${id}.ktx2`))).map(([id]) => id).sort();
      const schritt = Math.max(1, Math.floor(ids.length / MIN_PROBEN));
      for (let i = 0; i < ids.length && proben.filter((x) => x.art === art).length < MIN_PROBEN; i += schritt) proben.push({ art, id: ids[i] });
    }
    let ihr = null;
    try { mein = await basisStart(glue, wasm, { zeichenketten: false }); }
    catch (e) { fail(`[7] der ausgelieferte Umwandler startet nicht ohne Code aus Zeichenketten (${String(e?.message ?? e).slice(0, 240)}): unter der Richtlinie der Seite antwortete kein Worker, und jedes Bild käme nach der Frist des Wächters aus dem WebP`); }
    try { ihr = await basisStart(readFileSync(join(QUELLE, 'basis_transcoder.js'), 'utf8'), readFileSync(join(QUELLE, 'basis_transcoder.wasm')), { zeichenketten: true }); }
    catch (e) { fail(`[7] der unveränderte Umwandler aus node_modules/three startet nicht (${String(e?.message ?? e).slice(0, 200)}): der Vergleich ist nicht möglich`); }
    let gleich = 0, laeufe = 0;
    const anders = [];
    if (mein && ihr) {
      for (const { art, id } of proben) {
        const buf = readFileSync(join(ZIEL, `${id}.ktx2`));
        for (const [name, format] of Object.entries(BASIS_FORMATE)) {
          laeufe++;
          try {
            const a = mein.wandle(buf, format), b = ihr.wandle(buf, format);
            if (a.sha === b.sha && a.bytes === b.bytes && a.stufen === b.stufen && a.bytes > 0) gleich++;
            else anders.push(`ktx/${id}.ktx2 nach ${name}: ${a.bytes} Bytes ${a.sha.slice(0, 12)}, unverändert ${b.bytes} Bytes ${b.sha.slice(0, 12)}`);
          } catch (e) { anders.push(`ktx/${id}.ktx2 (${art}) nach ${name}: ${String(e?.message ?? e).slice(0, 160)}`); }
        }
      }
      for (const z of anders.slice(0, 5)) fail(`[7] der ausgelieferte Umwandler wandelt anders als der unveränderte: ${z}`);
      if (anders.length > 5) fail(`[7] … und ${anders.length - 5} weitere Abweichungen`);
      for (const art of ['n', 'c', 'd', 'cu']) {
        const n = proben.filter((x) => x.art === art).length;
        if (n < MIN_PROBEN) fail(`[7] nur ${n} Proben der Art ${art} (Klinke ${MIN_PROBEN})`);
      }
    }
    say(`    ${proben.length} Zwillinge (je Art ${MIN_PROBEN} verlangt) nach ${Object.keys(BASIS_FORMATE).join(' und ')}: ${gleich} von ${laeufe} Ergebnissen bitgleich mit dem unveränderten Umwandler, ${stellen} Stellen mit Code aus Zeichenketten`);
  }
}

/* ---------- [8] Kleine Fassungen fürs Telefon ---------- */
say('[8] Kleine Fassungen fürs Telefon');
{
  const BAUEN_KLEIN = 'node scripts/build-hangar-ktx-klein.mjs baut sie (läuft in npm run build vor Astro), dann neu bauen';
  const klDa = existsSync(KLEIN) ? readdirSync(KLEIN) : [];
  const zw = da.filter((n) => KTX_NAME.test(n)), zwSet = new Set(zw), klSet = new Set(klDa);
  const klFehlt = zw.filter((n) => !klSet.has(n)), klFremd = klDa.filter((n) => !zwSet.has(n));
  for (const n of klFehlt.slice(0, 8)) fail(`[8] ${KTX_KLEIN_ORDNER}/${n} fehlt: das Telefon lüde dieses Bild still aus dem WebP, viermal so schwer bei der Grafikkarte`);
  if (klFehlt.length) fail(`[8] ${klFehlt.length} kleine Fassung${klFehlt.length === 1 ? '' : 'en'} fehl${klFehlt.length === 1 ? 't' : 'en'} — ${BAUEN_KLEIN}`);
  for (const n of klFremd.slice(0, 5)) fail(`[8] ${KTX_KLEIN_ORDNER}/${n} gehört zu keinem Zwilling`);
  if (klFremd.length) fail(`[8] ${klFremd.length} Datei${klFremd.length === 1 ? '' : 'en'} in ${KTX_KLEIN_ORDNER}/ ohne Zwilling — ${BAUEN_KLEIN} (der Lauf räumt sie weg)`);
  // Byte für Byte, was ktxKlein aus dem Zwilling macht. Hier werden beide
  // Ordner ganz gelesen (gut 600 MB, wenige Sekunden): Ein Kopf allein sagte
  // nicht, dass die Stufen darin die des Zwillings sind.
  let gleich = 0, anders = 0, klBytes = 0, klGekuerzt = 0, zuGross = 0;
  for (const n of zw) {
    if (!klSet.has(n)) continue;
    const gross = readFileSync(join(ZIEL, n)), klein = readFileSync(join(KLEIN, n));
    klBytes += klein.length;
    let soll = null, warum = '';
    try { soll = ktxKlein(gross, KTX_KLEIN_MAX); } catch (e) { warum = `ktxKlein kann den Zwilling nicht kürzen (${e.message})`; }
    if (soll && soll !== gross) klGekuerzt++;
    const k = soll && soll.equals(klein) ? ktxKopf(klein.subarray(0, ANFANG), klein.length) : null;
    if (k && Math.max(k.breite, k.hoehe) > KTX_KLEIN_MAX) { zuGross++; warum = `${k.breite} x ${k.hoehe}, über ${KTX_KLEIN_MAX} px`; }
    if (soll && soll.equals(klein) && !warum) { gleich++; continue; }
    if (++anders <= 8) fail(`[8] ${KTX_KLEIN_ORDNER}/${n} ist nicht, was ktxKlein aus ${KTX_ORDNER}/${n} macht (${warum || `${klein.length} Bytes, erwartet ${soll.length}${klein.length === soll.length ? ', Inhalt weicht ab' : ''}`}) — ${BAUEN_KLEIN}`);
  }
  if (anders > 8) fail(`[8] … und ${anders - 8} weitere kleine Fassungen weichen ab`);
  say(`    ${gleich} von ${zw.length} kleinen Fassungen Byte für Byte wie aus ihrem Zwilling gekürzt (bis ${KTX_KLEIN_MAX} px; ${klGekuerzt} gekürzt, Klinke ${MIN_GEKUERZT}; ${zw.length - klGekuerzt} waren schon klein), ${klFremd.length} fremde Dateien; ${mb(klBytes)} MB (Deckel ${MAX_KLEIN_MB} MB)`);
  if (klGekuerzt < MIN_GEKUERZT && zw.length >= MIN_BILDER) fail(`[8] nur ${klGekuerzt} Zwillinge werden gekürzt, Klinke ${MIN_GEKUERZT} — kürzt ktxKlein noch (KTX_KLEIN_MAX ${KTX_KLEIN_MAX} px)? Ungekürzt lüde das Telefon die ganzen Dateien`);
  if (klBytes > MAX_KLEIN_MB * 1048576) fail(`[8] die kleinen Fassungen wiegen zusammen ${mb(klBytes)} MB, Deckel ${MAX_KLEIN_MB} MB (Image): Ursache klären, nicht den Deckel heben`);
  // Trägt eine gekürzte Datei dasselbe Bild? Der ausgelieferte Umwandler
  // wandelt sie in die Formate eines Telefons um; jede Stufe muss bitgleich
  // mit derselben Stufe des Zwillings sein. Proben je Art gleichmäßig über
  // die sortierten Kennungen der gekürzten.
  if (!mein) fail('[8] der ausgelieferte Umwandler läuft nicht ([7]): ob eine gekürzte Datei dasselbe Bild trägt, ließ sich nicht prüfen');
  else {
    let laeufe = 0, gut8 = 0;
    const schief = [], jeArt = { n: 0, c: 0, d: 0 };
    for (const art of ['n', 'c', 'd']) {
      const ids = [...gekuerzt.keys()].filter((id) => inv.bilder.get(id)?.art === art && klSet.has(`${id}.ktx2`)).sort();
      const schritt = Math.max(1, Math.floor(ids.length / MIN_PROBEN));
      for (let i = 0; i < ids.length && jeArt[art] < MIN_PROBEN; i += schritt) {
        const id = ids[i], weg = gekuerzt.get(id);
        const gross = readFileSync(join(ZIEL, `${id}.ktx2`)), klein = readFileSync(join(KLEIN, `${id}.ktx2`));
        jeArt[art]++;
        for (const [name, format] of Object.entries(BASIS_FORMATE_TELEFON)) {
          laeufe++;
          try {
            const a = mein.wandle(klein, format), b = mein.wandle(gross, format, weg);
            if (a.sha === b.sha && a.bytes === b.bytes && a.stufen === b.stufen && a.bytes > 0 && Math.max(a.breite, a.hoehe) <= KTX_KLEIN_MAX) gut8++;
            else schief.push(`${KTX_KLEIN_ORDNER}/${id}.ktx2 nach ${name}: ${a.stufen} Stufen, ${a.bytes} Bytes ${a.sha.slice(0, 12)}; dieselben Stufen des Zwillings: ${b.stufen}, ${b.bytes} Bytes ${b.sha.slice(0, 12)}`);
          } catch (e) { schief.push(`${KTX_KLEIN_ORDNER}/${id}.ktx2 (${art}) nach ${name}: ${String(e?.message ?? e).slice(0, 160)}`); }
        }
      }
      if (jeArt[art] < MIN_PROBEN) fail(`[8] nur ${jeArt[art]} gekürzte Proben der Art ${art} (Klinke ${MIN_PROBEN})`);
    }
    for (const z of schief.slice(0, 5)) fail(`[8] eine gekürzte Fassung trägt nicht dasselbe Bild wie ihr Zwilling: ${z} — ktxKlein in scripts/lib/hangar-ktx.mjs kürzt falsch`);
    if (schief.length > 5) fail(`[8] … und ${schief.length - 5} weitere Abweichungen`);
    say(`    ${jeArt.n + jeArt.c + jeArt.d} gekürzte Fassungen (je Art ${MIN_PROBEN} verlangt) nach ${Object.keys(BASIS_FORMATE_TELEFON).join(', ')}: ${gut8} von ${laeufe} Ergebnissen bitgleich mit denselben Stufen des Zwillings`);
  }
}

/* ---------- [9] Volles Texturbudget der großen Schiffe ---------- */
say('[9] Große Schiffe mit vollem Texturbudget');
{
  const schiffe = Object.keys(VOLL_TEX);
  const kanten = new Map(schiffe.map((s) => [`ships/${s}.glb`, []]));
  for (const b of inv.bilder.values()) {
    if (b.art !== 'c') continue;
    let m;
    for (const f of b.in) {
      if (!kanten.has(f)) continue;
      m ??= webpMass(b.lies(32));
      if (m) kanten.get(f).push(Math.max(m[0], m[1]));
    }
  }
  const zeilen = [], gesichert = [];
  for (const s of schiffe) {
    const k = kanten.get(`ships/${s}.glb`), soll = VOLL_KANTE[s];
    const groesste = k.length ? Math.max(...k) : 0;
    if (!soll) { fail(`[9] ${s} steht in VOLL_TEX ohne Klinke in VOLL_KANTE (verify-hangar-ktx.mjs): Kante und Zahl seiner größten Farbkarten aus dem Bau eintragen`); continue; }
    const [px, n] = soll, ist = k.filter((x) => x >= px).length;
    if (px > 512) gesichert.push(s);
    zeilen.push(`${s} ${ist}/${n} mit ${px} px`);
    if (!k.length) fail(`[9] ships/${s}.glb: keine Farbkarte im Bestand (GLB fehlt?)`);
    else if (ist < n) fail(`[9] ships/${s}.glb: ${ist} Farbkarten mit ${px} px, Klinke ${n} (größte ${groesste} px) — das Schiff fiel beim Bau auf eine Sparstufe gegen die 16 MB; mit build-hangar-alle.mjs --only ${s} --redo neu bauen`);
  }
  for (const s of Object.keys(VOLL_KANTE)) if (!Object.hasOwn(VOLL_TEX, s)) fail(`[9] Klinke für ${s} in VOLL_KANTE, das Schiff steht nicht mehr in VOLL_TEX: Klinke streichen`);
  // Budget im Manifest: bei Idris-M, Idris-P, Perseus und Centaurus ändert
  // eine Sparstufe keine Kante (ihre Quellen haben höchstens 512 px), nur
  // Kantenbudget oder Qualität. Beides schreibt der Bau ins Manifest
  // (budget.tex, budget.q); ein Schiff in VOLL_TEX trägt das volle
  // Kantenbudget und keine abgesenkte Qualität (CodeRabbit auf PR #500).
  const manifest = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'hangar-assets.json'), 'utf8'));
  let budgetGut = 0;
  for (const s of schiffe) {
    const bud = manifest.ships?.[s]?.budget;
    if (!bud) fail(`[9] ${s}: das Manifest (src/data/hangar-assets.json) nennt kein Budget, ob das Schiff mit vollem Texturbudget gebaut ist, bleibt offen`);
    else if (bud.q != null) fail(`[9] ${s}: das Manifest nennt Qualität ${bud.q} (budget.q), das Schiff fiel beim Bau auf eine Sparstufe gegen die 16 MB; mit build-hangar-alle.mjs --only ${s} --redo neu bauen`);
    else if (bud.tex !== VOLL_BUDGET_TEX) fail(`[9] ${s}: das Manifest nennt ein Kantenbudget von ${bud.tex} px (budget.tex), voll sind ${VOLL_BUDGET_TEX} px; mit build-hangar-alle.mjs --only ${s} --redo neu bauen`);
    else budgetGut++;
  }
  say(`    ${schiffe.length} Schiffe in VOLL_TEX (Klinke ${MIN_VOLL}): ${zeilen.join(', ')}`);
  say(`    gegen einen Rückfall auf 512 px gesichert: ${gesichert.length} (${gesichert.join(', ')}), auf 256 px: ${zeilen.length}; Budget im Manifest voll (${VOLL_BUDGET_TEX} px, ohne budget.q): ${budgetGut} von ${schiffe.length}`);
  if (schiffe.length < MIN_VOLL) fail(`[9] nur ${schiffe.length} Schiffe in VOLL_TEX (scripts/lib/hangar-texturbudget.mjs), Klinke ${MIN_VOLL}`);
}

/* ---------- [10] Schärfere Schiffskarten mit 2.048 px ---------- */
say('[10] Schärfere Schiffskarten (2.048 px, nach dem Stehen)');
{
  const GROSS = join(HANGAR, KTX_GROSS_ORDNER), LISTE = join(HANGAR, KTX_GROSS_LISTE);
  const BAUEN_GROSS = 'node scripts/build-hangar-ktx-gross.mjs (Kopf des Skripts; die volle Stufe braucht die Spieldaten auf Krisz\' PC), dann neu bauen';
  let liste = null;
  try { liste = JSON.parse(readFileSync(LISTE, 'utf8')); } catch (e) { fail(`[10] ${KTX_GROSS_LISTE} fehlt in dist/hangar/ oder ist kein JSON (${e.message.slice(0, 80)}): der Viewer kennte keine schärfere Karte — ${BAUEN_GROSS}`); }
  const ids = Array.isArray(liste?.ids) ? liste.ids : [];
  if (liste && (liste.kante !== KTX_GROSS_KANTE || !Array.isArray(liste.ids))) fail(`[10] ${KTX_GROSS_LISTE}: kante ${liste.kante}, erwartet ${KTX_GROSS_KANTE}, und ids als Liste`);
  const kaputt = ids.filter((x) => typeof x !== 'string' || !/^[0-9a-f]{16}$/.test(x));
  if (kaputt.length) fail(`[10] ${KTX_GROSS_LISTE}: ${kaputt.length} Einträge sind keine Kennung (16 Hex), etwa ${String(kaputt[0]).slice(0, 40)}`);
  if (ids.some((x, i) => i && ids[i - 1] >= x)) fail(`[10] ${KTX_GROSS_LISTE}: die Kennungen stehen nicht sortiert und eindeutig (der Bau schreibt sie so; eine doppelte hieße eine Datei zu viel oder zu wenig)`);
  const daG = existsSync(GROSS) ? readdirSync(GROSS) : [];
  const gSet = new Set(daG), lSet = new Set(ids);
  const gFehlt = ids.filter((id) => !gSet.has(`${id}.ktx2`)), gFremd = daG.filter((n) => !KTX_NAME.test(n) || !lSet.has(n.slice(0, 16)));
  for (const id of gFehlt.slice(0, 5)) fail(`[10] ${KTX_GROSS_ORDNER}/${id}.ktx2 fehlt, die Liste nennt sie: der Viewer fragte sie ab und bekäme 404 — ${BAUEN_GROSS}`);
  if (gFehlt.length > 5) fail(`[10] … und ${gFehlt.length - 5} weitere fehlen`);
  for (const n of gFremd.slice(0, 5)) fail(`[10] ${KTX_GROSS_ORDNER}/${n} steht nicht in der Liste (oder ist keine Fassung <16 Hex>.ktx2): Repo und Image trügen sie umsonst`);
  // Anlass jeder Fassung: eine Farbkarte, die ein Schiff jetzt trägt, mit
  // 512 oder 1.024 px, und ihr Zwilling ist in Ordnung ([2], [3]).
  // Verliert eine Karte ihr Schiff (Neubau), ist ihre Fassung ein Zombie.
  const schiffsKarte = (b) => b && b.art === 'c' && [...b.in].some((f) => f.startsWith('ships/'));
  let gutG = 0, gBytes = 0, uastcG = 0, schlechtG = 0;
  const abgleich = [], proben = [];
  const meldeG = (t) => { if (++schlechtG <= 10) fail(t); };
  const stufenVon = (w, h) => Math.floor(Math.log2(Math.max(w, h))) + 1;
  for (const id of ids) {
    if (!gSet.has(`${id}.ktx2`)) continue;
    const f = join(GROSS, `${id}.ktx2`), wo = `${KTX_GROSS_ORDNER}/${id}.ktx2`, b = inv.bilder.get(id);
    if (!schiffsKarte(b)) { meldeG(`[10] ${wo}: ${b ? `das Bild ist ${b.art === 'c' ? 'keine Karte eines Schiffs mehr' : `eine Karte der Art ${b.art}`}` : 'kein GLB benutzt dieses Bild mehr'} — die Fassung hat ihren Anlass verloren (Zombie): node scripts/build-hangar-ktx-gross.mjs --uebernehmen räumt sie weg, dann neu bauen`); continue; }
    const mass = webpMass(b.lies(32));
    const laenge = statSync(f).size, k = ktxKopf(dateiAnfang(f, ANFANG), laenge);
    const e = mass ? Math.max(mass[0], mass[1]) : 0;
    const psnr = k ? psnrWert(k.kv.HGpsnr) : null, ab = k ? psnrWert(k.kv.HGabgleich) : null;
    const mangel =
      !k ? `keine lesbare KTX2-Datei (${laenge} Bytes)`
      : !mass ? 'das WebP der Karte hat keinen lesbaren Kopf'
      : !(e === 1024 || e === 512) ? `die Karte trägt ${e} px; eine schärfere Fassung bekommen nur Karten mit 1.024 oder 512 px`
      : k.vkFormat !== 0 ? `vkFormat ${k.vkFormat} statt 0 (Basis)`
      : Math.max(k.breite, k.hoehe) !== KTX_GROSS_KANTE ? `${k.breite} x ${k.hoehe}, an der längeren Kante verlangt ${KTX_GROSS_KANTE} px`
      : k.breite * mass[1] !== k.hoehe * mass[0] ? `${k.breite} x ${k.hoehe}, die Karte ist ${mass[0]} x ${mass[1]}: anderes Seitenverhältnis, also ein anderes Bild`
      : k.stufen !== stufenVon(k.breite, k.hoehe) ? `${k.stufen} Mip-Stufen, erwartet ${stufenVon(k.breite, k.hoehe)}`
      : k.ebenen.some((x) => x.len < 1) ? 'eine Mip-Stufe ist leer'
      // Kopf, Stufenliste, DFD, KVD und SGD stehen vor den Stufen (ktxMitKv); eine Stufe darin trüge kein Bild (Review von #510)
      : k.ebenen.some((x) => x.off < Math.max(80 + 24 * k.stufen, k.dfdOff + k.dfdLen, k.kvdOff + k.kvdLen, k.sgdOff + k.sgdLen)) ? 'eine Mip-Stufe beginnt vor dem Ende von Kopf, Stufenliste, DFD, KVD oder SGD'
      : !BAUTEN.includes(k.kv.HGbau) ? `Rezept ${k.kv.HGbau ?? 'fehlt'}, gültig sind ${BAUTEN.join(', ')}: der Viewer verwürfe sie`
      : k.kv.HGart !== 'c' ? `Art ${k.kv.HGart ?? 'fehlt'} statt c: der Viewer verwürfe sie`
      : ![1, 2].includes(k.super) ? `Superkompression ${k.super}, für Farbe 1 oder 2`
      : k.super === 2 && !uastcBegruendet(k.kv) ? `UASTC ohne Anlass (HGpsnr ${k.kv.HGpsnr ?? 'fehlt'}, nur unter ${FARBE_UASTC_DB} dB)`
      : k.super === 1 && psnr !== null ? `HGpsnr ${k.kv.HGpsnr} an einer Datei als ETC1S`
      : !Number.isFinite(ab) || ab < GROSS_MIN_DB ? `HGabgleich ${k.kv.HGabgleich ?? 'fehlt'}: der Bau hat nicht belegt, dass sie verkleinert die Karte trifft (mindestens ${GROSS_MIN_DB} dB)`
      : null;
    if (mangel) { meldeG(`[10] ${wo}: ${mangel} — ${BAUEN_GROSS}`); continue; }
    gutG++; gBytes += laenge; abgleich.push(ab);
    if (k.super === 2) uastcG++;
    if (existsSync(join(ZIEL, `${id}.ktx2`))) proben.push({ id, stufe: Math.round(Math.log2(KTX_GROSS_KANTE / e)), uastc: k.super === 2 });
  }
  if (schlechtG > 10) fail(`[10] … und ${schlechtG - 10} weitere Fassungen mit Mangel`);
  // Abdeckung: wie viele Farbkarten der Schiffe mit 1.024 px eine Fassung haben
  let karten1024 = 0, mit1024 = 0;
  for (const [id, b] of inv.bilder) {
    if (!schiffsKarte(b)) continue;
    const m = webpMass(b.lies(32));
    if (m && Math.max(m[0], m[1]) === 1024) { karten1024++; if (lSet.has(id)) mit1024++; }
  }
  const sAb = abgleich.slice().sort((x, y) => x - y), q = (fr) => (sAb.length ? sAb[Math.floor(fr * (sAb.length - 1))].toFixed(1) : '-');
  say(`    ${ids.length} Fassungen in der Liste (Klinke ${MIN_GROSS}), ${gutG} in Ordnung, ${gFehlt.length} fehlen, ${gFremd.length} ohne Eintrag; ${uastcG} als UASTC; ${mb(gBytes)} MB (Deckel ${MAX_GROSS_MB} MB); Abgleich mit der Karte schwächste ${q(0)} dB, 10 % ${q(0.1)} dB, Median ${q(0.5)} dB`);
  say(`    ${mit1024} von ${karten1024} Farbkarten der Schiffe mit 1.024 px haben eine Fassung mit ${KTX_GROSS_KANTE} px (Klinke ${MIN_GROSS_1024}); Zwillinge und Fassungen zusammen ${mb(bytes + gBytes)} MB (Deckel ${MAX_MB} MB, Repo und Image)`);
  if (ids.length < MIN_GROSS) fail(`[10] nur ${ids.length} schärfere Fassungen in der Liste, Klinke ${MIN_GROSS} — ${BAUEN_GROSS}`);
  if (mit1024 < MIN_GROSS_1024) fail(`[10] nur ${mit1024} Farbkarten der Schiffe mit 1.024 px haben eine Fassung mit ${KTX_GROSS_KANTE} px, Klinke ${MIN_GROSS_1024}: nach einem Neubau der Schiffe fehlen sie den neuen Karten — ${BAUEN_GROSS}`);
  if (gBytes > MAX_GROSS_MB * 1048576) fail(`[10] die schärferen Fassungen wiegen zusammen ${mb(gBytes)} MB, Deckel ${MAX_GROSS_MB} MB (Krisz' Ja vom 29.11.2026 galt bis +380 MB): Ursache klären oder den Deckel mit Krisz heben`);
  if (bytes + gBytes > MAX_MB * 1048576) fail(`[10] Zwillinge und schärfere Fassungen wiegen zusammen ${mb(bytes + gBytes)} MB, Deckel ${MAX_MB} MB (Repo und Image)`);
  // Bild: Die Stufe einer Fassung in der Größe der Karte, mit dem
  // ausgelieferten Umwandler ausgepackt, trifft den Zwilling der Karte.
  // Eine Fassung eines anderen Bildes liegt weit darunter (Rotprobe g3 am
  // 29.11.2026: 6,3 dB; die echten Fassungen ab 30 dB).
  if (!mein) fail('[10] der ausgelieferte Umwandler läuft nicht ([7]): ob jede Fassung das Bild ihrer Karte trägt, ließ sich nicht prüfen');
  else {
    const auswahl = [], schritt = Math.max(1, Math.floor(proben.length / MIN_PROBEN_GROSS));
    for (let i = 0; i < proben.length && auswahl.length < MIN_PROBEN_GROSS; i += schritt) auswahl.push(proben[i]);
    for (const p of proben.filter((x) => x.uastc).slice(0, 5)) if (!auswahl.includes(p)) auswahl.push(p);
    const werte = [], schief = [], alphas = [];
    for (const p of auswahl) {
      try {
        const a = mein.bild(readFileSync(join(GROSS, `${p.id}.ktx2`)), p.stufe), z = mein.bild(readFileSync(join(ZIEL, `${p.id}.ktx2`)), 0);
        if (a.breite !== z.breite || a.hoehe !== z.hoehe) { schief.push(`${p.id}: Stufe ${p.stufe} ${a.breite} x ${a.hoehe}, Zwilling ${z.breite} x ${z.hoehe}`); continue; }
        let se = 0;
        for (let i = 0; i < z.rgba.length; i += 4) { const al = z.rgba[i + 3] / 255; for (let c = 0; c < 3; c++) { const d = (a.rgba[i + c] - z.rgba[i + c]) * al; se += d * d; } }
        const db = 10 * Math.log10(65025 / Math.max(se / (z.rgba.length / 4 * 3), 1e-9));
        werte.push(db);
        if (db < GROSS_BILD_DB) schief.push(`${p.id}: ${db.toFixed(1)} dB`);
        // die Farbe zählt unter dem Alpha des Zwillings: ein anderes Alpha der Fassung fiele nur hier auf (Review von #510)
        let mitAlpha = false;
        for (let i = 3; i < z.rgba.length && !mitAlpha; i += 4) mitAlpha = z.rgba[i] < 255 || a.rgba[i] < 255;
        if (mitAlpha) {
          const dbA = alphaDb(a.rgba, z.rgba);
          alphas.push(dbA);
          if (dbA < GROSS_ALPHA_DB) schief.push(`${p.id}: Alpha ${dbA.toFixed(1)} dB (Grenze ${GROSS_ALPHA_DB} dB)`);
        }
      } catch (e) { schief.push(`${p.id}: ${String(e?.message ?? e).slice(0, 120)}`); }
    }
    for (const z of schief.slice(0, 5)) fail(`[10] eine schärfere Fassung trägt nicht das Bild ihrer Karte (ausgepackt gegen ihren Zwilling, Grenze ${GROSS_BILD_DB} dB): ${z} — ${BAUEN_GROSS}`);
    if (auswahl.length < Math.min(MIN_PROBEN_GROSS, proben.length) || (ids.length >= MIN_GROSS && auswahl.length < MIN_PROBEN_GROSS)) fail(`[10] nur ${auswahl.length} Fassungen ausgepackt, Klinke ${MIN_PROBEN_GROSS}`);
    const w = werte.sort((x, y) => x - y), wa = alphas.sort((x, y) => x - y);
    say(`    ${auswahl.length} Fassungen ausgepackt (Klinke ${MIN_PROBEN_GROSS}) und in der Größe ihrer Karte gegen deren Zwilling verglichen: schwächste ${w.length ? w[0].toFixed(1) : '-'} dB, Median ${w.length ? w[w.length >> 1].toFixed(1) : '-'} dB (Grenze ${GROSS_BILD_DB} dB); ${wa.length} davon mit Alpha, schwächstes ${wa.length ? wa[0].toFixed(1) : '-'} dB (Grenze ${GROSS_ALPHA_DB} dB)`);
  }
  // Viewer und Seite
  const src = existsSync(VIEWER) ? aufLf(readFileSync(VIEWER, 'utf8')) : '';
  const V = 'dist/assets/hangar-viewer.js';
  // Rumpf einer Funktion der zweiten Ebene bis zu ihrer schließenden Klammer
  // ('' wenn der Kopf fehlt oder doppelt steht)
  const rumpf = (kopf) => { const i = src.indexOf(kopf); if (i < 0 || src.indexOf(kopf, i + 1) >= 0) return ''; const j = src.indexOf('\n  }\n', i); return j < 0 ? '' : src.slice(i, j + 5); };
  const NAHT_G = [
    ['Ort und Rezept an der URL', /const KTX_GROSS_ORT = '([^']+)';/.exec(src)?.[1] === `/hangar/${KTX_GROSS_ORDNER}/` && /fetch\(`\$\{KTX_GROSS_ORT\}\$\{id\}\.ktx2\?v=\$\{KTX_BAU\}`, \{ credentials: 'same-origin', signal \}\)/.test(src),
      `${V}: die schärferen Karten kommen nicht mehr von /hangar/${KTX_GROSS_ORDNER}/ oder ohne das Rezept an der URL (nach einem Rezeptwechsel lüde der Browser ein Jahr lang die alten), oder ohne das Abbruchsignal ihres Auftrags`],
    ['Abbruch bei neuem Schiff, Stufe, Wächter, Bühne', /const my = \+\+token;\s*scharfHalt\(\);/.test(src) && /if \(level !== 'hoch'\) \{\s*scharfHalt\(\);/.test(src)
      && /const ab = scharfAb = new AbortController\(\);\s*for \(const s of \[ktxWach\.ab\.signal, abbau\.signal\]\) if \(s\.aborted\) ab\.abort\(\); else s\.addEventListener\('abort', \(\) => ab\.abort\(\)/.test(src)
      && /const neu = await scharfLaden\(id, ab\.signal\);/.test(src) && /const buf = await r\.arrayBuffer\(\);\s*(?:\/\/[^\n]*\n\s*)*if \(signal\.aborted\) return null;/.test(src),
      `${V}: ein neues Schiff, der Fall aus der hohen Stufe, das Aus des Wächters oder das Ende der Bühne bricht die laufenden Abrufe der schärferen Karten nicht mehr ab: bis zu drei alte Karten lüden und wandelten neben dem nächsten Schiff weiter (Review von cubic zu #510)`],
    ['nur am PC, ohne Deckel, mit Zwillingen und Liste', /const SCHARF_AN = !!ktxTwin && !SMALL && !opts\.cap && typeof opts\.gross === 'string';/.test(src),
      `${V}: die schärferen Karten laden auch am Telefon, unter einem Deckel des Wächters oder ohne Zwillinge (Krisz' Ja galt dem PC; ein Telefon trüge den Grafikspeicher nicht)`],
    // beide Wege, auf denen ein Schiff steht, je in ihrer eigenen Funktion als letzter Schritt:
    // showShip (textured) und adopt (s.textured), Review von #510
    ['erst nach dem Stehen, nur in der hohen Stufe', rumpf('\n  function adopt(').endsWith('\n    if (s.textured) scharfNach(current);\n  }\n') && rumpf('\n  async function showShip(').endsWith('\n    if (textured) scharfNach(current);\n  }\n') && /function scharfNach\(c\) \{\n    if \(!SCHARF_AN \|\| level !== 'hoch' \|\| !c\?\.hull\) return;/.test(src) && /const weiter = \(\) => current === c && token === my && level === 'hoch' && !tot && !ktxWach\.aus;/.test(src),
      `${V}: die schärferen Karten laden nicht mehr erst nach dem Stehen (showShip und adopt rufen scharfNach je selbst als letzten Schritt), auch außerhalb der hohen Stufe, oder laden weiter, wenn ein anderes Schiff gewählt ist (Review von #510: sie liefen sonst neben dessen Laden)`],
    ['Ruhezeit ab dem Stillstand', /const my = token, gilt = \(\) => current === c && token === my && level === 'hoch' && !tot;/.test(src) && /if \(!scharfSteht\(c\)\) \{ setTimeout\(takt, 250\); return; \}\s*setTimeout\(\(\) => \{ if \(!gilt\(\)\) return; if \(!scharfSteht\(c\)\) \{ takt\(\); return; \} scharf\(c, my\)/.test(src) && /if \(c\.lift\) return !lift\.dur && Math\.abs\(lift\.y\) < 1e-4;/.test(src),
      `${V}: die Ruhezeit der schärferen Karten beginnt nicht mehr erst, wenn das Schiff still steht (die Auffahrt dauert 2,8 s, die Ruhe 1,5 s: Abruf und Hochladen fielen in die Fahrt, Review von #510), oder sie fragt die Stufe nicht (nach einem Abstieg holte sie noch die Liste)`],
    ['Schlüssel vor dem Umwandeln gelesen', /const kv = ktxKv\(buf\);\s*if \(!KTX_BAUTEN\.includes\(kv\.HGbau\) \|\| kv\.HGart !== 'c'\) throw[^\n]*\n\s*stage = 'Umwandeln';\s*const t = await ktxWandle\(L, buf\);/.test(src),
      `${V}: Rezept und Art einer schärferen Karte werden nicht mehr gelesen, bevor der Puffer zum Umwandler geht`],
    ['erst hochgeladen, dann getauscht, alte frei', /for \(const t of neue\) renderer\.initTexture\(t\);\s*await rast\(\);\s*if \(!weiter\(\)\) \{ for \(const t of neue\) t\.dispose\(\); return; \}\s*for \(const \{ m, k \} of wo\) \{ const t = ersatz\.get\(m\[k\]\); if \(t\) m\[k\] = t; \}/.test(src) && /alt\.dispose\(\); \}\s*freeImages\(neue\);/.test(src) && /for \(const t of neue\) noteTexture\(t\);/.test(src),
      `${V}: eine schärfere Karte wird getauscht, bevor sie bei der Grafikkarte ist (die Fläche blitzte), der Zwilling bleibt im Grafikspeicher, oder ihre Bytes bleiben nach dem Hochladen im Arbeitsspeicher`],
    ['weckt die ruhende Bildschleife', /if \(t\) m\[k\] = t; \}\s*(?:\/\/[^\n]*\n\s*)*if \(performance\.now\(\) - Math\.max\(seen, activeUntil\) > REST_MS\) wake\(300\);/.test(src),
      `${V}: der Tausch einer schärferen Karte weckt die ruhende Bildschleife nicht mehr: dauert der Abruf länger als REST_MS, bliebe die alte Karte stehen, bis jemand den Zeiger bewegt (Review von #510)`],
    ['Kennung der Ablage an der Textur', /if \(pooled\) t\.userData\.ablage = KTX_ABLAGE\.exec\(def\.uri\)\?\.\[1\] \?\? null;/.test(src),
      `${V}: die Texturen tragen die Kennung ihres Bildes nicht mehr (userData.ablage): keine Karte fände ihre schärfere Fassung`],
  ];
  const gutN = NAHT_G.filter((l) => l[1]).length;
  for (const [, ok, msg] of NAHT_G) if (!ok) fail(`[10] ${msg}`);
  // Seiten: beide (englisch, deutsch) geben die Liste mit der Version ihres
  // Inhalts (sonst hielte der Jahres-Cache die alte); fehlt eine, reißt das
  // Tor, statt sie zu überspringen (Review von cubic zu #510)
  const namen = ['hangar.html', 'de/hangar.html'], seiten = namen.map((p) => join(DIST, p));
  const fehlen = namen.filter((_, i) => !existsSync(seiten[i]));
  const v = existsSync(LISTE) ? createHash('sha1').update(readFileSync(LISTE)).digest('hex').slice(0, 8) : '?';
  const seitenGut = seiten.filter((p) => existsSync(p) && readFileSync(p, 'utf8').includes(`/hangar/${KTX_GROSS_LISTE}?v=${v}`)).length;
  if (fehlen.length) fail(`[10] ${fehlen.map((p) => `dist/${p}`).join(', ')} fehlt: ob jede Hangar-Seite dem Viewer die Liste gibt, ließ sich nicht prüfen`);
  else if (seitenGut !== seiten.length) fail(`[10] ${seiten.length - seitenGut} von ${seiten.length} Hangar-Seiten geben dem Viewer die Liste nicht mit der Version ihres Inhalts (/hangar/${KTX_GROSS_LISTE}?v=${v}, src/components/hangar/HangarApp.astro): ohne sie lädt keine schärfere Karte, mit alter Version hielte der Cache die alte Liste`);
  say(`    Viewer ${gutN} von ${NAHT_G.length} Nahtstellen, Seite ${seitenGut} von ${seiten.length} mit der Liste (v=${v})`);
}

if (fehler.length) {
  console.error(`\nverify-hangar-ktx: ${fehler.length} FEHLER`);
  for (const f of fehler) console.error(`  · ${f}`);
  process.exit(1);
}
console.log('\nverify-hangar-ktx: ALLE ZUSICHERUNGEN ERFUELLT ✓');
