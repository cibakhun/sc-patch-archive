/* ============================================================
   vorschau-patches.mjs — Patch-Seiten, die nur der Vorschau-Bau traegt.

   ANLASS (15.11.2026): Krisz will die 4.10.3-Seite neu gestaltet sehen,
   bevor sie live geht. Ein Patch in VORSCHAU_PATCHES fehlt live ganz als
   Patch: keine Seite, kein Archiv-Eintrag, keine Karte „Aktuell", kein
   Abzeichen. Stand-Angaben der Datenseiten nennen weiter die Spielversion,
   aus der ihre Werte stammen.

     STAGING=1  Patch und Seiten da (astro.config.mjs, vorschauPatchRoutes)
     sonst      Patch-Datei aus dem Bestand genommen (src/content.config.ts,
                patchImBestand in src/lib/patchPages.ts), keine Seiten

   verify:vorschau-patches prueft beides am Artefakt. Ist die Seite
   abgenommen, faellt der Patch hier heraus und seine Seite zieht nach
   src/pages/patches/ zurueck.

   4.10.3 ist abgenommen (26.11.2026, live seit main 73f46fa8): ihre Chronik
   steht unter src/pages/patches/sc-4-10-3.astro, die alte Vorschau-Adresse
   4-10-3-film leitet per 301 dorthin (nginx/umzuege.conf). Die spaeter neu
   gestaltete Seite (src/components/patches/sc-4-10-3.astro) ist NICHT
   abgenommen und bleibt unter 4-10-3-neu nur im Vorschau-Bau
   (Krisz 04.12.2026: „die seite von live behalten").
   ============================================================ */

/** Patches, deren Seite nur der Vorschau-Bau traegt (ids wie in src/data/patches/). */
// 5-0-0 (22.12.2026): eigene Übersicht zum Katalog-Stand Alpha 5.0.0 LIVE,
// bis Krisz sie abnimmt nur in der Vorschau (Präzedenz 4.10.3).
export const VORSCHAU_PATCHES = ['5-0-0'];

/** Die Patch-Dateien unter src/data/patches/, die der Live-Bau nicht einliest. */
export const VORSCHAU_PATCH_DATEIEN = VORSCHAU_PATCHES.map((id) => `${id}.json`);
/**
 * Weitere Seiten, die nur der Vorschau-Bau traegt: die neu gestaltete Seite
 * zu 4.10.3 (src/components/patches/sc-4-10-3.astro, Route 4-10-3-neu) bis
 * zu ihrer Abnahme. Mit noindex und in keiner Sitemap; nie verlinkt von einer
 * Live-Seite.
 */
const VORSCHAU_SEITEN = ['4-10-3-neu'];

/** Die Routen: Muster und Datei. Bewusst NICHT unter src/pages/. */
export const VORSCHAU_PATCH_ROUTES = [...VORSCHAU_PATCHES.map((id) => `sc-${id}`), ...VORSCHAU_SEITEN].flatMap((name) => [
  { pattern: `/patches/${name}`, entrypoint: `./src/vorschau-patches/${name}.astro` },
  { pattern: `/de/patches/${name}`, entrypoint: `./src/vorschau-patches/de/${name}.astro` },
]);

/** Die weiteren Vorschauseiten (relativ zu dist/): im Vorschau-Bau noindex und in keiner Sitemap. */
export const VORSCHAU_SEITEN_DIST_FILES = VORSCHAU_SEITEN.flatMap((name) => [`patches/${name}.html`, `de/patches/${name}.html`]);

/** Was der Vorschau-Bau tragen muss und der Live-Bau nicht tragen darf (relativ zu dist/). */
export const VORSCHAU_PATCH_DIST_FILES = [
  ...VORSCHAU_PATCHES.flatMap((id) => [`patches/sc-${id}.html`, `de/patches/sc-${id}.html`]),
  ...VORSCHAU_SEITEN_DIST_FILES,
];

const ALTERNATIVE = [...VORSCHAU_PATCHES.map((id) => `sc-${id}`), ...VORSCHAU_SEITEN].join('|');

/** Der Pfad einer dieser Seiten, in HTML (href) wie in Daten-Dateien (Suchregister). */
export const VORSCHAU_PATCH_PFAD = new RegExp(`\\/(?:de\\/)?patches\\/(?:${ALTERNATIVE})\\.html`);
