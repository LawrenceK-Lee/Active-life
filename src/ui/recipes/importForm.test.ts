import type { ImportedRecipe } from '@/domain/nutrition/importTypes';
import { emptyNutrients } from '@/domain/nutrition/macros';

import { importedToForm, type LinkedFood } from './importForm';

const recipe: ImportedRecipe = {
  title: 'Oat pancakes',
  servings: 2,
  prepMin: 5,
  cookMin: 10,
  ingredients: ['200 g oats', '2 large eggs', 'Salt, to taste'],
  instructions: ['Blend.', 'Fry.'],
  imageUrl: 'https://example.com/p.jpg',
  sourceUrl: 'https://example.com/p',
  nutrition: null,
  source: 'structured',
};

const oats: LinkedFood = {
  ref: 'usda:1',
  nutrients: { ...emptyNutrients(), kcal: 380, protein_g: 13, carbs_g: 67, fat_g: 7, iron_mg: 4 },
  portions: [],
};
const egg: LinkedFood = {
  ref: 'usda:2',
  nutrients: { ...emptyNutrients(), kcal: 140, protein_g: 12, carbs_g: 1, fat_g: 10, iron_mg: 2 },
  portions: [{ label: '1 large', grams: 50 }],
};

describe('importedToForm', () => {
  it('maps the recipe and links ingredients; no printed nutrition keeps the calculation', () => {
    const { form, fromSource, fromFoods, linked } = importedToForm(recipe, [oats, egg, null]);
    expect(form.title).toBe('Oat pancakes');
    expect(form.servings).toBe('2');
    expect(form.prep_min).toBe('5');
    expect(form.cook_min).toBe('10');
    expect(form.instructions).toBe('Blend.\nFry.');
    expect(form.image_url).toBe('https://example.com/p.jpg');
    expect(form.ingredients.map((r) => [r.name, r.qty, r.unit, r.food_ref])).toEqual([
      ['oats', '200', 'g', 'usda:1'],
      ['eggs', '2', 'piece', 'usda:2'],
      ['Salt, to taste', '', 'g', null],
    ]);
    expect(form.manual_override).toBe(false);
    expect(fromSource).toEqual([]);
    expect(fromFoods).toEqual(['kcal', 'protein_g', 'carbs_g', 'fat_g', 'iron_mg']);
    expect(linked).toBe(2);
  });

  it('uses printed values and fills the missing ones from the linked foods', () => {
    const { form, fromSource, fromFoods } = importedToForm(
      { ...recipe, nutrition: { kcal: 500, protein_g: 20 } },
      [oats, egg, null],
    );
    expect(form.manual_override).toBe(true);
    expect(fromSource).toEqual(['kcal', 'protein_g']);
    expect(fromFoods).toEqual(['carbs_g', 'fat_g', 'iron_mg']);
    // Per serving: (200 g oats + 100 g egg) / 2.
    expect(form.manualValues).toEqual({
      kcal: '500',
      protein_g: '20',
      carbs_g: '67.5',
      fat_g: '12',
      iron_mg: '5',
    });
  });

  it('keeps the default servings when the source has none and one empty row when no ingredients', () => {
    const { form } = importedToForm({ ...recipe, servings: null, ingredients: [] }, []);
    expect(form.servings).toBe('2');
    expect(form.ingredients).toHaveLength(1);
  });
});
