/* ============================================================
   run-gate.mjs — fuehrt aus, was scripts/lib/gate-registry.mjs sagt.

   `npm run gate`       Schiene A (Auslieferung); im Dockerfile ohne npm als
                        `node scripts/run-gate.mjs` (eigene Stufe, Konto node)
   `npm run gate:data`  Schiene B (Datenlauf, lokal nach jedem Datamine- oder
                        Sync-Lauf)

   WARUM ueber ein Verzeichnis statt als &&-Kette in package.json: eine
   handgepflegte Kette ist eine zweite Wahrheit neben dem Verzeichnis, und
   zwei Wahrheiten laufen auseinander. Hier gibt es nur eine — was im
   Verzeichnis steht, laeuft; was nicht drinsteht, laeuft nicht, und
   verify-wiring reisst, sobald ein Skript ohne Eintrag existiert.

   Der Aufruf geht bewusst NICHT ueber `npm run <name>` je Strecke: das
   waeren 16 zusaetzliche npm-Starts (~0,4 s pro Stueck). Stattdessen wird
   der Befehlstext aus package.json aufgeloest und direkt ausgefuehrt —
   inklusive der `pre*`-Haken, die npm sonst selbst faehrt (pretest:e2e
   erklaert einen fehlenden Build, statt an ENOENT zu sterben). Die Haken
   stehen als eigene Schritte im Plan, damit nichts unsichtbar mitlaeuft.

   Schalter:
     --rail A|B|C   Schiene (Vorgabe A)
     --only <id>    nur diese Strecke (mehrfach erlaubt) — zur Diagnose
     --list         Plan zeigen, nichts ausfuehren
     --continue     bei Fehlschlag weiterlaufen und am Ende alles melden

       node scripts/run-gate.mjs [--rail B] [--only verify:fx] [--list]
   ============================================================ */
import { readFileSync, existsSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHECKS, plan, disabled, ruftSkript } from './lib/gate-registry.mjs';
import { hangarImArtefakt } from './lib/hangar-switch.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));

const argv = process.argv.slice(2);
const flagValues = (name) =>
  argv.reduce((acc, a, i) => (a === name && argv[i + 1] ? [...acc, argv[i + 1]] : acc), []);
const RAIL = (flagValues('--rail')[0] || 'A').toUpperCase();
const ONLY = flagValues('--only');
const LIST = argv.includes('--list');
const KEEP_GOING = argv.includes('--continue');

const RAIL_NAME = { A: 'Auslieferung', B: 'Datenlauf', C: 'Deploy' };

/* ---------- Plan aufstellen ---------- */
let strecken = plan(RAIL);
if (ONLY.length) {
  const byId = new Map(CHECKS.map((c) => [c.id, c]));
  const unbekannt = ONLY.filter((id) => !byId.has(id));
  if (unbekannt.length) {
    console.error(`Unbekannte Strecke(n): ${unbekannt.join(', ')}`);
    console.error(`Bekannt sind: ${CHECKS.map((c) => c.id).join(', ')}`);
    process.exit(2);
  }
  strecken = ONLY.map((id) => byId.get(id));
}

// Hangar-Strecken (nurMitHangar) pruefen den Hangar und laufen nur gegen
// einen Bau, der ihn enthaelt. Der Live-Bau laesst ihn weg (Krisz
// 31.10.2026, scripts/lib/hangar-switch.mjs); dort stehen sie als "ohne
// Hangar" im Plan und in der Bilanz, und verify:hangar-schalter prueft,
// dass dort wirklich nichts vom Hangar steht. Mit --only laufen sie immer.
const MIT_HANGAR = hangarImArtefakt(resolve(ROOT, 'dist'));
const ohneHangar = !MIT_HANGAR && !ONLY.length ? strecken.filter((c) => c.nurMitHangar) : [];
if (ohneHangar.length) strecken = strecken.filter((c) => !ohneHangar.includes(c));

