// verify-vehicle-roles.mjs — Integritäts-/Konsistenz-Check der committeten
// Fahrzeug-Rollen-Momentaufnahme (src/data/vehicle-roles.json). Liest
// AUSSCHLIESSLICH committete Dateien — src/data/vehicle-roles.json und
// src/data/vehicles.json — und öffnet NIEMALS das Spielarchiv, damit der
// Prüfschritt ohne die 158-GB-Data.p4k läuft (wie verify-mining.mjs).
//
// Prüft die Join-Rate (ROLE-10): schlägt fehl, sobald die Zahl der gejointen
// Sätze unter den am 02.08.2026 erhobenen Stand (223 von 227) sinkt.
//
//   node scripts/verify-vehicle-roles.mjs
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const D = (n) => JSON.parse(readFileSync(resolve(__dirname, '..', 'src', 'data', n), 'utf8'));
const roles = D('vehicle-roles.json');
const veh = D('vehicles.json');

const fail = [];
const need = (cond, msg) => { if (!cond) fail.push(msg); };

// Untergrenze der Join-Rate: haelt den am 02.08.2026 gegen das echte Archiv
// erhobenen Stand fest (RESEARCH.md/05-CONTEXT.md, D-03). Darf nur nach OBEN
// wandern, sobald ein spaeterer Datamine-Lauf mehr Schiffe joint (ROLE-10) —
// NIE nach unten, ohne die Ursache zu klaeren.
// 07.10.2026: 223 -> 225 — Sabre Raven EX und S-65 Stingray neu aufgenommen
// (extract-hardpoints.mjs --add; beide fehlten wegen des zirkulaeren Katalogs).
// 11.10.2026 (4.10.2-Datenlauf): 225 -> 227 — Constellation Mk V Centaurus und Skylark neu aufgenommen (extract-hardpoints.mjs --add).
// 22.12.2026 (5.0-Datenlauf, 5.0.0-live.13468618): 227 -> 230 — sieben neu (Marauder, M60, Hyun, MFC, Raptor, Raptor Cargo, Auxilia), vier als eigene Records entfallen (600i BIS, Ballista Dunestalker/Snowblind, Reclaimer Showdown).
const MIN_MATCHED = 230;

console.log(`\n=== A) Join-Rate gegen src/data/vehicles.json ===`);
const vehIds = new Set(veh.vehicles.map((v) => v.id));
const roleIds = Object.keys(roles.vehicles);
console.log(`Katalog (vehicles.json):        ${veh.vehicles.length}`);
console.log(`Gejointe Fahrzeuge (roles):      ${roleIds.length}`);
console.log(`unmatched (roles.json):         ${roles.unmatched.length}`);
need(roleIds.length >= MIN_MATCHED, `Join-Rate ${roleIds.length} liegt unter der Untergrenze ${MIN_MATCHED} (Stand 02.08.2026) — Ursache klären, nicht die Untergrenze senken`);
need(roles.count === roleIds.length, `count (${roles.count}) stimmt nicht mit der Anzahl gejointer Sätze (${roleIds.length}) überein`);
need(roleIds.length + roles.unmatched.length === veh.vehicles.length, `Sätze (${roleIds.length}) + unmatched (${roles.unmatched.length}) ergibt nicht die Katalogzahl (${veh.vehicles.length})`);

console.log(`\n=== B) Jede gejointe id existiert im Katalog ===`);
const missingFromCatalog = roleIds.filter((id) => !vehIds.has(id));
console.log(`Sätze ohne Katalog-Eintrag: ${missingFromCatalog.length}`);
if (missingFromCatalog.length) console.log(`  ${missingFromCatalog.join(', ')}`);
need(missingFromCatalog.length === 0, `${missingFromCatalog.length} Sätze in vehicle-roles.json haben keine passende id in vehicles.json: ${missingFromCatalog.join(', ')}`);

console.log(`\n=== C) unmatched ist benannt, nicht leer, und jede id existiert im Katalog (D-03/ROLE-01) ===`);
console.log(`unmatched: ${roles.unmatched.join(', ') || '(keine)'}`);
need(Array.isArray(roles.unmatched) && roles.unmatched.length > 0, `unmatched ist leer oder fehlt — die Fehlstellen müssen benannt sein, nicht stillschweigend leer bleiben`);
const unmatchedMissing = (roles.unmatched || []).filter((id) => !vehIds.has(id));
need(unmatchedMissing.length === 0, `unmatched nennt ids, die es im Katalog gar nicht gibt: ${unmatchedMissing.join(', ')}`);

