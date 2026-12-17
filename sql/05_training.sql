-- Ernährungs-App: Training (Übungen, Pläne, Einheiten, Sätze)
-- Einmal komplett im Supabase SQL Editor ausführen.

-- Übungen bzw. Geräte
create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  note text,                                    -- z. B. Sitzeinstellung am Gerät
  created_at timestamptz default now()
);

-- Trainingspläne als Vorlage (z. B. "Tag A")
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz default now()
);
create table if not exists public.plan_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  plan_id uuid not null references public.plans(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  position integer not null default 0
);

-- Trainingseinheiten und Sätze
create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null default current_date,
  plan_id uuid references public.plans(id) on delete set null,
  note text,
  created_at timestamptz default now()
);
create index if not exists workouts_user_day on public.workouts(user_id, day);

create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workout_id uuid not null references public.workouts(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  position integer not null default 0,
  reps integer,
  weight_kg numeric,
  created_at timestamptz default now()
);
create index if not exists sets_user_exercise on public.workout_sets(user_id, exercise_id);

do $$
declare t text;
begin
  foreach t in array array['exercises','plans','plan_exercises','workouts','workout_sets']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "nur_eigene" on public.%I', t);
    execute format('create policy "nur_eigene" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

grant select, insert, update, delete on public.exercises, public.plans, public.plan_exercises, public.workouts, public.workout_sets to authenticated;
