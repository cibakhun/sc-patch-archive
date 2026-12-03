/* ============================================================
   verify-skala.mjs — wächst die Seite auf großen Schirmen mit?

   Pruefverfahren gegen den QUELLBESTAND (Stilblätter, <style>-Blöcke,
   style-Attribute, die Stil-Konstanten in src/lib/*.ts). Braucht keinen
   Build; Schiene A.

   WARUM ES DEN GIBT (03.12.2026, Krisz: „bei höheren auflösungsmonitore
   sind die schriften zu klein … ich habe 1080p da sieht alles richtig aus
   aber kumpel hat zb 2k und bei ihm ist alles klein"): Ab 1921 px
   Fensterbreite wächst die Wurzelschrift (Layout.astro, „Großbild"). Was in
   rem steht, wächst mit; ein px-Kasten nicht, und auf 2560 px stand dann
   22,5-px-Schrift in einem Kasten für 18 px. Deshalb stehen 3 479 Maße als
   calc(Nrem / 18) da (scripts/_px-zu-rem.mjs). Ein neues `width: 240px`
   in einer Komponente fiele niemandem auf, der an einem 1080p-Schirm baut:
   dort sieht es genauso aus. Erst auf 1440p bricht der Kasten.

   Sechs Zusicherungen, jede mit Soll/Ist-Zeile:

     1  Kein px-Rest: In keiner Eigenschaft, die Platz, Abstand oder Schrift
        macht (scripts/lib/css-skala.mjs: SKALA_PROPS, eigene
        Eigenschaften), steht ein px-Wert ab 3 px. Was wirklich px bleiben
        muss, trägt im Wert /* skala: Anlass *\/ und wird aufgezählt.
     2  Ausnahmen mit Anlass (Zombie-Wächter): Jede benannte Ausnahme hält
        noch mindestens einen px-Wert; sonst ist sie eine Leiche.
     3  Lesestellen: Liest ein Skript eine mitwachsende Stilvariable mit
        parseFloat/parseInt(getPropertyValue('--x')), bekommt es NaN
        („calc(68rem / 18)") und fällt auf seinen Ersatzwert. Solche Stellen
        gehen über cssPx (calc(Nrem / 18) → px) oder sind ein Befund.
     4  Selbstauskunft + Klinke: Das Tor druckt, wie viele Dateien, Blöcke
        und Deklarationen es gelesen hat und wie viele Maße mitwachsen; es
        reißt, wenn es weniger sieht als die Klinke (leerlaufender Leser).
     5  Größen im Attribut: <svg width="14"> ist px und keine Stilregel; so
        blieben Logo, Suche, Konto und Menü-X der Kopfleiste auf 2560 px in
        1080p-Größe. Layout.astro hebt jeden festen Wert ab 1921 px über eine
        :where()-Regel an. Jeder feste Wert ab 3 px an <svg>/<img> im
        Quellbestand hat seine Regel, jede Regel noch einen Wert (Leichen),
        und der Leser sieht mindestens die Klinke an Attributen.
     6  Eigene Dokumente ohne Wurzel: Ein .astro, das sein eigenes <html>
        schreibt und die 18-px-Wurzel aus Layout.astro nicht hat (gate.astro,
        BayDocument.astro, MenueTest.astro), rechnet 1rem als 16 px; dort
        wäre calc(Nrem / 18) kleiner als vorher. Solche Dateien liest [1]
        nicht, und sie tragen kein rem / 18 (cubic auf PR #537).
     Zu [1] gehört auch ${…}px in style={`…`} eines .astro (die Silhouette
     im Hangar-Wähler stand so fest), zu [3] das Lesen über einen Empfänger
     (cs.getPropertyValue) und über eine Variable (parseInt(roh)).

   VORGEFUEHRT ROT (03.12.2026), jede Zusicherung einmal, danach
   zurückgesetzt:
     [1] `.rot-demo { width: 240px; }` in Attribution.astro:
         Ist: 1 — src/components/Attribution.astro:52  width: … 240px …
         → calc(240rem / 18) oder /* skala: Anlass *\/
     [2] `width: calc(240rem / 18) /* skala: früher 240 px *\/` und
         `margin: 4px /* skala: *\/` dort:
         Ist: 3 Ausnahmen, 2 Leichen — width „früher 240 px" (0 px-Werte),
         margin „(kein Anlass)"
     [3] missions-app.js las --nav-h wieder mit parseFloat:
         Ist: 1 — assets/missions-app.js:443  parseFloat(getComputedStyle(
         document.documentElement).getPropertyValue("--nav-h"…
     [4] Leser blind gemacht (<style> in cssStuecke zu <stil verschrieben):
         gelesen 19 Dateien, 13 618 Deklarationen, 1 594 mitwachsend;
         Ist: 19 / 13618 / 1594 unter der Klinke
     [5] <svg width="19" height="19"> in Attribution.astro und eine Regel
         für width="77" in Layout.astro:
         Ist: 2 ohne Regel, 1 Leichen — Attribution.astro:40 <svg width="19">,
         <svg height="19">; „Regel width=77 … ← Leiche"
         Leser blind (<svgx|imgx> in bildAttribute): Ist: 0 ohne Regel,
         39 Leichen, 0 Attribute unter der Klinke
     [6] gap:calc(4rem / 18) in gate.astro: Ist: 1 — src/pages/gate.astro:123
         4rem / 18 → px (hier ist 1rem 16 px); im selben Lauf [1] mit der
         Hangar-Silhouette zurück auf ${repW(o.rep)}px: HangarPage.astro:1383
         style={`…`}: … ${repW(o.rep)}px …
     [3] über eine Variable: vor dem Umbau von account-dashboard.ts auf
         cssPx: Ist: 1 — account-dashboard.ts:113 parseInt(navRoh) (navRoh
         aus --nav)
     [3] über einen Empfänger: parseFloat(cs.getPropertyValue('--nav-h'))
         in missions-app.js:443: Ist: 1 — assets/missions-app.js:443
     [6] gap:calc(4REM / 18) in gate.astro (Großschreibung): Ist: 1 in 3 —
         src/pages/gate.astro:123 4REM / 18 → px; Leser blind (<htmlx in
         eigenesDokumentOhneWurzel): Ist: 0 in 0 — keine, unter der Klinke 3
     jeweils „ROT: [n] — verify:skala", Ausgang 1.

       node scripts/verify-skala.mjs
   ============================================================ */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { restPx, cssStuecke, durchlaufeCss, skaliert, bildAttribute, ATTRIBUT_REGEL, vorlagenPx } from './lib/css-skala.mjs';
