/* ============================================================
   verify-werkbank-items.mjs  (Krisz 27.11.2026)

   „Da steht wieder ganz fett Datenblatt öffnen. Aber wofür sollte ein User
   den Datenblatt öffnen?“ (Krisz, 27.11.2026, zur Items-Werkbank). Nach der
   Regel „nur Werkbänke für Menschen“ (26.11.2026) fuehrt kein Weg mehr aus
   der Werkbank aufs Item-Datenblatt — also muss die Werkbank selbst
   beantworten, was das Blatt beantwortet. Dieses Tor haelt beide
   gegeneinander: das GEBAUTE Blatt (dist/[de/]items/<id>.html) und das
   Blatt, das die AUSGELIEFERTE Werkbank (dist/[de/]items.html mit
   assets/items-werkbank.js und /items-wege.json) im Pruefstand zeichnet.

   Je Item mit Datenblatt, beide Sprachen:
   [1] Wege: dieselben Karten in „So bekommst du es“ (data-weg).
   [2] Missionen zum Bauplan: dieselbe Zahl.
   [3] Ab Werk: dieselben Schiffe (Namen, mehrfache bleiben mehrfach), und
       jedes ist verlinkt.
   [4] Aehnliche Items: dieselben, in derselben Reihenfolge.
   [5] Gleichnamige Items: dieselben.
   [6] Set-Preis: derselbe Text.
   [7] Werkzeuge (Bruchrechner, Wikelo): dieselbe Zahl Wege dorthin.
   [8] Fahrzeug: zeigt das Blatt aufs Schiff, zeigt die Werkbank in die
       Schiffsliste.
   [9] Preisspanne: dieselbe.
   [10] Kaufen nach System: jede Bezugszeile (gepaart ueber ihren Ort)
        traegt dasselbe System; vertauschte Systeme zweier Zeilen fallen
        auf, auch wenn die Menge der Systeme gleich bleibt. Steht ein Ort
        auf einem Blatt zweimal mit verschiedenen Systemen, traegt der
        Paarschluessel nicht mehr: eigener FEHLER.
   [13] Technische Daten: dieselben Zeilen, Bezeichnung und Wert, in
        derselben Reihenfolge, die Varianten eingeschlossen.
   Je Item des Katalogs und je Set, beide Sprachen:
   [11] Kein Weg aufs Blatt: kein href im Blatt der Werkbank zeigt auf ein
        Datenblatt oder Verzeichnis (Item-, Bauplan-, Schiffs-, Missions-
        blatt, Kategorieliste, Blueprint-Verzeichnis, Set-Seite). Jedes
        href zaehlt, gleich wie zitiert, aufgeloest gegen die Werkbank-Seite
        wie im Browser (auch „items/x.html“ ohne Schraegstrich).
   Je Item des Katalogs, beide Sprachen:
   [12] Melden je Item: jedes Item-Blatt der Werkbank hat „Falschen Wert
        melden“, wie jedes Item-Datenblatt. Sets nicht: die Set-Seite hatte
        nie eine Meldeaktion, und das Meldeformular kennt keinen Set-Schluessel
        (SEITE_OK in FeedbackForm.astro); jedes Teil meldet sich im eigenen
        Blatt.
   [14] Karte und Datenblatt: die Karte verlinkt ihren Namen genau dann,
        wenn es dist/[de/]items/<id>.html gibt. hasPage() in der Werkbank
        ist ein Zwilling von isIndexable() (src/lib/items.ts); laeuft er
        davon, fuehrt der Name auf eine 404 oder verliert seinen Link
        (cubic zu PR #516: 215 Kleidungsstuecke nur mit Temperatur und
        Stauraum hatten keine Seite mehr, die Karte verlinkte sie weiter).

   Eingeklappt zaehlt wie offen (Krisz 28.11.2026: Detailansicht mit
   Knoepfen je Weg und eingeklappten Abschnitten): verglichen wird das
   ganze gezeichnete Blatt, nicht was gerade aufgeklappt ist.

   Selbstauskunft: druckt je Sprache verglichene Items und je Pruefung die
   Zahl der Blaetter, auf denen es etwas zu vergleichen gab, und reisst
   unter den Klinken (ein leerlaufender Vergleich sieht sonst gruen aus).

   Kein git, kein Netz: alles aus dist/. Einziger Kindprozess ist esbuilds
   Dienst beim Buendeln (wie verify:clienttext).

       node scripts/verify-werkbank-items.mjs [--dist <ordner>] [--js <items-werkbank.js>] [--alle]
       (--js prueft eine andere Fassung des Skripts gegen denselben Bau —
       so wird die Gegenprobe gefahren.)
   ============================================================ */

