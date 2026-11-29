// Große Stücke einer Halle teilen (scripts/lib/hall-teile.mjs) und jedes Teil
// mit dem Raster des ganzen Stücks packen (scripts/lib/draco-raster.mjs),
// Paket P3 der zweiten Hangar-Leistungsrunde (29.11.2026). Der Bau der Hallen
// läuft nur, wo die Spieldateien liegen; dieser Test fährt dieselbe Kette an
// einer erzeugten Fläche: teilen, Draco wie im Bau (weld, dann das Raster
// anmelden), schreiben, lesen. Die Falle aus verify:hangar-hall [6]: packt
// jedes Teil auf sein eigenes Raster, liegt eine Ecke, die zwei Teile sich
// teilen, in beiden verschieden, und die Kante klafft. Die Gegenprobe ohne
// angemeldetes Raster muss genau das zeigen, sonst prüfte der Test nichts.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { draco } from '@gltf-transform/functions';
import draco3d from 'draco3d';
import { teileStuecke } from '../../scripts/lib/hall-teile.mjs';
import { rasterEncoder, rasterAnmelden, gepackt } from '../../scripts/lib/draco-raster.mjs';

const N = 60; // 60 × 60 Felder, 7200 Dreiecke, Ecken geteilt
const MAX = 1000;

function flaeche() {
  const doc = new Document();
  const buf = doc.createBuffer();
  const pos = new Float32Array((N + 1) * (N + 1) * 3), uv = new Float32Array((N + 1) * (N + 1) * 2);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const e = j * (N + 1) + i;
    // fernab vom Ursprung und leicht gewellt, wie ein Hallenteil
    pos.set([103.217 + i * 0.6173, 2.41 + Math.sin(i * 0.37) * Math.cos(j * 0.21) * 0.8, -41.9 + j * 0.5911], e * 3);
    uv.set([i / N * 3.7, j / N * 2.2], e * 2);
  }
  const idx = new Uint16Array(N * N * 6);
  let k = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    idx.set([a, c, b, b, c, d], k); k += 6;
  }
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(buf))
    .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buf))
    .setMaterial(doc.createMaterial('platte'));
  const mesh = doc.createMesh('stueck').addPrimitive(prim);
  doc.createScene().addChild(doc.createNode('n').setMesh(mesh));
  return doc;
}

async function bau({ raster }) {
  const doc = flaeche();
  const t = teileStuecke(doc, { max: MAX });
  await doc.transform(draco({ method: 'edgebreaker', quantizePosition: 16, quantizeTexcoord: 12 }));
  const soll = raster ? rasterAnmelden(t.raster) : 0;
  doc.createExtension(KHRDracoMeshCompression).setRequired(true);
  const io = new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({
    'draco3d.encoder': rasterEncoder(await draco3d.createEncoderModule()),
    'draco3d.decoder': await draco3d.createDecoderModule(),
  });
  const glb = await io.writeBinary(doc);
  const ist = gepackt();
  const zurueck = await io.readBinary(glb);
  return { t, soll, ist, prims: zurueck.getRoot().listMeshes()[0].listPrimitives() };
}

// Ecken, die mehr als ein Teil trägt, nach ihrer ursprünglichen Lage (auf 1 mm): wie viele liegen entpackt verschieden?
function geteilteEcken(prims) {
  const lagen = new Map(); // Schlüssel -> Set der entpackten Lagen, Teile
  prims.forEach((p, ti) => {
    const a = p.getAttribute('POSITION').getArray();
    for (let e = 0; e < a.length / 3; e++) {
      const x = a[e * 3], y = a[e * 3 + 1], z = a[e * 3 + 2];
      const k = `${Math.round(x * 1000)},${Math.round(z * 1000)}`;
      const m = lagen.get(k) ?? lagen.set(k, { teile: new Set(), lagen: new Set() }).get(k);
      m.teile.add(ti); m.lagen.add(`${x},${y},${z}`);
    }
  });
  let geteilt = 0, klafft = 0;
  for (const m of lagen.values()) if (m.teile.size > 1) { geteilt++; if (m.lagen.size > 1) klafft++; }
  return { geteilt, klafft };
}

describe('Teile eines Hallenstücks', () => {
  test('teilt nach Lage in Teile bis MAX Dreiecke, ohne ein Dreieck zu verlieren', () => {
    const doc = flaeche();
    const t = teileStuecke(doc, { max: MAX });
    const prims = doc.getRoot().listMeshes()[0].listPrimitives();
    assert.equal(prims.length, Math.ceil((N * N * 2) / MAX));
    assert.equal(t.teile, prims.length);
    assert.equal(t.stuecke.length, 1);
    const dreiecke = prims.map((p) => p.getIndices().getCount() / 3);
    assert.equal(dreiecke.reduce((a, b) => a + b, 0), N * N * 2);
    assert.ok(Math.max(...dreiecke) <= MAX, `größtes Teil ${Math.max(...dreiecke)}`);
    assert.equal(t.groesstes, Math.max(...dreiecke));
    for (const [i, p] of prims.entries()) {
      const x = p.getExtras();
      assert.deepEqual(x.teil, [i, prims.length]);
      assert.equal(x.stueck, 0);
      assert.equal(p.getMaterial().getName(), 'platte');
      // Raster der Lage: Ursprung und Kante des ganzen Stücks, für alle Teile gleich
      assert.deepEqual(x.raster, prims[0].getExtras().raster);
      assert.equal(x.raster.POSITION.length, 4);
      assert.ok(Math.abs(x.raster.POSITION[0] - 103.217) < 1e-4 && Math.abs(x.raster.POSITION[2] + 41.9) < 1e-4);
    }
  });

  test('ein Stück unter MAX bleibt, wie es ist', () => {
    const doc = flaeche();
    const t = teileStuecke(doc, { max: N * N * 2 });
    assert.equal(t.teile, 0);
    assert.equal(doc.getRoot().listMeshes()[0].listPrimitives().length, 1);
  });

  test('mit dem Raster des Stücks liegt jede geteilte Ecke in allen Teilen gleich', async () => {
    const { soll, ist, prims } = await bau({ raster: true });
    assert.equal(soll, prims.length * 2, 'POSITION und TEXCOORD_0 je Teil angemeldet');
    assert.equal(ist, soll, 'jede angemeldete Eigenschaft ging über den Mantel');
    const { geteilt, klafft } = geteilteEcken(prims);
    assert.ok(geteilt > 100, `nur ${geteilt} Ecken in mehr als einem Teil — die Probe liefe leer`);
    assert.equal(klafft, 0, `${klafft} von ${geteilt} geteilten Ecken liegen in den Teilen verschieden`);
  });

  test('Gegenprobe: ohne angemeldetes Raster klaffen die Kanten zwischen den Teilen', async () => {
    const { soll, ist, prims } = await bau({ raster: false });
    assert.equal(soll, 0);
    assert.equal(ist, 0, 'ohne Anmeldung packt der Mantel nichts um');
    const { geteilt, klafft } = geteilteEcken(prims);
    assert.ok(klafft > geteilt / 10, `nur ${klafft} von ${geteilt} geteilten Ecken verschieden — die Falle ist nicht mehr nachzustellen`);
  });
});
