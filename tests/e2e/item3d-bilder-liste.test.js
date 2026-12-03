// scripts/item3d/bilder.mjs --schreibe: welche Vorschaubilder in die Liste
// der Seite (src/data/item-bild.json) kommen. Nur Bilder, die zum heutigen
// Modell gehoeren, gerendert und hochgeladen sind, und nur fuer das Ziel,
// das die Seite liest; ein Modell ohne sichtbares Pixel steht benannt unter
// leer (verify:item3d [7] zaehlt es nicht als fehlendes Bild).
import { test, describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const SKRIPT = path.resolve('scripts/item3d/bilder.mjs');
const HOST = 'abc123.r2.cloudflarestorage.com';
const kennung = (h) => createHash('sha256').update(h).digest('hex').slice(0, 12);

function aufbau({ bucket = 'versebase-items', host = HOST } = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bilder-liste-'));
  const liste = {
    base: 'https://ablage.test/',
    items: {
      helm: ['m/helm.0a1b2c3d.glb', 300], // gerendert, oben
      torso: ['m/torso.11111111.glb', 300], // gerendert, nicht oben
      zielfernrohr: ['m/zielfernrohr.22222222.glb', 90], // gerendert, kein Pixel
      kaputt: ['m/kaputt.33333333.glb', 90], // Fehler beim Rendern
      alt: ['m/alt.44444444.glb', 90], // leer, aber in einer frueheren Fassung
      neu: ['m/neu.55555555.glb', 90], // noch nicht gerendert
      beine: ['m/beine.66666666.glb', 90], // frueher leer, jetzt mit Bild
    },
  };
  const zeilen = [
    { datei: 'm/helm.0a1b2c3d.glb', bild: 'b1/helm.0a1b2c3d.webp', bytes: 4000, fassung: 1 },
    { datei: 'm/torso.11111111.glb', bild: 'b1/torso.11111111.webp', bytes: 4000, fassung: 1 },
    { datei: 'm/zielfernrohr.22222222.glb', fehler: 'Bild leer (kein sichtbares Pixel)', fassung: 1 },
    { datei: 'm/kaputt.33333333.glb', fehler: 'Timeout', fassung: 1 },
    { datei: 'm/alt.44444444.glb', fehler: 'Bild leer (kein sichtbares Pixel)', fassung: 0 },
    { datei: 'm/beine.66666666.glb', fehler: 'Bild leer (kein sichtbares Pixel)', fassung: 1 },
    { datei: 'm/beine.66666666.glb', bild: 'b1/beine.66666666.webp', bytes: 4000, fassung: 1 },
    // Ein Modell, das die Seite nicht mehr zeigt (altes Hash):
    { datei: 'm/helm.ffffffff.glb', bild: 'b1/helm.ffffffff.webp', bytes: 4000, fassung: 1 },
  ];
  fs.writeFileSync(path.join(d, 'liste.json'), JSON.stringify(liste));
  fs.writeFileSync(path.join(d, 'bilder.jsonl'), zeilen.map((z) => JSON.stringify(z)).join('\n') + '\n');
  fs.writeFileSync(path.join(d, 'hochgeladen.txt'), ['b1/helm.0a1b2c3d.webp', 'b1/beine.66666666.webp', 'b1/helm.ffffffff.webp'].join('\n') + '\n');
  fs.writeFileSync(path.join(d, 'hochgeladen.ziel'), JSON.stringify({ bucket, endpunkt: kennung(host) }));
  fs.writeFileSync(path.join(d, 'r2.env'), `R2_ENDPOINT=https://${HOST}\n`);
  return d;
}
const schreibe = (d) => spawnSync(process.execPath, [SKRIPT, d, '--schreibe', path.join(d, 'item-bild.json'), '--env', path.join(d, 'r2.env'), '--liste', path.join(d, 'liste.json')], { encoding: 'utf8' });

describe('Vorschaubilder: die Liste der Seite schreiben', () => {
  test('1. nur hochgeladene Bilder heutiger Modelle; leer nur in der heutigen Fassung', () => {
    const d = aufbau();
    const r = schreibe(d);
    assert.strictEqual(r.status, 0, r.stderr);
    const j = JSON.parse(fs.readFileSync(path.join(d, 'item-bild.json'), 'utf8'));
    assert.strictEqual(j.ordner, 'b1/');
    assert.deepStrictEqual(j.stamme, ['beine.66666666', 'helm.0a1b2c3d']);
    assert.deepStrictEqual(j.leer, ['zielfernrohr.22222222']);
    assert.match(r.stdout, /2 von 7 Modellen mit Bild \(1 leer, 1 ohne Lauf, 2 gescheitert, 1 nicht hochgeladen\)/);
  });

  test('2. hochgeladen fuer ein anderes Ziel: keine Liste', () => {
    const d = aufbau({ host: 'fremd.r2.cloudflarestorage.com' });
    const r = schreibe(d);
    assert.strictEqual(r.status, 2);
    // Wie manifest.mjs: die Upload-Liste gehoert zu dem Ziel, das ihr Vermerk nennt.
    assert.match(r.stderr, /hochgeladen\.txt gehört zu versebase-items \([0-9a-f]{12}\), die Seite liest versebase-items \([0-9a-f]{12}\)/);
    assert.ok(!fs.existsSync(path.join(d, 'item-bild.json')));
  });

  test('3. ohne Upload-Nachweis: keine Liste', () => {
    const d = aufbau();
    fs.rmSync(path.join(d, 'hochgeladen.ziel'));
    const r = schreibe(d);
    assert.strictEqual(r.status, 2);
    assert.match(r.stderr, /hochgeladen\.ziel fehlt/);
    assert.ok(!fs.existsSync(path.join(d, 'item-bild.json')));
  });
});
