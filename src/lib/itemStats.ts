// Spielwerte eines Items in anzeigbare Label/Wert-Paare uebersetzen.
//
// Spiegelt bewusst 1:1 die Logik in assets/items-werkbank.js (statEntries /
// primaryStat; bis 26.11.2026 im Item Finder): dasselbe Item muss im Blatt der
// Items-Seite und auf seiner Detailseite dieselben Zeilen mit denselben
// Woertern zeigen. Die Woerter selbst
// kommen aus i18n/itemText.ts — beide Seiten ziehen aus demselben Katalog.
//
// Grundregel wie ueberall auf der Seite: nur ausgeben, was in den Spieldaten
// steht. Kein Wert wird geschaetzt, gerundet-erfunden oder aus anderen
// abgeleitet, und leere Felder bleiben leer statt "0" oder "—" zu behaupten.

import type { Locale } from '../i18n/ui';
import { itemT, type ItemUIKey } from '../i18n/itemText';
import { hasGradeSemantics, hasMeaningfulGrade, num, sizeLabel, type DamageMap, type Item, type ItemStats, type ItemVariant, type OrdnanceGroup, type ResistMap } from './items';
import { blattName } from './itemKategorien';
import { WIRKUNGEN } from '../../scripts/lib/bergbau-wirkung.mjs';

export type Row = [label: string, value: string];

const DMG_ORDER = ['physical', 'energy', 'distortion', 'thermal', 'biochemical', 'stun'] as const;

function dmgLabel(k: (typeof DMG_ORDER)[number], lang: Locale): string {
  const t = itemT(lang);
  switch (k) {
    case 'physical': return t('dmgPhysical');
    case 'energy': return t('dmgEnergy');
    case 'distortion': return t('dmgDistortion');
    case 'thermal': return t('dmgThermal');
    case 'biochemical': return t('dmgBio');
    case 'stun': return t('dmgStun');
  }
}

/** "2.332,8 Physisch · 12,5 Thermisch" */
export function formatDamage(d: DamageMap, lang: Locale): string {
  const parts: string[] = [];
  for (const k of DMG_ORDER) {
    const v = d[k];
    if (v && v > 0) parts.push(`${num(v, lang)} ${dmgLabel(k, lang)}`);
  }
  return parts.join(' · ');
}

/**
 * Widerstaende stehen bei Ruestungen als Schadens-MULTIPLIKATOR in den Daten
 * (0.8 = 20 % weniger Schaden). Angezeigt wird die Reduktion, weil genau die im
 * Spiel-UI steht — sonst liest man 0,8 als "80 % Schutz".
 *
 * Schilde tragen stattdessen eine Spanne [min, max], und die ist schon der
 * Widerstand selbst (0.25 = 25 %). ⚠ Bis 03.11.2026 lief auch sie durch
 * `1 - x`: ein Array minus eins ergibt NaN, und 122 Schild-Seiten (je DE/EN)
 * zeigten „Physisch NaN% · Distortion NaN%".
 */
export function formatResist(r: ResistMap, lang: Locale): string | null {
  const t = itemT(lang);
  const keys = DMG_ORDER.filter((k) => k !== 'stun' && r[k] != null);
  if (!keys.length) return null;
  const pct = (k: (typeof DMG_ORDER)[number]) => {
    const v = r[k] as number | [number, number];
    if (!Array.isArray(v)) return `${Math.round((1 - v) * 100)}%`;
    const lo = Math.round(v[0] * 100);
    const hi = Math.round(v[1] * 100);
    return lo === hi ? `${lo}%` : `${lo}–${hi}%`;
  };
  const uniform = keys.every((k) => pct(k) === pct(keys[0]));
  if (uniform) return `${t('resistAll')} ${pct(keys[0])}`;
  return keys.map((k) => `${dmgLabel(k, lang)} ${pct(k)}`).join(' · ');
}

// itemSizes()/sizeLabel() wohnen jetzt in items.ts — dort, wo auch
// hasGradeSemantics() und GRADE_BEARING_TYPES liegen, damit alle Flaechen
// dieselbe Fassung benutzen. Hier nur weitergereicht, damit bestehende
// Importe aus itemStats weiterlaufen.
export { itemSizes, sizeLabel } from './items';

