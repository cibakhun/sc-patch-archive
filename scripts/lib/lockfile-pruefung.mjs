/* Prueft ein npm-Lockfile, bevor irgendetwas daraus installiert wird.
   Zwei Aufrufer: scripts/pruefe-lockfile.mjs im Dockerfile VOR `npm ci`
   (Stufe deps, als root, mit dem node des angehefteten Basis-Images) und
   scripts/verify-supply-chain.mjs im Tor. Nur node:-Module und
   lockfile-adresse.mjs: in der Stufe deps gibt es noch kein node_modules.

   Warum vor npm ci (Opus-Review #477, Runde 20): Bis Runde 19 lief nach
   `npm ci --ignore-scripts` noch `npm rebuild esbuild sharp` als root, und
   gebunden wurde erst im Tor. rebuild waehlt nach dem Ordnernamen in jeder
   Tiefe, traf also auch einen gebuendelten Ordner `esbuild` eines neuen
   Pakets, und ein fremdes Tarball unter node_modules/esbuild lief, bevor
   die Adresspruefung es sah. Jetzt laeuft im Dockerfile gar kein
   Install-Skript mehr (esbuild findet sein Binaerpaket @esbuild/<plattform>
   ohne postinstall, sharp 0.34 bringt @img/sharp-* vorgebaut mit), und
   jede Quelle ist gebunden, bevor npm ci ein Tarball holt: das schliesst
   auch git- und file:-Quellen aus, deren `prepare` npm ci trotz
   --ignore-scripts startet. */
import { aliaseAus, erwarteteAdresse, REGISTRY } from './lockfile-adresse.mjs';

/* Eintraege mit Install-Skript, die ohne ihr Skript laufen (gemessen,
   Runde 20: esbuild-API und -Binary, sharp erzeugt ein PNG). Der Pfad ist
   genau dieser Ordner, das Paket genau dieses; kein gebuendelter Eintrag.
   Gebuendelte Eintraege reissen ohnehin (lockfilePruefen).
   Ein neuer Eintrag mit Install-Skript reisst: sonst fehlte ihm still
   sein Skript. Die Liste aendert nur ein PR an dieser Datei, und der ist
   kritisch (KRITISCHE_PFADE). Verliert ein Eintrag seinen Anlass (Pfad
   fehlt oder hat kein Skript mehr), reisst es ebenfalls. */
export const OHNE_SKRIPT = new Map([
  ['node_modules/esbuild', 'esbuild'],
  ['node_modules/vite/node_modules/esbuild', 'esbuild'],
  ['node_modules/sharp', 'sharp'],
]);

/* Pakete, die Pruefer des Tors selbst laden (verify:supply-chain liest
   YAML mit js-yaml, der Bau buendelt mit esbuild). Unter der Wurzel nie
   per Alias ausgetauscht: sonst bestimmte fremder Code das Urteil des
   Pruefers, auch ueber die Lockfiles von discord/ (Opus-Review #477,
   Runde 23). */
export const TOR_PAKETE = ['js-yaml', 'esbuild'];

/* Wie npm: `os` nennt erlaubte Systeme, `!x` verbietet eines; nur
   Verbote (["!win32"]) heisst "alle anderen", also auch Linux (Runde 21).
   Nicht auf Linux etwa fsevents (["darwin"]). */
export function aufLinux(p) {
  // npm-install-checks: eine Zeichenkette ist eine Liste, ["any"] heisst alle (Runde 22).
  const os = typeof p.os === 'string' ? [p.os] : p.os;
  if (!Array.isArray(os) || os.length === 0) return true;
  if (os.length === 1 && os[0] === 'any') return true;
  if (os.includes('!linux')) return false;
  const erlaubt = os.filter((o) => !String(o).startsWith('!'));
  return erlaubt.length === 0 || erlaubt.includes('linux');
}

/** Herkunft und Bindung jedes Eintrags. `pkg` ist die package.json neben
    dem Lockfile (fuer Aliase). Liefert { fehler, pakete }. */
