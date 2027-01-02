/* ============================================================
   check-3d-aus.mjs — liefert die laufende Seite keine 3D-Modelle mehr aus?

   Seit dem 22.12.2026 zeigt die Seite ohne VB_3D=1 keine oeffentlichen
   3D-Modelle (scripts/lib/public3d-switch.mjs). verify:3d-schalter prueft
   das am gebauten dist/. Dieses Skript prueft, was danach wirklich
   ausgeliefert wird, und zwar auch die Adressen, die frueher ausgeliefert
   wurden und in Lesezeichen, Suchmaschinen oder fremden Seiten stehen
   koennen:

     [1] der Stempel /build.json nennt public3d:false
     [2] die bekannten alten Adressen antworten nicht mehr mit 200:
         Schiffsnetz, Hologramm-Betrachter, Item-Betrachter, Modell-Liste
         (gemessen am 22.12.2026 auf verse-base.com, Stand bc94ef0) und ein
         Item-Modell im Speicher; beim Modell so angefragt, wie es der
         Betrachter im Browser tat (mit Origin und Referer der Seite)
     [3] Datenblatt EN/DE eines Schiffs und eine Item-Seite EN/DE antworten
         mit 200 und tragen keinen 3D-Verweis (DREI_D_VERWEISE); das
         Datenblatt traegt seine Konsolendaten (#holodata mit Ports, ohne
         Modell-Adresse)
     [4] 2D bleibt: die Werkbank nennt ihre Bildliste, die Bildliste
         antwortet mit 200, und ein Vorschaubild im Speicher antwortet
         mit 200 (wieder wie im Browser angefragt)

   Selbstauskunft: wie viele Adressen gefragt wurden, mit Klinke.
   Netz noetig, deshalb Schiene C. Gegen die Vorschau braucht es den
   Ausweis des Testpilot-Tors (--cookie), sonst antwortet jede Seite 302.

     node scripts/check-3d-aus.mjs [--base https://verse-base.com] [--cookie "<Cookie-Zeile>"]
   ============================================================ */
import { DREI_D_VERWEISE } from './lib/public3d-switch.mjs';

const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const explizitesZiel = arg('--base');
const BASE = (explizitesZiel ?? 'https://verse-base.com').replace(/\/$/, '');
const COOKIE = arg('--cookie');
const nurStagingSite = process.argv.includes('--staging-site-only');
if (nurStagingSite && (!explizitesZiel || BASE !== 'https://staging.verse-base.com' || !COOKIE)) {
  console.error('check-3d-aus: --staging-site-only braucht das ausdrückliche Staging-Ziel und einen Testpilot-Ausweis.');
  process.exit(1);
}
if (COOKIE !== null && (!explizitesZiel || BASE !== 'https://staging.verse-base.com')) {
  console.error('check-3d-aus: --cookie ist nur mit --base https://staging.verse-base.com erlaubt.');
  process.exit(1);
}
const SPEICHER = 'https://items.verse-base.com';

const ALT = [
  { pfad: '/holo/aegs-gladius.glb?v=b800b266', was: 'Schiffsnetz (Datenblatt Gladius)' },
  { pfad: '/holo/aegs-gladius.glb', was: 'Schiffsnetz ohne Kennung' },
  { pfad: '/assets/holo-viewer.js?v=ece9350c', was: 'Hologramm-Betrachter' },
  { pfad: '/assets/item3d.js?v=54639068', was: 'Item-Betrachter' },
  { pfad: '/item3d.json?v=b54ae019', was: 'Modell-Liste der Werkbank' },
  { pfad: '/item3d.json', was: 'Modell-Liste ohne Kennung' },
];
const SPEICHER_3D = [
  '/m/10-series-greatsword-cannon.f13dbbc6.glb',
  '/m/11-series-broadsword-cannon.be6d116c.glb',
  '/m/a03-akuma-sniper-rifle.8d630161.glb', // alte Modellliste 34b08852f
  '/t/4983c79ec340307c.webp',
  '/t/dd59606e724f6449.webp',
];

const SCHIFF = ['/schiffe/aegs-gladius.html', '/de/schiffe/aegs-gladius.html'];
const ITEM = ['/items/10-series-greatsword-cannon.html', '/de/items/10-series-greatsword-cannon.html'];
const MIN_ADRESSEN = nurStagingSite ? 16 : 34;

