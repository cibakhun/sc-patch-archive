// bergbau-nachziehen.mjs — zieht die Bergbau-Wirkungen (scripts/lib/bergbau-wirkung.mjs)
// am committeten assets/universal-items.json nach (Krisz 03.12.2026: Filter,
// wofuer ein Bergbau-Modul da ist).
//
// Der Datenlauf (scripts/datamine-items.mjs) liest die Wirkungen seit diesem
// Stand selbst. Ein Neubau des Katalogs braucht aber die Spielinstallation und
// die Fremdquellen vom Stand des Katalogs; deshalb derselbe Schritt am fertigen
// Katalog, aus dem Rohauszug von verify:item-spieldaten (`--roh-schreiben`):
//   - game.stats.bergbau / bergbauPlus / modDuration / modUses je Modul und Gadget
//   - die Kopfzeilen der Beschreibung, die diese Werte doppeln, fallen weg
//     (scripts/lib/hersteller-zeilen.mjs, wie beim Bau)
//   - eine deutsche Beschreibung, deren Kopf andere Zahlen nennt als der
//     englische, faellt weg (uebersetzungVeraltet)
// Idempotent: ein zweiter Lauf aendert nichts mehr.
//
// Aufruf: node scripts/bergbau-nachziehen.mjs --roh <roh.json[.gz]> [--dry]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { bergbauAus, uebersetzungVeraltet } from './lib/bergbau-wirkung.mjs';
import { wendeHerstellerRegelAn } from './lib/hersteller-zeilen.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DB = resolve(ROOT, 'assets', 'universal-items.json');
const DRY = process.argv.includes('--dry');
const i = process.argv.indexOf('--roh');
const ROH = i > 0 ? process.argv[i + 1] : null;
if (!ROH) {
  console.error('Aufruf: node scripts/bergbau-nachziehen.mjs --roh <roh.json[.gz]> [--dry]');
  process.exit(2);
}

const rohBytes = readFileSync(ROH);
const roh = JSON.parse((ROH.endsWith('.gz') ? gunzipSync(rohBytes) : rohBytes).toString('utf8'));
const db = JSON.parse(readFileSync(DB, 'utf8'));
const text = (s) => (s ? s.replace(/\\n/g, '\n').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : null);
const gleich = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

let gelesen = 0, geaendert = 0, deWeg = 0, ohneRoh = 0;
const offen = [];
for (const it of db.items) {
  const g = it.game;
  if (!g || !/^(MiningModifier|Gadget)$/.test(g.gameType || '') || !g.guid) continue;
  const x = roh.items?.[g.guid];
  if (!x || !Array.isArray(x.komponenten)) { ohneRoh++; continue; }
  const komp = x.komponenten.find((k) => k && k.__type === 'EntityComponentAttachableModifierParams');
  if (!komp) continue;
  gelesen++;
  const w = bergbauAus(komp);
  if (w.offen.length) { offen.push(`${it.name}: ${w.offen.join('; ')}`); continue; }
  const stats = { ...(g.stats || {}) };
  for (const k of ['bergbau', 'bergbauPlus', 'modDuration', 'modUses']) {
    if (w[k] == null) delete stats[k];
    else stats[k] = w[k];
  }
  let neu = !gleich(stats, g.stats);
  if (neu) g.stats = Object.keys(stats).length ? stats : null;
  if ((w.bergbau || w.bergbauPlus) && g.descDe && uebersetzungVeraltet(text(x.descEn), text(x.descDe))) {
    delete g.descDe;
    deWeg++;
    neu = true;
  }
  if (neu) geaendert++;
}
const kopf = wendeHerstellerRegelAn(db);

console.log(`Bergbau-Module und -Gadgets: ${gelesen} mit Modifikatoren gelesen, ${geaendert} geaendert, ${deWeg} veraltete deutsche Beschreibungen entfernt, ${ohneRoh} ohne Record im Rohauszug.`);
console.log(`Doppelte Kopfzeilen entfernt: ${kopf.zeilen} Zeilen in ${kopf.items} Items.`);
if (offen.length) {
  console.error(`FEHLER: ${offen.length} Item(s) mit Modifikatoren, die bergbau-wirkung.mjs nicht lesen kann:\n  ${offen.join('\n  ')}`);
  process.exit(1);
}
if (DRY) console.log('--dry: nichts geschrieben.');
else if (geaendert || kopf.zeilen) { writeFileSync(DB, JSON.stringify(db)); console.log('OK:', DB); }
else console.log('Nichts zu tun.');
