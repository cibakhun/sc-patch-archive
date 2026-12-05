/* ============================================================
   verify-crafting-richtung.mjs — zeigt die Seite jeden Crafting-Wert so,
   wie das Spiel ihn zeigt, und geht er mit der Qualitaet in dieselbe
   Richtung? (28.11.2026)

   ANLASS: In der Crafting-Werkbank stiegen bei WENIGER Qualitaet einige
   Werte (Krisz am 28.11.2026 an der Arclight „Warhawk": Rueckstoss-
   glaettung 100 -> 120 bei Qualitaet 248). Ursache in zwei Schichten:
   (a) Der Datenleser (scripts/lib/datacore.mjs) gab Structs ohne Felder
       als null zurueck. Die Anzeige eines Crafting-Werts ist so ein Struct:
       CraftingDisplayTransformation_ConvertFactorToNegatedPercentChange.
       Glaettung und Kontrolle zeigt das Spiel negiert (Faktor 0,6 bei
       Qualitaet 1000 = +40 %); im Rezept kam davon nichts an.
   (b) Die Werkbank rechnete jeden Faktor auf 100 und zeigte das Ergebnis in
       einer Farbe fuer beide Richtungen. Kein Tor sah die Richtung.
   Seitdem traegt jede Wirkung ihre Anzeigeart (display, aus dem Datenlauf),
   der Rechenweg steht EINMAL in assets/crafting-qualitaet.js (Werkbank im
   Browser, Bauplan-Blatt beim Bauen), und dieses Tor prueft ihn.

   ZUSICHERUNGEN (alle FEHLER, wo nicht anders gesagt):
     [1] Rezepte (dist/assets/crafting-db.json): jede Qualitaetswirkung hat
         eine Anzeigeart (value | percent_change | negated_percent_change),
         endliche Anker und Faktoren, quality_min < quality_max in 0..1000;
         ein Wert hat in allen Rezepten dieselbe Anzeigeart und dieselbe Art
         (Faktor oder Zuschlag)
     [2] Richtungstabelle (BESSER in dist/assets/crafting-qualitaet.js):
         jeder Wert der Rezepte steht darin (hoch | niedrig | offen) — ein
         neuer Wert aus einem neuen Patch bekommt so nie still ein Urteil.
         Eintrag ohne Wert in den Rezepten: WARNUNG
     [3] Rechenweg gegen die Anzeige des Spiels: fuer jedes Rezept und jede
         Zutat mit Wirkung den Regler in 11 Schritten von 0 bis 1000 (die
         anderen auf 500, wie die Werkbank oeffnet). Was die GEBAUTE
         crafting-qualitaet.js je Wert ausgibt (Veraenderung, Prozent, Wert,
         Grundwert), muss der Anzeige des Spiels entsprechen, die dieses Tor
         selbst aus den Ankern rechnet (eigene Abschrift der Umrechnungen);
         jeder Wert genau einmal; Grundwert aus den Item-Werten des Rezepts
         (eigene Abschrift); Spanne des Balkens = erreichbare Spanne, je
         Zutat aus der Summe ihrer Wirkungen (sie teilen sich den Regler)
    [3k] Kunstrezepte: dieselben Pruefungen an fuenf erfundenen Rezepten mit
         mehreren Wirkungen je Zutat und Wert (gegenlaeufig, versetzte Anker,
         negiert, 'niedrig'), die der Bestand nicht hat; Spanne und Hinweis
         zusaetzlich gegen Werte von Hand
     [4] Richtung: ueber den Regler laeuft jeder Wert gleichsinnig, ohne
         Delle, und dorthin, wohin ihn das Spiel zeigt
     [5] Urteil: besser / schlechter / gleich je Zeile wie die Tabelle es
         verlangt. Mehr Qualitaet macht keine Zeile schlechter, ausser sie
         traegt den Hinweis (gegen) — und jeder Wert, dessen Wirkungen an
         einer Zutat zusammen mit mehr Qualitaet schlechter werden, traegt
         ihn (auf dem Blatt je Wirkung, dort steht jede einzeln). Solche
         Wirkungen sind WARNUNG mit Namen (Aztalan-Beinteile,
         Schadensminderung 9 -> 1,1).
         Laeuft ein Wert aber in MEHR ALS DER HAELFTE seiner Rezepte gegen
         die Tabelle, ist Anzeigeart oder Tabelle falsch: FEHLER. Genau so
         saehe der Fehler vom 28.11.2026 hier aus (Glaettung als 'value':
         248 von 248 Rezepten gegen 'hoch').
     [6] Verdrahtung: jede Seite in dist/, die crafting-app.js laedt, laedt
         crafting-qualitaet.js davor, mit dem Hash ihres Inhalts in dist/;
         crafting-app.js ruft VBCraftQualitaet.simuliere; keine andere Datei
         in dist/assets/*.js rechnet selbst mit den Ankern (modifier_at_*);
         jeder Verweis einer Seite (alle Seiten in dist/) auf crafting-db.json
         und dismantling-items.json traegt den Hash ihres Inhalts in dist/
     [7] Bauplan-Blaetter (dist/crafting/*.html, dist/de/crafting/*.html):
         die Tabelle „Qualitaets-Effekte" zeigt je Zeile den Platz der
         Zutat und den Wertnamen der Sprache (Erwartung aus
         src/i18n/craftingWerte.ts, der Tabelle des Baus), bei Q0 und Q1000
         Zahl und Vorzeichen der Anzeige des Spiels, „weniger ist besser"
         genau bei den Werten der Tabelle mit 'niedrig' und ‡ genau bei den
         Wirkungen gegen die Regel
     [8] Werkbank bedient (Pruefstand, scripts/lib/pruefstand.mjs): je
         Sprache oeffnet /topics/crafting.html fuer jeden Wert ein Rezept,
         zieht den Regler seiner Zutat auf 0 und auf 1000 und liest die
         Zeile im DOM: Prozent mit Vorzeichen wie das Spiel, Farbe (is-besser
         / is-schlechter) wie das Urteil und dasselbe Urteil als Text fuer
         Screenreader (.cbm__sr), Zusatz „weniger ist besser" bzw. ‡

   Selbstauskunft: Rezepte, Wirkungen, Reglerlaeufe, verglichene Zeilen,
   Seiten, Datenverweise, Blaetter, Blattzeilen, bediente Werte — jeweils
   mit Klinke.
   Schiene A: liest dist/, dazu als Erwartung die Wertnamen aus
   src/i18n/craftingWerte.ts. Kein git, kein Netz; einziger Kindprozess ist
   esbuilds Dienst (Wertnamen-Tabelle, Astro-Module des Pruefstands).

     node scripts/verify-crafting-richtung.mjs [--dist <Ordner>]
   ============================================================ */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const DIST = arg('--dist') ? resolve(arg('--dist')) : resolve(ROOT, 'dist');

