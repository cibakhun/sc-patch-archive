#!/usr/bin/env node
/* ============================================================
   build-hangar-ktx — komprimierte Zwillinge der Hangar-Bilder bauen
   ------------------------------------------------------------
   Schreibt zu jedem Bild, das ein GLB unter public/hangar/ benutzt, die
   Datei public/hangar/ktx/<kennung>.ktx2 (Bauweise und Schlüssel-Wert-Daten:
   scripts/lib/hangar-ktx.mjs). Läuft beliebig oft: gebaut wird nur, was
   fehlt oder nach einem anderen Rezept gebaut ist; Zwillinge ohne Bild
   gehen. Nach jedem Lauf, der Schiffe oder Halle neu baut
   (build-hangar-assets, build-hangar-alle, pool-hangar-textures), gehört
   dieser Lauf dazu, sonst reißt verify:hangar-ktx.

     node scripts/build-hangar-ktx.mjs --basisu <pfad zu basisu> [--zugleich 4] [--nur N] [--farbe-nachpruefen]

   --farbe-nachpruefen misst einmal jede Farbkarte, deren Zwilling als
   ETC1S vorliegt, und baut die schwachen als UASTC (Rezept d2, unten). Neu
   kodierte Farbkarten misst jeder Lauf ohnehin; der Schalter ist für
   Zwillinge, die ein älteres Rezept gebaut hat (einmal gelaufen am
   28.11.2026 für alle 5.627 Farbkarten).

   Zwei Werkzeuge von außen, beide nicht Teil des Projekts:
   - basisu (Basis Universal, Kodierer). Am 13.11.2026 das npm-Paket
     basisu@1.16.3 in einem Ordner außerhalb des Repos (npm install basisu),
     daraus bin/linux/x64_sse/basisu. Gebaut wird im Cloud-Rechner (Krisz
     13.11.2026: „Im Claude rechner"), nicht auf seinem PC.
   - ein Chrome für das Farbmittel (CHROME_PATH oder einer der üblichen
     Orte, wie check:hangar-shader). Das Mittel maß der Viewer bisher am
     ausgepackten Bild, mit createImageBitmap auf 8 × 8 verkleinert. Der
     Rechenweg des Browsers (Mip-Kette, Alpha über die Zeichenfläche) lässt
     sich mit sharp nicht nachstellen: im Mittel 5 % daneben, bei den
     dunkelsten Karten bis 47 %, und genau die hebt albedoFloor an. Darum
     misst hier derselbe Code im selben Browser.

   Rezept (Fassung D der Probe vom 13.11.2026, d1):
     n  -uastc -uastc_level 2 -linear      (Normal-Karten, mit Zstandard)
     c  -q 128 -mip_srgb                   (Farbe, Leuchten)
     d  -q 128 -linear                     (Metall/Rau, AO, Masken)
   alle mit -ktx2 -mipmap. Die WebP gehen ohne Verlust über PNG hinein.
   Seit d2 (28.11.2026, Paket Q2) kodiert jede Farbkarte zuerst als ETC1S
   mit -stats; bleibt deren BC7-Fassung (so wandelt der PC um) unter
   FARBE_UASTC_DB, kommt sie als
     cu -uastc -uastc_level 2 -uastc_rdo_l 1 -ktx2_zstandard_level 19
        -mip_srgb                          (Farbe mit feiner Schrift)
   und trägt die gemessene PSNR als HGpsnr. RDO und die höhere
   Zstandard-Stufe sparten an sieben Farbkarten der Halle 12 bis 18 % der
   Bytes; die BC7-Fassung blieb bei 37 bis 48 dB (ohne sie 38 bis 48 dB,
   als ETC1S 23 bis 30 dB).
   Seit d3 (29.11.2026, Paket P4) packen die Normal-Karten ebenso:
     n  -uastc -uastc_level 2 -uastc_rdo_l 1 -ktx2_zstandard_level 19
        -linear
   Jede Normal-Karte eines älteren Rezepts gilt als nicht aktuell und wird
   neu gebaut; der Lauf misst sie mit -stats und druckt die Verteilung der
   PSNR (BC7, linear), gespeichert wird der Wert nicht.
   Eine Farbkarte als UASTC ohne gültigen Messwert unter FARBE_UASTC_DB
   (HGpsnr fehlt, leer oder keine Zahl der Form 27.43) gilt ebenso als
   nicht aktuell: der Lauf misst sie neu und baut sie als ETC1S oder
   UASTC, nach derselben Regel, mit der verify:hangar-ktx [3] prüft.
   ============================================================ */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { BAU, BAUTEN, FARBE_UASTC_DB, KTX_NAME, KTX_ORDNER, bestand, ktxKopf, ktxMitKv, uastcBegruendet } from './lib/hangar-ktx.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '..', '..');
