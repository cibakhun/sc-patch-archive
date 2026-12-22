// bezugswege.ts — „So bekommst du es": alle Wege zu einem Item an einer Stelle.
//
// Warum es das gibt (UX-Audit 24.11.2026, Paket D1): 72 % der Einstiege landen
// auf einem Datenblatt, das Item-Blatt ist der groesste. Es nannte Kaufen und
// Loot in einer Preistabelle, Herstellen ganz unten, und Missionen nie:
// Item -> Mission war 0 %, obwohl „Blueprint -> Mission" der haeufigste
// Uebergang der ganzen Seite ist. Hier stehen die Wege, die die Daten
// hergeben, nebeneinander, jeder mit seinem naechsten Schritt:
//   Kaufen     Kauf- und Haendlerzeilen, nach Sternsystem gebuendelt
//   Finden     Loot-Zeilen (bestaetigt / eigene Recherche / unbekannt)
//   Herstellen Bauplan + die Missionen, die ihn geben (oder: Quelle unbekannt)
//   Wikelo     Tauschgeschaefte, die das Item GEBEN (verlangen ist kein Weg)
//   Missionslohn  Missionen, die das fertige Item bei Erfolg auszahlen (src/lib/missionLohn.ts)
//   Ab Werk    Schiffe, auf denen das Teil serienmaessig sitzt
//   Sonderweg  Exklusiv-Zeilen (Promo, Concierge …)
//   Spielermarkt  Durchschnitt der Spieler-Angebote auf UEX, nur fuer Items,
//              die kein Shop im Spiel fuehrt (Krisz 03.12.2026, src/lib/uexMarkt.ts)
// Nur lesen, nichts erfinden: ein Weg ohne Daten fehlt, statt geraten zu werden.
import { minPrice, pageItemIds, pageItems, sortedObtain, type Item, type Obtain } from './items';
import { blueprints, blueprintsByMission, craftDb, itemForBlueprint, recipeForItem, type BlueprintEntry } from './crafting';
import ZERLEGEN from '../../assets/dismantling-items.json';
import ROHSTOFFE from '../data/commodity-prices.json';
import type { Locale } from '../i18n/ui';
import { missionBySlug, missionName, missionVollname, missionZusatz, seoTitle } from './missions';
import {
  schiffeZumTeil, shopSystem, stockShips, wikeloBlueprintTrades, wikeloTrades, SYSTEME,
  type SternSystem, type StockShip,
} from './itemLinks';
import { marktFuer, type MarktEintrag } from './uexMarkt';
import { missionenMitLohn } from './missionLohn';

export interface KaufGruppe {
  /** null = Ort ohne sichere Systemangabe */
  system: SternSystem | null;
  stellen: number;
  ab: number;
}

export interface MissionsWeg {
  slug: string;
  /** Name wie auf der Missionsseite: titel, mit zusatz in Klammern */
  label: string;
  /** Spieltitel (englisch, auf DE mit lang="en" auszuzeichnen) */
  titel: string;
  /** was gleichnamige Missionen unterscheidet, in der Sprache der Seite ('' = nichts) */
  zusatz: string;
  /** hat eine eigene Missions-Seite (sonst nur Text) */
  seite: boolean;
}

export interface Bezugswege {
  kaufen: { ab: number; stellen: number; gruppen: KaufGruppe[] } | null;
  finden: { bestaetigt: Obtain[]; recherche: Obtain[]; unbekannt: boolean } | null;
  herstellen: {
    bp: BlueprintEntry;
    /** verschiedene Missionstitel, beste zuerst (mit Seite, hoechste Chance) */
    missionen: MissionsWeg[];
    /** Bauplan per Wikelo-Tausch */
    wikelo: number;
  } | null;
  /** Wikelo-Tauschgeschaefte, die das Item geben */
  wikelo: number;
  /** Missionen, die das fertige Item bei Erfolg auszahlen (kein Bauplan, kein Loot) */
  missionLohn: MissionsWeg[];
  abWerk: StockShip[];
  /** Schiffsgebundenes Teil: kommt mit diesem Schiff (D6), nur ohne abWerk */
  schiff: StockShip[];
  sonderweg: Obtain[];
  /** Spielermarkt auf UEX (nur ohne Shop im Spiel), null = keine Angebote bekannt */
  markt: MarktEintrag | null;
  /** Zahl der Wege, die die Daten kennen (0 = keiner) */
  anzahl: number;
}

