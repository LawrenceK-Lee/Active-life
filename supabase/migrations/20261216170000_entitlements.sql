-- Active Life Pro access (docs/MONETIZATION.md).
--
-- A user has Pro while they hold any live entitlement row:
--   store: a paid subscription, written by a store webhook (e.g. RevenueCat) with the service role.
--   comp:  complimentary access the owner grants by username (grant_comp_access, SQL editor only).
--   code:  complimentary access a user redeems with an access code the owner hands out.
-- Clients can read their own rows and redeem codes; nothing else is writable from the app.

create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null check (source in ('store', 'comp', 'code')),
  -- Free text for the owner: "beta tester", "family", the store product id…
  note text check (char_length(note) <= 200),
  starts_at timestamptz not null default now(),
  -- Null: no end date.
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint entitlements_window check (expires_at is null or expires_at > starts_at)
);

create index entitlements_user_idx on public.entitlements (user_id);

alter table public.entitlements enable row level security;

create policy "entitlements: owner reads own"
  on public.entitlements for select
  to authenticated
  using (user_id = (select auth.uid()));

-- No insert/update/delete policies: only the service role and the functions below write.
revoke insert, update, delete on public.entitlements from anon, authenticated;

create table public.access_codes (
  -- Upper-case letters, digits and dashes. Use long random codes (10+ characters).
  code text primary key check (code ~ '^[A-Z0-9-]{6,32}$'),
  note text check (char_length(note) <= 200),
  -- Null: unlimited redemptions.
  max_uses integer check (max_uses > 0),
  uses integer not null default 0 check (uses >= 0),
  -- Days of Pro each redemption gives. Null: no end date.
  grant_days integer check (grant_days > 0),
  -- The code itself stops working after this. Null: never.
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.access_code_redemptions (
  code text not null references public.access_codes (code) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  primary key (code, user_id)
);

-- RLS on with no policies: codes and redemptions are invisible to clients.
alter table public.access_codes enable row level security;
alter table public.access_code_redemptions enable row level security;
revoke all on public.access_codes, public.access_code_redemptions from anon, authenticated;

-- True when the signed-in user has Pro now. Used by the app and by Edge Functions (as the user).
create function public.has_pro()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.entitlements e
    where e.user_id = (select auth.uid())
      and e.revoked_at is null
      and e.starts_at <= now()
      and (e.expires_at is null or e.expires_at > now())
  );
$$;

revoke execute on function public.has_pro() from public, anon;
grant execute on function public.has_pro() to authenticated;

-- Redeem an access code for the signed-in user. Returns the new entitlement's end (null: none).
create function public.redeem_access_code(p_code text)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  normalised text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
  c public.access_codes%rowtype;
  ends timestamptz;
begin
  if uid is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;

  select * into c from public.access_codes where code = normalised for update;
  if not found or (c.expires_at is not null and c.expires_at <= now()) then
    raise exception 'That code isn''t valid.' using errcode = 'P0001', hint = 'invalid_code';
  end if;
  if exists (
    select 1 from public.access_code_redemptions r where r.code = normalised and r.user_id = uid
  ) then
    raise exception 'You''ve already used that code.' using errcode = 'P0001', hint = 'already_redeemed';
  end if;
  if c.max_uses is not null and c.uses >= c.max_uses then
    raise exception 'That code has been used up.' using errcode = 'P0001', hint = 'used_up';
  end if;

  ends := case when c.grant_days is null then null else now() + make_interval(days => c.grant_days) end;
  insert into public.access_code_redemptions (code, user_id) values (normalised, uid);
  update public.access_codes set uses = uses + 1 where code = normalised;
  insert into public.entitlements (user_id, source, note, expires_at)
  values (uid, 'code', 'code ' || normalised, ends);
  return ends;
end;
$$;

revoke execute on function public.redeem_access_code(text) from public, anon;
grant execute on function public.redeem_access_code(text) to authenticated;

-- Owner-only: give someone Pro by username, optionally for a number of days.
--   select public.grant_comp_access('sam.cooks', null, 'family');
-- Callable from the SQL editor (postgres) or with the service role; never from the app.
create function public.grant_comp_access(
  p_username text,
  p_days integer default null,
  p_note text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid;
  new_id uuid;
begin
  select id into uid from public.profiles where username = p_username::extensions.citext;
  if uid is null then
    raise exception 'No user with username %', p_username using errcode = 'P0002';
  end if;
  if p_days is not null and p_days <= 0 then
    raise exception 'p_days must be positive or null' using errcode = '22023';
  end if;
  insert into public.entitlements (user_id, source, note, expires_at)
  values (
    uid,
    'comp',
    p_note,
    case when p_days is null then null else now() + make_interval(days => p_days) end
  )
  returning id into new_id;
  return new_id;
end;
$$;

-- Owner-only: end every complimentary grant (comp and code) a user holds. Store rows are left
-- alone: those follow the subscription.
create function public.revoke_comp_access(p_username text)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid;
  n integer;
begin
  select id into uid from public.profiles where username = p_username::extensions.citext;
  if uid is null then
    raise exception 'No user with username %', p_username using errcode = 'P0002';
  end if;
  update public.entitlements
  set revoked_at = now()
  where user_id = uid and source in ('comp', 'code') and revoked_at is null;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function public.grant_comp_access(text, integer, text) from public, anon, authenticated;
revoke execute on function public.revoke_comp_access(text) from public, anon, authenticated;
grant execute on function public.grant_comp_access(text, integer, text) to service_role;
grant execute on function public.revoke_comp_access(text) to service_role;
