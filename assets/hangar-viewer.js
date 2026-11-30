// Hangar-Bühne: EIN Schiff steht auf einer Landeplattform in einer belebten
// Halle, der Besucher dreht es frei und wechselt über das Karussell der
// Seite (components/hangar/HangarPage.astro, Szene in HangarApp.astro). Gegenstück zu holo-viewer.js:
// dieselben Modelle (/holo/*.glb, Draco), hier aber lackiert, unter
// Hallenlicht, umgeben von Arbeitern, Gerät und einem Tor zum All.
//
// MASSSTAB: alles in Metern. Die Modelle sind es von Haus aus (Gladius
// ~20 m, Polaris ~180 m), Menschen und Gerät haben echte Größe. Nur die
// HALLE wächst mit dem Schiff (Faktor S), damit eine Idris nicht in einer
// Jägergarage steht — ein Arbeiter neben ihr ist dann so klein, wie er wäre.
//
// LACK: Schiffe mit eigener Web-Fassung (/hangar/ships/*.glb, gebaut von
// scripts/build-hangar-assets.mjs) tragen den echten Werkslack samt Decals.
// Alle übrigen kommen als reine Geometrie (/holo/*.glb); ihr Lack entsteht
// im Shader aus der Lage im Modell (Objektraum, Meter): Herstellerfarben
// zweifarbig nach Höhe, Plattenfugen triplanar, Schmutz und blanke Stellen
// aus Rauschen. Wählbare Lackierungen tauschen nur Uniforms — beim echten
// Lack legt sich der Shader-Lack über den Rumpf, Glas und Decals bleiben.
//
// HALLE: liegt eine echte Halle vor (opts.hall), ersetzt sie nach dem Laden
// die gebaute Halle; bis dahin (und wenn sie scheitert) steht die gebaute.
// hall.id wählt in HALL_DROP die Spielteile, die der Viewer beim Laden aus
// der Halle schneidet (ohne id: keine). hall.furniture sind die Möbel als
// eigene Datei im selben Modellraum; das Telefon lädt sie nicht, dort bringt
// hall.patch nur Ergänzung und Füllung (siehe swapHallDetail). hall.lift ist
// der Schachtbausatz unter dem Schiffsfeld (HALL_SHAFT) samt Lampenliste.
// hall.workshop bringt Gerät und Boden-Decals aus anderen Spielhallen samt
// deren Anordnung um das Landefeld (placeWorkshop).
//
// CREW: liegt ein Crew-Modell vor (opts.crew), stehen echte Figuren statt
// der gebauten Arbeiter an den Arbeitsplätzen.
//
// FAHRWERK: opts.gear nennt je Modelldatei (Pfad ohne ?v=) die
// Aufstandspunkte { contacts: [[x, y, z] …] } oder, ohne Fahrwerk, die Höhe
// { ground }; das Schiff steht dann darauf statt auf dem tiefsten Punkt
// seines Hüllquaders (standOn).
//
// BILDER: Schiffe im Werkslack und die Hallen fester Größe holen ihre Bilder
// aus der gemeinsamen Ablage /hangar/tex/ (embeddedImages); opts.texBytes
// nennt je Modelldatei (Pfad ohne ?v=) ihre Summe, damit der Ladebalken sie
// mitzählt (shipTex, hallTex).
// Am PC kommt jedes Bild aus seinem komprimierten Zwilling unter
// /hangar/ktx/ (KTX_BAU), am Telefon aus dessen kleiner Fassung unter
// /hangar/ktx-klein/ (KTX_KLEIN); opts.bilder 'webp' stellt das ab.
//
// INNENRAUM: opts.interior nennt je Werkslack-Datei (Pfad ohne ?v=) den
// begehbaren Innenraum im selben Modellraum (url) und seine Lampen und
// Einstiegspunkte (meta, JSON { lights, spots }); enter() lädt beides.
//
// API:  initHangar(container, { reduceMotion, hall?: { id, url, room, floor?, bytes?, lights?, probes?, lite?: { url, bytes? }, furniture?: { url, bytes? }, patch?: { url, bytes? }, lift?: { url, json, bytes? }, workshop?: { url, json, bytes?, boden?: { url, bytes? } } }, crew?: { url }, gear?: { [pfad]: { contacts } | { ground } }, texBytes?: { [pfad]: bytes }, bilder?: 'webp', interior?: { [pfad]: { url, meta, bytes? } }, holo?: { module }, sound?: false }) -> Promise<{
//         show(url, { maker, tex? }) -> Promise<void>, setLivery(key), fit([{ port, item, url }]) -> Promise<n>,
//         paint({ cols, base } | null) -> n, setSound(on), sound() -> { on, can },
//         resetView(), onProgress(fn), dispose(),
//         project(points) -> [{ x, y, d } | null], focus(point | null), setCover(px), onFrame(fn),
//         enter() -> Promise<bool>, leave(), onWalk(fn),
//         station({ name, data } | null) -> bool, canStation() -> bool, onStation(fn) }>
// project/focus/setCover/onFrame sind die Naht zur Oberfläche um die Szene
// (Hardpoint-Marker der Ausstattungs-Tabs, src/components/hangar/): Punkte im
// Modellraum der .glb, siehe .planning/notes/hangar-naht.md.
// three.js liegt selbst gehostet unter /vendor/three (Import-Map der Seite).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// three r185 fragt in setProgram `object.colorTexture`, BatchedMesh führt
// seine Farbkarte aber als `_colorsTexture`. `undefined !== null` gilt immer:
// Für jedes BatchedMesh ohne eigene Farben (hier alle: Wartungsplatz,
// Hallendeko, Schachttor) suchte der Renderer bei JEDEM Zeichnen das
// Shaderprogramm neu (Parameter sammeln, Schlüssel bauen), 91 Mal je Bild auf
// der hohen Stufe (13.11.2026, RTX 3070 Ti, Gladius). Der Name, den der
// Renderer fragt, zeigt hier auf die Karte, die BatchedMesh führt. Bringt
// eine spätere Fassung das Feld selbst mit, verdeckt es diesen Zugriff.
if (!('colorTexture' in THREE.BatchedMesh.prototype)) {
  Object.defineProperty(THREE.BatchedMesh.prototype, 'colorTexture', { configurable: true, get() { return this._colorsTexture; } });
}

// ─── Bildlook ─────────────────────────────────────────────────────────────
// 20.10.2026, Krisz: „besseres licht (nicht mehr, qualitativ besser also
// künstlerisch qualitativ) colorgrading“. Die Kurve bleibt ACES (three), so
// hell und so tief wie bisher: AgX (Blender) lief im Vergleich an derselben
// Rohaufnahme der Halle flau, die Tiefen grau, das Schiff blass. Darauf ein
// Look (LOOK) im wahrnehmungsnahen Raum (Gamma 2,2), wie ein Coloristen-Pass:
// Tiefen einen Hauch kühl, Lichter einen Hauch warm (warmes Hallenlicht,
// kalter Schacht), etwas mehr Sättigung in Tiefen und Mitten (Lack, Gelb der
// Geräte; zum Weiß hin aus, damit der helle Boden nicht gelb wird) und eine
// sanfte S-Kurve für Tiefe. Gestimmt an einer Rohaufnahme der Halle (Stufe
// hoch, Belichtung als Log-Bild) gegen das bisherige Bild: mittlere
// Helligkeit 0,468 → 0,462, Sättigung 0,016 → 0,038.
// Gilt für die Nachbearbeitung (OutputPass) und für die Stufen ohne sie
// (Tonabbildung im Material) gleich: three ruft CustomToneMapping.
// exposure: Faktor vor der Kurve (1 = toneMappingExposure allein);
// slope/offset/power wie ASC CDL je Kanal (R, G, B), sat Sättigung um die
// Helligkeit, curve Anteil der S-Kurve; shadow/high: Tönung der Tiefen und
// Lichter (Faktoren, nach der Abbildung), balance: Helligkeit (0..1), an der
// beide sich treffen. Alle neutral (1, 0, 1, 1, 0, 1, 1) ergibt genau ACES.
const LOOK = /* hall-look */ { "exposure": 1, "slope": [1.02, 1, 0.98], "offset": [-0.01, -0.005, 0.01], "power": [1, 1, 1], "sat": 1.2, "curve": 0.18, "shadow": [0.95, 1, 1.06], "high": [1.02, 1, 0.97], "balance": 0.35 } /* /hall-look */;
const v3 = (a) => `vec3( ${a.map((x) => Number(x).toFixed(4)).join(', ')} )`;
const f1 = (x) => Number(x).toFixed(4);
const LOOK_GLSL = /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
  color = ACESFilmicToneMapping( color * ${f1(LOOK.exposure)} );
  vec3 g = pow( color, vec3( 1.0 / 2.2 ) );
  g = pow( max( g * ${v3(LOOK.slope)} + ${v3(LOOK.offset)}, vec3( 0.0 ) ), ${v3(LOOK.power)} );
  float y = dot( g, vec3( 0.2126, 0.7152, 0.0722 ) ), w = clamp( ( y - 0.6 ) / 0.4, 0.0, 1.0 );
  g = y + ( 1.0 + ${f1(LOOK.sat - 1)} * ( 1.0 - w * w ) ) * ( g - y );
  g += ${f1(LOOK.curve)} * ( g * g * ( 3.0 - 2.0 * g ) - g );
  color = pow( clamp( g, 0.0, 1.0 ), vec3( 2.2 ) );
  y = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  return clamp( color * mix( ${v3(LOOK.shadow)}, ${v3(LOOK.high)}, smoothstep( 0.0, ${f1(2 * LOOK.balance)}, sqrt( y ) ) ), 0.0, 1.0 );
}`;
const LOOK_HOOK = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
const LOOK_ON = THREE.ShaderChunk.tonemapping_pars_fragment.includes(LOOK_HOOK);
if (LOOK_ON) THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(LOOK_HOOK, LOOK_GLSL);
else console.warn('[hangar] Bildlook: Einhängepunkt fehlt (three.js geändert?), ACES bleibt');

// Halle bei S = 1 (Schiff bis ~16 m Spannweite). Alle Hallenmaße unten
// beziehen sich auf diesen Grundriss; das Gerät rückt mit, bleibt aber
// in Originalgröße.
const PAD_R = 10;
const HALL_R = 34;
const HALL_H = 24;
// Das Schiff steht mit dem Bug zum Hallentor (Nordtor, -Z), wie im Spiel
// (Krisz am 23.10.2026: „schiff steht in falscher richtung“; bis dahin
// zeigte der Bug vom Tor weg zur Startansicht). SHIP_YAW dreht das Schiff
// als Ganzes um seine Mitte, der Wartungsplatz dreht mit; im Schiffsraum
// (Grundriss, layDienst) zeigt der Bug weiter nach +Z. Nur 0 oder π: Das
// Feld des Aufzugs ist ein Rechteck längs z.
const SHIP_YAW = Math.PI;
// Richtung, aus der die Kamera anfangs schaut: vorn rechts oben, also auf
// den Bug, mit dem Tor im Rücken. Das Tor der gebauten Halle liegt vorn
// links (DOOR_ANGLE), auch dort zeigt der Bug zu ihm.
const HOME_DIR = new THREE.Vector3(0.64, 0.22, -0.74).normalize();   // flach wie im Hangar-Menü des Spiels
const DOOR_ANGLE = Math.atan2(-HOME_DIR.x, HOME_DIR.z); // Winkel um Y, 0 = +Z
const DOOR_WIDTH = 1.15; // Bogenmaß der Toröffnung
// Aufzug (HALL_LIFT): Fahrzeiten ab und auf; Tiefe des Felds unten, in
// Modellmetern der Halle unter dem Schiffsboden. Im Schacht wird es mit der
// Tiefe dunkel, ab LIFT_DARK fast schwarz; die Leuchtstreifen des Felds und
// die Lichter am Schiff leuchten weiter.
const LIFT_DOWN_MS = 1900;
const LIFT_UP_MS = 2800;
const LIFT_DEPTH = 26;
const LIFT_DARK = 22;
const liftShade = (d) => 1 - 0.92 * THREE.MathUtils.smoothstep(d, 0.5, LIFT_DARK);
// Schachtlampen aus dem Spiel (HALL_SHAFT): Stärke der Spiellampen auf
// unsere Lichtskala, Einschalten bei Fahrtbeginn, Wirkung auf Schiff und
// Crew (deren Abdunkelung nimmt das Licht an ihrer Stelle zurück)
const PIT_GAIN = 30;
const PIT_FADE_MS = 300;
const PIT_SHIP = 1.5;
// Lichtregie im Schacht während der Fahrt (eigene Inszenierung auf den
// Spielteilen, Farben aus den Spiellampen). Kalt gegen die warme Halle:
// Dunst in der Farbe der Nebellampe des Spiels, der über der Plattform
// dicht liegt und nach oben ausdünnt, so verlieren sich die Wände zur
// Plattform hin; ein Grundlicht in zwei Farben (von oben ein Rest des
// Hallenlichts, von unten das Blau), damit Rippen und Kanten der fast
// schwarzen Wände ihre Form zeigen, dazu ein Kantenlicht; die Lampen des
// Schachts auf dem hellen Feld schwächer als auf den Wänden, damit die
// Plattform eine warme Bühne bleibt und nicht ausbrennt. Die orangen
// Warnlichter färben den Dunst im Takt, ein Lauflicht in ihrem Orange
// zieht knapp über der Plattform rundum die Wände entlang und fährt mit,
// die Fluter stehen als Lichtkegel im Dunst. Abgestimmt an Bildern der
// Fahrt (16.10.2026), steil von oben und schräg.
const SHAFT_HAZE = [0.227, 0.584, 1];
const SHAFT_SPILL = [0.5, 0.39, 0.28];   // Hallenlicht aus der Öffnung (warm)
const SHAFT_FILL = 2;            // Grundlicht auf die Wände
const SHAFT_FILL_FIELD = 0.08;   // davon auf das Feld
const SHAFT_FIELD = 0.55;        // Schachtlampen auf dem Feld (auf den Wänden 1)
const SHAFT_HAZE_K = 0.006;      // Dunst je Meter Blickweg, überall im Schacht
const SHAFT_HAZE_LAYER = 0.07;   // dazu je Meter in der Schicht über der Plattform
const SHAFT_HAZE_H = 8;          // Höhe dieser Schicht (auf 1/e)
const SHAFT_HAZE_MAX = 0.6;      // höchstens so viel Dunst
const SHAFT_HAZE_LUM = 0.08;     // Helligkeit des Dunsts (linear)
const SHAFT_HAZE_WARN = 0.03;    // Orange der Warnlichter im Dunst, im Takt
const SHAFT_RIM = 0.03;          // Kantenlicht der Wände (Dunst gespiegelt)
const SHAFT_RUN = [1, 0.171, 0]; // Lauflicht: Farbe der Warnlampen
const SHAFT_RUN_GAIN = 9;
const SHAFT_RUN_SPEED = 16;      // m/s rundum
const SHAFT_RUN_GAP = 12;        // m zwischen den Lichtpunkten
const SHAFT_BEAM = 0.09;         // Lichtkegel der Fluter
const SHAFT_TINT = [0.82, 0.92, 1.06];   // Schiff und Crew tief im Schacht: kühler

// ─── Lackierungen ─────────────────────────────────────────────────────────
// [Hauptfarbe oben, Zweitfarbe unten, Akzent]. Werkslack je Hersteller;
// die übrigen sind Sonderlackierungen wie in einer Garage zum Durchprobieren.
const MAKER_PAINT = {
  AEGS: ['#5a646f', '#262b31', '#b3202a'],
  ANVL: ['#6e7462', '#363a31', '#d9a228'],
  DRAK: ['#8e7c56', '#3b3428', '#e0b414'],
  ORIG: ['#ecebe6', '#b49a68', '#1d2840'],
  RSI: ['#d9dee4', '#27364f', '#3d7fd6'],
  MISC: ['#8a988b', '#46524b', '#ececec'],
  CRUS: ['#e4e9ef', '#2c69b0', '#a7bfd9'],
  ARGO: ['#d8a21d', '#2b2b2b', '#151515'],
  MRAI: ['#e9eaec', '#1d1f24', '#e23b3b'],
  TMBL: ['#6b6b52', '#33352a', '#c7a43a'],
  ESPR: ['#4d3e31', '#1e1915', '#c8a15c'],
  CNOU: ['#cbc4b0', '#7c2f2c', '#2f2f2f'],
  GRIN: ['#d9b53c', '#3a3a3a', '#e8e8e8'],
  KRIG: ['#5a6670', '#d9dde0', '#d23c2c'],
  XNAA: ['#cfc8ab', '#6e5b3a', '#43b5a0'],
  GAMA: ['#9aa39a', '#4f5650', '#dcdcdc'],
  GLSN: ['#3e4f5f', '#1c242c', '#e6a33a'],
  BANU: ['#7d5a3c', '#3a2a1e', '#d4a24c'],
};
const DEFAULT_PAINT = ['#8d939c', '#3a3f46', '#f5a623'];
// pattern: 0 zweifarbig mit Zierlinie, 1 Tarnfleck, 2 Rennstreifen
// Nur was aus dem Spiel kommt: Schiffe mit exportiertem Werkslack tragen
// ihn, alle anderen eine schlichte, einheitliche Grundierung statt erfundener
// Hersteller- oder Sonderlackierungen.
export const LIVERIES = {
  werk: { colors: ['#8b9097', '#6c7178', '#6c7178'], pattern: 0 },
};

const PAINT_GLSL = /* glsl */ `
uniform vec3 uPrim, uSec, uAcc;
uniform float uPattern, uPanel;
uniform vec2 uZ;      // Höhenbereich des Rumpfs (Objektraum)
uniform float uHalfW; // halbe Breite
varying vec3 vPObj;
varying vec3 vNObj;
float pHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float pNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(pHash(i), pHash(i + vec3(1,0,0)), f.x), mix(pHash(i + vec3(0,1,0)), pHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(pHash(i + vec3(0,0,1)), pHash(i + vec3(1,0,1)), f.x), mix(pHash(i + vec3(0,1,1)), pHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float pFbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * pNoise(p); p *= 2.03; a *= 0.5; } return s; }
// Fugenlinie auf einer Ebene, kantenweich über fwidth, blendet aus, sobald
// eine Platte nur noch wenige Bildpunkte groß ist (kein Moiré aus der Ferne).
float pLine(vec2 q, float sz) {
  vec2 g = abs(fract(q / sz + vec2(0.0, step(0.5, fract(q.x / sz * 0.5)) * 0.5)) - 0.5) * sz;
  float d = min(g.x, g.y);
  float aa = length(fwidth(q));
  return (1.0 - smoothstep(0.007 * sz, 0.007 * sz + aa, d)) * (1.0 - smoothstep(sz * 0.05, sz * 0.16, aa));
}
`;

// Rechnen in Häppchen (15.10.2026): Die Aufbereitung beim Laden (Halle,
// Schiffsmaße, Crew, Lichtgitter) hielt den Hauptfaden am Stück an, allein
// die Halle 1,4 s (Desktop), auf schwachen Geräten das Drei- bis Vierfache:
// die Seite fror ein. Die langen Schleifen rufen dafür zwischen ihren Teilen
// und alle 16 384 Ecken bzw. Dreiecke `await pause()`; pause gibt dem
// Browser das Wort, sobald seit dem letzten Mal `ms` Rechenzeit vergangen
// sind. Ohne pause (Vorgabe) am Stück.
const noPause = async () => {};
function slicer(ms, yieldFn) {
  let t = performance.now();
  return async () => {
    if (performance.now() - t < ms) return;
    await yieldFn();
    t = performance.now();
  };
}
const nextTask = () => new Promise((r) => setTimeout(r, 0));

// Eingebettete Bilder direkt und Bild für Bild (15.10.2026). GLTFLoader
// macht aus jedem Bild einer GLB Blob, Objekt-URL und fetch, alle im selben
// Zug, sobald die Datei da ist: beim Schiff 188 Bilder, bei vierfach
// gedrosselter CPU ein Block von 1 s, in der Halle noch zwei. Hier geht der
// Blob ohne URL und fetch an createImageBitmap (dekodiert wie zuvor außerhalb
// des Hauptfadens, Optionen wie ImageBitmapLoader), eins nach dem anderen
// über alle Dateien; nach `ms` Rechenzeit ist der Browser dran. Bilder mit
// URI und Browser ohne ImageBitmap gehen den Weg des Loaders.
// Seit 25.10.2026 liegen die Bilder der Schiffe in einer gemeinsamen Ablage
// (images[].uri ../tex/<inhalt>.webp, scripts/lib/glb-texpool.mjs). Die holt
// fetch gleich los, dekodiert wird in derselben Reihe; jedes fertige Bild
// meldet seine Bytes an tally(parser) (Fortschritt des Ladebalkens).
// Seit 13.11.2026 gibt embeddedImages() eine Fabrik zurück: images(mean)
// je Loader, alle teilen sich die eine Reihe. mean sagt, ob der Loader das
// Mittel seiner Farbkarten misst (imageMean). Das liest nur dressTextured(),
// also Schiff, Tauschteile und Innenraum; gemessen wurde es für jede
// Farbkarte jeder Datei: 439 Messungen beim Laden der Gladius in der hohen
// Stufe, davon 324 für die Halle. Jede verkleinert das Bild im Hauptfaden
// und liest es zurück, zusammen 0,45 bis 0,5 s Rechenzeit (im Viewer
// gestoppt, sichtbares Fenster, RTX 3070 Ti mit i5-13400F); ohne die der
// Halle sind es 115 Messungen und 0,11 s. Am ersten Bild ändert das auf
// dem Rechner nichts Messbares (im Wechsel, 3 Runden), der Hauptfaden hat
// in der Phase Luft; es ist Rechenzeit, die niemand braucht.
const pooledImage = (def) => def.bufferView === undefined && typeof def.uri === 'string' && !/^(data|blob):/.test(def.uri);
// Am Telefon kleiner auspacken (13.11.2026, Krisz: „Das Handy versucht es
// immer noch die ganze Zeit zu laden“). Der Texturdeckel vom Vortag
// (TEX_MAX) verkleinerte erst in prepare(), also nachdem jede Datei alle
// ihre Bilder in voller Größe ausgepackt hatte. Gemessen an dem Tag im
// Telefonformat mit der Gladius: 844 Bilder, 900 MB, davon bis zu 818 MB
// zugleich im Arbeitsspeicher der Seite, in der niedrigen Stufe immer noch
// 698 MB. Die Spitze lag vor dem Deckel und in jeder Stufe gleich hoch;
// eine Stufe zu senken (Wächter der Seite) half dem Laden deshalb nicht.
// Mit `max` packt embeddedImages() höchstens FIT_AT_ONCE Bilder zugleich
// aus und bringt jedes sofort auf seine Zielgröße; das große geht, bevor
// das nächste kommt.
// fitSize: Zielgröße [w, h] bei höchstens max px an der längeren Kante,
// null, wenn das Bild schon passt (auch ohne Maße).
export const fitSize = (w, h, max) => {
  const k = max / Math.max(w, h);
  return !(k < 1) ? null : [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
};
// Höchstens n Aufgaben zugleich, in der Reihenfolge ihres Eintreffens.
export function limiter(n) {
  let free = Math.max(1, n);
  const wait = [];
  const done = () => { const next = wait.shift(); if (next) next(); else free++; };
  return (fn) => new Promise((go) => { if (free > 0) { free--; go(); } else wait.push(go); }).then(fn).finally(done);
}
const FIT_AT_ONCE = 3;
let fitCv = null, fitTurn = Promise.resolve();
// Verkleinertes Bild oder null (passt schon, oder der Browser kann es
// nicht). In der Regel ein ImageBitmap. Ohne Größenangabe in
// createImageBitmap geht es über EINE Leinwand, die jedes Mal
// wiederverwendet wird, ein Bild nach dem anderen (fitTurn): eine Leinwand
// je Bild bliebe im Speicher (freeImages gibt nur ImageBitmaps frei), und
// iOS gibt allen Leinwänden einer Seite zusammen nur 384 MB.
// Kann der Browser gar kein createImageBitmap (der Loader nimmt dann den
// TextureLoader, und shrinkTextures() verkleinert), bekommt das Bild als
// letzten Ausweg doch eine eigene Leinwand, wie vor dem 13.11.2026: Die
// gemeinsame darf nie selbst Quelle einer Textur werden, das nächste Bild
// überschriebe sie. Ohne diesen Ausweg blieb dort jedes Bild in voller
// Größe (nachgestellt im Telefonformat: 903 statt 198 MB Texturen).
async function fitImage(im, max) {
  const to = fitSize(im?.width || 0, im?.height || 0, max);
  if (!to) return null;
  const [nw, nh] = to;
  let out = null;
  try {
    out = await createImageBitmap(im, { resizeWidth: nw, resizeHeight: nh, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    if (out.width !== nw || out.height !== nh) { out.close(); out = null; }   // Größe nicht unterstützt
  } catch { out = null; }
  if (out) return out;
  const draw = async () => {
    try {
      fitCv ??= document.createElement('canvas');
      fitCv.width = nw; fitCv.height = nh;
      const c = fitCv.getContext('2d');
      c.clearRect(0, 0, nw, nh);
      c.drawImage(im, 0, 0, nw, nh);
    } catch { return null; }
    try {
      return await createImageBitmap(fitCv, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    } catch { /* kein createImageBitmap: eigene Leinwand */ }
    try {
      const own = document.createElement('canvas');
      own.width = nw; own.height = nh;
      own.getContext('2d').drawImage(fitCv, 0, 0);
      return own;
    } catch { return null; }
  };
  return (fitTurn = fitTurn.then(draw));
}
// Entpacker der Geometrie (Draco: WebAssembly in Workern), 14.11.2026.
// Krisz wählte an dem Tag „Volle Halle fürs Handy abspecken“, nachdem die
// volle Halle auf seinem iPhone 12 abgebrochen war. Gemessen im
// Telefonformat (Gladius, volle Halle): Der Prozess der Seite brauchte beim
// Laden bis zu 946 MB und hielt danach 809 MB. Der größte einzelne Posten
// waren die vier Worker des DRACOLoader. Der Speicher eines Entpackers
// wächst mit dem größten Stück, das er je ausgepackt hat (3.988 KB Eingang:
// 187 MB, 2.554 KB: 100 MB, unter 500 KB: höchstens 19 MB), schrumpft nie
// wieder, und three.js beendet die Worker erst mit dispose(): zusammen
// 343 MB, solange die Seite offen war, auf jedem Gerät. Deshalb:
// - Ruhe: Hat ENTPACKER.ruhe ms lang kein Worker im Pool mehr zu tun,
//   enden alle. Die nächste Datei startet neue (der Decoder selbst bleibt
//   geladen).
// - Ein Stück ab ENTPACKER.gross Bytes nimmt seinen Worker aus dem Pool:
//   Er bekommt nichts Neues mehr und endet, sobald er fertig ist.
// - Höchstens ENTPACKER.faeden Worker, am Telefon ENTPACKER.telefon. Die
//   Grenze zählt alle lebenden Worker (zwei Befunde im Review der PR #364):
//   three fragt vor jedem neuen Worker nur `workerPool.length <
//   workerLimit`. Der Worker eines großen Stücks steht nicht mehr im Pool,
//   läuft aber noch; ohne Abzug lebten am Telefon drei statt zwei. Deshalb
//   ist workerLimit hier die gesetzte Grenze weniger die Worker, die
//   draußen noch arbeiten.
// - Große Stücke haben Plätze, einen weniger als die Grenze (Telefon 1,
//   PC 3): So bleibt dem Pool immer ein Worker, und die Grenze hält auch,
//   wenn mehr große Stücke kommen, als sie zählt (die Halle hat zwei,
//   Polaris und Ironclad haben drei; kamen fünf nacheinander, lebten ohne
//   Plätze im Test am PC sechs Worker statt vier. Im Browser trat das in
//   einem Lauf mit Halle und Polaris nicht auf, dort waren es vorher wie
//   nachher höchstens vier). Ein Platz gilt vom Start des Stücks bis zum
//   Ende seines Workers: Hat der noch ein kleines Stück hinter sich, hält
//   er so lange den Speicher des großen. Am Telefon läuft damit ein großes
//   Stück nach dem anderen; zwei zugleich hielten 287 MB. Die Rechnung
//   gilt ab einer Grenze von 2: Bei 1 lebte neben dem Worker eines großen
//   Stücks einer im Pool (verify:hangar [12] hält die 2 als untere
//   Klinke).
// - Gezählt wird der Platz je Stück, nicht je Worker (vierter Befund):
//   three wählt den Worker für ein Stück, bevor der des vorigen aus dem
//   Pool genommen ist. Kommen am PC zwei große im selben Augenblick und
//   trägt ein Worker deutlich weniger als die anderen, liegen beide bei
//   ihm. Mit einem Platz je Worker kam dann nur einer zurück: Von da an
//   fehlte ein Platz (bei drei Stücken zwei), und große Stücke liefen bis
//   zum Neuladen einzeln. Kein Abbruch, nur langsamer; am Telefon mit
//   seinem einen Platz kommt es nicht vor.
// - Abbau (dritter Befund im selben Review), gehalten wie beim Umwandler
//   der Bilder (ktxTot): Nach dispose() endet jedes Stück, das noch offen
//   ist, mit einem Fehler, ob es bei einem Worker liegt oder auf einen
//   Platz wartet; jedes spätere wird abgewiesen, und kein Worker bleibt
//   (three gibt die Quelle der Worker mit dispose() zurück, ein Worker
//   danach käme nie an). Lud der Decoder beim Abbau noch, legt three
//   danach trotzdem einen Worker an: Der wird sofort beendet. Die Antwort
//   eines Workers, die nach dem Abbau noch eintrifft, gilt nicht mehr.
//   Nicht abgedeckt: was three selbst nach dispose() tut (preload). Die
//   Seite baut die Bühne heute nirgends ab; geprüft ist das an Workern,
//   die nur zählen, nicht im Browser.
// Die Klasse greift in drei Stellen des DRACOLoader von three.js, die
// keine Schnittstelle sind (_getWorker, _releaseTask, die Felder
// workerPool und _taskLoad), und sie verlässt sich darauf, dass er
// workerLimit bei jedem neuen Worker liest; verify:hangar [12] prüft das am
// ausgelieferten Modul, damit ein neues three.js nicht still daran
// vorbeiläuft.
export const ENTPACKER = { faeden: 4, telefon: 2, gross: 1 << 20, ruhe: 1500 };
export class Entpacker extends DRACOLoader {
  constructor(telefon = false) {
    super();
    this.telefon = !!telefon;
    this.setWorkerLimit(this.telefon ? ENTPACKER.telefon : ENTPACKER.faeden);
    this.lebend = new Set();   // alle Worker, auch die aus dem Pool genommenen
    this.draussen = new Set(); // aus dem Pool genommen, arbeiten noch
    this.belegt = 0;           // Plätze, die große Stücke gerade halten
    this.wartet = [];          // große Stücke, die auf einen Platz warten
    this.traeger = null;       // Platz des großen Stücks, das gerade seinen Worker holt
    this.offen = new Set();    // Ablehnen jedes Stücks, das noch nicht fertig ist
    this.abgebaut = false;
    this.uhr = 0;
    this.stat = { stuecke: 0, gross: 0, gestartet: 0, beendet: 0, gesagt: 0 };
  }
  // three liest workerLimit vor jedem neuen Worker und kennt nur den Pool
  get workerLimit() { return Math.max(1, this.grenze - (this.draussen?.size ?? 0)); }
  set workerLimit(n) { this.grenze = n; }
  // so viele große Stücke zugleich: Jedes hält einen Worker außerhalb des Pools
  get plaetze() { return Math.max(1, this.grenze - 1); }
  // Jedes Stück bekommt ein eigenes Versprechen, das dispose() ablehnen kann
  decodeGeometry(buffer, taskConfig) {
    return new Promise((ja, nein) => {
      if (this.abgebaut) { nein(new Error(Entpacker.AB)); return; }
      const p = this.hole(buffer, taskConfig);
      this.offen.add(nein);
      const zu = (f) => (v) => { if (this.offen.delete(nein)) f(v); };
      p.then(zu(ja), zu(nein));
    });
  }
  hole(buffer, taskConfig) {
    if (buffer.byteLength < ENTPACKER.gross) return super.decodeGeometry(buffer, taskConfig);
    return this.platz().then(() => {
      const platz = { worker: null };
      let p;
      try {
        if (this.abgebaut) throw new Error(Entpacker.AB);
        this.traeger = platz; // _getWorker liest ihn im selben Zug
        p = super.decodeGeometry(buffer, taskConfig);
      } catch (f) {
        this.frei();
        throw f;
      } finally { this.traeger = null; }
      // Nimmt das Stück keinen Worker mit (three hatte es schon, oder es
      // scheitert davor), gibt es seinen Platz selbst zurück
      const selbst = () => { if (!platz.worker) this.frei(); };
      p.then(selbst, selbst);
      return p;
    });
  }
  // Ein Platz für ein großes Stück, von seinem Start bis zum Ende des
  // Workers, den es mitnimmt
  platz() {
    if (this.belegt < this.plaetze) { this.belegt++; return Promise.resolve(); }
    return new Promise((ok) => this.wartet.push(ok));
  }
  // Der Platz geht an das nächste wartende Stück, sonst wird er frei
  frei() {
    const ok = this.wartet.shift();
    if (ok) ok(); else this.belegt--;
  }
  _getWorker(taskID, taskCost) {
    const platz = this.traeger;
    this.traeger = null;
    return super._getWorker(taskID, taskCost).then((worker) => {
      if (this.abgebaut) {
        // der Decoder lud beim Abbau noch: three hat den Worker trotzdem angelegt
        worker.terminate();
        const i = this.workerPool.indexOf(worker);
        if (i >= 0) this.workerPool.splice(i, 1);
        throw new Error(Entpacker.AB);
      }
      clearTimeout(this.uhr); this.uhr = 0;
      this.stat.stuecke++;
      if (!this.lebend.has(worker)) { this.lebend.add(worker); this.stat.gestartet++; }
      if (taskCost >= ENTPACKER.gross) {
        this.stat.gross++;
        worker._geht = true;
        const i = this.workerPool.indexOf(worker);
        if (i >= 0) { this.workerPool.splice(i, 1); this.draussen.add(worker); }
        // three wählt den Worker, bevor der des vorigen großen Stücks aus
        // dem Pool ist: Zwei können beim selben liegen, jedes hält seinen Platz
        if (platz) { platz.worker = worker; worker._plaetze = (worker._plaetze || 0) + 1; }
      }
      return worker;
    });
  }
  _releaseTask(worker, taskID) {
    super._releaseTask(worker, taskID);
    if (this.abgebaut) return;
    if (worker._geht && worker._taskLoad === 0) this.beenden(worker);
    if (!this.uhr && this.workerPool.every((w) => w._taskLoad === 0)) this.uhr = setTimeout(() => { this.uhr = 0; this.ruhe(); }, ENTPACKER.ruhe);
  }
  beenden(worker) {
    if (!this.lebend.delete(worker)) return;
    worker.terminate();
    this.stat.beendet++;
    this.draussen.delete(worker);
    const n = worker._plaetze || 0;
    worker._plaetze = 0;
    for (let i = 0; i < n; i++) this.frei();
  }
  // Jeden Worker ohne Arbeit beenden; liefert, wie viele es waren.
  ruhe() {
    let n = 0;
    for (let i = this.workerPool.length - 1; i >= 0; i--) {
      const w = this.workerPool[i];
      if (w._taskLoad !== 0) continue;
      this.workerPool.splice(i, 1);
      this.beenden(w);
      n++;
    }
    const s = this.stat;
    if (n && s.stuecke > s.gesagt) {
      s.gesagt = s.stuecke;
      console.info(`[hangar] Entpacker der Geometrie in Ruhe: ${s.stuecke} Stücke ausgepackt (${s.gross} große), ${s.gestartet} Worker gestartet, ${s.beendet} beendet, ${this.lebend.size} laufen noch`);
    }
    return n;
  }
  dispose() {
    clearTimeout(this.uhr); this.uhr = 0;
    this.abgebaut = true;
    const ab = new Error(Entpacker.AB);
    for (const nein of [...this.offen]) nein(ab);
    this.offen.clear();
    // beenden() gibt dabei die Plätze der großen Stücke zurück: Wer auf
    // einen wartet, kommt dran, sieht abgebaut und startet nichts
    for (const w of [...this.lebend]) this.beenden(w);
    return super.dispose();
  }
}
Entpacker.AB = 'der Entpacker der Geometrie ist abgebaut';
// Komprimierte Zwillinge der Bilder (KTX2/Basis, 13.11.2026; Anlass,
// Zahlen und Bauweise: scripts/lib/hangar-ktx.mjs). Zu jedem Bild liegt
// unter /hangar/ktx/<kennung>.ktx2 dasselbe Bild in einer Form, die bei der
// Grafikkarte komprimiert bleibt (am PC BC7, 1 Byte je Bildpunkt statt 4).
// Die Kennung ist der Inhalt des WebP: bei Bildern der Ablage steht sie im
// Dateinamen, bei eingebetteten rechnet sie der Browser aus den Bytes im
// GLB (SHA-256, erste 16 Hex-Zeichen). embeddedImages() fragt je Bild erst
// den Zwilling (twin, nur wenn die Grafikkarte ein komprimiertes Format
// kann) und geht ohne ihn den Weg über das WebP.
// KTX_BAU ist das jüngste Rezept der Zwillinge (BAU in
// scripts/lib/hangar-ktx.mjs, verify:hangar-ktx vergleicht beide) und hängt
// als ?v= an jeder URL: /hangar/ wird ein Jahr unveränderlich gecacht.
// KTX_BAUTEN sind alle Rezepte, deren Dateien noch gelten (BAUTEN dort):
// Ein neues Rezept baut nur neu, was es anders macht (d2, 28.11.2026: die
// Farbkarten mit feiner Schrift als UASTC; d3, 29.11.2026: die Normal-Karten
// mit RDO), der Rest behält sein HGbau.
// Am Telefon kommt die kleine Fassung des Zwillings aus
// /hangar/ktx-klein/ (seit 15.11.2026; KTX_TEL in initHangar): dieselbe
// Datei ohne die Mip-Stufen über KTX_KLEIN px. Ihre URL trägt Rezept und
// Kante (KTX_KLEIN_MAX in scripts/lib/hangar-ktx.mjs, verify:hangar-ktx [8]).
export const KTX_BAU = 'd3';
export const KTX_BAUTEN = ['d1', 'd2', 'd3'];
export const KTX_KLEIN = 256;
const KTX_ABLAGE = /(?:^|\/)([0-9a-f]{16})\.webp$/;
const hex16 = (hash) => Array.from(new Uint8Array(hash, 0, 8), (v) => v.toString(16).padStart(2, '0')).join('');
// Schlüssel-Wert-Daten einer KTX2-Datei: Offset und Länge stehen im Kopf
// (Byte 56 und 60), jeder Eintrag ist Länge, Schlüssel, NUL, Wert, auf 4
// Byte aufgefüllt. Eine Datei, die nicht passt, hat keine Schlüssel.
export function ktxKv(buf) {
  const out = {};
  if (!buf || buf.byteLength < 80) return out;
  const v = new DataView(buf), off = v.getUint32(56, true), len = v.getUint32(60, true);
  if (off < 80 || off + len > buf.byteLength) return out;
  const bytes = new Uint8Array(buf), td = new TextDecoder();
  for (let at = off; at + 4 <= off + len;) {
    const n = v.getUint32(at, true), body = bytes.subarray(at + 4, at + 4 + n), nul = body.indexOf(0);
    if (n < 2 || at + 4 + n > off + len || nul < 0) break;
    out[td.decode(body.subarray(0, nul))] = td.decode(body.subarray(nul + 1)).replace(/\0+$/, '');
    at += 4 + n + ((4 - (n % 4)) % 4);
  }
  return out;
}
// Mittel einer Farbkarte, linear je Kanal (für albedoFloor): auf 8 × 8
// verkleinert (mit Mip-Stufen, nicht nur einzelne Punkte) und gemittelt.
// Nur für Bilder, die eine Farbkarte sind; ohne Erfolg undefined.
const SRGB_LIN = Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
let meanCtx = null;
async function imageMean(bitmap) {
  let small = null;
  try {
    small = await createImageBitmap(bitmap, { resizeWidth: 8, resizeHeight: 8, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    if (!meanCtx) {
      const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(8, 8) : Object.assign(document.createElement('canvas'), { width: 8, height: 8 });
      meanCtx = cv.getContext('2d', { willReadFrequently: true });
    }
    meanCtx.clearRect(0, 0, 8, 8);
    meanCtx.drawImage(small, 0, 0, 8, 8);
    const d = meanCtx.getImageData(0, 0, 8, 8).data, c = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) c[k] += SRGB_LIN[d[i + k]];
    return c.map((v) => v / 64);
  } catch {
    return undefined;
  } finally {
    small?.close();
  }
}
// Ausgepackte Bilder nach dem Hochladen freigeben (13.11.2026, Krisz: „es
// braucht viel zu viele Ressourcen um das Hangar laufen zu lassen“). Jede
// Karte lag doppelt im Speicher: als Textur bei der Grafikkarte und, mit 4
// Byte je Bildpunkt ausgepackt, als ImageBitmap in der Seite. Gemessen an
// dem Tag (Gladius, hohe Stufe, Chrome unter Windows): 901 Bilder mit
// 1.055 MB; die Seite hielt 2,1 GB Arbeitsspeicher, ohne die Bilder 1,0 GB.
// three.js braucht ein Bild nach dem Hochladen nur noch in zwei Fällen:
// wenn eine Texture derselben Quelle mit anderen Sampler-Werten (texKey,
// sie bekommt eine eigene WebGL-Textur) zum ersten Mal gezeichnet wird, und
// nach dispose(). Gegen den ersten Fall merkt sich texUsers je Quelle alle
// Texturen der Datei (afterRoot des Loaders, also auch die Kopien, die der
// Loader für weitere Sampler anlegt). freeImages() in prepare() gibt eine
// Quelle erst frei, wenn jede davon hochgeladen ist oder ihre Sampler-Werte
// mit einer hochgeladenen teilt; Quellen, die texUsers nicht kennt,
// bleiben. Der zweite Fall kommt im Viewer nicht vor: dispose() trifft nur
// Texturen, die mit ihrem Schiff gehen (release), und Tauschteile nimmt
// unfit() vorher heraus.
const isBitmap = (im) => typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap;
// wie getTextureCacheKey in three.js (WebGLTextures): gleiche Quelle und
// gleicher Schlüssel teilen sich eine WebGL-Textur
const texKey = (t) => [t.wrapS, t.wrapT, t.wrapR || 0, t.magFilter, t.minFilter, t.anisotropy, t.internalFormat, t.format, t.type, t.generateMipmaps, t.premultiplyAlpha, t.flipY, t.unpackAlignment, t.colorSpace].join();
const texUsers = new WeakMap();   // Source -> [WeakRef<Texture>]
const texNoted = new WeakSet();
// Eine Textur in texUsers eintragen (auch die schärferen Schiffskarten, die
// nach dem Stehen kommen: scharf in initHangar)
function noteTexture(t) {
  if (typeof WeakRef === 'undefined') return;   // ohne WeakRef bleibt jedes Bild
  if (!t?.isTexture || texNoted.has(t) || !(isBitmap(t.source?.data) || t.isCompressedTexture)) return;
  texNoted.add(t);
  // Ein Zwilling bringt immer Mip-Stufen mit. Eine Textur, deren Sampler
  // keine liest (linear oder nächster Punkt), lädt nur die größte hoch:
  // sonst läge ein Drittel mehr bei der Grafikkarte als mit dem WebP.
  // Die Liste gehört der Textur, die Stufen teilt sie mit ihren Kopien.
  if (t.isCompressedTexture && t.mipmaps.length > 1 && (t.minFilter === THREE.LinearFilter || t.minFilter === THREE.NearestFilter)) t.mipmaps = [t.mipmaps[0]];
  const u = texUsers.get(t.source);
  if (u) u.push(new WeakRef(t)); else texUsers.set(t.source, [new WeakRef(t)]);
}
function noteTextures(result) {
  if (typeof WeakRef === 'undefined') return;   // ohne WeakRef bleibt jedes Bild
  for (const sc of result.scenes ?? []) sc.traverse((n) => { for (const m of [].concat(n.material ?? [])) for (const k in m) noteTexture(m[k]); });
}
const colourImages = (json) => {
  const out = new Set();
  for (const m of json.materials ?? []) {
    const t = m.pbrMetallicRoughness?.baseColorTexture, tex = t && json.textures?.[t.index];
    const src = tex?.extensions?.EXT_texture_webp?.source ?? tex?.source;
    if (src != null) out.add(src);
  }
  return out;
};
// twin (oder null): { id(bytes) -> Promise<kennung>, load(kennung) ->
// Promise<{ t, webp, mean } | null> }, der Weg zu den komprimierten
// Zwillingen (ktxTwin in initHangar). load() scheitert nie: ohne Zwilling
// null, und das Bild kommt wie bisher aus dem WebP. Am Telefon (KTX_TEL)
// kommen max und twin zusammen: Der Zwilling trägt dort schon nur die
// kleinen Stufen, und max gilt dem WebP, wenn er fehlt.
// Die Bühne, die lädt, nennt sich an der Fabrik (images.buehne = { rast,
// tot, signal }, in initHangar): Ist sie abgebaut, beginnt hier kein Bild
// mehr, und was unterwegs ist, hält an seinem nächsten Schritt an (vor dem
// Abruf, vor dem Auspacken, nach dem Auspacken; ein fertiges Bild wird
// geschlossen, ein fertiger Zwilling freigegeben). Vorher fiel jeder
// Zwilling, den der Abbau abbrach, auf sein WebP zurück: Die tote Bühne
// holte und packte dann alle Bilder aus, die noch offen waren, neben der
// neuen Halle (vierte Runde des Reviews an PR #371, 15.11.2026).
// Fünfte Runde, selber Tag: Am Telefon (max) warten die Bilder im Limiter,
// höchstens FIT_AT_ONCE werden zugleich ausgepackt und verkleinert. Was beim
// Abbau schon dort wartete, hatte die Frage vor dem Auspacken hinter sich
// und kam trotzdem noch dran, Bild für Bild. Deshalb fragt decode() selbst,
// und zwar erst, wenn es wirklich beginnt, und noch einmal, wenn es fertig
// ist (das Bild wird geschlossen, verkleinert wird nicht mehr). Und kein
// Bild beginnt mehr: Die Frage steht am Anfang von loadImageSource, vor der
// Kennung des Zwillings, die aus den Bytes gerechnet wird.
function embeddedImages(ms, tally = () => null, max = 0, twin = null) {
  const pause = slicer(ms, () => (fabrik.buehne?.rast ?? nextTask)());
  const ende = () => !!fabrik.buehne?.tot();
  const nie = () => new Promise(() => {});
  const gate = max ? limiter(FIT_AT_ONCE) : null;
  let turn = Promise.resolve();
  // zaehl: wem die Bytes der Ablage-Bilder dieses Loaders zufallen (Schiff
  // oder Halle); ohne Angabe tally
  const fabrik = (mean, zaehl = tally) => (parser) => {
    const load = parser.loadImageSource.bind(parser);
    const count = zaehl(parser);
    const colour = colourImages(parser.json);
    parser.loadImageSource = (i, loader) => {
      if (ende()) return nie();
      const def = parser.json.images[i];
      const pooled = pooledImage(def);
      if (parser.sourceCache[i] !== undefined || (def.bufferView === undefined && !pooled) || !loader.isImageBitmapLoader) return load(i, loader);
      const url = pooled ? THREE.LoaderUtils.resolveURL(def.uri, parser.options.path) : null;
      const dress = (t) => {
        if (def.extras && typeof def.extras === 'object') Object.assign(t.userData, def.extras);
        t.userData.mimeType = def.mimeType;
        // Kennung in der Ablage: an ihr findet scharf die Karten mit einer
        // schärferen Fassung (die Kopien des Loaders erben userData)
        if (pooled) t.userData.ablage = KTX_ABLAGE.exec(def.uri)?.[1] ?? null;
        return t;
      };
      const bild = () => {
        if (ende()) return nie();
        const got = pooled ? fetch(url, { credentials: 'same-origin', signal: fabrik.buehne?.signal }).then((r) => {
          if (!r.ok) throw new Error(`${r.status} ${url}`);
          return r.blob();
        }).then((b) => { count?.(b.size); return b; }, (e) => (ende() ? nie() : Promise.reject(e))) : null;
        const go = (turn = turn.then(pause));
        const q = go
          .then(() => got ?? parser.getDependency('bufferView', def.bufferView).then((view) => new Blob([view], { type: def.mimeType })))
          .then((blob) => {
            if (ende()) return nie();
            // decode() fragt die Bühne selbst: wenn es beginnt (am Telefon
            // erst, wenn der Limiter das Bild an die Reihe lässt) und wenn
            // es fertig ist. Ist sie abgebaut, endet es nie: Der Platz im
            // Limiter bleibt belegt, und was dahinter wartet, beginnt nicht.
            const decode = () => (ende() ? nie() : createImageBitmap(blob, { ...loader.options, colorSpaceConversion: 'none' }).then((b) => { if (!ende()) return b; b.close(); return nie(); }));
            if (!gate) return decode();
            return gate(async () => {
              const big = await decode(), small = await fitImage(big, max);
              if (!small) return big;
              big.close();
              return small;
            });
          })
          .then(async (bitmap) => {
            if (ende()) { bitmap.close?.(); return nie(); }
            const t = dress(new THREE.Texture(bitmap));
            t.needsUpdate = true;
            if (mean && colour.has(i)) t.userData.mean = await imageMean(bitmap);
            return t;
          });
        if (pooled) q.catch(() => console.error(`[hangar] Bild ${url} nicht geladen: das Material bleibt ohne diese Karte`));
        return q;
      };
      // Kennung des Zwillings: aus dem Dateinamen der Ablage, sonst aus den
      // Bytes im GLB. Der Balken zählt die Bytes des WebP (opts.texBytes kennt
      // nur sie), das Farbmittel steht in der Datei.
      const id = !twin ? null : pooled ? KTX_ABLAGE.exec(def.uri)?.[1] ?? null
        : def.mimeType === 'image/webp' ? parser.getDependency('bufferView', def.bufferView).then(twin.id).catch(() => null) : null;
      const p = id === null ? bild() : Promise.resolve(id).then((k) => (k ? twin.load(k) : null)).then((z) => {
        if (ende()) { z?.t.dispose(); return nie(); }
        if (!z) return bild();
        const t = dress(z.t);
        if (pooled) count?.(z.webp);
        if (mean && colour.has(i)) t.userData.mean = z.mean;
        return t;
      });
      parser.sourceCache[i] = p;
      return p;
    };
    return { name: 'hg_embedded_images', afterRoot: noteTextures };
  };
  fabrik.buehne = null;
  return fabrik;
}

// Spielteile, die in der Halle nicht stehen sollen, je Halle (Schlüssel wie
// in hangar-assets.json) und je Teil mit Anlass. Die Halle kommt nach
// Material zusammengelegt, ein Knoten je Material: Ein einzelnes Teil lässt
// sich nicht ausblenden, nur aus den Dreiecken schneiden. Es fällt nur, was
// als ganzes Teil (gemeinsame Ecken auf 5 mm) in `reach` liegt und mit
// mindestens einer Ecke in `seen` (im Raum, nicht hinter der Wand). Reicht
// ein Teil über `reach` hinaus (Boden, Wand, Galerie), bleibt es ganz;
// so entsteht kein Loch, und jede Baustufe der Halle trifft dieselbe Regel.
// Modellraum der Halle (glTF-Achsen, Meter). Der Block ist JSON:
// verify:hangar-hall liest ihn aus dem ausgelieferten Viewer und prüft am
// ausgelieferten GLB, dass jeder Eintrag noch mindestens `min` Dreiecke
// trifft, sonst ist er ein Zombie.
const HALL_DROP = /* hall-drop */ {
  "revelyork-single": [
    {
      "why": "Ausgangs-Wandstück (Trennwand mit Türrahmen, Leitungen und zwei Stangen bis unter die Galerie) stand frei vor der Stirnwand; Betreiber am 08.10.2026: „random zeug, kann weg“",
      "reach": [[27.9, 0.9, -20.1], [29.5, 17.2, 4.1]],
      "seen": [[27.9, 0.9, -20.1], [29.5, 17.2, -1.5]],
      "min": 5000
    }
  ]
} /* /hall-drop */;

// Schneidet die Teile eines HALL_DROP-Eintrags aus den Indexpuffern der
// Halle, vor dem Hochladen. Liefert je Eintrag { why, tris, parts }.
async function dropHallParts(model, list, pause = noPause) {
  const out = [];
  if (!list?.length) return out;
  model.updateMatrixWorld(true);
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const meshes = [], uses = new Map();
  model.traverse((n) => {
    if (!n.isMesh || !n.geometry.index) return;
    meshes.push(n);
    uses.set(n.geometry, (uses.get(n.geometry) || 0) + 1);
  });
  const M = new THREE.Matrix4(), Mi = new THREE.Matrix4(), v = new THREE.Vector3();
  const bb = new THREE.Box3(), rb = new THREE.Box3(), lb = new THREE.Box3();
  for (const d of list) {
    const [r0, r1] = d.reach, [s0, s1] = d.seen;
    rb.min.fromArray(r0); rb.max.fromArray(r1);
    // Ecke -> Nummer über die Lage (5 mm), damit Teile über Material- und
    // Knotengrenzen zusammenhängen; Union-Find über diese Nummern
    const ids = new Map(), par = [], seen = [];
    const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    const work = [];
    for (const mesh of meshes) {
      const g = mesh.geometry;
      // geteilte Geometrie (Einrichtung, mehrfach gestellt) und Gruppen bleiben unberührt
      if (uses.get(g) > 1 || g.groups.length) continue;
      M.multiplyMatrices(toModel, mesh.matrixWorld);
      if (!g.boundingBox) g.computeBoundingBox();
      if (!bb.copy(g.boundingBox).applyMatrix4(M).intersectsBox(rb)) continue;
      const P = g.attributes.position, kid = new Int32Array(P.count).fill(-1);
      // erst grob im Knotenraum gegen reach, dorthin gedreht, dann genau
      lb.copy(rb).applyMatrix4(Mi.copy(M).invert());
      const raw = !P.isInterleavedBufferAttribute && !P.normalized && P.itemSize === 3 ? P.array : null;
      const { min: a, max: b } = lb;
      let any = false;
      for (let i = 0; i < P.count; i++) {
        if (!(i & 16383)) await pause();
        if (raw) {
          const x = raw[i * 3], y = raw[i * 3 + 1], z = raw[i * 3 + 2];
          if (x < a.x || x > b.x || y < a.y || y > b.y || z < a.z || z > b.z) continue;
        }
        v.fromBufferAttribute(P, i).applyMatrix4(M);
        if (v.x < r0[0] || v.x > r1[0] || v.y < r0[1] || v.y > r1[1] || v.z < r0[2] || v.z > r1[2]) continue;
        const k = (Math.round(v.x * 200) + 65536) * 17179869184 + (Math.round(v.y * 200) + 65536) * 131072 + (Math.round(v.z * 200) + 65536);
        let id = ids.get(k);
        if (id === undefined) { id = par.length; par.push(id); seen.push(0); ids.set(k, id); }
        if (v.x >= s0[0] && v.x <= s1[0] && v.y >= s0[1] && v.y <= s1[1] && v.z >= s0[2] && v.z <= s1[2]) seen[id] = 1;
        kid[i] = id;
        any = true;
      }
      if (any) work.push({ g, kid });
      await pause();
    }
    // Dreiecke ganz in reach verbinden; ragt eines hinaus, hält es seine
    // Ecken in reach fest (das Teil reicht weiter und bleibt)
    const anchors = [];
    for (const { g, kid } of work) {
      const I = g.index.array;
      for (let t = 0; t + 2 < I.length; t += 3) {
        if (!(t % 49152)) await pause();
        const a = kid[I[t]], b = kid[I[t + 1]], c = kid[I[t + 2]];
        if (a >= 0 && b >= 0 && c >= 0) { const r = find(a); par[find(b)] = r; par[find(c)] = r; }
        else { if (a >= 0) anchors.push(a); if (b >= 0) anchors.push(b); if (c >= 0) anchors.push(c); }
      }
      await pause();
    }
    const held = new Set(anchors.map(find)), shown = new Set();
    for (let i = 0; i < seen.length; i++) if (seen[i]) shown.add(find(i));
    const gone = new Set();
    let tris = 0;
    for (const { g, kid } of work) {
      const I = g.index.array, keep = new I.constructor(I.length);
      let n = 0;
      for (let t = 0; t + 2 < I.length; t += 3) {
        if (!(t % 49152)) await pause();
        const a = kid[I[t]];
        if (a >= 0 && kid[I[t + 1]] >= 0 && kid[I[t + 2]] >= 0) {
          const r = find(a);
          if (!held.has(r) && shown.has(r)) { gone.add(r); tris++; continue; }
        }
        keep[n++] = I[t]; keep[n++] = I[t + 1]; keep[n++] = I[t + 2];
      }
      if (n < I.length) g.setIndex(new THREE.BufferAttribute(keep.slice(0, n), 1));
      await pause();
    }
    out.push({ why: d.why, tris, parts: gone.size });
  }
  return out;
}

// Schiffsfeld als Aufzug (14.10.2026). Das Spiel bringt Schiffe heute über
// einen Bodenaufzug in den Hangar herauf. Diese Halle stammt aus dem alten
// Hangarmodul und hatte keinen; ihr Schiffsfeld mit den gepunkteten Platten
// ist aber ein eigenes Bodenmodul: An seinem Rand (Modellraum, Meter, x/z)
// endet jedes Bodendreieck. cutHallLift nimmt die Dreiecke darin aus der
// Halle in eine eigene Gruppe, die beim Schiffswechsel ab- und auffährt, und
// das Schiff steht auf der Mitte des Felds statt auf der Raummitte.
// verify:hangar-hall liest den Eintrag aus dem ausgelieferten Viewer und
// prüft am ausgelieferten GLB, dass kein Bodendreieck den Rand kreuzt und
// das Feld mindestens `min` Dreiecke trägt.
const HALL_LIFT = /* hall-lift */ {
  "revelyork-single": { "from": [16, -120], "to": [48, -24], "y": [-0.3, 1.2], "min": 50000 }
} /* /hall-lift */;

// Feld in der Hallenmitte (18.10.2026). Krisz: „unser platform ist nicht
// mittig“. Wände, Decke, Galerie und die Rahmenlinie im Boden stehen um
// x = 36, das Schiffsfeld des Spiels aber bei x 16..48, 4 m daneben (bis
// zur Wand links 16 m, rechts 24 m). Der Boden besteht aus 8 m breiten
// Modulen; zwischen den Feldenden (`z`) endet jedes Bodendreieck bei x 48
// und 56. Das Feld rückt um `field` m in x zur Mitte, die Bodenstreifen
// daneben tauschen die Plätze (`strips`: [x von, bis, um m]): Der Streifen
// mit Nischen und Rundplatten am Feldrand (48..56) rückt mit, die ersten
// 4 m des schlichten Bodens dahinter (56..60) füllen die Lücke auf der
// anderen Seite. Bei x 60 endet nicht jedes Dreieck, dort wird geteilt
// (shiftHallFloor). `y`: so hoch reicht, was mitwandert (ein Rollwagen
// der Halle steht auf dem Streifen). Einrichtung mit Bezugspunkt auf einem
// Streifen und Spiellampen darin und im Feld wandern mit.
// verify:hangar-hall [13] liest den Block und prüft ihn am ausgelieferten
// GLB: Feld danach in der Raummitte, vorher und nachher dieselbe Breite
// ohne Überlappung, an den Feldenden kein Dreieck über der Kante, je
// Streifen mindestens `min` Dreiecke.
const HALL_SHIFT = /* hall-shift */ {
  "revelyork-single": { "field": 4, "z": [-120, -24], "y": [-0.3, 8], "strips": [[48, 56, 4], [56, 60, -40]], "min": [55000, 18000] }
} /* /hall-shift */;

// Das Feld, wie es steht: HALL_LIFT, um HALL_SHIFT.field verschoben
function liftField(h) {
  const L = HALL_LIFT[h.id], d = HALL_SHIFT[h.id]?.field || 0;
  return L && d ? { ...L, from: [L.from[0] + d, L.from[1]], to: [L.to[0] + d, L.to[1]] } : L;
}

// Ein Punkt im Modellraum der Halle (Spiellampe), dorthin, wo sein Boden
// nach HALL_SHIFT liegt
function hallShiftPoint(h, p) {
  const S = HALL_SHIFT[h.id], L = HALL_LIFT[h.id];
  if (!S || !L || p[1] < S.y[0] || p[1] > S.y[1] || p[2] < S.z[0] || p[2] >= S.z[1]) return p;
  let d = 0;
  if (p[0] >= L.from[0] && p[0] < L.to[0] && p[2] >= L.from[1] && p[2] < L.to[1]) d = S.field;
  else for (const [a, b, by] of S.strips) if (p[0] >= a && p[0] < b) d = by;
  return d ? [p[0] + d, p[1], p[2]] : p;
}

// Hallen in fester Größe (14.11.2026). Krisz: „Baue mal alle Gangarten
// vollständig aus in vollste Tiefe, Assets Textur Materialien Szene npc ui
// deko alles“, als Baustil wählte er „Industrie wie Lorville und Area18“.
// Bis dahin stand jedes Schiff in der Revel-&-York-Halle, die für Large und
// Extra Large an Streifen auseinandergezogen wurde (HALL_GROW): viermal
// dieselbe Halle, in den großen Stufen mit kahlen Wänden und leerem Boden.
// Jetzt hat jede Hangargröße die Halle, die das Spiel für sie baut (Bausatz
// util_a), und die Seite lädt je Schiff die seiner Stufe (StageConfig.halls).
// Eine solche Halle wächst nicht und wird nie skaliert: Sie ist so groß, wie
// sie im Spiel ist. `size`: ihre Stufe, wie die Seite sie nennt. `pad`: die
// Landefläche des Spiels im Modellraum (x/z von, bis), das Schiff steht auf
// ihrer Mitte; `clear`: so hoch ist sie frei (m, Höhe der Landefläche im
// Spiel). `tint`: Faktor auf die Grundfarben; der Bausatz bringt Tönung und
// Abnutzung in seinen Schichten mit, anders als die weiße Halle.
// `licht`: Faktor auf die Stärke aller Spiellampen dieser Halle (echte
// Lampen und Lichtgitter). Das Spiel regelt die Belichtung selbst nach, der
// Viewer belichtet fest: In der großen Industriehalle kommt am Boden der
// Landefläche ein Achtel des Lichts der weißen Halle an (0,20 gegen 1,69 je
// Stärke-Einheit, Hauptstrahler 600 gegen 2500), auf dunklerem Material.
// Am Bild abgeglichen (Carrack in util-lrgtop, 14.11.2026): bei 10 liest
// sich der Boden, die Wände bleiben schwarz; bei 18 wird die Oberseite des
// Schiffs hell, ohne auszubrennen; 16 steht.
// `fuell`: Stärke des neutralen Fülllichts von oben und unten (Halbkugel),
// sobald die Umgebungskugel der Halle steht (sonst HALL_HEMI_WITH_ENV). Die
// Kugel wird über der Landefläche aufgenommen; in einer Halle von 144 m
// Breite kommt davon an den Wänden kaum etwas an, sie blieben fast schwarz.
// 0,5 hebt sie, ohne das Bild zu verflachen (so abgenommen, Krisz
// 14.11.2026 zu den ersten Bildern: „ja“). In der Large-Halle seit dem 18.11.2026 0,3: Die
// Wände hebt inzwischen das Grundlicht (`grund`), und die Halbkugel trifft
// auch das Schiff von allen Seiten gleich, es stand ohne Form da (siehe
// `strahler`). Oben im Bild ändert das 0,5 Punkte (37,1 statt 36,6 % unter
// 16, Grundlicht 4,5).
// `grund`: Grundlicht der Halle, im Lichtgitter auf jede Hallenfläche gelegt
// (hallGrund), nicht auf Schiff und Gerät. Krisz am 15.11.2026 zur
// ausgelieferten Halle: „es ist zu dunkel in der halle, man sieht überhaupt
// nicht die wände undso, also dass es dunkel ist ist gut aber es ist viel zu
// dunkel“. Nachgemessen an seiner Startansicht (Carrack, 1600 × 900): 55 %
// des Bildes lagen unter 16 von 255, in den oberen zwei Fünfteln mit Wänden
// und Decke 84 %. Das Spiel hebt eine solche Halle mit Streulicht und
// nachgeführter Belichtung; hier fehlt beides. Mehr Fülllicht (`fuell` 1,5)
// oder mehr Lampenstärke im Gitter (vierfach) ließen oben noch 63 und 70 %
// im Schwarz und hellen zuerst das Schiff auf, das schon richtig steht.
// Am Bild abgeglichen (dieselbe Ansicht): bei 2 liegen oben noch 54 % unter
// 16, bei 3 sind es 47 %, bei 4,5 noch 37 % (Decke und Schatten), bei 7
// steht die Halle hell da und die dunkle Stimmung ist weg; 4,5 steht.
// In der Large-Halle seit dem 18.11.2026 4 zusammen mit `gitter` 3: Was das
// Grundlicht nachgibt, bringt das Lampenlicht. An derselben Ansicht liegen
// oben 33,4 % unter 16 (vorher 36,6 %), das Bildmittel bleibt (60,0 gegen 58,7 von
// 255); mit 3 und `gitter` 2,5 waren es 43,2 %, dunkler als abgenommen.
// `gitter`: Faktor auf das Licht der Lampen im Lichtgitter, die
// Hauptstrahler ausgenommen (hallGitterLampen). Das Grundlicht legt auf
// jede Fläche denselben Ton; daneben ging das Licht der Wandleuchten unter,
// und die Wände standen flach da, ohne dass man sah, woher ihr Licht kommt
// (Krisz 18.11.2026 zur Beleuchtung: „super kacke“). Mit 3 zeichnen sich
// die Lampen an Wänden und Pfeilern als Lichtflecken ab, dazwischen bleibt
// das Grundlicht. Am Bild abgeglichen (Carrack, sechs Ansichten): 2,5 mit
// Grundlicht 4,5 hebt die Flecken kaum ab, 3,5 mit 2,5 lässt die Flächen
// dazwischen absaufen (oben 42,1 % unter 16).
// `daempf`: Faktor auf die Stärke der Lampen einzelner Lichtgruppen, nach
// `licht` (hallLampenStaerke; die Gruppe ist der Name der Lampe ohne ihre
// Nummern). `licht` gleicht aus, dass in der weiten Halle wenig Licht am
// Boden ankommt. In der Kabine eines Frachtaufzugs hängen die Lampen wenige
// Meter über ihrem Boden: Mit `licht` 16 und dem Grundlicht brannte er aus,
// der Rand weiß, die Farbe der Fläche weg (am Bild, 15.11.2026). Damals
// 0,25, so steht es in den Hallen ohne `gitter`; in der Large-Halle seit
// `gitter` 3 das Lampenlicht im Gitter verdreifacht, 0,085, die
// Kabine bekommt so viel Lampenlicht wie abgenommen (16 · 0,085 · 3 ≈ 4).
// `strahler`: die Hauptstrahler der Halle, ihre Lampen ab der Spielstärke
// `ab` (hallStrahler). In util-lrgtop sind es die sechs Fluter unter der
// Decke, je 600 und drei über jeder Längsseite der Landefläche; die
// nächststärkste Lampe der Halle hat 80. Krisz am 18.11.2026 zur
// ausgelieferten Halle: „die beleuchtung [ist] super kacke“. Am Bild seiner
// Ansicht (Carrack): Die sechs strahlen im Spiel türkis (0,52 / 0,95 / 0,96)
// und von beiden Seiten gleich stark. Der weiße Lack stand türkis da, jede
// Seite des Rumpfs gleich hell und ohne Form, der Boden mit türkisem Glanz,
// der Schatten des Schiffs kaum zu sehen.
// `weiss`: Anteil Weiß in ihrer Farbe (0 = Farbe des Spiels, 1 = weiß). Bei
// 0,65 liest sich der Lack als Weiß mit einem kühlen Rest, der Boden grau.
// `seiten`: Faktor auf ihre Stärke, zuerst die Seite +x der Landefläche
// (Führungslicht; auf dieser Seite steht die Kamera beim Start), dann −x
// (Aufhellung). Am Bild abgeglichen: 0,8 und 0,32 geben Form, die
// abgewandte Seite steht aber zu dunkel; 1,2 und 0,35 brennen die
// Glanzlichter auf dem Deck aus; 1 und 0,5 stehen. Die Rangfolge der Bühne
// stellt die Hauptstrahler vor alle anderen Lampen, auch die schwächer
// gestellten.
// Seit dem 24.11.2026 auch in util-smltop (zwei Fluter, je 300, einer auf
// jeder Seite der Landefläche) und util-medtop (vier, je 600, zwei auf
// jeder Seite), mit denselben Werten: Dieselben türkisen Fluter färbten dort
// Lack und Deck türkis (Origin 300i in Small, 400i und Cutlass Black in
// Medium, Bilder vom PC am 24.11.2026), und auch dort steht die Kamera beim
// Start auf der Seite +x. Krisz am
// 24.11.2026 auf die Frage, ob das Licht der Large-Halle so passt:
// „Schau doch selber“.
// `bis`: nur Lampen schwächer als diese Spielstärke; `mal`: Faktor auf
// beide Seiten. In util-xltop sind es die vier Fluter über den Längsseiten
// (je 300, 105 m über dem Boden, 146 m von der Mitte der Landefläche). Ohne
// sie stand die Polaris (Lack #2b2b2b) dort fast schwarz (Aufnahme vom PC,
// 19.11.2026), und die vier Strahler an den Stirnwänden (je 1000, 44 m hoch)
// machten als stärkste echte Lampen je einen gleißenden Fleck auf den Boden
// vor Bug und Heck, statt das Schiff zu treffen; sie bleiben gewöhnliche
// Lampen (`bis` 1000). `mal` 12 bringt so viel Licht aufs Schiff wie in der
// Large-Halle: dort 600 aus 61 m, hier 300 · 12 aus 146 m (600 / 61² ≈
// 3600 / 146²). Am Bild abgeglichen (Polaris, Startansicht, Mittel der
// Fläche des Schiffs von 255): ohne 24, mit 8 (Seite +x) 43, mit 12 51;
// der obere Bildteil dabei 33,4 und 32,4 % unter 16 (vorher 35,4 %).
// Der eigene Aufzug einer solchen Halle (Bodentor und Plattform aus ihrem
// Modell) steht nicht hier: Die Seite reicht seine Bahnen als `aufzug`
// durch, ownLift baut ihn.
const HALL_FEST = /* hall-fest */ {
  "util-lrgtop": { "size": "L", "pad": { "from": [-108, 48], "to": [-36, 176] }, "clear": 48, "tint": 1, "licht": 16, "fuell": 0.3, "grund": 4, "gitter": 3, "daempf": { "lg_elev_util_cargo_hangar_lrg_a": 0.085 }, "strahler": { "ab": 300, "weiss": 0.65, "seiten": [1, 0.5] } },
  "util-medtop": { "size": "M", "pad": { "from": [28, -111], "to": [84, -23] }, "clear": 32, "tint": 1, "licht": 16, "fuell": 0.5, "grund": 4.5, "daempf": { "lg_elev_util_cargo_hangar_med_a": 0.25 }, "strahler": { "ab": 300, "weiss": 0.65, "seiten": [1, 0.5] } },
  "util-smltop": { "size": "S", "pad": { "from": [30, 32], "to": [54, 64] }, "clear": 16, "tint": 1, "licht": 16, "fuell": 0.5, "grund": 4.5, "daempf": { "lg_elev_util_cargo_hangar_sml_a": 0.25 }, "strahler": { "ab": 300, "weiss": 0.65, "seiten": [1, 0.5] } },
  "util-xltop": { "size": "XL", "pad": { "from": [-192, 32], "to": [-32, 304] }, "clear": 64, "tint": 1, "licht": 16, "fuell": 0.5, "grund": 4.5, "daempf": { "lg_elev_util_cargo_hangar_xlrg_a": 0.25 }, "strahler": { "ab": 300, "bis": 1000, "weiss": 0.65, "seiten": [1, 0.5], "mal": 12 } }
} /* /hall-fest */;

// Grundlicht einer Halle fester Größe (HALL_FEST.grund) als Bestrahlung im
// Lichtgitter, in der Höhe `hoch` (0 = Boden, 1 = Decke): am Boden voll, zur
// Decke hin weniger, damit die Halle oben dunkel ausläuft und die Stimmung
// bleibt. Flächen, die nach unten zeigen, bekommen weniger, sonst stünde
// jede Unterseite so hell wie ihre Wand und die Formen flachten ab. Kühles
// Weiß in der Farbe der Hauptstrahler (linear). null: die Halle hat keins.
export const VOL_GRUND = { decke: 0.4, unten: 0.6, farbe: [0.75, 0.92, 1] };
export function hallGrund(id, hoch) {
  const g = HALL_FEST[id]?.grund;
  if (!(g > 0)) return null;
  const s = g * (1 - (1 - VOL_GRUND.decke) * Math.min(1, Math.max(0, hoch)));
  return { seite: s, oben: s, unten: s * VOL_GRUND.unten };
}

// Faktor auf die Stärke einer Spiellampe in der Halle `id`: HALL_FEST.licht
// für jede, mal HALL_FEST.daempf für die Lampen der dort genannten
// Lichtgruppen. Die Gruppe ist der Name der Lampe ohne die Nummern an seinem
// Ende („lg_elev_util_cargo_hangar_lrg_a-012“; aus einem eingehängten
// Container mit zweien: „lg_cargo_elevator_lrg-001-059“).
export const lampenGruppe = (name) => String(name ?? '').replace(/(-\d+)+$/, '');
export function hallLampenStaerke(id, name) {
  const F = HALL_FEST[id];
  return (F?.licht ?? 1) * (F?.daempf?.[lampenGruppe(name)] ?? 1);
}

// Hauptstrahler einer Halle fester Größe (HALL_FEST.strahler): die Lampen,
// deren Stärke im Spiel mindestens `ab` und, wo `bis` steht, weniger als
// `bis` beträgt. Für sie liefert die
// Funktion den Faktor ihrer Seite der Landefläche (`seiten`: +x, −x; im
// Modellraum gegen `mitteX`, die Mitte der Landefläche) und ihre Farbe mit
// dem Anteil `weiss` zu Weiß gemischt; für jede andere Lampe null. Steht
// hier oben wie hallLampenStaerke, damit Tor und Test dieselbe Rechnung
// fahren wie die Bühne.
export function hallStrahler(id, lampe, mitteX) {
  const S = HALL_FEST[id]?.strahler;
  if (!S || !(S.ab > 0) || !(lampe?.intensity >= S.ab) || (S.bis > 0 && !(lampe.intensity < S.bis)) || !Array.isArray(lampe.pos)) return null;
  const w = Math.min(1, Math.max(0, S.weiss ?? 0));
  return {
    staerke: ((lampe.pos[0] > mitteX ? S.seiten?.[0] : S.seiten?.[1]) ?? 1) * (S.mal ?? 1),
    farbe: (lampe.color || [1, 1, 1]).map((v) => v + (1 - v) * w),
  };
}

// Die Lampen einer Halle fester Größe, wie sie ins Lichtgitter gehen: ihre
// Stärke mal HALL_FEST.gitter. Die Hauptstrahler (`haupt`, von der Bühne
// nach hallStrahler gesetzt) bleiben, wie sie sind: Brennt einer auf einer
// kleineren Grafikstufe nicht echt, steht er im Gitter so stark wie als
// Lampe, sonst wäre der Boden dort um den Faktor heller als auf „hoch“.
// Die Liste selbst bleibt unverändert (die Bühne zählt an ihr).
export function hallGitterLampen(id, list) {
  const g = HALL_FEST[id]?.gitter ?? 1;
  return g === 1 ? list : list.map((l) => (l.haupt ? l : { ...l, intensity: l.intensity * g }));
}

// Spielstärke -> three.js (Candela bei decay 2), am Render abgeglichen:
// bei 1,5 lesen sich Boden und Wände klar, ab 4,5 brennt der Boden weiß aus.
const HALL_LIGHT_SCALE = 2;
const DEG = Math.PI / 180;
// Flächenlicht ≈ Halbraum vor der Fläche, weich auslaufend; ein Stück vor
// die Fläche gesetzt, damit direkt davor kein gleißender Fleck entsteht.
const AREA_HALF = 80 * DEG, AREA_OFFSET = 0.6;
// Gerichtet strahlen Spots und ausgerichtete Flächenlichter; Punktlichter rundum
const aimed = (l) => !!l.dir && (l.type === 'spot' || l.type === 'area');

// Licht der übrigen Spiellampen als Lichtgitter. Echt brennen nur die
// sechs der Bühne (MAX_LIGHTS); die übrigen gut 300 im Raum (Wandleuchten,
// Eck-Lichtsäulen, Spots über der Stirnwand, Galerie) trugen nichts bei, und
// jede Wand stand im selben flachen Grau aus Halbkugel und Umgebungskugel.
// Hier wird ihr Licht einmal beim Laden auf ein Gitter im Modellraum
// gerechnet, je Zelle als Würfel aus sechs Richtungen (Helligkeit je ±x, ±y,
// ±z und eine Lichtfarbe), so wie three.js die echten Lampen rechnet (Stärke
// mal HALL_LIGHT_SCALE, 1/d² bis zur Reichweite, Kegel), nur ohne Schatten.
// Der Hallenshader liest es als Streulicht: zwei Abrufe je Bildpunkt statt
// einer Lampe je Spiellampe. Wände, Boden und Decke liegen achsparallel,
// für sie ist der Würfel genau. Lampen außerhalb des Raums bleiben
// draußen, ohne Schatten schienen sie sonst durch die Wand. Dazu kommt in
// jede Zelle das Grundlicht der Halle (hallGrund).
// Steht hier oben und nicht in der Bühne, damit das Tor dieselbe Rechnung
// fährt (verify:hangar-hallen [2]): Es liest zurück, was die Bühne als
// Textur lädt, statt am Quelltext abzulesen, ob das Grundlicht ankommt.
// `h`: die Halle der Seite (room, id), `f`: Höhe ihres Bodens. Liefert zwei
// RGBA-Halbfloat-Felder: a = +x −x +y −y, b = +z −z und die Lichtfarbe als
// Rot und Blau je Helligkeit (Grün folgt daraus).
export const VOL_STEP = 2;   // Gitterweite in Modellmetern
const VOL_SOFT = 1;   // m: näher wird keine Lampe heller (Leuchte statt Punkt)
const VOL_GAIN = 1;   // Stärke gegen die echten Lampen, am Render abgeglichen
export async function hallGitter(list, h, f, pause = noPause) {
  const { center: c, halfW, halfL, height } = h.room;
  const x0 = c[0] - halfW, y0 = f - 1, z0 = c[2] - halfL;
  const nx = Math.round((2 * halfW) / VOL_STEP) + 1, ny = Math.ceil((height + 1) / VOL_STEP) + 1, nz = Math.round((2 * halfL) / VOL_STEP) + 1;
  const N = nx * ny * nz, face = new Float32Array(N * 6), rgb = new Float32Array(N * 3);
  const lo = [x0 - 0.5, y0 - 0.5, z0 - 0.5], hi = [x0 + 2 * halfW + 0.5, f + height + 0.5, z0 + 2 * halfL + 0.5];
  const soft = VOL_SOFT * VOL_SOFT;
  let used = 0;
  for (const l of list) {
    await pause();
    if (!l.pos.every((v, i) => v >= lo[i] && v <= hi[i])) continue;
    const R = l.radius || 30, R4 = R ** 4, I = l.intensity * HALL_LIGHT_SCALE * VOL_GAIN;
    const col = l.color || [1, 1, 1], lum = 0.2126 * col[0] + 0.7152 * col[1] + 0.0722 * col[2];
    // Kegel wie bei den echten Lampen: Spot mit Halbschatten 0,5, Flächenlicht weich bis zur Achse
    const spot = l.type === 'spot', dir = aimed(l) ? l.dir : null;
    const half = spot ? Math.min(89, (l.angle || 60) / 2) * DEG : AREA_HALF;
    const cosO = Math.cos(half), cosI = Math.cos(spot ? half * 0.5 : 0);
    const [px, py, pz] = l.pos;
    const i0 = Math.max(0, Math.floor((px - R - x0) / VOL_STEP)), i1 = Math.min(nx - 1, Math.ceil((px + R - x0) / VOL_STEP));
    const j0 = Math.max(0, Math.floor((py - R - y0) / VOL_STEP)), j1 = Math.min(ny - 1, Math.ceil((py + R - y0) / VOL_STEP));
    const k0 = Math.max(0, Math.floor((pz - R - z0) / VOL_STEP)), k1 = Math.min(nz - 1, Math.ceil((pz + R - z0) / VOL_STEP));
    used++;
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = px - (x0 + i * VOL_STEP), dy = py - (y0 + j * VOL_STEP), dz = pz - (z0 + k * VOL_STEP);
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= R * R) continue;
      const d = Math.sqrt(d2) || 1, w = 1 - (d2 * d2) / R4;
      let E = (I / (d2 + soft)) * w * w;
      if (dir) {
        const cs = -(dir[0] * dx + dir[1] * dy + dir[2] * dz) / d;
        if (cs <= cosO) continue;
        const t = Math.min(1, (cs - cosO) / (cosI - cosO));
        E *= t * t * (3 - 2 * t);
      }
      if (E < 1e-4) continue;
      // Richtung zur Lampe: Eine Fläche mit Normale +x empfängt, was von +x kommt
      const n = (k * ny + j) * nx + i, e = (E * lum) / d, lx = dx * e, ly = dy * e, lz = dz * e;
      if (lx > 0) face[n * 6] += lx; else face[n * 6 + 1] -= lx;
      if (ly > 0) face[n * 6 + 2] += ly; else face[n * 6 + 3] -= ly;
      if (lz > 0) face[n * 6 + 4] += lz; else face[n * 6 + 5] -= lz;
      rgb[n * 3] += E * col[0]; rgb[n * 3 + 1] += E * col[1]; rgb[n * 3 + 2] += E * col[2];
    }
  }
  // Grundlicht der Halle (hallGrund) in jede Zelle, je Schicht nach ihrer Höhe
  if (hallGrund(h.id, 0)) {
    const [gr, gg, gb] = VOL_GRUND.farbe, gl = 0.2126 * gr + 0.7152 * gg + 0.0722 * gb;
    for (let j = 0; j < ny; j++) {
      await pause();
      const g = hallGrund(h.id, (y0 + j * VOL_STEP - f) / height), q = g.seite / gl;
      for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
        const n = (k * ny + j) * nx + i;
        face[n * 6] += g.seite; face[n * 6 + 1] += g.seite; face[n * 6 + 2] += g.oben;
        face[n * 6 + 3] += g.unten; face[n * 6 + 4] += g.seite; face[n * 6 + 5] += g.seite;
        rgb[n * 3] += q * gr; rgb[n * 3 + 1] += q * gg; rgb[n * 3 + 2] += q * gb;
      }
    }
  }
  const A = new Uint16Array(N * 4), B = new Uint16Array(N * 4), hf = THREE.DataUtils.toHalfFloat;
  for (let n = 0; n < N; n++) {
    if (!(n & 4095)) await pause();
    for (let s = 0; s < 4; s++) A[n * 4 + s] = hf(face[n * 6 + s]);
    B[n * 4] = hf(face[n * 6 + 4]); B[n * 4 + 1] = hf(face[n * 6 + 5]);
    const r = rgb[n * 3], g = rgb[n * 3 + 1], b = rgb[n * 3 + 2], L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    B[n * 4 + 2] = hf(L > 1e-6 ? r / L : 1); B[n * 4 + 3] = hf(L > 1e-6 ? b / L : 1);
  }
  return { a: A, b: B, min: [x0, y0, z0], res: [nx, ny, nz], used };
}

// Die dunkelste Stelle eines Lichtgitters, an seinen beiden gepackten Feldern
// gelesen: je Zelle die sechs Richtungen (a ganz, von b die ersten zwei). Die
// Bühne meldet damit, was ihre Uniformen nach dem Laden wirklich tragen, nicht
// was sie gerechnet hat; check:hangar-shader hält es für Hallen fester Größe
// fest. Halbfloats ab null ordnen sich wie ihre Bitmuster, darum genügt ein
// Entpacken am Ende. null: keine zwei gleich langen Felder aus Zellen.
export function gitterDunkel(a, b) {
  if (!(a instanceof Uint16Array) || !(b instanceof Uint16Array) || !a.length || a.length % 4 || a.length !== b.length) return null;
  let m = 0xffff;
  for (let i = 0; i < a.length; i += 4) m = Math.min(m, a[i], a[i + 1], a[i + 2], a[i + 3], b[i], b[i + 1]);
  return THREE.DataUtils.fromHalfFloat(m);
}

// Mitte des Schiffsfelds (mit Aufzug), der Landefläche (HALL_FEST) oder des
// Raums, im Modellraum
function hallSpot(h) {
  const c = h.room.center, L = liftField(h) ?? HALL_FEST[h.id]?.pad;
  return L ? [(L.from[0] + L.to[0]) / 2, c[1], (L.from[1] + L.to[1]) / 2] : c;
}

// Gerätesatz des Wartungsplatzes am Schiff (WORK_DIENST, layDienst) für die
// Halle h: In der Halle von Revel & York kommt er mit ihrer Werkstatt
// (h.workshop.dienst), in einer Halle fester Größe (HALL_FEST) steht er in
// ihrer eigenen Zeile (h.dienst). Krisz am 18.11.2026: „die assets wieder
// um die schiffe herum platzieren in den neuen hallen“; seit die Stufen
// ihre eigenen Hallen haben (PR #371), stand dort kein Gerät mehr am Schiff.
export function dienstSatz(h) {
  return HALL_LIFT[h.id] ? h.workshop?.dienst ?? null : HALL_FEST[h.id] ? h.dienst ?? null : null;
}

// Ursprung der Halle im Modellraum: Ein Punkt p des Modells (Halle und
// Einrichtung) steht in der Halle bei p − hallOrigin(h), solange ihn weder
// die Feldmitte (HALL_SHIFT) noch der Zuwachs der Halle bewegt. loadRealHall
// setzt das Modell genau so. Fehlt die Höhe des Bodens im Manifest, lotet
// loadRealHall sie erst am geladenen Modell: dann null.
// verify:hangar-orte [8] rechnet damit am ausgelieferten Modell nach, ob der
// Monitor des Leitstands steht, wo HALL_LEIT ihn nennt (absolut, nicht nur
// gegen das Pult), und [6] hält die Zeilen in loadRealHall fest.
export function hallOrigin(h) {
  if (!Array.isArray(h?.room?.center) || !Number.isFinite(h.floor)) return null;
  const o = hallSpot(h);
  return [o[0], h.floor, o[2]];
}

// Die Halle wächst mit dem Schiff, alles darin bleibt in Spielgröße
// (29.10.2026). Krisz: „momentan ist es so dass die assets in der hangar
// kleiner werden somit simuliert man dass der hangar grösser ist, aber dabei
// sind solche sachen wie aufzug, control room oder seiten durchgang zb zur
// werkstatt gleich gross“, dazu „nicht nur von mir genannten sachen sondern
// halt alles“. Bis dahin wuchs für große Schiffe die ganze Halle um k
// (Carrack 3,9-fach): Türen, Treppen, Geländer, Galerie, Aufzug,
// Kontrollraum und Durchgang mit, nur Einrichtung und Deko schrumpften
// zurück. Jetzt bleibt die Halle im Maßstab 1 und wird an festen Ebenen
// auseinandergezogen: je Achse und Seite ein Streifen [von, bis, f]
// (Modellraum nach HALL_SHIFT), in dem kein großes Teil der Halle eine Ecke
// hat (gesucht an der Stufe, die die Seite lädt, lod1; verify:hangar-hall
// [19] prüft jede geladene Stufe). Was hinter der Mitte des Streifens liegt,
// rückt als Ganzes um f mal den Zuwachs nach außen (Wände, Nischen, Galerie,
// Decke); Dreiecke über ihr (Boden-, Wand- und Deckenplatten, Leisten,
// Rohre) werden länger, ihre Textur läuft weiter, statt sich zu dehnen.
// Kleinere Teile als `small` m fahren als Ganzes (hallGrowPrep). Die
// Nischen der Längswände (WORK_DEKO.nischen, z −87 … −57) liegen zwischen
// den z-Streifen und bleiben, wie sie sind. `step`: Zuwachs je Seite in
// Schritten von so viel Metern, einer Kachel der Hallentexturen (4 m); so
// trifft die weiterlaufende Textur an der Kante der gestreckten Platte
// wieder auf die der nächsten.
// Der y-Streifen liegt unter den Lichtwannen, die über dem Feld an Seilen
// hängen (Unterkante 36,48 im Modell): Lag er darüber (40,6), blieben sie
// beim Wachsen hängen und schnitten die Idris auf Deckhöhe. `clear`: so
// hoch ist das Feld frei (m über dem Boden, bis zu den Wannen); growFor
// hält das Schiff 4 m darunter.
// `sizes`: die festen Hangargrößen (13.11.2026). Krisz: „Wir könnten auch
// mal small Hangar, Medium, large und extra large einführen genau wie
// ingame, dann haben wir auch richtige grössenreferenzen“. Bis dahin wuchs
// die Halle für jedes Schiff auf sein Maß, 19 verschiedene Hallen für 190
// Schiffe, und keine sagte etwas über die Größe des Schiffs. Jetzt rastet
// sie auf eine von vier Stufen ein, je [Name, Zuwachs x, y, z] in m, von
// klein nach groß und in ganzen Schritten je Seite (step): S ist die Halle
// ohne Zuwachs (Feld 32 x 96 m, 35,5 m frei), M 56 x 96 m, L 88 x 160 m und
// 59,5 m frei, XL 184 x 304 m und 99,5 m frei. Das Seitenverhältnis bleibt
// das unserer Halle, die Stufen und ihre Namen sind die des Spiels.
const HALL_GROW = /* hall-grow */ {
  "revelyork-single": { "x": [[23.141, 23.189, -0.5], [48.815, 48.867, 0.5]], "y": [[34.067, 34.221, 1]], "z": [[-107.09, -107.01, -0.5], [-43.09, -43.01, 0.5]], "small": 8, "step": 4, "clear": 35.48, "sizes": [["S", 0, 0, 0], ["M", 24, 0, 0], ["L", 56, 24, 64], ["XL", 152, 64, 208]] }
} /* /hall-grow */;

// Streifen aus HALL_GROW in einem Raum, der um org gegen den Modellraum
// verschoben ist: je Achse die Mitte der Seite lo (f < 0) und hi (f > 0),
// f je Seite, die Streifen selbst
function growSpec(h, org = [0, 0, 0]) {
  const G = HALL_GROW[h.id];
  if (!G) return null;
  const s = { lo: [-1e9, -1e9, -1e9], hi: [1e9, 1e9, 1e9], flo: [0, 0, 0], fhi: [0, 0, 0], zones: [[], [], []], small: G.small ?? 8, step: G.step ?? 4, clear: G.clear ?? null, sizes: G.sizes ?? null };
  ['x', 'y', 'z'].forEach((a, i) => {
    for (const [p, q, f] of G[a] ?? []) {
      const z = [p - org[i], q - org[i]], mid = (z[0] + z[1]) / 2;
      s.zones[i].push(z);
      if (f < 0) { s.lo[i] = mid; s.flo[i] = f; } else { s.hi[i] = mid; s.fhi[i] = f; }
    }
  });
  return s;
}
// Anteil am Zuwachs für die Lage v auf Achse i (wie hgFrac im Shader)
const growFrac = (s, v, i) => (v <= s.lo[i] ? s.flo[i] : v >= s.hi[i] ? s.fhi[i] : 0);
// Hangargröße und Zuwachs für ein Schiff mit den Maßen info. need: so viel
// braucht es, mit 1 m Rand aufs Feld L, 4 m unter die Wannen (s.clear, sonst
// die Raumhöhe height), je Seite in ganzen Schritten (s.step). Die Halle
// bekommt die kleinste Stufe aus s.sizes, die das fasst, und nie eine
// kleinere als info.hangar: Das ist die Stufe des Schiffs von der Seite (aus
// seiner Größenklasse), ohne sie zählt allein das Maß. s: growSpec.
// Ergebnis { size, grow: [x, y, z] in Modellmetern }. size '': Keine Stufe
// fasst das Schiff (Javelin, 470 m), die Halle wächst dann wie vor den
// Stufen auf sein Maß. size null: Die Halle kennt keine Stufen.
function growPick(info, L, s, height) {
  const st = s.step, q = (need, f) => (need > 1e-6 && f > 0 ? (Math.ceil((need * f) / st - 1e-6) * st) / f : 0);
  const need = [q(2 * info.halfW + 2 - (L.to[0] - L.from[0]), s.fhi[0]), q(info.height + 4 - (s.clear ?? height), s.fhi[1]), q(info.len + 2 - (L.to[1] - L.from[1]), s.fhi[2])];
  if (!s.sizes?.length) return { size: null, grow: need };
  for (let i = Math.max(0, s.sizes.findIndex((z) => z[0] === info.hangar)); i < s.sizes.length; i++) {
    const [size, ...grow] = s.sizes[i];
    if (need.every((v, a) => v <= grow[a] + 1e-6)) return { size, grow };
  }
  return { size: '', grow: need };
}

// Raum der Kamera in der echten Halle (13.11.2026). Krisz: „es auch am
// glitchen wenn man zb grosse schiffe reinruft“. Die Grenze der Kamera war
// eine Kugel um das Blickziel, so groß, wie sie in die Breite der Halle
// passt (0,9 x halbe Breite / 0,94). Die Halle wächst mit dem Schiff aber
// vor allem in die Länge, und ab 69 m Schiffslänge ragten Bug und Heck aus
// der Kugel: Ganz herausgezoomt stand die Kamera vor Bug und Heck im Rumpf
// (Carrack bis 4,9 m, Idris 11 m; keepFree schob sie nur bis zur Kugel,
// das Bild war schwarz mit Innenteilen). Dazu lag der Mindestabstand (0,45
// x Spannweite) bei 15 Schiffen nach den Maßen im Katalog auf oder über der
// Kugel, bei der Carrack nach den Maßen ihres Modells, also zoomte nichts
// mehr (Carrack 58,1 bis 58,1 m), und die Startansicht stand so nah, dass
// der weiteste Blickwinkel das Schiff anschnitt.
// Jetzt bleibt die Kugel, wie sie war (ball), und dazu kommt ein Gang längs
// der Halle (box), in dem die Kamera bis CAM_AIR m hinter Bug und Heck darf
// (far). Der Gang endet, wo die Halle beginnt, und zwar mit so viel Rand,
// dass der Federarm (keepFree, Kegel von 3 Grad) darin nicht eingreift: An
// einer glatten Wand rückte er die Kamera sonst in Stufen von 0,4 bis 0,9 m.
//   CAM_SIDE  Breite: 0,9 x halbe Raumbreite − 6,75 m. Die Galerien stehen
//             7 m vor den Längswänden, der Kegel braucht längs einer Wand
//             rund 8 % ihres Abstands.
//   CAM_TOP   m unter den Lichtwannen (HALL_GROW.clear + Zuwachs), sonst
//             unter der Raumhöhe. Höher hinauf gilt die Kugel wie bisher.
//   CAM_END   m vor den Stirnwänden des Raums
//   CAM_NEAR  Mindestabstand höchstens so viel: Näher am Rumpf hält ohnehin
//             die gemessene Hülle (shipNeed). Schiffe bis 66 m behalten
//             0,45 x Spannweite.
// Schiffe bis 34 m Spannweite merken davon nichts (far = ball). Gemessen an
// Carrack, Idris, Constellation und Gladius, je 864 Richtungen: Die Kamera
// kommt überall vor die Hülle, wo die Halle es zulässt (vorher Carrack 30,
// Idris 22 Richtungen im Rumpf), der Federarm greift im Gang nur noch vor
// dem Kontrollraum der Stirnwand ein.
// info: Maße des Schiffs, room: Raum der Halle mit Zuwachs (Modellmeter),
// k: Maßstab der Halle, at: Raummitte in der Welt [x, z], top: freie Höhe
// über dem Boden (Modellmeter, null: Raumhöhe).
// edge: So tief liegt das Blickziel der Startansicht (0, homeY, 0) im Gang,
// der Abstand zur nächsten seiner fünf Flächen (camReach).
const CAM_NEAR = 30, CAM_AIR = 17.4, CAM_SIDE = [0.9, 6.75], CAM_TOP = 4.5, CAM_END = 4;
// Höhe des Blickziels der Startansicht über dem Boden
const homeY = (height) => Math.max(1.2, height * 0.45 + 0.3);
export function camSpace(info, room, k = 1, at = [0, 0], top = null) {
  const span = Math.max(info.len, info.halfW * 2, 6);
  const min = Math.max(4, Math.min(span * 0.45, CAM_NEAR));
  const ball = Math.max(min, (0.9 * Math.min(room.halfW, room.halfL) * k) / 0.94);
  const far = Math.max(ball, span / 2 + CAM_AIR * k);
  const hx = Math.max(0, CAM_SIDE[0] * room.halfW - CAM_SIDE[1]) * k, hz = Math.max(0, room.halfL - CAM_END) * k;
  const y = ((top ?? room.height) - CAM_TOP) * k;
  const edge = Math.max(1, Math.min(hx - Math.abs(at[0]), y - homeY(info.height), hz - Math.abs(at[1])));
  return { min, ball, far, edge, box: { x: [at[0] - hx, at[0] + hx], y, z: [at[1] - hz, at[1] + hz] } };
}
// So weit darf die Kamera vom Ziel t in Richtung d (Einheitsvektor): im
// Gang bis far, sonst bis zur Kugel.
// Das Ziel bleibt nicht in der Hallenmitte: Schieben trägt es bis vor die
// Wände, ein Hardpoint liegt am Flügelende oder auf dem Rumpf. Nur bis zur
// Fläche gerechnet, durch die die Linie den Gang verlässt, sprang die Grenze
// dort (Review PR #354): mit dem Ziel 1 cm neben dem Gang und der Kamera
// längs der Halle bei 0,01 Grad Drehung von far auf die Kugel (Carrack
// 24,5 m, Idris 54,7 m), und knapp vor einer Fläche fast so steil. Darum
// schrumpft der Höchstabstand mit der Tiefe des Ziels im Gang (dem Abstand
// zur nächsten Fläche): far · Wurzel(Tiefe / edge), ab der Tiefe des Ziels
// der Startansicht (edge) voll, an und neben dem Gang nur die Kugel. Mit der
// Wurzel ändert sich die Grenze für jedes Ziel beim Drehen höchstens um
// far² / edge je Bogenmaß, so viel wie um das Ziel der Startansicht an
// seiner nächsten Fläche, und beim Schieben höchstens um far² / (edge ·
// Kugel) je Meter. Die Startansicht selbst ändert sich dadurch nicht.
export function camReach(sp, t, d) {
  if (sp.far <= sp.ball) return sp.ball;
  const B = sp.box, deep = Math.min(t.x - B.x[0], B.x[1] - t.x, B.y - t.y, t.z - B.z[0], B.z[1] - t.z);
  if (!(deep > 0)) return sp.ball;
  let L = sp.far * Math.sqrt(Math.min(1, deep / sp.edge));
  if (d.x > 1e-9) L = Math.min(L, (B.x[1] - t.x) / d.x); else if (d.x < -1e-9) L = Math.min(L, (B.x[0] - t.x) / d.x);
  if (d.y > 1e-9) L = Math.min(L, (B.y - t.y) / d.y);
  if (d.z > 1e-9) L = Math.min(L, (B.z[1] - t.z) / d.z); else if (d.z < -1e-9) L = Math.min(L, (B.z[0] - t.z) / d.z);
  return Math.max(sp.ball, L);
}
// Federarm der Kamera (keepFree): der erste freie Abstand vom Blickziel, von
// L aus zum Ziel hin gesucht. ok(x): Steht die Kamera im Abstand x frei?
// 48 Schritte, dann 12 Halbierungen: Die Grenze ist damit auf
// L / 48 / 4096 genau getroffen (CAM_PULL). -1: nirgends frei.
const CAM_PULL = [48, 12];
export function camPull(L, ok) {
  let lo = -1, hi = L;
  for (let i = 1; i <= CAM_PULL[0]; i++) {
    const x = L * (1 - i / CAM_PULL[0]);
    if (ok(x)) { lo = x; break; }
    hi = x;
  }
  if (lo < 0) return -1;
  for (let i = 0; i < CAM_PULL[1]; i++) {
    const x = (lo + hi) / 2;
    if (ok(x)) lo = x; else hi = x;
  }
  return lo;
}
// Raste des Federarms. Hält die Halle die Kamera vor dem gewünschten Abstand
// fest, gleitet sie jedes Bild ein Stück hinaus (camWant) und der Federarm
// holt sie zurück, je nach Start auf Bruchteile eines Millimeters anders:
// Sie zitterte (Carrack hinter dem Heck: 0,3 mm je Bild), galt den Tafeln
// nie als ruhend, sodass sie ihren Platz nicht fanden (die Ausrüstung stand
// vor den Schiffswerten), und der Viewer schlief nie ein. Selten war das,
// solange die Kugel die Kamera vor den Wänden hielt; mit dem Gang hinter Bug
// und Heck trifft es jedes große Schiff (gemessen 13.11.2026). Liegt der neue
// Abstand lo bei gleichem Ziel t und gleicher Richtung d innerhalb der
// vierfachen Genauigkeit der Suche am vorigen Halt H { t, d, x }, gilt der
// vorige (true, die Kamera gehört nach H.t + H.d · H.x, auf das Bit dieselbe
// Stelle); sonst wird lo der neue Halt.
export function camRest(H, t, d, lo, L) {
  const same = H.x >= 0 && H.t[0] === t.x && H.t[1] === t.y && H.t[2] === t.z
    && (H.d[0] - d.x) ** 2 + (H.d[1] - d.y) ** 2 + (H.d[2] - d.z) ** 2 < 1e-18
    && Math.abs(H.x - lo) <= (4 * L) / CAM_PULL[0] / 2 ** CAM_PULL[1];
  if (!same) { H.t[0] = t.x; H.t[1] = t.y; H.t[2] = t.z; H.d[0] = d.x; H.d[1] = d.y; H.d[2] = d.z; H.x = lo; }
  return same;
}
// Dieselbe Rechnung aus dem, was die Seite der Bühne mitgibt (hall:
// opts.hall), für ein Schiff mit den Maßen info (und info.hangar, seiner
// Stufe von der Seite): Hangargröße (size, wie growPick) und Zuwachs der
// Halle, ihr Raum und die Grenzen der Kamera, dazu die Grenze in der
// Startansicht (home).
// null: Halle ohne Feld oder Zuwachs. verify:hangar [23] rechnet damit
// jedes Schiff des Docks.
export function camPlan(hall, info) {
  const L = liftField(hall), R = hall?.room;
  if (!L || !R) return null;
  const o = hallSpot(hall), s = growSpec(hall, [o[0], Number.isFinite(hall.floor) ? hall.floor : R.center[1], o[2]]);
  if (!s) return null;
  const { size, grow } = growPick(info, L, s, R.height);
  const room = { center: R.center, halfW: R.halfW + grow[0] / 2, halfL: R.halfL + grow[2] / 2, height: R.height + grow[1] };
  const sp = camSpace(info, room, 1, [R.center[0] - o[0], R.center[2] - o[2]], (s.clear ?? R.height) + grow[1]);
  return { size, grow, room, ...sp, home: camReach(sp, new THREE.Vector3(0, homeY(info.height), 0), HOME_DIR) };
}
// Matrix vom Raum des Knotens o in den von root (oder ganz hinauf, wenn
// root kein Vorfahre ist: was noch eingehängt wird)
function relMatrix(root, o, out = new THREE.Matrix4()) {
  out.identity();
  for (let p = o; p && p !== root; p = p.parent) {
    if (p.matrixAutoUpdate) p.updateMatrix();
    out.premultiply(p.matrix);
  }
  return out;
}

// Vorbereitung der Streckung beim Laden (s: growSpec im Raum von root).
// Je Mesh bleiben die Dreiecke, die ganz auf einer Seite jeder Ebene
// liegen, wie sie sind; der Shader rückt jede Ecke nach ihrer Seite. Zwei
// Arten kommen in eigene Meshes neben dem alten (gleiches Material, gleiche
// Lage):
// - kleine Teile (zusammenhängend über Ecken an derselben Stelle, längs der
//   Achse kürzer als small) fahren als Ganzes nach der Seite ihrer Mitte
//   (hgRig.xyz = 2 · Anteil, w 0): Leuchten, die über einer Ebene liegen,
//   und Teile mit einer Ecke in einem Streifen, außer fortlaufenden
//   (growPlate). Eine Bodenplatte, die als Ganzes fuhr, ließ hinter sich ein
//   Loch (29.10.2026: Mittelbahn des Felds); eine Leuchte, die mitwüchse,
//   würde ein 20 m langer Lichtstreifen.
// - Dreiecke über einer Ebene: eigene Ecken (hgRig.w 2) und je Achse der
//   Versatz der Texturkoordinaten je Schritt (hgU, hgV, auf ganze Kacheln
//   gerundet), damit die Textur weiterläuft
// Geteilte Geometrie wird für ein Mesh, das einen Streifen trifft, kopiert.
// Liefert { meshes, rigid, span, plates, lamps } (Meshes, Dreiecke; Platten
// und Leuchten als Teile) und hängt die neuen Meshes ein (userData.growFrom:
// das alte).
// Fortlaufend: eine Platte (dünn, unter 0,2 m, und in der zweiten Richtung
// mindestens 3 m: Boden, Wand, Decke) oder ein Stab längs der Achse
// (mindestens doppelt so lang wie breit und hoch: Schiene, Leiste, Rohr).
// Es wird länger; als Ganzes führe es von seinem Nachbarn weg.
// verify:hangar-hall [19] rechnet dieselbe Regel.
const GROW_PLATE = { thin: 0.2, wide: 3, rod: 2 };
const growPlate = (mn, mx, ax) => {
  const d = [0, 1, 2].map((a) => mx[a] - mn[a]), e = [...d].sort((p, q) => p - q);
  return (e[0] < GROW_PLATE.thin && e[1] >= GROW_PLATE.wide) || ax.some((a) => d[a] >= GROW_PLATE.rod * Math.max(...d.filter((_, b) => b !== a)));
};
// Leuchte: Material mit Licht im Namen oder eigener Leuchtkarte
const growLamp = (m) => /light|glow|lamp|neon|emissive/i.test(m?.name || '') || !!m?.emissiveMap;
async function hallGrowPrep(root, list, s, pause = noPause) {
  const out = { meshes: 0, rigid: 0, span: 0, shared: 0, skipped: 0, plates: 0, lamps: 0 };
  if (!s) return out;
  root.updateMatrixWorld(true);
  const uses = new Map();
  root.traverse((n) => { if (n.isMesh) uses.set(n.geometry, (uses.get(n.geometry) || 0) + 1); });
  const M = new THREE.Matrix4(), bb = new THREE.Box3();
  const crosses = (b) => [0, 1, 2].some((i) => s.zones[i].some(([p, q]) => b.min.getComponent(i) < q && b.max.getComponent(i) > p));
  for (const mesh of list) {
    await pause();
    if (!mesh.isMesh || mesh.isInstancedMesh || mesh.isBatchedMesh || mesh.isSkinnedMesh || mesh.userData.growDone) continue;
    mesh.userData.growDone = true;
    let g = mesh.geometry;
    if (!g.attributes.position || g.groups.length || Array.isArray(mesh.material) || g.morphAttributes.position) { out.skipped++; continue; }
    relMatrix(root, mesh, M);
    if (!g.boundingBox) g.computeBoundingBox();
    if (!crosses(bb.copy(g.boundingBox).applyMatrix4(M))) continue;
    if (uses.get(g) > 1) { g = mesh.geometry = g.clone(); out.shared++; }
    const P = g.attributes.position, n = P.count, X = new Float32Array(n * 3);
    // Ecken in den Raum von root: dieselbe Rechnung wie
    // fromBufferAttribute().applyMatrix4().toArray() (Vector3 in three.js),
    // Glied für Glied in derselben Reihenfolge, also dieselben Werte. Die
    // Kette über Vector3 kostete hier und in den beiden Schleifen darunter
    // 1 s Rechenzeit bei jedem Laden (13.11.2026, CPU-Profil: toArray, die
    // Funktion je Ecke für die Streifen, die Map der Schweißstellen); die
    // Halle hat 1,7 Mio. Dreiecke, und wer einen Streifen kreuzt, kommt ganz
    // hier durch.
    {
      const e = M.elements, e0 = e[0], e1 = e[1], e2 = e[2], e3 = e[3], e4 = e[4], e5 = e[5], e6 = e[6], e7 = e[7], e8 = e[8], e9 = e[9], e10 = e[10], e11 = e[11], e12 = e[12], e13 = e[13], e14 = e[14], e15 = e[15];
      const plain = !P.isInterleavedBufferAttribute && !P.normalized && P.itemSize >= 3, A = P.array, sz = P.itemSize;
      for (let i = 0; i < n; i++) {
        let x, y, z;
        if (plain) { x = A[i * sz]; y = A[i * sz + 1]; z = A[i * sz + 2]; } else { x = P.getX(i); y = P.getY(i); z = P.getZ(i); }
        const w = 1 / (e3 * x + e7 * y + e11 * z + e15);
        X[i * 3] = (e0 * x + e4 * y + e8 * z + e12) * w;
        X[i * 3 + 1] = (e1 * x + e5 * y + e9 * z + e13) * w;
        X[i * 3 + 2] = (e2 * x + e6 * y + e10 * z + e14) * w;
      }
    }
    // Pausen auch zwischen den Schritten eines Netzes: Ein großes Stück der
    // Halle allein stand am PC 122 ms (CPU-Profil vom 23.11.2026)
    await pause();
    const I = g.index ? g.index.array : null, T = I ? I.length / 3 : Math.floor(n / 3);
    const at = (t, k) => (I ? I[t * 3 + k] : t * 3 + k);
    // je Ecke und Achse: Anteil (2 · f, wie growFrac) und ob sie in einem Streifen liegt
    const C = new Int8Array(n * 3), Z = new Uint8Array(n);
    for (let a = 0; a < 3; a++) {
      const lo = s.lo[a], hi = s.hi[a], clo = Math.round(2 * s.flo[a]), chi = Math.round(2 * s.fhi[a]), bit = 1 << a;
      const zn = s.zones[a], nz = zn.length, zp = zn.map((r) => r[0]), zq = zn.map((r) => r[1]);
      for (let i = 0; i < n; i++) {
        const x = X[i * 3 + a];
        C[i * 3 + a] = x <= lo ? clo : x >= hi ? chi : 0;
        for (let k = 0; k < nz; k++) if (x > zp[k] && x < zq[k]) { Z[i] |= bit; break; }
      }
    }
    await pause();
    // 0 bleibt, 1 über einer Ebene, 2 berührt einen Streifen, 3 starr
    const cls = new Uint8Array(T), lamp = growLamp(mesh.material);
    // Achsen, deren Ebene ein Dreieck kreuzt (Bits)
    const crossAx = (a, b, c) => { let m = 0; for (let k = 0; k < 3; k++) if (C[a * 3 + k] !== C[b * 3 + k] || C[a * 3 + k] !== C[c * 3 + k]) m |= 1 << k; return m; };
    let touch = 0;
    for (let t = 0; t < T; t++) {
      const a = at(t, 0), b = at(t, 1), c = at(t, 2);
      if (Z[a] | Z[b] | Z[c]) { cls[t] = 2; touch++; continue; }
      if (crossAx(a, b, c)) { cls[t] = 1; if (lamp) touch++; }
    }
    await pause();
    // kleine Teile: über Ecken an derselben Stelle (1 mm) zusammenhängend,
    // von den berührenden Dreiecken aus gesucht (bei Leuchten auch von denen
    // über einer Ebene); wird eins zu lang oder ist es eine Platte, zählen
    // seine Dreiecke als gewöhnliche
    const rig = new Int8Array(T * 3);
    if (touch) {
      const lo = [0, 1, 2].map((a) => { let m = Infinity; for (let i = 0; i < n; i++) m = Math.min(m, X[i * 3 + a]); return m; });
      const span = [0, 1, 2].map((a) => { let m = -Infinity; for (let i = 0; i < n; i++) m = Math.max(m, X[i * 3 + a]); return m - lo[a]; });
      let q = 1000;
      while (q > 1 && (span[0] * q + 2) * (span[1] * q + 2) * (span[2] * q + 2) > 2 ** 52) q /= 2;
      const nx = Math.round(span[0] * q) + 2, ny = Math.round(span[1] * q) + 2;
      // Schweißstellen in der Reihenfolge ihres ersten Auftretens nummeriert,
      // wie zuvor mit einer Map (ihre Schlüssel über 2^31 kosteten je Ecke
      // einen Eintrag auf der Halde). Streutabelle über die drei Rasterwerte,
      // verglichen wird der Schlüssel: solange er genau ist (das Raster oben
      // hält ihn unter 2^52), gehört zu jedem Schlüssel genau ein Tripel. Wo
      // nicht (NaN, unendlich, Riesenmaße), bleibt die Map.
      const W = new Int32Array(n), exact = (span[0] * q + 2) * (span[1] * q + 2) * (span[2] * q + 2) <= 2 ** 52;
      let cap = 16;
      while (cap < n * 2) cap *= 2;
      const hk = new Float64Array(cap), hv = new Int32Array(cap).fill(-1), mask = cap - 1, odd = new Map();
      let nw = 0;
      for (let i = 0; i < n; i++) {
        const qx = Math.round((X[i * 3] - lo[0]) * q), qy = Math.round((X[i * 3 + 1] - lo[1]) * q), qz = Math.round((X[i * 3 + 2] - lo[2]) * q);
        const key = qx + nx * (qy + ny * qz);
        if (!exact || !Number.isFinite(key)) {
          let w = odd.get(key);
          if (w === undefined) { w = nw++; odd.set(key, w); }
          W[i] = w;
          continue;
        }
        let h = Math.imul(qx, 73856093) ^ Math.imul(qy, 19349663) ^ Math.imul(qz, 83492791);
        h = (h ^ (h >>> 15)) & mask;
        while (hv[h] >= 0 && hk[h] !== key) h = (h + 1) & mask;
        if (hv[h] < 0) { hk[h] = key; hv[h] = nw++; }
        W[i] = hv[h];
      }
      await pause();
      // Dreiecke je geschweißter Ecke (CSR)
      const cnt = new Int32Array(nw + 1);
      for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) cnt[W[at(t, k)] + 1]++;
      for (let i = 0; i < nw; i++) cnt[i + 1] += cnt[i];
      const fill = cnt.slice(0, nw), adj = new Int32Array(T * 3);
      for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) adj[fill[W[at(t, k)]]++] = t;
      // bigT: Dreieck eines zu langen Teils; trifft die Suche darauf, ist auch dieses zu lang
      const seen = new Uint8Array(T), bigT = new Uint8Array(T), queue = [];
      for (let t0 = 0; t0 < T; t0++) {
        if (seen[t0] || !(cls[t0] === 2 || (lamp && cls[t0] === 1))) continue;
        if (!(t0 & 1023)) await pause();
        const comp = [t0], mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
        let axes = 0, big = false;
        seen[t0] = 1; queue.length = 0; queue.push(t0);
        while (queue.length && !big) {
          const t = queue.pop();
          for (let k = 0; k < 3; k++) {
            const i = at(t, k);
            axes |= Z[i];
            for (let a = 0; a < 3; a++) { const x = X[i * 3 + a]; if (x < mn[a]) mn[a] = x; if (x > mx[a]) mx[a] = x; }
          }
          axes |= crossAx(at(t, 0), at(t, 1), at(t, 2));
          for (let a = 0; a < 3; a++) if ((axes >> a) & 1 && mx[a] - mn[a] >= s.small) big = true;
          if (comp.length > 60000) big = true;
          for (let k = 0; k < 3 && !big; k++) {
            const w = W[at(t, k)];
            for (let j = cnt[w]; j < cnt[w + 1]; j++) {
              const u = adj[j];
              if (seen[u]) { if (bigT[u]) big = true; continue; }
              seen[u] = 1; comp.push(u); queue.push(u);
            }
          }
        }
        // Platte und Stab werden länger, eine Leuchte fährt als Ganzes
        if (!big && !lamp && growPlate(mn, mx, [0, 1, 2].filter((a) => (axes >> a) & 1))) { big = true; out.plates++; }
        if (big) {
          // zu lang: die Dreiecke nach ihren Ecken (über einer Ebene oder nicht)
          for (const t of comp) {
            bigT[t] = 1;
            if (cls[t] !== 2) continue;
            const a = at(t, 0), b = at(t, 1), c = at(t, 2);
            cls[t] = 0;
            for (let k = 0; k < 3; k++) if (C[a * 3 + k] !== C[b * 3 + k] || C[a * 3 + k] !== C[c * 3 + k]) { cls[t] = 1; break; }
          }
          continue;
        }
        const cc = [0, 1, 2].map((a) => Math.round(2 * growFrac(s, (mn[a] + mx[a]) / 2, a)));
        for (const t of comp) { cls[t] = 3; rig[t * 3] = cc[0]; rig[t * 3 + 1] = cc[1]; rig[t * 3 + 2] = cc[2]; }
        if (lamp) out.lamps++;
      }
    }
    let nr = 0, ns = 0;
    for (let t = 0; t < T; t++) { if (cls[t] === 3) nr++; else if (cls[t] === 1) ns++; }
    if (!nr && !ns) continue;
    const names = Object.keys(g.attributes);
    const copyInto = (dst, j, src, i) => {
      for (const name of names) {
        const a = src.attributes[name], b = dst.attributes[name];
        if (!a.isInterleavedBufferAttribute) { const sz = a.itemSize; b.array.set(a.array.subarray(i * sz, i * sz + sz), j * sz); }
        else for (let c = 0; c < a.itemSize; c++) b.setComponent(j, c, a.getComponent(i, c));
      }
    };
    const blank = (count) => {
      const ng = new THREE.BufferGeometry();
      for (const name of names) {
        const a = g.attributes[name], A = a.isInterleavedBufferAttribute ? a.data.array.constructor : a.array.constructor;
        ng.setAttribute(name, new THREE.BufferAttribute(new A(count * a.itemSize), a.itemSize, a.normalized));
      }
      return ng;
    };
    const place = (ng, kind) => {
      ng.computeBoundingBox(); ng.computeBoundingSphere();
      const m = new THREE.Mesh(ng, mesh.material);
      m.name = `${mesh.name || 'halle'}:${kind}`;
      m.matrixAutoUpdate = mesh.matrixAutoUpdate;
      m.position.copy(mesh.position); m.quaternion.copy(mesh.quaternion); m.scale.copy(mesh.scale);
      m.matrix.copy(mesh.matrix); m.matrixWorld.copy(mesh.matrixWorld);
      m.visible = mesh.visible; m.renderOrder = mesh.renderOrder;
      m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow;
      m.userData.growFrom = mesh; m.userData.growDone = true;
      mesh.parent?.add(m);
      return m;
    };
    if (nr) {
      // starr: eigene Ecken für die Ecken dieser Teile
      const map = new Int32Array(n).fill(-1);
      let nv = 0;
      for (let t = 0; t < T; t++) if (cls[t] === 3) for (let k = 0; k < 3; k++) { const i = at(t, k); if (map[i] < 0) map[i] = nv++; }
      const ng = blank(nv), R = new Int8Array(nv * 4), idx = new Uint32Array(nr * 3);
      for (let i = 0; i < n; i++) if (map[i] >= 0) copyInto(ng, map[i], g, i);
      for (let t = 0, o = 0; t < T; t++) {
        if (cls[t] !== 3) continue;
        for (let k = 0; k < 3; k++) {
          const j = map[at(t, k)];
          idx[o++] = j;
          R[j * 4] = rig[t * 3]; R[j * 4 + 1] = rig[t * 3 + 1]; R[j * 4 + 2] = rig[t * 3 + 2];
        }
      }
      ng.setAttribute('hgRig', new THREE.BufferAttribute(R, 4));
      ng.setIndex(new THREE.BufferAttribute(idx, 1));
      place(ng, 'starr');
    }
    if (ns) {
      // über einer Ebene: drei eigene Ecken je Dreieck
      const ng = blank(ns * 3), R = new Int8Array(ns * 12), Uu = new Float32Array(ns * 9), Uv = new Float32Array(ns * 9);
      const UV = g.attributes.uv;
      for (let t = 0, j = 0; t < T; t++) {
        if (cls[t] !== 1) continue;
        const ia = at(t, 0), ib = at(t, 1), ic = at(t, 2);
        copyInto(ng, j, g, ia); copyInto(ng, j + 1, g, ib); copyInto(ng, j + 2, g, ic);
        for (let k = 0; k < 3; k++) R[(j + k) * 4 + 3] = 2;
        if (UV) {
          // Texturkoordinaten je Meter längs jeder Achse in der Ebene des Dreiecks
          const e1 = [0, 1, 2].map((a) => X[ib * 3 + a] - X[ia * 3 + a]), e2 = [0, 1, 2].map((a) => X[ic * 3 + a] - X[ia * 3 + a]);
          const g11 = e1[0] * e1[0] + e1[1] * e1[1] + e1[2] * e1[2], g12 = e1[0] * e2[0] + e1[1] * e2[1] + e1[2] * e2[2], g22 = e2[0] * e2[0] + e2[1] * e2[1] + e2[2] * e2[2];
          const det = g11 * g22 - g12 * g12;
          const du1 = UV.getX(ib) - UV.getX(ia), dv1 = UV.getY(ib) - UV.getY(ia), du2 = UV.getX(ic) - UV.getX(ia), dv2 = UV.getY(ic) - UV.getY(ia);
          for (let a = 0; a < 3; a++) {
            if (C[ia * 3 + a] === C[ib * 3 + a] && C[ia * 3 + a] === C[ic * 3 + a]) continue;
            if (!(det > 1e-12)) continue;
            const al = (g22 * e1[a] - g12 * e2[a]) / det, be = (g11 * e2[a] - g12 * e1[a]) / det;
            const gu = Math.round((al * du1 + be * du2) * s.step), gv = Math.round((al * dv1 + be * dv2) * s.step);
            for (let k = 0; k < 3; k++) { Uu[(j + k) * 3 + a] = gu; Uv[(j + k) * 3 + a] = gv; }
          }
        }
        j += 3;
      }
      ng.setAttribute('hgRig', new THREE.BufferAttribute(R, 4));
      ng.setAttribute('hgU', new THREE.BufferAttribute(Uu, 3));
      ng.setAttribute('hgV', new THREE.BufferAttribute(Uv, 3));
      place(ng, 'streck');
    }
    // im alten Mesh bleiben die übrigen
    const keep = new Uint32Array((T - nr - ns) * 3);
    for (let t = 0, o = 0; t < T; t++) if (!cls[t] || cls[t] === 2) { keep[o++] = at(t, 0); keep[o++] = at(t, 1); keep[o++] = at(t, 2); }
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? keep : Uint16Array.from(keep), 1));
    out.meshes++; out.rigid += nr; out.span += ns;
  }
  return out;
}

// Möbel aus mergeFurniture fahren als Ganzes nach der Seite ihres
// Bezugspunkts (at: Lage des Raums der Bezugspunkte in dem von s)
function growRigFurniture(list, s, at = [0, 0, 0]) {
  if (!s) return;
  for (const f of list) {
    const r = new Int8Array(f.mesh.geometry.attributes.position.count * 4);
    for (const [i0, i1, ax, ay, az] of f.pieces) {
      const c = [ax, ay, az].map((x, i) => Math.round(2 * growFrac(s, x + at[i], i)));
      for (let i = i0; i < i1; i++) { r[i * 4] = c[0]; r[i * 4 + 1] = c[1]; r[i * 4 + 2] = c[2]; }
    }
    f.mesh.geometry.setAttribute('hgRig', new THREE.BufferAttribute(r, 4));
    f.growAt = at;
  }
}

// Liefert { group, tris, parts } oder null. Teilt die Ecken mit der Halle
// (ein Puffer auf der Grafikkarte), nur die Dreiecksliste ist geteilt.
async function cutHallLift(model, L, skip, pause = noPause) {
  model.updateMatrixWorld(true);
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const e = 0.01, box = new THREE.Box3(new THREE.Vector3(L.from[0] - e, L.y[0], L.from[1] - e), new THREE.Vector3(L.to[0] + e, L.y[1], L.to[1] + e));
  // wie dropHallParts: geteilte Geometrie und Gruppen bleiben unberührt
  const meshes = [], uses = new Map();
  model.traverse((n) => {
    if (!n.isMesh) return;
    uses.set(n.geometry, (uses.get(n.geometry) || 0) + 1);
    if (!n.geometry.index || n.geometry.groups.length) return;
    for (let p = n; p; p = p.parent) if (skip.has(p)) return;
    meshes.push(n);
  });
  const group = new THREE.Group(), M = new THREE.Matrix4(), Mi = new THREE.Matrix4(), v = new THREE.Vector3(), bb = new THREE.Box3(), lb = new THREE.Box3();
  let tris = 0;
  for (const mesh of meshes) {
    await pause();
    const g = mesh.geometry;
    if (uses.get(g) > 1) continue;
    M.multiplyMatrices(toModel, mesh.matrixWorld);
    if (!g.boundingBox) g.computeBoundingBox();
    if (!bb.copy(g.boundingBox).applyMatrix4(M).intersectsBox(box)) continue;
    // erst grob im Knotenraum (dorthin gedrehter Kasten), dann genau
    const P = g.attributes.position, inside = new Uint8Array(P.count);
    const raw = !P.isInterleavedBufferAttribute && !P.normalized && P.itemSize === 3 ? P.array : null;
    const { min: a, max: b } = lb.copy(box).applyMatrix4(Mi.copy(M).invert());
    for (let i = 0; i < P.count; i++) {
      if (!(i & 16383)) await pause();
      if (raw) {
        const x = raw[i * 3], y = raw[i * 3 + 1], z = raw[i * 3 + 2];
        if (x < a.x || x > b.x || y < a.y || y > b.y || z < a.z || z > b.z) continue;
      }
      inside[i] = box.containsPoint(v.fromBufferAttribute(P, i).applyMatrix4(M)) ? 1 : 0;
    }
    const I = g.index.array, keep = new I.constructor(I.length), cut = new I.constructor(I.length);
    let n = 0, m = 0;
    for (let t = 0; t + 2 < I.length; t += 3) {
      if (!(t % 49152)) await pause();
      const a = I[t], b = I[t + 1], c = I[t + 2];
      if (inside[a] && inside[b] && inside[c]) { cut[m++] = a; cut[m++] = b; cut[m++] = c; } else { keep[n++] = a; keep[n++] = b; keep[n++] = c; }
    }
    if (!m) continue;
    const lg = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(g.attributes)) lg.setAttribute(k, a);
    lg.setIndex(new THREE.BufferAttribute(cut.slice(0, m), 1));
    lg.boundingBox = g.boundingBox.clone(); lg.boundingSphere = g.boundingSphere?.clone() ?? null;
    g.setIndex(new THREE.BufferAttribute(keep.slice(0, n), 1));
    const part = new THREE.Mesh(lg, mesh.material);
    part.matrixAutoUpdate = false;
    part.matrix.copy(M);
    group.add(part);
    tris += m / 3;
  }
  return tris ? { group, tris, parts: group.children.length } : null;
}

// Bodenstreifen umsetzen (HALL_SHIFT). Ein Dreieck ganz in einem Streifen
// bekommt eigene, verschobene Ecken in seiner Geometrie; eins über einer
// Streifenkante wird dort geteilt, die Teile wandern mit ihrem Streifen
// oder bleiben. So kommt kein Zeichenbefehl dazu, nur Ecken. Teilen andere
// Meshes die Ecken (das Feld aus cutHallLift), bekommen sie die neuen
// Puffer mit. Einrichtung mit Bezugspunkt auf einem Streifen wandert mit.
// Die Hallenmeshes haben zusammen rund 1,8 Mio. Ecken; die beiden Läufe
// darüber sind darum eigene Funktionen ohne await (die Engine übersetzt
// sie dann ganz), pause kommt zwischen ihren Häppchen.
// Liefert { moved: Dreiecke je Streifen, split, furniture } oder null.
const SHIFT_CHUNK = 16384;
// Ecken i0..i1: x im Modellraum für die im Höhen- und Tiefenband (ok = 1)
function shiftScanCorners(pa, m, X, ok, i0, i1, y0, y1, z0, z1) {
  for (let i = i0; i < i1; i++) {
    const x = pa[i * 3], y = pa[i * 3 + 1], z = pa[i * 3 + 2];
    const wy = m[1] * x + m[5] * y + m[9] * z + m[13], wz = m[2] * x + m[6] * y + m[10] * z + m[14];
    if (wy < y0 || wy > y1 || wz < z0 || wz > z1) continue;
    X[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
    ok[i] = 1;
  }
}
// Dreiecke t0..t1: ganz im Band und nicht ganz links von lo oder rechts von
// hi. Ihre Nummern kommen nach hits ab h; liefert das neue h.
function shiftScanTris(I, X, ok, t0, t1, lo, hi, hits, h) {
  for (let t = t0; t < t1; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    if (!(ok[a] & ok[b] & ok[c])) continue;
    const xa = X[a], xb = X[b], xc = X[c];
    if ((xa <= lo && xb <= lo && xc <= lo) || (xa >= hi && xb >= hi && xc >= hi)) continue;
    hits[h++] = t;
  }
  return h;
}
async function shiftHallFloor(model, S, skip, furn, pause = noPause) {
  model.updateMatrixWorld(true);
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const [y0, y1] = S.y, [z0, z1] = S.z, e = 0.01;
  const cuts = [...new Set(S.strips.flatMap(([a, b]) => [a, b]))].sort((p, q) => p - q);
  const box = new THREE.Box3(new THREE.Vector3(cuts[0], y0, z0 - e), new THREE.Vector3(cuts[cuts.length - 1], y1, z1 + e));
  const stripOf = (lo, hi) => S.strips.findIndex(([a, b]) => lo >= a - e && hi <= b + e);
  const meshes = [], uses = new Map(), owners = new Map();
  model.traverse((n) => {
    if (!n.isMesh) return;
    uses.set(n.geometry, (uses.get(n.geometry) || 0) + 1);
    for (const a of Object.values(n.geometry.attributes)) owners.set(a, [...(owners.get(a) || []), n.geometry]);
    if (!n.geometry.index || n.geometry.groups.length) return;
    for (let p = n; p; p = p.parent) if (skip.has(p)) return;
    meshes.push(n);
  });
  const moved = S.strips.map(() => 0), M = new THREE.Matrix4(), Mi = new THREE.Matrix4(), bb = new THREE.Box3(), v = new THREE.Vector3();
  let split = 0;
  for (const mesh of meshes) {
    await pause();
    const g = mesh.geometry, P = g.attributes.position;
    if (uses.get(g) > 1 || !(P.array instanceof Float32Array) || P.isInterleavedBufferAttribute || P.normalized) continue;
    M.multiplyMatrices(toModel, mesh.matrixWorld);
    if (!g.boundingBox) g.computeBoundingBox();
    if (!bb.copy(g.boundingBox).applyMatrix4(M).intersectsBox(box)) continue;
    const n0 = P.count, X = new Float32Array(n0), ok = new Uint8Array(n0);
    for (let i = 0; i < n0; i += SHIFT_CHUNK) {
      await pause();
      shiftScanCorners(P.array, M.elements, X, ok, i, Math.min(n0, i + SHIFT_CHUNK), y0, y1, z0 - e, z1 + e);
    }
    const I = g.index.array, T = I.length / 3, hits = new Int32Array(T);
    let nh = 0;
    for (let t = 0; t < T; t += SHIFT_CHUNK) {
      await pause();
      nh = shiftScanTris(I, X, ok, t, Math.min(T, t + SHIFT_CHUNK), cuts[0] + e, cuts[cuts.length - 1] - e, hits, nh);
    }
    if (!nh) continue;
    // Verschiebung je Streifen im Knotenraum
    Mi.copy(M).invert();
    const o0 = new THREE.Vector3().applyMatrix4(Mi);
    const shift = S.strips.map(([, , by]) => new THREE.Vector3(by, 0, 0).applyMatrix4(Mi).sub(o0));
    // neue Ecken hinter den alten: Kopien (copy: alte Ecke, Streifen; remap
    // je Streifen alte → neue Nummer) und Teilecken (part: [a, b, c,
    // Gewichte, Streifen oder -1]). sub: Dreieck, Streifen (-2 geteilt),
    // bei geteilten die Vielecke als Nummern in part
    const remap = S.strips.map(() => null), copy = [], part = [], sub = [];
    const corner = (i, s) => {
      const r = (remap[s] ??= new Int32Array(n0).fill(-1));
      if (r[i] < 0) { r[i] = n0 + copy.length / 2; copy.push(i, s); }
    };
    let extra = 0;
    for (let h = 0; h < nh; h++) {
      if (!(h % SHIFT_CHUNK)) await pause();
      const t = hits[h], a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
      const lo = Math.min(X[a], X[b], X[c]), hi = Math.max(X[a], X[b], X[c]);
      const s = stripOf(lo, hi);
      if (s >= 0) { sub.push(t, s, null); corner(a, s); corner(b, s); corner(c, s); moved[s]++; continue; }
      // an jeder Kante dazwischen teilen: Ecken als Gewichte über a, b, c
      let ps = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]];
      const xw = (w) => w[0] * X[a] + w[1] * X[b] + w[2] * X[c];
      for (const k of cuts) {
        if (!(lo < k - e && hi > k + e)) continue;
        const next = [];
        for (const poly of ps) {
          const L = [], R = [];
          for (let q = 0; q < poly.length; q++) {
            const p0 = poly[q], p1 = poly[(q + 1) % poly.length], x0 = xw(p0) - k, x1 = xw(p1) - k;
            (x0 < 0 ? L : R).push(p0);
            if ((x0 < 0) !== (x1 < 0)) {
              const f = x0 / (x0 - x1), w = p0.map((u, r) => u + (p1[r] - u) * f);
              L.push(w); R.push(w);
            }
          }
          for (const q of [L, R]) if (q.length >= 3) next.push(q);
        }
        ps = next;
      }
      if (!ps.length) continue;
      const polys = ps.map((poly) => {
        const xs = poly.map(xw), s2 = stripOf(Math.min(...xs), Math.max(...xs));
        if (s2 >= 0) moved[s2]++;
        return poly.map((w) => { part.push([a, b, c, w, s2]); return part.length - 1; });
      });
      sub.push(t, -2, polys);
      split++;
      extra += polys.reduce((q, ids) => q + ids.length - 2, 0) - 1;
    }
    if (!copy.length && !part.length) continue;
    // Teilecken stehen hinter den Kopien
    const nc = copy.length / 2, n1 = n0 + nc + part.length, base = n0 + nc;
    // Puffer verlängern: alte Ecken bleiben, die neuen hängen dahinter
    for (const [name, A] of Object.entries(g.attributes)) {
      await pause();
      const k = A.itemSize, B = new THREE.BufferAttribute(new A.array.constructor(n1 * k), k, A.normalized);
      const pos = name === 'position', src = A.isInterleavedBufferAttribute ? null : A.array, dst = B.array;
      if (src) {
        dst.set(src.subarray(0, n0 * k));
        for (let j = 0; j < nc; j++) {
          const i = copy[j * 2], s = copy[j * 2 + 1], o = (n0 + j) * k;
          for (let r = 0; r < k; r++) dst[o + r] = src[i * k + r];
          if (pos) { const d = shift[s]; dst[o] += d.x; dst[o + 1] += d.y; dst[o + 2] += d.z; }
        }
      } else {
        for (let i = 0; i < n0; i++) for (let r = 0; r < k; r++) B.setComponent(i, r, A.getComponent(i, r));
        for (let j = 0; j < nc; j++) for (let r = 0; r < k; r++) B.setComponent(n0 + j, r, A.getComponent(copy[j * 2], r));
      }
      for (let j = 0; j < part.length; j++) {
        const [a, b, c, w, s] = part[j];
        for (let r = 0; r < k; r++) {
          let val = A.getComponent(a, r) * w[0] + A.getComponent(b, r) * w[1] + A.getComponent(c, r) * w[2];
          if (pos && s >= 0) val += shift[s].getComponent(r);
          B.setComponent(base + j, r, val);
        }
      }
      for (const og of owners.get(A) || []) og.setAttribute(name, B);
    }
    // Dreiecksliste: die alte, darin die gewanderten umgezeigt; ein geteiltes
    // Dreieck nimmt sein erstes Teil auf, die übrigen hängen hinten an
    const J = new (n1 > 65535 ? Uint32Array : I.constructor)(I.length + extra * 3);
    J.set(I);
    let o = I.length;
    for (let q = 0; q < sub.length; q += 3) {
      const t = sub[q], s = sub[q + 1];
      if (s >= 0) { const r = remap[s]; for (let u = 0; u < 3; u++) J[t * 3 + u] = r[I[t * 3 + u]]; continue; }
      let first = true;
      for (const ids of sub[q + 2]) for (let u = 1; u + 1 < ids.length; u++) {
        const at = first ? t * 3 : o;
        J[at] = base + ids[0]; J[at + 1] = base + ids[u]; J[at + 2] = base + ids[u + 1];
        if (first) first = false; else o += 3;
      }
    }
    g.setIndex(new THREE.BufferAttribute(J, 1));
    // Hülle: die alten Ecken bleiben im Puffer, also nur die neuen dazu
    const Q = g.attributes.position;
    for (let i = n0; i < n1; i++) g.boundingBox.expandByPoint(v.fromBufferAttribute(Q, i));
    g.boundingSphere = g.boundingBox.getBoundingSphere(g.boundingSphere ?? new THREE.Sphere());
    for (const og of owners.get(Q) || []) if (og !== g) { og.boundingBox = g.boundingBox.clone(); og.boundingSphere = g.boundingSphere.clone(); }
  }
  // Einrichtung: Bezugspunkt auf einem Streifen
  let furniture = 0;
  for (const f of furn) {
    const A = f.userData.anchor;
    if (!(A[2] >= z0 && A[2] < z1)) continue;
    const s = S.strips.findIndex(([a, b]) => A[0] >= a && A[0] < b);
    if (s < 0) continue;
    const by = S.strips[s][2];
    Mi.multiplyMatrices(toModel, f.parent.matrixWorld).invert();
    f.position.add(new THREE.Vector3(by, 0, 0).applyMatrix4(Mi).sub(new THREE.Vector3().applyMatrix4(Mi)));
    f.userData.anchor = [A[0] + by, A[1], A[2]];
    furniture++;
  }
  model.updateMatrixWorld(true);
  return moved.some((q) => q) ? { moved, split, furniture } : null;
}

// Aufzugsschacht aus dem Spiel (15.10.2026). Fährt das Feld ab, öffnet sich
// darunter der Schacht des mittleren persönlichen Hangars: der Bausatz aus
// hangar_medtop_001 (public/hangar/lift/<kit>.glb und .json, PC-Auftrag
// .planning/notes/hangar-schacht.md) mit Wand 40 m, Rippe 8 m, Ecke,
// Randleiste 16 m und zwei Warnlampen. Das Spiel reiht die Teile um seine
// 56 × 88 m; hier stehen sie nach denselben Regeln um das Feld der Halle:
// eine Ecke in jeder Schachtecke, die Längswand aus Wand, Rippe und Wand,
// die Querwand aus Rippe, Wand und Rippe. Deren Wand steht mittig, ihre
// Enden stecken hinter den Längswänden, wie im Spiel hinter den Ecken.
// Randleisten laufen rundum. `long`/`cross`: [Teil, Anfang] entlang der Wand
// in Metern ab ihrer linken Innenecke (von der Schachtmitte aus gesehen);
// `lamps`: die Warnlampe light_0 auf jeder Rippenmitte. Ihre Höhe kommt aus
// den Spiellampen. Tief ist der Schacht wie im Spiel (Rand 4 m, Wand 32 m,
// also 36 m); höhere Schiffe bekommen darüber Lagen aus den Oberteilen
// (20 m), so wie der Bausatz sie stapelt.
// verify:hangar-hall [11] liest den Block aus dem ausgelieferten Viewer und
// prüft ihn gegen die Schachtdatei und das Feld aus HALL_LIFT.
const HALL_SHAFT = /* hall-shaft */ {
  "revelyork-single": { "kit": "medtop", "long": [["wall", 4], ["rib", 44], ["wall", 52]], "cross": [["wall", -4], ["rib", 4], ["rib", 20]], "lamps": { "long": [48], "cross": [8, 24] } }
} /* /hall-shaft */;
// Lagen über der Wand: Oberteile von Wand, Rippe und Ecke (der Bausatz
// trennt sie bei 12 m Höhe: Unterteil 12 m, Oberteil 20 m)
const SHAFT_SPLIT = 12;
const SHAFT_WEAR_BREAK = 0.9;   // wie stark die Helligkeit der Wear-Karte die Maskengrenze ausfranst
// Rand der Öffnung. Die Randleiste des Spiels ist unter dem Hallenboden
// eine 3 m tiefe Nische (Decke 0,25 m unter dem Boden, Sohle 3,75 m), und
// darin liegt das Schachttor, wenn es offen ist: Flügel und Stirnplatten
// schieben sich aus ihr über die Öffnung. Die Bodenplatte der Halle ist am
// Schnitt des Felds offen (in der Halle schließt das Feld an) und bekommt
// an der Öffnung ihre Stirn (shaftEdge).
// 16.10.2026 (Krisz: „zu dünn, ... als wäre es aus papier“): Von oben sah
// man durch die offene Platte in die Nische. Damals wurde die Nische 0,5 m
// flach und die Stirn 1 m hoch. 18.10. abends (Krisz: „das was den schaft
// zu macht kommt einfach so aus der wand heraus“): Das Tor schob sich so
// aus der Stirn und der flachen Rückwand. Jetzt ist die Nische wieder so
// tief wie im Spiel, die Stirn reicht nur bis an ihre Decke, und nach hinten
// wird es dunkel (SHAFT_POCKET, hgPocket im Hallenshader): Unter den Boden
// fällt kaum Licht, das Tor kommt aus einem dunklen Schlitz.
const SHAFT_RIM_DEPTH = 3;      // Nische so tief (wie im Spiel)
const SHAFT_SLOT_LIP = 0.25;    // Stirn der Bodenplatte bis an die Decke der Nische
const SHAFT_POCKET = [0.1, 1.8, 3.3, 0.2];   // hinter der Wandebene: dunkel von .. bis (m), dahinter (Wand der Nische) keine Wirkung; Rest-Licht
const SHAFT_EDGE_GAP = 0.02;   // Stirn so weit hinter der Wandebene: Die Plattform fährt davor vorbei
const SHAFT_RIMS = { rim: ['z'], rim_8: ['z'], rim_corner: ['x', 'z'] };   // Tiefenachsen der Randleisten

// Teile eines Schachtbausatzes als einfache Geometrien je Material, im
// Bezugssystem des Teils: Lage, Normale, Abdunkelung aus dem Spiel
// (Rotkanal der Eckfarben, wie die Halle). `band`: nur das Oberteil, auf
// 0 heruntergesetzt.
function shaftPieces(node, band) {
  node.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(node.matrixWorld).invert(), M = new THREE.Matrix4(), v = new THREE.Vector3();
  const out = [];
  node.traverse((m) => {
    if (!m.isMesh) return;
    const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, U = g.attributes.uv;
    if (!P || !N) return;
    M.multiplyMatrices(inv, m.matrixWorld);
    const nm = new THREE.Matrix3().getNormalMatrix(M), n = new THREE.Vector3();
    const pos = new Float32Array(P.count * 3), nor = new Float32Array(P.count * 3), sh = new Float32Array(P.count);
    // Texturkoordinaten des Spiels und die Mischmaske der Wear-Schicht
    // (COLOR_0.a: 1 Grundlack, 0 Abnutzung), seit Schacht-Tiefe 17.10.2026
    const uv = U ? new Float32Array(P.count * 2) : null, wear = new Float32Array(P.count);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(M);
      if (band) v.y -= SHAFT_SPLIT;
      pos.set([v.x, v.y, v.z], i * 3);
      n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      nor.set([n.x, n.y, n.z], i * 3);
      sh[i] = C ? C.getX(i) : 1;
      wear[i] = C && C.itemSize === 4 ? 1 - C.getW(i) : 0;
      if (uv) { uv[i * 2] = U.getX(i); uv[i * 2 + 1] = U.getY(i); }
    }
    const I = g.index ? g.index.array : Uint32Array.from({ length: P.count }, (_, i) => i);
    let idx = I;
    if (band) {
      // nur Dreiecke, deren Mitte über der Trennung liegt
      const keep = [];
      for (let t = 0; t + 2 < I.length; t += 3) {
        const y = (pos[I[t] * 3 + 1] + pos[I[t + 1] * 3 + 1] + pos[I[t + 2] * 3 + 1]) / 3;
        if (y > 0) keep.push(I[t], I[t + 1], I[t + 2]);
      }
      idx = Uint32Array.from(keep);
    }
    if (idx.length) out.push({ mat: m.material, pos, nor, sh, wear, idx, uv });
  });
  return out;
}

// Randleiste mit Nische bis SHAFT_RIM_DEPTH: im Bezugssystem des Teils
// (y ab 0 bis h, Wand bei <= 0 auf den Achsen `axes`) rückt, was tiefer
// hinter der Wandebene liegt, auf diese Tiefe vor, die Decke mit; die obere
// Lippe tritt hinter die Stirn der Bodenplatte zurück. Unten der Sockel
// (y 0) bleibt, wie er ist, und die untere Lippe vorn auch.
function rimShallow(parts, axes, h) {
  const lip = SHAFT_EDGE_GAP + 0.02;
  for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) {
    const y = p.pos[i + 1], top = y > h - 0.3;
    if (y < 0.05) continue;
    for (const ax of axes) {
      const j = i + (ax === 'x' ? 0 : 2), c = p.pos[j];
      if (c < -0.01) p.pos[j] = Math.max(c, -SHAFT_RIM_DEPTH);
      else if (c <= 0.01 && top) p.pos[j] = -lip;
    }
  }
  return parts;
}

// Baut den Schacht im Schachtraum: Ursprung in der Feldmitte auf
// Bodenhöhe, x quer (Feldbreite), z längs, y oben. Liefert { group, pit,
// tris, parts, depth, fit(tiefe) }: fit legt Lagen dazu oder nimmt sie weg,
// bis der Schacht mindestens so tief ist (je Material ein Mesh, also ein
// Zeichenbefehl).
function buildShaft(kit, info, L, lay) {
  const node = (r) => kit.getObjectByName(r);
  const size = (r) => info.modules?.[r]?.size;
  for (const r of ['wall', 'wall_upper', 'rib', 'corner', 'rim', 'rim_corner', 'light_0', 'light_1']) if (!node(r)) throw new Error(`Schacht ${lay.kit}: Teil ${r} fehlt`);
  const hx = (L.to[0] - L.from[0]) / 2, hz = (L.to[1] - L.from[1]) / 2;
  const wallH = size('wall')[1], bandH = size('wall_upper')[1], rimL = size('rim')[0], rim8 = size('rim_8')?.[0] ?? 0;
  const depth0 = info.shaft?.depth ?? 36, rimY = -(depth0 - wallH);
  const lampY = (() => {
    const ys = (info.lights || []).filter((l) => l.node === 'light_0').map((l) => l.pos[1]);
    return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : rimY - 5.4;
  })();
  const cache = new Map();
  const piece = (r, band = false) => {
    const k = `${r}|${band}`;
    if (!cache.has(k)) cache.set(k, SHAFT_RIMS[r] ? rimShallow(shaftPieces(node(r), band), SHAFT_RIMS[r], size(r).at(-1)) : shaftPieces(node(r), band));
    return cache.get(k);
  };
  // die vier Wände, je mit linker Innenecke und Drehung um y
  const sides = [
    { len: 2 * hx, kind: 'cross', o: [-hx, -hz], rot: 0 },
    { len: 2 * hz, kind: 'long', o: [hx, -hz], rot: -Math.PI / 2 },
    { len: 2 * hx, kind: 'cross', o: [hx, hz], rot: Math.PI },
    { len: 2 * hz, kind: 'long', o: [-hx, hz], rot: Math.PI / 2 },
  ];
  const place = (s, a, y) => {
    const c = Math.cos(s.rot), sn = Math.sin(s.rot);
    return new THREE.Matrix4().makeRotationY(s.rot).setPosition(s.o[0] + a * c, y, s.o[1] - a * sn);
  };
  const BAND = { wall: 'wall_upper', rib: 'rib', corner: 'corner' };
  function layout(bands) {
    const list = [];   // [Teile, Matrix]
    const full = rimY - bands * bandH - wallH;
    for (const s of sides) {
      list.push([piece('corner'), place(s, 0, full)], [piece('rim_corner'), place(s, 0, rimY)]);
      for (let b = 0; b < bands; b++) list.push([piece('corner', true), place(s, 0, rimY - (b + 1) * bandH)]);
      for (const [r, a] of lay[s.kind]) {
        list.push([piece(r), place(s, a, full)]);
        for (let b = 0; b < bands; b++) list.push([r === 'wall' ? piece(BAND.wall) : piece(BAND[r], true), place(s, a, rimY - (b + 1) * bandH)]);
      }
      for (const a of lay.lamps[s.kind]) list.push([piece('light_0'), place(s, a, lampY)]);
      let a = 0;
      for (; a + rimL <= s.len + 1e-3; a += rimL) list.push([piece('rim'), place(s, a, rimY)]);
      if (rim8) for (; a + rim8 <= s.len + 1e-3; a += rim8) list.push([piece('rim_8'), place(s, a, rimY)]);
    }
    return list;
  }
  // je Material ein Mesh, die Teile mit ihren Matrizen hineingeschrieben
  function merge(list) {
    const by = new Map();
    for (const [parts, M] of list) for (const p of parts) {
      if (!by.has(p.mat)) by.set(p.mat, []);
      by.get(p.mat).push([p, M]);
    }
    const meshes = [], v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
    let tris = 0;
    for (const [mat, items] of by) {
      let nv = 0, ni = 0;
      for (const [p] of items) { nv += p.pos.length / 3; ni += p.idx.length; }
      const withUv = items.every(([p]) => p.uv);
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), sh = new Uint8Array(nv * 3), idx = new Uint32Array(ni), uv = withUv ? new Float32Array(nv * 2) : null;
      let ov = 0, oi = 0;
      for (const [p, M] of items) {
        nm.getNormalMatrix(M);
        const cnt = p.pos.length / 3;
        for (let i = 0; i < cnt; i++) {
          v.fromArray(p.pos, i * 3).applyMatrix4(M).toArray(pos, (ov + i) * 3);
          n.fromArray(p.nor, i * 3).applyMatrix3(nm).normalize().toArray(nor, (ov + i) * 3);
          // hgShade: R Abdunklung, G Abnutzung (Wear-Maske), B wie R
          const k = (ov + i) * 3, d = Math.round(Math.min(1, Math.max(0, p.sh[i])) * 255);
          sh[k] = d; sh[k + 1] = Math.round(Math.min(1, Math.max(0, p.wear[i])) * 255); sh[k + 2] = d;
        }
        if (uv) uv.set(p.uv, ov * 2);
        for (let i = 0; i < p.idx.length; i++) idx[oi + i] = p.idx[i] + ov;
        ov += cnt; oi += p.idx.length;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('hgShade', new THREE.BufferAttribute(sh, 3, true));
      if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingBox(); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat);
      mesh.name = `shaft:${mat.name}`;
      mesh.userData.noUv = !uv;
      // Das Material liest seine Karten über die Koordinaten des Spiels
      if (uv) mat.userData.shaftUv = true;
      meshes.push(mesh);
      tris += ni / 3;
    }
    return { meshes, tris, parts: list.length };
  }
  // group: hängt in der Halle; pit: der Schacht, sichtbar nur, solange das
  // Feld abgefahren ist (in Ruhe deckt es ihn zu). Die Ecklampen light_1
  // stehen auf dem Hallenboden an den Feldecken und bleiben stehen.
  const group = new THREE.Group(), pit = new THREE.Group();
  group.name = 'shaft'; pit.name = 'shaft:pit';
  group.add(pit);
  const rest = merge(sides.map((s) => [piece('light_1'), place(s, 0, 0)]));
  for (const m of rest.meshes) group.add(m);
  const sh = { group, pit, tris: 0, restTris: rest.tris, parts: 0, bands: -1, depth: depth0, depth0, hx, hz, rimY, lampY, materials: new Set(rest.meshes.map((m) => m.material)) };
  let walls = [];
  sh.fit = (d) => {
    const bands = Math.max(0, Math.ceil((d - depth0 - 0.05) / bandH));
    if (bands === sh.bands) return false;
    for (const m of walls) { m.geometry.dispose(); pit.remove(m); }
    const r = merge(layout(bands));
    walls = r.meshes;
    for (const m of walls) { pit.add(m); sh.materials.add(m.material); }
    Object.assign(sh, { tris: r.tris, parts: r.parts, bands, depth: depth0 + bands * bandH });
    return true;
  };
  sh.fit(depth0);
  // Beiwerk (SHAFT_DECO) auf die Wände der Grundtiefe; bleibt beim Vertiefen
  // stehen wie die Lampen, deren Höhe ebenfalls aus dem Spiel kommt
  const deco = shaftDecoList(kit, info, hx, hz, lay);
  if (deco.length) {
    const r = merge(deco);
    for (const m of r.meshes) { m.material.userData.deco = true; pit.add(m); sh.materials.add(m.material); }
    Object.assign(sh, { decoTris: r.tris, decoParts: r.parts });
  }
  return sh;
}

// Schachttor aus dem Spiel (18.10.2026, Krisz: „wenn die platform
// runterfährt soll auch das loch oder die schacht oben zugehen damit man
// das nicht sieht dass das schiff einfach nur dahinploppt“): das Tor des
// mittleren Hangars (public/hangar/lift/medtop-tor.glb und .json, PC-Auftrag
// .planning/notes/hangar-schachttor.md). Je Seite drei Flügel, die sich in
// der Mitte treffen, zwei Stirnplatten an den Enden, darunter Riegel,
// Zahnstangen und Zylinder; jedes Teil mit seiner Bahn aus door_close und
// door_open (keys, Zeit in Spielsekunden). Das Spiel öffnet 56 × 88 m, unser
// Feld ist 32 × 96 m. Quer bleibt das Spielmaß: Die zwei inneren Flügel je
// Seite decken genau ±16,2 m, und sie fahren im Spiel erst ab 16,5 m in die
// Mitte, vorher liegen sie unter unserem Hallenboden. Längs streckt sich
// das Tor um 96/88 auf die Feldlänge. Ein Teil zählt, wenn es irgendwann
// mehr als HALL_GATE.reach ins Feld reicht und offen ganz draußen liegt. So
// fallen die äußeren Flügel weg (0,1 m im Feld) und die vier Eckstücke: Zwei
// erreichen das Feld nie, die zwei an den Enden schieben sich beim Öffnen
// 10 m hinein und stünden unserer Plattform im Weg.
// Materialien mit denselben Karten werden eins, ihre Grundfarbe geht als
// Abdunkelung in hgShade: Die vier Lacke des Tors teilen eine Karte und
// unterscheiden sich nur in der Helligkeit. Je Material ein BatchedMesh,
// jedes Teil darin eine Instanz, die gatePose längs ihrer Bahn schiebt.
// `ms`: so lange dauert hier eine Bahn des Spiels (dort 12,5 s mal 1,2).
// Eine Nacht lief alles im Takt des Spiels, 15 s je Bahn und Fahrt; Krisz
// am 21.10.2026: „gesamt animation ist viel zu langsam“. Seitdem wieder
// der flotte Takt, und die Aufnahmen sind auf ihn geschnitten
// (build-hangar-sound.mjs, SND_HIT). `clear`: so weit bleibt die
// Oberkante des Schiffs unter dem Tor; `lead`: so lange vor dem Halt der
// Plattform deckt das Tor das Feld schon ganz. Die Fahrt hinab dauert
// dafür, wo nötig, länger als LIFT_DOWN_MS (liftDownMs):
// Bis 18.10. war das Tor erst nach dem Halt zu, unten sah man das Feld mit
// Schiff und Gerät im offenen Schacht (Krisz, Bild 20:28; gewünscht war
// „während die Plattform runterfährt, schließt sich der Schacht“).
// verify:hangar-hall [15] rechnet dieselbe Auswahl gegen die Dateien in dist/.
const HALL_GATE = /* hall-gate */ { "reach": 0.25, "ms": 1300, "clear": 0.4, "lead": 200 } /* /hall-gate */;
const GATE_BLEND_MS = 250;   // kehrt das Tor unterwegs um: so lange von der Lage auf die neue Bahn
const GATE_SLACK_MS = 80;    // die Oberkante des neuen Schiffs kommt erst so lange nach dem offenen Tor
const GATE_GLOW = 2.5;       // Leuchtstreifen in den Mittelflügeln
// Finish des Tors (20.10.2026, Krisz: „in der mitte die zylinder sind
// verbuggt iwi, ganze tor was oben schacht zu macht hat nicht den selben
// finish wie der rest“). Am Render aus seinem Blickwinkel drei Ursachen:
// Das Metall des Tors (metal_a_046: Kolben, Dichtleisten, Flanken der
// Flügel) ist im Spiel blankes Metall mit Grundfarbe 0,55. Auf 0,4 Metall
// gedeckelt wurde es heller Lack und leuchtete in der Fuge als weiße
// Klötze; es nimmt jetzt die Einstellung der Bodenplatten der Halle
// (Stahlgrau). Unter dem Boden lag das Tor im vollen Hallenlicht, obwohl
// über ihm nur ein Schlitz offen ist: Es dunkelt mit der Tiefe unter dem
// Hallenboden auf das Restlicht der Nische (GATE_SLOT, ab .. bis in m).
// Und die Lacke tragen im Export eine glatte Einheitskarte (ein Grau,
// flache Normalen), während Boden und Feld daneben Kratzer und Flecken
// zeigen: Das Tor bekommt die Schmutzkarte des weißen Hallenlacks
// (metal_white_03, auch auf dem Feld), im Raum des Teils projiziert, damit
// sie mitfährt (GATE_GRIME: Kachel in m wie im Spiel, Verstärkung). Die
// Wear-Karte des Schachts war am Render zu fleckig, das Tor sah aus wie
// Beton.
const GATE_SLOT = [0.3, 1.2];
const GATE_GRIME = [4, 2];
// Oberseite wie der Hallenboden (20.10.2026 abends, Krisz: „warum kannst du
// das schliess tor gleiches finish und material undso als den rest des
// bodens machen“). Am Render lag neben dem glatten, spiegelnden Boden ein
// stumpfes Grau: Die Lacke des Tors (paint_b_*) sind im Spiel matt, der
// Boden (metal_white_03) ist glatter Lack mit Kratzern. Die Lacke nehmen
// jetzt Farbe, Karten und Glätte des Bodens; die Streifen bleiben so viel
// dunkler wie im Spiel (hgShade), der blaue Lack behält seine Farbe. Die
// Karte liegt im Maßstab des Bodens (4 m je Kachel, am Hallenmodell
// gemessen) von oben auf jedem Teil, gerechnet im geschlossenen Stand,
// damit sie mitfährt und die zwei Flügel in der Mitte aneinanderpassen.
const GATE_FLOOR = { re: /_mtl_paint_b_/, tile: 4 };
// Lackfarben des Tors: Die Lacke paint_b_* sind Palettenlacke, das Spiel
// färbt sie mit der Palette am Tor (info.palette, 19.10.2026: Hellgrau,
// Dunkelgrau, Dunkelblau). Der Export trug die Palette des Behälters (fast
// schwarz, linear 0,007 bis 0,032); bis dahin hob GATE_PAINT sie zu einem
// stumpfen Grau an (Krisz 19.10. 13:37: „textur mässig undso passts auch
// nicht“). Jetzt tragen sie die Farbe des Spiels, die übrigen Materialien
// ihre eigene Tönung wie im Schacht.
const GATE_PALETTE = ['', 'primary', 'secondary', 'tertiary'];
// Offen liegt jedes Teil so tief in der Nische unter dem Boden, dass es ganz
// im dunklen Teil liegt (SHAFT_POCKET), und nicht tiefer. Die Stirnplatten
// lagen in der Mündung, ihre Front sah aus wie ein Stück Wand, aus dem sie
// dann herausfuhren (Krisz, 18.10. abends). Im Spiel deckt dort ein
// Rahmenstück die Mündung, das in unser Feld nicht passt. Ihre Bahn wird
// dafür vom geschlossenen Stand aus gestreckt. Die Flügel lagen offen wie im
// Spiel 12 m hinter unserer Wand (der Spielschacht ist 56 m breit, unser
// Feld 32 m), hinter der Rückwand der Nische; ihre Bahn endet seit 19.10.
// hier (buildGate).
const GATE_STOW = SHAFT_POCKET[1] + 0.2;

// Zwischen den Stützstellen einer Bahn monoton kubisch (Fritsch-Carlson,
// wie PCHIP) statt geradlinig (20.10.2026, Krisz: „smoother animation“):
// Geradlinig sprang das Tempo an jeder Stützstelle, beim Tor alle 43 ms, bei
// der Plattform alle 60 bis 90 ms; man sah es als leises Stottern. Kubisch
// ist das Tempo stetig; monoton heißt, kein Teil schießt über eine
// Stützstelle hinaus (etwa in die Wand der Nische), flache Abschnitte bleiben
// flach. Durch die Stützstellen selbst geht die Bahn wie vorher.
// Steigung der Spalte j an Stützstelle n von keys ([t, …], aufsteigend)
function pchipSlope(keys, n, j) {
  const c = keys[n], p = keys[n - 1], q = keys[n + 1];
  const h0 = p ? c[0] - p[0] : 0, h1 = q ? q[0] - c[0] : 0;
  const d0 = h0 > 1e-9 ? (c[j] - p[j]) / h0 : null, d1 = h1 > 1e-9 ? (q[j] - c[j]) / h1 : null;
  if (d0 === null && d1 === null) return 0;
  if (d0 === null || d1 === null) {
    // Rand: aus den nächsten zwei Abschnitten, ohne Vorzeichenwechsel
    const d = d0 ?? d1, r = d0 === null ? keys[n + 2] : keys[n - 2], h = d0 === null ? h1 : h0;
    const h2 = r ? Math.abs(r[0] - (d0 === null ? q[0] : p[0])) : 0;
    if (!(h2 > 1e-9)) return d;
    const e = d0 === null ? (r[j] - q[j]) / h2 : (p[j] - r[j]) / h2;
    let m = ((2 * h + h2) * d - h * e) / (h + h2);
    if (Math.sign(m) !== Math.sign(d)) m = 0;
    else if (Math.sign(d) !== Math.sign(e) && Math.abs(m) > Math.abs(3 * d)) m = 3 * d;
    return m;
  }
  if (d0 * d1 <= 0) return 0;
  const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
  return (w1 + w2) / (w1 / d0 + w2 / d1);
}
// Wert der Spalte j im Abschnitt keys[i-1]..keys[i] bei f (0..1)
function pchipAt(keys, i, f, j) {
  const a = keys[i - 1], b = keys[i], h = b[0] - a[0];
  if (!(h > 1e-9)) return b[j];
  const f2 = f * f, f3 = f2 * f;
  return (2 * f3 - 3 * f2 + 1) * a[j] + (f3 - 2 * f2 + f) * h * pchipSlope(keys, i - 1, j)
    + (3 * f2 - 2 * f3) * b[j] + (f3 - f2) * h * pchipSlope(keys, i, j);
}
// Lage einer Bahn ([t, x, y, z], aufsteigend) zur Zeit tau, nach out
function gateAt(keys, tau, out) {
  if (tau <= keys[0][0]) return out.set(keys[0][1], keys[0][2], keys[0][3]);
  let i = 1;
  while (i < keys.length - 1 && keys[i][0] < tau) i++;
  const a = keys[i - 1], b = keys[i];
  if (tau >= b[0]) return out.set(b[1], b[2], b[3]);
  const f = (tau - a[0]) / (b[0] - a[0] || 1);
  return out.set(pchipAt(keys, i, f, 1), pchipAt(keys, i, f, 2), pchipAt(keys, i, f, 3));
}
// Drehung einer Bahn ([t, qx, qy, qz, qw], aufsteigend) zur Zeit tau, nach out
const GATE_Q = new THREE.Quaternion();
function gateRot(keys, tau, out) {
  if (tau <= keys[0][0]) return out.fromArray(keys[0], 1);
  let i = 1;
  while (i < keys.length - 1 && keys[i][0] < tau) i++;
  const a = keys[i - 1], b = keys[i], f = Math.min(1, (tau - a[0]) / (b[0] - a[0] || 1));
  return out.fromArray(a, 1).slerp(GATE_Q.fromArray(b, 1), f);
}

// Materialien mit denselben Karten legen Tor und Rand zusammen: eins (das
// hellste) je Schlüssel, die übrigen behalten ihre Helligkeit über die
// Abdunkelung (hgShade ist ein Wert, ein farbiger Lack wie der blaue des
// Tors bleibt darum für sich)
const matLum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const matHue = (c) => { const hi = Math.max(c.r, c.g, c.b); return hi > 0 && (hi - Math.min(c.r, c.g, c.b)) / hi > 0.3 ? `|${c.getHexString()}` : ''; };
const matKey = (m) => [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.emissiveMap].map((t) => t?.uuid ?? '-').join('|') + `|${m.alphaTest}|${m.transparent}|${m.side}|${m.metalness}|${m.roughness}${matHue(m.color)}`;

// Baut das Tor im Schachtraum (sh aus buildShaft; inner: Öffnung des Spiels
// [quer, längs]). Liefert { group, parts, batches, used, dropped, tris, T,
// ease, bottom, … }: parts je Teil die Bahnen und die Instanzen, ease die
// Fahrkurve der Plattform aus dem Spiel (0..1 über die Zeit 0..1) oder null.
function buildGate(scene, info, sh, inner) {
  const sz = (2 * sh.hz) / (inner?.[1] ?? 88), T = Math.max(info.anim?.close?.s ?? 0, info.anim?.open?.s ?? 0);
  if (!(sz > 0) || !(T > 0)) throw new Error('Schachttor: Öffnung oder Dauer fehlt');
  // Wie weit ein Teil an der Stelle p ins Feld reicht (< 0: gar nicht)
  const into = (lo, hi, p) => Math.min(
    Math.min(p[0] + hi[0], sh.hx) - Math.max(p[0] + lo[0], -sh.hx),
    Math.min((p[2] + hi[2]) * sz, sh.hz) - Math.max((p[2] + lo[2]) * sz, -sh.hz));
  const parts = [], dropped = [];
  let bottom = 0;
  for (const p of info.parts || []) {
    const node = scene.getObjectByName(p.node), keys = p.keys;
    const pieces = node ? shaftPieces(node, false) : [];
    if (!pieces.length || !(keys?.close?.length > 1) || !(keys?.open?.length > 1)) { dropped.push(`${p.node} fehlt`); continue; }
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const q of pieces) for (let i = 0; i < q.pos.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], q.pos[i + a]); hi[a] = Math.max(hi[a], q.pos[i + a]); }
    const reach = Math.max(...[...keys.close, ...keys.open].map((k) => into(lo, hi, [k[1], k[2], k[3]])));
    const open = keys.open.at(-1);
    if (reach < HALL_GATE.reach) { dropped.push(`${p.node} nie im Feld`); continue; }
    if (into(lo, hi, [open[1], open[2], open[3]]) >= 0) { dropped.push(`${p.node} offen im Feld`); continue; }
    bottom = Math.min(bottom, keys.close.at(-1)[2] + lo[1]);
    // Zylinder kippen um ihren Ursprung (keysRot, dieselben Zeiten wie keys)
    const R = p.keysRot, rot = R?.close?.length > 1 && R.open?.length > 1 ? { close: R.close, open: R.open } : null;
    parts.push({ node: p.node, keys, rot, pieces, lo, hi, at: new THREE.Vector3(open[1], open[2], open[3]), snap: new THREE.Vector3(), q: new THREE.Quaternion(), snapQ: new THREE.Quaternion(), ids: [] });
  }
  if (!parts.length) throw new Error(`Schachttor: kein Teil reicht ins Feld (${dropped.join(', ')})`);
  // Zylinder an der Mittelfuge Stirn an Stirn (20.10.2026 abends, Krisz:
  // „zylinder buggen immernoch ineinander“). Je Fuge zwei Rohre gleichen
  // Querschnitts (außen 0,8 m, innen 0,55 m); geschlossen ragt das eine im
  // Spiel 0,55 m über die Fuge in das andere. Dort liegt das unter den
  // Flügeln, hier sah man es im letzten Spalt: Wand in Wand, und wo die
  // Flächen gleich übereinander liegen, flimmerten sie. Jedes Teil mit
  // Drehung endet geschlossen jetzt an der Fuge (Ebene 0 seiner Fahrachse);
  // die ganze Bahn rückt um das Stück nach außen, gedreht wird um die
  // eigene Achse wie vorher.
  const seam = [];
  for (const u of parts) {
    if (!u.rot) continue;
    const c = u.keys.close.at(-1), o = u.keys.close[0];
    const ax = Math.abs(o[1] - c[1]) >= Math.abs(o[3] - c[3]) ? 0 : 2, from = Math.sign(o[ax + 1] - c[ax + 1]);
    if (!from) continue;
    const over = -from * (c[ax + 1] + (from > 0 ? u.lo[ax] : u.hi[ax]));
    if (over < 0.01) continue;
    for (const ks of [u.keys.close, u.keys.open]) for (const q of ks) q[ax + 1] += from * over;
    u.at.set(u.keys.open.at(-1)[1], u.keys.open.at(-1)[2], u.keys.open.at(-1)[3]);
    seam.push(`${u.node} ${over.toFixed(2)} m`);
  }
  // Offen zu flach in der Nische (GATE_STOW): Bahn längs der Fahrachse ab
  // dem geschlossenen Stand strecken, bis die Innenkante tief genug liegt
  const stowed = [];
  for (const u of parts) {
    const c = u.keys.close.at(-1), o = u.keys.close[0];
    const ax = Math.abs(o[1] - c[1]) >= Math.abs(o[3] - c[3]) ? 0 : 2, k = ax === 0 ? 1 : sz, half = ax === 0 ? sh.hx : sh.hz;
    const run = (o[ax + 1] - c[ax + 1]) * k;
    if (Math.abs(run) < 0.5) continue;
    const edge = (run > 0 ? o[ax + 1] + u.lo[ax] : -(o[ax + 1] + u.hi[ax])) * k, behind = edge - half;
    if (behind >= GATE_STOW) continue;
    const f = 1 + (GATE_STOW - behind) / Math.abs(run);
    for (const ks of [u.keys.close, u.keys.open]) for (const q of ks) q[ax + 1] = c[ax + 1] + (q[ax + 1] - c[ax + 1]) * f;
    u.at.set(u.keys.open.at(-1)[1], u.keys.open.at(-1)[2], u.keys.open.at(-1)[3]);
    stowed.push(`${u.node} +${(GATE_STOW - behind).toFixed(2)} m`);
  }
  // Offen zu tief: Die Flügel und was mit ihnen fährt liegen im Spiel offen
  // 12 m hinter unserer Wand, hinter der Rückwand der Nische, und schossen
  // beim Schließen in 0,08 s durch sie hindurch (19.10.2026, Krisz:
  // „siehstr du wie es einfach aus dem nichts erscheint?“). Jede Bahn endet
  // darum GATE_STOW hinter der Wandebene: Offen liegt alles dunkel in der
  // Nische bereit wie die Stirnplatten und fährt von dort aus.
  const cut = [];
  for (const u of parts) {
    const c = u.keys.close.at(-1), o = u.keys.close[0];
    const ax = Math.abs(o[1] - c[1]) >= Math.abs(o[3] - c[3]) ? 0 : 2, k = ax === 0 ? 1 : sz, half = ax === 0 ? sh.hx : sh.hz;
    const run = (o[ax + 1] - c[ax + 1]) * k;
    if (Math.abs(run) < 0.5) continue;
    const lim = run > 0 ? (half + GATE_STOW) / k - u.lo[ax] : -(half + GATE_STOW) / k - u.hi[ax];
    let most = 0;
    for (const ks of [u.keys.close, u.keys.open]) for (const q of ks) {
      const v = run > 0 ? Math.min(q[ax + 1], lim) : Math.max(q[ax + 1], lim);
      most = Math.max(most, Math.abs(q[ax + 1] - v) * k);
      q[ax + 1] = v;
    }
    if (most < 0.01) continue;
    u.at.set(u.keys.open.at(-1)[1], u.keys.open.at(-1)[2], u.keys.open.at(-1)[3]);
    cut.push(`${u.node} −${most.toFixed(2)} m`);
  }
  // Deckt das Tor auf der Bahn dir zur Zeit t das Feld ganz? Jede Zelle
  // (0,25 m) unter einem Teil, das bis an den Boden reicht (wie
  // verify:hangar-hall [15])
  const CELL = 0.25, nx = Math.round((2 * sh.hx) / CELL), nz = Math.round((2 * sh.hz) / CELL), cells = new Uint8Array(nx * nz), at = new THREE.Vector3(), at2 = new THREE.Vector3();
  const floor = (u, p) => p.y + u.hi[1] >= -0.5;
  const full = (dir, t) => {
    cells.fill(0);
    for (const u of parts) {
      gateAt(u.keys[dir], t, at);
      if (!floor(u, at)) continue;
      const i0 = Math.max(0, Math.ceil((at.x + u.lo[0] + sh.hx) / CELL - 0.5)), i1 = Math.min(nx - 1, Math.floor((at.x + u.hi[0] + sh.hx) / CELL - 0.5));
      const j0 = Math.max(0, Math.ceil(((at.z + u.lo[2]) * sz + sh.hz) / CELL - 0.5)), j1 = Math.min(nz - 1, Math.floor(((at.z + u.hi[2]) * sz + sh.hz) / CELL - 0.5));
      for (let j = j0; j <= j1; j++) cells.fill(1, j * nx + i0, j * nx + i1 + 1);
    }
    return cells.indexOf(0) < 0;
  };
  // Ab wann das Tor das Feld ganz deckt: früheste Zeit der Schließbahn, zu
  // der es full ist. Riegel, die danach noch fahren, zählen so nicht mit.
  const times = [...new Set(parts.flatMap((u) => u.keys.close.map((k) => k[0])))].sort((a, b) => a - b);
  let cover = 0;
  for (const t of times) if (full('close', t)) { cover = t; break; }
  // Alle vier Seiten zugleich (19.10.2026, Krisz: „wenn der platform
  // runterfährt und die schacht zu geht kommen erst die 2 kurzen seiten und
  // erst dann die 2 langen. alle sollen gleichzeitig starten aber die gesamt
  // länge von der animation hat gepasst“). Im Spiel fahren alle Teile ab 0
  // los, die Flügel kommen aber aus 28 m und liegen bis zu unserer Wand bei
  // 16 m unter dem Boden: Beim Schließen sah man erst die Stirnplatten (0,94
  // bis 4,2 s der Bahn), dann die Flügel (4,2 bis 11,25 s), beim Öffnen
  // umgekehrt. Je Seite (Teile mit derselben Fahrachse und -richtung) und
  // Bahn wird die Zeit deshalb umgelegt: Der Abschnitt, in dem Teile der
  // Seite bis an den Boden in Nische oder Feld fahren, solange es nicht
  // zwischen zwei Stützstellen ganz gedeckt ist (die Riegel rasten danach
  // ein), wird auf den aller Seiten zusammen gedehnt; davor und danach
  // läuft der Rest der Bahn gerafft. Anfang und Ende des Wechsels bleiben,
  // wie sie waren, so auch cover (wie bisher an den Stützstellen des Spiels
  // gemessen). Seit die Bahnen in der Nische enden (cut), beginnt der
  // Abschnitt dort: Alle Seiten fahren zugleich aus ihr los.
  const sides = new Map(), sync = [], N = 500;
  for (const u of parts) {
    const c = u.keys.close.at(-1), o = u.keys.close[0], ax = Math.abs(o[1] - c[1]) >= Math.abs(o[3] - c[3]) ? 1 : 3;
    if (Math.abs(o[ax] - c[ax]) < 0.5) continue;
    const k = `${ax === 1 ? 'x' : 'z'}${o[ax] > c[ax] ? '+' : '-'}`;
    if (!sides.has(k)) sides.set(k, []);
    sides.get(k).push(u);
  }
  for (const dir of ['close', 'open']) {
    const kt = [...new Set(parts.flatMap((u) => u.keys[dir].map((k) => k[0])))].sort((a, b) => a - b), kf = kt.map((t) => full(dir, t));
    const sealed = (t) => { let j = 0; while (j < kt.length - 2 && kt[j + 1] <= t) j++; return kf[j] && kf[j + 1]; };
    const ts = Array.from({ length: N + 1 }, (_, i) => (T * i) / N), ss = ts.map(sealed), span = new Map();
    for (const [k, us] of sides) {
      let a = Infinity, b = -Infinity;
      for (const u of us) for (let i = 0; i < N; i++) {
        if (ss[i] && ss[i + 1]) continue;
        gateAt(u.keys[dir], ts[i], at); gateAt(u.keys[dir], ts[i + 1], at2);
        if (at.distanceTo(at2) < 1e-4 || !floor(u, at) || Math.max(into(u.lo, u.hi, at.toArray()), into(u.lo, u.hi, at2.toArray())) <= -GATE_STOW - 0.05) continue;
        a = Math.min(a, ts[i]); b = Math.max(b, ts[i + 1]);
      }
      if (b > a) span.set(k, [a, b]);
    }
    if (span.size < 2) continue;
    const S = Math.min(...[...span.values()].map((s) => s[0])), E = Math.max(...[...span.values()].map((s) => s[1]));
    for (const [k, [a, b]] of span) {
      const w = (t) => (t <= a ? (a > 0 ? (t * S) / a : S) : t <= b ? S + ((t - a) * (E - S)) / (b - a) : E + ((t - b) * (T - E)) / (T - b));
      // Was auf null Zeit gerafft würde (S = 0 oder E = T), fällt weg: Dort
      // steht die Seite in der Nische, und die Zylinder klappten sonst mit
      // einem Bild in die Lage bei a oder b um
      const keep = ([t]) => !((t < a && S <= 0) || (t > b && E >= T));
      for (const u of sides.get(k)) {
        const ks = u.keys[dir].filter(keep).map(([t, x, y, z]) => [w(t), x, y, z]);
        for (const t of [a, b]) { gateAt(u.keys[dir], t, at); ks.push([w(t), at.x, at.y, at.z]); }
        u.keys = { ...u.keys, [dir]: ks.sort((p, q) => p[0] - q[0]) };
        if (u.rot) {
          const rs = u.rot[dir].filter(keep).map(([t, ...q]) => [w(t), ...q]), q = new THREE.Quaternion();
          for (const t of [a, b]) rs.push([w(t), ...gateRot(u.rot[dir], t, q).toArray()]);
          u.rot = { ...u.rot, [dir]: rs.sort((p, q) => p[0] - q[0]) };
        }
      }
      sync.push(`${dir === 'close' ? 'zu' : 'auf'} ${k} ${a.toFixed(2)}–${b.toFixed(2)}`);
    }
    sync.push(`${dir === 'close' ? 'zu' : 'auf'} alle ${S.toFixed(2)}–${E.toFixed(2)} s`);
  }
  // Palettenlacke in der Farbe des Spiels (GATE_PALETTE)
  const pal = info.palette, lacke = [];
  for (const u of parts) for (const q of u.pieces) {
    const e = pal?.entries?.[GATE_PALETTE[pal.layers?.[q.mat.name.split('_mtl_').pop()] ?? 0]];
    if (!e?.linear || q.mat.userData.gatePal) continue;
    q.mat.color.setRGB(e.linear[0], e.linear[1], e.linear[2]);
    q.mat.userData.gatePal = true;
    lacke.push(q.mat.name.split('_mtl_').pop());
  }
  // Materialien zusammenlegen (matKey)
  const lum = matLum, keyOf = matKey;
  const groups = new Map();
  for (const u of parts) for (const q of u.pieces) {
    const k = keyOf(q.mat);
    if (!groups.has(k)) groups.set(k, { mat: q.mat, inst: 0, vert: 0, idx: 0, mats: new Set() });
    const g = groups.get(k);
    g.mats.add(q.mat.name);
    if (lum(q.mat.color) > lum(g.mat.color)) g.mat = q.mat;
    g.inst++; g.vert += q.pos.length / 3; g.idx += q.idx.length;
  }
  const group = new THREE.Group(), batches = [];
  group.name = 'shaft:gate';
  group.scale.set(1, 1, sz);
  for (const g of groups.values()) {
    const b = new THREE.BatchedMesh(g.inst, g.vert, g.idx, g.mat);
    b.name = `gate:${g.mat.name}`;
    b.frustumCulled = false; b.sortObjects = false;
    b.castShadow = false; b.receiveShadow = false;
    g.b = b;
    group.add(b);
    batches.push(b);
  }
  let tris = 0;
  for (const u of parts) for (const q of u.pieces) {
    const g = groups.get(keyOf(q.mat)), n = q.pos.length / 3, k = Math.min(1, lum(q.mat.color) / Math.max(1e-6, lum(g.mat.color)));
    const geo = new THREE.BufferGeometry(), sh3 = new Uint8Array(n * 3);
    for (let i = 0; i < n; i++) {
      const d = Math.round(Math.min(1, Math.max(0, q.sh[i] * k)) * 255);
      sh3[i * 3] = d; sh3[i * 3 + 1] = Math.round(Math.min(1, Math.max(0, q.wear[i])) * 255); sh3[i * 3 + 2] = d;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(q.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(q.nor, 3));
    // Lacke im Maßstab des Hallenbodens (GATE_FLOOR), je Fläche aus der
    // Richtung, in die sie zeigt; im geschlossenen Stand und längs gestreckt.
    // Entscheidend ist das Material der Gruppe: Der ungefärbte Lack
    // (paint_c_notint, ein Drittel der Oberseite) teilt die Karten mit
    // paint_b und zeichnet mit dessen Material.
    let uv = q.uv ?? new Float32Array(n * 2);
    if (GATE_FLOOR.re.test(g.mat.name)) {
      const c = u.keys.close.at(-1), s = 1 / GATE_FLOOR.tile;
      uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const x = q.pos[i * 3] + c[1], y = q.pos[i * 3 + 1] + c[2], z = (q.pos[i * 3 + 2] + c[3]) * sz;
        const ax = Math.abs(q.nor[i * 3]), ay = Math.abs(q.nor[i * 3 + 1]), az = Math.abs(q.nor[i * 3 + 2]);
        uv[i * 2] = (ay >= ax && ay >= az ? x : ax >= az ? z : x) * s;
        uv[i * 2 + 1] = (ay >= ax && ay >= az ? z : y) * s;
      }
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('hgShade', new THREE.BufferAttribute(sh3, 3, true));
    geo.setIndex(new THREE.BufferAttribute(q.idx, 1));
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    u.ids.push({ b: g.b, iid: g.b.addInstance(g.b.addGeometry(geo)) });
    tris += q.idx.length / 3;
  }
  // addGeometry hat kopiert; gatePose braucht nur Bahnen, Lage und Exemplare
  for (const u of parts) u.pieces = null;
  // Fahrkurve der Plattform (door_close: 0 bis −36 m), auf 0..1 gebracht;
  // nur wenn sie stetig steigt
  const pad = info.anim?.pad?.down?.keys, ps = info.anim?.pad?.down?.s;
  let ease = null;
  if (Array.isArray(pad) && pad.length > 2 && ps > 0) {
    const depth = pad.at(-1)[1], f = pad.map(([t, y]) => [t / ps, y / depth]);
    if (depth < 0 && f.every((v, i) => i === 0 || (v[0] > f[i - 1][0] && v[1] >= f[i - 1][1]))) {
      // monoton kubisch wie die Bahnen des Tors (pchipAt)
      ease = (k) => {
        if (k <= 0) return 0;
        if (k >= 1) return 1;
        let i = 1;
        while (i < f.length - 1 && f[i][0] < k) i++;
        const a = f[i - 1], b = f[i];
        return pchipAt(f, i, (k - a[0]) / (b[0] - a[0]), 1);
      };
    }
  }
  // cover: ab hier auf der Bahn zu ist das Feld ganz gedeckt (danach rasten nur noch die Riegel ein)
  const G = { group, parts, batches, used: parts.length, dropped, seam, stowed, cut, sync, lacke, turn: parts.filter((u) => u.rot).length, tris, T, cover: cover || T, ease, bottom, sz, mats: [...groups.values()].map((g) => [...g.mats].map((n) => n.split('_mtl_').pop()).join('+')), state: 'open', run: null, pend: null, wait: [], v: new THREE.Vector3(), q: new THREE.Quaternion(), one: new THREE.Vector3(1, 1, 1), M: new THREE.Matrix4() };
  gatePose(G, 'open', T);
  return G;
}

// Alle Teile auf ihre Bahn `dir` zur Zeit tau; blend < 1: von snap dorthin
function gatePose(G, dir, tau, blend = 1) {
  for (const u of G.parts) {
    gateAt(u.keys[dir], tau, G.v);
    if (blend < 1) G.v.lerpVectors(u.snap, G.v, blend);
    u.at.copy(G.v);
    if (u.rot) {
      gateRot(u.rot[dir], tau, G.q);
      if (blend < 1) G.q.slerpQuaternions(u.snapQ, G.q, blend);
      u.q.copy(G.q);
      G.M.compose(G.v, G.q, G.one);
    } else G.M.makeTranslation(G.v.x, G.v.y, G.v.z);
    for (const id of u.ids) id.b.setMatrixAt(id.iid, G.M);
  }
}

// Aufzug einer Halle in fester Größe aus ihrem eigenen Modell (HALL_FEST,
// <halle>.aufzug.json des Builds). Im Modell steht die Plattform oben (Knoten
// aufzug_pad, mit ihren Landeleuchten) und das Bodentor zu (aufzug_tor_*, je
// bewegtem Knochen des Spiels ein Knoten). Die Plattform wird das Feld
// (group), das Tor bekommt die Gestalt von buildGate, damit Fahrt, Ton und
// Bildschleife beide gleich führen: parts mit Bahnen ([t, x, y, z], hier der
// Versatz gegen zu im Modellraum), T die Dauer im Spiel, cover die Zeit der
// Schließbahn, ab der das Feld gedeckt ist, bottom die Unterkante unter dem
// Boden, ease die Fahrkurve der Plattform. Ruhelage wie im Spiel mit Schiff:
// Tor offen (seine Teile liegen unter dem Hallenboden neben der Öffnung und
// sind aus), Plattform oben.
function ownLift(model, info, floorY) {
  const P = info.plattform, D = info.tor, F = info.feld;
  const padNode = P?.node ? model.getObjectByName(P.node) : null;
  if (!padNode || !F || !(P.weg > 0)) throw new Error(`Plattform ${P?.node ?? '?'} fehlt in der Halle`);
  const trisOf = (m) => (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
  const T = Math.max(D?.s?.close ?? 0, D?.s?.open ?? 0);
  if (!(T > 0) || !D.teile?.length) throw new Error('Bodentor ohne Teile oder Dauer');
  // erst prüfen, dann umhängen: Scheitert der Aufzug, bleibt die Halle, wie sie geladen ist
  const nodes = D.teile.map((p) => {
    const node = model.getObjectByName(p.node);
    if (!node || !(p.keys?.close?.length > 1) || !(p.keys?.open?.length > 1) || !p.box) throw new Error(`Torteil ${p.node} fehlt in der Halle`);
    return node;
  });
  // die Netze der Plattform direkt in die Gruppe (gebacken: ihr Knoten hat keine eigene Lage)
  const group = new THREE.Group(), meshes = [];
  group.name = 'hall:pad';
  padNode.traverse((n) => { if (n.isMesh) meshes.push(n); });
  // trägt der Knoten doch eine Lage (ein Build, der Ecken quantisiert, legt sie dorthin), geht sie an seine Netze
  padNode.updateMatrix();
  for (const m of meshes) { if (m !== padNode) m.applyMatrix4(padNode.matrix); group.add(m); }
  if (!padNode.isMesh) padNode.removeFromParent();
  model.add(group);
  const gate = new THREE.Group(), parts = [];
  gate.name = 'hall:gate';
  let tris = 0;
  for (const [i, p] of D.teile.entries()) {
    const node = nodes[i], keys = p.keys;
    gate.add(node);
    node.traverse((n) => { if (n.isMesh) tris += trisOf(n); });
    const rest = node.position.clone(), open = keys.open.at(-1);
    // Riegel, die um ihren Knochen schwenken (Tor der XL-Halle): keysRot [t, qx, qy, qz, qw] um pivot, keys der Versatz des pivot
    const R = p.keysRot, rot = R?.close?.length > 1 && R?.open?.length > 1 && p.pivot?.length === 3 ? { close: R.close, open: R.open } : null;
    // gatePose setzt Matrizen an Exemplaren (BatchedMesh); hier steht dafür der Knoten selbst
    let self;
    if (rot) {
      node.updateMatrix();
      const M0 = node.matrix.clone(), piv = new THREE.Vector3().fromArray(p.pivot), A = new THREE.Matrix4(), B = new THREE.Matrix4().makeTranslation(-piv.x, -piv.y, -piv.z);
      // x' = q (x − pivot) + pivot + Versatz, auf die Lage des Knotens in Ruhe
      self = { setMatrixAt(_, M) { A.copy(M); A.elements[12] += piv.x; A.elements[13] += piv.y; A.elements[14] += piv.z; node.matrix.multiplyMatrices(A, B).multiply(M0); node.matrix.decompose(node.position, node.quaternion, node.scale); } };
    } else self = { setMatrixAt(_, M) { node.position.setFromMatrixPosition(M).add(rest); } };
    parts.push({ node: p.node, keys, rot, lo: p.box[0], hi: p.box[1], at: new THREE.Vector3(open[1], open[2], open[3]), snap: new THREE.Vector3(), q: new THREE.Quaternion(), snapQ: new THREE.Quaternion(), ids: [{ b: self, iid: 0 }] });
  }
  model.add(gate);
  // Ab wann deckt das Tor das Feld? Zellen von 0,5 m unter den Teilen, die
  // bis an die Oberkante reichen; früheste Stützstelle der Schließbahn, zu
  // der keine Zelle offen ist
  const CELL = 0.5, nx = Math.round((F.to[0] - F.from[0]) / CELL), nz = Math.round((F.to[1] - F.from[1]) / CELL), cells = new Uint8Array(nx * nz), at = new THREE.Vector3();
  // schwenkende Riegel decken nur in der letzten Sekunde, und ihr Kasten gilt in Ruhe: sie zählen nicht
  const tops = parts.filter((u) => !u.rot && u.hi[1] >= D.oben - 0.6);
  const full = (t) => {
    cells.fill(0);
    for (const u of tops) {
      gateAt(u.keys.close, t, at);
      const i0 = Math.max(0, Math.ceil((u.lo[0] + at.x - F.from[0]) / CELL - 0.5)), i1 = Math.min(nx - 1, Math.floor((u.hi[0] + at.x - F.from[0]) / CELL - 0.5));
      const j0 = Math.max(0, Math.ceil((u.lo[2] + at.z - F.from[1]) / CELL - 0.5)), j1 = Math.min(nz - 1, Math.floor((u.hi[2] + at.z - F.from[1]) / CELL - 0.5));
      for (let j = j0; j <= j1; j++) if (i1 >= i0) cells.fill(1, j * nx + i0, j * nx + i1 + 1);
    }
    return cells.indexOf(0) < 0;
  };
  let cover = 0;
  for (const [t] of parts[0].keys.close) if (full(t)) { cover = t; break; }
  // Fahrkurve der Plattform aus dem Spiel (hinab: 0 bis −weg), auf 0..1; nur wenn sie stetig steigt
  const pad = P.keys?.down, ps = P.s?.down;
  let ease = null;
  if (Array.isArray(pad) && pad.length > 2 && ps > 0) {
    const depth = pad.at(-1)[1], f = pad.map(([t, y]) => [t / ps, y / depth]);
    if (depth < 0 && f.every((v, i) => i === 0 || (v[0] > f[i - 1][0] && v[1] >= f[i - 1][1]))) {
      ease = (k) => {
        if (k <= 0) return 0;
        if (k >= 1) return 1;
        let i = 1;
        while (i < f.length - 1 && f[i][0] < k) i++;
        const a = f[i - 1], b = f[i];
        return pchipAt(f, i, (k - a[0]) / (b[0] - a[0]), 1);
      };
    }
  }
  const G = { group: gate, parts, batches: [], used: parts.length, dropped: [], tris, T, cover: cover || T, ease, bottom: D.unten - floorY, own: true, state: 'open', run: null, pend: null, wait: [], v: new THREE.Vector3(), q: new THREE.Quaternion(), one: new THREE.Vector3(1, 1, 1), M: new THREE.Matrix4() };
  gatePose(G, 'open', T);
  gate.visible = false;
  return { own: true, group, field: { from: F.from, to: F.to }, gate: G, parts: meshes.length, tris: Math.round(meshes.reduce((a, m) => a + trisOf(m), 0)), travel: P.weg, top: P.oben, riders: Object.values(P.mit ?? {}).reduce((a, b) => a + b, 0) };
}

// Fester Rand um die Öffnung (19.10.2026, Krisz: „es soll so aussehen wie
// ein element was da fest verbaut ist und soll halt ein glaubhaftes
// mechanismus sein“). Im Spiel liegt zwischen Schachtkante und Hallenboden
// ein 4 m breiter Gitterstegring, bündig mit dem Boden, darin Landeleuchten
// und an den Stirnseiten der Schriftzug des Hangars; das Tor kommt aus der
// Fuge zwischen Plattformkante und Steg (public/hangar/lift/medtop-rand.glb,
// PC-Befund in .planning/notes/hangar-schachttor.md). Hier liegt er rund um
// unser Feld, der Hallenboden darunter wird ausgespart (hgCut im
// Hallenshader). Die Teile kommen je Art von einem Exemplar des Spiels und
// werden wie die Wände des Schachts je Seite gereiht: im Bezugssystem ihrer
// Seite (a entlang, w nach außen ab der Schachtkante) genommen und auf
// unsere Seite gestellt. `long`/`cross`: [Knoten, an a] je Seite, `lights`:
// [Knoten, an a] auf jeder Seite ihrer Art, `corner`: an jedem Seitenanfang,
// `once`: [Knoten, an a] nur auf der Seite des Exemplars. Die Warnlampen
// der Ecken stehen schon im Schacht (light_1).
// verify:hangar-hall [16] liest den Block und prüft ihn an den Dateien.
const HALL_RAND = /* hall-rand */ {
  "width": 4,
  "corner": ["rand_stegecke_2", "rand_landeleuchte_2"],
  "long": [["rand_steg_1", 0], ["rand_steg_1", 24], ["rand_steg_1", 48], ["rand_steg_1", 72]],
  "cross": [["rand_steg_5", 0], ["rand_steg_7", 24], ["rand_logo_0", 16]],
  "lights": { "long": [["rand_landeleuchte_3", 12], ["rand_landeleuchte_3", 24], ["rand_landeleuchte_3", 36], ["rand_landeleuchte_3", 48], ["rand_landeleuchte_3", 60], ["rand_landeleuchte_3", 72], ["rand_landeleuchte_3", 84]], "cross": [["rand_landeleuchte_22", 7], ["rand_landeleuchte_22", 25]] },
  "once": [["rand_bodenleuchte_0", 11.9], ["rand_bodenleuchte_1", 20.2]]
} /* /hall-rand */;
const RAND_GLOW = 2.5;   // Leuchtkraft der Lande- und Bodenleuchten im Steg

// Seiten eines Schachts mit halben Maßen hx, hz: Anfang o (linke Innenecke
// von der Mitte gesehen), t entlang, n nach außen; wie shaftSides
const randSide = (hx, hz) => shaftSides(hx, hz).map((s) => ({ ...s, kind: s.n[0] ? 'long' : 'cross' }));
// Seite des Spiels, auf der ein Exemplar liegt (Mitte c im Schachtraum des
// Spiels, gx, gz halbe Öffnung): bei Ecken die, an deren Anfang es liegt
function randSideOf(c, gx, gz) {
  const S = randSide(gx, gz);
  let best = 0, bd = Infinity;
  S.forEach((s, i) => {
    const a = (c[0] - s.o[0]) * s.t[0] + (c[2] - s.o[1]) * s.t[1], w = (c[0] - s.o[0]) * s.n[0] + (c[2] - s.o[1]) * s.n[1];
    // außen (w >= 0), entlang so nah wie möglich in [−4, len]
    const d = (w < -0.5 ? 100 : 0) + Math.max(0, -4 - a) + Math.max(0, a - s.len);
    if (d < bd) { bd = d; best = i; }
  });
  return S[best];
}

// Baut den Rand im Schachtraum (sh aus buildShaft; inner: Öffnung des
// Spiels [quer, längs]). Liefert { group, meshes, materials, tris, parts }
// oder wirft, wenn ein Knoten fehlt.
function buildRand(scene, info, sh, inner) {
  const gx = (inner?.[0] ?? 56) / 2, gz = (inner?.[1] ?? 88) / 2, ours = randSide(sh.hx, sh.hz);
  const cache = new Map();
  // Stücke eines Exemplars im Bezugssystem seiner Seite: [a, y, w]
  const local = (name) => {
    if (cache.has(name)) return cache.get(name);
    const node = scene.getObjectByName(name);
    if (!node) throw new Error(`Rand: Knoten ${name} fehlt`);
    const pieces = shaftPieces(node, false);
    const b = new THREE.Box3().setFromObject(node), c = b.getCenter(new THREE.Vector3()).toArray();
    const s = randSideOf(c, gx, gz);
    for (const p of pieces) {
      for (let i = 0; i < p.pos.length; i += 3) {
        const x = p.pos[i] - s.o[0], z = p.pos[i + 2] - s.o[1];
        p.pos[i] = x * s.t[0] + z * s.t[1]; p.pos[i + 2] = x * s.n[0] + z * s.n[1];
        const nx = p.nor[i], nz = p.nor[i + 2];
        p.nor[i] = nx * s.t[0] + nz * s.t[1]; p.nor[i + 2] = nx * s.n[0] + nz * s.n[1];
      }
    }
    let a0 = Infinity;
    for (const p of pieces) for (let i = 0; i < p.pos.length; i += 3) a0 = Math.min(a0, p.pos[i]);
    const out = { pieces, a0, side: s };
    cache.set(name, out);
    return out;
  };
  // Seitenteil an a (Anfang des Exemplars an a; Ecken, Leuchten und
  // Schriftzug: deren Mitte, siehe at)
  const list = [];   // [Stücke, Seite, Verschiebung entlang]
  const put = (name, s, da) => list.push([local(name).pieces, s, da]);
  const mid = (name) => { const L = local(name); let lo = Infinity, hi = -Infinity; for (const p of L.pieces) for (let i = 0; i < p.pos.length; i += 3) { lo = Math.min(lo, p.pos[i]); hi = Math.max(hi, p.pos[i]); } return (lo + hi) / 2; };
  for (const s of ours) {
    for (const n of HALL_RAND.corner) put(n, s, 0);
    for (const [n, a] of HALL_RAND[s.kind]) put(n, s, /steg/.test(n) ? a - local(n).a0 : a - mid(n));
    for (const [n, a] of HALL_RAND.lights[s.kind]) put(n, s, a - mid(n));
  }
  for (const [n, a] of HALL_RAND.once) {
    const L = local(n), s = ours.find((q) => q.t[0] === L.side.t[0] && q.t[1] === L.side.t[1]);
    put(n, s, a - mid(n));
  }
  // je Material ein Mesh (zusammengelegt wie beim Tor, matKey);
  // Seitenrahmen zurück in den Schachtraum
  const by = new Map();
  for (const [pieces, s, da] of list) for (const p of pieces) {
    const k = matKey(p.mat);
    if (!by.has(k)) by.set(k, { mat: p.mat, items: [] });
    const g = by.get(k);
    if (matLum(p.mat.color) > matLum(g.mat.color)) g.mat = p.mat;
    g.items.push([p, s, da]);
  }
  const group = new THREE.Group(), meshes = [];
  group.name = 'shaft:rand';
  let tris = 0;
  for (const { mat, items } of by.values()) {
    let nv = 0, ni = 0;
    for (const [p] of items) { nv += p.pos.length / 3; ni += p.idx.length; }
    const withUv = items.every(([p]) => p.uv);
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), shd = new Uint8Array(nv * 3), idx = new Uint32Array(ni), uv = withUv ? new Float32Array(nv * 2) : null;
    let ov = 0, oi = 0;
    for (const [p, s, da] of items) {
      const cnt = p.pos.length / 3, f = Math.min(1, matLum(p.mat.color) / Math.max(1e-6, matLum(mat.color)));
      for (let i = 0; i < cnt; i++) {
        const j = i * 3, k = (ov + i) * 3, a = p.pos[j] + da, w = p.pos[j + 2];
        pos[k] = s.o[0] + a * s.t[0] + w * s.n[0]; pos[k + 1] = p.pos[j + 1]; pos[k + 2] = s.o[1] + a * s.t[1] + w * s.n[1];
        nor[k] = p.nor[j] * s.t[0] + p.nor[j + 2] * s.n[0]; nor[k + 1] = p.nor[j + 1]; nor[k + 2] = p.nor[j] * s.t[1] + p.nor[j + 2] * s.n[1];
        const d = Math.round(Math.min(1, Math.max(0, p.sh[i] * f)) * 255);
        shd[k] = d; shd[k + 1] = Math.round(Math.min(1, Math.max(0, p.wear[i])) * 255); shd[k + 2] = d;
      }
      if (uv) uv.set(p.uv, ov * 2);
      for (let i = 0; i < p.idx.length; i++) idx[oi + i] = p.idx[i] + ov;
      ov += cnt; oi += p.idx.length;
    }
    // eine ungültige Lage zeichnete das ganze Mesh nicht, still
    if (!pos.every(Number.isFinite)) throw new Error(`Rand: ${mat.name} mit ungültiger Lage`);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('hgShade', new THREE.BufferAttribute(shd, 3, true));
    if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = `rand:${mat.name}`;
    mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.userData.noUv = !uv;
    group.add(mesh);
    meshes.push(mesh);
    tris += ni / 3;
  }
  return { group, meshes, materials: meshes.map((m) => m.material), tris, parts: list.length, width: HALL_RAND.width };
}

// Beiwerk des Spiels im Schacht (Schacht-Tiefe Teil B, 17.10.2026): je Art
// ein Knoten im Bausatz, die Exemplare in info.deco (Lage im Schachtraum des
// Spiels, Drehung q, Maßstab), über dieselbe Abbildung wie die Lampen auf
// diesen Schacht. Was über y −0,5 liegt, steht auf dem Hallenboden und
// bleibt weg, ebenso ein Exemplar ohne Drehung; verify:hangar-hall [11]
// zählt mit derselben Regel. Doppelte mit Rippen und Ecken gibt es im
// Bausatz vom 17.10.2026 nicht (geprüft beim Einbau). Die Leitlinien am
// Rand sind Markierungen einer anderen Marke (Atlas mit Schriftzug) und
// warten auf ein Sichturteil.
const SHAFT_DECO = /* shaft-deco */ ["deco_leuchte_0", "deco_lichtrahmen_0"] /* /shaft-deco */;
const SHAFT_DECO_GLOW = [1.5, 0.8];   // Leuchtkraft der Lichtrahmen und des Leuchtenglases während der Fahrt
function shaftDecoList(kit, info, hx, hz, lay) {
  const map = shaftMap(info, hx, hz, lay), list = [];
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  for (const d of info.deco || []) {
    if (!SHAFT_DECO.includes(d.node)) continue;
    const node = kit.getObjectByName(d.node);
    if (!node) continue;
    const parts = shaftPieces(node, false);
    for (const e of d.at || []) {
      if (!(e.at?.[1] < -0.5) || !(Array.isArray(e.q) && e.q.length === 4)) continue;
      q.set(e.q[0], e.q[1], e.q[2], e.q[3]);
      M.compose(v.fromArray(map(e.at)), q, s.setScalar(e.scale ?? 1));
      list.push([parts, M.clone()]);
    }
  }
  return list;
}

// Die vier Ränder der Öffnung im Schachtraum: Anfang, Richtung entlang,
// Richtung nach außen (vom Schacht weg), Länge
const shaftSides = (hx, hz) => [
  { o: [hx, -hz], t: [0, 1], n: [1, 0], len: 2 * hz },
  { o: [-hx, hz], t: [0, -1], n: [-1, 0], len: 2 * hz },
  { o: [hx, hz], t: [-1, 0], n: [0, 1], len: 2 * hx },
  { o: [-hx, -hz], t: [1, 0], n: [0, -1], len: 2 * hx },
];

// Bodenplatte der Halle am Rand des Felds: die Unterseiten, die außen an
// der Feldkante ansetzen (Schachtraum, `at` sein Ursprung im Modellraum).
// Liefert die Höhe, an der die meiste Kantenlänge hängt, als Dicke `t`,
// dazu ihr Material und ihr Texturmaß quer zur Kante und entlang (UV an
// der Kante, je Meter entlang, je Meter nach außen), oder null.
async function hallSlab(model, L, at, skip, pause = noPause) {
  model.updateMatrixWorld(true);
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert(), M = new THREE.Matrix4();
  const hx = (L.to[0] - L.from[0]) / 2, hz = (L.to[1] - L.from[1]) / 2, E = 0.05, sides = shaftSides(hx, hz);
  const Y0 = at[1] - 3, Y1 = at[1] - 0.35;   // Unterseite tiefer als die des Felds (0,3 m)
  // je Rand ein schmaler Kasten um die Kante: nur Dreiecke mit einer Ecke darin
  const strips = sides.map((s) => new THREE.Box3().setFromPoints([
    new THREE.Vector3(at[0] + s.o[0] - E, Y0, at[2] + s.o[1] - E),
    new THREE.Vector3(at[0] + s.o[0] + s.t[0] * s.len + E, Y1, at[2] + s.o[1] + s.t[1] * s.len + E),
  ]).expandByVector(new THREE.Vector3(E, 0, E)));
  const band = strips.reduce((b, k) => b.union(k), new THREE.Box3());
  const bb = new THREE.Box3(), Mi = new THREE.Matrix4(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), W = new THREE.Vector3();
  const meshes = [];
  model.traverse((n) => {
    if (!n.isMesh || !n.geometry.index || n.geometry.groups.length || !n.geometry.attributes.uv || Array.isArray(n.material)) return;
    for (let p = n; p; p = p.parent) if (skip.has(p)) return;
    meshes.push(n);
  });
  const by = new Map();
  for (const mesh of meshes) {
    await pause();
    const g = mesh.geometry, P = g.attributes.position, U = g.attributes.uv, I = g.index.array;
    M.multiplyMatrices(toModel, mesh.matrixWorld);
    const flip = M.determinant() < 0 ? -1 : 1;   // gespiegelt: Umlaufsinn kehrt sich um
    if (!g.boundingBox) g.computeBoundingBox();
    if (!bb.copy(g.boundingBox).applyMatrix4(M).intersectsBox(band)) continue;
    // wie cutHallLift: erst die Ecken grob im Knotenraum (dorthin gedrehte
    // Kästen), dann genau die Dreiecke, die mit einer Ecke an der Kante
    // liegen (die Platten reichen 8 m nach außen)
    const raw = !P.isInterleavedBufferAttribute && !P.normalized && P.itemSize === 3 ? P.array : null;
    Mi.copy(M).invert();
    const nb = strips.map((k) => k.clone().applyMatrix4(Mi)).filter((k) => !raw || k.intersectsBox(g.boundingBox)).map((k) => [k.min.x, k.min.y, k.min.z, k.max.x, k.max.y, k.max.z]);
    if (!nb.length) continue;
    // die Höhe zuerst: Boden und Wände fallen dort schon heraus
    const ylo = Math.min(...nb.map((k) => k[1])), yhi = Math.max(...nb.map((k) => k[4])), nk = nb.length;
    const near = new Uint8Array(P.count);
    let found = 0;
    for (let i = 0; i < P.count; i++) {
      if (!(i & 16383)) await pause();
      if (raw) {
        const y = raw[i * 3 + 1];
        if (y < ylo || y > yhi) continue;
        const x = raw[i * 3], z = raw[i * 3 + 2];
        for (let j = 0; j < nk; j++) {
          const k = nb[j];
          if (x >= k[0] && x <= k[3] && y >= k[1] && y <= k[4] && z >= k[2] && z <= k[5]) { near[i] = 1; found++; break; }
        }
      } else if (strips.some((k) => k.containsPoint(A.fromBufferAttribute(P, i).applyMatrix4(M)))) { near[i] = 1; found++; }
    }
    if (!found) continue;
    for (let t = 0; t + 2 < I.length; t += 3) {
      if (!(t % 49152)) await pause();
      const ia = I[t], ib = I[t + 1], ic = I[t + 2];
      if (!near[ia] && !near[ib] && !near[ic]) continue;
      A.fromBufferAttribute(P, ia).applyMatrix4(M); B.fromBufferAttribute(P, ib).applyMatrix4(M); C.fromBufferAttribute(P, ic).applyMatrix4(M);
      if (A.y > Y1 || A.y < Y0 || Math.abs(B.y - A.y) > 0.01 || Math.abs(C.y - A.y) > 0.01) continue;
      // nach unten gewandt
      N.subVectors(B, A).cross(W.subVectors(C, A)).multiplyScalar(flip);
      if (N.y > -0.99 * N.length() || N.y > -1e-6) continue;
      const q = [A, B, C].map((v) => [v.x - at[0], v.z - at[2]]);
      for (const s of sides) {
        const off = s.n[0] ? s.n[0] * s.o[0] : s.n[1] * s.o[1];   // Abstand der Kante von der Mitte
        const pa = q.map(([x, z]) => (x - s.o[0]) * s.t[0] + (z - s.o[1]) * s.t[1]), pc = q.map(([x, z]) => x * s.n[0] + z * s.n[1] - off);
        if ((pc[0] + pc[1] + pc[2]) / 3 < E) continue;   // außen am Feld
        let len = 0;
        for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) {
          if (Math.abs(pc[i]) < E && Math.abs(pc[j]) < E && Math.min(pa[i], pa[j]) > -E && Math.max(pa[i], pa[j]) < s.len + E) len += Math.abs(pa[j] - pa[i]);
        }
        if (len < 0.5) continue;
        const k = Math.round((at[1] - A.y) * 100);
        const e = by.get(k) ?? { len: 0, best: 0 };
        e.len += len;
        if (len > e.best) {
          // UV(a, c) = U0 + Ga a + Gc c aus den drei Ecken
          const da1 = pa[1] - pa[0], dc1 = pc[1] - pc[0], da2 = pa[2] - pa[0], dc2 = pc[2] - pc[0], det = da1 * dc2 - da2 * dc1;
          if (Math.abs(det) > 1e-6) {
            const uv = [ia, ib, ic].map((i) => [U.getX(i), U.getY(i)]);
            const grad = [0, 1].map((c) => {
              const d1 = uv[1][c] - uv[0][c], d2 = uv[2][c] - uv[0][c];
              const ga = (d1 * dc2 - d2 * dc1) / det, gc = (da1 * d2 - da2 * d1) / det;
              return [uv[0][c] - ga * pa[0] - gc * pc[0], ga, gc];
            });
            Object.assign(e, { best: len, mat: mesh.material, grad });
          }
        }
        by.set(k, e);
      }
    }
  }
  let top = null;
  for (const [k, e] of by) if (e.mat && (!top || e.len > top.len)) top = { t: k / 100, ...e };
  return top;
}

// Stirn der Bodenplatte rund um die Öffnung, im Material der Platte: ihre
// Unterseite an der Kante hochgeklappt (dasselbe Texturmaß, an der Kante
// nahtlos), SHAFT_EDGE_GAP hinter der Wandebene, von der Oberkante bis an
// die Decke der Nische (SHAFT_SLOT_LIP, 2 cm darunter, damit keine Fuge
// bleibt): Darunter ist der Schlitz, aus dem das Tor fährt. Je Rand
// 8-m-Stücke (Licht und Spiegelung je Bildpunkt).
function shaftEdge(slab, hx, hz) {
  const pos = [], nor = [], uv = [], g = SHAFT_EDGE_GAP, [Ua, Ub] = slab.grad, t = slab.t, b = Math.min(t, SHAFT_SLOT_LIP + 0.02);
  for (const s of shaftSides(hx, hz)) {
    const n = Math.ceil((s.len + 2 * g) / 8);
    for (let i = 0; i < n; i++) {
      const a0 = -g + (s.len + 2 * g) * i / n, a1 = -g + (s.len + 2 * g) * (i + 1) / n;
      const at = (a, y) => {
        pos.push(s.o[0] + s.t[0] * a + s.n[0] * g, y, s.o[1] + s.t[1] * a + s.n[1] * g);
        nor.push(-s.n[0], 0, -s.n[1]);
        // hochgeklappt: Höhe y über der Unterseite entspricht y + t nach außen
        uv.push(Ua[0] + Ua[1] * a + Ua[2] * (y + t), Ub[0] + Ub[1] * a + Ub[2] * (y + t));
      };
      // zur Schachtmitte gewandt
      for (const [a, y] of [[a0, 0], [a1, -b], [a1, 0], [a0, 0], [a0, -b], [a1, -b]]) at(a, y);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // Abdunkelung aus dem Spiel (hgShade) neutral: Trägt das Material sie,
  // läse der Shader ein fehlendes Attribut als Schwarz
  geo.setAttribute('hgShade', new THREE.BufferAttribute(new Uint8Array(pos.length).fill(255), 3, true));
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, slab.mat);
  mesh.name = 'shaft:edge';
  return mesh;
}

// Lampen des Spielschachts auf diesem Schacht: an derselben Wand im selben
// Abstand zur Wand, entlang der Wand nach dem Bausatz (Rippe auf Rippe, Ecke
// auf Ecke, dazwischen anteilig); Lampen an der Plattform anteilig auf dem
// Feld. Liefert je Lampe { pos, dir, cosO, col, kind, r } im Schachtraum;
// kind als Bits: 1 blinkt, 2 an der Plattform (fährt mit), 4 nur auf die
// Wände (die Bodenstrahler hängen einen Meter über der Plattform unten; ohne
// Verdeckung gleißten sie darauf als helle Bahnen).
// Farbe aus Farbe mal Farbtemperatur, wie im Spiel (useTemperature).
const kelvin = (t) => {
  // Näherung nach Tanner Helland, 1000 bis 40 000 K
  const k = Math.min(400, Math.max(10, t / 100));
  const r = k <= 66 ? 255 : 329.698727446 * Math.pow(k - 60, -0.1332047592);
  const g = k <= 66 ? 99.4708025861 * Math.log(k) - 161.1195681661 : 288.1221695283 * Math.pow(k - 60, -0.0755148492);
  const b = k >= 66 ? 255 : k <= 19 ? 0 : 138.5177312231 * Math.log(k - 10) - 305.0447927307;
  return [r, g, b].map((c) => Math.min(1, Math.max(0, c / 255)));
};
// Abbildung Spielschacht -> dieser Schacht für Lampen und Beiwerk: Lage im
// Schachtraum des Spiels (x quer, z längs, y ab Hallenboden) auf hier, `pad`
// für Teile an der Plattform
function shaftMap(info, hx, hz, lay) {
  const g = info.shaft?.inner ? [info.shaft.inner[0] / 2, info.shaft.inner[1] / 2] : [28, 44];
  // Stützstellen entlang der Wände (Spiel -> hier): Ecken, Eckkanten, Rippen
  const ribs = (kind, half, gh) => (lay.lamps[kind] || []).map((a) => a - half).filter((c) => Math.abs(c) < half - 4);
  const anchors = (gh, h, ours) => {
    const game = { 28: [-20, 0, 20], 44: [0] }[gh] ?? [0];
    const mine = ours.length === game.length ? ours : game.map((c) => c * h / gh);
    return [[-gh, -h], [-(gh - 4), -(h - 4)], ...game.map((c, i) => [c, mine[i]]), [gh - 4, h - 4], [gh, h]].sort((p, q) => p[0] - q[0]);
  };
  const crossA = anchors(g[0], hx, [...ribs('cross', hx, g[0]), 0].sort((p, q) => p - q));
  const longA = anchors(g[1], hz, ribs('long', hz, g[1]));
  const along = (c, A) => {
    if (c <= A[0][0]) return A[0][1] + (c - A[0][0]);
    for (let i = 1; i < A.length; i++) if (c <= A[i][0]) {
      const [x0, y0] = A[i - 1], [x1, y1] = A[i];
      return y0 + (c - x0) * (y1 - y0) / (x1 - x0 || 1);
    }
    return A[A.length - 1][1] + (c - A[A.length - 1][0]);
  };
  return ([x, y, z], pad) => {
    if (pad) return [x * hx / g[0], y, along(z, longA)];
    const dx = g[0] - Math.abs(x), dz = g[1] - Math.abs(z), sx = Math.sign(x) || 1, sz = Math.sign(z) || 1;
    if (dx < 6 && dz < 6) return [sx * (hx - dx), y, sz * (hz - dz)];
    if (dx <= dz) return [sx * (hx - dx), y, along(z, longA)];
    return [along(x, crossA), y, sz * (hz - dz)];
  };
}
function shaftLights(info, sh, lay) {
  const map = shaftMap(info, sh.hx, sh.hz, lay);
  const out = [];
  for (const l of info.lights || []) {
    const st = l.states?.emergency ?? l, I = st.intensity ?? l.intensity ?? 0;
    if (!(I > 0.05) || !(l.radius > 0) || l.role === 'fog') continue;
    const p = map(l.pos, l.attach === 'pad');
    const t = l.useTemperature ? kelvin(st.temperature ?? l.temperature ?? 6500) : [1, 1, 1];
    const c = (st.color ?? l.color ?? [1, 1, 1]).map((v, i) => v * t[i] * I);
    const spot = l.type === 'Projector' && l.dir?.length === 3 && l.angle;
    const style = st.lightStyle ?? l.anim?.style ?? 0;
    out.push({
      role: l.role, pos: p, dir: spot ? l.dir : [0, 0, 0], cosO: spot ? Math.cos((l.angle / 2) * Math.PI / 180) : -2,
      col: c, r: l.radius, kind: (l.attach === 'pad' ? 2 : 0) + (style ? 1 : 0) + (l.role === 'base' ? 4 : 0),
    });
  }
  return out;
}
// Licht einer Lampe auf einer Fläche (Lage p, Normale n), wie im Shader
// (hgPit): mit dem Quadrat der Entfernung schwächer (3 m Kern, sonst
// gleißt es, wo eine Lampe knapp über der Plattform hängt), am Radius weich
// auf null; Kegel zur Mitte hin weich, ohne harten Rand
function pitLight(L, p, n, out, k = 1) {
  const dx = L.pos[0] - p[0], dy = L.pos[1] - p[1], dz = L.pos[2] - p[2], d2 = dx * dx + dy * dy + dz * dz;
  const q = d2 / (L.r * L.r);
  if (q >= 1 || d2 < 1e-6) return;
  const d = Math.sqrt(d2), lx = dx / d, ly = dy / d, lz = dz / d;
  const nl = Math.max(0, n[0] * lx + n[1] * ly + n[2] * lz);
  let cone = 1;
  if (L.cosO > -1) {
    const cd = -(lx * L.dir[0] + ly * L.dir[1] + lz * L.dir[2]);
    cone = THREE.MathUtils.smoothstep(cd, L.cosO, L.cosO + (1 - L.cosO) * 0.7);
  }
  const f = k * cone * (1 - q * q) ** 2 / (d2 + 9) * nl;
  out[0] += L.col[0] * f; out[1] += L.col[1] * f; out[2] += L.col[2] * f;
}
// Höchstens n Lampen für den Shader. Gleiche Art und nah beieinander (unter
// 6 m, Strahler in ähnlicher Richtung) wird eine: Farben addiert, Lage und
// Richtung nach Stärke gemittelt, der weitere Kegel und der größere Radius.
// So werden etwa die beiden Fluter, die das Spiel an jeder Stelle doppelt
// setzt (eng und hell, weit und schwächer), ein Licht. Die Warnlichter
// immer, dann nach Reichweite mal Helligkeit. Vorn stehen die Lampen, die
// auch das Feld trifft (fest am Schacht, nicht nur für Wände): `field`
// zählt sie, der Shader des Felds rechnet nur sie.
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
function pitPack(list, n) {
  const groups = [];
  for (const L of list) {
    const spot = L.cosO > -1;
    const g = groups.find((q) => q.kind === L.kind && (q.cosO > -1) === spot
      && Math.hypot(q.pos[0] - L.pos[0], q.pos[1] - L.pos[1], q.pos[2] - L.pos[2]) < 6
      && (!spot || q.dir[0] * L.dir[0] + q.dir[1] * L.dir[1] + q.dir[2] * L.dir[2] > 0.8));
    const w = lum(L.col);
    if (!g) { groups.push({ ...L, pos: [...L.pos], dir: [...L.dir], col: [...L.col], w, n: 1 }); continue; }
    const t = w / (g.w + w || 1);
    g.pos = g.pos.map((v, i) => v + (L.pos[i] - v) * t);
    if (spot) {
      const d = g.dir.map((v, i) => v * g.w + L.dir[i] * w), m = Math.hypot(...d) || 1;
      g.dir = d.map((v) => v / m);
      g.cosO = Math.min(g.cosO, L.cosO);
    }
    g.col = g.col.map((v, i) => v + L.col[i]);
    g.r = Math.max(g.r, L.r); g.w += w; g.n++;
    if (!g.role.split('+').includes(L.role)) g.role += `+${L.role}`;
  }
  const score = (g) => (g.kind === 1 ? 1e9 : 0) + g.w * g.r * g.r;
  const onField = (g) => g.kind === 0;
  const lights = groups.sort((a, b) => score(b) - score(a)).slice(0, Math.max(0, n));
  lights.sort((a, b) => onField(b) - onField(a));
  return { lights, field: lights.filter(onField).length, groups: groups.length };
}

// Ergänzung aus der vollen Stufe (10.10.2026). Der leichteren Stufe fehlen
// zwei Drittel des Glases: die Abdeckungen der Kabelrinnen an den
// Seitenwänden und der Bodenkanäle, die hinteren Scheiben der vier
// Glassäulen, die Kabine an der Südwand, sechs Glaskörper hoch an den
// Seitenwänden; dazu die Rohre in den Glassäulen. Ohne sie liegen Kabel und
// Kanäle blank, und durch die Türsymbole der Glassäulen sieht man schwarz.
// Die Möbeldatei bringt diese Materialien ganz aus der vollen Stufe mit, als
// Knoten mit extras[HALL_DETAIL] (scripts/build-hall-furniture.mjs). Hier
// fallen dafür die Teile der leichteren Stufe mit denselben Materialien, und
// die Ergänzung nimmt deren Material (kein Shader doppelt).
// Dazu die Füllung (extras[HALL_FILL]): was die leichtere Stufe an einer
// Stelle ganz weglässt, etwa eine Holzblende auf einem Deckenkasten. Sie
// kommt nur dazu, mit dem Material der leichteren Stufe gleichen Namens.
// Beide bringen aus der Möbeldatei nur Name und Faktoren ihres Materials
// mit, keine Texturen. Am Telefon, ohne Möbel, kommen dieselben Knoten aus
// einer eigenen kleinen Datei (hall.patch, Marke hall-patch unten).
// verify:hangar-hall liest beide Schlüssel aus dem ausgelieferten Viewer und
// prüft Möbel- und Telefon-Datei dagegen.
const HALL_DETAIL = /* hall-detail */ 'detail';
const HALL_FILL = /* hall-fill */ 'fill';
function swapHallDetail(model, extra) {
  const names = new Set();
  const detail = [], fill = [];
  extra.traverse((n) => {
    if (n.userData?.[HALL_DETAIL]) n.traverse((o) => { if (o.isMesh) { detail.push(o); names.add(o.material.name); } });
    else if (n.userData?.[HALL_FILL]) n.traverse((o) => { if (o.isMesh) fill.push(o); });
  });
  if (!detail.length && !fill.length) return null;
  // Ein Material gibt es doppelt, wenn es Teile mit und ohne Eckfarben
  // tragen (der Loader klont es dann mit vertexColors): gesucht wird nach
  // Name und Eckfarben, so bekommt jedes Teil das seines Gegenstücks, auch
  // für die Abdunkelung aus dem Spiel weiter unten.
  const key = (o) => `${o.material.name}|${o.geometry.attributes.color ? 1 : 0}`;
  const byName = new Map(), gone = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    if (!byName.has(key(o))) byName.set(key(o), o.material);
    if (names.has(o.material.name)) gone.push(o);
  });
  const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  let cut = 0, added = 0;
  for (const o of gone) { cut += tris(o.geometry); o.removeFromParent(); o.geometry.dispose(); }
  for (const o of detail) { added += tris(o.geometry); o.material = byName.get(key(o)) ?? o.material; }
  let filled = 0;
  for (const o of fill) { filled += tris(o.geometry); o.material = byName.get(key(o)) ?? o.material; }
  return { materials: names.size, added, cut, parts: gone.length, filled };
}

// Möbel der Halle, die auf dem festen Rand stünden (HALL_RAND, 19.10.2026):
// Die Kisten der Halle standen neben dem Feld, wo jetzt der Gittersteg
// liegt. Was am Boden steht und in den Rand reicht, ohne im Feld zu stehen,
// rückt senkrecht zur Feldkante, an der es liegt, hinaus, bis es frei
// steht; käme es so nicht mehr in die Halle, bleibt es weg. F: das Feld
// (Modellraum der Halle, nach HALL_SHIFT), rim: Breite des Rands.
// Werkhalle (WERK.logo): Das Logo der Westnische säße mitten im Durchgang.
// Seine Ecken im Kasten rücken nach oben und schrumpfen um ihre Mitte, in
// der Geometrie selbst (das Logo ist ein eigenes, ungeteiltes Mesh). o:
// hallSpot, floorY: Boden im Modell. Liefert die Zahl der Ecken.
function werkLogo(model, o, floorY) {
  const L = WERK.logo, toModel = new THREE.Matrix4(), back = new THREE.Matrix4(), v = new THREE.Vector3();
  model.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const hits = [];
  model.traverse((n) => {
    if (!n.isMesh || ![].concat(n.material).some((m) => /decals_logo_glow/i.test(m.name))) return;
    toModel.multiplyMatrices(inv, n.matrixWorld);
    const a = n.geometry.attributes.position, idx = [];
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(toModel);
      const x = v.x - o[0], y = v.y - floorY, z = v.z - o[2];
      if (x > L.x[0] && x < L.x[1] && y > L.y[0] && y < L.y[1] && z > L.z[0] && z < L.z[1]) idx.push(i);
    }
    if (idx.length) hits.push({ n, idx, M: toModel.clone() });
  });
  if (!hits.length) return 0;
  let y0 = Infinity, z0 = Infinity, z1 = -Infinity;
  for (const { n, idx, M } of hits) for (const i of idx) {
    v.fromBufferAttribute(n.geometry.attributes.position, i).applyMatrix4(M);
    y0 = Math.min(y0, v.y); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z);
  }
  const zc = (z0 + z1) / 2, y1 = floorY + L.unten;
  let count = 0;
  for (const { n, idx, M } of hits) {
    const a = n.geometry.attributes.position;
    back.copy(M).invert();
    for (const i of idx) {
      v.fromBufferAttribute(a, i).applyMatrix4(M);
      v.set(v.x, y1 + (v.y - y0) * L.s, zc + (v.z - zc) * L.s).applyMatrix4(back);
      a.setXYZ(i, v.x, v.y, v.z);
      count++;
    }
    a.needsUpdate = true;
    n.geometry.computeBoundingBox(); n.geometry.computeBoundingSphere();
  }
  return count;
}
// Möbel, deren Hüllquader mittig in WERK.frei liegt (Hallenmeter): Sie
// stünden auf dem Weg zum Durchgang (die zwei Pflanzkübel der Westnische)
function werkFrei(model, furn, o, floorY) {
  const F = WERK.frei, b = new THREE.Box3(), c = new THREE.Vector3();
  model.updateMatrixWorld(true);
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
  return furn.filter((n) => {
    b.setFromObject(n).applyMatrix4(toModel);
    if (b.isEmpty()) return false;
    b.getCenter(c);
    const x = c.x - o[0], z = c.z - o[2];
    return x > F.x[0] && x < F.x[1] && z > F.z[0] && z < F.z[1] && b.min.y < floorY + 0.5;
  });
}

function clearRandFurniture(model, furn, F, rim, room, floorY) {
  model.updateMatrixWorld(true);
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert(), b = new THREE.Box3(), c = new THREE.Vector3(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
  const x0 = F.from[0], x1 = F.to[0], z0 = F.from[1], z1 = F.to[1], GAP = 0.3;
  const rx = [room.center[0] - room.halfW + GAP, room.center[0] + room.halfW - GAP], rz = [room.center[2] - room.halfL + GAP, room.center[2] + room.halfL - GAP];
  const out = { moved: [], dropped: [] };
  for (const n of furn) {
    b.setFromObject(n).applyMatrix4(toModel);
    if (b.isEmpty() || b.min.y > floorY + 0.5) continue;
    if (b.max.x <= x0 - rim || b.min.x >= x1 + rim || b.max.z <= z0 - rim || b.min.z >= z1 + rim) continue;
    if (b.min.x >= x0 && b.max.x <= x1 && b.min.z >= z0 && b.max.z <= z1) continue;
    // die Feldkante, hinter der seine Mitte am weitesten liegt
    b.getCenter(c);
    const side = [c.x - x1, x0 - c.x, c.z - z1, z0 - c.z];
    const k = side.indexOf(Math.max(...side));
    const d = [x1 + rim + GAP - b.min.x, x0 - rim - GAP - b.max.x, z1 + rim + GAP - b.min.z, z0 - rim - GAP - b.max.z][k];
    const dx = k < 2 ? d : 0, dz = k < 2 ? 0 : d;
    if (b.min.x + dx < rx[0] || b.max.x + dx > rx[1] || b.min.z + dz < rz[0] || b.max.z + dz > rz[1]) { out.dropped.push(n); continue; }
    const A = n.userData.anchor;
    n.parent.worldToLocal(model.localToWorld(p0.set(A[0], A[1], A[2])));
    n.parent.worldToLocal(model.localToWorld(p1.set(A[0] + dx, A[1], A[2] + dz)));
    n.position.add(p1.sub(p0));
    n.userData.anchor = [A[0] + dx, A[1], A[2] + dz];
    out.moved.push(`${n.name || '?'} ${Math.abs(d).toFixed(1)} m`);
  }
  for (const n of out.dropped) n.removeFromParent();
  return out;
}

// Einrichtung zusammenlegen (2026-10-08). Der Build stellt jedes Möbel als
// eigenen Knoten mit Bezugspunkt (extras.anchor, Modellraum der Halle): 137
// Möbel mit 585 Primitiven, also so viele Draw-Calls, im AO-Pass noch einmal
// so viele. Hier wird je Material ein Mesh daraus, im Modellraum der Halle.
// Jedes Möbel behält seinen Eckenbereich und Bezugspunkt; scaleFurniture
// hält es damit in Originalgröße, wenn die Halle mit großen Schiffen wächst.
// Liefert [{ mesh, pieces: [[von, bis, ax, ay, az], …], s, base }] und
// nimmt die zusammengelegten Meshes aus ihren Knoten.
async function mergeFurniture(model, nodes, pause = noPause) {
  if (!nodes.length) return [];
  model.updateMatrixWorld(true);
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const groups = new Map();
  for (const n of nodes) {
    const A = n.userData.anchor;
    n.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || Array.isArray(o.material) || o.geometry.groups.length || o.morphTargetInfluences || !o.geometry.attributes.position) return;
      const g = o.geometry, names = Object.keys(g.attributes).sort();
      const key = `${o.material.uuid}|${names}`;
      let e = groups.get(key);
      if (!e) groups.set(key, (e = { material: o.material, names, parts: [], verts: 0, idx: 0 }));
      e.parts.push({ o, g, A });
      e.verts += g.attributes.position.count;
      e.idx += g.index ? g.index.count : g.attributes.position.count;
    });
  }
  const M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3();
  const out = [];
  for (const e of groups.values()) {
    const index = e.verts > 65535 ? new Uint32Array(e.idx) : new Uint16Array(e.idx);
    // Lage, Normale und Tangente werden gedreht (Float32), der Rest
    // (UV, später Vertexfarben) kommt unverändert in seinem Typ mit
    const arrays = {};
    for (const name of e.names) {
      const a0 = e.parts[0].g.attributes[name];
      const raw = !/^(position|normal|tangent)$/.test(name) && e.parts.every(({ g }) => {
        const a = g.attributes[name];
        return !a.isInterleavedBufferAttribute && a.itemSize === a0.itemSize && a.normalized === a0.normalized && a.array.constructor === a0.array.constructor;
      });
      arrays[name] = { size: a0.itemSize, raw, normalized: raw && a0.normalized, arr: raw ? new a0.array.constructor(e.verts * a0.itemSize) : new Float32Array(e.verts * a0.itemSize) };
    }
    const pieces = [];
    let vo = 0, io = 0;
    for (const { o, g, A } of e.parts) {
      M.multiplyMatrices(toModel, o.matrixWorld);
      N.getNormalMatrix(M);
      const count = g.attributes.position.count;
      for (const name of e.names) {
        const src = g.attributes[name], { arr, size, raw } = arrays[name];
        if (name === 'position' || name === 'normal') {
          // direkt gerechnet (0,8 Mio. Ecken), Matrizen spaltenweise
          const pos = name === 'position', m = pos ? M.elements : N.elements;
          const sa = !src.isInterleavedBufferAttribute && !src.normalized && src.itemSize === 3 ? src.array : null;
          for (let i = 0, j = vo * 3; i < count; i++, j += 3) {
            let x, y, z;
            if (sa) { x = sa[i * 3]; y = sa[i * 3 + 1]; z = sa[i * 3 + 2]; } else { v.fromBufferAttribute(src, i); x = v.x; y = v.y; z = v.z; }
            if (pos) {
              arr[j] = m[0] * x + m[4] * y + m[8] * z + m[12];
              arr[j + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
              arr[j + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
            } else {
              const nx = m[0] * x + m[3] * y + m[6] * z, ny = m[1] * x + m[4] * y + m[7] * z, nz = m[2] * x + m[5] * y + m[8] * z;
              const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
              arr[j] = nx / l; arr[j + 1] = ny / l; arr[j + 2] = nz / l;
            }
          }
        } else if (name === 'tangent') {
          for (let i = 0, j = vo * 4; i < count; i++, j += 4) {
            v.fromBufferAttribute(src, i).transformDirection(M);
            arr[j] = v.x; arr[j + 1] = v.y; arr[j + 2] = v.z; arr[j + 3] = src.getW(i);
          }
        } else if (raw) arr.set(src.array.subarray(0, count * size), vo * size);
        else for (let i = 0; i < count; i++) for (let c = 0; c < size; c++) arr[(vo + i) * size + c] = src.getComponent(i, c);
      }
      if (g.index) {
        const I = g.index.array;
        for (let t = 0; t < g.index.count; t++) index[io + t] = I[t] + vo;
        io += g.index.count;
      } else {
        for (let t = 0; t < count; t++) index[io + t] = vo + t;
        io += count;
      }
      pieces.push([vo, vo + count, A[0], A[1], A[2]]);
      vo += count;
      o.removeFromParent();
      await pause();
    }
    const geo = new THREE.BufferGeometry();
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    for (const name of e.names) geo.setAttribute(name, new THREE.BufferAttribute(arrays[name].arr, arrays[name].size, arrays[name].normalized));
    // Hülle für jedes s ≤ 1: Jede Ecke wandert auf ihren Bezugspunkt zu,
    // bleibt also im Quader aus Ecken und Bezugspunkten
    geo.computeBoundingBox();
    for (const p of pieces) geo.boundingBox.expandByPoint(v.set(p[2], p[3], p[4]));
    geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(geo, e.material);
    mesh.name = `furniture:${e.material.name}`;
    model.add(mesh);
    out.push({ mesh, pieces, s: 1, base: null });
  }
  return out;
}

// Möbel in Originalgröße: s = 1/k (k = Maßstab der Halle), jedes um seinen
// Bezugspunkt; gerechnet und hochgeladen wird nur, wenn sich s ändert.
function scaleFurniture(list, s) {
  for (const f of list) {
    if (f.s === s) continue;
    const P = f.mesh.geometry.attributes.position, pos = P.array;
    const base = f.base || (f.base = pos.slice());
    for (const [i0, i1, ax, ay, az] of f.pieces) {
      for (let i = i0 * 3; i < i1 * 3; i += 3) {
        pos[i] = ax + (base[i] - ax) * s;
        pos[i + 1] = ay + (base[i + 1] - ay) * s;
        pos[i + 2] = az + (base[i + 2] - az) * s;
      }
    }
    P.needsUpdate = true;
    f.s = s;
  }
}

// Werkstatt (16.10.2026). Krisz: „das ganzer hangar sieht iwi so steril aus,
// es wirkt nicht wie ein flugzeughangar, es fehlt öl, cracks auf dem boden,
// beton, werkzeuge, schläuche, fuel, diagnosegeräte“. Die Revel-&-York-
// Deluxe ist im Spiel ein sauberer Ausstellungsraum: keine Abnutzung, keine
// Boden-Decals, Möbel nur an den Wänden. Gerät und Abnutzung kommen aus
// anderen Spielhallen (PC-Auftrag .planning/notes/hangar-werkstatt.md):
// hall.workshop.url bringt die Requisiten (Knoten prop_*), hall.workshop.boden
// die Boden-Decals (decal_*), die json dazu die Anordnung um das Landefeld
// der Spielhalle (layout). placeWorkshop überträgt sie aufs Schiffsfeld: über
// dem Feld anteilig, daneben mit demselben Abstand zum Feldrand in Metern.
// Requisiten über dem Feld fallen weg (dort steht das Schiff, und das Feld
// fährt); Decals dort fahren mit dem Aufzug. Wo die Halle schon etwas stehen
// hat (floorGrid), rückt ein Requisit bis 3 m weiter oder fällt weg. Das
// Budget je Stufe zählt Materialien, also Zeichenbefehle nach dem
// Zusammenlegen (mergeFurniture).
const WORK_BUDGET = { hoch: { props: 96, decals: 24 }, mittel: { props: 40, decals: 16 }, niedrig: { props: 0, decals: 10 } };
const WORK_CELL = 0.5;          // Raster der Bodenbelegung, m
const WORK_BAND = [0.12, 2.4];  // belegt ist, was so hoch über dem Boden liegt, m
const WORK_EDGE = 1;            // Requisiten mindestens so weit vom Feldrand, m
const WORK_LIFT = 0.004;        // Decals so hoch über dem Boden, m (dazu polygonOffset)
const WORK_MOVE = 3;            // so weit darf ein Requisit ausweichen, m
const WORK_FLOOR = 0.35;        // höher oder tiefer im Spiel: an der Wand, auf einem Regal, in einer Rinne
const WORK_WALL = 1.5;          // Abstand zur Hallenwand beim Stauchen der Anordnung, m
// Kabelstränge der Spielhalle fallen weg (22.10.2026, Krisz: „kabel
// connected nicht“). Dort laufen sie in einer Rinne, an der Wand hoch oder
// unter die Decke; hier stand ein 2-m-Strang frei im Raum und ein
// Kabelbündel endete offen auf dem Boden. Leitungen legt WORK_DEKO.leitungen
// von Gerät zu Gerät.
const WORK_LOSE = ['kabel'];
// Was Krisz genannt hat, kommt zuerst ins Budget (Rolle aus info.props)
const WORK_FIRST = ['diagnose', 'schlauch', 'treibstoff', 'gasflasche', 'werkzeug', 'generator', 'kabeltrommel', 'wagen'];
// Beidseitig und ohne Ausstanzen (18.10.2026). Krisz: „das rohr ist
// durchsichtig“. Der Luftschlauch ist im Export eine einzelne Stofflage mit
// Normalen nach außen: Von der offenen Seite her fehlte die Innenwand, man
// sah durch die Windungen auf den Boden. Dazu stanzt sein Material Risse
// aus (MASK); die Lage ist überall sonst deckend.
const WORK_TWO_SIDED = /airduct_hose/i;
// Spuren auf dem Feld: [Knoten, Bruchteil der halben Feldbreite, der halben
// Feldlänge]. Im Spiel ist das Landefeld Asphalt ohne Decals, und Risse,
// Schutt und große Öllachen kennt die Anordnung gar nicht (im Spiel kaum in
// Hallen). Unser Feld ist der helle Lack der Ausstellungshalle, und auf ihm
// steht das Schiff, wo man hinsieht: Dort liegen diese Spuren so, dass ein
// kleines Schiff sie nicht verdeckt. Sie fahren mit dem Aufzug; im Budget
// kommen sie zuerst. Öl liegt seit dem 18.10.2026 nicht mehr hier, sondern
// nach Schiffsgröße unter dem Schiff (WORK_DIENST.spuren); Krisz: die große
// Lache in der Feldmitte sah aus wie verschüttete Tinte.
// verify:hangar-hall [12] liest den Block und prüft jeden Knoten an der
// ausgelieferten Bodendatei.
const WORK_FIELD = /* work-field */ [
  ["decal_riss_0", 0.66, 0.28], ["decal_riss_1", -0.68, 0.4],
  ["decal_betonschutt_0", 0.62, -0.38], ["decal_riss_1", 0.48, -0.66], ["decal_riss_0", -0.5, -0.6],
  ["decal_kratzer_0", -0.35, 0.12], ["decal_abrieb_1", 0.32, -0.12], ["decal_betonschutt_0", -0.62, 0.7], ["decal_reifenspur_0", 0.2, 0.75]
] /* /work-field */;
// Feldboden aus dem Spiel (17.10.2026): Krisz vermisst Beton. Im Spiel ist
// das Landefeld der Aufzug selbst, Asphalt mit Rutschschutz, abgenutzt zu
// beschädigtem Beton; die Bodendatei trägt beide Schichten als eigene
// Knoten (`floors`, Kachel aus info.floors). Auf dem Feld tragen die
// Materialien `mats` (Platten, Bänder, Fugen) die Karten des gewählten
// Bodens statt des Lacks, auf die Fläche projiziert wie die zerfallenen
// Hallen-UVs (boxProject); Leisten und Lampen bleiben. Gewählt ist `pick`
// ("lack": der helle Lack der Halle bleibt), die Seite schaltet mit
// ?boden=beton, ?boden=asphalt oder ?boden=lack um (Vergleich). Krisz
// wählte erst Beton, am selben Abend (17.10.2026) wieder den Lack.
// verify:hangar-hall [12] prüft die Knoten und die Materialien im Feld.
const WORK_PAD = /* work-pad */ { "mats": "mtl_(metal_dotty_01_016|metal_white_03)$", "floors": { "beton": "floor_asphalt_wear", "asphalt": "floor_asphalt" }, "pick": "lack" } /* /work-pad */;
// Wartungsplatz am Schiff (18.10.2026). Krisz: „die assets sind allgemein
// zu wenige, und sind nicht belivable plaziert“; Öl und Gerät nach der
// Schiffsgröße, Gerät an Arbeitsplätzen gruppiert, Schläuche und Kabel zu
// Generator oder Treibstoff, die Bedeutung der Requisiten gespeichert
// (Katalog, public/hangar/props/katalog.json, PC-Auftrag
// .planning/notes/hangar-katalog.md). Je Schiff neu um seinen Umriss
// gestellt und mit dem Aufzug gefahren (layDienst), das Gerät in
// Originalgröße aus dem Gerätesatz (scripts/build-hangar-dienst.mjs liest
// diesen Block und packt genau diese Knoten).
// stationen: Arbeitsplätze; `wo` sagt, wo am Schiff: ["seite", ±1 (+x oder
// -x), Lage längs als Bruchteil der halben Länge (+ zum Bug)] oder ["ende",
// ±1 (Bug oder Heck), Lage quer als Bruchteil der halben Breite]; der Platz
// rückt von außen an den Rumpf heran, bis er an ihn stößt (DIENST_CLEAR,
// Grundriss von unten: shipUnder), unter Flügeln nur mit Kopffreiheit.
// `sonst`: weitere Stellen, falls die erste nicht ins Feld passt (das Gerät
// fährt mit dem Aufzug, große Schiffe lassen dort kaum Platz). glieder:
// [Knoten, x, z, Drehung, Höhe] im Platz: z zeigt vom Schiff weg, Drehung 0
// heißt Vorderseite des Spiels (-z) zum Schiff. `ab` und `bis` (m, größte
// Ausdehnung des Schiffs): Der Platz steht nur an Schiffen dieser Größe;
// `frei` (m): so weit bleibt er von jedem Teil des Rumpfs, auch von hohen
// (Frachtzone hinter dem Heck statt unter den Triebwerken).
// Krisz am 18.10.2026: am Carrack wirkte der Platz winzig; das Gerät bleibt
// in Originalgröße, große Schiffe bekommen mehr und größeres Gerät des
// Spiels (Gabelstapler, Container, Frachtwagen, Schweißkran, große
// Schlauchtrommel am Bodenanschluss), Plätze an beiden Enden doppelt, und
// Leitungen von jedem. Die Zusammensetzungen folgen den Arbeitsplätzen
// des Katalogs (Diagnose mit Kabeltrommel 7 und Kisten mit Kabeltrommel 4
// stehen im Spiel auf dem Landefeld, Gasflasche neben Feuerlöscher in 71 %).
// Fahrzeuge unter 10 m (Bikes, Rover, Nox, X1, Dragonfly, Fury, Storm) bekommen
// nur Werkzeug, Treibstoff, Diagnose, Werkbank und Kegel: Generator,
// Kistenstapel, zweite Diagnose und Leiter waren größer als das Fahrzeug,
// es stand in einem Haufen Gerät (19.10.2026).
// Ab 130 m (Polaris, Reclaimer, 890 Jump, Idris; alle in der XL-Halle) sechs
// Plätze mehr an den Längsseiten, je eine Zusammensetzung von oben noch
// einmal: An der Polaris (155 m) standen auf der Seite zur Kamera vier
// Plätze auf 155 m Rumpf, bis zu 100 m auseinander, und der Wartungsplatz
// ging auf der Fläche der Halle unter (Aufnahme vom PC, 19.11.2026).
// leitungen: Schlauch oder Kabel aus dem Satz, vom Anschluss am Gerät
// ([Platz, x, z, Höhe der Achse] im Platz: auf der Fläche, die zum Schiff
// zeigt; der Stecker steckt darin) über den Boden unter den Rumpf und dort
// senkrecht hinauf in ihn, an einer flachen Stelle nahe [Bruchteil quer,
// längs] (DIENST_PORT); das Spiel verlegt keine Leitung zum Schiff, die
// Stücke sind seine. Krisz am 22.10.2026: „kabel connected nicht“, sie
// begannen 0,2 bis 0,3 m vor dem Gerät in der Luft und endeten lose auf dem
// Boden. Die Anschlüsse sind an der Geometrie vermessen: Generator am
// Schaltkasten, Schlauchtrommel an ihrem Rohrstutzen, Diagnose unten an der
// Front, Tankstelle an einer Buchse des Bodenanschlusses (der dafür mit den
// Buchsen zum Schiff steht); verify:hangar-hall [14] prüft jeden daran.
// spuren: Öl unter dem Schiff, [Knoten, Bruchteil quer, längs, Kante als
// Bruchteil der Schiffsbreite (DIENST_SPUR begrenzt sie in m), Drehung],
// meist unter dem Heck, wo die Triebwerke sitzen und eine Lache knapp
// dahinter (von hinten zu sehen); oder an einem Platz, [Knoten, Platz, x, z,
// Kante in m, Drehung] wie ein Glied (verschütteter Treibstoff). verify:hangar-hall [14]
// prüft jeden Knoten am Gerätesatz und am Katalog.
const WORK_DIENST = /* work-dienst */ {
  "stationen": [
    { "name": "strom", "ab": 10, "wo": ["seite", 1, -0.3], "sonst": [["ende", -1, 0.55]], "glieder": [
      ["prop_energie_generator_mobile_1_b", 0, 0.15, 0], ["prop_kabel_cable_reel_6_a", 2.9, 0.2, 0], ["prop_kabel_cable_terminal_6_a", -2.35, -0.15, 15],
      ["prop_licht_light_portable_tripod_1_base_a", -2.9, 1.1, 200], ["prop_sicherheit_tool_fire_extinguisher_1_a", 1.9, 1.0, -30]] },
    { "name": "treibstoff", "wo": ["seite", -1, -0.3], "sonst": [["ende", -1, -0.55]], "glieder": [
      ["prop_schlauch_hose_reel_2_a", 0, 0, 0], ["prop_treibstoff_cell_fuel_1_a", 1.25, 0.15, 0], ["prop_treibstoff_cell_fuel_1_a", 1.55, 0.3, 40],
      ["prop_treibstoff_cell_fuel_1_a", 1.3, 0.5, 75], ["prop_treibstoff_cell_fuel_1_a", 1.6, 0.75, 10], ["prop_treibstoff_cell_fuel_1_a", 1.95, 0.5, 120],
      ["prop_sicherheit_tool_fire_extinguisher_1_a", -1.15, 0.05, 25], ["prop_sicherheit_cone_1_a", -0.8, -1.5, 10], ["prop_sicherheit_cone_1_a", 1.0, -1.6, -20],
      ["prop_reinigung_tool_mop_1_bucket_a", 2.6, -0.7, 30], ["prop_reinigung_tool_mop_1_a", 2.85, -0.45, 70]] },
    { "name": "diagnose", "wo": ["seite", -1, 0.35], "sonst": [["ende", 1, -0.5]], "glieder": [
      ["prop_diagnose_console_diagnostic_2_a", 0, 0, 0], ["prop_kabel_cable_reel_7_a", -1.25, 0.2, 15], ["prop_licht_light_work_light_1_a", 1.25, 0.35, 0],
      ["prop_diagnose_computer_1_a", -2.45, 0.35, 10]] },
    { "name": "werkzeug", "wo": ["seite", 1, 0.35], "sonst": [["ende", 1, 0.5]], "glieder": [
      ["prop_werkzeug_cabinet_tool_1_a", 0, 0, 0], ["prop_werkzeug_storage_toolbox_a", 1.3, -0.15, 25], ["prop_werkzeug_tool_welder_a", -1.45, 0.1, -15],
      ["prop_treibstoff_tank_gas_1_005x005x005_a", -2.15, 0.35, 0], ["prop_licht_light_work_light_2_a", -2.9, 0.5, 0],
      ["prop_transport_trolley_creeper_a", 2.7, -0.9, 80], ["prop_werkzeug_tool_socket_set_1_a", 1.15, -0.95, 35],
      ["prop_werkzeug_tool_socket_set_closed_1_a", 0.45, -0.75, -10], ["prop_werkzeug_bag_toolbox_1_a", 1.9, -1.5, 30],
      ["prop_werkzeug_tool_manual_1_pliers_a", 1.9, -1.48, -110, 0.26], ["prop_werkzeug_tool_manual_1_screwdriver_a", 1.51, -1.49, -141],
      ["prop_werkzeug_tool_manual_1_ratchet_a", 0.59, -1.24, 60], ["prop_werkzeug_tool_allenkey_1_a", 2.35, -1.2, 20]] },
    { "name": "werkbank", "wo": ["seite", -1, -0.75], "sonst": [["ende", -1, -0.75], ["seite", 1, -0.75]], "glieder": [
      ["prop_werkzeug_workbench_mobile_1_a", 0, 0.2, 90], ["prop_werkzeug_tool_socket_set_closed_1_a", -1.35, 0.3, 15, 1.215],
      ["prop_werkzeug_tool_tester_1_b", -0.45, 0.05, 80, 1.215], ["prop_werkzeug_tool_manual_1_ratchet_a", 0.3, 0.25, 100, 1.215],
      ["prop_werkzeug_tool_manual_1_screwdriver_a", 0.55, 0.05, 160, 1.215], ["prop_werkzeug_tool_socket_set_1_a", 1.3, 0.35, -12, 1.215],
      ["prop_lager_drum_dry_1_a", 2.8, 0.35, 0], ["prop_sicherheit_tool_fire_extinguisher_1_a", -2.7, 0.1, 30]] },
    { "name": "lager", "ab": 10, "wo": ["ende", -1, 0.3], "sonst": [["ende", -1, -0.3], ["ende", 1, 0]], "glieder": [
      ["prop_lager_crate_dry_2_0125x0125x0125_a", 0, 0.3, 7], ["prop_lager_crate_dry_2_0125x0125x0125_a", -0.1, -1.1, -89],
      ["prop_lager_crate_metal_2_01x005x0025_a", -0.3, -1.0, 80, 1.25], ["prop_lager_crate_dry_1_0125x0125x00625_a", 1.15, 1.25, 4],
      ["prop_lager_drum_dry_1_a", -1.35, 0.75, 0], ["prop_lager_drum_dry_1_a", -1.8, 0.35, 0], ["prop_kabel_cable_reel_4_a", 0.4, 1.95, 180],
      ["prop_transport_trolley_pallet_1_a", 2.3, -0.2, 90], ["prop_lager_crate_stack_1_025x0125x00625_a", -3.4, 0.9, 90],
      ["prop_transport_prop_dumper_transport_pallet_a", 5.0, 0.5, 4], ["prop_lager_crate_dry_2_0125x0125x0125_a", 4.6, 0.15, 10, 0.25],
      ["prop_lager_crate_metal_2_01x005x0025_a", 5.45, 0.95, 85, 0.25], ["prop_lager_box_plastic_4_weapon_005x010x005_a", -3.85, -0.55, 2],
      ["prop_lager_box_plastic_4_weapon_closed_005x010x0025_a", -3.8, -0.55, -3, 0.5], ["prop_lager_box_plastic_4_ammo_0025x005x0025_a", -2.95, -0.5, 14]] },
    { "name": "leiter-klein", "ab": 10, "bis": 30, "wo": ["seite", 1, 0.75], "sonst": [["seite", -1, 0.75]], "glieder": [
      ["prop_heben_ladder_step_1_a", 0, 0, 0]] },
    { "name": "leiter", "ab": 30, "wo": ["seite", 1, 0.75], "sonst": [["seite", -1, 0.75], ["seite", 1, 0.55]], "glieder": [
      ["prop_heben_ladder_mobile_1_b", 0, 0.2, 0], ["prop_sicherheit_cone_1_a", -0.9, -0.6, 0], ["prop_sicherheit_cone_1_a", 0.9, -0.6, 25]] },
    { "name": "transport", "ab": 30, "wo": ["ende", -1, -0.8], "sonst": [["ende", 1, 0.75], ["ende", -1, 0.85]], "glieder": [
      ["prop_transport_machine_forklift_1_b", 0, 0.6, 90], ["prop_transport_machine_forklift_1_extension_console_a", 3.3, 0.4, 0],
      ["prop_transport_prop_dumper_transport_pallet_a", -3.9, 0.5, 0], ["prop_lager_crate_dry_2_0125x0125x0125_a", -4.3, 0.15, 5, 0.25],
      ["prop_lager_crate_dry_1_0125x0125x00625_a", -3.5, 1.15, -8, 0.25]] },
    { "name": "tankstelle", "ab": 60, "wo": ["seite", -1, 0.05], "sonst": [["seite", -1, -0.1], ["ende", -1, -0.35]], "glieder": [
      ["prop_schlauch_hose_reel_1_065x045x045_a", 0, 0.8, 0], ["prop_schlauch_hose_floor_1_socket_a", -4.6, 0.6, 180],
      ["prop_treibstoff_tank_gas_2_025x0125x0125_a", 4.7, 0.1, 0], ["prop_treibstoff_tank_gas_2_025x0125x0125_a", 4.7, 1.55, 4],
      ["prop_sicherheit_tool_fire_extinguisher_1_a", 3.0, -1.0, 20], ["prop_sicherheit_cone_1_a", -2.6, -1.4, 0], ["prop_sicherheit_cone_1_a", 2.4, -1.6, 30]] },
    { "name": "schweiss", "ab": 60, "wo": ["seite", 1, -0.7], "sonst": [["ende", -1, 0.7], ["seite", 1, -0.55]], "glieder": [
      ["prop_werkzeug_crane_welding_arm_1_a", 0, 1.5, 0], ["prop_treibstoff_tank_gas_2_025x0125x0125_a", 4.2, 0.4, 90],
      ["prop_treibstoff_tank_gas_1_005x005x005_a", -3.6, 0.2, 0], ["prop_treibstoff_tank_gas_1_005x005x005_a", -3.95, 0.75, 0],
      ["prop_sicherheit_tool_fire_extinguisher_1_a", -3.3, 1.2, 40], ["prop_werkzeug_tool_welder_a", 2.4, -1.4, -25]] },
    { "name": "lager-gross", "ab": 60, "wo": ["ende", -1, -0.45], "sonst": [["ende", -1, 0.65], ["ende", 1, -0.6]], "glieder": [
      ["prop_lager_storage_container_1_025x05x025_a", -1.4, 1.0, 0], ["prop_lager_storage_container_1_025x05x025_a", 1.4, 1.0, 0],
      ["prop_lager_storage_container_1_025x05x025_a", -1.4, 1.0, 0, 2.5], ["prop_lager_crate_stack_1_025x0125x00625_a", 4.0, 0.6, 0],
      ["prop_transport_prop_dumper_transport_pallet_a", -4.7, 0.2, 0], ["prop_lager_crate_dry_2_0125x0125x0125_a", -4.9, -0.1, 3, 0.25],
      ["prop_lager_crate_metal_2_01x005x0025_a", -4.4, 0.75, 85, 0.25], ["prop_transport_trolley_pallet_1_a", 1.0, -2.6, 90],
      ["prop_lager_crate_multipurpose_1_0125x0125x0125_a", -1.58, -3.2, -98], ["prop_lager_crate_multipurpose_1_0125x0125x0125_a", -0.08, -2.83, 177]] },
    { "name": "fracht", "ab": 60, "wo": ["ende", 1, 0.55], "sonst": [["ende", 1, -0.55], ["ende", -1, 0.9]], "glieder": [
      ["prop_transport_trolley_cargo_1_a", 0, 1.2, 90], ["prop_lager_crate_dry_2_0125x0125x0125_a", -4.6, 0.4, 12],
      ["prop_lager_crate_dry_2_0125x0125x0125_a", -4.4, 1.8, -6], ["prop_lager_crate_dry_1_0125x0125x00625_a", -4.5, 1.1, 0, 1.25]] },
    { "name": "strom-bug", "ab": 60, "wo": ["seite", -1, 0.7], "sonst": [["seite", -1, 0.55], ["ende", 1, -0.8]], "glieder": [
      ["prop_energie_generator_mobile_1_b", 0, 0.15, 0], ["prop_kabel_cable_reel_6_a", 2.9, 0.2, 0], ["prop_kabel_cable_terminal_6_a", -2.35, -0.15, 15],
      ["prop_licht_light_portable_tripod_1_base_a", -2.9, 1.1, 200]] },
    { "name": "werkzeug-heck", "ab": 60, "wo": ["seite", -1, -0.6], "sonst": [["seite", -1, -0.45], ["ende", -1, 0.1]], "glieder": [
      ["prop_werkzeug_cabinet_tool_1_a", 0, 0, 0], ["prop_werkzeug_storage_toolbox_a", 1.3, -0.15, 25], ["prop_licht_light_work_light_2_a", -1.6, 0.4, 0],
      ["prop_transport_trolley_creeper_a", 2.6, -0.9, 95], ["prop_werkzeug_tool_socket_set_1_a", 1.05, -0.95, 35],
      ["prop_werkzeug_tool_manual_1_ratchet_a", 1.7, -1.35, 65], ["prop_werkzeug_tool_manual_1_pliers_a", 2.0, -1.6, 140],
      ["prop_werkzeug_bag_toolbox_2_a", -0.95, -0.9, -20]] },
    { "name": "diagnose-bug", "ab": 10, "wo": ["ende", 1, 0.3], "sonst": [["seite", 1, 0.55], ["ende", 1, -0.3]], "glieder": [
      ["prop_diagnose_console_diagnostic_1_a", 0, 0, 0], ["prop_kabel_cable_reel_7_a", 1.3, 0.25, -10], ["prop_licht_light_work_light_1_a", -1.3, 0.35, 0]] },
    { "name": "frachtzone", "ab": 60, "frei": 6, "wo": ["ende", -1, 0], "sonst": [["ende", -1, 0.4], ["ende", 1, 0]], "glieder": [
      ["prop_lager_storage_container_1_025x05x025_a", -6.0, 2.6, 0], ["prop_lager_storage_container_1_025x05x025_a", -3.3, 2.6, 0],
      ["prop_lager_storage_container_1_025x05x025_a", -0.6, 2.6, 0], ["prop_lager_storage_container_1_025x05x025_a", -6.0, 2.6, 0, 2.5],
      ["prop_lager_storage_container_1_025x05x025_a", -3.3, 2.6, 0, 2.5], ["prop_transport_machine_forklift_1_b", 3.6, 1.2, -70],
      ["prop_transport_trolley_cargo_1_a", 8.8, 2.8, 0], ["prop_transport_prop_dumper_transport_pallet_a", 3.4, 5.4, 6],
      ["prop_lager_crate_dry_2_0125x0125x0125_a", 3.0, 5.1, 2, 0.25], ["prop_lager_crate_dry_1_0125x0125x00625_a", 3.9, 6.0, -4, 0.25],
      ["prop_transport_trolley_pallet_1_a", -9.2, 1.4, 15], ["prop_sicherheit_cone_1_a", -4.0, -1.4, 0], ["prop_sicherheit_cone_1_a", 0.2, -1.6, 20],
      ["prop_sicherheit_cone_1_a", 4.4, -1.4, -10]] },
    { "name": "vorfeld", "ab": 60, "frei": 4, "wo": ["ende", 1, -0.35], "sonst": [["ende", 1, 0.35], ["ende", 1, 0]], "glieder": [
      ["prop_lager_crate_stack_1_025x0125x00625_a", -2.2, 0.8, 90], ["prop_lager_crate_stack_1_025x0125x00625_a", -2.2, 2.6, 90],
      ["prop_transport_prop_dumper_transport_pallet_a", 1.4, 0.9, 0], ["prop_lager_crate_dry_2_0125x0125x0125_a", 1.0, 0.6, 8, 0.25],
      ["prop_lager_crate_metal_2_01x005x0025_a", 1.9, 1.5, 90, 0.25], ["prop_lager_drum_dry_1_a", 3.6, 0.4, 0], ["prop_lager_drum_dry_1_a", 4.2, 0.8, 0],
      ["prop_lager_drum_dry_1_a", 3.7, 1.1, 0], ["prop_licht_light_portable_tripod_1_base_a", -4.6, 0.3, 160],
      ["prop_sicherheit_tool_fire_extinguisher_1_a", 5.2, 0.0, 30], ["prop_sicherheit_cone_1_a", -1.0, -1.3, 0], ["prop_sicherheit_cone_1_a", 2.6, -1.3, 15]] },
    { "name": "transport-seite", "ab": 130, "wo": ["seite", 1, 0.05], "sonst": [["seite", 1, 0.15], ["seite", 1, -0.1]], "glieder": [
      ["prop_transport_machine_forklift_1_b", 0, 0.6, 90], ["prop_transport_machine_forklift_1_extension_console_a", 3.3, 0.4, 0],
      ["prop_transport_prop_dumper_transport_pallet_a", -3.9, 0.5, 0], ["prop_lager_crate_dry_2_0125x0125x0125_a", -4.3, 0.15, 5, 0.25],
      ["prop_lager_crate_dry_1_0125x0125x00625_a", -3.5, 1.15, -8, 0.25]] },
    { "name": "lager-seite", "ab": 130, "wo": ["seite", 1, -0.48], "sonst": [["seite", 1, -0.4], ["seite", 1, 0.55]], "glieder": [
      ["prop_lager_storage_container_1_025x05x025_a", -1.4, 1.0, 0], ["prop_lager_storage_container_1_025x05x025_a", 1.4, 1.0, 0],
      ["prop_lager_storage_container_1_025x05x025_a", -1.4, 1.0, 0, 2.5], ["prop_lager_crate_stack_1_025x0125x00625_a", 4.0, 0.6, 0],
      ["prop_transport_prop_dumper_transport_pallet_a", -4.7, 0.2, 0], ["prop_lager_crate_dry_2_0125x0125x0125_a", -4.9, -0.1, 3, 0.25],
      ["prop_lager_crate_metal_2_01x005x0025_a", -4.4, 0.75, 85, 0.25], ["prop_transport_trolley_pallet_1_a", 1.0, -2.6, 90],
      ["prop_lager_crate_multipurpose_1_0125x0125x0125_a", -1.58, -3.2, -98], ["prop_lager_crate_multipurpose_1_0125x0125x0125_a", -0.08, -2.83, 177]] },
    { "name": "schweiss-seite", "ab": 130, "wo": ["seite", 1, 0.55], "sonst": [["seite", 1, 0.5], ["seite", 1, 0.2]], "glieder": [
      ["prop_werkzeug_crane_welding_arm_1_a", 0, 1.5, 0], ["prop_treibstoff_tank_gas_2_025x0125x0125_a", 4.2, 0.4, 90],
      ["prop_treibstoff_tank_gas_1_005x005x005_a", -3.6, 0.2, 0], ["prop_treibstoff_tank_gas_1_005x005x005_a", -3.95, 0.75, 0],
      ["prop_sicherheit_tool_fire_extinguisher_1_a", -3.3, 1.2, 40], ["prop_werkzeug_tool_welder_a", 2.4, -1.4, -25]] },
    { "name": "fracht-links", "ab": 130, "wo": ["seite", -1, -0.12], "sonst": [["seite", -1, 0.2], ["seite", -1, -0.9]], "glieder": [
      ["prop_transport_trolley_cargo_1_a", 0, 1.2, 90], ["prop_lager_crate_dry_2_0125x0125x0125_a", -4.6, 0.4, 12],
      ["prop_lager_crate_dry_2_0125x0125x0125_a", -4.4, 1.8, -6], ["prop_lager_crate_dry_1_0125x0125x00625_a", -4.5, 1.1, 0, 1.25]] },
    { "name": "strom-links", "ab": 130, "wo": ["seite", -1, 0.2], "sonst": [["seite", -1, -0.1], ["seite", -1, 0.9]], "glieder": [
      ["prop_energie_generator_mobile_1_b", 0, 0.15, 0], ["prop_kabel_cable_reel_6_a", 2.9, 0.2, 0], ["prop_kabel_cable_terminal_6_a", -2.35, -0.15, 15],
      ["prop_licht_light_portable_tripod_1_base_a", -2.9, 1.1, 200]] },
    { "name": "werkzeug-links", "ab": 130, "wo": ["seite", -1, 0.9], "sonst": [["seite", -1, -0.9], ["seite", -1, 0.5]], "glieder": [
      ["prop_werkzeug_cabinet_tool_1_a", 0, 0, 0], ["prop_werkzeug_storage_toolbox_a", 1.3, -0.15, 25], ["prop_licht_light_work_light_2_a", -1.6, 0.4, 0],
      ["prop_transport_trolley_creeper_a", 2.6, -0.9, 95], ["prop_werkzeug_tool_socket_set_1_a", 1.05, -0.95, 35],
      ["prop_werkzeug_tool_manual_1_ratchet_a", 1.7, -1.35, 65], ["prop_werkzeug_tool_manual_1_pliers_a", 2.0, -1.6, 140],
      ["prop_werkzeug_bag_toolbox_2_a", -0.95, -0.9, -20]] },
    { "name": "kegel-links", "wo": ["ende", 1, -0.9], "sonst": [["ende", 1, -0.6]], "glieder": [
      ["prop_sicherheit_cone_1_a", 0, 0, 0], ["prop_sicherheit_cone_1_a", 1.1, -0.2, 30], ["prop_sicherheit_cone_1_closed_a", 0.5, 0.8, 70]] },
    { "name": "kegel-rechts", "wo": ["ende", 1, 0.9], "sonst": [["ende", 1, 0.6]], "glieder": [
      ["prop_sicherheit_cone_1_a", 0, 0, 0], ["prop_sicherheit_cone_1_a", -1.1, -0.2, -30]] }
  ],
  "leitungen": [
    { "name": "strom", "node": "prop_kabel_maintenance_cable_1_a", "von": ["strom", -1.45, -0.435, 0.6], "nach": [0.45, -0.25] },
    { "name": "treibstoff", "node": "prop_schlauch_maintenance_hose_1_a", "von": ["treibstoff", -0.01, -0.355, 0.235], "nach": [-0.4, -0.15] },
    { "name": "daten", "node": "prop_kabel_maintenance_cable_1_a", "von": ["diagnose", 0.2, -0.285, 0.4], "nach": [-0.25, 0.4] },
    { "name": "tankstelle", "node": "prop_schlauch_maintenance_hose_1_a", "von": ["tankstelle", -4.075, 0.156, 0.14], "nach": [-0.3, 0.05] },
    { "name": "strom-bug", "node": "prop_kabel_maintenance_cable_1_a", "von": ["strom-bug", -1.45, -0.435, 0.6], "nach": [-0.35, 0.55] },
    { "name": "daten-bug", "node": "prop_kabel_maintenance_cable_1_a", "von": ["diagnose-bug", 0.2, -0.492, 0.35], "nach": [0.3, 0.5] }
  ],
  "spuren": [
    ["decal_oel_1", 0.12, -0.6, 0.11, 20], ["decal_oel_1", -0.2, -0.72, 0.08, 200], ["decal_oel_0", -0.42, -0.25, 0.06, 70],
    ["decal_oel_0", 0.25, 0.2, 0.05, 130], ["decal_oel_2", 0.03, -0.35, 0.07, 0], ["decal_oel_0", -0.12, -1.03, 0.06, 40],
    ["decal_oel_2", "treibstoff", 1.55, -0.55, 1.3, 25], ["decal_oel_1", "strom", 0.9, -0.95, 0.8, 110],
    ["decal_oel_2", "tankstelle", -1.8, -1.2, 2.2, 60], ["decal_oel_1", "schweiss", 1.2, -0.6, 1.6, 15],
    ["decal_oel_0", "transport", 0.6, -0.9, 1.4, 160], ["decal_oel_1", "lager-gross", -0.6, -2.2, 1.8, 95], ["decal_oel_0", "frachtzone", 3.4, -0.2, 1.6, 40]
  ]
} /* /work-dienst */;
// Raster des Grundrisses von unten (m); Abstand des Geräts zum Rumpf
// waagrecht und Kopffreiheit darüber, wo es unter einen Flügel ragt (m);
// Abstand zum Feldrand (m); Kante der Ölspuren (m); Schritt beim
// Heranrücken an den Rumpf (m)
const DIENST_CELL = 0.5;
const DIENST_CLEAR = [0.7, 0.5];
const DIENST_EDGE = 0.6;
const DIENST_SPUR = [0.5, 3.5];
const DIENST_STEP = 0.25;
const DIENST_OVER = 3;          // Grundriss so weit über den Kasten hinaus, m
// Anschluss einer Leitung am Rumpf: Höhe der Unterseite dort (m, von bis;
// tiefer hat der Bogen hinauf keinen Platz, höher hinge sie lang herab) und
// wie flach sie in den 3 × 3 Zellen darum sein muss (m), damit das Ende
// überall in ihr steckt; bei gleichem Abstand gewinnt die tiefere Stelle
// (Gewicht je m Höhe). Fahrzeuge, die so tief liegen, dass keine Stelle
// passt, bekommen den zweiten Satz: flacher Bogen, weniger eben. Passt
// auch der nicht (X1), bleibt die Leitung eingerollt.
const DIENST_PORT = [{ lo: 0.45, hi: 4, flat: 0.1, hoch: 2 }, { lo: 0.22, hi: 4, flat: 0.2, hoch: 2 }];
// Stecker und Anschlussstücke der Leitungen (m am Anfang und am Ende des
// Stücks, längs z): Sie behalten beim Biegen ihre Länge und stecken zu 40 %
// im Gerät oder Rumpf; ohne Stück steckt das Ende 5 cm darin
const DIENST_STECKER = { "prop_kabel_maintenance_cable_1_a": [0.1, 0], "prop_schlauch_maintenance_hose_1_a": [0.2, 0.2] };
// Leitungen vor dem Biegen so fein längs schneiden (m im Stück, sliceAlong)
const LEITUNG_SCHNITT = 0.1;
// Hallendeko (21.10.2026). Krisz: „mehr assets auch für hintergrund also
// nicht alles muss um das schiff direkt herumstehen, wir dekorieren mal
// bisschen das hangar, also nicht nur bisschen sondern heavy“, platziert
// mit der Bedeutung aus dem Katalog. Zonen an den Längswänden und an den
// Stirnseiten, zusammengesetzt wie die Arbeitsplätze des Katalogs (`aus`:
// der Platz in public/hangar/props/katalog.json, den die Zone aufgreift):
// Fracht, Gas, Werkstatt, Munition und Energie an der
// Westwand; Leitstand, Sanität und Lager an der Galerie; Lager, Transport,
// Lüftung und Tankstelle an der Ostwand; Fracht am Hallentor. Katalog v3
// dazu: Stor*All-Frachtlager und Gerüstplatz im Westen, Teilelager mit
// Regalen im Osten, Pausenecke, Automat und Maschinenpark vor der Galerie
// (`aus` dort auch eine Zone, wie das Spiel sie stellt, etwa crew+fracht).
// Als Szenen gebaut am 22.10.2026 (Krisz zur Ordnung in einer Reihe: „alles
// steht in einer reihe wie eine asset austestellung und wirkt nicht wie eine
// gut zusammengeebaute scene“): je Zone eine Arbeit im Gange statt einer
// Reihe an der Wand. Hinten eine hohe Silhouette (Containerstapel, Gerüst,
// Hochregal, Raketenstapel), in der Mitte, worum es geht (Bauteil auf der
// Palette mit Werkbank und Diagnose, Stapler vor der beladenen Palette,
// Torpedokisten auf dem Wagen, Schlauch von der Trommel zur Vorfläche), und
// vorn etwas bis an die dunkle Fahrspur; zwischen den Zonen freier Boden.
// Was fährt oder lose steht, steht schräg wie im Spiel; Regale und was mit
// dem Rücken an der Wand steht, bleiben gerade. Bodenlinien nur mit Zweck:
// Stellplätze vor der Galerie, Ladebuchten, Fahrweg aus der Ostnische,
// Gehweg vor der Tür, Schraffur um Gas, Munition und die Hubbühne. Vor den
// Toren und vor der Galerietür bleibt frei.
// Beide Seiten und die Eingänge am 22.10.2026 (Krisz: „nur auf einer seite,
// mehr assets, beide seiten füllen, eingänge richtig gestalten mit eingang
// undso“): mittel stand ganz im Westen, jetzt je drei Szenen West und Ost;
// neu im Osten Stromverteilung und Leitstand. Die vier Aufzugstürme und die
// Galerietür sind Eingänge: schraffierte Schwelle, Gehweg mit Pfeilen bis
// vor das Feld, Wartebank mit Wasser, Sicherheitspunkt (Schlauchkasten mit
// Verbandskasten, Löscher), Kontrollkonsole, Standleuchten. Der Gehweg ist
// `freihalten`: dort steht keine Deko ([17]), und die Werkstatt weicht ihm
// aus wie der Deko selbst.
// Die Nischen am 23.10.2026 (Krisz zur Nische: „da hinten ist nichts drin
// nur davorgestellt“): Sie liegen außerhalb des Hallenraums, also stand
// alles davor. nischen öffnet sie für Deko und Grundriss. Die Ostnische
// füllt sich von innen: Werkzeugwand an der Rückwand, je ein Hochregal an
// Nord- und Rückwand im Süden, Teilelager an der Südwand, Ladeinsel vor Logo und Kübeln,
// Stapler und Wagen locker an der Vorderkante. Bezugspunkte liegen 0,3 m
// vor der Rückwand und mitten vor der Ladeinsel, damit nichts beim
// Schrumpfen in die Wand oder durch die Kübel wandert.
// Die Westnische am selben Tag (Krisz: „westnische kann zu einem tor oder
// rudchgang für bodenfahrzeuge geben, da machen wir auch eine werkstatt
// daraus“) ist die Fahrzeugwerkstatt: Garagentor rechts in der Rückwand
// (0,16 m davor, die Zellen bis x −14,5 gelten als Wand), Zufahrt bis vors
// Feld als `freihalten` mit Rändern, Mittellinie und Pfeilen, daneben
// Torsteuerung und Ladesäule.
// Vor den Fahrzeugen frei am selben Abend (Krisz mit Bild der Nische: „hier
// stehen sachen einfach vorm auto“): Vor jedem Fahrzeug bleibt eine Spur
// in seiner Breite 8 m frei (verify:hangar-hall [17], FAHRSPUR). Die
// Munition stand vor dem Ursa an der Nischenfront; sie ist kompakt (9 m
// breit) an die Westwand zwischen Werkstatt und Energie gezogen, wo die
// Werkinsel stand, der PTV schleppt den Torpedowagen zum Feld. Bei kleinen
// Schiffen hat die Westwand keine weiteren 9 m frei (im Süden endet sie am
// Aufzugsturm bei z −13). Die Werkzeugwand der Werkinsel hängt jetzt an
// der Nordwand der Nische neben der Zufahrt (1,65 m bis zum Gehweg, die
// Werkbank passt dort nicht hin).
// Als Werkstatt eingerichtet am selben Abend (Krisz: „nur weil da paar
// sachen stehen wurde es nicht zu eineer groiund vehicle werkstatt“): drei
// nummerierte Buchten mit Linien an der Rückwand, Bucht 1 der PTV auf der
// Hubbühne (Diagnosekonsole mit Kabel an der Bühne, zwei abgenommene Räder
// daneben, Leiter, Rollbrett, Kabeltrommel), Bucht 2 der ROC vor dem Logo
// mit Diagnosekonsole am Kabel, Bucht 3 der Ursa mit dem Heck an der
// Rückwand und dem Schweißgerät am Kabel. Zwischen ROC und Ursa eine
// Serviceinsel (fahrbare Werkbank mit Werkzeug, Teilewagen mit Rädern,
// Standleuchten), an der Südwand das Reifenlager (Regal mit Reifen und
// Fahrwerksrädern, Reifenstapel) und die Werkbank mit Lichtbalken, Schrank
// und Kabelanschluss. Vor dem Tor Reifenspuren und eine Ölspur. Die Cyclone
// und das Frachtlager sind dafür gegangen.
// Zur Zufahrt am 24.10.2026 (Krisz: „du machst da ein durchgang hin, baust
// eine werkstatt halle“): Die Fahrzeuge stehen jetzt in der Werkhalle
// (WERK) hinter dem Durchgang in der Rückwand, also sind die drei Buchten,
// die Serviceinsel und das Garagentor gegangen. Die Nische ist die Zufahrt:
// 10,8 m breit frei vom Durchgang bis vors Feld (`freihalten`, die Kamera
// fliegt dort hindurch), schraffierte Schwelle, Ränder, Mittellinie,
// Pfeile je Richtung, Reifenspuren; daneben Torkonsole und Kabelanschluss.
// Die beiden Ränder mit Konsole und Anschluss sind eigene Zonen mit dem
// Bezugspunkt auf ihrer Linie: In größeren Hallen rückt jede Zone zu ihrem
// Bezugspunkt, so bleiben sie am Rand des Durchgangs, statt vor ihn zu
// wandern. Reifenlager und Lichtbalken-Werkbank an der Südwand bleiben.
// Nach Zweck eingerichtet am 27.10.2026 (Krisz: „mach mal sinnvolle
// einrichtung, momentan ist es einfach asset ausstellung“): Jede Aufgabe
// steht einmal, dort wo sie gebraucht wird. Am Tor die Fracht, daneben im
// Osten die Tankstelle und die Stromverteilung fürs Schiff, im Westen
// Hubbühne und Gerüst, die Werkstatt und die Munition; die Ostnische ist
// das Lager (Hochregal, Teilelager, Ladeinsel, Stapler), die Westnische die
// Zufahrt, am Feld im Osten der Leitstand, vor der Galerie Pausenecke und
// Automat. Gegangen sind die Doppelten: vier weitere Werkstätten und
// Werkbänke, zweite Tankstelle, Generatoren, drei weitere Lager, die
// Stellplätze mit Staplern und Wagen ohne Arbeit, Lüftung, Reifenlager und
// was vor dem Tor stand. An den vier Türen der Aufzugstürme bleiben
// Sicherheitspunkt, Konsole und Licht; Bank, Wasser und Eimer stehen nur in
// der Pausenecke.
// Fest in der
// Halle (fährt nicht mit dem Aufzug), in Originalgröße wie die Werkstatt:
// Wächst die Halle mit großen Schiffen, rückt die Zone an ihren Bezugspunkt
// auf der Wand. Gepackt wie der Wartungsplatz, in einem eigenen Satz
// (node scripts/build-hangar-dienst.mjs deko -> deko.glb).
// halle: nur in dieser Halle (Koordinaten ihres Modells). `wand`: w
// (Westwand, x klein), o (Ostwand, x groß), n (Hallentor, z klein), s
// (Galerie, z groß); `at` [x, z]: Bezugspunkt auf der Wandlinie im Modell,
// in einer Nische auch in ihr. nischen: [{ name, x: [x0, x1], z: [z0, z1] }]
// Rechtecke im Modell außen an einer Wandlinie, die zum Raum der Deko zählen
// (floorGrid nimmt sie in den Grundriss, [17] prüft, dass sie Hallenboden
// haben und Deko tragen).
// glieder: [Knoten, x, z, Drehung, Höhe] im Platz wie beim Wartungsplatz,
// nur zeigt z zur Wand (z = 0 ist die Wand, die Halle liegt bei z < 0) und
// x nach rechts, mit dem Rücken zur Wand gesehen; Drehung 0 heißt
// Vorderseite des Spiels (-z) zur Halle. Ausnahmen tragen ihre nutzbare
// Seite bei +z und stehen an der Wand mit 180: Werkzeugschrank
// (cabinet_tool_1_a: Schubladen, Auszug) und Wandregal (shelf_wall_1_a:
// Bretter vor den Pfosten), beides am 23.10.2026 von beiden Seiten
// gerendert; der Rollschrank (tool_drawer_1_a) folgt der Regel. Höhe:
// steht auf einem anderen Glied (Container, Kisten auf der Palette) oder
// in dessen Fach (Regalboden, den [17] aus der Geometrie misst).
// spuren: [Knoten, x, z, Kante
// in m, Drehung]; Boden-Decals des Katalogs (props/boden.glb) in etwa ihrer
// Größe im Spiel. stufe: mittel steht ab mittel, hoch nur auf hoch
// (niedrig hat keine Requisiten). freihalten: [[x0, z0, x1, z1]] im Platz
// der Zone, Rechtecke, die frei bleiben (Gehweg eines Eingangs). Was im
// Grundriss (floorGrid) auf Halle
// oder Einrichtung stößt, fällt weg, mit allem, was darauf steht, und die
// Konsole nennt es; das Übrige belegt den Grundriss, die Werkstatt danach
// weicht ihm aus. verify:hangar-hall [17] prüft Knoten, Abstände, Stapel
// und Kosten.
const WORK_DEKO = /* work-deko */ {
  "halle": "revelyork-single",
  "nischen": [
    { "name": "west", "x": [-14.9, 0], "z": [-87.25, -56.8] },
    { "name": "ost", "x": [72, 86.9], "z": [-87.25, -56.8] }
  ],
  "zonen": [
    { "name": "fracht-west", "stufe": "mittel", "aus": "lager+transport", "wand": "w", "at": [3.5, -116.5], "glieder": [
      ["prop_fracht_hurston_freight_container_a", -1.9, -1.556, 0], ["prop_fracht_shipping_container_1_025x05x025_a", -3.6, -1.556, 90.8, 2.764],
      ["prop_fracht_pallet_shipping_1_025x0125x0025_a", 4.3, -1.5, 84], ["prop_fracht_pallet_shipping_1_025x0125x0025_a", 4.3, -1.5, 79.5, 0.25],
      ["prop_fracht_pallet_shipping_1_025x0125x0025_a", 4.3, -1.5, 81, 0.5], ["prop_transport_prop_dumper_transport_pallet_a", -3.4, -5.2, 7],
      ["prop_lager_crate_dry_2_0125x0125x0125_a", -3.983, -4.453, 6, 0.25], ["prop_fracht_crate_metal_4_0125x0125x0125_a", -3.983, -4.453, 9, 1.5],
      ["prop_fracht_crate_metal_4_0125x0125x0125_a", -2.653, -4.617, 6.5, 0.25],
      ["prop_fracht_crate_metal_4_0125x0125x0125_a", -4.147, -5.783, 7, 0.25], ["prop_lager_crate_dry_2_0125x0125x0125_a", -2.817, -5.947, 8, 0.25],
      ["prop_fracht_cargo_multipurpose_1_0125x0125x0125_a", -2.817, -5.947, 6, 1.5],
      ["prop_fracht_crate_metal_4_0125x0125x0125_a", -3.983, -4.453, 7, 2.76], ["prop_fracht_pallet_shipping_1_025x0125x0025_a", 0.6, -5.5, 347],
      ["prop_fracht_cargo_multipurpose_1_0125x0125x0125_a", -0.024, -5.644, 348, 0.25],
      ["prop_fracht_cargo_multipurpose_1_0125x0125x0125_a", -0.024, -5.644, 351, 1.507],
      ["prop_fracht_crate_metal_4_0125x0125x0125_a", 1.224, -5.356, 345.5, 0.25], ["prop_transport_machine_forklift_1_a", 3.5, -8.3, 131]], "spuren": [
      ["decal_linie_lowtech_a_int_decal_4m_a", -3.6, -7.6, 4, 0], ["decal_linie_lowtech_a_int_decal_4m_a", 0.4, -7.6, 4, 0],
      ["decal_linie_lowtech_a_int_decal_05m_a", 2.65, -7.6, 0.5, 0], ["decal_linie_lowtech_a_int_decal_4m_a", -5.6, -5.4, 4, 90],
      ["decal_linie_lowtech_a_int_decal_05m_a", -5.6, -7.65, 0.5, 90], ["decal_linie_lowtech_a_int_decal_4m_a", 2.6, -5.4, 4, 90],
      ["decal_linie_lowtech_a_int_decal_05m_a", 2.6, -7.65, 0.5, 90]] },
    { "name": "geruestplatz-west", "stufe": "hoch", "aus": "maschine+reinigung", "wand": "w", "at": [3.5, -93.75], "glieder": [
      ["prop_maschine_construction_scaffold_base_04x02x02_a", -1, -1.416, 0],
      ["prop_maschine_construction_scaffold_mid_04x02x02_a", -1, -1.416, 0, 2.012],
      ["prop_maschine_construction_scaffold_top_04x02x01_a", -1, -1.416, 0, 4.012], ["prop_heben_ladder_step_1_a", 1.75, -1.2, 12],
      ["prop_maschine_lift_scissor_1_a", 1.1, -5, 6], ["prop_werkzeug_bag_toolbox_1_a", 2.435, -4.738, 26, 2.05],
      ["prop_kabel_cable_reel_7_a", -0.292, -4.854, 351, 2.05], ["prop_licht_light_portable_tripod_1_base_a", 3.3, -2.9, 188],
      ["prop_kabel_cable_reel_7_a", 3.6, -0.665, 0], ["prop_werkzeug_bag_toolbox_2_a", -2.6, -2.9, 15],
      ["prop_werkzeug_tool_socket_set_closed_1_a", -1.9, -3.3, 325], ["prop_sicherheit_cone_2_a", -2.9, -7.6, 10],
      ["prop_sicherheit_cone_2_a", -0.2, -8, 40], ["prop_sicherheit_cone_2_a", 2.7, -7.8, 335]], "spuren": [
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", -0.2, -3.5, 2.8, 0],
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", 2.6, -3.5, 2.8, 0],
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", -0.2, -6.6, 2.8, 0],
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", 2.6, -6.6, 2.8, 0],
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", -1.6, -5.05, 3.1, 90],
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", 4, -5.05, 3.1, 90]], "leitungen": [
      { "name": "trommel-licht", "node": "prop_kabel_maintenance_cable_1_a", "von": [3.6, -0.832, 0.3, 90], "nach": [3.331, -2.682, 0.55, 278] }] },
    { "name": "munition-west", "stufe": "hoch", "aus": "munition", "wand": "w", "at": [3.5, -35.3], "glieder": [
      ["prop_munition_crate_torpedo_1_07x0075x0075_a", -1, -0.75, 0], ["prop_munition_crate_torpedo_1_05x0075x0075_a", -0.4, -0.75, 358, 0.767],
      ["prop_munition_uee_lawless_prop_ammocrate_01", 3.6, -0.95, 0], ["prop_munition_rack_torpedo_1_a", 3.05, -4.05, 0],
      ["prop_munition_uee_lawless_prop_missilestack_large", -0.6, -3.9, 0],
      ["prop_munition_uee_lawless_prop_missilestack_large", -0.6, -3.9, 1.5, 1.731],
      ["prop_munition_uee_lawless_prop_missilestack_medium", 1, -3.75, 0], ["prop_transport_trolley_mobile_1_a", -3.15, -4.35, 0],
      ["prop_munition_crate_torpedo_1_03x0075x0075_a", -4.001, -3.65, 89, 0.55],
      ["prop_munition_crate_torpedo_1_03x0075x0075_a", -3.15, -3.65, 91.5, 0.55],
      ["prop_munition_crate_torpedo_1_03x0075x0075_a", -2.3, -3.65, 89.5, 0.55],
      ["prop_munition_ammo_box_1_ballistic_1x05x025_a", -3.65, -5.95, 6, 0.55],
      ["prop_munition_ammo_box_1_ballistic_open_1x05x025_a", -2.55, -5.85, 356, 0.55], ["prop_fahrzeug_grin_ptv", -3.15, -8.5, 0],
      ["prop_munition_ammo_box_1_pallet_250x125x025_a", -0.45, -7, 0], ["prop_munition_ammo_box_1_ballistic_1x05x025_a", -1, -6.73, 0, 0.25],
      ["prop_munition_ammo_box_1_ballistic_1x05x025_a", 0.1, -6.73, 2, 0.25], ["prop_munition_ammo_box_1_ballistic_1x05x025_a", -1, -7.27, 358, 0.25],
      ["prop_munition_ammo_box_1_ballistic_open_1x05x025_a", -1, -7.27, 354, 0.504], ["prop_munition_crate_torpedo_1_03x0075x0075_a", 2.95, -7, 0],
      ["prop_munition_crate_torpedo_1_03x0075x0075_a", 2.95, -7, 358.5, 0.767], ["prop_munition_crate_torpedo_1_03x0075x0075_a", 2.95, -7, 0.5, 1.534],
      ["prop_munition_crate_torpedo_1_03x0075x0075_open_a", 0, -10.2, 2], ["prop_sicherheit_cone_2_a", -4.85, -10.3, 20],
      ["prop_sicherheit_cone_2_a", 4.75, -10.6, 350]], "spuren": [
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", -2.5, -10.95, 3.95, 0],
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", 1.45, -10.95, 3.95, 0]] },
    { "name": "zufahrt-west", "stufe": "mittel", "aus": "tor", "wand": "w", "at": [-14.6, -72], "freihalten": [[-8.4, -28.1, 8.4, -0.55]], "glieder": [], "spuren": [
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", -1.35833, -0.85, 2.71667, 0], ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", 1.35833, -0.85, 2.71667, 0],
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", -4.075, -0.85, 2.71667, 0], ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", 4.075, -0.85, 2.71667, 0],
      ["decal_linie_lowtech_a_int_decal_1m_a", 0, -2.7, 1, 270], ["decal_linie_lowtech_a_int_decal_1m_a", 0, -4.7, 1, 270],
      ["decal_linie_lowtech_a_int_decal_1m_a", 0, -6.7, 1, 270], ["decal_linie_lowtech_a_int_decal_1m_a", 0, -8.7, 1, 270],
      ["decal_linie_lowtech_a_int_decal_1m_a", 0, -10.7, 1, 270], ["decal_linie_lowtech_a_int_decal_1m_a", 0, -12.7, 1, 270],
      ["decal_linie_lowtech_a_int_decal_1m_a", 0, -14.7, 1, 270], ["decal_linie_lowtech_a_int_decal_1m_a", 0, -16.7, 1, 270],
      ["decal_linie_lowtech_a_int_decal_1m_a", 0, -18.7, 1, 270], ["decal_linie_lowtech_a_int_decal_1m_a", 0, -20.7, 1, 270],
      ["decal_linie_lowtech_a_int_decal_1m_a", 0, -22.7, 1, 270], ["decal_linie_lowtech_a_int_decal_1m_a", 0, -24.7, 1, 270],
      ["decal_linie_lowtech_a_int_decal_1m_a", 0, -26.7, 1, 270], ["decal_pfeil_decal_arrow_0075x0075x001_a", -3.5, -5.7, 1.3, 270],
      ["decal_pfeil_decal_arrow_0075x0075x001_a", -3.5, -13.7, 1.3, 270], ["decal_pfeil_decal_arrow_0075x0075x001_a", -3.5, -21.7, 1.3, 270],
      ["decal_pfeil_decal_arrow_0075x0075x001_a", 3.5, -3.7, 1.3, 90], ["decal_pfeil_decal_arrow_0075x0075x001_a", 3.5, -11.7, 1.3, 90],
      ["decal_pfeil_decal_arrow_0075x0075x001_a", 3.5, -19.7, 1.3, 90], ["decal_reifenspur_decal_tire_marks_straight_a", -4.6, -5.4, 3, 90],
      ["decal_reifenspur_decal_tire_marks_straight_a", -2.4, -5.4, 3, 90], ["decal_reifenspur_decal_tire_marks_straight_a", 2.4, -5.4, 3, 90],
      ["decal_reifenspur_decal_tire_marks_straight_a", 4.6, -5.4, 3, 90], ["decal_reifenspur_decal_tire_marks_straight_a", -4.6, -8.4, 3, 90],
      ["decal_reifenspur_decal_tire_marks_straight_a", -2.4, -8.4, 3, 90], ["decal_reifenspur_decal_tire_marks_straight_a", 2.4, -8.4, 3, 90],
      ["decal_reifenspur_decal_tire_marks_straight_a", 4.6, -8.4, 3, 90], ["decal_reifenspur_decal_tire_marks_straight_a", -4.6, -11.4, 3, 90],
      ["decal_reifenspur_decal_tire_marks_straight_a", -2.4, -11.4, 3, 90], ["decal_reifenspur_decal_tire_marks_straight_a", 2.4, -11.4, 3, 90],
      ["decal_reifenspur_decal_tire_marks_straight_a", 4.6, -11.4, 3, 90], ["decal_oel_oil_line_a", -3.2, -7, 3, 270]] },
    { "name": "zufahrt-nord-west", "stufe": "mittel", "aus": "kabel", "wand": "w", "at": [-14.6, -80.4], "glieder": [
      ["prop_kabel_cable_terminal_1_floor_a", -1.2, -0.5, 0]], "spuren": [
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", 1.60833, -0.85, 2.71667, 0], ["decal_linie_lowtech_a_int_decal_4m_a", 0, -3.1, 4, 270],
      ["decal_linie_lowtech_a_int_decal_4m_a", 0, -7.1, 4, 270], ["decal_linie_lowtech_a_int_decal_4m_a", 0, -11.1, 4, 270],
      ["decal_linie_lowtech_a_int_decal_4m_a", 0, -15.1, 4, 270], ["decal_linie_lowtech_a_int_decal_4m_a", 0, -19.1, 4, 270],
      ["decal_linie_lowtech_a_int_decal_4m_a", 0, -23.1, 4, 270], ["decal_linie_lowtech_a_int_decal_2m_a", 0, -26.1, 2, 270],
      ["decal_linie_lowtech_a_int_decal_1m_a", 0, -27.6, 1, 270]] },
    { "name": "zufahrt-sued-west", "stufe": "mittel", "aus": "tor", "wand": "w", "at": [-14.6, -63.6], "glieder": [
      ["prop_diagnose_console_diagnostic_2_a", 1.2, -0.6, 0]], "spuren": [
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", -1.60833, -0.85, 2.71667, 0], ["decal_linie_lowtech_a_int_decal_4m_a", 0, -3.1, 4, 270],
      ["decal_linie_lowtech_a_int_decal_4m_a", 0, -7.1, 4, 270], ["decal_linie_lowtech_a_int_decal_4m_a", 0, -11.1, 4, 270],
      ["decal_linie_lowtech_a_int_decal_4m_a", 0, -15.1, 4, 270], ["decal_linie_lowtech_a_int_decal_4m_a", 0, -19.1, 4, 270],
      ["decal_linie_lowtech_a_int_decal_4m_a", 0, -23.1, 4, 270], ["decal_linie_lowtech_a_int_decal_2m_a", 0, -26.1, 2, 270],
      ["decal_linie_lowtech_a_int_decal_1m_a", 0, -27.6, 1, 270]] },
    { "name": "werkstatt-west", "stufe": "mittel", "aus": "energie+werkzeug", "wand": "w", "at": [3.5, -48.25], "glieder": [
      ["prop_werkzeug_tool_drawer_1_a", -5, -0.513, 0], ["prop_werkzeug_workbench_table_1_light_a", -2.6, -0.609, 0],
      ["prop_energie_generator_mining_1_a", 3.9, -1.102, 0], ["prop_transport_prop_dumper_transport_pallet_a", -0.6, -5.6, 12],
      ["prop_bauteile_powr_aegs_s03_pl03", -0.6, -5.6, 12, 0.25], ["prop_werkzeug_workbench_mobile_1_a", -3.9, -6.3, 8],
      ["prop_werkzeug_tool_socket_set_closed_1_a", -3.747, -5.211, 12, 1.215], ["prop_werkzeug_tool_power_1_drill_a", -3.66, -6.031, 48, 1.215],
      ["prop_werkzeug_tool_tester_1_b", -4.14, -6.569, 348, 1.215], ["prop_werkzeug_tool_manual_1_ratchet_a", -3.764, -7.127, 83, 1.215],
      ["prop_werkzeug_tool_manual_1_pliers_a", -4.265, -7.46, 338, 1.215], ["prop_werkzeug_tool_welder_a", 2.4, -3.4, 20],
      ["prop_heben_ladder_step_1_a", 1.7, -6.9, 290], ["prop_licht_light_portable_tripod_1_base_a", -4.6, -3.3, 325],
      ["prop_diagnose_console_diagnostic_2_a", 2.8, -8.4, 131], ["prop_crew_steat_stool_1_a", 3.9, -7.3, 40],
      ["prop_lager_drum_dry_1_a", 5.3, -3.1, 0], ["prop_werkzeug_bag_toolbox_2_a", 0.6, -9, 33]], "spuren": [
      ["decal_parkfeld_roomsm_floor_decal_06x12x0025_a", -0.4, -6, 7.6, 90]] },
    { "name": "tankstelle-ost", "stufe": "mittel", "aus": "sicherheit+treibstoff", "wand": "o", "at": [68.5, -116.5], "glieder": [
      ["prop_schlauch_hose_reel_1_065x045x045_a", 2.8, -2.647, 0], ["prop_treibstoff_tank_gas_3_05x025x025_a", -3.4, -1.542, 0],
      ["prop_sicherheit_extinguisher_cabinet_1_a", -0.55, -0.298, 0], ["prop_treibstoff_cell_fuel_1_a", -5.9, -4.3, 0],
      ["prop_treibstoff_cell_fuel_1_a", -5.54, -4.34, 92], ["prop_treibstoff_cell_fuel_1_a", -5.72, -4.67, 178],
      ["prop_transport_trolley_cargo_4_a", -3.7, -6.7, 248], ["prop_treibstoff_tank_gas_1_005x005x005_a", -4.21, -6.906, 262, 0.2],
      ["prop_treibstoff_tank_gas_1_005x005x005_a", -3.561, -6.644, 239, 0.2], ["prop_sicherheit_tool_fire_extinguisher_1_a", -2.5, -3.35, 0],
      ["prop_sicherheit_cone_2_a", -0.4, -5.4, 25]], "spuren": [
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", -4.8, -3.2, 2.8, 0],
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", -2, -3.2, 2.8, 0]], "leitungen": [
      { "name": "tank-rolle", "node": "prop_schlauch_maintenance_hose_1_a", "von": [-1.6, -2.763, 0.4, 90], "nach": [-0.17, -3.647, 0.6, 180] }] },
    { "name": "werkzeugregal-ost", "stufe": "hoch", "aus": "lager+werkzeug", "wand": "o", "at": [86.6, -83], "glieder": [
      ["prop_regal_storage_rack_1_02x0575x08_a", 3.1, -4.7, 90], ["prop_werkzeug_tool_drawer_1_a", 3.1, -2.7, 90, 0.4],
      ["prop_werkzeug_tool_drawer_1_a", 3.1, -3.55, 90, 0.4], ["prop_werkzeug_bag_toolbox_2_a", 3.1, -4.7, 93, 0.4],
      ["prop_lager_box_plastic_4_005x005x005_a", 3.1, -5.9, 90, 0.4], ["prop_werkzeug_storage_toolbox_a", 3.1, -6.9, 180, 0.4],
      ["prop_werkzeug_tool_socket_set_closed_1_a", 3.1, -2.7, 90, 2.25], ["prop_werkzeug_storage_toolbox_a", 3.1, -3.5, 180, 2.25],
      ["prop_werkzeug_bag_toolbox_1_a", 3.1, -4.3, 84, 2.25], ["prop_lager_box_plastic_4_weapon_closed_005x010x0025_a", 3.1, -5.3, 90, 2.25],
      ["prop_lager_box_plastic_4_ammo_0025x005x0025_a", 3.1, -6.3, 90, 2.25],
      ["prop_fracht_cargo_multipurpose_1_0125x0125x0125_a", 3.1, -2.85, 90, 3.4], ["prop_lager_crate_dry_1_0125x0125x00625_a", 3.1, -4.65, 90, 3.4],
      ["prop_lager_box_plastic_4_005x005x005_a", 3.1, -6.15, 90, 3.4], ["prop_fracht_cargo_multipurpose_1_0125x0125x0125_a", 3.1, -3.45, 90, 5.25],
      ["prop_lager_crate_dry_1_0125x0125x00625_a", 3.1, -5.65, 90, 5.25], ["prop_heben_ladder_mobile_1_b", 0.85, -6, 92],
      ["prop_licht_light_portable_tripod_1_base_a", 2.9, -8.4, 225], ["prop_werkzeug_bag_toolbox_2_a", -4.1, -8.7, 20]], "spuren": [
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", 1.75, -4.7, 2.9, 90]] },
    { "name": "werkzeuglager-ost", "stufe": "hoch", "aus": "lager+werkzeug", "wand": "o", "at": [86.6, -61], "glieder": [
      ["prop_regal_storage_rack_1_02x0575x08_a", 1, -0.95, 0], ["prop_lager_box_plastic_4_weapon_005x010x005_a", -1.1, -0.95, 0, 0.4],
      ["prop_werkzeug_tool_circularsaw_1_a", 0.1, -0.95, 8, 0.4], ["prop_lager_crate_plastic_1_005x01x005_a", 1.3, -0.95, 0, 0.4],
      ["prop_werkzeug_bag_toolbox_2_a", 2.5, -0.95, 357, 0.4], ["prop_werkzeug_bag_toolbox_1_a", 3.3, -0.95, 10, 0.4],
      ["prop_lager_box_plastic_4_005x005x005_a", -0.9, -0.95, 0, 2.25], ["prop_bauteile_qdrv_arcc_s02_pl04", 0.4, -0.95, 0, 2.25],
      ["prop_werkzeug_storage_toolbox_a", 1.5, -0.95, 90, 2.25], ["prop_werkzeug_tool_socket_set_closed_1_a", 2.3, -0.95, 0, 2.25],
      ["prop_lager_box_plastic_4_ammo_0025x005x0025_a", 3.2, -0.95, 0, 2.25], ["prop_bauteile_qdrv_arcc_s01_pl02", -1.1, -0.95, 0, 3.4],
      ["prop_fracht_cargo_multipurpose_1_0125x0125x0125_a", 0.4, -0.95, 0, 3.4], ["prop_bauteile_shld_basl_s02_pl04", 2.4, -0.95, 0, 3.4],
      ["prop_fracht_cargo_multipurpose_1_0125x0125x0125_a", -1, -0.95, 0, 5.25], ["prop_lager_crate_dry_1_0125x0125x00625_a", 2.4, -0.95, 0, 5.25],
      ["prop_sicherheit_tool_fire_extinguisher_1_a", 4.25, -0.05, 0], ["prop_transport_trolley_mobile_1_a", 1.4, -5, 92],
      ["prop_werkzeug_tool_socket_set_1_a", 0.291, -5.261, 107, 0.55], ["prop_werkzeug_bag_toolbox_2_a", 1.514, -4.604, 82, 0.55],
      ["prop_werkzeug_storage_toolbox_a", 2.484, -5.489, 172, 0.55], ["prop_werkzeug_tool_welder_a", 4.4, -4.2, 335],
      ["prop_transport_trolley_creeper_a", -1.6, -7.4, 196], ["prop_werkzeug_bag_toolbox_1_a", 3.1, -7, 20],
      ["prop_fracht_crate_metal_4_0125x0125x0125_a", -3.45, -2.6, 2], ["prop_fracht_crate_metal_4_0125x0125x0125_a", -3.45, -2.6, 359, 1.26],
      ["prop_fracht_cargo_multipurpose_1_0125x0125x0125_a", -3.45, -2.6, 3, 2.52], ["prop_fracht_pallet_shipping_1_025x0125x0025_a", -3.4, -5, 87],
      ["prop_bauteile_shld_basl_s03_pl02", -3.4, -5, 89, 0.25], ["prop_transport_prop_dumper_transport_pallet_a", -2.6, -7.8, 2],
      ["prop_bauteile_qdrv_arcc_s03_pl04", -2.6, -7.8, 359, 0.25]], "spuren": [
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", -0.45, -2.35, 2.9, 0],
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", 2.45, -2.35, 2.9, 0], ["decal_linie_lowtech_a_int_decal_4m_a", -1.3, -3.7, 4, 270],
      ["decal_linie_lowtech_a_int_decal_2m_a", -1.3, -6.7, 2, 270], ["decal_linie_lowtech_a_int_decal_1m_a", -1.3, -8.2, 1, 270],
      ["decal_linie_lowtech_a_int_decal_05m_a", -1.3, -8.95, 0.5, 270], ["decal_linie_lowtech_a_int_decal_05m_a", -1.3, -9.45, 0.5, 270],
      ["decal_linie_lowtech_a_int_decal_2m_a", -2.3, -9.3, 2, 180], ["decal_linie_lowtech_a_int_decal_05m_a", -3.55, -9.3, 0.5, 180]] },
    { "name": "ladeinsel-ost", "stufe": "mittel", "aus": "lager+transport", "wand": "o", "at": [83.3, -72], "glieder": [
      ["prop_transport_prop_dumper_transport_pallet_a", -1.3, -2.8, 8], ["prop_fracht_crate_dry_1_0125x0125x0125_a", -1.87, -2.043, 8.5, 0.25],
      ["prop_fracht_cargo_multipurpose_1_0125x0125x0125_a", -1.87, -2.043, 10.5, 1.504],
      ["prop_fracht_crate_metal_4_0125x0125x0125_a", -0.543, -2.23, 6.5, 0.25], ["prop_fracht_crate_dry_1_0125x0125x0125_c", -2.057, -3.37, 8.5, 0.25],
      ["prop_fracht_cargo_multipurpose_1_0125x0125x0125_a", -2.057, -3.37, 6.5, 1.508],
      ["prop_fracht_crate_dry_1_0125x0125x0125_b", -0.73, -3.557, 9.5, 0.25], ["prop_lager_crate_stack_1_03x025x0125_a", 2.3, -2.1, 357],
      ["prop_fracht_pallet_shipping_1_025x0125x0025_a", 1.4, -5.4, 18], ["prop_fracht_pallet_shipping_1_025x0125x0025_a", 1.4, -5.4, 16.5, 0.25],
      ["prop_fracht_pallet_shipping_1_025x0125x0025_a", 1.4, -5.4, 16.5, 0.5]], "spuren": [
      ["decal_linie_lowtech_a_int_decal_4m_a", -2.5, -0.4, 4, 0], ["decal_linie_lowtech_a_int_decal_4m_a", 1.5, -0.4, 4, 0],
      ["decal_linie_lowtech_a_int_decal_1m_a", 4, -0.4, 1, 0], ["decal_linie_lowtech_a_int_decal_4m_a", -2.5, -6.8, 4, 0],
      ["decal_linie_lowtech_a_int_decal_4m_a", 1.5, -6.8, 4, 0], ["decal_linie_lowtech_a_int_decal_1m_a", 4, -6.8, 1, 0],
      ["decal_linie_lowtech_a_int_decal_4m_a", -4.5, -2.4, 4, 270], ["decal_linie_lowtech_a_int_decal_2m_a", -4.5, -5.4, 2, 270],
      ["decal_linie_lowtech_a_int_decal_05m_a", -4.5, -6.65, 0.5, 270], ["decal_linie_lowtech_a_int_decal_4m_a", 4.5, -2.4, 4, 270],
      ["decal_linie_lowtech_a_int_decal_2m_a", 4.5, -5.4, 2, 270], ["decal_linie_lowtech_a_int_decal_05m_a", 4.5, -6.65, 0.5, 270]] },
    { "name": "transport-ost", "stufe": "hoch", "aus": "transport", "wand": "o", "at": [83.3, -72], "glieder": [
      ["prop_transport_machine_forklift_1_b", -4.6, -8.7, 197], ["prop_transport_trolley_cargo_3_b", 6, -10.1, 118],
      ["prop_bauteile_cool_aegs_s02_pl03", 6.706, -10.476, 120, 0.5], ["prop_lager_crate_plastic_1_005x01x005_a", 5.205, -9.677, 115, 0.5]], "spuren": [
      ["decal_linie_lowtech_a_int_decal_1m_a", -5.548, -11.503, 0.8, 82.57], ["decal_linie_lowtech_a_int_decal_1m_a", -5.367, -10.115, 0.8, 82.57],
      ["decal_linie_lowtech_a_int_decal_1m_a", -5.186, -8.727, 0.8, 82.57], ["decal_linie_lowtech_a_int_decal_1m_a", 4.451, -8.629, 0.8, 111.8],
      ["decal_linie_lowtech_a_int_decal_1m_a", 3.931, -7.329, 0.8, 111.8], ["decal_linie_lowtech_a_int_decal_1m_a", 3.412, -6.029, 0.8, 111.8]] },
    { "name": "pausenecke-galerie", "stufe": "mittel", "aus": "crew", "wand": "s", "at": [49.5, -1.5], "glieder": [
      ["prop_crew_machine_water_cooler_1_a", -1, -0.444, 0], ["prop_crew_waste_trashcan_3_a", 0, -0.485, 0],
      ["prop_crew_storage_locker_keypad_1_a", 3.6, -0.496, 0], ["prop_crew_storage_locker_keypad_1_a", 4.26, -0.496, 0],
      ["prop_crew_storage_locker_keypad_1_a", 4.92, -0.496, 0], ["prop_crew_table_bar_table_2_watertank_b", -0.6, -3.3, 15],
      ["prop_crew_steat_stool_1_a", -1.75, -3, 70], ["prop_crew_steat_stool_1_a", 0.4, -4.1, 320], ["prop_crew_steat_stool_1_a", -0.8, -4.6, 200],
      ["prop_crew_bench_security_1_start_a", 2.6, -3.2, 0], ["prop_crew_bench_security_1_straight_a", 3.61, -3.2, 0],
      ["prop_crew_bench_security_1_end_a", 4.62, -3.2, 0], ["prop_crew_bench_security_1_start_a", 5.55, -4.7, 90],
      ["prop_crew_bench_security_1_end_a", 5.55, -5.71, 90], ["prop_lager_crate_dry_2_0125x0125x0125_a", 3.7, -5.7, 12],
      ["prop_crew_seat_improvised_box_005x010x005_a", 2.4, -5.6, 80], ["prop_crew_seat_improvised_box_005x010x005_a", 3.8, -7, 10],
      ["prop_luft_heater_freestanding_1_b", -2.6, -5.6, 35], ["prop_crew_waste_bin_1_a", 6, -7.6, 340]] },
    { "name": "automat-galerie", "stufe": "hoch", "aus": "crew+reinigung", "wand": "s", "at": [49.5, -1.5], "glieder": [
      ["prop_crew_machine_vending_01x01x02_a", -2.4, -0.778, 0]], "spuren": [
      ["decal_linie_lowtech_a_int_decal_4m_a", -3.5, -2.4, 4, 90], ["decal_linie_lowtech_a_int_decal_4m_a", -3.5, -6.4, 4, 90],
      ["decal_linie_lowtech_a_int_decal_05m_a", -3.5, -8.65, 0.5, 90], ["decal_linie_lowtech_a_int_decal_05m_a", -3.5, -9.15, 0.5, 90]] },
    { "name": "eingang-nw", "stufe": "mittel", "aus": "crew+sicherheit", "wand": "w", "at": [8.55, -131.5], "freihalten": [[-2, -6.45, 2, 0.55]], "glieder": [
      ["prop_sicherheit_fire_hose_1_a", 2.9, -0.231, 0], ["prop_sicherheit_medical_kit_1_a", 2.8, -0.231, 356, 0.623],
      ["prop_sicherheit_tool_fire_extinguisher_1_mount_a", 3.85, -0.17, 0], ["prop_diagnose_console_diagnostic_1_a", 4.2, -2.45, 300],
      ["prop_licht_light_work_light_2_a", -2.4, -1.75, 20], ["prop_licht_light_work_light_2_a", 2.4, -1.75, 345]], "spuren": [
      ["decal_schraffur_caution_worn_yellow_02", -1, -0.45, 2, 0], ["decal_schraffur_caution_worn_yellow_02", 1, -0.45, 2, 0],
      ["decal_linie_lowtech_a_int_decal_4m_a", -1.6, -3.55, 4, 90], ["decal_linie_lowtech_a_int_decal_05m_a", -1.6, -5.8, 0.5, 90],
      ["decal_linie_lowtech_a_int_decal_05m_a", -1.6, -6.3, 0.5, 90], ["decal_linie_lowtech_a_int_decal_4m_a", 1.6, -3.55, 4, 90],
      ["decal_linie_lowtech_a_int_decal_05m_a", 1.6, -5.8, 0.5, 90], ["decal_linie_lowtech_a_int_decal_05m_a", 1.6, -6.3, 0.5, 90],
      ["decal_pfeil_decal_arrow_0075x0075x001_a", 0, -3.05, 0.86, 270], ["decal_pfeil_decal_arrow_0075x0075x001_a", 0, -5.05, 0.86, 270]] },
    { "name": "eingang-no", "stufe": "mittel", "aus": "crew+sicherheit", "wand": "o", "at": [63.45, -131.5], "freihalten": [[-2, -6.45, 2, 0.55]], "glieder": [
      ["prop_sicherheit_fire_hose_1_b", 2.9, -0.231, 0], ["prop_sicherheit_medical_kit_1_a", 3, -0.231, 3, 0.623],
      ["prop_sicherheit_extinguisher_cabinet_1_a", 3.9, -0.148, 0], ["prop_diagnose_console_diagnostic_1_a", 3.1, -3.65, 120],
      ["prop_licht_light_work_light_2_a", 2.4, -1.75, 340], ["prop_licht_light_work_light_2_a", -2.4, -1.75, 15]], "spuren": [
      ["decal_schraffur_caution_worn_yellow_02", -1, -0.45, 2, 0], ["decal_schraffur_caution_worn_yellow_02", 1, -0.45, 2, 0],
      ["decal_linie_lowtech_a_int_decal_4m_a", -1.6, -3.55, 4, 90], ["decal_linie_lowtech_a_int_decal_05m_a", -1.6, -5.8, 0.5, 90],
      ["decal_linie_lowtech_a_int_decal_05m_a", -1.6, -6.3, 0.5, 90], ["decal_linie_lowtech_a_int_decal_4m_a", 1.6, -3.55, 4, 90],
      ["decal_linie_lowtech_a_int_decal_05m_a", 1.6, -5.8, 0.5, 90], ["decal_linie_lowtech_a_int_decal_05m_a", 1.6, -6.3, 0.5, 90],
      ["decal_pfeil_decal_arrow_0075x0075x001_a", 0, -3.05, 0.86, 270], ["decal_pfeil_decal_arrow_0075x0075x001_a", 0, -5.05, 0.86, 270]] },
    { "name": "eingang-sw", "stufe": "mittel", "aus": "crew+sicherheit", "wand": "w", "at": [8.55, -4.5], "freihalten": [[-2, -6.45, 2, 0.55]], "glieder": [
      ["prop_sicherheit_fire_hose_1_a", 2.95, -1.6, 90], ["prop_sicherheit_medical_kit_1_a", 2.95, -1.7, 95, 0.623],
      ["prop_sicherheit_tool_fire_extinguisher_1_mount_a", 3, -2.4, 90], ["prop_diagnose_console_diagnostic_1_a", -4.4, -2.65, 240],
      ["prop_licht_light_work_light_2_a", -2.4, -1.75, 10], ["prop_licht_light_work_light_2_a", 2.4, -1.75, 335]], "spuren": [
      ["decal_schraffur_caution_worn_yellow_02", -1, -0.45, 2, 0], ["decal_schraffur_caution_worn_yellow_02", 1, -0.45, 2, 0],
      ["decal_linie_lowtech_a_int_decal_4m_a", -1.6, -3.55, 4, 90], ["decal_linie_lowtech_a_int_decal_05m_a", -1.6, -5.8, 0.5, 90],
      ["decal_linie_lowtech_a_int_decal_05m_a", -1.6, -6.3, 0.5, 90], ["decal_linie_lowtech_a_int_decal_4m_a", 1.6, -3.55, 4, 90],
      ["decal_linie_lowtech_a_int_decal_05m_a", 1.6, -5.8, 0.5, 90], ["decal_linie_lowtech_a_int_decal_05m_a", 1.6, -6.3, 0.5, 90],
      ["decal_pfeil_decal_arrow_0075x0075x001_a", 0, -3.05, 0.86, 270], ["decal_pfeil_decal_arrow_0075x0075x001_a", 0, -5.05, 0.86, 270]] },
    { "name": "eingang-so", "stufe": "mittel", "aus": "crew+sicherheit", "wand": "o", "at": [63.45, -4.5], "freihalten": [[-2, -6.45, 2, 0.55]], "glieder": [
      ["prop_sicherheit_fire_hose_1_b", 2.9, -0.231, 0], ["prop_sicherheit_medical_kit_1_a", 2.8, -0.231, 357, 0.623],
      ["prop_sicherheit_extinguisher_cabinet_1_a", 3.9, -0.148, 0], ["prop_diagnose_console_diagnostic_1_a", 4.4, -2.65, 120],
      ["prop_licht_light_work_light_2_a", -2.4, -1.75, 25], ["prop_licht_light_work_light_2_a", 2.4, -1.75, 350]], "spuren": [
      ["decal_schraffur_caution_worn_yellow_02", -1, -0.45, 2, 0], ["decal_schraffur_caution_worn_yellow_02", 1, -0.45, 2, 0],
      ["decal_linie_lowtech_a_int_decal_4m_a", -1.6, -3.55, 4, 90], ["decal_linie_lowtech_a_int_decal_05m_a", -1.6, -5.8, 0.5, 90],
      ["decal_linie_lowtech_a_int_decal_05m_a", -1.6, -6.3, 0.5, 90], ["decal_linie_lowtech_a_int_decal_4m_a", 1.6, -3.55, 4, 90],
      ["decal_linie_lowtech_a_int_decal_05m_a", 1.6, -5.8, 0.5, 90], ["decal_linie_lowtech_a_int_decal_05m_a", 1.6, -6.3, 0.5, 90],
      ["decal_pfeil_decal_arrow_0075x0075x001_a", 0, -3.05, 0.86, 270], ["decal_pfeil_decal_arrow_0075x0075x001_a", 0, -5.05, 0.86, 270]] },
    { "name": "eingang-galerie", "stufe": "mittel", "aus": "crew+sicherheit", "wand": "s", "at": [36.25, -1.5], "freihalten": [[-4.75, -17, 4.75, 0.5]], "glieder": [
      ["prop_licht_light_work_light_2_a", -5.3, -0.9, 30], ["prop_licht_light_work_light_2_a", 5.3, -0.9, 330],
      ["prop_sicherheit_barrier_caution_005x005x0125_a", -5.4, -2.7, 0], ["prop_sicherheit_barrier_caution_005x005x0125_a", 5.4, -2.7, 0],
      ["prop_sicherheit_canister_medical_1_stand_b", -8, -0.513, 0], ["prop_sicherheit_medical_canister_1_a", -9.2, -0.345, 0],
      ["prop_sicherheit_fire_hose_1_a", -6.85, -0.382, 0], ["prop_sicherheit_medical_kit_1_a", -6.8, -0.382, 2, 0.623],
      ["prop_sicherheit_tool_fire_extinguisher_1_mount_a", -6, -0.32, 0], ["prop_crew_util_ugf_lob_seat_bench_b_right_a", 6.85, -0.59, 0],
      ["prop_crew_util_ugf_lob_seat_bench_b_mid_a", 7.92, -0.587, 0], ["prop_crew_util_ugf_lob_seat_bench_b_left_a", 8.99, -0.59, 0]], "spuren": [
      ["decal_schraffur_caution_worn_yellow_02", -3, -0.75, 2, 0], ["decal_schraffur_caution_worn_yellow_02", -1, -0.75, 2, 0],
      ["decal_schraffur_caution_worn_yellow_02", 1, -0.75, 2, 0], ["decal_schraffur_caution_worn_yellow_02", 3, -0.75, 2, 0],
      ["decal_linie_lowtech_a_int_decal_4m_a", -3.1, -4.1, 4, 90], ["decal_linie_lowtech_a_int_decal_4m_a", -3.1, -8.1, 4, 90],
      ["decal_linie_lowtech_a_int_decal_4m_a", -3.1, -12.1, 4, 90], ["decal_linie_lowtech_a_int_decal_2m_a", -3.1, -15.1, 2, 90],
      ["decal_linie_lowtech_a_int_decal_05m_a", -3.1, -16.35, 0.5, 90], ["decal_linie_lowtech_a_int_decal_05m_a", -3.1, -16.85, 0.5, 90],
      ["decal_linie_lowtech_a_int_decal_4m_a", 3.1, -4.1, 4, 90], ["decal_linie_lowtech_a_int_decal_4m_a", 3.1, -8.1, 4, 90],
      ["decal_linie_lowtech_a_int_decal_4m_a", 3.1, -12.1, 4, 90], ["decal_linie_lowtech_a_int_decal_2m_a", 3.1, -15.1, 2, 90],
      ["decal_linie_lowtech_a_int_decal_05m_a", 3.1, -16.35, 0.5, 90], ["decal_linie_lowtech_a_int_decal_05m_a", 3.1, -16.85, 0.5, 90],
      ["decal_linie_lowtech_a_int_decal_1m_a", 0, -3, 1, 90], ["decal_linie_lowtech_a_int_decal_1m_a", 0, -5, 1, 90],
      ["decal_linie_lowtech_a_int_decal_1m_a", 0, -7, 1, 90], ["decal_linie_lowtech_a_int_decal_1m_a", 0, -9, 1, 90],
      ["decal_linie_lowtech_a_int_decal_1m_a", 0, -11, 1, 90], ["decal_linie_lowtech_a_int_decal_1m_a", 0, -13, 1, 90],
      ["decal_linie_lowtech_a_int_decal_1m_a", 0, -15, 1, 90], ["decal_pfeil_decal_arrow_025x015x001_a", -1.55, -5.5, 2, 270],
      ["decal_pfeil_decal_arrow_025x015x001_a", 1.55, -5.5, 2, 90], ["decal_pfeil_decal_arrow_025x015x001_a", -1.55, -10.5, 2, 270],
      ["decal_pfeil_decal_arrow_025x015x001_a", 1.55, -10.5, 2, 90], ["decal_pfeil_decal_arrow_025x015x001_a", -1.55, -15, 2, 270],
      ["decal_pfeil_decal_arrow_025x015x001_a", 1.55, -15, 2, 90]] },
    { "name": "verteilung-ost", "stufe": "hoch", "aus": "kabel+werkzeug", "wand": "o", "at": [68.5, -94.2], "glieder": [
      ["prop_lager_cell_power_1_rack_a", -2.5, -1.264, 0], ["prop_wand_relay_electrical_1_a", 0.75, -0.637, 0],
      ["prop_wand_fuse_mounted_1_c", 2.6, -0.454, 0], ["prop_kabel_cable_terminal_1_floor_b", 4.1, -0.479, 0],
      ["prop_energie_generator_mobile_1_d", -1.6, -5.2, 22], ["prop_kabel_cable_reel_2_a", 3.9, -6.3, 35], ["prop_kabel_cable_reel_1_a", 4.6, -5, 350],
      ["prop_transport_trolley_cargo_4_a", -3.6, -6.6, 300], ["prop_kabel_roomsm_addon_cable_junctionbox_c", -4.12, -6.3, 304, 0.2],
      ["prop_kabel_roomsm_addon_cable_junctionbox_b", -3.427, -6.7, 292, 0.2], ["prop_werkzeug_bag_toolbox_2_a", -2.864, -7.025, 306, 0.2],
      ["prop_heben_ladder_step_1_b", 2.6, -1.3, 8], ["prop_licht_light_portable_tripod_1_base_a", -4.9, -3.5, 320],
      ["prop_werkzeug_bag_toolbox_1_a", 1, -1.9, 25], ["prop_sicherheit_cone_1_a", -3.4, -8.6, 15], ["prop_sicherheit_cone_1_a", 0.6, -8.4, 340],
      ["prop_sicherheit_cone_1_a", 4, -7.7, 30]], "spuren": [
      ["decal_schraffur_decal_line_caution_yellow_04x0025x001_a", 1.6, -1.55, 3.6, 0]], "leitungen": [
      { "name": "generator-relais", "node": "prop_kabel_maintenance_cable_1_a", "von": [-0.282, -5.14, 0.5, 292], "nach": [0.35, -0.878, 0.25, 90] },
      { "name": "terminal-trommel", "node": "prop_kabel_maintenance_cable_1_a", "von": [4.1, -0.708, 0.3, 90], "nach": [4.575, -4.856, 0.2, 260] }] },
    { "name": "leitstand-ost", "stufe": "mittel", "aus": "diagnose+kabel", "wand": "o", "at": [68.5, -36.3], "glieder": [
      ["prop_regal_server_rack_1_c", -5, -0.868, 0], ["prop_kabel_cable_terminal_1_floor_a", -3.6, -0.635, 0],
      ["prop_werkzeug_workbench_table_1_a", 2.9, -1.059, 0], ["prop_diagnose_computer_monitor_1_a", 1.5, -1.159, 352, 1],
      ["prop_diagnose_computer_monitor_1_a", 2.2, -1.209, 6, 1], ["prop_diagnose_computer_1_b", 3.3, -1.159, 348, 1],
      ["prop_diagnose_panel_engineering_1_a", 4.3, -1.259, 10, 1], ["prop_crew_seat_desk_1_b", 2, -2.4, 200],
      ["prop_diagnose_console_diagnostic_2_a", -1.6, -3.2, 8], ["prop_diagnose_console_diagnostic_1_a", -0.2, -3.5, 354],
      ["prop_diagnose_console_diagnostic_1_a", 1.45, -4.2, 338], ["prop_crew_console_desk_1_chair", -1.5, -4.9, 175],
      ["prop_crew_console_desk_1_chair", 0.4, -5.3, 195], ["prop_lager_crate_dry_2_0125x0125x0125_a", -4.2, -4.6, 14],
      ["prop_diagnose_computer_1_a", -4.2, -4.6, 354, 1.25], ["prop_kabel_cable_reel_7_a", -5.6, -2.6, 30],
      ["prop_diagnose_computer_1_b", 4.6, -3.6, 60]], "spuren": [
      ["decal_linie_lowtech_a_int_decal_4m_a", -4.6, -7, 4, 0], ["decal_linie_lowtech_a_int_decal_4m_a", -0.6, -7, 4, 0],
      ["decal_linie_lowtech_a_int_decal_4m_a", 3.4, -7, 4, 0], ["decal_linie_lowtech_a_int_decal_4m_a", -6.6, -2.3, 4, 90],
      ["decal_linie_lowtech_a_int_decal_2m_a", -6.6, -5.3, 2, 90], ["decal_linie_lowtech_a_int_decal_05m_a", -6.6, -6.55, 0.5, 90],
      ["decal_linie_lowtech_a_int_decal_05m_a", -6.6, -7.05, 0.5, 90], ["decal_linie_lowtech_a_int_decal_4m_a", 5.4, -2.3, 4, 90],
      ["decal_linie_lowtech_a_int_decal_2m_a", 5.4, -5.3, 2, 90], ["decal_linie_lowtech_a_int_decal_05m_a", 5.4, -6.55, 0.5, 90],
      ["decal_linie_lowtech_a_int_decal_05m_a", 5.4, -7.05, 0.5, 90]] }
  ]
} /* /work-deko */;
// Deko der Hallen fester Größe (HALL_FEST), je Halle eigene Zonen im Raum
// ihres Modells, aus demselben Satz (deko.glb) und im selben Format. Dazu
// boden: Höhe des Bodens der Zone über dem Hallenboden (die Plattform eines
// Frachtaufzugs, eine abgesenkte Gasse); ohne sie 0. Diese Hallen wachsen
// nicht und tragen keine Werkstatt: Der Viewer misst für sie keinen
// Grundriss, ob ein Stück frei steht, prüft das Tor am ausgelieferten Modell.
const WORK_DEKO_FEST = /* work-deko-fest */ {
  "util-lrgtop": {
    "zonen": [
      { "name": "fracht-west", "stufe": "mittel", "aus": "lager+transport", "wand": "w", "at": [-152, 54], "glieder": [
        ["prop_fracht_hurston_freight_container_a", -8.6, -2.75, 0], ["prop_fracht_hurston_freight_container_a", -8.1, -2.85, 2, 2.76],
        ["prop_fracht_hurston_freight_container_a", 1, -3, 357], ["prop_fracht_shipping_container_1_025x05x025_a", 8.6, -4, 0],
        ["prop_fracht_shipping_container_1_025x05x025_a", 11.6, -4.2, 2], ["prop_fracht_shipping_container_1_025x05x025_a", 10.1, -3.9, 90, 2.51],
        ["prop_lager_crate_stack_1_03x025x0125_a", -11.2, -6.9, 90], ["prop_lager_crate_stack_1_03x025x0125_a", -7.4, -7.9, 4],
        ["prop_fracht_crate_metal_4_0125x0125x0125_a", -7.143, -8.519, 26, 1.29], ["prop_transport_prop_dumper_transport_pallet_a", -2.2, -8.9, 11],
        ["prop_fracht_crate_metal_4_0125x0125x0125_a", -2.974, -9.422, 11, 0.25], ["prop_fracht_crate_metal_4_0125x0125x0125_a", -1.678, -9.674, 13, 0.25],
        ["prop_lager_crate_dry_2_0125x0125x0125_a", -2.722, -8.126, 10, 0.25], ["prop_fracht_cargo_multipurpose_1_0125x0125x0125_a", -1.426, -8.378, 12, 0.25],
        ["prop_fracht_crate_metal_4_0125x0125x0125_a", -2.976, -9.381, 14, 1.51], ["prop_fracht_crate_metal_4_0125x0125x0125_a", -1.664, -9.656, 9, 1.51],
        ["prop_fracht_pallet_shipping_1_025x0125x0025_a", 2.6, -7.7, 84], ["prop_fracht_cargo_multipurpose_1_0125x0125x0125_a", 2.532, -7.054, 84, 0.25],
        ["prop_fracht_crate_metal_4_0125x0125x0125_a", 2.668, -8.346, 87, 0.25], ["prop_fracht_cargo_multipurpose_1_0125x0125x0125_a", 2.535, -7.083, 82, 1.51],
        ["prop_fracht_pallet_shipping_1_025x0125x0025_a", 5.6, -9.4, 71], ["prop_fracht_crate_dry_1_0125x0125x0125_b", 5.385, -8.776, 72, 0.25],
        ["prop_lager_crate_dry_1_0125x0125x00625_a", 5.834, -10.081, 69, 0.25], ["prop_transport_prop_dumper_transport_pallet_a", 9.6, -9.1, 353],
        ["prop_fracht_crate_metal_4_0125x0125x0125_a", 9.025, -9.836, 354, 0.25], ["prop_fracht_crate_metal_4_0125x0125x0125_a", 10.336, -9.675, 351, 0.25],
        ["prop_fracht_crate_metal_4_0125x0125x0125_a", 8.864, -8.525, 353, 0.25], ["prop_fracht_crate_metal_4_0125x0125x0125_a", 10.175, -8.364, 355, 0.25],
        ["prop_fracht_crate_metal_4_0125x0125x0125_a", 9.693, -9.038, 24, 1.51], ["prop_licht_light_work_light_2_a", 12.9, -7.9, 200],
        ["prop_transport_machine_forklift_1_a", 0.8, -15.4, 14], ["prop_fracht_pallet_shipping_1_025x0125x0025_a", 0.522, -16.516, 14, 0.54],
        ["prop_fracht_crate_metal_4_0125x0125x0125_a", -0.119, -16.356, 14, 0.79], ["prop_fracht_crate_dry_1_0125x0125x0125_c", 1.162, -16.676, 16, 0.79],
        ["prop_fracht_pallet_shipping_1_025x0125x0025_a", -4.4, -12.6, 336], ["prop_fracht_crate_metal_4_0125x0125x0125_a", -5.003, -12.868, 336, 0.25],
        ["prop_fracht_crate_metal_4_0125x0125x0125_a", -3.797, -12.332, 338, 0.25], ["prop_transport_trolley_cargo_4_a", -10.4, -16.6, 28],
        ["prop_lager_box_plastic_4_005x005x005_a", -12.2, -14.2, 40], ["prop_lager_box_plastic_4_005x005x005_a", -12.6, -12.6, 75],
        ["prop_lager_crate_dry_1_0125x0125x00625_a", -12.3, -10.6, 8], ["prop_transport_trolley_mobile_1_a", 8.8, -15.6, 338],
        ["prop_fracht_crate_metal_4_0125x0125x0125_a", 9.1, -16.342, 341, 0.58], ["prop_fracht_crate_metal_4_0125x0125x0125_a", 8.631, -15.075, 336, 0.58],
        ["prop_sicherheit_cone_2_a", -12.8, -21.2, 0], ["prop_sicherheit_cone_2_a", 12.8, -21.2, 30],
        ["prop_sicherheit_cone_2_a", -5.6, -21.2, 10], ["prop_sicherheit_cone_2_a", 6.4, -21.3, 50]
      ] },
      { "name": "treibstoff-ost", "stufe": "mittel", "aus": "lager+treibstoff", "wand": "o", "at": [8, 165.5], "glieder": [
        ["prop_treibstoff_tank_gas_3_05x025x025_a", -10.6, -2.75, 0], ["prop_treibstoff_tank_gas_3_05x025x025_a", -5.2, -2.85, 1],
        ["prop_treibstoff_tank_gas_3_05x025x025_a", -7.9, -2.8, 0, 2.48], ["prop_treibstoff_cell_fuel_1_a", -1.9, -1.7, 0],
        ["prop_treibstoff_cell_fuel_1_a", -1.5, -2, 30], ["prop_treibstoff_cell_fuel_1_a", -1.9, -2.4, 60],
        ["prop_treibstoff_cell_fuel_1_a", -1.2, -1.6, 10], ["prop_treibstoff_cell_fuel_1_a", -1.1, -2.5, 45],
        ["prop_sicherheit_tool_fire_extinguisher_1_a", -2, -4.4, 20], ["prop_sicherheit_tool_fire_extinguisher_1_a", -12.9, -4.6, 200]
      ] },
      { "name": "munition-ost", "stufe": "mittel", "aus": "lager+munition", "wand": "o", "at": [8, 165.5], "glieder": [
        ["prop_munition_rack_torpedo_1_a", 3.2, -3.6, 0], ["prop_munition_uee_lawless_prop_missilestack_large", 6.4, -3.4, 3],
        ["prop_munition_uee_lawless_prop_missilestack_large", 8.6, -3.5, 358], ["prop_munition_uee_lawless_prop_missilestack_medium", 10.4, -2.6, 6],
        ["prop_lager_cell_power_1_rack_a", 12.3, -8.4, 90], ["prop_munition_crate_torpedo_1_07x0075x0075_a", -8, -7.2, 6],
        ["prop_munition_crate_torpedo_1_07x0075x0075_a", -7.9, -8.3, 4], ["prop_munition_crate_torpedo_1_07x0075x0075_a", -8, -7.75, 9, 0.77],
        ["prop_munition_crate_torpedo_1_05x0075x0075_a", -6.4, -10.4, 348], ["prop_munition_ammo_box_1_pallet_250x125x025_a", 1.6, -8.4, 10],
        ["prop_munition_ammo_box_1_pallet_250x125x025_a", 1.6, -8.4, 7, 0.25], ["prop_munition_ammo_box_1_pallet_250x125x025_a", 1.6, -8.4, 12, 0.5],
        ["prop_munition_ammo_box_1_ballistic_open_1x05x025_a", 1.3, -8.3, 24, 0.75], ["prop_munition_ammo_box_1_ballistic_1x05x025_a", 2.1, -8.6, 352, 0.75],
        ["prop_munition_uee_lawless_prop_ammocrate_01", 5.3, -8.2, 352], ["prop_munition_uee_lawless_prop_ammocrate_01", 7.1, -8.9, 12],
        ["prop_fahrzeug_grin_ptv", -2.6, -15.8, 325], ["prop_transport_trolley_mobile_1_a", 9.2, -15.4, 30],
        ["prop_munition_crate_torpedo_1_03x0075x0075_a", 9.1, -15.573, 120, 0.58], ["prop_munition_crate_torpedo_1_03x0075x0075_open_a", 4.6, -13.4, 78],
        ["prop_munition_crate_torpedo_1_03x0075x0075_a", 5.9, -13, 70], ["prop_sicherheit_cone_2_a", -12.8, -21.2, 0],
        ["prop_sicherheit_cone_2_a", 12.8, -21.2, 30], ["prop_sicherheit_cone_2_a", -8.2, -21.2, 10],
        ["prop_sicherheit_cone_2_a", 8.6, -21.3, 50], ["prop_sicherheit_cone_1_a", -11.6, -11.6, 0]
      ] },
      { "name": "betankung-west", "stufe": "hoch", "aus": "schlauch", "wand": "w", "at": [-126, 92], "glieder": [
        ["prop_schlauch_hose_reel_1_065x045x045_a", -4.2, -2.7, 0], ["prop_schlauch_maintenance_hose_1_a", 4.6, -6.36, 99.3],
        ["prop_energie_generator_mobile_1_d", 3.4, -1.3, 0], ["prop_kabel_cable_reel_2_a", 6.6, -1.2, 20],
        ["prop_kabel_cable_terminal_1_floor_a", 7.6, -0.5, 0], ["prop_fracht_pallet_shipping_1_025x0125x0025_a", 0.4, -3.6, 90],
        ["prop_treibstoff_tank_gas_1_005x005x005_a", 0.1, -2.75, 90, 0.25], ["prop_treibstoff_tank_gas_1_005x005x005_a", 0.7, -3.45, 110, 0.25],
        ["prop_treibstoff_tank_gas_1_005x005x005_a", 0.7, -2.75, 130, 0.25], ["prop_treibstoff_cell_fuel_1_a", 0.1, -4.1, 90, 0.25],
        ["prop_treibstoff_cell_fuel_1_a", 0.15, -4.45, 120, 0.25], ["prop_treibstoff_cell_fuel_1_a", 0.6, -4.25, 150, 0.25],
        ["prop_licht_light_portable_tripod_1_base_a", -7, -6.6, 150], ["prop_sicherheit_cone_2_a", -6, -8.4, 0],
        ["prop_sicherheit_cone_2_a", -0.8, -8.5, 30], ["prop_sicherheit_cone_2_a", 4.4, -8.4, 70]
      ] },
      { "name": "wartung-ost", "stufe": "hoch", "aus": "energie+werkzeug", "wand": "o", "at": [-16, 70], "glieder": [
        ["prop_maschine_construction_scaffold_base_04x02x02_a", -3.4, -1.4, 0], ["prop_maschine_construction_scaffold_mid_04x02x02_a", -3.4, -1.4, 0, 2.01],
        ["prop_maschine_construction_scaffold_top_04x02x01_a", -3.4, -1.4, 0, 4.01], ["prop_maschine_lift_scissor_1_a", 3, -4.3, 24],
        ["prop_transport_prop_dumper_transport_pallet_a", -2.6, -5.6, 12], ["prop_bauteile_powr_aegs_s03_pl03", -2.6, -5.6, 17, 0.25],
        ["prop_werkzeug_workbench_mobile_1_a", 2.6, -1, 90], ["prop_werkzeug_tool_socket_set_closed_1_a", 1.7, -1, 110, 0.99],
        ["prop_werkzeug_tool_power_1_drill_a", 2.7, -1.1, 150, 0.99], ["prop_werkzeug_bag_toolbox_1_a", 3.15, -0.95, 170, 0.99],
        ["prop_werkzeug_tool_drawer_1_a", 5.4, -0.5, 0], ["prop_werkzeug_tool_welder_a", -0.4, -2.8, 40],
        ["prop_heben_ladder_step_1_a", -5.3, -3.8, 200], ["prop_crew_steat_stool_1_a", -0.6, -4.4, 0],
        ["prop_transport_trolley_creeper_a", 0.4, -7.2, 70], ["prop_werkzeug_bag_toolbox_2_a", -5, -7.8, 30],
        ["prop_sicherheit_cone_2_a", -5, -10.4, 0], ["prop_sicherheit_cone_2_a", 0.4, -10.5, 30],
        ["prop_sicherheit_cone_2_a", 5.4, -10.4, 70]
      ] }
    ]
  }
} /* /work-deko-fest */;
// Plan der Deko für die Halle `id`: der Block, der ihre Koordinaten trägt
export const dekoPlan = (id) => (WORK_DEKO.halle === id ? WORK_DEKO : WORK_DEKO_FEST[id]?.zonen?.length ? WORK_DEKO_FEST[id] : null);
// Drehung des Platzes je Wand (Grad um y): z des Platzes zeigt zur Wand
const DEKO_WAND = { w: -90, o: 90, n: 180, s: 0 };
// Lage der Glieder einer Zone im Modellraum bei Maßstab 1, so wie buildDeko
// sie stellt: at die Mitte der Grundfläche, a die Drehung um y, y die
// Unterkante und top die Oberkante über dem Hallenboden, hx und hz die
// halben Maße, ex und ez die halben Kanten der achsparallelen Hülle; auf:
// steht auf einem anderen Stück statt am Boden der Zone. groesse(Knoten)
// nennt die Maße des Knotens im Satz ({ x, y, z }) oder nichts, wenn der
// Satz ihn nicht trägt (ohne zählt sie). Herausgegeben, damit das Tor einer
// Halle fester Größe mit derselben Rechnung prüft, ob jedes Stück frei
// steht (verify:hangar-hallen [5]).
export function dekoGlieder(zn, groesse) {
  const R = Math.PI / 180, th = DEKO_WAND[zn.wand] * R, c = Math.cos(th), s = Math.sin(th), [ax, az] = zn.at, bo = zn.boden ?? 0, glieder = [];
  let ohne = 0;
  for (const [node, x, z, r = 0, y = 0] of zn.glieder ?? []) {
    const g = groesse(node);
    if (!g) { ohne++; continue; }
    const a = th + r * R, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a));
    glieder.push({ node, at: [ax + x * c + z * s, az - x * s + z * c], a, y: y + bo, auf: y > 0.05, ex: (ca * g.x + sa * g.z) / 2, ez: (sa * g.x + ca * g.z) / 2, hx: g.x / 2, hz: g.z / 2, top: y + bo + g.y, lokal: [x, z] });
  }
  return { glieder, ohne };
}

// Grundriss des Schiffs von unten für den Wartungsplatz: je Zelle
// (DIENST_CELL) die tiefste Höhe des Rumpfs darüber, Infinity, wo nichts
// ist. Im Raum des Schiffs (Mitte, Boden 0) über ±hw × ±hl und DIENST_OVER
// darüber hinaus (der Kasten ohne Ausreißer schneidet Flügelspitzen ab:
// Beim Gladius reichen sie gut 0,5 m weiter); kleine Dreiecke
// zählen mit ihrer tiefsten Ecke, große über Kanten und Zellmitten mit der
// Höhe ihrer Ebene. Mit pause in Häppchen (slicer).
async function shipUnder(root, hw, hl, pause = noPause) {
  const C = DIENST_CELL, M = DIENST_OVER, x0 = -hw - M, z0 = -hl - M;
  const nx = Math.ceil((2 * (hw + M)) / C), nz = Math.ceil((2 * (hl + M)) / C);
  const low = new Float32Array(nx * nz).fill(Infinity);
  const cell = (i, j, y) => { if (i >= 0 && j >= 0 && i < nx && j < nz && y < low[j * nx + i]) low[j * nx + i] = y; };
  const put = (x, z, y) => cell(Math.floor((x - x0) / C), Math.floor((z - z0) / C), y);
  root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse((n) => { if (n.isMesh && n.visible && n.geometry.attributes.position) meshes.push(n); });
  for (const mesh of meshes) {
    await pause();
    const g = mesh.geometry, P = g.attributes.position, m = mesh.matrixWorld.elements, n = P.count;
    const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
    const raw = !P.isInterleavedBufferAttribute && !P.normalized && P.itemSize === 3 ? P.array : null;
    for (let i = 0; i < n; i++) {
      const x = raw ? raw[i * 3] : P.getX(i), y = raw ? raw[i * 3 + 1] : P.getY(i), z = raw ? raw[i * 3 + 2] : P.getZ(i);
      X[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
      Y[i] = m[1] * x + m[5] * y + m[9] * z + m[13];
      Z[i] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
    const I = g.index?.array, T = I ? I.length : n;
    const edge = (a, b) => {
      const k = Math.ceil(Math.hypot(X[b] - X[a], Z[b] - Z[a]) / (C * 0.5)) || 1;
      for (let s = 0; s <= k; s++) put(X[a] + ((X[b] - X[a]) * s) / k, Z[a] + ((Z[b] - Z[a]) * s) / k, Y[a] + ((Y[b] - Y[a]) * s) / k);
    };
    for (let t = 0; t + 2 < T; t += 3) {
      if (!(t % 49152)) await pause();
      const a = I ? I[t] : t, b = I ? I[t + 1] : t + 1, c = I ? I[t + 2] : t + 2;
      const i0 = Math.floor((Math.min(X[a], X[b], X[c]) - x0) / C), i1 = Math.floor((Math.max(X[a], X[b], X[c]) - x0) / C);
      const j0 = Math.floor((Math.min(Z[a], Z[b], Z[c]) - z0) / C), j1 = Math.floor((Math.max(Z[a], Z[b], Z[c]) - z0) / C);
      if (i1 - i0 <= 1 && j1 - j0 <= 1) {
        const y = Math.min(Y[a], Y[b], Y[c]);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cell(i, j, y);
        continue;
      }
      edge(a, b); edge(b, c); edge(c, a);
      const d = (X[b] - X[a]) * (Z[c] - Z[a]) - (X[c] - X[a]) * (Z[b] - Z[a]);
      if (Math.abs(d) < 1e-6) continue;
      for (let j = Math.max(0, j0); j <= Math.min(nz - 1, j1); j++) {
        const pz = z0 + (j + 0.5) * C;
        for (let i = Math.max(0, i0); i <= Math.min(nx - 1, i1); i++) {
          const px = x0 + (i + 0.5) * C;
          const wa = ((X[b] - px) * (Z[c] - pz) - (X[c] - px) * (Z[b] - pz)) / d;
          const wb = ((X[c] - px) * (Z[a] - pz) - (X[a] - px) * (Z[c] - pz)) / d;
          if (wa >= 0 && wb >= 0 && wa + wb <= 1) cell(i, j, wa * Y[a] + wb * Y[b] + (1 - wa - wb) * Y[c]);
        }
      }
    }
  }
  return { x0, z0, nx, nz, C, low };
}

// Leitung längs fein schneiden: Ebenen z = konstant im Abstand h teilen
// jedes Dreieck, das über eine reicht, an seinen Kanten (Nachbarn teilen
// dieselben Schnittpunkte, also ohne Risse). Der Schlauch hat im Mittelteil
// Ringe bis über 1 m auseinander; gebogen wurde zwischen zwei Ringen ein
// flaches, verdrehtes Band daraus (22.10.2026). Liefert eine Geometrie mit
// Index und denselben Attributen (Art, normalized) für BatchedMesh.
function sliceAlong(src, h) {
  const P = src.attributes.position, I = src.index, names = Object.keys(src.attributes);
  const out = names.map((k) => ({ k, a: src.attributes[k], v: [] }));
  for (const o of out) for (let i = 0; i < o.a.count; i++) for (let c = 0; c < o.a.itemSize; c++) o.v.push(o.a.getComponent(i, c));
  let n = P.count, z0 = Infinity;
  for (let i = 0; i < n; i++) z0 = Math.min(z0, P.getZ(i));
  const cut = new Map(), idx = [];
  // Schnittpunkt der Kante a-b mit Ebene m (einmal je Kante und Ebene)
  const at = (a, b, m) => {
    if (a > b) [a, b] = [b, a];
    const key = `${a},${b},${m}`;
    if (cut.has(key)) return cut.get(key);
    const t = (z0 + m * h - P.getZ(a)) / (P.getZ(b) - P.getZ(a));
    for (const o of out) for (let c = 0; c < o.a.itemSize; c++) {
      const x = o.v[a * o.a.itemSize + c], y = o.v[b * o.a.itemSize + c];
      o.v.push(x === y ? x : x + (y - x) * t);
    }
    cut.set(key, n);
    return n++;
  };
  const pv = out[names.indexOf('position')].v, pos = (i) => new THREE.Vector3(pv[i * 3], pv[i * 3 + 1], pv[i * 3 + 2]);
  const face = (a, b, c) => new THREE.Vector3().crossVectors(pos(b).sub(pos(a)), pos(c).sub(pos(a)));
  const T = I ? I.count : P.count;
  for (let f = 0; f < T; f += 3) {
    const tri = [0, 1, 2].map((k) => (I ? I.getX(f + k) : f + k));
    const [A, B, C] = [...tri].sort((p, q) => P.getZ(p) - P.getZ(q));
    const lo = P.getZ(A), mid = P.getZ(B), hi = P.getZ(C);
    const m0 = Math.floor((lo - z0) / h + 1e-9) + 1, m1 = Math.ceil((hi - z0) / h - 1e-9) - 1;
    if (m0 > m1) { idx.push(...tri); continue; }
    const want = face(...tri);
    // je Ebene ein Punkt auf A-C und einer auf A-B oder B-C
    const rows = [[A, A]];
    for (let m = m0; m <= m1; m++) {
      const zc = z0 + m * h;
      rows.push([at(A, C, m), zc < mid ? at(A, B, m) : zc > mid ? at(B, C, m) : B]);
    }
    rows.push([C, C]);
    for (let r = 0; r + 1 < rows.length; r++) {
      const z1 = r + 1 < rows.length - 1 ? z0 + (m0 + r) * h : hi, zA = r ? z0 + (m0 + r - 1) * h : lo;
      const ring = [rows[r][0], rows[r + 1][0], rows[r + 1][1]];
      if (mid >= zA && mid <= z1 && !ring.includes(B)) ring.push(B);
      ring.push(rows[r][1]);
      const poly = ring.filter((v, i) => v !== ring[(i + 1) % ring.length]);
      for (let k = 1; k + 1 < poly.length; k++) {
        const t3 = [poly[0], poly[k], poly[k + 1]], nf = face(...t3);
        if (nf.lengthSq() < 1e-14) continue;
        idx.push(...(nf.dot(want) < 0 ? [t3[0], t3[2], t3[1]] : t3));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const o of out) {
    const at2 = new THREE.BufferAttribute(new o.a.array.constructor(n * o.a.itemSize), o.a.itemSize, o.a.normalized);
    for (let i = 0; i < n; i++) for (let c = 0; c < o.a.itemSize; c++) at2.setComponent(i, c, o.v[i * o.a.itemSize + c]);
    g.setAttribute(o.k, at2);
  }
  g.setIndex(idx);
  g.computeBoundingBox();
  g.userData.sliced = h;
  return g;
}

// Weg einer Leitung aus ihrer Buchse: A Unterseite der Leitung am
// Anschluss (Achse in Höhe h), o waagrecht hinaus, ins so weit steckt sie
// darin. Erst waagrecht heraus, dann im Bogen auf den Boden, umso weiter
// vom Gerät, je höher die Buchse sitzt.
function leitungAus(A, o, h, ins) {
  const out = Math.max(0.5, h * 0.9), at = (k, y) => A.clone().addScaledVector(o, k).setY(y);
  return [at(-ins, A.y), at(0.15, A.y), at(out * 0.55, A.y * 0.4), at(out, 0)];
}

// Leitung biegen: src liegt längs z (Ursprung beliebig, box: ihr Kasten),
// pts die Punkte des Wegs. Längs wird auf den Weg verteilt, quer bleibt der
// Querschnitt (x zur Seite, y nach oben, die Unterseite auf dem Weg).
// keep: so viele m am Anfang (z klein) und am Ende behalten ihre Länge
// (Stecker, Anschlussstück), nur dazwischen wird gestreckt oder gestaucht.
// floor: nicht tiefer als diese Höhe (die Kurve schwingt nach einem steilen
// Abstieg sonst unter den Boden, und die Leitung verschwand darin).
// Liefert eine Geometrie mit eigenen Ecken und Normalen, Rest geteilt.
function bendAlong(src, box, pts, keep = [0, 0], floor = -Infinity) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const N = 128, S = curve.getSpacedPoints(N);
  for (const q of S) q.y = Math.max(q.y, floor);
  // Rahmen ohne Verdrillen (mitgeführt): x beginnt waagrecht quer und
  // verliert je Schritt nur seinen Anteil längs der neuen Richtung; so
  // bleibt er auch dort quer, wo der Weg senkrecht in den Rumpf steigt
  // (aus oben × Richtung entstand dort ein verdrehter Fächer)
  const up = new THREE.Vector3(0, 1, 0), T = [], X = [], U = [];
  let prev = null;
  for (let i = 0; i <= N; i++) {
    const t = new THREE.Vector3().subVectors(S[Math.min(N, i + 1)], S[Math.max(0, i - 1)]).normalize();
    const x = prev ? prev.clone().addScaledVector(t, -prev.dot(t)) : new THREE.Vector3().crossVectors(up, t);
    if (x.lengthSq() < 1e-8) x.set(1, 0, 0).addScaledVector(t, -t.x);
    x.normalize();
    prev = x;
    T.push(t); X.push(x); U.push(new THREE.Vector3().crossVectors(t, x));
  }
  const P = src.attributes.position, Nn = src.attributes.normal, n = P.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  const cx = (box.min.x + box.max.x) / 2, z0 = box.min.z, L = Math.max(1e-6, box.max.z - box.min.z);
  const len = curve.getLength(), [k0, k1] = keep[0] + keep[1] < Math.min(L, len) ? keep : [0, 0];
  // Lage längs des Wegs (Bruchteil) zur Lage im Stück
  const along = (dz) => (dz <= k0 ? dz : dz >= L - k1 ? len - (L - dz) : k0 + ((dz - k0) * (len - k0 - k1)) / (L - k0 - k1)) / len;
  const p = new THREE.Vector3(), t = new THREE.Vector3(), x = new THREE.Vector3(), u = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const f = THREE.MathUtils.clamp(along(THREE.MathUtils.clamp(P.getZ(i) - z0, 0, L)), 0, 1) * N, k = Math.min(N - 1, Math.floor(f)), w = f - k;
    p.lerpVectors(S[k], S[k + 1], w); t.lerpVectors(T[k], T[k + 1], w).normalize();
    x.lerpVectors(X[k], X[k + 1], w).normalize(); u.lerpVectors(U[k], U[k + 1], w).normalize();
    const lx = P.getX(i) - cx, ly = P.getY(i) - box.min.y;
    pos[i * 3] = p.x + x.x * lx + u.x * ly; pos[i * 3 + 1] = p.y + x.y * lx + u.y * ly; pos[i * 3 + 2] = p.z + x.z * lx + u.z * ly;
    const a = Nn.getX(i), b = Nn.getY(i), c = Nn.getZ(i);
    nor[i * 3] = x.x * a + u.x * b + t.x * c; nor[i * 3 + 1] = x.y * a + u.y * b + t.y * c; nor[i * 3 + 2] = x.z * a + u.z * b + t.z * c;
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(src.attributes)) g.setAttribute(k, a);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(src.index);
  g.computeBoundingBox(); g.computeBoundingSphere();
  return { geo: g, length: len };
}

// Belegung des Hallenbodens im Modellraum: je Zelle (WORK_CELL) 1, wenn
// Halle oder Einrichtung dort im Band WORK_BAND über dem Boden etwas hat.
// Kanten werden abgeschritten (senkrechte Wände haben im Grundriss keine
// Fläche), Flächen über die Zellmitten geprüft. nischen (WORK_DEKO.nischen):
// Boden hinter der Wandlinie, der dazugehört; das Raster wächst um ganze
// Zellen bis dorthin (die Zellen im Raum bleiben, wo sie waren), alles
// außerhalb von Raum und Nischen gilt als belegt.
async function floorGrid(model, room, floorY, skip, pause = noPause, nischen = []) {
  model.updateMatrixWorld(true);
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const C = WORK_CELL, rx = [room.center[0] - room.halfW, room.center[0] + room.halfW], rz = [room.center[2] - room.halfL, room.center[2] + room.halfL];
  const grow = (lo, hi, v0, v1) => [lo - Math.ceil(Math.max(0, lo - v0) / C) * C, hi + Math.ceil(Math.max(0, v1 - hi) / C) * C];
  const ex = rx[0] + Math.ceil((2 * room.halfW) / C) * C, ez = rz[0] + Math.ceil((2 * room.halfL) / C) * C;
  const [x0, x1] = grow(rx[0], ex, Math.min(...nischen.map((n) => n.x[0]), rx[0]), Math.max(...nischen.map((n) => n.x[1]), ex));
  const [z0, z1] = grow(rz[0], ez, Math.min(...nischen.map((n) => n.z[0]), rz[0]), Math.max(...nischen.map((n) => n.z[1]), ez));
  const nx = Math.round((x1 - x0) / C), nz = Math.round((z1 - z0) / C);
  const cells = new Uint8Array(nx * nz);
  let outside = 0;
  if (nischen.length) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const px = x0 + (i + 0.5) * C, pz = z0 + (j + 0.5) * C;
    const on = (a, b) => px >= a[0] && px <= a[1] && pz >= b[0] && pz <= b[1];
    if (!on(rx, rz) && !nischen.some((n) => on(n.x, n.z))) { cells[j * nx + i] = 1; outside++; }
  }
  const y0 = floorY + WORK_BAND[0], y1 = floorY + WORK_BAND[1];
  const mark = (x, z) => {
    const i = Math.floor((x - x0) / C), j = Math.floor((z - z0) / C);
    if (i >= 0 && j >= 0 && i < nx && j < nz) cells[j * nx + i] = 1;
  };
  const edge = (ax, az, bx, bz) => {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (C * 0.5)) || 1;
    for (let s = 0; s <= n; s++) mark(ax + ((bx - ax) * s) / n, az + ((bz - az) * s) / n);
  };
  const meshes = [];
  model.traverse((n) => {
    if (!n.isMesh || !n.geometry.attributes.position) return;
    for (let p = n; p; p = p.parent) if (skip.has(p)) return;
    meshes.push(n);
  });
  const M = new THREE.Matrix4(), bb = new THREE.Box3();
  const band = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x0 + nx * C, y1, z0 + nz * C));
  let tris = 0;
  for (const mesh of meshes) {
    await pause();
    const g = mesh.geometry, P = g.attributes.position;
    M.multiplyMatrices(toModel, mesh.matrixWorld);
    if (!g.boundingBox) g.computeBoundingBox();
    if (!bb.copy(g.boundingBox).applyMatrix4(M).intersectsBox(band)) continue;
    const m = M.elements, n = P.count, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
    const raw = !P.isInterleavedBufferAttribute && !P.normalized && P.itemSize === 3 ? P.array : null;
    for (let i = 0; i < n; i++) {
      const x = raw ? raw[i * 3] : P.getX(i), y = raw ? raw[i * 3 + 1] : P.getY(i), z = raw ? raw[i * 3 + 2] : P.getZ(i);
      X[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
      Y[i] = m[1] * x + m[5] * y + m[9] * z + m[13];
      Z[i] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
    const I = g.index?.array, T = I ? I.length : n;
    for (let t = 0; t + 2 < T; t += 3) {
      if (!(t % 49152)) await pause();
      const a = I ? I[t] : t, b = I ? I[t + 1] : t + 1, c = I ? I[t + 2] : t + 2;
      if (Math.max(Y[a], Y[b], Y[c]) < y0 || Math.min(Y[a], Y[b], Y[c]) > y1) continue;
      tris++;
      edge(X[a], Z[a], X[b], Z[b]); edge(X[b], Z[b], X[c], Z[c]); edge(X[c], Z[c], X[a], Z[a]);
      const d = (X[b] - X[a]) * (Z[c] - Z[a]) - (X[c] - X[a]) * (Z[b] - Z[a]);
      if (Math.abs(d) < C * C) continue;
      const i0 = Math.max(0, Math.floor((Math.min(X[a], X[b], X[c]) - x0) / C)), i1 = Math.min(nx - 1, Math.floor((Math.max(X[a], X[b], X[c]) - x0) / C));
      const j0 = Math.max(0, Math.floor((Math.min(Z[a], Z[b], Z[c]) - z0) / C)), j1 = Math.min(nz - 1, Math.floor((Math.max(Z[a], Z[b], Z[c]) - z0) / C));
      const sg = Math.sign(d);
      for (let j = j0; j <= j1; j++) {
        const pz = z0 + (j + 0.5) * C;
        for (let i = i0; i <= i1; i++) {
          const px = x0 + (i + 0.5) * C;
          if (sg * ((X[b] - X[a]) * (pz - Z[a]) - (Z[b] - Z[a]) * (px - X[a])) >= 0
            && sg * ((X[c] - X[b]) * (pz - Z[b]) - (Z[c] - Z[b]) * (px - X[b])) >= 0
            && sg * ((X[a] - X[c]) * (pz - Z[c]) - (Z[a] - Z[c]) * (px - X[c])) >= 0) cells[j * nx + i] = 1;
        }
      }
    }
  }
  // Rechteck [x ± hx] × [z ± hz]: ganz im Raum und frei / als belegt eintragen
  const span = (x, z, hx, hz) => [Math.floor((x - hx - x0) / C), Math.floor((x + hx - x0) / C), Math.floor((z - hz - z0) / C), Math.floor((z + hz - z0) / C)];
  const free = (x, z, hx, hz) => {
    const [i0, i1, j0, j1] = span(x, z, hx, hz);
    if (i0 < 0 || j0 < 0 || i1 >= nx || j1 >= nz) return false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (cells[j * nx + i]) return false;
    return true;
  };
  const fill = (x, z, hx, hz) => {
    const [i0, i1, j0, j1] = span(x, z, hx, hz);
    for (let j = Math.max(0, j0); j <= Math.min(nz - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(nx - 1, i1); i++) cells[j * nx + i] = 1;
  };
  // Gedrehtes Rechteck (Halbmaße hx, hz, Drehung a um y wie makeRotationY):
  // frei, wenn keine belegte Zellmitte darin liegt (Hallendeko)
  const freeRot = (x, z, hx, hz, a) => {
    const ca = Math.cos(a), sa = Math.sin(a), ex = Math.abs(ca) * hx + Math.abs(sa) * hz, ez = Math.abs(sa) * hx + Math.abs(ca) * hz;
    const [i0, i1, j0, j1] = span(x, z, ex, ez);
    if (i0 < 0 || j0 < 0 || i1 >= nx || j1 >= nz) return false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (!cells[j * nx + i]) continue;
      const dx = x0 + (i + 0.5) * C - x, dz = z0 + (j + 0.5) * C - z;
      if (Math.abs(dx * ca - dz * sa) <= hx && Math.abs(dx * sa + dz * ca) <= hz) return false;
    }
    return true;
  };
  let used = -outside;
  for (const v of cells) used += v;
  return { free, freeRot, fill, tris, share: used / (cells.length - outside) };
}

// Spielboden für das Feld (WORK_PAD, `which` aus ?boden=) aus der
// Bodendatei: { name, mat, tile } mit der Kachel in m je UV-Einheit aus
// info.floors, oder null (Lack)
const padPick = (which) => (which === 'lack' || Object.hasOwn(WORK_PAD.floors, which ?? '') ? which : WORK_PAD.pick);
function padFloor(scene, info, which) {
  const name = WORK_PAD.floors[padPick(which)];
  let mat = null;
  if (name) scene?.getObjectByName(name)?.traverse((o) => { if (!mat && o.isMesh) mat = o.material; });
  if (!mat) return null;
  const f = (info.floors || []).find((e) => e.node === name || e.wearNode === name);
  return { name, mat, tile: f?.tiling?.[0] || 4 };
}

// Requisiten und Decals aus der Werkstattdatei an ihre Plätze (siehe oben).
// scenes: die geladenen GLBs (Requisiten, Boden), info: die json, L: das
// Schiffsfeld (HALL_LIFT), budget: WORK_BUDGET der Stufe, grid: floorGrid.
// rim: so breit liegt der feste Rand um das Feld (HALL_RAND, 0 ohne); was
// neben dem Feld steht oder liegt, rückt um ihn nach außen, damit der
// Gittersteg frei bleibt wie im Spiel.
// Liefert { nodes, field, stats }: nodes (Requisiten und Decals neben dem
// Feld) hängen mit Bezugspunkt (userData.anchor) im Modell, für
// mergeFurniture; field (Decals auf dem Feld) für die Aufzugsgruppe.
function placeWorkshop(model, scenes, info, L, room, floorY, budget, grid, rim = 0) {
  const R = THREE.MathUtils.DEG2RAD;
  const kit = new Map();
  for (const s of scenes) s?.traverse((n) => { if (/^(prop|decal)_/.test(n.name) && !kit.has(n.name)) kit.set(n.name, n); });
  const cx = (L.from[0] + L.to[0]) / 2, cz = (L.from[1] + L.to[1]) / 2, hx = (L.to[0] - L.from[0]) / 2, hz = (L.to[1] - L.from[1]) / 2;
  const decalInfo = new Map((info.decals || []).map((d) => [d.node, d])), propInfo = new Map((info.props || []).map((q) => [q.node, q]));
  const stats = { source: info.layout?.source || null, rim, props: 0, decals: 0, field: 0, inField: 0, blocked: 0, moved: 0, overBudget: 0, missing: 0, raised: 0, loose: 0 };
  // Maße je Knoten im eigenen Raum (Ursprung unten mittig), Materialien
  const box = new THREE.Box3(), meta = new Map();
  const metaOf = (name) => {
    if (meta.has(name)) return meta.get(name);
    const c = kit.get(name).clone();
    c.position.set(0, 0, 0); c.quaternion.identity(); c.scale.set(1, 1, 1);
    c.updateMatrixWorld(true);
    box.setFromObject(c);
    const mats = new Set();
    c.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) mats.add(m); });
    const e = { size: box.getSize(new THREE.Vector3()), centre: box.getCenter(new THREE.Vector3()), low: box.min.y, mats };
    meta.set(name, e);
    return e;
  };
  // Anordnung: aus dem Spiel, sonst eine schlichte Aufstellung (Requisiten
  // an den Längsseiten zum Feld gewandt, Decals verstreut auf und neben dem
  // Feld); die Konsole sagt, welche es ist.
  let items = (info.layout?.items || []).filter((it) => {
    if (!kit.has(it.node)) { stats.missing++; return false; }
    if (Math.abs(it.y ?? 0) > WORK_FLOOR) { stats.raised++; return false; }
    if (WORK_LOSE.includes(propInfo.get(it.node)?.rolle)) { stats.loose++; return false; }
    return true;
  });
  // Spuren aufs Feld (WORK_FIELD), Kantenlänge wie meist in der Anordnung
  const edge = (n) => { const a = items.filter((it) => it.node === n).map((it) => it.at[3] ?? 1).sort((p, q) => p - q); return a.length ? a[a.length >> 1] : 1; };
  const fieldSpots = WORK_FIELD.filter(([n]) => kit.has(n)).map(([n, u, v], i) => ({ node: n, frac: [u, v], at: [0, 0, (i * 137.5) % 360, edge(n)] }));
  stats.missing += WORK_FIELD.length - fieldSpots.length;
  let pad = info.layout?.pad?.size;
  if (!items.length) {
    stats.source = null;
    pad = [2 * hx, 2 * hz];
    const names = [...kit.keys()];
    let side = 1, along = [-0.5 * hz, -0.5 * hz];
    for (const n of names.filter((n) => n.startsWith('prop_'))) {
      const s = metaOf(n).size, k = side > 0 ? 0 : 1;
      items.push({ node: n, at: [side * (hx + WORK_EDGE + 1.5 + s.z / 2), along[k] + s.x / 2, side > 0 ? -90 : 90, 1] });
      along[k] += s.x + 1.5;
      side = -side;
    }
    const spots = names.filter((n) => n.startsWith('decal_'));
    for (let i = 0; i < spots.length * 3; i++) {
      const u = ((i * 0.618034) % 1) * 2 - 1, v = ((i * 0.414214 + 0.27) % 1) * 2 - 1;
      items.push({ node: spots[i % spots.length], at: [u * (hx + 6), v * (hz + 6), (i * 137) % 360, 1] });
    }
  }
  if (!pad) pad = [2 * hx, 2 * hz];
  items.push(...fieldSpots);
  let px = pad[0] / 2, pz = pad[1] / 2;
  const turn = (px > pz) !== (hx > hz);
  if (turn) [px, pz] = [pz, px];
  // Über dem Feld anteilig; daneben in Metern vom Feldrand, gestaucht, wenn
  // die Spielhalle auf dieser Seite tiefer ist als unsere bis zur Wand
  const deep = (sign, a) => Math.max(1, ...items.map((it) => {
    const v = turn ? (a ? -it.at[0] : it.at[1]) : it.at[a];
    return Math.sign(v) === sign ? Math.abs(v) - (a ? pz : px) : 0;
  })) + 1;
  const wall = (sign, a) => (a ? (sign > 0 ? room.center[2] + room.halfL - (cz + hz) : cz - hz - (room.center[2] - room.halfL)) : (sign > 0 ? room.center[0] + room.halfW - (cx + hx) : cx - hx - (room.center[0] - room.halfW))) - WORK_WALL;
  // Mit Rand zählt der Abstand ab seiner Außenkante, hier wie in der
  // Anordnung des Spiels (dort liegt derselbe Steg um die Öffnung, pad)
  const squeeze = [[0, 1], [1, 1], [0, -1], [1, -1]].reduce((o, [a, sg]) => ({ ...o, [`${a}${sg}`]: Math.min(1, Math.max(0, wall(sg, a) - rim) / Math.max(1, deep(sg, a) - rim)) }), {});
  const axis = (v, p, h, a) => (Math.abs(v) <= p ? (v * h) / p : Math.sign(v) * (h + rim + Math.max(0, Math.abs(v) - p - rim) * squeeze[`${a}${Math.sign(v)}`]));
  const rx = hx + rim, rz = hz + rim;   // Außenkante des Rands
  // Budget: zuerst, was Krisz genannt hat (Gerät nach WORK_FIRST, die Spuren
  // auf dem Feld), dann die häufigsten Knoten, solange ihre Materialien reinpassen
  const allow = new Set();
  for (const kind of ['prop_', 'decal_']) {
    const limit = kind === 'prop_' ? budget.props : budget.decals, mats = new Set(), count = new Map();
    if (!limit) continue;
    for (const it of items) if (it.node.startsWith(kind)) count.set(it.node, (count.get(it.node) || 0) + 1);
    const rank = (n) => { const r = kind === 'prop_' ? WORK_FIRST.indexOf(propInfo.get(n)?.rolle) : WORK_FIELD.findIndex(([f]) => f === n); return r < 0 ? 99 : r; };
    for (const [n] of [...count].sort((a, b) => rank(a[0]) - rank(b[0]) || b[1] - a[1])) {
      const add = [...metaOf(n).mats].filter((m) => !mats.has(m));
      if (!metaOf(n).mats.size || mats.size + add.length > limit) continue;
      for (const m of add) mats.add(m);
      allow.add(n);
    }
  }
  const nodes = [], field = [];
  for (const it of items) {
    if (!allow.has(it.node)) { stats.overBudget++; continue; }
    let [x, z, r = 0, s = 1] = it.at;
    if (it.frac) { x = it.frac[0] * hx; z = it.frac[1] * hz; } else {
      if (turn) { [x, z] = [z, -x]; r += 90; }
      x = axis(x, px, hx, 0); z = axis(z, pz, hz, 1);
    }
    const e = metaOf(it.node), decal = it.node.startsWith('decal_');
    // Grundriss als achsparalleler Kasten um den gedrehten Fußabdruck
    const di = decalInfo.get(it.node), unit = decal && di?.size && Math.abs(e.size.x - 1) < 0.05 && Math.abs(e.size.z - 1) < 0.05;
    const sx = (unit ? di.size[0] : 1) * s, sz = (unit ? di.size[1] : 1) * s;
    const c = Math.abs(Math.cos(r * R)), sn = Math.abs(Math.sin(r * R));
    const fx = ((e.size.x * sx) * c + (e.size.z * sz) * sn) / 2, fz = ((e.size.x * sx) * sn + (e.size.z * sz) * c) / 2;
    const onField = Math.abs(x) < hx && Math.abs(z) < hz;
    if (decal) {
      // ganz auf dem Feld (fährt mit) oder ganz daneben, nie über dem Rand
      if (onField) {
        x = fx < hx ? THREE.MathUtils.clamp(x, fx - hx, hx - fx) : 0;
        z = fz < hz ? THREE.MathUtils.clamp(z, fz - hz, hz - fz) : 0;
      } else if (Math.abs(x) < rx + fx && Math.abs(z) < rz + fz) {
        if (rx - Math.abs(x) > rz - Math.abs(z)) z = (Math.sign(z) || 1) * (rz + fz); else x = (Math.sign(x) || 1) * (rx + fx);
      }
    } else {
      if (onField) { stats.inField++; continue; }
      // vom Feldrand weg (Normale der nächsten Kante), dann längs
      const out = hx - Math.abs(x) > hz - Math.abs(z) ? [0, Math.sign(z) || 1] : [Math.sign(x) || 1, 0];
      const ok = (qx, qz) => (Math.abs(qx) >= rx + WORK_EDGE + fx || Math.abs(qz) >= rz + WORK_EDGE + fz) && grid.free(cx + qx, cz + qz, fx + 0.1, fz + 0.1);
      let at = null;
      for (let d = 0; d <= WORK_MOVE && !at; d += 0.5) {
        for (const t of d ? [d, -d] : [0]) {
          for (const n of [0, 0.5, 1, 1.5, 2, 2.5, 3].filter((q) => q <= WORK_MOVE)) {
            const qx = x + out[0] * n + out[1] * t, qz = z + out[1] * n + out[0] * t;
            if (ok(qx, qz)) { at = [qx, qz]; break; }
          }
          if (at) break;
        }
      }
      if (!at) { stats.blocked++; continue; }
      if (at[0] !== x || at[1] !== z) stats.moved++;
      [x, z] = at;
      grid.fill(cx + x, cz + z, fx, fz);
    }
    // Ursprung unten mittig (so bestellt); liegt er anders, gleicht der Kasten es aus
    const n = kit.get(it.node).clone(), ox = e.centre.x * sx, oz = e.centre.z * sz, cr = Math.cos(r * R), sr = Math.sin(r * R);
    n.position.set(cx + x - (ox * cr + oz * sr), floorY - e.low * s + (decal ? WORK_LIFT : 0), cz + z + ox * sr - oz * cr);
    n.rotation.set(0, r * R, 0);
    n.scale.set(sx, s, sz);
    n.userData.anchor = [cx + x, floorY, cz + z];
    n.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false; o.receiveShadow = true;
      if (!decal) for (const m of [].concat(o.material)) if (WORK_TWO_SIDED.test(m.name)) { m.side = THREE.DoubleSide; m.alphaTest = 0; }
      if (decal) for (const m of [].concat(o.material)) {
        m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2;
        if (m.transparent) m.depthWrite = false;
        m.userData.workDecal = true;
      }
    });
    model.add(n);
    if (decal && onField) { field.push(n); stats.field++; } else nodes.push(n);
    if (decal) stats.decals++; else stats.props++;
  }
  return { nodes, field, stats };
}

// Hallen-UVs prüfen: Ist bei einem Material der Großteil der Dreiecke ohne
// UV-Fläche (zerquantisierte Spiel-UVs, scripts/lib/uv-islands.mjs), erscheint
// die Textur als Schmiere und Streifen. Dann wird sie im Shader würfelförmig
// aus der Objektlage projiziert, im Maßstab der heilen Dreiecke desselben
// Materials. Ein sauberer Export schaltet das von selbst ab.
async function hallUvStats(model, pause = noPause) {
  const st = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const meshes = [];
  model.traverse((n) => { if (n.isMesh) meshes.push(n); });
  for (const n of meshes) {
    await pause();
    const g = n.geometry, P = g.attributes.position, U = g.attributes.uv, I = g.index;
    if (!U || !I) continue;
    for (const grp of (g.groups.length ? g.groups : [{ start: 0, count: I.count, materialIndex: 0 }])) {
      const m = [].concat(n.material)[grp.materialIndex || 0];
      const e = st.get(m) || { tris: 0, deg: 0, r: [] };
      const tris = grp.count / 3, step = Math.max(1, Math.floor(tris / 4000));
      for (let t = 0; t < tris; t += step) {
        const k = grp.start + t * 3, i0 = I.getX(k), i1 = I.getX(k + 1), i2 = I.getX(k + 2);
        const ua = Math.abs((U.getX(i1) - U.getX(i0)) * (U.getY(i2) - U.getY(i0)) - (U.getX(i2) - U.getX(i0)) * (U.getY(i1) - U.getY(i0))) / 2;
        e.tris++;
        if (ua < 1e-9) { e.deg++; continue; }
        a.fromBufferAttribute(P, i0); b.fromBufferAttribute(P, i1); c.fromBufferAttribute(P, i2);
        const wa = b.sub(a).cross(c.sub(a)).length() / 2;
        if (wa > 1e-4 && ua > 1e-6) e.r.push(Math.sqrt(wa / ua));
      }
      st.set(m, e);
    }
  }
  // Median je Material über selectRank statt Sortieren mit Vergleichsfunktion
  for (const e of st.values()) {
    await pause();
    const r = Float64Array.from(e.r), mid = r.length >> 1;
    if (r.length) selectRank(r, mid, 0, r.length - 1);
    e.share = e.tris ? e.deg / e.tris : 0;
    e.mPerUv = r[mid] || 2;
  }
  return st;
}

function boxProject(m, mPerUv) {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uBoxScale = { value: 1 / mPerUv };
    // HG_BOX: gestreckte Dreiecke rechnen ihren Versatz aus der Projektion (HG_SPAN_UV)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n#define HG_BOX\nuniform float uBoxScale;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
  {
    vec3 bn = abs(normal);
    vec2 bu = (bn.x > bn.y && bn.x > bn.z ? position.zy : (bn.y > bn.z ? position.xz : position.xy)) * uBoxScale;
    #ifdef USE_MAP
      vMapUv = (mapTransform * vec3(bu, 1.0)).xy;
    #endif
    #ifdef USE_NORMALMAP
      vNormalMapUv = (normalMapTransform * vec3(bu, 1.0)).xy;
    #endif
    #ifdef USE_ROUGHNESSMAP
      vRoughnessMapUv = (roughnessMapTransform * vec3(bu, 1.0)).xy;
    #endif
    #ifdef USE_METALNESSMAP
      vMetalnessMapUv = (metalnessMapTransform * vec3(bu, 1.0)).xy;
    #endif
    #ifdef USE_EMISSIVEMAP
      vEmissiveMapUv = (emissiveMapTransform * vec3(bu, 1.0)).xy;
    #endif
    #ifdef USE_AOMAP
      vAoMapUv = (aoMapTransform * vec3(bu, 1.0)).xy;
    #endif
  }`);
  };
  m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + '|box';
}

// Legt die Verdeckung des GTAO-Passes aufs Bild, vorher je Pixel den Median
// der 3×3 Nachbarn (McGuire, „A fast, small-radius GPU median filter“). Die
// Verdeckung sieht Normalen und Tiefe nur einmal je Pixel, ohne die
// Kantenglättung des Bildes: Leisten und Rillen schmaler als ein Pixel trifft
// sie mal und mal nicht, und jeder Treffer wurde ein dunkler Punkt (an den
// runden Zierleisten der Halle eine gepunktete Körnung). Der Median nimmt
// Punkte und ein Pixel breite Striche heraus und lässt Ecken, Fugen und den
// Schatten unter dem Schiff stehen, die viele Pixel breit sind. Ersetzt
// Kopie und Überblendung des Passes (dessen Ausgabe dafür aus) durch einen Zug.
// Seit 2026-10-15 rechnet der Pass in halber Auflösung (buildComposer): Der
// Median läuft dort in ein eigenes Ziel, das Bild liest es weich vergrößert.
function aoMedianPass(ao, Pass, FullScreenQuad) {
  const vertexShader = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
  const med = new THREE.ShaderMaterial({
    uniforms: { tAO: { value: null } },
    vertexShader,
    fragmentShader: `uniform sampler2D tAO;
#define s2(a, b) t = a; a = min(a, b); b = max(t, b);
#define mn3(a, b, c) s2(a, b); s2(a, c);
#define mx3(a, b, c) s2(b, c); s2(a, c);
#define mnmx3(a, b, c) mx3(a, b, c); s2(a, b);
#define mnmx4(a, b, c, d) s2(a, b); s2(c, d); s2(a, c); s2(b, d);
#define mnmx5(a, b, c, d, e) s2(a, b); s2(c, d); mn3(a, c, e); mx3(b, d, e);
#define mnmx6(a, b, c, d, e, f) s2(a, d); s2(b, e); s2(c, f); mn3(a, b, c); mx3(d, e, f);
float aoAt( ivec2 p, ivec2 hi ) { return texelFetch( tAO, clamp( p, ivec2( 0 ), hi ), 0 ).r; }
void main() {
	ivec2 hi = textureSize( tAO, 0 ) - 1, p = ivec2( gl_FragCoord.xy );
	float v0 = aoAt( p + ivec2( -1, -1 ), hi ), v1 = aoAt( p + ivec2( 0, -1 ), hi ), v2 = aoAt( p + ivec2( 1, -1 ), hi );
	float v3 = aoAt( p + ivec2( -1, 0 ), hi ), v4 = aoAt( p, hi ), v5 = aoAt( p + ivec2( 1, 0 ), hi );
	float v6 = aoAt( p + ivec2( -1, 1 ), hi ), v7 = aoAt( p + ivec2( 0, 1 ), hi ), v8 = aoAt( p + ivec2( 1, 1 ), hi );
	float t;
	mnmx6( v0, v1, v2, v3, v4, v5 );
	mnmx5( v1, v2, v3, v4, v6 );
	mnmx4( v2, v3, v4, v7 );
	mnmx3( v3, v4, v8 );
	gl_FragColor = vec4( v4, 0.0, 0.0, 1.0 );
}`,
    depthTest: false, depthWrite: false,
  });
  const mat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, tMed: { value: null }, intensity: { value: 1 } },
    vertexShader,
    fragmentShader: `uniform sampler2D tDiffuse;
uniform sampler2D tMed;
uniform float intensity;
varying vec2 vUv;
void main() {
	vec4 c = texture2D( tDiffuse, vUv );
	gl_FragColor = vec4( c.rgb * mix( 1.0, texture2D( tMed, vUv ).r, intensity ), c.a );
}`,
    depthTest: false, depthWrite: false,
  });
  const medRT = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat, depthBuffer: false });
  class AoMedianPass extends Pass {
    constructor() { super(); this.material = mat; this.medMaterial = med; this.quad = new FullScreenQuad(med); }
    render(renderer, writeBuffer, readBuffer) {
      const src = ao.pdRenderTarget;
      if (medRT.width !== src.width || medRT.height !== src.height) medRT.setSize(src.width, src.height);
      med.uniforms.tAO.value = src.texture;
      this.quad.material = med;
      renderer.setRenderTarget(medRT);
      this.quad.render(renderer);
      mat.uniforms.tDiffuse.value = readBuffer.texture;
      mat.uniforms.tMed.value = medRT.texture;
      mat.uniforms.intensity.value = ao.blendIntensity;
      this.quad.material = mat;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      this.quad.render(renderer);
    }
    dispose() { mat.dispose(); med.dispose(); medRT.dispose(); this.quad.dispose(); }
  }
  return new AoMedianPass();
}

function paintMaterial() {
  const u = {
    uPrim: { value: new THREE.Color() }, uSec: { value: new THREE.Color() }, uAcc: { value: new THREE.Color() },
    uPattern: { value: 0 }, uPanel: { value: 1.4 }, uZ: { value: new THREE.Vector2(0, 1) }, uHalfW: { value: 1 },
  };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.5, envMapIntensity: 1.0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPObj;\nvarying vec3 vNObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPObj = position;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvNObj = objectNormal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PAINT_GLSL + '\nfloat pRough; float pMetal;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    vec3 p = vPObj; vec3 n = normalize(vNObj);
    float h = clamp((p.z - uZ.x) / max(uZ.y - uZ.x, 0.001), 0.0, 1.0);
    // Zweifarbig: Oberseite Hauptfarbe, Bauch Zweitfarbe, Grenze leicht
    // nach der Flächenneigung verschoben (Oberseiten bleiben hell).
    float top = smoothstep(0.30, 0.38, h + n.z * 0.10);
    vec3 col = mix(uSec, uPrim, top);
    if (uPattern < 0.5) {
      float band = 1.0 - smoothstep(0.006, 0.012, abs(h + n.z * 0.10 - 0.42));
      col = mix(col, uAcc, band * step(abs(n.z), 0.6));
    } else if (uPattern < 1.5) {
      float c = pFbm(p / (uPanel * 3.2));
      col = c < 0.42 ? uPrim : (c < 0.55 ? uSec : uAcc);
    } else {
      float sx = abs(p.x) / max(uHalfW, 0.001);
      float stripe = step(abs(sx - 0.10), 0.045) * step(0.25, n.z);
      float wide = step(sx, 0.035) * step(0.25, n.z);
      col = mix(col, uSec, wide);
      col = mix(col, uAcc, stripe);
    }
    // Plattenfugen triplanar
    vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z + 1e-5);
    float line = pLine(p.yz, uPanel) * w.x + pLine(p.xz, uPanel) * w.y + pLine(p.xy, uPanel) * w.z;
    // Schmutz (Bauch und Senken stärker), blanke Stellen als Abrieb
    float g = pFbm(p * 0.8 / uPanel);
    float grime = smoothstep(0.45, 0.85, g + (1.0 - h) * 0.25);
    float bare = smoothstep(0.80, 0.86, pFbm(p * 2.6 / uPanel + 7.0));
    col *= mix(1.0, 0.72, grime);
    col = mix(col, vec3(0.55, 0.57, 0.6), bare * 0.85);
    col *= mix(1.0, 0.55, line);
    diffuseColor.rgb = col * diffuse;
    pRough = mix(0.42, 0.62, grime) + line * 0.25;
    pRough = mix(pRough, 0.28, bare);
    pMetal = mix(0.22, 0.9, bare);
  }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = pRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = pMetal;');
  };
  m.customProgramCacheKey = () => 'hangar-paint-v1';
  m.userData.u = u;
  return m;
}

// ─── Texturen (einmal auf Leinwand gemalt) ────────────────────────────────
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function noiseFill(g, w, h, base, amp) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const img = g.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * amp;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
}
// Boden: eine Kachel = 4 m, Plattenfugen, Ölflecken, Reifenspuren.
const floorTexture = () => canvasTex(1024, 1024, (g, S) => {
  noiseFill(g, S, S, '#1b1e24', 12);
  for (let i = 0; i < 9; i++) {
    const x = Math.random() * S, y = Math.random() * S, r = 30 + Math.random() * 90;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 5;
  for (let i = 0; i <= 2; i++) {
    const p = (i / 2) * S;
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, S); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(S, p); g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1.5;
  for (let i = 0; i <= 2; i++) {
    const p = (i / 2) * S + 4;
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, S); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(S, p); g.stroke();
  }
  // Nieten an den Plattenecken
  g.fillStyle = 'rgba(255,255,255,.08)';
  for (let x = 0; x <= 2; x++) for (let y = 0; y <= 2; y++) {
    for (const [dx, dy] of [[14, 14], [-14, 14], [14, -14], [-14, -14]]) {
      g.beginPath(); g.arc((x / 2) * S + dx, (y / 2) * S + dy, 3, 0, 7); g.fill();
    }
  }
});
const hazardTexture = () => canvasTex(256, 32, (g) => {
  g.fillStyle = '#161616'; g.fillRect(0, 0, 256, 32);
  g.fillStyle = '#d29d1e';
  for (let x = -32; x < 288; x += 32) {
    g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 0); g.lineTo(x + 32, 0); g.lineTo(x + 16, 32); g.closePath(); g.fill();
  }
}, [24, 1]);
// Wand: Wellblechfelder, Farbband, Hallennummer. Wird um die Halle gewickelt.
const wallTexture = () => canvasTex(2048, 512, (g, w, h) => {
  noiseFill(g, w, h, '#20252d', 10);
  for (let x = 0; x < w; x += 8) {
    g.fillStyle = x % 16 ? 'rgba(255,255,255,.025)' : 'rgba(0,0,0,.18)';
    g.fillRect(x, 0, 4, h);
  }
  for (let x = 0; x < w; x += 256) { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x, 0, 6, h); }
  g.fillStyle = '#2d3a4a'; g.fillRect(0, h * 0.62, w, h * 0.1);
  g.fillStyle = '#c9971f'; g.fillRect(0, h * 0.72, w, h * 0.018);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, h * 0.9, w, h * 0.1);
  g.font = 'bold 120px sans-serif'; g.fillStyle = 'rgba(233,237,245,.55)';
  g.fillText('HANGAR 07', 80, h * 0.5);
  g.font = 'bold 60px sans-serif'; g.fillStyle = 'rgba(201,151,31,.8)';
  g.fillText('BAY C', 1240, h * 0.5);
  g.font = 'bold 36px sans-serif'; g.fillStyle = 'rgba(233,237,245,.35)';
  for (let x = 160; x < w; x += 512) g.fillText('◀ EXIT', x + 900 > w ? x - 300 : x + 600, h * 0.85);
});
const crateTexture = (hue) => canvasTex(256, 256, (g, S) => {
  noiseFill(g, S, S, hue, 14);
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 12; g.strokeRect(6, 6, S - 12, S - 12);
  g.lineWidth = 6; g.beginPath(); g.moveTo(10, 10); g.lineTo(S - 10, S - 10); g.stroke();
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(S * 0.18, S * 0.62, S * 0.64, S * 0.16);
  g.fillStyle = '#e9edf5'; g.font = 'bold 30px sans-serif'; g.fillText('SCU-1', S * 0.27, S * 0.74);
});
const starTexture = () => canvasTex(2048, 1024, (g, w, h) => {
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#02030a'); bg.addColorStop(1, '#0a1022');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const a = Math.random();
    g.fillStyle = `rgba(${200 + Math.random() * 55 | 0},${210 + Math.random() * 45 | 0},255,${a * a})`;
    const r = Math.random() < 0.02 ? 2.2 : Math.random() * 1.2;
    g.beginPath(); g.arc(Math.random() * w, Math.random() * h, r, 0, 7); g.fill();
  }
  // Nebelschleier
  for (let i = 0; i < 6; i++) {
    const x = Math.random() * w, y = Math.random() * h * 0.7, r = 200 + Math.random() * 300;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${80 + Math.random() * 80 | 0},60,${150 + Math.random() * 100 | 0},.12)`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
});

// Ein Generator für alle Umgebungskugeln (Ersatzhalle, Halle, Sonde aus dem
// Spiel). Vorher baute jede Stelle ihren eigenen und gab ihn danach frei,
// mit ihm seine Shader: Die Kugel der Halle übersetzte sie deshalb ein
// zweites Mal, 0,4 s Stillstand kurz nach dem ersten Bild (13.11.2026 auf
// Krisz' PC). Er behält ein Zwischenbild von 768 × 1024 (6 MB Grafikspeicher).
const pmremOf = new WeakMap();
function pmremFor(renderer) {
  let pm = pmremOf.get(renderer);
  if (!pm) pmremOf.set(renderer, pm = new THREE.PMREMGenerator(renderer));
  return pm;
}

// Umgebungslicht für die Reflexe: kleine Ersatzhalle, einmal per PMREM.
function buildEnvironment(renderer) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x0b0d12);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const lit = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });
  for (let i = -2; i <= 2; i++) {
    const m = new THREE.Mesh(box, lit(0xffffff, 6));
    m.scale.set(30, 0.4, 1.4); m.position.set(0, 14, i * 6); env.add(m);
  }
  const left = new THREE.Mesh(box, lit(0x8fb4ff, 1.4));
  left.scale.set(0.5, 8, 30); left.position.set(-18, 5, 0); env.add(left);
  const right = new THREE.Mesh(box, lit(0xffc27a, 1.1));
  right.scale.set(0.5, 8, 30); right.position.set(18, 5, 0); env.add(right);
  const floor = new THREE.Mesh(box, lit(0x22262e, 1));
  floor.scale.set(60, 0.2, 60); floor.position.set(0, -1, 0); env.add(floor);
  const rt = pmremFor(renderer).fromScene(env, 0.04);
  box.dispose();
  env.traverse((o) => o.material?.dispose?.());
  return rt;
}

// ─── Halle (Maße für S = 1, die Gruppe wird mit S skaliert) ────────────────
function buildHall(reduceMotion) {
  const hall = new THREE.Group();
  const anim = [];
  const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

  // Plattform: Scheibe, Gefahrenring, Leuchtkante, Bodenleuchten.
  const pad = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(PAD_R, PAD_R + 0.35, 0.3, 128),
    new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.45, metalness: 0.7 })
  ));
  pad.position.y = 0.15; hall.add(pad);
  const hazard = new THREE.Mesh(
    new THREE.RingGeometry(PAD_R - 0.8, PAD_R - 0.3, 160),
    new THREE.MeshStandardMaterial({ map: hazardTexture(), roughness: 0.6, metalness: 0.2 })
  );
  hazard.rotation.x = -Math.PI / 2; hazard.position.y = 0.305; hazard.receiveShadow = true; hall.add(hazard);
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xf5a623, transparent: true, opacity: 0.85 });
  const glow = new THREE.Mesh(new THREE.TorusGeometry(PAD_R + 0.18, 0.05, 8, 200), glowMat);
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.29; hall.add(glow);
  // Landelichter rund um den Rand, laufen im Kreis
  const beaconGeo = new THREE.SphereGeometry(0.07, 10, 8);
  const beacons = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const b = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({ color: 0xffb340 }));
    b.position.set(Math.sin(a) * (PAD_R + 0.55), 0.12, Math.cos(a) * (PAD_R + 0.55));
    hall.add(b); beacons.push(b);
  }
  if (!reduceMotion) anim.push((t) => {
    glowMat.opacity = 0.65 + 0.25 * Math.sin(t * 1.6);
    const head = (t * 6) % 24;
    beacons.forEach((b, i) => {
      const d = (head - i + 24) % 24;
      b.material.color.setRGB(0.9, 0.45 + 0.45 * Math.max(0, 1 - d / 3), 0.12 + 0.5 * Math.max(0, 1 - d / 3));
      b.scale.setScalar(d < 1 ? 1.5 : 1);
    });
  });

  // Bodenmarkierung: Rollweg zum Tor
  const lane = new THREE.MeshBasicMaterial({ color: 0xc9971f, transparent: true, opacity: 0.55 });
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 2.2), lane);
    m.rotation.x = -Math.PI / 2;
    const r = PAD_R + 2.5 + i * 2.6;
    for (const off of [-4, 4]) {
      const mm = m.clone();
      mm.position.set(Math.sin(DOOR_ANGLE) * r + Math.cos(DOOR_ANGLE) * off, 0.012, Math.cos(DOOR_ANGLE) * r - Math.sin(DOOR_ANGLE) * off);
      mm.rotation.z = -DOOR_ANGLE;
      hall.add(mm);
    }
  }

  // Wand: Zylindersegment mit Lücke fürs Tor, innen sichtbar, umwickelt mit
  // der Wandtextur. thetaStart in three zählt ab +Z gegen den Uhrzeigersinn
  // von oben gesehen — dieselbe Konvention wie DOOR_ANGLE (atan2(x, z)).
  const wallTex = wallTexture();
  // Innenseite (BackSide) spiegelt die Textur — negative Wiederholung dreht sie zurück.
  wallTex.wrapS = THREE.RepeatWrapping; wallTex.repeat.set(-3, 1);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.8, metalness: 0.35, side: THREE.BackSide });
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(HALL_R, HALL_R, HALL_H, 96, 1, true, DOOR_ANGLE + DOOR_WIDTH / 2, Math.PI * 2 - DOOR_WIDTH),
    wallMat
  );
  wall.position.y = HALL_H / 2; wall.receiveShadow = true; hall.add(wall);
  // Decke
  const ceil = new THREE.Mesh(
    new THREE.CircleGeometry(HALL_R, 64),
    new THREE.MeshStandardMaterial({ color: 0x0e1116, roughness: 0.9, metalness: 0.3, side: THREE.BackSide })
  );
  ceil.rotation.x = -Math.PI / 2; ceil.position.y = HALL_H; hall.add(ceil);
  // Rippen (nicht im Torbereich), dazwischen Leuchtstreifen
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.7, metalness: 0.5 });
  const ribGeo = new THREE.BoxGeometry(1.4, HALL_H, 1.4);
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x9fc3ff });
  const stripGeo = new THREE.BoxGeometry(0.15, HALL_H * 0.55, 0.15);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    let da = Math.abs(((a - DOOR_ANGLE + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (da < DOOR_WIDTH / 2 + 0.05) continue;
    const rib = new THREE.Mesh(ribGeo, ribMat);
    rib.position.set(Math.sin(a) * (HALL_R - 0.7), HALL_H / 2, Math.cos(a) * (HALL_R - 0.7));
    rib.lookAt(0, HALL_H / 2, 0);
    hall.add(rib);
    const a2 = a + Math.PI / 24;
    da = Math.abs(((a2 - DOOR_ANGLE + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (da < DOOR_WIDTH / 2 + 0.05) continue;
    const s = new THREE.Mesh(stripGeo, stripMat);
    s.position.set(Math.sin(a2) * (HALL_R - 0.5), HALL_H * 0.42, Math.cos(a2) * (HALL_R - 0.5));
    hall.add(s);
  }

  // Tor: Rahmen, offene Torflügel, Kraftfeld, dahinter das All mit Planet.
  const doorW = 2 * HALL_R * Math.sin(DOOR_WIDTH / 2);
  const doorC = new THREE.Vector3(Math.sin(DOOR_ANGLE), 0, Math.cos(DOOR_ANGLE)).multiplyScalar(HALL_R * Math.cos(DOOR_WIDTH / 2));
  const doorRot = DOOR_ANGLE + Math.PI;
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.5, metalness: 0.7 });
  const frame = new THREE.Group();
  frame.position.copy(doorC); frame.rotation.y = doorRot;
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1.8, HALL_H, 2.4), frameMat);
    post.position.set(sx * (doorW / 2 + 0.9), HALL_H / 2, 0); frame.add(post);
    // eingefahrener Torflügel
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.12, HALL_H * 0.86, 0.6), frameMat);
    leaf.position.set(sx * (doorW / 2 - doorW * 0.06), HALL_H * 0.43, 1.2); frame.add(leaf);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW + 3.6, HALL_H * 0.16, 2.4), frameMat);
  lintel.position.set(0, HALL_H * 0.92, 0); frame.add(lintel);
  const lintelLight = new THREE.Mesh(new THREE.BoxGeometry(doorW, 0.25, 0.25), new THREE.MeshBasicMaterial({ color: 0xffb340 }));
  lintelLight.position.set(0, HALL_H * 0.84 - 0.2, -1.25); frame.add(lintelLight);
  const fieldMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uT; varying vec2 vUv;
      void main(){
        float edge = smoothstep(0.0, 0.08, vUv.y) * smoothstep(0.0, 0.03, vUv.x) * smoothstep(1.0, 0.97, vUv.x);
        float ripple = 0.5 + 0.5 * sin(vUv.y * 90.0 - uT * 2.0 + sin(vUv.x * 20.0 + uT) * 2.0);
        float a = 0.05 + 0.06 * ripple + 0.25 * (1.0 - smoothstep(0.0, 0.05, vUv.y));
        gl_FragColor = vec4(vec3(0.35, 0.65, 1.0) * a * edge, 1.0);
      }`,
  });
  const field = new THREE.Mesh(new THREE.PlaneGeometry(doorW, HALL_H * 0.84), fieldMat);
  field.position.set(0, HALL_H * 0.42, 0.2); frame.add(field);
  if (!reduceMotion) anim.push((t) => { fieldMat.uniforms.uT.value = t; });
  hall.add(frame);
  // All: weit draußen, ohne Nebel, damit es nicht im Hallendunst ersäuft.
  const space = new THREE.Group();
  space.position.copy(doorC).multiplyScalar(1.0);
  space.rotation.y = doorRot;
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(HALL_R * 9, HALL_R * 4.5), new THREE.MeshBasicMaterial({ map: starTexture(), fog: false }));
  sky.position.set(0, HALL_R * 0.8, -HALL_R * 3.2); space.add(sky);
  const planetMat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: { uSun: { value: new THREE.Vector3(-0.6, 0.35, 0.7).normalize() } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: `uniform vec3 uSun; varying vec3 vN; varying vec3 vV;
      void main(){
        float l = max(dot(vN, normalize(uSun)), 0.0);
        float band = 0.5 + 0.5 * sin(vN.y * 18.0 + sin(vN.x * 6.0) * 1.5);
        vec3 base = mix(vec3(0.12, 0.22, 0.38), vec3(0.32, 0.48, 0.62), band);
        float rim = pow(1.0 - max(dot(vN, vV), 0.0), 3.0);
        vec3 c = base * (0.05 + 1.1 * l) + vec3(0.35, 0.6, 1.0) * rim * (0.25 + l);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(HALL_R * 1.2, 64, 48), planetMat);
  planet.position.set(HALL_R * 1.2, -HALL_R * 0.55, -HALL_R * 2.8); space.add(planet);
  hall.add(space);
  // Ein Frachter zieht draußen vorbei (Lichtpunkte, nichts Detailliertes)
  const passer = new THREE.Group();
  const pBody = new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, 1.6), new THREE.MeshBasicMaterial({ color: 0x1a2030, fog: false }));
  passer.add(pBody);
  for (const [x, c] of [[-3.1, 0xff3030], [3.1, 0x30ff60], [0, 0xffffff]]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: c, fog: false }));
    l.position.set(x, 0.7, 0); passer.add(l);
  }
  space.add(passer);
  if (!reduceMotion) anim.push((t) => {
    const k = ((t * 0.02) % 1);
    passer.position.set(-HALL_R * 4 + k * HALL_R * 8, HALL_R * 0.5, -HALL_R * 2.2);
  });

  // Deckenstrahler mit sichtbarem Lichtkegel
  const barMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const coneMat = new THREE.MeshBasicMaterial({ color: 0xbfd6ff, transparent: true, opacity: 0.035, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  for (let i = -2; i <= 2; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(26, 0.3, 0.8), barMat);
    bar.position.set(0, HALL_H - 1.2, i * 6.5); hall.add(bar);
  }
  for (const [x, z] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(7, HALL_H - 2, 32, 1, true), coneMat);
    cone.position.set(x, (HALL_H - 2) / 2, z); hall.add(cone);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 0.6, 16), barMat);
    lamp.position.set(x, HALL_H - 1.6, z); hall.add(lamp);
  }

  return { hall, anim };
}

// ─── Gerät und Requisiten (Originalgröße, Meter) ──────────────────────────
const M = {
  steel: new THREE.MeshStandardMaterial({ color: 0x4a515c, roughness: 0.5, metalness: 0.75 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1d2128, roughness: 0.7, metalness: 0.5 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xd29d1e, roughness: 0.55, metalness: 0.3 }),
  red: new THREE.MeshStandardMaterial({ color: 0xa8282a, roughness: 0.5, metalness: 0.3 }),
  white: new THREE.MeshStandardMaterial({ color: 0xd9dde3, roughness: 0.5, metalness: 0.2 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.95, metalness: 0 }),
  screen: new THREE.MeshBasicMaterial({ color: 0x4fc3ff }),
  warn: new THREE.MeshBasicMaterial({ color: 0xff8a1f }),
};
// Erst bei Bedarf gemalt: die Kisten gehören zur gebauten Halle, und das
// Rauschen auf der Leinwand kostete beim Laden auch dann, wenn die echte
// Halle sie nie zeigte.
let crateMats = null;
const crateMaterials = () => (crateMats ??= ['#3f5a3a', '#5a4630', '#2f4660', '#6a6f75'].map((c) =>
  new THREE.MeshStandardMaterial({ map: crateTexture(c), roughness: 0.75, metalness: 0.2 })));

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function crateStack() {
  const g = new THREE.Group();
  const box = new THREE.BoxGeometry(1.25, 1.25, 1.25);
  const layout = [[0, 0, 0], [1.3, 0, 0.1], [0.65, 1.25, 0.05], [-0.2, 0, 1.35], [1.1, 0, 1.4], [0.4, 1.25, 1.35]];
  const mats = crateMaterials();
  layout.forEach(([x, y, z], i) => {
    const m = mesh(box, mats[i % mats.length], x, y + 0.625, z);
    m.rotation.y = (Math.random() - 0.5) * 0.3; g.add(m);
  });
  return g;
}
function fuelTanks() {
  const g = new THREE.Group();
  const tank = new THREE.CylinderGeometry(0.8, 0.8, 3.2, 24);
  for (const x of [0, 1.8]) {
    const t = mesh(tank, M.white, x, 1.6 + 0.3, 0);
    g.add(t);
    const band = mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.25, 24), M.red, x, 2.6, 0); g.add(band);
    const foot = mesh(new THREE.BoxGeometry(1.4, 0.3, 1.4), M.dark, x, 0.15, 0); g.add(foot);
  }
  return g;
}
function workbench() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(2.4, 0.08, 0.9), M.steel, 0, 0.92, 0));
  for (const [x, z] of [[-1.1, -0.38], [1.1, -0.38], [-1.1, 0.38], [1.1, 0.38]]) g.add(mesh(new THREE.BoxGeometry(0.08, 0.92, 0.08), M.dark, x, 0.46, z));
  g.add(mesh(new THREE.BoxGeometry(0.6, 0.35, 0.4), M.red, -0.7, 1.13, 0));    // Werkzeugkasten
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.3, 0.05), M.dark, 0.6, 1.25, -0.3)); // Monitor
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.24), M.screen);
  scr.position.set(0.6, 1.25, -0.27); g.add(scr);
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.18, 0.4), M.yellow, 1.6, 0.09, 0.2)); // Schweißgerät am Boden
  return g;
}
function toolCart() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1.1, 0.9, 0.6), M.red, 0, 0.6, 0));
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.BoxGeometry(1.0, 0.02, 0.02), M.steel, 0, 0.3 + i * 0.2, 0.31));
  for (const [x, z] of [[-0.45, -0.22], [0.45, -0.22], [-0.45, 0.22], [0.45, 0.22]]) g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 12), M.rubber, x, 0.07, z));
  const handle = mesh(new THREE.TorusGeometry(0.25, 0.025, 6, 16, Math.PI), M.steel, -0.6, 1.0, 0);
  handle.rotation.set(0, Math.PI / 2, Math.PI / 2); g.add(handle);
  return g;
}
function boardingStair() {
  const g = new THREE.Group();
  const steps = 8;
  for (let i = 0; i < steps; i++) g.add(mesh(new THREE.BoxGeometry(1.0, 0.06, 0.32), M.steel, 0, 0.3 + i * 0.28, -i * 0.3));
  for (const x of [-0.55, 0.55]) {
    const rail = mesh(new THREE.BoxGeometry(0.05, 0.05, steps * 0.42), M.yellow, x, 1.6, -steps * 0.15);
    rail.rotation.x = Math.atan2(0.28, 0.3); g.add(rail);
    const side = mesh(new THREE.BoxGeometry(0.06, 0.3, steps * 0.42), M.dark, x * 0.95, 1.2, -steps * 0.15);
    side.rotation.x = Math.atan2(0.28, 0.3); g.add(side);
  }
  g.add(mesh(new THREE.BoxGeometry(1.3, 0.25, 2.8), M.dark, 0, 0.2, -1.2));
  for (const [x, z] of [[-0.55, 0], [0.55, 0], [-0.55, -2.4], [0.55, -2.4]]) g.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 12), M.rubber, x, 0.06, z));
  return g;
}
function barrels() {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(0.3, 0.3, 0.9, 18);
  [[0, 0, M.yellow], [0.65, 0.1, M.steel], [0.3, 0.6, M.yellow], [-0.4, 0.55, M.red]].forEach(([x, z, m]) => g.add(mesh(geo, m, x, 0.45, z)));
  return g;
}
function cableSpool() {
  const g = new THREE.Group();
  const s = mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.9, 20), M.dark, 0, 0.7, 0); s.rotation.z = Math.PI / 2; g.add(s);
  const c = mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.92, 20), M.rubber, 0, 0.7, 0); c.rotation.z = Math.PI / 2; g.add(c);
  return g;
}
// Schlepper: kleines Bodenfahrzeug mit Rundumlicht, fährt eine Runde.
function tug() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1.6, 0.6, 2.6), M.yellow, 0, 0.55, 0));
  g.add(mesh(new THREE.BoxGeometry(1.4, 0.7, 1.0), M.dark, 0, 1.15, -0.5));
  for (const [x, z] of [[-0.8, 0.85], [0.8, 0.85], [-0.8, -0.85], [0.8, -0.85]]) {
    const w = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.3, 16), M.rubber, x, 0.32, z); w.rotation.z = Math.PI / 2; g.add(w);
  }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), M.warn.clone());
  beacon.position.set(0, 1.6, -0.5); g.add(beacon);
  g.userData.beacon = beacon;
  // Anhänger mit Kiste
  const tr = new THREE.Group();
  tr.add(mesh(new THREE.BoxGeometry(1.5, 0.15, 2.0), M.steel, 0, 0.45, 0));
  for (const [x, z] of [[-0.7, 0.7], [0.7, 0.7], [-0.7, -0.7], [0.7, -0.7]]) {
    const w = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 12), M.rubber, x, 0.22, z); w.rotation.z = Math.PI / 2; tr.add(w);
  }
  tr.add(mesh(new THREE.BoxGeometry(1.25, 1.25, 1.25), crateMaterials()[2], 0, 1.15, 0));
  tr.position.z = -2.6;
  g.add(tr);
  return g;
}

// ─── Arbeiter ──────────────────────────────────────────────────────────────
// Aus Grundkörpern, mit Gelenken (Hüfte/Knie/Schulter/Ellbogen). 1,78 m.
const SUIT = [0x3a4a5e, 0x5a4a3a, 0x3d4a3a, 0x4a4f57, 0x6a3a2a];
const HELMET = [0xe8e8e8, 0xd29d1e, 0xe8e8e8, 0x3d7fd6];
const skinMat = new THREE.MeshStandardMaterial({ color: 0xc89a7a, roughness: 0.7 });
const vestMat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.6, emissive: 0x3a1500 });
const stripeMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.3, emissive: 0x555a60 });
function limb(r, len, mat) {
  // Gelenkgruppe am oberen Ende, Glied hängt nach unten
  const j = new THREE.Group();
  const m = mesh(new THREE.CapsuleGeometry(r, len - 2 * r, 4, 10), mat, 0, -len / 2, 0);
  j.add(m);
  return j;
}
function worker(i) {
  const suit = new THREE.MeshStandardMaterial({ color: SUIT[i % SUIT.length], roughness: 0.8 });
  const root = new THREE.Group();
  const body = new THREE.Group(); body.position.y = 0.95; root.add(body);
  const pelvis = mesh(new THREE.BoxGeometry(0.34, 0.16, 0.2), suit, 0, 0, 0); body.add(pelvis);
  const torso = mesh(new THREE.CapsuleGeometry(0.17, 0.32, 4, 10), suit, 0, 0.3, 0); torso.scale.set(1.1, 1, 0.75); body.add(torso);
  const vest = mesh(new THREE.CapsuleGeometry(0.175, 0.24, 4, 10), vestMat, 0, 0.33, 0); vest.scale.set(1.12, 1, 0.8); body.add(vest);
  const stripe = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 14), stripeMat, 0, 0.28, 0); stripe.scale.set(1, 1, 0.72); body.add(stripe);
  const neck = new THREE.Group(); neck.position.y = 0.6; body.add(neck);
  neck.add(mesh(new THREE.SphereGeometry(0.11, 14, 10), skinMat, 0, 0.1, 0));
  const helmet = mesh(new THREE.SphereGeometry(0.125, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: HELMET[i % HELMET.length], roughness: 0.35 }), 0, 0.13, 0);
  neck.add(helmet);
  neck.add(mesh(new THREE.BoxGeometry(0.16, 0.04, 0.02), M.screen, 0, 0.12, 0.11)); // Visier-Leuchtstreifen
  const mk = (x, y, r1, l1, r2, l2, mat) => {
    const a = limb(r1, l1, mat); a.position.set(x, y, 0); body.add(a);
    const b = limb(r2, l2, mat); b.position.y = -l1; a.add(b);
    return [a, b];
  };
  const [shL, elL] = mk(-0.23, 0.5, 0.055, 0.3, 0.05, 0.28, suit);
  const [shR, elR] = mk(0.23, 0.5, 0.055, 0.3, 0.05, 0.28, suit);
  const [hipL, knL] = mk(-0.1, -0.02, 0.075, 0.45, 0.065, 0.45, suit);
  const [hipR, knR] = mk(0.1, -0.02, 0.075, 0.45, 0.065, 0.45, suit);
  for (const k of [knL, knR]) k.add(mesh(new THREE.BoxGeometry(0.11, 0.08, 0.24), M.rubber, 0, -0.45, 0.05));
  const hand = new THREE.Group(); hand.position.y = -0.28; elR.add(hand);
  return { root, body, neck, shL, elL, shR, elR, hipL, knL, hipR, knR, hand };
}
// Haltungen: setzt die Gelenkwinkel aus einer Phase.
function poseWalk(w, ph, amp = 1) {
  const s = Math.sin(ph), c = Math.cos(ph);
  w.hipL.rotation.x = 0.5 * s * amp; w.hipR.rotation.x = -0.5 * s * amp;
  w.knL.rotation.x = Math.max(0, -c) * 0.8 * amp; w.knR.rotation.x = Math.max(0, c) * 0.8 * amp;
  w.shL.rotation.x = -0.4 * s * amp; w.shR.rotation.x = 0.4 * s * amp;
  w.elL.rotation.x = -0.3 * amp; w.elR.rotation.x = -0.3 * amp;
  w.body.position.y = 0.95 + Math.abs(c) * 0.03 * amp;
  w.body.rotation.x = 0.04; w.neck.rotation.x = 0;
}
function poseStand(w) {
  for (const j of [w.hipL, w.hipR, w.knL, w.knR, w.shL, w.shR, w.elL, w.elR]) j.rotation.set(0, 0, 0);
  w.body.position.y = 0.95; w.body.rotation.set(0, 0, 0); w.neck.rotation.set(0, 0, 0);
}
function poseKneel(w) {
  poseStand(w);
  w.body.position.y = 0.55;
  w.hipL.rotation.x = -1.5; w.knL.rotation.x = 1.6;
  w.hipR.rotation.x = -0.2; w.knR.rotation.x = 1.9;
  w.body.rotation.x = 0.25;
}

// Schwebstaub im Licht um das Schiff: weiche Punkte, die langsam treiben.
// Lebt im Einheitswürfel und wird mit der Schiffsgröße gestreckt.
function dustCloud(count = 700) {
  const geo = new THREE.BufferGeometry();
  const base = new Float32Array(count * 3), pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    base[i * 3] = Math.random() - 0.5; base[i * 3 + 1] = Math.random(); base[i * 3 + 2] = Math.random() - 0.5;
    seed[i] = Math.random() * 100;
  }
  pos.set(base);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
  const mat = new THREE.PointsMaterial({ color: 0xfff1dc, size: 0.06, map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  const update = (t) => {
    for (let i = 0; i < count; i++) {
      const k = seed[i];
      pos[i * 3] = base[i * 3] + 0.02 * Math.sin(t * 0.13 + k);
      pos[i * 3 + 1] = (base[i * 3 + 1] + t * 0.004 * (0.5 + (k % 1))) % 1;
      pos[i * 3 + 2] = base[i * 3 + 2] + 0.02 * Math.cos(t * 0.11 + k * 1.3);
    }
    geo.attributes.position.needsUpdate = true;
  };
  return { pts, update };
}

// Schweißfunken: kleine Partikelwolke, die aus einem Punkt sprüht.
function sparks(count = 60) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3), vel = [], life = new Float32Array(count);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffc46a, size: 0.05, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  for (let i = 0; i < count; i++) { vel.push(new THREE.Vector3()); life[i] = Math.random(); }
  const flash = new THREE.PointLight(0x9fd0ff, 0, 6, 2);
  const update = (dt, on) => {
    flash.intensity = on ? 0.4 + Math.random() * 0.8 : 0;
    for (let i = 0; i < count; i++) {
      life[i] -= dt * 1.6;
      if (life[i] <= 0 && on) {
        life[i] = 0.4 + Math.random() * 0.6;
        pos[i * 3] = pos[i * 3 + 1] = pos[i * 3 + 2] = 0;
        vel[i].set((Math.random() - 0.5) * 2.4, Math.random() * 2.2, (Math.random() - 0.2) * 2.4);
      }
      if (life[i] > 0) {
        vel[i].y -= 9.8 * dt;
        pos[i * 3] += vel[i].x * dt; pos[i * 3 + 1] += vel[i].y * dt; pos[i * 3 + 2] += vel[i].z * dt;
        if (pos[i * 3 + 1] < -0.9) { pos[i * 3 + 1] = -0.9; vel[i].y *= -0.3; vel[i].x *= 0.5; vel[i].z *= 0.5; }
      } else { pos[i * 3 + 1] = -99; }
    }
    geo.attributes.position.needsUpdate = true;
  };
  return { pts, flash, update };
}

// Inspektionsdrohne: kreist um das Schiff, tastet es mit einem Lichtfächer ab.
function drone() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.15, 0.5), M.dark));
  const rotors = [];
  for (const [x, z] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) {
    g.add(mesh(new THREE.BoxGeometry(0.4, 0.04, 0.05), M.steel, x / 2, 0, z / 2));
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.01, 16), new THREE.MeshBasicMaterial({ color: 0x9aa6bd, transparent: true, opacity: 0.35 }));
    r.position.set(x, 0.06, z); g.add(r); rotors.push(r);
  }
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: 0x4fc3ff }));
  eye.position.set(0, -0.1, 0.22); g.add(eye);
  const blink = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
  blink.position.set(0, 0.1, -0.25); g.add(blink);
  const scan = new THREE.Mesh(
    new THREE.ConeGeometry(1, 1, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x4fc3ff, transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
  );
  scan.position.y = -0.5; g.add(scan);
  return { g, rotors, blink, scan };
}

// Weg aus Punkten (geschlossen), gleichmäßig abgelaufen.
function pathOf(points) {
  const segs = []; let total = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const len = a.distanceTo(b); segs.push({ a, b, len, at: total }); total += len;
  }
  return {
    total,
    at(d, out) {
      d = ((d % total) + total) % total;
      const s = segs.find((x) => d <= x.at + x.len) || segs[segs.length - 1];
      const k = s.len ? (d - s.at) / s.len : 0;
      out.copy(s.a).lerp(s.b, k);
      return Math.atan2(s.b.x - s.a.x, s.b.z - s.a.z);
    },
  };
}
const polar = (r, a, y = 0) => new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);

// Gerät, um das die Crew herumgeht (20.10.2026, Krisz' Bild: ein Arbeiter
// lief mitten durch die Werkbank): Rechtecke { x, z, ex, ez } in Weltmetern,
// Abstand schon eingerechnet. clearOf rückt einen Punkt an den nächsten Rand,
// detour führt einen geschlossenen Weg um die Rechtecke: Schneidet ein
// Abschnitt eines, geht er über dessen Ecken auf der Seite, die weniger unter
// den Rumpf führt (hull(x, z): Rumpf dort tiefer als CREW_HEAD), bei
// Gleichstand außen (weiter von der Schiffsmitte); die neuen Abschnitte
// werden wieder geprüft.
const CREW_GAP = 0.35;   // m vom Gerät bis zur Mitte des Arbeiters
const CREW_HEAD = 1.9;   // m: tiefer hängender Rumpf ist im Weg
function clearOf(p, blocks) {
  for (let n = 0; n < 4; n++) {
    let moved = false;
    for (const r of blocks) {
      const dx = p.x - r.x, dz = p.z - r.z;
      if (Math.abs(dx) >= r.ex || Math.abs(dz) >= r.ez) continue;
      if (r.ex - Math.abs(dx) < r.ez - Math.abs(dz)) p.x = r.x + Math.sign(dx || 1) * r.ex;
      else p.z = r.z + Math.sign(dz || 1) * r.ez;
      moved = true;
    }
    if (!moved) break;
  }
  return p;
}
// Anteil (0..1), an dem der Abschnitt a→b ins Innere von r tritt, sonst Infinity
function segHit(a, b, r) {
  const e = 1e-3, dx = b.x - a.x, dz = b.z - a.z;
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, a.x - (r.x - r.ex + e)], [dx, r.x + r.ex - e - a.x], [-dz, a.z - (r.z - r.ez + e)], [dz, r.z + r.ez - e - a.z]]) {
    if (Math.abs(p) < 1e-9) { if (q < 0) return Infinity; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return Infinity; t0 = Math.max(t0, t); } else { if (t < t0) return Infinity; t1 = Math.min(t1, t); }
  }
  return t0 < t1 ? t0 : Infinity;
}
function detour(points, blocks, hull = null) {
  if (!blocks.length) return points;
  // Weg unter dem Rumpf in m, alle 0,25 m abgetastet
  const under = (line) => {
    if (!hull) return 0;
    let m = 0;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], n = Math.ceil(a.distanceTo(b) / 0.25);
      for (let k = 0; k < n; k++) if (hull(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n)) m += 0.25;
    }
    return m;
  };
  const pts = points.map((p) => clearOf(p.clone(), blocks)), out = [];
  const around = (a, b, depth) => {
    let hit = null, tMin = Infinity;
    for (const r of blocks) { const t = segHit(a, b, r); if (t < tMin) { tMin = t; hit = r; } }
    if (!hit || depth > 8) return;
    const dx = b.x - a.x, dz = b.z - a.z;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => new THREE.Vector3(hit.x + sx * (hit.ex + 0.02), 0, hit.z + sz * (hit.ez + 0.02)));
    const side = (p) => dx * (p.z - a.z) - dz * (p.x - a.x);
    const sides = [corners.filter((p) => side(p) > 0), corners.filter((p) => side(p) <= 0)].filter((s) => s.length);
    const along = (p, q) => (p.x - a.x) * dx + (p.z - a.z) * dz - ((q.x - a.x) * dx + (q.z - a.z) * dz);
    const ways = sides.map((c) => c.map((p) => clearOf(p, blocks.filter((r) => r !== hit))).sort(along));
    const outer = (c) => c.reduce((sum, p) => sum + Math.hypot(p.x, p.z), 0) / c.length;
    const cost = ways.map((c) => under([a, ...c, b]));
    const via = ways.length < 2 ? ways[0] : Math.abs(cost[0] - cost[1]) > 0.1 ? ways[cost[0] < cost[1] ? 0 : 1] : ways[outer(ways[0]) >= outer(ways[1]) ? 0 : 1];
    let prev = a;
    for (const c of via) { around(prev, c, depth + 1); out.push(c); prev = c; }
    around(prev, b, depth + 1);
  };
  for (let i = 0; i < pts.length; i++) { out.push(pts[i]); around(pts[i], pts[(i + 1) % pts.length], 0); }
  return out;
}

// Zerlegt die echte Crew-Figur in Glieder für das Arbeitergerüst.
// Die Figur steht in Metern, Y oben, blickt in -Z, Arme nach vorn unten
// zusammengeführt (so kommt sie aus dem Build). Ergebnis: Gelenkname ->
// [[Geometrie im Gelenkraum, Material]]. Mit pause in Häppchen (slicer).
async function rigCrew(model, pause = noPause) {
  model.updateMatrixWorld(true);
  // Gelenke des Gerüsts in Weltlage (siehe worker()): Körper 0,95, Hals 1,55,
  // Schulter ±0,23/1,45, Ellbogen 0,30 tiefer, Hüfte ±0,1/0,93, Knie 0,45 tiefer.
  const BODY = new THREE.Vector3(0, 0.95, 0), NECK = new THREE.Vector3(0, 1.55, 0);
  const tri = { body: [], neck: [], shL: [], elL: [], shR: [], elR: [], hipL: [], knL: [], hipR: [], knR: [] };
  const sh = (sx) => new THREE.Vector3(0.22 * sx, 1.47, 0.02);     // Schulter der Figur (nach der Wende)
  const hd = (sx) => new THREE.Vector3(0.04 * sx, 0.88, 0.33);     // Hände vorn zusammen
  const rot = { L: null, R: null };
  for (const k of ['L', 'R']) {
    const sx = k === 'L' ? -1 : 1;
    rot[k] = new THREE.Quaternion().setFromUnitVectors(hd(sx).sub(sh(sx)).normalize(), new THREE.Vector3(0, -1, 0));
  }
  const c = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3();
  const distSeg = (p, s0, s1) => {
    b.subVectors(s1, s0); const t = THREE.MathUtils.clamp(a.subVectors(p, s0).dot(b) / b.lengthSq(), 0, 1);
    return q.copy(s0).addScaledVector(b, t).distanceTo(p);
  };
  // Schulter und Hände je Seite einmal (je Dreieck neu angelegt: 0,1 Mio. Vektoren)
  const SH = { [-1]: sh(-1), 1: sh(1) }, HD = { [-1]: hd(-1), 1: hd(1) };
  const meshes = [];
  model.traverse((n) => { if (n.isMesh) meshes.push(n); });
  for (const n of meshes) {
    await pause();
    const g = (n.geometry.index ? n.geometry.toNonIndexed() : n.geometry.clone());
    g.applyMatrix4(n.matrixWorld);
    g.rotateY(Math.PI);                       // Blick nach +Z wie das Gerüst
    const P = g.attributes.position;
    const isArm = /arm/i.test(n.material.name || '');
    for (let t = 0; t < P.count; t += 3) {
      if (!(t % 12288)) await pause();
      c.set(0, 0, 0);
      for (let k = 0; k < 3; k++) c.x += P.getX(t + k) / 3, c.y += P.getY(t + k) / 3, c.z += P.getZ(t + k) / 3;
      const side = c.x < 0 ? 'L' : 'R', sx = c.x < 0 ? -1 : 1;
      let key;
      const nearArm = distSeg(c, SH[sx], HD[sx]) < 0.085 && (c.z > 0.12 || Math.abs(c.x) > 0.2);
      if (isArm || (nearArm && c.y > 0.75)) {
        // Ober- oder Unterarm: Abstand von der Schulter nach dem Geradebiegen
        a.subVectors(c, SH[sx]).applyQuaternion(rot[side]);
        key = (-a.y > 0.3 ? 'el' : 'sh') + side;
      } else if (c.y > 1.56 && Math.abs(c.x) < 0.14) key = 'neck';
      else if (c.y < 0.92) key = (c.y < 0.48 ? 'kn' : 'hip') + side;
      else key = 'body';
      tri[key].push(g, t, n.material);
    }
  }
  const out = {};
  for (const [key, list] of Object.entries(tri)) {
    await pause();
    // nach Material bündeln
    const byMat = new Map();
    for (let i = 0; i < list.length; i += 3) {
      const g = list[i], t = list[i + 1], m = list[i + 2];
      if (!byMat.has(m)) byMat.set(m, []);
      byMat.get(m).push(g, t);
    }
    out[key] = [];
    for (const [mat, refs] of byMat) {
      const nTri = refs.length / 2;
      const pos = new Float32Array(nTri * 9), nor = new Float32Array(nTri * 9);
      for (let i = 0; i < refs.length; i += 2) {
        const g = refs[i], t = refs[i + 1], o = (i / 2) * 9;
        const gp = g.attributes.position, gn = g.attributes.normal;
        for (let k = 0; k < 3; k++) {
          pos[o + k * 3] = gp.getX(t + k); pos[o + k * 3 + 1] = gp.getY(t + k); pos[o + k * 3 + 2] = gp.getZ(t + k);
          if (gn) { nor[o + k * 3] = gn.getX(t + k); nor[o + k * 3 + 1] = gn.getY(t + k); nor[o + k * 3 + 2] = gn.getZ(t + k); }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      const side = key.endsWith('L') ? 'L' : 'R', sx = side === 'L' ? -1 : 1;
      if (key.startsWith('sh') || key.startsWith('el')) {
        const s0 = sh(sx);
        geo.translate(-s0.x, -s0.y, -s0.z);
        geo.applyQuaternion(rot[side]);
        // Gerüstschulter sitzt bei ±0,23 — leicht nach außen, damit die Arme frei hängen
        geo.translate(sx * 0.02, 0, 0);
        if (key.startsWith('el')) geo.translate(0, 0.3, 0);
      } else if (key.startsWith('hip')) geo.translate(-0.1 * sx, -0.93, 0);
      else if (key.startsWith('kn')) geo.translate(-0.1 * sx, -0.48, 0);
      else if (key === 'neck') geo.translate(-NECK.x, -NECK.y, -NECK.z);
      else geo.translate(-BODY.x, -BODY.y, -BODY.z);
      if (!gnHas(refs)) geo.computeVertexNormals();
      out[key].push([geo, mat]);
    }
  }
  return out;
}
const gnHas = (refs) => !!refs[0]?.attributes.normal;

// Die belebte Halle: Gerät, Arbeiter, Drohne, Kran. layout(S, ship) rückt
// alles an die aktuelle Plattform, update(dt, t) bewegt es.
function buildLife(scene, reduceMotion, withStage = true) {
  const root = new THREE.Group(); scene.add(root);
  const crew = [];
  for (let i = 0; i < 8; i++) { const w = worker(i); root.add(w.root); crew.push(w); }
  // Gerät, Schlepper, Drohne, Schweißfunken und Kran gehören zur gebauten
  // Halle. In der echten Halle wären sie Selbstgebautes und blieben verborgen;
  // sie entstehen erst, wenn die gebaute Halle wirklich gebraucht wird.
  let props = null, tugV = null, dr = null, welder = null, welder2 = null;
  let crane = null, beam = null, trolley = null, rope = null, hook = null;
  let L = null; // aktuelle Anordnung
  // Gerät des Wartungsplatzes (setBlocks, vor layout): je Platz ein Rechteck,
  // dazu der Rumpf (hull), damit der Umweg nicht unter ihn führt
  let blocks = [], hull = null;
  const v = new THREE.Vector3();
  function addStage() {
    if (props) return;
    props = {
      crates: crateStack(), crates2: crateStack(), tanks: fuelTanks(), bench: workbench(), bench2: workbench(),
      cart: toolCart(), stair: boardingStair(), barrels: barrels(), spool: cableSpool(), barrels2: barrels(),
    };
    for (const p of Object.values(props)) root.add(p);
    tugV = tug(); root.add(tugV);
    welder = sparks(); root.add(welder.pts); root.add(welder.flash);
    welder2 = sparks(40); root.add(welder2.pts); root.add(welder2.flash);
    dr = drone(); root.add(dr.g);
    // Portalkran an der Decke: Träger fährt quer, Haken hängt am Seil
    crane = new THREE.Group();
    beam = mesh(new THREE.BoxGeometry(1, 1.2, 1), M.yellow); crane.add(beam);
    trolley = mesh(new THREE.BoxGeometry(1.6, 0.8, 1.6), M.dark); crane.add(trolley);
    rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), M.rubber); crane.add(rope);
    hook = mesh(new THREE.TorusGeometry(0.3, 0.08, 8, 16, Math.PI * 1.4), M.steel); crane.add(hook);
    root.add(crane);
    if (L) layout(L.S, L.ship);
  }
  if (withStage) addStage();

  function layout(S, ship) {
    const R = PAD_R * S;           // Plattformrand in Metern
    const D = DOOR_ANGLE;          // Torrichtung
    const ring = R + 3;            // Laufweg um die Plattform
    const place = (o, r, a, face = a + Math.PI) => { o.position.copy(polar(r, a)); o.rotation.y = face; };
    const halfW = ship ? Math.min(ship.halfW + 1.5, R - 1.5) : R * 0.5;
    if (props) {
      // Gerät auf die linke und hintere Seite, damit es dem Startblick
      // (vorn rechts) nicht vor das Schiff rückt.
      place(props.crates, R + 6, D + 0.9);
      place(props.crates2, R + 8, D - 1.1);
      place(props.tanks, R + 6.5, D + 1.6);
      place(props.bench, R + 5, D - 0.55);
      place(props.bench2, R + 5.5, D + 2.3);
      place(props.cart, R + 4, D - 0.3);
      place(props.barrels, R + 7, D - 1.7);
      place(props.barrels2, R + 5, D + 0.35);
      place(props.spool, R + 4.5, D + 1.25);
      // Treppe steht am Schiff, auf der Plattform, quer zur Bordwand
      props.stair.position.set(-halfW, 0.3, ship ? ship.len * 0.1 : 0);
      props.stair.rotation.y = -Math.PI / 2;
      // Die Bordtreppe stand neben jedem Schiff, ohne zu dessen Einstieg zu
      // passen — eher störend als belebend.
      props.stair.visible = false;
      props.bench.updateMatrixWorld(); props.bench2.updateMatrixWorld();
    }
    const benchPos = (b, side) => b.localToWorld(new THREE.Vector3(side, 0, 0.9));
    L = {
      S, R, ring, ship,
      // Rundweg um die Plattform, mit Abstecher zum Tor, um das Gerät herum
      loop: pathOf(detour([0, 1, 2, 3, 4, 5, 6, 7].map((i) => polar(ring, D + (i / 8) * Math.PI * 2 + 0.2)), blocks, hull)),
      doorRun: pathOf(detour([polar(ring, D + 0.25), polar(HALL_R * S * 0.85, D + 0.12), polar(HALL_R * S * 0.85, D - 0.12), polar(ring, D - 0.25), polar(R + 5.5, D - 0.9)], blocks, hull)),
      cartRun: pathOf(detour([polar(R + 2, D - 0.2), polar(R + 2, D + 1.2), polar(R + 4, D + 1.8), polar(R + 4, D - 0.6)], blocks, hull)),
      tugRun: pathOf([0, 1, 2, 3, 4, 5].map((i) => polar(R + 10 + S * 2, D + 0.5 + (i / 6) * Math.PI * 2))),
      weldAt: props ? benchPos(props.bench, 0.3) : null,
      weldAt2: props ? benchPos(props.bench2, -0.3) : null,
      shipTop: ship ? ship.height + 0.3 : 3,
      shipLen: ship ? ship.len : 10,
      shipHalfW: halfW,
    };
    // Kran über die ganze Halle
    if (crane) {
      beam.scale.set(HALL_R * S * 1.8, 1, 1);
      crane.position.y = HALL_H * S - 3;
    }
    if (rig) { rigLayout(); relay = false; }
  }

  // Echte Hangar-Crew (Modell aus scripts/build-hangar-assets.mjs): die Figur
  // kommt als starre Teile ohne Skelett. Sie wird hier einmal in Glieder
  // zerlegt (Rumpf, Kopf, Ober-/Unterarm, Ober-/Unterschenkel) und auf das
  // Gelenkgerüst der gebauten Arbeiter gehängt — so laufen, schweißen und
  // hämmern echte Figuren mit denselben Bewegungen.
  let rigged = false;
  // Leistungsstufe: Schatten der Crew (nur hoch) und wie viele gehen
  let castOn = true, count = crew.length;
  function setShadows(on) {
    castOn = on;
    root.traverse((n) => { if (n.userData.crewPart) n.castShadow = on; });
    rig?.setShadows(on);
  }
  function setCount(n) {
    count = Math.min(n, crew.length);
    crew.forEach((w, i) => { w.root.visible = i < count; });
    rig?.setCount(count);
  }
  // Crew mit Skelett und Spielanimationen (assets/hangar-crew.js): ersetzt
  // die gebauten Arbeiter ganz. Sie bekommt Gerät, Rumpf, Arbeitsplätze, Feld
  // und Fahrwerk (setBlocks, layout); ihre Figuren hängen direkt an root, so
  // fahren sie mit dem Aufzug, dunkeln im Schacht ab und zählen fürs Hologramm.
  // relay: Plätze neu (setBlocks ohne folgendes layout, etwa nach dem
  // Wachsen der Halle), die Crew ordnet sich im nächsten Bild neu
  let rig = null, places = null, relay = false;
  function useRig(r) {
    for (const w of crew) root.remove(w.root);
    rig = r;
    for (const o of r.roots) root.add(o);
    r.setShadows(castOn); r.setCount(count);
    rigged = true;
    if (L) rigLayout();
  }
  let spotsSeen = false;
  function rigLayout() {
    // kommen die Plätze des Wartungsplatzes zum ersten Mal, steht die Crew
    // gleich dort (mit dem Gerät), statt quer durch die Halle hinzugehen
    const first = !spotsSeen && !!places?.spots?.length;
    if (first) spotsSeen = true;
    rig.layout({
      ship: L.ship ?? { len: 10, halfW: 4, height: 3 }, shipYaw: SHIP_YAW, hull, visible: root.visible, snap: first,
      blocks: (places?.boxes ?? blocks).map((r) => ({ x: r.x, z: r.z, ex: r.ex + CREW_GAP, ez: r.ez + CREW_GAP })),
      stations: places?.spots ?? [], field: places?.field ?? null, feet: L.ship?.feet ?? [],
    });
  }
  // Die echte Figur als EIN Mesh je Arbeiter: Die Gelenke des Gerüsts sind
  // seine Knochen, jedes Dreieck hängt mit Gewicht 1 an seinem Glied, und
  // Farbe, Rauheit, Metall und Leuchten der sieben Spielmaterialien stehen
  // je Ecke (crewGeometry, crewShader). Bis 2026-10-15 war jedes Glied je
  // Material ein eigenes Mesh: 256 Zeichenaufrufe je Durchgang (Bild,
  // Umgebungsverdeckung, zwei Schattenkarten), gut die Hälfte des Bildes.
  // Jetzt 8, bei gleichem Bild. setCrew baut verborgen, showCrew tauscht,
  // wenn die Programme übersetzt sind (prepare).
  let crewMeshes = [];
  // in drei Zügen (Gliedern, Zusammenlegen, Arbeiter), dazwischen der Browser
  async function setCrew(model) {
    const segs = await rigCrew(model, slicer(12, nextTask));
    await nextTask();
    const geo = crewGeometry(segs);
    await nextTask();
    const base = Object.values(segs).flat()[0]?.[1];
    if (!geo || !base) return;
    crewMeshes = crew.map((w, i) => {
      // eigenes Material je Arbeiter (gleiches Programm): Wer mit dem
      // Aufzug in den Schacht fährt, dunkelt allein ab
      const mat = crewMaterial(base);
      const bones = CREW_JOINTS.map((k) => w[k]);
      const m = new THREE.SkinnedMesh(geo, mat);
      m.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
      // feste Hülle um die stehende Figur samt ausgestreckter Arme
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.4);
      m.castShadow = castOn; m.receiveShadow = true;
      m.userData.crewPart = true;
      m.visible = false;
      w.root.add(m);
      w.root.userData.mats = [mat];
      // leicht unterschiedliche Statur, damit es keine Klonarmee wird
      w.root.scale.setScalar(0.95 + ((i * 37) % 9) / 100);
      return m;
    });
  }
  function showCrew() {
    if (!crewMeshes.length) return;
    crew.forEach((w, i) => {
      // die eigenen Grundkörper weichen, Werkzeug in der Hand bleibt
      w.root.traverse((n) => {
        if (!n.isMesh || n === crewMeshes[i]) return;
        let p = n.parent, inHand = false;
        while (p) { if (p === w.hand) { inHand = true; break; } p = p.parent; }
        if (!inHand) n.visible = false;
      });
      crewMeshes[i].visible = true;
    });
    rigged = true;
  }

  // Rollen der acht Arbeiter. Ohne das Gerät der gebauten Halle schweißt und
  // hämmert niemand ins Leere: wer dort an Werkbank oder Kisten arbeitete,
  // steht mit dem Tablet am Schiff oder geht mit um.
  const roles = ['loop', 'loop', 'door', 'weld', 'push', 'tablet', 'weld2', 'hammer'];
  const bareRoles = ['loop', 'loop', 'door', 'tablet', 'push', 'tablet', 'tablet', 'loop'];
  const tabletAt = [0, 0, 0, -0.95, 0, 0.35, 1.55, 0];
  const offs = [0, 0.5, 0, 0, 0, 0, 0, 0.25];
  const tmp = new THREE.Vector3();

  // hold: Der Aufzug fährt. Wer geht, bleibt stehen, bis er wieder oben
  // ist: auf dem Feld fährt man still mit, daneben läuft niemand in den
  // offenen Schacht. Die Wege laufen deshalb auf einer eigenen Uhr.
  let walkT = 0;
  function update(dt, t, hold = false) {
    if (!L) return;
    if (rig) {
      if (relay && L) { relay = false; rigLayout(); }
      rig.update(dt, t, hold);
      return;
    }
    if (!hold) walkT += dt;
    crew.forEach((w, i) => {
      if (i >= count) return;
      const role = (props ? roles : bareRoles)[i];
      const speed = 1.35;
      if (role === 'loop' || role === 'door' || role === 'push') {
        const p = role === 'loop' ? L.loop : role === 'door' ? L.doorRun : L.cartRun;
        const sp = role === 'push' ? 0.9 : speed;
        const d = reduceMotion ? p.total * (offs[i] + i * 0.13) : walkT * sp + p.total * (offs[i] + i * 0.13);
        const yaw = p.at(d, tmp);
        w.root.position.copy(tmp); w.root.rotation.y = yaw;
        if (reduceMotion || hold) poseStand(w); else poseWalk(w, d * 3.2, role === 'push' ? 0.7 : 1);
        if (role === 'push' && props?.cart.visible) {
          w.shL.rotation.x = w.shR.rotation.x = -1.2; w.elL.rotation.x = w.elR.rotation.x = -0.3;
          props.cart.position.copy(tmp).add(v.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(0.9));
          props.cart.rotation.y = yaw + Math.PI / 2;
        }
        // Wer die Plattform betritt, wird außen herum gelenkt (Abstand zum Rumpf)
      } else if (role === 'weld' || role === 'weld2') {
        const at = role === 'weld' ? L.weldAt : L.weldAt2;
        const bench = role === 'weld' ? props.bench : props.bench2;
        w.root.position.copy(at); w.root.rotation.y = bench.rotation.y + Math.PI;
        poseKneel(w);
        w.shR.rotation.x = -1.3; w.elR.rotation.x = -0.4;
        w.shL.rotation.x = -0.9; w.elL.rotation.x = -0.8;
        const sp = role === 'weld' ? welder : welder2;
        w.root.updateMatrixWorld();
        w.hand.getWorldPosition(sp.pts.position);
        sp.flash.position.copy(sp.pts.position);
        // schweißt in Schüben, nicht ununterbrochen
        const on = !reduceMotion && Math.sin(t * (role === 'weld' ? 0.9 : 1.3) + i) > -0.2;
        sp.update(Math.min(dt, 0.05), on);
      } else if (role === 'tablet') {
        // steht am Bug, schaut abwechselnd aufs Tablet und zum Schiff
        w.root.position.copy(clearOf(polar(L.R + 1.5, DOOR_ANGLE + Math.PI + SHIP_YAW + (props ? 0.35 : tabletAt[i])), blocks));
        w.root.lookAt(0, 0, 0);
        poseStand(w);
        w.shR.rotation.x = -0.9; w.elR.rotation.x = -0.9; w.shL.rotation.x = -0.7; w.elL.rotation.x = -1.0;
        w.neck.rotation.x = reduceMotion ? 0.4 : 0.25 + 0.25 * Math.sin(t * 0.4);
        w.neck.rotation.y = reduceMotion ? 0 : 0.4 * Math.sin(t * 0.23);
      } else if (role === 'hammer') {
        w.root.position.copy(props.crates.position).add(v.set(Math.sin(props.crates.rotation.y), 0, Math.cos(props.crates.rotation.y)).multiplyScalar(-1.2));
        w.root.rotation.y = props.crates.rotation.y;
        poseStand(w);
        w.body.rotation.x = 0.35; w.hipL.rotation.x = w.hipR.rotation.x = -0.3; w.knL.rotation.x = w.knR.rotation.x = 0.5; w.body.position.y = 0.88;
        const k = reduceMotion ? 0 : Math.pow(Math.max(0, Math.sin(t * 3.0)), 3);
        w.shR.rotation.x = -2.2 + k * 1.4; w.elR.rotation.x = -0.6;
        w.shL.rotation.x = -0.8;
      }
    });
    if (!props) return;
    // Schlepper
    const td = reduceMotion ? 0 : t * 2.4;
    const yaw = L.tugRun.at(td, tmp);
    tugV.position.copy(tmp); tugV.rotation.y = yaw;
    tugV.userData.beacon.material.color.setHex(Math.sin(t * 8) > 0 ? 0xff8a1f : 0x331a05);
    // Drohne: Kreisbahn über dem Rumpf, tastet ihn ab
    const da = reduceMotion ? 0.8 : t * 0.25;
    const dr0 = Math.max(L.shipLen * 0.45, 4);
    dr.g.position.set(Math.sin(da) * dr0, L.shipTop + 1.5 + (reduceMotion ? 0 : Math.sin(t * 1.3) * 0.3), Math.cos(da) * dr0);
    dr.g.rotation.y = da + Math.PI / 2;
    dr.rotors.forEach((r) => { r.rotation.y += dt * 60; });
    dr.blink.visible = Math.sin(t * 6) > 0.6;
    const sh = L.shipTop + 1.5;
    dr.scan.scale.set(sh * 0.35, sh, sh * 0.35);
    dr.scan.position.y = -sh / 2;
    dr.scan.material.opacity = reduceMotion ? 0.02 : 0.012 + 0.014 * (0.5 + 0.5 * Math.sin(t * 2));
    // Kran fährt langsam hin und her, Haken pendelt sanft
    const cz = reduceMotion ? 0 : Math.sin(t * 0.05) * HALL_R * L.S * 0.6;
    crane.children[0].position.set(0, 0, cz);
    const tx = reduceMotion ? 0 : Math.sin(t * 0.08) * HALL_R * L.S * 0.5;
    trolley.position.set(tx, -0.9, cz);
    // kurzes Seil: der Haken hängt hoch, nie quer durchs Bild vor dem Schiff
    const ropeLen = Math.min(4 * L.S, Math.max(2, (HALL_H * L.S - 3) - L.shipTop - 4));
    rope.scale.y = ropeLen; rope.position.set(tx, -1.2 - ropeLen / 2, cz);
    hook.position.set(tx + (reduceMotion ? 0 : Math.sin(t * 0.7) * 0.15), -1.4 - ropeLen, cz);
  }

  // Rechtecke in Weltmetern ({ x, z, ex, ez }); mit Abstand für Schultern.
  // Überlappende fasst es zu einem zusammen, sonst läge die Ecke des einen
  // im anderen. Gilt ab dem nächsten layout.
  function setBlocks(list, under = null, crewAt = null) {
    hull = under; places = crewAt; relay = !!rig;
    const rs = list.map((r) => [r.x - r.ex - CREW_GAP, r.x + r.ex + CREW_GAP, r.z - r.ez - CREW_GAP, r.z + r.ez + CREW_GAP]);
    const meet = (a, b) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    for (let merged = true; merged;) {
      merged = false;
      for (let i = 0; i < rs.length && !merged; i++) for (let j = i + 1; j < rs.length && !merged; j++) {
        if (!meet(rs[i], rs[j])) continue;
        const a = rs[i], b = rs[j];
        rs[i] = [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3])];
        rs.splice(j, 1);
        merged = true;
      }
    }
    blocks = rs.map(([x0, x1, z0, z1]) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, ex: (x1 - x0) / 2, ez: (z1 - z0) / 2 }));
  }

  return { layout, update, root, setCrew, showCrew, crewMeshes: () => crewMeshes, addStage, setShadows, setCount, isRigged: () => rigged, setBlocks, useRig, rig: () => rig };
}

// Gelenke des Arbeitergerüsts in der Folge der Knochen (worker(), rigCrew())
const CREW_JOINTS = ['body', 'neck', 'shL', 'elL', 'shR', 'elR', 'hipL', 'knL', 'hipR', 'knR'];
// Alle Glieder in eine Geometrie (geteilt von allen Arbeitern): Lage und
// Normale im Raum ihres Gelenks, Knochen = Gelenk, dazu je Ecke die Werte
// ihres Materials aus dem Spiel (Farbe linear, Rauheit, Metall, Leuchten).
function crewGeometry(segs) {
  let n = 0;
  for (const parts of Object.values(segs)) for (const [g] of parts) n += g.attributes.position.count;
  if (!n) return null;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const pbr = new Float32Array(n * 2), emi = new Float32Array(n * 3);
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  let o = 0;
  for (const [key, parts] of Object.entries(segs)) {
    const j = CREW_JOINTS.indexOf(key);
    if (j < 0) continue;
    for (const [g, m] of parts) {
      const P = g.attributes.position, N = g.attributes.normal;
      const e = (m.emissive ?? new THREE.Color(0)).clone().multiplyScalar(m.emissiveIntensity ?? 1);
      for (let v = 0; v < P.count; v++, o++) {
        pos[o * 3] = P.getX(v); pos[o * 3 + 1] = P.getY(v); pos[o * 3 + 2] = P.getZ(v);
        nor[o * 3] = N.getX(v); nor[o * 3 + 1] = N.getY(v); nor[o * 3 + 2] = N.getZ(v);
        col[o * 3] = m.color.r; col[o * 3 + 1] = m.color.g; col[o * 3 + 2] = m.color.b;
        pbr[o * 2] = m.roughness ?? 1; pbr[o * 2 + 1] = m.metalness ?? 0;
        emi[o * 3] = e.r; emi[o * 3 + 1] = e.g; emi[o * 3 + 2] = e.b;
        si[o * 4] = j; sw[o * 4] = 1;
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, o * 3), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, o * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col.subarray(0, o * 3), 3));
  geo.setAttribute('crewPbr', new THREE.BufferAttribute(pbr.subarray(0, o * 2), 2));
  geo.setAttribute('crewE', new THREE.BufferAttribute(emi.subarray(0, o * 3), 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si.subarray(0, o * 4), 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw.subarray(0, o * 4), 4));
  return geo;
}
const crewShader = (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 crewPbr;\nattribute vec3 crewE;\nvarying vec2 vCrewPbr;\nvarying vec3 vCrewE;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvCrewPbr = crewPbr; vCrewE = crewE;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vCrewPbr;\nvarying vec3 vCrewE;')
    .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = vCrewE;')
    .replace('#include <roughnessmap_fragment>', THREE.ShaderChunk.roughnessmap_fragment.replace('= roughness;', '= vCrewPbr.x;'))
    .replace('#include <metalnessmap_fragment>', THREE.ShaderChunk.metalnessmap_fragment.replace('= metalness;', '= vCrewPbr.y;'));
};
// Ein Material für die ganze Figur: Farbe aus den Ecken (mal Weiß, beim
// Abdunkeln im Schacht mal f), Rauheit, Metall und Leuchten aus den Ecken
function crewMaterial(base) {
  const m = base.clone();
  m.name = 'crew';
  m.vertexColors = true;
  m.color.set(0xffffff);
  m.roughness = 1; m.metalness = 1;
  m.onBeforeCompile = crewShader;
  return m;
}

// Bringt den Wert vom Rang r (aufsteigend) in a[lo..hi] an die Stelle r,
// kleinere davor, größere dahinter (Hoare-Teilung, Pivot Median aus drei)
function selectRank(a, r, lo, hi) {
  while (lo < hi) {
    const m = (lo + hi) >> 1, x0 = a[lo], x1 = a[m], x2 = a[hi];
    const x = x0 < x1 ? (x1 < x2 ? x1 : x0 < x2 ? x2 : x0) : (x0 < x2 ? x0 : x1 < x2 ? x2 : x1);
    let i = lo, j = hi;
    while (i <= j) {
      while (a[i] < x) i++;
      while (x < a[j]) j--;
      if (i <= j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; }
    }
    if (r <= j) hi = j;
    else if (r >= i) lo = i;
    else return;
  }
}

// Hüllquader ohne Ausreißer: manche Modelle tragen einzelne Splitter weit
// abseits des Rumpfs (Exportreste). Ein strenger Quader liesse das Schiff
// darum über der Plattform schweben; gezählt wird deshalb vom 0,5. bis zum
// 99,5. Perzentil je Achse. Mit pause in Häppchen (slicer).
// box.hull reicht von dort weiter nach außen, solange die Stichprobe ohne
// Lücke über HULL_GAP weiterläuft: Die Perzentile schneiden sonst, was
// wenige Ecken hat und doch am Rumpf hängt (Brückenturm der Idris 11 m,
// Flügelspitzen von 122 der 231 Schiffe über 3 m). Splitter liegen mit
// Lücke davor (Innenteil der 325a 33 m neben dem Rumpf).
const HULL_GAP = 3;
async function robustBox(root, pause = noPause, unlean = null) {
  // Stichprobe je Teil wie gehabt; sortiert wird in typisierten Feldern ohne
  // Vergleichsfunktion (beim Gladius gut 0,4 s weniger beim Einfahren).
  const parts = [], v = new THREE.Vector3();
  let cap = 0;
  root.traverse((n) => {
    const pos = n.isMesh && n.geometry.attributes.position;
    if (!pos) return;
    const step = Math.max(1, Math.floor(pos.count / 40000));
    parts.push([n, pos, step]);
    cap += Math.ceil(pos.count / step);
  });
  if (!cap) return new THREE.Box3().setFromObject(root);
  const xs = new Float64Array(cap), ys = new Float64Array(cap), zs = new Float64Array(cap);
  const us = unlean ? new Float64Array(cap) : null;
  let k = 0;
  for (const [n, pos, step] of parts) {
    await pause();
    for (let i = 0; i < pos.count; i += step) {
      if (!(k & 16383)) await pause();
      v.fromBufferAttribute(pos, i).applyMatrix4(n.matrixWorld);
      xs[k] = v.x; ys[k] = v.y; zs[k] = v.z;
      if (us) us[k] = v.applyQuaternion(unlean).y;
      k++;
    }
  }
  // Nur die beiden Ränge, nicht ganz sortiert (selectRank): dieselben Werte,
  // beim Schiff 1,7 Mio. Ecken je Achse in einem Bruchteil der Zeit. Für
  // box.hull nur die Ränder davor und dahinter (je 0,5 %) sortiert
  const q = (a, hull) => {
    const lo = Math.floor(k * 0.005), hi = Math.ceil(k * 0.995) - 1;
    selectRank(a, lo, 0, k - 1);
    selectRank(a, hi, lo, k - 1);
    if (!hull) return [a[lo], a[hi]];
    const below = a.subarray(0, lo).sort(), above = a.subarray(hi + 1, k).sort();
    let l = a[lo], h = a[hi];
    for (let i = below.length - 1; i >= 0 && l - below[i] <= HULL_GAP; i--) l = below[i];
    for (let i = 0; i < above.length && above[i] - h <= HULL_GAP; i++) h = above[i];
    return [a[lo], a[hi], l, h];
  };
  await pause();
  const [x0, x1, hx0, hx1] = q(xs, true);
  await pause();
  const [y0, y1, hy0, hy1] = q(ys, true);
  await pause();
  const [z0, z1, hz0, hz1] = q(zs, true);
  const box = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  box.hull = new THREE.Box3(new THREE.Vector3(hx0, hy0, hz0), new THREE.Vector3(hx1, hy1, hz1));
  // Höhenbereich ohne die Neigung auf dem Fahrwerk (Lack im Objektraum, showShip)
  if (us) { await pause(); box.upright = q(us); }
  return box;
}

// Lack des Spiels auf Metall und Rauheit (PC-Lauf „Hangar-Landung“,
// 27.10.2026). Die Palette des Spiels arbeitet mit Glanzfarbe: tint ist die
// Diffusfarbe, specular die Glanzfarbe (Lack um 59, also rund 4 %; Metall hat
// Tönung 0 und eine helle Glanzfarbe), gloss die Glätte 0–255, Farben als
// #rrggbb wie finish in ship-paints.json und in den Lack-Bauplänen. Mit tint
// als Grundfarbe und metallic 0 wird jedes Metall schwarz (Corsair,
// Freelancer, Railen, die Chromlacke).
// Umrechnung wie für KHR_materials_pbrSpecularGlossiness üblich: metallic aus
// der Helligkeit von Diffus- und Glanzfarbe, Grundfarbe dazwischen gemischt,
// Rauheit 1 − Glätte. color linear [r, g, b]; ohne specular Lack (59),
// roughness null ohne gloss.
// Nichtmetall bis Glanzfarbe 100 (DIEL_MAX): Lack liegt um 59, also linear
// 0,0437 und knapp über den 4 %, mit denen die Umrechnung rechnet. Bei
// dunkler Tönung hat ihre Gleichung dann zwei Lösungen und nimmt die mit
// Metall (Corsair-Grau #3b3b3b: 0,23, Polaris: 0,67, jeder dunkle Lack über
// 0,5; Befund PC 27.10.2026). Gleich aussehen würden beide nur ohne Bild;
// mit Farbbild schwankte die Glanzfarbe mit dem Bild. Von 100 bis 155
// (METAL_MIN, Corsair-Stahl #9b9b9b) blendet das Metall weich ein, damit
// eine Glanzfarbe knapp über 100 nicht auf einmal fast ganz Metall ist
// (dunkle Tönung bei 101: 0,91; rund 430 Lackfarben liegen dazwischen).
// Dieselbe Rechnung nimmt der Bau (scripts/build-hangar-assets.mjs) für die
// Serienpalette im GLB, der Viewer für jede Lackierung, auch die ab Werk
// (dressTextured rechnet sie aus extras.palette nach).
// Farbige Glanzfarbe ist immer Metall: Nichtmetalle spiegeln farblos, nur
// Metall färbt seinen Glanz (Purple Haze #412686, Fortuna #354b35, Disco).
// Diese liegen oft unter DIEL_MAX und blieben mit Tönung 0 schwarz (PC-Lauf
// „Hangar-Lack“, 29.10.2026: 22 der 53 ganz schwarzen Lacke). Ab einer
// Sättigung (linear, (max − min) / max) von SAT_MIN blendet das Metall wie
// über der Helligkeit weich ein, ab SAT_FULL gilt die Gleichung ganz. In
// den Daten ist Lack-Glanz grau (5 403 dunkle Kanäle bei Sättigung 0, 36
// zwischen 0,1 und 0,3), farbiger fast immer über 0,5. Fast schwarz ist der
// Farbton nur Rundung (#000001 hätte Sättigung 1): Die Sättigung zählt erst
// ab hellstem Kanal #080808 und ganz ab #181818; der dunkelste farbige Glanz
// in den Daten hat #1c (Wolf #0a101c, Spirit Ruby #0e162a, gleich hoch
// gesetzt würde die Schwelle diese wieder schwarz machen).
const HEX6 = /^#[0-9a-f]{6}$/i;
export function palettePbr(tint, specular, gloss) {
  const lin = (h) => [1, 3, 5].map((i) => {
    const s = parseInt(h.slice(i, i + 2), 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const DIEL = 0.04, EPS = 1e-6, clamp = (v) => Math.min(1, Math.max(0, v));
  const lum = (c) => Math.sqrt(0.299 * c[0] ** 2 + 0.587 * c[1] ** 2 + 0.114 * c[2] ** 2);
  const DIEL_MAX = lum(lin('#646464')), METAL_MIN = lum(lin('#9b9b9b')), SAT_MIN = 0.3, SAT_FULL = 0.5;
  const HUE_MIN = lin('#080808')[0], HUE_FULL = lin('#181818')[0];
  const d = lin(tint), s = lin(specular ?? '#3b3b3b');
  const top = Math.max(...s), keep = 1 - top, ls = lum(s);
  const sat = top > EPS ? (top - Math.min(...s)) / top : 0;
  const hue = clamp((sat - SAT_MIN) / (SAT_FULL - SAT_MIN)) * clamp((top - HUE_MIN) / (HUE_FULL - HUE_MIN));
  const t = Math.max(clamp((ls - DIEL_MAX) / (METAL_MIN - DIEL_MAX)), hue);
  let metal = 0;
  if (t > 0) {
    const b = (lum(d) * keep) / (1 - DIEL) + ls - 2 * DIEL, c = DIEL - ls;
    metal = clamp((-b + Math.sqrt(Math.max(b * b - 4 * DIEL * c, 0))) / (2 * DIEL)) * t * t * (3 - 2 * t);
  }
  const color = d.map((v, i) => {
    const fromD = (v * keep) / (1 - DIEL) / Math.max(1 - metal, EPS);
    const fromS = (s[i] - DIEL * (1 - metal)) / Math.max(metal, EPS);
    return clamp(fromD + (fromS - fromD) * metal * metal);
  });
  return { color, metalness: metal, roughness: Number.isFinite(gloss) ? clamp(1 - gloss / 255) : null };
}

// Glätte des Lacks wie im Spiel (Krisz 29.10.2026 zur Polaris: „nicht so
// dunkel und shiny“). Das Spiel multipliziert die Glätte des Kanals (gloss)
// mit der Glätte der Materialkarte; glTF und three.js multiplizieren die
// Rauheiten. Mit roughness = 1 − gloss/255 als Faktor über der Rauheitskarte
// (G, aus der Glätte des Spiels) wurde jeder Lack fast zum Spiegel: Polaris
// Glätte 210 auf einer Karte mit Rauheit 0,2 ergab 0,036 statt 0,34.
// Ausgeglichen also 1 − (1 − r)(1 − t) = mix(t, 1, r), r die Rauheit der
// Palette. Nur mit echter Karte; ohne sie gilt r allein, wie bisher.
export function paletteGloss(m) {
  if (m.userData.paletteGloss) return;
  m.userData.paletteGloss = true;
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
#ifdef USE_ROUGHNESSMAP
  roughnessFactor = mix( texelRoughness.g, 1.0, roughness );
#endif`);
  };
  m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + '|palgloss';
}

// Untergrenze der Grundfarbe (Krisz 29.10.2026 zur Polaris: „nicht so
// dunkel“). Der Rohexport backt bei vielen Schichtmaterialien die Tönung in
// die Farbkarte und setzt sie zusätzlich als Grundfarbe. Die Polaris trug auf
// gut einem Viertel ihrer Dreiecke (Paint_Glossy_Dark, Paint_Matte_Dark) eine
// Karte mit demselben Muster wie ihr Lack, aber auf 5 % abgedunkelt, und dazu
// die Tönung 0,023: im Mittel 0,00005, schwärzer als jeder Lack. Über alle
// Schiffe liegen 18 % der Dreiecke so doppelt dunkel. Dunkelste Lacke und
// Kunststoffe liegen bei 0,02 bis 0,04. Darum: Ist das Mittel aus Farbkarte
// (albT, beim Laden gemessen, embeddedImages) mal Grundfarbe kleiner als
// ALB_MIN, wird die Grundfarbe so weit angehoben, dass es ALB_MIN ist. Muster
// und Farbton bleiben, alles darüber bleibt, wie es war. Nur Nichtmetall,
// undurchsichtig. ALB_MIN ist rund #2b2b2b, die Serienfarbe der Polaris.
// col: die Farbe, die gesetzt wird (paint() setzt die ungedimmte).
// true, wenn angehoben.
export const ALB_MIN = 0.025;
export function albedoFloor(m, col = m.color) {
  const T = m.userData.albT;
  if (T == null || m.metalness >= 0.5) return false;
  const f = Math.max(col.r, col.g, col.b);
  if (f * T >= ALB_MIN) return false;
  if (f > 1e-4) col.multiplyScalar(ALB_MIN / (f * T));
  else col.setScalar(ALB_MIN / T);
  return true;
}

// Schadensnetze (Krisz 29.10.2026: „starlancer tac und max sind verglitched“,
// Railen „innen“, Polaris „so dunkel“). Unter dem Rumpf liegt das Innere, das
// das Spiel erst zeigt, wo Treffer den Rumpf aufreißen (Damage_Internal_*,
// damage_structure, Ext_Damage_Pom …). Unbeschädigt bleibt es verdeckt; hier
// stach es fleckig durch den Lack, bei der Polaris über einem Sechstel der
// Dreiecke. Lackmaterialien, die nur so heißen (paint_grey_nodamage,
// metal_engines_damageable, Paint_Damaged_Atlas der Ursa), bleiben.
export const isDamageMesh = (name) => /damage/i.test(name || '') && !/nodamage|damageable|damaged/i.test(name);

// Was der Viewer nach dem Materialnamen nie zeichnet, und warum:
// 'pom' — POM-Decals sind im Spiel reine Relief-Schichten über dem Rumpf
// (Nieten, Plattenkanten), deren Farbbild nie sichtbar ist. Als eigene
// Fläche gezeichnet, liegen sie als weiße Splitter auf dem Lack.
// 'damage' — Schadensnetze (isDamageMesh).
// 'grid' — Platzhalterwand aus dem Rohbau des Spiels (Raster grau/pink,
// 2,3 × 2,5 m): Bei 100i, 125a, 135c und Hull C ragt sie hinter der Haube
// senkrecht aus dem Rumpf (Krisz 30.10.2026 mit Bild der 100i: „?“).
// verify-hangar-lage misst mit derselben Regel.
export const hiddenMaterial = (name) => (/(^|_)pom(_|$)|pom_?decal/i.test(name || '') ? 'pom' : isDamageMesh(name) ? 'damage' : /^template_int_a_mtl_grid_/i.test(name || '') ? 'grid' : null);

// Aufstand auf dem Fahrwerk (PC-Lauf „Hangar-Flotte“, Krisz 24.10.2026:
// „alle schiffe korrekt auf dem boden … mit deren landinggear“). contacts
// sind die tiefsten Punkte der Räder, Füße und Kufen im Raum der Webdatei
// (glTF, Y oben, Meter), ihre Höhe kommt aus der Feder des Spiels.
// gearPlane legt die Ebene durch sie (kleinste Quadrate, bei drei Punkten
// genau), standOn dreht sie mit lean waagerecht; ihre Höhe danach ist der
// Boden. Ohne Fahrwerk im Spiel nennt gear nur ground (den tiefsten Punkt
// der Datei), das Schiff steht dann waagrecht darauf. null: weniger als drei
// Punkte, alle auf einer Linie oder steiler als GEAR_TILT_MAX (ein
// Lesefehler: die steilsten Fahrwerke im Spiel sind Hoverquad mit 12,4 Grad
// und Wolf mit 10,6 Grad). Dann bleibt der tiefste Punkt des Hüllquaders
// der Boden. scripts/verify-hangar-gear.mjs prüft mit gearPlane aus dist/.
export const GEAR_TILT_MAX = 15;
export function gearPlane(contacts) {
  const pts = (contacts ?? []).filter((p) => p?.length === 3 && p.every(Number.isFinite));
  if (pts.length < 3) return null;
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length, mz = pts.reduce((s, p) => s + p[2], 0) / pts.length;
  let xx = 0, zz = 0, xz = 0, xy = 0, zy = 0;
  for (const [px, py, pz] of pts) {
    const x = px - mx, y = py - my, z = pz - mz;
    xx += x * x; zz += z * z; xz += x * z; xy += x * y; zy += z * y;
  }
  const det = xx * zz - xz * xz;
  if (!(det > 1e-6 * (xx + zz) ** 2)) return null;
  // y = a·x + b·z + c
  const a = (xy * zz - zy * xz) / det, b = (zy * xx - xy * xz) / det, c = my - a * mx - b * mz;
  const tilt = (Math.atan(Math.hypot(a, b)) * 180) / Math.PI;
  return tilt > GEAR_TILT_MAX ? null : { a, b, c, tilt, pts };
}
function standOn(lean, gear) {
  if (!gear) return null;
  if (!gear.contacts && Number.isFinite(gear.ground)) return { ground: gear.ground, tilt: 0, n: 0, spread: 0 };
  const pl = gearPlane(gear.contacts);
  if (!pl) { console.warn('[hangar] Fahrwerk: keine brauchbare Ebene durch die Aufstandspunkte, Schiff steht auf dem tiefsten Punkt'); return null; }
  // Normale (-a, 1, -b); turn dreht um 180 Grad um Y: (x, y, z) -> (-x, y, -z)
  lean.quaternion.setFromUnitVectors(new THREE.Vector3(pl.a, 1, pl.b).normalize(), new THREE.Vector3(0, 1, 0));
  const ys = pl.pts.map(([x, y, z]) => new THREE.Vector3(-x, y, -z).applyQuaternion(lean.quaternion).y);
  const ground = ys.reduce((s, y) => s + y, 0) / ys.length;
  return { ground, tilt: pl.tilt, n: ys.length, spread: Math.max(...ys) - Math.min(...ys) };
}

function disposeObject(o) {
  o.traverse((n) => {
    if (n.geometry) n.geometry.dispose();
    if (n.material) [].concat(n.material).forEach((m) => m.dispose());
  });
}

// ─── Dampf ────────────────────────────────────────────────────────────────
// 20.10.2026, Krisz: „effekte wie zb dampf, rauch, geräusche wenn dampf
// kommt … yk belivebality“. Dampf steigt, wo Mechanik unter Druck arbeitet:
// aus der Mittelfuge, wenn das Schachttor einrastet, als warmer Schwaden
// aus dem Schacht, wenn es aufgeht, und in Stößen an den Kanten des Felds,
// wenn die Plattform oben einrastet oder unten losfährt (fx in
// initHangar). Jedes Teilchen ist ein zur Kamera gedrehtes Viereck in einem
// Ringpuffer. Ist nichts in der Luft, zeichnet und rechnet er nichts.
// Bahn (29.10.2026, Krisz zu einer Dampfsäule über dem offenen Schacht:
// „smoke soll phiscs haben, also wenn die platform auf und zu geht soll ja
// sich die luft bewegen und der rauch sich mitbewegen, momentan siehts sehr
// ridget aus“): Bis dahin rechnete der Shader jede Bahn fest aus Stoß, Alter
// und Steiggeschwindigkeit, der Dampf wusste nichts von der Mechanik. Jetzt
// rechnet der Prozessor die Teilchen je Bild durch ein Luftfeld (steamAir):
// Die fahrende Plattform drückt die Luft im Schacht durch die Öffnung
// hinaus oder saugt sie hinein, um so schneller, je enger das Tor sie
// lässt; die Flügel des Tors ziehen die Luft über sich mit und schieben sie
// vor ihren Kanten her; das Schiff auf der Plattform verdrängt sie, über und
// unter sich mit, zu seinen Seiten zurück (Umströmung einer bewegten Kugel,
// auf seine Maße gezogen); Wirbel aus einem quellenfreien Rauschfeld werden
// stärker, wo die Luft schnell ist. Die Luft hat
// Trägheit: Hält die Plattform, strömt sie noch kurz nach und kommt zur
// Ruhe. Jeder Ballen folgt der Luft mit STEAM_DRAG (1/s) plus seinem
// Auftrieb, liegt auf Boden und Plattform auf und weicht dem Rumpf aus;
// sein Rauschbild fährt mit ihm, schnelle Ballen ziehen sich zur Fahne.
// Rund 520 Teilchen (doppelt so viele, kleinere seit dem 29.10.: so viele
// Ballen, dass keiner einzeln dasteht) kosten je Bild rund 0,3 ms.
const STEAM_DRAG = 2.2;
// Luftfeld (Weltmaße mal Hallenmaßstab k, wo vermerkt): Anteil der
// Kolbenströmung, die den Dampf trifft (der Rest entweicht seitlich), ihre
// Höchstgeschwindigkeit (m/s je k) und wie schnell sie über der Öffnung
// nachlässt (m je k); Mitnahme durch die Torflügel; Grundwirbel (m/s je k)
// und Wirbel je m/s Strömung; Trägheit der Luft (s) für Plattform und Tor
const STEAM_AIR = { piston: 0.35, cap: 5, rise: 5, gate: 0.6, turb: 0.12, turbPer: 0.3, lagLift: 0.45, lagGate: 0.2 };
// Aussehen am 27.10.2026 (Krisz mit Bild eines Reaktorraums aus dem Spiel:
// „unser dampf oder rauch effekt soll mindestens auf diesem niveu sein“):
// eine dichte, weiche Bank, oben hell im Licht, unten und in den Falten im
// eigenen Schatten, die beim Verwehen zu Schleiern aufreißt. Die Ballen
// kommen aus einem Rauschbild in der Welt (steamNoise): Jedes Viereck zeigt
// davon, was um seine Mitte liegt, nach außen nur noch die dichten Stellen,
// so verbinden sich überlappende Vierecke, statt als einzelne Wattebäusche
// in einer Reihe zu stehen (so sah es in der ersten Fassung aus). Ein
// zweiter Blick ins Rauschen ein Stück höher sagt, wie viel Dampf über dem
// Punkt liegt (Selbstschatten). Mit Nachbearbeitung zeichnet er nach der Verdeckung in einem eigenen Pass und
// liest die Tiefe des Bildes: Wo er in Boden, Rumpf oder Wand steckt, läuft
// er weich aus, statt an einer harten Linie abzubrechen.
// 29.10.2026 (Krisz mit Bild vom Feldrand aus der Nähe: „dampf oder rauch
// sieht sehr unfluid aus. sehr unnatürlich“): Aus der Nähe zerfiel der
// Dampf in Körnchen, und die Bank lag als flache Flecken auf dem Boden wie
// Watte oder Schnee. Die Körnchen kamen von der feinsten Stufe des
// Zellrauschens (Zellen um 9 cm) hinter einer harten Schwelle; von oben
// kam dazu, dass die beiden stehenden Ebenen schräg gesehen gestaucht
// werden. Jetzt trägt den Dampf weiches Wertrauschen mit breitem Übergang
// (kein Detail unter rund 30 cm): durchscheinend wie im Bild, mit dem Alter
// in Schleiern. Der Dampf liest die drei Ebenen nach der Blickrichtung.
// Ein langsam
// drehendes Feld verzerrt das Rauschen, so quillt das Innere, statt starr
// mitzufahren. Was am Boden rollt, sitzt höher, damit es Höhe zeigt statt
// eines Flecks.
// Farbe (linear, vor der Belichtung): oben im Licht der Halle, unten im
// eigenen Schatten, kühl wie das Streulicht der weißen Wände; nicht so hell,
// dass er weiß ausbrennt (dann wirkt er wie Watte)
const STEAM_LIT = [1.22, 1.21, 1.19];
const STEAM_SHADE = [0.4, 0.43, 0.48];
const STEAM_VS = /* glsl */ `
attribute vec4 aP;   // Lage (Welt, m), Alter durch Lebensdauer (0..1, sonst nicht da)
attribute vec4 aD;   // Weg seit der Geburt (m), Drehung (rad)
attribute vec4 aS;   // Größe am Anfang und am Ende (m), Zufall, Deckkraft
attribute vec3 aE;   // Geschwindigkeit (m/s)
uniform float uTime;
varying vec2 vUv, vXZ;
varying vec3 vW;
varying vec3 vPw;
varying float vA, vSeed, vAge, vY, vZ, vS, vPc;
void main() {
  float k = aP.w;
  vUv = position.xy + 0.5;
  vSeed = aS.z; vAge = k; vA = 0.0; vY = 0.0; vZ = 1.0; vS = 1.0; vW = vec3(0.0); vPw = vec3(0.0, 1.0, 0.0); vPc = 1.0; vXZ = vec2(0.0);
  if (k < 0.0 || k >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  vec3 p = aP.xyz;
  float s = mix(aS.x, aS.y, 1.0 - (1.0 - k) * (1.0 - k));
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float a = aD.w;
  vec2 c = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * s;
  // schneller Dampf zieht sich in Flugrichtung zur Fahne, quer wird er
  // schmaler, die Fläche wächst nur mit der Wurzel
  vec2 e = vec2(dot(aE, R), dot(aE, U));
  float sp = length(e), st = 1.0 + min(0.7, 0.12 * sp);
  vec2 ed = sp > 1e-3 ? e / sp : vec2(1.0, 0.0);
  float al = dot(c, ed);
  c = ed * al * st + (c - ed * al) * inversesqrt(st);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  mv.xy += c;
  gl_Position = projectionMatrix * mv;
  vZ = -mv.z; vS = s;
  // Ort des Bildpunkts in der Welt (Ecken über die Achsen der Kamera): Höhe
  // über dem Boden und Lage für das Rauschen der Ballen. Das Rauschen fährt
  // zur Hälfte mit dem Ballen (aD: sein Weg seit der Geburt), so trägt er
  // seine Form ein Stück durch die Strömung; ganz mitgeführt sähen Ballen,
  // die eben noch verschieden schnell aus dem Spalt kamen, an derselben
  // Stelle verschiedene Muster und stünden als Klumpen nebeneinander statt
  // als eine Bank (so in der Seite am 29.10.). Dazu quillt es langsam. vPw
  // wiegt die drei Ebenen der Welt nach der Blickrichtung: Von oben liest
  // der Dampf die liegende, von der Seite die stehenden; eine Ebene schräg
  // zum Blick gäbe gestauchtes Rauschen, also Streifen (so mit nur den
  // stehenden Ebenen von oben). Beim Drehen blendet es über, statt mit der
  // Kamera zu wandern; vPc hält die Mischung so kräftig wie eine Ebene.
  vec3 wp = p + R * c.x + U * c.y;
  vY = wp.y; vXZ = wp.xz;
  vW = wp - aD.xyz * 0.45;
  vW.y -= uTime * 0.08;
  vec3 F = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), pw = F * F;
  pw *= pw;
  vPw = pw / (pw.x + pw.y + pw.z);
  vPc = inversesqrt(dot(vPw, vPw));
  // rasch da, lang verweht; dünner, je größer er wird: Der Dampf mischt
  // sich mit Luft. Mit der Fläche fiele die Dichte so schnell, dass nur
  // kleine Ballen dicht wären; darunter (Potenz 0,6) bleibt ein großer
  // Schwaden dicht wie im Spiel und reißt erst mit dem Alter auf
  vA = aS.w * smoothstep(0.0, 0.18, k) * (1.0 - smoothstep(0.4, 1.0, k)) * pow(aS.x / s, 0.6) * inversesqrt(st);
}`;
const STEAM_FS = /* glsl */ `
uniform vec3 uLit, uShade, uGap;
uniform float uTime, uFloor, uSoft, uNear, uFar;
uniform vec2 uRes;
uniform sampler2D uNoise, uDepth;
varying vec2 vUv, vXZ;
varying vec3 vW;
varying vec3 vPw;
varying float vA, vSeed, vAge, vY, vZ, vS, vPc;
// Rauschen in der Welt am Punkt p, auf den drei Ebenen nach vPw gemischt
vec4 world(vec3 p, float k, vec2 off) {
  vec4 s = texture2D(uNoise, p.zy * k + off) * vPw.x + texture2D(uNoise, p.xz * k + off) * vPw.y + texture2D(uNoise, p.xy * k + off) * vPw.z;
  return 0.5 + (s - 0.5) * vPc;
}
void main() {
  vec2 q0 = vUv * 2.0 - 1.0;
  float r0 = dot(q0, q0);
  if (r0 >= 1.0 || vA <= 0.0) discard;
  vec2 o = vec2(vSeed * 7.31, vSeed * 3.17);
  // Strömung im Dampf: ein großes, langsam drehendes Feld in der Welt
  // verschiebt, wo das Rauschen gelesen wird, so quellen und verwirbeln
  // die Falten mit der Zeit, alte Schwaden stärker
  vec2 wv = (world(vW, 0.09, vec2(uTime * 0.021, -uTime * 0.034)).gb - 0.5) * 0.4 * (1.0 + 0.8 * vAge);
  // Umriss: weicher Hügel, grob verbeult, damit kein Ballen rund aussieht
  vec2 q = q0 + (texture2D(uNoise, vUv * 0.25 + o.yx).gb - 0.5) * 0.9;
  float core = exp(-2.4 * dot(q, q)) * (1.0 - smoothstep(0.55, 1.0, r0));
  // Dichte aus weichem Rauschen in der Welt (Kacheln 5,5 m und 2,2 m):
  // Überlappende Ballen zeigen an derselben Stelle dasselbe und verbinden
  // sich zur Bank
  vec4 w1 = world(vW, 0.18, wv + o * 0.013);
  float fb = w1.g * 0.62 + world(vW, 0.45, wv * 1.6 + vec2(0.37)).b * 0.38;
  // breiter Übergang: durchscheinend wie im Bild aus dem Spiel, keine
  // Körnchen; mit dem Alter frisst die Luft den Schwaden an: Schleier
  float e = 0.3 + 0.28 * vAge;
  float dens = core * smoothstep(e - 0.28, e + 0.3, fb);
  if (dens < 0.004) discard;
  // Selbstschatten: dichter Dampf rund 0,7 m höher hält das Licht ab
  // (von oben sieht man auf die beleuchtete Seite); oben im Schwaden ist
  // er heller als am Boden, dünne Ränder streuen Licht
  float up = world(vW + vec3(0.0, 0.7, 0.0), 0.18, wv + o * 0.013).g;
  float lit = 1.0 - smoothstep(0.42, 0.8, up) * core * (1.0 - vPw.y);
  float h = smoothstep(uFloor, uFloor + 2.5 + 2.0 * vAge, vY);
  float L = clamp(0.28 + 0.38 * h + 0.24 * lit + 0.12 * (1.0 - smoothstep(0.0, 0.45, dens)), 0.0, 1.0);
  vec3 col = mix(uShade, uLit, L);
  // Deckkraft wie durch ein Medium (Beer-Lambert): dichter Kern deckt, der
  // Rand bleibt durchscheinend
  // über der offenen Öffnung liegt der Boden unten auf der Plattform (uGap:
  // halbe Weite der Öffnung quer und längs, Höhe der Plattform)
  float fl = abs(vXZ.x) < uGap.x && abs(vXZ.y) < uGap.y ? min(uFloor, uGap.z) : uFloor;
  float a = (1.0 - exp(-2.4 * dens * vA)) * smoothstep(fl - 0.05, fl + 0.5, vY);
  // weich, wo er in Boden, Rumpf oder Wand steckt (Tiefe des Bildes)
  if (uSoft > 0.5) {
    float z = texture2D(uDepth, gl_FragCoord.xy / uRes).x;
    float sz = uNear * uFar / ((uFar - uNear) * z - uFar);
    a *= clamp((-sz - vZ) / max(0.3 * vS, 0.1), 0.0, 1.0);
  }
  // die Kamera mitten im Schwaden sieht keine graue Wand
  a *= smoothstep(0.3, 2.5, vZ);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;
}`;
// Rauschbild des Dampfs, nahtlos kachelnd, einmal beim Bau gerechnet: vier
// weiche, mehrstufige Wertrauschen (4 bis 32 Zellen je Kachel, jede Stufe
// halb so stark), jedes auf den vollen Umfang gestreckt; g und b tragen die
// Dichte, g und b auch Strömung und Umriss. Kein Zellrauschen mehr: Dessen
// feinste Stufe (Zellen um 9 cm) gab hinter einer harten Schwelle aus der
// Nähe Körnchen, die runden Buckel Blumenkohl-Ränder. 128² Bildpunkte, rund
// 20 ms.
function steamNoise(N = 128) {
  let seed = 0x5eed;
  const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const value = (cells) => {
    const g = Float32Array.from({ length: cells * cells }, rand), at = (i, j) => g[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)];
    return (u, v) => {
      const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      return (at(i, j) * (1 - sx) + at(i + 1, j) * sx) * (1 - sy) + (at(i, j + 1) * (1 - sx) + at(i + 1, j + 1) * sx) * sy;
    };
  };
  const fbm = () => { const o = [4, 8, 16, 32].map(value); return (u, v) => o[0](u, v) * 0.533 + o[1](u, v) * 0.267 + o[2](u, v) * 0.133 + o[3](u, v) * 0.067; };
  const ch = [fbm(), fbm(), fbm(), fbm()], raw = new Float32Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let c = 0; c < 4; c++) raw[(y * N + x) * 4 + c] = ch[c](x / N, y / N);
  const data = new Uint8Array(N * N * 4);
  for (let c = 0; c < 4; c++) {
    let lo = Infinity, hi = -Infinity;
    for (let i = c; i < raw.length; i += 4) { lo = Math.min(lo, raw[i]); hi = Math.max(hi, raw[i]); }
    for (let i = c; i < raw.length; i += 4) data[i] = Math.round((255 * (raw[i] - lo)) / Math.max(1e-6, hi - lo));
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
// Wirbel: quellenfreies Feld aus sechs Wellen (Rotation eines
// Vektorpotentials, daher ohne Quellen und Senken: Der Dampf verdichtet
// sich nicht an einer Stelle). Wellenzahl je m für k = 1, Kreisfrequenz 1/s
const STEAM_CURL = (() => {
  let s = 0x7a11;
  const r = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const unit = () => { const z = r() * 2 - 1, a = r() * Math.PI * 2, q = Math.sqrt(1 - z * z); return [q * Math.cos(a), z, q * Math.sin(a)]; };
  return Array.from({ length: 6 }, (_, i) => {
    const d = unit(), m = 0.7 + 0.25 * i, A = unit();
    // k × A, auf eine Wellenamplitude von rund 1/√6 gezogen
    const c = [d[1] * A[2] - d[2] * A[1], d[2] * A[0] - d[0] * A[2], d[0] * A[1] - d[1] * A[0]], n = Math.hypot(...c) * Math.sqrt(6) || 1;
    return { k: d.map((v) => v * m), c: c.map((v) => v / n), ph: r() * Math.PI * 2, w: 0.35 + 0.4 * r() };
  });
})();
// Luft an (x, y, z) zur Zeit t nach out (m/s, Welt). air: Lage der Mechanik
// aus fx.airAt (null: keine Halle, nur Wirbel); Boden bei y = 0, Feld mittig
// um den Ursprung, Tor schließt quer (x) zur Mittelfuge; tm: Anteil der
// Wirbel (je Ballen). Gibt die Stärke der gerichteten Strömung zurück.
function steamAir(out, x, y, z, t, air, tm = 1) {
  let ux = 0, uy = 0, uz = 0;
  const k = air?.k ?? 1;
  if (air) {
    const { hx, hz, open, jw, U, gv } = air, ax = Math.abs(x), az = Math.abs(z), sx = Math.sign(x) || 1, sz = Math.sign(z) || 1;
    // Kolben: Was die Plattform an Luft schiebt (U, m/s durch die Öffnung,
    // + hinaus), steigt über der Öffnung als Strahl, der sich weitet und
    // nachlässt, und zieht die Luft daneben an seinen Fuß; hinein saugt er
    // von allen Seiten zur Öffnung hin. Hat die Plattform die Öffnung eben
    // geschlossen, strömt die Luft über ihr noch nach (jw: letzte Weite)
    if (Math.abs(U) > 1e-3 && jw > 1e-3) {
      const dz = Math.max(0, az - hz), gz = Math.exp(-dz / (1.5 * k));
      if (y < 0 && ax < hx && az < hz) {
        // im Schacht: die ganze Säule zieht mit, unter den Flügeln zur
        // Öffnung hin
        uy += U * (open / hx);
        ux += ax > open ? -sx * Math.abs(U) * 0.5 * Math.min(1, (ax - open) / k) : 0;
      } else if (U > 0) {
        const open = jw;
        const h = Math.max(0, y), b = open + 0.2 * h, dx = Math.max(0, ax - b);
        const core = Math.sqrt(open / b) * Math.exp(-h / (STEAM_AIR.rise * k)) * Math.exp(-(dx * dx) / (k * k)) * gz;
        uy += U * core;
        ux += sx * 0.2 * Math.min(1, ax / b) * U * core;
        // Mitnahme am Fuß des Strahls
        const dx0 = Math.max(0, ax - open);
        ux -= sx * 0.25 * U * Math.exp(-dx0 / (2 * k)) * Math.exp(-h / (2 * k)) * (dx0 > 0 ? 1 : 0) * gz;
      } else {
        // Senke: zum nächsten Punkt der Öffnung, mit dem Abstand schwächer
        const px = Math.min(ax, jw), pz = Math.min(az, hz);
        let vx = sx * (px - ax), vy = -Math.max(0, y), vz = sz * (pz - az);
        const r = Math.hypot(vx, vy, vz) + 1e-4, f = -U * Math.pow(k / (r + k), 1.5);
        if (r < 0.05) { vx = 0; vy = -1; vz = 0; } else { vx /= r; vy /= r; vz /= r; }
        ux += vx * f; uy += vy * f; uz += vz * f;
      }
    }
    // Torflügel: liegen quer zwischen der Öffnung und dem Schachtrand, die
    // Luft dicht über ihnen fährt mit, vor den Kanten wird sie geschoben und
    // steigt dort auf; schließt das Tor, treffen sich beide Wülste in der Fuge
    if (Math.abs(gv) > 1e-3 && az < hz + k && y > -0.2 * k) {
      // die Flügel laufen rund 15 m/s: Mitgerissen wird nur eine dünne
      // Schicht, gedeckelt wie der Kolben
      const gv = Math.max(-1, Math.min(1, air.gv / (STEAM_AIR.cap * k))) * STEAM_AIR.cap * k;
      const h = Math.max(0, y), lay = Math.exp(-h / (0.5 * k));
      if (ax > open && ax < hx) ux += sx * gv * STEAM_AIR.gate * lay;
      const de = (ax - open) / (0.7 * k), bow = Math.exp(-de * de);
      ux += sx * gv * bow * Math.exp(-h / k);
      uy += Math.abs(gv) * 0.5 * bow * Math.exp(-h / k);
    }
    // Schiff: Umströmung einer bewegten Kugel (Dipol), auf die Halbachsen
    // des Rumpfs gezogen: über und unter ihm zieht die Luft mit, an seinen
    // Seiten strömt sie zurück; dahinter ein Nachlauf, der mitgerissen wird
    const S = air.ship;
    if (S && Math.abs(S.va) > 1e-3) {
      const qx = x / S.rx, qy = (y - S.yc) / S.ry, qz = z / S.rz, r = Math.max(1, Math.hypot(qx, qy, qz));
      if (r < 4) {
        const nx = qx / r, ny = qy / r, nz = qz / r, f = 1 / (2 * r * r * r), Uy = S.va;
        ux += f * 3 * Uy * ny * nx; uy += f * (3 * Uy * ny * ny - Uy); uz += f * 3 * Uy * ny * nz;
        if (ny * Math.sign(Uy) < -0.5) uy += Uy * 0.5 * Math.exp(-(r - 1) * 1.5);
      }
    }
  }
  const sp = Math.hypot(ux, uy, uz), amp = (STEAM_AIR.turb * k + STEAM_AIR.turbPer * sp) * tm;
  for (const w of STEAM_CURL) {
    const c = Math.cos((w.k[0] * x + w.k[1] * y + w.k[2] * z) / k + w.ph + w.w * t) * amp;
    ux += w.c[0] * c; uy += w.c[1] * c; uz += w.c[2] * c;
  }
  out[0] = ux; out[1] = uy; out[2] = uz;
  return sp;
}

function buildSteam(max) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = {};
  for (const [k, w] of [['aP', 4], ['aD', 4], ['aS', 4], ['aE', 3]]) {
    A[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * w), w);
    A[k].setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(k, A[k]);
  }
  // Zustand je Teilchen (Prozessor): Lage, Lage bei der Geburt,
  // Geschwindigkeit, Geburt und Lebensdauer (s), Auftrieb (m/s), Wirbel (m),
  // Drehung und Drehrate (rad, rad/s). Geburt -1e9: alle schon verweht
  const X = new Float32Array(max * 3), X0 = new Float32Array(max * 3), V = new Float32Array(max * 3);
  const B = new Float32Array(max).fill(-1e9), L = new Float32Array(max).fill(1), Rs = new Float32Array(max), Sw = new Float32Array(max), Th = new Float32Array(max), Om = new Float32Array(max);
  for (let i = 0; i < max; i++) A.aP.array[i * 4 + 3] = -1;
  g.instanceCount = max;
  const noise = steamNoise();
  const u = {
    uTime: { value: 0 }, uFloor: { value: 0 }, uGap: { value: new THREE.Vector3(0, 0, 0) },
    uLit: { value: new THREE.Color(...STEAM_LIT) }, uShade: { value: new THREE.Color(...STEAM_SHADE) },
    uNoise: { value: noise }, uDepth: { value: null }, uSoft: { value: 0 }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uRes: { value: new THREE.Vector2(1, 1) },
  };
  const mat = new THREE.ShaderMaterial({
    name: 'steam', uniforms: u, vertexShader: STEAM_VS, fragmentShader: STEAM_FS,
    transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'steam';
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.visible = false;
  let n = 0, until = -1, dirty = false, last = -1;
  const ua = [0, 0, 0];
  // ein Schritt h (s) für Teilchen i: der Luft nach, auf Boden und
  // Plattform liegen bleiben, dem Rumpf ausweichen
  function step(i, t, h, air) {
    const j = i * 3, k = air?.k ?? 1;
    let x = X[j], y = X[j + 1], z = X[j + 2];
    const yp = y;
    // eigene Wirbel (Sw ~ 0,4..0,9 m je k): kleine Ballen tanzen mehr
    const age = t - B[i];
    steamAir(ua, x, y, z, t, air, Math.min(2, Math.max(0.3, Sw[i] / (0.6 * k))));
    // der Luft nach, dazu der Auftrieb, sobald der Stoß verbraucht ist
    const f = 1 - Math.exp(-STEAM_DRAG * h), ty = ua[1] + Rs[i] * Math.min(1, age * 2);
    V[j] += (ua[0] - V[j]) * f; V[j + 1] += (ty - V[j + 1]) * f; V[j + 2] += (ua[2] - V[j + 2]) * f;
    x += V[j] * h; y += V[j + 1] * h; z += V[j + 2] * h;
    // Boden: über der offenen Öffnung die Plattform, sonst der Hallenboden;
    // unter dem Boden bleibt er im Schacht (unter den Torflügeln nicht weiter
    // als die Öffnung)
    let fl = 0.12 * k;
    if (air && Math.abs(z) < air.hz && Math.abs(x) < air.hx && (yp < 0 || Math.abs(x) < air.open)) {
      // im Schacht (Wände, unter den Torflügeln die Decke) oder über der
      // Öffnung: Boden ist die Plattform
      if (yp < 0) {
        x = Math.max(-0.98 * air.hx, Math.min(0.98 * air.hx, x));
        z = Math.max(-0.98 * air.hz, Math.min(0.98 * air.hz, z));
        if (Math.abs(x) >= air.open && y > -0.1 * k) { y = -0.1 * k; if (V[j + 1] > 0) V[j + 1] = 0; }
      }
      fl = Math.min(0, air.ly) + 0.12 * k;
    }
    if (y < fl) { y = fl; if (V[j + 1] < 0) V[j + 1] *= -0.2; }
    // Rumpf: aus der Hülle (Ellipsoid etwas größer als der Rumpf) hinaus,
    // senkrecht zur Hülle so schnell wie das Schiff
    const S = air?.ship;
    if (S) {
      const qx = x / S.rx, qy = (y - S.yc) / S.ry, qz = z / S.rz, r = Math.hypot(qx, qy, qz);
      if (r < 1 && r > 1e-4) {
        x = (qx / r) * S.rx; y = S.yc + (qy / r) * S.ry; z = (qz / r) * S.rz;
        const nx = qx / S.rx, ny = qy / S.ry, nz = qz / S.rz, nn = Math.hypot(nx, ny, nz);
        const vn = (V[j] * nx + (V[j + 1] - S.va) * ny + V[j + 2] * nz) / nn;
        if (vn < 0) { V[j] -= vn * nx / nn; V[j + 1] -= vn * ny / nn; V[j + 2] -= vn * nz / nn; }
      }
    }
    X[j] = x; X[j + 1] = y; X[j + 2] = z;
    // Drehung: der eigene Drall vom Ausstoß. Die Wirbelstärke der Luft
    // kostete je Ballen vier Blicke mehr in die Luft und war an den weichen,
    // runden Ballen kaum zu sehen; dafür gibt es doppelt so viele Ballen
    Th[i] += Om[i] * h;
  }
  return {
    mesh,
    get until() { return until; },
    // t: Geburt (s, Uhr der Bühne); p Start, v Stoß (m/s); life s; s0, s1 m;
    // a Deckkraft; rise m/s; swirl m
    puff(t, p, v, life, s0, s1, a, rise = 0.6, swirl = 0.5) {
      const i = n++ % max, j = i * 3;
      X.set(p, j); X0.set(p, j); V.set(v, j);
      B[i] = t; L[i] = life; Rs[i] = rise; Sw[i] = swirl;
      Th[i] = Math.random() * Math.PI * 2; Om[i] = (Math.random() - 0.5) * 0.8;
      A.aS.array.set([s0, s1, Math.random(), a], i * 4);
      until = Math.max(until, t + life);
      dirty = true;
    },
    // je Bild: Teilchen durch die Luft (air aus fx.airAt) bis t; Schritte
    // höchstens 1/30 s, damit auch wenige Bilder je Sekunde dieselbe Bahn
    // ergeben; nach einer Pause (Seite verborgen) höchstens 0,25 s nach
    frame(t, air = null) {
      u.uTime.value = t;
      mesh.visible = t < until;
      const dt = last < 0 ? 0 : Math.min(0.25, Math.max(0, t - last));
      last = t;
      if (air) u.uGap.value.set(air.open, air.hz, Math.min(0, air.ly));
      if (!mesh.visible) return;
      const P = A.aP.array, D = A.aD.array, E = A.aE.array;
      for (let i = 0; i < max; i++) {
        const age = t - B[i], j = i * 3;
        if (age < 0 || age >= L[i]) { P[i * 4 + 3] = -1; continue; }
        const run = Math.min(age, dt), steps = Math.ceil(run * 30 - 1e-6);
        for (let s = 0; s < steps; s++) step(i, t - run + ((s + 1) * run) / steps, run / steps, air);
        P[i * 4] = X[j]; P[i * 4 + 1] = X[j + 1]; P[i * 4 + 2] = X[j + 2]; P[i * 4 + 3] = age / L[i];
        D[i * 4] = X[j] - X0[j]; D[i * 4 + 1] = X[j + 1] - X0[j + 1]; D[i * 4 + 2] = X[j + 2] - X0[j + 2]; D[i * 4 + 3] = Th[i];
        E[j] = V[j]; E[j + 1] = V[j + 1]; E[j + 2] = V[j + 2];
      }
      A.aP.needsUpdate = A.aD.needsUpdate = A.aE.needsUpdate = true;
      if (dirty) { A.aS.needsUpdate = true; dirty = false; }
    },
    // Tiefe des Bildes für den weichen Rand (null: ohne, im Bild der Szene)
    soft(depth, cam, w, h) {
      u.uSoft.value = depth ? 1 : 0; u.uDepth.value = depth;
      if (depth) { u.uNear.value = cam.near; u.uFar.value = cam.far; u.uRes.value.set(w, h); }
    },
    dispose() { g.dispose(); mat.dispose(); noise.dispose(); },
  };
}

// ─── Name als Hologramm ───────────────────────────────────────────────────
// 24.10.2026, Krisz zum Titelblock der Seite (Hangar, Hersteller, Name,
// Rolle): „das hier soll immer über das fahrzeug in leicht holo sein. die
// grösse soll sich an die kamera orinatieren so dass es immer gut lesbar
// ist, achte dabei dass der schrift nicht durch boden, assets, oder gar das
// schiff geht“. Der Block steht als Tafel über dem Fahrzeug, parallel zum
// Bild und in fester Größe am Schirm (HOLO_NAME): Wer heranzoomt, sieht ihn
// so groß wie aus der Ferne. Lage und Größe kommen aus der Szene, gesetzt
// ist er als Text über der Leinwand (.hg-holo, Aussehen in HangarApp.astro):
// als Bild in der Szene war er im Leerlauf so unscharf wie die Bühne
// (IDLE_SCALE, adapt). Er liegt also immer obenauf und darf nur stehen, wo
// nichts vor ihm wäre und er durch nichts hindurchginge (place in buildHolo):
// - Unterkante über Rumpf, Wartungsplatz und Crew (low), mit Luft;
// - im Bild über keinem Teil des Rumpfs: Liegt ein Punkt seiner Oberseite
//   (Säulen, holoTops) in ihrer Breite höher als ihre Unterkante, steigt
//   sie, bis der ganze Rumpf darunter bleibt. Passt das nicht ins Bild
//   (nah, Dock offen), zählen nur die Teile, die vor ihr liegen: Was sie
//   dann im Bild überdeckt, liegt wirklich hinter ihr;
// - was näher an der Kamera steht als sie und sie im Bild berührt
//   (Hindernisse als Quader: Einrichtung, Deko und Crew der Halle, Spot der
//   Werkhalle), läge vor der Schrift: Sie steigt darüber;
// - Oberkante unter der Decke (ceil), kein Punkt der Tafel außerhalb des
//   Raums (free: Wände, in der Halle der Freiraum der Kamera);
// - ganz im Bild, unter der Kopfzeile, neben Tafel und Knöpfen der Seite
//   (safe).
// Dazu rückt sie von der Kamera weg hinter das Fahrzeug (HOLO_AWAY), wo sie
// weniger steigen muss, und wird kleiner (HOLO_TRY); geht nichts davon,
// geht sie aus, statt irgendwo durchzustoßen. Sie baut sich von unten auf,
// sobald das Fahrzeug steht, und von oben ab, sobald jemand ein anderes
// wählt.
const HOLO_NAME = [0.056, 22, 44];   // Schriftgröße des Namens: Anteil der Bühnenhöhe, px von .. bis
const HOLO_GAP = [10, 0.3];          // Luft unter der Tafel: px am Schirm, mindestens m
const HOLO_EDGE = 14;                // px zu Bühnenrand, Tafel der Seite und Rumpf
// Versuche der Reihe nach: Größe der Tafel und ob sie im Bild über Teilen
// des Rumpfs stehen darf, die hinter ihr liegen (sonst über keinem)
const HOLO_TRY = [[1, 0], [0.86, 0], [1, 1], [0.86, 1], [0.74, 0], [0.74, 1]];
const HOLO_AWAY = [0, 0.5, 1, 1.5, 2.2];  // Weg von der Kamera weg, in Vielfachen bis zum Rand des Grundrisses
const HOLO_GRID = 64;                // Säulen je Achse für die Oberseite des Rumpfs
const HOLO_VERTS = 100000;           // so viele Ecken je Bild beim Ablesen der Oberseite
const HOLO_MS = { on: 700, off: 280 };
// Steht das Fahrzeug und findet die Tafel so lange keinen Platz, holt die
// Seite ihren Titelblock zurück (onShow(false)); kürzer flackerte er beim Drehen
const HOLO_GONE_MS = 600;
// Oberseite des Rumpfs im Raum der Gruppe: je Säule des Grundrisses der
// höchste Punkt. Liegt ein Punkt einer Säule im Bild in der Tafel, liegt der
// höchste darüber (eine senkrechte Linie steigt im Bild), also reichen sie.
function* holoTops(G, info) {
  const n = HOLO_GRID, hw = info.halfW, hl = info.len / 2, top = new Float32Array(n * n * 3).fill(NaN);
  const inv = new THREE.Matrix4(), m = new THREE.Matrix4(), v = new THREE.Vector3();
  const meshes = [];
  G.traverse((o) => { if (o.isMesh && o.visible && o.geometry?.attributes.position) meshes.push(o); });
  let done = 0;
  for (const o of meshes) {
    G.updateMatrixWorld(true);
    m.multiplyMatrices(inv.copy(G.matrixWorld).invert(), o.matrixWorld);
    const a = o.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(m);
      const cx = Math.min(n - 1, Math.max(0, Math.floor(((v.x + hw) / (2 * hw)) * n)));
      const cz = Math.min(n - 1, Math.max(0, Math.floor(((v.z + hl) / (2 * hl)) * n)));
      const j = (cz * n + cx) * 3;
      if (!(top[j + 1] >= v.y)) { top[j] = v.x; top[j + 1] = v.y; top[j + 2] = v.z; }
      if (++done % HOLO_VERTS === 0) yield;
    }
  }
  const out = [];
  for (let j = 0; j < top.length; j += 3) if (top[j + 1] === top[j + 1]) out.push(top[j], top[j + 1], top[j + 2]);
  return new Float32Array(out);
}

function buildHolo(container, reduceMotion) {
  const el = document.createElement('div');
  el.className = 'hg-holo';
  el.setAttribute('aria-hidden', 'true');
  el.hidden = true;
  if (reduceMotion) el.dataset.still = '';
  // Oben das Herstellerlogo als Licht (Krisz 25.10.2026: „HANGAR“ raus, das
  // Hologramm mit dem Herstellerlogo schmücken): das Bild ist nur Maske
  // (CSS --logo), die Farbe kommt vom Hologramm; die äußere Hülle trägt das
  // Glühen, eine Maske schnitte es sonst ab.
  const rows = ['k', 'm', 'n', 'r', 'g'].map((c) => {
    const p = document.createElement('p');
    p.className = `hg-holo__${c}`;
    el.append(p);
    return p;
  });
  const logo = document.createElement('span');
  logo.className = 'hg-holo__logo';
  logo.append(document.createElement('span'));
  rows[0].append(logo);
  container.append(el);
  const texts = new Map();
  // frei im Bild: Abstand zu den Rändern (l, t, r: Kopfzeile und Tafel der
  // Seite) und Knöpfe auf der Bühne (rects: { l, t, r, b } in px)
  const safe = { l: HOLO_EDGE, t: HOLO_EDGE, r: HOLO_EDGE, rects: [] };
  // shown: gesetzter Block { id, key, N, max, w, h }; power 0..1
  // told: zuletzt der Seite gemeldet (null: noch nie); gone: seit wann sie
  // am stehenden Fahrzeug keinen Platz findet
  let shown = null, power = 0, last = 0, onShow = null, told = null, gone = 0;
  // Fläche des Namens im Bild (Pixel der Leinwand), solange er zu sehen ist
  let box = null;
  // Oberseite je Rumpf: { G, it, pts }
  let tops = null;
  const disp = { A: new THREE.Vector3(), f: 1, ok: false };
  const V = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), F = new THREE.Vector3(), S = new THREE.Vector3();
  const M = new THREE.Matrix4();
  let sx = new Float32Array(0), sy = sx, sd = sx;
  const keyOf = (t) => [t.logo?.url, t.maker, t.name, t.role, t.hangar].join('\u0001');
  // Schriftgröße des Namens für die Bühnenhöhe, Breite höchstens der freie Teil
  const sizeOf = (h) => Math.round(THREE.MathUtils.clamp(h * HOLO_NAME[0], HOLO_NAME[1], HOLO_NAME[2]));
  const maxOf = (w) => Math.round(Math.max(160, (w - safe.l - safe.r) * 0.9));
  function set(id, t, w, h) {
    const N = sizeOf(h), max = maxOf(w);
    // Der Herstellername bleibt unter dem Logo: dessen Schriftzug ist im
    // Hologramm zu klein zum Lesen
    const L = t.logo?.url ? t.logo : null;
    rows[0].hidden = !L;
    if (L) {
      logo.style.setProperty('--logo', `url("${L.url}")`);
      logo.style.setProperty('--logo-ar', String(L.ar || 1));
      logo.toggleAttribute('data-full', !!L.full);
    }
    // letzte Zeile: die Hangargröße des Schiffs (t.hangar, von der Seite nach onHangar)
    [null, t.maker, t.name, t.role, t.hangar].forEach((s, i) => { if (i) { rows[i].textContent = s || ''; rows[i].hidden = !s; } });
    el.style.setProperty('--holo-n', `${N}px`);
    el.style.setProperty('--holo-max', `${max}px`);
    el.style.transform = 'none';
    el.hidden = false;
    shown = { id, key: keyOf(t), N, max, w: el.offsetWidth, h: el.offsetHeight };
  }
  // Hindernisse im Bild (c.boxes, c.more): je Quader Rechteck am Schirm
  // (x0, x1, y0, y1) und kleinste Tiefe vor der Kamera; was hinter die
  // Kamera reicht, wird an der Nahebene abgeschnitten. NaN: ganz dahinter
  const NEAR = 0.05;
  const BOX_EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
  const cx = new Float32Array(8), cy = new Float32Array(8), cw = new Float32Array(8);
  let bs = new Float32Array(0), bj = 0;
  function bsAdd(x, y, w, W, H) {
    const sx = ((x / w + 1) / 2) * W, sy = ((1 - y / w) / 2) * H;
    if (sx < bs[bj]) bs[bj] = sx;
    if (sx > bs[bj + 1]) bs[bj + 1] = sx;
    if (sy < bs[bj + 2]) bs[bj + 2] = sy;
    if (sy > bs[bj + 3]) bs[bj + 3] = sy;
    if (w < bs[bj + 4]) bs[bj + 4] = w;
  }
  function boxesOnScreen(lists, e, W, H) {
    let n = 0;
    for (const l of lists) n += l?.length ?? 0;
    if (bs.length < n * 5) bs = new Float32Array(n * 5 + 80);
    bj = 0;
    for (const l of lists) for (const b of l ?? []) {
      // w der Projektion ist die Tiefe vor der Kamera
      for (let i = 0; i < 8; i++) {
        const x = i & 1 ? b.max.x : b.min.x, y = i & 2 ? b.max.y : b.min.y, z = i & 4 ? b.max.z : b.min.z;
        cx[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
        cy[i] = e[1] * x + e[5] * y + e[9] * z + e[13];
        cw[i] = e[3] * x + e[7] * y + e[11] * z + e[15];
      }
      bs[bj] = bs[bj + 2] = bs[bj + 4] = Infinity;
      bs[bj + 1] = bs[bj + 3] = -Infinity;
      for (let i = 0; i < 8; i++) if (cw[i] > NEAR) bsAdd(cx[i], cy[i], cw[i], W, H);
      for (let i = 0; i < 24; i += 2) {
        const p = BOX_EDGES[i], q = BOX_EDGES[i + 1];
        if ((cw[p] > NEAR) === (cw[q] > NEAR)) continue;
        const t = (NEAR - cw[p]) / (cw[q] - cw[p]);
        bsAdd(cx[p] + (cx[q] - cx[p]) * t, cy[p] + (cy[q] - cy[p]) * t, NEAR, W, H);
      }
      if (bs[bj + 4] === Infinity) bs[bj + 4] = NaN;
      bj += 5;
    }
    return bj / 5;
  }
  // Wo die Tafel steht: Anker A (Mitte der Unterkante, Welt) und Größe f;
  // null: nirgends ohne Berührung
  function place(c) {
    const cam = c.camera, G = c.group, info = c.info, W = c.w, H = c.h;
    cam.updateMatrixWorld();
    G.updateMatrixWorld(true);
    const fullH = cam.view?.enabled ? cam.view.fullHeight : H;
    const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const camP = P.setFromMatrixPosition(cam.matrixWorld);
    R.setFromMatrixColumn(cam.matrixWorld, 0).normalize();
    U.setFromMatrixColumn(cam.matrixWorld, 1).normalize();
    F.setFromMatrixColumn(cam.matrixWorld, 2).normalize().negate();
    const depth = (p) => (p.x - camP.x) * F.x + (p.y - camP.y) * F.y + (p.z - camP.z) * F.z;
    const wpp = (p) => (2 * depth(p) * tanH) / fullH;
    const scr = (p, out) => { V.copy(p).project(cam); out.x = ((V.x + 1) / 2) * W; out.y = ((1 - V.y) / 2) * H; return out; };
    // Oberseite des Rumpfs im Bild
    const pts = tops?.G === G && !tops.it ? tops.pts : null, n = pts ? pts.length / 3 : 0;
    M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const nb = boxesOnScreen([c.boxes, c.more], M.elements, W, H);
    if (pts) {
      if (sx.length < n) { sx = new Float32Array(n); sy = new Float32Array(n); sd = new Float32Array(n); }
      M.multiply(G.matrixWorld);
      const e = M.elements;
      for (let i = 0, j = 0; i < n; i++, j += 3) {
        const x = pts[j], y = pts[j + 1], z = pts[j + 2];
        const w = e[3] * x + e[7] * y + e[11] * z + e[15];
        sx[i] = w > 0 ? (((e[0] * x + e[4] * y + e[8] * z + e[12]) / w + 1) / 2) * W : NaN;
        sy[i] = w > 0 ? ((1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w) / 2) * H : NaN;
        sd[i] = w;
      }
    }
    const C = G.position, k = G.scale.x;
    const low = Math.max(C.y + info.height * G.scale.y, c.low);
    // von der Kamera weg, waagrecht; Weg bis zum Rand des Grundrisses
    S.set(F.x, 0, F.z);
    const sl = S.length();
    let reach = 0;
    if (sl > 0.05) {
      S.divideScalar(sl);
      const a = -G.rotation.y, lx = S.x * Math.cos(a) - S.z * Math.sin(a), lz = S.x * Math.sin(a) + S.z * Math.cos(a);
      reach = k / Math.sqrt((lx / Math.max(0.1, info.halfW)) ** 2 + (lz / Math.max(0.1, info.len / 2)) ** 2);
    }
    const E = HOLO_EDGE, at = { x: 0, y: 0 };
    for (const [f, behind] of HOLO_TRY) {
      const lw = shown.w * f, lh = shown.h * f;
      for (const sf of HOLO_AWAY) {
        if (sf && !reach) break;
        const bx = C.x + S.x * reach * sf, bz = C.z + S.z * reach * sf;
        const w0 = wpp(Q.set(bx, low, bz));
        if (!(w0 > 0)) continue;
        let y = low + Math.max(HOLO_GAP[1], HOLO_GAP[0] * w0), sh = 0, ok = false;
        const top = Number.isFinite(c.ceil) ? c.ceil : y + 1000;
        const anchor = (yy) => Q.set(bx, yy, bz).addScaledVector(R, sh);
        for (let it = 0; it < 6 && y <= top; it++) {
          const wp = wpp(anchor(y));
          if (!(wp > 0)) break;
          scr(Q, at);
          // waagrecht in den freien Teil des Bilds: zwischen den Rändern und
          // den Knöpfen in ihrer Höhe; passt sie nicht dazwischen, hier nicht
          let lo = safe.l, hi = W - safe.r;
          for (const q of safe.rects) {
            if (q.b <= at.y - lh - E || q.t >= at.y + E) continue;
            if ((q.l + q.r) / 2 < at.x) lo = Math.max(lo, q.r + E); else hi = Math.min(hi, q.l - E);
          }
          if (lw > hi - lo) break;
          const d = Math.min(0, hi - (at.x + lw / 2)) + Math.max(0, lo - (at.x - lw / 2));
          if (Math.abs(d) > 0.5) { sh += d * wp; scr(anchor(y), at); }
          // im Bild in ihrer Breite: der ganze Rumpf darunter, und was vor ihr
          // steht und sie im Bild berührt, auch
          let need = Infinity;
          const x0 = at.x - lw / 2 - E, x1 = at.x + lw / 2 + E, y0 = at.y - lh - E, y1 = at.y + E, dl = depth(Q);
          for (let i = 0; i < n; i++) if (sx[i] > x0 && sx[i] < x1 && sy[i] < need && !(behind && sd[i] > dl)) need = sy[i];
          for (let i = 0, j = 0; i < nb; i++, j += 5) {
            if (!(bs[j + 4] < dl) || bs[j + 1] < x0 || bs[j] > x1 || bs[j + 3] < y0 || bs[j + 2] > y1) continue;
            if (bs[j + 2] < need) need = bs[j + 2];
          }
          if (at.y <= need - E) { ok = true; break; }
          // so hoch, dass die Unterkante im Bild bei need - E liegt
          if (scr(anchor(top), at).y > need - E) break;
          let a = y, b = top;
          for (let i = 0; i < 18; i++) {
            const mid = (a + b) / 2;
            if (scr(anchor(mid), at).y > need - E) a = mid; else b = mid;
          }
          y = b;
        }
        if (!ok) continue;
        // ganz im Bild
        scr(anchor(y), at);
        if (at.y - lh < safe.t) continue;
        // Decke und Raum: Punkte der Tafel
        const wp = wpp(Q), hw = lh * wp, ww = lw * wp;
        if (y + U.y * hw > c.ceil) continue;
        let out = false;
        if (c.free) for (let i = 0; i <= 4 && !out; i++) for (let j = 0; j <= 3 && !out; j++) {
          V.copy(Q).addScaledVector(R, (i / 4 - 0.5) * ww).addScaledVector(U, (j / 3) * hw);
          out = !c.free(V);
        }
        if (out) continue;
        return { A: anchor(y).clone(), f };
      }
    }
    return null;
  }
  return {
    el,
    set onShow(fn) { onShow = fn; },
    text(id, t) { if (id && t?.name) texts.set(id, t); },
    safe(s) {
      for (const k of ['l', 't', 'r']) if (Number.isFinite(s?.[k])) safe[k] = Math.max(HOLO_EDGE, s[k]);
      if (Array.isArray(s?.rects)) safe.rects = s.rects;
    },
    // Wo der Name gerade im Bild steht ({ l, r, t, b }) oder null. Er liegt als
    // Text über der Leinwand, also vor allem, was in ihr gezeichnet ist: Das
    // Fenster der Auswahl (hangar-holo3d.js) bleibt deshalb unter ihm.
    rect() { return box; },
    // je Bild nach der Kamera; c: { camera, w, h, rest, group, info, low,
    // ceil, boxes, more, free }. true, solange sie sich auf- oder abbaut
    frame(now, c) {
      // Auf- und Abbau nach der Uhr, auch wenn Bilder ausfallen; Gleiten gedeckelt
      // Stand sie still, lief womöglich lange kein Bild: dann zählt erst
      // dieses, sonst wäre sie beim Wechsel nach einer Pause sofort weg
      const steady = power === 0 || power === 1;
      const step = steady ? 1 / 60 : Math.min(1, Math.max(0, (now - last) / 1000)), dt = Math.min(0.1, step);
      last = now;
      const G = c.group, id = G?.userData.id ?? null, t = id ? texts.get(id) : null;
      // Oberseite des Rumpfs ablesen, ein Stück je Bild
      if (G && c.info && tops?.G !== G) tops = { G, it: holoTops(G, c.info), pts: null };
      if (tops?.it) {
        const r = tops.it.next();
        if (r.done) { tops.pts = r.value; tops.it = null; }
      }
      // gewollt: dieser Text; ein anderer erst nach dem Abbau des alten
      let goal = c.rest && t && tops && !tops.it ? id : null;
      if (goal && shown && power > 0 && (shown.id !== id || shown.key !== keyOf(t))) goal = null;
      if (goal && (!shown || shown.id !== id || shown.key !== keyOf(t) || shown.N !== sizeOf(c.h) || shown.max !== maxOf(c.w))) set(id, t, c.w, c.h);
      const at = goal ? place(c) : null;
      const was = power;
      power = THREE.MathUtils.clamp(power + (at ? step / (HOLO_MS.on / 1000) : -step / (HOLO_MS.off / 1000)), 0, 1);
      if (at) {
        // im ersten Bild sitzt sie, danach gleitet sie
        const k = !was || !disp.ok ? 1 : 1 - Math.exp(-dt * 12);
        disp.A.lerp(at.A, k); disp.f += (at.f - disp.f) * k; disp.ok = true;
      }
      if (!power) disp.ok = false;
      let vis = power > 0 && !!shown && disp.ok;
      if (vis) {
        const cam = c.camera;
        V.copy(disp.A).project(cam);
        vis = V.z < 1;
        const x = ((V.x + 1) / 2) * c.w, y = ((1 - V.y) / 2) * c.h, f = disp.f;
        const run = power < 1 && !reduceMotion;
        // beim Aufbau ein Zittern um ein, zwei Bildpunkte
        const jx = run ? Math.round((Math.random() - 0.5) * 3) : 0;
        el.style.transform = `translate(${Math.round(x - shown.w / 2) + jx}px, ${Math.round(y - shown.h)}px) scale(${f.toFixed(3)})`;
        // gestaucht wird um die Mitte der Unterkante (transform-origin im CSS)
        box = { l: x - (shown.w * f) / 2, r: x + (shown.w * f) / 2, t: y - shown.h * f, b: y };
        el.style.setProperty('--holo-on', power.toFixed(3));
        el.toggleAttribute('data-run', run);
      }
      el.hidden = !vis;
      if (!vis) box = null;
      // Der Seite melden: an, sobald sie steht; aus erst, wenn sie am
      // stehenden Fahrzeug HOLO_GONE_MS lang keinen Platz findet, nicht im Wechsel
      if (vis) gone = 0;
      else if (goal && !at) gone ||= now;
      else gone = 0;
      const say = vis ? true : gone && now - gone >= HOLO_GONE_MS ? false : told;
      if (say !== told) { told = say; onShow?.(say); }
      return power !== was || (power > 0 && power < 1) || (!!gone && told !== false);
    },
    dispose() { el.remove(); },
  };
}

// ─── Geräusche ────────────────────────────────────────────────────────────
// Die Originalklänge des Hangars (Krisz 20.10.2026 abends, nach drei
// abgelehnten Fassungen aus einem Synthesizer im Browser: „okay nehme die
// audios und mache die animation passend dazu“), seit 21.10.2026 auf den
// flotten Takt geschnitten (Krisz: „gesamt animation ist viel zu langsam“,
// „dampf sound ist super crappy“), ohne Warnton („mach diesen alarm sound
// aus“). Die Dateien liegen in public/hangar/ton
// (scripts/build-hangar-sound.mjs: Stücke der Aufnahmen aneinander, Pegel),
// die Seite gibt Ordner und Version mit (hall.lift.sound). Jeder Klang
// sitzt, wo das Spiel ihn auslöst, nur kürzer:
// - Plattform: Anfahren und Fahrschleife (SND_FADE eingeblendet) beim
//   Losfahren; SND_HIT vor dem Stillstand der Halt, die Schleife blendet
//   dabei aus. Sein Schlag ist der Stillstand.
// - Tor: auf und zu je der Anlauf vom Anfang der Aufnahme, dann ihr Ende;
//   der Anschlag (SND_HIT) fällt auf das Ende der Bahn. Kehrt das Tor
//   unterwegs um, setzt die andere Aufnahme so ein, dass ihr Anschlag
//   wieder auf das Ende fällt.
// Dampf bleibt still: Der mittlere Hangar hat keinen eigenen Klang dafür,
// und die aus anderen Hangars und von Türen passten nicht (Krisz, s. o.).
// Den Warnton des Spiels hat Krisz nach dem Hören verworfen (s. o.).
// Aus der Tiefe und unter dem geschlossenen Tor klingt die Plattform leiser
// und dumpfer (space). Geladen wird erst, wenn der Ton an ist und die Seite
// berührt wurde (Regel der Browser); kein Nachhall dazu, die Aufnahmen
// tragen ihren Raum.
const SND_VOL = 0.5;        // Gesamtlautstärke
const SND_FILES = ['platte-start', 'platte-lauf', 'platte-halt', 'tor-auf', 'tor-zu'];
// Fahrschleife: zwischen start und start + len periodisch (build-hangar-sound.mjs gibt beides aus)
const SND_LOOP = { start: 0.5, len: 4.202222 };
// Schlag der geschnittenen Klänge, s nach ihrem Anfang: Halt beim
// Stillstand, Tor beim Ende der Bahn (build-hangar-sound.mjs schneidet sie
// so und prüft die Werte hier, verify:hangar [16] hält das Tor am Takt)
const SND_HIT = { 'platte-halt': 0.7, 'tor-auf': 1.3, 'tor-zu': 1.3 };
const SND_FADE = 0.4;       // s Ein- und Ausblenden der Fahrschleife (im Spiel 1 s bei 12,5 s Fahrt)
function hangarSound(src = null) {
  const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
  let ctx = null, out = null, pad = null, on = true, buf = null, loading = null, ride = null, gate = null;
  // alles, was gerade klingt oder angesetzt ist: hush() blendet es aus, sonst
  // spielte nach dem Verbergen ein halber Torklang weiter, sobald die Seite
  // wiederkommt (der Zeitgeber steht derweil still)
  const shots = new Set();
  const keep = (s, g) => {
    const h = { s, g };
    shots.add(h);
    s.onended = () => { g.disconnect(); shots.delete(h); };
    return h;
  };
  function make() {
    if (ctx) return ctx;
    if (!AC || !src?.dir) return null;
    try { ctx = new AC(); } catch { return null; }
    // Begrenzer am Ende: Tor und Fahrt zugleich dürfen nicht übersteuern
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -8; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.25;
    out = ctx.createGain();
    out.gain.value = on ? SND_VOL : 0;
    out.connect(lim).connect(ctx.destination);
    // Plattform: eigener Weg mit Tiefpass, für Tiefe und Tor (space)
    const lp = ctx.createBiquadFilter(), g = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 18000; lp.Q.value = 0.5;
    lp.connect(g).connect(out);
    pad = { lp, g };
    return ctx;
  }
  function load() {
    if (loading || !make()) return;
    const v = src.v ? `?v=${src.v}` : '';
    loading = Promise.all(SND_FILES.map((n) => fetch(`${src.dir}${n}.mp3${v}`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((a) => new Promise((ok, no) => ctx.decodeAudioData(a, ok, no)))
      .then((b) => [n, b], () => [n, null])))
      .then((all) => {
        buf = Object.fromEntries(all);
        const miss = all.filter(([, b]) => !b).map(([n]) => n);
        if (miss.length) console.warn(`[hangar] Ton: ${miss.join(', ')} nicht geladen`);
      });
  }
  const live = () => !!ctx && on && ctx.state === 'running' && !!buf;
  // Puffer abspielen: Ziel, Lautstärke, ab Sekunde, in Sekunden ab jetzt
  function play(name, dest, gain = 1, offset = 0, at = 0) {
    const b = buf?.[name];
    if (!b || offset >= b.duration) return null;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = b;
    g.gain.value = gain;
    s.connect(g).connect(dest);
    s.start(ctx.currentTime + 0.005 + at, offset);
    return keep(s, g);
  }
  function fadeOut(h, sec) {
    if (!h) return;
    const t = ctx.currentTime;
    h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(h.g.gain.value, t); h.g.gain.linearRampToValueAtTime(0, t + sec);
    try { h.s.stop(t + sec + 0.05); } catch { /* schon aus */ }
  }
  return {
    // nach einer Berührung der Seite (pointerdown, keydown)
    unlock() {
      if (!on || !make()) return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      load();
    },
    set(v) {
      on = !!v;
      if (on) this.unlock();
      if (!ctx) return;
      out.gain.setTargetAtTime(on ? SND_VOL : 0, ctx.currentTime, 0.05);
      // aus: nichts läuft stumm weiter; wieder an, setzt fx.frame Fahrt und Tor an der Stelle an
      if (!on) this.hush();
    },
    get on() { return on; },
    get live() { return live(); },
    get riding() { return !!ride; },
    get gating() { return !!gate; },
    // Seite verborgen: anhalten. Was lief, verstummt; die Bewegung läuft
    // derweil nach der Uhr weiter, also setzt fx.frame Fahrt und Tor beim
    // Wiederkommen an der richtigen Stelle neu an (rideOn, gate).
    pause(hidden) {
      if (!ctx) return;
      if (hidden) { this.hush(); ctx.suspend().catch(() => {}); } else if (on) ctx.resume().catch(() => {});
    },
    hush() {
      if (!ctx) return;
      for (const h of shots) fadeOut(h, 0.05);
      shots.clear();
      ride = null; gate = null;
    },
    // Plattform fährt los: Anfahren und die Schleife, SND_FADE eingeblendet
    rideStart() {
      if (!live()) return;
      if (ride) for (const h of [ride.loop, ride.start]) fadeOut(h, 0.15);
      ride = { start: play('platte-start', pad.lp, 1) };
      this.rideOn(SND_FADE);
    },
    // Schleife sicherstellen (nach Umkehr, Wiederkommen, Einschalten)
    rideOn(fade = 0.3) {
      if (!live()) return;
      if (ride?.loop) return;
      const b = buf['platte-lauf'];
      if (!b) return;
      const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + 0.005;
      s.buffer = b; s.loop = true;
      s.loopStart = SND_LOOP.start; s.loopEnd = SND_LOOP.start + SND_LOOP.len;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + fade);
      s.connect(g).connect(pad.lp);
      s.start(t, SND_LOOP.start + Math.random() * SND_LOOP.len);
      ride = { ...(ride ?? {}), loop: keep(s, g) };
    },
    // Halt (SND_HIT vor dem Stillstand, late ms zu spät): Schlag beim
    // Stillstand, Schleife und Anfahren blenden aus
    rideHalt(late = 0) {
      if (ride) { for (const h of [ride.loop, ride.start]) fadeOut(h, SND_FADE); ride = null; }
      if (live()) play('platte-halt', pad.lp, 1, Math.max(0, late) / 1000);
    },
    // Tor auf oder zu, die Bahn endet in left s: Der Anschlag fällt dorthin
    // (nach einer Umkehr setzt die Aufnahme mitten drin ein)
    gate(dir, left) {
      if (gate) { fadeOut(gate, 0.12); gate = null; }
      if (!live()) return;
      const name = dir === 'open' ? 'tor-auf' : 'tor-zu', offset = SND_HIT[name] - left;
      gate = play(name, out, 1, Math.max(0, offset), Math.max(0, -offset));
      if (gate && offset > 0.05) { const t = ctx.currentTime; gate.g.gain.setValueAtTime(0, t); gate.g.gain.linearRampToValueAtTime(1, t + 0.08); }
      if (gate) { const h = gate; h.s.addEventListener('ended', () => { if (gate === h) gate = null; }); }
    },
    gateDone() { gate = null; },
    // je Bild: Tiefe der Plattform 0..1, Tor über ihr geschlossen 0..1
    space(depth, cover) {
      if (!pad) return;
      const m = Math.min(1, 0.5 * depth + 0.5 * cover * Math.min(1, depth * 4)), t = ctx.currentTime;
      pad.lp.frequency.setTargetAtTime(250 + 17750 * Math.pow(1 - m, 2.5), t, 0.1);
      pad.g.gain.setTargetAtTime(1 - 0.45 * m, t, 0.1);
    },
    dispose() { if (ctx) ctx.close().catch(() => {}); ctx = null; pad = null; buf = null; loading = null; ride = null; gate = null; shots.clear(); },
  };
}

// ─── Werkhalle für Bodenfahrzeuge ───────────────────────────────────────
// Krisz am 24.10.2026: „du machst da ein durchgang hin, baust eine werkstatt
// halle, wenn man ground vehicle auswählt fährt die kamera da rein, da kann
// man ground vehicle loadouts machen undso […] in der werkstatthalle
// reinfahrend soll das ausgewählte fahrzeug auch nach oben fahren und
// nacheinander die lichter im hintergrund beginnend zum vordergrund
// arbeitend angehen bis schließlich das mittlere spotlight licht angeht,
// wenn die kamera ankommt und das fahrzeug gleichzeitig angekommen sind.“
// Bodenfahrzeug heißt Ort 'werk' in der Modellliste der Seite
// (HangarApp.astro: vehicles.json isSpaceship === false, dazu die
// Gravlev-Räder mit isGravlev, Krisz 25.10.2026). Eine Ausnahme von
// „keine automatischen Kamerafahrten“ (18.10.2026): nur dieser Ortswechsel.
//
// Die Werkhalle ist die große Garage der Hightech-Städte aus dem Spiel
// (New Babbage, PC-Lauf 24.10.2026, public/hangar/werkhalle/; Maße, Tor und
// Leuchtkörper in ihrer json). Sie steht hinter der Rückwand der Westnische,
// ihr Tor ist der Durchgang.
//
// Maße in Hallenmetern ab der Bodenmitte der Halle, wie vHgP im
// Hallenshader (Modell minus hallSpot, Boden 0, x nach Osten). Die
// Westnische liegt bei x -51..-36 und z -15..15, ihre Rückwand bei x -51,
// ihre Decke 8,6 m hoch.
//   garage: id im Manifest (werkhalle); x: Torebene (z = 0 der Garage), ihr
//     Raum reicht nach -x (Garage z -> Halle -x, Garage x -> Halle z), ihr
//     Boden (floorY) auf 0; vorn: Dreiecke ganz vor dieser Garagen-z
//     (Rahmen, Torwand) bleiben stehen, wenn die Garage verborgen ist;
//     s: Maßstab der Garage um ihre Torebene (Krisz, 25.10.2026: „wir
//     können die werkstattwände und decke bisschen erweitern“; vorher 1).
//     Ihre Maße aus der json zählen mal s, Leuchten und Tor wachsen mit;
//     Bühne, Grube, Spot und Durchgang nicht
//   tuer: Schnitt in der Rückwand, b breit und h hoch, mittig auf z 0 (im
//     Tor der Garage, das dahinter steht, mit s größer als der Schnitt: Die
//     Blende der Garage deckt den Rand dazwischen); tief: bis zur
//     Torebene; Rahmen rahmen breit und vor weit in die Nische (deckt die
//     Schnittkante)
//   tor: Torebene x; die vier Blätter der Garage fahren in ms auf (Bahnen
//     des Spiels aus der json, schneller abgespielt)
//   raum: Halle der Garage zwischen den Pfeilern (Kamera bleibt darin), h
//     die lichte Höhe
//   feld: Hebebühne, Mitte x/z, halbe Maße hx (längs, Bug zum Tor) und hz,
//     im ebenen Mittelfeld; Grube tief; Rand: Warnstreifen so breit um die
//     Öffnung; buehne: Knoten der Plattform in der Bühnendatei
//   reihen: Bänder in Garagen-z, von hinten nach vorn (so gehen sie an,
//     einzeln nacheinander, WERK_STUFEN): je Band eine Lampenreihe der
//     Garage (alle 4 m); Leuchten und Leuchtflächen darin, auch die
//     Hängeleuchten der Decke darunter, gehen zusammen an
//   lampen: Leuchtkörper (Netz, ab Höhe) aus der json, die im Shader
//     leuchten, je höchstens je Band (niedrig eine je Band)
//   spot: Strahler über der Bühne, Höhe und Kegel innen/außen in Grad
//     (weicher Rand: Krisz, 24.10.2026, „den spotlight softer“; vorher 16/30)
//   logo: Logo der Rückwand (Kasten in Hallenmetern) rückt über den Rahmen:
//     neue Unterkante unten, Maßstab s um seine Mitte
//   frei: Möbel der Halle mit Bezugspunkt hier weichen dem Weg zum Durchgang
//   bahn: Weg der Kamera (werkPath): ab x vor in der Halle tief auf Höhe y
//     (höchstens 55 % der Durchgangshöhe), nische m vor der Rückwand mittig,
//     aus m hinter der Torebene in der Garage; zurueck: Ende der Fahrt
//     hinaus [x, y] auf der Achse, mit Blick zum Schiff (Krisz, 25.10.2026:
//     „einfach durch das tor, dann leicht nach oben thats it“; vorher die
//     Startansicht der Halle quer durch sie), im Anflug (x bis vor)
// verify:hangar-hall [18] liest diesen Block.
const WERK = /* werk */ {
  "halle": "revelyork-single",
  "garage": { "id": "ht-garage-lrg", "x": -52.0, "vorn": 1.0, "s": 1.2 },
  "tuer": { "x": -51.0, "b": 16.3, "h": 6.55, "tief": 1.0, "rahmen": 0.3, "vor": 0.15 },
  "tor": { "x": -52.0, "ms": 1800 },
  "raum": { "x": [-99.0, -52.0], "z": [-14.4, 14.4], "h": 8.1 },
  "feld": { "x": -71.8, "z": 0, "hx": 8.2, "hz": 6.4, "tief": 7, "rand": 0.45, "buehne": "buehne_lift_m" },
  "reihen": [[33, 41], [29, 33], [25, 29], [21, 25], [17, 21], [13, 17], [9, 13], [5, 9], [-1, 5]],
  "lampen": { "netze": ["light_panel_1_d", "light_fixture_rectangular_e"], "ab": 7, "je": 2 },
  "spot": { "y": 7.4, "innen": 5, "aussen": 36 },
  "logo": { "x": [-51.4, -50.6], "y": [4.3, 7.9], "z": [-3.6, 3.4], "unten": 6.95, "s": 0.42 },
  "frei": { "x": [-51, -46.5], "z": [-9.5, 9.5] },
  "bahn": { "vor": -26, "nische": 7, "y": 2.4, "aus": 4, "zurueck": [-26, 5.0] }
} /* /werk */;
// Das Fahrzeug steht mit dem Bug zum Durchgang (+x); die Kamera sieht es
// von vorn, mittig und knapp über Augenhöhe, mit dem Durchgang im Rücken
// und der Rückwand im Bild (Krisz, 24.10.2026, mit Bild: „in dieser
// position ungefähr soll die kamera enden“; vorher von vorn links oben)
const WERK_YAW = Math.PI / 2;
const WERK_HOME_DIR = new THREE.Vector3(1, 0.12, 0).normalize();
// Hebebühne: Fahrzeit hinab und hinauf (wie das Schiffsfeld), unten steht
// sie 0,5 m über der Sohle der Grube
const WERK_DOWN_MS = 1900, WERK_UP_MS = 2800;
const WERK_PAD_DOWN = -(WERK.feld.tief - 0.5);
// Fahrt der Kamera zwischen Halle und Werkhalle: Dauer aus der Weglänge in
// Hallenmetern (s = a + Weg / v, gedeckelt). Das Tor ist so viel früher
// offen, als die Kamera es erreicht (ms).
const WERK_TRIP = { a: 1.6, v: 22, min: 4.2, max: 6.4 };
// So lange wartet das erste Bild auf die Halle, wenn der Aufruf im Leitstand
// beginnt (showShip, o.sitz), statt 6 s: Dort gibt es ohne Halle nichts zu
// zeigen. Danach kommt das Schiff allein, und die Kamera fährt hinauf, sobald
// die Halle steht (leitGo).
const SITZ_FRIST = 30000;
const WERK_TOR_VOR = 1200;

// Leitstand (13.11.2026). Krisz will die Seite nach und nach in die Halle
// holen; der erste Ort dafür ist der Glaskasten über der Südtür, den die
// Halle schon hat (Spielassets: Pult mit drei Monitoren, Stühle,
// Pflanzkästen). Auf dem mittleren Monitor des Pults läuft die Seite selbst:
// Die Kamera fährt hinauf und setzt sich gerade davor, die Seite legt ihr
// Fenster genau über das Fenster auf dem Glas (onPlace nennt das Rechteck).
// Den Ausschlag gab die Leiste des Terminals: „da oben ist ein menü wo man
// so hin und her switchen kann ohne seite nezuladen“ (Halle und Schiff
// bleiben geladen).
// Bis zum 14.11.2026 stand dafür ein eigener Schirm frei im Raum, südlich
// vor den Monitoren. Krisz: „es gibt in den control raum allerdings jetzt 2
// bildschirme infront of each other“ und „da ist son deko desktop auf dem
// tisch, wir können das mal so umbauen dass unser bildschirmscreen wirklich
// auf einem bildschirm drauf ist der in den control raum sitzt“. Seither
// gehört das Glas des mittleren Monitors dem Terminal, und im Raum steht
// nur, was das Spiel hineingestellt hat.
// Maße je Halle in Hallenmetern (Feldmitte, Boden 0, Bug nach -z), gemessen
// an der Gladius, also ohne Zuwachs; mit HALL_GROW rückt alles mit der
// Südwand (leitAt). schirm: das Glas dieses Monitors, wie es im Modell steht
// (seine Südseite, den Stühlen zugewandt): Mitte, Breite b und Höhe h,
// Rundung der Ecken (ecke) und saum, so viel Glas bleibt um das Fenster der
// Seite (alles m). Das Glas ist 3,8-mal so breit wie hoch, eine Seite der
// Website braucht eher 16 zu 9: Ihr Fenster steht darum in der Mitte des
// Glases, so hoch wie dieses ohne Saum und so breit, wie form es verlangt.
// form: Höhe zu Breite des Fensters, in diesen Grenzen so, wie das freie
// Bild ist; fov, d: Wunschwinkel und Grenzen des Abstands (die Kamera sitzt
// am Platz vor dem Pult, über dem mittleren Stuhl); rand: so viel Luft
// bleibt im Bild um das Fenster der Seite (px); glas: Ebene der Glasfront
// und Höhe, in der die Kamera sie kreuzt (über dem Querholm); innen: Höhe
// unter der abgehängten Decke (Lichtbänder auf 19,0 ab z 61); raum: der
// lichte Raum von der Glasfront bis zur Rückwand und vom Boden bis unter
// diese Decke, in dem die Kamera vor dem Terminal bleiben muss
// (verify:hangar-orte rechnet das für viele Fenstergrößen nach und misst
// das Glas am ausgelieferten Modell); bank: wo die Monitore des Pults
// stehen (leitBuild warnt, wenn das Modell sie woanders hat).
// Seit der Large-Halle (14.11.2026) muss der Monitor nicht mehr nach Süden
// zeigen: schirm.dreh und schirm.neig (Grad, leitAchsen) nennen, wohin sein
// Glas sieht, die Kamera sieht ihm gerade ins Gesicht, und d zählt entlang
// dieser Blickachse. schirm.fase: die Ecken des Glases sind gefast statt
// rund; schirm.mat: Material des Glases, wenn der Monitor im Modell der
// Halle selbst steht (dann ohne bank); voll: Quader, in die die Kamera nie
// gerät (Pult, Stühle).
// Unter dieser Reichweite (m) ist ein Flächenlicht nur Glimmen an seiner
// Leuchte (Bodenleuchten: 0,1 m). Zusammengelegt würde daraus eine Lampe
// mit Metern Reichweite, die es im Spiel nicht gibt.
export const LAMP_MIN_RADIUS = 1;
// Welche Einträge einer <halle>.lights.json die Bühne setzt (loadHallLights):
// mit Ort und Stärke, kein Umgebungslicht (das hellt nur flächig auf, die
// Umgebungskugel aus der Halle übernimmt es) und kein Flächenlicht unter
// LAMP_MIN_RADIUS. Bleibt keiner, steht die Halle mit dem Bühnenlicht. Eine
// Regel für Bühne und Tor: verify:hangar-hallen zählt mit ihr, was von der
// ausgelieferten Datei wirklich leuchtet (Befund von CodeRabbit an PR #371:
// das Tor zählte erst jeden Eintrag, auch die, die hier wegfallen).
export const hallLampeGilt = (l) => !!l && Array.isArray(l.pos) && l.intensity > 0 && l.type !== 'ambient'
  && !(l.type === 'area' && (l.radius || 0) < LAMP_MIN_RADIUS);

export const HALL_LEIT = {
  'revelyork-single': { schirm: { x: 0.1215, y: 17.7925, z: 57.555, b: 3.107, h: 0.817, ecke: 0.049, saum: 0.03 }, form: [0.5, 0.8], fov: 40, d: [1, 2.2], rand: 18, glas: { z: 56.05, y: 19.4, x: 4.8 }, innen: 18.7, raum: { x: [-12, 12], y: [16, 19.01], z: [56.05, 67.62] }, bank: { x: [-2.87, 3.04], y: [17.0, 18.2], z: [57.54, 58.44] } },
  // Large-Halle (util_a, 14.11.2026): der Kontrollraum der Landefelder über
  // dem Eingang (Boden 17,5, Decke 21,0, Glasfront bei z 91,17). An seiner
  // Rückwand steht der Arbeitsplatz der Verwaltung: Pult mit zwei Stühlen,
  // darüber ein großer Bildschirm, 15° nach vorn geneigt, das Gesicht zur
  // Halle. Sein Glas gehört dem Terminal (im Modell ein ausgeschalteter
  // Schirm, ein Achteck mit gefasten Ecken; gemessen am gebauten Modell).
  // Die Kamera sitzt davor im Gang, nördlich der Stühle, zwischen dem großen
  // Schirm links und der Reihe der sechs Anzeigen rechts, die ab z 100,7
  // von der Decke hängen (raum); in Pult und Stühle hinein darf sie nie
  // (voll). Der Monitor steht hier im Modell der Halle selbst (mat), nicht
  // in einer Einrichtung: darum kein bank.
  // Alle Höhen zählen ab dem Boden, den das Manifest der Halle nennt (floor:
  // die Oberseite ihrer Landefläche, im Modell bei 2,501). Die erste Fassung
  // war gegen 2,25 gemessen, die Höhe der Torflügel darunter: So hoch lotete
  // der Build, bevor die Halle ihren eigenen Aufzug bekam. Das Fenster der
  // Seite stand damit 25 cm über dem Glas und ragte über den Rahmen des
  // Bildschirms hinaus. Gefunden hat es verify:hangar-orte [8] beim ersten
  // Lauf gegen das ausgelieferte Modell („trägt die Halle kein … Glas“).
  'util-lrgtop': { schirm: { x: -6.2808, y: 19.6959, z: 103.837, b: 2.6661, h: 1.5403, ecke: 0.087, fase: true, saum: 0.03, dreh: 180, neig: 15, mat: 'screen_off_01' }, form: [0.5, 0.8], fov: 40, d: [2, 4.4], rand: 18, glas: { z: 91.17, y: 19.9, x: 4.8 }, innen: 19.75, raum: { x: [-8, -4], y: [17.5, 20.5], z: [97.5, 104.1] }, voll: [{ x: [-8, -4.4], y: [17.5, 18.95], z: [102.45, 104.1] }] },
  // Small- und Medium-Halle (18.11.2026): derselbe Kontrollraum wie in der
  // Large-Halle, um 180° gedreht vor dem Bug (-z), das Gesicht des Monitors
  // nach +z zur Halle. Gemessen an den gebauten Modellen: Monitor (6,2808,
  // 19,6969, -43,837) und (6,2808, 19,6969, -67,837), 2,6661 × 1,5403 m, 15°
  // geneigt; Glasfront bei z -31,175 und -55,176, Boden des Raums in beiden
  // 17,5 über dem Boden der Halle. Alles Übrige wie in Large, gespiegelt
  // (x → −x, z → 60 − z und 36 − z).
  // Medium stand bis zum 29.11.2026 1,9 cm höher (Monitor 19,7159, Raum ab
  // 17,519): Ihre leichtere Stufe LOD 1 lotete den Boden bei 6,481 statt
  // 6,5. Seit Medium aus der vollen Stufe kommt (Paket Q5), lotet sie 6,5
  // wie Small, und verify:hangar-orte [8] fand das Glas 1,8 cm unter dem
  // Fenster der Seite („… am Glas hinauf von -0.788 bis 0.752 …“).
  'util-smltop': { schirm: { x: 6.2808, y: 19.6969, z: -43.837, b: 2.6661, h: 1.5403, ecke: 0.087, fase: true, saum: 0.03, neig: 15, mat: 'screen_off_01' }, form: [0.5, 0.8], fov: 40, d: [2, 4.4], rand: 18, glas: { z: -31.175, y: 19.9, x: 4.8 }, innen: 19.75, raum: { x: [4, 8], y: [17.5, 20.5], z: [-44.1, -37.5] }, voll: [{ x: [4.4, 8], y: [17.5, 18.95], z: [-44.1, -42.45] }] },
  'util-medtop': { schirm: { x: 6.2808, y: 19.6969, z: -67.837, b: 2.6661, h: 1.5403, ecke: 0.087, fase: true, saum: 0.03, neig: 15, mat: 'screen_off_01' }, form: [0.5, 0.8], fov: 40, d: [2, 4.4], rand: 18, glas: { z: -55.176, y: 19.9, x: 4.8 }, innen: 19.75, raum: { x: [4, 8], y: [17.5, 20.5], z: [-68.1, -61.5] }, voll: [{ x: [4.4, 8], y: [17.5, 18.95], z: [-68.1, -66.45] }] },
  // XL-Halle (18.11.2026): zwei Kontrollräume wie der der Large-Halle, einer
  // an jeder Stirnseite. Der Terminal sitzt im Raum hinter dem Heck (+z),
  // wie in Large: dort Monitor (-6,2808, 19,7039, 175,837), Glasfront bei z
  // 163,174, Pult und Stühle; alles 72 m weiter als in Large und 8 mm höher
  // (die XL lotet ihren Boden bei 2,493 statt 2,501), am gebauten Modell
  // nachgemessen. Das Glas der Front ist hier gefrostet
  // (glass_util_frosted_a).
  'util-xltop': { schirm: { x: -6.2808, y: 19.7039, z: 175.837, b: 2.6661, h: 1.5403, ecke: 0.087, fase: true, saum: 0.03, dreh: 180, neig: 15, mat: 'screen_off_01' }, form: [0.5, 0.8], fov: 40, d: [2, 4.4], rand: 18, glas: { z: 163.174, y: 19.908, x: 4.8 }, innen: 19.758, raum: { x: [-8, -4], y: [17.508, 20.508], z: [169.5, 176.1] }, voll: [{ x: [-8, -4.4], y: [17.508, 18.958], z: [174.45, 176.1] }] },
};
/**
 * Achsen eines Monitors in Hallenmetern: X nach rechts (von vorn gesehen), Y
 * am Glas nach oben, Z aus dem Glas heraus zum Betrachter. Ohne Angaben
 * zeigt er nach Süden (+z) und steht senkrecht, wie der des Pults in der
 * Halle von Revel & York. dreh: Grad um die Hochachse (180: Gesicht nach
 * Norden, zur Halle); neig: Grad nach vorn geneigt (die Oberkante kommt dem
 * Betrachter entgegen).
 *   leitAchsen({ dreh: 180, neig: 15 }) -> { X: [-1, 0, 0], Y: [0, 0.966, -0.259], Z: [0, -0.259, -0.966] }
 * @param {{ dreh?: number, neig?: number }} S
 * @returns {{ X: number[], Y: number[], Z: number[] }}
 */
export function leitAchsen(S) {
  const a = ((S.dreh ?? 0) * Math.PI) / 180, p = ((S.neig ?? 0) * Math.PI) / 180;
  // 180° ohne den Rest von sin π: Die Achsen eines gerade stehenden Monitors bleiben ganze Zahlen
  const ca = S.dreh === 180 ? -1 : Math.cos(a), sa = S.dreh === 180 ? 0 : Math.sin(a), cp = Math.cos(p), sp = Math.sin(p);
  return { X: [ca, 0, -sa], Y: [sa * sp, cp, ca * sp], Z: [sa * cp, -sp, ca * cp] };
}
// Weiter als so öffnet sich der Bildwinkel vor dem Terminal nicht (Grad);
// so viel Luft hält die Kamera zu Boden und Decke des Leitstands (m)
export const LEIT_FOV_MAX = 62, LEIT_LUFT = 0.3;
/**
 * Stellung der Kamera vor dem Terminal: gerade vor dem Monitor (das Fenster
 * der Seite bleibt im Bild ein Rechteck), so weit weg und so verschoben, dass
 * es das freie Stück der Bühne füllt. Das Fenster steht mitten auf dem Glas
 * (L.schirm), so hoch wie dieses ohne Saum; seine Breite folgt der Form des
 * freien Stücks (L.form).
 *   leitFit(1600, 900, { l: 132, t: 94, r: 1468, b: 790 }, HALL_LEIT['revelyork-single'])
 *   -> { b: 1.453, h: 0.757, d: 1.345, fov: 40, dx: 0, dy: -0.009, s: 919.4, rect: { l: 132, t: 94, r: 1468, b: 790 } }
 * @param {number} W Breite der Bühne (px) @param {number} H Höhe (px)
 * @param {{ l: number, t: number, r: number, b: number }} frei Rechteck im Bild, das das Fenster füllen darf
 * @param {{ schirm: { y: number, b: number, h: number, saum: number }, form: number[], fov: number, d: number[], raum?: { y: number[] } }} L
 * @returns {{ b: number, h: number, d: number, fov: number, dx: number, dy: number, s: number, rect: { l: number, t: number, r: number, b: number } }}
 *   b, h: Fenster der Seite in Metern (h sonst die Höhe des Glases ohne
 *   Saum, kleiner nur, wo der Bildwinkel an LEIT_FOV_MAX stößt); d: Abstand;
 *   fov: Bildwinkel (Grad, senkrecht);
 *   dx, dy: Kamera gegen die Mitte des Glases (m, +x rechts im Bild, +y oben);
 *   s: px je Meter; rect: das Fenster im Bild
 */
export function leitFit(W, H, frei, L) {
  const fw = Math.max(1, frei.r - frei.l), fh = Math.max(1, frei.b - frei.t), S = L.schirm;
  const form = Math.min(L.form[1], Math.max(L.form[0], fh / fw));
  // so hoch wie das Glas ohne Saum; breiter als das Glas wird es nie
  let b = Math.min(S.b - 2 * S.saum, (S.h - 2 * S.saum) / form), h = b * form;
  // px je Meter, bei denen das Fenster gerade hineinpasst
  let s = Math.min(fw / b, fh / h);
  // Abstand beim Wunschwinkel, in den Grenzen des Raums; der Winkel gleicht aus
  const d = Math.min(L.d[1], Math.max(L.d[0], H / 2 / Math.tan((L.fov * Math.PI) / 360) / s));
  let fov = (2 * Math.atan(H / 2 / (s * d)) * 180) / Math.PI;
  // Ein schmales freies Stück in einem hohen Fenster verlangte am fernen Ende
  // des Abstands einen Weitwinkel. Der Bildwinkel bleibt bei LEIT_FOV_MAX;
  // beim engeren Winkel füllte dasselbe Fenster aber mehr vom Bild, als frei
  // ist (800 × 1500 mit offener Schiffsauswahl: 25 px über den Rand der
  // Bühne, Review PR #355). Darum wird es dort in Metern kleiner, sein
  // Rechteck im Bild bleibt das freie Stück.
  if (fov > LEIT_FOV_MAX) {
    fov = LEIT_FOV_MAX;
    const eng = H / 2 / Math.tan((fov * Math.PI) / 360) / d;
    b *= s / eng; h = b * form; s = eng;
  }
  const cx = (frei.l + frei.r) / 2;
  // Liegt das freie Stück weit unter oder über der Bildmitte und ist es
  // klein, stiege die Kamera sonst bis an die Decke: Sie bleibt im Raum, das
  // Fenster rückt dafür im Bild ein Stück aus der Mitte des freien Stücks.
  let dy = ((frei.t + frei.b) / 2 - H / 2) / s;
  // Vor einem geneigten Monitor steht sie um d · sin tiefer als seine Mitte,
  // und ein Meter am Glas hinauf hebt sie nur um cos.
  if (L.raum) {
    const p = ((S.neig ?? 0) * Math.PI) / 180, ab = d * Math.sin(p), c = Math.cos(p);
    dy = Math.min((L.raum.y[1] - LEIT_LUFT - S.y + ab) / c, Math.max((L.raum.y[0] + LEIT_LUFT - S.y + ab) / c, dy));
  }
  const cy = H / 2 + dy * s;
  return { b, h, d, fov, dx: -(cx - W / 2) / s, dy, s, rect: { l: cx - (b * s) / 2, t: cy - (h * s) / 2, r: cx + (b * s) / 2, b: cy + (h * s) / 2 } };
}
// So lange blendet der Monitor zwischen Ruhe (LEIT_DIM) und voller Helligkeit.
// In Ruhe stand er bei 0,6 und wirkte neben den Monitoren des Spiels wie aus
// (Krisz 14.11.2026: „es geht aber besser alles“).
const LEIT_FADE_MS = 500, LEIT_DIM = 0.8;
// Farben auf dem Glas: Grund, Schrift und Akzent der Hangarseite (--bg,
// --text, --accent), Linien im Blau der Monitore daneben (r, g, b)
const LEIT_FARBE = { glas: '#060d17', grund: '#0b0d12', marke: '#f5a623', schrift: '#e9edf5', blau: '120, 205, 255' };
// Schriften der Seite (public/assets/fonts.css) für das Bild auf dem Glas
const LEIT_ORB = "'Orbitron', 'Rajdhani', system-ui, sans-serif", LEIT_UI = "'Rajdhani', 'Barlow', system-ui, sans-serif";
const LEIT_FONTS = ['700 16px Orbitron', '900 16px Orbitron', '600 16px Rajdhani', '700 16px Rajdhani'];
/** Marke von VerseBase im Fenster des Terminals: Breite (Anteil der Fensterbreite) und Mitte (Anteil der Fensterhöhe von oben) */
export const LEIT_MARKE = { b: 0.07, y: 0.36 };
/** Wortmarke unter der Marke: Oberkante so weit unter der Mitte der Marke und Schriftgröße (Anteile der Fensterbreite), Sperrung in em */
export const LEIT_WORT = { ab: 0.052, h: 0.019, ls: 0.18 };
/**
 * Wer zuletzt am Terminal angemeldet war, für das Bild auf dem Glas: nur was
 * gezeichnet werden darf (Name gekürzt, Zeichen höchstens vier, Farbe #rrggbb).
 *   leitWerVon({ name: 'Ada', zeichen: 'A', farbe: '#2dd4ff' }) → { name: 'Ada', zeichen: 'A', farbe: '#2dd4ff' }
 *   leitWerVon({ name: '', zeichen: 'x' }) → null   (ohne Namen steht nichts da)
 * @param {unknown} v @returns {{ name: string, zeichen: string, farbe: string } | null}
 */
export function leitWerVon(v) {
  const name = typeof v?.name === 'string' ? v.name.trim().slice(0, 60) : '';
  if (!name) return null;
  const zeichen = [...(typeof v.zeichen === 'string' ? v.zeichen.trim() : '')].slice(0, 4).join('') || ([...name.replace(/^@+/, '')][0] ?? '◆').toUpperCase();
  return { name, zeichen, farbe: typeof v.farbe === 'string' && /^#[0-9a-f]{6}$/i.test(v.farbe) ? v.farbe : '#2dd4ff' };
}
/**
 * Das Sperrbild des Terminals: was das Fenster der Seite zeigt, solange keine
 * Seite darin steht. Der Monitor der Halle zeichnet es aufs Glas (leitDraw),
 * die Anmeldung der Seite nimmt dasselbe Bild als ihren Grund
 * (Haken bild von initTerminal, assets/hangar-terminal.js): ein Bild aus einer Quelle,
 * damit beim Hinsetzen nichts springt. Alle Maße hängen an der Breite w
 * (u = w / 100, wie cqw im Stil der Anmeldung). Wörter stehen hier keine
 * außer dem Namen der Seite und „Terminal“, das in beiden Sprachen gleich
 * heißt; alles Übrige sagt die Anmeldung aus dem Markup.
 * @param {CanvasRenderingContext2D} g
 * @param {number} x @param {number} y @param {number} w @param {number} h Fenster in px der Leinwand
 * @param {{ uhr?: string, wer?: { name: string, zeichen: string, farbe: string } | null }} o
 *   uhr 'HH:MM' (leer: keine Uhr), wer: die Sitzung unten in der Mitte
 */
export function leitFenster(g, x, y, w, h, o = {}) {
  const u = w / 100, cx = x + w / 2, my = y + LEIT_MARKE.y * h, blau = (a) => `rgba(${LEIT_FARBE.blau}, ${a})`;
  // gesperrte Schrift: Zeichen einzeln, die Sperrung steht zwischen ihnen (nicht hinter dem letzten)
  const text = (str, px, py, size, font, color, align = 'left', ls = 0, farben = null) => {
    g.font = `${font.w} ${size}px ${font.f}`; g.textBaseline = 'middle'; g.textAlign = 'left';
    const ch = [...str], ws = ch.map((c) => g.measureText(c).width), sum = ws.reduce((a, c) => a + c, 0) + ls * size * (ch.length - 1);
    let at = align === 'center' ? px - sum / 2 : align === 'right' ? px - sum : px;
    ch.forEach((c, i) => { g.fillStyle = farben?.[c] ?? color; g.fillText(c, at, py); at += ws[i] + ls * size; });
    return sum;
  };
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = LEIT_FARBE.grund;
  g.fillRect(x, y, w, h);
  // Schein hinter der Marke: Das Fenster ist an, auch ohne Seite
  const schein = g.createRadialGradient(cx, my, 0, cx, my, 48 * u);
  schein.addColorStop(0, 'rgba(56, 150, 255, 0.17)'); schein.addColorStop(0.42, 'rgba(56, 150, 255, 0.055)'); schein.addColorStop(1, 'rgba(56, 150, 255, 0)');
  g.fillStyle = schein;
  g.fillRect(x, y, w, h);
  // feines Raster von der Mitte aus
  g.strokeStyle = blau(0.05); g.lineWidth = Math.max(1, 0.07 * u);
  g.beginPath();
  for (let i = 0; i * 5 * u <= w / 2; i++) for (const sx of i ? [-1, 1] : [1]) { const X = Math.round(cx + sx * i * 5 * u) + 0.5; g.moveTo(X, y); g.lineTo(X, y + h); }
  for (let i = 0; i * 5 * u <= h; i++) for (const sy of i ? [-1, 1] : [1]) { const Y = Math.round(my + sy * i * 5 * u) + 0.5; if (Y < y || Y > y + h) continue; g.moveTo(x, Y); g.lineTo(x + w, Y); }
  g.stroke();
  // zu den Rändern dunkler: eine Ellipse um die Marke (1,25 Breiten, 0,95 Höhen), außen 42 % Schwarz
  g.save();
  g.translate(cx, my); g.scale(1.25 * w, 0.95 * h);
  const rand = g.createRadialGradient(0, 0, 0.52, 0, 0, 1);
  rand.addColorStop(0, 'rgba(0, 0, 0, 0)'); rand.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
  g.fillStyle = rand;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
  // Winkel in den vier Ecken, oben links „Terminal“, oben rechts die Uhr
  const e = 2.2 * u, arm = 3.2 * u;
  g.strokeStyle = blau(0.55); g.lineWidth = Math.max(1.5, 0.16 * u); g.lineCap = 'square';
  g.beginPath();
  for (const [px, py, sx, sy] of [[x + e, y + e, 1, 1], [x + w - e, y + e, -1, 1], [x + e, y + h - e, 1, -1], [x + w - e, y + h - e, -1, -1]]) { g.moveTo(px + sx * arm, py); g.lineTo(px, py); g.lineTo(px, py + sy * arm); }
  g.stroke();
  text('TERMINAL', x + e + 1.7 * u, y + e + 1.75 * u, 1.15 * u, { w: 700, f: LEIT_UI }, blau(0.78), 'left', 0.24);
  if (o.uhr) text(o.uhr, x + w - e - 1.7 * u, y + e + 1.75 * u, 1.25 * u, { w: 700, f: LEIT_ORB }, 'rgba(233, 237, 245, 0.86)', 'right', 0.1);
  // Marke: Sechseck mit Punkt (wie in der Kopfzeile der Seite, dort im Kasten 64 × 64)
  const m = (LEIT_MARKE.b * w) / 64, mx = cx - 32 * m, mY = my - 32 * m;
  g.strokeStyle = g.fillStyle = LEIT_FARBE.marke;
  g.lineWidth = 5 * m; g.lineJoin = 'round'; g.lineCap = 'butt';
  g.beginPath();
  [[32, 8], [52, 20], [52, 44], [32, 56], [12, 44], [12, 20]].forEach(([a, c], i) => (i ? g.lineTo(mx + a * m, mY + c * m) : g.moveTo(mx + a * m, mY + c * m)));
  g.closePath();
  g.stroke();
  g.beginPath();
  g.arc(mx + 32 * m, mY + 32 * m, 6 * m, 0, Math.PI * 2);
  g.fill();
  // Wortmarke, der Punkt in der Farbe der Marke
  text('VERSE·BASE', cx, my + (LEIT_WORT.ab + LEIT_WORT.h / 2) * w, LEIT_WORT.h * w, { w: 700, f: LEIT_ORB }, LEIT_FARBE.schrift, 'center', LEIT_WORT.ls, { '·': LEIT_FARBE.marke });
  // Sitzung: Kreis mit dem Zeichen des Kontos und sein Name
  if (o.wer) {
    const r = 1.8 * u, py = y + h - e - 3.4 * u, size = 2.1 * u, font = { w: 600, f: LEIT_UI };
    g.font = `${font.w} ${size}px ${font.f}`;
    let name = o.wer.name;
    while (name.length > 1 && g.measureText(name).width > 36 * u) name = `${name.slice(0, -2).trimEnd()}…`;
    const nw = g.measureText(name).width, x0 = cx - (2 * r + 1.1 * u + nw) / 2;
    g.globalAlpha = 0.16; g.fillStyle = o.wer.farbe;
    g.beginPath(); g.arc(x0 + r, py, r, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1; g.strokeStyle = o.wer.farbe; g.lineWidth = Math.max(1.5, 0.16 * u);
    g.stroke();
    text(o.wer.zeichen, x0 + r, py + 0.08 * u, [...o.wer.zeichen].length > 1 ? 1.4 * u : 2 * u, { w: 700, f: LEIT_UI }, o.wer.farbe, 'center');
    text(name, x0 + 2 * r + 1.1 * u, py + 0.08 * u, size, font, 'rgba(233, 237, 245, 0.88)');
  }
  g.restore();
}
// Die Bänder (WERK.reihen, je eine Lampenreihe der Garage) gehen einzeln
// nacheinander an, von hinten nach vorn, alle abstand ms eins; der Spot
// spot ms nach dem letzten (Krisz, 25.10.2026: „es sollen mehr lampen
// nacheinander angehen damit wir dieses klassische effekt haben und
// spotlight am ende halt“; vorher fünf Bänder in rund 1,3 s, jedes 0,9 s
// flackernd, sie verschwammen, und der Spot kam bei der Ankunft mitten
// hinein). 200 ms, damit möglichst alle Reihen angehen, solange die Kamera
// noch hineinfährt und die Decke sieht: In der Endansicht hängen die
// vorderen drei über ihr (mit 250/500 stand das Bild nach der Ankunft
// 1,2 s fast still bis zum Spot)
const WERK_STUFEN = { abstand: 200, spot: 400 };
// Eingeschaltet wird erst, wenn die Kamera nah am Tor ist und gut hineinsieht
// (Krisz, 25.10.2026: „die lichter in der werkstatt sollen erst angehen wenn
// wir mit der kamera schon in der nähe vom tor sind und wir gut reingucken
// können“; vorher schon bei 42 % offenem Tor, die Kamera noch in der Halle):
// höchstens near Hallenmeter vor dem Tor, Blick höchstens deg Grad neben der
// Richtung hinein, Tor mindestens tor offen. Kommt das nie, bei der Ankunft.
const WERK_LOOK = { near: 7, deg: 38, tor: 0.6 };
// Licht: Farbe und Stärke je Leuchte der Reihen (niedrig: eine je Reihe,
// dafür mal quer), des Spots (weicher seit 24.10.2026: 170 statt 260, das
// Fahrzeug strahlte weiß; seit 25.10.2026 1 m höher und 380, die Reihen
// 40 statt 72, Krisz: „die wände etwas dunkler beleuchten so dass spotlight
// in der mitte prominenter ist“) und des Hallenlichts vor
// dem Durchgang; Grundlicht und Spiegelung wachsen mit den Reihen (seit
// 25.10.2026 schwächer, die Wände dunkler). Aus geht eine Leuchte in
// WERK_OFF_MS. Leuchtflächen strahlen über der Schwelle des Lichtscheins.
const WERK_LIGHT = {
  row: [1.0, 0.97, 0.92], rowI: 40, spot: [1.0, 0.93, 0.82], spotI: 380, spill: [1.0, 0.98, 0.95], spillI: 40,
  amb: [0.85, 0.88, 0.95], amb0: 0.012, ambK: 0.3, env0: 0.04, envK: 0.4, torAmb: 0.35, glow: 7, dark: 0.006,
};
// Zu den Wänden hin dunkler (Krisz, 24.10.2026: „sonst alles im hintergrund
// richtung wände dunkler machen“): Licht der Reihen, Grundlicht und
// Spiegelung fallen mit dem Abstand von der Bühne, bezogen auf den Weg bis
// zur Wand in dieser Richtung (hinten, vorn, Seite), ab diesem Anteil bis
// auf rest an der Wand; Leuchtflächen halb so stark (sie sind Lampen).
// Bühne, Fahrzeug und Spot bleiben, wie sie sind: Die Fahrzeuge (werkLit,
// HG_WK_FZ) nehmen den Abfall nicht, sonst würden große an Bug und Heck
// dunkler. Seit 25.10.2026 früher und tiefer (vorher ab 0,35, rest 0,22;
// Krisz: „die wände etwas dunkler beleuchten“), danach eine Spur zurück
// (ab 0,15, rest 0,07; Krisz: „so dass der hintergrund so dunkel ist ist an
// sich gut, es könnte minimal heller sein“; die Wände etwa 20 % heller).
// Seit der Hangar-Politur (23.11.2026, Stelle 6 der Liste „zehn Stellen,
// die noch nach Alpha aussehen“) rest 0,5 statt 0,1: Die Werkhalle las sich
// als dunkler, leerer Raum. Wände und Rahmen sind jetzt zu erkennen, der Spot
// über der Bühne bleibt das Hellste im Bild (mit der ATLS gemessen: in den
// oberen 40 % des Bilds 41 % fast schwarze Punkte statt 73 %).
const WERK_WAND = { ab: 0.2, rest: 0.5, glow: 0.5 };
const WERK_OFF_MS = 350;
// Einschalten einer Leuchtstoffreihe: Flackern (Zeit in ms, Helligkeit),
// mit Blitzen über voll, dann glüht sie auf voll aus; der Spot schlägt
// hart an und klingt ab (Krisz, 25.10.2026: „die lichter wenn die angehen
// mehr effekt haben“; vorher höchstens 1 und 1,12). Grundlicht, Spiegelung
// und Leuchtflächen gehen mit: Jeder Blitz hellt den Raum kurz auf. Seit
// den Stufen (WERK_STUFEN) ein kurzer harter Doppelschlag statt 0,9 s
// Flackern, damit jede Reihe für sich angeht; voll, bevor die übernächste
// kommt
const WERK_FLICKER = [[0, 0], [30, 1.6], [70, 0.15], [120, 1.5], [380, 1]];
const WERK_SPOT_FLICKER = [[0, 0], [35, 1.8], [100, 0.5], [170, 1.6], [650, 1]];
// Leitungen unter der Decke der Werkhalle (Krisz, 24.10.2026: „decke iwi
// verbessern, rohre, kablen etc“; 25.10.2026 mit der größeren Garage: „und
// dann halt viele schläuche, rohre, etc an der decke laufen lassen“; dann:
// „wir müssen aber mehr decken assets machen, kabeln, röhre, geräte sowas
// halt damit es wie so sagen wir mal bei dumbers depot aussieht“).
// Stücke aus dem Gerätekatalog des Spiels, gepackt von
// scripts/build-werkhalle-decke.mjs (props/werkdecke.glb), in Hallenmetern
// wie WERK. Gemessenes Deckenprofil der Garage mal garage.s (1,2):
// Mittelplatte (z ±8) 9,34 m hoch von x -86,5 bis -55,5, davor und dahinter
// Träger bis 8,2 m herab; Randträger bei z ±9 bis 8,2 m, Seitenstreifen
// (z ±9,5 bis ±12) 8,25 m, darüber Rinnen; über der Rückwand eine Bucht bis
// 10 m, die der Träger bei x -88 von jedem Kamerapunkt aus verdeckt. Unter
// der Platte, von außen nach innen je Seite: Luftrohr mit Leuchtbalken und
// Heizstäben, Wartungsschlauch mit kurzen Kabelbögen, Lüftungskanal mit
// einer Reihe Hängeleuchten (alle 2 m) und Auslässen zur Mitte, daneben
// Kettenzüge, Heizgeräte zwischen den Leuchtfeldern (z ±3,45), drei
// Kabelzüge mit Dosen, aufgehängter Luftschlauch neben dem Spot; in der
// Mitte ein Kabelzug vor und einer hinter dem Spot. Auf den Seitenstreifen
// zwei flache Rohrbündel, quer vor der Rückwand zwei, oben an Rück- und
// Seitenwänden Schaltkästen und Heizgeräte. Leuchten und Heizgeräte glühen
// mit ihrem Lichtband (garMat), gehen also von hinten nach vorn mit an.
//   laeufe: node Stück an Stück von von bis bis (Länge lang je Stück, auf
//     der Achse des Laufs), r Drehung um y in Grad (Kanäle, Rohre und
//     Wartungsschläuche liegen im Modell längs z, Kabel, Luftschläuche und
//     Rohrbündel längs x)
//   stuecke: [node, x, oben, z, r] einzeln; Geräte zeigen mit der Front
//     (Modell -z) zur Halle
// Kabel enden in Anschlussdosen an der Decke. Die Luftschläuche liegen
// gerade an der Platte (die durchhängende Fassung wellte sich wie Girlanden).
// Höhen sind Oberkanten: an der Decke darüber, oder an der Unterkante des
// Stücks, an dem eines hängt (Leuchten unter Kanal und Rohr). Keine
// Unterkante unter 7,6 m: Die Kamera bleibt unter raum.h - 0,8.
// verify:hangar-hall [18] misst die Decke über jedem Stück an der Garage
// und prüft Raum, Höhe, Spot und Länge der Läufe gegen den Katalog.
const WERK_DECKE = /* work-werkdecke */ {
  "laeufe": [
    { "node": "prop_wand_pipe_air_processing_1_straight_01x01x04_a", "von": [-86.5, 9.3, 7.2], "bis": [-54.5, 9.3, 7.2], "lang": 4, "r": 90 },
    { "node": "prop_wand_pipe_air_processing_1_straight_01x01x04_a", "von": [-86.5, 9.3, -7.2], "bis": [-54.5, 9.3, -7.2], "lang": 4, "r": 90 },
    { "node": "prop_decke_addon_hvac_straight_01x04x01_a", "von": [-86.5, 9.3, 5.6], "bis": [-54.5, 9.3, 5.6], "lang": 4, "r": 90 },
    { "node": "prop_decke_addon_hvac_straight_01x04x01_a", "von": [-86.5, 9.3, -5.6], "bis": [-54.5, 9.3, -5.6], "lang": 4, "r": 90 },
    { "node": "prop_schlauch_maintenance_hose_1_a", "von": [-86.0, 9.3, 6.4], "bis": [-55.36, 9.3, 6.4], "lang": 15.32, "r": 90 },
    { "node": "prop_schlauch_maintenance_hose_1_a", "von": [-86.0, 9.3, -6.4], "bis": [-55.36, 9.3, -6.4], "lang": 15.32, "r": 90 },
    { "node": "prop_kabel_cables_a_12x01x01_a", "von": [-84.25, 9.3, 2.3], "bis": [-59.25, 9.3, 2.3], "lang": 12.5, "r": 0 },
    { "node": "prop_kabel_cables_a_12x01x01_a", "von": [-84.25, 9.3, -2.3], "bis": [-59.25, 9.3, -2.3], "lang": 12.5, "r": 0 },
    { "node": "prop_schlauch_lt_airduct_hose_straight_8m_a", "von": [-86.26, 9.3, 1.5], "bis": [-54.5, 9.3, 1.5], "lang": 7.94, "r": 0 },
    { "node": "prop_schlauch_lt_airduct_hose_straight_8m_a", "von": [-86.26, 9.3, -1.5], "bis": [-54.5, 9.3, -1.5], "lang": 7.94, "r": 0 },
    { "node": "prop_wand_roomsm_addon_pipe_bottom_b", "von": [-86.5, 8.3, 10.2], "bis": [-54.5, 8.3, 10.2], "lang": 4, "r": 0 },
    { "node": "prop_wand_roomsm_addon_pipe_bottom_b", "von": [-86.5, 8.3, -10.2], "bis": [-54.5, 8.3, -10.2], "lang": 4, "r": 0 },
    { "node": "prop_wand_roomsm_addon_pipe_bottom_a", "von": [-86.5, 8.3, 11.3], "bis": [-54.5, 8.3, 11.3], "lang": 4, "r": 0 },
    { "node": "prop_wand_roomsm_addon_pipe_bottom_a", "von": [-86.5, 8.3, -11.3], "bis": [-54.5, 8.3, -11.3], "lang": 4, "r": 0 },
    { "node": "prop_decke_cable_hanging_h", "von": [-86.0, 9.3, 2.85], "bis": [-61.0, 9.3, 2.85], "lang": 12.5, "r": 0 },
    { "node": "prop_decke_cable_hanging_h", "von": [-86.0, 9.3, -2.85], "bis": [-61.0, 9.3, -2.85], "lang": 12.5, "r": 0 },
    { "node": "prop_decke_cable_hanging_h", "von": [-86.25, 9.3, 0.0], "bis": [-73.75, 9.3, 0.0], "lang": 12.5, "r": 0 },
    { "node": "prop_decke_cable_hanging_h", "von": [-69.85, 9.3, 0.0], "bis": [-57.35, 9.3, 0.0], "lang": 12.5, "r": 0 },
    { "node": "prop_kabel_cables_a_04x01x01_b", "von": [-86.0, 9.3, 2.58], "bis": [-59.24, 9.3, 2.58], "lang": 4.46, "r": 0 },
    { "node": "prop_kabel_cables_a_04x01x01_b", "von": [-86.0, 9.3, -2.58], "bis": [-59.24, 9.3, -2.58], "lang": 4.46, "r": 0 },
    { "node": "prop_kabel_cables_a_04x01x01_b", "von": [-86.0, 9.3, 6.42], "bis": [-59.24, 9.3, 6.42], "lang": 4.46, "r": 0 },
    { "node": "prop_kabel_cables_a_04x01x01_b", "von": [-86.0, 9.3, -6.42], "bis": [-59.24, 9.3, -6.42], "lang": 4.46, "r": 0 },
    { "node": "prop_wand_roomsm_addon_pipe_bottom_a", "von": [-89.5, 8.25, -12.0], "bis": [-89.5, 8.25, 12.0], "lang": 4, "r": 90 },
    { "node": "prop_wand_roomsm_addon_pipe_bottom_b", "von": [-90.4, 8.3, -12.0], "bis": [-90.4, 8.3, 12.0], "lang": 4, "r": 90 }
  ],
  "stuecke": [
    ["prop_kabel_roomsm_addon_cable_junctionbox_a", -84.25, 9.3, 2.3, 0],
    ["prop_kabel_roomsm_addon_cable_junctionbox_a", -71.75, 9.3, 2.3, 0],
    ["prop_kabel_roomsm_addon_cable_junctionbox_a", -59.25, 9.3, 2.3, 0],
    ["prop_kabel_roomsm_addon_cable_junctionbox_a", -84.25, 9.3, -2.3, 0],
    ["prop_kabel_roomsm_addon_cable_junctionbox_a", -71.75, 9.3, -2.3, 0],
    ["prop_kabel_roomsm_addon_cable_junctionbox_a", -59.25, 9.3, -2.3, 0],
    ["prop_kabel_roomsm_addon_cable_junctionbox_b", -86.0, 9.3, 2.85, 0],
    ["prop_kabel_roomsm_addon_cable_junctionbox_b", -73.5, 9.3, 2.85, 0],
    ["prop_kabel_roomsm_addon_cable_junctionbox_b", -61.0, 9.3, 2.85, 0],
    ["prop_kabel_roomsm_addon_cable_junctionbox_b", -86.0, 9.3, -2.85, 0],
    ["prop_kabel_roomsm_addon_cable_junctionbox_b", -73.5, 9.3, -2.85, 0],
    ["prop_kabel_roomsm_addon_cable_junctionbox_b", -61.0, 9.3, -2.85, 0],
    ["prop_decke_light_hung_2_lamp_a", -85.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -83.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_2_lamp_a", -81.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -79.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_2_lamp_a", -77.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -75.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_2_lamp_a", -73.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -71.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_2_lamp_a", -69.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -67.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_2_lamp_a", -65.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -63.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_2_lamp_a", -61.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -59.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_2_lamp_a", -57.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -55.5, 8.179, 5.6, 0],
    ["prop_decke_light_hung_2_lamp_a", -85.5, 8.179, -5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -83.5, 8.179, -5.6, 0],
    ["prop_decke_light_hung_2_lamp_a", -81.5, 8.179, -5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -79.5, 8.179, -5.6, 0],
    ["prop_decke_light_hung_2_lamp_a", -77.5, 8.179, -5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -75.5, 8.179, -5.6, 0],
    ["prop_decke_light_hung_2_lamp_a", -73.5, 8.179, -5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -71.5, 8.179, -5.6, 0],
    ["prop_decke_light_hung_2_lamp_a", -69.5, 8.179, -5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -67.5, 8.179, -5.6, 0],
    ["prop_decke_light_hung_2_lamp_a", -65.5, 8.179, -5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -63.5, 8.179, -5.6, 0],
    ["prop_decke_light_hung_2_lamp_a", -61.5, 8.179, -5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -59.5, 8.179, -5.6, 0],
    ["prop_decke_light_hung_2_lamp_a", -57.5, 8.179, -5.6, 0],
    ["prop_decke_light_hung_1_lamp_a", -55.5, 8.179, -5.6, 0],
    ["prop_decke_addon_hvac_vent_a", -80.0, 9.33, 4.533, 0],
    ["prop_decke_addon_hvac_vent_a", -70.0, 9.33, 4.533, 0],
    ["prop_decke_addon_hvac_vent_a", -60.0, 9.33, 4.533, 0],
    ["prop_decke_addon_hvac_vent_a", -80.0, 9.33, -4.533, 180],
    ["prop_decke_addon_hvac_vent_a", -70.0, 9.33, -4.533, 180],
    ["prop_decke_addon_hvac_vent_a", -60.0, 9.33, -4.533, 180],
    ["prop_decke_light_hung_4_box_a", -84.5, 8.3, 7.2, 0],
    ["prop_decke_light_hung_4_box_a", -76.5, 8.3, 7.2, 0],
    ["prop_decke_light_hung_4_box_a", -68.5, 8.3, 7.2, 0],
    ["prop_decke_light_hung_4_box_a", -60.5, 8.3, 7.2, 0],
    ["prop_decke_light_hung_4_box_a", -84.5, 8.3, -7.2, 0],
    ["prop_decke_light_hung_4_box_a", -76.5, 8.3, -7.2, 0],
    ["prop_decke_light_hung_4_box_a", -68.5, 8.3, -7.2, 0],
    ["prop_decke_light_hung_4_box_a", -60.5, 8.3, -7.2, 0],
    ["prop_luft_heater_hanging_1_a", -80.5, 8.3, 7.2, 0],
    ["prop_luft_heater_hanging_1_a", -72.5, 8.3, 7.2, 0],
    ["prop_luft_heater_hanging_1_a", -64.5, 8.3, 7.2, 0],
    ["prop_luft_heater_hanging_1_a", -56.5, 8.3, 7.2, 0],
    ["prop_luft_heater_hanging_1_a", -80.5, 8.3, -7.2, 0],
    ["prop_luft_heater_hanging_1_a", -72.5, 8.3, -7.2, 0],
    ["prop_luft_heater_hanging_1_a", -64.5, 8.3, -7.2, 0],
    ["prop_luft_heater_hanging_1_a", -56.5, 8.3, -7.2, 0],
    ["prop_kabel_roomsm_addon_cable_junctionbox_c", -86.25, 9.3, 0.0, 0],
    ["prop_kabel_roomsm_addon_cable_junctionbox_c", -73.75, 9.3, 0.0, 0],
    ["prop_kabel_roomsm_addon_cable_junctionbox_c", -69.85, 9.3, 0.0, 0],
    ["prop_kabel_roomsm_addon_cable_junctionbox_c", -57.35, 9.3, 0.0, 0],
    ["prop_decke_nd_addon_a_pulley_a", -84.0, 9.3, 4.6, 0],
    ["prop_decke_nd_addon_a_pulley_a", -77.0, 9.3, 4.6, 0],
    ["prop_decke_nd_addon_a_pulley_a", -63.0, 9.3, 4.6, 0],
    ["prop_decke_nd_addon_a_pulley_a", -84.0, 9.3, -4.6, 0],
    ["prop_decke_nd_addon_a_pulley_a", -77.0, 9.3, -4.6, 0],
    ["prop_decke_nd_addon_a_pulley_a", -63.0, 9.3, -4.6, 0],
    ["prop_luft_heater_large_1_d", -79.6, 9.3, 3.45, 0],
    ["prop_luft_heater_large_1_c", -70.0, 9.3, 3.45, 0],
    ["prop_luft_heater_large_1_d", -60.4, 9.3, 3.45, 0],
    ["prop_luft_heater_large_1_d", -79.6, 9.3, -3.45, 180],
    ["prop_luft_heater_large_1_c", -70.0, 9.3, -3.45, 180],
    ["prop_luft_heater_large_1_d", -60.4, 9.3, -3.45, 180],
    ["prop_luft_heater_large_1_c", -94.194, 8.8, 0.0, 270],
    ["prop_wand_relay_electrical_2_a", -94.088, 8.8, 2.2, 270],
    ["prop_luft_heater_large_1_c", -94.194, 8.8, 7.0, 270],
    ["prop_wand_relay_electrical_3_a", -94.07, 9.0, 10.6, 270],
    ["prop_luft_heater_large_1_c", -94.194, 9.0, 12.9, 270],
    ["prop_wand_relay_electrical_2_a", -94.088, 8.8, -2.2, 270],
    ["prop_luft_heater_large_1_c", -94.194, 8.8, -7.0, 270],
    ["prop_wand_relay_electrical_3_a", -94.07, 9.0, -10.6, 270],
    ["prop_luft_heater_large_1_c", -94.194, 9.0, -12.9, 270],
    ["prop_wand_relay_electrical_2_a", -89.0, 8.8, 14.508, 0],
    ["prop_luft_heater_large_1_c", -86.6, 8.8, 14.614, 0],
    ["prop_luft_heater_large_1_c", -80.0, 8.8, 14.614, 0],
    ["prop_wand_relay_electrical_3_a", -70.0, 8.8, 14.491, 0],
    ["prop_luft_heater_large_1_c", -68.2, 8.8, 14.614, 0],
    ["prop_luft_heater_large_1_c", -60.0, 8.8, 14.614, 0],
    ["prop_wand_relay_electrical_2_a", -89.0, 8.8, -14.508, 180],
    ["prop_luft_heater_large_1_c", -86.6, 8.8, -14.614, 180],
    ["prop_luft_heater_large_1_c", -80.0, 8.8, -14.614, 180],
    ["prop_wand_relay_electrical_3_a", -70.0, 8.8, -14.491, 180],
    ["prop_luft_heater_large_1_c", -68.2, 8.8, -14.614, 180],
    ["prop_luft_heater_large_1_c", -60.0, 8.8, -14.614, 180]
  ]
} /* /work-werkdecke */;
// Ton der Deckenstücke (Faktor auf die Farbe): Das Rohr trägt im Katalog
// die Palettenfarbe Weiß (0,87, glänzend) und stand hell wie ein Leuchtbalken
// unter der schwarzen Decke; die Kanäle (Beige des Depots) dicht an den
// Leuchten fast weiß; die Luftschläuche leuchteten gelb über allem
const WERK_DECKE_TON = [[/pipe_air_processing/, 0.28], [/dumpersdepot/, 0.6], [/airduct_hose/, 0.21]];
// Plätze der Stücke aus WERK_DECKE: [node, Mitte x, Oberkante, Mitte z, r in Grad]
const werkDeckePlaetze = (D) => [
  ...(D.laeufe ?? []).flatMap((L) => {
    const d = [L.bis[0] - L.von[0], L.bis[2] - L.von[2]], len = Math.hypot(...d), n = Math.max(1, Math.round(len / L.lang));
    return Array.from({ length: n }, (_, i) => [L.node, L.von[0] + (d[0] * (i + 0.5)) / n, L.von[1], L.von[2] + (d[1] * (i + 0.5)) / n, L.r]);
  }),
  ...(D.stuecke ?? []),
];
// Arbeitsplätze am Boden der Werkhalle (Krisz 22.11.2026 „alles noch sehr
// alpha vibey“, Runde 6 der Politur): Bis hier stand das Fahrzeug allein in
// der leeren Halle. Aus demselben Gerätekatalog wie die Decke, gepackt in
// denselben Satz (scripts/build-werkhalle-decke.mjs): Werkbankwand und
// Reifenlager in den Buchten links unter dem Vorbau (2,44 m), Hebebühne
// und Schweißplatz in den Buchten rechts, Tankecke und Werkzeugecke vorn
// an den Seiten, Schubladen, Schrank, Fässer und Flaschen neben den Türen
// der beiden Rücknischen (die Mittelnische bleibt frei, hinter dem Fahrzeug
// unter dem Logo).
//   zonen: name, glieder [node, x, unten, z, r] in Hallenmetern (k = 1,
//     ohne den Versatz wkX): Mitte der Grundfläche, Unterkante, Drehung um
//     y in Grad. Die Front der Modelle ist -z: r -90 zeigt von der
//     Rückwand zur Halle, 180 von der linken Wand (z < 0), 0 von der rechten.
// Was mit der Unterkante über dem Boden steht, liegt auf einem Stück seiner
// Zone (Regalbrett, Werkbank, Schublade). Seitenstreifen und Buchten liegen
// 12 cm tiefer als das Mittelfeld. Die Kamera bleibt WERK_BODEN_RAND vor
// der Hülle jeder Zone (keepWerk), das Blickziel auch (panAllowed).
// verify:hangar-hall [18] prüft am Modell der Garage: Boden unter jedem
// Stück am Boden, keine Wand im Stück, jedes Stück auf einem anderen
// getragen, keines im anderen, alle im Raum, frei von Grube und Spot.
const WERK_BODEN = /* work-werkboden */ {
  "zonen": [
    { "name": "nische-links", "glieder": [
      ["prop_werkzeug_cabinet_tool_1_a", -95.2, -0.12, -6.96, -90],
      ["prop_werkzeug_tool_drawer_1_a", -95.4, -0.12, -12.05, -90],
      ["prop_werkzeug_tool_tester_1_a", -95.42, 1.08, -12.22, -90],
      ["prop_werkzeug_tool_power_1_drill_a", -95.36, 1.08, -11.86, -60],
      ["prop_sicherheit_canister_medical_1_oxygen_a", -95.5, -0.12, -12.85, 0],
      ["prop_sicherheit_canister_medical_1_oxygen_a", -95.46, -0.12, -13.1, 40],
      ["prop_sicherheit_tool_fire_extinguisher_1_a", -94.72, -0.12, -12.95, -90]
    ] },
    { "name": "nische-rechts", "glieder": [
      ["prop_werkzeug_tool_drawer_1_a", -95.4, -0.12, 6.45, -90],
      ["prop_werkzeug_tool_drawer_1_a", -95.4, -0.12, 7.22, -90],
      ["prop_werkzeug_bag_toolbox_1_a", -95.4, 1.08, 6.45, -90],
      ["prop_werkzeug_tool_power_1_drill_a", -95.38, 1.08, 7.2, -120],
      ["prop_lager_drum_dry_1_a", -95.42, -0.12, 11.8, 0],
      ["prop_treibstoff_cell_fuel_1_a", -95.5, -0.12, 12.35, 0],
      ["prop_treibstoff_cell_fuel_1_a", -95.5, -0.12, 12.65, 90],
      ["prop_treibstoff_cell_fuel_1_a", -95.18, -0.12, 12.5, 0]
    ] },
    { "name": "werkbankwand", "glieder": [
      ["prop_werkzeug_workbench_table_1_a", -87.0, -0.12, -18.44, 180],
      ["prop_lager_box_plastic_4_005x005x005_a", -87.9, 0.4, -18.5, 180],
      ["prop_werkzeug_bag_toolbox_2_a", -85.8, 0.4, -18.55, 170],
      ["prop_werkzeug_tool_power_1_drill_a", -85.3, 0.4, -17.95, 150],
      ["prop_werkzeug_cabinet_tool_1_a", -90.15, -0.12, -18.735, 180],
      ["prop_werkzeug_tool_drawer_1_a", -84.15, -0.12, -18.935, 180],
      ["prop_werkzeug_tool_drawer_1_a", -83.35, -0.12, -18.935, 180],
      ["prop_werkzeug_storage_toolbox_a", -84.15, 1.08, -18.95, 180],
      ["prop_werkzeug_tool_socket_set_closed_1_a", -83.35, 1.08, -18.95, 180],
      ["prop_crew_steat_stool_1_a", -87.4, -0.12, -17.2, 30],
      ["prop_transport_trolley_creeper_a", -85.6, -0.12, -16.2, 75],
      ["prop_licht_light_work_light_2_a", -89.0, -0.12, -17.25, 200]
    ] },
    { "name": "reifenlager", "glieder": [
      ["prop_regal_shelf_wall_1_a", -80.375, -0.12, -18.85, 180],
      ["prop_reifen_landing_wheel_1_a", -80.95, 0.88, -18.85, 0],
      ["prop_reifen_landing_wheel_1_a", -80.3, 0.88, -18.85, 30],
      ["prop_lager_box_plastic_4_005x005x005_a", -80.85, 1.38, -18.85, 180],
      ["prop_reifen_ptv_tire", -79.85, 1.38, -18.85, 0],
      ["prop_reifen_ptv_tire", -81.0, -0.12, -16.35, 0],
      ["prop_reifen_ptv_tire", -81.0, 0.2, -16.35, 25],
      ["prop_reifen_ptv_tire", -81.0, 0.52, -16.35, 50],
      ["prop_reifen_ptv_tire", -81.0, 0.84, -16.35, 15],
      ["prop_reifen_ptv_tire", -80.2, -0.12, -16.45, 10],
      ["prop_reifen_ptv_tire", -80.2, 0.2, -16.45, 40],
      ["prop_reifen_ptv_tire", -80.2, 0.52, -16.45, 70],
      ["prop_reifen_ptv_tire", -80.6, -0.12, -15.7, 0]
    ] },
    { "name": "hebebucht", "glieder": [
      ["prop_maschine_col_lift_platform_small_a", -79.0, -0.12, 18.12, 0]
    ] },
    { "name": "schweissplatz", "glieder": [
      ["prop_werkzeug_workbench_mobile_1_a", -72.6, -0.12, 18.6, 90],
      ["prop_werkzeug_tool_socket_set_closed_1_a", -73.6, 0.86, 18.6, 80],
      ["prop_werkzeug_bag_toolbox_1_a", -71.9, 0.86, 18.55, 100],
      ["prop_werkzeug_tool_welder_a", -75.6, -0.12, 18.6, 0],
      ["prop_sicherheit_canister_medical_1_oxygen_a", -76.35, -0.12, 19.0, 0],
      ["prop_sicherheit_canister_medical_1_oxygen_a", -76.35, -0.12, 18.7, 50],
      ["prop_kabel_cable_reel_7_a", -70.1, -0.12, 17.55, 30],
      ["prop_sicherheit_tool_fire_extinguisher_1_a", -68.6, -0.12, 19.0, 0],
      ["prop_crew_steat_stool_1_a", -72.9, -0.12, 17.45, -20]
    ] },
    { "name": "tankecke", "glieder": [
      ["prop_treibstoff_tank_gas_2_025x0125x0125_a", -67.8, -0.12, -15.38, 0],
      ["prop_lager_drum_dry_1_a", -70.7, -0.12, -15.75, 0],
      ["prop_treibstoff_cell_fuel_1_a", -65.7, -0.12, -15.8, 0],
      ["prop_treibstoff_cell_fuel_1_a", -65.4, -0.12, -15.85, 90],
      ["prop_sicherheit_tool_fire_extinguisher_1_a", -64.9, -0.12, -15.85, 180],
      ["prop_reinigung_tool_mop_1_bucket_a", -62.8, -0.12, -15.7, 20]
    ] },
    { "name": "werkzeugecke", "glieder": [
      ["prop_werkzeug_tool_drawer_1_a", -60.6, -0.12, 16.05, 0],
      ["prop_werkzeug_storage_toolbox_a", -60.6, 1.08, 16.05, 0],
      ["prop_licht_light_portable_tripod_1_base_a", -57.9, -0.12, 15.55, 160],
      ["prop_reifen_landing_wheel_1_a", -62.7, -0.12, 15.75, 0]
    ] }
  ]
} /* /work-werkboden */;
// so weit bleiben Kamera und Blickziel vor der Hülle jeder Zone, m
const WERK_BODEN_RAND = 0.3;
// Deckkraft der Kontaktschatten unter den Stücken am Boden
const WERK_BODEN_SCHATTEN = 0.55;
// Farbe der Stücke am Boden mal diesem Faktor (garMat): Die Geräte des
// Katalogs sind dunkel lackiert und stehen im Abfall des Lichts zu den
// Wänden; ohne ihn blieben sie Schatten vor der helleren Wand
const WERK_BODEN_TON = 2;
// Eine Lampe je Arbeitsplatz (Zone von WERK_BODEN, gleicher Name): Am
// ausgelieferten Stand auf Krisz' PC lasen sich die Stücke aus der Nähe, aus
// der Startansicht und dem Überblick aber nicht; sie standen im Abfall des
// Lichts zu den Wänden (WERK_WAND) unter dem Vorbau. Je Platz ein warmes
// Arbeitslicht vor der Zone, ohne den Abfall der Reihen, mit ihnen an.
// orte: x und z in Hallenmetern vor der Zone in Richtung Mitte, hoehe über
// dem Boden (unter dem Vorbau in 2,44 m); reichweite in m, staerke wie
// WERK_LIGHT.rowI, farbe wärmer als die Reihen. verify:hangar-hall [18]
// prüft, dass jede Zone ihre Lampe hat, jede vor ihrer Zone im Innenraum
// steht und in keinem Stück.
const WERK_BODEN_LICHT = /* work-werkbodenlicht */ {
  "staerke": 12, "reichweite": 5.5, "hoehe": 1.7, "farbe": [1.0, 0.86, 0.68],
  "orte": {
    "nische-links": [-92.4, -10.0],
    "nische-rechts": [-92.4, 9.6],
    "werkbankwand": [-87.0, -14.8],
    "reifenlager": [-80.5, -13.8],
    "hebebucht": [-79.0, 15.0],
    "schweissplatz": [-72.6, 15.0],
    "tankecke": [-67.0, -13.6],
    "werkzeugecke": [-60.0, 13.8]
  }
} /* /work-werkbodenlicht */;
// Geometrien gleicher Attribute (position, normal, uv) zu einer
function werkVerbinde(gs) {
  const keys = ['position', 'normal', 'uv'].filter((k) => gs.every((g) => g.attributes[k]));
  const out = new THREE.BufferGeometry();
  for (const k of keys) {
    const size = gs[0].attributes[k].itemSize, arr = new Float32Array(gs.reduce((a, g) => a + g.attributes[k].count * size, 0));
    let off = 0;
    for (const g of gs) { arr.set(g.attributes[k].array, off); off += g.attributes[k].array.length; }
    out.setAttribute(k, new THREE.BufferAttribute(arr, size));
  }
  for (const g of gs) g.dispose();
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}
// Karte des Kontaktschattens: weiches Rechteck, innen voll, zum Rand hin aus (alphaMap liest Grün)
function werkSchattenKarte() {
  const N = 64, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d'), img = g.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    // Abstand zum Rand in Anteilen der halben Kante: ab 0,35 innen voll
    const d = Math.min(i + 0.5, N - i - 0.5, j + 0.5, N - j - 0.5) / (N / 2), v = Math.round(255 * THREE.MathUtils.smoothstep(d, 0, 0.35));
    const o = (j * N + i) * 4;
    img.data[o] = img.data[o + 1] = img.data[o + 2] = v; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
const flicker = (curve, ms) => {
  if (ms <= 0) return 0;
  for (let i = 1; i < curve.length; i++) {
    if (ms < curve[i][0]) {
      const [t0, a] = curve[i - 1], [t1, b] = curve[i];
      return a + (b - a) * ((ms - t0) / (t1 - t0));
    }
  }
  return curve[curve.length - 1][1];
};

// Baukasten der Werkhalle: Vierecke und Quader je Material in einer
// Geometrie. Texturkoordinaten planar in Metern durch die Kachel des
// Materials (tile), Normale nach außen. Quader: faces nennt die Seiten,
// klein für die negative, groß für die positive Achse ('xXyYzZ').
function werkBaukasten(tiles) {
  const parts = new Map();
  const part = (key) => {
    if (!parts.has(key)) parts.set(key, { pos: [], nor: [], uv: [], idx: [] });
    return parts.get(key);
  };
  const quad = (key, a, b, c, d, n) => {
    const p = part(key), o = p.pos.length / 3, t = tiles[key] ?? 1;
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]);
    const uvOf = (q) => (ax > 0.5 ? [q[2] * Math.sign(n[0]), q[1]] : ay > 0.5 ? [q[0], q[2] * Math.sign(n[1])] : [-q[0] * Math.sign(n[2]), q[1]]);
    for (const q of [a, b, c, d]) {
      p.pos.push(q[0], q[1], q[2]); p.nor.push(n[0], n[1], n[2]);
      const [u, v] = uvOf(q);
      p.uv.push(u / t, v / t);
    }
    p.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const box = (key, lo, hi, faces = 'xXyYzZ') => {
    const [x0, y0, z0] = lo, [x1, y1, z1] = hi;
    if (faces.includes('X')) quad(key, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
    if (faces.includes('x')) quad(key, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
    if (faces.includes('Y')) quad(key, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
    if (faces.includes('y')) quad(key, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
    if (faces.includes('Z')) quad(key, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
    if (faces.includes('z')) quad(key, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
  };
  const geometry = (key) => {
    const p = parts.get(key);
    if (!p) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
    g.setIndex(p.idx);
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  };
  return { quad, box, geometry, keys: () => [...parts.keys()] };
}

// Blende der Werkhalle (garage.s > 1): Das Tor der Garage ist größer als
// der Durchgang der Nische; von innen sah man neben und über dem Rahmen
// durch die Rückseite der Nischenwand in die Halle. Die Blende deckt den
// Rand von der Torkante (zo, yo) bis an den Rahmen (zi, yi) in der Ebene x,
// zur Garage hin (-x); von der Halle aus ist sie nicht zu sehen.
function werkBlende(B, key, x, zo, yo, zi, yi) {
  const q = (za, zb, ya, yb) => B.quad(key, [x, ya, za], [x, ya, zb], [x, yb, zb], [x, yb, za], [-1, 0, 0]);
  q(-zo, -zi, 0, yo);
  q(zi, zo, 0, yo);
  q(-zi, zi, yi, yo);
}

// Licht der Werkhalle (eigene Lampen statt der Szenenlichter): Der Shader
// ersetzt lights_fragment_begin. Die Lampen der Halle (Szenenlichter,
// Halbkugel) erreichen hier nichts; es leuchten die Reihen, der Spot und
// das Hallenlicht, das durch den offenen Durchgang fällt (letzte Lampe,
// hinter dem Tor mal offen). vHgWk: Lage in Hallenmetern. Unter dem Boden
// (Grube) wird es mit der Tiefe dunkel, oben fällt der Schatten des
// Fahrzeugs (Draufsicht, hgWkFoot) auf Boden und Bühne.
const WERK_LIGHTS_GLSL = `uniform vec4 hgWkP[ HG_WK_N ];
uniform vec4 hgWkC[ HG_WK_N ];
uniform vec4 hgWkD[ HG_WK_N ];
uniform vec3 hgWkAmb;
uniform vec4 hgWkTor;
uniform float hgWkK, hgWkEnv;
uniform vec4 hgWkVigA, hgWkVigB;
uniform vec3 hgWkOff;
varying vec3 vHgWk;
// Abfall zu den Wänden (WERK_WAND): A Mitte der Bühne x/z, Weg bis zur Wand
// hinten (-x) und vorn (+x); B Weg zur Seitenwand, ab, rest
float hgWkVig() {
#ifdef HG_WK_FZ
	return 1.0;
#else
	vec2 q = vHgWk.xz - hgWkVigA.xy;
	q /= vec2( q.x < 0.0 ? hgWkVigA.z : hgWkVigA.w, hgWkVigB.x );
	return mix( 1.0, hgWkVigB.z, smoothstep( hgWkVigB.y, 1.0, length( q ) ) );
#endif
}
#ifdef HG_WK_FOOT
uniform sampler2D hgWkFoot;
uniform vec4 hgWkFootB;
uniform float hgWkFootK;
// Draufsicht des Fahrzeugs: Kernschatten für das Licht von oben, weiter
// gefasst als Verdeckung für das Grundlicht. Das Bild sieht von oben, rechts
// ist +x, oben -z (footB: linke Kante x, Kante bei +z, 1 / Seitenlänge)
vec2 hgWkShade() {
	vec2 uv = vec2( vHgWk.x - hgWkFootB.x, hgWkFootB.y - vHgWk.z ) * hgWkFootB.z;
	if ( hgWkFootK <= 0.0 || any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) ) return vec2( 1.0 );
	float r1 = 0.3 * hgWkFootB.z, r2 = 1.1 * hgWkFootB.z, a = 0.0, b = 0.0;
	for ( int i = -1; i <= 1; i ++ ) for ( int j = -1; j <= 1; j ++ ) {
		vec2 o = vec2( float( i ), float( j ) );
		a += texture2D( hgWkFoot, uv + o * r1 ).r;
		b += texture2D( hgWkFoot, uv + o * r2 ).r;
	}
	return vec2( 1.0 - 0.8 * hgWkFootK * a / 9.0, 1.0 - 0.55 * hgWkFootK * b / 9.0 );
}
#endif
// Leuchtflächen der Garage je Band (WERK.reihen): Helligkeit des Bands, in
// dem das Fragment liegt (glowX: Unterkante in x, aufsteigend)
#ifdef HG_WK_GLOW
uniform float hgWkGlow[ HG_WK_ROWS ];
uniform float hgWkGlowX[ HG_WK_ROWS ];
float hgWkGlowAt() {
	float g = hgWkGlow[ 0 ];
	for ( int i = 1; i < HG_WK_ROWS; i ++ ) if ( vHgWk.x > hgWkGlowX[ i ] ) g = hgWkGlow[ i ];
	return g;
}
#endif
// Grube der Hebebühne im Boden der Garage: Mitte x/z, halbe Maße
#ifdef HG_WK_PIT
uniform vec4 hgWkPit;
#endif`;
const WERK_LIGHTS_BEGIN = `vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
IncidentLight directLight;
float hgWkDeep = smoothstep( 0.0, 4.5, - vHgWk.y );
vec3 hgWkN = inverseTransformDirection( geometryNormal, viewMatrix );
vec2 hgWkSh = vec2( 1.0 );
float hgWkV = hgWkVig();
#ifdef HG_WK_FOOT
	// nur was nach oben zeigt (Boden, Bühne, Mittelfeld), nicht die Decke darüber
	if ( hgWkN.y > 0.6 ) hgWkSh = hgWkShade();
#endif
for ( int i = 0; i < HG_WK_N; i ++ ) {
	vec4 p = hgWkP[ i ], c = hgWkC[ i ], d = hgWkD[ i ];
	if ( dot( c.rgb, vec3( 1.0 ) ) <= 0.0 ) continue;
	vec3 lv = ( viewMatrix * vec4( ( p.xyz + hgWkOff ) * hgWkK, 1.0 ) ).xyz - geometryPosition;
	float d2 = dot( lv, lv ) / ( hgWkK * hgWkK ), q = d2 * p.w;
	if ( q >= 1.0 ) continue;
	directLight.direction = normalize( lv );
	float att = ( 1.0 - q * q ) * ( 1.0 - q * q ) / ( d2 + 1.0 );
	if ( c.w > -1.5 ) att *= smoothstep( c.w, d.w, dot( - directLight.direction, normalize( ( viewMatrix * vec4( d.xyz, 0.0 ) ).xyz ) ) );
	if ( i == HG_WK_N - 1 && vHgWk.x < hgWkTor.x ) att *= hgWkTor.y;
	// zur Wand hin dunkler nur die Reihen; die Lampen der Arbeitsplätze stehen dort
	if ( i < HG_WK_ROW_N ) att *= hgWkV;
	directLight.color = c.rgb * att * hgWkSh.x * ( 1.0 - 0.88 * hgWkDeep );
	directLight.visible = true;
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
vec3 irradiance = hgWkAmb * ( 0.78 + 0.22 * hgWkN.y ) * hgWkSh.y * ( 1.0 - 0.9 * hgWkDeep ) * hgWkV;
// Hallenlicht im Tunnel und am Tor: von der Halle her, hinter dem Tor nur offen
irradiance += vec3( hgWkTor.z ) * smoothstep( hgWkTor.x - 3.0, hgWkTor.x + 1.5, vHgWk.x ) * ( vHgWk.x < hgWkTor.x ? hgWkTor.y : 1.0 ) * ( 0.6 + 0.4 * max( hgWkN.x, 0.0 ) );
vec3 iblIrradiance = vec3( 0.0 );
vec3 radiance = vec3( 0.0 );
#if defined( RE_IndirectSpecular )
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`;

// Leistungsstufen (Krisz, 2026-10-15: „auf komplett potato flüssig“). hoch
// ist das volle Bild; mittel lässt Nachbearbeitung (Umgebungsverdeckung,
// Lichtschein), Bodenspiegelung des Schiffs und Crew-Schatten weg, hat
// weniger echte Lampen (die übrigen gehen ins Lichtgitter) und zeichnet die
// Schatten nur neu, wenn sich das Schiff bewegt; niedrig dazu ohne Möbel,
// Texturen höchstens 512 px, eine Schattenlampe, vier statt acht Arbeiter,
// höchstens 30 Bilder je Sekunde und ohne Kantenglättung. Inhalt bleibt aus
// dem Spiel, es fällt nur weg oder wird kleiner.
export const QUALITY_LEVELS = ['niedrig', 'mittel', 'hoch'];
// Grafikchips nach Name (WEBGL_debug_renderer_info). Schwach: Software,
// Intel HD/UHD ohne Iris/Xe/Arc, ältere Mali, Adreno bis 5xx, PowerVR, alte
// Radeon (HD, R5/R7) und GeForce der GT-Reihe bzw. vor der 900er. Mittel:
// Iris/Xe, integrierte Radeon, GeForce MX und GTX 700, Mali-G6x/G7x, Adreno 6xx.
const GPU_WEAK = /swiftshader|llvmpipe|softpipe|software|basic render|intel.*\b(u?hd)\b(?!.*(iris|xe|arc))|mali-(4\d\d|t\d+|g[1-5]\d)\b|adreno\D*[1-5]\d\d\b|powervr|radeon\s*(\(tm\)\s*)?(hd|r[5-7]\b)|geforce\s*(gt\s|gts\s|[89]\d{3}\b|gtx\s*[4-6]\d\d\b)/i;
const GPU_MID = /iris|intel.*\b(xe|arc\(tm\) graphics)\b|radeon\s*(\(tm\)\s*)?(graphics|vega|\d{3}m\b)|geforce\s*(mx|gtx\s*7\d\d\b)|mali-g[67]\d\b|adreno\D*6\d\d\b/i;
// Am Telefon reicht für hoch nur ein starker Chip
const GPU_PHONE_STRONG = /apple|adreno\D*([7-9]\d\d)\b|immortalis|mali-g7\d\d|xclipse/i;
// gpu: Name des Chips, small: Telefon (schmal oder Touch), forced: Stufe
// aus ?grafik= oder der Einstellung, memory/cores: navigator.deviceMemory
// und hardwareConcurrency (fehlen in Safari und Firefox). cap: Deckel der
// Seite, wenn die Bühne auf diesem Gerät wiederholt abbrach (Wächter in
// assets/hangar-overview.js); er gilt auch über einer Wahl von Hand, sonst
// lüde dieselbe Stufe wieder und bräche wieder ab.
export function pickQuality({ cap = null, ...o } = {}) {
  const p = pickFree(o);
  if (!QUALITY_LEVELS.includes(cap) || QUALITY_LEVELS.indexOf(p.level) <= QUALITY_LEVELS.indexOf(cap)) return p;
  return { level: cap, why: `nach Abbruch gedeckelt, sonst ${p.level}` };
}
function pickFree({ gpu = '', small = false, forced = null, memory = null, cores = null } = {}) {
  if (QUALITY_LEVELS.includes(forced)) return { level: forced, why: 'gewählt' };
  const g = String(gpu || '');
  const out = (level, why) => ({ level, why });
  if (GPU_WEAK.test(g)) return out('niedrig', `Grafikchip ${g}`);
  if (memory && memory <= 2) return out('niedrig', `${memory} GB Speicher`);
  if (GPU_MID.test(g)) return out('mittel', `Grafikchip ${g}`);
  if (memory && memory <= 4) return out('mittel', `${memory} GB Speicher`);
  // Wenige Kerne zählen nur, wenn der Chip nichts verrät (ein starker Chip zeichnet die Aufrufe der hohen Stufe auch dann)
  if (cores && cores <= 4 && !g) return out('mittel', `${cores} Kerne`);
  if (small && !GPU_PHONE_STRONG.test(g)) return out('mittel', g ? `Telefon, Grafikchip ${g}` : 'Telefon');
  return out('hoch', g ? `Grafikchip ${g}` : 'unbekannter Grafikchip');
}
const gpuName = (gl) => {
  try {
    const x = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  } catch { return ''; }
};

export async function initHangar(container, opts = {}) {
  const reduceMotion = !!opts.reduceMotion;
  const W = () => container.clientWidth || 1;
  const H = () => container.clientHeight || 1;
  // Abgebaut (dispose): Die Seite baut die Bühne für eine andere Halle neu auf
  // (assets/hangar-overview.js, Hallenwechsel), diese hier ist dann am Ende.
  // Was sie noch lud, bleibt an den Engstellen stehen (fetchGltf, prepare,
  // compileFor lösen nie mehr auf, auch nicht nach einer Pause mittendrin),
  // statt in eine abgebaute Szene zu bauen.
  let tot = false;
  const nieMehr = () => new Promise(() => {});
  // Jede Pause, die diese Bühne beim Laden und Rechnen macht (statt
  // nextTask): Ist die Bühne danach abgebaut, geht es nicht weiter. So endet
  // auch, was zwischen den Engstellen in Häppchen rechnet oder hochlädt
  // (Halle aufbereiten, Schiffsmaße, Texturen, Shader einzeln übersetzen),
  // statt am aufgegebenen Renderer weiterzuarbeiten.
  const rast = async () => { await nextTask(); if (tot) await nieMehr(); };
  // Was von außen in die Bühne kommt (Leitung, Modul, Schrift, Uhr), geht
  // durch lebt(): Kommt es an, wenn die Bühne schon abgebaut ist, geht es
  // nicht weiter, auch nicht als Fehler. Sechs Runden Review haben je eine
  // andere Fortsetzung gefunden, die nach dem Abbau weiterlief (Pausen,
  // Shader, Bilder, deren Warteschlange, zuletzt die Spiegelungssonde).
  // Statt jede Fortsetzung einzeln zu fragen, endet sie hier an der Quelle:
  // verify:hangar [24] zählt die Quellen im Rumpf von initHangar und reißt,
  // wenn eine ohne lebt() dazukommt (die Ausnahmen sind dort benannt).
  const lebt = (p) => Promise.resolve(p).then((v) => (tot ? nieMehr() : v), (e) => { if (tot) return nieMehr(); throw e; });
  // Was diese Bühne über die Leitung holt und beim Abbau nicht mehr braucht
  // (die Bilder aus dem WebP, embeddedImages): dispose() bricht es ab.
  const abbau = new AbortController();
  // Echte Halle aus dem Spiel: Dann wird die gebaute Halle gar nicht erst
  // gemalt (sie wiche ohnehin), und das Bild erscheint erst, wenn Halle und
  // Schiff übersetzt und hochgeladen sind — ohne Zwischenstand, der springt.
  const REAL = !!(opts.hall?.url && opts.hall.room);
  // Für einen Hallenwechsel aufgebaut (assets/hangar-overview.js, umbauen):
  // Bis das Schiff steht, liegt über der Bühne das Standbild der alten
  // Halle. Das erste Bild wartet dann wie im Leitstand auf die Halle
  // (SITZ_FRIST), statt das Schiff nach 6 s allein auf Schwarz zu stellen.
  const WECHSEL = REAL && opts.wechsel === true;
  // Fahrwerk je Modelldatei (Pfad ohne ?v=): { contacts } oder { ground }, standOn
  const gearOf = (u) => (u && opts.gear?.[u.split('?')[0]]) || null;
  // Telefon: schmal oder Touch
  const SMALL = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  // Leistungsstufe beim Start (pickQuality). Q0 legt fest, was beim Laden
  // entsteht (Lampen, Schattenkarten, Möbel, Texturgröße, Kantenglättung);
  // level kann danach nur sinken (adapt in frame()).
  const device = { small: SMALL, forced: opts.quality, cap: opts.cap, memory: navigator.deviceMemory, cores: navigator.hardwareConcurrency };
  let pick = pickQuality({ ...device, gpu: opts.gpu });
  const rank = (l) => QUALITY_LEVELS.indexOf(l);
  // Bildschärfe: startet bei der Pixeldichte des Geräts, gedeckelt je Stufe,
  // und gibt stufenweise nach, wenn das Bild ruckelt (adapt in frame()).
  const PR_CAP = { hoch: 2, mittel: 1.5, niedrig: 1 };

  const renderer = new THREE.WebGLRenderer({ antialias: pick.level !== 'niedrig', powerPreference: 'high-performance' });
  // Kontextverluste von Anfang an zählen: Die Horcher der Bühne stehen erst
  // hinter den Pausen des Aufbaus (unten bei lostFn), und die Seite hört
  // erst zu, wenn initHangar zurück ist (halter.auf in hangar-overview.js).
  // Was davor verloren geht, wird dort nachgetragen und dem Horcher
  // nachgereicht, sobald er gesetzt ist (onLost).
  let kontextWeg = 0;
  renderer.domElement.addEventListener('webglcontextlost', () => { kontextWeg++; });
  // Ohne Namen von der Seite: aus dem eigenen Zeichenkontext, nur abwärts
  if (opts.gpu == null && pick.why !== 'gewählt') {
    const p2 = pickQuality({ ...device, gpu: gpuName(renderer.getContext()) });
    if (rank(p2.level) <= rank(pick.level)) pick = p2;
  }
  const Q0 = pick.level, FORCED = pick.why === 'gewählt';
  // Deckel der Texturkante in px (0 = keiner): am Telefon in jeder Stufe,
  // sonst nur in der niedrigen. Anlass und Zahlen bei shrinkTextures(); die
  // Bilder der Dateien kommen am Telefon schon so klein aus dem Loader
  // (embeddedImages mit max).
  // Am Telefon startet die Automatik seit 13.11.2026 in jeder Stufe mit
  // TEX_PHONE_AUTO (Krisz: „Das Handy versucht es immer noch die ganze Zeit
  // zu laden“): Die Stufe bestimmt dort weiter Bildschärfe, Kantenglättung
  // und Lampen, aber nicht mehr, wie viel Speicher die Texturen brauchen.
  // Mit 512 px brach sein iPhone in jeder Stufe ab, und was ein Telefon einer
  // Seite an Speicher lässt, verrät es nicht (kein navigator.deviceMemory in
  // Safari). Gemessen im Telefonformat mit der Gladius, hohe Stufe: 256 px
  // sind 206 MB Texturen statt 518 MB und beim Laden 129 MB ausgepackte Bilder
  // zugleich statt 412 MB. Wer im Grafik-Schalter eine Stufe wählt, bekommt TEX_PHONE,
  // drei Stufen mit echtem Abstand; bricht die Bühne dann ab, nimmt der
  // Wächter der Seite die Wahl zurück, und es gilt wieder die Automatik.
  // Bricht sie auch in der Automatik ab, läuft sie unter dem Deckel des
  // Wächters (opts.cap) mit TEX_PHONE_CAP: Jede Stufe, die er senkt, spart
  // dann wirklich Speicher, auch beim Laden. Ohne das lüde jede Stufe
  // dieselben 256 px, und er senkte dreimal ins Leere (nachgestellt mit 150
  // MB für Texturen: drei Läufe, jeder brach bei 150 MB ab). Unscharf ist
  // besser als keine Halle.
  const TEX_PHONE = { hoch: 512, mittel: 384, niedrig: 256 }, TEX_PHONE_AUTO = 256, TEX_PHONE_CAP = { mittel: 192, niedrig: 128 };
  const TEX_MAX = SMALL ? (FORCED ? TEX_PHONE[Q0] : (opts.cap === Q0 && TEX_PHONE_CAP[Q0]) || TEX_PHONE_AUTO) : Q0 === 'niedrig' ? 512 : 0;
  // Wartungsplatz am Schiff, wo die Stufe Requisiten hat (loadRealHall)
  const DIENST_ON = REAL && !!(opts.hall && dienstSatz(opts.hall)) && (WORK_BUDGET[SMALL ? 'niedrig' : Q0]?.props ?? 0) > 0;
  let level = Q0;
  // Stand der Schattenkarten unter hoch (shadowsDue); leer = neu zeichnen
  let shadowSig = '';
  let pixelRatio = Math.min(window.devicePixelRatio || 1, PR_CAP[Q0]);
  // Im Leerlauf zeichnet die Bühne mit pixelRatio · pixelScale (frame())
  let pixelScale = 1;
  console.info(`[hangar] Leistungsstufe ${Q0} (${pick.why})`);
  // three warnt, sobald ein Material die 17. Textureinheit belegt
  // (allocateTextureUnit), und misst das an MAX_TEXTURE_IMAGE_UNITS: 16 unter
  // Windows, die Grenze je Bildshader. Einheiten zählen aber über beide
  // Shader zusammen (MAX_COMBINED_TEXTURE_IMAGE_UNITS, mindestens 32), und ein
  // BatchedMesh liest zwei Karten im Eckenshader (Matrizen, Reihenfolge).
  // Jede Requisite mit 15 oder 16 Karten im Bildshader löste so bei jedem
  // Zeichnen eine Warnung aus: rund 100 je Bild, 2.500 Zeilen je Sekunde in
  // Ruhe und 6.500 bis 7.000 beim Drehen (13.11.2026, RTX 3070 Ti und
  // i5-13400F, hohe Stufe, sichtbares Fenster). Mit den beiden Stellen
  // daneben (colorTexture oben, forceSinglePass in hangar-holo3d.js) waren
  // das 3 von 13 ms Rechenzeit je Bild. Die Grenze je Bildshader prüft
  // texBudget unten selbst und meldet sie als Fehler; three liest
  // maxTextures nur für diese Warnung.
  {
    const gl = renderer.getContext(), units = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS);
    if (units > renderer.capabilities.maxTextures) renderer.capabilities.maxTextures = units;
  }
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(W(), H());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = LOOK_ON ? THREE.CustomToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  // PCF ausdrücklich: three r185 stellt PCFSoft beim ersten Zeichnen der
  // Schatten von selbst auf PCF um. Was vorher übersetzt wurde (prepare),
  // gälte dann der alten Art und würde neu übersetzt.
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Schattenkarten einmal je Bild (frame setzt needsUpdate). Von selbst
  // zeichnete three.js sie bei jedem Zeichnen der Szene neu, auch im
  // Normalen-Pass der Umgebungsverdeckung: 1100 der 2600 Draw-Calls eines
  // Bildes (2026-10-08).
  renderer.shadowMap.autoUpdate = false;
  // unsichtbar, bis Halle und Schiff fertig sind (reveal)
  if (REAL) renderer.domElement.style.opacity = '0';
  container.appendChild(renderer.domElement);
  // Mit echter Halle bleibt die Leinwand ohnehin bis reveal() verborgen: Der
  // Aufbau gibt dann zwischen seinen großen Schritten dem Browser das Wort
  // (am Stück 0,5 s bei vierfach gedrosselter CPU, 15.10.2026). Nur vor den
  // Steuerelementen: danach könnten Ereignisse auf Späteres zugreifen.
  const breathe = () => (REAL ? rast() : undefined);
  await breathe();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07080b);
  scene.fog = new THREE.Fog(0x07080b, 40, 110);
  const envRT = buildEnvironment(renderer);
  scene.environment = envRT.texture;
  await breathe();

  // Echte Halle: { group, room, mats, floorY, furniture }; lastInfo = Maße
  // des aktuellen Schiffs
  let realHall = null;
  let lastInfo = null;
  // Freiraum der Kamera in der echten Halle (measureFree, vor frame())
  let camFree = null, freeDirty = false;
  // Gebaute Halle (Plattform, Wände, Boden, Staub): nur ohne echte Halle oder
  // wenn diese nicht lädt. Ihre Leinwandtexturen kosteten beim Laden sonst
  // Sekunden, obwohl die echte Halle sie sofort verdeckte.
  let hall = null, anim = [], floor = null, floorTex = null, dust = null;
  function buildStage() {
    if (hall) return;
    ({ hall, anim } = buildHall(reduceMotion));
    scene.add(hall);
    floorTex = floorTexture();
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floor = new THREE.Mesh(
      new THREE.CircleGeometry(1, 96),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.6, metalness: 0.35, color: 0xb8bcc6 })
    );
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    scene.add(floor);
    dust = dustCloud();
    scene.add(dust.pts);
    life.addStage();
    life.root.visible = true;
    if (lastInfo) scaleWorld(lastInfo);
  }

  // Licht: Himmel, Hauptstrahler mit Schatten, warmes Gegenlicht, Fülllicht.
  // decay 0: die Halle wächst mit dem Schiff, die Helligkeit soll es nicht.
  const hemi = new THREE.HemisphereLight(0xc8d6ff, 0x1a1c22, 0.6);
  scene.add(hemi);
  const key = new THREE.SpotLight(0xffffff, 3.2, 0, Math.PI / 4.2, 0.5, 0);
  key.castShadow = true;
  // Ersatzbühne ohne Spielhalle: auf schwachen Geräten ein Viertel des Schattenspeichers.
  key.shadow.mapSize.setScalar(SMALL || Q0 === 'niedrig' ? 2048 : 4096);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  scene.add(key, key.target);
  const rim = new THREE.SpotLight(0xffb86b, 2.0, 0, Math.PI / 5, 0.6, 0);
  scene.add(rim, rim.target);
  const doorLight = new THREE.DirectionalLight(0x7fb0ff, 0.9);
  scene.add(doorLight, doorLight.target);
  const fill = new THREE.DirectionalLight(0x8fb4ff, 0.5);
  scene.add(fill);

  // Dampf und Geräusche der Mechanik (fx): ohne Bewegung (reduceMotion)
  // fährt nichts, also auch kein Dampf; die niedrige Stufe mit weniger
  // Teilchen (Füllrate: große, durchscheinende Flächen). 520 seit dem
  // 29.10.2026 (vorher 260): doppelt so viele, kleinere Ballen, dazu der
  // Strom aus dem Schacht. Ein Wechsel stößt rund 270 aus (Abfahrt 40,
  // Schwaden 60, Strom 40, Fuge 40, Ankunft 88), im dichtesten Moment leben
  // fast alle; das Band reicht auch für einen zweiten Wechsel kurz danach.
  // Ein volles Band überschriebe lebende Ballen, und die verschwänden mitten
  // im Bild
  const steamK = Q0 === 'niedrig' ? 0.5 : Q0 === 'mittel' ? 0.75 : 1;
  const steam = reduceMotion ? null : buildSteam(Math.round(520 * steamK));
  if (steam) scene.add(steam.mesh);
  const sound = hangarSound(opts.hall?.lift?.sound ?? null);
  if (opts.sound === false) sound.set(false);
  const unlockSound = () => sound.unlock();
  document.addEventListener('pointerdown', unlockSound, { capture: true, passive: true });
  document.addEventListener('keydown', unlockSound, { capture: true });
  const life = buildLife(scene, reduceMotion, !REAL);
  // In der echten Halle werfen die Arbeiter keinen Schatten (sie laufen: die
  // Karten müssten sonst jedes Bild neu, in hoch 315 Aufrufe und 2 ms
  // Prozessorzeit je Bild mit der Gladius), in der niedrigen Stufe gehen
  // vier statt acht
  if (Q0 !== 'hoch' || REAL) life.setShadows(false);
  if (Q0 === 'niedrig') life.setCount(4);
  await breathe();
  // die Crew erscheint mit der Halle, nicht vorher im Leeren
  life.root.visible = !REAL;
  if (!REAL) buildStage();

  const camera = new THREE.PerspectiveCamera(38, W() / H(), 0.1, 4000);
  let S = 1, span = 14;
  // camLimit: in der echten Halle darf die Kamera nicht durch die Wand
  // (Kugel um das Ziel; was in die Halle ragt, hält keepFree() fern).
  // camSp: ihr Raum in der Halle (camSpace: die Kugel und der Gang zu den
  // Stirnwänden, keepRoom hält sie darin), null ohne echte Halle und in der
  // Werkhalle. camHome: so weit darf sie in der Startansicht zurück.
  let camLimit = Infinity, camSp = null, camHome = Infinity;
  const homeAt = new THREE.Vector3();
  const wantDist = (sp = span) => sp * 1.45 * Math.min(2.2, Math.max(1, 1.3 / (W() / H()))) + 6;
  const homeDist = () => Math.min(camHome, wantDist());
  // Shift-Optik (setCover): Am Telefon liegt der Titelblock der Seite samt
  // Knöpfen über dem oberen Teil der Bühne (390 x 844: 319 von 523 px). Das
  // Bild rückt dann nach unten wie bei einem verschobenen Objektiv:
  // gerechnet wird ein um lensS höheres Gesamtbild, gezeigt sein oberer
  // Teil. Bildwinkel und Kamera bleiben, nur der Ausschnitt wandert.
  let coverTop = 0, lensS = 0, lensLive = false, baseFov = 38, lensFit = null;
  // Passt ein großes Schiff (C2, Carrack) nicht mit Abstand in die Halle,
  // weitet sich der Blickwinkel, statt das Schiff anzuschneiden.
  // fovGlide { a, t0, dur }: Beim Schiffswechsel gleitet er mit der
  // Kamerafahrt vom alten Wert her. Sonst sprang das ganze Bild beim Tausch
  // unter geschlossenem Tor (Gladius -> 300i: 38 auf 41,5 Grad; Krisz,
  // 20.10.2026: „poppen“).
  let fovGlide = null;
  const inOut3 = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const fitFov = (now = performance.now()) => {
    // drinnen eigener Blickwinkel, ohne Shift-Optik
    if (walk?.fov) { camera.fov = walk.fov; camera.aspect = W() / H(); camera.clearViewOffset(); return; }
    // im Leitstand der Winkel der Stellung (leitFit), unterwegs gleitet er
    if (post) {
      const t = post.state === 'an' || !post.ms ? 1 : THREE.MathUtils.clamp((now - post.t0) / post.ms, 0, 1);
      camera.fov = post.state === 'an' ? post.fit.fov : THREE.MathUtils.lerp(post.fovA, post.fovB, inOut3(t));
      camera.aspect = W() / H();
      camera.clearViewOffset();
      return;
    }
    const d = wantDist(), k = 1 + lensS;
    baseFov = d > camHome ? Math.min(64, 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(19)) * d / camHome))) : 38;
    if (fovGlide) {
      const t = Math.min(1, (now - fovGlide.t0) / fovGlide.dur);
      baseFov = THREE.MathUtils.lerp(fovGlide.a, baseFov, inOut3(t));
      if (t >= 1) fovGlide = null;
    }
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov / 2)) * k));
    camera.aspect = W() / (H() * k);
    // beide rechnen die Projektion neu
    if (lensS > 0) camera.setViewOffset(W(), H() * k, 0, 0, W(), H());
    else camera.clearViewOffset();
  };
  // ort: wo die Bühne steht, 'halle' oder 'werk' (Werkhalle, WERK); trip:
  // laufende Fahrt der Kamera zwischen beiden (tripStart). Startansicht in
  // der Werkhalle von vorn rechts oben (WERK_HOME_DIR).
  let ort = 'halle', trip = null;
  // Hülle je Zone der Arbeitsplätze am Boden (WERK_BODEN), aus den Maßen
  // der Stücke im Satz (werkBauen): { name, h: [x0, x1, oben, z0, z1] }.
  // Je Bühne: Eine neue ohne Boden (Stufe niedrig) erbte sonst die Hüllen
  // der vorigen, und keepWerk sperrte Zonen, in denen nichts steht.
  const werkBodenHuellen = [];
  // liegt p (Hallenmeter) in der Hülle einer Zone, um rand größer
  const werkImBoden = (x, y, z, rand) => werkBodenHuellen.some(({ h }) => x > h[0] - rand && x < h[1] + rand && y < h[2] + rand && z > h[3] - rand && z < h[4] + rand);
  const homeDir = () => (ort === 'werk' ? WERK_HOME_DIR : HOME_DIR);
  const homePos = () => homeDir().clone().multiplyScalar(homeDist()).add(controls.target);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 2.2, 0);
  controls.enableDamping = true;
  // Dämpfung je Bild bei 60 Bildern je Sekunde; im Bildtakt nach der Uhr
  // umgerechnet (frame(), vor controls.update)
  const DAMPING = 0.08;
  controls.dampingFactor = DAMPING;
  // Rechte Maustaste ziehen schiebt den Blick durch die Halle (Krisz,
  // 29.10.2026: „mit rechtsclick gedrückthalten und ziehen sich in der
  // hangar mit der kamera bewegen“): Ziel und Kamera wandern zusammen
  // waagrecht über den Boden, der Boden folgt der Maus (zu sich ziehen fährt
  // nach vorn). Grenzen: keepPan, keepOut. Am Telefon bleiben zwei Finger
  // beim Zoomen, sonst schöbe jedes Spreizen die Ansicht mit.
  controls.enablePan = true;
  controls.screenSpacePanning = false;
  renderer.domElement.addEventListener('pointerdown', (e) => { controls.enablePan = e.pointerType !== 'touch'; }, { capture: true });
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = Math.PI / 2 - 0.03; // nie unter den Boden
  // Kein Umlauf (Krisz, 2026-10-18: keine automatische Kameradrehung): die
  // Kamera bewegt nur, wer sie zieht, zoomt oder die Ansicht zuruecksetzt.
  controls.autoRotate = false;
  camera.position.copy(homePos());
  controls.update();
  let touched = false;
  // Bildtakt (frame): bis activeUntil die volle Rate, sonst die des Leerlaufs.
  // seen: letzte Zeigerbewegung über der Bühne; mit activeUntil das Maß für
  // Leerlauf und Ruhe (frame()).
  let activeUntil = 0, dragging = false, seen = performance.now();
  const wake = (ms) => { activeUntil = Math.max(activeUntil, performance.now() + ms); };
  // Auslaufen nach dem Loslassen (frame()): Im Hintergrund (Fenster nicht
  // vorn, Zeiger nicht über der Bühne) zeichnet sie sonst nichts. Ohne dies
  // blieb das Bild mitten im Nachlaufen der Kamera stehen, die Tafeln noch
  // nicht an ihrem Platz: die Ausrüstung quer über dem Namen des Schiffs
  // (Aufnahme vom PC 19.11.2026, Fenster im Hintergrund). Bis settleUntil
  // zeichnet sie weiter; die Tafeln verlängern das, solange sie noch
  // wandern, höchstens SETTLE_MAX ab dem Loslassen.
  let settleUntil = 0, settleFrom = 0;
  const SETTLE_MAX = 10000;
  // Ziel kam aus focus(): ein Punkt am Schiff, der mit dem Schiff wandert
  let onPoint = false;
  // panned: das Ziel ist geschoben, also nicht mehr Schiffsmitte oder
  // Hardpoint (keepPan); panLive: wann zuletzt mit der Maus geschoben wurde,
  // 0 seit der letzten Kamerafahrt
  let panned = false, panLive = 0;
  // walk: Einsteigen läuft (enter, walkStep); solange ruhen OrbitControls,
  // Grenzen und Shift-Optik
  let walk = null;
  // post: die Kamera fährt in den Leitstand, steht dort vor dem Terminal oder
  // fährt zurück (leitGo, leitLeave); leitScreen: dessen Bild auf dem Monitor des Pults
  // placeWish: zählt die Wünsche der Seite (place) und jeden Schiffswechsel;
  // wer auf eine laufende Fahrt oder auf die Halle wartet, fährt danach nur,
  // wenn seiner noch der letzte ist
  let post = null, leitScreen = null, placeFn = null, placeTold = '', placeWish = 0;
  controls.addEventListener('start', () => { touched = true; dragging = true; fly = null; });
  // Kamerafahrt statt Sprung: Ziel und Abstand gleiten, die Richtung läuft
  // auf der Kugel um das Schiff herum (nicht quer hindurch).
  let fly = null;          // { a: Spherical, b: Spherical, ta, tb, t0, dur }
  // Abstandsgrenzen des neuen Schiffs während seiner Kamerafahrt (camHold):
  // die Fahrt bringt die Kamera hinein, OrbitControls setzte sie sonst im
  // ersten Bild auf den neuen Mindest- oder Höchstabstand. Früher nahm das
  // Skalieren der Halle die Kamera mit; seit die Halle wächst, sprang sie
  // (29.10.2026, Gladius -> Carrack 34 auf 51 m in einem Bild).
  let camHold = null;
  function holdCam() {
    const L = camera.position.distanceTo(controls.target);
    camHold = { min: controls.minDistance, max: controls.maxDistance };
    controls.minDistance = Math.min(camHold.min, L);
    controls.maxDistance = Math.max(camHold.max, L);
  }
  const sph = (pos, tgt) => new THREE.Spherical().setFromVector3(pos.clone().sub(tgt));
  function flyTo(tgt, pos, dur = 900) {
    // Was die Dämpfung vom Schieben noch nachlaufen ließe, jetzt ganz und
    // geprüft (keepPan), sonst verschöbe es das Ziel der Fahrt
    if (panLive) { controls.enableDamping = false; controls.update(); controls.enableDamping = true; }
    panned = false; panLive = 0;
    if (reduceMotion) { controls.target.copy(tgt); camera.position.copy(pos); fly = null; return; }
    const a = sph(camera.position, controls.target), b = sph(pos, tgt);
    // kürzester Weg um die Hochachse
    const d = ((b.theta - a.theta + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    b.theta = a.theta + d;
    fly = { a, b, ta: controls.target.clone(), tb: tgt.clone(), t0: performance.now(), dur };
  }
  const flyStep = (now) => {
    const k = Math.min(1, (now - fly.t0) / fly.dur);
    const e = inOut3(k);
    controls.target.lerpVectors(fly.ta, fly.tb, e);
    const s = new THREE.Spherical(
      THREE.MathUtils.lerp(fly.a.radius, fly.b.radius, e),
      THREE.MathUtils.lerp(fly.a.phi, fly.b.phi, e),
      THREE.MathUtils.lerp(fly.a.theta, fly.b.theta, e));
    camera.position.setFromSpherical(s).add(controls.target);
    if (k >= 1) fly = null;
  };
  // Das Schiff wechselt die Standhöhe (die Halle kam nach dem Schiff). Ein
  // mit focus() gezielter Punkt sinkt mit, samt laufendem Flug. Startansicht
  // und ein nur gedrehter Blick zielen auf eine feste Höhe über dem Boden,
  // die für die echte Halle gilt; die bleiben stehen.
  function settleShip(y) {
    if (!current) return;
    const dy = y - current.group.userData.baseY;
    current.group.userData.baseY = y;
    if (!onPoint || !dy) return;
    if (fly) { fly.ta.y += dy; fly.tb.y += dy; }
    else { controls.target.y += dy; camera.position.y += dy; }
  }
  controls.addEventListener('end', () => {
    // die Dämpfung läuft nach dem Loslassen noch etwa eine Sekunde
    dragging = false;
    wake(1500);
    settleFrom = performance.now(); settleUntil = settleFrom + 1500;
  });

  // Echte Halle: wird geladen, sobald die Bühne steht. room = Innenraum im
  // Modellraum (Bodenmitte, halbe Breite/Länge, Höhe).
  // Maßstab der echten Halle: Originalgröße, solange das Schiff hineinpasst
  // (mit Aufzug: aufs Feld, liftScale; sonst in den Raum, 2 m Rand, 4 m
  // Luft unter der Decke). Krisz 27.10.2026: „ich möchte dass alle schiffe
  // deren echte originalgrösse haben“. Bis dahin wuchs die Halle schon ab
  // 28 m Spannweite mit, damit die Kamera das ganze Schiff mit Abstand
  // umrunden kann (Constellation k 2,1, Carrack 4,1); so sah jedes Schiff
  // in der Halle gleich groß aus. Jetzt stehen 176 von 231 in der Halle in
  // Spielgröße; passt ein Schiff nicht mit Abstand ins Bild, weitet sich
  // der Blickwinkel (fitFov), und die Kamera bleibt im Raum (camSpace: in
  // der Kugel ihr waagrechter Abstand, 0,94 x Entfernung, unter 90 % der
  // halben Breite; seit 13.11.2026 dazu der Gang zu den Stirnwänden).
  // Gerät und Crew stellen sich aufs Feld und frei vom Rumpf (layDienst).
  // Mit Aufzug steht das Schiff ganz auf dem Feld, mit 1 m Rand.
  const liftScale = () => {
    const L = realHall?.liftL;
    return L && lastInfo ? Math.max((2 * lastInfo.halfW + 2) / (L.to[0] - L.from[0]), (lastInfo.len + 2) / (L.to[1] - L.from[1])) : 0;
  };
  // Wächst die Halle (HALL_GROW), bleibt sie im Maßstab 1, ebenso eine Halle
  // in fester Größe (HALL_FEST)
  const realHallScale = (room) => (realHall?.grow || realHall?.fest ? 1 : Math.max(1, liftScale(), lastInfo ? Math.max((2 * lastInfo.halfW + 4) / (2 * room.halfW),
    (lastInfo.len + 4) / (2 * room.halfL), (lastInfo.height + 4) / room.height) : 0));

  // Zuwachs der Halle (HALL_GROW, hallGrowPrep): grow.d gilt gerade
  // (Modellmeter je Achse), grow.to ist der für das Schiff (scaleWorld).
  // Beim Wechsel auf dem Aufzug gleitet die Halle unter geschlossenem Tor
  // dorthin (growTo, growStep in der Bildschleife), sonst springt sie
  // (growApply). Der Shader rückt die Halle; was nicht im Hallenshader
  // steht (Lampen, Deko, Schachtlicht, Tor, Hüllen), rückt growApply.
  // Gleiten: GROW_SPEED m/s, in den Grenzen GROW_MS.
  const GROW_MS = [900, 2200], GROW_SPEED = 30;
  const grow = { d: new THREE.Vector3(), to: new THREE.Vector3(), glide: null };
  const growV = new THREE.Vector3(), growW = new THREE.Vector3(), growT = new THREE.Vector3(), growBox = new THREE.Box3();
  // Versatz eines Punkts im Raum der Halle (Modellmeter ab Feldmitte, Boden 0) beim Zuwachs d
  function growOff(x, y, z, out = new THREE.Vector3(), d = grow.d) {
    const s = realHall?.grow?.s;
    if (!s) return out.set(0, 0, 0);
    return out.set(growFrac(s, x, 0) * d.x, growFrac(s, y, 1) * d.y, growFrac(s, z, 2) * d.z);
  }
  // Versatz der Werkhalle in x (Hallenmeter), sie rückt mit der Westwand
  const wkX = () => werkU.off.value.x;
  // ein Punkt der Halle dorthin, wo er gestreckt steht, und zurück (im
  // gestreckten Stück auf die Ebene)
  const growMap = (p, out = new THREE.Vector3(), d = grow.d) => out.copy(p).add(growOff(p.x, p.y, p.z, growW, d));
  function growUnmap(p, out = new THREE.Vector3(), d = grow.d) {
    out.copy(p);
    const s = realHall?.grow?.s;
    if (!s) return out;
    for (let i = 0; i < 3; i++) {
      const v = p.getComponent(i), di = d.getComponent(i), hi = s.hi[i] + s.fhi[i] * di, lo = s.lo[i] + s.flo[i] * di;
      out.setComponent(i, v >= hi ? v - s.fhi[i] * di : v <= lo ? v - s.flo[i] * di : Math.min(Math.max(v, s.lo[i]), s.hi[i]));
    }
    return out;
  }
  // Zuwachs für ein Schiff: die Hangargröße, die es fasst (growPick,
  // HALL_GROW.sizes). Welche das ist, erfährt die Seite (hangarTell).
  function growFor(info) {
    const G = realHall?.grow, L = realHall?.liftL, out = new THREE.Vector3();
    if (!G || !L) return out;
    const pick = growPick(info, L, G.s, realHall.room.height);
    if (pick.size != null) hangarTell(info.id ?? null, pick.size, L.to[0] - L.from[0] + pick.grow[0], L.to[1] - L.from[1] + pick.grow[2], (G.s.clear ?? realHall.room.height) + pick.grow[1]);
    return out.fromArray(pick.grow);
  }
  // Hangargröße der Halle, wie sie steht oder gerade wird, und für welches
  // Schiff: { id, size, w, l, h }, id wie in show(url, { id }) (null: noch
  // kein Schiff), size 'S' bis 'XL' oder '' für eine Halle nach Maß
  // (growPick), dazu das Feld (Breite w, Länge l) und die freie Höhe h
  // darüber in m. null, solange keine echte Halle steht oder sie keine Stufen
  // kennt. Die Seite hört mit onHangar zu.
  let hangarFn = null, hangarNow = null;
  function hangarTell(id, size, w, l, h) {
    if (hangarNow && hangarNow.id === id && hangarNow.size === size && hangarNow.w === w && hangarNow.l === l && hangarNow.h === h) return;
    hangarNow = { id, size, w, l, h };
    hangarFn?.({ ...hangarNow });
    // der Monitor im Leitstand nennt die Hangargröße neben dem Fenster (leitDraw)
    if (leitScreen) { leitDraw(); wake(200); }
  }
  // Maßstab der Hallenlampen (scaleLamps, growApply). Wächst die Halle an
  // Streifen, bleibt sie im Maßstab 1, die sechs Lampen aber rücken um die
  // Feldmitte so weit auseinander und hinauf, wie das Feld gewachsen ist,
  // Reichweite und Stärke wie beim Maßstab. An ihrem Platz an der Decke
  // standen sie 4 m über dem Brückenturm der Idris: Ihr Kegel traf nur ihn,
  // Rumpf und Feld blieben schwarz.
  const lampK = (d = grow.d) => {
    const L = realHall?.liftL;
    if (!realHall?.grow || !L) return hallRoot.scale.x;
    const w = L.to[0] - L.from[0], l = L.to[1] - L.from[1], h = realHall.room.height;
    return Math.max(1, (w + d.x) / w, (l + d.z) / l, (h + d.y) / h);
  };
  // Raum der Halle mit Zuwachs d (Hälften, Höhe), Mitte wie im Manifest
  const grownRoom = (d = grow.d) => {
    const R = realHall.room;
    return { center: R.center, halfW: R.halfW + d.x / 2, halfL: R.halfL + d.z / 2, height: R.height + d.y };
  };
  function growApply(d) {
    const G = realHall?.grow;
    grow.d.copy(d);
    if (!G) return;
    // Ebenen der Streckung (Mitten der Streifen) und Anteile je Seite, im Raum der Halle
    hallGrow.lo.value.fromArray(G.s.lo); hallGrow.hi.value.fromArray(G.s.hi);
    hallGrow.flo.value.fromArray(G.s.flo); hallGrow.fhi.value.fromArray(G.s.fhi);
    hallGrow.d.value.set(d.x, d.y, d.z, 1 / G.s.step);
    const hx = d.x / 2, hz = d.z / 2;
    // Spiellampen (Modellraum, ihre Gruppe steht um org verschoben): um die
    // Feldmitte auseinander und hinauf (lampK)
    const kL = lampK(d);
    if (hallLamps) for (const q of hallLamps.children) {
      if (!q.isLight) continue;
      const b = (q.userData.growAt ??= q.position.clone());
      q.position.copy(b).sub(G.org).multiplyScalar(kL).add(G.org);
      if (q.target && q.target.parent === hallLamps) q.target.position.copy(q.target.userData.growAt ??= q.target.position.clone()).sub(G.org).multiplyScalar(kL).add(G.org);
      q.intensity = q.userData.base.I * kL * kL; q.distance = q.userData.base.dist * kL;
    }
    // ausgesparter Boden unter dem Rand, Durchgang zur Werkhalle (Wand der Westnische)
    const C = G.cut;
    if (C.z > 0) hallCut.value.set(C.x + hx, C.y + hz, C.z + hx, C.w + hz);
    if (G.door.w > 0) hallDoor.value.x = G.door.x + growFrac(G.s, G.door.x, 0) * d.x;
    const sh = realHall.shaft;
    if (sh) {
      // Schacht: Nische, Licht und Dunst nach seinen Maßen, Lampen an den Wänden
      hallPocket.value.x = sh.hx + hx; hallPocket.value.y = sh.hz + hz;
      hallShaft.a.value.x = sh.hx + hx; hallShaft.a.value.y = sh.hz + hz;
      sh.around = 4 * (sh.hx + hx + sh.hz + hz);
      hallShaft.e.value.x = Math.round(sh.around / SHAFT_RUN_GAP) / sh.around;
      (sh.lights || []).forEach((q, i) => {
        growOff(q.pos[0], q.pos[1], q.pos[2], growV, d);
        hallPit.a.value[i].x = q.pos[0] + growV.x; hallPit.a.value[i].y = q.pos[1] + growV.y; hallPit.a.value[i].z = q.pos[2] + growV.z;
      });
      if (sh.fx) for (const c of sh.fx.children) {
        const b = (c.userData.growAt ??= c.position.clone());
        c.position.copy(b).add(growOff(b.x, b.y, b.z, growV, d));
      }
      // Das Tor dehnt sich über der Öffnung (hgGateOf), seine Karten
      // bleiben im Maßstab des Bodens. Die Flügel verschiebt erst der
      // Shader: three.js prüft sie dann nicht einzeln gegen das Bild
      hallGate.value.set(1 + hx / sh.hx, 1 + hz / sh.hz, sh.hx, sh.hz);
      if (sh.gate) for (const b of sh.gate.batches) {
        b.userData.growCull ??= [b.frustumCulled, b.perObjectFrustumCulled];
        const zero = !d.x && !d.z;
        b.frustumCulled = zero && b.userData.growCull[0]; b.perObjectFrustumCulled = zero && b.userData.growCull[1];
      }
    }
    if (realHall.werk) {
      const g = realHall.werk.group;
      growOff(WERK.feld.x, 1, WERK.feld.z, werkU.off.value, d);
      g.position.copy(g.userData.growAt ??= g.position.clone()).add(werkU.off.value);
    }
    if (realHall.deko) layDeko(realHall.deko, realHall.deko.k || hallRoot.scale.x, d);
    growBounds(d);
    // der Leitstand rückt mit der Südwand: Schirm und Kamera davor mit
    leitLay();
    if (post?.state === 'an') leitSet();
  }
  // Hüllen für die Sichtprüfung von three.js: je mitwachsendem Mesh der
  // Quader in Ruhe, im Raum der Halle verschoben. Geteilte Geometrie (eine
  // Hülle für mehrere Lagen) wird bei Zuwachs nie ausgeblendet.
  function growBoundsInit() {
    const G = realHall?.grow;
    if (!G) return;
    const uses = new Map(), list = [];
    hallRoot.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(hallRoot.matrixWorld).invert();
    hallRoot.traverse((n) => { if (n.isMesh) uses.set(n.geometry, (uses.get(n.geometry) || 0) + 1); });
    hallRoot.traverse((n) => {
      if (!n.isMesh || n.isBatchedMesh || n.isInstancedMesh || ![].concat(n.material).some((m) => m.userData.grow)) return;
      const g = n.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const M = new THREE.Matrix4().multiplyMatrices(inv, n.matrixWorld);
      list.push({ mesh: n, M, Mi: M.clone().invert(), box: g.boundingBox.clone(), cull: n.frustumCulled, shared: uses.get(g) > 1 });
    });
    G.list = list;
  }
  function growBounds(d) {
    const G = realHall?.grow;
    if (!G) return;
    const zero = !d.x && !d.y && !d.z;
    for (const e of G.list) {
      if (e.shared) { e.mesh.frustumCulled = zero && e.cull; continue; }
      growBox.copy(e.box).applyMatrix4(e.M);
      const { min: a, max: b } = growBox;
      growOff(a.x, a.y, a.z, growV, d); growOff(b.x, b.y, b.z, growW, d);
      a.add(growV); b.add(growW);
      growBox.applyMatrix4(e.Mi);
      const g = e.mesh.geometry;
      (g.boundingBox ??= new THREE.Box3()).copy(growBox);
      g.boundingSphere = growBox.getBoundingSphere(g.boundingSphere ?? new THREE.Sphere());
    }
  }
  // Gleiten zum Zuwachs b; das Versprechen hält, bis die Halle steht (oder
  // ein neues Gleiten beginnt)
  function growTo(b) {
    grow.glide?.done();
    grow.glide = null;
    const dist = b.distanceTo(grow.d);
    if (dist < 1e-6) return Promise.resolve();
    const dur = THREE.MathUtils.clamp((dist / GROW_SPEED) * 1000, GROW_MS[0], GROW_MS[1]);
    return new Promise((done) => { grow.glide = { a: grow.d.clone(), b: b.clone(), t0: performance.now(), dur, shade: performance.now(), done }; });
  }
  function growStep(now) {
    const g = grow.glide;
    if (!g) return;
    const t = Math.min(1, (now - g.t0) / g.dur);
    growApply(growT.copy(g.a).lerp(g.b, inOut3(t)));
    // die festen Schatten gleiten mit (wie propStep), am Ende genau. Am Ende
    // dazu die Schattenkegel neu richten (scaleLamps): scaleWorld() hat sie
    // vor dem Gleiten gerichtet, als die Lampen noch am alten Ort standen,
    // und der Schatten des Schiffs blieb nach dem Wechsel gröber als nach
    // frischem Laden (Carrack nach der Pisces: focus 1 statt 0,77).
    if (t >= 1) scaleLamps();
    else if (now - g.shade >= PROP_SHADOW_MS) { g.shade = now; renderHallShadows(statZug++); }
    if (t < 1) return;
    grow.glide = null;
    g.done();
    growSettled();
  }
  // Die Halle steht im neuen Zuwachs: Spiegelungskugel, Freiraum der Kamera
  // und Grundflächen der Crew für sie
  function growSettled() {
    if (hallEnv && !realHall.probe) captureHallEnv(true).catch((e) => console.error(e));
    camFree = null; freeDirty = true;
    const deko = realHall.deko ? dekoBlocks(realHall.deko, hallRoot.scale.x) : [];
    life.setBlocks([...(realHall.dienst?.blocks ?? []), ...deko], realHall.dienst?.hull ?? null, crewPlaces(deko));
  }
  // Arbeitsplätze, Feld und Grundflächen je Stück für die Crew mit Skelett
  const crewPlaces = (deko) => ({ spots: realHall?.dienst?.spots ?? [], field: realHall?.dienst?.field ?? null, boxes: [...(realHall?.dienst?.boxes ?? []), ...deko] });

  // Einrichtung und Deko stehen in Originalgröße: gelegt für den Maßstab kk
  // (1/kk im Modell der Halle), im Ruhezustand kk = k. propGlide { a, t0,
  // dur }: Beim Schiffswechsel wachsen sie erst mit der Halle mit, dann
  // gleiten sie, während Tor und Aufzug fahren, langsam auf Originalgröße,
  // gleichmäßig im Verhältnis (geometrisch). Sonst schrumpften sie im
  // stillstehenden Bild auf einen Schlag (Gladius -> Carrack: k 1 auf 3,9,
  // Kisten auf ein Viertel); in 0,7 s mit der Kamerafahrt sah man sie
  // noch schrumpfen.
  // Unterwegs (part) rechnet die Einrichtung reihum je Bild höchstens
  // PROP_VERTS Ecken neu: alle auf einmal wären auf hoch 930 000 Ecken
  // (11 MB Upload) in jedem Bild der Fahrt.
  const PROP_GLIDE_MS = 2400, PROP_VERTS = 200000;
  let propGlide = null, propK = 1, furnAt = 0;
  function layProps(kk, part = false) {
    propK = kk;
    const F = realHall.furniture;
    if (!part) scaleFurniture(F, 1 / kk);
    else {
      for (let n = 0, j = 0; j < F.length && n < PROP_VERTS; j++, furnAt = (furnAt + 1) % F.length) {
        const f = F[furnAt];
        if (f.s === 1 / kk) continue;
        scaleFurniture([f], 1 / kk);
        n += f.mesh.geometry.attributes.position.count;
      }
    }
    if (realHall.deko) layDeko(realHall.deko, kk);
  }
  // Die festen Hallenschatten (renderHallShadows) gleiten mit: alle
  // PROP_SHADOW_MS neu und am Ende genau. Sonst lagen Einrichtung und Deko
  // bis zum nächsten Schiffswechsel mit ihrer gewachsenen Größe in ihnen.
  const PROP_SHADOW_MS = 250;
  const propStep = (now) => {
    const t = Math.min(1, (now - propGlide.t0) / propGlide.dur);
    const b = hallRoot.scale.x;
    layProps(t >= 1 ? b : propGlide.a * Math.pow(b / propGlide.a, inOut3(t)), t < 1);
    if (t >= 1 || now - propGlide.shade >= PROP_SHADOW_MS) { propGlide.shade = now; statK = ''; renderHallShadows(t >= 1 ? -1 : statZug++); }
    if (t >= 1) propGlide = null;
  };

  // Maßstab in der Werkhalle (WERK): Das Fahrzeug passt mit Rand auf die
  // Bühne (Bug längs x), unter den Boden der Grube und unter den Spot, die
  // Kamera der Grundansicht in den Raum. werkRoom: Platz vom Ziel über der
  // Bühne längs WERK_HOME_DIR bis 0,8 m vor Wand, Boden oder Decke
  const werkRoom = (k) => {
    const R = WERK.raum, F = WERK.feld, d = WERK_HOME_DIR, m = 0.8;
    let L = Infinity;
    for (const [a, lo, hi, p] of [['x', R.x[0] + m, R.x[1] - m, F.x], ['y', 0.4, R.h - 0.8, 1.5], ['z', R.z[0] + m, R.z[1] - m, F.z]]) {
      if (d[a] > 1e-9) L = Math.min(L, (hi - p) / d[a]);
      else if (d[a] < -1e-9) L = Math.min(L, (lo - p) / d[a]);
    }
    return L * k;
  };
  // Bezugsmaß der Kamera (wantDist). Auf dem Schiffsfeld mindestens 6 m. In
  // der Werkhalle sieht die Startansicht das Fahrzeug von vorn (WERK_HOME_DIR):
  // Dort zählt auch die Höhe, und kleine Fahrzeuge (Pulse, PTV, ATLS) stehen
  // mit 3 m Mindestmaß näher; mit 6 m wirkten sie verloren auf der Bühne
  // (Hangar-Politur 23.11.2026, Stelle 6).
  const spanOf = (info) => (ort === 'werk' ? Math.max(info.len, info.halfW * 2, info.height * 1.5, 3) : Math.max(info.len, info.halfW * 2, 6));
  const werkScale = (info) => {
    const F = WERK.feld;
    return Math.max(1, (info.len + 1) / (2 * F.hx), (2 * info.halfW + 1) / (2 * F.hz), (info.height + 0.6) / (-WERK_PAD_DOWN - 0.1), (info.height + 1.2) / WERK.spot.y, wantDist(spanOf(info)) / werkRoom(1));
  };
  const hallScale = (info) => (ort === 'werk' && realHall?.werk ? werkScale(info) : realHallScale(realHall.room));

  // Halle, Licht, Nebel und Kamera auf die Schiffsgröße einstellen.
  // hold: Einrichtung und Deko bleiben, wie sie liegen (Schiffswechsel auf
  // dem Aufzug, show() setzt dann propGlide). keep: dazu bleiben
  // Wartungsplatz und Crew, wie sie stehen (die Kamera fährt gerade aus der
  // Halle, werkRescale)
  function scaleWorld(shipInfo, hold = false, keep = false) {
    lastInfo = shipInfo;
    span = spanOf(shipInfo);
    S = Math.max(1, span / 16);
    if (hall) {
      hall.scale.setScalar(S);
      floor.scale.setScalar(HALL_R * S * 1.02);
      floorTex.repeat.set((HALL_R * S * 2) / 8, (HALL_R * S * 2) / 8); // Kachel 4 m (Textur = 2x2 Platten)
    }
    scene.fog.near = HALL_R * S * 1.1; scene.fog.far = HALL_R * S * 3.2;
    if (realHall) {
      const k = hallScale(shipInfo);
      hallRoot.scale.setScalar(k);
      hallNoTileInvK.value = 1 / k;
      // Die Halle wächst um das Schiff (HALL_GROW): auf dem Aufzug gleitet
      // sie unter geschlossenem Tor dorthin (show), sonst steht sie gleich
      // so. In der Werkhalle bleibt sie, wie sie ist.
      let grew = false;
      if (realHall.grow && ort !== 'werk') {
        grow.to.copy(growFor(shipInfo));
        if (!hold && !grow.to.equals(grow.d)) { grow.glide?.done(); grow.glide = null; growApply(grow.to); grew = true; }
      } else if (realHall.fest && ort !== 'werk') {
        // Halle in fester Größe: ihre Stufe und ihre Landefläche, für jedes Schiff dieselbe
        const P = realHall.fest;
        hangarTell(shipInfo.id ?? null, P.size, P.pad.to[0] - P.pad.from[0], P.pad.to[1] - P.pad.from[1], P.clear);
      }
      if (!hold) { propGlide = null; layProps(k); }
      if (realHall.dienst && !keep) layDienst(realHall.dienst, shipInfo, k);
      // Kein Dunst im hellen Innenraum: erst die Stirnwände verschwimmen leicht.
      const R = realHall.grow ? grownRoom(grow.to) : realHall.room;
      scene.fog.near = R.halfL * k * 1.2; scene.fog.far = R.halfL * k * 4;
      scaleLamps();
      leitLay();
      if (grew) growSettled();
    }
    key.position.set(9 * S, HALL_H * S * 0.92, 12 * S);
    key.target.position.set(0, shipInfo.height * 0.4, 0);
    key.shadow.camera.near = 4 * S; key.shadow.camera.far = 60 * S;
    key.shadow.camera.updateProjectionMatrix();
    rim.position.set(-12 * S, 12 * S, -14 * S); rim.target.position.set(0, shipInfo.height * 0.5, 0);
    doorLight.position.copy(polar(HALL_R * S, DOOR_ANGLE, HALL_H * S * 0.4));
    fill.position.set(-10 * S, 6 * S, 10 * S);
    camera.far = HALL_R * S * 6; camera.updateProjectionMatrix();
    controls.minDistance = Math.max(4, span * 0.45);
    controls.maxDistance = HALL_R * S * 0.95;
    camLimit = Infinity; camSp = null; camHome = Infinity;
    if (realHall) {
      const k = hallRoot.scale.x, R = realHall.grow ? grownRoom(grow.to) : realHall.room;
      if (ort === 'werk' && realHall.werk) {
        camLimit = camHome = werkRoom(k);
        controls.maxDistance = Math.max(controls.minDistance, camLimit);
      } else {
        // Kugel und Gang (camSpace); die Halle steht mit dem Feld im Ursprung
        const mp = realHall.model.position, G = realHall.grow;
        camSp = camSpace(shipInfo, R, k, [(R.center[0] + mp.x) * k, (R.center[2] + mp.z) * k], G ? (G.s.clear ?? realHall.room.height) + grow.to.y : null);
        camLimit = camSp.ball;
        controls.minDistance = camSp.min; controls.maxDistance = camSp.far;
        camHome = camReach(camSp, homeAt.set(0, homeY(shipInfo.height), 0), HOME_DIR);
      }
      camera.far = Math.max(R.halfL, R.height) * k * 4;
      camera.updateProjectionMatrix();
    }
    if (camHold && fly) holdCam();
    fitFov();
    // Staub füllt den Raum um das Schiff bis über den Rumpf; Punktgröße in
    // Welteinheiten mitstrecken, sonst wird er bei großen Schiffen zu Sand.
    const dw = span * 1.3;
    if (dust) {
      dust.pts.scale.set(dw, shipInfo.height * 1.8 + 4, dw);
      dust.pts.material.size = 0.035 * Math.max(1, span / 14);
    }
    // Deko, wo sie nach dem Gleiten steht (propGlide): Die Crew stellt sich jetzt auf
    if (keep) return;
    life.root.scale.setScalar(1);
    const deko = realHall?.deko ? dekoBlocks(realHall.deko, hallRoot.scale.x, grow.to) : [];
    life.setBlocks([...(realHall?.dienst?.blocks ?? []), ...deko], realHall?.dienst?.hull ?? null, crewPlaces(deko));
    life.layout(S, shipInfo);
  }

  const draco = new Entpacker(SMALL).setDecoderPath('/vendor/three/addons/libs/draco/gltf/');
  // Komprimierte Texturen (KTX_BAU oben; Krisz 13.11.2026: „es braucht viel
  // zu viele Ressourcen um das Hangar laufen zu lassen“). Gemessen an dem Tag
  // in der Probe mit Halle und Gladius, hohe Stufe, RTX 3070 Ti: Texturen am
  // Zeichenkontext 1.507 MB, komprimiert 516 MB; Grafikspeicher im
  // Task-Manager 2,0 GB, komprimiert 1,0 GB; Bildrate und Ladezeit gleich.
  // Den Loader und seinen Umwandler (WebAssembly, in bis zu vier Workern)
  // holt erst das erste Bild. Aus bleibt der Weg
  //  - am Telefon unter einem Deckel des Wächters (opts.cap) und mit einer
  //    gewählten Stufe (KTX_TEL unten);
  //  - ohne BC7 oder ASTC: der Umwandler packte sonst nach RGBA aus oder in
  //    ein schwächeres Format, und nichts wäre gewonnen;
  //  - mit ?bilder=webp (opts.bilder), zum Vergleich beider Wege;
  //  - ohne crypto.subtle (keine sichere Herkunft): die Kennung der
  //    eingebetteten Bilder ließe sich nicht rechnen.
  // Fehlt ein Zwilling, kommt das Bild aus dem WebP, und die Konsole nennt
  // es (verify:hangar-ktx hält die Zwillinge vollständig, check:hangar-shader
  // zählt einen fehlenden als FEHLER).
  //
  // Am Telefon (seit 15.11.2026). Krisz' iPhone 12 lud die volle Halle an
  // dem Tag zum ersten Mal ganz, danach nahm ihm das Telefon den
  // Zeichenkontext („Hoch, nach dem Laden, Grafik verloren“). Im
  // Telefonformat gezählt lagen mit Halle und Gladius 198 MB Texturen bei
  // der Grafikkarte (540 Karten zu 256 px als RGBA8), dazu 139 MB Geometrie
  // und 25 bis 39 MB Zwischenbilder; die leichte Ansicht, die auf dem Gerät
  // steht, braucht zusammen 120 MB. Mit den Zwillingen sind es 82 MB
  // Texturen bei derselben Kante, und beim Laden warten 38 statt 132 MB
  // ausgepackte Bilder auf das Hochladen.
  // Das Telefon holt die kleine Fassung jedes Zwillings (KTX_KLEIN oben,
  // scripts/lib/hangar-ktx.mjs): die ganzen wögen für Halle und Gladius
  // 34 MB, das WebP der Ablage 10 MB, und der Umwandler packte Stufen aus,
  // die niemand hochlädt. Zwei Worker statt vier: jeder hält seinen eigenen
  // Umwandler im Arbeitsspeicher.
  // Unter einem Deckel des Wächters (leichte Ansicht) und mit einer
  // gewählten Stufe bleibt es beim WebP: Die leichte Ansicht steht auf
  // seinem Gerät so, wie sie ist, und sie ist der Weg zurück, wenn die
  // Zwillinge dort etwas nicht tragen. Erprobt ist der Weg am Telefon erst,
  // wenn er auf einem echten steht (.planning/WINDOWS.md).
  const KTX_TEL = SMALL && !FORCED && !opts.cap;
  const KTX_AN = (!SMALL || KTX_TEL) && opts.bilder !== 'webp' && !!globalThis.crypto?.subtle;
  const KTX_ORT = KTX_TEL ? '/hangar/ktx-klein/' : '/hangar/ktx/', KTX_V = KTX_TEL ? `${KTX_BAU}-${KTX_KLEIN}` : KTX_BAU;
  const KTX_NAMEN = { 36492: 'BC7', 36493: 'BC7', 37808: 'ASTC', 37496: 'ETC2', 37492: 'ETC2', 33776: 'BC1', 33777: 'BC1', 33779: 'BC3' };
  const ktxStat = { n: 0, bytes: 0, miss: 0, fmt: new Map(), told: -1, timer: 0, why: null };
  const ktxTell = () => {
    if (ktxStat.timer) return;
    ktxStat.timer = setTimeout(() => {
      ktxStat.timer = 0;
      if (ktxStat.told === ktxStat.n + ktxStat.miss) return;
      ktxStat.told = ktxStat.n + ktxStat.miss;
      const fmt = [...ktxStat.fmt].map(([k, n]) => `${KTX_NAMEN[k] ?? k} ${n}`).join(', ');
      console.info(`[hangar] Texturen komprimiert: ${ktxStat.n} (${fmt || 'keine'}; ${Math.round(ktxStat.bytes / 1048576)} MB für die Grafikkarte), ohne Zwilling aus dem WebP: ${ktxStat.miss}`);
    }, 2000);
  };
  // Woher die Bilder dieses Laufs kamen, für die Spur des Wächters der Seite
  // (hangar-overview.js, WAECHTER.bilder): 'komprimiert' (jedes aus seinem
  // Zwilling), 'gemischt' (ein Teil aus dem WebP: ein Zwilling fehlte, oder
  // der Umwandler wurde abgestellt), 'webp' (keines aus einem Zwilling).
  const bilder = () => (!ktxStat.n ? 'webp' : ktxStat.miss || ktxWach.aus ? 'gemischt' : 'komprimiert');
  let ktxLoader = null;
  // Gibt einen Loader samt Workern frei. dispose() von three beendet nur,
  // was es gerade gibt: Ist der Umwandler noch unterwegs, baut init() danach
  // trotzdem die Quelle der Worker und startet die wartenden Aufträge.
  // Deshalb erst die Zahl der Worker auf null (kein neuer entsteht, was
  // wartet, bleibt liegen) und nach dem Start noch einmal aufräumen
  // (Review zu PR #361).
  const ktxFrei = (L) => {
    if (!L) return;
    L.setWorkerLimit(0);
    L.dispose();
    L.transcoderPending?.then(() => { L.workerPool.dispose(); if (L.workerSourceURL) URL.revokeObjectURL(L.workerSourceURL); }).catch(() => {});
  };
  const ktxStart = () => (ktxLoader ??= import('three/addons/loaders/KTX2Loader.js').then(({ KTX2Loader }) => {
    if (ktxWach.aus) throw new Error(ktxStat.why ?? 'abgestellt');
    const L = new KTX2Loader().setTranscoderPath('/vendor/three/addons/libs/basis/').setWorkerLimit(KTX_TEL ? 2 : Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 1))).detectSupport(renderer);
    if (!(L.workerConfig.bptcSupported || L.workerConfig.astcSupported)) { L.dispose(); throw new Error('die Grafikkarte kann weder BC7 noch ASTC'); }
    // Den Umwandler (basis_transcoder.js und .wasm) sofort anfordern, nicht
    // erst mit dem ersten Bild: three holte ihn sonst hinter Hunderten von
    // Zwillingen, und über eine Leitung mit 16 Mbit/s kam er 20 s nach
    // seiner Anfrage an (gemessen 13.11.2026). Erst wenn er da ist, zählt
    // der Wächter unten; scheitert sein Abruf, ist der Weg sofort aus.
    L.init().then(() => { ktxWach.bereit = true; }, (e) => ktxTot(`der Umwandler lädt nicht (${e?.message ?? e})`));
    return L;
  }).catch((e) => {
    if (ktxWach.aus) return null;
    ktxStat.why = String(e?.message ?? e);
    console.info(`[hangar] Texturen bleiben WebP: ${ktxStat.why}`);
    return null;
  }));
  // Wächter des Umwandlers (13.11.2026). Der Umwandler läuft in Workern, und
  // ein Worker, der beim Start scheitert, antwortet nie: KTX2Loader wartet
  // dann ohne Ende, und mit ihm jede Datei der Halle. Genau so stand der
  // Hangar unter der Richtlinie der Seite beim Laden still, bevor die Kopie
  // des Umwandlers korrigiert war (scripts/lib/hangar-basis.mjs). Der
  // Wächter zählt Sekunden, in denen Bilder warten und keines fertig wird.
  // Nach KTX_STILL_S davon gilt der Umwandler als tot: Die wartenden Bilder
  // und alle späteren kommen aus dem WebP, die Konsole nennt es, und
  // check:hangar-shader reißt daran. Gezählt werden Takte der Uhr, nicht
  // die Zeit: Steht der Hauptfaden selbst (Shader, große Datei), zählt das
  // eine Sekunde, nicht die ganze Pause.
  // Er zählt erst, wenn der Umwandler selbst angekommen ist (bereit): Bis
  // dahin wartet ein Bild auf die Leitung, nicht auf einen toten Worker.
  // Die erste Fassung zählte von Anfang an und stellte den Weg über eine
  // Leitung mit 16 Mbit/s nach 15 s ab, obwohl nichts kaputt war; 451 Bilder
  // kamen aus dem WebP, und der Rest lief danach doch noch durch den
  // Umwandler (gemessen 13.11.2026 gegen den nginx des Repos). Seitdem gilt
  // das Aus für alles: Wer noch lädt, bricht ab (ab), wer noch umwandeln
  // will, wird abgewiesen, und kein zweiter Aufruf stellt noch einmal ab.
  const KTX_STILL_S = 15;
  const ktxWach = { offen: new Set(), fertig: 0, gesehen: 0, still: 0, timer: 0, bereit: false, aus: false, stumm: false, ab: new AbortController() };
  const ktxTot = (why, laut = true) => {
    if (ktxWach.aus) return;
    ktxWach.aus = true;
    if (laut) { ktxStat.why = why; console.info(`[hangar] Texturen bleiben WebP: ${why}`); } else ktxWach.stumm = true;
    clearInterval(ktxWach.timer); ktxWach.timer = 0;
    const alt = ktxLoader;
    ktxLoader = Promise.resolve(null);
    alt?.then(ktxFrei).catch(() => {});
    ktxWach.ab.abort();
    const offen = [...ktxWach.offen];
    ktxWach.offen.clear();
    for (const nein of offen) nein(new Error(why));
  };
  const ktxWandle = (L, buf) => new Promise((ja, nein) => {
    if (ktxWach.aus) { nein(new Error(ktxStat.why ?? 'abgestellt')); return; }
    // Eine Antwort nach dem Aus gilt nicht mehr; ihr Bild wird verworfen.
    const fertig = (f, v) => { if (!ktxWach.offen.delete(nein)) { if (f === ja) v?.dispose?.(); return; } ktxWach.fertig++; f(v); };
    ktxWach.offen.add(nein);
    ktxWach.timer ||= setInterval(() => {
      if (!ktxWach.offen.size) { clearInterval(ktxWach.timer); ktxWach.timer = 0; ktxWach.still = 0; return; }
      if (!ktxWach.bereit) return;
      if (ktxWach.fertig !== ktxWach.gesehen) { ktxWach.gesehen = ktxWach.fertig; ktxWach.still = 0; return; }
      if (++ktxWach.still >= KTX_STILL_S) ktxTot(`der Umwandler antwortet seit ${KTX_STILL_S} s nicht`);
    }, 1000);
    L.parse(buf, (t) => fertig(ja, t), (e) => fertig(nein, e));
  });
  const ktxTwin = !KTX_AN ? null : {
    id: (view) => crypto.subtle.digest('SHA-256', view).then(hex16),
    async load(id) {
      const L = await ktxStart();
      if (!L) return null;
      let stage = 'Datei';
      try {
        const r = await fetch(`${KTX_ORT}${id}.ktx2?v=${KTX_V}`, { credentials: 'same-origin', signal: ktxWach.ab.signal });
        if (!r.ok) throw new Error(`Antwort ${r.status}`);
        const buf = await r.arrayBuffer();
        // vor dem Umwandeln lesen: parse() gibt den Puffer an den Worker ab
        const kv = ktxKv(buf);
        if (!KTX_BAUTEN.includes(kv.HGbau)) throw new Error(`Rezept ${kv.HGbau ?? 'fehlt'} statt eines aus ${KTX_BAUTEN.join(', ')}`);
        stage = 'Umwandeln';
        const t = await ktxWandle(L, buf);
        if (!t?.isCompressedTexture || !t.mipmaps?.length) { t?.dispose?.(); throw new Error('kein komprimiertes Bild'); }
        // Der Loader liest den Farbraum aus der Datei (sRGB oder linear). Wie
        // beim WebP soll ihn allein der Platz im Material bestimmen, den der
        // GLTFLoader danach setzt: eine Karte, die als Farbe und als Daten
        // dient, läse sonst an beiden Plätzen als Farbe.
        t.colorSpace = THREE.NoColorSpace;
        // Deckel der Stufe (TEX_MAX, shrinkTextures): die größeren Stufen
        // gehen gar nicht erst zur Grafikkarte. Die kleine Fassung am
        // Telefon trägt sie schon nicht mehr (TEX_MAX ist dort KTX_KLEIN).
        if (TEX_MAX) while (t.mipmaps.length > 1 && Math.max(t.mipmaps[0].width, t.mipmaps[0].height) > TEX_MAX) t.mipmaps.shift();
        t.image.width = t.mipmaps[0].width; t.image.height = t.mipmaps[0].height;
        const mean = (kv.HGmittel ?? '').split(',').map(Number);
        ktxStat.n++;
        ktxStat.fmt.set(t.format, (ktxStat.fmt.get(t.format) ?? 0) + 1);
        for (const mm of t.mipmaps) ktxStat.bytes += mm.data.byteLength;
        ktxTell();
        return { t, webp: Number(kv.HGwebp) || 0, mean: mean.length === 3 && mean.every((v) => Number.isFinite(v) && v >= 0) ? mean : undefined };
      } catch (e) {
        if (ktxWach.stumm) return null;
        ktxStat.miss++;
        if (ktxStat.miss <= 5) console.warn(`[hangar] Zwilling ${id} nicht geladen (${stage}: ${ktxWach.aus ? ktxStat.why : e?.message ?? e}): das Bild kommt aus dem WebP`);
        ktxTell();
        return null;
      }
    },
  };
  // Loader und Umwandler vor der ersten Datei der Halle anfordern: Sie
  // stehen dann vorn in der Schlange der Leitung, nicht hinter den GLB
  // (über 16 Mbit/s kam KTX2Loader.js sonst 13 s nach seiner Anfrage an).
  if (KTX_AN) ktxStart();
  // Schärfere Schiffskarten (Paket Q4 der zweiten Leistungsrunde; Krisz
  // 29.11.2026 „Ja, alle Schiffe“): Jede Farb- und Leuchtkarte eines Schiffs
  // mit 1.024 px (bei den Schiffen aus der Viertelstufe auch 512 px) hat
  // eine Fassung mit 2.048 px aus der vollen Stufe des Spiels,
  // /hangar/ktx-gross/<kennung>.ktx2, gebaut wie die Farbzwillinge (Bau
  // und Regeln in scripts/lib/hangar-ktx.mjs, verify:hangar-ktx [10]); die
  // Kennungen stehen in der Liste opts.gross. Das Schiff steht zuerst mit
  // seinen Zwillingen, die scharfen Karten kommen danach (scharf unten).
  // Nur am PC (nicht am Telefon, nicht unter einem Deckel) in der hohen
  // Stufe mit Zwillingen: Sie kosten nach dem Plan rund 11 MB Download je
  // Schiff und etwa das Vierfache des Grafikspeichers ihrer Zwillinge, an der
  // Polaris rund 340 MB.
  const SCHARF_AN = !!ktxTwin && !SMALL && !opts.cap && typeof opts.gross === 'string';
  const KTX_GROSS_ORT = '/hangar/ktx-gross/';
  const scharfStat = { schiffe: 0, n: 0, bytes: 0, vorher: 0, miss: 0 };
  let scharfListe = null;
  const scharfIds = () => (scharfListe ??= lebt(fetch(opts.gross, { credentials: 'same-origin' }))
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Antwort ${r.status}`))))
    .then((l) => new Set(Array.isArray(l?.ids) ? l.ids.filter((x) => /^[0-9a-f]{16}$/.test(x)) : []))
    .catch((e) => { console.info(`[hangar] Schärfere Karten aus: die Liste lädt nicht (${e?.message ?? e})`); return new Set(); }));
  // Eine schärfere Karte holen und umwandeln wie ktxTwin.load; null, wenn
  // es nicht geht (dann bleibt der Zwilling, die Konsole nennt die ersten).
  async function scharfLaden(id) {
    const L = await ktxStart();
    if (!L) return null;
    let stage = 'Datei';
    try {
      const r = await lebt(fetch(`${KTX_GROSS_ORT}${id}.ktx2?v=${KTX_BAU}`, { credentials: 'same-origin', signal: ktxWach.ab.signal }));
      if (!r.ok) throw new Error(`Antwort ${r.status}`);
      const buf = await r.arrayBuffer();
      const kv = ktxKv(buf);
      if (!KTX_BAUTEN.includes(kv.HGbau) || kv.HGart !== 'c') throw new Error(`Rezept ${kv.HGbau ?? 'fehlt'}, Art ${kv.HGart ?? 'fehlt'} statt Farbe`);
      stage = 'Umwandeln';
      const t = await ktxWandle(L, buf);
      if (!t?.isCompressedTexture || !t.mipmaps?.length) { t?.dispose?.(); throw new Error('kein komprimiertes Bild'); }
      t.colorSpace = THREE.NoColorSpace;
      t.image.width = t.mipmaps[0].width; t.image.height = t.mipmaps[0].height;
      return t;
    } catch (e) {
      if (ktxWach.stumm) return null;
      scharfStat.miss++;
      if (scharfStat.miss <= 3) console.warn(`[hangar] Schärfere Karte ${id} nicht geladen (${stage}: ${ktxWach.aus ? ktxStat.why : e?.message ?? e}): es bleibt der Zwilling`);
      return null;
    }
  }
  // Bilder aus der Ablage zählen zum Ladebalken des Schiffs (shipTex)
  const images = embeddedImages(8, (parser) => shipTex.count(parser), SMALL ? TEX_MAX : 0, ktxTwin);
  images.buehne = { rast, tot: () => tot, signal: abbau.signal };
  const loader = new GLTFLoader().setDRACOLoader(draco).register(images(true));
  // Dateien der Halle (HALL_FILES) laden ohne Farbmittel: Ihre Materialien
  // gehen nie durch dressTextured(). Ein neuer Schlüssel misst, bis er hier steht.
  // Ihre Bilder aus der Ablage (die Hallen fester Größe) zählen zum Teil
  // Halle des Ladebalkens (hallTex), nicht zu dem des Schiffs.
  const hallLoader = new GLTFLoader().setDRACOLoader(draco).register(images(false, (parser) => hallTex.count(parser)));
  const HALL_FILES = new Set(['hall', 'furniture', 'lift', 'gate', 'rand', 'workshop', 'workshop-floor', 'dienst', 'werk', 'buehne', 'werkdecke', 'deko', 'crew']);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Höchstens 16 Texturen je Bildshader: so viele erlaubt Chrome unter
  // Windows (ANGLE über Direct3D 11). Ein Programm darüber linkt dort nicht,
  // sein Material bleibt unsichtbar und nur sein Schatten fällt (Wartungsplatz
  // und Hallendeko, Krisz 21.10.2026). Software-WebGL erlaubt 32 und zeigt
  // das nicht, deshalb zählt der Viewer selbst, je fertigem Programm einmal.
  const TEX_BUDGET = 16;
  const texSeen = new WeakSet();
  let texAt = 0, texMax = 0, texN = 0;
  const texBudget = () => {
    const gl = renderer.getContext(), progs = renderer.info.programs ?? [];
    const sampler = new Set([gl.SAMPLER_2D, gl.SAMPLER_CUBE, gl.SAMPLER_3D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_CUBE_SHADOW, gl.SAMPLER_2D_ARRAY_SHADOW, gl.INT_SAMPLER_2D, gl.INT_SAMPLER_3D, gl.INT_SAMPLER_CUBE, gl.INT_SAMPLER_2D_ARRAY, gl.UNSIGNED_INT_SAMPLER_2D, gl.UNSIGNED_INT_SAMPLER_3D, gl.UNSIGNED_INT_SAMPLER_CUBE, gl.UNSIGNED_INT_SAMPLER_2D_ARRAY].filter((t) => t !== undefined));
    let neu = false;
    for (const p of progs) {
      if (texSeen.has(p) || (p.isReady && !p.isReady())) continue;
      texSeen.add(p); neu = true; texN++;
      // Den Bildshader kennt three (fragmentShader). Ihn über den Typ der
      // angehängten Shader zu suchen, fragte je Programm zweimal beim
      // Grafikprozess nach und wartete auf die Antwort: mitten im Laden bis
      // 0,13 s je Frage (13.11.2026).
      const frag = p.fragmentShader ?? (gl.getAttachedShaders(p.program) ?? []).find((sh) => gl.getShaderParameter(sh, gl.SHADER_TYPE) === gl.FRAGMENT_SHADER);
      const src = frag ? gl.getShaderSource(frag) ?? '' : '';
      let n = 0;
      for (let i = 0, c = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS); i < c; i++) {
        const u = gl.getActiveUniform(p.program, i);
        if (u && sampler.has(u.type) && new RegExp(`\\b${u.name.replace(/\[\d+\]$/, '')}\\b`).test(src)) n += u.size;
      }
      if (n > TEX_BUDGET) console.error(`[hangar] Shader ${p.name} braucht ${n} Texturen, Grenze ${TEX_BUDGET}: unter Windows unsichtbar`);
      texMax = Math.max(texMax, n);
    }
    if (neu) console.info(`[hangar] Texturen je Bildshader: ${texN} Programme, höchstens ${texMax} (Grenze ${TEX_BUDGET})`);
  };

  // ─── Laden ohne Einfrieren ──────────────────────────────────────────────
  // Die Seite fror beim Laden ein (Krisz, 2026-10-07). Gemessen: Fast alle
  // Zeit steckte im Übersetzen der Shader, und zwar doppelt — erst für das
  // direkte Bild, dann beim Zuschalten der Nachbearbeitung noch einmal für
  // das Zwischenbild ohne Tonwertabbildung. Dazu jede Kartenkombination ein
  // eigener Shader (97 Programme), alle Texturen in einem einzigen Bild
  // hochgeladen. Jetzt: Kartensätze vereinheitlicht, übersetzt wird einmal,
  // im Hintergrund (KHR_parallel_shader_compile) und für den Weg, auf dem
  // gezeichnet wird; Texturen gehen in Häppchen hoch; gezeigt wird erst danach.

  // Fortschritt über alles, was vor dem ersten Bild da sein muss: Schiff und
  // Halle (bis 90 %), der Rest ist Übersetzen und Hochladen.
  const prog = new Map();          // Schlüssel -> [geladen, gesamt]
  let progressFn = null;
  // Zweites Argument (Ladebild der Seite, Hangar-Politur 22.11.2026): wie weit
  // Halle und Schiff je für sich sind, 0..1, oder null, solange gerade nichts
  // davon lädt (noch nicht begonnen oder schon fertig). Der Innenraum zählt
  // nicht, er kommt erst beim Einsteigen.
  function report() {
    if (!progressFn) return;
    let a = 0, b = 0;
    const teil = { halle: [0, 0], schiff: [0, 0] };
    for (const [k, [l, t]] of prog) {
      a += l; b += t;
      if (k === 'interior') continue;
      const g = teil[k === 'ship' || k === 'ship-tex' ? 'schiff' : 'halle'];
      g[0] += l; g[1] += t;
    }
    const anteil = ([l, t]) => (t ? Math.min(1, l / t) : null);
    progressFn(b ? Math.min(90, Math.round((a / b) * 90)) : 0, { halle: anteil(teil.halle), schiff: anteil(teil.schiff) });
  }
  // Bilder des Werkslacks aus der gemeinsamen Ablage: ihre Summe kennt die
  // Seite (opts.texBytes je Datei, Pfad ohne ?v=), der Balken zählt sie von
  // Anfang an mit. start() vor dem Laden, count() je GLB mit Ablage-Bildern.
  const shipTex = {
    my: null,
    start(url, my) {
      const total = opts.texBytes?.[url.split('?')[0]];
      this.my = Number.isFinite(total) && total > 0 ? my : null;
      if (this.my !== null) prog.set('ship-tex', [0, total]);
    },
    count(parser) {
      if (this.my === null || !(parser.json.images ?? []).some(pooledImage)) return null;
      const my = this.my;
      let got = 0;
      return (n) => {
        got += n;
        if (my !== token) return;
        const t = prog.get('ship-tex');
        if (t) { prog.set('ship-tex', [Math.min(got, t[1]), t[1]]); report(); }
      };
    },
  };
  // Bilder der Halle aus der Ablage (seit 27.11.2026 die Hallen fester
  // Größe, HALL_ABLAGE in scripts/lib/glb-texpool.mjs): wie shipTex, die
  // Summe nennt die Seite in opts.texBytes, gezählt wird unter 'hall-tex'
  // (Teil Halle). Von den Dateien der Halle trägt nur das Modell selbst
  // Bilder der Ablage. start() vor dem Laden der Halle.
  const hallTex = {
    on: false,
    start(url) {
      const total = opts.texBytes?.[url.split('?')[0]];
      this.on = Number.isFinite(total) && total > 0;
      if (this.on) prog.set('hall-tex', [0, total]);
    },
    count(parser) {
      if (!this.on || !(parser.json.images ?? []).some(pooledImage)) return null;
      let got = 0;
      return (n) => {
        got += n;
        const t = prog.get('hall-tex');
        if (t) { prog.set('hall-tex', [Math.min(got, t[1]), t[1]]); report(); }
      };
    },
  };
  // my: Marke des show(), das lädt. Ein überholtes show() lädt zu Ende,
  // meldet aber keinen Fortschritt mehr: der Balken gehört dem gewählten Schiff.
  const fetchGltf = (url, key = 'ship', guess = 8e6, my = null) => (tot ? nieMehr() : new Promise((resolve, reject) => {
    (HALL_FILES.has(key) ? hallLoader : loader).load(url, (g) => { if (!tot) resolve(g); }, (e) => {
      if (tot || (my !== null && my !== token)) return;
      prog.set(key, [e.loaded, e.total || Math.max(guess, e.loaded)]);
      report();
    }, (e) => { if (!tot) reject(e); });
  }));

  // Gleiche Merkmale, gleiches Programm: three.js übersetzt für jede
  // Kombination von Karten ein eigenes Shaderprogramm. Fehlende Karten
  // bekommen deshalb ein neutrales Pixel, das am Bild nichts ändert (weiß;
  // flache Normale mit Stärke 0; Leuchten bleibt schwarz, weil die
  // Leuchtfarbe schwarz bleibt). Übrig bleiben nur die Arten (deckend,
  // ausgestanzt, durchsichtig) und die Seiten.
  const PIXEL = new Map();
  const pixel = (rgb, srgb = false) => {
    const k = rgb.join() + (srgb ? 's' : '');
    if (!PIXEL.has(k)) {
      const t = new THREE.DataTexture(new Uint8Array([...rgb, 255]), 1, 1);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.userData.neutral = true;
      t.needsUpdate = true;
      PIXEL.set(k, t);
    }
    return PIXEL.get(k);
  };
  function unifyMaps(m) {
    if (m.type !== 'MeshStandardMaterial') return;
    const white = pixel([255, 255, 255]), whiteS = pixel([255, 255, 255], true);
    if (!m.map) m.map = whiteS;
    if (!m.normalMap) { m.normalMap = pixel([128, 128, 255]); m.normalScale.set(0, 0); }
    if (!m.roughnessMap) m.roughnessMap = white;
    if (!m.metalnessMap) m.metalnessMap = white;
    if (!m.emissiveMap) m.emissiveMap = whiteS;
    if (!m.aoMap) m.aoMap = white;
    m.needsUpdate = true;
  }
  const isNeutral = (t) => !!t?.userData?.neutral;
  // Doppelseitig Durchsichtiges zeichnet three.js in zwei Zügen (Rück-, dann
  // Vorderseite) und ermittelt vor jedem Zug das Shaderprogramm neu. Decals
  // und Relief liegen flach auf dem Rumpf: ein Zug genügt. Nur diese, nach
  // Namen (die doppelseitig durchsichtigen Materialien der zehn texturierten
  // Schiffe und der Halle, 18.10.2026): Glas ist dort einseitig, aber eine
  // gewölbte Hülle (Leuchtschalen der Triebwerke, künftiges Glas) braucht
  // beide Züge.
  const ONE_PASS = /decal|pom|emblem|graphic|livery|stitch|trim|nernies/i;
  const onePass = (m) => { if (m.transparent && m.side === THREE.DoubleSide && ONE_PASS.test(m.name)) m.forceSinglePass = true; };

  // Vor dem ersten Bild: Shader im Hintergrund übersetzen und Texturen in
  // Häppchen von höchstens ~6 ms hochladen, dazwischen kommt der Browser zum
  // Zug. Übersetzt wird mit dem Zwischenbild der Nachbearbeitung als Ziel,
  // sobald es sie gibt: Ziel mit/ohne Tonwertabbildung sind zwei Programme.
  const TEX_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap'];
  let composerReady = Promise.resolve();
  // Spiellampen stehen (true) oder kommen nicht (false); vorher wird nichts übersetzt
  let lampsReady = Promise.resolve(false);
  // Spiegelungssonde aus dem Spiel ({ tex, name }) oder null
  let probeReady = Promise.resolve(null);
  // Übersetzen, ohne die Seite anzuhalten. Mit KHR_parallel_shader_compile
  // (Chrome/Edge unter Windows) läuft es in Hintergrundfäden, und
  // compileAsync wartet ohne zu blockieren. Ohne die Erweiterung blockiert
  // jedes Programm bei seinem ersten Gebrauch: dann eins nach dem anderen,
  // jedes in einer eigenen Aufgabe, statt alle am Stück im ersten Bild.
  const PARALLEL = renderer.extensions.has('KHR_parallel_shader_compile');
  const linked = new WeakSet();
  // Warten, bis die Programme dieser Materialien übersetzt sind: wie
  // compileAsync von three.js (0.185, alle 10 ms isReady fragen), nur mit
  // Ende. Nach dem Abbau (forceContextLoss) meldet dort kein Programm mehr
  // fertig, three fragte für immer weiter und griffe dabei in abgebaute
  // Materialien. Dieser Takt hört mit dem Abbau auf; sein Versprechen löst
  // dann nie auf, wie alles an den Engstellen.
  const fertigUebersetzt = (mats) => new Promise((fertig) => {
    const takt = () => {
      if (tot) return;
      for (const m of mats) { const pr = renderer.properties.get(m).currentProgram; if (!pr || pr.isReady()) mats.delete(m); }
      if (mats.size) setTimeout(takt, 10); else fertig();
    };
    takt();
  });
  // target: Zielbild beim späteren Zeichnen (null = Leinwand); world: die
  // Szene, deren Lichter mitzählen (Vollbildpässe zeichnen ohne Lichter).
  const COMPILE_JE = 4;
  async function compileFor(root, target, world = scene) {
    if (tot) await nieMehr();
    const prev = renderer.getRenderTarget();
    if (PARALLEL) {
      // In Häppchen (Hangar-Politur 23.11.2026, Stelle 4): renderer.compile
      // über das ganze Modell legte am PC beim Hallenwechsel zur Carrack bis
      // 475 ms Programme-Anlegen in eine Aufgabe. Jetzt je COMPILE_JE Teile
      // ein Aufruf, nach je 8 ms eine Pause. Teile und Welt reichen
      // Stellvertreter: Die Lichter sind einmal gesammelt (sonst ginge jeder
      // Aufruf durch die ganze Szene), Dunst und Kugel sind die der Welt.
      // Die Lichter von root zählen nur, wenn root nicht in world hängt.
      // Vorher zählte compile sie für die Halle (hallRoot trägt die Lampen)
      // doppelt, und die vorab übersetzten Programme passten nicht zu denen,
      // die das Bild dann brauchte.
      const nodes = [], mats = new Set(), lichter = [];
      root.traverse((n) => { if (n.isMesh || n.isPoints || n.isLine || n.isSprite) nodes.push(n); });
      let drin = false;
      for (let o = root; o && !drin; o = o.parent) drin = o === world;
      world.traverseVisible((o) => { if (o.isLight) lichter.push(o); });
      if (!drin) root.traverseVisible((o) => { if (o.isLight) lichter.push(o); });
      const welt = { isScene: true, fog: world.fog, environment: world.environment, environmentRotation: world.environmentRotation,
        traverseVisible: (f) => lichter.forEach(f) };
      let t = performance.now();
      for (let i = 0; i < nodes.length; i += COMPILE_JE) {
        const part = nodes.slice(i, i + COMPILE_JE);
        const teil = { traverse: (f) => part.forEach(f), traverseVisible: () => {} };
        renderer.setRenderTarget(target);
        try { for (const m of renderer.compile(teil, camera, welt)) mats.add(m); } finally { renderer.setRenderTarget(prev); }
        if (performance.now() - t > 8) { await rast(); t = performance.now(); }
      }
      await fertigUebersetzt(mats);
      return;
    }
    const items = [], seen = new Set();
    root.traverse((n) => {
      if (n.isMesh) for (const m of [].concat(n.material)) if (!seen.has(m)) { seen.add(m); items.push([n, m]); }
    });
    for (const [n, m] of items) {
      const plain = !(n.isInstancedMesh || n.isSkinnedMesh || n.isBatchedMesh);
      renderer.setRenderTarget(target);
      try { renderer.compile(plain ? new THREE.Mesh(n.geometry, m) : n, camera, world); } finally { renderer.setRenderTarget(prev); }
      let fresh = false;
      for (const pr of renderer.properties.get(m).programs?.values() ?? []) {
        if (linked.has(pr)) continue;
        linked.add(pr);
        pr.getUniforms();
        fresh = true;
      }
      if (fresh) await rast();
    }
  }
  // Laden läuft (prepare, show): Nachregeln (adapt) misst dann nicht, und
  // eine Sekunde danach auch nicht, weil Übersetzen und Hochladen nachhallen
  let busy = 0, quietAt = 0, busyAt = 0;
  const busyStart = () => { if (!busy) busyAt = performance.now(); busy++; };
  const busyEnd = () => { busy = Math.max(0, busy - 1); quietAt = performance.now() + 1000; };
  async function prepare(root) {
    if (tot) await nieMehr();
    busyStart();
    try {
      await composerReady;
      if (tot) await nieMehr();
      const tex = new Set();
      root.traverse((n) => {
        if (n.isMesh) for (const m of [].concat(n.material)) {
          for (const k of TEX_SLOTS) if (m[k]) tex.add(m[k]);
          for (const t of m.userData.hgTex ?? []) tex.add(t);   // Karten nur im Shader (Wear-Schicht)
        }
      });
      if (TEX_MAX) await shrinkTextures(tex);
      if (tot) await nieMehr();
      const compiled = compileFor(root, composer ? composer.readBuffer : null);
      let t0 = performance.now();
      for (const t of tex) {
        renderer.initTexture(t);
        if (performance.now() - t0 > 6) { await rast(); t0 = performance.now(); }
      }
      freeImages(tex);
      await compiled;
    } finally { busyEnd(); }
  }
  // Bilder, die bei der Grafikkarte liegen, aus dem Arbeitsspeicher nehmen
  // (Anlass, Zahlen und Regel bei texUsers oben). An die Stelle des Bildes
  // tritt ein Platzhalter von 1 × 1. Fragt jemand dessen Größe ab, soll er
  // hochgeladen werden: dann fehlt ein Bild. Das meldet die Konsole als
  // Fehler (einmal je Quelle), und die Fläche zeigt eine Farbe statt ihrer
  // Karte; die Bühne läuft weiter. Ob eine Texture hochgeladen ist, sagt
  // three.js selbst (renderer.properties). Geht der Zeichenkontext
  // verloren, lädt die Seite neu (onLost in hangar-overview.js); von da an
  // wird nichts mehr freigegeben und nichts gemeldet (texQuiet).
  const texGone = new WeakSet();   // Quellen, deren Bild freigegeben ist
  const KTX_LEER = new Uint8Array(0);
  const texStat = { n: 0, bytes: 0, held: 0, asked: 0, told: 0, timer: 0 };
  let texQuiet = false;
  const texUp = (t) => { const p = renderer.properties.get(t); return p.__webglTexture !== undefined && p.__version === t.version; };
  function goneImage(label) {
    const im = new ImageData(new Uint8ClampedArray([128, 128, 255, 255]), 1, 1);
    let asked = false;
    const ask = () => {
      if (!asked && !texQuiet) {
        asked = true; texStat.asked++;
        console.error(`[hangar] Bild nach der Freigabe noch einmal verlangt (${label}): die Fläche zeigt eine Farbe statt ihrer Karte`);
      }
      return 1;
    };
    try { for (const k of ['width', 'height']) Object.defineProperty(im, k, { get: ask }); } catch { /* dann ohne Meldung */ }
    return im;
  }
  function freeImages(tex) {
    if (texQuiet || renderer.getContext().isContextLost()) return;
    const srcs = new Map();
    for (const t of tex) if (t.source && !srcs.has(t.source)) srcs.set(t.source, t);
    for (const [src, t0] of srcs) {
      const im = src.data, users = texUsers.get(src), comp = t0.isCompressedTexture === true;
      if (!users || texGone.has(src) || !(comp || isBitmap(im))) continue;
      const keys = new Set(), open = [], live = [];
      for (const r of users) { const u = r.deref(); if (u) { live.push(u); if (texUp(u)) keys.add(texKey(u)); else open.push(u); } }
      if (!keys.size || open.some((u) => !keys.has(texKey(u)))) { texStat.held++; continue; }
      texStat.n++;
      if (comp) {
        // Komprimierte Textur: ihre Bytes liegen je Mip-Stufe an der Textur,
        // und die Kopien einer Quelle teilen sich die Stufen. An die Stelle
        // der Bytes tritt ein leeres Feld, das meldet, wenn es doch noch
        // jemand hochladen will (wie goneImage).
        const label = t0.name || 'ohne Namen';
        let asked = false;
        const ask = () => {
          if (!asked && !texQuiet) {
            asked = true; texStat.asked++;
            console.error(`[hangar] Bild nach der Freigabe noch einmal verlangt (${label}): die Fläche zeigt eine Farbe statt ihrer Karte`);
          }
          return KTX_LEER;
        };
        const seen = new Set();
        for (const u of live) for (const mm of u.mipmaps ?? []) {
          if (seen.has(mm)) continue;
          seen.add(mm);
          texStat.bytes += mm.data?.byteLength ?? 0;
          try { Object.defineProperty(mm, 'data', { get: ask, configurable: true }); } catch { mm.data = KTX_LEER; }
        }
      } else {
        texStat.bytes += im.width * im.height * 4;
        im.close();
        src.data = goneImage(t0.name || 'ohne Namen');
      }
      texGone.add(src);
    }
    if (texStat.n > texStat.told && !texStat.timer) texStat.timer = setTimeout(() => {
      texStat.timer = 0; texStat.told = texStat.n;
      console.info(`[hangar] Bilder nach dem Hochladen freigegeben: ${texStat.n} mit ${Math.round(texStat.bytes / 1048576)} MB, zurückgehalten ${texStat.held} Mal (eine Fassung mit anderen Sampler-Werten ist noch nicht hochgeladen)`);
    }, 2000);
  }
  // Niedrige Stufe: Texturen höchstens TEX_MAX px an der längeren Kante,
  // verkleinert vor dem Hochladen (ein Viertel des Grafikspeichers je
  // halbierter Kante, kürzeres Hochladen). Dasselbe Bild aus dem Spiel, nur
  // kleiner; je Bildquelle einmal, auch wenn mehrere Texturen sie teilen.
  // Am Telefon gilt ein Deckel in jeder Stufe (Krisz, 12.11.2026: „Auf dem
  // Handy lädt es die ganze Zeit neu“). Gemessen an dem Tag mit der Gladius
  // im Telefonformat: ohne Deckel 905 MB Texturen (625 Stück, dazu 139 MB
  // Netze), und ein iPhone bekam als „starker Chip“ genau das. So viel
  // Grafikspeicher gibt ein Telefon einer Seite nicht: der Browser nimmt ihr
  // den Zeichenkontext oder beendet sie, und sie lädt neu. Mit 512 px sind es
  // 512 MB, mit 256 px (niedrige Stufe) 182 MB; die Bühne ist am Telefon
  // keine 600 px breit.
  const shrunk = new WeakMap();
  async function shrinkTextures(tex) {
    const jobs = [];
    for (const t of tex) {
      const src = t.source;
      if (!src || texGone.has(src)) continue;   // schon hochgeladen und freigegeben
      const im = src.data, w = im?.width || 0, h = im?.height || 0;
      // Leinwände bleiben: ein Bild an ihrer Stelle nähme spätere Zeichnungen nicht mehr an
      if (!im || Math.max(w, h) <= TEX_MAX || t.isDataTexture || t.isCompressedTexture || t.isCanvasTexture) continue;
      if (!shrunk.has(src)) {
        shrunk.set(src, (async () => {
          const out = await fitImage(im, TEX_MAX);
          if (!out) return;
          src.data = out;
          if (isBitmap(im)) im.close();
        })());
      }
      jobs.push(shrunk.get(src).then(() => { t.needsUpdate = true; }));
    }
    await Promise.all(jobs);
  }

  // Geometrie der Halle im Arbeitsspeicher: three.js behält jeden Attribut-
  // und Indexpuffer nach dem Hochladen (gemessen 13.11.2026, Gladius, hohe
  // Stufe: 240 MB in 796 Geometrien, 183 MB davon in einfachen Netzen;
  // freigegeben werden 159 MB).
  // Gebraucht wird die Kopie nur, wenn jemand die Ecken noch einmal liest,
  // und die Halle liest nach dem Bau niemand mehr: growApply schiebt über
  // Uniformen, Sicht- und Schattenprüfung nehmen Kugel und Kasten, und die
  // rechnet freeGeometry() vorher. Es gibt jeden Puffer in dem Moment frei,
  // in dem three.js ihn hochgeladen hat (onUpload), also auch bei Netzen,
  // die erst später sichtbar werden. Nicht für BatchedMesh (die Kugel je
  // Teil entsteht dort erst beim ersten Zeichnen aus den Puffern), nicht
  // für Netze mit Knochen, Instanzen oder Morphzielen, und nicht für das
  // Schiff: Tafeln, Tauschteile und Messungen lesen es. Puffer in keep
  // bleiben auch: die Ecken der Möbel rechnet scaleFurniture() neu, wenn
  // die Halle mit einem größeren Schiff wächst. Wer einen
  // freigegebenen Puffer doch liest, bekommt einen leeren und einen Fehler
  // in der Konsole (einmal je Puffer); check:hangar-shader zählt ihn als
  // FEHLER. Nach einem verlorenen Zeichenkontext baut niemand aus den
  // Puffern neu auf, die Seite lädt neu (onLost in hangar-overview.js).
  const geoStat = { n: 0, bytes: 0, asked: 0, told: 0, timer: 0 };
  const geoArmed = new WeakSet(), geoBufs = new WeakSet();
  function goneArray(at, label) {
    const leer = new at.array.constructor(0);
    let asked = false;
    Object.defineProperty(at, 'array', {
      configurable: true,
      enumerable: true,
      get() {
        if (!asked && !texQuiet) {
          asked = true; geoStat.asked++;
          console.error(`[hangar] Geometrie nach der Freigabe noch einmal verlangt (${label}): der Leser bekommt einen leeren Puffer`);
        }
        return leer;
      },
      set(v) { Object.defineProperty(at, 'array', { value: v, writable: true, configurable: true, enumerable: true }); },
    });
  }
  function freeGeometry(root, keep = null) {
    root.traverse((n) => {
      if (!n.isMesh || n.isBatchedMesh || n.isSkinnedMesh || n.isInstancedMesh) return;
      const g = n.geometry;
      if (!g || !g.attributes.position || Object.keys(g.morphAttributes).length) return;
      if (!g.boundingBox) g.computeBoundingBox();
      if (!g.boundingSphere) g.computeBoundingSphere();
      const label = n.name || 'ohne Namen';
      for (const a of [...Object.values(g.attributes), g.index]) {
        const at = a?.isInterleavedBufferAttribute ? a.data : a;
        if (!at?.array?.buffer || geoArmed.has(at) || keep?.has(at)) continue;
        geoArmed.add(at);
        at.onUpload(function () {
          if (texQuiet) return;
          const buf = this.array.buffer;
          if (!geoBufs.has(buf)) { geoBufs.add(buf); geoStat.bytes += buf.byteLength; }
          geoStat.n++;
          goneArray(this, label);
          if (!geoStat.timer) geoStat.timer = setTimeout(() => {
            geoStat.timer = 0; geoStat.told = geoStat.n;
            console.info(`[hangar] Geometrie nach dem Hochladen freigegeben: ${geoStat.n} Puffer mit ${Math.round(geoStat.bytes / 1048576)} MB`);
          }, 2000);
        });
      }
    });
  }
  // Lampen der Halle aus dem Spiel (Licht-Entities des socpak, vom Build als
  // <halle>.lights.json neben das GLB gelegt; Richtungen dort schon nach glTF
  // gedreht, Flächenlichter an ihrer Fläche ausgerichtet). Fehlt die Datei,
  // bleibt es beim Bühnenlicht.
  // Jede Lampe kostet im Fragment-Shader jedes Hallenpixels. Deshalb werden
  // benachbarte Flächenlichter zu einer Gruppe zusammengelegt, und es brennen
  // nur die, die im Blickfeld (Boden um die Plattform, Schiff, Wände) am
  // meisten beitragen.
  // Gegen das Einfrieren beim Laden (Krisz, 2026-10-07): Die Lampen kommen
  // parallel zur Halle und stehen, bevor irgendetwas übersetzt wird. Jede
  // Lampe ist Teil jedes Shaderprogramms; kämen sie danach, würde alles neu
  // übersetzt. Dafür ersetzen sie das Bühnenlicht ganz, statt dazuzukommen.
  const GAME_LAMPS = true, HALL_PROBE = true;
  // Festes Budget: Die beiden Hauptstrahler unter der Decke tragen am
  // Boden um das Schiff 98 % des Lichts (Bewertung wie lampScore, mit den
  // Wänden 94 %), die nächsten vier sind Spots an der Rückwand; alle sechs
  // zusammen 97 %. Mehr Lampen kosten jedes Bild, ohne dass man es sieht.
  // Unter hoch weniger: Was nicht brennt, geht ins Lichtgitter (hallGitter).
  const MAX_LIGHTS = Q0 === 'niedrig' ? 2 : SMALL ? 3 : Q0 === 'mittel' ? 4 : 6;
  // So viele Spots über der Plattform werfen den Schatten des Schiffs (und
  // der Halle, renderHallShadows: dieselben Strahler, in derselben Folge)
  const SHADOW_LAMPS = SMALL || Q0 === 'niedrig' ? 1 : 2;
  // Kantenlänge der Schattenkarten (Schiff und Halle)
  const SHADOW_SIZE = SMALL || Q0 === 'niedrig' ? 1024 : 2048;
  // HALL_LIGHT_SCALE, DEG, AREA_HALF, AREA_OFFSET und aimed stehen oben beim
  // Lichtgitter (hallGitter), das dieselben Regeln rechnet.
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  function clusterAreaLights(list, reach = 5) {
    const cl = [];
    for (const l of [...list].sort((a, b) => b.intensity - a.intensity)) {
      const c = cl.find((q) => Math.hypot(q.pos[0] - l.pos[0], q.pos[1] - l.pos[1], q.pos[2] - l.pos[2]) < reach
        && (q.seed && l.dir ? dot3(q.seed, l.dir) > 0.7 : !q.seed && !l.dir));
      const w = l.intensity, col = l.color || [1, 1, 1];
      if (!c) {
        cl.push({ type: 'area', pos: [...l.pos], seed: l.dir, dsum: l.dir ? l.dir.map((v) => v * w) : null, color: [...col], intensity: w, m: [l] });
        continue;
      }
      const sum = c.intensity + w;
      for (let i = 0; i < 3; i++) {
        c.pos[i] = (c.pos[i] * c.intensity + l.pos[i] * w) / sum;
        c.color[i] = (c.color[i] * c.intensity + col[i] * w) / sum;
        if (c.dsum) c.dsum[i] += l.dir[i] * w;
      }
      c.intensity = sum;
      c.m.push(l);
    }
    for (const c of cl) {
      c.dir = c.dsum ? (() => { const n = Math.hypot(...c.dsum) || 1; return c.dsum.map((v) => v / n); })() : null;
      c.radius = Math.max(...c.m.map((l) => (l.radius || 0) + Math.hypot(l.pos[0] - c.pos[0], l.pos[1] - c.pos[1], l.pos[2] - c.pos[2])));
    }
    return cl;
  }

  // Beitrag einer Lampe an Messpunkten (Modellraum), wie three.js ihn rechnet
  function lampScore(l, pts) {
    const R = l.radius || 30;
    const cosO = Math.cos(l.type === 'spot' ? Math.min(89, (l.angle || 60) / 2) * DEG : AREA_HALF);
    let s = 0;
    for (const [x, y, z, w] of pts) {
      const dx = x - l.pos[0], dy = y - l.pos[1], dz = z - l.pos[2], d = Math.hypot(dx, dy, dz);
      if (d >= R) continue;
      let cone = 1;
      if (aimed(l)) {
        const c = (l.dir[0] * dx + l.dir[1] * dy + l.dir[2] * dz) / (d || 1);
        if (c <= cosO) continue;
        cone = l.type === 'spot' ? Math.min(1, (c - cosO) / 0.15) : c;
      }
      s += w * l.intensity * cone * (1 - (d / R) ** 4) ** 2 / Math.max(1, d * d);
    }
    return s;
  }

  // Lichtgitter der Halle (hallGitter, oben): zwei 3D-Texturen für den
  // Hallenshader, hgVolume liest sie.
  const hallVol = {
    a: { value: null }, b: { value: null }, on: { value: 0 },
    min: { value: new THREE.Vector3() }, at: null, inv: { value: 1 / VOL_STEP }, res: { value: new THREE.Vector3(1, 1, 1) },
  };
  const volTex = (arr, [nx, ny, nz]) => {
    const t = new THREE.Data3DTexture(arr, nx, ny, nz);
    t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.unpackAlignment = 1; t.needsUpdate = true;
    return t;
  };

  // Halle samt Lampen: hallRoot steht ab dem Start in der Szene (die Leinwand
  // ist bis zum ersten Bild verborgen) und trägt erst die Lampen, dann das
  // Modell, beide im Modellraum der Halle verschoben (Bodenmitte = Ursprung).
  const hallRoot = new THREE.Group();
  let hallLamps = null, shadowLamps = [], hallFailed = false;
  // Lampen aus <halle>.lights.json setzen; true, sobald sie stehen (dann ohne
  // Bühnenlicht), false ohne Datei oder bei einem Fehler.
  async function loadHallLights(h) {
    if (!GAME_LAMPS || !h?.lights) return false;
    let d = null;
    try { const r = await lebt(fetch(h.lights)); d = r.ok ? await lebt(r.json()) : null; } catch { return false; }
    // Vor v 2 standen die Richtungen noch im Z-oben-Raum des Spiels. Ist die
    // Halle schon gescheitert, steht die gebaute mit ihrem Bühnenlicht.
    if ((d?.v || 1) < 2 || hallFailed) return false;
    // welche Einträge gelten, sagt hallLampeGilt (oben, auch für das Tor)
    const all = (d.lights || []).filter(hallLampeGilt);
    // Lampen im Boden von Feld und Streifen wandern mit (HALL_SHIFT)
    for (const l of all) l.pos = hallShiftPoint(h, l.pos);
    if (!all.length) return false;
    const { center: c, halfW, halfL, height } = h.room, f = Number.isFinite(h.floor) ? h.floor : c[1], o = hallSpot(h);
    // Stärke je Halle und Lichtgruppe (hallLampenStaerke), vor Rangfolge, Gruppen und Gitter;
    // die Hauptstrahler dazu mit dem Faktor ihrer Seite und ihrer Farbe (hallStrahler)
    const licht = hallLampenStaerke(h.id, '');
    let haupt = 0;
    for (const l of all) {
      l.roh = l.intensity;
      const s = hallStrahler(h.id, l, o[0]);
      l.intensity *= hallLampenStaerke(h.id, l.name) * (s?.staerke ?? 1);
      if (s) { l.color = s.farbe; l.haupt = true; haupt++; }
    }
    const cand = [...all.filter((l) => l.type !== 'area'), ...clusterAreaLights(all.filter((l) => l.type === 'area'))];
    // Messpunkte: Boden und Schiff um die Plattform (doppelt), dazu die Wände
    const pts = [];
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) pts.push([o[0] + i * halfW * 0.22, f + 0.2, o[2] + j * halfL * 0.18, 2]);
    for (const y of [1.5, 4]) pts.push([o[0], f + y, o[2], 4]);
    for (const y of [3, height * 0.3, height * 0.6]) for (const t of [-0.6, 0, 0.6]) {
      pts.push([c[0] - halfW + 1, f + y, c[2] + t * halfL, 1], [c[0] + halfW - 1, f + y, c[2] + t * halfL, 1]);
      pts.push([c[0] + t * halfW, f + y, c[2] - halfL + 1, 1], [c[0] + t * halfW, f + y, c[2] + halfL - 1, 1]);
    }
    for (const l of cand) l.score = lampScore(l, pts);
    // Hauptstrahler zuerst: Schwächer gestellt (HALL_FEST.strahler.seiten)
    // fielen sie sonst hinter kleine Lampen dicht am Boden zurück, die
    // viele Messpunkte aus der Nähe treffen, und stünden nur noch im
    // Gitter, das dem Schiff kein Licht gibt (gesehen 18.11.2026: zwei
    // Punktlichter am Rand der Landefläche als echte Lampen, je ein
    // gleißender Fleck am Boden).
    cand.sort((a, b) => (b.haupt ? 1 : 0) - (a.haupt ? 1 : 0) || b.score - a.score);
    const lamps = new THREE.Group();
    lamps.position.set(-o[0], -f, -o[2]);
    for (const l of cand.slice(0, MAX_LIGHTS)) {
      const col = new THREE.Color().setRGB(...(l.color || [1, 1, 1]));
      const I = l.intensity * HALL_LIGHT_SCALE, dist = l.radius || 0;
      let light;
      if (aimed(l)) {
        const spot = l.type === 'spot';
        light = new THREE.SpotLight(col, I, dist, spot ? Math.min(89, (l.angle || 60) / 2) * DEG : AREA_HALF, spot ? 0.5 : 1, 2);
        const p = spot ? l.pos : l.pos.map((v, i) => v + l.dir[i] * AREA_OFFSET);
        light.position.set(...p);
        light.target.position.set(p[0] + l.dir[0], p[1] + l.dir[1], p[2] + l.dir[2]);
        lamps.add(light.target);
      } else {
        light = new THREE.PointLight(col, I, dist, 2);
        light.position.set(...l.pos);
      }
      light.userData.base = { I, dist };
      light.userData.src = l;
      lamps.add(light);
    }
    // Den Schatten unter dem Schiff werfen die Spots, die die Plattform am
    // stärksten treffen, nicht mehr das Bühnenlicht: Er fällt wie im Spiel
    // von der Decke. Einer allein reicht nicht, die übrigen Lampen und das
    // Streulicht der hellen Halle hellen ihn sonst fast ganz auf.
    const pad = [[o[0], f + 0.2, o[2], 1]];
    shadowLamps = lamps.children
      .filter((q) => q.isSpotLight && q.userData.src.type === 'spot')
      .map((q) => [q, lampScore(q.userData.src, pad)]).filter(([, sc]) => sc > 0)
      .sort((a, b) => b[1] - a[1]).slice(0, SHADOW_LAMPS).map(([q]) => q);
    for (const L of shadowLamps) {
      L.castShadow = true;
      L.shadow.mapSize.setScalar(SHADOW_SIZE);
      L.shadow.bias = -0.0004;
      L.shadow.normalBias = 0.04;
    }
    hallRoot.add(lamps);
    if (!hallRoot.parent) scene.add(hallRoot);
    hallLamps = lamps;
    // Die übrigen als Lichtgitter, ohne die echten und ihre Gruppen. Ihr
    // Licht mal HALL_FEST.gitter (hallGitterLampen), die Hauptstrahler
    // ausgenommen.
    const lit = new Set(cand.slice(0, MAX_LIGHTS).flatMap((l) => l.m || [l]));
    const t0 = performance.now();
    const vol = await hallGitter(hallGitterLampen(h.id, all.filter((l) => !lit.has(l))), h, f, slicer(12, rast));
    // in Häppchen gerechnet: scheiterte die Halle derweil, bleibt die gebaute samt Bühnenlicht
    if (hallFailed) return false;
    hallVol.a.value = volTex(vol.a, vol.res); hallVol.b.value = volTex(vol.b, vol.res);
    // Ecke im Modellraum merken: Die Halle verschiebt Lampen und Gitter beim
    // Einhängen um ihre eigene Lage (ohne floor im Manifest gelotet)
    hallVol.at = vol.min;
    hallVol.min.value.fromArray(vol.min).add(lamps.position);
    hallVol.res.value.set(...vol.res);
    hallVol.on.value = 1;
    // an den Uniformen zurückgelesen, die der Hallenshader liest (nicht an vol): die dunkelste Stelle dessen, was geladen ist
    const dunkel = hallVol.on.value === 1 ? gitterDunkel(hallVol.a.value?.image?.data, hallVol.b.value?.image?.data) : null;
    console.info(`[hangar] Lichtgitter ${vol.res.join('x')} aus ${vol.used} Spiellampen${hallGrund(h.id, 0) ? `, Grundlicht ${hallGrund(h.id, 0).seite}` : ''}, ${dunkel === null ? 'nicht geladen' : `geladen (dunkelste Stelle ${+dunkel.toFixed(3)})`}, ${Math.round(performance.now() - t0)} ms`);
    // Das Bühnenlicht geht ganz: Auf null gedreht stünde es weiter in jedem
    // Shader und kostete jedes Pixel.
    scene.remove(key, rim, fill, doorLight);
    scaleLamps();
    hallStage();
    const n = lamps.children.filter((q) => q.isLight).length;
    // zurückgelesen an der Stärke, mit der Rangfolge und Gitter gerechnet haben (nicht am Faktor): Lampen, die
    // schwächer gehoben sind als die Halle
    const gedaempft = all.filter((l) => !l.haupt && l.intensity < l.roh * licht).length;
    console.info(`[hangar] ${n} Lampen aus ${all.length} Spiellampen (${cand.length} nach Gruppierung) gesetzt${gedaempft ? `, ${gedaempft} gedämpft` : ''}${haupt ? `, ${haupt} Hauptstrahler` : ''}`);
    return true;
  }

  // Ohne Halle keine Hallenlampen: Das Bühnenlicht der gebauten Halle kehrt zurück.
  function dropHallLamps() {
    if (!hallLamps) return;
    hallLamps.removeFromParent();
    hallLamps = null; shadowLamps = [];
    scene.add(key, rim, fill, doorLight);
  }

  // Lampen wachsen mit der Halle: Reichweite mal k, Stärke mal k², damit die
  // Beleuchtungsstärke (I/d²) bei jedem Maßstab gleich bleibt (lampK).
  function scaleLamps() {
    if (!hallLamps) return;
    const k = lampK();
    for (const q of hallLamps.children) if (q.isLight) { q.intensity = q.userData.base.I * k * k; q.distance = q.userData.base.dist * k; }
    // Schattenkegel nur so weit, dass er das Schiff deckt: Der volle Kegel
    // des Spiels (bis 150°) gäbe einen groben, verwaschenen Schatten.
    hallRoot.updateMatrixWorld(true);
    for (const L of shadowLamps) {
      const p = L.getWorldPosition(new THREE.Vector3());
      const axis = L.target.getWorldPosition(new THREE.Vector3()).sub(p).normalize();
      const toPad = p.clone().negate(), d = toPad.length();
      const off = Math.acos(THREE.MathUtils.clamp(axis.dot(toPad.normalize()), -1, 1));
      L.shadow.focus = THREE.MathUtils.clamp((off + Math.atan((span * 0.6 + 2) / d)) / L.angle, 0.05, 1);
      L.shadow.camera.near = Math.max(0.5, d * 0.5);
      L.shadow.camera.updateProjectionMatrix();
    }
    renderHallShadows();
  }

  // Tiefenkarten der stillstehenden Halle aus den Schattenstrahlern (hallStat).
  // Ohne Schiff, Crew, Glas und alles Durchscheinende der Szene (auch das
  // Glas der Möbeldatei: Die Scheiben hoch an den Seitenwänden warfen sonst
  // Keile auf die Wand). Die ersten 2 m vor der Lampe fehlen, sonst läge
  // alles im Schatten ihrer eigenen Leuchte. Der Kegel reicht nur so weit,
  // wie der Strahler den Boden der Halle trifft (am Rand des Spielkegels von
  // 150° wäre die Karte zu grob). Die Decke (oberhalb von 70 % der
  // Hallenhöhe) wirft keinen Schatten: Ihr Rand schattete das obere Drittel
  // der Seitenwände in harten Keilen ab, die ohne das Streulicht der weißen
  // Halle viel zu dunkel blieben.
  const HALL_STAT_SIZE = SHADOW_SIZE, HALL_STAT_NEAR = 2, HALL_STAT_TOP = 0.7;
  const statRT = [], statCam = new THREE.PerspectiveCamera(90, 1, 1, 100);
  const statClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  // Versatz nach Neigung: Flächen, die das Licht streifend trifft (die großen
  // oberen Wandpaneele, Planen der Kisten), schatteten sich sonst selbst in
  // feinen Bogenmustern ab.
  const statMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, clippingPlanes: [statClip],
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
  const statBias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const statTarget = (size) => {
    const rt = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat });
    rt.depthTexture = new THREE.DepthTexture(size, size);
    rt.depthTexture.compareFunction = THREE.LessEqualCompare;
    rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.LinearFilter;
    return rt;
  };
  // Die Deko rückt je Zone als Ganzes (layDeko): im zweiten Zug ohne
  // Streckung, nur sie (Ebene STAT_DEKO), in dieselben Karten
  // nur: im Gleiten (growStep, propStep) je Aufruf nur einer der beiden
  // Strahler, reihum (statZug). Beide zusammen standen am PC bis 120 ms je
  // Aufruf, alle 250 ms (Hangar-Politur 23.11.2026, Stelle 4); am Ende des
  // Gleitens kommen beide genau.
  let statK = '', statZug = 0;
  const STAT_DEKO = 7;
  function renderHallShadows(nur = -1) {
    const k = hallRoot.scale.x, key = `${k}|${grow.d.x}|${grow.d.y}|${grow.d.z}`;
    if (!realHall?.model || !hallLamps || (nur < 0 && statK === key)) return;
    if (nur < 0) statK = key;
    else statK = '';
    const t0 = performance.now();
    const lamps = hallLamps.children.filter((q) => shadowLamps.includes(q)).slice(0, 2);
    // Die Decke fehlt in Ruhe ab 70 % der Höhe; was darüber liegt, steigt mit ihr (HALL_GROW)
    statClip.constant = (realHall.room.center[1] - realHall.floorY + HALL_STAT_TOP * realHall.room.height) * k;
    const { center: c, halfW, halfL } = realHall.grow ? grownRoom() : realHall.room, f = realHall.floorY, o = realHall.spot;
    const corners = [];
    for (const x of [-halfW, halfW]) for (const z of [-halfL, halfL]) corners.push(new THREE.Vector3((c[0] - o[0] + x) * k, (c[1] - f) * k, (c[2] - o[2] + z) * k));
    const hide = [current?.group, leaving?.group, life.root].filter((o) => o && o.visible);
    const clear = (m) => m.transparent || m.transmission > 0 || /glass/i.test(m.name) || m.userData.workDecal;
    scene.traverse((o) => {
      if (o.visible && ((o.isMesh && [].concat(o.material).some(clear)) || o.isPoints || o.isLine || o.isSprite)) hide.push(o);
    });
    // Ohne das Schiffsfeld: Unter der offenen Luke, wenn es abgefahren ist,
    // leuchten die Strahler darüber hinein. In Ruhelage fehlt ihm nur der
    // Schatten seiner eigenen 2 cm hohen Leisten.
    if (realHall.lift?.visible) hide.push(realHall.lift);
    // das Gerät am Schiff steht je Schiff anders: keine festen Schatten
    if (realHall.dienst?.group.visible) hide.push(realHall.dienst.group);
    if (realHall.shaft?.pit.visible) hide.push(realHall.shaft.pit);
    if (realHall.shaft?.edge?.visible) hide.push(realHall.shaft.edge);
    // Auch das Tor nicht: Wächst die Halle (großes Schiff), kommen die Karten
    // beim Tausch unter geschlossenem Tor neu. Es lag dann als Deckel in
    // ihnen, das Feld fuhr in dessen Schatten herauf und wurde erst beim
    // Einrasten hell (Gladius -> Carrack, ein Bild).
    if (realHall.shaft?.gate?.group.visible) hide.push(realHall.shaft.gate.group);
    // die Werkhalle liegt hinter der Wand, ihre Torblätter fahren
    if (realHall.werk?.group.visible) hide.push(realHall.werk.group);
    const deko = realHall.grow && realHall.deko?.group.visible && !hide.includes(realHall.deko.group) ? realHall.deko.group : null;
    if (deko) {
      hide.push(deko);
      deko.traverse((n) => { if (n.isMesh) n.layers.enable(STAT_DEKO); });
    }
    for (const o of hide) o.visible = false;
    const bg = scene.background, shadowUpd = renderer.shadowMap.needsUpdate, clip = renderer.localClippingEnabled, ac = renderer.autoClear;
    scene.background = null; scene.overrideMaterial = statMat;
    renderer.shadowMap.needsUpdate = false; renderer.localClippingEnabled = true;
    const p = new THREE.Vector3(), t = new THREE.Vector3(), d = new THREE.Vector3(), K = new THREE.Matrix4().makeScale(k, k, k);
    lamps.forEach((L, i) => {
      if (nur >= 0 && i !== nur % lamps.length) return;
      L.getWorldPosition(p); L.target.getWorldPosition(t);
      d.subVectors(t, p).normalize();
      let half = 0;
      for (const q of corners) half = Math.max(half, d.angleTo(q.clone().sub(p)));
      half = Math.min(half + 2 * DEG, L.angle, 75 * DEG);
      statCam.fov = 2 * half / DEG; statCam.near = HALL_STAT_NEAR * k; statCam.far = Math.max(L.distance || 0, 150 * k);
      statCam.position.copy(p);
      statCam.up.set(0, 1, 0);
      if (Math.abs(d.y) > 0.99) statCam.up.set(0, 0, -1);
      statCam.lookAt(t);
      statCam.updateProjectionMatrix(); statCam.updateMatrixWorld();
      const rt = statRT[i] ??= statTarget(HALL_STAT_SIZE);
      renderer.setRenderTarget(rt);
      renderer.clear();
      statGrowOn.value = 1;
      renderer.render(scene, statCam);
      if (deko) {
        deko.visible = true; statGrowOn.value = 0; renderer.autoClear = false;
        statCam.layers.set(STAT_DEKO);
        renderer.render(scene, statCam);
        statCam.layers.set(0); renderer.autoClear = ac; statGrowOn.value = 1; deko.visible = false;
      }
      hallStat.map[i].value = rt.depthTexture;
      hallStat.mat[i].value.copy(statBias).multiply(statCam.projectionMatrix).multiply(statCam.matrixWorldInverse).multiply(K);
    });
    renderer.setRenderTarget(null);
    scene.background = bg; scene.overrideMaterial = null;
    renderer.shadowMap.needsUpdate = shadowUpd; renderer.localClippingEnabled = clip;
    for (const o of hide) o.visible = true;
    hallStat.n.value = lamps.length;
    if (nur < 0) console.info(`[hangar] Hallenschatten aus ${lamps.length} Strahlern (${HALL_STAT_SIZE}², ${Math.round(performance.now() - t0)} ms)`);
  }

  // Licht in der echten Halle. Mit Spiellampen gibt es kein Bühnenlicht
  // mehr (loadHallLights nimmt es aus der Szene): Raum- und Schattenlicht
  // kommen von den Lampen, das Streulicht aus der Umgebungskugel, die
  // Halbkugel hellt nur noch neutral auf. Ohne Lampen bleibt das
  // Bühnenlicht; das warme Gegenlicht dann nur als Kante, sonst legt es eine
  // orange Pfütze vor den Bug.
  const HALL_KEY = 8, HALL_HEMI = 0.35, HALL_HEMI_WITH_ENV = 0.12;
  function hallStage() {
    if (!realHall) return;
    const env = !!realHall.envOn;
    if (hallLamps) {
      hemi.color.set(0xffffff); hemi.groundColor.set(0x9a9a9a);
      hemi.intensity = env ? realHall.fest?.fuell ?? HALL_HEMI_WITH_ENV : HALL_HEMI * 0.5;
      return;
    }
    hemi.intensity = env ? HALL_HEMI_WITH_ENV : HALL_HEMI;
    key.intensity = HALL_KEY;
    key.castShadow = true;
    rim.intensity = 3;
    fill.intensity = 0.2;
    doorLight.intensity = 0.3;
  }

  // Spiegelungen und Umgebungslicht aus der echten Halle: eine Umgebungskugel
  // über der Plattform aus der leeren Halle gerendert, wie die
  // Reflexionssonden im Spiel. Ersetzt die Ersatzhalle als Umgebung.
  // Einmal genügt: Halle und Lampen wachsen mit demselben Faktor (Stärke mal
  // k², siehe scaleLamps), die Kugel von 2,5 m · k aus bleibt dieselbe.
  // Beim Aufnehmen bleiben Nebel und Umgebung eingeschaltet (der Nebel weit
  // weg, als Umgebung die feste Ersatzkugel gleicher Größe), sonst bräuchte
  // die Aufnahme für jedes Hallenmaterial ein eigenes Shaderprogramm, das
  // mitten im Laden übersetzt wird; die Hallenmaterialien spiegeln dabei
  // kaum (0,05), es schaukelt sich nichts auf.
  // Die Kugel trägt damit nur das direkte Licht der sechs Lampen; dass die
  // weiße Halle es mehrfach zurückwirft und im Spiel 350 weitere Lampen
  // brennen, gleicht die volle Stärke aus (am Render: 0,8 ließ Wände und
  // Decke grau, darüber verflacht das Bild wieder).
  const HALL_ENV = 1;      // envMapIntensity der Hallenmaterialien mit Sonde
  let hallEnv = null;
  // Die Umgebung hängt an jedem Hallenmaterial selbst, nicht nur an der
  // Szene: three nimmt für Materialien ohne eigene envMap die Stärke aus
  // scene.environmentIntensity und übergeht envMapIntensity (r185,
  // WebGLRenderer.setProgram). Dieselbe Kugel wie scene.environment, also
  // dasselbe Shaderprogramm.
  const setHallEnv = (tex) => { for (const m of realHall.mats) if (m.isMeshStandardMaterial) m.envMap = tex; };
  // Die Halle für die Aufnahme in Ruhelage, gibt das Zurückstellen zurück:
  // Schiffsfeld oben und sichtbar, Wartungsplatz da, Tor, Schacht und
  // Schachtlicht aus. Beim Schiffswechsel wächst die Halle unter
  // geschlossenem Tor, und growSettled() nimmt die Kugel dort neu auf: Feld
  // und Wartungsplatz sind dann ausgeblendet (sealed im Bildtakt), unter der
  // Kugel liegt das Tor. Sie kam so 25 bis 33 % dunkler heraus als nach
  // frischem Laden desselben Schiffs (Carrack 0,137 statt 0,204) und blieb
  // es bis zum nächsten Wechsel der Hallengröße (13.11.2026).
  function hallRest() {
    const lf = realHall.lift, dn = realHall.dienst?.group, sh = realHall.shaft;
    if (!lf) return () => {};
    const vis = [[lf, true], [dn, true], [sh?.gate?.group, false], [sh?.pit, false], [sh?.fx, false], [sh?.edge, false]]
      .filter(([o]) => o).map(([o, v]) => { const was = o.visible; o.visible = v; return [o, was]; });
    const ly = lf.position.y, dy = dn?.position.y, uy = hallLiftY.value, glow = sh?.glow?.emissiveIntensity;
    const pk = hallPit.k.value.clone(), bm = hallShaft.beam.value.clone();
    lf.position.y = 0;
    if (dn) dn.position.y = realHall.floorY;
    hallLiftY.value = 0;
    hallPit.k.value.set(0, 0, 0);
    hallShaft.beam.value.x = 0; hallShaft.beam.value.y = 0;
    if (sh?.glow) sh.glow.emissiveIntensity = 0;
    return () => {
      for (const [o, was] of vis) o.visible = was;
      lf.position.y = ly;
      if (dn) dn.position.y = dy;
      hallLiftY.value = uy;
      hallPit.k.value.copy(pk); hallShaft.beam.value.copy(bm);
      if (sh?.glow) sh.glow.emissiveIntensity = glow;
    };
  }
  // Die Shader der Halle mit Kugel vorab übersetzen, ohne die Seite
  // anzuhalten (compileFor): dieselben Programme braucht die Aufnahme und
  // danach jedes Bild (die Kugel der Aufnahme hat dieselbe Größe wie envRT).
  // Danach steht alles wieder wie vorher; die Aufnahme setzt die Kugel selbst.
  async function envVorab() {
    // dazu der Filter, der aus der Würfelkarte die Kugel macht (fromCubemap)
    pmremFor(renderer).compileCubemapShader();
    if (!realHall || !HALL_PROBE || hallEnv) return;
    const env = scene.environment, vor = new Map();
    for (const m of realHall.mats) if (m.isMeshStandardMaterial) vor.set(m, m.envMap);
    scene.environment = envRT.texture;
    setHallEnv(envRT.texture);
    try { await compileFor(hallRoot, composer ? composer.readBuffer : null); } finally {
      scene.environment = env;
      for (const [m, e] of vor) m.envMap = e;
    }
  }
  // Eine Seite der Kugel (captureHallEnv), in dem Zustand, den die Aufnahme
  // immer hatte: ohne Schiff, Crew und Dunst, ohne Spiegelbild, mit der
  // Ersatzkugel ganz schwach, die Halle in Ruhelage (hallRest), ohne die
  // Hologramme der Stationen. Danach steht alles wieder wie vorher.
  // Jede Seite zeichnet dazu die Schatten neu, ohne Schiff und Crew, wie
  // die Aufnahme sie sieht: Zwischen zwei Seiten kann ein Bild sie mit dem
  // Schiff neu gezeichnet haben (es fährt ein oder steigt). Danach zeichnet
  // das nächste Bild sie wieder mit Schiff (shadowSig), sonst fehlte sein
  // Schatten bis zur nächsten Bewegung. Ohne Schiff wirft dort fast nichts
  // Schatten (die Halle hat ihre eigenen Karten, renderHallShadows).
  function envSeite(cam, i) {
    const hide = [current?.group, leaving?.group, life.root].filter((o) => o && o.visible);
    for (const o of hide) o.visible = false;
    const fog = scene.fog, { near, far } = fog;
    fog.near = 1e7; fog.far = 2e7;
    // die Kugel ohne Spiegelbild des Schiffs (es ist ausgeblendet, das Bild noch vom letzten Mal)
    const reflOn = hallRefl.on.value;
    hallRefl.on.value = 0;
    const gain = new Map(), envs = new Map(), env = scene.environment;
    for (const m of realHall.mats) {
      gain.set(m, m.envMapIntensity); m.envMapIntensity = Math.min(m.envMapIntensity, 0.05);
      if (m.isMeshStandardMaterial) envs.set(m, m.envMap);
    }
    scene.environment = envRT.texture;
    setHallEnv(envRT.texture);
    renderer.shadowMap.needsUpdate = true;
    // Ohne die Hologramme der Stationen (wie renderMirror): Tafeln und
    // Lichtlinien gehören nicht in das Licht, das die Halle zurückwirft.
    // Bis zum 18.11.2026 lag mit ihnen ein schwarzes Rechteck über dem
    // ganzen Bild und damit über jeder Seite der Kugel: Standen sie beim
    // Aufnehmen schon (das Schiff war vor der Halle fertig, langsames
    // Laden), kam die Kugel halb so hell heraus (Mittel 0,094 statt 0,19,
    // Wände im Bild ein Viertel dunkler, 13.11.2026). Das Rechteck gibt es
    // nicht mehr; die Halle steht mit und ohne Hologramme gleich hell.
    // Dazu in Ruhelage (hallRest): Beim Schiffswechsel steht die Halle
    // unter geschlossenem Tor ohne Feld und Wartungsplatz da.
    const unrest = hallRest();
    stLayer?.mirror(true);
    const prev = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), lvl = renderer.getActiveMipmapLevel();
    const xr = renderer.xr.enabled, ac = renderer.autoClear;
    try {
      renderer.xr.enabled = false; renderer.autoClear = true;
      renderer.setRenderTarget(envCubeRT, i);
      renderer.render(scene, cam);
    } finally {
      renderer.setRenderTarget(prev, face, lvl);
      renderer.xr.enabled = xr; renderer.autoClear = ac;
      stLayer?.mirror(false);
      unrest();
      scene.environment = env;
      for (const [m, e] of envs) m.envMap = e;
      for (const [m, g] of gain) m.envMapIntensity = g;
      hallRefl.on.value = reflOn;
      fog.near = near; fog.far = far;
      for (const o of hide) o.visible = true;
      shadowSig = '';
    }
  }
  // Die Kugel entsteht Seite für Seite (Hangar-Politur 23.11.2026, Stelle 4):
  // fromScene zeichnete alle sechs Seiten der ganzen Halle in einem Zug, am
  // PC 209 bis 396 ms ohne Bild (Hallenwechsel, Fahrt in die Werkhalle;
  // CPU-Profil). Jetzt eine Seite je Bild in eine Würfelkarte (envSeite),
  // dazwischen steht die Szene wie sonst; fromCubemap filtert daraus die
  // Kugel in derselben Größe (256), also mit denselben Programmen. Eine
  // neuere Aufnahme oder eine andere Halle löst die laufende ab (envJob).
  let envJob = 0, envCubeRT = null;
  async function captureHallEnv(force = false) {
    if (!realHall || !HALL_PROBE) return;
    if (hallEnv && !force) return;
    const job = ++envJob, h = realHall;
    const k = hallRoot.scale.x;
    const R = realHall.grow ? grownRoom() : realHall.room;
    envCubeRT ??= new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
    const cube = new THREE.CubeCamera(0.1, Math.max(R.halfL, R.height) * k * 4, envCubeRT);
    cube.position.set(0, 2.5 * k, 0);
    cube.coordinateSystem = renderer.coordinateSystem;
    cube.updateCoordinateSystem();
    cube.updateMatrixWorld(true);
    for (let i = 0; i < 6; i++) {
      if (i) {
        await rast();
        if (job !== envJob || realHall !== h) return;
      }
      envSeite(cube.children[i], i);
    }
    const rt = pmremFor(renderer).fromCubemap(envCubeRT.texture);
    // Die Karten sind jetzt die ohne Schiff: im nächsten Bild neu
    shadowSig = '';
    hallEnv?.dispose();
    hallEnv = rt;
    scene.environment = rt.texture;
    setHallEnv(rt.texture);
    const { center: c, halfW, halfL, height } = realHall.grow ? grownRoom() : realHall.room, f = realHall.floorY, o = realHall.spot;
    hallBox.min.value.set(c[0] - o[0] - halfW, c[1] - f, c[2] - o[2] - halfL);
    hallBox.max.value.set(c[0] - o[0] + halfW, c[1] + height - f, c[2] - o[2] + halfL);
    hallBox.pos.value.set(0, 2.5, 0);
    hallBox.on.value = 1;
    if (!realHall.envOn) {
      realHall.envOn = true;
      for (const m of realHall.mats) m.envMapIntensity = HALL_ENV * (m.userData.envGain ?? 1);
      hallStage();
    }
  }

  // Spiegelungssonde aus dem Spiel (<halle>.probes.json und Equirect-HDR,
  // PC-Lauf „Hallensonden“): im Spiel mit allen Lampen der Halle aufgenommen,
  // nicht nur mit den sechs, die hier brennen. Genommen wird die Sonde, deren
  // Box die Plattform enthält (sonst die nächste); sie ersetzt die selbst
  // aufgenommene Kugel. Fehlt sie, bleibt es bei der Aufnahme.
  // PROBE_GAIN: Helligkeit der Sonde gegen die Lampen, die mit
  // HALL_LIGHT_SCALE laufen; am Render abzugleichen, sobald es sie gibt.
  const PROBE_GAIN = 1;
  async function loadHallProbe(h) {
    if (!HALL_PROBE || !h?.probes) return null;
    try {
      const r = await lebt(fetch(h.probes));
      if (!r.ok) return null;
      const list = ((await lebt(r.json())).probes || []).filter((p) => p.spec && Array.isArray(p.pos));
      if (!list.length) return null;
      const c = h.room.center, f = Number.isFinite(h.floor) ? h.floor : c[1], o = hallSpot(h);
      const pad = [o[0], f + 2.5, o[2]];
      const d2 = (p) => p.pos.reduce((q, v, i) => q + (v - pad[i]) ** 2, 0);
      const holds = (p) => Array.isArray(p.box) && p.pos.every((v, i) => Math.abs(pad[i] - v) <= p.box[i]);
      const pick = [...list].sort((a, b) => (holds(b) - holds(a)) || ((b.priority ?? 0) - (a.priority ?? 0)) || (d2(a) - d2(b)))[0];
      const u = new URL(h.probes, location.href);
      const { HDRLoader } = await lebt(import('three/addons/loaders/HDRLoader.js'));
      const tex = await lebt(new HDRLoader().loadAsync(u.pathname.replace(/\.json$/, '/') + pick.spec + u.search));
      tex.mapping = THREE.EquirectangularReflectionMapping;
      return { tex, name: pick.name };
    } catch (e) {
      console.warn('[hangar] Sonde nicht geladen', e);
      return null;
    }
  }
  // Über eine Hilfsszene mit der Sonde als Hintergrund, nicht über
  // fromEquirectangular: Dort hinge die Größe der Kugel an der Bildbreite,
  // eine andere als 256 übersetzte jedes Material neu.
  function useHallProbe({ tex, name }) {
    const sky = new THREE.Scene();
    sky.background = tex;
    sky.backgroundIntensity = PROBE_GAIN;
    const rt = pmremFor(renderer).fromScene(sky, 0, 0.1, 10, { size: 256 });
    tex.dispose();
    hallEnv?.dispose();
    hallEnv = rt;
    scene.environment = rt.texture;
    setHallEnv(rt.texture);
    hallBox.on.value = 0;
    realHall.envOn = true;
    realHall.probe = name;
    for (const m of realHall.mats) m.envMapIntensity = HALL_ENV * (m.userData.envGain ?? 1);
    hallStage();
    console.info(`[hangar] Spiegelungssonde ${name} aus dem Spiel`);
  }

  // Rauheit nur nach unten begrenzen: spiegelglatte Stellen bündeln das
  // Hauptlicht sonst zu einem gleißenden Fleck vor dem Schiff (die Lampen
  // sind Punkte, im Spiel haben sie eine Fläche). Für das Licht der Lampen
  // gilt die Grenze überall. Die Spiegelung der Halle darf auf dem Boden so
  // glatt werden, wie das Spiel ihn angibt: Bodenplatten, gepunktete Platten
  // und Holzstege sind dort glatter Lack (Glätte 225 bis 249 von 255, also
  // Rauheit 0,02 bis 0,12; PC-Befund 2026-10-12 in
  // .planning/notes/hallen-relief.md). Ein Relief haben sie im Spiel nicht,
  // ihre Tiefe kommt aus der Spiegelung. Die Spiegelgrenze von 0,1 hält die
  // kleinen Deckenleuchten als weiche Lichtflecken statt als Funkeln. Für
  // alle Hallenmaterialien derselbe Shader und derselbe Schlüssel, damit
  // sie sich ihre Shaderprogramme teilen (ohne echte Karte greift die Grenze
  // nie: deren Rauheit liegt ohnehin darüber).
  const HALL_ROUGH_MIN = 0.34, HALL_GLOSS_MIN = 0.1;
  const HALL_GLOSS = /mtl_(metal_white_03|metal_dotty_01_016|wood_largeplank_020)$/i;
  // Spiegelungen heller als das: Leuchten in der Umgebungskugel. Gekappt,
  // sonst glüht jede einzelne auf glattem Boden als Stern auf.
  const HALL_ENV_MAX = 2;
  //
  // Dazu ohne sichtbare Wiederholung: Die Schmutzkarte der großen Flächen
  // kachelt im Spiel alle 4 m, zweimal je 8-m-Wandpaneel, und jedes Paneel
  // zeigte dieselben Flecken an denselben Stellen. Hier wird dieselbe
  // Karte je Stelle der Halle anders versetzt abgetastet (Quilez, „texture
  // repetition“, Variante 3): zwei Abtastungen, gewählt und überblendet nach
  // einem weichen Rauschen über die Lage im Modell. Kein neues Bild, nur
  // andere Versätze. Schalter je Material (hgNoTile), damit alle Materialien
  // bei einem Programm bleiben.
  const HALL_NO_TILE = /plastic_white01|metal_white_0[23]|wall_(white|blue)_tint|wall_whitepaint|metal_dotty/i;
  // Rauschzelle in Modellmetern; über eine Zelle wechselt der Versatz einige
  // Male, also mehrmals je 8-m-Paneel (am Render: mit 16 m standen auf
  // Nachbarpaneelen oft noch dieselben Flecken).
  const HALL_NO_TILE_CELL = 8;
  const HALL_NO_TILE_GLSL = `uniform float hgNoTile;
varying vec3 vHgP;
// Lage vor der Streckung (HALL_GROW): Rauschen und Lichtgitter bleiben an der Fläche
varying vec3 vHgS;
float hgHash( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float hgNoise( vec3 x ) {
	vec3 i = floor( x ), f = fract( x );
	f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( mix( hgHash( i ), hgHash( i + vec3( 1.0, 0.0, 0.0 ) ), f.x ), mix( hgHash( i + vec3( 0.0, 1.0, 0.0 ) ), hgHash( i + vec3( 1.0, 1.0, 0.0 ) ), f.x ), f.y ),
		mix( mix( hgHash( i + vec3( 0.0, 0.0, 1.0 ) ), hgHash( i + vec3( 1.0, 0.0, 1.0 ) ), f.x ), mix( hgHash( i + vec3( 0.0, 1.0, 1.0 ) ), hgHash( i + vec3( 1.0, 1.0, 1.0 ) ), f.x ), f.y ), f.z );
}
varying vec3 vHgN;
vec4 hgNoTileSample( sampler2D s, vec2 uv ) {
	float l = hgNoise( vHgN / ${HALL_NO_TILE_CELL.toFixed(1)} ) * 8.0;
	float ia = floor( l ), f = fract( l );
	vec2 oa = sin( vec2( 3.0, 7.0 ) * ia ), ob = sin( vec2( 3.0, 7.0 ) * ( ia + 1.0 ) );
	vec2 dx = dFdx( uv ), dy = dFdy( uv );
	vec4 a = textureGrad( s, uv + oa, dx, dy ), b = textureGrad( s, uv + ob, dx, dy );
	return mix( a, b, smoothstep( 0.2, 0.8, f - 0.1 * dot( a.rgb - b.rgb, vec3( 1.0 ) ) ) );
}
uniform highp sampler3D hgVolA, hgVolB;
uniform vec3 hgVolMin, hgVolRes;
uniform float hgVolInv, hgVolOn;
// Lichtgitter (hallGitter): eine halbe Zelle vor der Fläche gelesen,
// je Achse die Seite, in die die Normale zeigt, gewichtet mit n².
vec3 hgVolume( vec3 p, vec3 n ) {
	vec3 uvw = ( ( p + n * ( 0.5 / hgVolInv ) - hgVolMin ) * hgVolInv + 0.5 ) / hgVolRes;
	vec4 a = texture( hgVolA, uvw ), b = texture( hgVolB, uvw );
	vec3 q = n * n;
	float l = q.x * ( n.x > 0.0 ? a.x : a.y ) + q.y * ( n.y > 0.0 ? a.z : a.w ) + q.z * ( n.z > 0.0 ? b.x : b.y );
	return l * vec3( b.z, ( 1.0 - 0.2126 * b.z - 0.0722 * b.w ) / 0.7152, b.w );
}`;
  // Lage im Hallenmodell: Welt durch k. Die Knoten der Halle haben je eigene
  // Achsen, gleiche Teile in zwei Knoten bekämen im Knotenraum dasselbe
  // Rauschen. Ein Wert für alle Hallenmaterialien, scaleWorld setzt ihn.
  const hallNoTileInvK = { value: 1 };
  // Streckung der Halle (HALL_GROW, hallGrowPrep) im Raum der Halle
  // (Modellmeter ab Feldmitte, Boden y 0): je Achse die Mitte der Seiten lo
  // und hi, ihre Anteile, und d = Zuwachs (xyz) und 1 / Schritt (w). Was
  // nicht mitwächst (Tor, Wartungsplatz, Deko, Schiff), liest hgGrowOn 0.
  const hallGrow = {
    lo: { value: new THREE.Vector3(-1e9, -1e9, -1e9) }, hi: { value: new THREE.Vector3(1e9, 1e9, 1e9) },
    flo: { value: new THREE.Vector3() }, fhi: { value: new THREE.Vector3() },
    d: { value: new THREE.Vector4(0, 0, 0, 0.25) },
  };
  // Schachttor (hgGateOf): über der Öffnung gedehnt (x, z: Faktor), in der
  // Nische verschoben; z, w die halben Maße der Öffnung in Ruhe
  const hallGate = { value: new THREE.Vector4(1, 1, 1, 1) };
  const growUniforms = (sh, on) => {
    sh.uniforms.hgGLo = hallGrow.lo; sh.uniforms.hgGHi = hallGrow.hi;
    sh.uniforms.hgGFLo = hallGrow.flo; sh.uniforms.hgGFHi = hallGrow.fhi;
    sh.uniforms.hgGrow = hallGrow.d; sh.uniforms.hgGrowOn = on; sh.uniforms.hgGate = hallGate;
  };
  // hgRig (hallGrowPrep): w 0 starr mit xyz = 2 · Anteil, w 2 über einer
  // Ebene; ohne das Attribut liest der Shader w = 1 (Vorgabe von WebGL),
  // dann gilt die Lage der Ecke
  const HALL_GROW_VERT = `uniform vec3 hgGLo, hgGHi, hgGFLo, hgGFHi;
uniform vec4 hgGrow, hgGate;
uniform float hgGrowOn;
attribute vec4 hgRig;
attribute vec3 hgU, hgV;
vec3 hgFrac( vec3 p ) { return mix( mix( vec3( 0.0 ), hgGFHi, step( hgGHi, p ) ), hgGFLo, step( p, hgGLo ) ); }
vec3 hgGrowOf( vec3 s ) { return hgGrowOn * ( hgRig.w < 0.5 ? hgRig.xyz * 0.5 : hgFrac( s ) ) * hgGrow.xyz; }
// Die Flügel fahren durch die Fuge: gedehnt, soweit sie über der Öffnung liegen, sonst verschoben
vec3 hgGateOf( vec3 s ) { return hgGrowOn * vec3( clamp( s.x, - hgGate.z, hgGate.z ) * ( hgGate.x - 1.0 ), 0.0, clamp( s.z, - hgGate.w, hgGate.w ) * ( hgGate.y - 1.0 ) ); }`;
  // Verschiebung hgD (Welt) vor der Kamera, auch für Schatten und Umgebung
  const HG_PROJECT = THREE.ShaderChunk.project_vertex.replace('mvPosition = modelViewMatrix * mvPosition;', 'mvPosition = viewMatrix * ( modelMatrix * mvPosition + vec4( hgD, 0.0 ) );');
  const HG_WORLDPOS = THREE.ShaderChunk.worldpos_vertex.replace('worldPosition = modelMatrix * worldPosition;', 'worldPosition = modelMatrix * worldPosition;\n\tworldPosition.xyz += hgD;');
  if (HG_PROJECT === THREE.ShaderChunk.project_vertex || HG_WORLDPOS === THREE.ShaderChunk.worldpos_vertex) console.warn('[hangar] Streckung der Halle: Shaderteile von three.js geändert, die Halle wächst nicht mit');
  const HG_UV = [['MAP', 'vMapUv', 'mapTransform'], ['NORMALMAP', 'vNormalMapUv', 'normalMapTransform'], ['ROUGHNESSMAP', 'vRoughnessMapUv', 'roughnessMapTransform'],
    ['METALNESSMAP', 'vMetalnessMapUv', 'metalnessMapTransform'], ['EMISSIVEMAP', 'vEmissiveMapUv', 'emissiveMapTransform'], ['AOMAP', 'vAoMapUv', 'aoMapTransform'], ['ALPHAMAP', 'vAlphaMapUv', 'alphaMapTransform']];
  const hgUvAdd = (o) => HG_UV.map(([d, v, t]) => `#ifdef USE_${d}\n\t${v} += ( ${t} * vec3( ${o}, 0.0 ) ).xy;\n#endif`).join('\n');
  // Gestreckte Dreiecke: Die Textur läuft um den Weg der Ecke weiter (hgU,
  // hgV je Schritt und Achse). Projizierte Materialien (boxProject, HG_BOX)
  // rechnen dasselbe aus ihrer Projektion, auf ganze Kacheln je Schritt.
  const HG_SPAN_UV = `if ( hgRig.w > 1.5 && hgGrowOn > 0.5 ) {
	vec2 hgUo = vec2( 0.0 );
#ifdef HG_BOX
	mat3 hgIM = inverse( mat3( modelMatrix ) ) / hgInvK;
	vec3 hgBn = abs( normal );
	for ( int a = 0; a < 3; a ++ ) {
		vec3 l = hgIM[ a ];
		vec2 q = ( hgBn.x > hgBn.y && hgBn.x > hgBn.z ? l.zy : ( hgBn.y > hgBn.z ? l.xz : l.xy ) ) * uBoxScale;
		hgUo += floor( q / hgGrow.w + 0.5 ) * hgG[ a ] * hgGrow.w;
	}
#else
	hgUo = vec2( dot( hgU, hgG ), dot( hgV, hgG ) ) * hgGrow.w;
#endif
${hgUvAdd('hgUo')}
}`;
  // Nische unter dem Hallenboden rund um die Öffnung (Torschlitz): x, z
  // halbe Feldmaße, z an, w Sohle der Nische (Modellmeter, Feldmitte 0)
  const hallPocket = { value: new THREE.Vector4(0, 0, 0, 0) };
  // Ausgesparter Hallenboden unter dem Rand (buildRand): innen halbe
  // Feldmaße, außen halbe Maße bis zur Außenkante des Stegs (Modellmeter,
  // Feldmitte 0); z = 0: aus. Nur die Materialien der Halle (userData.cut):
  // alles bis 4,5 cm über dem Boden (die Fasen der Bodenplatten reichen bis
  // 3,9 cm hinauf und lägen sonst als Strichlinien auf dem Steg) und ihre
  // waagrechten Flächen bis 6 cm; was auf dem Boden steht, bleibt darüber.
  const hallCut = { value: new THREE.Vector4(0, 0, 0, 0) };
  // Durchgang zur Werkhalle (WERK.tuer) in der Rückwand der Westnische: x
  // der Wand, halbe Breite, Höhe (Hallenmeter), an. Nur die Materialien der
  // Halle (hgCutOn) und die Tiefenkarten ihrer Schatten; der Rahmen
  // (werkBauen) deckt die Kanten.
  const hallDoor = { value: new THREE.Vector4(0, 0, 0, 0) };
  const HALL_CUT_GLSL = `uniform vec4 hgCut, hgDoor;
uniform float hgCutOn;
void hgCutOut( vec3 p ) {
	if ( hgCutOn < 0.5 ) return;
	if ( hgDoor.w > 0.0 && p.x > hgDoor.x - 0.6 && p.x < hgDoor.x + 0.12 && abs( p.z ) < hgDoor.y && p.y > 0.03 && p.y < hgDoor.z ) discard;
	if ( hgCut.z <= 0.0 || p.y > 0.06 || p.y < -0.3 ) return;
	vec2 q = abs( p.xz );
	if ( q.x > hgCut.z || q.y > hgCut.w || ( q.x < hgCut.x && q.y < hgCut.y ) ) return;
	vec3 fn = cross( dFdx( p ), dFdy( p ) );
	if ( p.y < 0.045 || abs( fn.y ) > 0.9 * length( fn ) ) discard;
}`;
  // In den Tiefenkarten der Halle (statMat) fehlt der Boden dort ebenso,
  // sonst läge der Steg im Schatten eines Bodens, den man nicht mehr sieht
  // Gestreckt wie die Halle (HALL_GROW); was nicht mitwächst, zeichnet
  // renderHallShadows in einem zweiten Zug mit statGrowOn 0
  const statGrowOn = { value: 1 };
  statMat.onBeforeCompile = (sh) => {
    sh.uniforms.hgInvK = hallNoTileInvK; sh.uniforms.hgCut = hallCut; sh.uniforms.hgDoor = hallDoor; sh.uniforms.hgCutOn = { value: 1 };
    growUniforms(sh, statGrowOn);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float hgInvK;\nvarying vec3 vHgP;\n' + HALL_GROW_VERT)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 hgPos = vec4( position, 1.0 );\n#ifdef USE_BATCHING\nhgPos = batchingMatrix * hgPos;\n#endif\n#ifdef USE_INSTANCING\nhgPos = instanceMatrix * hgPos;\n#endif\nvHgP = ( modelMatrix * hgPos ).xyz * hgInvK;\nvec3 hgG = hgGrowOf( vHgP );\nvec3 hgD = hgG / hgInvK;\nvHgP += hgG;')
      .replace('#include <project_vertex>', HG_PROJECT);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHgP;\n' + HALL_CUT_GLSL)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n\thgCutOut( vHgP );');
  };
  const HALL_POCKET_GLSL = `uniform vec4 hgPocket;
// Unter dem Boden hinter der Schachtwand fällt kaum Licht hinein: in der
// Nische nach hinten dunkel (nicht schwarz, sonst liest sie sich als Loch),
// so kommt das Tor aus einem dunklen Schlitz.
// Hinter der Rückwand der Nische (SHAFT_POCKET[2]) keine Wirkung mehr.
float hgPocketK( vec3 p ) {
	if ( hgPocket.z < 0.5 || p.y > -0.08 || p.y < hgPocket.w ) return 1.0;
	float d = max( abs( p.x ) - hgPocket.x, abs( p.z ) - hgPocket.y );
	return d > ${SHAFT_POCKET[2].toFixed(2)} ? 1.0 : mix( 1.0, ${SHAFT_POCKET[3].toFixed(2)}, smoothstep( ${SHAFT_POCKET[0].toFixed(2)}, ${SHAFT_POCKET[1].toFixed(2)}, d ) );
}`;
  // Weg des Aufzugs (Modellmeter): Die Materialien des Schiffsfelds ziehen
  // ihn für das Rauschen ab, damit das Plattenbild mitfährt statt unterwegs
  // zu wechseln; alle übrigen lesen 0.
  const hallLiftY = { value: 0 }, hallLiftNo = { value: 0 };
  // Lampen des Aufzugsschachts (shaftLights, pitPack): je Lampe drei vec4
  // im Shader von Schacht und Feld, gerechnet nur unter dem Boden und nur
  // solange das Feld abgefahren ist (hgPitK.x > 0). Wie viele, gibt der Platz
  // für Uniforms her: Das Hallenprogramm belegt 145 Vektoren (Ecken- und
  // Pixelshader zusammen gezählt am übersetzten Programm, Stufe hoch,
  // 16.10.2026), die Lichtregie (hgSh*) nach ihren Deklarationen 8 dazu;
  // Telefone haben oft nur 256, dort bleiben so 22 Lampen und 37 Vektoren
  // Luft. Je Bildpunkt im Schacht kostet jede Lampe; darum hoch 29 (alle
  // Fluter, Warnlichter, die seitlichen der Plattform, die Bodenstrahler
  // paarweise), mittel 20, niedrig 10.
  const PIT_N = Math.max(0, Math.min(Q0 === 'niedrig' ? 10 : Q0 === 'mittel' ? 20 : 29, Math.floor((renderer.capabilities.maxFragmentUniforms - 190) / 3)));
  const hallPit = {
    a: { value: Array.from({ length: Math.max(1, PIT_N) }, () => new THREE.Vector4()) },   // Lage, 1/r²
    b: { value: Array.from({ length: Math.max(1, PIT_N) }, () => new THREE.Vector4()) },   // Richtung, cos halber Kegel (-2: rundum)
    c: { value: Array.from({ length: Math.max(1, PIT_N) }, () => new THREE.Vector4()) },   // Farbe mal Stärke, Art (shaftLights)
    k: { value: new THREE.Vector3() },       // x an (0..1), y Weg der Plattform (Modellmeter)
    blink: { value: new THREE.Vector2(1, 1) },   // Warnlicht am Schacht, an der Plattform
    field: 0,   // so viele Lampen vorn treffen auch das Feld (pitPack); steht vor dem Übersetzen fest
  };
  // Wie pitLight; pads 0: ohne die Lampen der Plattform und die nur für
  // Wände (das Feld selbst, das ohnehin nur die vorderen HG_PIT_C rechnet)
  const HALL_PIT_GLSL = `uniform vec4 hgPitA[ HG_PIT_N ];
uniform vec4 hgPitB[ HG_PIT_N ];
uniform vec4 hgPitC[ HG_PIT_N ];
uniform vec3 hgPitK;
uniform vec2 hgPitBlink;
vec3 hgPit( vec3 p, vec3 n, float pads ) {
	vec3 sum = vec3( 0.0 );
	for ( int i = 0; i < HG_PIT_C; i ++ ) {
		vec4 c = hgPitC[ i ];
		float walls = step( 3.5, c.w ), kd = c.w - 4.0 * walls, pad = step( 1.5, kd );
		if ( max( pad, walls ) > pads ) continue;
		vec4 a = hgPitA[ i ], b = hgPitB[ i ];
		vec3 d = a.xyz + vec3( 0.0, pad * hgPitK.y, 0.0 ) - p;
		float d2 = dot( d, d ), q = d2 * a.w;
		if ( q >= 1.0 ) continue;
		float w = 1.0 - q * q;
		vec3 l = d * inversesqrt( max( d2, 1e-4 ) );
		float cone = b.w < -1.0 ? 1.0 : smoothstep( b.w, b.w + ( 1.0 - b.w ) * 0.7, dot( -l, b.xyz ) );
		float k = kd - 2.0 * pad < 0.5 ? 1.0 : ( pad > 0.5 ? hgPitBlink.y : hgPitBlink.x );
		sum += c.rgb * ( k * cone * w * w / ( d2 + 9.0 ) * max( dot( n, l ), 0.0 ) );
	}
	return sum * hgPitK.x;
}`;
  // Lichtregie (SHAFT_*): Grundlicht, Lauflicht und Dunst im Schacht, nur
  // während der Fahrt (hgPitK.x). Lage p im Schachtraum wie hgPit.
  const hallShaft = {
    a: { value: new THREE.Vector4() },   // hx, hz, Tiefe des Spielschachts (depth0), Grundlicht
    b: { value: new THREE.Vector4() },   // Dunstfarbe (linear), Dunst je m überall
    c: { value: new THREE.Vector4() },   // Lauflicht Farbe mal Stärke, Takt der Warnlichter
    d: { value: new THREE.Vector4() },   // Warnorange im Dunst, Dunst höchstens
    e: { value: new THREE.Vector4(1, 0, 0, 0) },   // 1/Abstand der Lauflichter (geht rundum auf), Weg, Helligkeit des Dunsts, Kantenlicht
    f: { value: new THREE.Vector4() },   // Schachtlampen auf dem Feld, frei; Dunstschicht: je m, Höhe
    g: { value: new THREE.Vector4() },   // Hallenlicht aus der Öffnung (rgb), Grundlicht aufs Feld
    beam: { value: new THREE.Vector4() },   // Kegel und Lichthöfe: an, Plattform (y), Stärke der Kegel, frei
  };
  const HALL_SHAFT_GLSL = `uniform vec4 hgShA, hgShB, hgShC, hgShD, hgShE, hgShF, hgShG;
uniform float hgShInvK;
// Lage entlang der Schachtwände, rundum (Ostwand, Nord, West, Süd)
float hgShS( vec2 q ) {
	float hx = hgShA.x, hz = hgShA.y;
	if ( abs( q.x ) * hz > abs( q.y ) * hx ) return q.x > 0.0 ? q.y + hz : 3.0 * hz + 2.0 * hx - q.y;
	return q.y > 0.0 ? 2.0 * hz + hx - q.x : 4.0 * hz + 3.0 * hx + q.x;
}
// Licht im Schacht ohne die Lampen: Grundlicht von oben warm (nimmt mit der
// Tiefe ab), von unten blau (nimmt zu), je nach Normale n; über der
// Plattform ihr Schein an den Wänden, darin das Lauflicht
vec3 hgShLight( vec3 p, vec3 n, float walls ) {
	float deep = clamp( -p.y / hgShA.z, 0.0, 1.0 ), up = 0.5 + 0.5 * n.y, top = 1.0 - deep;
	vec3 fill = ( hgShG.rgb * ( up * top * top ) + hgShB.rgb * ( ( 1.0 - 0.7 * up ) * ( 0.3 + 0.7 * deep ) ) ) * hgShA.w;
	float h = p.y - hgPitK.y, hb = h - 1.6;
	float glow = exp( - max( h, 0.0 ) / 6.0 ) * step( -0.5, h );
	// max: ein Kosinus knapp unter -1 machte pow sonst zu NaN
	float run = pow( max( 0.5 + 0.5 * cos( 6.2832 * ( hgShS( p.xz ) - hgShE.y ) * hgShE.x ), 0.0 ), 6.0 );
	return ( fill * mix( hgShG.w, 1.0, walls ) + walls * hgShC.rgb * ( 0.1 * glow + exp( - hb * hb * 0.5 ) * ( 0.15 + run ) ) ) * hgPitK.x;
}
// Kantenlicht: Flächen, die schräg zum Blick stehen, spiegeln den hellen
// Dunst (Fresnel, ohne Lampen), so zeichnen sich Rippen und Kanten der
// dunklen Wände ab; tiefer etwas stärker
vec3 hgShRim( vec3 p, vec3 n ) {
	float f = 1.0 - max( dot( n, normalize( cameraPosition * hgShInvK - p ) ), 0.0 );
	return hgShB.rgb * ( f * f * f * hgShE.w * ( 0.5 + 0.5 * clamp( -p.y / hgShA.z, 0.0, 1.0 ) ) * hgPitK.x );
}
// Dunst auf dem Blickweg unter dem Hallenboden: dünn überall, dazu eine
// Schicht über der Plattform, nach oben exp(-Höhe/H) (geschlossen
// integriert, eine Rechnung je Bildpunkt)
vec3 hgShHaze( vec3 col, vec3 p ) {
	vec3 c = cameraPosition * hgShInvK;
	float y0 = min( c.y, 0.0 ), len = length( p - c ) * ( c.y > 0.0 ? clamp( -p.y / max( c.y - p.y, 1e-3 ), 0.0, 1.0 ) : 1.0 );
	float H = hgShF.w, yp = hgPitK.y, dy = abs( y0 - p.y );
	float e0 = exp( - max( y0 - yp, 0.0 ) / H ), e1 = exp( - max( p.y - yp, 0.0 ) / H );
	float layer = dy > 0.05 ? len * H * abs( e1 - e0 ) / dy : len * e1;
	float a = ( 1.0 - exp( - len * hgShB.w - layer * hgShF.z ) ) * hgShD.w * hgPitK.x;
	return mix( col, hgShB.rgb * hgShE.z + hgShD.rgb * hgShC.w, a );
}`;
  // Lichtkegel der Fluter im Dunst und Lichthöfe um die Warnlampen: je ein
  // Mesh (zwei Zeichenbefehle), additiv, ohne Tiefe zu schreiben; im
  // Schachtraum unter sh.pit, also nur während der Fahrt. Kegel aus den
  // Flutern des Spiels (Lage und Richtung wie shaftLights, Paare vereint),
  // schmaler als ihr Lichtkegel: Im Dunst sieht man den hellen Kern.
  function shaftFx(sh, all, beams) {
    const out = [];
    const u = { hgBm: hallShaft.beam };
    if (beams) {
      const spots = pitPack(all.filter((q) => q.cosO > -1 && /^flood_(key|cool)/.test(q.role) && !(q.kind & 2)), 64).lights;
      const SEG = 18, pos = [], col = [], tt = [], idx = [];
      const d = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3();
      const wmax = Math.max(...spots.map((g) => lum(g.col)), 1e-6);
      for (const g of spots) {
        d.fromArray(g.dir).normalize();
        up.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0);
        a.crossVectors(d, up).normalize(); b.crossVectors(d, a).normalize();
        const half = Math.min(Math.acos(g.cosO), THREE.MathUtils.degToRad(13));
        // bis zum Grund des Spielschachts (depth0), höchstens 48 m: Die
        // steilen Fluter enden am Grund (34 bis 40 m), die flachen an der
        // Grenze. Ein für hohe Schiffe vertiefter Schacht (fit) lässt die
        // Kegel, wo sie sind; sie laufen zur Spitze ohnehin auf null aus
        const len = Math.min(d.y < -0.05 ? (g.pos[1] + sh.depth0) / -d.y : g.r * 0.4, g.r * 0.6, 48);
        const c = g.col.map((v) => v / Math.max(...g.col, 1e-6) * Math.sqrt(lum(g.col) / wmax));
        const o = pos.length / 3;
        for (const [t, r] of [[0, 0.25], [1, Math.tan(half) * len]]) {
          for (let i = 0; i < SEG; i++) {
            const w = (i / SEG) * Math.PI * 2, cs = Math.cos(w) * r, sn = Math.sin(w) * r;
            pos.push(g.pos[0] + d.x * len * t + a.x * cs + b.x * sn, g.pos[1] + d.y * len * t + a.y * cs + b.y * sn, g.pos[2] + d.z * len * t + a.z * cs + b.z * sn);
            col.push(...c); tt.push(t);
          }
        }
        for (let i = 0; i < SEG; i++) { const j = (i + 1) % SEG; idx.push(o + i, o + SEG + i, o + j, o + j, o + SEG + i, o + SEG + j); }
      }
      if (spots.length) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        geo.setAttribute('hgT', new THREE.Float32BufferAttribute(tt, 1));
        geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
        // vT begrenzt: Mit Kantenglättung wird der Wert am Rand des Dreiecks
        // fortgeschrieben und liegt an der Spitze über 1; pow einer negativen
        // Zahl ist NaN, und das schwärzte über den Schein das ganze Bild
        const mat = new THREE.ShaderMaterial({
          uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
          vertexShader: `attribute vec3 color;
attribute float hgT;
varying vec3 vCol, vN, vV;
varying float vT, vY;
void main() {
	vec4 wp = modelMatrix * vec4( position, 1.0 );
	vCol = color; vT = hgT; vY = position.y;
	vN = normalize( mat3( modelMatrix ) * normal ); vV = cameraPosition - wp.xyz;
	gl_Position = projectionMatrix * viewMatrix * wp;
}`,
          fragmentShader: `uniform vec4 hgBm;
varying vec3 vCol, vN, vV;
varying float vT, vY;
void main() {
	float f = abs( dot( normalize( vN ), normalize( vV ) ) );
	float a = f * f * f * pow( clamp( 1.0 - vT, 0.0, 1.0 ), 1.6 ) * smoothstep( 0.0, 0.1, vT ) * smoothstep( 0.0, 5.0, vY - hgBm.y ) * hgBm.x * hgBm.z;
	gl_FragColor = vec4( max( vCol * a, 0.0 ), 1.0 );
}`,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = 'shaft:beams'; mesh.frustumCulled = false; mesh.renderOrder = 2;
        out.push(mesh);
      }
    }
    // Lichthöfe um die Warnlampen am Schacht (ihre Gehäuse bringt der
    // Bausatz mit); die orangen der Plattform nicht: Deren Gehäuse fehlen
    // dem Feld, ein Lichthof stünde dort auf blankem Boden
    const glow = all.filter((q) => (q.kind & 1) && !(q.kind & 2));
    if (glow.length) {
      const pos = [], off = [], idx = [];
      for (const q of glow) {
        const o = pos.length / 3;
        for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(...q.pos); off.push(x, y); }
        idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('hgO', new THREE.Float32BufferAttribute(off, 2));
      geo.setIndex(idx); geo.computeBoundingSphere();
      const mat = new THREE.ShaderMaterial({
        uniforms: { ...u, hgBlink: hallPit.blink }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec2 hgO;
uniform vec2 hgBlink;
varying vec2 vO;
varying float vK;
void main() {
	vec4 mv = modelViewMatrix * vec4( position, 1.0 );
	mv.xy += hgO * ${(2.4).toFixed(1)} * length( modelMatrix[ 0 ].xyz );
	vO = hgO; vK = hgBlink.x;
	gl_Position = projectionMatrix * mv;
}`,
        fragmentShader: `uniform vec4 hgBm;
varying vec2 vO;
varying float vK;
void main() {
	float r2 = dot( vO, vO );
	float a = ( exp( - r2 * 5.0 ) * 0.5 + exp( - r2 * 40.0 ) ) * vK * hgBm.x;
	gl_FragColor = vec4( vec3( ${SHAFT_RUN.map((v) => v.toFixed(3)).join(', ')} ) * a, 1.0 );
}`,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = 'shaft:glow'; mesh.frustumCulled = false; mesh.renderOrder = 3;
      out.push(mesh);
    }
    return out;
  }
  // Trägt ein Schachtmaterial keine Texturkoordinaten (Bausatz vor
  // Schacht-Tiefe, 17.10.2026), gelten seine Karten mit ihrem Mittelwert
  // (oberste Mip-Stufe), so wie sie aus der Ferne wirken.
  const HG_MEAN = (t) => `textureLod( ${t}, vec2( 0.5 ), 16.0 )`;
  // Spiegelung auf den Raumkasten projiziert: Die Umgebungskugel ist an
  // einer Stelle aufgenommen (2,5 m über der Plattform). Ohne Projektion
  // spiegelt jede Platte dasselbe, als läge der Raum unendlich weit weg;
  // mit ihr trifft der Spiegelstrahl die Wand, die von der Platte aus dort
  // steht, und die Kugel wird in Richtung dieses Punkts gelesen. Kasten in
  // Modellmetern ab der Bodenmitte (wie vHgP), gesetzt von captureHallEnv.
  const hallBox = { on: { value: 0 }, min: { value: new THREE.Vector3() }, max: { value: new THREE.Vector3() }, pos: { value: new THREE.Vector3() } };
  // Spiegelbild des Schiffs im Boden: Die Umgebungskugel ist ohne es
  // aufgenommen, ein glatter Boden spiegelte sonst unter dem Schiff die
  // Wand dahinter. Im Spiel leistet das die Bildschirmspiegelung. Hier
  // zeichnet eine an der Bodenebene gespiegelte Kamera nur das Schiff in
  // ein halb so großes Bild (renderMirror); der Boden liest es dort, wo es
  // etwas zeigt, statt der Kugel. hallRefl.mat bildet einen Bodenpunkt im
  // Modellraum (vHgP) auf dieses Bild ab.
  const hallRefl = { tex: { value: null }, on: { value: 0 }, mat: { value: new THREE.Matrix4() } };
  const hallEnvMax = { value: HALL_ENV_MAX };
  // Schatten von Halle und Einrichtung aus den Deckenstrahlern, die auch den
  // Schatten des Schiffs werfen (renderHallShadows): je Strahler eine
  // Tiefenkarte, einmal je Hallenmaßstab gezeichnet, weil Halle und Möbel
  // stillstehen. Die Schattenkarten von three.js bleiben dem Schiff und der
  // Crew, eng um das Schiff; der Hallenshader nimmt für dieselben Strahler
  // zusätzlich diese Karten. hgStatMat bildet vHgP (Modellmeter) auf die
  // Karte ab.
  const hallStat = { n: { value: 0 }, map: [{ value: null }, { value: null }], mat: [{ value: new THREE.Matrix4() }, { value: new THREE.Matrix4() }] };
  // Ein leerer sampler2DShadow bindet bei three.js keine Textur, und jeder
  // Zeichenaufruf der Halle fällt aus (am Telefon, mit nur einem Strahler,
  // blieb sie schwarz). Bis zur Karte steht deshalb ein geleertes 1×1 da.
  const statEmpty = statTarget(1);
  renderer.setRenderTarget(statEmpty); renderer.clear(); renderer.setRenderTarget(null);
  hallStat.map[0].value = hallStat.map[1].value = statEmpty.depthTexture;
  const HALL_STAT_GLSL = `uniform float hgStatN;
uniform sampler2DShadow hgStat0, hgStat1;
uniform mat4 hgStatMat0, hgStatMat1;
float hgStatLook( sampler2DShadow m, mat4 M, vec3 p ) {
	vec4 c = M * vec4( p, 1.0 );
	if ( c.w <= 0.0 ) return 1.0;
	vec3 q = c.xyz / c.w;
	if ( any( lessThan( q, vec3( 0.0 ) ) ) || any( greaterThan( q, vec3( 1.0 ) ) ) ) return 1.0;
	vec2 t = 0.75 / vec2( textureSize( m, 0 ) );
	q.z -= 5e-5;
	return 0.25 * ( texture( m, vec3( q.xy - t, q.z ) ) + texture( m, vec3( q.xy + vec2( t.x, - t.y ), q.z ) )
		+ texture( m, vec3( q.xy + vec2( - t.x, t.y ), q.z ) ) + texture( m, vec3( q.xy + t, q.z ) ) );
}
float hgStatShadow( const in int i, const in vec3 wn ) {
	vec3 p = vHgP + wn * 0.06;
	if ( i == 0 ) return hgStatN > 0.5 ? hgStatLook( hgStat0, hgStatMat0, p ) : 1.0;
	return hgStatN > 1.5 ? hgStatLook( hgStat1, hgStatMat1, p ) : 1.0;
}`;
  const HALL_ENV_GLSL = `#ifdef USE_ENVMAP
uniform float hgBoxOn, hgEnvMax, hgReflOn;
uniform sampler2D hgRefl;
uniform mat4 hgReflMat;
uniform vec3 hgBoxMin, hgBoxMax, hgBoxPos;
vec3 hgBoxDir( vec3 d ) {
	vec3 q = vec3( abs( d.x ) < 1e-5 ? 1e-5 : d.x, abs( d.y ) < 1e-5 ? 1e-5 : d.y, abs( d.z ) < 1e-5 ? 1e-5 : d.z );
	vec3 tF = max( ( hgBoxMax - vHgP ) / q, ( hgBoxMin - vHgP ) / q );
	float t = min( min( tF.x, tF.y ), tF.z );
	return t > 0.0 ? vHgP + d * t - hgBoxPos : d;
}
vec3 getIBLIrradiance( const in vec3 normal ) {
	#ifdef ENVMAP_TYPE_CUBE_UV
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );
		return PI * envMapColor.rgb * envMapIntensity;
	#else
		return vec3( 0.0 );
	#endif
}
vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
	#ifdef ENVMAP_TYPE_CUBE_UV
		vec3 reflectVec = reflect( - viewDir, normal );
		reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
		reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
		if ( hgBoxOn > 0.5 ) reflectVec = hgBoxDir( reflectVec );
		vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );
		vec3 rad = envMapColor.rgb * min( 1.0, hgEnvMax / max( dot( envMapColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-4 ) );
		if ( hgReflOn > 0.5 ) {
			// nur auf glattem Boden (Ebene y = 0, nach oben gewandt)
			vec3 wn = transformDirectionByInverseViewMatrix( normal, viewMatrix );
			float onFloor = smoothstep( 0.8, 0.95, wn.y ) * ( 1.0 - smoothstep( 0.15, 0.4, abs( vHgP.y ) ) ) * ( 1.0 - smoothstep( 0.12, 0.35, roughness ) );
			if ( onFloor > 0.0 ) {
				vec4 c = hgReflMat * vec4( vHgP.x, 0.0, vHgP.z, 1.0 );
				vec4 r = texture2D( hgRefl, c.xy / c.w + wn.xz * 0.04 );
				rad = mix( rad, r.rgb, r.a * onFloor );
			}
		}
		return rad * envMapIntensity;
	#else
		return vec3( 0.0 );
	#endif
}
#endif`;
  const HALL_LIGHTS_BEGIN = (() => {
    const a = 'getSpotLightInfo( spotLight, geometryPosition, directLight );';
    const src = THREE.ShaderChunk.lights_fragment_begin;
    // Ohne die Stelle (andere three.js-Fassung) bleibt es bei three.js allein
    if (!src.includes(a)) return '#include <lights_fragment_begin>';
    return src.replace(a, `${a}
		#if ( UNROLLED_LOOP_INDEX < 2 )
		directLight.color *= hgStatShadow( UNROLLED_LOOP_INDEX, transformNormalByInverseViewMatrix( geometryNormal, viewMatrix ) );
		#endif`);
  })();
  const hallShader = (m) => (sh) => {
    sh.uniforms.hgNoTile = { value: m.userData.noTile ? 1 : 0 };
    sh.uniforms.hgShadeOn = m.userData.hgShadeU = { value: m.userData.hgShade ? 1 : 0 };
    sh.uniforms.hgInvK = hallNoTileInvK;
    sh.uniforms.hgPocket = hallPocket;
    sh.uniforms.hgCut = hallCut; sh.uniforms.hgDoor = hallDoor;
    sh.uniforms.hgCutOn = { value: m.userData.cut ? 1 : 0 };
    sh.uniforms.hgLiftY = m.userData.lift ? hallLiftY : hallLiftNo;
    sh.uniforms.hgBoxOn = hallBox.on; sh.uniforms.hgBoxMin = hallBox.min; sh.uniforms.hgBoxMax = hallBox.max; sh.uniforms.hgBoxPos = hallBox.pos;
    sh.uniforms.hgRoughMin = { value: m.userData.gloss ? HALL_GLOSS_MIN : HALL_ROUGH_MIN };
    sh.uniforms.hgEnvMax = hallEnvMax;
    sh.uniforms.hgReflOn = hallRefl.on; sh.uniforms.hgRefl = hallRefl.tex; sh.uniforms.hgReflMat = hallRefl.mat;
    sh.uniforms.hgStatN = hallStat.n; sh.uniforms.hgStat0 = hallStat.map[0]; sh.uniforms.hgStat1 = hallStat.map[1];
    sh.uniforms.hgStatMat0 = hallStat.mat[0]; sh.uniforms.hgStatMat1 = hallStat.mat[1];
    sh.uniforms.hgVolA = hallVol.a; sh.uniforms.hgVolB = hallVol.b; sh.uniforms.hgVolOn = hallVol.on;
    sh.uniforms.hgVolMin = hallVol.min; sh.uniforms.hgVolInv = hallVol.inv; sh.uniforms.hgVolRes = hallVol.res;
    // Streckung (HALL_GROW): an für Halle, Feld, Schacht, Rand und Tor (userData.grow)
    growUniforms(sh, { value: m.userData.grow ? 1 : 0 });
    // Werkhalle im Licht der Halle: sie rückt als Ganzes (werkU.off), Rauschen und Lichtgitter in Ruhe
    if (m.userData.werkHall) sh.uniforms.hgWkOff = werkU.off;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float hgInvK;' + (m.userData.werkHall ? '\nuniform vec3 hgWkOff;' : '') + '\nuniform float hgLiftY;\nuniform float hgShadeOn;\nattribute vec3 hgShade;\nvarying vec3 vHgP;\nvarying vec3 vHgN;\nvarying vec3 vHgS;\nvarying float vHgShade;\n' + HALL_GROW_VERT)
      // im BatchedMesh (Wartungsplatz) dazu die Matrix des Stücks; vHgP liegt
      // gestreckt (Licht, Schatten, Spiegelung), vHgS davor (Rauschen, Lichtgitter)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 hgPos = vec4( position, 1.0 );
#ifdef USE_BATCHING
hgPos = batchingMatrix * hgPos;
#endif
vHgS = ( modelMatrix * hgPos ).xyz * hgInvK;
vec3 hgG = ${m.userData.gate ? 'hgGateOf' : 'hgGrowOf'}( vHgS );
vec3 hgD = hgG / hgInvK;
vHgP = vHgS + hgG;${m.userData.werkHall ? '\nvHgS -= hgWkOff;' : ''}
vHgN = vHgS - vec3( 0.0, hgLiftY, 0.0 );
vHgShade = hgShadeOn > 0.5 ? hgShade.r : 1.0;
${HG_SPAN_UV}`)
      .replace('#include <project_vertex>', HG_PROJECT)
      .replace('#include <worldpos_vertex>', HG_WORLDPOS);
    // Unter dem Boden (das abgefahrene Schiffsfeld) wird es mit der Tiefe
    // dunkel wie in liftShade; was selbst leuchtet, bleibt hell.
    // Im Schacht und auf dem abgefahrenen Feld dazu die Schachtlampen.
    // Auf dem Feld (lift) klingen sie auf den letzten 3 m unter der Kante
    // aus: Sonst lag das Schachtlicht oben noch voll auf dem Licht der
    // Halle und brach beim Einrasten auf einen Schlag weg, die Schatten
    // unter dem Schiff sprangen dunkler (Krisz, 20.10.2026: „poppen“).
    const pit = PIT_N > 0 && (m.userData.shaft || m.userData.lift);
    if (sh.fragmentShader.includes('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;')) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `if ( vHgP.y < -0.05 ) outgoingLight = ( outgoingLight - totalEmissiveRadiance ) * ( 1.0 - 0.92 * smoothstep( 0.5, ${LIFT_DARK.toFixed(1)}, -vHgP.y ) ) + totalEmissiveRadiance;${pit ? `
	if ( vHgP.y < -0.05 && hgPitK.x > 0.0 ) {
		vec3 hgWn = inverseTransformDirection( normal, viewMatrix );
		outgoingLight += material.diffuseColor * ( hgPit( vHgP, hgWn, ${m.userData.shaft ? '1.0' : '0.0'} )${m.userData.shaft ? '' : ' * hgShF.x'} + hgShLight( vHgP, hgWn, ${m.userData.shaft ? '1.0' : '0.0'} ) )${m.userData.shaft ? ' + hgShRim( vHgP, hgWn )' : ''}${m.userData.lift ? ' * smoothstep( 0.05, 3.0, - vHgP.y )' : ''};
	}` : ''}
	outgoingLight = ( outgoingLight - totalEmissiveRadiance ) * hgPocketK( vHgP ) + totalEmissiveRadiance;${pit ? `
	if ( vHgP.y < -0.05 && hgPitK.x > 0.0 ) outgoingLight = hgShHaze( outgoingLight, vHgP );` : ''}
	#include <opaque_fragment>`);
    }
    if (pit) {
      sh.uniforms.hgPitA = hallPit.a; sh.uniforms.hgPitB = hallPit.b; sh.uniforms.hgPitC = hallPit.c;
      sh.uniforms.hgPitK = hallPit.k; sh.uniforms.hgPitBlink = hallPit.blink;
      sh.uniforms.hgShA = hallShaft.a; sh.uniforms.hgShB = hallShaft.b; sh.uniforms.hgShC = hallShaft.c;
      sh.uniforms.hgShD = hallShaft.d; sh.uniforms.hgShE = hallShaft.e; sh.uniforms.hgShF = hallShaft.f;
      sh.uniforms.hgShG = hallShaft.g; sh.uniforms.hgShInvK = hallNoTileInvK;
      // feste Schleifenlänge je Programm (der Übersetzer rollt sie aus): der
      // Schacht alle, das Feld nur die vorderen
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n#define HG_PIT_N ${PIT_N}\n#define HG_PIT_C ${m.userData.shaft ? PIT_N : hallPit.field}\n${HALL_PIT_GLSL}\n${HALL_SHAFT_GLSL}`);
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHgShade;\nuniform float hgRoughMin;\n' + HALL_NO_TILE_GLSL + '\n' + HALL_STAT_GLSL + '\n' + HALL_POCKET_GLSL + '\n' + HALL_CUT_GLSL)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n\thgCutOut( vHgP );')
      .replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.rgb *= vHgShade;')
      .replace('#include <map_fragment>', `#ifdef USE_MAP
	vec4 sampledDiffuseColor = hgNoTile > 0.5 ? hgNoTileSample( map, vMapUv ) : texture2D( map, vMapUv );
	diffuseColor *= sampledDiffuseColor;
#endif`)
      .replace('#include <envmap_physical_pars_fragment>', HALL_ENV_GLSL)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = max(roughnessFactor, hgRoughMin);')
      // Lampenlicht mit der Grenze für alle, Spiegelung mit der des Materials
      // Die Schattenstrahler sind die ersten Spots (three.js reiht Lampen mit
      // Schatten vorn ein, in Szenenreihenfolge wie renderHallShadows).
      .replace('#include <lights_fragment_begin>', `float hgRoughRefl = material.roughness;
	material.roughness = max( material.roughness, ${HALL_ROUGH_MIN.toFixed(2)} );
${HALL_LIGHTS_BEGIN}
	material.roughness = hgRoughRefl;
	if ( hgVolOn > 0.5 ) irradiance += hgVolume( vHgS, transformNormalByInverseViewMatrix( geometryNormal, viewMatrix ) );`);
    if (m.userData.shaft && !m.userData.shaftUv) {
      sh.fragmentShader = sh.fragmentShader
        .replace(/vec4 sampledDiffuseColor = [^;]*;/, `vec4 sampledDiffuseColor = ${HG_MEAN('map')};`)
        .replace('#include <roughnessmap_fragment>', THREE.ShaderChunk.roughnessmap_fragment.replace('texture2D( roughnessMap, vRoughnessMapUv )', HG_MEAN('roughnessMap')))
        .replace('#include <metalnessmap_fragment>', THREE.ShaderChunk.metalnessmap_fragment.replace('texture2D( metalnessMap, vMetalnessMapUv )', HG_MEAN('metalnessMap')));
    }
    // Wear-Schicht des Spiels (Schachtlack): Wo COLOR_0.a abfällt (hgShade.g),
    // zeigt sich die zweite Schicht; ihre eigene Helligkeit franst die
    // Grenze aus, so wie im Spiel die Abnutzung an Kanten und Flächen sitzt.
    const W = m.userData.hgWear;
    if (W && m.userData.shaftUv) {
      sh.uniforms.hgWearMap = { value: W.map }; sh.uniforms.hgWearCol = { value: W.color }; sh.uniforms.hgWearRough = { value: W.roughness };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vHgWear;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHgWear = hgShade.g;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vHgWear;\nuniform sampler2D hgWearMap;\nuniform vec3 hgWearCol;\nuniform float hgWearRough;')
        .replace('diffuseColor *= sampledDiffuseColor;', `vec4 hgWc = texture2D( hgWearMap, vMapUv );
	float hgWm = smoothstep( 0.3, 0.7, vHgWear + ( dot( hgWc.rgb, vec3( 0.3333 ) ) - 0.5 ) * ${SHAFT_WEAR_BREAK.toFixed(2)} );
	diffuseColor.rgb = mix( diffuseColor.rgb * sampledDiffuseColor.rgb, hgWearCol * hgWc.rgb, hgWm );
	diffuseColor.a *= sampledDiffuseColor.a;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix( roughnessFactor, hgWearRough, hgWm );');
    }
    // Schachttor (GATE_SLOT, GATE_GRIME): Schmutz aus zwei Abtastungen in
    // verschiedenem Maßstab (sonst sähe man die Kachel auf 64 m Flügel),
    // bezogen auf den Mittelwert der Karte (oberste Mip-Stufe), also im
    // Mittel so hell wie vorher; im Raum des Teils vor batchingMatrix.
    // Dunkler Schmutz ist rauer. Unter dem Boden dunkel wie im Schlitz.
    const Gr = m.userData.hgGrime;
    // Lack wie der Hallenboden (GATE_FLOOR): das Rauschen gegen sichtbare
    // Wiederholung (hgNoTile) liest die Lage im geschlossenen Stand aus den
    // Kachelkoordinaten, sonst wanderten die Flecken mit der Fahrt
    if (m.userData.gateFloor) sh.vertexShader = sh.vertexShader.replace('vHgShade = hgShadeOn > 0.5 ? hgShade.r : 1.0;', `vHgShade = hgShadeOn > 0.5 ? hgShade.r : 1.0;
vHgN = vec3( uv.x * hgGate.x, 0.0, uv.y * hgGate.y ) * ${GATE_FLOOR.tile.toFixed(1)};`)
      // die Karten im Maßstab des Bodens, auch über der gedehnten Öffnung
      .replace('#include <uv_vertex>', `#include <uv_vertex>
${HG_UV.map(([d, v]) => `#ifdef USE_${d}\n\t${v} *= hgGate.xy;\n#endif`).join('\n')}`);
    if (m.userData.gate) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight = ( outgoingLight - totalEmissiveRadiance ) * mix( 1.0, ${SHAFT_POCKET[3].toFixed(2)}, smoothstep( ${GATE_SLOT[0].toFixed(2)}, ${GATE_SLOT[1].toFixed(2)}, - vHgP.y ) ) + totalEmissiveRadiance;
	#include <opaque_fragment>`);
    if (m.userData.gate && Gr) {
      sh.uniforms.hgGrimeMap = { value: Gr };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vHgGrUv;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
	{ vec3 gn = abs( normal ), gp = position * vec3( hgGate.x, 1.0, hgGate.y ); vHgGrUv = ( gn.x > gn.y && gn.x > gn.z ? gp.zy : ( gn.y > gn.z ? gp.xz : gp.xy ) ) / ${GATE_GRIME[0].toFixed(2)}; }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vHgGrUv;\nuniform sampler2D hgGrimeMap;')
        .replace('#include <color_fragment>', `#include <color_fragment>
	float hgGrM = max( dot( textureLod( hgGrimeMap, vec2( 0.5 ), 16.0 ).rgb, vec3( 0.3333 ) ), 0.01 );
	float hgGr = dot( texture2D( hgGrimeMap, vHgGrUv ).rgb + texture2D( hgGrimeMap, vHgGrUv * 0.37 + 0.31 ).rgb, vec3( 0.1667 ) ) / hgGrM;
	hgGr = max( 1.0 + ${GATE_GRIME[1].toFixed(2)} * ( hgGr - 1.0 ), 0.0 );
	diffuseColor.rgb *= hgGr;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = clamp( roughnessFactor * ( 2.0 - hgGr ), 0.0, 1.0 );');
    }
  };
  const hallKey = () => 'hall-v2';
  const gateKey = (m) => () => `hall-v2|gate${m.userData.hgGrime ? '|grime' : ''}${m.userData.gateFloor ? '|floor' : ''}`;
  const pitKey = () => (PIT_N ? `hall-v2|pit${hallPit.field}` : 'hall-v2');
  const shaftKey = (m) => () => `hall-v2|shaft${m.userData.shaftUv ? '|uv' : ''}${m.userData.hgWear ? '|wear' : ''}`;

  // Licht der Werkhalle (WERK_LIGHTS_GLSL): je Leuchte drei vec4. Je Band
  // (WERK.reihen) bis zu WERK.lampen.je Leuchten der Garage (niedrig eine
  // je Band, dafür stärker), der Spot über der Bühne, zuletzt das
  // Hallenlicht vor dem Durchgang. werkLamp stellt Lage, Reichweite und
  // Kegel einmal, die Bildschleife (werkFrame) die Farbe mal Helligkeit.
  // Die Leuchtflächen gehen mit ihrem Band an (glow, glowX).
  const WK_JE = Q0 === 'niedrig' ? 1 : WERK.lampen.je, WK_ROWS = WERK.reihen.length;
  // Nach den Reihen eine Lampe je Arbeitsplatz am Boden (WERK_BODEN_LICHT),
  // nur ab Stufe mittel: auf „niedrig“ stehen dort keine Stücke
  const WK_ROW_N = WK_JE * WK_ROWS, WK_ZONE_N = Q0 === 'niedrig' ? 0 : WERK_BODEN.zonen.length;
  const WK_SPOT = WK_ROW_N + WK_ZONE_N, WK_SPILL = WK_SPOT + 1, WK_N = WK_SPILL + 1;
  const werkU = {
    p: { value: Array.from({ length: WK_N }, () => new THREE.Vector4(0, 1e4, 0, 1)) },   // Lage, 1/Reichweite²
    c: { value: Array.from({ length: WK_N }, () => new THREE.Vector4(0, 0, 0, -2)) },    // Farbe mal Stärke, cos Außenkegel (-2 rundum)
    d: { value: Array.from({ length: WK_N }, () => new THREE.Vector4(0, -1, 0, 1)) },    // Richtung, cos Innenkegel
    amb: { value: new THREE.Color(0, 0, 0) },
    tor: { value: new THREE.Vector4(WERK.tor.x, 0, 0, 0) },   // x des Tors, offen 0..1, Hallenlicht am Tor
    // Abfall zu den Wänden (hgWkVig): Seitenwand aus der json der Garage (werkBauen)
    vigA: { value: new THREE.Vector4(WERK.feld.x, WERK.feld.z, WERK.feld.x - WERK.raum.x[0], WERK.raum.x[1] - WERK.feld.x) },
    vigB: { value: new THREE.Vector4(WERK.raum.z[1], WERK_WAND.ab, WERK_WAND.rest, 0) },
    k: { value: 1 }, env: { value: 0 },
    foot: { value: null }, footB: { value: new THREE.Vector4(0, 0, 1, 0) },
    glow: { value: new Array(WK_ROWS).fill(0) },
    // Unterkante je Band in x, aufsteigend (Band 0 hinten)
    glowX: { value: WERK.reihen.map(([, z1], i) => (i ? WERK.garage.x - z1 * (WERK.garage.s ?? 1) : -1e4)) },
    pit: { value: new THREE.Vector4(WERK.feld.x, WERK.feld.z, WERK.feld.hx - 0.01, WERK.feld.hz - 0.01) },
    // Versatz der Werkhalle mit der Westwand, wenn die Halle wächst (growApply,
    // Hallenmeter): Licht und Maße bleiben in WERK, vHgWk zieht ihn ab
    off: { value: new THREE.Vector3() },
  };
  // Schatten des Fahrzeugs: auf der Bühne immer, auf dem Hallenboden erst, wenn sie oben ist
  const werkFootFloor = { value: 0 }, werkFootPad = { value: 0 };
  const werkLamp = (i, pos, reach, dir = null, inner = 0, outer = 0) => {
    werkU.p.value[i].set(pos[0], pos[1], pos[2], 1 / (reach * reach));
    if (dir) {
      const d = new THREE.Vector3(...dir).normalize();
      werkU.d.value[i].set(d.x, d.y, d.z, Math.cos(inner * DEG));
      werkU.c.value[i].w = Math.cos(outer * DEG);
    } else werkU.c.value[i].w = -2;
  };
  // Material mit dem Licht der Werkhalle; der Lack der Fahrzeuge hängt es an
  // seinen eigenen Shader (prev). userData: werkFoot ('floor' oder 'pad',
  // Schatten des Fahrzeugs), werkPit (Garage: in der Grube ausgespart),
  // werkGlow (Leuchtfläche, geht mit ihrem Band an)
  const werkShader = (m, prev = null) => (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.hgWkP = werkU.p; sh.uniforms.hgWkC = werkU.c; sh.uniforms.hgWkD = werkU.d;
    sh.uniforms.hgWkAmb = werkU.amb; sh.uniforms.hgWkTor = werkU.tor; sh.uniforms.hgWkK = werkU.k; sh.uniforms.hgWkEnv = werkU.env;
    sh.uniforms.hgWkVigA = werkU.vigA; sh.uniforms.hgWkVigB = werkU.vigB; sh.uniforms.hgWkOff = werkU.off;
    const foot = !!m.userData.werkFoot, pit = !!m.userData.werkPit, glow = !!m.userData.werkGlow, fz = !!m.userData.werkLit;
    if (foot) { sh.uniforms.hgWkFoot = werkU.foot; sh.uniforms.hgWkFootB = werkU.footB; sh.uniforms.hgWkFootK = m.userData.werkFoot === 'pad' ? werkFootPad : werkFootFloor; }
    if (pit) sh.uniforms.hgWkPit = werkU.pit;
    if (glow) { sh.uniforms.hgWkGlow = werkU.glow; sh.uniforms.hgWkGlowX = werkU.glowX; }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float hgWkK;\nuniform vec3 hgWkOff;\nvarying vec3 vHgWk;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHgWk = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz / hgWkK - hgWkOff;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n#define HG_WK_N ${WK_N}\n#define HG_WK_ROW_N ${WK_ROW_N}\n#define HG_WK_ROWS ${WK_ROWS}\n${foot ? '#define HG_WK_FOOT\n' : ''}${pit ? '#define HG_WK_PIT\n' : ''}${glow ? '#define HG_WK_GLOW\n' : ''}${fz ? '#define HG_WK_FZ\n' : ''}${WERK_LIGHTS_GLSL}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n#ifdef HG_WK_PIT\n\tif ( abs( vHgWk.x - hgWkPit.x ) < hgWkPit.z && abs( vHgWk.z - hgWkPit.y ) < hgWkPit.w && vHgWk.y < 0.25 ) discard;\n#endif')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n#ifdef HG_WK_GLOW\n\ttotalEmissiveRadiance *= hgWkGlowAt() * mix( 1.0, hgWkVig(), ${WERK_WAND.glow.toFixed(2)} );\n#endif`)
      .replace('#include <lights_fragment_begin>', WERK_LIGHTS_BEGIN)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n\tiblIrradiance *= hgWkEnv * hgWkV; radiance *= hgWkEnv * hgWkV;');
  };
  const werkKey = (m) => () => `werk-v2${m.userData.werkFoot ? `|foot-${m.userData.werkFoot}` : ''}${m.userData.werkPit ? '|pit' : ''}${m.userData.werkGlow ? '|glow' : ''}`;

  // Wartungsplatz am Schiff (WORK_DIENST). Die Materialien des Gerätesatzes
  // wie die der Halle (gedämpfte Lackfarbe, Metall und Rauheit begrenzt wie
  // in der Schleife oben, Leuchten, Hallenshader) und wie das Schiffsfeld mit
  // dem Aufzugsweg (userData.lift: im Schacht dunkel, Schachtlampen).
  // dienst_flach trägt Farbe, Rauheit und Metall je Ecke (dienstTint,
  // dienstPbr, aus _TINT und _RM der Datei).
  //
  // Schichten (S, aus dienstSchichten): Die Ecke nennt ihre Zeile der
  // Schichttafel (dienstSlot, 0 = keine), dazu Texturkoordinaten und die
  // Vertexfarbe des Spiels (dienstVc). Wie LayerBlend im Spiel mischt die
  // Blend-Karte die vier Grundschichten (r, g, b legen Schicht 2, 3, 4 über
  // die erste); die Abnutzungskarte legt, wo die Vertexfarbe Abnutzung
  // zulässt (r), die Abnutzungsschicht darüber: zuerst in ihren dunklen
  // Kratzern, je höher r, desto weiter; b verschattet (Ecken, Fugen). Die
  // erste Grundschicht trägt ihr Muster (Detailkarte als Faktor um ihre
  // mittlere Farbe, Normalenkarte, beide mit ihrer Kachelung), wo die Karte
  // eines hat. Welcher Kanal was trägt, sagt das Spiel für diese Shader
  // nicht: r, g, b nach der Reihenfolge des Namens (Wear-Dirt-AO), b sieht
  // aus wie Verschattung (PC-Befund 21.10.2026). Schmutz (g) bleibt aus.
  // Texturen mit Ableitungen von außerhalb der Verzweigung (textureGrad):
  // die Zeile wechselt von Dreieck zu Dreieck.
  const DIENST_WEAR_EDGE = 0.06, DIENST_AO = 0.9;
  const dienstShader = (m, S) => {
    const hall = hallShader(m);
    return (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 dienstTint;\nattribute vec2 dienstPbr;\nvarying vec3 vDienstTint;\nvarying vec2 vDienstPbr;' + (S ? '\nattribute vec2 dienstUv;\nattribute float dienstSlot;\nattribute vec4 dienstVc;\nvarying vec2 vDienstUv;\nflat varying float vDienstSlot;\nvarying vec4 vDienstVc;' : ''))
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvDienstTint = dienstTint; vDienstPbr = dienstPbr;' + (S ? ' vDienstUv = dienstUv; vDienstSlot = dienstSlot; vDienstVc = dienstVc;' : ''));
      hall(sh);
      if (S) { sh.uniforms.dienstTafel = { value: S.tafel }; sh.uniforms.dienstKarten = { value: S.karten }; }
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vDienstTint;\nvarying vec2 vDienstPbr;' + (S ? `
varying vec2 vDienstUv;
flat varying float vDienstSlot;
varying vec4 vDienstVc;
uniform highp sampler2D dienstTafel;
uniform highp sampler2DArray dienstKarten;
vec4 dienstMix( int s, int o, vec3 b ) {
	vec4 c = texelFetch( dienstTafel, ivec2( o, s ), 0 );
	c = mix( c, texelFetch( dienstTafel, ivec2( o + 1, s ), 0 ), b.r );
	c = mix( c, texelFetch( dienstTafel, ivec2( o + 2, s ), 0 ), b.g );
	return mix( c, texelFetch( dienstTafel, ivec2( o + 3, s ), 0 ), b.b );
}
vec4 dienstKarte( float k, float t, vec2 dx, vec2 dy ) {
	return textureGrad( dienstKarten, vec3( vDienstUv * t, k ), dx * t, dy * t );
}
mat3 dienstTbn( vec3 q0, vec3 q1, vec2 st0, vec2 st1, vec3 N ) {
	vec3 q1p = cross( q1, N ), q0p = cross( N, q0 );
	vec3 T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
	float det = max( dot( T, T ), dot( B, B ) );
	return mat3( T * ( det == 0.0 ? 0.0 : inversesqrt( det ) ), B * ( det == 0.0 ? 0.0 : inversesqrt( det ) ), N );
}` : ''))
        .replace('diffuseColor.rgb *= vHgShade;', (S ? `vec3 dTint = vDienstTint; float dMet = vDienstPbr.y;
	int dS = int( vDienstSlot + 0.5 );
	vec4 dL = vec4( -1.0 );
	vec2 dUx = dFdx( vDienstUv ), dUy = dFdy( vDienstUv );
	vec3 dQx = dFdx( - vViewPosition ), dQy = dFdy( - vViewPosition );
	if ( dS > 0 ) {
		vec4 dK = texelFetch( dienstTafel, ivec2( 8, dS ), 0 );
		dL = texelFetch( dienstTafel, ivec2( 9, dS ), 0 );
		vec3 dB = dK.x >= 0.0 ? dienstKarte( dK.x, dK.y, dUx, dUy ).rgb : vec3( 0.0 );
		vec4 dC = dienstMix( dS, 0, dB ), dA = dC;
		float dW = 0.0;
		if ( dK.z >= 0.0 ) {
			dW = 1.0 - smoothstep( vDienstVc.r - ${DIENST_WEAR_EDGE.toFixed(2)}, vDienstVc.r + ${DIENST_WEAR_EDGE.toFixed(2)}, dienstKarte( dK.z, 1.0, dUx, dUy ).r );
			dA = dienstMix( dS, 4, dB );
		}
		if ( dL.x >= 0.0 ) dC.rgb *= clamp( pow( dienstKarte( dL.x, dL.z, dUx, dUy ).rgb, vec3( 2.2 ) ) / max( texelFetch( dienstTafel, ivec2( 10, dS ), 0 ).rgb, vec3( 0.01 ) ), 0.25, 2.0 );
		dTint = mix( dC.rgb, dA.rgb, dW ) * mix( 1.0, vDienstVc.b, ${DIENST_AO.toFixed(2)} * dK.w );
		dMet = mix( dC.a, dA.a, dW );
	}
	diffuseColor.rgb *= vHgShade * dTint;` : 'diffuseColor.rgb *= vHgShade * vDienstTint;'))
        .replace('roughnessFactor = max(roughnessFactor, hgRoughMin);', `roughnessFactor = max( max( vDienstPbr.x, ${S ? 'dMet' : 'vDienstPbr.y'} > 0.4 ? 0.45 : 0.65 ), hgRoughMin );`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n\tmetalnessFactor = min( ${S ? 'dMet' : 'vDienstPbr.y'}, 0.4 );`);
      if (S) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
	if ( dL.y >= 0.0 ) normal = normalize( dienstTbn( dQx, dQy, dUx * dL.z, dUy * dL.z, normal ) * ( dienstKarte( dL.y, dL.z, dUx, dUy ).xyz * 2.0 - 1.0 ) );`);
    };
  };
  // Schichttafel und Kartenraster des Gerätesatzes (build-hangar-dienst.mjs):
  // Tafel als Gleitkommatextur (Zeile je Material), Karten als Texturliste
  async function dienstSchichten(x, url) {
    if (!x?.tafel?.length || !x.namen?.length) return null;
    try {
      const n = x.namen.length, px = x.px, cols = x.spalten, rows = x.tafel.length / (x.texel * 4);
      const img = await lebt(new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = new URL(`${x.karten}?v=${x.sha}`, new URL(url, location.href)).href; }));
      const W = px * cols, H = px * Math.ceil(n / cols);
      if (img.width !== W || img.height !== H) throw new Error(`Kartenraster ${img.width}×${img.height}, erwartet ${W}×${H}`);
      // Ausgepackt wird außerhalb des Hauptfadens (decode), gelesen Reihe für
      // Reihe des Rasters mit einer Pause dazwischen: Das ganze Raster am
      // Stück (drawImage, getImageData, Umkopieren) stand beim Hallenwechsel
      // am PC 135 ms (CPU-Profil vom 23.11.2026, Hangar-Politur Stelle 4).
      await lebt(img.decode().catch(() => {}));
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
      const buf = new Uint8Array(px * px * 4 * n);
      // Karte i aus dem Raster (Spalte i % cols, Reihe i / cols) als Ebene i
      for (let r = 0; r * cols < n; r++) {
        if (r) await rast();
        const src = cx.getImageData(0, r * px, W, px).data;
        for (let i = r * cols; i < Math.min(n, (r + 1) * cols); i++) for (let y = 0; y < px; y++) {
          const o = (y * W + (i % cols) * px) * 4;
          buf.set(src.subarray(o, o + px * 4), (i * px + y) * px * 4);
        }
      }
      const karten = new THREE.DataArrayTexture(buf, px, px, n);
      karten.wrapS = karten.wrapT = THREE.RepeatWrapping;
      karten.minFilter = THREE.LinearMipmapLinearFilter; karten.magFilter = THREE.LinearFilter;
      karten.generateMipmaps = true; karten.anisotropy = maxAniso; karten.needsUpdate = true;
      const data = new Float32Array((rows + 1) * x.texel * 4);
      data.set(x.tafel, x.texel * 4);   // Zeile 0 bleibt leer: keine Schichten
      const tafel = new THREE.DataTexture(data, x.texel, rows + 1, THREE.RGBAFormat, THREE.FloatType);
      tafel.minFilter = tafel.magFilter = THREE.NearestFilter; tafel.needsUpdate = true;
      return { karten, tafel, rows, maps: n };
    } catch (e) {
      console.warn('[hangar] Wartungsplatz ohne Schichten', e);
      return null;
    }
  }
  function dienstMaterial(m, S = null) {
    // Spuren (decal_*) und durchsichtige Aufkleber der Requisiten liegen auf
    // Boden und Gehäuse: vorgezogen, ohne Schatten zu werfen
    const flat = m.name === 'dienst_flach', sticker = /decal/i.test(m.name), decal = /^decal_/i.test(m.name) || (sticker && m.transparent);
    m.envMapIntensity = 0.05;
    if (m.isMeshStandardMaterial) m.envMap = envRT.texture;
    if (!m.transparent && !m.emissiveMap && m.color) m.color.multiplyScalar(/white|plastic|marble/i.test(m.name) ? 0.58 : 0.78);
    // COLOR_0 kommt als dienstVc in den Shader, nicht als Vertexfarbe
    if (flat) { m.roughness = 1; m.metalness = 1; m.vertexColors = false; }
    else if (m.metalness > 0.4) { m.metalness = 0.4; if (!m.roughnessMap) m.roughness = Math.max(m.roughness, 0.45); }
    else if (!m.roughnessMap) m.roughness = Math.max(m.roughness, 0.65);
    if (m.roughnessMap) m.roughness = Math.max(m.roughness, 1);
    if (/light|glow/i.test(m.name) && !/glass/i.test(m.name) && m.map) {
      m.emissive.set(0xffffff); m.emissiveMap = m.emissiveMap || m.map; m.emissiveIntensity = 5;
    } else if (m.emissiveMap) m.emissiveIntensity = 4;
    for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = maxAniso;
    if (sticker) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
    if (decal && m.transparent) m.depthWrite = false;
    m.userData.workDecal = decal;
    m.userData.lift = true;
    m.onBeforeCompile = flat ? dienstShader(m, S) : hallShader(m);
    m.customProgramCacheKey = flat ? () => `${pitKey()}|dienst${S ? '|schichten' : ''}` : pitKey;
    // dienst_flach hat ein eigenes Programm und keine Karten: Platzhalter
    // kosteten sechs Texturplätze, mit Schichttafel und Kartenliste wären es
    // 17 (TEX_BUDGET)
    if (!flat) unifyMaps(m);
    onePass(m);
    return decal;
  }

  // Gerätesatz (scripts/build-hangar-dienst.mjs) in BatchedMeshes, eines je
  // Material: ein Zeichenbefehl für alle Stücke darin, gleich wie viele.
  // Jedes Stück aus WORK_DIENST (Glied eines Platzes, Leitung, Spur) ist je
  // Material eine Instanz; Leitungen haben eigene Geometrie (layDienst biegt
  // sie je Schiff). Die Gruppe hängt im Modell an der Feldmitte auf dem
  // Boden, im Maßstab 1/k: darin sind es Meter wie in der Welt.
  // Teile je Knoten des Satzes: Geometrie je Material, Hülle und Maße
  function kitParts(kitScene, S) {
    const parts = new Map();
    const flatAttrs = [['position', 'position'], ['normal', 'normal'], ['dienstTint', '_tint'], ['dienstPbr', '_rm'], ...(S ? [['dienstUv', 'uv'], ['dienstSlot', '_slot'], ['dienstVc', 'color']] : [])];
    for (const node of kitScene.children) {
      const list = [], box = new THREE.Box3();
      node.traverse((n) => {
        if (!n.isMesh) return;
        const g = n.geometry, m = n.material, flat = m.name === 'dienst_flach';
        const geo = new THREE.BufferGeometry();
        for (const [k, a] of flat ? flatAttrs : [['position', 'position'], ['normal', 'normal'], ['uv', 'uv']]) {
          if (!g.attributes[a]) throw new Error(`${node.name}: ${m.name} ohne ${a}`);
          geo.setAttribute(k, g.attributes[a]);
        }
        geo.setIndex(g.index);
        geo.computeBoundingBox();
        box.union(geo.boundingBox);
        list.push({ mat: m, geo });
      });
      if (list.length) parts.set(node.name, { parts: list, box, size: box.getSize(new THREE.Vector3()), centre: box.getCenter(new THREE.Vector3()) });
    }
    return parts;
  }
  // Je Material ein BatchedMesh (mat: Material vorbereiten, liefert, ob es
  // ein Aufkleber ist) und je Stück (uses) seine Instanzen darin, u.ids
  function kitBatches(uses, parts, name, mat) {
    // Größe je Material: Instanzen, Ecken und Indizes (geteilte Geometrie einmal)
    const need = new Map(), once = new Set();
    for (const u of uses) for (const p of parts.get(u.node).parts) {
      if (!need.has(p.mat)) need.set(p.mat, { inst: 0, vert: 0, idx: 0 });
      const e = need.get(p.mat), own = u.kind === 'leitung';
      e.inst++;
      if (own || !once.has(p.geo)) { if (!own) once.add(p.geo); e.vert += p.geo.attributes.position.count; e.idx += p.geo.index.count; }
    }
    const group = new THREE.Group(), batches = new Map();
    group.name = name;
    for (const [m, e] of need) {
      const decal = mat(m);
      const b = new THREE.BatchedMesh(e.inst, e.vert, e.idx, m);
      b.name = `${name}:${m.name}`;
      b.castShadow = !decal; b.receiveShadow = true;
      b.userData.geo = new Map();
      group.add(b);
      batches.set(m, b);
    }
    for (const u of uses) {
      u.ids = parts.get(u.node).parts.map((p) => {
        const b = batches.get(p.mat), map = b.userData.geo;
        let gid = u.kind === 'leitung' ? b.addGeometry(p.geo) : map.get(p.geo);
        if (gid === undefined) { gid = b.addGeometry(p.geo); map.set(p.geo, gid); }
        return { b, gid, iid: b.addInstance(gid), p };
      });
    }
    const tris = uses.reduce((sum, u) => sum + parts.get(u.node).parts.reduce((q, p) => q + p.geo.index.count / 3, 0), 0);
    return { group, batches, tris };
  }
  function buildDienst(kitScene, S = null) {
    const D = WORK_DIENST, parts = kitParts(kitScene, S);
    const uses = [];
    let missing = 0;
    const use = (u) => { if (parts.has(u.node)) uses.push(u); else missing++; };
    D.stationen.forEach((st, si) => st.glieder.forEach(([node, x, z, r = 0, y = 0]) => use({ kind: 'glied', st: si, node, x, z, r, y })));
    D.leitungen.forEach((l, li) => use({ kind: 'leitung', li, node: l.node }));
    for (const u of uses) if (u.kind === 'leitung') for (const p of parts.get(u.node).parts) if (!p.geo.userData.sliced) p.geo = sliceAlong(p.geo, LEITUNG_SCHNITT);
    D.spuren.forEach((a) => use({ kind: 'spur', node: a[0], a }));
    const { group, batches, tris } = kitBatches(uses, parts, 'dienst', (m) => dienstMaterial(m, m.name === 'dienst_flach' ? S : null));
    return { group, uses, parts, batches, missing, tris, sig: '', schichten: S ? { rows: S.rows, maps: S.maps } : null };
  }

  // Hallendeko (WORK_DEKO) aus ihrem Satz, wie der Wartungsplatz je Material
  // ein BatchedMesh, aber fest in der Halle: ohne Aufzugsweg und
  // Schachtlampen, mit den Schatten der Hallenlampen wie die Einrichtung.
  // Einmal je Halle gestellt (grid: floorGrid, belegt danach auch die
  // Fläche der Deko); layDeko setzt die Matrizen je Maßstab k.
  function dekoMaterial(m, S) {
    const flat = m.name === 'dienst_flach', decal = dienstMaterial(m, flat ? S : null);
    m.userData.lift = false;
    m.customProgramCacheKey = flat ? () => `hall-v2|dienst${S ? '|schichten' : ''}` : hallKey;
    return decal;
  }
  // Weg einer Leitung der Deko im Raum ihrer Zone (m ab Bezugspunkt und
  // Boden; c, s: Drehung der Wand): aus der Buchse von über den Boden
  // (durch, sonst ein flacher Bogen) in die Buchse nach
  function dekoWeg(l, e, c, s) {
    const D = THREE.MathUtils.DEG2RAD, r = e.size.y / 2, keep = DIENST_STECKER[l.node] ?? [0, 0];
    const pt = (x, q, y) => new THREE.Vector3(x * c + q * s, y, -x * s + q * c);
    const aus = ([x, q, h, a], k) => leitungAus(pt(x, q, Math.max(0, h - r)), pt(Math.cos(a * D), -Math.sin(a * D), 0), h, keep[k] ? keep[k] * 0.4 : 0.05);
    const head = aus(l.von, 0), tail = aus(l.nach, 1).reverse();
    let mid = (l.durch ?? []).map(([x, q]) => pt(x, q, 0));
    if (!mid.length) {
      const F = head[3], E = tail[0], d = new THREE.Vector3().subVectors(E, F);
      mid = [new THREE.Vector3().lerpVectors(F, E, 0.5).add(new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(0.15))];
    }
    return [...head, ...mid, ...tail];
  }
  function buildDeko(kitScene, S, grid, floorY, stufe, plan) {
    const parts = kitParts(kitScene, S), uses = [], gone = [], frei = [], R = THREE.MathUtils.DEG2RAD;
    let missing = 0, zones = 0;
    const ext = (e, a, sc = 1) => [(Math.abs(Math.cos(a)) * e.size.x + Math.abs(Math.sin(a)) * e.size.z) * sc / 2, (Math.abs(Math.sin(a)) * e.size.x + Math.abs(Math.cos(a)) * e.size.z) * sc / 2];
    plan.zonen.forEach((zn, zi) => {
      if (zn.stufe === 'hoch' && stufe !== 'hoch') return;
      const th = DEKO_WAND[zn.wand] * R, c = Math.cos(th), s = Math.sin(th), [ax, az] = zn.at, own = [], bo = zn.boden ?? 0;
      const at = (x, z) => [ax + x * c + z * s, az - x * s + z * c];
      const gl = dekoGlieder(zn, (n) => parts.get(n)?.size);
      missing += gl.ohne;
      for (const g of gl.glieder) own.push({ kind: 'glied', zone: zi, sc: 1, ...g });
      for (const [x0, z0, x1, z1] of zn.freihalten ?? []) {
        const hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
        frei.push({ at: at(x0 + hx, z0 + hz), ex: Math.abs(c) * hx + Math.abs(s) * hz, ez: Math.abs(s) * hx + Math.abs(c) * hz });
      }
      for (const [node, x, z, edge, r = 0] of zn.spuren ?? []) {
        const e = parts.get(node);
        if (!e) { missing++; continue; }
        const a = th + r * R, sc = edge / Math.max(e.size.x, e.size.z, 1e-3), [ex, ez] = ext(e, a, sc);
        own.push({ kind: 'spur', zone: zi, node, at: at(x, z), a, y: bo + WORK_LIFT, sc, ex, ez, top: bo + WORK_LIFT });
      }
      // Was im Band des Grundrisses auf Halle oder Einrichtung stößt, fällt
      // weg; dazu, was darauf steht (seine Mitte über dem Weggefallenen)
      const hit = own.filter((q) => q.kind === 'glied' && grid && q.y < WORK_BAND[1] && q.top > WORK_BAND[0] && !grid.freeRot(q.at[0], q.at[1], q.hx, q.hz, q.a));
      const on = (q, b) => q.auf && Math.abs(q.at[0] - b.at[0]) < b.ex && Math.abs(q.at[1] - b.at[1]) < b.ez;
      for (let more = true; more;) {
        more = false;
        for (const q of own) if (!hit.includes(q) && hit.some((b) => on(q, b))) { hit.push(q); more = true; }
      }
      for (const q of hit) gone.push(`${zn.name}: ${q.node.replace(/^prop_/, '')}`);
      const keep = own.filter((q) => !hit.includes(q));
      uses.push(...keep);
      if (keep.length) zones++;
      // Leitungen von Gerät zu Gerät; fiel eines ihrer Geräte weg, fehlt sie auch
      for (const l of zn.leitungen ?? []) {
        const e = parts.get(l.node);
        if (!e) { missing++; continue; }
        const ends = [l.von, l.nach].map(([x, z]) => at(x, z));
        if (hit.some((b) => ends.some(([x, z]) => Math.abs(x - b.at[0]) < b.ex + 0.1 && Math.abs(z - b.at[1]) < b.ez + 0.1))) { gone.push(`${zn.name}: Leitung ${l.name}`); continue; }
        uses.push({ kind: 'leitung', zone: zi, node: l.node, pts: dekoWeg(l, e, c, s) });
      }
    });
    // Erst danach als belegt eintragen (die Werkstatt weicht aus): Gegen den
    // Grundriss prüft jede Zone nur Halle und Einrichtung. Ihre Stücke
    // untereinander und gegen andere Zonen prüft [17] mit der echten
    // Grundfläche. Eingetragen wird das achsparallele Rechteck samt
    // angeschnittener Zellen; daran fiel ein Regal neben einer schräg
    // stehenden Kabeltrommel der Nachbarzone samt Inhalt still weg.
    if (grid) for (const q of uses) if (q.kind === 'glied' && !q.auf) grid.fill(q.at[0], q.at[1], q.ex, q.ez);
    // Gehwege der Eingänge ebenso: Die Werkstatt stellt dort nichts hin
    if (grid) for (const f of frei) grid.fill(f.at[0], f.at[1], f.ex, f.ez);
    // und nichts auf eine Leitung (alle 0,25 m ihres Wegs eine Zelle)
    if (grid) for (const u of uses) if (u.kind === 'leitung') {
      const [ax, az] = plan.zonen[u.zone].at;
      for (let i = 0; i + 1 < u.pts.length; i++) {
        const p = u.pts[i], q = u.pts[i + 1], n = Math.ceil(p.distanceTo(q) / 0.25);
        for (let k = 0; k <= n; k++) grid.fill(ax + p.x + ((q.x - p.x) * k) / n, az + p.z + ((q.z - p.z) * k) / n, 0.1, 0.1);
      }
    }
    for (const u of uses) if (u.kind === 'leitung') for (const p of parts.get(u.node).parts) if (!p.geo.userData.sliced) p.geo = sliceAlong(p.geo, LEITUNG_SCHNITT);
    const { group, batches, tris } = kitBatches(uses, parts, 'deko', (m) => dekoMaterial(m, S));
    // Leitungen einmal gebogen, im Raum ihrer Zone (layDeko skaliert ihn)
    for (const u of uses) if (u.kind === 'leitung') {
      const e = parts.get(u.node);
      for (const id of u.ids) id.b.setGeometryAt(id.gid, bendAlong(id.p.geo, e.box, u.pts, DIENST_STECKER[u.node] ?? [0, 0], 0).geo);
    }
    // Schatten wie die Einrichtung: aus den Hallenlampen (renderHallShadows), nicht vom Schiffslicht
    for (const b of batches.values()) b.castShadow = false;
    return { group, uses, parts, batches, missing, gone, tris, zones, frei: frei.length, floorY, k: 0, plan };
  }
  // Matrizen der Deko im Modell für den Maßstab k der Halle: jedes Stück
  // um den Bezugspunkt seiner Zone auf der Wand in 1/k, also in Metern wie
  // in der Welt. Wächst die Halle um gd (HALL_GROW), rückt jede Zone mit
  // ihrem Bezugspunkt als Ganzes (dekoOff).
  const dekoV = new THREE.Vector3();
  function dekoOff(d, zone, gd, out = dekoV) {
    const G = realHall?.grow, [ax, az] = d.plan.zonen[zone].at;
    return G ? growOff(ax - G.org.x, d.floorY - G.org.y, az - G.org.z, out, gd) : out.set(0, 0, 0);
  }
  function layDeko(d, k, gd = grow.d) {
    if (d.k === k && d.gd?.equals(gd)) return;
    d.k = k;
    (d.gd ??= new THREE.Vector3()).copy(gd);
    const M = new THREE.Matrix4(), R = new THREE.Matrix4(), S0 = new THREE.Matrix4(), T0 = new THREE.Matrix4();
    for (const u of d.uses) {
      const e = d.parts.get(u.node), [ax, az] = d.plan.zonen[u.zone].at, q = dekoOff(d, u.zone, gd);
      if (u.kind === 'leitung') {
        M.makeTranslation(ax + q.x, d.floorY + q.y + (d.plan.zonen[u.zone].boden ?? 0) / k, az + q.z).multiply(S0.makeScale(1 / k, 1 / k, 1 / k));
        for (const id of u.ids) id.b.setMatrixAt(id.iid, M);
        continue;
      }
      T0.makeTranslation(-e.centre.x, -e.box.min.y, -e.centre.z);
      M.makeTranslation(ax + q.x + (u.at[0] - ax) / k, d.floorY + q.y + u.y / k, az + q.z + (u.at[1] - az) / k)
        .multiply(R.makeRotationY(u.a)).multiply(S0.makeScale(u.sc / k, 1 / k, u.sc / k)).multiply(T0);
      for (const id of u.ids) id.b.setMatrixAt(id.iid, M);
    }
    for (const b of d.batches.values()) { b.computeBoundingBox(); b.computeBoundingSphere(); }
    d.group.updateWorldMatrix(true, false);
  }
  // Grundflächen der Deko für die Crew (Weltmeter), gelegt für den Maßstab k
  // und den Zuwachs gd
  function dekoBlocks(d, k, gd) {
    return dekoBoxes(d, 0, k, gd).map((b) => ({ x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, ex: (b.max.x - b.min.x) / 2, ez: (b.max.z - b.min.z) / 2 }));
  }
  // Hüllquader der stehenden Stücke in der Welt, um m größer (Kamera, Crew),
  // so wie sie für k liegen (sonst wie sie gerade liegen)
  function dekoBoxes(d, m, k = d.k || 1, gd = d.gd ?? grow.d) {
    const out = [];
    d.group.updateWorldMatrix(true, false);
    for (const u of d.uses) {
      if (u.kind !== 'glied') continue;
      const [ax, az] = d.plan.zonen[u.zone].at, e = d.parts.get(u.node), q = dekoOff(d, u.zone, gd);
      const x = ax + q.x + (u.at[0] - ax) / k, z = az + q.z + (u.at[1] - az) / k, y = d.floorY + q.y + u.y / k;
      out.push(new THREE.Box3(new THREE.Vector3(x - u.ex / k, y, z - u.ez / k), new THREE.Vector3(x + u.ex / k, y + e.size.y / k, z + u.ez / k)).applyMatrix4(d.group.matrixWorld).expandByScalar(m));
    }
    return out;
  }

  // Plätze, Leitungen und Spuren um das Schiff (info: Maße, info.under:
  // Grundriss von unten), im Feld des Aufzugs. Je Platz die Stellen aus
  // `wo` und `sonst`, längs etwas verschoben, falls besetzt; an jeder rückt
  // er von außen an den Rumpf heran, bis er an ihn stößt (DIENST_CLEAR), und
  // bleibt an der letzten freien Stelle im Feld. Passt keine, fehlt er (die
  // Konsole sagt welcher).
  const DIENST_SHIFT = [0, 0.15, -0.15, 0.3, -0.3];
  function layDienst(d, info, k) {
    const L = realHall.liftL, o = realHall.spot, fc = [(L.from[0] + L.to[0]) / 2, (L.from[1] + L.to[1]) / 2];
    d.group.scale.setScalar(1 / k);
    d.group.position.set(fc[0], realHall.floorY + lift.y, fc[1]);
    // Die Gruppe dreht mit dem Schiff um die Feldmitte; in ihr gilt der
    // Schiffsraum (Bug +Z), die Schiffsmitte liegt dort gedreht
    d.group.rotation.y = SHIP_YAW;
    const dx = (o[0] - fc[0]) * k, dz = (o[2] - fc[1]) * k, cy = Math.cos(SHIP_YAW), sy = Math.sin(SHIP_YAW);
    const sx = dx * cy - dz * sy, sz = dx * sy + dz * cy;
    // das Feld wächst mit der Halle (HALL_GROW, Zuwachs für dieses Schiff)
    const FX = ((L.to[0] - L.from[0] + grow.to.x) * k) / 2 - DIENST_EDGE, FZ = ((L.to[1] - L.from[1] + grow.to.z) * k) / 2 - DIENST_EDGE;
    const W = info.halfW, Lh = info.len / 2, U = info.under, [CH, CV] = DIENST_CLEAR;
    const sig = `${k.toFixed(4)}|${W}|${Lh}|${info.height}|${!!U}|${grow.to.x}|${grow.to.z}`;
    // gleiche Maße, aber ein anderes Schiff (eigener Grundriss): neu stellen
    if (sig === d.sig && U === d.under) { info.dienstTop = d.top; return; }
    d.sig = sig; d.under = U;
    // frei vom Rumpf: um den Kasten (cx, cz, ex, ez) bis Höhe top
    const clear = (cx, cz, ex, ez, top) => {
      if (!U) return Math.abs(cx) - ex - CH >= W || Math.abs(cz) - ez - CH >= Lh;
      const { x0, z0, nx, nz, C, low } = U;
      const ci = Math.floor((cx - x0) / C), cj = Math.floor((cz - z0) / C);
      if (ci >= 0 && cj >= 0 && ci < nx && cj < nz && low[cj * nx + ci] < Infinity) return false;
      const i0 = Math.max(0, Math.floor((cx - ex - CH - x0) / C)), i1 = Math.min(nx - 1, Math.floor((cx + ex + CH - x0) / C));
      const j0 = Math.max(0, Math.floor((cz - ez - CH - z0) / C)), j1 = Math.min(nz - 1, Math.floor((cz + ez + CH - z0) / C));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (low[j * nx + i] < top + CV) return false;
      return true;
    };
    // Kästen eines Platzes (im Schiffsraum) an der Stelle A, Drehung th
    const M = new THREE.Matrix4(), R = new THREE.Matrix4(), T0 = new THREE.Matrix4(), S0 = new THREE.Matrix4();
    const glieder = d.uses.filter((u) => u.kind === 'glied');
    const boxes = (si, ax, az, th) => glieder.filter((u) => u.st === si).map((u) => {
      const e = d.parts.get(u.node), c = Math.cos(th), s = Math.sin(th), r = th + u.r * DEG;
      const ex = (Math.abs(Math.cos(r)) * e.size.x + Math.abs(Math.sin(r)) * e.size.z) / 2, ez = (Math.abs(Math.sin(r)) * e.size.x + Math.abs(Math.cos(r)) * e.size.z) / 2;
      return { u, x: ax + u.x * c + u.z * s, z: az - u.x * s + u.z * c, r, ex, ez, top: u.y + e.size.y };
    });
    // nur die Plätze für diese Schiffsgröße (ab/bis, größte Ausdehnung)
    const span = Math.max(info.len, 2 * W), fits = (st) => span >= (st.ab ?? 0) && span < (st.bis ?? Infinity);
    const taken = [], placed = new Map(), report = [];
    WORK_DIENST.stationen.forEach((st, si) => {
      const own = glieder.filter((u) => u.st === si);
      if (!own.length || !fits(st)) return;
      const fr = st.frei ?? 0;   // Abstand zu jedem Teil des Rumpfs, auch hoch oben
      // Ausdehnung zum Schiff hin (z im Platz, ungedreht)
      const zmin = Math.min(...boxes(si, 0, 0, 0).map((q) => q.z - q.ez));
      let best = null;
      for (const [kind, side, f0] of [st.wo, ...(st.sonst ?? [])]) {
        const th = kind === 'seite' ? (side * Math.PI) / 2 : side > 0 ? 0 : Math.PI, ox = Math.sin(th), oz = Math.cos(th);
        const reach = kind === 'seite' ? W : Lh;
        for (const df of DIENST_SHIFT) {
          const f = f0 + df, bx = kind === 'seite' ? 0 : f * W, bz = kind === 'seite' ? f * Lh : 0;
          for (let dist = reach + DIENST_OVER + CH + fr - zmin; dist >= -zmin; dist -= DIENST_STEP) {
            const ax = bx + ox * dist, az = bz + oz * dist, q = boxes(si, ax, az, th);
            if (!q.every((b) => clear(b.x, b.z, b.ex, b.ez, b.top) && (!fr || clear(b.x, b.z, b.ex + fr, b.ez + fr, Infinity)))) break;
            const inField = q.every((b) => Math.abs(b.x + sx) + b.ex <= FX && Math.abs(b.z + sz) + b.ez <= FZ);
            const free = q.every((b) => taken.every((t) => Math.abs(b.x - t.x) >= b.ex + t.ex + 0.4 || Math.abs(b.z - t.z) >= b.ez + t.ez + 0.4));
            if (inField && free) best = { q, ax, az, th, at: `${kind === 'seite' ? `Seite ${side > 0 ? '+x' : '-x'}` : side > 0 ? 'Bug' : 'Heck'} ${f.toFixed(2)}` };
          }
          if (best) break;
        }
        if (best) break;
      }
      report.push(best ? `${st.name} ${best.at}` : `${st.name} fehlt`);
      if (!best) return;
      taken.push(...best.q);
      placed.set(st.name, best);
    });
    // Für die Crew: je Platz die Grundfläche aller Stücke als Rechteck in
    // Weltmetern (die Gruppe steht im Maßstab 1/k im Modell: Meter wie dort)
    d.group.updateWorldMatrix(true, false);
    const wsc = d.group.getWorldScale(new THREE.Vector3()).x;
    d.blocks = [...placed.values()].map((p) => {
      const x0 = Math.min(...p.q.map((b) => b.x - b.ex)), x1 = Math.max(...p.q.map((b) => b.x + b.ex));
      const z0 = Math.min(...p.q.map((b) => b.z - b.ez)), z1 = Math.max(...p.q.map((b) => b.z + b.ez));
      const c = d.group.localToWorld(new THREE.Vector3((x0 + x1) / 2 + sx, 0, (z0 + z1) / 2 + sz));
      return { x: c.x, z: c.z, ex: ((x1 - x0) / 2) * wsc, ez: ((z1 - z0) / 2) * wsc };
    });
    // und wo der Rumpf tiefer als CREW_HEAD hängt (Grundriss U, sonst Kasten)
    const inv = d.group.matrixWorld.clone().invert(), hv = new THREE.Vector3();
    d.hull = (x, z) => {
      hv.set(x, 0, z).applyMatrix4(inv);
      const lx = hv.x - sx, lz = hv.z - sz;
      if (!U) return Math.abs(lx) < W && Math.abs(lz) < Lh;
      const i = Math.floor((lx - U.x0) / U.C), j = Math.floor((lz - U.z0) / U.C);
      return i >= 0 && j >= 0 && i < U.nx && j < U.nz && U.low[j * U.nx + i] < CREW_HEAD / wsc;
    };
    // Für die Crew mit Skelett (assets/hangar-crew.js): je Platz das
    // Hauptgerät (erstes Glied) mit Mitte, Drehung und Maßen in Weltmetern,
    // die Grundfläche jedes Stücks einzeln (die Rechtecke oben fassen einen
    // ganzen Platz und verdecken dessen Vorderseite) und das Feld des Aufzugs
    const toW = (x, z) => d.group.localToWorld(new THREE.Vector3(x + sx, 0, z + sz));
    d.spots = [...placed.entries()].map(([name, p]) => {
      const b = p.q[0], e = d.parts.get(b.u.node), c = toW(b.x, b.z);
      return { name, x: c.x, z: c.z, r: b.r + SHIP_YAW, sx: e.size.x * wsc, sz: e.size.z * wsc, h: (b.u.y + e.size.y) * wsc };
    });
    d.boxes = [...placed.values()].flatMap((p) => p.q.map((b) => { const c = toW(b.x, b.z); return { x: c.x, z: c.z, ex: b.ex * wsc, ez: b.ez * wsc }; }));
    const fw = toW(-sx, -sz);
    d.field = { x: fw.x, z: fw.z, ex: (FX + DIENST_EDGE) * wsc, ez: (FZ + DIENST_EDGE) * wsc };
    // Höchstes Gerät: Bei flachen Fahrzeugen (Nox 1,3 m) ist der Werkzeugschrank
    // (2,3 m) höher als das Schiff, und es fährt mit; das Schachttor wartet auf beides
    d.top = Math.max(0, ...[...placed.values()].flatMap((p) => p.q.map((b) => b.top)));
    info.dienstTop = d.top;
    // Glieder: Matrix und Sichtbarkeit
    const show = (u, on) => { for (const id of u.ids) id.b.setVisibleAt(id.iid, on); };
    for (const u of glieder) {
      const p = placed.get(WORK_DIENST.stationen[u.st].name), b = p?.q.find((q) => q.u === u);
      show(u, !!b);
      if (!b) continue;
      const e = d.parts.get(u.node);
      T0.makeTranslation(-e.centre.x, -e.box.min.y, -e.centre.z);
      M.makeTranslation(b.x + sx, u.y, b.z + sz).multiply(R.makeRotationY(b.r)).multiply(T0);
      for (const id of u.ids) id.b.setMatrixAt(id.iid, M);
    }
    // Leitungen: aus dem Anschluss am Gerät waagrecht heraus, auf den Boden,
    // in einem Bogen unter den Rumpf und dort senkrecht hinauf in ihn
    // (port: flache Stelle, nahe der genannten, eher tief)
    const port = (gx, gz, P = DIENST_PORT[0]) => {
      if (!U) return null;
      const { x0, z0, nx, nz, C, low } = U;
      let best = null;
      for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
        const y = low[j * nx + i];
        if (!(y >= P.lo && y <= P.hi)) continue;
        let a = y, b = y;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const v = low[(j + dj) * nx + i + di]; a = Math.min(a, v); b = Math.max(b, v); }
        if (!(b - a <= P.flat)) continue;
        const x = x0 + (i + 0.5) * C, z = z0 + (j + 0.5) * C, cost = Math.hypot(x - gx, z - gz) + y * P.hoch;
        if (!best || cost < best.cost) best = { x, z, y: b, cost };
      }
      return best;
    };
    let lines = 0, rolled = 0;
    for (const u of d.uses.filter((q) => q.kind === 'leitung')) {
      const l = WORK_DIENST.leitungen[u.li], [stn, lx, lz, h] = l.von, p = placed.get(stn);
      show(u, !!p);
      if (!p) continue;
      const c = Math.cos(p.th), s = Math.sin(p.th), e = d.parts.get(u.node), r = e.size.y / 2;
      const keep = DIENST_STECKER[u.node] ?? [0, 0], ins = keep.map((k) => (k ? k * 0.4 : 0.05));
      // Anschluss (Unterseite der Leitung, bendAlong) und hinaus zum Schiff (-z im Platz)
      const A = new THREE.Vector3(p.ax + lx * c + lz * s, Math.max(0, h - r), p.az - lx * s + lz * c), o = new THREE.Vector3(-s, 0, -c);
      const head = leitungAus(A, o, h, ins[0]);
      const F = head[3];
      // Anschluss am Rumpf. Ohne Grundriss oder flache Stelle bleibt die
      // Leitung eingerollt: Ein Ende lose auf dem Boden unter dem Schiff
      // war der Befund vom 22.10.2026.
      const T = port(l.nach[0] * W, l.nach[1] * Lh) ?? port(l.nach[0] * W, l.nach[1] * Lh, DIENST_PORT[1]);
      if (!T) { show(u, false); rolled++; continue; }
      const toT = new THREE.Vector3(T.x - F.x, 0, T.z - F.z).normalize();
      const tail = [new THREE.Vector3(T.x - toT.x * 0.5, 0, T.z - toT.z * 0.5), new THREE.Vector3(T.x - toT.x * 0.08, T.y * 0.2, T.z - toT.z * 0.08),
        new THREE.Vector3(T.x, T.y * 0.6, T.z), new THREE.Vector3(T.x, T.y + ins[1], T.z)];
      // dazwischen auf dem Boden, etwas durchhängend
      const E = tail[0], dir = new THREE.Vector3(E.x - F.x, 0, E.z - F.z).normalize();
      const chord = F.distanceTo(E), want = Math.min(e.size.z, chord * 1.15);
      const sag = want > chord ? Math.sqrt((3 * chord * (want - chord)) / 8) : 0, side = u.li % 2 ? 1 : -1;
      const mid = new THREE.Vector3().lerpVectors(F, E, 0.5).add(new THREE.Vector3(-dir.z * sag * side, 0, dir.x * sag * side));
      const pts = [...head, mid, ...tail].map((v) => v.add(new THREE.Vector3(sx, 0, sz)));
      for (const id of u.ids) {
        const bent = bendAlong(id.p.geo, e.box, pts, keep, 0);
        id.b.setGeometryAt(id.gid, bent.geo);
        id.b.setMatrixAt(id.iid, M.identity());
      }
      lines++;
    }
    // Spuren unter dem Schiff (Kante nach Schiffsbreite) oder an einem Platz (Kante in m)
    let spots = 0;
    for (const u of d.uses.filter((q) => q.kind === 'spur')) {
      const e = d.parts.get(u.node), a = u.a, p = typeof a[1] === 'string' ? placed.get(a[1]) : null;
      show(u, typeof a[1] !== 'string' || !!p);
      if (typeof a[1] === 'string' && !p) continue;
      let x, z, r, edge;
      if (p) {
        const c = Math.cos(p.th), sn = Math.sin(p.th);
        edge = a[4]; x = p.ax + a[2] * c + a[3] * sn + sx; z = p.az - a[2] * sn + a[3] * c + sz; r = p.th + (a[5] ?? 0) * DEG;
      } else {
        edge = THREE.MathUtils.clamp(a[3] * 2 * W, ...DIENST_SPUR); x = a[1] * W + sx; z = a[2] * Lh + sz; r = (a[4] ?? 0) * DEG;
      }
      const sc = edge / Math.max(e.size.x, e.size.z, 1e-3);
      x = THREE.MathUtils.clamp(x, edge / 2 - FX, FX - edge / 2); z = THREE.MathUtils.clamp(z, edge / 2 - FZ, FZ - edge / 2);
      T0.makeTranslation(-e.centre.x, -e.box.min.y, -e.centre.z);
      M.makeTranslation(x, WORK_LIFT, z).multiply(R.makeRotationY(r)).multiply(S0.makeScale(sc, 1, sc)).multiply(T0);
      for (const id of u.ids) id.b.setMatrixAt(id.iid, M);
      spots++;
    }
    // Ein Material, dessen Stücke alle fehlen (Gerät nur großer Schiffe),
    // kostet keinen Zeichenbefehl: das BatchedMesh geht ganz aus
    const live = new Map();
    for (const u of d.uses) for (const id of u.ids) if (id.b.getVisibleAt(id.iid)) live.set(id.b, (live.get(id.b) ?? 0) + id.p.geo.index.count / 3);
    for (const b of d.batches.values()) { b.visible = live.has(b); b.computeBoundingBox(); b.computeBoundingSphere(); }
    const tris = [...live.values()].reduce((a, v) => a + v, 0);
    shadowSig = '';
    console.info(`[hangar] Wartungsplatz bei ${span.toFixed(0)} m: ${placed.size} von ${WORK_DIENST.stationen.filter(fits).length} Plätzen (${report.join(', ')}), ${lines} Leitungen am Rumpf angeschlossen${rolled ? ` (${rolled} eingerollt, keine flache Stelle)` : ''}, ${spots} Spuren, höchstes Gerät ${d.top.toFixed(2)} m; ${live.size} von ${d.batches.size} Meshes, ${Math.round(tris)} Dreiecke${U ? `, Grundriss ${U.nx} × ${U.nz} Zellen in ${U.ms} ms` : ', ohne Grundriss (Kasten)'}${d.missing ? `, ${d.missing} ohne Knoten` : ''}`);
  }

  // Halle steht (true) oder ist gescheitert (false); das erste Schiff wartet darauf
  let hallSettled = Promise.resolve(false);
  // Die Halle ist gebaut und wird nur noch übersetzt und hochgeladen (showShip)
  let hallClosing = false;
  // Werkhalle (WERK) hinter der Westnische: die Garage aus dem Spiel
  // (garage: scene, dims aus ihrer json, buehne: Bühnendatei), gedreht und
  // gerückt in die Hallenmeter, ihre Materialien im eigenen Licht
  // (werkShader); dazu Grube, Hebebühne, Spot und der Rahmen um den Schnitt
  // in der Nischenwand (im Licht der Halle). Liegt in hallRoot (wächst mit
  // k), nicht im Modell: Die Halle kann unsichtbar werden, während die
  // Kamera in der Werkhalle ist. Verborgen wird nur das Innere (innen);
  // Rahmen und Torwand der Garage (vorn) und die Torblätter bleiben, sie
  // füllen den Durchgang von der Halle aus.
  function werkBauen(seen, garage, bodenAn) {
    const T = WERK.tuer, F = WERK.feld, GC = WERK.garage, D = garage.dims, gs = GC.s ?? 1;
    // Seitenwand für den Abfall des Lichts: Innenraum der Garage (ihr x ist hier z)
    if (D.interior?.x) werkU.vigB.value.x = Math.min(...D.interior.x.map(Math.abs)) * gs;
    const steelSrc = [...seen].find((m) => m.isMeshStandardMaterial && /mtl_metal_grey_04$/.test(m.name)) ?? null;
    const used = [];
    const werkMat = (m, flags) => {
      Object.assign(m.userData, { werk: true }, flags);
      m.envMap = envRT.texture; m.envMapIntensity = 1;
      m.onBeforeCompile = werkShader(m);
      m.customProgramCacheKey = werkKey(m);
      unifyMaps(m);
      used.push(m);
      return m;
    };
    // Garagenmaterial: wie die Halle gedämpft (Lackschichten weiß), Metall
    // begrenzt, Rauheit aus der Karte; Leuchtflächen leuchten mit ihrem Band
    // boden: Stück am Boden (WERK_BODEN). Dort heißt „light“ im Namen meist
    // hell (panels_light_matte, grey_light, light_portable): Rollbrett und
    // Stativ leuchteten weiß. Nur glow und screen leuchten, und die Farbe
    // hebt WERK_BODEN_TON (sie stehen im Abfall zu den Wänden, unter dem Vorbau)
    const garMat = (src, foot, pit, boden = false) => {
      const m = src.clone();
      m.name = `werk:${src.name}`;
      if (!m.transparent && !m.emissiveMap && m.color) m.color.multiplyScalar(/white|plastic/i.test(m.name) ? 0.62 : 0.85);
      if (m.metalness > 0.4) m.metalness = 0.4;
      if (m.roughnessMap) m.roughness = Math.max(m.roughness, 1);
      else m.roughness = Math.max(m.roughness, 0.55);
      const glow = ((boden ? /glow|screen/i : /light|glow|screen/i).test(src.name) && !/glass/i.test(src.name) && !!(m.emissiveMap || m.map)) || !!src.emissiveMap;
      if (boden && !glow && !m.transparent && m.color) m.color.multiplyScalar(WERK_BODEN_TON);
      if (glow) { m.emissive.set(0xffffff); m.emissiveMap = m.emissiveMap || m.map; m.emissiveIntensity = 4; }
      for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = maxAniso;
      return werkMat(m, { werkFoot: foot, werkPit: pit, werkGlow: glow });
    };
    // Dasselbe im Licht der Halle: für alles, was man von der Halle aus im
    // Durchgang sieht (Tor, Stirn der Garage), solange das Tor offen ist
    // oder die Kamera in der Halle. Sonst stünde das Tor im Restlicht der
    // dunklen Werkhalle schwarz in der hellen Nische.
    const hallMats = [];
    const garHall = (w) => {
      const m = w.clone();
      m.name = w.name.replace(/^werk:/, 'werk-halle:');
      m.userData = { cut: false, hgShade: false, lift: false, boxUv: null, noTile: false, werkHall: true };
      m.vertexColors = false;
      if (m.emissiveIntensity > 0 && w.userData.werkGlow) m.emissiveIntensity = 2;
      m.onBeforeCompile = hallShader(m);
      m.customProgramCacheKey = () => 'hall-v2|werk';
      unifyMaps(m);
      hallMats.push(m); used.push(m);
      return m;
    };
    const hallOf = new Map();
    const twoLit = (o) => {
      const w = o.material, hm = [].concat(w).map((x) => hallOf.get(x) ?? hallOf.set(x, garHall(x)).get(x));
      o.userData.werkSets = [Array.isArray(w) ? hm : hm[0], w];
      o.material = o.userData.werkSets[0];
    };
    const group = new THREE.Group();
    group.name = 'werk';
    const raum = new THREE.Group();
    raum.name = 'werk:raum';
    group.add(raum);
    // Garage: z -> -x, x -> z (Drehung um y), Torebene auf GC.x, Boden auf 0, mal gs
    const gar = garage.scene;
    gar.name = 'werk:garage';
    gar.rotation.y = -Math.PI / 2;
    gar.scale.setScalar(gs);
    gar.position.set(GC.x, -(D.floorY ?? 0) * gs, 0);
    group.add(gar);
    gar.updateMatrixWorld(true);
    const toGar = new THREE.Matrix4().copy(gar.matrixWorld).invert(), rel = new THREE.Matrix4(), v = new THREE.Vector3();
    const mats = new Map(), innen = [], vorn = [];
    const leaves = [];
    for (const name of D.gate?.nodes ?? []) {
      const n = gar.getObjectByName(name);
      if (!n) continue;
      leaves.push({ node: n, y0: n.position.y, open: D.gate.motion?.open?.dy?.[name], close: D.gate.motion?.close?.dy?.[name] });
    }
    const isLeaf = (o) => leaves.some((l) => l.node === o || l.node.getObjectById(o.id));
    let tris = 0, split = 0;
    const meshes = [], uses = new Map();
    gar.traverse((o) => { if (o.isMesh) { meshes.push(o); uses.set(o.geometry, (uses.get(o.geometry) ?? 0) + 1); } });
    // COLOR_0 des Spiels: Grau mit vollem Umfang ist Abdunklung (wie in der
    // Halle), alles andere (Boden bis 0,16, Masken mit Farbe) wäre als
    // Vertexfarbe schwarz oder bunt und wird weiß
    let vcGrau = 0, vcWeiss = 0;
    const vcDone = new WeakSet();
    const vcFix = (g) => {
      const c = g.attributes.color;
      if (!c || vcDone.has(g)) return;
      vcDone.add(g);
      let mx = 0, bunt = false;
      for (let i = 0; i < c.count; i++) {
        const r = c.getX(i), gg = c.getY(i), b = c.getZ(i);
        mx = Math.max(mx, r);
        if (Math.abs(r - gg) > 0.02 || Math.abs(r - b) > 0.02) { bunt = true; break; }
      }
      if (!bunt && mx >= 0.6) { vcGrau++; return; }
      g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(c.count * c.itemSize).fill(255), c.itemSize, true));
      vcWeiss++;
    };
    for (const o of meshes) {
      vcFix(o.geometry);
      const src = [].concat(o.material);
      const lit = src.map((m) => {
        const key = `${m.uuid}|${isLeaf(o) ? 'tor' : 'raum'}`;
        if (!mats.has(key)) mats.set(key, garMat(m, isLeaf(o) ? null : 'floor', !isLeaf(o)));
        return mats.get(key);
      });
      o.material = Array.isArray(o.material) ? lit : lit[0];
      o.castShadow = false; o.receiveShadow = false;
      const g = o.geometry, idx = g.index;
      tris += (idx ? idx.count : g.attributes.position.count) / 3;
      if (isLeaf(o)) { vorn.push(o); twoLit(o); continue; }
      // vorn/innen: Dreiecke ganz vor GC.vorn (Garagen-z) bleiben stehen
      if (!idx || g.groups.length > 1) { innen.push(o); continue; }
      rel.multiplyMatrices(toGar, o.matrixWorld);
      const P = g.attributes.position, zOf = new Float32Array(P.count);
      for (let i = 0; i < P.count; i++) zOf[i] = v.fromBufferAttribute(P, i).applyMatrix4(rel).z;
      const front = [], back = [];
      for (let t = 0; t < idx.count; t += 3) {
        const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
        (zOf[a] < GC.vorn && zOf[b] < GC.vorn && zOf[c] < GC.vorn ? front : back).push(a, b, c);
      }
      if (!front.length) { innen.push(o); continue; }
      if (!back.length) { vorn.push(o); twoLit(o); continue; }
      // geteiltes Netz (gleiche Leuchtkörper): nicht schneiden, das Exemplar bleibt innen
      if (uses.get(g) > 1) { innen.push(o); continue; }
      const gf = new THREE.BufferGeometry();
      for (const [k, at] of Object.entries(g.attributes)) gf.setAttribute(k, at);
      gf.setIndex(front);
      g.setIndex(back);
      g.computeBoundingSphere(); g.computeBoundingBox(); gf.computeBoundingSphere(); gf.computeBoundingBox();
      const f = new THREE.Mesh(gf, o.material);
      f.name = `${o.name}:vorn`;
      f.position.copy(o.position); f.quaternion.copy(o.quaternion); f.scale.copy(o.scale);
      f.castShadow = false; f.receiveShadow = false;
      o.parent.add(f);
      twoLit(f);
      innen.push(o); vorn.push(f);
      split++;
    }
    // Grube, Warnband (im Licht der Werkhalle, Material der Garage für die Wände)
    const metalSrc = [...mats.values()].find((m) => /metal_a/i.test(m.name)) ?? null;
    const grube = werkMat(metalSrc ? metalSrc.clone() : new THREE.MeshStandardMaterial({ color: 0x3a3e44, roughness: 0.8 }), { werkFoot: null, werkPit: false, werkGlow: false });
    grube.name = 'werk:grube'; grube.color.multiplyScalar(0.6); grube.emissive?.set(0); grube.emissiveIntensity = 0;
    const hazard = hazardTexture();
    hazard.repeat.set(1, 1);
    const warn = werkMat(new THREE.MeshStandardMaterial({ map: hazard, roughness: 0.6, metalness: 0.1 }), { werkFoot: 'floor', werkPit: false, werkGlow: false });
    warn.name = 'werk:warn';
    const hx0 = F.x - F.hx, hx1 = F.x + F.hx, hz0 = F.z - F.hz, hz1 = F.z + F.hz, rw = F.rand, Dp = F.tief, yW = 0.004;
    const B = werkBaukasten({ grube: 2, rahmen: 2 });
    B.quad('grube', [hx0, -Dp, hz1], [hx0, -Dp, hz0], [hx0, 0, hz0], [hx0, 0, hz1], [1, 0, 0]);
    B.quad('grube', [hx1, -Dp, hz0], [hx1, -Dp, hz1], [hx1, 0, hz1], [hx1, 0, hz0], [-1, 0, 0]);
    B.quad('grube', [hx0, -Dp, hz0], [hx1, -Dp, hz0], [hx1, 0, hz0], [hx0, 0, hz0], [0, 0, 1]);
    B.quad('grube', [hx1, -Dp, hz1], [hx0, -Dp, hz1], [hx0, 0, hz1], [hx1, 0, hz1], [0, 0, -1]);
    B.quad('grube', [hx0, -Dp, hz1], [hx1, -Dp, hz1], [hx1, -Dp, hz0], [hx0, -Dp, hz0], [0, 1, 0]);
    // Rahmen um den Schnitt in der Nischenwand, von der Garage bis vor die Wand, im Licht der Halle
    // Ist das Tor mal gs größer als der Durchgang, reicht der Rahmen bis zur
    // Torebene, und die Blende deckt den Rand dazwischen (werkBlende)
    const gw = (D.gate?.width ?? 0) * gs, gh = (D.gate?.height ?? 0) * gs, blende = gw > T.b + 2 * T.rahmen + 0.01;
    const fr = T.rahmen, fx0 = blende ? GC.x : T.x - T.tief + 0.75, fx1 = T.x + T.vor;
    if (blende) werkBlende(B, 'grube', GC.x - 0.01, gw / 2 + 0.15, gh + 0.15, T.b / 2 + fr, T.h + fr);
    B.box('rahmen', [fx0, 0, T.b / 2], [fx1, T.h + fr, T.b / 2 + fr], 'XzY');
    B.box('rahmen', [fx0, 0, -T.b / 2 - fr], [fx1, T.h + fr, -T.b / 2], 'XZY');
    B.box('rahmen', [fx0, T.h, -T.b / 2 - fr], [fx1, T.h + fr, T.b / 2 + fr], 'XyY');
    const rahmen = steelSrc ? steelSrc.clone() : new THREE.MeshStandardMaterial({ color: 0x6a6e74 });
    rahmen.name = `werk-rahmen:${steelSrc?.name ?? 'grau'}`;
    rahmen.userData = { ...steelSrc?.userData, cut: false, hgShade: false, lift: false, boxUv: null, noTile: false };
    rahmen.vertexColors = false;
    rahmen.onBeforeCompile = hallShader(rahmen);
    rahmen.customProgramCacheKey = hallKey;
    unifyMaps(rahmen);
    used.push(rahmen);
    const mesh = (geo, mat, parent) => {
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = false; m.castShadow = false;
      m.name = mat.name;
      parent.add(m);
      tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
      return m;
    };
    mesh(B.geometry('grube'), grube, raum);
    vorn.push(mesh(B.geometry('rahmen'), rahmen, group));
    const warnGeo = new THREE.BufferGeometry();
    {
      // Warnband um die Öffnung, je Seite eigene Texturkoordinaten (Streifen längs)
      const P = [], N = [], U = [], I = [];
      const band = (a, b, c, d, len) => {
        const o = P.length / 3;
        for (const q of [a, b, c, d]) { P.push(...q); N.push(0, 1, 0); }
        U.push(0, 0, len / (8 * rw), 0, len / (8 * rw), 1, 0, 1);
        I.push(o, o + 1, o + 2, o, o + 2, o + 3);
      };
      const L = hx1 - hx0 + 2 * rw, Wd = hz1 - hz0 + 2 * rw;
      band([hx0 - rw, yW, hz1 + rw], [hx1 + rw, yW, hz1 + rw], [hx1 + rw, yW, hz1], [hx0 - rw, yW, hz1], L);
      band([hx1 + rw, yW, hz0 - rw], [hx0 - rw, yW, hz0 - rw], [hx0 - rw, yW, hz0], [hx1 + rw, yW, hz0], L);
      band([hx1 + rw, yW, hz1], [hx1 + rw, yW, hz0], [hx1, yW, hz0], [hx1, yW, hz1], Wd - 2 * rw);
      band([hx0 - rw, yW, hz0], [hx0 - rw, yW, hz1], [hx0, yW, hz1], [hx0, yW, hz0], Wd - 2 * rw);
      warnGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      warnGeo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      warnGeo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      warnGeo.setIndex(I);
    }
    mesh(warnGeo, warn, raum);
    // Hebebühne: die Plattform des Lastenaufzugs aus dem Spiel, auf das Feld gebracht
    const pad = new THREE.Group();
    pad.name = 'werk:buehne';
    const padSrc = garage.buehne?.getObjectByName(F.buehne) ?? null;
    let padS = 0;
    if (padSrc) {
      // Drehung des Knotens bleibt (Achsen des Exports), nur Lage und Maßstab neu
      const n = padSrc.clone(true), p = new THREE.Group();
      n.position.set(0, 0, 0);
      p.add(n);
      p.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(p), sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
      padS = Math.min((2 * F.hx - 0.06) / sz.x, (2 * F.hz - 0.06) / sz.z);
      p.scale.setScalar(padS);
      p.position.set(F.x - c.x * padS, -bb.max.y * padS, F.z - c.z * padS);
      const pm = new Map();
      p.traverse((o) => {
        if (!o.isMesh) return;
        vcFix(o.geometry);
        const mm = [].concat(o.material).map((m) => pm.get(m) ?? pm.set(m, garMat(m, 'pad', false)).get(m));
        o.material = Array.isArray(o.material) ? mm : mm[0];
        o.castShadow = false; o.receiveShadow = false;
        tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      });
      pad.add(p);
    }
    raum.add(pad);
    // Spot über der Bühne an einer Stange von der Decke
    const spotMat = new THREE.MeshBasicMaterial({ color: 0x101214 });
    spotMat.name = 'werk:spot';
    const ceil = Math.max(WERK.spot.y + 0.9, ((D.ceiling?.median ?? 7.8) - (D.floorY ?? 0)) * gs);
    {
      const bk = werkBaukasten({ grube: 2 });
      bk.box('grube', [F.x - 0.45, WERK.spot.y, F.z - 0.45], [F.x + 0.45, WERK.spot.y + 0.75, F.z + 0.45], 'xXyzZ');
      bk.box('grube', [F.x - 0.06, WERK.spot.y + 0.75, F.z - 0.06], [F.x + 0.06, ceil, F.z + 0.06], 'xXzZ');
      mesh(bk.geometry('grube'), grube, raum);
      const bl = werkBaukasten({});
      bl.box('l', [F.x - 0.36, WERK.spot.y - 0.02, F.z - 0.36], [F.x + 0.36, WERK.spot.y, F.z + 0.36], 'y');
      mesh(bl.geometry('l'), spotMat, raum);
    }
    // Lichtkegel des Spots im Raum: additiv, außen und zur Spitze weich
    const beamU = { hgBeam: { value: 0 } };
    const beam = (() => {
      const h = WERK.spot.y - 0.05, r = Math.tan(WERK.spot.aussen * 0.62 * DEG) * h;
      const geo = new THREE.CylinderGeometry(0.3, r, h, 40, 1, true);
      geo.translate(F.x, h / 2, F.z);
      const m = new THREE.ShaderMaterial({
        uniforms: beamU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `varying vec3 vN, vV;
varying float vT;
void main() {
	vec4 wp = modelMatrix * vec4( position, 1.0 );
	vT = clamp( 1.0 - ( position.y ) / ${h.toFixed(2)}, 0.0, 1.0 );
	vN = normalize( mat3( modelMatrix ) * normal ); vV = cameraPosition - wp.xyz;
	gl_Position = projectionMatrix * viewMatrix * wp;
}`,
        fragmentShader: `uniform float hgBeam;
varying vec3 vN, vV;
varying float vT;
void main() {
	float f = abs( dot( normalize( vN ), normalize( vV ) ) );
	float a = f * f * smoothstep( 0.0, 0.15, vT ) * ( 1.0 - vT * 0.65 ) * hgBeam;
	gl_FragColor = vec4( vec3( 1.0, 0.93, 0.8 ) * a * 0.04, 1.0 );
}`,
      });
      const b = new THREE.Mesh(geo, m);
      b.name = 'werk:kegel'; b.frustumCulled = false; b.renderOrder = 4; b.visible = false;
      raum.add(b);
      return b;
    })();
    // Leitungen unter der Decke (WERK_DECKE) und Arbeitsplätze am Boden
    // (WERK_BODEN): je Material eine Geometrie aus allen Plätzen, im Licht
    // der Werkhalle wie die Garage. Beide aus einem Satz (werkdecke.glb).
    let decke = null, boden = null;
    if (garage.decke) {
      const src = new Map(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), eins = new THREE.Vector3(1, 1, 1);
      garage.decke.traverse((o) => { if (o.name.startsWith('prop_') && !src.has(o.name)) src.set(o.name, o); });
      const dm = new Map(), dmB = new Map();
      // plaetze: [node, x, y, z, r]; lage(bb, y) setzt den Knoten auf die Höhe (Ober- oder Unterkante)
      const packe = (plaetze, lage, name, je) => {
        const boden = name === 'boden', mm = boden ? dmB : dm;
        const parts = new Map(), fehlt = new Set();
        let n = 0;
        for (const p of plaetze) {
          const [node, x, y, z, r] = p, o = src.get(node);
          if (!o) { fehlt.add(node); continue; }
          o.updateMatrixWorld(true);
          const bb = new THREE.Box3().setFromObject(o);
          M.compose(new THREE.Vector3(x, lage(bb, y), z), q.setFromAxisAngle(up, r * DEG), eins);
          o.traverse((c) => {
            if (!c.isMesh) return;
            let mat = mm.get(c.material);
            if (!mat) {
              mat = garMat(c.material, null, false, boden);
              const ton = boden ? null : WERK_DECKE_TON.find(([re]) => re.test(mat.name));
              if (ton && mat.color) mat.color.multiplyScalar(ton[1]);
              mm.set(c.material, mat);
            }
            const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
            for (const k of Object.keys(g.attributes)) if (!/^(position|normal|uv)$/.test(k)) g.deleteAttribute(k);
            g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(M, c.matrixWorld));
            (parts.get(mat) ?? parts.set(mat, []).get(mat)).push(g);
          });
          je?.(p, bb);
          n++;
        }
        const st = { stuecke: n, fehlt: [...fehlt], netze: 0, tris: 0 };
        for (const [mat, gs] of parts) {
          const out = werkVerbinde(gs);
          const m = mesh(out, mat, raum);
          m.name = `werk:${name}:${mat.name}`;
          st.netze++; st.tris += out.attributes.position.count / 3;
        }
        return st;
      };
      decke = packe(werkDeckePlaetze(WERK_DECKE), (bb, top) => top - bb.max.y, 'decke');
      if (bodenAn) {
        // Kontaktschatten unter jedem Stück am Boden: Die Werkhalle wirft
        // keine Schatten, ohne sie schwebten Schrank und Fässer über dem
        // Boden. Ein weiches Rechteck je Grundfläche, 12 cm darüber hinaus.
        const sch = { pos: [], uv: [] };
        werkBodenHuellen.length = 0;
        let zone = null;
        const plaetze = WERK_BODEN.zonen.flatMap((zn) => zn.glieder.map((g) => [...g, zn.name]));
        boden = packe(plaetze, (bb, unten) => unten - bb.min.y, 'boden', ([, x, unten, z, r, zn], bb) => {
          const hx = (bb.max.x - bb.min.x) / 2, hz = (bb.max.z - bb.min.z) / 2, c = Math.cos(r * DEG), s = Math.sin(r * DEG);
          // achsparallele Hülle der Zone (für keepWerk und panAllowed)
          const ex = Math.abs(c) * hx + Math.abs(s) * hz, ez = Math.abs(s) * hx + Math.abs(c) * hz, top = unten + bb.max.y - bb.min.y;
          if (zone?.name !== zn) werkBodenHuellen.push(zone = { name: zn, h: [Infinity, -Infinity, -Infinity, Infinity, -Infinity] });
          const H = zone.h;
          H[0] = Math.min(H[0], x - ex); H[1] = Math.max(H[1], x + ex); H[2] = Math.max(H[2], top); H[3] = Math.min(H[3], z - ez); H[4] = Math.max(H[4], z + ez);
          if (unten > 0.05) return;
          const a = hx + 0.12, b = hz + 0.12, y = unten + 0.004;
          // Ecken im Rahmen des Stücks, gedreht wie makeRotationY(r): (u, v) -> (u c + v s, -u s + v c)
          const P = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => [x + u * c + v * s, y, z - u * s + v * c]);
          for (const i of [0, 2, 1, 0, 3, 2]) { sch.pos.push(...P[i]); sch.uv.push(i === 1 || i === 2 ? 1 : 0, i >= 2 ? 1 : 0); }
        });
        if (sch.pos.length) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(sch.pos, 3));
          g.setAttribute('uv', new THREE.Float32BufferAttribute(sch.uv, 2));
          g.computeBoundingBox(); g.computeBoundingSphere();
          const m = mesh(g, new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: werkSchattenKarte(), transparent: true, opacity: WERK_BODEN_SCHATTEN, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), raum);
          m.name = 'werk:boden:schatten';
          m.renderOrder = 1;
          boden.schatten = sch.pos.length / 18;
        }
      }
    }
    // Leuchten: Leuchtkörper aus der json je Band (hinten zuerst), höchstens WK_JE
    const toH = (p) => [GC.x - p[2] * gs, (p[1] - (D.floorY ?? 0)) * gs, p[0] * gs];
    const picked = WERK.reihen.map(() => []);
    for (const f of D.fixtures ?? []) {
      if (!WERK.lampen.netze.includes(f.mesh) || f.pos[1] < WERK.lampen.ab) continue;
      const i = WERK.reihen.findIndex(([z0, z1]) => f.pos[2] >= z0 && f.pos[2] < z1);
      if (i >= 0) picked[i].push(toH(f.pos));
    }
    let lamps = 0;
    picked.forEach((ps, i) => {
      if (!ps.length) return;
      if (WK_JE === 1) {
        const c = ps.reduce((a, p) => a.map((x, j) => x + p[j] / ps.length), [0, 0, 0]);
        werkLamp(i, [c[0], c[1] - 0.3, 0], 22 * gs);
        lamps++;
        return;
      }
      // Reichweite wie vor den Stufen (damals knapp zwei der fünf Bänder): Das volle Licht bleibt, wie es war
      ps.slice(0, WK_JE).forEach((p, j) => { werkLamp(i * WK_JE + j, [p[0], p[1] - 0.3, p[2]], 15 * gs); lamps++; });
    });
    const rowLamps = picked.map((ps) => Math.min(WK_JE, ps.length));
    // Lampen der Arbeitsplätze: nur für Zonen, deren Stücke stehen
    const bodenLicht = Array.from({ length: WK_ZONE_N }, (_, z) => {
      const ort = WERK_BODEN_LICHT.orte[WERK_BODEN.zonen[z].name];
      const an = !!(boden && ort && werkBodenHuellen.some((h) => h.name === WERK_BODEN.zonen[z].name));
      werkLamp(WK_ROW_N + z, an ? [ort[0], WERK_BODEN_LICHT.hoehe, ort[1]] : [0, 1e4, 0], WERK_BODEN_LICHT.reichweite);
      return an;
    });
    werkLamp(WK_SPOT, [F.x, WERK.spot.y - 0.05, F.z], 24, [0, -1, 0], WERK.spot.innen, WERK.spot.aussen);
    werkLamp(WK_SPILL, [T.x + 2.2, 2.6, 0], 30, [-1, -0.1, 0], 30, 72);
    hallDoor.value.set(T.x, T.b / 2, T.h, 1);
    return {
      group, raum, innen, vorn, pad, padS, leaves, spotMat, beam, beamU, mats: used, hallMats, vornLit: 0, vcGrau, vcWeiss, tris: Math.round(tris), split, lamps, rowLamps, decke, boden, bodenLicht,
      gateSec: D.gate?.motion?.open?.seconds ?? 6.667, gateT: D.gate?.motion?.open?.t ?? [],
      // Tor (v: offen 0..1, dir: +1 auf, -1 zu) und Bühne (v: Höhe in
      // Hallenmetern, 0 oben), beide unten (werkMove); Reihen und Spot
      // (lampAt): Ziel an/aus ab t
      tor: { v: 0, from: 0, to: 0, t0: 0, dur: 0, wait: [] },
      buehne: { v: WERK_PAD_DOWN, from: 0, to: 0, t0: 0, dur: 0, wait: [] },
      rows: WERK.reihen.map(() => ({ to: 0, t: -1e9, from: 0 })),
      spot: { to: 0, t: -1e9, from: 0 },
      innenShown: true,
    };
  }

  function loadRealHall(h) {
    // Möbel als eigene Datei (am Rechner neben der leichteren Stufe), parallel
    // zur Halle; scheitert sie, steht die Halle ohne. Am Telefon steht hier
    // die Telefon-Datei: nur Ergänzung und Füllung, dieselben Knoten.
    const furnReady = h.furniture?.url
      ? fetchGltf(h.furniture.url, 'furniture', h.furniture.bytes || 4e6).then((g) => g.scene, (e) => {
        console.warn('[hangar] Einrichtung nicht geladen', e);
        prog.delete('furniture');
        return null;
      })
      : Promise.resolve(null);
    // Schachtbausatz (HALL_SHAFT) mit Lampenliste, parallel; ohne ihn fährt
    // das Feld wie bisher ins Dunkle
    const shaftReady = h.lift?.url && h.lift.json && HALL_SHAFT[h.id] && HALL_LIFT[h.id]
      ? Promise.all([
        fetchGltf(h.lift.url, 'lift', h.lift.bytes || 4e5),
        lebt(fetch(h.lift.json).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${h.lift.json}: ${r.status}`))))),
      ]).then(([g, info]) => ({ kit: g.scene, info }), (e) => {
        console.warn('[hangar] Schacht nicht geladen', e);
        prog.delete('lift');
        return null;
      })
      : Promise.resolve(null);
    // Schachttor (buildGate) mit seinen Bahnen, parallel; ohne es oder ohne
    // Fahrt (reduceMotion) bleibt der Schacht beim Wechsel offen wie bisher
    const G0 = h.lift?.gate;
    const gateReady = G0?.url && G0.json && !reduceMotion
      ? Promise.all([
        fetchGltf(G0.url, 'gate', G0.bytes || 7e5),
        lebt(fetch(G0.json).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${G0.json}: ${r.status}`))))),
      ]).then(([g, info]) => ({ scene: g.scene, info }), (e) => {
        console.warn('[hangar] Schachttor nicht geladen', e);
        prog.delete('gate');
        return null;
      })
      : Promise.resolve(null);
    // Eigener Aufzug einer Halle in fester Größe (ownLift): Bahnen und Maße
    // von Bodentor und Plattform, die Teile ihres Modells sind; ohne die
    // Datei steht das Schiff auf dem geschlossenen Tor wie bisher
    const ownReady = h.aufzug && HALL_FEST[h.id]
      ? lebt(fetch(h.aufzug).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${h.aufzug}: ${r.status}`))))).catch((e) => {
        console.warn('[hangar] Aufzug der Halle nicht geladen', e);
        return null;
      })
      : Promise.resolve(null);
    // Fester Rand um die Öffnung (buildRand), parallel; ohne ihn bleibt der
    // Hallenboden bis an das Feld
    const R0 = h.lift?.rand;
    const randReady = R0?.url && R0.json
      ? Promise.all([
        fetchGltf(R0.url, 'rand', R0.bytes || 7e5),
        lebt(fetch(R0.json).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${R0.json}: ${r.status}`))))),
      ]).then(([g, info]) => ({ scene: g.scene, info }), (e) => {
        console.warn('[hangar] Rand nicht geladen', e);
        prog.delete('rand');
        return null;
      })
      : Promise.resolve(null);
    // Werkstatt (placeWorkshop), parallel; am Telefon und auf niedrig nur die
    // Bodendatei, ohne sie steht die Halle wie bisher
    const WB = WORK_BUDGET[SMALL ? 'niedrig' : Q0] ?? WORK_BUDGET.niedrig, W = h.workshop;
    const workReady = W?.url && W.json
      ? Promise.all([
        WB.props > 0 ? fetchGltf(W.url, 'workshop', W.bytes || 6e6).then((g) => g.scene) : null,
        W.boden?.url && WB.decals > 0 ? fetchGltf(W.boden.url, 'workshop-floor', W.boden.bytes || 2e6).then((g) => g.scene) : null,
        lebt(fetch(W.json).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${W.json}: ${r.status}`))))),
      ]).then(([props, boden, info]) => ({ scenes: [props, boden], info }), (e) => {
        console.warn('[hangar] Werkstatt nicht geladen', e);
        prog.delete('workshop'); prog.delete('workshop-floor');
        return null;
      })
      : Promise.resolve(null);
    // Gerätesatz für den Wartungsplatz am Schiff, wo die Stufe Requisiten hat
    // (in der Halle von Revel & York aus ihrer Werkstatt, in einer Halle
    // fester Größe aus ihrer eigenen Zeile: dienstSatz)
    const DS = dienstSatz(h);
    const dienstReady = DS?.url && WB.props > 0
      ? fetchGltf(DS.url, 'dienst', DS.bytes || 3.5e6).then(async (g) => ({ scene: g.scene, schichten: await dienstSchichten(g.asset?.extras?.dienst?.schichten, DS.url) }), (e) => {
        console.warn('[hangar] Wartungsplatz nicht geladen', e);
        prog.delete('dienst');
        return null;
      })
      : Promise.resolve(null);
    // Satz der Hallendeko (WORK_DEKO), nur für die Halle, deren Koordinaten er trägt
    // Werkhalle (WERK): Garage aus dem Spiel, ihre Maße und die Bühnendatei, nur für die Halle des Blocks
    const werkReady = WERK.halle === h.id && HALL_LIFT[h.id] && h.werk?.url && h.werk.json && h.werk.id === WERK.garage.id
      ? Promise.all([
        fetchGltf(h.werk.url, 'werk', h.werk.bytes || 3.2e6),
        lebt(fetch(h.werk.json).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${h.werk.json}: ${r.status}`))))),
        h.werk.buehne?.url ? fetchGltf(h.werk.buehne.url, 'buehne', h.werk.buehne.bytes || 5e5) : null,
        // Leitungen unter der Decke (WERK_DECKE); ohne sie bleibt die Decke leer
        h.werk.decke?.url ? fetchGltf(h.werk.decke.url, 'werkdecke', h.werk.decke.bytes || 1e6).catch((e) => {
          console.warn('[hangar] Decke der Werkhalle nicht geladen', e);
          prog.delete('werkdecke');
          return null;
        }) : null,
      ]).then(([g, dims, b, d]) => ({ scene: g.scene, dims, buehne: b?.scene ?? null, decke: d?.scene ?? null }), (e) => {
        console.warn('[hangar] Werkhalle nicht geladen', e);
        prog.delete('werk'); prog.delete('buehne'); prog.delete('werkdecke');
        return null;
      })
      : Promise.resolve(null);
    // (WORK_DEKO), in einer Halle fester Größe der ihre (WORK_DEKO_FEST, Satz aus h.deko)
    const DK = HALL_LIFT[h.id] ? W?.deko : HALL_FEST[h.id] ? h.deko : null, dekoP = dekoPlan(h.id);
    const dekoReady = DK?.url && WB.props > 0 && dekoP
      ? fetchGltf(DK.url, 'deko', DK.bytes || 4e6).then(async (g) => ({ scene: g.scene, schichten: await dienstSchichten(g.asset?.extras?.deko?.schichten, DK.url) }), (e) => {
        console.warn('[hangar] Hallendeko nicht geladen', e);
        prog.delete('deko');
        return null;
      })
      : Promise.resolve(null);
    hallTex.start(h.url);
    hallSettled = fetchGltf(h.url, 'hall', h.bytes || 1.1e7).then(async (gltf) => {
      const model = gltf.scene;
      const c = h.room.center, o = hallSpot(h), O = hallOrigin(h);
      model.position.set(-o[0], -c[1], -o[2]);
      // Der begehbare Boden liegt im Modell nicht auf 0 (beim Deluxe-Hangar
      // knapp 1 m darüber) — sonst versinken Schiff, Gerät und Crew darin.
      // Die Höhe misst der Build (floor im Manifest); fehlt sie, wird hier
      // senkrecht nach unten gelotet (kostet bei 700 000 Dreiecken spürbar).
      model.updateMatrixWorld(true);
      let floorY = c[1];
      if (O) {
        model.position.y = -O[1];
        floorY = O[1];
      } else {
        const rc = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), ys = [];
        for (const [x, z] of [[0, 0], [6, 4], [-6, -4], [4, -8], [-8, 6], [10, 10], [-10, -10]]) {
          rc.set(new THREE.Vector3(x, 3, z), down);
          const hit = rc.intersectObject(model, true)[0];
          if (hit) ys.push(hit.point.y);
        }
        if (ys.length >= 3) {
          ys.sort((p, q) => p - q);
          model.position.y -= ys[Math.floor(ys.length / 2)];
          floorY += ys[Math.floor(ys.length / 2)];
        }
      }
      // Einrichtung in Originalgröße: Für große Schiffe wächst die Halle mit,
      // Kisten und Spinde sollen es nicht. Der Build stellt jedes Möbel als
      // eigenen Knoten mit Bezugspunkt (extras.anchor), in der vollen Stufe
      // oder als eigene Datei (h.furniture). Nach dem Schnitt legt
      // mergeFurniture sie je Material zusammen; scaleWorld hält sie mit
      // scaleFurniture bei 1/k.
      const furn = [];
      model.traverse((n) => { if (Array.isArray(n.userData?.anchor)) furn.push(n); });
      // In Häppchen (siehe slicer): Die Halle hängt erst nach prepare() in
      // der Szene, zwischendurch zeichnet also nichts eine halb fertige.
      const pause = slicer(12, rast);
      await rast();
      const t0 = performance.now();
      for (const r of await dropHallParts(model, HALL_DROP[h.id], pause)) {
        const ms = Math.round(performance.now() - t0);
        if (r.tris) console.info(`[hangar] Halle: ${r.tris} Dreiecke in ${r.parts} Teilen entfernt (${r.why.split(' (')[0]}), ${ms} ms`);
        else console.warn(`[hangar] Halle: Ausnahme trifft nichts mehr: ${r.why}`);
      }
      // Werkhalle (WERK) hinter der Westnische: das Logo rückt über den Durchgang
      const garage = await werkReady;
      const werkHier = !!garage;
      if (werkHier) {
        const lg = werkLogo(model, o, floorY);
        if (lg) console.info(`[hangar] Werkhalle: Logo der Westnische über den Durchgang (${lg} Ecken, Unterkante ${WERK.logo.unten} m, ×${WERK.logo.s})`);
        else console.warn('[hangar] Werkhalle: Logo der Westnische nicht gefunden (WERK.logo)');
      }
      await pause();
      // Schiffsfeld als Aufzug, vor der Einrichtung (die bleibt stehen)
      const L = HALL_LIFT[h.id], t2 = performance.now();
      let lift = L ? await cutHallLift(model, L, new Set(furn), pause) : null;
      if (lift) {
        model.add(lift.group);
        console.info(`[hangar] Aufzug: ${lift.tris} Dreiecke in ${lift.parts} Teilen aus dem Schiffsfeld, ${Math.round(performance.now() - t2)} ms`);
      } else if (L) console.warn('[hangar] Aufzug: Schiffsfeld trifft keine Dreiecke');
      // Halle mit eigenem Aufzug: Plattform und Bodentor aus ihrem Modell
      const ownInfo = L ? null : await ownReady;
      if (ownInfo) {
        try {
          lift = ownLift(model, ownInfo, floorY);
          const G = lift.gate;
          console.info(`[hangar] Aufzug der Halle: Plattform ${lift.tris} Dreiecke in ${lift.parts} Netzen (mit ${lift.riders} Landeleuchten und anderem darauf), Fahrweg ${lift.travel} m, Oberkante ${(lift.top - floorY).toFixed(3)} m über dem Boden; Bodentor ${G.used} Teile${G.parts.some((u) => u.rot) ? ` (${G.parts.filter((u) => u.rot).length} schwenken um ihren Knochen)` : ''}, ${Math.round(G.tris)} Dreiecke, Unterkante ${G.bottom.toFixed(2)} m, deckt ab ${G.cover.toFixed(2)} von ${G.T} s; Fahrkurve ${G.ease ? 'aus dem Spiel' : 'eigene'}`);
          if (Math.abs(lift.top - floorY) > 0.1) console.warn(`[hangar] Aufzug der Halle: Plattform ${(lift.top - floorY).toFixed(2)} m neben der Bodenhöhe des Manifests, das Schiff stünde nicht auf ihr`);
        } catch (e) {
          console.warn('[hangar] Aufzug der Halle nicht gebaut', e);
          lift = null;
        }
      }
      // Die Möbeldatei teilt den Modellraum der Halle; der Schnitt gilt nur der Halle
      const extra = await furnReady;
      await pause();
      if (extra) {
        const det = swapHallDetail(model, extra);
        if (det) console.info(`[hangar] Halle: ${det.added} Dreiecke Glas und Rohre aus der vollen Stufe statt ${det.cut} (${det.materials} Materialien), ${det.filled} Dreiecke Füllung`);
        model.add(extra);
        extra.traverse((n) => { if (Array.isArray(n.userData?.anchor)) furn.push(n); });
        await pause();
      }
      // Feld und Bodenstreifen in die Hallenmitte (HALL_SHIFT): nach der
      // Möbeldatei (ihre Füllung liegt im Boden), vor dem Zusammenlegen.
      // F ist das Feld, wie es danach steht.
      const S = lift ? HALL_SHIFT[h.id] : null, F = S ? liftField(h) : L ?? lift?.field ?? null;
      if (S) {
        const t7 = performance.now();
        lift.group.position.x = S.field;
        const sh = await shiftHallFloor(model, S, new Set([lift.group, ...furn]), furn, pause);
        if (sh) console.info(`[hangar] Feldmitte: Feld um ${S.field} m, ${sh.moved.map((q, i) => `Streifen ${S.strips[i][0]}..${S.strips[i][1]} um ${S.strips[i][2]} m ${q}`).join(', ')} Dreiecke, ${sh.split} geteilt, ${sh.furniture} Möbel mit; ${Math.round(performance.now() - t7)} ms`);
        else console.warn('[hangar] Feldmitte: Streifen treffen keine Dreiecke');
        await pause();
      }
      // Streckung (HALL_GROW): Streifen im Modellraum (Vorbereitung) und im Raum der Halle (Shader, Lage)
      const gs = lift ? growSpec(h) : null, gsL = gs ? growSpec(h, [o[0], floorY, o[2]]) : null;
      // Der Weg zum Durchgang bleibt frei (WERK.frei): die Pflanzkübel vor der Rückwand
      if (werkHier) {
        const weg = werkFrei(model, furn, o, floorY);
        for (const n of weg) { furn.splice(furn.indexOf(n), 1); n.removeFromParent(); }
        console.info(`[hangar] Werkhalle: ${weg.length} Möbel vom Weg zum Durchgang genommen${weg.length ? ` (${weg.map((n) => n.name || '?').join(', ')})` : ''}`);
      }
      // Fester Rand um das Feld: Möbel darauf rücken hinaus (clearRandFurniture)
      if (lift && h.lift?.rand) {
        const cr = clearRandFurniture(model, furn, F, HALL_RAND.width, h.room, floorY);
        for (const n of cr.dropped) furn.splice(furn.indexOf(n), 1);
        if (cr.moved.length || cr.dropped.length) console.info(`[hangar] Rand: ${cr.moved.length} Möbel vom Steg gerückt (${cr.moved.join(', ') || '–'}), ${cr.dropped.length} weggelassen (${cr.dropped.map((n) => n.name).join(', ') || '–'})`);
      }
      const t1 = performance.now();
      const furniture = await mergeFurniture(model, furn, pause);
      for (const n of furn) {
        let left = false;
        n.traverse((o) => { if (o.isMesh) left = true; });
        if (!left) n.removeFromParent();
      }
      if (extra && !extra.children.length) extra.removeFromParent();
      if (furniture.length) {
        const tris = furniture.reduce((sum, f) => sum + f.mesh.geometry.index.count / 3, 0);
        console.info(`[hangar] Einrichtung: ${furn.length} Möbel in ${furniture.length} Meshes, ${tris} Dreiecke, ${Math.round(performance.now() - t1)} ms`);
      }
      await pause();
      // Werkstatt um das Feld, nach der Einrichtung (sie belegt den Boden
      // mit), davor die Hallendeko (buildDeko): Sie belegt den Grundriss,
      // die Werkstatt weicht ihr aus. Eingehängt wird die Deko erst nach
      // den Hallenmaterialien unten, wie der Wartungsplatz.
      const work = L ? await workReady : null;
      const dekoKit = L || HALL_FEST[h.id] ? await dekoReady : null;
      const rideMeshes = [];
      let grid = null, gridOk = true, deko = null;
      // (eine Halle fester Größe trägt keine Werkstatt und misst keinen Grundriss)
      if ((work || dekoKit) && WB.props > 0 && L) {
        try {
          grid = await floorGrid(model, h.room, floorY, new Set([lift?.group].filter(Boolean)), pause, WORK_DEKO.halle === h.id ? WORK_DEKO.nischen ?? [] : []);
        } catch (e) {
          console.warn('[hangar] Grundriss der Halle nicht gemessen', e);
          gridOk = false;
        }
      }
      // Die Zeile einer Halle fester Größe heißt anders: An "[hangar] Hallendeko:" erkennt check:hangar-shader
      // die gestreckte Halle, an "[hangar] Arbeitsszenen der Halle <id>:" zählt es die Stücke einer festen.
      if (dekoKit && gridOk) {
        const t8 = performance.now();
        try {
          deko = buildDeko(dekoKit.scene, dekoKit.schichten, grid, floorY, SMALL ? 'niedrig' : Q0, dekoP);
          const n = deko.uses.filter((u) => u.kind === 'glied').length, nl = deko.uses.filter((u) => u.kind === 'leitung').length;
          console.info(`[hangar] ${HALL_FEST[h.id] ? `Arbeitsszenen der Halle ${h.id}` : 'Hallendeko'}: ${deko.zones} Zonen, ${n} Requisiten, ${nl} Leitungen, ${deko.uses.length - n - nl} Spuren, ${deko.frei} Gehwege frei, ${Math.round(deko.tris)} Dreiecke in ${deko.batches.size} Meshes, ${dekoKit.schichten ? `${dekoKit.schichten.rows} Schichtzeilen` : 'ohne Schichten'}; weggelassen ${deko.gone.length}${deko.gone.length ? ` (${deko.gone.join(', ')})` : ''}${deko.missing ? `, ${deko.missing} ohne Knoten` : ''}; ${Math.round(performance.now() - t8)} ms`);
        } catch (e) {
          console.warn('[hangar] Hallendeko nicht gebaut', e);
          deko = null;
        }
        await pause();
      }
      if (work && gridOk) {
        const t6 = performance.now();
        try {
          const w = placeWorkshop(model, work.scenes, work.info, F, h.room, floorY, WB, grid, h.lift?.rand ? HALL_RAND.width : 0);
          model.updateMatrixWorld(true);
          const merged = await mergeFurniture(model, w.nodes, pause);
          // Bezugspunkte der Feld-Decals in den Raum der Aufzugsgruppe
          if (lift) for (const n of w.field) n.userData.anchor = n.userData.anchor.map((q, i) => q - lift.group.position.getComponent(i));
          const ride = lift && w.field.length ? await mergeFurniture(lift.group, w.field, pause) : [];
          growRigFurniture(ride, gs, lift ? lift.group.position.toArray() : [0, 0, 0]);
          for (const f of ride) rideMeshes.push(f.mesh);
          for (const n of [...w.nodes, ...w.field]) {
            let left = false;
            n.traverse((o) => { if (o.isMesh) left = true; });
            if (!left) n.removeFromParent();
          }
          // Decals bleiben in Originalgröße (scaleFurniture), sperren der Kamera aber keinen Raum
          for (const f of merged) f.flat = !!f.mesh.material.userData.workDecal;
          furniture.push(...merged);
          const st = w.stats, tri = [...merged, ...ride].reduce((sum, f) => sum + f.mesh.geometry.index.count / 3, 0);
          console.info(`[hangar] Werkstatt: ${st.props} Requisiten, ${st.decals} Decals (${st.field} auf dem Feld) in ${merged.length + ride.length} Meshes, ${tri} Dreiecke; Anordnung ${st.source ? `aus ${st.source}` : 'eigene (keine aus dem Spiel)'}; ${st.moved} ausgewichen, ${st.rim} m Rand frei; weggelassen: ${st.inField} im Feld, ${st.blocked} verstellt, ${st.raised} nicht am Boden, ${st.loose} lose Kabelstränge, ${st.overBudget} über dem Budget (${WB.props}/${WB.decals}), ${st.missing} ohne Knoten; ${grid ? `Boden ${Math.round(grid.share * 100)} % belegt (${grid.tris} Dreiecke); ` : ''}${Math.round(performance.now() - t6)} ms`);
        } catch (e) {
          console.warn('[hangar] Werkstatt nicht aufgestellt', e);
        }
        await pause();
      }
      // Abdunkelung aus dem Spiel: Im Spiel tragen die Wandmaterialien
      // %VERTCOLORS, ihr COLOR_0 ist Grau (R = G = B) und dunkelt die
      // Paneele verschieden ab. Als eigenes Attribut (hgShade, der Hallen-
      // shader nimmt den Rotkanal): Vertexfarben wären je Material ein
      // eigenes Shaderprogramm.
      // Aufkleber (extras.hallDecal, scripts/lib/hall-decals.mjs) sind die
      // Ausnahme: Ihr COLOR_0 ist Farbe und Deckkraft des Aufdrucks und bleibt
      // als Eckfarbe stehen (ein Programm für alle, sie sind wenige).
      let shaded = 0, padded = 0;
      model.traverse((n) => {
        if (!n.isMesh || !n.geometry.attributes.color || [].concat(n.material).some((m) => m.userData.hallDecal)) return;
        n.geometry.setAttribute('hgShade', n.geometry.attributes.color);
        n.geometry.deleteAttribute('color');
        for (const m of [].concat(n.material)) { m.vertexColors = false; m.userData.hgShade = true; }
        shaded++;
      });
      // Der Schalter hängt am Material: Teilt eine Geometrie ohne Farben
      // ein solches Material, bekommt sie eine helle Abdunkelung (1), sonst
      // läse der Shader einen beliebigen Wert und färbte sie schwarz.
      model.traverse((n) => {
        if (!n.isMesh || n.geometry.attributes.hgShade || ![].concat(n.material).some((m) => m.userData.hgShade)) return;
        n.geometry.setAttribute('hgShade', new THREE.BufferAttribute(new Uint8Array(n.geometry.attributes.position.count * 3).fill(255), 3, true));
        padded++;
      });
      if (shaded) console.info(`[hangar] Halle: ${shaded} Meshes mit Abdunkelung aus dem Spiel${padded ? `, ${padded} ohne eigene auf hell gesetzt` : ''}`);
      await pause();
      // Streckung: Möbel fahren nach ihrem Bezugspunkt, die Halle wird an den Streifen vorbereitet
      if (gs) {
        const t9 = performance.now();
        growRigFurniture(furniture, gs);
        const skip = new Set([...furniture.map((f) => f.mesh), ...rideMeshes]), list = [];
        model.traverse((n) => { if (n.isMesh && !skip.has(n)) list.push(n); });
        const gp = await hallGrowPrep(model, list, gs, pause);
        console.info(`[hangar] Halle wächst mit: ${gp.meshes} Meshes an den Streifen vorbereitet, ${gp.span} Dreiecke gestreckt (${gp.plates} Platten), ${gp.rigid} in kleinen Teilen starr (${gp.lamps} Leuchten)${gp.shared ? `, ${gp.shared} geteilte Geometrien kopiert` : ''}${gp.skipped ? `, ${gp.skipped} Meshes ohne (Gruppen, Morph)` : ''}; ${furniture.length + rideMeshes.length} Möbelmeshes nach Bezugspunkt; ${Math.round(performance.now() - t9)} ms`);
        await pause();
      }
      const uvStats = await hallUvStats(model, pause);
      await pause();
      const boxed = new Set(), seen = new Set(), fest = HALL_FEST[h.id] ?? null;
      model.traverse((n) => {
        if (!n.isMesh) return;
        // Editor-Raster (grau-gelbes Platzhaltergitter) liegt als Deckel
        // unter der echten Decke und verdeckt sie; im Spiel unsichtbar.
        if ([].concat(n.material).every((m) => /grid_grayyellow/i.test(m.name))) { n.visible = false; return; }
        n.receiveShadow = true;
        n.castShadow = false;
        for (const m of [].concat(n.material)) {
          if (seen.has(m)) continue;
          seen.add(m);
          // Aufkleber (Logos, Symbole, Torbeschriftung) liegen deckungsgleich
          // auf Wand und Tor. Wächst die Halle für große Schiffe (Carrack
          // 3,9-fach, Javelin 13-fach), reicht die Tiefe dafür nicht mehr:
          // Logo und Wand flimmerten um dieselben Pixel, in der Ferne fehlten
          // Logos ganz. Zwei Tiefenstufen zur Kamera hin; mehr ließe sie durch
          // Leisten davor scheinen. Laufspuren (leakings) kämpfen nicht.
          const sticker = !!m.userData.hallDecal;
          if (sticker || /decal/i.test(m.name)) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
          // Weißer Innenraum: die Reflexe der Ersatzhalle dämpfen. Spiegelndes
          // Metall (Bodenplatten, Verkleidung) spiegelte sie sonst als flache
          // blaue Flächen, glatter Kunststoff als Gleißen.
          // Die Ersatzhalle als Umgebung macht den Raum gleichmäßig hell:
          // in der echten Halle fast ganz zurücknehmen, Licht kommt von den Lampen.
          // (Greift nur mit eigener envMap, siehe setHallEnv.)
          m.envMapIntensity = 0.05;
          if (m.isMeshStandardMaterial) m.envMap = envRT.texture;
          // Die Lackschichten der Halle liefern reinweiße Grundfarben, die
          // im Spiel erst Tönung und Schmutz abdunkeln: ohne das ist jede
          // Wand ein Leuchtkasten.
          // Der Industrie-Bausatz (HALL_FEST) trägt beides in seinen Schichten: nur sein eigener Faktor.
          if (!m.transparent && !m.emissiveMap && m.color) m.color.multiplyScalar(fest ? fest.tint ?? 1 : /white|plastic|marble/i.test(m.name) ? 0.58 : 0.78);
          else if (sticker && fest && m.color) m.color.multiplyScalar(fest.tint ?? 1);
          if (/metal_grey/i.test(m.name)) {
            // Bodenplatten: gebürstetes Stahlgrau statt der hellen Glanzkarte,
            // die der Export als Farbe liefert; spiegelt ein wenig die Halle.
            m.color.multiplyScalar(0.5); m.metalness = 0.7; m.roughness = m.roughnessMap ? 1 : 0.42; m.envMapIntensity = 0.45;
            // mit der Umgebungskugel der Halle: etwas weniger, sonst spiegelt
            // der Boden die helle Decke als weißen Schleier
            m.userData.envGain = 0.75;
          } else if (m.metalness > 0.4) { m.metalness = 0.4; if (!m.roughnessMap) m.roughness = Math.max(m.roughness, 0.45); }
          else if (!m.roughnessMap) m.roughness = Math.max(m.roughness, 0.65);
          // Rauheit aus der Glätte des Spiels: die Karte entscheidet, der
          // Faktor darf sie nicht pauschal stumpf machen.
          if (m.roughnessMap) m.roughness = Math.max(m.roughness, 1);
          m.userData.noTile = !!m.map && HALL_NO_TILE.test(m.name);
          m.userData.gloss = !!m.roughnessMap && HALL_GLOSS.test(m.name);
          m.userData.cut = true;
          m.userData.grow = !!gs;
          m.onBeforeCompile = hallShader(m);
          m.customProgramCacheKey = hallKey;
          // Leuchtleisten und Lampen sollen leuchten, nicht nur hell sein.
          // Nicht alle bringen ihre Leuchtkarte mit: dann leuchtet die Farbkarte.
          // Im Industrie-Bausatz (HALL_FEST) heißt ein Material <Datei>_mtl_<Teil>, und die Datei einer
          // Lampe heißt selbst „light“: dort zählt nur der Teilname, und nur „glow“. Sonst leuchteten
          // Gehäuse, Lack und Gummi jeder Lampe mit („…prop_light_1_a_mtl_metal_paint_grey“, 14.11.2026).
          if (!sticker && (fest ? /_mtl_.*glow/i : /light|glow/i).test(m.name) && !/glass/i.test(m.name) && m.map) {
            m.emissive.set(0xffffff); m.emissiveMap = m.emissiveMap || m.map; m.emissiveIntensity = 5;
          } else if (m.emissiveMap) m.emissiveIntensity = 4;
          for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = maxAniso;
          const us = uvStats.get(m);
          // Kein Würfel-UV für Material, das nach Alpha schneidet: Seine UV zeigen mit Absicht auf eine
          // volle Stelle der Karte (ein Pfeil aus Geometrie im Alphabet-Atlas). Die Würfellage legte den
          // ganzen Atlas darüber, und der Schnitt zerlegte den Pfeil in Bruchstücke (14.11.2026).
          if (us && us.share > 0.4 && !boxed.has(m) && !sticker && !(m.alphaTest > 0) && !/decal|logo|glow|leak/i.test(m.name)) { boxProject(m, us.mPerUv); boxed.add(m); m.userData.boxUv = us.mPerUv; }
          unifyMaps(m);
          onePass(m);
        }
      });
      if (boxed.size) console.info(`[hangar] ${boxed.size} Hallenmaterialien projiziert (UVs zerfallen)`);
      // Das Schiffsfeld bekommt Abzüge seiner Materialien (gleiches Programm,
      // gleiche Einstellung), die den Aufzugsweg kennen (hallLiftY); die
      // Materialien aus WORK_PAD tragen dazu die Karten des Spielbodens
      if (lift) {
        const own = new Map(), pad = work ? padFloor(work.scenes[1], work.info, opts.pad) : null, padMats = new RegExp(WORK_PAD.mats, 'i');
        for (const part of lift.group.children) {
          const m = part.material;
          if (!seen.has(m)) continue;
          if (!own.has(m)) {
            const c = m.clone();
            c.userData.lift = true;
            c.onBeforeCompile = hallShader(c);
            c.customProgramCacheKey = pitKey;
            if (pad && padMats.test(m.name)) {
              // Karten, Farbe und Rauheit des Spielbodens; spiegelt nicht
              for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) c[k] = pad.mat[k] ?? null;
              c.normalScale.copy(pad.mat.normalScale); c.color.copy(pad.mat.color);
              c.roughness = pad.mat.roughness; c.metalness = 0; c.envMapIntensity = 0.05;
              c.userData.gloss = false; c.userData.noTile = !!c.map;
              for (const t of [c.map, c.normalMap]) if (t) t.anisotropy = maxAniso;
              unifyMaps(c);
              boxProject(c, pad.tile);
              c.userData.pad = pad.name;
            } else if (m.userData.boxUv) boxProject(c, m.userData.boxUv);
            own.set(m, c);
          }
          part.material = own.get(m);
        }
        const skinned = [...own.values()].filter((c) => c.userData.pad).length;
        if (pad) console.info(`[hangar] Feldboden: ${pad.name} (Kachel ${pad.tile} m) auf ${skinned} Materialien des Felds`);
        else if (work) console.info(`[hangar] Feldboden: Lack${padPick(opts.pad) === 'lack' ? ' (gewählt)' : ' (Spielboden fehlt in der Bodendatei)'}`);
      }
      // Der Schacht darunter, im Schachtraum (Feldmitte auf dem Boden); seine
      // Materialien wie die der Halle, ohne deren Abdunkelung der weißen
      // Grundfarben (der Bausatz bringt seine Tönung mit)
      let shaft = null;
      const kit = lift ? await shaftReady : null;
      if (kit) {
        const t3 = performance.now(), lay = HALL_SHAFT[h.id];
        try {
          shaft = buildShaft(kit.kit, kit.info, F, lay);
          const wearMats = new Map();
          kit.kit.getObjectByName('wear_0')?.traverse((n) => { if (n.isMesh && n.material?.map) wearMats.set(n.material.name, n.material); });
          shaft.group.position.set(o[0], floorY, o[2]);
          hallPocket.value.set(shaft.hx, shaft.hz, 1, shaft.rimY - 0.2);
          shaft.group.traverse((n) => { if (n.isMesh) { n.receiveShadow = false; n.castShadow = false; } });
          for (const m of shaft.materials) {
            m.envMapIntensity = 0.05;
            if (m.isMeshStandardMaterial) m.envMap = envRT.texture;
            if (m.metalness > 0.4) m.metalness = 0.4;
            // flache Normalenkarte ohne Koordinaten: weg (unifyMaps gibt die neutrale)
            if (!m.userData.shaftUv) m.normalMap = null;
            // Wear-Schicht: Karten auf dem Knoten wear_0, Material <Name>_wear
            const wm = wearMats.get(`${m.name}_wear`);
            if (wm && m.userData.shaftUv) {
              m.userData.hgWear = { map: wm.map, color: wm.color.clone(), roughness: wm.roughness };
              m.userData.hgTex = [wm.map];
            }
            m.userData.hgShade = true; m.userData.shaft = true; m.userData.grow = !!gs;
            // Die Vertexfarbe des Bausatzes steckt in hgShade (buildShaft legt
            // kein color an). Mit vertexColors läse der Shader ein fehlendes
            // Attribut als Schwarz: Die Wände nähmen dann kein Licht an, nur
            // die Spiegelung (so bis 16.10.2026).
            m.vertexColors = false;
            if (m.userData.deco) {
              // Beiwerk: Das Glas der Leuchten leuchtet mit seiner Karte, die
              // Lichtrahmen sind Decals, die selbst leuchten (Atlas als Schein)
              if (m.transparent || /light_atlas/i.test(m.name)) {
                m.transparent = true; m.depthWrite = false;
                m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
                if (m.map) { m.emissiveMap = m.map; m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = SHAFT_DECO_GLOW[0]; }
              } else if (m.emissiveMap) m.emissiveIntensity = SHAFT_DECO_GLOW[1];
            } else if (/glow/i.test(m.name)) {
              // Lampenglas leuchtet in der Farbe der Warnlichter, nur bei Fahrt
              m.emissiveMap = null; m.emissive.setRGB(1, 0.17, 0); m.emissiveIntensity = 0;
              shaft.glow = m;
            }
            m.onBeforeCompile = hallShader(m);
            m.customProgramCacheKey = shaftKey(m);
            unifyMaps(m);
          }
          const all = shaftLights(kit.info, shaft, lay), pk = pitPack(all, PIT_N);
          shaft.lights = pk.lights; shaft.all = all; hallPit.field = pk.field;
          pk.lights.forEach((q, i) => {
            hallPit.a.value[i].set(q.pos[0], q.pos[1], q.pos[2], 1 / (q.r * q.r));
            hallPit.b.value[i].set(q.dir[0], q.dir[1], q.dir[2], q.cosO);
            hallPit.c.value[i].set(q.col[0] * PIT_GAIN, q.col[1] * PIT_GAIN, q.col[2] * PIT_GAIN, q.kind);
          });
          // unbenutzte Plätze: Radius 0 (1/r² groß), trifft nichts
          for (let i = pk.lights.length; i < PIT_N; i++) { hallPit.a.value[i].set(0, 1e4, 0, 1e6); hallPit.c.value[i].set(0, 0, 0, 0); }
          // Lichtregie: Dunst in der Farbe der Nebellampe des Spiels, Lauflicht
          // mit einem Abstand, der rundum aufgeht
          const fog = (kit.info.lights || []).find((l) => l.role === 'fog');
          const haze = fog?.states?.emergency?.color ?? fog?.color ?? SHAFT_HAZE;
          const around = 4 * (shaft.hx + shaft.hz);
          // Verlauf nach der Tiefe des Spielschachts: Wächst er für ein hohes
          // Schiff (fit), bleiben die Lagen darunter im vollen Blau, und der
          // Schacht sieht nicht je nach vorigem Schiff anders aus
          hallShaft.a.value.set(shaft.hx, shaft.hz, shaft.depth0, SHAFT_FILL);
          hallShaft.b.value.set(haze[0], haze[1], haze[2], SHAFT_HAZE_K);
          hallShaft.f.value.set(SHAFT_FIELD, 0, SHAFT_HAZE_LAYER, SHAFT_HAZE_H);
          hallShaft.g.value.set(...SHAFT_SPILL, SHAFT_FILL_FIELD);
          hallShaft.beam.value.z = SHAFT_BEAM;
          hallShaft.c.value.set(SHAFT_RUN[0] * SHAFT_RUN_GAIN, SHAFT_RUN[1] * SHAFT_RUN_GAIN, SHAFT_RUN[2] * SHAFT_RUN_GAIN, 0);
          hallShaft.d.value.set(SHAFT_RUN[0] * SHAFT_HAZE_WARN, SHAFT_RUN[1] * SHAFT_HAZE_WARN, SHAFT_RUN[2] * SHAFT_HAZE_WARN, SHAFT_HAZE_MAX);
          hallShaft.e.value.set(Math.round(around / SHAFT_RUN_GAP) / around, 0, SHAFT_HAZE_LUM, SHAFT_RIM);
          shaft.around = around;
          // Kegel und Lichthöfe neben dem Schacht (fit baut sh.pit neu), sichtbar mit ihm
          shaft.fx = new THREE.Group(); shaft.fx.name = 'shaft:fx'; shaft.fx.visible = false;
          for (const fx of shaftFx(shaft, all, Q0 !== 'niedrig')) shaft.fx.add(fx);
          shaft.group.add(shaft.fx);
          // Stirn der Bodenplatte an der Öffnung, sichtbar mit dem Schacht
          // (in Ruhe deckt das Feld sie zu), im Material der Halle
          const t4 = performance.now(), slab = await hallSlab(model, F, [o[0], floorY, o[2]], new Set([lift.group]), pause), t5 = performance.now();
          if (slab) {
            shaft.edge = shaftEdge(slab, shaft.hx, shaft.hz);
            shaft.edge.visible = false;
            shaft.group.add(shaft.edge);
          }
          shaft.pit.visible = false;
          // Schachttor: Materialien wie die der Halle (es liegt im Boden und
          // nimmt das Hallenlicht, nicht die Schachtlampen), sichtbar mit dem
          // Schacht (in der Bildschleife)
          const gk = await gateReady;
          if (gk) {
            try {
              const G = buildGate(gk.scene, gk.info, shaft, kit.info.shaft?.inner);
              // Gleichnamige Materialien des Schachts tragen dieselben Karten
              // (verify:hangar-hall [15] vergleicht die Bilder): deren Texturen
              // statt einer zweiten Kopie im Grafikspeicher
              const twins = new Map();
              kit.kit.traverse((n) => { if (n.isMesh) for (const m of [].concat(n.material)) twins.set(m.name, m); });
              let shared = 0, steel = 0;
              // Schmutz (GATE_GRIME): die Karte des weißen Hallenlacks, schon geladen
              const white = [...seen].filter((h) => h.map && /mtl_metal_white_03$/i.test(h.name));
              const grime = (white.find((h) => /kit_master/i.test(h.name)) ?? white[0])?.map ?? null;
              if (grime) grime.anisotropy = maxAniso;
              // Boden der Halle (GATE_FLOOR): glatter weißer Lack mit Kratzern
              const floorM = white.find((h) => h.userData.gloss && /kit_master/i.test(h.name)) ?? white.find((h) => h.userData.gloss) ?? null;
              let floored = 0;
              for (const b of G.batches) {
                const m = b.material, twin = twins.get(m.name);
                if (twin) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (m[k] && twin[k] && !isNeutral(twin[k]) && m[k] !== twin[k]) { m[k].dispose(); m[k] = twin[k]; shared++; }
                m.envMapIntensity = 0.05;
                if (m.isMeshStandardMaterial) m.envMap = envRT.texture;
                // Metall wie die Bodenplatten der Halle (GATE_SLOT)
                if (m.metalness > 0.4) { m.color.multiplyScalar(0.5); m.metalness = 0.7; m.userData.envGain = 0.75; steel++; }
                m.vertexColors = false; m.userData.hgShade = true;
                if (/glow/i.test(m.name) && m.emissiveMap) { m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = GATE_GLOW; }
                for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = maxAniso;
                m.userData.gate = true; m.userData.hgGrime = grime; m.userData.grow = !!gs;
                if (floorM && GATE_FLOOR.re.test(m.name)) {
                  // farbige Lacke (der blaue) behalten ihre Farbe, die grauen nehmen die des Bodens
                  if (!matHue(m.color)) m.color.copy(floorM.color);
                  for (const k of ['map', 'roughnessMap', 'metalnessMap', 'normalMap']) m[k] = floorM[k];
                  m.metalness = floorM.metalness; m.roughness = floorM.roughness;
                  if (m.normalScale && floorM.normalScale) m.normalScale.copy(floorM.normalScale);
                  m.userData.gloss = floorM.userData.gloss; m.userData.noTile = floorM.userData.noTile;
                  m.userData.envGain = floorM.userData.envGain;
                  m.userData.gateFloor = true; m.userData.hgGrime = null;
                  floored++;
                }
                m.onBeforeCompile = hallShader(m);
                m.customProgramCacheKey = gateKey(m);
                unifyMaps(m);
              }
              G.group.visible = false;
              shaft.group.add(G.group);
              shaft.gate = G;
              console.info(`[hangar] Schachttor: ${G.used} Teile, ${G.tris} Dreiecke, ${G.batches.length} Materialien (${G.mats.join(', ')}), Lack aus der Palette ${gk.info.palette?.name ?? "(keine)"}: ${G.lacke.join(', ') || 'keiner'}, ${G.turn} drehen (an der Fuge: ${G.seam.join(', ') || 'keiner verschoben'}), ${steel} Metall wie die Bodenplatten, ${floored} Lack wie der Hallenboden, Schmutz ${grime ? 'wie der Hallenlack' : 'fehlt'}, längs ×${G.sz.toFixed(3)}, Unterkante ${G.bottom.toFixed(2)} m, deckt ab ${G.cover.toFixed(2)} von ${G.T} s; offen tiefer in der Nische: ${G.stowed.join(', ') || 'keins'}; offen nicht hinter der Nische: ${G.cut.join(', ') || 'keins'}; Seiten zugleich: ${G.sync.join(', ') || 'keine'}; ${shared} Karten vom Schacht; ohne ${G.dropped.join(', ') || 'keins'}; Fahrkurve ${G.ease ? 'aus dem Spiel' : 'eigene'}`);
            } catch (e) {
              console.warn('[hangar] Schachttor nicht gebaut', e);
            }
          }
          // Fester Rand: Gitterstegring um das Feld, in Ruhe sichtbar; der
          // Hallenboden darunter ist ausgespart (hgCut), die Stirn der
          // Bodenplatte an der Feldkante übernimmt die Innenkante des Stegs
          const rk = await randReady;
          if (rk) {
            try {
              const R = buildRand(rk.scene, rk.info, shaft, kit.info.shaft?.inner);
              // Materialien wie die der Halle (der Rand liegt im Boden und
              // nimmt das Hallenlicht; die des Schachts nähmen nur die
              // Schachtlampen und lägen in Ruhe schwarz), Karten gleichnamiger
              // Schachtmaterialien statt einer zweiten Kopie (verify:hangar-hall
              // [16] vergleicht die Bilder)
              const twins = new Map();
              kit.kit.traverse((n) => { if (n.isMesh) for (const m of [].concat(n.material)) twins.set(m.name, m); });
              let shared = 0;
              const own = new Set();
              for (const mesh of R.meshes) {
                const m = mesh.material, twin = twins.get(m.name);
                if (own.has(m)) continue;
                own.add(m);
                if (twin) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (m[k] && twin[k] && !isNeutral(twin[k]) && m[k] !== twin[k]) { m[k].dispose(); m[k] = twin[k]; shared++; }
                m.envMapIntensity = 0.05;
                if (m.isMeshStandardMaterial) m.envMap = envRT.texture;
                if (m.metalness > 0.4) m.metalness = 0.4;
                m.vertexColors = false; m.userData.hgShade = true; m.userData.grow = !!gs;
                if (/glow/i.test(m.name) && (m.emissiveMap || m.map)) { m.emissiveMap = m.emissiveMap || m.map; m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = RAND_GLOW; }
                if (m.transparent) { m.depthWrite = false; }
                for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = maxAniso;
                m.onBeforeCompile = hallShader(m);
                m.customProgramCacheKey = hallKey;
                unifyMaps(m);
              }
              shaft.group.add(R.group);
              shaft.rand = R;
              // Hallenboden aus: zwischen Feldkante und Außenkante des Stegs
              hallCut.value.set(shaft.hx + 0.005, shaft.hz + 0.005, shaft.hx + R.width - 0.01, shaft.hz + R.width - 0.01);
              if (shaft.edge) { shaft.group.remove(shaft.edge); shaft.edge.geometry.dispose(); shaft.edge = null; }
              console.info(`[hangar] Rand: ${R.parts} Teile, ${R.tris} Dreiecke, ${R.meshes.length} Materialien (${R.meshes.filter((x) => x.userData.noUv).length} ohne Texturkoordinaten), ${shared} Karten vom Schacht, ${R.width} m breit um das Feld; Hallenboden darunter ausgespart`);
            } catch (e) {
              console.warn('[hangar] Rand nicht gebaut', e);
            }
          }
          // Streckung: Schacht, Rand und Stirn wie die Halle (das Tor wächst als Ganzes, growApply)
          if (gs) {
            const sh0 = shaft, under = (n, g) => { for (let p = n; p; p = p.parent) if (p === g) return true; return false; };
            const list = [];
            sh0.group.traverse((n) => { if (n.isMesh && !under(n, sh0.gate?.group) && !under(n, sh0.fx)) list.push(n); });
            const gp = await hallGrowPrep(model, list, gs, pause);
            console.info(`[hangar] Schacht wächst mit: ${gp.meshes} Meshes vorbereitet, ${gp.span} Dreiecke gestreckt (${gp.plates} Platten), ${gp.rigid} starr (${gp.lamps} Leuchten)`);
            // tiefer (fit): neue Wände ebenso, die gestreckten der alten gehen mit ihnen
            const fit0 = sh0.fit;
            sh0.fit = (d) => {
              const r = fit0(d);
              if (r) {
                for (const m of [...sh0.pit.children]) if (m.userData.growFrom && m.userData.growFrom.parent !== sh0.pit) { sh0.pit.remove(m); m.geometry.dispose(); }
                hallGrowPrep(model, sh0.pit.children.filter((m) => m.isMesh && !m.userData.growDone), gs).then(() => { if (realHall?.grow) growBoundsInit(); });
              }
              return r;
            };
          }
          model.add(shaft.group);
          console.info(`[hangar] Schacht: ${shaft.tris + shaft.restTris} Dreiecke in ${shaft.parts + 4} Teilen, ${shaft.depth} m tief; Beiwerk ${shaft.decoParts ?? 0} Teile, ${shaft.decoTris ?? 0} Dreiecke; ${pk.lights.length} von ${pk.groups} Lampengruppen, ${pk.field} davon auch aufs Feld (${all.length} Lampen aus dem Spiel, Platz für ${PIT_N}); Rand: ${slab ? `Bodenplatte ${slab.t} m (${slab.mat.name}) mit Stirn` : 'keine Bodenplatte gefunden, ohne Stirn'}, Nische ${SHAFT_RIM_DEPTH} m unter ${SHAFT_SLOT_LIP} m Lippe, dunkel nach hinten (Suche ${Math.round(t5 - t4)} ms); ${Math.round(performance.now() - t3)} ms`);
        } catch (e) {
          console.warn('[hangar] Schacht nicht gebaut', e);
          shaft = null;
        }
      }
      // Halle mit eigenem Aufzug: Der Schacht ist Teil ihres Modells und
      // nimmt ihr Licht. Hier steht nur, was Fahrt und Bildschleife führen:
      // das Tor, eine leere Gruppe an der Stelle des gebauten Schachts und
      // der Fahrweg der Plattform als Grenze der Tiefe (liftDepth).
      if (!shaft && lift?.own) shaft = { own: true, pit: new THREE.Group(), gate: reduceMotion ? null : lift.gate, depth: lift.travel, depth0: 0, max: lift.travel - 0.5, fit: () => false, lights: null };
      // Hallendeko: steht fest, Matrizen je Maßstab in scaleWorld (layDeko)
      if (deko) model.add(deko.group);
      // Wartungsplatz (buildDienst): fährt mit dem Feld, gestellt je Schiff in scaleWorld
      let dienst = null;
      const dienstKit = lift ? await dienstReady : null;
      if (dienstKit) {
        try {
          dienst = buildDienst(dienstKit.scene, dienstKit.schichten);
          model.add(dienst.group);
        } catch (e) {
          console.warn('[hangar] Wartungsplatz nicht gebaut', e);
          dienst = null;
        }
      }
      // Werkhalle, nach den Hallenmaterialien (sie leiht sich deren Karten)
      let werk = null;
      if (werkHier) {
        try {
          // rückt mit der Westwand der Halle, wenn sie wächst (growApply, werkU.off)
          // Arbeitsplätze am Boden nur, wo die Stufe Requisiten trägt (nicht am Telefon)
          werk = werkBauen(seen, garage, WB.props > 0);
          console.info(`[hangar] Werkhalle: Garage ${WERK.garage.id}, ${werk.tris} Dreiecke, ${werk.mats.length} Materialien, ${werk.split} Netze am Tor geteilt (${werk.vorn.length} bleiben stehen), ${werk.leaves.length} Torblätter, Vertexfarben ${werk.vcGrau} als Abdunklung, ${werk.vcWeiss} weiß, Bühne ${werk.padS ? `${WERK.feld.buehne} ×${werk.padS.toFixed(3)}` : 'fehlt'}; ${werk.lamps} Leuchten im Shader (${werk.rowLamps.join('/')} in ${WERK.reihen.length} Bändern, hinten zuerst), Spot, Hallenlicht; Decke ${werk.decke ? `${werk.decke.stuecke} Stücke in ${werk.decke.netze} Netzen, ${Math.round(werk.decke.tris)} Dreiecke${werk.decke.fehlt.length ? `, fehlen: ${werk.decke.fehlt.join(', ')}` : ''}` : 'leer'}; Boden ${werk.boden ? `${werk.boden.stuecke} Stücke in ${werkBodenHuellen.length} Zonen, ${werk.boden.netze} Netzen, ${Math.round(werk.boden.tris)} Dreiecke, ${werk.boden.schatten ?? 0} Schatten${werk.boden.fehlt.length ? `, fehlen: ${werk.boden.fehlt.join(', ')}` : ''}` : 'leer'}`);
        } catch (e) {
          console.warn('[hangar] Werkhalle nicht gebaut', e);
          werk = null;
          hallDoor.value.set(0, 0, 0, 0);
        }
      }
      // Die Lampen stehen schon (oder kommen nie): erst übersetzen und
      // hochladen, dann einhängen, in denselben Modellraum wie die Lampen.
      await lampsReady;
      hallClosing = true;
      // ab hier liest niemand mehr die Ecken der Halle: Kopien nach dem Hochladen
      // freigeben. Nur die Ecken der Möbel bleiben (scaleFurniture, furnitureBoxes).
      freeGeometry(model, new Set(furniture.map((f) => f.mesh.geometry.attributes.position)));
      if (werk) freeGeometry(werk.group);
      await prepare(model);
      if (werk) {
        // beide Lichter von Tor und Stirn übersetzen, sonst hakt der erste Wechsel
        await prepare(werk.group);
        for (const o of werk.vorn) if (o.userData.werkSets) o.material = o.userData.werkSets[1];
        await prepare(werk.group);
        for (const o of werk.vorn) if (o.userData.werkSets) o.material = o.userData.werkSets[0];
      }
      if (hallLamps) {
        hallLamps.position.copy(model.position);
        hallVol.min.value.fromArray(hallVol.at).add(model.position);
      }
      hallRoot.add(model);
      if (werk) hallRoot.add(werk.group);
      if (!hallRoot.parent) scene.add(hallRoot);
      const mats = new Set();
      model.traverse((n) => { if (n.isMesh) for (const m of [].concat(n.material)) mats.add(m); });
      for (const m of werk?.hallMats ?? []) mats.add(m);
      realHall = { group: hallRoot, model, room: h.room, spot: o, mats, floorY, furniture, lift: lift?.group ?? null, liftL: lift ? F : null, shaft, dienst, deko, werk, fest,
        grow: gsL ? { s: gsL, org: new THREE.Vector3(o[0], floorY, o[2]), cut: hallCut.value.clone(), door: hallDoor.value.clone(), list: [] } : null };
      if (realHall.grow) { growBoundsInit(); growApply(grow.d); }
      leitBuild();
      // Dampf gleich mit übersetzen: sein erster Stoß soll nicht ruckeln
      if (steam && lift) prepare(steam.mesh).catch(() => {});
      // Stand vorher die gebaute Halle, weicht sie (in der echten Halle gibt
      // es nur Spielinhalte).
      if (hall) { hall.visible = false; floor.visible = false; dust.pts.visible = false; }
      // Hinter den Wänden ist dunkel: Durch die feinen Spalte, die schon die
      // Spielgeometrie hat (Nähte, Schlitze im Nordtor, Symbole der
      // Glassäulen, deren Innenleben die dichte Stufe weglässt), leuchtete
      // der hellgraue Hintergrund als weiße Punkte und Flecken. Das
      // Innenleben der Glassäulen bringt die Möbeldatei aus der vollen Stufe
      // (swapHallDetail), am Telefon die Telefon-Datei. Der Dunst bleibt
      // hellgrau.
      scene.background = new THREE.Color(0x1e2024);
      scene.fog.color.set(0x9aa0a8);
      // Bühnenlicht statt Raumlicht: das Schiff steht im Lichtkegel, die Halle
      // tritt zurück — sonst ist das helle Innere eine einzige weiße Fläche.
      // Bodenfarbe der Halbkugel = Rücklicht vom hellen Boden: Ohne sie
      // bleibt die nach unten gewandte Decke ein schwarzes Loch.
      hemi.color.set(0xffefdc); hemi.groundColor.set(0x8a8178);
      key.angle = 0.5; key.penumbra = 0.75;
      hallStage();
      renderer.toneMappingExposure = 0.9;
      settleShip(0.02);
      if (lastInfo) scaleWorld(lastInfo);
      camFree = null; freeDirty = true;
      // Hallenwechsel und Fahrt in die Werkhalle ruckelten am PC (CPU-Profil
      // vom 23.11.2026, Hangar-Politur Stelle 4): Bühne, Hallenschatten und
      // die Aufnahme der Kugel liefen in einem Zug (bis 0,5 s ohne Bild), und
      // die Aufnahme wartete dazu auf die Shader der Hallenmaterialien mit
      // Kugel (getProgramInfoLog, getUniforms), die vorher niemand übersetzt
      // hatte. Jetzt kommt dazwischen ein Bild, und die Varianten mit Kugel
      // übersetzen im Hintergrund (envVorab), bevor aufgenommen wird.
      await rast();
      const probe = await probeReady;
      // Abgebaut, während hier auf die Sonde gewartet wurde: Diese
      // Fortsetzung nähme sonst am aufgegebenen Renderer eine Umgebungskugel
      // auf (useHallProbe, captureHallEnv). Das geladene Bild geht mit.
      if (tot) { probe?.tex.dispose(); await nieMehr(); }
      if (probe) useHallProbe(probe);
      else { await envVorab(); await captureHallEnv(true); }
      // die Kamera stand womöglich für die gebaute (größere) Halle. Im
      // Leitstand (post) gehört sie der Stellung vor dem Schirm oder der
      // Fahrt dorthin: Kommt die Sonde erst, wenn die Kamera schon oben sitzt
      // (die Halle ist gebaut, die Sonde hängt, und nach SITZ_FRIST beginnt
      // der Aufruf ohne sie), setzte homePos() sie vom Blickpunkt am Monitor
      // aus ins Leere, und das gemeldete Rechteck des Terminals passte nicht
      // mehr zum Bild (Review PR #388). Die Korrektur gilt dann dem gemerkten
      // Platz auf dem Feld, zu dem die Kamera zurückkehrt (leitLeave; saved
      // steht in Hallenmetern).
      if (post) { if (!post.saved.touched) post.saved.p.copy(homeDir()).multiplyScalar(homeDist() / hallRoot.scale.x).add(post.saved.t); }
      else if (fly) fly.b.radius = Math.min(fly.b.radius, homeDist());
      else if (!touched) camera.position.copy(homePos());
      else camera.position.sub(controls.target).clampLength(controls.minDistance, controls.maxDistance).add(controls.target);
      prog.delete('hall'); prog.delete('hall-tex'); prog.delete('furniture'); prog.delete('lift'); prog.delete('workshop'); prog.delete('workshop-floor'); prog.delete('dienst'); prog.delete('deko');
      return true;
    }).catch((e) => {
      // ohne echte Halle die gebaute
      console.warn('[hangar] Halle nicht geladen', e);
      prog.delete('hall'); prog.delete('hall-tex'); prog.delete('furniture'); prog.delete('lift'); prog.delete('workshop'); prog.delete('workshop-floor'); prog.delete('dienst'); prog.delete('deko');
      hallFailed = true;
      dropHallLamps();
      buildStage();
      return false;
    });
  }

  // Umgebungsverdeckung (GTAO) nur in der echten Halle: erst sie setzt
  // Ecken, Fugen und den Boden unter dem Schiff ab. Nachgeladen, damit die
  // gebaute Halle ohne die Zusatzpässe auskommt. Mit echter Halle gleich zu
  // Beginn, parallel zum Laden: Halle und Schiff werden dann von vornherein
  // für das Zwischenbild übersetzt.
  let composer = null, aoPromise = null;
  function enableAO() {
    if (!renderer.capabilities.isWebGL2) return Promise.resolve();
    return (aoPromise ??= buildComposer());
  }
  async function buildComposer() {
    try {
      const [{ EffectComposer }, { RenderPass }, { GTAOPass }, { UnrealBloomPass }, { OutputPass }, { Pass, FullScreenQuad }] = await Promise.all([
        lebt(import('three/addons/postprocessing/EffectComposer.js')),
        lebt(import('three/addons/postprocessing/RenderPass.js')),
        lebt(import('three/addons/postprocessing/GTAOPass.js')),
        lebt(import('three/addons/postprocessing/UnrealBloomPass.js')),
        lebt(import('three/addons/postprocessing/OutputPass.js')),
        lebt(import('three/addons/postprocessing/Pass.js')),
      ]);
      // Eigenes Ziel mit 4-fach-MSAA: der Composer umgeht sonst die
      // Kantenglättung des Renderers, und jede Kante treppt.
      const rt = new THREE.WebGLRenderTarget(W(), H(), { type: THREE.HalfFloatType, samples: 4 });
      // Mit Tiefenbild: Die Verdeckung liest die Tiefe des Bildes, statt die
      // Szene ein zweites Mal für Normalen und Tiefe zu zeichnen (ao unten)
      rt.depthTexture = new THREE.DepthTexture(W(), H());
      // Die Szene zeichnet immer in rt (readBuffer), das zweite Ziel des
      // Composers nimmt nur Vollbild-Pässe auf (Verdeckung aufs Bild, Schein)
      // und braucht weder Kantenglättung noch Tiefe. Als Kopie von rt hatte
      // es beides, und jeder Pass dorthin wurde einmal mehr aufgelöst: 10 %
      // der Arbeit des Chips (2026-10-18, voll ausgelastet gemessen).
      const flat = new THREE.WebGLRenderTarget(W(), H(), { type: THREE.HalfFloatType, depthBuffer: false });
      const c = new EffectComposer(renderer, flat);
      c.renderTarget2.dispose();
      c.renderTarget2 = c.readBuffer = rt;
      // Zwei Pässe tauschen je Bild (aoMix, Ausgabe): Die Szene landet so
      // immer in rt. Fiele ein Tausch weg, zeichnete sie sonst ohne Tiefe.
      const composeOnce = c.render.bind(c);
      c.render = (dt) => {
        if (c.readBuffer !== rt) c.swapBuffers();
        composeOnce(dt);
      };
      c.setPixelRatio(pixelRatio * pixelScale);
      c.setSize(W(), H());
      c.addPass(new RenderPass(scene, camera));
      // Verdeckung in einem Viertel der Auflösung je Achse (2026-10-18; vorher
      // halb, seit 2026-10-15): Verdeckung und Entrauschen rechnen je Pixel
      // rund 80 Texturzugriffe (36 Tiefen für die Horizonte, 16 × 3 fürs
      // Entrauschen) und kosteten in halber Auflösung 22 % der Arbeit des
      // Chips; ein Viertel sparte 19 %. Im Bildvergleich bei fester Kamera
      // weichere Säume an Schiffskanten und Bodenleisten, sonst gleich (0,49
      // von 255 im Mittel, zwei Aufnahmen desselben Stands 0,22).
      const AO_DIV = 4;
      const ao = new GTAOPass(scene, camera, Math.max(1, Math.round(W() / AO_DIV)), Math.max(1, Math.round(H() / AO_DIV)));
      const aoSize = ao.setSize.bind(ao);
      ao.setSize = (w, h) => aoSize(Math.max(1, Math.round(w / AO_DIV)), Math.max(1, Math.round(h / AO_DIV)));
      // Normalen aus der Tiefe des Bildes statt aus einem eigenen Durchgang
      // (2026-10-18): Der zeichnete die ganze Szene noch einmal, mit der
      // Gladius 326 Aufrufe und 2 ms Prozessorzeit je Bild.
      ao.setGBuffer(rt.depthTexture);
      ao.normalRenderTarget.dispose();
      // Der Pass rechnet nur die Verdeckung; aufs Bild legt sie aoMedianPass
      // (ohne Ausgabe schreibt er nichts ins Zielbild, also auch kein Tausch).
      ao.output = GTAOPass.OUTPUT.Off;
      ao.needsSwap = false;
      ao.blendIntensity = 1;
      ao.updateGtaoMaterial({ radius: 2.5, distanceExponent: 1.4, thickness: 2, scale: 1.2, samples: 16 });
      // Halbmesser in Pixeln des Passes: 3 im Viertel = 12 Bildpunkte (gemessen so)
      ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 3, rings: 2, samples: 16 });
      c.addPass(ao);
      const aoMix = aoMedianPass(ao, Pass, FullScreenQuad);
      c.addPass(aoMix);
      // Dampf nach der Verdeckung, die ihn sonst mit abdunkelte, und mit der
      // Tiefe des Bildes für den weichen Rand (buildSteam). Er zeichnet in das
      // Ziel ohne Tiefe, das aoMix beschrieben hat, und liest die von rt; die
      // Szene des RenderPass trägt ihn so lange nicht (zurück, wenn er wegfällt)
      if (steam) {
        const steamScene = new THREE.Scene();
        class SteamPass extends Pass {
          constructor() { super(); this.needsSwap = false; }
          render(r, writeBuffer, readBuffer) {
            if (!steam.mesh.visible || readBuffer === rt) return;
            steam.soft(rt.depthTexture, camera, readBuffer.width, readBuffer.height);
            const ac = r.autoClear;
            r.autoClear = false;
            r.setRenderTarget(readBuffer);
            r.render(steamScene, camera);
            r.autoClear = ac;
          }
        }
        steamScene.add(steam.mesh);
        c.addPass(new SteamPass());
      }
      // Lichtschein um Lampen, Leuchtleisten und Triebwerke: nur was
      // deutlich heller als Weiß ist, damit helle Wände nicht mitglühen.
      c.addPass(new UnrealBloomPass(new THREE.Vector2(W(), H()), 0.25, 0.35, 6));
      const bloom = c.passes[c.passes.length - 1];
      // Ein einziger ungültiger Bildpunkt (NaN, unendlich) verschmiert in der
      // Unschärfe des Scheins über das ganze Bild, und es wird schwarz (so
      // beim Schiffswechsel am 16.10.2026). Vor dem Schein darum aussortieren:
      // per Bitprüfung (Exponent voll), denn isnan und min/max kürzen
      // Übersetzer weg oder deuten sie je nach Gerät anders; und vor dem
      // Filtern, denn der Schein liest das Bild in halber Größe, und ein
      // gefilterter Wert aus einem NaN ist je nach Gerät NaN oder riesig.
      // Darum die vier Nachbarn einzeln holen und selbst mischen (so wie die
      // Filterung). Dazu oben begrenzt, weit über jeder Lampe (Leuchtflächen
      // bis 6): Manche Geräte machen beim Glätten der Kanten aus NaN einen
      // Riesenwert. Ein solcher Punkt bleibt ein Punkt und gibt keinen Schein.
      const hp = bloom.materialHighPassFilter, TEXEL = 'vec4 texel = texture2D( tDiffuse, vUv );', MAIN = 'void main() {';
      if (hp.fragmentShader.includes(TEXEL) && hp.fragmentShader.split(MAIN).length === 2) hp.fragmentShader = hp.fragmentShader.replace(MAIN, `vec4 hgOk( ivec2 q ) {
			vec4 t = texelFetch( tDiffuse, clamp( q, ivec2( 0 ), textureSize( tDiffuse, 0 ) - 1 ), 0 );
			return mix( clamp( t, 0.0, 512.0 ), vec4( 0.0 ), equal( floatBitsToUint( t ) & 0x7f800000u, uvec4( 0x7f800000u ) ) );
		}
		${MAIN}`).replace(TEXEL, `vec2 st = vUv * vec2( textureSize( tDiffuse, 0 ) ) - 0.5, w = fract( st );
			ivec2 c = ivec2( floor( st ) );
			vec4 texel = mix( mix( hgOk( c ), hgOk( c + ivec2( 1, 0 ) ), w.x ), mix( hgOk( c + ivec2( 0, 1 ) ), hgOk( c + 1 ), w.x ), w.y );`);
      else console.warn('[hangar] Schein: Eingang nicht begrenzt (three.js geändert?)');
      c.addPass(new OutputPass());
      // Rauschen von ±½ Stufe des 8-Bit-Bilds nach der Umrechnung in sRGB
      // (20.10.2026): Ohne es treppten sanfte Verläufe in Bänder, der Dunst
      // im Schacht, die dunklen Ecken der Halle, der Schein um die Lampen.
      // Dreiecksverteilt (zwei Zufallswerte), fest je Bildpunkt.
      const outPass = c.passes[c.passes.length - 1], OETF = 'gl_FragColor = sRGBTransferOETF( gl_FragColor );';
      if (outPass.material.fragmentShader.split(OETF).length === 2) outPass.material.fragmentShader = outPass.material.fragmentShader.replace(OETF, `${OETF}
				vec2 hgD = fract( sin( vec2( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ), dot( gl_FragCoord.xy, vec2( 39.3468, 11.1357 ) ) ) ) * 43758.5453 );
				gl_FragColor.rgb += ( hgD.x + hgD.y - 1.0 ) / 255.0;`);
      else console.warn('[hangar] Ausgabe: kein Dither (three.js geändert?)');
      // Die Shader der Pässe jetzt übersetzen, solange das Laden ohnehin läuft
      // (die Verdeckung ist darunter der schwerste), dann ein Probebild für
      // die übrigen kleinen. Vollbildpässe zeichnen ohne Lichter.
      const quad = new THREE.Group(), plane = new THREE.PlaneGeometry(2, 2);
      // Ohne Normalen, wie das Vollbild-Dreieck, mit dem die Pässe zeichnen:
      // Ob die Geometrie Normalen hat, steht im Schlüssel eines Programms.
      // Mit ihnen entstanden hier zwölf Zwillinge, die nie jemand benutzte,
      // und das Probebild übersetzte die echten Programme im Stehen: 1,2 s
      // Stillstand bei jedem ersten Besuch, davon 1 s allein der Entrauscher
      // der Verdeckung (13.11.2026 auf Krisz' PC gemessen, jeder Aufruf am
      // Zeichenkontext gestoppt). Die Ausgabe fehlt in der Liste: ihr Pass
      // setzt seine Schalter erst beim ersten Bild (20 ms).
      plane.deleteAttribute('normal');
      const passMats = [ao.gtaoMaterial, ao.pdMaterial, aoMix.material, aoMix.medMaterial,
        bloom.materialHighPassFilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial, bloom.blendMaterial].filter(Boolean);
      for (const m of passMats) quad.add(new THREE.Mesh(plane, m));
      await compileFor(quad, rt, quad);
      plane.dispose();
      // Wächter: Zeichnet das Probebild einen Pass mit einem Programm, das es
      // vorher nicht gab, war das Vorab-Übersetzen umsonst (check:hangar-shader)
      const vorab = new Set(renderer.info.programs ?? []);
      c.render();
      const spaet = passMats.filter((m) => { const p = renderer.properties.get(m).currentProgram; return p && !vorab.has(p); }).length;
      if (spaet) console.warn(`[hangar] Vollbildpässe: ${spaet} von ${passMats.length} Shadern erst beim Probebild übersetzt (three.js geändert?)`);
      else console.info(`[hangar] Vollbildpässe: ${passMats.length} Shader vorab übersetzt`);
      composer = c;
    } catch {
      // ohne Verdeckung weiter, der Dampf dann wieder in der Szene
      if (steam && steam.mesh.parent !== scene) { scene.add(steam.mesh); steam.soft(null); }
    }
  }

  let current = null;      // { group, model, born, mat, info, lift? }
  let leaving = null;      // { group, t0, c }
  // Aufzug: y in Modellmetern (≤ 0 unter dem Boden); wer auf das Ende der
  // Fahrt wartet, steht in wait (auch wenn die Fahrt unterwegs umkehrt)
  const lift = { y: 0, from: 0, to: 0, t0: 0, dur: 0, wait: [] };
  // delay: fährt erst so viel später los (wartet auf das Tor)
  function liftTo(y, ms, delay = 0) {
    return new Promise((done) => {
      lift.wait.push(done);
      if (Math.abs(y - lift.y) < 1e-4) { lift.dur = 0; lift.y = y; settleLift(); return; }
      // fährt sie schon dorthin (Weiterklicken während der Fahrt hinab),
      // bleibt die Fahrt, wie sie ist: Neu angesetzt finge die Kurve wieder
      // bei null an, die Plattform stockte, und jeder Klick verlängerte sie
      if (lift.dur > 0 && Math.abs(y - lift.to) < 1e-4) return;
      // fährt sie schon und kehrt nur um oder ändert das Ziel (schnelles
      // Weiterklicken), rastet nichts neu aus: kein zweites Anfahren (fx.liftGo)
      const moving = lift.dur > 0 && lift.going;
      lift.from = lift.y; lift.to = y; lift.t0 = performance.now() + delay; lift.dur = ms;
      lift.going = moving;
      // neue Fahrt, neuer Halt (SND_HIT vor dem Stillstand); war er schon, holt fx.frame die Schleife wieder
      lift.halted = false;
      lift.last = { from: lift.from, to: y, t0: lift.t0, dur: ms };
    });
  }
  // Fahrkurve: mit Tor die der Spielplattform (sanft wie ein Sinus), sonst
  // ease-in-out kubisch; liftEaseInv sucht die Zeit zu einem Wegstück
  const liftEase = (k) => realHall?.shaft?.gate?.ease?.(k) ?? (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const liftEaseInv = (f) => {
    let a = 0, b = 1;
    for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (liftEase(m) < f) a = m; else b = m; }
    return (a + b) / 2;
  };
  // Schachttor (buildGate): geht zu, sobald die Oberkante des alten Schiffs
  // unter ihm ist, und auf, bevor die des neuen es erreicht. G.run: die
  // laufende Bahn (Richtung, Beginn, Startzeit auf der Bahn, überblendet?);
  // G.pend: Schließen wartet auf freie Bahn unter dem Tor. Wer wartet, steht
  // in G.wait und kommt frei, sobald das Tor steht, auch nach einer Umkehr.
  const gateOf = () => (reduceMotion ? null : realHall?.shaft?.gate ?? null);
  // Höhe des Felds, bei der die Oberkante des Schiffs (oder des höheren
  // Geräts am Wartungsplatz, layDienst) HALL_GATE.clear unter dem Tor ist
  const gateClearY = (G, info) => G.bottom - HALL_GATE.clear - Math.max(info.height, info.dienstTop ?? 0) / hallRoot.scale.x;
  function gateSettle(G) {
    const w = G.wait;
    G.wait = [];
    for (const f of w) f();
  }
  function gateStart(G, dir, t0 = performance.now()) {
    let tau0 = 0, snap = false;
    if (G.run) {
      // Umkehr unterwegs: weiter ab der Stelle der neuen Bahn, die der Lage
      // am nächsten kommt; den Rest überblendet gatePose
      for (const u of G.parts) { u.snap.copy(u.at); u.snapQ.copy(u.q); }
      let best = Infinity;
      for (let i = 0; i <= 125; i++) {
        const tau = (G.T * i) / 125;
        let d = 0;
        for (const u of G.parts) d += gateAt(u.keys[dir], tau, G.v).distanceTo(u.at);
        if (d < best) { best = d; tau0 = tau; }
      }
      snap = true;
    }
    G.run = { dir, t0, tau0, snap };
    // Rest der Bahn; nach einer Umkehr steht das Tor frühestens nach
    // GATE_BLEND_MS (gateFrame), dorthin gehört auch der Anschlag des Tons
    const rest = ((G.T - tau0) * HALL_GATE.ms) / G.T;
    fx.gateGo(dir, snap ? Math.max(rest, GATE_BLEND_MS) : rest, performance.now() - t0);
  }
  function gateClose(info) {
    const G = gateOf();
    if (!G) return null;
    return new Promise((done) => {
      G.wait.push(done);
      if (G.run?.dir === 'close') return;
      if (G.state === 'closed' && !G.run) { gateSettle(G); return; }
      G.pend = { y: gateClearY(G, info), t: performance.now() };
    });
  }
  function gateOpen() {
    const G = gateOf();
    if (!G) return null;
    G.pend = null;
    return new Promise((done) => {
      G.wait.push(done);
      if (G.run?.dir === 'open') return;
      if (G.state === 'open' && !G.run) { gateSettle(G); return; }
      gateStart(G, 'open');
    });
  }
  function gateFrame(now) {
    const G = gateOf();
    if (!G) return;
    if (G.pend && lift.y <= G.pend.y) {
      // ab dem Augenblick, in dem die Oberkante unter dem Tor war, nicht erst
      // ab diesem Bild (bei wenigen Bildern je Sekunde ginge es sonst zu spät zu)
      const L = lift.last, f = L && L.to < L.from ? (G.pend.y - L.from) / (L.to - L.from) : -1;
      const t = f >= 0 && f <= 1 ? Math.min(now, Math.max(G.pend.t, L.t0 + L.dur * liftEaseInv(f))) : now;
      G.pend = null;
      gateStart(G, 'close', t);
    }
    const r = G.run;
    if (!r) return;
    const tau = Math.min(G.T, r.tau0 + ((now - r.t0) * G.T) / HALL_GATE.ms);
    const b = r.snap ? Math.min(1, (now - r.t0) / GATE_BLEND_MS) : 1;
    gatePose(G, r.dir, tau, b);
    if (tau >= G.T && b >= 1) {
      G.run = null;
      G.state = r.dir === 'close' ? 'closed' : 'open';
      fx.gateStop(r.dir, now - (r.t0 + ((G.T - r.tau0) * HALL_GATE.ms) / G.T));
      gateSettle(G);
    }
  }
  // Fahrt hinab: mit Tor so lange, dass es das Feld HALL_GATE.lead vor dem
  // Halt ganz deckt. Es beginnt, wenn die Oberkante des Schiffs darunter ist
  // (bei kc der Fahrzeit), und braucht bis zum Decken G.cover der Bahn.
  function liftDownMs(info, to) {
    const G = gateOf();
    if (!G || !(to < lift.y)) return LIFT_DOWN_MS;
    const kc = liftEaseInv(Math.min(1, Math.max(0, (gateClearY(G, info) - lift.y) / (to - lift.y))));
    return Math.max(LIFT_DOWN_MS, ((G.cover * HALL_GATE.ms) / G.T + HALL_GATE.lead) / Math.max(0.25, 1 - kc));
  }
  // Auffahrt: mit Tor erst auf, dann hinauf. Die Oberkante des Schiffs
  // erreicht das Tor erst, wenn es offen ist; die Fahrt beginnt dafür so
  // viel später wie nötig.
  function liftUp(info) {
    const G = gateOf();
    if (!G) return liftTo(0, LIFT_UP_MS);
    gateOpen();
    const left = G.run ? ((G.T - Math.min(G.T, G.run.tau0 + ((performance.now() - G.run.t0) * G.T) / HALL_GATE.ms)) * HALL_GATE.ms) / G.T + (G.run.snap ? GATE_BLEND_MS : 0) : 0;
    const y0 = lift.y, yc = gateClearY(G, info);
    const reach = y0 < yc ? LIFT_UP_MS * liftEaseInv((yc - y0) / -y0) : 0;
    return liftTo(0, LIFT_UP_MS, Math.max(0, left + GATE_SLACK_MS - reach));
  }
  function settleLift() {
    const w = lift.wait;
    lift.wait = [];
    for (const f of w) f();
  }
  // Dampf und Geräusche zur Mechanik (buildSteam, hangarSound): Anlässe aus
  // frame (Plattform fährt los, rastet ein) und gateStart/gateFrame (Tor
  // läuft, rastet ein). Kam ein Anlass verspätet an (Seite verborgen, dann
  // holte frame die Fahrt nach), bleibt er stumm und ohne Dampf.
  // Lage in der Halle: das Feld liegt mittig um den Ursprung (wie die Crew,
  // die mitfährt), Maße mal Hallenmaßstab k; Dampf nur in der Nähe des
  // Schiffs, das Feld reicht weit hinter die Kamera.
  const rnd = (a, b) => a + Math.random() * (b - a);
  // Höchstens ein Anlass je Art in so vielen ms (20.10.2026, Krisz: „wenn ich
  // den pfeil spamme der das nächste schiff ruft spammt auch dampfgeräusch
  // undso“): Jeder Klick kehrte Plattform und Tor um, und jede Umkehr setzte
  // Zischen, Schlag und Dampf neu an, bis sie sich stapelten.
  const FX_GAP = { liftGo: 1800, liftStop: 1200, vapour: 2500, seam: 1800, gateStop: 900 };
  const fxLast = new Map();
  const fxOk = (key) => {
    const now = performance.now();
    if (now - (fxLast.get(key) ?? -1e9) < FX_GAP[key]) return false;
    fxLast.set(key, now);
    return true;
  };
  const fx = {
    field() {
      const L = realHall?.liftL;
      // Dampf gehört zum gebauten Schacht der Revel & York; der Aufzug einer Spielhalle (own) fährt ohne
      if (!L || !steam || realHall.shaft?.own) return null;
      // das Feld wächst mit der Halle (HALL_GROW)
      const k = hallRoot.scale.x, hx = (L.to[0] - L.from[0] + grow.d.x) * k / 2, hz = (L.to[1] - L.from[1] + grow.d.z) * k / 2;
      const zl = Math.min(hz, ((current?.info.len ?? 20) / 2 + 7) * Math.max(1, k * 0.6));
      return { k, hx, hz, zl };
    },
    // Stoß an den Langseiten des Felds: aus dem Spalt zwischen Feld und
    // Boden nach außen und oben; n je Seite, Stärke w
    edges(t, n, w) {
      const F = this.field();
      if (!F) return;
      const { k, hx, zl } = F;
      n = Math.max(2, Math.round(n * steamK));
      for (const sx of [-1, 1]) for (let i = 0; i < n; i++) {
        // unregelmäßig: Lage, Zeit, Größe und Wucht streuen, sonst steht
        // eine Reihe gleicher Ballen am Rand
        // klein und dicht aus dem Spalt, rasch breit und dünn
        // ein Schwall statt eines Knalls: die Geburten über gut eine halbe
        // Sekunde, die meisten früh
        const z = ((i + rnd(-0.3, 1.3)) / n * 2 - 1) * zl, b = t + 0.65 * rnd(0, 1) ** 2, f = rnd(0.55, 1.25);
        // Startgröße und Drift längs des Rands so, dass sich Nachbarn von
        // Anfang an überlappen: von der anderen Feldseite aus sah eine Reihe
        // getrennter Ballen sonst wie aufgefädelte Watte aus
        steam.puff(b, [sx * (hx + rnd(-0.2, 0.3) * k), rnd(0.05, 0.25) * k, z], [sx * rnd(3, 6) * w * k * f, rnd(1.5, 3.5) * w * k * f, rnd(-1.6, 1.6) * k],
          rnd(2.5, 4) * (0.7 + 0.3 * w), rnd(1.2, 2) * k, rnd(3, 6) * k * (0.6 + 0.4 * w), rnd(0.7, 0.95) * w, rnd(0.5, 0.9) * k, rnd(0.4, 0.9) * k);
        // über den Boden nach außen rollend, unter jedem Stoß: der Teppich
        // verbindet die Ballen darüber. Seine Mitte sitzt so hoch wie ein
        // Drittel seiner Größe: tiefer stak er zur Hälfte im Boden und lag
        // als flacher Fleck da (Krisz 29.10., Bild vom Feldrand)
        const sc = rnd(3.5, 5) * k * (0.6 + 0.4 * w);
        steam.puff(b + 0.08, [sx * (hx + 0.4 * k), 0.3 * sc, z + rnd(-0.5, 0.5) * zl / n], [sx * rnd(1.5, 2.6) * w * k, rnd(0.05, 0.2) * k, rnd(-0.6, 0.6) * k],
          rnd(4, 5.5), rnd(1.2, 1.8) * k, sc, rnd(0.3, 0.4) * w, 0.15 * k, 0.6 * k);
      }
    },
    // Mittelfuge des Tors: beim Einrasten quillt der Dampf hoch
    seam(t, n) {
      const F = this.field();
      if (!F) return;
      const { k, zl } = F;
      n = Math.max(3, Math.round(n * steamK));
      for (let i = 0; i < n; i++) {
        const z = ((i + rnd(-0.4, 1.4)) / n * 2 - 1) * zl, f = rnd(0.5, 1.3);
        steam.puff(t + rnd(0, 0.25) * rnd(0, 1), [rnd(-0.4, 0.4) * k, rnd(0.05, 0.2) * k, z], [rnd(-1.5, 1.5) * k, rnd(2, 4) * k * f, rnd(-0.5, 0.5) * k],
          rnd(2.4, 3.8), rnd(0.6, 1.2) * k, rnd(4, 7) * k, rnd(0.5, 0.75), rnd(0.4, 0.8) * k, rnd(0.3, 0.8) * k);
      }
    },
    // Schwaden aus dem Schacht, solange das Tor aufgeht (warme Luft von unten)
    vapour(t, n, ms) {
      const F = this.field();
      if (!F) return;
      const { k, hx, zl } = F;
      n = Math.max(3, Math.round(n * steamK));
      for (let i = 0; i < n; i++) {
        const z = rnd(-1, 1) * zl, f = i / n;
        steam.puff(t + f * ms / 1000 * 0.8, [rnd(-1, 1) * hx * (0.15 + 0.6 * f), -0.6 * k, z], [rnd(-0.4, 0.4) * k, rnd(1, 1.8) * k, rnd(-0.4, 0.4) * k],
          rnd(3.5, 5), rnd(1.4, 2.2) * k, rnd(4.5, 7) * k, rnd(0.18, 0.28), 0.6 * k, 1 * k);
      }
    },
    // Fährt die Plattform hoch, schiebt sie den warmen Dampf aus dem
    // Schacht vor sich her (die Luft trägt ihn, steamAir): ein Strom über
    // die erste Hälfte der Fahrt aus der ganzen Öffnung, statt dass nur
    // der Schwaden vom Öffnen dasteht
    push(t, n, ms) {
      const F = this.field();
      if (!F) return;
      const { k, hx, zl } = F;
      n = Math.max(3, Math.round(n * steamK));
      for (let i = 0; i < n; i++) {
        const f = (i + rnd(0, 1)) / n;
        steam.puff(t + f * ms / 1000 * 0.5, [rnd(-0.85, 0.85) * hx, -0.8 * k, rnd(-1, 1) * zl], [rnd(-0.3, 0.3) * k, rnd(0.5, 1.2) * k, rnd(-0.3, 0.3) * k],
          rnd(3, 4.5), rnd(1.2, 2) * k, rnd(4, 6.5) * k, rnd(0.16, 0.26) * (1 - 0.5 * f), 0.5 * k, 0.9 * k);
      }
    },
    // Klänge: siehe hangarSound. Anfahren und Fahrschleife beim Losfahren;
    // der Halt kommt aus frame, SND_HIT vor dem Stillstand.
    liftGo(dir, late) {
      if (late > 400 || !fxOk('liftGo')) return;
      sound.rideStart();
      if (dir === 'down') this.edges((performance.now() - T0) / 1000, 10, 0.55);
      else if (realHall?.shaft?.gate) this.push((performance.now() - T0) / 1000, 40, lift.dur);
    },
    liftHalt(dir, late) {
      if (late > 400) { sound.hush(); return; }
      sound.rideHalt(late);
    },
    liftStop(dir, late) {
      if (late > 400 || !fxOk('liftStop')) return;
      if (dir === 'up') this.edges((performance.now() - T0) / 1000, 22, 1);
    },
    // ms: Rest der Bahn ab dem Einsatz, late: so lange läuft sie schon. Der
    // Anschlag der Aufnahme fällt auf das Ende der Bahn.
    gateGo(dir, ms, late) {
      sound.gate(dir, (ms - Math.max(0, late)) / 1000);
      if (late > 400 || dir !== 'open' || !fxOk('vapour')) return;
      this.vapour((performance.now() - T0) / 1000, 60, ms);
    },
    gateStop(dir, late) {
      sound.gateDone();
      if (late > 400 || !fxOk('gateStop')) return;
      if (dir === 'close' && fxOk('seam')) this.seam((performance.now() - T0) / 1000, 40);
    },
    // Lage der Mechanik für die Luft des Dampfs (steamAir), je Bild: Weite
    // der Öffnung quer (open, m: 0 zu, hx ganz offen; schließt das Tor, ist
    // das Feld ab G.cover der Bahn gedeckt, beim Öffnen gibt es die Öffnung
    // erst nach dem Entriegeln frei), Höhe der Plattform, die Kolbenströmung
    // durch die Öffnung (U) und die Kanten des Tors (gv, + öffnend), beide
    // mit der Trägheit der Luft geglättet, und das Schiff auf der Plattform
    // (Halbachsen der Hülle um den Rumpf, steigt mit ihr)
    air: { t: -1, ly: 0, open: 0, jw: 0, U: 0, gv: 0, lv: 0, ship: null, hull: { rx: 1, ry: 1, rz: 1, yc: 0, va: 0 } },
    airAt(now, t) {
      const F = this.field(), A = this.air;
      if (!F) return null;
      const { k, hx, hz } = F, ly = lift.y * k, G = realHall?.shaft?.gate;
      let open = ly < -0.05 * k ? hx : 0;
      if (G?.run) {
        const r = G.run, tau = Math.min(G.T, Math.max(0, r.tau0 + ((now - r.t0) * G.T) / HALL_GATE.ms));
        open = hx * (r.dir === 'close' ? 1 - Math.min(1, tau / G.cover) : Math.min(1, Math.max(0, (tau - (G.T - G.cover)) / G.cover)));
      } else if (G?.state === 'closed') open = 0;
      const dt = A.t < 0 ? 0 : t - A.t;
      if (dt > 1e-4 && dt < 0.5) {
        // die Kanten des Tors nur, solange es läuft: Schließt die ankommende
        // Plattform die Öffnung, bewegt sich kein Flügel
        const lv = (ly - A.ly) / dt, gv = G?.run ? (open - A.open) / dt : 0;
        // Kolben: Querschnitt des Schachts durch die Öffnung, gedeckelt
        const Ut = open > 1e-3 ? Math.max(-1, Math.min(1, (STEAM_AIR.piston * lv * hx) / (open * STEAM_AIR.cap * k))) * STEAM_AIR.cap * k : 0;
        A.U += (Ut - A.U) * (1 - Math.exp(-dt / STEAM_AIR.lagLift));
        A.gv += (gv - A.gv) * (1 - Math.exp(-dt / STEAM_AIR.lagGate));
        A.lv += (lv - A.lv) * (1 - Math.exp(-dt / 0.1));
      } else if (dt >= 0.5 || dt < 0) { A.U = 0; A.gv = 0; A.lv = 0; }
      A.t = t; A.ly = ly; A.open = open; A.k = k; A.hx = hx; A.hz = hz;
      if (open > 1e-3) A.jw = open;
      const c = current;
      if (c?.lift && c.group.visible && c.info) {
        const sc = c.group.scale.x, hy = (c.info.height * sc) / 2;
        const S = (A.ship = A.hull);
        S.rx = c.info.halfW * sc * 1.1 + 0.3 * k; S.rz = (c.info.len / 2) * sc * 1.1 + 0.3 * k; S.ry = hy * 1.15 + 0.2 * k; S.yc = ly + hy;
        // die Luft um den Rumpf höchstens so schnell wie anderthalb Kolben:
        // Bei voller Fahrt (rund 30 m/s) flöge der Dampf sonst in einem Bild
        // aus dem Blick
        S.va = Math.max(-1.5, Math.min(1.5, A.lv / (STEAM_AIR.cap * k))) * STEAM_AIR.cap * k;
      } else A.ship = null;
      return A;
    },
    // je Bild: Teilchen durch die Luft; der Ton folgt der Mechanik. Fehlt er
    // zu einem laufenden Tor oder einer Fahrt (Seite war verborgen, Ton eben
    // eingeschaltet, Klänge erst jetzt geladen), setzt er dort ein, wo die
    // Bewegung steht.
    frame(now, t) {
      if (steam) steam.frame(t, this.airAt(now, t));
      const G = realHall?.shaft?.gate;
      let cover = 0;
      if (G?.run) {
        const r = G.run, tau = Math.min(G.T, Math.max(0, r.tau0 + ((now - r.t0) * G.T) / HALL_GATE.ms));
        cover = r.dir === 'close' ? tau / G.T : 1 - tau / G.T;
        if (!sound.gating && sound.live && now >= r.t0 && tau < G.T) sound.gate(r.dir, Math.max(((G.T - tau) * HALL_GATE.ms) / G.T, r.snap ? r.t0 + GATE_BLEND_MS - now : 0) / 1000);
      } else if (G?.state === 'closed') cover = 1;
      if (lift.going && !lift.halted && !sound.riding && sound.live) sound.rideOn();
      sound.space(THREE.MathUtils.clamp(-lift.y / 36, 0, 1), cover);
    },
  };
  // Tiefe für ein Schiff, in Modellmetern der Halle
  // Mit Schacht fährt das Feld mindestens auf seinen Grund (36 m wie im
  // Spiel); braucht ein Schiff mehr, wächst er mit (fit, nur nach unten).
  const liftDepth = (info) => {
    const d = LIFT_DEPTH + info.height / hallRoot.scale.x, sh = realHall?.shaft;
    if (!sh) return d;
    sh.fit(Math.max(d, sh.depth));
    // eigener Aufzug der Halle: nicht tiefer als der Fahrweg der Plattform
    return Math.min(Math.max(d, sh.depth0), sh.max ?? Infinity);
  };
  // Schachtlicht an einer Stelle der Schachtachse (Höhe y im Schachtraum),
  // als Helligkeit gemittelt über oben und die vier Seiten: hebt dort die
  // Abdunkelung von Schiff und Crew auf. Ohne die Lampen der Plattform.
  const PIT_NORMALS = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
  const pitOut = [0, 0, 0], pitP = [0, 0, 0];
  function pitAt(y) {
    const sh = realHall?.shaft, on = hallPit.k.value.x;
    if (!sh?.lights || !on) return 0;
    pitOut.fill(0); pitP[1] = y;
    const bx = hallPit.blink.value.x;
    for (const q of sh.lights) {
      if (q.kind & 2) continue;
      for (const n of PIT_NORMALS) pitLight(q, pitP, n, pitOut, (q.kind & 1 ? bx : 1) / PIT_NORMALS.length);
    }
    return lum(pitOut) * PIT_GAIN * on;
  }
  const pitState = { t0: 0 };
  // Abdunkeln im Schacht: Farbe und Spiegelung je Material, die Lichter
  // (Leuchtkarten) bleiben. Die Materialien gehören dem Objekt allein.
  // cool (0..1) färbt dazu zum Dunst des Schachts hin (SHAFT_TINT).
  const dimTint = new THREE.Color();
  function dimIn(dim, f, cool = 0) {
    if (dim.f === f && dim.cool === cool) return;
    dim.f = f; dim.cool = cool;
    dimTint.setRGB(...SHAFT_TINT.map((v) => 1 + (v - 1) * cool));
    for (const [m, b] of dim.base) {
      m.color.copy(b.c).multiplyScalar(f).multiply(dimTint);
      m.envMapIntensity = b.e * f;
    }
  }
  function dimOf(mats) {
    const base = new Map();
    for (const m of mats) if (m?.color && !base.has(m)) base.set(m, { c: m.color.clone(), e: m.envMapIntensity ?? 1 });
    return { f: 1, cool: 0, base };
  }
  // wie weit unten (0..1), solange die Schachtlampen an sind
  const shaftCool = (y) => THREE.MathUtils.smoothstep(-y, 0.5, LIFT_DARK) * hallPit.k.value.x;
  let homeTgt = null;      // Blickziel der Startansicht des aktuellen Schiffs
  let frameFn = null;
  // Zeichenkontext verloren (Treiber zurückgesetzt, Grafikspeicher voll):
  // three.js hält ihn zur Rückgabe offen (preventDefault in WebGLRenderer),
  // die Seite erfährt beides über onLost(true/false). Was beim Laden einmal
  // gezeichnet wurde (Umgebungskugeln, Hallenschatten), ist im neuen Kontext
  // leer; neu aufbauen muss es die Seite.
  // Hört noch niemand zu (während des Aufbaus, vor halter.auf), merkt sich
  // die Bühne, was sie zu melden hatte: [true] oder, ist der Kontext schon
  // zurück, [true, false]. onLost reicht es dem Horcher nach; sonst bliebe
  // die Seite ohne Meldung vor einer leeren Bühne stehen und lüde auch bei
  // der Rückkehr des Kontexts nicht neu.
  let lostFn = null, lostOffen = null;
  const lostSag = (lost) => {
    if (lostFn) lostFn(lost);
    else if (tot) return;
    else if (lost) lostOffen = [true];
    else lostOffen?.push(false);
  };
  renderer.domElement.addEventListener('webglcontextlost', () => { texQuiet = true; lostSag(true); });
  renderer.domElement.addEventListener('webglcontextrestored', () => lostSag(false));
  // schon während der Pausen des Aufbaus verloren (kontextWeg oben)
  if (kontextWeg) { texQuiet = true; lostSag(true); if (!renderer.getContext().isContextLost()) lostSag(false); }
  let token = 0;
  let liveryKey = 'werk';
  let makerCode = '';
  const fade = { from: null, to: null, t0: 0 };

  function paintFor(maker, key) {
    const lv = LIVERIES[key] || LIVERIES.werk;
    const cols = lv.colors || MAKER_PAINT[maker] || DEFAULT_PAINT;
    return { cols: cols.map((c) => new THREE.Color(c)), pattern: lv.pattern };
  }
  function applyPaint(mat, p) {
    const u = mat.userData.u;
    u.uPrim.value.copy(p.cols[0]); u.uSec.value.copy(p.cols[1]); u.uAcc.value.copy(p.cols[2]);
    u.uPattern.value = p.pattern;
  }

  // Erstes Bild: Halle und Schiff erscheinen zusammen, die Leinwand blendet
  // auf. Wartet das Schiff zu lange auf die Halle, kommt es allein.
  let revealed = false;
  function reveal() {
    if (revealed) return;
    revealed = true;
    life.root.visible = !REAL || life.isRigged();
    const el = renderer.domElement;
    if (!reduceMotion) el.style.transition = 'opacity .45s ease-out';
    el.style.opacity = '1';
  }
  const sleep = (ms) => lebt(new Promise((r) => setTimeout(r, ms)));

  // ─── Werkhalle: Bühne, Licht, Fahrt der Kamera ──────────────────────────
  // Bodenfahrzeuge (Seitenvertrag ort 'werk') stehen in der Werkhalle auf
  // der Hebebühne (werkVeh, current.werk), die Schiffe in der Halle. Wer
  // eines wählt, während die Bühne woanders steht, fährt mit der Kamera
  // durch den Durchgang der Westnische hinüber (werkIn, werkOut); in der
  // Werkhalle tauscht die Bühne wie das Feld der Halle (werkSwap).
  const sine = (k) => 0.5 - 0.5 * Math.cos(Math.PI * THREE.MathUtils.clamp(k, 0, 1));
  // Tor (v offen 0..1) und Bühne (v Höhe) fahren wie der Aufzug: werkMove
  // setzt an (t0 auch später), werkStep führt je Bild nach; wer auf das Ende
  // wartet, steht in M.wait, auch über eine Umkehr hinweg.
  function werkMove(M, v, ms, t0 = performance.now()) {
    return new Promise((done) => {
      M.wait.push(done);
      if (M.dur && Math.abs(v - M.to) < 1e-4) return;
      if (ms <= 0 || (!M.dur && Math.abs(v - M.v) < 1e-4)) { M.dur = 0; M.v = v; werkSettle(M); return; }
      M.from = M.v; M.to = v; M.t0 = t0; M.dur = ms;
    });
  }
  function werkSettle(M) {
    const w = M.wait;
    M.wait = [];
    for (const f of w) f();
  }
  function werkStep(M, now) {
    if (!M.dur) return;
    const k = (now - M.t0) / M.dur;
    M.v = M.from + (M.to - M.from) * sine(k);
    if (k >= 1) { M.v = M.to; M.dur = 0; werkSettle(M); }
  }
  // Leuchte (Reihe, Spot): geht ab t mit ihrem Flackern an oder in
  // WERK_OFF_MS aus; lampNow ohne Übergang
  const lampAt = (L, curve, now) => (L.to ? (now < L.t ? L.from : flicker(curve, now - L.t)) : L.from * (1 - THREE.MathUtils.clamp((now - L.t) / WERK_OFF_MS, 0, 1)));
  function lampSet(L, curve, to, at = performance.now()) {
    L.from = lampAt(L, curve, performance.now());
    L.to = to; L.t = at;
  }
  const lampNow = (L, to) => { L.to = to; L.from = 0; L.t = -1e9; };

  // werkVeh: das Fahrzeug auf der Bühne (bleibt beim Hinausfahren stehen, bis
  // das Tor hinter der Kamera zu ist); werkParked: das Schiff, das beim
  // Hineinfahren unten in der Halle bleibt, bis Feld und Tor unten sind
  let werkVeh = null, werkParked = null, hallShown = true;
  // werkWait: Fahrt hinein, deren Bänder noch aus sind ({ t0, arrive })
  let werkWait = null;
  const lookDir = new THREE.Vector3();
  // Bänder an, wenn die Kamera nah am Tor ist und hineinsieht (WERK_LOOK),
  // spätestens bei der Ankunft; einzeln von hinten nach vorn (WERK_STUFEN),
  // der Spot nach dem letzten
  function werkLookIn(now) {
    const W = realHall.werk, k = hallRoot.scale.x, w = werkWait;
    const ahead = camera.position.x / k - WERK.tor.x - wkX();
    camera.getWorldDirection(lookDir);
    const deg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(-lookDir.x, -1, 1)));
    const ok = ahead <= WERK_LOOK.near && deg <= WERK_LOOK.deg && W.tor.v >= WERK_LOOK.tor;
    if (!ok && trip && now < w.arrive) return;
    const last = (W.rows.length - 1) * WERK_STUFEN.abstand;
    W.rows.forEach((L, i) => lampSet(L, WERK_FLICKER, 1, now + i * WERK_STUFEN.abstand));
    lampSet(W.spot, WERK_SPOT_FLICKER, 1, now + last + WERK_STUFEN.spot);
    werkWait = null;
    console.info(`[hangar] Werkhalle: Licht an nach ${((now - w.t0) / 1000).toFixed(1)} s, ${ahead.toFixed(1)} m vor dem Tor, Blick ${deg.toFixed(0)}° neben der Richtung hinein, Tor ${Math.round(W.tor.v * 100)} % offen${ok ? '' : ' (bei der Ankunft)'}; ${W.rows.length} Bänder je ${WERK_STUFEN.abstand} ms, Spot nach ${((last + WERK_STUFEN.spot) / 1000).toFixed(1)} s (${((now + last + WERK_STUFEN.spot - w.arrive) / 1000).toFixed(1)} s nach der Ankunft)`);
  }
  function werkDropParked() {
    const c = werkParked;
    werkParked = null;
    if (c && c !== current) { scene.remove(c.group); release(c); }
  }
  // Werkhalle leer: Fahrzeug weg, Licht aus, Bühne unten; so wartet sie
  // hinter geschlossenem Tor auf die nächste Einfahrt
  function werkClear() {
    const W = realHall?.werk;
    if (!W) return;
    if (werkVeh && werkVeh !== current) { scene.remove(werkVeh.group); release(werkVeh); }
    werkVeh = null;
    werkWait = null;
    werkU.foot.value = null;
    for (const L of W.rows) lampNow(L, 0);
    lampNow(W.spot, 0);
    werkMove(W.buehne, WERK_PAD_DOWN, 0);
  }
  // Halle beim Start in der Werkhalle: Feld unten, Tor zu, wie nach einer
  // Einfahrt (dann fährt das nächste Schiff von unten herauf)
  function hallShut(info) {
    const G = gateOf();
    if (!G || !realHall?.lift) return;
    lift.dur = 0; lift.y = -liftDepth(info); lift.regroup = true;
    settleLift();
    if (G.run || G.state !== 'closed') { G.run = null; G.pend = null; gatePose(G, 'close', G.T); G.state = 'closed'; gateSettle(G); }
  }
  // Zeit von liftUp bis oben, bei geschlossenem Tor und Feld unten
  function liftUpMs(info) {
    const G = gateOf();
    if (!G) return LIFT_UP_MS;
    const y0 = -liftDepth(info), yc = gateClearY(G, info);
    const reach = y0 < yc ? LIFT_UP_MS * liftEaseInv((yc - y0) / -y0) : 0;
    return Math.max(0, HALL_GATE.ms + GATE_SLACK_MS - reach) + LIFT_UP_MS;
  }

  // Fahrzeug im Licht der Werkhalle: werkShader hinter dem eigenen Shader,
  // Programm mit eigenem Schlüssel; keine Schatten der Hallenlampen
  function werkLit(m) {
    if (!m?.isMeshStandardMaterial || m.userData.werkLit) return m;
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = werkShader(m, prev);
    m.customProgramCacheKey = () => `${key}|werk`;
    m.userData.werkLit = true;
    m.needsUpdate = true;
    return m;
  }
  function werkDress(root, extra = []) {
    root.traverse((n) => {
      if (!n.isMesh) return;
      n.castShadow = false; n.receiveShadow = false;
      for (const m of [].concat(n.material)) werkLit(m);
    });
    for (const m of extra) werkLit(m);
  }
  // getauschte Waffe am Fahrzeug: eigene Kopie der Vorlage mit Materialien
  // im Licht der Werkhalle (die Vorlage bleibt für die Schiffe)
  const werkTpls = new WeakMap();
  function werkTpl(tpl) {
    if (!werkTpls.has(tpl)) {
      const o = tpl.clone(true), copies = new Map();
      const one = (m) => { if (!copies.has(m)) copies.set(m, werkLit(m.clone())); return copies.get(m); };
      o.traverse((n) => {
        if (!n.isMesh) return;
        n.castShadow = false; n.receiveShadow = false;
        n.material = Array.isArray(n.material) ? n.material.map(one) : one(n.material);
      });
      werkTpls.set(tpl, prepare(o).then(() => o));
    }
    return werkTpls.get(tpl);
  }
  // Lage auf der Bühne (Bug zum Durchgang) und Blickziel der Startansicht
  function werkPlace(ship) {
    const k = hallRoot.scale.x, F = WERK.feld;
    ship.userData.baseY = 0.02; ship.userData.yaw = WERK_YAW;
    ship.rotation.y = WERK_YAW;
    ship.position.set((F.x + wkX()) * k, 0.02 + realHall.werk.buehne.v * k, F.z * k);
  }
  const werkTarget = (info) => new THREE.Vector3((WERK.feld.x + wkX()) * hallRoot.scale.x, Math.max(1.2, info.height * 0.45 + 0.3), WERK.feld.z * hallRoot.scale.x);

  // Schatten des Fahrzeugs auf Boden und Bühne (hgWkFoot): einmal je
  // Fahrzeug von oben, weiß auf schwarz, in der Ruhelage auf der Bühne.
  // Rechts im Bild ist +x, oben -z (Kamera mit oben = -z).
  let footRT = null;
  const footCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 100);
  const footMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  function werkFoot(c) {
    const F = WERK.feld, k = hallRoot.scale.x, g = c.group;
    const s = Math.max(c.info.len, 2 * c.info.halfW) / k + 3, h = (s / 2) * k;
    if (!footRT) {
      footRT = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: false });
      footRT.texture.generateMipmaps = false;
    }
    footCam.left = -h; footCam.right = h; footCam.top = h; footCam.bottom = -h;
    footCam.near = 1; footCam.far = 200 * k;
    const fx = (F.x + wkX()) * k;
    footCam.position.set(fx, 100 * k, F.z * k);
    footCam.up.set(0, 0, -1);
    footCam.lookAt(fx, 0, F.z * k);
    footCam.updateProjectionMatrix(); footCam.updateMatrixWorld();
    const pose = [g.position.y, g.visible];
    g.position.y = g.userData.baseY; g.visible = true; g.updateMatrixWorld(true);
    const off = [];
    for (const o of scene.children) if (o !== g && o.visible) { o.visible = false; off.push(o); }
    const keep = { bg: scene.background, fog: scene.fog, om: scene.overrideMaterial, rt: renderer.getRenderTarget(), cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), su: renderer.shadowMap.needsUpdate };
    try {
      scene.background = null; scene.fog = null; scene.overrideMaterial = footMat;
      renderer.shadowMap.needsUpdate = false;
      renderer.setClearColor(0x000000, 1);
      renderer.setRenderTarget(footRT);
      renderer.clear();
      renderer.render(scene, footCam);
    } finally {
      renderer.setRenderTarget(keep.rt);
      renderer.setClearColor(keep.cc, keep.ca);
      renderer.shadowMap.needsUpdate = keep.su;
      scene.background = keep.bg; scene.fog = keep.fog; scene.overrideMaterial = keep.om;
      for (const o of off) o.visible = true;
      [g.position.y, g.visible] = pose; g.updateMatrixWorld(true);
    }
    werkU.foot.value = footRT.texture;
    werkU.footB.value.set(F.x - s / 2, F.z + s / 2, 1 / s, 0);
  }

  // Je Bild: Tor, Bühne, Licht und Sichtbarkeit. Die Halle ist aus, solange
  // die Kamera in der Werkhalle ist und das Tor zu (Crew, Dampf, Schacht und
  // Einrichtung kosten dann nichts), die Werkhalle umgekehrt ebenso.
  const WL = WERK_LIGHT;
  // Torblatt der Garage: Bahn des Spiels (Stützstellen t, dy) bei Zeit x
  const gateDy = (t, dy, x) => {
    if (!dy?.length) return 0;
    if (x <= t[0]) return dy[0];
    for (let i = 1; i < t.length; i++) if (x <= t[i]) return dy[i - 1] + ((dy[i] - dy[i - 1]) * (x - t[i - 1])) / (t[i] - t[i - 1]);
    return dy.at(-1);
  };
  function werkFrame(now) {
    const W = realHall.werk, F = WERK.feld, k = hallRoot.scale.x;
    werkStep(W.tor, now); werkStep(W.buehne, now);
    if (werkWait) werkLookIn(now);
    werkU.k.value = k;
    // niedrig: eine Leuchte je Band statt zwei, zusammen etwa so hell wie zuvor fünf mal 2,6
    const rowI = WL.rowI * (WK_JE > 1 ? 1 : 1.45);
    let sum = 0;
    W.rows.forEach((L, i) => {
      const v = lampAt(L, WERK_FLICKER, now), I = rowI * v;
      sum += v;
      for (let j = 0; j < WK_JE; j++) werkU.c.value[i * WK_JE + j].setX(j < W.rowLamps[i] ? WL.row[0] * I : 0).setY(j < W.rowLamps[i] ? WL.row[1] * I : 0).setZ(j < W.rowLamps[i] ? WL.row[2] * I : 0);
      werkU.glow.value[i] = v;
    });
    const sv = lampAt(W.spot, WERK_SPOT_FLICKER, now), SI = WL.spotI * sv;
    werkU.c.value[WK_SPOT].setX(WL.spot[0] * SI).setY(WL.spot[1] * SI).setZ(WL.spot[2] * SI);
    W.spotMat.color.setRGB(WL.dark + WL.spot[0] * WL.glow * 1.4 * sv, WL.dark + WL.spot[1] * WL.glow * 1.4 * sv, WL.dark + WL.spot[2] * WL.glow * 1.4 * sv);
    werkU.c.value[WK_SPILL].setX(WL.spill[0] * WL.spillI).setY(WL.spill[1] * WL.spillI).setZ(WL.spill[2] * WL.spillI);
    werkU.tor.value.set(WERK.tor.x, W.tor.v, WL.torAmb, 0);
    const avg = sum / W.rows.length, a = WL.amb0 + WL.ambK * avg + 0.04 * sv;
    // Arbeitsplätze: mit den Reihen an (Mittel ihrer Helligkeit)
    const BL = WERK_BODEN_LICHT, bi = BL.staerke * avg;
    W.bodenLicht.forEach((an, z) => werkU.c.value[WK_ROW_N + z].setX(an ? BL.farbe[0] * bi : 0).setY(an ? BL.farbe[1] * bi : 0).setZ(an ? BL.farbe[2] * bi : 0));
    werkU.amb.value.setRGB(WL.amb[0] * a, WL.amb[1] * a, WL.amb[2] * a);
    werkU.env.value = WL.env0 + WL.envK * avg;
    // Torblätter: auf mit der Bahn „open“, zu mit „close“ (ab offen), so
    // schnell, dass die ganze Bahn in WERK.tor.ms passt
    const opening = W.tor.to >= W.tor.from, x = (opening ? W.tor.v : 1 - W.tor.v) * W.gateSec;
    for (const l of W.leaves) l.node.position.y = l.y0 + (opening ? gateDy(W.gateT, l.open, x) : (l.open?.at(-1) ?? 0) + gateDy(W.gateT, l.close, x));
    W.pad.position.y = W.buehne.v;
    const foot = werkVeh && werkU.foot.value ? 1 : 0;
    werkFootPad.value = foot;
    werkFootFloor.value = foot * THREE.MathUtils.smoothstep(W.buehne.v, -0.6, 0);
    const open = !!trip || W.tor.v > 1e-3 || W.tor.dur > 0;
    const inside = ort === 'werk' || open;
    // Tor und Stirn: im Licht der Werkhalle nur hinter geschlossenem Tor von innen
    const lit = ort === 'werk' && !open ? 1 : 0;
    if (lit !== W.vornLit) {
      W.vornLit = lit;
      for (const o of W.vorn) if (o.userData.werkSets) o.material = o.userData.werkSets[lit];
    }
    if (inside !== W.innenShown) {
      W.innenShown = inside;
      W.raum.visible = inside;
      for (const o of W.innen) o.visible = inside;
    }
    W.beam.visible = sv > 0.01 && inside;
    W.beamU.hgBeam.value = sv;
    if (werkVeh) {
      const g = werkVeh.group;
      g.position.set((F.x + wkX()) * k, g.userData.baseY + W.buehne.v * k, F.z * k);
      g.rotation.y = WERK_YAW;
      g.visible = inside;
    }
    const hallOn = ort === 'halle' || open;
    if (hallOn !== hallShown) {
      hallShown = hallOn;
      realHall.model.visible = hallOn;
      if (leitScreen) leitScreen.mesh.visible = hallOn;
      if (steam) steam.mesh.visible = hallOn;
      if (hallOn) life.root.visible = !REAL || (revealed && life.isRigged());
    }
    if (!hallOn) life.root.visible = false;
  }
  const werkBusy = (now) => {
    const W = realHall?.werk;
    if (!W) return false;
    if (W.tor.dur || W.buehne.dur) return true;
    // bis die Lampe ausgeflackert ist (WERK_FLICKER, WERK_SPOT_FLICKER) oder aus
    const n = Math.max(WERK_FLICKER.at(-1)[0], WERK_SPOT_FLICKER.at(-1)[0], WERK_OFF_MS) + 100;
    for (const L of W.rows) if (now - L.t < n && now > L.t - 60000) return true;
    return now - W.spot.t < n && now > W.spot.t - 60000;
  };

  // Fahrt der Kamera, in Hallenmetern: durch pts, mit dem Blick von look0
  // über den Weg voraus zu look1; Dauer aus der Weglänge (WERK_TRIP),
  // mindestens minMs. at(x): Zeit ab Beginn (ms), zu der die Kamera die
  // Ebene x kreuzt. Unterwegs ruht die Steuerung; ev: [ms, fn] auf der Uhr
  // der Fahrt.
  function tripPlan(pts, minMs = 0) {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const len = curve.getLength();
    const ms = Math.max(minMs, 1000 * THREE.MathUtils.clamp(WERK_TRIP.a + len / WERK_TRIP.v, WERK_TRIP.min, WERK_TRIP.max));
    const at = (x) => {
      let d0 = curve.getPointAt(0).x - x;
      for (let i = 1; i <= 240; i++) {
        const u = i / 240, d = curve.getPointAt(u).x - x;
        if (Math.sign(d) !== Math.sign(d0)) return (ms * Math.acos(1 - 2 * u)) / Math.PI;
        d0 = d;
      }
      return ms;
    };
    return { pts, curve, len, ms, at };
  }
  // hold: so lange steht die Kamera erst am Start (das Tor hinter ihr geht
  // auf) und dreht sich derweil schon zum Weg
  function tripStart(plan, look0, look1, ev = [], t0 = performance.now(), hold = 0) {
    fly = null; onPoint = false; touched = false; panned = false; panLive = 0;
    controls.enabled = false;
    // Was die Dämpfung vom letzten Ziehen noch nachlaufen ließe, ist mit der
    // Fahrt vorbei: einmal ohne Dämpfung ganz angewandt (das Bild setzt gleich
    // tripStep). Sonst ruhte es während der Fahrt und drehte die Kamera nach
    // der Ankunft weiter (Aufnahme: 6 m zur Seite).
    controls.enableDamping = false; controls.update(); controls.enableDamping = true;
    let end;
    const done = new Promise((r) => { end = r; });
    const p0 = plan.curve.getPointAt(0), d0 = look0.clone().sub(p0);
    trip = { ...plan, t0, hold, side1: {}, side2: {}, look0: look0.clone(), look1: look1.clone(), d0: d0.clone().normalize(), r0: d0.length(), ev: ev.map(([at, fn]) => ({ at, fn, ran: false })), done, end, look: new THREE.Vector3(), ahead: new THREE.Vector3(), here: new THREE.Vector3(), dir: new THREE.Vector3(), dirA: new THREE.Vector3(), dirB: new THREE.Vector3() };
    tripStep(t0);
    return done;
  }
  // Blickrichtung zwischen a und b (Einheitsvektoren) als Schwenk: Gierwinkel
  // auf dem kürzeren Weg, Neigung linear. Ein Mischen der Blickpunkte lief
  // bei der Fahrt hinaus durch die Kamera hindurch, der Blick sprang in
  // einem Bild um 180 Grad (Garage rückwärts, dann die Halle). side: Seite
  // des Schwenks je Fahrt. Fast genau kehrt (hinaus aus der Ansicht von
  // vorn) bleibt er auf ihr, der kürzere Weg wechselte sonst zwischen zwei
  // Bildern von links nach rechts.
  function panDir(a, b, t, out, side) {
    const ya = Math.atan2(a.x, a.z), yb = Math.atan2(b.x, b.z);
    const pa = Math.asin(THREE.MathUtils.clamp(a.y, -1, 1)), pb = Math.asin(THREE.MathUtils.clamp(b.y, -1, 1));
    let dy = yb - ya;
    dy -= Math.PI * 2 * Math.round(dy / (Math.PI * 2));
    if (side) {
      if (side.s && Math.sign(dy) !== side.s && Math.abs(dy) > Math.PI - 0.6) dy += side.s * Math.PI * 2;
      else if (Math.abs(dy) > 1e-4) side.s = Math.sign(dy);
    }
    const y = ya + dy * t, p = pa + (pb - pa) * t;
    return out.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
  }
  function tripStep(now) {
    const P = trip, k = hallRoot.scale.x, e = now - P.t0, f = THREE.MathUtils.clamp((e - P.hold) / P.ms, 0, 1), u = sine(f);
    P.curve.getPointAt(u, P.here);
    camera.position.copy(P.here).multiplyScalar(k);
    P.curve.getPointAt(Math.min(1, u + 0.12), P.ahead);
    // Blick: vom Ziel des Starts über den Weg voraus zum Ziel der Ankunft,
    // als Richtung geschwenkt; der Abstand des Blickpunkts mischt mit. Wartet
    // sie erst (hold), hat sie sich bis zum Losfahren (mindestens 1,2 s) zum
    // Weg gedreht: Halb gedreht sah sie im Tor auf dessen Rahmen und die
    // Wand der Nische.
    const s1 = THREE.MathUtils.smoothstep(Math.max(u / 0.3, P.hold > 0 ? e / Math.max(P.hold, 1200) : 0), 0, 1), s2 = THREE.MathUtils.smoothstep(u, 0.55, 1);
    const ra = Math.max(0.5, P.ahead.distanceTo(P.here)), r1 = P.look1.distanceTo(P.here);
    const dA = P.dirB.subVectors(P.ahead, P.here);
    if (dA.lengthSq() < 1e-8) dA.copy(P.d0); else dA.normalize();
    panDir(P.d0, dA, s1, P.dir, P.side1);
    const d1 = r1 > 1e-4 ? P.dirB.subVectors(P.look1, P.here).divideScalar(r1) : P.dirB.copy(P.dir);
    panDir(P.dirA.copy(P.dir), d1, s2, P.dir, P.side2);
    const r = THREE.MathUtils.lerp(THREE.MathUtils.lerp(P.r0, ra, s1), r1, s2);
    P.look.copy(P.here).addScaledVector(P.dir, r);
    if (f >= 1) P.look.copy(P.look1);
    P.look.multiplyScalar(k);
    controls.target.copy(P.look);
    camera.lookAt(P.look);
    for (const e of P.ev) if (!e.ran && now >= P.t0 + e.at) { e.ran = true; e.fn(); }
    if (f < 1) return;
    trip = null;
    // Im Leitstand bleibt die Steuerung aus: Die Kamera steht näher am
    // Schirm, als OrbitControls sie ans Schiff ließe (leitGo, leitLeave)
    if (!post) {
      controls.enabled = true;
      controls.update();
      // Der Abstand der Ankunft gilt: camWant stammte noch von vor der Fahrt,
      // die Kamera glitt sonst danach auf ihn zurück (Ursa: 0,8 m hinaus)
      camWant = camera.position.distanceTo(controls.target);
      camRef = 0;
    }
    P.end();
  }
  // Liegt die Strecke a-b im Quader um c (halbe Maße sx, sz, Höhe sy)?
  function segHits(a, b, c, sx, sy, sz) {
    const p = new THREE.Vector3();
    for (let i = 0; i <= 16; i++) {
      p.lerpVectors(a, b, i / 16);
      if (Math.abs(p.x - c.x) < sx && Math.abs(p.z - c.z) < sz && p.y < sy) return true;
    }
    return false;
  }
  // Quader eines Schiffs auf dem Feld in Hallenmetern (halbe Breite und
  // Länge, Höhe, mit Rand); sc: Maßstab seiner Gruppe (werkRescale)
  const shipBox = (info, sc, k) => ({ sx: (info.halfW * sc) / k + 2, sy: (info.height * sc) / k + 1.5, sz: (info.len / 2) * sc / k + 2 });
  // Trifft die Fahrt das Schiff dort, wo es steht, wenn die Kamera
  // vorbeikommt? liftY(t): Aufzug zur Zeit t. Ein Schiff, das schon
  // hinabfährt, ist meist unter dem Boden, bevor die Kamera über dem Feld
  // ist; ein fester Quader schickte sie um sein Ende herum (Carrack: bis an
  // die Stirnwand und dicht an den Aufzugsturm).
  function tripHits(plan, t0, box, liftY) {
    const p = new THREE.Vector3();
    for (let i = 0; i <= 64; i++) {
      const f = i / 64;
      plan.curve.getPointAt(sine(f), p);
      if (Math.abs(p.x) < box.sx && Math.abs(p.z) < box.sz && p.y < liftY(t0 + f * plan.ms) + box.sy) return true;
    }
    return false;
  }
  // Höhe des Aufzugs zur Zeit t auf seiner laufenden Fahrt
  const liftAt = (t) => (lift.dur > 0 ? lift.from + (lift.to - lift.from) * liftEase(THREE.MathUtils.clamp((t - lift.t0) / lift.dur, 0, 1)) : lift.y);
  // Weg zwischen einem Punkt in der Halle (hallP) und einem in der
  // Werkhalle (werkP), in Hallenmetern: vor der Nische auf Türhöhe, durch
  // Durchgang und Tunnel, außen um Schiff und Fahrzeug herum. 'in' von der
  // Halle hinüber, 'out' zurück. vehSc: Maßstab der Fahrzeuggruppe; hinaus
  // hat werkRescale sie schon mitgenommen (sonst zählte das Fahrzeug nur so
  // groß, wie es im Maßstab des Schiffs wäre, und die Kamera fuhr hindurch).
  function werkPath(dir, hallP, werkP, box, vehInfo, vehSc = 1) {
    // alles westlich der Halle rückt mit ihrer Westwand (wx, HALL_GROW)
    const k = hallRoot.scale.x, T = WERK.tuer, F = WERK.feld, B = WERK.bahn, wx = wkX();
    // hinein tief durch den Durchgang; hinaus auf der Höhe, auf der die
    // Kamera in der Werkhalle steht (höchstens 55 % des Durchgangs), dann
    // erst vor der Nische hinauf zu hallP
    const yd = dir === 'out' ? THREE.MathUtils.clamp(werkP.y, B.y, T.h * 0.55) : Math.min(B.y, T.h * 0.55);
    const pts = [hallP.clone()];
    if (hallP.x > B.vor + wx) {
      const a = new THREE.Vector3(B.vor + wx, THREE.MathUtils.lerp(yd, hallP.y, 0.45), hallP.z * 0.3);
      // box (shipBox): außen um das Schiff herum, wenn die Fahrt es sonst trifft (tripHits)
      if (box && segHits(hallP, a, new THREE.Vector3(), box.sx, box.sy, box.sz)) pts.push(new THREE.Vector3(0, Math.max(hallP.y, yd + 1), (hallP.z > 0.5 ? 1 : -1) * (box.sz + 1.5)));
      pts.push(a);
    }
    // Hinter dem Tor auf der Achse, wenn der Punkt in der Werkhalle tiefer
    // liegt; nahe am Tor nur, wenn die Gerade zu ihm nicht durch den
    // Durchgang ginge. Die Ansicht von vorn (WERK_HOME_DIR) steht vor diesem
    // Punkt: Die Kamera fuhr sonst an ihr vorbei und wieder zurück.
    const nP = new THREE.Vector3(T.x + B.nische + wx, yd, 0), ax = WERK.raum.x[1] - B.aus + wx;
    const f = (T.x - nP.x) / Math.min(-1e-3, werkP.x - nP.x), zc = f * werkP.z, yc = yd + f * (werkP.y - yd);
    pts.push(nP);
    if (werkP.x < ax - 1) pts.push(new THREE.Vector3(ax, yd + 0.2, 0));
    else if (Math.abs(zc) > T.b / 2 - 1.5 || yc < 0.6 || yc > T.h - 1) pts.push(new THREE.Vector3(werkP.x, yd + 0.2, 0));
    if (vehInfo) {
      const q = vehSc / k, vx = (vehInfo.len / 2) * q + 2, vz = vehInfo.halfW * q + 2, vy = vehInfo.height * q + 1.2;
      if (segHits(pts.at(-1), werkP, new THREE.Vector3(F.x + wx, 0, F.z), vx, vy, vz)) pts.push(new THREE.Vector3(F.x + wx + vx * 0.3, Math.max(werkP.y, vy + 0.5), F.z + (werkP.z >= F.z ? 1 : -1) * (vz + 2)));
    }
    pts.push(werkP.clone());
    return dir === 'in' ? pts : pts.reverse();
  }
  // Maßstab für das neue Schiff oder Fahrzeug, ohne dass das Bild springt:
  // Die Kamera und was gerade zu sehen ist und nicht in der Halle hängt
  // (moving), gehen im selben Verhältnis um den Ursprung mit. keep: Die
  // Kamera ist noch in der Halle, Einrichtung, Wartungsplatz und Crew
  // bleiben, wie sie stehen (die Crew wächst mit).
  // Wächst die Halle dabei (hinaus, HALL_GROW), rückt die Werkhalle mit
  // der Westwand: Kamera und Fahrzeug in ihr gehen mit (dw)
  function werkRescale(info, keep, moving = []) {
    const k0 = hallRoot.scale.x, fov0 = baseFov, w0 = wkX();
    scaleWorld(info, keep, keep);
    const kr = hallRoot.scale.x / k0, dw = (wkX() - w0) * hallRoot.scale.x;
    if (Math.abs(kr - 1) > 1e-9 || dw) {
      camera.position.multiplyScalar(kr); controls.target.multiplyScalar(kr);
      homeTgt?.multiplyScalar(kr);
      camera.position.x += dw; controls.target.x += dw;
      if (homeTgt) homeTgt.x += dw;
      for (const g of moving) { g.position.multiplyScalar(kr); g.position.x += dw; g.scale.multiplyScalar(kr); }
      if (keep) life.root.scale.multiplyScalar(kr);
    }
    if (!reduceMotion && Math.abs(baseFov - fov0) > 0.01) { fovGlide = { a: fov0, t0: performance.now(), dur: 700 }; fitFov(); }
    return kr;
  }
  // Übernehmen als current (wie am Ende von showShip)
  function adopt(ship, s, flags) {
    const mats = [s.mat], clear = [];
    ship.traverse((n) => {
      if (!n.material) return;
      mats.push(...[].concat(n.material));
      if (n.isMesh && [].concat(n.material).some((m) => m.transparent)) clear.push(n);
    });
    current = { group: ship, model: s.model, born: performance.now(), mat: s.mat, info: s.info, hull: s.textured ? s.hull : null, inner: s.textured ? s.inner : null, lift: !!flags.lift, werk: !!flags.werk, dim: dimOf(mats), clear };
    if (s.textured) wearPaint(current, liveryKey !== 'werk');
    if (flags.werk) werkVeh = current;
    camFree = null; freeDirty = !flags.werk;
    prog.delete('ship'); prog.delete('ship-tex');
    reveal();
    // Serienkomponenten an leere Anker, bis die Werkstatt ihre Liste schickt
    if (s.textured) fit().catch(() => {});
    walkState();
    if (progressFn) progressFn(100);
    if (s.textured) scharfNach(current);
  }

  // Ein Bodenfahrzeug in der Werkhalle zeigen oder ein Schiff aus ihr
  // zurück in die Halle bringen. s: was showShip vorbereitet hat. false:
  // showShip macht weiter wie beim ersten Schiff in der Halle.
  async function werkShow(ship, s) {
    if (leaving) { scene.remove(leaving.group); release(leaving.c); leaving = null; }
    if (s.toWerk && current?.werk) return werkSwap(ship, s);
    if (s.toWerk) return current && !reduceMotion ? werkIn(ship, s) : werkCut(ship, s);
    return werkOut(ship, s);
  }
  // sofort in der Werkhalle (erstes Bild, ohne Bewegung): Licht an, Bühne
  // oben, Kamera in der Startansicht
  function werkCut(ship, s) {
    const W = realHall.werk;
    werkDropParked();
    if (current) { scene.remove(current.group); release(current); current = null; }
    werkClear();
    ort = 'werk';
    scaleWorld(s.info);
    hallShut(s.info);
    werkMove(W.tor, 0, 0); werkMove(W.buehne, 0, 0);
    for (const L of W.rows) lampNow(L, 1);
    lampNow(W.spot, 1);
    werkPlace(ship);
    scene.add(ship);
    adopt(ship, s, { werk: true });
    werkFoot(current);
    const tgt = werkTarget(s.info);
    fly = null; onPoint = false; touched = false; panned = false;
    controls.target.copy(tgt);
    camera.position.copy(homeDir().clone().multiplyScalar(homeDist()).add(tgt));
    controls.update();
    homeTgt = tgt;
    return true;
  }
  // Hinein: Das Schiff fährt in der Halle ab (seit dem Klick), die Kamera
  // fliegt durch die Nische und den Durchgang, das Tor ist offen, bevor sie
  // es erreicht. Die Bühne kommt mit der Kamera oben an; die Reihen gehen
  // einzeln von hinten nach vorn an, zuletzt der Spot. Dann schließt das
  // Tor hinter ihr, und die Halle geht aus.
  async function werkIn(ship, s) {
    const W = realHall.werk, old = current;
    werkDropParked();
    werkClear();
    ort = 'werk';
    werkRescale(s.info, true, [old.group]);
    werkParked = old;
    if (s.lowered) Promise.all([s.lowered, s.covered]).then(() => { if (werkParked === old) werkDropParked(); });
    const k = hallRoot.scale.x;
    werkPlace(ship);
    scene.add(ship);
    adopt(ship, s, { werk: true });
    werkFoot(current);
    const tgt = werkTarget(s.info), end = tgt.clone().addScaledVector(WERK_HOME_DIR, homeDist());
    const need = WERK.tor.ms + 250;
    const planFor = (pts) => {
      const p = tripPlan(pts, WERK_UP_MS + 600), c0 = p.at(WERK.tor.x + wkX() + 1.2);
      return c0 < need ? tripPlan(pts, (p.ms * need) / Math.max(1, c0)) : p;
    };
    // das alte Schiff fährt seit dem Klick hinab: erst der gerade Weg, um
    // das Schiff herum nur, wenn die Kamera es dort trifft, wo es dann ist
    const t0 = performance.now(), from = camera.position.clone().divideScalar(k), to = end.divideScalar(k);
    const box = shipBox(old.info, old.group.scale.x, k);
    let plan = planFor(werkPath('in', from, to, null, s.info));
    if (tripHits(plan, t0, box, liftAt)) plan = planFor(werkPath('in', from, to, box, s.info));
    // Das Tor ist offen, bevor die Kamera durch die Nische ist (WERK_TOR_VOR);
    // die Kamera hält gleich hinter dem Tor
    const cross = plan.at(WERK.tor.x + wkX() + 1.2), torAt = Math.max(0, cross - WERK.tor.ms - WERK_TOR_VOR);
    werkMove(W.tor, 1, WERK.tor.ms, t0 + torAt);
    // Bänder und Spot schaltet werkLookIn, sobald die Kamera hineinsieht
    werkWait = { t0, arrive: t0 + plan.ms };
    werkMove(W.buehne, 0, WERK_UP_MS, t0 + plan.ms - WERK_UP_MS);
    if (fovGlide) { fovGlide.t0 = t0; fovGlide.dur = plan.ms; }
    homeTgt = tgt;
    console.info(`[hangar] Fahrt in die Werkhalle: ${plan.len.toFixed(0)} m in ${(plan.ms / 1000).toFixed(1)} s, Tor auf ab ${(torAt / 1000).toFixed(1)} s, durch bei ${(cross / 1000).toFixed(1)} s, Bühne ab ${((plan.ms - WERK_UP_MS) / 1000).toFixed(1)} s`);
    await tripStart(plan, controls.target.clone().divideScalar(k), tgt.clone().divideScalar(k), [], t0);
    werkMove(W.tor, 0, WERK.tor.ms);
    return true;
  }
  // Von Fahrzeug zu Fahrzeug: Die Bühne ist seit dem Klick unterwegs nach
  // unten (s.padDown), der Spot aus; unten wird getauscht, das neue kommt
  // herauf, der Spot geht mit ihm oben an.
  async function werkSwap(ship, s) {
    const W = realHall.werk;
    await s.padDown;
    if (s.my !== token) { s.drop(); return true; }
    const old = current;
    werkRescale(s.info, false);
    const camAim = aimNow();
    scene.remove(old.group); release(old);
    werkVeh = null;
    werkPlace(ship);
    scene.add(ship);
    adopt(ship, s, { werk: true });
    werkFoot(current);
    const tgt = werkTarget(s.info), off = camAim.pos.clone().sub(camAim.tgt);
    const r = THREE.MathUtils.clamp(camAim.rel * homeDist(), controls.minDistance, controls.maxDistance);
    onPoint = false;
    flyTo(tgt, off.setLength(r).add(tgt), 700);
    homeTgt = tgt;
    werkMove(W.buehne, 0, reduceMotion ? 0 : WERK_UP_MS);
    if (reduceMotion) lampNow(W.spot, 1); else lampSet(W.spot, WERK_SPOT_FLICKER, 1, performance.now() + WERK_UP_MS);
    return true;
  }
  // Hinaus: Die Halle richtet sich verborgen für das Schiff ein, es steht
  // unten unter geschlossenem Tor. Die Kamera fliegt aus der Werkhalle
  // gerade durch den Durchgang zurück, steigt ab der Mitte der Nische
  // leicht und endet 10 m vor ihr bei WERK.bahn.zurueck, mit Blick zum
  // Schiff; das kommt mit ihr oben an (liftUp, so spät angesetzt). Dann
  // schließt das Tor, und die Werkhalle geht aus.
  async function werkOut(ship, s) {
    const W = realHall.werk, veh = current;
    werkDropParked();
    if (reduceMotion) {
      // ohne Bewegung: gleich in der Halle, wie beim ersten Schiff
      current = null;
      werkClear();
      werkMove(W.tor, 0, 0);
      ort = 'halle';
      lift.dur = 0; lift.y = 0; settleLift();
      return false;
    }
    ort = 'halle';
    werkRescale(s.info, false, [veh.group]);
    const k = hallRoot.scale.x;
    hallShut(s.info);
    ship.userData.baseY = 0.02; ship.userData.yaw = SHIP_YAW;
    ship.position.y = ship.userData.baseY;
    scene.add(ship);
    adopt(ship, s, { lift: true });
    const tgt = new THREE.Vector3(0, Math.max(1.2, s.info.height * 0.45 + 0.3), 0);
    const up = liftUpMs(s.info), need = WERK.tor.ms + 250;
    // Steht die Kamera gleich hinter dem Tor (Ansicht von vorn), wartet sie,
    // bis es offen ist, und dreht sich derweil zum Weg (hold). Die Fahrt zu
    // strecken, bis sie spät genug ans Tor kommt, machte sie von dort aus
    // zehnmal so lang. Näher als 1,2 m ist sie gleich am Tor: at() fände die
    // Ebene hinter ihr nie und gäbe das Ende, das Tor ging erst auf, als sie
    // schon hindurch war.
    const gx = WERK.tor.x + wkX() - 1.2, c0 = (p) => (camera.position.x / k > gx ? 0 : p.at(gx));
    const planFor = (pts) => {
      const p = tripPlan(pts, up + 300);
      p.hold = Math.max(0, need - c0(p));
      return p;
    };
    // Das Schiff wartet unten und kommt erst zum Ende herauf (liftUp bei
    // hold + plan.ms - up); ab da zählt es in voller Höhe
    const t0 = performance.now(), from = new THREE.Vector3(WERK.bahn.zurueck[0] + wkX(), WERK.bahn.zurueck[1], 0), at = camera.position.clone().divideScalar(k);
    const box = shipBox(s.info, ship.scale.x, k), y0 = lift.y;
    const hits = (p) => tripHits(p, t0 + p.hold, box, (t) => (t < t0 + p.hold + p.ms - up ? y0 : 0));
    let plan = planFor(werkPath('out', from, at, null, veh.info, veh.group.scale.x));
    if (hits(plan)) plan = planFor(werkPath('out', from, at, box, veh.info, veh.group.scale.x));
    const cross = plan.hold + c0(plan), all = plan.hold + plan.ms;
    werkMove(W.tor, 1, WERK.tor.ms, t0 + Math.max(0, cross - need));
    if (fovGlide) { fovGlide.t0 = t0; fovGlide.dur = all; }
    homeTgt = tgt;
    console.info(`[hangar] Fahrt aus der Werkhalle: ${plan.len.toFixed(0)} m in ${(all / 1000).toFixed(1)} s (${(plan.hold / 1000).toFixed(1)} s Warten am Tor), Tor auf ab ${((cross - need) / 1000).toFixed(1)} s, Aufzug ab ${((all - up) / 1000).toFixed(1)} s`);
    await tripStart(plan, controls.target.clone().divideScalar(k), tgt.clone().divideScalar(k), [[all - up, () => liftUp(s.info)]], t0, plan.hold);
    camFree = null; freeDirty = true;
    werkMove(W.tor, 0, WERK.tor.ms).then(() => { if (ort === 'halle' && !trip) werkClear(); });
    return true;
  }

  // o.hangar: die Hangargröße des Schiffs von der Seite ('S' bis 'XL', aus
  // seiner Größenklasse); die Halle wird nie kleiner, bei Bedarf größer
  // (growPick). Die Stufe der Halle selbst meldet onHangar.
  async function show(url, o = {}) {
    wake(1500);
    busyStart();
    // Das Hologramm des alten geht gleich ab, das neue steht erst mit dem Fahrzeug
    holo.text(o.id, o.label);
    holoShows++;
    try { return await showShip(url, o); } finally { busyEnd(); holoShows--; }
  }
  // Material eines Teils mit echtem Lack herrichten (Schiff und getauschte
  // Bordwaffe gleich). false: das Teil bleibt unsichtbar.
  function dressTextured(n) {
    const m = n.material;
    // POM-Decals, Schadensnetze, Platzhalterwand (hiddenMaterial); die
    // Selbstauskunft zählt die Schadensnetze
    const hid = hiddenMaterial(m.name);
    if (hid) { n.visible = false; if (hid === 'damage') n.userData.damage = true; return false; }
    // Schichtmaterialien, die der Export nicht auflösen konnte, kommen
    // ohne Bild und tiefschwarz an — als Loch im Rumpf. Dunkles Metall
    // ist im Spiel fast immer, was dort sitzt.
    // Palettenmaterialien (extras.palette) tragen die Werte des Spiels.
    if (!m.map && !m.userData?.palette && m.color.r + m.color.g + m.color.b < 0.06) {
      m.color.setHex(0x3a3d42); m.metalness = 0.6; m.roughness = 0.45;
    }
    // Serienpalette nach derselben Rechnung wie jede andere Lackierung,
    // unabhängig davon, mit welcher Fassung von palettePbr das GLB gebaut ist
    const pal = m.userData?.palette;
    if (pal && HEX6.test(pal.tint ?? '')) {
      const q = palettePbr(pal.tint, HEX6.test(pal.specular ?? '') ? pal.specular : undefined, Number.isFinite(pal.gloss) ? pal.gloss : undefined);
      m.color.setRGB(...q.color, THREE.LinearSRGBColorSpace); m.metalness = q.metalness;
      if (q.roughness != null) m.roughness = q.roughness;
      if (m.roughnessMap && !isNeutral(m.roughnessMap)) paletteGloss(m);
    }
    if (!m.transparent && !(m.alphaTest > 0)) {
      // Mittel der Farbkarte (linear, hellster Kanal); eine schwarze Karte
      // (Mittel unter 0,0005) trägt nichts, an ihrer Stelle gilt die Farbe allein
      const mean = !m.map || isNeutral(m.map) ? [1, 1, 1] : m.map.userData?.mean;
      if (mean) {
        m.userData.albT = Math.max(...mean);
        if (m.userData.albT < 5e-4) { m.map = null; m.userData.albT = 1; }
        if (albedoFloor(m)) m.userData.albLift = true;
      } else m.userData.albOhne = true;   // Farbkarte ohne Mittel: steht in der Zeile „Lack“ (check:hangar-shader)
    }
    m.envMapIntensity = 0.9;
    for (const t of [m.map, m.normalMap, m.emissiveMap]) if (t) t.anisotropy = maxAniso;
    unifyMaps(m);
    onePass(m);
    return true;
  }
  async function showShip(url, o) {
    const my = ++token;
    if (walk) leave(true);
    // Ein neues Schiff nimmt jeden Ortswunsch zurück, auch einen, der noch auf
    // das Ende einer Fahrt oder auf die Halle wartet: Die Seite führt für das
    // neue Schiff wieder das Feld, die Kamera führe sonst nach dem Warten
    // allein hinauf, und „Schiffsfeld“ holte sie nicht zurück (Review PR #355).
    placeWish++;
    // aus dem Leitstand ohne Fahrt zurück: der Wechsel führt die Kamera selbst
    if (post) leitLeave(true);
    makerCode = o.maker || '';
    prog.delete('ship'); prog.delete('ship-tex');
    // Eine Fahrt zwischen Halle und Werkhalle fährt zu Ende, dann der nächste Wechsel
    while (trip) await trip.done;
    if (my !== token) return;
    // Bodenfahrzeug (ort 'werk'): in die Werkhalle, wenn es sie gibt
    const fromWerk = !!current?.werk, wantWerk = o.ort === 'werk';
    // Mit Aufzug fährt das alte Schiff gleich ab, das neue lädt derweil.
    // Das Tor schließt darüber, sobald es unten frei ist (gateClose). In der
    // Werkhalle fährt die Bühne ab, wenn wieder ein Fahrzeug kommt, und der
    // Spot geht aus; zu einem Schiff bleibt das Fahrzeug stehen (werkOut).
    const lowered = !fromWerk && realHall?.lift && current && !reduceMotion ? liftTo(-liftDepth(current.info), liftDownMs(current.info, -liftDepth(current.info))) : null;
    const covered = lowered ? gateClose(current.info) : null;
    if (lowered) current.lift = true;
    const padDown = fromWerk && wantWerk && !reduceMotion ? werkMove(realHall.werk.buehne, WERK_PAD_DOWN, WERK_DOWN_MS) : null;
    if (padDown) lampSet(realHall.werk.spot, WERK_SPOT_FLICKER, 0);
    // Echter Lack, wenn es ihn gibt; scheitert er, die Geometrie-Fassung.
    let gltf = null, textured = false;
    if (o.tex) {
      shipTex.start(o.tex, my);
      try { gltf = await fetchGltf(o.tex, 'ship', 9e6, my); textured = true; } catch { gltf = null; prog.delete('ship-tex'); }
      if (my !== token) { if (gltf) disposeObject(gltf.scene); return; }
    }
    // Kommt gar kein Modell, fährt das alte wieder herauf
    if (!gltf) {
      try { gltf = await fetchGltf(url, 'ship', 3e6, my); } catch (e) { if (lowered && my === token) liftUp(current.info); throw e; }
    }
    if (my !== token) { disposeObject(gltf.scene); return; }   // überholt

    const model = gltf.scene;
    const mat = paintMaterial();
    const hull = [];       // [mesh, Originalmaterial] — Rumpfteile, die der Shader-Lack übermalen darf
    model.traverse((n) => {
      if (!n.isMesh) return;
      n.castShadow = true;
      n.receiveShadow = true;
      if (textured) {
        if (dressTextured(n) && !n.material.transparent) hull.push([n, n.material]);
        return;
      }
      n.material.dispose();
      n.material = mat;
      // Neu gerechnete Normalen: die mitgelieferten sind nach der Dezimierung
      // bei Großschiffen (Polaris, Idris) fleckig.
      n.geometry.computeVertexNormals();
    });
    if (textured) {
      // Selbstauskunft: Schadensnetze aus, Grundfarben angehoben (albedoFloor)
      const mats = new Set(); let dmg = 0, tris = 0, gemessen = 0, ohne = 0;
      model.traverse((n) => {
        if (!n.isMesh) return;
        if (n.userData.damage) { dmg++; tris += (n.geometry.index?.count ?? n.geometry.attributes.position.count) / 3; } else mats.add(n.material);
      });
      // ohne: Materialien, deren Farbkarte kein Mittel trug, als dressTextured() danach fragte
      for (const m of mats) {
        if (m.userData.albT != null) gemessen++;
        else if (m.userData.albOhne) ohne++;
      }
      console.info(`[hangar] Lack: ${[...mats].filter((m) => m.userData.albLift).length} von ${mats.size} Materialien bis zur Untergrenze angehoben (${gemessen} mit gemessener Farbkarte, ${ohne} ohne Farbmittel), ${dmg} Schadensnetze aus (${Math.round(tris)} Dreiecke)`);
    }
    // Die Achsdrehung Z-oben -> Y-oben steckt schon im Knoten der .glb.
    // Bug in -Z: einmal umdrehen, im Schiffsraum zeigt er nach +Z (Grundriss,
    // Wartungsplatz); zum Hallentor dreht ihn erst SHIP_YAW an der Gruppe.
    const turn = new THREE.Group();
    turn.rotation.y = Math.PI;
    turn.add(model);
    // Neigung auf dem Fahrwerk (standOn) zwischen Drehung und Zentrierung:
    // Hardpoints, Marker und getauschte Waffen hängen am Modell und gehen mit
    const lean = new THREE.Group();
    lean.add(turn);
    const wrap = new THREE.Group();
    wrap.add(lean);
    const stand = standOn(lean, gearOf(textured ? o.tex : url));
    wrap.updateMatrixWorld(true);
    const box = await robustBox(wrap, slicer(12, rast), stand?.tilt ? lean.quaternion.clone().invert() : null);
    if (my !== token) { disposeObject(gltf.scene); mat.dispose(); return; }   // überholt
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    wrap.position.set(-center.x, stand ? -stand.ground : -box.min.y, -center.z);
    if (stand) console.info(`[hangar] Fahrwerk: ${stand.n} Aufstandspunkte, Neigung ${stand.tilt.toFixed(2)}°, Streuung ${(stand.spread * 100).toFixed(1)} cm, Hüllquader ${((box.min.y - stand.ground) * 100).toFixed(1)} cm über dem Boden`);
    // Grundriss von unten für den Wartungsplatz (layDienst)
    const tu = performance.now(), under = (realHall ? realHall.dienst : DIENST_ON) ? await shipUnder(wrap, size.x / 2, size.z / 2, slicer(12, rast)) : null;
    if (under) under.ms = Math.round(performance.now() - tu);
    if (my !== token) { disposeObject(gltf.scene); mat.dispose(); return; }   // überholt
    // Lack-Uniforms im Objektraum des Modells (Z oben, Meter)
    const u = mat.userData.u;
    u.uZ.value.set(...(box.upright ?? [box.min.y, box.max.y]));
    u.uHalfW.value = size.x / 2;
    u.uPanel.value = THREE.MathUtils.clamp(Math.max(size.x, size.z) / 14, 1.2, 9);
    applyPaint(mat, paintFor(makerCode, liveryKey));

    const ship = new THREE.Group();
    ship.add(wrap);
    ship.rotation.y = SHIP_YAW;
    ship.userData.id = o.id ?? null;
    const drop = () => { if (textured) for (const m of new Set(hull.map(([, x]) => x))) for (const k of TEX_SLOTS) if (m[k] && !isNeutral(m[k])) m[k].dispose(); mat.dispose(); disposeObject(ship); };
    // Das Bodenfahrzeug wartet auf die Halle (mit ihr kommt die Werkhalle)
    // und bekommt deren Licht, bevor es übersetzt wird. Ohne Frist wie beim
    // Schiff: Sonst stuende es bei langsamer Leitung auf dem Schiffsfeld und
    // bliebe dort (hallSettled endet auch, wenn die Halle scheitert).
    if (wantWerk && REAL && !realHall) {
      await hallSettled;
      if (my !== token) { drop(); return; }
    }
    const toWerk = wantWerk && !!realHall?.werk;
    if (toWerk) werkDress(ship, [mat]);
    await prepare(ship);
    if (my !== token) { drop(); return; }
    if (REAL && !revealed) {
      // Beginnt der Aufruf im Leitstand (o.sitz, siehe leitGo), wartet das
      // erste Bild länger auf die Halle: Der Bildschirm kommt mit ihr, und
      // stünde das Schiff schon ohne sie im Bild, führe die Kamera danach
      // von selbst hinauf. Nicht ohne Frist: An einer Leitung, die hängt,
      // bliebe sonst nur der Ladebalken.
      await Promise.race([hallSettled, sleep(o.sitz && LEIT ? SITZ_FRIST : 6000)]);
      // Beim Hallenwechsel (WECHSEL) deckt bis dahin das Standbild der
      // alten Halle die Bühne: Ging die Frist hier ab, stand das Schiff
      // allein auf Schwarz, bis die Halle nachkam (20.11.2026, Gladius zu
      // Carrack auf dem PC gemessen: 8 bis 16 s). Es wartet dann so lange
      // wie im Leitstand (zusammen höchstens SITZ_FRIST), mit dem Wort des
      // Wechsels unter dem Ladebalken.
      if (WECHSEL && !(o.sitz && LEIT) && !realHall && !hallFailed) await Promise.race([hallSettled, sleep(SITZ_FRIST - 6000)]);
      // Ist die Halle da schon gebaut und wird nur noch übersetzt und
      // hochgeladen, kommt sie gleich: darauf noch kurz warten. Seit das
      // Schiff früher bereit ist (13.11.2026: es wartete vorher 1 bis 2 s auf
      // das Probebild der Nachbearbeitung), lief die Frist auf einem
      // langsamen Rechner sonst Zehntelsekunden vor der Halle ab, und die
      // Halle sprang dem Schiff ins Bild hinterher.
      if (hallClosing && !realHall && !hallFailed) await Promise.race([hallSettled, sleep(3000)]);
      if (my !== token) { drop(); return; }
    }
    // Maße für Halle, Tor, Aufzug und Gerät aus box.hull, um die Mitte des
    // Hüllquaders gemessen und ab dem Boden: Mit den Perzentilen allein ragte
    // der Brückenturm der Idris durch die Decke.
    const hb = box.hull ?? box, wp = wrap.position;
    // Aufstandspunkte im Schiffsraum (wie in standOn gedreht): dort prüft die Crew das Fahrwerk
    const feet = stand?.n ? gearOf(textured ? o.tex : url).contacts.filter((p) => p?.length === 3 && p.every(Number.isFinite)).map(([x, y, z]) => new THREE.Vector3(-x, y, -z).applyQuaternion(lean.quaternion).add(wp)) : null;
    const info = { len: 2 * Math.max(-(hb.min.z + wp.z), hb.max.z + wp.z), halfW: Math.max(-(hb.min.x + wp.x), hb.max.x + wp.x), height: hb.max.y + wp.y, under, feet, id: o.id ?? null, hangar: o.hangar ?? null };
    // in die Werkhalle, in ihr von Fahrzeug zu Fahrzeug oder aus ihr hinaus
    if (toWerk || current?.werk) {
      if (await werkShow(ship, { model, mat, info, textured, hull, inner: textured ? innerOf(o.tex) : null, my, drop, lowered, covered, padDown, toWerk })) return;
    }
    if (lowered) {
      // getauscht wird unten und unter geschlossenem Tor
      await Promise.all([lowered, covered]);
      if (my !== token) { drop(); return; }
    }
    // Blick des alten Schiffs, gemessen an dessen Startentfernung
    const camAim = current ? aimNow() : null;
    const k0 = hallRoot.scale.x, fov0 = baseFov;
    // Auf dem Aufzug (up) steht das alte Schiff da schon unter dem Tor.
    const up = !!(realHall?.lift && !reduceMotion);
    scaleWorld(info, !!current && up);
    // Die Halle wächst oder schrumpft mit dem Schiff (realHallScale). Die
    // Kamera geht im selben Verhältnis um die Hallenmitte mit, dann steht
    // das Bild beim Tausch still, und die Fahrt unten gleitet von dort zur
    // neuen Ansicht. Sonst sprang die ganze Halle unter geschlossenem Tor
    // auf die neue Größe (Krisz, 20.10.2026: „poppen“).
    if (current && up && hallRoot.scale.x !== k0) {
      const kr = hallRoot.scale.x / k0;
      camera.position.multiplyScalar(kr); controls.target.multiplyScalar(kr);
      propGlide = { a: propK, t0: performance.now(), dur: PROP_GLIDE_MS, shade: performance.now() };
    }
    // Wächst die Halle (HALL_GROW), gleitet sie jetzt unter geschlossenem
    // Tor auf die Größe des neuen Schiffs; die Kamera fährt im selben Takt,
    // erst dann kommt das Schiff herauf
    const growing = up && current && realHall?.grow && !grow.to.equals(grow.d) ? growTo(grow.to) : null;
    const camMs = growing ? Math.max(700, grow.glide.dur) : 700;
    // auf der gebauten Plattform schwebt es knapp darüber, in der echten Halle steht es
    ship.userData.baseY = realHall ? 0.02 : 0.3 * S + 0.25;
    ship.position.y = ship.userData.baseY;
    const tgt = new THREE.Vector3(0, homeY(size.y), 0);
    if (!current) {
      onPoint = false; panned = false;
      controls.target.copy(tgt); camera.position.copy(homeDir().clone().multiplyScalar(homeDist()).add(tgt));
    } else {
      // Der Blick bleibt beim Wechsel (Betreiber 18.10.2026: „die kamera
      // soll sich nicht reseten“): Richtung und Höhenwinkel wie zuletzt,
      // auch ohne Ziehen, der Zoom im Verhältnis zur Startentfernung des
      // Schiffs. Steckt die Kamera dann im neuen Rumpf, schiebt keepFree()
      // sie hinaus, wie beim Drehen.
      const off = camAim.pos.clone().sub(camAim.tgt);
      const r = Math.min(THREE.MathUtils.clamp(camAim.rel * homeDist(), controls.minDistance, controls.maxDistance), reachAt(tgt, off.normalize()));
      onPoint = false;
      flyTo(tgt, off.setLength(r).add(tgt), camMs);
      if (fly) holdCam();
      if (!reduceMotion && Math.abs(baseFov - fov0) > 0.01) { fovGlide = { a: fov0, t0: performance.now(), dur: camMs }; fitFov(); }
    }

    if (leaving) { scene.remove(leaving.group); release(leaving.c); leaving = null; }
    // Auf dem Aufzug kommt es von unten herauf; das alte steht unten und geht.
    if (current) {
      if (up) { scene.remove(current.group); release(current); }
      else leaving = { group: current.group, t0: performance.now(), c: current, y0: current.group.position.y, r0: current.group.rotation.y };
    }
    if (up) {
      lift.dur = 0; lift.y = -liftDepth(info); lift.regroup = true;
      if (growing) growing.then(() => { if (my === token) liftUp(info); });
      else liftUp(info);
    }
    scene.add(ship);
    homeTgt = tgt;
    camFree = null; freeDirty = true;
    const mats = [mat], clear = [];
    ship.traverse((n) => {
      if (!n.material) return;
      mats.push(...[].concat(n.material));
      if (n.isMesh && [].concat(n.material).some((m) => m.transparent)) clear.push(n);
    });
    current = { group: ship, model, born: performance.now(), mat, info, hull: textured ? hull : null, inner: textured ? innerOf(o.tex) : null, lift: up, dim: dimOf(mats), clear };
    if (textured) wearPaint(current, liveryKey !== 'werk');
    prog.delete('ship'); prog.delete('ship-tex');
    reveal();
    if (textured) fit().catch(() => {});
    walkState();
    if (progressFn) progressFn(100);
    if (textured) scharfNach(current);
  }

  // Echter Lack <-> Shader-Lack auf dem Rumpf eines texturierten Schiffs.
  function wearPaint(c, on) {
    for (const [n, orig] of c.hull) n.material = on ? c.mat : orig;
  }
  // Schärfere Karten für das stehende Schiff c (SCHARF_AN oben). Beginnt
  // SCHARF_RUHE ms nach dem Stillstand, holt höchstens drei zugleich, lädt
  // jede erst zur Grafikkarte und tauscht sie dann an allen ihren Plätzen
  // gegen den Zwilling (kein Aufblitzen); der Zwilling geht sofort frei, ihr
  // ausgepacktes Bild nach dem Hochladen (freeImages). Je alter Textur eine
  // Kopie mit deren Sampler und Kachelung: Der Loader legt für jede Kachelung
  // eine eigene an. Wird ein anderes Schiff gewählt, fällt die Stufe oder
  // geht die Bühne, hört es auf, ohne Zeile; was schon getauscht ist, gibt
  // release() mit dem Schiff frei.
  const SCHARF_RUHE = 1500;
  // Steht c still: Aufzug oben und in Ruhe, Bühne der Werkhalle in Ruhe,
  // sonst die Einfahrt vorbei, und kein altes Schiff fährt mehr ab (wie holoStep)
  function scharfSteht(c) {
    if (current !== c || !revealed || trip || leaving) return false;
    const B = realHall?.werk?.buehne;
    if (c.werk) return !B || (!B.dur && Math.abs(B.v) < 1e-4);
    if (c.lift) return !lift.dur && Math.abs(lift.y) < 1e-4;
    return reduceMotion || performance.now() - c.born > 1300;
  }
  function scharfNach(c) {
    if (!SCHARF_AN || level !== 'hoch' || !c?.hull) return;
    // Der Auftrag gilt dem Schiffsaufruf, der c gebracht hat: Ein neuer
    // (showShip zählt token hoch) beendet ihn sofort, nicht erst, wenn das
    // nächste Schiff übernommen ist; sonst holte er Karten, während jenes
    // lädt. Die Ruhezeit beginnt erst, wenn c still steht, die Auffahrt
    // allein dauert länger (Review von #510).
    const my = token, gilt = () => current === c && token === my && !tot;
    const takt = () => {
      if (!gilt()) return;
      if (!scharfSteht(c)) { setTimeout(takt, 250); return; }
      setTimeout(() => { if (!gilt()) return; if (!scharfSteht(c)) { takt(); return; } scharf(c, my).catch((e) => console.warn(`[hangar] Schärfere Karten abgebrochen: ${e?.message ?? e}`)); }, SCHARF_RUHE);
    };
    takt();
  }
  async function scharf(c, my) {
    const liste = await scharfIds();
    const weiter = () => current === c && token === my && level === 'hoch' && !tot && !ktxWach.aus;
    if (!weiter()) return;
    const mats = new Set();
    c.group.traverse((n) => { if (n.material) for (const m of [].concat(n.material)) mats.add(m); });
    for (const orig of c.hull.values()) for (const m of [].concat(orig)) mats.add(m);
    const plaetze = new Map();   // Kennung -> [{ m, k }]
    for (const m of mats) for (const k of ['map', 'emissiveMap']) {
      const id = m[k]?.userData?.ablage;
      if (id && liste.has(id)) (plaetze.get(id) ?? plaetze.set(id, []).get(id)).push({ m, k });
    }
    // auch ohne Karte eine Zeile: check:hangar-shader verlangt eine je stehendem Schiff
    if (!plaetze.size) { console.info('[hangar] Schärfere Karten: keine für dieses Schiff'); return; }
    const t0 = performance.now(), tor = limiter(3);
    let n = 0, bytes = 0, vorher = 0;
    await Promise.all([...plaetze].map(([id, wo]) => tor(async () => {
      if (!weiter()) return;
      const neu = await scharfLaden(id);
      if (!neu) return;
      if (!weiter()) { neu.dispose(); return; }
      const ersatz = new Map();   // alte Textur -> neue
      for (const { m, k } of wo) {
        const alt = m[k];
        if (!alt || ersatz.has(alt)) continue;
        const t = ersatz.size ? neu.clone() : neu;
        for (const p of ['wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy', 'colorSpace', 'flipY', 'channel', 'rotation', 'matrixAutoUpdate']) t[p] = alt[p];
        t.offset.copy(alt.offset); t.repeat.copy(alt.repeat); t.center.copy(alt.center); t.matrix.copy(alt.matrix);
        t.name = alt.name;
        Object.assign(t.userData, alt.userData);
        ersatz.set(alt, t);
      }
      if (!ersatz.size) { neu.dispose(); return; }
      const neue = [...ersatz.values()];
      for (const t of neue) noteTexture(t);
      const mb = neue[0].mipmaps.reduce((a, mm) => a + (mm.data?.byteLength ?? 0), 0);
      for (const t of neue) renderer.initTexture(t);
      await rast();
      if (!weiter()) { for (const t of neue) t.dispose(); return; }
      for (const { m, k } of wo) { const t = ersatz.get(m[k]); if (t) m[k] = t; }
      // Ruht die Bildschleife schon (Abruf länger als REST_MS, Review von #510),
      // weckt sie der Tausch, sonst bliebe die alte Karte stehen, bis jemand den
      // Zeiger bewegt. Vorher nicht: sie zeichnet ohnehin, und wake höbe die
      // Schärfe des Leerlaufs auf und legte die Zielbilder zweimal neu an.
      if (performance.now() - Math.max(seen, activeUntil) > REST_MS) wake(300);
      // Grafikspeicher des Zwillings nur bei komprimierten (BC7 und ASTC 4 × 4:
      // ein Byte je Bildpunkt, dazu ein Drittel für die Stufen); das Bild
      // eines WebP ist schon freigegeben und meldete die Frage als Fehler
      for (const [alt] of ersatz) { if (alt.isCompressedTexture) vorher += Math.round(alt.image.width * alt.image.height * 4 / 3); alt.dispose(); }
      freeImages(neue);
      n++; bytes += mb;
    })));
    // abgelöst (anderes Schiff gewählt, Stufe gefallen, Bühne weg): keine Zeile,
    // check:hangar-shader verlangt sie vom Schiff, das stehen bleibt
    if (!weiter()) return;
    scharfStat.schiffe++; scharfStat.n += n; scharfStat.bytes += bytes; scharfStat.vorher += vorher;
    console.info(`[hangar] Schärfere Karten: ${n} von ${plaetze.size} des Schiffs mit bis zu 2048 px (${Math.round(bytes / 1048576)} MB für die Grafikkarte, vorher ${Math.round(vorher / 1048576)} MB) in ${((performance.now() - t0) / 1000).toFixed(1)} s, nicht geladen ${scharfStat.miss}`);
  }
  // Ein Schiff freigeben — samt der Materialien, die gerade nicht hängen.
  function release(c) {
    unfit(c);
    if (c.hull) {
      wearPaint(c, false);
      // texturierte Fassung: ~200 Bilder je Schiff, die sonst im Grafikspeicher blieben
      c.group.traverse((n) => {
        if (n.material) for (const m of [].concat(n.material)) for (const t of [m.map, m.normalMap, m.emissiveMap, m.aoMap, m.roughnessMap, m.metalnessMap]) if (t && !isNeutral(t)) t.dispose();
      });
    }
    c.mat.dispose();
    disposeObject(c.group);
  }

  function setLivery(k) {
    if (!LIVERIES[k]) return;
    liveryKey = k;
    if (!current) return;
    if (current.hull) wearPaint(current, k !== 'werk');
    fadePaint(paintFor(makerCode, k));
  }
  // Shader-Lack auf neue Toene: gleitet, ausser direkt nach dem Laden.
  function fadePaint(p) {
    const u = current.mat.userData.u;
    fade.from = [u.uPrim.value.clone(), u.uSec.value.clone(), u.uAcc.value.clone()];
    fade.to = p; fade.t0 = performance.now();
    u.uPattern.value = p.pattern;
    if (reduceMotion || performance.now() - current.born < 300) { applyPaint(current.mat, p); fade.to = null; }
  }

  // Layout-Werkstatt: Lackierung aus der Palette des Spiels. p = { cols, base,
  // fin }, cols und base je [Haupt, Zweit, Akzent] als #rrggbb, fin je Kanal
  // [Glanzfarbe, Glätte] oder fehlend; p null fuer den Serienlack.
  // Echter Lack: Welche Materialien die Palette tragen, sagt der Bau in
  // extras.palette (Kanal 1..3, dazu die Rohwerte der Serie); diese bekommen
  // Grundfarbe, Metall und Rauheit aus palettePbr, wie der Bau die Serie
  // umrechnet. Aeltere Bauten ohne extras.palette: die Palettenmaterialien
  // tragen den Serienton als Grundfarbe (baseColorFactor = linear(Serienton),
  // am Gladius exakt), bestaetigt durch extras.palette_tint, wo der Build es
  // mitgibt; dort wechselt nur die Farbe. Texturen und Muster bleiben. Die
  // Geometrie-Fassung nimmt die drei Toene in den Shader-Lack.
  // Gilt fuer das geladene Schiff; die Oberflaeche ruft es nach jedem show().
  // Liefert die Zahl umgefaerbter Materialien (Shader-Lack: 1).
  function paint(p) {
    const on = p && p.cols?.length === 3 && p.base?.length === 3 ? p : null;
    if (!current) return 0;
    wake(800);
    if (!current.hull) {
      fadePaint(on ? { cols: on.cols.map((c) => new THREE.Color(c)), pattern: 0 } : paintFor(makerCode, liveryKey));
      return 1;
    }
    const map = hullTint(current, on?.base);
    if (!map) return 0;
    for (const [m, t] of map) {
      const col = litColor(current, m);
      if (!on || !t.pbr) {
        col.copy(on ? new THREE.Color(on.cols[t.slot]) : t.c0);
        if (t.pbr) { m.metalness = t.metal0; m.roughness = t.rough0; }
        if (on) albedoFloor(m, col);
        continue;
      }
      const [specular, gloss] = on.fin?.[t.slot] ?? [];
      const q = palettePbr(on.cols[t.slot], specular, gloss);
      col.setRGB(...q.color, THREE.LinearSRGBColorSpace);
      m.metalness = q.metalness;
      m.roughness = q.roughness ?? t.rough0;
      albedoFloor(m, col);
    }
    redim(current);
    return map.size;
  }
  // Farbe eines Schiffsmaterials bei vollem Licht. Im Schacht dunkelt dimIn
  // jedes Bild nach dim.base ab; ein Lack, der nur m.color setzte, wäre beim
  // nächsten Schritt der Auffahrt wieder die Serie (Lack aus ?layout= beim
  // Laden, PC-Lauf „Hangar-Lack“ 29.10.2026). Darum ändert paint() die
  // ungedimmte Farbe und legt das Abdunkeln danach neu darüber.
  function litColor(c, m) {
    return c.dim?.base.get(m)?.c ?? m.color;
  }
  function redim(c) {
    const d = c.dim;
    if (!d) return;
    const { f, cool } = d;
    d.f = NaN;
    dimIn(d, f, cool);
  }
  // Palettenmaterialien des echten Lacks: Material -> { slot 0..2, Serienwerte }.
  // Einmal je Schiff, beim ersten paint() mit Serienpalette. Traegt der Bau
  // extras.palette, gilt allein dessen Kanal (pbr: Metall und Rauheit
  // wechseln mit). Sonst traegt das Modell vielleicht Lackkanaele
  // (extras.palette_tint, nur an der eigenen Palette des Schiffs, nicht an
  // Halterungen, Sitzen, Beibooten): dann zaehlt nur ein Material mit
  // passendem Kanal und Serienton, eine weisse Serienpalette (Avenger Titan)
  // traefe sonst jedes reine Texturmaterial.
  function hullTint(c, base) {
    if (c.tint || !base) return c.tint ?? null;
    const mats = new Set();
    for (const [, orig] of c.hull) for (const m of [].concat(orig)) if (m?.color) mats.add(m);
    const map = new Map();
    if ([...mats].some((m) => m.userData?.palette)) {
      for (const m of mats) {
        const ch = m.userData?.palette?.ch;
        if ([1, 2, 3].includes(ch)) map.set(m, { slot: ch - 1, c0: litColor(c, m).clone(), metal0: m.metalness, rough0: m.roughness, pbr: true });
      }
      c.tint = map;
      return map;
    }
    const want = base.map((h) => new THREE.Color(h));
    const near = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 3e-3;
    const tagged = [...mats].some((m) => m.userData?.palette_tint != null);
    for (const m of mats) {
      const pt = m.userData?.palette_tint;
      const lit = litColor(c, m);
      const slot = want.findIndex((w, i) => (tagged ? pt === i + 1 : true) && near(w, lit));
      if (slot >= 0) map.set(m, { slot, c0: lit.clone() });
    }
    c.tint = map;
    return map;
  }

  // Layout-Werkstatt: getauschte Bordwaffen am Schiff. Die Web-Fassung trägt
  // jede Serienwaffe als eigene Knoten (extras swap/item/inst/anchor, siehe
  // markSwapParts in scripts/build-hangar-assets.mjs). fit() blendet die
  // eines Ports aus und setzt das Modell der gewählten Waffe an jede ihrer
  // Wurzeln (anchor: Matrix im Modellraum der .glb). Ports ohne Tauschteile
  // und Waffen ohne Modell bleiben, wie sie sind; die Marker der Oberfläche
  // zeigen den Tausch dann weiter allein.
  // Komponenten (Kraftwerk, Kühler, Schild, Quantenantrieb, Radar) tragen
  // dieselben Kennzeichen und dazu extras.stock, das Modell des Serienteils
  // (.planning/notes/hangar-komponenten/probe.md). Hat der Export am Port
  // kein Teil (leerer Anker), setzt fit() das Serienteil selbst ein, auch
  // ohne Liste; ein Tausch aus der Liste geht vor.
  // list: [{ port, item, url }]; [] stellt die Serie wieder her.
  const weaponTpl = new Map();   // url -> Promise<Object3D>, geteilt über Schiffe
  function loadWeapon(url) {
    if (!weaponTpl.has(url)) {
      const p = lebt(new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject))).then(async (g) => {
        const tpl = g.scene;
        tpl.traverse((n) => {
          if (!n.isMesh) return;
          n.castShadow = true; n.receiveShadow = true;
          dressTextured(n);
        });
        await prepare(tpl);
        return tpl;
      });
      p.catch(() => weaponTpl.delete(url));
      weaponTpl.set(url, p);
    }
    return weaponTpl.get(url);
  }
  // Dasselbe Modell roh für das Hologramm über dem Datenblatt des Bauteils
  // (assets/hangar-holo3d.js, partHolo): ohne Lack und ohne Hochladen, das
  // Modul setzt sein eigenes Material und räumt selbst auf. Was die Halle an
  // einem Teil nicht zeigt (POM-Decals, Schadensnetze: hiddenMaterial),
  // bleibt auch dort weg.
  function loadPartRaw(url) {
    return lebt(new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject))).then((g) => {
      g.scene.traverse((n) => { if (n.isMesh && hiddenMaterial([].concat(n.material)[0]?.name)) n.visible = false; });
      return g.scene;
    });
  }
  function swapParts(c) {
    if (c.parts) return c.parts;
    c.parts = new Map();
    c.model.traverse((n) => {
      const u = n.userData;
      if (typeof u?.swap !== 'string' || !Array.isArray(u.anchor)) return;
      const k = `${u.swap}|${u.item ?? 0}`;
      if (!c.parts.has(k)) c.parts.set(k, { port: u.swap, item: u.item ?? 0, nodes: [], anchors: new Map(), added: [], stock: null, baked: false });
      const p = c.parts.get(k);
      p.nodes.push(n);
      if (typeof u.stock === 'string') p.stock = u.stock;
      if (!p.baked) n.traverse((m) => { if (m.isMesh) p.baked = true; });
      if (!p.anchors.has(u.inst ?? 0)) p.anchors.set(u.inst ?? 0, new THREE.Matrix4().fromArray(u.anchor));
    });
    return c.parts;
  }
  function unfit(c) {
    for (const p of c.parts?.values() ?? []) {
      for (const n of p.nodes) n.visible = true;
      for (const o of p.added) o.removeFromParent();
      p.added = [];
    }
    c.swapped = null;
    innerFit(c);
  }
  let fitTok = 0;
  async function fit(list = []) {
    const c = current, my = ++fitTok;
    if (!c) return 0;
    const parts = swapParts(c);
    const want = list.filter((f) => f?.url && parts.has(`${f.port}|${f.item ?? 0}`));
    const chosen = new Set(want.map((f) => `${f.port}|${f.item ?? 0}`));
    for (const [k, p] of parts) if (p.stock && !p.baked && !chosen.has(k)) want.push({ port: p.port, item: p.item, url: p.stock, stock: true });
    const tpls = await Promise.all(want.map((f) => loadWeapon(f.url).then((t) => (c.werk ? werkTpl(t) : t)).catch(() => null)));
    if (my !== fitTok || current !== c) return 0;
    unfit(c);
    let n = 0;
    want.forEach((f, i) => {
      const tpl = tpls[i];
      if (!tpl) return;
      const p = parts.get(`${f.port}|${f.item ?? 0}`);
      for (const nd of p.nodes) nd.visible = false;
      for (const a of p.anchors.values()) {
        const o = tpl.clone(true);
        o.matrixAutoUpdate = false;
        o.matrix.copy(a);
        o.userData.fitted = f.port;
        c.model.add(o);
        p.added.push(o);
        n++;
      }
    });
    c.swapped = new Set(want.filter((f, i) => !f.stock && tpls[i]).map((f) => `${f.port}|${f.item ?? 0}`));
    innerFit(c);
    // Zeile nur, wenn sich die Bestückung ändert (die Werkstatt ruft fit() bei jeder Änderung)
    const stockN = want.filter((f, i) => f.stock && tpls[i]).length, stockAll = want.filter((f) => f.stock).length;
    const sig = `${c.swapped.size}/${stockN}/${stockAll}`;
    if ((c.swapped.size || stockAll) && c.fitSig !== sig) { c.fitSig = sig; console.info(`[hangar] Tauschteile: ${c.swapped.size} getauscht, Serienkomponenten an leeren Ankern: ${stockN} von ${stockAll}`); }
    c.model.updateMatrixWorld(true);
    shadowSig = '';
    wake(800);
    return n;
  }
  // Innenraum-Datei: Komponenten, die ein Container an ihren Port setzt
  // (Centurion, Spartan, Hull C), tragen dieselben Kennzeichen; ist der Port
  // getauscht, gehen sie dort ebenso aus.
  function innerFit(c) {
    c.innerRoot?.traverse((n) => {
      const u = n.userData;
      if (typeof u?.swap === 'string') n.visible = !c.swapped?.has(`${u.swap}|${u.item ?? 0}`);
    });
  }

  // Blick, auf den die Kamera gerade zuläuft (im Flug dessen Ziel), und ihr
  // Zoom als Anteil der Startentfernung; auf einem Hardpoint der Zoom von
  // vor dem Fokus
  let pointRel = 1;
  function aimNow() {
    const tgt = fly ? fly.tb.clone() : controls.target.clone();
    const pos = fly ? new THREE.Vector3().setFromSpherical(fly.b).add(fly.tb) : camera.position.clone();
    return { tgt, pos, rel: onPoint ? pointRel : pos.distanceTo(tgt) / homeDist() };
  }
  function resetView() {
    // die Fahrt zwischen Halle und Werkhalle führt die Kamera selbst, im Leitstand steht sie
    if (trip || post) return;
    if (walk) leave(true);
    touched = false; onPoint = false;
    // nach focus() steht das Ziel auf einem Hardpoint, nicht auf der Schiffsmitte
    const t = homeTgt ? homeTgt.clone() : controls.target.clone();
    flyTo(t, homeDir().clone().multiplyScalar(homeDist()).add(t));
  }

  // Schnittstelle für die Oberfläche um die Szene (Hardpoint-Marker, Fokus).
  // Punkte liegen im Modellraum der .glb (glTF-Achsen, Meter), demselben Raum
  // wie ship-hardpoints.json nach (x, z, -y). Nur der Viewer kennt die
  // Drehung, Zentrierung und Ein-/Ausfahrt, darum rechnet er hier um.
  const projV = new THREE.Vector3();
  function project(points, out = []) {
    out.length = points.length;
    // Im Schacht (Aufzug nicht oben), mit der Bühne der Werkhalle unten und
    // auf der Fahrt dorthin zeigt die Oberfläche keine Marker
    const m = current && current.group.visible && !trip && !walk && !post && !(current.lift && lift.y < -0.05) && !(current.werk && realHall?.werk?.buehne.v < -0.05) ? current.model.matrixWorld : null;
    const w = W(), h = H();
    for (let i = 0; i < points.length; i++) {
      if (!m) { out[i] = null; continue; }
      const p = points[i];
      projV.set(p[0], p[1], p[2]).applyMatrix4(m);
      const d = projV.distanceTo(camera.position);
      projV.project(camera);
      out[i] = projV.z > 1 ? null : { x: (projV.x + 1) * 0.5 * w, y: (1 - projV.y) * 0.5 * h, d };
    }
    return out;
  }
  function focus(p) {
    if (!current || trip || walk || post) return;
    if (!p) { resetView(); return; }
    // Ziel aus der Ruhelage: waehrend der Einfahrt schwebt und dreht die
    // Gruppe noch, das Ziel laege sonst bis zu 18 % der Spannweite daneben.
    // baseY gilt zur Zeit des Aufrufs; eine beim Platzieren gemerkte Matrix
    // waere nach einem Hallenwechsel falsch. Wechselt die Halle erst danach,
    // nimmt settleShip() das Ziel mit (.planning/notes/hangar-naht.md).
    const g = current.group, y = g.position.y, ry = g.rotation.y;
    g.position.y = g.userData.baseY; g.rotation.y = g.userData.yaw ?? SHIP_YAW; g.updateMatrixWorld(true);
    const tgt = new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(current.model.matrixWorld);
    g.position.y = y; g.rotation.y = ry; g.updateMatrixWorld(true);
    // Von aussen durch den Hardpoint schauen, nicht durch den Rumpf: Richtung
    // von der Schiffsmitte durch den Punkt, mit der aktuellen Ansicht
    // gemischt. Bauchtuerme duerfen flach von der Seite gesehen werden, aber
    // mindestens ~10 Grad ueber dem Boden.
    const view = camera.position.clone().sub(controls.target).normalize();
    const out = tgt.clone().sub(homeTgt ?? controls.target);
    out.y = Math.max(out.y, 0);
    const dir = out.lengthSq() > 1e-4 ? out.normalize().multiplyScalar(0.7).add(view.multiplyScalar(0.3)) : view;
    dir.y = Math.max(dir.normalize().y, 0.17);
    // in der Kugel wie bisher, nicht im Gang zu den Stirnwänden (camSpace)
    const r = THREE.MathUtils.clamp(span * 0.62, controls.minDistance, Math.max(controls.minDistance, Math.min(controls.maxDistance, camLimit)));
    if (!onPoint) pointRel = aimNow().rel;
    touched = true; onPoint = true;
    flyTo(tgt, dir.normalize().multiplyScalar(r).add(tgt), 700);
  }

  // Nachregeln: Ruckelt das Bild, gibt erst die Bildschärfe in Stufen nach
  // (bis Pixeldichte 1), dann die Leistungsstufe (hoch -> mittel ->
  // niedrig), zuletzt in der niedrigen Stufe die Bildschärfe bis 0,6.
  // Gemessen wird der Median der Bildabstände über je zwei Sekunden, erst
  // nach dem ersten Bild und nicht während des Ladens (busy); einzelne
  // Aussetzer über einer Sekunde (Tabwechsel) zählen nicht. Bis 2026-10-15
  // zählten Bilder über 100 ms gar nicht: Unter 10 Bildern je Sekunde regelte
  // die Seite also nie nach. Nie wieder hoch: kein Pendeln.
  const PR_FLOOR = 1, PR_FLOOR_LOW = 0.6;
  // Bildtakt (2026-10-15). Bis dahin zeichnete die Seite so oft, wie der
  // Schirm Bilder zeigt (an einem 144-Hz-Schirm 144 je Sekunde), auch wenn
  // niemand hinsah; mit der Seite allein lief eine RTX 30x0 Ti bei 75 %.
  // Jetzt höchstens 60 je Sekunde, solange jemand dreht, zoomt oder ein
  // Schiff wechselt, im Leerlauf (Crew, Staub) 24: 24 statt 30 Bilder
  // sparten 23 % der Arbeit des Chips (2026-10-18, RTX 3070 Ti, zwei Läufe,
  // gemessen noch mit dem damaligen Umlauf). Ist das Fenster nicht
  // vorn (Spiel, anderes Programm), zeichnet die Bühne nur, solange der
  // Zeiger über ihr fährt; verborgen oder aus dem Bild gar nicht. fpsCap
  // deckelt beides (niedrige Stufe: 30).
  const FPS_ACTIVE = 60, FPS_IDLE = 24, BG_HOVER = 3000;
  let fpsCap = Q0 === 'niedrig' ? 30 : 0, due = 0, capNow = 0;
  let focused = document.hasFocus(), hoverUntil = 0, focusAt = 0;
  const frameD = [];
  let frameSum = 0, lastNow = 0;
  // Leerlauf und Ruhe (2026-10-18, Wahl des Betreibers für „great
  // performance"): Ab IDLE_MS ohne Zeigerbewegung über der Bühne und ohne
  // Bewegung, die jemand auslöst (activeUntil), zeichnet sie mit IDLE_SCALE
  // der Bildschärfe: rund 20 % weniger Arbeit des Chips im Leerlauf (RTX
  // 3070 Ti, Gladius, zwei Läufe im Wechsel). Ab REST_MS + REST_EASE (bis
  // 2026-10-18 lief dort der Umlauf aus) zeichnet sie nichts (Grafikprozess des Browsers
  // 2,7 % statt 16 %), bis der Zeiger über sie fährt oder die Seite etwas
  // zeigt (wake). Die volle Schärfe kehrt schon beim Überfahren zurück, also
  // bevor jemand zieht: Das Umstellen legt die Zielbilder neu an (längstes
  // Bild dabei 21 ms, so lang wie die üblichen Ausreißer).
  const IDLE_MS = 2000, IDLE_SCALE = 0.75, REST_MS = 20000, REST_EASE = 1500;
  function applyPixels() {
    renderer.setPixelRatio(pixelRatio * pixelScale);
    composer?.setPixelRatio(pixelRatio * pixelScale);
  }
  function setPixels(pr) {
    if (Math.abs(pr - pixelRatio) < 1e-3) return;
    pixelRatio = pr;
    applyPixels();
    qualityFn?.(quality());
  }
  function adapt(now, cap) {
    const d = now - lastNow;
    lastNow = now;
    // anderer Takt (Leerlauf, Bedienen): die Abstände davor zählen nicht
    if (cap !== capNow) { capNow = cap; frameD.length = 0; frameSum = 0; return; }
    if (!revealed || busy || now < quietAt || !visible) { frameD.length = 0; frameSum = 0; return; }
    if (d <= 0 || d > 1000) return;
    frameD.push(d); frameSum += d;
    if (frameSum < 2000) return;
    frameD.sort((a, b) => a - b);
    const med = frameD[frameD.length >> 1];
    frameD.length = 0; frameSum = 0;
    // 40 Bilder je Sekunde und mehr: bleibt; im 30er-Takt ab 40 ms
    if (med < Math.max(25, 1200 / cap)) return;
    // Von Hand gewählt (?grafik=, Grafik-Schalter): die Stufe bleibt, nur die Bildschärfe gibt nach
    if (med < 50 && pixelRatio > PR_FLOOR) setPixels(Math.max(PR_FLOOR, pixelRatio - 0.25));
    else if (level !== 'niedrig') { if (!FORCED) stepDown(med); }
    else if (pixelRatio > PR_FLOOR_LOW) setPixels(Math.max(PR_FLOOR_LOW, pixelRatio - 0.2));
  }
  // Eine Stufe tiefer, solange die Seite läuft. Was beim Laden entstand
  // (Lampen, Schattenkarten, Texturgröße, Möbel), bleibt; es fällt weg, was
  // jedes Bild kostet.
  let qualityFn = null, dropping = null;
  function stepDown(ms) {
    const i = rank(level);
    if (i <= 0) return;
    const from = level;
    level = QUALITY_LEVELS[i - 1];
    console.info(`[hangar] Leistungsstufe ${from} → ${level} (Bildzeit ${Math.round(ms)} ms)`);
    if (level !== 'hoch') {
      life.setShadows(false);
      // Ohne Nachbearbeitung zeichnet das Bild auf die Leinwand, mit anderen
      // Programmen: die erst im Hintergrund übersetzen, dann umschalten
      if (composer && !dropping) {
        dropping = compileFor(scene, null).catch(() => {}).then(() => {
          // samt den Zielen der Pässe (Verdeckung, Leuchten): die gibt
          // composer.dispose() nicht frei
          for (const ps of composer?.passes ?? []) ps.dispose?.();
          composer?.dispose();
          composer = null;
          // Dampf wieder in die Szene, ohne Tiefe des Bildes
          if (steam) { scene.add(steam.mesh); steam.soft(null); }
          mirrorRT?.dispose(); mirrorRT = null;
          hallRefl.on.value = 0;
        });
      }
    }
    if (level === 'niedrig') { life.setCount(4); fpsCap = 30; }
    shadowSig = '';
    setPixels(Math.min(pixelRatio, PR_CAP[level]));
    qualityFn?.(quality());
  }
  const quality = () => ({ level, start: Q0, why: pick.why, forced: FORCED, pixelRatio, levels: QUALITY_LEVELS.slice() });
  // Schattenkarten in der echten Halle nur neu, wenn sich etwas bewegt, das
  // Schatten wirft: das Schiff (Ein- und Ausfahrt, Aufzug), der
  // Hallenmaßstab. Die Crew wirft dort keinen. Die gebaute Halle (prozedural,
  // ohne Hallenmodelle) hat laufende Teile mit Schatten: dort jedes Bild.
  function shadowsDue() {
    if (!realHall) return true;
    const g = current?.group, l = leaving?.group;
    const sig = `${g ? `${g.id}:${g.visible}:${g.position.y.toFixed(3)}:${g.rotation.y.toFixed(3)}` : '-'}|${l ? `${l.id}:${l.position.y.toFixed(3)}:${l.rotation.y.toFixed(3)}` : '-'}|${hallRoot.scale.x}`;
    if (sig === shadowSig) return false;
    shadowSig = sig;
    return true;
  }

  // Uhr der Bühne (s): aus dem Zeitstempel, den der Browser jedem Bild
  // mitgibt (frame), nicht aus dem Augenblick, in dem das Skript läuft. Der
  // schwankt um das, was vorher im selben Bild zu tun war, und jede Bewegung
  // mit ihm (20.10.2026).
  const T0 = performance.now();
  let raf = 0, visible = true, last = 0;
  // Takt des Schirms (20.10.2026): Median der Abstände zwischen den
  // Bildaufrufen des Browsers. Gezeichnet wird in ganzen Vielfachen davon;
  // 24 Bilder je Sekunde an einem 60-Hz-Schirm hießen abwechselnd jedes
  // zweite und dritte Bild, und so ruckelten Crew und Warnlichter im
  // Leerlauf (Krisz: „smoother animation“). paced() nimmt das Vielfache am
  // nächsten zum Wunschtakt, im Zweifel das schnellere: an 60 Hz im Leerlauf
  // 30 statt 24, an 144 Hz 24 im Leerlauf und 72 beim Bedienen.
  let vsMs = 1000 / 60, vsLast = 0;
  const vsD = [];
  function vsync(ts) {
    const d = ts - vsLast;
    vsLast = ts;
    if (!(d > 3 && d < 45)) return;
    vsD.push(d);
    if (vsD.length < 40) return;
    vsD.sort((a, b) => a - b);
    vsMs = vsD[vsD.length >> 1];
    vsD.length = 0;
  }
  const paced = (fps) => vsMs * Math.max(1, Math.floor(1000 / vsMs / fps + 0.25));
  // Freiraum der Kamera (2026-10-10). Ihre Grenze war eine Kugel um das
  // Ziel (ball in camSpace), die Halle ist keine: Ganz herausgezoomt fuhr
  // die Kamera
  // bei 16 bis 32 Grad Höhe in Balkone und Kabeltrassen der Seitenwände (das
  // Bild war grau), bei hohen Schiffen in die Deckenkästen, und ganz tief
  // stand sie auf 15 bis 17 m in einem Kistenstapel. Darum misst die
  // Seite vom Ziel der Startansicht aus je Richtung den Abstand zur ersten
  // Fläche der Halle: sechs kleine Bilder, eins je Würfelseite, ohne Möbel,
  // Schiff und Crew. Die Kamera bleibt davor, mit Rand, wie der Federarm
  // einer Spielkamera, und zwar über einen Kegel von 3 Grad um ihre
  // Richtung, damit auch eine Kante knapp neben dem Strahl nicht ins Bild
  // ragt. Möbel zählen als ihr Hüllquader: Hinter einer Kiste darf sie
  // stehen (sonst spränge sie ganz tief im Umlauf 19 m nach vorn), in ihr
  // nicht; dort geht sie zum näheren Ausgang. Was der Nutzer an Abstand will,
  // bleibt gemerkt: Ist der Weg wieder frei, gleitet sie dorthin zurück.
  const FREE_N = 128;
  // Würfelseiten: Blickrichtung und Oben; rechts ist Blick × Oben
  const FREE_FACES = [[1, 0, 0, 0, 1, 0], [-1, 0, 0, 0, 1, 0], [0, 1, 0, 0, 0, 1], [0, -1, 0, 0, 0, 1], [0, 0, 1, 0, 1, 0], [0, 0, -1, 0, 1, 0]].map((a) => {
    const f = new THREE.Vector3(a[0], a[1], a[2]), u = new THREE.Vector3(a[3], a[4], a[5]);
    return { f, u, r: new THREE.Vector3().crossVectors(f, u) };
  });
  let freeBusy = false, camWant = 0, camRef = 0;
  const camLast = new THREE.Vector3(), freeV = new THREE.Vector3();
  const freeA = new THREE.Vector3(), freeB = new THREE.Vector3(), freeS = new THREE.Vector3();
  // Sechs Bilder um o, eins je Würfelseite: je Pixel der Abstand zur ersten
  // Fläche unter root (last: zur letzten, dafür wird die Tiefe auf 0
  // gelöscht und die größere gewinnt), ohne skip und ohne Punkte, Linien und
  // Sprites; nichts getroffen heißt far (last: 0). poses: Lagen, die
  // nacheinander in dieselben Bilder gehen (je eine Funktion, die sie
  // einnimmt). Rendertarget und Material bleiben je Art für die nächste
  // Messung.
  const cubeKit = {};
  // je gezeichnetem Teil: gestreckt, wenn sein Material mit der Halle
  // wächst (das Tor nicht, es fehlt ohnehin, solange die Halle ruht)
  function cubeGrow(mat) {
    mat.onBeforeRender = (r, sc, cam, geo, obj) => {
      const on = [].concat(obj.material).some((m) => m?.userData?.grow && !m.userData.gate) ? 1 : 0;
      if (mat.uniforms.hgGrowOn.value !== on) { mat.uniforms.hgGrowOn.value = on; mat.uniformsNeedUpdate = true; }
    };
    return mat;
  }
  function cubeDist(kind, o, root, skip, last, near, far, poses = [null]) {
    const N = FREE_N;
    const kit = cubeKit[kind] || (cubeKit[kind] = {
      rt: new THREE.WebGLRenderTarget(N, N * 6),
      cam: new THREE.PerspectiveCamera(90, 1),
      // Abstand zu o als 24 Bit, Alpha 0 heißt: nichts getroffen. Die Halle
      // gestreckt wie im Bild (HALL_GROW, je Teil an oder aus: cubeGrow)
      mat: cubeGrow(new THREE.ShaderMaterial({
        uniforms: { uO: { value: new THREE.Vector3() }, uFar: { value: 1 }, hgInvK: hallNoTileInvK, hgGLo: hallGrow.lo, hgGHi: hallGrow.hi, hgGFLo: hallGrow.flo, hgGFHi: hallGrow.fhi, hgGrow: hallGrow.d, hgGate: hallGate, hgGrowOn: { value: 0 } },
        vertexShader: `uniform float hgInvK;\n${HALL_GROW_VERT}\nvarying vec3 vW;\nvoid main() { vec4 w = modelMatrix * vec4( position, 1.0 ); w.xyz += hgGrowOf( w.xyz * hgInvK ) / hgInvK; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: 'uniform vec3 uO;\nuniform float uFar;\nvarying vec3 vW;\nvoid main() { float d = floor( clamp( distance( vW, uO ) / uFar, 0.0, 1.0 ) * 16777215.0 ); float r = floor( d / 65536.0 ); float g = floor( ( d - r * 65536.0 ) / 256.0 ); gl_FragColor = vec4( r, g, d - r * 65536.0 - g * 256.0, 255.0 ) / 255.0; }',
        side: THREE.DoubleSide,
        depthFunc: last ? THREE.GreaterDepth : THREE.LessEqualDepth,
      })),
    });
    const { rt, mat, cam } = kit;
    cam.near = near; cam.far = far; cam.updateProjectionMatrix();
    cam.position.copy(o);
    mat.uniforms.uO.value.copy(o); mat.uniforms.uFar.value = far;
    const off = [];
    const hide = (n) => { if (n?.visible) { n.visible = false; off.push(n); } };
    for (const c of scene.children) if (c !== root) hide(c);
    for (const n of skip) hide(n);
    root.traverse((n) => { if (n.isPoints || n.isLine || n.isSprite) hide(n); });
    const keep = { bg: scene.background, fog: scene.fog, om: scene.overrideMaterial, rt: renderer.getRenderTarget(), ac: renderer.autoClear, cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha() };
    try {
      scene.background = null; scene.fog = null; scene.overrideMaterial = mat;
      renderer.autoClear = false;
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(rt);
      if (last) renderer.state.buffers.depth.setClear(0);
      renderer.clear();
      if (last) renderer.state.buffers.depth.setClear(1);
      for (const pose of poses) {
        pose?.();
        FREE_FACES.forEach((s, i) => {
          cam.up.copy(s.u);
          cam.lookAt(o.x + s.f.x, o.y + s.f.y, o.z + s.f.z);
          cam.updateMatrixWorld();
          rt.viewport.set(0, i * N, N, N);
          renderer.setRenderTarget(rt);
          renderer.render(scene, cam);
        });
      }
    } finally {
      renderer.state.buffers.depth.setClear(1);
      renderer.setRenderTarget(keep.rt);
      renderer.autoClear = keep.ac;
      renderer.setClearColor(keep.cc, keep.ca);
      scene.background = keep.bg; scene.fog = keep.fog; scene.overrideMaterial = keep.om;
      for (const n of off) n.visible = true;
    }
    const buf = new Uint8Array(N * N * 6 * 4);
    return renderer.readRenderTargetPixelsAsync(rt, 0, 0, N, N * 6, buf).then(() => {
      const dist = new Float32Array(N * N * 6);
      for (let j = 0; j < dist.length; j++) dist[j] = buf[j * 4 + 3] ? (buf[j * 4] * 65536 + buf[j * 4 + 1] * 256 + buf[j * 4 + 2]) / 16777215 * far : last ? 0 : far;
      return dist;
    });
  }
  // Die Halle vom Ziel der Startansicht aus, ohne Möbel
  function measureFree() {
    // gemessen wird die Einrichtung in Originalgröße, also nach propGlide
    if (propGlide || grow.glide) return;
    freeDirty = false;
    if (!realHall || !homeTgt || freeBusy || ort === 'werk') return;
    const hall = realHall, k = hall.group.scale.x, o = homeTgt.clone(), t0 = performance.now();
    freeBusy = true;
    let p;
    // Aufzug in Ruhelage: Der Schacht ist kein Platz für die Kamera
    const ly = hall.lift?.position.y ?? 0;
    if (hall.lift) hall.lift.position.y = 0;
    try { p = cubeDist('hall', o, hall.group, [...(hall.furniture ?? []).map((f) => f.mesh), ...(hall.deko ? [hall.deko.group] : [])], false, 0.02 * k, Math.max(controls.maxDistance, 1) * 1.6 + 10 * k); } catch (e) { p = Promise.reject(e); }
    if (hall.lift) hall.lift.position.y = ly;
    p.then((dist) => {
      // Inzwischen anderes Schiff oder andere Halle: neu messen
      if (hall === realHall && homeTgt && homeTgt.equals(o) && hall.group.scale.x === k && propK === k) {
        const boxes = furnitureBoxes(hall.furniture ?? [], 0.6 * k), deko = hall.deko ? dekoBoxes(hall.deko, 0.6 * k) : [];
        camFree = { o, dist, m: 0.6 * k, boxes: [...boxes, ...deko] };
        console.info(`[hangar] Freiraum der Kamera gemessen (6 × ${FREE_N}², ${Math.round(performance.now() - t0)} ms), ${boxes.length} Möbel und ${deko.length} Stücke der Hallendeko als Quader`);
      } else freeDirty = true;
    }).catch((e) => { if (!tot) console.warn('[hangar] Freiraum der Kamera nicht gemessen', e); }).finally(() => { freeBusy = false; });
  }
  // Hülle des Schiffs (2026-10-11). Die Kamera darf bis auf span · 0,45 an
  // ihr Ziel heran, und ganz hereingezoomt streifte sie Flügelspitzen,
  // Leitwerk und Kanzel (die Nahebene schnitt sie an), um einen Hardpoint
  // gedreht stand sie zwischen Rumpf und Fahrwerk. Darum misst die Seite vom
  // Blickziel aus je Richtung den Abstand zur fernsten Fläche des Schiffs in
  // Ruhelage, für ein neues Ziel gleich, wenn die Kamerafahrt dorthin
  // beginnt. Die Kamera bleibt mit Rand dahinter: Ein Schiff ist kein Raum,
  // um den fährt sie außen herum.
  const SHIP_M = 0.35;
  // Ohne echte Halle schwebt das Schiff um bis zu so viel über und unter
  // seiner Ruhelage (Carrack 1,1 m); gemessen wird dann über fünf Höhen
  // drinnen steht das Schiff still (das Stoßgitter liegt fest in der Welt)
  const shipBob = () => (reduceMotion || realHall || walk ? 0 : 0.009 * span);
  // shipHome: dieselbe Messung von der Schiffsmitte (homeTgt) aus, für den
  // geschobenen Blick (keepOut)
  let shipFree = null, shipHome = null, shipBusy = false;
  const aim = () => (fly ? fly.tb : controls.target);
  // am Ziel einer Fahrt steht es nur bis auf Rundung (lerpVectors)
  const sameAim = (a, b) => a.distanceToSquared(b) < 1e-8;
  const staleFrom = (m, o) => !m || m.c !== current || m.y !== current.group.userData.baseY || m.b !== shipBob() || !sameAim(m.o, o);
  const shipStale = () => current && !shipBusy && staleFrom(shipFree, aim());
  const homeStale = () => current && homeTgt && !shipBusy && staleFrom(shipHome, homeTgt);
  function measureShip(from = aim()) {
    const c = current, g = c.group, y = g.userData.baseY, b = shipBob(), o = from.clone(), t0 = performance.now(), home = !!homeTgt && sameAim(o, homeTgt);
    // Ruhelage wie in focus(): während der Einfahrt schwebt und dreht es noch.
    // Schwebt es, die fernste Fläche über die ganze Höhe: Ein fester Rand
    // reicht nicht, eine flach geschnittene Fläche wandert auf der Linie
    // zum Ziel um ein Vielfaches der Höhe.
    const pose = [g.position.y, g.rotation.y, g.visible];
    g.rotation.y = g.userData.yaw ?? SHIP_YAW; g.visible = true;
    const at = (h) => () => { g.position.y = y + b * h; g.updateMatrixWorld(true); };
    const poses = (b > 0 ? [-1, -0.5, 0, 0.5, 1] : [0]).map(at);
    shipBusy = true;
    let p;
    try { p = cubeDist('ship', o, g, [], true, 0.01, Math.max(controls.maxDistance, span) * 2, poses); } catch (e) { p = Promise.reject(e); }
    [g.position.y, g.rotation.y, g.visible] = pose; g.updateMatrixWorld(true);
    p.then((dist) => {
      if (current !== c || g.userData.baseY !== y) return;
      shipFree = { o, dist, c, y, b };
      if (home) shipHome = shipFree;
      // Läuft die Fahrt noch, endet sie gleich außerhalb statt danach zu springen
      if (fly && sameAim(o, fly.tb)) {
        const d = new THREE.Vector3().setFromSpherical(new THREE.Spherical(1, fly.b.phi, fly.b.theta));
        fly.b.radius = Math.max(fly.b.radius, Math.min(shipNeed(fly.tb, d), reachAt(fly.tb, d)));
      }
      console.info(`[hangar] Hülle des Schiffs gemessen (6 × ${FREE_N}²${b > 0 ? `, ${poses.length} Höhen` : ''}, ${Math.round(performance.now() - t0)} ms)`);
    }).catch((e) => {
      // nicht jedes Bild neu versuchen: erst wieder für ein anderes Ziel
      shipFree = { o, dist: null, c, y, b };
      if (home) shipHome = shipFree;
      if (!tot) console.warn('[hangar] Hülle des Schiffs nicht gemessen', e);
    }).finally(() => { shipBusy = false; });
  }
  // Wo steht das Schiff in der Startansicht im Bild? Je Kamerahöhe (0 bis
  // 80 Grad) über den ganzen Umlauf die oberste und unterste Stelle der
  // Hülle, als Tangens zur Blickachse: Ruhelage, Abstand der Startansicht.
  // 6000 Punkte x 36 Richtungen je Höhenstufe; mit 2500 Punkten und 24
  // Richtungen lag die C2 bei 30 Grad 30 px tiefer als gerechnet. Eine Stufe
  // rechnet erst, wenn die Kamera bei ihr steht: am Telefon dreht man nur
  // waagerecht, gebraucht werden dort 10 und 20 Grad.
  const LENS_EL = [0, 10, 20, 30, 40, 50, 60, 70, 80].map(THREE.MathUtils.degToRad);
  const LENS_M = 8;   // Pixel Luft zum unteren Bühnenrand
  const lensV = new THREE.Vector3();
  function shipFit() {
    const c = current, g = c.group, y = g.userData.baseY, d = homeDist(), o = homeTgt ?? controls.target;
    if (lensFit && lensFit.c === c && lensFit.y === y && Math.abs(lensFit.d - d) < 1e-3 * d && lensFit.o.equals(o)) return lensFit;
    const pose = [g.position.y, g.rotation.y], t0 = performance.now();
    g.position.y = y; g.rotation.y = g.userData.yaw ?? SHIP_YAW; g.updateMatrixWorld(true);
    const meshes = [];
    let n = 0;
    g.traverse((m) => { if (m.isMesh && m.geometry?.attributes.position) { meshes.push(m); n += m.geometry.attributes.position.count; } });
    const step = Math.max(1, Math.round(n / 6000)), P = [], v = new THREE.Vector3();
    for (const m of meshes) {
      const a = m.geometry.attributes.position;
      for (let i = 0; i < a.count; i += step) { v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).sub(o); P.push(v.x, v.y, v.z); }
    }
    [g.position.y, g.rotation.y] = pose; g.updateMatrixWorld(true);
    lensFit = { c, y, d, o: o.clone(), P, top: [], bot: [], ms: performance.now() - t0, told: false };
    return lensFit;
  }
  function fitAt(f, i) {
    if (f.top[i] !== undefined) return;
    const t0 = performance.now(), P = f.P, d = f.d, ce = Math.cos(LENS_EL[i]), se = Math.sin(LENS_EL[i]);
    let hi = -Infinity, lo = Infinity;
    for (let k = 0; k < 36; k++) {
      // Kamera bei o + d * (ce sa, se, ce ca), Blick f zum Ziel, oben u
      const sa = Math.sin(k * Math.PI / 18), ca = Math.cos(k * Math.PI / 18);
      const fx = -ce * sa, fy = -se, fz = -ce * ca, ux = -se * sa, uy = ce, uz = -se * ca;
      for (let j = 0; j < P.length; j += 3) {
        const z = d + P[j] * fx + P[j + 1] * fy + P[j + 2] * fz;
        if (z < 0.1) continue;
        const t = (P[j] * ux + P[j + 1] * uy + P[j + 2] * uz) / z;
        if (t > hi) hi = t;
        if (t < lo) lo = t;
      }
    }
    // ohne Punkte vor der Kamera zählt das Ziel selbst
    f.top[i] = Number.isFinite(hi) ? hi : 0; f.bot[i] = Number.isFinite(lo) ? lo : 0;
    f.ms += performance.now() - t0;
  }
  // Verschiebung für den Augenblick: das Schiff mittig in den freien Teil
  // unter dem Titel. Ist es höher als der freie Teil (von oben gesehen,
  // kleine Telefone), rückt es nur so weit, dass unten LENS_M Luft bleibt,
  // und reicht oben unter den Titel; reicht es schon ohne Verschiebung
  // tiefer, bleibt sie 0.
  function lensWant() {
    if (!coverTop) return 0;
    const h = H();
    if (!current) return Math.min(0.5, coverTop / h);
    const f = shipFit(), N = LENS_EL.length, off = lensV.subVectors(camera.position, controls.target);
    const el = THREE.MathUtils.clamp(Math.asin(off.y / Math.max(1e-6, off.length())), 0, LENS_EL[N - 1]);
    const i = Math.min(N - 2, Math.floor(el / LENS_EL[1])), a = (el - LENS_EL[i]) / LENS_EL[1];
    fitAt(f, i); fitAt(f, i + 1);
    if (!f.told) {
      f.told = true;
      console.info(`[hangar] Lage des Schiffs im Bild gerechnet (${f.P.length / 3} Punkte, 2 von ${N} Höhen, ${Math.round(f.ms)} ms)`);
    }
    const t = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
    const y0 = (h / 2) * (1 - (f.top[i] + (f.top[i + 1] - f.top[i]) * a) / t);
    const y1 = (h / 2) * (1 - (f.bot[i] + (f.bot[i + 1] - f.bot[i]) * a) / t);
    return (Math.max(0, Math.min((coverTop + h) / 2 - (y0 + y1) / 2, h - LENS_M - y1)) * 2) / h;
  }
  // Abstand in Richtung d (Einheitsvektor) aus den sechs Bildern
  function freeRay(d, dist = camFree.dist) {
    const ax = Math.abs(d.x), ay = Math.abs(d.y), az = Math.abs(d.z);
    const i = ax >= ay && ax >= az ? (d.x > 0 ? 0 : 1) : ay >= az ? (d.y > 0 ? 2 : 3) : (d.z > 0 ? 4 : 5);
    const s = FREE_FACES[i], df = d.dot(s.f), N = FREE_N;
    const px = Math.min(N - 1, Math.max(0, Math.floor((d.dot(s.r) / df + 1) * 0.5 * N)));
    const py = Math.min(N - 1, Math.max(0, Math.floor((d.dot(s.u) / df + 1) * 0.5 * N)));
    return dist[(i * N + py) * N + px];
  }
  // ... über einen Kegel von 3 Grad (Mitte, je sechs Strahlen bei 1,5 und 3
  // Grad), der kleinste (pick = Math.max: der größte)
  function freeCone(d, dist = camFree.dist, pick = Math.min) {
    let best = freeRay(d, dist);
    freeA.set(Math.abs(d.y) < 0.9 ? 0 : 1, Math.abs(d.y) < 0.9 ? 1 : 0, 0).cross(d).normalize();
    freeB.crossVectors(d, freeA);
    for (const t of [0.026, 0.052]) for (let j = 0; j < 6; j++) {
      const a = (j + (t > 0.03 ? 0.5 : 0)) * Math.PI / 3;
      freeS.copy(d).addScaledVector(freeA, Math.cos(a) * t).addScaledVector(freeB, Math.sin(a) * t).normalize();
      best = pick(best, freeRay(freeS, dist));
    }
    return best;
  }
  // Hüllquader je Möbel in der Welt, um den Rand m größer. Die Ecken in
  // Originalgröße merkt sich jedes Mesh einmal (box0), danach rechnet
  // scaleFurniture-gleich: Bezugspunkt + (Ecke - Bezugspunkt) * s.
  function furnitureBoxes(list, m) {
    const out = [];
    for (const f of list) {
      if (f.flat) continue;
      if (!f.box0) {
        const P = f.base || f.mesh.geometry.attributes.position.array;
        f.box0 = f.pieces.map(([i0, i1]) => {
          const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
          for (let i = i0 * 3; i < i1 * 3; i += 3) for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], P[i + a]); b[a + 3] = Math.max(b[a + 3], P[i + a]); }
          return b;
        });
      }
      f.mesh.updateWorldMatrix(true, false);
      // wächst die Halle, rückt jedes Stück mit seinem Bezugspunkt (growRigFurniture)
      const G = realHall?.grow, at = f.growAt ?? [0, 0, 0];
      f.pieces.forEach(([, , ax, ay, az], j) => {
        const b = f.box0[j], A = [ax, ay, az];
        const box = new THREE.Box3(
          new THREE.Vector3(...[0, 1, 2].map((a) => A[a] + (b[a] - A[a]) * f.s)),
          new THREE.Vector3(...[0, 1, 2].map((a) => A[a] + (b[a + 3] - A[a]) * f.s)));
        box.applyMatrix4(f.mesh.matrixWorld);
        if (G) box.translate(growOff(ax + at[0] - G.org.x, ay + at[1] - G.org.y, az + at[2] - G.org.z, growV).multiplyScalar(hallRoot.scale.x));
        out.push(box.expandByScalar(m));
      });
    }
    return out;
  }
  const hallOk = (p) => {
    freeV.subVectors(p, camFree.o);
    const D = freeV.length();
    return D < 1e-3 || D <= freeCone(freeV.divideScalar(D)) - camFree.m;
  };
  const inBox = (p) => camFree.boxes.find((b) => b.containsPoint(p));
  const freeOk = (p) => hallOk(p) && !inBox(p);
  // Ein- und Austritt der Linie t + s·d durch den Quader b (s ab t)
  function boxSpan(t, d, b) {
    let s0 = -Infinity, s1 = Infinity;
    for (const a of ['x', 'y', 'z']) {
      if (Math.abs(d[a]) < 1e-9) continue;
      const u = (b.min[a] - t[a]) / d[a], v = (b.max[a] - t[a]) / d[a];
      s0 = Math.max(s0, Math.min(u, v)); s1 = Math.min(s1, Math.max(u, v));
    }
    return [s0, s1];
  }
  // Das Blickziel selbst muss nur vor der ersten Fläche liegen, ohne Rand
  // und Kegel: ein Hardpoint knapp über dem Boden wäre sonst nie frei, und
  // die Grenze fiele im Fokus darauf ganz aus
  const targetOk = (p) => {
    freeV.subVectors(p, camFree.o);
    const D = freeV.length();
    return (D < 1e-3 || D <= freeRay(freeV.divideScalar(D))) && !inBox(p);
  };
  // Abstand, den die Kamera in Richtung d vom Ziel t mindestens braucht, um
  // außerhalb des Schiffs zu stehen (0: kein Schiff in dieser Richtung).
  // Innerhalb des 3-Grad-Kegels zählt die fernste Fläche voll, weiter außen
  // (sieben Ringe bis 34 Grad) weniger: Eine Fläche im Winkel a verlangt nur
  // L mit L + 1,2 · L · a = ihr Abstand, also um 1,2 · L je Bogenmaß weniger,
  // geschlossen gelöst, damit nichts von Bild zu Bild nachpendelt. So gleitet
  // die Kamera beim Drehen um einen Hardpoint vor dem Rumpf hinaus, statt bis
  // zu 7 m zu springen.
  const SHIP_RINGS = [5, 9, 13, 18, 23, 28, 34].map((g, i) => ({
    a: g * Math.PI / 180, c: Math.cos(g * Math.PI / 180), s: Math.sin(g * Math.PI / 180),
    j: Array.from({ length: 12 }, (_, j) => [Math.cos((j + (i % 2) * 0.5) * Math.PI / 6), Math.sin((j + (i % 2) * 0.5) * Math.PI / 6)]),
  }));
  function shipNeed(t, d) {
    if (!shipFree?.dist || shipFree.c !== current || !sameAim(shipFree.o, t)) return 0;
    const dist = shipFree.dist, f = freeCone(d, dist, Math.max);
    let need = f > 0 ? f + SHIP_M : 0;
    freeA.set(Math.abs(d.y) < 0.9 ? 0 : 1, Math.abs(d.y) < 0.9 ? 1 : 0, 0).cross(d).normalize();
    freeB.crossVectors(d, freeA);
    for (const r of SHIP_RINGS) for (const [cb, sb] of r.j) {
      freeS.copy(d).multiplyScalar(r.c).addScaledVector(freeA, cb * r.s).addScaledVector(freeB, sb * r.s);
      const g = freeRay(freeS, dist);
      if (g > 0) need = Math.max(need, (g + SHIP_M) / (1 + 1.2 * r.a));
    }
    return need;
  }
  // So weit darf die Kamera vom Ziel t in Richtung d (Einheitsvektor): in
  // der echten Halle ihr Raum (camSpace), sonst der Höchstabstand
  const reachAt = (t, d) => (camSp ? Math.min(controls.maxDistance, camReach(camSp, t, d)) : controls.maxDistance);
  // Nach controls.update(): Die Kamera bleibt in ihrem Raum der Halle
  // (camSpace). OrbitControls kennt nur den größten Abstand, den bis hinter
  // Bug und Heck; zur Seite und nach oben endet der Raum früher, dort rückt
  // sie auf der Linie zum Blickziel hinein. Während der Kamerafahrt eines
  // Schiffswechsels (camHold) bleibt sie, wie die Fahrt sie führt.
  function keepRoom() {
    if (!camSp || camHold) return;
    const c = camera.position, t = controls.target, L = keepD.subVectors(c, t).length();
    if (L < 1e-6) return;
    const far = camReach(camSp, t, keepD.divideScalar(L));
    if (L > far) c.copy(keepAt(t, far));
  }
  // Nach controls.update(): Steckt die Kamera im Schiff oder streift es, geht
  // sie auf der Linie vom Blickziel nach außen hinter seine fernste Fläche.
  // Steht sie dann nicht frei in der Halle, geht sie auf der Linie zum
  // Blickziel zum ersten freien Punkt von ihr aus; steht sie bei freier
  // Halle in einem Möbel, zum näheren Ausgang (nach außen nur, wenn es dort
  // frei ist). Ist die Linie nirgends frei, bleibt sie.
  const keepD = new THREE.Vector3(), keepQ = new THREE.Vector3();
  const keepAt = (t, x) => keepQ.copy(t).addScaledVector(keepD, x);
  const keepHeld = { t: [0, 0, 0], d: [0, 0, 0], x: -1 };   // voriger Halt des Federarms (camRest)
  function keepFree() {
    const c = camera.position, t = controls.target;
    let L = keepD.subVectors(c, t).length();
    if (L < 1e-6) return;
    keepD.divideScalar(L);
    // Geschoben steht das Ziel irgendwo in der Halle, das Schiff womöglich
    // hinter der Kamera: Die Linie vom Ziel hinaus führte dann durch den
    // Rumpf auf seine andere Seite. Dort hält keepOut die Kamera draußen.
    const need = panned ? 0 : shipNeed(t, keepD), far = camHold ? controls.maxDistance : reachAt(t, keepD);
    if (L < need) { L = Math.min(need, far); c.copy(keepAt(t, L)); }
    if (!camFree || freeOk(c) || !targetOk(t)) return;
    const b = hallOk(c) && inBox(c);
    if (b) {
      const [s0, s1] = boxSpan(t, keepD, b), out = s1 + 1e-3;
      if (out - L < L - s0 && out <= far && freeOk(keepAt(t, out))) { c.copy(keepQ); return; }
    }
    const lo = camPull(L, (x) => freeOk(keepAt(t, x)));
    if (lo < 0) return;
    // Raste (camRest): am vorigen Halt auf das Bit dieselbe Stelle, sonst
    // zitterte die Kamera hier Bild für Bild um Bruchteile eines Millimeters
    const H = keepHeld;
    if (camRest(H, t, keepD, lo, L)) c.set(H.t[0] + H.d[0] * H.x, H.t[1] + H.d[1] * H.x, H.t[2] + H.d[2] * H.x);
    else c.copy(keepAt(t, lo));
  }
  // In der Werkhalle bleibt die Kamera im Raum (mit Rand vor Wänden, Boden
  // und Decke): auf der Linie vom Blickziel nach außen bis zur ersten Wand
  function keepWerk() {
    const c = camera.position, t = controls.target, k = hallRoot.scale.x, R = WERK.raum, m = 0.8, wx = wkX();
    let L = keepD.subVectors(c, t).length();
    if (L < 1e-6) return;
    keepD.divideScalar(L);
    for (const [a, lo, hi] of [['x', R.x[0] + m + wx, R.x[1] - m + wx], ['y', 0.4, R.h - 0.8], ['z', R.z[0] + m, R.z[1] - m]]) {
      const d = keepD[a], p = t[a] / k;
      if (d > 1e-9) L = Math.min(L, ((hi - p) * k) / d);
      else if (d < -1e-9) L = Math.min(L, ((lo - p) * k) / d);
    }
    // vor den Arbeitsplätzen am Boden (WERK_BODEN): erster Eintritt in die
    // Hülle einer Zone, von außen; steht das Ziel darin, gilt sie nicht
    const g = WERK_BODEN_RAND;
    for (const { h } of werkBodenHuellen) {
      let a0 = -Infinity, a1 = Infinity;
      for (const [a, lo, hi] of [['x', h[0] - g + wx, h[1] + g + wx], ['y', -1e3, h[2] + g], ['z', h[3] - g, h[4] + g]]) {
        const d = keepD[a], p = t[a] / k;
        if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) { a0 = Infinity; break; } continue; }
        const s0 = ((lo - p) * k) / d, s1 = ((hi - p) * k) / d;
        a0 = Math.max(a0, Math.min(s0, s1)); a1 = Math.min(a1, Math.max(s0, s1));
      }
      if (a0 > 0 && a0 <= a1) L = Math.min(L, a0);
    }
    c.copy(keepAt(t, Math.max(0, L)));
  }
  // Schieben (rechte Maustaste). OrbitControls schiebt in update(), also
  // auch zwischen zwei Bildern im Zeigerereignis; darum prüft keepPan gleich
  // dort. Das Blickziel bleibt in der Halle, mit 2,5 · camFree.m Rand vor
  // der ersten Fläche vom Ziel der Startansicht aus und außerhalb der Möbel,
  // in der Werkhalle mit 1,5 m Rand im Raum. Reißt ein Schritt die Grenze,
  // gleitet es an ihr entlang (nur x, dann nur z), sonst bleibt es; die
  // Kamera rückt um dasselbe. Ohne gemessene Halle oder Hülle schiebt nichts.
  const ORBIT_PAN = 2;   // OrbitControls: state beim Schieben (_STATE.PAN)
  const PAN_SLIDE = [[1, 1], [1, 0], [0, 1]];
  const panT = new THREE.Vector3(), panD = new THREE.Vector3(), panT0 = new THREE.Vector3(), panC0 = new THREE.Vector3();
  const panPrevT = new THREE.Vector3(), panPrevC = new THREE.Vector3(), outV = new THREE.Vector3();
  let panPrevS = -Infinity;
  function panAllowed(t) {
    if (ort === 'werk') {
      const k = hallRoot.scale.x, R = WERK.raum, m = 1.5, wx = wkX(), x = t.x / k, z = t.z / k;
      return x >= R.x[0] + m + wx && x <= R.x[1] - m + wx && z >= R.z[0] + m && z <= R.z[1] - m && !werkImBoden(x - wx, t.y / k, z, WERK_BODEN_RAND);
    }
    if (!camFree) return false;
    freeV.subVectors(t, camFree.o);
    const D = freeV.length();
    return (D < 1e-3 || D <= freeCone(freeV.divideScalar(D)) - 2.5 * camFree.m) && !inBox(t);
  }
  // Abstand der Stelle p zur Hülle des Schiffs, auf der Linie von der
  // Schiffsmitte aus hinter ihrer fernsten Fläche gemessen (shipHome): ab 0
  // steht p sicher draußen. Streng: Was von der Mitte aus vor einer Fläche
  // liegt, Buchten und der Raum unter Flügeln, zählt zum Schiff. null: noch
  // nicht gemessen.
  function shipOut(p) {
    if (!current) return Infinity;
    if (!shipHome?.dist || shipHome.c !== current) return null;
    outV.subVectors(p, shipHome.o);
    const D = outV.length();
    if (D < 1e-6) return -Infinity;
    const f = freeCone(outV.divideScalar(D), shipHome.dist, Math.max);
    return f > 0 ? D - f - SHIP_M : Infinity;
  }
  function keepPan(t0, c0) {
    const t = controls.target, now = performance.now();
    if (controls.state === ORBIT_PAN) panLive = now;
    panD.subVectors(t, t0);
    // nur, was die Maus schob, samt Nachlauf der Dämpfung (bei wenigen
    // Bildern je Sekunde läuft der fast ganz nach dem Loslassen)
    if (panD.lengthSq() < 1e-12 || fly || trip || !panLive) return;
    let ok = false;
    if (shipOut(c0) != null) {
      for (const [mx, mz] of PAN_SLIDE) {
        panT.set(t0.x + panD.x * mx, t.y, t0.z + panD.z * mz);
        if (panAllowed(panT)) { ok = true; break; }
      }
    }
    if (!ok) panT.copy(t0);
    if (!panned && panT.distanceToSquared(t0) > 1e-12) {
      panned = true; onPoint = false;
      panPrevT.copy(t0); panPrevC.copy(c0); panPrevS = shipOut(c0);
    }
    panD.subVectors(panT, t);
    t.add(panD); camera.position.add(panD);
  }
  const orbitUpdate = controls.update.bind(controls);
  controls.update = (dt) => {
    panT0.copy(controls.target); panC0.copy(camera.position);
    const r = orbitUpdate(dt);
    keepPan(panT0, panC0);
    return r;
  };
  // Geschoben (panned) gilt keepFree nur noch für die Halle: Am Ende jedes
  // Bilds darf die Kamera nicht in die Hülle (shipOut unter 0). Rückte sie
  // hinein, gehen Ziel und Kamera auf den Stand des letzten Bilds zurück,
  // ob Schieben, Drehen oder Zoomen sie brachte. Stand sie schon drin (vom
  // Hardpoint aus geschoben), darf sie nur hinaus.
  function keepOut() {
    const s = shipOut(camera.position);
    if (s == null) return;
    if (s < 0 && s < panPrevS - 1e-3) { controls.target.copy(panPrevT); camera.position.copy(panPrevC); return; }
    panPrevT.copy(controls.target); panPrevC.copy(camera.position); panPrevS = s;
  }

  // Einsteigen (Krisz 29.10.2026 20:49: „ja ich will auch in die
  // innenräume“). Der Innenraum ist je Schiff eine eigene Datei im
  // Modellraum des Rumpfs (PC-Lauf Hangar-Innenleben,
  // .planning/notes/hangar-innenleben.md), dazu Lampen und Einstiegspunkte
  // des Spiels (opts.interior[pfad].meta). Beides lädt erst beim Einsteigen,
  // und nach dem Aussteigen ist der Innenraum wieder aus: Die Halle kostet
  // so viel wie vorher. Drinnen: Ziehen schaut umher, rechte Maustaste, WASD
  // oder Pfeiltasten gehen, das Mausrad geht vor und zurück, Umschalt läuft,
  // Esc steigt aus. Wände, Boden und Stufen kommen aus einem Stoßgitter über
  // Rumpf und Innenraum (walkGrid), Licht aus den Lampen des Spiels
  // (walkLamps).
  const innerOf = (u) => (u && opts.interior?.[u.split('?')[0]]) || null;
  const WALK_EYE = 1.65, WALK_R = 0.26, WALK_STEP = 0.45, WALK_SPEED = 1.6, WALK_RUN = 3.6;
  const WALK_CELL = 0.75, WALK_FOV = 70, WALK_MIN_EDGE = 0.12;
  // Sitzen statt Gehen (Jäger): Auge so hoch über dem Sitzpunkt des Spiels,
  // und so wenig Boden (Felder zu WALK_REACH_CELL) reicht nicht zum Gehen
  const WALK_SIT = 0.75, WALK_SIT_MAX = 12;
  // Spielstärke der Innenlampen -> three.js. Die Datei trägt sie in anderer
  // Einheit als die Halle (Railen im Mittel 750, Halle 5); am Render
  // abgeglichen, gedeckelt, damit einzelne Strahler (Freelancer bis
  // 4,5 Mio.) nicht weiß ausbrennen.
  const WALK_LAMP_K = HALL_LIGHT_SCALE * 5 / 750, WALK_LAMP_MAX = 40;
  let walkFn = null;
  const walkCan = () => !!(current?.inner && !current.werk);
  const walkState = () => walkFn?.({ can: walkCan(), on: !!walk, busy: !!walk && walk.state !== 'on', sit: !!walk?.sit });
  // Innenraum laden, herrichten wie den Rumpf und neben dessen Modell
  // hängen (dasselbe Elternteil, also derselbe Modellraum). Einmal je
  // Schiff, danach bleibt er bis zum Wechsel geladen, aber außerhalb aus.
  function loadInner(c) {
    if (c.innerP) return c.innerP;
    const inf = c.inner, t0 = performance.now();
    c.innerP = (async () => {
      const [g, meta] = await Promise.all([
        fetchGltf(inf.url, 'interior', inf.bytes || 8e6),
        lebt(fetch(inf.meta).then((r) => (r.ok ? r.json() : null), () => null)),
      ]);
      if (current !== c) { disposeObject(g.scene); return null; }
      const root = g.scene;
      let tris = 0;
      root.traverse((n) => {
        if (!n.isMesh) return;
        n.castShadow = false; n.receiveShadow = true;
        if (dressTextured(n)) tris += (n.geometry.index?.count ?? n.geometry.attributes.position.count) / 3;
      });
      root.visible = false;
      c.model.parent.add(root);
      root.updateMatrixWorld(true);
      c.innerRoot = root;
      innerFit(c);
      await prepare(root);
      if (current !== c) return null;
      const lamps = (meta?.lights ?? []).filter((l) => Array.isArray(l.p) && l.intensity > 0);
      const spots = (meta?.spots ?? []).filter((s) => Array.isArray(s.p));
      console.info(`[hangar] Innenraum geladen: ${Math.round(tris)} Dreiecke, ${lamps.length} Lampen, ${spots.length} Einstiegspunkte, ${Math.round(performance.now() - t0)} ms`);
      return { root, lamps, spots, coarse: null };
    })().catch((e) => { console.warn('[hangar] Innenraum nicht geladen', e); c.innerP = null; return null; })
      .finally(() => { prog.delete('interior'); progressFn?.(100); });
    return c.innerP;
  }

  // Stoßgitter: alle Dreiecke der roots, die im Kasten box liegen und eine
  // Kante ab minEdge haben (Nieten und Kleinteile halten niemanden auf), in
  // Weltkoordinaten; das Schiff steht still, solange jemand drin ist. Je
  // Würfel von WALK_CELL m die Dreiecke, die seinen Kasten berühren, als
  // Liste (start, items).
  async function walkGrid(roots, box, pause, minEdge = WALK_MIN_EDGE) {
    let P = new Float32Array(9 * 65536), n = 0;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), lo = box.min, hi = box.max, e2 = minEdge * minEdge;
    const meshes = [];
    for (const r of roots) r.traverse((m) => { if (m.isMesh && m.geometry?.attributes.position && shown(m)) meshes.push(m); });
    for (const m of meshes) {
      const pos = m.geometry.attributes.position, idx = m.geometry.index, cnt = idx ? idx.count : pos.count, W = m.matrixWorld;
      for (let i = 0; i < cnt; i += 3) {
        a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(W);
        b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(W);
        d.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(W);
        if ((i & 32767) === 0) await pause();
        if (Math.max(a.x, b.x, d.x) < lo.x || Math.min(a.x, b.x, d.x) > hi.x || Math.max(a.y, b.y, d.y) < lo.y || Math.min(a.y, b.y, d.y) > hi.y || Math.max(a.z, b.z, d.z) < lo.z || Math.min(a.z, b.z, d.z) > hi.z) continue;
        if (e2 && Math.max(a.distanceToSquared(b), b.distanceToSquared(d), d.distanceToSquared(a)) < e2) continue;
        if (n * 9 + 9 > P.length) { const q = new Float32Array(P.length * 2); q.set(P); P = q; }
        const o = n * 9;
        P[o] = a.x; P[o + 1] = a.y; P[o + 2] = a.z; P[o + 3] = b.x; P[o + 4] = b.y; P[o + 5] = b.z; P[o + 6] = d.x; P[o + 7] = d.y; P[o + 8] = d.z;
        n++;
      }
    }
    const C = WALK_CELL, nx = Math.max(1, Math.ceil((hi.x - lo.x) / C)), ny = Math.max(1, Math.ceil((hi.y - lo.y) / C)), nz = Math.max(1, Math.ceil((hi.z - lo.z) / C));
    const cell = (v, o, k) => Math.min(k - 1, Math.max(0, Math.floor((v - o) / C)));
    const range = (t, f) => {
      const o = t * 9;
      const x0 = cell(Math.min(P[o], P[o + 3], P[o + 6]), lo.x, nx), x1 = cell(Math.max(P[o], P[o + 3], P[o + 6]), lo.x, nx);
      const y0 = cell(Math.min(P[o + 1], P[o + 4], P[o + 7]), lo.y, ny), y1 = cell(Math.max(P[o + 1], P[o + 4], P[o + 7]), lo.y, ny);
      const z0 = cell(Math.min(P[o + 2], P[o + 5], P[o + 8]), lo.z, nz), z1 = cell(Math.max(P[o + 2], P[o + 5], P[o + 8]), lo.z, nz);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) f((x * ny + y) * nz + z);
    };
    const start = new Uint32Array(nx * ny * nz + 1);
    for (let t = 0; t < n; t++) { range(t, (k) => { start[k + 1]++; }); if ((t & 32767) === 0) await pause(); }
    for (let k = 0; k < nx * ny * nz; k++) start[k + 1] += start[k];
    const items = new Uint32Array(start[nx * ny * nz]), fill = start.slice(0, -1);
    for (let t = 0; t < n; t++) { range(t, (k) => { items[fill[k]++] = t; }); if ((t & 32767) === 0) await pause(); }
    return { P: P.subarray(0, n * 9), n, lo: lo.clone(), nx, ny, nz, start, items, stamp: new Uint32Array(n), q: 0, cell };
  }
  // sichtbar samt aller Eltern
  const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  // Jedes Dreieck des Gitters im Kasten [x0..x1, y0..y1, z0..z1] einmal; gibt
  // f true zurück, ist die Suche zu Ende (und gridEach gibt true zurück)
  function gridEach(g, x0, y0, z0, x1, y1, z1, f) {
    const q = ++g.q;
    const ax = g.cell(x0, g.lo.x, g.nx), bx = g.cell(x1, g.lo.x, g.nx), ay = g.cell(y0, g.lo.y, g.ny), by = g.cell(y1, g.lo.y, g.ny), az = g.cell(z0, g.lo.z, g.nz), bz = g.cell(z1, g.lo.z, g.nz);
    for (let x = ax; x <= bx; x++) for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) {
      const k = (x * g.ny + y) * g.nz + z;
      for (let i = g.start[k]; i < g.start[k + 1]; i++) {
        const t = g.items[i];
        if (g.stamp[t] === q) continue;
        g.stamp[t] = q;
        if (f(t) === true) return true;
      }
    }
    return false;
  }
  // Nächster Punkt des Dreiecks t zu (px, py, pz) nach out (Ericson,
  // Real-Time Collision Detection 5.1.5)
  function closestOnTri(P, t, px, py, pz, out) {
    const o = t * 9, ax = P[o], ay = P[o + 1], az = P[o + 2];
    const abx = P[o + 3] - ax, aby = P[o + 4] - ay, abz = P[o + 5] - az, acx = P[o + 6] - ax, acy = P[o + 7] - ay, acz = P[o + 8] - az;
    const apx = px - ax, apy = py - ay, apz = pz - az;
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    if (d1 <= 0 && d2 <= 0) return out.set(ax, ay, az);
    const bpx = px - P[o + 3], bpy = py - P[o + 4], bpz = pz - P[o + 5];
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) return out.set(P[o + 3], P[o + 4], P[o + 5]);
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return out.set(ax + abx * v, ay + aby * v, az + abz * v); }
    const cpx = px - P[o + 6], cpy = py - P[o + 7], cpz = pz - P[o + 8];
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
    if (d6 >= 0 && d5 <= d6) return out.set(P[o + 6], P[o + 7], P[o + 8]);
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return out.set(ax + acx * w, ay + acy * w, az + acz * w); }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
      return out.set(P[o + 3] + (P[o + 6] - P[o + 3]) * w, P[o + 4] + (P[o + 7] - P[o + 4]) * w, P[o + 5] + (P[o + 8] - P[o + 5]) * w);
    }
    const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
    return out.set(ax + abx * v + acx * w, ay + aby * v + acy * w, az + abz * v + acz * w);
  }
  // Kugel (p, r) aus den Flächen schieben, nur waagrecht (Wände; Boden und
  // Stufen nimmt walkFloor). Gibt die Zahl der Berührungen zurück.
  const wQ = new THREE.Vector3(), wPush = new THREE.Vector3();
  function walkPush(g, p, r) {
    let hits = 0;
    for (let it = 0; it < 3; it++) {
      wPush.set(0, 0, 0);
      let any = 0;
      gridEach(g, p.x - r, p.y - r, p.z - r, p.x + r, p.y + r, p.z + r, (t) => {
        closestOnTri(g.P, t, p.x, p.y, p.z, wQ);
        const dx = p.x - wQ.x, dz = p.z - wQ.z, dy = p.y - wQ.y, d = Math.sqrt(dx * dx + dy * dy + dz * dz), h = Math.sqrt(dx * dx + dz * dz);
        if (d >= r || h < 1e-5) return;
        wPush.x += (dx / h) * (r - d); wPush.z += (dz / h) * (r - d); any++;
      });
      if (!any) break;
      hits += any;
      p.x += wPush.x; p.z += wPush.z;
    }
    return hits;
  }
  // Höchste Fläche unter (x, top, z) bis top - depth (Möller-Trumbore mit
  // Strahl nach unten); null, wenn keine
  function walkFloor(g, x, top, z, depth) {
    let best = null;
    gridEach(g, x - 0.01, top - depth, z - 0.01, x + 0.01, top, z + 0.01, (t) => {
      const P = g.P, o = t * 9, ax = P[o], ay = P[o + 1], az = P[o + 2];
      const e1x = P[o + 3] - ax, e1y = P[o + 4] - ay, e1z = P[o + 5] - az, e2x = P[o + 6] - ax, e2y = P[o + 7] - ay, e2z = P[o + 8] - az;
      // Richtung (0, -1, 0): h = d × e2 = (-e2z, 0, e2x)
      const hx = -e2z, hz = e2x, det = e1x * hx + e1z * hz;
      if (Math.abs(det) < 1e-9) return;
      const f = 1 / det, sx = x - ax, sy = top - ay, sz = z - az, u = f * (sx * hx + sz * hz);
      if (u < 0 || u > 1) return;
      // q = s × e1, v = f · d · q, t = f · e2 · q
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * -qy;
      if (v < 0 || u + v > 1) return;
      const dist = f * (e2x * qx + e2y * qy + e2z * qz);
      if (dist < 0 || dist > depth) return;
      const y = top - dist;
      if (best === null || y > best) best = y;
    });
    return best;
  }
  // Augenpunkt über dem Boden bei p (Weltkoordinaten) und ob dort Platz ist
  function walkStand(g, p) {
    const f = walkFloor(g, p.x, p.y + 0.6, p.z, 3);
    if (f === null) return null;
    const e = new THREE.Vector3(p.x, f + WALK_EYE, p.z);
    for (const h of [WALK_EYE, WALK_EYE - 0.8, WALK_STEP + WALK_R]) {
      const s = new THREE.Vector3(e.x, f + h, e.z), x = s.x, z = s.z;
      walkPush(g, s, WALK_R);
      if (Math.hypot(s.x - x, s.z - z) > 0.35) return null;
      e.x = s.x; e.z = s.z;
    }
    return { e, floor: f };
  }

  // Grober Innenraum im Rumpf: #257 lässt im Rumpf stehen, was man durch
  // Glas sieht (Carrack 607 000 Dreiecke), ausgedünnt wie der Rumpf. Neben
  // dem scharfen läge er als zweite, gröbere Fläche. Er geht, solange der
  // scharfe an ist: nach Kennzeichen (extras.interior, Teil B des PC-Laufs),
  // sonst nach Lage. Ein Teil des Rumpfs, dessen Ecken zu COARSE_HIT auf
  // Flächen des scharfen Innenraums liegen (bis COARSE_TOL), ist dessen
  // ausgedünnte Kopie: Das Ausdünnen lässt die Ecken auf ihren alten Plätzen.
  const COARSE_TOL = 0.04, COARSE_HIT = 0.8, COARSE_SAMPLES = 48;
  async function coarseOf(c, inner, pause) {
    const marked = [];
    c.model.traverse((n) => { if (n.isMesh && n.userData?.interior) marked.push(n); });
    if (marked.length) return { list: marked, by: 'Kennzeichen' };
    const box = new THREE.Box3().setFromObject(inner.root).expandByScalar(COARSE_TOL);
    const g = await walkGrid([inner.root], box, pause, 0);
    const list = [], v = new THREE.Vector3(), mb = new THREE.Box3(), T = COARSE_TOL, T2 = T * T;
    const meshes = [];
    c.model.traverse((n) => { if (n.isMesh && n.geometry?.attributes.position && !n.userData.damage) meshes.push(n); });
    let k = 0;
    for (const m of meshes) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      if (!mb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld).intersectsBox(box)) continue;
      const pos = m.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / COARSE_SAMPLES));
      let n = 0, hit = 0;
      for (let i = 0; i < pos.count; i += step) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); n++;
        if (box.containsPoint(v) && gridEach(g, v.x - T, v.y - T, v.z - T, v.x + T, v.y + T, v.z + T, (t) => closestOnTri(g.P, t, v.x, v.y, v.z, wQ).distanceToSquared(v) < T2)) hit++;
      }
      if (n && hit >= COARSE_HIT * n) list.push(m);
      if ((++k & 31) === 0) await pause();
    }
    return { list, by: 'Lage' };
  }
  // Innenraum an (scharf an, grob aus) oder aus (wie vor dem Einsteigen)
  function innerShow(inner, on) {
    inner.root.visible = on;
    for (const m of inner.coarse?.list ?? []) m.visible = !on;
  }

  async function enter() {
    const c = current;
    // nicht während eines Wechsels (Aufzug unterwegs oder unten, Einfahrt)
    if (!walkCan() || walk || post || trip || leaving || lift.dur || Math.abs(lift.y) > 1e-3 || performance.now() - c.born < 1600 || !revealed) return false;
    const me = walk = { c, state: 'load', saved: { t: controls.target.clone(), p: camera.position.clone() }, keys: new Set(), yaw: 0, pitch: 0, drag: null, mv: new THREE.Vector2(), fov: 0 };
    fly = null; controls.enabled = false; dragging = false;
    walkState(); wake(1000);
    const inner = await loadInner(c);
    if (walk !== me) return false;
    if (!inner) { leave(true); return false; }
    const t0 = performance.now(), pause = slicer(12, rast);
    c.group.updateMatrixWorld(true);
    // an, bevor coarseOf misst: Gitter nehmen nur Sichtbares
    inner.root.visible = true;
    if (!inner.coarse) {
      inner.coarse = await coarseOf(c, inner, pause);
      if (walk !== me) return false;
      console.info(`[hangar] Grober Innenraum im Rumpf: ${inner.coarse.list.length} Teile aus (nach ${inner.coarse.by}), ${Math.round(performance.now() - t0)} ms`);
    }
    innerShow(inner, true);
    // Kasten: Innenraum mit 1 m Rand, dazu jeder Einstiegspunkt mit 1,5 m
    // (Cockpits stecken bei manchen Schiffen im Rumpf, Freelancer); darüber
    // hinaus geht niemand
    const box = new THREE.Box3().setFromObject(inner.root).expandByScalar(1), sp = new THREE.Vector3();
    // Einstiegspunkte im Ursprung des Modells hat das Spiel nicht gesetzt
    // (Gladius: Zugang und Tür bei 0, 0, 0); sie lägen mitten im Rumpf und
    // führten die Kamera unter das Schiff (Hangar-Politur 22.11.2026)
    const spots = inner.spots.filter((s) => s.p.some((v) => Math.abs(v) > 1e-3));
    for (const s of spots) box.union(new THREE.Box3().setFromCenterAndSize(sp.set(...s.p).applyMatrix4(c.model.matrixWorld), new THREE.Vector3(3, 3, 3)));
    const t1 = performance.now();
    const grid = await walkGrid([inner.root, c.model], box, pause);
    if (walk !== me) return false;
    me.grid = grid; me.box = box;
    console.info(`[hangar] Stoßgitter: ${grid.n} Dreiecke in ${grid.nx}×${grid.ny}×${grid.nz} Zellen, ${Math.round(performance.now() - t1)} ms`);
    // Einstieg: Pilot zuerst, dann Zugänge, Türen, Rampen, Leitern, Aufzüge;
    // der erste mit Boden und Platz, sonst einen Schritt dahinter. Blick
    // nach vorn (Bug in -Z im Modellraum).
    const W = c.model.matrixWorld, order = ['seat', 'access', 'door', 'ramp', 'ladder', 'elevator'];
    const rank = (s) => (order.indexOf(s.kind) + 1 || 9) * 2 - (/pilot/i.test(s.name) ? 1 : 0);
    const back = new THREE.Vector3(0, 0, 1).transformDirection(W).setY(0).normalize();
    // Wer vom Sitz aus nicht weiterkommt (Lehne hinter sich, Freelancer),
    // steht am nächsten Punkt mit mindestens WALK_FREE Feldern Boden; ist
    // keiner so frei (Jäger: nur das Cockpit), am freiesten.
    const WALK_FREE = 40;
    let at = null, best = null;
    for (const s of [...spots].sort((a, b) => rank(a) - rank(b)).slice(0, 10)) {
      const p = new THREE.Vector3(...s.p).applyMatrix4(W);
      let here = null;
      for (const k of [0, 0.6, 1.2]) if ((here = walkStand(grid, p.clone().addScaledVector(back, k)))) break;
      if (!here) continue;
      here.n = walkReach(grid, box, here.e, here.floor, WALK_FREE);
      here.s = s;
      if (!best || here.n > best.n) best = here;
      if (here.n >= WALK_FREE) break;
      await pause();
      if (walk !== me) return false;
    }
    at = best;
    // Jäger: Außer dem Cockpit gibt es nirgends Boden zum Gehen. Dann sitzt
    // man auf dem Pilotensitz und schaut sich um, statt irgendwo im Rumpf zu
    // stehen; aufrecht stieße der Kopf an die Haube (walkStand findet dort
    // keinen Platz).
    const seat = spots.find((s) => s.kind === 'seat' && /pilot/i.test(s.name));
    if (seat && (!at || at.n < WALK_SIT_MAX)) {
      const e = new THREE.Vector3(...seat.p).applyMatrix4(W).addScaledVector(new THREE.Vector3(0, 1, 0).transformDirection(W), WALK_SIT);
      at = { e, floor: e.y - WALK_EYE, s: seat, n: 0, sit: true };
      console.info(`[hangar] Einstieg sitzend bei ${seat.name}${best ? ` (nur ${best.n} Felder Boden bei ${best.s.name})` : ''}`);
    } else if (at) console.info(`[hangar] Einstieg bei ${at.s.name} (${at.s.kind}), ${at.n >= WALK_FREE ? `mindestens ${WALK_FREE}` : at.n} Felder Boden frei`);
    if (!at) {
      // ohne passenden Punkt: Mitte des Innenraums, vom Boden aus
      const m = box.getCenter(new THREE.Vector3());
      at = walkStand(grid, m) ?? { e: m, floor: m.y - WALK_EYE };
      console.info('[hangar] Einstieg in der Mitte des Innenraums');
    }
    const fwd = back.clone().negate();
    walk.yaw = Math.atan2(-fwd.x, -fwd.z); walk.pitch = 0;
    walk.p = at.e.clone(); walk.floor = at.floor; walk.sit = !!at.sit;
    walkLamps(inner.lamps, W);
    const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(walk.pitch, walk.yaw, 0, 'YXZ'));
    walk.flyIn = { p0: camera.position.clone(), q0: camera.quaternion.clone(), q1, t0: performance.now(), dur: reduceMotion ? 0 : 1400, fov0: camera.fov };
    walk.state = 'fly';
    walkState(); wake(1600);
    return true;
  }
  // now: ohne Fahrt zurück (Schiffswechsel, Zurücksetzen)
  function leave(now = false) {
    if (!walk) return;
    const w = walk;
    walk = null;
    walkLampsBack(w);
    const inner = w.c.innerP && w.c === current ? w.c.inner : null;
    if (inner) w.c.innerP.then((x) => { if (x && !walk) innerShow(x, false); });
    controls.enabled = true;
    fitFov();
    if (now || w.state !== 'on') {
      controls.target.copy(w.saved.t); camera.position.copy(w.saved.p);
    } else {
      controls.target.copy(w.saved.t);
      camera.lookAt(w.saved.t);
      flyTo(w.saved.t, w.saved.p, 900);
    }
    walkState(); wake(1500);
  }
  // Licht drinnen: Die Spiellampen der Halle ohne Schattenwurf wandern zu
  // den Lampen des Innenraums, die dem Auge am nächsten sind (alle 300 ms
  // neu gewählt), Strahler als Halbkugel nach unten. Eigene Lichter dazu
  // änderten die Zahl der Lichter in jedem Shader, three.js übersetzte beim
  // Ein- und Aussteigen alle Programme neu (Sekunden Stillstand). Die
  // Schattenlampen bleiben über der Plattform, der Rumpf hält ihr Licht ab.
  function walkLamps(list, W) {
    const pool = hallLamps ? hallLamps.children.filter((q) => q.isLight && !shadowLamps.includes(q)) : [];
    walk.pool = pool.map((L) => ({ L, keep: { p: L.position.clone(), c: L.color.clone(), I: L.intensity, d: L.distance, decay: L.decay, ...(L.isSpotLight ? { a: L.angle, pen: L.penumbra, t: L.target.position.clone() } : {}) } }));
    walk.lamps = list.map((l) => ({ p: new THREE.Vector3(...l.p).applyMatrix4(W), c: new THREE.Color().setRGB(...(l.color || [1, 1, 1])), I: Math.min(WALK_LAMP_MAX, l.intensity * WALK_LAMP_K), r: Math.max(1, l.range || 4) }));
    walk.lampAt = -1e9;
    console.info(`[hangar] Licht drinnen: ${walk.pool.length} Hallenlampen für ${walk.lamps.length} Lampen des Innenraums`);
  }
  const wLp = new THREE.Vector3();
  function walkLampStep(now) {
    const w = walk;
    if (!w.pool?.length || now - w.lampAt < 300) return;
    w.lampAt = now;
    const e = camera.position;
    const pick = w.lamps.map((l) => [l, l.p.distanceTo(e) / l.r]).sort((a, b) => a[1] - b[1]).slice(0, w.pool.length);
    w.pool.forEach(({ L }, i) => {
      const l = pick[i]?.[0];
      if (!l) { L.intensity = 0; return; }
      L.parent.worldToLocal(wLp.copy(l.p));
      L.position.copy(wLp);
      L.color.copy(l.c); L.intensity = l.I; L.distance = l.r * 1.5; L.decay = 2;
      if (L.isSpotLight) {
        L.angle = Math.PI / 2; L.penumbra = 1;
        wLp.copy(l.p); wLp.y -= 1;
        L.target.position.copy((L.target.parent ?? L.parent).worldToLocal(wLp));
      }
    });
  }
  function walkLampsBack(w) {
    for (const { L, keep: k } of w.pool ?? []) {
      L.position.copy(k.p); L.color.copy(k.c); L.intensity = k.I; L.distance = k.d; L.decay = k.decay;
      if (L.isSpotLight) { L.angle = k.a; L.penumbra = k.pen; L.target.position.copy(k.t); }
    }
  }
  const wFwd = new THREE.Vector3(), wSide = new THREE.Vector3(), wTry = new THREE.Vector3();
  // ein Schritt um (f, s) Meter vor und zur Seite, mit Wänden und Boden
  function walkMove(f, s) {
    const p = walk.p;
    wFwd.set(-Math.sin(walk.yaw), 0, -Math.cos(walk.yaw)); wSide.set(-wFwd.z, 0, wFwd.x);
    const len = Math.hypot(f, s), n = Math.max(1, Math.ceil(len / (WALK_R * 0.8)));
    const dx = (wFwd.x * f + wSide.x * s) / n, dz = (wFwd.z * f + wSide.z * s) / n;
    for (let i = 0; i < n; i++) {
      const fl = walkTry(walk.grid, walk.box, p, walk.floor, dx, dz, wTry);
      if (fl === null) break;
      p.x = wTry.x; p.z = wTry.z; walk.floor = fl;
    }
  }
  // Ein Teilschritt von p (Auge, Füße auf floor) um (dx, dz) nach out: Kopf,
  // Hüfte und der Raum über einer Stufe schieben sich aus den Wänden, der
  // Boden folgt bis WALK_STEP hinauf. null ohne Boden (Loch, Kante) oder
  // außerhalb des Kastens.
  function walkTry(g, box, p, floor, dx, dz, out) {
    out.copy(p); out.x += dx; out.z += dz;
    for (const h of [WALK_EYE, WALK_EYE - 0.8, WALK_STEP + WALK_R]) {
      const y = out.y; out.y = floor + h; walkPush(g, out, WALK_R); out.y = y;
    }
    const fl = walkFloor(g, out.x, floor + WALK_STEP + 0.05, out.z, WALK_STEP + 2.5);
    return fl === null || !box.containsPoint(out) ? null : fl;
  }
  // Wie viel Boden von e aus zu Fuß erreichbar ist: Felder zu WALK_REACH_CELL
  // m in Breitensuche, je Nachbar in Teilschritten wie walkMove, höchstens max
  const WALK_REACH_CELL = 0.5;
  function walkReach(g, box, e, floor, max) {
    const C = WALK_REACH_CELL, key = (p) => `${Math.round(p.x / C)},${Math.round(p.z / C)}`, seen = new Set([key(e)]), q = [[e.clone(), floor]], t = new THREE.Vector3();
    let n = 0;
    while (q.length && n < max) {
      const [p, f] = q.shift();
      n++;
      for (const [dx, dz] of [[C, 0], [-C, 0], [0, C], [0, -C]]) {
        const cur = p.clone();
        let cf = f;
        for (let i = 0; i < 3 && cf !== null; i++) { cf = walkTry(g, box, cur, cf, dx / 3, dz / 3, t); if (cf !== null) cur.copy(t); }
        // abgeglitten statt angekommen zählt nicht
        if (cf === null || Math.hypot(cur.x - p.x - dx, cur.z - p.z - dz) > C / 2) continue;
        const k = key(cur);
        if (seen.has(k)) continue;
        seen.add(k);
        cur.y = cf + WALK_EYE;
        q.push([cur, cf]);
      }
    }
    return n;
  }
  function walkStep(dt, now) {
    const w = walk;
    // Schiff weg (Wechsel): ohne Fahrt hinaus, der Wechsel führt die Kamera
    if (w.c !== current) { leave(true); return; }
    if (w.state === 'load') return;
    if (w.state === 'fly') {
      const k = w.flyIn.dur ? Math.min(1, (now - w.flyIn.t0) / w.flyIn.dur) : 1, e = inOut3(k);
      camera.position.lerpVectors(w.flyIn.p0, w.p, e);
      camera.quaternion.slerpQuaternions(w.flyIn.q0, w.flyIn.q1, e);
      w.fov = THREE.MathUtils.lerp(w.flyIn.fov0, WALK_FOV, e);
      fitFov();
      if (k >= 1) { w.state = 'on'; walkState(); }
      wake(300);
      walkLampStep(now);
      return;
    }
    const K = w.keys, run = K.has('ShiftLeft') || K.has('ShiftRight') ? WALK_RUN : WALK_SPEED;
    const f = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0);
    const s = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0);
    // sitzend (Jäger): nur umsehen, gehen geht nicht
    if ((f || s) && !w.sit) { const l = Math.hypot(f, s); walkMove((f / l) * run * dt, (s / l) * run * dt); wake(300); }
    if (w.mv.x || w.mv.y) { if (!w.sit) walkMove(w.mv.y, w.mv.x); w.mv.set(0, 0); wake(300); }
    // Augenhöhe gleitet über Stufen
    const want = w.floor + WALK_EYE;
    w.p.y += (want - w.p.y) * (reduceMotion ? 1 : Math.min(1, dt * 12));
    if (Math.abs(want - w.p.y) > 1e-3) wake(300);
    camera.position.copy(w.p);
    camera.quaternion.setFromEuler(new THREE.Euler(w.pitch, w.yaw, 0, 'YXZ'));
    walkLampStep(now);
  }
  // Eingaben drinnen (OrbitControls ruht): links ziehen schaut, rechts
  // ziehen geht, beides greift wie in der Halle (der Raum folgt der Maus:
  // nach rechts ziehen dreht den Blick nach links, zu sich ziehen geht vor);
  // das Mausrad geht vor und zurück, am Telefon geht der zweite Finger
  const cvs = renderer.domElement;
  const WALK_LOOK = 0.0045, WALK_DRAG = 0.012;
  cvs.addEventListener('pointerdown', (e) => {
    if (walk?.state !== 'on') return;
    if (e.pointerType === 'touch') walk.touch = (walk.touch || 0) + 1;
    walk.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, move: e.button === 2 || e.shiftKey || (e.pointerType === 'touch' && walk.touch > 1) };
    try { cvs.setPointerCapture(e.pointerId); } catch { /* schon losgelassen */ }
  });
  cvs.addEventListener('pointermove', (e) => {
    const d = walk?.drag;
    if (walk?.state !== 'on' || !d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    if (d.move) walk.mv.set(walk.mv.x - dx * WALK_DRAG, walk.mv.y + dy * WALK_DRAG);
    else {
      walk.yaw += dx * WALK_LOOK;
      walk.pitch = THREE.MathUtils.clamp(walk.pitch + dy * WALK_LOOK, -1.35, 1.35);
    }
    wake(300);
  });
  const walkUp = (e) => {
    if (!walk) return;
    if (e.pointerType === 'touch') walk.touch = Math.max(0, (walk.touch || 0) - 1);
    if (walk.drag?.id === e.pointerId) walk.drag = null;
  };
  cvs.addEventListener('pointerup', walkUp);
  cvs.addEventListener('pointercancel', walkUp);
  cvs.addEventListener('wheel', (e) => {
    if (walk?.state !== 'on') return;
    e.preventDefault();
    walk.mv.y -= Math.sign(e.deltaY) * 0.4;
    wake(300);
  }, { passive: false });
  cvs.addEventListener('contextmenu', (e) => { if (walk) e.preventDefault(); });
  // Tasten vor der Seite (Pfeiltasten wechseln sonst das Schiff)
  const WALK_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
  const typing = (t) => t?.closest?.('input, textarea, select, [contenteditable="true"]');
  const onWalkKey = (e) => {
    if (!walk || typing(e.target)) return;
    if (e.type === 'keydown' && e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); leave(); return; }
    if (!WALK_KEYS.has(e.code)) return;
    e.preventDefault(); e.stopPropagation();
    if (e.type === 'keydown') walk.keys.add(e.code); else walk.keys.delete(e.code);
    wake(300);
  };
  const onWalkBlur = () => walk?.keys.clear();
  window.addEventListener('keydown', onWalkKey, { capture: true });
  window.addEventListener('keyup', onWalkKey, { capture: true });
  window.addEventListener('blur', onWalkBlur);

  // Spiegelbild für den Boden (hallRefl): die Kamera an der Bodenebene
  // gespiegelt, mit schräger Nahebene in der Ebene (three.js Reflector),
  // dazu Halle und Crew ausgeblendet, alle Lampen an, also dieselben
  // Shaderprogramme wie im Bild. Die Crew sind 256 Teile, ihr Spiegelbild
  // aber nur ein Fleck an den Füßen: Mit ihr kostete das Spiegelbild 425
  // Zeichenaufrufe je Bild (Gladius, +25 %), ohne sie etwa so viele, wie
  // das Schiff Teile hat. Erst mit dem Composer: Ohne ihn zeichnet das Bild
  // direkt auf den Schirm, mit anderen Programmen. Am Telefon nicht, dort
  // zählt jeder Zeichenaufruf, und unter der hohen Stufe auch nicht.
  // Kleinteile (28.11.2026, Paket P2 der zweiten Leistungsrunde): Ein Teil
  // des Schiffs, das im Spiegelbild schmaler als MIRROR_MIN_PX ausfiele
  // (Durchmesser seiner Hüllkugel über den Abstand zur Kamera, in Pixeln des
  // halb so großen Bildes), zeichnet dort nicht. Die Polaris hat 716
  // undurchsichtige Teile, die Hälfte unter 1 m; das Spiegelbild zeichnete
  // sie alle (rund 700 der 1.959 Aufrufe je Bild in XL), auch wo sie nur
  // ein, zwei Pixel decken. Gemessen wird je Bild: Kommt die Kamera näher,
  // kehren die Teile zurück, sobald man sie sehen könnte.
  const MIRROR = !SMALL, MIRROR_SCALE = 0.5, MIRROR_MIN_PX = 6;
  let mirrorRT = null, mirrorShip = null;
  const mirrorSmall = [], mS = new THREE.Vector3();
  // Kleinteile des Schiffs für ein Spiegelbild der Höhe h (Pixel); nur, was
  // gerade sichtbar ist (die durchsichtigen Teile sind schon aus)
  function mirrorSmallParts(h) {
    mirrorSmall.length = 0;
    // Brennweite in Pixeln des Spiegelbilds (samt Zoom und Shift-Optik)
    const lim = MIRROR_MIN_PX / (camera.projectionMatrix.elements[5] * h / 2);
    let n = 0;
    current.group.traverseVisible((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isBatchedMesh) return;
      const g = o.geometry;
      if (!g?.attributes?.position) return;
      n++;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const s = g.boundingSphere;
      // Abstand zum Spiegelbild der Kamera = Abstand zur Kamera
      mS.copy(s.center).applyMatrix4(o.matrixWorld);
      if (2 * s.radius * o.matrixWorld.getMaxScaleOnAxis() < lim * mS.distanceTo(mC)) mirrorSmall.push(o);
    });
    if (mirrorShip !== current) {
      mirrorShip = current;
      console.info(`[hangar] Spiegelbild: ${mirrorSmall.length} von ${n} Teilen des Schiffs als Kleinteile ausgelassen (unter ${MIRROR_MIN_PX} px im Spiegelbild)`);
    }
    return mirrorSmall;
  }
  const mirrorCam = new THREE.PerspectiveCamera();
  const mN = new THREE.Vector3(0, 1, 0), mO = new THREE.Vector3(), mC = new THREE.Vector3(), mT = new THREE.Vector3();
  const mR = new THREE.Matrix4(), mK = new THREE.Matrix4(), mPlane = new THREE.Plane(), mClip = new THREE.Vector4(), mQ = new THREE.Vector4();
  const mSize = new THREE.Vector2(), mClear = new THREE.Color();
  const mBias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  function renderMirror() {
    // Ohne Karte, solange er zeichnet: Teile mit Hallenmaterial, die nicht in
    // realHall.model hängen (Rand, Schacht, Werkhalle), läsen sonst das Ziel,
    // in das sie gerade zeichnen. WebGL verwarf diese Aufrufe (Rückkopplung,
    // je Bild eine Warnung), ihr Spiegelbild fehlte.
    hallRefl.on.value = 0;
    hallRefl.tex.value = null;
    if (!MIRROR || level !== 'hoch' || !composer || !realHall?.model || !realHall.envOn || !current || trip || ort === 'werk') return;
    camera.updateMatrixWorld();
    mC.setFromMatrixPosition(camera.matrixWorld);
    if (mC.y <= 0.01) return;
    renderer.getDrawingBufferSize(mSize);
    const w = Math.max(1, Math.round(mSize.x * MIRROR_SCALE)), h = Math.max(1, Math.round(mSize.y * MIRROR_SCALE));
    if (!mirrorRT) mirrorRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    else if (mirrorRT.width !== w || mirrorRT.height !== h) mirrorRT.setSize(w, h);
    mR.extractRotation(camera.matrixWorld);
    mirrorCam.position.copy(mC).reflect(mN);
    mT.set(0, 0, -1).applyMatrix4(mR).add(mC).reflect(mN);
    mirrorCam.up.set(0, 1, 0).applyMatrix4(mR).reflect(mN);
    mirrorCam.lookAt(mT);
    mirrorCam.updateMatrixWorld();
    mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
    mPlane.setFromNormalAndCoplanarPoint(mN, mO).applyMatrix4(mirrorCam.matrixWorldInverse);
    mClip.set(mPlane.normal.x, mPlane.normal.y, mPlane.normal.z, mPlane.constant);
    const e = mirrorCam.projectionMatrix.elements;
    mQ.set((Math.sign(mClip.x) + e[8]) / e[0], (Math.sign(mClip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    mClip.multiplyScalar(2 / mClip.dot(mQ));
    e[2] = mClip.x; e[6] = mClip.y; e[10] = mClip.z + 1; e[14] = mClip.w;
    mirrorCam.projectionMatrixInverse.copy(mirrorCam.projectionMatrix).invert();
    const k = hallRoot.scale.x;
    hallRefl.mat.value.copy(mBias).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse).multiply(mK.makeScale(k, k, k));
    const model = realHall.model, crew = life.root, crewOn = crew.visible, bg = scene.background, alpha = renderer.getClearAlpha();
    // Ohne die durchsichtigen Teile des Schiffs (Decals, Relief): mit der
    // Gladius 40 der 169 Aufrufe, 41 der 60 Shaderwechsel und 1,3 ms
    // Prozessorzeit je Bild (gemessen vor onePass)
    const clear = current.clear.filter((n) => n.visible);
    renderer.getClearColor(mClear);
    model.visible = false; crew.visible = false; scene.background = null;
    for (const n of clear) n.visible = false;
    const small = mirrorSmallParts(h);
    for (const n of small) n.visible = false;
    // Schattenkarten bleiben die des letzten Bilds (gleich darauf neu)
    renderer.shadowMap.needsUpdate = false;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(mirrorRT);
    renderer.clear();
    stLayer?.mirror(true);
    renderer.render(scene, mirrorCam);
    stLayer?.mirror(false);
    renderer.setRenderTarget(null);
    renderer.setClearColor(mClear, alpha);
    model.visible = true; crew.visible = crewOn; scene.background = bg;
    for (const n of clear) n.visible = true;
    for (const n of small) n.visible = true;
    hallRefl.tex.value = mirrorRT.texture;
    hallRefl.on.value = 1;
  }

  // Stationen als Hologramme in der Halle (ROADMAP Phase 22, H1): Tafeln,
  // Maße am Boden und Nummern an den Ports aus assets/hangar-holo3d.js
  // (opts.holo.module), geladen erst, wenn die Seite eine Station in 3D
  // zeigt. Nur in der echten Halle und nicht am Telefon (dort bleibt die
  // Tafel der Seite). Sie stehen, wenn das Schiff ruht: kein Wechsel, keine
  // Fahrt, der Aufzug oben (in der Werkhalle ihre Hebebühne), nicht drinnen.
  const ST_OK = REAL && !SMALL && !!opts.holo?.module;
  let stWant = null, stLayer = null, stLoad = null, stAct = null, stSafe = null;
  // Ruhe heißt auch: die Lage des Modells hat sich 400 ms nicht geändert.
  // Aufzug und Einfahrt allein reichten nicht, die Gladius stand beim
  // ersten Bau noch 4 m tiefer (Maße und Nummern landeten unter dem Boden).
  const stLast = new Float64Array(4).fill(NaN);
  let stStill = 0;
  function stRest() {
    const c = current;
    if (!c || !revealed || trip || walk || post || leaving) return null;
    const B = realHall?.werk?.buehne;
    if (c.werk && B && (B.dur || Math.abs(B.v) > 1e-4)) return null;
    const now = performance.now();
    if (c.lift ? lift.dur || Math.abs(lift.y) > 1e-4 : !reduceMotion && now - c.born < 1300) return null;
    const e = c.model.matrixWorld.elements, at = [e[0], e[12], e[13], e[14]];
    if (at.some((x, i) => !(Math.abs(x - stLast[i]) < 1e-3))) { stLast.set(at); stStill = now; }
    if (!reduceMotion && now - stStill < 400) { wake(300); return null; }
    return { model: c.model, group: c.group, key: c.born };
  }
  function station(w) {
    if (!ST_OK) return false;
    stWant = w ?? null;
    if (stLayer) stLayer.set(stWant);
    else if (stWant && !stLoad) {
      stLoad = lebt(import(opts.holo.module)).then((m) => {
        stLayer = m.holoLayer({ scene, camera, renderer, reduceMotion, wake, W, H, rest: stRest, act: (a) => stAct?.(a), part: loadPartRaw, name: () => holo.rect() });
        if (stSafe) stLayer.safe(stSafe);
        stLayer.set(stWant);
      }).catch((e) => { stLoad = null; console.warn('[hangar] Stationen nicht geladen', e); });
    }
    wake(400);
    return true;
  }

  // Leitstand (HALL_LEIT): Das Terminal steht immer auf dem Glas des
  // mittleren Monitors, in Ruhe gedimmt; place('leit') fährt die Kamera
  // hinauf vor ihn.
  // post { state }: 'hin' unterwegs dorthin, 'an' sie steht davor, 'weg'
  // unterwegs zurück; solange ruhen OrbitControls, Grenzen und Shift-Optik
  // wie beim Einsteigen (walk). Nicht am Telefon und nur in einer Halle,
  // deren Leitstand vermessen ist.
  const LEIT = REAL && !SMALL ? HALL_LEIT[opts.hall.id] ?? null : null;
  // Achsen des Monitors (leitAchsen) und dieselbe Drehung für Fläche und
  // Kamera: Sie sieht ihm gerade ins Gesicht.
  const LEIT_A = LEIT ? leitAchsen(LEIT.schirm) : null;
  const leitQ = new THREE.Quaternion();
  if (LEIT) leitQ.setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(LEIT.schirm.neig ?? 0), THREE.MathUtils.degToRad(LEIT.schirm.dreh ?? 0), 0, 'YXZ'));
  // Auflösung der Fläche (px je m). Vor dem Monitor steht das Fenster der
  // Seite darüber; scharf sein muss nur, was neben ihm und aus der Ferne zu
  // sehen ist.
  const LEIT_PX = 480;
  // so weit steht die Fläche vor dem Glas des Spiels (m), damit beide nicht flimmern
  const LEIT_VOR = 0.004;
  // ein Punkt des Leitstands dort, wo er mit dem Zuwachs der Halle steht (Hallenmeter)
  const leitAt = (x, y, z, out = new THREE.Vector3()) => growMap(out.set(x, y, z), out);
  // Das Glas des Monitors als Fläche: Rechteck b × h (m) mit runden Ecken wie
  // das Glas im Modell (n Stücke je Ecke; eines ist eine Fase),
  // Texturkoordinaten über das ganze Rechteck.
  function leitGlass(b, h, r, n = 6) {
    const pts = [[0, 0]];
    for (const [cx, cy, a0] of [[b / 2 - r, h / 2 - r, 0], [-b / 2 + r, h / 2 - r, 0.5], [-b / 2 + r, -h / 2 + r, 1], [b / 2 - r, -h / 2 + r, 1.5]])
      for (let i = 0; i <= n; i++) { const a = (a0 + (0.5 * i) / n) * Math.PI; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    const pos = new Float32Array(pts.length * 3), uv = new Float32Array(pts.length * 2), idx = [];
    pts.forEach(([x, y], i) => { pos.set([x, y, 0], i * 3); uv.set([x / b + 0.5, y / h + 0.5], i * 2); });
    for (let i = 1; i < pts.length; i++) idx.push(0, i, i === pts.length - 1 ? 1 : i + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }
  // Was der Monitor zeigt, solange die Seite nicht darüber liegt: dunkles
  // Glas mit feinem Raster, in der Mitte das Fenster der Seite mit dem
  // Sperrbild des Terminals (leitFenster: Marke, Wortmarke, Uhr, die letzte
  // Sitzung). Dasselbe Bild nimmt die Anmeldung der Seite als ihren Grund
  // (assets/hangar-terminal.js), und ihre Marke steht darauf an derselben
  // Stelle (.hgx-term__mark, LEIT_MARKE): Kommt die Kamera an, blendet die
  // Seite ihr Fenster über genau dieses Bild. Neben dem Fenster steht nur,
  // was die Halle selbst weiß: links die Hangargröße mit dem Feld in Metern
  // (hangarTell), rechts das Zeichen der Seite. Auf einem Glas ohne Platz
  // daneben (Fenster so breit wie das Glas) entfällt beides.
  let leitWer = null;
  const leitUhr = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  function leitDraw() {
    const { cv, tex, b, h } = leitScreen, g = cv.getContext('2d'), w = cv.width, H = cv.height, P = LEIT_PX;
    const blau = (a) => `rgba(${LEIT_FARBE.blau}, ${a})`;
    leitScreen.min = Math.floor(Date.now() / 60000);
    g.fillStyle = LEIT_FARBE.glas;
    g.fillRect(0, 0, w, H);
    g.strokeStyle = blau(0.1); g.lineWidth = 1;
    g.beginPath();
    for (let x = w / 2 % 48; x < w; x += 48) { g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, H); }
    for (let y = H / 2 % 48; y < H; y += 48) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(w, Math.round(y) + 0.5); }
    g.stroke();
    const fw = Math.round(b * P), fh = Math.round(h * P), fx = Math.round((w - fw) / 2), fy = Math.round((H - fh) / 2);
    const hex = (cx, cy, r) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a)); } g.closePath(); };
    // gesperrte Schrift um x zentriert, die Sperrung (em) steht zwischen den Zeichen
    const gesperrt = (str, x, y, size, gewicht, familie, color, ls) => {
      g.font = `${gewicht} ${size}px ${familie}`; g.fillStyle = color; g.textBaseline = 'middle'; g.textAlign = 'left';
      const ch = [...str], ws = ch.map((c) => g.measureText(c).width), sum = ws.reduce((a, c) => a + c, 0) + ls * size * (ch.length - 1);
      let at = x - sum / 2;
      ch.forEach((c, i) => { g.fillText(c, at, y); at += ws[i] + ls * size; });
    };
    const G = hangarNow;
    for (const [x0, x1, links] of [[0, fx, true], [fx + fw, w, false]]) {
      const l = x0 + 30, r = x1 - 30, t = 30, u = H - 30, e = 20;
      if (r - l < 140) continue;
      g.strokeStyle = blau(0.34); g.lineWidth = 2;
      g.beginPath();
      for (const [cx, cy, sx, sy] of [[l, t, 1, 1], [r, t, -1, 1], [l, u, 1, -1], [r, u, -1, -1]]) { g.moveTo(cx + sx * e, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + sy * e); }
      g.stroke();
      const cx = (l + r) / 2, cy = (t + u) / 2, R = Math.min(r - l, u - t) / 2 - 22;
      if (links && G) {
        // Hangargröße wie im Titel der Seite: der Buchstabe der Stufe, darunter das Feld in Metern
        const gross = Math.min(R * 1.05, (r - l) / Math.max(1.6, G.size.length * 1.05));
        gesperrt('HANGAR', cx, t + 46, 25, 700, LEIT_UI, blau(0.78), 0.26);
        if (G.size) gesperrt(G.size, cx, cy - 4, gross, 900, LEIT_ORB, LEIT_FARBE.schrift, 0.04);
        g.fillStyle = LEIT_FARBE.marke;
        g.fillRect(cx - 34, cy + (G.size ? gross * 0.5 + 8 : -44), 68, 4);
        gesperrt(`${Math.round(G.w)} × ${Math.round(G.l)} m`, cx, G.size ? cy + gross * 0.5 + 46 : cy + 4, G.size ? 30 : 40, 600, LEIT_UI, blau(0.9), 0.06);
      } else {
        g.strokeStyle = blau(0.16); g.lineWidth = 2;
        for (const k of [1, 0.68]) { hex(cx, cy, R * k); g.stroke(); }
        g.beginPath(); g.moveTo(l + 34, cy); g.lineTo(cx - R - 12, cy); g.moveTo(cx + R + 12, cy); g.lineTo(r - 34, cy); g.stroke();
        g.strokeStyle = 'rgba(245, 166, 35, 0.6)'; hex(cx, cy, R * 0.36); g.stroke();
        g.fillStyle = LEIT_FARBE.marke; g.beginPath(); g.arc(cx, cy, 5, 0, Math.PI * 2); g.fill();
      }
    }
    // Fenster der Seite
    leitFenster(g, fx, fy, fw, fh, { uhr: leitUhr(), wer: leitWer });
    g.strokeStyle = 'rgba(150, 215, 255, 0.4)'; g.lineWidth = 2;
    g.strokeRect(fx - 1, fy - 1, fw + 2, fh + 2);
    tex.needsUpdate = true;
  }
  // Die Schriften der Seite kommen erst, wenn etwas sie braucht: Steht das
  // Bild schon, wird es mit ihnen noch einmal gezeichnet.
  if (LEIT && document.fonts?.load) lebt(Promise.all(LEIT_FONTS.map((f) => document.fonts.load(f)))).then(() => { if (leitScreen) { leitDraw(); wake(300); } }, () => {});
  function leitLay() {
    if (!leitScreen) return;
    const S = LEIT.schirm, k = hallRoot.scale.x, Z = LEIT_A.Z;
    leitAt(S.x + LEIT_VOR * Z[0], S.y + LEIT_VOR * Z[1], S.z + LEIT_VOR * Z[2], leitScreen.mesh.position);
    leitScreen.mesh.quaternion.copy(leitQ);
    leitScreen.mesh.scale.setScalar(1 / k);
  }
  function leitBuild() {
    if (!LEIT || leitScreen) return;
    const S = LEIT.schirm, cv = document.createElement('canvas'), tex = new THREE.CanvasTexture(cv);
    cv.width = Math.round(S.b * LEIT_PX); cv.height = Math.round(S.h * LEIT_PX);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
    // Stehen die Monitore des Pults (Einrichtung der Halle), liegt die Fläche
    // auf dem Glas des mittleren und zeigt wie dieses nur nach Süden: Von der
    // Halle aus bleibt die Rückseite, wie das Spiel sie zeigt. Ohne
    // Einrichtung (Stufe niedrig) ist der Leitstand leer; dann steht die
    // Fläche dort frei und ist auch von der Halle aus zu sehen. Steht der
    // Monitor im Modell der Halle selbst (kein bank), ist er immer da.
    const bank = realHall?.furniture?.find((f) => /monitors/i.test(f.mesh.name));
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: bank || !LEIT.bank ? THREE.FrontSide : THREE.DoubleSide, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    mat.color.setScalar(LEIT_DIM);
    const mesh = new THREE.Mesh(leitGlass(S.b, S.h, S.ecke, S.fase ? 1 : 6), mat);
    mesh.name = 'leit:schirm';
    // In Ruhe das breiteste Fenster, das leitFit kennt (form[0]): so hoch wie
    // das Glas ohne Saum, auf einem schmaleren Glas so breit wie dieses.
    const b = Math.min(S.b - 2 * S.saum, (S.h - 2 * S.saum) / LEIT.form[0]), h = b * LEIT.form[0];
    leitScreen = { mesh, cv, tex, mat, b, h, power: LEIT_DIM, at: 0 };
    leitDraw();
    leitLay();
    hallRoot.add(mesh);
    // Wo die Monitore laut HALL_LEIT stehen, stehen sie auch im Modell? Sonst
    // läge die Fläche nach einem neuen Hallenexport neben dem Glas
    // (verify:hangar-orte [8] misst dasselbe am ausgelieferten Modell).
    // Ruhe gegen Ruhe: die Ecken der Monitore, wie das Modell sie trägt (vor
    // Zuwachs und Maßstab), gegen HALL_LEIT.bank. Die Hülle der Geometrie taugt
    // dafür nicht: mergeFurniture erweitert sie um die Bezugspunkte der Stücke
    // (am Boden des Leitstands, die Mitte läge 0,43 m zu tief), und growBounds
    // rückt sie mit der Halle. Bis 14.11.2026 warnte die Prüfung deshalb bei
    // jedem Laden.
    if (bank && LEIT.bank) {
      const P = bank.base || bank.mesh.geometry.attributes.position.array, o = realHall.model.position, B = LEIT.bank;
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], P[i + a]); hi[a] = Math.max(hi[a], P[i + a]); }
      const c = new THREE.Vector3((lo[0] + hi[0]) / 2 + o.x, (lo[1] + hi[1]) / 2 + o.y, (lo[2] + hi[2]) / 2 + o.z);
      const want = new THREE.Vector3((B.x[0] + B.x[1]) / 2, (B.y[0] + B.y[1]) / 2, (B.z[0] + B.z[1]) / 2);
      if (c.distanceTo(want) > 0.05) console.warn(`[hangar] Leitstand: Monitore des Pults bei ${c.toArray().map((v) => v.toFixed(2))} statt ${want.toArray().map((v) => v.toFixed(2))} (HALL_LEIT)`);
    }
  }
  // Stellung vor dem Terminal fürs jetzige Bild: leitFit, dazu Kamera und
  // Blickpunkt in der Welt. Frei ist die Bühne ohne das, was die Seite an
  // den Rändern verdeckt (setSafe: Kopfzeile, Schiffsauswahl) und ohne den
  // Fuß mit Leiste und Knöpfen.
  function leitPose() {
    const w = W(), h = H(), s = stSafe ?? {}, m = LEIT.rand + 6, S = LEIT.schirm, k = hallRoot.scale.x;
    const frei = { l: (s.l || 0) + m, t: (s.t || 0) + m, r: w - (s.r || 0) - m, b: h - m };
    for (const q of s.rects ?? []) if (q.t > h * 0.55) frei.b = Math.min(frei.b, q.t - m);
    // Mittig im Bild, solange links und rechts nur schmale Ränder stehen
    // (die eingeklappte Schiffsauswahl); neben der offenen Liste füllt er den Rest
    const side = Math.max(frei.l, w - frei.r);
    if (side <= w * 0.14) { frei.l = side; frei.r = w - side; }
    const f = leitFit(w, h, frei, LEIT), c = leitAt(S.x, S.y, S.z).multiplyScalar(k), { X, Y, Z } = LEIT_A;
    // der Punkt auf dem Glas, dem sie gegenübersteht, und sie selbst um d davor, entlang der Achsen des Monitors
    const look = new THREE.Vector3(c.x + f.dx * X[0] + f.dy * Y[0], c.y + f.dx * X[1] + f.dy * Y[1], c.z + f.dx * X[2] + f.dy * Y[2]);
    return { ...f, pos: new THREE.Vector3(look.x + f.d * Z[0], look.y + f.d * Z[1], look.z + f.d * Z[2]), look };
  }
  const leitTell = () => {
    const on = post?.state === 'an', r = on ? post.fit.rect : null;
    const told = `${post?.state ?? ''}|${r ? [r.l, r.t, r.r, r.b].map((v) => v.toFixed(1)) : ''}`;
    if (told === placeTold) return;
    placeTold = told;
    placeFn?.({ ort: post ? 'leit' : ort, state: post?.state ?? 'an', rect: r && { ...r } });
  };
  // Breite und Höhe des Fensters auf dem Glas für die Stellung f (neu
  // gezeichnet nur, wenn sie sich ändern)
  function leitShape(f) {
    if (Math.abs(f.h - leitScreen.h) < 1e-3 && Math.abs(f.b - leitScreen.b) < 1e-3) return;
    leitScreen.b = f.b; leitScreen.h = f.h;
    leitDraw();
  }
  // Die Kamera genau vor den Monitor (Ankunft, neue Fenstergröße, andere Ränder)
  function leitSet() {
    const f = post.fit = leitPose();
    leitShape(f);
    camera.position.copy(f.pos);
    camera.quaternion.copy(leitQ);
    controls.target.copy(f.look);
    fitFov();
    leitTell();
    wake(400);
  }
  // Weg der Kamera von from in den Leitstand nach to (Hallenmeter, wie die
  // Halle gerade steht): vor die Glasfront, über dem Querholm hindurch, über
  // Pult und Pflanzkasten hinweg unter die abgehängte Decke und im Bogen
  // über die Stühle an den Platz vor dem Monitor. Auf der Seite, auf der die
  // Kamera steht. Steht das Schiff im geraden Weg, außen an ihm entlang zum
  // Ende, das dem Leitstand zugewandt ist. Der Leitstand liegt auf der Seite
  // seiner Glasfront (sz): in Revel & York und der Large-Halle hinter dem
  // Heck (+z), in der Small- und der Medium-Halle vor dem Bug (-z); alles
  // längs z zählt hier von der Feldmitte zum Leitstand hin.
  function leitPath(from, to) {
    const G = LEIT.glas, k = hallRoot.scale.x, c = current, sx = from.x < 0 ? -1 : 1, sz = G.z < 0 ? -1 : 1, O = new THREE.Vector3();
    const pts = [from.clone()], glas = leitAt(sx * G.x, G.y, G.z), vor = leitAt(sx * (G.x + 1.4), G.y - 0.2, G.z - sz * 9);
    const box = c && !c.werk && c.group.visible ? shipBox(c.info, c.group.scale.x, k) : null;
    if (box) {
      // der Punkt vor dem Glas liegt hinter dem Ende des Schiffs, nicht über ihm
      vor.z = sz * Math.min(sz * glas.z - 2.5, Math.max(sz * vor.z, box.sz + 0.5));
      if (segHits(from, vor, O, box.sx, box.sy, box.sz)) {
        const X = sx * (box.sx + 2.5), y = Math.min(G.y - 0.4, Math.max(from.y, 6));
        // vor dem anderen Ende oder über dem Rumpf: erst zur Seite hinaus
        if (Math.abs(from.x) < box.sx + 1 && sz * from.z < box.sz) pts.push(new THREE.Vector3(X, THREE.MathUtils.lerp(from.y, y, 0.3), sz * Math.max(sz * from.z, -box.sz - 2.5)));
        if (sz * pts.at(-1).z < box.sz * 0.4 - 4) pts.push(new THREE.Vector3(X, THREE.MathUtils.lerp(from.y, y, 0.7), sz * box.sz * 0.4));
        vor.x = sx * Math.max(G.x + 1.4, Math.min(Math.abs(X) * 0.5, 14));
      }
    }
    // Der letzte Punkt vor dem Ziel liegt hinter ihm auf der Blickachse des
    // Monitors. Zeigt dieser der Halle den Rücken (vom Feld weg), kommt der
    // Bogen zur Seite dazu, in dem die Kamera wendet; sieht er zur Halle,
    // fährt sie gerade auf ihn zu.
    const Z = LEIT_A.Z, seit = 2.3 * Math.max(0, sz * Z[2]);
    pts.push(vor, glas, leitAt(sx * (G.x - 0.4), LEIT.innen, G.z + sz * 4.2), new THREE.Vector3(to.x + sx * seit + 1.1 * Z[0], Math.min(to.y + 0.3, LEIT.innen), to.z + 1.1 * Z[2]), to.clone());
    return pts;
  }
  const fovPlain = () => 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov / 2)) * (1 + lensS)));
  // sitz: Die Kamera sitzt gleich vor dem Schirm, ohne Fahrt. So beginnt ein
  // Aufruf, der im Leitstand anfängt (erster Besuch einer Sitzung oder
  // ?ort=leit in der Adresse, hangar-overview.js): Die Seite ruft im selben
  // Zug, in dem das erste Bild aufblendet, das Feld war also nie zu sehen.
  // Musste der Wunsch erst auf die Halle oder auf das Ende einer Fahrt
  // warten, steht das Feld längst im Bild; dann fährt die Kamera wie nach
  // jedem Klick, statt zu springen.
  async function leitGo(sitz = false) {
    if (!LEIT || walk) return false;
    const wish = placeWish;
    // Der Schirm kommt mit der Halle. An einer langsamen Leitung steht das
    // Schiff vor ihr (showShip wartet höchstens 9 s auf sie): Der Wunsch aus
    // der Adresse (?ort=leit) wartet dann auf die Halle, statt still aufs Feld
    // zurückzufallen (Review PR #355). hallSettled endet auch, wenn die Halle
    // scheitert: ohne sie gibt es keinen Schirm, und es bleibt beim Feld.
    if (!leitScreen) {
      sitz = false;
      await hallSettled;
      if (!leitScreen || wish !== placeWish) return false;
    }
    if (post) {
      // schon dort oder unterwegs dorthin; auf dem Rückweg erst ankommen lassen
      if (post.state !== 'weg') return post.state === 'an' ? true : post.arrived;
      sitz = false;
      await post.gone;
    }
    // eine Fahrt von oder zur Werkhalle fährt erst zu Ende
    while (trip) { sitz = false; await trip.done; }
    // inzwischen wollte die Seite wieder aufs Feld: dort bleibt die Kamera
    if (wish !== placeWish) return false;
    if (post || walk || ort !== 'halle' || !current) return false;
    const k = hallRoot.scale.x, fit = leitPose();
    let arrive;
    const me = post = { state: 'hin', fit, saved: { t: controls.target.clone().divideScalar(k), p: camera.position.clone().divideScalar(k), touched, onPoint, panned }, fovA: camera.fov, fovB: fit.fov, t0: performance.now(), ms: 0, arrived: null, gone: null };
    me.arrived = new Promise((r) => { arrive = r; });
    leitShape(fit);
    leitTell();
    wake(1000);
    if (reduceMotion || sitz) {
      fly = null; onPoint = false; touched = false; panned = false; panLive = 0;
      controls.enabled = false;
    } else {
      const plan = tripPlan(leitPath(me.saved.p, fit.pos.clone().divideScalar(k)));
      me.ms = plan.ms;
      console.info(`[hangar] Fahrt in den Leitstand: ${plan.len.toFixed(0)} m in ${(plan.ms / 1000).toFixed(1)} s`);
      await tripStart(plan, me.saved.t, fit.look.clone().divideScalar(k), [], me.t0);
      if (post !== me) { arrive(false); return false; }
    }
    me.state = 'an';
    leitSet();
    arrive(true);
    return true;
  }
  // now: ohne Fahrt zurück (Schiffswechsel)
  async function leitLeave(now = false) {
    const me = post, wish = placeWish;
    if (!me) return false;
    const k = hallRoot.scale.x;
    const back = () => {
      post = null;
      controls.enabled = true;
      controls.target.copy(me.saved.t).multiplyScalar(k);
      camera.position.copy(me.saved.p).multiplyScalar(k);
      camera.lookAt(controls.target);
      touched = me.saved.touched; onPoint = me.saved.onPoint; panned = me.saved.panned;
      fitFov();
      controls.update();
      camWant = camera.position.distanceTo(controls.target);
      camRef = 0;
      leitTell();
      wake(1500);
    };
    if (now || reduceMotion) {
      // eine laufende Fahrt hinauf oder herab endet hier
      if (me.state !== 'an' && trip) { const P = trip; trip = null; P.end(); }
      back();
      return true;
    }
    if (me.state === 'weg') return me.gone;
    if (me.state === 'hin' && !(await me.arrived)) return false;
    // Auf der Hinfahrt erst „Schiffsfeld“, dann doch wieder „Leitstand“: Der
    // zweite Wunsch wartete nur auf dieselbe Ankunft, und diese Rückfahrt
    // nähme ihn zurück (Review PR #355). Der letzte Wunsch gilt.
    if (wish !== placeWish) return false;
    if (post !== me || me.state !== 'an') return false;
    let gone;
    me.gone = new Promise((r) => { gone = r; });
    me.state = 'weg';
    me.fovA = camera.fov; me.fovB = fovPlain();
    leitTell();
    const here = camera.position.clone().divideScalar(k);
    const plan = tripPlan(leitPath(me.saved.p, here).reverse());
    me.t0 = performance.now(); me.ms = plan.ms;
    await tripStart(plan, controls.target.clone().divideScalar(k), me.saved.t, [], me.t0);
    if (post === me) back();
    gone(true);
    return true;
  }
  // Bildwinkel unterwegs und Helligkeit des Monitors (voll, sobald die Kamera zu ihm fährt)
  function leitStep(now, dt) {
    if (post && post.state !== 'an') fitFov(now);
    if (!leitScreen) return;
    const want = post && post.state !== 'weg' ? 1 : LEIT_DIM, S = leitScreen;
    // die Uhr auf dem Glas geht mit, solange die Bühne ohnehin zeichnet
    if (Math.floor(Date.now() / 60000) !== S.min) leitDraw();
    if (S.power === want) return;
    const step = reduceMotion ? 1 : (dt * 1000) / LEIT_FADE_MS * (1 - LEIT_DIM);
    S.power = want > S.power ? Math.min(want, S.power + step) : Math.max(want, S.power - step);
    S.mat.color.setScalar(S.power);
    wake(200);
  }

  // Name als Hologramm (buildHolo): steht, wenn das Fahrzeug steht, kein
  // Wechsel und keine Fahrt läuft. Unter der Tafel Rumpf, Wartungsplatz
  // und Crew; um sie der Raum: in der Halle Wände und Decke, sobald
  // gemessen auch der Freiraum, den die Kamera hat (hallOk), dazu
  // Einrichtung und Deko als Quader wie für sie, in der Werkhalle Wände und
  // Decke und der Spot über der Bühne.
  const holo = buildHolo(container, reduceMotion);
  let holoShows = 0;
  const holoSpot = new THREE.Box3(), holoRoom = new THREE.Box3();
  const holoIn = (p) => holoRoom.containsPoint(p), holoHall = (p) => holoRoom.containsPoint(p) && hallOk(p);
  // je Crew ein Quader um die Figur, so hoch wie CREW_HEAD mit Luft
  const holoCrew = [], holoV = new THREE.Vector3(), holoS = new THREE.Vector3();
  function crewBoxes() {
    const list = life.root.children;
    while (holoCrew.length < list.length) holoCrew.push(new THREE.Box3());
    holoCrew.length = list.length;
    list.forEach((w, i) => {
      w.getWorldPosition(holoV);
      const s = w.getWorldScale(holoS).y, r = 0.45 * s;
      holoCrew[i].min.set(holoV.x - r, holoV.y, holoV.z - r);
      holoCrew[i].max.set(holoV.x + r, holoV.y + (CREW_HEAD + 0.1) * s, holoV.z + r);
    });
    return holoCrew;
  }
  function holoStep(now) {
    const c = current, k = hallRoot.scale.x, B = realHall?.werk?.buehne;
    let rest = !!c && revealed && !holoShows && !trip && !post && !leaving;
    if (rest && c.werk) rest = !B || (!B.dur && Math.abs(B.v) < 1e-4);
    else if (rest && c.lift) rest = !lift.dur && Math.abs(lift.y) < 1e-4;
    else if (rest) rest = reduceMotion || now - c.born > 1300;
    let low = 0, ceil = HALL_H * S * 0.9, boxes = null, more = null, free = null;
    if (c?.werk) {
      // unter den Leitungen der Decke: WERK_DECKE reicht laut [18] bis
      // raum.h - 0,5 herab (Kamera bis raum.h - 0,8)
      const F = WERK.feld, Rm = WERK.raum, m = 0.2, wx = wkX();
      ceil = (Rm.h - 0.7) * k;
      holoRoom.min.set((Rm.x[0] + 0.5 + wx) * k, 0, (Rm.z[0] + 0.5) * k);
      holoRoom.max.set((Rm.x[1] - 0.5 + wx) * k, ceil, (Rm.z[1] - 0.5) * k);
      holoSpot.min.set((F.x - 0.45 - m + wx) * k, (WERK.spot.y - 0.05 - m) * k, (F.z - 0.45 - m) * k);
      holoSpot.max.set((F.x + 0.45 + m + wx) * k, Rm.h * k, (F.z + 0.45 + m) * k);
      boxes = [holoSpot]; free = holoIn;
    } else if (realHall) {
      // Raum im Modell, das Modell liegt mit dem Aufzug im Ursprung
      const Rm = realHall.grow ? grownRoom() : realHall.room, mp = realHall.model.position, cx = Rm.center[0] + mp.x, cz = Rm.center[2] + mp.z;
      low = Math.max(c?.info.dienstTop ?? 0, life.root.visible ? CREW_HEAD + 0.1 : 0);
      ceil = (Rm.height - 1) * k;
      // die Wände auch, bevor der Freiraum gemessen ist
      holoRoom.min.set((cx - Rm.halfW + 1) * k, 0, (cz - Rm.halfL + 1) * k);
      holoRoom.max.set((cx + Rm.halfW - 1) * k, ceil, (cz + Rm.halfL - 1) * k);
      free = camFree ? holoHall : holoIn;
      if (camFree) boxes = camFree.boxes;
      if (life.root.visible) more = crewBoxes();
    }
    return holo.frame(now, { camera, w: W(), h: H(), rest, group: c?.group ?? null, info: c?.info ?? null, low, ceil, boxes, more, free });
  }

  // Steht auf dem Aufzug und fährt mit ihm, im Schacht abgedunkelt
  function rideLift(c) {
    const g = c.group, k = hallRoot.scale.x;
    g.position.y = g.userData.baseY + lift.y * k;
    g.rotation.y = SHIP_YAW;
    g.visible = !(realHall?.shaft?.gate?.state === 'closed' && !realHall.shaft.gate.run);
    const yc = lift.y + (c.info.height * g.scale.x) / 2 / k;
    dimIn(c.dim, Math.min(1, liftShade(-yc) + PIT_SHIP * pitAt(yc)), shaftCool(yc));
  }
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const now = typeof ts === 'number' ? ts : performance.now();
    vsync(now);
    // ohne Bild auch kein Ton: Die Bewegung läuft nach der Uhr weiter, ohne
    // Bilder blieben aber Halt und Umkehr aus, die Fahrschleife liefe fort.
    // Beim Wiederkommen setzt fx.frame Fahrt und Tor an der Stelle neu an.
    if (!visible) { sound.hush(); return; }
    // vor dem ersten Bild ist die Leinwand unsichtbar: nichts zu zeichnen
    if (REAL && !revealed) return;
    // Fokus zweimal je Sekunde nachfragen: Steht er im Fenster einer
    // eingebetteten Seite (Terminal im Leitstand), meldet dieses Fenster weder
    // den Wechsel zu einem anderen Programm noch die Rückkehr (onBlur unten).
    if (now - focusAt > 500) { focusAt = now; focused = document.hasFocus(); }
    if (!focused && now > hoverUntil && now > settleUntil) { sound.hush(); return; }
    // Bewegung, die jemand auslöst oder verfolgt: volle Rate. Auch solange
    // ein Wechsel läuft (busy) und das Feld unten auf das neue Schiff wartet:
    // Sonst fiel die Bühne dort nach IDLE_MS auf IDLE_SCALE der Schärfe und
    // mit der Auffahrt wieder zurück, Verdeckung und Spiegel in anderer
    // Auflösung (20.10.2026, Krisz: „beleuchtungsprobleme (poppen)“). Ein
    // Laden, das hängt, hält sie nicht länger als 60 s wach.
    // Einsteigen: die Fahrt hinein und gehaltene Tasten wecken am Anfang des
    // Bilds, sonst legte ein Bild über REST_MS (erstes Bild des Innenraums auf
    // langsamer Grafik) die Schleife schlafen und die Fahrt käme nie an
    if ((busy && now - busyAt < 60000) || dragging || fly || trip || (walk && (walk.state === 'fly' || walk.keys.size)) || fovGlide || propGlide || grow.glide || lift.dur || realHall?.shaft?.gate?.run || leaving || fade.to || (current && now - current.born < 1600) || (steam && last < steam.until) || werkBusy(now)) wake(300);
    // Ruhe: nichts zu zeichnen
    const quiet = now - Math.max(seen, activeUntil);
    if (quiet > REST_MS + REST_EASE) return;
    const cap = Math.min(fpsCap || FPS_ACTIVE, now < activeUntil ? FPS_ACTIVE : FPS_IDLE);
    // im Raster des Schirms (paced); die halbe Bildzeit Spielraum fängt das
    // Zittern der Zeitstempel
    const iv = paced(cap);
    if (now < due - vsMs / 2) return;
    due = Math.max(due + iv, now + iv / 2);
    const t = (now - T0) / 1000;
    // dtUhr: die ganze Zeit seit dem letzten Bild (Dämpfung der Kamera unten);
    // dt auf 0,1 s gekürzt für alles, was je Schritt rechnet
    const dtUhr = Math.max(0, t - last), dt = Math.min(0.1, dtUhr); last = t;
    const scale = quiet > IDLE_MS ? IDLE_SCALE : 1;
    if (scale !== pixelScale) { pixelScale = scale; applyPixels(); }
    for (const f of anim) f(t);
    if (hallShown) life.update(dt, t, !!realHall?.lift && (lift.y !== 0 || lift.dur > 0));
    if (dust && !reduceMotion) dust.update(t);
    if (lift.dur) {
      // Aufzug: fährt sanft an und bremst sanft (liftEase); vor t0 steht er
      const k = Math.min(1, Math.max(0, (now - lift.t0) / lift.dur)), dir = lift.to > lift.from ? 'up' : 'down';
      if (k > 0 && !lift.going) { lift.going = true; fx.liftGo(dir, now - lift.t0); }
      const halt = lift.t0 + lift.dur - SND_HIT['platte-halt'] * 1000;
      if (lift.going && !lift.halted && now >= halt) { lift.halted = true; fx.liftHalt(dir, now - halt); }
      lift.y = lift.from + (lift.to - lift.from) * liftEase(k);
      if (k >= 1) {
        const late = now - lift.t0 - lift.dur;
        lift.dur = 0; lift.y = lift.to; lift.going = false;
        fx.liftStop(dir, late);
        settleLift();
      }
    }
    gateFrame(now);
    fx.frame(now, t);
    if (realHall?.werk) werkFrame(now);
    if (realHall?.lift) {
      realHall.lift.position.y = lift.y;
      if (realHall.dienst) realHall.dienst.group.position.y = realHall.floorY + lift.y;
      hallLiftY.value = lift.y;
      const sh = realHall.shaft;
      if (sh) {
        // Schacht nur, solange das Feld unterwegs oder unten ist; die Lampen
        // gehen mit der Fahrt an. Warnlichter: am Schacht (Spielstil 5) weich
        // an und aus im Sekundentakt, an der Plattform (Stil 2) ein Puls alle
        // zwei Sekunden; beides nachempfunden, die Spielkurven fehlen im Export.
        const active = lift.dur > 0 || lift.y < -1e-3;
        // Ist das Tor zu, sieht niemand hinein: Schacht, Feld und das Schiff
        // darunter kosten dann nichts (der Tausch wartet oft aufs Laden)
        const sealed = sh.gate?.state === 'closed' && !sh.gate.run;
        sh.pit.visible = active && !sealed;
        // Das Tor liegt sichtbar in seiner Nische, solange man in den Schacht
        // sieht (19.10.2026, Krisz: „siehstr du wie es einfach aus dem nichts
        // erscheint?“). Bis dahin kam es erst mit dem Schließen ins Bild: Die
        // Stirnplatten, offen in der Nische an den Enden (GATE_STOW), tauchten
        // dort mit einem Bild auf und verschwanden nach dem Öffnen ebenso. In
        // Ruhe deckt das Feld den Schacht, dann bleibt es aus.
        if (sh.gate) sh.gate.group.visible = active || !!sh.gate.run || sh.gate.state === 'closed';
        realHall.lift.visible = !sealed;
        if (realHall.dienst) realHall.dienst.group.visible = !sealed;
        if (!active) pitState.t0 = 0;
        else if (!pitState.t0) pitState.t0 = now;
        // der Schacht einer Halle mit eigenem Aufzug (own) hat ihr Licht, keine Schachtlampen
        const on = active && !sh.own ? Math.min(1, (now - pitState.t0) / PIT_FADE_MS) : 0;
        const bx = 0.5 + 0.5 * Math.cos(t * Math.PI * 2), by = Math.pow(0.5 + 0.5 * Math.cos(t * Math.PI), 4);
        hallPit.k.value.set(on, lift.y, 0);
        hallPit.blink.value.set(bx, by);
        if (sh.fx) sh.fx.visible = active && !sealed;
        if (sh.edge) sh.edge.visible = active && !sealed;
        // Lichtregie nur unterwegs nachführen (in Ruhe rechnet sie nichts)
        if (active || hallShaft.beam.value.x) {
          hallShaft.c.value.w = bx;
          hallShaft.e.value.y = (t * SHAFT_RUN_SPEED) % (sh.around || 1);
          hallShaft.beam.value.x = on; hallShaft.beam.value.y = lift.y;
        }
        if (sh.glow) sh.glow.emissiveIntensity = on * (0.4 + 5.6 * bx);
      }
      // Wer auf dem Schiffsfeld steht, fährt mit; festgelegt in Ruhelage und
      // unten beim Tausch, damit niemand unterwegs an den Rand springt
      const L = realHall.liftL, k = hallRoot.scale.x, hx = (L.to[0] - L.from[0] + grow.d.x) * k / 2, hz = (L.to[1] - L.from[1] + grow.d.z) * k / 2;
      const pick = lift.y === 0 || lift.regroup;
      lift.regroup = false;
      for (const w of life.root.children) {
        const u = w.userData;
        if (pick) u.ride = Math.abs(w.position.x) < hx && Math.abs(w.position.z) < hz;
        if (!u.ride) {
          // stand vorher auf dem Feld und jetzt daneben: zurück auf den Boden
          if (u.dim && (u.dim.f !== 1 || u.dim.cool)) { dimIn(u.dim, 1); w.position.y = 0; }
          continue;
        }
        w.position.y = lift.y * k;
        if (u.mats) dimIn(u.dim ??= dimOf(u.mats), Math.min(1, liftShade(-lift.y - 0.9 / k) + PIT_SHIP * pitAt(lift.y + 0.9 / k)), shaftCool(lift.y + 0.9 / k));
      }
    }
    // das beim Hineinfahren in die Werkhalle abgefahrene Schiff fährt zu Ende hinab
    if (werkParked) rideLift(werkParked);
    if (current) {
      const g = current.group;
      if (current.werk) {
        // steht auf der Bühne der Werkhalle (werkFrame)
      } else if (current.lift) {
        rideLift(current);
      } else {
        // Einfahrt: senkt sich aus der Höhe auf die Plattform und dreht ein,
        // setzt weich auf (ease-out quint), solange das alte noch abhebt
        const k = reduceMotion ? 1 : Math.min(1, Math.max(0, now - current.born - 120) / 1100);
        const e = 1 - Math.pow(1 - k, 5);
        g.position.y = g.userData.baseY + shipBob() * Math.sin(t * 1.1) + (1 - e) * span * 0.18;
        g.rotation.y = SHIP_YAW + (1 - e) * -0.45;
        g.visible = reduceMotion || now - current.born > 60;
      }
      if (fade.to) {
        const f = Math.min(1, (now - fade.t0) / 450);
        const u = current.mat.userData.u;
        u.uPrim.value.copy(fade.from[0]).lerp(fade.to.cols[0], f);
        u.uSec.value.copy(fade.from[1]).lerp(fade.to.cols[1], f);
        u.uAcc.value.copy(fade.from[2]).lerp(fade.to.cols[2], f);
        if (f >= 1) fade.to = null;
      }
    }
    if (leaving) {
      // Ausfahrt: hebt ab (ease-in) und dreht weg, ohne zu schrumpfen
      const k = reduceMotion ? 1 : Math.min(1, (now - leaving.t0) / 520);
      const e = k * k * k;
      leaving.group.position.y = leaving.y0 + e * (leaving.c.info.height + span * 0.9);
      leaving.group.rotation.y = leaving.r0 + e * 0.35;
      if (k >= 1) { scene.remove(leaving.group); release(leaving.c); leaving = null; }
    }
    if (freeDirty && !trip && !walk && !post) measureFree();
    // Geschoben gilt die Hülle von der Schiffsmitte aus (keepOut); die vom
    // Ziel aus wird erst nach dem Zurücksetzen wieder gebraucht
    if (walk || post) { /* das Schiff steht, gemessen wird danach */ } else if (!trip && !panned && shipStale()) measureShip();
    else if (!trip && homeStale()) measureShip(homeTgt);
    // camWant: der Abstand, den der Nutzer will. OrbitControls dreht und
    // zoomt schon im Zeiger- oder Mausradereignis, also zwischen zwei
    // Bildern: Drehen lässt ihn, Hineinzoomen setzt ihn auf den neuen
    // Abstand, Herauszoomen mindestens darauf. Die Kamera gleitet zu ihm
    // zurück, sobald der Weg frei ist; die Grenze greift danach erneut.
    const flying = !!fly;
    if (trip) tripStep(now);
    else if (!flying && !walk && !post) {
      const r = camera.position.distanceTo(controls.target);
      if (!camRef) camWant = r;
      else if (!camera.position.equals(camLast)) {
        const q = r / camRef;
        if (q < 0.9999) camWant = r; else if (q > 1.0001) camWant = Math.max(camWant, r);
      }
      if (Math.abs(camWant - r) > 1e-3) camera.position.sub(controls.target).setLength(r + (camWant - r) * (reduceMotion ? 1 : Math.min(1, dt * 5))).add(controls.target);
    }
    if (fly) flyStep(now);
    if (camHold && !fly) { controls.minDistance = camHold.min; controls.maxDistance = camHold.max; camHold = null; }
    if (fovGlide) fitFov(now);
    leitStep(now, dt);
    if (propGlide) propStep(now);
    if (grow.glide) growStep(now);
    if (now - texAt > 2000) { texAt = now; texBudget(); }
    // die Fahrt zur Werkhalle führt die Kamera allein (tripStep), drinnen
    // walkStep; im Leitstand steht sie (leitSet)
    if (walk) walkStep(dt, now);
    else if (!trip && !post) {
      // Dämpfung nach der Uhr statt je Bild: OrbitControls nimmt sie je
      // Aufruf. Im Leerlauf (24 Bilder) oder auf langsamer Grafik lief die
      // Kamera sonst entsprechend länger nach (bei 2 Bildern je Sekunde
      // über eine Minute), und die Tafeln warteten so lange auf ihren Platz.
      // Bei 60 Bildern bleibt es DAMPING; der Weg der Drehung ist derselbe.
      // Mit der ungekürzten Zeit (dtUhr): Mit dt (höchstens 0,1 s) liefe sie
      // unter 10 Bildern je Sekunde wieder langsamer aus als die Uhr.
      controls.dampingFactor = 1 - Math.pow(1 - DAMPING, dtUhr * 60);
      controls.update(dt);
      // eine Kamerafahrt legt den Abstand fest, mit dem sie ankommt
      camWant = THREE.MathUtils.clamp(flying ? camera.position.distanceTo(controls.target) : camWant, controls.minDistance, controls.maxDistance);
      keepRoom();
      keepFree();
      if (ort === 'werk') keepWerk();
      if (panned) keepOut();
      // Shift-Optik folgt Höhe, Schiff und Titel weich; im ersten Bild sitzt sie
      const lw = lensWant();
      if (Math.abs(lw - lensS) > 1e-4) {
        lensS = reduceMotion || !lensLive ? lw : lensS + (lw - lensS) * Math.min(1, dt * 6);
        fitFov();
      }
      lensLive = true;
    }
    camLast.copy(camera.position);
    camRef = camera.position.distanceTo(controls.target);
    adapt(now, cap);
    // Stationen vor dem Spiegelbild stellen: es zeigt sie schon an ihrem Platz
    if (stLayer?.tick(now)) {
      wake(300);
      if (now - settleFrom < SETTLE_MAX) settleUntil = Math.max(settleUntil, now + 300);
    }
    // drinnen sieht niemand den Hallenboden glänzen
    if (!walk) renderMirror();
    renderer.shadowMap.needsUpdate = shadowsDue();
    if (holoStep(now)) wake(300);
    if (composer) composer.render(); else renderer.render(scene, camera);
    if (frameFn) frameFn();
  }

  scaleWorld({ len: 14, halfW: 6, height: 4 });
  if (REAL) {
    lampsReady = loadHallLights(opts.hall);
    probeReady = loadHallProbe(opts.hall);
    // Nachbearbeitung nur in der hohen Stufe
    composerReady = Q0 === 'hoch' ? lampsReady.then(() => enableAO()) : lampsReady.then(() => {});
    // Am Telefon und in der niedrigen Stufe die leichtere Halle, wenn die
    // Seite eine mitgibt (gleicher Modellraum, also dieselben Lampen und
    // Sonden), und keine Möbel; Glas, Rohre und Füllung kommen dort aus der
    // Telefon-Datei (60 KB statt 4 MB).
    loadRealHall(SMALL || Q0 === 'niedrig' ? { ...opts.hall, ...(opts.hall.lite?.url ? opts.hall.lite : {}), furniture: /* hall-patch */ opts.hall.patch ?? null } : opts.hall);
  }
  // Crew aus dem Spiel; in der echten Halle zeigt sich ohne sie niemand
  // (die gebauten Figuren wären Selbstgebautes)
  if (opts.crew?.module && REAL) {
    // mit Skelett und Spielanimationen: Modul und Figur zugleich laden,
    // Programme übersetzen, bevor die Figuren an root hängen
    Promise.all([lebt(import(opts.crew.module)), fetchGltf(opts.crew.url, 'crew', opts.crew.bytes ?? 2e6)]).then(async ([mod, g]) => {
      const r = await mod.crewRig(g, { reduceMotion });
      await prepare({ traverse: (f) => r.roots.forEach((o) => o.traverse(f)), traverseVisible: (f) => r.roots.forEach((o) => o.traverseVisible(f)) });
      life.useRig(r);
      life.root.visible = revealed;
      console.info(`[hangar] Crew: ${r.roots.length} Figuren mit Skelett, ${r.info().clips} Spielanimationen, ${r.info().variants} Farbstellungen`);
    }).catch((e) => console.warn('[hangar] Crew mit Skelett nicht geladen', e)).finally(() => prog.delete('crew'));
  } else if (opts.crew?.url) {
    fetchGltf(opts.crew.url, 'crew', 2e5).then(async (g) => {
      g.scene.traverse((n) => { if (n.isMesh) for (const m of [].concat(n.material)) unifyMaps(m); });
      await life.setCrew(g.scene);
      // nur die neuen Figuren, nicht die gebauten Arbeiter, die gleich weichen
      const parts = life.crewMeshes();
      await prepare({ traverse: (f) => parts.forEach((o) => o.traverse(f)), traverseVisible: (f) => parts.forEach((o) => o.traverseVisible(f)) });
      life.showCrew();
      if (REAL) life.root.visible = revealed;
    }).catch(() => { /* gebaute Arbeiter bleiben */ }).finally(() => prog.delete('crew'));
  }
  frame();

  const ro = new ResizeObserver(() => {
    wake(500);
    renderer.setSize(W(), H());
    composer?.setSize(W(), H());
    fitFov();
    if (post?.state === 'an') leitSet();
    else if (!touched && !trip && !walk && !post) camera.position.sub(controls.target).setLength(homeDist()).add(controls.target);
  });
  ro.observe(container);
  const io = new IntersectionObserver((es) => { visible = es[0]?.isIntersecting ?? true; });
  io.observe(container);
  const onVis = () => { visible = !document.hidden; sound.pause(document.hidden); };
  document.addEventListener('visibilitychange', onVis);
  const onFocus = () => { focused = document.hasFocus(); if (focused) wake(500); };
  // Ein Klick in die eingebettete Seite (Terminal im Leitstand) meldet blur,
  // obwohl das Fenster vorn bleibt: document.hasFocus() gilt dann weiter.
  // Deshalb fragt onBlur gleich nach, statt die Bühne anzuhalten.
  const onBlur = () => { focused = false; hoverUntil = 0; setTimeout(onFocus, 0); };
  const onHover = (e) => {
    const now = performance.now();
    if (!focused) hoverUntil = now + BG_HOVER;
    const r = container.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom) seen = now;
  };
  window.addEventListener('focus', onFocus);
  window.addEventListener('blur', onBlur);
  document.addEventListener('pointermove', onHover, { passive: true });

  return {
    show,
    setLivery,
    paint,
    fit,
    resetView,
    project,
    focus,
    // Einsteigen (Innenraum zum Begehen, opts.interior): enter() ->
    // Promise<bool>, leave(); onWalk(fn): fn({ can, on, busy, sit }) bei jedem
    // Wechsel, can: das gezeigte Schiff hat einen Innenraum, sit: drinnen
    // sitzend (Jäger), gehen geht nicht
    enter,
    leave() { leave(); },
    onWalk(fn) { walkFn = fn; walkState(); },
    // Die obersten px der Bühne verdeckt die Oberfläche (Titelblock am
    // Telefon): das Schiff rückt in den freien Teil darunter; 0 = mittig.
    setCover(px) { coverTop = Math.max(0, Number(px) || 0); wake(300); },
    // Name als Hologramm über dem Fahrzeug: label(id, { logo, maker,
    // name, role }) für das Fahrzeug id, logo { url, ar, full } oder null
    // (show(url, { id, label }) setzt ihn
    // gleich mit); onHolo(fn): fn(true), sobald es steht, fn(false), wenn es
    // am stehenden Fahrzeug keinen Platz findet (dann zeigt die Seite den Namen);
    // setSafe({ l, t, r }): px am Rand der Bühne, die die Oberfläche verdeckt
    label(id, t) { holo.text(id, t); wake(300); },
    onHolo(fn) { holo.onShow = fn; },
    setSafe(s) { holo.safe(s); stSafe = s; stLayer?.safe(s); if (post?.state === 'an') leitSet(); wake(300); },
    // bildTeile(): was die Bühne gerade über ihr Bild legt, in px der Bühne
    // ({ l, t, r, b }): der Name als Hologramm und die Tafeln der Station.
    // Die Hinweise der Ersten Schritte suchen sich daneben Platz (tipps).
    bildTeile() { const n = holo.rect(); return [...(n ? [{ ...n }] : []), ...(stLayer?.rects?.() ?? [])]; },
    // Stationen in 3D: station({ name, data }) zeigt sie (data von der Seite,
    // assets/hangar-overview.js holoData), station(null) blendet sie aus;
    // false heißt, diese Bühne kann es nicht (Telefon, ohne echte Halle),
    // die Seite zeigt dann ihre Tafel. canStation() fragt das vorab.
    // onStation(fn): fn({ act, row?, href? }) bei einem Knopf auf einer
    // Tafel, einer Zeile der Systeme oder einer Nummer am Schiff.
    station,
    canStation: () => ST_OK,
    onStation(fn) { stAct = fn; },
    // Orte der Halle: place('leit') fährt die Kamera in den Leitstand vor
    // das Terminal, place('halle') zurück; beide lösen auf, wenn sie steht
    // (false: nicht möglich, etwa in der Werkhalle oder drinnen). Ein
    // Schiffswechsel holt sie ohne Fahrt zurück. place('leit', true): ohne
    // Fahrt, die Kamera sitzt gleich dort (nur für einen Aufruf, der im
    // Leitstand beginnt, siehe leitGo). canPlace('leit'): diese Bühne hat
    // einen Leitstand (echte Halle, nicht am Telefon).
    // onPlace(fn): fn({ ort, state, rect }) bei jedem Wechsel, ort 'halle',
    // 'werk' oder 'leit', state 'hin' | 'an' | 'weg'; rect { l, t, r, b } ist
    // das Fenster des Terminals auf dem Monitor im Bild (px der Bühne), solange
    // die Kamera davor steht: dorthin legt die Seite ihr Fenster.
    place: (name, sitz = false) => { placeWish++; return name === 'leit' ? leitGo(sitz === true) : leitLeave(); },
    canPlace: (name) => (name === 'leit' ? !!LEIT : name === 'halle'),
    onPlace(fn) { placeFn = fn; placeTold = ''; leitTell(); },
    // setTerminal(wer): wer zuletzt am Terminal angemeldet war ({ name,
    // zeichen, farbe }, null: niemand oder ein Gast). Der Monitor nennt die
    // Sitzung in seinem Sperrbild, sobald die Seite nicht mehr darüber liegt.
    setTerminal(wer) { leitWer = leitWerVon(wer); if (leitScreen) { leitDraw(); wake(300); } },
    // Hangargröße: onHangar(fn) ruft fn({ id, size, w, l, h }) für jedes
    // Schiff, das auf das Feld kommt, und gleich, wenn sie schon feststeht:
    // id des Schiffs, size 'S', 'M', 'L', 'XL' oder '' für eine Halle nach
    // Maß (kein Hangar fasst das Schiff), w x l das Feld und h die freie
    // Höhe in m. Ohne echte Halle und in der Werkhalle kommt nichts.
    onHangar(fn) { hangarFn = fn; if (hangarNow) fn({ ...hangarNow }); },
    // Leistungsstufe: { level, start, why, pixelRatio, levels }; onQuality
    // meldet jede Änderung (Nachregeln)
    quality,
    // Woher die Bilder kamen: 'komprimiert', 'gemischt' oder 'webp'
    bilder,
    onQuality(fn) { qualityFn = fn; },
    onFrame(fn) { frameFn = fn; },
    onProgress(fn) { progressFn = fn; },
    // Standbild: das Bild, das gerade steht, als eigene Leinwand in der Größe
    // der Bühne; null, solange nichts zu sehen ist. Die Seite legt es beim
    // Hallenwechsel über die Lücke, bis die nächste Bühne ihr Schiff zeigt.
    // Gezeichnet und festgehalten wird im selben Zug: Danach gehört der
    // Puffer dem Browser. Festgehalten, nicht ausgelesen: createImageBitmap
    // behält das Bild im Grafikspeicher, und eine Leinwand mit
    // bitmaprenderer zeigt es von dort. drawImage in eine 2D-Leinwand holte
    // es heraus und wartete dabei auf alles, was die Grafikkarte noch zu
    // zeichnen hat: ohne Grafikkarte (Software-GL, die Prüfläufe) stand die
    // Seite dafür minutenlang.
    async still() {
      if (tot || !revealed || renderer.getContext().isContextLost() || typeof createImageBitmap !== 'function') return null;
      if (composer) composer.render(); else renderer.render(scene, camera);
      let bild = null;
      try { bild = await createImageBitmap(renderer.domElement); } catch { return null; }
      // inzwischen abgebaut (die Seite wartet nur kurz darauf): Das Bild braucht niemand mehr
      if (tot) { bild.close(); return null; }
      const c = document.createElement('canvas'), k = c.getContext('bitmaprenderer');
      if (!k) { bild.close(); return null; }
      c.width = bild.width; c.height = bild.height;
      k.transferFromImageBitmap(bild);
      return c;
    },
    // fn(true): Zeichenkontext verloren, fn(false): wieder da. Was geschah,
    // bevor jemand zuhörte (lostOffen), erfährt der Horcher gleich nach dem
    // Setzen, als Mikroaufgabe: nicht mitten in dem Aufruf, der ihn setzt.
    onLost(fn) {
      lostFn = fn;
      if (!fn || !lostOffen) return;
      const was = lostOffen;
      lostOffen = null;
      queueMicrotask(() => { for (const lost of was) if (lostFn === fn) fn(lost); });
    },
    // Geräusche an/aus (Schalter auf der Bühne); sound(): { on, can }. Ohne
    // Bewegung (reduceMotion) fährt nichts, dann gibt es auch nichts zu hören.
    setSound(on) { sound.set(on); },
    sound: () => ({ on: sound.on, can: !reduceMotion && !!(window.AudioContext || window.webkitAudioContext) }),
    dispose() {
      if (tot) return;
      tot = true;
      abbau.abort();
      // der Seite meldet diese Bühne nichts mehr, auch nicht den Kontext, den sie unten selbst aufgibt
      lostFn = frameFn = progressFn = qualityFn = walkFn = placeFn = hangarFn = stAct = holo.onShow = null;
      // auch nicht mehr auf der Konsole: Die Zeilen zu freigegebenen Bildern,
      // Puffern und Zwillingen kommen zwei Sekunden verzögert, nach einem
      // Hallenwechsel zählte check:hangar-shader sie sonst zur neuen Bühne
      clearTimeout(ktxStat.timer); clearTimeout(texStat.timer); clearTimeout(geoStat.timer);
      cancelAnimationFrame(raf);
      document.removeEventListener('pointerdown', unlockSound, { capture: true });
      document.removeEventListener('keydown', unlockSound, { capture: true });
      sound.dispose();
      steam?.dispose();
      holo.dispose();
      stLayer?.dispose(); stLayer = null; stWant = null;
      ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onWalkKey, { capture: true });
      window.removeEventListener('keyup', onWalkKey, { capture: true });
      window.removeEventListener('blur', onWalkBlur);
      document.removeEventListener('pointermove', onHover);
      controls.dispose();
      disposeObject(scene);
      envRT.dispose();
      hallEnv?.dispose();
      mirrorRT?.dispose();
      for (const rt of [...statRT, statEmpty]) { rt.depthTexture.dispose(); rt.dispose(); }
      statMat.dispose();
      hallVol.a.value?.dispose(); hallVol.b.value?.dispose();
      for (const ps of composer?.passes ?? []) ps.dispose?.();
      composer?.dispose();
      for (const k of Object.values(cubeKit)) { k.rt.dispose(); k.mat.dispose(); }
      // Loader der Zwillinge samt Workern; still, ein Abbau ist kein Ausfall
      ktxTot('der Hangar ist abgebaut', false);
      draco.dispose();
      // der gemeinsame Generator der Umgebungskugeln (pmremFor): sein
      // Zwischenbild, seine Geometrien und sein Shader gehören keinem der
      // Ziele oben
      pmremOf.get(renderer)?.dispose(); pmremOf.delete(renderer);
      // Den Zeichenkontext gleich aufgeben: Der Grafikspeicher ist sofort frei
      // (auch was oben keiner abgebaut hat), bevor die nächste Bühne ihre
      // Halle lädt, und was hier noch nachläuft, zeichnet ins Leere. Eine
      // Übersetzung, die gerade läuft, fragt ihre Programme nicht weiter ab
      // (fertigUebersetzt hört mit tot auf): Der Renderer gibt seine Tabellen
      // deshalb immer her.
      renderer.forceContextLoss();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