const istKauf = (o: Obtain) => (o.kind === 'shop' || o.kind === 'vehicle') && o.price != null && o.price > 0;

/** Kaufzeilen je System: Stanton, Pyro, Nyx, dann die ohne Angabe. */
export function kaufGruppen(rows: Obtain[]): KaufGruppe[] {
  const by = new Map<SternSystem | null, KaufGruppe>();
  for (const o of rows) {
    if (!istKauf(o)) continue;
    const sys = shopSystem(o.loc);
    const g = by.get(sys);
    if (g) {
      g.stellen++;
      if (o.price! < g.ab) g.ab = o.price!;
    } else by.set(sys, { system: sys, stellen: 1, ab: o.price! });
  }
  return [...SYSTEME, null].map((s) => by.get(s)).filter((g): g is KaufGruppe => !!g);
}

/** Gruppe der Bezugsquellen-Tabelle: ein System, mehrere, oder ohne Angabe. */
export type GruppenSchluessel = SternSystem | 'mehrere' | null;
export interface TabellenZeile { o: Obtain; systeme: SternSystem[] }
export interface TabellenGruppe { system: GruppenSchluessel; rows: TabellenZeile[] }

/**
 * In welchen Systemen gilt eine Bezugszeile? Bestaetigte Fundorte nennen
 * ihre Systeme selbst (wo), Kaufzeilen ueber den Ort (shopSystem).
 */
function zeilenSysteme(o: Obtain): SternSystem[] {
  if (o.kind === 'exclusive') return [];
  if (o.wo) {
    const keys = Object.keys(o.wo).map((k) => k.toLowerCase());
    return SYSTEME.filter((s) => keys.includes(s.toLowerCase()));
  }
  const s = shopSystem(o.loc);
  return s ? [s] : [];
}

/**
 * Die Bezugsquellen-Tabelle nach Sternsystem (D5): Stanton, Pyro, Nyx, dann
 * Fundorte in mehreren Systemen, dann Zeilen ohne sichere Angabe. Reihenfolge
 * in der Gruppe bleibt (guenstigste zuerst). Wer in Pyro spielt, will nicht an
 * sieben Stanton-Laeden vorbei.
 */
export function tabellenGruppen(rows: Obtain[]): TabellenGruppe[] {
  const by = new Map<GruppenSchluessel, TabellenZeile[]>();
  for (const o of rows) {
    const systeme = zeilenSysteme(o);
    const k: GruppenSchluessel = systeme.length === 1 ? systeme[0] : systeme.length > 1 ? 'mehrere' : null;
    const g = by.get(k);
    const z = { o, systeme };
    if (g) g.push(z);
    else by.set(k, [z]);
  }
  const reihe: GruppenSchluessel[] = [...SYSTEME, 'mehrere', null];
  return reihe.filter((s) => by.has(s)).map((s) => ({ system: s, rows: by.get(s)! }));
}

/**
 * Wie viele Bauplaene teilen sich den Pool dieser Mission (UX-Audit D4)?
 * Die Spieldaten nennen die Chance des POOLS (bei 3.763 von 3.798
 * Zuordnungen 1, also 100 %); welcher Bauplan daraus kommt, entscheidet der
 * Zufall, und alle tragen dasselbe Gewicht. „100 %" am Bauplan las sich wie
 * „jedes Mal genau dieser". Dieselbe Zahl zeigt die Missionsseite.
 */
