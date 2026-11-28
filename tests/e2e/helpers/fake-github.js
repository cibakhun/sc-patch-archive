// Feste GitHub-Antworten fuer Tests des Review-Nachweis-Laeufers
// (scripts/review-nachweis.mjs), ohne Netz. Wird mit `node --import` vor
// dem Laeufer geladen und ersetzt fetch().
//
// Szenario: JSON-Datei in FAKE_GITHUB, { "routen": { "GET repos/o/r/pulls/1":
// [antwort1, antwort2, ...] } }. Schluessel ist Methode plus Pfad ohne Query;
// eine Route "GET pfad?page=2" gilt nur fuer diese Seite und geht der Route
// ohne Seite vor (Listen, die bei jedem Erheben gleich aussehen sollen).
// Ebenso "GET pfad?state=open": nur fuer diese Abfrage (ohne per_page/page).
// Die Antworten einer Route kommen der Reihe nach, die letzte wiederholt sich.
// Eine Antwort { "__status": N } antwortet mit diesem HTTP-Fehler.
// Ohne Route: GET liefert [], alles andere {}. Jede Anfrage landet als
// JSON-Zeile in FAKE_GITHUB_LOG (Schluessel und voller Pfad samt Query), damit
// der Test sieht, was gelesen und geschrieben wurde.
import { readFileSync, appendFileSync } from 'node:fs';

const szenario = JSON.parse(readFileSync(process.env.FAKE_GITHUB, 'utf8'));
const zaehler = new Map();

globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const u = new URL(url);
  if (u.hostname !== 'api.github.com') throw new Error(`fake-github: fremder Host ${u.hostname}`);
  const schluessel = `${method} ${u.pathname.slice(1)}`;
  appendFileSync(process.env.FAKE_GITHUB_LOG, JSON.stringify({ schluessel, pfad: u.pathname.slice(1) + u.search, body: body ? JSON.parse(body) : undefined }) + '\n');
  const seite = u.searchParams.get('page');
  const mitSeite = seite && szenario.routen[`${schluessel}?page=${seite}`] ? `${schluessel}?page=${seite}` : null;
  // "GET pfad?a=1&b=2" (ohne per_page und page) gilt nur fuer genau diese Abfrage.
  const q = new URLSearchParams([...u.searchParams].filter(([k]) => k !== 'per_page' && k !== 'page')).toString();
  const mitAbfrage = q && szenario.routen[`${schluessel}?${decodeURIComponent(q)}`] ? `${schluessel}?${decodeURIComponent(q)}` : null;
  const route = mitSeite || mitAbfrage || schluessel;
  const reihe = szenario.routen[route];
  let antwort = method === 'GET' ? [] : {};
  if (reihe) {
    const i = zaehler.get(route) || 0;
    zaehler.set(route, i + 1);
    antwort = reihe[Math.min(i, reihe.length - 1)];
  }
  // { "__status": 500 } als Antwort: GitHub antwortet mit diesem Fehler.
  if (antwort && typeof antwort === 'object' && !Array.isArray(antwort) && antwort.__status) {
    return new Response(JSON.stringify({ message: 'fake-github Fehler' }), { status: antwort.__status, headers: { 'Content-Type': 'application/json' } });
  }
  return new Response(JSON.stringify(antwort), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
