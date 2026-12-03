// Regeln aus scripts/lib/loot-varianten.mjs an einem kleinen, ausgedachten
// Tag-Baum: welche Variante einer Loot-Belegung ein Spawnpunkt waehlen kann,
// wie negative Tags samt Unter-Tags ausschliessen und wie ein poolFilter den
// Pool eines Slots formt. Anlass (29.11.2026): Die V3-Belegungen sind Kataloge
// mit bis zu 125 Varianten; Schiffswaffen- und Raketen-Varianten waehlt kein
// Spawnpunkt, und doch standen ihre Items mit Fundort im Katalog.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mitVorfahren, passtTags, waehleVarianten, poolFilterAus, poolFilterLaesst, belegungFuer, belegungBasis, LESARTEN,
} from '../../scripts/lib/loot-varianten.mjs';

// Contents > {ShipWeapon, Weapons}; Size > {S5, Medium > MediumX}; Event > ASD > Part1
const ELTERN = new Map([
  ['ShipWeapon', 'Contents'], ['Weapons', 'Contents'],
  ['S5', 'Size'], ['Medium', 'Size'], ['MediumX', 'Medium'],
  ['ASD', 'Event'], ['Part1', 'ASD'],
]);
const traeger = (...tags) => ({ tags: new Set(tags), huelle: mitVorfahren(tags, ELTERN) });
// Ein Spawnpunkt hat dieselbe Form wie ein Traeger: Tags und ihre Huelle.
const punkt = (...tags) => traeger(...tags);
const wahl = (katalog, ...punkte) => waehleVarianten(katalog, punkte);
const KATALOG = [
  { name: 'Ship Weapon S5', tags: ['ShipWeapon', 'S5'] },
  { name: 'Weapons Medium', tags: ['Weapons', 'Medium'] },
];
const ref = (id) => ({ __ref: id });

test('Variante, deren Tags kein Spawnpunkt traegt, wird nie gewaehlt', () => {
  const { gewaehlt, ohneTreffer } = wahl(KATALOG, punkt('Weapons', 'Medium', 'Rare'), punkt('ShipWeapon'), punkt('S5'));
  assert.deepEqual([...gewaehlt], [1]);
  assert.equal(ohneTreffer, 2);
});

test('Spawnpunkte ganz ohne die Varianten-Tags waehlen nichts', () => {
  const { gewaehlt, ohneTreffer } = wahl(KATALOG, punkt('Generic', 'Small'), punkt());
  assert.deepEqual([...gewaehlt], []);
  assert.equal(ohneTreffer, 2);
});

test('Teilmenge der Punkt-Tags waehlt die Variante; passt sie nur samt Unter-Tags, zaehlt der Punkt nicht', () => {
  assert.deepEqual([...wahl(KATALOG, punkt('ShipWeapon', 'S5', 'Rare')).gewaehlt], [0]);
  // Ein Punkt mit Unter-Tag von Contents traegt Contents nur unter der Lesart
  // mit Unter-Tags: uneinig, also weder die Variante noch die Grundbelegung.
  const r = wahl([{ tags: ['Contents'] }], punkt('Weapons'));
  assert.deepEqual([...r.gewaehlt], []);
  assert.deepEqual([r.ohneTreffer, r.uneinig], [0, 1]);
  assert.deepEqual(r.uneinigNach, { unterTags: 1, wahl: 0, leer: 0 });
});

test('mehrere passen: nur wenn spezifischste und erste der Liste dieselbe sind', () => {
  // Allgemeine Variante vorn: die erste ist {Weapons}, die spezifischste {Weapons, Medium}.
  const allgemeinVorn = [{ tags: ['Weapons'] }, { tags: ['Weapons', 'Medium'] }, { tags: ['Weapons', 'Rare'] }];
  const r = wahl(allgemeinVorn, punkt('Weapons', 'Medium'));
  assert.deepEqual([...r.gewaehlt], []);
  assert.deepEqual(r.uneinigNach, { unterTags: 0, wahl: 1, leer: 0 });
  assert.deepEqual([...wahl(allgemeinVorn, punkt('Weapons', 'Small')).gewaehlt], [0]);
  // Spezifische vorn: beide Lesarten waehlen sie.
  const spezifischVorn = [{ tags: ['Weapons', 'Medium'] }, { tags: ['Weapons'] }];
  assert.deepEqual([...wahl(spezifischVorn, punkt('Weapons', 'Medium')).gewaehlt], [0]);
});

test('Gleichstand zweier spezifischster: der Punkt zaehlt nicht', () => {
  const katalog = [{ tags: ['Weapons', 'Medium'] }, { tags: ['Weapons', 'Rare'] }];
  const r = wahl(katalog, punkt('Weapons', 'Medium', 'Rare'));
  assert.deepEqual([...r.gewaehlt], []);
  assert.deepEqual([r.uneinig, r.gleichstand], [1, 1]);
});

test('Unter-Tags am Punkt machen eine andere Variante zur spezifischsten: der Punkt zaehlt nicht', () => {
  // exakt passt nur {Weapons}; mit Unter-Tags traegt MediumX auch Medium.
  const katalog = [{ tags: ['Weapons', 'Medium'] }, { tags: ['Weapons'] }];
  const r = wahl(katalog, punkt('Weapons', 'MediumX'));
  assert.deepEqual([...r.gewaehlt], []);
  assert.deepEqual(r.uneinigNach, { unterTags: 1, wahl: 0, leer: 0 });
});

test('Variante ohne Tags: zaehlt nur, wo sie nicht den Ausschlag gibt', () => {
  assert.deepEqual([...wahl([{ tags: [] }], punkt('Weapons')).gewaehlt], []);
  const katalog = [{ tags: ['Weapons'] }, { tags: [] }];
  assert.deepEqual([...wahl(katalog, punkt('Weapons')).gewaehlt], [0]);
  const r = wahl(katalog, punkt('Rare'));
  assert.deepEqual([...r.gewaehlt], []);
  assert.deepEqual([r.ohneTreffer, r.uneinig], [0, 1]);
  assert.deepEqual(r.uneinigNach, { unterTags: 0, wahl: 0, leer: 1 });
});

test('Variante mit unlesbarer Tag-Kennung (unklar): zaehlt nur, wo sie nicht den Ausschlag gibt', () => {
  // {Weapons, ?}: unter „passt, soweit lesbar" spezifischer als {Weapons}, unter „nie" raus.
  const katalog = [{ tags: ['Weapons'], unklar: true, laenge: 2 }, { tags: ['Weapons'] }];
  const r = wahl(katalog, punkt('Weapons'));
  assert.deepEqual([...r.gewaehlt], []);
  assert.deepEqual(r.uneinigNach, { unterTags: 0, wahl: 0, leer: 1 });
  // Die unlesbare Kennung zaehlt zur Spezifitaet: gleich spezifisch wie {Weapons, Medium}.
  const gleich = wahl([{ tags: ['Weapons', 'Medium'] }, { tags: ['Weapons'], unklar: true, laenge: 2 }], punkt('Weapons', 'Medium'));
  assert.deepEqual([gleich.gewaehlt.size, gleich.gleichstand], [0, 1]);
  assert.equal(wahl(katalog, punkt('Rare')).ohneTreffer, 1);
});

test('unlesbarer Spawnpunkt zaehlt weder fuer eine Variante noch fuer die Grundbelegung', () => {
  const r = wahl(KATALOG, null, punkt('Generic'));
  assert.deepEqual([r.unlesbar, r.ohneTreffer, r.gewaehlt.size], [1, 1, 0]);
  assert.equal(LESARTEN.length, 8);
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