// Klinken, gemessen am 28.11.2026 (Rezepte CL 13220821): 1.634 Rezepte,
// 5.293 Wirkungen, 25 Werte, 3.748 Reglerlaeufe, 123.354 Zeilen, 2 Seiten
// mit der Werkbank, 3.252 Blaetter (3.116 mit Tabelle), 10.560 Blattzeilen,
// 25 bediente Werte je Sprache; 6 Datenverweise (Werkbank und Items-Werkbank
// je Sprache). Etwa 2 % Luft fuer einen Patch, der Rezepte
// streicht; nach oben nachziehen, nach unten nur per Commit mit Ursache.
const KLINKE = {
  rezepte: 1600,
  wirkungen: 5200,
  werte: 25,
  reglerlaeufe: 3650,
  zeilen: 120000,
  werkbankSeiten: 2,
  blaetter: 3180,
  blattzeilen: 10300,
  bedient: 25,
  datenVerweise: 6,
};
const SCHRITTE = Array.from({ length: 11 }, (_, k) => k * 100);
const RANG = { schlechter: 0, gleich: 1, besser: 2 };

const fehler = [];
const warnungen = [];
const zaehl = {};
const melde = (nr, f) => { zaehl[nr] = (zaehl[nr] ?? 0) + 1; if (zaehl[nr] <= 8) fehler.push(`[${nr}] ${f}`); };
const n0 = (x) => Number(x).toLocaleString('de-DE');

if (!existsSync(resolve(DIST, 'build.json'))) {
  console.error('verify-crafting-richtung: dist/build.json fehlt — erst bauen (npm run build).');
  process.exit(1);
}
const build = JSON.parse(readFileSync(resolve(DIST, 'build.json'), 'utf8'));
console.log(`verify-crafting-richtung: geprueft wird ${DIST} (Bau ${build.sha ?? build.commit ?? '?'}${build.staging || build.vorschau ? ', Vorschau' : ''})`);

/* ---------- Anzeige des Spiels, eigene Abschrift ----------
   Der Modifikator ist ein Faktor (multiplikativ) oder ein Zuschlag
   (additiv), linear zwischen den Ankern, ausserhalb festgehalten. Das Spiel
   zeigt einen Faktor je nach Umrechnung als (Faktor − 1) oder, negiert, als
   (1 − Faktor) — Typnamen CraftingDisplayTransformation_*. Bewusst NICHT
   aus crafting-qualitaet.js uebernommen: dies ist die Gegenrechnung. */
const VORZEICHEN = { value: 1, percent_change: 1, negated_percent_change: -1 };
function spielFaktor(qe, q) {
  const span = qe.quality_max - qe.quality_min;
  const t = Math.min(1, Math.max(0, (q - qe.quality_min) / span));
  return qe.modifier_at_min + (qe.modifier_at_max - qe.modifier_at_min) * t;
}
function spielAnzeige(qe, q) {
  const m = spielFaktor(qe, q);
  return qe.multiplicative ? VORZEICHEN[qe.display] * (m - 1) : m;
}
const spielRichtung = (qe) => Math.sign(spielAnzeige(qe, qe.quality_max) - spielAnzeige(qe, qe.quality_min));
const nahe = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));

/* ---------- laden: Rezepte und Rechenweg aus dem Auslieferungsstand ---------- */
const DB = JSON.parse(readFileSync(join(DIST, 'assets', 'crafting-db.json'), 'utf8'));
const cqPfad = join(DIST, 'assets', 'crafting-qualitaet.js');
let CQ = null;
if (!existsSync(cqPfad)) melde(6, 'dist/assets/crafting-qualitaet.js fehlt — die Werkbank hat keinen Rechenweg');
else {
  const kontext = { self: {} };
  try {
    vm.runInNewContext(readFileSync(cqPfad, 'utf8'), kontext, { filename: 'crafting-qualitaet.js' });
    CQ = kontext.self.VBCraftQualitaet ?? null;
  } catch (e) { melde(6, `crafting-qualitaet.js bricht beim Laden ab: ${e.message}`); }
  if (!CQ) melde(6, 'crafting-qualitaet.js setzt self.VBCraftQualitaet nicht');
}
const BESSER = CQ?.BESSER ?? {};

/* ---------- [1] Rezepte ---------- */
const rezepte = DB.blueprints ?? [];
let wirkungen = 0;
const proWert = new Map(); // stat -> { anzeigen:Set, arten:Set, n, gegen:[] }
for (const b of rezepte) {
  for (const ing of b.ingredients ?? []) {
    for (const qe of ing.quality_effects ?? []) {
      wirkungen++;
      const wo = `${b.name} / ${ing.slot ?? '?'} / ${qe.stat}`;
      if (!qe.stat) melde(1, `${b.name} / ${ing.slot}: Wirkung ohne Wertnamen`);
      if (!(qe.display in VORZEICHEN)) melde(1, `${wo}: Anzeigeart „${qe.display}" — der Datenlauf muss sie schreiben (datamine-crafting.mjs, anzeigeArt)`);
      for (const k of ['quality_min', 'quality_max', 'modifier_at_min', 'modifier_at_max']) {
        if (typeof qe[k] !== 'number' || !Number.isFinite(qe[k])) melde(1, `${wo}: ${k} = ${qe[k]}`);
      }
      if (!(qe.quality_min < qe.quality_max) || qe.quality_min < 0 || qe.quality_max > 1000) melde(1, `${wo}: Qualitaetsanker ${qe.quality_min}..${qe.quality_max}`);
      const w = proWert.get(qe.stat) ?? { anzeigen: new Set(), arten: new Set(), n: 0, gegen: [] };
      w.anzeigen.add(qe.display);
      w.arten.add(qe.multiplicative ? 'Faktor' : 'Zuschlag');
      w.n++;
      proWert.set(qe.stat, w);
    }
  }
}
for (const [stat, w] of proWert) {
  if (w.anzeigen.size > 1) melde(1, `${stat}: ${w.anzeigen.size} Anzeigearten (${[...w.anzeigen].join(', ')}) — ein Wert hat im Spiel genau eine`);
  if (w.arten.size > 1) melde(1, `${stat}: mal Faktor, mal Zuschlag — die Werkbank zeigt je Wert nur eine Art`);
}
console.log(`  [1] ${n0(rezepte.length)} Rezepte (Klinke ${n0(KLINKE.rezepte)}), ${n0(wirkungen)} Wirkungen (Klinke ${n0(KLINKE.wirkungen)}), ${proWert.size} Werte (Klinke ${KLINKE.werte})`);
if (rezepte.length < KLINKE.rezepte) fehler.push(`${rezepte.length} Rezepte gelesen, Klinke ${KLINKE.rezepte} — unvollstaendiger Bau?`);
if (wirkungen < KLINKE.wirkungen) fehler.push(`${wirkungen} Wirkungen gelesen, Klinke ${KLINKE.wirkungen}`);
if (proWert.size < KLINKE.werte) fehler.push(`${proWert.size} Werte gelesen, Klinke ${KLINKE.werte}`);

