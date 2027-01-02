// Item-/Blueprint-Vokabular — EINE Quelle fuer zwei Konsumenten:
//   1. die statischen Detailseiten (/items/…, /crafting/…), gerendert in Astro
//   2. das Client-JS der Items-Seite (window.__WZI.t, assets/items-werkbank.js;
//      bis 26.11.2026 der Item Finder, window.__UIF.t)
//
// Vorher lag der Katalog als JS_T-Literal im Item Finder. Sobald die
// Seiten dieselben Stat-Labels rendern, muessen beide Seiten exakt dieselben
// Woerter benutzen — sonst heisst dieselbe Zahl im Modal "Kuehlleistung" und auf
// der Seite "Kuehlrate". Deshalb steht der Katalog jetzt hier.

import { assertLocale, type Locale } from './ui';
import { lootOrt } from './lootText';

export const ITEM_UI = {
  de: {
    /* -- Finder-App (window.__UIF.t) -- */
    kindAll: 'Alle', kindBuy: 'Kaufbar', kindLoot: 'Loot', kindStock: 'Ab Werk', kindCatalog: 'Nur Katalog',
    kindShop: 'Shop', kindVehicleShop: 'Schiffshändler', kindExclusive: 'Exklusiv',
    /* -- Tag-Facetten (Gewichtsklasse, Seltenheit, Set, Loot-Sperre) -- */
    facetWeight: 'Panzerungsklasse', facetRarity: 'Seltenheit', facetSet: 'Set',
    wUndersuit: 'Unteranzug', wLight: 'Leicht', wMedium: 'Mittel', wHeavy: 'Schwer',
    wSuperHeavy: 'Superschwer', wFlightsuit: 'Fluganzug', wFullSuit: 'Vollanzug',
    wFullSuitEnvironmentSuit: 'Umgebungsanzug', wFullSuitColdSuit: 'Kälteanzug',
    wFullSuitHeatSuit: 'Hitzeanzug', wFullSuitEVASuit: 'EVA-Anzug', wFullSuitRadiationSuit: 'Strahlenanzug',
    rCommon: 'Gewöhnlich', rUncommon: 'Ungewöhnlich', rRare: 'Selten', rEpic: 'Episch', rLegendary: 'Legendär',
    notLootable: 'Nicht als Loot erhältlich',
    exPromotionalItem: 'Werbe-Gegenstand — nicht im Spiel erhältlich',
    exConcierge: 'Concierge-Belohnung', exSubscriberFlair: 'Abonnenten-Flair',
    exTwitchDrop: 'Twitch-Drop', exReferralProgram: 'Belohnung des Empfehlungsprogramms',
    exUnique: 'Einzigartiger Gegenstand',
    // Das Tag heisst nur „InGameReward" — Event ODER Mission (21.12.2026: die
    // Antium-Teile „Midnight Sun" sind Wikelo-Vertragslohn, kein Event).
    exInGameReward: 'Belohnung im Spiel',
    exInGameRewardWikelo: 'Belohnung aus Wikelo’s Emporium',
    exInGameRewardGoblinGathering: 'Belohnung: Goblin Gathering',
    exInGameRewardLuminalia: 'Belohnung: Luminalia',
    exInGameRewardCleanAir: 'Belohnung: Clean Air',
    setPartOf: 'Teil des Sets', setViewAll: 'Alle Set-Teile ansehen', setPieces: 'Teile',
    /* -- Set-Ansicht im Finder -- */
    viewPieces: 'Einzelteile', viewSets: 'Sets', setPiece: 'Teil',
    setsShowing: '{start}–{end} von {total} Sets', setsShowingNone: '0 Sets',
    setFilterClear: 'Set-Filter aufheben', setOpen: 'Teile anzeigen',
    setNoResults: 'Keine passenden Sets gefunden.',
    /* -- Set-Seite (/armor-sets.html) -- */
    setsBreadcrumb: 'Rüstungs-Sets',
    setsMfrUnknown: 'Hersteller unbekannt',
    setsKfPlatzhalter: 'Set, Hersteller oder Teil', setsKfZahl: '{x} von {y} Sets',
    setsTitle: 'Star Citizen Rüstungs-Sets',
    setsLead: 'Alle {sets} Rüstungs-Sets aus Patch {patch}: {parts} Teile nach Hersteller, Set, Slot und Farbvariante — mit Panzerungsklasse und Seltenheit.',
    setsCountLabel: 'Sets', setsPartsLabel: 'Teile', setsCompleteLabel: 'Komplett (4 Kernslots)',
    setsComplete: 'komplett', setsPartial: '{n}/4 Kernslots',
    setsNoHelmet: 'Kein Helm erfasst',
    /* -- Set-Preis (Task-Flow D05): Summe der guenstigsten Variante je Kernteil -- */
    setPreisKomplett: 'Komplett ab {preis}', setPreisAlle: 'Alle {m} Kernteile ab {preis}', setPreisEins: 'Ab {preis}',
    setPreisTeil: '{n} von {m} Kernteilen ab {preis}', setPreisOhne: 'ohne Ladenpreis: {teile}',
    setPreisKeiner: 'Kein Ladenpreis bekannt', setPreisOrt: 'Alles an einem Ort: {laden} für {preis}',
    setPreisOrtTeil: 'Die {n} mit Preis an einem Ort: {laden} für {preis}',
    setPreisOrtEiner: 'oder 1 weiterer Laden', setPreisOrtMehr: 'oder {n} weitere Läden',
    setPreisHinweis: 'Günstigste Variante je Kernteil (Helm, Torso, Arme, Beine); Preise schwanken je Patch.',
    slotHelmet: 'Helm', slotTorso: 'Torso', slotArms: 'Arme', slotLegs: 'Beine',
    slotBackpack: 'Rucksack', slotUndersuit: 'Unteranzug', slotOther: 'Sonstiges',
    setsIntro: 'Ein Set gilt als komplett, wenn Helm, Torso, Arme und Beine vorhanden sind. Mehrere Einträge je Slot sind Farb- und Editionsvarianten desselben Teils.',
    noResults: 'Keine passenden Items gefunden.',
    priceFrom: 'ab', lootOnly: 'Nur Loot', noTradeData: 'Keine Handelsdaten',
    noSourceData: 'Kein Fundort bekannt',
    /* Erze: Fundorte stehen auf der Mining-Seite (Heuristik-Befund P29) */
    oreCard: 'Abbau · {n} Fundorte', oreCardOhne: 'Abbau',
    oreNote: 'Rohstoff aus dem Bergbau: Die Mining-Seite führt {n} Fundorte.', oreNoteOhne: 'Rohstoff aus dem Bergbau. Was über Fundorte bekannt ist, steht auf der Mining-Seite.',
    oreLink: 'Fundorte auf der Mining-Seite',
    showing: '{start}–{end} von {total} Einträgen', showingNone: '0 Einträge',
    pageFirst: 'Anfang', pagePrev: 'Zurück', pageNext: 'Weiter', pageLast: 'Ende',
    pageOf: 'Seite {p} von {t}',
    sectionObtain: 'Bezugsquellen', thLocation: 'Ort', thKind: 'Art', thPrice: 'Preis',
    volatileNote: 'Preise und Fundorte sind Patch-volatil — ingame prüfen.',
    catalogNote: 'Katalog-Eintrag: Für dieses Item liegen keine verifizierten Shop- oder Loot-Daten vor.',
    /* Fundort-Status (Discord-Vorschlag „Loot-only Items", 10.11.2026) */
    lootConfirmed: 'bestätigt', lootUnconfirmed: 'unbestätigt',
    lootConfirmedTitle: 'Bestätigt: An diesen Orten stehen Behälter oder Ablagen, aus denen das Item entstehen kann.',
    lootUnconfirmedTitle: 'Unbestätigt: aus eigener Recherche, im Spiel noch nicht nachgewiesen.',
    lootStatusNote: '„Bestätigt“ heißt: kann dort liegen, nicht: liegt oft dort.',
    lootUnknown: 'Fundort unbekannt: Das Spiel schließt Loot für dieses Item nicht aus, eine Fundstelle ist aber nicht belegt.',
    inSpace: 'im All',
    sectionGuide: 'Fundort-Guide', sectionCrafting: 'Crafting-Rezept',
    craftTime: 'Dauer', craftTiers: 'Stufen', craftMaterials: 'Materialien',
    openInCrafting: 'Im Crafting-Planer öffnen',
    loadError: 'Die Item-Datenbank konnte nicht geladen werden. Bitte später erneut versuchen.',
    subline: '{total} Items, {sourced} mit verifizierten Bezugsquellen',
    catArmour: 'Rüstung', catClothing: 'Kleidung', catWeapons: 'Waffen',
    catVehicle: 'Fahrzeuge', catVehiclegear: 'Schiffskomponenten', catAmmo: 'Munition',
    catAttachment: 'Aufsätze', catUtility: 'Werkzeug & Verbrauch', catOther: 'Sonstiges',
    catComponent: 'Komponenten', catCommodity: 'Handelswaren', catMissionitems: 'Missions-Items',
    sectionSpecs: 'Technische Daten',
    specsOnShip: 'Die technischen Daten dieses Fahrzeugs stehen auf seinem Schiffsdatenblatt.',
    specsOhneWerte: 'Für diese Art Item gibt es hier keine Werte-Übersicht.',
    specsNichtImSpiel: 'Im aktuellen Spielstand gibt es kein Item unter diesem Namen, deshalb stehen hier keine technischen Daten.',
    specsJeVariante: 'Die Werte stehen je Variante weiter unten.',
    sectionVariants: 'Varianten',
    variantsGleich: 'Bei allen Varianten gleich', thVariant: 'Variante', thVariantShips: 'Ab Werk auf',
    variantsNote: 'Unter diesem Namen führt das Spiel mehrere Gegenstände. Sie unterscheiden sich in Größe, Hersteller, Teil oder Werten — welchen ein Händler führt, hängt vom Angebot ab.',
    specMfr: 'Hersteller', specSize: 'Größe', specGrade: 'Grade', specClass: 'Klasse', specVolume: 'Volumen',
    statDamage: 'Schaden', statFireRate: 'Feuerrate', statMagazine: 'Magazin',
    statShieldHp: 'Schild-HP', statRegen: 'Schild-Regen', statQtSpeed: 'QT-Geschwindigkeit',
    statCooldown: 'Abklingzeit', statResist: 'Schadensreduktion', statStorage: 'Stauraum',
    statLifetime: 'Flugzeit', statHealth: 'Bauteil-HP', unitRpm: 'Schuss/min', resistAll: 'Alle',
    statOrdBomb: 'Bombenplätze', statOrdMissile: 'Raketenplätze', statOrdTorpedo: 'Torpedoplätze',
    statOrdGround: 'Plätze für Bodenfahrzeug-Raketen', statOrdMissileTorpedo: 'Plätze für Raketen oder Torpedos', statOrdnance: 'Munitionsplätze',
    statBlast: 'Explosionsradius', statCooling: 'Kühlleistung', statPower: 'Leistung',
    statTemp: 'Temp.-Rating', statRadiation: 'Strahlungsschutz',
    statFuel: 'Treibstoff-Kapazität', statNdr: 'Nährwert (NDR)', statEffects: 'Effekte',
    statJammer: 'QT-Jammer-Reichweite', statEmpRadius: 'EMP-Radius', statDistortion: 'Distortion-Schaden',
    statCharge: 'Ladezeit', statDps: 'DPS', statSensitivity: 'Signatur-Empfindlichkeit',
    // Bergbau-Module und -Gadgets (scripts/lib/bergbau-wirkung.mjs): Datenblatt-Zeile,
    // kurzes Label der Karte, Filter-Chip. Begriffe wie im Spiel (Bergbau-HUD), der
    // Abbaustrahl ist der Extraktionslaser.
    statMin_laserPower: 'Bergbaulaser-Leistung', statMin_extractionPower: 'Abbaustrahl-Leistung',
    statMin_chargeWindow: 'Optimales Aufladungsfenster', statMin_chargeRate: 'Optimale Aufladungsrate',
    statMin_resistance: 'Widerstand', statMin_instability: 'Instabilität', statMin_overcharge: 'Überladungsrate',
    statMin_shatter: 'Splitterschaden', statMin_inert: 'Inertes Material', statMin_cluster: 'Clusterfaktor',
    statModDuration: 'Wirkdauer', statModUses: 'Verwendungen',
    minKurz_laserPower: 'Bergbaulaser', minKurz_extractionPower: 'Abbaustrahl', minKurz_chargeWindow: 'Ladefenster',
    minKurz_chargeRate: 'Laderate', minKurz_resistance: 'Widerstand', minKurz_instability: 'Instabilität',
    minKurz_overcharge: 'Überladung', minKurz_shatter: 'Splitter', minKurz_inert: 'Inert', minKurz_cluster: 'Cluster',
    minFilter_laserPower: 'Stärkerer Bergbaulaser', minFilter_extractionPower: 'Stärkerer Abbaustrahl',
    minFilter_chargeWindow: 'Größeres Aufladungsfenster', minFilter_chargeRate: 'Schnellere Aufladung',
    minFilter_resistance: 'Weniger Widerstand', minFilter_instability: 'Weniger Instabilität',
    minFilter_overcharge: 'Langsamere Überladung', minFilter_shatter: 'Weniger Splitterschaden',
    minFilter_inert: 'Weniger inertes Material', minFilter_cluster: 'Höherer Clusterfaktor',
    statPellets: 'Kugeln je Schuss', statDamageCharged: 'Schaden voll geladen', statExplosion: 'Explosionsschaden',
    statScm: 'SCM-Geschwindigkeit', statMaxSpeed: 'Höchstgeschwindigkeit', statBoost: 'Boost vorwärts',
    statPitch: 'Nicken', statYaw: 'Gieren', statRoll: 'Rollen',
    dmgPhysical: 'Physisch', dmgEnergy: 'Energie', dmgDistortion: 'Distortion',
    dmgThermal: 'Thermisch', dmgBio: 'Biochem', dmgStun: 'Betäubung',
    statTracking: 'Verfolgungssignal', trkInfrared: 'Infrarot', trkElectromagnetic: 'Elektromagnetisch', trkCrossSection: 'Radarquerschnitt',
    trkKurzInfrared: 'IR', trkKurzElectromagnetic: 'EM', trkKurzCrossSection: 'CS',

    /* -- Detailseite -- */
    openPage: 'Detailseite öffnen',
    pageEyebrow: 'Item-Datenblatt',
    breadcrumbItems: 'Items',
    breadcrumbCrafting: 'Blueprints',
    cheapest: 'Günstigster Kaufpreis',
    cheapestAt: 'günstigster Kaufort',
    priceRange: 'Preisspanne',
    soldAt: 'Verkaufsstellen',
    soldAtOne: 'Verkaufsstelle',
    lootSources: 'Loot-Fundorte',
    noPurchase: 'An keinem bekannten Ingame-Terminal kaufbar.',
    pricesAsOf: 'Stand der Preise',
    gameVersion: 'Spielversion',
    sectionRelated: 'Ähnliche Items',
    /* Serienbelegung und passende Werkzeuge (src/lib/itemLinks.ts) */
    sectionStock: 'Ab Werk verbaut',
    stockOneShip: 'Serienmäßig auf einem Schiff verbaut.',
    stockOneVehicle: 'Serienmäßig auf einem Fahrzeug verbaut.',
    stockShips: 'Serienmäßig auf {n} Schiffen verbaut.',
    stockVehicles: 'Serienmäßig auf {n} Fahrzeugen verbaut.',
    stockMixed: 'Serienmäßig auf {n} Schiffen und Fahrzeugen verbaut.',
    stockMore: '{n} weitere',
    stockAls: 'Heißt im Spiel heute „{name}“.',
    sectionTools: 'In den Werkzeugen',
    toolFracturing: 'Im Bruchrechner durchrechnen',
    toolWikeloMaterial: 'Wikelo verlangt es in {n} Tauschgeschäften',
    toolWikeloMaterialOne: 'Wikelo verlangt es in einem Tauschgeschäft',
    toolWikeloReward: 'Wikelo gibt es als Belohnung in {n} Tauschgeschäften',
    toolWikeloRewardOne: 'Wikelo gibt es als Belohnung in einem Tauschgeschäft',
    sectionCategory: 'Kategorie',
    allInCategory: 'Alle Items dieser Kategorie',
    backToHub: 'Alle Kategorien',
    /* Knopf auf die Items-Seite (/items.html), von Datenblatt, Set-Liste und Blueprint-Verzeichnis */
    hubTitle: 'Alle Items',
    /* Kategorieliste: dieselbe Kategorie auf der Items-Seite, mit Filtern und Sortierung */
    katFiltern: 'Diese Kategorie filtern',
    /* Kennzahl im Seitenkopf der Kategorie-Listen */
    entries: 'Einträge',
    listingLead: '{n} Einträge in {cat}. Kaufpreise und Verkaufsstellen mit Stand {date}.',
    listingNoPage: 'Kein Datenblatt: für diesen Eintrag liegen weder Bezugsquellen noch Spielwerte vor.',
    thItem: 'Item', thSources: 'Bezugsquellen', thFrom: 'ab',
    thAvg: 'Ø Preis',
    avgNote: 'Ø Preis = Mittelwert über alle gelisteten Kaufpreise dieses Items.',
    tableRegion: 'Tabelle, scrollbar',
    kfLabel: 'Diese Seite filtern',
    kfPlatzhalter: 'Name oder Bezugsquelle',
    kfZahl: '{x} von {y} Einträgen dieser Seite',
    kfFinder: '„{q}“ in allen Items suchen',
    pagination: 'Seiten',
    page: 'Seite',
    prevPage: '← Zurück',
    nextPage: 'Weiter →',

    /* -- Blueprint-Seite -- */
    bpEyebrow: 'Blueprint',
    bpIngredients: 'Zutaten',
    bpSlot: 'Slot',
    bpMaterial: 'Material',
    bpAmount: 'Menge',
    bpMinQuality: 'min. Qualität',
    bpQualityEffects: 'Qualitäts-Effekte',
    bpQualityNote: 'Materialqualität 0–1000 verschiebt jeden Wert gleichmäßig zwischen den beiden Spalten, als Veränderung gegenüber dem Standard-Item wie im Spiel (%) oder als Zuschlag.',
    bpLowerBetter: 'weniger ist besser',
    bpWorseWithQuality: 'wird mit mehr Qualität schlechter',
    bpWorseWithQualityNote: 'So ist es im Spiel hinterlegt: bei diesem Wert verschlechtert mehr Qualität des Materials das Ergebnis.',
    bpStat: 'Wert', bpAtMin: 'bei Q0', bpAtMax: 'bei Q1000',
    bpItemStats: 'Item-Werte',
    bpMass: 'Masse', bpOverheat: 'Überhitzungs-Temperatur',
    // Erz-Pods und Mining-Module (4.10). Die Modifikator-Namen folgen der
    // Benennung des Mining-Werkzeugs, nicht der internen Feldnamen.
    bpCargo: 'Fassungsvermögen', bpHealth: 'Haltbarkeit',
    bpMin_optimal_charge_window_size: 'Optimales Ladefenster',
    bpMin_optimal_charge_window_rate: 'Laderate im Fenster',
    bpMin_catastrophic_charge_window_rate: 'Überladungsrate',
    bpMin_instability: 'Instabilität',
    bpMin_resistance: 'Widerstand',
    bpMin_shatter_damage: 'Splitterschaden',
    bpMin_cluster_factor: 'Streuung',
    bpMin_filter: 'Filterwirkung',
    bpTempRes: 'Temperatur-Fenster', bpDmgRes: 'Schadensreduktion', bpArmorClass: 'Rüstungsklasse',
    bpFireModes: 'Feuermodi', bpMaxAmmo: 'Magazin', bpMaxRestock: 'Nachschub',
    bpMissions: 'Missionen, die diesen Blueprint droppen',
    bpMissionsNote: 'Drop-Chance je Pool; mehrere Blueprints teilen sich einen Pool.',
    bpNoMissions: 'Keine Missions-Quelle bekannt — evtl. über Shop oder Reputation erhältlich.',
    bpDropChance: 'Drop-Chance',
    bpOpenPlanner: 'Im Fabricator-Planer öffnen',
    bpPlannerHint: 'Materialqualität durchspielen und Einkaufsliste zusammenstellen.',
    bpOpenItem: 'Item-Datenblatt öffnen',
    headCraft: 'Herstellen',
    headShip: 'Zum Schiffsdatenblatt',
    /* -- Items in 3D (nur im Vorschau-Bau, src/components/Item3d.astro) -- */
    i3dOpen: 'In 3D ansehen',
    i3dTitle: '{name} in 3D',
    i3dClose: 'Schließen',
    i3dReset: 'Ansicht zurücksetzen',
    i3dHint: 'Ziehen dreht, Mausrad zoomt, rechte Maustaste verschiebt.',
    i3dHintTouch: 'Ein Finger dreht, zwei Finger zoomen und verschieben.',
    i3dLoading: 'Lädt 3D-Modell …',
    i3dFail: 'Das 3D-Modell konnte nicht geladen werden.',
    i3dNoGl: 'Dein Browser kann hier kein 3D anzeigen.',
    i3dSize: '{mb} MB',
    bpWhereToMine: 'Wo abbauen: {name}',
    bpMaterialsNote: 'Material anklicken → Fundorte in der Mining-Datenbank.',
    bpRelated: 'Blueprints mit ähnlichen Materialien',
    bpTotalScu: 'Materialbedarf gesamt',
    bpHubTitle: 'Blueprint-Verzeichnis',
    bpHubLead: 'Alle {total} Crafting-Blueprints aus Star Citizen {patch} nach Kategorie — mit Zutaten, Craft-Zeit und Missions-Quellen.',
    bpListingLead: '{n} Blueprints in {cat}. Zutaten und Craft-Zeiten aus Spielversion {v}.',
    thBlueprint: 'Blueprint', thTime: 'Craft-Zeit', thMaterials: 'Materialien',
    bpCraftedItem: 'Gecraftetes Item',
  },
  en: {
    /* -- finder app (window.__UIF.t) -- */
    kindAll: 'All', kindBuy: 'Buyable', kindLoot: 'Loot', kindStock: 'Factory-fitted', kindCatalog: 'Catalog only',
    kindShop: 'Shop', kindVehicleShop: 'Ship dealer', kindExclusive: 'Exclusive',
    /* -- tag facets (armor class, rarity, set, loot lock) -- */
    facetWeight: 'Armor class', facetRarity: 'Rarity', facetSet: 'Set',
    wUndersuit: 'Undersuit', wLight: 'Light', wMedium: 'Medium', wHeavy: 'Heavy',
    wSuperHeavy: 'Super heavy', wFlightsuit: 'Flight suit', wFullSuit: 'Full suit',
    wFullSuitEnvironmentSuit: 'Environment suit', wFullSuitColdSuit: 'Cold suit',
    wFullSuitHeatSuit: 'Heat suit', wFullSuitEVASuit: 'EVA suit', wFullSuitRadiationSuit: 'Radiation suit',
    rCommon: 'Common', rUncommon: 'Uncommon', rRare: 'Rare', rEpic: 'Epic', rLegendary: 'Legendary',
    notLootable: 'Not obtainable as loot',
    exPromotionalItem: 'Promotional item — not obtainable in-game',
    exConcierge: 'Concierge reward', exSubscriberFlair: 'Subscriber flair',
    exTwitchDrop: 'Twitch drop', exReferralProgram: 'Referral program reward',
    exUnique: 'Unique item',
    exInGameReward: 'In-game reward',
    exInGameRewardWikelo: 'Wikelo’s Emporium reward',
    exInGameRewardGoblinGathering: 'Goblin Gathering reward',
    exInGameRewardLuminalia: 'Luminalia reward',
    exInGameRewardCleanAir: 'Clean Air reward',
    setPartOf: 'Part of set', setViewAll: 'View all set pieces', setPieces: 'pieces',
    /* -- set view inside the finder -- */
    viewPieces: 'Individual pieces', viewSets: 'Sets', setPiece: 'piece',
    setsShowing: '{start}–{end} of {total} sets', setsShowingNone: '0 sets',
    setFilterClear: 'Clear set filter', setOpen: 'Show pieces',
    setNoResults: 'No matching sets found.',
    /* -- sets page (/armor-sets.html) -- */
    setsBreadcrumb: 'Armor sets',
    setsMfrUnknown: 'Unknown manufacturer',
    setsKfPlatzhalter: 'Set, manufacturer or part', setsKfZahl: '{x} of {y} sets',
    setsTitle: 'Star Citizen Armor Sets',
    setsLead: 'All {sets} armor sets in patch {patch}: {parts} pieces by manufacturer, set, slot and colourway — with armor class and rarity.',
    setsCountLabel: 'Sets', setsPartsLabel: 'Pieces', setsCompleteLabel: 'Complete (4 core slots)',
    setsComplete: 'complete', setsPartial: '{n}/4 core slots',
    setsNoHelmet: 'No helmet listed',
    /* -- set price (task flow D05): sum of the cheapest variant per core piece -- */
    setPreisKomplett: 'Complete from {preis}', setPreisAlle: 'All {m} core pieces from {preis}', setPreisEins: 'From {preis}',
    setPreisTeil: '{n} of {m} core pieces from {preis}', setPreisOhne: 'no shop price: {teile}',
    setPreisKeiner: 'No shop price known', setPreisOrt: 'All in one place: {laden} for {preis}',
    setPreisOrtTeil: 'The {n} priced pieces in one place: {laden} for {preis}',
    setPreisOrtEiner: 'or 1 more shop', setPreisOrtMehr: 'or {n} more shops',
    setPreisHinweis: 'Cheapest variant of each core piece (helmet, core, arms, legs); prices vary by patch.',
    slotHelmet: 'Helmet', slotTorso: 'Core', slotArms: 'Arms', slotLegs: 'Legs',
    slotBackpack: 'Backpack', slotUndersuit: 'Undersuit', slotOther: 'Other',
    setsIntro: 'A set counts as complete when helmet, core, arms and legs exist. Multiple entries per slot are colour and edition variants of the same piece.',
    noResults: 'No matching items found.',
    priceFrom: 'from', lootOnly: 'Loot only', noTradeData: 'No trade data',
    noSourceData: 'No known source',
    oreCard: 'Mined · {n} locations', oreCardOhne: 'Mined',
    oreNote: 'Mined resource: the Mining page lists {n} locations.', oreNoteOhne: 'Mined resource. What is known about its locations is on the Mining page.',
    oreLink: 'Locations on the Mining page',
    showing: '{start}–{end} of {total} entries', showingNone: '0 entries',
    pageFirst: 'First', pagePrev: 'Prev', pageNext: 'Next', pageLast: 'Last',
    pageOf: 'Page {p} of {t}',
    sectionObtain: 'Where to get it', thLocation: 'Location', thKind: 'Kind', thPrice: 'Price',
    volatileNote: 'Prices and locations are patch-volatile — verify in game.',
    catalogNote: 'Catalog entry: no verified shop or loot data is available for this item.',
    /* Loot status (Discord suggestion "Loot-only Items", 10.11.2026) */
    lootConfirmed: 'confirmed', lootUnconfirmed: 'unconfirmed',
    lootConfirmedTitle: 'Confirmed: these places have containers or spots that can spawn this item.',
    lootUnconfirmedTitle: 'Unconfirmed: from our own research, not yet verified in the game.',
    lootStatusNote: '“Confirmed” means it can spawn there, not that it spawns often.',
    lootUnknown: 'Location unknown: the game does not rule out loot for this item, but no location is confirmed.',
    inSpace: 'in space',
    sectionGuide: 'Loot guide', sectionCrafting: 'Crafting recipe',
    craftTime: 'Time', craftTiers: 'Tiers', craftMaterials: 'Materials',
    openInCrafting: 'Open in crafting planner',
    loadError: 'The item database could not be loaded. Please try again later.',
    subline: '{total} items, {sourced} with verified sources',
    catArmour: 'Armor', catClothing: 'Clothing', catWeapons: 'Weapons',
    catVehicle: 'Vehicles', catVehiclegear: 'Ship components', catAmmo: 'Ammo',
    catAttachment: 'Attachments', catUtility: 'Tools & consumables', catOther: 'Other',
    catComponent: 'Components', catCommodity: 'Commodities', catMissionitems: 'Mission items',
    sectionSpecs: 'Technical data',
    specsOnShip: 'This vehicle’s technical data is on its ship data sheet.',
    specsOhneWerte: 'There is no stats overview here for this kind of item.',
    specsNichtImSpiel: 'The current game version has no item under this name, so there is no technical data here.',
    specsJeVariante: 'The stats are listed per variant below.',
    sectionVariants: 'Variants',
    variantsGleich: 'Same for every variant', thVariant: 'Variant', thVariantShips: 'Fitted to',
    variantsNote: 'The game ships several distinct items under this name. They differ in size, manufacturer, part or performance — which one a shop stocks depends on its inventory.',
    specMfr: 'Manufacturer', specSize: 'Size', specGrade: 'Grade', specClass: 'Class', specVolume: 'Volume',
    statDamage: 'Damage', statFireRate: 'Fire rate', statMagazine: 'Magazine',
    statShieldHp: 'Shield HP', statRegen: 'Shield regen', statQtSpeed: 'QT speed',
    statCooldown: 'Cooldown', statResist: 'Damage reduction', statStorage: 'Storage',
    statLifetime: 'Flight time', statHealth: 'Item HP', unitRpm: 'rpm', resistAll: 'All',
    statOrdBomb: 'Bomb slots', statOrdMissile: 'Missile slots', statOrdTorpedo: 'Torpedo slots',
    statOrdGround: 'Ground vehicle missile slots', statOrdMissileTorpedo: 'Missile or torpedo slots', statOrdnance: 'Ordnance slots',
    statBlast: 'Blast radius', statCooling: 'Cooling rate', statPower: 'Power output',
    statTemp: 'Temp. rating', statRadiation: 'Radiation protection',
    statFuel: 'Fuel capacity', statNdr: 'Nutrition (NDR)', statEffects: 'Effects',
    statJammer: 'QT jammer range', statEmpRadius: 'EMP radius', statDistortion: 'Distortion damage',
    statCharge: 'Charge time', statDps: 'DPS', statSensitivity: 'Signature sensitivity',
    statMin_laserPower: 'Mining laser power', statMin_extractionPower: 'Extraction laser power',
    statMin_chargeWindow: 'Optimal charge window', statMin_chargeRate: 'Optimal charge rate',
    statMin_resistance: 'Resistance', statMin_instability: 'Instability', statMin_overcharge: 'Overcharge rate',
    statMin_shatter: 'Shatter damage', statMin_inert: 'Inert material', statMin_cluster: 'Cluster factor',
    statModDuration: 'Duration', statModUses: 'Uses',
    minKurz_laserPower: 'Mining laser', minKurz_extractionPower: 'Extraction', minKurz_chargeWindow: 'Charge window',
    minKurz_chargeRate: 'Charge rate', minKurz_resistance: 'Resistance', minKurz_instability: 'Instability',
    minKurz_overcharge: 'Overcharge', minKurz_shatter: 'Shatter', minKurz_inert: 'Inert', minKurz_cluster: 'Cluster',
    minFilter_laserPower: 'Stronger mining laser', minFilter_extractionPower: 'Stronger extraction laser',
    minFilter_chargeWindow: 'Larger charge window', minFilter_chargeRate: 'Faster charging',
    minFilter_resistance: 'Less resistance', minFilter_instability: 'Less instability',
    minFilter_overcharge: 'Slower overcharge', minFilter_shatter: 'Less shatter damage',
    minFilter_inert: 'Less inert material', minFilter_cluster: 'Higher cluster factor',
    statPellets: 'Pellets per shot', statDamageCharged: 'Damage fully charged', statExplosion: 'Explosion damage',
    statScm: 'SCM speed', statMaxSpeed: 'Max speed', statBoost: 'Forward boost',
    statPitch: 'Pitch', statYaw: 'Yaw', statRoll: 'Roll',
    dmgPhysical: 'Physical', dmgEnergy: 'Energy', dmgDistortion: 'Distortion',
    dmgThermal: 'Thermal', dmgBio: 'Biochem', dmgStun: 'Stun',
    statTracking: 'Tracking signal', trkInfrared: 'Infrared', trkElectromagnetic: 'Electromagnetic', trkCrossSection: 'Cross Section',
    trkKurzInfrared: 'IR', trkKurzElectromagnetic: 'EM', trkKurzCrossSection: 'CS',

    /* -- detail page -- */
    openPage: 'Open detail page',
    pageEyebrow: 'Item data sheet',
    breadcrumbItems: 'Items',
    breadcrumbCrafting: 'Blueprints',
    cheapest: 'Cheapest price',
    cheapestAt: 'cheapest at',
    priceRange: 'Price range',
    soldAt: 'vendors',
    soldAtOne: 'vendor',
    lootSources: 'loot locations',
    noPurchase: 'Not sold at any known in-game terminal.',
    pricesAsOf: 'Prices as of',
    gameVersion: 'Game version',
    sectionRelated: 'Similar items',
    /* Stock fitment and matching tools (src/lib/itemLinks.ts) */
    sectionStock: 'Fitted as standard',
    stockOneShip: 'Comes fitted on one ship.',
    stockOneVehicle: 'Comes fitted on one vehicle.',
    stockShips: 'Comes fitted on {n} ships.',
    stockVehicles: 'Comes fitted on {n} vehicles.',
    stockMixed: 'Comes fitted on {n} ships and vehicles.',
    stockMore: '{n} more',
    stockAls: 'Called “{name}” in the game today.',
    sectionTools: 'In the tools',
    toolFracturing: 'Work it out in the fracturing calculator',
    toolWikeloMaterial: 'Wikelo asks for it in {n} trades',
    toolWikeloMaterialOne: 'Wikelo asks for it in one trade',
    toolWikeloReward: 'Wikelo hands it out in {n} trades',
    toolWikeloRewardOne: 'Wikelo hands it out in one trade',
    sectionCategory: 'Category',
    allInCategory: 'All items in this category',
    backToHub: 'All categories',
    hubTitle: 'All items',
    katFiltern: 'Filter this category',
    entries: 'Entries',
    listingLead: '{n} entries in {cat}. Buy prices and vendors as of {date}.',
    listingNoPage: 'No data sheet: this entry has neither a known source nor game stats.',
    thItem: 'Item', thSources: 'Sources', thFrom: 'from',
    thAvg: 'Avg price',
    avgNote: 'Avg price = mean of all listed buy prices for this item.',
    tableRegion: 'Table, scrollable',
    kfLabel: 'Filter this page',
    kfPlatzhalter: 'Name or source',
    kfZahl: '{x} of {y} entries on this page',
    kfFinder: 'Search all items for “{q}”',
    pagination: 'Pages',
    page: 'Page',
    prevPage: '← Previous',
    nextPage: 'Next →',

    /* -- blueprint page -- */
    bpEyebrow: 'Blueprint',
    bpIngredients: 'Ingredients',
    bpSlot: 'Slot',
    bpMaterial: 'Material',
    bpAmount: 'Amount',
    bpMinQuality: 'min. quality',
    bpQualityEffects: 'Quality effects',
    bpQualityNote: 'Material quality 0–1000 moves each stat evenly between the two columns, as a change against the standard item like in the game (%) or as an added bonus.',
    bpLowerBetter: 'lower is better',
    bpWorseWithQuality: 'gets worse with more quality',
    bpWorseWithQualityNote: 'This is how the game sets it up: for this stat, higher material quality makes the result worse.',
    bpStat: 'Stat', bpAtMin: 'at Q0', bpAtMax: 'at Q1000',
    bpItemStats: 'Item stats',
    bpMass: 'Mass', bpOverheat: 'Overheat temperature',
    bpCargo: 'Capacity', bpHealth: 'Durability',
    bpMin_optimal_charge_window_size: 'Optimal charge window',
    bpMin_optimal_charge_window_rate: 'Charge rate in window',
    bpMin_catastrophic_charge_window_rate: 'Overcharge rate',
    bpMin_instability: 'Instability',
    bpMin_resistance: 'Resistance',
    bpMin_shatter_damage: 'Shatter damage',
    bpMin_cluster_factor: 'Cluster factor',
    bpMin_filter: 'Filter effect',
    bpTempRes: 'Temperature window', bpDmgRes: 'Damage reduction', bpArmorClass: 'Armor class',
    bpFireModes: 'Fire modes', bpMaxAmmo: 'Magazine', bpMaxRestock: 'Restock',
    bpMissions: 'Missions that drop this blueprint',
    bpMissionsNote: 'Drop chance per pool; several blueprints share one pool.',
    bpNoMissions: 'No mission source known — may be obtainable via shop or reputation.',
    bpDropChance: 'Drop chance',
    bpOpenPlanner: 'Open in the fabricator planner',
    bpPlannerHint: 'Try out material quality and build a shopping list.',
    bpOpenItem: 'Open item data sheet',
    headCraft: 'Craft',
    headShip: 'Ship data sheet',
    /* -- Items in 3D (preview build only, src/components/Item3d.astro) -- */
    i3dOpen: 'View in 3D',
    i3dTitle: '{name} in 3D',
    i3dClose: 'Close',
    i3dReset: 'Reset view',
    i3dHint: 'Drag to rotate, scroll to zoom, right mouse button to pan.',
    i3dHintTouch: 'One finger rotates, two fingers zoom and pan.',
    i3dLoading: 'Loading 3D model …',
    i3dFail: 'The 3D model could not be loaded.',
    i3dNoGl: 'Your browser cannot show 3D here.',
    i3dSize: '{mb} MB',
    bpWhereToMine: 'Where to mine: {name}',
    bpMaterialsNote: 'Click a material → its locations in the mining database.',
    bpRelated: 'Blueprints with similar materials',
    bpTotalScu: 'Total material need',
    bpHubTitle: 'Blueprint directory',
    bpHubLead: 'All {total} Star Citizen {patch} crafting blueprints by category — with ingredients, craft time and mission sources.',
    bpListingLead: '{n} blueprints in {cat}. Ingredients and craft times from game version {v}.',
    thBlueprint: 'Blueprint', thTime: 'Craft time', thMaterials: 'Materials',
    bpCraftedItem: 'Crafted item',
  },
} as const;

