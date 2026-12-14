-- Supabase Cron: the scheduled calls to /api/cron/<job> (Phase 17).
--
-- NOT a migration (the local and test databases have no pg_cron or pg_net):
-- run it once in the SQL Editor of the production Supabase project, after the
-- steps in RUNBOOK.md, "Agendamento (Supabase Cron)":
--   1. Integrations → Cron: enable it (pg_cron); Database → Extensions: enable pg_net.
--   2. Integrations → Vault: a secret named cron_secret with the CRON_SECRET value from Vercel.
-- Running it again updates the jobs (cron.schedule replaces a job with the same name).
--
-- Each call is `POST /api/cron/<job>?if_due=1&background=1`:
--   - background=1: the site answers 202 at once and runs the job after the
--     answer, so pg_net never waits minutes; the result goes to public.job_runs.
--   - if_due=1: the daily jobs run only when their last completed run is more
--     than 20 h old; the collections only read the sources whose interval passed.
-- The secret is read from Vault on every call, so it never appears in cron.job.
-- Times are UTC (Brasília = UTC−3). The GitHub workflow (jobs.yml) stays as the backup.

do $$
declare
  site constant text := 'https://buymyvolvo.com.br';
  j record;
begin
  if to_regnamespace('cron') is null then
    raise exception 'Ative antes o Cron (Integrations → Cron).';
  end if;
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'net' and p.proname = 'http_post'
  ) then
    raise exception 'Ative antes a extensão pg_net (Database → Extensions, busque "pg_net").';
  end if;
  if to_regclass('vault.decrypted_secrets') is null then
    raise exception 'Ative antes o Vault (Integrations → Vault).';
  end if;
  if not exists (select 1 from vault.decrypted_secrets where name = 'cron_secret') then
    raise exception 'Crie antes o segredo cron_secret no Vault (Integrations → Vault).';
  end if;

  for j in
    select * from (values
      -- Shops: every hour, each one read when its interval (3 h) has passed.
      ('collect-business-discovery', '5 * * * *'),
      -- Hashtags: every hour, each one read once a day (240 s per call; the rest waits).
      ('collect-hashtags',           '10 * * * *'),
      -- The whole queue, within 240 s.
      ('process-posts',              '20 * * * *'),
      ('suggest-sources',            '30 * * * *'),
      ('send-search-alerts',         '35 * * * *'),
      ('ping-indexnow',              '40 * * * *'),
      -- Daily, 06h17–06h27 in Brasília.
      ('token-health',               '17 9 * * *'),
      ('expire-listings',            '22 9 * * *'),
      ('purge-stale-queue',          '27 9 * * *')
    ) as t (job, schedule)
  loop
    perform cron.schedule(
      'bmv-' || j.job,
      j.schedule,
      format(
        $cmd$select net.http_post(
  url := %L,
  headers := jsonb_build_object(
    'Authorization',
    'Bearer ' || (select btrim(decrypted_secret, E' \t\r\n') from vault.decrypted_secrets where name = 'cron_secret')
  ),
  timeout_milliseconds := 10000
)$cmd$,
        site || '/api/cron/' || j.job || '?if_due=1&background=1'
      )
    );
  end loop;
end
$$;

-- The jobs just scheduled.
select jobname, schedule, active from cron.job where jobname like 'bmv-%' order by jobname;

-- To check later (separately):
--   Calls made by pg_cron (status of the SQL, not of the site):
--     select j.jobname, d.status, d.start_time, d.return_message
--     from cron.job_run_details d join cron.job j using (jobid)
--     where j.jobname like 'bmv-%' order by d.start_time desc limit 20;
--   Answers of the site (202 = accepted; 401 = wrong secret). Kept for 6 hours:
--     select id, status_code, content::text, created
--     from net._http_response order by created desc limit 20;
--   What each job did:
--     select job_name, status, started_at, stats from public.job_runs
--     order by started_at desc limit 20;
--
-- To stop every call:
--   select cron.unschedule(jobname) from cron.job where jobname like 'bmv-%';
