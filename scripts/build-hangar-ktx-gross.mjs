#!/usr/bin/env node
/* ============================================================
   build-hangar-ktx-gross — schärfere Schiffskarten mit 2.048 px bauen
   ------------------------------------------------------------
   Paket Q4 der zweiten Hangar-Leistungsrunde (29.11.2026, Krisz' Ja „Ja,
   alle Schiffe“). Bauweise, Schlüssel und Regeln: scripts/lib/hangar-ktx.mjs
   (Abschnitt „Schärfere Schiffskarten“); verify:hangar-ktx [10] prüft das
   Ergebnis in dist/.

   Die Schiffe tragen ihre Farb- und Leuchtkarten mit höchstens 1.024 px,
   gebaut aus Quellen in halber Kantenlänge (Export mit Stufe mip 1; einige
   große Schiffe mit mip 2 und 512 px). Dieser Bau holt dieselben Quellen in
   der vollen Stufe und legt je Karte eine zweite Fassung mit 2.048 px an der
   längeren Kante ab. Kein GLB und kein WebP ändern sich.

   Drei Schritte, jeder setzt fort, wo der letzte aufhörte (Arbeitsordner
   .cache/hangar-gross/, --arbeit; ergebnis.jsonl hält je Karte den Befund):

     node scripts/build-hangar-ktx-gross.mjs --zuordnen [--nur slug,slug] [--zugleich 3] [--zerlegt slug=<ordner>] [--nochmal]
     node scripts/build-hangar-ktx-gross.mjs --kodieren --basisu <pfad> [--zugleich 6]
     node scripts/build-hangar-ktx-gross.mjs --uebernehmen

   --zuordnen (braucht die Spieldaten: Krisz' PC). Je Schiff und Karte:
     1. Kandidaten aus dem zerlegten Export (.cache/hangar-src/ships-dec/,
        Teil ships von extract-hangar-sources): die Seitendateien der
        Materialien (scene.json → material_sidecar) nennen je Untermaterial
        die direkte Farbtextur und die Farben der Lackschichten
        (layer_manifest). Der Materialname im GLB ist
        <Datei>_mtl_<Name>_0<Index> (blender_material_name „Datei:Name“).
        Dazu die Texturen, die der Bau aus tex-m1 anhängt (extras
        diffuse_tex/spec_tex des Rohexports).
     2. Jeder Kandidat wird auf die Größe der Karte gebracht und je Kanal
        angepasst, gleich oder affin in sRGB (so tönt der Export die
        Lackschichten; an Gladius und Cutlass 45 bis 56 dB), gewichtet mit
        dem Alpha der Karte (WebP verwirft die Farbe unter Alpha 0). Der
        beste muss MIN_PASS treffen und eine feste Farbe je Kanal um
        MIN_UEBER_FLACH dB schlagen: eine fast einfarbige Karte gewinnt mit
        2.048 px nichts (Befund flach).
     3. Die volle Stufe der Quelle (starbreaker dds decode --mip 0, gut eine
        Sekunde je Datei), mit derselben Anpassung auf die doppelte Kante
        gerechnet. Verkleinert muss sie die Karte wieder mit GROSS_MIN_DB
        treffen (vormultipliziert); feine Schrift der Decals liegt bei 27
        bis 30 dB, darunter weicht etwas ab (Befund voll-passt-nicht). Trägt
        die Karte Alpha, muss das der Fassung (aus der Quelle, wenn sie eines
        hat) ihres mit GROSS_ALPHA_DB treffen (Befund alpha-passt-nicht).
     Befunde: ok, kante (die Karte hat nicht 1.024 bzw. 512 px), ohne-quelle,
     lesefehler (kein Treffer, aber ein Kandidat war nicht lesbar), flach,
     dekodieren, quelle-klein, voll-passt-nicht, alpha-passt-nicht, fehler.
     Ein neuer Lauf versucht dekodieren, lesefehler und fehler wieder (Frist,
     Lesefehler) und jede ok-Karte ohne PNG; die übrigen Befunde hängen an
     den Daten und bleiben, bis --nochmal sie neu prüft (etwa nach einem
     neuen --zerlegt). Ein ok gilt für die Karte, jeder andere Befund nur für
     das Schiff, das sie geprüft hat: Trägt ein zweites Schiff dieselbe
     Karte, sucht es mit seinen eigenen Kandidaten (Review von #510).

   --zerlegt slug=<ordner>: ein Schiff, das ships-dec nicht kennt, aus einem
   eigenen zerlegten Export (am 29.11.2026 die Polaris: ihr Paket fehlte
   in ships-dec/index.json; starbreaker entity export --materials all
   --mip 0 ohne Bündeln, ein Paket unter <ordner>/Packages/).

   --kodieren: jede Karte mit Befund ok nach dem Farbrezept der Zwillinge
   (build-hangar-ktx.mjs: ETC1S q128 -mip_srgb, unter FARBE_UASTC_DB als
   UASTC mit RDO und HGpsnr), Schlüssel HGart c, HGbau BAU, HGabgleich.
   basisu wie dort (1.16.3, die Linux-Fassung aus npm; die Windows-Fassung
   mit Debug-Laufzeit meldete am 29.11.2026 bei etwa jeder siebten Karte
   „CRC check failed“).

   --uebernehmen: legt jede kodierte Fassung, deren Karte ein Schiff unter
   public/hangar/ships/ jetzt als Farbe trägt, nach public/hangar/ktx-gross/,
   schreibt die Liste public/hangar/ktx-gross.json und räumt Fassungen weg,
   deren Karte kein Schiff mehr trägt oder deren neuer Befund sie verwirft.
   Kennt der Arbeitsordner eine Karte nicht (kein Befund, nicht kodiert,
   etwa nach einem Teilbau mit --nur in einem neuen Ordner, oder ein
   verwerfender Befund nur von einem Teil der Schiffe, die sie tragen),
   bleibt ihre Fassung in public/, solange sie zur Karte passt (Review von
   #510: vorher räumte ein Teilbau die Fassungen aller übrigen Schiffe
   weg). Verworfen ist eine Karte erst, wenn jedes Schiff, das sie trägt,
   sie endgültig verwirft. Nach jedem Neubau eines Schiffs
   gehören --zuordnen (setzt fort: neue Karten), --kodieren und
   --uebernehmen dazu, sonst meldet verify:hangar-ktx [10] Zombies oder
   reißt die Klinke der Abdeckung.

   Werkzeuge außerhalb des Projekts: starbreaker (SC_STARBREAKER) mit der
   Data.p4k (SC_P4K), wie extract-hangar-sources; basisu (--basisu oder
   BASISU).
   ============================================================ */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync, appendFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { BAU, BAUTEN, FARBE_UASTC_DB, GROSS_ALPHA_DB, GROSS_MIN_DB, KTX_GROSS_KANTE, KTX_GROSS_LISTE, KTX_GROSS_ORDNER, KTX_NAME, bestand, alphaDb, ktxKopf, ktxMitKv, psnrWert, uastcBegruendet } from './lib/hangar-ktx.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '..', '..');
