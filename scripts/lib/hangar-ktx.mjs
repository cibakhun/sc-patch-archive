// Komprimierte Zwillinge der Hangar-Bilder (KTX2/Basis, 13.11.2026).
//
// Krisz 13.11.2026: „es braucht viel zu viele Ressourcen um das Hangar laufen
// zu lassen und zu laden". Der größte Posten war der Grafikspeicher: jede
// Karte lag als RGBA8 bei der Grafikkarte, 4 Byte je Bildpunkt plus ein
// Drittel für die Mip-Stufen (Gladius, hohe Stufe: 1.507 MB Texturen). Die
// Probe am selben Tag (Halle + Gladius, vier Fassungen, Aufnahmen auf seiner
// RTX 3070 Ti) ergab mit komprimierten Texturen 516 MB, im Task-Manager
// 2,0 GB statt 1,0 GB Grafikspeicher, und er hat sich für Fassung D
// entschieden: Normal-Karten als UASTC (ETC1S machte auf dunklen, glatten
// Rumpfflächen blockige Flecken), alles andere als ETC1S mit Güte 128.
//
// Bauweise: Jedes Bild, das ein GLB unter public/hangar/ über eine Textur
// benutzt, bekommt einen Zwilling public/hangar/ktx/<kennung>.ktx2. Die
// Kennung ist der Inhalt des WebP (erste 16 Hex-Zeichen von SHA-256): bei
// Bildern der Ablage (/hangar/tex/, scripts/lib/glb-texpool.mjs) also der
// Dateiname, bei eingebetteten Bildern derselbe Hash über die Bytes im GLB.
// Kein GLB wird angefasst und es gibt kein Verzeichnis: der Viewer rechnet
// die Kennung selbst aus. Die WebP bleiben, wie sie sind: Sie sind die Quelle
// der Zwillinge und der Weg, wenn einer fehlt oder der Umwandler nicht
// startet. Telefone laden seit dem 15.11.2026 kleine Fassungen der Zwillinge
// (ktxKlein unten), unter einem Deckel des Wächters weiter die WebP.
//
// Was der Viewer außer den Bildpunkten braucht, steht in den Schlüssel-Wert-
// Daten der KTX2-Datei (KV):
//   HGart     n = Normal-Karte (UASTC), c = Farbe (ETC1S, sRGB-Mips; seit
//             Rezept d2 die schwachen als UASTC, siehe HGpsnr),
//             d = Daten (ETC1S, lineare Mips)
//   HGbau     Rezept, das die Datei gebaut hat (eines aus BAUTEN). Der Viewer
//             hängt das jüngste (BAU) als ?v= an die URL, weil /hangar/ ein
//             Jahr unveränderlich gecacht wird (nginx): kommt ein Rezept
//             dazu, ändert sich jede URL, und keine Datei, die es neu
//             gebaut hat, kommt alt aus dem Cache. Dateien, die ein neues
//             Rezept gleich ließe, behalten ihr altes HGbau und ihre Bytes.
//   HGpsnr    nur Farbkarten als UASTC: PSNR ihrer ETC1S-Fassung am
//             BC7-Umwandler (dB), der Anlass, sie als UASTC zu bauen.
//   HGwebp    Bytes des WebP. Der Ladebalken rechnet weiter in diesen Bytes
//             (src/data/hangar-assets.json kennt nur sie).
//   HGmittel  nur Grundfarben-Karten: Mittel je Kanal, linear, „r,g,b". Das
//             maß der Viewer bisher am ausgepackten Bild (imageMean, für
//             albedoFloor); ein komprimiertes Bild lässt sich nicht billig
//             zurücklesen. build-hangar-ktx misst es mit demselben Rechenweg
//             im Browser.
//
// Dieses Modul hat kein Netz, kein git und keinen Browser: Bestand und
// KV-Lesen laufen auch in Schiene A (verify:hangar-ktx gegen dist/).

