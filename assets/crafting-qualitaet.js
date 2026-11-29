/* crafting-qualitaet.js — was die Qualitaet der Zutaten aus einem Rezept
   macht, an EINER Stelle gerechnet.

   Drei Stellen zeigen dieselben Zahlen und rechnen mit genau dieser Datei:
   die Crafting-Werkbank (crafting-app.js, im Browser), das Bauplan-Blatt
   (BlueprintDetail.astro, beim Bauen ueber src/lib/craftingQualitaet.ts)
   und das Tor verify:crafting-richtung (gegen die gebaute Kopie in dist/).

   Warum es die Datei gibt (28.11.2026): bei weniger Qualitaet stiegen in der
   Werkbank Rueckstossglaettung und Rueckstosskontrolle. Der Modifikator eines
   Rezepts ist ein Faktor auf den Wert des Items (1,4 bei Qualitaet 0, 0,6 bei
   1000), das Spiel zeigt ihn aber je Wert verschieden an: Glaettung und
   Kontrolle mit umgedrehtem Vorzeichen (Faktor 0,6 = +40 %), Rueckstossstaerke
   als Veraenderung (Faktor 0,6 = −40 %, weniger Rueckstoss). Die Werkbank
   rechnete jeden Faktor stumpf auf 100 und zeigte so Glaettung +40 % bei
   Qualitaet 0. Die Anzeigeart je Wert steht seit dem im Rezept (display,
   aus dem Datenlauf), und hier steht, welche Richtung besser ist.

   Klassisches Skript ohne Module: im Browser haengt es sich als
   self.VBCraftQualitaet an, in Node laeuft es in einem vm-Kontext mit
   eigenem `self`. ES5 wie crafting-app.js. */
