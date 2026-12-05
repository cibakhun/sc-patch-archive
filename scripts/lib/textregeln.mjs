/* ============================================================
   textregeln.mjs — die Regeln fuer sichtbaren Text, an EINER Stelle.

   WARUM ES DEN GIBT: Bis zum 04.11.2026 lebten die Rohtext-Regeln nur in
   scripts/audit-site.mjs, und audit:site liest nur das statische HTML. Was
   die Werkzeuge erst im Browser zusammensetzen (Item-Finder-Modal, Karten),
   sah kein Tor: die Schild-Werte standen am 03.11.2026 im Finder-Modal als
   "NaN%" da, und der Fix in assets/item-finder-app.js hatte keine Pruefung,
   die ihn je verteidigt. Damit statisches HTML (audit:site, verify:sprache)
   und clientseitig gerenderter Text (verify:clienttext) nach DENSELBEN
   Regeln geprueft werden, stehen sie hier.

   Kein git, kein Netz. ladeKataloge() buendelt die i18n-Dateien aus
   src/i18n mit esbuild (wie verify:crafting), damit die Pruefung die ECHTEN
   Kataloge liest und keine Abschrift; esbuild startet dafuer seinen eigenen
   Dienstprozess und schreibt einen Temp-Ordner, der danach geloescht wird.
   ============================================================ */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

/* Rohtext MITTEN im Satz (Anlass 03.11.2026, siehe audit-site.mjs):
     - NaN / undefined / Infinity als ganzes Wort (nie Fliesstext),
     - null nur neben einem Vergleichs- oder Mengenzeichen,
     - {GrossGeschrieben} — die Form der Spielplatzhalter,
     - %schluessel% — eine Fuellstelle, die t()/fill() nicht ersetzt hat,
     - ReputationStanding_ — interne Rangschluessel ohne Anzeigenamen,
     - [object Object] — ein Objekt, das als Text ausgegeben wurde.
   Infinity und [object kamen am 04.11.2026 dazu: beides sind dieselbe
   Klasse (ein JS-Wert statt eines Anzeigetexts), und [object fing bisher
   nur PLACEHOLDER_RE in audit:site, und zwar nur als ganzer Textknoten.
   Infinity NUR als Zahl (allein, mit Vorzeichen oder vor einer Einheit):
   "Infinity Custom" ist ein Hersteller in den Spieltexten (X1-Lackierungen,
   gemessen am selben Tag). */
/* Am 04.11.2026 (Inhaltsvalidierung fuer die Werkzeuge) kamen die Reste
   dazu, die ein Skript beim Zusammensetzen hinterlaesst — dieselbe Klasse,
   nur aus JavaScript statt aus den Spieldaten:
     - ${ und {{ — eine Vorlage in falschen Anfuehrungszeichen,
     - Gleitkomma-Rauschen (0.30000000000000004: sieben oder mehr
       Nachkommastellen an einer alleinstehenden Zahl) und die
       Exponentenform von String(zahl) (1e+21, 5e-7) — beides heisst: die
       Zahl ging ungerundet und ohne toLocaleString() auf die Seite.
   Gemessen am selben Tag: kein Treffer auf den 17.756 Seiten des Live-Baus
   und den 18.222 des Vorschau-Baus, und keiner im Text, den die Werkzeuge
   beim Bedienen schreiben. Eine Versionsnummer mit vier Gliedern
   (4.0.1.9428143) ist kein Rauschen: davor und danach darf kein weiteres
   Glied stehen. */