const HANGAR = join(ROOT, 'public', 'hangar'), ZIEL = join(HANGAR, KTX_ORDNER);
const argv = process.argv.slice(2);
const flag = (n, d) => {
  if (!argv.includes(n)) return d;
  const v = argv[argv.indexOf(n) + 1];
  if (v === undefined || v === '' || v.startsWith('--')) { console.error(`\n${n}: der Wert fehlt\n`); process.exit(2); }
  return v;
};
const BASISU = flag('--basisu', process.env.BASISU);
const ZUGLEICH = Number(flag('--zugleich', '4')), NUR = Number(flag('--nur', '0')), NACHPRUEFEN = argv.includes('--farbe-nachpruefen');
if (!Number.isInteger(ZUGLEICH) || ZUGLEICH < 1 || !Number.isInteger(NUR) || NUR < 0) { console.error('\n--zugleich und --nur erwarten eine ganze Zahl\n'); process.exit(2); }

const REZEPT = {
  n: ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '1', '-ktx2_zstandard_level', '19', '-linear'],
  c: ['-q', '128', '-mip_srgb'],
  d: ['-q', '128', '-linear'],
  cu: ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '1', '-ktx2_zstandard_level', '19', '-mip_srgb'],
};
// PSNR der BC7-Fassung aus der Ausgabe von basisu -stats: die erste Zeile
// gilt der größten Stufe. Es zählt der schwächere Wert von Farbe und Alpha;
// eine eigene Zeile für Alpha druckt basisu nicht, der Fehler im Alpha folgt
// aus RGB und RGBA (MSE_rgba = (3 MSE_rgb + MSE_a) / 4).
const psnrAus = (so) => {
  const rgb = /^BC7 RGB Avg:.*RMS:\s*([\d.]+)\s+PSNR:\s*([\d.]+)/m.exec(so), rgba = /^BC7 RGBA Avg:.*RMS:\s*([\d.]+)/m.exec(so);
  if (!rgb) return null;
  const mseA = rgba ? 4 * Number(rgba[1]) ** 2 - 3 * Number(rgb[1]) ** 2 : 0;
  return mseA > 1e-3 ? Math.min(Number(rgb[2]), 10 * Math.log10(255 ** 2 / mseA)) : Number(rgb[2]);
};
const mb = (n) => (n / 1048576).toFixed(1);
const run = (cmd, a) => new Promise((res, rej) => execFile(cmd, a, { maxBuffer: 1 << 24 }, (err, so, se) => (err ? rej(new Error(`${err.message}\n${so}\n${se}`.slice(0, 600))) : res(so))));
const schreib = (file, buf) => { writeFileSync(`${file}.neu`, buf); renameSync(`${file}.neu`, file); };

const t0 = Date.now();
const inv = bestand(HANGAR);
if (inv.fehler.length) { for (const f of inv.fehler.slice(0, 20)) console.error('FEHLER', f); console.error(`\n${inv.fehler.length} Fehler im Bestand, nichts gebaut\n`); process.exit(1); }
console.log(`Bestand: ${inv.glbs} GLB, ${inv.verweise} Verweise auf ${inv.bilder.size} verschiedene Bilder (${mb([...inv.bilder.values()].reduce((s, b) => s + b.webp, 0))} MB WebP)`);
mkdirSync(ZIEL, { recursive: true });

