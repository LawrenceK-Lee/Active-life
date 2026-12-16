// Meal plans: week range, day context for the recommender, and planner mutations
// (docs/SPEC.md §5 meal_plans/meal_plan_items, §6 Nutrition, §9.4). Owner-only tables (RLS).
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { addDays, diffDays } from '@/domain/dates';
import {
  SLOTS,
  dayPlanFromRows,
  isFixedRow,
  laterReplaceableSlots,
  lockedFromRows,
  parseNutrients,
  recommendDay,
  recommendWeek,
  replaceableSlots,
  replanAfterChange,
  rowToLocked,
  rowsBySlot,
  writesFromPlan,
  type DayPlan,
  type FindRecipeHint,
  type LockedItem,
  type Nutrients,
  type PlanChange,
  type PlanItemRow,
  type PlanItemStatus,
  type Slot,
  type SlotWrite,
} from '@/domain/nutrition';

import { useSession } from './auth';
import { useCycleEnabled } from './cycle';
import { usePhaseForState } from './cyclePhase';
import { buildDayContext, recentRange, seedFor, type DayContext } from './dayContext';
import { invalidateDayLog } from './dayLog';
import type { Json } from './database.types';
import { useProfile } from './profile';
import { useRecipes } from './recipes';
import { getSupabase } from './supabase';
import { todayIso } from './today';
import { mondayOf, useWeekPlan } from './training';

export type MealPlanDay = {
  id: string;
  date: string;
  finalisedAt: string | null;
  items: PlanItemRow[];
};

/** Hints and reasons from the last suggestion; rendered only, never persisted. */
export type DayNotes = {
  hints: Partial<Record<Slot, FindRecipeHint>>;
  reasons: Partial<Record<Slot, string[]>>;
};

export const mealPlanKeys = {
  all: (uid: string | undefined) => ['meal-plans', uid] as const,
  range: (uid: string | undefined, from: string, to: string) =>
    ['meal-plans', uid, from, to] as const,
  notes: (uid: string | undefined, date: string) => ['meal-plan-notes', uid, date] as const,
};

const STATUSES: readonly PlanItemStatus[] = ['planned', 'eaten', 'skipped', 'custom'];

type ItemRowLike = {
  id: string;
  slot: string;
  recipe_id: string | null;
  custom_text: string | null;
  custom_nutrients: Json | null;
  servings: number;
  status: string;
  pinned: boolean;
};

export function toPlanItemRow(row: ItemRowLike): PlanItemRow | null {
  if (!(SLOTS as readonly string[]).includes(row.slot)) return null;
  const custom = parseNutrients(row.custom_nutrients);
  return {
    id: row.id,
    slot: row.slot as Slot,
    recipeId: row.recipe_id,
    customText: row.custom_text,
    customNutrients: custom,
    servings: Number(row.servings),
    status: (STATUSES as readonly string[]).includes(row.status)
      ? (row.status as PlanItemStatus)
      : 'planned',
    pinned: row.pinned,
  };
}

const PLAN_COLUMNS =
  'id, date, finalised_at, meal_plan_items(id, slot, recipe_id, custom_text, custom_nutrients, servings, status, pinned, created_at)';

type PlanRowLike = {
  id: string;
  date: string;
  finalised_at: string | null;
  meal_plan_items: (ItemRowLike & { created_at: string })[] | null;
};

function toMealPlanDay(row: PlanRowLike): MealPlanDay {
  const items = [...(row.meal_plan_items ?? [])]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map(toPlanItemRow)
    .filter((r): r is PlanItemRow => r !== null);
  return { id: row.id, date: row.date, finalisedAt: row.finalised_at, items };
}

export async function fetchMealPlans(from: string, to: string): Promise<MealPlanDay[]> {
  const { data, error } = await getSupabase()
    .from('meal_plans')
    .select(PLAN_COLUMNS)
    .gte('date', from)
    .lte('date', to)
    .order('date');
  if (error) throw new Error(error.message);
  return (data ?? []).map(toMealPlanDay);
}

/** Plans (with their items) for `from`..`to` inclusive. Days without a plan are absent. */
export function useMealPlansRange(from: string, to: string) {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: mealPlanKeys.range(uid, from, to),
    enabled: !!uid,
    queryFn: () => fetchMealPlans(from, to),
  });
}

const EMPTY_NOTES: DayNotes = { hints: {}, reasons: {} };

