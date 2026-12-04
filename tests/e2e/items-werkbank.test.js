// Verhalten der Items-Seite (/items.html, Items-Werkbank) gegen ein
// deterministisches Fixture im echten Schema (obtain[]-Bezugsquellen).
//
// Seit dem 26.11.2026 ist die Werkbank die Items-Seite: Verzeichnis und Item
// Finder in einem, /item-finder.html leitet hierher. Die Tests des Finders
// (behavior.test.js, im Mock-DOM gegen assets/item-finder-app.js) gingen
// mit seinem Skript; was sie zusicherten, steht hier fuer die Werkbank:
// ehrliche Karten (kein Fantasiepreis), Suche, Kategorie, Fundart-Filter,
// Sortierung, Blatt mit Bezugsquellen, Crafting-Rezept, Fehler- und
// Leerzustaende, Erze, Adresse.
//
// Seit dem 27.11.2026 fuehrt das Blatt nicht mehr aufs Item-Datenblatt
// (Krisz: „wofür sollte ein User den Datenblatt öffnen?“); was nur das Blatt
// wusste, kommt aus /items-wege.json (src/lib/itemsWerkbankWege.ts). Hier
// steht ein Fixture dieser Datei in Katalog-Reihenfolge; dass die echte
// Datei dieselben Antworten gibt wie das gebaute Blatt, prueft
// verify:werkbank-items.
//
// Lauf: die GEBAUTE Seite dist/de/items.html (Markup, Texte) im Pruefstand
// (linkedom, scripts/lib/pruefstand.mjs), darin nur das Konfigurations-
// Skript und das KANONISCHE Skript assets/items-werkbank.js. Kategoriebaum
// und Erz-Katalog der Konfiguration werden durch ein Fixture ersetzt, der
// Item-Katalog und die Rezeptdatei kommen aus dem Fixture statt aus dist/.
import { test, describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { oeffneSeite } from '../../scripts/lib/pruefstand.mjs';

const DIST = path.resolve('dist');
const SKRIPT = '/assets/items-werkbank.js';
const QUELLE = fs.readFileSync(path.resolve('assets/items-werkbank.js'), 'utf8');
// Der Suchkern kommt per import() nach; der Pruefstand buendelt ihn mit
// esbuild, einmal fuer alle Tests.
const BUENDEL = new Map();

// ---- Fixture ----
const BAUM = [
  {
    r: 'Weapons', s: 'weapons', n: 'Waffen', c: 3, g: 'gun', f: '#ff6b6b',
    b: [
      { k: 'Weapons / Rifle', s: 'weapons-rifle', n: 'Gewehre', c: 1, g: 'gun' },
      { k: 'Weapons / Pistol', s: 'weapons-pistol', n: 'Pistolen', c: 2, g: 'gun' },
    ],
  },
  { r: 'Armour', s: 'armour', n: 'Rüstung', c: 1, g: 'armor', f: '#4dabf7', b: [{ k: 'Armour / Combat / Light', s: 'armour-combat-light', n: 'Leicht', c: 1, g: 'armor' }] },
  { r: 'Clothing', s: 'clothing', n: 'Kleidung', c: 1, g: 'shirt', f: '#ffd43b', b: [{ k: 'Clothing', s: 'clothing', n: 'Allgemein', c: 1, g: 'shirt' }] },
  { r: 'Vehicle', s: 'vehicle', n: 'Fahrzeuge', c: 1, g: 'ship', f: '#69db7c', b: [{ k: 'Vehicle', s: 'vehicle', n: 'Allgemein', c: 1, g: 'ship' }] },
  { r: 'Commodity', s: 'commodity', n: 'Waren', c: 2, g: 'box', f: '#ced4da', b: [{ k: 'Commodity', s: 'commodity', n: 'Allgemein', c: 2, g: 'box' }] },
  { r: 'Other', s: 'other', n: 'Sonstiges', c: 2, g: 'box', f: '#adb5bd', b: [{ k: 'Other', s: 'other', n: 'Allgemein', c: 2, g: 'box' }] },
];
const ERZE = { url: '/de/topics/mining.html', m: { laranite: ['Laranite', 7], hadanite: ['Hadanite', 0] } };

function makeDb(fuellung = 0) {
  const items = [
    {
      id: 'alpha-rifle', name: 'Alpha Rifle', category: 'Weapons / Rifle',
      obtain: [
        { kind: 'shop', loc: 'Live Fire Weapons - Area 18', price: 1000 },
        { kind: 'loot', loc: 'Security Bunker' },
      ],
      game: { manufacturer: 'Behring', size: 3, stats: { damage: 10 } },
    },
    {
      id: 'beta-helmet', name: 'Beta Helmet', category: 'Armour / Combat / Light',
      obtain: [
        { kind: 'shop', loc: 'Armor Shop - Lorville', price: 500 },
        { kind: 'shop', loc: 'Cubby Blast - Area 18', price: 800 },
      ],
    },
    {
      id: 'gamma-jacket', name: 'Gamma Jacket', category: 'Clothing',
      obtain: [{ kind: 'loot', loc: 'Executive Lockers' }],
      guide: 'Only in executive lockers of the admin wing.',
    },
    { id: 'delta-relic', name: 'Delta Relic', category: 'Other', obtain: [] },
    {
      id: 'epsilon-runner', name: 'Epsilon Runner', category: 'Vehicle',
      obtain: [{ kind: 'vehicle', loc: 'Astro Armada - Area 18', price: 1500000 }],
    },
    { id: 'quote-co', name: 'Weird "Quoted" & Co <b>', category: 'Other', obtain: [] },
    {
      id: 'zeta-pistol', name: 'Zeta Pistol', category: 'Weapons / Pistol',
      obtain: [{ kind: 'exclusive', reason: 'Subscriber' }],
    },
    { id: 'eta-pistol', name: 'Eta Pistol', category: 'Weapons / Pistol', obtain: [{ kind: 'shop', loc: 'Cubby Blast - Area 18', price: 2500 }] },
    { id: 'laranite-ore', name: 'Laranite (Ore)', category: 'Commodity', obtain: [] },
    { id: 'hadanite', name: 'Hadanite', category: 'Commodity', obtain: [] },
  ];
  for (let i = 1; i <= fuellung; i++) {
    const n = String(i).padStart(3, '0');
    items.push({ id: `zz-filler-${n}`, name: `Zz Filler ${n}`, category: 'Other', obtain: [] });
  }
  const mitQuelle = items.filter((i) => i.obtain.length).length;
  return {
    generatedAt: '2026-11-26',
    counts: { items: items.length, withObtain: mitQuelle, catalogOnly: items.length - mitQuelle },
    items,
    sets: [],
  };
}

/**
 * /items-wege.json zum Fixture: Positionen wie in makeDb(). Die Orte sind
 * erfunden zugeordnet (Cubby Blast in Pyro), damit ein Item zwei Systeme hat.
 */
function makeWege(db) {
  const pos = new Map(db.items.map((it, i) => [it.id, i]));
  const i = db.items.map(() => null);
  const setze = (id, e) => { if (pos.has(id)) i[pos.get(id)] = e; };
  setze('alpha-rifle', {
    h: 1,
    m: [5, ['Mission A', ''], ['Mission B', 'Stanton'], ['Mission C', '']],
    s: [['Aurora MR', 1], ['Cutlass Black', 1]],
    r: [pos.get('eta-pistol'), pos.get('zeta-pistol')],
  });
  setze('beta-helmet', { w: 2 });
  setze('epsilon-runner', { v: 1 });
  setze('eta-pistol', { f: 1, wm: 1 });
  return {
    sys: {
      'Live Fire Weapons - Area 18': 'Stanton',
      'Armor Shop - Lorville': 'Stanton',
      'Cubby Blast - Area 18': 'Pyro',
      'Astro Armada - Area 18': 'Stanton',
    },
    i,
    sets: {},
  };
}

// Was die Suche zum Fixture-Baum als Kategorie und Gruppe erkennt, in der
// Form von itemsSuchVokabular() (src/lib/itemsSuche.ts): Woerter beider
// Sprachen, damit „pistols“ auch auf der deutschen Seite greift.
const SUCHE_KAT = [
  { k: 'Weapons / Rifle', w: ['gewehre', 'gewehr', 'rifles', 'rifle'], c: ['Weapons / Rifle'] },
  { k: 'Weapons / Pistol', w: ['pistolen', 'pistole', 'pistols', 'pistol'], c: ['Weapons / Pistol'] },
];
const SUCHE_GRP = [
  { k: 'Weapons', w: ['waffen', 'waffe', 'weapons', 'weapon'] },
  { k: 'Armour', w: ['rüstung', 'ruestung', 'armour', 'armor'] },
  { k: 'Commodity', w: ['waren', 'commodity'] },
];

const CRAFT = {
  blueprints: [
    { name: 'Alpha Rifle', craft_time_seconds: 90, tiers: 2, ingredients: [{ slot: 'Metall', options: [{ name: 'Iron', quantity_scu: 2 }] }] },
  ],
};

/**
 * Oeffnet die Items-Seite mit dem Fixture.
 * opt.db: Katalog (Objekt) oder { status } fuer einen Fehler; opt.craft
 * ebenso oder ein Versprechen darauf; opt.wege: /items-wege.json (Vorgabe: makeWege zum Katalog) oder
 * { status } oder ein Versprechen darauf (kommt, wenn der Test es einloest);
 * opt.query: Adresse (?q=…); opt.sprache: 'de' (Vorgabe) oder 'en'.
 * opt.sucheUrl: Adresse des Suchkerns statt der gebauten (Ausfall pruefen);
 * opt.echtesVokabular: Kategorien und Gruppen der Suche wie gebaut statt
 * SUCHE_KAT/SUCHE_GRP zum Fixture-Baum.
 * opt.kernHaengt: der Suchkern kommt erst mit window.__gibKern() (ein
 * Abruf, der haengt). Rueckgabe antworten: die Antworten des Pruefstands,
 * ein Test darf sie spaeter aendern.
 */
async function seite(opt = {}) {
  const lang = opt.sprache || 'de';
  const antworten = new Map();
  const db = opt.db === undefined ? makeDb() : opt.db;
  antworten.set('/assets/universal-items.json', db && db.status ? db : JSON.stringify(db));
  const craft = opt.craft === undefined ? CRAFT : opt.craft;
  antworten.set('/assets/crafting-db.json', craft && (craft.status || typeof craft.then === 'function') ? craft : JSON.stringify(craft));
  const wege = opt.wege === undefined ? (db && db.items ? makeWege(db) : { status: 404, body: '' }) : opt.wege;
  antworten.set(lang === 'de' ? '/de/items-wege.json' : '/items-wege.json', wege && (wege.status || typeof wege.then === 'function') ? wege : JSON.stringify(wege));
  const abrufe = [];
  const p = await oeffneSeite({
    dist: DIST,
    esbuild,
    buendel: BUENDEL,
    // Die Werkbank laedt den Suchkern mit import().
    importe: true,
    seite: lang === 'de' ? 'de/items.html' : 'items.html',
    query: opt.query || '',
    sprache: lang === 'de' ? 'de-DE' : 'en-US',
    antworten,
    // Nur die Konfiguration und das Werkbank-Skript: was die Seite sonst
    // laedt (Kopfleiste, Hilfe, Zaehler), prueft verify:clienttext.
    skripte: (e) => e.name === SKRIPT || (e.code != null && e.code.includes('window.__WZI=')),
    umbau: (name, code) => {
      if (name === SKRIPT) return opt.kernHaengt ? QUELLE.replace('import(C.sucheUrl)', 'window.__kernSpaet(C.sucheUrl)') : QUELLE;
      // Kategoriebaum und Erze aus dem Fixture, sonst gilt die gebaute
      // Konfiguration. Die Suche kennt dann die Kategorien des Fixtures; Fundart,
      // Panzerung, Seltenheit und Systeme bleiben wie gebaut.
      const suche = opt.echtesVokabular ? '' : `window.__WZI.suche.kat = ${JSON.stringify(SUCHE_KAT)}; window.__WZI.suche.grp = ${JSON.stringify(SUCHE_GRP)};`;
      const url = opt.sucheUrl === undefined ? '' : `window.__WZI.sucheUrl = ${JSON.stringify(opt.sucheUrl)};`;
      const spaet = opt.kernHaengt ? 'window.__kernSpaet = function (u) { return new Promise(function (r) { window.__gibKern = function () { r(import(u)); }; }); };' : '';
      return `${code}\n${spaet} window.__WZI.baum = ${JSON.stringify(BAUM)}; window.__WZI.erze = ${JSON.stringify(ERZE)}; ${suche} ${url}`;
    },
  });
  // Abrufe mitzaehlen (die Rezeptdatei laedt erst mit dem ersten Blatt).
  const geladen = p.geladen;
  const adressen = [];
  // Wie im Browser: replaceState aendert die Adresse, die das Skript liest.
  const loc = p.window.location;
  p.window.history.replaceState = function (s, t, u) {
    this.state = s;
    adressen.push(String(u));
    const z = new URL(String(u), loc.href);
    loc.pathname = z.pathname; loc.search = z.search; loc.hash = z.hash; loc.href = z.href;
  };
  await p.settle(500);
  const doc = p.document;
  const $ = (sel) => doc.querySelector(sel);
  const T = p.window.__WZI.t;
  const W = p.window.__WZI.w;
  const kacheln = () => [...doc.querySelectorAll('#wz-gitter .wz-k')];
  const namen = () => kacheln().map((k) => k.querySelector('.wz-k__name').textContent);
  const kachel = (id) => doc.querySelector(`#wz-gitter .wz-k[data-id="${id}"]`);
  const zahl = () => $('#wz-n').textContent;
  const tippe = async (text) => {
    const q = $('#wz-q');
    q.value = text;
    p.fire(q, 'input');
    await p.settle(300);
  };
  const klick = async (el) => { assert.ok(el, 'Element zum Klicken fehlt'); p.fire(el, 'click'); await p.settle(300); };
  const blatt = () => $('#wz-blatt-inh');
  const filter = (attr, wert) => doc.querySelector(`#wz-schublade .wz-f[data-${attr}="${wert}"]`);
  const sortiere = async (wert) => { const s = $('#wz-sort'); s.value = wert; p.fire(s, 'change'); await p.settle(300); };
  return { p, doc, $, T, W, kacheln, namen, kachel, zahl, tippe, klick, blatt, filter, sortiere, adressen, abrufe, geladen, antworten };
}

const ALLE = 10;

describe('Laden und Grundzustand', () => {
  test('1. Jedes Fixture-Item wird als Kachel gezeichnet, die Zahl stimmt', async () => {
    const s = await seite();
    assert.strictEqual(s.kacheln().length, ALLE);
    assert.strictEqual(s.zahl(), String(ALLE));
    assert.strictEqual(s.$('#wz-gitter').getAttribute('aria-busy'), null, 'aria-busy bleibt nach dem Laden stehen');
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('2. Kein Fehler im Pruefstand, beide Sprachen', async () => {
    const en = await seite({ sprache: 'en' });
    assert.strictEqual(en.kacheln().length, ALLE);
    assert.deepStrictEqual(en.p.fehler, []);
  });

  test('3. „Empfohlen“: erst kauf- oder findbare Items, Katalogeintraege ans Ende', async () => {
    const s = await seite();
    const n = s.namen();
    assert.ok(n.indexOf('Alpha Rifle') < n.indexOf('Delta Relic'));
    assert.ok(n.indexOf('Beta Helmet') < n.indexOf('Hadanite'));
    // Exklusiv steht zwischen Kaufbar/Loot und reinem Katalog.
    assert.ok(n.indexOf('Gamma Jacket') < n.indexOf('Zeta Pistol'));
    assert.ok(n.indexOf('Zeta Pistol') < n.indexOf('Delta Relic'));
  });

  test('4. Gruppen-Chips zeigen jede Gruppe des Baums mit Anzahl', async () => {
    const s = await seite();
    const chips = [...s.doc.querySelectorAll('#wz-chips [data-chip]')];
    assert.strictEqual(chips.length, BAUM.length + 1, 'Alle + eine je Gruppe');
    const waffen = chips.find((c) => c.getAttribute('data-chip') === 'weapons');
    assert.ok(waffen.textContent.includes('Waffen'));
    assert.ok(waffen.querySelector('em').textContent === '3');
  });

  test('5. Fundart-Filter: Alle, Kaufbar, Loot, Ab Werk, Exklusiv, Nur Katalog mit Anzahl', async () => {
    const s = await seite();
    const art = [...s.doc.querySelectorAll('#wz-f-art .wz-f')].map((b) => b.getAttribute('data-art'));
    assert.deepStrictEqual(art, ['all', 'buy', 'loot', 'stock', 'exclusive', 'catalog']);
    const n = (k) => s.filter('art', k).querySelector('em').textContent;
    assert.strictEqual(n('all'), String(ALLE));
    assert.strictEqual(n('buy'), '4');
    assert.strictEqual(n('loot'), '2');
    assert.strictEqual(n('stock'), '0');
    assert.strictEqual(n('exclusive'), '1');
    assert.strictEqual(n('catalog'), '4');
  });

  test('6. 70 Items: 60 Kacheln zuerst, die Marke laedt den Rest nach', async () => {
    const s = await seite({ db: makeDb(60) });
    // Der Pruefstand meldet jede beobachtete Marke als sichtbar: der Rest
    // kommt ohne Zutun. Gezaehlt wird am Ende, und keine Kachel doppelt.
    const ids = s.kacheln().map((k) => k.getAttribute('data-id'));
    assert.strictEqual(ids.length, 70);
    assert.strictEqual(new Set(ids).size, 70);
    assert.strictEqual(s.zahl(), '70');
    assert.ok(!s.$('#wz-gitter .wz-mehr'), 'Marke steht nach dem letzten Nachladen noch');
  });
});

describe('Kacheln: ehrliche Darstellung', () => {
  test('7. Mehrere Quellen: kleinster Preis mit „ab“', async () => {
    const s = await seite();
    const preis = s.kachel('beta-helmet').querySelector('.wz-k__preis').textContent;
    assert.ok(preis.startsWith(s.T.priceFrom + ' '), preis);
    assert.ok(preis.includes('500'), preis);
    assert.ok(!preis.includes('800'), preis);
  });

  test('8. Nur Loot: „Nur Loot“ statt eines erfundenen Preises', async () => {
    const s = await seite();
    const preis = s.kachel('gamma-jacket').querySelector('.wz-k__preis');
    assert.strictEqual(preis.textContent, s.T.lootOnly);
    assert.ok(preis.classList.contains('is-still'));
  });

  test('9. Katalogeintrag: keine Handelsdaten, kein Fundort bekannt', async () => {
    const s = await seite();
    const k = s.kachel('delta-relic');
    assert.strictEqual(k.querySelector('.wz-k__preis').textContent, s.T.noTradeData);
    assert.strictEqual(k.querySelector('.wz-k__ort').textContent, s.T.noSourceData);
  });

  test('10. Mehrere Orte: der erste Ort und „+N“', async () => {
    const s = await seite();
    const ort = s.kachel('alpha-rifle').querySelector('.wz-k__ort');
    assert.ok(ort.textContent.includes('Live Fire Weapons - Area 18'));
    assert.strictEqual(ort.querySelector('i').textContent, '+1');
  });

  test('11. Exklusiv: „Exklusiv“ statt eines Preises', async () => {
    const s = await seite();
    assert.strictEqual(s.kachel('zeta-pistol').querySelector('.wz-k__preis').textContent, s.T.kindExclusive);
  });

  test('12. Sonderzeichen im Namen werden maskiert, kein eingeschleustes Element', async () => {
    const s = await seite();
    const k = s.kachel('quote-co');
    assert.strictEqual(k.querySelector('.wz-k__name').textContent, 'Weird "Quoted" & Co <b>');
    assert.strictEqual(k.querySelector('.wz-k__name b'), null);
  });

  test('13. Item ohne Datenblatt ist eine Schaltflaeche, mit Datenblatt ein Link', async () => {
    const s = await seite();
    assert.ok(s.kachel('alpha-rifle').querySelector('.wz-k__name a[href="/de/items/alpha-rifle.html"]'));
    const ohne = s.kachel('delta-relic');
    assert.strictEqual(ohne.querySelector('.wz-k__name a'), null);
    assert.strictEqual(ohne.getAttribute('role'), 'button');
    assert.strictEqual(ohne.getAttribute('tabindex'), '0');
  });
});

describe('Suche', () => {
  test('14. Nach Namen: genau das Item', async () => {
    const s = await seite();
    await s.tippe('Gamma Jacket');
    assert.deepStrictEqual(s.namen(), ['Gamma Jacket']);
    assert.strictEqual(s.zahl(), '1');
  });

  test('15. Gross- und Kleinschreibung zaehlt nicht', async () => {
    const s = await seite();
    await s.tippe('bEtA hElMeT');
    assert.deepStrictEqual(s.namen(), ['Beta Helmet']);
  });

  test('16. Findet ueber den Ort', async () => {
    const s = await seite();
    await s.tippe('Lorville');
    assert.deepStrictEqual(s.namen(), ['Beta Helmet']);
  });

  test('17. Findet ueber die Kategorie', async () => {
    const s = await seite();
    await s.tippe('pistol');
    assert.deepStrictEqual(s.namen().sort(), ['Eta Pistol', 'Zeta Pistol']);
  });

  test('18. Mehrere Woerter muessen alle treffen', async () => {
    const s = await seite();
    await s.tippe('area 18 helmet');
    assert.deepStrictEqual(s.namen(), ['Beta Helmet']);
  });

  test('19. Ohne Treffer: Leer-Meldung mit Knopf, der alles zuruecksetzt', async () => {
    const s = await seite();
    await s.tippe('xyzzy-gibtsnicht');
    const leer = s.$('#wz-gitter .wz-leer');
    assert.ok(leer, 'keine Leer-Meldung');
    assert.ok(leer.textContent.includes(s.W.leerT));
    assert.strictEqual(s.zahl(), '0');
    await s.klick(leer.querySelector('[data-alles-weg]'));
    assert.strictEqual(s.kacheln().length, ALLE);
    assert.strictEqual(s.$('#wz-q').value, '');
  });

  test('20. Leeren der Suche stellt alle Items wieder her', async () => {
    const s = await seite();
    await s.tippe('Alpha');
    assert.strictEqual(s.kacheln().length, 1);
    await s.tippe('');
    assert.strictEqual(s.kacheln().length, ALLE);
  });

  test('21. Treffer im Namen werden markiert', async () => {
    const s = await seite();
    await s.tippe('rifle');
    assert.strictEqual(s.kachel('alpha-rifle').querySelector('.wz-k__name mark').textContent, 'Rifle');
  });

  test('22. Bester Namenstreffer zuerst (Relevanz)', async () => {
    const s = await seite();
    await s.tippe('pistol');
    // Beide beginnen nicht mit „pistol“: gleiche Stufe, dann der Grundrang
    // (kaufbar vor exklusiv).
    assert.deepStrictEqual(s.namen(), ['Eta Pistol', 'Zeta Pistol']);
  });
});

// Krisz 27.11.2026: „können wir bei items dieses smart search was wir bei den
// schiffen schon haben in der hangar?“ Der Suchkern kommt aus dist/ (import()
// mit Versionsadresse), die Werkbank aus assets/.
describe('Smart-Suche (Kern wie im Schiffsfinder)', () => {
  const chips = (s) => [...s.doc.querySelectorAll('#wz-aktiv .wz-fchip--q')];
  const chipTexte = (s) => chips(s).map((c) => c.textContent);

  test('74. Kategorie erkannt: Chip statt Suchwort, beide Sprachen auf der deutschen Seite', async () => {
    const s = await seite();
    await s.tippe('Pistolen');
    assert.deepStrictEqual(chipTexte(s), ['Pistolen']);
    assert.deepStrictEqual(s.namen(), ['Eta Pistol', 'Zeta Pistol']);
    await s.tippe('pistols');
    assert.deepStrictEqual(chipTexte(s), ['Pistolen']);
    assert.deepStrictEqual(s.namen(), ['Eta Pistol', 'Zeta Pistol']);
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('75. Gruppe und Preisgrenze zusammen: „Waffen unter 2k“', async () => {
    const s = await seite();
    await s.tippe('Waffen unter 2k');
    const t = chipTexte(s);
    assert.strictEqual(t.length, 2, t.join(' | '));
    assert.strictEqual(t[0], 'Waffen');
    assert.match(t[1], /^bis 2\D?000 aUEC$/);
    // Alpha Rifle 1.000, Eta Pistol 2.500, Zeta Pistol ohne Preis.
    assert.deepStrictEqual(s.namen(), ['Alpha Rifle']);
  });

  test('76. Groesse: „s3“ und „Größe 3“', async () => {
    const s = await seite();
    await s.tippe('s3');
    assert.deepStrictEqual(chipTexte(s), ['S3']);
    assert.deepStrictEqual(s.namen(), ['Alpha Rifle']);
    await s.tippe('Größe 3');
    assert.deepStrictEqual(s.namen(), ['Alpha Rifle']);
  });

  test('77. System: „pyro“ laedt die Bezugswege nach und findet die Laeden dort', async () => {
    let freigeben;
    const s = await seite({ wege: new Promise((r) => { freigeben = r; }) });
    await s.tippe('pyro');
    // Solange die Wege fehlen, steht noch die alte Liste.
    assert.strictEqual(s.kacheln().length, ALLE);
    freigeben(JSON.stringify(makeWege(makeDb())));
    await s.p.settle(300);
    assert.deepStrictEqual(chipTexte(s), ['Pyro']);
    assert.deepStrictEqual(s.namen().sort(), ['Beta Helmet', 'Eta Pistol']);
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('78. Hersteller aus dem Katalog', async () => {
    const s = await seite();
    await s.tippe('behring');
    assert.strictEqual(chips(s).length, 1);
    assert.deepStrictEqual(s.namen(), ['Alpha Rifle']);
  });

  test('79. Tippfehler im Namen: „Alpah Rilfe“', async () => {
    const s = await seite();
    await s.tippe('Alpah Rilfe');
    assert.deepStrictEqual(s.namen(), ['Alpha Rifle']);
  });

  test('80. Ganzes Wort vor Teilstueck: „eta“', async () => {
    const s = await seite();
    await s.tippe('eta');
    const n = s.namen();
    assert.strictEqual(n[0], 'Eta Pistol');
    assert.deepStrictEqual(n.slice(1).sort(), ['Beta Helmet', 'Zeta Pistol']);
  });

  test('81. Kurze Woerter zaehlen als ganzes Wort: „area 18“', async () => {
    const s = await seite();
    await s.tippe('area 18');
    assert.deepStrictEqual(s.namen().sort(), ['Alpha Rifle', 'Beta Helmet', 'Epsilon Runner', 'Eta Pistol']);
    await s.tippe('area 1');
    assert.strictEqual(s.kacheln().length, 0);
  });

  test('82. Ein Klick auf den Chip nimmt den Begriff aus der Suche, im Wortlaut', async () => {
    const s = await seite();
    await s.tippe('Waffen  Behring');
    assert.strictEqual(chips(s).length, 2);
    const hersteller = chips(s).find((c) => c.getAttribute('data-t') === 'behring');
    assert.ok(hersteller, chipTexte(s).join(' | '));
    assert.ok(hersteller.getAttribute('aria-label').includes(hersteller.textContent));
    await s.klick(hersteller);
    assert.strictEqual(s.$('#wz-q').value, 'Waffen');
    assert.deepStrictEqual(chipTexte(s), ['Waffen']);
    assert.deepStrictEqual(s.namen().sort(), ['Alpha Rifle', 'Eta Pistol', 'Zeta Pistol']);
  });

  test('83. Laedt der Suchkern nicht, sucht die Werkbank wie zuvor', async () => {
    const s = await seite({ sucheUrl: '/assets/gibt-es-nicht.js' });
    await s.tippe('Alpha');
    assert.deepStrictEqual(s.namen(), ['Alpha Rifle']);
    assert.strictEqual(chips(s).length, 0);
    await s.tippe('pyro');
    assert.strictEqual(s.kacheln().length, 0);
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('84. System und Preis zusammen: in diesem System fuer hoechstens diesen Preis, die Karte zeigt die Zeile dort', async () => {
    const s = await seite();
    // Beta Helmet: Lorville (Stanton) 500, Cubby Blast (Pyro) 800.
    // Die Karte zeigt die gesuchte Zeile, nicht die erste (Lorville).
    const fuss = () => {
      const k = s.kachel('beta-helmet');
      return `${k.querySelector('.wz-k__preis').textContent} @ ${k.querySelector('.wz-k__ort span:not(.wi)').textContent}`;
    };
    await s.tippe('pyro unter 1k');
    assert.deepStrictEqual(s.namen(), ['Beta Helmet']);
    assert.match(fuss(), /^800 aUEC @ Cubby Blast - Area 18$/);
    await s.tippe('pyro unter 600');
    assert.strictEqual(s.kacheln().length, 0, 'unter 600 gibt es den Helm nur in Stanton');
    await s.tippe('stanton unter 600');
    assert.deepStrictEqual(s.namen(), ['Beta Helmet']);
    assert.match(fuss(), /^500 aUEC @ Armor Shop - Lorville$/);
    await s.tippe('pyro');
    assert.deepStrictEqual(s.namen().sort(), ['Beta Helmet', 'Eta Pistol']);
    assert.match(fuss(), /^800 aUEC @ Cubby Blast - Area 18$/);
    await s.tippe('helm');
    assert.match(fuss(), /^ab 500 aUEC @ Armor Shop - Lorville$/, 'ohne System die Karte wie immer');
  });

  test('85. Deutsche Woerter fuer englische Namensteile: „Sturmgewehr“ findet Rifles', async () => {
    const s = await seite();
    await s.tippe('Sturmgewehr');
    assert.deepStrictEqual(s.namen(), ['Alpha Rifle']);
    assert.strictEqual(s.kachel('alpha-rifle').querySelector('.wz-k__name mark').textContent, 'Rifle');
  });

  test('86. Gebautes Vokabular: „helmet“ und „helm“ meinen dieselbe Kategorie, „rucksack“ zwei', async () => {
    const s = await seite({ echtesVokabular: true });
    const V = s.p.window.__WZI.suche;
    const mit = (w) => V.kat.find((e) => e.w.includes(w));
    assert.ok(mit('helmet'), 'kein Eintrag fuer „helmet“');
    assert.strictEqual(mit('helmet'), mit('helm'));
    assert.deepStrictEqual([...mit('rucksack').c], ['Armour / Backpacks', 'Clothing / Backpacks']);
    for (const k of ['art', 'pk', 'sel', 'sys']) assert.ok(V[k].length >= 3, k);
    assert.strictEqual(V.nick.sturmgewehr, 'rifle');
    assert.strictEqual(V.nick['scharfschütze'], V.nick.scharfschuetze);
    // Waffenarten sind Kategorien (03.12.2026): „gewehr“ meint die Gewehre, kein Namensteil mehr
    assert.deepStrictEqual([...mit('gewehr').c], ['Weapons / Rifle']);
    assert.deepStrictEqual([...mit('scharfschuetzengewehr').c], ['Weapons / Sniper']);
    assert.deepStrictEqual([...mit('sidearm').c], ['Weapons / Pistol']);
    assert.strictEqual(V.nick.gewehr, undefined);
  });

  test('87. System: Karte ohne auswaertigen Preis, „Preis“ sortiert nach dem Preis dort', async () => {
    // Theta Helmet: Stanton 100, Pyro 900; Alpha Rifle: Stanton 1000, in Pyro
    // nur als Loot (Security Bunker hier in Pyro). Bei „pyro“ zaehlt der Preis
    // dort, nicht der guenstigste irgendwo (CodeRabbit zu PR #489).
    const db = makeDb();
    db.items.push({
      id: 'theta-helmet', name: 'Theta Helmet', category: 'Armour / Combat / Light',
      obtain: [{ kind: 'shop', loc: 'Armor Shop - Lorville', price: 100 }, { kind: 'shop', loc: 'Cubby Blast - Area 18', price: 900 }],
    });
    const wege = makeWege(db);
    wege.sys['Security Bunker'] = 'Pyro';
    const s = await seite({ db, wege });
    const fuss = (id) => {
      const k = s.kachel(id);
      return `${k.querySelector('.wz-k__preis').textContent} @ ${k.querySelector('.wz-k__ort span:not(.wi)').textContent}`;
    };
    await s.tippe('pyro');
    assert.deepStrictEqual(s.namen().sort(), ['Alpha Rifle', 'Beta Helmet', 'Eta Pistol', 'Theta Helmet']);
    assert.strictEqual(fuss('alpha-rifle'), `${s.T.kindLoot} @ Security Bunker`, 'kein Stanton-Preis neben dem Fundort in Pyro');
    assert.strictEqual(fuss('theta-helmet'), '900 aUEC @ Cubby Blast - Area 18');
    await s.sortiere('preis');
    assert.deepStrictEqual(s.namen(), ['Beta Helmet', 'Theta Helmet', 'Eta Pistol', 'Alpha Rifle']);
    await s.sortiere('preis-z');
    assert.deepStrictEqual(s.namen(), ['Eta Pistol', 'Theta Helmet', 'Beta Helmet', 'Alpha Rifle']);
    await s.tippe('');
    assert.deepStrictEqual(s.namen().slice(0, 5), ['Epsilon Runner', 'Eta Pistol', 'Alpha Rifle', 'Beta Helmet', 'Theta Helmet'], 'ohne System der guenstigste Preis');
    assert.match(fuss('theta-helmet'), /^ab 100 aUEC/);
  });

  test('88. Haengt der Suchkern, zeigt die Werkbank den Katalog und sucht, sobald er kommt', async () => {
    const s = await seite({ kernHaengt: true });
    await s.p.settle(4000);
    assert.strictEqual(s.kacheln().length, ALLE, 'der Katalog wartet nicht ewig auf den Kern');
    await s.tippe('pyro');
    assert.strictEqual(chips(s).length, 0);
    s.p.window.__gibKern();
    await s.p.settle(300);
    assert.deepStrictEqual(chipTexte(s), ['Pyro']);
    assert.deepStrictEqual(s.namen().sort(), ['Beta Helmet', 'Eta Pistol']);
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('89. Scheitert der Abruf der Wege, versucht es die naechste Suche erneut, ohne Schleife', async () => {
    const s = await seite({ wege: { status: 503, body: '' } });
    const n = () => s.geladen.filter((x) => x === '/de/items-wege.json').length;
    await s.tippe('pyro');
    await s.p.settle(1000);
    assert.strictEqual(n(), 1, 'ein Abruf, kein neuer Versuch im Folgeaufruf');
    s.antworten.set('/de/items-wege.json', JSON.stringify(makeWege(makeDb())));
    await s.tippe('Pyro');
    assert.strictEqual(n(), 2);
    assert.deepStrictEqual(s.namen().sort(), ['Beta Helmet', 'Eta Pistol']);
    await s.tippe('pyro helm');
    assert.strictEqual(n(), 2, 'geladen ist geladen');
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('90. Steht ein Begriff in zwei Wortlauten da, nimmt sein Chip beide heraus', async () => {
    const s = await seite();
    const alle = s.kacheln().length;
    await s.tippe('Pistolen pistols');
    assert.deepStrictEqual(chipTexte(s), ['Pistolen']);
    await s.klick(chips(s)[0]);
    assert.strictEqual(s.$('#wz-q').value, '');
    assert.strictEqual(chips(s).length, 0);
    assert.strictEqual(s.kacheln().length, alle);
    // Ebenso fuer die Panzerung, und der Rest bleibt im Wortlaut stehen.
    await s.tippe('Schwer  Eta heavy');
    assert.strictEqual(chips(s).length, 1, chipTexte(s).join(' | '));
    await s.klick(chips(s)[0]);
    assert.strictEqual(s.$('#wz-q').value, 'Eta');
    assert.strictEqual(chips(s).length, 0);
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('91. Mehrere Preisgrenzen gelten als „oder“, mit System wie ohne', async () => {
    const s = await seite();
    // Beta Helmet: Lorville (Stanton) 500, Cubby Blast (Pyro) 800.
    // Ohne System trifft „unter 400 unter 1k“, was eine der Grenzen haelt
    // (500 nur unter 1k; mit „und“ oder der kleineren Grenze fiele er weg).
    await s.tippe('helm unter 400 unter 1k');
    const grenzen = chipTexte(s).filter((t) => /^bis /.test(t));
    assert.strictEqual(grenzen.length, 2, chipTexte(s).join(' | '));
    assert.deepStrictEqual(s.namen(), ['Beta Helmet']);
    // Mit System dieselbe Regel: 800 in Pyro haelt die Grenze 1k.
    for (const q of ['pyro unter 600 unter 1k', 'pyro unter 1k unter 600']) {
      await s.tippe(q);
      assert.deepStrictEqual(s.namen(), ['Beta Helmet'], q);
      const k = s.kachel('beta-helmet');
      assert.match(k.querySelector('.wz-k__preis').textContent, /^800 aUEC$/, q);
    }
    // Haelt keine der Grenzen, bleibt es leer.
    await s.tippe('pyro unter 600 unter 700');
    assert.strictEqual(s.kacheln().length, 0);
    assert.deepStrictEqual(s.p.fehler, []);
  });
});

describe('Adresse', () => {
  test('23. ?q= fuellt die Suche beim Laden und filtert (Ziel der Kopfsuche)', async () => {
    const s = await seite({ query: '?q=Lorville' });
    assert.strictEqual(s.$('#wz-q').value, 'Lorville');
    assert.deepStrictEqual(s.namen(), ['Beta Helmet']);
  });

  test('24. ?kat= waehlt die Kategorie (Knopf „Diese Kategorie filtern“ der Kategorieliste)', async () => {
    const s = await seite({ query: '?kat=weapons-pistol' });
    assert.deepStrictEqual(s.namen().sort(), ['Eta Pistol', 'Zeta Pistol']);
    assert.ok(s.$('#wz-aktiv [data-weg="kat"]'), 'kein Chip fuer die gewaehlte Kategorie');
  });

  test('25. ?item= oeffnet das Blatt des Items (Id oder Name, Favoriten und Crafting-Links)', async () => {
    const s = await seite({ query: '?item=beta-helmet' });
    assert.strictEqual(s.blatt().querySelector('#wzb-name').textContent, 'Beta Helmet');
    const s2 = await seite({ query: '?item=' + encodeURIComponent('Gamma Jacket') });
    assert.strictEqual(s2.blatt().querySelector('#wzb-name').textContent, 'Gamma Jacket');
  });

  test('26. ?art=, ?sort= werden gelesen; Unsinn wird ignoriert', async () => {
    const s = await seite({ query: '?art=loot&sort=name-z' });
    assert.deepStrictEqual(s.namen(), ['Gamma Jacket', 'Alpha Rifle']);
    assert.strictEqual(s.$('#wz-sort').value, 'name-z');
    const s2 = await seite({ query: '?art=<script>&sort=drop' });
    assert.strictEqual(s2.kacheln().length, ALLE);
    assert.strictEqual(s2.$('#wz-sort').value, 'relevanz');
  });

  test('27. Tippen schreibt ?q= in die Adresse, Leeren nimmt es heraus', async () => {
    const s = await seite();
    await s.tippe('Beta');
    assert.match(s.adressen.at(-1), /^\/de\/items\.html\?q=Beta$/);
    await s.tippe('');
    assert.strictEqual(s.adressen.at(-1), '/de/items.html');
  });

  test('28. Kategorie und Auswahl stehen in der Adresse (teilbarer Link)', async () => {
    const s = await seite();
    await s.klick(s.doc.querySelector('#wz-chips [data-chip="weapons"]'));
    await s.klick(s.kachel('eta-pistol'));
    assert.strictEqual(s.adressen.at(-1), '/de/items.html?gruppe=weapons&item=eta-pistol');
  });
});

describe('Kategorie', () => {
  test('29. Gruppen-Chip filtert, zweiter Klick hebt auf', async () => {
    const s = await seite();
    const chip = () => s.doc.querySelector('#wz-chips [data-chip="weapons"]');
    await s.klick(chip());
    assert.strictEqual(s.kacheln().length, 3);
    assert.ok(chip().classList.contains('is-an'), 'gewaehlter Chip nicht markiert');
    await s.klick(chip());
    assert.strictEqual(s.kacheln().length, ALLE);
  });

  test('30. Unterkategorie in der zweiten Reihe', async () => {
    const s = await seite();
    await s.klick(s.doc.querySelector('#wz-chips [data-chip="weapons"]'));
    const blatt = s.doc.querySelector('#wz-chips [data-chipblatt="weapons-rifle"]');
    assert.ok(blatt, 'keine zweite Reihe fuer eine Gruppe mit zwei Kategorien');
    await s.klick(blatt);
    assert.deepStrictEqual(s.namen(), ['Alpha Rifle']);
  });

  test('31. Kategorie und Suche wirken zusammen', async () => {
    const s = await seite();
    await s.klick(s.doc.querySelector('#wz-chips [data-chip="weapons"]'));
    await s.tippe('area 18');
    assert.deepStrictEqual(s.namen().sort(), ['Alpha Rifle', 'Eta Pistol']);
  });

  test('32. Der Chip der Kategorie oben nimmt sie wieder heraus', async () => {
    const s = await seite();
    await s.klick(s.doc.querySelector('#wz-chips [data-chip="armour"]'));
    assert.strictEqual(s.kacheln().length, 1);
    await s.klick(s.$('#wz-aktiv [data-weg="kat"]'));
    assert.strictEqual(s.kacheln().length, ALLE);
  });
});

describe('Fundart-Filter', () => {
  test('33. Kaufbar: nur Items mit Shop- oder Haendler-Quelle', async () => {
    const s = await seite();
    await s.klick(s.filter('art', 'buy'));
    assert.deepStrictEqual(s.namen().sort(), ['Alpha Rifle', 'Beta Helmet', 'Epsilon Runner', 'Eta Pistol']);
  });

  test('34. Loot: nur Items mit Loot-Quelle', async () => {
    const s = await seite();
    await s.klick(s.filter('art', 'loot'));
    assert.deepStrictEqual(s.namen().sort(), ['Alpha Rifle', 'Gamma Jacket']);
  });

  test('35. Exklusiv: genau diese, und sie zaehlen nicht als Katalog', async () => {
    const s = await seite();
    await s.klick(s.filter('art', 'exclusive'));
    assert.deepStrictEqual(s.namen(), ['Zeta Pistol']);
    await s.klick(s.filter('art', 'catalog'));
    assert.ok(!s.namen().includes('Zeta Pistol'));
  });

  test('36. Nur Katalog: Items ohne Bezugsquelle', async () => {
    const s = await seite();
    await s.klick(s.filter('art', 'catalog'));
    assert.deepStrictEqual(s.namen().sort(), ['Delta Relic', 'Hadanite', 'Laranite (Ore)', 'Weird "Quoted" & Co <b>']);
  });

  test('37. Zurueck auf „Alle“ und „Zuruecksetzen“ heben den Filter auf', async () => {
    const s = await seite();
    await s.klick(s.filter('art', 'loot'));
    await s.klick(s.filter('art', 'all'));
    assert.strictEqual(s.kacheln().length, ALLE);
    await s.klick(s.filter('art', 'loot'));
    await s.klick(s.$('#wz-f-reset'));
    assert.strictEqual(s.kacheln().length, ALLE);
  });

  test('38. Filterknopf zaehlt die aktiven Filter', async () => {
    const s = await seite();
    assert.strictEqual(s.$('#wz-filterknopf').getAttribute('data-n'), null);
    await s.klick(s.filter('art', 'buy'));
    assert.strictEqual(s.$('#wz-filterknopf').getAttribute('data-n'), '1');
  });
});

describe('Sortierung', () => {
  test('39. Name absteigend', async () => {
    const s = await seite();
    await s.sortiere('name-z');
    const n = s.namen();
    assert.strictEqual(n[0], 'Zeta Pistol');
    assert.ok(n.indexOf('Zeta Pistol') < n.indexOf('Alpha Rifle'));
    assert.strictEqual(n.at(-1), 'Alpha Rifle');
  });

  test('40. Preis aufsteigend: billigstes zuerst, preislose am Ende', async () => {
    const s = await seite();
    await s.sortiere('preis');
    const n = s.namen();
    assert.deepStrictEqual(n.slice(0, 4), ['Beta Helmet', 'Alpha Rifle', 'Eta Pistol', 'Epsilon Runner']);
  });

  test('41. Preis absteigend: teuerstes zuerst, preislose bleiben am Ende', async () => {
    const s = await seite();
    await s.sortiere('preis-z');
    const n = s.namen();
    assert.deepStrictEqual(n.slice(0, 4), ['Epsilon Runner', 'Eta Pistol', 'Alpha Rifle', 'Beta Helmet']);
    assert.ok(n.indexOf('Delta Relic') > 3);
  });

  test('42. Name A–Z: das Grundmodell vor seinen Varianten', async () => {
    const db = makeDb();
    db.items.push({ id: 'alpha-rifle-sunset', name: 'Alpha "Sunset" Rifle', category: 'Weapons / Rifle', obtain: [] });
    const s = await seite({ db });
    await s.sortiere('name');
    const n = s.namen();
    assert.ok(n.indexOf('Alpha Rifle') < n.indexOf('Alpha "Sunset" Rifle'));
  });
});

describe('Blatt', () => {
  test('43. Kachel oeffnet das Blatt mit Bezugsquellen, billigste zuerst', async () => {
    const s = await seite();
    await s.klick(s.kachel('beta-helmet'));
    const b = s.blatt();
    assert.strictEqual(b.querySelector('#wzb-name').textContent, 'Beta Helmet');
    const zeilen = [...b.querySelectorAll('.wzb-q li')];
    assert.strictEqual(zeilen.length, 2);
    assert.ok(zeilen[0].textContent.includes('Armor Shop - Lorville'));
    assert.ok(zeilen[0].textContent.includes('500'));
    assert.ok(s.kachel('beta-helmet').classList.contains('is-sel'), 'gewaehlte Kachel nicht markiert');
  });

  test('44. Volatilitaets-Hinweis steht im Blatt', async () => {
    const s = await seite();
    await s.klick(s.kachel('alpha-rifle'));
    assert.ok(s.blatt().textContent.includes(s.T.volatileNote));
  });

  test('45. Katalogeintrag: ehrlicher Hinweis statt Tabelle', async () => {
    const s = await seite();
    await s.klick(s.kachel('delta-relic'));
    const b = s.blatt();
    assert.strictEqual(b.querySelector('.wzb-q'), null);
    assert.ok(b.textContent.includes(s.T.catalogNote));
  });

  test('46. Fundort-Guide wird gezeigt (englischer Spieltext mit lang="en")', async () => {
    const s = await seite();
    await s.klick(s.kachel('gamma-jacket'));
    const g = s.blatt().querySelector('.wzb-guide');
    assert.ok(g);
    assert.strictEqual(g.getAttribute('lang'), 'en');
    assert.ok(g.textContent.includes('executive lockers'));
  });

  test('47. Ø-Preis als Kennzahl, wenn er vom kleinsten Preis abweicht', async () => {
    const s = await seite();
    await s.klick(s.kachel('beta-helmet'));
    const kenn = s.blatt().querySelector('.wzb-kenn').textContent;
    assert.ok(kenn.includes(s.W.kSchnitt), kenn);
    assert.ok(kenn.includes('650'), kenn);
    await s.klick(s.kachel('epsilon-runner'));
    assert.ok(!s.blatt().querySelector('.wzb-kenn').textContent.includes(s.W.kSchnitt), 'Ø bei nur einer Quelle');
  });

  test('48. Kein Weg aufs Datenblatt: kein Item-, Bauplan-, Schiffsblatt, keine Kategorieliste', async () => {
    // Krisz 27.11.2026: „wofür sollte ein User den Datenblatt öffnen?“
    const s = await seite();
    const blattZiele = /^\/(?:de\/)?(?:items\/(?!category\/)[^/]+\.html|items\/category\/|crafting(?:\.html|\/)|schiffe\/|missionen\/|armor-sets\.html)/;
    for (const id of ['alpha-rifle', 'beta-helmet', 'epsilon-runner', 'eta-pistol', 'delta-relic']) {
      await s.klick(s.kachel(id));
      const b = s.blatt();
      assert.ok(b.querySelector('#wzb-name'), id);
      for (const a of b.querySelectorAll('a[href]')) {
        const pfad = new URL(a.getAttribute('href'), 'https://x.test/de/items.html').pathname;
        assert.ok(!blattZiele.test(pfad), `${id}: ${a.getAttribute('href')}`);
      }
      assert.strictEqual(b.querySelector('.wzb-haupt[href]'), null, `${id}: Hauptknopf fuehrt weg`);
    }
  });

  test('49. Crafting-Rezept erscheint, wenn es einen Bauplan gibt; sonst kein Abschnitt', async () => {
    const s = await seite();
    await s.klick(s.kachel('alpha-rifle'));
    const c = s.blatt().querySelector('.wzb-craft');
    assert.ok(c, 'kein Rezept-Abschnitt');
    assert.ok(c.textContent.includes('Iron'));
    assert.ok(c.textContent.includes('1 min 30 s'));
    // In die Crafting-Werkbank mit genau diesem Bauplan, nicht auf sein Blatt.
    assert.ok(s.blatt().querySelector('a[href="/de/topics/crafting.html?bp=Alpha%20Rifle&bpi=0"]'), 'kein Weg in die Crafting-Werkbank');
    assert.strictEqual(s.blatt().querySelector('a[href^="/de/crafting/"]'), null, 'Link aufs Bauplan-Blatt');
    await s.klick(s.kachel('beta-helmet'));
    assert.strictEqual(s.blatt().querySelector('.wzb-craft'), null);
    assert.strictEqual(s.blatt().querySelector('#wzb-craft'), null, 'leerer Platzhalter bleibt stehen');
  });

  test('50. Die Rezeptdatei laedt erst mit dem ersten Blatt, und nur einmal', async () => {
    const s = await seite();
    const n = () => s.geladen.filter((x) => x === '/assets/crafting-db.json').length;
    assert.strictEqual(n(), 0, 'Rezeptdatei laedt schon beim Start');
    await s.klick(s.kachel('alpha-rifle'));
    await s.klick(s.kachel('beta-helmet'));
    await s.klick(s.kachel('gamma-jacket'));
    assert.strictEqual(n(), 1);
  });

  test('51. Pfad im Blatt waehlt Gruppe und Kategorie', async () => {
    const s = await seite();
    await s.klick(s.kachel('eta-pistol'));
    await s.klick(s.blatt().querySelector('.wzb-pfad button[data-kat="weapons-pistol"]'));
    assert.deepStrictEqual(s.namen().sort(), ['Eta Pistol', 'Zeta Pistol']);
  });
});

describe('Fehler- und Leerzustaende', () => {
  test('52. Katalog nicht geladen: ehrliche Meldung mit neuem Versuch, keine „Nichts gefunden“', async () => {
    const s = await seite({ db: { status: 500, body: '' } });
    const leer = s.$('#wz-gitter .wz-leer');
    assert.ok(leer, 'keine Fehlermeldung');
    assert.strictEqual(leer.getAttribute('role'), 'alert');
    assert.ok(leer.textContent.includes(s.T.loadError));
    assert.ok(leer.querySelector('[data-neu-laden]'));
    assert.ok(!/fetch|http|json|undefined/i.test(leer.textContent), leer.textContent);
    // Suchen ersetzt die Meldung nicht.
    await s.tippe('Alpha');
    assert.ok(s.$('#wz-gitter .wz-leer[role="alert"]'));
  });

  test('53. Leerer Katalog: Leer-Meldung ohne Absturz', async () => {
    const s = await seite({ db: { items: [], sets: [] } });
    assert.ok(s.$('#wz-gitter .wz-leer'));
    assert.strictEqual(s.zahl(), '0');
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('54. Fehlende Rezeptdatei bricht das Blatt nicht', async () => {
    const s = await seite({ craft: { status: 404, body: '' } });
    await s.klick(s.kachel('alpha-rifle'));
    assert.strictEqual(s.blatt().querySelector('#wzb-name').textContent, 'Alpha Rifle');
    assert.strictEqual(s.blatt().querySelector('.wzb-craft'), null);
    assert.deepStrictEqual(s.p.fehler, []);
  });
});

describe('Erze verweisen auf die Mining-Seite', () => {
  test('55. Erz-Kachel nennt den Abbau mit Zahl der Fundorte statt „Kein Fundort bekannt“', async () => {
    const s = await seite();
    const ort = s.kachel('laranite-ore').querySelector('.wz-k__ort').textContent;
    assert.ok(ort.includes('7'), ort);
    assert.ok(!ort.includes(s.T.noSourceData), ort);
  });

  test('56. Erz-Blatt verlinkt das Mineral auf der Mining-Seite', async () => {
    const s = await seite();
    await s.klick(s.kachel('laranite-ore'));
    assert.ok(s.blatt().querySelector('a[href="/de/topics/mining.html?mineral=Laranite#db"]'));
  });

  test('57. Ohne erfasste Fundorte steht der Verweis ohne Zahl', async () => {
    const s = await seite();
    const ort = s.kachel('hadanite').querySelector('.wz-k__ort').textContent;
    assert.strictEqual(ort, s.T.oreCardOhne);
  });
});

describe('Was sonst nur das Datenblatt wusste', () => {
  test('58. „So bekommst du es“: je Weg ein Knopf in der Reihenfolge des Blatts', async () => {
    const s = await seite();
    await s.klick(s.kachel('alpha-rifle'));
    const wl = s.blatt().querySelector('#wzb-wege .wzb-wl');
    assert.ok(wl, 'keine Wege-Uebersicht');
    const arten = [...wl.querySelectorAll(':scope > li[data-weg]')].map((li) => li.getAttribute('data-weg'));
    assert.deepStrictEqual(arten, ['kaufen', 'finden', 'herstellen', 'ab-werk']);
    assert.strictEqual(wl.getAttribute('data-wege'), '4');
    // Je Weg ein Knopf, der sein Teil aufklappt (Krisz 28.11.2026: „ganz
    // einfache buttons“); zu Beginn ist keiner offen.
    for (const art of arten) {
      const k = wl.querySelector(`[data-weg="${art}"] button[data-wegknopf="${art}"]`);
      assert.ok(k, art);
      assert.strictEqual(k.getAttribute('aria-expanded'), 'false', art);
      const p = s.blatt().querySelector(`#${k.getAttribute('aria-controls')}`);
      assert.ok(p && p.hidden, `${art}: Teil fehlt oder steht offen`);
    }
    // Ab Werk zeigt die Schiffe im eigenen Teil, in die Schiffsliste, nicht auf ein Schiffsblatt.
    const chips = [...s.blatt().querySelectorAll('[data-wegpanel="ab-werk"] .wzb-serie a')].map((a) => a.getAttribute('href'));
    assert.deepStrictEqual(chips, ['/de/schiffe.html?q=Aurora%20MR', '/de/schiffe.html?q=Cutlass%20Black']);
  });

  test('59. Missionen zum Bauplan: drei offen, der Rest in der Crafting-Werkbank', async () => {
    const s = await seite();
    await s.klick(s.kachel('alpha-rifle'));
    const k = s.blatt().querySelector('[data-wegpanel="herstellen"]');
    const ul = k.querySelector('[data-missionen]');
    assert.strictEqual(ul.getAttribute('data-missionen'), '5');
    const zeilen = [...ul.querySelectorAll('li')].map((li) => li.textContent);
    assert.deepStrictEqual(zeilen, ['Mission A', 'Mission B (Stanton)', 'Mission C']);
    const mehr = [...k.querySelectorAll('a')].find((a) => a.textContent.includes(s.W.craftMehr.replace('{n}', '2')));
    assert.ok(mehr, k.textContent);
    assert.ok(mehr.getAttribute('href').startsWith('/de/topics/crafting.html?bp='));
  });

  test('60. Kaufen nach System: Knoepfe filtern die Bezugsquellen, die Wahl bleibt', async () => {
    const s = await seite();
    await s.klick(s.kachel('beta-helmet'));
    const b = s.blatt();
    const leiste = b.querySelector('[data-sysfilter]');
    assert.ok(leiste && !leiste.hidden, 'keine System-Knoepfe');
    assert.deepStrictEqual([...leiste.querySelectorAll('button')].map((x) => x.getAttribute('data-sys')), ['', 'stanton', 'pyro']);
    // Die Knoepfe stehen im Teil „Kaufen“ und zaehlen die Stellen je System.
    assert.ok(leiste.closest('[data-wegpanel="kaufen"]'), 'System-Knoepfe nicht unter „Kaufen“');
    assert.match(leiste.querySelector('button[data-sys="pyro"]').textContent, /Pyro\s*1/);
    await s.klick(leiste.querySelector('button[data-sys="pyro"]'));
    const sichtbar = [...b.querySelectorAll('.wzb-q li[data-z]')].filter((li) => !li.hidden).map((li) => li.textContent);
    assert.strictEqual(sichtbar.length, 1);
    assert.ok(sichtbar[0].includes('Cubby Blast'), sichtbar[0]);
    assert.strictEqual(s.p.window.localStorage.getItem('vb-system'), 'pyro');
    // Ein Item mit nur einem System bekommt keine Knoepfe.
    await s.klick(s.kachel('eta-pistol'));
    assert.strictEqual(s.blatt().querySelector('[data-sysfilter]').hidden, true, 'ein System allein braucht keinen Filter');
  });

  test('61. „Falschen Wert melden“ in jedem Blatt, mit dem Item als Bezug', async () => {
    const s = await seite();
    for (const id of ['alpha-rifle', 'delta-relic']) {
      await s.klick(s.kachel(id));
      const a = s.blatt().querySelector('a[data-melden]');
      assert.ok(a, id);
      assert.strictEqual(a.getAttribute('href'), `/de/feedback.html?wert=/de/items/${id}.html`);
      assert.strictEqual(a.textContent, s.W.melden);
    }
  });

  test('62. Aehnliche Items oeffnen ihr Blatt in der Werkbank', async () => {
    const s = await seite();
    await s.klick(s.kachel('alpha-rifle'));
    const ids = [...s.blatt().querySelectorAll('[data-aehnlich] li')].map((li) => li.getAttribute('data-item'));
    assert.deepStrictEqual(ids, ['eta-pistol', 'zeta-pistol']);
    await s.klick(s.blatt().querySelector('[data-aehnlich] button[data-oeffne="eta-pistol"]'));
    assert.strictEqual(s.blatt().querySelector('#wzb-name').textContent, 'Eta Pistol');
  });

  test('63. Fahrzeug, Wikelo und Bruchrechner fuehren in Schiffsliste und Werkzeuge', async () => {
    const s = await seite();
    await s.klick(s.kachel('epsilon-runner'));
    assert.ok(s.blatt().querySelector('[data-fahrzeug]'));
    assert.ok(s.blatt().querySelector('a[href="/de/schiffe.html?q=Epsilon%20Runner"]'));
    await s.klick(s.kachel('beta-helmet'));
    const wk = s.blatt().querySelector('[data-wegpanel="wikelo"] a');
    assert.strictEqual(wk.getAttribute('href'), '/de/topics/wikelo-emporium.html?item=Beta%20Helmet');
    await s.klick(s.kachel('eta-pistol'));
    const wz = [...s.blatt().querySelectorAll('[data-werkzeug]')].map((a) => [a.getAttribute('data-werkzeug'), a.getAttribute('href')]);
    assert.deepStrictEqual(wz, [['bruch', '/de/fracturing.html'], ['wikelo-material', '/de/topics/wikelo-emporium.html?item=Eta%20Pistol']]);
  });

  test('64. Preisspanne steht bei den Bezugsquellen', async () => {
    const s = await seite();
    await s.klick(s.kachel('beta-helmet'));
    const sp = s.blatt().querySelector('.wzb-preise [data-spanne]');
    assert.ok(sp, 'keine Preisspanne');
    assert.strictEqual(sp.textContent, '500–800');
  });

  test('65. Ohne /items-wege.json: die Wege aus dem Katalog, Melden, kein Fehler', async () => {
    const s = await seite({ wege: { status: 404, body: '' } });
    await s.klick(s.kachel('alpha-rifle'));
    const b = s.blatt();
    assert.strictEqual(b.querySelector('#wzb-name').textContent, 'Alpha Rifle');
    // Kaufen und Finden kennt der Katalog; Herstellen und ab Werk nur die Datei.
    const arten = [...b.querySelectorAll('#wzb-wege [data-weg]')].map((li) => li.getAttribute('data-weg'));
    assert.deepStrictEqual(arten, ['kaufen', 'finden']);
    assert.strictEqual(b.querySelectorAll('.wzb-q li').length, 2, 'Bezugszeilen fehlen ohne die Wege-Datei');
    assert.ok(b.querySelector('a[data-melden]'));
    assert.ok(b.querySelector('.wzb-craft'), 'Rezept fehlt mit der Wege-Datei');
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('66. Wege-Datei zu einem anderen Katalog wird verworfen, nicht falsch zugeordnet', async () => {
    const db = makeDb();
    const wege = makeWege(db);
    wege.i.pop();
    const s = await seite({ db, wege });
    await s.klick(s.kachel('alpha-rifle'));
    assert.strictEqual(s.blatt().querySelector('[data-weg="herstellen"]'), null);
    assert.strictEqual(s.blatt().querySelector('[data-aehnlich]'), null);
  });

  test('67. Die Wege-Datei laedt erst mit dem ersten Blatt, und nur einmal', async () => {
    const s = await seite();
    const n = () => s.geladen.filter((x) => x === '/de/items-wege.json').length;
    assert.strictEqual(n(), 0, 'Wege-Datei laedt schon beim Start');
    await s.klick(s.kachel('alpha-rifle'));
    await s.klick(s.kachel('beta-helmet'));
    assert.strictEqual(n(), 1);
  });

  test('68. Rezept und Melden warten nicht auf die Wege-Datei', async () => {
    const db = makeDb();
    let loese;
    const s = await seite({ db, wege: new Promise((r) => { loese = r; }) });
    await s.klick(s.kachel('alpha-rifle'));
    const b = s.blatt();
    assert.ok(b.querySelector('.wzb-craft'), 'Rezept fehlt, solange die Wege-Datei laedt');
    assert.ok(b.querySelector('[data-melden]'), '„Falschen Wert melden“ fehlt, solange die Wege-Datei laedt');
    assert.ok(b.querySelector('#wzb-wege'), 'Platz der Wege verschwindet, bevor die Datei da ist');
    // Was der Katalog weiss, steht sofort; Herstellen kommt mit der Datei.
    assert.ok(b.querySelector('[data-weg="kaufen"]'), 'Kaufen wartet auf die Wege-Datei');
    assert.strictEqual(b.querySelectorAll('[data-weg="herstellen"]').length, 0);
    loese(JSON.stringify(makeWege(db)));
    await s.p.settle(300);
    assert.ok(s.blatt().querySelector('[data-weg="herstellen"]'), 'Wege kommen nicht nach');
    assert.ok(s.blatt().querySelector('[data-melden]'));
  });

  test('72. Kommt das Rezept nach den Wegen, traegt die Herstellen-Karte ihre Links nach', async () => {
    // Die Rezeptdatei ist gut viermal so gross wie die Wege-Datei: beim
    // ersten Blatt kommen die Wege meist zuerst (CodeRabbit zu PR #487).
    const db = makeDb();
    let loese;
    const s = await seite({ db, craft: new Promise((r) => { loese = r; }) });
    await s.klick(s.kachel('alpha-rifle'));
    const karte = () => s.blatt().querySelector('[data-wegpanel="herstellen"]');
    assert.ok(karte(), 'Herstellen-Karte fehlt, solange die Rezeptdatei laedt');
    assert.strictEqual(karte().querySelectorAll('a').length, 0, 'ohne Rezept kann es keinen Link in die Crafting-Werkbank geben');
    loese(JSON.stringify(CRAFT));
    await s.p.settle(300);
    const links = [...karte().querySelectorAll('a')];
    assert.ok(links.some((a) => a.textContent.includes(s.W.craftOeffnen)), karte().textContent);
    assert.ok(links.some((a) => a.textContent.includes(s.W.craftMehr.replace('{n}', '2'))), karte().textContent);
    assert.ok(links.every((a) => a.getAttribute('href').startsWith('/de/topics/crafting.html?bp=')));
    assert.strictEqual(s.blatt().querySelectorAll('[data-weg="herstellen"]').length, 1);
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('69. Jeder Weg zeigt nur seine Zeilen: „Finden“ die Fundorte, nicht die Haendler', async () => {
    // Krisz 28.11.2026: „bei show all locations scrollt er zu den vendors und
    // nicht dahin wo mans looten kann“. Seither hat jeder Weg seine Liste.
    const db = makeDb();
    const helm = db.items.find((x) => x.id === 'beta-helmet');
    for (let i = 1; i <= 8; i++) helm.obtain.push({ kind: 'shop', loc: `Shop ${i} - Area 18`, price: 900 + i });
    helm.obtain.push({ kind: 'loot', loc: 'Security Bunker' });
    const wege = makeWege(db);
    for (let i = 1; i <= 8; i++) wege.sys[`Shop ${i} - Area 18`] = 'Stanton';
    const s = await seite({ db, wege });
    await s.klick(s.kachel('beta-helmet'));
    const b = s.blatt();
    const kauf = b.querySelector('[data-wegpanel="kaufen"]'), fund = b.querySelector('[data-wegpanel="finden"]');
    assert.deepStrictEqual([...new Set([...kauf.querySelectorAll('.wzb-q li')].map((li) => li.getAttribute('data-art')))], ['shop']);
    assert.deepStrictEqual([...fund.querySelectorAll('.wzb-q li')].map((li) => li.getAttribute('data-art')), ['loot']);
    // „Finden“ klappt die Fundorte auf, „Kaufen“ bleibt zu.
    await s.klick(b.querySelector('button[data-wegknopf="finden"]'));
    assert.strictEqual(fund.hidden, false);
    assert.strictEqual(kauf.hidden, true);
    // Unter „Kaufen“: acht Zeilen, der Rest hinter „Alle 10 zeigen“; ein
    // System zeigt alle seine, „Alle Systeme“ dann alle.
    const sichtbar = () => [...kauf.querySelectorAll('.wzb-q li[data-z]')].filter((li) => !li.hidden).length;
    assert.strictEqual(sichtbar(), 8, 'mehr als acht Zeilen sollten erst verdeckt sein');
    await s.klick(kauf.querySelector('button[data-sys="pyro"]'));
    assert.strictEqual(sichtbar(), 1);
    assert.strictEqual(kauf.querySelector('[data-alle-quellen]'), null);
    await s.klick(kauf.querySelector('button[data-sys=""]'));
    assert.strictEqual(sichtbar(), 10);
    assert.strictEqual(s.p.window.localStorage.getItem('vb-system'), null);
  });

  test('92. Ein Weg klappt auf, ein zweiter ersetzt ihn, die Wahl gilt fuers naechste Item', async () => {
    const s = await seite();
    await s.klick(s.kachel('alpha-rifle'));
    const knopf = (art) => s.blatt().querySelector(`button[data-wegknopf="${art}"]`);
    const teil = (art) => s.blatt().querySelector(`[data-wegpanel="${art}"]`);
    await s.klick(knopf('kaufen'));
    assert.strictEqual(knopf('kaufen').getAttribute('aria-expanded'), 'true');
    assert.strictEqual(teil('kaufen').hidden, false);
    await s.klick(knopf('herstellen'));
    assert.strictEqual(teil('kaufen').hidden, true);
    assert.strictEqual(knopf('kaufen').getAttribute('aria-expanded'), 'false');
    assert.strictEqual(teil('herstellen').hidden, false);
    assert.strictEqual(s.p.window.localStorage.getItem('vb-wzb-weg'), 'herstellen');
    // Das naechste Item mit Herstellen-Weg oeffnet ihn gleich; eines ohne
    // zeigt nichts offen.
    await s.klick(s.kachel('beta-helmet'));
    assert.strictEqual(s.blatt().querySelectorAll('[data-wegpanel]:not([hidden])').length, 0);
    await s.klick(s.kachel('alpha-rifle'));
    assert.strictEqual(teil('herstellen').hidden, false);
    // Zweiter Druck klappt zu.
    await s.klick(knopf('herstellen'));
    assert.strictEqual(teil('herstellen').hidden, true);
    assert.strictEqual(s.p.window.localStorage.getItem('vb-wzb-weg'), null);
  });

  test('93. Das Rezept steht im Herstellen-Weg, nicht noch einmal darunter', async () => {
    const s = await seite();
    await s.klick(s.kachel('alpha-rifle'));
    const rezepte = s.blatt().querySelectorAll('.wzb-craft');
    assert.strictEqual(rezepte.length, 1);
    assert.ok(rezepte[0].closest('[data-wegpanel="herstellen"]'), 'Rezept nicht unter „Herstellen“');
    assert.ok(!s.blatt().querySelector('#wzb-craft'), 'leerer Platzhalter bleibt stehen');
  });

  test('94. Technische Daten, Beschreibung und Aehnliches stehen eingeklappt, offen bleibt offen', async () => {
    const db = makeDb();
    db.items.find((x) => x.id === 'delta-relic').game = { desc: 'A relic.', stats: { scmSpeed: 203, maxSpeed: 1075 } };
    const s = await seite({ db });
    await s.klick(s.kachel('alpha-rifle'));
    assert.deepStrictEqual([...s.blatt().querySelectorAll('details.wzb-ab')].map((d) => d.getAttribute('data-ab')), ['aehnlich']);
    await s.klick(s.kachel('delta-relic'));
    const ab = () => [...s.blatt().querySelectorAll('details.wzb-ab')];
    assert.deepStrictEqual(ab().map((d) => d.getAttribute('data-ab')), ['werte', 'text']);
    assert.ok(ab().every((d) => !d.open), 'ein Abschnitt steht von selbst offen');
    // Eingeklappt heisst nicht weg: der Inhalt steht im Blatt.
    assert.ok(s.blatt().querySelector('details[data-ab="werte"] .wzb-wert'));
    // Aufklappen merkt sich die Seite. Der Pruefstand schickt „toggle“ nicht
    // selbst und kennt keine Einfangphase: hier steigt es daher auf.
    // Im Browser steigt es nicht auf: der Lauscher muss in der Einfangphase
    // stehen, sonst merkt sich die Seite dort nichts.
    const ab0 = QUELLE.indexOf("el.inh.addEventListener('toggle'");
    const ab1 = QUELLE.indexOf('\n  }', ab0);
    assert.ok(ab0 > 0 && ab1 > ab0, 'Lauscher fuer „toggle“ am Blatt nicht gefunden');
    assert.match(QUELLE.slice(ab0, ab1), /details\.wzb-ab\[data-ab\]/);
    assert.ok(QUELLE.startsWith('\n  }, true);', ab1), 'der Lauscher fuer „toggle“ steht nicht in der Einfangphase');
    const werte = s.blatt().querySelector('details[data-ab="werte"]');
    werte.open = true;
    werte.dispatchEvent(new s.p.window.Event('toggle', { bubbles: true }));
    assert.strictEqual(s.p.window.localStorage.getItem('vb-wzb-ab'), 'werte');
    await s.klick(s.kachel('eta-pistol'));
    await s.klick(s.kachel('delta-relic'));
    assert.strictEqual(s.blatt().querySelector('details[data-ab="werte"]').open, true);
    assert.strictEqual(s.blatt().querySelector('details[data-ab="text"]').open, false);
  });

  test('95. Waffen zeigen die Schadensart als Zeichen vor der Zahl', async () => {
    // Krisz 28.11.2026: „wenns halt energy ist zb dann so ein energy symbol
    // und 18 zb für 18 energy dmg“.
    const db = makeDb();
    db.items.find((x) => x.id === 'eta-pistol').game = { stats: { dps: 54, damage: { energy: 18 } } };
    db.items.find((x) => x.id === 'delta-relic').game = { stats: { dps: 82.5, damage: { energy: 120, distortion: 35, stun: 10 } } };
    const s = await seite({ db });
    const arten = (wurzel) => [...wurzel.querySelectorAll('.wz-dmg__z')].map((z) => z.getAttribute('data-dmg'));
    // Kachel: das Zeichen der Hauptart vor der Marke.
    assert.deepStrictEqual(arten(s.kachel('eta-pistol').querySelector('.wz-k__wert')), ['energy']);
    assert.deepStrictEqual(arten(s.kachel('delta-relic').querySelector('.wz-k__wert')), ['energy']);
    // Vor der Zahl heisst: das Zeichen ist das erste Kind, kein Text davor.
    const vorn = (x) => !!x.firstChild && x.firstChild.nodeType === 1 && x.firstChild.classList.contains('wz-dmg__z');
    assert.ok(vorn(s.kachel('eta-pistol').querySelector('.wz-k__wert')), 'Zeichen nicht vor der Zahl (Kachel)');
    assert.strictEqual(s.kachel('eta-pistol').querySelector('.wz-k__wert .wz-sr').textContent.trim(), 'Energie', 'Vorleser hoeren die Art auf der Kachel nicht');
    // Mehrere Arten: die Zahl gilt fuer alle, das Zeichen fuer die groesste.
    assert.strictEqual(s.kachel('delta-relic').querySelector('.wz-k__wert .wz-sr').textContent.trim(), 'überwiegend Energie');
    assert.match(s.kachel('delta-relic').querySelector('.wz-k__wert').getAttribute('title'), /· überwiegend Energie$/);
    await s.klick(s.kachel('eta-pistol'));
    const kenn = s.blatt().querySelector('.wzb-kenn b.is-dmg');
    assert.ok(kenn, 'Kennwert Schaden ohne Zeichen');
    assert.deepStrictEqual(arten(kenn), ['energy']);
    assert.ok([...kenn.querySelectorAll('.wz-dmg')].every(vorn), 'Zeichen nicht vor der Zahl (Kennwert)');
    assert.strictEqual(kenn.querySelector('.wz-dmg').getAttribute('title'), '18 Energie');
    // Technische Daten: Zeichen davor, der Text bleibt der des Datenblatts.
    const zeile = [...s.blatt().querySelectorAll('.wzb-wert')].find((z) => z.querySelector('span').textContent === 'Schaden');
    assert.deepStrictEqual(arten(zeile), ['energy']);
    assert.strictEqual(zeile.querySelector('b').textContent, '18 Energie');
    // Zeichen und Zahl bleiben beisammen, die Art darf umbrechen.
    assert.strictEqual(zeile.querySelector('.wz-dmg-n').textContent, '18');
    assert.ok(zeile.querySelector('.wz-dmg-n > .wz-dmg__z'), 'Zeichen nicht bei der Zahl');
    // Mehrere Arten: jede mit ihrem Zeichen, in der Folge des Datenblatts.
    await s.klick(s.kachel('delta-relic'));
    assert.deepStrictEqual(arten(s.blatt().querySelector('.wzb-kenn b.is-dmg')), ['energy', 'distortion', 'stun']);
    const z2 = [...s.blatt().querySelectorAll('.wzb-wert')].find((z) => z.querySelector('span').textContent === 'Schaden');
    assert.strictEqual(z2.querySelector('b').textContent, '120 Energie · 35 Distortion · 10 Betäubung');
    // Jede Art eine eigene Zeile: zwischen den Arten steht nur der
    // versteckte Trenner, kein loser Text, der eine Zeile fuer sich bekommt.
    assert.strictEqual(z2.querySelectorAll('b > .wz-dmg-t').length, 3);
    assert.strictEqual(z2.querySelectorAll('b > .wz-dmg-sep').length, 2, 'Trenner nicht als eigenes Element');
    assert.ok([...z2.querySelector('b').childNodes].every((n) => n.nodeType === 1 || !n.textContent.trim()), 'loser Text zwischen den Schadensarten');
    // Review zu dieser Runde: Die Zahl mit Zeichen steht als <span> im Wert.
    // Eine Beschriftungsregel fuer jedes <span> in .wzb-wert machte daraus
    // kleine, graue Grossbuchstaben ("12 PHYSISCH") und schrumpfte das
    // Zeichen. Die Beschriftung meint nur das direkte Kind.
    const css = fs.readFileSync(path.resolve('src/lib/werkzeugStandard.ts'), 'utf8');
    const komp = fs.readFileSync(path.resolve('src/components/items/ItemsWerkbank.astro'), 'utf8');
    for (const q of [css, komp]) assert.ok(!/\.wzb-wert\s+span\s*[,{]/.test(q), '.wzb-wert span trifft auch die Schadensangabe im Wert: als .wzb-wert > span schreiben');
    assert.ok(/\.wzb-wert\s*>\s*span\s*\{/.test(css), 'Beschriftungsregel .wzb-wert > span fehlt');
    // Eine Zeile je Art, der Trenner unsichtbar (sonst steht er allein).
    assert.match(komp, /\.wzb-wert\s+\.wz-dmg-t\s*\{[^}]*\bdisplay\s*:\s*block\b/, 'Schadensarten nicht je eine Zeile');
    assert.match(komp, /\.wzb-wert\s+\.wz-dmg-sep\s*\{[^}]*\bdisplay\s*:\s*none\b/, 'Trenner zwischen den Schadensarten sichtbar');
  });

  test('96. Kommt die Wege-Datei nach, bleiben offener Weg und ganze Liste stehen', async () => {
    // Review zu dieser Runde: das Nachladen zeichnet #wzb-wege neu. Was der
    // Mensch bis dahin aufgeklappt hat, darf nicht zurueckfallen, auch wenn
    // sich die Seite nichts merken kann (gesperrter Speicher).
    const db = makeDb();
    db.items.find((x) => x.id === 'beta-helmet').obtain = Array.from({ length: 11 }, (_, i) => ({ kind: 'shop', loc: `Armor Shop ${i + 1} - Lorville`, price: 500 + i * 10 }));
    let loese;
    const s = await seite({ db, wege: new Promise((r) => { loese = r; }) });
    await s.klick(s.kachel('beta-helmet'));
    await s.klick(s.blatt().querySelector('[data-wegknopf="kaufen"]'));
    await s.klick(s.blatt().querySelector('[data-wegpanel="kaufen"] [data-alle-quellen]'));
    s.p.window.localStorage.clear();
    loese(JSON.stringify(makeWege(db)));
    await s.p.settle(300);
    const b = s.blatt();
    assert.strictEqual(b.querySelector('[data-wegknopf="kaufen"]').getAttribute('aria-expanded'), 'true');
    assert.strictEqual(b.querySelector('[data-wegpanel="kaufen"]').hidden, false);
    assert.strictEqual(b.querySelectorAll('[data-wegpanel="kaufen"] li[data-z]').length, 11);
    assert.strictEqual(b.querySelectorAll('[data-wegpanel="kaufen"] li[data-z][hidden]').length, 0);
    assert.ok(!b.querySelector('[data-wegpanel="kaufen"] [data-alle-quellen]'), 'sollte fehlen');
  });

  test('97. Ein gemerkter Weg, den erst die Wege-Datei bringt, steht nach dem Laden offen', async () => {
    // Review: beim ersten Blatt nach dem Laden der Seite fehlt Herstellen,
    // bis die Datei da ist; danach muss der gemerkte Weg offen stehen.
    const db = makeDb();
    let loese;
    const s = await seite({ db, wege: new Promise((r) => { loese = r; }) });
    s.p.window.localStorage.setItem('vb-wzb-weg', 'herstellen');
    await s.klick(s.kachel('alpha-rifle'));
    assert.ok(!s.blatt().querySelector('[data-wegpanel="herstellen"]'), 'sollte fehlen');
    loese(JSON.stringify(makeWege(db)));
    await s.p.settle(300);
    assert.strictEqual(s.blatt().querySelector('[data-wegknopf="herstellen"]').getAttribute('aria-expanded'), 'true');
    assert.strictEqual(s.blatt().querySelector('[data-wegpanel="herstellen"]').hidden, false);
  });

  test('98. Ein gemerkter Rezept-Abschnitt schliesst den gemerkten Weg nicht, wenn die Wege nachkommen', async () => {
    // Review Runde 4: das offene Rezept zog Herstellen auf, auch wenn es nur
    // aus dem Gedaechtnis offen stand, und schloss so den gemerkten Weg.
    const db = makeDb();
    let loese;
    const s = await seite({ db, wege: new Promise((r) => { loese = r; }) });
    s.p.window.localStorage.setItem('vb-wzb-weg', 'kaufen');
    s.p.window.localStorage.setItem('vb-wzb-ab', 'craft');
    await s.klick(s.kachel('alpha-rifle'));
    await s.p.settle(300);
    assert.strictEqual(s.blatt().querySelector('[data-wegknopf="kaufen"]').getAttribute('aria-expanded'), 'true');
    assert.ok(s.blatt().querySelector('#wzb-craft details[open]'), 'Rezept vor den Wegen offen aus dem Gedaechtnis');
    loese(JSON.stringify(makeWege(db)));
    await s.p.settle(300);
    const b = s.blatt();
    assert.ok(!b.querySelector('#wzb-craft'), 'Rezept steht jetzt unter Herstellen');
    assert.strictEqual(b.querySelector('[data-wegknopf="kaufen"]').getAttribute('aria-expanded'), 'true');
    assert.strictEqual(b.querySelector('[data-wegpanel="herstellen"]').hidden, true);
    assert.strictEqual(s.p.window.localStorage.getItem('vb-wzb-weg'), 'kaufen');

    // Ohne gemerkten Weg gilt dasselbe wie bei jedem weiteren Item (Review
    // Runde 7): der gemerkte Abschnitt allein oeffnet Herstellen nicht.
    let loese2;
    const t = await seite({ db: makeDb(), wege: new Promise((r) => { loese2 = r; }) });
    t.p.window.localStorage.setItem('vb-wzb-ab', 'craft');
    await t.klick(t.kachel('alpha-rifle'));
    await t.p.settle(300);
    assert.ok(t.blatt().querySelector('#wzb-craft details[open]'));
    loese2(JSON.stringify(makeWege(makeDb())));
    await t.p.settle(300);
    assert.strictEqual(t.blatt().querySelector('[data-wegpanel="herstellen"]').hidden, true);
    assert.ok(t.blatt().querySelector('[data-wegpanel="herstellen"] .wzb-craft'), 'Rezept steht im Herstellen-Weg');
    await t.klick(t.kachel('beta-helmet'));
    await t.klick(t.kachel('alpha-rifle'));
    assert.strictEqual(t.blatt().querySelector('[data-wegpanel="herstellen"]').hidden, true, 'beim zweiten Oeffnen anders als beim ersten');
  });

  test('99. Ein gewaehltes System bleibt nach dem Nachladen, auch ohne Speicher', async () => {
    // Review Runde 6: bestaetigte Fundorte tragen ihr System schon vor der
    // Wege-Datei; die Wahl darf das Neuzeichnen nicht zuruecksetzen.
    const db = makeDb();
    db.fundorte = {
      systeme: { Stanton: 'Stanton', Pyro: 'Pyro' },
      arten: { bunker: { en: 'Bunker', de: 'Bunker' }, kiste: { en: 'Crate', de: 'Kiste' } },
      profile: [[['bunker', { Stanton: ['Hurston'] }], ['kiste', { Pyro: ['Bloom'] }]]],
    };
    db.items.find((x) => x.id === 'gamma-jacket').fund = 0;
    let loese;
    const s = await seite({ db, wege: new Promise((r) => { loese = r; }) });
    await s.klick(s.kachel('gamma-jacket'));
    await s.klick(s.blatt().querySelector('[data-wegknopf="finden"]'));
    const leiste = s.blatt().querySelector('[data-wegpanel="finden"] [data-sysfilter]');
    assert.ok(leiste && !leiste.hidden, 'keine System-Knoepfe vor der Wege-Datei');
    await s.klick(leiste.querySelector('button[data-sys="pyro"]'));
    s.p.window.localStorage.clear();
    loese(JSON.stringify(makeWege(db)));
    await s.p.settle(300);
    const p = s.blatt().querySelector('[data-wegpanel="finden"]');
    assert.strictEqual(p.querySelector('button[data-sys="pyro"]').getAttribute('aria-pressed'), 'true');
    const sichtbar = [...p.querySelectorAll('.wzb-q li[data-z]')].filter((li) => !li.hidden).map((li) => li.textContent);
    assert.strictEqual(sichtbar.length, 1);
    assert.match(sichtbar[0], /Kiste/);
  });

  test('100. Nach einem gescheiterten Abruf der Wege wartet der Hinweis auf den neuen Versuch', async () => {
    // Review Runde 10: der Hinweis „Katalog-Eintrag … Weißt du, wie?“ steht
    // erst, wenn feststeht, dass auch die Datei keinen Weg kennt.
    const db = makeDb();
    db.items.find((x) => x.id === 'delta-relic').obtain = [];
    db.items.find((x) => x.id === 'gamma-jacket').obtain = [];
    const s = await seite({ db, wege: { status: 503, body: '' } });
    const n = () => s.geladen.filter((x) => x === '/de/items-wege.json').length;
    await s.klick(s.kachel('delta-relic'));
    await s.p.settle(300);
    assert.ok(s.blatt().querySelector('#wzb-wege [data-wege="0"]'), 'nach dem Scheitern fehlt der Hinweis');
    let loese;
    s.antworten.set('/de/items-wege.json', new Promise((r) => { loese = r; }));
    await s.klick(s.kachel('gamma-jacket'));
    assert.strictEqual(n(), 2, 'kein neuer Versuch beim naechsten Blatt');
    assert.ok(!s.blatt().querySelector('#wzb-wege [data-wege="0"]'), 'Hinweis steht, obwohl der neue Versuch noch laeuft');
    loese({ status: 503, body: '' });
    await s.p.settle(300);
    assert.ok(s.blatt().querySelector('#wzb-wege [data-wege="0"]'), 'nach dem zweiten Scheitern fehlt der Hinweis');
  });

  test('70. Ortsarten ohne bestaetigten Ort stehen in der Sprache der Seite', async () => {
    const neu = () => {
      const db = makeDb();
      db.items.find((x) => x.id === 'gamma-jacket').obtain = [{ kind: 'loot', loc: 'Crusader System Bunkers' }];
      return db;
    };
    const de = await seite({ db: neu() });
    await de.klick(de.kachel('gamma-jacket'));
    assert.match(de.blatt().querySelector('.wzb-q').textContent, /Bunker rund um Crusader/);
    const en = await seite({ db: neu(), sprache: 'en' });
    await en.klick(en.kachel('gamma-jacket'));
    assert.match(en.blatt().querySelector('.wzb-q').textContent, /Crusader System Bunkers/);
  });

  test('71. Der Ueberblick zeigt, was das Blatt beantwortet, keine zweite Gruppenliste', async () => {
    const s = await seite();
    const u = s.blatt().querySelector('.wzu');
    assert.ok(u, 'kein Ueberblick');
    assert.strictEqual(u.querySelectorAll('[data-gruppe]').length, 0, 'die Gruppen stehen schon links');
    assert.strictEqual(u.querySelectorAll('.wzu__was li').length, 5);
    assert.match(u.textContent, /Kaufen nach System/);
  });

  test('73. Ein Flugblatt zeigt die Flugwerte wie das Datenblatt', async () => {
    // CodeRabbit zu PR #487: statRows (src/lib/itemStats.ts) kennt sie seit
    // IA C8, die Werttabelle der Werkbank kannte sie nicht.
    const db = makeDb();
    db.items.find((x) => x.id === 'delta-relic').game = {
      stats: { scmSpeed: 203, maxSpeed: 1075, boostForward: 425, pitch: 32.5, yaw: 27.5, roll: 95 },
    };
    const s = await seite({ db });
    await s.klick(s.kachel('delta-relic'));
    const zeilen = [...s.blatt().querySelectorAll('.wzb-wert')].map((z) => `${z.children[0].textContent}=${z.children[1].textContent}`);
    assert.deepStrictEqual(zeilen, [
      'SCM-Geschwindigkeit=203 m/s', 'Höchstgeschwindigkeit=1.075 m/s', 'Boost vorwärts=425 m/s',
      'Nicken=32,5 °/s', 'Gieren=27,5 °/s', 'Rollen=95 °/s',
    ]);
  });
});

// Spielermarkt (Krisz 03.12.2026: „bei items die nicht in ingamestore zu
// kaufen sind, möchte ich gerne durchschnittspreis sehen von uex“). Die
// Zuordnung rechnet der Bau (scripts/lib/uex-markt.mjs, Tor verify:uex-markt);
// hier nur, was die Werkbank aus e.mk zeichnet.
describe('Spielermarkt (UEX)', () => {
  const mitMarkt = (db, id, mk) => {
    const wege = makeWege(db);
    wege.i[db.items.findIndex((x) => x.id === id)] = { ...(wege.i[db.items.findIndex((x) => x.id === id)] || {}), mk };
    return wege;
  };

  test('113. Item ohne Shop: Knopf mit dem Schnitt, im Teil die Stufen, Angebote, Stand und der Link zu UEX', async () => {
    const db = makeDb();
    const s = await seite({ db, wege: mitMarkt(db, 'delta-relic', [4937, [5, 3, 11250000], [0, 2, 63750]]) });
    await s.klick(s.kachel('delta-relic'));
    const b = s.blatt();
    const knopf = b.querySelector('button[data-wegknopf="spielermarkt"]');
    assert.ok(knopf, 'kein Spielermarkt-Weg');
    // Ueberschrift: Q0 (das Item ohne Qualitaetswert), auch wenn eine andere Stufe vorne steht.
    assert.strictEqual(knopf.querySelector('b').textContent, 'Spielermarkt');
    assert.strictEqual(knopf.querySelector('small').textContent, 'Ø 63.750 aUEC');
    const teil = b.querySelector('[data-wegpanel="spielermarkt"]');
    assert.ok(teil && teil.hidden, 'Teil fehlt oder steht schon offen');
    // Was der Schnitt ist: nur offene Angebote der letzten 30 Tage (Krisz 04.12.2026).
    assert.ok(teil.textContent.includes('offenen Verkaufsangebote von Spielern auf UEX aus den letzten 30 Tagen, kein Shop-Preis'), teil.textContent);
    const ul = teil.querySelector('ul.wzb-markt');
    assert.strictEqual(ul.getAttribute('data-markt'), '4937');
    const zeilen = [...ul.querySelectorAll('li')].map((li) => [li.getAttribute('data-markt-stufe'), li.getAttribute('data-markt-angebote'), li.textContent]);
    assert.deepStrictEqual(zeilen, [
      ['5', '3', 'Q800–899Ø 11.250.000 aUEC3 aktuelle Angebote'],
      ['0', '2', 'Q0Ø 63.750 aUEC2 aktuelle Angebote'],
    ]);
    assert.strictEqual(teil.querySelector('.wzb-note').textContent, `Stand ${s.p.window.__WZI.marktStand}.`);
    const a = teil.querySelector('a.wzb-neben');
    assert.strictEqual(a.getAttribute('href'), 'https://uexcorp.space/marketplace/home/?id_item=4937&mode=list');
    assert.strictEqual(a.getAttribute('target'), '_blank');
    assert.match(a.getAttribute('rel'), /noopener/);
    await s.klick(knopf);
    assert.strictEqual(teil.hidden, false);
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('114. Eine Stufe allein: Q0 ohne Namen, jede andere mit; ein Angebot in der Einzahl; englisch ebenso', async () => {
    const db0 = makeDb();
    const q0 = await seite({ db: db0, wege: mitMarkt(db0, 'delta-relic', [12, [0, 1, 3900]]) });
    await q0.klick(q0.kachel('delta-relic'));
    const li0 = q0.blatt().querySelector('[data-wegpanel="spielermarkt"] ul.wzb-markt li');
    assert.strictEqual(li0.querySelector('.wzb-markt__q'), null, 'eine einzige Q0 braucht keinen Namen');
    assert.strictEqual(li0.textContent, 'Ø 3.900 aUEC1 aktuelles Angebot');
    const db = makeDb();
    const de = await seite({ db, wege: mitMarkt(db, 'delta-relic', [12, [3, 1, 4200]]) });
    await de.klick(de.kachel('delta-relic'));
    const li = de.blatt().querySelector('[data-wegpanel="spielermarkt"] ul.wzb-markt li');
    // Eine einzige andere Stufe nennt ihren Namen, sonst laese sie sich als Preis des Items (cubic #530).
    assert.strictEqual(li.querySelector('.wzb-markt__q')?.textContent, 'Q600–699');
    assert.strictEqual(li.textContent, 'Q600–699Ø 4.200 aUEC1 aktuelles Angebot');
    // Ohne Q0 steht die einzige Stufe oben.
    assert.strictEqual(de.blatt().querySelector('button[data-wegknopf="spielermarkt"] small').textContent, 'Ø 4.200 aUEC');
    const en = await seite({ db: makeDb(), sprache: 'en', wege: mitMarkt(makeDb(), 'delta-relic', [12, [3, 1, 4200], [4, 7, 5100]]) });
    await en.klick(en.kachel('delta-relic'));
    const k = en.blatt().querySelector('button[data-wegknopf="spielermarkt"]');
    assert.strictEqual(k.querySelector('b').textContent, 'Player market');
    // Ohne Q0: die Stufe mit den meisten Angeboten.
    assert.strictEqual(k.querySelector('small').textContent, 'Ø 5,100 aUEC');
    const t = en.blatt().querySelector('[data-wegpanel="spielermarkt"]').textContent;
    assert.ok(t.includes('from the last 30 days, not a shop price') && t.includes('7 current offers') && t.includes('Q700–799'), t);
  });

  test('115. Nie neben einem Ladenpreis: mit Kaufzeile kein Spielermarkt, ohne mk auch nicht', async () => {
    const db = makeDb();
    // Die Daten setzen mk nur ohne Shop; stuende es doch da, zeichnet die Werkbank es nicht.
    const s = await seite({ db, wege: mitMarkt(db, 'beta-helmet', [99, [0, 4, 700]]) });
    await s.klick(s.kachel('beta-helmet'));
    assert.ok(s.blatt().querySelector('[data-weg="kaufen"]'));
    assert.strictEqual(s.blatt().querySelector('[data-weg="spielermarkt"]'), null);
    await s.klick(s.kachel('gamma-jacket'));
    assert.strictEqual(s.blatt().querySelector('[data-weg="spielermarkt"]'), null);
  });

  test('116. Nur der Spielermarkt: das Blatt zeigt ihn statt „kein Weg bekannt“', async () => {
    const db = makeDb();
    const s = await seite({ db, wege: mitMarkt(db, 'delta-relic', [4937, [0, 2, 63750]]) });
    await s.klick(s.kachel('delta-relic'));
    const wl = s.blatt().querySelector('#wzb-wege .wzb-wl');
    assert.ok(wl, 'keine Wege-Uebersicht');
    assert.strictEqual(wl.getAttribute('data-wege'), '1');
    assert.strictEqual(s.blatt().querySelector('#wzb-wege [data-wege="0"]'), null);
  });
});

// Krisz 03.12.2026 (Bild der Werkbank): „Tumbril Cyclone EMP Device“ stand
// mit „Keine Handelsdaten“ da, obwohl das Teil ab Werk im Cyclone AA sitzt.
// Der Katalog traegt dafuer `werk` (Schiffe) und bei alten Namen `werkAls`
// (scripts/lib/ab-werk.mjs); verify:ab-werk prueft Katalog, Seiten und
// /items-wege.json, hier die Karte, der Filter und das Blatt.
describe('Ab Werk statt „Keine Handelsdaten“', () => {
  function mitWerk() {
    const db = makeDb();
    db.items.push(
      { id: 'tromag-burst-generator', name: 'TroMag Burst Generator', category: 'Other', obtain: [], werk: ['Cyclone AA', 'Hawk', 'Sabre Raven'] },
      { id: 'tumbril-cyclone-emp-device', name: 'Tumbril Cyclone EMP Device', category: 'Other', obtain: [], werk: ['Cyclone AA'], werkAls: 'TroMag Burst Generator' },
    );
    return db;
  }

  test('101. Karte: „Ab Werk“ und das erste Schiff mit „+N“, kein „Keine Handelsdaten“', async () => {
    for (const sprache of ['de', 'en']) {
      const s = await seite({ db: mitWerk(), sprache });
      const k = s.kachel('tromag-burst-generator');
      assert.strictEqual(k.querySelector('.wz-k__preis').textContent, s.T.kindStock, sprache);
      const ort = k.querySelector('.wz-k__ort');
      assert.strictEqual(ort.getAttribute('data-ab-werk'), '3');
      assert.ok(ort.textContent.startsWith('Cyclone AA'), ort.textContent);
      assert.strictEqual(ort.querySelector('i').textContent, '+2');
      const alt = s.kachel('tumbril-cyclone-emp-device');
      assert.strictEqual(alt.querySelector('.wz-k__preis').textContent, s.T.kindStock, sprache);
      assert.strictEqual(alt.querySelector('.wz-k__ort').textContent, 'Cyclone AA');
      assert.ok(!alt.textContent.includes(s.T.noTradeData), alt.textContent);
      assert.deepStrictEqual(s.p.fehler, []);
    }
  });

  test('102. Fundart „Ab Werk“ findet genau diese, „Nur Katalog“ nicht mehr, auch per Adresse', async () => {
    const s = await seite({ db: mitWerk() });
    assert.strictEqual(s.filter('art', 'stock').querySelector('em').textContent, '2');
    await s.klick(s.filter('art', 'stock'));
    assert.deepStrictEqual(s.namen().sort(), ['TroMag Burst Generator', 'Tumbril Cyclone EMP Device']);
    await s.klick(s.filter('art', 'catalog'));
    assert.ok(!s.namen().some((n) => n.includes('TroMag') || n.includes('Cyclone')), s.namen().join(', '));
    const a = await seite({ db: mitWerk(), query: '?art=stock' });
    assert.deepStrictEqual(a.namen().sort(), ['TroMag Burst Generator', 'Tumbril Cyclone EMP Device']);
  });

  test('103. Alter Name: das Blatt nennt den heutigen Namen und oeffnet ihn', async () => {
    const db = mitWerk();
    const wege = makeWege(db);
    wege.i[db.items.findIndex((x) => x.id === 'tumbril-cyclone-emp-device')] = { s: [['Cyclone AA', 0]] };
    const s = await seite({ db, wege });
    await s.klick(s.kachel('tumbril-cyclone-emp-device'));
    const notiz = s.blatt().querySelector('[data-wegpanel="ab-werk"] [data-werk-als]');
    assert.ok(notiz, 'kein Hinweis auf den heutigen Namen');
    assert.strictEqual(notiz.textContent, s.T.stockAls.replace('{name}', 'TroMag Burst Generator'));
    await s.klick(notiz.querySelector('button[data-oeffne="tromag-burst-generator"]'));
    assert.match(s.blatt().textContent, /TroMag Burst Generator/);
    assert.ok(!s.blatt().querySelector('[data-werk-als]'), 'der heutige Name ist kein alter');
  });

  test('104. Kaufbar und ab Werk: unter „Ab Werk“ zeigt die Karte die Schiffe, sonst den Shop', async () => {
    const db = mitWerk();
    db.items.push({ id: 'internal-tank', name: 'Internal Tank', category: 'Other', obtain: [{ kind: 'shop', loc: 'Port Olisar - Shop', price: 500 }], werk: ['Aurora MR', 'Avenger Titan'] });
    const s = await seite({ db });
    const k = () => s.kachel('internal-tank');
    const shop = k().querySelector('.wz-k__ort');
    assert.ok(!shop.hasAttribute('data-ab-werk'), 'ohne Filter: der Shop');
    assert.strictEqual(shop.querySelector('span:not(.wi)').textContent, shop.getAttribute('title'));
    assert.match(shop.textContent, /Port Olisar/, 'ohne Filter: der Shop');
    const preis = k().querySelector('.wz-k__preis');
    assert.ok(!preis.classList.contains('is-still'), 'ohne Filter: der Preis');
    assert.match(preis.textContent, /\b500\b/, 'ohne Filter: der Preis');
    await s.klick(s.filter('art', 'stock'));
    assert.strictEqual(k().querySelector('.wz-k__preis').textContent, s.T.kindStock);
    const ort = k().querySelector('.wz-k__ort');
    assert.strictEqual(ort.getAttribute('data-ab-werk'), '2');
    assert.ok(ort.textContent.startsWith('Aurora MR'), ort.textContent);
    assert.deepStrictEqual(s.p.fehler, []);
  });
});

// Krisz 03.12.2026: „bei missiles sollte noch gut erkennbar sein ob die nach
// crosssection, electromagnatic emmission oder heat … gehen und filter option
// dazu“. Das Signal steht im Katalog als stats.tracking (aus dem Record,
// targetingParams.trackingSignalType); ungelenkte Raketen tragen keins.
describe('Verfolgungssignal (Raketen und Torpedos)', () => {
  function mitRaketen() {
    const db = makeDb();
    const rakete = (id, name, stats) => ({ id, name, category: 'Other', obtain: [], game: { gameType: 'Missile', size: 2, stats } });
    db.items.push(
      rakete('ir-missile', 'Ignis Missile', { tracking: 'Infrared', damage: { physical: 2000 }, health: 25 }),
      rakete('em-missile', 'Fulgur Missile', { tracking: 'Electromagnetic', damage: { physical: 2500 } }),
      rakete('cs-missile', 'Umbra Missile', { tracking: 'CrossSection', damage: { physical: 1800 } }),
      // Zwei Ausfuehrungen unter einem Namen (wie Argos IX-G), beide Querschnitt
      {
        id: 'cs-torpedo', name: 'Gravis Torpedo', category: 'Other', obtain: [],
        game: {
          gameType: 'Missile', sizes: [3, 9], variants: [
            { size: 3, grade: 'A', manufacturer: null, stats: { tracking: 'CrossSection', damage: { physical: 4500 } } },
            { size: 9, grade: 'A', manufacturer: null, stats: { tracking: 'CrossSection', damage: { physical: 560000 } } },
          ],
        },
      },
      rakete('dumb-rocket', 'Plumbum Rocket', { damage: { physical: 400 } }),
    );
    return db;
  }
  const chips = (s) => [...s.$('#wz-f-ziel').querySelectorAll('.wz-f')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());

  test('101. Ohne gelenkte Rakete in der Liste bleibt die Filtergruppe verborgen', async () => {
    const s = await seite();
    assert.ok(s.$('#wz-f-ziel'), 'Filtergruppe fehlt');
    assert.strictEqual(s.$('#wz-f-ziel').closest('.wz-fg').hidden, true);
  });

  test('102. Kachel: Signal mit Zeichen und Wort des Spiels, eins je Art, keins bei ungelenkten', async () => {
    const s = await seite({ db: mitRaketen() });
    const tag = s.kachel('ir-missile').querySelector('.wz-trk');
    assert.ok(tag, 'kein Signal auf der Kachel');
    assert.strictEqual(tag.getAttribute('data-trk'), 'Infrared');
    assert.ok(tag.querySelector('.wi--trk-ir'), 'kein Zeichen');
    assert.strictEqual(tag.textContent, 'Verfolgungssignal: Infrarot');
    assert.strictEqual(s.kachel('em-missile').querySelector('.wz-trk').textContent, 'Verfolgungssignal: Elektromagnetisch');
    assert.strictEqual(s.kachel('cs-torpedo').querySelectorAll('.wz-trk').length, 1, 'zwei Ausfuehrungen, ein Signal');
    assert.strictEqual(s.kachel('dumb-rocket').querySelector('.wz-trk'), null, 'ungelenkt: kein Signal');
    const en = await seite({ db: mitRaketen(), sprache: 'en' });
    assert.strictEqual(en.kachel('cs-missile').querySelector('.wz-trk').textContent, 'Tracking signal: Cross Section');
  });

  test('103. Filter: Chips mit Anzahl, ein Klick grenzt ein, Adresse und Chip oben, Chip nimmt ihn heraus', async () => {
    const s = await seite({ db: mitRaketen() });
    assert.strictEqual(s.$('#wz-f-ziel').closest('.wz-fg').hidden, false);
    assert.deepStrictEqual(chips(s), ['Alle', 'Infrarot 1', 'Elektromagnetisch 1', 'Radarquerschnitt 2']);
    await s.klick(s.filter('ziel', 'CrossSection'));
    assert.deepStrictEqual(s.namen().sort(), ['Gravis Torpedo', 'Umbra Missile']);
    assert.match(s.adressen.at(-1), /[?&]ziel=cs(&|$)/);
    assert.strictEqual(s.filter('ziel', 'CrossSection').getAttribute('aria-pressed'), 'true');
    const oben = s.$('#wz-aktiv [data-weg="ziel"]');
    assert.ok(oben, 'kein Chip oben');
    assert.match(oben.textContent, /Verfolgungssignal: Radarquerschnitt/);
    assert.strictEqual(s.$('#wz-filterknopf').getAttribute('data-n'), '1');
    await s.klick(oben);
    assert.strictEqual(s.kacheln().length, ALLE + 5);
    assert.doesNotMatch(s.adressen.at(-1), /ziel=/);
  });

  test('104. ?ziel=em beim Laden filtert, Unsinn wird ignoriert, Zuruecksetzen hebt auf', async () => {
    const s = await seite({ db: mitRaketen(), query: '?ziel=em' });
    assert.deepStrictEqual(s.namen(), ['Fulgur Missile']);
    await s.klick(s.$('#wz-f-reset'));
    assert.strictEqual(s.kacheln().length, ALLE + 5);
    const s2 = await seite({ db: mitRaketen(), query: '?ziel=<b>' });
    assert.strictEqual(s2.kacheln().length, ALLE + 5);
    // Geerbte Schluessel sind kein Signal (cubic zu PR #531)
    for (const q of ['?ziel=constructor', '?ziel=__proto__', '?ziel=toString']) {
      const s3 = await seite({ db: mitRaketen(), query: q });
      assert.strictEqual(s3.kacheln().length, ALLE + 5, q);
    }
  });

  test('105. Blatt: Kennwert und Technische Daten nennen das Signal zuerst; die Suche findet es', async () => {
    const s = await seite({ db: mitRaketen() });
    await s.klick(s.kachel('ir-missile'));
    const kenn = s.blatt().querySelector('.wzb-kenn > div');
    assert.strictEqual(kenn.querySelector('span').textContent, 'Verfolgungssignal');
    assert.strictEqual(kenn.querySelector('b').textContent, 'Infrarot');
    assert.ok(kenn.querySelector('.wi--trk-ir'));
    const erste = s.blatt().querySelector('.wzb-wert');
    assert.strictEqual(`${erste.children[0].textContent}=${erste.children[1].textContent}`, 'Verfolgungssignal=Infrarot');
    // Lange Woerter brechen im schmalen Kennwert an fester Stelle um
    await s.klick(s.kachel('cs-missile'));
    assert.strictEqual(s.blatt().querySelector('.wzb-kenn > div b').textContent, 'Radar\u00ADquerschnitt');
    await s.klick(s.kachel('em-missile'));
    assert.strictEqual(s.blatt().querySelector('.wzb-kenn > div b').textContent, 'Elektro\u00ADmagnetisch');
    const t = await seite({ db: mitRaketen() });
    await t.tippe('radarquerschnitt');
    assert.deepStrictEqual(t.namen().sort(), ['Gravis Torpedo', 'Umbra Missile']);
    // Beide Sprachen auf beiden Seiten, wie bei den Namen (cubic zu PR #531)
    const t2 = await seite({ db: mitRaketen() });
    await t2.tippe('cross section');
    assert.deepStrictEqual(t2.namen().sort(), ['Gravis Torpedo', 'Umbra Missile']);
    const t3 = await seite({ db: mitRaketen(), sprache: 'en' });
    await t3.tippe('infrarot');
    assert.deepStrictEqual(t3.namen(), ['Ignis Missile']);
  });
});

// Bergbau-Wirkung (Krisz 03.12.2026: „sollte noch eine filter option geben
// wofür die da sind … Rieger module ist für laser power, oder focus module für
// optimal charge window size … dann gibts noch module für extraction laser
// power“). Werte wie im Katalog (scripts/lib/bergbau-wirkung.mjs).
function bergbauDb() {
  const db = makeDb();
  const modul = (id, name, stats) => ({ id, name, category: 'Other', obtain: [{ kind: 'shop', loc: 'Live Fire Weapons - Area 18', price: 100 }], game: { gameType: 'MiningModifier', stats: { health: 200, ...stats } } });
  db.items.push(
    modul('rieger-module', 'Rieger Module', { bergbau: { laserPower: 15, chargeWindow: -10 } }),
    modul('focus-module', 'Focus Module', { bergbau: { laserPower: -15, chargeWindow: 30 } }),
    modul('vaux-module', 'Vaux Module', { bergbau: { extractionPower: 15, chargeRate: -20 } }),
    modul('surge-module', 'Surge Module', { bergbau: { laserPower: 50, resistance: -15.5, instability: 10 }, modDuration: 15, modUses: 7 }),
    modul('roc-module', 'ROC Module', { bergbauPlus: { chargeRate: 20 } }),
  );
  return db;
}

describe('Bergbau-Wirkung', () => {
  test('106. Ohne Bergbau-Items bleibt die Gruppe „Wirkung“ verborgen', async () => {
    const s = await seite();
    assert.ok(s.$('#wz-f-wk'), 'Gruppe Wirkung fehlt in der gebauten Seite');
    assert.strictEqual(s.$('#wz-f-wk').closest('.wz-fg').hidden, true);
    assert.strictEqual(s.$('#wz-f-wk').getAttribute('data-ev-filter'), 'merkmal');
  });

  test('107. Je Wirkung ein Chip mit Anzahl; wer mehrere Vorteile hat, zaehlt unter jedem', async () => {
    const s = await seite({ db: bergbauDb() });
    assert.strictEqual(s.$('#wz-f-wk').closest('.wz-fg').hidden, false);
    const chips = [...s.doc.querySelectorAll('#wz-f-wk .wz-f[data-wk]')].map((b) => `${b.getAttribute('data-wk')}=${(b.querySelector('em') || {}).textContent ?? ''}`);
    // Folge wie WIRKUNGEN; Nachteile (Focus: Laser −15) zaehlen nicht
    assert.deepStrictEqual(chips, ['alle=', 'laserPower=2', 'extractionPower=1', 'chargeWindow=1', 'chargeRate=1', 'resistance=1']);
    assert.strictEqual(s.filter('wk', 'laserPower').textContent.replace(/\d+$/, '').trim(), s.T.minFilter_laserPower);
  });

  test('108. „Stärkerer Bergbaulaser“: nur was ihn verbessert, das Stärkste zuerst, die Marke zeigt den Wert', async () => {
    const s = await seite({ db: bergbauDb() });
    await s.klick(s.filter('wk', 'laserPower'));
    assert.deepStrictEqual(s.namen(), ['Surge Module', 'Rieger Module']);
    assert.strictEqual(s.kachel('surge-module').querySelector('.wz-k__wert').textContent, '+50 %');
    assert.match(s.adressen.at(-1), /[?&]wirkung=laserPower\b/);
    // Der Chip oben nimmt den Filter wieder heraus
    const weg = s.doc.querySelector('#wz-aktiv [data-weg="wk"]');
    assert.ok(weg, 'kein Chip fuer die Wirkung');
    assert.strictEqual(weg.textContent, s.T.minFilter_laserPower);
    await s.klick(weg);
    assert.strictEqual(s.kacheln().length, ALLE + 5);
  });

  test('109. Abbaustrahl und Ladefenster: Vaux und Focus, wie Krisz sie nennt', async () => {
    const s = await seite({ db: bergbauDb() });
    await s.klick(s.filter('wk', 'extractionPower'));
    assert.deepStrictEqual(s.namen(), ['Vaux Module']);
    await s.klick(s.filter('wk', 'chargeWindow'));
    assert.deepStrictEqual(s.namen(), ['Focus Module']);
    // additiv (ROC, ohne Einheit) steht hinter den Prozentwerten, Nachteil (Vaux −20) gar nicht
    await s.klick(s.filter('wk', 'chargeRate'));
    assert.deepStrictEqual(s.namen(), ['ROC Module']);
    assert.strictEqual(s.kachel('roc-module').querySelector('.wz-k__wert').textContent, '+20');
  });

  test('110. ?wirkung= wird gelesen, Unsinn ignoriert; „Zurücksetzen“ nimmt sie heraus', async () => {
    const s = await seite({ db: bergbauDb(), query: '?wirkung=resistance' });
    assert.deepStrictEqual(s.namen(), ['Surge Module']);
    await s.klick(s.$('#wz-f-reset'));
    assert.strictEqual(s.kacheln().length, ALLE + 5);
    const u = await seite({ db: bergbauDb(), query: '?wirkung=quatsch' });
    assert.strictEqual(u.kacheln().length, ALLE + 5);
    assert.deepStrictEqual(u.p.fehler, []);
  });

  test('111. Karte: Vorteile vor Nachteilen, Farbe und Urteil als Text', async () => {
    const s = await seite({ db: bergbauDb() });
    const marken = [...s.kachel('surge-module').querySelectorAll('.wz-wirk')];
    assert.deepStrictEqual(marken.map((m) => m.className.replace('wz-tag wz-wirk ', '')), ['is-besser', 'is-besser', 'is-schlechter']);
    assert.deepStrictEqual(marken.map((m) => m.firstChild.textContent), [
      `${s.T.minKurz_laserPower} +50 %`, `${s.T.minKurz_resistance} −15,5 %`, `${s.T.minKurz_instability} +10 %`,
    ]);
    assert.strictEqual(marken[2].querySelector('.wz-sr').textContent, ` (${s.W.wirkSchlechter})`);
    const en = await seite({ db: bergbauDb(), sprache: 'en' });
    assert.strictEqual(en.kachel('surge-module').querySelector('.wz-wirk').firstChild.textContent, `${en.T.minKurz_laserPower} +50 %`);
  });

  test('112. Technische Daten: jede Wirkung mit Vorzeichen, Wirkdauer und Verwendungen, wie das Datenblatt', async () => {
    const s = await seite({ db: bergbauDb() });
    await s.klick(s.kachel('surge-module'));
    const zeilen = [...s.blatt().querySelectorAll('.wzb-wert')].map((z) => `${z.children[0].textContent}=${z.children[1].textContent}`);
    assert.deepStrictEqual(zeilen, [
      'Bergbaulaser-Leistung=+50 %', 'Widerstand=−15,5 %', 'Instabilität=+10 %', 'Wirkdauer=15 s', 'Verwendungen=7', 'Bauteil-HP=200',
    ]);
    await s.klick(s.kachel('roc-module'));
    const roc = [...s.blatt().querySelectorAll('.wzb-wert')].map((z) => `${z.children[0].textContent}=${z.children[1].textContent}`);
    assert.deepStrictEqual(roc, ['Optimale Aufladungsrate=+20', 'Bauteil-HP=200']);
  });
});
