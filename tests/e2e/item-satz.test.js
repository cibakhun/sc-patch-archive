// Einleitungssatz der englischen Item-Seiten: grammatisch fuer jedes Item.
//
// Anlass 04.11.2026 (Datenqualitaets-Audit): die Satzvorlage
// "<Name> is a <Hersteller> <Art> in Star Citizen Alpha …" nahm als Art die
// Blatt-Kategorie, und die ist oft ein Plural: "The ADP Legs Aqua is a Clark
// Defense Systems Legs", "The Calico Arms Desert is a Kastak Arms Arms" —
// 2.597 der 5.369 EN-Item-Seiten (3.239 Items der DB; gegen den alten
// Satz rot mit genau dieser Zahl). Gleiche Klasse wie "The The Butcher Helmet": eine
// Vorlage, die auf eine Form der Daten trifft, die sie nicht erwartet.
//
// Geprueft wird fuer JEDES Item der DB (keine Stichprobe, keine festen
// Namen): nach "is a/an …" steht nie ein Plural aus den Kategorien der
// Daten, und nie "The The". Seit 04.11.2026 (Wortlaut Krisz) heisst die
// Kategorie-Form "is an item by <Hersteller> in the <Art> category in Star
// Citizen Alpha …"; das letzte Wort vor dem Patch ist dann "category".
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { KATEGORIE_UMZUEGE } from '../../scripts/lib/kategorie-ordnung.mjs';

async function bundle(entries) {
  const { buildSync } = await import('esbuild');
  const src = entries.map((e) => `export * from ${JSON.stringify(path.resolve(e))};`).join('\n');
  const out = buildSync({
    stdin: { contents: src, resolveDir: process.cwd(), loader: 'ts' },
    bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'silent',
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'item-satz-'));
  const file = path.join(dir, 'mod.mjs');
  fs.writeFileSync(file, out.outputFiles[0].text);
  return import(pathToFileURL(file).href);
}

const M = await bundle(['src/lib/itemSeo.ts', 'src/lib/items.ts', 'src/lib/lesbar.ts', 'src/lib/itemKategorien.ts']);
const ITEMS = M.db.items;

describe('Item-Einleitung EN', () => {
  // Plurale aus den Kategorien der Daten ("Legs", "Helmets", "Undersuits"),
  // nicht aus einer Liste im Test: kommt eine neue Kategorie dazu, gilt sie mit.
  // Nur ein gross geschriebenes Wort auf -s: "mobiGlas" ist ein Produktname
  // in der Einzahl (erste Fassung meldete 20 mobiGlas-Huellen falsch).
  const plurale = new Set(ITEMS.map((i) => M.leafCategory(i.category)).filter((c) => /^[A-Z][a-z]*[^s]s$/.test(c)));

  test('nach "is a/an" steht kein Plural aus den Kategorien', () => {
    // Klinke 04.12.2026 von 9.000 auf 8.500: Krisz' Auswahl nimmt 687 Eintraege ohne Gegenstand aus dem Katalog (9.282 -> 8.595; 5 ihrer 692 Namen fehlten schon).
    assert.ok(ITEMS.length >= 8500, `nur ${ITEMS.length} Items (Klinke 8.500)`);
    assert.ok(plurale.size >= 10, `nur ${plurale.size} Plural-Kategorien — die Pruefung liefe leer`);
    const falsch = [];
    let saetze = 0;
    for (const i of ITEMS) {
      const lead = M.itemSeo(i, 'en').lead;
      const m = /\bis an? (.+?) in Star Citizen Alpha/.exec(lead);
      if (!m) continue;
      saetze++;
      const letztes = m[1].split(' ').pop();
      if (plurale.has(letztes)) falsch.push(`${i.name}: „${lead.slice(0, m.index + m[0].length)}"`);
    }
    assert.ok(saetze >= 8500, `nur ${saetze} Saetze mit "is a/an" geprueft`); // Klinke 04.12.2026 von 9.000 auf 8.500, Ursache oben
    assert.equal(falsch.length, 0, `${falsch.length} EN-Einleitungen mit Plural nach "is a":\n${falsch.slice(0, 5).join('\n')}`);
  });

  test('kein "The The" aus der Satzvorlage', () => {
    for (const i of ITEMS) {
      const lead = M.itemSeo(i, 'en').lead;
      assert.ok(!/\bThe The\b/.test(lead), `${i.name}: ${lead.slice(0, 80)}`);
    }
  });
});

describe('Item-Einleitung umgezogener Spieltypen', () => {
  // Krisz 05.12.2026 („Unter Munition“): die Animus-Rakete steht unter Munition,
  // das Spiel fuehrt sie als „Missile Weapon Attachment“. Der Satz nannte den
  // Spieltyp und widersprach damit Kopfzeile und Krumen; er nennt jetzt die
  // Kategorie (src/lib/itemSeo.ts, umgezogenerTyp).
  test('der Satz nennt die neue Kategorie, nicht den Spieltyp', () => {
    let geprueft = 0;
    for (const u of KATEGORIE_UMZUEGE) {
      const typ = ITEMS.filter((i) => i.game?.gameType === u.spiel.gameType && i.game?.subType === u.spiel.subType);
      assert.ok(typ.length > 0, `Umzug ${u.von}: kein Item mit ${u.spiel.gameType}/${u.spiel.subType}`);
      for (const i of typ) {
        for (const lang of ['de', 'en']) {
          const lead = M.itemSeo(i, lang).lead;
          geprueft++;
          // Der Spieltyp („Weapon Attachment“) steht nicht im Satz, die neue Kategorie schon.
          assert.ok(!lead.includes(M.lesbarerBezeichner(u.spiel.gameType)), `${i.name} (${lang}): ${lead.slice(0, 120)}`);
          assert.ok(lead.includes(M.kategorieTitel(u.nach, lang)), `${i.name} (${lang}) nennt „${M.kategorieTitel(u.nach, lang)}“ nicht: ${lead.slice(0, 120)}`);
        }
      }
    }
    console.log(`item-satz: ${geprueft} Einleitungen umgezogener Spieltypen geprueft`);
    assert.ok(geprueft >= 2, `nur ${geprueft} Einleitungen geprueft`);
  });
});
