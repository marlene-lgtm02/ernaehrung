-- Ernährungs-App, Stufe 5: Tracker (Energie, Wasser, Haut, Zyklus, Verdauung)
-- Einmal komplett im Supabase SQL Editor ausführen.

-- Ein Eintrag pro Tag für Energie, Wasser und Verdauung
create table if not exists public.daily_logs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  energy smallint check (energy between 1 and 5),
  water text,                                   -- Bereich, z. B. '2-2.5'
  digestion smallint check (digestion between 1 and 5),   -- 1 sehr fest … 3 ideal … 5 sehr weich
  digestion_feel text[] default '{}',
  note text,
  updated_at timestamptz default now(),
  primary key (user_id, day)
);

-- Juckreiz und Haut, mehrere Einträge pro Tag möglich
create table if not exists public.skin_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null default current_date,
  strength smallint not null check (strength between 1 and 5),
  body_parts text[] default '{}',
  time_slot text,                               -- z. B. '0-3'
  note text,
  created_at timestamptz default now()
);
create index if not exists skin_user_day on public.skin_entries(user_id, day);

-- Periodentage (aus der App oder später aus Apple Health)
create table if not exists public.period_days (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  flow text default 'mittel' check (flow in ('leicht','mittel','stark')),
  primary key (user_id, day)
);

do $$
declare t text;
begin
  foreach t in array array['daily_logs','skin_entries','period_days']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "nur_eigene" on public.%I', t);
    execute format('create policy "nur_eigene" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

grant select, insert, update, delete on public.daily_logs, public.skin_entries, public.period_days to authenticated;
