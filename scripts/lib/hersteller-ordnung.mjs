// hersteller-ordnung.mjs — welcher Hersteller an einem Item steht.
//
// Anlass (29.11.2026, Fund aus der Items-Werkbank): 23 Items zeigten „Aegis
// Dynamics“, obwohl ihr Hersteller-Record PRAR (Preacher Armaments), FSKI
// (Firestorm Kinetics) oder MXOX (maxOx) heisst, und 261 von 966 Lackierungen
// einen Hersteller, der nicht zu ihrem Schiff passt (Avenger mit „Ace
// Astrogation“, einmal ein Beschreibungssatz, einmal ein Lackname). Ursache
// in den Spieldaten selbst, nicht im Leser:
//
//   1. Kopierfehler im Namensschluessel: FSKI, MXOX und PRAR tragen
//      Localization.Name = @manufacturer_NameAEGS. Ihre Logos sind aber die
//      eigenen (FirestormKinetics_256, Maxox_256, PRAR_256) — echte
//      Geschwister wie CRLF_Medgun, GRIN_Weapons, RSI_2025 oder XIAN/XNAA
//      teilen Name UND Logo. Daran ist der Fehler zu erkennen.
//   2. Platzhalter statt Namen: VOLT und LBCO stehen auf @LOC_PLACEHOLDER,
//      SCItemManufacturer.Microtech auf dem Ladennamen „Casaba Outlet“, ASD
//      auf „PH Associated Science and Development“, UNKN auf „Unknown“,
//      GEND/GENF auf der Gattung „Consumable“.
//   3. Lackierungen verweisen auf je einen eigenen Logo-Record
//      (SCItemManufacturer.Paint_*_Logo, Logo unter PaintColorLogos/). Der
//      traegt das Bild des Lacks, sein Name ist zufaellig kopiert — er ist
//      kein Hersteller. Der Hersteller einer Lackierung ist der ihres Schiffs.
//
// Die Regel (datamine-items.mjs und build-universal-db.mjs wenden sie an):
//
//   (1) Die Zeile „Manufacturer: …“ im englischen Spieltext gewinnt, wenn sie
//       einen bekannten Hersteller nennt — ueber dessen Namen, Record-Kuerzel
//       oder Code, ohne Gross/Klein, „&“ = „and“, oder als eindeutiger
//       Wortanfang („Aegis“ -> Aegis Dynamics). Angezeigt wird der eine Name
//       dieses Herstellers: „RSI“ wird Roberts Space Industries.
//   (2) Sonst gilt der Hersteller-Record, wenn sein Name brauchbar ist. Ein
//       Freitext im Spieltext, der keinen Hersteller trifft (Tippfehler wie
//       „Lighting Power Ltd.“, Doppelangaben wie „Vanduul / Esperia“), ersetzt
//       keinen brauchbaren Record.
//   (3) Hat der Record keinen brauchbaren Namen, entscheidet die Mehrheit der
//       Spieltexte seiner Items (FSKI -> „Firestorm Kinetics“, 13 von 14), und
//       dieser Name gilt danach auch als bekannter Hersteller fuer (1).
//   (4) Lackierungen: Hersteller des Schiffs (lackHersteller, unten).
//   Lieber kein Hersteller als ein falscher.
//
// Torwaechter: verify:hersteller (scripts/verify-hersteller.mjs).

