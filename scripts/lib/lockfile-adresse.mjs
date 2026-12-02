/* Bindet einen Eintrag eines npm-Lockfiles an genau sein Paket.
   npm ci prueft nur, dass das Tarball zum Hash passt, und den Hash
   schreibt der PR im selben Lockfile. Ein Eintrag node_modules/js-yaml,
   der auf das Tarball eines anderen Pakets zeigt (mit dessen Hash), ginge
   so durch (Opus-Review #477, Runde 17). Deshalb muss die Adresse genau
   das Paket des Pfads in genau der Version nennen. Bei einem Alias
   (`"x": "npm:y@1"`) steht der echte Name unter `name`. Den nimmt die
   Bindung nur an, wenn die package.json neben dem Lockfile genau diesen
   Alias nennt: sonst legte ein Eintrag node_modules/is-number mit
   `"name": "kind-of"` ein fremdes Paket unter einen bekannten Pfad
   (Opus-Review #477, Runde 18). Ein Alias der package.json gilt nur fuer
   den Eintrag direkt unter der Wurzel, nicht fuer jeden Ordner gleichen
   Namens in der Tiefe (Runde 19). Genutzt von scripts/verify-supply-chain.mjs. */
export const REGISTRY = 'https://registry.npmjs.org/';
const NAME = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i;

/** Aliase aus einer package.json: Ordnername -> echter Paketname, nur fuer
    Angaben der Form "npm:<name>@<version>". */
export function aliaseAus(pkg) {
  const aliase = new Map();
  for (const feld of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    for (const [ordner, angabe] of Object.entries(pkg?.[feld] || {})) {
      const m = /^npm:((?:@[^/@\s]+\/)?[^/@\s]+)@/.exec(typeof angabe === 'string' ? angabe : '');
      if (m) aliase.set(ordner, m[1]);
    }
  }
  return aliase;
}

/** Erwartete Adresse fuer den Eintrag `pfad` (z. B. node_modules/a/node_modules/@s/b), oder null.
    `aliase` aus aliaseAus(package.json); ein `name`, den sie nicht nennen, ist null. */
export function erwarteteAdresse(pfad, eintrag, aliase = new Map()) {
  const merk = 'node_modules/';
  const i = pfad.lastIndexOf(merk);
  if (i < 0) return null;
  const ordner = pfad.slice(i + merk.length);
  // Aliase der package.json gelten nur direkt unter der Wurzel (Runde 19).
  const alias = pfad === merk + ordner ? aliase.get(ordner) : undefined;
  if (eintrag?.name !== undefined && eintrag.name !== ordner && alias !== eintrag.name) return null;
  const paket = eintrag?.name || ordner;
  if (!NAME.test(paket) || typeof eintrag?.version !== 'string' || !/^[\w.+-]+$/.test(eintrag.version)) return null;
  return `${REGISTRY}${paket}/-/${paket.slice(paket.lastIndexOf('/') + 1)}-${eintrag.version}.tgz`;
}
