// USDA FoodData Central: URLs and JSON → normalised types.
// API docs: https://fdc.nal.usda.gov/api-guide/ (values in foodNutrients are per 100 g).

import { ATTRIBUTION } from './providers.ts';
import {
  cleanNutrients,
  cleanPortions,
  convertMass,
  kjToKcal,
  makeRef,
  toNumber,
  type FoodDetail,
  type FoodHit,
  type NutrientKey,
  type Nutrients,
  type Portion,
} from './types.ts';

export const USDA_BASE_URL = 'https://api.nal.usda.gov/fdc/v1';

/** Generic (non-branded) foods: best for recipe ingredients. */
export const USDA_DATA_TYPES = ['Foundation', 'SR Legacy', 'Survey (FNDDS)'] as const;

/** RFC 3986 encoding (also escapes !'()*). */
function encode(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

/** Query string with %20 for spaces: the FDC API rejects "+" in dataType ("SR+Legacy" → HTTP 400). */
function queryString(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([k, v]) => `${encode(k)}=${encode(v)}`)
    .join('&');
}

export function usdaSearchUrl(query: string, limit: number, apiKey: string): string {
  const qs = queryString({
    api_key: apiKey,
    query,
    pageSize: String(limit),
    dataType: USDA_DATA_TYPES.join(','),
  });
  return `${USDA_BASE_URL}/foods/search?${qs}`;
}

export function usdaFoodUrl(fdcId: string, apiKey: string): string {
  return `${USDA_BASE_URL}/food/${encodeURIComponent(fdcId)}?${queryString({ api_key: apiKey })}`;
}

/**
 * Nutrient numbers (FDC `nutrientNumber` / `nutrient.number`) per field, in order of preference.
 * 208 = Energy kcal; 958/957 = Atwater specific/general (Foundation foods often lack 208).
 */
const NUMBERS: Record<Exclude<NutrientKey, 'kcal'>, string[]> = {
  protein_g: ['203'],
  carbs_g: ['205', '205.2'],
  fat_g: ['204', '298'],
  fibre_g: ['291'],
  sugar_g: ['269', '269.3'],
  sat_fat_g: ['606'],
  sodium_mg: ['307'],
  iron_mg: ['303'],
  calcium_mg: ['301'],
  magnesium_mg: ['304'],
  vitamin_c_mg: ['401'],
};
const KCAL_NUMBERS = ['208', '958', '957'];
const KJ_NUMBER = '268';

