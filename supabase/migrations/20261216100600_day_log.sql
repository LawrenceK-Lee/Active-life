-- day_log: one row per (caller, date) for the Calendar. Unions finished workout
-- sessions, meal plans and cycle flow. security_invoker so every source table's
-- RLS applies; the explicit user_id = auth.uid() filter keeps a partner's
-- readable cycle_days out of the caller's calendar.

create view public.day_log
with (security_invoker = true)
as
with
me as (
  select auth.uid() as uid
),
workouts as (
  select
    s.user_id,
    s.date,
    count(*)::int as workout_count,
    coalesce(sum(sets.completed_sets), 0)::int as total_sets,
    round(sum(extract(epoch from (s.finished_at - s.started_at))) / 60)::int as workout_minutes
  from public.workout_sessions s
  cross join me
  left join lateral (
    select count(*) as completed_sets
    from public.workout_sets ws
    where ws.session_id = s.id and ws.completed
  ) sets on true
  where s.user_id = me.uid
    and s.finished_at is not null
  group by s.user_id, s.date
),
item_kcal as (
  select
    i.plan_id,
    case
      when jsonb_typeof(i.custom_nutrients -> 'kcal') = 'number'
        then (i.custom_nutrients ->> 'kcal')::numeric
      when jsonb_typeof(r.nutrients_per_serving -> 'kcal') = 'number'
        then (r.nutrients_per_serving ->> 'kcal')::numeric * i.servings
    end as kcal
  from public.meal_plan_items i
  left join public.recipes r on r.id = i.recipe_id
  where i.status <> 'skipped'
),
plans as (
  select
    p.user_id,
    p.date,
    (p.finalised_at is not null) as plan_finalised,
    -- Null unless every non-skipped item has a known kcal value.
    case
      when count(k.plan_id) > 0 and count(k.kcal) = count(k.plan_id)
        then round(sum(k.kcal))
    end as plan_kcal
  from public.meal_plans p
  cross join me
  left join item_kcal k on k.plan_id = p.id
  where p.user_id = me.uid
  group by p.id, p.user_id, p.date, p.finalised_at
),
cycle as (
  select c.user_id, c.date, c.flow as cycle_flow
  from public.cycle_days c
  cross join me
  where c.user_id = me.uid
)
select
  user_id,
  date,
  coalesce(w.workout_count, 0) as workout_count,
  coalesce(w.total_sets, 0) as total_sets,
  coalesce(w.workout_minutes, 0) as workout_minutes,
  coalesce(p.plan_finalised, false) as plan_finalised,
  p.plan_kcal,
  c.cycle_flow
from workouts w
full join plans p using (user_id, date)
full join cycle c using (user_id, date);

comment on view public.day_log is
  'Calendar feed: one row per date for the calling user only (finished workouts, meal plan, cycle flow).';

revoke all on public.day_log from anon;
grant select on public.day_log to authenticated;
