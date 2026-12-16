// Re-planning after the user acts on a slot, and swap alternatives (see docs/SPEC.md §6, §9.4).
import {
  DAY_ORDER,
  addMacros,
  buildContext,
  computeTotals,
  floorMacros,
  isLocked,
  lockedContribution,
  nutrientsToMacros,
  rankCandidates,
  recommendDay,
  servingOptions,
  subMacros,
  zeroMacros,
  type DayPlan,
  type LockedItem,
  type PlanItem,
  type RecipeLite,
  type RecommendInput,
  type ScoredOption,
  type Slot,
} from './recommend';
import type { Nutrients } from './types';

export type PlanChange =
  /** Eat the slot's current recipe (suggested or chosen); `servings` overrides the amount. */
  | { kind: 'eaten'; slot: Slot; servings?: number }
  | { kind: 'skipped'; slot: Slot }
  | { kind: 'custom'; slot: Slot; nutrients: Partial<Nutrients> | null; label: string }
  /** The user picks a recipe for the slot (e.g. from `swapOptions`); it is locked in. */
  | { kind: 'swap'; slot: Slot; recipe: RecipeLite; servings?: number };

function applyChange(item: PlanItem | undefined, change: PlanChange): LockedItem {
  switch (change.kind) {
    case 'skipped':
      return { kind: 'skipped' };
    case 'custom':
      return { kind: 'custom', nutrients: change.nutrients, label: change.label };
    case 'swap':
      return { kind: 'recipe', recipe: change.recipe, servings: change.servings ?? 1 };
    case 'eaten':
      if (item?.kind === 'suggested' || item?.kind === 'recipe') {
        return { kind: 'recipe', recipe: item.recipe, servings: change.servings ?? item.servings };
      }
      if (item?.kind === 'custom') return item;
      throw new Error(`Cannot mark ${change.slot} eaten: it has no recipe`);
  }
}

const dayIndex = (slot: Slot) => DAY_ORDER.indexOf(slot);

/**
 * Applies `change` to its slot (which becomes locked), keeps every locked slot and every earlier
 * unlocked slot as it is, and re-suggests only the later unlocked slots against the targets left
 * over. The plan's own items are the source of truth for locks (`input.locked` and
 * `input.slots` are ignored); the rest of `input` (targets, recipes, phase, seed…) is used as is.
 */
export function replanAfterChange(
  plan: DayPlan,
  change: PlanChange,
  input: RecommendInput,
): DayPlan {
  const changed = dayIndex(change.slot);
  const locked: Partial<Record<Slot, LockedItem>> = {};
  const pinned = new Map<Slot, PlanItem>();
  const slots: Slot[] = [];

  for (const slot of DAY_ORDER) {
    const item = plan.items[slot];
    if (slot === change.slot) {
      locked[slot] = applyChange(item, change);
      slots.push(slot);
      continue;
    }
    if (!item) continue;
    slots.push(slot);
    if (isLocked(item)) {
      locked[slot] = item;
    } else if (dayIndex(slot) < changed) {
      // Earlier and still open: keep the current suggestion (or hint) and reserve its budget.
      pinned.set(slot, item);
      locked[slot] =
        item.kind === 'suggested'
          ? { kind: 'recipe', recipe: item.recipe, servings: item.servings }
          : { kind: 'custom', nutrients: plan.slotTargets[slot] ?? null, label: 'hint' };
    }
  }

  const next = recommendDay({ ...input, slots, locked });
  capServingsToTarget(next, input.targets.kcal);
  for (const [slot, item] of pinned) {
    next.items[slot] = item;
    next.reasons[slot] = plan.reasons[slot];
    const target = plan.slotTargets[slot];
    if (target) next.slotTargets[slot] = target;
  }
  next.totals = computeTotals(next.items, input.targets);
  return next;
}

/** How far above the day's kcal target a re-plan may rescale servings to (none: the target). */
export const REPLAN_KCAL_TOLERANCE = 0;

/**
 * Re-picks the servings of the plan's newly suggested items (its open slots: neither locked nor
 * kept from the earlier plan) so the day's kcal comes closest to `targetKcal` without going
 * over it (+ REPLAN_KCAL_TOLERANCE). When every combination goes over, the smallest one is
 * kept, so rescaling never leaves the day further above target than the minimum servings would.
 * Ties keep the servings closest to the recommender's choice. Hints reserve their slot's kcal;
 * recipes with unknown kcal are left as they are. Mutates `plan` (items, reasons, totals).
 */
