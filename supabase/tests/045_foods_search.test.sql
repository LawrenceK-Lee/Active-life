-- foods_cache search: pg_trgm, portions column, search_foods() ranking, fallback and grants.
begin;
select plan(15);

select has_extension('pg_trgm', 'pg_trgm is installed');
select has_column('public', 'foods_cache', 'portions', 'foods_cache has portions');
select has_index('public', 'foods_cache', 'foods_cache_name_trgm_idx', 'trigram index on foods_cache.name');
select has_index('public', 'foods_cache', 'foods_cache_provider_country_idx', 'provider/country index');

select tests.create_user('aaaaaaaa-0000-0000-0000-000000000001', 'alice');

-- Service-role style data (as postgres). Start from an empty cache: the import scripts may
-- have filled it (this transaction is rolled back).
delete from public.foods_cache;
insert into public.foods_cache (provider, provider_food_id, country, name, nutrients, portions) values
  ('cnf', '841', 'CA', 'Chicken, broiler, breast, skinless, boneless, meat, raw', '{"kcal": 120}',
   '[{"label": "1 breast", "grams": 272}]'),
  ('cnf', '838', 'CA', 'Chicken, broiler, breast, meat and skin, raw', '{"kcal": 172}', '[]'),
  ('cnf', '100', 'CA', 'Chicken, broiler, thigh, meat, raw', '{"kcal": 121}', '[]'),
  ('cofid', '18-323', 'GB', 'Chicken, breast, grilled without skin, meat only', '{"kcal": 148}', '[]'),
  ('afcd', 'F002594', 'AU', 'Chicken, breast, lean flesh, raw', '{"kcal": 98.47}', '[]');

select throws_ok(
  $$ insert into public.foods_cache (provider, provider_food_id, name, portions)
     values ('cnf', '1', 'Bad', '{"label": "x"}') $$,
  '23514', null, 'portions must be a JSON array'
);
select throws_ok(
  $$ insert into public.foods_cache (provider, provider_food_id, name)
     values ('cnf', '841', 'Duplicate') $$,
  '23505', null, '(provider, provider_food_id) is unique'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select results_eq(
  $$ select provider_food_id from public.search_foods('chicken breast', array['cnf'], 10) $$,
  $$ values ('838'), ('841') $$,
  'every query word must match; the thigh is left out'
);
select is(
  (select portions from public.search_foods('Chicken BREAST', array['cnf'], 10) where provider_food_id = '841'),
  '[{"label": "1 breast", "grams": 272}]'::jsonb,
  'case-insensitive, returns portions'
);
select results_eq(
  $$ select provider from public.search_foods('chicken breast', array['cofid', 'afcd'], 10) $$,
  $$ values ('afcd'), ('cofid') $$,
  'only the requested providers, most similar first'
);
select is(
  (select count(*)::int from public.search_foods('chicken breast', array['cnf', 'cofid', 'afcd'], 1)),
  1, 'limit is applied'
);
select is(
  (select count(*)::int from public.search_foods('chicken', array['cnf'], 1000)),
  3, 'a limit above the cap is accepted'
);
select ok(
  (select count(*) from public.search_foods('chiken brest', array['afcd'], 10)) = 1,
  'fuzzy (trigram) match when no row contains every word'
);
select is(
  (select count(*)::int from public.search_foods('c', array['cnf'], 10)),
  0, 'queries shorter than 2 characters return nothing'
);
select is(
  (select count(*)::int from public.search_foods('100%_', array['cnf'], 10)),
  0, 'LIKE wildcards in the query are not wildcards'
);

reset role;
set local role anon;
select throws_ok(
  $$ select * from public.search_foods('chicken', array['cnf'], 10) $$,
  '42501', null, 'anon cannot call search_foods'
);

select * from finish();
rollback;
