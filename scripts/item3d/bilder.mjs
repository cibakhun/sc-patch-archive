// Items in 3D, Vorschaubilder: ein kleines Standbild je Modell für die
// Karten der Items-Werkbank (Krisz 03.12.2026: „ein kleines bildchen … ein
// 2d bild von dem 3d modell … rechts oben in die ecke, damit man die items
// gleich aus der liste erkennt“). Läuft wie der Bäcker auf dem
// Betreiber-Rechner (Schiene C), nicht im Tor.
//
//   node scripts/item3d/bilder.mjs <out> --quelle <ordner|https-ablage> [--liste src/data/item-3d.json]
//                                  [--nur id,id] [--parallel 3] [--neu]
//   node scripts/item3d/bilder.mjs <out> --schreibe src/data/item-bild.json --env <r2.env> [--bucket versebase-items]
//
// Erster Aufruf: rendert für jede Modelldatei der Liste ein Bild nach
// <out>/<ORDNER><stamm>.webp (stamm = Name der Modelldatei ohne m/ und .glb,
// trägt also schon die Inhaltskennung des Modells; ORDNER trägt die
// Bildfassung). Gleiches Modell und gleiche Fassung ergeben dasselbe Bild,
// darum dürfen Browser es für immer zwischenspeichern. Ändert sich, wie
// gerendert wird (Größe, Licht, Rand), steigt BILD_FASSUNG und mit ihr der
// Ordner. Die Quelle ist der Ausgabeordner des Bäckers (m/, t/) oder die
// Ablage selbst; Protokoll <out>/bilder.jsonl, ein abgebrochener Lauf setzt
// fort. Gerendert wird in Chromium mit Software-WebGL, mit derselben Bühne
// wie „In 3D ansehen“ (einrichten, anordnen, blickRichtung, abstandFuer aus
// assets/hangar-item3d.js), nur enger gerahmt und ohne Hintergrund.
//
// Danach lädt scripts/item3d/upload.mjs <out> die Bilder hoch (liest
// bilder.jsonl), und der zweite Aufruf schreibt die Liste der Seite: jeder
// Stamm, dessen Bild hochgeladen ist und dessen Modell die Seite heute
// zeigt. src/lib/item3d.ts liefert der Werkbank daraus nur die Ausnahmen
// (Items mit Modell, aber ohne Bild); verify:item3d [7] prüft das am Bau.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, statSync, truncateSync, renameSync } from 'node:fs';
import { join, resolve, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
/** Bildfassung: steigt mit jeder Änderung daran, wie gerendert wird. */
export const BILD_FASSUNG = 1;
export const ORDNER = `b${BILD_FASSUNG}/`;
/** Kantenlänge des Bildes in Pixeln (Karte: 84 CSS-Pixel, Liste 40, Handy 52; reicht für doppelte Dichte). */
export const GROESSE = 192;
// Gerendert wird doppelt so groß und dann verkleinert (glatte Kanten).
const UEBER = 2;
// Rand: keine Ecke der Hülle weiter als dieser Anteil der halben Bildbreite
// von der Mitte (der Dialog nimmt 0,84; im kleinen Bild zählt jedes Pixel).
const RAND = 0.94;
// Rand des Zuschnitts je Seite, als Anteil der Bildbreite.
const ZUSCHNITT_RAND = 0.05;
const QUALITAET = 0.82;
// Ab diesem Seitenverhältnis (breit zu hoch) steht ein Teil schräg, um WINKEL Grad.
const LANG = 2.6;
const WINKEL = 32;
const STAMM = /^m\/([a-z0-9][a-z0-9-]*\.[0-9a-f]{8})\.glb$/;
// Anfang der Fehlermeldung, wenn ein Modell gerendert wird, aber kein Pixel zeigt.
const LEER = 'Bild leer';

const argv = process.argv.slice(2);
const flag = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const schalter = (k) => { const i = argv.indexOf(k); if (i < 0) return false; argv.splice(i, 1); return true; };

/** Stamm einer Modelldatei (m/<stamm>.glb) oder null. */
export const stammVon = (datei) => STAMM.exec(String(datei))?.[1] ?? null;

// Protokoll lesen: je Modelldatei die jüngste Zeile; eine kaputte zählt nicht.
const protokoll = (f) => {
  const m = new Map();
  if (!existsSync(f)) return m;
  for (const l of readFileSync(f, 'utf8').split(/\r?\n/)) {
    if (!l.trim()) continue;
    try { const z = JSON.parse(l); if (z && typeof z.datei === 'string') m.set(z.datei, z); } catch {}
  }
  return m;
};
// Eine halbe letzte Zeile (Abbruch) abschneiden, sonst klebte die nächste daran.
const zeilenendeHeilen = (f) => {
  if (!existsSync(f)) return;
  const b = readFileSync(f);
  if (!b.length || b[b.length - 1] === 0x0a) return;
  truncateSync(f, b.lastIndexOf(0x0a) + 1);
};


async function haupt() {
  const LISTE = resolve(flag('--liste', join(ROOT, 'src/data/item-3d.json')));
  const SCHREIBE = flag('--schreibe', null);
  const ENV = flag('--env', null);
  const BUCKET = flag('--bucket', 'versebase-items');
  const QUELLE = flag('--quelle', null);
  const NUR = flag('--nur', null);
  const PAR = Number(flag('--parallel', 3));
  const NEU = schalter('--neu');
  const [OUT] = argv;
  if (!OUT) { console.error('Aufruf: node scripts/item3d/bilder.mjs <out> --quelle <ordner|https-ablage>  |  <out> --schreibe <item-bild.json> --env <r2.env>'); process.exit(2); }
  const liste = JSON.parse(readFileSync(LISTE, 'utf8'));
  if (SCHREIBE) return schreibe({ OUT, LISTE: liste, ZIEL: resolve(SCHREIBE), ENV, BUCKET });
  if (!QUELLE) { console.error('--quelle fehlt: Ausgabeordner des Bäckers (mit m/ und t/) oder die Ablage (https://…/)'); process.exit(2); }
  if (!Number.isInteger(PAR) || PAR < 1) { console.error('--parallel braucht eine ganze Zahl ab 1'); process.exit(2); }
  return rendere({ OUT, liste, QUELLE, NUR, PAR, NEU });
}

// ---------------------------------------------------------------- rendern
async function rendere({ OUT, liste, QUELLE, NUR, PAR, NEU }) {
  const nur = NUR ? new Set(NUR.split(',').map((s) => s.trim()).filter(Boolean)) : null;
  const dateien = new Set();
  let ohneStamm = 0;
  for (const [id, e] of Object.entries(liste.items ?? {})) {
    if (nur && !nur.has(id)) continue;
    if (!stammVon(e?.[0])) { ohneStamm++; continue; }
    dateien.add(e[0]);
  }
  if (nur) for (const id of nur) if (!liste.items?.[id]) console.log(`! ${id}: kein Modell in der Liste`);
  if (ohneStamm) console.log(`! ${ohneStamm} Einträge mit unerwartetem Dateinamen übersprungen`);
  mkdirSync(join(OUT, ORDNER), { recursive: true });
  const log = join(OUT, 'bilder.jsonl');
  zeilenendeHeilen(log);
  const alt = protokoll(log);
  const offen = [...dateien].sort().filter((d) => {
    if (NEU) return true;
    const z = alt.get(d);
    return !(z && z.bild === ORDNER + stammVon(d) + '.webp' && existsSync(join(OUT, z.bild)));
  });
  console.log(`${dateien.size} Modelle, ${dateien.size - offen.length} schon gerendert (Fassung ${BILD_FASSUNG}), ${offen.length} zu rendern`);
  if (!offen.length) return;

  const lokal = !/^https:\/\//.test(QUELLE);
  if (lokal && !existsSync(join(QUELLE, 'm'))) { console.error(`${QUELLE}: kein Ordner m/ — Ausgabeordner des Bäckers angeben`); process.exit(2); }
  const basis = lokal ? null : (QUELLE.endsWith('/') ? QUELLE : `${QUELLE}/`);
  const server = await starteServer({ lokal: lokal ? resolve(QUELLE) : null, basis });
  const port = server.address().port;

  const { chromium } = await import('playwright-core');
  const KANDIDATEN = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/opt/pw-browsers/chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  const BROWSER = KANDIDATEN.find((p) => existsSync(p));
  if (!BROWSER) { console.error('Kein Browser gefunden; CHROME_PATH setzen.'); process.exit(2); }
  const t0 = Date.now();
  let fertig = 0, kaputt = 0, bytes = 0;
  // Browser und Server schließen auch, wenn der Start oder ein Arbeiter
  // scheitert; sonst hält der offene Server den Lauf am Leben.
  let browser = null, ergebnisse = [], schliessFehler = null;
  try {
    // Software-WebGL: auf jedem Rechner dasselbe Bild, und bis 32 Texturen je
    // Shader (die Grafikkarte unter Windows kann nur 16, CLAUDE.md).
    browser = await chromium.launch({ executablePath: BROWSER, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const arbeiter = async () => {
      const page = await browser.newPage();
      page.on('pageerror', (e) => console.log(`! Seite: ${e.message}`));
      if (process.env.BILDER_DEBUG) { page.on('console', (m) => console.log('konsole:', m.text())); page.on('requestfailed', (r) => console.log('abruf:', r.url())); page.on('response', (r) => { if (r.status() >= 400) console.log('http', r.status(), r.url()); }); }
      await page.goto(`http://127.0.0.1:${port}/__bilder.html`);
      await page.waitForFunction(() => window.__bereit === true || typeof window.__bereit === 'string', null, { timeout: 60000 });
      const start = await page.evaluate(() => window.__bereit);
      if (start !== true) throw new Error(`Bühne nicht bereit: ${start}`);
      for (;;) {
        const datei = offen.shift();
        if (!datei) break;
        const stamm = stammVon(datei);
        const bild = `${ORDNER}${stamm}.webp`;
        const t = Date.now();
        try {
          const r = await page.evaluate(({ url, g, u, rand, zrand, q, lang, winkel }) => window.__rendere(url, g, u, rand, zrand, q, lang, winkel),
            { url: `/ablage/${datei}`, g: GROESSE, u: UEBER, rand: RAND, zrand: ZUSCHNITT_RAND, q: QUALITAET, lang: LANG, winkel: WINKEL });
          if (r.leer) throw new Error(`${LEER} (kein sichtbares Pixel)`);
          const buf = Buffer.from(r.webp.slice(r.webp.indexOf(',') + 1), 'base64');
          if (buf.subarray(8, 12).toString('latin1') !== 'WEBP') throw new Error('kein WebP');
          const ziel = join(OUT, bild);
          writeFileSync(`${ziel}.tmp`, buf);
          renameSync(`${ziel}.tmp`, ziel);
          appendFileSync(log, `${JSON.stringify({ datei, bild, bytes: buf.length, deckung: r.deckung, schraeg: r.schraeg, ms: Date.now() - t, fassung: BILD_FASSUNG, zeit: Date.now() })}\n`);
          fertig++; bytes += buf.length;
        } catch (e) {
          kaputt++;
          appendFileSync(log, `${JSON.stringify({ datei, fehler: String(e?.message ?? e).slice(0, 300), fassung: BILD_FASSUNG, zeit: Date.now() })}\n`);
          console.log(`! ${datei}: ${String(e?.message ?? e).slice(0, 160)}`);
        }
        const n = fertig + kaputt;
        if (n % 100 === 0) console.log(`${n} gerendert (${kaputt} Fehler), ${(bytes / 1024 / Math.max(1, fertig)).toFixed(1)} KB je Bild, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      }
      await page.close();
    };
    // allSettled: ein Arbeiter, dessen Bühne nicht startet, reißt den anderen
    // kein Bild mitten im Rendern ab (das stünde sonst als Fehler im Protokoll).
    ergebnisse = await Promise.allSettled(Array.from({ length: Math.min(PAR, offen.length) }, arbeiter));
  } finally {
    // Ein Fehler beim Schließen wird gemeldet und färbt den Lauf rot, statt zu verschwinden.
    try { await browser?.close(); } catch (e) { schliessFehler = e; }
    server.close();
  }
  const abgebrochen = ergebnisse.filter((r) => r.status === 'rejected');
  for (const r of abgebrochen) console.log(`! Arbeiter: ${String(r.reason?.message ?? r.reason).slice(0, 160)}`);
  if (schliessFehler) console.log(`! Browser schließen: ${String(schliessFehler?.message ?? schliessFehler).slice(0, 160)}`);
  console.log(`fertig: ${fertig} Bilder (${(bytes / 1048576).toFixed(1)} MB, ${(bytes / 1024 / Math.max(1, fertig)).toFixed(1)} KB je Bild), ${kaputt} Fehler, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exitCode = kaputt || abgebrochen.length || schliessFehler ? 1 : 0;
}

const TYPEN = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.html': 'text/html; charset=utf-8', '.json': 'application/json' };

// Kleiner Server nur für den Lauf: die Bühnenseite, three aus public/vendor,
// der Betrachter aus assets/ und die Ablage (lokaler Ordner oder durchgereicht).
function starteServer({ lokal, basis }) {
  const vendor = join(ROOT, 'public', 'vendor');
  const innen = (wurzel, rest) => {
    const p = resolve(wurzel, '.' + sep + decodeURIComponent(rest));
    return p === wurzel || p.startsWith(wurzel + sep) ? p : null;
  };
  const srv = createServer(async (req, res) => {
    const pfad = new URL(req.url, 'http://x').pathname;
    const sende = (code, body, typ) => { res.writeHead(code, { 'content-type': typ ?? 'text/plain' }); res.end(body); };
    try {
      if (pfad === '/__bilder.html') return sende(200, SEITE, TYPEN['.html']);
      if (pfad === '/assets/hangar-item3d.js') return sende(200, readFileSync(join(ROOT, 'assets', 'hangar-item3d.js')), TYPEN['.js']);
      if (pfad.startsWith('/vendor/')) {
        const p = innen(vendor, pfad.slice('/vendor/'.length));
        if (!p || !existsSync(p) || !statSync(p).isFile()) return sende(404, 'fehlt');
        return sende(200, readFileSync(p), TYPEN[extname(p)] ?? 'application/octet-stream');
      }
      if (pfad.startsWith('/ablage/')) {
        const rest = pfad.slice('/ablage/'.length);
        if (!/^[mt]\/[A-Za-z0-9._-]+$/.test(rest)) return sende(404, 'fehlt');
        if (lokal) {
          const p = innen(lokal, rest);
          if (!p || !existsSync(p)) return sende(404, 'fehlt');
          return sende(200, readFileSync(p), TYPEN[extname(p)] ?? 'application/octet-stream');
        }
        // Die Ablage gibt Dateien nur an VerseBase-Seiten heraus (Regel bei
        // Cloudflare): der Lauf fragt als Vorschau-Seite.
        const r = await fetch(basis + rest, { headers: { origin: 'https://staging.verse-base.com' } });
        if (!r.ok) return sende(r.status, `Ablage ${r.status}`);
        return sende(200, Buffer.from(await r.arrayBuffer()), TYPEN[extname(rest)] ?? 'application/octet-stream');
      }
      sende(404, 'fehlt');
    } catch (e) {
      // Die Meldung gehoert ins Protokoll des Laufs, nicht in die Antwort.
      console.log(`! Server ${pfad}: ${String(e?.message ?? e).slice(0, 160)}`);
      sende(500, 'Fehler');
    }
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

// Die Bühne im Browser: dieselben Bausteine wie der Dialog „In 3D ansehen“.
const SEITE = `<!doctype html><meta charset="utf-8"><title>bilder</title>
<script type="importmap">{"imports":{"three":"/vendor/three/three.module.min.js","three/addons/":"/vendor/three/addons/"}}</script>
<script type="module">
window.__bereit = false;
try {
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { DRACOLoader } = await import('three/addons/loaders/DRACOLoader.js');
  const { einrichten, anordnen, blickRichtung, abstandFuer } = await import('/assets/hangar-item3d.js');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  const scene = einrichten(renderer);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  const draco = new DRACOLoader().setDecoderPath('/vendor/three/addons/libs/draco/gltf/').setWorkerLimit(1);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const klein = document.createElement('canvas');
  const gross = document.createElement('canvas');
  const raeume = (obj) => {
    const tex = new Set();
    obj.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry?.dispose();
      for (const m of [].concat(o.material || [])) { for (const k of Object.keys(m)) if (m[k]?.isTexture) tex.add(m[k]); m.dispose(); }
    });
    for (const t of tex) { const b = t.source?.data; t.dispose(); if (typeof ImageBitmap !== 'undefined' && b instanceof ImageBitmap) b.close(); }
  };
  window.__rendere = async (url, g, u, rand, zrand, q, lang, winkel) => {
    const gltf = await loader.loadAsync(url);
    const s = gltf.scene;
    s.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    const lage = anordnen([s], 'einzeln');
    scene.add(lage.gruppe);
    try {
      renderer.setSize(g * u, g * u, false);
      cam.aspect = 1;
      const richtung = blickRichtung(lage);
      const r = abstandFuer(cam, lage.box, richtung, rand);
      cam.position.copy(richtung).multiplyScalar(r);
      cam.near = r / 100;
      cam.far = r * 10;
      cam.lookAt(0, 0, 0);
      cam.updateProjectionMatrix();
      renderer.render(scene, cam);
      // Zuschnitt auf die sichtbaren Pixel: die Hülle aus acht Ecken ist in
      // Schräglage größer als das Modell, und im kleinen Bild zählt jedes
      // Pixel. Quadratisch um die Mitte des Sichtbaren, mit schmalem Rand.
      const G = g * u;
      gross.width = G; gross.height = G;
      const gctx = gross.getContext('2d', { willReadFrequently: true });
      gctx.clearRect(0, 0, G, G);
      gctx.drawImage(renderer.domElement, 0, 0);
      const huelle = () => {
        const roh = gctx.getImageData(0, 0, G, G).data;
        let a = G, b = G, c = -1, d = -1;
        for (let y = 0; y < G; y++)
          for (let x = 0; x < G; x++)
            if (roh[(y * G + x) * 4 + 3] > 8) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
        return [a, b, c, d];
      };
      let [x0, y0, x1, y1] = huelle();
      if (x1 < 0) return { leer: true };
      // Lange, flache Teile (Geschütze, Gewehre, Poster) wären im Quadrat
      // nur ein Strich: schräg gestellt, Mündung nach rechts oben, wie
      // Waffen-Symbole üblich stehen.
      let schraeg = false;
      if ((x1 - x0 + 1) / (y1 - y0 + 1) > lang) {
        schraeg = true;
        gctx.clearRect(0, 0, G, G);
        gctx.save();
        gctx.translate(G / 2, G / 2);
        gctx.rotate(-winkel * Math.PI / 180);
        gctx.drawImage(renderer.domElement, -G / 2, -G / 2);
        gctx.restore();
        [x0, y0, x1, y1] = huelle();
      }
      const seite = Math.max(x1 - x0 + 1, y1 - y0 + 1) / (1 - 2 * zrand);
      const cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2;
      klein.width = g; klein.height = g;
      const ctx = klein.getContext('2d', { willReadFrequently: true });
      ctx.clearRect(0, 0, g, g);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(gross, cx - seite / 2, cy - seite / 2, seite, seite, 0, 0, g, g);
      // Deckung: Anteil der Pixel mit Inhalt (Selbstauskunft je Bild)
      const px = ctx.getImageData(0, 0, g, g).data;
      let voll = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i] > 16) voll++;
      const deckung = Math.round((voll / (g * g)) * 1000) / 1000;
      return { webp: klein.toDataURL('image/webp', q), deckung, schraeg, leer: voll === 0 };
    } finally {
      scene.remove(lage.gruppe);
      raeume(lage.gruppe);
    }
  };
  window.__bereit = true;
} catch (e) {
  window.__bereit = String(e && e.message || e);
}
</script>`;

// ---------------------------------------------------------------- Liste schreiben
function schreibe({ OUT, LISTE, ZIEL, ENV, BUCKET }) {
  if (!ENV) { console.error('--env <r2.env> fehlt: die Liste nimmt nur hochgeladene Bilder auf'); process.exit(2); }
  // Upload-Nachweis wie in manifest.mjs: nur für Bucket und Endpunkt der Seite.
  const zf = join(OUT, 'hochgeladen.ziel');
  const ziel = existsSync(zf) ? JSON.parse(readFileSync(zf, 'utf8')) : null;
  const ep = readFileSync(ENV, 'utf8').split(/\r?\n/).map((l) => l.match(/^\s*R2_ENDPOINT\s*=\s*(.*?)\s*$/)).find(Boolean)?.[1]?.replace(/^["']|["']$/g, '');
  if (!ep) { console.error(`R2_ENDPOINT fehlt in ${ENV}`); process.exit(2); }
  const endpunkt = createHash('sha256').update(new URL(ep).host).digest('hex').slice(0, 12);
  if (!ziel || ziel.bucket !== BUCKET || ziel.endpunkt !== endpunkt) {
    console.error(ziel ? `hochgeladen.txt gehört zu ${ziel.bucket} (${ziel.endpunkt}), die Seite liest ${BUCKET} (${endpunkt})` : 'hochgeladen.ziel fehlt: erst scripts/item3d/upload.mjs laufen lassen');
    process.exit(2);
  }
  const oben = new Set(existsSync(join(OUT, 'hochgeladen.txt')) ? readFileSync(join(OUT, 'hochgeladen.txt'), 'utf8').split(/\r?\n/).filter(Boolean) : []);
  const log = protokoll(join(OUT, 'bilder.jsonl'));
  const heute = new Set(Object.values(LISTE.items ?? {}).map((e) => stammVon(e?.[0])).filter(Boolean));
  const stamme = [], leer = [];
  let ohneBild = 0, nichtOben = 0, fehler = 0;
  for (const s of [...heute].sort()) {
    const z = log.get(`m/${s}.glb`);
    if (!z) { ohneBild++; continue; }
    // Gerendert, aber nichts zu sehen (z. B. nur Glas): benannt, damit das
    // Tor diese Karten nicht als fehlendes Bild meldet.
    if (z.fehler && z.fehler.startsWith(LEER) && z.fassung === BILD_FASSUNG) { leer.push(s); continue; }
    if (z.fehler || z.bild !== `${ORDNER}${s}.webp`) { fehler++; continue; }
    if (!oben.has(z.bild)) { nichtOben++; continue; }
    stamme.push(s);
  }
  const out = {
    _: 'Vorschaubilder der Item-Karten (Items-Werkbank): je Modell der Seite ein Standbild unter base + ordner + <stamm>.webp, stamm = Modelldatei ohne m/ und .glb. Erzeugt von scripts/item3d/bilder.mjs, nur hochgeladene Bilder; geprueft von verify:item3d [7].',
    ordner: ORDNER,
    groesse: GROESSE,
    stamme,
    leer,
  };
  writeFileSync(ZIEL, `${JSON.stringify(out, null, 1)}\n`);
  console.log(`${ZIEL}: ${stamme.length} von ${heute.size} Modellen mit Bild (${leer.length} leer, ${ohneBild} ohne Lauf, ${fehler} gescheitert, ${nichtOben} nicht hochgeladen)`);
}

// Erst am Ende starten: die Bühnenseite (SEITE) steht weiter oben als const.
const istHaupt = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (istHaupt) await haupt();
