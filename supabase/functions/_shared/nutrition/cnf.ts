// Canadian Nutrient File 2026 (Health Canada): relational CSV tables → normalised foods.
// Amounts in Nutrient_Amount.csv are per 100 g of edible portion; Measure_Weight_Conversion.csv
// gives the weight in grams of each household measure (measure type 6 = user-defined portion).

import { ATTRIBUTION } from './providers.ts';
import {
  cleanNutrients,
  cleanPortions,
  kjToKcal,
  makeRef,
  toNumber,
  type FoodDetail,
  type NutrientKey,
} from './types.ts';

/** CNF nutrient codes (Nutrient_Name.csv) in the units of the normalised fields. */
export const CNF_NUTRIENT_CODES: Readonly<Record<NutrientKey, string>> = {
  kcal: '208',
  protein_g: '203',
  carbs_g: '205',
  fat_g: '204',
  fibre_g: '291',
  sugar_g: '269',
  sat_fat_g: '606',
  sodium_mg: '307',
  iron_mg: '303',
  calcium_mg: '301',
  magnesium_mg: '304',
  vitamin_c_mg: '401',
};
export const CNF_KJ_CODE = '268';
export const CNF_PORTION_MEASURE_TYPE = '6';

const WANTED_CODES = new Set([...Object.values(CNF_NUTRIENT_CODES), CNF_KJ_CODE]);

type Row = Record<string, string>;

export interface CnfTables {
  /** Food_Name.csv */
  foods: Iterable<Row>;
  /** Nutrient_Amount.csv */
  nutrientAmounts: Iterable<Row>;
  /** Measure_Weight_Conversion.csv */
  measureWeights: Iterable<Row>;
  /** Measure_Name.csv */
  measureNames: Iterable<Row>;
}

/** Joins the CNF tables into one FoodDetail per food (foods without any wanted nutrient are skipped). */
export function normaliseCnfTables(tables: CnfTables): FoodDetail[] {
  const amounts = new Map<string, Map<string, number>>();
  for (const r of tables.nutrientAmounts) {
    const code = r.Nutrient_Code?.trim();
    if (!code || !WANTED_CODES.has(code)) continue;
    const food = r.Food_Code?.trim();
    const value = toNumber(r.Nutrient_Amount);
    if (!food || value === null) continue;
    let m = amounts.get(food);
    if (!m) amounts.set(food, (m = new Map()));
    m.set(code, value);
  }

  const measureNames = new Map<string, string>();
  for (const r of tables.measureNames) {
    const code = r.Measure_Code?.trim();
    const label = r.Measure_Description_and_Unit_EN?.trim();
    if (code && label) measureNames.set(code, label);
  }

  const portions = new Map<string, { label: string; grams: number | null }[]>();
  for (const r of tables.measureWeights) {
    if (r.Measure_Type_Code?.trim() !== CNF_PORTION_MEASURE_TYPE) continue;
    const food = r.Food_Code?.trim();
    const label = measureNames.get(r.Measure_Code?.trim() ?? '');
    if (!food || !label) continue;
    let list = portions.get(food);
    if (!list) portions.set(food, (list = []));
    list.push({ label, grams: toNumber(r.Measure_Weight_Conversion) });
  }

  const out: FoodDetail[] = [];
  for (const r of tables.foods) {
    const code = r.Food_Code?.trim();
    const name = r.Food_Description_EN?.trim();
    const values = code ? amounts.get(code) : undefined;
    if (!code || !name || !values) continue;
    out.push(normaliseCnfFood(code, name, values, portions.get(code) ?? []));
  }
  return out;
}

/** One CNF food from its nutrient amounts (code → value) and measures. */
export function normaliseCnfFood(
  code: string,
  name: string,
  values: ReadonlyMap<string, number>,
  portions: readonly { label: string; grams: number | null }[],
): FoodDetail {
  const get = (key: NutrientKey): number | null => values.get(CNF_NUTRIENT_CODES[key]) ?? null;
  const kj = values.get(CNF_KJ_CODE);
  return {
    ref: makeRef('cnf', code),
    name,
    provider: 'cnf',
    nutrients: cleanNutrients({
      kcal: get('kcal') ?? (kj === undefined ? null : kjToKcal(kj)),
      protein_g: get('protein_g'),
      carbs_g: get('carbs_g'),
      fat_g: get('fat_g'),
      fibre_g: get('fibre_g'),
      sugar_g: get('sugar_g'),
      sat_fat_g: get('sat_fat_g'),
      sodium_mg: get('sodium_mg'),
      iron_mg: get('iron_mg'),
      calcium_mg: get('calcium_mg'),
      magnesium_mg: get('magnesium_mg'),
      vitamin_c_mg: get('vitamin_c_mg'),
    }),
    portions: cleanPortions(portions),
    attribution: ATTRIBUTION.cnf,
  };
}
