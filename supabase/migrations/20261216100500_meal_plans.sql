-- Meal plans: one plan per user per date, items per slot. See docs/SPEC.md §5, §6.

create table public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  finalised_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meal_plans_user_date_key unique (user_id, date)
);
-- The (user_id, date) unique index also serves the user_id FK.

create trigger meal_plans_set_updated_at
  before update on public.meal_plans
  for each row execute function public.set_updated_at();

create table public.meal_plan_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.meal_plans (id) on delete cascade,
  slot text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  -- May point at the partner's shared recipe; nulled if that recipe is deleted.
  recipe_id uuid references public.recipes (id) on delete set null,
  custom_text text,
  -- Optional macros for a "custom" entry (same keys as nutrients_per_serving).
  custom_nutrients jsonb
    check (custom_nutrients is null or jsonb_typeof(custom_nutrients) = 'object'),
  servings numeric not null default 1 check (servings > 0),
  status text not null default 'planned'
    check (status in ('planned', 'eaten', 'skipped', 'custom')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index meal_plan_items_plan_id_idx on public.meal_plan_items (plan_id, slot);
create index meal_plan_items_recipe_id_idx on public.meal_plan_items (recipe_id);

create trigger meal_plan_items_set_updated_at
  before update on public.meal_plan_items
  for each row execute function public.set_updated_at();

-- RLS: owner only, for every operation. Items are owned through their plan.
alter table public.meal_plans enable row level security;
alter table public.meal_plan_items enable row level security;

create policy meal_plans_owner_all on public.meal_plans
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- On write, a referenced recipe must be readable by the caller (own, or the
-- partner's shared one): the subquery on recipes runs under recipes' RLS.
create policy meal_plan_items_owner_all on public.meal_plan_items
  for all to authenticated
  using (exists (
    select 1 from public.meal_plans p
    where p.id = plan_id and p.user_id = (select auth.uid())
  ))
  with check (
    exists (
      select 1 from public.meal_plans p
      where p.id = plan_id and p.user_id = (select auth.uid())
    )
    and (recipe_id is null or exists (
      select 1 from public.recipes r where r.id = recipe_id
    ))
  );
