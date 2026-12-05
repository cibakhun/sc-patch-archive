// Hersteller-Regel des Item-Katalogs (29.11.2026): Kopfzeile des Spieltexts
// vor Verweis, Kopierfehler am Logo erkennen, Lackierungen vom Schiff.
// Regeln: scripts/lib/hersteller-ordnung.mjs. Die Records unten sind aus den
// Spieldaten von 4.10.3 (CL 13220821) abgeschrieben, auf das Noetige gekuerzt.
import { test } from 'node:test';
import assert from 'node:assert';
import { herstellerOrdnen, kopfHersteller, kopierteKoepfe, lackHersteller, brauchbarerName, istLackLogo, herstellerSchluessel } from '../../scripts/lib/hersteller-ordnung.mjs';

const L = (n) => `UI/SharedAssets/ManufacturerLogos/${n}_256.tif`;
const RECORDS = [
  { rec: 'AEGS', code: 'AEG', nameKey: '@manufacturer_NameAEGS', logo: L('Aegis') },
  { rec: 'FSKI', code: 'FSKI', nameKey: '@manufacturer_NameAEGS', logo: L('FirestormKinetics') },
  { rec: 'MXOX', code: 'MXOX', nameKey: '@manufacturer_NameAEGS', logo: L('Maxox') },
  { rec: 'PRAR', code: 'PRAR', nameKey: '@manufacturer_NameAEGS', logo: L('PRAR') },
  { rec: 'CRLF', code: 'CUR', nameKey: '@manufacturer_NameCRLF', logo: L('curelife') },
  { rec: 'CRLF_Medgun', code: 'CUR', nameKey: '@manufacturer_NameCRLF', logo: L('curelife') },
  { rec: 'XIAN', code: '', nameKey: '@manufacturer_NameXNAA', logo: L('Aopoa') },
  { rec: 'XNAA', code: 'XNAA', nameKey: '@manufacturer_NameXNAA', logo: L('Aopoa') },
  { rec: 'VOLT', code: '', nameKey: '@LOC_PLACEHOLDER', logo: L('LightningBoltCompany') },
  { rec: 'LBCO', code: '', nameKey: '@LOC_PLACEHOLDER', logo: L('LightningBoltCompany') },
  { rec: 'Microtech', code: 'MITE', nameKey: '@item_NameShop_CasabaOutlet', logo: L('Microtech') },
  { rec: 'MITE', code: 'MIT', nameKey: '@manufacturer_NameMITE', logo: L('Microtech') },
  { rec: 'ASD', code: 'ASD', nameKey: '@manufacturer_NameASAD', logo: L('AssociatedScienceAndDevelopment') },
  { rec: 'UNKN', code: 'UNKN', nameKey: '@manufacturer_NameUNKN', logo: L('Unknown') },
  { rec: 'GEND', code: 'GEND', nameKey: '@manufacturer_NameGEND', logo: L('GenericDrink') },
  { rec: 'ORIG', code: 'ORIG', nameKey: '@manufacturer_NameOrigin', logo: L('Origin') },
  { rec: 'RSI', code: 'RSI', nameKey: '@manufacturer_NameRSI', logo: L('RSI') },
  { rec: 'BRRA', code: 'BRRA', nameKey: '@manufacturer_NameBRRA', logo: L('BroadRabiee') },
  { rec: 'LPLT', code: 'LPLT', nameKey: '@manufacturer_NameLPLT', logo: L('LightningPower') },
  { rec: 'KLWE', code: 'KLA', nameKey: '@manufacturer_NameKLWE', logo: L('KlausWerner') },
  { rec: 'CLDA', code: 'CLDA', nameKey: '@manufacturer_NameCLDA', logo: L('Caldera') },
  { rec: 'MISC', code: 'MIS', nameKey: '@manufacturer_NameMISC', logo: L('MISC') },
  { rec: 'MRAI', code: 'MIS', nameKey: '@manufacturer_NameMRAI', logo: L('Mirai') },
  { rec: 'Paint_Avenger_Copernicus_LightBlue_Logo', code: '', nameKey: '@manufacturer_NameACAS', logo: 'UI/SharedAssets/PaintColorLogos/Paint_Avenger_ICC_Icon.tif' },
];
const INI = new Map(Object.entries({
  manufacturer_nameaegs: 'Aegis Dynamics',
  manufacturer_namemxox: 'maxOx',
  manufacturer_namecrlf: 'Curelife',
  manufacturer_namexnaa: 'Aopoa',
  manufacturer_namevolt: 'Verified Offworld Laser Technologies',
  item_nameshop_casabaoutlet: 'Casaba Outlet',
  manufacturer_namemite: 'microTech',
  manufacturer_nameasad: 'PH Associated Science and Development',
  manufacturer_nameunkn: 'Unknown',
  manufacturer_namegend: 'Consumable',
  manufacturer_nameorigin: 'Origin Jumpworks',
  manufacturer_namersi: 'Roberts Space Industries',
  manufacturer_namebrra: 'Broad & Rabiee',
  manufacturer_namelplt: 'Lightning Power Ltd.',
  manufacturer_nameklwe: 'Klaus & Werner',
  manufacturer_nameclda: 'Caldera ',
  manufacturer_namemisc: 'Musashi Industrial & Starflight Concern',
  manufacturer_namemrai: 'Mirai',
  manufacturer_nameacas: 'Ace Astrogation',
}));
// Spieltexte: FSKI meist „Firestorm“, dreimal „FireStorm“, einmal Hurston
const ITEMS = [
  ...Array(10).fill({ rec: 'FSKI', kopf: 'Firestorm Kinetics' }),
  ...Array(3).fill({ rec: 'FSKI', kopf: 'FireStorm Kinetics' }),
  { rec: 'FSKI', kopf: 'Hurston Dynamics' },
  ...Array(3).fill({ rec: 'PRAR', kopf: 'Preacher Armaments' }),
  ...Array(16).fill({ rec: 'LBCO', kopf: 'Lightning Bolt Co.' }),
  ...Array(5).fill({ rec: 'LBCO', kopf: 'Lightning Bolt Company' }),
  ...Array(6).fill({ rec: 'LBCO', kopf: 'VOLT' }),
  { rec: 'LBCO', kopf: null },
  { rec: 'MXOX', kopf: 'MaxOx' },
  { rec: 'UNKN', kopf: null },
];
const ordnung = () => herstellerOrdnen({ records: RECORDS, text: (k) => INI.get(k) ?? null, items: ITEMS });

