// Helme mit eigenem Namen gehoeren zum Ruestungs-Set ihres Dateistamms
// (Krisz 03.12.2026: „hat dieser set zb kein helm?" zum ADP-Set). Im Spiel
// heisst der ADP-Helm „Balor HCH Helmet", liegt aber im selben Stamm
// (`cds_legacy_armor_heavy_*_01_…`) und traegt dieselbe Farbnummer wie die
// Teile. scripts/lib/armor-sets.mjs, Schritt 2a (helmeZuordnen).
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolveArmorSets, variantOf } from '../../scripts/lib/armor-sets.mjs';

const teil = (name, slot, file, tag) => ({
  key: name, name, gameType: 'Char_Armor_' + slot, file, manufacturer: 'Clark Defense Systems',
  tagPaths: tag ? [tag] : [],
});
const setVon = (r, name) => r.sets.find((s) => r.setIdByKey.get(name) === s.id) || null;

test('Varianten-Nummer: Stamm-Nummer plus Farbnummer, Sondereditionen ohne', () => {
  assert.strictEqual(variantOf('cds_legacy_armor_heavy_helmet_01_01_17'), '01_01_17');
  assert.strictEqual(variantOf('cds_legacy_armor_heavy_arms_01_01_17'), '01_01_17');
  assert.strictEqual(variantOf('cds_legacy_armor_heavy_arms_01_01_gld'), null);
});

test('Helm mit eigenem Namen geht ins Set seines Stamms, samt Sonderedition', () => {
  const r = resolveArmorSets([
    teil('ADP Arms Aqua', 'Arms', 'cds_legacy_armor_heavy_arms_01_01_17', 'Armor.FPS.Set.ClarkeDefense.ADP'),
    teil('ADP Core Aqua', 'Torso', 'cds_legacy_armor_heavy_core_01_01_17', 'Armor.FPS.Set.ClarkeDefense.ADP'),
    teil('ADP Legs Aqua', 'Legs', 'cds_legacy_armor_heavy_legs_01_01_17', 'Armor.FPS.Set.ClarkeDefense.ADP'),
    teil('ADP Arms Black', 'Arms', 'cds_legacy_armor_heavy_arms_01_01_12', 'Armor.FPS.Set.ClarkeDefense.ADP'),
    teil('Balor HCH Helmet Aqua', 'Helmet', 'cds_legacy_armor_heavy_helmet_01_01_17', 'Armor.FPS.Set.ClarkeDefense.Balor'),
    teil('Balor HCH Helmet Black', 'Helmet', 'cds_legacy_armor_heavy_helmet_01_01_12', 'Armor.FPS.Set.ClarkeDefense.Balor'),
    // Sondereditionen haben keine Farbnummer und kommen ueber den Set-Tag
    teil('Balor HCH Helmet Executive', 'Helmet', 'cds_legacy_armor_heavy_helmet_01_01_gld', 'Armor.FPS.Set.ClarkeDefense.Balor'),
    teil('Balor HCH Helmet Platinum', 'Helmet', 'cds_legacy_armor_heavy_helmet_01_01_irn', 'Armor.FPS.Set.ClarkeDefense.Balor'),
  ], new Map());
  const adp = setVon(r, 'ADP Arms Aqua');
  assert.ok(adp, 'ADP-Set fehlt');
  assert.strictEqual(adp.name, 'ADP');
  for (const h of ['Balor HCH Helmet Aqua', 'Balor HCH Helmet Black', 'Balor HCH Helmet Executive', 'Balor HCH Helmet Platinum'])
    assert.strictEqual(r.setIdByKey.get(h), adp.id, `${h} gehoert zu ADP`);
  assert.strictEqual(adp.coreSlots, 4);
  assert.strictEqual(r.sets.length, 1, 'kein eigenes Helm-Set Balor HCH mehr');
  assert.deepStrictEqual(r.helmZuordnung.map((z) => [z.helm, z.set, z.belege]), [['Balor HCH', 'ADP', '2/2'], ['Balor HCH', 'ADP', 'Name']]);
});

