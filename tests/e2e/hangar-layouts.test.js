// Die Layout-Werkstatt im Hangar (assets/hangar-layouts.js): ein Layout ist
// ein Link, der genau dieses Layout wieder oeffnet, auch mit Umlauten im
// Namen; ein Link aus einem aelteren Datenstand verliert nur die Teile, die
// nicht mehr passen; gespeicherte Layouts ueberleben einen kaputten oder
// gesperrten Speicher, ohne die Seite mitzureissen. Dazu die Naht zum
// Controller: der leere Code ist in beiden Dateien derselbe und kostet keine
// Adresse, ?layout= reist durch parseState/serializeState unveraendert, auch
// beim Teilen, und die Station (?station=, frueher ?pane=) bleibt beim Teilen daheim.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeLayout, decodeLayout, EMPTY_CODE, shipSlots, cleanSlots, candidates, deltaPct, groupTotals, feuerOffen,
  sameLayout, createStore, STORE_KEY, MAX_NAME, rackSlot, rackMissile, changeCount, activeShields,
  syncLayouts, layoutKey, sessionUid, accountStore, classRank, classStrip, LOWER, figure, mainWeapon, loadoutName, shipShort,
  holoKacheln, platzGruppe,
} from '../../assets/hangar-layouts.js';
import { EMPTY_LAYOUT, parseState, serializeState, holoWert } from '../../assets/hangar-overview.js';

// Ein Ausschnitt im Format von /hangar-layouts.json (src/lib/hangar/layouts.ts).
const items = {
  'mantis': ['Mantis GT-220 Gatling', 'Mantis-GT-220-Gatling', 'gun', 3, 'Gallenson', 0, 'A', 853, { dt: 'p' }, 24045],
  'panther': ['CF-337 Panther Repeater', 0, 'gun', 3, 'Klaus & Werner', 0, 'A', 546, { dt: 'e' }, 0],
  'revenant': ['Revenant Gatling', 0, 'gun', 3, 'Anvil', 0, 'A', 1054, { dt: 'p' }, 56955],
  'small': ['Badger Repeater', 0, 'gun', 2, 'Klaus & Werner', 0, 'A', 400, {}, 0],
  'allstop': ['AllStop', 0, 'shield', 1, 'Gorgon', 'Military', 'C', 3168, {}, 0],
  'palisade': ['Palisade', 0, 'shield', 1, 'Seal Corp', 'Military', 'B', 3900, {}, 0],
};
const slots = shipSlots([
  ['gun_nose', 'gun', 3, 'mantis', 'pilot', 1],
  ['gun_left_wing', 'gun', 3, 'panther', 'pilot', 1],
  ['turret', 'gun', 3, 'panther', 'manned', 2],
  ['shield_generator_left', 'shield', 1, 'allstop', 'shield', 1],
]);

describe('Werkstatt: Link-Code', () => {
  test('ein Layout kommt aus seinem Code unveraendert zurueck, Umlaute eingeschlossen', () => {
    const lo = { name: 'Schildkröte · Nachtschicht', slots: { gun_nose: 'revenant', shield_generator_left: 'palisade' } };
    const code = encodeLayout(lo);
    assert.match(code, /^[A-Za-z0-9_-]+$/);
    assert.deepEqual(decodeLayout(code), lo);
  });

  test('die Lackierung reist als viertes Feld mit; Serienlack laesst den Code wie zuvor', () => {
    const lo = { name: 'Rot', slots: { gun_nose: 'revenant' }, paint: '0d451905d1a0429215ab410823b6d2aa' };
    assert.deepEqual(decodeLayout(encodeLayout(lo)), lo);
    assert.equal(encodeLayout({ name: '', slots: {}, paint: null }), EMPTY_CODE);
    assert.equal(encodeLayout({ name: '', slots: {}, paint: 'Böse Farbe' }), EMPTY_CODE);
    assert.ok(!('paint' in decodeLayout(EMPTY_CODE)));
    assert.ok(!sameLayout({ ship: 'aegs-gladius', name: '', slots: {}, paint: 'abc' }, { ship: 'aegs-gladius', name: '', slots: {} }));
  });

  test('Halterungen reisen als fuenftes Feld; ohne sie bleibt der Code wie zuvor', () => {
    const lo = { name: 'Igel', slots: { missilerack_left_wing_outer: 'marksman' }, racks: { missilerack_left_wing_outer: 'msd-341-missile-rack' } };
    const code = encodeLayout(lo);
    assert.deepEqual(decodeLayout(code), lo);
    assert.deepEqual(JSON.parse(Buffer.from(code, 'base64url').toString('utf8')), [1, 'Igel', lo.slots, '', lo.racks]);
    assert.deepEqual(decodeLayout(encodeLayout({ ...lo, paint: 'abc' })), { ...lo, paint: 'abc' });
    // der Code ohne Halterungen, wie ihn aeltere Seiten schreiben und lesen
    assert.equal(encodeLayout({ name: 'x', slots: {} }), 'WzEsIngiLHt9XQ');
    assert.equal(encodeLayout({ name: 'x', slots: {}, racks: {} }), 'WzEsIngiLHt9XQ');
    assert.ok(!sameLayout({ ship: 's', ...lo }, { ship: 's', ...lo, racks: {} }));
  });

  test('gleiche Layouts ergeben gleiche Codes, egal in welcher Folge die Slots kamen', () => {
    assert.equal(encodeLayout({ name: 'x', slots: { b: 'panther', a: 'mantis' } }), encodeLayout({ name: 'x', slots: { a: 'mantis', b: 'panther' } }));
  });

  test('der leere Code ist in Werkstatt und Controller derselbe', () => {
    assert.equal(EMPTY_CODE, EMPTY_LAYOUT);
    assert.deepEqual(decodeLayout(EMPTY_CODE), { name: '', slots: {} });
  });

  test('kaputte, fremde oder kuenftige Codes ergeben null statt eines halben Layouts', () => {
    assert.equal(decodeLayout(''), null);
    assert.equal(decodeLayout('%%%'), null);
    assert.equal(decodeLayout('bm9wZQ'), null); // "nope"
    assert.equal(decodeLayout(encodeLayout({ name: 'a', slots: {} }).replace('WzE', 'WzI')), null); // Version 2
    assert.equal(decodeLayout(null), null);
  });

  test('Name gekuerzt und entleert, Schluessel ausserhalb der Regel fallen weg', () => {
    const lo = decodeLayout(encodeLayout({ name: `  ${'x'.repeat(90)}  `, slots: { 'Gun Nose': 'mantis', ok_slot: 'Böse', gun_nose: 'revenant' } }));
    assert.equal(lo.name.length, MAX_NAME);
    assert.deepEqual(lo.slots, { gun_nose: 'revenant' });
  });

  test('?layout= reist durch den Zustand des Controllers, beim Teilen eingeschlossen', () => {
    const ctx = { ids: new Set(['aegs-gladius', 'anvl-arrow']), defaultShip: 'aegs-gladius', tabs: ['overview', 'weapons'], sorts: ['name'], purs: new Set(), grps: new Set(), sizes: [], crews: new Set(), cargos: new Set(), prices: new Set(), makers: new Set() };
    const code = encodeLayout({ name: 'Glaskanone', slots: { gun_nose: 'revenant' } });
    const s = parseState(`?ship=anvl-arrow&layout=${code}&q=arrow`, '', ctx);
    assert.equal(s.lo, code);
    assert.equal(serializeState(s, ctx), `?ship=anvl-arrow&layout=${code}&q=arrow`);
    assert.equal(serializeState(s, ctx, 'share'), `?ship=anvl-arrow&layout=${code}`);
    assert.equal(parseState('?layout=<script>', '', ctx).lo, null);
  });

  test('Serie kostet keine Adresse; die Uebersicht steht als ?station=uebersicht, geteilt nie', () => {
    const ctx = { ids: new Set(['aegs-gladius', 'anvl-arrow']), defaultShip: 'aegs-gladius', tabs: ['overview', 'weapons'], sorts: ['name'], purs: new Set(), grps: new Set(), sizes: [], crews: new Set(), cargos: new Set(), prices: new Set(), makers: new Set() };
    assert.equal(parseState(`?layout=${EMPTY_CODE}`, '', ctx).lo, null);
    assert.equal(parseState('', '', ctx).station, 'loadout');
    assert.equal(parseState('?station=nope', '', ctx).station, 'loadout');
    const s = parseState('?ship=anvl-arrow&station=uebersicht', '', ctx);
    assert.equal(s.station, 'uebersicht');
    assert.equal(serializeState(s, ctx), '?ship=anvl-arrow&station=uebersicht');
    assert.equal(serializeState(s, ctx, 'share'), '?ship=anvl-arrow');
  });

  test('das alte ?pane=ship bleibt lesbar und wird zur Uebersicht', () => {
    const ctx = { ids: new Set(['aegs-gladius', 'anvl-arrow']), defaultShip: 'aegs-gladius', tabs: ['overview', 'weapons'], sorts: ['name'], purs: new Set(), grps: new Set(), sizes: [], crews: new Set(), cargos: new Set(), prices: new Set(), makers: new Set() };
    assert.equal(serializeState(parseState('?ship=anvl-arrow&pane=ship', '', ctx), ctx), '?ship=anvl-arrow&station=uebersicht');
    assert.equal(parseState('?pane=layout', '', ctx).station, 'loadout');
    // die neue Form gewinnt, wenn beide dastehen
    assert.equal(parseState('?pane=ship&station=loadout', '', ctx).station, 'loadout');
  });

  test('„Als Tafel“ reist als ?tafel=1 mit, geteilt nie', () => {
    const ctx = { ids: new Set(['aegs-gladius']), defaultShip: 'aegs-gladius', tabs: ['overview'], sorts: ['name'], purs: new Set(), grps: new Set(), sizes: [], crews: new Set(), cargos: new Set(), prices: new Set(), makers: new Set() };
    const s = parseState('?station=uebersicht&tafel=1', '', ctx);
    assert.equal(s.flat, true);
    assert.equal(serializeState(s, ctx), '?station=uebersicht&tafel=1');
    assert.equal(serializeState(s, ctx, 'share'), '?ship=aegs-gladius');
    assert.equal(parseState('?tafel=ja', '', ctx).flat, false);
  });
});

