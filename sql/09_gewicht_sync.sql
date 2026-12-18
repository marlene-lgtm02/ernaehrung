-- 09: Gewicht aus Apple Health per Kurzbefehl (einmaliger Import und laufender Abgleich)
-- Der Kurzbefehl schickt Text wie "2026-03-01=78,4;2026-03-02=78,1".
-- Gibt es an einem Tag mehrere Messungen, zählt die letzte im Text. Health gewinnt bei gleichem Tag.

create or replace function public.sync_weights(key text, data text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  part text;
  d date;
  w numeric;
  n integer := 0;
  m text[];
begin
  if key is null or length(key) < 20 then
    raise exception 'Ungültiger Schlüssel';
  end if;
  select user_id into uid from public.profiles where sync_key = key;
  if uid is null then
    raise exception 'Ungültiger Schlüssel';
  end if;

  foreach part in array regexp_split_to_array(coalesce(data, ''), '[;\n]+') loop
    begin
      m := regexp_match(part, '(\d{4}-\d{2}-\d{2})[^=]*=\s*([0-9]+(?:[.,][0-9]+)?)');
      if m is null then continue; end if;
      d := m[1]::date;
      w := replace(m[2], ',', '.')::numeric;
      if w between 30 and 300 and d <= (now() at time zone 'Europe/Berlin')::date then
        insert into public.weights (user_id, day, weight_kg) values (uid, d, round(w, 1))
        on conflict (user_id, day) do update set weight_kg = excluded.weight_kg;
        n := n + 1;
      end if;
    exception when others then
      -- ungültige Zeile überspringen
    end;
  end loop;
  return n || ' Gewichtswerte übertragen';
end;
$$;

revoke all on function public.sync_weights(text, text) from public;
grant execute on function public.sync_weights(text, text) to anon, authenticated;