/** Kopf-Chips: Hersteller / Groesse / Grade / Klasse / Volumen. */
export function specChips(i: Item, lang: Locale): Row[] {
  const g = i.game;
  if (!g) return [];
  const t = itemT(lang);
  const eq = hasGradeSemantics(i);
  const size = sizeLabel(i);
  const out: Row[] = [];
  const mfr = mfrName(g.manufacturer);
  if (mfr) out.push([t('specMfr'), mfr]);
  if (eq && size) out.push([t('specSize'), size]);
  // Grade gilt je Ausfuehrung — bei mehreren steht er in der Variantenliste.
  // Und nur dort, wo er im Spiel etwas unterscheidet: bei Waffen, Ruestung,
  // Munition und Werkzeugen traegt AttachDef.Grade den Vorgabewert 1 -> "A".
  if (g.grade && !g.variants && hasMeaningfulGrade(i)) out.push([t('specGrade'), g.grade]);
  if (g.class) out.push([t('specClass'), g.class]);
  // Im Zahlformat der Seite (bis 04.11.2026 roh: "0.01 SCU" auf 287
  // deutschen Item-Seiten; verify:sprache Regel 9). Bis zu vier
  // Nachkommastellen in den Spieldaten (2.361 Items), daher nicht auf drei kappen.
  if (g.volumeScu) out.push([t('specVolume'), `${num(g.volumeScu, lang, 6)} SCU`]);
  return out;
}

/* Hersteller nur mit Anzeigenamen: bei 25 Lackierungen verweisen die
   Spieldaten auf das Logo statt auf einen Hersteller, der Name ist dann der
   interne Schluessel ("Paint_Defender_Silver_Red_Logo"; verify:clienttext
   04.11.2026). Gleiche Regel in assets/items-werkbank.js (mfrName). */
const INTERN_NAME = /^[A-Z][A-Za-z0-9]*(?:_[A-Za-z0-9]+){2,}$/;
export function mfrName(m: string | null | undefined): string | null {
  return m && !INTERN_NAME.test(m) ? m : null;
}

/**
 * Kopfzeile einer Ausfuehrung: "S4 · Apocalypse Arms · Grade A".
 *
 * Das Item wird mitgegeben, weil der Grade nur bei den Bauteilarten etwas
 * aussagt, bei denen er im Spiel streut (siehe `hasMeaningfulGrade`). Bei
 * Waffen — und das sind fast alle Items mit mehreren Ausfuehrungen — steht dort
 * ausnahmslos "A"; als Unterscheidungsmerkmal zwischen den Ausfuehrungen taugt
 * er dann gerade nicht.
 */
export function variantHead(i: Item, v: ItemVariant, lang: Locale): string {
  const vs = i.game?.variants ?? [];
  const k = vs.indexOf(v);
  return k >= 0 ? variantHeads(i, lang)[k] : variantHeads({ ...i, game: { ...i.game, variants: [v] } }, lang)[0];
}

/** Schiffe einer Ausfuehrung fuer die Kopfzeile: zwei Namen, dann „+N“. */
const schiffeText = (s: string[] | null | undefined) =>
  !s?.length ? null : s.length <= 2 ? s.join(' / ') : `${s.slice(0, 2).join(' / ')} +${s.length - 2}`;

/** Schadensarten eines Wertesatzes, sortiert ('energy+physical'), '' ohne Schaden. */
const schadensSchluessel = (s: ItemStats | null | undefined) =>
  Object.keys(s?.damage ?? {}).filter((k) => (s!.damage as Record<string, number>)[k] > 0).sort().join('+');
const DMG_KEY: Record<string, ItemUIKey> = {
  physical: 'dmgPhysical', energy: 'dmgEnergy', distortion: 'dmgDistortion',
  thermal: 'dmgThermal', biochemical: 'dmgBio', stun: 'dmgStun',
};

/**
 * Kopfzeilen ALLER Ausfuehrungen eines Items, in der Reihenfolge von
 * `game.variants`. Gleich grosse Ausfuehrungen tragen dazu, worin sie sich
 * unterscheiden — sonst stuenden zwei gleiche Ueberschriften untereinander
 * („S7 · Behring“ fuer die Laser- und die ballistische M9A):
 *   - das Teil, wenn es ein anderes ist („Helme“ / „Beine“ / „Torso“),
 *   - die Schadensart („Energie“ / „Physisch“),
 *   - die Klasse, wenn das Spiel sie verschieden fuehrt.
 * Bleiben Kopfzeilen gleich — seit dem 03.12.2026 trennt die Regel auch
 * Records, die sich nur in ihren Werten unterscheiden (Panzerung je Schiff,
 * Turm-Fassung einer Waffe) —, steht dahinter:
 *   - die Schiffe, die sie ab Werk tragen, wenn keine andere dieselben nennt,
 *   - sonst der erste Wert, den keine der anderen gleich traegt.
 * Erst wenn auch das nicht trennt, zaehlt eine Nummer sie durch.
 * Zwilling in assets/items-werkbank.js (variantKoepfe).
 */
