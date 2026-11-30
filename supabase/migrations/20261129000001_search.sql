-- M2: semantic + keyword (hybrid) search.
-- Embeddings come from Gemini (gemini-embedding-001, 768 dimensions) and are
-- computed on the server; the database only stores and compares them.

create extension if not exists vector with schema extensions;

-- tags -> text for the full-text column. array_to_string is not marked
-- immutable, so wrap it (safe: text[] output does not depend on settings).
create or replace function public.tags_to_text(tags text[])
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$ select coalesce(array_to_string(tags, ' '), '') $$;

alter table public.entries
  add column problem_embedding extensions.vector(768),
  add column embedding_model text,
  add column fts tsvector generated always as (
    setweight(to_tsvector('english'::regconfig, coalesce(problem, '')), 'A') ||
    setweight(to_tsvector('english'::regconfig, coalesce(solution, '')), 'B') ||
    setweight(to_tsvector('english'::regconfig, public.tags_to_text(tags)), 'C')
  ) stored;

create index entries_problem_embedding_idx on public.entries
  using hnsw (problem_embedding extensions.vector_cosine_ops);
create index entries_fts_idx on public.entries using gin (fts);

-- Hybrid search. SECURITY INVOKER: row level security still applies, so a
-- caller only ever searches their own entries.
--   query_embedding: may be null (embedding unavailable) -> keyword only
--   query_text:      words are OR-ed, so long sentences still match
-- Returns the cosine similarity of the semantic match (null when the row was
-- found by keywords only), whether keywords matched, and a Reciprocal Rank
-- Fusion score for ordering.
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
           nullif(replace(plainto_tsquery('english'::regconfig, coalesce(query_text, ''))::text, ' & ', ' | '), '') as q
  ),
  semantic as (
    select e.id,
           (1 - (e.problem_embedding operator(extensions.<=>) query_embedding))::double precision as similarity,
           row_number() over (order by e.problem_embedding operator(extensions.<=>) query_embedding) as rank
    from public.entries e, params
    where query_embedding is not null and e.problem_embedding is not null
    order by e.problem_embedding operator(extensions.<=>) query_embedding
    limit (select k * 2 from params)
  ),
  keyword as (
    select e.id,
           row_number() over (order by ts_rank_cd(e.fts, to_tsquery('english'::regconfig, p.q)) desc) as rank
    from public.entries e, params p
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
  join public.entries e on e.id = f.id
  order by f.score desc
  limit (select k from params);
$$;

revoke all on function public.match_entries(extensions.vector, text, integer) from public, anon;
grant execute on function public.match_entries(extensions.vector, text, integer) to authenticated;
