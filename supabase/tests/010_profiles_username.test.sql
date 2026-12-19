-- Profiles + username: format, case-insensitive uniqueness, RPCs, profile RLS.
begin;
select plan(26);

-- alice ...01, bob ...02 (no usernames yet)
select tests.create_user('aaaaaaaa-0000-0000-0000-000000000001');
select tests.create_user('bbbbbbbb-0000-0000-0000-000000000002');

select is(
  (select count(*) from public.profiles
   where id in ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002')
     and username is null),
  2::bigint,
  'auth.users insert creates a profile with a null username'
);

select is(
  (select row(cycle_tracking, show_partner_cycle, share_cycle, share_recipes, theme_id, theme_mode, show_macros)::text
   from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  row(false, true, false, false, 'sage', 'system', false)::text,
  'profile defaults match the spec'
);

-- ---- as alice -------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select ok(public.username_available('Alice_1'), 'free username is available');
select is(public.set_username('  Alice_1 '), 'alice_1', 'set_username trims, lowercases and returns the stored name');
select is(
  (select username::text from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  'alice_1',
  'username is stored lowercase'
);
select ok(public.username_available('ALICE_1'), 'own current username counts as available to self');
select is(public.set_username('alice.one'), 'alice.one', 'a user can change their username');
select is(public.set_username('alice_1'), 'alice_1', 'and change it back');

-- format checks via the availability RPC
select ok(not public.username_available('ab'), 'too short is unavailable');
select ok(not public.username_available(repeat('a', 21)), 'too long is unavailable');
select ok(not public.username_available('bad name'), 'space is unavailable');
select ok(not public.username_available('bad-name'), 'hyphen is unavailable');
select ok(not public.username_available(null), 'null is unavailable');
select ok(public.username_available('Valid.Name_9'), 'mixed case with . and _ is available (checked lowercase)');

select throws_ok(
  $$ select public.set_username('no way!') $$,
  '22023', null, 'set_username rejects an invalid format'
);

-- direct profile writes by the owner
select is(
  tests.affected($$ update public.profiles set username = 'MiXeD.Case' where id = 'aaaaaaaa-0000-0000-0000-000000000001' $$),
  1::bigint, 'owner can update own profile'
);
select is(
  (select username::text from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  'mixed.case', 'direct writes are lowercased by the trigger'
);
select throws_ok(
  $$ update public.profiles set username = 'x!' where id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  '23514', null, 'check constraint rejects an invalid username on direct update'
);
select is(public.set_username('alice_1'), 'alice_1', 'restore alice_1');

select is((select count(*) from public.profiles), 1::bigint, 'a user sees only their own profile');
select throws_ok(
  $$ insert into public.profiles (id) values ('cccccccc-0000-0000-0000-000000000003') $$,
  '42501', null, 'clients cannot insert profiles'
);
select is(
  tests.affected($$ delete from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001' $$),
  0::bigint, 'clients cannot delete profiles'
);

-- ---- as bob ---------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';

select ok(not public.username_available('ALICE_1'), 'a taken username is unavailable regardless of case');
select throws_ok(
  $$ select public.set_username('Alice_1') $$,
  '23505', null, 'set_username rejects a taken name (case-insensitive)'
);
select throws_ok(
  $$ update public.profiles set username = 'ALICE_1' where id = 'bbbbbbbb-0000-0000-0000-000000000002' $$,
  '23505', null, 'unique constraint is case-insensitive on direct update'
);

-- ---- anon -----------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select public.username_available('someone') $$,
  '42501', null, 'anon cannot call username_available'
);

reset role;
select * from finish();
rollback;
