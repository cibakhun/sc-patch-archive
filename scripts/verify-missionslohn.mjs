/* ============================================================
   verify-missionslohn.mjs — zahlen die Missionen ihre Items sichtbar
   aus, und finden die Items zurueck zur Mission? (21.12.2026)

   Anlass: „Most Special Wolf" (Wikelo, 4.10.3) zahlt vier Antium-Teile
   „Midnight Sun", das Fresnel-LMG „Deepwater" und eine L-21 Wolf. Die
   Missionsseite nannte keins davon, das Blatt der Antium-Arme nannte als
   Quelle nur „In-game event reward". Ursache: scripts/datamine-missions.mjs
   las ContractResult_Item/_ItemsWeighting nie.

     [1] Daten: jede Item-Belohnung in src/data/missions.json traegt eine
         Record-Referenz (32 hex), Klasse, Menge >= 1; ohne Spielnamen nur
         WARNUNG. Klinke fuer Missionen mit Item-Lohn.
     [2] Anker „Most Special Wolf": genau die sechs Referenzen, kein aUEC —
         scharf auf den nachgesehenen Staenden (4.10.3, 5.0.0), sonst WARNUNG
(Anker erneuern).
     [3] Jedes Missionsblatt beider Sprachen: der Abschnitt #lohn-items
         listet genau die Referenzen der Daten (data-lohn-guid); ein Eintrag
         verlinkt genau dann ein Item-Blatt, wenn die Referenz eins hat, und
         nie ein fremdes (kein Namensraten); ohne Item-Lohn kein Abschnitt.
     [4] Jedes Item-Blatt beider Sprachen: „So bekommst du es" hat die Karte
         Missionsbelohnung genau dann, wenn eine Mission das Item auszahlt,
         und jede dort verlinkte Mission zahlt es wirklich aus.
     [5] Kein Item-Blatt sagt noch „In-game event reward" (das Tag nennt
         kein Event).
     [6] Trennung vom Bauplan: /crafting/antium-arms-midnight-sun bleibt
         „Quelle unbekannt" und nennt den Missionslohn als Weg zum Item;
         Item-Lohn steht nie im Blueprint-Abschnitt einer Mission.
     [7] Faelle im Kopf der Missionsseite: nur aUEC (Black Box Recover),
         nichts genannt, Items (Wolf), Items + Bauplan + Lohn zur Laufzeit
         (Moraine Data Retrieval).

   Selbstauskunft: gepruefte Missions- und Item-Blaetter je Sprache, mit
   Klinke. Kein git, kein Netz, kein Kindprozess — liest dist/ und die
   Daten.

     node scripts/verify-missionslohn.mjs [--dist <Ordner>]
   ============================================================ */
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const DIST = arg('--dist') ? resolve(arg('--dist')) : resolve(ROOT, 'dist');

// Gemessen 21.12.2026 (4.10.3-live.13220821): 174 Missionsfamilien mit
// Item-Lohn, 83 Items mit eigenem Blatt, die eine Mission auszahlt;
// 1.366 Missionsblaetter je Sprache. Luft wie bei verify:missionstitel.
// 170 -> 162 am 22.12.2026 (5.0.0-live.13468618, gemessen 162): 18 Familien
// mit Scrip-Lohn gibt es nicht mehr (6 x Council Scrip, 12 x MG Scrip, u. a.
// eliminate-annoyance, vip-client-needs-protection), 6 kommen dazu (Wikelo:
// ironclad-fight-better, ironclad-work-harder, pitbull-no-bark,
// starlite-shine-brighter, tiburon-you-want; tools-stolen-from-teachs).
// Keine Familie, die es noch gibt, hat ihren Item-Lohn verloren.
const MIN_MISSIONEN_MIT_ITEMS = 162;
const MIN_ITEMS_MIT_LOHN = 80;
const MIN_SEITEN = 1335;
// So viele Missionen stehen offen in der Karte (src/components/Bezugswege.astro).
const MISSIONEN_OFFEN = 3;

const fehler = [];
const warnung = [];
const F = (s) => fehler.push(s);
const W = (s) => warnung.push(s);

if (!existsSync(join(DIST, 'missionen'))) {
  console.error(`FEHLER: ${DIST} enthaelt keine Missionsblaetter — erst bauen (npm run build).`);
  process.exit(1);
}

