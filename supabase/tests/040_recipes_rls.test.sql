-- recipes / recipe_ingredients / tags RLS, plus read-only exercises and
-- foods_cache.
begin;
select plan(38);

select tests.create_user('aaaaaaaa-0000-0000-0000-000000000001', 'alice');
select tests.create_user('bbbbbbbb-0000-0000-0000-000000000002', 'bob');
select tests.create_user('cccccccc-0000-0000-0000-000000000003', 'carol');
select tests.link('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');

-- Service-role style seed data (as postgres).
insert into public.exercises (id, slug, name, primary_muscles, level, mechanic, force)
values ('e0000000-0000-0000-0000-000000000001', 'barbell-squat', 'Barbell Squat', '{quadriceps}', 'beginner', 'compound', 'push');
-- Empty the cache first: the food import scripts may have filled it (rolled back below).
delete from public.foods_cache;
insert into public.foods_cache (provider, provider_food_id, country, name, nutrients)
values ('usda', '171077', 'US', 'Oats', '{"kcal": 389, "protein": 16.9}');

-- ---- alice: owner CRUD ------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select lives_ok(
  $$ insert into public.recipes (id, title, servings, meal_types, tags, nutrients_per_serving)
     values ('a1000000-0000-0000-0000-000000000001', 'Overnight oats', 2, '{breakfast}', '{quick}', '{"kcal": 450}') $$,
  'owner inserts a recipe (owner_id defaults to auth.uid())'
);
select throws_ok(
  $$ insert into public.recipes (title, meal_types) values ('Bad', '{brunch}') $$,
  '23514', null, 'meal_types must be known values'
);
select lives_ok(
  $$ insert into public.recipe_ingredients (recipe_id, position, food_ref, name, qty, unit, grams)
     values ('a1000000-0000-0000-0000-000000000001', 0, 'usda:171077', 'Oats', 1, 'cup', 80),
            ('a1000000-0000-0000-0000-000000000001', 1, null, 'Milk', 250, 'ml', 250),
            ('a1000000-0000-0000-0000-000000000001', 2, null, 'Honey', 1, 'tbsp', 20) $$,
  'owner inserts ingredients'
);
select lives_ok(
  $$ insert into public.tags (name, kind) values ('alice-fav', 'other') $$,
  'owner inserts a tag (owner_id defaults to auth.uid())'
);
select throws_ok(
  $$ insert into public.tags (owner_id, name, kind) values (null, 'fake-preset', 'other') $$,
  '42501', null, 'clients cannot insert preset (null-owner) tags'
);
select is(
  tests.affected($$ update public.recipes set title = 'Overnight oats v2' where id = 'a1000000-0000-0000-0000-000000000001' $$),
  1::bigint, 'owner updates own recipe'
);
select is(
  tests.affected($$ update public.recipe_ingredients set grams = 90 where position = 0 $$),
  1::bigint, 'owner updates own ingredient'
);
select is(
  tests.affected($$ delete from public.recipe_ingredients where position = 2 $$),
  1::bigint, 'owner deletes own ingredient'
);
select is((select count(*) from public.recipe_ingredients), 2::bigint, 'owner reads own ingredients');
select is(
  tests.affected($$ update public.tags set name = 'preset-hijack' where owner_id is null $$),
  0::bigint, 'owner cannot modify preset tags'
);

-- ---- bob, partner, share_recipes off -----------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*) from public.recipes), 0::bigint, 'partner sees no recipes while share_recipes is off');
select is((select count(*) from public.recipe_ingredients), 0::bigint, 'partner sees no ingredients while share_recipes is off');
select is((select count(*) from public.tags where owner_id is not null), 0::bigint, 'partner sees no owner tags while share_recipes is off');
select is((select count(*) from public.tags where owner_id is null), 27::bigint, 'preset tags are visible'); -- 22 seeded + 5 from 20261216150000_diet_tags

