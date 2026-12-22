/* ============================================================
   verify-item3d.mjs — steht „In 3D ansehen“ genau dort, wo es hingehoert?

   Items in 3D (Krisz 22.11.2026) zeigt die Modelle der Items als drehbares
   Modell auf Item- und Blueprint-Seite und in der Items-Werkbank. Bis zum
   05.12.2026 nur im Vorschau-Bau wie der Hangar; seitdem in beiden Bauten
   (Krisz 05.12.2026: „wieso kein 3d?“), der Hangar bleibt Vorschau. Die
   Modelle liegen im eigenen Speicher, src/data/item-3d.json nennt je Item
   die Datei. Dieses Tor prueft am gebauten Artefakt, in beiden Bauten:

       [1] ein Dialog steht nur auf Item-, Blueprint- und Werkbank-Seiten
           und laedt den Betrachter /assets/item3d.js mit der
           Kennung seines Inhalts; keine Seite nennt die alten
           Hangar-Adressen (assets/hangar-item3d.js, hangar-item3d.json),
           die der Live-Bau wegraeumt
       [2] die Liste ist wohlgeformt: Dateiname mit Inhaltskennung,
           Groesse plausibel, Ablage https und mit / am Ende; der Name ist
           die Id des Items oder eine fruehere, die per 301 auf das Item
           umzieht (nginx/umzuege.conf)
       [3] jede Item-Seite (EN und DE) eines Items aus der Liste traegt
           genau einen Dialog, und der zeigt auf genau diese Datei unter
           der Ablage; keine andere Item-Seite traegt einen
       [4] jede Blueprint-Seite traegt genau dann einen Dialog, wenn ihr
           Ergebnis-Item (data-bp-item) ein Modell hat, und zwar mit genau
           dieser Datei
       [5] der Betrachter und sein Umgebungslicht liegen in dist/
       [6] Items-Werkbank (/items.html, Krisz 26.11.2026): jede ihrer
           Seiten traegt genau einen Dialog ohne festes Modell, der auf die
           Modell-Liste zeigt (data-i3d-liste, ebenso die Seiten-Einstellung
           i3dListe), und sonst keine Seite; dist/item3d.json ist genau die
           Liste mit der Ablage dieses Baus, und ihre Kennung ?v= passt zum
           Inhalt; der Dialog der Werkbank traegt die Auswahl
           (data-i3d-wahl: andere Farben, Set getragen, Einzelteile; Krisz
           27.11.2026). Die Modell-Liste traegt genau base und items.
       [7] Vorschaubilder der Item-Karten (Krisz 03.12.2026, live seit
           05.12.2026): dist/item-bilder.json ist genau { base, ordner,
           bilder }, wie es aus src/data/item-bild.json und der Modell-Liste
           folgt (je Item mit hochgeladenem Bild die Kennung oder der
           Stamm, nie eine Modelldatei), und jede Werkbank-Seite nennt sie
           mit passender Kennung (bilderListe); item-bild.json ist
           wohlgeformt; Klinke fuer Items mit Bild. Items ohne Bild und
           veraltete Staemme sind WARNUNG (ein neuer Backlauf wartet auf
           scripts/item3d/bilder.mjs), ausser Modellen, die gerendert kein
           Pixel zeigen (leer, benannt in item-bild.json)

   Seit dem 22.12.2026 nur noch mit VB_3D=1 beim Bauen (dist/build.json
   public3d, scripts/lib/public3d-switch.mjs). Ohne ihn entfallen [1] und
   [3] bis [6]; dass dann kein Dialog, kein Betrachter und keine
   Modell-Liste im Bau steht, prueft verify:3d-schalter. Es bleiben [2]
   (die Liste, damit der Schalter jederzeit zurueck kann), [7] (die
   Vorschaubilder sind 2D und bleiben) und
       [8] jede Werkbank-Seite nennt keine Modell-Liste (i3dListe null)

   Selbstauskunft: wie viele Seiten gelesen und wie viele mit Dialog
   gefunden wurden, wie viele Bilder die Bildliste nennt, mit Klinken. Kein git, kein Netz, kein Kindprozess —
   liest nur dist/, assets/item3d.js, die Liste, src/data/item-bild.json und
   nginx/umzuege.conf.

     node scripts/verify-item3d.mjs [--dist <Ordner>]
   ============================================================ */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname, join, basename, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { oeffentlich3dImArtefakt } from './lib/public3d-switch.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const DIST = arg('--dist') ? resolve(arg('--dist')) : resolve(ROOT, 'dist');
const LISTE = resolve(ROOT, 'src/data/item-3d.json');

