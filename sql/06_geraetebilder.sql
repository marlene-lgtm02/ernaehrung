-- 06: Foto je Gerät (klein verkleinert als Text gespeichert, kein Storage nötig)
alter table public.exercises add column if not exists photo text;
notify pgrst, 'reload schema';