const DB = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'missions.json'), 'utf8'));
const missions = DB.missions;
const patch = DB.meta?.patch ?? '';
const itemsDatei = existsSync(join(DIST, 'assets', 'universal-items.json'))
  ? join(DIST, 'assets', 'universal-items.json') : join(ROOT, 'assets', 'universal-items.json');
const ITEMS = JSON.parse(readFileSync(itemsDatei, 'utf8')).items;

const SPRACHEN = [
  { lang: 'en', pre: '' },
  { lang: 'de', pre: 'de/' },
];
const seite = (rel) => {
  const p = join(DIST, rel);
  return existsSync(p) ? readFileSync(p, 'utf8') : null;
};
const ohneTags = (h) => {
  let aus = '';
  let drin = false;
  for (const c of h) {
    if (c === '<') drin = true;
    else if (c === '>') drin = false;
    else if (!drin) aus += c;
  }
  return aus.replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
};
// Nur der Wert der Belohnung im Kopf (ohne Beschriftung und Hinweis).
const keyLohn = (html) => {
  const m = /<div class="md__keyLohn"[^>]*>([\s\S]*?)<\/div>/.exec(html);
  const wert = m && /<span class="md__(?:uec|var)"[^>]*>([\s\S]*?)<\/span>/.exec(m[1]);
  return wert ? ohneTags(wert[1]) : null;
};
// Abschnitt mit id bis zum naechsten </section> (die Abschnitte sind flach).
const abschnitt = (html, id) => {
  const i = html.indexOf(`id="${id}"`);
  if (i < 0) return null;
  const e = html.indexOf('</section>', i);
  return html.slice(i, e < 0 ? undefined : e);
};

/* ---------- Item-Referenzen: welches Blatt gehoert zu welcher guid ---------- */
// Dieselbe Reihenfolge wie src/lib/crafting.ts (itemByGuid): Eintrag und
// Aliase zuerst, Ausfuehrungen ueberschreiben.
const itemByGuid = new Map();
for (const i of ITEMS) {
  const g = i.game;
  if (!g) continue;
  if (g.guid && !itemByGuid.has(g.guid)) itemByGuid.set(g.guid, i);
  for (const a of g.guidAliases ?? []) if (!itemByGuid.has(a)) itemByGuid.set(a, i);
}
const variantenGuids = new Set();
for (const i of ITEMS) for (const v of i.game?.variants ?? []) {
  if (v.guid) { itemByGuid.set(v.guid, i); variantenGuids.add(v.guid); }
  for (const a of v.guidAliases ?? []) if (!variantenGuids.has(a)) {
    itemByGuid.set(a, i);
    variantenGuids.add(a);
  }
}
const itemSeite = (id, pre) => `${pre}items/${id}.html`;
const hatItemSeite = (id, pre) => existsSync(join(DIST, itemSeite(id, pre)));

/* ---------- [1] Daten ---------- */
let zeilen = 0;
const itemLohn = new Map();
const lohnVon = (m) => itemLohn.get(m) ?? [];
for (const m of missions) {
  if (!Array.isArray(m.rewardItems)) { F(`[1] ${m.slug}: rewardItems fehlt (Datenlauf vor dem 21.12.2026?)`); continue; }
  const lohn = [];
  for (const [i, it] of m.rewardItems.entries()) {
    if (!it || typeof it !== "object" || Array.isArray(it)) { F(`[1] ${m.slug}: Item-Lohn an Position ${i + 1} ist kein Objekt`); continue; }
    lohn.push(it);
    zeilen++;
    if (!/^[0-9a-f]{32}$/.test(it.guid ?? '')) F(`[1] ${m.slug}: Item-Lohn ohne gueltige Referenz (${JSON.stringify(it.guid)})`);
    if (!it.cls) F(`[1] ${m.slug}: Item-Lohn ${it.guid} ohne Klasse`);
    if (!Number.isInteger(it.amount) || it.amount < 1) F(`[1] ${m.slug}: Item-Lohn ${it.cls} mit Menge ${it.amount}`);
    if (it.amountMax != null && (!Number.isInteger(it.amountMax) || it.amountMax < it.amount)) F(`[1] ${m.slug}: Item-Lohn ${it.cls} mit Obergrenze ${it.amountMax} unter/ohne gueltige Menge ${it.amount}`);
    if (!it.name) W(`[1] ${m.slug}: Item-Lohn ${it.cls} ohne Spielnamen — die Seite zeigt die Klasse`);
  }
  itemLohn.set(m, lohn);
}
const mitItems = missions.filter((m) => lohnVon(m).length);
if (mitItems.length < MIN_MISSIONEN_MIT_ITEMS) F(`[1] nur ${mitItems.length} Missionen mit Item-Lohn (Klinke ${MIN_MISSIONEN_MIT_ITEMS}) — liest der Importer ContractResult_Item noch?`);