describe('Werkstatt: Standardname (Schiff · Hauptwaffe · Tag)', () => {
  const cur = (s) => s.stock;
  test('Hauptwaffe: groesste Pilotenwaffe, bei Gleichstand die erste; ohne sie die Tuerme', () => {
    assert.equal(mainWeapon(slots, cur), 'mantis', 'zwei Pilotenwaffen der Groesse 3: die erste');
    const mehr = shipSlots([['a', 'gun', 2, 'small', 'pilot', 1], ['b', 'gun', 3, 'panther', 'pilot', 1], ['t', 'gun', 5, 'revenant', 'manned', 1]]);
    assert.equal(mainWeapon(mehr, cur), 'panther', 'die groessere Pilotenwaffe, nicht der groessere Turm');
    const turm = shipSlots([['t', 'gun', 3, 'revenant', 'manned', 1], ['s', 'shield', 1, 'allstop', 'shield', 1]]);
    assert.equal(mainWeapon(turm, cur), 'revenant', 'ohne Pilotenwaffe der bemannte Turm');
    assert.equal(mainWeapon(shipSlots([['s', 'shield', 1, 'allstop', 'shield', 1]]), cur), null, 'ohne Waffe keine');
    assert.equal(mainWeapon(shipSlots([['a', 'gun', 3, null, 'pilot', 1]]), cur), null, 'ein leerer Slot zaehlt nicht');
    assert.equal(mainWeapon(null, cur), null);
  });
  test('Name: Tag deutsch und englisch, ohne Waffe nur Schiff und Tag', () => {
    assert.equal(loadoutName('Gladius', 'CF-337 Panther Repeater', new Date(2026, 10, 13), true), 'Gladius · CF-337 Panther Repeater · 13.11.');
    assert.equal(loadoutName('Gladius', 'CF-337 Panther Repeater', new Date(2026, 10, 13), false), 'Gladius · CF-337 Panther Repeater · Nov 13');
    assert.equal(loadoutName('Gladius', null, new Date(2026, 0, 3), true), 'Gladius · 03.01.');
    assert.equal(loadoutName('Gladius', '', new Date(2026, 0, 3), false), 'Gladius · Jan 3');
  });
  test('Name: zu lang? Die Waffe faellt weg, nie der Tag; nie laenger als MAX_NAME', () => {
    const n = loadoutName('Anvil F7C-M Super Hornet Heartseeker Mk II', 'Omnisky VI Laser Cannon', new Date(2026, 10, 3), true);
    assert.equal(n, 'Anvil F7C-M Super Hornet Heartseeker Mk II · 03.11.');
    const lang = loadoutName('x'.repeat(80), 'w', new Date(2026, 10, 3), true);
    assert.ok(lang.length <= MAX_NAME);
    assert.ok(lang.endsWith(' · 03.11.'), lang);
    assert.ok(loadoutName('y'.repeat(80), null, new Date(2026, 10, 3), false).endsWith(' · Nov 3'));
  });
  test('Name: Herstellerkuerzel vorn faellt weg, wenn es zur Schiffs-ID gehoert', () => {
    assert.equal(shipShort('MISC Prospector', 'misc-prospector'), 'Prospector');
    assert.equal(shipShort('MISC Freelancer MAX', 'misc-freelancer-max'), 'Freelancer MAX');
    assert.equal(shipShort('ATLS GEO', 'argo-atls-geo'), 'ATLS GEO', 'kein Herstellerkuerzel');
    assert.equal(shipShort('Gladius', 'aegs-gladius'), 'Gladius');
    assert.equal(shipShort('MISC', 'misc-x'), 'MISC', 'nie leer');
    assert.equal(shipShort('', ''), '');
    assert.equal(loadoutName(shipShort('MISC Prospector', 'misc-prospector'), 'CF-117 Bulldog Repeater', new Date(2026, 10, 24), true), 'Prospector · CF-117 Bulldog Repeater · 24.11.');
  });
  test('Name: ein gespeicherter Standardname bleibt gespeichert (sameLayout), auch am naechsten Tag', () => {
    const heute = { ship: 'gladius', name: loadoutName('Gladius', 'Mantis GT-220 Gatling', new Date(2026, 10, 13), true), slots: {} };
    const gespeichert = { ...heute };
    assert.ok(sameLayout(gespeichert, heute), 'der vergebene Name steht im Entwurf und in der Ablage gleich');
    const morgen = { ...heute, name: loadoutName('Gladius', 'Mantis GT-220 Gatling', new Date(2026, 10, 14), true) };
    assert.ok(!sameLayout(gespeichert, morgen), 'deshalb vergeben beide Seiten ihn nur beim Speichern, nie beim Zeichnen');
  });
});