/* ---------- [2] Richtungstabelle ---------- */
for (const stat of proWert.keys()) {
  const r = BESSER[stat];
  if (r !== 'hoch' && r !== 'niedrig' && r !== 'offen') melde(2, `„${stat}" steht nicht in BESSER (assets/crafting-qualitaet.js) — welche Richtung ist besser? hoch, niedrig oder offen eintragen`);
}
const verwaist = Object.keys(BESSER).filter((s) => !proWert.has(s));
for (const s of verwaist) warnungen.push(`[2] BESSER fuehrt „${s}", kein Rezept nutzt den Wert (Eintrag pruefen)`);
const urteile = Object.values(BESSER);
console.log(`  [2] Richtungstabelle: ${urteile.filter((x) => x === 'hoch').length} hoch, ${urteile.filter((x) => x === 'niedrig').length} niedrig, ${urteile.filter((x) => x === 'offen').length} offen; ${verwaist.length} ohne Wert`);

/* Erwartetes Urteil zu einer angezeigten Veraenderung (Tabelle + Vorzeichen). */
function erwartetesUrteil(stat, delta) {
  const r = BESSER[stat];
  if (r !== 'hoch' && r !== 'niedrig') return null;
  if (Math.abs(delta) < 5e-4) return 'gleich';
  return (delta > 0) === (r === 'hoch') ? 'besser' : 'schlechter';
}
/* Wird die Wirkung im Spiel mit mehr Qualitaet schlechter? */
function gegenDieRegel(qe) {
  const r = BESSER[qe.stat];
  if (r !== 'hoch' && r !== 'niedrig') return false;
  const d = spielRichtung(qe);
  return d !== 0 && (d > 0) !== (r === 'hoch');
}
/* Wirkungen einer Zutat auf denselben Wert teilen sich ihren Regler. Fuer die
   Zeile der Werkbank zaehlt deshalb ihre Summe: wird DIE mit mehr Qualitaet
   schlechter, traegt die Zeile den Hinweis (‡). Das Blatt zeigt dagegen jede
   Wirkung einzeln und urteilt je Wirkung (gegenDieRegel). */
const summeBei = (gruppe, q) => gruppe.reduce((s, qe) => s + spielAnzeige(qe, q), 0);
function gruppenGegen(ing, stat) {
  const r = BESSER[stat];
  if (r !== 'hoch' && r !== 'niedrig') return false;
  const g = (ing.quality_effects ?? []).filter((qe) => qe.stat === stat);
  if (!g.length) return false;
  const d = summeBei(g, 1000) - summeBei(g, 0);
  return Math.abs(d) > 1e-12 && (d > 0) !== (r === 'hoch');
}
const zeileGegen = (b, stat) => (b.ingredients ?? []).some((ing) => gruppenGegen(ing, stat));
/* Spanne der angezeigten Veraenderung eines Werts ueber alle Regler: je Zutat
   Minimum und Maximum ihrer Summe, abgetastet in ganzen Qualitaetsstufen (die
   Anker der Rezepte sind ganze Zahlen), dann ueber die Zutaten addiert. */
function spanneSoll(b, stat) {
  let lo = 0, hi = 0;
  for (const ing of b.ingredients ?? []) {
    const g = (ing.quality_effects ?? []).filter((qe) => qe.stat === stat);
    if (!g.length) continue;
    let a = Infinity, z = -Infinity;
    for (let q = 0; q <= 1000; q++) { const s = summeBei(g, q); if (s < a) a = s; if (s > z) z = s; }
    lo += a; hi += z;
  }
  return { lo, hi };
}
/* Grundwert eines Werts aus den Item-Werten des Rezepts, eigene Abschrift:
   Temperaturbereich und Feuerrate des ersten Modus haben eine Groesse am
   Item, alles andere steht als Index 100. Negiert angezeigte Werte nie. */
function grundwertSoll(stat, st, anzeige) {
  if (!st || anzeige === 'negated_percent_change') return null;
  const zahl = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  if (stat === 'Min Temp') return zahl(st.temperature_resistance?.min);
  if (stat === 'Max Temp') return zahl(st.temperature_resistance?.max);
  if (stat === 'Fire Rate') return zahl(st.fire_modes?.[0]?.fire_rate);
  return null;
}