function capServingsToTarget(plan: DayPlan, targetKcal: number): void {
  const open = DAY_ORDER.filter((s) => plan.slotTargets[s] && !isLocked(plan.items[s]));
  const adjustable: { slot: Slot; kcal: number; chosen: number; options: readonly number[] }[] = [];
  let fixed = 0;
  for (const slot of DAY_ORDER) {
    const item = plan.items[slot];
    if (!item) continue;
    const isOpen = open.includes(slot);
    if (item.kind === 'hint') {
      if (isOpen) fixed += plan.slotTargets[slot]?.kcal ?? 0;
      continue;
    }
    if (item.kind === 'suggested') {
      const kcal = item.recipe.perServing.kcal;
      if (isOpen && kcal != null && Number.isFinite(kcal)) {
        adjustable.push({ slot, kcal, chosen: item.servings, options: servingOptions(slot) });
        continue;
      }
      fixed += nutrientsToMacros(item.recipe.perServing, item.servings).kcal;
      continue;
    }
    fixed += lockedContribution(item, slot, plan.targets).kcal;
  }
  if (adjustable.length === 0) return;

  const cap = targetKcal + REPLAN_KCAL_TOLERANCE;
  let best: { servings: number[]; total: number; drift: number } | null = null;
  const consider = (servings: number[]) => {
    const total = fixed + servings.reduce((sum, n, i) => sum + n * adjustable[i].kcal, 0);
    const drift = servings.reduce((sum, n, i) => sum + Math.abs(n - adjustable[i].chosen), 0);
    if (!best) {
      best = { servings, total, drift };
      return;
    }
    const fits = total <= cap + EPS_KCAL;
    const bestFits = best.total <= cap + EPS_KCAL;
    let better: boolean;
    if (fits !== bestFits) better = fits;
    else if (Math.abs(total - best.total) > EPS_KCAL)
      better = fits ? total > best.total : total < best.total;
    else better = drift < best.drift;
    if (better) best = { servings, total, drift };
  };
  const walk = (i: number, acc: number[]) => {
    if (i === adjustable.length) return consider(acc);
    for (const n of adjustable[i].options) walk(i + 1, [...acc, n]);
  };
  walk(0, []);

  const chosen = (best as { servings: number[] } | null)?.servings;
  if (!chosen) return;
  adjustable.forEach(({ slot, chosen: was }, i) => {
    const servings = chosen[i];
    const item = plan.items[slot];
    if (servings === was || item?.kind !== 'suggested') return;
    plan.items[slot] = { ...item, servings };
    const reasons = (plan.reasons[slot] ?? []).filter((r) => !/servings$/.test(r));
    if (servings !== 1) reasons.push(`${servings} servings`);
    plan.reasons[slot] = reasons;
  });
}

const EPS_KCAL = 1e-6;

export type SwapOption = ScoredOption;

/**
 * The top-n alternative recipes for a slot, scored against what the rest of the day leaves:
 * day targets minus every other slot (hints reserve their slot target). Recipes already in the
 * plan, including the slot's current one, are excluded. Not cut by HINT_THRESHOLD: the user is
 * choosing, so poorer fits are still listed (ranked last).
 */
export function swapOptions(slot: Slot, plan: DayPlan, input: RecommendInput, n = 5): SwapOption[] {
  const ctx = buildContext(input);
  const exclude = new Set<string>();
  let fixed = zeroMacros();
  for (const s of DAY_ORDER) {
    const item = plan.items[s];
    if (!item) continue;
    if (item.kind === 'suggested' || item.kind === 'recipe') exclude.add(item.recipe.id);
    if (s === slot) continue;
    if (item.kind === 'hint') fixed = addMacros(fixed, plan.slotTargets[s] ?? zeroMacros());
    else if (item.kind === 'suggested')
      fixed = addMacros(fixed, nutrientsToMacros(item.recipe.perServing, item.servings));
    else fixed = addMacros(fixed, lockedContribution(item, s, input.targets));
  }
  const target = floorMacros(subMacros(input.targets, fixed));
  return rankCandidates(slot, target, ctx, exclude).slice(0, Math.max(0, n));
}
