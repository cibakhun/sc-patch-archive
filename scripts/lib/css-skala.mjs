/* ============================================================
   css-skala.mjs — welche Pixelmaße mit der Seite wachsen müssen

   Grundlage für das Tor verify:skala und das Umstellwerkzeug
   scripts/_px-zu-rem.mjs. Beide lesen CSS mit DIESEM Leser, damit das
   Werkzeug genau das umstellt, was das Tor danach zählt.

   Anlass (03.12.2026, Krisz): „bei höheren auflösungsmonitore sind die
   schriften zu klein … ich habe 1080p da sieht alles richtig aus aber
   kumpel hat zb 2k und bei ihm ist alles klein". Ein 27-Zoll-Schirm mit
   2560 × 1440 bei 100 % Windows-Skalierung meldet dem Browser 2560 CSS-px.
   18-px-Schrift stand dort rund ein Sechstel kleiner auf dem Glas als auf
   einem 24-Zoll-1080p-Schirm, und die Seite nutzte ein Drittel weniger
   ihrer Fläche (Umami 06.10.2026: rund 20 % der Besucher an 2560 × 1440).

   Die Wurzel (Layout.astro, „Großbild") wächst ab 1921 px linear mit der
   Breite: 1920 → 18 px, 2560 → 22,5 px (× 1,25), 3840 → 31,5 px (× 1,75).
   × 1,25 liegt zwischen „gleich groß auf dem Glas" (× 1,19) und „gleicher
   Anteil am Schirm" (× 1,33). Die Höhe deckelt bei 1,77vh, damit ein
   Breitbild 3440 × 1440 nahe an 1440p liest (25,5 px) und nicht wie 4K. Bis 1920 px greift
   die Regel nicht (min-width: 1921px), dort bleibt jeder Pixel.

   Warum: Ab 1921 px Fensterbreite wächst die Wurzelschrift (Layout.astro,
   Abschnitt „Großbild“). Alles in rem wächst mit; ein Kasten in px nicht.
   Auf 2560 px stand dann 22,5-px-Schrift in einem Kasten, der für 18 px
   gebaut war: umbrechende Knöpfe, abgeschnittene Etiketten. Deshalb steht
   jedes Maß, das Text trägt oder Abstand macht, als calc(Nrem / 18) da: bei
   18-px-Wurzel exakt N px (bis 1920 px ändert sich kein Pixel), darüber
   wächst es im selben Verhältnis wie die Schrift. N bleibt der Pixelwert
   bei 1080p und damit lesbar.

   NICHT umgestellt (bleibt px, mit Absicht):
   · Medienabfragen: sie messen das echte Fenster, nicht die Seite.
   · Werte unter 3 px: Haarlinien, 1-px-Fugen, 2-px-Ränder. Die rundet
     der Browser ohnehin auf ganze Gerätepixel; skaliert würden sie
     unscharf, gewachsen sähe sie niemand.
   · Zierrat ohne Einfluss auf den Platz: Rahmen, Radien, Schatten,
     Filter, Masken, Hintergründe, Verschiebungen (transform), Zuschnitte
     (clip-path). Er bleibt in px etwas zierlicher, verdrängt aber nichts.
   · Eigenschaften, die Zierrat tragen (SCHATTEN_VARS unten).
   ============================================================ */