import { createHash } from 'node:crypto';
import { closeSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';

// Rezepte, ältestes zuerst; BAU ist das jüngste und steht an der URL.
//   d1  13.11.2026 Fassung D: Normal-Karten UASTC, alles andere ETC1S q128.
//   d2  28.11.2026 (Paket Q2 der zweiten Hangar-Leistungsrunde): eine
//       Farbkarte, deren ETC1S am BC7-Umwandler (so wandelt der PC um) unter
//       FARBE_UASTC_DB bleibt, kommt als UASTC. Das sind die mit feiner
//       Schrift und harten Kanten (Decals, Beschriftung): in der Stichprobe
//       vom 28.11. 6 von 120 Farbkarten ab 512 px, im Median 29,3 dB als
//       ETC1S und 40,6 dB als UASTC, gut viermal so schwer. Alle übrigen
//       Zwillinge baut d2 wie d1; sie behalten HGbau d1.
//   d3 (29.11.2026, Paket P4): Normal-Karten mit UASTC-RDO (Lambda 1) und
//       Zstandard 19 statt UASTC mit Zstandard 6. Probe an 60 Normal-Karten
//       (28.11.2026): 79 % der Bytes, PSNR am BC7-Umwandler im Median 44,1
//       statt 44,4 dB, die schwächste unverändert 31,6 dB. Gebaut wird nur
//       die Normal-Karte neu; Farbe und Daten behalten ihr HGbau.
export const BAUTEN = ['d1', 'd2', 'd3'];
export const BAU = BAUTEN.at(-1);
// Schwelle 28 dB (28.11.2026): Mit 31 dB kamen 638 Farbkarten als UASTC, und
// je Erstbesuch wuchs der Download um 5,4 bis 8,5 MB (Messung am PC; Halle,
// Crew und Requisiten tragen solche Karten mit), der Plan hatte 1 bis 3 MB
// genannt. Unter 28 dB sind es die 305 mit der gröbsten Schrift.
export const FARBE_UASTC_DB = 28;
// HGpsnr lesen: nur ein Wert der Form 27.43 ist ein Messwert. Fehlt der
// Schlüssel, null; alles andere NaN. Number('') und Number(' ') wären 0,
// Number('0x1A') 26, und jedes ginge als Messwert unter der Schwelle durch
// (CodeRabbit auf PR #500, 29.11.2026).
export const psnrWert = (v) => (v === undefined || v === null ? null : /^\d+(\.\d+)?$/.test(v) ? Number(v) : NaN);
// Anlass einer Farbkarte als UASTC: ein Messwert unter FARBE_UASTC_DB
export const uastcBegruendet = (kv) => { const p = psnrWert(kv?.HGpsnr); return Number.isFinite(p) && p < FARBE_UASTC_DB; };
export const KTX_ORDNER = 'ktx';
export const KTX_NAME = /^[0-9a-f]{16}\.ktx2$/;
const POOL_URI = /^\.\.\/tex\/([0-9a-f]{16})\.webp$/;

const walk = (dir, out = []) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith('.glb')) out.push(p);
  }
  return out;
};

// Nur Kopf und JSON-Teil eines GLB lesen (die Schiffe sind zusammen 1,4 GB,
// ihr JSON wenige MB); bin(off, len) holt Bytes aus dem Binärteil nach.
function openGlb(file) {
  const fd = openSync(file, 'r');
  const head = Buffer.alloc(20);
  readSync(fd, head, 0, 20, 0);
  if (head.readUInt32LE(0) !== 0x46546c67 || head.readUInt32LE(16) !== 0x4e4f534a) { closeSync(fd); throw new Error(`${file}: kein GLB mit JSON-Teil vorn`); }
  const jl = head.readUInt32LE(12), jb = Buffer.alloc(jl);
  readSync(fd, jb, 0, jl, 20);
  const bin0 = 20 + jl + 8;
  return {
    json: JSON.parse(jb.toString('utf8')),
    bin: (off, len) => { const b = Buffer.alloc(len); readSync(fd, b, 0, len, bin0 + off); return b; },
    close: () => closeSync(fd),
  };
}

// Die ersten n Byte einer Datei (kürzer, wenn sie kleiner ist)
export function dateiAnfang(file, n) {
  const fd = openSync(file, 'r');
  try { const b = Buffer.alloc(n); return b.subarray(0, readSync(fd, b, 0, n, 0)); } finally { closeSync(fd); }
}