import { skalaDateien, dokumenteOhneWurzel } from './lib/skala-dateien.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Klinken (Grundsatz 5): nur nach oben, nach unten nur per Commit mit Ursache.
// Stand 03.12.2026: 3 479 umgestellte Maße in 124 Dateien (147 mit Stil),
// 3 455 davon in Platz-, Abstands- und Schrift-Eigenschaften, 9 Lesestellen.
const MIN_DATEIEN = 120;
const MIN_MITWACHSEND = 3400;
const MIN_DEKLARATIONEN = 20000;
// 196 feste Größen an <svg>/<img> in 39 Werten (Stand 03.12.2026).
const MIN_ATTRIBUTE = 190;
// [6]: gate.astro, BayDocument.astro, MenueTest.astro (Stand 03.12.2026).
const MIN_DOKUMENTE = 3;
const LAYOUT = 'src/layouts/Layout.astro';

const fail = [];
const zeile = (ok, was, soll, ist) => console.log(`  ${ok ? 'OK    ' : 'FEHLER'}  ${was}\n          Soll: ${soll}\n          Ist:  ${ist}`);
const zeileVon = (text, at) => text.slice(0, at).split('\n').length;

let dateien = 0, stuecke = 0, deklarationen = 0, mitwachsend = 0;
const rest = [], ausnahmen = [], skalaVars = new Set();
for (const f of skalaDateien(ROOT)) {
  const text = readFileSync(f, 'utf8');
  const st = cssStuecke(f, text);
  if (!st.length) continue;
  dateien++;
  for (const [a, e] of st) {
    stuecke++;
    const css = text.slice(a, e);
    durchlaufeCss(css, {
      fuerWert(prop, va, vb) {
        deklarationen++;
        const w = css.slice(va, vb);
        const n = (w.match(/-?[\d.]+rem\s*\/\s*18\b/g) ?? []).length;
        if (n && skaliert(prop)) mitwachsend += n;
        if (n && prop.startsWith('--')) skalaVars.add(prop.trim());
      },
    });
    const aus = [];
    for (const r of restPx(css, aus)) rest.push({ datei: relative(ROOT, f), zeile: zeileVon(text, a + r.at), ...r });
    for (const x of aus) ausnahmen.push({ datei: relative(ROOT, f), zeile: zeileVon(text, a + x.at), ...x });
  }
  if (f.endsWith('.astro')) for (const v of vorlagenPx(text)) rest.push({ datei: relative(ROOT, f), zeile: zeileVon(text, v.at), prop: 'style={`…`}', wert: v.wert });
}

