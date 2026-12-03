// Namensreste im Item-Katalog: Namen aus der Sprachdatei des Spiels, hinter
// denen im Spiel kein Gegenstand steht.
//
// Der Katalog nimmt jeden `item_Name*`-Eintrag der global.ini als Item auf
// (build-universal-db.mjs, Schritt 5). Die meisten davon benennen einen
// Record. Manche sind stehengeblieben, nachdem das Spiel den Gegenstand
// umgebaut hat: der Text ist noch da, aber kein Record verweist mehr auf ihn.
// Im Katalog stand dann ein „Item“ ohne einen einzigen Wert, ohne Bezugsweg
// und ohne Modell — eine Kachel, die beim Anklicken nichts sagt.
//
// Anlass (Krisz 03.12.2026): „seats sind gefühlt nur da um datenloch zu
// füllen, ich clicke was an und es kommt gar kein info wirklich“.
// Gemessen am 03.12.2026 an der Data.p4k von 4.10.3-live.13220821:
//   - 74 Katalog-Eintraege tragen einen Sitznamen (63 unter „Sitze“, 10
//     Turmsitze unter „Fahrzeugteile“, „Vanduul Blade Pilot Seat“ unter
//     „Waffen“). Keiner hat Spielwerte, Bezugsweg oder Fundort.
//   - 73 davon sind Namenstexte, auf deren Schluessel kein Record in
//     Game2.dcb verweist. Der 74. ist „Seat“, das Typwort der Oberflaeche
//     (item_TypeSeat).
//   - Die echten Sitze sind 514 Records vom Typ „Seat“, feste Teile ihres
//     Schiffs: 280 heissen im Spiel „TRGT. STATUS“ (der Zielcomputer, den
//     der Sitz bedient), 211 tragen einen Platzhalter, der Rest „Bed“,
//     „Manned Turret“ oder „Dashboard“. Kaufen, finden, herstellen oder
//     tauschen laesst sich keiner.
// Ein Sitz ist im Spiel also kein Item. Die Namensreste kommen aus dem
// Katalog, statt dort als leere Eintraege zu stehen.
//
// Was bleibt: ein Eintrag, der zur Regel passt, aber Spielwerte, einen
// Bezugsweg, einen Fundort-Guide oder ein Fundort-Profil traegt (dann
// benennt der Name etwas Echtes). Alle drei Leser pruefen dasselbe am
// fertigen Eintrag (istNamensrest), damit Neubau, Nachzug und Tor nie
// auseinanderlaufen.
//
// Gelesen von: scripts/build-universal-db.mjs (laesst die Reste beim Neubau
// aus), scripts/namensreste-nachziehen.mjs (derselbe Schritt am committeten
// Katalog), scripts/verify-katalog-namensreste.mjs (das Tor).

/** Erste passende Regel gewinnt; `re` laeuft gegen den Anzeigenamen. */
export const NAMENSRESTE = [
  // „… Seat“, „… Seat Blue/Red“ (Aurora-Farbvarianten) und das blanke Typwort
  // „Seat“. „Loveseat“ (Moebel) trifft die Wortgrenze nicht, „Captain's
  // Chair“ (Moebel) heisst nicht „Seat“.
  { re: /\bSeat( (Blue|Red))?$/, art: 'sitz', anlass: 'Schiffssitz: im Spiel ein festes Schiffsteil, kein Item (gemessen 03.12.2026, 74 Namen ohne Record)' },
];

/** Die Regel, die einen Namen als Namensrest ausweist, sonst null. */
export function namensrest(name) {
  if (typeof name !== 'string' || !name.trim()) return null;
  return NAMENSRESTE.find((r) => r.re.test(name.trim())) ?? null;
}

/**
 * Ist dieser Katalog-Eintrag ein Namensrest? Nur, wenn sein Name zu einer
 * Regel passt UND er nichts traegt: keine Spieldaten, keinen Bezugsweg,
 * keinen Fundort-Guide, kein Fundort-Profil.
 */
export function istNamensrest(e) {
  if (!e || typeof e !== 'object') return false;
  if (e.game || (Array.isArray(e.obtain) && e.obtain.length) || e.guide || e.fund != null) return false;
  return namensrest(e.name) != null;
}