// Wofür ein Bild gebraucht wird: je Material die Plätze, die eine Textur
// tragen. Normal-Karten und Farben (sRGB) sind benannt, alles andere ist
// Daten. Erweiterungen: jeder Wert mit { index } ist eine Textur.
const SRGB_PLATZ = /^(baseColorTexture|emissiveTexture|diffuseTexture|specularColorTexture|sheenColorTexture|specularGlossinessTexture)$/;
const NORMAL_PLATZ = /^(normalTexture|clearcoatNormalTexture)$/;
function nutzung(json) {
  const use = new Map();   // Bildnummer -> Set('n' | 'c' | 'd' | 'grund')
  const note = (platz, ref) => {
    if (!ref || typeof ref !== 'object' || typeof ref.index !== 'number') return;
    const t = json.textures?.[ref.index];
    const src = t?.extensions?.EXT_texture_webp?.source ?? t?.source;
    if (src == null) return;
    const s = use.get(src) ?? use.set(src, new Set()).get(src);
    s.add(NORMAL_PLATZ.test(platz) ? 'n' : SRGB_PLATZ.test(platz) ? 'c' : 'd');
    if (platz === 'baseColorTexture') s.add('grund');
  };
  for (const m of json.materials ?? []) {
    for (const [k, v] of Object.entries(m.pbrMetallicRoughness ?? {})) note(k, v);
    for (const k of ['normalTexture', 'occlusionTexture', 'emissiveTexture']) note(k, m[k]);
    for (const e of Object.values(m.extensions ?? {})) for (const [k, v] of Object.entries(e ?? {})) note(k, v);
  }
  return use;
}

// Bestand: alle Bilder, die ein GLB unter `hangar` über eine Textur benutzt.
// Liefert { bilder: Map<kennung, { art, grund, webp, lies(), in: Set<glb> }>,
// glbs, verweise, eingebettet, ablage, fehler: [text] }. lies() gibt die
// WebP-Bytes, lies(n) nur die ersten n. Die Art gilt je Kennung über alle
// Dateien: Normal-Karte vor Farbe vor Daten.
export function bestand(hangar) {
  const out = { bilder: new Map(), glbs: 0, verweise: 0, eingebettet: 0, ablage: 0, fehler: [] };
  for (const file of walk(hangar).sort()) {
    const rel = relative(hangar, file).split(sep).join('/');
    let g;
    try { g = openGlb(file); } catch (e) { out.fehler.push(e.message); continue; }
    out.glbs++;
    try {
      const use = nutzung(g.json);
      for (const [i, wozu] of use) {
        const def = g.json.images?.[i];
        if (!def) { out.fehler.push(`${rel}: Textur zeigt auf Bild ${i}, das es nicht gibt`); continue; }
        let id, webp, lies;
        if (def.bufferView === undefined) {
          const m = POOL_URI.exec(def.uri ?? '');
          if (!m) { out.fehler.push(`${rel}: Bild ${i} hat weder Puffer noch einen Verweis in die Ablage (${String(def.uri).slice(0, 60)})`); continue; }
          id = m[1];
          const p = join(hangar, 'tex', `${id}.webp`);
          try { webp = statSync(p).size; } catch { out.fehler.push(`${rel}: Bild ${i} zeigt auf tex/${id}.webp, die Datei fehlt`); continue; }
          lies = (n) => (n ? dateiAnfang(p, n) : readFileSync(p));
          out.ablage++;
        } else {
          if (def.mimeType !== 'image/webp') { out.fehler.push(`${rel}: eingebettetes Bild ${i} ist ${def.mimeType}, erwartet image/webp`); continue; }
          const v = g.json.bufferViews[def.bufferView];
          const bytes = g.bin(v.byteOffset ?? 0, v.byteLength);
          id = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
          webp = bytes.length;
          const off = v.byteOffset ?? 0, len = v.byteLength;
          lies = (n) => { const h = openGlb(file); try { return h.bin(off, n ? Math.min(n, len) : len); } finally { h.close(); } };
          out.eingebettet++;
        }
        out.verweise++;
        const b = out.bilder.get(id) ?? out.bilder.set(id, { art: 'd', grund: false, webp, lies, in: new Set() }).get(id);
        if (b.webp !== webp) out.fehler.push(`${rel}: Bild ${i} (${id}) hat ${webp} Bytes, dieselbe Kennung anderswo ${b.webp}`);
        if (wozu.has('n')) b.art = 'n'; else if (wozu.has('c') && b.art !== 'n') b.art = 'c';
        if (wozu.has('grund')) b.grund = true;
        b.in.add(rel);
      }
    } finally { g.close(); }
  }
  return out;
}