test('Kopfzeile: Manufacturer-Zeile vorn, auch hinter einem Hinweis; Platzhalter zaehlen nicht', () => {
  assert.equal(kopfHersteller('Manufacturer: Firestorm Kinetics\\nItem Type: Missile\\nSize: 3\\n\\nText'), 'Firestorm Kinetics');
  assert.equal(kopfHersteller('ATTACHMENTS SOLD SEPARATELY!\n\nManufacturer: Greycat Industrial\nItem Type: Utility'), 'Greycat Industrial');
  assert.equal(kopfHersteller('Manufacturer: Unknown\\nSize: 1'), null);
  assert.equal(kopfHersteller('Item Type: Food\\nNDR: 20'), null);
  assert.equal(kopfHersteller(null), null);
  // Fliesstext weit hinten ist kein Kopf
  assert.equal(kopfHersteller(`${'Zeile\\n'.repeat(14)}Manufacturer: Aegis Dynamics`), null);
});

test('Kopierfehler: fremder Namensschluessel mit eigenem Logo zaehlt nicht, Geschwister mit gleichem Logo schon', () => {
  const o = ordnung();
  assert.equal(o.records.get('FSKI').name, null, 'FSKI traegt @manufacturer_NameAEGS, aber ein eigenes Logo');
  assert.equal(o.records.get('PRAR').name, null);
  assert.equal(o.records.get('MXOX').name, 'maxOx', 'MXOX hat einen eigenen Schluessel in der Sprachdatei');
  assert.equal(o.records.get('CRLF_Medgun').name, 'Curelife', 'Geschwister mit gleichem Logo behalten den Namen');
  assert.equal(o.records.get('XIAN').name, 'Aopoa');
  assert.equal(o.records.get('AEGS').name, 'Aegis Dynamics');
});

