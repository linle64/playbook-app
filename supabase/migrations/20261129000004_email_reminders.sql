-- Weekly reminder by email, for browsers without web push (e.g. iPhone Safari
-- outside the Home Screen app). One row per user; the address itself stays in
-- auth.users and is looked up by the sender at send time.

create table public.email_reminders (
  user_id       uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  timezone      text not null default 'UTC' check (char_length(timezone) <= 64),
  weekday       smallint not null default 0 check (weekday between 0 and 6), -- 0 = Sunday
  hour          smallint not null default 19 check (hour between 0 and 23),
  enabled       boolean not null default true,
  last_sent_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create trigger email_reminders_set_updated_at
before update on public.email_reminders
for each row execute function public.set_updated_at();

alter table public.email_reminders enable row level security;
create policy "email_reminders_select_own" on public.email_reminders
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "email_reminders_insert_own" on public.email_reminders
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "email_reminders_update_own" on public.email_reminders
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "email_reminders_delete_own" on public.email_reminders
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.email_reminders from anon;
grant select, insert, update, delete on public.email_reminders to authenticated;
-- The sender (/api/cron/weekly) and the no-login unsubscribe link use the service role.
grant select, update on public.email_reminders to service_role;
