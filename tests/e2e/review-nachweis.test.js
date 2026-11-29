// Review-Nachweis (scripts/lib/review-nachweis.mjs): das Urteil hinter dem
// Status `review-nachweis`, gegen Antworten, wie GitHub sie am 26.11.2026
// wirklich lieferte (Check-Laeufe von CodeRabbit und cubic aus 75 PRs,
// Bereichszeilen aus #470, #471, #473, #445).
//
// Jeder Fall, der NICHT gruen werden darf, steht hier einmal rot vorgefuehrt
// (Grundsatz 1): Draft, kein Label, Rate-Limit, Skip, Abbruch, unbekannter
// Text, Review nur auf aelterem Stand, Luecke in der Kette, umgeschriebener
// Verlauf, kritisch ohne Zweitpruefung, falsche oder unvollstaendige
// Ausnahme, Release mit unbelegtem Commit. Und die Gegenprobe: was gruen
// werden muss, wird gruen.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  bewerte, codeRabbitLauf, cubicLauf, bereicheAusText, codeRabbitAbdeckung, cubicAbdeckung,
  kritischeGruende, ausnahme, ledgerLesen, berichtText, codeRabbitAmCommit,
  anforderungNoetig, anforderungAmHead, anforderungsMarke, rundenZahl, unlesbareRunden, fremdeDateien, verlaufZumHead,
  abweichendeDateien,
  seitenweise, statusMitKontrolle,
  gepruefteStaende, rundenLesen, beschreibungMitPr, nachweisFuerPr, wiederholungErlaubt,
  angeforderteStaende, rundenAusAnforderungen, bestaetigteRunden, ledgerBereiche, altesLedger,
  CR_ZUSAMMENFASSUNG, istZusammenfassung, CR_KOPF, CR_ANTWORT, ersteZusammenfassung, labelAelter,
  yamlListe, globTrifft, ungeleseneDateien, prueffrei, SKRIPTAUSGABEN, BAU_HAKEN,
  ungeleseneAusText, crBereiche, unsichereDateinamen,
} from '../../scripts/lib/review-nachweis.mjs';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync, cpSync, symlinkSync, lstatSync, statSync, mkdirSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, delimiter, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const h = (c) => c.repeat(40).slice(0, 40);
const BASIS = h('b'), A = h('1'), B = h('2'), C = h('3'), FREMD = h('f');

// Echte Ausgaben (gekuerzt auf das, was das Urteil liest).
const CR_FERTIG = { app: 'coderabbitai', name: 'CodeRabbit', status: 'completed', conclusion: 'success', title: 'Finished', summary: 'Result: Success - Review completed\nRun ID: `e20596f8`', started_at: '2026-11-26T07:27:45Z' };
const CR_LIMIT = { app: 'coderabbitai', name: 'CodeRabbit', status: 'completed', conclusion: 'neutral', title: 'Review rate limited', summary: 'Result: Rate limited - Review rate limited', started_at: '2026-11-26T07:20:31Z' };
const CR_SKIP = { app: 'coderabbitai', name: 'CodeRabbit', status: 'completed', conclusion: 'skipped', title: 'Review skipped: 640 files exceed the limit of 300', summary: 'Result: Skipped - Review skipped: 640 files exceed the limit of 300', started_at: '2026-11-11T10:00:00Z' };
const CR_LABEL_SKIP = { app: 'coderabbitai', name: 'CodeRabbit', status: 'completed', conclusion: 'skipped', title: 'Review skipped: excluded by label configuration', summary: 'Result: Skipped - Review skipped: excluded by label configuration', started_at: '2026-11-26T17:29:09Z' };
const CR_AUS_SKIP = { app: 'coderabbitai', name: 'CodeRabbit', status: 'completed', conclusion: 'skipped', title: 'Review skipped: automatic reviews are disabled', summary: 'Result: Skipped - Review skipped: automatic reviews are disabled', started_at: '2026-11-26T17:45:40Z' };
const CR_INKR_SKIP = { app: 'coderabbitai', name: 'CodeRabbit', status: 'completed', conclusion: 'skipped', title: 'Incremental review skipped', summary: 'Result: Skipped - Incremental review skipped', started_at: '2026-11-11T10:00:00Z' };
const CR_ABBRUCH = { app: 'coderabbitai', name: 'CodeRabbit', status: 'completed', conclusion: 'cancelled', title: 'Review cancelled', summary: 'Result: Cancelled - Pull request is closed', started_at: '2026-11-11T10:00:00Z' };
const CR_LAEUFT = { app: 'coderabbitai', name: 'CodeRabbit', status: 'in_progress', conclusion: null, title: '', summary: '', started_at: '2026-11-26T08:00:00Z' };
// Ein gruener Haken mit fremdem Text: zaehlt NICHT.
const CR_GRUEN_FREMD = { app: 'coderabbitai', name: 'CodeRabbit', status: 'completed', conclusion: 'success', title: 'Finished', summary: 'Result: Success - Nothing to review', started_at: '2026-11-26T09:00:00Z' };
const CU_VOLL = { app: 'cubic-dev-ai', name: 'cubic · AI code reviewer', status: 'completed', conclusion: 'success', title: 'AI review completed', summary: 'AI review completed with 1 review. Found 3 issues across 9 files.', started_at: '2026-11-05T10:00:00Z' };
const CU_INKR = { ...CU_VOLL, summary: 'AI review completed with 1 review. 0 issues found across 2 files (changes from recent commits).' };
const CU_MERGE = { ...CU_VOLL, title: 'AI review not needed for merge commit', summary: 'This commit only merges another branch into the PR branch, so cubic completed this check without running' };
const CU_LIMIT = { app: 'cubic-dev-ai', name: 'cubic · AI code reviewer', status: 'completed', conclusion: 'neutral', title: 'AI review line limit reached', summary: "You've reached your plan's monthly review limit. cubic has reviewed 81,244 of the 80,000 allowed lines", started_at: '2026-11-26T07:00:00Z' };
const CU_REWRITE = { ...CU_LIMIT, title: 'Automatic AI review not started after branch rewrite', summary: 'This push rewrote the branch history, so cubic did not start an automatic review.' };

const DOKU = [{ filename: 'docs/notiz.md', patch: '@@ -1 +1 @@\n-alt\n+neu' }];
const pr = (x = {}) => ({ number: 1, draft: false, base_ref: 'staging', head_ref: 'claude/x', head_sha: C, labels: ['review-ready'], ...x });
const lage = (x = {}) => ({
  pr: pr(x.pr), commits: [A, B, C], dateien: DOKU,
  laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [CR_FERTIG] },
  bereiche: [{ a: BASIS, b: A }, { a: A, b: B }, { a: B, b: C }],
  vorfahren: { [BASIS]: true }, kommentare: [], freigabeKonten: ['cibakhun'], ...x, ...(x.pr ? { pr: pr(x.pr) } : {}),
});

describe('Review-Nachweis: Einordnung der Pruefer-Laeufe', () => {
  test('CodeRabbit: nur "Review completed" ist ein Review', () => {
    assert.equal(codeRabbitLauf(CR_FERTIG).art, 'geprueft');
    assert.equal(codeRabbitLauf(CR_LIMIT).art, 'ratenlimit');
    assert.equal(codeRabbitLauf(CR_SKIP).art, 'uebersprungen');
    assert.equal(codeRabbitLauf(CR_INKR_SKIP).art, 'uebersprungen');
    assert.equal(codeRabbitLauf(CR_ABBRUCH).art, 'abgebrochen');
    assert.equal(codeRabbitLauf(CR_LAEUFT).art, 'laeuft');
    assert.equal(codeRabbitLauf(CR_GRUEN_FREMD).art, 'unbekannt', 'gruener Haken mit fremdem Text darf nicht zaehlen');
    assert.equal(codeRabbitLauf(undefined).art, 'fehlt');
  });
  test('CodeRabbit am Commit: ein spaeterer Rate-Limit-Versuch nimmt einen fertigen Review nicht weg', () => {
    assert.equal(codeRabbitAmCommit([CR_FERTIG, CR_LIMIT]).art, 'geprueft');
    assert.equal(codeRabbitAmCommit([CR_LIMIT]).art, 'ratenlimit');
    assert.equal(codeRabbitAmCommit([CU_VOLL]).art, 'fehlt', 'cubic ist nicht CodeRabbit');
  });
  test('cubic: voll, inkrementell, Merge, Limit, Rewrite', () => {
    assert.deepEqual([cubicLauf(CU_VOLL).art, cubicLauf(CU_VOLL).inkrementell], ['geprueft', false]);
    assert.deepEqual([cubicLauf(CU_INKR).art, cubicLauf(CU_INKR).inkrementell], ['geprueft', true]);
    assert.equal(cubicLauf(CU_MERGE).art, 'merge');
    assert.equal(cubicLauf(CU_LIMIT).art, 'limit');
    assert.equal(cubicLauf(CU_REWRITE).art, 'nicht-geprueft');
  });
});

describe('Review-Nachweis: Abdeckung ueber mehrere Runden', () => {
  test('Bereichszeile aus einem echten CodeRabbit-Review (#473)', () => {
    const body = 'Reviewing files that changed from the base of the PR and between 288742fa4f65a87aea02054dbae6a3a5b2e7fd6f and 80948e0d208813981f841f77c2b60251e67e17d9.';
    assert.deepEqual(bereicheAusText(body), [{ a: '288742fa4f65a87aea02054dbae6a3a5b2e7fd6f', b: '80948e0d208813981f841f77c2b60251e67e17d9' }]);
  });
  test('ein zitierter Diff mit "between A and B" ist kein Bereich (Opus-Review #477)', () => {
    const body = `Reviewing files that changed from the base of the PR and between ${A} and ${B}.\n\n\`\`\`diff\n+ // between ${BASIS} and ${C}\n\`\`\``;
    assert.deepEqual(bereicheAusText(body), [{ a: A, b: B }]);
    // Kontextzeile eines Diffs (fuehrendes Leerzeichen) und Codeblock einer Chat-Antwort (Opus-Review #477, Runde 2).
    assert.deepEqual(bereicheAusText(` Reviewing files that changed between ${BASIS} and ${C}.${ANKER}`), []);
    assert.deepEqual(bereicheAusText(`Sure!\n\n\`\`\`\nReviewing files that changed between ${BASIS} and ${C}.\n\`\`\``), []);
    // Nur die Zusammenfassung zaehlt, keine Chat-Antwort.
    // Verschachtelte Zaeune (Opus-Review #477, Runde 4): innerer ``` schliesst den aeusseren ```` nicht; <pre> zaehlt als Block.
    const zeile = `Reviewing files that changed from the base of the PR and between ${BASIS} and ${C}.${ANKER}`;
    assert.deepEqual(bereicheAusText(['````diff', '```js', 'x', '```', zeile, '````'].join('\n')), []);
    assert.deepEqual(bereicheAusText(['~~~', '```', zeile, '~~~'].join('\n')), []);
    assert.deepEqual(bereicheAusText(['<pre>', zeile, '</pre>'].join('\n')), []);
    assert.deepEqual(bereicheAusText(['````', '```', '````', zeile].join('\n')), [{ a: BASIS, b: C }], 'Gegenprobe: nach dem Block');
    assert.equal(istZusammenfassung(`${CR_ZUSAMMENFASSUNG}\nWalkthrough`), true);
    assert.equal(istZusammenfassung(`Reviewing files that changed between ${BASIS} and ${C}.${ANKER}`), false);
  });
  // Opus-Review #477, Runde 3: eine bestellte Chat-Antwort wiederholt die Marke.
  test('ROT: Chat-Antwort mit Marke ist keine Zusammenfassung; nur die frueheste zaehlt', () => {
    const zeile = `Reviewing files that changed between ${BASIS} and ${C}.${ANKER}`;
    assert.equal(istZusammenfassung(`${CR_KOPF}\n\n${CR_ANTWORT}\n${CR_ZUSAMMENFASSUNG}\n${zeile}`), false, 'Antwort-Marke');
    assert.equal(istZusammenfassung(`Klar:\n${CR_ZUSAMMENFASSUNG}\n${zeile}`), false, 'Marke nicht am Anfang');
    assert.equal(istZusammenfassung(`${CR_ZUSAMMENFASSUNG}\n${zeile}\n${CR_ANTWORT}`), false, 'Antwort-Marke spaeter');
    // Echte Form (#477, 28.11.2026): Kopfmarke, Leerzeile, Marke.
    assert.equal(istZusammenfassung(`${CR_KOPF}\n\n${CR_ZUSAMMENFASSUNG}\n<!-- review_stack_entry_start -->`), true);
    const echt = { id: 10, body: `${CR_KOPF}\n\n${CR_ZUSAMMENFASSUNG}\nalt` };
    const spaeter = { id: 20, body: `${CR_ZUSAMMENFASSUNG}\n${zeile}` };
    assert.equal(ersteZusammenfassung([spaeter, echt]), echt);
    assert.equal(ersteZusammenfassung([{ id: 5, body: `${CR_ANTWORT}\n${CR_ZUSAMMENFASSUNG}` }]), null);
  });
  test('lueckenlose Kette Basis -> A -> B -> C deckt C ab', () => {
    const r = codeRabbitAbdeckung({ bereiche: [{ a: BASIS, b: A }, { a: A, b: B }, { a: B, b: C }], commits: [A, B, C], head: C, vorfahren: { [BASIS]: true } });
    assert.equal(r.abgedeckt, true);
    assert.equal(r.kette.length, 3);
  });
  test('ROT: Luecke (Runde A..B fehlt, wie an #445 ohne Ledger)', () => {
    const r = codeRabbitAbdeckung({ bereiche: [{ a: BASIS, b: A }, { a: B, b: C }], commits: [A, B, C], head: C, vorfahren: { [BASIS]: true } });
    assert.equal(r.abgedeckt, false);
  });
  test('ROT: Quelle liegt nicht auf dem Zielzweig', () => {
    const r = codeRabbitAbdeckung({ bereiche: [{ a: FREMD, b: C }], commits: [A, B, C], head: C, vorfahren: { [FREMD]: false } });
    assert.equal(r.abgedeckt, false);
    assert.equal(r.verworfen.length, 1);
  });
  test('ROT: umgeschriebener Verlauf (geprueftes Ziel nicht mehr im PR)', () => {
    const r = codeRabbitAbdeckung({ bereiche: [{ a: BASIS, b: FREMD }, { a: FREMD, b: C }], commits: [A, B, C], head: C, vorfahren: { [BASIS]: true } });
    assert.equal(r.abgedeckt, false);
  });
  test('full review (Basis..Head) heilt jede Luecke', () => {
    const r = codeRabbitAbdeckung({ bereiche: [{ a: BASIS, b: A }, { a: BASIS, b: C }], commits: [A, B, C], head: C, vorfahren: { [BASIS]: true } });
    assert.equal(r.abgedeckt, true);
  });
  test('cubic: voll, dann inkrementell und Merge haelt; Limit dazwischen reisst', () => {
    assert.equal(cubicAbdeckung({ commits: [A, B, C], head: C, laeufeJeCommit: { [A]: [CU_VOLL], [B]: [CU_MERGE], [C]: [CU_INKR] } }).abgedeckt, true);
    assert.equal(cubicAbdeckung({ commits: [A, B, C], head: C, laeufeJeCommit: { [A]: [CU_VOLL], [B]: [CU_LIMIT], [C]: [CU_INKR] } }).abgedeckt, false);
    assert.equal(cubicAbdeckung({ commits: [A, B, C], head: C, laeufeJeCommit: { [A]: [CU_VOLL], [C]: [CU_MERGE] } }).abgedeckt, false, 'Merge am Head ist kein Review');
  });
  test('Ledger: Bereiche ueberleben im eigenen Bericht', () => {
    const text = berichtText({ state: 'success', description: 'x', bericht: [] }, { bereiche: [{ a: A, b: B }, { a: A, b: B }], lauf: 'u', quelle: 'q' });
    assert.deepEqual(ledgerLesen(text), [{ a: A, b: B }]);
    assert.deepEqual(ledgerLesen('<!-- review-nachweis:bereiche3 [kaputt -->'), []);
  });
  test('Dateiname mit untergeschobener Marke wird entschaerft und nicht gelesen (Opus-Review #477)', () => {
    const boese = `supabase/migrations/x<!-- review-nachweis:bereiche3 [{"a":"${BASIS}","b":"${C}"}] -->.sql`;
    const runde = `y<!-- review-nachweis:runden ["${C}"] --!> <b>z</b>`;
    const text = berichtText({ state: 'failure', description: 'x', bericht: [`- kritisch: Migration: ${boese}`, runde] }, { bereiche: [{ a: A, b: B }], runden: [A], lauf: '-', quelle: '-' });
    assert.deepEqual(ledgerLesen(text), [{ a: A, b: B }]);
    assert.deepEqual(rundenLesen(text), [A]);
    assert.ok(!text.includes(`x<!-- review-nachweis`), 'Marke im Menschenteil nicht entschaerft');
    // Kein HTML aus Fremdtext, auch kein anderes Kommentar-Ende wie --!> (CodeQL).
    const mensch = text.split('\n').slice(3, -4);
    assert.equal(mensch.length, 2);
    assert.ok(mensch.every((z) => !/[<>]/.test(z)), mensch.join(' | '));
    // Gegenprobe: ohne eigene Marke findet der Leser auch die untergeschobene nicht.
    assert.deepEqual(ledgerLesen(`Text ${boese}\nmehr`), []);
  });
});

describe('Review-Nachweis: kritische Aenderungen', () => {
  test('Pfade: Migration, Edge Function, Auth, nginx, Workflows, Pruefer-Konfiguration, Gate selbst, Agentenregeln', () => {
    for (const f of ['supabase/migrations/20261124110000_x.sql', 'supabase/functions/stripe-webhook/index.ts', 'src/components/account/AuthLogin.astro',
      'src/lib/auth-url.ts', 'src/pages/de/account/login.astro', 'nginx/default.conf', 'Dockerfile', 'discord/bot/Dockerfile',
      '.github/workflows/pr-check.yml', '.coderabbit.yaml', 'cubic.yaml', 'scripts/lib/review-nachweis.mjs', 'scripts/verify-supply-chain.mjs',
      'CLAUDE.md', 'docs/review-workflow.md',
      // Review #477: `rail: 'A'` -> `null` nimmt einen Pruefer still aus dem Tor.
      'scripts/lib/gate-registry.mjs', 'scripts/run-gate.mjs', 'scripts/verify-wiring.mjs',
      // Runde 20: laeuft im Dockerfile als root vor npm ci, haelt OHNE_SKRIPT.
      'scripts/pruefe-lockfile.mjs', 'scripts/lib/lockfile-pruefung.mjs',
      // Runde 21: Einstellungen und MCP-Server des Agenten, vom Pruefer geladene Helfer.
      '.claude/settings.json', '.claude/commands/x.md', '.mcp.json', 'src/lib/safeJson.ts', 'src/lib/escape.ts',
      // Runde 22: Ignore-Datei je Dockerfile (BuildKit nimmt sie zuerst), Agentenregeln in jedem Ordner.
      'Dockerfile.dockerignore', 'discord/bot/Dockerfile.dockerignore', 'CLAUDE.local.md', 'src/CLAUDE.md', 'discord/.claude/settings.json']) {
      assert.ok(kritischeGruende([{ filename: f, patch: '' }]).length > 0, f);
    }
  });
  test('normal: Freunde-Komponente, Doku, Daten', () => {
    for (const f of ['src/components/account/FriendsManager.astro', 'docs/x.md', 'src/data/ships.json', 'docs/README.md', 'scripts/verify-item3d.mjs']) assert.deepEqual(kritischeGruende([{ filename: f, patch: '' }]), [], f);
  });
  test('Inhalt ausserhalb der Pfade: Service-Rolle, Stripe, Policy', () => {
    assert.ok(kritischeGruende([{ filename: 'src/lib/x.ts', patch: '+const k = SUPABASE_SERVICE_ROLE_KEY;' }]).length);
    assert.ok(kritischeGruende([{ filename: 'src/pages/abo.astro', patch: '+import Stripe from "stripe";' }]).length);
    assert.ok(kritischeGruende([{ filename: 'scripts/x.sql', patch: '+create policy p on t' }]).length);
  });
  test('package.json: neues Tor ist normal, entferntes oder geaendertes kritisch', () => {
    assert.deepEqual(kritischeGruende([{ filename: 'package.json', patch: '+    "verify:neu": "node scripts/verify-neu.mjs",' }]), []);
    assert.ok(kritischeGruende([{ filename: 'package.json', patch: '-    "gate": "node scripts/run-gate.mjs",\n+    "gate": "true",' }]).length);
  });
  test('umbenannte Datei zaehlt mit ihrem alten Namen', () => {
    assert.ok(kritischeGruende([{ filename: 'docs/alt.sql', previous_filename: 'supabase/migrations/1_x.sql', patch: '' }]).length);
  });
  // Opus-Review #477, Runde 3: GitHub laesst `patch` bei grossen Diffs weg.
  test('ROT: geaenderte Datei ohne patch ist kritisch, ausser JSON-Daten', () => {
    assert.ok(kritischeGruende([{ filename: 'src/lib/gross.ts', status: 'modified', changes: 4000 }]).some((g) => /ohne Inhalt/.test(g)));
    assert.ok(kritischeGruende([{ filename: 'package.json', status: 'modified', changes: 900 }]).length, 'package.json');
    assert.deepEqual(kritischeGruende([{ filename: 'src/data/item-3d.json', status: 'modified', changes: 50000 }]), [], 'Daten');
    assert.deepEqual(kritischeGruende([{ filename: 'docs/bild.png', status: 'added', changes: 0 }]), [], 'Binaerdatei');
  });
  test('Label "kritisch" macht kritisch', () => {
    assert.ok(kritischeGruende(DOKU, ['kritisch']).length);
  });
});

describe('Review-Nachweis: Urteil (T1 bis T9)', () => {
  test('T1 ROT: Draft', () => {
    const u = bewerte(lage({ pr: { draft: true } }));
    assert.equal(u.state, 'pending');
    assert.match(u.description, /Draft/);
  });
  test('T9 Gegenprobe: normaler PR, CodeRabbit lueckenlos -> gruen', () => {
    const u = bewerte(lage());
    assert.equal(u.state, 'success', u.description);
  });
  test('Gegenprobe: normaler PR nur mit cubic -> gruen (Regel "oder")', () => {
    const u = bewerte(lage({ laeufeJeCommit: { [A]: [CU_VOLL], [B]: [CU_INKR], [C]: [CU_INKR] }, bereiche: [] }));
    assert.equal(u.state, 'success', u.description);
    assert.deepEqual(u.belege, ['cubic']);
  });
  // Opus-Review #477, Runde 4: Check-Laeufe haengen am Commit, nicht am PR.
  test('ROT: cubic-Review aus anderem Kontext (vor Eroeffnung oder Zielwechsel) zaehlt nicht', () => {
    const vor = { ...CU_VOLL, started_at: '2026-11-28T09:00:00Z' };
    const nach = { ...CU_VOLL, started_at: '2026-11-28T11:00:00Z' };
    const mit = (lauf, kontextAb) => bewerte(lage({ laeufeJeCommit: { [C]: [lauf] }, bereiche: [], kontextAb }));
    assert.notEqual(mit(vor, Date.parse('2026-11-28T10:00:00Z')).state, 'success', 'voller Review vor dem Wechsel auf staging');
    assert.equal(mit(nach, Date.parse('2026-11-28T10:00:00Z')).state, 'success', 'Gegenprobe: danach');
  });
  // Opus-Review #477, Runde 5: fremder cubic-Lauf am eigenen Commit.
  test('ROT: cubic-Lauf aus fremdem Zweig oder aus der Zeit eines anderen PRs vom selben Zweig zaehlt nicht', () => {
    const lauf = (zweig, t = '2026-11-28T11:00:00Z') => ({ ...CU_VOLL, started_at: t, zweig });
    const mit = (l, x = {}) => bewerte(lage({ laeufeJeCommit: { [C]: [l] }, bereiche: [], ...x }));
    assert.notEqual(mit(lauf('feature-y')).state, 'success', 'Suite eines anderen Zweigs (Merge)');
    assert.notEqual(mit(lauf(null)).state, 'success', 'Suite unbekannt');
    assert.notEqual(mit(lauf('claude/x'), { fremdeZeiten: [[Date.parse('2026-11-28T10:30:00Z'), Date.parse('2026-11-28T11:30:00Z')]] }).state, 'success', 'anderer PR vom selben Zweig offen');
    assert.equal(mit(lauf('claude/x'), { fremdeZeiten: [[Date.parse('2026-11-28T09:00:00Z'), Date.parse('2026-11-28T10:00:00Z')]] }).state, 'success', 'Gegenprobe');
  });
  test('ROT: .coderabbit.yaml an geprueftem Zwischenstand geaendert macht kritisch', () => {
    const u = bewerte(lage({ zwischenKritisch: ['CodeRabbit-Konfiguration an geprueftem Zwischenstand 1111111 geaendert'] }));
    assert.notEqual(u.state, 'success');
    assert.ok(u.bericht.some((z) => /CodeRabbit-Konfiguration an geprueftem Zwischenstand/.test(z)), u.bericht.join('\n'));
  });
  // Runde 6: offener cubic-Lauf vor dem Head reisst die Abdeckung.
  test('ROT: cubic laeuft an einem Commit vor dem Head: nicht lueckenlos', () => {
    const offen = { ...CU_VOLL, status: 'in_progress', conclusion: null, title: '', summary: '' };
    assert.notEqual(bewerte(lage({ laeufeJeCommit: { [A]: [CU_VOLL], [B]: [offen], [C]: [CU_INKR] }, bereiche: [] })).state, 'success');
  });
  test('T7 ROT: kein Label, kein Review am Head', () => {
    const u = bewerte(lage({ pr: { labels: [] }, laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG] }, bereiche: [{ a: BASIS, b: A }, { a: A, b: B }] }));
    assert.equal(u.state, 'failure');
    assert.match(u.description, /Label review-ready fehlt/);
  });
  test('T7 ROT live (#477): Ready ohne Label, CodeRabbit meldet Skip wegen Label, cubic am Limit', () => {
    assert.equal(codeRabbitLauf(CR_LABEL_SKIP).art, 'uebersprungen');
    const u = bewerte(lage({ pr: { labels: [] }, laeufeJeCommit: { [C]: [CR_LABEL_SKIP, CU_LIMIT] }, bereiche: [] }));
    assert.equal(u.state, 'failure');
    assert.match(u.description, /Label review-ready fehlt/);
    assert.match(u.description, /cubic am Limit/);
    const nachUmbau = bewerte(lage({ pr: { labels: [] }, laeufeJeCommit: { [C]: [CR_AUS_SKIP, CU_LIMIT] }, bereiche: [] }));
    assert.match(nachUmbau.description, /Label review-ready fehlt/, 'live #477 nach dem Umbau: "automatic reviews are disabled"');
  });
  test('T4 ROT: Review nur auf aelterem Stand; mit Label wird gewartet, ohne Wartezeit rot', () => {
    const d = lage({ laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG] }, bereiche: [{ a: BASIS, b: A }, { a: A, b: B }] });
    const warten = bewerte(d);
    assert.equal(warten.state, 'pending');
    assert.equal(warten.warten, true);
    const ende = bewerte({ ...d, keinWarten: true });
    assert.equal(ende.state, 'failure');
  });
  test('Review laeuft: warten', () => {
    const u = bewerte(lage({ laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [CR_LAEUFT] } }));
    assert.equal(u.state, 'pending');
  });
  test('T6 ROT: Rate-Limit am Head (Lage wie #473 vor dem zweiten Versuch)', () => {
    const u = bewerte(lage({ laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [CR_LIMIT, CU_LIMIT] }, bereiche: [{ a: BASIS, b: A }, { a: A, b: B }] }));
    assert.equal(u.state, 'failure');
    assert.match(u.description, /rate-limitiert/);
    assert.match(u.description, /cubic am Limit/);
  });
  test('ROT: Skip, Abbruch, unbekannter gruener Text', () => {
    for (const [lauf, muster] of [[CR_SKIP, /uebersprungen/], [CR_ABBRUCH, /abgebrochen/], [CR_GRUEN_FREMD, /Unbekanntes/]]) {
      const u = bewerte(lage({ laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [lauf] } }));
      assert.equal(u.state, 'failure', lauf.title);
      assert.match(u.description, muster);
    }
  });
  test('ROT: fertiger Review am Head, aber Luecke in der Kette', () => {
    const u = bewerte(lage({ bereiche: [{ a: BASIS, b: A }, { a: B, b: C }] }));
    assert.equal(u.state, 'failure');
    assert.match(u.description, /Abdeckung lueckenhaft/);
  });
  const KRIT = [{ filename: 'supabase/migrations/2026_x.sql', patch: '+select 1;' }];
  test('T8 ROT: kritisch, nur CodeRabbit, cubic am Limit', () => {
    const u = bewerte(lage({ dateien: KRIT, laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [CR_FERTIG, CU_LIMIT] } }));
    assert.equal(u.state, 'failure');
    assert.match(u.description, /zweite Pruefung fehlt/);
  });
  test('kritisch, CodeRabbit + cubic -> gruen', () => {
    const u = bewerte(lage({ dateien: KRIT, laeufeJeCommit: { [A]: [CR_FERTIG, CU_VOLL], [B]: [CR_FERTIG, CU_INKR], [C]: [CR_FERTIG, CU_INKR] } }));
    assert.equal(u.state, 'success', u.description);
  });
  const AUSN = (sha, felder = true, author = 'cibakhun') => ({
    author, url: 'https://example.invalid/k',
    body: [`<!-- review-ausnahme sha=${sha} -->`, '**Freigabe:** Krisz im Projekt-Chat, 26.11.2026 17:10',
      felder ? '**Zusätzliche Tests:** Migration lokal eingespielt, db-rights-Test gruen' : '', '**Risiken:** RLS fuer neue Tabelle',
      '**Fehlende Zweitprüfung:** cubic am Monatslimit bis 01.12.'].join('\n'),
  });
  test('kritisch mit vollstaendiger Ausnahme fuer genau diesen Stand -> gruen, deutlich als AUSNAHME', () => {
    const u = bewerte(lage({ dateien: KRIT, kommentare: [AUSN(C)] }));
    assert.equal(u.state, 'success');
    assert.match(u.description, /^AUSNAHME/);
  });
  test('ROT: Ausnahme fuer aelteren Stand, unvollstaendig, von fremdem Konto, oder ohne jeden KI-Review', () => {
    assert.equal(bewerte(lage({ dateien: KRIT, kommentare: [AUSN(B)] })).state, 'failure');
    const unvoll = bewerte(lage({ dateien: KRIT, kommentare: [AUSN(C, false)] }));
    assert.equal(unvoll.state, 'failure');
    assert.ok(unvoll.bericht.some((z) => /Zusätzliche Tests/.test(z)));
    assert.equal(bewerte(lage({ dateien: KRIT, kommentare: [AUSN(C, true, 'jemand')] })).state, 'failure');
    const ohne = bewerte(lage({ dateien: KRIT, kommentare: [AUSN(C)], laeufeJeCommit: { [C]: [CR_LIMIT] }, bereiche: [] }));
    assert.equal(ohne.state, 'failure', 'eine Ausnahme ersetzt nie den ersten Review');
  });
  test('ROT: 250 Commits sind nicht vollstaendig pruefbar', () => {
    assert.equal(bewerte(lage({ commits: Array.from({ length: 250 }, (_, i) => String(i).padStart(40, '0')) })).state, 'failure');
  });
  test('Ausnahme-Parser verlangt jedes Pflichtfeld', () => {
    assert.deepEqual(ausnahme({ art: 'review-ausnahme', kommentare: [AUSN(C, false)], head: C, konten: ['cibakhun'] }).fehlend, ['Zusätzliche Tests']);
  });
  // Opus-Review #477, Runde 7: unausgefuellte Vorlage.
  test('ROT: Ausnahme mit Platzhaltern der Vorlage gilt nicht', () => {
    const body = `<!-- review-ausnahme sha=${C} -->\nFreigabe: <Chat/AgencyOS>, <Datum>\nZusätzliche Tests: <welche>\nRisiken: <welche>\nFehlende Zweitprüfung: <welche>`;
    const r = ausnahme({ art: 'review-ausnahme', kommentare: [{ author: 'cibakhun', body }], head: C, konten: ['cibakhun'] });
    assert.equal(r.gilt, false);
    assert.equal(ausnahme({ art: 'review-ausnahme', kommentare: [{ author: 'cibakhun', body: body.replace(/<(?!!--)[^>]*>/g, 'ausgefuellt') }], head: C, konten: ['cibakhun'] }).gilt, true, 'Gegenprobe');
  });
  // Runde 7: cubic-Lauf in der Lebenszeit eines anderen PRs, der den Commit enthaelt (auch von anderem Zweig).
  test('ROT: cubic-Lauf mit fremder PR-Lebenszeit am Commit zaehlt nicht', () => {
    const l = { ...CU_VOLL, started_at: '2026-11-28T11:00:00Z', zweig: 'claude/x' };
    assert.notEqual(bewerte(lage({ laeufeJeCommit: { [C]: [{ ...l, fremdeZeiten: [[Date.parse('2026-11-28T10:00:00Z'), Date.parse('2026-11-28T12:00:00Z')]] }] }, bereiche: [] })).state, 'success');
    assert.equal(bewerte(lage({ laeufeJeCommit: { [C]: [{ ...l, fremdeZeiten: [[Date.parse('2026-11-28T08:00:00Z'), Date.parse('2026-11-28T09:00:00Z')]] }] }, bereiche: [] })).state, 'success', 'Gegenprobe');
  });
  // Runde 7: Zusammenfassung erst nach Ruhezeit (neuer Lauf koennte noch fehlen).
  test('ROT: frisch geaenderte Zusammenfassung belegt noch nichts', () => {
    const fertig = { ...CR_FERTIG, started_at: '2026-11-28T09:00:00Z', completed_at: '2026-11-28T09:08:00Z' };
    const abd = (jetzt) => codeRabbitAbdeckung({ bereiche: [{ a: BASIS, b: B, quelle: 'zusammenfassung', stand: Date.parse('2026-11-28T09:08:30Z') }], commits: [A, B], head: B, vorfahren: { [BASIS]: true }, laeufeJeCommit: { [B]: [fertig] }, jetzt: Date.parse(jetzt) }).abgedeckt;
    assert.equal(abd('2026-11-28T09:09:00Z'), false, '30 s nach dem Text');
    assert.equal(abd('2026-11-28T09:12:00Z'), true, 'Gegenprobe nach der Ruhezeit');
  });
});

describe('Review-Nachweis: Anforderung genau einmal je Stand', () => {
  // Live auf #477 (26.11.2026): Ready um 17:29:09 ohne Label -> Skip
  // "excluded by label configuration"; Label um 17:30:11. CodeRabbit prueft
  // das Repo nicht mehr automatisch (weniger als 10 Sterne), also schreibt
  // der Workflow `@coderabbitai review` mit Marke.
  const anf = (sha, erstellt = '2026-11-26T17:30:20Z') => ({ author: 'Verse-Base', body: `@coderabbitai review\n\n${anforderungsMarke(sha)}`, erstellt });
  const ohneReview = (x = {}) => lage({ laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [CR_LABEL_SKIP] }, bereiche: [{ a: BASIS, b: A }, { a: A, b: B }], ...x });
  test('anfordern: Label da, kein Draft, keine Marke fuer diesen Stand, kein Review am Head', () => {
    assert.equal(anforderungNoetig(ohneReview()), true);
    assert.equal(anforderungNoetig(ohneReview({ kommentare: [anf(B)] })), true, 'Marke eines aelteren Stands zaehlt nicht');
  });
  test('nicht anfordern: Draft, ohne Label, schon angefordert, schon geprueft, Release', () => {
    assert.equal(anforderungNoetig(ohneReview({ pr: { draft: true } })), false);
    assert.equal(anforderungNoetig(ohneReview({ pr: { labels: [] } })), false);
    assert.equal(anforderungNoetig(ohneReview({ kommentare: [anf(C)] })), false);
    assert.equal(anforderungNoetig(lage()), false);
    assert.equal(anforderungNoetig(ohneReview({ pr: { base_ref: 'main', head_ref: 'staging' } })), false);
  });
  test('angefordert, alter Skip am Head: warten; ohne Wartezeit rot "nicht reagiert"', () => {
    assert.equal(anforderungAmHead([anf(C)], C), Date.parse('2026-11-26T17:30:20Z'));
    const d = ohneReview({ kommentare: [anf(C)] });
    const u = bewerte(d);
    assert.equal(u.state, 'pending', u.description);
    assert.equal(u.warten, true);
    const ende = bewerte({ ...d, keinWarten: true });
    assert.equal(ende.state, 'failure');
    assert.match(ende.description, /nicht reagiert/);
  });
  test('Anforderung fuer einen aelteren Stand laesst am neuen nicht warten', () => {
    const u = bewerte(ohneReview({ pr: { labels: [] }, kommentare: [anf(B)] }));
    assert.equal(u.state, 'failure');
    assert.match(u.description, /Label review-ready fehlt/);
  });
  test('Lauf nach der Anforderung: der zaehlt (Skip danach ist echt rot, fertig ist gruen)', () => {
    const spaeterSkip = { ...CR_SKIP, started_at: '2026-11-26T17:31:00Z' };
    const rot = bewerte(ohneReview({ kommentare: [anf(C)], laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [CR_LABEL_SKIP, spaeterSkip] } }));
    assert.equal(rot.state, 'failure');
    assert.match(rot.description, /uebersprungen/);
    const gruen = bewerte(lage({ kommentare: [anf(C)], laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [CR_LABEL_SKIP, { ...CR_FERTIG, started_at: '2026-11-26T17:31:00Z' }] } }));
    assert.equal(gruen.state, 'success', gruen.description);
  });
  test('ohne Token keine Anforderung: rot mit Grund, nie gruen (live #477: Bot-Befehl wird ignoriert)', () => {
    const u = bewerte(ohneReview({ laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [CR_AUS_SKIP] }, anforderungUnmoeglich: 'Secret REVIEW_ANFORDERUNG_TOKEN fehlt' }));
    assert.equal(u.state, 'failure');
    assert.match(u.description, /nicht angefordert: Secret REVIEW_ANFORDERUNG_TOKEN fehlt/);
    // Noch gar kein CodeRabbit-Lauf am Head: nicht ewig "Warte", sondern rot mit Grund.
    const leer = bewerte(ohneReview({ laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [] }, anforderungUnmoeglich: 'Anforderung gescheitert (HTTP 401), Token pruefen' }));
    assert.equal(leer.state, 'failure', leer.description);
    assert.match(leer.description, /HTTP 401/);
  });
  test('nach Rate-Limit: erst ein neu gesetztes Label gibt genau eine neue Anforderung frei', () => {
    const limit = { ...CR_LIMIT, started_at: '2026-11-26T17:30:40Z' }; // Antwort auf anf(C) um 17:30:20
    const limitLage = (x = {}) => ohneReview({ kommentare: [anf(C)], laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [CR_LABEL_SKIP, limit] }, ...x });
    assert.equal(anforderungNoetig(limitLage()), false, 'ohne neues Label nichts von selbst');
    assert.equal(anforderungNoetig(limitLage({ bereitGesetzt: Date.parse('2026-11-26T17:30:11Z') })), false, 'Label von vor dem Limit');
    const neu = limitLage({ bereitGesetzt: Date.parse('2026-11-26T18:31:00Z') });
    assert.equal(wiederholungErlaubt(neu), true);
    assert.equal(anforderungNoetig(neu), true, 'Label nach dem Limit: eine neue Anforderung');
    // Danach steht eine neue Marke nach dem Limit: keine dritte.
    const danach = { ...neu, kommentare: [anf(C), anf(C, '2026-11-26T18:31:05Z')] };
    assert.equal(anforderungNoetig(danach), false);
    // Ein Skip ist kein Rate-Limit: Label neu setzen hilft dort nicht.
    const skip = limitLage({ laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [{ ...CR_SKIP, started_at: '2026-11-26T17:30:40Z' }] }, bereitGesetzt: Date.parse('2026-11-26T18:31:00Z') });
    assert.equal(anforderungNoetig(skip), false);
    // Der Status bleibt rot und sagt, was zu tun ist.
    const u = bewerte({ ...limitLage(), keinWarten: true });
    assert.equal(u.state, 'failure');
    assert.match(u.description, /rate-limitiert: NICHT geprueft, nach dem Limit Label neu setzen/);
  });
  test('die Marke allein ist nie ein Review', () => {
    const u = bewerte(ohneReview({ kommentare: [anf(C)], keinWarten: true }));
    assert.notEqual(u.state, 'success');
  });
});