(function (wurzel) {
  'use strict';

  // Welche Richtung eines Werts besser ist, so wie das Spiel ihn anzeigt
  // (nach der Umrechnung: bei der Rueckstossglaettung also mehr Glaettung).
  //   'hoch'    mehr ist besser
  //   'niedrig' weniger ist besser (Rueckstossstaerke, Quantum-Verbrauch)
  //   'offen'   ohne Urteil: die Richtung ist nicht eindeutig
  // Jeder Wert, der in einem Rezept vorkommt, muss hier stehen; das Tor
  // verify:crafting-richtung reisst sonst. So bekommt ein neuer Wert aus
  // einem neuen Patch nie still ein Urteil, das niemand gefaellt hat.
  var BESSER = {
    'Beam Force': 'hoch',
    'Coolant Rating': 'hoch',
    'Damage Mitigation': 'hoch',
    'Efficiency': 'hoch',
    'Fire Rate': 'hoch',
    'Full Strength Dist.': 'hoch',
    'Impact Force': 'hoch',
    'Integrity': 'hoch',
    'Laser Power': 'hoch',
    'Max Temp': 'hoch',
    'Max. Assist Distance': 'hoch',
    'Max. Distance': 'hoch',
    'Max. Shield Strength': 'hoch',
    'Max. Volume': 'hoch',
    // Waermeschutz nach unten: der Faktor weitet den Bereich (−32 °C wird
    // −38 °C). Geurteilt wird ueber die Veraenderung, nicht ueber die Zahl.
    'Min Temp': 'hoch',
    // Ab welcher Naehe die Zielhilfe greift: ob naeher besser ist, haengt
    // am Einsatz. Das Spiel hebt den Wert mit der Qualitaet wie das Maximum,
    // ein Urteil faellt die Seite trotzdem nicht.
    'Min. Assist Distance': 'offen',
    'Power Pips': 'hoch',
    'Quantum Fuel Burn': 'niedrig',
    'Quantum Speed': 'hoch',
    'Radiation Dissipation': 'hoch',
    'Radius': 'hoch',
    'Recoil Handling': 'hoch',
    'Recoil Kick': 'niedrig',
    'Recoil Smoothness': 'hoch',
    'Speed': 'hoch'
  };
  // Anzeigearten, die die Rezepte je Wirkung tragen (Feld display).
  var ANZEIGEN = { value: true, percent_change: true, negated_percent_change: true };

  function klemme(v, a, b) { return v < a ? a : v > b ? b : v; }

  // Modifikator bei Qualitaet q: linear zwischen den beiden Ankern des
  // Rezepts, ausserhalb festgehalten.
  function modBei(qe, q) {
    var span = (qe.quality_max - qe.quality_min) || 1;
    var t = klemme((q - qe.quality_min) / span, 0, 1);
    return qe.modifier_at_min + (qe.modifier_at_max - qe.modifier_at_min) * t;
  }

  // Beitrag einer Wirkung zur ANGEZEIGTEN Veraenderung: multiplikativ als
  // Anteil (0,2 = +20 %), additiv als Zuschlag (+2 Pips). Negiert zeigt das
  // Spiel (1 − Faktor), sonst (Faktor − 1).
  function beitrag(qe, q) {
    var m = modBei(qe, q);
    if (!qe.multiplicative) return m;
    return qe.display === 'negated_percent_change' ? 1 - m : m - 1;
  }

  // Wohin die Anzeige einer Wirkung geht, wenn die Qualitaet steigt: 1, −1, 0.
  function richtung(qe) {
    var d = beitrag(qe, qe.quality_max) - beitrag(qe, qe.quality_min);
    return d > 0 ? 1 : d < 0 ? -1 : 0;
  }

  // 'besser' | 'schlechter' | 'gleich' fuer eine angezeigte Veraenderung,
  // null bei Werten ohne Urteil.
  function urteil(stat, delta) {
    var b = BESSER[stat];
    if (b !== 'hoch' && b !== 'niedrig') return null;
    if (Math.abs(delta) < 5e-4) return 'gleich';
    return (delta > 0) === (b === 'hoch') ? 'besser' : 'schlechter';
  }

  // Wird der Wert mit MEHR Qualitaet schlechter? So steht es bei drei Beinteilen
  // der Aztalan-Ruestung im Spiel (Schadensminderung Faktor 9 bei Qualitaet 0,
  // 1,1 bei 1000). Die Seite zeigt es, wie es ist, und sagt es dazu.
  function gegenRegel(qe) {
    var b = BESSER[qe.stat];
    if (b !== 'hoch' && b !== 'niedrig') return false;
    var r = richtung(qe);
    return r !== 0 && (r > 0) !== (b === 'hoch');
  }

  // Grundwert eines Werts aus den Item-Werten des Rezepts, wo es einen gibt.
  // Sonst steht 100 fuer das Standard-Item (Index). Negiert angezeigte Werte
  // haben nie einen: ihre Zahl ist keine Groesse des Items.
  function zahl(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
  function grundwert(stat, st, anzeige) {
    if (!st || anzeige === 'negated_percent_change') return null;
    if (stat === 'Min Temp') return st.temperature_resistance ? zahl(st.temperature_resistance.min) : null;
    if (stat === 'Max Temp') return st.temperature_resistance ? zahl(st.temperature_resistance.max) : null;
    if (stat === 'Fire Rate') return st.fire_modes && st.fire_modes[0] ? zahl(st.fire_modes[0].fire_rate) : null;
    return null;
  }

  // Simulation eines Rezepts. qualitaet(gi) liefert den Regler der Zutat gi
  // (0–1000). Eine Zeile je Wert, in der Reihenfolge des ersten Auftretens:
  //   stat, mult, anzeige, besser ('hoch'|'niedrig'|'offen'|null)
  //   anteil   angezeigte Veraenderung (mult: 0,2 = +20 %; additiv: Zuschlag)
  //   lo, hi   Spanne von anteil ueber alle Regler dieses Werts
  //   basis    Grundwert oder null (dann index = true, vorher = 100)
  //   vorher, wert, prozent (mult) — wert = vorher × (1 + anteil)
  //   urteil   'besser' | 'schlechter' | 'gleich' | null
  //   gegen    an mindestens einer Zutat wird der Wert mit mehr Qualitaet
  //            schlechter
  function simuliere(rezept, qualitaet) {
    var zeilen = [], nach = {};
    (rezept.ingredients || []).forEach(function (ing, gi) {
      var q = qualitaet(gi), gruppen = {}, folge = [];
      (ing.quality_effects || []).forEach(function (qe) {
        var z = nach[qe.stat];
        if (!z) {
          z = nach[qe.stat] = {
            stat: qe.stat, mult: !!qe.multiplicative, anzeige: qe.display,
            besser: BESSER[qe.stat] || null, anteil: 0, lo: 0, hi: 0, gegen: false
          };
          zeilen.push(z);
        }
        if (!gruppen[qe.stat]) { gruppen[qe.stat] = []; folge.push(qe.stat); }
        gruppen[qe.stat].push(qe);
        // Gleichartige Anteile addieren, nicht verketten: zwei +5 % sind +10 %.
        z.anteil += beitrag(qe, q);
      });
      // Wirkungen einer Zutat auf denselben Wert teilen sich ihren Regler.
      // Spanne und Richtung kommen deshalb aus ihrer Summe: die Grenzen der
      // einzelnen Wirkungen waeren nie zugleich erreichbar. Die Summe ist
      // stueckweise linear, ihre Extreme liegen an den Ankern oder den Enden.
      folge.forEach(function (stat) {
        var g = gruppen[stat], z = nach[stat];
        function summe(x) { var s = 0; g.forEach(function (qe) { s += beitrag(qe, x); }); return s; }
        var punkte = [0, 1000], lo = Infinity, hi = -Infinity;
        g.forEach(function (qe) { punkte.push(qe.quality_min, qe.quality_max); });
        punkte.forEach(function (x) { var s = summe(x); if (s < lo) lo = s; if (s > hi) hi = s; });
        z.lo += lo;
        z.hi += hi;
        var b = BESSER[stat], d = summe(1000) - summe(0);
        if ((b === 'hoch' || b === 'niedrig') && Math.abs(d) > 1e-12 && (d > 0) !== (b === 'hoch')) z.gegen = true;
      });
    });
    zeilen.forEach(function (z) {
      if (z.mult) {
        z.basis = grundwert(z.stat, rezept.item_stats, z.anzeige);
        z.index = z.basis == null;
        z.vorher = z.index ? 100 : z.basis;
        z.wert = z.vorher * (1 + z.anteil);
        z.prozent = Math.round(z.anteil * 1000) / 10;
      } else {
        z.basis = null;
        z.index = false;
        z.wert = z.anteil;
      }
      z.urteil = urteil(z.stat, z.anteil);
    });
    return zeilen;
  }

  var api = {
    BESSER: BESSER,
    ANZEIGEN: ANZEIGEN,
    modBei: modBei,
    beitrag: beitrag,
    richtung: richtung,
    urteil: urteil,
    gegenRegel: gegenRegel,
    grundwert: grundwert,
    simuliere: simuliere
  };
  wurzel.VBCraftQualitaet = api;
})(typeof self !== 'undefined' ? self : this);