/* ---------- [3]-[5] Regler ueber den ganzen Bereich ---------- */
let reglerlaeufe = 0, zeilen = 0;
if (CQ) {
  for (const b of rezepte) {
    const ings = b.ingredients ?? [];
    // Hinweis ‡ je Wert: an mindestens einer Zutat wird die Summe ihrer
    // Wirkungen mit mehr Qualitaet schlechter
    const gegenWert = new Set();
    for (const ing of ings) for (const qe of ing.quality_effects ?? []) if (gruppenGegen(ing, qe.stat)) gegenWert.add(qe.stat);
    const spannen = new Map();
    let spanneGeprueft = false;
    for (let gi = 0; gi < ings.length; gi++) {
      const eigene = ings[gi].quality_effects ?? [];
      if (!eigene.length) continue;
      reglerlaeufe++;
      const reihe = new Map(); // stat -> [{q, anteil, urteil, gegen}]
      for (const q of SCHRITTE) {
        const qualitaet = (i) => (i === gi ? q : 500);
        let out;
        try { out = CQ.simuliere(b, qualitaet); } catch (e) { melde(3, `${b.name}: simuliere bricht ab — ${e.message}`); break; }
        const erwartet = new Map();
        ings.forEach((ing, i) => {
          for (const qe of ing.quality_effects ?? []) erwartet.set(qe.stat, (erwartet.get(qe.stat) ?? 0) + spielAnzeige(qe, qualitaet(i)));
        });
        if (out.length !== erwartet.size) melde(3, `${b.name}: ${out.length} Zeilen statt ${erwartet.size} (einer je Wert)`);
        // Jeder Wert genau einmal: zwei Kopien desselben Werts bestuenden
        // sonst jede Zahlenpruefung und verdeckten einen fehlenden.
        const gesehen = new Set();
        for (const z of out) {
          if (gesehen.has(z.stat)) melde(3, `${b.name}: Wert „${z.stat}" steht zweimal in der Ausgabe`);
          gesehen.add(z.stat);
        }
        for (const s of erwartet.keys()) if (!gesehen.has(s)) melde(3, `${b.name}: Wert „${s}" fehlt in der Ausgabe`);
        for (const z of out) {
          zeilen++;
          const wo = `${b.name} / ${ings[gi].slot ?? '?'} Q${q} / ${z.stat}`;
          if (!erwartet.has(z.stat)) { melde(3, `${wo}: Zeile fuer einen Wert, den das Rezept nicht hat`); continue; }
          // Spanne des Balkens: haengt nicht am Regler, einmal je Rezept
          if (!spanneGeprueft) {
            if (!spannen.has(z.stat)) spannen.set(z.stat, spanneSoll(b, z.stat));
            const sp = spannen.get(z.stat);
            if (!nahe(z.lo, sp.lo) || !nahe(z.hi, sp.hi)) melde(3, `${wo}: Spanne ${z.lo}..${z.hi}, erreichbar ${sp.lo}..${sp.hi}`);
          }
          const soll = erwartet.get(z.stat);
          if (!nahe(z.anteil, soll)) melde(3, `${wo}: Seite zeigt ${(z.anteil * (z.mult ? 100 : 1)).toFixed(3)}${z.mult ? ' %' : ''}, das Spiel ${(soll * (z.mult ? 100 : 1)).toFixed(3)}${z.mult ? ' %' : ''}`);
          if (z.mult) {
            if (z.prozent !== Math.round(soll * 1000) / 10) melde(3, `${wo}: Prozent ${z.prozent} statt ${Math.round(soll * 1000) / 10}`);
            // Grundwert aus den Item-Werten des Rezepts, nicht aus der Ausgabe
            const basisSoll = grundwertSoll(z.stat, b.item_stats, z.anzeige);
            if (z.anzeige === 'negated_percent_change' && z.basis != null) melde(3, `${wo}: negiert angezeigter Wert mit Grundwert ${z.basis} — seine Zahl ist keine Groesse des Items`);
            else if (z.basis !== basisSoll) melde(3, `${wo}: Grundwert ${z.basis} statt ${basisSoll} (Item-Werte des Rezepts)`);
            if (z.index !== (basisSoll == null)) melde(3, `${wo}: Index-Kennung ${z.index}, ${basisSoll == null ? 'ohne' : 'mit'} Grundwert`);
            const vorherSoll = basisSoll == null ? 100 : basisSoll;
            if (z.vorher !== vorherSoll) melde(3, `${wo}: Ausgangswert ${z.vorher} statt ${vorherSoll}`);
            if (!nahe(z.wert, vorherSoll * (1 + soll), 1e-9)) melde(3, `${wo}: Ergebnis ${z.wert} statt ${vorherSoll * (1 + soll)}`);
          } else if (!nahe(z.wert, soll)) melde(3, `${wo}: Zuschlag ${z.wert} statt ${soll}`);
          const u = erwartetesUrteil(z.stat, soll);
          if (z.urteil !== u) melde(5, `${wo}: Urteil „${z.urteil}" statt „${u}"`);
          if (z.gegen !== gegenWert.has(z.stat)) melde(5, `${wo}: Hinweis „wird mit mehr Qualitaet schlechter" ${z.gegen ? 'steht, obwohl keine Wirkung gegen die Regel laeuft' : 'fehlt, obwohl eine Wirkung gegen die Regel laeuft'}`);
          if (!reihe.has(z.stat)) reihe.set(z.stat, []);
          reihe.get(z.stat).push({ q, anteil: z.anteil, urteil: z.urteil, gegen: z.gegen });
        }
        spanneGeprueft = true;
      }
      // [4] gleichsinnig und in Richtung des Spiels, [5] Urteil wird nicht schlechter
      for (const [stat, r] of reihe) {
        const wirk = eigene.filter((qe) => qe.stat === stat);
        if (!wirk.length) continue; // Wert haengt an einer anderen Zutat: bleibt stehen
        const sollRichtung = Math.sign(wirk.reduce((s, qe) => s + (spielAnzeige(qe, qe.quality_max) - spielAnzeige(qe, qe.quality_min)), 0));
        const d = r.slice(1).map((x, k) => x.anteil - r[k].anteil);
        const hoch = d.some((x) => x > 1e-12), runter = d.some((x) => x < -1e-12);
        const wo = `${b.name} / ${ings[gi].slot ?? '?'} / ${stat}`;
        if (hoch && runter) melde(4, `${wo}: laeuft ueber den Regler auf und ab (${r.map((x) => (x.anteil * 100).toFixed(1)).join(' ')})`);
        const ist = hoch ? 1 : runter ? -1 : 0;
        if (ist !== sollRichtung) melde(4, `${wo}: geht mit mehr Qualitaet ${ist > 0 ? 'hoch' : ist < 0 ? 'runter' : 'nirgends hin'}, im Spiel ${sollRichtung > 0 ? 'hoch' : sollRichtung < 0 ? 'runter' : 'nirgends hin'}`);
        if (!r[0].gegen && r[0].urteil != null) {
          for (let k = 1; k < r.length; k++) {
            if (RANG[r[k].urteil] < RANG[r[k - 1].urteil]) { melde(5, `${wo}: Urteil faellt von „${r[k - 1].urteil}" (Q${r[k - 1].q}) auf „${r[k].urteil}" (Q${r[k].q}), ohne Hinweis`); break; }
          }
        }
      }
    }
  }
}
// Wirkungen gegen die Regel: einzeln WARNUNG, als Mehrheit eines Werts FEHLER
const gegenListe = [];
for (const b of rezepte) for (const ing of b.ingredients ?? []) for (const qe of ing.quality_effects ?? []) {
  if (!gegenDieRegel(qe)) continue;
  proWert.get(qe.stat).gegen.push(b.name);
  gegenListe.push(`${b.name} / ${ing.slot} / ${qe.stat}: ${qe.modifier_at_min} bei Q${qe.quality_min} -> ${qe.modifier_at_max} bei Q${qe.quality_max} (${BESSER[qe.stat]} ist besser)`);
}
for (const [stat, w] of proWert) {
  if (w.gegen.length * 2 > w.n) melde(5, `„${stat}" wird in ${w.gegen.length} von ${w.n} Rezepten mit mehr Qualitaet schlechter — Anzeigeart (Datenlauf) oder Tabelle (BESSER) ist falsch, nicht das Spiel`);
}
if (gegenListe.length && gegenListe.length * 2 <= wirkungen) {
  warnungen.push(`[5] ${gegenListe.length} Wirkung(en) werden im Spiel mit mehr Qualitaet schlechter; die Seite zeigt sie so und sagt es dazu (‡):`);
  for (const g of gegenListe.slice(0, 10)) warnungen.push(`      ${g}`);
}
console.log(`  [3-5] ${n0(reglerlaeufe)} Reglerlaeufe zu je ${SCHRITTE.length} Schritten (Klinke ${n0(KLINKE.reglerlaeufe)}), ${n0(zeilen)} Zeilen gegen die Anzeige des Spiels verglichen (Klinke ${n0(KLINKE.zeilen)}), ${gegenListe.length} Wirkung(en) gegen die Regel`);
if (reglerlaeufe < KLINKE.reglerlaeufe) fehler.push(`${reglerlaeufe} Reglerlaeufe, Klinke ${KLINKE.reglerlaeufe}`);
if (zeilen < KLINKE.zeilen) fehler.push(`${zeilen} Zeilen verglichen, Klinke ${KLINKE.zeilen}`);

