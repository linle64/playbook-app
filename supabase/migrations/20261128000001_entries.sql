-- M1: entries table with row level security.
-- Embedding, full-text search and usage tables arrive in later migrations (M2, M3).

create table public.entries (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  raw_text      text not null,
  problem       text not null check (char_length(problem) between 1 and 2000),
  solution      text check (solution is null or char_length(solution) <= 10000),
  context       text check (context is null or char_length(context) <= 2000),
  tags          text[] not null default '{}' check (cardinality(tags) <= 3),
  -- 'manual' = entered in the two-field form (M1); pending/done/failed are for AI splitting (M2).
  ai_status     text not null default 'manual' check (ai_status in ('manual', 'pending', 'done', 'failed')),
  used_count    integer not null default 0 check (used_count >= 0),
  last_used_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index entries_user_created_idx on public.entries (user_id, created_at desc);
create index entries_tags_idx on public.entries using gin (tags);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger entries_set_updated_at
before update on public.entries
for each row execute function public.set_updated_at();

-- Row level security: a user (anonymous or permanent) only ever sees their own rows.
alter table public.entries enable row level security;

create policy "entries_select_own" on public.entries
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "entries_insert_own" on public.entries
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "entries_update_own" on public.entries
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "entries_delete_own" on public.entries
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- No grants to anon: an unauthenticated request cannot touch the table at all.
revoke all on public.entries from anon;
grant select, insert, update, delete on public.entries to authenticated;