console.log('verify:skala — Großbild: mitwachsende Maße im Quellbestand\n');
console.log(`  gelesen: ${dateien} Dateien, ${stuecke} Stilblöcke, ${deklarationen} Deklarationen; mitwachsend (calc(Nrem / 18)): ${mitwachsend}\n`);

// 1 — kein px-Rest
{
  const ok = rest.length === 0;
  zeile(ok, '[1] kein px-Maß ab 3 px in Platz-, Abstands- und Schrift-Eigenschaften', '0', `${rest.length}`);
  for (const r of rest.slice(0, 40)) console.log(`          ${r.datei}:${r.zeile}  ${r.prop}: … ${r.wert} …  → calc(${r.wert.replace('px', '')}rem / 18) oder /* skala: Anlass */`);
  if (rest.length > 40) console.log(`          … und ${rest.length - 40} weitere (node scripts/_px-zu-rem.mjs zeigt alle)`);
  if (!ok) fail.push('[1]');
}

// 2 — benannte Ausnahmen, keine Leichen
{
  const leichen = ausnahmen.filter((x) => x.px === 0 || !x.anlass);
  zeile(leichen.length === 0, '[2] jede Ausnahme /* skala: … */ hat einen Anlass und hält noch px', `${ausnahmen.length} Ausnahmen, 0 Leichen`, `${ausnahmen.length} Ausnahmen, ${leichen.length} Leichen`);
  for (const x of ausnahmen) console.log(`          ${x.datei}:${x.zeile}  ${x.prop} — ${x.anlass || '(kein Anlass)'} (${x.px} px-Werte)${x.px === 0 || !x.anlass ? '  ← Leiche' : ''}`);
  if (leichen.length) fail.push('[2]');
}