export type ItemUIKey = keyof (typeof ITEM_UI)['en'];

/**
 * t = itemT(lang) — Labels der Item-/Blueprint-Schicht, EN als Rueckfall.
 * Fehlt ein Schluessel ganz, bricht der Bau ab, statt den Schluessel roh zu
 * zeigen (wie useTranslations in ui.ts, Anlass dort). Fuer Schluessel, die aus
 * Spieldaten zusammengesetzt werden und fehlen DUERFEN, gibt es itemLabel().
 */
export function itemT(lang: Locale) {
  const l = assertLocale(lang, 'itemT');
  return (key: ItemUIKey): string => {
    const s = ITEM_UI[l]?.[key] ?? ITEM_UI.en[key];
    if (s == null) throw new Error(`itemText.ts: Schluessel "${String(key)}" fehlt im Katalog (DE und EN) — sonst stuende er roh auf der Seite.`);
    return s;
  };
}

/**
 * Label fuer einen aus Spieldaten zusammengesetzten Schluessel ("slot" +
 * "Torso", "w" + "Heavy", "r" + "Rare"): der Katalogwert in der Sprache der
 * Seite, sonst der Rohwert der Spieldaten. Ersetzt das Muster
 * `t(x as never) || roh`, dessen Rueckfall nie griff — t() gab bei einem
 * fehlenden Schluessel den Schluessel selbst zurueck ("slotTorso").
 */
