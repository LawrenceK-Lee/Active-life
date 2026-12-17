// Recipe import types shared by the recipe-import Edge Function (Deno) and the app.
// Dependency-free: relative `.ts` imports only, no Deno or Node globals.

/** The five macros the app tracks, per serving. Missing keys mean "not given by the source". */
export interface ServingNutrition {
  kcal?: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  iron_mg?: number;
}

export type ImportSource = 'structured' | 'ai' | 'text';

/** A recipe pulled from a web page or a photo, before the app links ingredients to foods. */
export interface ImportedRecipe {
  title: string;
  servings: number | null;
  prepMin: number | null;
  cookMin: number | null;
  /** Ingredient lines as written, e.g. "2 cups plain flour, sifted". */
  ingredients: string[];
  /** One step per entry. */
  instructions: string[];
  imageUrl: string | null;
  sourceUrl: string | null;
  /** Per serving, only what the source states. Null when it states nothing. */
  nutrition: ServingNutrition | null;
  /**
   * `structured`: read from the page's schema.org data. `ai`: read by Claude from a photo or page
   * text. `text`: parsed in the app from text recognised in a photo on the device.
   */
  source: ImportSource;
}

export const NUTRITION_KEYS = ['kcal', 'protein_g', 'carbs_g', 'fat_g', 'iron_mg'] as const;
export type NutritionKey = (typeof NUTRITION_KEYS)[number];

/** Drops non-finite / negative values; null when nothing is left. */
export function cleanNutrition(
  n: Partial<Record<NutritionKey, number | null | undefined>> | null | undefined,
): ServingNutrition | null {
  if (!n) return null;
  const out: ServingNutrition = {};
  for (const k of NUTRITION_KEYS) {
    const v = n[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[k] = Math.round(v * 10) / 10;
  }
  return Object.keys(out).length > 0 ? out : null;
}
