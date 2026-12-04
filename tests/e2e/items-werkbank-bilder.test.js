// Vorschaubilder auf den Karten der Items-Werkbank (/items.html, Krisz
// 03.12.2026: „ein kleines bildchen … ein 2d bild von dem 3d modell … rechts
// oben in die ecke, damit man die items gleich aus der liste erkennt“).
//
// Lauf wie items-werkbank-3d.test.js: die GEBAUTE Seite im Pruefstand, darin
// das Konfigurations-Skript und assets/items-werkbank.js aus der Quelle;
// Katalog und Modell-Liste (/hangar-item3d.json, mit bilder) aus dem
// Fixture. Die Bilder selbst laedt der Pruefstand nicht; ein Ladefehler wird
// als error-Ereignis am Bild nachgestellt.
//
// Die Liste gibt es nur im Vorschau-Bau (src/lib/item3d.ts). Im Live-Bau
// setzt der Test die Seiten-Einstellung i3dListe selbst; dass der Live-Bau
// keine Liste und damit keine Bilder hat, prueft Test 5 und verify:item3d [1].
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
// Modelle: alle ausser den Armen. Der Torso hat ein Modell, aber kein Bild.
const MODELLE = {
  'corbel-helmet': ['m/corbel-helmet.0a1b2c3d.glb', 300],
  'corbel-core': ['m/corbel-core.11111111.glb', 300],
  'corbel-legs': ['m/corbel-legs.deadbeef.glb', 300],
};
const BILDER = { ordner: 'b1/', ohne: ['corbel-core'] };
const bildUrl = (stamm) => `${ABLAGE}b1/${stamm}.webp`;

// Der Dialog „In 3D ansehen“ wie in items-werkbank-3d.test.js (dort prueft
// Test 1, dass die Kopie dem gebauten gleicht): die Werkbank liest die Liste
// nur, wenn er in der Seite steht. Im Live-Bau fehlt er, dann bringt der
// Test ihn mit.
function dialogKopie() {
  return `<dialog class="i3d" data-i3d aria-label="In 3D ansehen" data-src="/assets/hangar-item3d.js?v=kopie" data-i3d-liste="${LISTE}?v=probe"` +
    ' data-open="In 3D ansehen" data-title="{name} in 3D" data-size="{mb} MB" data-loading="…" data-fail="…" data-no-gl="…">' +
    '<div class="i3d__box"><header class="i3d__kopf"><p class="i3d__titel" data-i3d-name></p><button type="button" class="i3d__zu" data-i3d-zu></button></header>' +
    '<div class="i3d__buehne" data-i3d-stage><p class="i3d__status" data-i3d-status role="status"></p></div>' +
    '<div class="i3d__wahl" data-i3d-wahl hidden></div>' +
    '<footer class="i3d__fuss"><span class="i3d__groesse" data-i3d-size></span><button type="button" data-i3d-reset hidden></button></footer></div></dialog>';
}

/**
 * Oeffnet die Werkbank mit dem Fixture.
 * opt.liste: Inhalt der Modell-Liste (Standard: mit Bildern), opt.ohneListe:
 * keine Seiten-Einstellung i3dListe (wie im Live-Bau), opt.listeSpaeter:
 * die Liste antwortet erst, wenn der Test sie freigibt.
 */
async function seite(opt = {}) {
  const lang = opt.sprache || 'de';
  const antworten = new Map();
  antworten.set('/assets/universal-items.json', JSON.stringify({ generatedAt: '2026-12-03', counts: { items: ITEMS.length }, items: ITEMS, sets: [] }));
  antworten.set('/assets/crafting-db.json', JSON.stringify({ blueprints: [] }));
  antworten.set(lang === 'de' ? '/de/items-wege.json' : '/items-wege.json', JSON.stringify({ sys: {}, i: ITEMS.map(() => null), sets: {} }));
  const liste = JSON.stringify(opt.liste ?? { base: ABLAGE, items: MODELLE, bilder: BILDER });
  let freigeben = null;
  if (opt.listeSpaeter) antworten.set(LISTE, new Promise((r) => { freigeben = () => r(liste); }));
  else antworten.set(LISTE, liste);
  const abrufe = [];
  const p = await oeffneSeite({
    dist: DIST,
    esbuild,
    buendel: BUENDEL,
    // Die Werkbank laedt den Suchkern mit import().
    importe: true,
    seite: seitePfad(lang),
    sprache: lang === 'de' ? 'de-DE' : 'en-US',
    antworten,
    skripte: (e) => e.name === SKRIPT || (e.code != null && e.code.includes('window.__WZI=')),
    umbau: (name, code) => {
      if (name === SKRIPT) {
        // Jeden Abruf der Liste mitschreiben (Test 5: der Live-Bau fragt nicht).
        return QUELLE.replace('fetch(C.i3dListe)', '(window.__abrufe.push(C.i3dListe), fetch(C.i3dListe))');
      }
      // Die Seiten-Einstellung: im Vorschau-Bau steht die Liste schon da,
      // im Live-Bau setzt der Test sie (ausser opt.ohneListe). Den Dialog
      // braucht die Werkbank fuer die Liste nicht, nur fuer „In 3D ansehen“.
      const dialog = `document.querySelectorAll('dialog[data-i3d]').forEach(function (d) { d.remove(); });
        document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(dialogKopie())});`;
      return `${code}
        window.__WZI.baum = ${JSON.stringify(BAUM)};
        window.__WZI.suche.kat = ${JSON.stringify(SUCHE_KAT)}; window.__WZI.suche.grp = ${JSON.stringify(SUCHE_GRP)};
        window.__abrufe = [];
        ${opt.ohneListe ? 'window.__WZI.i3dListe = null; document.querySelectorAll(\'dialog[data-i3d]\').forEach(function (d) { d.remove(); });' : `window.__WZI.i3dListe = ${JSON.stringify(`${LISTE}?v=probe`)}; ${dialog}`}`;
    },
  });
  await p.settle(500);
  const doc = p.document;
  const karte = (id) => doc.querySelector(`#wz-gitter .wz-k[data-id="${id}"]`);
  const bild = (id) => karte(id)?.querySelector('img.wz-k__bild') ?? null;
  // Neu zeichnen ueber die Suche (wie items-werkbank.test.js).
  const tippe = async (text) => {
    const q = doc.querySelector('#wz-q');
    q.value = text;
    p.fire(q, 'input');
    await p.settle(300);
  };
  return { p, doc, karte, bild, tippe, freigeben, abrufe: () => [...p.window.__abrufe] };
}