test('Ein Set mit eigenem Helm bekommt keinen zweiten', () => {
  const r = resolveArmorSets([
    teil('Morozov-SH Arms Redshift', 'Arms', 'rrs_specialist_heavy_arms_03_01_01'),
    teil('Morozov-SH Core Redshift', 'Torso', 'rrs_specialist_heavy_core_03_01_01'),
    teil('Morozov-SH Helmet Redshift', 'Helmet', 'rrs_specialist_heavy_helmet_03_01_01'),
    teil('Morozov-SH-S Helmet Vesper', 'Helmet', 'rrs_specialist_heavy_helmet_03_01_01'),
  ], new Map());
  assert.notStrictEqual(r.setIdByKey.get('Morozov-SH-S Helmet Vesper'), r.setIdByKey.get('Morozov-SH Arms Redshift'));
  assert.strictEqual(r.helmZuordnung.length, 0);
});

test('Eine eigene Helm-Reihe mit nur einzelnen gemeinsamen Farbnummern bleibt eigenes Set', () => {
  // gemessen 4.10.3: Morozov-SH-C teilt nur 1 von 7 Nummern mit Morozov-SH
  const r = resolveArmorSets([
    teil('Morozov-SH Arms Brushdrift', 'Arms', 'rrs_specialist_heavy_arms_02_01_01'),
    teil('Morozov-SH Core Brushdrift', 'Torso', 'rrs_specialist_heavy_core_02_01_01'),
    teil('Morozov-SH-C Helmet Brushdrift', 'Helmet', 'rrs_specialist_heavy_helmet_02_01_01'),
    teil('Morozov-SH-C Helmet Iceflow', 'Helmet', 'rrs_specialist_heavy_helmet_02_02_01'),
    teil('Morozov-SH-C Helmet Vesper', 'Helmet', 'rrs_specialist_heavy_helmet_02_02_04'),
  ], new Map());
  assert.notStrictEqual(r.setIdByKey.get('Morozov-SH-C Helmet Iceflow'), r.setIdByKey.get('Morozov-SH Arms Brushdrift'));
  assert.strictEqual(r.helmZuordnung.length, 0);
});

test('Gleicher Set-Tag zieht einen Helm nicht aus seinem Stamm (The Butcher bei Stitcher, nicht Clash)', () => {
  const clash = 'Armor.FPS.Set.Doomsday.Clash';
  const r = resolveArmorSets([
    teil('Clash Arms', 'Arms', 'doom_combat_medium_arms_01_01_01', clash),
    teil('Clash Core', 'Torso', 'doom_combat_medium_core_01_01_01', clash),
    teil('Clash Legs', 'Legs', 'doom_combat_medium_legs_01_01_01'),
    teil("Death's Head Helmet", 'Helmet', 'doom_combat_medium_helmet_01_01_01', clash),
    teil('Stitcher Arms', 'Arms', 'doom_armor_medium_arms_02_01_01', clash),
    teil('Stitcher Core', 'Torso', 'doom_armor_medium_core_02_01_01', clash),
    teil('Stitcher Legs', 'Legs', 'doom_armor_medium_legs_02_01_01'),
    teil('The Butcher Helmet', 'Helmet', 'doom_armor_medium_helmet_02_01_01', clash),
  ], new Map());
  assert.strictEqual(r.setIdByKey.get('The Butcher Helmet'), r.setIdByKey.get('Stitcher Arms'));
  assert.strictEqual(r.setIdByKey.get("Death's Head Helmet"), r.setIdByKey.get('Clash Arms'));
});

