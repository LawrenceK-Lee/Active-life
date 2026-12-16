import { emptyNutrients } from '@/domain/nutrition/macros';
import type { Nutrients } from '@/domain/nutrition/types';

import {
  buildSavePayload,
  computeServingNutrients,
  draftFromRecipe,
  normaliseTagName,
  recipeImagePath,
  toRecipeIngredient,
  toRecipeSummary,
  totalMinutes,
  type RecipeDraft,
} from './recipes';

function n(partial: Partial<Nutrients>): Nutrients {
  return { ...emptyNutrients(), ...partial };
}

const beef = n({ kcal: 107.553, protein_g: 22.6, fat_g: 1.8, carbs_g: 0, iron_mg: 2.1 });
const broccoli = n({ kcal: 32.027, protein_g: 4.4, fat_g: 0.4, carbs_g: 1.8, iron_mg: 0.72 });

function draft(overrides: Partial<RecipeDraft> = {}): RecipeDraft {
  return {
    title: '  Beef & broccoli stir-fry ',
    servings: 2,
    prep_min: 10,
    cook_min: 15,
    instructions: '  Stir-fry.  ',
    image_url: null,
    tags: ['asian', 'high-protein', 'asian'],
    meal_types: ['dinner'],
    manual_override: false,
    manual_nutrients: null,
    ingredients: [
      {
        food_ref: 'afcd:F000739',
        name: 'Beef, rump steak, lean, raw',
        qty: 300,
        unit: 'g',
        grams: 300,
        nutrients: beef,
        manual: false,
      },
      {
        food_ref: 'afcd:F001905',
        name: 'Broccoli, fresh, raw',
        qty: 200,
        unit: 'g',
        grams: 200,
        nutrients: broccoli,
        manual: false,
      },
      {
        food_ref: null,
        name: 'Salt',
        qty: null,
        unit: null,
        grams: null,
        nutrients: null,
        manual: false,
      },
      { food_ref: null, name: '   ', qty: 1, unit: 'g', grams: 1, nutrients: null, manual: false },
    ],
    ...overrides,
  };
}

describe('buildSavePayload', () => {
  it('maps the recipe row with computed per-serving nutrients', () => {
    const { recipe } = buildSavePayload(draft());
    expect(recipe.title).toBe('Beef & broccoli stir-fry');
    expect(recipe.instructions).toBe('Stir-fry.');
    expect(recipe.tags).toEqual(['asian', 'high-protein']);
    expect(recipe.meal_types).toEqual(['dinner']);
    expect(recipe.manual_override).toBe(false);
    const ns = recipe.nutrients_per_serving as Record<string, unknown>;
    expect(ns.kcal).toBeCloseTo((322.659 + 64.054) / 2, 2);
    expect(ns.iron_mg).toBeCloseTo((6.3 + 1.44) / 2, 3);
    expect(ns.fibre_g).toBeNull();
    expect(ns.coverage).toBe(1);
    expect(ns.sources).toEqual(['afcd']);
  });

  it('maps ingredient rows in order and drops blank names', () => {
    const { ingredients } = buildSavePayload(draft());
    expect(ingredients).toHaveLength(3);
    expect(ingredients.map((i) => i.position)).toEqual([0, 1, 2]);
    expect(ingredients[0]).toMatchObject({
      food_ref: 'afcd:F000739',
      qty: 300,
      unit: 'g',
      grams: 300,
    });
    expect((ingredients[0].nutrients as Record<string, unknown>).kcal).toBe(107.553);
    expect(ingredients[2]).toMatchObject({ food_ref: null, name: 'Salt', nutrients: null });
  });

  it('flags manual ingredient nutrients and leaves them out of sources', () => {
    const d = draft();
    d.ingredients[1] = { ...d.ingredients[1], manual: true, food_ref: null };
    const { ingredients, recipe } = buildSavePayload(d);
    expect((ingredients[1].nutrients as Record<string, unknown>).manual).toBe(true);
    expect((recipe.nutrients_per_serving as Record<string, unknown>).sources).toEqual(['afcd']);
  });

  it('uses the manual per-serving override when on', () => {
    const { recipe } = buildSavePayload(
      draft({
        manual_override: true,
        manual_nutrients: { kcal: 520, protein_g: 42, carbs_g: null, fat_g: 19, iron_mg: 6.1 },
      }),
    );
    expect(recipe.nutrients_per_serving).toMatchObject({
      kcal: 520,
      protein_g: 42,
      carbs_g: null,
      fat_g: 19,
      iron_mg: 6.1,
      coverage: 1,
      sources: [],
    });
  });

  it('stores null nutrients when nothing is known', () => {
    const d = draft({
      ingredients: [
        {
          food_ref: null,
          name: 'Mystery',
          qty: 1,
          unit: 'g',
          grams: 1,
          nutrients: null,
          manual: false,
        },
      ],
    });
    expect(buildSavePayload(d).recipe.nutrients_per_serving).toBeNull();
  });

  it('reports partial coverage', () => {
    const d = draft();
    d.ingredients[1] = { ...d.ingredients[1], food_ref: null, nutrients: null };
    expect(computeServingNutrients(d)?.coverage).toBeCloseTo(0.6);
  });
});