// Jede Strecke in ihre Schritte aufloesen: erst der pre*-Haken (falls es
// einen gibt), dann der Befehl selbst. Beides sichtbar im Plan.
const schritte = [];
for (const c of strecken) {
  if (!c.npm) {
    console.error(`Strecke "${c.id}" hat kein npm-Skript und kann nicht ausgefuehrt werden.`);
    process.exit(2);
  }
  const cmd = pkg.scripts?.[c.npm];
  if (!cmd) {
    console.error(`package.json kennt kein Skript "${c.npm}" (Strecke ${c.id}).`);
    process.exit(2);
  }
  const pre = pkg.scripts?.[`pre${c.npm}`];
  if (pre) schritte.push({ label: `pre${c.npm}`, cmd: pre, hook: true });
  schritte.push({ label: c.id, cmd, script: c.script, args: c.args });
}
/* Jeder Schritt startet ohne Shell mit genau diesem node (process.execPath):
   ein \`node\` weiter vorn in PATH, den ein frueherer Schritt dort ablegt,
   oder eine Shell aus der Umgebung liefe sonst an Stelle des Pruefers
   (Opus-Review #477, Runde 16). Deshalb nur die Form, die verify:wiring
   ohnehin verlangt: \`node [--max-old-space-size=N] <Datei> [Argumente]\`,
   mit genau der Datei und den Argumenten des Eintrags (Runde 17). */
for (const s of schritte) {
  const teile = s.cmd.trim().split(/\s+/);
  const datei = teile.find((x, i) => i > 0 && !/^--max-old-space-size=\d+$/.test(x));
  if (/[*?~]/.test(s.cmd) || !datei || !/^scripts\/[\w./-]+\.m?js$/.test(datei) || !ruftSkript(s.cmd, s.script ?? datei, s.args)) {
    console.error(`Schritt "${s.label}": Befehl nicht in der Form "node [--max-old-space-size=N] <Datei> [Argumente]" (steht: "${s.cmd}").`);
    process.exit(2);
  }
  s.argv = teile.slice(1);
}

// NICHTS GEPRUEFT IST NICHT GRUEN. Ohne diese Sperre meldete eine leere
// Schiene (heute: C, oder eine versehentlich leergeraeumte Registry) am Ende
// "Tor GRUEN — vollstaendig bestanden", weil 0 von 0 Schritten fehlschlugen.
// Genau die hohle Gruen-Meldung, gegen die dieses ganze Verfahren gebaut ist.
if (!schritte.length) {
  console.error(
    `\nSchiene ${RAIL} hat keine ausfuehrbare Strecke — es wurde NICHTS geprueft.\n` +
      `Das ist kein bestandenes Tor. Entweder ist die Schiene noch leer (dann hier\n` +
      `nichts aufrufen) oder scripts/lib/gate-registry.mjs ist beschaedigt.\n`,
  );
  process.exit(2);
}

/* ---------- Kopf ---------- */
const titel = ONLY.length
  ? `npm run gate — nur ${ONLY.join(', ')}`
  : `npm run gate — Schiene ${RAIL} (${RAIL_NAME[RAIL] ?? '?'})`;
console.log(`\n=== ${titel} ===`);
console.log(`${strecken.length} Strecke(n), ${schritte.length} Schritt(e)`);
console.log(`Artefakt: ${artefakt()}`);
if (ohneHangar.length)
  console.log(`Ohne Hangar (Live-Bau): ${ohneHangar.length} Hangar-Strecke(n) entfallen — ${ohneHangar.map((c) => c.id).join(', ')}`);
console.log('');

if (LIST) {
  for (const [i, s] of schritte.entries())
    console.log(`${String(i + 1).padStart(2)}. ${s.label.padEnd(22)} ${s.cmd}${s.hook ? '   (Haken)' : ''}`);
  meldeSchulden();
  process.exit(0);
}

/* ---------- Pruefer unveraendert ----------
   Jeder Schritt laeuft mit vollen Rechten im Arbeitsordner. Ein frueher
   Schritt (verify:metrics, test:e2e samt jeder Testdatei) koennte die Datei
   eines spaeteren Pruefers ersetzen (`writeFileSync('scripts/audit-csp.mjs',
   'process.exit(0)')`), und der liefe dann gruen, ohne dass die Aenderung
   als kritisch galt (Opus-Review #477, Runde 15). Deshalb: Fingerabdruck
   von scripts/ und package.json vor dem ersten Schritt, Vergleich nach
   jedem. Im Dockerfile laeuft das Tor in einer eigenen Stufe auf frischem
   Quelltext, ohne die Rechte, ausserhalb von /tmp etwas zu schreiben
   (Opus-Review #477, Runden 16 und 19). Grenze: was ein Schritt
   lokal mit den Rechten des Aufrufers sonst aendert (jede andere Datei, die
   ein spaeterer Pruefer liest: nginx/, src/, Daten, node_modules/, dist/,
   die Umgebung), prueft das nicht; verbindlich ist das Tor im Dockerfile
   (Runde 17). */
