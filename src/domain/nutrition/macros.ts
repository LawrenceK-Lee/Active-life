// Recipe nutrition maths: ingredient amounts, totals, per-serving values, scaling and display
// rounding. Pure: no React, no IO. Nutrient values follow `Nutrients` (null = unknown).
import type { NutrientKey, Nutrients, ProviderId } from './types';

/** Every nutrient key (kept here so the app never imports runtime code from supabase/). */
export const NUTRIENT_KEYS = [
  'kcal',
  'protein_g',
  'carbs_g',
  'fat_g',
  'fibre_g',
  'sugar_g',
  'sat_fat_g',
  'sodium_mg',
  'iron_mg',
  'calcium_mg',
  'magnesium_mg',
  'vitamin_c_mg',
] as const satisfies readonly NutrientKey[];

/** The five values shown on a recipe and editable as a manual override. */
export const KEY_NUTRIENTS = ['kcal', 'protein_g', 'carbs_g', 'fat_g', 'iron_mg'] as const;
export type KeyNutrient = (typeof KEY_NUTRIENTS)[number];

/** Below this share of ingredient grams with data, the UI says macros are partial. */
export const PARTIAL_COVERAGE = 0.9;

export function emptyNutrients(): Nutrients {
  return Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, null])) as unknown as Nutrients;
}

function finite(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Reads a nutrients-like JSON object; anything missing or invalid becomes null. */
export function parseNutrients(value: unknown): Nutrients | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const src = value as Record<string, unknown>;
  const out = emptyNutrients();
  for (const k of NUTRIENT_KEYS) {
    const v = src[k];
    out[k] = finite(v) && v >= 0 ? v : null;
  }
  return out;
}

/** True when at least one nutrient is known. */
export function hasAnyNutrient(n: Nutrients | null | undefined): n is Nutrients {
  return !!n && NUTRIENT_KEYS.some((k) => n[k] !== null);
}

/** Absolute nutrients in `grams` of a food with `per100g` values. Unknown stays null. */
export function ingredientNutrients(
  per100g: Nutrients | null | undefined,
  grams: number,
): Nutrients {
  const out = emptyNutrients();
  if (!per100g || !finite(grams) || grams < 0) return out;
  for (const k of NUTRIENT_KEYS) {
    const v = per100g[k];
    out[k] = finite(v) ? (v * grams) / 100 : null;
  }
  return out;
}

export interface IngredientForTotals {
  /** Weight of the ingredient as used; null when unknown (no unit conversion). */
  grams: number | null;
  /** Nutrients per 100 g; null for an unlinked ingredient. */
  per100g: Nutrients | null;
}

export interface RecipeTotals {
  totals: Nutrients;
  /** Share (0–1) of weighed ingredient grams that have nutrient data (kcal known). */
  coverage: number;
  /** Sum of the known ingredient weights. */
  totalGrams: number;
  /** Ingredients whose grams are unknown (left out of totals and coverage). */
  unweighed: number;
}

/**
 * Sums ingredient nutrients. A nutrient stays null unless at least one ingredient knows it.
 * Coverage counts an ingredient as "with data" when its kcal is known.
 */
export function recipeTotals(ingredients: readonly IngredientForTotals[]): RecipeTotals {
  const totals = emptyNutrients();
  let totalGrams = 0;
  let coveredGrams = 0;
  let unweighed = 0;
  for (const ing of ingredients) {
    if (ing.grams == null || !finite(ing.grams) || ing.grams < 0) {
      unweighed += 1;
      continue;
    }
    totalGrams += ing.grams;
    if (!ing.per100g) continue;
    if (finite(ing.per100g.kcal)) coveredGrams += ing.grams;
    const part = ingredientNutrients(ing.per100g, ing.grams);
    for (const k of NUTRIENT_KEYS) {
      const v = part[k];
      if (v !== null) totals[k] = (totals[k] ?? 0) + v;
    }
  }
  return {
    totals,
    coverage: totalGrams > 0 ? coveredGrams / totalGrams : 0,
    totalGrams,
    unweighed,
  };
}

