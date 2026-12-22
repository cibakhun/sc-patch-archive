/* ============================================================
   metrics-baseline.mjs — die Klinken der Bestandszahlen.

   Gelesen von scripts/verify-metrics.mjs. Bauform bewusst wie
   scripts/lib/sync-exclusions.mjs: eine Datei, in der jede Zeile ihren
   ANLASS mitfuehrt. Eine nackte Zahl ohne Herkunft ist nach einem Jahr
   unantastbar — niemand traut sich, sie zu aendern, und niemand weiss,
   warum sie so hoch ist.

   REGELN:
     nurMitHangar: true — gilt nur im Vorschau-Bau (STAGING=1); im Live-Bau
             muss die Zahl 0 sein (scripts/lib/hangar-switch.mjs).
     'min'   darf wachsen, nicht fallen. `toleranzProzent` nur dort, wo
             die Zahl naturgemaess atmet (Preiszeilen kommen und gehen
             mit den Shops).
     'exakt' jede Aenderung ist eine Entscheidung und braucht einen
             Commit, dessen Botschaft sie begruendet.

   NACHZIEHEN: Waechst ein Bestand, meldet das Tor nichts — die Zahl hier
   darf dann gelegentlich per bewusstem Commit angehoben werden (der Diff
   zeigt die Entwicklung). Faellt ein Bestand, ist die Klinke NICHT die
   Stellschraube: erst die Ursache klaeren. Ein gesenkter Wert ohne
   Ursachensatz ist genau die stille Schrumpfung, gegen die es das Tor
   gibt (siehe den -834-Items-Vorfall im Kopf von verify-metrics.mjs).

   Alle Startwerte sind am 09.08.2026 gegen den Stand `fa3591b` gemessen
   (npm run build, 17.361 Seiten), nicht geschaetzt.
   ============================================================ */

