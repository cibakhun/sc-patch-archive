// ereignisse.mjs — die freigegebene Liste der Messereignisse (Umami).
//
// Freigabe: Krisz, 06.11.2026 11:48 („Beides wie empfohlen", Plan
// „VerseBase: Produktphase Vernetzung, Messung, Datenvertrauen", Abschnitt
// Messung). Siebzehn Ereignisse, jedes Feld nur mit festen Werten: kein
// Suchbegriff, keine Item-Kennung, kein Name, keine Zahl aus einer Rechnung.
// Acht davon aus dieser Freigabe; das neunte, wert-melden (Klick auf
// „Falschen Wert melden“ einer Detailseite, nur die Seitenart), kam mit dem
// Vorschlag Datenvertrauen (Schritt C2), freigegeben 06.11.2026 11:47
// („Wie empfohlen"). Das zehnte, extern (Klick auf einen Link zu einer
// anderen Website oder auf den Bezahlknopf der Unterstuetzen-Seite, nur die
// Art des Ziels und die Seitenart), kam am 11.11.2026 dazu: Klicks nach
// draussen (Discord beitreten, Spende, Wiki, UEX) waren bis dahin gar nicht
// messbar. Freigabe: Krisz, 11.11.2026 11:10 UTC („Erst extern-Event, dann
// live"). Am selben Tag (11:11 UTC, „Mehr Events auf der Seite selbst") die
// Bedienung auf der Seite: treffer-offen (Eintrag aus der Trefferliste eines
// Werkzeugs geoeffnet), merken (Schiff zur Flotte, Bauplan in den Planer,
// Raffinerie-Auftrag gestartet), video (Video gestartet), bilder (Bilder
// geoeffnet) und hilfe („Wie funktioniert …?" bzw. „Elemente erklaeren").
//
// Messluecken (UX-Audit Paket K6): Krisz, 24.11.2026 02:45 UTC, Karte
// „Sollen neue Umami-Ereignisse die Messluecken schliessen?“ -> „Ja, alle in
// einem Zug“. Dazu kamen merken „besitz“ (Bauplan als „Im Besitz“ markiert),
// download (Onepager oder Bild von der Downloads-Seite, nur die Art) und
// planer (im Crafting-Planer eine Menge geaendert, je Seitenaufruf einmal;
// Planer geleert; von der Einkaufsliste zu den Fundorten gewechselt). Das
// Material-Fenster der Wikelo-Seite und die Zellen der Evolution-Matrix
// melden treffer-offen ueber vbEreignis, ohne neuen Wert.
//
// Mining-Teil derselben Freigabe (K6 Teil b, nach dem Umbau der
// Mining-Werkbank durch Paket G): Kachel der Erzliste geoeffnet als
// treffer-offen (Klick, Enter, Leertaste), merken „erz“ und „fundort“
// (Erz bzw. Fundort angeheftet, nur das Anheften, nie welches) und das
// achtzehnte Ereignis eigenes-fenster (Listen eines Werkzeugs in ein eigenes
// Fenster geholt; heute nur Mining, Feature-Audit H9 „das Fenster ist nicht
// gemessen“). Kein filter-Wert dafuer: filter geht je Seitenaufruf nur
// einmal raus, nach der ersten Suche waere das Fenster unsichtbar. Die
// Stationswahl ist seit Paket G verborgen und bekommt nichts.
//
// Ruestungs-Sets (K6 Teil c): Krisz, 28.11.2026, Karte „Sollen Klicks auf
// der Ruestungs-Sets-Seite auch als Ereignis zaehlen?“ -> „Ja, wie ein
// Werkzeug“. Die Seite ist das Werkzeug „ruestung“: ein Klick auf ein
// Set-Teil mit eigener Item-Seite (ein Link dorthin; Teile ohne Seite sind
// Text und zaehlen nicht) zaehlt als treffer-offen, die Hilfe unter
// diesem Namen statt „sonst“. Wie bei jedem Werkzeug folgt daraus auch:
// ein Link von einer Detailseite dorthin (der Set-Link einer Item-Seite)
// zaehlt als weiter-werkzeug, und auf der Seite selbst heisst die Seitenart
// „werkzeug“ statt „sonst“ (extern, suche-offen, video, bilder) bzw. das
// Feld von „ruestung“ statt „sonst“ (anmeldung-einstieg). Kein neues
// Ereignis, kein neues Feld; der Datenschutzsatz bleibt gleich (er nennt den
// Namen des Werkzeugs, nicht die Werkzeuge).
//
// Diese Datei ist das SOLL. assets/ereignisse.js traegt dieselbe Liste als
// Ist (es laeuft im Browser und kann nichts importieren); verify:zaehler [7]
// fuehrt die ausgelieferte Datei aus und reisst, sobald die beiden
// auseinanderlaufen oder ein Ereignis etwas anderes schickt als hier steht.
// Wer ein Ereignis, Feld oder einen Wert ergaenzt, aendert beide Dateien und
// den Satz in der Datenschutzerklaerung (#umami) — und fragt vorher Krisz.

