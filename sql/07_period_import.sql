-- 07: Einmaliger Import älterer Periodentage aus Apple Health (bis 400 Tage zurück)
-- Setzt 04_period_sync.sql voraus. Übernimmt im gewählten Zeitraum den Stand aus Health,
-- löscht aber nichts, was älter ist als der älteste übertragene Tag.

create or replace function public.sync_period_import(key text, days text)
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
      if d between today - 400 and today and not (d = any(list)) then
        list := list || d;
      end if;
    exception when others then
    end;
  end loop;

  if coalesce(array_length(list, 1), 0) = 0 then
    return '0 Periodentage gefunden, nichts geändert';
  end if;

  insert into public.period_days (user_id, day)
  select uid, x from unnest(list) as x
  on conflict (user_id, day) do nothing;

  return array_length(list, 1) || ' Periodentage importiert';
end;
$$;

revoke all on function public.sync_period_import(text, text) from public;
grant execute on function public.sync_period_import(text, text) to anon, authenticated;
