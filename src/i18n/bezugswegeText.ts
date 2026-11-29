// Texte fuer „So bekommst du es" (Item-Blatt) und „Woher kommt der Bauplan?"
// (Blueprint-Seite), UX-Audit Paket D1/D2, 24.11.2026.
//
// Eigene Datei statt ITEM_UI: Paket C arbeitet parallel an den Texttabellen
// in itemText.ts; dieser Block ist neu und gehoert nur zu diesen zwei
// Abschnitten. Gleiche Regeln wie dort: jeder Schluessel in beiden Sprachen,
// ein fehlender bricht den Bau ab (bwT), Spielnamen bleiben englisch.
import type { Locale } from './ui';

export const BEZUGSWEGE_UI = {
  de: {
    title: 'So bekommst du es',
    lead: 'Alle Wege zu diesem Item, die wir kennen. Details stehen weiter unten.',
    none: 'Für dieses Item kennen wir keinen Weg im Spiel.',
    tip: 'Weißt du, wie man es bekommt?',
    report: 'Hinweis melden',
    // Kaufen
    buy: 'Kaufen',
    buyFrom: 'ab {p}',
    buyStellen: '{n} Verkaufsstellen',
    buyStelle: '1 Verkaufsstelle',
    buyStellenIn: '{n} Verkaufsstellen in {sys}',
    buyStelleIn: '1 Verkaufsstelle in {sys}',
    buyGroup: '{sys} · {n} Stellen · ab {p}',
    buyGroupOne: '{sys} · 1 Stelle · {p}',
    buyNoSystem: 'Ohne Systemangabe',
    buyAll: 'Alle Verkaufsstellen',
    // Finden
    find: 'Finden',
    // „laut Spiel möglich" statt „bestätigt" (Krisz 29.11.2026): die Loot-
    // Tabellen sagen „kann dort entstehen", nicht wie oft.
    findConfirmed: 'Laut Spiel an {n} Ortsarten möglich',
    findConfirmedOne: 'Laut Spiel an einer Ortsart möglich',
    findUnknown: 'Kann laut Spiel als Beute entstehen, einen Fundort nennt das Spiel nicht.',
    findUnknownRarity: 'Kann laut Spiel als Beute entstehen, Seltenheitsstufe „{r}“. Einen Fundort nennt das Spiel nicht.',
    findAll: 'Alle Fundorte',
    // Herstellen
    craft: 'Herstellen',
    craftMissions: 'Den Bauplan gibt es für diese Missionen:',
    craftMissionsOne: 'Den Bauplan gibt es für diese Mission:',
    craftMore: '+ {n} weitere',
    craftUnknown: 'Bauplan-Quelle unbekannt: keine Mission nennt ihn als Belohnung.',
    craftWikelo: 'Den Bauplan tauscht Wikelo.',
    craftOpen: 'Zum Bauplan',
    // Wikelo
    wikelo: 'Bei Wikelo tauschen',
    wikeloOne: 'Wikelo gibt es für ein Tauschgeschäft.',
    wikeloMany: 'Wikelo gibt es für {n} Tauschgeschäfte.',
    wikeloOpen: 'Zum Tauschgeschäft',
    // Ab Werk
    stock: 'Ab Werk',
    stockOne: 'Serienmäßig auf {name}.',
    stockMany: 'Serienmäßig auf {n} Schiffen und Fahrzeugen, z. B. {names}.',
    stockAll: 'Alle Schiffe',
    // D6: Teile, die nur mit ihrem Schiff kommen (Raketenhalter, Tuerme …).
    shipPart: 'Kommt mit dem Schiff',
    shipPartOne: 'Dieses Teil gehört zu diesem Schiff:',
    shipPartMany: 'Dieses Teil gehört zu {n} Schiffen:',
    shipPartMore: 'außerdem {names}',
    // Sonderweg
    special: 'Sonderweg',

    /* -- Blueprint-Seite ohne Missionsquelle (D2) -- */
    bpSourceTitle: 'Woher kommt der Bauplan?',
    bpSourceUnknown: 'Quelle unbekannt.',
    bpSourceUnknownText: 'Keine Mission im Spielstand {patch} nennt diesen Bauplan als Belohnung. Wie man ihn sonst bekommt, wissen wir noch nicht.',
    bpSourceWikelo: 'Wikelo tauscht diesen Bauplan',
    bpSourceWikeloText: 'Keine Mission im Spielstand {patch} nennt diesen Bauplan als Belohnung, aber Wikelo tauscht ihn.',
    bpNextTitle: 'Was du stattdessen tun kannst',
    bpNextItem: 'Das fertige Item gibt es auch ohne Bauplan: {wege}.',
    bpNextItemBuy: 'kaufen ab {p}',
    bpNextItemFind: 'als Loot finden',
    bpNextItemStock: 'ab Werk auf Schiffen',
    bpNextItemWikelo: 'bei Wikelo tauschen',
    bpNextItemOpen: 'So bekommst du das Item',
    bpNextReport: 'Weißt du, woher der Bauplan kommt? Ein Hinweis mit dieser Seite hilft allen.',
    // D4: Die Spieldaten nennen die Chance des Pools, nicht die des Bauplans.
    // 100 % hiesse „jedes Mal genau dieser" — es ist einer aus dem Pool.
    // D7: gleichnamige Seiten unterscheiden und verlinken.
    twinPrices: 'mit Preisen',
    twinStats: 'mit Spielwerten',
    twinVariant: 'Variante {n}',
    twinThis: 'Diese Fassung:',
    twinItem: 'Gleichnamiges Datenblatt:',
    twinItems: 'Gleichnamige Datenblätter:',
    twinBp: 'Gleichnamiger Bauplan:',
    twinBps: 'Gleichnamige Baupläne:',
    // D5: Bezugsquellen-Tabelle nach System.
    sysFilter: 'Nach System filtern',
    sysAll: 'Alle Systeme',
    sysMulti: 'Mehrere Systeme',
    sysGroupOne: '{sys} · 1 Eintrag',
    sysGroup: '{sys} · {n} Einträge',
    avgLine: 'Ø Preis über alle Verkaufsstellen:',
    // D8: Rezept-Materialien.
    matTitle: 'Woher die Materialien kommen',
    matMine: 'abbauen',
    matMineNone: 'kein Abbauort bekannt',
    matBuy: 'an Rohstoff-Terminals kaufbar',
    matBuyNone: 'nicht zu kaufen',
    matBuyUnknown: 'kein Terminalpreis bekannt',
    matSalvage: 'zerlegen, z. B. aus',
    matSalvageMore: '(oder {n} weiteren Items)',
    matSalvageNone: 'beim Zerlegen nie zurück',
    bpPoolMission: 'Mission',
    bpPoolHead: 'Im Pool',
    bpPoolCell: '1 von {n}',
    bpPoolCellChance: '{p} · 1 von {n}',
    bpPoolOnly: 'nur dieser',
    bpPoolOnlyChance: '{p} · nur dieser',
    bpPoolNote: '„1 von {n}“ heißt: Diese Mission kann {n} verschiedene Baupläne abwerfen, welcher es wird, entscheidet der Zufall. Je kleiner der Pool, desto besser deine Chance auf diesen.',
    bpPoolNoteOne: '„Nur dieser“ heißt: Diese Mission wirft keinen anderen Bauplan ab.',
    bpPoolRange: '„1 von {min}–{max}“ heißt: Diese Mission zieht aus mehreren Pools mit {min} bis {max} Bauplänen, und aus welchem dieser kommt, steht nicht fest. Im günstigsten Fall ist es 1 von {min}.',
    hubOhneItem: 'Das Spiel führt {all} Baupläne. {n} davon stellen kein Item her, das sich beschreiben lässt (unfertige Werkstattnamen und Tests aus dem Spielbuild); sie stehen hier nicht.',
  },
  en: {
    title: 'How to get it',
    lead: 'Every way to this item that we know. Details follow below.',
    none: 'We know no way to get this item in the game.',
    tip: 'Do you know how to get it?',
    report: 'Send a hint',
    buy: 'Buy',
    buyFrom: 'from {p}',
    buyStellen: '{n} vendors',
    buyStelle: '1 vendor',
    buyStellenIn: '{n} vendors in {sys}',
    buyStelleIn: '1 vendor in {sys}',
    buyGroup: '{sys} · {n} vendors · from {p}',
    buyGroupOne: '{sys} · 1 vendor · {p}',
    buyNoSystem: 'No system given',
    buyAll: 'All vendors',
    find: 'Find',
    findConfirmed: 'Possible per the game at {n} location types',
    findConfirmedOne: 'Possible per the game at one location type',
    findUnknown: 'Per the game it can spawn as loot; the game names no location.',
    findUnknownRarity: 'Per the game it can spawn as loot, rarity tier “{r}”. The game names no location.',
    findAll: 'All locations',
    craft: 'Craft',
    craftMissions: 'The blueprint is a reward of these missions:',
    craftMissionsOne: 'The blueprint is a reward of this mission:',
    craftMore: '+ {n} more',
    craftUnknown: 'Blueprint source unknown: no mission lists it as a reward.',
    craftWikelo: 'Wikelo trades the blueprint.',
    craftOpen: 'Open blueprint',
    wikelo: 'Trade with Wikelo',
    wikeloOne: 'Wikelo gives it for one trade.',
    wikeloMany: 'Wikelo gives it for {n} trades.',
    wikeloOpen: 'Open trade',
    stock: 'Stock',
    stockOne: 'Fitted as standard on the {name}.',
    stockMany: 'Fitted as standard on {n} ships and vehicles, e.g. {names}.',
    stockAll: 'All ships',
    shipPart: 'Comes with the ship',
    shipPartOne: 'This part belongs to this ship:',
    shipPartMany: 'This part belongs to {n} ships:',
    shipPartMore: 'also {names}',
    special: 'Special',

    bpSourceTitle: 'Where does the blueprint come from?',
    bpSourceUnknown: 'Source unknown.',
    bpSourceUnknownText: 'No mission in game version {patch} lists this blueprint as a reward. We do not know yet how else to get it.',
    bpSourceWikelo: 'Wikelo trades this blueprint',
    bpSourceWikeloText: 'No mission in game version {patch} lists this blueprint as a reward, but Wikelo trades it.',
    bpNextTitle: 'What you can do instead',
    bpNextItem: 'The finished item is available without the blueprint: {wege}.',
    bpNextItemBuy: 'buy from {p}',
    bpNextItemFind: 'find as loot',
    bpNextItemStock: 'stock on ships',
    bpNextItemWikelo: 'trade with Wikelo',
    bpNextItemOpen: 'How to get the item',
    bpNextReport: 'Do you know where the blueprint comes from? A hint with this page helps everyone.',
    twinPrices: 'with prices',
    twinStats: 'with stats',
    twinVariant: 'variant {n}',
    twinThis: 'This one:',
    twinItem: 'Data sheet with the same name:',
    twinItems: 'Data sheets with the same name:',
    twinBp: 'Blueprint with the same name:',
    twinBps: 'Blueprints with the same name:',
    sysFilter: 'Filter by system',
    sysAll: 'All systems',
    sysMulti: 'Several systems',
    sysGroupOne: '{sys} · 1 entry',
    sysGroup: '{sys} · {n} entries',
    avgLine: 'Avg price across all vendors:',
    matTitle: 'Where the materials come from',
    matMine: 'mine it',
    matMineNone: 'no mining spot known',
    matBuy: 'buyable at commodity terminals',
    matBuyNone: 'not for sale',
    matBuyUnknown: 'no terminal price known',
    matSalvage: 'dismantle, e.g. from',
    matSalvageMore: '(or {n} other items)',
    matSalvageNone: 'never returned by dismantling',
    bpPoolMission: 'Mission',
    bpPoolHead: 'In pool',
    bpPoolCell: '1 of {n}',
    bpPoolCellChance: '{p} · 1 of {n}',
    bpPoolOnly: 'only this one',
    bpPoolOnlyChance: '{p} · only this one',
    bpPoolNote: '"1 of {n}" means: this mission can drop {n} different blueprints, and chance decides which one. The smaller the pool, the better your odds for this one.',
    bpPoolNoteOne: '"Only this one" means: this mission drops no other blueprint.',
    bpPoolRange: '"1 of {min}–{max}" means: this mission draws from several pools of {min} to {max} blueprints, and which one holds this blueprint is not known. At best it is 1 of {min}.',
    hubOhneItem: 'The game lists {all} blueprints. {n} of them make no item that can be described (unfinished workshop names and tests from the game build); they are not listed here.',
  },
} as const;

export type BezugswegeKey = keyof (typeof BEZUGSWEGE_UI)['de'];

/** t = bwT(lang): wie itemT, ein fehlender Schluessel bricht den Bau ab. */
export function bwT(lang: Locale) {
  return (key: BezugswegeKey): string => {
    const s = (BEZUGSWEGE_UI[lang] as Record<string, string>)?.[key];
    if (s == null) throw new Error(`bezugswegeText.ts: Schluessel "${String(key)}" fehlt fuer ${lang}`);
    return s;
  };
}

// tsc prueft: EN fuehrt jeden DE-Schluessel (verify:typen).
const _enVollstaendig: Record<BezugswegeKey, string> = BEZUGSWEGE_UI.en;
void _enVollstaendig;