describe('row mapping', () => {
  it('reads recipe and ingredient rows', () => {
    const summary = toRecipeSummary({
      id: 'r1',
      owner_id: 'u1',
      title: 'T',
      servings: 2,
      prep_min: 5,
      cook_min: null,
      image_url: null,
      tags: ['asian'],
      meal_types: ['dinner', 'brunch'],
      nutrients_per_serving: { kcal: 250, coverage: 0.5, sources: ['afcd'] },
      manual_override: false,
    });
    expect(summary.meal_types).toEqual(['dinner']);
    expect(summary.nutrients?.kcal).toBe(250);
    expect(summary.nutrients?.coverage).toBe(0.5);
    expect(totalMinutes(summary)).toBe(5);
    expect(totalMinutes({ prep_min: null, cook_min: null })).toBeNull();

    const ing = toRecipeIngredient({
      id: 'i1',
      position: 0,
      food_ref: null,
      name: 'Oil',
      qty: 1,
      unit: 'tbsp',
      grams: 13.8,
      nutrients: { kcal: 884, manual: true },
    });
    expect(ing.manual).toBe(true);
    expect(ing.nutrients?.kcal).toBe(884);
  });

  it('round-trips a saved recipe into an editor draft', () => {
    const d = draft({ manual_override: true, manual_nutrients: { kcal: 500 } });
    const { recipe, ingredients } = buildSavePayload(d);
    const back = draftFromRecipe({
      ...toRecipeSummary({
        id: 'r1',
        owner_id: 'u1',
        title: recipe.title,
        servings: recipe.servings!,
        prep_min: recipe.prep_min ?? null,
        cook_min: recipe.cook_min ?? null,
        image_url: null,
        tags: recipe.tags!,
        meal_types: recipe.meal_types!,
        nutrients_per_serving: recipe.nutrients_per_serving ?? null,
        manual_override: true,
      }),
      instructions: recipe.instructions ?? null,
      ingredients: ingredients.map((i, k) =>
        toRecipeIngredient({
          id: `i${k}`,
          position: i.position!,
          food_ref: i.food_ref ?? null,
          name: i.name,
          qty: i.qty ?? null,
          unit: i.unit ?? null,
          grams: i.grams ?? null,
          nutrients: i.nutrients ?? null,
        }),
      ),
    });
    expect(back.id).toBe('r1');
    expect(back.manual_nutrients?.kcal).toBe(500);
    expect(back.ingredients[0].nutrients?.iron_mg).toBe(2.1);
    expect(back.ingredients).toHaveLength(3);
  });
});

describe('helpers', () => {
  it('normalises tag names', () => {
    expect(normaliseTagName('  Meal Prep ')).toBe('meal-prep');
  });

  it('extracts storage paths from public URLs', () => {
    expect(
      recipeImagePath('http://127.0.0.1:54321/storage/v1/object/public/recipe-images/u1/abc.jpg'),
    ).toBe('u1/abc.jpg');
    expect(recipeImagePath('https://example.com/x.jpg')).toBeNull();
    expect(recipeImagePath(null)).toBeNull();
  });
});
