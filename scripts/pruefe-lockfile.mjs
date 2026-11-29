/* Laeuft im Dockerfile (Stufe deps) VOR `npm ci`, als root und mit dem
   node des angehefteten Basis-Images: bindet jede Quelle im Lockfile, bevor
   npm ein Tarball holt (Opus-Review #477, Runde 20). Dieselbe Pruefung
   macht verify:supply-chain im Tor noch einmal. Liest nur package.json und
   package-lock.json; kein Netz, kein node_modules.
   Aufruf: `node scripts/pruefe-lockfile.mjs [ordner] [--skripte-laufen]`.
   Ohne Ordner die Wurzel des Repos. `--skripte-laufen` fuer einen Bau, in
   dem npm ci Install-Skripte ausfuehrt (discord/bot/Dockerfile): dann nur
   die Herkunft, nicht die Liste OHNE_SKRIPT (Opus-Review #477, Runde 23). */
import { readFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lockfilePruefen, installSkriptePruefen } from './lib/lockfile-pruefung.mjs';

const args = process.argv.slice(2);
const skripteLaufen = args.includes('--skripte-laufen');
const ordner = args.filter((x) => x !== '--skripte-laufen');
if (ordner.length > 1 || ordner.some((x) => x.startsWith('-'))) {
  console.error(`✗ Aufruf: node pruefe-lockfile.mjs [ordner] [--skripte-laufen] (bekam: ${args.join(' ')})`);
  process.exit(2);
}
const ROOT = ordner.length ? resolve(ordner[0]) : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const json = (f) => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
const lock = json('package-lock.json');
const a = lockfilePruefen(lock, json('package.json'), 'package-lock.json');
const b = skripteLaufen ? { fehler: [], mitSkript: 0 } : installSkriptePruefen(lock, 'package-lock.json');
const fehler = [...a.fehler, ...b.fehler];
// Leere oder fehlende "packages"-Tabelle meldet lockfilePruefen selbst (Runde 24).
for (const f of fehler) console.error(`FEHLER ${f}`);
if (fehler.length) {
  console.error(`✗ Lockfile vor npm ci: ${fehler.length} Fehler, nichts installiert`);
  process.exit(1);
}
console.log(`✓ Lockfile vor npm ci: ${a.pakete} Pakete gebunden${skripteLaufen ? ' (Install-Skripte laufen in diesem Bau)' : `, ${b.mitSkript} mit Install-Skript (keines laeuft)`}`);
