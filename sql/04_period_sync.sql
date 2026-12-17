-- Ernährungs-App: Periodentage aus Apple Health per Kurzbefehl
-- Einmal komplett im Supabase SQL Editor ausführen (setzt 02_tracker.sql und 03_health_sync.sql voraus).
-- Der Kurzbefehl schickt die Periodentage der letzten 14 Tage als Text, z. B. "2026-12-01,2026-12-02".
-- Health ist dabei die Quelle: In diesem Zeitraum wird der Stand aus Health übernommen.

create or replace function public.sync_period(key text, days text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  today date := (now() at time zone 'Europe/Berlin')::date;
  list date[];
  part text;
  d date;
begin
  if key is null or length(key) < 20 then
    raise exception 'Ungültiger Schlüssel';
  end if;
  select user_id into uid from public.profiles where sync_key = key;
  if uid is null then
    raise exception 'Ungültiger Schlüssel';
  end if;

  list := '{}';
  foreach part in array regexp_split_to_array(coalesce(days, ''), '[,;\s]+') loop
    begin
      d := part::date;
      if d between today - 14 and today and not (d = any(list)) then
        list := list || d;
      end if;
    exception when others then
      -- kein gültiges Datum, überspringen
    end;
  end loop;

  delete from public.period_days
   where user_id = uid and day between today - 14 and today and not (day = any(list));

  insert into public.period_days (user_id, day)
  select uid, x from unnest(list) as x
  on conflict (user_id, day) do nothing;

  return coalesce(array_length(list, 1), 0) || ' Periodentage übertragen';
end;
$$;

revoke all on function public.sync_period(text, text) from public;
grant execute on function public.sync_period(text, text) to anon, authenticated;
