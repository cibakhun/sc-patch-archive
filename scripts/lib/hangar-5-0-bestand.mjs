// Der belegte 5.0-Abgang ist nur fuer die exakt gemessene Changelist aktiv.
// Bei einem anderen Stand oder nicht passender Stage bleiben die alten Klinken.
export function lackabgang50(katalog, models) {
  const basis = {
    'orig-600i-bis2951': 'orig-600i',
    'anvl-ballista-dunestalker': 'anvl-ballista',
    'anvl-ballista-snowblind': 'anvl-ballista',
    'aegs-reclaimer-showdown': 'aegs-reclaimer',
  };
  if (katalog?.gameVersion !== 'sc-alpha-5.0.0@13468618' || !Array.isArray(katalog.vehicles) || !models) return [];
  const ids = new Set(katalog.vehicles.map((v) => v.id));
  return Object.entries(basis).every(([alt, id]) => !ids.has(alt) && !Object.hasOwn(models, alt) && ids.has(id) && Object.hasOwn(models, id))
    ? Object.keys(basis) : [];
}