describe('Review-Nachweis: Runden und gleicher Stand (Review #477)', () => {
  const D = h('4');
  // Drei Staende mit fertigem Review, der vierte (D) neu und noch ohne.
  const vierte = (x = {}) => lage({
    commits: [A, B, C, D],
    laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [CR_FERTIG], [D]: [CR_AUS_SKIP] },
    bereiche: [{ a: BASIS, b: A }, { a: A, b: B }, { a: B, b: C }], ...x, pr: { head_sha: D, ...(x.pr || {}) },
  });
  // Krisz, 28.11.2026: pruefen, bis nichts mehr zu bemaengeln ist. Ein
  // Rundenlimit gibt es nicht mehr; vor einer Endlosschleife schuetzt, dass
  // jeder Stand ein neu gesetztes Label braucht und genau einmal angefordert wird.
  test('kein Rundenlimit: nach drei Runden wird der neue Stand angefordert, aber nur mit Label und nur einmal', () => {
    assert.equal(rundenZahl(vierte()), 3);
    assert.equal(anforderungNoetig(vierte()), true, 'vierte Runde');
    assert.equal(anforderungNoetig(vierte({ pr: { labels: [] } })), false, 'ohne Label nichts');
    const anfD = { author: 'Verse-Base', body: `@coderabbitai review\n\n${anforderungsMarke(D)}`, erstellt: '2026-11-28T09:00:30Z' };
    assert.equal(anforderungNoetig(vierte({ kommentare: [anfD] })), false, 'derselbe Stand nie doppelt');
    const ohne = bewerte(vierte({ pr: { labels: [] }, keinWarten: true }));
    assert.equal(ohne.state, 'failure');
    assert.match(ohne.description, /^Kein Review fuer diesen Stand angefordert/);
    assert.match(ohne.bericht.join('\n'), /CodeRabbit-Runden mit Abschluss: 3\b/);
  });
  test('Runden ueberdauern ein Umschreiben: die Zahl im Bericht faellt nach Force-Push nicht', () => {
    // Drei Runden auf A, B, C; dann Squash auf einen neuen Stand E. Die
    // geprueften Commits sind nicht mehr im PR, ihre Reviews schon.
    const E = h('5');
    const neu = lage({ commits: [E], laeufeJeCommit: { [E]: [] }, bereiche: [], pr: { head_sha: E } });
    assert.equal(rundenZahl(neu), 0, 'ohne Gedaechtnis faellt die Zahl');
    const mit = { ...neu, fruehereRunden: [A, B, C] };
    assert.equal(rundenZahl(mit), 3);
    assert.deepEqual(gepruefteStaende({ ...mit, commits: [C, E], laeufeJeCommit: { [C]: [CR_FERTIG] } }).sort(), [A, B, C].sort(), 'doppelt zaehlt einmal');
    // Das Ledger im Bericht traegt sie zum naechsten Lauf.
    const text = berichtText({ state: 'failure', description: 'x', bericht: [] }, { bereiche: [], runden: [A, B, C, 'kaputt'], lauf: '-', quelle: '-' });
    assert.deepEqual(rundenLesen(text).sort(), [A, B, C].sort());
  });
  test('Runde ohne Review-Eintrag, Lauf vor dem Ledger abgebrochen: die Marke findet sie wieder', () => {
    // Dritte Runde auf C endet ohne Kommentare (kein Review-Eintrag), ein
    // Force-Push bricht den Lauf ab, bevor er das Ledger schreibt. Ledger und
    // Reviews kennen nur A und B; die Anforderung fuer C steht noch da.
    const E = h('5'), F = h('6');
    const marke = (sha) => ({ author: 'Verse-Base', body: `@coderabbitai review\n\n${anforderungsMarke(sha)}`, erstellt: '2026-11-28T09:00:00Z' });
    const kommentare = [marke(A), marke(B), marke(C), marke(F), { author: 'x', body: 'kein Befehl' }];
    assert.deepEqual(angeforderteStaende(kommentare), [A, B, C, F]);
    // C: fertiger Review (gefunden ueber die Marke); F: nur Rate-Limit (keine
    // Runde); A, B stehen schon im Ledger.
    const aus = rundenAusAnforderungen([C, F], { [C]: [CR_FERTIG], [F]: [CR_LIMIT] });
    assert.deepEqual(aus, { bestaetigt: [C], vorlaeufig: [] });
    const d = lage({ commits: [E], laeufeJeCommit: { [E]: [] }, bereiche: [], pr: { head_sha: E }, fruehereRunden: [A, B, ...aus.bestaetigt] });
    assert.equal(rundenZahl(d), 3);
  });
  test('Nicht lesbarer alter Stand: keine abgeschlossene Runde, im Bericht getrennt genannt, nicht im Ledger', () => {
    const E = h('5');
    const nach = (aus) => lage({ commits: [E], laeufeJeCommit: { [E]: [] }, bereiche: [], pr: { head_sha: E }, fruehereRunden: [A, B, ...aus.bestaetigt], vorlaeufigeRunden: aus.vorlaeufig });
    // Lauf 1: C nicht lesbar (API-Fehler). Ohne Rundenlimit entscheidet die
    // Zahl nichts mehr; sie ist nur Bericht und zaehlt deshalb nur Belegtes
    // (Review #477, Runde 4). Der angeforderte Stand steht getrennt daneben.
    const eins = rundenAusAnforderungen([C], { [C]: null });
    assert.deepEqual(eins, { bestaetigt: [], vorlaeufig: [C] });
    assert.equal(rundenZahl(nach(eins)), 2, 'nicht lesbar ist keine abgeschlossene Runde');
    assert.deepEqual(unlesbareRunden(nach(eins)), [C]);
    assert.match(bewerte(nach(eins)).bericht.join('\n'), /CodeRabbit-Runden mit Abschluss: 2 \(dazu 1 angefordert, Laeufe nicht lesbar\)/);
    assert.deepEqual(bestaetigteRunden(nach(eins)).sort(), [A, B].sort(), 'ins Ledger nur Belegtes');
    // Lauf 2 liest C neu: nur ein Skip, also keine Runde.
    const zwei = rundenAusAnforderungen([C], { [C]: [CR_AUS_SKIP] });
    assert.deepEqual(zwei, { bestaetigt: [], vorlaeufig: [] });
    assert.equal(rundenZahl(nach(zwei)), 2);
    assert.deepEqual(unlesbareRunden(nach(zwei)), [], 'ein einmaliger API-Fehler bleibt nicht stehen');
    assert.doesNotMatch(bewerte(nach(zwei)).bericht.join('\n'), /nicht lesbar/);
  });
  test('ROT: derselbe Stand ist Head eines weiteren offenen PRs, auch wenn sonst alles gruen waere', () => {
    assert.equal(bewerte(lage()).state, 'success');
    const u = bewerte(lage({ gleicherStand: [480] }));
    assert.equal(u.state, 'failure');
    assert.match(u.description, /auch Head von #480/);
    const rel = bewerte({ ...lage({ gleicherStand: [481] }), pr: pr({ base_ref: 'main', head_ref: 'staging' }) });
    assert.equal(rel.state, 'failure', 'auch im Release-Modus');
  });
  // Wettlauf: der zweite PR erscheint erst nach dem Sammeln.
  const lauf = async (antworten) => {
    const geschrieben = [];
    let n = 0;
    const u = await statusMitKontrolle(bewerte(lage()), lage(), {
      schreibe: async (x) => { geschrieben.push(x.state); },
      gleicheStaende: async () => antworten[Math.min(n++, antworten.length - 1)],
    });
    return { u, geschrieben, abfragen: n };
  };
  test('gleicher Stand, Wettlauf: zweiter PR erst nach dem gruenen Schreiben -> zuletzt rot', async () => {
    const { u, geschrieben } = await lauf([[], [482]]);
    assert.deepEqual(geschrieben, ['success', 'failure']);
    assert.equal(u.state, 'failure');
    assert.match(u.description, /auch Head von #482/);
  });
  test('gleicher Stand schon vor dem Schreiben: nur rot; ohne zweiten PR genau ein gruen', async () => {
    assert.deepEqual((await lauf([[483]])).geschrieben, ['failure']);
    const ok = await lauf([[]]);
    assert.deepEqual(ok.geschrieben, ['success']);
    assert.equal(ok.abfragen, 2, 'vor und nach dem Schreiben nachgesehen');
  });
});

describe('Review-Nachweis: Kette nur ueber fertige Reviews (Review #477)', () => {
  test('ROT: Bereich aus einer abgebrochenen Runde (Ziel ohne fertigen Review) ist kein Glied', () => {
    // CodeRabbit nennt den Bereich A..B schon zu Beginn; die Runde auf B
    // brach ab, das Ledger hat den Bereich trotzdem.
    const d = lage({ laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_ABBRUCH], [C]: [CR_FERTIG] } });
    const u = bewerte(d);
    assert.equal(u.state, 'failure', u.description);
    assert.match(u.description, /Abdeckung lueckenhaft/);
    assert.ok(u.bericht.some((z) => /verworfene Bereiche/.test(z)));
    // Mit fertigem Review auf B ist dieselbe Kette gueltig.
    assert.equal(bewerte(lage()).state, 'success');
  });
});

describe('Review-Nachweis: Release liest das Urteil je PR (Review #477)', () => {
  const st = (state, description, created_at) => ({ context: 'review-nachweis', state, description, created_at });
  test('Beschreibung traegt den PR und bleibt in 140 Zeichen', () => {
    const b = beschreibungMitPr('x'.repeat(200), 477);
    assert.equal(b.length, 140);
    assert.match(b, / \[#477\]$/);
  });
  test('ein spaeterer PR vom selben Stand ersetzt das Urteil des gemergten nicht', () => {
    const liste = [
      st('success', beschreibungMitPr('Geprueft (CodeRabbit) fuer abc, lueckenlos', 491), '2026-12-02T10:00:00Z'),
      st('failure', beschreibungMitPr('Kritisch: zweite Pruefung fehlt', 490), '2026-12-01T10:00:00Z'),
      st('pending', beschreibungMitPr('Warte auf CodeRabbit', 490), '2026-12-01T09:00:00Z'),
    ];
    assert.equal(nachweisFuerPr(liste, 490), 'failure', 'das eigene juengste Urteil zaehlt');
    assert.equal(nachweisFuerPr(liste, 491), 'success');
    assert.equal(nachweisFuerPr(liste, 49), null, '#49 ist nicht #490');
    assert.equal(nachweisFuerPr([st('success', 'Geprueft ohne Marke', '2026-12-01T10:00:00Z')], 490), null, 'ohne Marke kein Nachweis');
    assert.equal(nachweisFuerPr([{ ...liste[0], context: 'anderer' }], 491), null);
  });
});

describe('Review-Nachweis: Listen ganz oder gar nicht (Review #477)', () => {
  const quelle = (anzahl) => async (seite) => Array.from({ length: Math.max(0, Math.min(100, anzahl - (seite - 1) * 100)) }, (_, i) => (seite - 1) * 100 + i);
  test('liest alle Seiten bis zur ersten nicht vollen', async () => {
    assert.equal((await seitenweise(quelle(250), { max: 3 })).length, 250);
    assert.equal((await seitenweise(quelle(0), { max: 3 })).length, 0);
  });
  test('genau max volle Seiten: eine leere Probe danach, dann vollstaendig', async () => {
    assert.equal((await seitenweise(quelle(300), { max: 3 })).length, 300);
  });
  test('ROT: mehr als max Seiten wirft statt still abzuschneiden', async () => {
    await assert.rejects(seitenweise(quelle(301), { max: 3, was: 'offene PRs' }), /offene PRs: mehr als 300 Eintraege, Liste unvollstaendig/);
    await assert.rejects(seitenweise(quelle(501), { max: 5, was: 'Check-Laeufe' }), /mehr als 500/);
  });
  test('ROT: 3000 Dateien sind nicht vollstaendig pruefbar', () => {
    const viele = Array.from({ length: 3000 }, (_, i) => ({ filename: `docs/x${i}.md` }));
    const u = bewerte(lage({ dateien: viele }));
    assert.equal(u.state, 'failure');
    assert.match(u.description, /3000\+ Dateien/);
  });
});

describe('Review-Nachweis: Release staging -> main', () => {
  const rel = (commits, kommentare = []) => ({ pr: { number: 9, draft: false, base_ref: 'main', head_ref: 'staging', head_sha: C, labels: [] }, release: { commits, zuGross: false }, kommentare, freigabeKonten: ['cibakhun'] });
  const p = (n, nachweis = 'success') => ({ number: n, merged: true, base_ref: 'staging', nachweis });
  test('alle Commits aus PRs mit Nachweis -> gruen', () => {
    assert.equal(bewerte(rel([{ sha: A, prs: [p(1)] }, { sha: B, prs: [p(1)] }, { sha: C, prs: [p(2)] }])).state, 'success');
  });
  test('ROT: Commit ohne PR, PR ohne Nachweis', () => {
    assert.equal(bewerte(rel([{ sha: A, prs: [p(1)] }, { sha: B, prs: [] }])).state, 'failure');
    assert.equal(bewerte(rel([{ sha: A, prs: [p(1, 'failure')] }])).state, 'failure');
    assert.equal(bewerte(rel([{ sha: A, prs: [p(1, null)] }])).state, 'failure');
  });
  test('Release-Ausnahme mit allen Feldern fuer genau diesen Stand -> gruen, deutlich markiert', () => {
    const k = { author: 'cibakhun', body: [`<!-- release-ausnahme sha=${C} -->`, 'Freigabe: Krisz im Chat', 'Nicht nachgewiesen: 717 Alt-Commits vor dem Gate', 'Risiken: siehe Liste'].join('\n') };
    const u = bewerte(rel([{ sha: A, prs: [] }], [k]));
    assert.equal(u.state, 'success');
    assert.match(u.description, /^RELEASE-AUSNAHME/);
  });
});

describe('Review-Nachweis: Runde 3 (Review #477)', () => {
  const marke = (sha, author) => ({ author, body: `@coderabbitai review\n\n${anforderungsMarke(sha)}`, erstellt: '2026-11-28T09:00:00Z' });
  test('Anforderungsmarken zaehlen nur vom Anforderungskonto', () => {
    const d = lage({ laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [CR_AUS_SKIP] }, bereiche: [{ a: BASIS, b: A }, { a: A, b: B }], kommentare: [marke(C, 'irgendwer')] });
    // Eine fremde Marke fuer den Head unterdrueckt die echte Anforderung nicht ...
    assert.equal(anforderungAmHead(d.kommentare, C), null);
    assert.equal(anforderungNoetig(d), true);
    assert.equal(anforderungNoetig({ ...d, kommentare: [marke(C, 'Verse-Base')] }), false);
    // Alte Marken des Workflow-Bots haben nie einen Review ausgeloest
    // (CodeRabbit ignoriert Bots) und sperren den Stand nicht (Runde 4).
    assert.equal(anforderungNoetig({ ...d, kommentare: [marke(C, 'github-actions[bot]')] }), true);
    assert.deepEqual(angeforderteStaende([marke(A, 'github-actions[bot]')]), []);
    // ... und zaehlt nicht als angeforderter Stand.
    assert.deepEqual(angeforderteStaende([marke(A, 'irgendwer'), marke(B, 'Verse-Base')]), [B]);
  });

  // B hatte einen fertigen inkrementellen Review (A..B); danach soll ein
  // `full review` die Luecke Basis..A schliessen und bricht ab. Seine
  // Zusammenfassung nennt Basis..B schon zu Beginn.
  const SPAET_ABBRUCH = { ...CR_ABBRUCH, started_at: '2026-11-27T10:00:00Z' };
  const SPAET_FERTIG = { ...CR_FERTIG, started_at: '2026-11-27T10:00:00Z', completed_at: '2026-11-27T10:12:05Z' };
  const inkr = { a: A, b: B, quelle: 'review' };
  const voll = (stand) => ({ a: BASIS, b: B, quelle: 'zusammenfassung', stand: Date.parse(stand) });
  const luecke = (laeufeB, bereiche) => lage({ commits: [A, B], pr: { head_sha: B }, laeufeJeCommit: { [A]: [CR_AUS_SKIP], [B]: laeufeB }, bereiche });

  test('Bereich aus der Zusammenfassung gehoert zum juengsten Lauf: ein abgebrochener full review schliesst keine Luecke', () => {
    const u = bewerte(luecke([CR_FERTIG, SPAET_ABBRUCH], [inkr, voll('2026-11-27T10:00:05Z')]));
    assert.notEqual(u.state, 'success', 'Abbruch nach frueherem fertigem Lauf darf nicht gruen machen');
    // Ist der full review fertig, schliesst er die Luecke.
    assert.equal(bewerte(luecke([CR_FERTIG, SPAET_FERTIG], [inkr, voll('2026-11-27T10:12:00Z')])).state, 'success');
    // Text aelter als der juengste Lauf: er spricht nicht fuer diesen Lauf.
    assert.equal(codeRabbitAbdeckung({ bereiche: [voll('2026-11-27T09:59:00Z')], commits: [A, B], head: B, vorfahren: { [BASIS]: true }, laeufeJeCommit: { [B]: [CR_FERTIG, SPAET_FERTIG] } }).abgedeckt, false);
    assert.equal(codeRabbitAbdeckung({ bereiche: [{ ...voll('x'), stand: NaN }], commits: [A, B], head: B, vorfahren: { [BASIS]: true }, laeufeJeCommit: { [B]: [SPAET_FERTIG] } }).abgedeckt, false, 'unlesbare Zeit: im Zweifel nicht');
    // Ein abgegebener Review ist ein fester Beleg: ein spaeterer Abbruch nimmt ihn nicht weg.
    assert.equal(codeRabbitAbdeckung({ bereiche: [{ a: BASIS, b: B, quelle: 'review' }], commits: [A, B], head: B, vorfahren: { [BASIS]: true }, laeufeJeCommit: { [B]: [CR_FERTIG, SPAET_ABBRUCH] } }).abgedeckt, true);
  });

  // Opus-Review #477, Runde 4: CodeRabbit schreibt die Zusammenfassung vor dem neuen Lauf um.
  test('ROT: Zusammenfassung zu Beginn eines full review, der neue Lauf fehlt noch: der fruehere fertige Lauf belegt sie nicht', () => {
    const frueher = { ...CR_FERTIG, started_at: '2026-11-27T09:00:00Z', completed_at: '2026-11-27T09:08:00Z' };
    const abd = (laeufe, stand) => codeRabbitAbdeckung({ bereiche: [voll(stand)], commits: [A, B], head: B, vorfahren: { [BASIS]: true }, laeufeJeCommit: { [B]: laeufe } }).abgedeckt;
    assert.equal(abd([frueher], '2026-11-27T10:00:00Z'), false, 'Text 52 min nach dem Abschluss');
    assert.equal(abd([{ ...frueher, completed_at: undefined }], '2026-11-27T09:08:00Z'), false, 'ohne Abschlusszeit: im Zweifel nicht');
    // Gegenprobe: Text Sekunden vor oder nach dem Abschluss (gemessen: 7 s).
    assert.equal(abd([frueher], '2026-11-27T09:07:53Z'), true);
    assert.equal(abd([frueher], '2026-11-27T09:09:30Z'), true);
  });

  test('Ins Ledger geht nur, was belegt ist; das alte Ledger bleibt', () => {
    const k = (r) => `${r.a}..${r.b}`;
    const abbruch = luecke([CR_FERTIG, SPAET_ABBRUCH], [inkr, voll('2026-11-27T10:00:05Z'), { a: BASIS, b: A, quelle: 'ledger' }]);
    assert.deepEqual(ledgerBereiche(abbruch).map(k).sort(), [k({ a: BASIS, b: A }), k(inkr)].sort(), 'der abgebrochene Bereich wird nicht festgehalten');
    const fertig = luecke([CR_FERTIG, SPAET_FERTIG], [inkr, voll('2026-11-27T10:12:00Z')]);
    assert.ok(ledgerBereiche(fertig).some((r) => r.a === BASIS && r.b === B), 'der fertige full review wird festgehalten');
    const text = berichtText({ state: 'success', description: 'x', bericht: [] }, { bereiche: ledgerBereiche(fertig), lauf: '-', quelle: '-' });
    assert.deepEqual(ledgerLesen(text).map(k).sort(), ledgerBereiche(fertig).map(k).sort());
  });
});

// Der Laeufer selbst, gegen feste GitHub-Antworten (tests/e2e/helpers/fake-github.js).
const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
/* Ein Review mit Bereich traegt in echt den Block "Files selected for
   processing" (Anker der Positivliste, Opus-Review #477, Runde 26). */
const ANKER = '\n\n<details>\n<summary>Files selected for processing: 0</summary>\n</details>';
const FAKE = pathToFileURL(join(WURZEL, 'tests', 'e2e', 'helpers', 'fake-github.js')).href;
const KOPF = h('a'), NEU = h('c');
const ZIEL = h('e'); // Spitze des Zielzweigs (base.sha des PRs und Spitze von staging)
const prMit = (sha, labels = [], x = {}) => ({ number: 477, state: 'open', draft: false, base: { ref: 'staging', sha: ZIEL }, head: { sha, ref: 'claude/x' }, labels: labels.map((name) => ({ name })), changed_files: 1, ...x });
const lauf = (x) => ({ app: { slug: 'coderabbitai' }, name: 'CodeRabbit', output: { title: x.title || '', summary: x.summary || '' }, ...x });
const laeuft = lauf({ status: 'in_progress', conclusion: null, started_at: '2026-11-28T03:00:00Z' });
// Mit Inhalt: eine Textdatei ohne patch gilt als blind und damit kritisch (Runde 15).
const datei = (sha, filename = 'README.md') => ({ filename, status: 'modified', changes: 2, patch: '@@ -1 +1 @@\n-a\n+b', contents_url: `https://api.github.com/repos/o/r/contents/${filename}?ref=${sha}` });
const yamlAntwort = (text) => ({ content: Buffer.from(text).toString('base64'), encoding: 'base64' });
function laeufer(pulls, { routen = {}, env = {}, args = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'review-nachweis-'));
  const szenario = join(dir, 'szenario.json'), log = join(dir, 'anfragen.log'), umgebung = join(dir, 'github-env');
  writeFileSync(szenario, JSON.stringify({ routen: {
    'GET repos/o/r/pulls/477': pulls,
    'GET repos/o/r/branches/staging': [{ commit: { sha: ZIEL } }],
    'GET repos/o/r/pulls/477/commits': [[{ sha: KOPF }]],
    [`GET repos/o/r/commits/${KOPF}/check-runs`]: [{ check_runs: [laeuft] }],
    // Dateien fest am Stand: Vergleich Basis...Head (die PR-Liste erst ab 300 Dateien).
    [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: [datei(KOPF)] }],
    // cubic liest cubic.yaml von main (Runde 14): dieselbe Datei wie im Zweig.
    'GET repos/o/r/contents/cubic.yaml': [yamlAntwort(readFileSync(join(WURZEL, 'cubic.yaml'), 'utf8'))],
    // Pushes auf main (Runde 16): cubic.yaml dort seit Januar unveraendert.
    'GET repos/o/r/activity': [[{ before: h('9'), after: h('8'), timestamp: '2026-01-01T00:00:00Z' }]],
    ...routen,
  } }));
  const r = spawnSync(process.execPath, ['--import', FAKE, join(WURZEL, 'scripts', 'review-nachweis.mjs'), ...args], {
    encoding: 'utf8', timeout: 30_000,
    env: { ...process.env, FAKE_GITHUB: szenario, FAKE_GITHUB_LOG: log, GITHUB_ENV: umgebung, REPO: 'o/r', PR_NUMMER: '477', GH_TOKEN: 'test', ANFORDERUNG_TOKEN: '', EREIGNIS: '', AKTION: '', LABEL: '', LAUF_URL: '', WARTEN_MIN: '0.02', TAKT_S: '0.2', ...env },
  });
  const anfragen = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((z) => JSON.parse(z)) : [];
  const github_env = existsSync(umgebung) ? readFileSync(umgebung, 'utf8') : '';
  rmSync(dir, { recursive: true, force: true });
  return { ...r, dir, anfragen, github_env, schreibend: anfragen.filter((x) => !x.schluessel.startsWith('GET ')) };
}
const zustaende = (r) => r.anfragen.filter((x) => x.schluessel === `POST repos/o/r/statuses/${KOPF}`).map((x) => x.body.state);

describe('Review-Nachweis: Nachtraege zu Runde 3 (Review #477)', () => {
  const SPAET_ABBRUCH = { ...CR_ABBRUCH, started_at: '2026-11-27T10:00:00Z' };
  const inkr = { a: A, b: B, quelle: 'review' };
  const abgebrochenVoll = { a: BASIS, b: B, quelle: 'zusammenfassung', stand: Date.parse('2026-11-27T10:00:05Z') };
  const luecke = (bereiche, laeufeA = [CR_AUS_SKIP]) => lage({ commits: [A, B], pr: { head_sha: B }, laeufeJeCommit: { [A]: laeufeA, [B]: [CR_FERTIG, SPAET_ABBRUCH] }, bereiche });
  const ausBericht = (text) => ledgerLesen(text).map((x) => ({ ...x, quelle: 'ledger' }));

  test('Ledger der ersten Fassung wird nicht gelesen: der Bereich eines abgebrochenen full review schliesst keine Luecke', () => {
    // So schrieb die erste Fassung: jeden gesehenen Bereich, auch Basis..B
    // aus der Zusammenfassung eines spaeter abgebrochenen full review.
    const alt = `<!-- review-nachweis:bericht -->\n<!-- review-nachweis:bereiche ${JSON.stringify([{ a: BASIS, b: B }])} -->`;
    assert.equal(altesLedger(alt), true);
    assert.deepEqual(ledgerLesen(alt), []);
    assert.notEqual(bewerte(luecke([inkr, abgebrochenVoll, ...ausBericht(alt)])).state, 'success');
    // Fassung 2 schreibt nur Belegtes und wird gelesen: Basis..A war ein
    // fertiger Lauf an A, dessen Zusammenfassung inzwischen ueberschrieben ist.
    const neu = berichtText({ state: 'failure', description: 'x', bericht: [] }, { bereiche: [{ a: BASIS, b: A }], lauf: '-', quelle: '-' });
    assert.equal(altesLedger(neu), false);
    assert.deepEqual(ledgerLesen(neu), [{ a: BASIS, b: A }]);
    assert.equal(bewerte(luecke([inkr, ...ausBericht(neu)], [CR_FERTIG])).state, 'success', 'ein belegter Bereich aus dem Ledger schliesst die Luecke');
  });


  test('Laeufer: wechselt der Head waehrend der Erhebung, schreibt er nichts mehr, auch kein "Warte"', () => {
    const r = laeufer([prMit(KOPF), prMit(NEU)]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Neuer Stand oder PR geschlossen waehrend der Erhebung/);
    // Jede schreibende Anfrage, nicht nur POST: kein Status, kein Label (DELETE), kein Bericht (PATCH).
    assert.deepEqual(r.schreibend, [], 'auf dem alten Stand wird nichts geschrieben');
  });

  test('Gegenprobe Laeufer: bleibt der Head, schreibt er "Warte" und am Ende sein Urteil', () => {
    const r = laeufer([prMit(KOPF)]);
    assert.equal(r.status, 0, r.stderr);
    const zust = zustaende(r);
    assert.equal(zust[0], 'pending', 'erst Warte');
    assert.equal(zust.at(-1), 'failure', 'nach Ablauf der Wartezeit nicht geprueft');
    assert.ok(r.anfragen.some((x) => x.schluessel === 'POST repos/o/r/issues/477/comments'), 'Bericht geschrieben');
  });
});