console.log(`\n=== D) Jeder Satz trägt roleKey, roleEn und careerKey ===`);
const incomplete = roleIds.filter((id) => {
  const v = roles.vehicles[id];
  return !v.roleKey || !v.roleEn || !v.careerKey;
});
console.log(`Unvollständige Sätze: ${incomplete.length}`);
if (incomplete.length) console.log(`  ${incomplete.slice(0, 20).join(', ')}`);
need(incomplete.length === 0, `${incomplete.length} Sätze haben leeres roleKey/roleEn/careerKey: ${incomplete.slice(0, 20).join(', ')}`);

console.log(`\n=== E) Kein Satz enthält einen lokalen Dateipfad ===`);
const asString = JSON.stringify(roles);
const hasPath = /[A-Za-z]:[\\/]/.test(asString) || /Star ?Citizen[\\/]/i.test(asString);
need(!hasPath, `vehicle-roles.json enthält einen lokalen Dateipfad oder eine Laufwerksangabe`);
need(typeof roles.source === 'string' && roles.source.length > 0, `source-Feld fehlt oder ist leer`);
console.log(hasPath ? 'GEFUNDEN' : 'keine Pfadangaben gefunden');

console.log(`\n=== F) 18 Rollenfamilien tragen genau den erhobenen Stand (D-05, Erhebung 02.08.2026) ===`);
// Untergrenze/Sollwert je Familie. Bei Abweichung: hier nachziehen und im
// SUMMARY dokumentieren (05-02-PLAN.md "Wenn eine nachgerechnete Zahl von der
// Tabelle abweicht") — eine Familie darf dabei NIE stillschweigend wegfallen.
// 07.10.2026: jaeger 63 -> 65 (Raven EX + Stingray, beide mediumfighter).
// 11.10.2026 (4.10.2-Datenlauf): jaeger 65 -> 66 (Skylark, snubfighter), frachttransport 35 -> 36 und
// kanonenschiff 9 -> 10 (Mk V Centaurus, "Medium Freight / Gun Ship").
// 22.12.2026 (5.0-Datenlauf): jaeger 66 -> 68 (Marauder mediumfighter, M60 interceptor), frachttransport 36 -> 37 (Raptor Cargo),
// passagiere 16 -> 15, erkundung bleibt 27 (Greycat MTC jetzt pathfinder statt passenger; 600i BIS entfallen),
// bodenkampf 11 -> 9 (Ballista Dunestalker/Snowblind entfallen), bergung 6 -> 5 (Reclaimer Showdown entfallen),
// mehrzweck 3 -> 7 (Hyun und Auxilia generalist, MFC fabrication, Raptor cleaning; s. ROLE_FAMILY).
const FAMILY_WANT = {
  jaeger: 68, frachttransport: 37, erkundung: 27, passagiere: 15, rennen: 17,
  einsteiger: 12, bodenkampf: 9, kanonenschiff: 9, medizin: 7, bomber: 6,
  truppentransport: 6, bergung: 5, abriegelung: 5, bergbau: 5, grosskampfschiff: 6,
  'daten-wissenschaft': 3, betankung: 3, mehrzweck: 7,
};
const familyCount = {};
for (const v of Object.values(roles.vehicles)) for (const f of v.families || []) familyCount[f] = (familyCount[f] || 0) + 1;
for (const [f, want] of Object.entries(FAMILY_WANT)) {
  const got = familyCount[f] || 0;
  console.log(`  ${String(got).padStart(4)}  ${f}${got !== want ? ` (Soll ${want})` : ''}`);
  need(got === want, `Familie ${f}: ${got} statt ${want}`);
}
const unknownFamilies = Object.keys(familyCount).filter((f) => !(f in FAMILY_WANT));
need(unknownFamilies.length === 0, `Familien-Slugs außerhalb der Tabelle: ${unknownFamilies.join(', ')}`);

console.log(`\n=== G) Jedes Fahrzeug traegt mindestens eine Familie und einen Beruf ===`);
const withoutFamily = roleIds.filter((id) => !(roles.vehicles[id].families || []).length);
const withoutCareer = roleIds.filter((id) => !roles.vehicles[id].careerKey);
console.log(`ohne Familie: ${withoutFamily.length}, ohne Beruf: ${withoutCareer.length}`);
need(withoutFamily.length === 0, `${withoutFamily.length} Fahrzeuge ohne Familie: ${withoutFamily.join(', ')}`);
need(withoutCareer.length === 0, `${withoutCareer.length} Fahrzeuge ohne Beruf: ${withoutCareer.join(', ')}`);