/** Eigenschaften, deren px mitwachsen müssen (Platz, Abstand, Schrift). */
export const SKALA_PROPS = new Set([
  'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
  'inline-size', 'block-size', 'min-inline-size', 'max-inline-size', 'min-block-size', 'max-block-size',
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'padding-inline', 'padding-inline-start', 'padding-inline-end', 'padding-block', 'padding-block-start', 'padding-block-end',
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'margin-inline', 'margin-inline-start', 'margin-inline-end', 'margin-block', 'margin-block-start', 'margin-block-end',
  'gap', 'row-gap', 'column-gap', 'grid-gap', 'grid-row-gap', 'grid-column-gap',
  'grid', 'grid-template', 'grid-template-columns', 'grid-template-rows', 'grid-auto-columns', 'grid-auto-rows',
  'flex', 'flex-basis',
  'top', 'right', 'bottom', 'left', 'inset', 'inset-inline', 'inset-block',
  'inset-inline-start', 'inset-inline-end', 'inset-block-start', 'inset-block-end',
  'font', 'font-size', 'line-height', 'letter-spacing', 'word-spacing', 'text-indent',
  'scroll-margin', 'scroll-margin-top', 'scroll-margin-right', 'scroll-margin-bottom', 'scroll-margin-left',
  'scroll-margin-block', 'scroll-margin-block-start', 'scroll-margin-block-end',
  'scroll-margin-inline', 'scroll-margin-inline-start', 'scroll-margin-inline-end',
  'scroll-padding', 'scroll-padding-top', 'scroll-padding-right', 'scroll-padding-bottom', 'scroll-padding-left',
  'scroll-padding-block', 'scroll-padding-block-start', 'scroll-padding-block-end',
  'scroll-padding-inline', 'scroll-padding-inline-start', 'scroll-padding-inline-end',
  'columns', 'column-width', 'border-spacing',
  'contain-intrinsic-size', 'contain-intrinsic-width', 'contain-intrinsic-height',
  'contain-intrinsic-block-size', 'contain-intrinsic-inline-size',
]);

/** Eigene Eigenschaften, die Schatten oder Glanz tragen, kein Maß. */
export const SCHATTEN_VARS = new Set(['--glow', '--shadow-1', '--shadow-2', '--shadow-3', '--hg-rim', '--hg-lift']);

/**
 * Benannte Ausnahme: ein Kommentar /* skala: Anlass *\/ im Wert hält dessen
 * px fest (etwa die Wurzelschrift selbst, in der rem ein Zirkel wäre). Das
 * Tor listet jede mit Anlass und reißt, wenn sie kein px mehr hält.
 */
export const AUSNAHME = /\/\*\s*skala:([^*]*)\*\//;

/** Ab diesem Betrag wächst ein px-Wert mit (darunter: Haarlinien). */
export const AB_PX = 3;

const MATHE = new Set(['calc', 'min', 'max', 'clamp', '-webkit-calc', '']);
const IDENT = /[A-Za-z0-9_\-]/;

/** Zählt eine Eigenschaft zu den mitwachsenden? */
export function skaliert(prop) {
  const p = prop.trim().toLowerCase();
  if (p.startsWith('--')) return !SCHATTEN_VARS.has(p);
  return SKALA_PROPS.has(p);
}

/**
 * Geht durch einen Wert und meldet jedes px-Maß mit Stelle, Zahl und ob es
 * in einer Rechenfunktion steht. url(), Zeichenketten und Kommentare zählen
 * nicht.
 *   pxImWert('calc(100% - 12px) 4px') → [{ i: 12, len: 4, zahl: '12', mathe: true }, { …'4'… mathe: false }]
 */
export function pxImWert(v) {
  const funde = [];
  const stapel = []; // Funktionsnamen offener Klammern
  let i = 0;
  while (i < v.length) {
    const c = v[i];
    if (c === '/' && v[i + 1] === '*') { const e = v.indexOf('*/', i + 2); i = e < 0 ? v.length : e + 2; continue; }
    if (c === '"' || c === "'") { i = endeZeichenkette(v, i); continue; }
    if (c === '(') {
      let j = i; while (j > 0 && IDENT.test(v[j - 1])) j--;
      const name = v.slice(j, i).toLowerCase();
      if (name === 'url') { const e = v.indexOf(')', i); i = e < 0 ? v.length : e + 1; continue; }
      stapel.push(name); i++; continue;
    }
    if (c === ')') { stapel.pop(); i++; continue; }
    // Zahl am Wortanfang (nicht Teil eines Namens wie --a-12px oder #12px)
    const davor = i > 0 ? v[i - 1] : '';
    const start = (c === '-' || c === '+') && /[0-9.]/.test(v[i + 1] ?? '') ? i : (/[0-9.]/.test(c) ? i : -1);
    if (start >= 0 && !(davor && (IDENT.test(davor) || davor === '.' || davor === '#' || davor === '%'))) {
      // Einheiten sind in CSS gross/klein-blind: 12PX ist 12px.
      const m = /^[-+]?(\d+\.?\d*|\.\d+)(px)?(?![A-Za-z0-9_%\-])/i.exec(v.slice(i));
      const m2 = m ? null : /^[-+]?(\d+\.?\d*|\.\d+)[A-Za-z%]*/.exec(v.slice(i));
      if (m && m[2]) {
        const zahl = m[0].slice(0, -2);
        const mathe = stapel.length > 0 && stapel.some((n) => MATHE.has(n)) && MATHE.has(stapel[stapel.length - 1]);
        funde.push({ i, len: m[0].length, zahl, mathe });
        i += m[0].length; continue;
      }
      i += (m ? m[0].length : m2 ? m2[0].length : 1); continue;
    }
    i++;
  }
  return funde;
}

