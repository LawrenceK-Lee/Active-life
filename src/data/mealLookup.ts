// Nutrition for an eaten-out meal (restaurant, takeaway, fast food) through the meal-lookup
// Edge Function: food databases first, then a web search when asked.
import { useMutation } from '@tanstack/react-query';

import type { MealLookupResult } from '@/domain/nutrition/importTypes';

import { functionErrorMessage } from './nutrition';
import { getSupabase } from './supabase';

export const MEAL_LOOKUP_FUNCTION = 'meal-lookup';

/**
 * The web search needs an AI key on the server (ANTHROPIC_API_KEY). Off unless the build sets
 * EXPO_PUBLIC_AI_LOOKUPS=true, so without a key the sheet only searches the food databases.
 * Not a secret: it only shows or hides a button.
 */
export function aiLookupsEnabled(): boolean {
  return process.env.EXPO_PUBLIC_AI_LOOKUPS === 'true';
}

export async function lookupMeal(
  query: string,
  country: string | null,
  web: boolean,
): Promise<MealLookupResult> {
  const { data, error } = await getSupabase().functions.invoke<MealLookupResult>(
    MEAL_LOOKUP_FUNCTION,
    {
      body: { query: query.trim(), country, web },
    },
  );
  if (error) throw new Error(await functionErrorMessage(error, 'Lookup failed.'));
  if (!data) throw new Error('Lookup returned nothing.');
  return data;
}

export function useMealLookup(country: string | null | undefined) {
  return useMutation({
    mutationFn: ({ query, web }: { query: string; web: boolean }) =>
      lookupMeal(query, country ?? null, web),
  });
}
