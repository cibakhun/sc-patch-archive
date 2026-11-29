/* ============================================================
   verify-menuetest.mjs — zeigt der Menuetest das echte Menue, und gibt
   es ihn nur im Vorschau-Bau? (Regel: scripts/lib/menuetest.mjs)

   Der Test misst, ob Spieler ueber das neue Menue finden, was sie suchen.
   Zeigt die Testseite eine andere Liste als das ausgelieferte Menue, misst
   er etwas anderes — und das faellt beim Ansehen nicht auf, weil beide
   Listen plausibel aussehen.

     Live-Bau (dist/build.json staging:false)
       [1] keine Seite des Menuetests in dist/
       [2] keine Seite und keine Daten-Datei nennt ihren Pfad
     Vorschau-Bau (staging:true)
       [3] beide Sprachen da, mit noindex, ohne echtes Menue, ohne Suche,
           ohne Zaehler
       [4] die Liste der Testseite = das Menue einer ausgelieferten Seite
           derselben Sprache (Gruppe, Adresse, Name, Unterzeile, in
           Reihenfolge; die Themen-Zahl hinter „Alle Themen“ zaehlt nicht)
       [5] jede Aufgabe aus MENUETEST_AUFGABEN steht da, mit ihrem Text,
           und ihr Ziel ist eine Seite der Liste
       [6] der Stand auf der Seite passt zu Liste und Aufgaben, die Kennung
           (ohne Namen und Sprache) dazu, und sie ist in beiden Sprachen gleich
       [7] die Wertung (wertung()) mit Probefaellen
       [8] keine andere Seite verlinkt den Test, keine Sitemap nennt ihn
           (auch relativ, ohne Endung oder mit Zeichenreferenzen geschrieben)

   Selbstauskunft: Gruppen, Seiten, Aufgaben und gelesene Dateien, mit
   Klinken. Kein git, kein Netz, kein Kindprozess — liest nur dist/.

     node scripts/verify-menuetest.mjs [--dist <Ordner>]
   ============================================================ */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MENUETEST_AUFGABEN, MENUETEST_DIST_FILES, kennungQuelle, standQuelle, wertung } from './lib/menuetest.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const DIST = arg('--dist') ? resolve(arg('--dist')) : resolve(ROOT, 'dist');

// Klinken, gemessen 28.11.2026 im Vorschau-Bau: 8 Gruppen (sieben Bereiche
// und Konto & Service), 22 Seiten je Sprache; ~19.000 Seiten im Bau.
const KLINKE_GRUPPEN = 8;
const KLINKE_SEITEN = 20;
const KLINKE_DATEIEN = 15000;

// Seite mit dem vollen Menue (SiteNav), gegen deren Menue die Testseite
// verglichen wird. Das Patch-Archiv ist eine Nabe und traegt es immer.
const MENUE_SEITE = { en: 'archiv.html', de: 'de/archiv.html' };
const TEST_SEITE = { en: 'menuetest.html', de: 'de/menuetest.html' };
// Jeder Verweis zaehlt, auch ein relativer („menuetest.html“, „../menuetest“)
// oder einer ohne Endung: ein Link auf die Seite ist einer, egal wie er
// geschrieben ist (CodeRabbit, #492).
const PFAD = /(?:^|[^a-z0-9_-])menuetest(?:\.html)?(?=["'?#\s)<>]|$)/im;

const fehler = [];
const stempel = resolve(DIST, 'build.json');
if (!existsSync(stempel)) {
  console.error('verify-menuetest: dist/build.json fehlt — erst bauen (npm run build).');
  process.exit(1);
}
let vorschau;
try {
  vorschau = JSON.parse(readFileSync(stempel, 'utf8')).staging;
} catch {}
if (typeof vorschau !== 'boolean') {
  console.error('verify-menuetest: dist/build.json nennt `staging` nicht als true/false — unbekannter Bau, das Tor prueft nicht ins Blaue.');
  process.exit(1);
}
console.log(`verify-menuetest: ${vorschau ? 'Vorschau-Bau' : 'Live-Bau'} in ${relative(ROOT, DIST) || DIST}`);

function alle(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) alle(p, out);
    else out.push(relative(DIST, p).split('\\').join('/'));
  }
  return out;
}
const dateien = alle(DIST);
const html = dateien.filter((f) => f.endsWith('.html'));
const daten = dateien.filter((f) => f.endsWith('.json') || f.endsWith('.xml'));
const lies = (f) => readFileSync(resolve(DIST, f), 'utf8');