describe('Werkstatt: passende Teile', () => {
  test('Kandidaten: dieselbe Art und Groesse, staerkster Kennwert zuerst', () => {
    assert.deepEqual(candidates(slots[0], items), ['revenant', 'mantis', 'panther']);
    assert.deepEqual(candidates(slots[3], items), ['palisade', 'allstop']);
  });

  test('ein alter Link verliert nur, was nicht mehr passt; Serie faellt still weg', () => {
    const { slots: clean, dropped } = cleanSlots({ gun_nose: 'small', gun_left_wing: 'revenant', turret: 'panther', gone_port: 'mantis', shield_generator_left: 'weg' }, slots, items);
    assert.deepEqual(clean, { gun_left_wing: 'revenant' });
    assert.equal(dropped, 3);
  });

  test('Abstand in ganzen Prozent, ohne Bezug keiner', () => {
    assert.equal(deltaPct(1054, 853), 24);
    assert.equal(deltaPct(546, 853), -36);
    assert.equal(deltaPct(5, 0), null);
    assert.equal(deltaPct(5, null), null);
  });

  test('Gruppensummen zaehlen Stueckzahlen und kennen die Serie', () => {
    const t = groupTotals(slots, { gun_nose: 'revenant', turret: 'mantis' }, items);
    assert.deepEqual(t.get('pilot'), { now: 1054 + 546, stock: 853 + 546 });
    assert.deepEqual(t.get('manned'), { now: 853 * 2, stock: 546 * 2 });
    assert.deepEqual(t.get('shield'), { now: 3168, stock: 3168 });
  });

  test('Bordwaffen ohne eindeutige DPS zaehlen 0 und machen die Summe zur Untergrenze', () => {
    // Singe: Ladewaffe, Schaden je Schuss bekannt, DPS nicht (scripts/lib/waffen-feuer.mjs)
    const singe = { singe: ['Singe Cannon', 0, 'gun', 3, 'Kroneg', 0, 'A', 0, { dt: 'e', offen: 1 }, 0] };
    const rhino = { rhino: ['CF-447 Rhino Repeater', 0, 'gun', 4, 'Klaus & Werner', 0, 'A', 818, { dt: 'e', dps: 817.88 }, 0] };
    const two = shipSlots([['gun_l', 'gun', 3, 'singe', 'pilot', 1], ['gun_r', 'gun', 4, 'rhino', 'pilot', 2]]);
    assert.deepEqual(groupTotals(two, {}, { ...singe, ...rhino }).get('pilot'), { now: 817.88 * 2, stock: 817.88 * 2, offen: 1, offenSerie: 1 });
    // Tausch, der eine offene Waffe beruehrt: der Abstand zur Serie ist unbekannt
    assert.deepEqual(groupTotals(two, { gun_l: 'rhino' }, { ...singe, ...rhino }).get('pilot'), { now: 817.88 * 3, stock: 817.88 * 2, offenSerie: 1, offenTausch: true });
    assert.deepEqual(groupTotals(two, { gun_r: 'singe' }, { ...singe, ...rhino }).get('pilot'), { now: 0, stock: 817.88 * 2, offen: 3, offenSerie: 1, offenTausch: true });
    // dieselbe offene Waffe auf beiden Seiten: der Abstand bleibt bestimmt
    assert.equal(groupTotals(two, {}, { ...singe, ...rhino }).get('pilot').offenTausch, undefined);
    // die Kacheln der Halle tragen dieselben Marken
    const k = holoKacheln(two, { gun_l: 'rhino' }, { ...singe, ...rhino }, new Set());
    assert.deepEqual(k.dps, { now: 817.88 * 3, stock: 817.88 * 2, offenSerie: 1, offenTausch: true });
    // ... und die Kachel der Halle zeigt daraus (Kennwert x der Serie, null wenn offen)
    assert.deepEqual(holoWert(null, k.dps), { wert: Math.round(817.88 * 3), ab: false, d: 0 }, 'offene Serienwaffe ersetzt: die Zahl des Stands');
    assert.deepEqual(holoWert(1636, groupTotals(two, { gun_r: 'singe' }, { ...singe, ...rhino }).get('pilot')), { wert: null, ab: false, d: 0 }, 'nur offene Waffen: keine Zahl');
    assert.deepEqual(holoWert(null, { now: 900, stock: 300, offen: 1, offenSerie: 1, offenTausch: true }), { wert: 900, ab: true, d: 0 });
    assert.deepEqual(holoWert(1000, { now: 1200, stock: 1000, offen: 1, offenTausch: true }), { wert: 1200, ab: true, d: 0 });
    assert.deepEqual(holoWert(1000, { now: 1200, stock: 1000 }), { wert: 1200, ab: false, d: 200 });
    assert.deepEqual(holoWert(null, { now: 1200, stock: 1000, offen: 1, offenSerie: 1 }), { wert: null, ab: false, d: 0 }, 'Serie offen, kein Tausch an ihr: keine Zahl');
    assert.equal(feuerOffen(singe.singe), true);
    assert.equal(feuerOffen(rhino.rhino), false);
    assert.equal(feuerOffen(undefined), false);
  });

  test('Gruppensummen rechnen mit der genauen DPS, nicht mit dem gerundeten Kennwert', () => {
    const rhino = { rhino: ['CF-447 Rhino Repeater', 0, 'gun', 4, 'Klaus & Werner', 0, 'A', 818, { dt: 'e', dps: 817.88 }, 0] };
    const turrets = shipSlots([['turret', 'gun', 4, 'rhino', 'manned', 24]]);
    assert.equal(groupTotals(turrets, {}, rhino).get('manned').stock.toFixed(2), '19629.12');
    assert.equal(figure(rhino.rhino), 817.88);
    assert.equal(figure(items.allstop), 3168);
    assert.equal(figure(undefined), 0);
  });

  test('Schild zaehlt nur die Generatoren, die zugleich arbeiten: die zwei staerksten, ohne Kappung alle', () => {
    // Prospector: drei Bulwark zu 2.160, ein Raumschiff nutzt zwei (Schiffsblatt 4.320).
    const bw = { bulwark: ['Bulwark', 0, 'shield', 1, 'Basilisk', 'Civilian', 'C', 2160, { regen: 216 }, 0], ...items };
    const three = shipSlots([
      ['shield_generator', 'shield', 1, 'bulwark', 'shield', 1],
      ['shield_generator_b', 'shield', 1, 'bulwark', 'shield', 1],
      ['shield_generator_c', 'shield', 1, 'bulwark', 'shield', 1],
    ]);
    assert.deepEqual(groupTotals(three, {}, bw, null, null, 2).get('shield'), { now: 4320, stock: 4320 });
    assert.deepEqual(groupTotals(three, {}, bw).get('shield'), { now: 6480, stock: 6480 });
    // Ein staerkerer Generator an dritter Stelle verdraengt einen schwaecheren.
    assert.deepEqual(groupTotals(three, { shield_generator_c: 'palisade' }, bw, null, null, 2).get('shield'), { now: 3900 + 2160, stock: 4320 });
    assert.deepEqual(activeShields([[2160, 216], [3900, 300], [2160, 216]], 2), [6060, 516]);
    assert.deepEqual(activeShields([[2160, 216], [3900, 300]], 0), [6060, 516]);
    assert.deepEqual(activeShields([], 2), [0, 0]);
  });

  test('Raketen: je Halterung derselbe Untertyp und dieselbe Groesse, Schaden mal Stueckzahl', () => {
    const ord = {
      ignite: ['Ignite II Missile', 'Ignite-II-Rakete', 'missile', 2, 'FireStorm Kinetics', 0, 'A', 2404, { trk: 'i' }, 680],
      bullet: ['\'Bullet\' II Missile', 0, 'missile', 2, 'Vanduul', 0, 'A', 2824, { trk: 'i' }, 420],
      igniteG: ['Ignite II-G Missile', 0, 'gmissile', 2, 'FireStorm Kinetics', 0, 'A', 2404, { trk: 'i' }, 0],
      arrester: ['Arrester III Missile', 0, 'missile', 3, 'FireStorm Kinetics', 0, 'A', 2564, { trk: 'c' }, 0],
      reaper: ['Reaper V Missile', 0, 'torpedo', 5, 'Talon', 0, 'A', 14901, { trk: 'e' }, 0],
    };
    const rack = shipSlots([['missilerack_left_wing_outer', 'missile', 2, 'ignite', 'missile', 2]]);
    assert.deepEqual(candidates(rack[0], ord), ['bullet', 'ignite']);
    assert.deepEqual(groupTotals(rack, { missilerack_left_wing_outer: 'bullet' }, ord).get('missile'), { now: 2824 * 2, stock: 2404 * 2 });
    assert.deepEqual(cleanSlots({ missilerack_left_wing_outer: 'igniteG' }, rack, ord), { slots: {}, racks: {}, dropped: 1 });
  });

  test('Raketenwerfer: tauschen nur gegen Werfer, zaehlen zur Feuerkraft, stellen nicht die Hauptwaffe', () => {
    const w = {
      jxl: ['Jericho XL', 0, 'rocket', 3, 'Hurston Dynamics', 0, 0, 150, { dt: 'p', dps: 150, mag: 36 }, 0],
      lu: ['Liberator Ultra', 0, 'rocket', 3, 'Thermyte Concern', 0, 0, 150, { dt: 'p', dps: 150, mag: 24 }, 0],
      panther: ['CF-337 Panther Repeater', 0, 'gun', 3, 'Klaus & Werner', 0, 'A', 546, { dt: 'e', dps: 546.4 }, 0],
      badger: ['CF-227 Badger Repeater', 0, 'gun', 2, 'Klaus & Werner', 0, 'A', 328, { dt: 'e' }, 0],
    };
    const delta = shipSlots([['rocket_wing_left', 'rocket', 3, 'jxl', 'pilot', 1], ['rocket_wing_right', 'rocket', 3, 'jxl', 'pilot', 1], ['weapon_nose', 'gun', 2, 'badger', 'pilot', 1], ['weapon_wing', 'gun', 3, 'panther', 'pilot', 1]]);
    assert.deepEqual(candidates(delta[0], w), ['jxl', 'lu']);
    assert.deepEqual(candidates(delta[3], w), ['panther']);
    assert.deepEqual(cleanSlots({ rocket_wing_left: 'panther', weapon_wing: 'lu' }, delta, w), { slots: {}, racks: {}, dropped: 2 });
    assert.equal(figure(w.jxl), 150);
    assert.deepEqual(groupTotals(delta, { rocket_wing_left: 'lu' }, w).get('pilot'), { now: 150 * 2 + 328 + 546.4, stock: 150 * 2 + 328 + 546.4 });
    // der Werfer ist groesser als die Kanone der Nase, die Hauptwaffe bleibt eine Bordwaffe
    assert.equal(mainWeapon(delta.slice(0, 3), (s) => s.stock), 'badger');
    assert.equal(mainWeapon(delta.slice(0, 2), (s) => s.stock), 'jxl', 'ohne Bordwaffe zaehlt der Werfer');
  });

  test('Kacheln der Halle: feste Waffen des Piloten, alle Tuerme, ohne Werfer; jetzt mit dem Stand der Werkstatt', () => {
    const w = {
      jxl: ['Jericho XL', 0, 'rocket', 3, 'Hurston Dynamics', 0, 0, 150, { dt: 'p', dps: 150 }, 0],
      panther: ['CF-337 Panther Repeater', 0, 'gun', 3, 'Klaus & Werner', 0, 'A', 546, { dt: 'e', dps: 546.4 }, 0],
      badger: ['CF-227 Badger Repeater', 0, 'gun', 3, 'Klaus & Werner', 0, 'A', 328, { dt: 'e' }, 0],
    };
    const s = shipSlots([
      ['weapon_nose', 'gun', 3, 'panther', 'pilot', 2], ['turret_remote.0', 'gun', 3, 'badger', 'pilot', 1],
      ['rocket_wing', 'rocket', 3, 'jxl', 'pilot', 1], ['turret_top', 'gun', 3, 'panther', 'manned', 2], ['turret_top_pod', 'rocket', 3, 'jxl', 'manned', 1],
    ]);
    const turm = new Set(['turret_remote.0']);
    const t = holoKacheln(s, {}, w, turm);
    assert.deepEqual(t.dps, { now: 2 * 546.4, stock: 2 * 546.4 });
    assert.deepEqual(t.tdps, { now: 328 + 2 * 546.4, stock: 328 + 2 * 546.4 });
    assert.equal(t.shield, null);
    const g = holoKacheln(s, { weapon_nose: 'badger', 'turret_remote.0': 'panther' }, w, turm);
    assert.deepEqual(g.dps, { now: 2 * 328, stock: 2 * 546.4 });
    assert.deepEqual(g.tdps, { now: 546.4 + 2 * 546.4, stock: 328 + 2 * 546.4 });
    assert.deepEqual(holoKacheln(s.slice(3), {}, w, turm).dps, null, 'ohne feste Waffe des Piloten keine Kachel');
    // der Turm des Piloten stellt die Hauptwaffe wie ein Fernsteuer-Turm: erst die bemannten
    const rec = shipSlots([['turret_remote.0', 'gun', 3, 'panther', 'pilot', 1], ['turret_top', 'gun', 5, 'badger', 'manned', 1]]);
    assert.equal(mainWeapon(rec, (x) => x.stock, turm), 'badger');
    assert.equal(mainWeapon(rec, (x) => x.stock), 'panther', 'ohne pilotTurm zaehlt er als Pilotenwaffe');
    // als Platz: der Turm des Piloten bei den Fernsteuer-Tuermen, die feste Waffe bleibt beim Piloten
    assert.equal(platzGruppe({ key: 'turret_remote.0', group: 'pilot' }, turm), 'remote');
    assert.equal(platzGruppe({ key: 'weapon_nose', group: 'pilot' }, turm), 'pilot');
    assert.equal(platzGruppe({ key: 'turret_remote.0', group: 'pilot' }, null), 'pilot', 'ohne pilotTurm bleibt die Gruppe');
    assert.equal(platzGruppe({ key: 'turret_top', group: 'manned' }, turm), 'manned');
  });

  test('Komponenten der Groesse 0 (Bodenfahrzeuge): passen nur in Slots der Groesse 0 und zaehlen im Schild', () => {
    const comp = {
      pin: ['PIN', 0, 'shield', 0, 'Seal Corporation', 'Civilian', 'C', 720, { regen: 228 }, 7125],
      castra: ['Castra', 0, 'shield', 0, 'Basilisk', 'Civilian', 'C', 720, { regen: 228 }, 0],
      allstop: ['AllStop', 0, 'shield', 1, 'Gorgon', 'Military', 'C', 3168, {}, 0],
    };
    const ballista = shipSlots([['shield_generator_left', 'shield', 0, 'pin', 'shield', 1], ['shield_generator_right', 'shield', 0, 'pin', 'shield', 1]]);
    assert.deepEqual(candidates(ballista[0], comp), ['castra', 'pin']);
    assert.deepEqual(groupTotals(ballista, {}, comp).get('shield'), { now: 1440, stock: 1440 });
    assert.deepEqual(cleanSlots({ shield_generator_left: 'allstop' }, ballista, comp), { slots: {}, racks: {}, dropped: 1 });
  });

  test('ab Werk leere Halterung (Eclipse): Slot ohne Serienteil, Torpedos waehlbar, Serie zaehlt null', () => {
    const ord = {
      argos: ['Argos IX Torpedo', 0, 'torpedo', 9, 'Talon', 0, 'A', 18000, { trk: 'c' }, 0],
      seeker: ['Seeker IX Torpedo', 0, 'torpedo', 9, 'Talon', 0, 'A', 17000, { trk: 'e' }, 0],
      bomb3: ['Stormburst S3 Bomb', 0, 'bomb', 3, 'Behring', 0, 'A', 4000, {}, 0],
    };
    const racks = {
      'aegis-eclipse-torpedo-rack': ['Aegis Eclipse Torpedo Rack', 0, 9, 3, 9, 'torpedo', 0, 0],
      'aegis-eclipse-20xs3-bomb-rack': ['Aegis Eclipse 20xS3 Bomb Rack', 0, 9, 20, 3, 'bomb', 0, 0],
    };
    const [slot] = shipSlots([['torpedorack', 'torpedo', 9, 0, 'missile', 3, Object.keys(racks), 1]]);
    assert.equal(slot.empty, true);
    assert.equal(slot.stock, null);
    assert.deepEqual(slot.racks, Object.keys(racks));
    // ohne Wahl der Halterung steht 0 an ihrer Stelle; leer bleibt
    const [bare] = shipSlots([['ordnance_bay', 'torpedo', 5, 0, 'missile', 4, 0, 1]]);
    assert.equal(bare.empty, true);
    assert.equal(bare.racks, null);
    // ein Slot mit Serienteil ist nie leer, auch mit dem Zeichen
    assert.equal(shipSlots([['x', 'torpedo', 9, 'argos', 'missile', 3, 0, 1]])[0].empty, false);
    assert.equal(shipSlots([['x', 'torpedo', 9, 0, 'missile', 3]])[0].empty, false);
    assert.deepEqual(candidates(slot, ord), ['argos', 'seeker']);
    assert.deepEqual(groupTotals([slot], {}, ord).get('missile'), { now: 0, stock: 0 });
    assert.deepEqual(groupTotals([slot], { torpedorack: 'argos' }, ord).get('missile'), { now: 18000 * 3, stock: 0 });
    // ein Link mit Torpedos bleibt; die Bombenhalterung bringt die staerkste Bombe mit
    assert.deepEqual(cleanSlots({ torpedorack: 'argos' }, [slot], ord), { slots: { torpedorack: 'argos' }, racks: {}, dropped: 0 });
    assert.deepEqual(cleanSlots({}, [slot], ord, { torpedorack: 'aegis-eclipse-20xs3-bomb-rack' }, racks), { slots: { torpedorack: 'bomb3' }, racks: { torpedorack: 'aegis-eclipse-20xs3-bomb-rack' }, dropped: 0 });
  });

  test('Halterungen: die gewaehlte formt den Slot, die Rakete folgt ihr, ein Link bleibt lesbar', () => {
    const ord = {
      ignite: ['Ignite II Missile', 0, 'missile', 2, 'FireStorm Kinetics', 0, 'A', 2404, { trk: 'i' }, 680],
      marksman: ['Marksman I Missile', 0, 'missile', 1, 'Behring', 0, 'A', 1142, { trk: 'i' }, 300],
      spark: ['Spark I Missile', 0, 'missile', 1, 'FireStorm Kinetics', 0, 'A', 1188, { trk: 'c' }, 300],
      arrester: ['Arrester III Missile', 0, 'missile', 3, 'FireStorm Kinetics', 0, 'A', 3600, { trk: 'c' }, 0],
      viper: ['Viper III Missile', 0, 'missile', 3, 'Nova Pyrotechnica', 0, 'A', 3257, { trk: 'i' }, 0],
    };
    const racks = {
      'msd-322-missile-rack': ['MSD-322 Missile Rack', 0, 3, 2, 2, 'missile', 'Behring', 4760],
      'msd-341-missile-rack': ['MSD-341 Missile Rack', 0, 3, 4, 1, 'missile', 'Behring', 3173],
      'msd-313-missile-rack': ['MSD-313 Missile Rack', 0, 3, 1, 3, 'missile', 'Behring', 7140],
    };
    const k = 'missilerack_left_wing_outer';
    const [slot] = shipSlots([[k, 'missile', 2, 'ignite', 'missile', 2, Object.keys(racks)]]);
    assert.deepEqual(shipSlots([[k, 'missile', 2, 'ignite', 'missile', 2, ['msd-322-missile-rack']]])[0].racks, null);
    assert.deepEqual([rackSlot(slot, 'msd-341-missile-rack', racks)].map((x) => [x.type, x.size, x.count]), [['missile', 1, 4]]);
    assert.equal(rackSlot(slot, 'msd-322-missile-rack', racks), slot);
    assert.equal(rackSlot(slot, 'fremd', racks), slot);
    // dasselbe Verfolgungssignal vor dem staerkeren Schaden
    assert.equal(rackMissile(rackSlot(slot, 'msd-341-missile-rack', racks), ord, 'ignite'), 'marksman');
    assert.equal(rackMissile(rackSlot(slot, 'msd-313-missile-rack', racks), ord, 'ignite'), 'viper');
    // getauschte Halterung ohne Rakete im Link: rackMissile fuellt, nichts faellt weg
    assert.deepEqual(cleanSlots({}, [slot], ord, { [k]: 'msd-313-missile-rack' }, racks), { slots: { [k]: 'viper' }, racks: { [k]: 'msd-313-missile-rack' }, dropped: 0 });
    // Serienhalterung faellt still weg; eine fremde Halterung zaehlt, ihre S1-Rakete passt dann nicht in die Serie
    assert.deepEqual(cleanSlots({ [k]: 'spark' }, [slot], ord, { [k]: 'msd-341-missile-rack' }, racks), { slots: { [k]: 'spark' }, racks: { [k]: 'msd-341-missile-rack' }, dropped: 0 });
    assert.deepEqual(cleanSlots({ [k]: 'ignite' }, [slot], ord, { [k]: 'msd-322-missile-rack' }, racks), { slots: {}, racks: {}, dropped: 0 });
    assert.deepEqual(cleanSlots({ [k]: 'spark' }, [slot], ord, { [k]: 'weg' }, racks), { slots: {}, racks: {}, dropped: 2 });
    assert.deepEqual(groupTotals([slot], { [k]: 'marksman' }, ord, { [k]: 'msd-341-missile-rack' }, racks).get('missile'), { now: 1142 * 4, stock: 2404 * 2 });
    // eine Halterung samt Rakete ist ein Slot
    assert.equal(changeCount({ slots: { [k]: 'marksman' }, racks: { [k]: 'msd-341-missile-rack' } }), 1);
    assert.equal(changeCount({ slots: { [k]: 'marksman' }, racks: { [k]: 'msd-341-missile-rack' }, paint: 'abc' }), 2);
  });
});

