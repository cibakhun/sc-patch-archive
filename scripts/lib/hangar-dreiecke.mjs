// Dreiecksbudget der Hangar-Schiffe (scripts/build-hangar-assets.mjs) und
// das doppelte Budget für die am stärksten gekürzten (Paket Q3 der zweiten
// Hangar-Runde, Krisz 28.11.2026: „mach alle“).
//
// Grundregel: 200.000 Dreiecke je Schiff, ab 60 m Länge 400.000. Der Bau
// dezimiert bis auf das Budget, mit einer Fehlerschwelle von höchstens 1 %
// (sonst zersplittern Rümpfe); reicht die nicht, behält ein Schiff mehr.
// Die Länge steht in src/data/vehicles.json (lengthM). Wo sie dort fehlt
// (Javelin, MOTH und zwei Sondermodelle ohne eigenen Datensatz), misst der
// Bau sie am Rumpf entlang der Bugachse: die Javelin, im Modell 470 m lang,
// stand sonst mit dem Budget eines Jägers da.
//
// DOPPELT: Schiffe, die mit dem normalen Budget den kleinsten Anteil ihres
// Rohexports behielten (Bau vor Q3, Rohexport mit Innenraum gezählt). Sie
// bekommen das doppelte Budget ihrer Länge, damit Rundungen am Rumpf mehr
// Dreiecke behalten; die Fehlerschwelle bleibt dieselbe.
//
// verify:hangar [27] prüft jedes Schiff gegen diese Regel, die Dreiecke
// der Schiffe in DOPPELT im ausgelieferten GLB (Klinke je Schiff) und den
// Anlass: braucht ein Schiff nicht mehr als das Vierfache des normalen
// Budgets (trisRaw), behielte es auch normal ein Viertel, und es gehört
// nicht mehr in diese Liste.
export const DREIECKE = { klein: 200000, gross: 400000, abLaenge: 60 };

export const DOPPELT = {
  'aegs-javelin': 'behielt 13,6 % des Rohexports (370.396 von 2.725.508 Dreiecken), mit dem Budget eines Jägers',
  'aegs-hammerhead': 'behielt 17,4 % (593.057 von 3.401.420)',
  'aegs-tiburon': 'behielt 19,3 % (612.816 von 3.183.429)',
  'anvl-carrack': 'behielt 24,3 % (605.497 von 2.491.249)',
  'anvl-carrack-expedition': 'behielt 24,3 % (605.509 von 2.491.249), derselbe Rumpf wie die Carrack',
};

// normales Budget für ein Schiff dieser Länge (Meter)
export const grundBudget = (laengeM) => (laengeM >= DREIECKE.abLaenge ? DREIECKE.gross : DREIECKE.klein);

// Budget, mit dem der Bau dieses Schiff dezimiert
export const schiffDreiecke = (slug, laengeM) => (Object.hasOwn(DOPPELT, slug) ? 2 : 1) * grundBudget(laengeM);
