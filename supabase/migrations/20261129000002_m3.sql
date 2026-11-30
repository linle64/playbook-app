-- M3: per-user rate limits, "used it again" tracking, weekly reminder subscriptions.

-- ---------------------------------------------------------------------------
-- Rate limits
-- Counters live in a table nobody can read or write directly; the only way in
-- is consume_rate_limit(), which always acts on the caller's own auth.uid().
-- ---------------------------------------------------------------------------
create table public.rate_limits (
  user_id      uuid not null references auth.users (id) on delete cascade,
  bucket       text not null check (char_length(bucket) <= 40),
  window_start timestamptz not null,
  count        integer not null default 0,
  primary key (user_id, bucket, window_start)
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

-- Counts one use of `bucket` and returns true while the caller is within both
-- the per-minute and the per-day limit.
create or replace function public.consume_rate_limit(bucket text, per_minute integer, per_day integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  minute_count integer;
  day_count integer;
begin
  if uid is null then
    return false;
  end if;

  insert into public.rate_limits as r (user_id, bucket, window_start, count)
  values (uid, bucket || ':m', date_trunc('minute', now()), 1)
  on conflict (user_id, bucket, window_start) do update set count = r.count + 1
  returning count into minute_count;

  insert into public.rate_limits as r (user_id, bucket, window_start, count)
  values (uid, bucket || ':d', date_trunc('day', now()), 1)
  on conflict (user_id, bucket, window_start) do update set count = r.count + 1
  returning count into day_count;

  -- Housekeeping: now and then drop windows older than two days.
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '2 days';
  end if;

  return minute_count <= per_minute and day_count <= per_day;
end;
$$;

revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon;
grant execute on function public.consume_rate_limit(text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- "Used it again"
-- ---------------------------------------------------------------------------
create table public.entry_uses (
  id        bigint generated always as identity primary key,
  entry_id  uuid not null references public.entries (id) on delete cascade,
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  used_at   timestamptz not null default now()
);
create index entry_uses_user_idx on public.entry_uses (user_id, used_at desc);

alter table public.entry_uses enable row level security;
create policy "entry_uses_select_own" on public.entry_uses
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "entry_uses_insert_own" on public.entry_uses
  for insert to authenticated with check ((select auth.uid()) = user_id);
revoke all on public.entry_uses from anon;
grant select, insert on public.entry_uses to authenticated;

-- Atomic +1. SECURITY INVOKER: RLS on entries means a caller can only mark
-- their own entries; for anyone else's id the update matches no row.
create or replace function public.mark_used(target_id uuid)
returns table (used_count integer, last_used_at timestamptz, total_uses bigint)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_count integer;
  new_last timestamptz;
begin
  update public.entries e
     set used_count = e.used_count + 1, last_used_at = now()
   where e.id = target_id
  returning e.used_count, e.last_used_at into new_count, new_last;

  if new_count is null then
    return;
  end if;

  insert into public.entry_uses (entry_id) values (target_id);

  return query
    select new_count, new_last, (select count(*) from public.entry_uses u where u.user_id = (select auth.uid()));
end;
$$;

revoke all on function public.mark_used(uuid) from public, anon;
grant execute on function public.mark_used(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Weekly reminder (web push)
-- Rows are written by the owner; the sender reads them with the service role.
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint      text not null check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh        text not null check (char_length(p256dh) <= 200),
  auth          text not null check (char_length(auth) <= 100),
  timezone      text not null default 'UTC' check (char_length(timezone) <= 64),
  weekday       smallint not null default 0 check (weekday between 0 and 6), -- 0 = Sunday
  hour          smallint not null default 19 check (hour between 0 and 23),
  enabled       boolean not null default true,
  last_sent_at  timestamptz,
  created_at    timestamptz not null default now(),
  -- Per user: one browser can hold subscriptions for two accounts after a sign-out.
  unique (user_id, endpoint)
);

alter table public.push_subscriptions enable row level security;
create policy "push_select_own" on public.push_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "push_insert_own" on public.push_subscriptions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "push_update_own" on public.push_subscriptions
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "push_delete_own" on public.push_subscriptions
  for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