export const poolGroesse = (missionId: string): number => blueprintsByMission.get(missionId)?.length ?? 0;

/** Pool-Schluessel -> Missionen, die aus ihm ziehen. */
const missionenJePool = (() => {
  const by = new Map<string, Set<string>>();
  for (const m of missionBySlug.values()) {
    for (const p of m.blueprints ?? []) {
      const s = by.get(p.poolKey);
      if (s) s.add(m.slug);
      else by.set(p.poolKey, new Set([m.slug]));
    }
  }
  return by;
})();

/**
 * Groesse des Pools, aus dem DIESER Bauplan in dieser Mission kommt — als
 * Spanne, wo sie nicht feststeht (Review #434). 83 der 326 Missionsfamilien
 * mit Bauplan ziehen aus mehreren Pools (die Kopfgeld-Familien etwa aus vier,
 * 7 + 5 + 5 + 8); poolGroesse() zaehlt dort alle Bauplaene der Familie, und
 * die Tabelle sagte „1 von 25“, wo der Pool des Bauplans 5 bis 8 fuehrt.
 *
 * Welcher Pool den Bauplan fuehrt:
 *  1. nennt der Datenlauf den Pool an der Mission (BlueprintMission.pool,
 *     scripts/datamine-crafting.mjs seit dieser Aenderung), dessen Groesse;
 *  2. sonst erschlossen: ein Pool kommt in Frage, wenn der Bauplan jede
 *     Mission nennt, die aus diesem Pool zieht. Bleibt eine Groesse, gilt
 *     sie; bleiben mehrere, die Spanne von der kleinsten zur groessten.
 *
 * Gezaehlt werden VERSCHIEDENE Bauplaene des Pools, wie Hinweis und
 * Missionsseite es sagen: drei Pools fuehren einen Bauplan doppelt
 * (VaughnGenerator 11 Eintraege, 10 Bauplaene; alle Gewichte 1), und die
 * Zahl der Eintraege hiesse dort „11 verschiedene“, wo die Mission 10 kennt.
 * Auch bei einem einzigen Pool zaehlt der Pool selbst, nicht die Bauplan-
 * Seiten der Familie (Review #434); ohne Pool-Daten bleibt poolGroesse().
 */
const verschiedene = (p: { blueprints: { name: string }[] }): number =>
  new Set(p.blueprints.map((b) => b.name.toLowerCase())).size;

export function poolSpanne(bp: BlueprintEntry, mission: { id: string; pool?: string }): { min: number; max: number } {
  const pools = missionBySlug.get(mission.id)?.blueprints ?? [];
  if (!pools.length) {
    const n = poolGroesse(mission.id);
    return { min: n, max: n };
  }
  if (pools.length === 1) {
    const n = verschiedene(pools[0]);
    return { min: n, max: n };
  }
  const genannt = mission.pool ? pools.find((p) => p.poolKey === mission.pool) : undefined;
  if (genannt) return { min: verschiedene(genannt), max: verschiedene(genannt) };
  const eigene = new Set((bp.missions ?? []).map((m) => m.id));
  const passend = pools.filter((p) => [...(missionenJePool.get(p.poolKey) ?? [])].every((slug) => eigene.has(slug)));
  const groessen = (passend.length ? passend : pools).map(verschiedene);
  return { min: Math.min(...groessen), max: Math.max(...groessen) };
}

/** Aussicht auf genau diesen Bauplan: Pool-Chance geteilt durch Pool-Groesse. */
const aussicht = (chance: number, pool: number) => chance / Math.max(pool, 1);

/** pool = groesster in Frage kommender Pool (zaehlt fuer die Reihenfolge), poolMin = kleinster. */
export interface MissionsZeile { slug: string; label: string; titel: string; zusatz: string; seite: boolean; chance: number; pool: number; poolMin: number }

