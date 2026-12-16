// Normalised nutrition types (nutrients per 100 g, portions in grams). The source of truth is
// shared with the nutrition-lookup Edge Function and the import scripts; type-only re-exports,
// so nothing from supabase/ is bundled into the app.
export type {
  FoodDetail,
  FoodHit,
  NutrientKey,
  Nutrients,
  Portion,
  ProviderId,
} from '../../../supabase/functions/_shared/nutrition/types.ts';