test('Platzhalter: eigener Schluessel, sonst kein Name; PH-Vorsilbe und Leerraum weg', () => {
  const o = ordnung();
  assert.equal(o.records.get('VOLT').name, 'Verified Offworld Laser Technologies');
  assert.equal(o.records.get('LBCO').name, null);
  assert.equal(o.records.get('Microtech').name, 'microTech', 'Ladenname „Casaba Outlet“ ist kein Hersteller');
  assert.equal(o.records.get('ASD').name, 'Associated Science and Development');
  assert.equal(o.records.get('UNKN').name, null);
  assert.equal(o.records.get('GEND').name, null, '„Consumable“ ist eine Gattung');
  assert.equal(o.records.get('CLDA').name, 'Caldera');
  assert.equal(o.records.get('Paint_Avenger_Copernicus_LightBlue_Logo').lack, true);
});

test('Mehrheit der Spieltexte benennt Records ohne Namen, mit der haeufigsten Schreibweise', () => {
  const o = ordnung();
  assert.deepEqual([o.records.get('FSKI').konsens.name, o.records.get('FSKI').konsens.stimmen, o.records.get('FSKI').konsens.von], ['Firestorm Kinetics', 13, 14]);
  assert.equal(o.records.get('PRAR').konsens.name, 'Preacher Armaments');
  assert.equal(o.records.get('LBCO').konsens.name, 'Lightning Bolt Co.');
});

test('Regel je Item: Kopfzeile mit bekanntem Hersteller gewinnt, Freitext ersetzt keinen brauchbaren Record', () => {
  const o = ordnung();
  const f = (rec, kopf) => { const h = o.fuerItem(rec, kopf); return h && [h.name, h.code, h.quelle]; };
  assert.deepEqual(f('FSKI', 'Firestorm Kinetics'), ['Firestorm Kinetics', 'FSKI', 'spieltext']);
  assert.deepEqual(f('FSKI', 'FireStorm Kinetics'), ['Firestorm Kinetics', 'FSKI', 'spieltext'], 'eine Schreibweise');
  assert.deepEqual(f('FSKI', null), ['Firestorm Kinetics', 'FSKI', 'mehrheit-spieltext']);
  assert.deepEqual(f('PRAR', 'Preacher Armaments'), ['Preacher Armaments', 'PRAR', 'spieltext']);
  assert.deepEqual(f('MXOX', 'MaxOx'), ['maxOx', 'MXOX', 'spieltext']);
  assert.deepEqual(f('RSI', 'Broad & Rabiee'), ['Broad & Rabiee', 'BRRA', 'spieltext'], 'Flugblatt: Kopf schlaegt Verweis');
  assert.deepEqual(f('AEGS', 'Aegis'), ['Aegis Dynamics', 'AEGS', 'spieltext'], 'eindeutiger Wortanfang');
  assert.deepEqual(f(null, 'RSI'), ['Roberts Space Industries', 'RSI', 'spieltext'], 'Kuerzel im Kopf');
  assert.deepEqual(f('LPLT', 'Lighting Power Ltd.'), ['Lightning Power Ltd.', 'LPLT', 'record'], 'Tippfehler im Kopf');
  assert.deepEqual(f('LBCO', 'VOLT'), ['Verified Offworld Laser Technologies', 'VOLT', 'spieltext']);
  assert.deepEqual(f('LBCO', 'Lightning Bolt Company'), ['Lightning Bolt Co.', 'LBCO', 'mehrheit-spieltext']);
  assert.deepEqual(f('CRLF_Medgun', 'CureLife'), ['Curelife', 'CRLF', 'spieltext'], 'Geschwister teilen ein Kuerzel');
  assert.deepEqual(f('CRLF_Medgun', null), ['Curelife', 'CRLF', 'record']);
  assert.deepEqual(f('Microtech', null), ['microTech', 'MITE', 'kein-herstellerschluessel+eigener-schluessel']);
  assert.deepEqual(f('XIAN', 'Torral Aggregate'), ['Aopoa', 'XNAA', 'record'], 'Freitext ersetzt keinen brauchbaren Record');
  assert.deepEqual(f(null, 'KE Group'), ['KE Group', null, 'spieltext-frei']);
  assert.equal(f('UNKN', 'Unknown'), null);
  assert.equal(f('GEND', null), null);
  assert.equal(f('Paint_Avenger_Copernicus_LightBlue_Logo', null), null, 'Lack-Logo ist kein Hersteller');
  assert.deepEqual(f('MISC', 'MIS'), ['Musashi Industrial & Starflight Concern', 'MISC', 'record'], 'mehrdeutiger Code MIS trifft keinen');
});

