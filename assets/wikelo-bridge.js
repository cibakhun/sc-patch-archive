// wikelo-bridge.js — Item-Finder-Brücke der Wikelo-Seite (kanonische Quelle: /assets).
// Die klickbaren Material-/Belohnungs-Namen sind schon im SSR-Markup markiert
// (data-item = kanonischer DB-Name, via src/lib/wikeloItemMatch.ts) — hier hängt
// nur noch das Verhalten dran: Klick öffnet ein kompaktes Popup mit Bezugsquellen
// (Ort · Art · Preis) plus Deep-Link in den Item Finder. Die ~3-MB-Items-DB wird
// lazy geladen (Hover-Prefetch aufs Grid, spätestens beim ersten Klick).
// Deep-Link ?item=<Name> hebt alle Trades hervor, die das Item geben oder brauchen.
// i18n über window.__WKB (Muster wie window.__UIF / window.__CRAFT).
(function () {
  'use strict';
  var CFG = window.__WKB || {};
  var T = CFG.t || {};
  var LOC = CFG.lang === 'en' ? 'en-US' : 'de-DE';
  function tr(k, d) { return T[k] != null ? T[k] : d; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // "50× MG Scrip" → "MG Scrip" (gleiche Normalisierung wie im Item Finder)
  function parseName(s) { return String(s || '').replace(/^\s*[\d.,]+\s*[x×]\s*/i, '').trim(); }

  var grid = document.getElementById('wk-tc-grid');
  if (!grid) return;

  // ---- Items-DB lazy laden ----
  var ITEMS_BY_NAME = null;
  var FUNDORTE = null;
  var itemsPromise = null;
  // Scheitert der Abruf (Netz, Torseite, 5xx), sagt das Fenster genau das,
  // nicht „kein Shop, kein Fundort“; der naechste Klick versucht es neu.
  function loadItems() {
    if (!itemsPromise) {
      itemsPromise = fetch(CFG.itemsUrl || '/assets/universal-items.json')
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (j) {
          FUNDORTE = j.fundorte || null;
          ITEMS_BY_NAME = {};
          (j.items || []).forEach(function (it) {
            if (it.name) ITEMS_BY_NAME[it.name.toLowerCase()] = it;
          });
        })
        .catch(function () { ITEMS_BY_NAME = null; itemsPromise = null; });
    }
    return itemsPromise;
  }
  // Erst bei Interaktions-Absicht laden — passive Leser zahlen die 3 MB nicht.
  ['pointerover', 'touchstart', 'focusin'].forEach(function (ev) {
    grid.addEventListener(ev, function once() {
      grid.removeEventListener(ev, once);
      loadItems();
    }, { passive: true });
  });

  // ---- Klicks auf SSR-markierte Namen (data-item) ----
  // Namen mit eigener Item-Seite sind seit 24.11.2026 echte Links (<a href>):
  // der einfache Klick oeffnet weiter dieses Fenster, Strg-, Umschalt- und
  // Mittelklick folgen der Adresse wie bei jedem Link. Das Fenster nennt den
  // Link dann als ersten Weg ("Zum Datenblatt").
  function openFor(el) {
    var name = el.getAttribute('data-item');
    var sheet = el.tagName === 'A' ? el.getAttribute('href') : null;
    // Erze ohne Shop (UX-Audit P41): die Seite gibt den Weg zur Mining-Datenbank mit.
    var mine = el.getAttribute('data-mine');
    if (!name || !modal || !body) return;
    body.innerHTML = '<p class="wkb__note">' + esc(tr('loading', 'Wird geladen…')) + '</p>';
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    loadItems().then(function () {
      if (modal.hidden) return; // inzwischen geschlossen
      if (!ITEMS_BY_NAME) {
        body.innerHTML = '<h2 class="wkb__name">' + esc(name) + '</h2>' +
          '<p class="wkb__note" data-ladefehler>' + esc(tr('loadError', 'Die Item-Datenbank konnte nicht geladen werden. Bitte später erneut versuchen.')) + '</p>' +
          '<p class="wkb__links">' + sheetLink(sheet) + mineLink(mine) + '</p>';
        return;
      }
      var it = ITEMS_BY_NAME[name.toLowerCase()];
      if (it) { renderPopup(it, sheet, mine); return; }
      body.innerHTML = '<h2 class="wkb__name">' + esc(name) + '</h2>' +
        '<p class="wkb__note">' + esc(leerNote(mine)) + '</p>' +
        '<p class="wkb__links">' + sheetLink(sheet) + mineLink(mine) + '</p>';
    });
  }
  grid.addEventListener('click', function (e) {
    var el = e.target.closest('[data-item]');
    if (!el) return;
    if (el.tagName === 'A' && (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) return;
    e.preventDefault();
    openFor(el);
    zaehlen(e, el);
  });
  // Links loesen mit Enter selbst einen Klick aus; nur die Namen ohne Seite
  // (role="button") brauchen Enter und Leertaste von hier.
  grid.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var el = e.target.closest('[data-item]');
    if (el && el.tagName !== 'A') { e.preventDefault(); openFor(el); zaehlen(e, el); }
  });
  // Messereignis treffer-offen (assets/ereignisse.js) fuer die Namen ohne
  // eigene Seite (role="button"): Namen mit Seite sind Links, die zaehlt
  // ereignisse.js schon wie jeden Treffer-Link einer Werkzeugseite.
  function zaehlen(e, el) {
    if (e.isTrusted && el.tagName !== 'A' && window.vbEreignis) window.vbEreignis('treffer-offen');
  }

  // ---- Popup (kompakter Item-Finder-Ausschnitt) ----
  var modal = document.getElementById('wkb-modal');
  var body = document.getElementById('wkb-modal-body');
  function closePopup() {
    if (modal && !modal.hidden) { modal.hidden = true; document.body.style.overflow = ''; }
  }
  if (modal) {
    modal.addEventListener('click', function (e) { if (e.target === modal) closePopup(); });
    var x = modal.querySelector('.wkb__x');
    if (x) x.addEventListener('click', closePopup);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePopup(); });
  }

  function kindLabel(k) {
    if (k === 'shop') return tr('kindShop', 'Shop');
    if (k === 'vehicle') return tr('kindVehicle', 'Schiffshändler');
    if (k === 'loot') return tr('kindLoot', 'Loot');
    return k;
  }

  function sheetLink(sheet) {
    return sheet ? '<a class="wkb__flink wkb__flink--sheet" href="' + esc(sheet) + '">' + esc(tr('openSheet', 'Zum Datenblatt')) + ' &rarr;</a>' : '';
  }

  function leerNote(mine) {
    return mine
      ? tr('mineNote', 'Kein Shop: Dieses Material wird abgebaut. Fundorte und Werte stehen in der Mining-Datenbank.')
      : tr('catalogNote', 'Für dieses Item kennen wir weder einen Shop noch einen Fundort.');
  }

  // Fundorte stehen nicht als Zeilen in der Datei, sondern als Profil-Index
  // `fund` (0 ist ein gueltiges Profil). Zwilling von lootZeilen() in
  // src/lib/items.ts und assets/items-werkbank.js: Ortsarten hinter die
  // Kaufzeilen, vor die uebrigen.
  function zeilen(it) {
    // Eine Loot-Zeile ohne Ortsart waere ein Ort ohne Beleg (etwa aus einer
    // zwischengespeicherten alten Datei): sie faellt weg, wie in der Werkbank.
    var obtain = (it.obtain || []).filter(function (o) { return o.kind !== 'loot' || o.ort; });
    var p = FUNDORTE && it.fund != null ? FUNDORTE.profile[it.fund] : null;
    if (!p) return obtain;
    var neu = [];
    for (var i = 0; i < p.length; i++) {
      var art = FUNDORTE.arten[p[i][0]];
      if (art) neu.push({ kind: 'loot', loc: CFG.lang === 'en' ? art.en : art.de, ort: p[i][0] });
    }
    var preis = obtain.filter(function (o) { return o.price != null; });
    var rest = obtain.filter(function (o) { return o.price == null; });
    return preis.concat(neu, rest);
  }

  function mineLink(mine) {
    return mine ? '<a class="wkb__flink" href="' + esc(mine) + '">' + esc(tr('openMining', 'Fundorte in Mining')) + ' &rarr;</a>' : '';
  }

  function renderPopup(it, sheet, mine) {
    var url = (CFG.itemPage || '/items.html') + '?item=' + encodeURIComponent(it.name);
    var html = '<div class="wkb__cat">' + esc(it.category || '') + '</div>' +
      '<h2 class="wkb__name">' + esc(it.name) + '</h2>' +
      '<h3 class="wkb__h">' + esc(tr('sectionObtain', 'Bezugsquellen')) + '</h3>';
    // stabil nach Preis: Zeilen ohne Preis behalten ihre Reihenfolge (Fundorte vor dem Rest)
    var obtain = zeilen(it).sort(function (a, b) {
      var pa = a.price != null ? a.price : Infinity;
      var pb = b.price != null ? b.price : Infinity;
      return pa === pb ? 0 : pa - pb;
    });
    if (obtain.length) {
      var shown = obtain.slice(0, 5);
      html += '<div class="wkb__rows">' + shown.map(function (o) {
        var rechts = o.price != null ? Number(o.price).toLocaleString(LOC) + ' aUEC'
          : o.ort ? tr('lootPossible', 'laut Spiel möglich') : '—';
        return '<div class="wkb__row"><span>' + esc(o.loc) + ' · ' + esc(kindLabel(o.kind)) + '</span>' +
          '<b>' + esc(rechts) + '</b></div>';
      }).join('') + '</div>';
      if (obtain.length > shown.length) {
        html += '<p class="wkb__note">' + esc(tr('more', '+{n} weitere Quellen auf der Items-Seite').replace('{n}', obtain.length - shown.length)) + '</p>';
      }
    } else if (!mine && it.game && it.game.lootable === true) {
      // Wortlaut und Seltenheit wie „So bekommst du es“ auf dem Datenblatt und
      // die Werkbank (findUnknown* in src/i18n/bezugswegeText.ts).
      var r = it.game.rarity ? tr('r' + it.game.rarity, it.game.rarity) : '';
      var satz = r ? tr('lootUnknownRarity', 'Kann laut Spiel als Beute entstehen, Seltenheitsstufe „{r}“. Ein Fundort ist nicht bekannt.').replace('{r}', r)
        : tr('lootUnknown', 'Kann laut Spiel als Beute entstehen. Ein Fundort ist nicht bekannt.');
      html += '<p class="wkb__note" data-unbekannt>' + esc(satz) + '</p>';
    } else {
      html += '<p class="wkb__note">' + esc(leerNote(mine)) + '</p>';
    }
    html += '<p class="wkb__links">' + sheetLink(sheet) + mineLink(mine) +
      '<a class="wkb__flink" href="' + esc(url) + '">' + esc(tr('openFinder', 'Auf der Items-Seite öffnen')) + ' &rarr;</a></p>';
    body.innerHTML = html;
  }

  // ---- Deep-Link: ?item=<Name> hebt passende Trades hervor (ohne Items-DB) ----
  (function () {
    var want = null;
    try { want = new URLSearchParams(location.search).get('item'); } catch (e) { return; }
    if (!want) return;
    var wl = want.toLowerCase();
    var first = null;
    grid.querySelectorAll('.wk-tc').forEach(function (card) {
      var hit = false;
      card.querySelectorAll('.wk-mats li, .wk-get-name').forEach(function (el) {
        // data-item sitzt am Namen selbst (Belohnung) oder am Link/Knopf im <li>
        var marked = el.hasAttribute('data-item') ? el : el.querySelector('[data-item]');
        var canon = marked && marked.getAttribute('data-item'); // kanonischer DB-Name (SSR)
        if (canon && canon.toLowerCase() === wl) hit = true;
        else if (parseName(el.textContent).toLowerCase() === wl) hit = true;
      });
      if (hit) { card.classList.add('wk-hit'); if (!first) first = card; }
    });
    if (first) {
      // Erst nach `load` scrollen — vorher verschieben nachladende Bilder das Layout
      var doScroll = function () { first.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
      if (document.readyState === 'complete') doScroll();
      else window.addEventListener('load', function () { setTimeout(doScroll, 60); }, { once: true });
      loadItems(); // Namen im hervorgehobenen Trade direkt klickbar machen
    }
  })();
})();