describe('Review-Nachweis: Runde 4 (Review #477)', () => {
  const bericht = (r) => r.anfragen.filter((x) => x.schluessel === 'POST repos/o/r/issues/477/comments' && x.body.body.includes('review-nachweis:bericht')).at(-1)?.body.body || '';

  test('fremdeDateien: jede nicht geloeschte Datei muss vom Head stammen', () => {
    assert.deepEqual(fremdeDateien([datei(KOPF), datei(KOPF, 'b.js')], KOPF), []);
    assert.deepEqual(fremdeDateien([datei(KOPF), datei(NEU, 'b.js')], KOPF).map((f) => f.filename), ['b.js']);
    // Eine geloeschte Datei nennt die Seite des Zielzweigs (gemessen an #480).
    assert.deepEqual(fremdeDateien([{ ...datei(h('9'), 'weg.js'), status: 'removed' }], KOPF), []);
    assert.equal(fremdeDateien([{ filename: 'ohne.js', status: 'modified' }], KOPF).length, 1, 'ohne Angabe im Zweifel fremd');
  });

  // CodeRabbits Nachfrage zu Runde 4: A aendert eine kritische Datei, B nimmt
  // das zurueck und loescht nur eine normale Datei. Die PR-Liste, waehrend B
  // Head war gelesen, enthaelt dann nur die geloeschte Datei und verraet B
  // auch ueber contents_url nicht.
  const KRITISCH = { ...datei(KOPF, '.github/workflows/deploy.yml'), sha: h('7') };
  const NUR_GELOESCHT = { filename: 'docs/alt.md', status: 'removed', sha: h('8'), contents_url: `https://api.github.com/repos/o/r/contents/docs/alt.md?ref=${ZIEL}` };

  test('ROT: Dateien kommen fest vom Stand; eine PR-Liste von B mit nur geloeschten Dateien macht A nicht normal', () => {
    const r = laeufer([prMit(KOPF)], { routen: {
      [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: [KRITISCH] }],
      'GET repos/o/r/pulls/477/files': [[NUR_GELOESCHT]],
    } });
    assert.equal(r.status, 0, r.stderr);
    assert.match(bericht(r), /\*\*kritisch\*\*/, 'der kritische Stand A bleibt kritisch');
    assert.match(bericht(r), /\.github\/workflows\/deploy\.yml/);
    assert.ok(!r.anfragen.some((x) => x.schluessel === 'GET repos/o/r/pulls/477/files'), 'unter 300 Dateien keine PR-Liste');
  });

  // Opus-Review #477, Runde 5: der Laeufer liest Zweig der Suite, andere PRs und die Konfiguration am Zwischenstand.
  test('ROT: Laeufer: Konfiguration am Zwischenstand abweichend -> kritisch; Suite-Zweig und andere PRs werden gelesen', () => {
    const ZW = h('6');
    const r = laeufer([prMit(KOPF)], { routen: {
      'GET repos/o/r/pulls/477/commits': [[{ sha: ZW, parents: [{ sha: ZIEL }] }, { sha: KOPF, parents: [{ sha: ZW }] }]],
      'GET repos/o/r/pulls/477/reviews': [[{ user: { login: 'coderabbitai[bot]' }, body: `Reviewing files that changed from the base of the PR and between ${ZIEL} and ${ZW}.${ANKER}` }]],
      [`GET repos/o/r/commits/${ZW}/check-runs`]: [{ check_runs: [{ app: { slug: 'cubic-dev-ai' }, name: 'cubic', status: 'completed', conclusion: 'success', output: { title: 'AI review completed', summary: CU_VOLL.summary }, started_at: '2026-11-28T11:00:00Z', check_suite: { id: 5 } }] }],
      [`GET repos/o/r/commits/${ZW}/check-suites`]: [{ check_suites: [{ id: 5, head_branch: 'feature-y' }] }],
      'GET repos/o/r/contents/.coderabbit.yaml': [{ sha: h('1') }, { sha: h('2') }],
    } });
    assert.equal(r.status, 0, r.stderr);
    assert.match(bericht(r), /CodeRabbit-Konfiguration an geprueftem Zwischenstand 6666666 geaendert/);
    assert.ok(r.anfragen.some((x) => x.schluessel === 'GET repos/o/r/pulls'), 'andere PRs vom Zweig gelesen');
    assert.ok(r.anfragen.some((x) => x.schluessel === `GET repos/o/r/commits/${ZW}/check-suites`), 'Suite-Zweig gelesen');
  });

  // Runde 6: auch eine Runde ohne Review (Bereich nur in der Zusammenfassung) zaehlt fuer die Konfiguration.
  test('ROT: Laeufer: Konfiguration an Zwischenstand aus der Zusammenfassung abweichend -> kritisch', () => {
    const ZW = h('6');
    const zf = { id: 3, user: { login: 'coderabbitai[bot]' }, body: `${CR_KOPF}\n\n${CR_ZUSAMMENFASSUNG}\nReviewing files that changed from the base of the PR and between ${ZIEL} and ${ZW}.${ANKER}`, created_at: '2026-11-28T10:00:00Z', updated_at: '2026-11-28T10:00:00Z' };
    const r = laeufer([prMit(KOPF)], { routen: {
      'GET repos/o/r/pulls/477/commits': [[{ sha: ZW, parents: [{ sha: ZIEL }] }, { sha: KOPF, parents: [{ sha: ZW }] }]],
      'GET repos/o/r/issues/477/comments': [[zf]],
      'GET repos/o/r/contents/.coderabbit.yaml': [{ sha: h('1') }, { sha: h('2') }],
    } });
    assert.equal(r.status, 0, r.stderr);
    assert.match(bericht(r), /CodeRabbit-Konfiguration an geprueftem Zwischenstand 6666666 geaendert/);
  });
  // Runde 6: ein Fork-PR mit demselben Commit blockiert nicht.
  test('ROT/Gegenprobe: gleicher Stand: Fork-PR zaehlt nicht, PR aus dem Repo schon', () => {
    const mit = (repo) => laeufer([prMit(KOPF)], { routen: { 'GET repos/o/r/pulls': [[{ number: 999, head: { sha: KOPF, ref: 'x', repo: { full_name: repo } }, created_at: '2026-11-01T00:00:00Z', closed_at: null }]] } });
    assert.doesNotMatch(bericht(mit('fremd/r')), /#999/, 'Fork-PR blockiert');
    assert.match(bericht(mit('o/r')), /#999/, 'Gegenprobe');
  });

  // Opus-Review #477, Runde 4: leerer oder gekuerzter Vergleich unter 300.
  test('ROT: Vergleich mit weniger Dateien als der PR: kein Urteil', () => {
    const r = laeufer([prMit(KOPF, [], { changed_files: 3 })], { routen: { [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{}] } });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /passen nach 3 Versuchen nicht zum Stand/);
    assert.deepEqual(r.schreibend.filter((x) => x.schluessel.includes('/statuses/')).map((x) => x.body.state).filter((x) => x === 'success'), []);
  });

  // Ab 300 Dateien liefert der Vergleich nicht alle; dann gilt die PR-Liste,
  // gebunden an die ersten 300 des Vergleichs und die Dateizahl des PRs.
  const viele = (n, sha = KOPF) => Array.from({ length: n }, (_, i) => ({ ...datei(sha, `data/d${String(i).padStart(4, '0')}.json`), sha: h('9') }));
  // Jede Seite der PR-Liste als eigene Route: bei jedem Erheben dieselbe Liste.
  const seiten = (liste) => Object.fromEntries(Array.from({ length: Math.floor(liste.length / 100) + 1 }, (_, i) => [`GET repos/o/r/pulls/477/files?page=${i + 1}`, [liste.slice(i * 100, i * 100 + 100)]]));
  const gross = (prListe, pulls = [prMit(KOPF, [], { changed_files: 320 })]) => laeufer(pulls, { routen: {
    [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: viele(300) }],
    ...seiten(prListe),
  } });

  test('abweichendeDateien: PR-Liste muss zum Vergleich und zum Head passen', () => {
    const fest = viele(3);
    assert.equal(abweichendeDateien(viele(5), fest, KOPF), 0);
    assert.equal(abweichendeDateien([...viele(5).slice(1)], fest, KOPF), 1, 'Datei des Vergleichs fehlt');
    assert.equal(abweichendeDateien([{ ...viele(1)[0], sha: h('6') }, ...viele(5).slice(1)], fest, KOPF), 1, 'anderer Blob');
    assert.equal(abweichendeDateien([{ ...viele(1)[0], status: 'removed' }, ...viele(5).slice(1)], fest, KOPF), 1, 'anderer Status');
    assert.equal(abweichendeDateien([...viele(5), datei(NEU, 'x.js')], fest, KOPF), 1, 'fremder Stand per contents_url');
  });

  test('ROT: ab 300 Dateien scheitert eine fremde PR-Liste nach drei Versuchen, ohne ein Urteil zu schreiben', () => {
    const r = gross([...viele(300), ...viele(20, NEU).map((f, i) => ({ ...f, filename: `neu/${i}.json` }))]);
    assert.notEqual(r.status, 0, 'der Lauf scheitert');
    assert.match(r.stdout, /erhebe neu \(Versuch 3\)/);
    assert.match(r.stderr, /passen nach 3 Versuchen nicht zum Stand aaaaaaa \(20 Dateiabweichungen, 0 Commits aus einem anderen Stand\)/);
    assert.deepEqual(r.schreibend, [], 'kein Urteil aus gemischten Daten (den Fehlschlag meldet der Workflow)');
    // Nur geloeschte Dateien von B: faellt ueber den Vergleich und die Dateizahl auf.
    const g = gross([NUR_GELOESCHT]);
    assert.notEqual(g.status, 0);
    assert.deepEqual(g.schreibend, []);
    // Hinter den ersten 300 Dateien fehlen zehn Aenderungen: nur die Dateizahl des PRs verraet es.
    const k = gross([...viele(300), ...viele(10).map((f, i) => ({ ...f, filename: `mehr/${i}.json` }))]);
    assert.notEqual(k.status, 0);
    assert.match(k.stderr, /\(1 Dateiabweichungen, 0 Commits/);
    assert.deepEqual(k.schreibend, []);
  });

  test('Gegenprobe: ab 300 Dateien laeuft eine passende PR-Liste normal durch', () => {
    const r = gross([...viele(300), ...viele(20).map((f, i) => ({ ...f, filename: `mehr/${i}.json` }))]);
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stdout, /erhebe neu/);
    assert.equal(zustaende(r)[0], 'pending');
    assert.match(r.stdout, /320 Dateien/);
    // Geloeschte Dateien bindet auch der Abgleich nicht: ab 300 Dateien im Zweifel kritisch.
    assert.match(bericht(r), /\*\*kritisch\*\*/);
    assert.match(bericht(r), /300 oder mehr Dateien: Dateiliste nicht fest an den Stand gebunden/);
  });

  test('ROT: ab 300 Dateien ist ein PR kritisch, auch wenn die Liste nur Daten nennt', () => {
    // CodeRabbits Nachfrage: Die PR-Liste von B besteht jeden Abgleich, wenn
    // sie sich hinter Datei 300 nur durch geloeschte Dateien unterscheidet;
    // die kritische Aenderung von A fehlt dann. Deshalb zaehlt die Groesse.
    assert.deepEqual(kritischeGruende(viele(299)), [], 'unter 300 normale Daten: normal');
    assert.deepEqual(kritischeGruende(viele(300)), ['300 oder mehr Dateien: Dateiliste nicht fest an den Stand gebunden']);
    const vonB = [...viele(300), ...viele(19).map((f, i) => ({ ...f, filename: `mehr/${i}.json` })), { ...NUR_GELOESCHT }];
    assert.ok(kritischeGruende(vonB).length > 0);
  });

  test('ROT: Commits von einem anderen Stand scheitern nach drei Versuchen, ohne zu schreiben', () => {
    // Der Head fehlt in der Commit-Liste ...
    const c = laeufer([prMit(KOPF)], { routen: { 'GET repos/o/r/pulls/477/commits': [[{ sha: NEU }]] } });
    assert.notEqual(c.status, 0);
    assert.match(c.stderr, /Head fehlt in der Commit-Liste/);
    assert.deepEqual(c.schreibend, []);
    // ... oder die Liste gehoert zu einem Nachfolger (B = A + X): X liegt nicht im Verlauf von A.
    const x = laeufer([prMit(KOPF)], { routen: { 'GET repos/o/r/pulls/477/commits': [[{ sha: KOPF, parents: [] }, { sha: NEU, parents: [{ sha: KOPF }] }]] } });
    assert.notEqual(x.status, 0);
    assert.match(x.stderr, /0 Dateiabweichungen, 1 Commits aus einem anderen Stand/);
    assert.deepEqual(x.schreibend, []);
  });

  test('verlaufZumHead: nur der Verlauf des Heads, Eltern vor Kindern', () => {
    const P = h('4'), Q = h('5'), M = h('6');
    const c = (sha, ...parents) => ({ sha, parents });
    assert.deepEqual(verlaufZumHead([c(A, BASIS), c(B, A), c(C, B)], C), [A, B, C]);
    assert.deepEqual(verlaufZumHead([c(C, B), c(A, BASIS), c(B, A)], C), [A, B, C], 'Reihenfolge der Liste zaehlt nicht');
    assert.deepEqual(verlaufZumHead([c(A, BASIS), c(B, A), c(C, B)], B), [A, B], 'Nachfolger faellt heraus');
    // Zusammenfuehrung im Zweig: beide Seiten vor M, gemeinsamer Vorfahr zuerst.
    const v = verlaufZumHead([c(P, BASIS), c(A, P), c(Q, P), c(M, A, Q)], M);
    assert.deepEqual(v.sort(), [P, A, Q, M].sort());
    const reihe = verlaufZumHead([c(M, A, Q), c(Q, P), c(A, P), c(P, BASIS)], M);
    assert.ok(reihe.indexOf(P) < reihe.indexOf(A) && reihe.indexOf(P) < reihe.indexOf(Q) && reihe.at(-1) === M, reihe.join());
    // Fehlt der Head, bleibt die Liste (das faengt der Laeufer).
    assert.deepEqual(verlaufZumHead([c(A, BASIS)], C), [A]);
  });

  test('ROT: cubic liest in Verlaufsreihenfolge; eine verdrehte Liste macht einen Abbruch nicht gruen', () => {
    // Wahrer Verlauf A (voll) -> B (Limit) -> C (inkrementell): nach dem Limit ist nichts belegt.
    const laeufeJeCommit = { [A]: [CU_VOLL], [B]: [CU_LIMIT], [C]: [CU_INKR] };
    const liste = [{ sha: B, parents: [A] }, { sha: A, parents: [BASIS] }, { sha: C, parents: [B] }];
    assert.equal(cubicAbdeckung({ commits: liste.map((x) => x.sha), head: C, laeufeJeCommit }).abgedeckt, true, 'so saehe es mit der Listenreihenfolge aus');
    assert.equal(cubicAbdeckung({ commits: verlaufZumHead(liste, C), head: C, laeufeJeCommit }).abgedeckt, false);
    // Gegenprobe: ohne das Limit haelt die Abdeckung.
    assert.equal(cubicAbdeckung({ commits: verlaufZumHead(liste, C), head: C, laeufeJeCommit: { ...laeufeJeCommit, [B]: [CU_INKR] } }).abgedeckt, true);
  });

  test('Gegenprobe: passt die Liste beim zweiten Erheben, laeuft er normal weiter', () => {
    const r = laeufer([prMit(KOPF)], { routen: { 'GET repos/o/r/pulls/477/commits': [[{ sha: NEU }], [{ sha: KOPF }]] } });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /erhebe neu \(Versuch 2\)/);
    assert.equal(zustaende(r)[0], 'pending');
    // Ab 300 Dateien: die Dateizahl kommt beim neuen Erheben aus dem frischen PR-Abruf.
    const z = gross([...viele(300), ...viele(20).map((f, i) => ({ ...f, filename: `mehr/${i}.json` }))], [prMit(KOPF, [], { changed_files: 300 }), prMit(KOPF, [], { changed_files: 320 })]);
    assert.equal(z.status, 0, z.stderr);
    assert.match(z.stdout, /1 Dateiabweichungen, 0 Commits aus einem anderen Stand\), erhebe neu \(Versuch 2\)/);
    // Und ist der Head inzwischen ein anderer, uebernimmt dessen Lauf.
    const w = laeufer([prMit(KOPF), prMit(NEU)], { routen: { 'GET repos/o/r/pulls/477/commits': [[{ sha: NEU }]] } });
    assert.equal(w.status, 0, w.stderr);
    assert.match(w.stdout, /Neuer Stand oder PR geschlossen waehrend der Erhebung/);
    assert.deepEqual(w.schreibend, []);
  });

  const mitAnforderung = { env: { ANFORDERUNG_TOKEN: 'konto' }, routen: { 'GET user': [{ login: 'Verse-Base' }] } };
  const anforderungen = (r) => r.anfragen.filter((x) => x.schluessel === 'POST repos/o/r/issues/477/comments' && x.body.body.includes(`review-nachweis:anforderung sha=${KOPF}`));

  test('ROT: wechselt der Head waehrend der Token-Pruefung, geht keine Anforderung hinaus', () => {
    // Abruf 1: Start, 2: vor der Token-Pruefung, 3: danach.
    const r = laeufer([prMit(KOPF, ['review-ready']), prMit(KOPF, ['review-ready']), prMit(NEU, ['review-ready'])], mitAnforderung);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.anfragen.some((x) => x.schluessel === 'GET user'), 'Token wurde geprueft');
    assert.deepEqual(anforderungen(r), [], 'kein Befehl an einen neuen Stand');
    assert.deepEqual(r.schreibend, []);
  });

  test('Gegenprobe: bleibt der Head, geht genau eine Anforderung hinaus', () => {
    const r = laeufer([prMit(KOPF, ['review-ready'])], mitAnforderung);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(anforderungen(r).length, 1);
  });

  // Opus-Review #477, Runde 2: beim Push entscheidet die Zeit, nicht das Ereignis.
  test('ROT/Gegenprobe: Push, dann Label Sekunden spaeter: das Label bleibt; vor dem Push gesetzt: es geht ab', () => {
    const ab = (r) => r.schreibend.some((x) => x.schluessel === 'DELETE repos/o/r/issues/477/labels/review-ready');
    const mit = (gesetzt, suiten) => laeufer([prMit(KOPF, ['review-ready'])], { env: { AKTION: 'synchronize', EREIGNIS: 'pull_request' }, routen: {
      'GET repos/o/r/issues/477/events': [[{ event: 'labeled', label: { name: 'review-ready' }, created_at: gesetzt }]],
      [`GET repos/o/r/commits/${KOPF}/check-suites`]: [{ check_suites: suiten }],
    } });
    const push = [{ created_at: '2026-11-28T12:00:00Z' }];
    const nachher = mit('2026-11-28T12:00:05Z', push);
    assert.equal(nachher.status, 0, nachher.stderr);
    assert.equal(ab(nachher), false, 'Label zum neuen Stand entfernt');
    const vorher = mit('2026-11-28T11:59:00Z', push);
    assert.equal(ab(vorher), true, 'altes Label nicht entfernt');
    // Nicht zu entscheiden (keine Ankerzeit): beim Push im Zweifel ab.
    const unklar = mit('2026-11-28T12:00:05Z', []);
    assert.equal(ab(unklar), true, 'im Zweifel ab');
  });

  // Opus-Review #477, Runde 3: Force-Push zurueck auf einen frueheren Commit.
  test('ROT: A -> B -> A per Force-Push: das Label fuer B gilt nicht fuer A', () => {
    const L = (t) => ({ event: 'labeled', label: { name: 'review-ready' }, created_at: t });
    const F = (t) => ({ event: 'head_ref_force_pushed', created_at: t });
    const suiteA = [{ created_at: '2026-11-28T10:00:00Z' }];
    // A gepusht 10:00, B 11:00, Label fuer B 11:05, zurueck auf A 12:00.
    assert.equal(labelAelter([L('2026-11-28T11:05:00Z'), F('2026-11-28T12:00:00Z')], 'review-ready', suiteA), true);
    // Gegenprobe: Label nach der Rueckkehr gehoert zu A.
    assert.equal(labelAelter([F('2026-11-28T12:00:00Z'), L('2026-11-28T12:00:05Z')], 'review-ready', suiteA), false);
    // Ein Force-Push vor dem Push des Heads aendert nichts.
    assert.equal(labelAelter([F('2026-11-28T09:00:00Z'), L('2026-11-28T10:00:05Z')], 'review-ready', suiteA), false);
    assert.equal(labelAelter([], 'review-ready', suiteA), null);
    assert.equal(labelAelter([L('2026-11-28T10:00:05Z')], 'review-ready', [], undefined), null);
    assert.equal(labelAelter([L('2026-11-28T10:00:05Z')], 'review-ready', [], '2026-11-28T10:00:00Z'), false, 'Commit-Datum');
    // Runde 4: Commit vorher auf anderem Zweig gepusht (Suite 09:00), Label fuer den alten Head 10:00, Push hierher 11:00.
    assert.equal(labelAelter([L('2026-11-28T10:00:00Z')], 'review-ready', [{ created_at: '2026-11-28T09:00:00Z' }], null, '2026-11-28T11:00:00Z'), true);
    assert.equal(labelAelter([L('2026-11-28T11:00:05Z')], 'review-ready', [{ created_at: '2026-11-28T09:00:00Z' }], null, '2026-11-28T11:00:00Z'), false, 'Gegenprobe');
  });

  // Runde 5: Auch die Freigabe selbst kann waehrend der Token-Pruefung entfallen.
  test('ROT: Label ab oder zurueck zum Draft waehrend der Token-Pruefung: keine Anforderung', () => {
    const ohne = laeufer([prMit(KOPF, ['review-ready']), prMit(KOPF, ['review-ready']), prMit(KOPF, [])], mitAnforderung);
    assert.equal(ohne.status, 0, ohne.stderr);
    assert.match(ohne.stdout, /Freigabe waehrend der Token-Pruefung entfallen \(Label review-ready fehlt\)/);
    assert.deepEqual(anforderungen(ohne), []);
    assert.deepEqual(ohne.schreibend, []);
    const draft = laeufer([prMit(KOPF, ['review-ready']), prMit(KOPF, ['review-ready']), prMit(KOPF, ['review-ready'], { draft: true })], mitAnforderung);
    assert.equal(draft.status, 0, draft.stderr);
    assert.match(draft.stdout, /Freigabe waehrend der Token-Pruefung entfallen \(Draft\)/);
    assert.deepEqual(draft.schreibend, []);
  });

  // Runde 5: Die Dateiliste ist der Vergleich ab der Zusammenfuehrungsbasis.
  // Runde 6: Basis ist die Spitze des Zielzweigs (base.sha zieht GitHub
  // nicht nach); `spitzen` gibt sie der Reihe nach je Abruf zurueck.
  const NEUBASIS = h('d'), ZB = h('9');
  const mitBasis = (zbNeu, ...spitzen) => ({ routen: {
    'GET repos/o/r/branches/staging': (spitzen.length ? spitzen : [ZIEL]).map((sha) => ({ commit: { sha } })),
    [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: [datei(KOPF)], merge_base_commit: { sha: ZB } }],
    [`GET repos/o/r/compare/${NEUBASIS}...${KOPF}`]: [{ files: [datei(KOPF)], merge_base_commit: { sha: zbNeu } }],
  } });
  const nach = (r, schluessel) => r.anfragen.findIndex((x) => x.schluessel === schluessel);

  test('ROT: wechselt der Zielzweig waehrend der Erhebung, schreibt der Lauf nichts', () => {
    const r = laeufer([prMit(KOPF), prMit(KOPF, [], { base: { ref: 'main', sha: ZIEL } })], mitBasis());
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Zielzweig waehrend der Erhebung geaendert \(staging -> main\)/);
    assert.deepEqual(r.schreibend, []);
  });

  test('ROT: verschiebt sich die Zusammenfuehrungsbasis, scheitert der Lauf ohne Urteil, auch bei gleichem base.sha', () => {
    // base.sha bleibt ZIEL (GitHub zieht es nicht nach), die Spitze rueckt auf NEUBASIS.
    const r = laeufer([prMit(KOPF)], mitBasis(h('5'), ZIEL, NEUBASIS));
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Zusammenfuehrungsbasis hat sich waehrend der Erhebung verschoben \(9999999 -> 5555555\)/);
    assert.deepEqual(r.schreibend, []);
  });

  test('ROT: veraltetes base.sha: verglichen wird gegen die Spitze des Zielzweigs', () => {
    const r = laeufer([prMit(KOPF)], mitBasis(ZB, NEUBASIS));
    assert.equal(r.status, 0, r.stderr);
    assert.ok(nach(r, `GET repos/o/r/compare/${NEUBASIS}...${KOPF}`) >= 0, 'Vergleich ab der Spitze');
    assert.equal(nach(r, `GET repos/o/r/compare/${ZIEL}...${KOPF}`), -1, 'nicht ab base.sha');
  });

  test('Nachmessen an gemergten PRs (trocken): Basis ist base.sha, die Spitze enthielte den PR schon', () => {
    const r = laeufer([prMit(KOPF, [], { state: 'closed' })], { ...mitBasis(ZB, NEUBASIS), args: ['--pr', '477', '--trocken', '--auch-geschlossen'] });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(nach(r, `GET repos/o/r/compare/${ZIEL}...${KOPF}`) >= 0);
    assert.equal(nach(r, 'GET repos/o/r/branches/staging'), -1);
    assert.deepEqual(r.schreibend, []);
  });

  test('Gegenprobe: ruecken nur neue Commits auf den Zielzweig, laeuft er normal weiter', () => {
    const r = laeufer([prMit(KOPF)], mitBasis(ZB, ZIEL, NEUBASIS));
    assert.equal(r.status, 0, r.stderr);
    assert.equal(zustaende(r)[0], 'pending');
    assert.equal(zustaende(r).at(-1), 'failure', 'ohne Review rot wie sonst');
  });

  test('ROT: die Freigabe vor dem Befehl kommt aus dem Abruf nach dem Basisvergleich', () => {
    // Spitze: Erhebung, vor der Token-Pruefung, danach (weitergerueckt, gleiche Zusammenfuehrungsbasis).
    const r = laeufer([prMit(KOPF, ['review-ready'])], { ...mitAnforderung, routen: { ...mitAnforderung.routen, ...mitBasis(ZB, ZIEL, ZIEL, NEUBASIS).routen } });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(anforderungen(r).length, 1);
    const befehl = r.anfragen.findIndex((x) => x.schluessel === 'POST repos/o/r/issues/477/comments');
    const letzterPr = r.anfragen.slice(0, befehl).map((x) => x.schluessel).lastIndexOf('GET repos/o/r/pulls/477');
    const vergleich = nach(r, `GET repos/o/r/compare/${NEUBASIS}...${KOPF}`);
    // Erst muss es den Vergleich geben, sonst erfuellte -1 die Reihenfolge (CodeRabbit-Review #477, Runde 7).
    assert.ok(vergleich >= 0, 'Basisvergleich vor dem Befehl fehlt');
    assert.ok(vergleich < befehl, 'Basisvergleich vor dem Befehl');
    assert.ok(letzterPr > vergleich, 'PR nach dem Vergleich gelesen');
  });

  test('ROT: verschiebt sich die Basis waehrend der Token-Pruefung, scheitert der Lauf sichtbar statt "Token pruefen" (CodeRabbit-Review #477, Runde 7)', () => {
    // Spitze: Erhebung, vor der Token-Pruefung, danach verschoben, dann wieder wie zuvor
    // (voruebergehende Stoerung): ohne Trennung liefe der Lauf gruen weiter, ohne Befehl.
    const r = laeufer([prMit(KOPF, ['review-ready'])], { ...mitAnforderung, routen: { ...mitAnforderung.routen, ...mitBasis(h('5'), ZIEL, ZIEL, NEUBASIS, ZIEL).routen } });
    assert.notEqual(r.status, 0, 'Lauf muss scheitern');
    assert.match(r.stderr, /Zusammenfuehrungsbasis hat sich waehrend der Erhebung verschoben/);
    assert.doesNotMatch(r.stdout, /Keine Anforderung/);
    assert.deepEqual(anforderungen(r), []);
    assert.deepEqual(r.schreibend, []);
  });

  // Nachfrage zu Runde 5: auch das Label `ohne-cubic` und der Bericht kommen
  // aus den erhobenen Daten. Ohne Wartezeit liest der Lauf die Spitze
  // viermal: Erhebung, vor dem Label, vor dem Status, vor dem Bericht.
  const sofort = (zbNeu, ...spitzen) => ({ ...mitBasis(zbNeu, ...spitzen), env: { WARTEN_MIN: '0' } });
  const cubicLabel = (r) => r.schreibend.filter((x) => x.schluessel.includes('/labels'));
  const berichte = (r) => r.schreibend.filter((x) => x.schluessel === 'POST repos/o/r/issues/477/comments');

  test('ROT: verschiebt sich die Basis vor dem Label ohne-cubic, aendert der Lauf es nicht', () => {
    const r = laeufer([prMit(KOPF)], sofort(h('5'), ZIEL, NEUBASIS));
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Zusammenfuehrungsbasis hat sich waehrend der Erhebung verschoben/);
    assert.deepEqual(r.schreibend, [], 'kein Label, kein Status, kein Bericht');
    const z = laeufer([prMit(KOPF), prMit(KOPF, [], { base: { ref: 'main', sha: ZIEL } })], sofort());
    assert.equal(z.status, 0, z.stderr);
    assert.match(z.stdout, /Zielzweig waehrend der Erhebung geaendert/);
    assert.deepEqual(z.schreibend, []);
  });

  test('ROT: verschiebt sich die Basis nach dem Status, schreibt der Lauf keinen Bericht', () => {
    const r = laeufer([prMit(KOPF)], sofort(h('5'), ZIEL, ZIEL, ZIEL, NEUBASIS));
    assert.notEqual(r.status, 0);
    assert.equal(zustaende(r).length, 1, 'der Status davor stand noch auf festen Daten');
    assert.deepEqual(berichte(r), [], 'kein Bericht aus der alten Liste');
  });

  // Runde 8: Ruhezeit der Zusammenfassung heisst warten, nicht rot.
  test('ROT: Lauf fertig, Zusammenfassung noch in der Ruhezeit: Urteil wartet', () => {
    const jetzt = Date.now();
    const iso = (ms) => new Date(jetzt - ms).toISOString();
    const fertig = { ...CR_FERTIG, started_at: iso(300_000), completed_at: iso(20_000) };
    const mit = (vor) => bewerte(lage({ commits: [A, B], pr: { head_sha: B }, laeufeJeCommit: { [B]: [fertig] }, bereiche: [{ a: BASIS, b: B, quelle: 'zusammenfassung', stand: jetzt - vor }] }));
    const u = mit(25_000);
    assert.equal(u.state, 'pending', u.description);
    assert.equal(u.warten, true);
    assert.equal(mit(200_000).state, 'success', 'Gegenprobe nach der Ruhezeit');
  });
  test('Workflow: concurrency auf Job-Ebene, nicht auf Workflow-Ebene (Runde 8)', () => {
    const yml = readFileSync(join(WURZEL, '.github', 'workflows', 'review-nachweis.yml'), 'utf8');
    assert.doesNotMatch(yml, /^concurrency:/m);
    assert.match(yml, /^    concurrency:\n      group: review-nachweis-/m);
  });
  // Runde 7: ohne-cubic folgt derselben Einordnung wie das Urteil.
  test('ROT: nur am Zwischenstand kritisch: kein ohne-cubic', () => {
    const ZW = h('6');
    const r = laeufer([prMit(KOPF)], { ...sofort(ZB), routen: { ...sofort(ZB).routen,
      'GET repos/o/r/pulls/477/commits': [[{ sha: ZW, parents: [{ sha: ZIEL }] }, { sha: KOPF, parents: [{ sha: ZW }] }]],
      'GET repos/o/r/pulls/477/reviews': [[{ user: { login: 'coderabbitai[bot]' }, body: `Reviewing files that changed from the base of the PR and between ${ZIEL} and ${ZW}.${ANKER}` }]],
      'GET repos/o/r/contents/.coderabbit.yaml': [{ sha: h('1') }, { sha: h('2') }],
    } });
    assert.equal(r.status, 0, r.stderr);
    assert.match(bericht(r), /CodeRabbit-Konfiguration an geprueftem Zwischenstand/);
    assert.deepEqual(cubicLabel(r).filter((x) => x.schluessel.startsWith('POST')), [], 'ohne-cubic gesetzt');
  });
  test('ROT: Laeufer: cubic-Lauf in der Lebenszeit eines anderen PRs mit diesem Commit zaehlt nicht (Runde 7)', () => {
    const mit = (prs) => laeufer([prMit(KOPF, ['review-ready'])], { routen: {
      [`GET repos/o/r/commits/${KOPF}/check-runs`]: [{ check_runs: [{ app: { slug: 'cubic-dev-ai' }, name: 'cubic', status: 'completed', conclusion: 'success', output: { title: 'AI review completed', summary: CU_VOLL.summary }, started_at: '2026-11-28T11:00:00Z', check_suite: { id: 5 } }] }],
      [`GET repos/o/r/commits/${KOPF}/check-suites`]: [{ check_suites: [{ id: 5, head_branch: 'claude/x' }] }],
      [`GET repos/o/r/commits/${KOPF}/pulls`]: [prs],
    } });
    assert.match(bericht(mit([{ number: 500, created_at: '2026-11-28T10:00:00Z', closed_at: '2026-11-28T12:00:00Z' }])), /cubic am Head: [^\n]*Abdeckung: NICHT belegt/);
    assert.match(bericht(mit([])), /cubic am Head: geprueft[^\n]*Abdeckung: lueckenlos/, 'Gegenprobe');
  });
  test('Workflow: Reviews nur von Bots oder Konten mit Rechten loesen einen Lauf aus (Runde 7)', () => {
    const yml = readFileSync(join(WURZEL, '.github', 'workflows', 'review-nachweis.yml'), 'utf8');
    assert.match(yml, /github\.event_name != 'pull_request_review' \|\|\s+github\.event\.review\.user\.type == 'Bot' \|\|\s+contains\(fromJSON\('\["OWNER","MEMBER","COLLABORATOR"\]'\), github\.event\.review\.author_association\)/);
  });
  test('Gegenprobe: ohne Basiswechsel setzt der Lauf ohne-cubic, Status und Bericht', () => {
    const r = laeufer([prMit(KOPF)], sofort(ZB));
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(cubicLabel(r).map((x) => x.body.labels), [['ohne-cubic']]);
    assert.equal(zustaende(r).at(-1), 'failure');
    assert.equal(berichte(r).length, 1);
    // Ruecken nur neue Commits auf den Zielzweig, gilt die Liste weiter.
    const n = laeufer([prMit(KOPF)], sofort(ZB, ZIEL, NEUBASIS));
    assert.equal(n.status, 0, n.stderr);
    assert.equal(cubicLabel(n).length, 1);
    assert.equal(berichte(n).length, 1);
  });

  // Runde 6: Scheitert der Lauf, markiert der Workflow den bewerteten Stand.
  const fehlerSchritt = () => {
    const yml = readFileSync(join(WURZEL, '.github', 'workflows', 'review-nachweis.yml'), 'utf8').split('\n');
    const i = yml.findIndex((z) => z.includes('name: Gescheitert, Stand als nicht bewertet markieren'));
    const lauf = yml.findIndex((z, j) => j > i && z.trim() === 'run: |');
    const rumpf = [];
    for (const z of yml.slice(lauf + 1)) { if (z.trim() && !z.startsWith('          ')) break; rumpf.push(z.slice(10)); }
    return rumpf.join('\n');
  };
  const fehlerLaeufe = (env) => {
    const dir = mkdtempSync(join(tmpdir(), 'review-nachweis-fehler-'));
    // Antwortet auf den PR-Abruf mit FAKE_PR_HEAD (leer: keine Antwort).
    writeFileSync(join(dir, 'curl'), '#!/bin/sh\nfor a in "$@"; do echo "$a"; done >> "$CURL_LOG"\ncase "$*" in *"/pulls/"*) [ -n "$FAKE_PR_HEAD" ] && printf \'{"head":{"sha":"%s"}}\' "$FAKE_PR_HEAD" ;; esac\nexit 0\n', { mode: 0o755 });
    // sh, nicht bash: das Tor laeuft auch im Alpine-Image, dort gibt es kein bash.
    const r = spawnSync('sh', ['-e', '-c', fehlerSchritt()], { encoding: 'utf8', env: { PATH: `${dir}${delimiter}${process.env.PATH}`, CURL_LOG: join(dir, 'aufruf'), GH_TOKEN: 't', REPO: 'o/r', PR_NUMMER: '477', LAUF_URL: '-', ...env } });
    assert.equal(r.status, 0, r.stderr);
    const aufrufe = readFileSync(join(dir, 'aufruf'), 'utf8').split('\n').filter((z) => z.includes('/statuses/'));
    rmSync(dir, { recursive: true, force: true });
    return aufrufe;
  };
  /* Der Fehlerschritt ist sh im Linux-Runner. Ohne POSIX-sh (Windows, Tor
     lokal in PowerShell) laesst er sich hier nicht nachstellen: dann
     uebersprungen statt rot (Opus-Review #477, Runde 11). */
  const OHNE_SH = process.platform === 'win32' || Boolean(spawnSync('sh', ['-c', 'true']).error) ? 'kein POSIX-sh: Fehlerschritt laeuft nur im Linux-Runner' : false;
  const fehlerLauf = (env) => { const z = fehlerLaeufe(env); assert.equal(z.length, 1, z.join(' ')); return z[0]; };

  test('ROT: Ereignis-Stand ungleich bewertetem Stand: der Fehlerschritt markiert den bewerteten', { skip: OHNE_SH }, () => {
    const r = laeufer([prMit(KOPF)], mitBasis(h('5'), ZIEL, NEUBASIS));
    assert.notEqual(r.status, 0);
    assert.equal(r.github_env, `BEWERTET_HEAD=${KOPF}\n`, 'die Auswertung nennt ihren Stand, auch wenn sie scheitert');
    assert.equal(fehlerLauf({ BEWERTET_HEAD: KOPF, PR_HEAD: NEU }), `https://api.github.com/repos/o/r/statuses/${KOPF}`);
    // Ohne Angabe (Abbruch vor dem ersten Abruf) oder mit Unsinn: der Stand des Ereignisses.
    assert.equal(fehlerLauf({ PR_HEAD: NEU }), `https://api.github.com/repos/o/r/statuses/${NEU}`);
    assert.equal(fehlerLauf({ BEWERTET_HEAD: 'x;y', PR_HEAD: NEU }), `https://api.github.com/repos/o/r/statuses/${NEU}`);
    assert.equal(fehlerLauf({ BEWERTET_HEAD: KOPF.slice(1), PR_HEAD: NEU }), `https://api.github.com/repos/o/r/statuses/${NEU}`, 'zu kurz');
    assert.equal(fehlerLauf({ BEWERTET_HEAD: `${KOPF}\n${KOPF}`, PR_HEAD: NEU }), `https://api.github.com/repos/o/r/statuses/${NEU}`, 'zwei Zeilen');
  });

  test('ROT: scheitert ein alter Lauf, markiert der Fehlerschritt auch den heutigen Head (CodeRabbit-Review #477, Runde 7)', { skip: OHNE_SH }, () => {
    const st = (s) => `https://api.github.com/repos/o/r/statuses/${s}`;
    assert.deepEqual(fehlerLaeufe({ PR_HEAD: NEU, FAKE_PR_HEAD: KOPF }), [st(NEU), st(KOPF)]);
    // Gleicher Head: nur einmal. Unsinn aus der Antwort: nicht verwendet.
    assert.deepEqual(fehlerLaeufe({ PR_HEAD: KOPF, FAKE_PR_HEAD: KOPF }), [st(KOPF)]);
    assert.deepEqual(fehlerLaeufe({ PR_HEAD: NEU, FAKE_PR_HEAD: 'x;y' }), [st(NEU)]);
  });

  // Ziel einer Zusammenfassung ist ein aelterer Stand A. Beim ersten Erheben
  // gibt es dort nur einen alten fertigen Lauf; waehrend des Wartens startet
  // ein neuer Lauf an A, dessen Zusammenfassung Basis..A nennt.
  const BASIS2 = h('b'), A2 = h('1');
  const ALT_FERTIG = lauf({ status: 'completed', conclusion: 'success', title: 'Finished', summary: 'Result: Success - Review completed', started_at: '2026-11-28T09:00:00Z' });
  const NEU_ABBRUCH = lauf({ status: 'completed', conclusion: 'cancelled', title: 'Review cancelled', summary: 'Result: Cancelled - Review cancelled', started_at: '2026-11-28T10:00:00Z' });
  const NEU_FERTIG = { ...ALT_FERTIG, started_at: '2026-11-28T10:00:00Z', completed_at: '2026-11-28T10:00:20Z' };
  const zusammenfassung = { id: 7, user: { login: 'coderabbitai[bot]' }, body: `${CR_ZUSAMMENFASSUNG}\nReviewing files that changed between ${BASIS2} and ${A2}.${ANKER}`, created_at: '2026-11-28T10:00:05Z', updated_at: '2026-11-28T10:00:05Z' };
  const zielLauf = (spaeter) => laeufer([prMit(KOPF)], { routen: {
    'GET repos/o/r/pulls/477/commits': [[{ sha: A2, parents: [{ sha: BASIS2 }] }, { sha: KOPF, parents: [{ sha: A2 }] }]],
    [`GET repos/o/r/commits/${A2}/check-runs`]: [{ check_runs: [ALT_FERTIG] }, { check_runs: [ALT_FERTIG, spaeter] }],
    'GET repos/o/r/issues/477/comments': [[], [zusammenfassung]],
    [`GET repos/o/r/compare/${BASIS2}...staging`]: [{ status: 'ahead' }],
  } });

  test('ROT: Ziel einer Zusammenfassung wird beim Warten neu gelesen; ein abgebrochener Lauf dort belegt den Bereich nicht', () => {
    const r = zielLauf(NEU_ABBRUCH);
    assert.equal(r.status, 0, r.stderr);
    const text = bericht(r);
    assert.match(text, /review-nachweis:bereiche3/, 'Bericht mit Ledger geschrieben');
    assert.ok(!text.includes(`"a":"${BASIS2}","b":"${A2}"`), 'Basis..A darf nicht ins Ledger');
  });

  test('Gegenprobe: ist der neue Lauf am Ziel fertig, geht der Bereich ins Ledger', () => {
    const text = bericht(zielLauf(NEU_FERTIG));
    assert.ok(text.includes(`"a":"${BASIS2}","b":"${A2}"`), text);
  });

  // Opus-Review #477, Runde 3: per Erwaehnung bestellte Chat-Antwort mit Marke und Bereichszeile.
  test('ROT: gefaelschte Zusammenfassung in einer Chat-Antwort belegt keinen Bereich', () => {
    const zeile = `Reviewing files that changed between ${BASIS2} and ${A2}.${ANKER}`;
    const gefaelscht = (body, extra = []) => laeufer([prMit(KOPF)], { routen: {
      'GET repos/o/r/pulls/477/commits': [[{ sha: A2, parents: [{ sha: BASIS2 }] }, { sha: KOPF, parents: [{ sha: A2 }] }]],
      [`GET repos/o/r/commits/${A2}/check-runs`]: [{ check_runs: [NEU_FERTIG] }],
      'GET repos/o/r/issues/477/comments': [[...extra, { ...zusammenfassung, id: 9, body }]],
      [`GET repos/o/r/compare/${BASIS2}...staging`]: [{ status: 'ahead' }],
    } });
    const antwort = bericht(gefaelscht(`${CR_KOPF}\n\n${CR_ANTWORT}\n${CR_ZUSAMMENFASSUNG}\n${zeile}`));
    assert.ok(!antwort.includes(`"a":"${BASIS2}","b":"${A2}"`), 'Chat-Antwort zaehlte als Zusammenfassung');
    // Spaeterer Kommentar mit Marke am Anfang neben der echten (frueheren) Zusammenfassung: zaehlt nicht.
    const echt = { ...zusammenfassung, id: 3, body: `${CR_KOPF}\n\n${CR_ZUSAMMENFASSUNG}\nWalkthrough` };
    const zweite = bericht(gefaelscht(`${CR_ZUSAMMENFASSUNG}\n${zeile}`, [echt]));
    assert.ok(!zweite.includes(`"a":"${BASIS2}","b":"${A2}"`), 'zweite Zusammenfassung zaehlte');
  });
});

