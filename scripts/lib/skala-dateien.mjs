// Die Quelldateien, deren CSS mit der Seite wächst (verify:skala, _px-zu-rem).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { eigenesDokumentOhneWurzel } from './css-skala.mjs';

function alle(dir, test, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) alle(p, test, out);
    else if (test(n)) out.push(p);
  }
  return out;
}

function kandidaten(root) {
  return [
    ...readdirSync(join(root, 'assets')).filter((n) => n.endsWith('.css')).map((n) => join(root, 'assets', n)),
    ...alle(join(root, 'src'), (n) => n.endsWith('.astro') || n.endsWith('.css')),
    ...readdirSync(join(root, 'src/lib')).filter((n) => n.endsWith('.ts')).map((n) => join(root, 'src/lib', n)),
  ].sort();
}

/**
 * assets/*.css, jedes .astro und .css unter src/ und die Stilblätter in
 * src/lib/*.ts (export const …_CSS = `…`).
 *
 * Nicht dabei, mit Absicht:
 *   · .astro, die ihr eigenes <html> ohne die 18-px-Wurzel schreiben
 *     (dokumenteOhneWurzel): dort ist 1rem 16 px, ihre px bleiben px.
 *   · assets/hangar-terminal.js (TERM_CSS): das Blatt geht nur in die Seite
 *     IM Terminal. Die rendert in den Pixeln eines 1080p-Fensters (Wurzel
 *     18 px, TERM_CSS hält sie dort fest), und das Terminal wächst als
 *     Ganzes über --term-s. Ein px dort ist auf jedem Schirm richtig.
 * @param {string} root Wurzel des Repos
 * @returns {string[]}
 */
export function skalaDateien(root) {
  return kandidaten(root).filter((f) => !eigenesDokumentOhneWurzel(f, readFileSync(f, 'utf8')));
}

/** Die .astro mit eigenem <html> ohne 18-px-Wurzel (verify:skala [6]). */
export function dokumenteOhneWurzel(root) {
  return kandidaten(root).filter((f) => eigenesDokumentOhneWurzel(f, readFileSync(f, 'utf8')));
}
