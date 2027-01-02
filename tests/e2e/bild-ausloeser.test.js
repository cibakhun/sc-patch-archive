// Bild-Ausloeser je 3D-Modus (scripts/lib/bild-ausloeser.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bildAusloeserDerSeite as seite, urteilBildAusloeser as urteil } from '../../scripts/lib/bild-ausloeser.mjs';

const BILD = '<img src="/a.webp" class="is-active" alt="">';
const schiff = ({ start = 'img', bilder = BILD, video = '', knoepfe = '', modell = true } = {}) =>
  `<div id="holostage" data-default="${start}"><figure class="holo__ship" id="shipfig">${bilder}</figure>${video}</div>${knoepfe}`
  + (modell ? '<script type="application/json" id="holodata">{}</script>' : '');
const VIDEO = '<div class="holo__video" id="holovideo"></div>';
const BEIDE = '<button type="button" id="btnvid"></button><button type="button" id="btnimg"></button>';
const pfad = 'de/schiffe/x.html';

test('mit 3D: 900 wie bisher, nichts wird angerechnet', () => {
  const summe = (leuchtkasten, umschalter, entfallen = 0) => ({ leuchtkasten, umschalter, entfallen, maengel: [] });
  assert.deepEqual(urteil(summe(510, 456), true), []);
  assert.deepEqual(urteil(summe(510, 390), true), []);
  assert.match(urteil(summe(510, 389), true)[0], /nur 899 Bild-Ausloeser.*Klinke 900/);
  assert.equal(urteil(summe(510, 224, 232), true).length, 1, 'Stand ohne 3D ist im Bau mit 3D rot');
  assert.equal(seite(pfad, schiff(), true).entfallen, 0);
});

test('ohne 3D: nur belegte Wegfaelle zaehlen, Leuchtkasten-Bilder bleiben alle', () => {
  const s = (o) => ({ leuchtkasten: 510, umschalter: 224, entfallen: 232, maengel: [], ...o });
  assert.deepEqual(urteil(s(), false), []);
  assert.match(urteil(s({ entfallen: 0 }), false)[0], /nur 734 Bild-Ausloeser.*Klinke 900/);
  assert.match(urteil(s({ leuchtkasten: 509 }), false)[0], /nur 509 Leuchtkasten-Bilder/);
  assert.match(urteil(s({ maengel: ['schiffe/x.html: y'] }), false)[0], /1 Schiffsseite/);
});

test('ohne 3D: Wegfall gilt nur bei Schiff mit Modell, dessen Bild sofort steht', () => {
  assert.deepEqual(seite(pfad, schiff(), false), { leuchtkasten: 0, umschalter: 0, entfallen: 1, mangel: null });
  assert.equal(seite(pfad, schiff({ modell: false }), false).entfallen, 0, 'hatte nie einen Umschalter');
  assert.equal(seite(pfad, schiff({ bilder: '<span>kein Bild</span>', start: 'holo' }), false).entfallen, 0);
  assert.equal(seite('topics/x.html', schiff(), false).entfallen, 0, 'nur Schiffsseiten');
  assert.match(seite(pfad, schiff({ start: 'holo' }), false).mangel, /startet nicht mit einem Bild/);
  assert.match(seite(pfad, schiff({ bilder: '<img data-src="/a.webp" alt="">' }), false).mangel, /startet nicht mit einem Bild/);
  assert.match(seite(pfad, '<h1>x</h1>', false).mangel, /#shipfig fehlt/);
});

test('ohne 3D: Video und Bilder brauchen den Umschalter weiter', () => {
  const ok = seite(pfad, schiff({ start: 'video', video: VIDEO, knoepfe: BEIDE }), false);
  assert.deepEqual([ok.umschalter, ok.entfallen, ok.mangel], [1, 0, null]);
  assert.match(seite(pfad, schiff({ start: 'video', video: VIDEO }), false).mangel, /Umschalter fehlt/);
});

test('Leuchtkasten: Bilder zaehlen, Videos nicht', () => {
  assert.equal(seite('topics/x.html', '<a data-lb="/a.jpg"></a><a data-lb="yt:abc"></a>', false).leuchtkasten, 1);
});