import { readFileSync, existsSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { oeffneSeite } from './lib/pruefstand.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? resolve(argv[i + 1]) : null; };
const DIST = opt('--dist') || resolve(ROOT, 'dist');
const JS = opt('--js') || join(DIST, 'assets', 'items-werkbank.js');
const ALLE = argv.includes('--alle');
if (!existsSync(DIST)) { console.error(`verify:werkbank-items: ${DIST} fehlt — erst npm run build.`); process.exit(2); }

/* ---------- Klinken (gemessen 27.11.2026 am gebauten Stand, je Sprache) ----------
 * Etwas unter dem Messwert; nach oben nachziehen, nach unten nur per Commit
 * mit Ursache. „gleichnamig“ hat keine Klinke: seit den Zusammenlegungen vom
 * 26.11.2026 gibt es keine gleichnamigen Item-Seiten mehr (0 = 0 wird trotzdem
 * verglichen, sobald wieder welche entstehen). */
const KLINKE = {
  // 03.12.2026 von 9.400 gesenkt, zwei Ursachen am selben Tag: 74 Sitz-Namen
  // ohne Gegenstand im Spiel gingen (scripts/lib/katalog-namensreste.mjs), und
  // 150 leere Namens-Eintraege (Kurz- und Altnamen vorhandener Items aus
  // global.ini, ohne Daten und ohne Seite) sind keine eigenen Katalog-Eintraege
  // mehr (datamine-items.mjs, etiketten).
  // 04.12.2026 nachgezogen: 47 Etiketten bleiben, weil sie ab Werk sitzen.
  // 04.12.2026 9.230 -> 8.540 gesenkt: Krisz' Auswahl nimmt 687 Eintraege ohne
  // Gegenstand im Spiel aus dem Katalog (9.282 -> 8.595; 5 ihrer 692 Namen hatte
  // der Etiketten-Schritt schon ausgelassen; scripts/lib/katalog-namensreste-auswahl.json).
  items: 8540, // Items im Katalog der Werkbank (8.595)
  blaetter: 5700, // davon mit Datenblatt, verglichen (5.783)
  wege: 5550, // Blaetter mit mindestens einem Weg (5.645)
  missionen: 660, // Blaetter mit Missionen zum Bauplan (686)
  serie: 260, // Blaetter mit Schiffen ab Werk (277)
  aehnlich: 5700, // Blaetter mit aehnlichen Items (5.781)
  setPreis: 2100, // Blaetter mit Set-Preis (2.182)
  werkzeuge: 130, // Blaetter mit Wegen in die Werkzeuge (139)
  fahrzeug: 170, // Fahrzeug-Items mit Datenblatt (178)
  spanne: 1450, // Blaetter mit Preisspanne (1.499)
  // 56.000 -> 54.000 am 22.12.2026 (Alpha 5.0, gemessen 55.989): in 5.0 traegt
  // nur noch 1 Item den Eltern-Tag Armor.FPS, den LootTable.Armor der aelteren
  // Belegungen (Schrottplaetze, Hoehlen, Aussenposten, Kareah …) exakt verlangt;
  // ~1.690 Ruestungsteile verlieren dort ihre Fundort-Zeile. Fundort-Zeilen mit
  // System gesamt 33.982 -> 31.929.
  systemZeilen: 54000, // verglichene Bezugszeilen mit System (55.989)
  werte: 3650, // Blaetter mit technischen Daten (3.773)
  werteZeilen: 11000, // verglichene Wertezeilen (11.285)
  sets: 135, // Sets der Werkbank, auf Blatt-Links geprueft (143)
  verlinkt: 5950, // [14] Karten, deren Name aufs vorhandene Datenblatt zeigt (6.036)
};

/* ---------- Pruefnaht wie in verify:clienttext ---------- */
const QUELLE = readFileSync(JS, 'utf8');
const ANKER = QUELLE.lastIndexOf('})();');
if (ANKER < 0 || QUELLE.slice(ANKER + 5).trim() !== '') {
  console.error(`verify:werkbank-items: ${JS} endet nicht mit "})();" — die Pruefnaht findet ihren Platz nicht.`);
  process.exit(1);
}
const NAHT = `
  window.__pruefnaht = {
    bereit: function () { return bereit; },
    ladeFehler: function () { return ladeFehler; },
    laden: function () { return Promise.all([ladeCraft(), typeof ladeWege === 'function' ? ladeWege() : null]); },
    wege: function () { return typeof WEGE === 'undefined' ? null : WEGE; },
    leere: function () { if (io) io.disconnect(); el.gitter.innerHTML = ''; },
    items: function () { return ITEMS; },
    sets: function () { return SETLISTE; },
    blatt: function (it) {
      el.inh.innerHTML = blattItem(it);
      craftEinsetzen(it, document.getElementById('wzb-craft'));
      if (typeof wegeEinsetzen === 'function') wegeEinsetzen(it, document.getElementById('wzb-wege'), document.getElementById('wzb-mehr'));
      return el.inh.innerHTML;
    },
    satz: function (st) { return blattSatz(st); }
  };
`;
const CODE = QUELLE.slice(0, ANKER) + NAHT + QUELLE.slice(ANKER);
const SKRIPT = '/assets/items-werkbank.js';

/* ---------- Lesen ---------- */
// Entitäten in einem Durchgang: aus '&amp;quot;' wird '&quot;', nicht doppelt entschlüsselt '"'.
const ENT = { '&amp;': '&', '&#39;': "'", '&#x27;': "'", '&quot;': '"' };
const text = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;| /g, ' ').replace(/&(?:amp|#39|#x27|quot);/g, (e) => ENT[e]).replace(/\s+/g, ' ').replace(/\s+([·.,)])/g, '$1').trim();
const ab = (s, marke, ende) => {
  const i = s.indexOf(marke);
  if (i < 0) return null;
  const j = s.indexOf(ende, i);
  return s.slice(i, j < 0 ? undefined : j);
};
const alle = (re, s) => [...s.matchAll(re)].map((m) => m[1]);
/** [13] Werte-Zeilen „Bezeichnung=Wert“ in Folge der Seite. */
const werteZeilen = (re, s) => [...s.matchAll(re)].map((m) => `${text(m[1])}=${text(m[2])}`).join('|');
/** [10] Je Bezugszeile „Ort=System“, sortiert (mehrfache Zeilen bleiben
 *  mehrfach): nur so faellt auf, wenn zwei Zeilen ihre Systeme tauschen. */
function zeilenPaare(s, tag, ortRe) {
  const out = [];
  for (const m of s.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))) {
    const sys = /\sdata-sys="([^"]*)"/.exec(m[1]);
    if (!sys) continue;
    const ort = ortRe.exec(m[2]);
    out.push(`${ort ? text(ort[1]) : '?'}=${sys[1]}`);
  }
  return out.sort().join('|');
}