// --- 1. kodieren, was fehlt oder nach altem Rezept gebaut ist ---------------
const kopfVon = (id) => { const f = join(ZIEL, `${id}.ktx2`); return existsSync(f) ? ktxKopf(readFileSync(f)) : null; };
// HGpsnr auf zwei Stellen ABgerundet: 27,996 dB hieße gerundet „28.00“, und
// verify:hangar-ktx [3] verwürfe die Farbkarte als UASTC ohne Anlass, obwohl
// die Messung unter der Schwelle lag (CodeRabbit auf PR #499, 29.11.2026).
const psnrText = (db) => (Math.floor(db * 100) / 100).toFixed(2);
// Normal-Karten erst ab d3 (RDO); Farbe und Daten aus jedem gültigen Rezept.
// Eine Farbkarte als UASTC (Superkompression 2) gilt nur mit ihrem Anlass als
// aktuell, einem Messwert unter FARBE_UASTC_DB wie in verify:hangar-ktx [3];
// ohne ihn wird sie neu gemessen und gebaut, sonst bliebe das Tor rot und der
// Bau hätte nichts zu tun (CodeRabbit auf PR #500, 29.11.2026). k: ktxKopf
const AB_D3 = BAUTEN.indexOf('d3');
const aktuell = (b, k) => !!k && BAUTEN.includes(k.kv.HGbau) && k.kv.HGart === b.art && Number(k.kv.HGwebp) === b.webp && (b.art !== 'n' || BAUTEN.indexOf(k.kv.HGbau) >= AB_D3)
  && !(b.art === 'c' && k.super === 2 && !uastcBegruendet(k.kv));
let offen = [...inv.bilder].filter(([id, b]) => !aktuell(b, kopfVon(id)));
const schonDa = inv.bilder.size - offen.length;
// --farbe-nachpruefen: dazu jede stehende Farbkarte als ETC1S (Superkompression
// 1), die ein älteres Rezept als d2 gebaut hat; vorher = ihre Schlüssel
const vorher = new Map();
if (NACHPRUEFEN) {
  const ab = BAUTEN.indexOf('d2');
  for (const [id, b] of inv.bilder) {
    if (b.art !== 'c') continue;
    const f = join(ZIEL, `${id}.ktx2`);
    if (!existsSync(f)) continue;
    const k = ktxKopf(readFileSync(f));
    if (k && aktuell(b, k) && k.super === 1 && BAUTEN.indexOf(k.kv.HGbau) < ab) { vorher.set(id, k.kv); offen.push([id, b]); }
  }
}
if (NUR) { const schritt = Math.max(1, Math.floor(offen.length / NUR)); offen = offen.filter((_, i) => i % schritt === 0).slice(0, NUR); }
console.log(`Zwillinge: ${schonDa} stehen, ${offen.length} zu bauen${vorher.size ? `, davon ${vorher.size} stehende Farbkarten nachzuprüfen` : ''}${NUR ? ` (--nur ${NUR})` : ''}`);
let gebaut = 0, fehler = 0, geprueft = 0, alsUastc = 0;
const farbePsnr = [], normalPsnr = [];
if (offen.length) {
  if (!BASISU || !existsSync(BASISU)) { console.error(`\nDer Kodierer fehlt: --basisu <pfad> (oder BASISU) muss auf basisu zeigen${BASISU ? `, ${BASISU} gibt es nicht` : ''}.\n`); process.exit(2); }
  const werk = mkdtempSync(join(tmpdir(), 'hangar-ktx-'));
  const reihe = offen.slice(), t1 = Date.now();
  try {
    await Promise.all(Array.from({ length: ZUGLEICH }, async () => {
      for (let e; (e = reihe.shift());) {
        const fertig = offen.length - reihe.length - 1;
        if (fertig && fertig % 250 === 0) console.log(`  ${fertig} von ${offen.length} nach ${((Date.now() - t1) / 60000).toFixed(1)} min (${alsUastc} Farbkarten als UASTC)`);
        const [id, b] = e, png = join(werk, `${id}.png`), roh = join(werk, `${id}.ktx2`);
        try {
          const webp = b.lies();
          const { width, height } = await sharp(webp).metadata();
          await sharp(webp).png({ compressionLevel: 1 }).toFile(png);
          const kodiere = (rezept, mehr = []) => run(BASISU, ['-ktx2', '-mipmap', '-no_multithreading', ...REZEPT[rezept], ...mehr, '-output_file', roh, png]);
          // Farbkarten (Rezept d2): erst ETC1S mit Messung, die schwachen als UASTC
          let db = null;
          if (b.art === 'c') {
            db = psnrAus(await kodiere('c', ['-stats']));
            if (db == null) throw new Error('basisu -stats nannte keine PSNR der BC7-Fassung');
            geprueft++; farbePsnr.push(db);
            if (db < FARBE_UASTC_DB) await kodiere('cu');
            // nachgeprüft und stark genug: der Zwilling bleibt, wie er ist
            else if (vorher.has(id)) continue;
          } else if (b.art === 'n') {
            const n = psnrAus(await kodiere('n', ['-stats']));
            if (n != null) normalPsnr.push(n);
          } else await kodiere(b.art);
          const k = ktxKopf(readFileSync(roh));
          if (!k || k.breite !== width || k.hoehe !== height || k.stufen < 1) throw new Error(`Ausgabe passt nicht zum Bild (${width} x ${height}, gelesen ${k ? `${k.breite} x ${k.hoehe}, ${k.stufen} Stufen` : 'nichts'})`);
          const uastc = b.art === 'c' && db < FARBE_UASTC_DB;
          if (uastc && k.super !== 2) throw new Error(`UASTC verlangt, Superkompression ${k.super} statt 2`);
          // Ein nachgeprüfter Zwilling behält sein Farbmittel (dasselbe WebP)
          schreib(join(ZIEL, `${id}.ktx2`), ktxMitKv(readFileSync(roh), { HGart: b.art, HGbau: BAU, HGwebp: b.webp, HGmittel: vorher.get(id)?.HGmittel ?? null, HGpsnr: uastc ? psnrText(db) : null }));
          gebaut++; if (uastc) alsUastc++;
        } catch (err) { fehler++; console.error(`FEHLER ${id} (${[...b.in][0]}): ${err.message}`); }
        finally { rmSync(png, { force: true }); rmSync(roh, { force: true }); }
      }
    }));
  } finally { rmSync(werk, { recursive: true, force: true }); }
  console.log(`Kodiert: ${gebaut}, Fehler ${fehler}, ${((Date.now() - t1) / 60000).toFixed(1)} min`);
  if (geprueft) {
    const s = farbePsnr.slice().sort((x, y) => x - y), q = (f) => s[Math.floor(f * (s.length - 1))].toFixed(1);
    console.log(`Farbkarten gemessen: ${geprueft}, ETC1S am BC7-Umwandler 10 % ${q(0.1)} dB, Median ${q(0.5)} dB; unter ${FARBE_UASTC_DB} dB und darum als UASTC gebaut: ${alsUastc}`);
  }
  if (normalPsnr.length) {
    const s = normalPsnr.slice().sort((x, y) => x - y), q = (f) => s[Math.floor(f * (s.length - 1))].toFixed(1);
    console.log(`Normal-Karten gemessen: ${s.length}, am BC7-Umwandler schwächste ${q(0)} dB, 10 % ${q(0.1)} dB, Median ${q(0.5)} dB`);
  }
}

