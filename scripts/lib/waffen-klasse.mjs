// waffen-klasse.mjs — Waffenart einer Handwaffe aus dem Tag-Baum des Spiels
// (Krisz 03.12.2026: „bei waffen müssten mehr sein, nicht nur general,
// granades und meele, sondern halt sniper, shotguns, sideearms, …“).
//
// Bis dahin standen 493 Handwaffen unter „Waffen / Allgemein“: Die Spieldaten
// liefern im AttachDef nur Small/Medium/Large, und das trennt keine
// Schrotflinte von einem Scharfschuetzengewehr. Die Art steht aber im
// Tag-Baum des Spiels, an jedem Waffen-Record:
//     Weapon.FPS.Stocked.SniperRifle.A03      (A03 Sniper Rifle)
//     Weapon.FPS.Pistol.LH86                  (LH86 Pistol)
//     Weapon.FPS.Shouldered.Railgun.Scourge   (Scourge Railgun)
// Gemessen am 03.12.2026 (4.10.3, CL 13220821): jede der 392 Handwaffen mit
// Spieldaten traegt genau einen dieser Zweige, und der Zweig passt zur Groesse
// im AttachDef (Pistolen Small, Schulterwaffen Large, der Rest Medium) und zum
// „Item Type“ im Beschreibungskopf des Spiels („Sniper Rifle“, „HMG“ …).
//
// Grundsatz: die Art kommt NUR aus diesem Tag, nie aus dem Anzeigenamen. Ein
// Name ohne Waffen-Record bekommt keine Waffenart (build-universal-db.mjs).
//
// Wer liest: datamine-items.mjs (Kategorie beim Datenlauf, Nachweis
// src/data/waffen-klassen.json), verify:waffenarten (Tor), die Namen der
// Seitenleiste in src/lib/itemKategorien.ts. Keine Abhaengigkeiten, kein Netz.

/**
 * Die Waffenarten in der Reihenfolge des Spiel-Baums. `tag` ist der Zweig,
 * `kategorie` die Katalog-Kategorie (Schluessel wie die Bauplan-Kategorien
 * der Crafting-Seiten: „Weapons / Sniper“), `groesse` die Groesse, die das
 * Spiel im AttachDef fuer diese Art fuehrt (Gegenprobe im Tor).
 */
export const WAFFEN_KLASSEN = [
  { tag: 'Weapon.FPS.Pistol', kategorie: 'Weapons / Pistol', groesse: 'Small', de: 'Pistolen', en: 'Pistols', zeichen: 'pistol' },
  { tag: 'Weapon.FPS.Stocked.Rifle', kategorie: 'Weapons / Rifle', groesse: 'Medium', de: 'Gewehre', en: 'Rifles', zeichen: 'rifle' },
  { tag: 'Weapon.FPS.Stocked.SMG', kategorie: 'Weapons / SMG', groesse: 'Medium', de: 'Maschinenpistolen', en: 'SMGs', zeichen: 'smg' },
  { tag: 'Weapon.FPS.Stocked.Shotgun', kategorie: 'Weapons / Shotgun', groesse: 'Medium', de: 'Schrotflinten', en: 'Shotguns', zeichen: 'shotgun' },
  { tag: 'Weapon.FPS.Stocked.SniperRifle', kategorie: 'Weapons / Sniper', groesse: 'Medium', de: 'Scharfschützengewehre', en: 'Sniper rifles', zeichen: 'sniper' },
  { tag: 'Weapon.FPS.Stocked.LMG', kategorie: 'Weapons / LMG', groesse: 'Medium', de: 'Leichte MGs', en: 'LMGs', zeichen: 'lmg' },
  { tag: 'Weapon.FPS.Stocked.GrenadeLauncher', kategorie: 'Weapons / Grenade Launcher', groesse: 'Medium', de: 'Granatwerfer', en: 'Grenade launchers', zeichen: 'launcher' },
  { tag: 'Weapon.FPS.Stocked.Special.Crossbow', kategorie: 'Weapons / Crossbow', groesse: 'Medium', de: 'Armbrüste', en: 'Crossbows', zeichen: 'crossbow' },
  { tag: 'Weapon.FPS.HeavyHip', kategorie: 'Weapons / HMG', groesse: 'Large', de: 'Schwere MGs', en: 'HMGs', zeichen: 'lmg' },
  { tag: 'Weapon.FPS.Shouldered.RocketLauncher', kategorie: 'Weapons / Rocket Launcher', groesse: 'Large', de: 'Raketenwerfer', en: 'Rocket launchers', zeichen: 'launcher' },
  { tag: 'Weapon.FPS.Shouldered.MissileLauncher', kategorie: 'Weapons / Missile Launcher', groesse: 'Large', de: 'Lenkraketenwerfer', en: 'Missile launchers', zeichen: 'launcher' },
  { tag: 'Weapon.FPS.Shouldered.Railgun', kategorie: 'Weapons / Railgun', groesse: 'Large', de: 'Railguns', en: 'Railguns', zeichen: 'launcher' },
];

/** Kategorie -> Waffenart (fuer Tor und Seitenleiste). */
export const KLASSE_NACH_KATEGORIE = new Map(WAFFEN_KLASSEN.map((k) => [k.kategorie, k]));

const unter = (pfad, zweig) => pfad === zweig || pfad.startsWith(`${zweig}.`);

