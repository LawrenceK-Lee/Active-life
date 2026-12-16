// Recipe import and eaten-out meal lookup types, shared with the recipe-import and meal-lookup
// Edge Functions. Type-only re-exports, so nothing from supabase/ is bundled into the app.
export type {
  ImportedRecipe,
  ImportSource,
  ServingNutrition,
} from '../../../supabase/functions/_shared/recipes/types.ts';
export type {
  MealCandidate,
  MealLookupResult,
  MealProvider,
} from '../../../supabase/functions/_shared/meals/types.ts';