// Klinken (nur nach oben; nach unten nur per Commit mit Ursache).
const MIN_ITEMSEITEN = 11000; // gelesene Item-Seiten EN+DE (22.11.2026: 11 642)
const MIN_MODELLE = 6000;      // Eintraege der Liste (23.11.2026: 2 422 Ruestungsteile; mit Waffen und Aufsaetzen 2 971; 27.11.2026 ganzer Katalog 6 128)
const MIN_SEITEN = 18500;      // HTML-Seiten ausser der Werkbank (live 05.12.2026: 19 084), die [6] durchsucht (26.11.2026: 19 044)
// Blueprint-Seiten EN+DE, die ihr Ergebnis-Item nennen (23.11.2026: 3 246 von
// 3 252; ohne Item nur Scraper-Module und ein Antrieb ohne eigene Item-Seite).
// Attribut und Dialog haengen am selben linkedItem in BlueprintDetail.astro;
// verliert eine Seite ihr Item, faellt sie hier auf statt still durchzugehen.
const MIN_BP_MIT_ITEM = 3200;
// Seiten der Items-Werkbank (EN und DE): seit dem 26.11.2026 /items.html
// (vorher der Prototyp /items-werkbank.html). Zieht sie um, reisst [6] an
// „fehlt“, bis diese Stelle die neuen Seiten nennt.
const WERKBANK_SEITEN = ['items.html', 'de/items.html'];
const LISTE_DATEI = 'item3d.json';
// Liste der Vorschaubilder ([7], beide Bauten): src/pages/item-bilder.json.ts.
const BILDER_DATEI = 'item-bilder.json';
// Vorschaubilder der Karten ([7]): Staemme mit hochgeladenem Bild.
const BILD_LISTE = resolve(ROOT, 'src/data/item-bild.json');
const STAMM_FORM = /^[a-z0-9][a-z0-9-]*\.[0-9a-f]{8}$/;
const MIN_BILDER = 6100; // Items mit Vorschaubild (erster Lauf 03.12.2026: 6127 von 6128)

const fehler = [];
const fail = (m) => fehler.push(m);
const warnungen = [];
const warnung = (m) => warnungen.push(m);

const stempel = resolve(DIST, 'build.json');
if (!existsSync(stempel)) {
  console.error('verify-item3d: dist/build.json fehlt — erst bauen (npm run build).');
  process.exit(1);
}
// Ohne eindeutigen Stempel waehlte das Tor womoeglich den falschen Zweig
// (ein Vorschau-Bau ohne Betrachter bestuende dann als Live-Bau).
const stagingWert = JSON.parse(readFileSync(stempel, 'utf8')).staging;
if (typeof stagingWert !== 'boolean') {
  console.error(`verify-item3d: dist/build.json nennt staging=${JSON.stringify(stagingWert)} statt true/false — Stempel kaputt, neu bauen.`);
  process.exit(1);
}
const vorschau = stagingWert;
let oeffentlich;
try { oeffentlich = oeffentlich3dImArtefakt(DIST); } catch (e) {
  console.error(`verify-item3d: ${e.message}`);
  process.exit(1);
}
const liste = JSON.parse(readFileSync(LISTE, 'utf8'));
// Ein Probebau darf die Ablage umlenken (ITEM3D_BASE, src/lib/item3d.ts);
// dann muss das Tor mit demselben Wert laufen.
const basisRoh = process.env.ITEM3D_BASE || liste.base;
const BASIS = basisRoh.endsWith('/') ? basisRoh : `${basisRoh}/`;
const eintraege = Object.entries(liste.items ?? {});
console.log(`verify-item3d: ${vorschau ? 'Vorschau-Bau' : 'Live-Bau'} ${oeffentlich ? 'mit 3D — 3D-Knopf, wo es ein Modell gibt' : 'ohne 3D (VB_3D leer) — kein 3D-Knopf, Liste und Vorschaubilder bleiben'}, ${eintraege.length} Modelle in der Liste, Ablage ${BASIS}`);

const DIALOG = /<dialog\b[^>]*\bdata-i3d\b[^>]*>/g;
const MODELL = /\sdata-i3d-model="([^"]*)"/;
const dialoge = (html) => [...html.matchAll(DIALOG)].map((m) => MODELL.exec(m[0])?.[1] ?? '');
// Relativ zu dist/, immer mit / getrennt (auch unter Windows); die Item-ID
// ist der Dateiname ohne .html.
const ordnerHtml = (rel) => {
  const d = join(DIST, rel);
  return existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.html')).map((f) => `${rel}/${f}`) : [];
};
const idVon = (s) => basename(s, '.html');
const BP_ITEM = /\sdata-bp-item="([^"]*)"/g;

const itemSeiten = [...ordnerHtml('items'), ...ordnerHtml('de/items')];
const bpSeiten = [...ordnerHtml('crafting'), ...ordnerHtml('de/crafting')];
let mitDialog = 0;
let bpMitDialog = 0;

// Alle HTML-Seiten unter dir, rekursiv, als absolute Pfade.
const alle = (dir, out = []) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) alle(p, out);
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
};