// --- 2. Farbmittel der Grundfarben-Karten im Browser messen -----------------
const ohneMittel = [...inv.bilder].filter(([id, b]) => b.grund && (() => { const k = kopfVon(id); return aktuell(b, k) && !k.kv.HGmittel; })());
let gemessen = 0;
if (ohneMittel.length) {
  const KANDIDATEN = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/opt/pw-browsers/chromium', '/usr/bin/chromium-browser', '/usr/bin/chromium'].filter(Boolean);
  const BROWSER = KANDIDATEN.find((p) => existsSync(p));
  if (!BROWSER) { console.error(`\n${ohneMittel.length} Grundfarben-Karten ohne Farbmittel, und kein Browser zum Messen gefunden: CHROME_PATH setzen.\n`); process.exit(2); }
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ executablePath: BROWSER });
  try {
    const page = await browser.newPage();
    const HOST = 'http://hangar-ktx.localhost';
    await page.route(`${HOST}/**`, (route) => {
      const m = /\/b\/([0-9a-f]{16})$/.exec(new URL(route.request().url()).pathname);
      const b = m && inv.bilder.get(m[1]);
      return b ? route.fulfill({ status: 200, contentType: 'image/webp', body: b.lies() }) : route.fulfill({ status: m ? 404 : 200, contentType: 'text/html', body: '<!doctype html><title>Farbmittel</title>' });
    });
    await page.goto(`${HOST}/`);
    // Wie assets/hangar-viewer.js: embeddedImages() packt mit den Optionen des
    // ImageBitmapLoader aus (premultiplyAlpha none) und ohne Farbumrechnung,
    // imageMean() verkleinert auf 8 × 8 und mittelt linear. Wer dort etwas
    // ändert, ändert es hier mit und baut mit neuem Rezept (BAU).
    const messen = (ids) => page.evaluate(async (liste) => {
      const LIN = Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
      const ctx = (globalThis.hgCtx ??= new OffscreenCanvas(8, 8).getContext('2d', { willReadFrequently: true }));
      const out = [];
      for (const id of liste) {
        let bitmap = null, small = null;
        try {
          const blob = await (await fetch(`/b/${id}`)).blob();
          bitmap = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
          small = await createImageBitmap(bitmap, { resizeWidth: 8, resizeHeight: 8, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
          ctx.clearRect(0, 0, 8, 8);
          ctx.drawImage(small, 0, 0, 8, 8);
          const d = ctx.getImageData(0, 0, 8, 8).data, c = [0, 0, 0];
          for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) c[k] += LIN[d[i + k]];
          out.push(c.map((v) => v / 64));
        } catch (e) { out.push(String(e?.message ?? e)); }
        finally { bitmap?.close(); small?.close(); }
      }
      return out;
    }, ids);
    for (let at = 0; at < ohneMittel.length; at += 200) {
      const teil = ohneMittel.slice(at, at + 200), werte = await messen(teil.map(([id]) => id));
      teil.forEach(([id], i) => {
        const m = werte[i];
        if (!Array.isArray(m) || m.length !== 3 || !m.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) { fehler++; console.error(`FEHLER ${id}: Farbmittel nicht messbar (${String(m).slice(0, 120)})`); return; }
        const f = join(ZIEL, `${id}.ktx2`);
        schreib(f, ktxMitKv(readFileSync(f), { HGmittel: m.join(',') }));
        gemessen++;
      });
    }
  } finally { await browser.close(); }
  console.log(`Farbmittel gemessen: ${gemessen} von ${ohneMittel.length}`);
}

