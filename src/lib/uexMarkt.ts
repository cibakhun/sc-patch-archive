// Spielermarkt-Preise von UEX fuer Items, die kein Shop im Spiel fuehrt
// (Krisz 03.12.2026: „bei items die nicht in ingamestore zu kaufen sind,
// möchte ich gerne durchschnittspreis sehen von uex“), seit 04.12.2026 nur
// aus offenen Angeboten der letzten 30 Tage („nichts was länger als ein monat
// ist“).
//
// Die Zuordnung Zeile -> Item rechnet scripts/lib/uex-markt.mjs (dieselbe
// Regel liest das Tor verify:uex-markt); hier nur, was Datenblatt, Items-
// Werkbank und Datenstand daraus brauchen. Nur fuer den Seitenbau.
import MARKT from '../data/uex-markt.json';
import type { Locale } from '../i18n/ui';
import { items, auec, type Item } from './items';
import { marktZuordnung, hauptStufe, marktKompakt, uexMarktLink, UEX_STUFEN, UEX_MARKT_LINK } from '../../scripts/lib/uex-markt.mjs';

export { UEX_STUFEN, UEX_MARKT_LINK };

export interface MarktStufe { stufe: number; angebote: number; schnitt: number }
export interface MarktEintrag { idItem: number; ueber: 'uuid' | 'name'; stufen: MarktStufe[] }

const { je } = marktZuordnung(items, MARKT) as { je: Map<string, MarktEintrag> };

/** Stand der Spielermarkt-Preise (Abruf der Angebote bei UEX), ISO. */
export const MARKT_STAND: string = (MARKT as { stand: string }).stand;
/** Zahl der Items mit Spielerpreis. */
export const MARKT_ITEMS = je.size;

export const marktFuer = (item: Item): MarktEintrag | null => je.get(item.id) ?? null;
export const marktHaupt = (e: MarktEintrag): MarktStufe => hauptStufe(e) as MarktStufe;
export const marktKurz = (e: MarktEintrag) => marktKompakt(e) as [number, ...[number, number, number][]];
export const marktLink = (e: MarktEintrag): string => uexMarktLink(e.idItem);
export const stufenName = (stufe: number): string => UEX_STUFEN[stufe];

/** „Ø 63.750 aUEC“ — dieselbe Form auf Blatt und Werkbank. */
export const marktPreis = (s: MarktStufe, lang: Locale) => `Ø ${auec(s.schnitt, lang)}`;