export function variantHeads(i: Item, lang: Locale): string[] {
  const vs = i.game?.variants ?? [];
  const koepfe = grundKoepfe(i, lang);
  const gruppen = new Map<string, number[]>();
  koepfe.forEach((k, i) => gruppen.set(k, [...(gruppen.get(k) ?? []), i]));
  for (const [k, idx] of gruppen) {
    if (idx.length < 2) continue;
    const auswahl = idx.map((i) => vs[i]);
    const schiffe = auswahl.map((v) => schiffeText(v.schiffe));
    const zeilen = auswahl.map((v) => statRows(v.stats, lang));
    const werte = zeilen.map((zs) => new Map(zs));
    idx.forEach((i, j) => {
      if (schiffe[j] && schiffe.every((s, o) => o === j || s !== schiffe[j])) { koepfe[i] = `${k} · ${schiffe[j]}`; return; }
      const z = zeilen[j].find(([l, w]) => werte.every((m, o) => o === j || m.get(l) !== w));
      if (z) koepfe[i] = `${k} · ${z[0]} ${z[1]}`;
    });
  }
  return durchgezaehlt(koepfe);
}

/** Laufende Nummer je mehrfach vorkommendem Schluessel (1, 2 …), null bei einmaligem. */
function nummern(schluessel: string[]): (number | null)[] {
  const zahl = new Map<string, number>();
  for (const k of schluessel) zahl.set(k, (zahl.get(k) ?? 0) + 1);
  const lauf = new Map<string, number>();
  return schluessel.map((k) => {
    if ((zahl.get(k) ?? 0) < 2) return null;
    const n = (lauf.get(k) ?? 0) + 1;
    lauf.set(k, n);
    return n;
  });
}

/** Gleiche Texte bekommen „· 1“, „· 2“ … in ihrer Reihenfolge. */
function durchgezaehlt(koepfe: string[]): string[] {
  const n = nummern(koepfe);
  return koepfe.map((k, i) => (n[i] === null ? k : `${k} · ${n[i]}`));
}

/** Kopfzeilen ohne Schiffe, Werte und Nummer: Groesse, Hersteller, Grade, Teil, Schadensart, Klasse. */
function grundKoepfe(i: Item, lang: Locale): string[] {
  const t = itemT(lang);
  const vs = i.game?.variants ?? [];
  const kat = (v: ItemVariant) => v.category ?? i.category;
  return vs.map((v) => {
    const grade = v.grade && hasMeaningfulGrade(i) ? v.grade : null;
    const teile = [`S${v.size}`, mfrName(v.manufacturer), grade ? `${t('specGrade')} ${grade}` : null];
    // Das Teil steht dabei, sobald eine andere Ausfuehrung ein anderes ist,
    // auch bei anderer Groesse: „S1 · MISC · Tankduesen“ / „S2 · MISC ·
    // Tankarme“ (RN-7s, 03.12.2026) — die Groesse allein sagt nicht, welches
    // Teil die Laeden fuehren.
    if (vs.some((x) => x !== v && kat(x) !== kat(v))) teile.push(blattName(kat(v), lang));
    const gleich = vs.filter((x) => x !== v && x.size === v.size);
    if (gleich.length) {
      const sch = schadensSchluessel(v.stats);
      if (sch && gleich.some((x) => schadensSchluessel(x.stats) !== sch))
        teile.push(sch.split('+').map((d) => (DMG_KEY[d] ? t(DMG_KEY[d]) : d)).join(' / '));
      if (v.class && gleich.some((x) => (x.class ?? null) !== v.class)) teile.push(v.class);
    }
    return teile.filter(Boolean).join(' · ');
  });
}

/**
 * Ab so vielen Varianten steht der Abschnitt als eine Tabelle statt als Block
 * je Variante: der Interne Tank hat 136 (je Schiff eine Fuellmenge), der
 * Fernturm 62 — als Bloecke war das eine endlose Liste (03.12.2026).
 * Zwilling in assets/items-werkbank.js (VAR_TABELLE_AB).
 */
export const VARIANT_TABELLE_AB = 9;

