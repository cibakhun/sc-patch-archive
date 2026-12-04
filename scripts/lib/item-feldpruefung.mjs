// item-feldpruefung.mjs — jeder Spielwert des Item-Katalogs gegen seinen Record.
//
// Eingabe: der Katalog (assets/universal-items.json) und der Rohauszug aus
// scripts/lib/item-rohwerte.mjs. Ausgabe: je Feld, wie viele Werte geprueft
// wurden, wie viele stimmen, welche abweichen, welche der Katalog fuehrt, ohne
// dass das Spiel sie traegt (unbelegt), und welche das Spiel traegt, ohne dass
// der Katalog sie zeigt (Datenluecke).
//
// Die Erwartung je Feld wird HIER aus den rohen Bausteinen gerechnet, ohne die
// Helfer des Datenlaufs (scripts/datamine-items.mjs). Wo beide dasselbe tun,
// ist das gewollt; wo sie sich unterscheiden, ist genau das der Befund.
//
// Krisz 29.11.2026: „bei jedem item MUSS jede datenpunkt IMMER stimmen!"

import { katalogName } from './item-namen-aliase.mjs';
import { namensHerkunft, ausnahmeFuer, AUSNAHMEN as NAMENS_AUSNAHMEN } from './namens-schluessel.mjs';
import { nichtSpieler } from './record-art.mjs';
import { herstellerSchluessel } from './hersteller-ordnung.mjs';
import { WERTE_STELLEN, WERTE_OHNE } from './item-ausfuehrung.mjs';
// Nur die Richtung (welches Vorzeichen hilft) als Regel, die hier gegen die
// Spieltexte gehalten wird; die Werte rechnet bergbauSoll() unten selbst.
import { WIRKUNG, WIRKUNGEN, KOPF_BERGBAU } from './bergbau-wirkung.mjs';