/**
 * Name einer Mission in fremden Listen: derselbe wie auf ihrer Seite
 * (Titel mit unterscheidendem Zusatz, src/lib/missionTitel.ts, Paket F1).
 * Der Arbeitsname aus den Crafting-Daten bleibt nur, wo es keine Seite gibt.
 */
const missionsLabel = (m: { id: string; name: string }, lang: Locale): { label: string; titel: string; zusatz: string } => {
  const mission = missionBySlug.get(m.id);
  if (!mission) return { label: seoTitle(m.name), titel: seoTitle(m.name), zusatz: '' };
  return { label: missionVollname(mission, lang), titel: missionName(mission).titel, zusatz: missionZusatz(mission, lang) };
};

/** Alle Missionen eines Bauplans fuer die Tabelle, beste Aussicht zuerst. */
export function missionsZeilen(bp: BlueprintEntry, lang: Locale): MissionsZeile[] {
  return (bp.missions ?? [])
    .map((m) => {
      const { min, max } = poolSpanne(bp, m);
      return { slug: m.id, ...missionsLabel(m, lang), seite: missionBySlug.has(m.id), chance: m.drop_chance, pool: max, poolMin: min };
    })
    .sort((a, b) => aussicht(b.chance, b.pool) - aussicht(a.chance, a.pool) || a.label.localeCompare(b.label, 'en'));
}

/**
 * Missionen eines Bauplans als verschiedene Namen. Seit die Namen ihren
 * Zusatz tragen (Paket F1), lauten gleichnamige Missionen verschieden; was
 * dann noch gleich lautet, steht einmal, mit der ersten Mission mit Seite.
 */
export function missionsWege(bp: BlueprintEntry, lang: Locale): MissionsWeg[] {
  // Missionen mit eigener Seite zuerst, darin die beste Aussicht (D4).
  const list = missionsZeilen(bp, lang)
    .filter((m) => m.label)
    .sort((a, b) => Number(b.seite) - Number(a.seite));
  const seen = new Set<string>();
  const out: MissionsWeg[] = [];
  for (const m of list) {
    const k = m.label.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ slug: m.slug, label: m.label, titel: m.titel, zusatz: m.zusatz, seite: m.seite });
  }
  return out;
}

export function bezugswege(item: Item, lang: Locale): Bezugswege {
  const rows = sortedObtain(item);
  const ab = minPrice(item);
  const gruppen = kaufGruppen(rows);
  const kaufen = ab != null && gruppen.length
    ? { ab, stellen: gruppen.reduce((n, g) => n + g.stellen, 0), gruppen }
    : null;

  const lootRows = rows.filter((o) => o.kind === 'loot');
  const unbekannt = item.game?.lootable === true && item.obtain.length === 0;
  const finden = lootRows.length || unbekannt
    ? { bestaetigt: lootRows.filter((o) => o.ort), recherche: lootRows.filter((o) => !o.ort), unbekannt }
    : null;

  const bp = recipeForItem(item);
  const herstellen = bp ? { bp, missionen: missionsWege(bp, lang), wikelo: wikeloBlueprintTrades(bp.name) } : null;

  const wikelo = wikeloTrades(item)?.reward ?? 0;
  const missionLohn = lohnWege(item, lang);
  const abWerk = stockShips(item);
  const schiff = abWerk.length ? [] : schiffeZumTeil(item);
  // Das allgemeine Loot-Tag „InGameReward" sagt nur: kommt als Belohnung im
  // Spiel. Nennen die Spieldaten die Mission, steht sie selbst da — das Etikett
  // daneben wiederholte nur ungenauer (Most Special Wolf, 21.12.2026). Die
  // benannten Tags (InGameReward.Wikelo …) bleiben: sie sagen mehr.
  const sonderweg = rows.filter((o) => o.kind === 'exclusive' && !(missionLohn.length && o.reason === 'InGameReward'));
  const markt = marktFuer(item);

  const anzahl = [kaufen, finden, herstellen, wikelo > 0, missionLohn.length > 0, abWerk.length > 0, schiff.length > 0, sonderweg.length > 0, markt].filter(Boolean).length;
  return { kaufen, finden, herstellen, wikelo, missionLohn, abWerk, schiff, sonderweg, markt, anzahl };
}

