// Items in 3D: lädt die gebackenen Dateien (m/, t/) und die Vorschaubilder
// der Item-Karten (b<Fassung>/, aus bilder.jsonl von bilder.mjs) in den
// R2-Speicher.
//
//   node scripts/item3d/upload.mjs <out> --env <r2.env> [--bucket versebase-items] [--parallel 12] [--dry] [--ziel-bestaetigen]
//
// r2.env (bleibt auf dem PC, nie ins Repo): R2_KEY_ID=…, R2_SECRET=…, R2_ENDPOINT=https://<konto>.r2.cloudflarestorage.com
// Alle Dateinamen enthalten ihren Inhalt als Kennung, darum dürfen Browser sie
// für immer zwischenspeichern. Schon hochgeladene stehen in <out>/hochgeladen.txt;
// zu welchem Ziel (Bucket und Endpunkt, dieser nur als Kennung) die Liste
// gehört, steht in <out>/hochgeladen.ziel. Ein anderes Ziel wird abgelehnt,
// statt fremde Nachweise zu übernehmen; manifest.mjs prüft Bucket und
// Endpunkt. Eine alte hochgeladen.txt ohne Zielvermerk wird nur mit
// --ziel-bestaetigen dem aktuellen Ziel zugeordnet.
import { readFileSync, existsSync, appendFileSync, statSync, writeFileSync, linkSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, createHmac } from 'node:crypto';

const argv = process.argv.slice(2);
const flag = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const schalter = (k) => { const i = argv.indexOf(k); if (i < 0) return false; argv.splice(i, 1); return true; };
const DRY = schalter('--dry'), BESTAETIGT = schalter('--ziel-bestaetigen');
const ENV = flag('--env', null), BUCKET = flag('--bucket', 'versebase-items'), PAR = Number(flag('--parallel', 12));
const [OUT] = argv;
if (!OUT || !ENV) { console.error('Aufruf: node scripts/item3d/upload.mjs <out> --env <r2.env>'); process.exit(2); }
// ohne Arbeiter bliebe alles liegen, und der Lauf meldete trotzdem Erfolg
if (!Number.isInteger(PAR) || PAR < 1) { console.error(`--parallel braucht eine ganze Zahl ab 1 (ist ${process.argv[process.argv.indexOf('--parallel') + 1]})`); process.exit(2); }
const env = Object.fromEntries(readFileSync(ENV, 'utf8').split(/\r?\n/).map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, '')]));
for (const k of ['R2_KEY_ID', 'R2_SECRET', 'R2_ENDPOINT']) if (!env[k]) { console.error(`${k} fehlt in ${ENV}`); process.exit(2); }
const endpoint = new URL(env.R2_ENDPOINT);
if (endpoint.protocol !== 'https:') { console.error(`R2_ENDPOINT muss https sein (ist ${endpoint.protocol})`); process.exit(2); }