/* ---------------- kleine Helfer ---------------- */
const findeTypen = (o, rx, hits = []) => {
  if (!o || typeof o !== 'object') return hits;
  if (o.__type && rx.test(o.__type)) hits.push(o);
  for (const v of Object.values(o)) if (v && typeof v === 'object') findeTypen(v, rx, hits);
  return hits;
};
const erstes = (o, rx) => findeTypen(o, rx)[0] || null;
const zahl = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
// Katalogwerte sind auf 2 (teils 0, 3, 4 oder 6) Nachkommastellen gerundet:
// erlaubt ist nur der Rundungsfehler dieser Stelle, unabhaengig von der Groesse
// des Werts. Eine relative Toleranz (erst 1e-4, dann 1e-6) liess bei grossen
// Werten ganze Einheiten durch (1.000.001 gegen 1.000.000) und wurde von keiner
// einzigen Pruefung gebraucht: ohne sie gleich viele Treffer (CodeRabbit zu
// PR #516).
const gleichZahl = (a, b, stellen = 2) => {
  if (a == null || b == null) return a == null && b == null;
  return Math.abs(a - b) <= 0.51 * 10 ** -stellen;
};
// Nachkommastellen, auf die der Katalog ein Feld rundet (Rest: 2)
// (WERTE_STELLEN, scripts/lib/item-ausfuehrung.mjs: dieselben Stellen trennen dort die Ausfuehrungen)
const STELLEN = WERTE_STELLEN;
const BAD_LOC = /^@|^PH$|PLACEHOLDER|LOC_EMPTY|\[PH\]|TRANSLATION NOT FOUND/;
const textOk = (t) => (t && !BAD_LOC.test(t) ? t : null);
const roh2text = (s) => (s ? s.replace(/\\n/g, '\n').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').trim() : null);

/** Form einer Kopfzeile „Schluessel: Wert" (wie kopfzeilen unten). */
const KOPFFORM = /^\s*[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß .()/-]{0,40}?\s*:/;
// Kopfzeilen, die die Seite weglassen darf, weil sie den Wert strukturiert
// zeigt: nur diese Schluessel, und nur im Kopf vor dem ersten Prosasatz.
// Gezaehlt am Rohauszug von 13220821 (24.535 weggelassene Zeilen, keine mit
// einem anderen Schluessel); eine Prosazeile mit Doppelpunkt („Note: …")
// muss auf der Seite stehen (cubic zu PR #516). „tem Type" schreibt das Spiel so.
const KOPF_WEGLASSBAR = new Set([
  'item type', 'tem type', 'type', 'manufacturer', 'size', 'class', 'grade', 'temp. rating', 'damage reduction',
  'radiation protection', 'radiation scrub rate', 'carrying capacity', 'rate of fire', 'magazine size', 'battery size',
  'rockets', 'effects', 'effect', 'ndr', 'tracking signal',
  // Halter: Plaetze stehen strukturiert daneben (stats.ordnance)
  'missiles', 'missile', 'torpedoes', 'torpedo', 'bombs', 'bomb',
  'gegenstand', 'art', 'hersteller', 'größe', 'klasse', 'stufe', 'temperatureignung', 'schadensreduktion',
  'strahlenschutz', 'strahlungsabbaurate', 'tragekapazität', 'feuerrate', 'magazingröße', 'batteriegröße',
  'raketen', 'effekte', 'ndw', 'torpedos', 'bomben', 'verfolgungssignal',
]);
const kopfSchluessel = (z) => { const m = /^\s*([^:\n]{1,40}?)\s*:/.exec(z); return m ? m[1].trim().toLowerCase() : null; };
// Bergbau-Module und -Gadgets: Kopfzeilen, deren Wert die Seite unter
// stats.bergbau / bergbauPlus / modDuration / modUses zeigt. Weglassbar nur,
// wenn das Item diesen Wert auch fuehrt. Dieselben Muster wie der Datenlauf
// (KOPF_BERGBAU in bergbau-wirkung.mjs, mit allen Wortlauten in beiden
// Sprachen): eine eigene Liste hier kannte nur die englischen Schluessel und
// hielt eine Zeile, die der Datenlauf zu Recht nimmt („Bergbaulaser-Leistung:"),
// fuer fehlend (cubic zu PR #532).
const unterPfad = (o, pfad) => pfad.split('.').reduce((x, k) => (x && typeof x === 'object' ? x[k] : undefined), o);
const bergbauGezeigt = (z, st) => !!st && KOPF_BERGBAU.some((r) => r.muster.test(z) && [r.wert, r.plus].some((pf) => pf && unterPfad(st, pf) != null));
// Zahlen der „Schluessel: Zahl"-Zeilen eines Texts, als Kennung (sortiert)
const kopfZahlKennung = (t) => (roh2text(t) || '').split('\n')
  .map((z) => /^\s*[^:\n]{2,40}:\s*([+\-\u2212\u2013]?)\s*(\d+(?:[.,]\d+)?)/.exec(z)).filter(Boolean)
  .map((m) => (m[1] && m[1] !== '+' ? '-' : '') + m[2].replace(',', '.')).sort().join('|');
// Herstellerzeile ohne Doppelpunkt („Hersteller Lightning Power Ltd.") und
// Hinweis in Grossbuchstaben („ATTACHMENTS SOLD SEPARATELY!") gehoeren zum Kopf
// „Größe 3" ohne Doppelpunkt vor „Raketen: 4 (Gr. 1)" (MSD-341, MSD-423 DE): ebenso Kopf
const KOPF_OHNE_DP = /^(?:(?:Manufacturer|Hersteller)\s+\S[^:]{0,60}|(?:Size|Größe)\s+S?\d+\s*)$/;
const KOPF_HINWEIS = /^[A-ZÄÖÜ0-9][A-ZÄÖÜ0-9 !,.'’&-]{2,60}$/;
/** Kopfzeilen „Schluessel: Wert" der Spielbeschreibung (das, was das Spiel im Inventar zeigt). */
export function kopfzeilen(text) {
  const out = new Map();
  for (const z of (roh2text(text) || '').split('\n')) {
    const m = /^\s*([A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß .()/-]{0,40}?)\s*:\s*(.+?)\s*$/.exec(z);
    if (m && !out.has(m[1].toLowerCase())) out.set(m[1].toLowerCase(), m[2]);
  }
  return out;
}

/* ---------------- Rohwerte eines Records ---------------- */
function kontext(roh, gid) {
  const x = roh.items[gid];
  if (!x || x.fehler) return null;
  const komp = (rx) => x.komponenten.find((k) => rx.test(k.__type || '')) || null;
  const neben = (ref) => (ref && ref.__ref ? roh.neben[ref.__ref]?.wert ?? null : null);
  const att = komp(/^SAttachableComponentParams$/)?.AttachDef || null;
  return { x, komp, neben, att };
}

// Feuerart der ersten Aktion: was das Spiel bei gedruecktem Abzug tut.
function primaerAktion(wc) {
  const fa = (wc?.fireActions || []).filter(Boolean);
  return fa[0] || null;
}
const art = (a) => String(a?.__type || '').replace(/^SWeaponAction|Params$/g, '');
/** Die einfache Aktion, die abdrueckt: Standard der bedingten, Inhalt der geladenen, erster Eintrag der Folge. */
function abzug(a) {
  switch (art(a)) {
    case 'DynamicCondition': return abzug(a.defaultWeaponAction);
    case 'FireCharged': return abzug(a.weaponAction);
    case 'Sequence': return abzug((a.sequenceEntries || []).filter(Boolean)[0]?.weaponAction);
    case 'Parallel': return abzug((a.weaponActions || []).filter(Boolean)[0]);
    default: return a || null;
  }
}
/**
 * Kadenz einer Aktion in Schuss/min, nur wo die Daten genau eine Zahl tragen.
 * Unabhaengig nachgerechnet zu scripts/lib/waffen-feuer.mjs (dieselbe Regel,
 * anders geschrieben): Folge = Schuesse je Durchlauf / Dauer des Durchlaufs.
 */
export function kadenz(a) {
  if (!a) return { rate: null, art: 'keine' };
  const t = art(a);
  if (t === 'FireSingle' || t === 'FireRapid') return { rate: zahl(a.fireRate), art: t === 'FireRapid' ? 'rapid' : 'single' };
  if (t === 'FireBurst') return { rate: zahl(a.fireRate), art: 'burst', schuesse: zahl(a.shotCount), pause: zahl(a.cooldownTime) };
  if (t === 'FireCharged') {
    // Laeufe mit ungleichem Schaden bleiben auch unter der Ladung offen;
    // gleiche Laeufe feuern auch geladen zugleich (Schaden je Abzug = Summe)
    const innen = kadenz(a.weaponAction);
    return { rate: null, art: 'geladen', ladezeit: zahl(a.chargeTime), ladeFaktor: zahl(a.maxChargeModifier?.damageMultiplier), ...(innen.laeufe ? { laeufe: innen.laeufe } : {}), ...(innen.uneinheitlich ? { uneinheitlich: true } : {}) };
  }
  if (t === 'DynamicCondition') return { ...kadenz(a.defaultWeaponAction), dynamisch: true };
  if (t === 'Parallel') {
    const teile = (a.weaponActions || []).filter(Boolean);
    // Laeufe mit verschiedenen Kugeln oder Faktoren (oder keine einfachen
    // Schuesse): kein eindeutiger Schaden je Schuss
    const ws = teile.map((x) => werfer(x) ?? { kugeln: 1, faktor: 1 });
    // einfache Schuesse auch unter einer Bedingung (wie feuerart in waffen-feuer.mjs)
    const einheitlich = teile.length > 0 && teile.every((x) => /^(single|rapid)$/.test(kadenz(x).art)) && ws.every((w) => w.kugeln === ws[0].kugeln && w.faktor === ws[0].faktor);
    return { rate: null, art: 'parallel', laeufe: teile.length, ...(einheitlich ? {} : { uneinheitlich: true }) };
  }
  if (t === 'Sequence') {
    const e = (a.sequenceEntries || []).filter(Boolean);
    if (!e.length) return { rate: null, art: 'folge-leer' };
    const inner = e.map((x) => kadenz(x.weaponAction));
    const sek = e.map((x) => { const d = zahl(x.delay); if (!(d > 0)) return null; return x.unit === 'RPM' ? 60 / d : x.unit === 'Seconds' ? d : null; });
    // Eintraege mit anderen Kugeln, Faktoren oder ohne Geschoss neben einem mit,
    // oder ein Eintrag mit mehreren Laeufen: kein eindeutiger Schaden je Schuss
    const ws = e.map((x) => werfer(x.weaponAction));
    const gemischt = inner.some((k) => k.uneinheitlich || (k.laeufe ?? 1) !== 1) || ws.some((w) => !w !== !ws[0] || (w && ws[0] && (w.kugeln !== ws[0].kugeln || w.faktor !== ws[0].faktor)));
    const info = { art: 'folge-uneindeutig', modus: a.mode, innen: inner.map((k) => `${k.art}@${k.rate}`), sek, ...(gemischt ? { uneinheitlich: true } : {}) };
    if (!inner.every((k) => (k.art === 'single' || k.art === 'rapid') && k.rate)) return { rate: null, ...info };
    // ungleiche Geschosse (Kugeln, Faktor; ohne Werfer zaehlt wie ein Geschoss): keine Kadenz, wie in waffen-feuer.mjs
    const wk = ws.map((w) => w ?? { kugeln: 1, faktor: 1 });
    if (wk.some((w) => w.kugeln !== wk[0].kugeln || w.faktor !== wk[0].faktor)) return { rate: null, ...info };
    // Wiederholungen vor der Einzel-Regel: ein Eintrag, der zweimal feuert, hat keine eigene Kadenz
    if (e.some((x) => (zahl(x.repetitions) ?? 1) !== 1)) return { rate: null, ...info };
    if (e.length === 1 && sek[0] == null) return { rate: inner[0].rate, art: 'folge', eintraege: 1, ...(gemischt ? { uneinheitlich: true } : {}) };
    if (a.mode !== 'Looping' || sek.some((v) => v == null)) return { rate: null, ...info };
    let dauer = 0;
    for (const v of sek) dauer += v;
    // Ein Lauf, der in seiner eigenen Kadenz laenger braucht als der Durchlauf: offen
    for (const k of inner) if (60 / k.rate > dauer + 1e-6) return { rate: null, ...info };
    return { rate: (e.length * 60) / dauer, art: 'folge', eintraege: e.length, ...(gemischt ? { uneinheitlich: true } : {}) };
  }
  return { rate: null, art: t };
}
/** Startpunkt der Geschosse: Kugeln je Schuss und Schadensfaktor der abdrueckenden Aktion. */
function werfer(a) {
  const lp = abzug(a)?.launchParams;
  if (!lp || !/^SProjectileLauncher$/.test(lp.__type || '')) return null;
  return { kugeln: zahl(lp.pelletCount) || 1, faktor: zahl(lp.damageMultiplier) ?? 1 };
}
const SCHADEN = { physical: 'DamagePhysical', energy: 'DamageEnergy', distortion: 'DamageDistortion', thermal: 'DamageThermal', biochemical: 'DamageBiochemical', stun: 'DamageStun' };
function schadenAus(di) {
  if (!di || typeof di !== 'object') return null;
  const d = {};
  for (const [k, f] of Object.entries(SCHADEN)) { const v = zahl(di[f]); if (v && v > 0.001) d[k] = v; }
  return Object.keys(d).length ? d : null;
}
/** Schaden je Geschoss aus dem Munitions-Record: Treffer, sonst Detonation; beides getrennt, wenn beides traegt. */
function munitionsSchaden(ammo) {
  if (!ammo) return { treffer: null, explosion: null, radius: null };
  const pp = ammo.projectileParams || erstes(ammo, /BulletProjectileParams|SProjectileParams/);
  const t = schadenAus(pp?.damage);
  const ex = pp?.detonationParams?.explosionParams;
  const x = schadenAus(ex?.damage);
  if (t) return { treffer: t, explosion: x, radius: x ? zahl(ex?.maxRadius) : null };
  return { treffer: x, explosion: null, radius: null };
}
function munitionVon(c) {
  // Schiffswaffe: eigener Munitionsbehaelter; Handwaffe: Magazin der Standardbelegung
  const ac = c.komp(/^SAmmoContainerComponentParams$/);
  if (ac?.ammoParamsRecord) return { ammo: c.neben(ac.ammoParamsRecord), magazin: zahl(ac.maxAmmoCount), quelle: 'eigen' };
  // Das Magazin bestimmt die Munition: Klassen …_mag… zuerst, danach jede
  // andere Belegung mit eigener Munition (Rakete im Werfer, Ampulle im
  // ParaMed). Ohne diese Folge entschiede die Reihenfolge im Record, sobald
  // eine Waffe neben dem Magazin noch etwas mit Munition traegt.
  const belegung = Object.entries(c.x.magazine || {});
  const istMag = ([ecn]) => /_mag(_|azine|$)/i.test(ecn);
  for (const [, m] of [...belegung.filter(istMag), ...belegung.filter((b) => !istMag(b))]) {
    const mac = m.komponenten.find((k) => /SAmmoContainerComponentParams/.test(k.__type || ''));
    if (mac?.ammoParamsRecord) return { ammo: roh_neben(c, mac.ammoParamsRecord), magazin: zahl(mac.maxAmmoCount), quelle: 'magazin' };
  }
  return { ammo: null, magazin: null, quelle: null };
}
const roh_neben = (c, ref) => c.neben(ref);
const summe = (d) => (d ? Object.values(d).reduce((a, b) => a + b, 0) : 0);
const malSchaden = (d, f) => { if (!d) return null; const o = {}; for (const [k, v] of Object.entries(d)) o[k] = v * f; return o; };

/* ---------------- Erwartung je Feld ---------------- */
// Jede Funktion bekommt den Kontext eines Records und gibt die Werte zurueck,
// die das Spiel fuer diesen Record traegt (undefined = Feld gilt hier nicht).
function erwartung(c, gameType) {
  const e = {};
  const att = c.att;
  // Identitaet
  e.gameType = att?.Type ?? null;
  e.subType = att?.SubType && att.SubType !== 'UNDEFINED' ? att.SubType : null;
  e.size = zahl(att?.Size);
  // Grade, wie ihn das Spiel zeigt: Kopf der Beschreibung („Grade: C"); nur ohne
  // Kopfzeile der Wert aus AttachDef. „Bespoke" ist keine Stufe -> kein Grade.
  const gr = zahl(att?.Grade);
  const kopfGrade = kopfzeilen(c.x.descEn).get('grade');
  e.grade = kopfGrade != null
    ? (/^[A-H]$/i.test(kopfGrade.trim()) ? kopfGrade.trim().toUpperCase() : null)
    : gr && gr >= 1 && gr <= 8 ? String.fromCharCode(64 + gr) : null;
  const vol = zahl(att?.inventoryOccupancyVolume?.microSCU);
  e.volumeScu = vol ? vol / 1e6 : null;
  const man = att?.Manufacturer;
  const manRec = c.neben(man);
  // Anzeigename des Herstellers = Lokalisierung seines Records (wie das Spiel)
  e.herstellerRecordName = manRec ? manRec.Localization?.Name ?? null : null;
  const en = roh2text(c.x.descEn);
  e.kopf = kopfzeilen(c.x.descEn);
  e.kopfDe = kopfzeilen(c.x.descDe);
  e.nameEn = textOk(c.x.nameEn?.trim());
  e.nameDe = textOk(c.x.nameDe);
  e.descEn = textOk(en);
  e.descDe = textOk(roh2text(c.x.descDe));
  // Tags
  const tags = c.x.tags || [];
  const blatt = (p) => { const h = tags.find((t) => t.startsWith(p)); return h ? h.slice(p.length) || null : null; };
  e.rarity = blatt('LootGeneration.LootRarity.');
  e.weight = blatt('Armor.FPS.Type.');
  e.part = blatt('Armor.FPS.Part.');
  e.color = blatt('Global.Color.');
  e.archetype = blatt('Armor.FPS.Archetype.');
  e.specialization = blatt('Armor.FPS.Specialization.');
  const nein = tags.find((t) => t.startsWith('LootGeneration.CannotGenerateAsLoot'));
  e.lootable = nein ? false : tags.some((t) => t.startsWith('LootGeneration.CanGenerateAsLoot')) ? true : null;
  e.lootReason = nein ? nein.slice('LootGeneration.CannotGenerateAsLoot'.length).replace(/^\./, '') || null : null;

  // Werte
  const s = {};
  const hp = c.komp(/^SHealthComponentParams$/);
  if (zahl(hp?.Health)) s.health = hp.Health;
  const res = c.komp(/^ItemResourceComponentParams$/);
  if (res) {
    const st = (res.states || []).find((x) => x?.name === 'Online') || res.states?.[0];
    for (const d of st?.deltas || []) {
      if (d?.consumption?.resource !== 'Power') continue;
      const a = d.consumption.resourceAmountPerSecond;
      const v = zahl(a?.units) ?? zahl(a?.standardResourceUnits);
      if (v) { s.powerDraw = v; break; }
    }
    if (zahl(st?.signatureParams?.EMSignature?.nominalSignature)) s.em = st.signatureParams.EMSignature.nominalSignature;
    if (zahl(st?.signatureParams?.IRSignature?.nominalSignature)) s.ir = st.signatureParams.IRSignature.nominalSignature;
    if (gameType === 'Cooler') {
      const conv = (st?.deltas || []).find((d) => /Conversion/.test(d?.__type || '') && d.generation?.resource === 'Coolant') || erstes(st, /ItemResourceDeltaConversion/);
      const v = zahl(conv?.generation?.resourceAmountPerSecond?.standardResourceUnits);
      if (v) s.coolingRate = v;
    }
    if (gameType === 'PowerPlant') {
      const gen = (st?.deltas || []).find((d) => /Generation/.test(d?.__type || '') && d.generation?.resource === 'Power') || erstes(st, /ItemResourceDeltaGeneration/);
      const v = zahl(gen?.generation?.resourceAmountPerSecond?.units);
      if (v) s.powerOutput = v;
    }
  }
  const sh = c.komp(/^SCItemShieldGeneratorParams$/);
  if (sh) {
    s.shieldHp = zahl(sh.MaxShieldHealth); s.regen = zahl(sh.MaxShieldRegen); s.decayRatio = zahl(sh.DecayRatio);
    s.downedRegenDelay = zahl(sh.DownedRegenDelay); s.damagedRegenDelay = zahl(sh.DamagedRegenDelay);
    const spanne = (arr) => { const o = {}; ['physical', 'energy', 'distortion'].forEach((k, i) => { const lo = zahl(arr?.[i]?.Min), hi = zahl(arr?.[i]?.Max); if (lo || hi) o[k] = [lo ?? 0, hi ?? 0]; }); return Object.keys(o).length ? o : null; };
    s.resist = spanne(sh.ShieldResistance); s.absorb = spanne(sh.ShieldAbsorption);
  }
  const qd = c.komp(/^SCItemQuantumDriveParams$/);
  if (qd) { const p = qd.params || {}; s.driveSpeed = zahl(p.driveSpeed); s.cooldown = zahl(p.cooldownTime); s.fuelPerGm = zahl(qd.quantumFuelRequirement); s.stageOneAccel = zahl(p.stageOneAccelRate); s.stageTwoAccel = zahl(p.stageTwoAccelRate); s.spoolTime = zahl(p.spoolUpTime); }
  const rad = c.komp(/^SCItemRadarComponentParams$/);
  if (rad) { const v = zahl(rad.signatureDetection?.[0]?.sensitivity); if (v) s.sensitivity = v; }
  if (/FuelTank/.test(gameType || '')) {
    const rc = c.komp(/^ResourceContainer$/);
    const v = zahl(rc?.capacity?.standardCargoUnits);
    if (v) s.fuelCapacity = v;
  }
  const emp = c.komp(/^SCItemEMPParams$/);
  if (emp) { s.empRadius = zahl(emp.empRadius); s.distortionDamage = zahl(emp.distortionDamage); s.chargeTime = zahl(emp.chargeTime); s.cooldown = zahl(emp.cooldownTime); }
  const qig = c.komp(/^SCItemQuantumInterdictionGeneratorParams$/);
  if (qig) { const j = erstes(qig, /./); s.jammerRange = zahl(qig.jammerSettings?.[0]?.jammerRange) ?? zahl(findeWert(qig, 'jammerRange')); s.chargeTime = zahl(findeWert(qig, 'chargeTimeSecs')); void j; }
  const ifcs = c.komp(/^IFCSParams$/);
  if (ifcs && gameType === 'FlightController') { const ang = ifcs.maxAngularVelocity; s.scmSpeed = zahl(ifcs.scmSpeed); s.maxSpeed = zahl(ifcs.maxSpeed); s.boostForward = zahl(ifcs.boostSpeedForward); s.pitch = zahl(ang?.x); s.yaw = zahl(ang?.z); s.roll = zahl(ang?.y); }
  const mis = c.komp(/^SCItem(Missile|Bomb)Params$/);
  if (mis) {
    s.lifetime = zahl(mis.maxLifetime); s.armTime = zahl(mis.armTime); s.igniteTime = zahl(mis.igniteTime);
    const tp = mis.targetingParams;
    s.speed = zahl(mis.GCSParams?.linearSpeed);
    // Aufschaltung nur bei gelenkten Raketen (lockRangeMax -1 = ungelenkt)
    if (zahl(tp?.lockRangeMax) > 0) {
      s.lockRange = tp.lockRangeMax; s.lockRangeMin = zahl(tp.lockRangeMin); s.lockTime = zahl(tp.lockTime); s.lockAngle = zahl(tp.lockingAngle);
      // Verfolgungssignal wie im Record, ohne Uebersetzung oder Rueckfall auf den Text
      if (typeof tp.trackingSignalType === 'string') s.tracking = tp.trackingSignalType;
    }
    const ex = mis.explosionParams;
    const d = schadenAus(ex?.damage);
    if (d) { s.damage = d; if (zahl(ex.maxRadius)) s.blastRadius = ex.maxRadius; }
  }
  // Halter (Raketen, Torpedos, Bomben): Plaetze aus den Ports, unabhaengig
  // von halterPlaetze() in datamine-items.mjs gerechnet. Art je Port aus
  // Types: Bomb.* -> bomb, Missile.<Untertyp> -> missile/torpedo/groundMissile.
  // Ein Port, der hier keine eindeutige Erwartung hat (andere Art, keine
  // Groesse), laesst den Halter ohne Erwartung — der Katalog darf dann auch
  // nichts zeigen (sonst „unbelegt", FEHLER).
  if (/^(MissileLauncher|BombLauncher|GroundVehicleMissileLauncher)$/.test(att?.Type || '')) {
    const plaetze = halterErwartung(c.komp(/^SItemPortContainerComponentParams$/));
    if (plaetze) s.ordnance = plaetze;
  }
  // Ruestung und Kleidung
  const sa = c.komp(/^SCItemSuitArmorParams$/);
  if (sa) {
    const m = c.neben(sa.damageResistance);
    const dr = m?.damageResistance || erstes(m, /DamageResistance/);
    if (dr) {
      const r = {};
      for (const [k, f] of [['physical', 'PhysicalResistance'], ['energy', 'EnergyResistance'], ['distortion', 'DistortionResistance'], ['thermal', 'ThermalResistance'], ['biochemical', 'BiochemicalResistance']]) { const v = zahl(dr[f]?.Multiplier); if (v != null) r[k] = v; }
      if (Object.keys(r).length) s.resist = r;
    }
    if (zahl(sa.integrityMilestoneToBreak) != null) s.integrityToBreak = sa.integrityMilestoneToBreak;
  }
  const helm = c.komp(/^SCItemSuitHelmetParams$/);
  if (helm) { s.oxygen = zahl(helm.atmosphereCapacity); s.fovMin = zahl(helm.minFOV); s.fovMax = zahl(helm.maxFOV); }
  const kl = c.komp(/^SCItemClothingParams$/);
  if (kl) {
    const tr = kl.TemperatureResistance;
    if (tr && (zahl(tr.MinResistance) || zahl(tr.MaxResistance))) { s.tempMin = zahl(tr.MinResistance); s.tempMax = zahl(tr.MaxResistance); }
    const rr = zahl(kl.RadiationResistance?.MaximumRadiationCapacity);
    if (rr) s.radiation = rr;
  }
  const inv = c.komp(/^SCItemInventoryContainerComponentParams$/);
  if (inv) {
    const ic = c.neben(inv.containerParams);
    const cap = zahl(ic?.inventoryType?.capacity?.microSCU) ?? zahl(findeWert(ic, 'microSCU'));
    if (cap) s.storageScu = cap / 1e6;
  }
  // Waffen
  const wc = c.komp(/^SCItemWeaponComponentParams$/);
  if (wc && /Weapon|Turret|MissileLauncher/.test(gameType || '')) {
    const a = primaerAktion(wc);
    const k = kadenz(a);
    e.kadenz = k;
    const w = werfer(a);
    e.werfer = w;
    const mu = munitionVon(c);
    const m = munitionsSchaden(mu.ammo);
    e.proKugel = m.treffer;
    // Schaden nur, wo die Aktion Geschosse wirft (Strahl, Heilung, Traktor: nicht)
    if (m.treffer && w && !k.uneinheitlich) {
      const laeufe = k.laeufe ?? 1; // Parallel, auch unter Bedingung oder Ladung
      const mal = w.kugeln * w.faktor * laeufe;
      s.damage = malSchaden(m.treffer, mal);
      if (w.kugeln * laeufe > 1) s.pellets = w.kugeln * laeufe;
      if (m.explosion) s.explosionDamage = malSchaden(m.explosion, mal);
      if (k.art === 'geladen') {
        if (k.ladezeit) s.chargeTime = k.ladezeit;
        if (k.ladeFaktor && k.ladeFaktor !== 1) s.damageCharged = malSchaden(m.treffer, mal * k.ladeFaktor);
      }
    }
    // Sprengradius aus dem Geschoss: gilt auch, wo der Schaden je Schuss offen ist
    if (m.treffer && w && m.explosion && m.radius) s.blastRadius = m.radius;
    if (k.rate) s.fireRate = k.rate;
    if (s.damage && k.rate && !m.explosion) s.dps = summe(s.damage) * k.rate / 60;
    if (mu.magazin) s.magazine = mu.magazin;
    const rg = wc.weaponRegenConsumerParams;
    if (rg && gameType === 'WeaponGun') { s.ammoLoad = zahl(rg.maxAmmoLoad); s.regenPerSec = zahl(rg.maxRegenPerSec); s.regenCooldown = zahl(rg.regenerationCooldown); }
    if (mu.ammo && gameType === 'WeaponGun') {
      if (zahl(mu.ammo.speed)) s.speed = mu.ammo.speed;
      if (zahl(mu.ammo.lifetime)) s.lifetime = mu.ammo.lifetime;
      if (s.speed && s.lifetime) s.range = s.speed * s.lifetime;
    }
    if (gameType === 'WeaponGun') {
      const inner = abzug(a);
      if (zahl(inner?.heatPerShot)) s.heatPerShot = inner.heatPerShot;
      const hpar = wc.connectionParams?.simplifiedHeatParams;
      if (hpar) { s.overheatTemperature = zahl(hpar.overheatTemperature); s.coolingPerSecond = zahl(hpar.coolingPerSecond); s.overheatFixTime = zahl(hpar.overheatFixTime); }
      const sp = inner?.launchParams?.spreadParams;
      if (sp && (zahl(sp.min) || zahl(sp.max))) { s.spreadMin = zahl(sp.min); s.spreadMax = zahl(sp.max); }
    }
  }
  // Bergbau-Module und -Gadgets
  const am = c.komp(/^EntityComponentAttachableModifierParams$/);
  if (am && /^(MiningModifier|Gadget)$/.test(gameType || '')) Object.assign(s, bergbauSoll(am));
  for (const [kk, v] of Object.entries(s)) if (v == null) delete s[kk];
  e.stats = s;
  return e;
}
/**
 * Wirkung eines Bergbau-Moduls oder -Gadgets, unabhaengig von
 * scripts/lib/bergbau-wirkung.mjs gerechnet: Schadensfaktor der Feuerart 0
 * (Bergbaulaser) und 1 (Abbaustrahl) in Prozent, Felder des
 * MiningLaserModifier (multiplikativ in Prozent, additiv getrennt), Filter
 * gegen inertes Material als dessen Abnahme. Aktive Module mit Wirkung: Dauer
 * (gleich in allen Modifikatoren) und Einsaetze.
 */
const LASER_FELD = {
  laserInstability: 'instability', optimalChargeWindowSizeModifier: 'chargeWindow', resistanceModifier: 'resistance',
  shatterdamageModifier: 'shatter', clusterFactorModifier: 'cluster', optimalChargeWindowRateModifier: 'chargeRate',
  catastrophicChargeWindowRateModifier: 'overcharge',
};
function bergbauSoll(am) {
  const prozent = {}, additiv = {}, dauern = [];
  for (const m of (am.modifiers || []).filter(Boolean)) {
    if (m.__type === 'ItemWeaponBeamVFXParams') continue;
    const lt = zahl(m.modifierLifetime?.lifetime);
    if (lt != null) dauern.push(lt);
    if (m.__type === 'ItemWeaponModifiersParams') {
      const f = zahl(m.weaponModifier?.weaponStats?.damageMultiplier);
      const ziel = m.fireActionIndex === 0 ? 'laserPower' : m.fireActionIndex === 1 ? 'extractionPower' : null;
      if (ziel && f != null && Math.abs(f - 1) > 1e-6) prozent[ziel] = (f - 1) * 100;
    } else if (/^Item(Mining|MineableRock)ModifierParams$/.test(m.__type || '')) {
      for (const [feld, ziel] of Object.entries(LASER_FELD)) {
        const x = m.MiningLaserModifier?.[feld];
        const v = zahl(x?.value);
        if (v == null || v === 0) continue;
        if (x.__type === 'FloatModifierAdditive') additiv[ziel] = v;
        else if (x.__type === 'FloatModifierMultiplicative') prozent[ziel] = v;
      }
    } else if (m.__type === 'MiningFilterItemModifierParams') {
      const v = zahl(m.filterParams?.filterModifier?.value);
      if (v) prozent.inert = -v;
    }
  }
  const out = {};
  if (Object.keys(prozent).length) out.bergbau = prozent;
  if (Object.keys(additiv).length) out.bergbauPlus = additiv;
  if (am.activationMethod === 'ActivateOnDemand' && (out.bergbau || out.bergbauPlus)) {
    if (dauern.length && dauern.every((d) => d === dauern[0]) && dauern[0] > 0) out.modDuration = dauern[0];
    if (zahl(am.charges) > 0) out.modUses = am.charges;
  }
  return out;
}
/**
 * Richtung jeder Wirkung gegen den Spieltext: Die englische Beschreibung
 * nennt im ersten Block mit Wirkzeilen die Vorteile, im zweiten die
 * Nachteile (Leerzeile dazwischen). Je Wirkzeile: hilft der Wert laut
 * WIRKUNG (scripts/lib/bergbau-wirkung.mjs) genau dann, wenn er im ersten
 * Block steht? Gibt je Zeile { zeile, stimmt } zurueck.
 */
export function bergbauRichtung(descEn, stats) {
  const out = [];
  const bloecke = (roh2text(descEn) || '').split(/\n\s*\n/);
  let wirkBlock = 0;
  for (const b of bloecke) {
    const zeilen = b.split('\n').map((z) => z.trim()).filter(Boolean);
    if (!zeilen.length) continue;
    if (!zeilen.every((z) => KOPFFORM.test(z))) break;
    let hat = false;
    for (const z of zeilen) {
      const k = WIRKUNGEN.find((w) => w.kopf.test(z))?.k;
      if (!k) continue;
      hat = true;
      const v = stats?.bergbau?.[k] ?? stats?.bergbauPlus?.[k];
      const w = WIRKUNG[k];
      const hilft = typeof v === 'number' && !!w && v * w.richtung > 0;
      out.push({ zeile: z, stimmt: typeof v === 'number' && hilft === (wirkBlock === 0) });
    }
    if (hat) wirkBlock++;
  }
  return out;
}
const ART_VON = (typ, unter) => (typ === 'Bomb' ? 'bomb' : typ !== 'Missile' ? null : unter === 'Missile' ? 'missile' : unter === 'Torpedo' ? 'torpedo' : unter === 'GroundVehicleMissile' ? 'groundMissile' : null);
/** Plaetze eines Halters: Gruppen gleicher Groesse und Art, kleinste Groesse zuerst. */
export function halterErwartung(pc) {
  const liste = Array.isArray(pc?.Ports) ? pc.Ports : [];
  const zaehler = {};
  for (const port of liste) {
    if (!port) continue;
    const arten = [];
    let munition = false;
    for (const t of port.Types || []) {
      if (t?.Type !== 'Missile' && t?.Type !== 'Bomb') continue;
      munition = true;
      const unter = (t.SubTypes || []).filter((u) => u && u !== 'UNDEFINED');
      for (const u of t.Type === 'Bomb' ? ['*'] : unter.length ? unter : [null]) arten.push(ART_VON(t.Type, u));
    }
    if (!munition) continue;
    if (arten.includes(null)) return null;
    const bis = zahl(port.MaxSize), von = zahl(port.MinSize);
    if (bis == null || bis < 1 || (von != null && (von < 1 || von > bis))) return null;
    const art = [...new Set(arten)].sort();
    const schluessel = `${von != null && von < bis ? von : ''}|${bis}|${art.join('+')}`;
    zaehler[schluessel] ??= { count: 0, ...(von != null && von < bis ? { sizeMin: von } : {}), size: bis, kinds: art };
    zaehler[schluessel].count += 1;
  }
  const gruppen = Object.values(zaehler);
  if (!gruppen.length) return null;
  return gruppen.sort((a, b) => (a.size - b.size) || ((a.sizeMin ?? a.size) - (b.sizeMin ?? b.size)) || a.kinds.join('+').localeCompare(b.kinds.join('+')));
}
/**
 * „Missiles: 8xS1" / „Torpedoes: 12xS3" / „Torpedo: 7xS10" im Kopf des Spieltexts
 * als { count, size } (nur Bericht: der Kopf widerspricht dem Record teils).
 */
export function kopfPlaetze(kopf) {
  for (const k of ['missiles', 'missile', 'torpedoes', 'torpedo', 'bombs', 'bomb']) {
    const m = /^\s*(\d+)\s*x\s*S?(\d+)\s*$/i.exec(kopf?.get(k) ?? '');
    if (m) return `${Number(m[1])}xS${Number(m[2])}`;
  }
  return null;
}
/** Plaetze als „8xS1" (Summe je Groesse ueber alle Arten), fuer den Vergleich
 *  mit dem Kopf: zwei S3-Gruppen verschiedener Art sind „2xS3", nicht „1xS3+1xS3"
 *  (CodeRabbit auf #529). */
export const plaetzeKurz = (o) => {
  if (!Array.isArray(o) || !o.length) return null;
  const summe = new Map();
  for (const g of o) { const k = g.sizeMin != null ? `${g.sizeMin}-${g.size}` : `${g.size}`; summe.set(k, (summe.get(k) ?? 0) + g.count); }
  return [...summe].map(([k, n]) => `${n}xS${k}`).join('+');
};
function findeWert(o, key) {
  let r;
  (function w(x) { if (r !== undefined || !x || typeof x !== 'object') return; if (key in x && x[key] != null && typeof x[key] !== 'object') { r = x[key]; return; } for (const v of Object.values(x)) w(v); })(o);
  return r;
}

/* ---------------- Vergleich ---------------- */
const vergleiche = (a, b, stellen = 2) => {
  if (a == null || b == null) return a == null && b == null;
  if (typeof a === 'number' && typeof b === 'number') return gleichZahl(a, b, stellen);
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => vergleiche(v, b[i], stellen));
  if (typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && vergleiche(a[k], b[k], stellen));
  }
  return String(a) === String(b);
};
// Kopfzeilen, deren Wert die Seite selbst zeigt: sie duerfen nicht zusaetzlich
// als Text in der Beschreibung stehen (dort widersprachen sie den Spielwerten).
export const KOPF_DOPPELT = /^\s*(?:I?tem Type|Manufacturer|Size|Grade|Class|Type|Damage Reduction|Temp\.?\s*Rating|Temperature Rating|Radiation Protection|Radiation Scrub Rate|NDR|Effects?|Gegenstand|Gegenstandstyp|Hersteller|Größe|Stufe|Klasse|Art|Schadensreduktion|Schadensreduzierung|Temperatureignung|Temperaturtoleranz|Temperaturbewertung|Strahlenschutz|Strahlungsschutz|Strahlungsabbaurate|Strahlungsreinigungsrate|Strahlungswert|NDW|Nährwert|Effekte?)\s*:/i;
export const KOPF_WENN_WERT = [['fireRate', /^\s*(?:Rate Of Fire|Fire Rate|Feuerrate)\s*:/i], ['magazine', /^\s*(?:Magazine Size|Magazingröße|Rockets|Raketen)\s*:/i], ['storageScu', /^\s*(?:Carrying Capacity|Tragekapazität)\s*:/i], ['ordnance', /^\s*(?:Missiles?|Torpedo(?:es|s)?|Bombs?|Raketen|Bomben)\s*:/i], ['tracking', /^\s*(?:Tracking Signal|Verfolgungssignal)\s*:/i]];