/* ---------- [2] Anker ---------- */
const WOLF = {
  d149ab3bef780b6ede1829098faab0ab: 'Antium Helmet Midnight Sun',
  e1436d5ec57a8df716a3b40b0cd35692: 'Antium Core Midnight Sun',
  d94f99d2700a4046b40b743855287a8d: 'Antium Arms Midnight Sun',
  f340ebf9b3404c8ed6dc9f09a5011d81: 'Antium Legs Midnight Sun',
  f94840f3ff7d3f12d286ec86f98635af: 'Fresnel "Deepwater" Energy LMG',
  eb41b67063dbd0867dd5eb9041a132be: 'Kruger L-21 Wolf Wikelo War Special',
};
const wolf = missions.find((m) => m.slug === 'most-special-wolf');
const wolfItems = lohnVon(wolf);
// Staende, gegen die der Anker nachgesehen ist: 4.10.3 (21.12.2026) und
// 5.0.0-live.13468618 (22.12.2026: dieselben sechs Referenzen, kein aUEC).
const ANKER_STAENDE = ['sc-alpha-4.10.3@13220821', 'sc-alpha-5.0.0@13468618'];
if (ANKER_STAENDE.includes(patch)) {
  if (!wolf) F('[2] most-special-wolf fehlt in missions.json');
  else {
    const ist = new Map(wolfItems.map((it) => [it.guid, it.name]));
    const soll = Object.keys(WOLF);
    if (ist.size !== soll.length || soll.some((g) => ist.get(g) !== WOLF[g])) F(`[2] most-special-wolf: Item-Lohn ${JSON.stringify([...ist.values()])}, erwartet ${JSON.stringify(Object.values(WOLF))}`);
    if (wolf.rewardMax !== 0 || wolf.calcReward) F(`[2] most-special-wolf: zahlt laut Daten aUEC (${wolf.rewardMax}, calc ${wolf.calcReward}) — ${patch} zahlt keins`);
  }
} else {
  W(`[2] Datenstand ${patch} ist keiner von ${ANKER_STAENDE.join(', ')} — Anker „Most Special Wolf" gegen den neuen Stand erneuern`);
  if (wolf && !wolfItems.length) F('[2] most-special-wolf hat keinen Item-Lohn mehr — Importer oder Vertrag pruefen');
}

function pruefeLohnText(lang, m, it, inhalt) {
  const menge = it.amountMax != null ? it.amount + "–" + it.amountMax + "×" : it.amount > 1 ? it.amount + "×" : "";
  const sichtbar = inhalt.split("<", 1)[0].trim();
  if (sichtbar !== menge) F(`[3] ${lang}/${m.slug}: ${it.guid} — Menge „${sichtbar}“, erwartet „${menge}“`);
  const teil = it.inVariants == null ? "" : lang === "de" ? `· in ${it.inVariants} von ${m.count} Angeboten` : `· in ${it.inVariants} of ${m.count} offers`;
  const zusatz = [...inhalt.matchAll(/<span class="md__dim"[^>]*>([\s\S]*?)<\/span>/g)].map((x) => ohneTags(x[1]));
  if (zusatz.length !== Number(!!teil) || (teil && zusatz[0] !== teil)) F(`[3] ${lang}/${m.slug}: ${it.guid} — Angebotszusatz passt nicht, erwartet „${teil}“`);
}