test('Ein Helm-Name, der in zwei Sets ging, folgt ohne Stamm keinem (Fortifier: Citadel und Citadel-SE)', () => {
  const r = resolveArmorSets([
    teil('Citadel Arms Icefall', 'Arms', 'outlaw_legacy_heavy_armor_arms_01_02_01'),
    teil('Citadel Core Icefall', 'Torso', 'outlaw_legacy_heavy_armor_core_01_02_01'),
    teil('Fortifier Helmet Icefall', 'Helmet', 'outlaw_legacy_heavy_armor_helmet_01_02_01'),
    teil('Fortifier Helmet Brimstone', 'Helmet', 'outlaw_legacy_heavy_armor_helmet_01_02_04'),
    teil('Citadel Arms Brimstone', 'Arms', 'outlaw_legacy_heavy_armor_arms_01_02_04'),
    teil('Citadel-SE Arms Maroon', 'Arms', 'outlaw_legacy_heavy_armor_arms_02_01_01'),
    teil('Citadel-SE Core Maroon', 'Torso', 'outlaw_legacy_heavy_armor_core_02_01_01'),
    teil('Fortifier Helmet Maroon', 'Helmet', 'outlaw_legacy_heavy_armor_helmet_02_01_01'),
    teil('Fortifier Helmet White', 'Helmet', 'outlaw_legacy_heavy_armor_helmet_02_01_10'),
    teil('Citadel-SE Legs White', 'Legs', 'outlaw_legacy_heavy_armor_legs_02_01_10'),
    teil('Fortifier Helmet Sonder', 'Helmet', 'outlaw_legacy_heavy_armor_helmet_01_01_xyz', 'Armor.FPS.Set.KastakArms.Fortifier'),
  ], new Map());
  assert.strictEqual(r.setIdByKey.get('Fortifier Helmet Icefall'), r.setIdByKey.get('Citadel Arms Icefall'));
  assert.strictEqual(r.setIdByKey.get('Fortifier Helmet Maroon'), r.setIdByKey.get('Citadel-SE Arms Maroon'));
  const sonder = r.setIdByKey.get('Fortifier Helmet Sonder');
  assert.ok(sonder && sonder !== r.setIdByKey.get('Citadel Arms Icefall') && sonder !== r.setIdByKey.get('Citadel-SE Arms Maroon'));
});

test('Zwei Helm-Reihen fuer denselben Wirt: keine geht hinein, beide stehen als strittig da (Review #520)', () => {
  // Die Reihenfolge darf nicht entscheiden, welcher Helm zum Set gehoert.
  for (const umgedreht of [false, true]) {
    const helme = [
      teil('Vigil Helmet Ash', 'Helmet', 'kap_armor_heavy_helmet_01_01_01'),
      teil('Vigil Helmet Dust', 'Helmet', 'kap_armor_heavy_helmet_01_01_02'),
      teil('Warden Helmet Ash', 'Helmet', 'kap_armor_heavy_helmet_01_01_03'),
      teil('Warden Helmet Dust', 'Helmet', 'kap_armor_heavy_helmet_01_01_04'),
    ];
    const r = resolveArmorSets([
      teil('Bastion Arms Ash', 'Arms', 'kap_armor_heavy_arms_01_01_01'),
      teil('Bastion Arms Dust', 'Arms', 'kap_armor_heavy_arms_01_01_02'),
      teil('Bastion Core Ash', 'Torso', 'kap_armor_heavy_core_01_01_03'),
      teil('Bastion Core Dust', 'Torso', 'kap_armor_heavy_core_01_01_04'),
      ...(umgedreht ? helme.reverse() : helme),
    ], new Map());
    const bastion = r.setIdByKey.get('Bastion Arms Ash');
    for (const h of ['Vigil Helmet Ash', 'Warden Helmet Ash'])
      assert.notStrictEqual(r.setIdByKey.get(h), bastion, `${h} darf nicht ohne Beleg zu Bastion`);
    assert.strictEqual(r.helmZuordnung.length, 0);
    assert.deepStrictEqual(r.helmStrittig.map((z) => [z.helm, z.set]).sort(), [['Vigil', 'Bastion'], ['Warden', 'Bastion']]);
  }
});

