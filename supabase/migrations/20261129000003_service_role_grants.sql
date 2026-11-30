-- The weekly reminder sender (/api/cron/weekly) uses the service role to read
-- every subscription, mark it sent, and remove ones the browser dropped.
-- This project does not grant new tables to service_role by default.
grant select, update, delete on public.push_subscriptions to service_role;