function endeZeichenkette(s, i) {
  const q = s[i];
  let j = i + 1;
  while (j < s.length && s[j] !== q) { if (s[j] === '\\') j++; j++; }
  return j + 1;
}

/** calc(Nrem / 18) bzw. in einer Rechenfunktion Nrem / 18 */
export function alsRem(zahl, mathe) {
  const n = zahl.startsWith('+') ? zahl.slice(1) : zahl;
  return mathe ? `${n}rem / 18` : `calc(${n}rem / 18)`;
}

/** rem-Wert für Abfragen (@container), auf 6 Stellen gerundet zur sicheren Seite */
export function alsRemDezimal(zahl, richtung) {
  const r = Number(zahl) / 18;
  const f = 1e6;
  const g = richtung === 'max' ? Math.ceil(r * f) / f : Math.floor(r * f) / f;
  return `${String(g).replace(/^0\./, '.')}rem`;
}

/**
 * Liest ein Stück CSS (Datei, <style>-Block oder style-Attribut) und ruft
 * fuerWert(prop, wertStart, wertEnde) für jede Deklaration, fuerAbfrage(start,
 * ende) für jede @container-Vorbedingung. Kommentare, Zeichenketten und
 * Klammern werden respektiert; ${…} (Vorlagen in TS) gilt als undurchsichtig.
 */
export function durchlaufeCss(css, { fuerWert, fuerAbfrage } = {}) {
  let i = 0, stmt = 0, tiefe = 0;
  const n = css.length;
  while (i < n) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') { const e = css.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; if (css.slice(stmt, i).trim().startsWith('/*')) stmt = i; continue; }
    if (c === '"' || c === "'") { i = endeZeichenkette(css, i); continue; }
    if (c === '$' && css[i + 1] === '{') { let d = 1, j = i + 2; while (j < n && d) { if (css[j] === '{') d++; else if (css[j] === '}') d--; j++; } i = j; continue; }
    if (c === '(') { tiefe++; i++; continue; }
    if (c === ')') { tiefe = Math.max(0, tiefe - 1); i++; continue; }
    if (tiefe === 0 && (c === '{' || c === '}' || c === ';')) {
      const text = css.slice(stmt, i);
      if (c === '{') {
        const t = ohneKommentare(text).trim();
        if (/^@container\b/i.test(t) && fuerAbfrage) fuerAbfrage(stmt, i);
      } else {
        deklaration(css, stmt, i, fuerWert);
      }
      i++; stmt = i; continue;
    }
    i++;
  }
  if (stmt < n) deklaration(css, stmt, n, fuerWert);
}

function ohneKommentare(s) { return s.replace(/\/\*[\s\S]*?\*\//g, ''); }

function deklaration(css, a, b, fuerWert) {
  if (!fuerWert) return;
  const text = css.slice(a, b);
  // führende Kommentare und Leerraum überspringen
  let k = 0;
  for (;;) {
    while (k < text.length && /\s/.test(text[k])) k++;
    if (text.startsWith('/*', k)) { const e = text.indexOf('*/', k + 2); k = e < 0 ? text.length : e + 2; continue; }
    break;
  }
  if (text[k] === '@') return;
  const doppel = text.indexOf(':', k);
  if (doppel < 0) return;
  const prop = text.slice(k, doppel).trim();
  if (!/^-{0,2}[A-Za-z][A-Za-z0-9_\-]*$/.test(prop)) return;
  fuerWert(prop, a + doppel + 1, b);
}

/**
 * Stellt px in skalierenden Eigenschaften auf calc(Nrem / 18) um.
 * @returns {{ css: string, n: number }}
 */
