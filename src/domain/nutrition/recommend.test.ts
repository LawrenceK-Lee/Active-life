import { seasonFor } from '@/domain/season';
import { hemisphereFor } from './hemisphere';
import {
  HINT_THRESHOLD,
  NULL_KCAL_FIT,
  proteinSuggestions,
  recommendDay,
  type DayPlan,
  type PlanItem,
  type Slot,
} from './recommend';
import type { MacroSet } from './targets';
import {
  BREAKFAST,
  DAY_TARGETS,
  DINNER,
  DINNER_IRON,
  LUNCH,
  SNACK,
  baseInput,
  macros,
  recipe,
} from './test-helpers';

const DINNER_TARGETS: MacroSet = {
  kcal: 700,
  protein_g: 35,
  carbs_g: 79,
  fat_g: 23,
  fibre_g: 8,
  iron_mg: 6,
};

function recipeId(item: PlanItem | undefined): string | null {
  return item && (item.kind === 'suggested' || item.kind === 'recipe') ? item.recipe.id : null;
}

function suggestedIds(plan: DayPlan): string[] {
  return (Object.values(plan.items) as PlanItem[]).map(recipeId).filter((x): x is string => !!x);
}

describe('recommendDay — basics', () => {
  it('fills every slot with the best-fitting recipe', () => {
    const plan = recommendDay(baseInput());
    expect(recipeId(plan.items.breakfast)).toBe(BREAKFAST.id);
    expect(recipeId(plan.items.lunch)).toBe(LUNCH.id);
    expect(recipeId(plan.items.snack)).toBe(SNACK.id);
    expect(recipeId(plan.items.dinner)).toBe(DINNER.id);
    expect(plan.totals.kcal).toBeCloseTo(2000);
    expect(plan.remaining).toEqual(DAY_TARGETS);
    expect(plan.slotTargets.dinner!.kcal).toBeCloseTo(700);
    expect(plan.reasons.dinner).toContain('Fits your remaining targets');
  });

  it('gives all hints with diet-fitting protein suggestions when there are no recipes', () => {
    const vegan = recommendDay(baseInput({ recipes: [], dietFlags: ['vegan'] }));
    for (const slot of ['breakfast', 'lunch', 'dinner', 'snack'] as Slot[]) {
      const item = vegan.items[slot];
      expect(item?.kind).toBe('hint');
      if (item?.kind !== 'hint') continue;
      expect(item.hint.slot).toBe(slot);
      expect(item.hint.suggestions).toEqual(['tofu', 'tempeh', 'lentils', 'chickpeas', 'edamame']);
    }
    const dinner = vegan.items.dinner;
    if (dinner?.kind !== 'hint') throw new Error('expected a hint');
    expect(dinner.hint.kcal).toBe(700);
    expect(dinner.hint.protein_g).toBe(35);
    expect(dinner.hint.message).toBe(
      'No recipe fits — try a ~700 kcal dinner with ~35 g protein (e.g. tofu, tempeh, lentils).',
    );

    const veg = recommendDay(baseInput({ recipes: [], dietFlags: ['vegetarian'] }));
    const vegLunch = veg.items.lunch;
    if (vegLunch?.kind !== 'hint') throw new Error('expected a hint');
    expect(vegLunch.hint.suggestions).toEqual([
      'eggs',
      'Greek yoghurt',
      'tofu',
      'lentils',
      'chickpeas',
    ]);
    expect(veg.totals.kcal).toBe(0);
  });

  it('puts iron-rich sources first during a period and respects diet flags', () => {
    expect(proteinSuggestions([], 'menstrual').slice(0, 4)).toEqual([
      'beef',
      'lentils',
      'spinach',
      'tofu',
    ]);
    expect(proteinSuggestions(['vegan'], 'menstrual')).not.toContain('beef');
    expect(proteinSuggestions(['vegan'], 'menstrual')[0]).toBe('lentils');
    expect(proteinSuggestions(['vegetarian', 'dairy_free'], null)).not.toContain('Greek yoghurt');
    expect(proteinSuggestions([], null)).toEqual([
      'chicken',
      'beef',
      'salmon',
      'eggs',
      'Greek yoghurt',
    ]);
  });

  it('filters recipes by diet flags', () => {
    const meat = recipe('d-steak', macros(700, 35, 79, 23), ['dinner']);
    const veg = recipe('d-dal', macros(650, 28, 85, 20), ['dinner'], ['vegetarian']);
    const input = { targets: DINNER_TARGETS, slots: ['dinner'] as Slot[], recipes: [meat, veg] };
    expect(recipeId(recommendDay(baseInput(input)).items.dinner)).toBe(meat.id);
    expect(
      recipeId(recommendDay(baseInput({ ...input, dietFlags: ['vegetarian'] })).items.dinner),
    ).toBe(veg.id);
    expect(
      recommendDay(baseInput({ ...input, dietFlags: ['gluten_free'] })).items.dinner?.kind,
    ).toBe('hint');
  });

  it('only uses recipes listed for the slot; untyped recipes go to lunch and dinner', () => {
    const untyped = recipe('any', macros(500, 25, 56, 17), []);
    const plan = recommendDay(baseInput({ recipes: [untyped], slots: ['breakfast', 'lunch'] }));
    expect(plan.items.breakfast?.kind).toBe('hint');
    expect(recipeId(plan.items.lunch)).toBe(untyped.id);
    expect(plan.items.dinner).toBeUndefined();
    expect(plan.items.snack).toBeUndefined();
  });
});

