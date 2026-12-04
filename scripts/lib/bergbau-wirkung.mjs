// bergbau-wirkung.mjs — was ein Bergbau-Modul oder -Gadget am Laser und am
// Gestein aendert, gelesen aus seinen Modifikatoren (nicht aus Name oder Text).
//
// Krisz 03.12.2026: Die Items-Werkbank soll Bergbau-Module danach filtern,
// wofuer sie da sind (Rieger: Bergbaulaser-Leistung, Focus: optimales
// Aufladungsfenster, andere: Leistung des Abbaustrahls). Jede Wirkung kommt
// aus den Spieldaten, mit Vorzeichen; ein Modul mit mehreren Wirkungen steht
// unter jeder.
//
// Quelle: EntityComponentAttachableModifierParams.modifiers[] des Records.
//   ItemWeaponModifiersParams        weaponStats.damageMultiplier; fireActionIndex
//                                    0 = Bergbaulaser, 1 = Abbaustrahl (Extraktion)
//   ItemMiningModifierParams         (Module) und
//   ItemMineableRockModifierParams   (Gadgets): MiningLaserModifier.<feld> =
//                                    { FloatModifierMultiplicative | FloatModifierAdditive, value }
//   MiningFilterItemModifierParams   filterParams.filterModifier.value: der Anteil
//                                    inerten Materials sinkt um value Prozent
//   ItemWeaponBeamVFXParams          nur Aussehen des Strahls
// Alles andere (ein weiterer Modifikator, ein Waffenwert ausser dem
// Schadensfaktor, isOptimalRateGood false, ein unbekannter Modifikatortyp)
// landet in `offen` und wird NICHT gezeigt: der Datenlauf meldet es, und
// verify:bergbau-wirkung reisst, bis jemand die Lesart nachgetragen hat.
//
// Richtung (welches Vorzeichen dem Bergmann hilft): belegt durch die
// Spieltexte selbst. Jede englische Beschreibung nennt erst die Vorteile,
// nach einer Leerzeile die Nachteile; verify:bergbau-wirkung haelt jede
// Wirkung gegen den Block, in dem das Spiel sie nennt. Dazu traegt jeder
// Record isOptimalRateGood = true (eine hoehere optimale Aufladungsrate hilft).
//
// Werte in Prozent gegenueber dem Grundwert (+15 = 15 % mehr), auf zwei
// Stellen gerundet. Ein additiver Modifikator (ROC-Modul: +20 auf die
// optimale Aufladungsrate) hat keine belegte Einheit und steht getrennt in
// `bergbauPlus`, ohne Prozentzeichen.
//
// Keine Abhaengigkeiten, kein Netz: laeuft im Datenlauf, im Nachziehen, im
// Bau (Werkbank, Datenblatt) und im Tor.

/**
 * Die Wirkungen in der Folge, in der Datenblatt, Werkbank und Filter sie
 * zeigen. richtung: +1 = mehr ist besser, -1 = weniger ist besser.
 * zeile: Schluessel des Datenblatt-Labels (src/i18n/itemText.ts),
 * kurz: Schluessel des kurzen Labels (Karte), filter: Schluessel des
 * Filter-Chips („Bergbaulaser stärker").
 * kopf: Zeilen im Kopf der Spielbeschreibung, die denselben Wert nennen.
 */
// Als Konstante notiert, damit TypeScript die Schluessel kennt: src/lib/items.ts
// leitet BergbauWirkung daraus ab, statt sie ein zweites Mal aufzuzaehlen (cubic zu PR #532).
export const WIRKUNGEN = /** @type {const} */ ([
  { k: 'laserPower', richtung: 1, feld: null, kopf: /^\s*(?:Mining Laser Power|Bergbaulaser-?Leistung)\s*:/i },
  { k: 'extractionPower', richtung: 1, feld: null, kopf: /^\s*(?:Extraction Laser Power|Abbaustrahl-?Leistung)\s*:/i },
  { k: 'chargeWindow', richtung: 1, feld: 'optimalChargeWindowSizeModifier', kopf: /^\s*(?:Optimal Charge Window Size|Optimal Charge Window|Optimales Aufladungsfenster)\s*:/i },
  { k: 'chargeRate', richtung: 1, feld: 'optimalChargeWindowRateModifier', kopf: /^\s*(?:Optimal Charge Window Rate|Optimal Charge Rate|Optimale Aufladungsrate)\s*:/i },
  { k: 'resistance', richtung: -1, feld: 'resistanceModifier', kopf: /^\s*(?:Resistance|Widerstand)\s*:/i },
  { k: 'instability', richtung: -1, feld: 'laserInstability', kopf: /^\s*(?:Laser Instability|Instability|Instabilität)\s*:/i },
  { k: 'overcharge', richtung: -1, feld: 'catastrophicChargeWindowRateModifier', kopf: /^\s*(?:Catastrophic Charge Rate|Overcharge Rate|Überladungsrate)\s*:/i },
  { k: 'shatter', richtung: -1, feld: 'shatterdamageModifier', kopf: /^\s*(?:Shatter Damage|Splitterschaden)\s*:/i },
  { k: 'inert', richtung: -1, feld: null, kopf: /^\s*(?:Inert Material Level|Inertes Material)\s*:/i },
  { k: 'cluster', richtung: 1, feld: 'clusterFactorModifier', kopf: /^\s*(?:Cluster Modifier|Cluster Factor|Clusterfaktor)\s*:/i },
]).map((w) => ({ ...w, zeile: `statMin_${w.k}`, kurz: `minKurz_${w.k}`, filter: `minFilter_${w.k}` }));