console.log(`\n=== H) Verbundrollen (D-06) tauchen mit mindestens zwei Familien auf ===`);
const ROLE_COMPOUND_KEYS = [
  'starterlightfreight', 'starterpathfinder', 'starterlightfighter', 'startermining',
  'startersalvage', 'heavyfighterbomber', 'lightfreight_mediumfighter', 'mediumfreightgunshio',
];
for (const rk of ROLE_COMPOUND_KEYS) {
  const bearers = roleIds.filter((id) => roles.vehicles[id].roleKey === rk);
  const ok = bearers.length > 0 && bearers.every((id) => (roles.vehicles[id].families || []).length >= 2);
  console.log(`  ${rk}: ${bearers.length} Fahrzeug(e)${ok ? '' : ' — FEHLT/unzureichend zerlegt'}`);
  need(bearers.length > 0, `Verbundrolle ${rk} kommt in der Momentaufnahme nicht vor`);
  need(ok, `Verbundrolle ${rk} ist bei mindestens einem Fahrzeug nicht in >=2 Familien zerlegt`);
}

console.log(`\n=== I) Signatur (D-07): genau 17 Fahrzeuge, 11 davon unter 0,80 ===`);
const withSig = roleIds.filter((id) => roles.vehicles[id].sig);
const lowSig = withSig.filter((id) => {
  const s = roles.vehicles[id].sig;
  return Math.min(s.ir ?? 1, s.em ?? 1) < 0.8;
});
console.log(`  sig-Objekt: ${withSig.length}, davon unter 0,80: ${lowSig.length}`);
// 07.10.2026: 16 -> 17 — die Raven EX traegt die Raven-Signatur (0,83, also nicht unter 0,80).
need(withSig.length === 17, `Fahrzeuge mit sig-Objekt: ${withSig.length} statt 17`);
need(lowSig.length === 11, `Fahrzeuge mit sig unter 0,80: ${lowSig.length} statt 11`);
const zeroAsNumber = roleIds.filter((id) => {
  const s = roles.vehicles[id].sig;
  return s && [s.ir, s.em, s.cs].includes(0);
});
need(zeroAsNumber.length === 0, `${zeroAsNumber.length} Fahrzeuge tragen 0 statt null in sig (0 bedeutet "nicht angegeben"): ${zeroAsNumber.join(', ')}`);

console.log(`\n=== J) Prowler Utility (Frachter mit abgesenkter Signatur) und Eclipse (Tarnkappenbomber) ===`);
const prowlerUtility = roles.vehicles['espr-prowler-utility'];
need(!!prowlerUtility, `espr-prowler-utility fehlt in der Momentaufnahme`);
if (prowlerUtility) {
  need(prowlerUtility.sig?.ir === 0.76, `espr-prowler-utility: sig.ir ist ${prowlerUtility.sig?.ir} statt 0.76`);
  need((prowlerUtility.families || []).includes('frachttransport'), `espr-prowler-utility traegt nicht die Familie frachttransport`);
}
const eclipse = roles.vehicles['aegs-eclipse'];
need(!!eclipse, `aegs-eclipse fehlt in der Momentaufnahme`);
if (eclipse) need((eclipse.families || []).includes('bomber'), `aegs-eclipse traegt nicht die Familie bomber`);

// 4.10-Datenlauf 27.08.2026: cargo 102 -> 103. Neu dabei ist die Aegis
// Hammerhead "Showdown" (aegs-hammerhead-showdown) — sie fuehrt in 4.10 einen
// InventoryContainer, den sie vorher nicht hatte. Nachgesehen, nicht vermutet:
// der Vorher-nachher-Vergleich der beiden vehicle-roles.json nennt genau ein
// hinzugekommenes und kein weggefallenes Fahrzeug. `ground` bleibt bei 37.
console.log(`\n=== K) Merkmalsleiste (D-09): genau cargo (103) und ground (37), keine weitere Kennung ===`);
const cargoIds = roleIds.filter((id) => (roles.vehicles[id].feat || []).includes('cargo'));
const groundIds = roleIds.filter((id) => (roles.vehicles[id].feat || []).includes('ground'));
console.log(`  cargo: ${cargoIds.length}, ground: ${groundIds.length}`);
// 11.10.2026 (4.10.2-Datenlauf): cargo 103 -> 104 — die Mk V Centaurus traegt ein Frachtgitter.
need(cargoIds.length === 104, `feat=cargo: ${cargoIds.length} statt 104`);
// 22.12.2026 (5.0-Datenlauf): ground 37 -> 39 (Ballista Dunestalker/Snowblind entfallen; MFC, Raptor, Raptor Cargo, Auxilia neu).
// cargo bleibt 104: 600i BIS und Reclaimer Showdown entfallen, argo-mpuv-1t ohne Fracht (hiess „MPUV Tractor“ mit 16 SCU, heisst jetzt „MPUV“ mit cargoSCU 0); Hyun, MFC, Auxilia neu.
need(groundIds.length === 39, `feat=ground: ${groundIds.length} statt 39`);
const badFeat = roleIds.filter((id) => (roles.vehicles[id].feat || []).some((f) => f !== 'cargo' && f !== 'ground'));
need(badFeat.length === 0, `Fahrzeuge mit unerwarteter Merkmalskennung: ${badFeat.join(', ')}`);