describe('recommendDay — bonuses', () => {
  it('switches the dinner pick to an iron-rich recipe in the menstrual phase', () => {
    const follicular = recommendDay(baseInput({ phase: 'follicular' }));
    const menstrual = recommendDay(baseInput({ phase: 'menstrual' }));
    expect(recipeId(follicular.items.dinner)).toBe(DINNER.id);
    expect(recipeId(menstrual.items.dinner)).toBe(DINNER_IRON.id);
    expect(menstrual.reasons.dinner).toContain('Iron-rich for your period');
    // No phase logic without cycle tracking (phase null).
    expect(recipeId(recommendDay(baseInput({ phase: null })).items.dinner)).toBe(DINNER.id);
  });

  it('counts the high-iron tag as iron-rich', () => {
    const tagged = recipe('d-tagged', macros(720, 38, 75, 25), ['dinner'], ['high-iron']);
    const plan = recommendDay(
      baseInput({ phase: 'menstrual', recipes: [BREAKFAST, LUNCH, SNACK, DINNER, tagged] }),
    );
    expect(recipeId(plan.items.dinner)).toBe(tagged.id);
  });

  it('prefers magnesium or complex carbs in the luteal phase', () => {
    const plain = recipe('d-plain', macros(700, 35, 79, 23), ['dinner']);
    const mg = recipe('d-mg', macros(720, 38, 75, 25, { magnesium_mg: 120 }), ['dinner']);
    const input = { targets: DINNER_TARGETS, slots: ['dinner'] as Slot[], recipes: [plain, mg] };
    expect(recipeId(recommendDay(baseInput(input)).items.dinner)).toBe(plain.id);
    const luteal = recommendDay(baseInput({ ...input, phase: 'luteal' }));
    expect(recipeId(luteal.items.dinner)).toBe(mg.id);
    expect(luteal.reasons.dinner).toContain('Magnesium-rich for your luteal phase');
  });

  it('flips the season bonus between hemispheres', () => {
    const warming = recipe('d-a-soup', macros(700, 35, 79, 23), ['dinner'], ['warming']);
    const fresh = recipe('d-b-salad', macros(700, 35, 79, 23), ['dinner'], ['fresh']);
    const july = new Date(2026, 6, 15);
    const input = {
      targets: DINNER_TARGETS,
      slots: ['dinner'] as Slot[],
      recipes: [warming, fresh],
    };

    const au = recommendDay(baseInput({ ...input, season: seasonFor(july, hemisphereFor('AU')) }));
    const gb = recommendDay(baseInput({ ...input, season: seasonFor(july, hemisphereFor('GB')) }));
    expect(recipeId(au.items.dinner)).toBe(warming.id);
    expect(au.reasons.dinner).toContain('Warming for winter');
    expect(recipeId(gb.items.dinner)).toBe(fresh.id);
    expect(gb.reasons.dinner).toContain('Fresh for summer');
  });

  it('prefers protein-dense recipes on moderate or hard training days', () => {
    const carby = recipe('d-carby', macros(700, 28, 79, 23), ['dinner']); // 16% protein kcal
    const lean = recipe('d-lean', macros(700, 44, 79, 23), ['dinner']); // 25% protein kcal
    const input = { targets: DINNER_TARGETS, slots: ['dinner'] as Slot[], recipes: [carby, lean] };
    expect(recipeId(recommendDay(baseInput(input)).items.dinner)).toBe(carby.id);
    expect(
      recipeId(recommendDay(baseInput({ ...input, trainingIntensity: 'light' })).items.dinner),
    ).toBe(carby.id);
    const hard = recommendDay(baseInput({ ...input, trainingIntensity: 'hard' }));
    expect(recipeId(hard.items.dinner)).toBe(lean.id);
    expect(hard.reasons.dinner).toContain('High protein for training day');
  });
});

