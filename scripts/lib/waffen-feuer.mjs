// waffen-feuer.mjs — was eine Waffe bei gedruecktem Abzug tut, gelesen aus
// ihrer ersten Feuerart (SCItemWeaponComponentParams.fireActions[0]).
//
// Eine Zahl je Wert, und nur dort, wo die Spieldaten genau EINE tragen
// (Krisz 29.11.2026: „bei jedem item MUSS jede datenpunkt IMMER stimmen!").
// Bis zum 29.11.2026 nahmen datamine-items und datamine-vehicles die erste
// Feuerart, die IRGENDWO im Record stand, und den Schaden einer einzelnen
// Kugel. Das gab Schrotflinten ein Achtel bis ein Zwoelftel ihres Schadens
// (Devastator 10 statt 120 je Schuss), der Prism die Kadenz ihres
// Hitze-Modus und allen Waffen mit Feuerfolge die Kadenz eines Laufs statt
// der Folge (Deadrig 50 statt 120/min, Killshot 600 statt 535/min).
//
// Regeln (die Gegenprobe rechnet sie in scripts/lib/item-feldpruefung.mjs
// unabhaengig nach):
//   - Einzel/Dauerfeuer: fireRate der Feuerart.
//   - Salve: fireRate in der Salve (wie bisher; DPS ist Salven-DPS).
//   - Bedingte Feuerart (Prism, Parallax, Fresnel): die Standard-Feuerart.
//   - Feuerfolge (Sequence, Looping): Schuesse je Durchlauf / Dauer des
//     Durchlaufs aus den Abstaenden der Eintraege. Uneindeutig, wenn ein
//     Eintrag in seiner eigenen Kadenz laenger braucht als der Durchlauf
//     (dann ist offen, welche Zahl das Spiel nimmt), wenn ein Abstand fehlt,
//     ein Eintrag selbst eine Salve oder Ladung ist, oder die Folge nicht
//     endlos laeuft (Automatically/Individually: Takt nach der Folge offen).
//     Eine Folge mit einem Eintrag ohne Abstand (Raketenwerfer) feuert in der
//     Kadenz dieses Eintrags.
//   - Laden (Charged): keine Kadenz und keine DPS — die Zeit je Schuss haengt
//     vom Spieler ab, der Schaden je nach Waffe vom Ladestand (Scourge bis
//     x300). Gezeigt werden Ladezeit und Schaden ungeladen / voll geladen.
//   - Parallel (Tripledown): alle Laeufe feuern zugleich; Schaden je Abzug
//     ist die Summe, eine Kadenz traegt der Record nicht eindeutig.
//   - Strahl, Traktor, Bergung, Heilung, Loeschen: keine Kadenz.
// Schaden je Schuss = Schaden der Munition x Kugeln (pelletCount) x
// damageMultiplier des Werfers.

const zahl = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const typ = (a) => String(a?.__type || '').replace(/^SWeaponAction|Params$/g, '');

const RUND = (v) => Math.round(v * 100) / 100;

/** Werfer (SProjectileLauncher) einer einfachen Feuerart. */
function werfer(a) {
  const lp = a?.launchParams;
  if (!lp || !/SProjectileLauncher/.test(lp.__type || '')) return null;
  return { kugeln: zahl(lp.pelletCount) || 1, faktor: zahl(lp.damageMultiplier) ?? 1 };
}

/**
 * Kadenz und Geschosse einer Feuerart.
 * @returns {{ art: string, rate: number|null, grund?: string, kugeln: number, faktor: number,
 *             laeufe: number, ladezeit?: number|null, ladeFaktor?: number|null }}
 */
