// Meal-plan items (db rows) ↔ the recommender's shapes: what is locked, what may be replaced,
// and which writes a new plan implies. Pure (see docs/SPEC.md §6 Nutrition, §9.4).
import {
  DAY_ORDER,
  SLOTS,
  addMacros,
  buildContext,
  nutrientsToMacros,
  scoreRecipe,
  slotShareEstimate,
  zeroMacros,
  type DayPlan,
  type FindRecipeHint,
  type LockedItem,
  type PlanItem,
  type RecipeLite,
  type RecommendInput,
  type Slot,
} from './recommend';
import type { MacroSet } from './targets';
import type { Nutrients } from './types';

export type PlanItemStatus = 'planned' | 'eaten' | 'skipped' | 'custom';

/** A meal_plan_items row, normalised. */
export type PlanItemRow = {
  id: string;
  slot: Slot;
  recipeId: string | null;
  customText: string | null;
  customNutrients: Partial<Nutrients> | null;
  servings: number;
  status: PlanItemStatus;
  /** The user chose it: suggestions never overwrite it. */
  pinned: boolean;
};

/** One row per slot (the first one wins if the table ever holds two). */
export function rowsBySlot(rows: readonly PlanItemRow[]): Partial<Record<Slot, PlanItemRow>> {
  const out: Partial<Record<Slot, PlanItemRow>> = {};
  for (const row of rows) if (!out[row.slot]) out[row.slot] = row;
  return out;
}

/** Eaten, skipped, custom or pinned: the recommender must keep it as it is. */
export function isFixedRow(row: PlanItemRow): boolean {
  return row.status !== 'planned' || row.pinned;
}

/** A fixed row as the recommender's LockedItem. A recipe that is no longer readable (deleted,
 * or no longer shared) counts as a custom entry with unknown nutrients. */
export function rowToLocked(
  row: PlanItemRow,
  recipesById: ReadonlyMap<string, RecipeLite>,
): LockedItem {
  if (row.status === 'skipped') return { kind: 'skipped' };
  if (row.status === 'custom') {
    return { kind: 'custom', nutrients: row.customNutrients, label: row.customText ?? 'Custom' };
  }
  const recipe = row.recipeId ? recipesById.get(row.recipeId) : undefined;
  if (recipe) return { kind: 'recipe', recipe, servings: row.servings };
  return { kind: 'custom', nutrients: null, label: row.customText ?? 'Recipe' };
}

/** The locked map for recommendDay: every fixed row. */
export function lockedFromRows(
  rows: readonly PlanItemRow[],
  recipesById: ReadonlyMap<string, RecipeLite>,
): Partial<Record<Slot, LockedItem>> {
  const locked: Partial<Record<Slot, LockedItem>> = {};
  const bySlot = rowsBySlot(rows);
  for (const slot of SLOTS) {
    const row = bySlot[slot];
    if (row && isFixedRow(row)) locked[slot] = rowToLocked(row, recipesById);
  }
  return locked;
}

/** Slots a suggestion may write to: empty, or holding an unpinned planned item. */
export function replaceableSlots(rows: readonly PlanItemRow[]): Slot[] {
  const bySlot = rowsBySlot(rows);
  return SLOTS.filter((slot) => {
    const row = bySlot[slot];
    return !row || !isFixedRow(row);
  });
}

/** A hint's slot target as a full MacroSet (kcal/protein from the hint, the rest by share). */
function hintTarget(hint: FindRecipeHint, dayTargets: MacroSet): MacroSet {
  return {
    ...slotShareEstimate(hint.slot, dayTargets),
    kcal: hint.kcal,
    protein_g: hint.protein_g,
  };
}

/**
 * The day's rows as a DayPlan for replanAfterChange / swapOptions: fixed rows are locked,
 * unpinned planned recipes are suggestions, and empty slots with a known hint are hints.
 */