export const BASELINE = [
  // ---------------- Item-Katalog ----------------
  {
    id: 'items',
    wert: 8595,
    regel: 'min',
    toleranzProzent: 1,
    anlass:
      'Messlauf 09.08.2026. Die Kennzahl existiert wegen des Vorfalls im Juli 2026: sync:item-prices lief gegen eine veraltete externe global.ini und verkleinerte den Katalog um 834 Eintraege — Wochen unbemerkt. 4.10-Datenlauf 27.08.2026: 9168 -> 9201. ' +
      '04.12.2026: 9201 -> 8595 (Bestand 9.282 -> 8.595) — Krisz hat am 03.12.2026 die Namen ohne Gegenstand im Spiel einzeln durchgesehen; 692 davon kommen nicht mehr in den Katalog (5 davon hatte der Etiketten-Schritt schon ausgelassen; scripts/lib/katalog-namensreste-auswahl.json, Regel in scripts/lib/katalog-namensreste.mjs, Tor verify:katalog-namensreste). Kein Datenverlust: keiner der Eintraege trug Spieldaten, Bezugsweg oder Fundort; itemsMitBezugsquelle und itemsMitSpieldaten bleiben unberuehrt.',
  },
  {
    id: 'itemsMitBezugsquelle',
    wert: 4601,
    regel: 'min',
    toleranzProzent: 1,
    anlass:
      'Messlauf 09.08.2026. Beim selben Vorfall verloren 319 Items ihre Bezugsquellen, ohne dass die Gesamtzahl der Items das allein gezeigt haette — deshalb eine eigene Klinke neben `items`. 4.10-Datenlauf 27.08.2026: 4574 -> 4601.',
  },
  {
    id: 'itemsMitSpieldaten',
    wert: 6686,
    regel: 'min',
    toleranzProzent: 1,
    anlass:
      'Messlauf 09.08.2026. Faellt der Join zwischen Katalog und DataCore-Extraktion aus, bleiben die Items bestehen und verlieren nur ihre technischen Daten — sichtbar allein an dieser Zahl. 4.10-Datenlauf 27.08.2026: 6642 -> 6686.',
  },
  {
    id: 'uexPreiszeilen',
    wert: 23757,
    regel: 'min',
    toleranzProzent: 5,
    anlass:
      'Messlauf 09.08.2026. Groessere Toleranz als der Rest: Shops und Terminals kommen und gehen mit jedem Patch, ein Rueckgang um wenige Prozent ist normale Bewegung, ein Einbruch nicht. 4.10-Datenlauf 27.08.2026 mit frischen UEX-Preisen (pricesAsOf 2026-08-27): 23705 -> 23757.',
  },
  {
    id: 'ruestungsSets',
    wert: 135,
    regel: 'min',
    anlass:
      'Messlauf 09.08.2026. Die Sets entstehen aus der Dreier-Kette in scripts/lib/armor-sets.mjs; reisst die Kette, faellt die Zahl auf 0 und /armor-sets.html ist leer, ohne dass etwas bricht. 4.10-Datenlauf 27.08.2026: 136 -> 139, drei neue Sets. ' +
      '03.12.2026: 143 -> 135 (Klinke 139 -> 135) — Helme mit eigenem Namen gehoeren jetzt zum Set ihres Dateistamms (Schritt 2a, helmeZuordnen): die acht Helm-„Sets“ Balor HCH, CBH-3, G-2, Fortifier, Oracle, Morningstar, Horizon und Argus stehen als Helme in ADP, PAB-1, ORC-mkV, Citadel/Citadel-SE, Lynx, Inquisitor, MacFlex und TrueDef-Pro.',
  },

  // ---------------- Fahrzeuge ----------------
  {
    id: 'fahrzeuge',
    wert: 238,
    regel: 'exakt',
    anlass:
      'Phase 01.4-03: 223 aus der Extraktion plus die vier ATLS-Varianten. Exakt statt Minimum, weil jede Aenderung an dieser Zahl einen Datamine-Beleg braucht — nach oben wie nach unten. ' +
      '14.11.2026: 231 -> 235 — die ATLS-Varianten kommen aus dem Spiel (Power Suits, scripts/lib/power-suits.mjs); neu sind ATLS IKTI, ATLS GEO IKTI (Wikelo-Vertraege), ATLS IKTI Akuma (Pledge-Store) und ATLS Orange Line (Wikelo). ' +
      '07.10.2026: 227 -> 229 — Sabre Raven EX (4.10.1) und S-65 Stingray neu aufgenommen; beide standen flugfaehig im DataCore, kamen aber wegen des zirkulaeren Katalogs nie hinein (extract-hardpoints.mjs --add, Waechter verify:vehicle-gap). ' +
      '11.10.2026 (4.10.2-Datenlauf): 229 -> 231 — Constellation Mk V Centaurus und Skylark neu aufgenommen; beide flugfaehig im DataCore, gemeldet von verify:vehicle-gap (extract-hardpoints.mjs --add).' +
      ' 22.12.2026 (5.0-Datenlauf, 5.0.0-live.13468618): 235 -> 238 — sieben neu flugfaehig im DataCore (Drake Marauder, Origin M60, Gatac Hyun, Grey\'s MFC, MISC Raptor, MISC Raptor Cargo, Anvil Auxilia; extract-hardpoints.mjs --add), vier entfallen, weil sie als eigene Fahrzeug-Records weg und nur noch Lackierungen sind (600i BIS 2951, Ballista Dunestalker/Snowblind, Reclaimer Showdown; nginx leitet 301 aufs Grundschiff).',
  },
  {
    id: 'fahrzeugeMitBauteilen',
    wert: 227,
    regel: 'min',
    anlass:
      '11.10.2026 (4.10.2-Datenlauf): 225 -> 227 (Mk V Centaurus + Skylark). 07.10.2026: 223 -> 225 (Raven EX + Stingray). Phase 07: Steckplatz-Groessen aus der Fahrzeug-Implementierungs-XML; 223 von 227 joinen (die vier ATLS haben keine). Faellt die Zahl, findet der Bauteil-Filter still weniger Schiffe.',
  },
  {
    id: 'fahrzeugeMitRolle',
    wert: 227,
    regel: 'min',
    anlass:
      '11.10.2026 (4.10.2-Datenlauf): 225 -> 227 (Mk V Centaurus + Skylark). 07.10.2026: 223 -> 225 (Raven EX + Stingray). Phase 06 (ROLE-10), Stand 02.08.2026. Dieselbe Klinke prueft verify:vehicle-roles im eigenen Skript — hier gespiegelt, damit EIN Ort alle Bestaende der Seite zeigt.',
  },
  {
    id: 'fahrzeugeMitHardpoints',
    wert: 230,
    regel: 'min',
    anlass:
      'Grundlage der 3D-Hologramme. Faellt die Zahl, zeigen Schiffs-Datenblaetter still keine Marker mehr. ' +
      'GESENKT 227 -> 226 im 4.10-Datenlauf 27.08.2026, und zwar mit geklaerter Ursache statt als Stellschraube: ' +
      'die RSI Hermes faellt aus der Extraktion, weil ihr in 4.10 die RUMPF-Geometrie fehlt (extract-hardpoints meldet ' +
      '"no-cga, flight-ready"). Nachgesehen statt vermutet: die 4.10-p4k fuehrt 98 .cga-Dateien mit "hermes" im Namen, ' +
      'aber ausschliesslich Bauteile (Schraenke, Tueren, Lichtkappen, LODs) — eine RSI_Hermes.cga gibt es nicht, waehrend ' +
      'RSI_Polaris.cga, RSI_Perseus.cga und DRAK_Corsair.cga vorhanden sind. Es ist also kein Namenswechsel, dem der ' +
      'Extraktor folgen koennte, und kein Fehler auf unserer Seite: CIG liefert die Geometrie in diesem Patch nicht mit, ' +
      'obwohl das Schiff im DataCore flugbereit steht. Die Klinke bleibt bei 226 stehen — kommt die Geometrie zurueck, ' +
      'steigt der Ist-Wert von selbst auf 227 und die Klinke faengt jeden WEITEREN Verlust unveraendert ab. ' +
      '07.10.2026: 226 -> 228 — Raven EX und Stingray per extract-hardpoints.mjs --add aufgenommen; die Hermes-Luecke bleibt in der Klinke. ' +
      '11.10.2026 (4.10.2-Datenlauf): 228 -> 230 (Mk V Centaurus + Skylark); die Hermes kommt seit 4.10.1 ueber extract-hardpoints-assembled.mjs, die Klinke laesst sie weiter aussen vor.',
  },

  // ---------------- Crafting / Bergbau ----------------
  {
    id: 'blueprints',
    wert: 1617,
    regel: 'min',
    anlass:
      'Phase 08, Messlauf 09.08.2026. 1.514 der Karten tragen eine Chip-Reihe; verify:crafting prueft deren Inhalt, aber nicht, ob ueberhaupt noch alle Karten da sind. 4.10-Datenlauf 27.08.2026: 1594 -> 1605 — das sind 1607 aus der Extraktion minus 2 zeichengleiche Doubletten (FullForce, Glacis), die datamine-crafting.mjs seither entfernt. 11.10.2026 (4.10.2-Datenlauf): 1605 -> 1617 (Monolith-Set, DayBreak, Goliath, F55 "Shadowflux" LMG; Glacis weiter entdoppelt).',
  },
  {
    id: 'minerale',
    wert: 37,
    regel: 'min',
    anlass:
      'Messlauf 09.08.2026. verify:mining prueft die Stimmigkeit der Mineraldaten, nicht ihre Vollstaendigkeit — ein halbierter Datenlauf bliebe dort gruen.',
  },

  // ---------------- Missionen ----------------
  {
    id: 'missionenMitOrt',
    wert: 1150,
    regel: 'min',
    toleranzProzent: 2,
    anlass:
      'Phase 18 (Missionen wissen, wo sie spielen), Messlauf 23.08.2026, angehoben nach Betreiber-Auftrag E-1 (Plan 02, "vierte Ortsquelle"). Ausgangswert vor jedem Eingriff: 43 von 1.347 Familien mit Ortsangabe. Welle 1 (D-01, ContractPrerequisite_Location.locationAvailable): 609 — unter dem urspruenglichen ROADMAP-Zielwert 800, weil die dort gelesene Praereqisit-Sorte die SELTENERE der beiden im DataCore vorhandenen war. E-1 hat zusaetzlich `ContractPrerequisite_Locality.localityAvailable` (-> MissionLocality, ueber achtmal so oft vorkommend) sowie eine bislang ungelesene dritte Fundstelle (`subContracts[].additionalPrerequisites[]`) erschlossen: gemessen 1.180. Klinke auf 1150 (2% Toleranz unter dem gemessenen Wert), NICHT auf 1180 exakt, damit ein legitim schwankender Missionsbestand (neue Contracts je Patch) das Tor nicht bei jedem Patch reisst. Rueckbau der Ortskante faengt diese Klinke trotzdem, da 1150 weit ueber dem Ausgangswert 43 liegt.',
  },
  {
    id: 'missionsOrtsarten',
    wert: 4,
    regel: 'min',
    anlass:
      'Phase 18 (Missionen wissen, wo sie spielen), Plan 02, Task 3, Messlauf 23.08.2026. Ausgangszustand: alle vier Ortsarten (Spielort/Zielort/Abholort/Lieferort) fielen in `braces()` auf eine einzige Sammelmarke `{Address}` zusammen (932 Vorkommen in missions.json), womit die Frachtroute einer Liefermission nicht mehr rekonstruierbar war. Die Unterscheidung entsteht in EINER Zeile des Erzeugers (die Selektionsbedingung in `braces()`) — ihr Verlust braeche nichts sichtbar (die Seite baut weiter, sieht vollstaendig aus), waehrend Abhol- und Lieferstelle wieder ununterscheidbar waeren. Untergrenze 4, nicht der gemessene Ist-Wert (6): D-03 benennt vier Ortsarten als Ziel, mehr ist Zugewinn (z.B. ein Rueckfall auf das unbekannte erste Segment zaehlt als eigene Art), weniger ist Rueckbau.',
  },
  {
    id: 'missionenMitBauplan',
    wert: 326,
    regel: 'min',
    toleranzProzent: 3,
    anlass:
      'Angelegt 27.08.2026, als der rohe Blueprint-Pool von der Missions-Detailseite entfiel. Bis dahin standen dort zwei Listen uebereinander: der Pool aus den Spieldaten (Kennung `BP_MISSIONREWARD_...` als sichtbarer Text, Eintraege wie `klwe_pistol_energy_01_black02` ohne Verweis) und darunter dieselbe Sache lesbar und verlinkt. Die Messung ueber alle 335 Familien mit Pool zeigte, dass der Rohblock nichts trug: 3.823 Pool-Eintraege, davon 0 mit Gewicht ungleich 1; 74 Familien mit mehreren Pools, davon 0 mit abweichender Chance; und in 335 von 335 Faellen ist die lesbare Liste mindestens so lang wie der Pool. Er ist entfallen — womit die verlinkte Liste die EINZIGE ist. Sie entsteht aus der Rueckwaertskante blueprint.missions[].id, weil die Pool-Kennungen in keiner committeten Datei ein zweites Mal vorkommen (datamine-crafting.mjs:455 kennt die Verbindungsregel, schreibt aber nur ihr Ergebnis heraus). Bricht dieser Join, verschwaende der Abschnitt still und die Detailseite saehe vollstaendig aus — derselbe Ausfallmodus, gegen den dieses Tor gebaut ist. Ist-Wert bei Anlage 335 = 335 Familien mit Pool = 335 Missions-Ids in crafting-db, keine verwaist. Toleranz 3 %: der Missionsbestand schwankt je Patch, ein gebrochener Join faellt dagegen auf nahe 0. 4.10-Datenlauf 27.08.2026: 335 -> 342. 19.11.2026: 342 -> 326, weil Missionen jetzt ihren Spieltitel tragen und dieselbe Mission aus Stanton, Pyro und Nyx zu einer Familie verschmilzt (24 Familien mit Bauplan weniger); alle 692 Bauplaene behalten ihre Missionen, keine Kennung verwaist.',
  },

  // ---------------- Wikelo ----------------
  {
    id: 'wikeloVertraege',
    wert: 69,
    regel: 'min',
    toleranzProzent: 2, // Bestand rotiert patchweise (Register-Eintrag id 51: "Wikelo Inventory Updates")
    anlass:
      'Phase 20 (D-04), Messlauf 28.08.2026 gegen gameVersion 4.10.0-live.12519617. Vorher handgepflegt ' +
      '(63 Eintraege, eingefroren auf einen aelteren Patch — die Nummer steht im Kopf der bisherigen Meta-Datei ' +
      'in der git-Historie) und OHNE jeden Bestandsschutz. Ursprung: Register-Eintrag id 51. Toleranz 2 %, weil ' +
      'Wikelos Angebot patchweise rotiert — die 4.10-Notes fuehren ausdruecklich Bestandsaenderungen; ein ' +
      'Rueckgang um wenige Prozent ist normale Bewegung, ein Einbruch nicht.',
  },
  {
    id: 'wikeloWarenposten',
    wert: 285,
    regel: 'min',
    toleranzProzent: 2, // dieselbe Begruendung wie wikeloVertraege — Bestand rotiert patchweise
    anlass:
      'Phase 20 (D-04), Messlauf 28.08.2026 gegen gameVersion 4.10.0-live.12519617 — 285 Warenposten ueber ' +
      '69 Vertraege. Vorher handgepflegt (63 Eintraege, eingefroren auf einen aelteren Patch) und ohne ' +
      'Bestandsschutz. Ursprung: Register-Eintrag id 51. Toleranz 2 %, gleiche Begruendung wie wikeloVertraege: ' +
      'die 4.10-Notes fuehren ausdruecklich Bestandsaenderungen, ein Rueckgang um wenige Prozent ist normale ' +
      'Bewegung, ein Einbruch nicht.',
  },

  // ---------------- Der gebaute Stand ----------------
  // Warum ueberhaupt Seitenzahlen: getStaticPaths kann bei kaputter
  // Datenquelle eine LEERE Liste liefern. Der Build meldet dann keinen
  // Fehler, er baut einfach weniger Seiten — genau der Ausfallmodus,
  // gegen den dieses Tor gebaut ist.
  {
    id: 'seitenGesamt',
    wert: 17466,
    regel: 'min',
    toleranzProzent: 2,
    anlass:
      'Messlauf 09.08.2026 (Build fa3591b). Toleranz 2 %, weil einzelne Seiten legitim kommen und gehen; ein Einbruch bedeutet eine ausgefallene Datenquelle. 4.10-Datenlauf 27.08.2026: 17361 -> 17466.',
  },
  {
    id: 'seitenItems',
    wert: 5417,
    regel: 'min',
    toleranzProzent: 2,
    anlass: 'Messlauf 09.08.2026 — der groesste Einzelbereich, gespeist aus assets/universal-items.json. 4.10-Datenlauf 27.08.2026: 5386 -> 5417.',
  },
  {
    id: 'seitenMissionen',
    wert: 1355,
    regel: 'min',
    toleranzProzent: 2,
    anlass: 'Messlauf 09.08.2026 — aus der DataCore-Missionsextraktion. 4.10-Datenlauf 27.08.2026: 1347 -> 1355 Missionsfamilien.',
  },
  {
    id: 'seitenCrafting',
    wert: 1667,
    regel: 'min',
    toleranzProzent: 2,
    anlass: 'Messlauf 09.08.2026 — aus assets/crafting-db.json. 4.10-Datenlauf 27.08.2026: 1655 -> 1667.',
  },
  {
    id: 'seitenSchiffe',
    wert: 227,
    regel: 'min',
    anlass: 'Messlauf 09.08.2026 — je Fahrzeug ein Datenblatt; deckt sich mit `fahrzeuge`.',
  },
  {
    id: 'seitenHangarBuchten',
    wert: 227,
    regel: 'min',
    // Nur im Vorschau-Bau; live muss es 0 sein (Krisz 31.10.2026: live alles
    // ausser dem Hangar, scripts/lib/hangar-switch.mjs).
    nurMitHangar: true,
    anlass:
      'Messlauf 07.10.2026 (Build mit 17.962 Seiten): je Fahrzeug mit Hangar-Modell ein EN-Buchtdokument unter dist/hangar-bay/, das die Hangarseite beim Schiffswechsel holt. Liefert getStaticPaths bei kaputter Quelle weniger, faellt die Bucht fuer genau die fehlenden Schiffe still aus; verify:hangar prueft dieselbe Id-Menge gegen Dock und Modellliste.',
  },
  {
    id: 'seitenPatches',
    wert: 19,
    regel: 'min',
    anlass:
      'Messlauf 09.08.2026 — 19 Patch-Koerper. Waechst nur am Patch-Tag, und dann bewusst.',
  },
  {
    id: 'seitenThemen',
    wert: 22,
    regel: 'min',
    anlass: 'Messlauf 09.08.2026 — 22 Themen-Koerper.',
  },
  {
    id: 'sitemaps',
    wert: 6,
    regel: 'exakt',
    anlass:
      'Messlauf 09.08.2026: sitemap.xml als Index plus fuenf Teile (pages, items, crafting, missions, ships). Exakt, weil eine verschwundene Teil-Sitemap ganze Seitenbereiche aus dem Index nimmt, ohne dass die Seite selbst etwas merkt.',
  },

  // ---------------- Querverweise zwischen Detailseiten ----------------
  // Angelegt 06.11.2026 mit src/lib/itemLinks.ts (Thread "Detailseiten mit
  // Werkzeugen vernetzen"). Gezaehlt im gebauten Stand, EN + DE zusammen.
  {
    id: 'itemSeitenMitSerie',
    wert: 534,
    regel: 'min',
    toleranzProzent: 3,
    anlass:
      'Messlauf 06.11.2026 (Stand 8e2b6499 + itemLinks): 267 Item-Seiten je Sprache nennen die Schiffe, auf denen das Teil ab Werk sitzt. Die Zuordnung laeuft ueber Name + Groesse zwischen src/data/ship-loadouts.json und dem Item-Katalog (keine gemeinsame Kennung). Bricht dieser Join bei einem Datenlauf, verschwindet der Abschnitt still von allen Seiten. Toleranz 3 %: Serienbelegungen wechseln mit dem Patch, ein gebrochener Join faellt dagegen auf nahe 0.',
  },
  {
    id: 'schiffsSeitenMitTeileLinks',
    wert: 460,
    regel: 'min',
    toleranzProzent: 2,
    anlass:
      'Messlauf 06.11.2026: 230 von 231 Schiffsseiten je Sprache verlinken mindestens eine Waffe oder ein Bauteil auf sein Item-Datenblatt (Waffen 598 von 599, Bauteile 1.072 von 1.082 eindeutig zugeordnet). Join ueber Name + Groesse zwischen src/data/vehicles.json und dem Item-Katalog; faellt er, stehen die Namen wieder nur als Text da.',
  },
  {
    id: 'missionsSeitenMitSuchLinks',
    wert: 2774,
    regel: 'min',
    toleranzProzent: 3,
    anlass:
      'Messlauf 06.11.2026: alle 1.387 Missionsseiten je Sprache fuehren ueber Typ, Auftraggeber, Region oder Gilde in die vorgefilterte Missionssuche (/missionen.html?type=… usw.). Link entsteht nur, wenn die Kennung eine Option der Suche ist. Toleranz 3 %: der Missionsbestand schwankt je Patch.',
  },
  {
    id: 'sucheItems',
    wert: 10400,
    regel: 'min',
    toleranzProzent: 3,
    anlass:
      'Messlauf 06.11.2026: der zweite Suchindex-Teil (/search-index-more.json, /de/…) fuehrt je Sprache 5.369 Items mit Datenblatt, dieselbe Liste, aus der die Item-Seiten entstehen; gezaehlt die schwaechere Sprache doppelt (2 x 5.369). Faellt der Teil weg oder schrumpft er in einer Sprache, findet die Suche dort still keine Items mehr. Toleranz 3 %: der Katalog waechst und schrumpft mit dem Patch. Getrennt von den Blueprints seit Review #303. Gesenkt 09.11.2026 auf 2 x 5.200 (Skizze 016, freigegeben): die 169 Fahrzeug-Items, deren Name genau ein Schiff trifft, stehen nicht mehr zusaetzlich im Register — der Schiffstreffer im ersten Teil fuehrt aufs Datenblatt mit Kaufpreisen (src/lib/searchIndex.ts, src/lib/vehicleItems.ts).',
  },
  {
    id: 'sucheBlueprints',
    wert: 3216,
    regel: 'min',
    toleranzProzent: 3,
    anlass:
      'Messlauf 06.11.2026: 1.608 Blueprints je Sprache im zweiten Suchindex-Teil, dieselbe Liste wie die Blueprint-Seiten; die schwaechere Sprache doppelt (2 x 1.608). Eigene Klinke, damit der Verlust aller Blueprints nicht in der Summe mit den Items untergeht (Review #303). Toleranz 3 % wie die Seitenzahlen. Seit 09.11.2026 (Skizze 016) gezaehlt als VERSCHIEDENE Rezepte, zu denen die Suche fuehrt (Feld c, "Herstellen"): 1.561 stehen als Item mit Rezept im Register, 47 ohne Item-Datenblatt oder als zweites Rezept eines Items weiter als Blueprint-Treffer — zusammen wieder alle 1.608.',
  },
  {
    id: 'sucheWerkzeuge',
    wert: 28,
    regel: 'min',
    toleranzProzent: 0,
    anlass:
      'Messlauf 06.11.2026: elf Werkzeuge je Sprache im ersten Suchindex-Teil, die schwaechere Sprache doppelt (toolEntries in src/lib/searchIndex.ts: Item Finder, Missionen, Crafting, Fracturing, Refinery, Mining, Precision Jump, Wikelo, Schiffe, Patch-Archiv, Evolution; der Hangar fehlt mit Absicht). Ohne Toleranz: jedes fehlende Werkzeug ist eine Entscheidung und braucht einen Commit mit Anlass. Gehoben 24.11.2026 auf 2 x 15 (UX-Audit A1): die Werkzeuge kommen jetzt aus der Bereichsliste src/lib/bereiche.ts (suchZiele), dazu Item- und Blueprint-Verzeichnis, Ruestungs-Sets und Downloads; Hangar und Advanced Loadout nur im Vorschau-Bau, gezaehlt wird der Live-Stand. Gehoben 24.11.2026 auf 2 x 16 (UX-Audit Paket G12): der Einstieg „Mining in fuenf Schritten" steht als Seite des Bereichs Mining in der Suche. Gesenkt 26.11.2026 auf 2 x 15 (Krisz: Items-Verzeichnis und Item Finder werden eine Seite, „lass es machen“): Item Finder und Item-Verzeichnis sind ein Eintrag „Items“ auf /items.html, /item-finder.html leitet per 301 dorthin. Gesenkt 26.11.2026 auf 2 x 14 (Krisz: „braucht ja kein mensch sehen, soll auch nicht verlinkt werden. werkbank ist das einzige für menschen“): das Blueprint-Verzeichnis ist nur noch fuer Google da und kein Werkzeug der Suche mehr; die Suche fuehrt ueber Crafting in die Werkbank (verify:nur-werkbank).',
  },
  {
    id: 'datenSeitenMitSuche',
    wert: 13954,
    regel: 'min',
    toleranzProzent: 3,
    anlass:
      'Messlauf 06.11.2026: alle Item- und Blueprint-Seiten (je Sprache 5.369 + 1.608, Datenhuelle; gezaehlt die schwaechere Sprache doppelt) tragen den Suchknopf, der die Suche erst beim Antippen nachlaedt (assets/data-search.js). Toleranz 3 % wie die Seitenzahlen selbst.',
  },
];