// Benannte Zeichen, die in Namen oder in einem Pfad vorkommen koennen
// (period, sol: „menuetest&period;html“ ist auch ein Link, CodeRabbit #492).
const ENT = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0',
  period: '.', sol: '/', colon: ':', hyphen: '-', lowbar: '_', quest: '?', num: '#',
};
// Numerische Referenzen auch ohne Semikolon: der Browser liest
// „menuetest&#46html“ ebenfalls als „menuetest.html“ (CodeRabbit, #492).
const entities = (s) =>
  s.replace(/&#(x[0-9a-f]+|\d+);?|&([a-z]+);/gi, (m, num, name) => {
    if (name) return ENT[name.toLowerCase()] ?? m;
    const n = num[0].toLowerCase() === 'x' ? parseInt(num.slice(1), 16) : Number(num);
    return n <= 0x10ffff ? String.fromCodePoint(n) : m;
  });
// Tags werden zu Leerzeichen, nicht zu nichts: so kann kein Rest zweier
// Tags zu einem neuen zusammenwachsen (CodeQL, #492). Die Namen der Liste
// tragen keine inneren Tags; ueberzaehlige Leerzeichen fasst der Schritt
// darunter zusammen.
const text = (s) =>
  entities(s.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
const attr = (tag, name) => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? text(m[1]) : null;
};