/** Divides totals by `servings` (≤ 0 or invalid → all null). */
export function perServing(totals: Nutrients, servings: number): Nutrients {
  const out = emptyNutrients();
  if (!finite(servings) || servings <= 0) return out;
  for (const k of NUTRIENT_KEYS) {
    const v = totals[k];
    out[k] = v === null ? null : v / servings;
  }
  return out;
}

/** Scales an ingredient quantity from the recipe's servings to the chosen servings. */
export function scaleQty(
  qty: number | null | undefined,
  baseServings: number,
  targetServings: number,
): number | null {
  if (qty == null || !finite(qty)) return null;
  if (!finite(baseServings) || baseServings <= 0 || !finite(targetServings)) return qty;
  return (qty * targetServings) / baseServings;
}

// ---------------------------------------------------------------------------
// Stored per-serving nutrients (recipes.nutrients_per_serving)
// ---------------------------------------------------------------------------

export interface ServingNutrients extends Nutrients {
  /** Coverage of the computed values (1 for a manual override). */
  coverage: number;
  /** Providers the ingredient data came from, e.g. ['afcd']. Empty for a manual override. */
  sources: ProviderId[];
}

const PROVIDER_IDS: readonly ProviderId[] = ['usda', 'cnf', 'cofid', 'afcd', 'off'];

/** Provider of a `"<provider>:<id>"` food ref, or null. */
export function providerOfRef(ref: string | null | undefined): ProviderId | null {
  if (!ref) return null;
  const p = ref.slice(0, ref.indexOf(':'));
  return (PROVIDER_IDS as readonly string[]).includes(p) ? (p as ProviderId) : null;
}

export function parseServingNutrients(value: unknown): ServingNutrients | null {
  const n = parseNutrients(value);
  if (!n) return null;
  const src = value as Record<string, unknown>;
  const coverage = finite(src.coverage) ? Math.min(1, Math.max(0, src.coverage)) : 1;
  const sources = Array.isArray(src.sources)
    ? src.sources.filter((s): s is ProviderId => (PROVIDER_IDS as readonly unknown[]).includes(s))
    : [];
  return { ...n, coverage, sources };
}

/** Short source labels for the attribution line. */
export const PROVIDER_LABEL: Record<ProviderId, string> = {
  afcd: 'AFCD (Australia)',
  cofid: 'CoFID (UK)',
  cnf: 'CNF (Canada)',
  usda: 'USDA FoodData Central (US)',
  off: 'Open Food Facts',
};

/** "Per serving · AFCD (Australia)", or "Per serving · entered manually". */
export function attributionLine(sources: readonly ProviderId[], manual: boolean): string {
  if (manual) return 'Per serving · entered manually';
  if (sources.length === 0) return 'Per serving';
  return `Per serving · ${sources.map((s) => PROVIDER_LABEL[s]).join(', ')}`;
}

// ---------------------------------------------------------------------------
// Display rounding
// ---------------------------------------------------------------------------

/** Rounds to `dp` decimals without float noise. */
export function roundTo(n: number, dp: number): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}

/** Whole kcal, or "–" when unknown. */
export function formatKcal(v: number | null | undefined): string {
  return finite(v) ? String(Math.round(v)) : '–';
}

/** Grams of a macro: 1 decimal under 10 g, whole above ("4.5", "42"); "–" when unknown. */
export function formatMacroG(v: number | null | undefined): string {
  if (!finite(v)) return '–';
  return v < 10 ? String(roundTo(v, 1)) : String(Math.round(v));
}

/** Milligrams of a mineral such as iron, 1 decimal ("6.1"); "–" when unknown. */
export function formatMg(v: number | null | undefined): string {
  return finite(v) ? String(roundTo(v, 1)) : '–';
}

/** Ingredient quantity: up to 2 decimals, trailing zeros dropped ("1.5", "0.33", "300"). */
export function formatQty(v: number | null | undefined): string {
  if (!finite(v)) return '';
  return String(roundTo(v, v >= 100 ? 0 : 2));
}