// Zusicherungen vergleichen nie Elemente selbst: eine rote haengte sonst
// das ganze Dokument an die Meldung, und der Bericht liefe aus dem Speicher.
describe('Werkbank: Vorschaubilder auf den Karten', () => {
  test('1. Items mit Modell und Bild tragen das Bild oben in der Karte, die anderen nicht', async () => {
    const s = await seite();
    for (const id of ['corbel-helmet', 'corbel-legs']) {
      const b = s.bild(id);
      assert.ok(b, `${id}: Karte ohne Bild`);
      assert.ok(s.karte(id).classList.contains('has-bild'), `${id}: Karte ohne has-bild`);
      assert.ok(s.karte(id).firstElementChild === b, `${id}: das Bild steht nicht als erstes in der Karte`);
      assert.strictEqual(b.getAttribute('src'), bildUrl(MODELLE[id][0].slice(2, -4)));
      // Die Ablage gibt Dateien nur an VerseBase-Seiten heraus: ohne
      // crossorigin schickte der Browser keine Herkunft mit.
      assert.strictEqual(b.getAttribute('crossorigin'), 'anonymous');
      assert.strictEqual(b.getAttribute('loading'), 'lazy');
      assert.strictEqual(b.getAttribute('alt'), '', 'das Bild ist Schmuck, der Name steht daneben');
      assert.strictEqual(b.getAttribute('width'), '84');
      assert.strictEqual(b.getAttribute('height'), '84');
    }
    // Torso: Modell, aber in bilder.ohne; Arme: kein Modell.
    for (const id of ['corbel-core', 'corbel-arms']) {
      assert.ok(s.karte(id), `${id}: Karte fehlt`);
      assert.ok(!s.bild(id), `${id}: Karte mit Bild`);
      assert.ok(!s.karte(id).classList.contains('has-bild'));
      assert.ok(s.karte(id).querySelector('.wz-z'), `${id}: Kategorie-Zeichen fehlt`);
    }
    assert.ok(s.doc.getElementById('wz-gitter').classList.contains('mit-bildern'));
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

  test('3. Kommt die Liste nach dem Katalog, bekommen die gezeichneten Karten ihr Bild nachgereicht', async () => {
    const s = await seite({ listeSpaeter: true });
    assert.ok(s.karte('corbel-legs'), 'Karten sind ohne Liste gezeichnet');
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

  test('4. Ohne bilder in der Liste (noch keine gerendert) bleibt jede Karte beim Zeichen', async () => {
    const s = await seite({ liste: { base: ABLAGE, items: MODELLE } });
    assert.strictEqual(s.doc.querySelectorAll('#wz-gitter img.wz-k__bild').length, 0);
    assert.ok(!s.doc.getElementById('wz-gitter').classList.contains('mit-bildern'));
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('5. Ohne Modell-Liste (Live-Bau) fragt die Werkbank nicht danach und zeigt keine Bilder', async () => {
    const s = await seite({ ohneListe: true });
    assert.ok(s.karte('corbel-legs'));
    assert.strictEqual(s.doc.querySelectorAll('#wz-gitter img.wz-k__bild').length, 0);
    assert.deepStrictEqual(s.abrufe(), []);
    assert.deepStrictEqual(s.p.fehler, []);
  });

  test('6. Die Liste laedt mit dem Katalog, nicht erst mit dem ersten geoeffneten Item', async () => {
    const s = await seite();
    assert.deepStrictEqual(s.abrufe(), [`${LISTE}?v=probe`]);
  });

  test('7. Ein Ordner, der kein Ordnername ist, gibt keine Bilder (keine fremde Adresse)', async () => {
    const s = await seite({ liste: { base: ABLAGE, items: MODELLE, bilder: { ordner: '../x/', ohne: [] } } });
    assert.strictEqual(s.doc.querySelectorAll('#wz-gitter img.wz-k__bild').length, 0);
  });
});
