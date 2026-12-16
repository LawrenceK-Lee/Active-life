-- Meal planner (task 14). See docs/SPEC.md §5, §6 Nutrition.

-- The user chose this item (Add to plan, Swap, Servings…): "Suggest my day" never overwrites it.
alter table public.meal_plan_items
  add column pinned boolean not null default false;

-- Optional; only used to estimate calorie targets (Mifflin-St Jeor sex constant).
alter table public.profiles
  add column sex text null check (sex in ('female', 'male'));