export function stelleUm(css) {
  const ersatz = [];
  durchlaufeCss(css, {
    fuerWert(prop, a, b) {
      if (!skaliert(prop) || AUSNAHME.test(css.slice(a, b))) return;
      for (const f of pxImWert(css.slice(a, b))) {
        if (Math.abs(Number(f.zahl)) < AB_PX) continue;
        ersatz.push([a + f.i, a + f.i + f.len, alsRem(f.zahl, f.mathe)]);
      }
    },
    fuerAbfrage(a, b) {
      const t = css.slice(a, b);
      const re = /\b(min|max)-(width|height|inline-size|block-size)\s*:\s*(\d+(?:\.\d+)?)px/gi;
      let m;
      while ((m = re.exec(t))) {
        const s = a + m.index + m[0].length - m[3].length - 2;
        ersatz.push([s, s + m[3].length + 2, alsRemDezimal(m[3], m[1].toLowerCase())]);
      }
    },
  });
  ersatz.sort((x, y) => y[0] - x[0]);
  let out = css;
  for (const [s, e, r] of ersatz) out = out.slice(0, s) + r + out.slice(e);
  return { css: out, n: ersatz.length };
}

/**
 * Zählt die px-Maße, die mitwachsen müssten, aber px geblieben sind.
 * Benannte Ausnahmen landen in `ausnahmen` statt im Rest.
 * @returns {Array<{ prop: string, wert: string, at: number }>}
 */
export function restPx(css, ausnahmen = []) {
  const rest = [];
  durchlaufeCss(css, {
    fuerWert(prop, a, b) {
      if (!skaliert(prop)) return;
      const wert = css.slice(a, b);
      const m = AUSNAHME.exec(wert);
      if (m) {
        const px = pxImWert(wert).filter((f) => Math.abs(Number(f.zahl)) >= AB_PX).length;
        ausnahmen.push({ prop, anlass: m[1].trim(), px, at: a });
        return;
      }
      for (const f of pxImWert(wert)) {
        if (Math.abs(Number(f.zahl)) < AB_PX) continue;
        rest.push({ prop, wert: `${f.zahl}px`, at: a + f.i });
      }
    },
    fuerAbfrage(a, b) {
      const t = css.slice(a, b);
      const re = /\b(?:min|max)-(?:width|height|inline-size|block-size)\s*:\s*(\d+(?:\.\d+)?)px/gi;
      let m;
      while ((m = re.exec(t))) rest.push({ prop: '@container', wert: `${m[1]}px`, at: a + m.index });
    },
  });
  return rest;
}

/**
 * Die CSS-Stücke einer Quelldatei: ganze .css-Datei; in .astro jeder
 * <style>-Block und jedes style="…"; in .ts die Vorlagen (`…`), die nach CSS
 * aussehen. Liefert [start, ende) in der Datei.
 */
export function cssStuecke(datei, text) {
  if (datei.endsWith('.css')) return [[0, text.length]];
  const st = [];
  if (datei.endsWith('.astro')) {
    // Kommentare (JS, JSX, HTML) für die Suche nach Tags leeren, gleiche
    // Länge: „stellt ein <style> vor <nav>" in einem Kommentar ist kein Tag.
    const blank = (s) => s.replace(/[^\n]/g, ' ');
    const such = text
      .replace(/<!--[\s\S]*?-->/g, blank)
      .replace(/\/\*[\s\S]*?\*\//g, blank)
      .replace(/(^|[\s;{}(),])\/\/[^\n]*/g, (m0, a) => a + blank(m0.slice(a.length)));
    const re = /<style\b[^>]*>([\s\S]*?)<\/style>/g;
    let m;
    while ((m = re.exec(such))) {
      const a = m.index + m[0].indexOf('>') + 1;
      st.push([a, a + m[1].length]);
    }
    const ra = /\sstyle="([^"]*)"/g;
    while ((m = ra.exec(such))) {
      if (!/\d+px/i.test(m[1])) continue;
      const a = m.index + m[0].indexOf('"') + 1;
      st.push([a, a + m[1].length]);
    }
    // style={`…`}: ${…} gilt im Leser als undurchsichtig, feste px darin zählen.
    const rv = /\sstyle=\{`([^`]*)`\}/g;
    while ((m = rv.exec(such))) {
      if (!/\d+px/i.test(m[1])) continue;
      const a = m.index + m[0].indexOf('`') + 1;
      st.push([a, a + m[1].length]);
    }
    return st;
  }
  if (/\.(ts|mjs|js)$/.test(datei)) {
    // Stilblätter als Konstante: export const X_CSS = `…` bis zur Zeile `;
    const re = /\bconst\s+[A-Z][A-Z0-9_]*CSS\s*=\s*`/g;
    let m;
    while ((m = re.exec(text))) {
      const a = m.index + m[0].length;
      const e = text.indexOf('\n`;', a);
      if (e > a) st.push([a, e + 1]);
    }
    return st;
  }
  return st;
}

