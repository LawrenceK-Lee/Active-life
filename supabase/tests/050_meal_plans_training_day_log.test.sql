-- meal_plans / meal_plan_items and training tables: owner only. day_log: only
-- the caller's rows, with correct aggregates.
begin;
select plan(28);

select tests.create_user('aaaaaaaa-0000-0000-0000-000000000001', 'alice');
select tests.create_user('bbbbbbbb-0000-0000-0000-000000000002', 'bob');
select tests.create_user('cccccccc-0000-0000-0000-000000000003', 'carol');
select tests.link('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');
-- Both partners share everything, to prove owner-only tables ignore sharing.
update public.profiles set cycle_tracking = true, share_cycle = true, share_recipes = true
where id in ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');

insert into public.exercises (id, slug, name) values ('e0000000-0000-0000-0000-000000000001', 'push-up', 'Push-up');

-- ---- bob: a shared recipe and some of his own data --------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into public.recipes (id, title, nutrients_per_serving)
values ('b1000000-0000-0000-0000-000000000001', 'Bob chilli', '{"kcal": 600}');
insert into public.cycle_days (date, flow) values ('2026-12-05', 'light');
insert into public.meal_plans (date) values ('2026-12-05');

-- ---- alice: owner CRUD on meal plans ------------------------------------------
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into public.recipes (id, title, nutrients_per_serving)
values ('a1000000-0000-0000-0000-000000000001', 'Alice bowl', '{"kcal": 500}');

select lives_ok(
  $$ insert into public.meal_plans (id, date, finalised_at)
     values ('a2000000-0000-0000-0000-000000000001', '2026-12-01', now()),
            ('a2000000-0000-0000-0000-000000000002', '2026-12-02', null) $$,
  'owner inserts meal plans'
);
select throws_ok(
  $$ insert into public.meal_plans (date) values ('2026-12-01') $$,
  '23505', null, 'one meal plan per user per date'
);
select lives_ok(
  $$ insert into public.meal_plan_items (plan_id, slot, recipe_id, servings, status, custom_text, custom_nutrients)
     values ('a2000000-0000-0000-0000-000000000001', 'lunch', 'a1000000-0000-0000-0000-000000000001', 2, 'eaten', null, null),
            ('a2000000-0000-0000-0000-000000000001', 'dinner', 'b1000000-0000-0000-0000-000000000001', 1, 'eaten', null, null),
            ('a2000000-0000-0000-0000-000000000001', 'snack', null, 1, 'custom', 'Apple', '{"kcal": 95}'),
            ('a2000000-0000-0000-0000-000000000001', 'breakfast', null, 1, 'skipped', null, null),
            ('a2000000-0000-0000-0000-000000000002', 'lunch', null, 1, 'custom', 'Mystery', null) $$,
  'owner inserts items, including the partner''s shared recipe'
);
select throws_ok(
  $$ insert into public.meal_plan_items (plan_id, slot, status) values ('a2000000-0000-0000-0000-000000000001', 'brunch', 'planned') $$,
  '23514', null, 'slot must be a known value'
);
select is(
  tests.affected($$ update public.meal_plans set finalised_at = now() where id = 'a2000000-0000-0000-0000-000000000002' $$),
  1::bigint, 'owner updates own meal plan'
);
select is(
  tests.affected($$ update public.meal_plans set finalised_at = null where id = 'a2000000-0000-0000-0000-000000000002' $$),
  1::bigint, 'owner un-finalises own meal plan'
);
select is(
  tests.affected($$ update public.meal_plan_items set status = 'eaten' where slot = 'lunch' and plan_id = 'a2000000-0000-0000-0000-000000000001' $$),
  1::bigint, 'owner updates own meal plan item'
);
select is((select count(*) from public.meal_plans), 2::bigint, 'owner sees only own meal plans (not the partner''s)');