test('Bleibt eine gleichnamige Helm-Reihe draussen, folgt die Sonderedition niemandem (Review #520)', () => {
  const r = resolveArmorSets([
    teil('Citadel Arms Icefall', 'Arms', 'outlaw_legacy_heavy_armor_arms_01_02_01'),
    teil('Citadel Core Icefall', 'Torso', 'outlaw_legacy_heavy_armor_core_01_02_01'),
    teil('Citadel Arms Brimstone', 'Arms', 'outlaw_legacy_heavy_armor_arms_01_02_04'),
    teil('Fortifier Helmet Icefall', 'Helmet', 'outlaw_legacy_heavy_armor_helmet_01_02_01'),
    teil('Fortifier Helmet Brimstone', 'Helmet', 'outlaw_legacy_heavy_armor_helmet_01_02_04'),
    // Gleicher Name in einem anderen Stamm, dort ohne Wirt: diese Reihe geht in kein Set
    teil('Fortifier Helmet Rust', 'Helmet', 'outlaw_pirate_armor_helmet_01_01_01'),
    teil('Fortifier Helmet Ash', 'Helmet', 'outlaw_pirate_armor_helmet_01_01_02'),
    teil('Fortifier Helmet Sonder', 'Helmet', 'outlaw_legacy_heavy_armor_helmet_01_01_xyz', 'Armor.FPS.Set.KastakArms.Fortifier'),
  ], new Map());
  const citadel = r.setIdByKey.get('Citadel Arms Icefall');
  assert.strictEqual(r.setIdByKey.get('Fortifier Helmet Icefall'), citadel, 'die belegte Reihe geht weiter zu Citadel');
  assert.notStrictEqual(r.setIdByKey.get('Fortifier Helmet Rust'), citadel);
  assert.notStrictEqual(r.setIdByKey.get('Fortifier Helmet Sonder'), citadel, 'Sonderedition ohne Beleg bei Citadel');
  assert.deepStrictEqual(r.helmZuordnung.map((z) => [z.helm, z.set, z.belege]), [['Fortifier', 'Citadel', '2/2']]);
});

test('Im Datenstand stehen die bekannten Helme bei ihrem Set, kein Helm-Set einzeln daneben', () => {
  // Gegenprobe am ausgelieferten Katalog: die acht bekannten Faelle sind zu,
  // und keines der Helm-Sets von vorher steht noch einzeln da.
  const db = JSON.parse(readFileSync('assets/universal-items.json', 'utf8'));
  const ids = new Set(db.sets.map((s) => s.id));
  for (const alt of ['balor-hch', 'cbh-3', 'g-2', 'fortifier', 'oracle', 'morningstar', 'horizon'])
    assert.ok(!ids.has(alt), `Helm-Set ${alt} steht noch einzeln da`);
  const helmIn = (setId) => db.items.filter((i) => i.game?.setId === setId && i.game?.gameType === 'Char_Armor_Helmet').map((i) => i.name);
  // 5.0 (22.12.2026): „argus" ist wieder eine Set-Id, aber fuer eine neue Helm-Reihe
  // ohne Ruestung im eigenen Stamm (vgl_armor_light_helmet_04_*: Deepwell, Shubin II-A,
  // Stratum, Suresteel). Die alten Argus-Helme (Stamm 01_01) stehen weiter bei TrueDef-Pro.
  assert.deepEqual([...helmIn('argus')].sort(), ['Argus Helmet Deepwell', 'Argus Helmet Shubin II-A', 'Argus Helmet Stratum', 'Argus Helmet Suresteel'],
    `Helm-Set argus traegt alte Argus-Helme: ${helmIn('argus').join(', ')}`);
  for (const [set, helm] of [['adp', 'Balor HCH Helmet Aqua'], ['pab-1', 'CBH-3 Helmet'], ['orc-mkv', 'G-2 Helmet'], ['citadel', 'Fortifier Helmet'],
    ['citadel-se', 'Fortifier Helmet'], ['lynx', 'Oracle Helmet'], ['inquisitor', 'Morningstar Helmet'], ['macflex', 'Horizon Helmet'], ['truedef-pro', 'Argus Helmet'],
    ['stitcher', 'The Butcher Helmet']]) {
    const h = helmIn(set);
    assert.ok(h.some((n) => n.startsWith(helm)), `${set}: kein „${helm}…" unter ${h.length} Helmen`);
  }
  assert.ok(!helmIn('clash').includes('The Butcher Helmet'), 'The Butcher Helmet steht noch bei Clash');
});