export const WIRKUNG = Object.fromEntries(WIRKUNGEN.map((w) => [w.k, w]));

/** Wirkdauer und Einsaetze aktiver Module (Kopfzeilen „Duration" und „Uses"). */
export const KOPF_EINSATZ = [
  { wert: 'modDuration', muster: /^\s*(?:Duration|Dauer)\s*:/i },
  { wert: 'modUses', muster: /^\s*(?:Uses|Verwendungen)\s*:/i },
];

const zahl = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const rund = (v) => Math.round(v * 100) / 100 || 0;

const NUR_AUSSEHEN = /^ItemWeaponBeamVFXParams$/;
const GESTEIN = /^Item(?:Mining|MineableRock)ModifierParams$/;
const FELD_ZU = Object.fromEntries(WIRKUNGEN.filter((w) => w.feld).map((w) => [w.feld, w.k]));

/**
 * Waffenwerte, die ein Bergbau-Modul neben dem Schadensfaktor nicht aendern darf,
 * auch in verschachtelten Werten (recoilModifier bis in seine Vektoren,
 * spreadModifier, regenModifier, tractorModifier, salvageModifier).
 * Neutral ist 0 fuer Zaehl- und Summenwerte (ADDITIV), sonst 1. Gemessen am
 * 03.12.2026 (CL 13220821) ueber alle Bergbau-Module und -Gadgets: 125 Werte
 * stehen auf 1, genau die fuenf ADDITIV-Werte auf 0, Schalter auf false;
 * abweichende salvageModifier tragen nur die fuenf Scraper-Module
 * (SalvageModifier, hier nicht gelesen). Ein neuer Wert mit anderem
 * Neutralwert landet in `offen`, statt still durchzugehen.
 */
const ADDITIV = /^(?:fireRate|pellets|burstShots|ammoCost|additive\w*)$/;
function fremdeWaffenwerte(ws, pfad = '') {
  const aus = [];
  for (const [k, v] of Object.entries(ws || {})) {
    if ((!pfad && k === 'damageMultiplier') || v == null || k === '__type') continue;
    const name = pfad + k;
    if (typeof v === 'boolean') { if (v) aus.push(name); continue; }
    if (typeof v === 'object') { aus.push(...fremdeWaffenwerte(v, `${name}.`)); continue; }
    const neutral = ADDITIV.test(k) ? 0 : 1;
    if (zahl(v) == null || Math.abs(v - neutral) > 1e-6) aus.push(name);
  }
  return aus;
}

/**
 * Wirkungen eines Bergbau-Moduls oder -Gadgets.
 * @param {object|null} komp  die Komponente EntityComponentAttachableModifierParams
 *                            (aus db.readRecord oder dem Rohauszug)
 * @returns {{ bergbau: Record<string, number>|null, bergbauPlus: Record<string, number>|null,
 *             modDuration: number|null, modUses: number|null, offen: string[] }}
 */