const fehler = [];
const fail = (m) => fehler.push(m);
let gefragt = 0;
let hangarVorschau = false;

const kopf = (url, extra = {}, ohneCookie = false) => ({ 'user-agent': 'vb-check-3d-aus', ...(!ohneCookie && COOKIE && new URL(url).origin === new URL(BASE).origin ? { cookie: COOKIE } : {}), ...extra });
const wieImBrowser = { origin: new URL(BASE).origin, referer: BASE + '/items.html' };

async function frage(url, { methode = 'GET', extra, ohneCookie = false } = {}) {
  gefragt++;
  try {
    return await fetch(url, { method: methode, redirect: 'manual', headers: kopf(url, extra, ohneCookie), signal: AbortSignal.timeout(20000) });
  } catch (e) {
    fail(`${url}: keine Antwort (${e.message})`);
    return null;
  }
}
const kantenSperre = (r) => r && (r.status === 401 || r.status === 403 || r.status === 429) && !r.headers.get('content-type')?.includes('json');

console.log(`check-3d-aus: ${BASE}`);

// [1]
{
  const r = await frage(`${BASE}/build.json`);
  if (r?.status !== 200) fail(`[1] /build.json: ${r?.status ?? 'keine Antwort'} statt 200 — Stempel nicht lesbar${kantenSperre(r) ? ' (Kantensperre? vom Entwicklungsrechner aus fahren)' : ''}`);
  else {
    const s = await r.json();
    hangarVorschau = s.staging === true;
    if (nurStagingSite && !hangarVorschau) fail('[1] Erwartet wurde ein Staging-Bau mit privatem Hangar');
    if (s.public3d !== false) fail(`[1] /build.json nennt public3d=${JSON.stringify(s.public3d)}, erwartet false (Stand ${s.kurz})`);
    console.log(`  [1] Stempel ${s.kurz}: public3d=${JSON.stringify(s.public3d)}`);
  }
}

// [2]
{
  const ergebnis = [];
  for (const a of ALT) {
    const r = await frage(BASE + a.pfad, { methode: 'HEAD' });
    if (!r) continue;
    if (hangarVorschau && a.pfad.startsWith('/holo/')) {
      if (r.status !== 200 || !r.headers.get('content-type')?.includes('model/gltf-binary')) {
        fail('[2] Privates Hangar-Netz mit Testpilot-Zugang nicht erreichbar: ' + a.pfad + ' HTTP ' + r.status);
      }
      const gast = await frage(BASE + a.pfad, { methode: 'HEAD', ohneCookie: true });
      const ziel = gast?.headers.get('location');
      const gate = ziel ? new URL(ziel, BASE) : null;
      if (gast?.status !== 302 || gate?.origin !== new URL(BASE).origin || gate?.pathname !== '/gate.html') {
        fail('[2] Hangar-Netz ohne Ausweis nicht nachweislich am Testpilot-Tor: ' + a.pfad);
      }
      continue;
    }
    ergebnis.push(`${a.pfad} ${r.status}`);
    if (![403, 404, 410].includes(r.status) || r.headers.get('cf-mitigated') === 'challenge') fail(`[2] ${a.pfad} (${a.was}) meldet HTTP ${r.status} statt einer eindeutigen Sperre (403/404/410)`);
  }
  if (nurStagingSite) console.log('  [2] Gemeinsame 3D-Speicherpfade bis zum Live-Wechsel nicht geprüft');
  for (const pfad of nurStagingSite ? [] : SPEICHER_3D) {
    for (const extra of [{}, wieImBrowser, { range: 'bytes=0-0' }, { ...wieImBrowser, range: 'bytes=0-0' }]) {
      const m = await frage(SPEICHER + pfad, { extra });
      if (!m) continue;
      ergebnis.push(pfad + ' ' + m.status);
      if (![403, 404, 410].includes(m.status) || m.headers.get('cf-mitigated') === 'challenge') {
        fail('[2] Speicherprobe ' + pfad + ' liefert keine eindeutige Sperrantwort: HTTP ' + m.status);
      }
      await m.body?.cancel();
    }
  }
  console.log(`  [2] alte Adressen: ${ergebnis.join(', ')}`);
}