/**
 * @returns {{ felder: Record<string, {geprueft:number, gleich:number, abweichend:any[], unbelegt:any[], luecke:any[]}>, records:number, ohneRecord:any[] }}
 */
export function pruefeFelder(katalog, roh, { nurFelder = null } = {}) {
  const felder = {};
  const F = (k) => (felder[k] ||= { geprueft: 0, gleich: 0, abweichend: [], unbelegt: [], luecke: [] });
  const melde = (feld, it, ist, soll, art) => {
    const f = F(feld);
    if (art === 'unbelegt') f.unbelegt.push({ item: it.name, ist });
    else if (art === 'luecke') f.luecke.push({ item: it.name, soll });
    else f.abweichend.push({ item: it.name, ist, soll });
  };
  const pruefe = (feld, it, ist, soll) => {
    if (nurFelder && !nurFelder.has(feld)) return;
    if (ist == null && soll == null) return;
    const f = F(feld);
    f.geprueft++;
    if (ist == null) return melde(feld, it, ist, soll, 'luecke');
    if (soll == null) return melde(feld, it, ist, soll, 'unbelegt');
    if (vergleiche(ist, soll, STELLEN[feld.replace(/^wert:/, '')] ?? 2)) f.gleich++;
    else melde(feld, it, ist, soll, 'abweichend');
  };
  let records = 0;
  const ohneRecord = [];
  for (const it of katalog.items) {
    const g = it.game;
    if (!g) continue;
    // Spieldaten ohne Record-Id: nie gegen einen Record verglichen (Zusicherung 2)
    if (!g.guid) { ohneRecord.push(`${it.name} (ohne Record-Id)`); continue; }
    const c = kontext(roh, g.guid);
    if (!c) { ohneRecord.push(it.name); continue; }
    records++;
    const e = erwartung(c, g.gameType);
    pruefe('name', it, it.name, e.nameEn ? katalogName(e.nameEn) : null);
    pruefe('nameDe', it, g.nameDe ?? null, e.nameDe);
    pruefe('gameType', it, g.gameType, e.gameType);
    pruefe('subType', it, g.subType ?? null, e.subType);
    pruefe('volumeScu', it, g.volumeScu ?? null, e.volumeScu);
    pruefe('rarity', it, g.rarity ?? null, e.rarity && /^(Common|Uncommon|Rare|Epic|Legendary)$/.test(e.rarity) ? e.rarity : null);
    pruefe('weight', it, g.weight ?? null, e.weight);
    pruefe('part', it, g.part ?? null, e.part);
    pruefe('color', it, g.color ?? null, e.color);
    pruefe('archetype', it, g.archetype ?? null, e.archetype);
    pruefe('specialization', it, g.specialization ?? null, e.specialization);
    // Weitere Records unter demselben Namen: gibt es sie, und tragen sie ihn?
    for (const a of [...(g.guidAliases || []), ...(g.variants || []).flatMap((v) => v?.guidAliases || [])]) {
      const ca = kontext(roh, a);
      pruefe('guidAliases', it, it.name, ca ? (ca.x.nameEn ? katalogName(ca.x.nameEn.trim()) : null) : null);
    }
    pruefe('lootable', it, g.lootable ?? null, e.lootable);
    pruefe('lootReason', it, g.lootReason ?? null, e.lootReason);
    // manufacturerCode: Regel der Hersteller-Ordnung, geprueft von verify:hersteller
    // (der Record nennt oft einen kopierten Eintrag: 'Dragon' IV Missile BEHR statt VNCL)
    // Beschreibung: jede Zeile, die die Seite zeigt, steht so im Spieltext
    const kopfStats = [g.stats, ...(g.variants || []).map((v) => v?.stats)].filter(Boolean);
    const nurKopf = (t) => !(t || '').split('\n').some((z) => z.trim() && !KOPF_DOPPELT.test(z) && !KOPF_WENN_WERT.some(([k, rx]) => kopfStats.some((st) => st[k] != null) && rx.test(z)));
    // Bergbau: Nennt der deutsche Kopf andere Zahlen als der englische, ist der
    // deutsche Text veraltet und gehoert nicht auf die Seite (sie zeigt dann den englischen)
    const istBergbau = kopfStats.some((st) => st.bergbau || st.bergbauPlus);
    const deVeraltet = istBergbau && e.descDe && kopfZahlKennung(e.descDe) && kopfZahlKennung(e.descDe) !== kopfZahlKennung(e.descEn);
    for (const [feld, ist, soll0] of [['desc', g.desc, e.descEn], ['descDe', g.descDe, deVeraltet ? null : e.descDe]]) {
      // Ein Spieltext nur aus Kopfzeilen, deren Werte die Seite zeigt, bleibt leer (RSI Skylark)
      const soll = soll0 && !ist && nurKopf(soll0) ? null : soll0;
      if (!ist && !soll) continue;
      const f = F(feld);
      f.geprueft++;
      if (!ist) { melde(feld, it, null, (soll || '').slice(0, 60), 'luecke'); continue; }
      if (!soll) { melde(feld, it, ist.slice(0, 60), null, 'unbelegt'); continue; }
      const sollZeilen = soll.split('\n').map((z) => z.trim()).filter(Boolean);
      const zeilen = new Set(sollZeilen);
      const istZeilen = new Set(ist.split('\n').map((z) => z.trim()).filter(Boolean));
      const fremd = [...istZeilen].filter((z) => !zeilen.has(z));
      // Und andersherum: jede Prosazeile des Spieltexts steht auf der Seite.
      // Fehlen duerfen nur Kopfzeilen mit einem Schluessel aus KOPF_WEGLASSBAR
      // und „Manufacturer X" ohne Doppelpunkt, beide nur im Kopf vor dem
      // ersten Prosasatz (der Kopf, den der Datenlauf nimmt).
      const erste = sollZeilen.findIndex((z) => istZeilen.has(z));
      const kopfEnde = sollZeilen.findIndex((z) => !KOPFFORM.test(z) && !KOPF_OHNE_DP.test(z) && !KOPF_HINWEIS.test(z));
      const imKopf = (i) => kopfEnde < 0 || i < kopfEnde;
      // Kopfzeilen aus KOPF_WENN_WERT nimmt der Datenlauf nur heraus, wenn das
      // Item den Wert selbst fuehrt (kopfMuster in datamine-items.mjs); ohne
      // ihn ist die Zeile die einzige Angabe und darf nicht fehlen (cubic zu PR #531).
      // Passt eine Zeile auf mehrere Bedingungen („Raketen:" = Magazin oder
      // Plaetze eines Halters), reicht eine erfuellte, wie im Datenlauf.
      const weglassbar = (z) => {
        if (!KOPF_WEGLASSBAR.has(kopfSchluessel(z))) return false;
        const bed = KOPF_WENN_WERT.filter(([, rx]) => rx.test(z));
        return !bed.length || bed.some(([k]) => kopfStats.some((st) => st[k] != null));
      };
      const fehlt = sollZeilen.filter((z, i) => !istZeilen.has(z) && !(imKopf(i) && (weglassbar(z) || KOPF_OHNE_DP.test(z) || kopfStats.some((st) => bergbauGezeigt(z, st)))));
      if (fremd.length) melde(feld, it, fremd[0].slice(0, 80), '(nicht im Spieltext)', 'abweichend');
      else if (erste < 0 || fehlt.length) melde(feld, it, '(Zeile fehlt)', (fehlt[0] ?? sollZeilen[0]).slice(0, 80), 'abweichend');
      else f.gleich++;
      // keine Kopfzeile, deren Wert die Seite strukturiert zeigt
      const dk = F(`${feld}:kopf`);
      dk.geprueft++;
      // Werte auch der Ausfuehrungen: die Plaetze eines Halters stehen oft nur
      // dort (Retaliator-Torpedohalter), wie bei nurKopf oben (cubic auf #529)
      const doppelt = ist.split('\n').find((z) => KOPF_DOPPELT.test(z) || KOPF_WENN_WERT.some(([k, rx]) => kopfStats.some((st) => st[k] != null) && rx.test(z)) || (KOPFFORM.test(z) && kopfStats.some((st) => bergbauGezeigt(z, st))));
      if (doppelt) dk.abweichend.push({ item: it.name, ist: doppelt.slice(0, 80), soll: '(Wert steht strukturiert daneben)' });
      else dk.gleich++;
    }
    // Bergbau: Richtung jeder Wirkung gegen die Vorteil-/Nachteil-Bloecke des Spieltexts
    if (istBergbau) {
      const r = F('bergbau:richtung');
      for (const x of bergbauRichtung(c.x.descEn, g.stats)) {
        r.geprueft++;
        if (x.stimmt) r.gleich++;
        else r.abweichend.push({ item: it.name, ist: x.zeile.slice(0, 80), soll: '(Richtung laut WIRKUNGEN passt nicht zum Block im Spieltext)' });
      }
    }
    // Naehrwert und Effekte: Quelle ist der Kopf des Spieltexts
    if (!g.ohneWerte) {
      const ndrK = e.kopf.get('ndr');
      pruefe('wert:ndr', it, g.stats?.ndr ?? null, ndrK != null && /^-?[\d.]+$/.test(ndrK.trim()) ? Number(ndrK) : null);
      const effK = e.kopf.get('effects') ?? e.kopf.get('effect');
      const effSoll = effK ? effK.split(/[,;]/).map((x) => x.trim()).filter((x) => x && x.length < 40 && !/^(none|n\/a|--)$/i.test(x)) : [];
      pruefe('wert:effects', it, g.stats?.effects?.length ? g.stats.effects : null, effSoll.length ? effSoll : null);
    }
    // Kopfzeilen des Spieltexts gegen die Felder, die die Seite stattdessen zeigt
    const kopf = e.kopf;
    const kopfKlasse = (k) => (k.has('class') ? k.get('class').replace(/\u00a0/g, ' ') : null);
    // Unterscheiden sich die Ausfuehrungen in der Klasse, steht sie je Ausfuehrung (unten)
    if (!g.variants?.some((v) => v?.class)) pruefe('class', it, g.class ?? null, kopfKlasse(kopf));
    if (kopf.has('manufacturer') && !g.variants) pruefe('kopf:manufacturer', it, g.manufacturer ?? null, kopf.get('manufacturer'));
    if (kopf.has('size') && !g.variants) pruefe('kopf:size', it, g.size ?? null, Number(String(kopf.get('size')).replace(/^S/i, '')));
    if (kopf.has('grade') && !g.variants) pruefe('kopf:grade', it, g.grade ?? null, String(kopf.get('grade')).trim().toUpperCase());
    // Ausfuehrungen: Groesse/Grade/Werte je Record
    const saetze = g.variants?.length
      ? g.variants.map((v) => ({ ausf: true, guid: v.guid, size: v.size, grade: v.grade, stats: v.stats, man: v.manufacturer, cls: v.cls, klasse: v.class, art: v.gameType ?? g.gameType }))
      : [{ guid: g.guid, size: g.size, grade: g.grade, stats: g.stats, man: g.manufacturer }];
    for (const v of saetze) {
      const cv = v.guid === g.guid ? c : kontext(roh, v.guid);
      if (!cv) { ohneRecord.push(`${it.name} (S${v.size})`); continue; }
      const ev = v.guid === g.guid ? e : erwartung(cv, g.gameType);
      pruefe('size', it, v.size ?? null, ev.size);
      // Plaetze laut Kopf des Spieltexts gegen die Seite (nur Bericht, s. NUR_BERICHT)
      const kp = kopfPlaetze(ev.kopf);
      if (kp && !g.ohneWerte) pruefe('kopf:ordnance', it, plaetzeKurz(v.stats?.ordnance), kp);
      if (v.ausf) {
        // Ausfuehrung: Record-Klasse (Dateiname), Klasse aus dem Kopf
        pruefe('cls', it, v.cls ?? null, cv.x.datei ? String(cv.x.datei).replace(/^.*[\\/]/, '').replace(/\.xml$/i, '') : null);
        if (v.klasse) pruefe('class', it, v.klasse, kopfKlasse(ev.kopf));
        // Art im Spiel je Ausfuehrung (gameType am Eintrag, abweichend an der Ausfuehrung)
        pruefe('gameType', it, v.art ?? null, ev.gameType);
      }
      // Seiten „ohne Werte" (Moebel, Pflanzen …) tragen bewusst nur die Identitaet
      if (g.ohneWerte) continue;
      pruefe('grade', it, v.grade ?? null, ev.grade);
      const ist = v.stats || {};
      const soll = ev.stats || {};
      const keys = new Set([...Object.keys(ist), ...Object.keys(soll)]);
      for (const k of keys) {
        // ndr/effects stammen aus dem Kopf der Spielbeschreibung und sind oben geprueft.
        // `modes` hat keine eigene Erwartung: fuehrt ein Item je Feuermodi, steht es hier
        // als „unbelegt" (FEHLER), bis jemand die Rechnung je Modus nachbaut.
        if (k === 'effects' || k === 'ndr') continue;
        pruefe(`wert:${k}`, it, ist[k] ?? null, soll[k] ?? null);
      }
    }
  }
  return { felder, records, ohneRecord };
}