test('Verzeichnis: ein Name je Record, ohne Lack-Logos und ohne Platzhalter', () => {
  const v = ordnung().verzeichnis;
  assert.ok(!v.some((x) => /^Paint_/.test(x.rec)));
  assert.ok(!v.some((x) => !brauchbarerName(x.name)));
  assert.equal(v.find((x) => x.rec === 'FSKI').name, 'Firestorm Kinetics');
  // je Name ein Kuerzel, auch im Verzeichnis (Lackierungen holen es von hier)
  assert.equal(v.find((x) => x.rec === 'CRLF_Medgun').kuerzel, 'CRLF');
  assert.equal(v.find((x) => x.rec === 'Microtech').kuerzel, 'MITE');
  const kuerzelJeName = new Map();
  for (const x of v) {
    if (kuerzelJeName.has(x.name)) assert.equal(x.kuerzel, kuerzelJeName.get(x.name), x.name);
    kuerzelJeName.set(x.name, x.kuerzel);
  }
});

test('Lackierungen: Hersteller des Schiffs, sonst Schiffsname vorn, sonst echter Record, sonst keiner', () => {
  const verzeichnis = ordnung().verzeichnis.concat([
    // Geschwister-Record zuerst: die Lackierung bekommt trotzdem das Kuerzel des Namens
    { rec: 'ANVL_Aux', code: 'ANVL', name: 'Anvil Aerospace', kuerzel: 'ANVL' },
    { rec: 'ANVL', code: 'ANVL', name: 'Anvil Aerospace', kuerzel: 'ANVL' },
    { rec: 'BANU', code: 'BANU', name: 'Banu', kuerzel: 'BANU' },
    { rec: 'TMBL', code: 'TMBL', name: 'Tumbril Land Systems', kuerzel: 'TMBL' },
  ]);
  const fahrzeuge = new Map([
    ['aegs-avenger-titan', { id: 'aegs-avenger-titan', name: 'Avenger Titan', manufacturer: 'Aegis Dynamics', makerCode: 'AEGS' }],
    ['anvl-centurion', { id: 'anvl-centurion', name: 'HM6 Centurion', manufacturer: 'Anvil Aerospace', makerCode: 'ANVL' }],
    ['misc-freelancer', { id: 'misc-freelancer', name: 'Freelancer', manufacturer: 'Musashi Industrial and Starflight Concern', makerCode: 'MISC' }],
    ['banu-defender', { id: 'banu-defender', name: 'Defender', manufacturer: 'Banu Souli', makerCode: 'BANU' }],
    ['tmbl-nova', { id: 'tmbl-nova', name: 'Nova', manufacturer: 'Tumbril Land Systems', makerCode: 'TMBL' }],
  ]);
  const schiffeNachLack = new Map([['g-av', ['aegs-avenger-titan']], ['g-fl', ['misc-freelancer']], ['g-def', ['banu-defender']],
    ['g-zwei', ['aegs-avenger-titan', 'anvl-centurion']]]);
  const ctx = { schiffeNachLack, fahrzeuge, verzeichnis };
  const lack = (name, guid, manufacturer, manufacturerCode) => lackHersteller({ name, game: { guid, manufacturer, manufacturerCode } }, ctx);
  assert.deepEqual(lack('Avenger Copernicus Livery', 'g-av', 'Ace Astrogation', 'Paint_Avenger_Copernicus_LightBlue_Logo'), { name: 'Aegis Dynamics', code: 'AEGS', quelle: 'schiff', schiff: 'aegs-avenger-titan' });
  assert.equal(lack('Freelancer Ironclad Livery', 'g-fl', null, null).name, 'Musashi Industrial & Starflight Concern', 'Schreibweise des Katalogs');
  assert.equal(lack('Defender Harmony Livery', 'g-def', null, null).name, 'Banu', 'Code des Fahrzeugs, wenn der Name abweicht');
  assert.deepEqual(lack('Centurion Ice Storm Camo Livery', 'g-x', 'Anvil Aerospace', 'Paint_ANVL_Atlas_White_Grey_Camo_Logo'), { name: 'Anvil Aerospace', code: 'ANVL', quelle: 'schiffsname', schiff: 'anvl-centurion' });
  assert.equal(lack('Nova Badlands Livery', 'g-y', 'Ace Astrogation', 'Paint_Nova_Badlands_Tan_Logo').name, 'Tumbril Land Systems');
  assert.deepEqual(lack('300 Series Granite Paint', 'g-z', 'Origin Jumpworks', 'ORIG'), { name: 'Origin Jumpworks', code: 'ORIG', quelle: 'record' });
  assert.equal(lack('Hyun Suii Livery', 'g-h', 'Hyun Suii Livery', 'Paint_Hyun_Pink_Purple_Black_Logo'), null, 'ohne Schiff lieber keiner');
  // Lack fuer Schiffe zweier Hersteller (Review #509): Rueckfaelle nur auf einen davon, nie einen dritten
  assert.equal(lack('300 Series Granite Paint', 'g-zwei', 'Origin Jumpworks', 'ORIG'), null, 'dritter Hersteller aus dem Record');
  assert.deepEqual(lack('Granite Paint', 'g-zwei', 'Anvil Aerospace', 'ANVL'), { name: 'Anvil Aerospace', code: 'ANVL', quelle: 'record' });
  assert.equal(lack('Avenger Granite Livery', 'g-zwei', null, null).name, 'Aegis Dynamics', 'Schiffsname vorn trifft einen der beiden');
  assert.equal(lack('Nova Granite Livery', 'g-zwei', null, null), null, 'Schiffsname vorn eines dritten Herstellers');
});