/** Andere Seiten und Daten-Dateien, die den Pfad des Tests nennen. */
function verweise(ausser) {
  const out = [];
  for (const f of [...html, ...daten]) {
    if (ausser.includes(f)) continue;
    // Erst der Rohtext, dann (nur wenn er Zeichenreferenzen traegt) der
    // dekodierte: „menuetest&#46;html“ fuehrt auf dieselbe Seite.
    const roh = lies(f);
    const m = PFAD.exec(roh) ?? (/&(?:#|[a-z]+;)/i.test(roh) ? PFAD.exec(entities(roh)) : null);
    if (m) out.push(`dist/${f}: ${m[0]}`);
  }
  return out;
}

if (!vorschau) {
  const da = MENUETEST_DIST_FILES.filter((f) => existsSync(resolve(DIST, f)));
  for (const f of da) fehler.push(`[1] dist/${f} gehoert nicht in den Live-Bau`);
  console.log(`  [1] ${MENUETEST_DIST_FILES.length} Seiten gesucht, ${da.length} gefunden`);
  const v = verweise([]);
  for (const m of v.slice(0, 10)) fehler.push(`[2] ${m}`);
  if (v.length > 10) fehler.push(`[2] … und ${v.length - 10} weitere Dateien mit Verweis`);
  console.log(`  [2] ${html.length} Seiten und ${daten.length} Daten-Dateien gelesen: ${v.length} mit Verweis`);
} else {
  const kennungen = [];
  for (const lang of ['de', 'en']) {
    const f = TEST_SEITE[lang];
    if (!existsSync(resolve(DIST, f))) {
      fehler.push(`[3] dist/${f} fehlt im Vorschau-Bau`);
      continue;
    }
    const s = lies(f);

    // [3] Rahmen: noindex, kein echtes Menue, keine Suche, kein Zaehler.
    const rahmen = [];
    if (!/<meta name="robots" content="[^"]*noindex/.test(s)) rahmen.push('kein noindex');
    if (/snav-deck|id="topbar"/.test(s)) rahmen.push('traegt das echte Menue (SiteNav)');
    if (/<input\b[^>]*type="search"|data-search/.test(s)) rahmen.push('traegt ein Suchfeld');
    if (/data-website-id=/.test(s)) rahmen.push('traegt den Zaehler');
    if (!new RegExp(`<html lang="${lang}"`).test(s)) rahmen.push(`<html lang="${lang}"> fehlt`);
    for (const r of rahmen) fehler.push(`[3] dist/${f}: ${r}`);
    console.log(`  [3] ${lang}: dist/${f} da, Rahmen ${rahmen.length ? 'mit ' + rahmen.length + ' Befund(en)' : 'sauber'}`);

    // Die Liste der Testseite: Gruppen in Reihenfolge, je Gruppe ihre Seiten.
    const gruppenUl = /<ul id="mt-gruppen"[^>]*>([\s\S]*?)<\/ul>/.exec(s)?.[1] ?? '';
    const gruppen = [...gruppenUl.matchAll(/<button\b([^>]*\sdata-gruppe="[^"]*"[^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ key: attr(m[1], 'data-gruppe'), name: text(m[2]) }));
    const listen = new Map(
      [...s.matchAll(/<ul class="mt-seiten"([^>]*)>([\s\S]*?)<\/ul>/g)].map((m) => [
        attr(m[1], 'data-in'),
        {
          name: attr(m[1], 'data-name'),
          seiten: [...m[2].matchAll(/<button\b([^>]*\sdata-seite="[^"]*"[^>]*)>([\s\S]*?)<span class="zeile__sub"[^>]*>([\s\S]*?)<\/span>\s*<\/button>/g)].map((b) => ({
            key: attr(b[1], 'data-seite'),
            href: attr(b[1], 'data-pfad'),
            name: text(b[2]),
            sub: text(b[3]),
          })),
        },
      ]),
    );
    const baum = gruppen.map((g) => ({ key: g.key, name: g.name, seiten: listen.get(g.key)?.seiten ?? [] }));
    for (const g of gruppen) {
      if (!listen.has(g.key)) fehler.push(`[4] ${lang}: Gruppe „${g.name}“ (${g.key}) hat keine Seitenliste`);
      else if (listen.get(g.key).name !== g.name) fehler.push(`[4] ${lang}: Gruppe ${g.key} heisst in der Liste „${g.name}“, ueber ihren Seiten „${listen.get(g.key).name}“`);
    }
    for (const k of listen.keys()) if (!gruppen.some((g) => g.key === k)) fehler.push(`[4] ${lang}: Seitenliste ${k} ohne Gruppe`);
    const testZeilen = baum.flatMap((g) => g.seiten.map((p) => [g.name, p.href, p.name, p.sub]));

    // [4] gegen das ausgelieferte Menue derselben Sprache.
    const mf = MENUE_SEITE[lang];
    let menueZeilen = [];
    if (!existsSync(resolve(DIST, mf))) fehler.push(`[4] dist/${mf} fehlt — kein Menue zum Vergleich`);
    else {
      menueZeilen = [...lies(mf).matchAll(/<a\b([^>]*\sdata-deck-row\b[^>]*)>([\s\S]*?)<\/a>/g)].map((m) => {
        const label = /<span class="snav-deck__label[^"]*"[^>]*>([\s\S]*?)<\/span>/.exec(m[2])?.[1] ?? '';
        const sub = /<span class="snav-deck__sub"[^>]*>([\s\S]*?)<\/span>/.exec(m[2])?.[1] ?? '';
        // „Alle Themen“ zaehlt im Menue die Themen mit („… · 312“), und
        // Feedback nimmt die Seite mit, auf der man steht (?seite=, A8).
        return [attr(m[1], 'data-group'), attr(m[1], 'href')?.replace(/\?seite=[^#]*$/, '') ?? null, text(label), text(sub).replace(/ · \d+$/, '')];
      });
      if (!menueZeilen.length) fehler.push(`[4] dist/${mf}: kein Menue (data-deck-row) gefunden`);
      const n = Math.max(menueZeilen.length, testZeilen.length);
      let abw = 0;
      for (let i = 0; i < n; i++) {
        const a = JSON.stringify(testZeilen[i] ?? null);
        const b = JSON.stringify(menueZeilen[i] ?? null);
        if (a !== b && ++abw <= 8) fehler.push(`[4] ${lang}, Zeile ${i + 1}: Test ${a} ≠ Menue ${b}`);
      }
      if (abw > 8) fehler.push(`[4] ${lang}: … und ${abw - 8} weitere Abweichungen`);
    }
    const seitenZahl = testZeilen.length;
    if (gruppen.length < KLINKE_GRUPPEN) fehler.push(`[4] ${lang}: ${gruppen.length} Gruppen, Klinke ${KLINKE_GRUPPEN}`);
    if (seitenZahl < KLINKE_SEITEN) fehler.push(`[4] ${lang}: ${seitenZahl} Seiten, Klinke ${KLINKE_SEITEN}`);
    console.log(`  [4] ${lang}: ${gruppen.length} Gruppen, ${seitenZahl} Seiten, verglichen mit ${menueZeilen.length} Zeilen des Menues in dist/${mf}`);

    // [5] Aufgaben.
    const ol = /<ol id="mt-aufgaben"[^>]*>([\s\S]*?)<\/ol>/.exec(s)?.[1] ?? '';
    const da = [...ol.matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/g)].map((m) => ({ nr: Number(attr(m[1], 'data-nr')), ziel: attr(m[1], 'data-ziel'), text: text(m[2]) }));
    const schluessel = new Set(baum.flatMap((g) => g.seiten.map((p) => p.key)));
    for (const a of MENUETEST_AUFGABEN) {
      const d = da.find((x) => x.nr === a.nr);
      if (!d) fehler.push(`[5] ${lang}: Aufgabe ${a.nr} fehlt`);
      else {
        if (d.ziel !== a.ziel) fehler.push(`[5] ${lang}: Aufgabe ${a.nr} hat das Ziel ${d.ziel}, erwartet ${a.ziel}`);
        if (d.text !== a.text[lang]) fehler.push(`[5] ${lang}: Aufgabe ${a.nr} lautet „${d.text}“, erwartet „${a.text[lang]}“`);
      }
      if (!schluessel.has(a.ziel)) fehler.push(`[5] ${lang}: Ziel ${a.ziel} von Aufgabe ${a.nr} steht nicht in der Liste`);
    }
    if (da.length !== MENUETEST_AUFGABEN.length) fehler.push(`[5] ${lang}: ${da.length} Aufgaben auf der Seite, ${MENUETEST_AUFGABEN.length} im Plan`);
    console.log(`  [5] ${lang}: ${da.length} Aufgaben, Ziele in der Liste: ${MENUETEST_AUFGABEN.filter((a) => schluessel.has(a.ziel)).length}`);

    // [6] Stand.
    const stand = /<main id="mt"[^>]*\sdata-stand="([0-9a-f]{8})"/.exec(s)?.[1];
    const soll = createHash('sha256').update(standQuelle(baum, lang)).digest('hex').slice(0, 8);
    if (stand !== soll) fehler.push(`[6] ${lang}: Stand auf der Seite ${stand ?? '(keiner)'}, aus Liste und Aufgaben ${soll}`);
    const kennung = /<main id="mt"[^>]*\sdata-kennung="([0-9a-f]{8})"/.exec(s)?.[1];
    const kSoll = createHash('sha256').update(kennungQuelle(baum)).digest('hex').slice(0, 8);
    if (kennung !== kSoll) fehler.push(`[6] ${lang}: Kennung auf der Seite ${kennung ?? '(keine)'}, aus Liste und Aufgaben ${kSoll}`);
    kennungen.push(kennung);
    console.log(`  [6] ${lang}: Stand ${stand ?? '(keiner)'}, Kennung ${kennung ?? '(keine)'}`);
  }
  // Die Kennung merkt sich den Test sprachuebergreifend: eine zweite
  // Sprache ist eine Wiederholung, kein neuer Tester.
  if (kennungen.length === 2 && kennungen[0] !== kennungen[1]) fehler.push(`[6] Kennung DE ${kennungen[0]} ≠ EN ${kennungen[1]}: ein Lauf in der anderen Sprache zaehlte nicht als Wiederholung`);

  // [7] Wertung, Probefaelle.
  const FAELLE = [
    ['direkt richtig', 'refinery', [['g', 'mining'], ['s', 'refinery']], 'refinery', { richtig: true, direkt: true, erster: 'mining' }],
    ['richtig nach anderer Seite im selben Bereich', 'refinery', [['g', 'mining'], ['s', 'mining'], ['s', 'refinery']], 'refinery', { richtig: true, direkt: true, erster: 'mining' }],
    ['richtig mit Umweg', 'refinery', [['g', 'items'], ['z'], ['g', 'mining'], ['s', 'refinery']], 'refinery', { richtig: true, direkt: false, erster: 'items' }],
    ['richtig nach Zurueck in denselben Bereich', 'items', [['g', 'items'], ['z'], ['g', 'items'], ['s', 'items']], 'items', { richtig: true, direkt: false, erster: 'items' }],
    ['falsch', 'loadout', [['g', 'schiffe'], ['s', 'schiffe']], 'schiffe', { richtig: false, direkt: false, erster: 'schiffe' }],
    ['weiss nicht ohne Klick', 'wikelo', [], null, { richtig: false, direkt: false, erster: null }],
    ['weiss nicht nach Klick', 'wikelo', [['g', 'archiv'], ['z']], null, { richtig: false, direkt: false, erster: 'archiv' }],
  ];
  let ok = 0;
  for (const [name, ziel, weg, gewaehlt, soll] of FAELLE) {
    const ist = wertung(ziel, weg, gewaehlt);
    if (JSON.stringify(ist) === JSON.stringify(soll)) ok++;
    else fehler.push(`[7] Wertung „${name}“: ${JSON.stringify(ist)}, erwartet ${JSON.stringify(soll)}`);
  }
  console.log(`  [7] Wertung: ${ok} von ${FAELLE.length} Probefaellen stimmen`);

  // [8] Niemand verlinkt den Test.
  const v = verweise(MENUETEST_DIST_FILES);
  for (const m of v.slice(0, 10)) fehler.push(`[8] ${m}`);
  if (v.length > 10) fehler.push(`[8] … und ${v.length - 10} weitere Dateien mit Verweis`);
  console.log(`  [8] ${html.length} Seiten und ${daten.length} Daten-Dateien gelesen: ${v.length} mit Verweis auf den Test`);
}

if (html.length < KLINKE_DATEIEN) fehler.push(`gelesen: ${html.length} Seiten, Klinke ${KLINKE_DATEIEN} — unvollstaendiger Bau?`);
console.log(`  Selbstauskunft: ${html.length} Seiten (Klinke ${KLINKE_DATEIEN})`);

if (fehler.length) {
  console.error(`\nFEHLER: ${fehler.length}`);
  for (const m of fehler) console.error('  ✗ ' + m);
  process.exit(1);
}
console.log('verify-menuetest: ALLE ZUSICHERUNGEN ERFUELLT ✓');
