-- Extensions, shared trigger helpers, profiles, username RPCs.
-- See docs/SPEC.md §5.

create extension if not exists citext with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Shared: keep updated_at current on every UPDATE.
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user, created by a trigger on auth.users.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- Nullable until the user picks one. Always stored lowercase (see trigger).
  -- The ::text casts make the regex case-sensitive (citext's ~ is not).
  username extensions.citext unique
    constraint profiles_username_format check (
      char_length(username::text) between 3 and 20
      and username::text ~ '^[a-z0-9_.]+$'
    ),
  display_name text check (display_name is null or char_length(display_name) <= 60),
  country char(2) check (country is null or country ~ '^[A-Z]{2}$'),
  cycle_tracking boolean not null default false,
  show_partner_cycle boolean not null default true,
  share_cycle boolean not null default false,
  share_recipes boolean not null default false,
  diet_flags text[] not null default '{}',
  goal text check (goal in ('lose', 'maintain', 'gain')),
  activity_level text check (activity_level in ('sedentary', 'light', 'moderate', 'active', 'very_active')),
  height_cm numeric check (height_cm is null or height_cm > 0),
  weight_kg numeric check (weight_kg is null or weight_kg > 0),
  birth_year int check (birth_year is null or birth_year between 1900 and 2100),
  training_days_per_week int check (training_days_per_week between 0 and 7),
  theme_id text not null default 'sage',
  theme_mode text not null default 'system' check (theme_mode in ('light', 'dark', 'system')),
  show_macros boolean not null default true,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'One row per auth user. Partners never read this table directly: use get_partner().';

-- Lowercase (and trim) the username on every write.
create or replace function public.normalize_profile_username()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.username is not null then
    new.username := lower(btrim(new.username::text));
  end if;
  return new;
end;
$$;

create trigger profiles_normalize_username
  before insert or update of username on public.profiles
  for each row execute function public.normalize_profile_username();

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create the profile row when an auth user is created.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- RLS: owner may read and update their own row. No client insert/delete.
alter table public.profiles enable row level security;

create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Username RPCs
-- ---------------------------------------------------------------------------

-- True when `name` is a valid username nobody else holds (case-insensitive).
-- Returns true for the caller's own current username. False on invalid format.
create or replace function public.username_available(name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  n text := lower(btrim(name));
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if n is null or char_length(n) not between 3 and 20 or n !~ '^[a-z0-9_.]+$' then
    return false;
  end if;

  return not exists (
    select 1
    from public.profiles p
    where p.username operator(extensions.=) n::extensions.citext
      and p.id <> uid
  );
end;
$$;

-- Set or change the caller's username. Returns the stored (lowercase) value.
-- Errors: 22023 invalid format, 23505 taken.
create or replace function public.set_username(name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  n text := lower(btrim(name));
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if n is null or char_length(n) not between 3 and 20 or n !~ '^[a-z0-9_.]+$' then
    raise exception 'Username must be 3-20 characters: lowercase letters, digits, _ or .'
      using errcode = '22023';
  end if;

  if exists (
    select 1 from public.profiles p
    where p.username operator(extensions.=) n::extensions.citext and p.id <> uid
  ) then
    raise exception 'Username "%" is already taken', n using errcode = '23505';
  end if;

  begin
    insert into public.profiles (id, username) values (uid, n)
    on conflict (id) do update set username = excluded.username;
  exception when unique_violation then
    raise exception 'Username "%" is already taken', n using errcode = '23505';
  end;

  return n;
end;
$$;

revoke execute on function public.username_available(text) from public, anon;
revoke execute on function public.set_username(text) from public, anon;
grant execute on function public.username_available(text) to authenticated;
grant execute on function public.set_username(text) to authenticated;