// --- KTX2 lesen und Schlüssel-Wert-Daten setzen ------------------------------
// Aufbau (KTX 2.0, Abschnitt 3): 12 Byte Kennung, neun uint32 (vkFormat,
// typeSize, Breite, Höhe, Tiefe, Lagen, Flächen, Stufen, Superkompression),
// dann der Index: dfd (Offset, Länge), kvd (Offset, Länge), sgd (Offset und
// Länge als uint64), dann je Stufe drei uint64 (Offset, Länge, entpackte
// Länge). Die KV-Daten liegen nach dem DFD; jeder Eintrag: uint32 Länge,
// Schlüssel, NUL, Wert, aufgefüllt auf 4 Byte.
const KENNUNG = Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);

// buf: die Datei oder ihr Anfang (Kopf, Index, DFD und KV-Daten müssen darin
// liegen; die Zwillinge tragen sie in den ersten paar hundert Byte);
// groesse: Länge der ganzen Datei, gegen die die Stufen geprüft werden.
export function ktxKopf(buf, groesse = buf.length) {
  if (buf.length < 80 || !buf.subarray(0, 12).equals(KENNUNG)) return null;
  const u = (at) => buf.readUInt32LE(at);
  const k = { vkFormat: u(12), breite: u(20), hoehe: u(24), stufen: u(40), super: u(44), dfdOff: u(48), dfdLen: u(52), kvdOff: u(56), kvdLen: u(60), sgdOff: Number(buf.readBigUInt64LE(64)), sgdLen: Number(buf.readBigUInt64LE(72)) };
  if (k.stufen < 1 || k.stufen > 32 || k.kvdOff + k.kvdLen > buf.length || k.dfdOff + k.dfdLen > buf.length || 80 + 24 * k.stufen > buf.length || k.sgdOff + k.sgdLen > groesse) return null;
  k.kv = {};
  for (let at = k.kvdOff; at + 4 <= k.kvdOff + k.kvdLen;) {
    const len = u(at), body = buf.subarray(at + 4, at + 4 + len), nul = body.indexOf(0);
    if (nul < 0) return null;
    k.kv[body.subarray(0, nul).toString('utf8')] = body.subarray(nul + 1).toString('utf8').replace(/\0+$/, '');
    at += 4 + len + ((4 - (len % 4)) % 4);
  }
  // Stufe 0 ist die größte; ihre Bytes müssen in der Datei liegen
  k.ebenen = [];
  for (let i = 0; i < k.stufen; i++) {
    const off = Number(buf.readBigUInt64LE(80 + 24 * i)), len = Number(buf.readBigUInt64LE(88 + 24 * i));
    if (off + len > groesse) return null;
    k.ebenen.push({ off, len });
  }
  return k;
}

