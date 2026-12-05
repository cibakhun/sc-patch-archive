// ereignisse.js — siebzehn Messereignisse mit festen Werten (Umami).
//
// Laedt auf jeder Seite, die auch den Zaehler laedt (src/layouts/Layout.astro,
// direkt nach ihm), und schickt ueber umami.track — also durch denselben
// Haken vbZaehlen wie die Seitenaufrufe: mit dem Widerspruchs-Cookie
// vb_noanalytics=1 geht nichts raus, auf anderen Hosts als verse-base.com
// zaehlt Umami ohnehin nicht.
//
// Was rausgeht, steht in LISTE: Ereignisname und Felder, jedes Feld nur mit
// einem der genannten Werte. Alles andere — unbekannter Name, fehlendes oder
// fremdes Feld, ein Wert ausserhalb der Liste — verwirft das Ereignis ganz.
// Ein Ereignis traegt ausserdem keine Seitenadresse eines einzelnen Items,
// Blueprints, Schiffs oder einer Mission (nur den Bereich, z. B. /items/),
// keinen Seitentitel und keine Herkunft.
//
// SOLL der Liste: scripts/lib/ereignisse.mjs (Freigabe Krisz 06.11.2026).
// verify:zaehler [7] fuehrt diese Datei aus und vergleicht.
//
// Ausloeser:
//  - Klick auf einen Link im Seiteninhalt (nicht Kopf, Navigation, Fuss) einer
//    Detailseite zu einer anderen Detailseite (weiter-detail) oder in ein
//    Werkzeug (weiter-werkzeug); Klick auf Anmelden/Registrieren von jeder
//    gezaehlten Seite (anmeldung-einstieg); Klick auf „Falschen Wert melden“
//    (Link mit data-ev-melden im Datenstand) einer Detailseite (wert-melden,
//    nur mit der Seitenart, ohne Pfad).
//  - Klick auf einen Link zu einer anderen Website, auch in Kopf und Fuss
//    (extern): nur die Art des Ziels aus EXTERN_HOSTS (unbekannte Hosts als
//    „sonst“), nie Adresse oder Pfad. Ein Element mit data-ev-extern="<ziel>"
//    nennt sein Ziel selbst (der Stripe-Knopf der Unterstuetzen-Seite: ein
//    <button>, seine Adresse gibt es erst nach dem Klick). Umami schickt mit
//    keepalive, die Zaehlung ueberlebt also das Verlassen der Seite.
//  - Bedienung auf der Seite (seit 11.11.2026):
//    treffer-offen: in einem Werkzeug ein Eintrag der Trefferliste geoeffnet —
//      Klick in eine Karte eines Bereichs mit data-ev-treffer (Item Finder,
//      Crafting: das Fenster zum Eintrag; Knoepfe und Links auf andere Seiten
//      in der Karte zaehlen nicht) oder auf einen Link im Inhalt eines
//      Werkzeugs zu einer Detailseite (Missionen, Schiffe …), nicht in einem
//      offenen Fenster (role="dialog") und nicht in Kopf, Navigation, Fuss.
//      Ein Fenster zum Eintrag, das am Schreibtisch im Fluss steht (das
//      Rezept der Crafting-Werkbank, dort role="region"), traegt
//      data-ev-fenster und zaehlt wie ein offenes Fenster.
//    hilfe: „Wie funktioniert …?“ geoeffnet (data-ev-hilfe="anleitung" an der
//      summary, nur wenn sie zu ist) bzw. „Elemente erklaeren“ eingeschaltet
//      (data-ev-hilfe="elemente", nur wenn aria-pressed nicht true ist).
//    video: Klick auf eine Video-Fassade ([data-yt], [data-lb^="yt:"],
//      #holoytgo — dieselben, die verify:vorklick zaehlt).
//    bilder: Klick auf ein Bild mit Leuchtkasten ([data-lb] ohne yt:) oder
//      den Umschalter „Bilder“ der Schiffsseite (#btnimg, nur wenn er nicht
//      schon an ist).
//    merken: ruft die App selbst ueber vbEreignis, wenn wirklich etwas
//      dazukommt (assets/fleet.js, assets/crafting-app.js, Refinery-Tracker);
//      „besitz“ seit 24.11.2026, wenn ein Bauplan „Im Besitz“ wird.
//    Seit 24.11.2026 (UX-Audit K6, Messluecken):
//    treffer-offen auch per vbEreignis, wo ein Eintrag ein Fenster oeffnet,
//      das keine Karte und kein Link ist: Material ohne eigene Seite auf der
//      Wikelo-Seite (assets/wikelo-bridge.js; Namen mit Seite sind Links und
//      zaehlen hier wie jeder Treffer-Link), Zelle der Evolution-Matrix.
//    download: Klick auf einen Link mit download-Attribut in einem Bereich
//      mit data-ev-download="<art>" (Downloads-Seite), auch mit der
//      mittleren Taste; nur die Art.
//    planer: ruft assets/crafting-app.js (Menge geaendert, je Seitenaufruf
//      einmal; Planer geleert; Einkaufsliste -> Fundorte).
//    Mining (assets/mining-workbench.js): Kachel der Erzliste geoeffnet als
//      treffer-offen (auch Enter und Leertaste), merken „erz“ bzw. „fundort“
//      beim Anheften (nie welches), eigenes-fenster beim Oeffnen der Listen
//      in einem eigenen Fenster.
//    Ruestungs-Sets (seit 28.11.2026) sind das Werkzeug „ruestung“: ein
//      Set-Teil mit eigener Item-Seite ist ein Link dorthin und zaehlt als
//      treffer-offen; Teile ohne Seite sind Text.
//  - Erste Bedienung eines Elements mit data-ev-filter="<name>" (filter) bzw.
//    in einem Bereich mit data-ev-rechnung (rechnung) je Seitenaufruf, Klick
//    auf data-ev-kopieren (kopieren-teilen). Nur echte Bedienung
//    (isTrusted): Filter, die eine Seite aus ?Parametern selbst setzt, zaehlen
//    nicht.
//  - window.vbEreignis(name, felder) fuer die Suche (assets/search-overlay.js).
(function () {
  if (window.vbEreignis) return;
  var SEITE = 'item blueprint schiff mission werkzeug sonst';
  var DETAIL = 'item blueprint schiff mission';
  var WZ = 'finder missionen crafting fracturing refinery mining sprung wikelo schiffe archiv evolution ruestung';
  var LISTE = {
    'suche-offen': { seite: SEITE },
    'suche-treffer': { art: 'werkzeug schiff mission patch thema feature event item bauplan', platz: '1-3 4-10 11+' },
    'weiter-werkzeug': { seite: DETAIL, werkzeug: WZ },
    'weiter-detail': { seite: DETAIL, ziel: DETAIL },
    filter: {
      werkzeug: WZ,
      filter:
        'suche sortierung kategorie groesse verfuegbarkeit gewicht seltenheit ansicht typ auftraggeber ort bauplan legal ' +
        'hersteller karriere rolle signatur merkmal komponente komponentengroesse ressource qualitaet system brechbar',
    },
    rechnung: { werkzeug: WZ },
    'kopieren-teilen': { werkzeug: WZ },
    'anmeldung-einstieg': { von: DETAIL + ' sonst ' + WZ, ziel: 'anmelden registrieren' },
    'wert-melden': { seite: DETAIL },
    extern: { seite: SEITE, ziel: 'discord spende wiki uex rsi fleetyards youtube sonst' },
    'treffer-offen': { werkzeug: WZ },
    merken: { was: 'flotte planer auftrag besitz erz fundort' },
    video: { seite: SEITE },
    bilder: { seite: SEITE },
    hilfe: { werkzeug: WZ + ' sonst', art: 'anleitung elemente' },
    download: { art: 'onepager bild' },
    planer: { aktion: 'menge leeren abbau' },
    'eigenes-fenster': { werkzeug: WZ },
  };
  var EINMAL = { 'suche-offen': 1, filter: 1, rechnung: 1 };
  var WERKZEUG_SEITEN = {
    '/items.html': 'finder',
    '/missionen.html': 'missionen',
    '/topics/crafting.html': 'crafting',
    '/fracturing.html': 'fracturing',
    '/refinery.html': 'refinery',
    '/topics/mining.html': 'mining',
    '/precision-jump.html': 'sprung',
    '/topics/wikelo-emporium.html': 'wikelo',
    '/schiffe.html': 'schiffe',
    '/archiv.html': 'archiv',
    '/evolution.html': 'evolution',
    '/armor-sets.html': 'ruestung',
  };
  var KONTO = { '/account/login.html': 'anmelden', '/account/register.html': 'registrieren' };
  var EXTERN_HOSTS = {
    'discord.gg': 'discord',
    'paypal.me': 'spende',
    'starcitizen.tools': 'wiki',
    'uexcorp.space': 'uex',
    'robertsspaceindustries.com': 'rsi',
    'fleetyards.net': 'fleetyards',
    'youtube.com': 'youtube',
  };
  var DETAIL_PFADE = [
    [/^\/items\/[^/]+\.html$/, 'item'],
    [/^\/crafting\/[^/]+\.html$/, 'blueprint'],
    [/^\/schiffe\/[^/]+\.html$/, 'schiff'],
    [/^\/missionen\/[^/]+\.html$/, 'mission'],
  ];
  function rein(p) {
    return String(p || '').replace(/[?#][\s\S]*$/, '').replace(/^\/de(?=\/)/, '');
  }
  function detailArt(p) {
    for (var i = 0; i < DETAIL_PFADE.length; i++) if (DETAIL_PFADE[i][0].test(p)) return DETAIL_PFADE[i][1];
    return null;
  }
  var pfad = location.pathname;
  var hier = rein(pfad);
  var hierDetail = detailArt(hier);
  var hierWz = WERKZEUG_SEITEN[hier] || null;
  var hierArt = hierDetail || (hierWz ? 'werkzeug' : 'sonst');
  // Detailseiten melden nur ihren Bereich (/items/, /de/crafting/ …),
  // oeffentliche Pilotenprofile (/pilot/<handle>) nur /pilot/ — der Handle
  // ist ein Name.
  var adresse = hierDetail ? pfad.replace(/[^/]*$/, '') : pfad.replace(/^(\/(?:de\/)?pilot\/)[^/]+\/?$/, '$1');
  var schon = {};

  function erlaubt(werte, v) {
    return typeof v === 'string' && (' ' + werte + ' ').indexOf(' ' + v + ' ') !== -1;
  }
  function senden(name, felder) {
    var regel = Object.prototype.hasOwnProperty.call(LISTE, name) ? LISTE[name] : null;
    if (!regel) return false;
    felder = felder || {};
    var daten = {};
    for (var k in felder) if (!Object.prototype.hasOwnProperty.call(regel, k)) return false;
    for (var f in regel) {
      if (!erlaubt(regel[f], felder[f])) return false;
      daten[f] = felder[f];
    }
    if (EINMAL[name]) {
      if (schon[name]) return false;
      schon[name] = 1;
    }
    var u = window.umami;
    if (!u || typeof u.track !== 'function') return false;
    try {
      u.track(function (p) {
        p.url = adresse;
        p.title = '';
        p.referrer = '';
        p.name = name;
        p.data = daten;
        return p;
      });
    } catch (e) {}
    return true;
  }

  // Oeffentlich fuer die Suche und die Apps (merken). Die Felder seite bzw.
  // werkzeug setzt diese Datei selbst; Aufrufer geben nur, was sie wissen.
  window.vbEreignis = function (name, felder) {
    var f = {};
    for (var k in felder || {}) f[k] = felder[k];
    if (name === 'suche-offen' || name === 'video' || name === 'bilder') f.seite = hierArt;
    if (name === 'treffer-offen' || name === 'eigenes-fenster') f.werkzeug = hierWz;
    if (name === 'hilfe') f.werkzeug = hierWz || 'sonst';
    return senden(name, f);
  };

  var BEDIEN = 'button, a, [role="button"], [role="tab"], [role="option"], [role="radio"], [role="checkbox"], [role="switch"]';
  function bedienung(e) {
    if (!e.isTrusted || !hierWz) return;
    var t = e.target;
    if (!t || !t.closest) return;
    if (e.type === 'click') {
      var b = t.closest(BEDIEN);
      if (!b) return;
      if (b.closest('[data-ev-kopieren]')) {
        senden('kopieren-teilen', { werkzeug: hierWz });
        return;
      }
    }
    var fi = t.closest('[data-ev-filter]');
    if (fi) {
      senden('filter', { werkzeug: hierWz, filter: fi.getAttribute('data-ev-filter') });
      return;
    }
    if (t.closest('[data-ev-rechnung]')) senden('rechnung', { werkzeug: hierWz });
  }

  function klick(e) {
    if (!e.isTrusted) return;
    // Mittlere Taste (auxclick) oeffnet nur Links in einem neuen Tab; Knoepfe,
    // Hilfe, Video und Bilder reagieren darauf nicht.
    var mitte = e.type === 'auxclick';
    if (mitte && e.button !== 1) return;
    var t = e.target;
    if (!t || !t.closest) return;
    var mx = mitte ? null : t.closest('[data-ev-extern]');
    if (mx) {
      senden('extern', { seite: hierArt, ziel: mx.getAttribute('data-ev-extern') });
      return;
    }
    // Download: der Link mit download-Attribut im markierten Bereich; die
    // mittlere Taste holt die Datei ebenso (neuer Tab).
    var dl = t.closest('a[download]');
    var da = dl ? dl.closest('[data-ev-download]') : null;
    if (da) {
      senden('download', { art: da.getAttribute('data-ev-download') });
      return;
    }
    var hx = mitte ? null : t.closest('[data-ev-hilfe]');
    if (hx) {
      var art = hx.getAttribute('data-ev-hilfe');
      var dt = art === 'anleitung' ? hx.closest('details') : null;
      var zu = art === 'anleitung' ? !(dt && dt.hasAttribute('open')) : hx.getAttribute('aria-pressed') !== 'true';
      if (zu) senden('hilfe', { werkzeug: hierWz || 'sonst', art: art });
      return;
    }
    if (!mitte && t.closest('[data-yt], [data-lb^="yt:"], #holoytgo')) {
      senden('video', { seite: hierArt });
      return;
    }
    var bx = mitte ? null : t.closest('[data-lb], #btnimg');
    if (bx) {
      if (bx.getAttribute('aria-pressed') !== 'true') senden('bilder', { seite: hierArt });
      return;
    }
    var tr = hierWz ? t.closest('[data-ev-treffer]') : null;
    if (tr) {
      // Die Karte: das Kind des Bereichs, in dem der Klick liegt.
      var karte = t;
      while (karte && karte.parentNode !== tr) karte = karte.parentNode;
      if (!karte) return;
      var bed = t.closest('a[href], button, input, select, textarea, label, summary, [role="button"]');
      if (bed && bed !== karte && karte.contains(bed)) {
        if (bed.tagName !== 'A') return;
        var bu;
        try {
          bu = new URL(bed.getAttribute('href'), location.href);
        } catch (x) {
          return;
        }
        if (bu.origin !== location.origin || !detailArt(rein(bu.pathname))) return;
      } else if (mitte) return;
      senden('treffer-offen', { werkzeug: hierWz });
      return;
    }
    var a = t.closest('a[href]');
    if (!a) return;
    var u;
    try {
      u = new URL(a.getAttribute('href'), location.href);
    } catch (x) {
      return;
    }
    if (u.origin !== location.origin) {
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return;
      var h = u.hostname.toLowerCase().replace(/^www\./, '');
      var z = Object.prototype.hasOwnProperty.call(EXTERN_HOSTS, h) ? EXTERN_HOSTS[h] : 'sonst';
      senden('extern', { seite: hierArt, ziel: z });
      return;
    }
    var ziel = rein(u.pathname);
    if (KONTO[ziel]) {
      senden('anmeldung-einstieg', { von: hierWz || hierDetail || 'sonst', ziel: KONTO[ziel] });
      return;
    }
    if (a.hasAttribute('data-ev-melden')) {
      if (hierDetail) senden('wert-melden', { seite: hierDetail });
      return;
    }
    if (hierWz) {
      if (detailArt(ziel) && !a.closest('header, nav, footer, [role="dialog"], dialog, [data-ev-fenster]')) senden('treffer-offen', { werkzeug: hierWz });
      return;
    }
    if (!hierDetail || a.closest('header, nav, footer')) return;
    var d = detailArt(ziel);
    if (d) senden('weiter-detail', { seite: hierDetail, ziel: d });
    else if (WERKZEUG_SEITEN[ziel]) senden('weiter-werkzeug', { seite: hierDetail, werkzeug: WERKZEUG_SEITEN[ziel] });
  }

  document.addEventListener('click', klick, true);
  document.addEventListener('auxclick', klick, true);
  document.addEventListener('click', bedienung, true);
  document.addEventListener('change', bedienung, true);
  document.addEventListener('input', bedienung, true);
  // Fuer verify:zaehler [7]: die Liste, wie diese Datei sie anwendet.
  window.vbEreignis.liste = LISTE;
  window.vbEreignis.werkzeugSeiten = WERKZEUG_SEITEN;
  window.vbEreignis.externHosts = EXTERN_HOSTS;
})();