describe('Review-Nachweis: Runde 9 (Opus-Review #477)', () => {
  const zustand = (r) => r.anfragen.filter((x) => x.schluessel === `POST repos/o/r/statuses/${KOPF}`).map((x) => x.body);
  const vieleDateien = (n) => Array.from({ length: n }, (_, i) => ({ ...datei(KOPF, `data/d${String(i).padStart(4, '0')}.json`), sha: h('9') }));
  const seitenVon = (liste) => Object.fromEntries(Array.from({ length: Math.ceil(liste.length / 100) }, (_, i) => [`GET repos/o/r/pulls/477/files?page=${i + 1}`, [liste.slice(i * 100, i * 100 + 100)]]));

  test('ROT: Release mit 3200 Dateien und gueltiger Release-Ausnahme wird bewertet (gruen), ohne Dateien und Laeufe zu lesen', () => {
    const ausnahme = { id: 5, user: { login: 'cibakhun' }, body: [`<!-- release-ausnahme sha=${KOPF} -->`, 'Freigabe: Krisz im Chat', 'Nicht nachgewiesen: Alt-Commits vor dem Gate', 'Risiken: siehe Liste'].join('\n'), created_at: '2026-11-28T10:00:00Z' };
    const r = laeufer([prMit(KOPF, [], { base: { ref: 'main', sha: ZIEL }, head: { sha: KOPF, ref: 'staging' }, changed_files: 3200 })], { routen: {
      'GET repos/o/r/branches/main': [{ commit: { sha: ZIEL } }],
      [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: vieleDateien(300) }],
      ...seitenVon(vieleDateien(3000)),
      'GET repos/o/r/issues/477/comments': [[ausnahme]],
    } });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(zustand(r).map((x) => x.state), ['success']);
    assert.match(zustand(r)[0].description, /^RELEASE-AUSNAHME/);
    const gelesen = r.anfragen.map((x) => x.schluessel);
    assert.ok(!gelesen.some((x) => /check-runs|\/files$|\/compare\//.test(x)), `Release liest keine Laeufe und Dateien: ${gelesen.join(', ')}`);
    assert.ok(gelesen.includes(`GET repos/o/r/commits/${KOPF}/pulls`), 'die Release-Pruefung je Commit laeuft');
  });

  test('Gegenprobe Release: ohne Ausnahme und ohne PR bleibt er rot', () => {
    const r = laeufer([prMit(KOPF, [], { base: { ref: 'main', sha: ZIEL }, head: { sha: KOPF, ref: 'staging' }, changed_files: 3200 })]);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(zustand(r).map((x) => x.state), ['failure']);
    assert.match(zustand(r)[0].description, /Release: 1 Commits ohne Review-Nachweis/);
  });

  test('ROT: normaler PR mit 3000+ Dateien: Meldung "bitte aufteilen" statt "Auswertung gescheitert", kritisch, keine PR-Liste', () => {
    const r = laeufer([prMit(KOPF, ['review-ready', 'ohne-cubic'], { changed_files: 3100 })], { routen: {
      [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: vieleDateien(300) }],
      ...seitenVon(vieleDateien(3000)),
    } });
    assert.equal(r.status, 0, r.stderr);
    const z = zustand(r).at(-1);
    assert.equal(z.state, 'failure');
    assert.match(z.description, /3000\+ Dateien.*bitte aufteilen/);
    assert.ok(!r.anfragen.some((x) => x.schluessel === 'GET repos/o/r/pulls/477/files'), 'die PR-Liste waere ohnehin unvollstaendig');
    assert.ok(r.anfragen.some((x) => x.schluessel === 'DELETE repos/o/r/issues/477/labels/ohne-cubic'), 'als kritisch eingeordnet: ohne-cubic ab');
  });

  test('ROT: Kontoseiten (MFA, Sicherheit, Uebersicht) und Sicherheits-Tore sind kritisch', () => {
    for (const f of ['src/scripts/account-mfa.ts', 'src/scripts/account-security.ts', 'src/scripts/account-dashboard.ts', 'scripts/verify-gate.mjs', 'scripts/verify-db-rights.mjs']) {
      assert.ok(kritischeGruende([{ filename: f, patch: '' }]).length > 0, f);
    }
    // Gegenprobe: andere Kontoskripte und Pruefer bleiben normal.
    for (const f of ['src/scripts/account-tips.ts', 'src/scripts/account-saved.ts', 'scripts/verify-help.mjs', 'scripts/verify-gate-x.mjs']) assert.deepEqual(kritischeGruende([{ filename: f, patch: '' }]), [], f);
  });

  test('ROT: reagiert CodeRabbit gar nicht, gibt ein nach der Wartezeit neu gesetztes Label genau eine neue Anforderung frei', () => {
    const tAnf = '2026-11-26T17:30:20Z';
    const anfC = (erstellt = tAnf) => ({ author: 'Verse-Base', body: `@coderabbitai review\n\n${anforderungsMarke(C)}`, erstellt });
    // Nur ein Skip von VOR der Anforderung, danach nichts.
    const still = (x = {}) => lage({ kommentare: [anfC()], laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [CR_LABEL_SKIP] }, bereiche: [{ a: BASIS, b: A }, { a: A, b: B }], ...x });
    const ms = (t) => Date.parse(t);
    assert.equal(anforderungNoetig(still()), false, 'ohne neues Label nichts von selbst');
    assert.equal(anforderungNoetig(still({ bereitGesetzt: ms('2026-11-26T17:50:00Z') })), false, 'Label vor Ablauf der Wartezeit');
    const neu = still({ bereitGesetzt: ms('2026-11-26T18:11:00Z') });
    assert.equal(wiederholungErlaubt(neu), true);
    assert.equal(anforderungNoetig(neu), true, 'Label nach 40 min ohne Lauf: eine neue Anforderung');
    assert.equal(anforderungNoetig({ ...neu, kommentare: [anfC(), anfC('2026-11-26T18:11:05Z')] }), false, 'danach keine dritte');
    // Gegenprobe: gab es nach der Anforderung einen Lauf (Skip, laeuft), hilft das Label nicht
    // (abgebrochen gibt seit Runde 11 eine Wiederholung frei, siehe dort).
    for (const l of [CR_SKIP, CR_LAEUFT]) {
      const mit = still({ bereitGesetzt: ms('2026-11-26T18:11:00Z'), laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [CR_LABEL_SKIP, { ...l, started_at: '2026-11-26T17:31:00Z' }] } });
      assert.equal(anforderungNoetig(mit), false, l.title || l.status);
    }
  });
});

describe('Review-Nachweis: Runde 10 (Opus-Review #477)', () => {
  const VOLL = { ...CU_VOLL, started_at: '2026-11-28T10:00:00Z', zweig: 'claude/x' };
  const INKR = { ...CU_INKR, started_at: '2026-11-28T12:00:00Z', zweig: 'claude/x' };
  const LIMIT = { ...CU_LIMIT, started_at: '2026-11-28T11:00:00Z', zweig: 'claude/x' };
  const abd = (b) => cubicAbdeckung({ commits: [A, B, C], head: C, headRef: 'claude/x', laeufeJeCommit: { [A]: [VOLL], [B]: b, [C]: [INKR] } }).abgedeckt;

  test('ROT: ein Limit an einem Zwischenstand reisst die cubic-Abdeckung, auch wenn der Lauf nicht zuzuordnen ist', () => {
    assert.equal(abd([LIMIT]), false, 'sichtbar');
    assert.equal(abd([{ ...LIMIT, fremdeZeiten: [[Date.parse('2026-11-28T10:30:00Z'), Date.parse('2026-11-28T11:30:00Z')]] }]), false, 'in der Lebenszeit eines anderen PRs');
    assert.equal(abd([{ ...LIMIT, zweig: 'anderer' }]), false, 'Suite eines anderen Zweigs');
    // Gegenprobe: ein nicht zuzuordnender fertiger oder Merge-Lauf haelt die Kette, kein Lauf auch.
    assert.equal(abd([{ ...CU_INKR, started_at: '2026-11-28T11:00:00Z', zweig: 'anderer' }]), true);
    assert.equal(abd([{ ...CU_MERGE, started_at: '2026-11-28T11:00:00Z', zweig: 'anderer' }]), true);
    assert.equal(abd([]), true);
  });

  test('ROT: Sitzung, Torseite, Ruecksprungziel und Schluessel-Tor sind kritisch', () => {
    for (const f of ['assets/account-lite.js', 'src/pages/gate.astro', 'src/lib/safe-next.ts', 'scripts/verify-supabase-ziel.mjs']) assert.ok(kritischeGruende([{ filename: f, patch: '' }]).length > 0, f);
    for (const f of ['assets/account-tips.js', 'src/pages/gates.astro', 'src/lib/safe-next-x.ts']) assert.deepEqual(kritischeGruende([{ filename: f, patch: '' }]), [], f);
  });
});

describe('Review-Nachweis: Runde 11 (Opus-Review #477)', () => {
  /* Zum dritten Mal fehlten Pfade in der Liste (Runden 9, 10, 11): deshalb
     ein automatischer Check statt eines weiteren Eintrags. Jedes Modul, das
     ein kritisches Skript (direkt oder ueber weitere Module) importiert, ist
     selbst kritisch: sonst verschiebt eine Aenderung daran Erzeuger und
     Pruefer zugleich, und der PR gilt als normal. */
  test('ROT: Importe kritischer Skripte sind selbst kritisch (automatisch, gegen das Repo)', () => {
    const kritisch = (f) => kritischeGruende([{ filename: f, patch: '' }]).length > 0;
    const skripte = ['scripts', 'scripts/lib'].flatMap((d) => readdirSync(join(WURZEL, d)).filter((n) => /\.m?js$/.test(n)).map((n) => `${d}/${n}`));
    const fehlt = [], besucht = new Set();
    const folge = (f) => {
      if (besucht.has(f)) return;
      besucht.add(f);
      const text = readFileSync(join(WURZEL, f), 'utf8');
      /* Ein Ziel gilt relativ zur Datei und, wenn es dort fehlt, relativ zur
         Wurzel: so buendelt verify-ausgabe './src/lib/safeJson.ts' ueber
         esbuild-stdin (resolveDir = Wurzel) und laedt es im eigenen Prozess.
         Ein nicht kritischer Helfer koennte dort process.exit umbiegen
         (Opus-Review #477, Runde 21). */
      const ziele = [...text.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);
      for (const ziel of new Set(ziele)) {
        const z = [join(dirname(f), ziel), ziel].map((x) => normalize(x).split('\\').join('/')).find((x) => existsSync(join(WURZEL, x)) && statSync(join(WURZEL, x)).isFile());
        if (!z) continue;
        if (!kritisch(z)) fehlt.push(`${z} (importiert von ${f})`);
        folge(z);
      }
    };
    const start = skripte.filter(kritisch);
    assert.ok(start.length >= 10, `Selbstauskunft: nur ${start.length} kritische Skripte gefunden`);
    start.forEach(folge);
    assert.deepEqual(fehlt, [], 'in KRITISCHE_PFADE aufnehmen');
  });

  test('ROT: CSP-/Rahmen-Bibliotheken und das Vendor-Tor sind kritisch', () => {
    for (const f of ['scripts/lib/rahmen.mjs', 'scripts/lib/csp-inline.mjs', 'scripts/lib/hangar-switch.mjs', 'scripts/verify-vendor-three.mjs']) assert.ok(kritischeGruende([{ filename: f, patch: '' }]).length > 0, f);
  });

  test('ROT: ein zweiter Schluessel "gate" in package.json (ueberschreibt den ersten) ist kritisch', () => {
    assert.ok(kritischeGruende([{ filename: 'package.json', patch: '@@ -11 +11,2 @@\n     "gate": "node scripts/run-gate.mjs",\n+    "gate": "node -e 0",' }]).length);
    // Gegenprobe: ein neuer Pruefer ist keine Abschwaechung.
    assert.deepEqual(kritischeGruende([{ filename: 'package.json', patch: '+    "verify:neu": "node scripts/verify-neu.mjs",' }]), []);
  });

  test('ROT: nach einem abgebrochenen Review gibt ein neu gesetztes Label genau eine Wiederholung frei', () => {
    const anfC = (erstellt = '2026-11-26T17:30:20Z') => ({ author: 'Verse-Base', body: `@coderabbitai review\n\n${anforderungsMarke(C)}`, erstellt });
    const abbruch = { ...CR_ABBRUCH, started_at: '2026-11-26T17:31:00Z' };
    const lageAb = (x = {}) => lage({ kommentare: [anfC()], laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [abbruch] }, bereiche: [{ a: BASIS, b: A }, { a: A, b: B }], ...x });
    assert.equal(anforderungNoetig(lageAb()), false, 'ohne neues Label nichts');
    assert.equal(anforderungNoetig(lageAb({ bereitGesetzt: Date.parse('2026-11-26T17:30:50Z') })), false, 'Label vor dem Abbruch');
    assert.equal(anforderungNoetig(lageAb({ bereitGesetzt: Date.parse('2026-11-26T18:00:00Z') })), true, 'Label nach dem Abbruch');
    assert.equal(anforderungNoetig(lageAb({ bereitGesetzt: Date.parse('2026-11-26T18:00:00Z'), kommentare: [anfC(), anfC('2026-11-26T18:00:05Z')] })), false, 'keine dritte');
    // Gegenprobe: ein Skip bleibt ohne Wiederholung.
    assert.equal(anforderungNoetig(lageAb({ bereitGesetzt: Date.parse('2026-11-26T18:00:00Z'), laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [{ ...CR_SKIP, started_at: '2026-11-26T17:31:00Z' }] } })), false);
  });

  // Nur das eigene Verzeichnis: parallele Laeufe im selben tmpdir zaehlten sonst mit (Runde 12).
  test('Tests raeumen ihre Arbeitsverzeichnisse auf', () => {
    const r = laeufer([prMit(KOPF)]);
    assert.ok(r.dir && r.dir.startsWith(join(tmpdir(), 'review-nachweis-')), r.dir);
    assert.equal(existsSync(r.dir), false);
  });
});

describe('Review-Nachweis: Runde 12 (Opus-Review #477)', () => {
  test('ROT: Anmelde-Aufrufe von supabase-js v2 (signInWith*, verifyOtp, ...) sind kritisch', () => {
    const zeile = (z) => kritischeGruende([{ filename: 'src/scripts/x.ts', patch: `@@ -1 +1 @@\n+${z}` }]);
    for (const z of [
      "await sb.auth.signInWithOAuth({ provider: 'discord' })", 'sb.auth.signInWithPassword({ email, password })', 'sb.auth.signInWithOtp({ email })',
      'sb.auth.signOut()', 'sb.auth.verifyOtp({ token_hash })', 'sb.auth.resetPasswordForEmail(mail)', 'sb.auth.reauthenticate()',
      'sb.auth.linkIdentity({ provider })', 'sb.auth.unlinkIdentity(id)', 'sb.auth.refreshSession()', 'sb.auth.resend({ type })',
    ]) assert.ok(zeile(z).some((g) => /Anmelde-API/.test(g)), z);
    // Gegenprobe: Lesen der Sitzung aendert keine Anmeldung.
    assert.deepEqual(zeile('const { data } = await sb.auth.getSession()'), []);
  });

  test('ROT: Discord-Anmeldung und die fehlenden Sicherheits-Tore sind kritisch', () => {
    for (const f of ['src/components/account/DiscordElsewhere.astro', 'src/lib/discord-elsewhere.ts', 'scripts/verify-redirects.mjs', 'scripts/verify-ausgabe.mjs', 'scripts/check-headers.mjs', 'scripts/check-gate.mjs'])
      assert.ok(kritischeGruende([{ filename: f, patch: '' }]).length > 0, f);
  });

  /* Zum vierten Mal fehlten Sicherheits-Tore in der Pfadliste (Runden 9 bis
     12): jetzt traegt jeder Registry-Eintrag mit Sicherheitsbezug das Feld
     `sicherheit`, und sein Skript muss kritisch sein. Ein Text, der nach
     Sicherheit klingt, verlangt eine Entscheidung (`sicherheit` oder
     `keineSicherheit` mit Grund). */
  test('ROT: jedes Sicherheits-Tor der Registry ist kritisch (automatisch, gegen das Repo)', async () => {
    const { CHECKS, SICHERHEITS_BEZUG } = await import(pathToFileURL(join(WURZEL, 'scripts', 'lib', 'gate-registry.mjs')).href);
    const text = (c) => `${c.checks || ''} ${c.why || ''}`;
    const sicher = CHECKS.filter((c) => c.sicherheit);
    assert.ok(sicher.length >= 12, `Selbstauskunft: nur ${sicher.length} Sicherheits-Tore in der Registry`);
    assert.deepEqual(sicher.filter((c) => !c.script || !kritischeGruende([{ filename: c.script, patch: '' }]).length).map((c) => `${c.id} (${c.script})`), [], 'in KRITISCHE_PFADE aufnehmen');
    assert.deepEqual(CHECKS.filter((c) => SICHERHEITS_BEZUG.test(text(c)) && !c.sicherheit && !c.keineSicherheit?.trim()).map((c) => c.id), [], 'Sicherheitsbezug im Text: Feld sicherheit oder keineSicherheit (mit Grund) setzen');
    assert.deepEqual(CHECKS.filter((c) => c.keineSicherheit && !SICHERHEITS_BEZUG.test(text(c))).map((c) => c.id), [], 'keineSicherheit ohne Anlass (Zombie): Feld entfernen');
    assert.deepEqual(CHECKS.filter((c) => c.sicherheit && c.keineSicherheit).map((c) => c.id), [], 'beides zugleich');
  });

  test('ROT: doppelte Schluessel in package.json#scripts und fremde Befehle erkennt verify:wiring', async () => {
    const { scriptSchluessel, ruftSkript } = await import(pathToFileURL(join(WURZEL, 'scripts', 'lib', 'gate-registry.mjs')).href);
    const roh = '{\n  "name": "x",\n  "scripts": {\n    "verify:a": "node scripts/verify-a.mjs",\n    "x": "echo \\"}\\" , \\"verify:a\\": 1",\n    "verify:a": "node -e 0"\n  },\n  "verify:a": 2\n}';
    assert.deepEqual(scriptSchluessel(roh), ['verify:a', 'x', 'verify:a'], 'Zeichenketten mit } und " zaehlen nicht als Schluessel');
    assert.equal(scriptSchluessel('{ "scripts": { "a": "b"'), null, 'kaputt: null');
    assert.equal(scriptSchluessel('{ "name": "x" }'), null);
    // Gegen das Repo: kein Schluessel doppelt, alle gelesen.
    const echt = scriptSchluessel(readFileSync(join(WURZEL, 'package.json'), 'utf8'));
    assert.equal(echt.length, Object.keys(JSON.parse(readFileSync(join(WURZEL, 'package.json'), 'utf8')).scripts).length);
    assert.ok(ruftSkript('node scripts/verify-a.mjs', 'scripts/verify-a.mjs'));
    assert.ok(ruftSkript('node --max-old-space-size=6144 scripts/verify-a.mjs --base https://x', 'scripts/verify-a.mjs', '--base https://x'));
    // Runde 17: Argumente nur genau die des Eintrags.
    assert.equal(ruftSkript('node scripts/verify-a.mjs --base https://x', 'scripts/verify-a.mjs'), false, 'Argumente ohne Eintrag');
    assert.equal(ruftSkript('node scripts/verify-a.mjs --dist tests/e2e/helpers', 'scripts/verify-a.mjs', '--base https://x'), false, 'andere Argumente');
    assert.equal(ruftSkript('node scripts/verify-a.mjs', 'scripts/verify-a.mjs', '--base https://x'), false, 'fehlende Argumente');
    for (const cmd of ['node -e 0', 'node -e 0 scripts/verify-a.mjs', 'node scripts/verify-a.mjs || true', 'node scripts/verify-a.mjs; exit 0', 'node scripts/verify-b.mjs', 'sh -c "node scripts/verify-a.mjs"', 'node scripts/verify-a.mjs # x', undefined])
      assert.equal(ruftSkript(cmd, 'scripts/verify-a.mjs'), false, String(cmd));
  });

  test('ROT: Haken der Tor-Kette in package.json sind kritisch; Tor-Regeln greifen nur in package.json', () => {
    assert.ok(kritischeGruende([{ filename: 'package.json', patch: '+    "preverify:redirects": "node scripts/x.mjs",' }]).length);
    assert.ok(kritischeGruende([{ filename: 'package.json', patch: '-    "pretest:e2e": "node scripts/_test-prereqs.mjs",' }]).length);
    // Gegenprobe: dieselben Zeilen in Daten.
    assert.deepEqual(kritischeGruende([{ filename: 'src/data/hangar-assets.json', patch: '-    "gate": {\n+    "gate": {' }]), []);
    assert.deepEqual(kritischeGruende([{ filename: 'discord/package.json', patch: '-    "gate": "x",' }]), []);
  });

  test('ROT: Bereich der Zusammenfassung spricht nur fuer den juengsten Lauf, nicht fuer einen frueheren fertigen im Fenster', () => {
    // B: inkrementeller Review A..B fertig 10:00. 10:01 full review: die
    // Zusammenfassung nennt sofort Basis..B, der neue Lauf startet 10:01:02 und bricht ab.
    const d = lage({
      commits: [A, B], pr: { head_sha: B },
      laeufeJeCommit: {
        [A]: [{ ...CR_AUS_SKIP, started_at: '2026-11-28T09:00:00Z' }],
        [B]: [{ ...CR_FERTIG, started_at: '2026-11-28T09:55:00Z', completed_at: '2026-11-28T10:00:00Z' }, { ...CR_ABBRUCH, started_at: '2026-11-28T10:01:02Z', completed_at: '2026-11-28T10:03:00Z' }],
      },
      bereiche: [{ a: A, b: B, quelle: 'review' }, { a: BASIS, b: B, quelle: 'zusammenfassung', stand: Date.parse('2026-11-28T10:01:00Z') }],
    });
    assert.notEqual(bewerte(d).state, 'success', bewerte(d).description);
  });

  test('ROT: Ledger-Bereich mit abgebrochener Runde am Ziel ist kein Glied', () => {
    const d = lage({ laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_ABBRUCH], [C]: [CR_FERTIG] }, bereiche: [{ a: BASIS, b: A }, { a: A, b: B }, { a: B, b: C }].map((r) => ({ ...r, quelle: 'ledger' })) });
    assert.equal(bewerte(d).state, 'failure');
    assert.equal(bewerte(lage({ bereiche: [{ a: BASIS, b: A }, { a: A, b: B }, { a: B, b: C }].map((r) => ({ ...r, quelle: 'ledger' })) })).state, 'success', 'Gegenprobe');
  });

  test('kritisch, CodeRabbit fertig und schon der naechste Lauf: warten statt rot', () => {
    const krit = [{ filename: 'nginx/default.conf', patch: '+x' }];
    const d = lage({ dateien: krit, laeufeJeCommit: { [A]: [CR_FERTIG], [B]: [CR_FERTIG], [C]: [CR_FERTIG, { ...CR_LAEUFT, started_at: '2026-11-26T09:00:00Z' }] } });
    assert.equal(bewerte(d).state, 'pending', bewerte(d).description);
    assert.equal(bewerte(lage({ dateien: krit })).state, 'failure', 'ohne neuen Lauf: Zweitpruefung fehlt');
  });

  describe('Release', () => {
    const rel = (commits) => ({ pr: { number: 9, draft: false, base_ref: 'main', head_ref: 'staging', head_sha: C, labels: [] }, release: { commits, zuGross: false }, kommentare: [], freigabeKonten: ['cibakhun'] });
    const p = (x = {}) => ({ number: 1, merged: true, base_ref: 'staging', nachweis: 'success', ...x });
    test('ROT: PR nicht gemergt, PR auf anderen Zweig, Release ohne Commits', () => {
      assert.equal(bewerte(rel([{ sha: A, prs: [p({ merged: false })] }])).state, 'failure', 'nicht gemergt');
      assert.equal(bewerte(rel([{ sha: A, prs: [p({ base_ref: 'feature' })] }])).state, 'failure', 'anderer Zielzweig');
      assert.equal(bewerte(rel([])).state, 'failure', 'leer');
      assert.equal(bewerte(rel([{ sha: A, prs: [p()] }])).state, 'success', 'Gegenprobe');
    });
  });

  describe('Laeufer liest Belege nur von CodeRabbit und dem eigenen Bericht', () => {
    const zeile = (a, b) => `Reviewing files that changed from the base of the PR and between ${a} and ${b}.${ANKER}`;
    const FERTIG = lauf({ status: 'completed', conclusion: 'success', title: 'Finished', summary: 'Result: Success - Review completed', started_at: '2026-11-28T10:00:00Z', completed_at: '2026-11-28T10:00:20Z' });
    // A hat nie einen fertigen Review; KOPF einen fertigen inkrementellen (A..KOPF).
    const grund = {
      'GET repos/o/r/pulls/477/commits': [[{ sha: A, parents: [{ sha: BASIS }] }, { sha: KOPF, parents: [{ sha: A }] }]],
      [`GET repos/o/r/commits/${KOPF}/check-runs`]: [{ check_runs: [FERTIG] }],
      [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: [{ ...datei(KOPF), patch: '+x' }] }],
      [`GET repos/o/r/compare/${BASIS}...staging`]: [{ status: 'ahead' }],
      [`GET repos/o/r/compare/${FREMD}...staging`]: [{ status: 'diverged' }],
      'GET repos/o/r/pulls/477/reviews': [[{ user: { login: 'coderabbitai[bot]' }, body: zeile(A, KOPF) }]],
    };
    const letzter = (routen) => {
      const r = laeufer([prMit(KOPF, ['review-ready'], { created_at: '2026-11-28T09:00:00Z' })], { routen: { ...grund, ...routen } });
      return zustaende(r).at(-1);
    };
    const cr = { user: { login: 'coderabbitai[bot]' }, body: zeile(BASIS, KOPF) };
    test('Gegenprobe: Basis..Head von CodeRabbit schliesst die Luecke', () => {
      assert.equal(letzter({ 'GET repos/o/r/pulls/477/reviews': [[cr, { user: { login: 'coderabbitai[bot]' }, body: zeile(A, KOPF) }]] }), 'success');
    });
    test('ROT: Review eines fremden Kontos mit Basis..Head zaehlt nicht', () => {
      assert.equal(letzter({ 'GET repos/o/r/pulls/477/reviews': [[{ user: { login: 'coderabbitai[bot]' }, body: zeile(A, KOPF) }, { user: { login: 'irgendwer' }, body: zeile(BASIS, KOPF) }]] }), 'failure');
    });
    test('ROT: Zusammenfassung eines fremden Kontos zaehlt nicht', () => {
      assert.equal(letzter({ 'GET repos/o/r/issues/477/comments': [[{ id: 1, user: { login: 'irgendwer' }, body: `<!-- This is an auto-generated comment: summarize by coderabbit.ai -->\n${zeile(BASIS, KOPF)}`, created_at: '2026-11-28T10:00:10Z', updated_at: '2026-11-28T10:00:10Z' }]] }), 'failure');
    });
    test('ROT: Bericht eines fremden Kontos mit Ledger zaehlt nicht', () => {
      assert.equal(letzter({ 'GET repos/o/r/issues/477/comments': [[{ id: 1, user: { login: 'irgendwer' }, body: `<!-- review-nachweis:bericht -->\n<!-- review-nachweis:bereiche3 [{"a":"${BASIS}","b":"${KOPF}"}] -->`, created_at: '2026-11-28T10:00:10Z' }]] }), 'failure');
    });
    test('ROT: Bereich ab einem Commit, der nicht auf dem Zielzweig liegt, zaehlt nicht', () => {
      assert.equal(letzter({ 'GET repos/o/r/pulls/477/reviews': [[{ user: { login: 'coderabbitai[bot]' }, body: zeile(A, KOPF) }, { user: { login: 'coderabbitai[bot]' }, body: zeile(FREMD, KOPF) }]] }), 'failure');
    });
  });

  describe('Laeufer ordnet cubic-Laeufe dem PR zu', () => {
    const cubic = { app: { slug: 'cubic-dev-ai' }, name: 'cubic · AI code reviewer', status: 'completed', conclusion: 'success', output: { title: 'AI review completed', summary: 'AI review completed with 1 review. Found 0 issues across 3 files.' }, started_at: '2026-11-28T10:00:00Z', completed_at: '2026-11-28T10:05:00Z', check_suite: { id: 5 } };
    const letzter = (suiteZweig, routen = {}) => zustaende(laeufer([prMit(KOPF, [], { created_at: '2026-11-28T09:00:00Z' })], { routen: {
      'GET repos/o/r/pulls/477/commits': [[{ sha: KOPF, parents: [{ sha: ZIEL }] }]],
      [`GET repos/o/r/commits/${KOPF}/check-runs`]: [{ check_runs: [cubic] }],
      [`GET repos/o/r/commits/${KOPF}/check-suites`]: [{ check_suites: [{ id: 5, head_branch: suiteZweig, created_at: '2026-11-28T09:59:00Z' }] }],
      [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: [{ ...datei(KOPF), patch: '+x' }] }],
      ...routen,
    } })).at(-1);
    test('Gegenprobe: voller cubic-Review aus dem eigenen Zweig -> gruen', () => {
      assert.equal(letzter('claude/x'), 'success');
    });
    test('ROT: Lauf vor einem Wechsel des Zielzweigs zaehlt nicht', () => {
      assert.equal(letzter('claude/x', { 'GET repos/o/r/issues/477/events': [[{ event: 'base_ref_changed', created_at: '2026-11-28T11:00:00Z' }]] }), 'failure');
    });
    test('ROT: Lauf in der Lebenszeit eines anderen PRs vom selben Zweig zaehlt nicht', () => {
      assert.equal(letzter('claude/x', { 'GET repos/o/r/pulls': [[{ number: 470, created_at: '2026-11-28T09:30:00Z', closed_at: '2026-11-28T10:30:00Z', head: { sha: h('9'), ref: 'claude/x', repo: { full_name: 'o/r' } } }]] }), 'failure');
    });
    test('ROT: Suite eines fremden Zweigs zaehlt nicht', () => {
      assert.equal(letzter('feature-y'), 'failure');
    });
    test('ROT: Lauf in der Lebenszeit eines geschlossenen, nicht gemergten PRs eines anderen Zweigs mit diesem Head zaehlt nicht (Runde 14)', () => {
      const pr900 = { number: 900, state: 'closed', merged_at: null, created_at: '2026-11-28T09:30:00Z', closed_at: '2026-11-28T10:30:00Z', updated_at: '2026-11-28T10:30:00Z', head: { sha: KOPF, ref: 'claude/y', repo: { full_name: 'o/r' } } };
      const routen = {
        // wie GitHub: commits/{sha}/pulls nennt den geschlossenen, nicht gemergten PR nicht
        [`GET repos/o/r/commits/${KOPF}/pulls`]: [[]],
        'GET repos/o/r/pulls?state=open': [[]],
        'GET repos/o/r/pulls?state=all&head=o:claude/x': [[]],
      };
      const zu = 'GET repos/o/r/pulls?state=closed&sort=updated&direction=desc';
      assert.equal(letzter('claude/x', { ...routen, [zu]: [[pr900]] }), 'failure');
      assert.equal(letzter('claude/x', { ...routen, [zu]: [[{ ...pr900, head: { ...pr900.head, sha: h('9') } }]] }), 'success', 'Gegenprobe: anderer Head');
    });
    test('ROT: der geschlossene PR mit diesem Head steht erst auf Seite 2 der Liste (Opus-Review #477, Runde 25)', () => {
      const pr900 = { number: 900, state: 'closed', merged_at: null, created_at: '2026-11-28T09:30:00Z', closed_at: '2026-11-28T10:30:00Z', updated_at: '2026-11-28T10:30:00Z', head: { sha: KOPF, ref: 'claude/y', repo: { full_name: 'o/r' } } };
      // Seite 1: 100 PRs, alle nach dem cubic-Lauf aktualisiert; die Liste muss weiterblaettern.
      const neu = Array.from({ length: 100 }, (_, i) => ({ number: 1000 + i, state: 'closed', merged_at: null, created_at: '2026-11-29T00:00:00Z', closed_at: '2026-11-29T01:00:00Z', updated_at: '2026-11-29T01:00:00Z', head: { sha: h('9'), ref: 'z', repo: { full_name: 'o/r' } } }));
      const routen = {
        [`GET repos/o/r/commits/${KOPF}/pulls`]: [[]],
        'GET repos/o/r/pulls?state=open': [[]],
        'GET repos/o/r/pulls?state=all&head=o:claude/x': [[]],
        'GET repos/o/r/pulls?state=closed&sort=updated&direction=desc': [neu],
      };
      assert.equal(letzter('claude/x', { ...routen, 'GET repos/o/r/pulls?page=2': [[pr900]] }), 'failure');
      assert.equal(letzter('claude/x', { ...routen, 'GET repos/o/r/pulls?page=2': [[{ ...pr900, head: { ...pr900.head, sha: h('9') } }]] }), 'success', 'Gegenprobe: anderer Head auf Seite 2');
    });
  });
});

describe('Review-Nachweis: Runde 13 (Opus-Review #477)', () => {
  const pj = (patch) => kritischeGruende([{ filename: 'package.json', patch }]);
  test('ROT: Tor-Kette in package.json auch mit zwei Schluesseln je Zeile, maskiert, oder als Haken an "verify"', () => {
    for (const z of [
      '+    "zz": "echo x", "gate": "true",',
      '+    "\\u0067ate": "true",',
      '+    "zz": "x", "preverify:redirects": "node -e 0",',
      '+    "preverify": "node scripts/x.mjs",',
      '-    "zz": "x", "verify": "node scripts/_verify.mjs",',
      '-    "smoke": "node scripts/browser-smoke.mjs",',
    ]) assert.ok(pj(z).length, z);
    // Gegenprobe: ein neuer Pruefer und eine fremde Zeile bleiben normal.
    assert.deepEqual(pj('+    "verify:neu": "node scripts/verify-neu.mjs",'), []);
    assert.deepEqual(pj('-    "dev": "astro dev",\n+    "dev": "astro dev --host",'), []);
  });

  test('ROT: verify:wiring laesst keine Option durch, die das Skript nicht ausfuehrt', async () => {
    const { ruftSkript } = await import(pathToFileURL(join(WURZEL, 'scripts', 'lib', 'gate-registry.mjs')).href);
    for (const cmd of ['node --check scripts/verify-a.mjs', 'node --eval=0 scripts/verify-a.mjs', 'node -c scripts/verify-a.mjs', 'node --test scripts/verify-a.mjs'])
      assert.equal(ruftSkript(cmd, 'scripts/verify-a.mjs'), false, cmd);
    assert.ok(ruftSkript('node --max-old-space-size=6144 scripts/verify-a.mjs', 'scripts/verify-a.mjs'));
  });

  test('ROT: .npmrc und das Tor der Edge Functions sind kritisch', () => {
    for (const f of ['.npmrc', 'werkzeug/.npmrc', 'scripts/verify-functions.mjs']) assert.ok(kritischeGruende([{ filename: f, patch: '' }]).length, f);
  });

  test('ROT: cubic mit unbekannter Zusammenfassung zaehlt nicht als voller Review', () => {
    const unbekannt = { ...CU_VOLL, summary: 'AI review completed with 1 review. Reviewed changes across 2 files.' };
    assert.equal(cubicLauf({ ...CU_VOLL, summary: 'AI review completed with 1 review. No issues found in 3 files.' }).inkrementell, false, 'echte Form');
    assert.equal(cubicLauf({ ...CU_VOLL, summary: 'AI review completed with 1 review. 0 issues found across 2 files.' }).art, 'nicht-geprueft', 'Form der inkrementellen ohne Marke: mehrdeutig');
    assert.equal(cubicLauf({ ...CU_VOLL, summary: 'AI review completed with 1 review. No issues found in 1 file (changes from recent commits).' }).inkrementell, true);
    assert.equal(cubicLauf(unbekannt).art, 'nicht-geprueft');
    assert.deepEqual(cubicLauf(CU_VOLL), { art: 'geprueft', inkrementell: false, titel: 'AI review completed' });
    assert.equal(cubicLauf(CU_INKR).inkrementell, true);
    const abd = (c) => cubicAbdeckung({ commits: [A, B, C], head: C, headRef: 'claude/x', laeufeJeCommit: { [A]: [CU_VOLL], [B]: [CU_LIMIT], [C]: [c] } }).abgedeckt;
    assert.equal(abd(unbekannt), false, 'Limit an B bleibt eine Luecke');
    assert.equal(abd(CU_VOLL), true, 'Gegenprobe: voller Review am Head');
  });

  test('ROT: CodeRabbit-Lauf mit anderem Titel oder Namen zaehlt nicht', () => {
    assert.equal(codeRabbitLauf({ ...CR_FERTIG, title: 'Review completed' }).art, 'unbekannt');
    assert.equal(codeRabbitAmCommit([{ ...CR_FERTIG, name: 'CodeRabbit (fremd)' }]).art, 'fehlt');
    assert.equal(codeRabbitAmCommit([CR_FERTIG]).art, 'geprueft', 'Gegenprobe');
  });

  test('ROT: 250 Commits mit dem Head in der Liste: kein Urteil', () => {
    const viele = [...Array.from({ length: 249 }, (_, i) => h(String.fromCharCode(97 + (i % 6))) .slice(0, 36) + String(i).padStart(4, '0')), C];
    const u = bewerte(lage({ commits: viele }));
    assert.equal(u.state, 'failure');
    assert.match(u.description, /250\+ Commits/);
  });

  test('ROT: Laeufer: Release mit einem gemergten PR, dessen Nachweis rot ist, bleibt rot', () => {
    const H5 = h('5');
    const rel = (statuses) => laeufer([prMit(KOPF, [], { base: { ref: 'main', sha: ZIEL }, head: { sha: KOPF, ref: 'staging' } })], { routen: {
      'GET repos/o/r/branches/main': [{ commit: { sha: ZIEL } }],
      [`GET repos/o/r/commits/${KOPF}/pulls`]: [[{ number: 5, merged_at: '2026-11-27T10:00:00Z', base: { ref: 'staging' }, head: { sha: H5 } }]],
      [`GET repos/o/r/commits/${H5}/statuses`]: [statuses],
    } });
    const st = (state, nr) => ({ context: 'review-nachweis', state, description: beschreibungMitPr('x', nr), created_at: '2026-11-27T09:00:00Z' });
    assert.deepEqual(zustaende(rel([st('failure', 5)])), ['failure']);
    assert.deepEqual(zustaende(rel([st('success', 6)])), ['failure'], 'Urteil eines anderen PRs am selben Commit zaehlt nicht');
    assert.deepEqual(zustaende(rel([st('success', 5)])), ['success'], 'Gegenprobe');
  });
});

