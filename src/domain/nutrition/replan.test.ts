import { recommendDay, type PlanItem, type Slot } from './recommend';
import { replanAfterChange, swapOptions } from './replan';
import { BREAKFAST, DINNER, LUNCH, SNACK, baseInput, macros, recipe } from './test-helpers';

const BIG_LUNCH = recipe('l-big', macros(830, 41.5, 93.4, 27.8), ['lunch']);
const BIG_DINNER = recipe('d-big', macros(970, 48.5, 109, 32.5), ['dinner']);
const RECIPES = [BREAKFAST, LUNCH, SNACK, DINNER, BIG_LUNCH, BIG_DINNER];

function recipeId(item: PlanItem | undefined): string | null {
  return item && (item.kind === 'suggested' || item.kind === 'recipe') ? item.recipe.id : null;
}

describe('replanAfterChange', () => {
  const eatenSnack = { kind: 'recipe' as const, recipe: SNACK, servings: 1 };
  const input = baseInput({ recipes: RECIPES, locked: { snack: eatenSnack } });
  const plan = recommendDay(input);

  it('starts from a plan sized for a normal breakfast', () => {
    expect(recipeId(plan.items.breakfast)).toBe(BREAKFAST.id);
    expect(recipeId(plan.items.lunch)).toBe(LUNCH.id);
    expect(recipeId(plan.items.dinner)).toBe(DINNER.id);
  });

  it('skipping breakfast raises the later targets and re-suggests lunch and dinner', () => {
    const next = replanAfterChange(plan, { kind: 'skipped', slot: 'breakfast' }, input);
    expect(next.items.breakfast).toEqual({ kind: 'skipped' });
    expect(next.items.snack).toBe(eatenSnack); // eaten item untouched
    expect(next.slotTargets.lunch!.kcal).toBeGreaterThan(plan.slotTargets.lunch!.kcal);
    expect(next.slotTargets.dinner!.kcal).toBeGreaterThan(plan.slotTargets.dinner!.kcal);
    expect(next.slotTargets.lunch!.protein_g).toBeGreaterThan(plan.slotTargets.lunch!.protein_g);
    expect(recipeId(next.items.lunch)).toBe(BIG_LUNCH.id);
    expect(recipeId(next.items.dinner)).toBe(BIG_DINNER.id);
    expect(next.items.lunch?.kind).toBe('suggested');
  });

  it('keeps earlier open slots and re-suggests only later ones', () => {
    const open = recommendDay(baseInput({ recipes: RECIPES }));
    const next = replanAfterChange(
      open,
      {
        kind: 'custom',
        slot: 'lunch',
        label: 'Salad bar',
        nutrients: { kcal: 300, protein_g: 15, carbs_g: 34, fat_g: 10 },
      },
      baseInput({ recipes: RECIPES }),
    );
    expect(next.items.breakfast).toEqual(open.items.breakfast); // earlier: kept as suggested
    expect(next.items.breakfast?.kind).toBe('suggested');
    expect(next.reasons.breakfast).toEqual(open.reasons.breakfast);
    expect(next.items.lunch).toEqual({
      kind: 'custom',
      label: 'Salad bar',
      nutrients: { kcal: 300, protein_g: 15, carbs_g: 34, fat_g: 10 },
    });
    expect(next.slotTargets.dinner!.kcal).toBeGreaterThan(open.slotTargets.dinner!.kcal);
    expect(recipeId(next.items.dinner)).toBe(BIG_DINNER.id);
  });

  it('marking a suggestion eaten locks it in and leaves earlier slots alone', () => {
    const open = recommendDay(baseInput({ recipes: RECIPES }));
    const next = replanAfterChange(
      open,
      { kind: 'eaten', slot: 'lunch' },
      baseInput({ recipes: RECIPES }),
    );
    expect(next.items.lunch).toEqual({ kind: 'recipe', recipe: LUNCH, servings: 1 });
    expect(next.items.breakfast).toEqual(open.items.breakfast);
    expect(recipeId(next.items.dinner)).toBe(DINNER.id);
    expect(next.totals.kcal).toBeCloseTo(open.totals.kcal);
  });

  it('a swap locks the chosen recipe in', () => {
    const open = recommendDay(baseInput({ recipes: RECIPES }));
    const next = replanAfterChange(
      open,
      { kind: 'swap', slot: 'dinner', recipe: BIG_DINNER, servings: 1 },
      baseInput({ recipes: RECIPES }),
    );
    expect(next.items.dinner).toEqual({ kind: 'recipe', recipe: BIG_DINNER, servings: 1 });
    for (const slot of ['breakfast', 'lunch', 'snack'] as Slot[]) {
      expect(next.items[slot]).toEqual(open.items[slot]);
    }
  });

  it('refuses to mark a hint eaten', () => {
    const empty = recommendDay(baseInput({ recipes: [] }));
    expect(() =>
      replanAfterChange(empty, { kind: 'eaten', slot: 'dinner' }, baseInput({ recipes: [] })),
    ).toThrow();
  });
});

