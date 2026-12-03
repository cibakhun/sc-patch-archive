// Feuerart verschachtelter Waffen: die Regel des Datenlaufs
// (scripts/lib/waffen-feuer.mjs) und ihre unabhaengige Gegenprobe
// (scripts/lib/item-feldpruefung.mjs) muessen dieselben Faelle offen lassen.
//
// Heute traegt kein Item eine Ladung ueber Laeufen oder eine Folge mit
// Laeufen (Rohauszug 4.10.3, CL 13220821: Folge 163, Ladung 46, Bedingung
// ueber Folge 8, Parallel 5, alle mit einfachen Schuessen darin). Die
// Gegenprobe gegen das Spiel deckt diese Faelle also nicht ab; dieser Test
// haelt sie fest, bevor ein Patch sie bringt.
//
// Vorgefuehrt rot (03.12.2026), je eine Regel herausgenommen:
//   - ohne `uneinheitlich` unter FireCharged in kadenz(): „Ladung ueber
//     ungleichen Laeufen" reisst (Gegenprobe: uneinheitlich muss durch die
//     Ladung gehen);
//   - ohne die Laeufe unter FireCharged in kadenz(): die Gegenprobe erwartete
//     bei gleichen Laeufen unter der Ladung den Schaden EINES Laufs (10 statt
//     20), der Datenlauf zeigt die Summe — zwei Tests reissen;
//   - ohne `laeufe !== 1` in der Folge von feuerart(): „Folge mit einem
//     Eintrag aus mehreren Laeufen" reisst (Datenlauf: Parallel).
// Ueber alle 694 Waffen des Rohauszugs geben feuerart() und kadenz() vor und
// nach diesen Regeln dasselbe; die Gegenprobe meldet dort Zahl fuer Zahl gleich.
import { test } from 'node:test';
import assert from 'node:assert';
import { kadenz, pruefeFelder } from '../../scripts/lib/item-feldpruefung.mjs';
import { feuerart, dpsAus, schadenJeSchuss } from '../../scripts/lib/waffen-feuer.mjs';

const lauf = (kugeln) => ({ __type: 'SWeaponActionFireSingleParams', fireRate: 300, launchParams: { __type: 'SProjectileLauncher', pelletCount: kugeln, damageMultiplier: 1 } });
const parallel = (...a) => ({ __type: 'SWeaponActionParallelParams', weaponActions: a });
const geladen = (a) => ({ __type: 'SWeaponActionFireChargedParams', chargeTime: 1.5, maxChargeModifier: { damageMultiplier: 3 }, weaponAction: a });
const bedingt = (a) => ({ __type: 'SWeaponActionDynamicConditionParams', defaultWeaponAction: a });
const folge = (...a) => ({ __type: 'SWeaponActionSequenceParams', mode: 'Looping', sequenceEntries: a.map((x) => ({ weaponAction: x, delay: 300, unit: 'RPM' })) });

// Ein Record mit dieser Feuerart und 10 physischem Schaden je Geschoss
const roh = (aktion) => ({
  items: {
    G1: {
      nameEn: 'Probe',
      komponenten: [
        { __type: 'SAttachableComponentParams', AttachDef: { Type: 'WeaponGun', Size: 1 } },
        { __type: 'SCItemWeaponComponentParams', fireActions: [aktion] },
        { __type: 'SAmmoContainerComponentParams', ammoParamsRecord: { __ref: 'A1' }, maxAmmoCount: 30 },
      ],
    },
  },
  neben: { A1: { wert: { projectileParams: { __type: 'BulletProjectileParams', damage: { DamagePhysical: 10 } } } } },
});
const werte = (aktion, stats) => {
  const r = pruefeFelder({ items: [{ name: 'Probe', game: { guid: 'G1', gameType: 'WeaponGun', stats: { magazine: 30, ...stats } } }] }, roh(aktion));
  assert.strictEqual(r.records, 1, 'der Probe-Record muss gelesen werden');
  return Object.fromEntries(Object.entries(r.felder).filter(([k]) => k.startsWith('wert:')));
};
const sauber = (felder) => Object.entries(felder).filter(([, f]) => f.abweichend.length || f.unbelegt.length || f.luecke.length).map(([k]) => k);

