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
  for (const [slot, item] of pinned) {
    next.items[slot] = item;
    next.reasons[slot] = plan.reasons[slot];
    const target = plan.slotTargets[slot];
    if (target) next.slotTargets[slot] = target;
  }
  next.totals = computeTotals(next.items, input.targets);
  return next;
}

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
