// Eaten-out meal lookup types, shared by the meal-lookup Edge Function and the app.
// Dependency-free: relative `.ts` imports only.

import type { ServingNutrition } from '../recipes/types.ts';

export type MealProvider = 'usda' | 'off' | 'web';

/** One match for a meal, with nutrition for one serving as sold. */
export interface MealCandidate {
  name: string;
  /** Restaurant or brand, when known. */
  brand: string | null;
  /** What one serving is, e.g. "1 sandwich (219 g)". */
  serving: string;
  nutrition: ServingNutrition;
  sourceUrl: string | null;
  /** `published`: from a database or the restaurant. `estimate`: Claude's estimate for a typical serving. */
  basis: 'published' | 'estimate';
  provider: MealProvider;
}

export interface MealLookupResult {
  candidates: MealCandidate[];
  /** True when the web search ran (or was attempted) for this response. */
  searchedWeb: boolean;
  /** Set when the web search is not available (no API key, or a failure). */
  webError?: string;
}
