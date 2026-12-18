-- 08: Körpersignale für die Zyklusphase (nur in der App, nicht in Health)
alter table public.daily_logs add column if not exists mucus text;            -- trocken, klebrig, cremig, spinnbar
alter table public.daily_logs add column if not exists cycle_signs text[] default '{}';
notify pgrst, 'reload schema';
