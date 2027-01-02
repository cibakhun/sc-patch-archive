// Items in 3D (Krisz 22.11.2026): Items als drehbares Modell auf der
// Item-Seite, am Blueprint und in der Items-Werkbank. Bis zum 05.12.2026 nur
// im Vorschau-Bau, wie der Hangar; seitdem in beiden Bauten (Krisz 05.12.2026:
// „wieso kein 3d?“, Karte „Ja, alles in einem Release“). Der Hangar selbst
// bleibt im Vorschau-Bau (scripts/lib/hangar-switch.mjs).
//
// Die Modelle liegen NICHT im Repo und nicht in dist/, sondern im eigenen
// Speicher bei Cloudflare (R2, Domain items.verse-base.com; Krisz' Wahl vom
// 22.11.2026: ein Patch baut alles neu, und jede Neuauflage ließe die
// Git-Geschichte um Gigabytes wachsen). src/data/item-3d.json nennt je Item
// die Modelldatei; ihr Name trägt den Inhalt als Kennung, darum darf der
// Browser sie für immer zwischenspeichern. Texturen liegen daneben unter t/
// und werden von Farbvarianten geteilt.
//
// ITEM3D_BASE (nur Bauzeit) zeigt die Seiten zum Ausprobieren auf eine andere
// Ablage, etwa einen lokalen Ordner unter dist/.
//
// Seit dem 22.12.2026 zeigen die Seiten die Modelle nur noch mit VB_3D=1 beim
// Bauen (src/lib/public3d.ts): ohne ihn gibt item3dFor() nie ein Modell
// zurueck und es gibt keine Modell-Liste. Die Vorschaubilder (2D) bleiben.
import { createHash } from 'node:crypto';
import DATA from '../data/item-3d.json';
import BILD from '../data/item-bild.json';
import { HAS_PUBLIC_3D } from './public3d';

// Je Item [Datei, KB]. JSON-Importe kennen keine Tupel, darum ohne Umwandlung
// gelesen und beim Zugriff in die erwarteten Typen gebracht; die Form selbst
// prueft verify:item3d [2] am gebauten Stand.
const items: Record<string, readonly (string | number)[]> = DATA.items;

const basisRoh =
  (typeof process !== 'undefined' && process.env?.ITEM3D_BASE) || DATA.base;
/** Wurzel der Ablage, immer mit / am Ende. */
export const ITEM3D_BASE = basisRoh.endsWith('/') ? basisRoh : `${basisRoh}/`;

export interface Item3d {
  /** Volle Adresse der .glb-Datei. */
  url: string;
  /** Größe der Modelldatei samt eigener Texturen in KB (geteilte mitgezählt). */
  kb: number;
}

/** Das 3D-Modell eines Items, oder null (kein Modell, oder Bau ohne VB_3D=1). */
export function item3dFor(id: string | null | undefined): Item3d | null {
  if (!id || !HAS_PUBLIC_3D) return null;
  const e = items[id];
  return e ? { url: ITEM3D_BASE + String(e[0]), kb: Number(e[1]) } : null;
}

/** Wie viele Items ein Modell haben (für Selbstauskünfte). */
export const ITEM3D_ANZAHL = Object.keys(items).length;

// Vorschaubilder der Item-Karten (Krisz 03.12.2026: „ein kleines bildchen …
// damit man die items gleich aus der liste erkennt“; live seit Krisz
// 05.12.2026 „die vorschaubilder sollen live gehen“): je Modell ein
// Standbild unter ITEM3D_BASE + ordner + <stamm>.webp, stamm = Modelldatei
// ohne m/ und .glb. src/data/item-bild.json nennt die Stämme, deren Bild
// hochgeladen ist (scripts/item3d/bilder.mjs). Die Bilder haben eine eigene,
// kleine Liste (/item-bilder.json, nur Bildnamen), die mit dem Katalog lädt;
// die Modell-Liste lädt erst mit dem ersten geöffneten Item.
const STAMM = /^m\/(.+)\.glb$/;
/** Stamm einer Modelldatei (m/<stamm>.glb) oder null. */
export function stammVon(datei: string): string | null {
  return STAMM.exec(datei)?.[1] ?? null;
}
const mitBild = new Set<string>(BILD.stamme);
/** Items mit Modell, aber ohne Vorschaubild (sortiert). */
export const ITEM3D_OHNE_BILD: string[] = Object.keys(items)
  .filter((id) => !mitBild.has(stammVon(String(items[id][0])) ?? ''))
  .sort();
/** Wie viele Items ein Vorschaubild haben (für Selbstauskünfte). */
export const ITEM3D_BILDER = Object.keys(items).length - ITEM3D_OHNE_BILD.length;

/** Wert eines Items in der Bildliste: der Stamm heißt fast immer
 *  <id>.<8 hex> (der Bäcker hängt die Inhaltskennung an), dann genügt die
 *  Kennung; sonst steht der ganze Stamm da. Die Werkbank liest beides. */
export function bildWert(id: string, stamm: string): string {
  const k = stamm.startsWith(`${id}.`) ? stamm.slice(id.length + 1) : '';
  return /^[0-9a-f]{8}$/.test(k) ? k : stamm;
}
const bilderJe: Record<string, string> = {};
for (const id of Object.keys(items).sort()) {
  const st = stammVon(String(items[id][0]));
  if (st && mitBild.has(st)) bilderJe[id] = bildWert(id, st);
}

/** Liste der Vorschaubilder für die Items-Werkbank, in beiden Bauten als
 *  /item-bilder.json (src/pages/item-bilder.json.ts): Ablage, Ordner und je
 *  Item mit Bild der Wert aus bildWert(). Leer ({}), solange es keine gibt. */
export const ITEM_BILDER_JSON = JSON.stringify({ base: ITEM3D_BASE, ordner: BILD.ordner, bilder: bilderJe });
/** Adresse der Bildliste mit Inhaltskennung (darf lange im Zwischenspeicher
 *  bleiben), oder null, solange es kein Bild gibt. */
export const ITEM_BILDER_URL: string | null = ITEM3D_BILDER > 0
  ? `/item-bilder.json?v=${createHash('sha1').update(ITEM_BILDER_JSON).digest('hex').slice(0, 8)}`
  : null;

/** Die ganze Liste für die Items-Werkbank, die ihr Modell erst kennt, wenn
 *  man ein Item wählt: Ablage dieses Baus und je Item [Datei, KB], wie in
 *  src/data/item-3d.json. Ausgeliefert als /item3d.json
 *  (src/pages/item3d.json.ts), in beiden Bauten. */
export const ITEM3D_LISTE_JSON = JSON.stringify({ base: ITEM3D_BASE, items });

/** Adresse der Liste mit Inhaltskennung (darf lange im Zwischenspeicher
 *  bleiben), oder null, solange es kein Modell gibt oder der Bau keine
 *  oeffentlichen 3D-Modelle zeigt. */
export const ITEM3D_LISTE_URL: string | null = HAS_PUBLIC_3D && ITEM3D_ANZAHL > 0
  ? `/item3d.json?v=${createHash('sha1').update(ITEM3D_LISTE_JSON).digest('hex').slice(0, 8)}`
  : null;
