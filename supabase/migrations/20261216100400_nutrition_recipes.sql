-- Nutrition: foods_cache (service role only), recipes, recipe_ingredients, tags.
-- See docs/SPEC.md §5 and §7.

-- ---------------------------------------------------------------------------
-- foods_cache: written by the nutrition-lookup Edge Function / import scripts.
-- ---------------------------------------------------------------------------
create table public.foods_cache (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('usda', 'cnf', 'cofid', 'afcd', 'off')),
  provider_food_id text not null,
  country char(2) check (country is null or country ~ '^[A-Z]{2}$'),
  name text not null,
  -- Per 100 g: kcal, protein, carbs, fat, fibre, iron_mg, ...
  nutrients jsonb not null default '{}'::jsonb check (jsonb_typeof(nutrients) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint foods_cache_provider_food_key unique (provider, provider_food_id)
);

create index foods_cache_country_idx on public.foods_cache (country);

create trigger foods_cache_set_updated_at
  before update on public.foods_cache
  for each row execute function public.set_updated_at();

alter table public.foods_cache enable row level security;

create policy foods_cache_select_authenticated on public.foods_cache
  for select to authenticated
  using (true);
-- No insert/update/delete policies: service role only.

-- ---------------------------------------------------------------------------
-- recipes / recipe_ingredients
-- ---------------------------------------------------------------------------
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  servings numeric not null default 1 check (servings > 0),
  prep_min int check (prep_min is null or prep_min >= 0),
  cook_min int check (cook_min is null or cook_min >= 0),
  instructions text,
  image_url text,
  tags text[] not null default '{}',
  meal_types text[] not null default '{}'
    check (meal_types <@ array['breakfast', 'lunch', 'dinner', 'snack']::text[]),
  -- Computed from ingredients, or overridden when manual_override is true.
  nutrients_per_serving jsonb
    check (nutrients_per_serving is null or jsonb_typeof(nutrients_per_serving) = 'object'),
  manual_override boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index recipes_owner_id_idx on public.recipes (owner_id);

create trigger recipes_set_updated_at
  before update on public.recipes
  for each row execute function public.set_updated_at();

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  position int not null default 0 check (position >= 0),
  -- "provider:id" into foods_cache, or null for a free-text ingredient.
  food_ref text check (food_ref is null or food_ref ~ '^[a-z]+:.+$'),
  name text not null check (char_length(name) between 1 and 200),
  qty numeric check (qty is null or qty >= 0),
  unit text,
  grams numeric check (grams is null or grams >= 0),
  nutrients jsonb check (nutrients is null or jsonb_typeof(nutrients) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index recipe_ingredients_recipe_id_idx on public.recipe_ingredients (recipe_id, position);

create trigger recipe_ingredients_set_updated_at
  before update on public.recipe_ingredients
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- tags: presets (owner_id null) + user tags.
-- ---------------------------------------------------------------------------
create table public.tags (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  kind text not null default 'other' check (kind in ('meal', 'cuisine', 'diet', 'other')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One tag name per owner (presets share the null owner), case-insensitive.
create unique index tags_owner_name_key on public.tags (owner_id, lower(name)) nulls not distinct;

create trigger tags_set_updated_at
  before update on public.tags
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.tags enable row level security;

-- recipes: owner, or the active partner while owner shares recipes. Writes: owner.
create policy recipes_select on public.recipes
  for select to authenticated
  using (public.can_read_recipes(owner_id));

create policy recipes_insert_own on public.recipes
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy recipes_update_own on public.recipes
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy recipes_delete_own on public.recipes
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- recipe_ingredients: checked through the parent recipe's owner.
create policy recipe_ingredients_select on public.recipe_ingredients
  for select to authenticated
  using (exists (
    select 1 from public.recipes r
    where r.id = recipe_id and public.can_read_recipes(r.owner_id)
  ));

create policy recipe_ingredients_insert_own on public.recipe_ingredients
  for insert to authenticated
  with check (exists (
    select 1 from public.recipes r
    where r.id = recipe_id and r.owner_id = (select auth.uid())
  ));

create policy recipe_ingredients_update_own on public.recipe_ingredients
  for update to authenticated
  using (exists (
    select 1 from public.recipes r
    where r.id = recipe_id and r.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.recipes r
    where r.id = recipe_id and r.owner_id = (select auth.uid())
  ));

create policy recipe_ingredients_delete_own on public.recipe_ingredients
  for delete to authenticated
  using (exists (
    select 1 from public.recipes r
    where r.id = recipe_id and r.owner_id = (select auth.uid())
  ));

-- tags: presets, own, or the sharing partner's. Writes: own rows only.
create policy tags_select on public.tags
  for select to authenticated
  using (
    owner_id is null
    or owner_id = (select auth.uid())
    or public.can_read_recipes(owner_id)
  );

create policy tags_insert_own on public.tags
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy tags_update_own on public.tags
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy tags_delete_own on public.tags
  for delete to authenticated
  using (owner_id = (select auth.uid()));
