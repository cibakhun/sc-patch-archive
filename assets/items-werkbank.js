// items-werkbank.js: Items-Werkbank (kanonische Quelle: /assets).
// Verzeichnis und Item Finder als EIN Werkzeug: Gruppen links, Treffer in der
// Mitte, das gewaehlte Item im Blatt. Liest assets/universal-items.json wie der
// Finder und zeigt nur, was im Katalog steht; Items ohne bekannte
// Bezugsquelle sagen das, statt einen Ort zu raten.
// Gestalt: src/lib/werkzeugStandard.ts. Texte und Baum: window.__WZI
// (src/components/items/ItemsWerkbank.astro).
(function () {
  'use strict';
  var C = window.__WZI || {};
  var T = C.t || {};
  var W = C.w || {};
  var DE = C.lang === 'de';
  var wz = document.getElementById('wz');
  if (!wz || wz.__wzi) return;
  wz.__wzi = true;
  // Am Schreibtisch steht die Seite, nur Liste, Leiste und Blatt rollen
  // (ItemsWerkbankPage.astro). Erst mit dem Skript: ohne es rollt sie.
  var seite = wz.closest('.wz-seite');
  if (seite) seite.classList.add('wz-seite--fest');

  function tr(k, f) { return T[k] != null ? T[k] : f; }
  function w(k) { return W[k] != null ? W[k] : k; }
  function $(id) { return document.getElementById(id); }
  var el = {
    gitter: $('wz-gitter'), n: $('wz-n'), nL: $('wz-n-l'), aktiv: $('wz-aktiv'), zahl: $('wz-zahl'),
    rail: $('wz-rail'), chips: $('wz-chips'), blatt: $('wz-blatt'), box: $('wz-blatt-box'),
    inh: $('wz-blatt-inh'), x: $('wz-blatt-x'), zur: $('wz-blatt-zur'), q: $('wz-q'), suche: $('wz-suche'),
    leeren: $('wz-leeren'), sort: $('wz-sort'), fk: $('wz-filterknopf'), sch: $('wz-schublade'),
    schX: $('wz-schublade-x'), fReset: $('wz-f-reset'), fZeigen: $('wz-f-zeigen'),
    fArt: $('wz-f-art'), fGr: $('wz-f-gr'), fPk: $('wz-f-pk'), fSel: $('wz-f-sel'), fZiel: $('wz-f-ziel'), fWk: $('wz-f-wk'), bereich: $('wz-bereich')
  };
  var UEBERBLICK = el.inh.innerHTML;
  var NF = DE ? 'de-DE' : 'en-US';
  var COLL = new Intl.Collator(DE ? 'de' : 'en', { sensitivity: 'base', ignorePunctuation: true, numeric: true });
  var TELEFON = window.matchMedia('(max-width:820px)');
  var SCHMAL = window.matchMedia('(max-width:480px)');
  var STILL = window.matchMedia('(prefers-reduced-motion:reduce)');
  var RING = '<svg viewBox="0 0 120 120" fill="none" aria-hidden="true"><circle class="wzb-ring__a" cx="60" cy="60" r="56"/>' +
    '<circle class="wzb-ring__b" cx="60" cy="60" r="44"/><path class="wzb-ring__c" d="M60 0v10M60 110v10M0 60h10M110 60h10"/></svg>';
  var SCHRITT = 60;

  // Tempo wie in der Crafting-Werkbank: --zt Auftritte, --zo Wiederholtes.
  var cs = getComputedStyle(wz);
  var ZT = parseFloat(cs.getPropertyValue('--zt')) || 1.5;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n, maxFrac) { return Number(n).toLocaleString(NF, maxFrac == null ? undefined : { maximumFractionDigits: maxFrac }); }
  function auec(n) { return fmt(n) + ' aUEC'; }

  /* ---------- Bergbau-Wirkung ---------- */
  // Was ein Bergbau-Modul oder -Gadget an Laser und Gestein aendert, in der
  // Folge des Datenblatts (WIRKUNGEN, Werkzeug-Konfiguration). r: +1 = mehr
  // ist besser, -1 = weniger ist besser.
  var WIRK = C.wirkungen || [];
  var WIRK_K = karteVon(WIRK);
  function karteVon(liste) { var m = Object.create(null); liste.forEach(function (x) { m[x.k] = x; }); return m; }
  // Wert einer Wirkung: in Prozent (bergbau) oder additiv ohne Einheit (bergbauPlus)
  function wirkWert(it, k) {
    var st = it.game && it.game.stats;
    if (!st) return null;
    var pr = st.bergbau, pl = st.bergbauPlus;
    if (pr && typeof pr[k] === 'number') return { v: pr[k], plus: false };
    if (pl && typeof pl[k] === 'number') return { v: pl[k], plus: true };
    return null;
  }
  function hilft(it, k) { var x = wirkWert(it, k); return !!(x && WIRK_K[k] && x.v * WIRK_K[k].r > 0); }
  // Rang fuer „das Staerkste zuerst": Prozent nach Staerke, additiv dahinter, ohne Wirkung zuletzt
  function wirkRang(it, k) {
    var x = wirkWert(it, k);
    if (!x || !WIRK_K[k]) return -1e9;
    var v = x.v * WIRK_K[k].r;
    return x.plus ? -1e6 + v : v;
  }
  // „+15 %", „−15,5 %"; additiv ohne Einheit (wie vorzeichen() in src/lib/itemStats.ts)
  function wirkText(x) { return (x.v > 0 ? '+' : '\u2212') + fmt(Math.abs(x.v)) + (x.plus ? '' : ' %'); }

  /* ---------- Baum ---------- */
  var GRUPPEN = C.baum || [];
  // Ohne Prototyp: Schluessel kommen auch aus der Adresse (?gruppe=constructor).
  function karte() { return Object.create(null); }
  var G_ROOT = karte(), G_SLUG = karte(), B_SLUG = karte(), B_CAT = karte();
  GRUPPEN.forEach(function (g) {
    G_ROOT[g.r] = g; G_SLUG[g.s] = g;
    g.b.forEach(function (b) { b.gr = g; B_SLUG[b.s] = b; B_CAT[b.k] = b; });
  });
  function rootOf(cat) { return (cat || 'Other').split('/')[0].trim() || 'Other'; }
  function farbe(root) { return (C.farben && (C.farben[root] || C.farben.Other)) || '#A78BFA'; }

  /* ---------- Daten ---------- */
  var ITEMS = [], BYID = karte(), SETS = karte(), SETLISTE = [], FUNDORTE = null;
  var bereit = false;
  var ladeFehler = false;

  // Zwilling von isIndexable() in src/lib/items.ts (wie im Finder).
  // verify:werkbank-items [14] haelt beide gegen dist/items/ fest.
  var ALLTAGSWERTE = { tempMin: 1, tempMax: 1, storageScu: 1, radiation: 1 };
  function statKeys(st) {
    var r = [];
    if (st) for (var k in st) if (Object.prototype.hasOwnProperty.call(st, k)) r.push(k);
    return r;
  }
  // Nur Temperaturbereich und Stauraum (wie nurAlltagswerte): allein tragen
  // sie keine Seite, solange das Teil weder zu kaufen noch zu finden ist.
  function nurAlltagswerte(g) {
    var keys = statKeys(g.stats);
    (g.variants || []).forEach(function (v) { keys = keys.concat(statKeys(v.stats)); });
    return keys.length > 0 && keys.every(function (k) { return ALLTAGSWERTE[k] === 1; });
  }
  function hasPage(it) {
    if (it.obtain.length > 0) return true;
    if (it.guide) return true;
    var g = it.game;
    var werteZaehlen = !g || g.lootable === true || !nurAlltagswerte(g);
    // Flugblaetter: Seite nur mit Bezugsweg oder Fundort (wie isIndexable).
    if (g && g.gameType === 'FlightController') return false;
    // Mehrdeutige Namen tragen ihre Werte je Ausfuehrung in variants (wie
    // isIndexable): auch sie haben ein Datenblatt, wenn eine davon Werte hat
    // oder es sie in mehreren Groessen gibt.
    if (werteZaehlen && g && g.variants && g.variants.some(function (v) { return statKeys(v.stats).length > 0; })) return true;
    if (g && g.variants && g.variants.some(function (v) { return v.size !== g.variants[0].size; })) return true;
    return werteZaehlen && !!(g && statKeys(g.stats).length > 0);
  }
  function itemUrl(it) { return (C.itemBase || '/items/') + encodeURIComponent(it.id) + '.html'; }
  function minPrice(it) {
    var p = Infinity;
    for (var i = 0; i < it.obtain.length; i++) { var o = it.obtain[i]; if (o.price != null && o.price > 0 && o.price < p) p = o.price; }
    return p === Infinity ? null : p;
  }
  // Zwilling von avgPrice() in src/lib/items.ts.
  function avgPrice(it) {
    var s = 0, n = 0;
    for (var i = 0; i < it.obtain.length; i++) { var o = it.obtain[i]; if (o.price != null && o.price > 0) { s += o.price; n++; } }
    return n === 0 ? null : Math.round(s / n);
  }
  // Ab Werk auf einem Schiff (`werk` im Katalog).
  function abWerk(it) { return it.werk && it.werk.length ? it.werk : null; }
  function hasKind(it, kind) {
    if (kind === 'all') return true;
    if (kind === 'stock') return !!abWerk(it);
    // Nur Katalog: kein Bezugsweg und auf keinem Schiff ab Werk.
    if (kind === 'catalog') return it.obtain.length === 0 && !abWerk(it);
    for (var i = 0; i < it.obtain.length; i++) {
      var k = it.obtain[i].kind;
      if (kind === 'buy' && (k === 'shop' || k === 'vehicle')) return true;
      if (kind === 'loot' && k === 'loot') return true;
      if (kind === 'exclusive' && k === 'exclusive') return true;
    }
    return false;
  }
  function weightLabel(v) { return v ? tr('w' + v.replace(/[^A-Za-z]/g, ''), v.replace(/\./g, ' ')) : ''; }
  function rarityLabel(r) { return r ? tr('r' + r, r) : ''; }
  function exclusiveLabel(reason) {
    if (!reason) return tr('notLootable', 'Nicht als Loot erhältlich');
    return tr('ex' + reason.replace(/[^A-Za-z]/g, ''), reason);
  }
  // Zwilling von obtainLabel() in src/i18n/itemText.ts.
  function obtainText(o) {
    if (o.kind === 'exclusive') return exclusiveLabel(o.reason);
    if (o.ort) return DE ? (o.locDe || o.loc) : o.loc;
    // Ortsart ohne bestaetigten Ort: eigener Text, in der Sprache der Seite.
    if (o.kind === 'loot' && C.lootOrte && Object.prototype.hasOwnProperty.call(C.lootOrte, o.loc)) return C.lootOrte[o.loc];
    return o.loc;
  }
  // Zwilling von woText() in src/lib/items.ts.
  function woText(wo) {
    if (!wo) return '';
    var sys = (FUNDORTE && FUNDORTE.systeme) || {};
    return Object.keys(wo).map(function (k) {
      return (sys[k] || k) + ': ' + wo[k].map(function (n) { return n === '*' ? tr('inSpace', w('imAll')) : n; }).join(', ');
    }).join(' · ');
  }
  // Zwilling von lootZeilen() in src/lib/items.ts: bestaetigte Fundorte hinter
  // die Kaufzeilen, vor die uebrigen.
  function lootZeilen(it) {
    var p = FUNDORTE && it.fund != null ? FUNDORTE.profile[it.fund] : null;
    if (!p) return;
    var neu = [];
    for (var i = 0; i < p.length; i++) {
      var art = FUNDORTE.arten[p[i][0]];
      if (!art) continue;
      neu.push({ kind: 'loot', loc: art.en, locDe: art.de, ort: p[i][0], wo: p[i][1] });
    }
    if (!neu.length) return;
    var preis = it.obtain.filter(function (o) { return o.price != null; });
    var rest = it.obtain.filter(function (o) { return o.price == null; });
    it.obtain = preis.concat(neu, rest);
  }
  function setOf(it) { return it.game && it.game.setId ? SETS[it.game.setId] || null : null; }
  function hasGradeSemantics(it) { return /Vehiclegear|Weapons|Armour|Attachment/.test(it._root || rootOf(it.category)); }
  var GRADE_BEARING = null;
  // Spiegel von GRADE_BEARING_TYPES in src/lib/items.ts (wie im Finder).
  function gradeBearingTypes() {
    if (GRADE_BEARING) return GRADE_BEARING;
    var byType = {};
    ITEMS.forEach(function (it) {
      var g = it.game; if (!g || !g.gameType || !g.grade) return;
      var m = byType[g.gameType] || (byType[g.gameType] = {});
      m[g.grade] = (m[g.grade] || 0) + 1;
    });
    GRADE_BEARING = {};
    Object.keys(byType).forEach(function (t) {
      var counts = Object.keys(byType[t]).map(function (k) { return byType[t][k]; });
      if (counts.length < 2) return;
      var total = counts.reduce(function (a, b) { return a + b; }, 0);
      if (Math.min.apply(null, counts) / total >= 0.1) GRADE_BEARING[t] = true;
    });
    return GRADE_BEARING;
  }
  function hasMeaningfulGrade(it) {
    var t = it.game && it.game.gameType;
    return !!t && hasGradeSemantics(it) && !!gradeBearingTypes()[t];
  }
  function itemSizes(it) {
    var g = it.game; if (!g) return [];
    if (g.sizes && g.sizes.length) return g.sizes;
    return g.size != null ? [g.size] : [];
  }
  function sizeLabel(it) {
    var s = itemSizes(it);
    return s.length ? s.map(function (n) { return 'S' + n; }).join(' / ') : null;
  }
  // Hersteller nur mit Anzeigenamen (Regel wie im Finder und in itemStats.ts).
  function mfrName(m) { return m && !/^[A-Z][A-Za-z0-9]*(?:_[A-Za-z0-9]+){2,}$/.test(m) ? m : null; }

  // Schluessel-Wert je Item: Marke auf der Kachel, Sortierung „Wert".
  function primaryStat(it) {
    var g = it.game, s = g && g.stats;
    if (!s) return null;
    var ps = primaryStatOhneArt(s);
    // Waffen: die Schadensart als kleines Zeichen vor der Marke.
    // Bei mehreren Arten steht das Zeichen der groessten; Titel und
    // Vorleser sagen „ueberwiegend“, denn die Zahl gilt fuer alle zusammen.
    if (ps && s.damage && (s.dps || ps.schaden)) {
      ps.d = dmgHaupt(s.damage);
      if (ps.d) ps.dt = dmgTeile(s.damage).length > 1 ? fuell(w('dmgMeist'), { art: dmgLabels()[ps.d] }) : dmgLabels()[ps.d];
    }
    return ps;
  }
  // Plaetze eines Halters: Spiegel von ordnanceRow (src/lib/itemStats.ts).
  var ORD_ART = { bomb: 'statOrdBomb', missile: 'statOrdMissile', torpedo: 'statOrdTorpedo', groundMissile: 'statOrdGround', 'missile+torpedo': 'statOrdMissileTorpedo' };
  function ordnanceZeile(o) {
    if (!o || !o.length) return null;
    var arten = {}, n = 0;
    var wert = o.map(function (g) {
      for (var i = 0; i < g.kinds.length; i++) arten[g.kinds[i]] = true;
      n += g.count;
      return g.count + ' × ' + (g.sizeMin != null ? 'S' + g.sizeMin + '–S' + g.size : 'S' + g.size);
    }).join(' + ');
    var k = ORD_ART[Object.keys(arten).sort().join('+')] || 'statOrdnance';
    return { l: tr(k, 'Plätze'), v: wert, n: n };
  }
  function primaryStatOhneArt(s) {
    if (s.dps) return { l: tr('statDps', 'DPS'), v: fmt(s.dps) + ' DPS', n: s.dps };
    if (s.shieldHp) return { l: tr('statShieldHp', 'Schild-HP'), v: fmt(s.shieldHp) + ' HP', n: s.shieldHp };
    if (s.driveSpeed) return { l: tr('statQtSpeed', 'QT'), v: fmt(Math.round(s.driveSpeed / 1e6)) + ' Mm/s', n: s.driveSpeed };
    if (s.coolingRate) return { l: tr('statCooling', 'Kühlleistung'), v: fmt(s.coolingRate), n: s.coolingRate };
    if (s.powerOutput) return { l: tr('statPower', 'Leistung'), v: fmt(s.powerOutput), n: s.powerOutput };
    if (s.jammerRange) return { l: tr('statJammer', 'Jammer'), v: fmt(s.jammerRange) + ' m', n: s.jammerRange };
    if (s.empRadius) return { l: tr('statEmpRadius', 'EMP'), v: fmt(s.empRadius) + ' m', n: s.empRadius };
    if (s.fuelCapacity) return { l: tr('statFuel', 'Treibstoff'), v: fmt(s.fuelCapacity), n: s.fuelCapacity };
    var ord = ordnanceZeile(s.ordnance); if (ord) return ord;
    if (s.damage) { var tot = dmgSumme(s.damage); return { l: tr('statDamage', 'Schaden'), v: fmt(tot), n: tot, schaden: true }; }
    if (s.resist && typeof s.resist.physical === 'number') { var red = Math.round((1 - s.resist.physical) * 100); return { l: tr('statResist', 'Reduktion'), v: red + '%', n: red }; }
    if (s.ndr) return { l: tr('statNdr', 'NDR'), v: fmt(s.ndr) + ' NDR', n: s.ndr };
    if (s.sensitivity) return { l: tr('statSensitivity', 'Empfindlichkeit'), v: fmt(s.sensitivity), n: s.sensitivity };
    if (s.storageScu) return { l: tr('statStorage', 'Stauraum'), v: fmt(s.storageScu, 6) + ' SCU', n: s.storageScu };
    if (s.health) return { l: tr('statHealth', 'HP'), v: fmt(s.health) + ' HP', n: s.health };
    return null;
  }
  var DMG = null;
  function dmgLabels() {
    if (!DMG) DMG = {
      physical: tr('dmgPhysical', 'Physisch'), energy: tr('dmgEnergy', 'Energie'),
      distortion: tr('dmgDistortion', 'Distortion'), thermal: tr('dmgThermal', 'Thermal'),
      biochemical: tr('dmgBio', 'Biochem'), stun: tr('dmgStun', 'Betäubung')
    };
    return DMG;
  }
  // Schadensarten (Krisz 28.11.2026: „bei waffen können wir ja nach
  // schadenstyp unterscheiden … so ein energy symbol und 18“): je Art ein
  // Zeichen (.wi--dmg-<art>, src/lib/werkzeugZeichen.ts) vor der Zahl.
  var DMG_FOLGE = ['physical', 'energy', 'distortion', 'thermal', 'biochemical', 'stun'];
  function dmgTeile(d) {
    return DMG_FOLGE.filter(function (k) { return d[k] && d[k] > 0; }).map(function (k) { return [k, d[k]]; });
  }
  function dmgSumme(d) { var t = 0; for (var k in d) t += d[k]; return t; }
  function dmgHaupt(d) {
    var best = null;
    dmgTeile(d).forEach(function (x) { if (!best || x[1] > best[1]) best = x; });
    return best ? best[0] : null;
  }
  function dmgZeichen(art) {
    return '<span class="wi wi--dmg-' + art + ' wz-dmg__z" data-dmg="' + art + '" aria-hidden="true"></span>';
  }
  /* ---------- Verfolgungssignal (gelenkte Raketen und Torpedos) ----------
     Krisz 03.12.2026: „bei missiles sollte noch gut erkennbar sein ob die nach
     crosssection, electromagnetic emission oder heat gehen und filter option
     dazu“. Der Wert kommt aus dem Record (stats.tracking), nie aus dem Namen. */
  var TRK = ['Infrared', 'Electromagnetic', 'CrossSection'];
  var TRK_KURZ = { Infrared: 'ir', Electromagnetic: 'em', CrossSection: 'cs' };
  var TRK_AUS_URL = { ir: 'Infrared', em: 'Electromagnetic', cs: 'CrossSection' };
  function trkLabel(v) { return tr('trk' + v, v); }
  // Suche in beiden Sprachen wie bei den Namen (nameDe steht auch auf der
  // englischen Seite im Index): das Wort der Seite allein faende auf der
  // deutschen Seite „cross section" nicht.
  var TRK_WORTE = { Infrared: 'Infrarot Infrared', Electromagnetic: 'Elektromagnetisch Electromagnetic', CrossSection: 'Radarquerschnitt Cross Section' };
  // Signale eines Items: das eigene und die seiner Ausfuehrungen (Argos IX-G
  // fuehrt zwei Records unter einem Namen), in fester Reihenfolge.
  function signaleVon(it) {
    var g = it.game, hat = {};
    if (!g) return [];
    var nimm = function (st) { var v = st && st.tracking; if (v && TRK_KURZ[v]) hat[v] = true; };
    nimm(g.stats);
    (g.variants || []).forEach(function (v) { nimm(v && v.stats); });
    return TRK.filter(function (v) { return hat[v]; });
  }
  function trkZeichen(v) {
    return '<span class="wi wi--trk-' + TRK_KURZ[v] + ' wz-trk__z" aria-hidden="true"></span>';
  }
  // Zahl mit Zeichen; die Art steht als Text fuer Vorleser und als Tooltip.
  function dmgHtml(d) {
    var L = dmgLabels();
    return dmgTeile(d).map(function (x) {
      var wort = fmt(x[1]) + ' ' + L[x[0]];
      return '<span class="wz-dmg" title="' + esc(wort) + '">' + dmgZeichen(x[0]) + esc(fmt(x[1])) + '<span class="wz-sr"> ' + esc(L[x[0]]) + '</span></span>';
    }).join(' ');
  }
  function fmtDamage(d) {
    var L = dmgLabels();
    return dmgTeile(d).map(function (x) { return fmt(x[1]) + ' ' + L[x[0]]; }).join(' · ');
  }
  // Dieselbe Zeile mit Zeichen (Technische Daten): der Text bleibt gleich.
  // Jede Art steht auf eigener Zeile, Zeichen und Zahl bleiben beisammen,
  // die Art darf umbrechen: "1.230.000 Physisch" passt bei 1180 px nicht in
  // den Kasten. Der Trenner bleibt im Text, zu sehen ist er nicht.
  function fmtDamageHtml(d) {
    var L = dmgLabels();
    return dmgTeile(d).map(function (x) {
      return '<span class="wz-dmg-t"><span class="wz-dmg-n">' + dmgZeichen(x[0]) + esc(fmt(x[1])) + '</span> ' + esc(L[x[0]]) + '</span>';
    }).join('<span class="wz-dmg-sep"> · </span>');
  }
  function fmtResist(res) {
    // Ruestung: Multiplikator -> Reduktion in %; Schild: Spanne [min, max]
    // schon als Widerstandsanteil (wie src/lib/itemStats.ts und der Finder).
    var L = dmgLabels(), keys = ['physical', 'energy', 'distortion', 'thermal', 'biochemical'];
    var vals = keys.filter(function (k) { return res[k] != null; });
    if (!vals.length) return null;
    var pct = function (k) {
      var v = res[k];
      if (!Array.isArray(v)) return Math.round((1 - v) * 100) + '%';
      var lo = Math.round(v[0] * 100), hi = Math.round(v[1] * 100);
      return lo === hi ? lo + '%' : lo + '–' + hi + '%';
    };
    var gleich = vals.every(function (k) { return pct(k) === pct(vals[0]); });
    if (gleich) return tr('resistAll', 'Alle') + ' ' + pct(vals[0]);
    return vals.map(function (k) { return L[k] + ' ' + pct(k); }).join(' · ');
  }
  function statEntries(it) {
    var g = it.game, s = g && g.stats; if (!s) return [];
    var out = [];
    // Spiegel von statRows: das Verfolgungssignal zuerst
    if (s.tracking && TRK_KURZ[s.tracking]) out.push([tr('statTracking', 'Verfolgungssignal'), trkLabel(s.tracking), '<span class="wz-trk" data-trk="' + s.tracking + '">' + trkZeichen(s.tracking) + esc(trkLabel(s.tracking)) + '</span>']);
    if (s.damage) { var d = fmtDamage(s.damage); if (d) out.push([tr('statDamage', 'Schaden'), d, fmtDamageHtml(s.damage)]); }
    // Spiegel von statRows (src/lib/itemStats.ts): Kugeln, voll geladen, Explosion
    if (s.pellets) out.push([tr('statPellets', 'Kugeln je Schuss'), fmt(s.pellets)]);
    if (s.damageCharged) { var dc = fmtDamage(s.damageCharged); if (dc) out.push([tr('statDamageCharged', 'Schaden voll geladen'), dc, fmtDamageHtml(s.damageCharged)]); }
    if (s.explosionDamage) { var de = fmtDamage(s.explosionDamage); if (de) out.push([tr('statExplosion', 'Explosionsschaden'), de, fmtDamageHtml(s.explosionDamage)]); }
    if (s.blastRadius) out.push([tr('statBlast', 'Explosionsradius'), fmt(s.blastRadius) + ' m']);
    if (s.fireRate) out.push([tr('statFireRate', 'Feuerrate'), fmt(s.fireRate) + ' ' + tr('unitRpm', 'Schuss/min')]);
    if (s.dps) out.push([tr('statDps', 'DPS'), fmt(s.dps)]);
    if (s.magazine) out.push([tr('statMagazine', 'Magazin'), fmt(s.magazine)]);
    var ord = ordnanceZeile(s.ordnance); if (ord) out.push([ord.l, ord.v]);
    if (s.shieldHp) out.push([tr('statShieldHp', 'Schild-HP'), fmt(s.shieldHp)]);
    if (s.regen) out.push([tr('statRegen', 'Schild-Regen'), fmt(s.regen) + '/s']);
    if (s.driveSpeed) out.push([tr('statQtSpeed', 'QT-Geschwindigkeit'), fmt(Math.round(s.driveSpeed / 1e6)) + ' Mm/s']);
    // Flugblaetter: dieselben Flugwerte wie das Datenblatt (statRows).
    if (s.scmSpeed) out.push([tr('statScm', 'SCM-Geschwindigkeit'), fmt(s.scmSpeed) + ' m/s']);
    if (s.maxSpeed) out.push([tr('statMaxSpeed', 'Höchstgeschwindigkeit'), fmt(s.maxSpeed) + ' m/s']);
    if (s.boostForward) out.push([tr('statBoost', 'Boost vorwärts'), fmt(s.boostForward) + ' m/s']);
    if (s.pitch) out.push([tr('statPitch', 'Nicken'), fmt(s.pitch) + ' °/s']);
    if (s.yaw) out.push([tr('statYaw', 'Gieren'), fmt(s.yaw) + ' °/s']);
    if (s.roll) out.push([tr('statRoll', 'Rollen'), fmt(s.roll) + ' °/s']);
    if (s.cooldown) out.push([tr('statCooldown', 'Abklingzeit'), fmt(s.cooldown) + ' s']);
    if (s.coolingRate) out.push([tr('statCooling', 'Kühlleistung'), fmt(s.coolingRate)]);
    if (s.powerOutput) out.push([tr('statPower', 'Leistung'), fmt(s.powerOutput)]);
    if (s.fuelCapacity) out.push([tr('statFuel', 'Treibstoff-Kapazität'), fmt(s.fuelCapacity)]);
    if (s.sensitivity) out.push([tr('statSensitivity', 'Signatur-Empfindlichkeit'), fmt(s.sensitivity)]);
    if (s.jammerRange) out.push([tr('statJammer', 'QT-Jammer-Reichweite'), fmt(s.jammerRange) + ' m']);
    if (s.empRadius) out.push([tr('statEmpRadius', 'EMP-Radius'), fmt(s.empRadius) + ' m']);
    if (s.distortionDamage) out.push([tr('statDistortion', 'Distortion-Schaden'), fmt(s.distortionDamage)]);
    if (s.chargeTime) out.push([tr('statCharge', 'Ladezeit'), fmt(s.chargeTime) + ' s']);
    if (s.resist) { var r = fmtResist(s.resist); if (r) out.push([tr('statResist', 'Schadensreduktion'), r]); }
    if (s.tempMin != null && s.tempMax != null) out.push([tr('statTemp', 'Temp.-Rating'), s.tempMin + ' / ' + s.tempMax + ' °C']);
    if (s.radiation) out.push([tr('statRadiation', 'Strahlungsschutz'), fmt(s.radiation) + ' REM']);
    if (s.ndr) out.push([tr('statNdr', 'Nährwert (NDR)'), fmt(s.ndr)]);
    if (s.effects && s.effects.length) out.push([tr('statEffects', 'Effekte'), s.effects.join(', ')]);
    if (s.storageScu) out.push([tr('statStorage', 'Stauraum'), fmt(s.storageScu, 6) + ' SCU']);
    if (s.lifetime) out.push([tr('statLifetime', 'Flugzeit'), fmt(s.lifetime) + ' s']);
    // Bergbau-Module und -Gadgets: jede Wirkung mit Vorzeichen, wie statRows
    var berg = s.bergbau, bergPlus = s.bergbauPlus;
    if (berg || bergPlus) WIRK.forEach(function (x) {
      var v = berg && berg[x.k], p = bergPlus && bergPlus[x.k];
      if (typeof v === 'number') out.push([tr(x.zeile, x.k), wirkText({ v: v, plus: false })]);
      if (typeof p === 'number') out.push([tr(x.zeile, x.k), wirkText({ v: p, plus: true })]);
    });
    if (s.modDuration) out.push([tr('statModDuration', 'Wirkdauer'), fmt(s.modDuration) + ' s']);
    if (s.modUses) out.push([tr('statModUses', 'Verwendungen'), fmt(s.modUses)]);
    if (s.health) out.push([tr('statHealth', 'Bauteil-HP'), fmt(s.health)]);
    return out;
  }
  // Kennwerte oben im Blatt: kurze Bezeichnung, Zahl, Einheit klein.
  function kennStats(it) {
    var s = it.game && it.game.stats; if (!s) return [];
    var k = [];
    function add(l, v, u) { k.push({ l: l, v: v, u: u || '' }); }
    if (s.tracking && TRK_KURZ[s.tracking]) k.push({ l: tr('statTracking', 'Verfolgungssignal'), v: trkLabel(s.tracking), trk: s.tracking });
    if (s.dps) add(tr('statDps', 'DPS'), fmt(s.dps));
    if (s.damage) { var t = dmgSumme(s.damage); if (t > 0) k.push({ l: tr('statDamage', 'Schaden'), v: fmt(t), u: '', dmg: s.damage }); }
    if (s.fireRate) add(tr('statFireRate', 'Feuerrate'), fmt(s.fireRate), tr('unitRpm', 'Schuss/min'));
    if (s.magazine) add(tr('statMagazine', 'Magazin'), fmt(s.magazine));
    var ord = ordnanceZeile(s.ordnance); if (ord) add(ord.l, ord.v);
    if (s.shieldHp) add(tr('statShieldHp', 'Schild-HP'), fmt(s.shieldHp));
    if (s.regen) add(tr('statRegen', 'Schild-Regen'), fmt(s.regen), '/s');
    if (s.driveSpeed) add(tr('statQtSpeed', 'QT'), fmt(Math.round(s.driveSpeed / 1e6)), 'Mm/s');
    if (s.coolingRate) add(tr('statCooling', 'Kühlleistung'), fmt(s.coolingRate));
    if (s.powerOutput) add(tr('statPower', 'Leistung'), fmt(s.powerOutput));
    if (s.resist && typeof s.resist.physical === 'number') add(tr('statResist', 'Reduktion'), Math.round((1 - s.resist.physical) * 100), '%');
    if (s.tempMin != null && s.tempMax != null) add(tr('statTemp', 'Temp.'), s.tempMin + ' / ' + s.tempMax, '°C');
    if (s.storageScu) add(tr('statStorage', 'Stauraum'), fmt(s.storageScu, 6), 'SCU');
    if (s.radiation) add(tr('statRadiation', 'Strahlung'), fmt(s.radiation), 'REM');
    if (s.ndr) add('NDR', fmt(s.ndr));
    if (s.fuelCapacity) add(tr('statFuel', 'Treibstoff'), fmt(s.fuelCapacity));
    if (s.empRadius) add(tr('statEmpRadius', 'EMP'), fmt(s.empRadius), 'm');
    if (s.jammerRange) add(tr('statJammer', 'Jammer'), fmt(s.jammerRange), 'm');
    if (s.health) add(tr('statHealth', 'HP'), fmt(s.health));
    return k;
  }

  function zeichen(it) {
    var z = C.zb && C.zb[it.category];
    if (z) return z;
    var root = it._root;
    if (root === 'Weapons') {
      var st = it.game && it.game.subType;
      if (st === 'Small') return 'pistol';
      if (st === 'Large') return 'lmg';
    }
    if (root === 'Armour' && !(it.game && it.game.subType)) return 'plate';
    return (C.zg && C.zg[root]) || 'chip';
  }

  // Hersteller der Sets wie auf der Set-Seite (setHersteller() in
  // scripts/lib/armor-sets.mjs): Kurzform des Set-Tags -> Anzeigename,
  // „Unknown" -> kein Hersteller.
  function setHersteller(m) {
    m = typeof m === 'string' ? m.trim() : '';
    if (!m || /^unknown$/i.test(m)) return null;
    var A = C.setHersteller || {};
    return Object.prototype.hasOwnProperty.call(A, m) ? A[m] : m;
  }
  function vorbereiten(db) {
    ITEMS = db.items || [];
    FUNDORTE = db.fundorte || null;
    SETS = karte();
    SETLISTE = db.sets || [];
    SETLISTE.forEach(function (s) { s.manufacturer = setHersteller(s.manufacturer); SETS[s.id] = s; });
    ITEMS.forEach(function (it, pos) {
      // Position im Katalog: /items-wege.json zaehlt Items so (WEGE.i).
      it._i = pos;
      if (FUNDORTE) lootZeilen(it);
      var g = it.game || null;
      it._root = rootOf(it.category);
      it._gr = G_ROOT[it._root] || null;
      it._b = B_CAT[it.category] || null;
      it._kc = farbe(it._root);
      it._g = zeichen(it);
      // Name wie im Spiel, auf beiden Sprachen; der deutsche Name steht als
      // Zweitname darunter (Sprachregel, wie altName() und displayName() in
      // src/lib/items.ts).
      var nde = g && g.nameDe ? String(g.nameDe).trim() : '';
      it._n = it.name;
      it._alt = nde && nde !== it.name ? nde : null;
      it._p = minPrice(it);
      it._ps = primaryStat(it);
      it._page = hasPage(it);
      // Grundrang fuer „Empfohlen“: erst Items, die man kaufen oder finden
      // kann, dann exklusive und ab Werk verbaute, dann reine
      // Katalogeintraege; innerhalb davon die mit Datenblatt zuerst. Namen,
      // die mit Ziffer oder Zeichen beginnen, nach hinten.
      it._r = (/^[a-z\u00c0-\u024f]/i.test(it._n) ? 0 : 6) +
        (hasKind(it, 'buy') || hasKind(it, 'loot') ? 0 : it.obtain.length || abWerk(it) ? 2 : 4) + (it._page ? 0 : 1);
      it._sz = itemSizes(it);
      it._trk = signaleVon(it);
      var st = setOf(it);
      var heu = [it.name, nde, it.category, it._gr ? it._gr.n : '', it._b ? it._b.n : '',
        g && g.manufacturer, g && g.class, g && g.subType, st && st.name].concat(it._trk.map(function (v) { return TRK_WORTE[v]; }));
      for (var i = 0; i < it.obtain.length; i++) {
        var ob = it.obtain[i];
        heu.push(ob.loc, ob.locDe);
        // Bestaetigte Fundorte: System und Ortsnamen, wie sie im Blatt stehen.
        if (ob.wo) Object.keys(ob.wo).forEach(function (k) {
          heu.push((FUNDORTE.systeme || {})[k] || k);
          ob.wo[k].forEach(function (n) { if (n !== '*') heu.push(n); });
        });
      }
      it._h = heu.filter(Boolean).join('\n').toLowerCase();
      BYID[it.id] = it;
    });
    // Name A–Z, das Grundmodell vor seinen Varianten: Karna "Alpine Sunset"
    // Rifle steht hinter Karna Rifle, nicht davor. Eine Variante traegt
    // ihren Zusatz in Anfuehrungszeichen mitten im Namen.
    ITEMS.forEach(function (it) {
      var b = it._n.replace(/\s+["\u201c\u201e][^"\u201c\u201d\u201e]+["\u201c\u201d]\s*/g, ' ').trim();
      it._basis = b;
      it._var = b !== it._n.trim() ? 1 : 0;
    });
    var ord = ITEMS.slice().sort(function (a, b) {
      return COLL.compare(a._basis, b._basis) || a._var - b._var || COLL.compare(a._n, b._n) || (a.id < b.id ? -1 : 1);
    });
    ord.forEach(function (it, i) { it._o = i; });
    if (SU) sucheAn();
    SETLISTE.forEach(function (s) { s._h = [s.name, s.manufacturer, s.weight].filter(Boolean).join('\n').toLowerCase(); });
    SETLISTE.sort(function (a, b) { return COLL.compare(a.name, b.name); });
  }

  /* ---------- Zustand ---------- */
  var S = {
    tab: 'items', gruppe: null, blatt: null, q: '', art: 'all', gr: null, pk: null, sel: null, ziel: null, wk: null,
    set: null, sort: 'relevanz', ansicht: 'kacheln', item: null, satz: null
  };
  var QW = [];          // Suchwoerter
  var TREFFER = [];     // gefilterte, sortierte Items bzw. Sets
  var GEZEIGT = 0;      // gezeichnete Kacheln
  var STAPEL = [];      // Zurueck-Weg im Blatt
  var erstesBild = true;

  /* ---------- Smart Search (Suchkern wie im Schiffsfinder) ---------- */
  // Derselbe Kern wie die Suche im Hangar (assets/smart-suche.js): Begriffe,
  // die das Vokabular kennt (C.suche, Hersteller aus dem Katalog), werden
  // Eingrenzungen und stehen als Chips ueber den Treffern; der Rest sind
  // freie Woerter mit Rangfolge (Name vor Hersteller vor Kategorie; ganzes
  // Wort vor Anfang vor Teilstueck vor Tippfehler). Ein erkannter Begriff
  // zaehlt auch, wenn er im Namen steht („pyro“ findet das Pyro-Werkzeug).
  // Laedt der Kern nicht, sucht die Werkbank wie zuvor nach Teilstuecken.
  var SU = null;          // der Suchkern, sobald geladen
  var VOK = null;         // Vokabular samt Herstellern
  var KAT_C = karte();    // kat-Schluessel -> Kategorien dahinter
  var P = null;           // gelesene Suche { hits, words, arten }
  var PG = 0;             // Generation der Suche (Merker an den Items)
  var TYPO = [];          // je freiem Wort: Tippfehler zaehlen?
  var HLW = [];           // Woerter zum Hervorheben
  var wegeWarten = 0;     // letzter Aufruf, der auf die Wege wartet
  var BEGRIFF_WORTE = karte(); // Art|Schluessel -> einzelne Woerter des Begriffs
  var ARTEN = ['kat', 'grp', 'art', 'pk', 'sel', 'sys', 'maker'];
  // „s3“, „S 3“, „size 3“, „Größe 3“: Groesse 0 bis 12.
  var GROESSE = { kind: 'size', re: /\s(?:s|size|grosse|groesse|gr\.?)\s*(\d|1[0-2])(?=\s)/g, key: function (n) { return Number(n); } };
  var MUSTER = [];
  var SYS_NAME = { stanton: 'Stanton', pyro: 'Pyro', nyx: 'Nyx' };

  function ladeSuche() {
    if (!C.sucheUrl) return Promise.resolve();
    return import(C.sucheUrl).then(function (m) {
      if (SU) return;
      SU = m;
      MUSTER = [GROESSE, m.preisMuster()];
      // Kam der Kern erst nach dem Katalog (Frist in ladeKatalog), greift
      // die Smart-Suche jetzt, mit dem, was schon im Suchfeld steht.
      if (bereit && !ladeFehler) { sucheAn(); anwenden({ ohneUrl: true }); }
    }).catch(function (e) {
      console.warn('Items-Werkbank: Suchkern nicht geladen, Suche ohne Erkennung.', e);
      SU = null;
    });
  }
  function sucheAn() {
    ITEMS.forEach(function (it) { it._mk = mfrName(it.game && it.game.manufacturer); suchFelder(it); });
    bauVokabular();
  }
  // Was ein freies Wort an einem Item trifft (wortWert in smart-suche.js).
  function suchFelder(it) {
    var g = it.game || {};
    var roh = SU.fold(it._n + (it._alt ? ' ' + it._alt : '')).split(' ').filter(Boolean);
    var name = roh.slice();
    roh.forEach(function (w) { w.split(/[-/.]/).forEach(function (x) { if (x && name.indexOf(x) < 0) name.push(x); }); });
    var st = setOf(it);
    var tags = SU.fold([it._gr ? it._gr.n : '', it._b ? it._b.n : '', g.class, g.subType, st && st.name].filter(Boolean).join(' ')).split(' ').filter(Boolean);
    var mk = it._mk ? SU.fold(it._mk).split(' ') : [];
    var voll = SU.fold(it._h);
    it._sw = { name: name, f: [[name, 100, 80, 35], [mk, 60, 45, 20], [tags, 40, 30, 15]], voll: voll, kurz: ' ' + voll.replace(/[^a-z0-9]+/g, ' ') + ' ' };
  }
  // Wie wortWert, dazu kurze Woerter („18“ in „Area 18“) als ganzes Wort im
  // ganzen Text: wortWert nimmt dort erst ab drei Zeichen Teilstuecke.
  function wortTrifft(wort, it, typos) {
    var v = SU.wortWert(wort, it._sw.f, it._sw.voll, typos);
    if (!v && wort.length < 3 && it._sw.kurz.indexOf(' ' + wort + ' ') >= 0) v = 40;
    return v;
  }
  function bauVokabular() {
    var V = C.suche || {};
    VOK = { maker: [], nick: {} };
    ['kat', 'grp', 'art', 'pk', 'sel', 'sys'].forEach(function (k) { VOK[k] = V[k] || []; });
    VOK.kat.forEach(function (e) { KAT_C[e.k] = e.c || [e.k]; });
    // Deutsche Woerter fuer englische Namensteile („gewehr“ -> „rifle“).
    Object.keys(V.nick || {}).forEach(function (k) { VOK.nick[SU.fold(k)] = V.nick[k]; });
    // Hersteller mit vollem Namen; das erste Wort allein nur, wenn es eindeutig
    // ist und weder Ort („Hurston“) noch schon ein Begriff.
    var schon = karte(), orte = karte(), zahl = karte(), erst = karte();
    ARTEN.forEach(function (k) { (VOK[k] || []).forEach(function (e) { e.w.forEach(function (w) { schon[SU.fold(w)] = 1; }); }); });
    ITEMS.forEach(function (it) {
      it.obtain.forEach(function (o) { SU.fold(o.loc).split(/[\s\-–,()]+/).forEach(function (w) { if (w) orte[w] = 1; }); });
      if (it._mk) zahl[it._mk] = (zahl[it._mk] || 0) + 1;
    });
    var namen = Object.keys(zahl).filter(function (n) { return /[a-z]/.test(n); });
    namen.forEach(function (n) { var e = SU.fold(n).split(' ')[0]; erst[e] = (erst[e] || 0) + 1; });
    namen.forEach(function (n) {
      var f = SU.fold(n), e = f.split(' ')[0], wl = [f];
      if (e !== f && e.length >= 4 && erst[e] === 1 && !orte[e] && !schon[e]) wl.push(e);
      VOK.maker.push({ k: n, w: wl });
    });
    // „Helm“ und „helmet“ meinen dasselbe; steht eines davon im Namen, ist
    // das Item benannt, gleich in welcher Sprache gesucht wurde.
    ARTEN.forEach(function (k) {
      (VOK[k] || []).forEach(function (e) {
        var ws = BEGRIFF_WORTE[k + '|' + e.k] || (BEGRIFF_WORTE[k + '|' + e.k] = []);
        e.w.forEach(function (w) { var f = SU.fold(w); if (f.indexOf(' ') < 0 && ws.indexOf(f) < 0) ws.push(f); });
      });
    });
  }
  function liesSuche() {
    P = null; HLW = QW;
    if (!SU || !VOK || !S.q) return;
    var r = SU.erkenne(S.q, VOK, ARTEN, MUSTER);
    // Chips in der Folge, in der die Begriffe in der Suche stehen.
    var fq = ' ' + SU.fold(S.q) + ' ';
    r.hits.sort(function (a, b) { return fq.indexOf(' ' + a.t + ' ') - fq.indexOf(' ' + b.t + ' '); });
    var arten = karte(), folge = [];
    r.hits.forEach(function (h) {
      if (!arten[h.kind]) { arten[h.kind] = []; folge.push(arten[h.kind]); }
      arten[h.kind].push(h);
    });
    P = { hits: r.hits, words: r.words, arten: folge, kauf: null };
    // „Pyro unter 10k“: in Pyro fuer hoechstens 10k kaufen, nicht irgendwo
    // unter 10k und in Pyro zu finden. Mehrere Grenzen gelten wie in
    // trefferWert als „oder“, es zaehlt also die hoechste.
    if (arten.sys && arten.price) {
      P.kauf = {
        sys: arten.sys.map(function (h) { return h.key; }),
        max: Math.max.apply(null, arten.price.map(function (h) { return h.key; }))
      };
    }
    PG++;
    // Tippfehler nur fuer ein Wort, das ohne sie kein Item trifft (sonst
    // faende „helm“ auch „holm“), wie im Schiffsfinder.
    TYPO = r.words.map(function (w) {
      for (var i = 0; i < ITEMS.length; i++) if (wortTrifft(w, ITEMS[i], false)) return false;
      return true;
    });
    HLW = r.words.slice();
    r.hits.forEach(function (h) { if (h.kind !== 'price' && h.kind !== 'size') h.t.split(' ').forEach(function (x) { HLW.push(x); }); });
  }
  function imSystem(it, sys) {
    for (var i = 0; i < it.obtain.length; i++) {
      var ss = zeilenSysteme(it.obtain[i]);
      for (var k = 0; k < ss.length; k++) if (ss[k].toLowerCase() === sys) return true;
    }
    return false;
  }
  function erfuellt(it, h) {
    var g = it.game || {};
    switch (h.kind) {
      case 'kat': return (KAT_C[h.key] || []).indexOf(it.category) >= 0;
      case 'grp': return it._root === h.key;
      case 'art': return hasKind(it, h.key);
      case 'pk': return g.weight === h.key;
      case 'sel': return g.rarity === h.key;
      case 'sys': return imSystem(it, h.key);
      case 'maker': return it._mk === h.key;
      case 'size': return it._sz.indexOf(h.key) >= 0;
      case 'price': return it._p != null && it._p <= h.key;
    }
    return false;
  }
  // Ein Laden im gesuchten System verkauft es hoechstens zum Preis. Traegt
  // das Item das System im Namen („Pyro“-Werkzeug), zaehlt der Preis allein.
  function kaufbarIn(it, k) {
    for (var i = 0; i < P.hits.length; i++) if (P.hits[i].kind === 'sys' && benannt(it, P.hits[i])) return it._p != null && it._p <= k.max;
    return it.obtain.some(function (o) {
      if (o.price == null || !(o.price > 0) || o.price > k.max) return false;
      var ss = zeilenSysteme(o);
      for (var j = 0; j < ss.length; j++) if (k.sys.indexOf(ss[j].toLowerCase()) >= 0) return true;
      return false;
    });
  }
  // Sucht der Besucher ein System („Helm Pyro unter 10k“), zeigt die Karte
  // die Bezugszeile dort (die guenstigste, mit Preisgrenze nur bis dahin)
  // statt der ersten. null: keine Systemsuche, oder das System steht im Namen.
  function suchZeile(it) {
    if (!P || !P.hits) return null;
    var sys = [], i;
    for (i = 0; i < P.hits.length; i++) {
      if (P.hits[i].kind !== 'sys') continue;
      if (benannt(it, P.hits[i])) return null;
      sys.push(String(P.hits[i].key).toLowerCase());
    }
    if (!sys.length) return null;
    var best = null;
    it.obtain.forEach(function (o) {
      var ss = zeilenSysteme(o), drin = false;
      for (var j = 0; j < ss.length; j++) if (sys.indexOf(ss[j].toLowerCase()) >= 0) drin = true;
      if (!drin) return;
      var pr = o.price > 0 ? o.price : null;
      if (P.kauf && (pr == null || pr > P.kauf.max)) return;
      var bp = best && best.price > 0 ? best.price : null;
      if (!best || (pr != null && (bp == null || pr < bp))) best = o;
    });
    return best;
  }
  // Was die Karte bei einer Systemsuche zeigt und wonach „Preis“ sortiert:
  // die Zeile dort, ohne Preis keiner (kein auswaertiger neben einem Ort
  // dort); ohne Systemsuche der guenstigste Preis ueberhaupt.
  function kartenZeile(it) {
    if (!P || !it.obtain.length) return null;
    if (it._zg !== PG) { it._zg = PG; it._zz = suchZeile(it); }
    return it._zz;
  }
  function kartenPreis(it) {
    var zz = kartenZeile(it);
    return zz ? (zz.price > 0 ? zz.price : null) : it._p;
  }
  function benannt(it, h) {
    if (h.kind === 'price' || h.kind === 'size') return false;
    var ws = h.t.split(' '), i;
    for (i = 0; i < ws.length && it._sw.name.indexOf(ws[i]) >= 0; i++);
    if (i === ws.length) return true;
    var alle = BEGRIFF_WORTE[h.kind + '|' + h.key] || [];
    for (i = 0; i < alle.length; i++) if (it._sw.name.indexOf(alle[i]) >= 0) return true;
    return false;
  }
  // Guete eines Items fuer die Suche, 0 = kein Treffer. Begriffe einer Art
  // gelten als „oder“ („helm rucksack“), verschiedene Arten als „und“; jedes
  // freie Wort muss treffen.
  function trefferWert(it) {
    if (it._pg === PG) return it._pw;
    var sum = 0, i, j;
    for (i = 0; i < P.arten.length && sum >= 0; i++) {
      var best = 0, gr = P.arten[i];
      for (j = 0; j < gr.length; j++) best = Math.max(best, benannt(it, gr[j]) ? 100 : erfuellt(it, gr[j]) ? 10 : 0);
      sum = best ? sum + best : -1;
    }
    for (i = 0; i < P.words.length && sum >= 0; i++) {
      var v = wortTrifft(P.words[i], it, TYPO[i]);
      sum = v ? sum + v : -1;
    }
    if (sum > 0 && P.kauf && !kaufbarIn(it, P.kauf)) sum = 0;
    it._pg = PG; it._pw = sum > 0 ? sum : 0;
    return it._pw;
  }
  function begriffText(h) {
    if (h.kind === 'kat') { var b = B_CAT[(KAT_C[h.key] || [])[0]]; return b ? b.n : h.t; }
    if (h.kind === 'grp') return G_ROOT[h.key] ? G_ROOT[h.key].n : h.t;
    if (h.kind === 'art') return artLabel(h.key);
    if (h.kind === 'pk') return weightLabel(h.key);
    if (h.kind === 'sel') return rarityLabel(h.key);
    if (h.kind === 'sys') return SYS_NAME[h.key] || h.t;
    if (h.kind === 'maker') return h.key;
    if (h.kind === 'size') return 'S' + h.key;
    if (h.kind === 'price') return w('qPreis').replace('{n}', fmt(h.key));
    return h.t;
  }
  function begriffFarbe(h) {
    if (h.kind === 'kat') { var b = B_CAT[(KAT_C[h.key] || [])[0]]; return b ? b.gr.f : null; }
    if (h.kind === 'grp') return G_ROOT[h.key] ? G_ROOT[h.key].f : null;
    return null;
  }

  function trifft(h) {
    for (var i = 0; i < QW.length; i++) if (h.indexOf(QW[i]) < 0) return false;
    return true;
  }
  function passt(it, ohne) {
    if (S.blatt) { if (it.category !== S.blatt.k) return false; }
    else if (S.gruppe && it._root !== S.gruppe.r) return false;
    if (ohne !== 'art' && S.art !== 'all' && !hasKind(it, S.art)) return false;
    if (ohne !== 'gr' && S.gr != null && it._sz.indexOf(S.gr) < 0) return false;
    if (ohne !== 'pk' && S.pk && !(it.game && it.game.weight === S.pk)) return false;
    if (ohne !== 'sel' && S.sel && !(it.game && it.game.rarity === S.sel)) return false;
    if (ohne !== 'ziel' && S.ziel && it._trk.indexOf(S.ziel) < 0) return false;
    if (ohne !== 'wk' && S.wk && !hilft(it, S.wk)) return false;
    if (S.set && !(it.game && it.game.setId === S.set)) return false;
    if (P) { if (!trefferWert(it)) return false; }
    else if (QW.length && !trifft(it._h)) return false;
    return true;
  }
  // Wie gut trifft der Name (oder der Zweitname) die Suche? 0 genau, 1 beginnt damit, 2 alle
  // Woerter am Wortanfang, 3 alle Woerter irgendwo, 4 nur Hersteller, Ort usw.
  function suchRang(it) {
    var r = nameRang(it._n);
    return it._alt ? Math.min(r, nameRang(it._alt)) : r;
  }
  function nameRang(name) {
    var n = name.toLowerCase(), q = QW.join(' ');
    if (n === q) return 0;
    if (n.indexOf(q) === 0) return 1;
    var anfang = true;
    for (var i = 0; i < QW.length; i++) {
      var k = n.indexOf(QW[i]);
      if (k < 0) return 4;
      if (k > 0 && /[0-9a-z\u00c0-\u024f]/i.test(n.charAt(k - 1))) anfang = false;
    }
    return anfang ? 2 : 3;
  }
  function sortiere(list) {
    var s = S.sort;
    if (s === 'relevanz') {
      // Wirkung gewaehlt: das Staerkste zuerst (Prozent vor additiv, das hat keine Einheit)
      if (S.wk) return list.sort(function (a, b) { return wirkRang(b, S.wk) - wirkRang(a, S.wk) || a._o - b._o; });
      if (P) return list.sort(function (a, b) { return trefferWert(b) - trefferWert(a) || a._r - b._r || a._o - b._o; });
      if (QW.length) list.forEach(function (it) { it._sr = suchRang(it); });
      return list.sort(function (a, b) {
        return (QW.length ? a._sr - b._sr : 0) || a._r - b._r || a._o - b._o;
      });
    }
    if (s === 'name') return list.sort(function (a, b) { return a._o - b._o; });
    if (s === 'name-z') return list.sort(function (a, b) { return b._o - a._o; });
    if (s === 'wert') return list.sort(function (a, b) {
      var na = a._ps ? a._ps.n : null, nb = b._ps ? b._ps.n : null;
      if (na == null && nb == null) return a._o - b._o;
      if (na == null) return 1;
      if (nb == null) return -1;
      return nb - na || a._o - b._o;
    });
    var auf = s === 'preis';
    list.forEach(function (it) { it._sp = kartenPreis(it); });
    return list.sort(function (a, b) {
      if (a._sp == null && b._sp == null) return a._o - b._o;
      if (a._sp == null) return 1;
      if (b._sp == null) return -1;
      return (auf ? a._sp - b._sp : b._sp - a._sp) || a._o - b._o;
    });
  }
  function setPasst(s) {
    if (S.pk && s.weight !== S.pk) return false;
    if (QW.length && !trifft(s._h)) return false;
    return true;
  }

  /* ---------- Treffer ---------- */
  var io = null;
  function beobachter() {
    if (io) io.disconnect();
    if (!('IntersectionObserver' in window)) return;
    var oy = getComputedStyle(el.gitter).overflowY;
    io = new IntersectionObserver(function (es) {
      for (var i = 0; i < es.length; i++) if (es[i].isIntersecting) { mehr(); break; }
    }, { root: oy === 'auto' || oy === 'scroll' ? el.gitter : null, rootMargin: '0px 0px 600px 0px' });
    var m = el.gitter.querySelector('.wz-mehr');
    if (m) io.observe(m);
  }

  // Sets kennen keinen Wert und keinen Preis: dort stehen nur die
  // Sortierungen zur Wahl, die auch wirken. S.sort bleibt fuer den
  // Reiter Items stehen.
  var SORT_SETS = { relevanz: 1, name: 1, 'name-z': 1 };
  function sortWahl() {
    var sets = S.tab === 'sets';
    Array.prototype.forEach.call(el.sort.options, function (o) {
      var weg = sets && !SORT_SETS[o.value];
      o.hidden = weg; o.disabled = weg;
    });
    el.sort.value = sets && !SORT_SETS[S.sort] ? 'relevanz' : S.sort;
  }

  function anwenden(opt) {
    opt = opt || {};
    QW = S.q.toLowerCase().split(/\s+/).filter(Boolean);
    // Vor dem Katalog gibt es nichts zu durchsuchen: weder „Nichts gefunden“
    // noch eine geleerte Trefferliste, solange er laedt, und beim Ladefehler
    // bleibt der Fehler stehen. Der Stand S gilt, sobald der Katalog da ist.
    if (!bereit) { if (ladeFehler) zeigeLadefehler(); return; }
    liesSuche();
    // Ein System („pyro“) braucht die Zuordnung der Verkaufsstellen
    // (/items-wege.json); bis sie da ist, bleibt die Liste, wie sie war.
    // Danach zeichnet nur der letzte wartende Aufruf, einmal, auch wenn der
    // Abruf scheiterte; die naechste Suche versucht es dann erneut.
    if (P && !WEGE && C.wegeUrl && !opt.nachWege && P.hits.some(function (h) { return h.kind === 'sys'; })) {
      var nr = ++wegeWarten, weiter = { nachWege: true };
      Object.keys(opt).forEach(function (k) { if (!(k in weiter)) weiter[k] = opt[k]; });
      ladeWege().then(function () { if (nr === wegeWarten) anwenden(weiter); });
      return;
    }
    sortWahl();
    if (S.tab === 'sets') {
      TREFFER = SETLISTE.filter(setPasst);
      if (S.sort === 'name-z') TREFFER.reverse();
    } else {
      TREFFER = sortiere(ITEMS.filter(function (it) { return passt(it); }));
    }
    zeichneTreffer(opt);
    zeichneZahl();
    zeichneFilter();
    zeichneLeiste();
    zeichneChips();
    if (!opt.ohneUrl) schreibeUrl();
  }

  function hl(text) {
    var t = String(text);
    if (!HLW.length) return esc(t);
    var low = t.toLowerCase(), marks = [];
    HLW.forEach(function (q) {
      var i = low.indexOf(q);
      if (i >= 0) marks.push([i, i + q.length]);
    });
    if (!marks.length) return esc(t);
    marks.sort(function (a, b) { return a[0] - b[0]; });
    var out = '', pos = 0;
    marks.forEach(function (m) {
      if (m[0] < pos) return;
      out += esc(t.slice(pos, m[0])) + '<mark>' + esc(t.slice(m[0], m[1])) + '</mark>';
      pos = m[1];
    });
    return out + esc(t.slice(pos));
  }

  // Vorschaubild der Karte: ein Standbild des 3D-Modells oben rechts, damit
  // man das Item schon in der Liste erkennt (Krisz 03.12.2026, live seit
  // 05.12.2026). Welche Items eins haben, sagt die Bildliste (C.bilderListe,
  // src/lib/item3d.ts); sie laedt mit dem Katalog. Items ohne Bild behalten
  // nur ihr Kategorie-Zeichen. Das Bild kommt aus der Ablage, die nur an
  // VerseBase-Seiten ausliefert: crossorigin schickt dafuer die Herkunft mit.
  // Laedt ein Bild nicht, faellt die Karte still auf das Zeichen zurueck.
  var BILDER = null, bilderLaeuft = null;
  function bildVon(it) { return (BILDER && BILDER[it.id]) || null; }
  function bildHtml(url) {
    return '<img class="wz-k__bild" src="' + esc(url) + '" alt="" width="84" height="84" loading="lazy" decoding="async" crossorigin="anonymous" draggable="false">';
  }
  // Kam die Liste erst nach dem ersten Zeichnen, bekommen die schon
  // gezeichneten Karten ihr Bild nachgereicht.
  function bilderNachtragen() {
    if (!BILDER) return;
    el.gitter.classList.add('mit-bildern');
    Array.prototype.forEach.call(el.gitter.querySelectorAll('.wz-k[data-id]:not(.has-bild)'), function (k) {
      var url = BILDER[k.getAttribute('data-id')];
      if (!url) return;
      k.classList.add('has-bild');
      k.insertAdjacentHTML('afterbegin', bildHtml(url));
    });
  }
  // Fehler steigen nicht auf; im Einfangen sieht sie das Gitter trotzdem.
  // Das Item verliert sein Bild fuer diesen Besuch, damit das naechste
  // Zeichnen (Suche, Filter) nicht wieder ein kaputtes Bild setzt.
  el.gitter.addEventListener('error', function (e) {
    var b = e.target;
    if (!b || !b.classList || !b.classList.contains('wz-k__bild')) return;
    var k = b.closest('.wz-k');
    if (k) {
      k.classList.remove('has-bild');
      if (BILDER) delete BILDER[k.getAttribute('data-id')];
    }
    b.remove();
  }, true);
  // Bildliste: { base, ordner, bilder: { id: wert } }; wert ist die
  // Kennung (8 hex, Datei <id>.<kennung>.webp) oder der ganze Stamm.
  function ladeBilder() {
    if (!C.bilderListe || BILDER || bilderLaeuft) return;
    bilderLaeuft = fetch(C.bilderListe)
      .then(function (r) {
        if (!r.ok) throw new Error('bilder http ' + r.status);
        return r.json();
      })
      .then(function (l) {
        var basis = String((l && l.base) || ''), ordner = l && l.ordner, je = (l && l.bilder) || {};
        if (!/^(?:https:\/\/|\/)/.test(basis) || typeof ordner !== 'string' || !/^[a-z0-9]+\/$/.test(ordner)) return;
        if (basis.slice(-1) !== '/') basis += '/';
        var bm = karte(), n = 0;
        Object.keys(je).forEach(function (id) {
          var v = String(je[id]);
          if (!/^[a-z0-9][a-z0-9.-]*$/.test(id)) return;
          var stamm = /^[0-9a-f]{8}$/.test(v) ? id + '.' + v : /^[a-z0-9][a-z0-9.-]*$/.test(v) ? v : '';
          if (stamm) { bm[id] = basis + ordner + stamm + '.webp'; n++; }
        });
        // Leere Liste (noch kein Bild gerendert): Liste ohne Bildspalte.
        if (!n) return;
        BILDER = bm;
        bilderNachtragen();
      })
      .catch(function () { /* ohne Bilder: Karten zeigen ihr Zeichen */ })
      .then(function () { bilderLaeuft = null; });
  }

  // Bergbau: Vorteile und Nachteile als Marken auf der Karte, Vorteile zuerst
  function wirkMarken(it) {
    var gut = [], schlecht = [];
    WIRK.forEach(function (x) {
      var v = wirkWert(it, x.k);
      if (!v) return;
      var besser = v.v * x.r > 0;
      (besser ? gut : schlecht).push('<li class="wz-tag wz-wirk ' + (besser ? 'is-besser' : 'is-schlechter') + '" title="' +
        esc(tr(x.zeile, x.k) + ' ' + wirkText(v)) + '">' + esc(tr(x.kurz, x.k) + ' ' + wirkText(v)) +
        '<span class="wz-sr"> (' + esc(besser ? w('wirkBesser') : w('wirkSchlechter')) + ')</span></li>');
    });
    return gut.join('') + schlecht.join('');
  }

  function kachel(it) {
    var g = it.game;
    var pfad = '<span>' + esc(it._gr ? it._gr.n : it._root) + '</span>';
    if (it._b && it.category.indexOf('/') > 0) pfad += '<span>' + esc(it._b.n) + '</span>';
    // Mit gewaehlter Wirkung zeigt die Marke oben deren Wert (danach sortiert die Liste)
    var wk = S.wk && wirkWert(it, S.wk);
    var wert = wk ? '<span class="wz-k__wert" title="' + esc(tr(WIRK_K[S.wk].zeile, S.wk)) + '">' + esc(wirkText(wk)) + '</span>'
      : it._ps ? '<span class="wz-k__wert" title="' + esc(it._ps.l + (it._ps.d ? ' · ' + it._ps.dt : '')) + '">' + (it._ps.d ? dmgZeichen(it._ps.d) : '') + esc(it._ps.v) + (it._ps.d ? '<span class="wz-sr"> ' + esc(it._ps.dt) + '</span>' : '') + '</span>' : '';
    var name = it._page
      ? '<a href="' + esc(itemUrl(it)) + '">' + hl(it._n) + '</a>'
      : '<span>' + hl(it._n) + '</span>';
    var meta = [];
    if (g) {
      if (mfrName(g.manufacturer)) meta.push(mfrName(g.manufacturer));
      if (g.weight) meta.push(weightLabel(g.weight));
      if (hasGradeSemantics(it)) {
        var sl = sizeLabel(it); if (sl) meta.push(sl);
        if (g.grade && hasMeaningfulGrade(it)) meta.push('Grade ' + g.grade);
      }
    }
    var tags = '';
    // Verfolgungssignal vorn, mit Zeichen und Farbe je Art
    it._trk.forEach(function (v) {
      tags += '<li class="wz-tag wz-trk" data-trk="' + v + '" title="' + esc(tr('statTracking', 'Verfolgungssignal') + ': ' + trkLabel(v)) + '">' + trkZeichen(v) +
        '<span class="wz-sr">' + esc(tr('statTracking', 'Verfolgungssignal')) + ': </span>' + esc(trkLabel(v)) + '</li>';
    });
    if (g && g.rarity) tags += '<li class="wz-tag" data-sel="' + esc(g.rarity) + '">' + esc(rarityLabel(g.rarity)) + '</li>';
    if (g && g.stats && (g.stats.bergbau || g.stats.bergbauPlus)) tags += wirkMarken(it);
    var st = setOf(it);
    if (st && st.id !== S.set) tags += '<li><button type="button" class="wz-tag" data-set="' + esc(st.id) + '" title="' + esc(tr('facetSet', 'Set')) + '"><span class="wi wi--layers" aria-hidden="true"></span>' + esc(st.name) + '</button></li>';
    var preis, ort, erz;
    var zz = kartenZeile(it);
    // Unter der Fundart „Ab Werk“ zeigt jede Karte die Schiffe, auch wenn das
    // Item zusaetzlich im Shop liegt: das ist es, wonach gefiltert wurde.
    var sw = abWerk(it), werkVorn = !!sw && S.art === 'stock';
    if (werkVorn) {
      preis = '<span class="wz-k__preis is-still">' + esc(tr('kindStock', 'Ab Werk')) + '</span>';
    } else if (zz) {
      preis = zz.price > 0
        ? '<span class="wz-k__preis">' + esc(auec(zz.price)) + '</span>'
        : '<span class="wz-k__preis is-still">' + esc(kindLabel(zz.kind)) + '</span>';
    } else if (it._p != null) {
      preis = '<span class="wz-k__preis">' + (it.obtain.length > 1 ? esc(tr('priceFrom', 'ab')) + ' ' : '') + esc(auec(it._p)) + '</span>';
    } else if (it.obtain.length) {
      var nurEx = it.obtain.every(function (o) { return o.kind === 'exclusive'; });
      preis = '<span class="wz-k__preis is-still">' + esc(nurEx ? tr('kindExclusive', 'Exklusiv') : tr('lootOnly', 'Nur Loot')) + '</span>';
    } else if (sw) {
      preis = '<span class="wz-k__preis is-still">' + esc(tr('kindStock', 'Ab Werk')) + '</span>';
    } else {
      preis = '<span class="wz-k__preis is-still">' + esc(tr('noTradeData', 'Keine Handelsdaten')) + '</span>';
    }
    if (it.obtain.length && !werkVorn) {
      var extra = it.obtain.length - 1, zeile = zz || it.obtain[0];
      ort = '<span class="wz-k__ort" title="' + esc(obtainText(zeile)) + '"><span class="wi wi--pick" aria-hidden="true"></span><span>' + esc(obtainText(zeile)) + '</span>' + (extra > 0 ? '<i>+' + extra + '</i>' : '') + '</span>';
    } else if (sw) {
      // Ab Werk: das erste Schiff, die uebrigen als Zahl (wie die Bezugszeilen).
      var swText = sw.slice(0, 8).join(', ') + (sw.length > 8 ? ' …' : '');
      ort = '<span class="wz-k__ort" data-ab-werk="' + sw.length + '" title="' + esc(swText) + '"><span class="wi wi--ship" aria-hidden="true"></span><span>' + esc(sw[0]) + '</span>' + (sw.length > 1 ? '<i>+' + (sw.length - 1) + '</i>' : '') + '</span>';
    } else if ((erz = erzVon(it))) {
      ort = '<span class="wz-k__ort"><span class="wi wi--mining" aria-hidden="true"></span><span>' + esc(erz.n ? tr('oreCard', 'Abbau · {n} Fundorte').replace('{n}', fmt(erz.n)) : tr('oreCardOhne', 'Abbau')) + '</span></span>';
    } else {
      ort = '<span class="wz-k__ort is-still"><span>' + esc(tr('noSourceData', 'Kein Fundort bekannt')) + '</span></span>';
    }
    var sel = S.item === it.id ? ' is-sel' : '';
    var bild = bildVon(it);
    return '<article class="wz-k' + sel + (bild ? ' has-bild' : '') + '" data-id="' + esc(it.id) + '" style="--kc:' + it._kc + '"' + (it._page ? '' : ' tabindex="0" role="button"') + '>' +
      (bild ? bildHtml(bild) : '') +
      '<div class="wz-k__kopf"><span class="wz-z" data-g="' + it._g + '" aria-hidden="true"></span><span class="wz-k__pfad">' + pfad + '</span>' + wert + '</div>' +
      '<h3 class="wz-k__name">' + name + '</h3>' +
      (meta.length ? '<p class="wz-k__meta">' + esc(meta.join(' · ')) + '</p>' : '') +
      (tags ? '<ul class="wz-k__tags">' + tags + '</ul>' : '') +
      '<div class="wz-k__fuss">' + preis + ort + '</div>' +
    '</article>';
  }

  function setKachel(s) {
    var slots = Object.keys(s.slots || {}).map(function (k) { return tr('slot' + k, k); });
    var komplett = s.coreSlots === 4;
    var marke = '<span class="wz-k__wert">' + esc(komplett ? w('setKomplett') : w('setTeilweise').replace('{n}', s.coreSlots)) + '</span>';
    var sel = S.satz === s.id ? ' is-sel' : '';
    return '<article class="wz-k' + sel + '" data-satz="' + esc(s.id) + '" tabindex="0" role="button" style="--kc:' + farbe('Armour') + '">' +
      '<div class="wz-k__kopf"><span class="wz-z" data-g="core" aria-hidden="true"></span><span class="wz-k__pfad"><span>' + esc(s.manufacturer || w('tabSets')) + '</span>' +
        (s.weight ? '<span>' + esc(weightLabel(s.weight)) + '</span>' : '') + '</span>' + marke + '</div>' +
      '<h3 class="wz-k__name"><span>' + hl(s.name) + '</span></h3>' +
      '<p class="wz-k__meta">' + esc(slots.join(' · ')) + '</p>' +
      '<div class="wz-k__fuss"><span class="wz-k__preis">' + esc(fmt(s.parts) + ' ' + (s.parts === 1 ? tr('setPiece', 'Teil') : tr('setPieces', 'Teile'))) + '</span>' +
        '<span class="wz-k__ort"><span>' + esc(w('setAnsehen')) + '</span><span class="wi wi--arrow" aria-hidden="true"></span></span></div>' +
    '</article>';
  }

  // Der Katalog kam nicht: das sagt die Liste, mit einem neuen Abruf, und
  // keine Suche ersetzt es durch „Nichts gefunden“ (anwenden prueft bereit).
  var GITTER_ANFANG = el.gitter.innerHTML;
  function zeigeLadefehler() {
    el.gitter.removeAttribute('aria-busy');
    el.gitter.innerHTML = '<div class="wz-leer" role="alert"><b>' + esc(w('ladeT')) + '</b><p>' + esc(tr('loadError', 'Die Item-Datenbank konnte nicht geladen werden.')) + '</p>' +
      '<button class="wz-knopf" type="button" data-neu-laden>' + esc(w('ladeK')) + '</button></div>';
  }
  el.gitter.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('[data-neu-laden]')) return;
    el.gitter.innerHTML = GITTER_ANFANG;
    ladeKatalog();
  });

  function zeichneTreffer(opt) {
    var g = el.gitter;
    g.removeAttribute('aria-busy');
    g.classList.toggle('is-liste', S.ansicht === 'liste');
    if (!TREFFER.length) {
      g.innerHTML = '<div class="wz-leer"><b>' + esc(w('leerT')) + '</b><p>' + esc(w('leerX')) + '</p>' +
        '<button class="wz-knopf" type="button" data-alles-weg>' + esc(w('leerK')) + '</button></div>';
      GEZEIGT = 0;
      beobachter();
      return;
    }
    GEZEIGT = Math.min(SCHRITT, TREFFER.length);
    // Steht die Auswahl (Item oder Set) weiter hinten, zeichne bis dorthin (tiefer Link).
    var ziel = opt.bisAuswahl ? (S.tab === 'sets' ? S.satz : S.item) : null;
    if (ziel) {
      for (var i = 0; i < TREFFER.length; i++) if (TREFFER[i].id === ziel) { GEZEIGT = Math.max(GEZEIGT, Math.min(TREFFER.length, i + 12)); break; }
    }
    var html = '';
    var bau = S.tab === 'sets' ? setKachel : kachel;
    for (var k = 0; k < GEZEIGT; k++) html += bau(TREFFER[k]);
    if (GEZEIGT < TREFFER.length) html += '<div class="wz-mehr" aria-hidden="true"></div>';
    g.innerHTML = html;
    if (!opt.halteRoll) g.scrollTop = 0;
    if (erstesBild) {
      erstesBild = false;
      if (!STILL.matches) {
        g.classList.add('wz-auf');
        setTimeout(function () { g.classList.remove('wz-auf'); }, Math.round(1400 * ZT));
      }
    } else if (!opt.still) {
      g.classList.remove('is-frisch');
      void g.offsetWidth;
      g.classList.add('is-frisch');
    }
    beobachter();
    if (window.VBScrollAffordance) window.VBScrollAffordance();
  }
  el.gitter.addEventListener('animationend', function (e) { if (e.target === el.gitter) el.gitter.classList.remove('is-frisch'); });

  function mehr() {
    if (GEZEIGT >= TREFFER.length) return;
    var bis = Math.min(TREFFER.length, GEZEIGT + SCHRITT);
    var bau = S.tab === 'sets' ? setKachel : kachel;
    var html = '';
    for (var k = GEZEIGT; k < bis; k++) html += bau(TREFFER[k]);
    GEZEIGT = bis;
    var m = el.gitter.querySelector('.wz-mehr');
    var tmp = document.createElement('div');
    tmp.innerHTML = html;
    var frag = document.createDocumentFragment();
    while (tmp.firstChild) {
      if (tmp.firstChild.classList && !STILL.matches) tmp.firstChild.classList.add('is-nach');
      frag.appendChild(tmp.firstChild);
    }
    el.gitter.insertBefore(frag, m);
    if (!m) return;
    if (GEZEIGT >= TREFFER.length) { m.remove(); return; }
    // Bleibt die Marke im Blick (hoher Schirm, kurze Kacheln), meldet der
    // Beobachter keinen Wechsel mehr: neu beobachten, dann misst er sofort.
    if (io) { io.unobserve(m); io.observe(m); }
  }
  el.gitter.addEventListener('animationend', function (e) {
    if (e.target.classList && e.target.classList.contains('is-nach')) e.target.classList.remove('is-nach');
  });

  var letzteZahl = null;
  function zeichneZahl() {
    var n = TREFFER.length;
    var txt = fmt(n);
    if (el.n.textContent !== txt) {
      el.n.textContent = txt;
      if (letzteZahl != null && !STILL.matches) {
        el.n.classList.remove('is-tick'); void el.n.offsetWidth; el.n.classList.add('is-tick');
      }
    }
    letzteZahl = n;
    el.nL.textContent = S.tab === 'sets' ? w('nSets') : w('nItems');
    // Gesetzte Eingrenzungen als Chips: ein Klick nimmt sie heraus.
    var c = [];
    function chip(key, text, kc, t) {
      c.push('<button type="button" class="wz-fchip' + (t != null ? ' wz-fchip--q' : '') + '" data-weg="' + key + '"' +
        (t != null ? ' data-t="' + esc(t) + '" aria-label="' + esc(w('qWeg').replace('{name}', text)) + '"' : '') +
        (kc ? ' style="--kc:' + kc + '"' : '') + '>' + (t != null ? '<span class="wi wi--search" aria-hidden="true"></span>' : '') +
        esc(text) + '<span class="wi wi--close" aria-hidden="true"></span></button>');
    }
    if (S.tab === 'items') {
      if (S.blatt) chip('kat', S.blatt.gr.n + ' / ' + S.blatt.n, S.blatt.gr.f);
      else if (S.gruppe) chip('kat', S.gruppe.n, S.gruppe.f);
      if (S.set && SETS[S.set]) chip('set', w('setFilter').replace('{name}', SETS[S.set].name));
      if (S.art !== 'all') chip('art', artLabel(S.art));
      if (S.gr != null) chip('gr', 'S' + S.gr);
      if (S.sel) chip('sel', rarityLabel(S.sel));
      if (S.ziel) chip('ziel', tr('statTracking', 'Verfolgungssignal') + ': ' + trkLabel(S.ziel));
      if (S.wk && WIRK_K[S.wk]) chip('wk', tr(WIRK_K[S.wk].filter, S.wk));
    }
    if (S.pk) chip('pk', weightLabel(S.pk));
    // Was die Suche erkannt hat; ein Klick nimmt den Begriff aus der Suche.
    // Stand der Begriff in mehreren Wortlauten da, nimmt der Chip alle heraus.
    if (P && S.tab === 'items') P.hits.forEach(function (h) { chip('q', begriffText(h), begriffFarbe(h), (h.alle || [h.t]).join('\n')); });
    el.aktiv.innerHTML = c.join('');
    // Im Reiter Sets wirkt nur die Panzerungsklasse; nur sie zaehlt.
    var nF = S.tab === 'sets' ? (S.pk ? 1 : 0)
      : (S.art !== 'all' ? 1 : 0) + (S.gr != null ? 1 : 0) + (S.pk ? 1 : 0) + (S.sel ? 1 : 0) + (S.ziel ? 1 : 0) + (S.wk ? 1 : 0);
    if (nF) el.fk.setAttribute('data-n', nF); else el.fk.removeAttribute('data-n');
    el.fZeigen.textContent = n ? w('zeigen').replace('{n}', fmt(n)) : w('keine');
    el.fZeigen.classList.toggle('is-leer', !n);
    messen();
  }

  /* ---------- Filter (Schublade) ---------- */
  var RAR = { Common: 1, Uncommon: 2, Rare: 3, Epic: 4, Legendary: 5 };
  var GEW = { Undersuit: 1, Light: 2, Medium: 3, Heavy: 4, SuperHeavy: 5, Flightsuit: 6 };
  function artLabel(a) {
    return { all: tr('kindAll', 'Alle'), buy: tr('kindBuy', 'Kaufbar'), loot: tr('kindLoot', 'Loot'), stock: tr('kindStock', 'Ab Werk'), exclusive: tr('kindExclusive', 'Exklusiv'), catalog: tr('kindCatalog', 'Nur Katalog') }[a] || a;
  }
  function zaehle(ohne, wert) {
    var m = {};
    for (var i = 0; i < ITEMS.length; i++) {
      var it = ITEMS[i];
      if (!passt(it, ohne)) continue;
      wert(it, m);
    }
    return m;
  }
  function fchip(attr, v, label, n, an, extra) {
    return '<button type="button" class="wz-f' + (n === 0 && !an ? ' is-null' : '') + '" data-' + attr + '="' + esc(v) + '" aria-pressed="' + (an ? 'true' : 'false') + '"' + (extra || '') + '>' + esc(label) + (n != null ? ' <em>' + fmt(n) + '</em>' : '') + '</button>';
  }
  var F_ATTR = ['art', 'gr', 'pk', 'sel', 'ziel', 'wk'];
  function zeichneFilter() {
    if (!bereit) return;
    // Die Knoepfe werden neu geschrieben; hatte einer den Fokus, bekommt
    // sein Nachfolger mit demselben Attribut und Wert ihn zurueck.
    var fa = document.activeElement, fokus = null;
    if (fa && fa.classList && fa.classList.contains('wz-f')) {
      F_ATTR.some(function (a) {
        if (fa.hasAttribute('data-' + a)) { fokus = [a, fa.getAttribute('data-' + a)]; return true; }
        return false;
      });
    }
    var sets = S.tab === 'sets';
    // Fundart
    var mA = sets ? {} : zaehle('art', function (it, m) {
      m.all = (m.all || 0) + 1;
      ['buy', 'loot', 'stock', 'exclusive', 'catalog'].forEach(function (k) { if (hasKind(it, k)) m[k] = (m[k] || 0) + 1; });
    });
    el.fArt.innerHTML = ['all', 'buy', 'loot', 'stock', 'exclusive', 'catalog'].map(function (k) {
      return fchip('art', k, artLabel(k), sets ? null : (mA[k] || 0), S.art === k);
    }).join('');
    // Groesse (nur Ausruestung mit echter Groesse)
    var mG = sets ? {} : zaehle('gr', function (it, m) {
      if (!hasGradeSemantics(it)) return;
      it._sz.forEach(function (s) { m[s] = (m[s] || 0) + 1; });
    });
    var gs = Object.keys(mG).map(Number).sort(function (a, b) { return a - b; });
    if (S.gr != null && gs.indexOf(S.gr) < 0) gs.push(S.gr);
    el.fGr.innerHTML = fchip('gr', 'alle', tr('kindAll', 'Alle'), null, S.gr == null) +
      gs.map(function (s) { return fchip('gr', s, 'S' + s, mG[s] || 0, S.gr === s); }).join('');
    // Panzerungsklasse
    var mP = {};
    if (sets) SETLISTE.forEach(function (s) { if (s.weight && (!QW.length || trifft(s._h))) mP[s.weight] = (mP[s.weight] || 0) + 1; });
    else mP = zaehle('pk', function (it, m) { var v = it.game && it.game.weight; if (v) m[v] = (m[v] || 0) + 1; });
    var ps = Object.keys(mP).sort(function (a, b) { return (GEW[a] || 99) - (GEW[b] || 99) || a.localeCompare(b); });
    if (S.pk && ps.indexOf(S.pk) < 0) ps.push(S.pk);
    el.fPk.innerHTML = fchip('pk', 'alle', tr('kindAll', 'Alle'), null, !S.pk) +
      ps.map(function (v) { return fchip('pk', v, weightLabel(v), mP[v] || 0, S.pk === v); }).join('');
    // Wirkung (Bergbau-Module und -Gadgets): was sie verbessern; ein Item mit
    // mehreren Vorteilen zaehlt unter jedem
    var mW = sets ? {} : zaehle('wk', function (it, m) {
      for (var i = 0; i < WIRK.length; i++) if (hilft(it, WIRK[i].k)) m[WIRK[i].k] = (m[WIRK[i].k] || 0) + 1;
    });
    var ws = WIRK.filter(function (x) { return mW[x.k] || S.wk === x.k; });
    el.fWk.innerHTML = fchip('wk', 'alle', tr('kindAll', 'Alle'), null, !S.wk) +
      ws.map(function (x) { return fchip('wk', x.k, tr(x.filter, x.k), mW[x.k] || 0, S.wk === x.k); }).join('');
    // Seltenheit
    var mS = sets ? {} : zaehle('sel', function (it, m) { var v = it.game && it.game.rarity; if (v) m[v] = (m[v] || 0) + 1; });
    var ss = Object.keys(mS).sort(function (a, b) { return (RAR[a] || 99) - (RAR[b] || 99); });
    if (S.sel && ss.indexOf(S.sel) < 0) ss.push(S.sel);
    el.fSel.innerHTML = fchip('sel', 'alle', tr('kindAll', 'Alle'), null, !S.sel) +
      ss.map(function (v) { return fchip('sel', v, rarityLabel(v), mS[v] || 0, S.sel === v, ' data-sel="' + esc(v) + '"'); }).join('');
    // Verfolgungssignal: nur gelenkte Raketen und Torpedos tragen eins
    var mZ = sets ? {} : zaehle('ziel', function (it, m) { it._trk.forEach(function (v) { m[v] = (m[v] || 0) + 1; }); });
    var zs = TRK.filter(function (v) { return mZ[v] || S.ziel === v; });
    el.fZiel.innerHTML = fchip('ziel', 'alle', tr('kindAll', 'Alle'), null, !S.ziel) +
      zs.map(function (v) { return fchip('ziel', v, trkLabel(v), mZ[v] || 0, S.ziel === v, ' data-trk="' + v + '"'); }).join('');
    // Im Reiter Sets wirken nur Suche und Panzerungsklasse.
    // Eine Gruppe ohne Werte (nur „Alle“) faellt weg, solange sie nichts filtert.
    [el.fArt, el.fGr, el.fSel].forEach(function (x) { x.closest('.wz-fg').hidden = sets; });
    el.fZiel.closest('.wz-fg').hidden = sets || !zs.length;
    if (!sets && !gs.length) el.fGr.closest('.wz-fg').hidden = true;
    el.fPk.closest('.wz-fg').hidden = !ps.length;
    el.fWk.closest('.wz-fg').hidden = sets || !ws.length;
    if (!sets && !ss.length) el.fSel.closest('.wz-fg').hidden = true;
    if (fokus) {
      var box = { art: el.fArt, gr: el.fGr, pk: el.fPk, sel: el.fSel, ziel: el.fZiel, wk: el.fWk }[fokus[0]];
      var neu = Array.prototype.find.call(box.children, function (b) { return b.getAttribute('data-' + fokus[0]) === fokus[1]; });
      if (neu) { try { neu.focus({ preventScroll: true }); } catch (e) {} }
    }
  }
  el.sch.addEventListener('click', function (e) {
    var b = e.target.closest('.wz-f');
    if (!b) return;
    if (b.hasAttribute('data-art')) S.art = b.getAttribute('data-art');
    else if (b.hasAttribute('data-gr')) { var v = b.getAttribute('data-gr'); S.gr = v === 'alle' ? null : Number(v); }
    else if (b.hasAttribute('data-pk')) { var p = b.getAttribute('data-pk'); S.pk = p === 'alle' ? null : p; }
    else if (b.hasAttribute('data-sel')) { var s = b.getAttribute('data-sel'); S.sel = s === 'alle' ? null : s; }
    else if (b.hasAttribute('data-ziel')) { var z = b.getAttribute('data-ziel'); S.ziel = TRK_KURZ[z] ? z : null; }
    else if (b.hasAttribute('data-wk')) { var wk = b.getAttribute('data-wk'); S.wk = wk === 'alle' || !WIRK_K[wk] ? null : wk; }
    anwenden();
  });
  function schublade(auf) {
    el.sch.classList.toggle('is-open', auf);
    el.fk.setAttribute('aria-expanded', auf ? 'true' : 'false');
  }
  el.fk.addEventListener('click', function () { schublade(!el.sch.classList.contains('is-open')); });
  el.schX.addEventListener('click', function () { schublade(false); el.fk.focus(); });
  el.fZeigen.addEventListener('click', function () { schublade(false); });
  el.fReset.addEventListener('click', function () { S.art = 'all'; S.gr = null; S.pk = null; S.sel = null; S.ziel = null; S.wk = null; anwenden(); });

  /* ---------- Leiste und Chips ---------- */
  function zeichneLeiste() {
    var aktivG = S.blatt ? S.blatt.gr : S.gruppe;
    el.rail.querySelectorAll('[data-kat]').forEach(function (a) {
      var k = a.getAttribute('data-kat');
      var an = S.tab === 'items' && (k === '' ? !S.gruppe && !S.blatt : !!S.blatt && S.blatt.s === k && a.closest('.wz-gr').getAttribute('data-root') === S.blatt.gr.r);
      a.classList.toggle('is-an', an);
      if (an) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    el.rail.querySelectorAll('.wz-gr').forEach(function (gr) {
      var kopf = gr.querySelector('.wz-gr__kopf');
      var g = G_ROOT[gr.getAttribute('data-root')];
      var istAktiv = S.tab === 'items' && aktivG === g;
      kopf.classList.toggle('is-an', istAktiv && !S.blatt);
      if (istAktiv && !gr.__zu) { gr.classList.add('is-offen'); kopf.setAttribute('aria-expanded', 'true'); }
    });
  }
  el.rail.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-kat]');
    if (a) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      var k = a.getAttribute('data-kat');
      if (!k) { waehleKat(null, null); return; }
      var g = G_ROOT[a.closest('.wz-gr').getAttribute('data-root')];
      var b = null;
      g.b.forEach(function (x) { if (x.s === k) b = x; });
      waehleKat(g, b);
      return;
    }
    var kopf = e.target.closest('.wz-gr__kopf');
    if (!kopf) return;
    var gr = kopf.closest('.wz-gr');
    var grp = G_SLUG[kopf.getAttribute('data-gruppe')];
    if (S.tab === 'items' && S.gruppe === grp && !S.blatt) {
      // Schon gewaehlt: nur auf- und zuklappen.
      var offen = !gr.classList.contains('is-offen');
      gr.classList.toggle('is-offen', offen);
      gr.__zu = !offen;
      kopf.setAttribute('aria-expanded', offen ? 'true' : 'false');
      return;
    }
    gr.__zu = false;
    waehleKat(grp, null);
  });

  function zeichneChips() {
    if (!el.chips) return;
    if (S.tab !== 'items') { el.chips.innerHTML = ''; return; }
    var aktivG = S.blatt ? S.blatt.gr : S.gruppe;
    var r1 = '<div class="wz-chips__reihe">' +
      '<button type="button" class="wz-chip' + (!aktivG ? ' is-an' : '') + '" data-chip="" style="--kc:var(--akz)"><span class="wz-z" data-g="grid4" aria-hidden="true"></span>' + esc(w('alle')) + '</button>' +
      GRUPPEN.map(function (g) {
        return '<button type="button" class="wz-chip' + (aktivG === g ? ' is-an' : '') + '" data-chip="' + esc(g.s) + '" style="--kc:' + g.f + '"><span class="wz-z" data-g="' + g.g + '" aria-hidden="true"></span>' + esc(g.n) + '<em>' + fmt(g.c) + '</em></button>';
      }).join('') + '</div>';
    var r2 = '';
    if (aktivG && aktivG.b.length > 1) {
      r2 = '<div class="wz-chips__reihe">' + aktivG.b.map(function (b) {
        return '<button type="button" class="wz-chip wz-chip--blatt' + (S.blatt === b ? ' is-an' : '') + '" data-chipblatt="' + esc(b.s) + '" style="--kc:' + aktivG.f + '">' + esc(b.n) + '<em>' + fmt(b.c) + '</em></button>';
      }).join('') + '</div>';
    }
    var alt = el.chips.querySelector('.wz-chips__reihe + .wz-chips__reihe');
    var x1 = el.chips.firstElementChild ? el.chips.firstElementChild.scrollLeft : 0;
    var x2 = alt ? alt.scrollLeft : 0;
    // Lag der Fokus auf einem Chip (Enter auf einer Gruppe), geht er an den
    // neuen Chip derselben Art und desselben Schluessels, sonst an die
    // gewaehlte Gruppe: das Neuzeichnen soll ihn nicht auf die Seite werfen.
    var fa = document.activeElement, fokusSel = null;
    if (fa && el.chips.contains(fa)) {
      fokusSel = fa.hasAttribute('data-chipblatt') ? '[data-chipblatt="' + cssEsc(fa.getAttribute('data-chipblatt')) + '"]'
        : '[data-chip="' + cssEsc(fa.getAttribute('data-chip') || '') + '"]';
    }
    el.chips.innerHTML = r1 + r2;
    var n1 = el.chips.firstElementChild;
    if (n1) n1.scrollLeft = x1;
    var n2 = el.chips.querySelector('.wz-chips__reihe + .wz-chips__reihe');
    if (n2) n2.scrollLeft = x2;
    // Die gewaehlte Gruppe ins Bild holen, wenn sie ausserhalb steht.
    var an = el.chips.querySelector('.wz-chip.is-an');
    if (an && n1 && (an.offsetLeft < n1.scrollLeft || an.offsetLeft + an.offsetWidth > n1.scrollLeft + n1.clientWidth)) {
      n1.scrollLeft = an.offsetLeft - 12;
    }
    if (fokusSel) {
      var nf = el.chips.querySelector(fokusSel) || an || el.chips.querySelector('[data-chip]');
      if (nf) { try { nf.focus({ preventScroll: true }); } catch (e) {} }
    }
  }
  el.chips.addEventListener('click', function (e) {
    var c = e.target.closest('[data-chip]');
    if (c) {
      var s = c.getAttribute('data-chip');
      var g = s ? G_SLUG[s] : null;
      if (g && (S.gruppe === g || (S.blatt && S.blatt.gr === g)) && !S.blatt) g = null;
      waehleKat(g, null);
      return;
    }
    var b = e.target.closest('[data-chipblatt]');
    if (!b) return;
    var aktivG = S.blatt ? S.blatt.gr : S.gruppe;
    var bl = null;
    aktivG.b.forEach(function (x) { if (x.s === b.getAttribute('data-chipblatt')) bl = x; });
    if (bl === S.blatt) waehleKat(aktivG, null); else waehleKat(aktivG, bl);
  });

  function waehleKat(g, b) {
    if (S.tab !== 'items') setzeTab('items', true);
    S.gruppe = b ? b.gr : g;
    S.blatt = b || null;
    S.set = null;
    anwenden();
  }

  /* ---------- Blatt ---------- */
  function pfadHtml(it) {
    var h = '';
    if (it._gr) h += '<span><button type="button" data-gruppe="' + esc(it._gr.s) + '">' + esc(it._gr.n) + '</button></span>';
    else h += '<span>' + esc(it._root) + '</span>';
    if (it._b && it.category.indexOf('/') > 0) h += '<span><button type="button" data-kat="' + esc(it._b.s) + '" data-root="' + esc(it._root) + '">' + esc(it._b.n) + '</button></span>';
    return h;
  }
  function kennHtml(list) {
    if (!list.length) return '';
    return '<div class="wzb-kenn">' + list.map(function (k) {
      if (k.dmg) return '<div><span title="' + esc(k.l) + '">' + esc(k.l) + '</span><b class="is-dmg">' + dmgHtml(k.dmg) + '</b></div>';
      // Weiches Trennzeichen in den langen Woertern: vier Kennwerte nebeneinander
      // lassen „Radarquerschnitt" sonst in den Nachbarwert laufen, und
      // hyphens:auto trennt nicht in jedem Browser
      if (k.trk) return '<div><span title="' + esc(k.l) + '">' + esc(k.l) + '</span><b class="is-txt wz-trk" data-trk="' + k.trk + '">' + trkZeichen(k.trk) + esc(k.v).replace(/^(Radar|Elektro|Electro)(?=[a-z])/, '$1\u00AD') + '</b></div>';
      // Lange Zahlen („26.800", „-80 / 110") kleiner, damit sie in vier Kacheln
      // nicht mitten in der Zahl umbrechen („26.80" / „0" las sich als 26,8)
      var cls = k.wert ? 'is-wert' : k.txt ? 'is-txt' : '';
      if (!k.txt && String(k.v).replace(/\s/g, '').length >= 6) cls = (cls ? cls + ' ' : '') + 'is-lang';
      return '<div><span title="' + esc(k.l) + '">' + esc(k.l) + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(k.v) + (k.u ? '<small>' + esc(k.u) + '</small>' : '') + '</b></div>';
    }).join('') + '</div>';
  }
  var KIND = null;
  function kindLabel(k) {
    if (!KIND) KIND = { shop: tr('kindShop', 'Shop'), vehicle: tr('kindVehicleShop', 'Schiffshändler'), loot: tr('kindLoot', 'Loot'), exclusive: tr('kindExclusive', 'Exklusiv') };
    return KIND[k] || k;
  }
  var KIND_ICON = { shop: 'shop', vehicle: 'ship', loot: 'loot', exclusive: 'gem' };
  // Erze stehen im Katalog ohne Bezugsquelle, ihre Fundorte fuehrt die
  // Mining-Seite (C.erze aus erzKatalog() in src/lib/miningLinks.ts). Roh- und
  // Raffinadename zeigen auf dasselbe Mineral: „(Ore)“/„(Raw)“ fallen weg.
  function erzVon(it) {
    var E = C.erze;
    if (!E || !E.m || it.category !== 'Commodity' || it.obtain.length) return null;
    var k = String(it.name || '').replace(/\s*\((?:ore|raw)\)\s*$/i, '').trim().toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(E.m, k)) return null;
    var m = E.m[k];
    return { name: m[0], n: m[1], url: E.url + '?mineral=' + encodeURIComponent(m[0]) + '#db' };
  }

  /* ---------- Blatt: Wege als Knoepfe, alles Weitere eingeklappt ----------
   * Krisz 28.11.2026 zur Detailansicht: „es ist zu unübersichtlich, zu viel“
   * und „bei den items steht how to get it? da können wir ganz einfache
   * buttons machen, nicht so text und dann verlinkter text“. Seither steht
   * je Weg ein Knopf mit ganz kurzem Text („Kaufen · ab 4.138 aUEC“); er
   * klappt darunter genau seinen Teil auf: Kaufen die Verkaufsstellen,
   * Finden die Fundorte, Herstellen Missionen und Rezept. Die eigene Liste
   * „Bezugsquellen“ gibt es nicht mehr, jede Zeile steht unter ihrem Weg
   * (so springt auch „Alle Fundorte“ nicht mehr zu den Haendlern). Was
   * darunter stand (Technische Daten, Beschreibung, Set …), steht in
   * eingeklappten Abschnitten. Nichts faellt weg: verify:werkbank-items
   * liest auch die zugeklappten Teile. Welcher Weg und welche Abschnitte
   * offen sind, merkt sich die Seite fuers naechste Item. */
  var AUF_WEG = 'vb-wzb-weg', AUF_AB = 'vb-wzb-ab';
  function merkLies(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function merkSchreib(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* privat: nur ohne Merken */ } }
  function abOffen(key) { return (' ' + merkLies(AUF_AB) + ' ').indexOf(' ' + key + ' ') >= 0; }
  // Ein eingeklappter Abschnitt: Zeile mit Titel und Zahl, darunter der Inhalt.
  function abschnitt(key, titel, zahl, inhalt) {
    return '<details class="wzb-ab" data-ab="' + key + '"' + (abOffen(key) ? ' open' : '') + '>' +
      '<summary><span class="wzb-ab__t">' + esc(titel) + '</span>' + (zahl != null ? '<em>' + esc(String(zahl)) + '</em>' : '') +
      '<span class="wi wi--chev" aria-hidden="true"></span></summary><div class="wzb-ab__in">' + inhalt + '</div></details>';
  }

  // Alle Bezugszeilen in der Folge des Datenblatts: mit Preis aufsteigend,
  // dann die ohne. Zeile i ist it._zeilen[i] (System-Filter, wegeEinsetzen).
  function zeilenVon(it) {
    var preise = it.obtain.filter(function (o) { return o.price != null; }).sort(function (a, b) { return a.price - b.price; });
    var rest = it.obtain.filter(function (o) { return o.price == null; });
    it._zeilen = preise.concat(rest);
    return it._zeilen;
  }
  // Welcher Weg eine Zeile zeigt.
  function zeilenWeg(o) {
    return o.kind === 'shop' || o.kind === 'vehicle' ? 'kaufen' : o.kind === 'loot' ? 'finden' : o.kind === 'exclusive' ? 'sonderweg' : '';
  }
  var GRENZE = 8;
  // Die Zeilen eines Wegs: System-Knoepfe (setzt sysFilterEinsetzen), Liste,
  // „Alle zeigen“ ab der neunten Zeile.
  function quellenListe(it, art, nr) {
    var li = nr.map(function (i, n) {
      var o = it._zeilen[i];
      var st = '';
      if (o.kind === 'loot') {
        st = o.ort
          ? '<span class="wzb-st is-ok" title="' + esc(tr('lootConfirmedTitle', '')) + '">' + esc(tr('lootConfirmed', 'bestätigt')) + '</span>'
          : '<span class="wzb-st" title="' + esc(tr('lootUnconfirmedTitle', '')) + '">' + esc(tr('lootUnconfirmed', 'unbestätigt')) + '</span>';
      }
      var unter = [kindLabel(o.kind)];
      if (o.wo) unter.push(woText(o.wo));
      return '<li data-art="' + esc(o.kind) + '" data-z="' + i + '" data-n="' + n + '"' + (n >= GRENZE ? ' hidden' : '') + '>' +
        '<span class="wzb-q__z"><span class="wi wi--' + (KIND_ICON[o.kind] || 'pick') + '" aria-hidden="true"></span></span>' +
        '<span class="wzb-q__t"><b>' + esc(obtainText(o)) + '</b><small>' + esc(unter.join(' · ')) + '</small></span>' +
        '<span class="wzb-q__p">' + (o.price != null ? '<b>' + esc(auec(o.price)) + '</b>' : '') + st + '</span>' +
      '</li>';
    }).join('');
    var h = '<div class="wzb-sys" role="group" data-sysfilter hidden></div><ul class="wzb-q" data-liste="' + art + '">' + li + '</ul>';
    if (nr.length > GRENZE) {
      h += '<button type="button" class="wzb-neben wzb-alle" data-alle-quellen><span>' +
        esc(fuell(w('alleZeigen'), { n: fmt(nr.length) })) + '</span><span class="wi wi--chev" aria-hidden="true"></span></button>';
    }
    return h;
  }
  // Preis-Hinweis unter den Zeilen, wie unter der Tabelle des Datenblatts.
  function quellenNotiz(it, art) {
    var notiz = tr('volatileNote', 'Preise und Fundorte sind Patch-volatil, ingame prüfen.');
    if (art === 'kaufen' && C.preisStand && it.obtain.some(function (o) { return o.price != null && o.src !== 'schnappschuss'; })) notiz += ' ' + tr('pricesAsOf', 'Stand der Preise') + ' ' + C.preisStand + '.';
    if (art === 'finden' && it.obtain.some(function (o) { return !!o.ort; })) notiz += ' ' + tr('lootStatusNote', '');
    return '<p class="wzb-note wzb-note--wert">' + esc(notiz) + '</p>';
  }
  // Ohne jeden Weg: ehrlicher Hinweis statt leerer Knopfleiste.
  function ohneWegHtml(it) {
    var erz = erzVon(it);
    if (erz) {
      // Der Verweis selbst steht oben bei den Handlungen (blattItem).
      return '<p class="wzb-note" data-wege="0">' + esc(erz.n ? tr('oreNote', 'Rohstoff aus dem Bergbau: Die Mining-Seite führt {n} Fundorte.').replace('{n}', fmt(erz.n)) : tr('oreNoteOhne', 'Rohstoff aus dem Bergbau. Was über Fundorte bekannt ist, steht auf der Mining-Seite.')) + '</p>';
    }
    return '<p class="wzb-note" data-wege="0">' + esc(tr('catalogNote', 'Katalog-Eintrag: Für dieses Item liegen keine verifizierten Shop- oder Loot-Daten vor.') + ' ' + bw('tip')) +
      ' <a href="' + esc(meldenHref(it)) + '" rel="nofollow">' + esc(bw('report')) + '</a></p>';
  }

  function blattItem(it) {
    var g = it.game;
    var chips = [];
    if (g) {
      if (mfrName(g.manufacturer)) chips.push('<li class="wz-tag">' + esc(mfrName(g.manufacturer)) + '</li>');
      if (hasGradeSemantics(it) && sizeLabel(it)) chips.push('<li class="wz-tag">' + esc(tr('specSize', 'Größe') + ' ' + sizeLabel(it)) + '</li>');
      if (g.grade && !g.variants && hasMeaningfulGrade(it)) chips.push('<li class="wz-tag">Grade ' + esc(g.grade) + '</li>');
      if (g.class) chips.push('<li class="wz-tag">' + esc(g.class) + '</li>');
      if (g.weight) chips.push('<li class="wz-tag">' + esc(weightLabel(g.weight)) + '</li>');
      if (g.rarity) chips.push('<li class="wz-tag" data-sel="' + esc(g.rarity) + '">' + esc(rarityLabel(g.rarity)) + '</li>');
      if (g.volumeScu) chips.push('<li class="wz-tag">' + esc(fmt(g.volumeScu, 6)) + ' SCU</li>');
    }
    var h = '<article class="wzb" style="--kc:' + it._kc + '">';
    h += '<div class="wzb-kopf"><div class="wzb-emb">' + RING + '<span class="wg" data-g="' + it._g + '" aria-hidden="true"></span></div>' +
      '<div class="wzb-kopf__t"><p class="wzb-pfad">' + pfadHtml(it) + '</p>' +
      '<h2 class="wzb-name" id="wzb-name">' + esc(it._n) + '</h2>' +
      (it._alt ? '<p class="wzb-alt" lang="de">' + esc(it._alt) + '</p>' : '') +
      (chips.length ? '<ul class="wzb-chips">' + chips.join('') + '</ul>' : '') +
      '</div></div>';
    // Kennwerte: Spielwerte, dann der Preis.
    var kenn = kennStats(it);
    var platz = it._p != null ? 3 : 4;
    kenn = kenn.slice(0, platz);
    if (it._p != null) kenn.push({ l: it.obtain.length > 1 ? tr('priceFrom', 'ab') + ' (aUEC)' : tr('thPrice', 'Preis') + ' (aUEC)', v: fmt(it._p), wert: true });
    if (kenn.length < 3) {
      var avg = avgPrice(it);
      if (avg != null && avg !== it._p) kenn.push({ l: w('kSchnitt') + ' (aUEC)', v: fmt(avg) });
    }
    if (kenn.length < 3 && it.obtain.length) kenn.push({ l: w('kQuellen'), v: fmt(it.obtain.length) });
    if (kenn.length < 3 && sizeLabel(it) && hasGradeSemantics(it)) kenn.push({ l: w('kGroesse'), v: sizeLabel(it) });
    h += kennHtml(kenn);
    h += '<div class="wzb-inh">';
    // Handlungen
    h += '<div class="wzb-akt" id="wzb-akt">';
    var erzA = erzVon(it);
    // Kein Knopf aufs Datenblatt und keiner auf die Kategorieliste (Krisz
    // 27.11.2026: „wofür sollte ein User den Datenblatt öffnen?“; Regel „nur
    // Werkbänke für Menschen“ vom 26.11.2026): was das Blatt beantwortet,
    // steht in diesem Blatt, die Kategorie filtert der Pfad oben an Ort und
    // Stelle. Erze fuehren auf die Mining-Werkbank, die ihre Fundorte kennt.
    if (erzA) {
      h += '<a class="wzb-haupt" href="' + esc(erzA.url) + '"><span class="wi wi--mining" aria-hidden="true"></span>' + esc(tr('oreLink', 'Fundorte auf der Mining-Seite')) + '</a>';
    }
    var st = setOf(it);
    // Das Rüstungsset, zu dem das Item gehoert: Name und Teilezahl stehen
    // im Knopf, damit klar ist, wohin er fuehrt (Krisz 03.12.2026: „view
    // set was ich nicht ganz raffe wofür“).
    // Teilezahl wie auf der Kachel des Sets (setKachel).
    if (st) h += '<button type="button" class="wzb-neben" data-satz="' + esc(st.id) + '"><span class="wi wi--layers" aria-hidden="true"></span><span>' + esc(w('setGanz')) +
      '<small>' + esc(st.name + ' · ' + fmt(st.parts) + ' ' + (st.parts === 1 ? tr('setPiece', 'Teil') : tr('setPieces', 'Teile'))) + '</small></span><span class="wi wi--arrow" aria-hidden="true"></span></button>';
    h += '</div>';
    // „So bekommst du es“: je Weg ein Knopf. Was der Katalog weiss (Kaufen,
    // Finden, Sonderweg), steht sofort; Herstellen, Wikelo, ab Werk und
    // gleichnamige Items setzt wegeEinsetzen() dazu, sobald
    // /items-wege.json da ist.
    h += '<div id="wzb-wege" class="wzb-wege">' + wegeHtml(it, WEGE ? WEGE.i[it._i] || {} : {}) + '</div>';
    // „Mehr zum Item“: eingeklappte Abschnitte.
    h += '<div class="wzb-abs" id="wzb-abs"><h3 class="wzb-h">' + esc(w('hMehr')) + '</h3>';
    var werte = statEntries(it);
    if (werte.length) {
      h += abschnitt('werte', w('hWerte'), werte.length, '<div class="wzb-werte">' + werte.map(function (s) {
        return '<div class="wzb-wert"><span>' + esc(s[0]) + '</span><b>' + (s[2] || esc(s[1])) + '</b></div>';
      }).join('') + '</div>');
    }
    var vars = g && g.variants;
    if (vars && vars.length) {
      var vtab = varTabelle(it, vars);
      var koepfe = vtab ? null : variantKoepfe(it, vars);
      h += abschnitt('var', w('hVar'), vars.length, '<p class="wzb-note" style="margin:0 0 .6rem">' + esc(tr('variantsNote', '')) + '</p>' + (vtab ? varTabelleHtml(vtab) : '<div class="wzb-var">' +
        vars.map(function (v, vi) {
          var kopf = koepfe[vi];
          var rows = statEntries({ game: { stats: v.stats } });
          return '<div><h4>' + esc(kopf) + '</h4>' + (rows.length ? '<div class="wzb-werte">' + rows.map(function (s) {
            return '<div class="wzb-wert"><span>' + esc(s[0]) + '</span><b>' + (s[2] || esc(s[1])) + '</b></div>';
          }).join('') + '</div>' : '') + '</div>';
        }).join('') + '</div>'));
    }
    var desc = g ? (DE && g.descDe ? g.descDe : g.desc) : null;
    if (desc) {
      var dl = DE && !g.descDe ? ' lang="en"' : '';
      h += abschnitt('text', w('hText'), null, '<p class="wzb-text"' + dl + '>' + esc(desc) + '</p>');
    }
    if (st) h += abschnitt('set', w('hSet') + ': ' + st.name, fmt(setTeile(st).length), setTeileListe(st, it.id, true));
    if (it.guide) h += abschnitt('guide', w('hGuide'), null, '<p class="wzb-guide" lang="en">' + esc(it.guide) + '</p>');
    // Das Rezept steht im Herstellen-Weg; nur ohne ihn hier (craftEinsetzen).
    h += '<div id="wzb-craft"></div>';
    // Fahrzeug, Werkzeuge, Aehnliches, Melden: mehrHtml().
    h += '<div id="wzb-mehr"></div>';
    h += '</div></div></article>';
    return h;
  }

  // Kopfzeilen der Ausfuehrungen — Zwilling von variantHeads() in
  // src/lib/itemStats.ts: gleich grosse Ausfuehrungen tragen dazu, worin sie
  // sich unterscheiden (Teil, Schadensart, Klasse); bleiben sie gleich, die
  // Schiffe ab Werk, sonst der erste Wert, den keine andere gleich traegt,
  // sonst eine Nummer.
  function schiffeText(s) {
    if (!s || !s.length) return null;
    return s.length <= 2 ? s.join(' / ') : s.slice(0, 2).join(' / ') + ' +' + (s.length - 2);
  }
  function schadensSchluessel(st) {
    var d = (st && st.damage) || {};
    return Object.keys(d).filter(function (k) { return d[k] > 0; }).sort().join('+');
  }
  function variantKoepfe(it, vars) {
    var koepfe = grundKoepfe(it, vars);
    var gruppen = karte();
    koepfe.forEach(function (k, i) { (gruppen[k] = gruppen[k] || []).push(i); });
    Object.keys(gruppen).forEach(function (k) {
      var idx = gruppen[k];
      if (idx.length < 2) return;
      var auswahl = idx.map(function (i) { return vars[i]; });
      var schiffe = auswahl.map(function (v) { return schiffeText(v.schiffe); });
      var zeilen = auswahl.map(function (v) { return statEntries({ game: { stats: v.stats } }); });
      var werte = zeilen.map(function (zs) { var m = karte(); zs.forEach(function (z) { m[z[0]] = z[1]; }); return m; });
      idx.forEach(function (i, j) {
        if (schiffe[j] && schiffe.every(function (s, o) { return o === j || s !== schiffe[j]; })) { koepfe[i] = k + ' · ' + schiffe[j]; return; }
        var z = zeilen[j].find(function (z) { return werte.every(function (m, o) { return o === j || m[z[0]] !== z[1]; }); });
        if (z) koepfe[i] = k + ' · ' + z[0] + ' ' + z[1];
      });
    });
    var n = nummern(koepfe);
    return koepfe.map(function (k, i) { return n[i] === null ? k : k + ' · ' + n[i]; });
  }
  // Laufende Nummer je mehrfach vorkommendem Schluessel, null bei einmaligem.
  function nummern(xs) {
    var zahl = karte(), lauf = karte();
    xs.forEach(function (k) { zahl[k] = (zahl[k] || 0) + 1; });
    return xs.map(function (k) {
      if (zahl[k] < 2) return null;
      lauf[k] = (lauf[k] || 0) + 1;
      return lauf[k];
    });
  }
  // Kopfzeilen ohne Schiffe, Werte und Nummer (Zwilling von grundKoepfe()).
  function grundKoepfe(it, vars) {
    var kat = function (v) { return v.category || it.category; };
    return vars.map(function (v) {
      var vg = v.grade && hasMeaningfulGrade(it) ? v.grade : null;
      var teile = ['S' + v.size, mfrName(v.manufacturer), vg ? 'Grade ' + vg : null];
      if (vars.some(function (x) { return x !== v && kat(x) !== kat(v); })) {
        var b = B_CAT[kat(v)];
        teile.push(b ? b.n : String(kat(v)).split('/').slice(1).map(function (x) { return x.trim(); }).join(' · '));
      }
      var gleich = vars.filter(function (x) { return x !== v && x.size === v.size; });
      if (gleich.length) {
        var sch = schadensSchluessel(v.stats);
        if (sch && gleich.some(function (x) { return schadensSchluessel(x.stats) !== sch; })) {
          var L = dmgLabels();
          teile.push(sch.split('+').map(function (d) { return L[d] || d; }).join(' / '));
        }
        if (v.class && gleich.some(function (x) { return (x.class || null) !== v.class; })) teile.push(v.class);
      }
      return teile.filter(Boolean).join(' · ');
    });
  }

  // Viele Varianten als eine Tabelle (Zwilling von variantTabelle() in
  // src/lib/itemStats.ts, gleiche Schwelle VARIANT_TABELLE_AB).
  var VAR_TABELLE_AB = 9;
  function schiffeZelle(s) {
    if (!s || !s.length) return null;
    return s.length <= 4 ? s.join(', ') : s.slice(0, 3).join(', ') + ' +' + (s.length - 3);
  }
  function varTabelle(it, vars) {
    if (vars.length < VAR_TABELLE_AB) return null;
    var grund = grundKoepfe(it, vars);
    var reihen = vars.map(function (v) {
      var m = karte();
      statEntries({ game: { stats: v.stats } }).forEach(function (z) { m[z[0]] = z; });
      return m;
    });
    var labels = [];
    reihen.forEach(function (m) { Object.keys(m).forEach(function (l) { if (labels.indexOf(l) < 0) labels.push(l); }); });
    var gleich = function (l) { return reihen.every(function (m) { return m[l] && m[l][1] === reihen[0][l][1]; }); };
    var gemeinsam = labels.filter(gleich).map(function (l) { return reihen[0][l]; });
    var spalten = labels.filter(function (l) { return !gleich(l); });
    var roh = vars.map(function (v, k) {
      return { k: k, size: v.size, kopf: grund[k], schiffe: schiffeZelle(v.schiffe),
        alle: v.schiffe && v.schiffe.length ? v.schiffe.join(', ') : null,
        werte: spalten.map(function (l) { return reihen[k][l] || null; }) };
    });
    roh.sort(function (a, b) {
      return a.size - b.size || (a.schiffe === null ? 1 : 0) - (b.schiffe === null ? 1 : 0) ||
        (a.schiffe || '').localeCompare(b.schiffe || '', 'en') || a.kopf.localeCompare(b.kopf, 'en') || a.k - b.k;
    });
    var n = nummern(roh.map(function (z) { return JSON.stringify([z.kopf, z.alle, z.werte.map(function (x) { return x ? x[1] : null; })]); }));
    roh.forEach(function (z, j) { if (n[j] !== null) z.kopf += ' · ' + n[j]; });
    return { gemeinsam: gemeinsam, spalten: spalten, mitSchiffen: roh.some(function (z) { return z.schiffe; }), zeilen: roh };
  }
  function varTabelleHtml(t) {
    var zelle = function (z) { return z ? (z[2] || esc(z[1])) : '—'; };
    return (t.gemeinsam.length ? '<p class="wzb-var-gleich">' + esc(tr('variantsGleich', '')) + '</p><div class="wzb-werte">' + t.gemeinsam.map(function (s) {
      return '<div class="wzb-wert"><span>' + esc(s[0]) + '</span><b>' + zelle(s) + '</b></div>';
    }).join('') + '</div>' : '') +
      '<div class="wzb-vartab"><table><thead><tr><th scope="col">' + esc(tr('thVariant', '')) + '</th>' +
      (t.mitSchiffen ? '<th scope="col">' + esc(tr('thVariantShips', '')) + '</th>' : '') +
      t.spalten.map(function (l) { return '<th scope="col" class="n">' + esc(l) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      t.zeilen.map(function (z) {
        return '<tr><th scope="row">' + esc(z.kopf) + '</th>' +
          (t.mitSchiffen ? '<td' + (z.alle && z.alle !== z.schiffe ? ' title="' + esc(z.alle) + '"' : '') + '>' + esc(z.schiffe || '—') + '</td>' : '') +
          z.werte.map(function (x) { return '<td class="n">' + zelle(x) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function setTeile(st) {
    return ITEMS.filter(function (x) { return x.game && x.game.setId === st.id; });
  }
  var SLOT_ORDER = ['Helmet', 'Torso', 'Arms', 'Legs', 'Backpack', 'Undersuit'];
  function setTeileHtml(st, hierId, kurz) {
    return '<h3 class="wzb-h">' + esc(kurz ? w('hSet') + ': ' + st.name : w('hTeile')) + '<em>' + fmt(setTeile(st).length) + '</em></h3>' + setTeileListe(st, hierId, kurz);
  }
  // Die Teile eines Sets; im Blatt eines Items (kurz) mit Set-Preis und dem
  // Knopf, der die Teile in der Liste zeigt.
  function setTeileListe(st, hierId, kurz) {
    var teile = setTeile(st).sort(function (a, b) { return a._o - b._o; });
    var h = '<ul class="wzb-zeilen">' + teile.slice(0, 40).map(function (x) {
      return '<li><button type="button" class="wzb-zeile' + (x.id === hierId ? ' is-hier' : '') + '" data-oeffne="' + esc(x.id) + '" style="--kc:' + x._kc + '">' +
        '<span class="wz-z" data-g="' + x._g + '" aria-hidden="true"></span><span>' + esc(x._n) + '<small>' + esc(x._b ? x._b.n : x._root) + '</small></span>' +
        '<span class="wi wi--arrow" aria-hidden="true"></span></button></li>';
    }).join('') + '</ul>';
    if (kurz) {
      h += setPreisHtml(st.id);
      h += '<div class="wzb-akt" style="margin-top:.5rem"><button type="button" class="wzb-neben" data-setfilter="' + esc(st.id) + '"><span>' + esc(w('setTeile')) + '</span><span class="wi wi--arrow" aria-hidden="true"></span></button></div>';
    }
    return h;
  }

  function blattSatz(st) {
    var slots = Object.keys(st.slots || {}).sort(function (a, b) { return SLOT_ORDER.indexOf(a) - SLOT_ORDER.indexOf(b); });
    var h = '<article class="wzb" style="--kc:' + farbe('Armour') + '">';
    h += '<div class="wzb-kopf"><div class="wzb-emb">' + RING + '<span class="wg" data-g="core" aria-hidden="true"></span></div>' +
      '<div class="wzb-kopf__t"><p class="wzb-pfad"><span>' + esc(w('tabSets')) + '</span>' + (st.manufacturer ? '<span>' + esc(st.manufacturer) + '</span>' : '') + '</p>' +
      '<h2 class="wzb-name" id="wzb-name">' + esc(st.name) + '</h2>' +
      '<ul class="wzb-chips">' + (st.weight ? '<li class="wz-tag">' + esc(weightLabel(st.weight)) + '</li>' : '') +
      slots.map(function (s) { return '<li class="wz-tag">' + esc(tr('slot' + s, s)) + '</li>'; }).join('') + '</ul></div></div>';
    h += kennHtml([
      { l: w('kTeile'), v: fmt(st.parts) },
      { l: w('kKern'), v: st.coreSlots + ' / 4', wert: st.coreSlots === 4 },
      { l: w('kKlasse'), v: st.weight ? weightLabel(st.weight) : '—', txt: true }
    ]);
    h += '<div class="wzb-inh"><div class="wzb-akt">' +
      '<button type="button" class="wzb-haupt" data-setfilter="' + esc(st.id) + '"><span class="wi wi--grid4" aria-hidden="true"></span>' + esc(w('setTeile')) + '</button></div>';
    h += setPreisHtml(st.id);
    h += setTeileHtml(st, null, false);
    h += '</div></article>';
    return h;
  }

  // Rezept: crafting-db.json laedt erst mit dem ersten offenen Item.
  var CRAFT = null, craftLaeuft = null;
  function ladeCraft() {
    if (craftLaeuft) return craftLaeuft;
    // Nur ein geladener Index wird behalten. Scheitert der Abruf, bleibt
    // CRAFT ungesetzt, und das naechste geoeffnete Item versucht es neu.
    craftLaeuft = fetch(C.craftUrl || '/assets/crafting-db.json')
      .then(function (r) {
        if (!r.ok) throw new Error('crafting db http ' + r.status);
        return r.json();
      })
      .then(function (db) {
        // Rezept je Item wie recipeForItem() in src/lib/crafting.ts: der
        // Bauplan zeigt ueber seine guid auf das Item, das er herstellt, erst
        // danach zaehlt der Name. Gleichnamige Bauplaene (zweimal „BroadSpec“)
        // bauen verschiedene Items und ueberschreiben sich so nicht.
        var jeItem = karte();
        if (db && db.blueprints) {
          var perGuid = karte(), perName = karte();
          ITEMS.forEach(function (i) {
            var g = i.game;
            perName[i.name.toLowerCase()] = i;
            if (!g) return;
            if (g.guid && !perGuid[g.guid]) perGuid[g.guid] = i;
            (g.guidAliases || []).forEach(function (a) { if (!perGuid[a]) perGuid[a] = i; });
          });
          ITEMS.forEach(function (i) {
            ((i.game && i.game.variants) || []).forEach(function (v) {
              if (v.guid) perGuid[v.guid] = i;
              (v.guidAliases || []).forEach(function (a) { perGuid[a] = i; });
            });
          });
          // Die Stelle in der Rezeptdatei: die Crafting-Werkbank oeffnet das
          // Rezept damit (?bpi=) auch bei gleichnamigen Bauplaenen.
          db.blueprints.forEach(function (bp, stelle) {
            if (!bp.name) return;
            bp.__stelle = stelle;
            var baut = (bp.entity_guid && perGuid[bp.entity_guid]) || perName[bp.name.toLowerCase()] || null;
            if (baut && !jeItem[baut.id]) jeItem[baut.id] = bp;
          });
        }
        CRAFT = jeItem;
      })
      .catch(function () { craftLaeuft = null; });
    return craftLaeuft;
  }
  // Die Crafting-Werkbank mit genau diesem Rezept (?bp= Name, ?bpi= Stelle).
  function craftHref(bp) {
    return (C.craftPage || '/topics/crafting.html') + '?bp=' + encodeURIComponent(bp.name) + '&bpi=' + bp.__stelle;
  }
  // Das Rezept: Dauer, Stufen und je Platz die Stoffe.
  function rezeptHtml(bp) {
    var sek = bp.craft_time_seconds || 0;
    var zeit = sek >= 60 ? Math.floor(sek / 60) + ' min' + (sek % 60 ? ' ' + (sek % 60) + ' s' : '') : sek + ' s';
    var h = '<div class="wzb-craft"><div class="wzb-craft__kopf">' +
      '<span class="wz-tag"><span class="wi wi--clock" aria-hidden="true"></span>' + esc(tr('craftTime', 'Dauer')) + ' ' + esc(zeit) + '</span>' +
      (bp.tiers ? '<span class="wz-tag"><span class="wi wi--tier" aria-hidden="true"></span>' + esc(tr('craftTiers', 'Stufen')) + ' ' + esc(String(bp.tiers)) + '</span>' : '') + '</div>';
    if (bp.ingredients && bp.ingredients.length) {
      h += '<ul>' + bp.ingredients.map(function (ing) {
        var opts = (ing.options || []).map(function (o) {
          var q = o.quantity_scu !== undefined ? fmt(o.quantity_scu) + ' SCU' : (o.quantity !== undefined ? fmt(o.quantity) + '×' : '');
          return esc(o.name) + (q ? ' <span style="color:var(--wert)">' + esc(q) + '</span>' : '');
        }).join(' / ');
        return '<li><b>' + esc(ing.slot || 'Material') + '</b><span>' + opts + '</span></li>';
      }).join('') + '</ul>';
    }
    return h + '</div>';
  }
  function craftEinsetzen(it, ziel) {
    if (!ziel || !ziel.isConnected) return;
    var bp = CRAFT && CRAFT[it.id];
    if (!bp) {
      ziel.remove();
      // Ohne Bauplan steht der Knopf trotzdem da, ausgegraut und mit dem
      // Grund (Krisz 03.12.2026: „soll trotzdem der crafting button da sein
      // nur halt ausgegraut“). Nur mit geladener Rezeptdatei: scheiterte der
      // Abruf, ist CRAFT leer, und dann wissen wir nicht, ob es einen gibt.
      var aktAus = CRAFT && document.getElementById('wzb-akt');
      if (aktAus) {
        aktAus.insertAdjacentHTML('beforeend',
          '<button type="button" class="wzb-neben is-aus" aria-disabled="true" data-craft-aus title="' + esc(w('craftKeinerLang')) + '"><span class="wi wi--fab" aria-hidden="true"></span><span>' + esc(w('craftOeffnen')) + '<small>' + esc(w('craftKeiner')) + '</small></span></button>');
      }
      return;
    }
    // Mit einem Herstellen-Weg steht das Rezept dort (herstellenNachtragen),
    // sonst als eigener Abschnitt.
    if (el.inh.querySelector('[data-wegpanel="herstellen"]')) ziel.remove();
    else ziel.innerHTML = abschnitt('craft', w('hCraft'), null, rezeptHtml(bp));
    var akt = document.getElementById('wzb-akt');
    if (akt) {
      akt.insertAdjacentHTML('beforeend',
        '<a class="wzb-neben" href="' + esc(craftHref(bp)) + '"><span class="wi wi--fab" aria-hidden="true"></span><span>' + esc(w('craftOeffnen')) + '</span><span class="wi wi--arrow" aria-hidden="true"></span></a>');
    }
  }

  /* ---------- Was das Datenblatt beantwortet ---------- */
  // Krisz 27.11.2026: „Da steht wieder ganz fett Datenblatt öffnen. Aber
  // wofür sollte ein User den Datenblatt öffnen?“ Seither beantwortet das
  // Blatt der Werkbank alles, was das Datenblatt beantwortet (Bericht
  // „Datenblätter und Werkbänke“, Item-Teil): alle Wege („So bekommst du
  // es“), die Missionen zum Bauplan, Wikelo, ab Werk, das Fahrzeug, die
  // Werkzeuge, Aehnliches, Gleichnamiges, den Set-Preis, Kaufen nach System
  // und Melden. Gerechnet hat der Bau, mit denselben Funktionen wie das Blatt
  // (src/lib/itemsWerkbankWege.ts -> C.wegeUrl); hier wird nur gesetzt.
  // verify:werkbank-items haelt jede Antwort gegen das gebaute Blatt. Links
  // fuehren nur in Werkbaenke und Werkzeuge, nie auf ein Datenblatt.
  var WEGE = null, wegeLaeuft = null, wegeFehlt = false;
  function ladeWege() {
    if (WEGE || !C.wegeUrl) return Promise.resolve();
    if (wegeLaeuft) return wegeLaeuft;
    wegeLaeuft = fetch(C.wegeUrl)
      .then(function (r) {
        if (!r.ok) throw new Error('items-wege http ' + r.status);
        return r.json();
      })
      .then(function (d) {
        // Positionen gelten nur fuer genau diesen Katalog.
        if (!d || !d.i || d.i.length !== ITEMS.length) throw new Error('items-wege passt nicht zum Katalog');
        WEGE = d;
        wegeFehlt = false;
      })
      .catch(function () { wegeLaeuft = null; wegeFehlt = true; });
    return wegeLaeuft;
  }
  function bw(k) { var s = C.bw && C.bw[k]; return s == null ? k : s; }
  function fuell(s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : m; }); }
  function schiffHref(name) { return (C.schiffe || '/schiffe.html') + '?q=' + encodeURIComponent(name); }
  function wikeloHref(it) { return (C.wikelo || '/topics/wikelo-emporium.html') + '?item=' + encodeURIComponent(it.name); }
  function pfeil() { return '<span class="wi wi--arrow" aria-hidden="true"></span>'; }

  var SYSTEME = ['Stanton', 'Pyro', 'Nyx'];
  // Zwilling von zeilenSysteme() in src/lib/bezugswege.ts.
  function zeilenSysteme(o) {
    if (o.kind === 'exclusive') return [];
    if (o.wo) {
      var keys = Object.keys(o.wo).map(function (k) { return k.toLowerCase(); });
      return SYSTEME.filter(function (s) { return keys.indexOf(s.toLowerCase()) >= 0; });
    }
    var s = WEGE && WEGE.sys[o.loc];
    return s ? [s] : [];
  }
  // Zwilling von kaufGruppen() in src/lib/bezugswege.ts.
  function kaufGruppen(it) {
    var by = karte();
    it.obtain.forEach(function (o) {
      if ((o.kind !== 'shop' && o.kind !== 'vehicle') || o.price == null || !(o.price > 0)) return;
      var sys = (WEGE && WEGE.sys[o.loc]) || '';
      var g = by[sys];
      if (g) { g.stellen++; if (o.price < g.ab) g.ab = o.price; }
      else by[sys] = { system: sys || null, stellen: 1, ab: o.price };
    });
    return SYSTEME.concat(['']).map(function (s) { return by[s]; }).filter(Boolean);
  }

  // Preiszeile eines Sets, derselbe Text wie auf dem Datenblatt
  // (setPreisText() in src/lib/setPreisText.ts). Ohne geladene Wege ein
  // Platzhalter, den setPreisNachtragen() fuellt.
  function setPreisHtml(id) {
    if (!WEGE) return '<p class="wzb-setpreis" data-setpreis-platz="' + esc(id) + '"></p>';
    var z = WEGE.sets[id];
    if (!z) return '';
    return '<p class="wzb-setpreis' + (z[3] ? ' is-leer' : '') + '" data-set-preis' + (z[4] ? ' title="' + esc(z[4]) + '"' : '') + '><b>' + esc(z[0]) + '</b>' +
      (z[1] ? '<span> · ' + esc(z[1]) + '</span>' : '') + (z[2] ? '<span class="wzb-setpreis__ort"> · ' + esc(z[2]) + '</span>' : '') + '</p>';
  }
  function setPreisNachtragen(root) {
    if (!WEGE || !root) return;
    Array.prototype.forEach.call(root.querySelectorAll('[data-setpreis-platz]'), function (p) {
      var h = setPreisHtml(p.getAttribute('data-setpreis-platz'));
      if (h) p.insertAdjacentHTML('beforebegin', h);
      p.remove();
    });
  }

  // „So bekommst du es“: welche Wege es gibt, wie src/components/Bezugswege.astro
  // auf dem Datenblatt; hier je Weg ein Knopf mit ganz kurzem Text, der
  // darunter seinen Teil aufklappt (Krisz 28.11.2026). Offen ist hoechstens
  // ein Weg; welcher, merkt sich die Seite.
  var MISSIONEN_OFFEN = 3, STOCK_OFFEN = 12;
  function wegKnopf(art, icon, name, wert, offen) {
    return '<li class="wzb-weg" data-weg="' + art + '"><button type="button" class="wzb-wk" data-wegknopf="' + art + '" aria-expanded="' + (offen ? 'true' : 'false') + '" aria-controls="wzb-wp-' + art + '">' +
      '<span class="wi wi--' + icon + '" aria-hidden="true"></span><span class="wzb-wk__t"><b>' + esc(name) + '</b>' + (wert ? '<small>' + esc(wert) + '</small>' : '') + '</span>' +
      '<span class="wi wi--chev" aria-hidden="true"></span></button></li>';
  }
  function wegPanel(art, inhalt, offen) {
    return '<div class="wzb-wp" id="wzb-wp-' + art + '" data-wegpanel="' + art + '"' + (offen ? '' : ' hidden') + '>' + inhalt + '</div>';
  }
  function zeigeWeg(root, art) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-wegknopf]'), function (b) {
      b.setAttribute('aria-expanded', String(b.getAttribute('data-wegknopf') === art));
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-wegpanel]'), function (p) {
      p.hidden = p.getAttribute('data-wegpanel') !== art;
    });
  }
  // Ein Link als Knopf, wie die Handlungen oben im Blatt.
  function knopfLink(href, text, icon, attr) {
    return '<a class="wzb-neben" href="' + esc(href) + '"' + (attr || '') + '>' + (icon ? '<span class="wi wi--' + icon + '" aria-hidden="true"></span>' : '') +
      '<span>' + esc(text) + '</span>' + pfeil() + '</a>';
  }
  // Herstellen: Missionen zum Bauplan, das Rezept und der Weg in die
  // Crafting-Werkbank. Rezept und Links brauchen die Rezeptdatei; kommt sie
  // erst nach den Wegen, traegt herstellenNachtragen() sie nach.
  function herstellenHtml(it, e) {
    var bp = CRAFT && CRAFT[it.id];
    var m = e.m || [0];
    var ch = '';
    if (m[0] > 0) {
      ch += '<p class="wzb-wp__n">' + esc(m[0] === 1 ? bw('craftMissionsOne') : bw('craftMissions')) + '</p>';
      ch += '<ul class="wzb-wp__z" data-missionen="' + m[0] + '">' + m.slice(1).map(function (x) {
        return '<li><span lang="en">' + esc(x[0]) + '</span>' + (x[1] ? esc(' (' + x[1] + ')') : '') + '</li>';
      }).join('') + '</ul>';
    } else if (!e.hw) {
      ch += '<p class="wzb-wp__n" data-quelle="unbekannt">' + esc(bw('craftUnknown')) + '</p>';
    }
    if (e.hw) ch += '<p class="wzb-wp__n">' + esc(bw('craftWikelo')) + '</p>';
    if (bp) ch += '<p class="wzb-wp__lbl">' + esc(w('hCraft')) + '</p>' + rezeptHtml(bp);
    var kn = [];
    if (m[0] > MISSIONEN_OFFEN && bp) kn.push(knopfLink(craftHref(bp), fuell(w('craftMehr'), { n: fmt(m[0] - MISSIONEN_OFFEN) }), 'mission'));
    if (bp) kn.push(knopfLink(craftHref(bp), w('craftOeffnen'), 'fab'));
    if (kn.length) ch += '<div class="wzb-akt">' + kn.join('') + '</div>';
    return ch;
  }
  // Missionsbelohnung: Missionen, die das fertige Item bei Abschluss
  // auszahlen (ml = [Zahl, [Titel, Zusatz, Slug] …], die ersten drei). Als
  // Text wie die Missionen zum Bauplan: aus der Werkbank fuehrt kein Link
  // auf ein Blatt (verify:werkbank-items [11]).
  function lohnHtml(ml) {
    var h = '<p class="wzb-wp__n">' + esc(ml[0] === 1 ? bw('missionRewardOne') : bw('missionRewardMany')) + '</p>';
    h += '<ul class="wzb-wp__z" data-lohn="' + ml[0] + '">' + ml.slice(1).map(function (x) {
      return '<li data-lohn-mission="' + esc(x[2]) + '"><span lang="en">' + esc(x[0]) + '</span>' + (x[1] ? esc(' (' + x[1] + ')') : '') + '</li>';
    }).join('') + (ml[0] > MISSIONEN_OFFEN ? '<li>' + esc(fuell(bw('craftMore'), { n: fmt(ml[0] - MISSIONEN_OFFEN) })) + '</li>' : '') + '</ul>';
    return h;
  }
  function herstellenNachtragen(it, oben) {
    if (!WEGE || !CRAFT || !oben || !oben.isConnected) return;
    var e = WEGE.i[it._i] || {};
    var p = oben.querySelector('[data-wegpanel="herstellen"]');
    if (!p || !e.h) return;
    p.innerHTML = herstellenHtml(it, e);
  }
  // Ab Werk: welche Schiffe es serienmaessig tragen, jedes in die Schiffsliste.
  // Alter Name (`werkAls`): so heisst das Teil heute; oeffnet es in der Werkbank.
  var NACH_NAME = null;
  function werkAlsHtml(it) {
    if (!it.werkAls) return '';
    if (!NACH_NAME) { NACH_NAME = karte(); ITEMS.forEach(function (x) { NACH_NAME[x.name.toLowerCase()] = x; }); }
    var x = NACH_NAME[it.werkAls.toLowerCase()];
    var teile = tr('stockAls', '{name}').split('{name}');
    var name = x ? '<button type="button" class="wzb-link" data-oeffne="' + esc(x.id) + '">' + esc(it.werkAls) + '</button>' : esc(it.werkAls);
    return '<p class="wzb-wp__n" data-werk-als>' + esc(teile[0]) + name + esc(teile[1] || '') + '</p>';
  }
  function serieHtml(e) {
    var alle = e.s.every(function (x) { return x[1]; }), keins = e.s.every(function (x) { return !x[1]; });
    var lead = e.s.length === 1
      ? tr(e.s[0][1] ? 'stockOneShip' : 'stockOneVehicle', '')
      : fuell(tr(alle ? 'stockShips' : keins ? 'stockVehicles' : 'stockMixed', ''), { n: fmt(e.s.length) });
    var chip = function (x) { return '<li><a class="wz-tag" href="' + esc(schiffHref(x[0])) + '">' + esc(x[0]) + '</a></li>'; };
    var h = '<p class="wzb-wp__n">' + esc(lead) + '</p>' +
      '<ul class="wzb-chips wzb-serie" data-serie="' + e.s.length + '">' + e.s.slice(0, STOCK_OFFEN).map(chip).join('') + '</ul>';
    if (e.s.length > STOCK_OFFEN) {
      h += '<details class="wzb-mehr"><summary>' + esc(fuell(tr('stockMore', '{n}'), { n: fmt(e.s.length - STOCK_OFFEN) })) + '</summary>' +
        '<ul class="wzb-chips wzb-serie">' + e.s.slice(STOCK_OFFEN).map(chip).join('') + '</ul></details>';
    }
    return h;
  }
  // Spielermarkt (Krisz 03.12.2026: „bei items die nicht in ingamestore zu
  // kaufen sind, möchte ich gerne durchschnittspreis sehen von uex“): der
  // Durchschnitt der offenen Spieler-Angebote der letzten 30 Tage auf UEX
  // (Krisz 04.12.2026), je Qualitaetsstufe. Was zu
  // welchem Item gehoert, rechnet der Bau (src/lib/uexMarkt.ts, e.mk =
  // [UEX-Item-Nummer, [Stufe, Angebote, Ø] …]); wie das Datenblatt steht
  // oben Q0, sonst die Stufe mit den meisten Angeboten. Den Stufennamen
  // traegt jede Zeile, ausser eine einzige Q0 (cubic #530).
  function marktHaupt(st) {
    for (var i = 0; i < st.length; i++) if (st[i][0] === 0) return st[i];
    return st.slice().sort(function (a, b) { return b[1] - a[1] || a[0] - b[0]; })[0];
  }
  function marktAngebote(s) {
    return s[1] === 1 ? bw('marketOffer') : fuell(bw('marketOffers'), { n: fmt(s[1]) });
  }
  function marktHtml(mk) {
    var st = mk.slice(1), mehr = st.length > 1;
    var stand = String(bw('marketAsOf'));
    return '<p class="wzb-wp__n">' + esc(bw('marketWhat')) + '</p>' +
      '<ul class="wzb-markt" data-markt="' + esc(String(mk[0])) + '">' + st.map(function (s) {
        return '<li data-markt-stufe="' + s[0] + '" data-markt-angebote="' + s[1] + '">' +
          (mehr || s[0] !== 0 ? '<span class="wzb-markt__q">' + esc((C.marktStufen && C.marktStufen[s[0]]) || ('Q' + s[0])) + '</span>' : '') +
          '<b>' + esc('Ø ' + auec(s[2])) + '</b><small>' + esc(marktAngebote(s)) + '</small></li>';
      }).join('') + '</ul>' +
      (C.marktStand ? '<p class="wzb-note">' + esc(stand.charAt(0).toUpperCase() + stand.slice(1) + ' ' + C.marktStand + '.') + '</p>' : '') +
      (C.marktLink ? '<div class="wzb-akt">' + knopfLink(String(C.marktLink).replace('{id}', String(mk[0])), bw('marketOpen'), 'markt', ' target="_blank" rel="noopener noreferrer"') + '</div>' : '');
  }
  function wegeHtml(it, e) {
    var zeilen = zeilenVon(it);
    var jeWeg = { kaufen: [], finden: [], sonderweg: [] }, rest = [];
    var lohnZeilen = [];
    zeilen.forEach(function (o, i) {
      // Wie das Datenblatt (bezugswege.ts): ist die Mission bekannt, die das
      // Item auszahlt, steht sie als eigener Weg da statt des
      // allgemeinen Tags; die Zeile selbst steht in ihrem Feld (die Tabelle
      // des Blatts fuehrt sie weiter).
      if (e.ml && o.kind === 'exclusive' && o.reason === 'InGameReward') { lohnZeilen.push(i); return; }
      var k = zeilenWeg(o); (jeWeg[k] || rest).push(i);
    });
    var offen = merkLies(AUF_WEG);
    var kn = [], pn = [];
    function weg(art, icon, name, wert, inhalt) {
      kn.push(wegKnopf(art, icon, name, wert, offen === art));
      pn.push(wegPanel(art, inhalt, offen === art));
    }
    // Ø Preis und Spanne wie ueber der Tabelle des Datenblatts.
    var preise = zeilen.filter(function (o) { return o.price != null; });
    var lo = preise.length ? preise[0].price : null, hi = preise.length ? preise[preise.length - 1].price : null;
    var avg = avgPrice(it), pz = [];
    if (avg != null) pz.push(esc(w('kSchnitt')) + ' <b>' + esc(auec(avg)) + '</b>');
    if (lo != null && hi != null && hi !== lo) pz.push(esc(tr('priceRange', 'Preisspanne')) + ' <b data-spanne>' + esc(fmt(lo) + '–' + fmt(hi)) + '</b>');
    var preisZeile = pz.length ? '<p class="wzb-preise">' + pz.join(' · ') + '</p>' : '';
    // Gleichnamige Teile: welche Ausfuehrung die Laeden fuehren (wie im Datenblatt)
    var vs = (it.game && it.game.variants) || [];
    if (vs.some(function (v) { return v.laden; })) {
      var kk = variantKoepfe(it, vs);
      preisZeile = '<p class="wzb-preise" data-laden-ausf>' + esc(bw('ladenAusf')) + ' ' + vs.map(function (v, i) { return v.laden ? '<b data-laden-kopf>' + esc(kk[i]) + '</b>' : null; }).filter(Boolean).join(' / ') + '</p>' + preisZeile;
    }

    if (kaufGruppen(it).length && it._p != null) {
      weg('kaufen', 'shop', bw('buy'), fuell(bw('buyFrom'), { p: auec(it._p) }), preisZeile + quellenListe(it, 'kaufen', jeWeg.kaufen) + quellenNotiz(it, 'kaufen'));
      preisZeile = '';
    } else rest = jeWeg.kaufen.concat(rest);
    var loot = it.obtain.filter(function (o) { return o.kind === 'loot'; });
    var best = loot.filter(function (o) { return o.ort; }).length, rech = loot.length - best;
    var unbekannt = !!(it.game && it.game.lootable === true && it.obtain.length === 0);
    if (loot.length || unbekannt) {
      // Ob bestaetigt oder nicht, steht schon auf dem Knopf.
      var fw = best && rech ? fuell(w('wvFundMix'), { b: fmt(best), u: fmt(rech) })
        : best ? (best === 1 ? w('wvOrtsart') : fuell(w('wvOrtsarten'), { n: fmt(best) }))
        : rech ? (rech === 1 ? w('wvOrt') : fuell(w('wvOrte'), { n: fmt(rech) })) : w('wvOffen');
      var fi = unbekannt ? '<p class="wzb-wp__n">' + esc(bw('findUnknown')) + '</p>' : '';
      if (jeWeg.finden.length) fi += quellenListe(it, 'finden', jeWeg.finden) + quellenNotiz(it, 'finden');
      weg('finden', 'loot', bw('find'), fw, fi);
    }
    if (e.h) {
      var m = e.m || [0];
      weg('herstellen', 'fab', bw('craft'), m[0] > 0 ? (m[0] === 1 ? w('wvMission') : fuell(w('wvMissionen'), { n: fmt(m[0]) })) : e.hw ? w('wvWikelo') : w('wvQuelle'), herstellenHtml(it, e));
    }
    if (e.w) {
      weg('wikelo', 'gem', w('wkWikelo'), e.w === 1 ? w('wvTausch') : fuell(w('wvTausche'), { n: fmt(e.w) }),
        '<p class="wzb-wp__n">' + esc(e.w === 1 ? bw('wikeloOne') : fuell(bw('wikeloMany'), { n: fmt(e.w) })) + '</p><div class="wzb-akt">' + knopfLink(wikeloHref(it), bw('wikeloOpen'), 'gem') + '</div>');
    }
    if (e.ml) {
      weg('missionslohn', 'mission', bw('missionReward'), e.ml[0] === 1 ? w('wvMission') : fuell(w('wvMissionen'), { n: fmt(e.ml[0]) }),
        lohnHtml(e.ml) + (lohnZeilen.length ? quellenListe(it, 'missionslohn', lohnZeilen) : ''));
    }
    if (e.s && e.s.length) weg('ab-werk', 'ship', bw('stock'), fuell(w('wvVerbaut'), { n: fmt(e.s.length) }), werkAlsHtml(it) + serieHtml(e));
    if (e.sp && e.sp.length) {
      weg('schiffsteil', 'ship', w('wkSchiff'), e.sp.length === 1 ? w('wvSchiff') : fuell(w('wvSchiffe'), { n: fmt(e.sp.length) }),
        '<p class="wzb-wp__n">' + esc(e.sp.length === 1 ? bw('shipPartOne') : fuell(bw('shipPartMany'), { n: fmt(e.sp.length) })) + '</p>' +
        '<ul class="wzb-chips wzb-teilschiffe">' + e.sp.map(function (n) { return '<li><a class="wz-tag wzb-teilschiff" href="' + esc(schiffHref(n)) + '">' + esc(n) + '</a></li>'; }).join('') + '</ul>');
    }
    if (jeWeg.sonderweg.length) {
      var sonder = [];
      jeWeg.sonderweg.forEach(function (i) { var l = obtainText(zeilen[i]); if (sonder.indexOf(l) < 0) sonder.push(l); });
      weg('sonderweg', 'tag', bw('special'), sonder.length === 1 ? sonder[0] : fuell(w('wvWege'), { n: fmt(sonder.length) }), quellenListe(it, 'sonderweg', jeWeg.sonderweg));
    }
    // Nie neben einem Ladenpreis: der Bau setzt mk nur ohne Shop im Spiel,
    // und hier steht es auch dann nicht, wenn eine Kaufzeile da ist.
    if (e.mk && e.mk.length > 1 && !jeWeg.kaufen.length) weg('spielermarkt', 'markt', bw('market'), 'Ø ' + auec(marktHaupt(e.mk.slice(1))[2]), marktHtml(e.mk));

    var h = zwillingHtml(e) + '<h3 class="wzb-h">' + esc(bw('title')) + '</h3>';
    // Ohne Weg aus dem Katalog: erst sagen, dass keiner bekannt ist, wenn
    // auch die Wege-Datei keinen kennt (sonst stuende bei einem Bauplan-Item
    // kurz „Weißt du, wie man es bekommt?“ neben dem Rezept).
    // Waehrend ein neuer Versuch laeuft, steht der Hinweis noch nicht.
    if (!kn.length && !rest.length) return WEGE || (wegeFehlt && !wegeLaeuft) || !C.wegeUrl || erzVon(it) ? h + ohneWegHtml(it) : '';
    if (kn.length) h += '<ul class="wzb-wl" data-wege="' + kn.length + '">' + kn.join('') + '</ul>' + pn.join('');
    // Zeilen ohne eigenen Weg (kommt im Katalog heute nicht vor): eingeklappt
    // unter „Bezugsquellen“, damit keine verloren geht.
    if (rest.length) h += abschnitt('quellen', w('hQuellen'), fmt(rest.length), preisZeile + quellenListe(it, 'rest', rest) + quellenNotiz(it, 'kaufen'));
    return h;
  }
  // Gleichnamige Items (D7): welches dieses ist und wo die anderen stehen.
  function zwillingHtml(e) {
    if (!e.z || !e.z.length) return '';
    var h = '<p class="wzb-note wzb-zw" data-zwilling="' + esc(e.zs || '') + '">';
    if (e.zs) h += esc(bw('twinThis')) + ' <b>' + esc(e.zs) + '</b>. ';
    h += esc(bw(e.z.length === 1 ? 'twinItem' : 'twinItems')) + ' ';
    h += e.z.map(function (z) {
      var x = ITEMS[z[0]];
      return x ? '<button type="button" class="wzb-link" data-oeffne="' + esc(x.id) + '">' + esc(z[1]) + '</button>' : '';
    }).filter(Boolean).join(', ');
    return h + '</p>';
  }
  function meldenHref(it) {
    // Kennung im Formular: der Pfad des Items, wie das Datenblatt ihn
    // schickte (Muster SEITE_OK in FeedbackForm.astro). Ein Pfad im Wert,
    // kein Link dorthin.
    return (C.feedback || '/feedback.html') + '?wert=' + (C.itemBase || '/items/') + encodeURIComponent(it.id) + '.html';
  }
  // Unter den Abschnitten: Fahrzeug, Werkzeuge, Aehnliches, Melden.
  function mehrHtml(it, e) {
    var h = '';
    if (e.v) {
      h += '<p class="wzb-note" data-fahrzeug>' + esc(w('fahrzeugWerte')) + '</p>' +
        '<div class="wzb-akt"><a class="wzb-neben" href="' + esc(schiffHref(it.name)) + '"><span class="wi wi--ship" aria-hidden="true"></span><span>' + esc(w('schiffZeigen')) + '</span>' + pfeil() + '</a></div>';
    }
    var wz = [];
    if (e.f) wz.push('<a class="wzb-neben" data-werkzeug="bruch" href="' + esc(C.bruch || '/fracturing.html') + '"><span>' + esc(tr('toolFracturing', '')) + '</span>' + pfeil() + '</a>');
    if (e.wm) wz.push('<a class="wzb-neben" data-werkzeug="wikelo-material" href="' + esc(wikeloHref(it)) + '"><span>' + esc(e.wm === 1 ? tr('toolWikeloMaterialOne', '') : fuell(tr('toolWikeloMaterial', ''), { n: fmt(e.wm) })) + '</span>' + pfeil() + '</a>');
    if (e.w) wz.push('<a class="wzb-neben" data-werkzeug="wikelo-belohnung" href="' + esc(wikeloHref(it)) + '"><span>' + esc(e.w === 1 ? tr('toolWikeloRewardOne', '') : fuell(tr('toolWikeloReward', ''), { n: fmt(e.w) })) + '</span>' + pfeil() + '</a>');
    if (wz.length) h += abschnitt('werkzeuge', w('hWerkzeuge'), wz.length, '<div class="wzb-akt">' + wz.join('') + '</div>');
    if (e.r && e.r.length) {
      var nb = e.r.map(function (n) { return ITEMS[n]; }).filter(Boolean);
      h += abschnitt('aehnlich', w('hAehnlich'), fmt(nb.length), '<ul class="wzb-zeilen" data-aehnlich>' + nb.map(function (x) {
        // Wie die Karte auf dem Datenblatt: Preis ab, sonst wohin es gehoert.
        var unter = x._p != null ? tr('thFrom', 'ab') + ' ' + auec(x._p)
          : (x._gr ? x._gr.n : x._root) + (x._b && x.category.indexOf('/') > 0 ? ' · ' + x._b.n : '');
        return '<li data-item="' + esc(x.id) + '"><button type="button" class="wzb-zeile" data-oeffne="' + esc(x.id) + '" style="--kc:' + x._kc + '">' +
          '<span class="wz-z" data-g="' + x._g + '" aria-hidden="true"></span><span>' + esc(x._n) + '<small>' + esc(unter) + '</small></span>' + pfeil() + '</button></li>';
      }).join('') + '</ul>');
    }
    h += '<p class="wzb-melden"><a href="' + esc(meldenHref(it)) + '" rel="nofollow" data-melden>' + esc(w('melden')) + '</a></p>';
    return h;
  }

  // Kaufen nach System: Knoepfe ueber jeder Liste mit mehr als einem System,
  // wie die Bezugsquellen-Tabelle des Datenblatts; die Wahl gilt fuer alle
  // Listen des Blatts und teilt sich den Schluessel mit dem Blatt.
  var SYS_SCHLUESSEL = 'vb-system';
  function sysFilterEinsetzen(it, root) {
    var zeilen = it._zeilen;
    if (!root || !zeilen) return;
    Array.prototype.forEach.call(root.querySelectorAll('[data-sysfilter]'), function (leiste) {
      var liste = leiste.nextElementSibling;
      if (!liste || !liste.matches('ul.wzb-q')) return;
      var hat = karte(), ohne = 0;
      Array.prototype.forEach.call(liste.querySelectorAll('li[data-z]'), function (li) {
        var o = zeilen[+li.getAttribute('data-z')];
        var ss = o ? zeilenSysteme(o) : [];
        li.setAttribute('data-sys', ss.length ? ss.join(' ').toLowerCase() : 'ohne');
        if (!ss.length) ohne++;
        ss.forEach(function (s) { hat[s] = (hat[s] || 0) + 1; });
      });
      var knoepfe = SYSTEME.filter(function (s) { return hat[s]; }).map(function (s) { return [s.toLowerCase(), s, hat[s]]; });
      if (ohne) knoepfe.push(['ohne', bw('buyNoSystem'), ohne]);
      if (knoepfe.length < 2) { leiste.hidden = true; return; }
      leiste.setAttribute('aria-label', bw('sysFilter'));
      leiste.innerHTML = '<button type="button" class="wzb-sysb" aria-pressed="true" data-sys="">' + esc(bw('sysAll')) + '</button>' +
        knoepfe.map(function (k) { return '<button type="button" class="wzb-sysb" aria-pressed="false" data-sys="' + k[0] + '">' + esc(k[1]) + ' <em>' + fmt(k[2]) + '</em></button>'; }).join('');
      leiste.hidden = false;
    });
    var gemerkt = merkLies(SYS_SCHLUESSEL);
    if (gemerkt) zeigeSystem(root, gemerkt);
  }
  // Je Liste mit Knoepfen: das gewaehlte System, wenn die Liste es kennt,
  // sonst alle Zeilen. Mit einem System entfaellt dort „Alle zeigen“.
  function zeigeSystem(root, sys) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-sysfilter]'), function (leiste) {
      var liste = leiste.nextElementSibling;
      if (leiste.hidden || !liste) return;
      var s = sys && leiste.querySelector('button[data-sys="' + cssEsc(sys) + '"]') ? sys : '';
      var alle = leiste.parentNode.querySelector('[data-alle-quellen]');
      if (alle && s) { alle.remove(); alle = null; }
      Array.prototype.forEach.call(leiste.querySelectorAll('button[data-sys]'), function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-sys') === s));
      });
      Array.prototype.forEach.call(liste.querySelectorAll('li[data-z]'), function (li) {
        if (!s) { if (!alle || +li.getAttribute('data-n') < GRENZE) li.hidden = false; return; }
        li.hidden = (li.getAttribute('data-sys') || '').split(' ').indexOf(s) < 0;
      });
    });
  }

  // Was schon bedient wurde, ueberlebt das Nachladen der Wege: der offene
  // Weg, ganz gezeigte Listen und der Fokus (sonst fiele er auf <body>).
  function wegZustand(oben) {
    var knopf = oben.querySelector('[data-wegknopf]');
    if (!knopf) {
      // Ohne Weg-Knoepfe (nur der Hinweis mit Melde-Link): nur den Fokus.
      var a0 = document.activeElement;
      return a0 && a0 !== oben && oben.contains(a0) ? { weg: '', fokus: '*', genau: null, ersatz: null, ganz: [], sys: null } : null;
    }
    var offen = oben.querySelector('[data-wegknopf][aria-expanded="true"]');
    var a = document.activeElement, fokus = null, genau = null, ersatz = null;
    if (a && a !== oben && oben.contains(a)) {
      var p = a.hasAttribute('data-wegknopf') ? a : a.closest('[data-wegpanel]');
      fokus = p ? p.getAttribute('data-wegknopf') || p.getAttribute('data-wegpanel') : '*';
      // Genauer, wo es geht: ein System-Knopf oder eine Zeile der Liste.
      var u = a.closest('ul.wzb-q[data-liste]');
      if (a.hasAttribute('data-sys') && a.closest('[data-sysfilter]')) genau = '[data-wegpanel="' + cssEsc(fokus) + '"] [data-sysfilter] button[data-sys="' + cssEsc(a.getAttribute('data-sys')) + '"]';
      else if (a.matches('li[data-z]') && u) genau = 'ul.wzb-q[data-liste="' + cssEsc(u.getAttribute('data-liste')) + '"] li[data-z="' + cssEsc(a.getAttribute('data-z')) + '"]';
      else if (a.hasAttribute('data-alle-quellen') && p) {
        // „Alle zeigen“; nimmt ein gemerktes System ihn weg, die erste Zeile.
        genau = '[data-wegpanel="' + cssEsc(fokus) + '"] [data-alle-quellen]';
        ersatz = '[data-wegpanel="' + cssEsc(fokus) + '"] ul.wzb-q li[data-z]:not([hidden])';
      }
    }
    var ganz = [];
    Array.prototype.forEach.call(oben.querySelectorAll('ul.wzb-q[data-liste]'), function (u) {
      if (u.querySelector('li[data-n="' + GRENZE + '"]') && !u.querySelector('li[hidden]')) ganz.push(u.getAttribute('data-liste'));
    });
    // Das gewaehlte System, falls sich die Seite nichts merken kann.
    var sb = null;
    Array.prototype.forEach.call(oben.querySelectorAll('[data-sysfilter]'), function (l) {
      var b = !l.hidden && l.querySelector('button[data-sys][aria-pressed="true"]');
      if (!sb && b && b.getAttribute('data-sys')) sb = b.getAttribute('data-sys');
    });
    return { weg: offen ? offen.getAttribute('data-wegknopf') : '', fokus: fokus, genau: genau, ersatz: ersatz, ganz: ganz, sys: sb };
  }
  function wegZustandZurueck(oben, z) {
    if (!z) return;
    // Bringt die Datei erst die zahlende Mission, wandert die einzige Zeile
    // des Sonderwegs in den Missionslohn: offen und Fokus gehen mit.
    var nachLohn = function (art) {
      return art === 'sonderweg' && !oben.querySelector('[data-wegpanel="sonderweg"]') &&
        oben.querySelector('[data-wegpanel="missionslohn"]') ? 'missionslohn' : art;
    };
    var vorherOffen = z.weg, vorherFokus = z.fokus;
    z.weg = nachLohn(z.weg);
    if (z.weg !== vorherOffen && merkLies(AUF_WEG) === vorherOffen) merkSchreib(AUF_WEG, z.weg);
    z.fokus = nachLohn(z.fokus);
    if (z.fokus !== vorherFokus) {
      // Die Zeilennummer aus dem Katalog bleibt beim Verschieben erhalten.
      var fokusNachLohn = function (selector) {
        return selector && selector.replace(/\[data-(liste|wegpanel)="sonderweg"\]/g, '[data-$1="missionslohn"]');
      };
      z.genau = fokusNachLohn(z.genau);
      z.ersatz = fokusNachLohn(z.ersatz);
    }
    z.ganz = z.ganz.map(nachLohn);
    // Nur einen offenen Weg zurueckholen: war keiner offen, stimmt schon,
    // was wegeHtml() aus dem Gemerkten zeichnet (auch ein Weg, den erst die
    // Datei bringt, etwa Herstellen).
    if (z.weg && oben.querySelector('[data-wegpanel="' + cssEsc(z.weg) + '"]')) zeigeWeg(oben, z.weg);
    if (z.sys) zeigeSystem(oben, z.sys);
    z.ganz.forEach(function (art) {
      var u = oben.querySelector('ul.wzb-q[data-liste="' + cssEsc(art) + '"]');
      if (!u) return;
      // Ein gewaehltes System (gemerkt, eben wieder gesetzt) geht vor.
      var leiste = u.previousElementSibling;
      var gedrueckt = leiste && !leiste.hidden && leiste.querySelector('button[data-sys][aria-pressed="true"]');
      if (gedrueckt && gedrueckt.getAttribute('data-sys')) return;
      Array.prototype.forEach.call(u.querySelectorAll('li[hidden]'), function (li) { li.hidden = false; });
      var b = u.parentNode.querySelector('[data-alle-quellen]');
      if (b) b.remove();
    });
    var f = z.genau && oben.querySelector(z.genau);
    if (f && (f.hidden || f.closest('[hidden]'))) f = null;
    if (!f && z.ersatz) f = oben.querySelector(z.ersatz);
    if (f && (f.hidden || f.closest('[hidden]'))) f = null;
    if (f && f.matches('li')) f.setAttribute('tabindex', '-1');
    if (!f) f = z.fokus && (z.fokus === '*' ? oben.querySelector('a[href],button') : oben.querySelector('[data-wegknopf="' + cssEsc(z.fokus) + '"]'));
    if (f) { try { f.focus({ preventScroll: true }); } catch (x) { /* alter Browser: ohne Fokus */ } }
  }

  function wegeEinsetzen(it, oben, unten) {
    // Ohne die Datei (oder solange sie laedt) stehen die Wege, die der
    // Katalog kennt: Kaufen, Finden, Sonderweg.
    var e = WEGE ? WEGE.i[it._i] || {} : {};
    if (oben && oben.isConnected) {
      var z = wegZustand(oben);
      oben.innerHTML = wegeHtml(it, e);
      sysFilterEinsetzen(it, oben);
      wegZustandZurueck(oben, z);
      var inh = oben.parentNode;
      if (inh) {
        setPreisNachtragen(inh);
        // Mit dem Herstellen-Weg steht das Rezept dort, nicht noch einmal unten.
        var cr = inh.querySelector('#wzb-craft');
        if (cr && CRAFT && CRAFT[it.id] && oben.querySelector('[data-wegpanel="herstellen"]')) {
          // Arbeitet man gerade im Rezept (Fokus darin), geht es offen mit
          // und gilt als gewaehlter Weg. Sonst gilt, wie bei jedem weiteren
          // Item, nur der gemerkte Weg (wegeHtml), nicht der Abschnitt.
          // Steht der Fokus nur auf dem zugeklappten Abschnitt, wandert er
          // mit, ohne den offenen Weg zu wechseln.
          var fok = cr.contains(document.activeElement), rOffen = !!cr.querySelector('details[open]');
          cr.remove();
          if (fok) {
            if (rOffen) {
              merkSchreib(AUF_WEG, 'herstellen');
              zeigeWeg(oben, 'herstellen');
            }
            var hk = oben.querySelector('[data-wegknopf="herstellen"]');
            if (hk) { try { hk.focus({ preventScroll: true }); } catch (x) { /* alter Browser: ohne Fokus */ } }
          }
        }
      }
    }
    if (unten && unten.isConnected) {
      var melden = unten.contains(document.activeElement);
      unten.innerHTML = mehrHtml(it, e);
      var ml = melden && unten.querySelector('[data-melden]');
      if (ml) { try { ml.focus({ preventScroll: true }); } catch (x) { /* alter Browser: ohne Fokus */ } }
    }
  }

  // „In 3D ansehen“ (src/lib/item3d.ts): der Dialog steht
  // einmal in der Seite (Item3dDialog.astro) und zeigt nacheinander das
  // jeweils gewaehlte Item; der Betrachter (assets/item3d.js) laedt
  // erst beim ersten Oeffnen. Welche Items ein Modell haben, sagt die Liste
  // (C.i3dListe); sie laedt mit dem ersten geoeffneten Item, und der Knopf
  // erscheint im Blatt, sobald sie da ist. Scheitert der Abruf, versucht es
  // das naechste Item neu.
  var I3D_DLG = C.i3dListe ? document.querySelector('dialog[data-i3d]') : null;
  var I3D = null, i3dLaeuft = null, i3dBetrachter = null;
  function ladeI3d() {
    if (!I3D_DLG) return null;
    if (i3dLaeuft) return i3dLaeuft;
    i3dLaeuft = fetch(C.i3dListe)
      .then(function (r) {
        if (!r.ok) throw new Error('3d list http ' + r.status);
        return r.json();
      })
      .then(function (l) {
        var basis = String((l && l.base) || '');
        if (basis.slice(-1) !== '/') basis += '/';
        var m = karte(), items = (l && l.items) || {};
        Object.keys(items).forEach(function (id) {
          var e = items[id];
          if (Array.isArray(e) && typeof e[0] === 'string' && e[0]) m[id] = { url: basis + e[0], kb: Number(e[1]) || 0 };
        });
        I3D = m;
      })
      .catch(function () { i3dLaeuft = null; });
    return i3dLaeuft;
  }
  // Knopf ins Blatt des Items, wenn es ein Modell hat: hinter dem Hauptknopf
  // (bei Erzen die Mining-Seite), sonst an den Anfang der Handlungen. Nur in genau
  // das Blatt, fuer das er bestellt wurde (der Rueckruf kommt spaeter).
  function i3dEinsetzen(it, akt) {
    if (!I3D || !I3D[it.id] || !akt || !akt.isConnected || akt.querySelector('[data-i3d-zeige]')) return;
    var h = '<button type="button" class="wzb-neben" data-i3d-zeige="' + esc(it.id) + '" aria-haspopup="dialog">' +
      '<span class="wi wi--cube" aria-hidden="true"></span><span>' + esc(I3D_DLG.dataset.open) + '</span><span class="wi wi--arrow" aria-hidden="true"></span></button>';
    var haupt = akt.querySelector('.wzb-haupt');
    if (haupt) haupt.insertAdjacentHTML('afterend', h);
    else akt.insertAdjacentHTML('afterbegin', h);
  }
  // Auswahl unter der Buehne (Krisz 27.11.2026, wie im Prototyp): dieses
  // Item, seine anderen Farben einzeln oder alle nebeneinander, das ganze Set
  // getragen und dessen Einzelteile. Jede Ansicht ist eine Liste von Items
  // und eine Art (einzeln, nebeneinander, getragen); der Betrachter liest
  // sie aus data-i3d-modelle und data-i3d-art. Gezeigt wird nur, was ein
  // Modell hat; bleibt ausser dem Item nichts, bleibt die Auswahl verborgen.
  var I3D_REIHE_MAX = 6;            // nebeneinander hoechstens so viele Teile
  var I3D_UNTERANZUG = 'tcs-4-undersuit'; // wenn das Set keinen eigenen hat
  var I3D_STELLE = { Helmet: 'Helmet', Core: 'Torso', Torso: 'Torso', Arms: 'Arms', Legs: 'Legs', Backpack: 'Backpack', FullBody: 'Undersuit', Undersuit: 'Undersuit' };
  var I3D_STELLE_WORT = /\b(?:armou?r|helmet|core|torso|arms|legs|backpack|undersuit|exploration|suit)\b/gi;
  var I3D_WAHL = I3D_DLG && I3D_DLG.querySelector('[data-i3d-wahl]');
  var i3dAnsichten = [], i3dJetzt = -1;
  function i3dMit(it) { return !!(it && I3D && I3D[it.id]); }
  function i3dStelle(it) {
    var p = it.game && it.game.part;
    if (p && I3D_STELLE[p]) return I3D_STELLE[p];
    var m = /\b(helmet|core|torso|arms|legs|backpack|undersuit)\b/i.exec(it.name || '');
    return m ? I3D_STELLE[m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase()] : null;
  }
  // Die Farbe eines Set-Teils: sein Name ohne die Woerter des Set-Namens und
  // ohne die Stelle („Corbel Legs Raider Camo“ im Set Corbel: „Raider Camo“).
  // Ausserhalb eines Sets der Zusatz in Anfuehrungszeichen.
  function i3dFarbe(it, st) {
    if (!st) { var q = /["“„]([^"“”„]+)["“”]/.exec(it._n); return q ? q[1].trim() : ''; }
    var n = ' ' + String(it._n).replace(/["“”„]/g, ' ') + ' ';
    // Ein Teil aus einer Reihe mit eigenem Namen (der Helm des ADP-Sets heisst
    // im Spiel „Balor HCH Helmet“): bis einschliesslich des Stellen-Worts steht
    // der Name der Reihe, die Farbe dahinter („Balor HCH Helmet Aqua“: „Aqua“).
    var erstes = String(st.name).split(/\s+/)[0];
    if (erstes && n.replace(/\s+/g, ' ').toLowerCase().indexOf(' ' + erstes.toLowerCase() + ' ') < 0) {
      var sw = /\s(?:helmet|core|torso|arms|legs|backpack|undersuit)(?=\s)/i.exec(n);
      if (sw) n = ' ' + n.slice(sw.index + sw[0].length) + ' ';
    }
    String(st.name).split(/\s+/).forEach(function (wort) {
      if (!wort) return;
      n = n.replace(new RegExp('\\s' + wort.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=\\s)', 'i'), ' ');
    });
    return n.replace(I3D_STELLE_WORT, ' ').replace(/\s+/g, ' ').trim();
  }
  // Der Name ohne Farbe („Corbel Legs“), fuer den Titel nebeneinander.
  function i3dGrundname(it, st) {
    var f = i3dFarbe(it, st);
    if (!st) return it._basis;
    if (!f) return it._n;
    var i = it._n.toLowerCase().indexOf(f.toLowerCase());
    return i < 0 ? st.name : (it._n.slice(0, i) + ' ' + it._n.slice(i + f.length)).replace(/["\u201c\u201d\u201e]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function i3dOrd(a, b) { return a._o - b._o; }
  // Andere Farben desselben Teils: im Set dieselbe Stelle, sonst dasselbe
  // Grundmodell (Name ohne Zusatz) in derselben Kategorie.
  function i3dFarbenVon(it) {
    var st = setOf(it), stelle = st && i3dStelle(it);
    var l = st && stelle
      ? setTeile(st).filter(function (x) { return i3dStelle(x) === stelle; })
      : ITEMS.filter(function (x) { return x._basis === it._basis && x.category === it.category; });
    return l.filter(function (x) { return x.id !== it.id && i3dMit(x); }).sort(i3dOrd);
  }
  // Das ganze Set getragen: je Stelle das Teil in der Farbe des Items, sonst
  // das Grundmodell oder das erste; ohne eigenen Unteranzug der TCS-4, damit
  // der Koerper nicht hohl bleibt. Erst ab zwei Ruestungsteilen ein Set.
  function i3dSetVon(it) {
    var st = setOf(it);
    if (!st) return null;
    var farbe = i3dFarbe(it, st).toLowerCase(), stellen = karte(), gleich = true;
    setTeile(st).filter(i3dMit).sort(i3dOrd).forEach(function (x) {
      var k = i3dStelle(x);
      if (!k) return;
      var f = i3dFarbe(x, st).toLowerCase(), r = x.id === it.id ? 3 : f === farbe ? 2 : f === '' ? 1 : 0;
      if (!stellen[k] || r > stellen[k].r) stellen[k] = { it: x, r: r };
    });
    var teile = [];
    SLOT_ORDER.forEach(function (k) {
      if (!stellen[k]) return;
      if (stellen[k].r < 2) gleich = false;
      teile.push({ it: stellen[k].it, stelle: k, eigen: stellen[k].r >= 2 });
    });
    var ruestung = teile.filter(function (t) { return t.stelle !== 'Undersuit'; }).length;
    if (ruestung < 2) return null;
    if (!stellen.Undersuit && BYID[I3D_UNTERANZUG] && i3dMit(BYID[I3D_UNTERANZUG])) teile.push({ it: BYID[I3D_UNTERANZUG], stelle: 'Undersuit', eigen: false });
    var name = gleich && farbe ? st.name + ' ' + i3dFarbe(it, st) : st.name;
    return { teile: teile, name: name };
  }
  function i3dAnsicht(items, art, titel) {
    return { ids: items.map(function (x) { return x.id; }), art: items.length < 2 ? 'einzeln' : art, titel: titel };
  }
  function i3dChip(i, text, voll, zusatz) {
    return '<button type="button" class="i3d__chip' + (zusatz || '') + '" data-i3d-ansicht="' + i + '" aria-pressed="false"' +
      (voll && voll !== text ? ' title="' + esc(voll) + '"' : '') + '>' + esc(text) + '</button>';
  }
  function i3dReihe(lbl, chips) {
    return '<div class="i3d__reihe" role="group" aria-label="' + esc(lbl) + '"><p class="i3d__lbl" aria-hidden="true">' + esc(lbl) + '</p>' + chips + '</div>';
  }
  function i3dWahlBauen(it) {
    var A = [i3dAnsicht([it], 'einzeln', it._n)], h = '';
    var st = setOf(it), farben = i3dFarbenVon(it);
    var reihen = [i3dReihe(w('i3dDieses'), i3dChip(0, it._n))];
    if (farben.length) {
      var chips = farben.map(function (x) {
        A.push(i3dAnsicht([x], 'einzeln', x._n));
        return i3dChip(A.length - 1, i3dFarbe(x, st) || w('i3dGrund'), x._n);
      }).join('');
      var reihe = [it].concat(farben).slice(0, I3D_REIHE_MAX), gesamt = farben.length + 1;
      A.push(i3dAnsicht(reihe, 'nebeneinander', i3dGrundname(it, st) + ': ' + reihe.map(function (x) { return i3dFarbe(x, st) || w('i3dGrund'); }).join(', ')));
      chips += i3dChip(A.length - 1, gesamt > I3D_REIHE_MAX
        ? fuell(w('i3dAuswahl'), { n: I3D_REIHE_MAX, total: gesamt })
        : fuell(w('i3dAlle'), { n: gesamt }), '', ' i3d__chip--alle');
      reihen.push(i3dReihe(w('i3dFarben'), chips));
    }
    var satz = i3dSetVon(it);
    if (satz) {
      var getragen = fuell(w('i3dGetragen'), { name: satz.name });
      A.push(i3dAnsicht(satz.teile.map(function (t) { return t.it; }), 'getragen', getragen));
      reihen.push(i3dReihe(w('i3dSet'), i3dChip(A.length - 1, getragen)));
      var teile = satz.teile.filter(function (t) { return t.it.id !== it.id; }).map(function (t) {
        A.push(i3dAnsicht([t.it], 'einzeln', t.it._n));
        return i3dChip(A.length - 1, t.eigen ? tr('slot' + t.stelle, t.stelle) : t.it._n, t.it._n);
      }).join('');
      if (teile) reihen.push(i3dReihe(w('i3dTeile'), teile));
    }
    i3dAnsichten = A;
    i3dJetzt = -1;
    if (I3D_WAHL) {
      h = reihen.length > 1 ? reihen.join('') : '';
      I3D_WAHL.innerHTML = h;
      I3D_WAHL.hidden = !h;
    }
  }
  function i3dMb(kb) { return (kb / 1024).toLocaleString(NF, { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  // Setzt Titel, Groesse und Modelle der Ansicht an den Dialog (wie auf der
  // Item-Seite, Item3dDialog.astro) und laesst den Betrachter laden.
  function i3dZeigeAnsicht(i) {
    var a = i3dAnsichten[i], d = I3D_DLG;
    if (!a || !d) return;
    var urls = [], kb = 0;
    a.ids.forEach(function (id) { var m = I3D && I3D[id]; if (m) { urls.push(m.url); kb += m.kb; } });
    if (!urls.length) return;
    i3dJetzt = i;
    d.dataset.i3dModel = urls[0];
    d.dataset.i3dModelle = urls.join(' ');
    d.dataset.i3dArt = a.art;
    d.setAttribute('aria-label', d.dataset.title.replace('{name}', a.titel));
    d.querySelector('[data-i3d-name]').textContent = a.titel;
    d.querySelector('[data-i3d-size]').textContent = !kb ? ''
      : urls.length > 1 ? fuell(w('i3dTeileGroesse'), { n: urls.length, mb: i3dMb(kb) })
        : d.dataset.size.replace('{mb}', i3dMb(kb));
    if (I3D_WAHL) Array.prototype.forEach.call(I3D_WAHL.querySelectorAll('[data-i3d-ansicht]'), function (b) {
      b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-i3d-ansicht')) === i));
    });
    if (!d.open) d.showModal();
    i3dBetrachter = i3dBetrachter || import(d.dataset.src);
    i3dBetrachter.then(function (mod) { if (d.open && i3dJetzt === i) mod.zeige(d); }).catch(function () {
      i3dBetrachter = null;
      var s = d.querySelector('[data-i3d-status]');
      s.textContent = d.dataset.fail;
      s.hidden = false;
    });
  }
  function zeigeI3d(id) {
    var it = BYID[id];
    if (!i3dMit(it) || !I3D_DLG) return;
    i3dWahlBauen(it);
    i3dZeigeAnsicht(0);
  }
  if (I3D_DLG) {
    I3D_DLG.querySelector('[data-i3d-zu]').addEventListener('click', function () { I3D_DLG.close(); });
    I3D_DLG.addEventListener('click', function (e) {
      if (e.target === I3D_DLG) { I3D_DLG.close(); return; }
      var b = e.target.closest && e.target.closest('[data-i3d-ansicht]');
      if (b && I3D_WAHL && I3D_WAHL.contains(b)) i3dZeigeAnsicht(Number(b.getAttribute('data-i3d-ansicht')));
    });
  }

  function zeigeBlatt(html, opt) {
    opt = opt || {};
    // Lag der Fokus im alten Inhalt (etwa „Set ansehen“ per Enter), faellt er
    // mit ihm weg; er geht dann an die neue Ueberschrift, nicht an die Seite.
    var fokusDrin = el.inh.contains(document.activeElement);
    el.inh.innerHTML = html;
    if (!STILL.matches) {
      el.inh.classList.remove('is-frisch'); void el.inh.offsetWidth; el.inh.classList.add('is-frisch');
    }
    el.box.scrollTop = 0;
    var oben = STAPEL.length ? STAPEL[STAPEL.length - 1] : null;
    if (oben) {
      el.zur.hidden = false;
      el.zur.lastElementChild.textContent = w('zurueck').replace('{name}', oben.name);
    } else el.zur.hidden = true;
    var titel = el.inh.querySelector('#wzb-name');
    el.blatt.setAttribute('aria-label', titel ? titel.textContent : w('ueTitel'));
    if (fokusDrin) {
      var f = titel || el.box;
      if (f === titel) titel.setAttribute('tabindex', '-1');
      try { f.focus({ preventScroll: true }); } catch (e) {}
    }
    if (window.VBScrollAffordance) window.VBScrollAffordance();
  }
  // Offene Abschnitte bleiben fuers naechste Item offen („toggle“ steigt
  // nicht auf, daher in der Einfangphase).
  el.inh.addEventListener('toggle', function (e) {
    var d = e.target;
    if (!d || !d.matches || !d.matches('details.wzb-ab[data-ab]')) return;
    var k = d.getAttribute('data-ab');
    var l = merkLies(AUF_AB).split(' ').filter(function (x) { return x && x !== k; });
    if (d.open) l.push(k);
    merkSchreib(AUF_AB, l.join(' '));
  }, true);
  el.inh.addEventListener('animationend', function (e) { if (e.target === el.inh) el.inh.classList.remove('is-frisch'); });

  function oeffneItem(it, opt) {
    opt = opt || {};
    if (!opt.stapel) STAPEL = [];
    S.item = it.id;
    S.satz = null;
    // Ein neuer Versuch fuer die Wege beginnt vor dem Blatt (wegeHtml).
    if (!WEGE) ladeWege();
    zeigeBlatt(blattItem(it));
    markiere();
    // Der Rueckruf gehoert zu genau diesem Blatt: oeffnet man inzwischen ein
    // anderes und wieder dieses Item, ist der alte Platzhalter weg, und nur
    // der juengste Aufruf fuellt das Blatt.
    var platz = document.getElementById('wzb-craft');
    var oben = document.getElementById('wzb-wege'), unten = document.getElementById('wzb-mehr');
    // Jeder Abschnitt kommt, sobald seine Datei da ist; „Falschen Wert
    // melden“ steht sofort und wartet auf keine.
    if (unten) unten.innerHTML = mehrHtml(it, {});
    if (CRAFT) craftEinsetzen(it, platz);
    else ladeCraft().then(function () { craftEinsetzen(it, platz); herstellenNachtragen(it, oben); });
    if (WEGE) wegeEinsetzen(it, oben, unten);
    else {
      // Die Wege aus dem Katalog stehen schon (blattItem); ihre Systeme
      // kennt die Liste erst mit der Datei, die Zeilen mit Ort aber sofort.
      sysFilterEinsetzen(it, oben);
      ladeWege().then(function () { wegeEinsetzen(it, oben, unten); });
    }
    var akt = document.getElementById('wzb-akt');
    if (I3D) i3dEinsetzen(it, akt);
    else if (I3D_DLG) { var l3 = ladeI3d(); if (l3) l3.then(function () { i3dEinsetzen(it, akt); }); }
    if (!opt.still) telefonAuf();
    if (!opt.ohneUrl) schreibeUrl();
  }
  function oeffneSatz(st, opt) {
    opt = opt || {};
    if (!opt.stapel) STAPEL = [];
    S.satz = st.id;
    S.item = null;
    zeigeBlatt(blattSatz(st));
    markiere();
    // Die Preiszeile des Sets kommt mit /items-wege.json.
    if (WEGE) setPreisNachtragen(el.inh);
    else ladeWege().then(function () { setPreisNachtragen(el.inh); });
    if (!opt.still) telefonAuf();
    if (!opt.ohneUrl) schreibeUrl();
  }
  function ueberblick(opt) {
    opt = opt || {};
    STAPEL = [];
    S.item = null; S.satz = null;
    zeigeBlatt(UEBERBLICK);
    markiere();
    if (!opt.ohneUrl) schreibeUrl();
  }
  function markiere() {
    el.gitter.querySelectorAll('.wz-k.is-sel').forEach(function (k) { k.classList.remove('is-sel'); });
    var sel = S.item ? '.wz-k[data-id="' + cssEsc(S.item) + '"]' : S.satz ? '.wz-k[data-satz="' + cssEsc(S.satz) + '"]' : null;
    var k = sel && el.gitter.querySelector(sel);
    if (k) k.classList.add('is-sel');
    return k;
  }
  function cssEsc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'); }

  // Blatt am Telefon: von unten, Zurueck des Geraets schliesst es.
  var blattGeschoben = false;
  // Das Zurueck aus telefonZu() selbst (Schliessen-Knopf, Gruppe, „Set-Teile
  // zeigen“): sein popstate laesst einen wartenden Schreibvorgang stehen,
  // denn den hat der Aufrufer gerade fuer die Liste angestossen.
  // zurueckVerfallen: wann der Ersatz-Timer aufgegeben hat (siehe telefonZu).
  var eigenesZurueck = false, zurueckTimer = 0, zurueckVerfallen = 0;
  // Offen deckt das Blatt die Seite ganz zu. Alles daneben wird inert,
  // damit Tab und Vorleser im Blatt bleiben; beim Schliessen kommt genau
  // das zurueck, was hier gesetzt wurde.
  var traege = [];
  function aussenTraege(an) {
    if (!an) {
      traege.forEach(function (x) { x.inert = false; });
      traege = [];
      return;
    }
    for (var n = el.blatt; n && n.parentElement && n !== document.body; n = n.parentElement) {
      Array.prototype.forEach.call(n.parentElement.children, function (x) {
        // Der 3D-Dialog liegt neben dem Werkzeug und oeffnet ueber dem Blatt.
        if (x === n || x.inert || /^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(x.tagName) || x === I3D_DLG) return;
        x.inert = true;
        traege.push(x);
      });
    }
  }
  function telefonAuf(ausHistorie) {
    if (!TELEFON.matches || el.blatt.classList.contains('is-offen')) return;
    el.blatt.classList.add('is-offen');
    zurueckVerfallen = 0;
    aussenTraege(true);
    if (window.VBScrollLock) window.VBScrollLock.lock();
    if (ausHistorie) blattGeschoben = true;
    // Der Blatteintrag traegt die Auswahl sofort, nicht erst mit dem
    // verzoegerten schreibeUrl(): geht man zurueck, bevor der schreibt, findet
    // Vorwaerts sonst einen Eintrag ohne Item und oeffnet das Blatt nicht.
    // Der Eintrag der Liste darunter bleibt, wie er ist.
    // Steht man schon auf einem Blatteintrag (das Fenster war zwischendurch
    // breit und hat nur das Overlay geschlossen), dient er weiter; sonst
    // laege ein zweiter darueber, und Schliessen oeffnete das Blatt gleich
    // wieder.
    else if (history.state && history.state.wzBlatt) { try { history.replaceState(history.state, '', adresse()); } catch (e) {} blattGeschoben = true; }
    else {
      // Wartet noch ein Schreibvorgang (Enter in der Suche wendet sie an und
      // oeffnet im selben Zug den ersten Treffer), gehoert er dem Eintrag der
      // Liste: dorthin, bevor der Blatteintrag darueber entsteht, mit der
      // Auswahl, die dort stand. Sonst traefe er den Blatteintrag, und
      // Zurueck zeigte die Liste ohne die Suche.
      if (urlTimer && !eigenesZurueck) {
        clearTimeout(urlTimer); urlTimer = 0;
        try { history.replaceState(history.state, '', adresse(true)); } catch (e) {}
      }
      try { history.pushState({ wzBlatt: 1 }, '', adresse()); blattGeschoben = true; } catch (e) {}
    }
    setTimeout(function () { try { el.box.focus({ preventScroll: true }); } catch (e) {} }, 30);
  }
  function telefonZu(ausHistorie) {
    if (!el.blatt.classList.contains('is-offen')) return false;
    el.blatt.classList.remove('is-offen');
    aussenTraege(false);
    if (window.VBScrollLock) window.VBScrollLock.unlock();
    if (!ausHistorie && blattGeschoben) {
      blattGeschoben = false;
      eigenesZurueck = true;
      try { history.back(); } catch (e) { eigenesZurueck = false; }
      // Kommt nach einer Sekunde noch kein popstate, gibt der Ersatz-Timer
      // das Warten auf, damit Schreibvorgaenge nicht dauerhaft ruhen. In den
      // Blatteintrag schreibt er nicht: ein spaetes Zurueck landet noch auf
      // dem Listeneintrag und schreibt dort (popstate, zurueckVerfallen).
      clearTimeout(zurueckTimer);
      if (eigenesZurueck) zurueckTimer = setTimeout(function () {
        if (!eigenesZurueck) return;
        eigenesZurueck = false;
        zurueckVerfallen = Date.now();
        if (!(history.state && history.state.wzBlatt)) schreibeUrl();
      }, 1000);
    }
    blattGeschoben = false;
    var k = markiere();
    if (k) { var f = k.querySelector('a') || k; try { f.focus({ preventScroll: true }); } catch (e) {} }
    return true;
  }
  // Zurueck schliesst das Blatt und uebernimmt die Auswahl aus der Adresse
  // des Eintrags, auf dem man landet: steht dort kein Item, ist auch keines
  // mehr gewaehlt. Sonst schriebe die naechste Aenderung das alte Item in
  // die Adresse der Liste, und ein Neuladen oeffnete das Blatt wieder.
  // Vorwaerts auf einen Eintrag, den das Blatt angelegt hat, oeffnet es
  // wieder, mit der Auswahl aus der Adresse und ohne neuen Eintrag.
  // Ein noch wartender Schreibvorgang gehoert zum Eintrag, von dem man kam,
  // und verfaellt beim Zurueck oder Vorwaerts des Nutzers: er schriebe sonst
  // den alten Stand in den Eintrag, auf dem man landet (etwa die Id statt des
  // Namens in einen geteilten Link). Wer hier oeffnet oder leert, stoesst
  // schreibeUrl() neu an, mit dem Stand nach der Uebernahme.
  // item= nimmt die Id, ersatzweise den Namen (geteilte Links von Hand).
  function itemAusWunsch(w) {
    if (!w) return null;
    if (BYID[w]) return BYID[w];
    var k = String(w).trim().toLowerCase();
    for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].name.toLowerCase() === k) return ITEMS[i];
    return null;
  }
  function auswahlAusAdresse(ohneUrl) {
    var p = new URLSearchParams(location.search), it = itemAusWunsch(p.get('item')), sid = p.get('satz');
    if (it) { if (S.item !== it.id) oeffneItem(it, { still: true, ohneUrl: ohneUrl }); return true; }
    if (sid && SETS[sid]) { if (S.satz !== sid) oeffneSatz(SETS[sid], { still: true, ohneUrl: ohneUrl }); return true; }
    return false;
  }
  // Filter, Suche und Sortierung aus der Adresse, ausgehend vom Grundstand
  // (leseUrl setzt nur, was in der Adresse steht). Liefert, ob sich die
  // Trefferliste dadurch aendert.
  function filterSchluessel() {
    return [S.tab, S.gruppe && S.gruppe.s, S.blatt && S.blatt.s, S.q, S.art, S.gr, S.pk, S.sel, S.ziel, S.wk, S.set, S.sort].join('|');
  }
  function filterAusAdresse() {
    var vorher = filterSchluessel();
    setzeTab('items', true);
    S.gruppe = null; S.blatt = null; S.q = ''; S.art = 'all'; S.gr = null;
    S.pk = null; S.sel = null; S.ziel = null; S.wk = null; S.set = null; S.sort = 'relevanz';
    el.q.value = ''; el.suche.classList.remove('hat-text');
    leseUrl();
    return filterSchluessel() !== vorher;
  }
  // Zurueck und Vorwaerts des Nutzers stellen den Eintrag her, auf dem man
  // landet: Filter und Auswahl aus seiner Adresse, ohne in sie zu schreiben.
  // Das eigene Zurueck aus telefonZu() ist keine solche Navigation: dort hat
  // der Aufrufer gerade Filter fuer die Liste gesetzt, und sein wartender
  // Schreibvorgang traegt sie in deren Eintrag.
  window.addEventListener('popstate', function (e) {
    // Zurueck bei offenem 3D-Dialog (Wischgeste ohne Zurueck-Taste, die ihn
    // selbst schliesst): er geht mit zu, sonst bliebe er ueber der Liste.
    if (I3D_DLG && I3D_DLG.open) I3D_DLG.close();
    var eigenes = eigenesZurueck;
    // Ein eigenes Zurueck, das erst nach dem Ersatz-Timer ankommt (langsame
    // Traversierung), bleibt ein eigenes: es landet binnen zehn Sekunden auf
    // einem Eintrag ohne Blatt.
    if (!eigenes && zurueckVerfallen && Date.now() - zurueckVerfallen < 10000 && !(e.state && e.state.wzBlatt)) eigenes = true;
    zurueckVerfallen = 0;
    eigenesZurueck = false;
    clearTimeout(zurueckTimer);
    // Eigenes Zurueck: jetzt erst steht der Eintrag der Liste an, und dorthin
    // gehoert der Stand, den der Aufrufer gesetzt hat (schreibeUrl wartet
    // bis hierher, siehe dort). Sonst verfaellt ein wartender Schreibvorgang.
    // Ebenso die noch nicht angewendete Eingabe: das Feld zeigt jetzt die
    // Suche des Eintrags, und der Tipp-Timer schriebe sie (getrimmt) zurueck.
    if (eigenes) schreibeUrl();
    else { clearTimeout(urlTimer); urlTimer = 0; clearTimeout(tippTimer); }
    // Noch vor dem Katalog: was er nach dem Laden oeffnet, kommt jetzt aus
    // dem Eintrag, auf dem man steht, nicht mehr aus dem beim Start; die
    // Filter ebenso. Ohne Navigation bleibt es beim Tieflink und bei dem,
    // was man waehrend des Ladens getippt hat.
    if (!bereit) {
      var pw = new URLSearchParams(location.search);
      wunsch = { item: pw.get('item'), satz: pw.get('satz') };
      if (!eigenes) filterAusAdresse();
      return;
    }
    var offen = el.blatt.classList.contains('is-offen');
    if (!eigenes && bereit && filterAusAdresse()) anwenden({ ohneUrl: true });
    if (!(e.state && e.state.wzBlatt)) {
      if (offen) telefonZu(true);
      if (bereit && !auswahlAusAdresse(!eigenes) && (S.item || S.satz)) ueberblick({ ohneUrl: !eigenes });
      return;
    }
    // Auswahl aus der Adresse in jeder Breite; nur das Overlay ist Sache
    // des Telefons.
    if (!bereit) return;
    if (auswahlAusAdresse(true) && TELEFON.matches && !offen) telefonAuf(true);
  });
  el.x.addEventListener('click', function () { telefonZu(false); });
  el.blatt.addEventListener('click', function (e) { if (e.target === el.blatt) telefonZu(false); });
  TELEFON.addEventListener && TELEFON.addEventListener('change', function (m) {
    if (!m.matches && el.blatt.classList.contains('is-offen')) {
      el.blatt.classList.remove('is-offen');
      aussenTraege(false);
      if (window.VBScrollLock) window.VBScrollLock.unlock();
    }
  });

  el.zur.addEventListener('click', function () {
    var z = STAPEL.pop();
    if (!z) return;
    if (z.typ === 'item' && BYID[z.id]) oeffneItem(BYID[z.id], { stapel: true, still: true });
    else if (z.typ === 'satz' && SETS[z.id]) oeffneSatz(SETS[z.id], { stapel: true, still: true });
  });

  function aktuellerEintrag() {
    if (S.item && BYID[S.item]) return { typ: 'item', id: S.item, name: BYID[S.item]._n };
    if (S.satz && SETS[S.satz]) return { typ: 'satz', id: S.satz, name: SETS[S.satz].name };
    return null;
  }
  el.inh.addEventListener('click', function (e) {
    var t = e.target.closest('button,a');
    if (!t || !el.inh.contains(t)) return;
    if (t.hasAttribute('data-wegknopf')) {
      // Ein Weg klappt auf, ein zweiter Druck klappt ihn zu; offen ist
      // hoechstens einer, und die Wahl gilt fuers naechste Item.
      var art = t.getAttribute('data-wegknopf'), auf = t.getAttribute('aria-expanded') !== 'true';
      zeigeWeg(el.inh, auf ? art : '');
      merkSchreib(AUF_WEG, auf ? art : '');
    } else if (t.hasAttribute('data-i3d-zeige')) {
      zeigeI3d(t.getAttribute('data-i3d-zeige'));
    } else if (t.hasAttribute('data-oeffne')) {
      var it = BYID[t.getAttribute('data-oeffne')];
      if (!it || it.id === S.item) return;
      var cur = aktuellerEintrag();
      if (cur) STAPEL.push(cur);
      oeffneItem(it, { stapel: true, still: true });
    } else if (t.hasAttribute('data-satz')) {
      var st = SETS[t.getAttribute('data-satz')];
      if (!st) return;
      var c2 = aktuellerEintrag();
      if (c2) STAPEL.push(c2);
      oeffneSatz(st, { stapel: true, still: true });
    } else if (t.hasAttribute('data-setfilter')) {
      // Zeigt genau die Teile des Sets: Filter, die nur fuer Items gelten
      // (Art, Groesse, Klasse, Seltenheit), und die Suche, die den Set-Namen
      // traf und nicht jedes Teil, fallen weg.
      S.set = t.getAttribute('data-setfilter');
      setzeTab('items', true);
      S.gruppe = null; S.blatt = null;
      S.art = 'all'; S.gr = null; S.pk = null; S.sel = null; S.ziel = null; S.wk = null;
      clearTimeout(tippTimer); S.q = ''; el.q.value = ''; el.suche.classList.remove('hat-text');
      telefonZu(false);
      anwenden();
    } else if (t.hasAttribute('data-gruppe') && t.tagName === 'BUTTON') {
      var g = G_SLUG[t.getAttribute('data-gruppe')];
      if (g) { telefonZu(false); waehleKat(g, null); }
    } else if (t.hasAttribute('data-kat') && t.tagName === 'BUTTON') {
      var gr = G_ROOT[t.getAttribute('data-root')];
      var b = null;
      if (gr) gr.b.forEach(function (x) { if (x.s === t.getAttribute('data-kat')) b = x; });
      if (b) { telefonZu(false); waehleKat(gr, b); }
    } else if (t.hasAttribute('data-sys') && t.closest('[data-sysfilter]')) {
      var sys = t.getAttribute('data-sys') || '';
      zeigeSystem(el.inh, sys);
      merkSchreib(SYS_SCHLUESSEL, sys);
    } else if (t.hasAttribute('data-alle-quellen')) {
      // Der Knopf verschwindet; der Fokus geht auf die erste neu gezeigte
      // Quelle, statt auf den Seitenanfang zu fallen.
      var neu = t.parentNode.querySelectorAll('.wzb-q li[hidden]');
      neu.forEach(function (li) { li.hidden = false; });
      if (neu[0]) { neu[0].setAttribute('tabindex', '-1'); try { neu[0].focus({ preventScroll: true }); } catch (e2) {} }
      t.remove();
    }
  });

  /* ---------- Treffer bedienen ---------- */
  el.gitter.addEventListener('click', function (e) {
    var weg = e.target.closest('[data-alles-weg]');
    if (weg) { allesZurueck(); return; }
    var tag = e.target.closest('.wz-tag[data-set]');
    if (tag) {
      e.preventDefault(); e.stopPropagation();
      S.set = tag.getAttribute('data-set');
      anwenden();
      return;
    }
    var k = e.target.closest('.wz-k');
    if (!k || k.classList.contains('wz-k--leer')) return;
    if (e.target.closest('a') && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)) return;
    e.preventDefault();
    waehleKachel(k);
  });
  el.gitter.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var k = e.target.closest('.wz-k');
    if (!k || e.target !== k) return;
    e.preventDefault();
    waehleKachel(k);
  });
  function waehleKachel(k) {
    if (k.hasAttribute('data-satz')) { var st = SETS[k.getAttribute('data-satz')]; if (st) oeffneSatz(st); }
    else { var it = BYID[k.getAttribute('data-id')]; if (it) oeffneItem(it); }
  }
  el.gitter.addEventListener('scroll', function () {
    el.gitter.classList.toggle('is-oben', el.gitter.scrollTop > 4);
  }, { passive: true });

  // Pfeiltasten: naechster oder voriger Treffer, wie in einer Liste.
  function schritt(d) {
    if (!TREFFER.length) return;
    var key = S.tab === 'sets' ? 'satz' : 'item';
    var cur = S[key], idx = -1;
    for (var i = 0; i < TREFFER.length; i++) if (TREFFER[i].id === cur) { idx = i; break; }
    var ni = idx < 0 ? 0 : Math.max(0, Math.min(TREFFER.length - 1, idx + d));
    if (ni === idx) return;
    while (ni >= GEZEIGT && GEZEIGT < TREFFER.length) mehr();
    var x = TREFFER[ni];
    pfeilWahl = x.id;
    if (key === 'satz') oeffneSatz(x, { still: true }); else oeffneItem(x, { still: true });
    var k = markiere();
    if (k) k.scrollIntoView({ block: 'nearest', behavior: STILL.matches ? 'auto' : 'smooth' });
  }

  /* ---------- Suche, Sortierung, Ansicht, Reiter ---------- */
  var tippTimer = 0;
  // Was die Pfeiltasten zuletzt gewaehlt haben: Enter oeffnet dann diesen
  // Treffer (am Telefon im Blatt), nicht den ersten. Tippen hebt das auf.
  var pfeilWahl = null;
  el.q.addEventListener('input', function () {
    pfeilWahl = null;
    el.suche.classList.toggle('hat-text', !!el.q.value);
    clearTimeout(tippTimer);
    tippTimer = setTimeout(function () { S.q = el.q.value.trim(); anwenden(); }, 110);
  });
  el.q.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault(); clearTimeout(tippTimer); S.q = el.q.value.trim(); anwenden();
      var ziel = null;
      if (pfeilWahl) for (var i = 0; i < TREFFER.length; i++) if (TREFFER[i].id === pfeilWahl) { ziel = TREFFER[i]; break; }
      ziel = ziel || TREFFER[0];
      if (ziel) { if (S.tab === 'sets') oeffneSatz(ziel); else oeffneItem(ziel); }
    }
  });
  el.leeren.addEventListener('click', function (e) {
    e.preventDefault();
    el.q.value = ''; S.q = ''; el.suche.classList.remove('hat-text');
    anwenden(); el.q.focus();
  });
  el.sort.addEventListener('change', function () { S.sort = el.sort.value; anwenden(); });
  wz.querySelectorAll('.wz-ansicht button').forEach(function (b) {
    b.addEventListener('click', function () {
      S.ansicht = b.getAttribute('data-ansicht');
      try { localStorage.setItem('wz-items-ansicht', S.ansicht); } catch (e) {}
      ansichtKnoepfe();
      el.gitter.classList.toggle('is-liste', S.ansicht === 'liste');
      if (!STILL.matches) { el.gitter.classList.remove('is-frisch'); void el.gitter.offsetWidth; el.gitter.classList.add('is-frisch'); }
      schreibeUrl();
    });
  });
  function ansichtKnoepfe() {
    wz.querySelectorAll('.wz-ansicht button').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-ansicht') === S.ansicht ? 'true' : 'false');
    });
  }
  function setzeTab(t, still) {
    S.tab = t;
    wz.querySelectorAll('.wz-reiter__b').forEach(function (b) {
      var an = b.getAttribute('data-tab') === t;
      b.setAttribute('aria-selected', an ? 'true' : 'false');
      b.tabIndex = an ? 0 : -1;
      if (an && el.bereich) el.bereich.setAttribute('aria-labelledby', b.id);
    });
    pfeilWahl = null;
    if (!still) anwenden();
  }
  wz.querySelectorAll('.wz-reiter__b').forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.getAttribute('data-tab');
      if (t === S.tab) return;
      setzeTab(t, true);
      if (t === 'sets') { S.set = null; }
      anwenden();
    });
    // Reiterleiste nach APG: Pfeile, Pos1 und Ende wechseln und aktivieren.
    b.addEventListener('keydown', function (e) {
      var alle = Array.prototype.slice.call(wz.querySelectorAll('.wz-reiter__b'));
      var i = alle.indexOf(b), n = -1;
      if (e.key === 'ArrowRight') n = (i + 1) % alle.length;
      else if (e.key === 'ArrowLeft') n = (i - 1 + alle.length) % alle.length;
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = alle.length - 1;
      if (n < 0) return;
      e.preventDefault();
      alle[n].focus();
      alle[n].click();
    });
  });
  el.aktiv.addEventListener('click', function (e) {
    var c = e.target.closest('[data-weg]');
    if (!c) return;
    // Der Chip verschwindet beim Neuzeichnen; hatte er den Fokus, geht der
    // an den Chip, der jetzt an seiner Stelle steht, sonst an den Filterknopf.
    var fokus = c.contains(document.activeElement);
    var pos = Array.prototype.indexOf.call(el.aktiv.querySelectorAll('[data-weg]'), c);
    var k = c.getAttribute('data-weg');
    if (k === 'q') {
      S.q = SU ? SU.ohneBegriff(S.q, c.getAttribute('data-t') || '') : S.q;
      el.q.value = S.q;
      el.suche.classList.toggle('hat-text', !!S.q);
    } else if (k === 'kat') { S.gruppe = null; S.blatt = null; }
    else if (k === 'set') S.set = null;
    else if (k === 'art') S.art = 'all';
    else if (k === 'gr') S.gr = null;
    else if (k === 'pk') S.pk = null;
    else if (k === 'sel') S.sel = null;
    else if (k === 'ziel') S.ziel = null;
    else if (k === 'wk') S.wk = null;
    anwenden();
    if (fokus) {
      var rest = el.aktiv.querySelectorAll('[data-weg]');
      var ziel = rest[Math.min(pos, rest.length - 1)] || (el.fk.offsetParent ? el.fk : el.q);
      try { ziel.focus({ preventScroll: true }); } catch (e2) {}
    }
  });
  function allesZurueck() {
    S.gruppe = null; S.blatt = null; S.set = null; S.art = 'all'; S.gr = null; S.pk = null; S.sel = null; S.ziel = null; S.wk = null;
    S.q = ''; el.q.value = ''; el.suche.classList.remove('hat-text');
    anwenden();
  }
  // Die Gruppen-Kacheln des Ueberblicks (statisch im Blatt) sind
  // button[data-gruppe]; die waehlt der Klick-Handler am Blatt oben.

  // „/“ gehoert hier der eigenen Suche. Die Seitensuche (search-overlay.js)
  // lauscht am document und laesst die Taste, wenn sie schon vergeben ist
  // (defaultPrevented); deshalb in der Einfangphase am window, vor ihr.
  // Das Feld „Über diese Seite“ (#wz-info, Popover der Fusszeile) liegt
  // ueber allem; solange es offen ist, gehoeren ihm die Tasten. Es steht
  // hinter <main>, also erst beim Druck suchen, nicht beim Start.
  function infoOffen() {
    var f = document.getElementById('wz-info');
    try { return !!(f && f.matches(':popover-open')); } catch (x) { return false; }
  }
  // Offen ist es ein Dialog: es bekommt Rolle und Namen, der Fokus geht
  // hinein. Geht der Fokus woanders hin (Umschalt+Tab zurueck in die
  // Werkbank, Strg+K in die Seitensuche), klappt es zu, statt verdeckt
  // offen zu bleiben. „toggle“ steigt nicht auf: Einfangphase am document.
  document.addEventListener('toggle', function (e) {
    var f = e.target;
    if (!f || f.id !== 'wz-info') return;
    if (e.newState === 'open') {
      f.setAttribute('role', 'dialog');
      var zu = f.querySelector('.wz-info__zu');
      f.setAttribute('aria-label', f.getAttribute('data-name') || '');
      if (zu) { try { zu.focus({ preventScroll: true }); } catch (x) { /* alter Browser: ohne Fokus */ } }
    } else {
      f.removeAttribute('role');
      f.removeAttribute('aria-label');
    }
  }, true);
  document.addEventListener('focusin', function (e) {
    if (!infoOffen()) return;
    var f = document.getElementById('wz-info'), t = e.target;
    if (f.contains(t) || (t && t.getAttribute && t.getAttribute('popovertarget') === 'wz-info')) return;
    try { f.hidePopover(); } catch (x) { /* ohne Popover-API gibt es kein offenes Feld */ }
  });
  window.addEventListener('keydown', function (e) {
    var t = e.target;
    var tipp = t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    if (e.key !== '/' || tipp || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    // Offener 3D-Dialog oder offenes Info-Feld: „/“ tut nichts. Die Taste
    // trotzdem vergeben, sonst oeffnete die Seitensuche unsichtbar dahinter
    // und naehme ihm das naechste Esc.
    if ((I3D_DLG && I3D_DLG.open) || infoOffen()) { e.preventDefault(); return; }
    var ueber = document.getElementById('scs');
    if (ueber && !ueber.hidden) return;
    e.preventDefault(); el.q.focus(); el.q.select();
  }, true);
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    // Der offene 3D-Dialog und das offene Info-Feld behalten ihre Tasten
    // (Esc schliesst nur sie, die Pfeile rollen dort).
    if ((I3D_DLG && I3D_DLG.open) || infoOffen()) return;
    if (e.key === 'Escape') {
      var hilfe = wz.querySelector('.wz-hilfe[open]');
      if (hilfe) { hilfe.removeAttribute('open'); return; }
      if (el.sch.classList.contains('is-open')) { schublade(false); return; }
      if (telefonZu(false)) return;
      if (t === el.q && el.q.value) { el.q.value = ''; S.q = ''; el.suche.classList.remove('hat-text'); anwenden(); }
      return;
    }
    // Pfeile blaettern durch die Treffer, wenn der Fokus in der Suche, in der
    // Trefferliste oder nirgends steht. Auf jedem anderen Element (Kopfleiste,
    // Leiste, Blatt) behalten sie ihre eigene Aufgabe, ebenso ohne Treffer
    // und im offenen Blatt am Telefon (dort rollen sie).
    var ort = !t || t === document.body || t === document.documentElement || t === el.q || el.gitter.contains(t);
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && ort && !e.altKey && !e.ctrlKey && !e.metaKey) {
      if (el.sch.classList.contains('is-open') || el.blatt.classList.contains('is-offen')) return;
      if (!TREFFER.length) return;
      e.preventDefault();
      schritt(e.key === 'ArrowDown' ? 1 : -1);
    }
  });
  // Hilfe: Klick daneben schliesst sie.
  document.addEventListener('click', function (e) {
    var hilfe = wz.querySelector('.wz-hilfe[open]');
    if (hilfe && !hilfe.contains(e.target)) hilfe.removeAttribute('open');
  });

  /* ---------- Adresse ---------- */
  var urlTimer = 0;
  // Adresse des aktuellen Zustands (Filter, Suche, Auswahl).
  function adresse(alteAuswahl) {
    var p = new URLSearchParams();
    if (S.tab === 'sets') p.set('tab', 'sets');
    if (S.tab === 'items') {
      if (S.blatt) { p.set('gruppe', S.blatt.gr.s); p.set('kat', S.blatt.s); }
      else if (S.gruppe) p.set('gruppe', S.gruppe.s);
    }
    if (S.q) p.set('q', S.q);
    if (S.art !== 'all') p.set('art', S.art);
    if (S.gr != null) p.set('gr', String(S.gr));
    if (S.pk) p.set('pk', S.pk);
    if (S.sel) p.set('sel', S.sel);
    if (S.ziel) p.set('ziel', TRK_KURZ[S.ziel]);
    if (S.wk) p.set('wirkung', S.wk);
    if (S.set) p.set('set', S.set);
    if (S.sort !== 'relevanz') p.set('sort', S.sort);
    // alteAuswahl: die Auswahl, die in der Adresse steht, statt der neuen
    // (fuer den Listeneintrag unter einem Blatt, siehe telefonAuf).
    var a = alteAuswahl ? new URLSearchParams(location.search) : null;
    var item = a ? a.get('item') : S.item, satz = a ? a.get('satz') : S.satz;
    if (item) p.set('item', item);
    if (satz) p.set('satz', satz);
    var qs = p.toString();
    return location.pathname + (qs ? '?' + qs : '') + location.hash;
  }
  function schreibeUrl() {
    clearTimeout(urlTimer);
    urlTimer = setTimeout(function () {
      urlTimer = 0;
      // Waehrend des eigenen Zurueck steht noch der Blatteintrag an; der
      // popstate stoesst das Schreiben fuer den Listeneintrag neu an.
      if (eigenesZurueck) return;
      // Ebenso, wenn dieses Zurueck spaeter als der Ersatz-Timer ankommt
      // (zurueckVerfallen) und noch der Blatteintrag ansteht: der bleibt, wie
      // er war, damit Vorwaerts ihn so wiederherstellt; was bis dahin
      // geaendert wird, schreibt der popstate in den Listeneintrag.
      if (zurueckVerfallen && Date.now() - zurueckVerfallen < 10000 && history.state && history.state.wzBlatt) return;
      var neu = adresse();
      if (neu !== location.pathname + location.search + location.hash) {
        try { history.replaceState(history.state, '', neu); } catch (e) {}
      }
    }, 60);
  }
  // Rollstand fuer das Zurueck: wer aus dem Blatt weitergeht (Crafting,
  // Mining, Wikelo …) und zurueckkommt, findet die Liste, wie er sie
  // verlassen hat (Krisz 03.12.2026: „komme ich zwar auf die items seite
  // aber nicht zum item“). Auswahl und Filter traegt die Adresse; wie weit
  // die Liste gerollt war, merkt sich die Seite hier, zur Adresse dazu. Nur
  // Zurueck, Vorwaerts und Neuladen lesen es wieder: ein frischer Aufruf
  // derselben Adresse beginnt oben.
  var ROLL_SCHLUESSEL = 'wz-items-roll';
  window.addEventListener('pagehide', function () {
    // Gesperrt (Blatt offen am Telefon) steht die Seite fest, und ihr
    // Rollstand steckt in body.style.top (scroll-lock.js).
    var gesperrt = document.documentElement.classList.contains('is-locked');
    var y = gesperrt ? -parseFloat(document.body.style.top || '0') || 0 : window.scrollY;
    try {
      sessionStorage.setItem(ROLL_SCHLUESSEL, JSON.stringify({ u: location.pathname + location.search, g: Math.round(el.gitter.scrollTop), y: Math.round(y) }));
    } catch (e) {}
  });
  function rollAusVerlauf() {
    var art = '';
    try { art = performance.getEntriesByType('navigation')[0].type; } catch (e) {}
    if (art !== 'back_forward' && art !== 'reload') return null;
    try {
      var r = JSON.parse(sessionStorage.getItem(ROLL_SCHLUESSEL) || 'null');
      if (r && r.u === location.pathname + location.search && (r.g > 0 || r.y > 0)) return r;
    } catch (e) {}
    return null;
  }
  // Zeichnet so weit nach, dass der alte Rollstand wieder erreichbar ist,
  // und rollt dorthin: die Liste (Schreibtisch, eigenes Rollfeld) oder das
  // Fenster (Telefon). Vor dem Blatt, denn dessen Sperre merkt sich den
  // Rollstand des Fensters beim Oeffnen.
  function rollZurueck(r) {
    var g = el.gitter, n = 0;
    var fehlt = function () {
      return (r.g > 0 && g.scrollHeight - g.clientHeight < r.g) ||
        (r.y > 0 && document.documentElement.scrollHeight - window.innerHeight < r.y);
    };
    while (fehlt() && GEZEIGT < TREFFER.length && n++ < 200) mehr();
    if (r.g > 0) g.scrollTop = r.g;
    // Sofort, nicht weich: detail.css setzt html{scroll-behavior:smooth},
    // und das Blatt sperrt gleich danach mit dem Rollstand dieses Moments.
    if (r.y > 0) {
      try { window.scrollTo({ top: r.y, behavior: 'instant' }); } catch (e) { window.scrollTo(0, r.y); }
    }
  }
  function leseUrl() {
    var p = new URLSearchParams(location.search);
    if (p.get('tab') === 'sets') setzeTab('sets', true);
    var g = p.get('gruppe') && G_SLUG[p.get('gruppe')];
    if (g) {
      S.gruppe = g;
      var k = p.get('kat');
      if (k) g.b.forEach(function (b) { if (b.s === k) S.blatt = b; });
    } else if (p.get('kat') && B_SLUG[p.get('kat')]) {
      S.blatt = B_SLUG[p.get('kat')]; S.gruppe = S.blatt.gr;
    }
    if (p.get('q')) { S.q = p.get('q'); el.q.value = S.q; el.suche.classList.add('hat-text'); }
    if (/^(buy|loot|stock|exclusive|catalog)$/.test(p.get('art') || '')) S.art = p.get('art');
    if (p.get('gr') != null && /^\d+$/.test(p.get('gr'))) S.gr = Number(p.get('gr'));
    if (p.get('pk')) S.pk = p.get('pk');
    if (p.get('sel')) S.sel = p.get('sel');
    var zielUrl = (p.get('ziel') || '').toLowerCase();
    if (Object.prototype.hasOwnProperty.call(TRK_AUS_URL, zielUrl)) S.ziel = TRK_AUS_URL[zielUrl];
    if (p.get('wirkung') && WIRK_K[p.get('wirkung')]) S.wk = p.get('wirkung');
    if (p.get('set')) S.set = p.get('set');
    if (/^(relevanz|name|name-z|wert|preis|preis-z)$/.test(p.get('sort') || '')) S.sort = p.get('sort');
    sortWahl();
    try { var a = localStorage.getItem('wz-items-ansicht'); if (a === 'liste' || a === 'kacheln') S.ansicht = a; } catch (e) {}
    ansichtKnoepfe();
    return { item: p.get('item'), satz: p.get('satz') };
  }

  /* ---------- Masse ---------- */
  var messTimer = 0;
  function messen() {
    cancelAnimationFrame(messTimer);
    messTimer = requestAnimationFrame(function () {
      var liste = el.gitter.parentNode;
      var y = liste.getBoundingClientRect().top + window.scrollY;
      wz.style.setProperty('--wz-y', Math.round(y) + 'px');
      var z = el.zahl.getBoundingClientRect().height + parseFloat(getComputedStyle(el.zahl).marginBottom || 0);
      wz.style.setProperty('--wz-zahl', Math.round(z) + 'px');
    });
  }
  window.addEventListener('resize', function () { messen(); clearTimeout(beobTimer); beobTimer = setTimeout(beobachter, 200); }, { passive: true });
  var beobTimer = 0;
  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(messen);
    [wz.querySelector('.wz-kopf'), wz.querySelector('.wz-bar'), el.chips].forEach(function (x) { if (x) ro.observe(x); });
  }

  /* ---------- Start ---------- */
  // Am schmalen Telefon passt der lange Platzhalter nicht ins Feld; dort
  // steht die kurze Fassung (die Lupe sagt schon, dass es sucht).
  function platzhalter() {
    var p = SCHMAL.matches && W.sucheKurz ? W.sucheKurz : W.suche;
    if (p && el.q.placeholder !== p) el.q.placeholder = p;
  }
  platzhalter();
  if (SCHMAL.addEventListener) SCHMAL.addEventListener('change', platzhalter);
  var wunsch = leseUrl();
  messen();
  requestAnimationFrame(function () { document.documentElement.classList.add('wz-bereit'); });
  setTimeout(function () { wz.classList.remove('wz-auftakt'); }, Math.round(1500 * ZT));

  var SUCHE_FRIST = 4000;
  function frist(pr, ms) {
    return new Promise(function (r) { pr.then(r, r); setTimeout(r, ms); });
  }
  function ladeKatalog() {
    ladeFehler = false;
    el.gitter.setAttribute('aria-busy', 'true');
    ladeBilder();
    // Der Suchkern laedt neben dem Katalog, der aber hoechstens SUCHE_FRIST
    // auf ihn wartet; fehlt er, sucht die Werkbank nach Teilstuecken wie
    // zuvor, kommt er spaeter, greift er dann (ladeSuche).
    Promise.all([fetch(C.dbUrl || '/assets/universal-items.json').then(function (r) {
      if (!r.ok) throw new Error('items db http ' + r.status);
      return r.json();
    }), SU ? null : frist(ladeSuche(), SUCHE_FRIST)]).then(function (a) {
      var db = a[0];
      vorbereiten(db || {});
      bereit = true;
      var it = null, st = null;
      it = itemAusWunsch(wunsch.item);
      if (it) S.item = it.id;
      if (wunsch.satz && SETS[wunsch.satz]) { st = SETS[wunsch.satz]; S.satz = st.id; }
      anwenden({ bisAuswahl: true });
      // Zurueck aus einer anderen Seite: Liste wie verlassen (rollZurueck).
      var roll = rollAusVerlauf();
      if (roll) rollZurueck(roll);
      if (it) oeffneItem(it, { still: !TELEFON.matches });
      else if (st) oeffneSatz(st, { still: !TELEFON.matches });
      var k = markiere();
      if (k && !TELEFON.matches && !roll) k.scrollIntoView({ block: 'nearest' });
    }).catch(function (err) {
      console.warn('Items-Werkbank: Katalog nicht geladen.', err);
      ladeFehler = true;
      zeigeLadefehler();
    });
  }
  ladeKatalog();
})();
