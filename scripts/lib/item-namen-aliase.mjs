// item-namen-aliase.mjs — alte und abweichende Item-Namen, die auf den Namen
// im Spiel zusammengelegt werden.
//
// WARUM ES DIESE TABELLE GIBT (IA C8, 24.11.2026): Der Katalog in
// scripts/build-universal-db.mjs fuehrt seine Quellen ueber den exakten Namen
// zusammen. Preisliste, Shop-Schnappschuss und Loot-Recherche kennen ein Item
// aber manchmal unter einem alten Namen oder in anderer Schreibweise. Dann
// entstanden zwei Seiten fuer dasselbe Ding: eine mit Preisen und Fundorten,
// aber ohne technische Daten, und eine mit Spielwerten, aber ohne Bezugswege.
// Gefunden ueber die Item-Seiten ohne Abschnitt „Technische Daten": 56 davon
// tragen ihre Werte im Spielbestand unter einem anderen Namen (Abgleich gegen
// Data.p4k 4.10.3, Liste in der Projektablage ux-audit/paket-d). Zwei weitere
// kamen am 26.11.2026 bei den uebrigen Seiten ohne Werte dazu.
// Krisz hat am 24.11.2026 entschieden: zusammenlegen, die alte Adresse leitet
// per 301 auf die Seite mit dem Spielnamen (nginx/umzuege.conf).
//
// Jedes Paar: [Name in der Quelle, Name im Spiel, Art]. Der Name im Spiel
// steht hier zeichengenau, auch mit geschuetztem Leerzeichen ( ) oder
// doppeltem Leerzeichen, denn so fuehrt ihn der Katalog.
//
// Wer liest: build-universal-db.mjs (entry() und der Katalog-Schritt) und
// scripts/namen-zusammenfuehren.mjs, das den committeten Katalog ohne
// Datenlauf nachzieht. verify:namen-aliase haelt die Tabelle ehrlich: kein
// alter Name steht mehr als eigenes Item, jedes Ziel ist ein Item mit
// Spieldaten, und jeder alte Name kommt noch in einer Quelle vor (sonst ist
// das Paar ein Zombie und wird gestrichen).
export const NAMEN_ALIASE = [
  // Schreibweise: derselbe Name mit anderem Leerzeichen, anderen Anfuehrungszeichen oder Gray/Grey.
  ['Argus Helmet Gold/Gray/Black', 'Argus Helmet Gold/Grey/Black', 'schreibweise'],
  ['Deadrig "Noxious" Shotgun', 'Deadrig \'Noxious\' Shotgun', 'schreibweise'],
  ['Get Up Coffee (Milk)', 'Get Up Coffee  (Milk)', 'schreibweise'],
  ['Hellion Scattergun', 'Hellion\u00a0Scattergun', 'schreibweise'],
  ['Lynx Legs', 'Lynx\u00a0Legs', 'schreibweise'],
  ['Oracle Helmet', 'Oracle\u00a0Helmet', 'schreibweise'],
  ['P8-SC "Midnight" SMG', 'P8-SC\u00a0"Midnight" SMG', 'schreibweise'],
  ['P8-SC "Nightstalker" SMG', 'P8-SC\u00a0"Nightstalker" SMG', 'schreibweise'],
  ['P8-SC "Warhawk" SMG', 'P8-SC\u00a0"Warhawk" SMG', 'schreibweise'],
  ['TCS-4 Undersuit Black/Grey', 'TCS-4 Undersuit\u00a0Black/Grey', 'schreibweise'],
  ['TrueDef-Pro Arms White/Silver/Gray', 'TrueDef-Pro Arms White/Silver/Grey', 'schreibweise'],
  ['TrueDef-Pro Core White/Silver/Gray', 'TrueDef-Pro Core White/Silver/Grey', 'schreibweise'],
  // 26.11.2026: die Cinnabar-Ausfuehrung schreibt das Spiel als einzige „Tru Barrier"
  // (Cobalt, Moss, Slate … heissen „TruBarrier"); Preise kennen sie unter „TruBarrier".
  ['TruBarrier Hazard Suit Cinnabar', 'Tru Barrier Hazard Suit Cinnabar', 'schreibweise'],

  // Umbenannt: alter Name aus Loot-Recherche, Preisliste oder Shop-Schnappschuss, das Spiel fuehrt das Item heute unter neuem Namen.
  ['Ace Interceptor Flight Suit', 'Ace Interceptor Racing Flight Suit', 'umbenannt'],
  ['Aurora CL Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Aurora ES Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Aurora LX Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Aurora MR Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Azrael Helmet', 'Azrael Racing Helmet', 'umbenannt'],
  ['Azrael Helmet Ruby', 'Azrael Racing Helmet Ruby', 'umbenannt'],
  ['Calva Helmet', 'Calva Racing Helmet', 'umbenannt'],
  ['Calva Helmet Red Festival', 'Calva Helmet Red Racing Festival', 'umbenannt'],
  ['Calva Helmet Year of the Rat', 'Calva Racing Helmet Year of the Rat', 'umbenannt'],
  // 26.11.2026: wie die Aurora-Rumpfpanzer heisst die Lackierung im Spiel mit „Mk IV".
  ['Constellation Dark Green Livery', 'Constellation Mk IV Dark Green Livery', 'umbenannt'],
  ['Emod Stabilizer 1', 'Emod Stabilizer1', 'umbenannt'],
  ['Emod Stabilizer 2', 'Emod Stabilizer2', 'umbenannt'],
  ['Emod Stabilizer 3', 'Emod Stabilizer3', 'umbenannt'],
  ['Fortuna Racing Helmet', 'Neutrino Racing Helmet Fortuna', 'umbenannt'],
  ['Giocoso Helmet Azure', 'Giocoso Racing Helmet Azure', 'umbenannt'],
  ['Giocoso Helmet Ivory', 'Giocoso Racing Helmet Ivory', 'umbenannt'],
  ['Giocoso Helmet Obsidian', 'Giocoso Racing Helmet Obsidian', 'umbenannt'],
  ['Mirai Racing Helmet', 'Neutrino Racing Helmet Mirai', 'umbenannt'],
  ['Murray Cup Racing Helmet', 'Neutrino Racing Helmet Murray Cup', 'umbenannt'],
  ['Odyssey II Helmet Alpha', 'Odyssey II Racing Helmet Alpha', 'umbenannt'],
  ['Odyssey II Helmet Blue', 'Odyssey II Racing Helmet Blue', 'umbenannt'],
  ['Odyssey II Helmet Envy', 'Odyssey II Racing Helmet Envy', 'umbenannt'],
  ['Odyssey II Helmet Imperial', 'Odyssey II Racing Helmet Imperial', 'umbenannt'],
  ['Odyssey II Helmet Lovestruck', 'Odyssey II Racing Helmet Lovestruck', 'umbenannt'],
  ['Odyssey II Helmet Obsidian', 'Odyssey II Racing Helmet Obsidian', 'umbenannt'],
  ['Odyssey II Helmet Purple', 'Odyssey II Racing Helmet Purple', 'umbenannt'],
  ['Odyssey II Helmet Slate', 'Odyssey II Racing Helmet Slate', 'umbenannt'],
  ['Odyssey II Helmet Starcrossed', 'Odyssey II Racing Helmet Starcrossed', 'umbenannt'],
  ['OMNI-AFS-Sapphire Helmet', 'OMNI-AFS-Sapphire Flight Helmet', 'umbenannt'],
  ['OMNI-AFS-Sapphire Helmet Alpine', 'OMNI-AFS-Sapphire Flight Helmet Alpine', 'umbenannt'],
  ['OMNI-AFS-Sapphire Helmet Jungle', 'OMNI-AFS-Sapphire Flight Helmet Jungle', 'umbenannt'],
  ['OMNI-AFS-Sapphire Helmet Slate', 'OMNI-AFS-Sapphire Flight Helmet Slate', 'umbenannt'],
  ['Oracle', 'Oracle\u00a0Helmet', 'umbenannt'],
  ['Sol-III Helmet Aviator', 'Sol-III Flight Helmet Aviator', 'umbenannt'],
  ['Star Kitten Racing Helmet', 'Neutrino Racing Helmet Star Kitten', 'umbenannt'],
  ['SW16BR1', 'SW16BR1 “Buzzsaw” Repeater', 'umbenannt'],
  ['SW16BR2', 'SW16BR2 “Sawbuck” Repeater', 'umbenannt'],
  ['SW16BR3', 'SW16BR3 “Shredder” Repeater', 'umbenannt'],
  ['Xanthule Ascension Helmet', 'Xanthule Ascension Flight Helmet', 'umbenannt'],
  ['Xanthule Helmet', 'Xanthule Flight Helmet', 'umbenannt'],
  ['Xanthule Sehya Helmet', 'Xanthule Sehya Flight Helmet', 'umbenannt'],
  ['Xanthule Tahn Helmet', 'Xanthule Tahn Flight Helmet', 'umbenannt'],
  ['Zeus Exploration Suit Helmet', 'Zeus Exploration Helmet', 'umbenannt'],
  ['Zeus Exploration Suit Helmet Solar', 'Zeus Exploration Helmet Solar', 'umbenannt'],

  // 5.0 (22.12.2026, 5.0.0-live.13468618): Das Spiel nennt jede Schiffspanzerung
  // „Hull Armor" (@item_NameARMR_Vehicle, 224 Records ARMR_*); die Ausfuehrungen
  // stehen mit ihren Schiffen als Varianten unter diesem einen Namen. Die
  // Seiten „<Schiff> Ship Armor" trugen damit keine Spielwerte mehr und hiessen
  // „nicht im Spiel", obwohl jede Panzerung im Spiel steckt. Die vier „Aurora
  // Mk I … Ship Armor" (der 4.10-Spielname) nennt keine Quelle mehr, deshalb
  // stehen nur ihre Adressen unten, kein Paar.
  ['300i Ship Armor', 'Hull Armor', 'umbenannt'],
  ['315p Ship Armor', 'Hull Armor', 'umbenannt'],
  ['350r Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Aegis Redeemer Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Anvil Bastion Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Anvil Void Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Argo MPUV Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Avenger Stalker Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Avenger Titan Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Avenger Warlock Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Blade Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Consolidated Outland Cavalry Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Constellation Andromeda Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Cutlass Black Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Freelancer Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Gladiator Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Gladius Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Glaive Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Hammerhead Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Hornet F7A Ship Armor', 'Hull Armor', 'umbenannt'],
  ['M50 Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Merlin Ship Armor', 'Hull Armor', 'umbenannt'],
  ['MISC Reliant Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Mustang Alpha Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Mustang Beta Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Mustang Gamma Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Mustang Omega Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Origin Jumpworks 100i Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Origin Jumpworks 125a Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Origin Jumpworks 135c Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Retaliator Ship Armor', 'Hull Armor', 'umbenannt'],
  ['RSI Lorica Ship Armor', 'Hull Armor', 'umbenannt'],
  ['RSI Polaris Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Sabre Raven Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Sabre Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Scout Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Scythe Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Starfarer Gemini Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Starfarer Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Stinger Ship Armor', 'Hull Armor', 'umbenannt'],
  ['Talisman R5 Ship Armor', 'Hull Armor', 'umbenannt'],
  // 5.0: die Flight Blades des MPUV heissen ohne „-1T" (Record argo_mpuv_1t heisst „MPUV").
  ['MPUV-1T PHB Flight Blade', 'MPUV PHB Flight Blade', 'umbenannt'],
  ['MPUV-1T TSB Flight Blade', 'MPUV TSB Flight Blade', 'umbenannt'],
];

