// Draco mit vorgegebenem Raster je Primitive (Paket P3, 28.11.2026).
//
// gltf-transform packt jede Primitive mit Draco auf ihr eigenes Raster
// (quantizationVolume 'mesh': Ursprung und Kante aus ihrem Quader) oder
// alle auf eines (ein Quader für alle). Die Teile eines geteilten
// Hallenstücks (scripts/lib/hall-teile.mjs) brauchen das Raster des ganzen
// Stücks, jedes Teil seines, und das kann gltf-transform nicht sagen.
//
// Darum ein Mantel um das Draco-Modul, den der Bau statt des Moduls
// anmeldet ('draco3d.encoder'): gltf-transform legt jede Eigenschaft über
// MeshBuilder.AddFloatAttribute(mesh, art, zahl, breite, feld) an und ruft
// danach ExpertEncoder.SetAttributeQuantization(id, bits). Ist das Feld
// (dasselbe Float32Array-Objekt, das der Accessor trägt) mit einem Raster
// angemeldet, wird daraus SetAttributeExplicitQuantization(id, bits,
// breite, min, kante): dieselbe Rechnung, die Draco sonst aus dem Quader
// des Teils machte, nur mit dem Quader des Stücks (Draco übernimmt Ursprung
// und Kante dabei mit sechs Nachkommastellen, gleich für alle Teile eines
// Stücks; in der XL-Halle lag die Lage dadurch bis 1,9 µm neben dem
// ungeteilten Bau, der Rasterschritt dort ist 1,1 mm). Alles andere läuft
// unverändert durch.
//
// rasterAnmelden erst NACH dem Schritt draco() des Baus aufrufen: draco()
// schweißt die Ecken vorher (weld), und das setzt neue Accessoren ein.
// Nach dem Schreiben sagt gepackt(), wie viele Eigenschaften mit
// vorgegebenem Raster gepackt wurden; der Bau vergleicht das mit der Zahl,
// die er angemeldet hat, damit ein neues gltf-transform, das anders packt,
// nicht still am Raster vorbeiläuft (verify:hangar-hallen [8] prüft
// das Ergebnis zusätzlich am ausgelieferten Modell).
const RASTER = new WeakMap();
let gepacktZahl = 0;

export function rasterEncoder(mod) {
  const jeNetz = new WeakMap(); // Draco-Mesh -> Map(Eigenschaft -> Raster)
  function MeshBuilder() {
    const b = new mod.MeshBuilder();
    const add = b.AddFloatAttribute;
    b.AddFloatAttribute = function (mesh, art, zahl, breite, feld) {
      const id = add.call(b, mesh, art, zahl, breite, feld);
      const r = RASTER.get(feld);
      if (r && id >= 0) {
        if (r.min.length !== breite) throw new Error(`Raster mit ${r.min.length} Komponenten für eine Eigenschaft mit ${breite}`);
        let m = jeNetz.get(mesh);
        if (!m) jeNetz.set(mesh, (m = new Map()));
        m.set(id, r);
      }
      return id;
    };
    return b;
  }
  function ExpertEncoder(mesh) {
    const e = new mod.ExpertEncoder(mesh);
    const q = e.SetAttributeQuantization;
    e.SetAttributeQuantization = function (id, bits) {
      const r = jeNetz.get(mesh)?.get(id);
      if (!r) return q.call(e, id, bits);
      gepacktZahl++;
      return e.SetAttributeExplicitQuantization(id, bits, r.min.length, r.min, r.kante);
    };
    return e;
  }
  return new Proxy(mod, {
    get(ziel, name) {
      if (name === 'MeshBuilder') return MeshBuilder;
      if (name === 'ExpertEncoder') return ExpertEncoder;
      return Reflect.get(ziel, name);
    },
  });
}

// raster: Map Primitive -> { SEMANTIK: { min: number[], kante } }.
// Gibt zurück, wie viele Eigenschaften angemeldet wurden.
export function rasterAnmelden(raster) {
  let n = 0;
  for (const [prim, r] of raster) for (const [sem, v] of Object.entries(r)) {
    const a = prim.getAttribute(sem);
    if (!a) throw new Error(`Teil ohne ${sem}: das Raster seines Stücks greift nicht`);
    RASTER.set(a.getArray(), v);
    n++;
  }
  return n;
}

export function gepackt() {
  const n = gepacktZahl;
  gepacktZahl = 0;
  return n;
}