describe('Werkstatt: Ablage', () => {
  const memory = () => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), raw: m };
  };

  test('speichern, ersetzen, loeschen und zurueckholen', () => {
    let t = 1000;
    const mem = memory();
    const store = createStore(mem, () => t);
    const a = store.save({ id: 'aaaa1111', ship: 'aegs-gladius', name: 'Eins', slots: { gun_nose: 'revenant' } });
    t = 2000;
    store.save({ id: 'bbbb2222', ship: 'anvl-arrow', name: 'Zwei', slots: {} });
    assert.deepEqual(store.list().map((e) => e.id), ['bbbb2222', 'aaaa1111']);
    t = 3000;
    const a2 = store.save({ ...a, name: 'Eins neu' });
    assert.equal(a2.created, 1000);
    assert.equal(a2.updated, 3000);
    assert.deepEqual(store.list().map((e) => e.name), ['Eins neu', 'Zwei']);
    const gone = store.remove('bbbb2222');
    assert.equal(store.list().length, 1);
    assert.ok(store.restore(gone));
    assert.deepEqual(store.list().map((e) => e.id), ['aaaa1111', 'bbbb2222']);
    assert.ok(sameLayout(store.get('aaaa1111'), { ship: 'aegs-gladius', name: 'Eins neu', slots: { gun_nose: 'revenant' } }));
  });

  test('die Lackierung wird mitgespeichert; ein Eintrag ohne sie traegt kein leeres Feld', () => {
    const store = createStore(memory(), () => 1);
    store.save({ id: 'cccc3333', ship: 'aegs-gladius', name: 'Lack', slots: {}, paint: '0d451905d1a0429215ab410823b6d2aa' });
    store.save({ id: 'dddd4444', ship: 'aegs-gladius', name: 'Serie', slots: {}, paint: undefined });
    assert.equal(store.get('cccc3333').paint, '0d451905d1a0429215ab410823b6d2aa');
    assert.ok(!('paint' in store.get('dddd4444')));
    store.save({ id: 'eeee5555', ship: 'aegs-gladius', name: 'Igel', slots: { r: 'marksman' }, racks: { r: 'msd-341-missile-rack' } });
    assert.deepEqual(store.get('eeee5555').racks, { r: 'msd-341-missile-rack' });
    assert.ok(!('racks' in store.get('dddd4444')));
  });

  test('kaputter Inhalt ergibt eine leere oder bereinigte Liste, keinen Wurf', () => {
    const mem = memory();
    mem.setItem(STORE_KEY, '{nope');
    assert.deepEqual(createStore(mem).list(), []);
    mem.setItem(STORE_KEY, JSON.stringify({ v: 1, layouts: [{ id: 'x' }, { id: 'cccc3333', ship: 'aegs-gladius', name: 'ok', slots: { gun_nose: 'revenant', 'BAD KEY': 'x' }, created: 5, updated: 6 }] }));
    assert.deepEqual(createStore(mem).list(), [{ id: 'cccc3333', ship: 'aegs-gladius', name: 'ok', slots: { gun_nose: 'revenant' }, created: 5, updated: 6 }]);
  });

  test('ein gesperrter Speicher liefert leer und meldet das Speichern als gescheitert', () => {
    const locked = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('QuotaExceededError'); } };
    const store = createStore(locked);
    assert.deepEqual(store.list(), []);
    assert.equal(store.save({ id: 'dddd4444', ship: 'aegs-gladius', name: '', slots: {} }), null);
    assert.equal(createStore(null).save({ id: 'dddd4444', ship: 'aegs-gladius', name: '', slots: {} }), null);
  });
});

