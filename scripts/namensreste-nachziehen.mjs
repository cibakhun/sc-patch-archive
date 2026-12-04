// namensreste-nachziehen.mjs — nimmt die Namensreste (Namen ohne Gegenstand
// im Spiel, scripts/lib/katalog-namensreste.mjs) aus dem committeten
// assets/universal-items.json.
//
// build-universal-db.mjs laesst sie bei jedem Neubau aus. Ein Neubau braucht
// aber die Spielinstallation und die Fremdquellen von dem Stand, aus dem der
// Katalog gebaut wurde (siehe prune-short-name-stubs.mjs); deshalb hier
// derselbe Schritt am fertigen Katalog, sonst nichts. Entfernt wird nur, was
// istNamensrest() trifft: Name passt zu einer Regel UND der Eintrag traegt
// weder Spieldaten noch Bezugsweg, Guide oder Fundort. Die Zaehler im Kopf
// (items, withObtain, catalogOnly, abWerk, abWerkAls) folgen,
// catalogNamensreste zaehlt die entfernten.
// Das Skript ist idempotent: ein zweiter Lauf aendert nichts mehr.
//
// Aufruf: node scripts/namensreste-nachziehen.mjs [--dry]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { istNamensrest, namensrest } from './lib/katalog-namensreste.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DB = resolve(ROOT, 'assets', 'universal-items.json');
const DRY = process.argv.includes('--dry');

const db = JSON.parse(readFileSync(DB, 'utf8'));
if (!Array.isArray(db.items)) {
  console.error('FEHLER: assets/universal-items.json traegt keine Item-Liste.');
  process.exit(1);
}

const weg = db.items.filter(istNamensrest);
const bleiben = db.items.filter((i) => namensrest(i.name) && !istNamensrest(i));
const jeKategorie = new Map();
for (const i of weg) jeKategorie.set(i.category, (jeKategorie.get(i.category) || 0) + 1);

console.log(`Katalog: ${db.items.length} Items geprueft, ${weg.length} Namensreste.`);
for (const [k, n] of [...jeKategorie].sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(4)}  ${k}`);
if (bleiben.length) console.log(`Passen zur Regel, tragen aber Daten und bleiben: ${bleiben.map((i) => i.name).join(' | ')}`);

if (!weg.length) {
  console.log('Nichts zu tun.');
} else if (DRY) {
  console.log(`--dry: nichts geschrieben. Wuerde entfernen: ${weg.map((i) => i.name).join(' | ')}`);
} else {
  const ids = new Set(weg.map((i) => i.id));
  db.items = db.items.filter((i) => !ids.has(i.id));
  db.counts = db.counts || {};
  db.counts.items = db.items.length;
  // Bezugsquelle = obtain-Zeile ODER bestaetigtes Fundort-Profil (fund),
  // wie in build-universal-db.mjs und tests/e2e/db.test.js.
  const mitQuelle = db.items.filter((i) => i.obtain.length > 0 || i.fund != null).length;
  db.counts.withObtain = mitQuelle;
  db.counts.catalogOnly = db.items.length - mitQuelle;
  db.counts.catalogNamensreste = (db.counts.catalogNamensreste || 0) + weg.length;
  // Ab Werk (Schritt 6 des Neubaus) zaehlt nach dem Auslassen; ein Rest mit
  // `werk`/`werkAls` (alter Name eines Teils) faellt dort gar nicht erst an.
  if ('abWerk' in db.counts) db.counts.abWerk = db.items.filter((i) => (i.werk ?? []).length > 0).length;
  if ('abWerkAls' in db.counts) db.counts.abWerkAls = db.items.filter((i) => i.werkAls).length;
  writeFileSync(DB, JSON.stringify(db));
  console.log(`OK: ${DB} (${db.items.length} Items, ${db.counts.catalogNamensreste} Namensreste ausgelassen)`);
}
