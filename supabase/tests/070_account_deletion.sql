-- Account deletion (Settings → Delete account, Edge Function delete-account): removing a user
-- from auth.users must remove every row they own, through ON DELETE CASCADE, and nothing of
-- their partner's. Storage objects are not rows here: the Edge Function removes those first.
begin;
select plan(38);

-- ---- guard: every foreign key to auth.users cascades ---------------------------
-- A new user table that forgets `on delete cascade` fails here (and would block deletion).
select is(
  (select count(*)::int
   from pg_constraint
   where contype = 'f'
     and confrelid = 'auth.users'::regclass
     and connamespace = 'public'::regnamespace
     and confdeltype <> 'c'),
  0,
  'every public foreign key to auth.users is ON DELETE CASCADE'
);
select is(
  (select array_agg(conrelid::regclass::text order by conrelid::regclass::text)
   from pg_constraint
   where contype = 'f'
     and confrelid = 'auth.users'::regclass
     and connamespace = 'public'::regnamespace),
  array[
    'access_code_redemptions', 'cycle_days', 'entitlements', 'meal_plans', 'partner_links',
    'partner_links', 'profiles', 'recipes', 'routines', 'tags', 'workout_sessions'
  ],
  'the user tables covered by this test are all the tables that reference auth.users'
);

-- ---- fixtures --------------------------------------------------------------------
select tests.create_user('ad000000-0000-0000-0000-0000000000a1', 'del_alice');
select tests.create_user('ad000000-0000-0000-0000-0000000000b2', 'del_bob');
select tests.create_user('ad000000-0000-0000-0000-0000000000c3', 'del_carol');

-- alice and bob are active partners who share everything; alice once invited carol.
select tests.link('ad000000-0000-0000-0000-0000000000a1', 'ad000000-0000-0000-0000-0000000000b2');
insert into public.partner_links (inviter_id, invitee_id, status)
values ('ad000000-0000-0000-0000-0000000000a1', 'ad000000-0000-0000-0000-0000000000c3', 'revoked');
update public.profiles
set cycle_tracking = true, share_cycle = true, share_recipes = true,
    height_cm = 170, weight_kg = 65, birth_year = 1995, sex = 'female'
where id in ('ad000000-0000-0000-0000-0000000000a1', 'ad000000-0000-0000-0000-0000000000b2');

insert into public.exercises (id, slug, name)
values ('ad000000-0000-0000-0000-00000000e001', 'account-deletion-test', 'Deletion test lift');

insert into public.access_codes (code, grant_days) values ('DELETE-TEST-01', 30);

-- Rows for one user in every user table. Called once for alice and once for bob.
create function pg_temp.seed_user(uid uuid, tag text)
returns void
language plpgsql
as $$
declare
  routine_id uuid;
  session_id uuid;
  recipe_id uuid;
  plan_id uuid;
begin
  insert into public.cycle_days (user_id, date, flow, symptoms, moods, notes)
  values (uid, '2026-12-01', 'medium', array['cramps'], array['calm'], tag || ' notes');

  insert into public.routines (user_id, name) values (uid, tag || ' push day')
  returning id into routine_id;
  insert into public.routine_exercises (routine_id, exercise_id, position, target_sets, target_reps)
  values (routine_id, 'ad000000-0000-0000-0000-00000000e001', 0, 3, 10);

  insert into public.workout_sessions (user_id, routine_id, started_at, finished_at)
  values (uid, routine_id, '2026-12-01 10:00+00', '2026-12-01 10:45+00')
  returning id into session_id;
  insert into public.workout_sets (session_id, exercise_id, set_index, weight_kg, reps, completed)
  values (session_id, 'ad000000-0000-0000-0000-00000000e001', 0, 20, 10, true);

  insert into public.recipes (owner_id, title, image_url)
  values (uid, tag || ' chilli', 'https://example.test/storage/v1/object/public/recipe-images/' || uid || '/x.jpg')
  returning id into recipe_id;
  insert into public.recipe_ingredients (recipe_id, name, grams) values (recipe_id, 'beans', 200);

  insert into public.tags (owner_id, name, kind) values (uid, tag || '-favourite', 'other');

  insert into public.meal_plans (user_id, date, finalised_at) values (uid, '2026-12-01', now())
  returning id into plan_id;
  insert into public.meal_plan_items (plan_id, slot, recipe_id, status)
  values (plan_id, 'dinner', recipe_id, 'eaten');

  insert into public.entitlements (user_id, source, note) values (uid, 'code', tag);
  insert into public.access_code_redemptions (code, user_id) values ('DELETE-TEST-01', uid);
end;
$$;

select pg_temp.seed_user('ad000000-0000-0000-0000-0000000000a1', 'alice');
select pg_temp.seed_user('ad000000-0000-0000-0000-0000000000b2', 'bob');

-- bob also planned alice's shared recipe for lunch.
insert into public.meal_plan_items (plan_id, slot, recipe_id, status)
select p.id, 'lunch', r.id, 'planned'
from public.meal_plans p, public.recipes r
where p.user_id = 'ad000000-0000-0000-0000-0000000000b2'
  and r.owner_id = 'ad000000-0000-0000-0000-0000000000a1';