/* ---------- [3k] Kunstrezepte ----------
   Faelle, die der Bestand vom 28.11.2026 nicht hat, die ein Patch aber
   bringen kann: mehrere Wirkungen einer Zutat auf denselben Wert (sie teilen
   sich den Regler), gegenlaeufig, mit versetzten Ankern, negiert, 'niedrig'.
   Erwartung wie bei den echten Rezepten aus der eigenen Gegenrechnung. Jede
   Zutat laeuft ueber alle Schritte, die anderen stehen auf 500. */
const kunstWirkung = (stat, a, b, qa = 0, qb = 1000, display = 'percent_change') =>
  ({ stat, multiplicative: true, display, quality_min: qa, quality_max: qb, modifier_at_min: a, modifier_at_max: b });
const KUNST = [
  { name: 'Kunst: gegenlaeufig, Summe gleich', ingredients: [{ slot: 'A', quality_effects: [kunstWirkung('Damage Mitigation', 1, 1.25), kunstWirkung('Damage Mitigation', 1.25, 1)] }],
    soll: { 'Damage Mitigation': { lo: 0.25, hi: 0.25, gegen: false } } },
  { name: 'Kunst: Summe steigt, eine Wirkung faellt', ingredients: [{ slot: 'A', quality_effects: [kunstWirkung('Damage Mitigation', 1.25, 1), kunstWirkung('Damage Mitigation', 1, 1.5)] }],
    soll: { 'Damage Mitigation': { lo: 0.25, hi: 0.5, gegen: false } } },
  { name: 'Kunst: Summe faellt', ingredients: [{ slot: 'A', quality_effects: [kunstWirkung('Damage Mitigation', 1.5, 1), kunstWirkung('Damage Mitigation', 1, 1.25)] }],
    soll: { 'Damage Mitigation': { lo: 0.25, hi: 0.5, gegen: true } } },
  { name: 'Kunst: versetzte Anker, Spitze in der Mitte', ingredients: [
    { slot: 'A', quality_effects: [kunstWirkung('Integrity', 0.8, 1.2, 0, 400), kunstWirkung('Integrity', 1.2, 0.9, 400, 1000)] },
    { slot: 'B', quality_effects: [kunstWirkung('Integrity', 0.9, 1.1)] }],
    soll: { Integrity: { lo: -0.1, hi: 0.5, gegen: false } } },
  { name: 'Kunst: negiert und niedrig', ingredients: [{ slot: 'A', quality_effects: [kunstWirkung('Recoil Smoothness', 1.4, 0.6, 0, 1000, 'negated_percent_change'), kunstWirkung('Recoil Kick', 1.2, 0.8)] }],
    soll: { 'Recoil Smoothness': { lo: -0.4, hi: 0.4, gegen: false }, 'Recoil Kick': { lo: -0.2, hi: 0.2, gegen: false } } },
];
let kunstZeilen = 0;
if (CQ) {
  for (const b of KUNST) {
    // Die Abschrift selbst gegen die Hand-Erwartung: sonst bestaetigten sich
    // Rechenweg und Gegenrechnung gegenseitig im selben Irrtum.
    for (const [stat, e] of Object.entries(b.soll)) {
      const sp = spanneSoll(b, stat), g = zeileGegen(b, stat);
      if (!nahe(sp.lo, e.lo) || !nahe(sp.hi, e.hi) || g !== e.gegen) melde('3k', `${b.name} / ${stat}: Gegenrechnung ${sp.lo}..${sp.hi}${g ? ' ‡' : ''}, von Hand ${e.lo}..${e.hi}${e.gegen ? ' ‡' : ''} — das Tor selbst rechnet falsch`);
    }
    b.ingredients.forEach((_, gi) => {
      for (const q of SCHRITTE) {
        const qualitaet = (i) => (i === gi ? q : 500);
        let out;
        try { out = CQ.simuliere(b, qualitaet); } catch (e) { melde('3k', `${b.name}: simuliere bricht ab — ${e.message}`); return; }
        const erwartet = new Map();
        b.ingredients.forEach((ing, i) => { for (const qe of ing.quality_effects) erwartet.set(qe.stat, (erwartet.get(qe.stat) ?? 0) + spielAnzeige(qe, qualitaet(i))); });
        const stats = out.map((z) => z.stat);
        if (stats.length !== erwartet.size || new Set(stats).size !== stats.length || [...erwartet.keys()].some((s) => !stats.includes(s))) melde('3k', `${b.name} Q${q}: Zeilen ${stats.join(', ')}, erwartet je einmal ${[...erwartet.keys()].join(', ')}`);
        for (const z of out) {
          kunstZeilen++;
          const wo = `${b.name} / ${b.ingredients[gi].slot} Q${q} / ${z.stat}`;
          const e = b.soll[z.stat];
          if (!erwartet.has(z.stat) || !e) continue;
          if (!nahe(z.anteil, erwartet.get(z.stat))) melde('3k', `${wo}: Seite ${z.anteil}, Spiel ${erwartet.get(z.stat)}`);
          if (!nahe(z.lo, e.lo) || !nahe(z.hi, e.hi)) melde('3k', `${wo}: Spanne ${z.lo}..${z.hi}, erreichbar ${e.lo}..${e.hi}`);
          if (z.gegen !== e.gegen) melde('3k', `${wo}: Hinweis ‡ ${z.gegen ? 'steht' : 'fehlt'}, die Summe der Zutat wird mit mehr Qualitaet ${e.gegen ? 'schlechter' : 'nicht schlechter'}`);
          if (z.urteil !== erwartetesUrteil(z.stat, erwartet.get(z.stat))) melde('3k', `${wo}: Urteil „${z.urteil}" statt „${erwartetesUrteil(z.stat, erwartet.get(z.stat))}"`);
          if (!z.index || z.basis != null) melde('3k', `${wo}: ohne Item-Werte muss der Wert als Index 100 stehen`);
        }
      }
    });
  }
}
console.log(`  [3k] ${KUNST.length} Kunstrezepte (mehrere Wirkungen je Zutat und Wert), ${n0(kunstZeilen)} Zeilen`);

