// Ausfuehrungen und ihre Gegenprobe muessen EINE Gleichheit haben.
//
// Die Trennung nach Werten (werteSchluessel, scripts/lib/item-ausfuehrung.mjs)
// und verify:item-spieldaten [6] (scripts/lib/item-feldpruefung.mjs) runden
// auf dieselben Stellen je Feld (WERTE_STELLEN). Sonst wuerden zwei Records,
// die sich erst hinter der angezeigten Stelle unterscheiden, zwei
// Ausfuehrungen mit gleichen Zahlen auf der Seite (cubic 4782179410 auf #518).
// Heute traegt kein Record solche Reste (Rohauszug 4.10.3, CL 13220821: der
// Datenlauf rundet beim Bauen, alle Kennungen blieben gleich); der Test haelt
// die Regel fest, bevor ein Patch sie bringt.
//
// Der Kopf „Manufacturer: …“ zaehlt nur, wenn er EINEN bekannten Hersteller
// nennt, wie Regel (1) in scripts/lib/hersteller-ordnung.mjs (cubic
// 4782179472 auf #518): „Lightning“ trifft zwei und nennt keinen.
//
// Vorgefuehrt rot (03.12.2026): mit der alten Rundung auf sechs Stellen reisst
// „Reste hinter der angezeigten Stelle“; mit dem alten Wortanfang ohne
// Eindeutigkeit reisst „mehrdeutiger Wortanfang“; ohne `ndr` in WERTE_OHNE
// reisst „Felder ausserhalb des Vergleichs“ (cubic 4782869956 auf #518).
import { test } from 'node:test';
import assert from 'node:assert';
import { werteSchluessel, WERTE_STELLEN, WERTE_OHNE } from '../../scripts/lib/item-ausfuehrung.mjs';
import { bekannterKopfHersteller } from '../../scripts/lib/item-feldpruefung.mjs';

test('Reste hinter der angezeigten Stelle trennen keine Ausfuehrung', () => {
  assert.strictEqual(
    werteSchluessel({ dps: 277.333333, damage: { energy: 416.004 }, range: 9097.3, spreadMin: 0.40049 }),
    werteSchluessel({ dps: 277.33, damage: { energy: 416 }, range: 9097, spreadMin: 0.4 }),
  );
});

test('ein Unterschied an der angezeigten Stelle trennt', () => {
  assert.notStrictEqual(werteSchluessel({ fireRate: 40 }), werteSchluessel({ fireRate: 70 }));
  assert.notStrictEqual(werteSchluessel({ dps: 277.33 }), werteSchluessel({ dps: 277.34 }));
  assert.notStrictEqual(werteSchluessel({ spreadMin: 0.401 }), werteSchluessel({ spreadMin: 0.402 }));
});

test('Felder ausserhalb des Vergleichs und Reihenfolge zaehlen nicht', () => {
  assert.deepStrictEqual([...WERTE_OHNE].sort(), ['effects', 'modes', 'ndr']);
  assert.strictEqual(werteSchluessel({ a: 1, b: 2, effects: ['x'], ndr: 12, modes: [1] }), werteSchluessel({ b: 2, a: 1 }));
  for (const k of WERTE_OHNE) assert.strictEqual(werteSchluessel({ a: 1, [k]: 5 }), werteSchluessel({ a: 1, [k]: 6 }), k);
});

test('die Stellen je Feld sind die der Gegenprobe', () => {
  assert.strictEqual(WERTE_STELLEN.range, 0);
  assert.strictEqual(WERTE_STELLEN.spreadMin, 3);
});

const BEKANNT = [
  ['Lightning Bolt Co.', 'LBCO'],
  ['Lightning Power Ltd.', 'LPLT'],
  ['Aegis Dynamics', 'AEGS'],
  ['Roberts Space Industries', 'RSI'],
];

test('Kopf ueber Name, Kuerzel oder eindeutigen Wortanfang', () => {
  assert.strictEqual(bekannterKopfHersteller('Aegis', BEKANNT), 'Aegis Dynamics');
  assert.strictEqual(bekannterKopfHersteller('RSI', BEKANNT), 'Roberts Space Industries');
  assert.strictEqual(bekannterKopfHersteller('lightning power ltd.', BEKANNT), 'Lightning Power Ltd.');
});

test('mehrdeutiger Wortanfang oder Freitext nennt keinen Hersteller', () => {
  assert.strictEqual(bekannterKopfHersteller('Lightning', BEKANNT), null);
  assert.strictEqual(bekannterKopfHersteller('Vanduul / Esperia', BEKANNT), null);
  assert.strictEqual(bekannterKopfHersteller('', BEKANNT), null);
});