test('Helfer: Schluessel, Lack-Logo, brauchbare Namen', () => {
  assert.equal(herstellerSchluessel('Klaus & Werner'), herstellerSchluessel('klaus and werner'));
  assert.ok(istLackLogo('Paint_100i_Blue_Gold_Logo'));
  assert.ok(istLackLogo('X', 'UI/SharedAssets/PaintColorLogos/x.tif'));
  assert.ok(!istLackLogo('ORIG', L('Origin')));
  for (const n of ['Unknown', 'Consumable', '@LOC_PLACEHOLDER', 'PH', '', null]) assert.ok(!brauchbarerName(n), String(n));
  assert.ok(brauchbarerName('987'));
});

test('Kopierte Texte: gleicher Name und Text, anderer Record und andere Werte — der Kopf belegt nichts', () => {
  const kopf = 'Item Type: Rocket Pod\nManufacturer: Hurston Dynamics\nSize: 3';
  const items = [
    { name: 'Jericho XL', size: 3, text: kopf, rec: 'FSKI', werte: '{"ammo":36}' },
    { name: 'Jericho XL', size: 3, text: kopf, rec: 'HRST', werte: '{"ammo":18}' },
    // dasselbe Produkt fuer verschiedene Schiffe: gleiche Werte, Kopf gilt
    { name: 'MSD-683 Missile Rack', size: 6, text: 'Manufacturer: Behring', rec: 'ANVL', werte: '{"ports":8}' },
    { name: 'MSD-683 Missile Rack', size: 6, text: 'Manufacturer: Behring', rec: 'BEHR', werte: '{"ports":8}' },
    // verschiedene Groessen sind verschiedene Modelle derselben Reihe, kein Kopierfehler
    { name: 'Revenant Gatling', size: 3, text: 'Manufacturer: Apocalypse Arms', rec: 'ANVL', werte: '{"dps":1054}' },
    { name: 'Revenant Gatling', size: 4, text: 'Manufacturer: Apocalypse Arms', rec: 'APAR', werte: '{"dps":1266}' },
    // gleicher Record, andere Werte: Sonderfassung, kein fremder Text
    { name: 'Arrester III Missile', size: 3, text: 'Manufacturer: Firestorm Kinetics', rec: 'FSKI', werte: '{"a":1}' },
    { name: 'Arrester III Missile', size: 3, text: 'Manufacturer: Firestorm Kinetics', rec: 'FSKI', werte: '{"a":2}' },
  ];
  assert.deepEqual([...kopierteKoepfe(items)].sort(), [0, 1]);
  // im Zusammenspiel: der Firestorm-Werfer bleibt beim Record (Mehrheit der FSKI-Texte)
  const o = ordnung();
  assert.equal(o.fuerItem('FSKI', null).name, 'Firestorm Kinetics');
});