// Setzt die HG-Schlüssel neu (andere bleiben) und gibt die neue Datei zurück.
// Alles nach den KV-Daten rückt um die Längendifferenz; die Offsets im Index
// und in der Stufenliste wandern mit. Ausrichtung nach Norm: KV-Daten auf 4,
// Superkompressions-Daten auf 8, Stufen ohne Superkompression auf 4 (hier
// tragen alle Dateien Basis oder Zstandard, also 1).
export function ktxMitKv(buf, neu) {
  const k = ktxKopf(buf);
  if (!k) throw new Error('keine lesbare KTX2-Datei');
  if (k.super === 0) throw new Error('KTX2 ohne Superkompression: Stufen müssten ausgerichtet bleiben, das kann ktxMitKv nicht');
  const kv = { ...k.kv, ...neu };
  for (const [key, v] of Object.entries(kv)) if (v == null) delete kv[key];
  const teile = [];
  for (const key of Object.keys(kv).sort()) {
    const body = Buffer.concat([Buffer.from(key, 'utf8'), Buffer.from([0]), Buffer.from(String(kv[key]), 'utf8'), Buffer.from([0])]);
    const len = Buffer.alloc(4); len.writeUInt32LE(body.length);
    teile.push(len, body, Buffer.alloc((4 - (body.length % 4)) % 4));
  }
  const kvd = Buffer.concat(teile);
  const kvdOff = k.dfdOff + k.dfdLen;          // DFD endet auf 4 (seine Länge ist ein Vielfaches von 4)
  if (kvdOff % 4) throw new Error('DFD endet nicht auf einer 4-Byte-Grenze');
  const kopf = Buffer.from(buf.subarray(0, 80 + 24 * k.stufen));
  // was nach den KV-Daten kommt: SGD (auf 8 ausgerichtet), dann die Stufen
  const restAb = k.sgdLen ? k.sgdOff : Math.min(...k.ebenen.map((e) => e.off));
  const rest = buf.subarray(restAb);
  let neuAb = kvdOff + kvd.length;
  const fuell = k.sgdLen ? (8 - (neuAb % 8)) % 8 : 0;
  neuAb += fuell;
  const d = neuAb - restAb;
  kopf.writeUInt32LE(kvd.length ? kvdOff : 0, 56); kopf.writeUInt32LE(kvd.length, 60);
  if (k.sgdLen) kopf.writeBigUInt64LE(BigInt(k.sgdOff + d), 64);
  for (let i = 0; i < k.stufen; i++) kopf.writeBigUInt64LE(BigInt(k.ebenen[i].off + d), 80 + 24 * i);
  const out = Buffer.concat([kopf, buf.subarray(80 + 24 * k.stufen, kvdOff), kvd, Buffer.alloc(fuell), rest]);
  const probe = ktxKopf(out);
  if (!probe || probe.stufen !== k.stufen || probe.ebenen.some((e, i) => e.len !== k.ebenen[i].len)) throw new Error('KTX2 nach dem Umschreiben nicht mehr lesbar');
  return out;
}

export const ktxUrl = (id) => posix.join(KTX_ORDNER, `${id}.ktx2`);

// --- Kleine Zwillinge fürs Telefon (15.11.2026) ------------------------------
// Krisz' iPhone 12 lud die volle Halle am 15.11.2026 zum ersten Mal ganz, und
// danach nahm ihm das Telefon den Zeichenkontext („Hoch, nach dem Laden,
// Grafik verloren"). Im Telefonformat gezählt lagen 198 MB Texturen bei der
// Grafikkarte, jede als RGBA8 mit 256 px Kante; mit den Zwillingen sind es
// 82 MB bei derselben Kante. Ein Telefon braucht von einem Zwilling aber nur
// die Stufen bis 256 px, und die großen Stufen sind neun Zehntel der Datei:
// Halle und Gladius wögen über die ganzen Zwillinge 34 MB statt 10 MB WebP.
//
// Darum bekommt jeder Zwilling eine kleine Fassung
// public/hangar/ktx-klein/<kennung>.ktx2: dieselbe Datei ohne die Mip-Stufen,
// deren längere Kante über KTX_KLEIN_MAX liegt. Nichts wird neu kodiert: Kopf,
// DFD, Schlüssel-Wert-Daten, die Codebücher (BasisLZ) und die Bytes der
// übrigen Stufen sind die des Zwillings, nur Breite, Höhe, Stufenzahl, die
// Stufenliste und (BasisLZ) die Bildbeschreibungen der gestrichenen Stufen
// ändern sich. Ein Zwilling, der schon klein ist, wird unverändert kopiert:
// Das Telefon fragt immer denselben Ordner und braucht kein Verzeichnis.
// Die Dateien baut scripts/build-hangar-ktx-klein.mjs vor jedem Bau (wie die
// Einrichtung der Halle: gitignored, nicht im Repo), verify:hangar-ktx [8]
// vergleicht sie im Artefakt mit dieser Funktion.
export const KTX_KLEIN_ORDNER = 'ktx-klein';
export const KTX_KLEIN_MAX = 256;

// Wie viele der größten Stufen fallen, damit die längere Kante <= max ist
// (die kleinste Stufe bleibt immer)
export function ktxKleinWeg(k, max = KTX_KLEIN_MAX) {
  let weg = 0;
  while (weg < k.stufen - 1 && Math.max(k.breite >> weg, k.hoehe >> weg, 1) > max) weg++;
  return weg;
}

