// Regeln aus scripts/lib/loot-varianten.mjs an einem kleinen, ausgedachten
// Tag-Baum: welche Variante einer Loot-Belegung ein Spawnpunkt waehlen kann,
// wie negative Tags samt Unter-Tags ausschliessen und wie ein poolFilter den
// Pool eines Slots formt. Anlass (29.11.2026): Die V3-Belegungen sind Kataloge
// mit bis zu 125 Varianten; Schiffswaffen- und Raketen-Varianten waehlt kein
// Spawnpunkt, und doch standen ihre Items mit Fundort im Katalog.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mitVorfahren, passtTags, waehleVarianten, poolFilterAus, poolFilterLaesst, belegungFuer, belegungBasis,
} from '../../scripts/lib/loot-varianten.mjs';

// Contents > {ShipWeapon, Weapons}; Size > {S5, Medium}; Event > ASD > Part1
const ELTERN = new Map([
  ['ShipWeapon', 'Contents'], ['Weapons', 'Contents'],
  ['S5', 'Size'], ['Medium', 'Size'],
  ['ASD', 'Event'], ['Part1', 'ASD'],
]);
const traeger = (...tags) => ({ tags: new Set(tags), huelle: mitVorfahren(tags, ELTERN) });
const KATALOG = [
  { name: 'Ship Weapon S5', tags: ['ShipWeapon', 'S5'] },
  { name: 'Weapons Medium', tags: ['Weapons', 'Medium'] },
];
const ref = (id) => ({ __ref: id });

test('Variante, deren Tags kein Spawnpunkt traegt, wird nie gewaehlt', () => {
  const punkte = [new Set(['Weapons', 'Medium', 'Rare']), new Set(['ShipWeapon']), new Set(['S5'])];
  const { gewaehlt, ohneTreffer } = waehleVarianten(KATALOG, punkte);
  assert.deepEqual([...gewaehlt], [1]);
  assert.equal(ohneTreffer, 2);
});

test('Spawnpunkte ganz ohne die Varianten-Tags waehlen nichts', () => {
  const { gewaehlt, ohneTreffer } = waehleVarianten(KATALOG, [new Set(['Generic', 'Small']), new Set()]);
  assert.deepEqual([...gewaehlt], []);
  assert.equal(ohneTreffer, 2);
});

test('Teilmenge der Punkt-Tags waehlt die Variante, Unter-Tags am Punkt nicht', () => {
  assert.deepEqual([...waehleVarianten(KATALOG, [new Set(['ShipWeapon', 'S5', 'Rare'])]).gewaehlt], [0]);
  // positiv exakt: ein Punkt mit Unter-Tag von Contents traegt Contents nicht
  assert.deepEqual([...waehleVarianten([{ tags: ['Contents'] }], [new Set(['Weapons'])]).gewaehlt], []);
});

test('passen mehrere Varianten, zaehlt nur die spezifischste; Gleichstand zaehlt beide', () => {
  const katalog = [{ tags: ['Weapons'] }, { tags: ['Weapons', 'Medium'] }, { tags: ['Weapons', 'Rare'] }];
  const eine = waehleVarianten(katalog, [new Set(['Weapons', 'Medium'])]);
  assert.deepEqual([...eine.gewaehlt], [1]);
  assert.equal(eine.gleichstand, 0);
  const zwei = waehleVarianten(katalog, [new Set(['Weapons', 'Medium', 'Rare'])]);
  assert.deepEqual([...zwei.gewaehlt], [1, 2]);
  assert.equal(zwei.gleichstand, 1);
  assert.deepEqual([...waehleVarianten(katalog, [new Set(['Weapons', 'Small'])]).gewaehlt], [0]);
});

test('Himmelskoerper folgen der Variante: ein Teil der Koerper bekommt einen eigenen Schluessel', () => {
  const alle = ['pyro/pyro1', 'stanton/stanton1', 'stanton/stanton2'];
  assert.equal(belegungFuer('V3SlotPreset_X', alle, ['stanton/stanton2', 'stanton/stanton1', 'pyro/pyro1']), 'V3SlotPreset_X');
  const teil = belegungFuer('V3SlotPreset_X', alle, ['pyro/pyro1']);
  assert.match(teil, /^V3SlotPreset_X#[0-9a-f]{8}$/);
  assert.equal(belegungFuer('V3SlotPreset_X', alle, ['pyro/pyro1', 'pyro/pyro1']), teil);
  assert.notEqual(belegungFuer('V3SlotPreset_X', alle, ['stanton/stanton1']), teil);
  assert.equal(belegungBasis(teil), 'V3SlotPreset_X');
  assert.equal(belegungBasis('V3SlotPreset_X'), 'V3SlotPreset_X');
});

test('negativer Eltern-Tag schliesst den Unter-Tag aus, positiver bleibt exakt', () => {
  assert.equal(passtTags(traeger('Part1', 'Weapons'), [], ['Event']), false);
  assert.equal(passtTags(traeger('Part1', 'Weapons'), [], ['Event'], { negativExakt: true }), true);
  assert.equal(passtTags(traeger('Weapons'), [], ['Event']), true);
  assert.equal(passtTags(traeger('Part1'), ['ASD'], []), false);
  assert.equal(passtTags(traeger('ASD'), ['ASD'], ['Part1']), true);
});

test('poolFilter: Cumulative nimmt Event-Items heraus, Additive nimmt ein Event wieder auf', () => {
  const records = {
    NoEvents: { filter: { __type: 'PoolFilter_Tags', tagFilter: { positiveTags: [], negativeTags: [ref('Event')] } } },
  };
  const filter = poolFilterAus({
    __type: 'PoolFilter_Sequence',
    filters: [
      { name: 'No special events', mode: 'Cumulative', filter: { __type: 'PoolFilter_RecordRef', filterRecord: ref('NoEvents') } },
      { name: 'Event', mode: 'Additive', filter: { __type: 'PoolFilter_Tags', tagFilter: { positiveTags: [ref('ASD')], negativeTags: [ref('Part1')] } } },
    ],
  }, (id) => records[id]);
  assert.deepEqual(filter, {
    folge: [
      { modus: 'Cumulative', filter: { positiv: [], negativ: ['Event'] } },
      { modus: 'Additive', filter: { positiv: ['ASD'], negativ: ['Part1'] } },
    ],
  });
  assert.equal(poolFilterLaesst(filter, traeger('Weapons')), true);
  assert.equal(poolFilterLaesst(filter, traeger('ASD')), true);
  assert.equal(poolFilterLaesst(filter, traeger('Part1')), false);
  assert.equal(poolFilterLaesst(null, traeger('Part1')), true);
  // So steht er am Slot: lootConstraints.poolFilter verweist direkt auf den Record.
  assert.deepEqual(poolFilterAus(ref('NoEvents'), (id) => records[id]), { positiv: [], negativ: ['Event'] });
});

test('poolFilter: unbekannte Form, unbekannter Modus und toter Verweis werfen', () => {
  assert.throws(() => poolFilterAus({ __type: 'PoolFilter_EntityClasses' }, () => null), /PoolFilter_EntityClasses/);
  assert.throws(() => poolFilterAus({ __type: 'PoolFilter_Sequence', filters: [{ name: 'x', mode: 'Exklusiv', filter: null }] }, () => null), /Exklusiv/);
  assert.throws(() => poolFilterAus({ __type: 'PoolFilter_RecordRef', filterRecord: ref('fehlt') }, () => null), /fehlt/);
});
