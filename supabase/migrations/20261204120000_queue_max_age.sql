-- Phase 12: queue age limit (owner decision, 04/12/2026). Posts older than this
-- are not stored or extracted, and the daily purge-stale-queue job deletes the
-- never-published, unauthorized listings older than this (with their posts).
-- 0 turns the rule off. Editable in Configurações.
insert into public.app_settings (key, value, description) values
  ('queue_max_age_days', '20', 'Idade máxima da fila em dias (0 desliga)')
on conflict (key) do nothing;
