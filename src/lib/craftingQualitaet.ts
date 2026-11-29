// Rechenweg der Qualitaets-Simulation fuer den Bau (Bauplan-Blatt), aus
// DERSELBEN Datei, die die Crafting-Werkbank im Browser laedt:
// assets/crafting-qualitaet.js. Sie ist ein klassisches Skript ohne Module
// (crafting-app.js ist ES5 ohne Bundler), deshalb laeuft sie hier einmal in
// einem eigenen vm-Kontext und haengt ihre Funktionen an dessen `self`.
// Eine zweite Fassung in TypeScript waere genau die Drift, die das Tor
// verify:crafting-richtung verhindern soll.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import type { BlueprintEntry, QualityEffect } from './crafting';

export type Besser = 'hoch' | 'niedrig' | 'offen';
export type Urteil = 'besser' | 'schlechter' | 'gleich' | null;

export interface QualitaetsZeile {
  stat: string;
  mult: boolean;
  anzeige: QualityEffect['display'];
  besser: Besser | null;
  anteil: number;
  lo: number;
  hi: number;
  basis: number | null;
  index: boolean;
  vorher?: number;
  wert: number;
  prozent?: number;
  urteil: Urteil;
  gegen: boolean;
}

export interface CraftQualitaet {
  BESSER: Record<string, Besser>;
  ANZEIGEN: Record<string, boolean>;
  modBei(qe: QualityEffect, q: number): number;
  beitrag(qe: QualityEffect, q: number): number;
  richtung(qe: QualityEffect): -1 | 0 | 1;
  urteil(stat: string, delta: number): Urteil;
  gegenRegel(qe: QualityEffect): boolean;
  grundwert(stat: string, st: BlueprintEntry['item_stats'], anzeige: QualityEffect['display']): number | null;
  simuliere(rezept: BlueprintEntry, qualitaet: (gi: number) => number): QualitaetsZeile[];
}

const kontext: { self: { VBCraftQualitaet?: CraftQualitaet } } = { self: {} };
runInNewContext(readFileSync('assets/crafting-qualitaet.js', 'utf8'), kontext, { filename: 'assets/crafting-qualitaet.js' });
const geladen = kontext.self.VBCraftQualitaet;
if (!geladen) throw new Error('assets/crafting-qualitaet.js hat VBCraftQualitaet nicht gesetzt');
export const CQ: CraftQualitaet = geladen;
