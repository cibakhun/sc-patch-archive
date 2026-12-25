/* ============================================================
   bild-ausloeser.mjs — Bild-Ausloeser zaehlen, je nach 3D-Modus des Baus.

   Das Ereignis „bilder“ haengt an zwei Ausloesern: Leuchtkasten-Bildern
   (data-lb, ohne Videos) und dem Umschalter „Bilder“ der Schiffsseite
   (#btnimg). Der Umschalter steht nur, wo es etwas umzuschalten gibt. Ohne
   3D (scripts/lib/public3d-switch.mjs) faellt er bei Schiffen weg, die neben
   dem Modell nur Bilder hatten: die Bilder stehen dort sofort da.

   Gemessen am 22.12.2026, gleicher Quellstand:
     mit 3D   966 = 510 Leuchtkasten-Bilder + 456 Umschalter
     ohne 3D  734 = 510 Leuchtkasten-Bilder + 224 Umschalter (Video + Bilder)

   Die Klinke ist in beiden Modi DIESELBE. Ohne 3D zaehlt ein fehlender
   Umschalter nur mit, wenn die Seite selbst belegt, dass er zu Recht fehlt.
   Reine Funktionen ohne Dateizugriff: scripts/verify-zaehler.mjs ruft sie,
   tests/e2e/bild-ausloeser.test.js prueft sie.
   ============================================================ */

export const MIN_BILD_AUSLOESER = 900;
/** Nur ohne 3D: die Leuchtkasten-Bilder haengen nicht am Modell, also darf
 *  dort keines fehlen. Gemessen 510 in beiden Modi. */
export const MIN_LEUCHTKASTEN_OHNE_3D = 510;

const LEUCHTKASTEN = /\sdata-lb="(?!yt:)/g;
const UMSCHALTER = /\sid="btnimg"/g;
const SCHIFFSSEITE = /^(?:de\/)?schiffe\/[^/]+\.html$/;

/** Eine gezaehlte Seite: { leuchtkasten, umschalter, entfallen, mangel }.
 *  entfallen und mangel gibt es nur ohne 3D und nur auf Schiffsseiten. */
export function bildAusloeserDerSeite(seite, html, mit3d) {
  const r = {
    leuchtkasten: (html.match(LEUCHTKASTEN) ?? []).length,
    umschalter: (html.match(UMSCHALTER) ?? []).length,
    entfallen: 0,
    mangel: null,
  };
  if (mit3d || !SCHIFFSSEITE.test(seite)) return r;

  const buehne = /<figure\b[^>]*\sid="shipfig"[^>]*>([\s\S]*?)<\/figure>/.exec(html)?.[1];
  if (buehne === undefined) { r.mangel = 'Bildbuehne #shipfig fehlt'; return r; }
  const bilder = buehne.match(/<img\b[^>]*>/g) ?? [];
  if (!bilder.length) return r;

  if (/\sid="(?:holovideo|hololocalvid)"/.test(html)) {
    if (r.umschalter !== 1 || !/\sid="btnvid"/.test(html)) r.mangel = 'Video und Bilder, aber der Umschalter fehlt: die Bilder sind nicht erreichbar';
    return r;
  }
  if (r.umschalter) return r;
  const start = /<[^>]*\sid="holostage"[^>]*>/.exec(html)?.[0] ?? '';
  const offen = bilder.some((b) => /\ssrc="[^"]+"/.test(b) && /\sclass="is-active"/.test(b));
  if (!/\sdata-default="img"/.test(start) || !offen) r.mangel = 'nur Bilder und kein Umschalter, aber die Buehne startet nicht mit einem Bild';
  // #holodata = Schiff mit eigenem Modell: nur dort stand vorher ein Umschalter.
  else if (/\sid="holodata"/.test(html)) r.entfallen = 1;
  return r;
}

/** Urteil ueber die Summen aller gezaehlten Seiten: Liste der Fehler. */
export function urteilBildAusloeser({ leuchtkasten, umschalter, entfallen, maengel }, mit3d) {
  const fehler = [];
  const da = leuchtkasten + umschalter;
  const belegt = mit3d ? 0 : entfallen;
  if (da + belegt < MIN_BILD_AUSLOESER) {
    fehler.push(`nur ${da} Bild-Ausloeser auf gezaehlten Seiten${mit3d ? '' : ` und ${belegt} belegt entfallene Umschalter`}, Klinke ${MIN_BILD_AUSLOESER} — das Ereignis bilder erkennt sie an data-lb und #btnimg; haben sie ein neues Merkmal?`);
  }
  if (mit3d) return fehler;
  if (leuchtkasten < MIN_LEUCHTKASTEN_OHNE_3D) {
    fehler.push(`nur ${leuchtkasten} Leuchtkasten-Bilder im Bau ohne 3D, Klinke ${MIN_LEUCHTKASTEN_OHNE_3D} — sie haengen nicht am Modell und duerfen mit ihm nicht verschwinden`);
  }
  if (maengel.length) fehler.push(`${maengel.length} Schiffsseite(n) ohne erreichbare Bilder im Bau ohne 3D, z. B. ${maengel.slice(0, 3).join('; ')}`);
  return fehler;
}
