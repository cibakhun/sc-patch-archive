// Volles Texturbudget für die großen Schiffe (Paket Q1 der zweiten
// Hangar-Runde, Krisz 28.11.2026: „mach alle“).
//
// build-hangar-alle.mjs hält jedes Schiff unter 16 MB (GLB plus neu in der
// Bildablage) und senkt dafür Stufe um Stufe: Innenraum weg, Farbkarten
// 512 px, WebP-Qualität 72, stärker dezimiert. Diese sieben großen Schiffe
// standen so auf 512 px und Qualität 72, die Polaris auf 256 px. Aus der
// Nähe sah man das an der Polaris als Matsch auf dem größten Rumpf der
// Halle.
//
// Jetzt baut build-hangar-alle.mjs sie in genau einer Stufe: ohne Innenraum,
// Farbkarten bis zu den vollen 1.024 px, WebP-Qualität wie jedes andere
// Schiff. Größer werden dadurch die Farbkarten der Polaris (81 mit
// 1.024 px) und je eine der beiden Ironclads; die Quellen von Idris-M,
// Idris-P, Perseus und Centaurus tragen höchstens 512 px, bei ihnen bringt
// das volle Budget die Qualität 82 statt 72 (gemessen am Bau vom
// 29.11.2026). Die Geometrie bleibt, wie sie war: der Wert je Schiff sind
// die Schalter, mit denen es zuletzt gebaut wurde (Polaris und Perseus
// weiter stärker dezimiert, HANGAR_SHIP_ERR). Mehr Dreiecke für die stark
// gekürzten Schiffe sind ein eigenes Paket (Q3).
//
// verify-hangar-ktx [9] prüft am Artefakt je Schiff die Farbkarten in der
// Kante dieses Baus (VOLL_KANTE dort).
export const VOLL_TEX = {
  'rsi-polaris': { HANGAR_SHIP_ERR: '1' },
  'aegs-idris-m': {},
  'aegs-idris-p': {},
  'rsi-perseus': { HANGAR_SHIP_ERR: '1' },
  'drak-ironclad': {},
  'drak-ironclad-assault': {},
  'rsi-constellation-mk5-centaurus': {},
};