/** Was das gebaute Datenblatt beantwortet. */
function blattAntworten(html) {
  const bw = ab(html, 'id="so-bekommst-du-es"', '</section>') ?? '';
  // Nur die Herstellen-Karte: bis zur naechsten Karte (<li class="bw-weg…),
  // die Missionszeilen sind klassenlose <li>. Bis </section> gelesen, zaehlte
  // die Liste der Missionsbelohnung-Karte mit, wenn der Bauplan keine
  // eigenen Missionen hat.
  const her = ab(bw, 'data-weg="herstellen"', '<li class="bw-weg') ?? '';
  const herUl = ab(her, 'bw-zeilen--links', '</ul>') ?? '';
  const mehr = /#missionen"[^>]*>\+\s*([\d.,]+)/.exec(herUl);
  const misLi = (herUl.match(/<li\b/g) ?? []).length;
  const serie = ab(html, 'id="serie"', '</section>') ?? '';
  const aeh = ab(html, 'data-aehnlich', '</ul>') ?? '';
  const zw = ab(html, 'dp-zwilling', '</p>') ?? '';
  const setp = /<p\b[^>]*data-set-preis[^>]*>([\s\S]*?)<\/p>/.exec(html);
  const wz = ab(html, 'id="werkzeuge"', '</section>') ?? '';
  const tab = ab(html, 'dp-bezug', '</table>') ?? '';
  const spanne = /class="dp-key"[^>]*><b[^>]*>(?:Preisspanne|Price range)<\/b><span[^>]*>([^<]*)<\/span>/.exec(html);
  return {
    wege: alle(/data-weg="([a-z-]+)"/g, bw).sort().join(','),
    missionen: mehr ? misLi - 1 + Number(mehr[1].replace(/[.,]/g, '')) : misLi,
    serie: (serie.match(/<a class="dp-chip"/g) ?? []).length,
    serieNamen: alle(/<a class="dp-chip"[^>]*>([\s\S]*?)<\/a>/g, serie).map(text).sort().join('|'),
    aehnlich: alle(/<li data-item="([^"]+)"/g, aeh).join(','),
    zwilling: alle(/href="(?:\/de)?\/items\/([^"/]+)\.html"/g, zw).sort().join(','),
    setPreis: setp ? text(setp[1]) : '',
    werkzeuge: (wz.match(/<a\b/g) ?? []).length,
    fahrzeug: html.includes('data-specs-schiff'),
    spanne: spanne ? spanne[1].trim() : '',
    // Ort = Text der ersten Zelle bis zur Unterzeile (dp-wo: wo im System).
    systeme: zeilenPaare(tab, 'tr', /<td\b[^>]*>([^<]*)/),
    // Technische Daten und je Variante (ItemDetail.astro: li.dp-stat).
    werte: werteZeilen(/<li class="dp-stat"[^>]*>\s*<b[^>]*>([\s\S]*?)<\/b>\s*<span[^>]*>([\s\S]*?)<\/span>/g, html),
  };
}

