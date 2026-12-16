-- Food search for the nutrition-lookup Edge Function: trigram index, portions column,
-- and search_foods(). See supabase/functions/nutrition-lookup/SOURCES.md and docs/SPEC.md §7.

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- foods_cache: household portions ([{ "label": "1 cup", "grams": 128 }]) for unit → gram conversion.
-- ---------------------------------------------------------------------------
alter table public.foods_cache
  add column if not exists portions jsonb not null default '[]'::jsonb;

alter table public.foods_cache
  drop constraint if exists foods_cache_portions_is_array;
alter table public.foods_cache
  add constraint foods_cache_portions_is_array check (jsonb_typeof(portions) = 'array');

-- Upserts (import scripts, function cache) rely on (provider, provider_food_id) being unique.
do $$
begin
  if not exists (
    select 1
    from pg_constraint c
    where c.conrelid = 'public.foods_cache'::regclass
      and c.contype in ('u', 'p')
      and (
        select array_agg(a.attname::text order by a.attname::text)
        from unnest(c.conkey) as k (attnum)
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
      ) = array['provider', 'provider_food_id']
  ) then
    alter table public.foods_cache
      add constraint foods_cache_provider_food_key unique (provider, provider_food_id);
  end if;
end;
$$;

create index if not exists foods_cache_name_trgm_idx
  on public.foods_cache using gin (name extensions.gin_trgm_ops);

create index if not exists foods_cache_provider_country_idx
  on public.foods_cache (provider, country);

-- ---------------------------------------------------------------------------
-- search_foods: name search within the given providers, best first (max 50 rows).
-- Exact matches (every word of the query appears in the name, ILIKE) come first, ranked by
-- trigram similarity and then shorter (more generic) names. Only when nothing matches
-- exactly, fuzzy matches (trigram word similarity >= 0.5, for typos) are returned instead.
-- Runs as the caller: foods_cache RLS lets any authenticated user read.
-- ---------------------------------------------------------------------------
create or replace function public.search_foods(q text, providers text[], lim int default 20)
returns table (
  provider text,
  provider_food_id text,
  name text,
  country text,
  nutrients jsonb,
  portions jsonb,
  updated_at timestamptz,
  score real
)
language sql
stable
security invoker
set search_path = ''
as $$
  with input as (
    select lower(btrim(regexp_replace(coalesce(q, ''), '\s+', ' ', 'g'))) as q
  ),
  terms as (
    select
      i.q,
      array(
        select '%' || w || '%'
        from regexp_split_to_table(i.q, '[^[:alnum:]]+') as w
        where w <> ''
      ) as patterns
    from input i
  ),
  candidates as (
    select
      f.provider,
      f.provider_food_id,
      f.name,
      f.country,
      f.nutrients,
      f.portions,
      f.updated_at,
      (cardinality(t.patterns) > 0 and f.name ilike all (t.patterns)) as exact,
      greatest(
        extensions.word_similarity(t.q, f.name),
        extensions.similarity(t.q, f.name)
      )::real as score
    from public.foods_cache f
    cross join terms t
    where char_length(t.q) >= 2
      and f.provider = any (providers)
      and (
        (cardinality(t.patterns) > 0 and f.name ilike all (t.patterns))
        or extensions.word_similarity(t.q, f.name) >= 0.5
      )
  )
  select
    c.provider,
    c.provider_food_id,
    c.name,
    c.country::text,
    c.nutrients,
    c.portions,
    c.updated_at,
    c.score
  from candidates c
  where c.exact or not exists (select 1 from candidates e where e.exact)
  order by c.exact desc, c.score desc, char_length(c.name), c.name
  limit greatest(1, least(coalesce(lim, 20), 50));
$$;

comment on function public.search_foods(text, text[], int) is
  'Name search over foods_cache for the given providers (pg_trgm similarity + ILIKE), best first. Max 50 rows.';

revoke all on function public.search_foods(text, text[], int) from public, anon;
grant execute on function public.search_foods(text, text[], int) to authenticated, service_role;