// 3 — Skripte lesen mitwachsende Variablen nicht mit parseFloat
{
  const quellen = [
    ...readdirSync(join(ROOT, 'assets')).filter((n) => n.endsWith('.js')).map((n) => join(ROOT, 'assets', n)),
    ...alle(join(ROOT, 'src'), (n) => /\.(astro|ts)$/.test(n)),
  ];
  // Direkt: parseFloat(getComputedStyle(x).getPropertyValue('--v')), auch über
  // einen Empfänger (cs.getPropertyValue, el.style.getPropertyValue).
  // Jedes Glied der Kette ist ein Name ohne Punkt, wahlweise mit Aufruf, und
  // endet auf genau einen Punkt: so gibt es nur eine Zerlegung, und der
  // Ausdruck läuft auch auf langen Ketten linear (vorher [\w$.]+ … \. und
  // damit exponentiell viele Aufteilungen von a.b.c.).
  const re = /\bparse(?:Float|Int)\(\s*(?:[\w$]+(?:\s*\([^()]*\))?\s*\.\s*)*getPropertyValue\(\s*['"](--[\w-]+)['"]/g;
  // Über eine Variable: const roh = ….getPropertyValue('--v'); … parseFloat(roh)
  const zuweisung = /\b(?:const|let|var)\s+([\w$]+)\s*=\s*[^;\n]*?getPropertyValue\(\s*['"](--[\w-]+)['"]/g;
  const lese = /getPropertyValue\(\s*['"](--[\w-]+)['"]/g;
  const befunde = [];
  let gelesen = 0;
  for (const f of quellen) {
    const t = readFileSync(f, 'utf8');
    let m;
    while ((m = lese.exec(t))) if (skalaVars.has(m[1])) gelesen++;
    while ((m = re.exec(t))) if (skalaVars.has(m[1])) befunde.push(`${relative(ROOT, f)}:${zeileVon(t, m.index)}  ${m[0]}…`);
    while ((m = zuweisung.exec(t))) {
      if (!skalaVars.has(m[2])) continue;
      const name = m[1].replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
      const nutz = new RegExp(`\\bparse(?:Float|Int)\\(\\s*${name}\\s*[,)]`, 'g');
      let n;
      while ((n = nutz.exec(t))) befunde.push(`${relative(ROOT, f)}:${zeileVon(t, n.index)}  ${n[0]} (${m[1]} aus ${m[2]})`);
    }
  }
  zeile(befunde.length === 0, '[3] mitwachsende Stilvariablen werden über cssPx gelesen, nicht mit parseFloat', `0 Lesestellen mit NaN (von ${gelesen})`, `${befunde.length}`);
  for (const b of befunde) console.log(`          ${b}`);
  if (befunde.length) fail.push('[3]');
}

// 4 — Selbstauskunft + Klinke
{
  const ok = dateien >= MIN_DATEIEN && mitwachsend >= MIN_MITWACHSEND && deklarationen >= MIN_DEKLARATIONEN;
  zeile(ok, '[4] der Leser sieht den Bestand (Klinke)', `≥ ${MIN_DATEIEN} Dateien, ≥ ${MIN_DEKLARATIONEN} Deklarationen, ≥ ${MIN_MITWACHSEND} mitwachsende Maße`, `${dateien} / ${deklarationen} / ${mitwachsend}`);
  if (!ok) fail.push('[4]');
}

// 5 — Größen im Attribut wachsen über die Regeln in Layout.astro mit
{
  const quellen = [
    ...readdirSync(join(ROOT, 'assets')).filter((n) => n.endsWith('.js')).map((n) => join(ROOT, 'assets', n)),
    ...alle(join(ROOT, 'src'), (n) => /\.(astro|ts)$/.test(n)),
  ];
  const regeln = new Set();
  // Wörtlich: [width="24"] trifft width="24px" nicht.
  for (const m of readFileSync(join(ROOT, LAYOUT), 'utf8').matchAll(ATTRIBUT_REGEL)) regeln.add(`${m[1]}=${m[2]}`);
  const genutzt = new Set();
  const ohne = [];
  let fest = 0, offen = 0;
  for (const f of quellen) {
    const t = readFileSync(f, 'utf8');
    for (const a of bildAttribute(t)) {
      if (a.fest === null) { offen++; continue; }
      if (a.fest < 3) continue;
      fest++;
      const k = `${a.attr}=${a.wert.trim()}`;
      if (regeln.has(k)) genutzt.add(k);
      else ohne.push(`${relative(ROOT, f)}:${zeileVon(t, a.at)}  <${a.tag} ${a.attr}="${a.wert}">`);
    }
  }
  const leichen = [...regeln].filter((k) => !genutzt.has(k));
  const ok = !ohne.length && !leichen.length && fest >= MIN_ATTRIBUTE;
  zeile(ok, '[5] feste Größen im Attribut von <svg>/<img> wachsen über eine Regel in Layout.astro mit',
    `0 ohne Regel, 0 Leichen, ≥ ${MIN_ATTRIBUTE} Attribute`,
    `${ohne.length} ohne Regel, ${leichen.length} Leichen, ${fest} Attribute in ${regeln.size} Regeln (${offen} als Ausdruck, %, em: nicht fest, nicht gezählt)`);
  for (const o of ohne.slice(0, 20)) console.log(`          ${o}  → :where(svg[…],img[…]) in ${LAYOUT} ergänzen`);
  for (const l of leichen) console.log(`          Regel ${l} in ${LAYOUT}: kein Attribut nutzt sie mehr  ← Leiche`);
  if (!ok) fail.push('[5]');
}

// 6 — Dokumente ohne 18-px-Wurzel bleiben in px
{
  const docs = dokumenteOhneWurzel(ROOT);
  const falsch = [];
  for (const f of docs) {
    const t = readFileSync(f, 'utf8');
    const re = /-?[\d.]+rem\s*\/\s*18\b/gi;
    let m;
    while ((m = re.exec(t))) falsch.push(`${relative(ROOT, f)}:${zeileVon(t, m.index)}  ${m[0]}  → px (hier ist 1rem 16 px)`);
  }
  const ok = !falsch.length && docs.length >= MIN_DOKUMENTE;
  zeile(ok, '[6] eigene Dokumente ohne 18-px-Wurzel (eigenes <html>, kein Layout) tragen kein rem / 18',
    `0 in ≥ ${MIN_DOKUMENTE} Dokumenten`, `${falsch.length} in ${docs.length} — ${docs.map((f) => relative(ROOT, f)).join(', ') || 'keine'}`);
  for (const x of falsch.slice(0, 20)) console.log(`          ${x}`);
  if (!ok) fail.push('[6]');
}

console.log(`\n${fail.length ? `ROT: ${fail.join(' ')}` : 'GRÜN'} — verify:skala`);
process.exit(fail.length ? 1 : 0);

function alle(dir, test, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) alle(p, test, out);
    else if (test(n)) out.push(p);
  }
  return out;
}