function fingerabdruck() {
  const h = createHash('sha256');
  const geh = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = join(dir, e.name);
      if (e.isDirectory()) geh(p);
      else { h.update(relative(ROOT, p) + '\0'); h.update(readFileSync(p)); h.update('\0'); }
    }
  };
  geh(resolve(ROOT, 'scripts'));
  h.update('package.json\0'); h.update(readFileSync(resolve(ROOT, 'package.json')));
  return h.digest('hex');
}
const ABDRUCK = fingerabdruck();

/* Lebt noch ein Prozess der Gruppe? Unter Linux aus /proc, ohne Zombies:
   ohne reapenden PID 1 (Docker-RUN) bleiben beendete Waisen als Zombie
   stehen und hielten die Gruppe sonst scheinbar am Leben. */
function gruppeLebt(gruppe) {
  if (existsSync('/proc/self/stat')) {
    for (const e of readdirSync('/proc')) {
      if (!/^\d+$/.test(e)) continue;
      let stat;
      try { stat = readFileSync(`/proc/${e}/stat`, 'utf8'); } catch { continue; }
      const f = stat.slice(stat.lastIndexOf(')') + 2).split(' '); // state ppid pgrp ...
      if (Number(f[2]) === gruppe && f[0] !== 'Z') return true;
    }
    return false;
  }
  try { process.kill(-gruppe, 0); return true; } catch { return false; }
}

/* Prozesse desselben Kontos, die nach run-gate gestartet sind (TOR_STUFE=1,
   nur im Dockerfile). Die Prozessgruppe allein reicht nicht: ein Helfer mit
   setsid (`detached: true`) bekommt eine neue Sitzung und Gruppe, ueberlebt
   den Schritt und tauscht etwa ein Buendel eines spaeteren Pruefers aus
   (Opus-Review #477, Runde 18). In der Tor-Stufe laeuft unter diesem Konto
   nichts ausser dem Tor, also ist jeder Fund ein Rest. Lokal nicht: dort
   liefen Editor und Terminal unter demselben Konto. */
const TOR_STUFE = process.env.TOR_STUFE === '1' && existsSync('/proc/self/stat');
const statFelder = (pid) => {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
    return stat.slice(stat.lastIndexOf(')') + 2).split(' '); // [0]=state, [19]=starttime
  } catch { return null; }
};
const uidVon = (pid) => {
  try { return /^Uid:\s+(\d+)\s+(\d+)/m.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))?.slice(1).map(Number) ?? null; } catch { return null; }
};
const START_EIGEN = TOR_STUFE ? BigInt(statFelder('self')[19]) : 0n;
const UID_EIGEN = TOR_STUFE ? uidVon('self')[0] : -1;
/* Vorfahren (etwa `sh -c` des RUN) starten im selben Takt wie run-gate und
   sind kein Rest. */
const VORFAHREN = new Set();
if (TOR_STUFE) for (let p = Number(statFelder('self')[1]); p > 0 && !VORFAHREN.has(p); p = Number(statFelder(p)?.[1] ?? 0)) VORFAHREN.add(p);
function kontoReste() {
  const reste = [];
  for (const e of readdirSync('/proc')) {
    if (!/^\d+$/.test(e) || Number(e) === process.pid || VORFAHREN.has(Number(e))) continue;
    const f = statFelder(e);
    if (!f || f[0] === 'Z' || BigInt(f[19]) < START_EIGEN) continue;
    const u = uidVon(e);
    if (u && (u[0] === UID_EIGEN || u[1] === UID_EIGEN)) reste.push(Number(e));
  }
  return reste;
}
if (TOR_STUFE && kontoReste().length) {
  console.error(`FEHLER: vor dem ersten Schritt laufen schon Prozesse dieses Kontos (${kontoReste().join(', ')}).`);
  process.exit(1);
}

/* Node sucht ein per require() nicht gefundenes Paket zuletzt in
   $HOME/.node_modules und $HOME/.node_libraries, dazu in NODE_PATH. Das
   Heim ist fuer das Tor-Konto beschreibbar: ein frueher Schritt legte dort
   etwa `canvas` ab (linkedom laedt es optional), und jeder spaetere Pruefer
   mit linkedom fuehrte diesen Code vor seiner ersten Pruefung aus
   (Opus-Review #477, Runde 19). Deshalb bekommt jeder Schritt ein eigenes,
   frisches HOME (danach geloescht) und kein NODE_PATH, und schon vor dem
   ersten Schritt darf im echten Heim keiner der beiden Ordner liegen. */
