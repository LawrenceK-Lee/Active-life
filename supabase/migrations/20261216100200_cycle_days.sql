-- cycle_days: one row per user per date. There is no cycles table: cycles are
-- derived in src/domain/cycle. See docs/SPEC.md §5 and §9a.

create table public.cycle_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  flow text not null default 'none'
    check (flow in ('none', 'spotting', 'light', 'medium', 'heavy')),
  symptoms text[] not null default '{}',
  moods text[] not null default '{}',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cycle_days_user_date_key unique (user_id, date)
);
-- The (user_id, date) unique index also serves the user_id FK and date-range reads.

create trigger cycle_days_set_updated_at
  before update on public.cycle_days
  for each row execute function public.set_updated_at();

alter table public.cycle_days enable row level security;

-- Owner, or the active partner while owner shares AND tracks (can_read_cycle).
create policy cycle_days_select on public.cycle_days
  for select to authenticated
  using (public.can_read_cycle(user_id));

create policy cycle_days_insert_own on public.cycle_days
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy cycle_days_update_own on public.cycle_days
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy cycle_days_delete_own on public.cycle_days
  for delete to authenticated
  using (user_id = (select auth.uid()));
