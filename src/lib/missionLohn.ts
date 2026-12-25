// missionLohn.ts — Items, die eine Mission bei Erfolg auszahlt, in beide
// Richtungen: Mission -> Item-Datenblatt und Item -> Missionen.
//
// Anlass (21.12.2026): „Most Special Wolf" zahlt vier Antium-Teile (Midnight
// Sun), das Fresnel-LMG „Deepwater" und eine L-21 Wolf. Die Missionsseite
// nannte keins davon, und das Item-Blatt der Antium-Arme kannte als Quelle nur
// das Etikett aus dem Loot-Tag. Der Importer las ContractResult_Item und
// _ItemsWeighting nie (scripts/datamine-missions.mjs, contractResults()).
//
// Regeln:
//  - Verknuepft wird ueber die Record-Referenz (guid), dieselbe, die am Item
//    als game.guid/guidAliases/variants[].guid steht — nie ueber den Namen.
//  - Ein Schiff gilt nur bei exakter Klasse (schiffZurKlasse); die Wikelo-
//    Sonderfassungen haben keine eigene Katalogseite und bleiben Text, statt
//    auf das gleichnamige Grundschiff zu zeigen.
//  - Getrennt von Bauplaenen (Mission.blueprints, crafting.ts) und Loot.
import { itemForGuid } from './crafting';
import { pageItemIds, type Item } from './items';
import { missionsByRewardGuid, type Mission, type MissionRewardItem } from './missions';
import { schiffZurKlasse } from './wikeloShips';

export type LohnZiel =
  | { art: 'item'; item: Item }
  | { art: 'schiff'; id: string }
  | { art: 'text' };

/** Wohin ein Belohnungs-Item fuehrt: Datenblatt, Schiffsseite oder nirgends. */
export function lohnZiel(it: MissionRewardItem): LohnZiel {
  const item = itemForGuid(it.guid);
  if (item && pageItemIds.has(item.id)) return { art: 'item', item };
  const schiff = schiffZurKlasse(it.cls);
  if (schiff) return { art: 'schiff', id: schiff };
  return { art: 'text' };
}

/** Alle Record-Ids eines Katalogeintrags (Eintrag, Aliase, Ausfuehrungen). */
function guidsVon(item: Item): string[] {
  const g = item.game;
  if (!g) return [];
  const out = [g.guid, ...(g.guidAliases ?? [])];
  for (const v of g.variants ?? []) out.push(v.guid ?? undefined, ...(v.guidAliases ?? []));
  return [...new Set(out.filter((x): x is string => !!x))];
}

/** Missionen, die dieses Item bei Erfolg auszahlen (jede einmal, Reihenfolge der Daten). */
export function missionenMitLohn(item: Item): Mission[] {
  const seen = new Set<string>();
  const out: Mission[] = [];
  for (const guid of guidsVon(item)) {
    for (const m of missionsByRewardGuid.get(guid) ?? []) {
      if (seen.has(m.slug)) continue;
      seen.add(m.slug);
      out.push(m);
    }
  }
  return out;
}
