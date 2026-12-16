-- Partner links: invite-code flow end to end, invite by username, decline,
-- unlink, one-open-link rule, no direct client writes.
begin;
select plan(38);

select tests.create_user('aaaaaaaa-0000-0000-0000-000000000001', 'alice');
select tests.create_user('bbbbbbbb-0000-0000-0000-000000000002', 'bob');
select tests.create_user('cccccccc-0000-0000-0000-000000000003', 'carol');
select tests.create_user('dddddddd-0000-0000-0000-000000000004', 'dave');

-- ---- alice creates a code ---------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

create temporary table _code on commit drop as select public.create_invite() as code;
grant select on _code to authenticated;

select matches(
  (select code from _code), '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$',
  'invite code is 8 uppercase chars without ambiguous characters'
);
select is(public.create_invite(), (select code from _code), 'create_invite returns the existing pending code');
select is((select count(*) from public.partner_links), 1::bigint, 'inviter can see their link');
select is(
  (select direction || ':' || coalesce(other_username, '-') from public.pending_invites()),
  'outgoing:-', 'pending_invites lists the outgoing code invite'
);
select throws_ok(
  $$ select public.accept_invite((select code from _code)) $$,
  '22023', null, 'cannot accept your own invite'
);

-- no direct writes
select throws_ok(
  $$ insert into public.partner_links (inviter_id) values ('aaaaaaaa-0000-0000-0000-000000000001') $$,
  '42501', null, 'clients cannot insert partner_links'
);
select is(
  tests.affected($$ update public.partner_links set status = 'active' $$),
  0::bigint, 'clients cannot update partner_links'
);
select is(
  tests.affected($$ delete from public.partner_links $$),
  0::bigint, 'clients cannot delete partner_links'
);

-- ---- carol: stranger --------------------------------------------------------
set local request.jwt.claims to '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*) from public.partner_links), 0::bigint, 'a stranger sees no links');
select throws_ok(
  $$ select public.accept_invite('ZZZZZZZZ') $$,
  'P0002', null, 'unknown code is rejected'
);

-- ---- bob accepts with a lowercased, padded code -----------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select isnt(
  public.accept_invite(' ' || lower((select code from _code)) || ' '),
  null, 'invitee accepts the code (case-insensitive, trimmed)'
);
select is(
  (select row(status, invitee_id, accepted_at is not null)::text from public.partner_links),
  row('active', 'bbbbbbbb-0000-0000-0000-000000000002'::uuid, true)::text,
  'link is active with invitee_id and accepted_at set'
);
select is(
  (select row(username, display_name, cycle_tracking, share_cycle, share_recipes)::text from public.get_partner()),
  row('alice', null::text, false, false, false)::text,
  'get_partner returns the partner''s public fields'
);
select is((select count(*) from public.profiles), 1::bigint, 'partner still cannot read the other profile row');
select throws_ok(
  $$ select public.accept_invite((select code from _code)) $$,
  'P0002', null, 'a used code cannot be accepted again'
);

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select username from public.get_partner()), 'bob', 'get_partner works for the inviter too');

-- ---- one open link per user -------------------------------------------------
select throws_ok(
  $$ select public.create_invite() $$,
  '55000', null, 'a linked user cannot create another invite'
);
select throws_ok(
  $$ select public.invite_by_username('carol') $$,
  '55000', null, 'a linked user cannot invite by username'
);

set local request.jwt.claims to '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*) from public.get_partner()), 0::bigint, 'a stranger has no partner');
select throws_ok(
  $$ select public.invite_by_username('ALICE') $$,
  '55000', null, 'cannot invite a user who is already linked'
);
select throws_ok(
  $$ select public.invite_by_username('nobody_here') $$,
  'P0002', null, 'unknown username is rejected'
);
select throws_ok(
  $$ select public.invite_by_username('carol') $$,
  '22023', null, 'cannot invite yourself'
);

reset role;
select throws_ok(
  $$ insert into public.partner_links (inviter_id, invitee_id)
     values ('cccccccc-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000002') $$,
  '23505', null, 'trigger rejects a second open link for the invitee side (even as postgres)'
);
select throws_ok(
  $$ insert into public.partner_links (inviter_id, invitee_id)
     values ('bbbbbbbb-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000003') $$,
  '23505', null, 'trigger rejects a second open link where the linked user is inviter'
);
select throws_ok(
  $$ insert into public.partner_links (inviter_id, invitee_id)
     values ('cccccccc-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001') $$,
  '23505', null, 'trigger rejects a link to a user who is inviter of an active link'
);

-- An expired code from carol: cannot be accepted, and does not block carol.
insert into public.partner_links (inviter_id, invite_code, created_at, expires_at)
values ('cccccccc-0000-0000-0000-000000000003', 'EXPRDXYZ', now() - interval '8 days', now() - interval '1 day');

set local role authenticated;
set local request.jwt.claims to '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
select throws_ok(
  $$ select public.accept_invite('EXPRDXYZ') $$,
  'P0002', null, 'expired code is rejected'
);

-- ---- invite by username + accept_invite_from --------------------------------
set local request.jwt.claims to '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
create temporary table _link on commit drop as select public.invite_by_username('Dave') as id;
grant select on _link to authenticated;
select isnt((select id from _link), null, 'invite_by_username creates a pending link (expired invite does not block)');

set local request.jwt.claims to '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
select is(
  (select direction || ':' || other_username from public.pending_invites()),
  'incoming:carol', 'invitee sees who invited them'
);
select throws_ok(
  $$ select public.create_invite() $$,
  '55000', null, 'a user with a pending incoming invite cannot create another'
);

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.accept_invite_from((select id from _link)) $$,
  'P0002', null, 'only the addressed invitee can accept_invite_from'
);

set local request.jwt.claims to '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
select is(public.accept_invite_from((select id from _link)), (select id from _link), 'invitee accepts by link id');
select is((select username from public.get_partner()), 'carol', 'carol and dave are partners');

-- ---- unlink + decline -------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select lives_ok($$ select public.unlink() $$, 'partner can unlink');
select is((select count(*) from public.get_partner()), 0::bigint, 'no partner after unlink');

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.get_partner()), 0::bigint, 'the other side has no partner after unlink');
select is(
  (select status from public.partner_links where invitee_id = 'bbbbbbbb-0000-0000-0000-000000000002'),
  'revoked', 'unlinked link is revoked'
);

create temporary table _link2 on commit drop as select public.invite_by_username('bob') as id;
grant select on _link2 to authenticated;

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select lives_ok($$ select public.decline_invite((select id from _link2)) $$, 'invitee can decline');
select is(
  (select status from public.partner_links where id = (select id from _link2)),
  'declined', 'declined invite has status declined'
);

reset role;
select * from finish();
rollback;