describe('recommendDay — variety, duplicates, null kcal', () => {
  const exact = recipe('d-exact', macros(700, 35, 79, 23), ['dinner']);
  const off = recipe('d-off', macros(980, 49, 110.6, 32.2), ['dinner']); // 40% over on everything
  const input = { targets: DINNER_TARGETS, slots: ['dinner'] as Slot[], recipes: [exact, off] };

  it('penalises recipes used yesterday strongly and within 3 days mildly', () => {
    expect(recipeId(recommendDay(baseInput(input)).items.dinner)).toBe(exact.id);
    expect(
      recipeId(
        recommendDay(baseInput({ ...input, recentRecipeIds: { 'd-exact': 3 } })).items.dinner,
      ),
    ).toBe(exact.id);
    expect(
      recipeId(
        recommendDay(baseInput({ ...input, recentRecipeIds: { 'd-exact': 1 } })).items.dinner,
      ),
    ).toBe(off.id);
    expect(
      recipeId(
        recommendDay(baseInput({ ...input, recentRecipeIds: { 'd-exact': 5 } })).items.dinner,
      ),
    ).toBe(exact.id);
  });

  it('breaks an equal fit with the mild penalty', () => {
    const twin = recipe('d-twin', macros(700, 35, 79, 23), ['dinner']);
    const tie = { targets: DINNER_TARGETS, slots: ['dinner'] as Slot[], recipes: [exact, twin] };
    expect(
      recipeId(recommendDay(baseInput({ ...tie, recentRecipeIds: { 'd-exact': 2 } })).items.dinner),
    ).toBe(twin.id);
    expect(
      recipeId(recommendDay(baseInput({ ...tie, recentRecipeIds: { 'd-twin': 2 } })).items.dinner),
    ).toBe(exact.id);
    // Three days ago is milder than two days ago.
    expect(
      recipeId(
        recommendDay(baseInput({ ...tie, recentRecipeIds: { 'd-exact': 3, 'd-twin': 2 } })).items
          .dinner,
      ),
    ).toBe(exact.id);
    expect(
      recipeId(
        recommendDay(baseInput({ ...tie, recentRecipeIds: { 'd-exact': 2, 'd-twin': 3 } })).items
          .dinner,
      ),
    ).toBe(twin.id);
  });

  it('never picks the same recipe twice in a day', () => {
    const anytime = recipe('anytime', macros(500, 25, 56, 17), [
      'breakfast',
      'lunch',
      'dinner',
      'snack',
    ]);
    const plan = recommendDay(baseInput({ recipes: [anytime] }));
    expect(suggestedIds(plan)).toEqual(['anytime']);
    expect(Object.values(plan.items).filter((i) => i?.kind === 'hint')).toHaveLength(3);

    const many = recommendDay(
      baseInput({
        recipes: [
          BREAKFAST,
          LUNCH,
          SNACK,
          DINNER,
          anytime,
          recipe('x1', macros(600, 30, 67, 20), ['lunch', 'dinner']),
        ],
      }),
    );
    const ids = suggestedIds(many);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('excludes a locked recipe from the other slots', () => {
    const anytime = recipe('anytime', macros(500, 25, 56, 17), ['breakfast', 'lunch']);
    const plan = recommendDay(
      baseInput({
        recipes: [anytime],
        slots: ['breakfast', 'lunch'],
        locked: { breakfast: { kind: 'recipe', recipe: anytime, servings: 1 } },
      }),
    );
    expect(plan.items.lunch?.kind).toBe('hint');
  });

  it('de-prioritises recipes with unknown kcal but still uses them when nothing else fits', () => {
    const unknown = recipe('d-unknown', macros(null, 0, 0, 0), ['dinner']);
    const fair = recipe('d-fair', macros(840, 42, 95, 28), ['dinner']); // 20% over
    const both = recommendDay(
      baseInput({ targets: DINNER_TARGETS, slots: ['dinner'], recipes: [unknown, fair] }),
    );
    expect(recipeId(both.items.dinner)).toBe(fair.id);

    const alone = recommendDay(
      baseInput({ targets: DINNER_TARGETS, slots: ['dinner'], recipes: [unknown] }),
    );
    const item = alone.items.dinner;
    expect(item?.kind).toBe('suggested');
    if (item?.kind === 'suggested') expect(item.score).toBeCloseTo(NULL_KCAL_FIT);
    expect(alone.reasons.dinner).toContain('No nutrition info yet');
  });
});

describe('recommendDay — hint threshold', () => {
  const scaled = (id: string, f: number) =>
    recipe(id, macros(700 * f, 35 * f, 79 * f, 23 * f), ['dinner']);
  const only = (r: ReturnType<typeof scaled>) =>
    recommendDay(baseInput({ targets: DINNER_TARGETS, slots: ['dinner'], recipes: [r] })).items
      .dinner;

  it(`suggests a recipe scoring at or below ${HINT_THRESHOLD}`, () => {
    const item = only(scaled('near', 1.85)); // 85% over on every macro
    expect(item?.kind).toBe('suggested');
    if (item?.kind === 'suggested') expect(item.score).toBeCloseTo(0.85);
  });

  it(`returns a hint when the best score is above ${HINT_THRESHOLD}`, () => {
    expect(only(scaled('far', 1.95))?.kind).toBe('hint');
    expect(only(scaled('huge', 3))?.kind).toBe('hint');
  });

  it('scales servings to fit a small recipe', () => {
    const item = only(scaled('half', 0.5));
    expect(item).toMatchObject({ kind: 'suggested', servings: 2 });
  });
});

describe('recommendDay — locked slots', () => {
  it('redistributes a skipped slot across the open slots', () => {
    const open = recommendDay(baseInput());
    const skipped = recommendDay(baseInput({ locked: { breakfast: { kind: 'skipped' } } }));
    expect(skipped.items.breakfast).toEqual({ kind: 'skipped' });
    expect(skipped.remaining.kcal).toBe(2000);
    expect(skipped.slotTargets.breakfast).toBeUndefined();
    expect(skipped.slotTargets.dinner!.kcal).toBeCloseTo((2000 * 0.35) / 0.75);
    expect(skipped.slotTargets.dinner!.kcal).toBeGreaterThan(open.slotTargets.dinner!.kcal);
  });

  it('subtracts a locked recipe and custom items from the remaining targets', () => {
    const eaten = recommendDay(
      baseInput({
        locked: {
          breakfast: {
            kind: 'recipe',
            recipe: { ...BREAKFAST, perServing: macros(800, 40, 90, 27) },
            servings: 1,
          },
        },
      }),
    );
    expect(eaten.remaining.kcal).toBe(1200);
    expect(eaten.remaining.protein_g).toBe(60);
    expect(eaten.slotTargets.dinner!.kcal).toBeCloseTo((1200 * 0.35) / 0.75);
    expect(eaten.totals.kcal).toBeGreaterThanOrEqual(800);

    const custom = recommendDay(
      baseInput({
        locked: {
          lunch: { kind: 'custom', label: 'Cafe', nutrients: { kcal: 900, protein_g: 20 } },
        },
      }),
    );
    expect(custom.remaining.kcal).toBe(1100);
    expect(custom.remaining.protein_g).toBe(80);
    expect(custom.remaining.carbs_g).toBe(225); // missing nutrients count as 0
  });

  it('estimates a custom item without nutrients as the slot share', () => {
    const plan = recommendDay(
      baseInput({ locked: { lunch: { kind: 'custom', label: '?', nutrients: null } } }),
    );
    expect(plan.remaining.kcal).toBeCloseTo(1400);
    expect(plan.slotTargets.dinner!.kcal).toBeCloseTo(700);
  });

  it('floors the remaining targets at 0', () => {
    const plan = recommendDay(
      baseInput({
        locked: {
          lunch: {
            kind: 'custom',
            label: 'Feast',
            nutrients: { kcal: 2500, protein_g: 120, carbs_g: 300, fat_g: 90 },
          },
        },
      }),
    );
    expect(plan.remaining.kcal).toBe(0);
    expect(plan.remaining.protein_g).toBe(0);
  });
});

describe('recommendDay — determinism', () => {
  it('returns the same plan for the same input and seed', () => {
    const recipes = [
      BREAKFAST,
      LUNCH,
      SNACK,
      DINNER,
      DINNER_IRON,
      recipe('d-twin', DINNER.perServing, ['dinner']),
      recipe('l-twin', LUNCH.perServing, ['lunch']),
    ];
    expect(recommendDay(baseInput({ recipes, seed: 7 }))).toEqual(
      recommendDay(baseInput({ recipes, seed: 7 })),
    );
  });

  it('breaks exact ties by seed, reaching both options across seeds', () => {
    const a = recipe('d-a', macros(700, 35, 79, 23), ['dinner']);
    const b = recipe('d-b', macros(700, 35, 79, 23), ['dinner']);
    const picks = new Set<string | null>();
    for (let seed = 1; seed <= 20; seed++) {
      const plan = recommendDay(
        baseInput({ targets: DINNER_TARGETS, slots: ['dinner'], recipes: [a, b], seed }),
      );
      picks.add(recipeId(plan.items.dinner));
      // Input order does not matter.
      const swapped = recommendDay(
        baseInput({ targets: DINNER_TARGETS, slots: ['dinner'], recipes: [b, a], seed }),
      );
      expect(recipeId(swapped.items.dinner)).toBe(recipeId(plan.items.dinner));
    }
    expect(picks).toEqual(new Set(['d-a', 'd-b']));
  });
});
