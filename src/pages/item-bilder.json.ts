// Vorschaubilder der Item-Karten — /item-bilder.json, EINE Datei für beide
// Sprachen und beide Bauten. Inhalt: src/lib/item3d.ts (ITEM_BILDER_JSON).
// Die Items-Werkbank lädt sie zusammen mit dem Katalog.
import type { APIRoute } from 'astro';
import { ITEM_BILDER_JSON } from '../lib/item3d';

export const GET: APIRoute = () =>
  new Response(ITEM_BILDER_JSON, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