/* ---------- [3] Missionsblaetter ---------- */
const gelesen = { en: 0, de: 0 };
for (const { lang, pre } of SPRACHEN) {
  for (const m of missions) {
    const html = seite(`${pre}missionen/${m.slug}.html`);
    if (!html) { F(`[3] ${lang}: Missionsblatt ${m.slug} fehlt`); continue; }
    gelesen[lang]++;
    const sec = abschnitt(html, 'lohn-items');
    const soll = new Map(lohnVon(m).map((it) => [it.guid, it]));
    if (!soll.size) {
      if (sec) F(`[3] ${lang}/${m.slug}: Abschnitt #lohn-items ohne Item-Lohn in den Daten`);
      continue;
    }
    if (!sec) { F(`[3] ${lang}/${m.slug}: ${soll.size} Item(s) Lohn, aber kein Abschnitt #lohn-items`); continue; }
    const eintraege = [...sec.matchAll(/<li class="md__tag[^"]*"[^>]*data-lohn-guid="([0-9a-f]+)"[^>]*>([\s\S]*?)<\/li>/g)];
    // Zaehlt der Abschnitt mehr Marken als das Muster findet, liefe [3] leer.
    const marken = (sec.match(/data-lohn-guid=/g) ?? []).length;
    if (marken !== eintraege.length) F(`[3] ${lang}/${m.slug}: ${marken} data-lohn-guid, aber ${eintraege.length} lesbare Eintraege — Markup geaendert?`);
    const ist = new Set(eintraege.map((e) => e[1]));
    if (ist.size !== soll.size || [...soll.keys()].some((g) => !ist.has(g))) F(`[3] ${lang}/${m.slug}: Abschnitt listet ${ist.size} Referenzen, Daten ${soll.size}`);
    // Das Set oben verschluckt Doppel: genau ein Eintrag je Referenz (Review PR #558).
    if (eintraege.length !== soll.size) F(`[3] ${lang}/${m.slug}: ${eintraege.length} Eintraege fuer ${soll.size} Referenzen — doppelt gelistet?`);
    for (const [, guid, inhalt] of eintraege) {
      const lohn = soll.get(guid);
      if (lohn) pruefeLohnText(lang, m, lohn, inhalt);
      const item = itemByGuid.get(guid);
      // Blatt in DIESER Sprache: ein fehlendes deutsches Blatt darf nicht als
      // verlinkbar gelten, nur weil das englische da ist.
      const ziel = item && hatItemSeite(item.id, pre) ? `/${itemSeite(item.id, pre)}` : null;
      if (item && !ziel && hatItemSeite(item.id, pre ? '' : 'de/')) F(`[3] ${lang}/${m.slug}: ${guid} — Item-Blatt ${item.id} fehlt in ${lang}, in der anderen Sprache gibt es es`);
      // Nur das href eines <a>: `data-href` oder ein href an einem anderen
      // Element ist kein Link (Review PR #558).
      const links = [...inhalt.matchAll(/<a\b[^>]*?\shref="([^"]+)"/g)].map((x) => x[1].replace(/\.html$/, ''));
      const itemLinks = links.filter((h) => /\/items\//.test(h));
      // Genau ein Item-Link, und es ist das Blatt dieser Referenz.
      if (ziel && (itemLinks.length !== 1 || itemLinks[0] !== ziel.replace(/\.html$/, ''))) F(`[3] ${lang}/${m.slug}: ${guid} hat das Blatt ${ziel}, der Eintrag verlinkt ${JSON.stringify(links)}`);
      if (!ziel && itemLinks.length) F(`[3] ${lang}/${m.slug}: ${guid} hat kein Item-Blatt, der Eintrag verlinkt trotzdem ${itemLinks.join(', ')} (Namensraten?)`);
    }
  }
  if (gelesen[lang] < MIN_SEITEN) F(`[3] ${lang}: nur ${gelesen[lang]} Missionsblaetter gelesen (Klinke ${MIN_SEITEN})`);
}

/* ---------- [4] + [5] Item-Blaetter ---------- */
const missionenJeGuid = new Map();
for (const m of mitItems) for (const it of lohnVon(m)) {
  if (!missionenJeGuid.has(it.guid)) missionenJeGuid.set(it.guid, []);
  missionenJeGuid.get(it.guid).push(m.slug);
}
// Wie missionenMitLohn / lohnWege: Reihenfolge der GUIDs, dann Titel-Dedupe
// und Sortierung. Der Titel aus dem Missionsblatt enthält den echten Vollnamen.
const missionenJeItem = new Map();
for (const i of ITEMS) {
  const g = i.game;
  if (!g) continue;
  const guids = [g.guid, ...(g.guidAliases ?? [])];
  for (const v of g.variants ?? []) guids.push(v.guid, ...(v.guidAliases ?? []));
  const slugs = new Set(guids.filter(Boolean).flatMap((guid) => missionenJeGuid.get(guid) ?? []));
  if (slugs.size) missionenJeItem.set(i.id, slugs);
}
const NAMEN_JE_SPRACHE = { en: new Map(), de: new Map() };
function lohnTitel(slug, lang, pre) {
  const cache = NAMEN_JE_SPRACHE[lang];
  if (cache.has(slug)) return cache.get(slug);
  const html = seite(`${pre}missionen/${slug}.html`) ?? "";
  const titel = /<title>([\s\S]*?) (?:—|-) Star(?:-| )Citizen(?:-| )Mission \| VerseBase<\/title>/.exec(html);
  // Astro schützt u.a. Apostrophe, Anführungszeichen und & in Titeln.
  const text = titel ? titel[1].replace(/&(?:#(x[0-9a-f]+|[0-9]+)|(amp|quot|apos|lt|gt|nbsp));/gi, (s, num, name) => {
    if (!num) return ({ amp: "&", quot: "\u0022", apos: "\u0027", lt: "<", gt: ">", nbsp: " " })[name.toLowerCase()];
    const cp = num[0].toLowerCase() === "x" ? Number.parseInt(num.slice(1), 16) : Number(num);
    return cp <= 0x10ffff ? String.fromCodePoint(cp) : s;
  }) : null;
  if (!text) F(`[4] ${lang}/missionen/${slug}: Vollname im Seitentitel fehlt`);
  cache.set(slug, text);
  return text;
}
function offeneLohnMissionen(slugs, lang, pre) {
  const namen = new Map();
  for (const slug of slugs) {
    const name = lohnTitel(slug, lang, pre);
    if (name && !namen.has(name.toLowerCase())) namen.set(name.toLowerCase(), { slug, name });
  }
  return [...namen.values()].sort((a, b) => a.name.localeCompare(b.name, "en")).map((e) => e.slug);
}

// Die Karte Missionsbelohnung: bis zum schliessenden </li> ihres eigenen
// <li>, verschachtelte Listen mitgezaehlt; ein Link in einem Geschwister-<li>
// gehoert nicht dazu (Review PR #558). Ist das Ende so nicht zu finden, bis
// zur naechsten Karte oder zum Ende des Abschnitts. Leer ohne Karte.
const lohnKarte = (html) => {
  const a = html.indexOf('data-weg="missionslohn"');
  if (a < 0) return '';
  const start = html.lastIndexOf('<li', a);
  if (start >= 0 && !html.slice(start, a).includes('>')) {
    const re = /<li[\s>]|<\/li>/g;
    re.lastIndex = a;
    let tiefe = 1;
    for (let m; (m = re.exec(html)); ) {
      tiefe += m[0] === '</li>' ? -1 : 1;
      if (tiefe === 0) return html.slice(a, m.index);
    }
  }
  const ende = [html.indexOf('<li class="bw-weg', a + 1), html.indexOf('</section>', a)].filter((x) => x > 0);
  return html.slice(a, ende.length ? Math.min(...ende) : undefined);
};
// Missionslinks der Karte als [_, href, slug]. Attributgrenze (\s) statt
// Wortgrenze: \b passte auch in `data-href` (Review PR #557).
const lohnAnker = (karteHtml) => [...karteHtml.matchAll(/<a\b[^>]*?\shref="([^"]+)"[^>]*?\sdata-lohn-mission="([^"]+)"[^>]*>/g)];
const itemsGeprueft = { en: 0, de: 0 };
const itemsMitLohnJe = { en: 0, de: 0 };
for (const { lang, pre } of SPRACHEN) {
  for (const i of ITEMS) {
    const html = seite(itemSeite(i.id, pre));
    if (!html) {
      // Fehlt das Blatt nur in einer Sprache, faellt es hier nicht still heraus.
      if (missionenJeItem.has(i.id) && hatItemSeite(i.id, pre ? '' : 'de/')) F(`[4] ${lang}/items/${i.id}: Blatt fehlt, in der anderen Sprache gibt es es (Mission zahlt es aus)`);
      continue;
    }
    itemsGeprueft[lang]++;
    if (/In-game event reward|Belohnung aus einem Spiel-Event/.test(html)) F(`[5] ${lang}/items/${i.id}: nennt noch „In-game event reward"`);
    const soll = missionenJeItem.get(i.id);
    const karten = (html.match(/<li\b[^>]*\sdata-weg="missionslohn"/g) ?? []).length;
    const karte = karten > 0;
    if (karten > 1) F(`[4] ${lang}/items/${i.id}: ${karten} Karten Missionsbelohnung, erwartet hoechstens eine`);
    if (soll && !karte) { F(`[4] ${lang}/items/${i.id}: ${soll.size} Mission(en) zahlen es aus (${[...soll].slice(0, 3).join(', ')}), die Karte Missionsbelohnung fehlt`); continue; }
    if (!soll && karte) { F(`[4] ${lang}/items/${i.id}: Karte Missionsbelohnung ohne Mission in den Daten`); continue; }
    if (!soll) continue;
    itemsMitLohnJe[lang]++;
    const karteHtml = lohnKarte(html);
    // Jeder Marker sitzt an einem echten Link, und der zeigt auf genau diese
    // Mission in dieser Sprache.
    const marker = (karteHtml.match(/data-lohn-mission=/g) ?? []).length;
    const anker = lohnAnker(karteHtml);
    if (anker.length !== marker) F(`[4] ${lang}/items/${i.id}: ${marker} Missionsmarker, aber ${anker.length} Links mit Ziel`);
    const verlinkt = [];
    for (const [, href, s] of anker) {
      verlinkt.push(s);
      const soll_href = `/${pre}missionen/${s}.html`;
      if (href !== soll_href) F(`[4] ${lang}/items/${i.id}: Link fuer ${s} zeigt auf ${href}, erwartet ${soll_href}`);
      if (!soll.has(s)) F(`[4] ${lang}/items/${i.id}: verlinkt ${s}, die das Item nicht auszahlt`);
    }
    if (!verlinkt.length) F(`[4] ${lang}/items/${i.id}: Karte Missionsbelohnung ohne Missionslink`);
    // Vollstaendig: die ersten MISSIONEN_OFFEN verlinkt, der Rest als „+n".
    if (new Set(verlinkt).size !== verlinkt.length) F(`[4] ${lang}/items/${i.id}: Mission doppelt verlinkt`);
    const erwartet = offeneLohnMissionen(soll, lang, pre);
    const offen = erwartet.slice(0, MISSIONEN_OFFEN);
    if (verlinkt.length !== offen.length || verlinkt.some((slug, n) => slug !== offen[n])) F(`[4] ${lang}/items/${i.id}: sichtbare Missionen ${verlinkt.join(", ")}, erwartet ${offen.join(", ")}`);
    const rest = erwartet.length - offen.length;
    const mehr = /\+\s*([\d.,]+)/.exec(ohneTags(karteHtml));
    if (rest > 0 && (!mehr || Number(mehr[1].replace(/[.,]/g, '')) !== rest)) F(`[4] ${lang}/items/${i.id}: ${rest} weitere Mission(en), die Karte nennt ${mehr ? mehr[1] : 'keine'}`);
    if (rest <= 0 && mehr) F(`[4] ${lang}/items/${i.id}: Karte nennt „+${mehr[1]}", es gibt keine weiteren Missionen`);
  }
}
for (const { lang } of SPRACHEN) if (itemsMitLohnJe[lang] < MIN_ITEMS_MIT_LOHN) F(`[4] ${lang}: nur ${itemsMitLohnJe[lang]} Item-Blaetter mit Missionsbelohnung (Klinke ${MIN_ITEMS_MIT_LOHN})`);
const itemsMitLohn = itemsMitLohnJe.en;

/* ---------- [6] Trennung vom Bauplan ---------- */
const BP_TEXT = { en: 'as a mission reward', de: 'als Missionsbelohnung' };
for (const { lang, pre } of SPRACHEN) {
  const bp = seite(`${pre}crafting/antium-arms-midnight-sun.html`);
  if (!bp) W(`[6] ${lang}: /crafting/antium-arms-midnight-sun fehlt — Fall nicht pruefbar`);
  else {
    if (!bp.includes('data-quelle="unbekannt"')) F(`[6] ${lang}/crafting/antium-arms-midnight-sun: sagt nicht mehr „Quelle unbekannt" — ein Item-Lohn ist kein Bauplan`);
    if (!ohneTags(bp).includes(BP_TEXT[lang])) F(`[6] ${lang}/crafting/antium-arms-midnight-sun: „${BP_TEXT[lang]}" fehlt bei den Wegen zum fertigen Item`);
  }
  // Unabhaengig vom Anker: Item-Lohn steht nie im Blueprint-Abschnitt.
  for (const m of mitItems) {
    const html = seite(`${pre}missionen/${m.slug}.html`);
    const bpSec = html && abschnitt(html, 'blueprints');
    if (bpSec && bpSec.includes('data-lohn-guid')) F(`[6] ${lang}/${m.slug}: Item-Lohn im Blueprint-Abschnitt`);
  }
}

/* ---------- [7] Faelle im Kopf ---------- */
const unbekannt = missions.find((m) => !m.rewardMax && !m.calcReward && !lohnVon(m).length);
const FAELLE = [
  { slug: 'black-box-recover', was: 'nur aUEC', en: /^9,000 aUEC/, de: /^9\.000 aUEC/, lohn: false },
  { slug: unbekannt?.slug, was: 'nichts genannt', en: /not listed/, de: /nicht genannt/, lohn: false },
  { slug: 'most-special-wolf', was: 'nur Items', en: /^Items/, de: /^Items/, nicht: /\d.*aUEC/, lohn: true, bp: false },
  { slug: 'moraine-data-retrieval', was: 'Items + Bauplan + Lohn zur Laufzeit', en: /varies/, de: /variiert/, lohn: true, bp: true },
];
let faelle = 0;
for (const f of FAELLE) {
  const m = f.slug && missions.find((x) => x.slug === f.slug);
  if (!m) { W(`[7] Fall „${f.was}": Mission ${f.slug ?? '—'} fehlt im Datenstand — Fall nicht pruefbar`); continue; }
  for (const { lang, pre } of SPRACHEN) {
    const html = seite(`${pre}missionen/${m.slug}.html`);
    if (!html) continue;
    faelle++;
    const k = keyLohn(html);
    if (k == null) { F(`[7] ${lang}/${m.slug}: kein Belohnungsfeld im Kopf`); continue; }
    if (!f[lang].test(k)) F(`[7] ${lang}/${m.slug} (${f.was}): Belohnung „${k}" passt nicht zu ${f[lang]}`);
    if (f.nicht && f.nicht.test(k)) F(`[7] ${lang}/${m.slug} (${f.was}): Belohnung „${k}" darf ${f.nicht} nicht enthalten`);
    if (f.lohn !== !!abschnitt(html, 'lohn-items')) F(`[7] ${lang}/${m.slug} (${f.was}): Abschnitt #lohn-items ${f.lohn ? 'fehlt' : 'steht da'}`);
    if (f.bp != null && f.bp !== !!abschnitt(html, 'blueprints')) F(`[7] ${lang}/${m.slug} (${f.was}): Abschnitt #blueprints ${f.bp ? 'fehlt' : 'steht da'}`);
  }
}
// Rueckweg des Ankers: die Karte Missionsbelohnung der Antium-Arme fuehrt
// per echtem Link zur Mission in derselben Sprache (nicht nur ein Marker
// irgendwo auf der Seite; Review PR #557).
for (const { lang, pre } of SPRACHEN) {
  const html = seite(itemSeite('antium-arms-midnight-sun', pre));
  if (!html) { F(`[7] ${lang}/items/antium-arms-midnight-sun fehlt`); continue; }
  const ok = lohnAnker(lohnKarte(html)).some(([, href, s]) => s === 'most-special-wolf' && href === `/${pre}missionen/most-special-wolf.html`);
  if (!ok) F(`[7] ${lang}/items/antium-arms-midnight-sun: Karte Missionsbelohnung verlinkt most-special-wolf nicht`);
}

/* ---------- Bericht ---------- */
console.log(`verify:missionslohn — Artefakt ${DIST}, Daten ${patch || '?'}`);
console.log(`  [1] ${mitItems.length} Missionen mit Item-Lohn, ${zeilen} Zeilen (Klinke ${MIN_MISSIONEN_MIT_ITEMS})`);
console.log(`  [3] Missionsblaetter: en ${gelesen.en}, de ${gelesen.de} (Klinke ${MIN_SEITEN})`);
console.log(`  [4] Item-Blaetter: en ${itemsGeprueft.en}, de ${itemsGeprueft.de}; mit Missionsbelohnung en ${itemsMitLohnJe.en}, de ${itemsMitLohnJe.de} (Klinke ${MIN_ITEMS_MIT_LOHN})`);
console.log(`  [7] ${faelle} Fall-Seiten geprueft`);
for (const w of warnung) console.log(`WARNUNG: ${w}`);
for (const f of fehler) console.error(`FEHLER: ${f}`);
if (fehler.length) {
  console.error(`verify:missionslohn: ${fehler.length} FEHLER`);
  process.exit(1);
}
console.log('verify:missionslohn: gruen');
