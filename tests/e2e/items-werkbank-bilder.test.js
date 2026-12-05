// Vorschaubilder auf den Karten der Items-Werkbank (/items.html, Krisz
// 03.12.2026: „ein kleines bildchen … ein 2d bild von dem 3d modell … rechts
// oben in die ecke, damit man die items gleich aus der liste erkennt“; live
// seit Krisz 05.12.2026: „die vorschaubilder sollen live gehen“).
//
// Lauf wie items-werkbank-3d.test.js: die GEBAUTE Seite im Pruefstand, darin
// das Konfigurations-Skript und assets/items-werkbank.js aus der Quelle;
// Katalog, Bildliste (/item-bilder.json) und Modell-Liste
// (/hangar-item3d.json) aus dem Fixture. Die Bilder selbst laedt der
// Pruefstand nicht; ein Ladefehler wird als error-Ereignis am Bild
// nachgestellt.
//
// Die Bildliste gibt es in beiden Bauten, die Modell-Liste und den Dialog
// „In 3D ansehen“ nur im Vorschau-Bau (src/lib/item3d.ts). Der Test stellt
// die Seiten-Einstellung je Fall selbst ein (opt.vorschau), gleich welcher
// Bau in dist/ liegt; was der Bau wirklich traegt, prueft verify:item3d.
import { test, describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { oeffneSeite } from '../../scripts/lib/pruefstand.mjs';

const DIST = path.resolve('dist');
const SKRIPT = '/assets/items-werkbank.js';
const QUELLE = fs.readFileSync(path.resolve('assets/items-werkbank.js'), 'utf8');
const BUENDEL = new Map();
const LISTE = '/hangar-item3d.json';
const BLISTE = '/item-bilder.json';
const ABLAGE = 'https://ablage.test/';
const seitePfad = (lang) => (lang === 'de' ? 'de/items.html' : 'items.html');

const BAUM = [
  { r: 'Armour', s: 'armour', n: 'Rüstung', c: 4, g: 'armor', f: '#4dabf7', b: [{ k: 'Armour / Combat / Heavy', s: 'armour-combat-heavy', n: 'Schwer', c: 4, g: 'armor' }] },
];
const RUESTUNG = 'Armour / Combat / Heavy';
// Wortschatz der Suche zum Fixture-Baum (wie items-werkbank.test.js); der
// gebaute kennt alle Kategorien des Katalogs.
const SUCHE_KAT = [{ k: RUESTUNG, w: ['schwer', 'heavy'], c: [RUESTUNG] }];
const SUCHE_GRP = [{ k: 'Armour', w: ['rüstung', 'ruestung', 'armour', 'armor'] }];
const ITEMS = [
  { id: 'corbel-helmet', name: 'Corbel Helmet', category: RUESTUNG, obtain: [] },
  { id: 'corbel-core', name: 'Corbel Core', category: RUESTUNG, obtain: [] },
  { id: 'corbel-legs', name: 'Corbel Legs', category: RUESTUNG, obtain: [] },
  { id: 'corbel-arms', name: 'Corbel Arms', category: RUESTUNG, obtain: [] },
];
// Modelle (nur Vorschau-Bau): alle ausser den Armen.
const MODELLE = {
  'corbel-helmet': ['m/corbel-helmet.0a1b2c3d.glb', 300],
  'corbel-core': ['m/corbel-core.11111111.glb', 300],
  'corbel-legs': ['m/corbel-beine.deadbeef.glb', 300],
};
// Bildliste wie src/lib/item3d.ts sie schreibt: je Item die Kennung, wenn
// der Stamm <id>.<kennung> heisst, sonst der ganze Stamm. Der Torso hat ein
// Modell, aber kein Bild; die Arme haben keins von beiden.
const BILDLISTE = { base: ABLAGE, ordner: 'b1/', bilder: { 'corbel-helmet': '0a1b2c3d', 'corbel-legs': 'corbel-beine.deadbeef' } };
const SOLL = {
  'corbel-helmet': `${ABLAGE}b1/corbel-helmet.0a1b2c3d.webp`,
  'corbel-legs': `${ABLAGE}b1/corbel-beine.deadbeef.webp`,
};

// Der Dialog „In 3D ansehen“ wie in items-werkbank-3d.test.js (dort prueft
// Test 1, dass die Kopie dem gebauten gleicht). Im Vorschau-Fall bringt der
// Test ihn mit, im Live-Fall nimmt er ihn heraus.
function dialogKopie() {
  return `<dialog class="i3d" data-i3d aria-label="In 3D ansehen" data-src="/assets/hangar-item3d.js?v=kopie" data-i3d-liste="${LISTE}?v=probe"` +
    ' data-open="In 3D ansehen" data-title="{name} in 3D" data-size="{mb} MB" data-loading="…" data-fail="…" data-no-gl="…">' +
    '<div class="i3d__box"><header class="i3d__kopf"><p class="i3d__titel" data-i3d-name></p><button type="button" class="i3d__zu" data-i3d-zu></button></header>' +
    '<div class="i3d__buehne" data-i3d-stage><p class="i3d__status" data-i3d-status role="status"></p></div>' +
    '<div class="i3d__wahl" data-i3d-wahl hidden></div>' +
    '<footer class="i3d__fuss"><span class="i3d__groesse" data-i3d-size></span><button type="button" data-i3d-reset hidden></button></footer></div></dialog>';
}

// Jeden Abruf der beiden Listen mitschreiben. Greift ein Ersetzen nicht
// mehr (Quelle umgebaut), reisst der Test, statt leer gruen zu laufen.
function mitAbrufen(code) {
  let out = code;
  for (const k of ['C.bilderListe', 'C.i3dListe']) {
    const vorher = out;
    out = out.replace(`fetch(${k})`, `(window.__abrufe.push(${k}), fetch(${k}))`);
    if (out === vorher) throw new Error(`items-werkbank.js: fetch(${k}) nicht gefunden`);
  }
  return out;
}

/**
 * Oeffnet die Werkbank mit dem Fixture.
 * opt.bilder: Inhalt der Bildliste (Standard BILDLISTE), opt.ohneBilder:
 * keine Seiten-Einstellung bilderListe, opt.bilderSpaeter: die Bildliste
 * antwortet erst, wenn der Test sie freigibt, opt.vorschau: wie der
 * Vorschau-Bau mit Modell-Liste und Dialog (sonst wie live: keins von
 * beiden), opt.item: dieses Item gleich geoeffnet (?item=).
 */
async function seite(opt = {}) {
  const lang = opt.sprache || 'de';
  const antworten = new Map();
  antworten.set('/assets/universal-items.json', JSON.stringify({ generatedAt: '2026-12-05', counts: { items: ITEMS.length }, items: ITEMS, sets: [] }));
  antworten.set('/assets/crafting-db.json', JSON.stringify({ blueprints: [] }));
  antworten.set(lang === 'de' ? '/de/items-wege.json' : '/items-wege.json', JSON.stringify({ sys: {}, i: ITEMS.map(() => null), sets: {} }));
  antworten.set(LISTE, JSON.stringify({ base: ABLAGE, items: MODELLE }));
  const bilder = JSON.stringify(opt.bilder ?? BILDLISTE);
  let freigeben = null;
  if (opt.bilderSpaeter) antworten.set(BLISTE, new Promise((r) => { freigeben = () => r(bilder); }));
  else antworten.set(BLISTE, bilder);
  const p = await oeffneSeite({
    dist: DIST,
    esbuild,
    buendel: BUENDEL,
    // Die Werkbank laedt den Suchkern mit import().
    importe: true,
    seite: seitePfad(lang),
    query: opt.item ? `?item=${encodeURIComponent(opt.item)}` : '',
    sprache: lang === 'de' ? 'de-DE' : 'en-US',
    antworten,
    skripte: (e) => e.name === SKRIPT || (e.code != null && e.code.includes('window.__WZI=')),
    umbau: (name, code) => {
      if (name === SKRIPT) return mitAbrufen(QUELLE);
      const ohneDialog = 'document.querySelectorAll(\'dialog[data-i3d]\').forEach(function (d) { d.remove(); });';
      const modelle = opt.vorschau
        ? `${ohneDialog} document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(dialogKopie())});
           window.__WZI.i3dListe = ${JSON.stringify(`${LISTE}?v=probe`)};`
        : `${ohneDialog} window.__WZI.i3dListe = null;`;
      return `${code}
        window.__WZI.baum = ${JSON.stringify(BAUM)};
        window.__WZI.suche.kat = ${JSON.stringify(SUCHE_KAT)}; window.__WZI.suche.grp = ${JSON.stringify(SUCHE_GRP)};
        window.__abrufe = [];
        window.__WZI.bilderListe = ${opt.ohneBilder ? 'null' : JSON.stringify(`${BLISTE}?v=probe`)};
        ${modelle}`;
    },
  });
  await p.settle(500);
  const doc = p.document;
  const karte = (id) => doc.querySelector(`#wz-gitter .wz-k[data-id="${id}"]`);
  const bild = (id) => karte(id)?.querySelector('img.wz-k__bild') ?? null;
  const alleBilder = () => doc.querySelectorAll('#wz-gitter img.wz-k__bild').length;
  // Neu zeichnen ueber die Suche (wie items-werkbank.test.js).
  const tippe = async (text) => {
    const q = doc.querySelector('#wz-q');
    q.value = text;
    p.fire(q, 'input');
    await p.settle(300);
  };
  return { p, doc, karte, bild, alleBilder, tippe, freigeben, abrufe: () => [...p.window.__abrufe] };
}

// Zusicherungen vergleichen nie Elemente selbst: eine rote haengte sonst
// das ganze Dokument an die Meldung, und der Bericht liefe aus dem Speicher.
describe('Werkbank: Vorschaubilder auf den Karten', () => {
  test('1. Live: Items mit Bild tragen es oben in der Karte, die anderen nicht; keine Modell-Liste', async () => {
    const s = await seite();
    for (const id of ['corbel-helmet', 'corbel-legs']) {
      const b = s.bild(id);
      assert.ok(b, `${id}: Karte ohne Bild`);
      assert.ok(s.karte(id).classList.contains('has-bild'), `${id}: Karte ohne has-bild`);
      assert.ok(s.karte(id).firstElementChild === b, `${id}: das Bild steht nicht als erstes in der Karte`);
      // Kennung (Stamm <id>.<kennung>) und ganzer Stamm (anders benannt).
      assert.strictEqual(b.getAttribute('src'), SOLL[id]);
      // Die Ablage gibt Dateien nur an VerseBase-Seiten heraus: ohne
      // crossorigin schickte der Browser keine Herkunft mit.
      assert.strictEqual(b.getAttribute('crossorigin'), 'anonymous');
      assert.strictEqual(b.getAttribute('loading'), 'lazy');
      assert.strictEqual(b.getAttribute('alt'), '', 'das Bild ist Schmuck, der Name steht daneben');
      assert.strictEqual(b.getAttribute('width'), '84');
      assert.strictEqual(b.getAttribute('height'), '84');
    }
    for (const id of ['corbel-core', 'corbel-arms']) {
      assert.ok(s.karte(id), `${id}: Karte fehlt`);
      assert.ok(!s.bild(id), `${id}: Karte mit Bild`);
      assert.ok(!s.karte(id).classList.contains('has-bild'));
      assert.ok(s.karte(id).querySelector('.wz-z'), `${id}: Kategorie-Zeichen fehlt`);
    }
    assert.ok(s.doc.getElementById('wz-gitter').classList.contains('mit-bildern'));
    assert.deepStrictEqual(s.abrufe(), [`${BLISTE}?v=probe`], 'live: nur die Bildliste');
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('2. Laedt ein Bild nicht, faellt die Karte still auf das Zeichen zurueck', async () => {
    const s = await seite();
    const b = s.bild('corbel-legs');
    assert.ok(b);
    s.p.fire(b, 'error');
    await s.p.settle(100);
    assert.ok(!s.bild('corbel-legs'), 'kaputtes Bild bleibt stehen');
    assert.ok(!s.karte('corbel-legs').classList.contains('has-bild'));
    assert.ok(s.bild('corbel-helmet'), 'die anderen Karten behalten ihr Bild');
    // Neu gezeichnet (Suche und zurueck): das kaputte Bild kommt nicht wieder.
    await s.tippe('Corbel');
    await s.tippe('');
    assert.ok(s.karte('corbel-legs'), 'Karte nach dem Neuzeichnen fehlt');
    assert.ok(!s.bild('corbel-legs'), 'kaputtes Bild nach dem Neuzeichnen wieder da');
    assert.ok(s.bild('corbel-helmet'));
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('3. Kommt die Bildliste nach dem Katalog, bekommen die gezeichneten Karten ihr Bild nachgereicht', async () => {
    const s = await seite({ bilderSpaeter: true });
    assert.ok(s.karte('corbel-legs'), 'Karten sind ohne Bildliste gezeichnet');
    assert.ok(!s.bild('corbel-legs'), 'corbel-legs: Karte mit Bild vor der Liste');
    s.freigeben();
    await s.p.settle(300);
    assert.ok(s.bild('corbel-legs'), 'Bild nicht nachgereicht');
    assert.ok(s.bild('corbel-helmet'));
    assert.ok(!s.bild('corbel-core'), 'corbel-core: Karte mit Bild');
    // Kein Bild doppelt, auch nicht nach einem neuen Zeichnen (Suche).
    assert.strictEqual(s.karte('corbel-legs').querySelectorAll('img.wz-k__bild').length, 1);
    await s.tippe('Corbel');
    assert.strictEqual(s.karte('corbel-legs').querySelectorAll('img.wz-k__bild').length, 1);
    assert.ok(!s.bild('corbel-core'), 'corbel-core: Karte mit Bild');
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('4. Eine leere Bildliste (noch keine gerendert) laesst jede Karte beim Zeichen', async () => {
    const s = await seite({ bilder: { base: ABLAGE, ordner: 'b1/', bilder: {} } });
    assert.strictEqual(s.alleBilder(), 0);
    assert.ok(!s.doc.getElementById('wz-gitter').classList.contains('mit-bildern'));
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('5. Ohne Bildliste in der Seite fragt die Werkbank nicht danach und zeigt keine Bilder', async () => {
    const s = await seite({ ohneBilder: true });
    assert.ok(s.karte('corbel-legs'));
    assert.strictEqual(s.alleBilder(), 0);
    assert.deepStrictEqual(s.abrufe(), []);
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('6. Vorschau: die Bildliste laedt mit dem Katalog, die Modell-Liste erst mit dem ersten geoeffneten Item', async () => {
    const s = await seite({ vorschau: true });
    assert.deepStrictEqual(s.abrufe(), [`${BLISTE}?v=probe`]);
    assert.ok(s.bild('corbel-helmet'), 'Vorschau ohne Bild');
    const o = await seite({ vorschau: true, item: 'corbel-helmet' });
    assert.deepStrictEqual(o.abrufe().sort(), [`${BLISTE}?v=probe`, `${LISTE}?v=probe`].sort());
    assert.ok(o.doc.querySelector('#wz-blatt-inh [data-i3d-zeige="corbel-helmet"]'), 'Vorschau: Knopf „In 3D ansehen“ fehlt');
    assert.deepStrictEqual(o.p.fehler, []);
  });

  test('7. Live mit geoeffnetem Item: Bild ja, Modell-Liste und Knopf „In 3D ansehen“ nein', async () => {
    const s = await seite({ item: 'corbel-helmet' });
    assert.ok(s.bild('corbel-helmet'));
    assert.deepStrictEqual(s.abrufe(), [`${BLISTE}?v=probe`]);
    assert.ok(!s.doc.querySelector('[data-i3d-zeige]'), 'live: Knopf „In 3D ansehen“');
    assert.ok(!s.doc.querySelector('dialog[data-i3d]'), 'live: 3D-Dialog');
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('8. Keine fremden Adressen: Ordner, Ablage und Werte muessen ihre Form haben', async () => {
    const ordner = await seite({ bilder: { ...BILDLISTE, ordner: '../x/' } });
    assert.strictEqual(ordner.alleBilder(), 0, 'Ordner ../x/');
    const ablage = await seite({ bilder: { ...BILDLISTE, base: 'javascript:alert(1)//' } });
    assert.strictEqual(ablage.alleBilder(), 0, 'Ablage ohne https');
    const werte = await seite({ bilder: { ...BILDLISTE, bilder: { 'corbel-helmet': '../../fremd', 'corbel-legs': 'deadbeef', 'Corbel Core': '11111111' } } });
    assert.ok(!werte.bild('corbel-helmet'), 'Wert mit ../ gibt ein Bild');
    assert.strictEqual(werte.bild('corbel-legs')?.getAttribute('src'), `${ABLAGE}b1/corbel-legs.deadbeef.webp`);
    assert.strictEqual(werte.alleBilder(), 1);
    assert.deepStrictEqual(werte.p.fehler, []);
  });
});