test('Ladung ueber ungleichen Laeufen (1 + 8 Kugeln): Schaden offen, in Regel und Gegenprobe', () => {
  const a = geladen(parallel(lauf(1), lauf(8)));
  const k = kadenz(a);
  const f = feuerart(a);
  assert.strictEqual(k.art, 'geladen');
  assert.strictEqual(k.uneinheitlich, true, 'Gegenprobe: uneinheitlich muss durch die Ladung gehen');
  assert.strictEqual(f.art, 'geladen');
  assert.strictEqual(f.uneinheitlich, true, 'Datenlauf: uneinheitlich muss durch die Ladung gehen');
  assert.strictEqual(dpsAus({ physical: 10 }, f), null);
  // Zeigt der Katalog trotzdem einen Schaden, ist er unbelegt
  const mit = werte(a, { damage: { physical: 90 } });
  assert.strictEqual(mit['wert:damage']?.unbelegt.length, 1, 'ein gezeigter Schaden ohne Beleg muss auffallen');
  // Ohne Schaden im Katalog erwartet die Gegenprobe auch keinen
  const ohne = werte(a, {});
  assert.strictEqual(ohne['wert:damage'], undefined);
  assert.strictEqual(ohne['wert:damageCharged'], undefined);
  assert.deepStrictEqual(sauber(ohne), []);
});

test('Ladung ueber gleichen Laeufen: Schaden je Abzug ist die Summe, in Regel und Gegenprobe', () => {
  const a = geladen(parallel(lauf(1), lauf(1)));
  const k = kadenz(a);
  const f = feuerart(a);
  assert.strictEqual(k.uneinheitlich, undefined);
  assert.strictEqual(k.laeufe, 2);
  assert.strictEqual(f.uneinheitlich, undefined);
  assert.strictEqual(f.laeufe, 2);
  assert.deepStrictEqual(schadenJeSchuss({ physical: 10 }, f), { physical: 20 });
  const w = werte(a, { damage: { physical: 20 }, damageCharged: { physical: 60 }, chargeTime: 1.5, pellets: 2 });
  assert.deepStrictEqual(sauber(w), [], JSON.stringify(w));
  assert.strictEqual(w['wert:damage'].gleich, 1);
  assert.strictEqual(w['wert:damageCharged'].gleich, 1);
});

test('Folge mit 1 und 8 Kugeln: keine Kadenz, Schaden offen', () => {
  const a = folge(lauf(1), lauf(8));
  const k = kadenz(a);
  const f = feuerart(a);
  assert.strictEqual(k.rate, null);
  assert.strictEqual(k.uneinheitlich, true);
  assert.strictEqual(f.rate, null);
  assert.strictEqual(f.uneinheitlich, true);
  assert.deepStrictEqual(sauber(werte(a, {})), []);
});

test('Folge mit einem Eintrag aus mehreren Laeufen: Schaden offen', () => {
  for (const eintrag of [parallel(lauf(1), lauf(1)), geladen(parallel(lauf(1), lauf(1)))]) {
    const a = folge(lauf(1), eintrag);
    assert.strictEqual(kadenz(a).uneinheitlich, true, `Gegenprobe: ${eintrag.__type}`);
    assert.strictEqual(feuerart(a).uneinheitlich, true, `Datenlauf: ${eintrag.__type}`);
    assert.strictEqual(werte(a, { damage: { physical: 10 } })['wert:damage']?.unbelegt.length, 1);
  }
});

test('Gegenstuecke bleiben eindeutig: Folge gleicher Schuesse, Parallel unter Bedingung', () => {
  const a = folge(lauf(1), lauf(1));
  assert.strictEqual(kadenz(a).rate, 300);
  assert.strictEqual(feuerart(a).rate, 300);
  assert.strictEqual(kadenz(a).uneinheitlich, undefined);
  assert.strictEqual(feuerart(a).uneinheitlich, undefined);
  assert.deepStrictEqual(sauber(werte(a, { damage: { physical: 10 }, fireRate: 300, dps: 50 })), []);
  const p = parallel(bedingt(lauf(1)), bedingt(lauf(1)));
  assert.strictEqual(kadenz(p).uneinheitlich, undefined);
  assert.strictEqual(feuerart(p).uneinheitlich, undefined);
  assert.strictEqual(feuerart(p).laeufe, 2);
  assert.deepStrictEqual(sauber(werte(p, { damage: { physical: 20 }, pellets: 2 })), []);
});