// buf: ein ganzer Zwilling. Gibt die kleine Fassung zurück (buf selbst, wenn
// keine Stufe fällt). Wirft, wenn die Datei anders gebaut ist, als diese
// Funktion es versteht: ein Bild, eine Lage, eine Fläche, BasisLZ (1) oder
// Zstandard (2).
export function ktxKlein(buf, max = KTX_KLEIN_MAX) {
  const k = ktxKopf(buf);
  if (!k) throw new Error('keine lesbare KTX2-Datei');
  const weg = ktxKleinWeg(k, max);
  if (!weg) return buf;
  if (k.super !== 1 && k.super !== 2) throw new Error(`Superkompression ${k.super}: ktxKlein kennt nur BasisLZ (1) und Zstandard (2)`);
  const tiefe = buf.readUInt32LE(28), lagen = buf.readUInt32LE(32), flaechen = buf.readUInt32LE(36);
  if (tiefe > 1 || lagen > 1 || flaechen !== 1) throw new Error(`Tiefe ${tiefe}, Lagen ${lagen}, Flächen ${flaechen}: ktxKlein kennt nur ein flaches Bild`);
  if (k.dfdLen % 4 || k.kvdLen % 4) throw new Error('DFD oder Schlüssel-Wert-Daten enden nicht auf einer 4-Byte-Grenze');
  const bleibt = k.stufen - weg;
  // Superkompressions-Daten: BasisLZ führt nach 20 Byte Kopf je Bild (hier je
  // Stufe, größte zuerst) 20 Byte Beschreibung, dann die Codebücher. Die
  // Offsets darin zählen ab dem Anfang der Stufe und bleiben, wie sie sind.
  let sgd = Buffer.alloc(0);
  if (k.super === 1) {
    const alt = buf.subarray(k.sgdOff, k.sgdOff + k.sgdLen);
    if (alt.length < 20 + 20 * k.stufen) throw new Error('BasisLZ-Daten kürzer als ihre Bildbeschreibungen');
    const rest = alt.readUInt32LE(4) + alt.readUInt32LE(8) + alt.readUInt32LE(12) + alt.readUInt32LE(16);
    if (alt.length !== 20 + 20 * k.stufen + rest) throw new Error(`BasisLZ-Daten ${alt.length} Bytes, erwartet ${20 + 20 * k.stufen + rest} (eine Beschreibung je Stufe)`);
    sgd = Buffer.concat([alt.subarray(0, 20), alt.subarray(20 + 20 * weg)]);
  } else if (k.sgdLen) throw new Error('Zstandard mit Superkompressions-Daten: unbekannter Aufbau');
  const kopf = Buffer.alloc(80 + 24 * bleibt);
  buf.copy(kopf, 0, 0, 80);
  kopf.writeUInt32LE(Math.max(1, k.breite >> weg), 20);
  kopf.writeUInt32LE(k.hoehe ? Math.max(1, k.hoehe >> weg) : 0, 24);
  kopf.writeUInt32LE(bleibt, 40);
  const dfd = buf.subarray(k.dfdOff, k.dfdOff + k.dfdLen), kvd = buf.subarray(k.kvdOff, k.kvdOff + k.kvdLen);
  let at = kopf.length;
  kopf.writeUInt32LE(dfd.length ? at : 0, 48); at += dfd.length;
  kopf.writeUInt32LE(kvd.length ? at : 0, 56); at += kvd.length;
  const fuell = sgd.length ? (8 - (at % 8)) % 8 : 0;
  at += fuell;
  kopf.writeBigUInt64LE(BigInt(sgd.length ? at : 0), 64);
  kopf.writeBigUInt64LE(BigInt(sgd.length), 72);
  at += sgd.length;
  // Stufen in der Reihenfolge der Datei (die kleinste liegt vorn), dicht an dicht
  const teile = [];
  for (const i of Array.from({ length: bleibt }, (_, n) => weg + n).sort((a, b) => k.ebenen[a].off - k.ebenen[b].off)) {
    const e = k.ebenen[i], ziel = 80 + 24 * (i - weg);
    buf.copy(kopf, ziel, 80 + 24 * i, 104 + 24 * i);
    kopf.writeBigUInt64LE(BigInt(at), ziel);
    teile.push(buf.subarray(e.off, e.off + e.len));
    at += e.len;
  }
  const out = Buffer.concat([kopf, dfd, kvd, Buffer.alloc(fuell), sgd, ...teile]);
  const probe = ktxKopf(out);
  if (!probe || probe.stufen !== bleibt || probe.ebenen.some((e, i) => e.len !== k.ebenen[i + weg].len) || Math.max(probe.breite, probe.hoehe) > max) throw new Error('KTX2 nach dem Kürzen nicht mehr lesbar');
  return out;
}