/** Name in der Quelle (klein, getrimmt) -> Name im Spiel. */
export const ALIAS_ZIEL = new Map(NAMEN_ALIASE.map(([von, nach]) => [von.toLowerCase().trim(), nach]));

/** Der Name, unter dem der Katalog ein Item fuehrt: der Spielname, wenn die Quelle einen alten benutzt. */
export function katalogName(name) {
  const t = String(name).trim();
  return ALIAS_ZIEL.get(t.toLowerCase()) ?? t;
}

// Die Adressen, die beim Zusammenlegen verschwunden sind: [alte Item-Id,
// Name im Spiel]. Festgehalten am 24.11.2026 (zwei weitere am 26.11.2026) aus dem Lauf von
// scripts/namen-zusammenfuehren.mjs ueber den Katalog davor. Das ist nicht
// immer die Adresse des alten Namens: bei den Zwillingen mit geschuetztem
// Leerzeichen behaelt das zusammengelegte Item die bekannte Id, und die
// Id mit "-2" verschwindet (lynx-legs-2); bei Deadrig und Get Up Coffee trug
// schon der alte Name das "-2". verify:namen-aliase [4] verlangt fuer jede
// Zeile in EN und DE eine Weiterleitung auf die Seite des Spielnamens, und
// das Zusammenfuehr-Skript bricht ab, wenn ein Lauf eine Adresse verliert,
// die hier fehlt. Eintraege bleiben, auch wenn ein Paar oben faellt: die
// Adresse war einmal eine Seite.
export const ALTE_ADRESSEN = [
  ["ace-interceptor-flight-suit", "Ace Interceptor Racing Flight Suit"],
  ["argus-helmet-gold-gray-black", "Argus Helmet Gold/Grey/Black"],
  ["aurora-cl-ship-armor", "Hull Armor"],
  ["aurora-es-ship-armor", "Hull Armor"],
  ["aurora-lx-ship-armor", "Hull Armor"],
  ["aurora-mr-ship-armor", "Hull Armor"],
  ["azrael-helmet", "Azrael Racing Helmet"],
  ["azrael-helmet-ruby", "Azrael Racing Helmet Ruby"],
  ["calva-helmet", "Calva Racing Helmet"],
  ["calva-helmet-red-festival", "Calva Helmet Red Racing Festival"],
  ["calva-helmet-year-of-the-rat", "Calva Racing Helmet Year of the Rat"],
  ["constellation-dark-green-livery", "Constellation Mk IV Dark Green Livery"],
  ["deadrig-noxious-shotgun-2", "Deadrig 'Noxious' Shotgun"],
  ["emod-stabilizer-1", "Emod Stabilizer1"],
  ["emod-stabilizer-2", "Emod Stabilizer2"],
  ["emod-stabilizer-3", "Emod Stabilizer3"],
  ["fortuna-racing-helmet", "Neutrino Racing Helmet Fortuna"],
  ["get-up-coffee-milk-2", "Get Up Coffee  (Milk)"],
  ["giocoso-helmet-azure", "Giocoso Racing Helmet Azure"],
  ["giocoso-helmet-ivory", "Giocoso Racing Helmet Ivory"],
  ["giocoso-helmet-obsidian", "Giocoso Racing Helmet Obsidian"],
  ["hellion-scattergun-2", "Hellion\u00a0Scattergun"],
  ["lynx-legs-2", "Lynx\u00a0Legs"],
  ["mirai-racing-helmet", "Neutrino Racing Helmet Mirai"],
  ["murray-cup-racing-helmet", "Neutrino Racing Helmet Murray Cup"],
  ["odyssey-ii-helmet-alpha", "Odyssey II Racing Helmet Alpha"],
  ["odyssey-ii-helmet-blue", "Odyssey II Racing Helmet Blue"],
  ["odyssey-ii-helmet-envy", "Odyssey II Racing Helmet Envy"],
  ["odyssey-ii-helmet-imperial", "Odyssey II Racing Helmet Imperial"],
  ["odyssey-ii-helmet-lovestruck", "Odyssey II Racing Helmet Lovestruck"],
  ["odyssey-ii-helmet-obsidian", "Odyssey II Racing Helmet Obsidian"],
  ["odyssey-ii-helmet-purple", "Odyssey II Racing Helmet Purple"],
  ["odyssey-ii-helmet-slate", "Odyssey II Racing Helmet Slate"],
  ["odyssey-ii-helmet-starcrossed", "Odyssey II Racing Helmet Starcrossed"],
  ["omni-afs-sapphire-helmet", "OMNI-AFS-Sapphire Flight Helmet"],
  ["omni-afs-sapphire-helmet-alpine", "OMNI-AFS-Sapphire Flight Helmet Alpine"],
  ["omni-afs-sapphire-helmet-jungle", "OMNI-AFS-Sapphire Flight Helmet Jungle"],
  ["omni-afs-sapphire-helmet-slate", "OMNI-AFS-Sapphire Flight Helmet Slate"],
  ["oracle", "Oracle\u00a0Helmet"],
  ["oracle-helmet-2", "Oracle\u00a0Helmet"],
  ["p8-sc-midnight-smg-2", "P8-SC\u00a0\"Midnight\" SMG"],
  ["p8-sc-nightstalker-smg-2", "P8-SC\u00a0\"Nightstalker\" SMG"],
  ["p8-sc-warhawk-smg-2", "P8-SC\u00a0\"Warhawk\" SMG"],
  ["sol-iii-helmet-aviator", "Sol-III Flight Helmet Aviator"],
  ["star-kitten-racing-helmet", "Neutrino Racing Helmet Star Kitten"],
  ["sw16br1", "SW16BR1 “Buzzsaw” Repeater"],
  ["sw16br2", "SW16BR2 “Sawbuck” Repeater"],
  ["sw16br3", "SW16BR3 “Shredder” Repeater"],
  ["tcs-4-undersuit-black-grey-2", "TCS-4 Undersuit\u00a0Black/Grey"],
  ["trubarrier-hazard-suit-cinnabar", "Tru Barrier Hazard Suit Cinnabar"],
  ["truedef-pro-arms-white-silver-gray", "TrueDef-Pro Arms White/Silver/Grey"],
  ["truedef-pro-core-white-silver-gray", "TrueDef-Pro Core White/Silver/Grey"],
  ["xanthule-ascension-helmet", "Xanthule Ascension Flight Helmet"],
  ["xanthule-helmet", "Xanthule Flight Helmet"],
  ["xanthule-sehya-helmet", "Xanthule Sehya Flight Helmet"],
  ["xanthule-tahn-helmet", "Xanthule Tahn Flight Helmet"],
  ["zeus-exploration-suit-helmet", "Zeus Exploration Helmet"],
  ["zeus-exploration-suit-helmet-solar", "Zeus Exploration Helmet Solar"],
  // 5.0 (22.12.2026): Schiffspanzerungen auf „Hull Armor", MPUV-Flight-Blades ohne „-1T".
  ["300i-ship-armor", "Hull Armor"],
  ["315p-ship-armor", "Hull Armor"],
  ["350r-ship-armor", "Hull Armor"],
  ["aegis-redeemer-ship-armor", "Hull Armor"],
  ["anvil-bastion-ship-armor", "Hull Armor"],
  ["anvil-void-ship-armor", "Hull Armor"],
  ["argo-mpuv-ship-armor", "Hull Armor"],
  ["aurora-mk-i-cl-ship-armor", "Hull Armor"],
  ["aurora-mk-i-es-ship-armor", "Hull Armor"],
  ["aurora-mk-i-lx-ship-armor", "Hull Armor"],
  ["aurora-mk-i-mr-ship-armor", "Hull Armor"],
  ["avenger-stalker-ship-armor", "Hull Armor"],
  ["avenger-titan-ship-armor", "Hull Armor"],
  ["avenger-warlock-ship-armor", "Hull Armor"],
  ["blade-ship-armor", "Hull Armor"],
  ["consolidated-outland-cavalry-ship-armor", "Hull Armor"],
  ["constellation-andromeda-ship-armor", "Hull Armor"],
  ["cutlass-black-ship-armor", "Hull Armor"],
  ["freelancer-ship-armor", "Hull Armor"],
  ["gladiator-ship-armor", "Hull Armor"],
  ["gladius-ship-armor", "Hull Armor"],
  ["glaive-ship-armor", "Hull Armor"],
  ["hammerhead-ship-armor", "Hull Armor"],
  ["hornet-f7a-ship-armor", "Hull Armor"],
  ["m50-ship-armor", "Hull Armor"],
  ["merlin-ship-armor", "Hull Armor"],
  ["misc-reliant-ship-armor", "Hull Armor"],
  ["mustang-alpha-ship-armor", "Hull Armor"],
  ["mustang-beta-ship-armor", "Hull Armor"],
  ["mustang-gamma-ship-armor", "Hull Armor"],
  ["mustang-omega-ship-armor", "Hull Armor"],
  ["origin-jumpworks-100i-ship-armor", "Hull Armor"],
  ["origin-jumpworks-125a-ship-armor", "Hull Armor"],
  ["origin-jumpworks-135c-ship-armor", "Hull Armor"],
  ["retaliator-ship-armor", "Hull Armor"],
  ["rsi-lorica-ship-armor", "Hull Armor"],
  ["rsi-polaris-ship-armor", "Hull Armor"],
  ["sabre-raven-ship-armor", "Hull Armor"],
  ["sabre-ship-armor", "Hull Armor"],
  ["scout-ship-armor", "Hull Armor"],
  ["scythe-ship-armor", "Hull Armor"],
  ["starfarer-gemini-ship-armor", "Hull Armor"],
  ["starfarer-ship-armor", "Hull Armor"],
  ["stinger-ship-armor", "Hull Armor"],
  ["talisman-r5-ship-armor", "Hull Armor"],
  ["mpuv-1t-phb-flight-blade", "MPUV PHB Flight Blade"],
  ["mpuv-1t-tsb-flight-blade", "MPUV TSB Flight Blade"],
];
