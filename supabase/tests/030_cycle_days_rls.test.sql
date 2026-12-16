-- cycle_days RLS: owner CRUD, partner read gated by share_cycle AND
-- cycle_tracking, no partner writes (cycle_days + profile), stranger sees
-- nothing, nothing after unlink.
begin;
select plan(28);

select tests.create_user('aaaaaaaa-0000-0000-0000-000000000001', 'alice');
select tests.create_user('bbbbbbbb-0000-0000-0000-000000000002', 'bob');
select tests.create_user('cccccccc-0000-0000-0000-000000000003', 'carol');
select tests.link('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');

-- ---- alice: owner CRUD ------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select lives_ok(
  $$ insert into public.cycle_days (date, flow, symptoms, moods, notes)
     values ('2026-12-01', 'heavy', '{cramps}', '{tired}', 'day 1'),
            ('2026-12-02', 'medium', '{}', '{}', null),
            ('2026-12-03', 'light', '{}', '{}', null) $$,
  'owner inserts cycle days (user_id defaults to auth.uid())'
);
select is((select count(*) from public.cycle_days), 3::bigint, 'owner reads own cycle days');
select throws_ok(
  $$ insert into public.cycle_days (date, flow) values ('2026-12-01', 'light') $$,
  '23505', null, 'one row per user per date'
);
select throws_ok(
  $$ insert into public.cycle_days (date, flow) values ('2026-12-09', 'gushing') $$,
  '23514', null, 'flow must be a known value'
);
select is(
  tests.affected($$ update public.cycle_days set notes = 'updated' where date = '2026-12-02' $$),
  1::bigint, 'owner updates own cycle day'
);
select is(
  tests.affected($$ delete from public.cycle_days where date = '2026-12-03' $$),
  1::bigint, 'owner deletes own cycle day'
);

-- ---- bob (active partner): flag matrix --------------------------------------
-- alice: cycle_tracking=false, share_cycle=false (defaults)
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*) from public.cycle_days), 0::bigint, 'partner sees nothing: tracking off, share off');

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is(
  tests.affected($$ update public.profiles set share_cycle = true where id = 'aaaaaaaa-0000-0000-0000-000000000001' $$),
  1::bigint, 'owner turns share_cycle on'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*) from public.cycle_days), 0::bigint, 'partner sees nothing: share on but tracking off');

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
update public.profiles set share_cycle = false, cycle_tracking = true where id = 'aaaaaaaa-0000-0000-0000-000000000001';
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*) from public.cycle_days), 0::bigint, 'partner sees nothing: tracking on but share off');

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
update public.profiles set share_cycle = true where id = 'aaaaaaaa-0000-0000-0000-000000000001';
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*) from public.cycle_days), 2::bigint, 'partner reads cycle days: tracking on and share on');
select is(
  (select flow from public.cycle_days where date = '2026-12-01'),
  'heavy', 'partner reads the owner''s values'
);

-- ---- bob: write attempts on alice's data all fail -----------------------------
select throws_ok(
  $$ insert into public.cycle_days (user_id, date, flow)
     values ('aaaaaaaa-0000-0000-0000-000000000001', '2026-12-10', 'heavy') $$,
  '42501', null, 'partner cannot insert a cycle day for the owner'
);
select is(
  tests.affected($$ update public.cycle_days set notes = 'hacked' where user_id = 'aaaaaaaa-0000-0000-0000-000000000001' $$),
  0::bigint, 'partner update of owner cycle days affects 0 rows'
);
select is(
  tests.affected($$ delete from public.cycle_days where user_id = 'aaaaaaaa-0000-0000-0000-000000000001' $$),
  0::bigint, 'partner delete of owner cycle days affects 0 rows'
);
select is(
  tests.affected($$ update public.profiles set share_cycle = false where id = 'aaaaaaaa-0000-0000-0000-000000000001' $$),
  0::bigint, 'partner cannot update the owner profile'
);
select is(
  (select count(*) from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  0::bigint, 'partner cannot select the owner profile row'
);
select lives_ok(
  $$ insert into public.cycle_days (date, flow) values ('2026-12-01', 'light') $$,
  'partner can still write their own row for the same date (uniqueness is per user)'
);

reset role;
select is(
  (select string_agg(coalesce(notes, '-'), ',' order by date) from public.cycle_days
   where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  'day 1,updated', 'owner data unchanged after partner write attempts'
);
select is(
  (select share_cycle from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  true, 'owner profile unchanged after partner write attempt'
);

-- ---- carol: stranger ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*) from public.cycle_days), 0::bigint, 'a stranger sees no cycle days');
select ok(not public.can_read_cycle('aaaaaaaa-0000-0000-0000-000000000001'), 'can_read_cycle is false for a stranger');
select is(
  tests.affected($$ update public.cycle_days set notes = 'x' $$),
  0::bigint, 'a stranger cannot update cycle days'
);

-- ---- anon -----------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*) from public.cycle_days), 0::bigint, 'anon sees no cycle days');

-- ---- unlink -------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.unlink() $$, 'owner unlinks');

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select is(
  (select count(*) from public.cycle_days where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  0::bigint, 'former partner sees nothing after unlink'
);
select is((select count(*) from public.cycle_days), 1::bigint, 'former partner still sees their own row');
select ok(not public.can_read_cycle('aaaaaaaa-0000-0000-0000-000000000001'), 'can_read_cycle is false after unlink');

reset role;
select * from finish();
rollback;
