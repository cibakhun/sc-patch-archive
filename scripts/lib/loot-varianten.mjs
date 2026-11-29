// loot-varianten.mjs — Welche Teile einer Loot-Belegung kann das Spiel an
// einem Ort wirklich waehlen, und welche Items laesst ein Slot zu?
//
// Reine Regeln ohne Zugriff auf die Spieldateien, damit sie sich an kleinen
// Beispielen pruefen lassen (tests/e2e/loot-varianten.test.js).
// scripts/datamine-loot.mjs liest die Daten und ruft sie auf.
//
// Varianten: Eine Belegung mit Varianten (SubHarvestableMultiConfigRecord mit
// taggedConfigs) ist ein Katalog. Das Spiel fuellt je Spawnpunkt nur eine
// Variante, deren tagList ganz in den Tags des Punktes steht; passt keine,
// gilt die Grundbelegung (defaultConfig), und ohne sie entsteht dort nichts.
// Passen mehrere, zaehlt nur die spezifischste.
//
// Grundsatz: gezeigt wird nur, was unter jeder offenen Lesart gilt. Eine
// fehlende Zeile ist eine Luecke, eine falsche ein Fehler.
//
// Tag-Vergleich: Ob das Spiel einen Tag exakt oder samt seinen Unter-Tags
// vergleicht, ist nicht belegt. Es gilt die vorsichtige Lesart, die eher eine
// Zeile zu wenig zeigt als eine falsche: positive Tags gelten exakt, negative
// schliessen auch ihre Unter-Tags aus.

import { createHash } from 'node:crypto';

const refId = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v.__ref ?? null : null);
const tagIds = (arr) => (arr || []).map(refId).filter(Boolean);

/** Die Tags samt allen Vorfahren im Tag-Baum. elternVon: Map(tag -> Eltern-Tag). */
export function mitVorfahren(tags, elternVon) {
  const out = new Set();
  for (let t of tags) {
    for (let guard = 0; t !== undefined && !out.has(t) && guard < 64; guard++) {
      out.add(t);
      t = elternVon.get(t);
    }
  }
  return out;
}

/**
 * Traegt ein Item (oder anderer Traeger) jeden positiven Tag und keinen
 * negativen? traeger = { tags: Set, huelle: Set } (huelle = mitVorfahren(tags)).
 * negativExakt: nur zum Nachmessen, wie viel die vorsichtige Lesart ausmacht.
 */
export function passtTags(traeger, positiv, negativ, { negativExakt = false } = {}) {
  for (const t of positiv) if (!traeger.tags.has(t)) return false;
  const geprueft = negativExakt ? traeger.tags : traeger.huelle;
  for (const t of negativ) if (geprueft.has(t)) return false;
  return true;
}

/**
 * Welche Varianten waehlt mindestens einer der Spawnpunkte?
 * varianten = [{ tags: [tag…] }], punkte = Iterable<Set(tag)>.
 * Passen an einem Punkt mehrere, zaehlt nur die spezifischste (meiste Tags):
 * ob das Spiel dort die spezifischste oder irgendeine passende nimmt, ist
 * nicht belegt, und die spezifischste ist unter beiden Lesarten moeglich.
 * Gleich spezifische zaehlen alle (gleichstand = Zahl solcher Punkte).
 * ohneTreffer = Punkte, auf die keine passt (dort gilt die Grundbelegung,
 * falls es eine gibt).
 */
export function waehleVarianten(varianten, punkte) {
  const gewaehlt = new Set();
  let ohneTreffer = 0, gleichstand = 0;
  for (const p of punkte) {
    let beste = [], max = -1;
    varianten.forEach((v, i) => {
      if (!v.tags.every((t) => p.has(t))) return;
      if (v.tags.length > max) { max = v.tags.length; beste = [i]; } else if (v.tags.length === max) beste.push(i);
    });
    if (!beste.length) ohneTreffer++;
    if (beste.length > 1) gleichstand++;
    for (const i of beste) gewaehlt.add(i);
  }
  return { gewaehlt, ohneTreffer, gleichstand };
}

/**
 * Schluessel einer Belegung fuer ein Item: der Name der Belegung, wenn das Item
 * an allen ihren Himmelskoerpern entstehen kann; sonst ein abgeleiteter
 * "<Belegung>#<kennung>" fuer genau diese Koerper (die Kennung haengt nur an
 * der Koerper-Menge, gleiche Mengen teilen den Schluessel).
 * alle, teil: Iterable von Wurzeln wie "pyro/pyro1".
 */
export function belegungFuer(basis, alle, teil) {
  const a = new Set(alle);
  const t = [...new Set(teil)].sort();
  if (t.length === a.size && t.every((w) => a.has(w))) return basis;
  return `${basis}#${createHash('sha1').update(t.join('\n')).digest('hex').slice(0, 8)}`;
}

/** Die Belegung hinter einem Schluessel aus belegungFuer(). */
export const belegungBasis = (schluessel) => schluessel.split('#')[0];

/**
 * Den poolFilter eines Slots (lootConfig.lootConstraints.poolFilter) in eine
 * pruefbare Form bringen: null | { positiv, negativ } | { folge: [{ modus, filter }] }.
 * record(id) liefert einen gelesenen PoolFilterRecord ({ filter }).
 * Unbekannte Formen werfen: ein Filter, dessen Bedeutung niemand nachgemessen
 * hat, darf weder still alles noch still nichts durchlassen.
 */
export function poolFilterAus(dc, record) {
  if (dc == null) return null;
  const ausRecord = (id) => {
    const r = id ? record(id) : null;
    if (!r) throw new Error(`poolFilter: Verweis ${id ?? '(leer)'} fuehrt zu keinem PoolFilterRecord`);
    return poolFilterAus(r.filter, record);
  };
  // Der Slot nennt den PoolFilterRecord direkt; in einer Folge steht er als PoolFilter_RecordRef.
  if (refId(dc)) return ausRecord(refId(dc));
  switch (dc.__type) {
    case 'PoolFilter_RecordRef':
      return ausRecord(refId(dc.filterRecord));
    case 'PoolFilter_Tags':
      return { positiv: tagIds(dc.tagFilter?.positiveTags), negativ: tagIds(dc.tagFilter?.negativeTags) };
    case 'PoolFilter_Sequence': {
      const folge = (dc.filters || []).map((f) => {
        if (f?.mode !== 'Cumulative' && f?.mode !== 'Additive') throw new Error(`poolFilter: unbekannter Modus ${f?.mode} in „${f?.name}"`);
        return { modus: f.mode, filter: poolFilterAus(f.filter, record) };
      });
      // Eine Folge beginnt mit dem ganzen Pool; ein Additive-Schritt vorne
      // fuegte nichts hinzu, und ob das gemeint ist, ist nicht belegt.
      if (folge[0]?.modus === 'Additive') throw new Error('poolFilter: Folge beginnt mit Additive — Bedeutung nicht belegt');
      return { folge };
    }
    default:
      throw new Error(`poolFilter: Form ${dc.__type} ist nicht ausgewertet`);
  }
}

/** Laesst der Filter (aus poolFilterAus) das Item zu? Cumulative engt ein, Additive nimmt wieder auf. */
export function poolFilterLaesst(filter, traeger, regel) {
  if (!filter) return true;
  if (!filter.folge) return passtTags(traeger, filter.positiv, filter.negativ, regel);
  let ok = true;
  for (const s of filter.folge) {
    const f = poolFilterLaesst(s.filter, traeger, regel);
    ok = s.modus === 'Cumulative' ? ok && f : ok || f;
  }
  return ok;
}
