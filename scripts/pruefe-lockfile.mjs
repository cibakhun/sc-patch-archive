/* Laeuft im Dockerfile (Stufe deps) VOR `npm ci`, als root und mit dem
   node des angehefteten Basis-Images: bindet jede Quelle im Lockfile, bevor
   npm ein Tarball holt (Opus-Review #477, Runde 20). Dieselbe Pruefung
   macht verify:supply-chain im Tor noch einmal. Liest nur package.json und
   package-lock.json; kein Netz, kein node_modules. */
import { readFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lockfilePruefen, installSkriptePruefen } from './lib/lockfile-pruefung.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const json = (f) => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
const lock = json('package-lock.json');
const a = lockfilePruefen(lock, json('package.json'), 'package-lock.json');
const b = installSkriptePruefen(lock, 'package-lock.json');
const fehler = [...a.fehler, ...b.fehler];
if (a.pakete === 0) fehler.push('package-lock.json: keine Pakete gelesen');
for (const f of fehler) console.error(`FEHLER ${f}`);
if (fehler.length) {
  console.error(`✗ Lockfile vor npm ci: ${fehler.length} Fehler, nichts installiert`);
  process.exit(1);
}
console.log(`✓ Lockfile vor npm ci: ${a.pakete} Pakete gebunden, ${b.mitSkript} mit Install-Skript (keines laeuft)`);
