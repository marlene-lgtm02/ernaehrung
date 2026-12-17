-- Ernährungs-App: Health-Sync per Kurzbefehl ohne Scriptable
-- Einmal komplett im Supabase SQL Editor ausführen.
-- Der Kurzbefehl schickt Schritte und aktive Kalorien zusammen mit einem persönlichen
-- Sync-Schlüssel. Der Schlüssel erlaubt nur genau das: Aktivität für heute eintragen.

alter table public.profiles add column if not exists sync_key text unique;

create or replace function public.sync_activity(key text, steps numeric, kcal numeric)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  today date := (now() at time zone 'Europe/Berlin')::date;
begin
  if key is null or length(key) < 20 then
    raise exception 'Ungültiger Schlüssel';
  end if;
  select user_id into uid from public.profiles where sync_key = key;
  if uid is null then
    raise exception 'Ungültiger Schlüssel';
  end if;
  insert into public.activity_days (user_id, day, steps, active_kcal)
  values (uid, today, round(coalesce(steps, 0)), round(coalesce(kcal, 0)))
  on conflict (user_id, day) do update
    set steps = excluded.steps, active_kcal = excluded.active_kcal;
  return round(coalesce(steps, 0)) || ' Schritte, ' || round(coalesce(kcal, 0)) || ' kcal übertragen';
end;
$$;

revoke all on function public.sync_activity(text, numeric, numeric) from public;
grant execute on function public.sync_activity(text, numeric, numeric) to anon, authenticated;
