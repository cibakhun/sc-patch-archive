// Bezugsquellen-Fenster der Wikelo-Seite (assets/wikelo-bridge.js) gegen ein
// Fixture im echten Schema.
//
// Seit dem 29.11.2026 stehen Fundorte nicht mehr als Zeilen in
// assets/universal-items.json, sondern nur als Profil-Index `fund` (die
// eigene Loot-Recherche ist gestrichen, Krisz: „bei jedem item MUSS jede
// datenpunkt IMMER stimmen"). Das Fenster laedt die Datei selbst; ohne
// eigene Aufloesung von `fund` sagte es bei jedem Item, das nur als Beute
// zu haben ist, „keine Daten", neben einem Datenblatt mit 16 Ortsarten.
//
// Lauf: die GEBAUTE Seite dist/de/topics/wikelo-emporium.html (Markup,
// Texte) im Pruefstand, darin nur die Konfiguration und das KANONISCHE
// Skript assets/wikelo-bridge.js; die Item-Datei kommt aus dem Fixture.
import { test, describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { oeffneSeite } from '../../scripts/lib/pruefstand.mjs';

const DIST = path.resolve('dist');
const SKRIPT = '/assets/wikelo-bridge.js';
const QUELLE = fs.readFileSync(path.resolve('assets/wikelo-bridge.js'), 'utf8');
const SEITEN = { de: 'de/topics/wikelo-emporium.html', en: 'topics/wikelo-emporium.html' };

async function fenster(lang, item) {
  const antworten = new Map();
  antworten.set('/assets/universal-items.json', JSON.stringify({
    items: [item],
    fundorte: {
      systeme: { stanton: 'Stanton' },
      arten: { bunker: { en: 'Bunkers', de: 'Bunker' }, verteil: { en: 'Distribution centres', de: 'Verteilzentren' } },
      profile: [[['bunker', { stanton: ['Hurston'] }], ['verteil', { stanton: ['microTech'] }]]],
    },
  }));
  const p = await oeffneSeite({
    dist: DIST,
    esbuild,
    seite: SEITEN[lang],
    sprache: lang === 'de' ? 'de-DE' : 'en-US',
    antworten,
    skripte: (e) => e.name === SKRIPT || (e.code != null && e.code.includes('window.__WKB=')),
    umbau: (name, code) => (name === SKRIPT ? QUELLE : code),
  });
  await p.settle(300);
  // Ein Name ohne Mining-Weg, damit das Fenster die Item-Zeilen zeigt.
  const el = [...p.document.querySelectorAll('#wk-tc-grid [data-item]')].find((x) => !x.hasAttribute('data-mine'));
  assert.ok(el, `${lang}: kein klickbarer Item-Name auf der Wikelo-Seite`);
  item.name = el.getAttribute('data-item');
  antworten.set('/assets/universal-items.json', JSON.stringify({ ...JSON.parse(antworten.get('/assets/universal-items.json')), items: [item] }));
  p.fire(el, 'click');
  await p.settle(500);
  const body = p.document.getElementById('wkb-modal-body');
  assert.ok(body, `${lang}: Fenster fehlt`);
  return { text: body.textContent, T: p.window.__WKB.t, fehler: p.fehler };
}

describe('Wikelo: Bezugsquellen-Fenster', () => {
  test('1. Fundorte aus `fund` (auch Profil 0) erscheinen als Ortsarten, „laut Spiel möglich"', async () => {
    for (const [lang, arten, marke] of [['de', ['Bunker', 'Verteilzentren'], 'laut Spiel möglich'], ['en', ['Bunkers', 'Distribution centres'], 'possible per the game']]) {
      const f = await fenster(lang, { id: 'x', name: '', category: 'Armour', obtain: [], fund: 0 });
      for (const a of arten) assert.ok(f.text.includes(a), `${lang}: Ortsart „${a}" fehlt — ${f.text}`);
      assert.ok(f.text.includes(marke), `${lang}: Marke „${marke}" fehlt — ${f.text}`);
      assert.ok(!f.text.includes(f.T.catalogNote), `${lang}: „keine Daten" neben Fundorten — ${f.text}`);
      assert.ok(!/best(ä|ae)tigt|confirmed|verifi/i.test(f.text), `${lang}: alter Wortlaut — ${f.text}`);
    }
  });

  test('2. Kaufzeilen zuerst, Fundorte danach', async () => {
    const f = await fenster('de', { id: 'x', name: '', category: 'Armour', obtain: [{ kind: 'shop', loc: 'Shop A', price: 900 }], fund: 0 });
    assert.ok(f.text.indexOf('Shop A') >= 0 && f.text.indexOf('Shop A') < f.text.indexOf('Bunker'), f.text);
  });

  test('3. Loot laut Spiel ohne Fundort: der belegte Satz statt „keine Daten"', async () => {
    const f = await fenster('de', { id: 'x', name: '', category: 'Armour', obtain: [], game: { lootable: true } });
    assert.ok(f.text.includes(f.T.lootUnknown), f.text);
    assert.ok(!f.text.includes(f.T.catalogNote), f.text);
  });

  test('4. Ohne jede Angabe: der Hinweis, dass wir keinen Weg kennen', async () => {
    const f = await fenster('en', { id: 'x', name: '', category: 'Armour', obtain: [] });
    assert.ok(f.text.includes(f.T.catalogNote), f.text);
  });
});
