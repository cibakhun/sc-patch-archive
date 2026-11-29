// Große Stücke einer Halle beim Bau teilen (Paket P3 der zweiten
// Hangar-Leistungsrunde, 28.11.2026).
//
// Die Halle kommt nach Material zusammengelegt (join im Bau): ein Stück je
// Material und Netz. In der XL-Halle wurden daraus zwei Riesen, 527.545 und
// 449.422 Dreiecke, 3,7 und 3,3 MB Draco. Der Viewer entpackt jedes Stück
// in einem Worker (Entpacker in assets/hangar-viewer.js); ein Stück ab
// ENTPACKER.gross (1 MiB) nimmt seinen Worker aus dem Pool, und der
// Speicher eines Workers wächst mit dem größten Stück, das er je hatte.
// Die zwei Riesen liefen so je auf einem Kern, während die anderen drei
// längst fertig waren.
//
// Geteilt wird nach Lage: Die Dreiecke eines Stücks werden nach ihrem
// Schwerpunkt entlang der längsten Achse halbiert, bis kein Teil mehr als
// TEIL_DREIECKE trägt. Jedes Teil wird eine eigene Primitive desselben
// Netzes mit demselben Material; three.js zeichnet sie als Geschwister.
//
// Die Falle (verify:hangar-hall [6], 08.10.2026): Draco rundet die Lage
// jeder Primitive auf ihr EIGENES Raster (Ursprung und Kante aus ihrem
// Quader). Zwei Teile, die sich eine Kante teilen, rundeten dieselbe Ecke
// verschieden, die Kante klaffte, und durch den Spalt schien der helle
// Hintergrund (gepunktete Linien an den Paneelkanten). In den Riesen der
// XL-Halle liegen 455.875 von 831.177 Ecken genau auf einer Ecke eines
// anderen Bauteils; jeder Schnitt ginge durch solche Kanten. Darum packt
// jedes Teil mit dem Raster des GANZEN Stücks (scripts/lib/draco-raster.mjs):
// Ursprung und Kante des ungeteilten Stücks, für die Lage und jede andere
// Fließkomma-Eigenschaft außer den Normalen (die Draco über ein Oktaeder
// packt, ohne Quader). Entpackt liegt jede Ecke aller Teile auf demselben
// Raster, eine geteilte Ecke also in beiden Teilen gleich. Im Bau am PC
// (29.11.2026, XL-Halle, fünf Stücke in 17 Teile) waren 283 von 284
// Materialien bitgleich mit einem Kontrollbau ohne Teilung, darunter vier
// der fünf geteilten Stücke; im fünften lag die Lage bis 1,9 µm daneben
// (Rasterschritt 1,1 mm), weil Draco einen vorgegebenen Ursprung nur mit
// sechs Nachkommastellen übernimmt.
//
// extras je Teil: { teil: [i, n], stueck: <Nummer im Bau>, raster: { SEM:
// [min..., kante] } }. verify:hangar-hallen [8] prüft daran am
// ausgelieferten Modell, dass jedes Teil auf dem Raster seines Stücks liegt
// und das Raster der Quader des ganzen Stücks ist.
import { Primitive } from '@gltf-transform/core';

export const TEIL_DREIECKE = 100_000;

// Draco rechnet die Kante aus dem größten Abstand über alle Komponenten
// (AttributeQuantizationTransform::ComputeParameters); 0 wird 1. Nur die
// Ecken, die ein Dreieck nennt: Ungenannte packt Draco nicht mit (weld im
// Bau räumt sie vorher ab), sie zählten also auch ungeteilt nicht.
function rasterVon(arr, size, genannt) {
  const min = new Array(size).fill(Infinity), max = new Array(size).fill(-Infinity);
  for (let e = 0; e < genannt.length; e++) if (genannt[e]) for (let k = 0; k < size; k++) {
    const v = arr[e * size + k];
    if (v < min[k]) min[k] = v;
    if (v > max[k]) max[k] = v;
  }
  let kante = 0;
  for (let k = 0; k < size; k++) kante = Math.max(kante, max[k] - min[k]);
  return { min, kante: kante > 0 ? kante : 1 };
}

