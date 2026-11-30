-- G2 validation: first-party event counts and the Pro waitlist.
-- Events never contain entry text; the actor is a one-way hash of the user id.

create extension if not exists pgcrypto with schema extensions;

create table public.events (
  id          bigint generated always as identity primary key,
  name        text not null check (name in (
                'first_entry', 'fifth_entry', 'match_shown', 'used_again', 'email_linked',
                'pro_click', 'pro_email', 'week2_return', 'ai_fallback', 'search_fallback')),
  actor       text not null check (char_length(actor) = 64),
  -- once-ever events: name; once-a-day events: name:YYYY-MM-DD; repeatable: null
  dedupe_key  text,
  created_at  timestamptz not null default now(),
  unique (actor, dedupe_key)
);
create index events_name_created_idx on public.events (name, created_at);

-- Nobody reads or writes events directly; only the functions below.
alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;

create or replace function public.event_actor(uid uuid)
returns text
language sql
immutable
set search_path = ''
as $$ select encode(extensions.digest(uid::text || ':playbook-events-v1', 'sha256'), 'hex') $$;

-- Records one event for the caller. Unknown names are ignored (returns false).
create or replace function public.track_event(event_name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  key text;
begin
  if uid is null then
    return false;
  end if;
  key := case
    when event_name in ('first_entry', 'fifth_entry', 'email_linked', 'week2_return', 'pro_email') then event_name
    when event_name in ('match_shown', 'pro_click', 'ai_fallback', 'search_fallback') then event_name || ':' || to_char(now() at time zone 'utc', 'YYYY-MM-DD')
    when event_name = 'used_again' then null
    else 'invalid'
  end;
  if key = 'invalid' then
    return false;
  end if;
  insert into public.events (name, actor, dedupe_key)
  values (event_name, public.event_actor(uid), key)
  on conflict (actor, dedupe_key) do nothing;
  return true;
end;
$$;

-- Called on each page load: records week2_return when the account is 7–14 days old.
create or replace function public.track_visit()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  created timestamptz;
begin
  if uid is null then
    return;
  end if;
  select u.created_at into created from auth.users u where u.id = uid;
  if created is not null and now() >= created + interval '7 days' and now() < created + interval '14 days' then
    perform public.track_event('week2_return');
  end if;
end;
$$;

-- Records first_entry / fifth_entry from the caller's current entry count.
create or replace function public.track_entry_milestones()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  n integer;
begin
  if uid is null then
    return;
  end if;
  select count(*) into n from public.entries e where e.user_id = uid;
  if n >= 1 then perform public.track_event('first_entry'); end if;
  if n >= 5 then perform public.track_event('fifth_entry'); end if;
end;
$$;

revoke all on function public.event_actor(uuid) from public, anon, authenticated;
revoke all on function public.track_event(text) from public, anon;
revoke all on function public.track_visit() from public, anon;
revoke all on function public.track_entry_milestones() from public, anon;
grant execute on function public.track_event(text) to authenticated;
grant execute on function public.track_visit() to authenticated;
grant execute on function public.track_entry_milestones() to authenticated;

-- ---------------------------------------------------------------------------
-- Pro waitlist (fake-door test): email only, no payment.
-- ---------------------------------------------------------------------------
create table public.pro_waitlist (
  id          bigint generated always as identity primary key,
  user_id     uuid default auth.uid() references auth.users (id) on delete set null,
  email       text not null unique check (char_length(email) <= 254 and email like '%_@_%._%'),
  created_at  timestamptz not null default now()
);
alter table public.pro_waitlist enable row level security;
create policy "pro_waitlist_insert_own" on public.pro_waitlist
  for insert to authenticated with check ((select auth.uid()) = user_id);
revoke all on public.pro_waitlist from anon, authenticated;
grant insert on public.pro_waitlist to authenticated;
grant select on public.pro_waitlist to service_role;

-- ---------------------------------------------------------------------------
-- Stats for /admin/stats. Service role only.
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with firsts as (
    select actor, created_at from public.events where name = 'first_entry'
  ),
  cohort as (
    select f.actor,
           exists (select 1 from public.events w where w.actor = f.actor and w.name = 'week2_return') as returned
    from firsts f
    where f.created_at <= now() - interval '14 days'
  ),
  weekly as (
    select to_char(date_trunc('week', created_at), 'YYYY-MM-DD') as week, name, count(distinct actor) as actors
    from public.events
    group by 1, 2
  )
  select jsonb_build_object(
    'generated_at', now(),
    'users_first_entry', (select count(distinct actor) from public.events where name = 'first_entry'),
    'users_5plus', (select count(distinct actor) from public.events where name = 'fifth_entry'),
    'users_used_again', (select count(distinct actor) from public.events where name = 'used_again'),
    'users_match_shown', (select count(distinct actor) from public.events where name = 'match_shown'),
    'users_email_linked', (select count(distinct actor) from public.events where name = 'email_linked'),
    'users_pro_click', (select count(distinct actor) from public.events where name = 'pro_click'),
    'pro_emails', (select count(*) from public.pro_waitlist),
    'week2_cohort', (select count(*) from cohort),
    'week2_returned', (select count(*) from cohort where returned),
    'used_again_total', (select count(*) from public.events where name = 'used_again'),
    'ai_fallback_user_days', (select count(*) from public.events where name = 'ai_fallback'),
    'search_fallback_user_days', (select count(*) from public.events where name = 'search_fallback'),
    'weekly', coalesce((select jsonb_agg(jsonb_build_object('week', week, 'name', name, 'actors', actors) order by week, name) from weekly), '[]'::jsonb)
  );
$$;
revoke all on function public.admin_stats() from public, anon, authenticated;
grant execute on function public.admin_stats() to service_role;

-- Keep events for 180 days.
select cron.unschedule('playbook-events-retention')
where exists (select 1 from cron.job where jobname = 'playbook-events-retention');
select cron.schedule(
  'playbook-events-retention',
  '17 3 * * *',
  $$ delete from public.events where created_at < now() - interval '180 days' $$
);