// Werkzeuge im Waffen-Baum: Multitool, ParaMed, Traktorstrahl, Feuerloescher
// haengen unter Weapon.FPS.Pistol.Gadget bzw. Weapon.FPS.Stocked.Gadget. Sie
// sind keine Waffen; das Spiel fuehrt sie (bis auf den ParaMed, AttachDef
// Small) schon als SubType „Gadget“, und der Katalog stellt sie zu den Gadgets.
const GADGET = /^Weapon\.FPS\.(?:[A-Za-z]+\.)?Gadget(?:\.|$)/;

/** Haengt der Record unter einem Werkzeug-Zweig des Waffen-Baums? */
export const istWerkzeug = (tagPfade) => (tagPfade || []).some((p) => GADGET.test(p));

// Wurfgegenstaende und Minen (Krisz 04.12.2026 zur ADO-5 Laser Mine: „das
// steht bei granaten?“). Das Spiel gibt Granaten, Leuchtstaeben und Minen
// denselben Typ: SubType „Grenade“ an der Handwaffe, AttachDef.Type „Grenade“
// an der Mine. Was sie sind, steht woanders (gemessen 04.12.2026, CL 13220821):
//   Granate     Tag Weapon.FPS.Grenade         MK-4 Frag Grenade, Scorch Plasma Grenade
//   Leuchtstab  Tag Item.Light.GlowStick       QuikFlare(Pro), Luminalia Light Stick,
//                                              Medivac Rescue Light
//   Mine        Komponente SSensorMineComponentParams (Sensor-Mine; die Mine
//               traegt keinen Tag, ihre Datei liegt unter weapons/mines)
// Leuchtstaebe stehen bei den Gadgets, wo das Spiel denselben QuikFlare auch
// als Typ „Gadget“ fuehrt. Ohne einen dieser Belege bleibt „Weapons“, und das
// Tor nennt den Record.
export const MINE_KOMPONENTE = 'SSensorMineComponentParams';
export const WURF_ARTEN = [
  { beleg: 'Weapon.FPS.Grenade', kategorie: 'Weapons / Grenades' },
  { beleg: 'Item.Light.GlowStick', kategorie: 'Utility / Gadgets' },
];
/** Minen: eigene Kategorie unter Waffen (Seitenleiste wie eine Waffenart). */
export const MINEN = { kategorie: 'Weapons / Mines', de: 'Minen', en: 'Mines', zeichen: 'mine' };

/**
 * Was ein Record vom Typ „Grenade“ ist: { kategorie, beleg } mit dem Tag-Pfad
 * oder der Minen-Komponente als Beleg; ohne Beleg 'Weapons' und beleg null.
 * @param {string[]} tagPfade volle Pfade
 * @param {boolean} [mine] traegt der Record MINE_KOMPONENTE?
 */
export function wurfArt(tagPfade, mine = false) {
  if (mine) return { kategorie: MINEN.kategorie, beleg: MINE_KOMPONENTE };
  const pfade = tagPfade || [];
  const t = WURF_ARTEN.filter((a) => pfade.some((p) => unter(p, a.beleg)));
  if (t.length !== 1) return { kategorie: 'Weapons', beleg: null };
  return { kategorie: t[0].kategorie, beleg: pfade.filter((p) => unter(p, t[0].beleg)).sort((x, y) => y.length - x.length)[0] };
}

/**
 * Waffenart aus den Tag-Pfaden eines Records: die eine Art, deren Zweig
 * mindestens ein Tag traegt. Werkzeug, keine Art oder mehr als eine Art ->
 * null (dann entscheidet niemand, das Tor nennt den Record).
 * @param {string[]} tagPfade volle Pfade (scripts/lib/tags.mjs pathsOf)
 * @returns {{ klasse: object|null, tag: string|null, treffer: object[] }}
 */
export function waffenKlasse(tagPfade) {
  const pfade = tagPfade || [];
  if (istWerkzeug(pfade)) return { klasse: null, tag: null, treffer: [] };
  const treffer = WAFFEN_KLASSEN.filter((k) => pfade.some((p) => unter(p, k.tag)));
  if (treffer.length !== 1) return { klasse: null, tag: null, treffer };
  const k = treffer[0];
  // der laengste Pfad im Zweig belegt die Art am genauesten („…SniperRifle.A03“)
  const tag = pfade.filter((p) => unter(p, k.tag)).sort((a, b) => b.length - a.length)[0];
  return { klasse: k, tag, treffer };
}

/**
 * Katalog-Kategorie eines Handwaffen-Records (AttachDef.Type WeaponPersonal,
 * und Type „Grenade“ mit subType 'Grenade'). Messer nach dem SubType;
 * Granaten, Leuchtstaebe und Minen nach ihrem Beleg (wurfArt); der ParaMed
 * (Werkzeug-Zweig, SubType Small) zu den Gadgets; jede Waffe in ihre Art.
 * Ohne eindeutige Art bleibt „Weapons“ — das Tor meldet jeden solchen Record.
 * @param {boolean} [mine] traegt der Record MINE_KOMPONENTE?
 */
export function waffenKategorie(subType, tagPfade, mine = false) {
  if (mine) return MINEN.kategorie;
  if (subType === 'Knife') return 'Weapons / Melee';
  if (subType === 'Grenade') return wurfArt(tagPfade).kategorie;
  if (subType === 'Gadget' || istWerkzeug(tagPfade)) return 'Utility / Gadgets';
  return waffenKlasse(tagPfade).klasse?.kategorie ?? 'Weapons';
}