// [1] — ueber ALLE Seiten, in beiden Bauten (seit 05.12.2026 geht „In 3D
// ansehen“ live, der Hangar nicht). Jeder Dialog laedt den Betrachter unter
// seiner eigenen Adresse /assets/item3d.js mit der Kennung seines Inhalts,
// und keine Seite nennt die alten Hangar-Adressen (assets/hangar-item3d.js,
// hangar-item3d.json): assets/hangar-*.js raeumt der Live-Bau weg
// (scripts/lib/hangar-switch.mjs), der Knopf bliebe dort tot.
if (oeffentlich) {
  const BETRACHTER = 'assets/item3d.js';
  let betrachterKennung = null;
  try { betrachterKennung = createHash('sha1').update(readFileSync(join(ROOT, BETRACHTER))).digest('hex').slice(0, 8); } catch { fail(`[1] ${BETRACHTER} fehlt im Projekt`); }
  const SRC = /\sdata-src="([^"]*)"/;
  const sollSrc = `/${BETRACHTER}?v=${betrachterKennung}`;
  // Wo ein Dialog stehen darf: Item- und Blueprint-Seiten (welche genau,
  // pruefen [3] und [4]) und die Werkbank ([6]). Eine andere Seite mit
  // Dialog sahen diese drei nicht (Hinweis der Code-Analyse auf #549).
  const DARF = (rel) => /^(?:de\/)?(?:items|crafting)\/[^/]+\.html$/.test(rel) || WERKBANK_SEITEN.includes(rel);
  let gelesen = 0;
  let mitDialogen = 0;
  const falsch = [];
  const alt = [];
  const anderswo = [];
  for (const p of alle(DIST)) {
    gelesen++;
    const html = readFileSync(p, 'utf8');
    const rel = p.slice(DIST.length + 1).split(sep).join('/');
    if (html.includes('hangar-item3d')) alt.push(rel);
    const tags = html.includes('data-i3d') ? [...html.matchAll(DIALOG)].map((m) => m[0]) : [];
    DIALOG.lastIndex = 0;
    if (tags.length) mitDialogen++;
    if (tags.length && !DARF(rel)) anderswo.push(rel);
    for (const t of tags) if (SRC.exec(t)?.[1] !== sollSrc) { falsch.push(`${rel} (${SRC.exec(t)?.[1] ?? 'ohne data-src'})`); break; }
  }
  for (const s of alt.slice(0, 5)) fail(`[1] ${s} nennt eine alte Hangar-Adresse des Betrachters (hangar-item3d), die der Live-Bau wegraeumt`);
  if (alt.length > 5) fail(`[1] … und ${alt.length - 5} weitere Seiten mit alter Adresse`);
  for (const s of falsch.slice(0, 5)) fail(`[1] ${s}: Dialog laedt nicht ${sollSrc}`);
  if (falsch.length > 5) fail(`[1] … und ${falsch.length - 5} weitere Seiten mit falschem Betrachter`);
  for (const s of anderswo.slice(0, 5)) fail(`[1] ${s}: 3D-Dialog ausserhalb der Item-, Blueprint- und Werkbank-Seiten`);
  if (anderswo.length > 5) fail(`[1] … und ${anderswo.length - 5} weitere Seiten mit Dialog am falschen Ort`);
  if (existsSync(join(DIST, 'hangar-item3d.json'))) fail('[1] dist/hangar-item3d.json: alte Modell-Liste im Bau (heute /item3d.json)');
  console.log(`  [1] ${gelesen} Seiten gelesen (${vorschau ? 'Vorschau' : 'live'}): ${mitDialogen} mit 3D-Dialog, ${anderswo.length} davon ausserhalb der Item-, Blueprint- und Werkbank-Seiten, ${falsch.length} mit anderem Betrachter als ${sollSrc}, ${alt.length} mit alter Hangar-Adresse`);
}