/** Vergleichsschluessel: klein, „&“ = „and“, nur Buchstaben und Ziffern. */
export const herstellerSchluessel = (s) => String(s ?? '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '');

// Werte, die im Spiel fuer „kein Hersteller“ stehen. Jede Zeile traegt ihren
// Anlass; verify:hersteller haelt fest, dass sie im Katalog nirgends als
// Hersteller steht.
export const KEIN_HERSTELLER = [
  { name: 'Unknown', anlass: 'SCItemManufacturer.UNKN und 31 Spieltexte: Platzhalter des Spiels' },
  { name: 'Consumable', anlass: 'SCItemManufacturer.GEND/GENF: Gattungsname fuer Essen und Trinken, keine Marke' },
];
const KEIN = new Set(KEIN_HERSTELLER.map((x) => herstellerSchluessel(x.name)));
const PLATZHALTER = /^(?:@|tbd$|n\/?a$|ph$|none$|-+$|placeholder)|placeholder|translation not found|loc_empty/i;

/** Ist der Wert ein brauchbarer Herstellername? */
export function brauchbarerName(v) {
  if (typeof v !== 'string') return false;
  const t = v.trim();
  if (!t || PLATZHALTER.test(t)) return false;
  return !KEIN.has(herstellerSchluessel(t));
}

/** „PH “-Vorsilbe (CIG-Platzhalter) und Leerraum weg. */
export const bereinigterName = (v) => String(v).trim().replace(/^PH\s+/, '').trim();

/** Ist das ein Lack-Logo-Record statt eines Herstellers? */
export const istLackLogo = (rec, logo) => /^Paint_/i.test(String(rec || '')) || /PaintColorLogos/i.test(String(logo || ''));

/** Wert der Zeile „Manufacturer: …“ aus dem englischen Spieltext (roh, mit Kopf). */
export function kopfHersteller(desc) {
  if (!desc || typeof desc !== 'string') return null;
  // Die Kopfzeilen stehen vorn; manche Texte stellen einen Hinweis davor
  // („ATTACHMENTS SOLD SEPARATELY!“). Weiter als zwoelf Zeilen sucht die
  // Regel nicht, damit kein Fliesstext als Kopf gilt.
  const zeilen = desc.split(/\\n|\r?\n/).slice(0, 12);
  for (const z of zeilen) {
    const m = /^\s*Manufacturer\s*:\s*(.*?)\s*$/i.exec(z);
    if (m) return brauchbarerName(m[1]) ? m[1].trim() : null;
  }
  return null;
}

/**
 * Ordnet die Hersteller aller Items.
 *
 * @param {object} p
 * @param {{rec:string, code?:string, nameKey?:string, logo?:string}[]} p.records
 *        alle SCItemManufacturer-Records (rec = Name ohne „SCItemManufacturer.“)
 * @param {(key:string)=>(string|null)} p.text  englischer Text zu einem
 *        Schluessel ohne „@“, klein geschrieben (global.ini)
 * @param {{rec:(string|null), kopf:(string|null)}[]} p.items  je Item der
 *        referenzierte Record und die Zeile aus kopfHersteller()
 * @returns {{ fuerItem:(rec:(string|null), kopf:(string|null))=>({name:string, code:(string|null), quelle:string}|null),
 *             records: Map<string, object>, verzeichnis: {rec:string, code:(string|null), name:string, quelle:string}[] }}
 */
export function herstellerOrdnen({ records, text, items }) {
  const nachRec = new Map();
  const besitzer = new Map(); // @manufacturer_name<rec> -> Record, dem der Schluessel gehoert
  for (const r of records) if (!istLackLogo(r.rec, r.logo)) besitzer.set(`@manufacturer_name${r.rec}`.toLowerCase(), r);
  const eigenerName = (r) => {
    for (const k of [r.rec, r.code]) {
      if (!k) continue;
      const v = text(`manufacturer_name${k}`.toLowerCase());
      if (brauchbarerName(v)) return bereinigterName(v);
    }
    return null;
  };
  const gleichesLogo = (a, b) => !!a.logo && !!b.logo && a.logo.toLowerCase() === b.logo.toLowerCase();

  // Stufe 1: Name aus dem Record selbst
  for (const r of records) {
    if (istLackLogo(r.rec, r.logo)) { nachRec.set(r.rec, { ...r, lack: true, name: null, quelle: 'lack-logo' }); continue; }
    const key = String(r.nameKey || '').toLowerCase();
    const herstellerSchl = key.startsWith('@manufacturer_name');
    const eigner = besitzer.get(key);
    const fremd = !!eigner && eigner !== r && eigner.logo && r.logo && !gleichesLogo(eigner, r);
    const wert = herstellerSchl ? text(key.slice(1)) : null;
    let name = null, quelle = 'record';
    if (herstellerSchl && !fremd && brauchbarerName(wert)) name = bereinigterName(wert);
    else {
      name = eigenerName(r);
      quelle = fremd ? 'fremder-schluessel' : herstellerSchl || !key || key.startsWith('@loc_') ? 'platzhalter' : 'kein-herstellerschluessel';
      if (name) quelle += '+eigener-schluessel';
    }
    if (name && !brauchbarerName(name)) name = null;
    nachRec.set(r.rec, { ...r, lack: false, name, quelle, fremd });
  }

  // Verzeichnis bekannter Hersteller: Schluessel -> { name, code }
  const index = new Map();
  const mehrdeutig = new Set();
  const eintragen = (k, h) => {
    if (!k) return;
    const da = index.get(k);
    if (da && da.name !== h.name) { mehrdeutig.add(k); return; }
    if (!da) index.set(k, h);
  };
  // Wie viele Items auf jeden Record verweisen: der meistgenutzte ist das Kuerzel seines Namens
  const verweise = new Map();
  for (const it of items) if (it?.rec) verweise.set(it.rec, (verweise.get(it.rec) || 0) + 1);
  const meistgenutzt = (a, b) => (verweise.get(b.rec) || 0) - (verweise.get(a.rec) || 0)
    || (a.code === a.rec ? 0 : 1) - (b.code === b.rec ? 0 : 1) || a.rec.length - b.rec.length || a.rec.localeCompare(b.rec);
  const vertreter = (name) => {
    // je Name ein Record als Kuerzel: der meistgenutzte (AEGS vor dem leeren
    // Geschwister TRAS, SASU vor ROO), dann der, dessen Code sein Record-Name
    // ist, dann der kuerzeste
    const alle = [...nachRec.values()].filter((x) => x.name === name);
    alle.sort(meistgenutzt);
    return alle[0]?.rec ?? null;
  };
  const indexAufbauen = () => {
    index.clear(); mehrdeutig.clear();
    for (const x of nachRec.values()) {
      if (!x.name) continue;
      const h = { name: x.name, code: vertreter(x.name) };
      eintragen(herstellerSchluessel(x.name), h);
      eintragen(herstellerSchluessel(x.rec), h);
      if (x.code) eintragen(herstellerSchluessel(x.code), h);
    }
    for (const k of mehrdeutig) index.delete(k);
  };
  const finde = (kopf) => {
    const k = herstellerSchluessel(kopf);
    if (!k) return null;
    if (index.has(k)) return index.get(k);
    // eindeutiger Wortanfang: „Aegis“ -> „Aegis Dynamics“, „Nav-E7“ -> „Nav-E7 Gadgets“
    const vorn = String(kopf).trim().toLowerCase() + ' ';
    const treffer = new Map();
    for (const h of index.values()) if (h.name.toLowerCase().startsWith(vorn)) treffer.set(h.name, h);
    return treffer.size === 1 ? [...treffer.values()][0] : null;
  };
  indexAufbauen();

  // Schreibweisen freier Spieltext-Namen: je Schluessel die haeufigste
  const schreibweisen = new Map();
  for (const it of items) {
    if (!brauchbarerName(it.kopf) || finde(it.kopf)) continue;
    const k = herstellerSchluessel(it.kopf);
    const m = schreibweisen.get(k) || new Map();
    m.set(it.kopf, (m.get(it.kopf) || 0) + 1);
    schreibweisen.set(k, m);
  }
  const freiName = (kopf) => {
    const m = schreibweisen.get(herstellerSchluessel(kopf));
    if (!m) return kopf;
    return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
  };

  // Stufe 2: Records ohne brauchbaren Namen nach der Mehrheit ihrer Spieltexte
  const stimmen = new Map(); // rec -> Map(schluessel -> {n, name, code})
  for (const it of items) {
    const x = it.rec ? nachRec.get(it.rec) : null;
    if (!x || x.lack || x.name || !brauchbarerName(it.kopf)) continue;
    const h = finde(it.kopf);
    const name = h ? h.name : freiName(it.kopf);
    const code = h ? h.code : x.rec;
    const s = stimmen.get(x.rec) || new Map();
    const k = herstellerSchluessel(name);
    const e = s.get(k) || { n: 0, name, code };
    e.n++;
    s.set(k, e);
    stimmen.set(x.rec, s);
  }
  for (const [rec, s] of stimmen) {
    const sieger = [...s.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))[0];
    const x = nachRec.get(rec);
    x.konsens = { name: sieger.name, code: sieger.code, stimmen: sieger.n, von: [...s.values()].reduce((a, b) => a + b.n, 0) };
  }
  // Mehrheitsnamen, die keinen bekannten Hersteller treffen, werden selbst bekannt (FSKI).
  // Tragen mehrere namenlose Records denselben solchen Namen, bekommen alle das
  // Kuerzel des meistgenutzten (Review #509) — sonst hinge das Kuerzel davon ab,
  // ob ein Item eine Kopfzeile hat.
  const eigene = new Map(); // Schluessel des Mehrheitsnamens -> Records
  for (const x of nachRec.values()) {
    if (!x.konsens || x.konsens.code !== x.rec) continue;
    const k = herstellerSchluessel(x.konsens.name);
    if (!eigene.has(k)) eigene.set(k, []);
    eigene.get(k).push(x);
  }
  for (const xs of eigene.values()) {
    const code = [...xs].sort(meistgenutzt)[0].rec;
    for (const x of xs) x.konsens.code = code;
  }
  for (const x of [...eigene.values()].flat()) {
    const h = { name: x.konsens.name, code: x.konsens.code };
    const k = herstellerSchluessel(h.name);
    if (!index.has(k)) index.set(k, h);
    const kr = herstellerSchluessel(x.rec);
    if (!index.has(kr)) index.set(kr, h);
    if (x.code && !index.has(herstellerSchluessel(x.code))) index.set(herstellerSchluessel(x.code), h);
  }

  const fuerItem = (rec, kopfRoh) => {
    const kopf = brauchbarerName(kopfRoh) ? kopfRoh.trim() : null;
    const x = rec ? nachRec.get(rec) : null;
    const h = kopf ? finde(kopf) : null;
    // Kuerzel: je Name EIN Vertreter, auch fuer Geschwister-Records
    // (CRLF_Medgun -> CRLF, Microtech -> MITE, XIAN -> XNAA). So gilt im
    // Katalog streng „ein Name, ein Kuerzel“, und verify:hersteller braucht
    // keine Ausnahmenliste.
    if (h) return { name: h.name, code: h.code, quelle: 'spieltext' };
    if (x?.lack) return null;
    if (x?.name) return { name: x.name, code: vertreter(x.name) ?? x.rec, quelle: x.quelle };
    if (x?.konsens) return { name: x.konsens.name, code: x.konsens.code, quelle: 'mehrheit-spieltext' };
    if (kopf) return { name: freiName(kopf), code: null, quelle: 'spieltext-frei' };
    return null;
  };

  const verzeichnis = [];
  for (const x of nachRec.values()) {
    if (x.lack) continue;
    const name = x.name ?? x.konsens?.name ?? null;
    if (!name) continue;
    // kuerzel: das Kuerzel, das jedes Item dieses Namens im Katalog traegt (wie fuerItem)
    const kuerzel = x.name ? vertreter(x.name) ?? x.rec : x.konsens.code;
    verzeichnis.push({ rec: x.rec, code: x.code || null, name, kuerzel, quelle: x.name ? x.quelle : 'mehrheit-spieltext' });
  }
  verzeichnis.sort((a, b) => a.rec.localeCompare(b.rec));
  return { fuerItem, records: nachRec, verzeichnis, finde };
}