// [3]
{
  const HOLODATA = /<script[^>]*id="holodata"[^>]*>([\s\S]*?)<\/script>/;
  for (const p of [...SCHIFF, ...ITEM]) {
    const r = await frage(BASE + p);
    if (r?.status !== 200) { fail(`[3] ${p}: ${r?.status ?? 'keine Antwort'} statt 200`); continue; }
    const html = await r.text();
    const treffer = DREI_D_VERWEISE.filter(([, re]) => re.test(html)).map(([was]) => was);
    if (treffer.length) fail(`[3] ${p}: ${treffer.join(', ')}`);
    if (SCHIFF.includes(p)) {
      let d = null;
      try { d = JSON.parse(HOLODATA.exec(html)?.[1] ?? 'null'); } catch { fail(`[3] ${p}: #holodata ist kein JSON`); }
      if (!d?.ports?.length) fail(`[3] ${p}: #holodata ohne Ports — die Konsolendaten fehlen`);
      else if (d.url) fail(`[3] ${p}: #holodata nennt noch eine Modell-Adresse (${d.url})`);
      console.log(`  [3] ${p}: ${treffer.length} 3D-Verweise, ${d?.ports?.length ?? 0} Ports in #holodata`);
    } else console.log(`  [3] ${p}: ${treffer.length} 3D-Verweise`);
  }
}

// [4]
{
  const r = await frage(`${BASE}/items.html`);
  const html = r?.status === 200 ? await r.text() : '';
  const liste = /"bilderListe":"([^"]+)"/.exec(html)?.[1];
  const listeUrl = liste ? new URL(liste, BASE) : null;
  let geprueft = false;
  if (listeUrl?.origin !== new URL(BASE).origin || listeUrl?.pathname !== '/item-bilder.json') {
    fail('[4] Keine gültige eigene Bildliste in /items.html');
  } else {
    const b = await frage(listeUrl.href);
    let s = null;
    if (b?.status === 200) { try { s = await b.json(); } catch { /* unbrauchbare Bildliste */ } }
    const bilder = Object.entries(s?.bilder ?? {});
    const eintrag = bilder.find(([id, wert]) => /^[a-z0-9_-]+$/i.test(id) &&
      typeof wert === 'string' && /^[a-z0-9_.-]+$/i.test(wert));
    if (s?.base !== SPEICHER + '/' || !/^b[0-9]+\/$/.test(s?.ordner ?? '') || !eintrag) {
      fail('[4] Bildliste leer, ungültig oder ohne gültigen Eintrag');
    } else {
      const [id, wert] = eintrag;
      const stamm = /^[0-9a-f]{8}$/.test(wert) ? id + '.' + wert : wert;
      const v = await frage(s.base + s.ordner + stamm + '.webp', { extra: wieImBrowser });
      const cors = v?.headers.get('access-control-allow-origin');
      if (v?.status === 200 && (cors === '*' || cors === wieImBrowser.origin) &&
          v.headers.get('content-type')?.startsWith('image/webp')) {
        const d = Buffer.from(await v.arrayBuffer());
        geprueft = d.length >= 12 && d.toString('ascii', 0, 4) === 'RIFF' && d.toString('ascii', 8, 12) === 'WEBP';
      }
      if (!geprueft) fail('[4] Bild aus der ausgelieferten Liste ist kein abrufbares WebP mit Browser-CORS');
    }
  }
  console.log('  [4] Bildliste und ein tatsächlich referenziertes Bild: ' + (geprueft ? 'OK' : 'FEHLER'));
}

if (gefragt < MIN_ADRESSEN) fail(`nur ${gefragt} Adressen gefragt, Klinke ${MIN_ADRESSEN}`);
console.log(`  Selbstauskunft: ${gefragt} Adressen gefragt (Klinke ${MIN_ADRESSEN})`);

if (fehler.length) {
  console.error(`\nFEHLER: ${fehler.length}`);
  for (const m of fehler) console.error('  ✗ ' + m);
  process.exit(1);
}
if (nurStagingSite) console.log('check-3d-aus: Staging-Site bestanden; gemeinsame 3D-Speichersperre nicht geprüft');
else console.log('check-3d-aus: Stichproben bestanden; allgemeine CDN-Praefixsperre separat in Cloudflare belegen ✓');
