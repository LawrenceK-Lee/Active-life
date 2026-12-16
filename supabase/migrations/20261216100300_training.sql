-- Training: exercises (seeded, read-only for clients), routines,
-- routine_exercises, workout_sessions, workout_sets. See docs/SPEC.md §5.

-- ---------------------------------------------------------------------------
-- exercises: seeded by the service role; readable by every authed user.
-- ---------------------------------------------------------------------------
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9_-]*$'),
  name text not null,
  primary_muscles text[] not null default '{}',
  secondary_muscles text[] not null default '{}',
  equipment text,
  level text check (level in ('beginner', 'intermediate', 'expert')),
  category text,
  mechanic text check (mechanic in ('compound', 'isolation')),
  force text check (force in ('push', 'pull', 'static')),
  instructions text[] not null default '{}',
  image_start text,
  image_end text,
  form_cues text[] not null default '{}',
  common_mistakes text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger exercises_set_updated_at
  before update on public.exercises
  for each row execute function public.set_updated_at();

alter table public.exercises enable row level security;

create policy exercises_select_authenticated on public.exercises
  for select to authenticated
  using (true);
-- No insert/update/delete policies: service role only.

-- ---------------------------------------------------------------------------
-- routines / routine_exercises
-- ---------------------------------------------------------------------------
create table public.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  source text not null default 'custom' check (source in ('custom', 'suggested')),
  day_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index routines_user_id_idx on public.routines (user_id);

create trigger routines_set_updated_at
  before update on public.routines
  for each row execute function public.set_updated_at();

create table public.routine_exercises (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.routines (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  -- SPEC calls this "order"; renamed to avoid a reserved word.
  position int not null default 0 check (position >= 0),
  target_sets int check (target_sets is null or target_sets > 0),
  target_reps int check (target_reps is null or target_reps > 0),
  rest_seconds int check (rest_seconds is null or rest_seconds >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index routine_exercises_routine_id_idx on public.routine_exercises (routine_id, position);
create index routine_exercises_exercise_id_idx on public.routine_exercises (exercise_id);

create trigger routine_exercises_set_updated_at
  before update on public.routine_exercises
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- workout_sessions / workout_sets
-- ---------------------------------------------------------------------------
create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  routine_id uuid references public.routines (id) on delete set null,
  -- The user's local calendar day for the session (the client sets it), so the
  -- Calendar/day_log does not depend on the server time zone.
  date date not null default current_date,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_sessions_finished_after_start check (finished_at is null or finished_at >= started_at)
);

create index workout_sessions_user_date_idx on public.workout_sessions (user_id, date);
create index workout_sessions_routine_id_idx on public.workout_sessions (routine_id);

create trigger workout_sessions_set_updated_at
  before update on public.workout_sessions
  for each row execute function public.set_updated_at();

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  set_index int not null check (set_index >= 0),
  weight_kg numeric check (weight_kg is null or weight_kg >= 0),
  reps int check (reps is null or reps >= 0),
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_sets_session_exercise_index_key unique (session_id, exercise_id, set_index)
);
-- The unique key's leading session_id column serves the session FK.
create index workout_sets_exercise_id_idx on public.workout_sets (exercise_id);

create trigger workout_sets_set_updated_at
  before update on public.workout_sets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: owner only, for every operation. Children are owned through the parent.
-- ---------------------------------------------------------------------------
alter table public.routines enable row level security;
alter table public.routine_exercises enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.workout_sets enable row level security;

create policy routines_owner_all on public.routines
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy routine_exercises_owner_all on public.routine_exercises
  for all to authenticated
  using (exists (
    select 1 from public.routines r
    where r.id = routine_id and r.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.routines r
    where r.id = routine_id and r.user_id = (select auth.uid())
  ));

create policy workout_sessions_owner_all on public.workout_sessions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (routine_id is null or exists (
      select 1 from public.routines r
      where r.id = routine_id and r.user_id = (select auth.uid())
    ))
  );

create policy workout_sets_owner_all on public.workout_sets
  for all to authenticated
  using (exists (
    select 1 from public.workout_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.workout_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ));
