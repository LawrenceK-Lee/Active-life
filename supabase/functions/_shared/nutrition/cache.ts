// foods_cache row ⇄ normalised types. Used by the Edge Function and the import scripts.

import { ATTRIBUTION, PROVIDER_COUNTRY } from './providers.ts';
import {
  NUTRIENT_KEYS,
  cleanNutrients,
  cleanPortions,
  isProviderId,
  makeRef,
  parseRef,
  toNumber,
  type FoodDetail,
  type FoodHit,
  type NutrientKey,
  type Nutrients,
  type Portion,
  type ProviderId,
} from './types.ts';

/** The columns of public.foods_cache written by the function and the import scripts. */
export interface FoodsCacheRow {
  provider: ProviderId;
  provider_food_id: string;
  country: string | null;
  name: string;
  nutrients: Nutrients;
  portions: Portion[];
}

/** A row as read back (from the table or `search_foods`); jsonb columns are untrusted. */
export interface StoredFoodRow {
  provider: string;
  provider_food_id: string;
  name: string;
  nutrients: unknown;
  portions?: unknown;
}

export function detailToCacheRow(detail: FoodDetail): FoodsCacheRow {
  const parsed = parseRef(detail.ref);
  if (!parsed || parsed.provider !== detail.provider)
    throw new Error(`Bad food ref: ${detail.ref}`);
  return {
    provider: detail.provider,
    provider_food_id: parsed.id,
    country: PROVIDER_COUNTRY[detail.provider],
    name: detail.name.slice(0, 500),
    nutrients: detail.nutrients,
    portions: detail.portions,
  };
}

// Short keys used by early hand-written rows ({"kcal": 389, "protein": 16.9}).
const LEGACY_KEYS: Partial<Record<NutrientKey, string>> = {
  protein_g: 'protein',
  carbs_g: 'carbs',
  fat_g: 'fat',
  fibre_g: 'fibre',
  sugar_g: 'sugar',
  sat_fat_g: 'sat_fat',
};

/** Reads a stored nutrients object; missing or non-numeric values become null. */
export function readStoredNutrients(json: unknown): Nutrients {
  const obj =
    typeof json === 'object' && json !== null && !Array.isArray(json)
      ? (json as Record<string, unknown>)
      : {};
  const partial: Partial<Record<NutrientKey, number | null>> = {};
  for (const key of NUTRIENT_KEYS) {
    const legacy = LEGACY_KEYS[key];
    partial[key] = toNumber(obj[key]) ?? (legacy ? toNumber(obj[legacy]) : null);
  }
  return cleanNutrients(partial);
}

export function readStoredPortions(json: unknown): Portion[] {
  if (!Array.isArray(json)) return [];
  const raw: { label: string; grams: number | null }[] = [];
  for (const p of json) {
    if (typeof p !== 'object' || p === null) continue;
    const { label, grams } = p as Record<string, unknown>;
    if (typeof label === 'string') raw.push({ label, grams: toNumber(grams) });
  }
  return cleanPortions(raw);
}

export function storedRowToDetail(row: StoredFoodRow): FoodDetail {
  if (!isProviderId(row.provider))
    throw new Error(`Unknown provider in foods_cache: ${row.provider}`);
  return {
    ref: makeRef(row.provider, row.provider_food_id),
    name: row.name,
    provider: row.provider,
    nutrients: readStoredNutrients(row.nutrients),
    portions: readStoredPortions(row.portions),
    attribution: ATTRIBUTION[row.provider],
  };
}

export function storedRowToHit(row: StoredFoodRow): FoodHit {
  const { ref, name, provider, nutrients, portions } = storedRowToDetail(row);
  return { ref, name, provider, nutrients, portions };
}