// Konto (Krisz 10-29): angemeldet liegt die Ablage im Spiegel des Kontos und
// wird mit hangar_layouts abgeglichen. Ein Server im Speicher steht fuer
// PostgREST: GET liefert alle Zeilen des Kontos, POST ist ein Upsert.
describe('Werkstatt: Ablage im Konto', () => {
  const UID = '0f9c2b1e-1111-4a2b-9c3d-123456789abc';
  const memory = () => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), raw: m };
  };
  const server = () => {
    const rows = new Map();
    let fail = false;
    const rest = async (method, path, body) => {
      if (fail) return { ok: false, json: async () => ({}) };
      if (method === 'GET') return { ok: true, json: async () => [...rows.values()].map((r) => JSON.parse(JSON.stringify(r))) };
      assert.equal(method, 'POST');
      assert.match(path, /on_conflict=user_id,id/);
      for (const r of body) {
        assert.equal(r.user_id, UID);
        // Wie der Trigger touch_hangar_layout: ein aelterer rev ueberschreibt keinen juengeren.
        if (rows.has(r.id) && r.rev < rows.get(r.id).rev) continue;
        rows.set(r.id, { id: r.id, rev: r.rev, deleted: r.deleted, entry: r.entry });
      }
      return { ok: true, json: async () => null };
    };
    return { rows, rest, setFail: (v) => { fail = v; } };
  };
  const lay = (id, name) => ({ id, ship: 'aegs-gladius', name, slots: { gun_nose: 'revenant' } });

  test('Schluessel: Gast hat den alten, das Konto einen eigenen Spiegel', () => {
    assert.equal(layoutKey(null), STORE_KEY);
    assert.equal(layoutKey(UID), `${STORE_KEY}.${UID}`);
    assert.equal(sessionUid({ user: { id: UID } }), UID);
    assert.equal(sessionUid({ user: { id: '../x' } }), null);
    assert.equal(sessionUid(null), null);
  });

  test('beim ersten Abgleich wandern die Gast-Layouts ins Konto und verlassen den Gastspeicher', async () => {
    const mem = memory();
    const srv = server();
    createStore(mem, () => 10).save(lay('aaaa1111', 'Gast'));
    const res = await syncLayouts({ storage: mem, uid: UID, rest: srv.rest, now: () => 20 });
    assert.equal(res.ok, true);
    assert.equal(res.migrated, 1);
    assert.equal(srv.rows.get('aaaa1111').entry.name, 'Gast');
    assert.deepEqual(createStore(mem, () => 0, STORE_KEY).list(), []);
    assert.deepEqual(createStore(mem, () => 0, layoutKey(UID)).list().map((e) => e.name), ['Gast']);
  });

  test('scheitert der Server, bleibt das Gast-Layout im Gastspeicher und nichts geht verloren', async () => {
    const mem = memory();
    const srv = server();
    srv.setFail(true);
    createStore(mem, () => 10).save(lay('aaaa1111', 'Gast'));
    const res = await syncLayouts({ storage: mem, uid: UID, rest: srv.rest, now: () => 20 });
    assert.equal(res.ok, false);
    assert.equal(createStore(mem).list().length, 1);
    srv.setFail(false);
    assert.equal((await syncLayouts({ storage: mem, uid: UID, rest: srv.rest, now: () => 30 })).ok, true);
    assert.equal(srv.rows.size, 1);
    assert.deepEqual(createStore(mem).list(), []);
  });

  test('zweites Geraet: holt die Layouts, Aenderung und Loeschen ziehen hin und her', async () => {
    const srv = server();
    const pc = memory();
    const phone = memory();
    const pcStore = createStore(pc, () => 100, layoutKey(UID));
    pcStore.save(lay('aaaa1111', 'Eins'));
    pcStore.save(lay('bbbb2222', 'Zwei'));
    await syncLayouts({ storage: pc, uid: UID, rest: srv.rest, now: () => 110 });

    const r1 = await syncLayouts({ storage: phone, uid: UID, rest: srv.rest, now: () => 120 });
    assert.equal(r1.changed, true);
    const phoneStore = createStore(phone, () => 200, layoutKey(UID));
    assert.deepEqual(phoneStore.list().map((e) => e.name).sort(), ['Eins', 'Zwei']);

    // Handy benennt um und loescht, der PC zieht nach.
    phoneStore.save({ ...phoneStore.get('aaaa1111'), name: 'Eins neu' });
    phoneStore.remove('bbbb2222');
    await syncLayouts({ storage: phone, uid: UID, rest: srv.rest, now: () => 210 });
    assert.equal(srv.rows.get('bbbb2222').deleted, true);
    assert.equal(srv.rows.get('bbbb2222').entry, null);
    const r2 = await syncLayouts({ storage: pc, uid: UID, rest: srv.rest, now: () => 220 });
    assert.equal(r2.changed, true);
    assert.deepEqual(pcStore.list().map((e) => e.name), ['Eins neu']);
    // Ein weiterer Lauf laedt das geloeschte Layout nicht wieder hoch.
    await syncLayouts({ storage: pc, uid: UID, rest: srv.rest, now: () => 230 });
    assert.equal(srv.rows.get('bbbb2222').deleted, true);
    assert.ok(!('gone' in JSON.parse(pc.getItem(layoutKey(UID)))));
  });

  test('zurueckgeholt nach dem Abgleich schlaegt den Grabstein; der juengere Stand gewinnt', async () => {
    const srv = server();
    const mem = memory();
    let t = 100;
    const store = createStore(mem, () => t, layoutKey(UID));
    const a = store.save(lay('aaaa1111', 'Eins'));
    await syncLayouts({ storage: mem, uid: UID, rest: srv.rest, now: () => t });
    t = 200;
    const gone = store.remove(a.id);
    await syncLayouts({ storage: mem, uid: UID, rest: srv.rest, now: () => t });
    t = 300;
    store.restore(gone);
    await syncLayouts({ storage: mem, uid: UID, rest: srv.rest, now: () => t });
    assert.equal(srv.rows.get('aaaa1111').deleted, false);
    assert.equal(store.get('aaaa1111').updated, 100);
    // Ein aelterer Stand auf dem Server ueberschreibt den juengeren hier nicht.
    srv.rows.set('aaaa1111', { id: 'aaaa1111', rev: 50, deleted: false, entry: { ...store.get('aaaa1111'), name: 'Alt' } });
    await syncLayouts({ storage: mem, uid: UID, rest: srv.rest, now: () => 310 });
    assert.equal(store.get('aaaa1111').name, 'Eins');
    assert.equal(srv.rows.get('aaaa1111').entry.name, 'Eins');
  });

  test('zwei Geraete gleichzeitig: der aeltere Upsert ueberschreibt den juengeren nicht, der naechste Lauf zieht nach', async () => {
    const srv = server();
    const a = memory();
    const b = memory();
    const sa = createStore(a, () => 100, layoutKey(UID));
    sa.save(lay('aaaa1111', 'A'));
    await syncLayouts({ storage: a, uid: UID, rest: srv.rest, now: () => 100 });
    await syncLayouts({ storage: b, uid: UID, rest: srv.rest, now: () => 100 });
    const sb = createStore(b, () => 300, layoutKey(UID));
    sb.save({ ...sb.get('aaaa1111'), name: 'B neu' });
    createStore(a, () => 200, layoutKey(UID)).save({ ...sa.get('aaaa1111'), name: 'A alt' });
    // B schreibt zuerst (rev 300), dann kommt A mit rev 200 an.
    await syncLayouts({ storage: b, uid: UID, rest: srv.rest, now: () => 310 });
    const gotA = await syncLayouts({ storage: a, uid: UID, rest: srv.rest, now: () => 320 });
    assert.equal(gotA.changed, true);
    assert.equal(srv.rows.get('aaaa1111').entry.name, 'B neu');
    assert.equal(sa.get('aaaa1111').name, 'B neu');
    // Auch ein verspaeteter Upsert direkt am Server bleibt wirkungslos.
    await srv.rest('POST', 'hangar_layouts?on_conflict=user_id,id', [{ user_id: UID, id: 'aaaa1111', rev: 150, deleted: true, entry: null }]);
    assert.equal(srv.rows.get('aaaa1111').deleted, false);
  });

  test('Gleichstand zwischen Layout und Grabstein: der Grabstein gewinnt auf beiden Seiten', async () => {
    const srv = server();
    const mem = memory();
    const store = createStore(mem, () => 500, layoutKey(UID));
    store.save(lay('aaaa1111', 'Eins'));
    srv.rows.set('aaaa1111', { id: 'aaaa1111', rev: 500, deleted: true, entry: null });
    await syncLayouts({ storage: mem, uid: UID, rest: srv.rest, now: () => 600 });
    assert.equal(store.get('aaaa1111'), null);
    const mem2 = memory();
    const s2 = createStore(mem2, () => 700, layoutKey(UID));
    s2.save(lay('bbbb2222', 'Zwei'));
    s2.remove('bbbb2222');
    srv.rows.set('bbbb2222', { id: 'bbbb2222', rev: 700, deleted: false, entry: { ...lay('bbbb2222', 'Zwei'), created: 1, updated: 1 } });
    await syncLayouts({ storage: mem2, uid: UID, rest: srv.rest, now: () => 800 });
    assert.equal(srv.rows.get('bbbb2222').deleted, true);
    assert.equal(s2.get('bbbb2222'), null);
  });

  test('kaputte Zeilen vom Server fallen weg, statt den Spiegel zu verderben', async () => {
    const srv = server();
    const mem = memory();
    srv.rows.set('x', { id: 'x', rev: 1, deleted: false, entry: { id: 'x' } });
    srv.rows.set('cccc3333', { id: 'cccc3333', rev: 'nope', deleted: false, entry: lay('cccc3333', 'a') });
    srv.rows.set('dddd4444', { id: 'dddd4444', rev: 5, deleted: false, entry: { ...lay('eeee5555', 'falsche id') } });
    const r = await syncLayouts({ storage: mem, uid: UID, rest: srv.rest, now: () => 10 });
    assert.equal(r.ok, true);
    assert.deepEqual(createStore(mem, () => 0, layoutKey(UID)).list(), []);
  });

  test('die Seite folgt der Sitzung: Gast schreibt in den Gastspeicher, angemeldet in den Spiegel', () => {
    const mem = memory();
    let sess = null;
    const account = { peek: () => sess, session: async () => sess, rest: async () => ({ ok: false }) };
    const acct = accountStore({ storage: mem, account, onChange() {}, win: {} });
    acct.store.save(lay('aaaa1111', 'Gast'));
    assert.equal(acct.signedIn(), false);
    assert.ok(mem.raw.has(STORE_KEY));
    sess = { user: { id: UID } };
    assert.equal(acct.signedIn(), true);
    assert.deepEqual(acct.store.list(), []);
    acct.store.save(lay('bbbb2222', 'Konto'));
    assert.ok(mem.raw.has(layoutKey(UID)));
    sess = null;
    assert.deepEqual(acct.store.list().map((e) => e.name), ['Gast']);
  });
  // Die Anzeige „In deinem Konto gespeichert" (Werkstatt, Kontoseite) liest
  // state(). Sie darf es nur sagen, wenn der letzte Abgleich jede Aenderung
  // mitnahm (Pruefung der Konto-Anzeigen, 07.11.2026).
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  test('ist die Sitzung gerade nicht nutzbar, meldet der Abgleich keinen Kontostand, der nicht stimmt', async () => {
    const mem = memory();
    const srv = server();
    let usable = true;
    const sess = { user: { id: UID } };
    const seen = [];
    const account = { peek: () => sess, session: async () => (usable ? sess : null), rest: (_sess, ...a) => srv.rest(...a) };
    const acct = accountStore({ storage: mem, account, onChange() { seen.push(acct.state()); }, win: {} });
    await acct.sync();
    assert.equal(acct.state(), 'synced', 'Voraussetzung');

    usable = false; // Refresh scheitert an 5xx oder am Netz, die Sitzung bleibt gespeichert
    acct.store.save(lay('aaaa1111', 'Neu'));
    assert.equal(acct.state(), 'pending');
    await wait(450);
    await acct.sync();
    assert.equal(srv.rows.size, 0, 'Voraussetzung: nichts kam an');
    assert.equal(acct.state(), 'error', 'nicht „gespeichert": das Layout liegt nur in diesem Browser');
    assert.equal(seen.at(-1), 'error', 'die Seite malt die Anzeige neu');

    usable = true;
    await acct.sync();
    assert.deepEqual([...srv.rows.keys()], ['aaaa1111']);
    assert.equal(acct.state(), 'synced');
  });

  test('wer speichert, waehrend ein Abgleich laeuft, sieht erst „gespeichert", wenn auch sein Layout angekommen ist', async () => {
    const mem = memory();
    const srv = server();
    const sess = { user: { id: UID } };
    let hold = null;
    const rest = async (_sess, method, ...a) => {
      if (method === 'POST' && !hold) await new Promise((r) => { hold = r; });
      return srv.rest(method, ...a);
    };
    const seen = [];
    const account = { peek: () => sess, session: async () => sess, rest };
    const acct = accountStore({ storage: mem, account, onChange() { seen.push([acct.state(), [...srv.rows.keys()].sort().join()]); }, win: {} });
    acct.store.save(lay('aaaa1111', 'Erstes'));
    const first = acct.sync(); // der Upsert von aaaa1111 haengt
    await wait(10);
    acct.store.save(lay('bbbb2222', 'Zweites'));
    await wait(450); // touched() stoesst den naechsten Abgleich an, er wartet auf den laufenden
    hold();
    await first;
    await wait(10);
    assert.deepEqual(srv.rows.has('bbbb2222'), true, 'Voraussetzung: der zweite Lauf brachte es');
    assert.deepEqual(seen.filter(([st]) => st === 'synced').map(([, rows]) => rows), ['aaaa1111,bbbb2222'],
      '„gespeichert" erst, als beide Layouts beim Server lagen');
    assert.equal(acct.state(), 'synced');
  });

  test('solange das Gespeicherte noch unterwegs ist, sagt die Anzeige nicht „gespeichert"', async () => {
    // cubic zu PR #310: zwischen dem Ablauf der 400-ms-Frist und der Antwort
    // des Servers lag die Aenderung weder im Zeitgeber noch in `again`, und
    // state() gab den VORIGEN Erfolg zurueck. Jede Neuzeichnung in diesem
    // Fenster sagte „In deinem Konto gespeichert" ueber ein Layout, dessen
    // Upsert noch lief (und scheitern konnte).
    const mem = memory();
    const srv = server();
    const sess = { user: { id: UID } };
    let hold = null;
    let halten = false;
    const rest = async (_sess, method, ...a) => {
      if (method === 'POST' && halten) { halten = false; await new Promise((r) => { hold = r; }); }
      return srv.rest(method, ...a);
    };
    const account = { peek: () => sess, session: async () => sess, rest };
    const acct = accountStore({ storage: mem, account, onChange() {}, win: {} });
    await acct.sync();
    assert.equal(acct.state(), 'synced', 'Voraussetzung');

    halten = true;
    acct.store.save(lay('aaaa1111', 'Neu'));
    await wait(450); // die Frist ist um, der Upsert haengt
    assert.equal(typeof hold, 'function', 'Voraussetzung: der Upsert laeuft');
    assert.equal(srv.rows.size, 0, 'Voraussetzung: noch nichts angekommen');
    assert.equal(acct.state(), 'pending', 'nicht „gespeichert", solange der Upsert laeuft');

    srv.setFail(true); // und er scheitert
    hold();
    await wait(10);
    assert.equal(acct.state(), 'error');

    srv.setFail(false);
    await acct.sync();
    assert.deepEqual([...srv.rows.keys()], ['aaaa1111']);
    assert.equal(acct.state(), 'synced');
  });

  test('speichert ein anderer Tab, sagt dieser Tab erst „gespeichert", wenn es im Konto liegt', async () => {
    // cubic zu PR #310 (zweiter Lauf): Tab A speichert, Tab B (Kontoseite,
    // Werkstatt) bekommt das storage-Ereignis und malte neu, sagte aber
    // weiter „gespeichert" aus SEINEM letzten Lauf. Scheitert A beim
    // Hochschicken oder schliesst vor der Frist, lag das Layout nur im
    // gemeinsamen Spiegel. Jetzt zaehlt die fremde Aenderung wie eine eigene,
    // und B bringt sie selbst hoch.
    const mem = memory();
    const srv = server();
    const sess = { user: { id: UID } };
    let aScheitert = false;
    const restA = async (_sess, method, ...a) => (method === 'POST' && aScheitert ? { ok: false, json: async () => ({}) } : srv.rest(method, ...a));
    const tabA = accountStore({ storage: mem, account: { peek: () => sess, session: async () => sess, rest: restA }, onChange() {}, win: {} });
    let ereignis = null;
    const winB = { addEventListener(typ, f) { if (typ === 'storage') ereignis = f; } };
    const seenB = [];
    const tabB = accountStore({
      storage: mem,
      account: { peek: () => sess, session: async () => sess, rest: (_sess, ...a) => srv.rest(...a) },
      onChange() { seenB.push([tabB.state(), [...srv.rows.keys()].join()]); },
      win: winB,
    });
    await tabA.sync();
    await tabB.sync();
    assert.equal(tabB.state(), 'synced', 'Voraussetzung');
    assert.equal(typeof ereignis, 'function', 'B hoert auf storage');
    ereignis({ key: 'sb-x-auth-token' });
    ereignis({ key: layoutKey(null) });
    assert.equal(tabB.state(), 'synced', 'fremde Schluessel aendern am Kontostand nichts');

    aScheitert = true;
    tabA.store.save(lay('aaaa1111', 'Aus Tab A'));
    ereignis({ key: layoutKey(UID) }); // so meldet der Browser B die Aenderung
    assert.equal(tabB.state(), 'pending', 'nicht „gespeichert": A hat noch nichts hochgeschickt');

    await wait(450); // A scheitert beim Hochschicken, B gleicht selbst ab
    await wait(20);
    assert.equal(tabA.state(), 'error', 'Voraussetzung: A brachte es nicht hoch');
    assert.deepEqual([...srv.rows.keys()], ['aaaa1111'], 'B hat es hochgebracht');
    assert.equal(tabB.state(), 'synced');
    assert.ok(seenB.filter(([st]) => st === 'synced').every(([, rows]) => rows === '' || rows === 'aaaa1111'));
    assert.deepEqual(seenB.at(-1), ['synced', 'aaaa1111'], '„gespeichert" erst, als es beim Server lag');
  });

  test('zwei Tabs schaukeln sich ueber storage-Ereignisse nicht auf', async (t) => {
    // Jeder Abgleich schreibt den Spiegel, jeder Schreibvorgang weckt den
    // anderen Tab. Wie im Browser: Ereignis nur bei geaendertem Wert, nur im
    // ANDEREN Tab, asynchron. Nach dem Speichern muss Ruhe einkehren.
    const raw = new Map();
    const hoerer = { A: null, B: null };
    let offen = true; // am Ende schliessen beide Tabs, sonst hielte ein Aufschaukeln den Lauf am Leben
    const speicher = (ich) => ({
      getItem: (k) => (raw.has(k) ? raw.get(k) : null),
      setItem(k, v) {
        v = String(v);
        if (raw.get(k) === v) return;
        raw.set(k, v);
        const anderer = hoerer[ich === 'A' ? 'B' : 'A'];
        if (anderer) setTimeout(() => { if (offen) anderer({ key: k }); }, 0);
      },
    });
    const srv = server();
    let anfragen = 0;
    const sess = { user: { id: UID } };
    const account = { peek: () => sess, session: async () => sess, rest: (_sess, ...a) => { anfragen++; return srv.rest(...a); } };
    const win = (ich) => ({ addEventListener(typ, f) { if (typ === 'storage') hoerer[ich] = f; } });
    const tabA = accountStore({ storage: speicher('A'), account, onChange() {}, win: win('A') });
    const tabB = accountStore({ storage: speicher('B'), account, onChange() {}, win: win('B') });
    try {
      await tabA.sync();
      await tabB.sync();
      tabA.store.save(lay('aaaa1111', 'Eins'));
      await wait(1500);
      const nachEinsPunktFuenf = anfragen;
      await wait(900);
      t.diagnostic(`${anfragen} Anfragen fuer Anmelden zweier Tabs und eine Speicherung`);
      assert.equal(anfragen, nachEinsPunktFuenf, `nach dem Speichern laufen weiter Abgleiche (${anfragen} Anfragen)`);
      assert.ok(anfragen <= 8, `zu viele Anfragen fuer eine Speicherung: ${anfragen}`);
      assert.deepEqual([...srv.rows.keys()], ['aaaa1111']);
      assert.equal(tabA.state(), 'synced');
      assert.equal(tabB.state(), 'synced');
    } finally {
      offen = false;
    }
  });

  test('ein Abgleich ohne eigene Aenderung laesst „gespeichert" stehen', async () => {
    // Gegenstueck: der Abgleich beim Zurueckkehren in den Tab holt nur fremde
    // Aenderungen. Was dieser Browser hatte, liegt schon im Konto; ein
    // „Synchronisiere…" bei jedem Tab-Wechsel waere Flackern ohne Inhalt.
    const mem = memory();
    const srv = server();
    const sess = { user: { id: UID } };
    let hold = null;
    let halten = false;
    const rest = async (_sess, method, ...a) => {
      if (method === 'GET' && halten) { halten = false; await new Promise((r) => { hold = r; }); }
      return srv.rest(method, ...a);
    };
    const account = { peek: () => sess, session: async () => sess, rest };
    const acct = accountStore({ storage: mem, account, onChange() {}, win: {} });
    acct.store.save(lay('aaaa1111', 'Alt'));
    await wait(450); // die Frist stoesst den Abgleich an
    await acct.sync();
    assert.deepEqual([...srv.rows.keys()], ['aaaa1111'], 'Voraussetzung');
    assert.equal(acct.state(), 'synced', 'Voraussetzung');
    halten = true;
    const lauf = acct.sync();
    await wait(10);
    assert.equal(typeof hold, 'function', 'Voraussetzung: der Abgleich laeuft');
    assert.equal(acct.state(), 'synced');
    hold();
    await lauf;
    assert.equal(acct.state(), 'synced');
  });
});

