import { buildSavePayload } from '@/data/recipes';
import { emptyNutrients } from '@/domain/nutrition/macros';

import {
  draftToForm,
  emptyIngredient,
  emptyRecipeForm,
  formToDraft,
  ingredientGrams,
  needsTypedGrams,
  parseNum,
  type RecipeForm,
} from './recipeForm';

const oil = { ...emptyNutrients(), kcal: 884, fat_g: 100 };

function form(): RecipeForm {
  const f = emptyRecipeForm();
  f.title = 'Stir-fry';
  f.servings = '2';
  f.prep_min = '10';
  f.ingredients = [
    {
      ...emptyIngredient(),
      name: 'Beef',
      food_ref: 'afcd:1',
      qty: '300',
      unit: 'g',
      foodNutrients: { ...emptyNutrients(), kcal: 100, iron_mg: 2 },
    },
    {
      ...emptyIngredient(),
      name: 'Olive oil',
      food_ref: 'afcd:2',
      qty: '1',
      unit: 'tbsp',
      foodNutrients: oil,
      portions: [{ label: '100 ml', grams: 92 }],
    },
    emptyIngredient(),
  ];
  return f;
}

describe('parseNum', () => {
  it('parses numbers, blanks and junk', () => {
    expect(parseNum('')).toBeNull();
    expect(parseNum(' 1.5 ')).toBe(1.5);
    expect(parseNum('1,5')).toBe(1.5);
    expect(parseNum('abc')).toBeNaN();
  });
});

describe('ingredient grams', () => {
  it('uses the food density for volumes', () => {
    expect(ingredientGrams(form().ingredients[1])).toBeCloseTo(13.8);
  });

  it('asks for grams when a piece has no matching portion', () => {
    const row = { ...emptyIngredient(), name: 'Egg', qty: '2', unit: 'piece' as const };
    expect(needsTypedGrams(row)).toBe(true);
    expect(ingredientGrams(row)).toBeNull();
    expect(ingredientGrams({ ...row, grams: '100' })).toBe(100);
  });
});

describe('formToDraft', () => {
  it('maps a valid form and drops blank rows', () => {
    const r = formToDraft(form());
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    expect(r.draft.title).toBe('Stir-fry');
    expect(r.draft.prep_min).toBe(10);
    expect(r.draft.cook_min).toBeNull();
    expect(r.draft.ingredients).toHaveLength(2);
    expect(r.draft.ingredients[1]).toMatchObject({ unit: 'tbsp', qty: 1 });
    const ns = buildSavePayload(r.draft).recipe.nutrients_per_serving as Record<string, number>;
    expect(ns.kcal).toBeCloseTo((300 + 13.8 * 8.84) / 2, 1);
    expect(ns.iron_mg).toBeCloseTo(3);
  });

  it('reports field errors with row keys', () => {
    const f = form();
    f.title = ' ';
    f.servings = '0';
    f.prep_min = '2.5';
    f.ingredients[0] = { ...f.ingredients[0], qty: 'lots' };
    const r = formToDraft(f);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.title).toBe('Add a title');
    expect(r.errors.servings).toBe('Servings must be more than 0');
    expect(r.errors.prep_min).toBe('Prep time must be a whole number');
    expect(r.errors[`ingredients.${f.ingredients[0].key}.qty`]).toBe('Quantity must be a number');
  });

  it('uses manual per-100 g nutrients for a row and the recipe override', () => {
    const f = form();
    f.ingredients[0] = {
      ...f.ingredients[0],
      manual: true,
      manualValues: { kcal: '200', protein_g: '', carbs_g: '', fat_g: '', iron_mg: '' },
    };
    f.manual_override = true;
    f.manualValues = { kcal: '500', protein_g: '40', carbs_g: '', fat_g: '', iron_mg: '5' };
    const r = formToDraft(f);
    if (!r.ok) throw new Error('invalid');
    expect(r.draft.ingredients[0].nutrients?.kcal).toBe(200);
    expect(r.draft.ingredients[0].manual).toBe(true);
    expect(r.draft.manual_nutrients).toEqual({
      kcal: 500,
      protein_g: 40,
      carbs_g: null,
      fat_g: null,
      iron_mg: 5,
    });
  });

  it('round-trips through draftToForm', () => {
    const r = formToDraft(form());
    if (!r.ok) throw new Error('invalid');
    const back = draftToForm({ ...r.draft, id: 'r1' });
    expect(back.id).toBe('r1');
    expect(back.ingredients[1]).toMatchObject({ name: 'Olive oil', qty: '1', unit: 'tbsp' });
    expect(back.ingredients[1].grams).toBe('13.8');
  });
});
