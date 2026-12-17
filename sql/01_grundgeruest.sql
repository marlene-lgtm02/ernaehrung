-- Ernährungs-App, Stufe 1 und 2: Grundgerüst
-- Einmal komplett im Supabase SQL Editor ausführen.
-- Jede Tabelle ist per Row Level Security so geschützt,
-- dass nur der eingeloggte Besitzer seine eigenen Zeilen sieht und ändert.

-- Profil mit Grundwerten und Zielen
create table if not exists public.profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  sex text check (sex in ('w','m')),
  birth_date date,
  height_cm numeric,
  start_weight_kg numeric,
  goal_weight_kg numeric,
  loss_per_week_kg numeric default 0.5,
  phase text default 'abnehmen' check (phase in ('abnehmen','halten')),
  activity_factor numeric default 1.2,
  protein_g_per_kg numeric default 1.8,
  carb_share numeric default 0.6,          -- Anteil der Rest-kcal für KH (Rest = Fett)
  fiber_goal_g numeric default 30,
  step_goal integer default 8000,
  diet_type text default 'klassisch',
  updated_at timestamptz default now()
);

-- Lebensmittel: eigene oder aus Open Food Facts übernommen (Werte pro 100 g)
create table if not exists public.foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  brand text,
  barcode text,
  source text default 'eigen' check (source in ('eigen','openfoodfacts','yazio')),
  kcal numeric not null default 0,
  protein_g numeric default 0,
  carbs_g numeric default 0,
  fat_g numeric default 0,
  fiber_g numeric default 0,
  nickel text check (nickel in ('gruen','gelb','rot')),
  created_at timestamptz default now()
);
create index if not exists foods_user_barcode on public.foods(user_id, barcode);

-- Rezepte: nur nach Gramm, mit Gesamtgewicht nach dem Kochen
create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  cooked_weight_g numeric,
  note text,
  created_at timestamptz default now()
);

create table if not exists public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  food_id uuid not null references public.foods(id),
  grams numeric not null
);

-- Tagebuch: Lebensmittel, Rezept oder Schätz-Eintrag
create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null default current_date,
  meal text not null check (meal in ('fruehstueck','mittag','abend','snack')),
  food_id uuid references public.foods(id),
  recipe_id uuid references public.recipes(id),
  grams numeric,
  estimate_name text,                       -- nur bei Schätz-Eintrag
  kcal numeric not null default 0,          -- beim Speichern berechnet, damit spätere Änderungen alte Tage nicht verändern
  protein_g numeric default 0,
  carbs_g numeric default 0,
  fat_g numeric default 0,
  fiber_g numeric default 0,
  is_estimate boolean default false,
  created_at timestamptz default now()
);
create index if not exists entries_user_day on public.entries(user_id, day);

-- Gewicht
create table if not exists public.weights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null default current_date,
  weight_kg numeric not null,
  unique (user_id, day)
);

-- Aktivität pro Tag (kommt per Kurzbefehl)
create table if not exists public.activity_days (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  steps integer default 0,
  active_kcal numeric default 0,
  primary key (user_id, day)
);

-- Row Level Security: nur eigene Zeilen
do $$
declare t text;
begin
  foreach t in array array['profiles','foods','recipes','recipe_ingredients','entries','weights','activity_days']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "nur_eigene" on public.%I', t);
    execute format('create policy "nur_eigene" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Zugriff für eingeloggte Nutzer (RLS begrenzt auf eigene Zeilen)
grant select, insert, update, delete on
  public.profiles, public.foods, public.recipes, public.recipe_ingredients,
  public.entries, public.weights, public.activity_days
to authenticated;
