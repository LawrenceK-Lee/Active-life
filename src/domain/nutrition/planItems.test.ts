import {
  dayPlanFromRows,
  fallbackReasons,
  isFixedRow,
  laterReplaceableSlots,
  lockedFromRows,
  replaceableSlots,
  rowsBySlot,
  rowsTotals,
  writesFromPlan,
  type PlanItemRow,
} from './planItems';
import { makeHint, recommendDay, type RecipeLite } from './recommend';
import { replanAfterChange } from './replan';
import {
  BREAKFAST,
  DAY_TARGETS,
  DINNER,
  DINNER_IRON,
  LUNCH,
  SNACK,
  baseInput,
} from './test-helpers';

const RECIPES = [BREAKFAST, LUNCH, SNACK, DINNER, DINNER_IRON];
const BY_ID: ReadonlyMap<string, RecipeLite> = new Map(RECIPES.map((r) => [r.id, r]));

function row(overrides: Partial<PlanItemRow> & Pick<PlanItemRow, 'slot'>): PlanItemRow {
  return {
    id: `id-${overrides.slot}`,
    recipeId: null,
    customText: null,
    customNutrients: null,
    servings: 1,
    status: 'planned',
    pinned: false,
    ...overrides,
  };
}

describe('isFixedRow / replaceableSlots', () => {
  it('locks eaten, skipped, custom and pinned rows; only unpinned planned rows are open', () => {
    expect(isFixedRow(row({ slot: 'lunch', status: 'eaten' }))).toBe(true);
    expect(isFixedRow(row({ slot: 'lunch', status: 'skipped' }))).toBe(true);
    expect(isFixedRow(row({ slot: 'lunch', status: 'custom' }))).toBe(true);
    expect(isFixedRow(row({ slot: 'lunch', pinned: true }))).toBe(true);
    expect(isFixedRow(row({ slot: 'lunch' }))).toBe(false);
  });

  it('lists empty slots and unpinned planned slots as replaceable', () => {
    const rows = [
      row({ slot: 'breakfast', status: 'eaten', recipeId: BREAKFAST.id }),
      row({ slot: 'lunch', recipeId: LUNCH.id }),
      row({ slot: 'dinner', recipeId: DINNER.id, pinned: true }),
    ];
    expect(replaceableSlots(rows)).toEqual(['lunch', 'snack']);
    expect(laterReplaceableSlots(rows, 'breakfast')).toEqual(['lunch', 'snack']);
    expect(laterReplaceableSlots(rows, 'lunch')).toEqual(['snack']);
  });

  it('keeps the first row when a slot has two', () => {
    const a = row({ slot: 'snack', id: 'a' });
    const b = row({ slot: 'snack', id: 'b' });
    expect(rowsBySlot([a, b]).snack).toBe(a);
  });
});

describe('lockedFromRows', () => {
  it('maps each fixed status to the matching LockedItem', () => {
    const locked = lockedFromRows(
      [
        row({ slot: 'breakfast', status: 'eaten', recipeId: BREAKFAST.id, servings: 1.5 }),
        row({ slot: 'lunch', status: 'skipped', recipeId: LUNCH.id }),
        row({
          slot: 'snack',
          status: 'custom',
          customText: 'Apple',
          customNutrients: { kcal: 80 },
        }),
        row({ slot: 'dinner', recipeId: DINNER.id, pinned: true, servings: 2 }),
      ],
      BY_ID,
    );
    expect(locked).toEqual({
      breakfast: { kind: 'recipe', recipe: BREAKFAST, servings: 1.5 },
      lunch: { kind: 'skipped' },
      snack: { kind: 'custom', label: 'Apple', nutrients: { kcal: 80 } },
      dinner: { kind: 'recipe', recipe: DINNER, servings: 2 },
    });
  });

  it('leaves unpinned planned rows out', () => {
    expect(lockedFromRows([row({ slot: 'lunch', recipeId: LUNCH.id })], BY_ID)).toEqual({});
  });

  it('treats an eaten recipe that is no longer readable as custom with unknown nutrients', () => {
    const locked = lockedFromRows(
      [row({ slot: 'dinner', status: 'eaten', recipeId: 'gone' })],
      BY_ID,
    );
    expect(locked.dinner).toEqual({ kind: 'custom', nutrients: null, label: 'Recipe' });
  });
});