/** Schiffe einer Variante fuer die Tabellenzelle: bis vier Namen, sonst drei und „+N“. */
const schiffeZelle = (s: string[] | null | undefined) =>
  !s?.length ? null : s.length <= 4 ? s.join(', ') : `${s.slice(0, 3).join(', ')} +${s.length - 3}`;

export interface VariantTabelle {
  /** Werte, die alle Varianten gleich tragen — einmal ueber der Tabelle. */
  readonly gemeinsam: Row[];
  /** Werte, in denen sich die Varianten unterscheiden — je eine Spalte. */
  readonly spalten: string[];
  /** Ob irgendeine Variante Schiffe ab Werk nennt (dann eine Spalte dafuer). */
  readonly mitSchiffen: boolean;
  readonly zeilen: { readonly kopf: string; readonly schiffe: string | null; readonly alleSchiffe: string | null; readonly werte: (string | null)[] }[];
}

/**
 * Die Varianten als Tabelle, oder null unter VARIANT_TABELLE_AB. Eine Zeile je
 * Variante: Grundkopf (Groesse, Hersteller …), Schiffe ab Werk, und je Wert,
 * der nicht bei allen gleich ist, eine Spalte. Sortiert nach Groesse, dann
 * Schiffen, dann Kopf; zwei Zeilen, die in allem gleich sind, zaehlt der Kopf
 * durch — keine Zeile steht doppelt (verify:geschwister [5]).
 */
export function variantTabelle(i: Item, lang: Locale): VariantTabelle | null {
  const vs = i.game?.variants ?? [];
  if (vs.length < VARIANT_TABELLE_AB) return null;
  const grund = grundKoepfe(i, lang);
  const reihen = vs.map((v) => new Map(statRows(v.stats, lang)));
  const labels: string[] = [];
  for (const m of reihen) for (const l of m.keys()) if (!labels.includes(l)) labels.push(l);
  const gleich = (l: string) => reihen.every((m) => m.has(l) && m.get(l) === reihen[0].get(l));
  const gemeinsam = labels.filter(gleich).map((l): Row => [l, reihen[0].get(l)!]);
  const spalten = labels.filter((l) => !gleich(l));
  const roh = vs.map((v, k) => ({
    k, size: v.size, kopf: grund[k], schiffe: schiffeZelle(v.schiffe),
    alleSchiffe: v.schiffe?.length ? v.schiffe.join(', ') : null,
    werte: spalten.map((l) => reihen[k].get(l) ?? null),
  }));
  roh.sort((a, b) => a.size - b.size ||
    (a.schiffe === null ? 1 : 0) - (b.schiffe === null ? 1 : 0) ||
    (a.schiffe ?? '').localeCompare(b.schiffe ?? '', 'en') ||
    a.kopf.localeCompare(b.kopf, 'en') || a.k - b.k);
  // Gleiche Zeilen (Kopf, Schiffe und alle Werte) zaehlt der Kopf durch
  const n = nummern(roh.map((z) => JSON.stringify([z.kopf, z.alleSchiffe, z.werte])));
  const zeilen = roh.map((z, j) => ({
    kopf: n[j] === null ? z.kopf : `${z.kopf} · ${n[j]}`,
    schiffe: z.schiffe, alleSchiffe: z.alleSchiffe, werte: z.werte,
  }));
  return { gemeinsam, spalten, mitSchiffen: roh.some((z) => z.schiffe), zeilen };
}

/**
 * Plaetze eines Halters (Krisz 03.12.2026: „wie viele bombs da reinkönnen …
 * es sollte grundsätzlich dabei stehen"): Bezeichnung nach der Art der
 * Munition, Wert „8 × S1" (Spanne „8 × S1–S3", mehrere Gruppen mit „+").
 * Dieselbe Regel steht in assets/items-werkbank.js (ordnanceZeile).
 */
const ORD_ART: Record<string, ItemUIKey> = {
  bomb: 'statOrdBomb', missile: 'statOrdMissile', torpedo: 'statOrdTorpedo',
  groundMissile: 'statOrdGround', 'missile+torpedo': 'statOrdMissileTorpedo',
};
export function ordnanceRow(o: OrdnanceGroup[] | null | undefined, lang: Locale): Row | null {
  if (!o?.length) return null;
  const t = itemT(lang);
  const arten = [...new Set(o.flatMap((g) => g.kinds))].sort().join('+');
  const wert = o.map((g) => `${g.count} × ${g.sizeMin != null ? `S${g.sizeMin}–S${g.size}` : `S${g.size}`}`).join(' + ');
  return [t(ORD_ART[arten] ?? 'statOrdnance'), wert];
}

