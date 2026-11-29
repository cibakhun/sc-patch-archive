/* Buendelt mit esbuild und laedt das Ergebnis, ohne dass es je auf der
   Platte liegt (data:-URL). Im Tor laufen alle Schritte mit demselben
   Konto; eine Datei unter /tmp koennte ein frueherer Schritt zwischen
   Schreiben und import austauschen (Opus-Review #477, Runde 18).
   Genutzt von verify-ausgabe, verify-crafting-specs, verify-ia und
   scripts/lib/textregeln.mjs (audit:site, verify:clienttext, verify:sprache). */
export async function ladeBuendel(optionen) {
  const esbuild = await import('esbuild');
  let r;
  try {
    r = await esbuild.build({ ...optionen, bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'silent' });
  } finally {
    // Dienstprozess beenden: sonst ueberlebt er den Schritt kurz, und run-gate wertet ihn als Rest.
    await esbuild.stop?.();
  }
  if (r.outputFiles?.length !== 1) throw new Error(`esbuild lieferte ${r.outputFiles?.length ?? 0} Ausgaben statt 1`);
  return import(`data:text/javascript;base64,${Buffer.from(r.outputFiles[0].contents).toString('base64')}`);
}
