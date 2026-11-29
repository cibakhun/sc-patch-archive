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

// Ein klickbarer Name ohne Mining-Weg (data-mine), damit das Fenster die
// Item-Zeilen zeigt, und einer mit; beide aus der gebauten Seite.
function namen(lang) {
  const html = fs.readFileSync(path.join(DIST, SEITEN[lang]), 'utf8');
  const tags = [...html.matchAll(/<[a-z]+\b[^>]*\bdata-item="([^"]+)"[^>]*>/g)];
  const ohne = tags.find((m) => !/\bdata-mine=/.test(m[0]));
  const mit = tags.find((m) => /\bdata-mine=/.test(m[0]));
  assert.ok(ohne && mit, `${lang}: Wikelo-Seite ohne klickbare Namen`);
  // &amp; zuletzt, sonst wuerde aus &amp;quot; ein Anfuehrungszeichen.
  const ent = (x) => x.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  return { ohne: ent(ohne[1]), mit: ent(mit[1]) };
}

async function fenster(lang, item, opt = {}) {
  const ziel = namen(lang)[opt.mine ? 'mit' : 'ohne'];
  item.name = ziel;
  const antworten = new Map();
  antworten.set('/assets/universal-items.json', opt.antwort || JSON.stringify({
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
  const el = [...p.document.querySelectorAll('#wk-tc-grid [data-item]')].find((x) => x.getAttribute('data-item') === ziel);
  assert.ok(el, `${lang}: Name „${ziel}" nicht im Raster`);
  p.fire(el, 'click');
  await p.settle(500);
  const body = p.document.getElementById('wkb-modal-body');
  assert.ok(body, `${lang}: Fenster fehlt`);
  const klick = async () => { p.fire(el, 'click'); await p.settle(500); return body.textContent; };
  return { text: body.textContent, body, T: p.window.__WKB.t, fehler: p.fehler, antworten, klick };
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

  test('2. Kaufzeilen zuerst, Fundorte danach, dann Zeilen ohne Preis (wie lootZeilen)', async () => {
    const f = await fenster('de', {
      id: 'x', name: '', category: 'Armour', fund: 0,
      obtain: [{ kind: 'shop', loc: 'Haendler ohne Preis' }, { kind: 'shop', loc: 'Shop A', price: 900 }],
    });
    const zeilen = [...f.body.querySelectorAll('.wkb__row span')].map((x) => x.textContent.split(' · ')[0]);
    assert.deepStrictEqual(zeilen, ['Shop A', 'Bunker', 'Verteilzentren', 'Haendler ohne Preis'], f.text);
  });

  test('3. Loot laut Spiel ohne Fundort: der belegte Satz mit Seltenheit, wie auf dem Datenblatt', async () => {
    for (const [lang, selten] of [['de', 'Seltenheitsstufe „Selten“'], ['en', 'rarity tier “Rare”']]) {
      const f = await fenster(lang, { id: 'x', name: '', category: 'Armour', obtain: [], game: { lootable: true, rarity: 'Rare' } });
      assert.ok(f.body.querySelector('[data-unbekannt]'), `${lang}: ${f.text}`);
      assert.ok(f.text.includes(selten), `${lang}: ${f.text}`);
      assert.ok(!f.text.includes(f.T.catalogNote), `${lang}: ${f.text}`);
    }
    const ohne = await fenster('de', { id: 'x', name: '', category: 'Armour', obtain: [], game: { lootable: true } });
    assert.ok(ohne.text.includes(ohne.T.lootUnknown), ohne.text);
  });

  test('4. Ohne jede Angabe: der Hinweis, dass wir keinen Weg kennen, im Fenster des Items', async () => {
    const f = await fenster('en', { id: 'x', name: '', category: 'Armour', obtain: [] });
    assert.strictEqual(f.body.querySelector('.wkb__cat')?.textContent, 'Armour', `Fenster des Items fehlt: ${f.text}`);
    assert.ok(f.text.includes(f.T.catalogNote), f.text);
  });

  test('5. Abbaubares Material: der Mining-Hinweis, nicht der Loot-Satz', async () => {
    const f = await fenster('de', { id: 'x', name: '', category: 'Commodity', obtain: [], game: { lootable: true } }, { mine: true });
    assert.ok(f.text.includes(f.T.mineNote), f.text);
    assert.ok(!f.body.querySelector('[data-unbekannt]'), f.text);
  });

  test('6. Eine Loot-Zeile ohne Ortsart (alte Datei im Zwischenspeicher) erscheint nicht', async () => {
    const f = await fenster('de', { id: 'x', name: '', category: 'Armour', obtain: [{ kind: 'loot', loc: 'Hawthor Orbital Lasers (Santin System)' }], fund: 0 });
    assert.ok(!f.text.includes('Santin'), f.text);
    assert.ok(f.text.includes('Bunker'), f.text);
  });

  test('7. Laedt die Item-Datei nicht, sagt das Fenster das, und der naechste Klick versucht es neu', async () => {
    const f = await fenster('de', { id: 'x', name: '', category: 'Armour', obtain: [], fund: 0 }, { antwort: { status: 503, body: '' } });
    assert.ok(f.body.querySelector('[data-ladefehler]'), f.text);
    assert.ok(!f.text.includes(f.T.catalogNote), `„kein Shop, kein Fundort" nach einem Ladefehler: ${f.text}`);
    f.antworten.set('/assets/universal-items.json', JSON.stringify({
      items: [{ id: 'x', name: namen('de').ohne, category: 'Armour', obtain: [], fund: 0 }],
      fundorte: { systeme: {}, arten: { bunker: { en: 'Bunkers', de: 'Bunker' } }, profile: [[['bunker', {}]]] },
    }));
    const zweiter = await f.klick();
    assert.ok(zweiter.includes('Bunker'), `kein neuer Versuch: ${zweiter}`);
  });
});
