// namens-schluessel.mjs — Kommt der Name eines Items aus seinem eigenen Namensschluessel?
//
// Ein Item heisst, was sein Namensschluessel im Spieltext sagt
// (AttachDef.Localization.Name). Manche Records haben keinen eigenen Schluessel
// und leihen sich eine fremde Aufschrift: die einer Bedienhandlung, eines
// Steckplatzes, eines Missionsziels. Bis zum 03.12.2026 stand so eine MedPen,
// die nur die Arena-Commander-Modi in die Startausruestung legen, als eigenes
// Item „Treat Injuries" im Katalog (Krisz: „es gibt einmal medpen und einmal
// treat injuries?"): ihr Schluessel @medbed_heal ist die Aufschrift der
// Medizinliege.
//
// Regel, je Schluessel (ohne fuehrendes @, Gross/Klein egal):
//   eigen     Namensfamilie (NAMENS_FAMILIEN): item_…, vehicle_Name…, …_Name,
//             mission_item_… — der Record hat einen eigenen Namen
//   geliehen  Aufschrift-Familie (AUFSCHRIFTEN): Bedien-, Steckplatz-, HUD-
//             oder Missionsziel-Text — kein Item-Name; datamine-items laesst
//             solche Items draussen
//   ausnahme  geliehen, aber der einzige Name, unter dem das Spiel ein echtes
//             Teil fuehrt (AUSNAHMEN, je mit Anlass)
//   unklar    keine der Familien — bleibt drin, die Gegenprobe meldet WARNUNG
//
// Gemessen am Datenlauf vom 03.12.2026 (8332 Records hinter den Items): 7956
// eigen, 362 Ausnahme, 14 geliehen (die MedPen oben, zehn Koerperteile der
// Medizin-Ansicht als „Body", die Missions-Requisiten „Data Drive" und „Fuel
// Tanks", die Vorlage „Mining Modules"), 0 unklar.
//
// Benutzt von scripts/datamine-items.mjs (Items mit geliehenem Namen draussen)
// und scripts/lib/item-feldpruefung.mjs (Gegenprobe des Katalogs, Schiene B).

/** Schluessel, die einen Gegenstand selbst benennen. */
export const NAMENS_FAMILIEN = [
  /^item_/i, // item_Name…, item_decoration_…_name, item_Mining_MiningLaser_…
  /^items_/i,
  /^itemname/i,
  /^vehicle_?name/i,
  /_name$/i, // …_Name am Ende: Nozzle_FuelGiver_…_Name, TheCollector_Coin_Name
  /^crafting_machinename/i, // Fertiger: crafting_machineName_fabricator_…
  /^mission_items?_/i, // Missionsgegenstaende: mission_item_0034 (Scrap Metal)
];

/** Schluessel, die etwas anderes beschriften als einen Gegenstand. */
export const AUFSCHRIFTEN = [
  /^medbed_/i, // Bedienhandlungen der Medizinliege (medbed_heal = „Treat Injuries")
  /^itemport_/i, // Steckplaetze: itemport_body_itemport, itemPort_hardpoint_turret
  /^port_/i, // Steckplaetze: port_SalvageArmL, port_NameTractorTurret
  /^ui_/i, // Bedienoberflaeche: ui_Mining_Consumables
  /^refueling_ui_/i, // Betankungs-Ansicht
  /^hud_/i, // Anzeige im Helm
  /^text_ui_/i,
  /^frontend_/i,
  /_obj_marker(?:_\d+)?$/i, // Missionsziel-Markierungen
  /^destroyitems_/i, // Ziele von Zerstoerungs-Missionen
  /^actor_species_/i, // Lebewesen
];

// Geliehene Aufschriften, die das Spiel als einzigen Namen eines echten Teils
// fuehrt (eingebaute Schiffsteile, ein Missionsgegenstand zum Tragen). Jede
// Ausnahme nennt Name, Schluessel und Anlass; steht sie an keinem Katalog-
// Record mehr, meldet die Gegenprobe sie als Zombie.
export const AUSNAHMEN = [
  { name: 'Internal Tank', schluessel: '@refueling_ui_General_InternalTank', anlass: 'eingebaute Treibstofftanks der Schiffe; das Spiel fuehrt alle unter der Aufschrift der Betankung' },
  { name: 'Turret', schluessel: '@itemPort_hardpoint_turret', anlass: 'Geschuetztuerme ohne eigenen Namen; das Spiel nennt sie nach ihrem Steckplatz' },
  { name: 'Mining Arm', schluessel: '@ui_Mining_ShipMiningArm', anlass: 'Bergbauarme der Schiffe; das Spiel nennt sie mit der Aufschrift der Bergbau-Ansicht' },
  { name: 'Salvage Arm Left', schluessel: '@port_SalvageArmL', anlass: 'Bergungsarm der Hyun; das Spiel nennt ihn nach seinem Steckplatz' },
  { name: 'Salvage Arm Right', schluessel: '@port_SalvageArmR', anlass: 'Bergungsarm der Hyun; das Spiel nennt ihn nach seinem Steckplatz' },
  { name: 'Tractor Turret', schluessel: '@port_NameTractorTurret', anlass: 'Traktorarm der Hermes; das Spiel nennt ihn nach seinem Steckplatz' },
  { name: 'Decryption Key', schluessel: '@Criminal_RetrieveData_Reclaimer_obj_marker_03', anlass: 'Missionsgegenstand zum Tragen; das Spiel nennt ihn mit der Aufschrift seines Missionsziels' },
];

const passt = (liste, k) => liste.some((rx) => rx.test(k));

/** Die Ausnahme fuer diesen Schluessel und Namen, sonst null. */
export function ausnahmeFuer(schluessel, name) {
  if (typeof schluessel !== 'string' || !name) return null;
  const n = String(name).trim();
  return AUSNAHMEN.find((a) => a.schluessel.toLowerCase() === schluessel.toLowerCase() && a.name === n) ?? null;
}

/**
 * Woher kommt der Name? 'eigen' | 'ausnahme' | 'geliehen' | 'unklar', null ohne Schluessel.
 * @param {string|null|undefined} schluessel  AttachDef.Localization.Name, z. B. '@item_NameFoo'
 * @param {string|null|undefined} name        der aufgeloeste englische Name
 */
export function namensHerkunft(schluessel, name) {
  if (typeof schluessel !== 'string' || !schluessel.startsWith('@')) return null;
  const k = schluessel.slice(1);
  if (ausnahmeFuer(schluessel, name)) return 'ausnahme';
  if (passt(AUFSCHRIFTEN, k)) return 'geliehen';
  if (passt(NAMENS_FAMILIEN, k)) return 'eigen';
  return 'unklar';
}
