-- Preset diet tags used by the nutrition engine's diet filter (src/domain/nutrition/diet.ts).
-- Idempotent: the not-exists guard mirrors tags_owner_name_key (owner_id, lower(name)) with
-- nulls not distinct, and on conflict do nothing covers a concurrent insert of the same preset.

insert into public.tags (owner_id, name, kind)
select null, t.name, 'diet'
from (values
  ('pescatarian'),
  ('gluten-free'),
  ('dairy-free'),
  ('nut-free'),
  ('halal')
) as t(name)
where not exists (
  select 1 from public.tags x
  where x.owner_id is null and lower(x.name) = lower(t.name)
)
on conflict do nothing;