describe('dayPlanFromRows', () => {
  it('turns unpinned planned rows into suggestions and known hints into hint items', () => {
    const hint = makeHint('snack', { ...DAY_TARGETS, kcal: 200, protein_g: 10 }, [], null);
    const plan = dayPlanFromRows(
      '2026-12-16',
      [
        row({ slot: 'breakfast', status: 'eaten', recipeId: BREAKFAST.id }),
        row({ slot: 'lunch', recipeId: LUNCH.id, servings: 1.5 }),
        row({ slot: 'dinner', recipeId: 'gone' }),
      ],
      BY_ID,
      DAY_TARGETS,
      { snack: hint },
    );
    expect(plan.items.breakfast).toEqual({ kind: 'recipe', recipe: BREAKFAST, servings: 1 });
    expect(plan.items.lunch).toEqual({
      kind: 'suggested',
      recipe: LUNCH,
      servings: 1.5,
      score: 0,
    });
    expect(plan.items.dinner).toBeUndefined();
    expect(plan.items.snack).toEqual({ kind: 'hint', hint });
    expect(plan.slotTargets.snack!.kcal).toBe(200);
  });

  it('feeds replanAfterChange: skipping lunch re-plans only the later open slots', () => {
    const rows = [
      row({ slot: 'breakfast', status: 'eaten', recipeId: BREAKFAST.id }),
      row({ slot: 'lunch', recipeId: LUNCH.id }),
      row({ slot: 'snack', recipeId: SNACK.id }),
      row({ slot: 'dinner', recipeId: DINNER.id, pinned: true }),
    ];
    const input = baseInput({ recipes: RECIPES });
    const plan = dayPlanFromRows('2026-12-16', rows, BY_ID, DAY_TARGETS);
    const next = replanAfterChange(plan, { kind: 'skipped', slot: 'lunch' }, input);
    expect(next.items.lunch).toEqual({ kind: 'skipped' });
    expect(next.items.dinner).toEqual({ kind: 'recipe', recipe: DINNER, servings: 1 });
    const writes = writesFromPlan(next, laterReplaceableSlots(rows, 'lunch'));
    expect(writes.map((w) => w.slot)).toEqual(['snack']);
  });
});

describe('writesFromPlan', () => {
  it('writes suggestions with their reasons, and hints, for the given slots only', () => {
    const input = baseInput({
      recipes: [BREAKFAST, LUNCH, DINNER_IRON],
      phase: 'menstrual',
      locked: { breakfast: { kind: 'skipped' } },
    });
    const plan = recommendDay(input);
    const writes = writesFromPlan(plan, ['lunch', 'snack', 'dinner']);
    expect(writes).toEqual([
      expect.objectContaining({ slot: 'lunch', kind: 'suggest', recipeId: LUNCH.id }),
      expect.objectContaining({ slot: 'snack', kind: 'hint' }),
      expect.objectContaining({ slot: 'dinner', kind: 'suggest', recipeId: DINNER_IRON.id }),
    ]);
    const dinner = writes[2];
    expect(dinner.kind === 'suggest' && dinner.reasons).toContain('Iron-rich for your period');
  });

  it('skips slots outside the list', () => {
    const plan = recommendDay(baseInput());
    expect(writesFromPlan(plan, [])).toEqual([]);
  });
});

describe('fallbackReasons', () => {
  it('recomputes phase reasons without serving notes', () => {
    const reasons = fallbackReasons(DINNER_IRON, 'dinner', baseInput({ phase: 'menstrual' }));
    expect(reasons).toContain('Iron-rich for your period');
    expect(reasons.some((r) => r.endsWith('servings'))).toBe(false);
  });
});

describe('rowsTotals', () => {
  it('adds eaten and planned recipes and known custom nutrients, not skipped ones', () => {
    const totals = rowsTotals(
      [
        row({ slot: 'breakfast', status: 'eaten', recipeId: BREAKFAST.id }),
        row({ slot: 'lunch', status: 'skipped', recipeId: LUNCH.id }),
        row({ slot: 'dinner', recipeId: DINNER.id, servings: 2 }),
        row({ slot: 'snack', status: 'custom', customNutrients: { kcal: 90, protein_g: 3 } }),
      ],
      BY_ID,
    );
    expect(totals.kcal).toBe(500 + 1400 + 90);
    expect(totals.protein_g).toBe(25 + 70 + 3);
    expect(totals.iron_mg).toBe(2);
  });
});