/** The rendered-only hints and reasons of a day (set by suggestions and re-plans). */
export function useDayNotes(date: string): DayNotes {
  const { session } = useSession();
  const uid = session?.user.id;
  const query = useQuery({
    queryKey: mealPlanKeys.notes(uid, date),
    queryFn: () => EMPTY_NOTES,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  return query.data ?? EMPTY_NOTES;
}

// ---------------------------------------------------------------------------
// Day context
// ---------------------------------------------------------------------------

export type DayContextState = { ctx: DayContext | null; isLoading: boolean };

/** Everything recommendDay needs for `date`, except the locked items. */
export function useDayContext(date: string): DayContextState {
  const { session } = useSession();
  const uid = session?.user.id;
  const profile = useProfile();
  const cycleEnabled = useCycleEnabled();
  const { phaseFor, isLoading: phaseLoading } = usePhaseForState();
  const { plan: weekPlan, isLoading: weekLoading } = useWeekPlan(mondayOf(date));
  const recipes = useRecipes({ owner: 'both' });
  const range = recentRange(date);
  const recent = useMealPlansRange(range.from, range.to);

  const ctx = useMemo(() => {
    if (!uid || !profile.data || !recipes.data) return null;
    return buildDayContext({
      date,
      uid,
      profile: profile.data,
      cycleEnabled,
      phaseFor,
      weekPlan,
      recipes: recipes.data,
      recentItems: (recent.data ?? []).flatMap((d) =>
        d.items.map((i) => ({ date: d.date, recipeId: i.recipeId, status: i.status })),
      ),
    });
  }, [uid, date, profile.data, cycleEnabled, phaseFor, weekPlan, recipes.data, recent.data]);

  return {
    ctx,
    isLoading: profile.isPending || recipes.isPending || phaseLoading || weekLoading || !ctx,
  };
}

// ---------------------------------------------------------------------------
// Persistence helpers
// ---------------------------------------------------------------------------

/** The day's plan row, created on demand. */
async function ensurePlan(date: string): Promise<string> {
  const supabase = getSupabase();
  const found = await supabase.from('meal_plans').select('id').eq('date', date).maybeSingle();
  if (found.error) throw new Error(found.error.message);
  if (found.data) return found.data.id;
  const { data, error } = await supabase
    .from('meal_plans')
    .upsert({ date }, { onConflict: 'user_id,date' })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

async function fetchDay(date: string): Promise<MealPlanDay | null> {
  return (await fetchMealPlans(date, date))[0] ?? null;
}

type SlotFields = {
  recipe_id: string | null;
  custom_text: string | null;
  custom_nutrients: Json | null;
  servings: number;
  status: PlanItemStatus;
  pinned: boolean;
};

async function writeSlot(
  planId: string,
  slot: Slot,
  existing: PlanItemRow | undefined,
  fields: Partial<SlotFields>,
): Promise<void> {
  const supabase = getSupabase();
  if (existing) {
    const { error } = await supabase.from('meal_plan_items').update(fields).eq('id', existing.id);
    if (error) throw new Error(error.message);
    return;
  }
  const { error } = await supabase
    .from('meal_plan_items')
    .insert({ plan_id: planId, slot, ...fields });
  if (error) throw new Error(error.message);
}

async function deleteRow(row: PlanItemRow): Promise<void> {
  const { error } = await getSupabase().from('meal_plan_items').delete().eq('id', row.id);
  if (error) throw new Error(error.message);
}

function nutrientsJson(n: Partial<Nutrients> | null | undefined): Json | null {
  if (!n) return null;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(n)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** Persists suggestion writes for one day: planned unpinned items, hints clear the slot. */
async function applyWrites(
  planId: string,
  rows: readonly PlanItemRow[],
  writes: readonly SlotWrite[],
): Promise<void> {
  const bySlot = rowsBySlot(rows);
  for (const w of writes) {
    const existing = bySlot[w.slot];
    if (existing && isFixedRow(existing)) continue; // never overwrite a locked item
    if (w.kind === 'suggest') {
      await writeSlot(planId, w.slot, existing, {
        recipe_id: w.recipeId,
        servings: w.servings,
        status: 'planned',
        pinned: false,
        custom_text: null,
        custom_nutrients: null,
      });
    } else if (existing) {
      await deleteRow(existing);
    }
  }
}

function mergeNotes(
  qc: QueryClient,
  uid: string | undefined,
  date: string,
  update: (n: DayNotes) => DayNotes,
) {
  const key = mealPlanKeys.notes(uid, date);
  const current = qc.getQueryData<DayNotes>(key) ?? EMPTY_NOTES;
  qc.setQueryData(key, update(current));
}

/** Notes after writes: hints/reasons for written slots replace the old ones. */
function notesWithWrites(n: DayNotes, writes: readonly SlotWrite[]): DayNotes {
  const hints = { ...n.hints };
  const reasons = { ...n.reasons };
  for (const w of writes) {
    if (w.kind === 'hint') {
      hints[w.slot] = w.hint;
      delete reasons[w.slot];
    } else {
      delete hints[w.slot];
      reasons[w.slot] = w.reasons;
    }
  }
  return { hints, reasons };
}

function notesWithout(n: DayNotes, slot: Slot): DayNotes {
  const hints = { ...n.hints };
  const reasons = { ...n.reasons };
  delete hints[slot];
  delete reasons[slot];
  return { hints, reasons };
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export type SetSlotArgs = {
  date: string;
  slot: Slot;
  recipeId: string;
  servings: number;
  pinned: boolean;
};

export type SlotArgs = { date: string; slot: Slot };
export type ReplanArgs = SlotArgs & { ctx: DayContext };
export type CustomArgs = ReplanArgs & { label: string; nutrients?: Partial<Nutrients> | null };

/**
 * Re-plans the later, unpinned, planned slots after `change` (already persisted) and
 * persists the new suggestions. `before` is the day's rows before the change.
 */
async function replanLater(
  qc: QueryClient,
  planId: string,
  before: readonly PlanItemRow[],
  change: PlanChange,
  ctx: DayContext,
): Promise<void> {
  const notes = qc.getQueryData<DayNotes>(mealPlanKeys.notes(ctx.uid, ctx.date)) ?? EMPTY_NOTES;
  const plan: DayPlan = dayPlanFromRows(
    ctx.date,
    before,
    ctx.recipesById,
    ctx.input.targets,
    notes.hints,
  );
  if (change.kind === 'eaten') {
    const item = plan.items[change.slot];
    if (!item || item.kind === 'hint' || item.kind === 'skipped') return;
  }
  const next = replanAfterChange(plan, change, ctx.input);
  const writes = writesFromPlan(next, laterReplaceableSlots(before, change.slot));
  await applyWrites(planId, before, writes);
  mergeNotes(qc, ctx.uid, ctx.date, (n) => notesWithWrites(notesWithout(n, change.slot), writes));
}

export function useMealPlanMutations() {
  const qc = useQueryClient();
  const { session } = useSession();
  const uid = session?.user.id;
  // day_log carries the plan's kcal and finalised flag, so it refreshes with every plan change.
  const invalidate = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: mealPlanKeys.all(uid) }),
      invalidateDayLog(qc, uid),
    ]);

  async function load(date: string) {
    const planId = await ensurePlan(date);
    const day = await fetchDay(date);
    return { planId, rows: day?.items ?? [] };
  }

  const setSlot = useMutation({
    mutationFn: async ({ date, slot, recipeId, servings, pinned }: SetSlotArgs) => {
      const { planId, rows } = await load(date);
      await writeSlot(planId, slot, rowsBySlot(rows)[slot], {
        recipe_id: recipeId,
        servings,
        pinned,
        status: 'planned',
        custom_text: null,
        custom_nutrients: null,
      });
      mergeNotes(qc, uid, date, (n) => notesWithout(n, slot));
    },
    onSettled: invalidate,
  });

  const setServings = useMutation({
    mutationFn: async ({ date, slot, servings }: SlotArgs & { servings: number }) => {
      const { planId, rows } = await load(date);
      const existing = rowsBySlot(rows)[slot];
      if (!existing) return;
      // A planned item the user resized is their choice now.
      const pinned = existing.status === 'planned' ? true : existing.pinned;
      await writeSlot(planId, slot, existing, { servings, pinned });
    },
    onSettled: invalidate,
  });

  const markEaten = useMutation({
    mutationFn: async ({ date, slot, ctx }: ReplanArgs) => {
      const { planId, rows } = await load(date);
      const existing = rowsBySlot(rows)[slot];
      if (!existing || existing.status === 'custom') return;
      if (!existing.recipeId) throw new Error('Nothing to mark eaten in this slot.');
      await writeSlot(planId, slot, existing, { status: 'eaten' });
      await replanLater(qc, planId, rows, { kind: 'eaten', slot }, ctx);
    },
    onSettled: invalidate,
  });

  const markSkipped = useMutation({
    mutationFn: async ({ date, slot, ctx }: ReplanArgs) => {
      const { planId, rows } = await load(date);
      await writeSlot(planId, slot, rowsBySlot(rows)[slot], { status: 'skipped' });
      await replanLater(qc, planId, rows, { kind: 'skipped', slot }, ctx);
    },
    onSettled: invalidate,
  });

  const setCustom = useMutation({
    mutationFn: async ({ date, slot, ctx, label, nutrients }: CustomArgs) => {
      const { planId, rows } = await load(date);
      const json = nutrientsJson(nutrients);
      await writeSlot(planId, slot, rowsBySlot(rows)[slot], {
        status: 'custom',
        recipe_id: null,
        custom_text: label.trim() || 'Custom',
        custom_nutrients: json,
        servings: 1,
      });
      await replanLater(
        qc,
        planId,
        rows,
        { kind: 'custom', slot, label, nutrients: parseNutrients(json) },
        ctx,
      );
    },
    onSettled: invalidate,
  });

  const clearSlot = useMutation({
    mutationFn: async ({ date, slot }: SlotArgs) => {
      const day = await fetchDay(date);
      const existing = day ? rowsBySlot(day.items)[slot] : undefined;
      if (existing) await deleteRow(existing);
      mergeNotes(qc, uid, date, (n) => notesWithout(n, slot));
    },
    onSettled: invalidate,
  });

  const suggestDay = useMutation({
    mutationFn: async ({ ctx }: { ctx: DayContext }) => {
      const { planId, rows } = await load(ctx.date);
      const plan = recommendDay({ ...ctx.input, locked: lockedFromRows(rows, ctx.recipesById) });
      const writes = writesFromPlan(plan, replaceableSlots(rows));
      await applyWrites(planId, rows, writes);
      mergeNotes(qc, uid, ctx.date, () => notesWithWrites(EMPTY_NOTES, writes));
      return plan;
    },
    onSettled: invalidate,
  });

  const suggestWeek = useMutation({
    /** From today (or the week start, if later) to Sunday, skipping finalised days. */
    mutationFn: async ({ weekStart, ctx }: { weekStart: string; ctx: DayContext }) => {
      const today = todayIso();
      const start = diffDays(today, weekStart) > 0 ? today : weekStart;
      const end = addDays(weekStart, 6);
      if (diffDays(end, start) < 0) return [];
      const days = diffDays(end, start) + 1;
      const range = recentRange(start);
      const [recentDays, weekDays] = await Promise.all([
        fetchMealPlans(range.from, range.to),
        fetchMealPlans(start, end),
      ]);
      const recent: Record<string, number> = {};
      for (const d of recentDays) {
        for (const i of d.items) {
          if (!i.recipeId || i.status === 'skipped') continue;
          const since = diffDays(start, d.date);
          recent[i.recipeId] = Math.min(recent[i.recipeId] ?? Infinity, since);
        }
      }
      const byDate = new Map(weekDays.map((d) => [d.date, d]));
      const locked: Record<string, Partial<Record<Slot, LockedItem>>> = {};
      for (const d of weekDays) {
        if (!d.finalisedAt) {
          locked[d.date] = lockedFromRows(d.items, ctx.recipesById);
          continue;
        }
        // A finalised day is kept whole (it still counts for variety).
        const all: Partial<Record<Slot, LockedItem>> = {};
        for (const [slot, row] of Object.entries(rowsBySlot(d.items)) as [Slot, PlanItemRow][]) {
          all[slot] = rowToLocked(row, ctx.recipesById);
        }
        locked[d.date] = all;
      }
      const plans = recommendWeek({
        ...ctx.week,
        startDate: start,
        days,
        recentRecipeIds: recent,
        locked,
        seed: seedFor(`${ctx.uid}:week:${weekStart}`),
      });
      for (const plan of plans) {
        const existing = byDate.get(plan.date);
        if (existing?.finalisedAt) continue;
        const rows = existing?.items ?? [];
        const writes = writesFromPlan(plan, replaceableSlots(rows));
        const planId = existing?.id ?? (await ensurePlan(plan.date));
        await applyWrites(planId, rows, writes);
        mergeNotes(qc, uid, plan.date, () => notesWithWrites(EMPTY_NOTES, writes));
      }
      return plans;
    },
    onSettled: invalidate,
  });

  const finaliseDay = useMutation({
    mutationFn: async ({ date }: { date: string }) => {
      const planId = await ensurePlan(date);
      const { error } = await getSupabase()
        .from('meal_plans')
        .update({ finalised_at: new Date().toISOString() })
        .eq('id', planId);
      if (error) throw new Error(error.message);
    },
    onSettled: invalidate,
  });

  const unfinaliseDay = useMutation({
    mutationFn: async ({ date }: { date: string }) => {
      const { error } = await getSupabase()
        .from('meal_plans')
        .update({ finalised_at: null })
        .eq('date', date);
      if (error) throw new Error(error.message);
    },
    onSettled: invalidate,
  });

  return {
    setSlot,
    setServings,
    markEaten,
    markSkipped,
    setCustom,
    clearSlot,
    suggestDay,
    suggestWeek,
    finaliseDay,
    unfinaliseDay,
  };
}

export type MealPlanMutations = ReturnType<typeof useMealPlanMutations>;