/**
 * Sammelseiten: Eine Seite (bei mehreren Ausfuehrungen: jede Ausfuehrung)
 * steht fuer jeden Record, dessen Id sie unter guidAliases fuehrt. Was sie
 * zeigt, muss dann fuer jeden davon stimmen, der ein Spieler-Item ist;
 * Requisiten, Referenz-, Test-, KI- und Schadensmodell-Records
 * (scripts/lib/record-art.mjs) zaehlen nicht.
 *
 * Gibt zurueck: Saetze mit Aliassen, verglichene Records, ausgenommene
 * Nicht-Spieler-Records, Saetze, die ein Nicht-Spieler-Record vertritt,
 * obwohl ein Spieler-Record dahinter steht (vorneFalsch), und Saetze, deren
 * Spieler-Records in einem gezeigten Wert abweichen (abweichend).
 */
/**
 * Welchen bekannten Hersteller nennt die Kopfzeile „Manufacturer: …“? Wie
 * finde() in hersteller-ordnung.mjs, Regel (1): ueber Name oder Kuerzel,
 * ohne Gross/Klein, „&“ = „and“, sonst als EINDEUTIGER Wortanfang eines
 * Namens („Aegis“ -> Aegis Dynamics). Trifft der Kopf mehrere Hersteller
 * („Lightning“ vor Lightning Bolt Co. und Lightning Power Ltd.) oder keinen,
 * nennt er keinen: dann gilt nach Regel (2) der Record, und den haelt
 * verify:hersteller (cubic 4782179472 auf #518).
 * @param {[string, string|null][]} bekannt  [Name, Kuerzel] je Hersteller des Katalogs
 * @returns {string|null} der Name des Herstellers, wie der Katalog ihn fuehrt
 */
