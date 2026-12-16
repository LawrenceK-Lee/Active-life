-- Test helpers, installed into a `tests` schema of the LOCAL database only.
-- This file runs first (files run in name order) and commits, so the other
-- test files can use the helpers inside their own rolled-back transactions.
--
-- Roles are simulated in the tests themselves with
--   set local role authenticated;
--   set local request.jwt.claims to '{"sub":"<uuid>","role":"authenticated"}';
-- and `reset role;` to return to postgres.

create extension if not exists pgtap with schema extensions;

create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

-- Create an auth user with a fixed id (the on_auth_user_created trigger makes
-- the profile row) and, optionally, give it a username.
create or replace function tests.create_user(user_id uuid, username text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values (
    user_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    coalesce(username, user_id::text) || '@test.local', '',
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );
  if username is not null then
    update public.profiles set username = create_user.username where id = user_id;
  end if;
  return user_id;
end;
$$;

-- Make two users active partners directly (bypassing the RPCs).
create or replace function tests.link(a uuid, b uuid)
returns uuid
language sql
security definer
set search_path = ''
as $$
  insert into public.partner_links (inviter_id, invitee_id, status, accepted_at)
  values (a, b, 'active', now())
  returning id;
$$;

-- Run a write statement as the CURRENT role (RLS applies) and return the
-- number of rows it affected.
create or replace function tests.affected(sql text)
returns bigint
language plpgsql
as $$
declare
  n bigint;
begin
  execute sql;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function tests.create_user(uuid, text) from public, anon, authenticated;
revoke execute on function tests.link(uuid, uuid) from public, anon, authenticated;
grant execute on function tests.affected(text) to anon, authenticated;

begin;
select plan(3);
select has_function('tests', 'create_user', array['uuid', 'text'], 'tests.create_user exists');
select has_function('tests', 'link', array['uuid', 'uuid'], 'tests.link exists');
select has_function('tests', 'affected', array['text'], 'tests.affected exists');
select * from finish();
rollback;