// Datenblatt des Bauteils in der Halle: der Platz eines Werts in seiner
// Klasse (Detail Pages 2.0, Richtung B). dps: die Feuerkraft der 28 Bordwaffen,
// die am 11.11.2026 in einen Slot der Groesse 3 passen; der Attrition-3
// (501,67) liegt dort auf Platz 17. Die Skizze der Item-Seite nannte Platz 16
// von 26: ihr fehlten die beiden Waffen, die es in mehreren Groessen gibt
// (Revenant Gatling 1054, Tarantula GT-870 Mark 3 455,4).
describe('Werkstatt: Platz in der Klasse', () => {
  const dps = [2041.67, 1518.75, 1054, 877.5, 853.33, 712.5, 683.63, 683.63, 562.5, 551.75, 546.75, 546.75, 545.63, 545.63, 536.67, 512.5, 501.67, 493.75, 461.71, 461.71, 455.4, 455.25, 375.67, 375, 116.25, 105, 105, 34.67];
  test('Platz 1 hat der beste Wert, gleiche Werte teilen den Platz', () => {
    assert.deepEqual(classRank(dps, 501.67), { rank: 17, of: 28, same: 0, worse: 11 });
    assert.deepEqual(classRank(dps, 683.63), { rank: 7, of: 28, same: 1, worse: 20 });
    // nach zwei Teilen auf Platz 7 kommt Platz 9, nicht 8
    assert.equal(classRank(dps, 562.5).rank, 9);
    // 455,40 und 455,25 sind zwei Plaetze: der gerundete Kennwert (455) haette sie gleichgestellt
    assert.equal(classRank(dps, 455.4).rank + 1, classRank(dps, 455.25).rank);
    assert.deepEqual(classRank([5, 9, 9, 2], 9), { rank: 1, of: 4, same: 1, worse: 2 });
  });
  test('weniger ist besser: der kleinste Wert steht vorn', () => {
    assert.deepEqual(classRank([3.85, 3.86, 2.1, 5], 2.1, true), { rank: 1, of: 4, same: 0, worse: 3 });
    assert.deepEqual(classRank([3.85, 3.86, 2.1, 5], 5, true), { rank: 4, of: 4, same: 0, worse: 0 });
    // zwei Stellen trennen, was auf eine Stelle gerundet gleichauf laege
    assert.equal(classRank([3.85, 3.86], 3.86, true).rank, 2);
    assert.ok(LOWER.has('sp.dly') && LOWER.has('sp.lkT') && LOWER.has('sp.em') && !LOWER.has('sp.regen'));
  });
  test('ohne eigenen Wert kein Platz; fremde Eintraege zaehlen nicht mit', () => {
    assert.equal(classRank([1, 2, 3], undefined), null);
    assert.equal(classRank([1, 2, 3], 7), null);
    assert.deepEqual(classRank([1, NaN, null, 3, undefined], 3), { rank: 1, of: 2, same: 0, worse: 1 });
  });
  test('Streifen: rechts ist besser, je verschiedenem Wert ein Punkt mit Anzahl', () => {
    const s = classStrip([10, 20, 20, 50]);
    assert.equal(s.x(10), 0);
    assert.equal(s.x(50), 100);
    assert.equal(s.x(20), 25);
    assert.equal(s.med, 25);
    assert.deepEqual(s.dots, [[0, 1], [25, 2], [100, 1]]);
    const low = classStrip([10, 20, 20, 50], true);
    assert.equal(low.x(10), 100);
    assert.equal(low.x(50), 0);
    assert.deepEqual(low.dots, [[0, 1], [75, 2], [100, 1]]);
  });
  test('Streifen: haben alle denselben Wert, liegt er in der Mitte; leer gibt es keinen', () => {
    assert.deepEqual(classStrip([7, 7, 7]).dots, [[50, 3]]);
    assert.equal(classStrip([7, 7, 7]).med, 50);
    assert.equal(classStrip([]), null);
  });
});