export function dayPlanFromRows(
  date: string,
  rows: readonly PlanItemRow[],
  recipesById: ReadonlyMap<string, RecipeLite>,
  targets: MacroSet,
  hints: Partial<Record<Slot, FindRecipeHint>> = {},
): DayPlan {
  const bySlot = rowsBySlot(rows);
  const items: Partial<Record<Slot, PlanItem>> = {};
  const slotTargets: Partial<Record<Slot, MacroSet>> = {};
  for (const slot of SLOTS) {
    const row = bySlot[slot];
    if (row && isFixedRow(row)) {
      items[slot] = rowToLocked(row, recipesById);
      continue;
    }
    const recipe = row?.recipeId ? recipesById.get(row.recipeId) : undefined;
    if (row && recipe) {
      items[slot] = { kind: 'suggested', recipe, servings: row.servings, score: 0 };
      slotTargets[slot] = slotShareEstimate(slot, targets);
      continue;
    }
    const hint = hints[slot];
    if (hint) {
      items[slot] = { kind: 'hint', hint };
      slotTargets[slot] = hintTarget(hint, targets);
    }
  }
  return {
    date,
    items,
    totals: targets,
    targets,
    remaining: targets,
    slotTargets,
    reasons: { breakfast: [], lunch: [], dinner: [], snack: [] },
  };
}

export type SlotWrite =
  | { slot: Slot; kind: 'suggest'; recipeId: string; servings: number; reasons: string[] }
  | { slot: Slot; kind: 'hint'; hint: FindRecipeHint };

/**
 * What to persist from a new plan, limited to `slots` (normally the replaceable ones):
 * a suggestion becomes a planned, unpinned item; a hint clears the slot and is only rendered.
 */
export function writesFromPlan(plan: DayPlan, slots: readonly Slot[]): SlotWrite[] {
  const writes: SlotWrite[] = [];
  for (const slot of DAY_ORDER) {
    if (!slots.includes(slot)) continue;
    const item = plan.items[slot];
    if (item?.kind === 'suggested') {
      writes.push({
        slot,
        kind: 'suggest',
        recipeId: item.recipe.id,
        servings: item.servings,
        reasons: plan.reasons[slot] ?? [],
      });
    } else if (item?.kind === 'hint') {
      writes.push({ slot, kind: 'hint', hint: item.hint });
    }
  }
  return writes;
}

/** Slots after `slot` in the day order that a re-plan may rewrite (empty or unpinned planned). */
export function laterReplaceableSlots(rows: readonly PlanItemRow[], slot: Slot): Slot[] {
  const from = DAY_ORDER.indexOf(slot);
  const open = replaceableSlots(rows);
  return DAY_ORDER.filter((s) => DAY_ORDER.indexOf(s) > from && open.includes(s));
}

/**
 * Reasons for a suggested recipe when the ones from the suggestion are not at hand (e.g. after
 * a reload): its bonuses against the slot's share of the day. Serving-count notes are dropped,
 * since the stored servings may differ from the best one.
 */
export function fallbackReasons(recipe: RecipeLite, slot: Slot, input: RecommendInput): string[] {
  const ctx = buildContext(input);
  const option = scoreRecipe(recipe, slot, slotShareEstimate(slot, input.targets), ctx);
  return option.reasons.filter((r) => !/servings$/.test(r));
}

/**
 * What the day's items add up to for the progress card: eaten and planned recipes (per-serving
 * × servings) and custom entries' known nutrients. Skipped items and unknown values count as 0.
 */
export function rowsTotals(
  rows: readonly PlanItemRow[],
  recipesById: ReadonlyMap<string, RecipeLite>,
): MacroSet {
  let total = zeroMacros();
  for (const row of Object.values(rowsBySlot(rows))) {
    if (!row || row.status === 'skipped') continue;
    if (row.status === 'custom') {
      if (row.customNutrients) total = addMacros(total, nutrientsToMacros(row.customNutrients));
      continue;
    }
    const recipe = row.recipeId ? recipesById.get(row.recipeId) : undefined;
    if (recipe) total = addMacros(total, nutrientsToMacros(recipe.perServing, row.servings));
  }
  return total;
}
