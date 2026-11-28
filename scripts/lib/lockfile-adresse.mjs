/* Bindet einen Eintrag eines npm-Lockfiles an genau sein Paket.
   npm ci prueft nur, dass das Tarball zum Hash passt, und den Hash
   schreibt der PR im selben Lockfile. Ein Eintrag node_modules/js-yaml,
   der auf das Tarball eines anderen Pakets zeigt (mit dessen Hash), ginge
   so durch (Opus-Review #477, Runde 17). Deshalb muss die Adresse genau
   das Paket des Pfads in genau der Version nennen. Bei einem Alias
   (`"x": "npm:y@1"`) steht der echte Name unter `name`.
   Genutzt von scripts/verify-supply-chain.mjs. */
export const REGISTRY = 'https://registry.npmjs.org/';
const NAME = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i;

/** Erwartete Adresse fuer den Eintrag `pfad` (z. B. node_modules/a/node_modules/@s/b), oder null. */
export function erwarteteAdresse(pfad, eintrag) {
  const merk = 'node_modules/';
  const i = pfad.lastIndexOf(merk);
  if (i < 0) return null;
  const paket = eintrag?.name || pfad.slice(i + merk.length);
  if (!NAME.test(paket) || typeof eintrag?.version !== 'string' || !/^[\w.+-]+$/.test(eintrag.version)) return null;
  return `${REGISTRY}${paket}/-/${paket.slice(paket.lastIndexOf('/') + 1)}-${eintrag.version}.tgz`;
}