const HANGAR = join(ROOT, 'public', 'hangar');
const argv = process.argv.slice(2);
const flag = (n, d) => {
  if (!argv.includes(n)) return d;
  const v = argv[argv.indexOf(n) + 1];
  if (v === undefined || v === '' || v.startsWith('--')) { console.error(`\n${n}: der Wert fehlt\n`); process.exit(2); }
  return v;
};
const SCHRITT = ['--zuordnen', '--kodieren', '--uebernehmen'].filter((s) => argv.includes(s));
if (SCHRITT.length !== 1) { console.error('\nGenau einen Schritt angeben: --zuordnen, --kodieren oder --uebernehmen (Kopf des Skripts)\n'); process.exit(2); }
const SRC = resolve(flag('--quelle', join(ROOT, '.cache', 'hangar-src')));
const TEXM1 = resolve(flag('--texm1', join(SRC, 'tex-m1')));
const AUS = resolve(flag('--arbeit', join(ROOT, '.cache', 'hangar-gross')));
const SB = process.env.SC_STARBREAKER ?? 'G:/Projects/games/Star Citizen/tools/starbreaker-cli/starbreaker.exe';
const P4K = process.env.SC_P4K ?? 'F:/Games/Star Citizen/StarCitizen/LIVE/Data.p4k';
const BASISU = flag('--basisu', process.env.BASISU);
const NUR = flag('--nur', '') ? flag('--nur', '').split(',') : null;
const ZUGLEICH = Number(flag('--zugleich', SCHRITT[0] === '--kodieren' ? '6' : '3'));
if (!Number.isInteger(ZUGLEICH) || ZUGLEICH < 1) { console.error('\n--zugleich erwartet eine ganze Zahl ab 1\n'); process.exit(2); }
// Befunde, die ein neuer Lauf ohnehin wieder versucht (Frist, Lesefehler; Review von #510)
const VORUEBERGEHEND = new Set(['dekodieren', 'lesefehler', 'fehler']);
const NOCHMAL = argv.includes('--nochmal');
const ZERLEGT = new Map();
for (let i = 0; i < argv.length; i++) if (argv[i] === '--zerlegt') {
  const m = /^([a-z0-9-]+)=(.+)$/.exec(argv[i + 1] ?? '');
  if (!m) { console.error('\n--zerlegt erwartet slug=<ordner>\n'); process.exit(2); }
  ZERLEGT.set(m[1], resolve(m[2]));
}

