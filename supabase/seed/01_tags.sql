-- Preset tags (owner_id null). Idempotent: safe to run repeatedly.
-- See docs/SPEC.md §5 "Preset tags".

insert into public.tags (owner_id, name, kind)
select null, t.name, t.kind
from (values
  ('breakfast', 'meal'),
  ('lunch', 'meal'),
  ('dinner', 'meal'),
  ('snack', 'meal'),
  ('main', 'meal'),
  ('side', 'meal'),
  ('dessert', 'meal'),
  ('asian', 'cuisine'),
  ('italian', 'cuisine'),
  ('mexican', 'cuisine'),
  ('mediterranean', 'cuisine'),
  ('indian', 'cuisine'),
  ('middle-eastern', 'cuisine'),
  ('high-protein', 'diet'),
  ('high-iron', 'diet'),
  ('low-carb', 'diet'),
  ('vegetarian', 'diet'),
  ('vegan', 'diet'),
  ('quick', 'other'),       -- < 20 min
  ('meal-prep', 'other'),
  ('warming', 'other'),     -- winter
  ('fresh', 'other')        -- summer
) as t(name, kind)
where not exists (
  select 1 from public.tags x
  where x.owner_id is null and lower(x.name) = lower(t.name)
);
