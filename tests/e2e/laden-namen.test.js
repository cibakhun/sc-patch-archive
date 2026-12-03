// Regeln vom 03.12.2026: Laeden haengen am Teil, dessen Art zur Kategorie der
// Preisquelle passt (scripts/lib/laden-art.mjs), und ein Item-Name kommt aus
// einem eigenen Namensschluessel, nicht aus einer geliehenen Aufschrift
// (scripts/lib/namens-schluessel.mjs). Die Faelle sind die aus dem Spiel:
// RN-7s (Tankduese und Tankarm gleichen Namens), die MedPen der Arena-
// Commander-Modi unter der Aufschrift der Medizinliege.
import { test } from 'node:test';
import assert from 'node:assert';
import { ladenZuordnung, artenVon, AUSNAHMEN as LADEN_AUSNAHMEN } from '../../scripts/lib/laden-art.mjs';
import { namensHerkunft, ausnahmeFuer, AUSNAHMEN as NAMENS_AUSNAHMEN } from '../../scripts/lib/namens-schluessel.mjs';

const rn7s = { gameType: 'DockingCollar', variants: [{ size: 1 }, { size: 2, gameType: 'ToolArm' }] };

test('RN-7s: Laeden der Tankduesen nur an der Duese, nicht am Tankarm', () => {
  assert.deepStrictEqual(artenVon(rn7s), ['DockingCollar', 'ToolArm']);
  const z = ladenZuordnung('RN-7s', 'Vehiclegear / Docking Collars', rn7s);
  assert.deepStrictEqual(z, { pruefbar: true, passt: true, ausf: [0], ausnahme: false });
});

test('Kein Teil passt: die Laeden gehoeren nicht hierher', () => {
  const arm = { gameType: 'ToolArm' };
  assert.deepStrictEqual(ladenZuordnung('RN-7s', 'Vehiclegear / Docking Collars', arm), { pruefbar: true, passt: false });
});

test('Alle Ausfuehrungen passen: der ganze Eintrag, keine Marke', () => {
  const g = { gameType: 'WeaponGun', variants: [{ size: 1 }, { size: 2 }] };
  assert.strictEqual(ladenZuordnung('X', 'Vehiclegear / Weapons / Guns', g).ausf, null);
  assert.strictEqual(ladenZuordnung('X', 'Vehiclegear / Weapons / Guns', { gameType: 'WeaponGun' }).ausf, null);
});

test('Ohne Art im Spiel oder mit unbekannter Kategorie: nicht pruefbar', () => {
  assert.strictEqual(ladenZuordnung('X', 'Vehiclegear / Weapons / Guns', null).pruefbar, false);
  assert.strictEqual(ladenZuordnung('X', 'Gibt / Es / Nicht', { gameType: 'WeaponGun' }).pruefbar, false);
});

test('Laden-Ausnahmen: keine offen (die Art je Ausfuehrung loest beide frueheren)', () => {
  assert.deepStrictEqual(LADEN_AUSNAHMEN, {});
  // M2C "Swarm": Geschuetz und Turm gleichen Namens, die Laeden der Tuerme am Turm
  const g = { gameType: 'WeaponGun', variants: [{ size: 1 }, { size: 2, gameType: 'Turret' }] };
  assert.deepStrictEqual(ladenZuordnung('M2C "Swarm"', 'Vehiclegear / Weapons / Turrets', g).ausf, [1]);
});

test('Laden-Ausnahme greift nur, wo keine Art regulaer passt (Review #535)', () => {
  LADEN_AUSNAHMEN['Probe'] = { kategorie: 'Vehiclegear / Docking Collars', art: 'ToolArm', anlass: 'Test' };
  try {
    // keine Art passt regulaer: die Ausnahme bindet an die genannte Art
    assert.deepStrictEqual(ladenZuordnung('Probe', 'Vehiclegear / Docking Collars', { gameType: 'ToolArm' }),
      { pruefbar: true, passt: true, ausf: null, ausnahme: true });
    const g = { gameType: 'WeaponGun', variants: [{ size: 1 }, { size: 2, gameType: 'ToolArm' }] };
    assert.deepStrictEqual(ladenZuordnung('Probe', 'Vehiclegear / Docking Collars', g),
      { pruefbar: true, passt: true, ausf: [1], ausnahme: true });
    // passt eine Art regulaer, bleibt die Ausnahme aus dem Spiel
    assert.deepStrictEqual(ladenZuordnung('Probe', 'Vehiclegear / Docking Collars', { ...rn7s }),
      { pruefbar: true, passt: true, ausf: [0], ausnahme: false });
    // andere Kategorie: die Ausnahme gilt nicht
    assert.strictEqual(ladenZuordnung('Probe', 'Vehiclegear / Weapons / Guns', { gameType: 'ToolArm' }).passt, false);
  } finally {
    delete LADEN_AUSNAHMEN['Probe'];
  }
  assert.deepStrictEqual(LADEN_AUSNAHMEN, {});
});

test('Namen: geliehene Aufschriften sind kein Item-Name', () => {
  assert.strictEqual(namensHerkunft('@medbed_heal', 'Treat Injuries'), 'geliehen');
  assert.strictEqual(namensHerkunft('@itemport_body_itemport', 'Body'), 'geliehen');
  assert.strictEqual(namensHerkunft('@Intersec_TSG_P7M1_obj_marker', 'Data Drive'), 'geliehen');
  assert.strictEqual(namensHerkunft('@destroyItems_BombingRunItem', 'Fuel Tanks'), 'geliehen');
  assert.strictEqual(namensHerkunft('@ui_Mining_Consumables', 'Mining Modules'), 'geliehen');
});

test('Namen: eigene Schluessel in allen gemessenen Familien', () => {
  for (const k of ['@item_Namecrlf_consumable_healing_01', '@item_decoration_armchair_AEGS_name', '@items_foo', '@ItemName_Bar',
    '@vehicle_NameFoo', '@Nozzle_FuelGiver_SHIN_NozzleExpensiveFast_Name', '@crafting_machineName_fabricator_standard',
    '@TheCollector_Coin_Name', '@mission_item_0034']) assert.strictEqual(namensHerkunft(k, 'X'), 'eigen', k);
  assert.strictEqual(namensHerkunft('@harvestable_Armillaria', 'Bluemoon Fungus'), 'unklar');
  assert.strictEqual(namensHerkunft(null, 'X'), null);
  assert.strictEqual(namensHerkunft('kein Schluessel', 'X'), null);
});

test('Namens-Ausnahmen greifen nur mit Schluessel UND Namen', () => {
  for (const a of NAMENS_AUSNAHMEN) {
    assert.strictEqual(namensHerkunft(a.schluessel, a.name), 'ausnahme', a.name);
    assert.strictEqual(ausnahmeFuer(a.schluessel.toLowerCase(), a.name), a, 'Schluessel ohne Gross/Klein');
    assert.notStrictEqual(namensHerkunft(a.schluessel, `${a.name} X`), 'ausnahme', 'anderer Name, gleiche Aufschrift');
    assert.ok(a.anlass, `${a.name}: Anlass fehlt`);
  }
  assert.strictEqual(namensHerkunft('@refueling_ui_General_InternalTank', 'Internal Tank'), 'ausnahme');
  assert.strictEqual(namensHerkunft('@refueling_ui_General_InternalTank', 'Fuel Tank'), 'geliehen');
});