// Schwellen (Probe an Gladius und Cutlass, 29.11.2026)
const MIN_PASS = 32;          // dB: die angepasste Quelle trifft die Karte
const MIN_UEBER_FLACH = 6;    // dB über einer festen Farbe je Kanal
const KANTE = KTX_GROSS_KANTE;

for (const d of ['png', 'mip0', 'ktx']) mkdirSync(join(AUS, d), { recursive: true });
const ERG = join(AUS, 'ergebnis.jsonl');
const mb = (n) => (n / 1048576).toFixed(1);
const run = (cmd, a, timeout = 600000) => new Promise((res, rej) => execFile(cmd, a, { maxBuffer: 1 << 24, timeout }, (e, so, se) => (e ? rej(new Error(`${e.message}\n${se}`.slice(0, 400))) : res(so))));
const schreib = (file, buf) => { writeFileSync(`${file}.neu`, buf); renameSync(`${file}.neu`, file); };
const psnrText = (db) => (Math.floor(db * 100) / 100).toFixed(2);
const glbJson = (f) => { const fd = openSync(f, 'r'); try { const h = Buffer.alloc(20); readSync(fd, h, 0, 20, 0); const jl = h.readUInt32LE(12), jb = Buffer.alloc(jl); readSync(fd, jb, 0, jl, 20); return JSON.parse(jb.toString('utf8')); } finally { closeSync(fd); } };
const texSrc = (js, ti) => { if (ti == null) return null; const t = js.textures?.[ti]; return t?.extensions?.EXT_texture_webp?.source ?? t?.source ?? null; };
const ddsVonPng = (p) => p.replace(/\\/g, '/').replace(/^data\//i, '').replace(/_tex\d\.png$/i, '.dds');
const ddsVonTif = (p) => p.replace(/\\/g, '/').replace(/^data\//i, '').replace(/\.(tif|png|dds)$/i, '.dds');
const sha = (s) => createHash('sha1').update(s.toLowerCase()).digest('hex').slice(0, 16);
// PSNR, vormultipliziert mit dem Alpha der Referenz (WebP verwirft die Farbe unter Alpha 0)
const psnrPm = (a, b, ref) => { let se = 0, n = 0; for (let i = 0; i < ref.length; i += 4) { const al = ref[i + 3] / 255; for (let k = 0; k < 3; k++) { const d = (a[i + k] - b[i + k]) * al; se += d * d; } n += 3; } return n ? Math.round(10 * Math.log10(65025 / Math.max(se / n, 1e-9)) * 100) / 100 : 0; };
const anwenden = (S, par) => { const Y = Buffer.from(S); for (let i = 0; i < S.length; i += 4) for (let c = 0; c < 3; c++) { const [a, b] = par[c]; Y[i + c] = Math.max(0, Math.min(255, Math.round(a * S[i + c] + b))); } return Y; };
// Anpassung je Kanal (gewichtet mit dem Alpha der Karte): gleich oder affin
function anpassen(S, X) {
  const fest = [0, 1, 2].map((c) => { let sw = 0, sy = 0; for (let i = 0; i < X.length; i += 4) { const w = X[i + 3] / 255; sw += w; sy += w * X[i + c]; } return [0, sw ? sy / sw : 0]; });
  const psnrFest = psnrPm(anwenden(S, fest), X, X);
  let best = null;
  for (const weg of ['gleich', 'affin']) {
    const par = [];
    for (let c = 0; c < 3; c++) {
      let a = 1, b = 0;
      if (weg === 'affin') {
        let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
        for (let i = 0; i < X.length; i += 4) { const w = X[i + 3] / 255; if (!w) continue; const s = S[i + c], x = X[i + c]; sw += w; sx += w * s; sy += w * x; sxx += w * s * s; sxy += w * s * x; }
        const d = sw * sxx - sx * sx; a = d > 1e-6 ? (sw * sxy - sx * sy) / d : 0; b = sw ? (sy - a * sx) / sw : 0;
      }
      par.push([a, b]);
    }
    const p = psnrPm(anwenden(S, par), X, X);
    if (!best || p > best.psnr) best = { weg, par, psnr: p };
  }
  best.psnrFest = psnrFest;
  return best;
}
const rgbaAuf = (img, w, h) => sharp(img).resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer();

// --- Befunde bisher (jeder Schritt setzt fort) ---
const erg = new Map();
// je Karte und Schiff der letzte Befund: die Kandidaten baut jedes Schiff aus seinen eigenen Materialien
const geprueft = new Map(), je = (r) => `${r.id} ${r.slug}`;
if (existsSync(ERG)) for (const l of readFileSync(ERG, 'utf8').split('\n')) if (l.trim()) { const r = JSON.parse(l); erg.set(r.id, r); geprueft.set(je(r), r.status); }
const notiere = (r) => { erg.set(r.id, r); geprueft.set(je(r), r.status); appendFileSync(ERG, JSON.stringify(r) + '\n'); };
const t0 = Date.now();

if (SCHRITT[0] === '--zuordnen') {
  for (const [w, p] of [['starbreaker', SB], ['Data.p4k', P4K], ['ships-dec', join(SRC, 'ships-dec', 'index.json')]]) if (!existsSync(p)) { console.error(`\n${w} fehlt: ${p} (Kopf des Skripts)\n`); process.exit(1); }
  const decIndex = JSON.parse(readFileSync(join(SRC, 'ships-dec', 'index.json'), 'utf8'));
  const ships = NUR ?? readdirSync(join(HANGAR, 'ships')).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)).sort();
  let neu = 0;
  for (const slug of ships) {
    const fShip = join(HANGAR, 'ships', `${slug}.glb`);
    if (!existsSync(fShip)) { console.log(`! ${slug}: keine Schiffsdatei`); continue; }
    const js = glbJson(fShip);
    const side = existsSync(join(SRC, 'ships', `${slug}.json`)) ? JSON.parse(readFileSync(join(SRC, 'ships', `${slug}.json`), 'utf8')) : {};
    const mip = side.mip ?? 1;
    // Seitendateien der Materialien aus dem Paket (scene.json, rekursiv)
    let decRoot = join(SRC, 'ships-dec'), pkg = decIndex[slug]?.package;
    if (!pkg && ZERLEGT.has(slug)) {
      decRoot = ZERLEGT.get(slug);
      const pk = existsSync(join(decRoot, 'Packages')) ? readdirSync(join(decRoot, 'Packages')) : [];
      if (pk.length !== 1) { console.log(`! ${slug}: ${decRoot}/Packages trägt ${pk.length} Pakete, erwartet eines`); continue; }
      pkg = pk[0];
    }
    const seiten = new Set();
    if (pkg && existsSync(join(decRoot, 'Packages', pkg, 'scene.json'))) {
      const walk = (o) => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'material_sidecar' && typeof v === 'string') seiten.add(v); else walk(v); } };
      walk(JSON.parse(readFileSync(join(decRoot, 'Packages', pkg, 'scene.json'), 'utf8')));
    } else console.log(`! ${slug}: kein zerlegtes Paket (ships-dec/index.json oder --zerlegt), nur die Texturen aus tex-m1`);
    const kand = new Map();   // Materialname (klein) -> [{ png, dds, art }]
    const add = (key, c) => { const k = key.toLowerCase(); const l = kand.get(k) ?? kand.set(k, []).get(k); if (!l.some((x) => x.dds === c.dds)) l.push(c); };
    for (const s of seiten) {
      const f = join(decRoot, s);
      if (!existsSync(f)) continue;
      let sj; try { sj = JSON.parse(readFileSync(f, 'utf8')); } catch { continue; }
      for (const m of sj.submaterials ?? []) {
        const bn = String(m.blender_material_name ?? ''), i = m.index;
        const [file, name] = bn.includes(':') ? [bn.slice(0, bn.indexOf(':')), bn.slice(bn.indexOf(':') + 1)] : [bn, m.submaterial_name];
        const keys = new Set([`${file}_mtl_${name}_0${i}`, `${file}_mtl_${name}_${String(i).padStart(2, '0')}`, `${file}_mtl_${name}_${String(i).padStart(3, '0')}`, `${file}_mtl_${name}_${i}`]);
        const cs = [];
        for (const t of m.direct_textures ?? []) if (t?.role === 'diffuse' && t.export_path) cs.push({ png: join(decRoot, t.export_path), dds: t.source_path ? ddsVonTif(t.source_path) : ddsVonPng(t.export_path), art: 'direkt' });
        for (const l of m.layer_manifest ?? []) if (l?.diffuse_export_path) cs.push({ png: join(decRoot, l.diffuse_export_path), dds: ddsVonPng(l.diffuse_export_path), art: `schicht${l.index ?? ''}` });
        for (const k of keys) for (const c of cs) add(k, c);
      }
    }
    // Rohexport: diffuse_tex / spec_tex (Karten, die der Bau aus tex-m1 anhängt)
    const fRoh = join(SRC, 'ships', `${slug}.glb`);
    if (existsSync(fRoh)) for (const m of glbJson(fRoh).materials ?? []) {
      const x = m.extras || {};
      for (const p of [x.diffuse_tex, x.spec_tex]) if (p) { const rel = p.replace(/\\/g, '/').replace(/^data\//i, '').replace(/\.(tif|dds)$/i, '.png').toLowerCase(); add(m.name, { png: join(TEXM1, rel), dds: ddsVonTif(p), art: 'roh' }); }
    }
    // Farb- und Leuchtkarten dieses Schiffs
    const karten = new Map();
    for (const m of js.materials ?? []) for (const [slot, ti] of [['farbe', m.pbrMetallicRoughness?.baseColorTexture?.index], ['leucht', m.emissiveTexture?.index]]) {
      const s = texSrc(js, ti); if (s == null) continue;
      const id = (js.images[s].uri || '').match(/([0-9a-f]{16})\.webp$/)?.[1]; if (!id) continue;
      const k = karten.get(id) ?? karten.set(id, { mats: new Set(), slots: new Set() }).get(id);
      k.mats.add(m.name); k.slots.add(slot);
    }
    let schiffNeu = 0;
    const offen = [];
    for (const [id, k] of karten) {
      // ok mit PNG gilt für jedes Schiff; ein anderer Befund nur für das, das ihn fand
      if (erg.get(id)?.status === 'ok' && existsSync(join(AUS, 'png', `${id}.png`))) continue;
      const hier = geprueft.get(je({ id, slug }));
      if (hier && hier !== 'ok' && !NOCHMAL && !VORUEBERGEHEND.has(hier)) continue;
      offen.push([id, k]);
    }
    const arbeite = async ([id, k]) => {
      const xf = join(HANGAR, 'tex', `${id}.webp`);
      const xm = await sharp(xf).metadata();
      const kante = Math.max(xm.width, xm.height);
      const rec = { id, slug, w: xm.width, h: xm.height, mats: [...k.mats].slice(0, 3), slots: [...k.slots] };
      if (!(kante === 1024 || (mip >= 2 && kante === 512))) { if (kante >= 512) notiere({ ...rec, status: 'kante', kante }); return; }
      const X = await sharp(xf).ensureAlpha().raw().toBuffer();
      let alphaX = false; for (let i = 3; i < X.length; i += 4) if (X[i] < 255) { alphaX = true; break; }
      const cs = []; for (const m of k.mats) for (const c of kand.get(m.toLowerCase()) ?? []) if (!cs.some((x) => x.dds === c.dds)) cs.push(c);
      let best = null, unlesbar = 0;
      for (const c of cs) {
        // fehlt die Datei, ist sie kein Kandidat; jeder andere Fehler (Zugriff) zählt als unlesbar
        try { statSync(c.png); } catch (e) { if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') unlesbar++; continue; }
        try { const fit = anpassen(await rgbaAuf(c.png, xm.width, xm.height), X); if (!best || fit.psnr > best.psnr) best = { ...c, ...fit }; } catch { unlesbar++; }
      }
      // ohne Treffer, aber ein Kandidat nicht lesbar: kein Befund über die Daten, der nächste Lauf versucht es wieder
      if (!best || best.psnr < MIN_PASS) { notiere({ ...rec, status: unlesbar ? 'lesefehler' : 'ohne-quelle', kandidaten: cs.length, unlesbar, bestePsnr: best?.psnr ?? null, art: best?.art }); return; }
      if (best.psnr - best.psnrFest < MIN_UEBER_FLACH) { notiere({ ...rec, status: 'flach', psnr: best.psnr, psnrFest: best.psnrFest }); return; }
      // volle Stufe: die Quelle selbst, wenn sie schon die Zielkante trägt, sonst mip 0
      const W = xm.width * (KANTE / kante), H = xm.height * (KANTE / kante);
      const pm = await sharp(best.png).metadata();
      let voll = best.png;
      if (Math.max(pm.width, pm.height) < KANTE) {
        voll = join(AUS, 'mip0', `${sha(best.dds)}.png`);
        if (!existsSync(voll)) {
          try { await run(SB, ['dds', 'decode', `Data/${best.dds}`, voll, '--mip', '0', '--p4k', P4K], 240000); } catch (e) { notiere({ ...rec, status: 'dekodieren', fehler: e.message.split('\n')[0].slice(0, 160), dds: best.dds }); return; }
        }
      }
      const vm = await sharp(voll).metadata();
      if (Math.max(vm.width, vm.height) < KANTE) { notiere({ ...rec, status: 'quelle-klein', quelle: [vm.width, vm.height] }); return; }
      const Y = anwenden(await rgbaAuf(voll, W, H), best.par);
      // Alpha: das der Quelle, wenn sie eines trägt, sonst das der Karte, hochgerechnet
      if (alphaX && !vm.hasAlpha) {
        const A = await sharp(X, { raw: { width: xm.width, height: xm.height, channels: 4 } }).extractChannel(3).resize(W, H, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer();
        for (let i = 0; i < W * H; i++) Y[i * 4 + 3] = A[i];
      }
      const out = sharp(Y, { raw: { width: W, height: H, channels: 4 } });
      const png = alphaX ? await out.png({ compressionLevel: 6 }).toBuffer() : await out.removeAlpha().png({ compressionLevel: 6 }).toBuffer();
      const klein = await rgbaAuf(png, xm.width, xm.height);
      const p0 = psnrPm(klein, X, X), a0 = alphaX ? alphaDb(klein, X) : 99;
      if (p0 < GROSS_MIN_DB) { notiere({ ...rec, status: 'voll-passt-nicht', psnr: best.psnr, psnr0: p0, art: best.art, weg: best.weg }); return; }
      // die Farbe zählt unter dem Alpha der Karte: ein eigenes, anderes Alpha der Quelle fiele erst hier auf
      if (a0 < GROSS_ALPHA_DB) { notiere({ ...rec, status: 'alpha-passt-nicht', psnr0: p0, alpha0: a0, art: best.art, alphaQuelle: !!vm.hasAlpha }); return; }
      schreib(join(AUS, 'png', `${id}.png`), png);
      notiere({ ...rec, status: 'ok', kante: Math.max(W, H), art: best.art, weg: best.weg, psnrFest: best.psnrFest, par: best.par.map(([a, b]) => [Math.round(a * 1e4) / 1e4, Math.round(b * 100) / 100]), psnr: best.psnr, psnr0: p0, alpha: alphaX, alpha0: a0, quelleVoll: [vm.width, vm.height], dds: best.dds });
      schiffNeu++;
    };
    const reihe = offen.slice();
    await Promise.all(Array.from({ length: ZUGLEICH }, async () => { for (let e; (e = reihe.shift());) { try { await arbeite(e); } catch (err) { notiere({ id: e[0], slug, status: 'fehler', fehler: String(err.message).slice(0, 200) }); } } }));
    neu += schiffNeu;
    console.log(`${slug}: ${karten.size} Karten, ${offen.length} offen, ${schiffNeu} neu mit ${KANTE} px; Seitendateien ${seiten.size}, Materialien mit Quelle ${kand.size}  [${((Date.now() - t0) / 60000).toFixed(1)} min]`);
  }
  const st = {}; for (const r of erg.values()) st[r.status] = (st[r.status] || 0) + 1;
  console.log(`Stand: ${JSON.stringify(st)}; neu in diesem Lauf ${neu}`);
} else if (SCHRITT[0] === '--kodieren') {
  if (!BASISU || !existsSync(BASISU)) { console.error(`\nbasisu fehlt (--basisu <pfad> oder BASISU): ${BASISU ?? '-'}\n`); process.exit(1); }
  const REZEPT = { c: ['-q', '128', '-mip_srgb'], cu: ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '1', '-ktx2_zstandard_level', '19', '-mip_srgb'] };
  // wie build-hangar-ktx: PSNR der BC7-Fassung, der schwächere Wert von Farbe und Alpha
  const psnrAus = (so) => {
    const rgb = /^BC7 RGB Avg:.*RMS:\s*([\d.]+)\s+PSNR:\s*([\d.]+)/m.exec(so), rgba = /^BC7 RGBA Avg:.*RMS:\s*([\d.]+)/m.exec(so);
    if (!rgb) return null;
    const mseA = rgba ? 4 * Number(rgba[1]) ** 2 - 3 * Number(rgb[1]) ** 2 : 0;
    return mseA > 1e-3 ? Math.min(Number(rgb[2]), 10 * Math.log10(255 ** 2 / mseA)) : Number(rgb[2]);
  };
  const ids = [...erg.values()].filter((r) => r.status === 'ok' && existsSync(join(AUS, 'png', `${r.id}.png`))).map((r) => r.id);
  const offen = ids.filter((id) => {
    const f = join(AUS, 'ktx', `${id}.ktx2`);
    if (!existsSync(f)) return true;
    const k = ktxKopf(readFileSync(f));
    return !k || k.kv.HGbau !== BAU || !k.kv.HGabgleich || statSync(f).mtimeMs < statSync(join(AUS, 'png', `${id}.png`)).mtimeMs;
  });
  console.log(`Kodieren: ${ids.length} Karten, ${offen.length} offen`);
  let fertig = 0, uastc = 0, fehler = 0; const ps = [];
  const reihe = offen.slice();
  await Promise.all(Array.from({ length: ZUGLEICH }, async () => {
    for (let id; (id = reihe.shift());) {
      const png = join(AUS, 'png', `${id}.png`), roh = join(AUS, 'ktx', `${id}.roh.ktx2`);
      try {
        const kod = (r, mehr = []) => run(BASISU, ['-ktx2', '-mipmap', '-no_multithreading', ...REZEPT[r], ...mehr, '-output_file', roh, png]);
        const db = psnrAus(await kod('c', ['-stats']));
        if (db == null) throw new Error('keine PSNR in der Ausgabe von basisu -stats');
        ps.push(db);
        const u = db < FARBE_UASTC_DB;
        if (u) await kod('cu');
        const { width, height } = await sharp(png).metadata();
        const k = ktxKopf(readFileSync(roh));
        if (!k || k.breite !== width || k.hoehe !== height) throw new Error('die Ausgabe hat nicht die Größe des PNG');
        schreib(join(AUS, 'ktx', `${id}.ktx2`), ktxMitKv(readFileSync(roh), { HGart: 'c', HGbau: BAU, HGpsnr: u ? psnrText(db) : null, HGabgleich: psnrText(erg.get(id).psnr0) }));
        fertig++; if (u) uastc++;
        if (fertig % 50 === 0) console.log(`  ${fertig} von ${offen.length} nach ${((Date.now() - t0) / 60000).toFixed(1)} min (${uastc} als UASTC)`);
      } catch (e) { fehler++; console.log(`FEHLER ${id}: ${String(e.message).slice(0, 200)}`); }
      finally { rmSync(roh, { force: true }); }
    }
  }));
  const s = ps.sort((a, b) => a - b), q = (f) => (s.length ? s[Math.floor(f * (s.length - 1))].toFixed(1) : '-');
  let bytes = 0; for (const id of ids) { const f = join(AUS, 'ktx', `${id}.ktx2`); if (existsSync(f)) bytes += statSync(f).size; }
  console.log(`Kodiert ${fertig}, Fehler ${fehler}, UASTC ${uastc}; ETC1S 10 % ${q(0.1)} dB, Median ${q(0.5)} dB; alle ${ids.length} zusammen ${mb(bytes)} MB; ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  if (fehler) process.exitCode = 1;
} else {
  // --uebernehmen: nach public/hangar/ktx-gross/, nur was ein Schiff jetzt trägt
  const inv = bestand(HANGAR);
  if (inv.fehler.length) { for (const f of inv.fehler.slice(0, 20)) console.error('FEHLER', f); console.error(`\n${inv.fehler.length} Fehler im Bestand, nichts übernommen\n`); process.exit(1); }
  const ZIEL = join(HANGAR, KTX_GROSS_ORDNER);
  mkdirSync(ZIEL, { recursive: true });
  const nehmen = [], grund = {};
  const nicht = (w) => { grund[w] = (grund[w] || 0) + 1; };
  const passt = (k, m, ab) => !!k && BAUTEN.includes(k.kv.HGbau) && k.kv.HGart === 'c' && Math.max(k.breite, k.hoehe) === KANTE && k.breite * m.height === k.hoehe * m.width
    && !(k.super === 2 && !uastcBegruendet(k.kv)) && Number.isFinite(ab) && ab >= GROSS_MIN_DB;
  // Weiß der Arbeitsordner zu einer Karte nichts (kein Befund, nicht kodiert:
  // etwa ein Teilbau mit --nur in einem neuen Ordner; ein verwerfender Befund
  // fehlt für eines der Schiffe, die sie tragen), bleibt ihre Fassung in
  // public/, wenn sie noch passt. Weggeräumt wird nur, was kein Schiff mehr
  // trägt oder jedes tragende Schiff endgültig verwirft (Review von #510).
  let behalten = 0;
  const alte = (id, m) => {
    const f = join(ZIEL, `${id}.ktx2`);
    if (!existsSync(f)) return null;
    const buf = readFileSync(f), k = ktxKopf(buf);
    return passt(k, m, k ? psnrWert(k.kv.HGabgleich) : null) ? buf : null;
  };
  for (const [id, b] of inv.bilder) {
    if (b.art !== 'c' || ![...b.in].some((f) => f.startsWith('ships/'))) continue;
    const r = erg.get(id), f = join(AUS, 'ktx', `${id}.ktx2`);
    const m = await sharp(b.lies()).metadata(), e = Math.max(m.width, m.height);
    if (e !== 1024 && e !== 512) { nicht(`Karte mit ${e < 512 ? 'unter 512' : e} px`); continue; }
    // ein anderer Befund als ok gilt nur dem Schiff, das ihn fand (wie in
    // --zuordnen): trägt ein Schiff die Karte, das hier nicht oder nur
    // vorübergehend gescheitert geprüft ist, ist sie unbekannt (cubic zu #510)
    const ungeprueft = () => [...b.in].some((g) => { const s = /^ships\/([^/]+)\.glb$/.exec(g)?.[1]; const h = s && geprueft.get(je({ id, slug: s })); return s && (!h || VORUEBERGEHEND.has(h)); });
    if (!r || (r.status === 'ok' ? !existsSync(f) : ungeprueft())) {
      const alt = alte(id, m);
      if (alt) { nehmen.push([id, alt]); behalten++; continue; }
      nicht(!r ? 'ohne Befund (erst --zuordnen)' : r.status === 'ok' ? 'nicht kodiert (erst --kodieren)' : r.status); continue;
    }
    if (r.status !== 'ok') { nicht(r.status); continue; }
    const buf = readFileSync(f), k = ktxKopf(buf);
    const ab = Number(r.psnr0);
    if (!passt(k, m, ab)) { nicht('Fassung passt nicht zur Karte (neu --zuordnen und --kodieren)'); continue; }
    const neu = ktxMitKv(buf, { HGabgleich: psnrText(ab) });
    if (!Number.isFinite(psnrWert(ktxKopf(neu).kv.HGabgleich))) { nicht('HGabgleich unlesbar'); continue; }
    nehmen.push([id, neu]);
  }
  nehmen.sort(([a], [b]) => (a < b ? -1 : 1));
  const lSet = new Set(nehmen.map(([id]) => id));
  let geschrieben = 0, gleich = 0, weg = 0, bytes = 0;
  for (const [id, buf] of nehmen) {
    const f = join(ZIEL, `${id}.ktx2`);
    bytes += buf.length;
    if (existsSync(f) && readFileSync(f).equals(buf)) { gleich++; continue; }
    schreib(f, buf); geschrieben++;
  }
  for (const n of readdirSync(ZIEL)) if (!KTX_NAME.test(n) || !lSet.has(n.slice(0, 16))) { rmSync(join(ZIEL, n), { force: true }); weg++; }
  const liste = JSON.stringify({ kante: KANTE, ids: nehmen.map(([id]) => id) }) + '\n';
  const fl = join(HANGAR, KTX_GROSS_LISTE);
  if (!existsSync(fl) || readFileSync(fl, 'utf8') !== liste) schreib(fl, liste);
  console.log(`Übernommen: ${nehmen.length} Fassungen (${geschrieben} neu geschrieben, ${gleich} unverändert, davon ${behalten} ohne Eintrag im Arbeitsordner behalten, ${weg} weggeräumt), ${mb(bytes)} MB in public/hangar/${KTX_GROSS_ORDNER}/`);
  console.log(`Farbkarten der Schiffe ohne Fassung: ${Object.entries(grund).sort((a, b) => b[1] - a[1]).map(([w, n]) => `${w} ${n}`).join(', ') || 'keine'}`);
}
console.log(`fertig in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