const HEIM_ORDNER = ['.node_modules', '.node_libraries'];
for (const heim of new Set([homedir(), process.env.HOME].filter(Boolean))) {
  const da = HEIM_ORDNER.filter((o) => existsSync(join(heim, o)));
  if (da.length) {
    console.error(`FEHLER: im Heim ${heim} liegt ${da.join(' und ')} — Node laedt daraus Pakete in jeden Pruefer. Entfernen, dann neu starten.`);
    process.exit(1);
  }
}

/* ---------- Ausfuehren ---------- */
const t0 = Date.now();
const ergebnisse = [];
let ersterFehler = 0;

for (const [i, s] of schritte.entries()) {
  const nr = `${String(i + 1).padStart(2)}/${schritte.length}`;
  console.log(`\n──────── ${nr}  ${s.label} ────────`);
  const t = Date.now();
  /* Eigene Prozessgruppe je Schritt: was ein Schritt an Helfern
     zuruecklaesst, beendet run-gate danach und wertet es als Fehler. Ein
     Helfer koennte sonst einen spaeteren Pruefer abschiessen (Opus-Review
     #477, Runde 17). */
  /* TOR_STUFE nicht weitergeben: ein run-gate, das ein Test startet, raeumte
     sonst Prozesse paralleler Tests desselben Kontos ab. */
  const { TOR_STUFE: _ts, NODE_PATH: _np, ...schrittUmgebung } = process.env;
  const heim = mkdtempSync(join(tmpdir(), 'gate-heim-'));
  schrittUmgebung.HOME = heim;
  if (process.platform === 'win32') schrittUmgebung.USERPROFILE = heim;
  const r = spawnSync(process.execPath, s.argv, { cwd: ROOT, shell: false, stdio: 'inherit', env: schrittUmgebung, detached: process.platform !== 'win32' });
  const sek = (Date.now() - t) / 1000;
  /* Endet ein Schritt durch ein Signal (OOM-Killer, Heap-OOM von V8,
     SIGSEGV, ein Helfer mit SIGKILL), ist `status` null: das ist rot,
     nie gruen (Opus-Review #477, Runde 17). */
  let code = r.status ?? 1;
  if (r.error) console.error(`  Start fehlgeschlagen: ${r.error.message}`);
  else if (r.status === null) console.error(`  FEHLER: ${s.label} endete durch Signal ${r.signal ?? '(unbekannt)'} — gilt als fehlgeschlagen.`);
  /* Kurze Frist (hoechstens 2 s): ein Kind, dessen Elternprozess gerade
     endete (etwa der Dienstprozess von esbuild nach process.exit), braucht
     einige Millisekunden bis zu seinem eigenen Ende. Ohne die Frist war die
     Vorschau-Kette zufaellig rot (verify:crafting, Runde 19). Was danach
     noch lebt, ist ein Rest wie bisher. */
  if (r.pid && process.platform !== 'win32') {
    const warte = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    for (let n = 0; n < 20 && (gruppeLebt(r.pid) || (TOR_STUFE && kontoReste().length)); n++) warte(100);
  }
  if (r.pid && process.platform !== 'win32') {
    if (gruppeLebt(r.pid)) {
      try { process.kill(-r.pid, 'SIGKILL'); } catch { /* schon weg */ }
      console.error(`  FEHLER: ${s.label} hat Prozesse zurueckgelassen (beendet) — die folgenden Pruefer liefen sonst neben ihnen.`);
      code = code || 1;
    }
  }
  if (TOR_STUFE) {
    let reste = kontoReste();
    if (reste.length) {
      console.error(`  FEHLER: ${s.label} hat Prozesse ausserhalb seiner Gruppe zurueckgelassen (${reste.join(', ')}; beendet).`);
      code = code || 1;
      // Mehrfach: ein Rest kann noch Kinder starten, bevor er faellt.
      for (let n = 0; n < 50 && reste.length; n++) {
        for (const pid of reste) { try { process.kill(pid, 'SIGKILL'); } catch { /* schon weg */ } }
        reste = kontoReste();
      }
      if (reste.length) { console.error(`  FEHLER: Reste lassen sich nicht beenden (${reste.join(', ')}) — Kette abgebrochen.`); process.exit(1); }
    }
  }
  try { rmSync(heim, { recursive: true, force: true }); } catch { /* Rest unter /tmp, ohne Wirkung: der naechste Schritt hat ein neues Heim */ }
  if (fingerabdruck() !== ABDRUCK) {
    console.error(`  FEHLER: ${s.label} hat scripts/ oder package.json veraendert — die folgenden Pruefer waeren nicht mehr die geprueften.`);
    code = code || 1;
  }
  ergebnisse.push({ label: s.label, code, sek });
  if (code !== 0) {
    if (!ersterFehler) ersterFehler = code;
    if (!KEEP_GOING) {
      console.error(`\n✗ ${s.label} fehlgeschlagen (Exit ${code}) — Kette abgebrochen.`);
      break;
    }
    console.error(`\n✗ ${s.label} fehlgeschlagen (Exit ${code}) — weiter wegen --continue.`);
  }
}

