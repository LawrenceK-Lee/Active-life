// Recipe import: a link goes through the recipe-import Edge Function, a photo is read on the phone
// (recipePhoto.ts). Then each ingredient is linked to a food from the user's country databases so
// missing macros can be calculated.
import { useMutation } from '@tanstack/react-query';

import { ingredientSearchQuery, parseIngredientLine } from '@/domain/nutrition/ingredientLine';
import type { ImportedRecipe } from '@/domain/nutrition/importTypes';
import { hasAnyNutrient } from '@/domain/nutrition/macros';
import type { Nutrients, Portion } from '@/domain/nutrition/types';

import { functionErrorMessage, getFood, searchFoods } from './nutrition';
import { recipeFromPhoto } from './recipePhoto';
import { getSupabase } from './supabase';

/** A food-database match for one ingredient line. */
export interface LinkedFood {
  ref: string;
  nutrients: Nutrients | null;
  portions: Portion[];
}

export const RECIPE_IMPORT_FUNCTION = 'recipe-import';
const LINK_CONCURRENCY = 4;

/** `photo.uri` is a local image file; its text is read on the device. */
export type RecipeImportInput = { kind: 'url'; url: string } | { kind: 'photo'; uri: string };

export async function fetchImportedRecipe(input: RecipeImportInput): Promise<ImportedRecipe> {
  if (input.kind === 'photo') return recipeFromPhoto(input.uri);
  const { data, error } = await getSupabase().functions.invoke<ImportedRecipe>(
    RECIPE_IMPORT_FUNCTION,
    { body: { action: 'url', url: input.url } },
  );
  if (error) throw new Error(await functionErrorMessage(error, 'Import failed.'));
  if (!data) throw new Error('Import returned nothing.');
  return data;
}

/** Best food match for one ingredient line, or null (no match or lookup failed). */
export async function linkIngredient(
  line: string,
  country: string | null,
): Promise<LinkedFood | null> {
  const query = ingredientSearchQuery(parseIngredientLine(line).name);
  if (query.length < 2) return null;
  try {
    const [hit] = await searchFoods(query, country, 3);
    if (!hit) return null;
    if (hasAnyNutrient(hit.nutrients ?? null) && (hit.portions?.length ?? 0) > 0) {
      return { ref: hit.ref, nutrients: hit.nutrients ?? null, portions: hit.portions ?? [] };
    }
    const detail = await getFood(hit.ref);
    return { ref: detail.ref, nutrients: detail.nutrients, portions: detail.portions };
  } catch {
    return null;
  }
}

/** Runs `fn` over `items` with at most `limit` in flight, keeping order. */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
) {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export interface RecipeImportResult {
  recipe: ImportedRecipe;
  /** One entry per ingredient line, null where no food matched. */
  links: (LinkedFood | null)[];
}

/** Fetches the recipe and links its ingredients to foods. Nothing is saved. */
export function useImportRecipe(country: string | null | undefined) {
  return useMutation({
    mutationFn: async (input: RecipeImportInput): Promise<RecipeImportResult> => {
      const recipe = await fetchImportedRecipe(input);
      const links = await mapLimit(recipe.ingredients, LINK_CONCURRENCY, (line) =>
        linkIngredient(line, country ?? null),
      );
      return { recipe, links };
    },
  });
}