/** Missionen, die das Item auszahlen, als Wege wie beim Bauplan (Name mit Zusatz, einmal je Name). */
export function lohnWege(item: Item, lang: Locale): MissionsWeg[] {
  const seen = new Set<string>();
  const out: MissionsWeg[] = [];
  for (const m of missionenMitLohn(item)) {
    const label = missionVollname(m, lang);
    const k = label.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ slug: m.slug, label, titel: missionName(m).titel, zusatz: missionZusatz(m, lang), seite: true });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label, 'en'));
}

/* ---------- Rezept-Materialien: kaufen und zerlegen (UX-Audit D8) ---------- */

// Die Zutatentabelle eines Bauplans verlinkte jedes Material nur auf seinen
// Abbauort. Wer nicht abbaut, fragte vergeblich: kann ich es kaufen, oder
// aus etwas zerlegen? Beides steht in den Daten:
//   Kaufen    ein Rohstoff-Terminal fuehrt einen Kaufpreis (buy != null)
//   Zerlegen  kaufbare Items, deren Rezept das Material enthaelt — ausser den
//             Materialien, die das Spiel beim Zerlegen nie zurueckgibt
//             (dismantle_blacklist, dieselbe Liste wie im Zerlege-Rechner)
// Vorgeschlagen wird das Item mit der meisten Ausbeute je aUEC Kaufpreis.
type ZerlegItem = { name: string; purchasePrice_aUEC?: number | null; recipe?: { name: string; quantity_cSCU: number }[] };
type Rohstoff = { name: string; buy: number | null };

const klein = (s: string) => s.trim().toLowerCase();
const seiteNachName = new Map<string, Item | null>();
for (const it of pageItems) {
  const k = klein(it.name);
  seiteNachName.set(k, seiteNachName.has(k) ? null : it);
}

// je Material alle kaufbaren Items mit Seite, beste Ausbeute je aUEC zuerst
const zerlegQuellen = new Map<string, Item[]>();
{
  const kandidaten = new Map<string, { item: Item; wert: number }[]>();
  for (const z of ZERLEGEN as unknown as ZerlegItem[]) {
    const preis = z.purchasePrice_aUEC;
    const seite = seiteNachName.get(klein(z.name));
    if (!preis || preis <= 0 || !seite) continue;
    // Ein Material kann in mehreren Rezeptzeilen stehen (SparkJet: Silicon 50
    // und 85 cSCU): erst je Material summieren, dann bewerten (Review #434).
    const jeMaterial = new Map<string, number>();
    for (const r of z.recipe ?? []) {
      if (!(r.quantity_cSCU > 0)) continue;
      const k = klein(r.name);
      jeMaterial.set(k, (jeMaterial.get(k) ?? 0) + r.quantity_cSCU);
    }
    for (const [k, menge] of jeMaterial) {
      const l = kandidaten.get(k);
      const e = { item: seite, wert: menge / preis };
      if (l) l.push(e);
      else kandidaten.set(k, [e]);
    }
  }
  for (const [k, l] of kandidaten) {
    l.sort((a, b) => b.wert - a.wert || a.item.name.localeCompare(b.item.name, 'en'));
    zerlegQuellen.set(k, [...new Map(l.map((e) => [e.item.id, e.item])).values()]);
  }
}

const sperrliste = new Set((craftDb.dismantle_blacklist ?? []).map(klein));
const kaufbar = new Map<string, boolean>(
  Object.values((ROHSTOFFE as unknown as { commodities: Record<string, Rohstoff> }).commodities)
    .map((c) => [klein(c.name), c.buy != null && c.buy > 0] as const),
);