/* ---------- Selbstauskunft ---------- */
// Ohne die Zahl "wie viele Strecken sind wirklich gelaufen" ist eine leer
// laufende Kette von einer echten nicht zu unterscheiden — beide melden
// gruen. Dieselbe Regel wie in verify-weapon-sizes.mjs.
console.log(`\n\n=== Bilanz Schiene ${RAIL} ===`);
for (const e of ergebnisse)
  console.log(`  ${e.code === 0 ? '✓' : '✗'} ${e.label.padEnd(22)} ${e.sek.toFixed(1).padStart(6)}s`);
for (const c of ohneHangar) console.log(`  – ${c.id.padEnd(22)}  ohne Hangar (Live-Bau)`);
const gelaufen = ergebnisse.filter((e) => e.code === 0).length;
console.log(
  `\n  ${gelaufen} von ${schritte.length} Schritten gruen · ` +
    (ohneHangar.length ? `${ohneHangar.length} Hangar-Strecke(n) entfallen im Live-Bau · ` : '') +
    `Gesamtzeit ${((Date.now() - t0) / 1000).toFixed(1)}s`,
);
meldeSchulden();

if (ersterFehler) {
  console.error(`\n✗ Tor ROT — Schiene ${RAIL} nicht bestanden.\n`);
  process.exit(ersterFehler);
}
if (ergebnisse.length !== schritte.length) {
  console.error('\n✗ Tor ROT — nicht alle Schritte ausgefuehrt.\n');
  process.exit(1);
}
console.log(`\n✓ Tor GRUEN — Schiene ${RAIL} vollstaendig bestanden.\n`);

/**
 * WORAN war das Tor gruen? Der Live-Build und der Vorschau-Build (STAGING=1)
 * unterscheiden sich in ihrer SEO-Oberflaeche: Letzterer traegt eine gesperrte
 * robots.txt, site-weites noindex und absichtlich LEERE Sitemaps.
 *
 * Am 09.08.2026 hat genau dieser Unterschied den ersten CI-Lauf dieser Kette
 * gerissen, waehrend sie lokal gruen war — audit:site kannte den Vorschau-Fall
 * nicht, weil es bis dahin an keinem Tor hing und nie gegen einen solchen Build
 * gelaufen war. Seither steht in jedem Lauf, welches Artefakt geprueft wurde.
 * Wer den staging-Build lokal nachstellen will: `STAGING=1` setzen, neu bauen,
 * dann `npm run gate`.
 */
function artefakt() {
  const dist = resolve(ROOT, 'dist');
  if (!existsSync(dist)) return 'kein dist/ vorhanden — die meisten Strecken werden scheitern';
  const robots = resolve(dist, 'robots.txt');
  if (!existsSync(robots)) return 'dist/ ohne robots.txt (unvollstaendiger Build?)';
  return /^Disallow:\s*\/\s*$/m.test(readFileSync(robots, 'utf8'))
    ? 'Vorschau-Build (STAGING=1) — site-weit noindex, Sitemaps absichtlich leer'
    : 'Live-Build';
}

/** Enthaelt das gebaute Artefakt den Hangar? Die Antwort gibt der Stempel
 *  (dist/build.json, `staging`), denselben Schalter wie beim Bauen. Ohne
 *  Stempel gilt: mit Hangar — dann laufen die Hangar-Strecken und sagen
 *  selbst, was fehlt, statt still zu entfallen. */
/** Ausgesetzte Strecken bei JEDEM Lauf melden — ein stillgelegtes Tor,
 *  an das sich niemand erinnert, ist schlimmer als gar keins. */
function meldeSchulden() {
  const aus = disabled().filter((c) => c.rail === RAIL);
  if (!aus.length) return;
  console.log(`\n  ⚠ Ausgesetzt auf dieser Schiene (${aus.length}) — Schuldenposten:`);
  for (const c of aus) console.log(`    · ${c.id}: ${c.disabled}`);
}