/* ---------- [6] Verdrahtung ---------- */
function htmlDateien(dir, aus = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (!['_astro', 'assets', 'vendor', 'hangar', 'items', 'missionen', 'fahrzeuge', 'ships'].includes(e.name)) htmlDateien(p, aus); }
    else if (e.name.endsWith('.html')) aus.push(p);
  }
  return aus;
}
const cqHash = existsSync(cqPfad) ? createHash('sha1').update(readFileSync(cqPfad)).digest('hex').slice(0, 8) : null;
let werkbankSeiten = 0;
const werkbankSeitenListe = [];
for (const f of htmlDateien(DIST)) {
  const h = readFileSync(f, 'utf8');
  if (!h.includes('/assets/crafting-app.js')) continue;
  werkbankSeiten++;
  const rel = f.slice(DIST.length + 1).replace(/\\/g, '/');
  werkbankSeitenListe.push(rel);
  const srcs = [...h.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
  const iApp = srcs.findIndex((s) => s.startsWith('/assets/crafting-app.js'));
  const iCq = srcs.findIndex((s) => s.startsWith('/assets/crafting-qualitaet.js'));
  if (iCq < 0) { melde(6, `/${rel}: laedt crafting-app.js, aber nicht crafting-qualitaet.js — die Werkbank rechnet dann nicht`); continue; }
  if (iCq > iApp) melde(6, `/${rel}: crafting-qualitaet.js steht nach crafting-app.js — beide defer, der Rechenweg muss zuerst laufen`);
  const v = /[?&]v=([^&"]+)/.exec(srcs[iCq])?.[1];
  if (v !== cqHash) melde(6, `/${rel}: crafting-qualitaet.js?v=${v}, der Inhalt in dist/ hat ${cqHash} — ein Browser behielte den alten Rechenweg`);
}
// Daten der Rezepte: jede Seite, die sie anfordert, haengt den Hash ihres
// Inhalts an. Mit dem Patch-Stand als Version (bis 28.11.2026) behielte ein
// Browser nach einem zweiten Datenlauf auf denselben Patch einen Tag lang die
// alten Rezepte, waehrend das Markup schon neu ist.
const DATEN = ['crafting-db.json', 'dismantling-items.json'];
const datenHash = Object.fromEntries(DATEN.map((d) => {
  const f = join(DIST, 'assets', d);
  return [d, existsSync(f) ? createHash('sha1').update(readFileSync(f)).digest('hex').slice(0, 8) : null];
}));
// Hier ALLE Seiten (auch Items, Missionen, Schiffe, Hangar): eine Seite, die
// die Rezepte anfordert, kann ueberall entstehen. Kostet rund 3 s.
function alleHtml(dir, aus = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (!['_astro', 'assets', 'vendor'].includes(e.name)) alleHtml(p, aus); }
    else if (e.name.endsWith('.html')) aus.push(p);
  }
  return aus;
}
let datenVerweise = 0, datenSeiten = 0;
for (const f of alleHtml(DIST)) {
  datenSeiten++;
  const h = readFileSync(f, 'utf8');
  if (!h.includes('crafting-db.json') && !h.includes('dismantling-items.json')) continue;
  const rel = f.slice(DIST.length + 1).replace(/\\/g, '/');
  for (const m of h.matchAll(/\/assets\/(crafting-db\.json|dismantling-items\.json)(?:\?v=([^"'&\\\s]*))?/g)) {
    datenVerweise++;
    const soll = datenHash[m[1]];
    if (m[2] !== soll) melde(6, `/${rel}: /assets/${m[1]}${m[2] != null ? '?v=' + m[2] : ' ohne Version'}, der Inhalt in dist/ hat ${soll ?? '(Datei fehlt)'} — ein Browser behielte bis zu einem Tag die alten Daten`);
  }
}
const appJs = join(DIST, 'assets', 'crafting-app.js');
if (!existsSync(appJs)) melde(6, 'dist/assets/crafting-app.js fehlt');
else if (!/VBCraftQualitaet/.test(readFileSync(appJs, 'utf8')) || !/\.simuliere\(/.test(readFileSync(appJs, 'utf8'))) melde(6, 'crafting-app.js ruft VBCraftQualitaet.simuliere nicht — die Werkbank rechnet an diesem Tor vorbei');
const zweiteRechnung = readdirSync(join(DIST, 'assets')).filter((f) => f.endsWith('.js') && f !== 'crafting-qualitaet.js')
  .filter((f) => /modifier_at_(?:min|max)/.test(readFileSync(join(DIST, 'assets', f), 'utf8')));
for (const f of zweiteRechnung) melde(6, `dist/assets/${f} rechnet selbst mit modifier_at_min/max — der Rechenweg gehoert nach crafting-qualitaet.js, sonst zeigt eine Stelle etwas anderes als dieses Tor prueft`);
console.log(`  [6] ${werkbankSeiten} Seite(n) mit der Werkbank (Klinke ${KLINKE.werkbankSeiten}): ${werkbankSeitenListe.join(', ')}; Rechenweg ${cqHash ?? '—'}; ${datenVerweise} Verweis(e) auf die Daten mit Inhaltshash in ${n0(datenSeiten)} Seiten (Klinke ${KLINKE.datenVerweise}); ${zweiteRechnung.length} zweite Rechnung(en)`);
if (datenVerweise < KLINKE.datenVerweise) fehler.push(`${datenVerweise} Verweise auf crafting-db.json/dismantling-items.json, Klinke ${KLINKE.datenVerweise}`);
if (werkbankSeiten < KLINKE.werkbankSeiten) fehler.push(`${werkbankSeiten} Seiten mit der Werkbank, Klinke ${KLINKE.werkbankSeiten}`);

/* ---------- [7] Bauplan-Blaetter ---------- */
// Wertnamen je Sprache aus der Tabelle, die die Seite beim Bauen nutzt
// (src/i18n/craftingWerte.ts, nur ein Typ-Import: esbuild streift ihn ab).
const esbuild = await import('esbuild');
let wertnameSoll = (stat) => stat;
try {
  const quelle = readFileSync(join(ROOT, 'src', 'i18n', 'craftingWerte.ts'), 'utf8');
  const { code } = esbuild.transformSync(quelle, { loader: 'ts', format: 'cjs' });
  const modul = { exports: {} };
  vm.runInNewContext(code, { module: modul, exports: modul.exports }, { filename: 'craftingWerte.ts' });
  if (typeof modul.exports.wertname !== 'function') throw new Error('exportiert kein wertname');
  wertnameSoll = modul.exports.wertname;
} catch (e) { melde(7, `src/i18n/craftingWerte.ts laesst sich nicht laden — ${e.message}`); }
// Zahl aus einer Zelle: „−40 %", „+40%", „±0", „−1,5 %" (de) / „-1.5%" (en)
function zellZahl(t, lang) {
  const s = t.replace(/\s|&nbsp;|&#8239;| /g, '').replace(/%/g, '');
  const zeichen = /^[−-]/.test(s) ? -1 : 1;
  let z = s.replace(/^[+−±-]/, '');
  z = lang === 'de' ? z.replace(/\./g, '').replace(',', '.') : z.replace(/,/g, '');
  const n = Number(z);
  return Number.isFinite(n) ? zeichen * n : NaN;
}
const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
const ohneTags = (h) => {
  let a = '', drin = false;
  for (const c of h) { if (c === '<') drin = true; else if (c === '>') drin = false; else if (!drin) a += c; }
  return a.replace(/&(#\d+|[a-z]+);/g, (m, e) => ENT[e] ?? (e[0] === '#' ? String.fromCharCode(+e.slice(1)) : m)).replace(/\s+/g, ' ').trim();
};
const rezepteNachName = new Map();
for (const b of rezepte) { const k = b.name.toLowerCase(); rezepteNachName.set(k, [...(rezepteNachName.get(k) ?? []), b]); }
let blaetter = 0, blattzeilen = 0, blaetterMitTabelle = 0;
for (const [lang, ordner] of [['en', 'crafting'], ['de', 'de/crafting']]) {
  const dir = join(DIST, ordner);
  if (!existsSync(dir)) { melde(7, `dist/${ordner}/ fehlt`); continue; }
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.html'))) {
    const h = readFileSync(join(dir, f), 'utf8');
    blaetter++;
    // Die Tabelle mit den Spalten „bei Q0 / bei Q1000" (Astro haengt jedem
    // Tag seine Stil-Kennung an, daher [^>]* ueberall).
    const tab = /<table class="dp-table"[^>]*>\s*<thead[^>]*>\s*<tr[^>]*>\s*<th[^>]*>[^<]*<\/th>\s*<th[^>]*>[^<]*<\/th>\s*<th class="dp-num"[^>]*>(?:bei|at) Q0<\/th>\s*<th class="dp-num"[^>]*>(?:bei|at) Q1000<\/th>\s*<\/tr>\s*<\/thead>\s*<tbody[^>]*>([\s\S]*?)<\/tbody>/.exec(h);
    // Name des Rezepts: <h1>, wie es die Seite nennt
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(h);
    const name = h1 ? ohneTags(h1[1]) : '';
    const kandidaten = rezepteNachName.get(name.toLowerCase()) ?? [];
    const sollZeilen = (b) => (b.ingredients ?? []).flatMap((ing) => (ing.quality_effects ?? []).map((qe, qi) => ({ qe, slot: qi === 0 ? (ing.slot ?? '') : '' })));
    const mitWirkung = kandidaten.filter((b) => sollZeilen(b).length);
    if (!tab) {
      if (mitWirkung.length && mitWirkung.length === kandidaten.length) melde(7, `/${ordner}/${f}: „${name}" hat Qualitaetswirkungen, das Blatt keine Tabelle`);
      continue;
    }
    blaetterMitTabelle++;
    if (!kandidaten.length) { melde(7, `/${ordner}/${f}: Blatt „${name}" passt zu keinem Rezept`); continue; }
    const rows = [...tab[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]));
    // Ein Rezept unter den gleichnamigen muss Zeile fuer Zeile passen.
    let bester = null;
    for (const b of kandidaten) {
      const soll = sollZeilen(b);
      const abw = [];
      if (soll.length !== rows.length) { abw.push(`${rows.length} Zeilen statt ${soll.length}`); }
      else {
        rows.forEach((r, k) => {
          const { qe, slot } = soll[k];
          const [slotZelle, wertZelle, z0, z1] = r;
          // Beschriftung: Platz der Zutat (erste Zeile der Zutat) und Wertname
          // in der Sprache des Blatts (eigene Abschrift aus src/i18n)
          const slotIst = ohneTags(slotZelle ?? '');
          if (slotIst !== slot) abw.push(`Zeile ${k + 1}: Platz „${slotIst}" statt „${slot}"`);
          const nameSoll = wertnameSoll(qe.stat, lang);
          const nameIst = ohneTags(wertZelle ?? '');
          if (nameIst !== nameSoll && !nameIst.startsWith(nameSoll + ' (')) abw.push(`Zeile ${k + 1}: Wert „${nameIst}" statt „${nameSoll}"`);
          for (const [zelle, q] of [[z0, qe.quality_min], [z1, qe.quality_max]]) {
            const ist = zellZahl(ohneTags(zelle), lang);
            const sp = spielAnzeige(qe, q);
            const sollZahl = qe.multiplicative ? Math.round(sp * 1000) / 10 : Math.round(sp * 100) / 100;
            if (!(Math.abs(ist - sollZahl) <= 0.051)) abw.push(`${qe.stat} bei Q${q}: „${ohneTags(zelle)}", im Spiel ${sollZahl}${qe.multiplicative ? ' %' : ''}`);
          }
          const text = ohneTags(wertZelle);
          const gegen = gegenDieRegel(qe);
          const niedrig = !gegen && BESSER[qe.stat] === 'niedrig';
          if (gegen !== text.includes('‡')) abw.push(`${qe.stat}: ‡ ${gegen ? 'fehlt' : 'steht ohne Anlass'}`);
          const hatNiedrig = /weniger ist besser|lower is better/.test(text);
          if (niedrig !== hatNiedrig) abw.push(`${qe.stat}: „${lang === 'de' ? 'weniger ist besser' : 'lower is better'}" ${niedrig ? 'fehlt' : 'steht ohne Anlass'}`);
        });
      }
      if (!bester || abw.length < bester.abw.length) bester = { b, abw };
      if (!abw.length) break;
    }
    blattzeilen += rows.length;
    if (bester.abw.length) melde(7, `/${ordner}/${f} („${name}"): ${bester.abw.slice(0, 3).join('; ')}`);
  }
}
console.log(`  [7] ${n0(blaetter)} Bauplan-Blaetter gelesen (Klinke ${n0(KLINKE.blaetter)}), ${n0(blaetterMitTabelle)} mit Qualitaetstabelle, ${n0(blattzeilen)} Zeilen gegen die Anzeige des Spiels (Klinke ${n0(KLINKE.blattzeilen)})`);
if (blaetter < KLINKE.blaetter) fehler.push(`${blaetter} Bauplan-Blaetter, Klinke ${KLINKE.blaetter}`);
if (blattzeilen < KLINKE.blattzeilen) fehler.push(`${blattzeilen} Blattzeilen, Klinke ${KLINKE.blattzeilen}`);

/* ---------- [8] Werkbank bedient ---------- */
let bedient = 0;
if (CQ && werkbankSeitenListe.length) {
  const { oeffneSeite } = await import('./lib/pruefstand.mjs');
  const buendel = new Map();
  // Je Wert ein Rezept: das erste (nach Datenreihenfolge), dessen Zutat den
  // Wert bewegt und das eine Karte in der Werkbank hat.
  const SEITEN = { en: 'topics/crafting.html', de: 'de/topics/crafting.html' };
  for (const [lang, seite] of Object.entries(SEITEN)) {
    if (!existsSync(join(DIST, seite))) { melde(8, `/${seite} fehlt`); continue; }
    let p;
    try {
      p = await oeffneSeite({ dist: DIST, seite, esbuild, buendel, sprache: lang === 'de' ? 'de-DE' : 'en-US' });
      await p.settle(5000);
    } catch (e) { melde(8, `/${seite}: Seite laesst sich nicht laden — ${e.message}`); continue; }
    const doc = p.document;
    const karten = new Map([...doc.querySelectorAll('.cbp[data-i]')].map((k) => [+k.getAttribute('data-i'), k]));
    const erledigt = new Set();
    for (const [stat] of proWert) {
      let fund = null;
      for (let i = 0; i < rezepte.length && !fund; i++) {
        if (!karten.has(i)) continue;
        const ings = rezepte[i].ingredients ?? [];
        const gi = ings.findIndex((ing) => (ing.quality_effects ?? []).some((qe) => qe.stat === stat));
        if (gi >= 0) fund = { i, gi };
      }
      if (!fund) { melde(8, `${lang}: kein Rezept mit Karte fuer „${stat}"`); continue; }
      const b = rezepte[fund.i];
      p.fire(karten.get(fund.i), 'click');
      await p.settle(2000);
      for (const q of [0, 1000]) {
        const regler = doc.querySelector(`.cbm__slider[data-ing="${fund.gi}"]`);
        if (!regler) { melde(8, `${lang} ${b.name}: kein Regler fuer Zutat ${fund.gi}`); break; }
        regler.value = String(q);
        p.fire(regler, 'input');
        await p.settle(500);
        const zeile = [...doc.querySelectorAll('#cbm-out [data-stat]')].find((el) => el.getAttribute('data-stat') === stat);
        if (!zeile) { melde(8, `${lang} ${b.name}: keine Zeile „${stat}" im DOM`); break; }
        const qualitaet = (i) => (i === fund.gi ? q : 500);
        let soll = 0;
        b.ingredients.forEach((ing, i) => { for (const qe of ing.quality_effects ?? []) if (qe.stat === stat) soll += spielAnzeige(qe, qualitaet(i)); });
        const mult = b.ingredients[fund.gi].quality_effects.find((qe) => qe.stat === stat).multiplicative;
        const wo = `${lang} ${b.name} / ${stat} bei Q${q}`;
        if (mult) {
          const em = zeile.querySelector('em');
          const ist = em ? zellZahl(em.textContent.replace(/[()]/g, ''), lang) : NaN;
          const sollZahl = Math.round(soll * 1000) / 10;
          if (!(Math.abs(ist - sollZahl) <= 0.051)) melde(8, `${wo}: zeigt „${em?.textContent}", im Spiel ${sollZahl} %`);
        } else {
          const b1 = zeile.querySelector('.cbm__b1');
          const ist = b1 ? zellZahl(b1.textContent, lang) : NaN;
          if (!(Math.abs(ist - Math.round(soll * 100) / 100) <= 0.0051)) melde(8, `${wo}: zeigt „${b1?.textContent}", im Spiel ${soll}`);
        }
        const u = erwartetesUrteil(stat, soll);
        const kl = zeile.classList;
        const istU = kl.contains('is-besser') ? 'besser' : kl.contains('is-schlechter') ? 'schlechter' : u === 'gleich' ? 'gleich' : null;
        if ((u === 'besser' || u === 'schlechter') && istU !== u) melde(8, `${wo}: Farbe „${istU ?? 'ohne'}" statt „${u}"`);
        if (u == null && (kl.contains('is-besser') || kl.contains('is-schlechter'))) melde(8, `${wo}: Farbe ohne Urteil (Wert „offen")`);
        // Urteil als Text: die Farbe allein erreicht keinen Screenreader
        const srIst = (zeile.querySelector('.cbm__sr')?.textContent ?? '').trim();
        const srSoll = u === 'besser' ? (lang === 'de' ? 'besser als' : 'better than') : u === 'schlechter' ? (lang === 'de' ? 'schlechter als' : 'worse than') : null;
        if (srSoll ? !srIst.includes(srSoll) : srIst !== '') melde(8, `${wo}: Urteil als Text „${srIst}" statt ${srSoll ? '„' + srSoll + ' …"' : 'keinem'}`);
        const zus = zeile.querySelector('.cbm__dir');
        const gegen = zeileGegen(b, stat);
        const sollZus = gegen ? 'gegen' : BESSER[stat] === 'niedrig' ? 'niedrig' : null;
        const istZus = zus ? (zus.classList.contains('cbm__dir--gegen') ? 'gegen' : 'niedrig') : null;
        if (sollZus !== istZus) melde(8, `${wo}: Zusatz unter dem Namen „${istZus ?? 'keiner'}" statt „${sollZus ?? 'keiner'}"`);
      }
      erledigt.add(stat);
      bedient++;
    }
    p.schliesse();
    console.log(`  [8] ${lang}: /${seite} bedient, ${erledigt.size} Werte je an einem Rezept auf Q0 und Q1000 gelesen`);
  }
}
if (bedient < KLINKE.bedient * 2) fehler.push(`${bedient} bediente Werte (beide Sprachen), Klinke ${KLINKE.bedient * 2}`);

for (const [nr, n] of Object.entries(zaehl)) if (n > 8) fehler.push(`[${nr}] … und ${n - 8} weitere`);
if (warnungen.length) {
  console.log(`\nWARNUNG: ${warnungen.filter((w) => !w.startsWith('      ')).length}`);
  for (const w of warnungen) console.log('  ! ' + w);
}
if (fehler.length) {
  console.error(`\nFEHLER: ${fehler.length}`);
  for (const m of fehler) console.error('  ✗ ' + m);
  process.exit(1);
}
console.log('verify-crafting-richtung: ALLE ZUSICHERUNGEN ERFUELLT ✓');