interface FlatNutrient {
  number: string;
  unit: string;
  value: number;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Flattens the three foodNutrients shapes: search, /food (full) and /food?format=abridged. */
function flattenNutrients(list: unknown): FlatNutrient[] {
  if (!Array.isArray(list)) return [];
  const out: FlatNutrient[] = [];
  for (const item of list) {
    if (!isRecord(item)) continue;
    const nested = isRecord(item.nutrient) ? item.nutrient : null;
    const number = nested ? nested.number : (item.nutrientNumber ?? item.number);
    const unit = nested ? nested.unitName : item.unitName;
    const value = toNumber(item.amount ?? item.value);
    if (typeof number !== 'string' || typeof unit !== 'string' || value === null) continue;
    out.push({ number, unit, value });
  }
  return out;
}

function nutrientsFrom(list: unknown): Nutrients {
  const flat = flattenNutrients(list);
  const byNumber = new Map<string, FlatNutrient>();
  for (const n of flat) if (!byNumber.has(n.number)) byNumber.set(n.number, n);

  const pick = (numbers: string[], to: 'g' | 'mg'): number | null => {
    for (const num of numbers) {
      const n = byNumber.get(num);
      if (!n) continue;
      const v = convertMass(n.value, n.unit, to);
      if (v !== null) return v;
    }
    return null;
  };

  let kcal: number | null = null;
  for (const num of KCAL_NUMBERS) {
    const n = byNumber.get(num);
    if (n && n.unit.toLowerCase() === 'kcal') {
      kcal = n.value;
      break;
    }
  }
  const kj = byNumber.get(KJ_NUMBER);
  if (kcal === null && kj && kj.unit.toLowerCase() === 'kj') kcal = kjToKcal(kj.value);

  return cleanNutrients({
    kcal,
    protein_g: pick(NUMBERS.protein_g, 'g'),
    carbs_g: pick(NUMBERS.carbs_g, 'g'),
    fat_g: pick(NUMBERS.fat_g, 'g'),
    fibre_g: pick(NUMBERS.fibre_g, 'g'),
    sugar_g: pick(NUMBERS.sugar_g, 'g'),
    sat_fat_g: pick(NUMBERS.sat_fat_g, 'g'),
    sodium_mg: pick(NUMBERS.sodium_mg, 'mg'),
    iron_mg: pick(NUMBERS.iron_mg, 'mg'),
    calcium_mg: pick(NUMBERS.calcium_mg, 'mg'),
    magnesium_mg: pick(NUMBERS.magnesium_mg, 'mg'),
    vitamin_c_mg: pick(NUMBERS.vitamin_c_mg, 'mg'),
  });
}

const UNSPECIFIED = /^quantity not specified$/i;

/** Search results: `foodMeasures[{ disseminationText, gramWeight }]`. */
function portionsFromMeasures(list: unknown): Portion[] {
  if (!Array.isArray(list)) return [];
  const raw: { label: string; grams: number | null }[] = [];
  for (const m of list) {
    if (!isRecord(m) || typeof m.disseminationText !== 'string') continue;
    if (UNSPECIFIED.test(m.disseminationText.trim())) continue;
    raw.push({ label: m.disseminationText, grams: toNumber(m.gramWeight) });
  }
  return cleanPortions(raw);
}

/** /food details: `foodPortions[{ portionDescription?, amount?, modifier?, measureUnit?, gramWeight }]`. */
function portionsFromFoodPortions(list: unknown): Portion[] {
  if (!Array.isArray(list)) return [];
  const raw: { label: string; grams: number | null }[] = [];
  for (const p of list) {
    if (!isRecord(p)) continue;
    let label = typeof p.portionDescription === 'string' ? p.portionDescription.trim() : '';
    if (!label || UNSPECIFIED.test(label)) {
      const amount = toNumber(p.amount);
      const unit =
        isRecord(p.measureUnit) && typeof p.measureUnit.name === 'string' ? p.measureUnit.name : '';
      const modifier =
        typeof p.modifier === 'string' && !/^\d+$/.test(p.modifier) ? p.modifier : '';
      label = [amount ?? '', unit === 'undetermined' ? '' : unit, modifier].join(' ').trim();
    }
    if (!label || UNSPECIFIED.test(label)) continue;
    raw.push({ label, grams: toNumber(p.gramWeight) });
  }
  return cleanPortions(raw);
}

/** Branded foods: one serving (`servingSize` in g) labelled with the household serving text. */
function brandedServing(food: Record<string, unknown>): Portion[] {
  const size = toNumber(food.servingSize);
  const unit = typeof food.servingSizeUnit === 'string' ? food.servingSizeUnit.toLowerCase() : '';
  if (size === null || (unit !== 'g' && unit !== 'grm')) return [];
  const household =
    typeof food.householdServingFullText === 'string' ? food.householdServingFullText : '';
  return cleanPortions([
    { label: household ? `${household} (${size} g)` : `1 serving (${size} g)`, grams: size },
  ]);
}

function brandOf(food: Record<string, unknown>): string | undefined {
  const brand = food.brandName ?? food.brandOwner;
  return typeof brand === 'string' && brand.trim() ? brand.trim() : undefined;
}

/** `/foods/search` response → hits (nutrients per 100 g and household measures included). */
export function normaliseUsdaSearch(json: unknown, limit = Infinity): FoodHit[] {
  if (!isRecord(json) || !Array.isArray(json.foods)) return [];
  const hits: FoodHit[] = [];
  for (const food of json.foods) {
    if (hits.length >= limit) break;
    if (!isRecord(food)) continue;
    const id = toNumber(food.fdcId);
    const name = typeof food.description === 'string' ? food.description.trim() : '';
    if (id === null || !name) continue;
    const hit: FoodHit = {
      ref: makeRef('usda', id),
      name,
      provider: 'usda',
      nutrients: nutrientsFrom(food.foodNutrients),
      portions: [...portionsFromMeasures(food.foodMeasures), ...brandedServing(food)],
    };
    const brand = brandOf(food);
    if (brand) hit.brand = brand;
    hits.push(hit);
  }
  return hits;
}

/** `/food/{fdcId}` response → detail. Throws when the payload is not a food. */
export function normaliseUsdaFood(json: unknown): FoodDetail {
  if (!isRecord(json)) throw new Error('USDA: unexpected food payload');
  const id = toNumber(json.fdcId);
  const name = typeof json.description === 'string' ? json.description.trim() : '';
  if (id === null || !name) throw new Error('USDA: food has no fdcId or description');
  return {
    ref: makeRef('usda', id),
    name,
    provider: 'usda',
    nutrients: nutrientsFrom(json.foodNutrients),
    portions: cleanPortions([
      ...portionsFromFoodPortions(json.foodPortions),
      ...brandedServing(json),
    ]),
    attribution: ATTRIBUTION.usda,
  };
}

/** Restaurant, fast-food and packaged meals: branded foods plus FNDDS ("from fast food"). */
export const USDA_MEAL_DATA_TYPES = ['Branded', 'Survey (FNDDS)'] as const;

export function usdaMealSearchUrl(query: string, limit: number, apiKey: string): string {
  const qs = queryString({
    api_key: apiKey,
    query,
    pageSize: String(limit),
    dataType: USDA_MEAL_DATA_TYPES.join(','),
  });
  return `${USDA_BASE_URL}/foods/search?${qs}`;
}
