// Oeffentliche 3D-Modelle nur mit VB_3D=1 (Krisz 22.12.2026). Schalter und
// Begruendung: scripts/lib/public3d-switch.mjs. Hier: die Regel, der
// Bauschritt raeumt ohne Schalter auf und laesst dem Hangar seine Netze, und
// das Tor sieht Reste, verlorene Konsolendaten und einen Stempel ohne Wert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { oeffentlich3dImBau, oeffentlich3dImArtefakt, DREI_D_VERWEISE } from '../../scripts/lib/public3d-switch.mjs';

test('Regel: 3D nur mit VB_3D=1', () => {
  assert.equal(oeffentlich3dImBau({ VB_3D: '1' }), true);
  assert.equal(oeffentlich3dImBau({}), false);
  assert.equal(oeffentlich3dImBau({ VB_3D: '0' }), false);
  assert.equal(oeffentlich3dImBau({ STAGING: '1' }), false, 'die Vorschau zeigt ohne Schalter auch kein 3D');
});

const holodata = (d) => `<script type="application/json" id="holodata">${JSON.stringify(d)}</script>`;
function probe({ stempel } = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-3d-'));
  const put = (rel, txt = 'x') => { fs.mkdirSync(path.dirname(path.join(d, rel)), { recursive: true }); fs.writeFileSync(path.join(d, rel), txt); };
  put('item3d.json', '{}');
  put('item-bilder.json', '{}');
  put('assets/item3d.js');
  put('assets/holo-viewer.js');
  put('assets/account-lite.js');
  put('holo/aegs-gladius.glb');
  put('schiffe/aegs-gladius.html', holodata({ url: null, ports: [{ g: 'arms' }] }));
  put('de/schiffe/aegs-gladius.html', holodata({ url: null, ports: [{ g: 'arms' }] }));
  put('items/p4-ar.html', '<h1>P4-AR</h1>');
  if (stempel) put('build.json', JSON.stringify(stempel));
  return { d, put, da: (rel) => fs.existsSync(path.join(d, rel)) };
}
const run = (args, env = {}) => spawnSync(process.execPath, args, { env: { ...process.env, STAGING: '', VB_3D: '', ...env }, encoding: 'utf8' });

test('Bauschritt: ohne Schalter raeumt er 3D weg, 2D und der Rest bleiben', () => {
  const a = probe();
  const r = run(['scripts/_3d-switch.mjs', '--dist', a.d]);
  assert.equal(r.status, 0, r.stderr);
  for (const weg of ['item3d.json', 'assets/item3d.js', 'assets/holo-viewer.js', 'holo']) assert.equal(a.da(weg), false, weg);
  for (const bleibt of ['item-bilder.json', 'assets/account-lite.js', 'schiffe/aegs-gladius.html']) assert.ok(a.da(bleibt), bleibt);
  assert.match(r.stdout, /3 Dateien entfernt, holo\/ entfernt \(1 Netze\)/);
});