/** Alle darstellbaren Werte des Items, in der Reihenfolge des Finder-Modals. */
export function statEntries(i: Item, lang: Locale): Row[] {
  return statRows(i.game?.stats, lang);
}

/** Wie statEntries, aber direkt auf einem Wertesatz — fuer die Varianten. */
export function statRows(s: ItemStats | null | undefined, lang: Locale): Row[] {
  if (!s) return [];
  const t = itemT(lang);
  const n = (v: number) => num(v, lang);
  const out: Row[] = [];

  // Verfolgungssignal zuerst: bei Raketen die Angabe, nach der man waehlt
  // (Krisz 03.12.2026), mit dem Wort des Spiels
  if (s.tracking) out.push([t('statTracking'), t(`trk${s.tracking}` as ItemUIKey)]);
  if (s.damage) {
    const d = formatDamage(s.damage, lang);
    if (d) out.push([t('statDamage'), d]);
  }
  // Schaden je Schuss zaehlt alle Kugeln (29.11.2026); die Zahl der Kugeln
  // steht daneben, damit „120" bei einer Schrotflinte lesbar bleibt.
  if (s.pellets) out.push([t('statPellets'), n(s.pellets)]);
  if (s.damageCharged) {
    const d = formatDamage(s.damageCharged, lang);
    if (d) out.push([t('statDamageCharged'), d]);
  }
  if (s.explosionDamage) {
    const d = formatDamage(s.explosionDamage, lang);
    if (d) out.push([t('statExplosion'), d]);
  }
  if (s.blastRadius) out.push([t('statBlast'), `${n(s.blastRadius)} m`]);
  if (s.fireRate) out.push([t('statFireRate'), `${n(s.fireRate)} ${t('unitRpm')}`]);
  if (s.dps) out.push([t('statDps'), n(s.dps)]);
  if (s.magazine) out.push([t('statMagazine'), n(s.magazine)]);
  const ord = ordnanceRow(s.ordnance, lang);
  if (ord) out.push(ord);
  if (s.shieldHp) out.push([t('statShieldHp'), n(s.shieldHp)]);
  if (s.regen) out.push([t('statRegen'), `${n(s.regen)}/s`]);
  if (s.driveSpeed) out.push([t('statQtSpeed'), `${n(Math.round(s.driveSpeed / 1e6))} Mm/s`]);
  // Flugblaetter: Flugwerte wie auf dem Schiffsblatt (IA C8, 26.11.2026)
  if (s.scmSpeed) out.push([t('statScm'), `${n(s.scmSpeed)} m/s`]);
  if (s.maxSpeed) out.push([t('statMaxSpeed'), `${n(s.maxSpeed)} m/s`]);
  if (s.boostForward) out.push([t('statBoost'), `${n(s.boostForward)} m/s`]);
  if (s.pitch) out.push([t('statPitch'), `${n(s.pitch)} °/s`]);
  if (s.yaw) out.push([t('statYaw'), `${n(s.yaw)} °/s`]);
  if (s.roll) out.push([t('statRoll'), `${n(s.roll)} °/s`]);
  if (s.cooldown) out.push([t('statCooldown'), `${n(s.cooldown)} s`]);
  if (s.coolingRate) out.push([t('statCooling'), n(s.coolingRate)]);
  if (s.powerOutput) out.push([t('statPower'), n(s.powerOutput)]);
  if (s.fuelCapacity) out.push([t('statFuel'), n(s.fuelCapacity)]);
  if (s.sensitivity) out.push([t('statSensitivity'), n(s.sensitivity)]);
  if (s.jammerRange) out.push([t('statJammer'), `${n(s.jammerRange)} m`]);
  if (s.empRadius) out.push([t('statEmpRadius'), `${n(s.empRadius)} m`]);
  if (s.distortionDamage) out.push([t('statDistortion'), n(s.distortionDamage)]);
  if (s.chargeTime) out.push([t('statCharge'), `${n(s.chargeTime)} s`]);
  if (s.resist) {
    const r = formatResist(s.resist, lang);
    if (r) out.push([t('statResist'), r]);
  }
  if (s.tempMin != null && s.tempMax != null)
    out.push([t('statTemp'), `${s.tempMin} / ${s.tempMax} °C`]);
  if (s.radiation) out.push([t('statRadiation'), `${n(s.radiation)} REM`]);
  // Kein Sauerstoff-Eintrag: `oxygen` ist die Atemluft-Kapazitaet des Helms
  // (atmosphereCapacity), bei allen Helmen 0.02 und keine Zeitangabe; die
  // Zeile "Sauerstoff-Vorrat 0,02 s" war falsch und unterschied nichts.
  if (s.ndr) out.push([t('statNdr'), n(s.ndr)]);
  if (s.effects && s.effects.length) out.push([t('statEffects'), s.effects.join(', ')]);
  // µSCU-genau wie das Volumen-Chip (0,0105 SCU = 10.500 µSCU), nicht auf drei Stellen gerundet
  if (s.storageScu) out.push([t('statStorage'), `${num(s.storageScu, lang, 6)} SCU`]);
  if (s.lifetime) out.push([t('statLifetime'), `${n(s.lifetime)} s`]);
  // Bergbau-Module und -Gadgets: jede Wirkung mit Vorzeichen, in der Folge von
  // WIRKUNGEN (scripts/lib/bergbau-wirkung.mjs); additiv ohne Einheit
  const berg = s.bergbau, bergPlus = s.bergbauPlus;
  if (berg || bergPlus) {
    for (const w of WIRKUNGEN) {
      const v = berg?.[w.k], p = bergPlus?.[w.k];
      if (v != null) out.push([t(w.zeile as ItemUIKey), `${vorzeichen(v, lang)} %`]);
      if (p != null) out.push([t(w.zeile as ItemUIKey), vorzeichen(p, lang)]);
    }
  }
  if (s.modDuration) out.push([t('statModDuration'), `${n(s.modDuration)} s`]);
  if (s.modUses) out.push([t('statModUses'), n(s.modUses)]);
  if (s.health) out.push([t('statHealth'), n(s.health)]);
  return out;
}