export const SEITEN = ['item', 'blueprint', 'schiff', 'mission', 'werkzeug', 'sonst'];
export const DETAIL = ['item', 'blueprint', 'schiff', 'mission'];
export const WERKZEUGE = [
  'finder', 'missionen', 'crafting', 'fracturing', 'refinery', 'mining', 'sprung', 'wikelo', 'schiffe', 'archiv', 'evolution',
  'ruestung',
];
// Gleiche Arten wie SEARCH_KINDS in src/lib/searchUi.ts.
export const TREFFER = ['werkzeug', 'schiff', 'mission', 'patch', 'thema', 'feature', 'event', 'item', 'bauplan'];
export const PLAETZE = ['1-3', '4-10', '11+'];
// Namen der Filter (data-ev-filter an den Bedienelementen der Werkzeuge),
// nie ihr Wert.
export const FILTER = [
  'suche', 'sortierung', 'kategorie', 'groesse', 'verfuegbarkeit', 'gewicht', 'seltenheit', 'ansicht',
  'typ', 'auftraggeber', 'ort', 'bauplan', 'legal',
  'hersteller', 'karriere', 'rolle', 'signatur', 'merkmal', 'komponente', 'komponentengroesse',
  'ressource', 'qualitaet', 'system', 'brechbar',
];
export const KONTO = ['anmelden', 'registrieren'];
// Ziele nach draussen: nur die Art, nie Adresse oder Pfad. „spende“ deckt
// PayPal.me und den Stripe-Knopf (<button data-ev-extern="spende">, seine
// Zieladresse entsteht erst beim Klick).
export const EXTERN = ['discord', 'spende', 'wiki', 'uex', 'rsi', 'fleetyards', 'youtube', 'sonst'];
// Host (ohne www.) -> Ziel. Alle anderen Hosts zaehlen als „sonst“. Nur Hosts,
// auf die der gebaute Stand wirklich verlinkt: verify:zaehler [7] reisst bei
// einem Eintrag ohne Link (Zombie). Bewusst NICHT hier: discord.com und
// paypal.com — dorthin zeigen nur die Datenschutz-Links der Anbieter.
export const EXTERN_HOSTS = {
  'discord.gg': 'discord',
  'paypal.me': 'spende',
  'starcitizen.tools': 'wiki',
  'uexcorp.space': 'uex',
  'robertsspaceindustries.com': 'rsi',
  'fleetyards.net': 'fleetyards',
  'youtube.com': 'youtube',
};
export const VON = [...DETAIL, 'sonst', ...WERKZEUGE];
export const MERKEN = ['flotte', 'planer', 'auftrag', 'besitz', 'erz', 'fundort'];
// Downloads-Seite: Bereich mit data-ev-download="<art>" um die Links mit
// download-Attribut (Onepager-Dateien, Bilder).
export const DOWNLOAD = ['onepager', 'bild'];
// Crafting-Planer: was mit dem Plan geschah, nie welcher Bauplan.
export const PLANER = ['menge', 'leeren', 'abbau'];
// Hilfe ausserhalb der Werkzeugseiten heisst „sonst“. Seit K6 Teil c
// (28.11.2026, Ruestungs-Sets jetzt Werkzeug) traegt im Live-Bau keine solche
// Seite mehr eine Hilfe; der Hangar hat eine, gibt es aber nur im Vorschau-Bau,
// der nicht zaehlt. „sonst“ bleibt als Rueckfall: landet eine Hilfe auf einer
// Seite ohne Werkzeug, zaehlt sie, statt verworfen zu werden.
export const HILFE_WZ = [...WERKZEUGE, 'sonst'];
export const HILFE_ART = ['anleitung', 'elemente'];

export const EREIGNISSE = {
  'suche-offen': { seite: SEITEN },
  'suche-treffer': { art: TREFFER, platz: PLAETZE },
  'weiter-werkzeug': { seite: DETAIL, werkzeug: WERKZEUGE },
  'weiter-detail': { seite: DETAIL, ziel: DETAIL },
  filter: { werkzeug: WERKZEUGE, filter: FILTER },
  rechnung: { werkzeug: WERKZEUGE },
  'kopieren-teilen': { werkzeug: WERKZEUGE },
  'anmeldung-einstieg': { von: VON, ziel: KONTO },
  'wert-melden': { seite: DETAIL },
  extern: { seite: SEITEN, ziel: EXTERN },
  'treffer-offen': { werkzeug: WERKZEUGE },
  merken: { was: MERKEN },
  video: { seite: SEITEN },
  bilder: { seite: SEITEN },
  hilfe: { werkzeug: HILFE_WZ, art: HILFE_ART },
  download: { art: DOWNLOAD },
  planer: { aktion: PLANER },
  'eigenes-fenster': { werkzeug: WERKZEUGE },
};

// Seiten der Werkzeuge (ohne /de-Vorsatz) -> Wert im Feld werkzeug. Dieselben
// Ziele wie die Werkzeug-Eintraege der Suche (toolEntries in
// src/lib/searchIndex.ts); der Hangar fehlt mit Absicht.
export const WERKZEUG_SEITEN = {
  // Items-Seite (Werkbank): seit 26.11.2026 Verzeichnis und Item Finder in
  // einem; der Wert bleibt „finder“, damit die Reihe der Auswertung weiterlaeuft.
  '/items.html': 'finder',
  '/missionen.html': 'missionen',
  '/topics/crafting.html': 'crafting',
  '/fracturing.html': 'fracturing',
  '/refinery.html': 'refinery',
  '/topics/mining.html': 'mining',
  '/precision-jump.html': 'sprung',
  '/topics/wikelo-emporium.html': 'wikelo',
  '/schiffe.html': 'schiffe',
  '/archiv.html': 'archiv',
  '/evolution.html': 'evolution',
  // Seit 28.11.2026 (K6 Teil c) zaehlen die Links der Set-Teile zur Item-Seite
  // wie die Treffer-Links der Missionen und Schiffe.
  '/armor-sets.html': 'ruestung',
};

// Nur diese Ereignisse gehen je Seitenaufruf hoechstens einmal raus.
export const EINMAL = ['suche-offen', 'filter', 'rechnung'];
