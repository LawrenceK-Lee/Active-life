-- Timed exercises (exercises.measure, routine_exercises.target_seconds,
-- workout_sets.duration_seconds), warm-up / program prefs on profiles, macros default off.
-- Checks reject bad values; partners still can't write any of it.
begin;
select plan(22);

select tests.create_user('aaaaaaaa-0000-0000-0000-000000000001', 'alice');
select tests.create_user('bbbbbbbb-0000-0000-0000-000000000002', 'bob');
select tests.link('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');
update public.profiles set cycle_tracking = true, share_cycle = true, share_recipes = true
where id in ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');

-- ---- exercises.measure ----------------------------------------------------------
insert into public.exercises (id, slug, name)
values ('e0000000-0000-0000-0000-000000000081', 'test-plank-hold', 'Test plank');
select is(
  (select measure from public.exercises where slug = 'test-plank-hold'),
  'reps', 'exercises.measure defaults to reps'
);
select lives_ok(
  $$ update public.exercises set measure = 'time' where slug = 'test-plank-hold' $$,
  'measure accepts time'
);
select throws_ok(
  $$ update public.exercises set measure = 'distance' where slug = 'test-plank-hold' $$,
  '23514', null, 'measure must be reps or time'
);
select ok(
  (select count(*) from public.exercises where category = 'pilates' and image_start is null) >= 20,
  'the custom Pilates seed is loaded without images'
);
select is(
  (select measure from public.exercises where slug = 'plank'),
  'time', 'the dataset plank is a timed exercise'
);

-- ---- profile defaults --------------------------------------------------------------
select is(
  (select row(show_macros, include_warmup, active_program_id, active_program_started_on)::text
   from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  row(false, true, null::text, null::date)::text,
  'new profiles: macros hidden, warm-up on, no program'
);

-- ---- as alice: own rows -----------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select is(
  tests.affected($$ update public.profiles
    set include_warmup = false, active_program_id = 'pilates-foundations', active_program_started_on = '2026-12-14'
    where id = 'aaaaaaaa-0000-0000-0000-000000000001' $$),
  1::bigint, 'owner sets warm-up and active program'
);
select throws_ok(
  $$ update public.profiles set active_program_id = 'Not A Program!' where id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  '23514', null, 'active_program_id must look like a program id'
);

insert into public.routines (id, name) values ('a8000000-0000-0000-0000-000000000001', 'Core');
select lives_ok(
  $$ insert into public.routine_exercises (id, routine_id, exercise_id, position, target_sets, target_seconds)
     values ('a8100000-0000-0000-0000-000000000001', 'a8000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000081', 0, 3, 45) $$,
  'owner saves a timed routine exercise'
);
select throws_ok(
  $$ update public.routine_exercises set target_seconds = -5 where id = 'a8100000-0000-0000-0000-000000000001' $$,
  '23514', null, 'target_seconds cannot be negative'
);

insert into public.workout_sessions (id, date, started_at, finished_at)
values ('a8200000-0000-0000-0000-000000000001', '2026-12-16', '2026-12-16 08:00Z', '2026-12-16 08:30Z');
select lives_ok(
  $$ insert into public.workout_sets (session_id, exercise_id, set_index, duration_seconds, completed)
     values ('a8200000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000081', 0, 45, true) $$,
  'owner logs a timed set'
);
select throws_ok(
  $$ insert into public.workout_sets (session_id, exercise_id, set_index, duration_seconds, completed)
     values ('a8200000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000081', 1, -1, true) $$,
  '23514', null, 'duration_seconds cannot be negative'
);
select is(
  (select total_sets from public.day_log where date = '2026-12-16'),
  1, 'timed sets count as sets in day_log'
);

-- ---- as bob (active partner, everything shared): no writes ------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';

select is(
  tests.affected($$ update public.profiles set include_warmup = true, active_program_id = 'strength-5x5'
    where id = 'aaaaaaaa-0000-0000-0000-000000000001' $$),
  0::bigint, 'partner cannot change the other''s warm-up or program'
);
select is(
  tests.affected($$ update public.routine_exercises set target_seconds = 999
    where id = 'a8100000-0000-0000-0000-000000000001' $$),
  0::bigint, 'partner cannot change the other''s target times'
);
select is(
  tests.affected($$ update public.workout_sets set duration_seconds = 999
    where session_id = 'a8200000-0000-0000-0000-000000000001' $$),
  0::bigint, 'partner cannot change the other''s timed sets'
);
select throws_ok(
  $$ insert into public.workout_sets (session_id, exercise_id, set_index, duration_seconds, completed)
     values ('a8200000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000081', 5, 30, true) $$,
  '42501', null, 'partner cannot add timed sets to the other''s session'
);
select is(
  tests.affected($$ delete from public.workout_sets where session_id = 'a8200000-0000-0000-0000-000000000001' $$),
  0::bigint, 'partner cannot delete the other''s sets'
);
select is(
  (select count(*) from public.workout_sets where session_id = 'a8200000-0000-0000-0000-000000000001'),
  0::bigint, 'partner cannot read the other''s sets'
);
select is(
  tests.affected($$ update public.exercises set measure = 'reps' where slug = 'plank' $$),
  0::bigint, 'clients cannot change how an exercise is measured'
);

-- ---- back to postgres: alice's values are untouched ----------------------------------------
reset role;
select is(
  (select row(include_warmup, active_program_id)::text
   from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  row(false, 'pilates-foundations')::text,
  'alice''s prefs are unchanged by the partner'
);
select is(
  (select array_agg(duration_seconds) from public.workout_sets
   where session_id = 'a8200000-0000-0000-0000-000000000001'),
  array[45], 'alice''s timed set is unchanged by the partner'
);

select * from finish();
rollback;