console.log(`\n=== L) Belegpflicht: sources nennt alle sieben Achsen ===`);
const sourceKeys = ['career', 'role', 'signature', 'feat.cargo', 'feat.ground', 'size', 'subType'];
const missingSources = sourceKeys.filter((k) => !roles.sources || !roles.sources[k]);
console.log(`  fehlend: ${missingSources.join(', ') || '(keine)'}`);
need(missingSources.length === 0, `sources-Kopffeld fehlt fuer: ${missingSources.join(', ')}`);

console.log(`\n=== M) Größenklasse (AttachDef.Size, Quick-Task 260802-ose): sechs Klassen tragen den erhobenen Stand ===`);
// Erhebungsstand 02.08.2026 (PLAN.md der Quick-Task, gegen das echte Archiv
// gemessen). Darf sich nur aendern, wenn ein spaeterer Datamine-Lauf die
// Ursache klaert — nicht stillschweigend nachziehen.
// 07.10.2026: Groesse 2 82 -> 84 (Raven EX + Stingray).
// 11.10.2026 (4.10.2-Datenlauf): Groesse 1 48 -> 49 (Skylark), Groesse 5 26 -> 27 (Mk V Centaurus).
// 22.12.2026 (5.0-Datenlauf): 1 49 -> 53 (M60, MFC, Raptor, Raptor Cargo), 2 84 -> 85 (Marauder), 4 21 -> 20 (Ballistas entfallen, Auxilia neu),
// 5 27 -> 28 (600i BIS entfallen, Hyun neu, Liberator jetzt 5), 6 8 -> 6 (Reclaimer Showdown entfallen, Liberator 6 -> 5).
const SIZE_WANT = { 1: 53, 2: 85, 3: 38, 4: 20, 5: 28, 6: 6 };
const sizeCount = {};
for (const v of Object.values(roles.vehicles)) if (v.size != null) sizeCount[v.size] = (sizeCount[v.size] || 0) + 1;
for (const [n, want] of Object.entries(SIZE_WANT)) {
  const got = sizeCount[n] || 0;
  console.log(`  ${String(got).padStart(4)}  Größe ${n}${got !== want ? ` (Soll ${want})` : ''}`);
  need(got === want, `Größenklasse ${n}: ${got} statt ${want}`);
}
const withoutSize = roleIds.filter((id) => roles.vehicles[id].size == null);
need(withoutSize.length === 0, `${withoutSize.length} Fahrzeuge ohne Größenklasse: ${withoutSize.join(', ')}`);

console.log(`\n=== N) SubType (AttachDef.SubType, informativ, Quick-Task 260802-ose): Katalogstand 198/27 ===`);
// SubType ist NICHT das Bodenfahrzeug-Merkmal (siehe feat.ground in Abschnitt
// K) — geprueft und bewusst nicht umgestellt, siehe SUMMARY der Quick-Task
// (Nox/Dragonfly/Pulse/X1/Hoverquad laufen bei CIG als Vehicle_Spaceship).
const subTypeCount = {};
for (const v of Object.values(roles.vehicles)) if (v.subType) subTypeCount[v.subType] = (subTypeCount[v.subType] || 0) + 1;
console.log(`  Vehicle_Spaceship: ${subTypeCount.Vehicle_Spaceship || 0}, Vehicle_GroundVehicle: ${subTypeCount.Vehicle_GroundVehicle || 0}`);
// 11.10.2026 (4.10.2-Datenlauf): 198 -> 200 (Mk V Centaurus, Skylark).
// 22.12.2026 (5.0-Datenlauf): Spaceship 200 -> 201 (600i BIS, Reclaimer Showdown entfallen; Marauder, M60, Hyun neu),
// GroundVehicle 27 -> 29 (Ballistas entfallen; MFC, Raptor, Raptor Cargo, Auxilia neu).
need((subTypeCount.Vehicle_Spaceship || 0) === 201, `SubType Vehicle_Spaceship: ${subTypeCount.Vehicle_Spaceship || 0} statt 201`);
need((subTypeCount.Vehicle_GroundVehicle || 0) === 29, `SubType Vehicle_GroundVehicle: ${subTypeCount.Vehicle_GroundVehicle || 0} statt 29`);

console.log(`\n--- Zusammenfassung: ${roleIds.length}/${veh.vehicles.length} gejointe Fahrzeuge geprüft, ${roles.unmatched.length} benannte Fehlstellen, ${fail.length} Fehlschläge ---`);
if (fail.length) {
  console.log(`\nFEHLGESCHLAGEN:`);
  for (const f of fail) console.log(`  - ${f}`);
  process.exitCode = 1;
} else {
  console.log(`\nOK — Join-Rate ${roleIds.length}/${veh.vehicles.length} liegt bei/über der Untergrenze ${MIN_MATCHED}.`);
}
