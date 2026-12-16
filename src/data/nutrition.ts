// Ingredient lookup through the nutrition-lookup Edge Function (docs/SPEC.md §7).
// API keys stay on the server; the provider is chosen from the profile country.
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useQuery } from '@tanstack/react-query';

import type { FoodDetail, FoodHit } from '@/domain/nutrition/types';

import { useDebouncedValue } from './profile';
import { getSupabase } from './supabase';

export type {
  FoodDetail,
  FoodHit,
  NutrientKey,
  Nutrients,
  Portion,
  ProviderId,
} from '@/domain/nutrition/types';

export const NUTRITION_FUNCTION = 'nutrition-lookup';
export const FOOD_SEARCH_MIN_CHARS = 2;
export const FOOD_SEARCH_DEBOUNCE_MS = 350;

export const foodKeys = {
  search: (query: string, country: string | null) =>
    ['foods', 'search', country, query.toLowerCase()] as const,
  detail: (ref: string | null) => ['foods', 'detail', ref] as const,
};

/** The `{ error }` message an Edge Function returned, else the error's own message. */
export async function functionErrorMessage(
  error: unknown,
  fallback = 'Food lookup failed.',
): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const body: unknown = await (error.context as Response).json();
      if (typeof body === 'object' && body !== null && 'error' in body) {
        const message = (body as { error: unknown }).error;
        if (typeof message === 'string') return message;
      }
    } catch {
      // Not JSON: fall back to the generic message.
    }
  }
  return error instanceof Error ? error.message : fallback;
}

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabase().functions.invoke<T>(NUTRITION_FUNCTION, { body });
  if (error) throw new Error(await functionErrorMessage(error));
  if (data === null || data === undefined) throw new Error('Food lookup returned nothing.');
  return data;
}

/** Foods matching `query` from the providers for `country` (ISO-2; null → Open Food Facts, then USDA). */
export function searchFoods(
  query: string,
  country: string | null | undefined,
  limit?: number,
): Promise<FoodHit[]> {
  return invoke<FoodHit[]>({
    action: 'search',
    query: query.trim(),
    country: country ?? null,
    ...(limit === undefined ? {} : { limit }),
  });
}

/** Nutrients per 100 g and portions for a `"<provider>:<id>"` ref (as stored in recipe_ingredients.food_ref). */
export function getFood(ref: string): Promise<FoodDetail> {
  return invoke<FoodDetail>({ action: 'get', ref });
}

/** Debounced food search; runs once the query has at least 2 characters. */
export function useFoodSearch(query: string, country: string | null | undefined) {
  const normalised = query.replace(/\s+/g, ' ').trim();
  const debounced = useDebouncedValue(normalised, FOOD_SEARCH_DEBOUNCE_MS);
  const enabled = debounced.length >= FOOD_SEARCH_MIN_CHARS;
  const c = country ?? null;
  return useQuery({
    queryKey: foodKeys.search(debounced, c),
    queryFn: () => searchFoods(debounced, c),
    enabled,
    staleTime: 5 * 60_000,
    // Keep the previous results on screen while the next query loads, but not once disabled.
    placeholderData: (previous) => (enabled ? previous : undefined),
  });
}

export function useFood(ref: string | null | undefined) {
  return useQuery({
    queryKey: foodKeys.detail(ref ?? null),
    queryFn: () => getFood(ref as string),
    enabled: !!ref,
    staleTime: 24 * 60 * 60_000,
  });
}
