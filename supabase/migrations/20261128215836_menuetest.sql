-- Menütest der Testpiloten (28.11.2026): die Antworten des 3-Minuten-Tests.
-- Eingespielt am 28.11.2026 um 21:58 UTC nach Freigabe durch den Betreiber
-- (Version 20261128215836; ohne begin/commit, die Anbindung legt selbst eine
-- Transaktion an).
--
-- Die Testseite (/menuetest.html, /de/menuetest.html) gibt es nur auf
-- staging hinter dem Testpiloten-Tor (scripts/lib/menuetest.mjs). Am Ende
-- eines Laufs schreibt sie EINE Zeile: Stand von Menü und Aufgaben, Sprache,
-- je Aufgabe richtig/ohne Umweg/erster Klick/Zeit, die freiwillige Antwort
-- auf die Schlussfrage. Kein Name, kein Konto, keine Kennung des Geräts; der
-- Tag statt der Uhrzeit.
--
-- WAS SICH AENDERT
--   public.menuetest_laeufe          ein Lauf je Zeile
--   public.menuetest_laeufe_guard()  Server setzt Kennung und Tag, prüft die
--                                    Form der sechs Aufgaben und nimmt
--                                    höchstens 500 Läufe an
--
-- Schreiben: nur angemeldet (jeder Testpilot ist es, das Tor verlangt es),
-- nur Einfügen und nur die Spalten darunter. Lesen, Ändern, Löschen: von der
-- Seite aus niemand; ausgewertet wird mit einer Abfrage im Dashboard.
--
-- Rueckweg (nach dem Test):
--   drop table public.menuetest_laeufe;   -- nimmt Trigger und Policy mit
--   drop function public.menuetest_laeufe_guard();

begin;

create table if not exists public.menuetest_laeufe (
  id          uuid        primary key default gen_random_uuid(),
  tag         date        not null default current_date,
  stand       text        not null check (stand ~ '^[0-9a-f]{8}$'),
  sprache     text        not null check (sprache in ('de', 'en')),
  aufgaben    jsonb       not null,
  anmerkung   text        check (anmerkung is null or char_length(anmerkung) <= 1000),
  wiederholt  boolean     not null default false,
  probe       boolean     not null default false
);

alter table public.menuetest_laeufe enable row level security;

create policy menuetest_laeufe_insert on public.menuetest_laeufe
  for insert to authenticated
  with check ((select auth.uid()) is not null);

revoke all on public.menuetest_laeufe from public, anon, authenticated;
grant insert (stand, sprache, aufgaben, anmerkung, wiederholt, probe) on public.menuetest_laeufe to authenticated;

create or replace function public.menuetest_laeufe_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  e jsonb;
  nrs int[] := '{}';
begin
  new.id := gen_random_uuid();
  new.tag := current_date;
  new.anmerkung := nullif(btrim(coalesce(new.anmerkung, '')), '');

  if jsonb_typeof(new.aufgaben) is distinct from 'array' or jsonb_array_length(new.aufgaben) <> 6 then
    raise exception 'Sechs Aufgaben erwartet' using errcode = 'check_violation';
  end if;
  for e in select value from jsonb_array_elements(new.aufgaben) loop
    if jsonb_typeof(e) <> 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(e) k)
          is distinct from array['direkt', 'erster', 'gewaehlt', 'ms', 'nr', 'platz', 'richtig']
       or jsonb_typeof(e->'nr') <> 'number' or (e->>'nr') !~ '^[1-6]$'
       or jsonb_typeof(e->'platz') <> 'number' or (e->>'platz') !~ '^[1-6]$'
       or jsonb_typeof(e->'ms') <> 'number' or (e->>'ms') !~ '^[0-9]{1,6}$' or (e->>'ms')::int > 600000
       or jsonb_typeof(e->'richtig') <> 'boolean'
       or jsonb_typeof(e->'direkt') <> 'boolean'
       or not (jsonb_typeof(e->'gewaehlt') = 'null' or (jsonb_typeof(e->'gewaehlt') = 'string' and (e->>'gewaehlt') ~ '^[a-z][a-z-]{0,23}$'))
       or not (jsonb_typeof(e->'erster') = 'null' or (jsonb_typeof(e->'erster') = 'string' and (e->>'erster') ~ '^[a-z][a-z-]{0,23}$'))
    then
      raise exception 'Aufgabe in unerwarteter Form' using errcode = 'check_violation';
    end if;
    nrs := nrs || (e->>'nr')::int;
  end loop;
  if (select count(distinct n) from unnest(nrs) n) <> 6 then
    raise exception 'Jede Aufgabe genau einmal' using errcode = 'check_violation';
  end if;

  -- Obergrenze atomar: gleichzeitige Einfuegungen warten hier aufeinander,
  -- sonst sehen zwei Laeufe beide 499 und es werden 501 (CodeRabbit, #492).
  perform pg_advisory_xact_lock(hashtext('public.menuetest_laeufe'));
  if (select count(*) from public.menuetest_laeufe) >= 500 then
    raise exception 'Test voll' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function public.menuetest_laeufe_guard() from public, anon, authenticated;

create trigger menuetest_laeufe_guard
  before insert on public.menuetest_laeufe
  for each row execute function public.menuetest_laeufe_guard();

commit;
