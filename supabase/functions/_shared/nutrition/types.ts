// Normalised nutrition types shared by the nutrition-lookup Edge Function (Deno),
// the bulk import scripts (Node) and the app (re-exported from src/domain/nutrition/types.ts).
// Dependency-free: relative `.ts` imports only, no Deno or Node globals.

export const PROVIDERS = ['usda', 'cnf', 'cofid', 'afcd', 'off'] as const;
export type ProviderId = (typeof PROVIDERS)[number];

/** Nutrients per 100 g of food (edible portion). `null` means unknown, `0` means none/trace. */
export interface Nutrients {
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  fibre_g: number | null;
  sugar_g: number | null;
  sat_fat_g: number | null;
  sodium_mg: number | null;
  iron_mg: number | null;
  calcium_mg: number | null;
  magnesium_mg: number | null;
  vitamin_c_mg: number | null;
}

export type NutrientKey = keyof Nutrients;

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

/** A household measure for unit → gram conversion, e.g. `{ label: '1 cup, chopped', grams: 128 }`. */
export interface Portion {
  label: string;
  grams: number;
}

/** One search result. `ref` is `"<provider>:<id>"` (the format stored in recipe_ingredients.food_ref). */
export interface FoodHit {
  ref: string;
  name: string;
  brand?: string;
  provider: ProviderId;
  nutrients?: Nutrients;
  portions?: Portion[];
}

export interface FoodDetail {
  ref: string;
  name: string;
  provider: ProviderId;
  nutrients: Nutrients;
  portions: Portion[];
  attribution: string;
}

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === 'string' && (PROVIDERS as readonly string[]).includes(value);
}

export function emptyNutrients(): Nutrients {
  return {
    kcal: null,
    protein_g: null,
    carbs_g: null,
    fat_g: null,
    fibre_g: null,
    sugar_g: null,
    sat_fat_g: null,
    sodium_mg: null,
    iron_mg: null,
    calcium_mg: null,
    magnesium_mg: null,
    vitamin_c_mg: null,
  };
}

export function makeRef(provider: ProviderId, id: string | number): string {
  return `${provider}:${id}`;
}

/** Splits `"usda:171515"` into its parts; null when the provider is unknown or the id is empty. */
export function parseRef(ref: string): { provider: ProviderId; id: string } | null {
  const i = ref.indexOf(':');
  if (i <= 0) return null;
  const provider = ref.slice(0, i);
  const id = ref.slice(i + 1);
  if (!isProviderId(provider) || id.length === 0) return null;
  return { provider, id };
}

/** Parses a number from a number or numeric string; anything else (incl. NaN, '', null) → null. */
export function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const s = value.trim().replace(/,/g, '');
  if (s === '' || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export const KJ_PER_KCAL = 4.184;

export function kjToKcal(kj: number): number {
  return kj / KJ_PER_KCAL;
}

/** Rounds to 3 decimals and drops float noise (e.g. 114.640469849556 → 114.64). */
export function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Finalises a partial nutrient map: rounds values, nulls negatives and impossible
 * per-100 g values (more than 100 g of a macro, more than 1000 kcal).
 */
export function cleanNutrients(
  partial: Partial<Record<NutrientKey, number | null | undefined>>,
): Nutrients {
  const out = emptyNutrients();
  for (const key of NUTRIENT_KEYS) {
    const v = partial[key];
    if (v == null || !Number.isFinite(v) || v < 0) continue;
    if (key === 'kcal' ? v > 1000 : key.endsWith('_g') && v > 100) continue;
    out[key] = round3(v);
  }
  return out;
}

/** Drops invalid portions (no label, grams ≤ 0), rounds grams and removes duplicate labels. */
export function cleanPortions(
  portions: readonly { label: string; grams: number | null | undefined }[],
): Portion[] {
  const seen = new Set<string>();
  const out: Portion[] = [];
  for (const p of portions) {
    const label = p.label.replace(/\s+/g, ' ').trim();
    const grams = p.grams;
    if (!label || grams == null || !Number.isFinite(grams) || grams <= 0) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ label, grams: round3(grams) });
  }
  return out;
}

/** Converts a mass between g, mg and µg; null for other units. */
export function convertMass(value: number, from: string, to: 'g' | 'mg'): number | null {
  const unit = from.trim().toLowerCase().replace('μ', 'µ');
  const factorToG: Record<string, number> = { g: 1, mg: 1e-3, µg: 1e-6, ug: 1e-6, mcg: 1e-6 };
  const f = factorToG[unit];
  if (f === undefined) return null;
  const grams = value * f;
  return to === 'g' ? grams : grams * 1000;
}
