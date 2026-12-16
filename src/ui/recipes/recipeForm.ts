// Recipe editor form state ↔ RecipeDraft, with zod validation. No React.
import { z } from 'zod';

import type { IngredientDraft, MealType, RecipeDraft } from '@/data/recipes';
import { emptyNutrients, KEY_NUTRIENTS, type KeyNutrient } from '@/domain/nutrition/macros';
import type { Nutrients, Portion } from '@/domain/nutrition/types';
import { densityFromPortions, isUnit, toGrams, type Unit } from '@/domain/nutrition/units';

export type NutrientText = Record<KeyNutrient, string>;

export interface IngredientForm {
  key: string;
  name: string;
  food_ref: string | null;
  qty: string;
  unit: Unit;
  /** Weight typed by hand, used when the unit can't be converted. */
  grams: string;
  /** Per 100 g, from the linked food. */
  foodNutrients: Nutrients | null;
  portions: Portion[];
  /** Manual per-100 g override for this row. */
  manual: boolean;
  manualValues: NutrientText;
}

export interface RecipeForm {
  id?: string;
  title: string;
  servings: string;
  prep_min: string;
  cook_min: string;
  instructions: string;
  image_url: string | null;
  meal_types: MealType[];
  tags: string[];
  manual_override: boolean;
  manualValues: NutrientText;
  ingredients: IngredientForm[];
}

let keySeq = 0;
export function newKey(): string {
  keySeq += 1;
  return `ing-${keySeq}`;
}

export function emptyNutrientText(): NutrientText {
  return { kcal: '', protein_g: '', carbs_g: '', fat_g: '', iron_mg: '' };
}

function numText(v: number | null | undefined): string {
  return v == null ? '' : String(Math.round(v * 100) / 100);
}

export function nutrientText(n: Partial<Record<KeyNutrient, number | null>> | null | undefined) {
  const out = emptyNutrientText();
  for (const k of KEY_NUTRIENTS) out[k] = numText(n?.[k]);
  return out;
}

export function emptyIngredient(): IngredientForm {
  return {
    key: newKey(),
    name: '',
    food_ref: null,
    qty: '',
    unit: 'g',
    grams: '',
    foodNutrients: null,
    portions: [],
    manual: false,
    manualValues: emptyNutrientText(),
  };
}

export function emptyRecipeForm(): RecipeForm {
  return {
    title: '',
    servings: '2',
    prep_min: '',
    cook_min: '',
    instructions: '',
    image_url: null,
    meal_types: [],
    tags: [],
    manual_override: false,
    manualValues: emptyNutrientText(),
    ingredients: [emptyIngredient()],
  };
}

/** '' → null; otherwise a number (NaN when not numeric, so validation can flag it). */
export function parseNum(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (t === '') return null;
  return /^\d*\.?\d+$|^\d+\.$/.test(t) ? Number(t) : Number.NaN;
}

/** Grams for a row: unit conversion first (density from the food's volume portions), else typed. */
export function ingredientGrams(row: IngredientForm): number | null {
  const qty = parseNum(row.qty);
  if (qty !== null && Number.isFinite(qty)) {
    const g = toGrams(qty, row.unit, row.portions, densityFromPortions(row.portions));
    if (g !== null) return g;
  }
  const typed = parseNum(row.grams);
  return typed !== null && Number.isFinite(typed) ? typed : null;
}

/** True when the unit can't be converted, so the editor asks for grams. */
export function needsTypedGrams(row: IngredientForm): boolean {
  const qty = parseNum(row.qty);
  if (qty === null || !Number.isFinite(qty)) return false;
  return toGrams(qty, row.unit, row.portions, densityFromPortions(row.portions)) === null;
}

function manualNutrients(values: NutrientText): Nutrients {
  const n = emptyNutrients();
  for (const k of KEY_NUTRIENTS) {
    const v = parseNum(values[k]);
    n[k] = v !== null && Number.isFinite(v) ? v : null;
  }
  return n;
}

/** Per-100 g nutrients a row contributes (manual override wins over the food's). */
export function rowNutrients(row: IngredientForm): Nutrients | null {
  if (row.manual) return manualNutrients(row.manualValues);
  return row.foodNutrients;
}