test('Kuerzel: der meistgenutzte Record eines Namens, nicht ein leeres Geschwister', () => {
  // CL 13220821: TRAS traegt den Namensschluessel und das Logo von Aegis, hat
  // aber kein Item; der Code von AEGS ist „AEG“, der von TRAS „TRAS“.
  const records = [
    { rec: 'AEGS', code: 'AEG', nameKey: '@manufacturer_NameAEGS', logo: L('Aegis') },
    { rec: 'TRAS', code: 'TRAS', nameKey: '@manufacturer_NameAEGS', logo: L('Aegis') },
    { rec: 'ROO', code: 'ROO', nameKey: '@manufacturer_NameSASU', logo: L('SakuraSun') },
    { rec: 'SASU', code: 'SASU', nameKey: '@manufacturer_NameSASU', logo: L('SakuraSun') },
  ];
  const ini = new Map([['manufacturer_nameaegs', 'Aegis Dynamics'], ['manufacturer_namesasu', 'Sakura Sun']]);
  const items = [{ rec: 'AEGS' }, { rec: 'AEGS' }, { rec: 'SASU' }];
  const o = herstellerOrdnen({ records, text: (k) => ini.get(k) ?? null, items });
  assert.equal(o.fuerItem('AEGS', null).code, 'AEGS');
  assert.equal(o.fuerItem('TRAS', null).code, 'AEGS');
  assert.equal(o.fuerItem('ROO', 'Sakura Sun').code, 'SASU');
  assert.equal(o.verzeichnis.find((x) => x.rec === 'TRAS').kuerzel, 'AEGS');
});

test('Kuerzel: namenlose Records mit demselben freien Mehrheitsnamen teilen das Kuerzel des meistgenutzten', () => {
  // Review #509: ohne Vereinheitlichung bekam NMA mit Kopfzeile NMA, ohne NMB
  const records = [
    { rec: 'NMA', code: 'NMA', nameKey: '@LOC_PLACEHOLDER', logo: L('NMA') },
    { rec: 'NMB', code: 'NMB', nameKey: '@LOC_PLACEHOLDER', logo: L('NMB') },
  ];
  const items = [{ rec: 'NMA', kopf: 'Neue Marke' }, { rec: 'NMB', kopf: 'Neue Marke' }, { rec: 'NMB', kopf: 'Neue Marke' }];
  const o = herstellerOrdnen({ records, text: () => null, items });
  for (const [rec, kopf] of [['NMA', 'Neue Marke'], ['NMA', null], ['NMB', 'Neue Marke'], ['NMB', null]]) {
    assert.deepEqual([o.fuerItem(rec, kopf).name, o.fuerItem(rec, kopf).code], ['Neue Marke', 'NMB'], `${rec} ${kopf}`);
  }
  assert.deepEqual(o.verzeichnis.map((x) => x.kuerzel), ['NMB', 'NMB']);
});