-- ---- alice turns sharing on -------------------------------------------------
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
update public.profiles set share_recipes = true where id = 'aaaaaaaa-0000-0000-0000-000000000001';

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select title from public.recipes), 'Overnight oats v2', 'partner reads a shared recipe');
select is((select count(*) from public.recipe_ingredients), 2::bigint, 'partner reads shared recipe ingredients');
select is((select name from public.tags where owner_id is not null), 'alice-fav', 'partner reads the sharer''s tags');

-- ---- bob: write attempts on alice's data all fail -------------------------------
select throws_ok(
  $$ insert into public.recipes (owner_id, title) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Planted') $$,
  '42501', null, 'partner cannot insert a recipe as the owner'
);
select throws_ok(
  $$ insert into public.recipe_ingredients (recipe_id, name) values ('a1000000-0000-0000-0000-000000000001', 'Salt') $$,
  '42501', null, 'partner cannot add an ingredient to the owner''s recipe'
);
select is(
  tests.affected($$ update public.recipes set title = 'hacked' $$),
  0::bigint, 'partner update of owner recipe affects 0 rows'
);
select is(
  tests.affected($$ delete from public.recipes $$),
  0::bigint, 'partner delete of owner recipe affects 0 rows'
);
select is(
  tests.affected($$ update public.recipe_ingredients set name = 'hacked' $$),
  0::bigint, 'partner update of owner ingredients affects 0 rows'
);
select is(
  tests.affected($$ delete from public.recipe_ingredients $$),
  0::bigint, 'partner delete of owner ingredients affects 0 rows'
);
select throws_ok(
  $$ insert into public.tags (owner_id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'planted') $$,
  '42501', null, 'partner cannot insert a tag as the owner'
);
select is(
  tests.affected($$ update public.tags set name = 'hacked' where owner_id is not null $$),
  0::bigint, 'partner update of owner tags affects 0 rows'
);
select is(
  tests.affected($$ delete from public.tags $$),
  0::bigint, 'partner delete of tags affects 0 rows'
);

reset role;
select is(
  (select title || ':' || (select count(*) from public.recipe_ingredients i where i.recipe_id = r.id)
   from public.recipes r where r.id = 'a1000000-0000-0000-0000-000000000001'),
  'Overnight oats v2:2', 'owner recipe and ingredients unchanged after partner attempts'
);

-- ---- exercises / foods_cache: read-only for clients --------------------------
set local role authenticated;
-- The exercise seed (supabase/seed/02_exercises.sql) may also be loaded, so check the fixture row.
select is(
  (select count(*) from public.exercises where id = 'e0000000-0000-0000-0000-000000000001'),
  1::bigint, 'authed users read exercises'
);
select is((select count(*) from public.foods_cache), 1::bigint, 'authed users read foods_cache');
select throws_ok(
  $$ insert into public.exercises (slug, name) values ('fake', 'Fake') $$,
  '42501', null, 'clients cannot insert exercises'
);
select is(
  tests.affected($$ update public.exercises set name = 'x' $$),
  0::bigint, 'clients cannot update exercises'
);
select throws_ok(
  $$ insert into public.foods_cache (provider, provider_food_id, name) values ('off', '1', 'x') $$,
  '42501', null, 'clients cannot insert foods_cache'
);
select is(
  tests.affected($$ delete from public.foods_cache $$),
  0::bigint, 'clients cannot delete foods_cache'
);

-- ---- carol: stranger ------------------------------------------------------------
set local request.jwt.claims to '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*) from public.recipes), 0::bigint, 'a stranger sees no recipes');
select is((select count(*) from public.recipe_ingredients), 0::bigint, 'a stranger sees no ingredients');
select is((select count(*) from public.tags where owner_id is not null), 0::bigint, 'a stranger sees no user tags');

-- ---- unlink ---------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.unlink();
select is((select count(*) from public.recipes), 0::bigint, 'former partner sees no recipes after unlink');
select is((select count(*) from public.recipe_ingredients), 0::bigint, 'former partner sees no ingredients after unlink');

reset role;
select * from finish();
rollback;