/**
 * Größen im Attribut von <svg> und <img> (width="14", height={w}). Ein
 * Attribut ist px und wächst nicht mit; Layout.astro hebt jeden festen Wert
 * ab 1921 px über eine :where()-Regel an (verify:skala [5]).
 * @returns {{tag: string, attr: string, wert: string, fest: number|null, at: number}[]}
 *   fest: die Zahl bei einem festen Wert in px (auch "24px"), sonst null
 *   (Ausdruck, %, em).
 */
export function bildAttribute(text) {
  const out = [];
  const re = /<(svg|img)\b([^>]*)>/g;
  let m;
  while ((m = re.exec(text))) {
    const ra = /(?:^|\s)(width|height)\s*=\s*(?:\\?["']([^"'\\]*)\\?["']|\{([^}]*)\})/g;
    let a;
    while ((a = ra.exec(m[2]))) {
      const wert = a[2] ?? `{${a[3]}}`;
      const z = /^\s*(\d+(?:\.\d+)?)(?:px)?\s*$/.exec(a[2] ?? '');
      out.push({ tag: m[1], attr: a[1], wert, fest: z ? Number(z[1]) : null, at: m.index + 1 + m[1].length + a.index });
    }
  }
  return out;
}

/**
 * Die Regeln aus Layout.astro, je Attribut und WÖRTLICHEM Wert: ein Selektor
 * [width="24"] trifft width="24px" nicht. m[1] Attribut, m[2] Wert wie im
 * Selektor (mit px, wenn das Attribut px trägt), m[3] die Zahl.
 */
export const ATTRIBUT_REGEL = /:where\(svg\[(width|height)="((\d+(?:\.\d+)?)(?:px)?)"\],img\[\1="\2"\]\)\{\1:calc\(\3rem \/ 18\)\}/g;

/**
 * Ein .astro, das sein eigenes <html> schreibt und die 18-px-Wurzel aus
 * Layout.astro nicht hat (gate.astro, BayDocument.astro, MenueTest.astro):
 * dort ist 1rem 16 px, calc(Nrem / 18) wäre kleiner als N px. Solche
 * Dateien bleiben in px; verify:skala [6] hält sie frei von rem / 18.
 */
export function eigenesDokumentOhneWurzel(datei, text) {
  if (!datei.endsWith('.astro')) return false;
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  const such = text
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/(^|[\s;{}(),])\/\/[^\n]*/g, (m0, a) => a + blank(m0.slice(a.length)));
  return /<html\b/.test(such) && !/font-size\s*:\s*112\.5%/.test(such);
}

/**
 * ${…}px in style={`…`} eines .astro: ein Maß, das beim Bauen als px
 * entsteht und nicht mitwächst (so stand die Silhouette im Hangar-Wähler
 * fest, während ihre Höhe in rem wuchs). Richtig: calc(${…}rem / 18).
 * @returns {{at: number, wert: string}[]}
 */
export function vorlagenPx(text) {
  const out = [];
  const re = /\sstyle=\{`([^`]*)`\}/g;
  let m;
  while ((m = re.exec(text))) {
    const a = m.index + m[0].indexOf('`') + 1;
    const rp = /\$\{[^}]*\}\s*px\b/gi;
    let p;
    while ((p = rp.exec(m[1]))) out.push({ at: a + p.index, wert: p[0] });
  }
  return out;
}