export interface MaterialWege {
  /** true kaufbar, false nur verkaufbar, null unbekannt */
  kaufen: boolean | null;
  /** 'gesperrt' = gibt das Spiel beim Zerlegen nie zurueck */
  zerlegen: { item: Item; anzahl: number } | 'gesperrt' | null;
}

/**
 * Wege zu einem Rezept-Material. `ohne` ist das Item, das der Bauplan
 * herstellt: es zu zerlegen, um es zu bauen, waere kein Weg.
 */
export function materialWege(material: string, ohne?: string | null): MaterialWege {
  const k = klein(material);
  const quellen = (zerlegQuellen.get(k) ?? []).filter((it) => it.id !== ohne);
  return {
    kaufen: kaufbar.has(k) ? kaufbar.get(k)! : null,
    zerlegen: sperrliste.has(k) ? 'gesperrt' : quellen.length ? { item: quellen[0], anzahl: quellen.length } : null,
  };
}

/* ---------- Crafting-Werkbank: woher der Bauplan kommt ---------- */

// Krisz 27.11.2026 im Bericht „Datenblätter und Werkbänke“: „hier soll
// craftingwerkbank wie datenblatt funktionieren“ (Bauplan ohne Mission). Die
// Werkbank rendert im Browser; sie bekommt hier dieselben Antworten wie das
// Bauplan-Blatt, knapp verpackt fuer window.__CRAFT.wege (CraftingApp.astro).
// Wege je Material (Abbauen, Kaufen, Zerlegen) bekommt sie nicht: im Rezept
// ist der Materialname selbst der Link zu den Fundorten (Krisz 27.11.2026:
// „einfach auf den Namen der Material [klicken] und man kommt bei der Mining
// Seite raus“); die volle Liste steht weiter auf dem Bauplan-Blatt.
//   wik   Rezepte (Index), deren Bauplan Wikelo tauscht. Wikelo gibt heute
//         keinen Rezept-Rohstoff her (er verlangt nur welche); am Material
//         steht er deshalb nicht, sondern am Bauplan und am fertigen Item.
//   ohne  Rezepte ohne Mission -> Wege zum fertigen Item, wie „Was du
//         stattdessen tun kannst“ auf dem Blatt. Eine Zeichenkette statt
//         eines Objekts (rund 8 statt 17 KB je Seite): Eintraege durch „;“,
//         je Eintrag „<Index>:<Kaufpreis ab><Marken>“, Preis weggelassen,
//         wenn nicht kaufbar; Marken f finden, s ab Werk, w Wikelo,
//         m Missionsbelohnung (das fertige Item, nicht der Bauplan).
//         Beispiel „18:1097f;21:fs“. Nur Rezepte mit mindestens einem Weg.
export interface WerkbankWege {
  wik: number[];
  ohne: string;
}

export function werkbankWege(): WerkbankWege {
  const wik: number[] = [];
  const ohne: string[] = [];
  for (const b of blueprints) {
    if (wikeloBlueprintTrades(b.name) > 0) wik.push(b.index);
    if (b.missions?.length) continue;
    const it = itemForBlueprint(b);
    if (!it || !pageItemIds.has(it.id)) continue;
    const w = bezugswege(it, 'en');
    const finden = !!w.finden && (w.finden.bestaetigt.length > 0 || w.finden.recherche.length > 0);
    const marken = (finden ? 'f' : '') + (w.abWerk.length ? 's' : '') + (w.wikelo > 0 ? 'w' : '') + (w.missionLohn.length ? 'm' : '');
    const ab = w.kaufen?.ab && w.kaufen.ab > 0 ? String(Math.round(w.kaufen.ab)) : '';
    if (ab || marken) ohne.push(`${b.index}:${ab}${marken}`);
  }
  return { wik, ohne: ohne.join(';') };
}