export function bekannterKopfHersteller(kopf, bekannt) {
  const k = herstellerSchluessel(kopf);
  if (!k) return null;
  const genau = new Map();
  for (const [n, cd] of bekannt) if (k === herstellerSchluessel(n) || (cd && k === herstellerSchluessel(cd))) genau.set(herstellerSchluessel(n), n);
  if (genau.size) return genau.size === 1 ? [...genau.values()][0] : null;
  const vorn = String(kopf).trim().toLowerCase() + ' ';
  const treffer = new Map();
  for (const [n] of bekannt) if (String(n).toLowerCase().startsWith(vorn)) treffer.set(herstellerSchluessel(n), n);
  return treffer.size === 1 ? [...treffer.values()][0] : null;
}

export function pruefeSammelseiten(katalog, roh) {
  const out = { seiten: 0, records: 0, ausgenommen: 0, mitKlasse: 0, mitHersteller: 0, vorneFalsch: [], abweichend: [] };
  const datei = (gid) => roh.items[gid]?.datei ?? null;
  // Bekannte Hersteller: jeder Name samt Kuerzel, den der Katalog fuehrt
  const bekannt = [...new Map(katalog.items.flatMap((it) => [it.game, ...(it.game?.variants ?? [])])
    .filter((x) => x?.manufacturer).map((x) => [`${x.manufacturer}|${x.manufacturerCode ?? ''}`, [x.manufacturer, x.manufacturerCode ?? null]])).values()];
  for (const it of katalog.items) {
    const g = it.game;
    if (!g) continue;
    const saetze = g.variants?.length
      ? g.variants.map((v) => ({ name: `${it.name} (S${v.size ?? '?'})`, guid: v.guid, aliase: v.guidAliases, size: v.size, grade: v.grade, stats: v.stats, klasse: v.class ?? g.class ?? null, hersteller: v.manufacturer ?? null, code: v.manufacturerCode ?? null }))
      : [{ name: it.name, guid: g.guid, aliase: g.guidAliases, size: g.size, grade: g.grade, stats: g.stats, klasse: g.class ?? null, hersteller: g.manufacturer ?? null, code: g.manufacturerCode ?? null }];
    for (const v of saetze) {
      if (!v.guid || !v.aliase?.length) continue;
      out.seiten++;
      const spieler = v.aliase.filter((a) => roh.items[a] && !nichtSpieler(datei(a)));
      out.ausgenommen += v.aliase.length - spieler.length;
      const grund = nichtSpieler(datei(v.guid));
      if (grund && spieler.length) out.vorneFalsch.push({ item: v.name, datei: datei(v.guid), grund, statt: datei(spieler[0]) });
      const ist = v.stats || {};
      const felder = new Set();
      const records = [];
      for (const a of spieler) {
        const c = kontext(roh, a);
        if (!c) continue;
        out.records++;
        const e = erwartung(c, g.gameType);
        const ab = [];
        if (!vergleiche(v.size ?? null, e.size ?? null)) ab.push('size');
        // Klasse und Hersteller (cubic 4780007166 auf #516): je Record aus dem
        // Kopf seines Spieltexts, und nur, wo er sie nennt — der Hersteller-
        // Record allein ist oft kopiert (scripts/lib/hersteller-ordnung.mjs),
        // daran haengt ein Vergleich keinen FEHLER. Das Kuerzel
        // (manufacturerCode) prueft verify:hersteller nach derselben Regel.
        const kl = e.kopf.has('class') ? e.kopf.get('class').replace(/\u00a0/g, ' ').trim() : null;
        if (kl) { out.mitKlasse++; if (!vergleiche(v.klasse, kl)) ab.push('class'); }
        // Ein Kopf, der keinen bekannten Hersteller trifft („Vanduul / Esperia“)
        // oder mehrere (bekannterKopfHersteller),
        // ersetzt nach Regel (2) keinen Record und zaehlt hier nicht.
        const hk = bekannterKopfHersteller(e.kopf.get('manufacturer'), bekannt);
        if (hk) { out.mitHersteller++; if (herstellerSchluessel(hk) !== herstellerSchluessel(v.hersteller)) ab.push('manufacturer'); }
        if (!g.ohneWerte) {
          if (!vergleiche(v.grade ?? null, e.grade ?? null)) ab.push('grade');
          const soll = e.stats || {};
          for (const k of new Set([...Object.keys(ist), ...Object.keys(soll)])) {
            if (WERTE_OHNE.has(k)) continue;
            if (!vergleiche(ist[k] ?? null, soll[k] ?? null, STELLEN[k] ?? 2)) ab.push(k);
          }
        }
        if (ab.length) { records.push(datei(a)); for (const k of ab) felder.add(k); }
      }
      if (records.length) out.abweichend.push({ item: v.name, vorne: datei(v.guid), records, felder: [...felder].sort() });
    }
  }
  return out;
}