-- Row counts per table for one user (child tables through their parent).
create function pg_temp.counts(uid uuid)
returns table (tbl text, n int)
language sql
as $$
  select 'profiles', count(*)::int from public.profiles where id = uid
  union all select 'cycle_days', count(*)::int from public.cycle_days where user_id = uid
  union all select 'routines', count(*)::int from public.routines where user_id = uid
  union all select 'routine_exercises', count(*)::int
    from public.routine_exercises re join public.routines r on r.id = re.routine_id where r.user_id = uid
  union all select 'workout_sessions', count(*)::int from public.workout_sessions where user_id = uid
  union all select 'workout_sets', count(*)::int
    from public.workout_sets ws join public.workout_sessions s on s.id = ws.session_id where s.user_id = uid
  union all select 'recipes', count(*)::int from public.recipes where owner_id = uid
  union all select 'recipe_ingredients', count(*)::int
    from public.recipe_ingredients ri join public.recipes r on r.id = ri.recipe_id where r.owner_id = uid
  union all select 'tags', count(*)::int from public.tags where owner_id = uid
  union all select 'meal_plans', count(*)::int from public.meal_plans where user_id = uid
  union all select 'meal_plan_items', count(*)::int
    from public.meal_plan_items mi join public.meal_plans p on p.id = mi.plan_id where p.user_id = uid
  union all select 'entitlements', count(*)::int from public.entitlements where user_id = uid
  union all select 'access_code_redemptions', count(*)::int
    from public.access_code_redemptions where user_id = uid
  union all select 'partner_links', count(*)::int
    from public.partner_links where uid in (inviter_id, invitee_id)
$$;

-- Remember alice's child-row ids, which can't be found through her once she is gone.
create temp table alice_children as
select 'routine_exercises' as tbl, re.id
  from public.routine_exercises re join public.routines r on r.id = re.routine_id
  where r.user_id = 'ad000000-0000-0000-0000-0000000000a1'
union all select 'workout_sets', ws.id
  from public.workout_sets ws join public.workout_sessions s on s.id = ws.session_id
  where s.user_id = 'ad000000-0000-0000-0000-0000000000a1'
union all select 'recipe_ingredients', ri.id
  from public.recipe_ingredients ri join public.recipes r on r.id = ri.recipe_id
  where r.owner_id = 'ad000000-0000-0000-0000-0000000000a1'
union all select 'meal_plan_items', mi.id
  from public.meal_plan_items mi join public.meal_plans p on p.id = mi.plan_id
  where p.user_id = 'ad000000-0000-0000-0000-0000000000a1';

-- ---- before: both users have data everywhere ---------------------------------------
select is(
  (select count(*)::int from pg_temp.counts('ad000000-0000-0000-0000-0000000000a1') where n = 0),
  0,
  'before: alice has rows in every user table'
);
select is(
  (select n from pg_temp.counts('ad000000-0000-0000-0000-0000000000a1') where tbl = 'partner_links'),
  2,
  'before: alice is in two partner links (active with bob, revoked with carol)'
);
select is((select count(*)::int from alice_children), 4, 'before: alice has child rows');

-- ---- delete alice --------------------------------------------------------------------
select lives_ok(
  $$ delete from auth.users where id = 'ad000000-0000-0000-0000-0000000000a1' $$,
  'deleting the auth user succeeds (nothing blocks the cascade)'
);

-- ---- after: alice is gone everywhere ---------------------------------------------------
select is(
  (select n from pg_temp.counts('ad000000-0000-0000-0000-0000000000a1') where tbl = t.tbl),
  0,
  'after: alice has no ' || t.tbl
)
from unnest(array[
  'profiles', 'cycle_days', 'routines', 'workout_sessions', 'recipes', 'tags', 'meal_plans',
  'entitlements', 'access_code_redemptions', 'partner_links'
]) as t(tbl);

select is(
  (select count(*)::int from public.routine_exercises
   where id in (select id from alice_children where tbl = 'routine_exercises')),
  0, 'after: alice''s routine exercises are gone'
);
select is(
  (select count(*)::int from public.workout_sets
   where id in (select id from alice_children where tbl = 'workout_sets')),
  0, 'after: alice''s workout sets are gone'
);
select is(
  (select count(*)::int from public.recipe_ingredients
   where id in (select id from alice_children where tbl = 'recipe_ingredients')),
  0, 'after: alice''s recipe ingredients are gone'
);
select is(
  (select count(*)::int from public.meal_plan_items
   where id in (select id from alice_children where tbl = 'meal_plan_items')),
  0, 'after: alice''s meal plan items are gone'
);
select is(
  (select count(*)::int from public.recipes where title = 'alice chilli'),
  0, 'after: alice''s shared recipe is gone'
);
select is(
  (select count(*)::int from public.partner_links
   where 'ad000000-0000-0000-0000-0000000000b2' in (inviter_id, invitee_id)),
  0, 'after: the partner link is gone'
);

-- ---- after: bob keeps everything of his own -------------------------------------------
select is(
  (select n from pg_temp.counts('ad000000-0000-0000-0000-0000000000b2') where tbl = t.tbl),
  t.expected,
  'after: bob keeps his ' || t.tbl
)
from (values
  ('profiles', 1), ('cycle_days', 1), ('routines', 1), ('routine_exercises', 1),
  ('workout_sessions', 1), ('workout_sets', 1), ('recipes', 1), ('recipe_ingredients', 1),
  ('tags', 1), ('meal_plans', 1), ('meal_plan_items', 2), ('entitlements', 1),
  ('access_code_redemptions', 1), ('partner_links', 0)
) as t(tbl, expected);

select ok(
  (select recipe_id is null and status = 'planned'
   from public.meal_plan_items mi join public.meal_plans p on p.id = mi.plan_id
   where p.user_id = 'ad000000-0000-0000-0000-0000000000b2' and mi.slot = 'lunch'),
  'after: bob''s plan item that used alice''s shared recipe stays, with the recipe cleared'
);
select is(
  (select count(*)::int from public.profiles where id = 'ad000000-0000-0000-0000-0000000000c3'),
  1, 'after: carol (an old invitee) is untouched'
);

select * from finish();
rollback;