{
  // [2]
  // Ablage: https, Wurzelpfad, ohne Zugangsdaten, Query oder Fragment — sonst
  // landete der angehaengte Dateiname nicht im Pfad.
  let basisOk = false;
  try {
    const u = new URL(liste.base);
    basisOk = u.protocol === 'https:' && u.pathname === '/' && !u.username && !u.password && !u.search && !u.hash && u.href === liste.base;
  } catch { /* basisOk bleibt false */ }
  if (!basisOk) fail(`[2] Ablage ${liste.base}: erwartet https://<host>/ ohne Pfad, Zugangsdaten, Query oder Fragment`);
  // Eine Datei darf auch eine fruehere Adresse ihres Items tragen, aber nur,
  // wenn nginx/umzuege.conf genau diese Adresse auf das Item umleitet: so
  // heissen die Modelle nach dem Zusammenlegen gleichnamiger Items (IA C8,
  // scripts/namen-zusammenfuehren.mjs: lynx-legs-2 -> lynx-legs), bis der
  // naechste Massenlauf sie unter der neuen Id ablegt. Eine Datei unter
  // fremdem Namen ohne Umzug bleibt ein Fehler.
  const frueher = new Map(); // id -> fruehere Ids laut Umzug
  for (const z of readFileSync(resolve(ROOT, 'nginx/umzuege.conf'), 'utf8').split('\n')) {
    const m = /^\/items\/([a-z0-9-]+)\.html \/items\/([a-z0-9-]+)\.html;$/.exec(z.trim());
    if (m) frueher.set(m[2], [...(frueher.get(m[2]) ?? []), m[1]]);
  }
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let unterFrueheremNamen = 0;
  const dateien = new Map();
  for (const [id, e] of eintraege) {
    if (!Array.isArray(e) || e.length !== 2) { fail(`[2] ${id}: Eintrag ist nicht [Datei, KB]`); continue; }
    const [datei, kb] = e;
    const passt = (x) => new RegExp(`^m/${esc(x)}\\.[0-9a-f]{8}\\.glb$`).test(datei);
    if (!passt(id)) {
      if ((frueher.get(id) ?? []).some(passt)) unterFrueheremNamen++;
      else fail(`[2] ${id}: Datei ${datei} — erwartet m/${id}.<8 Hexzeichen>.glb (oder eine fruehere Adresse des Items, die nginx/umzuege.conf auf /items/${id}.html umleitet)`);
    }
    if (!(kb > 0 && kb < 20480)) fail(`[2] ${id}: ${kb} KB ist nicht plausibel (0 bis 20 MB)`);
    dateien.set(id, BASIS + datei);
  }
  console.log(`  [2] ${eintraege.length} Eintraege geprueft, davon ${unterFrueheremNamen} unter einer frueheren Adresse des Items (Umzug in nginx/umzuege.conf)`);

  if (!oeffentlich) {
    // [8] Ohne 3D nennt die Werkbank keine Modell-Liste; ihr Skript zeigt
    // dann keinen Knopf (C.i3dListe, assets/items-werkbank.js).
    let ohneListe = 0;
    for (const s of WERKBANK_SEITEN) {
      const p = join(DIST, s);
      if (!existsSync(p)) { fail(`[8] dist/${s} fehlt — Werkbank nicht gebaut?`); continue; }
      const cfg = /"i3dListe":("[^"]*"|null)/.exec(readFileSync(p, 'utf8'))?.[1];
      if (cfg === 'null') ohneListe++;
      else fail(`[8] ${s}: Seiten-Einstellung i3dListe=${cfg ?? '(fehlt)'}, erwartet null in einem Bau ohne VB_3D=1`);
    }
    console.log(`  [1] [3] [4] [5] [6] entfallen (Bau ohne VB_3D=1, Abwesenheit prueft verify:3d-schalter)`);
    console.log(`  [8] ${WERKBANK_SEITEN.length} Werkbank-Seiten gelesen: ${ohneListe} ohne Modell-Liste (Soll ${WERKBANK_SEITEN.length})`);
  } else {
  // [3]
  let ohneSeite = 0;
  for (const s of itemSeiten) {
    const id = idVon(s);
    const gefunden = dialoge(readFileSync(join(DIST, s), 'utf8'));
    const soll = dateien.get(id);
    if (gefunden.length) mitDialog++;
    if (soll && gefunden.length !== 1) fail(`[3] ${s}: ${gefunden.length} 3D-Dialoge, erwartet genau einer`);
    else if (soll && gefunden[0] !== soll) fail(`[3] ${s}: Dialog zeigt auf ${gefunden[0] || '(nichts)'}, erwartet ${soll}`);
    else if (!soll && gefunden.length) fail(`[3] ${s}: 3D-Dialog ohne Eintrag in src/data/item-3d.json`);
  }
  const seitenIds = new Set(itemSeiten.map(idVon));
  for (const [id] of eintraege) if (!seitenIds.has(id)) ohneSeite++;
  console.log(`  [3] ${itemSeiten.length} Item-Seiten gelesen: ${mitDialog} mit 3D-Dialog (Soll ${2 * (eintraege.length - ohneSeite)}), ${ohneSeite} Modelle ohne eigene Item-Seite`);
  if (mitDialog !== 2 * (eintraege.length - ohneSeite)) fail(`[3] ${mitDialog} Item-Seiten mit Dialog, erwartet ${2 * (eintraege.length - ohneSeite)} (EN und DE je Modell mit Seite)`);

  // [4] Die Seite nennt ihr Ergebnis-Item (data-bp-item); daraus folgt, ob
  // und welches Modell hier stehen muss.
  let bpMitItem = 0;
  let bpSoll = 0;
  const bpOhneItem = [];
  for (const s of bpSeiten) {
    const html = readFileSync(join(DIST, s), 'utf8');
    const gefunden = dialoge(html);
    const items = [...html.matchAll(BP_ITEM)].map((m) => m[1]);
    if (items.length > 1) { fail(`[4] ${s}: ${items.length}× data-bp-item, erwartet hoechstens eins`); continue; }
    if (items.length) bpMitItem++;
    else bpOhneItem.push(s);
    const soll = items.length ? dateien.get(items[0]) : undefined;
    if (soll) bpSoll++;
    if (gefunden.length) bpMitDialog++;
    if (soll && (gefunden.length !== 1 || gefunden[0] !== soll))
      fail(`[4] ${s}: ${gefunden.length} 3D-Dialog(e) mit ${gefunden.join(', ') || '(nichts)'}, erwartet genau einen mit ${soll}`);
    else if (!soll && gefunden.length)
      fail(`[4] ${s}: 3D-Dialog, aber ${items.length ? `das Ergebnis-Item ${items[0]} hat kein Modell in der Liste` : 'kein Ergebnis-Item (data-bp-item)'}`);
  }
  // Nennt keine Seite mehr ihr Item, liefe [4] leer — das waere kein Befund, sondern Blindheit.
  if (bpSeiten.length && !bpMitItem) fail('[4] keine Blueprint-Seite nennt ihr Ergebnis-Item (data-bp-item) — BlueprintDetail.astro geaendert?');
  else if (bpMitItem < MIN_BP_MIT_ITEM) fail(`[4] ${bpMitItem} Blueprint-Seiten nennen ihr Ergebnis-Item, Klinke ${MIN_BP_MIT_ITEM} — Zuordnung Blueprint -> Item verloren?`);
  console.log(`  [4] ${bpSeiten.length} Blueprint-Seiten gelesen, ${bpMitItem} mit Ergebnis-Item (Klinke ${MIN_BP_MIT_ITEM}): ${bpMitDialog} mit 3D-Dialog (Soll ${bpSoll})`);
  if (bpOhneItem.length) console.log(`      ohne Ergebnis-Item (${bpOhneItem.length}): ${bpOhneItem.slice(0, 8).join(', ')}${bpOhneItem.length > 8 ? ' …' : ''}`);

  // [5]
  for (const f of ['assets/item3d.js', 'vendor/three/addons/environments/RoomEnvironment.js'])
    if (!existsSync(join(DIST, f))) fail(`[5] dist/${f} fehlt — ohne ihn bleibt der Dialog leer`);
  console.log('  [5] Betrachter und Umgebungslicht in dist/ nachgesehen');

  // [6] Werkbank: ein Dialog fuer alle Items, das Modell kommt aus der Liste.
  const listePfad = join(DIST, LISTE_DATEI);
  let listeKennung = null;
  if (!existsSync(listePfad)) fail(`[6] dist/${LISTE_DATEI} fehlt — die Werkbank faende kein Modell (src/pages/item3d.json.ts)`);
  else {
    const roh = readFileSync(listePfad, 'utf8');
    listeKennung = createHash('sha1').update(roh).digest('hex').slice(0, 8);
    let l = null;
    try { l = JSON.parse(roh); } catch { fail(`[6] dist/${LISTE_DATEI} ist kein JSON`); }
    if (l) {
      if (l.base !== BASIS) fail(`[6] dist/${LISTE_DATEI} nennt die Ablage ${l.base}, erwartet ${BASIS}`);
      const ist = Object.entries(l.items ?? {});
      const anders = ist.filter(([id, e]) => JSON.stringify(e) !== JSON.stringify(liste.items?.[id])).map(([id]) => id);
      if (ist.length !== eintraege.length || anders.length)
        fail(`[6] dist/${LISTE_DATEI}: ${ist.length} Eintraege, ${anders.length} abweichend (${anders.slice(0, 5).join(', ')}), erwartet genau src/data/item-3d.json (${eintraege.length})`);
      // Die Vorschaubilder haben seit dem 05.12.2026 ihre eigene Liste ([7]).
      const felder = Object.keys(l).sort().join(',');
      if (felder !== 'base,items') fail(`[6] dist/${LISTE_DATEI} hat die Felder ${felder}, erwartet genau base,items (die Vorschaubilder stehen in dist/${BILDER_DATEI})`);
    }
  }
  const LISTE_ATTR = /\sdata-i3d-liste="([^"]*)"/;
  // Die Auswahl muss im Dialog stehen, und ein auskommentierter Container
  // zaehlt nicht. Ein Durchgang findet Kommentare, Anfang und Ende des
  // Dialogs und den Container zugleich; Treffer, die mit "<!--" beginnen,
  // werden uebersprungen (nichts wird aus dem HTML entfernt, wie in
  // verify:sprachweiche).
  const WAHL_LESEN = /<!--[\s\S]*?(?:-->|$)|<dialog\b[^>]*\bdata-i3d\b[^>]*>|<\/dialog>|<[a-z]+\b[^>]*\sdata-i3d-wahl[\s>=]/g;
  const dialogMitWahl = (html) => {
    let imDialog = false;
    for (const [t] of html.matchAll(WAHL_LESEN)) {
      if (t.startsWith('<!--')) continue;
      if (t.startsWith('</dialog')) { if (imDialog) return false; continue; }
      if (t.startsWith('<dialog')) { imDialog = true; continue; }
      if (imDialog) return true;
    }
    return false;
  };
  let werkbankMitWahl = 0;
  const CFG_LISTE = /"i3dListe":"([^"]*)"/;
  let werkbankMitDialog = 0;
  for (const s of WERKBANK_SEITEN) {
    const p = join(DIST, s);
    if (!existsSync(p)) { fail(`[6] dist/${s} fehlt — Werkbank nicht gebaut?`); continue; }
    const html = readFileSync(p, 'utf8');
    const tags = [...html.matchAll(DIALOG)].map((m) => m[0]);
    if (tags.length !== 1) { fail(`[6] ${s}: ${tags.length} 3D-Dialoge, erwartet genau einer`); continue; }
    if (MODELL.test(tags[0])) fail(`[6] ${s}: der Dialog traegt ein festes Modell; die Werkbank setzt es erst beim Oeffnen`);
    const url = LISTE_ATTR.exec(tags[0])?.[1];
    const soll = `/${LISTE_DATEI}?v=${listeKennung}`;
    if (!url) fail(`[6] ${s}: Dialog ohne data-i3d-liste — die Werkbank wuesste nicht, welche Items ein Modell haben`);
    else if (listeKennung && url !== soll) fail(`[6] ${s}: data-i3d-liste="${url}", erwartet ${soll} (Kennung passt nicht zum Inhalt der Liste)`);
    const cfg = CFG_LISTE.exec(html)?.[1];
    if (cfg !== url) fail(`[6] ${s}: Seiten-Einstellung i3dListe=${cfg ?? '(fehlt)'} passt nicht zum Dialog (${url ?? '(nichts)'})`);
    if (url && cfg === url) werkbankMitDialog++;
    if (dialogMitWahl(html)) werkbankMitWahl++;
    else fail(`[6] ${s}: Dialog ohne Auswahl (data-i3d-wahl) — andere Farben, Set und Einzelteile faenden keinen Platz`);
  }
  // Sonst traegt keine Seite in dist/ die Liste, auch keine in Unterordnern
  // (Item-, Blueprint-Seiten und alle uebrigen).
  let durchsucht = 0;
  const fremd = [];
  for (const p of alle(DIST)) {
    const s = p.slice(DIST.length + 1).split(sep).join('/');
    if (WERKBANK_SEITEN.includes(s)) continue;
    durchsucht++;
    const html = readFileSync(p, 'utf8');
    if (html.includes('data-i3d-liste') && LISTE_ATTR.test(html)) fremd.push(s);
  }
  for (const s of fremd.slice(0, 5)) fail(`[6] ${s}: Dialog mit Modell-Liste ausserhalb der Werkbank`);
  if (fremd.length > 5) fail(`[6] … und ${fremd.length - 5} weitere Seiten mit Modell-Liste`);
  if (durchsucht < MIN_SEITEN) fail(`[6] nur ${durchsucht} andere Seiten durchsucht, Klinke ${MIN_SEITEN} — dist/ unvollstaendig?`);
  console.log(`  [6] ${WERKBANK_SEITEN.length} Werkbank-Seiten gelesen: ${werkbankMitDialog} mit 3D-Dialog und Modell-Liste, ${werkbankMitWahl} mit Auswahl (Soll je ${WERKBANK_SEITEN.length}), Liste ${listeKennung ? `?v=${listeKennung}` : 'fehlt'}; ${durchsucht} andere Seiten durchsucht, ${fremd.length} davon mit Liste`);
  }

  if (eintraege.length < MIN_MODELLE) fail(`Liste: ${eintraege.length} Modelle, Klinke ${MIN_MODELLE}`);
}