test('Bauschritt: mit Hangar bleiben die Netze, mit VB_3D=1 bleibt alles', () => {
  const a = probe();
  let r = run(['scripts/_3d-switch.mjs', '--dist', a.d], { STAGING: '1' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(a.da('holo/aegs-gladius.glb'), 'der Hangar laedt dieselben Netze');
  assert.equal(a.da('assets/holo-viewer.js'), false);
  assert.match(r.stdout, /holo\/ bleibt fuer den Hangar/);

  const b = probe();
  r = run(['scripts/_3d-switch.mjs', '--dist', b.d], { VB_3D: '1' });
  assert.equal(r.status, 0, r.stderr);
  for (const bleibt of ['item3d.json', 'assets/item3d.js', 'assets/holo-viewer.js', 'holo/aegs-gladius.glb']) assert.ok(b.da(bleibt), bleibt);
});

const tor = (d, ...mehr) => run(['scripts/verify-3d-schalter.mjs', '--dist', d, '--klinke-seiten', '1', '--klinke-datenblaetter', '2', ...mehr]);

test('Tor: Bau ohne 3D mit Resten ist rot, geraeumt gruen', () => {
  const a = probe({ stempel: { staging: false, public3d: false } });
  let r = tor(a.d);
  assert.equal(r.status, 1, 'Reste im Bau ohne 3D');
  assert.match(r.stderr, /\[1\] dist\/item3d\.json gehoert nicht in einen Bau ohne VB_3D=1/);
  assert.match(r.stderr, /\[1\] dist\/holo\/ gehoert nicht in einen Bau ohne VB_3D=1 und ohne Hangar/);

  run(['scripts/_3d-switch.mjs', '--dist', a.d]);
  r = tor(a.d);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  // 3 Seiten + item-bilder.json + account-lite.js + build.json
  assert.match(r.stdout, /\[2\] 6 Seiten, Skripte und Listen gelesen \(Hangar ausgenommen\): 0 3D-Verweise/);
  assert.match(r.stdout, /\[3\] 2 Datenblaetter mit #holodata: 2 mit Ports \(Klinke 2\), 0 mit Modell-Adresse/);
});

test('Tor: jeder 3D-Verweis auf einer Seite ist rot, auf einer Hangar-Seite nicht', () => {
  const beispiele = {
    'Item-Betrachter': '<dialog data-src="/assets/item3d.js?v=1"></dialog>',
    'Modell-Liste': '{"i3dListe":"/item3d.json?v=1"}',
    'Alte Hangar-Modell-Liste': '/hangar-item3d.json',
    '3D-Dialog': '<dialog class="i3d" data-i3d aria-label="x"></dialog>',
    'Knopf „In 3D ansehen“': '<button data-i3d-auf>3D</button>',
    'Item-Modell im Speicher': 'https://items.verse-base.com/m/p4-ar.0123abcd.glb',
    'Hologramm-Betrachter': '<div data-holo-src="/assets/holo-viewer.js?v=1"></div>',
    Schiffsnetz: '/holo/aegs-gladius.glb?v=1',
    'Hologramm von FleetYards': 'https://api.fleetyards.net/files/x/flight_holo.glb/',
    '3D-Umschalter': '<button type="button" id="btn3d">3D</button>',
  };
  assert.deepEqual(Object.keys(beispiele), DREI_D_VERWEISE.map(([w]) => w), 'ein Beispiel je Art');
  for (const [art, html] of Object.entries(beispiele)) {
    const a = probe({ stempel: { staging: false, public3d: false } });
    run(['scripts/_3d-switch.mjs', '--dist', a.d]);
    a.put('items/p4-ar.html', html);
    const r = tor(a.d);
    assert.equal(r.status, 1, art);
    assert.match(r.stderr, new RegExp(`\\[2\\] 1 Dateien mit ${art.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), art);
  }
  const s = probe({ stempel: { staging: false, public3d: false } });
  run(['scripts/_3d-switch.mjs', '--dist', s.d]);
  s.put('assets/account-lite.js', "import('/assets/holo-viewer.js')");
  assert.equal(tor(s.d).status, 1, 'auch ein Skript unter assets/ zaehlt');

  const h = probe({ stempel: { staging: true, public3d: false } });
  run(['scripts/_3d-switch.mjs', '--dist', h.d], { STAGING: '1' });
  h.put('hangar.html', '/holo/aegs-gladius.glb?v=1');
  h.put('assets/hangar-viewer.js', "fetch('/holo/aegs-gladius.glb')");
  assert.equal(tor(h.d).status, 0, 'Hangar-Seiten und -Skripte laden die Netze weiter');
});

test('Tor: Konsolendaten verloren oder Modell-Adresse uebrig ist rot', () => {
  const a = probe({ stempel: { staging: false, public3d: false } });
  run(['scripts/_3d-switch.mjs', '--dist', a.d]);
  a.put('schiffe/aegs-gladius.html', holodata({ url: '/holo/x', ports: [{ g: 'arms' }] }));
  let r = tor(a.d);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\[3\] 1 Datenblaetter nennen in #holodata noch eine Modell-Adresse/);

  a.put('schiffe/aegs-gladius.html', holodata({ url: null, mesh: { c: [0, 0, 0], s: [1, 1, 1] }, ports: [{ g: 'arms' }] }));
  r = tor(a.d);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\[3\] 1 Datenblaetter tragen in #holodata noch den Modellkasten \(mesh\)/);

  a.put('schiffe/aegs-gladius.html', '<h1>ohne Konsole</h1>');
  r = tor(a.d);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\[3\] 1 Datenblaetter mit Konsolendaten \(#holodata mit Ports\), Klinke 2/);
});

test('Tor: Bau mit 3D ohne Modelle ist rot; Stempel ohne Wert bricht ab', () => {
  const a = probe({ stempel: { staging: false, public3d: true } });
  run(['scripts/_3d-switch.mjs', '--dist', a.d]);
  a.put('holo/ungueltig.glb', 'kein GLB');
  const r = tor(a.d);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\[4\] dist\/item3d\.json fehlt im Bau mit VB_3D=1/);

  assert.match(r.stderr, /Ungültiger GLB-Kopf/);

  const b = probe({ stempel: { staging: false } });
  const s = tor(b.d);
  assert.equal(s.status, 1);
  assert.match(s.stderr, /public3d=undefined statt true\/false/);
  assert.throws(() => oeffentlich3dImArtefakt(b.d), /Neu bauen/);
});

test('Betriebsprobe: privates Hangar-Netz, echter Listeneintrag und Cache-Varianten', () => {
  const mock = '(' + (() => {
    const base = 'https://staging.verse-base.com';
    const cdn = 'https://items.verse-base.com';
    const send = (body, status = 200, headers = {}) => new Response(body, { status, headers });
    globalThis.fetch = async (target, options) => {
      const u = new URL(target);
      const h = new Headers(options.headers);
      if (u.origin === cdn && h.has('cookie')) throw Error('Ausweis an Speicher gesendet');
      if (u.pathname === '/build.json') return send(JSON.stringify({ staging: true, public3d: false }));
      if (u.pathname.startsWith('/holo/')) {
        return h.has('cookie')
          ? send(null, 200, { 'content-type': 'model/gltf-binary' })
          : send(null, 302, { location: '/gate.html?next=%2Fholo%2F' });
      }
      if (u.pathname === '/items.html') return send('<script>{"bilderListe":"/item-bilder.json?v=1"}</script>');
      if (u.pathname === '/item-bilder.json' && u.search)
        return send(JSON.stringify({ base: cdn + '/', ordner: 'b1/', bilder: process.env.MOCK_EMPTY ? {} : { exemplar: 'aabbccdd' } }));
      if (u.pathname === '/b1/exemplar.aabbccdd.webp') {
        if (h.get('origin') !== base) throw Error('falscher Herkunftskontext');
        return send('RIFF0000WEBP', 200, { 'content-type': 'image/webp',
                    ...(process.env.MOCK_NO_CORS ? {} : { 'access-control-allow-origin': base }) });
      }
      if (u.pathname.startsWith('/t/') && process.env.MOCK_OPEN && !h.has('range')) return send('offen');
      if (u.pathname.startsWith('/schiffe/') || u.pathname.startsWith('/de/schiffe/'))
        return send('<script id="holodata">{"ports":[1]}</script>');
      if (u.pathname.endsWith('.html')) return send('ok');
      return send(null, 403);
    };
  }).toString() + ')()';
  const args = ['--import', 'data:text/javascript;base64,' + Buffer.from(mock).toString('base64'),
    'scripts/check-3d-aus.mjs', '--base', 'https://staging.verse-base.com', '--cookie', 'probe=wert'];
  const ohneZiel = run([...args.slice(0, 3), '--cookie', 'probe=wert']);
  assert.equal(ohneZiel.status, 1);
  assert.match(ohneZiel.stderr, /--cookie ist nur mit --base/);
  const liveZiel = run(args.map((a) => a === 'https://staging.verse-base.com' ? 'https://verse-base.com' : a));
  assert.equal(liveZiel.status, 1);
  assert.match(liveZiel.stderr, /--cookie ist nur mit --base/);
  const gut = run(args);
  assert.equal(gut.status, 0, gut.stderr);
  assert.match(gut.stdout, /36 Adressen/);
  const ohneBild = run(args, { MOCK_EMPTY: '1' });
  assert.equal(ohneBild.status, 1);
  assert.match(ohneBild.stderr, /Bildliste leer/);
  const ohneCors = run(args, { MOCK_NO_CORS: '1' });
  assert.equal(ohneCors.status, 1);
  assert.match(ohneCors.stderr, /Browser-CORS/);
  const nurSite = run([...args, '--staging-site-only'], { MOCK_OPEN: '1' });
  assert.equal(nurSite.status, 0, nurSite.stderr);
  assert.match(nurSite.stdout, /Staging-Site bestanden/);
  assert.match(nurSite.stdout, /16 Adressen/);
  const siteOhneAusweis = run([...args.slice(0, -2), '--staging-site-only']);
  assert.equal(siteOhneAusweis.status, 1);
  assert.match(siteOhneAusweis.stderr, /braucht das ausdrückliche Staging-Ziel/);
  const offeneTextur = run(args, { MOCK_OPEN: '1' });
  assert.equal(offeneTextur.status, 1);
  assert.match(offeneTextur.stderr, /Speicherprobe \/t\/.*HTTP 200/);
});