export const ktxKleinUrl = (id) => posix.join(KTX_KLEIN_ORDNER, `${id}.ktx2`);

// --- Schärfere Schiffskarten mit 2.048 px (29.11.2026, Paket Q4) -------------
// Krisz 29.11.2026, Karte „Sollen die Schiffe schärfere Texturen mit 2.048 px
// bekommen?“: „Ja, alle Schiffe“ (Repo und Image bis +380 MB, Deckel der
// Zwillinge 560 auf 950 MB, nach dem Stehen rund 11 MB mehr Download je
// Schiff). Die Schiffe bauen ihre Farbkarten mit höchstens 1.024 px
// (BUDGET.ships.tex), aus Quellen in halber Kantenlänge. Jede Farb- und
// Leuchtkarte eines Schiffs mit 1.024 px (bei den Schiffen, deren Quellen
// nur die Viertelstufe trugen, auch 512 px) bekommt deshalb eine zweite
// Fassung public/hangar/ktx-gross/<kennung>.ktx2 mit 2.048 px an der
// längeren Kante, gebaut aus der vollen Stufe ihrer Quelle. Die Kennung ist
// die des WebP der Ablage, wie beim Zwilling; kein GLB und kein WebP ändern
// sich, und ohne diese Fassung bleibt alles, wie es war.
//
// Bau (scripts/build-hangar-ktx-gross.mjs, mit Spieldaten auf Krisz' PC):
// Je Karte wird ihre Quelle in der vollen Stufe genommen und so angepasst,
// dass sie verkleinert die ausgelieferte Karte trifft (je Kanal gleich oder
// affin, so tönt der Export die Lackschichten). Kodiert wird mit dem
// Farbrezept der Zwillinge (ETC1S, unter FARBE_UASTC_DB als UASTC mit
// HGpsnr), Schlüssel HGart c und HGbau. HGabgleich trägt die PSNR der auf
// die Größe des WebP verkleinerten Fassung gegen das WebP (dB, Form 27.43,
// vormultipliziert mit dessen Alpha); unter GROSS_MIN_DB nimmt der Bau sie
// nicht an, ebenso, wenn ihr Alpha das der Karte nicht mit GROSS_ALPHA_DB
// trifft (alphaDb). Die Liste public/hangar/ktx-gross.json ({ kante, ids }) nennt
// jede Kennung mit einer Fassung; der Viewer holt sie über die Seite
// (opts.gross) und lädt die Fassungen erst, wenn das Schiff steht, nur am
// PC in der hohen Stufe (scharf in assets/hangar-viewer.js).
// verify:hangar-ktx [10] prüft Liste, Ordner, jede Datei und ihr Bild.
export const KTX_GROSS_ORDNER = 'ktx-gross';
export const KTX_GROSS_LISTE = 'ktx-gross.json';
export const KTX_GROSS_KANTE = 2048;
export const GROSS_MIN_DB = 25;
// Alpha einer Fassung gegen das ihrer Karte (Review von #510): Die Farbe
// misst der Abgleich unter dem Alpha der Karte, eine Quelle mit eigenem,
// anderem Alpha bestünde ihn also. Gemessen am 29.11.2026 an allen 317
// Fassungen mit Alpha: wie der Bau (PNG verkleinert gegen die Karte) ab
// 27,3 dB, Median 43 dB; in der Größe der Karte ausgepackt gegen die Karte
// ab 24,5 dB, gegen ihren Zwilling ab 23,9 dB (so misst das Tor). Eine
// Fassung mit Alpha 128 über der ganzen Fläche liegt weit darunter
// (Rotprobe g20 in verify-hangar-ktx).
export const GROSS_ALPHA_DB = 20;
// PSNR des Alphas zweier RGBA-Puffer gleicher Größe (dB, gleiche bei 99)
export function alphaDb(a, b) {
  let se = 0;
  for (let i = 3; i < b.length; i += 4) { const d = a[i] - b[i]; se += d * d; }
  return b.length ? Math.round(Math.min(99, 10 * Math.log10(65025 / Math.max(se / (b.length / 4), 1e-9))) * 100) / 100 : 0;
}