// [7] Vorschaubilder der Item-Karten (Krisz 03.12.2026, live seit
// 05.12.2026) — in BEIDEN Bauten. dist/item-bilder.json ist genau das, was
// aus src/data/item-bild.json (Staemme mit hochgeladenem Bild) und der
// Modell-Liste folgt: { base, ordner, bilder: { id: wert } }, wert = die
// Kennung, wenn der Stamm <id>.<kennung> heisst, sonst der ganze Stamm. Die
// Werkbank baut daraus base + ordner + <stamm>.webp. Die Liste nennt keine
// Modelldatei (die nennt die Modell-Liste, [6]).
{
  const bildRoh = JSON.parse(readFileSync(BILD_LISTE, 'utf8'));
  const stamme = Array.isArray(bildRoh.stamme) ? bildRoh.stamme : null;
  if (typeof bildRoh.ordner !== 'string' || !/^b\d+\/$/.test(bildRoh.ordner)) fail(`[7] src/data/item-bild.json: ordner ${JSON.stringify(bildRoh.ordner)}, erwartet b<Fassung>/ (scripts/item3d/bilder.mjs)`);
  if (!stamme) fail('[7] src/data/item-bild.json: stamme ist keine Liste');
  const mitBild = new Set();
  for (const st of stamme ?? []) {
    if (typeof st !== 'string' || !STAMM_FORM.test(st)) { fail(`[7] src/data/item-bild.json: Stamm ${JSON.stringify(st)} hat nicht die Form <name>.<8 hex>`); continue; }
    if (mitBild.has(st)) fail(`[7] src/data/item-bild.json: Stamm ${st} doppelt`);
    mitBild.add(st);
  }
  // Benannte Ausnahmen: Modelle, die gerendert wurden, aber kein Pixel
  // zeigen (z. B. nur Glas). Ihre Karte behaelt das Zeichen; sie zaehlen
  // nicht als fehlendes Bild, und wer kein Modell der Liste mehr ist,
  // meldet sich wie ein veralteter Stamm.
  const leerRoh = bildRoh.leer;
  if (!Array.isArray(leerRoh)) fail('[7] src/data/item-bild.json: leer ist keine Liste (scripts/item3d/bilder.mjs --schreibe schreibt sie immer)');
  const leer = new Set();
  for (const st of Array.isArray(leerRoh) ? leerRoh : []) {
    if (typeof st !== 'string' || !STAMM_FORM.test(st)) { fail(`[7] src/data/item-bild.json: leer ${JSON.stringify(st)} hat nicht die Form <name>.<8 hex>`); continue; }
    if (mitBild.has(st)) fail(`[7] src/data/item-bild.json: ${st} steht unter stamme und unter leer`);
    if (leer.has(st)) fail(`[7] src/data/item-bild.json: leer ${st} doppelt`);
    leer.add(st);
  }
  const stammVon = (datei) => /^m\/(.+)\.glb$/.exec(String(datei))?.[1] ?? null;
  const heute = new Set(eintraege.map(([, e]) => stammVon(e?.[0])).filter(Boolean));
  const ohneSoll = eintraege.filter(([, e]) => !mitBild.has(stammVon(e?.[0]))).map(([id]) => id).sort();
  const mitZahl = eintraege.length - ohneSoll.length;
  const veraltet = [...mitBild, ...leer].filter((st) => !heute.has(st));
  const fehlend = ohneSoll.filter((id) => !leer.has(stammVon(liste.items[id]?.[0])));
  // Soll der Liste, unabhaengig von src/lib/item3d.ts nachgerechnet.
  const sollBilder = {};
  for (const [id, e] of [...eintraege].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))) {
    const st = stammVon(e?.[0]);
    if (!st || !mitBild.has(st)) continue;
    const k = st.startsWith(`${id}.`) ? st.slice(id.length + 1) : '';
    sollBilder[id] = /^[0-9a-f]{8}$/.test(k) ? k : st;
  }
  const bilderPfad = join(DIST, BILDER_DATEI);
  let bilderKennung = null;
  let gezeigt = 0;
  if (!existsSync(bilderPfad)) fail(`[7] dist/${BILDER_DATEI} fehlt — die Karten der Werkbank blieben ohne Vorschaubild (src/pages/item-bilder.json.ts)`);
  else {
    const roh = readFileSync(bilderPfad, 'utf8');
    bilderKennung = createHash('sha1').update(roh).digest('hex').slice(0, 8);
    let l = null;
    try { l = JSON.parse(roh); } catch { fail(`[7] dist/${BILDER_DATEI} ist kein JSON`); }
    if (l) {
      const felder = Object.keys(l).sort().join(',');
      if (felder !== 'base,bilder,ordner') fail(`[7] dist/${BILDER_DATEI} hat die Felder ${felder}, erwartet genau base,bilder,ordner`);
      if (l.base !== BASIS) fail(`[7] dist/${BILDER_DATEI} nennt die Ablage ${l.base}, erwartet ${BASIS}`);
      if (l.ordner !== bildRoh.ordner) fail(`[7] dist/${BILDER_DATEI}: ordner ${JSON.stringify(l.ordner)}, erwartet ${JSON.stringify(bildRoh.ordner)} aus src/data/item-bild.json`);
      const ist = l.bilder && typeof l.bilder === 'object' && !Array.isArray(l.bilder) ? l.bilder : {};
      gezeigt = Object.keys(ist).length;
      const zuViel = Object.keys(ist).filter((id) => !(id in sollBilder));
      const zuWenig = Object.keys(sollBilder).filter((id) => !(id in ist));
      const anders = Object.keys(sollBilder).filter((id) => id in ist && ist[id] !== sollBilder[id]);
      if (zuViel.length || zuWenig.length || anders.length)
        fail(`[7] dist/${BILDER_DATEI}: ${zuViel.length} zu viel (z. B. ${zuViel.slice(0, 3).join(', ') || '—'}), ${zuWenig.length} fehlen (z. B. ${zuWenig.slice(0, 3).join(', ') || '—'}), ${anders.length} mit anderem Bild (z. B. ${anders.slice(0, 3).join(', ') || '—'}) — eine Karte zeigte ein Bild, das es nicht gibt, ein falsches oder keins, obwohl es eins gibt`);
      // Die Liste nennt Bilder, keine Modelle: kein Wert darf auf eine
      // Modelldatei zeigen (die gehoeren nur in den Vorschau-Bau, [1]).
      const modellig = Object.entries(ist).filter(([, v]) => typeof v !== 'string' || /[/]|\.glb$/.test(v)).map(([id]) => id);
      if (modellig.length) fail(`[7] dist/${BILDER_DATEI}: ${modellig.length} Werte sind kein Bildname (z. B. ${modellig.slice(0, 3).join(', ')})`);
    }
  }
  // Jede Werkbank-Seite nennt genau diese Liste mit passender Kennung.
  const CFG_BILDER = /"bilderListe":("[^"]*"|null)/;
  let werkbankMitBildern = 0;
  for (const s of WERKBANK_SEITEN) {
    const p = join(DIST, s);
    if (!existsSync(p)) { fail(`[7] dist/${s} fehlt — Werkbank nicht gebaut?`); continue; }
    const cfg = CFG_BILDER.exec(readFileSync(p, 'utf8'))?.[1];
    const soll = mitZahl > 0 && bilderKennung ? `"/${BILDER_DATEI}?v=${bilderKennung}"` : 'null';
    if (cfg !== soll) fail(`[7] ${s}: Seiten-Einstellung bilderListe=${cfg ?? '(fehlt)'}, erwartet ${soll}`);
    else if (soll !== 'null') werkbankMitBildern++;
  }
  if (mitZahl < MIN_BILDER) fail(`[7] ${mitZahl} Items mit Vorschaubild, Klinke ${MIN_BILDER} — Bilder verloren oder Liste nicht geschrieben (scripts/item3d/bilder.mjs --schreibe)?`);
  if (fehlend.length) warnung(`[7] ${fehlend.length} Items haben ein Modell, aber kein Vorschaubild (z. B. ${fehlend.slice(0, 3).join(', ')}); ihre Karte zeigt das Kategorie-Zeichen. Nach einem Backlauf: scripts/item3d/bilder.mjs, upload.mjs, bilder.mjs --schreibe`);
  if (veraltet.length) warnung(`[7] ${veraltet.length} Staemme in src/data/item-bild.json gehoeren zu keinem Modell der Liste mehr (z. B. ${veraltet.slice(0, 3).join(', ')}); beim naechsten --schreibe fallen sie weg`);
  console.log(`  [7] Vorschaubilder (${vorschau ? 'Vorschau' : 'live'}): ${mitZahl} von ${eintraege.length} Items mit Bild (Klinke ${MIN_BILDER}), dist/${BILDER_DATEI} nennt ${gezeigt}${bilderKennung ? ` (?v=${bilderKennung})` : ''}, ${werkbankMitBildern} von ${WERKBANK_SEITEN.length} Werkbank-Seiten zeigen darauf; ${ohneSoll.length} ohne (${ohneSoll.length - fehlend.length} davon benannt leer), ${veraltet.length} veraltete Staemme, Ordner ${bildRoh.ordner}`);
}

if (itemSeiten.length < MIN_ITEMSEITEN) fail(`gelesen: ${itemSeiten.length} Item-Seiten, Klinke ${MIN_ITEMSEITEN} — unvollstaendiger Bau?`);
console.log(`  Selbstauskunft: ${itemSeiten.length} Item-Seiten (Klinke ${MIN_ITEMSEITEN}), ${bpSeiten.length} Blueprint-Seiten, ${eintraege.length} Modelle (Klinke ${MIN_MODELLE})`);

if (warnungen.length) {
  console.log(`\nWARNUNG: ${warnungen.length}`);
  for (const m of warnungen) console.log('  ! ' + m);
}
if (fehler.length) {
  console.error(`\nFEHLER: ${fehler.length}`);
  for (const m of fehler) console.error('  ✗ ' + m);
  process.exit(1);
}
console.log('verify-item3d: ALLE ZUSICHERUNGEN ERFUELLT ✓');
