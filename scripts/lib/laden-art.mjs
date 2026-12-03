// laden-art.mjs — Passt ein Laden zur Art des Items?
//
// Die Kaufpreise kommen je Name aus src/data/item-prices.json, jede Zeile mit
// der Kategorie der Preisquelle („Vehiclegear / Docking Collars"). Der Name
// allein reicht nicht: im Spiel heissen zwei verschiedene Teile „RN-7s", die
// Tankduese (DockingCollar) und der Tankarm der Starfarer (ToolArm). Bis zum
// 03.12.2026 standen die 48 Laeden der Duese am Arm (Krisz: „kann man diesen
// Toolarm wirklich kaufen?").
//
// Regel: ein Laden gehoert zu einem Item (oder einer Ausfuehrung), wenn seine
// Kategorie zur Art im Spiel (AttachDef.Type) passt. Die Tabelle unten ist aus
// dem Katalog vom 03.12.2026 gemessen: jede Kategorie mit den Arten, die ihre
// Items im Spiel tragen. Mit der Art je Ausfuehrung passen alle 2825 Namen der
// Preisquelle; sechs binden ihre Laeden an einzelne Ausfuehrungen: RN-7s (die
// Duese), „Concept Shirt" und „Concept Shirt Red" (Hemd, nicht die Jacke
// gleichen Namens), „M2C "Swarm"" (der Turm, nicht das Geschuetz),
// „MSD-313 Missile Rack" (der Raketenwerfer, nicht die Bombenwerfer) und
// „MSD-322 Missile Rack" (das Gestell am Schiff, nicht der Werfer eines
// Bodenfahrzeugs).
// AUSNAHMEN ist deshalb leer; eine Ausnahme greift nur, wenn keine Art
// regulaer passt.
//
// Benutzt von scripts/build-universal-db.mjs (haengt die Laeden an) und
// scripts/verify-laden-art.mjs (prueft den ausgelieferten Katalog).

export const LADEN_ARTEN = {
  'Armour / Arms': ['Char_Armor_Arms'],
  'Armour / Backpacks': ['Char_Armor_Backpack'],
  'Armour / Helmets': ['Char_Armor_Helmet'],
  'Armour / Legs': ['Char_Armor_Legs'],
  'Armour / Torso': ['Char_Armor_Torso'],
  'Armour / Undersuits': ['Char_Armor_Undersuit'],
  'Attachment': ['WeaponAttachment'],
  'Clothing / Footwear': ['Char_Clothing_Feet'],
  'Clothing / Gloves': ['Char_Clothing_Hands'],
  'Clothing / Hats': ['Char_Clothing_Hat'],
  'Clothing / Jackets': ['Char_Clothing_Torso_1'],
  'Clothing / Legwear': ['Char_Clothing_Legs'],
  'Clothing / Shirts': ['Char_Clothing_Torso_0'],
  'Other / Decorations': ['Usable'],
  'Other / Flair': ['Flair_Surface'],
  'Utility / Consumables': ['FPS_Consumable'],
  'Utility / Container': ['Container'],
  'Utility / Drinks': ['Drink'],
  'Utility / Foods': ['Food'],
  'Utility / Gadgets': ['Gadget'],
  'Utility / Miscellaneous': ['Misc'],
  'Utility / Mobiglas': ['MobiGlas'],
  'Vehiclegear / Container': ['InventoryContainer'],
  'Vehiclegear / Coolers': ['Cooler'],
  'Vehiclegear / Docking Collars': ['DockingCollar'],
  'Vehiclegear / External Fuel Tanks': ['ExternalFuelTank'],
  'Vehiclegear / Fabricator': ['Crafter'],
  'Vehiclegear / Flight Blade': ['FlightController'],
  'Vehiclegear / Jump Modules': ['JumpDrive'],
  'Vehiclegear / Liveries': ['Paints'],
  'Vehiclegear / Mining Laser Heads': ['WeaponMining'],
  'Vehiclegear / Mining Modules': ['MiningModifier'],
  'Vehiclegear / Module': ['Module'],
  'Vehiclegear / Power Plants': ['PowerPlant'],
  'Vehiclegear / Quantum Drives': ['QuantumDrive'],
  'Vehiclegear / Radar': ['Radar'],
  'Vehiclegear / Salvage Beams': ['SalvageHead'],
  'Vehiclegear / Scraper Beams': ['SalvageModifier'],
  'Vehiclegear / Shield Generators': ['Shield'],
  'Vehiclegear / Tractor Beams': ['TractorBeam'],
  'Vehiclegear / Weapons / Bomb Racks': ['BombLauncher'],
  'Vehiclegear / Weapons / Bombs': ['Bomb'],
  'Vehiclegear / Weapons / Guns': ['WeaponGun'],
  'Vehiclegear / Weapons / Missile Racks': ['MissileLauncher'],
  'Vehiclegear / Weapons / Missiles': ['Missile'],
  'Vehiclegear / Weapons / Turrets': ['Turret'],
  'Weapons': ['WeaponPersonal'],
};

// Items, bei denen die Preisquelle anders einordnet als das Spiel:
//   'Name': { kategorie: '…', art: '<AttachDef.Type>', anlass: '…' }
// Eine Ausnahme greift nur, wenn keine Art regulaer passt. Passt das Item
// spaeter regulaer oder faellt eine Seite weg, meldet verify:laden-art sie als
// Zombie. Bis zur Art je Ausfuehrung (03.12.2026) standen hier „MSD-313
// Missile Rack" und „M2C "Swarm"", deren Werfer bzw. Turm gleichen Namens erst
// seitdem sichtbar ist.
export const AUSNAHMEN = {};

/** Arten im Spiel, die ein Eintrag zeigt: oben und je Ausfuehrung (gameType nur, wo sie sich unterscheidet). */
export function artenVon(game) {
  if (!game) return [];
  const vs = game.variants ?? [];
  if (!vs.length) return game.gameType ? [game.gameType] : [];
  return vs.map((v) => v.gameType ?? game.gameType ?? null);
}

/**
 * Wohin gehoeren die Laeden einer Kategorie an diesem Eintrag?
 *   { pruefbar: false }                 ohne Art im Spiel oder unbekannte Kategorie
 *   { passt: true, ausf: null }         der ganze Eintrag (alle Ausfuehrungen passen)
 *   { passt: true, ausf: [i, …] }       nur diese Ausfuehrungen
 *   { passt: false }                    keine Art passt — die Laeden gehoeren nicht hierher
 */
export function ladenZuordnung(name, kategorie, game) {
  const arten = artenVon(game);
  if (!arten.length || arten.some((a) => !a)) return { pruefbar: false, grund: 'ohne Art im Spiel' };
  const erlaubt = LADEN_ARTEN[kategorie];
  if (!erlaubt) return { pruefbar: false, grund: `Kategorie unbekannt: ${kategorie}` };
  const aus = AUSNAHMEN[name];
  const finde = (ok) => arten.map((a, i) => (ok(a) ? i : -1)).filter((i) => i >= 0);
  let treffer = finde((a) => erlaubt.includes(a));
  let ausnahme = false;
  // Die Ausnahme nur, wenn regulaer nichts passt
  if (!treffer.length && aus && aus.kategorie === kategorie) {
    treffer = finde((a) => a === aus.art);
    ausnahme = treffer.length > 0;
  }
  if (!treffer.length) return { pruefbar: true, passt: false };
  return { pruefbar: true, passt: true, ausf: treffer.length === arten.length || !(game.variants ?? []).length ? null : treffer, ausnahme };
}
