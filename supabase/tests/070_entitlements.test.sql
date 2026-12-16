-- Pro entitlements: RLS, has_pro(), access codes, and owner-only comp grants.
begin;
select plan(24);

select has_table('public', 'entitlements', 'entitlements table exists');
select tests.create_user('aaaaaaaa-0000-0000-0000-000000000001', 'alice');
select tests.create_user('bbbbbbbb-0000-0000-0000-000000000002', 'bob');
select tests.create_user('cccccccc-0000-0000-0000-000000000003', 'cara');

-- As postgres (the owner in the SQL editor).
insert into public.access_codes (code, note, max_uses, grant_days) values
  ('FRIENDS-2027', 'friends', 2, 30),
  ('FOREVER-CODE', 'no end', null, null);
insert into public.access_codes (code, expires_at) values ('OLD-CODE-01', now() - interval '1 day');

select throws_ok(
  $$ insert into public.access_codes (code) values ('lower-case') $$,
  '23514', null, 'codes are upper-case letters, digits and dashes'
);

select isnt(public.grant_comp_access('bob', null, 'family'), null, 'owner grants bob comp access');
select throws_ok(
  $$ select public.grant_comp_access('nobody') $$, 'P0002', null, 'unknown usernames are refused'
);

-- Alice: no Pro yet.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select is(public.has_pro(), false, 'alice has no Pro');
select is((select count(*) from public.entitlements)::int, 0, 'alice sees no entitlements, not bob''s');
select throws_ok(
  $$ select * from public.access_codes $$, '42501', null, 'clients cannot read access codes'
);
select throws_ok(
  $$ insert into public.entitlements (user_id, source) values ('aaaaaaaa-0000-0000-0000-000000000001', 'comp') $$,
  '42501', null, 'clients cannot grant themselves Pro'
);
select throws_ok(
  $$ select public.grant_comp_access('alice') $$, '42501', null, 'clients cannot call grant_comp_access'
);
select throws_ok(
  $$ select public.redeem_access_code('NOPE-NOPE') $$, 'P0001', 'That code isn''t valid.', 'unknown code'
);
select throws_ok(
  $$ select public.redeem_access_code('OLD-CODE-01') $$, 'P0001', 'That code isn''t valid.', 'expired code'
);
-- Materialized so the (volatile) redemption runs once, not once per side of BETWEEN.
with r as materialized (select public.redeem_access_code(' friends-2027 ') as ends)
select ok(
  (select ends between now() + interval '29 days' and now() + interval '31 days' from r),
  'redeeming is case- and space-insensitive and gives grant_days of Pro'
);
select is(public.has_pro(), true, 'alice has Pro after redeeming');
select is(
  (select source || ':' || note from public.entitlements),
  'code:code FRIENDS-2027',
  'alice reads her own code entitlement'
);
select throws_ok(
  $$ select public.redeem_access_code('FRIENDS-2027') $$, 'P0001', 'You''ve already used that code.',
  'a code works once per user'
);

-- Bob: comp grant from the owner.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select is(public.has_pro(), true, 'bob has Pro from the comp grant');
select isnt(public.redeem_access_code('FRIENDS-2027'), null, 'bob redeems the second and last use');

reset role;
select is((select uses from public.access_codes where code = 'FRIENDS-2027'), 2, 'uses counted');

set local role authenticated;
set local request.jwt.claims to '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok(
  $$ select public.redeem_access_code('FRIENDS-2027') $$, 'P0001', 'That code has been used up.',
  'max_uses is enforced'
);
select is(public.redeem_access_code('FOREVER-CODE'), null::timestamptz, 'a code without grant_days never ends');
select is(public.has_pro(), true, 'cara has Pro');

reset role;
select is(public.revoke_comp_access('cara'), 1, 'owner revokes cara''s complimentary access');
set local role authenticated;
set local request.jwt.claims to '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is(public.has_pro(), false, 'revoked access no longer counts');

-- Anonymous callers get nothing.
set local role anon;
select throws_ok($$ select public.has_pro() $$, '42501', null, 'anon cannot call has_pro');

select * from finish();
rollback;