export const ROHTEXT_RE = /\b(?:NaN|undefined)\b|^-?Infinity$|[-−]Infinity\b|\bInfinity\s?(?:%|a?UEC|SCU|m\/s|km\/s|km|m|s|kg|HP|DPS)(?![\w])|\[object [A-Z]|[×≠≥≤<>=]\s*null\b|\bnull\s*[×≠≥≤<>=]|\{[A-Z][A-Za-z0-9]*\}|%[a-z][a-zA-Z]*%|\bReputationStanding_|\$\{|\{\{|(?<![\d.,])\d+[.,]\d{7,}(?![\d.,])|(?<![\w.#-])[-−]?\d(?:\.\d+)?e[+-]\d+\b/;

/* {kleinGeschrieben} — die Form der eigenen Satzvorlagen (fill(),
   tr('… {n} …')), wenn das Ersetzen ausbleibt ("{count} kompatible Items
   gefunden"). NUR fuer Text, den ein Skript geschrieben hat
   (verify:clienttext): im statischen HTML stehen solche Vorlagen zu Recht
   ungefuellt in versteckten Textspeichern, aus denen die Skripte lesen
   (<div id="lo-msg" hidden> der Layout-Werkstatt, 68 Stellen im
   Vorschau-Bau am 04.11.2026) — dort waere die Regel ein Fehlalarm. */
export const VORLAGE_RE = /\{[a-z][A-Za-z0-9_]*\}/;

/* Ein Textknoten, der NUR aus "-1" besteht, ist ein Platzhalterwert der
   Spieldaten, kein Messwert. Anlass 04.11.2026: 91 Missionen je Sprache
   zeigten "Spieler je Instanz: -1" (der Wert steht im Spiel fuer "keine
   Angabe"; `m.maxPlayers || '—'` liess ihn durch, weil -1 wahr ist). Bewusst
   NUR die nackte -1: gemessen am selben Tag stehen sonst ausschliesslich
   echte negative Werte als ganzer Knoten da (Rufschwellen -500/-1.000,
   Koordinaten), und keiner davon ist -1.
   Nur der ASCII-Bindestrich: der Platzhalter kommt roh aus String(-1). Ein
   bewusst gesetztes Vorzeichen (Raffinerie-Ausbeute „−1" neben „+2", U+2212)
   ist ein formatierter Deltawert und kein Platzhalter — die erste Fassung
   mit [-−] hat genau diese zwei Raffinerie-Zellen falsch gemeldet. */
export const PLATZHALTERWERT_RE = /^\s*-1\s*$/;

/* Deutsches Funktionswort auf einer EN-Seite: Text, den KEIN Katalog kennt,
   weil er fest im Markup steht ("0 Items gefunden" als Startwert des
   Zerlege-Rechners auf /topics/crafting.html, Anlass 04.11.2026). Die
   Katalog-Regel sieht so etwas nicht. Bewusst nur Woerter, die es im
   Englischen nicht gibt (kein "die", "also", "will", "war", "hat"), und
   keine Nomen: gemessen am selben Tag ueber 8.880 EN-Seiten genau ein Fund,
   der echte. Die Gegenrichtung fehlt aus demselben Grund wie bei Regel 2:
   die Spieltexte auf deutschen Seiten sind englisch. */
export const DE_FUNKTIONSWORT_RE = /(?<![\p{L}\d-])(?:und|oder|nicht|gefunden|für|wählen|keine|kein|werden|wird|sind|ist|noch|auch|nur|bitte|zurück|anzeigen|über|beim|zum|zur|vom|eine|einen|einem|einer)(?![\p{L}\d-])/iu;

/* Englisches Doppelwort aus einer Satzvorlage ("The The Butcher Helmet"):
   entsteht, wenn "The {name}" auf einen Namen trifft, der schon mit "The"
   beginnt. Bewusst NUR gross geschrieben: die Spieltexte selbst haben
   Tippfehler wie "in the the high speed rotary system" oder "is a a
   handheld tractor beam" (gemessen 04.11.2026, 5 Stellen) — die zitiert die
   Seite woertlich und korrigiert sie nicht (keine erfundenen Texte). Deutsch
   ist ausgenommen: "die die" ist Relativpronomen plus Artikel. */
export const DOPPELWORT_EN_RE = /\b(The|A|An) \1\b/;

/* Zahl im Format der ANDEREN Sprache. Nur eindeutige Formen:
     - zwei oder mehr Tausendergruppen (1,508,220 / 1.508.220),
     - Tausendergruppe plus Dezimalteil (2,335.5 / 2.335,5),
     - eine Tausendergruppe vor aUEC/UEC: Waehrung ist immer ganzzahlig,
       "2,335 aUEC" ist auf einer deutschen Seite also nie 2,335.
   Eine einzelne Gruppe ohne Waehrung ("1,234 m") bleibt ungeprueft — auf
   Deutsch kann das ein Dezimalwert sein. Ein Satzzeichen danach zaehlt
   nicht als Fortsetzung ("Kosten 1.508.220." auf einer EN-Seite, Review
   04.11.2026): gesperrt ist nur eine weitere Ziffer oder Gruppe. */
export const ZAHL_EN_AUF_DE_RE = /(?<![\d.,])\d{1,3}(?:,\d{3}){2,}(?!\d|,\d)|(?<![\d.,])\d{1,3},\d{3}\.\d+|(?<![\d.,])[1-9]\d{0,2},\d{3}\s?a?UEC\b/;
export const ZAHL_DE_AUF_EN_RE = /(?<![\d.,])\d{1,3}(?:\.\d{3}){2,}(?!\d|\.\d)|(?<![\d.,])\d{1,3}\.\d{3},\d+|(?<![\d.,])[1-9]\d{0,2}\.\d{3}\s?a?UEC\b/;

/* Datum im Format der ANDEREN Sprache. Anlass 04.11.2026: die Zeitleiste
   der englischen Schiffsseiten schrieb "9. Oktober 2026", die englischen
   Patch-Seiten "28. Jan – 28. Feb 2025" — 32 Stellen auf 31 EN-Seiten, weil
   die Komponenten die deutsche Datumszeile der Patch-Daten (dateDisplay)
   nahmen statt der englischen. Deutsche Form: Tag mit Punkt vor einem
   deutschen Monatsnamen oder seiner Kurzform. Englische Form auf einer
   DE-Seite: "March 26, 2026" (Monat, Tag, Komma, Jahr) — eng gefasst, weil
   die Spieltexte auf deutschen Seiten englisch sind und dort Monatsnamen
   ohne Datum vorkommen. Dazu die Ziffernform: "16.09.2026" ist deutsch,
   "09/16/2026" amerikanisch. Gemessen am selben Tag: auf DE-Seiten kein
   Treffer, auf EN-Seiten nur die Fehler. */
const MONAT_DE = 'Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Jan|Feb|Mär|Mrz|Apr|Jun|Jul|Aug|Sep|Sept|Okt|Nov|Dez';
const MONAT_EN = 'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec';
export const DATUM_DE_AUF_EN_RE = new RegExp(`(?<![\\p{L}\\d.])\\d{1,2}\\.\\s?(?:${MONAT_DE})\\.?(?![\\p{L}])|(?<![\\d.])\\d{1,2}\\.\\d{1,2}\\.(?:19|20)\\d{2}(?![\\d.])`, 'u');
export const DATUM_EN_AUF_DE_RE = new RegExp(`(?<![\\p{L}])(?:${MONAT_EN})\\.?\\s\\d{1,2}(?:st|nd|rd|th)?,\\s\\d{4}(?!\\d)|(?<![\\d/])\\d{1,2}\/\\d{1,2}\/(?:19|20)\\d{2}(?![\\d/])`, 'u');

/* Dezimalzahl im Format der ANDEREN Sprache, als GANZE Textstelle mit
   Einheit oder Vorzeichen ("0.01 SCU", "8.75 m", "+0.5"). Anlass
   04.11.2026: 394 Stellen auf 287 deutschen Seiten — Item-Volumen
   ("0.01 SCU" aus `${g.volumeScu} SCU` in src/lib/itemStats.ts), die
   Schiffslaengen der Schiffsliste ("8.75 m"), "0.2 s" auf der deutschen
   Patch-Seite 4.10.2 — und im Crafting-Qualitaetsrechner, den erst der
   Pruefstand bedient hat. Bewusst nur die ganze Stelle: im Fliesstext und
   ohne Einheit ist "4.10" eine Versionsnummer, und mit genau drei
   Nachkommastellen ("1.000 m") waere es auf Deutsch eine Tausendergruppe.
   Mitten im Text zaehlt die Zahl nur MIT Einheit dahinter. Anlass
   04.11.2026 (Staging-Abnahme): "L 20 m · B 15 m · H 6.5 m",
   "Grundriss 6.5 m lang" und "Agilität: 97.0 °/s Ø" im aria-label —
   691 Stellen auf den deutschen Schiffsseiten, die die Regel als ganze
   Stelle nicht sah. Gemessen am selben Tag im Live- und im Vorschau-Bau:
   sonst nur englische Spieltexte auf DE-Itemseiten ("Carrying Capacity:
   8.0 µSCU"), und die tragen seitdem lang="en". */
const EINHEIT = '(?:%|SCU|µSCU|cSCU|a?UEC|m\\/s²?|km\\/s|GJ|MJ|kg|t|s|ms|min|h|Std\\.?|m|km|Gm|Mm|HP|DPS|rpm|°|×)';
const EINHEIT_IM_TEXT = '(?:°\\/s²?|m\\/s²?|km\\/s|µSCU|cSCU|SCU|a?UEC|GJ|MJ|kg|km|Gm|Mm|ms|min|HP|DPS|rpm|°C|°|m|s|h|t|%)';
const dezimal = (trenner) => new RegExp(`^[(\\[]?(?:[-−+±×≈~]\\s?\\d+${trenner}\\d{1,2}(?:\\s?${EINHEIT})?|\\d+${trenner}\\d{1,2}\\s?${EINHEIT})[)\\]]?$|(?<![\\p{L}\\d.,])\\d+${trenner}\\d{1,2}\\s?${EINHEIT_IM_TEXT}(?![\\p{L}\\d])`, 'u');
export const DEZIMAL_EN_AUF_DE_RE = dezimal('\\.');
export const DEZIMAL_DE_AUF_EN_RE = dezimal(',');

/* Deutsches Wort auf einer EN-Seite, das keine der beiden anderen Regeln
   sieht (kein Katalogtext, kein Funktionswort):
     - ein Wort mit Umlaut oder ß ("Stabilität", "März", "öffnen") — auf
       einer englischen Seite steht keins, ausser in Eigennamen, die als
       benannte Ausnahme dastehen (Anschrift im Impressum);
     - ein deutsches Wort ohne englische Entsprechung: Bedienwoerter, die
       ein Skript in Vorlesetext und Tooltips schreibt ("Bild öffnen:
       Asgard", "Video abspielen", Eingabehinweis "Ressource suchen..."),
       deutsche Monatsnamen, die es englisch nicht gibt ("Oktober 2025"),
       und Zeitangaben ("ab 09.10.2026", "16.09.2026 bis 4.10.2",
       "saisonal").
   Anlass 04.11.2026: assets/detail.js und assets/a11y.js schrieben ihre
   aria-labels auf allen Seiten deutsch, der Codename von 4.0.1 stand als
   "Stabilität & Save Stanton II" auf sieben EN-Seiten, die Event-Zeitraeume
   der Patch-Daten deutsch auf acht EN-Patch-Seiten. Gross geschrieben, wie
   sie in der Oberflaeche stehen; "bis" und "ab" nur klein — "600i 2951 BIS"
   ist ein Schiffsname (gemessen am selben Tag: der einzige Treffer mit
   gross geschriebenem BIS). Nur Woerter, die es im Englischen nicht gibt. */
/* Interner Bezeichner im sichtbaren Text: ein Name aus mindestens drei
   Gliedern mit Unterstrich, das erste gross geschrieben
   ("PU_Delivery_Local_DrugProduction_Stanton4_KlimIntro", "RR_P3_L2",
   "RADR_GNRP_S03_Idris_TEMP"). So heissen Eintraege in den Spieldaten,
   nicht Dinge in der Oberflaeche. Anlass 04.11.2026 (Staging-Abnahme):
   interne Angebotsnamen unter "Angebote" auf den Missionsseiten. Gemessen
   am selben Tag im Live- und im Vorschau-Bau: Treffer nur in den drei
   Klassen, die verify:sprache als offene Ausnahmen benennt. Nicht
   darunter: kleingeschriebene Namen (das Cookie vb_gate_exp in der
   Datenschutzerklaerung ist gewollt) und Pfade (PU/PU_Missions/… steht
   eingeklappt in "Technische Details", Krisz 04.11.2026). */
export const INTERN_RE = /(?<![\w/.-])[A-Z][A-Za-z0-9]*(?:_[A-Za-z0-9]+){2,}(?![\w/.])/;

/* Der vereinbarte Ort fuer interne Namen ist "Technische Details"
   (eingeklappt, <details class="md__tech">): dort steht der Modulpfad der
   Missionen (Krisz 04.11.2026), und dorthin ziehen die Angebotskennungen.
   Regel 11 gilt nur ausserhalb. */
const TECHNISCHE_DETAILS_RE = /<details\b[^>]*\bclass="[^"]*\bmd__tech\b[^"]*"[^>]*>[\s\S]*?<\/details>/g;
export const ohneTechnischeDetails = (html) => html.replace(TECHNISCHE_DETAILS_RE, ' ');

export const DE_UMLAUTWORT_RE = /[\p{L}]*[äöüßÄÖÜ][\p{L}]*/u;
export const DE_WORT_EN_RE = /(?<![\p{L}\d-])(?:[Aa]bspielen|[Aa]usblenden|[Ee]inblenden|[Ee]ntfernen|[Ss]peichern|[Kk]opieren|[Ss]uchen|[Ss]chliessen|[Aa]bbrechen|[Ww]eiter|[Tt]eilen|[Ff]iltern|[Ss]ortieren|[Hh]erunterladen|[Aa]nheften|Bild|Bilder|Seite|Seiten|Spieler|Schiffe|Waffen|Fehler|Ergebnis|Ergebnisse|Treffer|Januar|Februar|Juni|Juli|Oktober|Dezember|bis|ab|saisonal|dauerhaft)(?![\p{L}\d-])/u;

/**
 * Alle Textregeln fuer EINE Textstelle `t` (schon norm()) in der Sprache
 * `lang`. Gemeinsame Pruefung fuer Text, den ein Skript im Browser schreibt
 * (verify:clienttext); verify:sprache und audit:site wenden dieselben
 * Ausdruecke auf das statische HTML an.
 * `M` aus sprachMengen(), `RS` aus rohschluesselRe().
 * Rueckgabe: [{ regel, treffer }] — leer, wenn die Stelle sauber ist.
 */
export function pruefeStelle(t, lang, M, RS) {
  const out = [];
  const hit = (regel, m) => { if (m) out.push({ regel, treffer: m[0], index: m.index ?? 0 }); };
  hit('roh', ROHTEXT_RE.exec(t) || VORLAGE_RE.exec(t));
  if (PLATZHALTERWERT_RE.test(t)) out.push({ regel: 'wert', treffer: t, index: 0 });
  const fremd = lang === 'de' ? M.mehrwortNurEn : M.mehrwortNurDe;
  if (fremd.has(t)) out.push({ regel: 'sprache', treffer: t, index: 0 });
  else if (lang === 'en') {
    hit('funktionswort', DE_FUNKTIONSWORT_RE.exec(t));
    hit('deWort', DE_UMLAUTWORT_RE.exec(t) || DE_WORT_EN_RE.exec(t));
  }
  if (lang === 'en') hit('doppelwort', DOPPELWORT_EN_RE.exec(t));
  hit('zahl', (lang === 'de' ? ZAHL_EN_AUF_DE_RE : ZAHL_DE_AUF_EN_RE).exec(t));
  hit('dezimal', (lang === 'de' ? DEZIMAL_EN_AUF_DE_RE : DEZIMAL_DE_AUF_EN_RE).exec(t));
  hit('datum', (lang === 'de' ? DATUM_EN_AUF_DE_RE : DATUM_DE_AUF_EN_RE).exec(t));
  hit('schluessel', findeRohschluessel(t, RS));
  hit('intern', INTERN_RE.exec(t));
  return out;
}

/** Ueberschriften der Regeln aus pruefeStelle(), fuer die Bilanz. */
export const REGEL_TITEL = {
  roh: 'Rohtext (NaN, undefined, null neben Zeichen, {Platzhalter}, Vorlagenrest, ungerundete Zahl)',
  wert: 'Platzhalterwert -1',
  sprache: 'Katalogtext der anderen Sprache',
  funktionswort: 'deutsches Funktionswort im EN-Text (Rueckfalltext des Skripts?)',
  deWort: 'deutsches Wort im EN-Text (Umlaut oder Bedienwort)',
  doppelwort: 'englisches Doppelwort aus einer Satzvorlage',
  zahl: 'Zahl im Format der anderen Sprache',
  dezimal: 'Dezimalzahl im Format der anderen Sprache',
  datum: 'Datum im Format der anderen Sprache',
  schluessel: 'Katalogschluessel statt Text',
  intern: 'interner Bezeichner aus den Spieldaten statt Anzeigename',
};

export const decodeEntities = (s) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

/**
 * HTML ohne Kommentare: was darin steht, sieht niemand. Kommentarende auch
 * "--!>", ein offener Kommentar reicht wie im Browser bis zum Ende, und
 * "<!-->" wie "<!--->" schliessen sofort (HTML-Tokenizer, CodeRabbit #530).
 * Wiederholt bis nichts mehr wegfaellt, damit ein verschachtelter Rest
 * ("<!<!---->--") nicht als neuer Kommentaranfang stehen bleibt (CodeQL,
 * Review #530). Die einzige Regel dafuer in diesem Modul; ohneNichttext
 * nutzt sie mit ' ' als Ersatz, damit Textknoten getrennt bleiben.
 */
const KOMMENTAR_RE = /<!--(?:-?>|[\s\S]*?(?:--!?>|$))/g;
export function ohneKommentare(html, ersatz = '') {
  let vorher;
  let s = html;
  do {
    vorher = s;
    s = s.replace(KOMMENTAR_RE, ersatz);
  } while (s !== vorher);
  return s;
}

/** Attribute, die gelesen oder vorgelesen werden. */
export const TEXT_ATTRS = ['alt', 'title', 'aria-label', 'content', 'placeholder'];
const ATTR_RE = new RegExp(`\\s(?:${TEXT_ATTRS.join('|')})="([^"]*)"`, 'g');

/* Skript- und Stilbloecke und Kommentare: kein sichtbarer Text. <template>
   bleibt bewusst drin: die Seite klont ihn in sichtbare Oberflaeche
   (Raffinerie-Formular, addOreRow), seine Texte gelten also mit
   (Review 04.11.2026). Schliessendes Tag in jeder Schreibweise
   ("</script >", "</SCRIPT>"; wie verify:patch-angaben), Kommentare
   ueber ohneKommentare. Wiederholt bis nichts mehr wegfaellt, damit ein
   verschachtelter Rest ("<scr<script></script>ipt>") nicht als neuer Block
   stehen bleibt. */
const NICHTTEXT = [
  /<script\b[\s\S]*?<\/script(?:\s[^>]*)?>/gi,
  /<style\b[\s\S]*?<\/style(?:\s[^>]*)?>/gi,
];
function ohneNichttext(html) {
  let vorher;
  let s = html;
  do {
    vorher = s;
    for (const re of NICHTTEXT) s = s.replace(re, ' ');
    s = ohneKommentare(s, ' ');
  } while (s !== vorher);
  return s;
}

/**
 * Die Textstellen eines HTML-Stuecks: jeder Textknoten und jedes gelesene
 * Attribut, Entitaeten aufgeloest. Skripte, Stile und Kommentare sind kein
 * sichtbarer Text. `ohneAttr` laesst Attribute weg (z. B. fuer content= auf
 * meta-Tags, wenn nur der Seitenkoerper zaehlt).
 */
export function textStellen(html, { ohneAttr = false } = {}) {
  const markup = ohneNichttext(html);
  const out = [];
  for (const m of markup.matchAll(/>([^<]+)</g)) if (m[1].trim()) out.push(decodeEntities(m[1]));
  if (!ohneAttr) for (const m of markup.matchAll(ATTR_RE)) if (m[1].trim()) out.push(decodeEntities(m[1]));
  return out;
}

/**
 * Wie textStellen(), dazu je Stelle das Markup davor (`ort`, endet mit dem
 * '>' des umschliessenden Tags; bei Attributen der Tag-Anfang) — fuer
 * Ausnahmen, die an einer Stelle der Seite haengen statt an einem Wort.
 */
export function textStellenMitOrt(html, vor = 600) {
  const markup = ohneNichttext(html);
  const out = [];
  for (const m of markup.matchAll(/>([^<]+)</g)) if (m[1].trim()) out.push({ t: decodeEntities(m[1]), ort: markup.slice(Math.max(0, m.index - vor), m.index + 1) });
  for (const m of markup.matchAll(ATTR_RE)) if (m[1].trim()) out.push({ t: decodeEntities(m[1]), ort: markup.slice(markup.lastIndexOf('<', m.index), m.index + 1) });
  return out;
}

export const norm = (s) => String(s).replace(/\s+/g, ' ').trim();

/**
 * Laedt alle UI-Kataloge aus src/i18n (die echten Objekte, per esbuild).
 * Drei der Kataloge (UI, HANGAR_UI, LAYOUT_UI) sind modul-intern; ein
 * esbuild-Plugin haengt ihnen fuer DIESE Pruefung eine Ausfuhr an, ohne die
 * Quelle zu aendern.
 * Rueckgabe: { de: Map(key -> value), en: Map(key -> value), namen: [...] }
 */
export async function ladeKataloge(root) {
  const esbuild = await import('esbuild');
  const tmp = mkdtempSync(join(tmpdir(), 'textregeln-'));
  const intern = { 'ui.ts': 'UI', 'hangarText.ts': 'HANGAR_UI', 'layoutText.ts': 'LAYOUT_UI' };
  const plugin = {
    name: 'katalog-ausfuhr',
    setup(b) {
      b.onLoad({ filter: /[\\/]src[\\/]i18n[\\/](ui|hangarText|layoutText)\.ts$/ }, (a) => {
        const datei = a.path.split(/[\\/]/).pop();
        return { contents: readFileSync(a.path, 'utf8') + `\nexport const __KATALOG = ${intern[datei]};\n`, loader: 'ts' };
      });
    },
  };
  try {
    await esbuild.build({
      stdin: {
        contents:
          "export { __KATALOG as UI } from './src/i18n/ui.ts';\n" +
          "export { __KATALOG as HANGAR } from './src/i18n/hangarText.ts';\n" +
          "export { __KATALOG as LAYOUT } from './src/i18n/layoutText.ts';\n" +
          "export { ITEM_UI as ITEM } from './src/i18n/itemText.ts';\n" +
          "export { HELP } from './src/i18n/help.ts';\n" +
          "export { WERTNAMEN_DE } from './src/i18n/craftingWerte.ts';\n",
        resolveDir: root,
        sourcefile: 'textregeln-kataloge.ts',
        loader: 'ts',
      },
      bundle: true,
      format: 'esm',
      platform: 'node',
      outfile: join(tmp, 'kataloge.mjs'),
      loader: { '.json': 'json' },
      plugins: [plugin],
      logLevel: 'silent',
    });
    const mod = await import(pathToFileURL(join(tmp, 'kataloge.mjs')).href);
    const de = new Map(), en = new Map(), namen = [];
    for (const name of ['UI', 'HANGAR', 'LAYOUT', 'ITEM', 'HELP']) {
      const k = mod[name];
      if (!k || !k.de || !k.en) throw new Error(`Katalog ${name} ohne de/en`);
      namen.push(name);
      for (const [key, v] of Object.entries(k.de)) if (typeof v === 'string') de.set(`${name}:${key}`, v);
      for (const [key, v] of Object.entries(k.en)) if (typeof v === 'string') en.set(`${name}:${key}`, v);
    }
    // Wertnamen des Craftings (24.11.2026, docs/sprachregel.md): eine Tabelle
    // englischer Spielname -> deutscher Anzeigename, kein Schluesselkatalog.
    // Als Katalog WERTE mit kuenstlichen Schluesseln (w0, w1 …), damit Regel 1
    // "Recoil Smoothness" auf einer DE-Seite findet und die Schluessel weder
    // als Rohschluessel noch als Praefix zaehlen.
    if (!mod.WERTNAMEN_DE) throw new Error('Tabelle WERTNAMEN_DE (src/i18n/craftingWerte.ts) fehlt');
    namen.push('WERTE');
    Object.entries(mod.WERTNAMEN_DE).forEach(([enName, deName], i) => {
      en.set(`WERTE:w${i}`, enName);
      de.set(`WERTE:w${i}`, deName);
    });
    return { de, en, namen };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/**
 * Aus den Katalogen: welche Texte gibt es NUR in einer Sprache?
 *   mehrwortNurEn / mehrwortNurDe — Werte mit mindestens zwei Woertern, die
 *     in der anderen Sprache nirgends vorkommen. Ein solcher Text auf einer
 *     Seite der anderen Sprache ist immer ein Fehler (gemessen 04.11.2026:
 *     2.202 Funde, kein Fehlalarm).
 *   wortNurDe — einzelne Woerter, die es nur deutsch gibt (fuer EN-Seiten).
 *     Die Gegenrichtung (englisches Einzelwort auf DE-Seite) wird NICHT
 *     geprueft: die Spieldaten sind englisch, und Kategorie- und Typnamen wie
 *     "Legs", "Medium", "Industrial" stehen auf deutschen Seiten zu Recht —
 *     dieselben Woerter sind zugleich englische Katalogwerte (19.886 Funde,
 *     fast alle Spielbegriffe).
 *   schluessel — alle Katalogschluessel (ohne Katalogpraefix), praefixe —
 *     ihre ersten Glieder (nav, ship, find …), fuer die Rohschluessel-Regel.
 */
export function sprachMengen(kat) {
  const werte = (m) => new Set([...m.values()].map(norm).filter(Boolean));
  const de = werte(kat.de), en = werte(kat.en);
  const textig = (v) => /[A-Za-zÄÖÜäöüß]{3}/.test(v) && !/[{%<]/.test(v);
  const mehrwort = (v) => /\S\s+\S/.test(v);
  const mehrwortNurEn = new Set([...en].filter((v) => !de.has(v) && textig(v) && mehrwort(v)));
  const mehrwortNurDe = new Set([...de].filter((v) => !en.has(v) && textig(v) && mehrwort(v)));
  const wortNurDe = new Set([...de].filter((v) => !en.has(v) && textig(v) && !mehrwort(v)));
  const schluessel = new Set([...kat.de.keys(), ...kat.en.keys()].map((k) => k.slice(k.indexOf(':') + 1)));
  const praefixe = new Set([...schluessel].filter((k) => k.includes('.')).map((k) => k.split('.')[0]));
  return { mehrwortNurEn, mehrwortNurDe, wortNurDe, schluessel, praefixe };
}

/**
 * Regel fuer einen Katalogschluessel, der statt seines Werts sichtbar wird
 * ("ship.sheet.title"). Form: bekanntes erstes Glied, dann ein bis drei
 * Glieder aus Kleinbuchstaben/camelCase. Ausgenommen: Teil einer Adresse oder
 * eines Dateinamens (davor / . - @ oder ein Buchstabe, danach eine Endung).
 */
export function rohschluesselRe(praefixe) {
  const p = [...praefixe].sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return new RegExp(`(?<![\\w/.@-])(?:${p})(?:\\.[a-z][A-Za-z0-9]*){1,3}(?![\\w.-])`, 'g');
}
const DATEIENDUNG_RE = /\.(?:html?|json|xml|txt|js|mjs|css|png|jpe?g|webp|avif|svg|com|net|org|de|io)$/;

/** Erster Rohschluessel in `text` (oder null); Dateinamen zaehlen nicht. */
export function findeRohschluessel(text, re) {
  re.lastIndex = 0;
  for (const m of text.matchAll(re)) if (!DATEIENDUNG_RE.test(m[0])) return m;
  return null;
}

/* ---------- Absaetze in der anderen Sprache (Regel 12) ----------
   Anlass (24.11.2026, UX-Audit Heuristik B02): Englische Absaetze standen auf
   954 deutschen Itemblaettern (eigene Fundort-Hinweise), 1.366 Missions-
   seiten und 97 Schiffsseiten ohne lang="en" — fuer Vorleser, Uebersetzer
   und Suchmaschinen deutscher Text. Die Sprachregel (docs/sprachregel.md):
   eigener Text in der Sprache der Seite, Spieltext ohne Fassung in dieser
   Sprache englisch, aber gekennzeichnet.

   Erkennung wie im Audit: ein Absatz (p, li, td, dd) mit mindestens zehn
   Woertern, darunter mindestens drei Funktionswoerter einer Sprache und mehr
   als doppelt so viele wie der anderen. Ein Absatz zaehlt zur Sprache, die
   sein naechstes lang-Attribut nennt (eigenes, Vorfahr oder <html>). */
// Ohne Woerter, die in beiden Sprachen vorkommen ("was", "an", "will", "am"):
// „Sag, was fehlt, was stört …" auf /de/support.html galt mit ihnen als
// englisch (erste Messung 24.11.2026).
const ABSATZ_EN = new Set('the and of with is for to this that your from it are its has have be by as on at were which their can'.split(' '));
const ABSATZ_DE = new Set('der die das und mit ist für von zu den dem ein eine im auf sich nicht des bei wird werden oder auch nach wie aus vom zum zur'.split(' '));
const ABSATZ_WORT = /[A-Za-zÄÖÜäöüß]+/g;
const ABSATZ_BLOCK = new Set(['p', 'li', 'td', 'dd']);
const LEERE_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'path', 'circle', 'rect', 'use', 'line', 'polyline', 'polygon', 'ellipse', 'stop']);

/** 'en', 'de' oder null (zu kurz oder nicht eindeutig). */
export function absatzSprache(text) {
  const w = String(text).toLowerCase().match(ABSATZ_WORT) ?? [];
  if (w.length < 10) return null;
  let en = 0, de = 0;
  for (const x of w) { if (ABSATZ_EN.has(x)) en++; else if (ABSATZ_DE.has(x)) de++; }
  if (en >= 3 && en > 2 * de) return 'en';
  if (de >= 3 && de > 2 * en) return 'de';
  return null;
}

/**
 * Regel 12: Ein Absatz verstoesst, wenn seine erkannte Sprache nicht die
 * seines wirksamen lang ist, auch bei lang="" oder einer dritten Sprache
 * (Review PR #442). Das lang ist in absaetze() schon auf den Hauptteil
 * gebracht ("en-US" -> "en").
 */
export const absatzFalschesLang = (a) => a.sprache !== a.lang;

/**
 * Die Absaetze einer Seite mit erkannter Sprache und wirksamem lang:
 * [{ text, sprache: 'en'|'de', lang: 'en'|'de'|…, tag, klasse }]. Absaetze
 * ohne eindeutige Sprache fehlen. Text gehoert dem innersten offenen Absatz,
 * Text in einem Kind mit anderem lang zaehlt nicht mit.
 */
export function absaetze(html, seitenLang) {
  const markup = ohneNichttext(html);
  const stapel = [{ tag: '#', lang: seitenLang }];
  const offen = [];
  const out = [];
  const schliesse = (b) => {
    const text = decodeEntities(b.teile.join(' ')).replace(/\s+/g, ' ').trim();
    const sprache = absatzSprache(text);
    if (sprache) out.push({ text, sprache, lang: b.lang, tag: b.tag, klasse: b.klasse });
  };
  for (const m of markup.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*)>|([^<]+)/g)) {
    // Text eines Kindes mit eigenem lang (der deutsche Zweitname in einem
    // englischen Absatz) gehoert nicht zur Sprache des Absatzes.
    if (m[4] != null) {
      const b = offen[offen.length - 1];
      if (b && stapel[stapel.length - 1].lang === b.lang) b.teile.push(m[4]);
      continue;
    }
    const tag = m[2].toLowerCase();
    if (m[1]) {
      const i = stapel.map((e) => e.tag).lastIndexOf(tag);
      if (i <= 0) continue;
      for (const e of stapel.splice(i)) if (e.block) { offen.splice(offen.indexOf(e.block), 1); schliesse(e.block); }
      continue;
    }
    if (LEERE_TAGS.has(tag) || /\/\s*$/.test(m[3])) continue;
    const l = /\slang="([^"]*)"/.exec(m[3]);
    const lang = l ? l[1].toLowerCase().split('-')[0] : stapel[stapel.length - 1].lang;
    const e = { tag, lang };
    if (ABSATZ_BLOCK.has(tag)) {
      const k = /\sclass="([^"]*)"/.exec(m[3]);
      e.block = { tag, lang, klasse: k ? k[1] : '', teile: [] };
      offen.push(e.block);
    }
    stapel.push(e);
  }
  for (const b of offen) schliesse(b);
  return out;
}