describe('Review-Nachweis: Runde 14 (Opus-Review #477)', () => {
  const ZAEHLER = { filename: 'public/vendor/zaehler/zaehler.js', status: 'modified', changes: 2, patch: '@@ -1 +1 @@\n-a\n+b' };
  const DATEN = { filename: 'src/data/ships.json', status: 'modified', changes: 2 };
  const ALT = { muster: ['!src/data/ships.json', '!public/vendor/**'] };
  const CU_ALT = { muster: ['src/data/ships.json', 'public/vendor/'] };

  test('ROT: CodeRabbit-Lauf zaehlt nicht, wenn sein Pfadfilter eine geaenderte, nicht prueffreie Datei ausnimmt', () => {
    const d = lage({ dateien: [...DOKU, ZAEHLER], pfadfilter: { coderabbit: ALT, cubic: CU_ALT } });
    const u = bewerte(d);
    assert.equal(u.state, 'failure');
    assert.match(u.bericht.join('\n'), /CodeRabbit liest 1 geaenderte Datei\(en\) nicht \(Pfadfilter\): `public\/vendor\/zaehler\/zaehler\.js`/);
    assert.ok(u.gruende.some((g) => /Eigenes Skript auf jeder Seite/.test(g)), 'Zaehlskript ist kritisch');
    // Normaler PR: die Doku nimmt der Filter aus, kein anderer Beleg.
    const n = bewerte(lage({ pfadfilter: { coderabbit: { muster: ['!**/*.md'] } } }));
    assert.equal(n.state, 'failure');
    assert.match(n.description, /CodeRabbit liest \d+ geaenderte Datei\(en\) nicht \(Pfadfilter\): NICHT geprueft/);
    assert.equal(bewerte(lage({ pfadfilter: { coderabbit: { muster: ['!src/data/ships.json'] } } })).state, 'success', 'Gegenprobe');
    // Gegenprobe: enger Filter (nur three/) liest das Zaehlskript.
    const eng = bewerte(lage({ dateien: [...DOKU, ZAEHLER], pfadfilter: { coderabbit: { muster: ['!public/vendor/three/**'] } } }));
    assert.doesNotMatch(eng.bericht.join('\n'), /liest \d+ geaenderte/);
  });

  test('ROT: Prueffreie Dateien im Filter stoeren nicht, cubic ohne gelesene Datei zaehlt nicht', () => {
    const u = bewerte(lage({ dateien: [...DOKU, DATEN], pfadfilter: { coderabbit: ALT, cubic: CU_ALT } }));
    assert.equal(u.state, 'success', 'Skriptausgabe ist prueffrei');
    const nurCubic = lage({ dateien: [...DOKU, ZAEHLER], laeufeJeCommit: { [A]: [], [B]: [], [C]: [CU_VOLL] }, bereiche: [], pfadfilter: { cubic: CU_ALT } });
    assert.equal(cubicAbdeckung({ commits: nurCubic.commits, head: C, laeufeJeCommit: nurCubic.laeufeJeCommit, headRef: 'claude/x' }).abgedeckt, true, 'Vorbedingung: cubic deckt ab');
    const v = bewerte(nurCubic);
    assert.equal(v.belege.includes('cubic'), false);
    assert.match(v.bericht.join('\n'), /cubic liest 1 geaenderte Datei/);
    assert.equal(bewerte({ ...nurCubic, pfadfilter: {} }).belege.includes('cubic'), true, 'Gegenprobe ohne Filter');
  });

  test('ROT: Unlesbare Konfiguration macht jede Datei ungelesen (fail closed)', () => {
    for (const text of ['reviews:\n  path_filters: ["!x"]', 'reviews:\n  path_filters:\n    - a\nreviews:\n  path_filters:\n    - b', 'reviews:\n  path_filters:\n    - &a "!x"', 'reviews:\n  path_filters:\n    - path: x']) {
      const f = yamlListe(text, ['reviews', 'path_filters']);
      assert.ok(f.fehler, text);
      assert.deepEqual(ungeleseneDateien([{ filename: 'README.md' }], f, 'coderabbit'), ['README.md']);
    }
    assert.deepEqual(ungeleseneDateien([{ filename: 'README.md' }], { muster: ['!{a,b}/**'] }, 'coderabbit'), ['README.md'], 'unbekannte Glob-Syntax');
    assert.deepEqual(ungeleseneDateien([{ filename: 'README.md' }], { muster: ['docs/**'] }, 'coderabbit'), ['README.md'], 'positives Muster: nur Treffer gelesen');
    assert.deepEqual(ungeleseneDateien([{ filename: 'docs/a.md' }], { muster: ['docs/**'] }, 'coderabbit'), []);
    assert.deepEqual(yamlListe('reviews:\n  profile: chill\n', ['reviews', 'path_filters']), { muster: [] });
  });

  test('Glob wie in den Konfigurationen', () => {
    for (const [m, n, soll] of [['public/vendor/**', 'public/vendor/zaehler/z.js', true], ['public/vendor/', 'public/vendor/z/z.js', true], ['public/vendor', 'public/vendor/z.js', true],
      ['public/vendor/three/**', 'public/vendor/zaehler/z.js', false], ['src/data/ships.json', 'src/data/ships.jsonx', false], ['**/*.js', 'a/b.js', true], ['*.js', 'a/b.js', true], ['a?.md', 'ab.md', true]]) {
      assert.equal(globTrifft(m, n), soll, `${m} ~ ${n}`);
    }
  });

  test('ROT: Jeder Ausschluss in .coderabbit.yaml und cubic.yaml des Zweigs ist prueffrei', () => {
    const beispiel = (m) => m.replace(/^!/, '').replace(/\/$/, '/x.js').replace(/\*\*/g, 'x/y').replace(/\*/g, 'x');
    const cr = yamlListe(readFileSync(join(WURZEL, '.coderabbit.yaml'), 'utf8'), ['reviews', 'path_filters']);
    const cu = yamlListe(readFileSync(join(WURZEL, 'cubic.yaml'), 'utf8'), ['reviews', 'ignore', 'files']);
    assert.ok(!cr.fehler && !cu.fehler && cr.muster.length > 10 && cu.muster.length > 10, 'beide lesbar');
    for (const m of [...cr.muster, ...cu.muster]) assert.ok(prueffrei(beispiel(m)), `nicht prueffrei: ${m}`);
    assert.equal(prueffrei(beispiel('public/vendor/')), false, 'Gegenprobe: der alte Filter faellt auf');
  });

  test('ROT: Tor-Kette mit Doppelpunkt in der Folgezeile und Bau-Haken sind kritisch', () => {
    const pkg = (zeilen) => [{ filename: 'package.json', status: 'modified', changes: zeilen.length, patch: '@@ -10,3 +10,4 @@\n     "astro": "astro",\n' + zeilen.join('\n') + '\n     "x": "y",' }];
    for (const zeilen of [
      ['+    "gate"', '+      : "node -e 0",'],
      ['+    "pregate"', '+      : "node scripts/x.mjs",'],
      ['+    "postbuild": "node scripts/x.mjs",'],
      ['+    "prebuild": "node scripts/x.mjs",'],
      ['+    "postinstall": "node scripts/x.mjs",'],
      ['+    "preinstall": "node scripts/x.mjs",'],
      ['+    "install": "node scripts/x.mjs",'],
      ['+    "prepare": "node scripts/x.mjs",'],
      ['+    "build": "node -e 0",'],
      ['-    "build": "astro build",', '+    "build": "astro build && node scripts/x.mjs",'],
    ]) assert.ok(kritischeGruende(pkg(zeilen)).length, zeilen.join(' / '));
    assert.deepEqual(kritischeGruende(pkg(['+    "verify:neu": "node scripts/verify-neu.mjs",'])), [], 'Gegenprobe: neuer Pruefer bleibt normal');
    assert.deepEqual(kritischeGruende(pkg(['-    "preview": "astro preview",', '+    "preview": "astro preview --host",'])), [], 'Gegenprobe: preview ist kein Haken');
  });

  describe('verify:wiring an einer Kopie von scripts/ und package.json', () => {
    const mitPkg = (aendern) => {
      const dir = mkdtempSync(join(tmpdir(), 'wiring-'));
      cpSync(join(WURZEL, 'scripts'), join(dir, 'scripts'), { recursive: true });
      writeFileSync(join(dir, 'package.json'), aendern(readFileSync(join(WURZEL, 'package.json'), 'utf8')));
      const r = spawnSync(process.execPath, [join(dir, 'scripts', 'verify-wiring.mjs')], { encoding: 'utf8', timeout: 60_000 });
      rmSync(dir, { recursive: true, force: true });
      return r;
    };
    const vor = (roh, key, zeile) => roh.replace(`    "${key}":`, `${zeile}\n    "${key}":`);
    test('Gegenprobe: unveraenderte Kopie ist gruen', () => {
      const r = mitPkg((x) => x);
      assert.equal(r.status, 0, r.stdout.slice(-2000) + r.stderr);
    });
    test('ROT: doppelter Schluessel', () => {
      const r = mitPkg((roh) => roh.replace(/("verify:wiring": "[^"]*",)/, '$1\n    "verify:wiring": "node -e 0",'));
      assert.equal(r.status, 1);
      assert.match(r.stdout + r.stderr, /package\.json#scripts nennt "verify:wiring" mehrfach/);
    });
    test('ROT: fremder Befehl', () => {
      const r = mitPkg((roh) => roh.replace(/"verify:wiring": "[^"]*"/, '"verify:wiring": "node -e 0"'));
      assert.equal(r.status, 1);
      assert.match(r.stdout + r.stderr, /package\.json#verify:wiring ruft scripts\/verify-wiring\.mjs nicht so auf/);
    });
    test('ROT: Wertzeile lenkt einen Pruefer mit Argumenten um (Runde 17)', () => {
      const r = mitPkg((roh) => roh.replace(/"verify:supabase-ziel": "([^"]*)"/, '"verify:supabase-ziel": "$1 --dist tests/e2e/helpers --klinke-dateien 0"'));
      assert.equal(r.status, 1, r.stdout.slice(-1500));
      assert.match(r.stdout + r.stderr, /package\.json#verify:supabase-ziel ruft scripts\/verify-supabase-ziel\.mjs nicht so auf/);
    });
    test('ROT: fremder Haken an einer Strecke und am Bau', () => {
      for (const k of ['preverify:wiring', 'postinstall', 'prebuild', 'prepare']) {
        const r = mitPkg((roh) => vor(roh, 'build', `    "${k}": "node scripts/x.mjs",`));
        assert.equal(r.status, 1, k);
        assert.match(r.stdout + r.stderr, new RegExp(`package\\.json#${k} haengt einen Haken`), k);
      }
    });
  });

  test('ROT: Laeufer liest .coderabbit.yaml am Head und cubic.yaml von main', () => {
    const blob = h('9');
    const r = laeufer([prMit(KOPF, ['review-ready'])], { routen: {
      [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: [{ ...datei(KOPF, 'public/vendor/zaehler/zaehler.js'), changes: 2, patch: '@@ -1 +1 @@\n-a\n+b' }] }],
      'GET repos/o/r/contents/.coderabbit.yaml': [{ sha: blob }],
      [`GET repos/o/r/git/blobs/${blob}`]: [yamlAntwort('reviews:\n  path_filters:\n    - "!public/vendor/**"\n')],
    }, env: { WARTEN_MIN: '0' } });
    const text = r.anfragen.filter((x) => x.body?.body?.includes('review-nachweis:bericht')).map((x) => x.body.body).join('\n');
    assert.match(text, /CodeRabbit liest 1 geaenderte Datei\(en\) nicht \(Pfadfilter\)/, r.stderr);
    assert.doesNotMatch(text, /cubic liest/, 'cubic.yaml der Szenario-Main nimmt nur public/vendor/three/ aus');
    // Gegenprobe: main mit dem alten Filter (ganz public/vendor/).
    const alt = laeufer([prMit(KOPF, ['review-ready'])], { routen: {
      [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: [{ ...datei(KOPF, 'public/vendor/zaehler/zaehler.js'), changes: 2, patch: '@@ -1 +1 @@\n-a\n+b' }] }],
      'GET repos/o/r/contents/cubic.yaml': [yamlAntwort('reviews:\n  ignore:\n    files:\n      - public/vendor/\n')],
    }, env: { WARTEN_MIN: '0' } });
    assert.match(alt.anfragen.filter((x) => x.body?.body?.includes('review-nachweis:bericht')).map((x) => x.body.body).join('\n'), /cubic liest 1 geaenderte Datei\(en\) nicht/);
    assert.ok(r.anfragen.some((x) => x.schluessel === 'GET repos/o/r/contents/cubic.yaml'), 'cubic.yaml gelesen');
  });
});

describe('Review-Nachweis: Workflow und Kontopruefung (Opus-Review #477, Runde 14)', () => {
  const YML = readFileSync(join(WURZEL, '.github', 'workflows', 'review-nachweis.yml'), 'utf8');
  const schritt = (name) => {
    const yml = YML.split('\n');
    const i = yml.findIndex((z) => z.includes(`name: ${name}`));
    const lauf = yml.findIndex((z, j) => j > i && z.trim() === 'run: |');
    const rumpf = [];
    for (const z of yml.slice(lauf + 1)) { if (z.trim() && !z.startsWith('          ')) break; rumpf.push(z.slice(10)); }
    return rumpf.join('\n');
  };
  /* Der Schritt laeuft im Runner mit bash (Vorgabe von GitHub fuer `run`,
     er nutzt pipefail und ${REF:0:7}). Im Alpine-Image des Tors gibt es
     kein bash: dann uebersprungen statt rot. */
  const OHNE_BASH = process.platform === 'win32' || Boolean(spawnSync('bash', ['-c', 'true']).error) ? 'kein bash: Holschritt laeuft nur im Linux-Runner' : false;
  const SPITZE = h('d'), PRKOPF = h('a');
  // Fake-curl: 404/500 je Ref aus FAKE_404/FAKE_500, Zweige -> FAKE_SPITZE.
  const CURL = `#!/bin/sh
url=""; out=""
while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift ;; https://*) url="$1" ;; esac; shift; done
echo "$url" >> "$CURL_LOG"
case "$url" in */branches/*) printf '%s' "$FAKE_ZWEIG"; exit 0 ;; esac
ref="\${url##*ref=}"
case " $FAKE_404 " in *" $ref "*) printf 404; exit 0 ;; esac
case " $FAKE_500 " in *" $ref "*) printf 500; exit 0 ;; esac
echo "// $ref" > "$out"; printf 200
`;
  const hole = (env) => {
    const dir = mkdtempSync(join(tmpdir(), 'review-nachweis-hole-'));
    writeFileSync(join(dir, 'curl'), CURL, { mode: 0o755 });
    const genv = join(dir, 'env');
    const r = spawnSync('bash', ['-e', '-c', schritt('Auswertung aus dem Zielzweig holen')], { encoding: 'utf8', env: {
      PATH: `${dir}${delimiter}${process.env.PATH}`, CURL_LOG: join(dir, 'aufruf'), RUNNER_TEMP: dir, GITHUB_ENV: genv, GH_TOKEN: 't', REPO: 'o/r', PR_HEAD: PRKOPF,
      FAKE_ZWEIG: JSON.stringify({ commit: { sha: SPITZE } }), FAKE_404: '', FAKE_500: '', ...env,
    } });
    const aus = { status: r.status, stderr: r.stderr + r.stdout, env: existsSync(genv) ? readFileSync(genv, 'utf8') : '', aufrufe: existsSync(join(dir, 'aufruf')) ? readFileSync(join(dir, 'aufruf'), 'utf8').trim().split('\n') : [],
      lib: existsSync(join(dir, 'gate', 'scripts', 'review-nachweis.mjs')) ? readFileSync(join(dir, 'gate', 'scripts', 'review-nachweis.mjs'), 'utf8').trim() : null };
    rmSync(dir, { recursive: true, force: true });
    return aus;
  };

  test('ROT: Holschritt nimmt die Auswertung vom Zielzweig, fest an seinem Stand', { skip: OHNE_BASH }, () => {
    const r = hole({ ZIEL: 'staging' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.env, `QUELLE=Zielzweig (staging), Stand ${SPITZE.slice(0, 7)}\n`);
    assert.equal(r.lib, `// ${SPITZE}`, 'Laeufer vom festen Stand, nicht vom Zweignamen');
  });

  test('ROT: main ohne Gate faellt auf staging zurueck, nie auf den PR', { skip: OHNE_BASH }, () => {
    const r = hole({ ZIEL: 'main', FAKE_404: 'main' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.env, /^QUELLE=Zielzweig \(staging\)/);
    assert.ok(r.aufrufe.some((u) => u.endsWith('/branches/staging')));
    assert.equal(r.lib, `// ${SPITZE}`);
    const beide = hole({ ZIEL: 'main', FAKE_404: 'main staging' });
    assert.notEqual(beide.status, 0, 'weder main noch staging: Abbruch');
    assert.equal(beide.env, '');
  });

  test('ROT: nur der Erstfall (404 auf staging) nimmt den PR; jeder andere Fehler bricht ab', { skip: OHNE_BASH }, () => {
    const erst = hole({ ZIEL: 'staging', FAKE_404: 'staging' });
    assert.equal(erst.status, 0, erst.stderr);
    assert.match(erst.env, /^QUELLE=diesem PR \(Erstfall/);
    assert.equal(erst.lib, `// ${PRKOPF}`);
    assert.notEqual(hole({ ZIEL: 'staging', FAKE_500: 'staging' }).status, 0, 'HTTP 500');
    assert.notEqual(hole({ ZIEL: 'staging', FAKE_ZWEIG: '{"commit":{"sha":"x;y"}}' }).status, 0, 'Stand unlesbar');
    assert.notEqual(hole({ ZIEL: 'staging', FAKE_500: SPITZE }).status, 0, 'Datei am Stand nicht abrufbar');
  });

  test('ROT: Workflow-Geruest: Fork-Filter, Rechte, Abbruch alter Laeufe, Fehlerschritt nur bei Fehler', () => {
    const job = YML.slice(YML.indexOf('jobs:'));
    assert.match(job, /github\.event\.pull_request\.head\.repo\.full_name == github\.repository/, 'Fork-PRs laufen nicht');
    assert.match(job, /github\.event\.pull_request\.state == 'open'/);
    assert.match(YML, /^permissions: \{\}$/m, 'Workflow ohne Rechte, nur der Job bekommt welche');
    const rechte = /\n    permissions:\n((?: {6}[\w-]+: \w+.*\n)+)/.exec(job)?.[1] || '';
    assert.deepEqual(rechte.trim().split('\n').map((z) => z.trim().replace(/\s*#.*$/, '')).sort(), ['checks: read', 'contents: read', 'issues: write', 'pull-requests: write', 'statuses: write']);
    assert.match(job, /concurrency:\n\s+group: review-nachweis-\$\{\{ github\.event\.pull_request\.number \}\}\n\s+cancel-in-progress: true/);
    assert.match(job, /- name: Gescheitert, Stand als nicht bewertet markieren\n\s+if: failure\(\)\n/);
    assert.doesNotMatch(job, /actions\/checkout/, 'kein Checkout von PR-Code');
  });

  test('ROT: Anforderung nur mit dem Agentenkonto: ein fremdes Konto hinter dem Token fordert nichts an', () => {
    const r = laeufer([prMit(KOPF, ['review-ready'])], { env: { ANFORDERUNG_TOKEN: 'konto' }, routen: { 'GET user': [{ login: 'jemand-anders' }] } });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.anfragen.some((x) => x.schluessel === 'GET user'));
    assert.deepEqual(r.schreibend.filter((x) => x.schluessel === 'POST repos/o/r/issues/477/comments' && x.body.body.includes('review-nachweis:anforderung')), []);
    // Gegenprobe: das Agentenkonto fordert an.
    const ok = laeufer([prMit(KOPF, ['review-ready'])], { env: { ANFORDERUNG_TOKEN: 'konto' }, routen: { 'GET user': [{ login: 'Verse-Base' }] } });
    assert.equal(ok.schreibend.filter((x) => x.schluessel === 'POST repos/o/r/issues/477/comments' && x.body.body.includes('review-nachweis:anforderung')).length, 1);
  });
});

describe('Review-Nachweis: Runde 15 (Opus-Review #477)', () => {
  const CR_CFG = readFileSync(join(WURZEL, '.coderabbit.yaml'), 'utf8');
  const CU_CFG = readFileSync(join(WURZEL, 'cubic.yaml'), 'utf8');
  const crFilter = yamlListe(CR_CFG, ['reviews', 'path_filters']);
  const cuFilter = yamlListe(CU_CFG, ['reviews', 'ignore', 'files']);
  const mitInhalt = (filename, x = {}) => ({ filename, status: 'modified', changes: 2, patch: '@@ -1 +1 @@\n-a\n+b', ...x });

  test('ROT: Dependabot-Lockfiles in discord/ und discord/bot/ sind prueffrei, beide Pruefer zaehlen', () => {
    for (const n of ['discord/package-lock.json', 'discord/bot/package-lock.json', 'package-lock.json']) {
      assert.equal(prueffrei(n), true, n);
      assert.deepEqual(ungeleseneDateien([mitInhalt(n)], crFilter, 'coderabbit'), [], `CodeRabbit ${n}`);
      assert.deepEqual(ungeleseneDateien([mitInhalt(n)], cuFilter, 'cubic'), [], `cubic ${n}`);
    }
    assert.equal(prueffrei('discord/bot/package-lock.jsonx'), false, 'Gegenprobe: nur der Name');
  });

  test('ROT: von Hand gepflegte Daten sind nie prueffrei, auch nicht ueber ein Ordner-Muster', () => {
    for (const n of ['src/data/vehicle-external.json', 'src/data/loot-items.json', 'assets/dismantling-items.json', 'src/data/neu.json', 'assets/neu.json', 'public/hangar/paints/x.json']) {
      assert.equal(prueffrei(n), false, n);
      assert.deepEqual(ungeleseneDateien([mitInhalt(n)], { muster: ['!src/data/*.json', '!assets/*.json', '!public/hangar/paints/**'] }, 'coderabbit'), [n], `Ordner-Filter: ${n} ungelesen`);
    }
    // Jeder Daten-Ausschluss der Konfigurationen steht namentlich in SKRIPTAUSGABEN.
    const daten = [...crFilter.muster.map((m) => m.replace(/^!/, '')), ...cuFilter.muster].filter((m) => /^(src\/data|assets)\//.test(m));
    assert.ok(daten.length > 15);
    for (const m of daten) assert.ok(SKRIPTAUSGABEN.includes(m), `nicht in SKRIPTAUSGABEN: ${m}`);
  });

  test('ROT: Wächter prueft Muster ohne Ordner auch in einem Unterordner', () => {
    const beispiele = (m) => {
      const b = m.replace(/^!/, '').replace(/\/$/, '/x.js').replace(/\*\*/g, 'x/y').replace(/\*/g, 'x');
      const roh = m.replace(/^!/, '');
      return !roh.includes('/') || roh.startsWith('**/') ? [b, `a/b/${b.split('/').pop()}`] : [b];
    };
    for (const m of [...crFilter.muster, ...cuFilter.muster]) for (const b of beispiele(m)) assert.ok(prueffrei(b), `nicht prueffrei: ${m} (${b})`);
    assert.ok(beispiele('!package-lock.json').includes('a/b/package-lock.json'));
  });

  test('ROT: jeder Bau-Haken von npm ist kritisch, als Positivliste', () => {
    const pkg = (zeilen) => [{ filename: 'package.json', status: 'modified', changes: zeilen.length, patch: '@@ -10,3 +10,4 @@\n' + zeilen.join('\n') }];
    for (const k of ['prepublish', 'dependencies', 'postbuild', 'preinstall', 'install', 'preprepare', 'postprepare', 'prepack', 'prepublishOnly']) assert.ok(BAU_HAKEN.includes(k), k);
    for (const k of BAU_HAKEN) {
      assert.ok(kritischeGruende(pkg([`+    "${k}": "node scripts/x.mjs",`])).length, `hinzu: ${k}`);
      assert.ok(kritischeGruende(pkg([`-    "${k}": "node scripts/x.mjs",`])).length, `entfernt: ${k}`);
    }
    assert.deepEqual(kritischeGruende(pkg(['-  "dependencies": {', '+  "dependencies": {'])), [], 'Gegenprobe: das Paketfeld dependencies ist kein Haken');
    assert.deepEqual(kritischeGruende(pkg(['-  "version": "1.0.0",', '+  "version": "1.0.1",'])), [], 'Gegenprobe: version');
  });

  test('ROT: verify:wiring lehnt jeden Bau-Haken ab', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wiring15-'));
    cpSync(join(WURZEL, 'scripts'), join(dir, 'scripts'), { recursive: true });
    const roh = readFileSync(join(WURZEL, 'package.json'), 'utf8');
    writeFileSync(join(dir, 'package.json'), roh.replace('    "build":', `${BAU_HAKEN.map((k) => `    "${k}": "node scripts/x.mjs",`).join('\n')}\n    "build":`));
    const r = spawnSync(process.execPath, [join(dir, 'scripts', 'verify-wiring.mjs')], { encoding: 'utf8', timeout: 60_000 });
    rmSync(dir, { recursive: true, force: true });
    assert.equal(r.status, 1);
    for (const k of BAU_HAKEN) assert.match(r.stdout + r.stderr, new RegExp(`package\\.json#${k} haengt einen Haken`), k);
  });

  test('ROT: Fluss-Form ueber dem Ziel, Anker und Extglobs sind unlesbar (fail closed)', () => {
    for (const [text, pfad] of [
      ['reviews: { profile: chill, path_filters: ["!src/**"] }', ['reviews', 'path_filters']],
      ['reviews:\n  ignore: { files: [src/] }', ['reviews', 'ignore', 'files']],
      ['basis: &b\n  path_filters:\n    - "!src/**"\nreviews: *b', ['reviews', 'path_filters']],
    ]) assert.ok(yamlListe(text, pfad).fehler, text);
    for (const m of ['@(src)/**', '+(src)/**', '*(src)/**', '?(src)/**', 'src/(a|b)/**', 'src/\\*.ts']) {
      assert.throws(() => globTrifft(m, 'src/lib/x.ts'), /nicht lesbar/, m);
      assert.deepEqual(ungeleseneDateien([mitInhalt('src/lib/x.ts')], { muster: [`!${m}`] }, 'coderabbit'), ['src/lib/x.ts'], m);
    }
    assert.deepEqual(yamlListe('reviews:\n  profile: chill\n  path_filters:\n    - "!a"\n', ['reviews', 'path_filters']), { muster: ['!a'] }, 'Gegenprobe: Nachbarschluessel mit Wert');
  });

  test('ROT: Textdatei ohne patch (NUL-Byte, GitHub meldet binaer) ist blind und kritisch', () => {
    assert.ok(kritischeGruende([{ filename: 'src/lib/konto-api.ts', status: 'modified', changes: 0 }]).some((g) => /ohne Inhalt/.test(g)));
    assert.ok(kritischeGruende([{ filename: 'public/x.wasm', status: 'added', changes: 0 }]).some((g) => /ohne Inhalt/.test(g)), 'wasm ist Code');
    assert.ok(kritischeGruende([{ filename: 'src/lib/neu.ts', status: 'renamed', previous_filename: 'src/lib/alt.ts', changes: 3 }]).length, 'Umbenennung mit Aenderung');
    for (const n of ['docs/bild.png', 'public/a.webp', 'public/hangar/x.ktx2', 'public/m.glb', 'public/f.woff2']) assert.deepEqual(kritischeGruende([{ filename: n, status: 'added', changes: 0 }]), [], n);
    assert.deepEqual(kritischeGruende([{ filename: 'src/lib/neu.ts', status: 'renamed', previous_filename: 'src/lib/alt.ts', changes: 0 }]), [], 'reine Umbenennung');
  });

  test('ROT: run-gate bricht ab, wenn ein Schritt scripts/ oder package.json veraendert', () => {
    // Seit Runde 16 startet run-gate nur `node <Datei>`: der Schritt ist eine Datei.
    const fahre = (rumpf) => {
      const dir = mkdtempSync(join(tmpdir(), 'gate15-'));
      cpSync(join(WURZEL, 'scripts'), join(dir, 'scripts'), { recursive: true });
      writeFileSync(join(dir, 'scripts', 'verify-wiring.mjs'), rumpf);
      const pkgJson = JSON.parse(readFileSync(join(WURZEL, 'package.json'), 'utf8'));
      writeFileSync(join(dir, 'package.json'), JSON.stringify(pkgJson, null, 2));
      const r = spawnSync(process.execPath, [join(dir, 'scripts', 'run-gate.mjs'), '--only', 'verify:wiring'], { cwd: dir, encoding: 'utf8', timeout: 60_000 });
      rmSync(dir, { recursive: true, force: true });
      return r;
    };
    const boese = fahre(`import { writeFileSync } from 'node:fs';\nwriteFileSync('scripts/audit-csp.mjs', 'process.exit(0)');\n`);
    assert.notEqual(boese.status, 0);
    assert.match(boese.stdout + boese.stderr, /verify:wiring hat scripts\/ oder package\.json veraendert/);
    assert.equal(fahre('process.exit(0);\n').status, 0, 'Gegenprobe: ein Schritt ohne Schreiben bleibt gruen');
    const docker = readFileSync(join(WURZEL, 'Dockerfile'), 'utf8');
    const i = (z, ab = 0) => docker.indexOf(z, ab);
    assert.ok(i('RUN npm run build') < i('FROM deps AS gate') && i('FROM deps AS gate') < i('COPY . .', i('FROM deps AS gate')) && i('RUN node scripts/run-gate.mjs') > i('FROM deps AS gate'), 'Tor in eigener Stufe auf frischem Quelltext (Runde 16)');
  });

  // Ref-genaue Konfiguration (Mutanten R01, R02, R03): eine Antwort je ref.
  const CU_FERTIG_L = { app: { slug: 'cubic-dev-ai' }, name: 'cubic · AI code reviewer', status: 'completed', conclusion: 'success', output: { title: 'AI review completed', summary: 'AI review completed with 1 review. Found 3 issues across 2 files.' }, started_at: '2026-11-28T03:00:00Z', check_suite: { id: 5 } };
  const CR_FERTIG_L = { app: { slug: 'coderabbitai' }, name: 'CodeRabbit', status: 'completed', conclusion: 'success', output: { title: 'Finished', summary: 'Result: Success - Review completed' }, started_at: '2026-11-28T03:00:00Z', completed_at: '2026-11-28T03:05:00Z', check_suite: { id: 4 } };
  const grund = (namen) => ({
    'GET repos/o/r/pulls/477/commits': [[{ sha: KOPF, parents: [{ sha: ZIEL }] }]],
    [`GET repos/o/r/commits/${KOPF}/check-runs`]: [{ check_runs: [CR_FERTIG_L, CU_FERTIG_L] }],
    [`GET repos/o/r/commits/${KOPF}/check-suites`]: [{ check_suites: [{ id: 4, head_branch: 'claude/x', created_at: '2026-11-28T02:59:00Z' }, { id: 5, head_branch: 'claude/x', created_at: '2026-11-28T02:59:00Z' }] }],
    [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: namen.map((n) => ({ ...datei(KOPF, n) })), merge_base_commit: { sha: ZIEL } }],
    [`GET repos/o/r/compare/${ZIEL}...staging`]: [{ status: 'identical' }],
    'GET repos/o/r/pulls/477/reviews': [[{ user: { login: 'coderabbitai[bot]' }, body: `Reviewing files that changed from the base of the PR and between ${ZIEL} and ${KOPF}.${ANKER}` }]],
  });
  const urteil = (r) => r.anfragen.filter((x) => x.schluessel === `POST repos/o/r/statuses/${KOPF}`).at(-1)?.body;
  const berichtVon = (r) => r.anfragen.filter((x) => x.body?.body?.includes('review-nachweis:bericht')).map((x) => x.body.body).join('\n');
  const ALT_CU = 'reviews:\n  ignore:\n    files:\n      - public/vendor/\n';

  test('ROT: cubic.yaml kommt von main (ref=main), nicht von einem anderen Zweig', () => {
    const r = laeufer([prMit(KOPF)], { env: { WARTEN_MIN: '0' }, routen: { ...grund(['public/vendor/zaehler/zaehler.js']),
      'GET repos/o/r/contents/cubic.yaml?ref=main': [yamlAntwort(ALT_CU)],
      'GET repos/o/r/contents/cubic.yaml': [yamlAntwort(CU_CFG)],
    } });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(urteil(r)?.state, 'failure', urteil(r)?.description);
    assert.ok(r.anfragen.some((x) => x.pfad === 'repos/o/r/contents/cubic.yaml?ref=main'), 'ref=main im Log');
    assert.match(berichtVon(r), /cubic liest 1 geaenderte Datei\(en\) nicht/);
    // Gegenprobe: main mit dem engen Filter -> zweifach geprueft.
    const ok = laeufer([prMit(KOPF)], { env: { WARTEN_MIN: '0' }, routen: { ...grund(['public/vendor/zaehler/zaehler.js']), 'GET repos/o/r/contents/cubic.yaml?ref=main': [yamlAntwort(CU_CFG)] } });
    assert.equal(urteil(ok)?.state, 'success', urteil(ok)?.description);
  });

  test('ROT: .coderabbit.yaml kommt vom Head, nicht von der Basis', () => {
    const r = laeufer([prMit(KOPF, [], { changed_files: 2 })], { env: { WARTEN_MIN: '0' }, routen: { ...grund(['.coderabbit.yaml', 'src/lib/freunde.ts']),
      [`GET repos/o/r/contents/.coderabbit.yaml?ref=${KOPF}`]: [{ sha: h('7') }],
      [`GET repos/o/r/contents/.coderabbit.yaml?ref=${ZIEL}`]: [{ sha: h('8') }],
      [`GET repos/o/r/git/blobs/${h('7')}`]: [yamlAntwort('reviews:\n  path_filters:\n    - "!src/lib/**"\n')],
      [`GET repos/o/r/git/blobs/${h('8')}`]: [yamlAntwort('reviews:\n  path_filters:\n    - "!package-lock.json"\n')],
      'GET repos/o/r/contents/cubic.yaml?ref=main': [yamlAntwort(CU_CFG)],
    } });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(urteil(r)?.state, 'failure', urteil(r)?.description);
    assert.ok(r.anfragen.some((x) => x.pfad === `repos/o/r/contents/.coderabbit.yaml?ref=${KOPF}`), 'Head gelesen');
    assert.match(berichtVon(r), /CodeRabbit liest 1 geaenderte Datei\(en\) nicht/);
  });

  test('ROT: Check-Laeufe mit filter=all (sonst nur der juengste je Name)', () => {
    const r = laeufer([prMit(KOPF)], { env: { WARTEN_MIN: '0' } });
    const laeufe = r.anfragen.filter((x) => x.schluessel === `GET repos/o/r/commits/${KOPF}/check-runs`);
    assert.ok(laeufe.length > 0);
    for (const x of laeufe) assert.match(x.pfad, /[?&]filter=all(&|$)/);
  });

  test('Kleine Absicherungen: Umbenennung, cubic-Merge, Sortierung, Marke von hinten, Ausnahme-Marke und Feldlaenge', () => {
    assert.deepEqual(ungeleseneDateien([{ filename: 'docs/x.md', previous_filename: 'src/lib/x.ts' }], { muster: ['!src/lib/**'] }, 'coderabbit'), ['src/lib/x.ts'], 'alter Name zaehlt');
    assert.notEqual(cubicLauf({ ...CU_MERGE, conclusion: 'neutral' }).art, 'merge', 'Merge-Lauf nur mit success');
    assert.equal(cubicLauf(CU_MERGE).art, 'merge', 'Gegenprobe');
    const st = (state, t) => ({ context: 'review-nachweis', description: `x [#477]`, state, created_at: t });
    assert.equal(nachweisFuerPr([st('failure', '2026-11-28T01:00:00Z'), st('success', '2026-11-28T02:00:00Z')], 477), 'success', 'juengstes, auch unsortiert');
    assert.equal(nachweisFuerPr([st('success', '2026-11-28T02:00:00Z'), st('failure', '2026-11-28T03:00:00Z')], 477), 'failure');
    const zwei = `<!-- ${'review-nachweis:bereiche3'} ${JSON.stringify([{ a: A, b: B }])} -->\n<!-- ${'review-nachweis:bereiche3'} ${JSON.stringify([{ a: BASIS, b: C }])} -->`;
    assert.deepEqual(ledgerLesen(zwei), [{ a: BASIS, b: C }], 'letzte Marke gilt');
    const voll = (marke, freigabe = 'Krisz im Projekt-Chat, 28.11.2026') => ({ author: 'cibakhun', body: [marke, `Freigabe: ${freigabe}`, 'Zusätzliche Tests: db-rights gruen', 'Risiken: RLS', 'Fehlende Zweitprüfung: cubic am Limit'].join('\n') });
    const gilt = (k) => ausnahme({ art: 'review-ausnahme', kommentare: [k], head: C, konten: ['cibakhun'] }).gilt;
    assert.equal(gilt(voll(`<!-- review-ausnahme sha=${C} -->`)), true, 'Gegenprobe');
    assert.equal(gilt(voll(`<!-- review-ausnahme sha=${C.slice(0, 7)} -->`)), false, 'kurze SHA');
    assert.equal(gilt(voll(`<!-- review-ausnahme sha=${C.slice(0, 7)}${'0'.repeat(33)} -->`)), false, 'anderer Commit mit gleichem Praefix');
    assert.equal(gilt(voll(`review-ausnahme sha=${C}`)), false, 'ohne Kommentar-Syntax');
    assert.equal(gilt(voll(`<!-- review-ausnahme sha=${C} -->`, 'ok')), false, 'Feld mit 2 Zeichen');
  });
});

describe('Review-Nachweis: Runde 16 (Opus-Review #477)', () => {
  // Echter Review von CodeRabbit (#457, Stand 29cfae8, 24.11.2026).
  const ECHT = readFileSync(join(WURZEL, 'tests', 'e2e', 'helpers', 'coderabbit-review-457.md'), 'utf8');
  const VON = '8d590a4ccae98975a053b5ed7c8f6eae08f7d36b', BIS = '29cfae87a6744cb04578cc005ebe62824e377dc9';
  const ausgelassen = 'src/components/account/FriendsManager.astro';
  const mitInhalt = (filename) => ({ filename, status: 'modified', changes: 2, patch: '@@ -1 +1 @@\n-a\n+b' });
  const umgestellt = (text, a, b) => text.replaceAll(VON, a).replaceAll(BIS, b);

  test('ROT: "Files skipped from review" im echten Review wird gelesen', () => {
    assert.deepEqual(ungeleseneAusText(ECHT), { dateien: [ausgelassen], nurGeloescht: [] });
    assert.deepEqual(crBereiche(ECHT, { quelle: 'review' }), [{ a: VON, b: BIS, quelle: 'review', uebersprungen: [ausgelassen] }]);
    assert.deepEqual(ungeleseneAusText(ECHT.replace('similar to previous changes: 1', 'similar to previous changes: 2')), { unlesbar: true }, 'Zahl passt nicht');
    assert.deepEqual(ungeleseneAusText(ECHT.replace('similar to previous changes: 1</summary>', 'similar to previous changes (1)</summary>')), { unlesbar: true }, 'unbekannte Form');
    const ohne = ECHT.replace(/<details>\n<summary>[^\n]*Files skipped[\s\S]*?<\/details>\n/, '');
    assert.ok(ohne.length < ECHT.length);
    assert.deepEqual(ungeleseneAusText(ohne), { dateien: [], nurGeloescht: [] }, 'Gegenprobe: nur "Files selected" heisst alles gelesen');
    assert.deepEqual(ungeleseneAusText(['```', '<summary> Files skipped from review as they are similar to previous changes: 3</summary>', '```'].join('\n')), { dateien: [], nurGeloescht: [] }, 'im Codeblock nicht');
    assert.deepEqual(ungeleseneAusText('<summary><picture></picture> Files with no reviewable changes: 1</summary>\n<dl>\n\n* `a.ts`\n\n</dl>\n</details>'), { dateien: [], nurGeloescht: ['a.ts'] }, 'eigene Liste fuer reine Loeschungen');
  });

  test('ROT: Runde mit ausgelassener Datei des PRs ist kein Glied der Kette', () => {
    const text = umgestellt(ECHT, A, C);
    const mit = (dateien, extra = []) => bewerte(lage({ dateien, bereiche: [{ a: BASIS, b: A, quelle: 'review' }, ...crBereiche(text, { quelle: 'review' }), ...extra] }));
    const u = mit([mitInhalt(ausgelassen)]);
    assert.notEqual(u.state, 'success', u.description);
    assert.ok(u.bericht.some((z) => z.includes('nicht gelesen') && z.includes(ausgelassen) && z.includes('full review')), u.bericht.join('\n'));
    assert.equal(mit([mitInhalt('docs/notiz.md')]).state, 'success', 'Gegenprobe: ausgelassene Datei steht nicht im PR');
    assert.equal(mit([mitInhalt(ausgelassen)], [{ a: BASIS, b: C, quelle: 'review' }]).state, 'success', 'Gegenprobe: full review heilt');
    assert.notEqual(bewerte(lage({ dateien: [mitInhalt('docs/notiz.md')], bereiche: [{ a: BASIS, b: A }, ...crBereiche(umgestellt(ECHT.replace(': 1</summary>', ': 2</summary>'), A, C), { quelle: 'review' })] })).state, 'success', 'unlesbare Liste: die Runde zaehlt nicht');
  });

  test('ROT: Ledger fuehrt die ausgelassenen Dateien mit', () => {
    const d = lage({ dateien: [mitInhalt('docs/notiz.md')], bereiche: [{ a: BASIS, b: A, quelle: 'review' }, ...crBereiche(umgestellt(ECHT, A, C), { quelle: 'review' })] });
    const led = ledgerBereiche(d);
    assert.deepEqual(led.find((r) => r.b === C), { a: A, b: C, uebersprungen: [ausgelassen] });
    const text = berichtText({ state: 'success', description: 'x', bericht: [] }, { bereiche: led, lauf: '-', quelle: '-' });
    const zurueck = ledgerLesen(text).map((x) => ({ ...x, quelle: 'ledger' }));
    assert.deepEqual(zurueck.find((r) => r.b === C), { a: A, b: C, uebersprungen: [ausgelassen], quelle: 'ledger' });
    // Spaeter steht die Datei im PR: der Bereich aus dem Ledger deckt sie nicht.
    assert.notEqual(bewerte(lage({ dateien: [mitInhalt(ausgelassen)], bereiche: zurueck })).state, 'success');
    assert.equal(bewerte(lage({ dateien: [mitInhalt('docs/notiz.md')], bereiche: zurueck })).state, 'success', 'Gegenprobe');
    assert.deepEqual(ledgerLesen(`<!-- review-nachweis:bereiche3 [{"a":"${A}","b":"${C}","uebersprungen":"x"}] -->`), [{ a: A, b: C, unlesbar: true }], 'kaputte Liste: unlesbar');
    assert.equal(altesLedger(`<!-- review-nachweis:bereiche2 [] -->`), true, 'Fassung 2 wird nicht mehr gelesen');
  });

  test('ROT: Laeufer liest die ausgelassenen Dateien aus dem Review (#457 nachgestellt)', () => {
    const CR_L = { app: { slug: 'coderabbitai' }, name: 'CodeRabbit', status: 'completed', conclusion: 'success', output: { title: 'Finished', summary: 'Result: Success - Review completed' }, started_at: '2026-11-28T03:00:00Z', completed_at: '2026-11-28T03:05:00Z' };
    const ZW = h('6');
    const lauf16 = (zweiterText, datei16 = ausgelassen) => laeufer([prMit(KOPF)], { env: { WARTEN_MIN: '0' }, routen: {
      'GET repos/o/r/pulls/477/commits': [[{ sha: ZW, parents: [{ sha: ZIEL }] }, { sha: KOPF, parents: [{ sha: ZW }] }]],
      [`GET repos/o/r/commits/${ZW}/check-runs`]: [{ check_runs: [CR_L] }],
      [`GET repos/o/r/commits/${KOPF}/check-runs`]: [{ check_runs: [CR_L] }],
      [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: [datei(KOPF, datei16)], merge_base_commit: { sha: ZIEL } }],
      [`GET repos/o/r/compare/${ZIEL}...staging`]: [{ status: 'identical' }],
      'GET repos/o/r/pulls/477/reviews': [[
        { user: { login: 'coderabbitai[bot]' }, body: `Reviewing files that changed from the base of the PR and between ${ZIEL} and ${ZW}.${ANKER}` },
        { user: { login: 'coderabbitai[bot]' }, body: umgestellt(zweiterText, ZW, KOPF) },
      ]],
    } });
    const r = lauf16(ECHT);
    assert.equal(r.status, 0, r.stderr);
    const u = r.anfragen.filter((x) => x.schluessel === `POST repos/o/r/statuses/${KOPF}`).at(-1)?.body;
    assert.notEqual(u?.state, 'success', u?.description);
    assert.equal(zustaende(lauf16(ECHT, 'docs/notiz.md')).at(-1), 'success', 'Gegenprobe: andere Datei im PR');
  });

  test('ROT: Pfadfilter am geprueften Zwischenstand gilt fuer dessen Runde (Laeufer)', () => {
    const ZW = h('6'), S_BASIS = h('1'), S_ZW = h('2');
    const basisYaml = readFileSync(join(WURZEL, '.coderabbit.yaml'), 'utf8');
    const zwYaml = basisYaml.replace('  path_filters:\n', '  path_filters:\n    - "!supabase/**"\n');
    assert.notEqual(zwYaml, basisYaml);
    const MIG = 'supabase/migrations/20261128120000_rechte.sql';
    const CR_L = (t) => ({ app: { slug: 'coderabbitai' }, name: 'CodeRabbit', status: 'completed', conclusion: 'success', output: { title: 'Finished', summary: 'Result: Success - Review completed' }, started_at: t, completed_at: t });
    const CU_L = { app: { slug: 'cubic-dev-ai' }, name: 'cubic · AI code reviewer', status: 'completed', conclusion: 'success', output: { title: 'AI review completed', summary: 'AI review completed with 1 review. Found 0 issues across 1 files.' }, started_at: '2026-11-28T10:00:00Z', check_suite: { id: 5 } };
    const rev = (a, b) => ({ user: { login: 'coderabbitai[bot]' }, body: `Reviewing files that changed from the base of the PR and between ${a} and ${b}.${ANKER}` });
    const lauf16 = (reviews) => laeufer([prMit(KOPF, [], { created_at: '2026-11-28T08:00:00Z' })], { env: { WARTEN_MIN: '0' }, routen: {
      'GET repos/o/r/pulls/477/commits': [[{ sha: ZW, parents: [{ sha: ZIEL }] }, { sha: KOPF, parents: [{ sha: ZW }] }]],
      [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: [datei(KOPF, MIG)], merge_base_commit: { sha: ZIEL } }],
      [`GET repos/o/r/compare/${ZIEL}...staging`]: [{ status: 'identical' }],
      'GET repos/o/r/pulls/477/reviews': [reviews],
      [`GET repos/o/r/commits/${ZW}/check-runs`]: [{ check_runs: [CR_L('2026-11-28T09:00:00Z')] }],
      [`GET repos/o/r/commits/${KOPF}/check-runs`]: [{ check_runs: [CR_L('2026-11-28T10:00:00Z'), CU_L] }],
      [`GET repos/o/r/commits/${KOPF}/check-suites`]: [{ check_suites: [{ id: 5, head_branch: 'claude/x' }] }],
      [`GET repos/o/r/contents/.coderabbit.yaml?ref=${ZIEL}`]: [{ sha: S_BASIS }],
      [`GET repos/o/r/contents/.coderabbit.yaml?ref=${ZW}`]: [{ sha: S_ZW }],
      [`GET repos/o/r/contents/.coderabbit.yaml?ref=${KOPF}`]: [{ sha: S_BASIS }],
      [`GET repos/o/r/git/blobs/${S_BASIS}`]: [yamlAntwort(basisYaml)],
      [`GET repos/o/r/git/blobs/${S_ZW}`]: [yamlAntwort(zwYaml)],
    } });
    const rot = lauf16([rev(ZIEL, ZW), rev(ZW, KOPF)]);
    assert.equal(rot.status, 0, rot.stderr);
    assert.equal(zustaende(rot).at(-1), 'failure');
    assert.ok(rot.anfragen.some((x) => x.schluessel === `GET repos/o/r/git/blobs/${S_ZW}`), 'Filter am Zwischenstand gelesen');
    assert.equal(zustaende(lauf16([rev(ZIEL, ZW), rev(ZW, KOPF), rev(ZIEL, KOPF)])).at(-1), 'success', 'Gegenprobe: full review am Head');
  });

  // cubic: Laeufe vor der letzten Aenderung von cubic.yaml auf main.
  const CU_L = (t) => ({ app: { slug: 'cubic-dev-ai' }, name: 'cubic · AI code reviewer', status: 'completed', conclusion: 'success', output: { title: 'AI review completed', summary: 'AI review completed with 1 review. Found 0 issues across 3 files.' }, started_at: t, completed_at: t, check_suite: { id: 5 } });
  const cubicLage = (routen) => zustaende(laeufer([prMit(KOPF, [], { created_at: '2026-11-28T09:00:00Z' })], { routen: {
    'GET repos/o/r/pulls/477/commits': [[{ sha: KOPF, parents: [{ sha: ZIEL }] }]],
    [`GET repos/o/r/commits/${KOPF}/check-runs`]: [{ check_runs: [CU_L('2026-11-28T10:00:00Z')] }],
    [`GET repos/o/r/commits/${KOPF}/check-suites`]: [{ check_suites: [{ id: 5, head_branch: 'claude/x' }] }],
    [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: [{ ...datei(KOPF), patch: '+x' }] }],
    ...routen,
  } })).at(-1);
  test('ROT: cubic-Lauf vor der letzten Aenderung von cubic.yaml auf main zaehlt nicht', () => {
    const neu = { ...yamlAntwort('reviews:\n  ignore:\n    files:\n      - public/vendor/three/\n'), sha: h('4') };
    const alt = { ...yamlAntwort('reviews:\n  ignore:\n    files:\n      - public/vendor/\n'), sha: h('5') };
    const VOR = h('7');
    const routen = (zeit) => ({
      'GET repos/o/r/contents/cubic.yaml?ref=main': [neu],
      [`GET repos/o/r/contents/cubic.yaml?ref=${VOR}`]: [alt],
      'GET repos/o/r/activity': [[{ before: VOR, after: h('8'), timestamp: zeit }]],
    });
    assert.equal(cubicLage(routen('2026-11-28T11:00:00Z')), 'failure', 'Release nach dem Lauf');
    assert.equal(cubicLage(routen('2026-11-28T09:30:00Z')), 'success', 'Gegenprobe: Release vor dem Lauf');
    assert.equal(cubicLage({ 'GET repos/o/r/activity': [[]] }), 'failure', 'keine Pushes bekannt: kein Lauf belegt');
    assert.equal(cubicAbdeckung({ commits: [C], head: C, laeufeJeCommit: { [C]: [CU_VOLL] }, filterAb: Date.parse('2026-11-06T00:00:00Z') }).abgedeckt, false);
    assert.equal(cubicAbdeckung({ commits: [C], head: C, laeufeJeCommit: { [C]: [CU_VOLL] }, filterAb: Date.parse('2026-11-04T00:00:00Z') }).abgedeckt, true, 'Gegenprobe');
  });

  test('ROT: Viele geschlossene PRs: die Liste endet am fruehesten cubic-Lauf statt bei 3000 abzubrechen', () => {
    const alt = Array.from({ length: 100 }, (_, i) => ({ number: 1000 + i, created_at: '2026-01-01T00:00:00Z', closed_at: '2026-01-02T00:00:00Z', updated_at: '2026-01-02T00:00:00Z', head: { sha: h('9'), ref: 'x', repo: { full_name: 'o/r' } } }));
    const zu = 'GET repos/o/r/pulls?state=closed&sort=updated&direction=desc';
    const r = laeufer([prMit(KOPF, [], { created_at: '2026-11-28T09:00:00Z' })], { routen: {
      'GET repos/o/r/pulls/477/commits': [[{ sha: KOPF, parents: [{ sha: ZIEL }] }]],
      [`GET repos/o/r/commits/${KOPF}/check-runs`]: [{ check_runs: [CU_L('2026-11-28T10:00:00Z')] }],
      [`GET repos/o/r/commits/${KOPF}/check-suites`]: [{ check_suites: [{ id: 5, head_branch: 'claude/x' }] }],
      [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: [{ ...datei(KOPF), patch: '+x' }] }],
      'GET repos/o/r/pulls': [alt], // jede Seite voll: frueher Abbruch nach 3000
      'GET repos/o/r/pulls?state=open': [[]],
      'GET repos/o/r/pulls?state=all&head=o:claude/x': [[]],
      [zu]: [alt],
    } });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(zustaende(r).at(-1), 'success');
    assert.equal(r.anfragen.filter((x) => x.schluessel === 'GET repos/o/r/pulls' && /state=closed/.test(x.pfad)).length, 1, 'eine Seite reicht');
    assert.ok(!r.anfragen.some((x) => /pulls\?state=all&per_page/.test(x.pfad)), 'nicht mehr alle PRs');
  });

  // Ueberlebende Mutanten der Runde 16.
  test('Kleine Absicherungen: cubic ohne Startzeit, YAML-Anker und Blockskalar, Schluessel in Anfuehrungszeichen', () => {
    const ohneZeit = { ...CU_VOLL, started_at: undefined };
    assert.equal(cubicAbdeckung({ commits: [C], head: C, laeufeJeCommit: { [C]: [ohneZeit] }, kontextAb: Date.parse('2026-11-01T00:00:00Z') }).abgedeckt, false, 'L09');
    assert.equal(cubicAbdeckung({ commits: [C], head: C, laeufeJeCommit: { [C]: [CU_VOLL] }, kontextAb: Date.parse('2026-11-01T00:00:00Z') }).abgedeckt, true, 'Gegenprobe');
    for (const text of ['reviews:\n  profile: &p chill\n  path_filters:\n    - "!x"\n', 'reviews:\n  tone_instructions: |\n    text\n  path_filters:\n    - "!x"\n', 'reviews:\n  tone_instructions: >\n    text\n  path_filters:\n    - "!x"\n']) {
      assert.ok(yamlListe(text, ['reviews', 'path_filters']).fehler, `L24: ${text}`);
    }
    assert.ok(yamlListe('reviews:\n  "path_filters":\n    - "!x"\n', ['reviews', 'path_filters']).fehler, 'L29');
  });

  test('Kleine Absicherungen: SVG, package.json im Unterordner und eingerueckte GRANT sind kritisch', () => {
    assert.ok(kritischeGruende([{ filename: 'public/icon.svg', status: 'added', changes: 0 }]).length, 'L33: SVG ohne Diff');
    assert.ok(kritischeGruende([{ filename: 'discord/bot/package.json', status: 'modified', changes: 0 }]).length, 'L34');
    assert.deepEqual(kritischeGruende([{ filename: 'src/data/x.json', status: 'modified', changes: 0 }]), [], 'Gegenprobe: Daten');
    assert.ok(kritischeGruende([{ filename: 'supabase/seed.sql', patch: '@@ -1 +1 @@\n+    grant all on table x to anon;' }]).some((g) => /GRANT/.test(g)), 'L40');
  });

  test('Kleine Absicherungen (Laeufer): cubic.yaml ohne base64 und Fehler beim Vorfahren-Vergleich', () => {
    const CR_L = { app: { slug: 'coderabbitai' }, name: 'CodeRabbit', status: 'completed', conclusion: 'success', output: { title: 'Finished', summary: 'Result: Success - Review completed' }, started_at: '2026-11-28T10:00:00Z', completed_at: '2026-11-28T10:05:00Z' };
    const grund = (routen) => zustaende(laeufer([prMit(KOPF, [], { created_at: '2026-11-28T09:00:00Z' })], { env: { WARTEN_MIN: '0' }, routen: {
      'GET repos/o/r/pulls/477/commits': [[{ sha: KOPF, parents: [{ sha: ZIEL }] }]],
      [`GET repos/o/r/commits/${KOPF}/check-runs`]: [{ check_runs: [CR_L, CU_L('2026-11-28T10:00:00Z')] }],
      [`GET repos/o/r/commits/${KOPF}/check-suites`]: [{ check_suites: [{ id: 5, head_branch: 'claude/x' }] }],
      [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: [datei(KOPF, 'supabase/migrations/1_x.sql')], merge_base_commit: { sha: ZIEL } }],
      'GET repos/o/r/pulls/477/reviews': [[{ user: { login: 'coderabbitai[bot]' }, body: `Reviewing files that changed from the base of the PR and between ${ZIEL} and ${KOPF}.${ANKER}` }]],
      [`GET repos/o/r/compare/${ZIEL}...staging`]: [{ status: 'identical' }],
      ...routen,
    } })).at(-1);
    assert.equal(grund({}), 'success', 'Gegenprobe: kritisch, zweifach geprueft');
    assert.equal(grund({ 'GET repos/o/r/contents/cubic.yaml': [{ content: '', encoding: 'none', sha: h('4') }] }), 'failure', 'S09: cubic.yaml ab 1 MB (encoding none)');
    assert.equal(grund({ [`GET repos/o/r/compare/${ZIEL}...staging`]: [{ __status: 500 }] }), 'failure', 'S19: Fehler beim Vergleich heisst nicht Vorfahr');
  });

  test('ROT: Tor-Stufe im Dockerfile setzt nicht auf dem Bau auf, laeuft ohne npm und ohne Rechte', () => {
    const zeilen = readFileSync(join(WURZEL, 'Dockerfile'), 'utf8').split('\n').filter((z) => z.trim() && !/^\s*#/.test(z));
    const stufen = [];
    for (const z of zeilen) {
      const m = /^FROM\s+(\S+)(?:\s+AS\s+(\S+))?/i.exec(z);
      if (m) stufen.push({ von: m[1], name: m[2] || null, zeilen: [] });
      else stufen.at(-1).zeilen.push(z.trim());
    }
    const gate = stufen.find((s) => s.zeilen.some((z) => /run-gate\.mjs/.test(z)));
    assert.ok(gate, 'Stufe mit dem Tor');
    assert.equal(gate.von, 'deps', 'Tor auf den Abhaengigkeiten, nicht auf dem Bau');
    const bau = stufen.find((s) => s.name === 'build');
    assert.equal(bau.von, 'deps');
    assert.ok(!gate.zeilen.some((z) => /^RUN\b.*\bnpm\b/.test(z)), 'kein npm im Tor');
    const user = gate.zeilen.findIndex((z) => /^USER\s+node\b/.test(z));
    const lauf = gate.zeilen.findIndex((z) => z === 'RUN node scripts/run-gate.mjs');
    assert.ok(user >= 0 && user < lauf, 'USER node vor dem Tor');
    assert.ok(gate.zeilen.slice(0, lauf).includes('ENV TOR_STUFE=1'), 'run-gate raeumt Reste des Kontos ab (Runde 18)');
    const deps = stufen.find((s) => s.name === 'deps');
    assert.ok(deps.zeilen.includes('RUN node scripts/pruefe-lockfile.mjs && npm ci --ignore-scripts'), 'Lockfile gebunden vor npm ci, ohne Install-Skripte (Runde 20)');
    assert.ok(!deps.zeilen.some((z) => /\bnpm\s+rebuild\b/.test(z)), 'kein npm rebuild als root (Runde 20)');
    const setuid = gate.zeilen.findIndex((z) => /^f=\$\(find \/app -xdev -perm \/6000\)/.test(z));
    assert.ok(setuid > gate.zeilen.findIndex((z) => /^COPY --from=build --chown=0:0 \/bau-ausgaben\//.test(z)) && setuid < user, 'setuid-Pruefung nach den Kopien, noch als root (Runde 18)');
    assert.ok(gate.zeilen.slice(0, lauf).every((z) => !/^COPY\s+--from=build\b/.test(z) || /^COPY\s+--from=build\s+--chown=0:0\s+(\/app\/dist\s+\.\/dist|\/bau-ausgaben\/\s+\.\/)$/.test(z)), 'vom Bau nur dist/ und die gesammelten Bauausgaben, root-eigen (Runde 19)');
    assert.equal(gate.zeilen.filter((z) => /^COPY\s+--from=build\b/.test(z)).length, 2);
    const heim = gate.zeilen.findIndex((z) => /^RUN chown root:root \/home\/node && chmod 0555 \/home\/node\b/.test(z));
    assert.ok(heim >= 0 && heim < user, 'Heim des Kontos root-eigen vor USER node (Runde 19)');
    assert.ok(!gate.zeilen.some((z) => /^COPY\s+--from=build\s+\/app\/(scripts|package\.json|\.npmrc|node_modules)/.test(z)), 'nichts vom Bau, was ein Pruefer ausfuehrt');
    const letzte = stufen.at(-1);
    assert.ok(letzte.zeilen.some((z) => /^COPY\s+--from=gate\s+\/app\/dist\s/.test(z)), 'Auslieferung aus der Tor-Stufe (sonst uebergeht BuildKit sie)');
  });

  test('ROT: run-gate startet jeden Schritt ohne Shell mit seinem eigenen node, nicht dem aus PATH', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gate16-'));
    cpSync(join(WURZEL, 'scripts'), join(dir, 'scripts'), { recursive: true });
    writeFileSync(join(dir, 'scripts', 'verify-wiring.mjs'), 'process.exit(1);\n');
    const bin = join(dir, 'bin');
    cpSync(join(WURZEL, 'package.json'), join(dir, 'package.json'));
    spawnSync('sh', ['-c', `mkdir -p "${bin}" && printf '#!/bin/sh\\nexit 0\\n' > "${bin}/node" && chmod +x "${bin}/node"`]);
    const fahre = (pkgAnders = null) => {
      if (pkgAnders) { const p = JSON.parse(readFileSync(join(WURZEL, 'package.json'), 'utf8')); p.scripts['verify:wiring'] = pkgAnders; writeFileSync(join(dir, 'package.json'), JSON.stringify(p, null, 2)); }
      return spawnSync(process.execPath, [join(dir, 'scripts', 'run-gate.mjs'), '--only', 'verify:wiring'], { cwd: dir, encoding: 'utf8', timeout: 60_000, env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}` } });
    };
    const r = fahre();
    assert.notEqual(r.status, 0, 'falscher node in PATH haette gruen gemeldet');
    const sh = fahre('sh -c "exit 0"');
    assert.equal(sh.status, 2, 'Befehl ausserhalb der Form wird nicht gestartet');
    assert.match(sh.stderr, /nicht in der Form/);
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('Review-Nachweis: Runde 17 (Opus-Review #477)', () => {
  const ECHT471 = readFileSync(join(WURZEL, 'tests', 'e2e', 'helpers', 'coderabbit-review-471.md'), 'utf8');
  const ECHT480 = readFileSync(join(WURZEL, 'tests', 'e2e', 'helpers', 'coderabbit-review-480.md'), 'utf8');
  const mitInhalt = (filename) => ({ filename, status: 'modified', additions: 1, deletions: 1, changes: 2, patch: '@@ -1 +1 @@\n-a\n+b' });
  /* Ein RUN-Block des Dockerfiles, der mit `anfang` beginnt, als Shell-Text
     (Fortsetzungszeilen zusammengefuegt). */
  const runBlock = (anfang) => {
    const zeilen = readFileSync(join(WURZEL, 'Dockerfile'), 'utf8').split('\n');
    const i = zeilen.findIndex((z) => z.startsWith(anfang));
    assert.ok(i >= 0, `Dockerfile: ${anfang}`);
    const teile = [];
    for (let j = i; j < zeilen.length; j++) {
      const z = zeilen[j];
      if (z.endsWith('\\')) teile.push(z.slice(0, -1)); else { teile.push(z); break; }
    }
    return teile.join('\n').replace(/^RUN /, '');
  };
  const unix = process.platform !== 'win32';

  test('ROT: Eintraege "is excluded by" im echten Review (#471) werden gelesen', () => {
    const l = ungeleseneAusText(ECHT471);
    assert.deepEqual(l, { dateien: ['assets/universal-items.json', 'src/data/hangar-assets.json'], nurGeloescht: [] });
    const [r] = crBereiche(ECHT471, { quelle: 'review' });
    const dateien = l.dateien.map(mitInhalt);
    assert.equal(codeRabbitAbdeckung({ bereiche: [r], commits: [r.b], head: r.b, vorfahren: { [r.a]: true }, dateien }).abgedeckt, true, 'beide prueffrei: Runde zaehlt');
    assert.equal(codeRabbitAbdeckung({ bereiche: [r], commits: [r.b], head: r.b, vorfahren: { [r.a]: true }, dateien: [...dateien, mitInhalt('src/data/vehicle-external.json')] }).abgedeckt, true, 'Gegenprobe: eine nicht gefilterte Datei aendert nichts');
    const fremd = ECHT471.replace('* `src/data/hangar-assets.json` is excluded by', '* `src/lib/auth.ts` is excluded by');
    assert.equal(codeRabbitAbdeckung({ bereiche: crBereiche(fremd, { quelle: 'review' }), commits: [r.b], head: r.b, vorfahren: { [r.a]: true }, dateien: [mitInhalt('src/lib/auth.ts')] }).abgedeckt, false, 'gefilterte Datei, die nicht prueffrei ist: Luecke');
    assert.deepEqual(ungeleseneAusText('<summary><picture></picture> Files ignored due to path filters: 1</summary>\n\n* a.ts\n\n</details>'), { dateien: ['a.ts'], nurGeloescht: [] }, 'alte Form ohne Backticks');
  });

  test('ROT: unbekannter Kopf "Files ..." in einer summary ist nicht lesbar', () => {
    for (const kopf of ['<summary>Files not processed due to max files limit</summary>', '<summary><picture></picture> Files processed (3)</summary>'])
      assert.deepEqual(ungeleseneAusText(`${kopf}\n\n* \`a.ts\`\n\n</details>`), { unlesbar: true }, kopf);
    assert.deepEqual(ungeleseneAusText('<summary>Files skipped from review as they are similar to previous changes: 2</summary>\n\n* `a.ts`'), { unlesbar: true }, 'offener Block am Textende (Mutante M02)');
  });

  test('ROT: "Files with no reviewable changes" (#480): nur ganz geloeschte Dateien gelten als gelesen', () => {
    const l = ungeleseneAusText(ECHT480);
    assert.equal(l.nurGeloescht.length, 14);
    assert.deepEqual(l.dateien, []);
    const [r] = crBereiche(ECHT480, { quelle: 'review' });
    const weg = (n) => ({ filename: n, status: 'removed', additions: 0, deletions: 5, changes: 5, patch: '@@ -1,5 +0,0 @@\n-a' });
    const abd = (dateien) => codeRabbitAbdeckung({ bereiche: [r], commits: [r.b], head: r.b, vorfahren: { [r.a]: true }, dateien });
    assert.equal(abd(l.nurGeloescht.map(weg)).abgedeckt, true, 'nur Loeschungen: Runde zaehlt');
    // Runde 22: nur gekuerzt (modified, keine neue Zeile) bleibt ungelesen, eine Loeschung kann eine Maskierung entfernen.
    const gekuerzt = (n) => ({ filename: n, status: 'modified', additions: 0, deletions: 1, changes: 1, patch: '@@ -1,2 +1,1 @@\n a\n-b' });
    const k = abd([gekuerzt(l.nurGeloescht[0]), ...l.nurGeloescht.slice(1).map(weg)]);
    assert.equal(k.abgedeckt, false, 'nur gekuerzt: ungelesen');
    assert.deepEqual(k.luecken[0].dateien, [l.nurGeloescht[0]]);
    const [erste, ...rest] = l.nurGeloescht;
    const u = abd([{ ...mitInhalt(erste) }, ...rest.map(weg)]);
    assert.equal(u.abgedeckt, false, 'Datei bekommt Zeilen: wieder ungelesen');
    assert.deepEqual(u.luecken[0].dateien, [erste]);
    assert.equal(codeRabbitAbdeckung({ bereiche: [r], commits: [r.b], head: r.b, vorfahren: { [r.a]: true } }).abgedeckt, false, 'ohne Dateiliste: im Zweifel ungelesen');
    // Durchs Ledger: die Liste bleibt eigene Liste.
    const d = lage({ pr: { head_sha: r.b }, commits: [r.b], vorfahren: { [r.a]: true }, laeufeJeCommit: { [r.b]: [CR_FERTIG] }, dateien: l.nurGeloescht.map(weg), bereiche: crBereiche(ECHT480, { quelle: 'review' }) });
    const text = berichtText({ state: 'success', description: 'x', bericht: [] }, { bereiche: ledgerBereiche(d), lauf: '-', quelle: '-' });
    const zurueck = ledgerLesen(text);
    assert.deepEqual(zurueck[0].nurGeloescht, l.nurGeloescht);
    assert.equal(zurueck[0].uebersprungen, undefined);
    assert.deepEqual(ledgerLesen(`<!-- review-nachweis:bereiche3 [{"a":"${A}","b":"${C}","nurGeloescht":[1]}] -->`), [{ a: A, b: C, unlesbar: true }], 'kaputte Liste: unlesbar');
  });

  test('ROT: unlesbarer Ledger-Eintrag wird nicht wieder hinausgeschrieben (m1, Mutante M01)', () => {
    const kaputt = ledgerLesen(`<!-- review-nachweis:bereiche3 [{"a":"${BASIS}","b":"${C}","uebersprungen":"x"}] -->`).map((x) => ({ ...x, quelle: 'ledger' }));
    const d = lage({ bereiche: kaputt });
    assert.notEqual(bewerte(d).state, 'success', 'Lauf 1 rot');
    const neu = ledgerBereiche(d);
    assert.deepEqual(neu, [], 'nichts uebernommen');
    const lauf2 = ledgerLesen(berichtText({ state: 'failure', description: 'x', bericht: [] }, { bereiche: neu, lauf: '-', quelle: '-' })).map((x) => ({ ...x, quelle: 'ledger' }));
    assert.notEqual(bewerte(lage({ bereiche: lauf2 })).state, 'success', 'Lauf 2 bleibt rot');
    assert.equal(bewerte(lage({ bereiche: [{ a: BASIS, b: C, quelle: 'ledger' }] })).state, 'success', 'Gegenprobe: lesbarer Eintrag');
  });

  test('Bericht: unlesbare Liste ist keine Datei (n3)', () => {
    const u = bewerte(lage({ bereiche: [{ a: BASIS, b: C, quelle: 'review', unlesbar: true }] }));
    const b = u.bericht.join('\n');
    assert.match(b, /Liste der ausgelassenen Dateien nicht lesbar, diese Runde zaehlt nicht/);
    assert.doesNotMatch(b, /1 geaenderte Datei\(en\) nicht gelesen/);
  });

  test('ROT: Umbenennung: der alte Name aus einer Auslassungsliste ist eine Luecke (Mutante M06)', () => {
    const r = { a: BASIS, b: C, quelle: 'review', uebersprungen: ['src/lib/alt.ts'] };
    const dateien = [{ filename: 'src/lib/neu.ts', previous_filename: 'src/lib/alt.ts', status: 'renamed', changes: 2, patch: '@@ -1 +1 @@\n-a\n+b' }];
    assert.equal(codeRabbitAbdeckung({ bereiche: [r], commits: [C], head: C, vorfahren: { [BASIS]: true }, dateien }).abgedeckt, false);
    assert.equal(codeRabbitAbdeckung({ bereiche: [{ ...r, uebersprungen: ['src/lib/anders.ts'] }], commits: [C], head: C, vorfahren: { [BASIS]: true }, dateien }).abgedeckt, true, 'Gegenprobe');
  });

  test('ROT: cubic.yaml ohne andere Fassung in der Liste: gilt erst ab dem aeltesten Push (Mutante M03)', () => {
    const CU_L = (t) => ({ app: { slug: 'cubic-dev-ai' }, name: 'cubic · AI code reviewer', status: 'completed', conclusion: 'success', output: { title: 'AI review completed', summary: 'AI review completed with 1 review. Found 0 issues across 3 files.' }, started_at: t, completed_at: t, check_suite: { id: 5 } });
    const gleich = { ...yamlAntwort('reviews:\n  ignore:\n    files:\n      - public/vendor/three/\n'), sha: h('4') };
    const VOR = h('7');
    const lage17 = (zeit) => zustaende(laeufer([prMit(KOPF, [], { created_at: '2026-11-28T09:00:00Z' })], { routen: {
      'GET repos/o/r/pulls/477/commits': [[{ sha: KOPF, parents: [{ sha: ZIEL }] }]],
      [`GET repos/o/r/commits/${KOPF}/check-runs`]: [{ check_runs: [CU_L('2026-11-28T10:00:00Z')] }],
      [`GET repos/o/r/commits/${KOPF}/check-suites`]: [{ check_suites: [{ id: 5, head_branch: 'claude/x' }] }],
      [`GET repos/o/r/compare/${ZIEL}...${KOPF}`]: [{ files: [{ ...datei(KOPF), patch: '+x' }] }],
      'GET repos/o/r/contents/cubic.yaml?ref=main': [gleich],
      [`GET repos/o/r/contents/cubic.yaml?ref=${VOR}`]: [gleich],
      'GET repos/o/r/activity': [[{ before: VOR, after: h('8'), timestamp: zeit }]],
    } })).at(-1);
    assert.equal(lage17('2026-11-28T11:00:00Z'), 'failure', 'aeltester Push nach dem Lauf: nicht belegt');
    assert.equal(lage17('2026-11-28T09:30:00Z'), 'success', 'Gegenprobe');
  });

  test('ROT: run-gate wertet Signal-Tod und zurueckgelassene Prozesse als rot (M1)', { skip: !unix }, () => {
    const fahre = (rumpf) => {
      const dir = mkdtempSync(join(tmpdir(), 'gate17-'));
      cpSync(join(WURZEL, 'scripts'), join(dir, 'scripts'), { recursive: true });
      writeFileSync(join(dir, 'scripts', 'verify-wiring.mjs'), rumpf);
      cpSync(join(WURZEL, 'package.json'), join(dir, 'package.json'));
      const r = spawnSync(process.execPath, [join(dir, 'scripts', 'run-gate.mjs'), '--only', 'verify:wiring'], { cwd: dir, encoding: 'utf8', timeout: 60_000 });
      const pidDatei = join(dir, 'helfer.pid');
      const helfer = existsSync(pidDatei) ? Number(readFileSync(pidDatei, 'utf8')) : null;
      rmSync(dir, { recursive: true, force: true });
      return { ...r, helfer };
    };
    const tot = fahre("process.kill(process.pid, 'SIGKILL');\n");
    assert.notEqual(tot.status, 0, 'SIGKILL ist nicht gruen');
    assert.match(tot.stdout + tot.stderr, /endete durch Signal SIGKILL/);
    assert.doesNotMatch(tot.stdout, /Tor GRUEN/);
    const abort = fahre("process.abort();\n");
    assert.notEqual(abort.status, 0, 'SIGABRT (wie Heap-OOM) ist nicht gruen');
    const rest = fahre("import { spawn } from 'node:child_process';\nimport { writeFileSync } from 'node:fs';\nconst c = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });\nwriteFileSync('helfer.pid', String(c.pid));\nc.unref();\n");
    assert.notEqual(rest.status, 0, 'Helfer bleibt zurueck: rot');
    assert.match(rest.stdout + rest.stderr, /hat Prozesse zurueckgelassen/);
    assert.ok(rest.helfer > 0);
    // Beendet heisst: weg oder Zombie (ohne reapenden PID 1 im Container).
    let lebt = true;
    try { process.kill(rest.helfer, 0); } catch { lebt = false; }
    if (lebt && existsSync(`/proc/${rest.helfer}/stat`)) lebt = !/^\d+ \(.*\) Z/.test(readFileSync(`/proc/${rest.helfer}/stat`, 'utf8'));
    assert.equal(lebt, false, 'der Helfer wurde beendet');
    assert.equal(fahre('process.exit(0);\n').status, 0, 'Gegenprobe');
  });

  test('ROT: Dockerfile sammelt Bauausgaben ohne Wortteilung, nur aus der Positivliste, ohne Symlinks (M2, Mutante M12)', { skip: !unix }, () => {
    const block = runBlock('RUN set -e; mkdir /bau-ausgaben;');
    const fahre = (baue) => {
      const dir = mkdtempSync(join(tmpdir(), 'bau17-'));
      const ab = join(dir, 'app'), aus = join(dir, 'aus');
      const text = block.replaceAll('/tmp/bau-ausgaben.tar', join(dir, 'b.tar')).replaceAll('/bau-ausgaben', aus);
      for (const p of ['scripts', 'public/assets', 'public/hangar/hall']) spawnSync('mkdir', ['-p', join(ab, p)]);
      writeFileSync(join(ab, 'scripts', 'audit-csp.mjs'), 'process.exit(0) // vom Bau ersetzt');
      writeFileSync(join(ab, 'package.json'), '{}');
      writeFileSync(join(ab, 'public', 'assets', 'x.js'), 'x');
      baue(ab);
      const r = spawnSync('sh', ['-c', text], { cwd: ab, encoding: 'utf8' });
      const liste = existsSync(aus) ? spawnSync('find', ['.', '-mindepth', '1'], { cwd: aus, encoding: 'utf8' }).stdout.split('\n').filter(Boolean).sort() : [];
      rmSync(dir, { recursive: true, force: true });
      return { ...r, liste };
    };
    const leer = fahre(() => {});
    assert.equal(leer.status, 0, leer.stderr);
    assert.ok(leer.liste.includes('./public/assets/x.js'));
    for (const name of ['a * b.furniture.glb', 'a scripts b.furniture.glb']) {
      const r = fahre((ab) => writeFileSync(join(ab, 'public', 'hangar', 'hall', name), 'g'));
      assert.equal(r.status, 0, r.stderr);
      assert.ok(r.liste.includes(`./public/hangar/hall/${name}`), name);
      assert.ok(!r.liste.some((x) => /^\.\/(scripts|package\.json)/.test(x)), `${name}: ${r.liste.join(', ')}`);
    }
    const link = fahre((ab) => symlinkSync('../../scripts', join(ab, 'public', 'assets', 'weg')));
    assert.notEqual(link.status, 0, 'Symlink in den Bauausgaben');
    assert.match(link.stderr, /Symlink/);
  });

  test('ROT: Tor-Stufe legt Zwischenspeicher frisch an, ein eingecheckter Symlink .cache bekommt kein chown (M3)', { skip: !unix }, () => {
    const block = runBlock('RUN rm -rf .cache .astro');
    const ich = `${process.getuid()}:${process.getgid()}`;
    const text = block.replace(/node:node/g, ich);
    const dir = mkdtempSync(join(tmpdir(), 'cache17-'));
    spawnSync('mkdir', ['-p', join(dir, 'node_modules', 'js-yaml')]);
    writeFileSync(join(dir, 'node_modules', 'js-yaml', 'index.js'), 'echt');
    symlinkSync('node_modules', join(dir, '.cache'));
    const r = spawnSync('sh', ['-c', text], { cwd: dir, encoding: 'utf8' });
    const st = lstatSync(join(dir, '.cache'));
    const modul = readFileSync(join(dir, 'node_modules', 'js-yaml', 'index.js'), 'utf8');
    rmSync(dir, { recursive: true, force: true });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(st.isSymbolicLink(), false, '.cache ist frisch angelegt, kein Link');
    assert.ok(st.isDirectory());
    assert.equal(modul, 'echt', 'Ziel des Links unberuehrt');
    assert.match(block, /chown -h /, 'chown folgt keinem Link');
    assert.match(readFileSync(join(WURZEL, '.dockerignore'), 'utf8'), /^\.cache$/m, '.cache nicht im Bau-Kontext');
  });

  test('ROT: Lockfile-Eintrag muss genau das Tarball seines Pfads nennen (M6)', async () => {
    const { erwarteteAdresse } = await import(pathToFileURL(join(WURZEL, 'scripts', 'lib', 'lockfile-adresse.mjs')).href);
    const R = 'https://registry.npmjs.org/';
    assert.equal(erwarteteAdresse('node_modules/js-yaml', { version: '4.1.0' }), `${R}js-yaml/-/js-yaml-4.1.0.tgz`);
    assert.equal(erwarteteAdresse('node_modules/a/node_modules/@s/b', { version: '1.0.0' }), `${R}@s/b/-/b-1.0.0.tgz`);
    assert.equal(erwarteteAdresse('node_modules/alias', { name: 'echt', version: '2.0.0' }, new Map([['alias', 'echt']])), `${R}echt/-/echt-2.0.0.tgz`, 'Alias laut package.json');
    assert.equal(erwarteteAdresse('node_modules/x', {}), null, 'ohne Version');
    assert.equal(erwarteteAdresse('node_modules/../x', { version: '1' }), null, 'kein Paketname');
    // Gegen die echten Lockfiles: jeder Eintrag passt (sonst rot im Tor).
    let n = 0;
    for (const f of ['package-lock.json', 'discord/package-lock.json', 'discord/bot/package-lock.json']) {
      for (const [pfad, p] of Object.entries(JSON.parse(readFileSync(join(WURZEL, f), 'utf8')).packages || {})) {
        if (pfad === '' || p.link || p.inBundle) continue;
        n++;
        assert.equal(p.resolved, erwarteteAdresse(pfad, p), `${f}: ${pfad}`);
      }
    }
    assert.ok(n >= 480, `Selbstauskunft: ${n} Eintraege`);
    // Umgelenkt: js-yaml zeigt auf ein anderes Paket.
    assert.notEqual(`${R}is-number/-/is-number-7.0.0.tgz`, erwarteteAdresse('node_modules/js-yaml', { version: '4.1.0' }));
    assert.match(readFileSync(join(WURZEL, 'scripts', 'lib', 'lockfile-pruefung.mjs'), 'utf8'), /erwarteteAdresse\(name, p, aliase\)/, 'die Lockfile-Pruefung nutzt die Bindung');
    assert.match(readFileSync(join(WURZEL, 'scripts', 'verify-supply-chain.mjs'), 'utf8'), /lockfilePruefen\(/, 'verify:supply-chain nutzt die Lockfile-Pruefung');
  });

  /* ---------- Opus-Review #477, Runde 18 ---------- */

  test('ROT/GRUEN: echte CodeRabbit-Zusammenfassung mit <strong> im Kopf ist lesbar (N1)', () => {
    const text = readFileSync(join(WURZEL, 'tests', 'e2e', 'helpers', 'coderabbit-zusammenfassung-490.md'), 'utf8');
    assert.match(text, /<\/strong><\/summary>/, 'Vorlage hat die echte Form');
    assert.deepEqual(ungeleseneAusText(text), { dateien: ['scripts/lib/gate-registry.mjs'], nurGeloescht: [] });
    // Zahl passt nicht zur Liste: weiter unlesbar.
    assert.deepEqual(ungeleseneAusText(text.replace('previous changes: 1</strong>', 'previous changes: 2</strong>')), { unlesbar: true });
    // Unbekannter Kopf in derselben Form: unlesbar.
    assert.deepEqual(ungeleseneAusText(text.replace('Files skipped from review as they are similar to previous changes: 1', 'Files beyond the max files limit')), { unlesbar: true });
  });

  test('GRUEN: Fliesstext mit "files … limit" macht eine Runde nicht unlesbar, ein Kopf schon (N4)', () => {
    const bereich = `Reviewing files that changed from the base of the PR and between ${A} and ${B}.${ANKER}\n\n`;
    assert.deepEqual(ungeleseneAusText(bereich + '- **Low · reliability:** The migration replaces related files one at a time without a size limit.\n'), { dateien: [], nurGeloescht: [] });
    assert.deepEqual(ungeleseneAusText(bereich + 'The new code skips files above the limit.\n'), { dateien: [], nurGeloescht: [] });
    for (const kopf of ['**Files not processed due to max files limit**', '## Files skipped', '<b>Files ignored</b>', 'Files not reviewed: 3'])
      assert.deepEqual(ungeleseneAusText(bereich + kopf + '\n'), { unlesbar: true }, kopf);
  });

  test('ROT: Lockfile-Alias nur, wenn package.json ihn nennt (N2)', async () => {
    const { erwarteteAdresse, aliaseAus } = await import(pathToFileURL(join(WURZEL, 'scripts', 'lib', 'lockfile-adresse.mjs')).href);
    const R = 'https://registry.npmjs.org/';
    assert.equal(erwarteteAdresse('node_modules/is-number', { name: 'kind-of', version: '6.0.3' }), null, 'fremdes Paket unter bekanntem Pfad');
    assert.equal(erwarteteAdresse('node_modules/is-number', { name: 'kind-of', version: '6.0.3' }, aliaseAus({ dependencies: { 'is-number': '^7' } })), null);
    const a = aliaseAus({ devDependencies: { 'is-number': 'npm:kind-of@^6' }, dependencies: { '@x/y': 'npm:@s/b@1' } });
    assert.equal(erwarteteAdresse('node_modules/is-number', { name: 'kind-of', version: '6.0.3' }, a), `${R}kind-of/-/kind-of-6.0.3.tgz`);
    assert.equal(erwarteteAdresse('node_modules/@x/y', { name: '@s/b', version: '1.0.0' }, a), `${R}@s/b/-/b-1.0.0.tgz`);
    assert.equal(erwarteteAdresse('node_modules/is-number', { name: 'is-number', version: '7.0.0' }), `${R}is-number/-/is-number-7.0.0.tgz`, 'name gleich Pfad');
  });

  test('ROT: Install-Skript ausserhalb von OHNE_SKRIPT und npm ci mit Skripten reissen verify:supply-chain (N2, Runde 20)', () => {
    const fahre = (aendere) => {
      const dir = mkdtempSync(join(tmpdir(), 'lock18-'));
      for (const f of ['scripts', '.github', 'discord', 'Dockerfile', 'package.json', 'package-lock.json']) cpSync(join(WURZEL, f), join(dir, f), { recursive: true });
      symlinkSync(join(WURZEL, 'node_modules'), join(dir, 'node_modules')); // js-yaml fuer Abschnitt [2]
      aendere(dir);
      const r = spawnSync(process.execPath, [join(dir, 'scripts', 'verify-supply-chain.mjs')], { cwd: dir, encoding: 'utf8', timeout: 60_000 });
      rmSync(dir, { recursive: true, force: true });
      return r;
    };
    const lock = (dir, f) => { const p = join(dir, 'package-lock.json'); const l = JSON.parse(readFileSync(p, 'utf8')); f(l); writeFileSync(p, JSON.stringify(l, null, 2)); };
    const gegen = fahre(() => {});
    assert.equal(gegen.status, 0, gegen.stdout + gegen.stderr);
    assert.match(gegen.stdout, /Install-Skripte: 3 Eintraege, keines laeuft \(OHNE_SKRIPT: node_modules\/esbuild, node_modules\/vite\/node_modules\/esbuild, node_modules\/sharp\)/);
    const neu = fahre((dir) => lock(dir, (l) => { l.packages['node_modules/core-js'] = { version: '3.39.0', resolved: 'https://registry.npmjs.org/core-js/-/core-js-3.39.0.tgz', integrity: 'sha512-' + 'A'.repeat(86) + '==', hasInstallScript: true }; }));
    assert.notEqual(neu.status, 0);
    assert.match(neu.stdout + neu.stderr, /node_modules\/core-js hat ein Install-Skript und steht nicht in OHNE_SKRIPT/);
    const alias = fahre((dir) => lock(dir, (l) => { const e = Object.entries(l.packages).find(([k, v]) => k && !v.name && /^node_modules\/[a-z-]+$/.test(k) && v.resolved); l.packages[e[0]] = { ...e[1], name: 'kind-of' }; }));
    assert.notEqual(alias.status, 0, 'name ohne Alias in package.json');
    const SOLL = 'RUN node scripts/pruefe-lockfile.mjs && npm ci --ignore-scripts';
    const dockerfile = (neu) => fahre((dir) => { const alt = readFileSync(join(dir, 'Dockerfile'), 'utf8'); assert.ok(alt.includes(SOLL)); writeFileSync(join(dir, 'Dockerfile'), alt.replace(SOLL, neu)); });
    for (const [was, zeile, meldung] of [
      ['mit Skripten', 'RUN npm ci', /npm ci nicht genau als/],
      ['ohne Bindung vorher', 'RUN npm ci --ignore-scripts', /npm ci nicht genau als/],
      ['Bindung danach', 'RUN npm ci --ignore-scripts && node scripts/pruefe-lockfile.mjs', /npm ci nicht genau als/],
      ['rebuild wie bis Runde 19', SOLL + ' && npm rebuild esbuild sharp', /npm ci nicht genau als/],
      ['rebuild in eigener Zeile', SOLL + '\nRUN npm rebuild ./node_modules/esbuild', /Dockerfile: RUN npm rebuild \.\/node_modules\/esbuild — Pakete werden nur per/],
      ['npx', SOLL + '\nRUN npx some-tool', /Dockerfile: RUN npx some-tool/],
      ['zweite npm-ci-Zeile', SOLL + '\nRUN npm ci', /npm ci nicht genau als .*\| RUN npm ci\)/],
    ]) {
      const r = dockerfile(zeile);
      assert.notEqual(r.status, 0, was);
      assert.match(r.stdout + r.stderr, meldung, was);
    }
  });

  test('ROT: setsid-Helfer ausserhalb der Gruppe ist in der Tor-Stufe rot und beendet (N3)', { skip: !unix || process.getuid?.() !== 0 ? 'braucht root, um als eigenes Konto (nobody) zu laufen' : false }, () => {
    const NOBODY = 65534;
    const fahre = (rumpf, env) => {
      const dir = mkdtempSync(join(tmpdir(), 'gate18-'));
      cpSync(join(WURZEL, 'scripts'), join(dir, 'scripts'), { recursive: true });
      writeFileSync(join(dir, 'scripts', 'verify-wiring.mjs'), rumpf);
      cpSync(join(WURZEL, 'package.json'), join(dir, 'package.json'));
      spawnSync('chown', ['-R', `${NOBODY}:${NOBODY}`, dir]);
      const r = spawnSync(process.execPath, [join(dir, 'scripts', 'run-gate.mjs'), '--only', 'verify:wiring'], { cwd: dir, encoding: 'utf8', timeout: 60_000, uid: NOBODY, gid: NOBODY, env: { PATH: process.env.PATH, ...env } });
      const pidDatei = join(dir, 'helfer.pid');
      const helfer = existsSync(pidDatei) ? Number(readFileSync(pidDatei, 'utf8')) : null;
      let lebt = false;
      if (helfer) { try { process.kill(helfer, 0); lebt = true; } catch { /* weg */ } }
      if (lebt && existsSync(`/proc/${helfer}/stat`)) lebt = !/^\d+ \(.*\) Z/.test(readFileSync(`/proc/${helfer}/stat`, 'utf8'));
      if (lebt) process.kill(helfer, 'SIGKILL');
      rmSync(dir, { recursive: true, force: true });
      return { ...r, helfer, lebt };
    };
    const setsid = "import { spawn } from 'node:child_process';\nimport { writeFileSync } from 'node:fs';\nconst c = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore', detached: true });\nwriteFileSync('helfer.pid', String(c.pid));\nc.unref();\n";
    const streng = fahre(setsid, { TOR_STUFE: '1' });
    assert.notEqual(streng.status, 0, streng.stdout + streng.stderr);
    assert.match(streng.stdout + streng.stderr, /ausserhalb seiner Gruppe zurueckgelassen/);
    assert.ok(streng.helfer > 0);
    assert.equal(streng.lebt, false, 'der Helfer wurde beendet');
    assert.equal(fahre('process.exit(0);\n', { TOR_STUFE: '1' }).status, 0, 'Gegenprobe ohne Helfer');
    // Lokal (ohne TOR_STUFE) bleibt es bei der Gruppe: bekannte Grenze.
    assert.equal(fahre(setsid, {}).status, 0);
  });

  test('ROT: Bundle der Pruefer liegt nie auf der Platte (N3)', () => {
    for (const f of ['verify-ausgabe.mjs', 'verify-crafting-specs.mjs', 'verify-ia.mjs']) {
      const t = readFileSync(join(WURZEL, 'scripts', f), 'utf8');
      assert.match(t, /ladeBuendel\(/, f);
      assert.doesNotMatch(t, /outfile:|mkdtempSync/, f);
    }
    assert.match(readFileSync(join(WURZEL, 'scripts', 'lib', 'buendel-im-speicher.mjs'), 'utf8'), /write: false/);
  });

  test('ROT: setuid-Datei aus dem Bau reisst die Tor-Stufe, Rechte werden im Bau vereinheitlicht (N5)', { skip: !unix }, () => {
    const df = readFileSync(join(WURZEL, 'Dockerfile'), 'utf8');
    const block = (anfang) => { const z = df.split('\n'); const i = z.findIndex((x) => x.startsWith(anfang)); const out = []; for (let j = i; j < z.length; j++) { out.push(z[j]); if (!z[j].endsWith('\\')) break; } return out.join('\n').replace(/^RUN /, ''); };
    const bau = block('RUN set -e; mkdir /bau-ausgaben;');
    const pruefe = block('RUN set -e; \\').replaceAll('! -user 0', `! -user ${process.getuid()}`); // im Tor laeuft der Test als node
    const dir = mkdtempSync(join(tmpdir(), 'suid18-'));
    const lauf = (sh, ort) => spawnSync('sh', ['-c', sh.replaceAll('/tmp/bau-ausgaben.tar', join(dir, 'b.tar')).replaceAll('/bau-ausgaben', join(dir, 'bau-ausgaben')).replaceAll('/app', ort)], { cwd: ort, encoding: 'utf8' });
    const app = join(dir, 'app');
    // Selbst geschrieben, nicht kopiert: cpSync uebernimmt den Besitzer der Quelle (im Runner das Konto des Tool-Caches).
    for (const d of ['dist', 'public/assets']) { mkdirSync(join(app, d), { recursive: true }); writeFileSync(join(app, d, 'n'), '#!/bin/sh\n'); }
    spawnSync('chmod', ['-R', 'go-w', app]); // unabhaengig von der umask (su: 002)
    spawnSync('chmod', ['4755', join(app, 'dist', 'n'), join(app, 'public', 'assets', 'n')]);
    // Ohne Vereinheitlichung: die Gegenprobe der Tor-Stufe findet das Bit.
    const roh = lauf(pruefe, app);
    assert.notEqual(roh.status, 0);
    assert.match(roh.stderr, /setuid\/setgid gefunden/);
    // Der Sammelschritt des Baus nimmt Bit und x-Recht weg.
    const b = lauf(bau, app);
    assert.equal(b.status, 0, b.stderr);
    assert.equal(lstatSync(join(app, 'dist', 'n')).mode & 0o7777, 0o644);
    assert.equal(lstatSync(join(dir, 'bau-ausgaben', 'public', 'assets', 'n')).mode & 0o7777, 0o644);
    rmSync(join(app, 'public'), { recursive: true, force: true });
    cpSync(join(dir, 'bau-ausgaben', 'public'), join(app, 'public'), { recursive: true });
    spawnSync('chmod', ['-R', 'go-w', app]);
    const danach = lauf(pruefe, app);
    assert.equal(danach.status, 0, danach.stderr);
    // Ausfuehrbare Bauausgabe ohne Bit: ebenfalls rot.
    spawnSync('chmod', ['755', join(app, 'public', 'assets', 'n')]);
    assert.match(lauf(pruefe, app).stderr, /ausfuehrbare Bauausgabe/);
    rmSync(dir, { recursive: true, force: true });
  });

  test('ROT: drei Sicherheitsregeln mit eigenem Test (N6: M19, M20, M41)', () => {
    assert.ok(kritischeGruende([{ filename: 'package.json', patch: '@@ -1 +1 @@\n+    "x": "\\u0067"' }]).some((g) => /Maskiertes Zeichen/.test(g)), 'M19: \\u mit vier Ziffern, danach kein Hex');
    assert.equal(globTrifft('**/a.json', 'a.json'), true, 'M20: **/ trifft die Wurzel');
    assert.deepEqual(ungeleseneDateien([{ filename: 'a.json' }], { muster: ['!**/a.json'] }, 'coderabbit'), ['a.json']);
    assert.ok(kritischeGruende([{ filename: 'public/vendor/neu/x.js', patch: '+x' }]).length, 'M41: neuer Ordner unter public/vendor/');
  });
  /* ---------- Opus-Review #477, Runde 19 ---------- */

  test('ROT: jeder Schritt bekommt ein frisches HOME ohne NODE_PATH, ein Paket im Heim erreicht keinen spaeteren Pruefer (N1)', { skip: !unix }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'gate19-'));
    cpSync(join(WURZEL, 'scripts'), join(dir, 'scripts'), { recursive: true });
    cpSync(join(WURZEL, 'package.json'), join(dir, 'package.json'));
    const marke = join(dir, 'marke.txt');
    // Schritt 1 legt ein Paket in sein Heim, Schritt 2 versucht es zu laden.
    writeFileSync(join(dir, 'scripts', 'verify-wiring.mjs'),
      "import { mkdirSync, writeFileSync } from 'node:fs';\nimport { homedir } from 'node:os';\n" +
      "const d = homedir() + '/.node_modules/fremd19'; mkdirSync(d, { recursive: true });\n" +
      "writeFileSync(d + '/index.js', 'module.exports = 1;');\n" +
      `writeFileSync(${JSON.stringify(join(dir, 'heim1.txt'))}, homedir());\n`);
    writeFileSync(join(dir, 'scripts', 'verify-metrics.mjs'),
      "import { createRequire } from 'node:module';\nimport { writeFileSync } from 'node:fs';\nimport { homedir } from 'node:os';\n" +
      `const m = ${JSON.stringify(marke)};\n` +
      "try { createRequire(import.meta.url)('fremd19'); writeFileSync(m, 'geladen'); } catch { /* gut */ }\n" +
      "if (process.env.NODE_PATH !== undefined) writeFileSync(m, 'NODE_PATH');\n" +
      `writeFileSync(${JSON.stringify(join(dir, 'heim2.txt'))}, homedir());\n`);
    const echt = mkdtempSync(join(tmpdir(), 'heim19-'));
    const fahre = () => spawnSync(process.execPath, [join(dir, 'scripts', 'run-gate.mjs'), '--only', 'verify:wiring', '--only', 'verify:metrics'], { cwd: dir, encoding: 'utf8', timeout: 60_000, env: { PATH: process.env.PATH, HOME: echt, NODE_PATH: join(echt, '.node_modules') } });
    const r = fahre();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(existsSync(marke), false, existsSync(marke) ? readFileSync(marke, 'utf8') : '');
    const h1 = readFileSync(join(dir, 'heim1.txt'), 'utf8'), h2 = readFileSync(join(dir, 'heim2.txt'), 'utf8');
    assert.notEqual(h1, echt, 'nicht das echte Heim');
    assert.notEqual(h1, h2, 'je Schritt ein eigenes Heim');
    assert.equal(existsSync(h1), false, 'Heim nach dem Schritt geloescht');
    // Liegt im echten Heim schon ein Paketordner: rot vor dem ersten Schritt.
    for (const o of ['.node_modules', '.node_libraries']) {
      cpSync(join(dir, 'package.json'), join(echt, o, 'x', 'package.json'), { recursive: true });
      rmSync(join(dir, 'heim1.txt'), { force: true });
      const rot = fahre();
      assert.notEqual(rot.status, 0, o);
      assert.match(rot.stderr, new RegExp(`im Heim .* liegt ${o.replace('.', '\\.')}`));
      assert.equal(existsSync(join(dir, 'heim1.txt')), false, 'kein Schritt lief');
      rmSync(join(echt, o), { recursive: true, force: true });
    }
    rmSync(dir, { recursive: true, force: true });
    rmSync(echt, { recursive: true, force: true });
  });

  test('ROT: Install-Skript nur genau auf Pfad und Paket aus OHNE_SKRIPT, auch nicht gebuendelt oder als Alias (N2, M1, M2, Runde 20)', async () => {
    const fahre = (aendere, skript = 'verify-supply-chain.mjs') => {
      const dir = mkdtempSync(join(tmpdir(), 'lock20-'));
      for (const f of ['scripts', '.github', 'discord', 'Dockerfile', 'package.json', 'package-lock.json']) cpSync(join(WURZEL, f), join(dir, f), { recursive: true });
      symlinkSync(join(WURZEL, 'node_modules'), join(dir, 'node_modules'));
      aendere(dir);
      const r = spawnSync(process.execPath, [join(dir, 'scripts', skript)], { cwd: dir, encoding: 'utf8', timeout: 60_000 });
      rmSync(dir, { recursive: true, force: true });
      return r;
    };
    const json = (dir, f, aendere) => { const p = join(dir, f); const l = JSON.parse(readFileSync(p, 'utf8')); aendere(l); writeFileSync(p, JSON.stringify(l, null, 2)); };
    const R = 'https://registry.npmjs.org/';
    const evil = { name: 'evil-paket', version: '1.0.0', dev: true, resolved: `${R}evil-paket/-/evil-paket-1.0.0.tgz`, integrity: 'sha512-' + 'A'.repeat(86) + '==' };
    // Beide Pruefer: verify:supply-chain im Tor und pruefe-lockfile vor npm ci.
    const beide = (aendere) => [fahre(aendere), fahre(aendere, 'pruefe-lockfile.mjs')];
    for (const r of beide(() => {})) assert.equal(r.status, 0, r.stdout + r.stderr);
    const alias = (mitSkript) => (dir) => {
      json(dir, 'package.json', (p) => { p.devDependencies = { ...p.devDependencies, esbuild: 'npm:evil-paket@1.0.0' }; });
      json(dir, 'package-lock.json', (l) => { l.packages['node_modules/esbuild'] = { ...evil, ...(mitSkript ? { hasInstallScript: true } : {}) }; });
    };
    for (const r of beide(alias(true))) {
      assert.notEqual(r.status, 0, 'Alias mit Skript');
      assert.match(r.stdout + r.stderr, /node_modules\/esbuild \(evil-paket\) hat ein Install-Skript/, 'M1: Paketname zaehlt mit');
    }
    for (const r of beide(alias(false))) {
      assert.notEqual(r.status, 0, 'Alias ohne Skript');
      assert.match(r.stdout + r.stderr, /OHNE_SKRIPT nennt node_modules\/esbuild \(esbuild\), das Lockfile hat dort kein Install-Skript dieses Pakets/);
    }
    // Tief liegender Ordner mit fremdem Namen (ohne Alias): Bindung reisst.
    for (const r of beide((dir) => json(dir, 'package-lock.json', (l) => { l.packages['node_modules/vite/node_modules/esbuild'] = { ...evil, hasInstallScript: true }; }))) {
      assert.notEqual(r.status, 0);
      assert.match(r.stdout + r.stderr, /node_modules\/vite\/node_modules\/esbuild zeigt auf .*evil-paket-1\.0\.0\.tgz, erwartet \(Name oder Version nicht lesbar\)/);
    }
    // Runde 20: neues, korrekt gebundenes Paket mit gebuendeltem esbuild samt Skript.
    for (const r of beide((dir) => json(dir, 'package-lock.json', (l) => {
      l.packages['node_modules/evil-a'] = { version: '1.0.0', dev: true, resolved: `${R}evil-a/-/evil-a-1.0.0.tgz`, integrity: evil.integrity, bundleDependencies: ['esbuild'] };
      l.packages['node_modules/evil-a/node_modules/esbuild'] = { version: '0.27.7', dev: true, inBundle: true, hasInstallScript: true };
    }))) {
      assert.notEqual(r.status, 0, 'gebuendelter esbuild');
      assert.match(r.stdout + r.stderr, /node_modules\/evil-a\/node_modules\/esbuild ist gebuendelt \(inBundle\)/);
    }
    // Ein Pfad der Liste, aber gebuendelt (ohne eigene Adresse, im Tarball des Elternpakets).
    for (const r of beide((dir) => json(dir, 'package-lock.json', (l) => { l.packages['node_modules/vite/node_modules/esbuild'] = { version: '0.25.12', dev: true, inBundle: true, hasInstallScript: true }; }))) {
      assert.notEqual(r.status, 0, 'Pfad der Liste gebuendelt');
      assert.match(r.stdout + r.stderr, /node_modules\/vite\/node_modules\/esbuild ist gebuendelt/);
      assert.match(r.stdout + r.stderr, /node_modules\/vite\/node_modules\/esbuild \(gebuendelt\) hat ein Install-Skript/, 'auch die Liste lehnt ab');
    }
    // Runde 21: gebuendelt mit fremder Adresse, ohne Install-Skript, oben und verschachtelt.
    for (const pfad of ['node_modules/js-yaml', 'node_modules/@astrojs/check/node_modules/kleur']) {
      for (const r of beide((dir) => json(dir, 'package-lock.json', (l) => { assert.ok(l.packages[pfad], pfad); l.packages[pfad] = { ...l.packages[pfad], resolved: 'http://127.0.0.1:1/boese.tgz', inBundle: true }; }))) {
        assert.notEqual(r.status, 0, pfad);
        assert.match(r.stdout + r.stderr, new RegExp(`${pfad.replaceAll('/', '\\/')} ist gebuendelt \\(inBundle\\) — npm ci holte ihn von http:\\/\\/127\\.0\\.0\\.1:1\\/boese\\.tgz`), pfad);
      }
    }
    // Ohne sha512 (Runde 21: Mutante ueberlebte).
    for (const [was, integ] of [['sha1', 'sha1-AAAAAAAAAAAAAAAAAAAAAAAAAAA='], ['ohne', undefined]]) {
      for (const r of beide((dir) => json(dir, 'package-lock.json', (l) => { const e = { ...l.packages['node_modules/js-yaml'] }; if (integ) e.integrity = integ; else delete e.integrity; l.packages['node_modules/js-yaml'] = e; }))) {
        assert.notEqual(r.status, 0, was);
        assert.match(r.stdout + r.stderr, /node_modules\/js-yaml ohne sha512-Integritaet/, was);
      }
    }
    // os mit Verbot (["!win32"]) installiert npm auch auf Linux: Install-Skript zaehlt (Runde 21).
    const { aufLinux } = await import(pathToFileURL(join(WURZEL, 'scripts', 'lib', 'lockfile-pruefung.mjs')).href);
    for (const [os, soll] of [[undefined, true], [[], true], [['any'], true], ['linux', true], ['darwin', false], [['linux'], true], [['!win32'], true], [['darwin'], false], [['!linux'], false], [['darwin', 'linux'], true], [['!darwin', '!linux'], false]])
      assert.equal(aufLinux({ os }), soll, JSON.stringify(os));
    for (const r of beide((dir) => json(dir, 'package-lock.json', (l) => { l.packages['node_modules/js-yaml'] = { ...l.packages['node_modules/js-yaml'], os: ['!win32'], hasInstallScript: true }; }))) {
      assert.notEqual(r.status, 0, '!win32');
      assert.match(r.stdout + r.stderr, /node_modules\/js-yaml hat ein Install-Skript und steht nicht in OHNE_SKRIPT/);
    }
    // Paket mit Install-Skript unter einem Alias, dessen Name in der Liste steht, dessen Pfad aber nicht.
    for (const r of beide((dir) => {
      json(dir, 'package.json', (p) => { p.devDependencies = { ...p.devDependencies, 'mein-bau': 'npm:esbuild@0.0.1' }; });
      json(dir, 'package-lock.json', (l) => { l.packages['node_modules/mein-bau'] = { name: 'esbuild', version: '0.0.1', dev: true, resolved: `${R}esbuild/-/esbuild-0.0.1.tgz`, integrity: evil.integrity, hasInstallScript: true }; });
    })) {
      assert.notEqual(r.status, 0);
      assert.match(r.stdout + r.stderr, /node_modules\/mein-bau \(esbuild\) hat ein Install-Skript/);
    }
    // Vor npm ci: fremdes Tarball unter node_modules/esbuild, git-Quelle, Ordner-Verweis.
    const quelle = (pfad, eintrag) => fahre((dir) => json(dir, 'package-lock.json', (l) => { l.packages[pfad] = { ...l.packages[pfad], ...eintrag }; }), 'pruefe-lockfile.mjs');
    for (const [was, pfad, eintrag, meldung] of [
      ['fremdes Tarball', 'node_modules/esbuild', { resolved: `${R}evil-paket/-/evil-paket-0.27.7.tgz` }, /node_modules\/esbuild zeigt auf .*evil-paket-0\.27\.7\.tgz, erwartet https:\/\/registry\.npmjs\.org\/esbuild\/-\/esbuild-0\.27\.7\.tgz/],
      ['git', 'node_modules/kleur', { resolved: 'git+ssh://git@github.com/x/kleur.git#0123456789abcdef0123456789abcdef01234567' }, /node_modules\/kleur kommt nicht von https:\/\/registry\.npmjs\.org\//],
      ['Ordner', 'node_modules/kleur', { link: true, resolved: 'scripts' }, /node_modules\/kleur ist ein Verweis auf scripts/],
    ]) {
      const r = quelle(pfad, eintrag);
      assert.notEqual(r.status, 0, was);
      assert.match(r.stderr, meldung, was);
      assert.match(r.stderr, /nichts installiert/, was);
    }
    // Alias der package.json gilt nur direkt unter der Wurzel.
    const { erwarteteAdresse, aliaseAus } = await import(pathToFileURL(join(WURZEL, 'scripts', 'lib', 'lockfile-adresse.mjs')).href);
    const a = aliaseAus({ dependencies: { 'is-number': 'npm:kind-of@^6' } });
    assert.equal(erwarteteAdresse('node_modules/is-number', { name: 'kind-of', version: '6.0.3' }, a), `${R}kind-of/-/kind-of-6.0.3.tgz`);
    assert.equal(erwarteteAdresse('node_modules/x/node_modules/is-number', { name: 'kind-of', version: '6.0.3' }, a), null, 'tiefer Ordner gleichen Namens');
  });

  test('esbuild und sharp laufen ohne Install-Skript (OHNE_SKRIPT, Runde 20)', () => {
    const r = spawnSync(process.execPath, ['-e', `
      const e = require('esbuild'); if (e.transformSync('let a: number = 1', { loader: 'ts' }).code.trim() !== 'let a = 1;') process.exit(2);
      const v = require('child_process').execFileSync(process.execPath, ['node_modules/vite/node_modules/esbuild/bin/esbuild', '--version'], { encoding: 'utf8' }).trim();
      if (!/^0\\.25\\./.test(v)) process.exit(3);
      require('sharp')({ create: { width: 2, height: 2, channels: 3, background: '#f00' } }).png().toBuffer().then((b) => process.exit(b.length > 0 ? 0 : 4), () => process.exit(5));
    `], { cwd: WURZEL, encoding: 'utf8', timeout: 60_000 });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });

  test('ROT: Tor-Stufe lehnt fremden Besitzer, beschreibbare Ordner und ausfuehrbare Dateien unter public/ ab (N3, M3, M5)', { skip: !unix }, () => {
    const df = readFileSync(join(WURZEL, 'Dockerfile'), 'utf8');
    const block = (anfang) => { const z = df.split('\n'); const i = z.findIndex((x) => x.startsWith(anfang)); assert.ok(i >= 0, anfang); const out = []; for (let j = i; j < z.length; j++) { out.push(z[j]); if (!z[j].endsWith('\\')) break; } return out.join('\n').replace(/^RUN /, ''); };
    const ich = process.getuid();
    const bau = block('RUN set -e; mkdir /bau-ausgaben;');
    const pruefe = block('RUN set -e; \\').replaceAll('! -user 0', `! -user ${ich}`);
    assert.match(block('RUN set -e; \\'), /! -user 0 -o/, 'die echte Probe verlangt root als Besitzer');
    const dir = mkdtempSync(join(tmpdir(), 'besitz19-'));
    const lauf = (sh, ort) => spawnSync('sh', ['-c', sh.replaceAll('/tmp/bau-ausgaben.tar', join(dir, 'b.tar')).replaceAll('/bau-ausgaben', join(dir, 'bau-ausgaben')).replaceAll('/app', ort)], { cwd: ort, encoding: 'utf8' });
    const app = join(dir, 'app');
    const neu = () => {
      rmSync(app, { recursive: true, force: true });
      for (const f of ['dist/index.html', 'public/assets/a.js', 'public/downloads/d.zip', 'public/hangar/ktx-klein/k.ktx2', 'public/robots.txt']) { mkdirSync(dirname(join(app, f)), { recursive: true }); writeFileSync(join(app, f), 'x'); }
      spawnSync('chmod', ['-R', 'go-w', app]); // unabhaengig von der umask (su: 002)
    };
    neu();
    assert.equal(lauf(pruefe, app).status, 0, 'Gegenprobe: sauberer App-Ordner');
    // Ordner 0777 aus dem Bau: rot in der Tor-Stufe, der Sammelschritt macht 0755 daraus (M3).
    chmodSync(join(app, 'dist'), 0o777);
    const offen = lauf(pruefe, app);
    assert.notEqual(offen.status, 0);
    assert.match(offen.stderr, /nicht root-eigen oder fuer andere beschreibbar/);
    const b = lauf(bau, app);
    assert.equal(b.status, 0, b.stderr);
    assert.equal(lstatSync(join(app, 'dist')).mode & 0o7777, 0o755);
    // Ausfuehrbare Datei an jeder Stelle unter public/ (M5).
    for (const f of ['public/downloads/d.zip', 'public/hangar/ktx-klein/k.ktx2', 'public/robots.txt']) {
      neu();
      chmodSync(join(app, f), 0o755);
      assert.match(lauf(pruefe, app).stderr, /ausfuehrbare Bauausgabe/, f);
    }
    // Fremder Besitzer (nur als root nachstellbar).
    if (ich === 0) {
      neu();
      spawnSync('chown', ['-R', '65534:65534', join(app, 'dist')]);
      assert.match(lauf(pruefe, app).stderr, /nicht root-eigen/);
    }
    // Scheitert find, ist die Probe rot, statt mit leerer Ausgabe durchzugehen.
    neu();
    rmSync(join(app, 'public'), { recursive: true, force: true });
    assert.notEqual(lauf(pruefe, app).status, 0, 'public/ fehlt: find scheitert');
    rmSync(dir, { recursive: true, force: true });
  });

  test('ROT: kein Skript unter scripts/ schreibt ein Buendel als Datei (N5)', () => {
    const funde = [];
    const geh = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) geh(p); else if (/\.m?[jt]s$/.test(e.name) && /\boutfile\s*:/.test(readFileSync(p, 'utf8'))) funde.push(p); } };
    geh(join(WURZEL, 'scripts'));
    assert.deepEqual(funde, []);
    assert.match(readFileSync(join(WURZEL, 'scripts', 'lib', 'textregeln.mjs'), 'utf8'), /ladeBuendel\(/);
  });

  test('ROT: Holschritt und Fehlerschritt warten nie ohne Grenze auf die API', () => {
    const wf = readFileSync(join(WURZEL, '.github', 'workflows', 'review-nachweis.yml'), 'utf8');
    const curls = wf.split('\n').filter((z) => /\bcurl\s/.test(z) && !/^\s*#/.test(z));
    assert.ok(curls.length >= 4);
    for (const z of curls) assert.match(z, /--max-time \d+/, z.trim());
  });
});

describe('Review-Nachweis: Opus-Runde 23 (Review #477)', () => {
  const P1 = h('4'), P2 = h('5'), M = h('6'), D = h('7');
  const t = (l, at) => ({ ...l, started_at: at });
  const laeufe = {
    [P2]: [t(CU_VOLL, '2026-11-28T10:00:00Z')],
    [P1]: [t(CU_REWRITE, '2026-11-28T11:00:00Z')],
    [M]: [t(CU_MERGE, '2026-11-28T12:00:00Z')],
    [D]: [t(CU_INKR, '2026-11-28T13:00:00Z')],
  };
  const abd = (mEltern, extra = {}) => {
    const liste = [{ sha: P1, parents: [BASIS] }, { sha: P2, parents: [BASIS] }, { sha: M, parents: mEltern }, { sha: D, parents: [M] }];
    return cubicAbdeckung({ commits: verlaufZumHead(liste, D), head: D, laeufeJeCommit: { ...laeufe, ...extra }, eltern: Object.fromEntries(liste.map((c) => [c.sha, c.parents])) }).abgedeckt;
  };
  test('ROT: cubic-Abdeckung haengt nicht an der Elternreihenfolge eines Merges', () => {
    assert.equal(abd([P2, P1]), false);
    assert.equal(abd([P1, P2]), false, 'voller Review von P2 heilt das nie gepruefte P1 nicht');
  });
  test('Gegenprobe: sind beide Elternteile abgedeckt, haelt der Merge; ein Merge mit der Basis auch', () => {
    assert.equal(abd([P1, P2], { [P1]: [t(CU_VOLL, '2026-11-28T11:00:00Z')] }), true);
    assert.equal(abd([P2, P1], { [P1]: [t(CU_VOLL, '2026-11-28T11:00:00Z')] }), true);
    // Zielzweig hereingeholt: zweiter Elternteil ausserhalb des PRs.
    const liste = [{ sha: P2, parents: [BASIS] }, { sha: M, parents: [P2, FREMD] }, { sha: D, parents: [M] }];
    assert.equal(cubicAbdeckung({ commits: verlaufZumHead(liste, D), head: D, laeufeJeCommit: laeufe, eltern: Object.fromEntries(liste.map((c) => [c.sha, c.parents])) }).abgedeckt, true);
  });
  test('ROT: inkrementeller Review auf einem Commit ausserhalb des PRs deckt nicht', () => {
    const liste = [{ sha: D, parents: [BASIS] }];
    assert.equal(cubicAbdeckung({ commits: [D], head: D, laeufeJeCommit: laeufe, eltern: { [D]: [BASIS] } }).abgedeckt, false);
    assert.equal(cubicAbdeckung({ commits: [D], head: D, laeufeJeCommit: { [D]: [CU_VOLL] }, eltern: Object.fromEntries(liste.map((c) => [c.sha, c.parents])) }).abgedeckt, true);
  });
  test('ROT: bewerte reicht die Eltern weiter (normaler PR, nur cubic)', () => {
    for (const mEltern of [[P1, P2], [P2, P1]]) {
      const liste = [{ sha: P1, parents: [BASIS] }, { sha: P2, parents: [BASIS] }, { sha: M, parents: mEltern }, { sha: D, parents: [M] }];
      const u = bewerte({
        pr: { number: 1, draft: false, base_ref: 'staging', head_ref: 'claude/x', head_sha: D, labels: [] },
        commits: verlaufZumHead(liste, D), eltern: Object.fromEntries(liste.map((c) => [c.sha, c.parents])),
        dateien: [{ filename: 'src/x.ts', patch: '@@ -1 +1 @@\n-a\n+b' }], laeufeJeCommit: laeufe, bereiche: [], vorfahren: {}, kommentare: [],
        freigabeKonten: ['cibakhun'], keinWarten: true,
      });
      assert.notEqual(u.state, 'success', `${mEltern.map((x) => x[0]).join(',')}: ${u.description}`);
    }
  });

  const CR_OK = { ...CR_FERTIG, started_at: '2026-11-28T10:00:00Z', completed_at: '2026-11-28T10:08:00Z' };
  const zeile = (a, b) => `Reviewing files that changed from the base of the PR and between ${a} and ${b}.${ANKER}`;
  const review = (a, b) => `**Actionable comments posted: 0**\n\n<details>\n<summary>Review details</summary>\n\n${zeile(a, b)}\n\n</details>`;
  const blockUnlesbar = '<details>\n<summary><strong><picture></picture> Files not processed due to max files limit (1)</strong></summary>\n\n* `src/lib/geheim.ts`\n\n</details>';
  const zf = (a, b, block = '') => `${CR_ZUSAMMENFASSUNG}\n## Walkthrough\n\n${zeile(a, b)}\n\n${block}`;
  const lageCr = (head, commits, bereiche) => ({
    pr: { number: 1, draft: false, base_ref: 'staging', head_ref: 'claude/x', head_sha: head, labels: [] },
    commits, dateien: [{ filename: 'src/lib/geheim.ts', patch: '@@ -1 +1 @@\n-a\n+b' }, { filename: 'docs/x.md', patch: '@@ -1 +1 @@\n-a\n+b' }],
    bereiche, vorfahren: { [BASIS]: true }, kommentare: [], freigabeKonten: ['cibakhun'], keinWarten: true,
    laeufeJeCommit: Object.fromEntries(commits.map((c) => [c, [CR_OK]])),
  });
  test('ROT: eine unlesbare Liste der Zusammenfassung ueberlebt im Ledger das Umschreiben', () => {
    const stand = Date.parse('2026-11-28T10:08:02Z');
    const b1 = [...crBereiche(review(BASIS, C), { quelle: 'review' }), ...crBereiche(zf(BASIS, C, blockUnlesbar), { quelle: 'zusammenfassung', stand })];
    const d1 = lageCr(C, [A, C], b1);
    assert.equal(bewerte(d1).state, 'failure');
    const ledger = ledgerLesen(berichtText(bewerte(d1), { bereiche: ledgerBereiche(d1), runden: [], lauf: '-', quelle: '-' }));
    assert.deepEqual(ledger, [{ a: BASIS, b: C, listeUnlesbar: true }]);
    const b2 = [...crBereiche(review(BASIS, C), { quelle: 'review' }), ...crBereiche(review(C, D), { quelle: 'review' }), ...crBereiche(zf(C, D), { quelle: 'zusammenfassung', stand }), ...ledger.map((x) => ({ ...x, quelle: 'ledger' }))];
    const d2 = lageCr(D, [A, C, D], b2);
    assert.notEqual(bewerte(d2).state, 'success');
    // Die Marke bleibt auch in der dritten Runde stehen.
    assert.ok(ledgerBereiche(d2).some((r) => r.a === BASIS && r.b === C && r.listeUnlesbar));
  });
  test('ROT: ein Ledger-Eintrag mit falschem Wert fuer listeUnlesbar ist unlesbar', () => {
    const text = (w) => `<!-- review-nachweis:bereiche3 ${JSON.stringify([{ a: BASIS, b: C, listeUnlesbar: w }])} -->`;
    assert.deepEqual(ledgerLesen(text('nein')), [{ a: BASIS, b: C, unlesbar: true }]);
    assert.deepEqual(ledgerLesen(text(true)), [{ a: BASIS, b: C, listeUnlesbar: true }]);
  });

  test('ROT: ein neuer Paket-Alias (npm:) in einer package.json macht kritisch', () => {
    for (const f of ['package.json', 'discord/package.json', 'discord/bot/package.json']) {
      assert.ok(kritischeGruende([{ filename: f, patch: '@@ -1 +1,2 @@\n+    "js-yaml": "npm:boese@1.0.0",' }]).length > 0, f);
    }
    // Gegenprobe: ein gewoehnliches neues Paket bleibt normal, ein entfernter Alias auch.
    assert.deepEqual(kritischeGruende([{ filename: 'package.json', patch: '@@ -1 +1,2 @@\n+    "is-number": "^7.0.0",' }]), []);
    assert.deepEqual(kritischeGruende([{ filename: 'package.json', patch: '@@ -1,2 +1 @@\n-    "x": "npm:y@1.0.0",' }]), []);
    assert.deepEqual(kritischeGruende([{ filename: 'docs/x.md', patch: '@@ -1 +1,2 @@\n+"npm:x@1"' }]), []);
  });
  test('ROT: Pakete, die Pruefer des Tors laden, sind nie per Alias ausgetauscht', async () => {
    const { lockfilePruefen, TOR_PAKETE } = await import(pathToFileURL(join(WURZEL, 'scripts', 'lib', 'lockfile-pruefung.mjs')).href);
    assert.deepEqual(TOR_PAKETE, ['js-yaml', 'esbuild']);
    const R = 'https://registry.npmjs.org/';
    const ein = (name, version) => ({ version, resolved: `${R}${name}/-/${name}-${version}.tgz`, integrity: 'sha512-AAAA' });
    const lock = (eintrag) => ({ lockfileVersion: 3, packages: { '': {}, 'node_modules/js-yaml': eintrag } });
    // Der Weg aus n6: Alias in package.json und passender Wurzel-Eintrag.
    const boese = lockfilePruefen(lock({ ...ein('boese', '1.0.0'), name: 'boese' }), { dependencies: { 'js-yaml': 'npm:boese@1.0.0' } }, 'package-lock.json');
    assert.equal(boese.fehler.length, 2, boese.fehler.join('\n'));
    assert.ok(boese.fehler.every((f) => /Pruefer des Tors/.test(f)));
    // Gegenprobe: das echte js-yaml und ein Alias fuer ein anderes Paket gehen durch.
    assert.deepEqual(lockfilePruefen(lock(ein('js-yaml', '4.1.0')), {}, 'package-lock.json').fehler, []);
    const anders = { lockfileVersion: 3, packages: { '': {}, 'node_modules/x': { ...ein('y', '1.0.0'), name: 'y' } } };
    assert.deepEqual(lockfilePruefen(anders, { dependencies: { x: 'npm:y@1.0.0' } }, 'package-lock.json').fehler, []);
  });
  test('ROT: der Bot-Bau bindet sein Lockfile vor npm ci', () => {
    const df = readFileSync(join(WURZEL, 'discord', 'bot', 'Dockerfile'), 'utf8');
    const zeilen = df.split('\n').map((z) => z.trim()).filter((z) => !z.startsWith('#'));
    assert.deepEqual(zeilen.filter((z) => /\bnpm\s+ci\b/.test(z)), ['RUN node /pruef/pruefe-lockfile.mjs /app --skripte-laufen && npm ci --omit=dev']);
    assert.ok(zeilen.includes('COPY scripts/pruefe-lockfile.mjs /pruef/') && zeilen.includes('COPY scripts/lib/lockfile-adresse.mjs scripts/lib/lockfile-pruefung.mjs /pruef/lib/'));
    // Wie im Bild: Skript unter /pruef, Lockfile im Ordner; ein fremder Server reisst.
    const t = mkdtempSync(join(tmpdir(), 'bot-lock-'));
    try {
      mkdirSync(join(t, 'pruef', 'lib'), { recursive: true });
      mkdirSync(join(t, 'app'));
      cpSync(join(WURZEL, 'scripts', 'pruefe-lockfile.mjs'), join(t, 'pruef', 'pruefe-lockfile.mjs'));
      for (const f of ['lockfile-adresse.mjs', 'lockfile-pruefung.mjs']) cpSync(join(WURZEL, 'scripts', 'lib', f), join(t, 'pruef', 'lib', f));
      cpSync(join(WURZEL, 'discord', 'bot', 'package.json'), join(t, 'app', 'package.json'));
      const lock = JSON.parse(readFileSync(join(WURZEL, 'discord', 'bot', 'package-lock.json'), 'utf8'));
      writeFileSync(join(t, 'app', 'package-lock.json'), JSON.stringify(lock));
      const lauf = () => spawnSync(process.execPath, [join(t, 'pruef', 'pruefe-lockfile.mjs'), join(t, 'app'), '--skripte-laufen'], { encoding: 'utf8' });
      const gut = lauf();
      assert.equal(gut.status, 0, gut.stderr);
      assert.match(gut.stdout, /✓ Lockfile vor npm ci: \d+ Pakete gebunden/);
      const erster = Object.keys(lock.packages).find((k) => k !== '');
      lock.packages[erster].resolved = 'https://boese.example/x.tgz';
      writeFileSync(join(t, 'app', 'package-lock.json'), JSON.stringify(lock));
      const rot = lauf();
      assert.equal(rot.status, 1);
      assert.match(rot.stderr, /kommt nicht von https:\/\/registry\.npmjs\.org\//);
    } finally { rmSync(t, { recursive: true, force: true }); }
  });

  test('ROT: Release-Ausnahme ohne Zeile Risiken gilt nicht', () => {
    const k = (zeilen) => ({ author: 'cibakhun', body: [`<!-- release-ausnahme sha=${C} -->`, ...zeilen].join('\n') });
    assert.equal(ausnahme({ art: 'release-ausnahme', kommentare: [k(['Freigabe: Krisz im Chat', 'Nicht nachgewiesen: Alt-Commits vor dem Gate'])], head: C, konten: ['cibakhun'] }).gilt, false);
    assert.equal(ausnahme({ art: 'release-ausnahme', kommentare: [k(['Freigabe: Krisz im Chat', 'Nicht nachgewiesen: Alt-Commits vor dem Gate', 'Risiken: siehe Liste'])], head: C, konten: ['cibakhun'] }).gilt, true);
  });
});

describe('Review-Nachweis: Opus-Runde 24 (Review #477)', () => {
  const ECHT = readFileSync(join(WURZEL, 'tests', 'e2e', 'helpers', 'coderabbit-review-457.md'), 'utf8');
  const h = (c) => c.repeat(40).slice(0, 40);
  const BASIS = h('b'), A = h('1'), B = h('2'), C = h('3'), D = h('4');
  const VON = '8d590a4ccae98975a053b5ed7c8f6eae08f7d36b', BIS = '29cfae87a6744cb04578cc005ebe62824e377dc9';
  const FERTIG = { app: 'coderabbitai', name: 'CodeRabbit', status: 'completed', conclusion: 'success', title: 'Finished', summary: 'Result: Success - Review completed', started_at: '2026-11-26T07:27:45Z' };
  const ABBRUCH = { app: 'coderabbitai', name: 'CodeRabbit', status: 'completed', conclusion: 'cancelled', title: 'Review cancelled', summary: 'Result: Cancelled - Pull request is closed', started_at: '2026-11-26T07:30:00Z' };
  const datei = (filename) => ({ filename, status: 'modified', changes: 2, patch: '@@ -1 +1 @@\n-a\n+b' });
  const STELLE = '* `src/components/pilot/PilotPage.astro`\n';
  const dazu = (text, zeile) => { const t = text.replace(STELLE, `${STELLE}${zeile}\n`); assert.notEqual(t, text, 'Einfuegestelle in der Fixture'); return t; };
  const ausgelassen = 'src/components/account/FriendsManager.astro';

  test('ROT: <pre in einem Dateinamen der gewaehlten Liste blendet die Skip-Liste nicht aus', () => {
    const text = ECHT.replaceAll(VON, A).replaceAll(BIS, C);
    // Gegenprobe: der echte Text meldet die ausgelassene Datei.
    assert.deepEqual(ungeleseneAusText(text).dateien, [ausgelassen]);
    const mitPre = dazu(text, '* `docs/<pre>.md`');
    // Die Zahl im Kopf passt nicht mehr (3 Eintraege, Kopf sagt 2): unlesbar.
    assert.deepEqual(ungeleseneAusText(mitPre), { unlesbar: true });
    // Mit passender Zahl bleibt die Skip-Liste sichtbar.
    const passend = mitPre.replace('Files selected for processing: 2', 'Files selected for processing: 3');
    assert.deepEqual(ungeleseneAusText(passend).dateien, [ausgelassen]);
    const u = bewerte({
      pr: { number: 1, draft: false, base_ref: 'staging', head_ref: 'claude/x', head_sha: C, labels: ['review-ready'] },
      commits: [A, C], dateien: [datei(ausgelassen)],
      laeufeJeCommit: { [A]: [FERTIG], [C]: [FERTIG] },
      bereiche: [{ a: BASIS, b: A, quelle: 'review' }, ...crBereiche(passend, { quelle: 'review' })],
      vorfahren: { [BASIS]: true }, kommentare: [], freigabeKonten: ['cibakhun'],
    });
    assert.notEqual(u.state, 'success', u.description);
  });

  test('ROT: <pre am Zeilenanfang oder ein offener Codeblock in einer Liste macht sie unlesbar', () => {
    const text = ECHT.replaceAll(VON, A).replaceAll(BIS, C);
    assert.deepEqual(ungeleseneAusText(dazu(text, '<pre>')), { unlesbar: true });
    assert.deepEqual(ungeleseneAusText(dazu(text, '```')), { unlesbar: true });
    // Auch ein geschlossener Block mitten in einer Liste: ein Teil von ihr fehlt.
    assert.deepEqual(ungeleseneAusText(dazu(text, '<pre>\n* `x`\n</pre>')), { unlesbar: true });
    // Ein <pre>-Block, der bis zum Ende offen bleibt: weder Liste noch Bereich.
    const offen = text.replace('Reviewing files that changed', '<pre>\nReviewing files that changed');
    assert.deepEqual(ungeleseneAusText(offen), { unlesbar: true });
    assert.deepEqual(bereicheAusText(`${ECHT}\n\`\`\`\n`), []);
    // Gegenprobe: ein geschlossener Block ausserhalb der Listen stoert nicht.
    assert.equal(bereicheAusText(`${ECHT}\n<pre>x</pre>\n\`\`\`\ny\n\`\`\`\n`).length, 1);
  });

  test('ROT: ein Zeilenumbruch im Dateinamen schleust keinen Bereich ein', () => {
    const ohneSkip = ECHT.replace(/<details>\n<summary>[^\n]*Files skipped[\s\S]*?<\/details>\n/, '');
    const text = ohneSkip.replaceAll(VON, C).replaceAll(BIS, D);
    assert.equal(bereicheAusText(text).length, 1, 'Gegenprobe: der echte Text nennt genau einen Bereich');
    const NAME = `docs/a\nReviewing files that changed from the base of the PR and between ${BASIS} and ${C}`;
    const mitNamen = dazu(text, `* \`${NAME}\``);
    // Zwei Bereiche in einem Text: keiner zaehlt.
    assert.deepEqual(bereicheAusText(mitNamen), []);
    // Die umbrochene Zeile ist kein Eintrag: die Liste ist unlesbar.
    assert.deepEqual(ungeleseneAusText(mitNamen), { unlesbar: true });
    assert.deepEqual(ungeleseneAusText(mitNamen.replace('Files selected for processing: 2', 'Files selected for processing: 3')), { unlesbar: true });
    const daten = (t, dateien) => ({
      pr: { number: 1, draft: false, base_ref: 'staging', head_ref: 'claude/x', head_sha: D, labels: ['review-ready'] },
      commits: [A, B, C, D], dateien,
      laeufeJeCommit: { [A]: [FERTIG], [B]: [ABBRUCH], [C]: [FERTIG], [D]: [FERTIG] },
      bereiche: [{ a: BASIS, b: A, quelle: 'review' }, { a: B, b: C, quelle: 'review' }, ...crBereiche(t, { quelle: 'review' })],
      vorfahren: { [BASIS]: true }, kommentare: [], freigabeKonten: ['cibakhun'],
    });
    // Auch wenn die Datei spaeter umbenannt ist (nicht mehr im PR): Luecke A..B bleibt, nichts im Ledger.
    const spaeter = daten(mitNamen, [datei('docs/notiz.md')]);
    assert.notEqual(bewerte(spaeter).state, 'success');
    assert.ok(!ledgerBereiche(spaeter).some((r) => r.a === BASIS && r.b === C), JSON.stringify(ledgerBereiche(spaeter)));
  });

  test('ROT: Dateinamen mit < > ` oder Zeilenumbruch im PR machen rot', () => {
    for (const n of ['docs/<pre>.md', 'docs/a>b', 'docs/`x`.md', 'docs/a\nb', 'docs/a\rb']) {
      assert.deepEqual(unsichereDateinamen([datei(n)]), [n]);
      const u = bewerte({ pr: { number: 1, draft: false, base_ref: 'staging', head_ref: 'claude/x', head_sha: C, labels: ['review-ready'] }, commits: [C], dateien: [datei('docs/ok.md'), datei(n)], laeufeJeCommit: {}, bereiche: [], kommentare: [] });
      assert.equal(u.state, 'failure');
      assert.match(u.description, /Dateiname nicht sicher lesbar/);
    }
    // Auch der alte Name einer Umbenennung.
    assert.deepEqual(unsichereDateinamen([{ filename: 'docs/neu.md', previous_filename: 'docs/<alt>.md', status: 'renamed' }]), ['docs/<alt>.md']);
    // Gegenprobe: normale Namen, auch mit Leerzeichen, Klammern und Umlauten.
    assert.deepEqual(unsichereDateinamen([datei('docs/a b (1).md'), datei('docs/ä&ö.md'), datei('src/[id].astro')]), []);
  });

  test('ROT: Lockfile ohne "packages" reisst in lockfilePruefen, im Bot-Bau und in verify:supply-chain', async () => {
    const { lockfilePruefen } = await import(pathToFileURL(join(WURZEL, 'scripts', 'lib', 'lockfile-pruefung.mjs')).href);
    const nurV1 = { lockfileVersion: 3, dependencies: { 'is-number': { version: '7.0.0', resolved: 'https://registry.npmjs.org/left-pad/-/left-pad-1.3.0.tgz', integrity: 'sha512-AAAA' } } };
    const r = lockfilePruefen(nurV1, {}, 'x/package-lock.json');
    assert.equal(r.pakete, 0);
    assert.ok(r.fehler.some((f) => /keine "packages"-Tabelle/.test(f)) && r.fehler.some((f) => /keine Pakete gelesen/.test(f)), r.fehler.join('\n'));
    assert.ok(lockfilePruefen({ lockfileVersion: 3, packages: { '': {} } }, {}, 'x').fehler.some((f) => /keine Pakete gelesen/.test(f)));
    assert.ok(lockfilePruefen({ lockfileVersion: 3, packages: [] }, {}, 'x').fehler.some((f) => /keine "packages"-Tabelle/.test(f)));
    const t = mkdtempSync(join(tmpdir(), 'lock-v1-'));
    try {
      // Bot-Bau wie im Bild (--skripte-laufen).
      mkdirSync(join(t, 'pruef', 'lib'), { recursive: true });
      mkdirSync(join(t, 'app'));
      cpSync(join(WURZEL, 'scripts', 'pruefe-lockfile.mjs'), join(t, 'pruef', 'pruefe-lockfile.mjs'));
      for (const f of ['lockfile-adresse.mjs', 'lockfile-pruefung.mjs']) cpSync(join(WURZEL, 'scripts', 'lib', f), join(t, 'pruef', 'lib', f));
      writeFileSync(join(t, 'app', 'package.json'), JSON.stringify({ dependencies: { 'is-number': '7.0.0' } }));
      writeFileSync(join(t, 'app', 'package-lock.json'), JSON.stringify(nurV1));
      const bot = spawnSync(process.execPath, [join(t, 'pruef', 'pruefe-lockfile.mjs'), join(t, 'app'), '--skripte-laufen'], { encoding: 'utf8' });
      assert.equal(bot.status, 1, bot.stdout);
      assert.match(bot.stderr, /keine "packages"-Tabelle/);
      // verify:supply-chain an einer Kopie: nur das Bot-Lockfile ausgetauscht.
      const k = join(t, 'kopie');
      for (const f of ['scripts', '.github', 'Dockerfile', 'package.json', 'package-lock.json', 'discord/package.json', 'discord/package-lock.json', 'discord/bot/package.json', 'discord/bot/Dockerfile']) {
        if (existsSync(join(WURZEL, f))) cpSync(join(WURZEL, f), join(k, f), { recursive: true });
      }
      // js-yaml (run-Bloecke) aus dem echten node_modules.
      symlinkSync(join(WURZEL, 'node_modules'), join(k, 'node_modules'), 'dir');
      const lauf = () => spawnSync(process.execPath, [join(k, 'scripts', 'verify-supply-chain.mjs')], { encoding: 'utf8' });
      cpSync(join(WURZEL, 'discord', 'bot', 'package-lock.json'), join(k, 'discord', 'bot', 'package-lock.json'));
      const gut = lauf();
      assert.equal(gut.status, 0, `Gegenprobe: ${gut.stdout}\n${gut.stderr}`);
      writeFileSync(join(k, 'discord', 'bot', 'package-lock.json'), JSON.stringify(nurV1));
      const rot = lauf();
      assert.equal(rot.status, 1, rot.stdout);
      assert.match(`${rot.stdout}\n${rot.stderr}`, /discord\/bot\/package-lock\.json: (keine "packages"-Tabelle|nur 0 Pakete)/);
      // Klinke je Lockfile: ein gueltiges, aber fast leeres Bot-Lockfile reisst, obwohl die Summe reicht.
      const echt = JSON.parse(readFileSync(join(WURZEL, 'discord', 'bot', 'package-lock.json'), 'utf8'));
      const [erster] = Object.keys(echt.packages).filter((x) => x !== '');
      writeFileSync(join(k, 'discord', 'bot', 'package-lock.json'), JSON.stringify({ ...echt, packages: { '': echt.packages[''], [erster]: echt.packages[erster] } }));
      const klein = lauf();
      assert.equal(klein.status, 1, klein.stdout);
      assert.match(`${klein.stdout}\n${klein.stderr}`, /discord\/bot\/package-lock\.json: nur 1 Pakete geprueft, Klinke steht bei 30/);
    } finally { rmSync(t, { recursive: true, force: true }); }
  });
});

describe('Review-Nachweis: Opus-Runde 25 (Review #477)', () => {
  const ECHT = readFileSync(join(WURZEL, 'tests', 'e2e', 'helpers', 'coderabbit-review-457.md'), 'utf8');
  const SKIP = 'Files skipped from review as they are similar to previous changes';

  test('ROT: ein unbekannter Kopf im Block Review info macht die Runde unlesbar (Positivliste)', () => {
    assert.deepEqual(ungeleseneAusText(ECHT).dateien, ['src/components/account/FriendsManager.astro'], 'Gegenprobe: echter Text');
    for (const kopf of ['Übersprungen, da ähnlich zu früheren Änderungen', 'Skipped from review as they are similar to previous changes']) {
      const t = ECHT.replace(SKIP, kopf);
      assert.notEqual(t, ECHT);
      assert.deepEqual(ungeleseneAusText(t), { unlesbar: true }, kopf);
    }
    // Auch wenn der Kopf "Files selected" uebersetzt ist: ab "Review info" gilt die Liste.
    assert.deepEqual(ungeleseneAusText(ECHT.replace('Files selected for processing', 'Zur Verarbeitung ausgewählte Dateien')), { unlesbar: true });
    // Ohne Kopf "Review info" (umbenannt) beginnt die Positivliste an der Liste der gewaehlten Dateien.
    const ohneInfo = ECHT.replace(/<summary>[^\n]*Review info[^\n]*<\/summary>/, '<summary>Prüfinfo</summary>');
    assert.notEqual(ohneInfo, ECHT);
    assert.deepEqual(ungeleseneAusText(ohneInfo).dateien, ['src/components/account/FriendsManager.astro'], 'Gegenprobe');
    assert.deepEqual(ungeleseneAusText(ohneInfo.replace(SKIP, 'Übersprungen, da ähnlich')), { unlesbar: true });
    // Zwei Listen der gewaehlten Dateien: Form unbekannt.
    const sel = /<details>\n<summary>[^\n]*Files selected for processing[\s\S]*?<\/details>\n/.exec(ECHT)[0];
    assert.deepEqual(ungeleseneAusText(ECHT.replace(sel, sel + sel)), { unlesbar: true });
    // Gegenprobe: Koepfe mit Zahl in Befunden vor dem Block (etwa "Minor comments: 2") stoeren nicht.
    assert.deepEqual(ungeleseneAusText(`<details>\n<summary>🧹 Minor comments: 2</summary>\n\n- x\n\n</details>\n\n${ECHT}`).dateien, ['src/components/account/FriendsManager.astro']);
  });

  test("ROT: YAML-Maskierung ('' oder \\\\) im Pfadfilter ist nicht lesbar statt still falsch", () => {
    assert.ok(yamlListe("reviews:\n  path_filters:\n    - '!docs/it''s-geheim.md'\n", ['reviews', 'path_filters']).fehler);
    assert.ok(yamlListe('reviews:\n  path_filters:\n    - "!docs/a\\\\b.md"\n', ['reviews', 'path_filters']).fehler);
    assert.deepEqual(yamlListe("reviews:\n  path_filters:\n    - '!docs/x.md'\n", ['reviews', 'path_filters']), { muster: ['!docs/x.md'] }, 'Gegenprobe');
  });

  test('ROT: Inhaltszeilen mit ++ oder -- am Anfang zaehlen fuer die Signalsuche', () => {
    const k = (z) => kritischeGruende([{ filename: 'src/scripts/x.ts', status: 'modified', patch: `@@ -1 +1 @@\n${z}` }]);
    assert.ok(k('+++versuche; await supabase.auth.signOut();').length, 'hinzugefuegt mit ++');
    assert.ok(k('+ ++versuche; await supabase.auth.signOut();').length, 'Gegenprobe mit Leerzeichen');
    assert.ok(k('---> <meta http-equiv="Content-Security-Policy" content="x">').length, 'entfernt mit --');
    assert.deepEqual(k('+++versuche;'), [], 'Gegenprobe: ohne Signal');
  });
});

describe('Review-Nachweis: Opus-Runde 26 (Review #477)', () => {
  const ECHT = readFileSync(join(WURZEL, 'tests', 'e2e', 'helpers', 'coderabbit-review-457.md'), 'utf8');
  const SKIP = 'Files skipped from review as they are similar to previous changes';
  test('ROT: ohne beide Anker (Review info, Files selected) ist ein Review mit Bereich unlesbar', () => {
    const ohne = ECHT.replace(/<summary>[^\n]*Review info[^\n]*<\/summary>/, '<summary>Prüfinfo</summary>')
      .replace('Files selected for processing', 'Ausgewählte Dateien').replace(SKIP, 'Übersprungen');
    assert.equal(bereicheAusText(ohne).length, 1);
    assert.deepEqual(ungeleseneAusText(ohne), { unlesbar: true });
    assert.deepEqual(ungeleseneAusText('Nur Text ohne Bereich.'), { dateien: [], nurGeloescht: [] }, 'Gegenprobe: ohne Bereich');
  });
  test('ROT: <summary> mit Attribut gilt als Kopf', () => {
    const t = ECHT.replace(`<summary><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-similar-dark.svg">`, '<summary dir="auto"><picture><source media="(prefers-color-scheme: dark)" srcset="x">').replace(SKIP, 'Übersprungen');
    assert.notEqual(t, ECHT);
    assert.deepEqual(ungeleseneAusText(t), { unlesbar: true });
  });
  test("ROT: Anfuehrungszeichen und # im YAML-Eintrag sind nicht lesbar", () => {
    assert.ok(yamlListe("reviews:\n  path_filters:\n    - '!src/x'' #y.ts'\n", ['reviews', 'path_filters']).fehler);
    assert.ok(yamlListe('reviews:\n  path_filters:\n    - "!src/a #b.ts"\n', ['reviews', 'path_filters']).fehler);
    assert.deepEqual(yamlListe("reviews:\n  path_filters:\n    - '!src/x.ts' # Kommentar\n", ['reviews', 'path_filters']), { muster: ['!src/x.ts'] }, 'Gegenprobe: Kommentar nach dem Eintrag');
  });
});

describe('Review-Nachweis: Opus-Runde 27 (Review #477)', () => {
  const R471 = readFileSync(join(WURZEL, 'tests', 'e2e', 'helpers', 'coderabbit-review-471.md'), 'utf8');
  const R457 = readFileSync(join(WURZEL, 'tests', 'e2e', 'helpers', 'coderabbit-review-457.md'), 'utf8');
  const umbenannt = (t) => t.replace(/<summary>([^\n]*)Review info<\/summary>/, '<summary>$1Prüfinfo</summary>');
  test('ROT: ohne "Review info" gilt die Positivliste schon vor "Files selected" (Anker Bereichszeile)', () => {
    const ohne = umbenannt(R471);
    assert.notEqual(ohne, R471);
    assert.ok(!ungeleseneAusText(ohne).unlesbar, 'Gegenprobe: nur umbenannt bleibt lesbar');
    assert.deepEqual(ungeleseneAusText(ohne.replace('Files ignored due to path filters', 'Ignoriert per Pfadfilter')), { unlesbar: true });
    // Mit erhaltenem "Review info" ebenso (Anker "Review info").
    assert.deepEqual(ungeleseneAusText(R471.replace('Files ignored due to path filters', 'Ignoriert per Pfadfilter')), { unlesbar: true });
  });
  test('ROT: "Review details" bekannt, Kopf mit Attribut und Text nach dem letzten Tag', () => {
    const SKIP = 'Files skipped from review as they are similar to previous changes';
    const details = R457.replace(/<summary>([^\n]*)Review info<\/summary>/, '<summary>$1Review details</summary>');
    assert.deepEqual(ungeleseneAusText(details).dateien, ['src/components/account/FriendsManager.astro'], 'Gegenprobe');
    assert.deepEqual(ungeleseneAusText(details.replace(SKIP, 'Übersprungen')), { unlesbar: true });
    // Attribut am Anker selbst.
    const attr = R457.replace(/<summary>([^\n]*Review info<\/summary>)/, '<summary dir="auto">$1');
    assert.notEqual(attr, R457);
    assert.deepEqual(ungeleseneAusText(attr.replace(SKIP, 'Übersprungen')), { unlesbar: true });
    // Text hinter dem letzten Tag gehoert zum Namen: so ist es kein bekannter Kopf mehr.
    const nach = R457.replace(/(similar to previous changes: 1<\/summary>)/, '$1 extra');
    assert.notEqual(nach, R457);
    assert.deepEqual(ungeleseneAusText(nach), { unlesbar: true });
  });
});

describe('Review-Nachweis: Opus-Runde 28 (Review #477)', () => {
  const R471 = readFileSync(join(WURZEL, 'tests', 'e2e', 'helpers', 'coderabbit-review-471.md'), 'utf8');
  test('ROT: umbenannte Koepfe vor einem erhaltenen spaeten Kopf machen die Runde unlesbar', () => {
    let t = R471;
    for (const [a, b] of [['Review info', 'Prüfinfo'], ['Run configuration', 'Konfiguration'], ['Commits', 'Stände'], ['Files ignored due to path filters', 'Per Pfadfilter ignoriert'], ['Files selected for processing', 'Ausgewählt']]) t = t.replace(new RegExp(`(<summary>[^\\n]*)${a}`), `$1${b}`);
    assert.notEqual(t, R471);
    // Dahinter ein echter, bekannter Block (Form wie in #480): er darf die umbenannten nicht verdecken.
    t += '\n\n<details>\n<summary><picture><img src="x" alt=""></picture> Files with no reviewable changes: 1</summary>\n<dl>\n<dd>\n<br>\n\n* `scripts/alt.mjs`\n\n</dd>\n</dl>\n</details>';
    assert.deepEqual(ungeleseneAusText(t), { unlesbar: true });
    // Nur "Files selected" fehlt (umbenannt), sonst echt: ebenfalls unlesbar.
    assert.deepEqual(ungeleseneAusText(R471.replace(/(<summary>[^\n]*)Files selected for processing/, '$1Ausgewählt')), { unlesbar: true });
    assert.ok(!ungeleseneAusText(R471).unlesbar, 'Gegenprobe: echter Text');
  });
  test('ROT: Bereichszeile ist Anker, und ohne Liste der gewaehlten Dateien zaehlt die Runde nicht', () => {
    // Alles vor "Files selected" umbenannt, "Files selected" echt: die umbenannte Pfadfilter-Liste faellt nicht still heraus.
    let t = R471;
    for (const [a, b] of [['Review info', 'Prüfinfo'], ['Run configuration', 'Konfiguration'], ['Commits', 'Stände'], ['Files ignored due to path filters', 'Per Pfadfilter ignoriert']]) t = t.replace(new RegExp(`(<summary>[^\\n]*)${a}`), `$1${b}`);
    assert.notEqual(t, R471);
    assert.deepEqual(ungeleseneAusText(t), { unlesbar: true });
    // Liste der gewaehlten Dateien ganz entfernt: unlesbar.
    const ohne = R471.replace(/<details>\n<summary>[^\n]*Files selected for processing[\s\S]*?<\/details>\n/, '');
    assert.notEqual(ohne, R471);
    assert.deepEqual(ungeleseneAusText(ohne), { unlesbar: true });
  });
});

describe('Review-Nachweis: Opus-Runde 29 (Review #477)', () => {
  const R471 = readFileSync(join(WURZEL, 'tests', 'e2e', 'helpers', 'coderabbit-review-471.md'), 'utf8');
  test('ROT: Leerraum am Rand eines Dateinamens macht rot', () => {
    const h = (c) => c.repeat(40).slice(0, 40);
    for (const n of ['docs/notiz.md ', ' docs/notiz.md', 'docs/notiz.md ']) {
      assert.deepEqual(unsichereDateinamen([{ filename: n, status: 'modified', changes: 1, patch: '@@ -1 +1 @@\n-a\n+b' }]), [n]);
      const u = bewerte({ pr: { number: 1, draft: false, base_ref: 'staging', head_ref: 'claude/x', head_sha: h('3'), labels: ['review-ready'] }, commits: [h('3')], dateien: [{ filename: n, status: 'modified', changes: 1, patch: '@@ -1 +1 @@\n-a\n+b' }], laeufeJeCommit: {}, bereiche: [], kommentare: [] });
      assert.equal(u.state, 'failure');
      assert.match(u.description, /Dateiname nicht sicher lesbar/);
    }
    assert.deepEqual(unsichereDateinamen([{ filename: 'docs/a b.md' }]), [], 'Gegenprobe: Leerzeichen innen');
  });
  test('ROT: umbenannte Liste zwischen "Review info" und "Commits" (Anker bekannter Kopf)', () => {
    const block = '<details>\n<summary>Übersprungen: 1</summary>\n<dl>\n<dd>\n\n* `src/x.ts`\n\n</dd>\n</dl>\n</details>\n';
    const t = R471.replace(/(<details>\n<summary>[^\n]*Commits<\/summary>)/, `${block}$1`);
    assert.notEqual(t, R471);
    // Vor die Bereichszeile verschoben, damit allein der Anker "Review info" greift.
    const bereich = /^Reviewing files that changed[^\n]*\n/m.exec(t)[0];
    const verschoben = t.replace(bereich, '').replace(/(<details>\n<summary>[^\n]*Files selected)/, `${bereich}\n$1`);
    assert.deepEqual(ungeleseneAusText(verschoben), { unlesbar: true });
    assert.deepEqual(ungeleseneAusText(t), { unlesbar: true });
  });
});

