-- Chinese / Japanese support for keyword search.
-- The English parser sees a whole CJK sentence as one token, so keyword search
-- found nothing for zh/ja. Index overlapping two-character pieces of every CJK
-- run as extra lexemes, and search with the same pieces. Semantic search is
-- unchanged (the embedding model is multilingual).
-- Helpers tested with PGlite (supabase/sql/cjk.sql is the same code).

-- CJK keyword search helpers. Chinese and Japanese have no spaces between
-- words, so the English parser sees a whole sentence as one token. We index
-- overlapping two-character pieces ("bigrams") of every CJK run instead, and
-- search with the same pieces. Built directly as lexemes (no text parser), so
-- it behaves the same under any database locale.

create or replace function public.cjk_bigrams(t text)
returns text[]
language plpgsql
immutable
parallel safe
set search_path = ''
as $$
declare
  run text;
  out text[] := '{}';
  i integer;
begin
  if t is null then
    return out;
  end if;
  -- Han, Hiragana, Katakana (incl. halfwidth), Hangul
  for run in
    select m[1] from regexp_matches(lower(t), '([\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff66-\uff9f\uac00-\ud7af]+)', 'g') as m
  loop
    if char_length(run) = 1 then
      out := out || run;
    else
      for i in 1 .. char_length(run) - 1 loop
        out := out || substr(run, i, 2);
      end loop;
    end if;
  end loop;
  return array(select distinct x from unnest(out) as x where x <> '');
end;
$$;

-- Query side: OR of the bigrams, or null when the text has no CJK.
create or replace function public.cjk_tsquery(t text)
returns tsquery
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case when cardinality(b) = 0 then null
              else (select string_agg(quote_literal(x), ' | ') from unnest(b) as x)::tsquery end
  from (select public.cjk_bigrams(t) as b) s
$$;

-- Combined keyword query: English words (stemmed, OR'ed) plus CJK bigrams.
create or replace function public.keyword_tsquery(t text)
returns tsquery
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when en is null and cj is null then null
    when en is null then cj
    when cj is null then en
    else en || cj
  end
  from (
    select nullif(replace(plainto_tsquery('english'::regconfig, coalesce(t, ''))::text, ' & ', ' | '), '')::tsquery as en,
           public.cjk_tsquery(t) as cj
  ) s
$$;

-- Rebuild the generated search column with the CJK pieces added.
alter table public.entries drop column fts;
alter table public.entries add column fts tsvector generated always as (
  setweight(to_tsvector('english'::regconfig, coalesce(problem, '')), 'A') ||
  setweight(to_tsvector('english'::regconfig, coalesce(solution, '')), 'B') ||
  setweight(to_tsvector('english'::regconfig, public.tags_to_text(tags)), 'C') ||
  setweight(array_to_tsvector(public.cjk_bigrams(coalesce(problem, '') || ' ' || coalesce(solution, '') || ' ' || public.tags_to_text(tags))), 'B')
) stored;
create index entries_fts_idx on public.entries using gin (fts);

-- Same two search functions, now using keyword_tsquery() (English + CJK).
create or replace function public.match_entries(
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
security invoker
set search_path = ''
as $$

  with params as (
    select least(greatest(match_count, 1), 20) as k,
           public.keyword_tsquery(query_text) as q
  ),
  semantic as (
    select e.id,
           (1 - (e.problem_embedding operator(extensions.<=>) query_embedding))::double precision as similarity,
           row_number() over (order by e.problem_embedding operator(extensions.<=>) query_embedding) as rank
    from public.entries e
    where query_embedding is not null and e.problem_embedding is not null
    order by e.problem_embedding operator(extensions.<=>) query_embedding
    limit (select k * 2 from params)
  ),
  keyword as (
    select e.id,
           row_number() over (order by ts_rank_cd(e.fts, p.q) desc) as rank
    from public.entries e, params p
    where p.q is not null and e.fts @@ p.q
    order by ts_rank_cd(e.fts, p.q) desc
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
  join public.entries e on e.id = f.id
  order by f.score desc
  limit (select k from params);
$$;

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
  with mine as (select * from public.entries e where e.user_id = p_user),

  params as (
    select least(greatest(match_count, 1), 20) as k,
           public.keyword_tsquery(query_text) as q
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
           row_number() over (order by ts_rank_cd(e.fts, p.q) desc) as rank
    from mine e, params p
    where p.q is not null and e.fts @@ p.q
    order by ts_rank_cd(e.fts, p.q) desc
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

revoke all on function public.match_entries_for(uuid, extensions.vector, text, integer) from public, anon, authenticated;
grant execute on function public.match_entries_for(uuid, extensions.vector, text, integer) to service_role;

-- Reminders go out in the language the person uses the app in.
alter table public.email_reminders add column locale text not null default 'en' check (locale in ('en', 'zh', 'ja'));
alter table public.push_subscriptions add column locale text not null default 'en' check (locale in ('en', 'zh', 'ja'));