-- ---- alice: training ----------------------------------------------------------
select lives_ok(
  $$ insert into public.routines (id, name) values ('a3000000-0000-0000-0000-000000000001', 'Push day');
     insert into public.routine_exercises (routine_id, exercise_id, position, target_sets, target_reps, rest_seconds)
     values ('a3000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 0, 3, 10, 90);
     insert into public.workout_sessions (id, routine_id, date, started_at, finished_at) values
       ('a4000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', '2026-12-01',
        '2026-12-01 10:00+00', '2026-12-01 10:45+00'),
       ('a4000000-0000-0000-0000-000000000002', null, '2026-12-01', '2026-12-01 18:00+00', '2026-12-01 18:15+00'),
       ('a4000000-0000-0000-0000-000000000003', null, '2026-12-03', '2026-12-03 09:00+00', null);
     insert into public.workout_sets (session_id, exercise_id, set_index, weight_kg, reps, completed) values
       ('a4000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 0, 0, 10, true),
       ('a4000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 1, 0, 10, true),
       ('a4000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 2, 0, 6, false),
       ('a4000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', 0, 0, 12, true),
       ('a4000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000001', 0, 0, 12, true) $$,
  'owner creates routines, sessions and sets'
);
select is(
  tests.affected($$ delete from public.workout_sets where completed = false $$),
  1::bigint, 'owner deletes own workout set'
);
insert into public.workout_sets (session_id, exercise_id, set_index, reps, completed)
values ('a4000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 2, 6, false);
insert into public.cycle_days (date, flow) values ('2026-12-02', 'heavy'), ('2026-12-04', 'medium');

-- ---- day_log as alice --------------------------------------------------------
select is(
  (select count(*) from public.day_log where user_id <> 'aaaaaaaa-0000-0000-0000-000000000001'),
  0::bigint, 'day_log returns only the caller''s rows (partner shares cycle + recipes)'
);
select results_eq(
  $$ select date::text, workout_count, total_sets, workout_minutes, plan_finalised, plan_kcal, cycle_flow
     from public.day_log order by date $$,
  $$ values
     ('2026-12-01', 2, 3, 60, true,  1695::numeric, null::text),
     ('2026-12-02', 0, 0, 0,  false, null::numeric, 'heavy'),
     ('2026-12-04', 0, 0, 0,  false, null::numeric, 'medium') $$,
  'day_log aggregates finished sessions, meal plans and cycle flow per date'
);

-- ---- bob (partner): owner-only tables are invisible and unwritable ------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select is(
  (select count(*) from public.meal_plans where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  0::bigint, 'partner cannot read the owner''s meal plans'
);
select is(
  (select count(*) from public.meal_plan_items where plan_id = 'a2000000-0000-0000-0000-000000000001'),
  0::bigint, 'partner cannot read the owner''s meal plan items'
);
select throws_ok(
  $$ insert into public.meal_plan_items (plan_id, slot) values ('a2000000-0000-0000-0000-000000000001', 'snack') $$,
  '42501', null, 'partner cannot add items to the owner''s meal plan'
);
select throws_ok(
  $$ insert into public.meal_plans (user_id, date) values ('aaaaaaaa-0000-0000-0000-000000000001', '2026-12-20') $$,
  '42501', null, 'partner cannot insert a meal plan for the owner'
);
select is(
  tests.affected($$ update public.meal_plans set finalised_at = now() where user_id = 'aaaaaaaa-0000-0000-0000-000000000001' $$),
  0::bigint, 'partner cannot update the owner''s meal plans'
);
select is(
  tests.affected($$ delete from public.meal_plans where user_id = 'aaaaaaaa-0000-0000-0000-000000000001' $$),
  0::bigint, 'partner cannot delete the owner''s meal plans'
);
select is(
  (select count(*) from public.workout_sessions) + (select count(*) from public.workout_sets)
    + (select count(*) from public.routines) + (select count(*) from public.routine_exercises),
  0::bigint, 'partner cannot read the owner''s training data'
);
select throws_ok(
  $$ insert into public.workout_sets (session_id, exercise_id, set_index) values ('a4000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 9) $$,
  '42501', null, 'partner cannot add sets to the owner''s session'
);
select throws_ok(
  $$ insert into public.workout_sessions (routine_id) values ('a3000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'cannot start an own session on the partner''s routine'
);
select lives_ok(
  $$ insert into public.meal_plan_items (plan_id, slot, recipe_id)
     select id, 'lunch', 'a1000000-0000-0000-0000-000000000001' from public.meal_plans where date = '2026-12-05' $$,
  'partner may plan the owner''s shared recipe into their OWN plan'
);
select is(
  (select count(*) from public.day_log where user_id <> 'bbbbbbbb-0000-0000-0000-000000000002'),
  0::bigint, 'day_log returns only the caller''s rows for the partner too'
);
select results_eq(
  $$ select date::text, plan_finalised, plan_kcal, cycle_flow from public.day_log $$,
  $$ values ('2026-12-05', false, 500::numeric, 'light'::text) $$,
  'partner day_log has only their own day'
);

-- ---- carol: stranger ------------------------------------------------------------
set local request.jwt.claims to '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
insert into public.meal_plans (date) values ('2026-12-05');
select throws_ok(
  $$ insert into public.meal_plan_items (plan_id, slot, recipe_id)
     select id, 'lunch', 'a1000000-0000-0000-0000-000000000001' from public.meal_plans $$,
  '42501', null, 'a stranger cannot plan a recipe they cannot read'
);
select is(
  (select count(*) from public.meal_plans), 1::bigint, 'a stranger sees only their own meal plan'
);
select is(
  (select count(*) from public.day_log where user_id <> 'cccccccc-0000-0000-0000-000000000003'),
  0::bigint, 'a stranger''s day_log has none of the others'' rows'
);

-- ---- anon -----------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select * from public.day_log $$,
  '42501', null, 'anon cannot read day_log'
);

reset role;
select * from finish();
rollback;
