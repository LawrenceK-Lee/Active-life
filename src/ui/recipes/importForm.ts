// Imported recipe (from a link or photo) → editor form. Pure, no React.
// Nutrition: what the source prints wins; every value it leaves out is calculated from the
// ingredients linked to food-database entries ("fill the gaps").
import { parseIngredientLine } from '@/domain/nutrition/ingredientLine';
import type { ImportedRecipe } from '@/domain/nutrition/importTypes';
import {
  KEY_NUTRIENTS,
  perServing,
  recipeTotals,
  type KeyNutrient,
} from '@/domain/nutrition/macros';
import type { LinkedFood } from '@/data/recipeImport';
import type { Nutrients } from '@/domain/nutrition/types';

import {
  emptyIngredient,
  emptyRecipeForm,
  ingredientGrams,
  nutrientText,
  parseNum,
  rowNutrients,
  type IngredientForm,
  type RecipeForm,
} from './recipeForm';

export type { LinkedFood };

export interface ImportedForm {
  form: RecipeForm;
  /** Nutrients taken from the source. */
  fromSource: KeyNutrient[];
  /** Nutrients calculated from linked ingredients because the source didn't give them. */
  fromFoods: KeyNutrient[];
  /** Ingredient lines linked to a food. */
  linked: number;
}

function numText(n: number | null | undefined): string {
  return n == null ? '' : String(Math.round(n * 100) / 100);
}

export function ingredientRowFromLine(line: string, link: LinkedFood | null): IngredientForm {
  const p = parseIngredientLine(line);
  return {
    ...emptyIngredient(),
    name: p.note ? `${p.name}, ${p.note}` : p.name,
    qty: numText(p.qty),
    unit: p.qty === null ? 'g' : p.unit,
    food_ref: link?.ref ?? null,
    foodNutrients: link?.nutrients ?? null,
    portions: link?.portions ?? [],
  };
}

/** Per-serving nutrients calculated from the linked rows (null where no data). */
export function calculatedPerServing(rows: IngredientForm[], servings: number): Nutrients {
  const { totals } = recipeTotals(
    rows.map((r) => ({ grams: ingredientGrams(r), per100g: rowNutrients(r) })),
  );
  return perServing(totals, servings);
}

export function importedToForm(
  recipe: ImportedRecipe,
  links: readonly (LinkedFood | null)[],
): ImportedForm {
  const base = emptyRecipeForm();
  const rows = recipe.ingredients.map((line, i) => ingredientRowFromLine(line, links[i] ?? null));
  const servingsText = recipe.servings ? numText(recipe.servings) : base.servings;
  const form: RecipeForm = {
    ...base,
    title: recipe.title,
    servings: servingsText,
    prep_min: numText(recipe.prepMin),
    cook_min: numText(recipe.cookMin),
    instructions: recipe.instructions.join('\n'),
    image_url: recipe.imageUrl,
    ingredients: rows.length > 0 ? rows : base.ingredients,
  };

  const fromSource: KeyNutrient[] = [];
  const fromFoods: KeyNutrient[] = [];
  if (recipe.nutrition) {
    const calc = calculatedPerServing(rows, parseNum(servingsText) ?? Number.NaN);
    const merged: Partial<Record<KeyNutrient, number | null>> = {};
    for (const k of KEY_NUTRIENTS) {
      const given = recipe.nutrition[k];
      if (given !== undefined) {
        merged[k] = given;
        fromSource.push(k);
      } else if (calc[k] != null) {
        merged[k] = calc[k];
        fromFoods.push(k);
      }
    }
    form.manual_override = true;
    form.manualValues = nutrientText(merged);
  } else {
    // No printed nutrition: the editor's own calculation from linked ingredients is used.
    const calc = calculatedPerServing(rows, parseNum(servingsText) ?? Number.NaN);
    for (const k of KEY_NUTRIENTS) if (calc[k] != null) fromFoods.push(k);
  }
  return { form, fromSource, fromFoods, linked: rows.filter((r) => r.food_ref).length };
}
