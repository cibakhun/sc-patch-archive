// Patch text resolution DE/EN (Stufe 3).
// Der übersetzte Patch-Content liegt in src/data/patches-en.json (index-aligned
// zu src/data/patches/*.json). mergePatchEn() legt ihn strukturerhaltend über
// die DE-Daten; strukturelle Felder (version/codename/palette/trailer/kind/
// topicSlug/slug/unverified) bleiben aus DE. Der Zeitraum eines Events
// (events[].period) ist KEIN Strukturfeld: er ist deutscher Text ("28. Jan –
// 28. Feb 2025", "saisonal") und stand bis 04.11.2026 so auf den englischen
// Patch-Seiten (verify:sprache Regeln 8 und 10).
import type { CollectionEntry } from 'astro:content';
import patchesEn from '../data/patches-en.json';
import type { Locale } from './ui';

type PatchData = CollectionEntry<'patches'>['data'];

const EN = (patchesEn as { patches: Record<string, any> }).patches;

// era-Enum -> EN (Nav-Dropdown-Kopf, Patch-Seiten)
export const ERA_EN: Record<string, string> = {
  'Pyro-Ära': 'Pyro Era',
  'Sturm & Stahl': 'Storm & Steel',
  'Onyx & Heilung': 'Onyx & Healing',
  'Neue Horizonte': 'New Horizons',
  'Tactical Strike': 'Tactical Strike',
  Frontier: 'Frontier',
};
export function eraLabel(era: string, lang: Locale): string {
  return lang === 'en' ? ERA_EN[era] ?? era : era;
}

/**
 * Codenamen sind strukturell (englische Eigennamen) und liegen deshalb NICHT in
 * patches-en.json. Ausnahme: die wenigen beschreibenden Titel von Point-Releases,
 * die auf Deutsch verfasst sind — die brauchen eine EN-Fassung.
 */
const CODENAME_EN: Record<string, string> = {
  '5-0-0': 'Catalogue Update 5.0',
  '4-0-1': 'Stability & Save Stanton II',
};
export function codenameLabel(id: string, codename: string, lang: Locale): string {
  return lang === 'en' ? CODENAME_EN[id] ?? codename : codename;
}

/** at(index) mit Fallback auf das DE-Objekt, falls EN fehlt/kürzer */
function pick<T>(enArr: any[] | undefined, i: number, de: T, keys: (keyof T)[]): T {
  const e = enArr?.[i];
  if (!e) return de;
  const out: any = { ...de };
  for (const k of keys) if (e[k as string] != null) out[k] = e[k as string];
  return out;
}

/**
 * Patch-Daten in der Zielsprache. lang='de' -> unverändert. lang='en' ->
 * EN-Freitext über die DE-Struktur gelegt (mit DE-Fallback pro Feld).
 */
export function mergePatchEn(id: string, data: PatchData, lang: Locale): PatchData {
  if (lang !== 'en') return data;
  const en = EN[id];
  if (!en) return data;
  return {
    ...data,
    // Ueber codenameLabel(): wer mergePatchEn() nimmt, bekommt auch den
    // englischen Codenamen ("Stabilität & Save Stanton II" stand bis
    // 04.11.2026 auf sieben EN-Seiten; verify:sprache Regel 10).
    codename: codenameLabel(id, data.codename, lang),
    tagline: en.tagline ?? data.tagline,
    summary: en.summary ?? data.summary,
    dateDisplay: en.dateDisplayEn ?? data.dateDisplay,
    keyFacts: data.keyFacts.map((f, i) => pick(en.keyFacts, i, f, ['label', 'value'])),
    features: data.features.map((f, i) => {
      const merged = pick(en.features, i, f, ['name', 'system', 'desc']);
      const ef = en.features?.[i]?.facts;
      if (ef && f.facts) merged.facts = f.facts.map((x, j) => pick(ef, j, x, ['label', 'value']));
      return merged;
    }),
    ships: data.ships.map((s, i) => pick(en.ships, i, s, ['role', 'status', 'notes'])),
    events: data.events.map((e, i) => pick(en.events, i, e, ['name', 'period', 'desc'])),
    fixesNote: en.fixesNote ?? data.fixesNote,
    wipe: en.wipe ?? data.wipe,
    topics: data.topics.map((tp, i) => pick(en.topics, i, tp, ['title'])),
  } as PatchData;
}
