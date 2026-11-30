-- Weekly reminder scheduler. Not a migration: run it once by hand in the SQL
-- Editor after replacing both placeholders (or use supabase/cron.local.sql,
-- which is generated with your real values and never committed).
--
-- Every hour at :05, Postgres calls the app; the app sends to whoever is due
-- in that hour of their own time zone.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Re-running replaces the job instead of adding a second one.
select cron.unschedule('playbook-weekly-reminder')
where exists (select 1 from cron.job where jobname = 'playbook-weekly-reminder');

select cron.schedule(
  'playbook-weekly-reminder',
  '5 * * * *',
  $$
  select net.http_post(
    url := 'https://YOUR-APP.vercel.app/api/cron/weekly',
    headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET', 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