function blankRow(row: IngredientForm): boolean {
  return row.name.trim() === '' && row.qty.trim() === '' && !row.food_ref;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const optionalNumber = (label: string, opts: { int?: boolean; max?: number } = {}) => {
  let n = z.number({ error: `${label} must be a number` }).min(0, `${label} can't be negative`);
  if (opts.int) n = n.int(`${label} must be a whole number`);
  if (opts.max !== undefined) n = n.max(opts.max, `${label} is too large`);
  return n.nullable();
};

const ingredientSchema = z.object({
  name: z.string().trim().min(1, 'Name this ingredient').max(200, 'Name is too long'),
  qty: optionalNumber('Quantity', { max: 100000 }),
  grams: optionalNumber('Weight', { max: 100000 }),
  manual: z.array(optionalNumber('Nutrient value', { max: 100000 })),
});

export const recipeSchema = z.object({
  title: z.string().trim().min(1, 'Add a title').max(200, 'Title is too long'),
  servings: z
    .number({ error: 'Servings must be a number' })
    .positive('Servings must be more than 0')
    .max(100, 'Servings is too large'),
  prep_min: optionalNumber('Prep time', { int: true, max: 10000 }),
  cook_min: optionalNumber('Cook time', { int: true, max: 10000 }),
  manual: z.array(optionalNumber('Nutrient value', { max: 100000 })),
  ingredients: z.array(ingredientSchema),
});

export type FormErrors = Record<string, string>;

export type FormResult = { ok: true; draft: RecipeDraft } | { ok: false; errors: FormErrors };

/** Validates the form and maps it to a draft for useSaveRecipe. Blank ingredient rows are dropped. */
export function formToDraft(form: RecipeForm): FormResult {
  const rows = form.ingredients.filter((r) => !blankRow(r));
  const servings = parseNum(form.servings);
  const input = {
    title: form.title,
    servings: servings ?? Number.NaN,
    prep_min: parseNum(form.prep_min),
    cook_min: parseNum(form.cook_min),
    manual: form.manual_override ? KEY_NUTRIENTS.map((k) => parseNum(form.manualValues[k])) : [],
    ingredients: rows.map((r) => ({
      name: r.name,
      qty: parseNum(r.qty),
      grams: needsTypedGrams(r) ? parseNum(r.grams) : null,
      manual: r.manual ? KEY_NUTRIENTS.map((k) => parseNum(r.manualValues[k])) : [],
    })),
  };
  const parsed = recipeSchema.safeParse(input);
  if (!parsed.success) {
    const errors: FormErrors = {};
    for (const issue of parsed.error.issues) {
      const [head, index, field] = issue.path;
      let key = String(head);
      if (head === 'ingredients' && typeof index === 'number') {
        // Map back to the row's key (blank rows were filtered out).
        key = `ingredients.${rows[index].key}.${String(field)}`;
      }
      errors[key] ??= issue.message;
    }
    return { ok: false, errors };
  }
  const manual: Partial<Record<KeyNutrient, number | null>> = {};
  KEY_NUTRIENTS.forEach((k, i) => (manual[k] = parsed.data.manual[i] ?? null));
  const ingredients: IngredientDraft[] = rows.map((r) => {
    const qty = parseNum(r.qty);
    return {
      food_ref: r.food_ref,
      name: r.name.trim(),
      qty: qty !== null && Number.isFinite(qty) ? qty : null,
      unit: qty !== null ? r.unit : null,
      grams: ingredientGrams(r),
      nutrients: rowNutrients(r),
      manual: r.manual,
    };
  });
  return {
    ok: true,
    draft: {
      id: form.id,
      title: parsed.data.title,
      servings: parsed.data.servings,
      prep_min: parsed.data.prep_min,
      cook_min: parsed.data.cook_min,
      instructions: form.instructions,
      image_url: form.image_url,
      tags: form.tags,
      meal_types: form.meal_types,
      manual_override: form.manual_override,
      manual_nutrients: form.manual_override ? manual : null,
      ingredients,
    },
  };
}

/** Editor form for an existing recipe's draft. */
export function draftToForm(d: RecipeDraft): RecipeForm {
  return {
    id: d.id,
    title: d.title,
    servings: numText(d.servings),
    prep_min: numText(d.prep_min),
    cook_min: numText(d.cook_min),
    instructions: d.instructions ?? '',
    image_url: d.image_url,
    meal_types: d.meal_types,
    tags: d.tags,
    manual_override: d.manual_override,
    manualValues: nutrientText(d.manual_nutrients),
    ingredients:
      d.ingredients.length === 0
        ? [emptyIngredient()]
        : d.ingredients.map((i) => ({
            key: newKey(),
            name: i.name,
            food_ref: i.food_ref,
            qty: numText(i.qty),
            unit: isUnit(i.unit) ? i.unit : 'g',
            grams: numText(i.grams),
            foodNutrients: i.manual ? null : i.nutrients,
            portions: [],
            manual: i.manual,
            manualValues: nutrientText(i.manual ? i.nutrients : null),
          })),
  };
}
