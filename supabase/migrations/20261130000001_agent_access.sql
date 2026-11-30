-- Agent access (MCP, phase 1): personal bearer tokens, per-user agent
-- functions, and an entry `source` so G2 counts only entries typed in the app.

-- ---------------------------------------------------------------------------
-- Where an entry came from. G2 gates count 'app' only.
-- ---------------------------------------------------------------------------
alter table public.entries
  add column source text not null default 'app' check (source in ('app', 'agent', 'mem_import'));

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
  -- Only entries the person typed in the app count toward G2.
  select count(*) into n from public.entries e where e.user_id = uid and e.source = 'app';
  if n >= 1 then perform public.track_event('first_entry'); end if;
  if n >= 5 then perform public.track_event('fifth_entry'); end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tokens. Only the SHA-256 of a token is stored; the token itself is shown
-- to the user once and never again.
-- ---------------------------------------------------------------------------
create table public.agent_tokens (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 60),
  token_hash    text not null unique check (char_length(token_hash) = 64),
  prefix        text not null check (char_length(prefix) <= 16),
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  revoked_at    timestamptz
);
create index agent_tokens_user_idx on public.agent_tokens (user_id, created_at desc);

alter table public.agent_tokens enable row level security;
create policy "agent_tokens_select_own" on public.agent_tokens
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "agent_tokens_insert_own" on public.agent_tokens
  for insert to authenticated with check ((select auth.uid()) = user_id);
-- Owners may only revoke: the column grant below allows updating revoked_at and nothing else.
create policy "agent_tokens_update_own" on public.agent_tokens
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.agent_tokens from anon;
grant select, insert on public.agent_tokens to authenticated;
grant update (revoked_at) on public.agent_tokens to authenticated;

-- ---------------------------------------------------------------------------
-- Agent functions: called by /api/mcp with the service role, after the token
-- has been resolved to a user. Each one filters by that user id, so an agent
-- can never reach another person's data even though RLS is bypassed.
-- ---------------------------------------------------------------------------

-- Token -> user id (null if unknown or revoked). Also stamps last_used_at.
create or replace function public.agent_resolve_token(p_hash text)
returns table (user_id uuid, token_id uuid)
language sql
security definer
set search_path = ''
as $$
  update public.agent_tokens t
     set last_used_at = now()
   where t.token_hash = p_hash and t.revoked_at is null
  returning t.user_id, t.id;
$$;

create or replace function public.consume_rate_limit_for(p_user uuid, bucket text, per_minute integer, per_day integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  minute_count integer;
  day_count integer;
begin
  insert into public.rate_limits as r (user_id, bucket, window_start, count)
  values (p_user, bucket || ':m', date_trunc('minute', now()), 1)
  on conflict (user_id, bucket, window_start) do update set count = r.count + 1
  returning count into minute_count;

  insert into public.rate_limits as r (user_id, bucket, window_start, count)
  values (p_user, bucket || ':d', date_trunc('day', now()), 1)
  on conflict (user_id, bucket, window_start) do update set count = r.count + 1
  returning count into day_count;

  return minute_count <= per_minute and day_count <= per_day;
end;
$$;

-- Same hybrid search as match_entries, scoped to one user.
create or replace function public.match_entries_for(
  p_user uuid,
  query_embedding extensions.vector(768),
  query_text text,
  match_count integer default 5
)
returns table (
  id uuid,
  problem text,
  solution text,
  context text,
  tags text[],
  used_count integer,
  last_used_at timestamptz,
  created_at timestamptz,
  similarity double precision,
  keyword_hit boolean,
  score double precision
)
language sql
stable
security definer
set search_path = ''
as $$
  with params as (
    select least(greatest(match_count, 1), 20) as k,
           nullif(replace(plainto_tsquery('english'::regconfig, coalesce(query_text, ''))::text, ' & ', ' | '), '') as q
  ),
  mine as (
    select * from public.entries e where e.user_id = p_user
  ),
  semantic as (
    select e.id,
           (1 - (e.problem_embedding operator(extensions.<=>) query_embedding))::double precision as similarity,
           row_number() over (order by e.problem_embedding operator(extensions.<=>) query_embedding) as rank
    from mine e
    where query_embedding is not null and e.problem_embedding is not null
    order by e.problem_embedding operator(extensions.<=>) query_embedding
    limit (select k * 2 from params)
  ),
  keyword as (
    select e.id,
           row_number() over (order by ts_rank_cd(e.fts, to_tsquery('english'::regconfig, p.q)) desc) as rank
    from mine e, params p
    where p.q is not null and e.fts @@ to_tsquery('english'::regconfig, p.q)
    order by ts_rank_cd(e.fts, to_tsquery('english'::regconfig, p.q)) desc
    limit (select k * 2 from params)
  ),
  fused as (
    select coalesce(s.id, kw.id) as id,
           s.similarity,
           (kw.id is not null) as keyword_hit,
           (coalesce(1.0 / (60 + s.rank), 0) + coalesce(1.0 / (60 + kw.rank), 0))::double precision as score
    from semantic s
    full outer join keyword kw on kw.id = s.id
  )
  select e.id, e.problem, e.solution, e.context, e.tags, e.used_count, e.last_used_at, e.created_at,
         f.similarity, f.keyword_hit, f.score
  from fused f
  join mine e on e.id = f.id
  order by f.score desc
  limit (select k from params);
$$;

-- "Used it again" for one user's entry. Agent uses are logged in entry_uses
-- like app uses, but are not counted as G2 events.
create or replace function public.mark_used_for(p_user uuid, target_id uuid)
returns table (used_count integer, last_used_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_count integer;
  new_last timestamptz;
begin
  update public.entries e
     set used_count = e.used_count + 1, last_used_at = now()
   where e.id = target_id and e.user_id = p_user
  returning e.used_count, e.last_used_at into new_count, new_last;
  if new_count is null then
    return;
  end if;
  insert into public.entry_uses (entry_id, user_id) values (target_id, p_user);
  return query select new_count, new_last;
end;
$$;

revoke all on function public.agent_resolve_token(text) from public, anon, authenticated;
revoke all on function public.consume_rate_limit_for(uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.match_entries_for(uuid, extensions.vector, text, integer) from public, anon, authenticated;
revoke all on function public.mark_used_for(uuid, uuid) from public, anon, authenticated;
grant execute on function public.agent_resolve_token(text) to service_role;
grant execute on function public.consume_rate_limit_for(uuid, text, integer, integer) to service_role;
grant execute on function public.match_entries_for(uuid, extensions.vector, text, integer) to service_role;
grant execute on function public.mark_used_for(uuid, uuid) to service_role;

-- The MCP route reads and writes entries for the resolved user only (always
-- filtered by user_id in code); this project doesn't grant service_role by default.
grant select, insert, update on public.entries to service_role;

-- ---------------------------------------------------------------------------
-- Stats: show entries by source next to the G2 gates.
-- ---------------------------------------------------------------------------
create or replace function public.admin_source_counts()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'entries_by_source', coalesce((select jsonb_object_agg(source, n) from (select source, count(*) as n from public.entries group by source) s), '{}'::jsonb),
    'agent_tokens_active', (select count(*) from public.agent_tokens where revoked_at is null),
    'agent_users', (select count(distinct user_id) from public.agent_tokens where revoked_at is null and last_used_at is not null)
  );
$$;
revoke all on function public.admin_source_counts() from public, anon, authenticated;
grant execute on function public.admin_source_counts() to service_role;