const hex = (b) => createHash('sha256').update(b).digest('hex');
const hmac = (k, s) => createHmac('sha256', k).update(s).digest();
async function put(key, body, type) {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const day = amzDate.slice(0, 8);
  const path = `/${BUCKET}/${key.split('/').map(encodeURIComponent).join('/')}`;
  const payload = hex(body);
  const headers = {
    'cache-control': 'public, max-age=31536000, immutable',
    'content-type': type,
    host: endpoint.host,
    'x-amz-content-sha256': payload,
    'x-amz-date': amzDate,
  };
  const names = Object.keys(headers).sort();
  const canon = ['PUT', path, '', ...names.map((n) => `${n}:${headers[n]}`), '', names.join(';'), payload].join('\n');
  const scope = `${day}/auto/s3/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, hex(canon)].join('\n');
  const kSign = hmac(hmac(hmac(hmac(`AWS4${env.R2_SECRET}`, day), 'auto'), 's3'), 'aws4_request');
  const sig = createHmac('sha256', kSign).update(toSign).digest('hex');
  const auth = `AWS4-HMAC-SHA256 Credential=${env.R2_KEY_ID}/${scope}, SignedHeaders=${names.join(';')}, Signature=${sig}`;
  // Weiterleitungen nicht folgen: der signierte Inhalt geht nur an den Endpunkt
  const res = await fetch(`${endpoint.origin}${path}`, { method: 'PUT', headers: { ...headers, authorization: auth }, body, redirect: 'error' });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
}

const doneFile = join(OUT, 'hochgeladen.txt');
const zielFile = join(OUT, 'hochgeladen.ziel');
const ZIEL = { bucket: BUCKET, endpunkt: hex(endpoint.host).slice(0, 12) };
const zielPruefen = () => {
  const alt = JSON.parse(readFileSync(zielFile, 'utf8'));
  if (alt.bucket !== ZIEL.bucket || alt.endpunkt !== ZIEL.endpunkt) {
    console.error(`hochgeladen.txt in ${OUT} gehört zu einem anderen Ziel (Bucket ${alt.bucket}, Endpunkt ${alt.endpunkt}; jetzt ${ZIEL.bucket}, ${ZIEL.endpunkt}). Für ein neues Ziel einen eigenen Ausgabeordner nehmen.`);
    process.exit(2);
  }
};
if (existsSync(zielFile)) zielPruefen();
else if (!DRY) {
  // Eine Liste ohne Zielvermerk (aus der Zeit vor dem Vermerk) gilt nur nach
  // ausdrücklicher Bestätigung als Nachweis für dieses Ziel.
  if (existsSync(doneFile) && !BESTAETIGT) {
    console.error(`hochgeladen.txt ohne Zielvermerk: gehört sie zu ${ZIEL.bucket} (${ZIEL.endpunkt}), mit --ziel-bestaetigen übernehmen; sonst die Datei beiseitelegen und neu hochladen.`);
    process.exit(2);
  }
  if (existsSync(doneFile)) console.log(`hochgeladen.txt ohne Zielvermerk: wird ${ZIEL.bucket} (${ZIEL.endpunkt}) zugeordnet (bestätigt)`);
  // Erst vollständig in eine eigene Datei schreiben, dann exklusiv als
  // Vermerk verlinken: ein gleichzeitiger Lauf kann ihn weder überschreiben
  // noch halb geschrieben lesen. Wer verliert, prüft den Vermerk des anderen.
  const tmp = `${zielFile}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(ZIEL)}\n`);
  let schonDa = false;
  try { linkSync(tmp, zielFile); } catch (e) { if (e.code !== 'EEXIST') { unlinkSync(tmp); throw e; } schonDa = true; }
  unlinkSync(tmp);
  if (schonDa) zielPruefen();
}
// Nachweise gelten nur mit passendem Zielvermerk oder bestätigt; die Probe
// (--dry) rechnet eine Liste ohne Vermerk darum nicht als hochgeladen.
const doneGilt = existsSync(doneFile) && (existsSync(zielFile) || BESTAETIGT);
if (DRY && existsSync(doneFile) && !doneGilt) console.log('hochgeladen.txt ohne Zielvermerk: zählt in der Probe nicht als Nachweis');
const done = new Set(doneGilt ? readFileSync(doneFile, 'utf8').split(/\r?\n/).filter(Boolean) : []);
const type = (f) => (f.endsWith('.glb') ? 'model/gltf-binary' : f.endsWith('.webp') ? 'image/webp' : f.endsWith('.png') ? 'image/png' : 'application/octet-stream');
// Nur was die jüngste Zeile je Item in manifest.jsonl nennt: ein neu gebackenes
// Teil lässt seine alte Datei liegen, die braucht niemand mehr. Erst alle
// Texturen, dann die Modelle, deren Bilder alle oben sind: ein Modell steht so
// nie vor oder ohne seine Bilder im Speicher. Scheitert ein Bild, bleibt sein
// Modell unten (sonst läge es dort unreferenziert; in die Liste käme es auch
// dann nicht, manifest.mjs verlangt Modell und alle Bilder als hochgeladen).
const letzte = new Map();
const manifestDatei = join(OUT, 'manifest.jsonl'), bilderDatei = join(OUT, 'bilder.jsonl');
if (!existsSync(manifestDatei) && !existsSync(bilderDatei)) { console.error(`${OUT}: weder manifest.jsonl (Bäcker) noch bilder.jsonl (Vorschaubilder)`); process.exit(2); }
if (existsSync(manifestDatei)) for (const l of readFileSync(manifestDatei, 'utf8').split(/\r?\n/)) if (l.trim()) { const z = JSON.parse(l); letzte.set(z.id, z); }
// Vorschaubilder (scripts/item3d/bilder.mjs): je Modell die jüngste Zeile,
// nur gelungene. Sie verweisen auf nichts und gehen nach den Modellen hoch.
const bildVon = new Map();
// Eine kaputte Zeile bricht ab: sonst meldete der Lauf Erfolg, und ihr Bild
// bliebe unten (eine halbe letzte Zeile heilt bilder.mjs beim naechsten Lauf).
if (existsSync(bilderDatei)) {
  readFileSync(bilderDatei, 'utf8').split(/\r?\n/).forEach((l, i) => {
    if (!l.trim()) return;
    let z;
    try { z = JSON.parse(l); } catch { console.error(`${bilderDatei}:${i + 1}: keine JSON-Zeile — erst scripts/item3d/bilder.mjs erneut laufen lassen`); process.exit(2); }
    if (typeof z?.datei === 'string') bildVon.set(z.datei, z.fehler ? null : z.bild);
  });
}
const bil = [...new Set([...bildVon.values()].filter((f) => typeof f === 'string' && /^b\d+\/[a-z0-9][a-z0-9.-]*\.webp$/.test(f)))].filter((f) => !done.has(f));
const bilderVon = new Map();
for (const z of letzte.values()) { const b = bilderVon.get(z.file) ?? new Set(); for (const h of z.tex) b.add(`t/${h}.webp`); bilderVon.set(z.file, b); }
const tex = [...new Set([...bilderVon.values()].flatMap((b) => [...b]))].filter((f) => !done.has(f));
const mod = [...bilderVon.keys()].filter((f) => !done.has(f));
const files = [...tex, ...mod, ...bil];
for (const f of files) if (!existsSync(join(OUT, f))) { console.error(`fehlt: ${f}`); process.exit(2); }
console.log(`${letzte.size} Items, ${bildVon.size ? `${bildVon.size} Vorschaubilder, ` : ''}${files.length} Dateien hochzuladen (${done.size} schon oben, ${(files.reduce((s, f) => s + statSync(join(OUT, f)).size, 0) / 1048576).toFixed(0)} MB)${DRY ? ' — Probe, nichts wird gesendet' : ''}`);
if (DRY) process.exit(0);
let n = 0, bytes = 0, bad = 0;
const t0 = Date.now();
async function run(queue) {
  for (;;) {
    const f = queue.shift();
    if (!f) return;
    const body = readFileSync(join(OUT, f));
    let ok = false;
    for (let a = 1; a <= 4 && !ok; a++) {
      try { await put(f, body, type(f)); ok = true; } catch (e) { if (a === 4) { console.log(`! ${f}: ${e.message}`); bad++; } else await new Promise((r) => setTimeout(r, 1000 * a * a)); }
    }
    if (!ok) continue;
    appendFileSync(doneFile, `${f}\n`);
    done.add(f);
    n++; bytes += body.length;
    if (n % 200 === 0) console.log(`${n} Dateien, ${(bytes / 1048576).toFixed(0)} MB, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
}
const welle = (liste) => Promise.all(Array.from({ length: PAR }, () => run(liste)));
await welle([...tex]);
const bereit = mod.filter((f) => [...bilderVon.get(f)].every((b) => done.has(b)));
const zurueck = mod.length - bereit.length;
if (zurueck) console.log(`${zurueck} Modelle zurückgestellt: nicht alle ihre Bilder sind oben (nächster Lauf versucht es erneut)`);
await welle(bereit);
await welle([...bil]);
console.log(`fertig: ${n} hochgeladen (${(bytes / 1048576).toFixed(0)} MB), ${bad} fehlgeschlagen${zurueck ? `, ${zurueck} Modelle zurückgestellt` : ''}`);
process.exit(bad || zurueck ? 1 : 0);
