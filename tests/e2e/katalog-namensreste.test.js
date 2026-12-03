// Namensreste im Item-Katalog (Krisz 03.12.2026: „seats sind gefühlt nur da
// um datenloch zu füllen“): Namen der Sprachdatei, hinter denen im Spiel kein
// Gegenstand steht, kommen nicht in den Katalog. Regeln:
// scripts/lib/katalog-namensreste.mjs.
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { NAMENSRESTE, namensrest, istNamensrest } from '../../scripts/lib/katalog-namensreste.mjs';

const db = JSON.parse(readFileSync('assets/universal-items.json', 'utf8'));

test('Sitz-Namen treffen die Regel, Moebel und Sessel nicht', () => {
  for (const n of ['Aegis Avenger Ejection Seat', 'RSI Aurora Mk I Pilot Seat Blue', 'Vanduul Blade Pilot Seat', 'Seat']) {
    assert.ok(namensrest(n), `${n} sollte ein Namensrest sein`);
  }
  for (const n of ["Coramor '55 Loveseat", "Salvaged Polaris Captain's Chair", 'Seat Cushion', '', null, undefined]) {
    assert.equal(namensrest(n), null, `${n} ist kein Namensrest`);
  }
});

test('ein Eintrag mit Daten bleibt, auch wenn sein Name passt', () => {
  const name = 'Aegis Avenger Ejection Seat';
  assert.equal(istNamensrest({ name, obtain: [] }), true);
  assert.equal(istNamensrest({ name, obtain: [], game: { type: 'Seat' } }), false);
  assert.equal(istNamensrest({ name, obtain: [{ kind: 'shop' }] }), false);
  assert.equal(istNamensrest({ name, obtain: [], guide: 'x' }), false);
  assert.equal(istNamensrest({ name, obtain: [], fund: 0 }), false);
  assert.equal(istNamensrest(null), false);
});

test('jede Regel nennt Art und Anlass', () => {
  assert.ok(NAMENSRESTE.length > 0);
  for (const r of NAMENSRESTE) {
    assert.ok(r.re instanceof RegExp);
    assert.ok(String(r.art).trim());
    assert.ok(String(r.anlass).trim().length >= 20);
  }
});

test('der Katalog fuehrt keinen Namensrest und zaehlt die ausgelassenen', () => {
  const reste = db.items.filter(istNamensrest).map((i) => i.name);
  assert.deepEqual(reste, []);
  assert.ok(db.counts.catalogNamensreste > 0);
  assert.equal(db.counts.items, db.items.length);
  assert.ok(!db.items.some((i) => i.category === 'Vehiclegear / Seats'), 'Kategorie Sitze ist leer und entfaellt');
});
