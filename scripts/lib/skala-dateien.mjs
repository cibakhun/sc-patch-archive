// Die Quelldateien, deren CSS mit der Seite wächst (verify:skala, _px-zu-rem).
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function alle(dir, test, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) alle(p, test, out);
    else if (test(n)) out.push(p);
  }
  return out;
}

/**
 * assets/*.css, jedes .astro und .css unter src/ und die Stilblätter in
 * src/lib/*.ts (export const …_CSS = `…`).
 * @param {string} root Wurzel des Repos
 * @returns {string[]}
 */
export function skalaDateien(root) {
  return [
    ...readdirSync(join(root, 'assets')).filter((n) => n.endsWith('.css')).map((n) => join(root, 'assets', n)),
    ...alle(join(root, 'src'), (n) => n.endsWith('.astro') || n.endsWith('.css')),
    ...readdirSync(join(root, 'src/lib')).filter((n) => n.endsWith('.ts')).map((n) => join(root, 'src/lib', n)),
  ].sort();
}