/**
 * Koepfe, die ein Item von einem gleichnamigen ANDEREN Gegenstand geerbt hat.
 *
 * Gleicher Name, gleiche Groesse, wortgleicher Text, aber verschiedene
 * Hersteller-Records UND verschiedene Werte: dann ist der Text kopiert, und
 * sein Kopf belegt fuer diese Items nichts. Beispiel CL 13220821: der
 * Raketenwerfer „Jericho XL“ von Firestorm (rpod_s3_fski_9x_s3, 9 S3-Raketen)
 * traegt Wort fuer Wort den Text des Hurston-Werfers (18 S1-Raketen,
 * „Manufacturer: Hurston Dynamics“). Gleiche Werte heissen dagegen dasselbe
 * Produkt in Fassungen fuer verschiedene Schiffe („MSD-683 Missile Rack“ von
 * Behring unter den Records ANVL, ESPR und BEHR) — dort gilt der Kopf.
 *
 * @param {{name:string, size?:(number|null), text?:(string|null), rec?:(string|null), werte?:string}[]} items
 * @returns {Set<number>} Indizes der Items, deren Kopf nicht zaehlt
 */
export function kopierteKoepfe(items) {
  const gruppen = new Map();
  items.forEach((it, i) => {
    if (!it?.text || !it.rec) return;
    const k = `${String(it.name || '').toLowerCase().trim()}|${it.size ?? '-'}|${it.text}`;
    if (!gruppen.has(k)) gruppen.set(k, []);
    gruppen.get(k).push(i);
  });
  const out = new Set();
  for (const idx of gruppen.values()) {
    if (idx.length < 2) continue;
    const recs = new Set(idx.map((i) => items[i].rec));
    const werte = new Set(idx.map((i) => items[i].werte ?? ''));
    if (recs.size > 1 && werte.size > 1) for (const i of idx) out.add(i);
  }
  return out;
}