export function itemLabel(lang: Locale, key: string, roh: string): string {
  const l = assertLocale(lang, 'itemLabel');
  return (ITEM_UI[l] as Record<string, string>)[key] ?? roh;
}

/**
 * Anzeige einer Bezugszeile. Echte Orte sind Eigennamen und bleiben; eine
 * Exklusiv-Zeile (Promo, Concierge, Twitch-Drop …) traegt im Feld `loc` den
 * ENGLISCHEN Satz der Datenquelle — angezeigt wird die Bezugsart aus dem
 * Katalog. Anlass 04.11.2026: die Kategorielisten nahmen `loc` direkt, und
 * 54 deutsche Kategorieseiten zeigten in 625 Zeilen "Promotional item — not
 * obtainable in-game" und die anderen englischen Bezugsarten.
 * Eine Bezugsart ohne Label bricht den Bau ab (Label in ITEM_UI ergaenzen).
 */
export function obtainLabel(o: { kind: string; loc: string; reason?: string | null; ort?: string; locDe?: string }, lang: Locale): string {
  // Bestaetigter Fundort: die Ortsart ist eine Gattung („Verteilzentren"),
  // kein Eigenname — sie steht in beiden Sprachen an der Zeile (src/lib/items.ts).
  if (o.ort) return assertLocale(lang, 'obtainLabel') === 'de' ? o.locDe ?? o.loc : o.loc;
  // Ortsart der eigenen Recherche (unbestaetigt): eigener Text, also in der
  // Sprache der Seite (src/i18n/lootText.ts, docs/sprachregel.md).
  if (o.kind === 'loot') return lootOrt(o.loc, assertLocale(lang, 'obtainLabel'));
  if (o.kind !== 'exclusive') return o.loc;
  const key = o.reason ? 'ex' + o.reason.replace(/[^A-Za-z]/g, '') : 'notLootable';
  const s = (ITEM_UI[assertLocale(lang, 'obtainLabel')] as Record<string, string>)[key];
  if (s == null) throw new Error(`itemText.ts: Bezugsart "${o.reason}" hat kein Label (${key}) — in ITEM_UI fuer DE und EN ergaenzen.`);
  return s;
}

/** Platzhalter {a} in einem Label ersetzen. */
export function fill(s: string, vars: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

/** Anzeige-Label einer Kategorie-Wurzel ("Armour" -> "Rüstung"). */
export function categoryLabel(root: string, lang: Locale): string {
  const key = ('cat' + root.replace(/[^A-Za-z]/g, '')) as ItemUIKey;
  return ITEM_UI[lang]?.[key] ?? ITEM_UI.en[key] ?? root;
}