export function feuerart(a) {
  const t = typ(a);
  const leer = { art: t || 'keine', rate: null, kugeln: 1, faktor: 1, laeufe: 1 };
  if (!a) return { ...leer, grund: 'keine Feuerart' };
  if (t === 'FireSingle' || t === 'FireRapid') {
    const w = werfer(a);
    return { art: t === 'FireRapid' ? 'dauer' : 'einzel', rate: zahl(a.fireRate), kugeln: w?.kugeln ?? 1, faktor: w?.faktor ?? 1, laeufe: 1, ohneWerfer: !w };
  }
  if (t === 'FireBurst') {
    const w = werfer(a);
    return { art: 'salve', rate: zahl(a.fireRate), salve: zahl(a.shotCount), kugeln: w?.kugeln ?? 1, faktor: w?.faktor ?? 1, laeufe: 1, ohneWerfer: !w };
  }
  if (t === 'DynamicCondition') {
    const innen = feuerart(a.defaultWeaponAction);
    return { ...innen, bedingt: true };
  }
  if (t === 'FireCharged') {
    const innen = feuerart(a.weaponAction);
    const mod = a.maxChargeModifier || {};
    return { ...innen, art: 'geladen', rate: null, grund: 'Ladung', ladezeit: zahl(a.chargeTime), ladeFaktor: zahl(mod.damageMultiplier) };
  }
  if (t === 'Parallel') {
    const teile = (a.weaponActions || []).filter(Boolean).map(feuerart);
    if (!teile.length) return { ...leer, grund: 'Parallel ohne Feuerart' };
    const k0 = teile[0];
    const gleich = teile.every((k) => k.kugeln === k0.kugeln && k.faktor === k0.faktor && /einzel|dauer/.test(k.art));
    // Laeufe mit verschiedenen Kugeln oder Faktoren: welcher Schaden je Schuss
    // gilt, ist offen — kein Einzelwert (uneinheitlich), auch nicht in der Huelle
    if (!gleich) return { ...leer, art: 'parallel', grund: 'Parallel uneinheitlich', uneinheitlich: true };
    return { art: 'parallel', rate: null, grund: 'Parallel ohne eindeutige Kadenz', kugeln: k0.kugeln, faktor: k0.faktor, laeufe: teile.length };
  }
  if (t === 'Sequence') {
    const e = (a.sequenceEntries || []).filter(Boolean);
    if (!e.length) return { ...leer, art: 'folge', grund: 'leere Folge' };
    const innen = e.map((x) => feuerart(x.weaponAction));
    const k0 = innen[0];
    // Eintraege mit anderen Kugeln, Faktoren oder ohne Geschoss neben einem mit,
    // oder ein Eintrag mit mehreren Laeufen: welcher Schaden je Schuss gilt, ist
    // offen (uneinheitlich, wie bei Parallel)
    const gemischt = innen.some((k) => k.uneinheitlich || k.laeufe !== 1 || k.kugeln !== k0.kugeln || k.faktor !== k0.faktor || !!k.ohneWerfer !== !!k0.ohneWerfer);
    const basis = { art: 'folge', kugeln: k0.kugeln, faktor: k0.faktor, laeufe: 1, ...(k0.ohneWerfer ? { ohneWerfer: true } : {}), ...(gemischt ? { uneinheitlich: true } : {}) };
    if (!innen.every((k) => /einzel|dauer/.test(k.art) && k.rate && k.kugeln === k0.kugeln && k.faktor === k0.faktor)) return { ...basis, rate: null, grund: 'Folge mit Salve, Ladung oder ungleichen Geschossen' };
    if (innen.some((k, i) => (zahl(e[i].repetitions) ?? 1) !== 1)) return { ...basis, rate: null, grund: 'Folge mit Wiederholungen' };
    const abstand = e.map((x) => {
      const d = zahl(x.delay);
      if (!d || d <= 0) return null;
      return x.unit === 'RPM' ? d : x.unit === 'Seconds' ? 60 / d : null;
    });
    // ein Eintrag ohne Abstand: feuert in seiner eigenen Kadenz
    if (e.length === 1 && abstand[0] == null) return { ...basis, rate: k0.rate };
    if (a.mode !== 'Looping') return { ...basis, rate: null, grund: `Folge ${a.mode || '?'}` };
    if (abstand.some((v) => v == null)) return { ...basis, rate: null, grund: 'Folge ohne Abstand' };
    const dauer = abstand.reduce((s, v) => s + 60 / v, 0); // Sekunden je Durchlauf
    // Jeder Eintrag feuert einmal je Durchlauf; braucht er in seiner eigenen
    // Kadenz laenger, ist offen, was das Spiel nimmt.
    if (innen.some((k) => 60 / k.rate > dauer * 1.000001)) return { ...basis, rate: null, grund: 'Folge schneller als ihre Laeufe' };
    return { ...basis, rate: RUND((e.length * 60) / dauer), rateGenau: (e.length * 60) / dauer };
  }
  return { ...leer, grund: t };
}

/** Die einfache Feuerart, die tatsaechlich abdrueckt (fuer Hitze, Streuung). */
export function abdrueckende(a) {
  const t = typ(a);
  if (t === 'DynamicCondition') return abdrueckende(a.defaultWeaponAction);
  if (t === 'FireCharged') return abdrueckende(a.weaponAction);
  if (t === 'Sequence') return abdrueckende((a.sequenceEntries || []).find(Boolean)?.weaponAction);
  if (t === 'Parallel') return abdrueckende((a.weaponActions || []).find(Boolean));
  return a || null;
}

/** Erste Feuerart des Waffen-Bauteils. */
export function primaerFeuerart(wc) {
  const a = (wc?.fireActions || []).find(Boolean) || null;
  // wirft: die abdrueckende Aktion verschiesst Geschosse (Strahl, Heilung,
  // Traktor nicht) — nur dann traegt die Waffe einen Schaden je Schuss
  return { ...feuerart(a), wirft: !!werfer(abdrueckende(a)) };
}

/** Schaden je Schuss ({art: wert}) aus dem Schaden je Geschoss (runden: auf 2 Stellen, fuer die Anzeige). */
export function schadenJeSchuss(proGeschoss, f, runden = true) {
  if (!proGeschoss) return null;
  const m = (f?.kugeln ?? 1) * (f?.faktor ?? 1) * (f?.laeufe ?? 1);
  const o = {};
  for (const [k, v] of Object.entries(proGeschoss)) o[k] = runden ? RUND(v * m) : v * m;
  return o;
}

/**
 * DPS nur, wo Kadenz und Schaden je Schuss eindeutig sind. Gerechnet aus dem
 * ungerundeten Schaden und der genauen Kadenz: die Bulldog traegt 17,496 je
 * Schuss (gezeigt 17,5) und macht 218,70 DPS, nicht 218,75.
 */
export function dpsAus(proGeschoss, f) {
  const rate = f?.rateGenau ?? f?.rate;
  // Eine Feuerart ohne Werfer (Strahl, Heilung, Traktor) verschiesst keine
  // Geschosse: ihr Schaden je Geschoss gilt nicht, auch wenn sie eine Kadenz hat
  if (!proGeschoss || !rate || f?.ohneWerfer || f?.uneinheitlich) return null;
  const s = Object.values(schadenJeSchuss(proGeschoss, f, false)).reduce((a, b) => a + b, 0);
  return s > 0 ? RUND((s * rate) / 60) : null;
}