/**
 * Hersteller einer Lackierung = Hersteller ihres Schiffs.
 *
 * @param {object} item   Katalog-Eintrag ({ name, game: { guid, guidAliases, manufacturer, manufacturerCode } })
 * @param {object} ctx
 * @param {Map<string, string[]>} ctx.schiffeNachLack   Lack-guid -> Fahrzeug-Ids (src/data/ship-paints.json)
 * @param {Map<string, {id:string, name:string, manufacturer:string, makerCode?:string}>} ctx.fahrzeuge
 * @param {{rec:string, code:(string|null), name:string}[]} ctx.verzeichnis  Herstellerverzeichnis des Katalogs
 * @returns {{name:string, code:(string|null), quelle:string, schiff?:string}|null}
 */
export function lackHersteller(item, ctx) {
  const g = item.game || {};
  const marke = markeNachFahrzeug(ctx.verzeichnis);
  const herstellerVon = (ids, quelle) => {
    const m = new Map();
    for (const id of ids) {
      const f = ctx.fahrzeuge.get(id);
      if (!f?.manufacturer) continue;
      const h = marke(f);
      if (!m.has(h.name)) m.set(h.name, { ...h, quelle, schiff: f.id });
    }
    return m;
  };
  // 1. Zuordnung Lack -> Schiff aus den Spieldaten. Gehoert der Lack zu Schiffen
  //    verschiedener Hersteller, duerfen die Rueckfaelle nur einen davon
  //    liefern (oder keinen), nie einen dritten (Review #509).
  const ids = new Set();
  for (const guid of [g.guid, ...(g.guidAliases || [])]) for (const id of ctx.schiffeNachLack.get(guid) || []) ids.add(id);
  let erlaubt = null;
  if (ids.size) {
    const m = herstellerVon(ids, 'schiff');
    if (m.size === 1) return [...m.values()][0];
    if (m.size > 1) erlaubt = new Set([...m.keys()].map(herstellerSchluessel));
  }
  const zulassen = (h) => (h && (!erlaubt || erlaubt.has(herstellerSchluessel(h.name))) ? h : null);
  // 2. Schiffsname vorn im Namen der Lackierung: der ganze Name („890 Jump
  //    Skyline Livery“), sein erstes Wort („Avenger Copernicus“ zu „Avenger
  //    Titan“) oder sein letztes („Centurion Ice Storm“ zu „HM6 Centurion“).
  //    Gilt nur, wenn alle Treffer denselben Hersteller haben.
  const n = String(item.name || '').toLowerCase();
  const vorn = [];
  for (const f of ctx.fahrzeuge.values()) {
    const fn = String(f.name || '').toLowerCase().trim();
    if (!fn) continue;
    const woerter = fn.split(/\s+/);
    const kandidaten = [fn, woerter[0], woerter[woerter.length - 1]].filter((w, i) => i === 0 || w.length >= 4);
    if (kandidaten.some((w) => n.startsWith(w + ' '))) vorn.push(f.id);
  }
  if (vorn.length) { const m = herstellerVon(vorn, 'schiffsname'); const h = m.size === 1 ? zulassen([...m.values()][0]) : null; if (h) return h; }
  // 3. ein echter Hersteller-Record (kein Lack-Logo) bleibt stehen
  if (g.manufacturer && g.manufacturerCode && !istLackLogo(g.manufacturerCode)) return zulassen({ name: g.manufacturer, code: g.manufacturerCode, quelle: 'record' });
  return null;
}

/** Fahrzeug-Hersteller -> Name, wie ihn der Item-Katalog fuehrt (MISC: „&“ statt „and“, BANU: „Banu“). */
export function markeNachFahrzeug(verzeichnis) {
  const nachName = new Map(), nachCode = new Map();
  for (const v of verzeichnis || []) {
    if (!nachName.has(herstellerSchluessel(v.name))) nachName.set(herstellerSchluessel(v.name), v);
    for (const c of [v.rec, v.code]) if (c && !nachCode.has(c.toLowerCase())) nachCode.set(c.toLowerCase(), v);
  }
  return (f) => {
    const v = nachName.get(herstellerSchluessel(f.manufacturer)) ?? (f.makerCode ? nachCode.get(String(f.makerCode).toLowerCase()) : null);
    return v ? { name: v.name, code: v.kuerzel ?? v.rec } : { name: f.manufacturer, code: f.makerCode || null };
  };
}