/** Was das Blatt der Werkbank beantwortet. */
function werkbankAntworten(html) {
  // Die Wege stehen seit dem 28.11.2026 als Knoepfe mit ihren Teilen
  // (Verkaufsstellen, Fundorte, Missionen) vor „Mehr zum Item“.
  const wege = ab(html, 'id="wzb-wege"', 'id="wzb-abs"') ?? '';
  const mis = /data-missionen="(\d+)"/.exec(wege);
  const aeh = ab(html, 'data-aehnlich', '</ul>') ?? '';
  const zw = ab(html, 'wzb-zw', '</p>') ?? '';
  const setp = /<p\b[^>]*data-set-preis[^>]*>([\s\S]*?)<\/p>/.exec(html);
  const serie = /data-serie="(\d+)"/.exec(html);
  const spanne = /data-spanne="?[^>]*>([^<]*)</.exec(html);
  // Jede Bezugsliste: jeder Weg hat seine eigene (Kaufen, Finden, Sonderweg).
  const liste = [...html.matchAll(/<ul class="wzb-q"[^>]*>[\s\S]*?<\/ul>/g)].map((m) => m[0]).join('');
  return {
    wege: alle(/data-weg="([a-z-]+)"/g, wege).sort().join(','),
    missionen: mis ? Number(mis[1]) : 0,
    serie: serie ? Number(serie[1]) : 0,
    serieChips: (html.match(/<a class="wz-tag" href=/g) ?? []).length,
    serieNamen: [...html.matchAll(/<ul class="wzb-chips wzb-serie"[^>]*>([\s\S]*?)<\/ul>/g)]
      .flatMap((m) => alle(/<a class="wz-tag" href=[^>]*>([\s\S]*?)<\/a>/g, m[1])).map(text).sort().join('|'),
    aehnlich: alle(/<li data-item="([^"]+)"/g, aeh).join(','),
    zwilling: alle(/data-oeffne="([^"]+)"/g, zw).sort().join(','),
    setPreis: setp ? text(setp[1]) : '',
    werkzeuge: (html.match(/data-werkzeug="/g) ?? []).length,
    fahrzeug: html.includes('data-fahrzeug'),
    spanne: spanne ? spanne[1].trim() : '',
    systeme: zeilenPaare(liste, 'li', /<b>([^<]*)<\/b>/),
    werte: werteZeilen(/<div class="wzb-wert"[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>\s*<b[^>]*>([\s\S]*?)<\/b>/g, html),
    melden: html.includes('data-melden'),
  };
}

// [11] Ziele, die fuer Menschen nicht mehr da sind: Datenblaetter und
// Verzeichnisse. Die Kennung im Meldeformular (?wert=/items/<id>.html) ist
// ein Wert, kein Ziel: gelesen wird nur der Pfad vor dem „?“.
const BLATT_ZIEL = [
  [/^\/(?:de\/)?items\/category\//, 'Kategorieliste'],
  [/^\/(?:de\/)?items\/[^/]+\.html$/, 'Item-Datenblatt'],
  [/^\/(?:de\/)?crafting\.html$/, 'Blueprint-Verzeichnis'],
  [/^\/(?:de\/)?crafting\//, 'Bauplan-Blatt oder Blueprint-Kategorie'],
  [/^\/(?:de\/)?schiffe\/[^/]+\.html$/, 'Schiffsdatenblatt'],
  [/^\/(?:de\/)?missionen\/[^/]+\.html$/, 'Missionsblatt'],
  [/^\/(?:de\/)?armor-sets\.html$/, 'Set-Seite'],
];
// Jedes href eines Ankers, gleich wie zitiert, aufgeloest wie im Browser
// gegen die Seite der Werkbank: auch „items/x.html“ fuehrt aufs Blatt.
const HREF = /<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi;
function blattZiele(html, seite) {
  const out = [];
  const basis = new URL(seite, 'https://pruef.invalid/');
  for (const m of html.matchAll(HREF)) {
    const roh = (m[1] ?? m[2] ?? m[3] ?? '').replace(/&(?:amp|#39|#x27|quot);/g, (e) => ENT[e]).trim();
    let url;
    try { url = new URL(roh, basis); } catch { out.push(`unlesbares Ziel ${roh}`); continue; }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') continue;
    for (const [re, name] of BLATT_ZIEL) if (re.test(url.pathname)) { out.push(`${name} ${roh}`); break; }
  }
  return out;
}

/* ---------- Lauf ---------- */
const esbuild = await import('esbuild');
const buendel = new Map();
const SEITEN = { en: 'items.html', de: 'de/items.html' };
const fehler = [];
const zahl = {};
const t0 = Date.now();
const de = (n) => n.toLocaleString('de-DE');

for (const [lang, seite] of Object.entries(SEITEN)) {
  if (!existsSync(join(DIST, seite))) { fehler.push(`${seite} fehlt — die Items-Werkbank ist nicht im Bau`); continue; }
  let naht = false, p;
  try {
    p = await oeffneSeite({
      dist: DIST, seite, esbuild, buendel, sprache: lang === 'de' ? 'de-DE' : 'en-US',
      umbau: (name, code) => {
        if (name !== SKRIPT) return code;
        naht = true;
        return CODE;
      },
    });
  } catch (err) { fehler.push(`${lang}: ${seite} laesst sich nicht oeffnen — ${err.message}`); continue; }
  if (!naht) { fehler.push(`${lang}: ${seite} laedt ${SKRIPT} nicht — Skript umbenannt? Dann SKRIPT hier nachziehen.`); p.schliesse(); continue; }
  await p.settle(3000);
  const n = p.window.__pruefnaht;
  if (!n || !n.bereit()) { fehler.push(`${lang}: der Item-Katalog ist nicht geladen — dbUrl in window.__WZI pruefen`); p.schliesse(); continue; }
  await n.laden();
  await p.settle(500);
  if (!n.wege()) fehler.push(`${lang}: /items-wege.json ist nicht geladen — wegeUrl in window.__WZI, Datei in dist/ und Laenge gegen den Katalog pruefen`);
  n.leere();
  const z = (zahl[lang] = { items: 0, blaetter: 0, wege: 0, missionen: 0, serie: 0, aehnlich: 0, zwilling: 0, setPreis: 0, werkzeuge: 0, fahrzeug: 0, spanne: 0, systemZeilen: 0, werte: 0, werteZeilen: 0, doppelOrt: 0, sets: 0, verlinkt: 0 });
  const blattOrdner = join(DIST, lang === 'de' ? 'de/items' : 'items');
  const melde = (it, was) => fehler.push(`${lang}: ${it.id} — ${was}`);
  for (const it of n.items()) {
    let html;
    try { html = n.blatt(it); } catch (err) { melde(it, `Blatt der Werkbank bricht ab: ${err.message}`); continue; }
    p.ernte();
    z.items++;
    for (const ziel of blattZiele(html, seite)) melde(it, `[11] Blatt der Werkbank fuehrt aufs ${ziel}`);
    const w = werkbankAntworten(html);
    if (!w.melden) melde(it, '[12] kein „Falschen Wert melden“ im Blatt der Werkbank');
    const datei = join(blattOrdner, `${it.id}.html`);
    const hatBlatt = existsSync(datei);
    if (!!it._page !== hatBlatt) melde(it, hatBlatt
      ? '[14] Karte ohne Link, obwohl es das Datenblatt gibt — hasPage() in der Werkbank laeuft isIndexable() davon'
      : '[14] Karte verlinkt aufs Datenblatt, das es nicht gibt (404) — hasPage() in der Werkbank laeuft isIndexable() davon');
    else if (hatBlatt) z.verlinkt++;
    if (!hatBlatt) continue;
    z.blaetter++;
    const b = blattAntworten(readFileSync(datei, 'utf8'));
    if (b.wege) z.wege++;
    if (b.wege !== w.wege) melde(it, `[1] Wege: Blatt [${b.wege}], Werkbank [${w.wege}]`);
    if (b.missionen) z.missionen++;
    if (b.missionen !== w.missionen) melde(it, `[2] Missionen zum Bauplan: Blatt ${b.missionen}, Werkbank ${w.missionen}`);
    if (b.serie) z.serie++;
    if (b.serie !== w.serie || w.serie !== w.serieChips) melde(it, `[3] ab Werk: Blatt ${b.serie} Schiffe, Werkbank ${w.serie} (${w.serieChips} verlinkt)`);
    else if (b.serieNamen !== w.serieNamen) melde(it, `[3] ab Werk: Blatt [${b.serieNamen}], Werkbank [${w.serieNamen}]`);
    if (b.aehnlich) z.aehnlich++;
    if (b.aehnlich !== w.aehnlich) melde(it, `[4] aehnliche Items: Blatt [${b.aehnlich}], Werkbank [${w.aehnlich}]`);
    if (b.zwilling) z.zwilling++;
    if (b.zwilling !== w.zwilling) melde(it, `[5] gleichnamige Items: Blatt [${b.zwilling}], Werkbank [${w.zwilling}]`);
    if (b.setPreis) z.setPreis++;
    if (b.setPreis !== w.setPreis) melde(it, `[6] Set-Preis: Blatt „${b.setPreis}“, Werkbank „${w.setPreis}“`);
    if (b.werkzeuge) z.werkzeuge++;
    if (b.werkzeuge !== w.werkzeuge) melde(it, `[7] Werkzeuge: Blatt ${b.werkzeuge}, Werkbank ${w.werkzeuge}`);
    if (b.fahrzeug) z.fahrzeug++;
    if (b.fahrzeug !== w.fahrzeug) melde(it, `[8] Fahrzeug: Blatt ${b.fahrzeug ? 'zeigt aufs Schiff' : 'ohne'}, Werkbank ${w.fahrzeug ? 'zeigt in die Schiffsliste' : 'ohne'}`);
    if (b.spanne) z.spanne++;
    if (b.spanne !== w.spanne) melde(it, `[9] Preisspanne: Blatt „${b.spanne}“, Werkbank „${w.spanne}“`);
    z.systemZeilen += b.systeme ? b.systeme.split('|').filter((s) => !s.endsWith('=ohne')).length : 0;
    if (b.systeme !== w.systeme) melde(it, `[10] Systeme der Bezugszeilen: Blatt [${b.systeme}], Werkbank [${w.systeme}]`);
    // Der Paarschluessel ist der Ortsname. Steht derselbe Ort auf einem Blatt
    // zweimal mit verschiedenen Systemen, faellt ein Tausch dieser beiden
    // Zeilen nicht auf (CodeRabbit zu PR #487; am 27.11.2026 auf keinem
    // Blatt). Dann reisst das Tor, statt still ungenau zu vergleichen: der
    // Schluessel braucht ein weiteres Merkmal der Zeile.
    const proOrt = new Map();
    for (const paar of b.systeme ? b.systeme.split('|') : []) {
      const k = paar.lastIndexOf('=');
      const ort = paar.slice(0, k);
      if (!proOrt.has(ort)) proOrt.set(ort, []);
      proOrt.get(ort).push(paar.slice(k + 1));
    }
    for (const [ort, sys] of proOrt) {
      if (sys.length < 2) continue;
      z.doppelOrt++;
      if (new Set(sys).size > 1) melde(it, `[10] Paarschluessel nicht eindeutig: „${ort}“ steht ${sys.length}-mal unter den Bezugszeilen des Blatts, mit ${[...new Set(sys)].join(' und ')} — ein Tausch dieser Zeilen fiele nicht auf; der Schluessel braucht ein weiteres Merkmal`);
    }
    if (b.werte) { z.werte++; z.werteZeilen += b.werte.split('|').length; }
    if (b.werte !== w.werte) melde(it, `[13] Technische Daten: Blatt [${b.werte}], Werkbank [${w.werte}]`);
  }
  for (const st of n.sets()) {
    let html;
    try { html = n.satz(st); } catch (err) { fehler.push(`${lang}: Set ${st.id} — Blatt bricht ab: ${err.message}`); continue; }
    z.sets++;
    for (const ziel of blattZiele(html, seite)) fehler.push(`${lang}: Set ${st.id} — [11] Blatt der Werkbank fuehrt aufs ${ziel}`);
  }
  for (const f of p.fehler.splice(0)) fehler.push(`${lang}: ${seite} — ${f}`);
  p.schliesse();
}

/* ---------- Selbstauskunft ---------- */
console.log(`verify:werkbank-items — Bau ${DIST}, Skript ${JS === join(DIST, 'assets', 'items-werkbank.js') ? 'ausgeliefert' : JS} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
for (const [lang, z] of Object.entries(zahl)) {
  console.log(`${lang}: ${de(z.items)} Items, ${de(z.blaetter)} mit Datenblatt verglichen · Wege ${de(z.wege)} · Missionen ${de(z.missionen)} · ab Werk ${de(z.serie)} · aehnlich ${de(z.aehnlich)} · gleichnamig ${de(z.zwilling)} · Set-Preis ${de(z.setPreis)} · Werkzeuge ${de(z.werkzeuge)} · Fahrzeug ${de(z.fahrzeug)} · Spanne ${de(z.spanne)} · Systemzeilen ${de(z.systemZeilen)} (Orte doppelt ${de(z.doppelOrt)}) · Werte ${de(z.werte)} (${de(z.werteZeilen)} Zeilen) · ${z.sets} Sets · Karte=Blatt ${de(z.verlinkt)}`);
  for (const [k, min] of Object.entries(KLINKE)) {
    if ((z[k] ?? 0) < min) fehler.push(`${lang}: nur ${de(z[k] ?? 0)} bei „${k}“ (Klinke ${de(min)}) — vergleicht das Tor noch, oder fehlt der Werkbank ein Abschnitt?`);
  }
}
if (!Object.keys(zahl).length) fehler.push('keine Sprache geprueft');

if (fehler.length) {
  const zeige = ALLE ? fehler : fehler.slice(0, 12);
  for (const f of zeige) console.error(`FEHLER ${f}`);
  if (!ALLE && fehler.length > zeige.length) console.error(`… und ${fehler.length - zeige.length} weitere (--alle zeigt jeden)`);
  console.error(`\nverify:werkbank-items: ${fehler.length} FEHLER — die Items-Werkbank beantwortet nicht, was das Datenblatt beantwortet, oder fuehrt Menschen aufs Blatt.`);
  process.exit(1);
}
console.log('\nverify:werkbank-items gruen — die Items-Werkbank beantwortet jede Frage des Item-Datenblatts selbst und fuehrt nirgends auf ein Datenblatt oder Verzeichnis.');