describe('replanAfterChange servings vs the kcal target', () => {
  // The day from the end-to-end check: 820 + 520 + 640 + 260 = 2,240 kcal against 2,190.
  const B = recipe('b-820', macros(820, 40, 90, 30), ['breakfast']);
  const L = recipe('l-520', macros(520, 30, 60, 15), ['lunch']);
  const D = recipe('d-640', macros(640, 45, 60, 22), ['dinner']);
  const S = recipe('s-260', macros(260, 12, 30, 9), ['snack']);
  const targets = { kcal: 2190, protein_g: 150, carbs_g: 240, fat_g: 70, fibre_g: 25, iron_mg: 18 };
  const input = baseInput({ recipes: [B, L, D, S], targets });
  const suggested = (r: typeof B, servings = 1): PlanItem => ({
    kind: 'suggested',
    recipe: r,
    servings,
    score: 0,
  });
  const dayPlan = (items: Partial<Record<Slot, PlanItem>>) => ({
    ...recommendDay(input),
    items,
  });
  const servingsOf = (item: PlanItem | undefined) =>
    item && (item.kind === 'suggested' || item.kind === 'recipe') ? item.servings : null;

  it('skipping lunch never pushes the day further over target (2,240 → not 2,360)', () => {
    const plan = dayPlan({
      breakfast: { kind: 'recipe', recipe: B, servings: 1 },
      lunch: suggested(L),
      snack: suggested(S),
      dinner: suggested(D),
    });
    const next = replanAfterChange(plan, { kind: 'skipped', slot: 'lunch' }, input);
    expect(next.items.breakfast).toEqual({ kind: 'recipe', recipe: B, servings: 1 });
    expect(recipeId(next.items.dinner)).toBe(D.id);
    expect(recipeId(next.items.snack)).toBe(S.id);
    expect(next.totals.kcal).toBeLessThanOrEqual(2190);
    // Closest to 2,190 without going over: 820 + 260 + 640 × 1.5 = 2,040.
    expect(servingsOf(next.items.dinner)).toBe(1.5);
    expect(servingsOf(next.items.snack)).toBe(1);
    expect(next.totals.kcal).toBeCloseTo(2040);
    expect(next.reasons.dinner).toContain('1.5 servings');
    expect(next.reasons.dinner).not.toContain('2 servings');
  });

  it('scales up when the rest of the day falls well short', () => {
    const plan = dayPlan({
      breakfast: suggested(B),
      lunch: suggested(L),
      snack: suggested(S),
      dinner: suggested(D),
    });
    const next = replanAfterChange(plan, { kind: 'skipped', slot: 'breakfast' }, input);
    // 2,190 left for lunch + snack + dinner (1,420 at one serving each). The closest combination
    // not over target is 520 + 260 + 640 × 2 = 2,060.
    expect(next.totals.kcal).toBeCloseTo(2060);
    expect(servingsOf(next.items.dinner)).toBe(2);
    const scaledUp = (['lunch', 'snack', 'dinner'] as Slot[]).some(
      (s) => (servingsOf(next.items[s]) ?? 0) > 1,
    );
    expect(scaledUp).toBe(true);
  });

  it('leaves eaten and pinned items alone even when the day is over target', () => {
    const plan = dayPlan({
      breakfast: { kind: 'recipe', recipe: B, servings: 2 },
      lunch: suggested(L),
      snack: { kind: 'recipe', recipe: S, servings: 2 },
      dinner: { kind: 'recipe', recipe: D, servings: 2 },
    });
    const next = replanAfterChange(plan, { kind: 'eaten', slot: 'lunch' }, input);
    expect(next.items.breakfast).toEqual({ kind: 'recipe', recipe: B, servings: 2 });
    expect(next.items.lunch).toEqual({ kind: 'recipe', recipe: L, servings: 1 });
    expect(next.items.snack).toEqual({ kind: 'recipe', recipe: S, servings: 2 });
    expect(next.items.dinner).toEqual({ kind: 'recipe', recipe: D, servings: 2 });
    expect(next.totals.kcal).toBeCloseTo(1640 + 520 + 520 + 1280);
  });
});

describe('swapOptions', () => {
  const extra = [
    recipe('d-2', macros(690, 33, 80, 23), ['dinner']),
    recipe('d-3', macros(760, 40, 80, 26), ['dinner'], ['warming']),
    recipe('d-4', macros(500, 20, 60, 15), ['dinner']),
  ];
  const input = baseInput({ recipes: [...RECIPES, ...extra] });
  const plan = recommendDay(input);

  it('lists other dinner recipes, best first, without the current or used ones', () => {
    const options = swapOptions('dinner', plan, input);
    const ids = options.map((o) => o.recipe.id);
    expect(ids).not.toContain(DINNER.id);
    expect(ids).not.toContain(LUNCH.id);
    expect(ids[0]).toBe('d-2');
    for (let i = 1; i < options.length; i++)
      expect(options[i].score).toBeGreaterThanOrEqual(options[i - 1].score);
    for (const o of options) expect(Array.isArray(o.reasons)).toBe(true);
  });

  it('honours n', () => {
    expect(swapOptions('dinner', plan, input, 2)).toHaveLength(2);
    expect(swapOptions('dinner', plan, input, 0)).toHaveLength(0);
  });
});
