// ab-werk.mjs — auf welchen Schiffen und Fahrzeugen ein Item ab Werk sitzt.
//
// WARUM (Krisz 03.12.2026, „löse das problem kategoriell auf der ganzen
// seite“): Der EMP im Cyclone AA stand in der Werkbank mit „Keine
// Handelsdaten“, obwohl er ab Werk im Fahrzeug steckt. Die Seite verknuepfte
// Schiffsteile bis dahin ueber Name plus Groesse und nur fuer sieben Arten
// (Waffe, Rakete, Schild, Kraftwerk, Kuehler, Quantenantrieb, Radar);
// Tanks, Werfer, Tuerme, Panzerung, Halter, Werkzeugarme und Teile ohne
// ausgewertete Werte fielen durch.
//
// Die Regel jetzt, fuer jedes Item des Katalogs:
//   1. Name: Ein Teil der Serienbelegung (src/data/ship-klassen.json, Klasse
//      -> Schiffe und Klasse -> Name im Spiel, beide datamine:loadouts) mit
//      demselben Namen wie das Item sitzt ab Werk auf diesen Schiffen. Jede
//      Art, auch ohne Werte: der Name ist das, was das Spiel am Teil zeigt.
//      Derselbe Vergleich wie die Namensgruppen in scripts/datamine-items.mjs
//      (klein, ohne Rand).
//   2. Alter Name: Ein Katalog-Eintrag ohne Spieldaten, dessen Name heute
//      kein Teil traegt, kommt aus einem Schluessel item_Name<Klasse> der
//      global.ini. Sitzt genau diese Klasse ab Werk (das Teil heisst im Spiel
//      heute anders), oder — gibt es sie nicht — genau eine Familie
//      <Klasse>_… mit EINEM Namen, dann ist der Eintrag der alte Name dieses
//      Teils: `werkAls` nennt den heutigen Namen, `werk` die Schiffe.
//      Beispiel: „Tumbril Cyclone EMP Device“ (item_NameTMBL_EMP_Device) ist
//      heute TMBL_EMP_Device_S1, „TroMag Burst Generator“, im Cyclone AA.
//
// Schiffsnamen wie in src/data/vehicles.json (dieselben wie in
// `game.variants[].schiffe`, scripts/lib/item-ausfuehrung.mjs).

/** Vergleichsschluessel fuer Namen, wie die Namensgruppen in datamine-items.mjs. */
export const nameSchluessel = (s) => String(s ?? '').toLowerCase().trim();

const sortiert = (set) => [...set].sort((a, b) => a.localeCompare(b, 'en'));

/**
 * Index der Serienbelegung.
 * @param {{ships?: Record<string, string[]>, namen?: Record<string, string>}} klassen  src/data/ship-klassen.json
 * @param {{ships?: Record<string, Record<string, {cls?: string, name?: string|null}[]>>}} loadouts  src/data/ship-loadouts.json
 * @param {{vehicles?: {id: string, name: string}[]}} vehicles  src/data/vehicles.json
 */
export function abWerkIndex(klassen, loadouts, vehicles) {
  const schiffName = new Map((vehicles?.vehicles ?? []).map((v) => [v.id, v.name]));
  const jeKlasse = new Map(); // Klasse (klein) -> Set(Schiffsname)
  const namen = new Map(); // Klasse (klein) -> Name im Spiel
  const trage = (cls, id) => {
    if (typeof cls !== 'string' || !cls) return;
    const k = cls.toLowerCase();
    if (!jeKlasse.has(k)) jeKlasse.set(k, new Set());
    jeKlasse.get(k).add(schiffName.get(id) ?? id);
  };
  for (const [id, liste] of Object.entries(klassen?.ships ?? {})) for (const c of liste ?? []) trage(c, id);
  for (const [c, n] of Object.entries(klassen?.namen ?? {})) if (typeof n === 'string' && n.trim()) namen.set(c.toLowerCase(), n);
  // ship-loadouts.json fuehrt dieselben Teile mit Namen; wo ship-klassen.json
  // (aelterer Lauf) keinen Namen hat, gilt der aus der Belegung.
  for (const [id, ports] of Object.entries(loadouts?.ships ?? {})) {
    for (const teile of Object.values(ports ?? {})) {
      for (const t of Array.isArray(teile) ? teile : []) {
        trage(t?.cls, id);
        const k = typeof t?.cls === 'string' ? t.cls.toLowerCase() : null;
        if (k && !namen.has(k) && typeof t.name === 'string' && t.name.trim()) namen.set(k, t.name);
      }
    }
  }
  const jeName = new Map(); // nameSchluessel -> Set(Schiffsname)
  for (const [k, n] of namen) {
    const s = jeKlasse.get(k);
    if (!s) continue;
    const nk = nameSchluessel(n);
    if (!jeName.has(nk)) jeName.set(nk, new Set());
    for (const x of s) jeName.get(nk).add(x);
  }
  return { jeKlasse, jeName, namen };
}

/** Schiffe, auf denen ein Teil dieses Namens ab Werk sitzt, sortiert; [] ohne. */
export function werkNachName(name, idx) {
  const s = idx.jeName.get(nameSchluessel(name));
  return s ? sortiert(s) : [];
}

/** Klasse aus einem global.ini-Schluessel item_Name<Klasse> (auch item_Name_<Klasse>); null sonst. */
export function klasseAusSchluessel(key) {
  const m = /^item_name_?(.+)$/i.exec(String(key ?? '').trim());
  return m ? m[1].toLowerCase() : null;
}

/**
 * Alter Name (Regel 2): heutiger Name und Schiffe des Teils, zu dessen Klasse
 * der Schluessel gehoert; null, wenn nichts davon ab Werk sitzt oder die
 * Familie mehrere Namen traegt.
 */
export function werkAlsAlterName(name, schluesselKlasse, idx) {
  if (!schluesselKlasse) return null;
  const k = schluesselKlasse.toLowerCase();
  let klassen = [];
  if (idx.jeKlasse.has(k)) klassen = [k];
  else klassen = [...idx.jeKlasse.keys()].filter((c) => c.startsWith(`${k}_`));
  if (!klassen.length) return null;
  const heute = new Set(klassen.map((c) => idx.namen.get(c)).filter(Boolean));
  if (heute.size !== 1) return null;
  const neu = [...heute][0];
  if (nameSchluessel(neu) === nameSchluessel(name)) return null; // kein alter Name
  const schiffe = new Set();
  for (const c of klassen) for (const s of idx.jeKlasse.get(c)) schiffe.add(s);
  return { werkAls: neu, werk: sortiert(schiffe), klassen };
}