// --- 3. Zwillinge ohne Bild gehen ------------------------------------------
let fort = 0;
if (!NUR) for (const name of readdirSync(ZIEL)) {
  if (name.endsWith('.neu') || (KTX_NAME.test(name) && !inv.bilder.has(name.slice(0, 16)))) { unlinkSync(join(ZIEL, name)); fort++; }
}

// --- Selbstauskunft ---------------------------------------------------------
const stand = { n: [0, 0], c: [0, 0], d: [0, 0] }; let steht = 0, mitMittel = 0, farbeUastc = 0;
for (const [id, b] of inv.bilder) {
  const f = join(ZIEL, `${id}.ktx2`);
  if (!existsSync(f)) continue;
  const buf = readFileSync(f), k = ktxKopf(buf), kv = k?.kv;
  if (!aktuell(b, k)) continue;
  steht++; stand[b.art][0]++; stand[b.art][1] += buf.length;
  if (kv.HGmittel) mitMittel++;
  if (b.art === 'c' && k.super === 2) farbeUastc++;
}
const grund = [...inv.bilder.values()].filter((b) => b.grund).length;
console.log(`\nStand: ${steht} von ${inv.bilder.size} Zwillingen (Rezept ${BAU}), ${mb(stand.n[1] + stand.c[1] + stand.d[1])} MB; Normal ${stand.n[0]} (${mb(stand.n[1])} MB), Farbe ${stand.c[0]} (${mb(stand.c[1])} MB, davon ${farbeUastc} als UASTC), Daten ${stand.d[0]} (${mb(stand.d[1])} MB); Farbmittel ${mitMittel} von ${grund}; ${fort} ohne Bild entfernt; ${((Date.now() - t0) / 60000).toFixed(1)} min`);
if (fehler || (!NUR && (steht !== inv.bilder.size || mitMittel !== grund))) { console.error(`\nNicht vollständig: ${fehler} Fehler, ${inv.bilder.size - steht} Zwillinge fehlen, ${grund - mitMittel} Farbmittel fehlen\n`); process.exit(1); }
