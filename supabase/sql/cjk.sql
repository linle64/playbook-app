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