// Dreiecke eines Stücks in n Gruppen, nach Schwerpunkt halbiert
function gruppen(pos, idx, n) {
  const tris = idx.length / 3;
  const c = new Float64Array(tris * 3);
  for (let t = 0; t < tris; t++) for (let k = 0; k < 3; k++) {
    c[t * 3 + k] = (pos[idx[t * 3] * 3 + k] + pos[idx[t * 3 + 1] * 3 + k] + pos[idx[t * 3 + 2] * 3 + k]) / 3;
  }
  const aus = [];
  const teile = (liste, m) => {
    if (m <= 1) { aus.push(liste.sort((a, b) => a - b)); return; }
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const t of liste) for (let k = 0; k < 3; k++) {
      const v = c[t * 3 + k];
      if (v < lo[k]) lo[k] = v;
      if (v > hi[k]) hi[k] = v;
    }
    const achse = [0, 1, 2].reduce((a, k) => (hi[k] - lo[k] > hi[a] - lo[a] ? k : a), 0);
    liste.sort((a, b) => c[a * 3 + achse] - c[b * 3 + achse] || a - b);
    const links = Math.floor(m / 2);
    const schnitt = Math.round((liste.length * links) / m);
    teile(liste.slice(0, schnitt), links);
    teile(liste.slice(schnitt), m - links);
  };
  teile(Array.from({ length: tris }, (_, t) => t), n);
  return aus;
}

// Ein Teil als neue Primitive: nur die Ecken, die seine Dreiecke nennen
function teilPrimitive(doc, prim, idx, liste) {
  const neu = doc.createPrimitive().setMode(prim.getMode()).setMaterial(prim.getMaterial());
  const ecken = new Int32Array(prim.getAttribute('POSITION').getCount()).fill(-1);
  const alt = [];
  for (const t of liste) for (let j = 0; j < 3; j++) {
    const v = idx[t * 3 + j];
    if (ecken[v] < 0) { ecken[v] = alt.length; alt.push(v); }
  }
  const buffer = prim.getAttribute('POSITION').getBuffer();
  for (const sem of prim.listSemantics()) {
    const a = prim.getAttribute(sem);
    const size = a.getElementSize(), quelle = a.getArray();
    const ziel = new quelle.constructor(alt.length * size);
    for (let i = 0; i < alt.length; i++) for (let k = 0; k < size; k++) ziel[i * size + k] = quelle[alt[i] * size + k];
    neu.setAttribute(sem, doc.createAccessor().setType(a.getType()).setArray(ziel).setNormalized(a.getNormalized()).setBuffer(buffer));
  }
  const I = alt.length > 65535 ? Uint32Array : Uint16Array;
  const ni = new I(liste.length * 3);
  liste.forEach((t, n) => { for (let j = 0; j < 3; j++) ni[n * 3 + j] = ecken[idx[t * 3 + j]]; });
  neu.setIndices(doc.createAccessor().setType('SCALAR').setArray(ni).setBuffer(buffer));
  return neu;
}

// Teilt jedes Stück über `max` Dreiecken. Gibt je Teil das Raster seines
// Stücks zurück (Map Primitive -> { SEM: { min, kante } }), für
// rasterAnmelden in scripts/lib/draco-raster.mjs, und eine Selbstauskunft.
export function teileStuecke(doc, { max = TEIL_DREIECKE } = {}) {
  const raster = new Map();
  const stuecke = [];
  let nummer = 0;
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const idxA = prim.getIndices();
    if (!idxA || prim.getMode() !== Primitive.Mode.TRIANGLES) continue;
    const idx = idxA.getArray();
    const tris = idx.length / 3;
    if (tris <= max) continue;
    const n = Math.ceil(tris / max);
    const genannt = new Uint8Array(prim.getAttribute('POSITION').getCount());
    for (const v of idx) genannt[v] = 1;
    const r = {};
    for (const sem of prim.listSemantics()) {
      const a = prim.getAttribute(sem);
      // Normalen packt Draco über ein Oktaeder, ganze Zahlen gar nicht
      if (sem === 'NORMAL' || !(a.getArray() instanceof Float32Array)) continue;
      r[sem] = rasterVon(a.getArray(), a.getElementSize(), genannt);
    }
    const pos = prim.getAttribute('POSITION').getArray();
    const liste = gruppen(pos, idx, n);
    const stueck = nummer++;
    const teile = liste.map((l, i) => {
      const t = teilPrimitive(doc, prim, idx, l);
      t.setExtras({ ...prim.getExtras(), teil: [i, n], stueck, raster: Object.fromEntries(Object.entries(r).map(([s, v]) => [s, [...v.min, v.kante]])) });
      raster.set(t, r);
      mesh.addPrimitive(t);
      return l.length;
    });
    stuecke.push({ material: prim.getMaterial()?.getName() ?? '', dreiecke: tris, teile });
    mesh.removePrimitive(prim);
    const alt = [prim.getIndices(), ...prim.listAttributes()];
    prim.dispose();
    for (const a of alt) if (a && a.listParents().every((p) => p === doc.getRoot())) a.dispose();
  }
  return { raster, stuecke, teile: raster.size, groesstes: Math.max(0, ...stuecke.flatMap((s) => s.teile)) };
}