export function bergbauAus(komp) {
  const out = { bergbau: null, bergbauPlus: null, modDuration: null, modUses: null, offen: [] };
  if (!komp || !Array.isArray(komp.modifiers)) return out;
  const prozent = {};
  const plus = {};
  const dauern = new Set();
  const setze = (ziel, k, v) => {
    if (v == null || Math.abs(v) < 1e-6) return;
    if (ziel[k] != null) { out.offen.push(`${k} doppelt`); return; }
    ziel[k] = rund(v);
  };
  for (const m of komp.modifiers) {
    if (!m) continue;
    const typ = String(m.__type || '');
    if (NUR_AUSSEHEN.test(typ)) continue;
    const lt = m.modifierLifetime;
    if (lt && zahl(lt.lifetime) != null) dauern.add(lt.lifetime);
    else if (lt) out.offen.push(`Lebensdauer ${lt.__type || '?'}`);
    if (typ === 'ItemWeaponModifiersParams') {
      const ws = m.weaponModifier?.weaponStats;
      const fremd = fremdeWaffenwerte(ws);
      if (fremd.length) out.offen.push(`Waffenwerte ${fremd.join(', ')}`);
      const f = zahl(ws?.damageMultiplier);
      if (f == null) continue;
      const k = m.fireActionIndex === 0 ? 'laserPower' : m.fireActionIndex === 1 ? 'extractionPower' : null;
      if (!k) { if (Math.abs(f - 1) > 1e-6) out.offen.push(`Feuerart ${m.fireActionIndex}`); continue; }
      setze(prozent, k, (f - 1) * 100);
    } else if (GESTEIN.test(typ)) {
      const ml = m.MiningLaserModifier || {};
      if (ml.isOptimalRateGood !== true) out.offen.push('isOptimalRateGood nicht true');
      for (const [feld, v] of Object.entries(ml)) {
        if (feld === 'isOptimalRateGood' || v == null) continue;
        const k = FELD_ZU[feld];
        if (!k) { out.offen.push(`Feld ${feld}`); continue; }
        const art = String(v.__type || '');
        if (art === 'FloatModifierMultiplicative') setze(prozent, k, zahl(v.value));
        else if (art === 'FloatModifierAdditive') setze(plus, k, zahl(v.value));
        else out.offen.push(`${feld} als ${art || typeof v}`);
      }
    } else if (typ === 'MiningFilterItemModifierParams') {
      // filterModifier: null ist die ausdrueckliche Angabe „kein Filter“ (25 von
      // 31 Modulen); fehlt der Schluessel oder filterParams, ist die Form unbekannt.
      if (!m.filterParams || !('filterModifier' in m.filterParams)) { out.offen.push('Filter ohne filterModifier'); continue; }
      const fm = m.filterParams.filterModifier;
      if (fm === null) continue;
      if (fm.__type !== 'FloatModifierMultiplicative') { out.offen.push(`Filter als ${fm.__type}`); continue; }
      const v = zahl(fm.value);
      if (v != null) setze(prozent, 'inert', -v);
    } else {
      out.offen.push(`Modifikator ${typ || '?'}`);
    }
  }
  const ordne = (o) => {
    const ks = WIRKUNGEN.map((w) => w.k).filter((k) => o[k] != null);
    return ks.length ? Object.fromEntries(ks.map((k) => [k, o[k]])) : null;
  };
  out.bergbau = ordne(prozent);
  out.bergbauPlus = ordne(plus);
  // Wirkdauer und Einsaetze nur bei Modulen, die man ausloest und die etwas
  // bewirken (die Vorlage „Mining Modules" traegt 3 Einsaetze und keine
  // Wirkung), und nur, wo alle Modifikatoren dieselbe Dauer tragen
  if (komp.activationMethod === 'ActivateOnDemand' && (out.bergbau || out.bergbauPlus)) {
    if (dauern.size === 1) { const d = [...dauern][0]; if (d > 0) out.modDuration = rund(d); }
    else if (dauern.size > 1) out.offen.push(`Dauern ${[...dauern].join('/')}`);
    const c = zahl(komp.charges);
    if (c != null && c > 0) out.modUses = c;
  }
  return out;
}

/** Hilft dieser Wert (in dieser Wirkung) dem Bergmann? */
export const verbessert = (k, v) => !!WIRKUNG[k] && typeof v === 'number' && v * WIRKUNG[k].richtung > 0;

/** Kopfzeilen, die einen Wert doppeln, den die Seite zeigt: { wert: 'bergbau.laserPower', muster }. */
export const KOPF_BERGBAU = [
  ...WIRKUNGEN.map((w) => ({ wert: `bergbau.${w.k}`, plus: `bergbauPlus.${w.k}`, muster: w.kopf })),
  ...KOPF_EINSATZ,
];

/** Zahlen der Kopfzeilen („Schluessel: Wert" vor dem ersten Prosasatz), sortiert. */
export function kopfZahlen(text) {
  const out = [];
  for (const z of String(text || '').split('\n')) {
    if (!z.trim()) continue;
    const m = /^\s*[^:\n]{2,40}:\s*([+\-−–]?)\s*(\d+(?:[.,]\d+)?)/.exec(z);
    if (!m) { if (/[.!?]\s*$/.test(z.trim()) || z.trim().length > 60) break; continue; }
    out.push(`${m[1] && m[1] !== '+' ? '-' : ''}${m[2].replace(',', '.')}`);
  }
  return out.sort();
}

/**
 * Die deutsche Beschreibung eines Bergbau-Moduls oder -Gadgets ist veraltet,
 * wenn ihr Kopf andere Zahlen nennt als der englische: Gemessen am 03.12.2026
 * (CL 13220821) gilt das fuer alle 32 Module und Gadgets mit deutschem Text
 * (BoreMax deutsch: Widerstand −75 %, englisch und Spieldaten: Instabilitaet
 * −70 %, Cluster +30 %, Widerstand +10 %). Dann faellt der deutsche Text weg,
 * und die Seite zeigt den englischen — sonst stuenden Zahlen da, die das
 * Spiel nicht mehr anwendet.
 */
export function uebersetzungVeraltet(desc, descDe) {
  if (!desc || !descDe) return false;
  const de = kopfZahlen(descDe);
  return de.length > 0 && de.join('|') !== kopfZahlen(desc).join('|');
}