/**
 * Woher kommt der Name jedes Records hinter dem Katalog (scripts/lib/namens-schluessel.mjs)?
 * Ein Item unter einer geliehenen Aufschrift (Bedienhandlung, Steckplatz,
 * Missionsziel) ist kein Item-Name; ein Schluessel ohne bekannte Familie wird
 * gemeldet, damit jemand hinsieht.
 * @returns {{ geprueft: number, eigen: number, ausnahme: number, geliehen: string[], unklar: string[], zombies: object[] }}
 */
export function pruefeNamen(katalog, roh) {
  const out = { geprueft: 0, eigen: 0, ausnahme: 0, geliehen: [], unklar: [], zombies: [] };
  const genutzt = new Set();
  for (const it of katalog.items) {
    const g = it.game;
    if (!g?.guid) continue;
    const ids = new Set([g.guid, ...(g.guidAliases || []), ...(g.variants || []).flatMap((v) => [v?.guid, ...(v?.guidAliases || [])])].filter(Boolean));
    for (const id of ids) {
      const c = kontext(roh, id);
      if (!c) continue;
      const schluessel = c.att?.Localization?.Name;
      const name = c.x.nameEn ? c.x.nameEn.trim() : null;
      const h = namensHerkunft(schluessel, name);
      if (!h) continue;
      out.geprueft++;
      const zeile = `${it.name} (${schluessel}, ${c.x.datei})`;
      if (h === 'eigen') out.eigen++;
      else if (h === 'ausnahme') { out.ausnahme++; genutzt.add(ausnahmeFuer(schluessel, name)); }
      else if (h === 'geliehen') out.geliehen.push(zeile);
      else out.unklar.push(zeile);
    }
  }
  out.zombies = NAMENS_AUSNAHMEN.filter((a) => !genutzt.has(a));
  return out;
}