/** Bergbau-Wirkung mit Vorzeichen („+15", „−15,5"), wie die Werkbank (wirkWert). */
export function vorzeichen(v: number, lang: Locale): string {
  return `${v > 0 ? '+' : '\u2212'}${num(Math.abs(v), lang)}`;
}

/** Schluessel-Wert fuer Karten-Badge und Meta-Description. */
export function primaryStat(i: Item, lang: Locale): Row | null {
  const s = i.game?.stats;
  if (!s) return null;
  const t = itemT(lang);
  const n = (v: number) => num(v, lang);
  if (s.dps) return [t('statDps'), `${n(s.dps)} DPS`];
  if (s.shieldHp) return [t('statShieldHp'), `${n(s.shieldHp)} HP`];
  if (s.driveSpeed) return [t('statQtSpeed'), `${n(Math.round(s.driveSpeed / 1e6))} Mm/s`];
  if (s.coolingRate) return [t('statCooling'), n(s.coolingRate)];
  if (s.powerOutput) return [t('statPower'), n(s.powerOutput)];
  if (s.jammerRange) return [t('statJammer'), `${n(s.jammerRange)} m`];
  if (s.empRadius) return [t('statEmpRadius'), `${n(s.empRadius)} m`];
  if (s.fuelCapacity) return [t('statFuel'), n(s.fuelCapacity)];
  if (s.scmSpeed) return [t('statScm'), `${n(s.scmSpeed)} m/s`];
  // Halter: die Plaetze sagen mehr als die Bauteil-HP
  const ord = ordnanceRow(s.ordnance, lang);
  if (ord) return ord;
  if (s.damage) {
    let tot = 0;
    for (const k of DMG_ORDER) tot += s.damage[k] ?? 0;
    if (tot > 0) return [t('statDamage'), n(Math.round(tot * 10) / 10)];
  }
  // Nur der Ruestungs-Multiplikator taugt als Einzelwert; die Schild-Spanne
  // steht in der Tabelle (Schilde haben ohnehin shieldHp als Kennwert).
  if (typeof s.resist?.physical === 'number')
    return [t('statResist'), `${Math.round((1 - s.resist.physical) * 100)}%`];
  if (s.ndr) return [t('statNdr'), `${n(s.ndr)} NDR`];
  if (s.sensitivity) return [t('statSensitivity'), n(s.sensitivity)];
  if (s.storageScu) return [t('statStorage'), `${num(s.storageScu, lang, 6)} SCU`];
  if (s.health) return [t('statHealth'), `${n(s.health)} HP`];
  return null;
}
