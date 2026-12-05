// ausfuehrungKlasse.ts — welche Ausfuehrung eines Katalog-Items ein
// bestimmter Spiel-Record ist.
//
// Die Serienbelegung (src/data/ship-loadouts.json) nennt je Teil Name, Groesse
// und Record-Klasse (`cls`). Seit dem 03.12.2026 trennt die Ausfuehrungs-Regel
// (scripts/lib/item-ausfuehrung.mjs) auch gleich grosse Teile eines Namens
// nach ihren Werten: die PyroBurst Scattergun der Sabre Comet (70 Schuss/min)
// ist eine andere Ausfuehrung als die erste ihrer Groesse (40 Schuss/min).
// Name + Groesse waehlen dann die falsche; die Klasse waehlt die richtige.
// Eine Ausfuehrung fuehrt ihre eigene Klasse (`cls`) und die Record-Ids der
// uebrigen Records (`guidAliases`); deren Klassen stehen im Nachweis des
// Datenlaufs (src/data/item-geschwister.json).
import NACHWEIS from '../data/item-geschwister.json';
import type { ItemVariant } from './items';

const STAMM = new Map<string, string>();
for (const g of (NACHWEIS as unknown as { gruppen: { recs: unknown[][] }[] }).gruppen)
  for (const r of g.recs) STAMM.set(String(r[0]), String(r[1]).replace(/\.xml$/i, '').toLowerCase());

/** Index der Ausfuehrung, zu der der Record dieser Klasse gehoert; -1 ohne Treffer. */
export function ausfuehrungFuerKlasse(variants: readonly ItemVariant[] | null | undefined, cls: string | null | undefined): number {
  if (!variants?.length || !cls) return -1;
  const k = cls.toLowerCase();
  return variants.findIndex((v) => v.cls === k || (v.guidAliases ?? []).some((g) => STAMM.get(g) === k));
}

/** Alle Record-Klassen einer Ausfuehrung (eigene und die der guidAliases). */
export function klassenDerAusfuehrung(v: ItemVariant): string[] {
  const out = v.cls ? [v.cls] : [];
  for (const g of v.guidAliases ?? []) { const s = STAMM.get(g); if (s) out.push(s); }
  return out;
}
