-- partner_links, sharing helpers, partner RPCs.
-- See docs/SPEC.md §5 and §9 flow 5.
--
-- Rules:
--   * A user is in at most one link whose status is pending or active, either as
--     inviter or invitee (enforced by a trigger across both columns, plus partial
--     unique indexes per column).
--   * Clients never write this table directly; all changes go through RPCs.
--   * Pending invites expire after 7 days (expires_at). Expired pending links are
--     revoked lazily by the trigger and ignored by the RPCs.

-- Internal helpers live in `private`, which the API does not expose.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- 8 chars, uppercase, no ambiguous characters (no 0/O, 1/I/L).
create or replace function private.generate_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(8);
  code text := '';
begin
  for i in 0..7 loop
    code := code || substr(alphabet, (get_byte(bytes, i) % length(alphabet)) + 1, 1);
  end loop;
  return code;
end;
$$;

create table public.partner_links (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references auth.users (id) on delete cascade,
  -- Null until accepted, or set up front when invited by username.
  invitee_id uuid references auth.users (id) on delete cascade,
  invite_code text not null unique default private.generate_invite_code()
    check (invite_code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$'),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'declined', 'revoked')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint partner_links_not_self check (invitee_id is null or invitee_id <> inviter_id),
  constraint partner_links_active_complete check (
    status <> 'active' or (invitee_id is not null and accepted_at is not null)
  )
);

create index partner_links_inviter_id_idx on public.partner_links (inviter_id);
create index partner_links_invitee_id_idx on public.partner_links (invitee_id);
create unique index partner_links_one_open_per_inviter
  on public.partner_links (inviter_id) where status in ('pending', 'active');
create unique index partner_links_one_open_per_invitee
  on public.partner_links (invitee_id) where status in ('pending', 'active');

create trigger partner_links_set_updated_at
  before update on public.partner_links
  for each row execute function public.set_updated_at();

-- Cross-column rule: neither user of a pending/active link may be in another
-- pending/active link, as inviter or invitee.
create or replace function public.enforce_single_partner_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid;
begin
  if new.status not in ('pending', 'active') then
    return new;
  end if;

  -- Serialise concurrent link changes for the same users (sorted to avoid deadlock).
  for u in
    select x from unnest(array[new.inviter_id, new.invitee_id]) as t(x)
    where x is not null order by x
  loop
    perform pg_advisory_xact_lock(hashtextextended('partner_link:' || u::text, 0));
  end loop;

  -- Lazily retire expired pending links of these users so they don't block.
  update public.partner_links l
     set status = 'revoked'
   where l.status = 'pending'
     and l.expires_at <= now()
     and l.id <> new.id
     and (l.inviter_id in (new.inviter_id, new.invitee_id)
          or l.invitee_id in (new.inviter_id, new.invitee_id));

  if exists (
    select 1 from public.partner_links l
    where l.id <> new.id
      and l.status in ('pending', 'active')
      and (l.inviter_id = new.inviter_id or l.invitee_id = new.inviter_id)
  ) then
    raise exception 'User already has a pending or active partner link'
      using errcode = '23505', constraint = 'partner_links_one_open_per_user';
  end if;

  if new.invitee_id is not null and exists (
    select 1 from public.partner_links l
    where l.id <> new.id
      and l.status in ('pending', 'active')
      and (l.inviter_id = new.invitee_id or l.invitee_id = new.invitee_id)
  ) then
    raise exception 'User already has a pending or active partner link'
      using errcode = '23505', constraint = 'partner_links_one_open_per_user';
  end if;

  return new;
end;
$$;

create trigger partner_links_single_open_link
  before insert or update of status, inviter_id, invitee_id on public.partner_links
  for each row execute function public.enforce_single_partner_link();

-- RLS: participants may read their links. No direct writes (RPC only).
alter table public.partner_links enable row level security;

create policy partner_links_select_participant on public.partner_links
  for select to authenticated
  using ((select auth.uid()) in (inviter_id, invitee_id));

-- ---------------------------------------------------------------------------
-- Sharing helpers (used by RLS policies)
-- ---------------------------------------------------------------------------

-- The user's active partner, or null. Not callable by clients (it would reveal
-- who is linked to whom); RLS helpers call it as definer.
create or replace function public.active_partner_of(uid uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case when l.inviter_id = uid then l.invitee_id else l.inviter_id end
  from public.partner_links l
  where l.status = 'active'
    and (l.inviter_id = uid or l.invitee_id = uid)
  limit 1;
$$;

-- May the caller read `owner`'s cycle data? Owner always; the active partner
-- only while owner has share_cycle AND cycle_tracking on (SPEC §9a).
create or replace function public.can_read_cycle(owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select owner is not null and auth.uid() is not null and (
    owner = auth.uid()
    or (
      coalesce(owner = public.active_partner_of(auth.uid()), false)
      and exists (
        select 1 from public.profiles p
        where p.id = owner and p.share_cycle and p.cycle_tracking
      )
    )
  );
$$;

-- May the caller read `owner`'s recipes? Owner always; the active partner only
-- while owner has share_recipes on.
create or replace function public.can_read_recipes(owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select owner is not null and auth.uid() is not null and (
    owner = auth.uid()
    or (
      coalesce(owner = public.active_partner_of(auth.uid()), false)
      and exists (
        select 1 from public.profiles p
        where p.id = owner and p.share_recipes
      )
    )
  );
$$;

revoke execute on function public.active_partner_of(uuid) from public, anon, authenticated;
revoke execute on function public.can_read_cycle(uuid) from public, anon;
revoke execute on function public.can_read_recipes(uuid) from public, anon;
grant execute on function public.can_read_cycle(uuid) to authenticated;
grant execute on function public.can_read_recipes(uuid) to authenticated;
revoke execute on function private.generate_invite_code() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Partner RPCs. Errors:
--   42501 not authenticated · 22023 self-invite · P0002 unknown user / invalid
--   or expired invite · 55000 already linked (either side)
-- ---------------------------------------------------------------------------

-- Internal: true if `uid` is in a pending/active link other than `except_id`
-- (expired pending links don't count).
create or replace function private.has_open_partner_link(uid uuid, except_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.partner_links l
    where (l.inviter_id = uid or l.invitee_id = uid)
      and (except_id is null or l.id <> except_id)
      and (l.status = 'active' or (l.status = 'pending' and l.expires_at > now()))
  );
$$;
revoke execute on function private.has_open_partner_link(uuid, uuid) from public, anon, authenticated;

-- Internal: revoke the caller's own outgoing, unaddressed code invites.
create or replace function private.revoke_own_code_invites(uid uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.partner_links
     set status = 'revoked'
   where inviter_id = uid and invitee_id is null and status = 'pending';
$$;
revoke execute on function private.revoke_own_code_invites(uuid) from public, anon, authenticated;

-- Returns the caller's pending code (creating one if needed).
create or replace function public.create_invite()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  code text;
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select l.invite_code into code
  from public.partner_links l
  where l.inviter_id = uid and l.invitee_id is null
    and l.status = 'pending' and l.expires_at > now()
  limit 1;
  if found then
    return code;
  end if;

  -- Expired code invites of the caller are retired before making a new one.
  perform private.revoke_own_code_invites(uid);

  if private.has_open_partner_link(uid) then
    raise exception 'You already have a partner or a pending invite' using errcode = '55000';
  end if;

  loop
    code := private.generate_invite_code();
    exit when not exists (select 1 from public.partner_links where invite_code = code);
  end loop;

  insert into public.partner_links (inviter_id, invite_code) values (uid, code);
  return code;
end;
$$;

-- Invite a user by username. Returns the new link id.
create or replace function public.invite_by_username(name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  target uuid;
  link_id uuid;
  code text;
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select p.id into target
  from public.profiles p
  where p.username operator(extensions.=) lower(btrim(name))::extensions.citext;

  if target is null then
    raise exception 'No user with that username' using errcode = 'P0002';
  end if;
  if target = uid then
    raise exception 'You cannot invite yourself' using errcode = '22023';
  end if;

  -- An unaddressed code invite of the caller is replaced by this one.
  perform private.revoke_own_code_invites(uid);

  if private.has_open_partner_link(uid) then
    raise exception 'You already have a partner or a pending invite' using errcode = '55000';
  end if;
  if private.has_open_partner_link(target) then
    raise exception 'That user already has a partner or a pending invite' using errcode = '55000';
  end if;

  loop
    code := private.generate_invite_code();
    exit when not exists (select 1 from public.partner_links where invite_code = code);
  end loop;

  insert into public.partner_links (inviter_id, invitee_id, invite_code)
  values (uid, target, code)
  returning id into link_id;
  return link_id;
end;
$$;

-- Internal: activate a locked pending link for the caller.
create or replace function private.activate_partner_link(link public.partner_links, uid uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if link.inviter_id = uid then
    raise exception 'You cannot accept your own invite' using errcode = '22023';
  end if;

  perform private.revoke_own_code_invites(uid);

  if private.has_open_partner_link(uid, link.id) then
    raise exception 'You already have a partner or a pending invite' using errcode = '55000';
  end if;
  if private.has_open_partner_link(link.inviter_id, link.id) then
    raise exception 'That user already has a partner or a pending invite' using errcode = '55000';
  end if;

  update public.partner_links
     set status = 'active', invitee_id = uid, accepted_at = now()
   where id = link.id;
  return link.id;
end;
$$;
revoke execute on function private.activate_partner_link(public.partner_links, uuid)
  from public, anon, authenticated;

-- Accept an invite by code. Returns the link id.
create or replace function public.accept_invite(code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  link public.partner_links;
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select * into link
  from public.partner_links l
  where l.invite_code = upper(btrim(code))
  for update;

  if not found
     or link.status <> 'pending'
     or link.expires_at <= now()
     or (link.invitee_id is not null and link.invitee_id <> uid) then
    if found and link.inviter_id = uid then
      raise exception 'You cannot accept your own invite' using errcode = '22023';
    end if;
    raise exception 'Invite code is invalid or has expired' using errcode = 'P0002';
  end if;

  return private.activate_partner_link(link, uid);
end;
$$;

-- Accept a username invite addressed to the caller. Returns the link id.
create or replace function public.accept_invite_from(link_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  link public.partner_links;
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select * into link
  from public.partner_links l
  where l.id = link_id
  for update;

  if found and link.inviter_id = uid then
    raise exception 'You cannot accept your own invite' using errcode = '22023';
  end if;
  if not found
     or link.invitee_id is distinct from uid
     or link.status <> 'pending'
     or link.expires_at <= now() then
    raise exception 'Invite not found or has expired' using errcode = 'P0002';
  end if;

  return private.activate_partner_link(link, uid);
end;
$$;

-- Decline an invite addressed to the caller (-> declined), or cancel one the
-- caller sent (-> revoked). Pending links only.
create or replace function public.decline_invite(link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  update public.partner_links l
     set status = case when l.invitee_id = uid then 'declined' else 'revoked' end
   where l.id = link_id
     and l.status = 'pending'
     and uid in (l.inviter_id, l.invitee_id);

  if not found then
    raise exception 'Invite not found' using errcode = 'P0002';
  end if;
end;
$$;

-- End the caller's active partnership (-> revoked). No-op if there is none.
create or replace function public.unlink()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  update public.partner_links l
     set status = 'revoked'
   where l.status = 'active'
     and uid in (l.inviter_id, l.invitee_id);
end;
$$;

-- The only way to read anything from the partner's profile.
create or replace function public.get_partner()
returns table (
  id uuid,
  username text,
  display_name text,
  cycle_tracking boolean,
  share_cycle boolean,
  share_recipes boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  return query
  select p.id, p.username::text, p.display_name, p.cycle_tracking, p.share_cycle, p.share_recipes
  from public.profiles p
  where p.id = public.active_partner_of(uid);
end;
$$;

-- The caller's open (non-expired pending) invites, both directions, with the
-- other user's username so an invitee can see who invited them.
create or replace function public.pending_invites()
returns table (
  link_id uuid,
  direction text,
  other_username text,
  invite_code text,
  created_at timestamptz,
  expires_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  return query
  select
    l.id,
    case when l.inviter_id = uid then 'outgoing' else 'incoming' end,
    p.username::text,
    case when l.inviter_id = uid then l.invite_code else null end,
    l.created_at,
    l.expires_at
  from public.partner_links l
  left join public.profiles p
    on p.id = case when l.inviter_id = uid then l.invitee_id else l.inviter_id end
  where l.status = 'pending'
    and l.expires_at > now()
    and uid in (l.inviter_id, l.invitee_id)
  order by l.created_at desc;
end;
$$;

revoke execute on function public.create_invite() from public, anon;
revoke execute on function public.invite_by_username(text) from public, anon;
revoke execute on function public.accept_invite(text) from public, anon;
revoke execute on function public.accept_invite_from(uuid) from public, anon;
revoke execute on function public.decline_invite(uuid) from public, anon;
revoke execute on function public.unlink() from public, anon;
revoke execute on function public.get_partner() from public, anon;
revoke execute on function public.pending_invites() from public, anon;
grant execute on function public.create_invite() to authenticated;
grant execute on function public.invite_by_username(text) to authenticated;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.accept_invite_from(uuid) to authenticated;
grant execute on function public.decline_invite(uuid) to authenticated;
grant execute on function public.unlink() to authenticated;
grant execute on function public.get_partner() to authenticated;
grant execute on function public.pending_invites() to authenticated;