export function lockfilePruefen(lock, pkg, datei) {
  const fehler = [];
  const need = (ok, msg) => { if (!ok) fehler.push(msg); return ok; };
  need(lock?.lockfileVersion >= 2, `${datei}: lockfileVersion ${lock?.lockfileVersion} — ohne "packages"-Tabelle ist nichts pruefbar (npm >= 7 neu sperren)`);
  const aliase = aliaseAus(pkg);
  for (const t of TOR_PAKETE) need(!aliase.has(t), `${datei}: package.json nennt ${t} als Alias (npm:${aliase.get(t)}) — ein Pruefer des Tors laedt ${t}, ein Alias tauschte seinen Code aus`);
  let pakete = 0;
  for (const [name, p] of Object.entries(lock?.packages || {})) {
    if (name === '') continue;
    // Ein Verweis auf einen Ordner (Workspace, file:) kaeme nicht von der Registry.
    if (!need(!p.link, `${datei}: ${name} ist ein Verweis auf ${p.resolved ?? 'einen Ordner'} — lokale Quellen umgehen die Bindung`)) continue;
    /* Gebuendelt: npm ci holt einen solchen Eintrag trotzdem von seiner
       `resolved`-Adresse, von jedem Server, in jeder Tiefe (Opus-Review #477,
       Runde 21). Die Lockfiles haben heute keinen; wer einen braucht, muss
       ihn hier erst binden. */
    if (!need(!p.inBundle, `${datei}: ${name} ist gebuendelt (inBundle) — npm ci holte ihn von ${p.resolved ?? 'seiner Adresse'}, ohne dass ihn hier etwas bindet`)) continue;
    pakete++;
    const unterWurzel = TOR_PAKETE.find((t) => name === `node_modules/${t}`);
    need(!unterWurzel || p.name === undefined || p.name === unterWurzel,
      `${datei}: ${name} traegt das Paket ${p.name} — ein Pruefer des Tors laedt ${unterWurzel} von dort`);
    need(typeof p.resolved === 'string' && p.resolved.startsWith(REGISTRY),
      `${datei}: ${name} kommt nicht von ${REGISTRY} (${p.resolved ?? 'ohne resolved'}) — Git-, Tarball- und Spiegelquellen umgehen die Registry-Signatur`);
    need(/^sha512-[A-Za-z0-9+/]+=*$/.test(p.integrity || ''),
      `${datei}: ${name} ohne sha512-Integritaet (${p.integrity ?? 'fehlt'}) — npm ci koennte ein ausgetauschtes Paket nicht erkennen`);
    // Adresse = Paket des Pfads in seiner Version (lockfile-adresse.mjs, Runde 17).
    const erwartet = erwarteteAdresse(name, p, aliase);
    need(erwartet !== null && p.resolved === erwartet,
      `${datei}: ${name} zeigt auf ${p.resolved ?? 'nichts'}, erwartet ${erwartet ?? '(Name oder Version nicht lesbar)'} — Pfad, Name, Version und Adresse muessen dasselbe Paket nennen`);
  }
  /* Ohne "packages" (etwa nur die alte Tabelle "dependencies") liest die
     Schleife nichts, npm ci installierte aber aus "dependencies" jede
     Quelle. Hier statt nur beim Aufrufer, damit beide Aufrufer je Lockfile
     sperren, auch verify:supply-chain (Opus-Review #477, Runde 24). */
  const tabelle = lock?.packages;
  need(tabelle !== null && typeof tabelle === 'object' && !Array.isArray(tabelle), `${datei}: keine "packages"-Tabelle — nichts pruefbar, npm ci laese eine andere Tabelle`);
  need(pakete > 0, `${datei}: keine Pakete gelesen`);
  return { fehler, pakete };
}

/** Jeder Eintrag mit Install-Skript (auf Linux) steht in OHNE_SKRIPT, genau
    auf seinem Pfad, als genau sein Paket, nicht gebuendelt. Liefert
    { fehler, mitSkript }. */
export function installSkriptePruefen(lock, datei) {
  const fehler = [];
  const need = (ok, msg) => { if (!ok) fehler.push(msg); return ok; };
  const pakete = lock?.packages || {};
  let mitSkript = 0;
  for (const [pfad, p] of Object.entries(pakete)) {
    if (!pfad || !p.hasInstallScript || !aufLinux(p)) continue;
    mitSkript++;
    need(OHNE_SKRIPT.has(pfad) && !p.inBundle && (p.name === undefined || p.name === OHNE_SKRIPT.get(pfad)),
      `${datei}: ${pfad}${p.name ? ` (${p.name})` : ''}${p.inBundle ? ' (gebuendelt)' : ''} hat ein Install-Skript und steht nicht in OHNE_SKRIPT (scripts/lib/lockfile-pruefung.mjs) — im Dockerfile laeuft keines; braucht das Paket sein Skript, fehlt es still`);
  }
  for (const [pfad, paket] of OHNE_SKRIPT) {
    const p = pakete[pfad];
    need(p && p.hasInstallScript && !p.inBundle && (p.name === undefined || p.name === paket),
      `${datei}: OHNE_SKRIPT nennt ${pfad} (${paket}), das Lockfile hat dort ${p ? 'kein Install-Skript dieses Pakets' : 'keinen Eintrag'} — Ausnahme ohne Anlass, Eintrag streichen`);
  }
  return { fehler, mitSkript };
}
