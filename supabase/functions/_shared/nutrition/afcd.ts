// AFCD Release 3 (Australian Food Composition Database, FSANZ): xlsx rows → normalised foods.
// Uses the "All solids & liquids per 100 g" sheet of the Nutrient profiles workbook and, for
// liquids, the specific gravity from the Food details workbook. Energy is given in kJ only.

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

export const AFCD_PROFILES_SHEET = 'All solids & liquids per 100 g';
export const AFCD_DETAILS_SHEET = 'Food details';
const KEY_HEADER = 'Public Food Key';
const NAME_HEADER = 'Food Name';

/** Normalised AFCD column headers per field, in order of preference. */
export const AFCD_COLUMNS: Readonly<Record<NutrientKey, readonly string[]>> = {
  kcal: [], // derived from kJ below
  protein_g: ['Protein (g)'],
  carbs_g: [
    'Available carbohydrate, with sugar alcohols (g)',
    'Available carbohydrate, without sugar alcohols (g)',
  ],
  fat_g: ['Fat, total (g)'],
  fibre_g: ['Total dietary fibre (g)'],
  sugar_g: ['Total sugars (g)'],
  sat_fat_g: ['Total saturated fatty acids, equated (g)'],
  sodium_mg: ['Sodium (Na) (mg)'],
  iron_mg: ['Iron (Fe) (mg)'],
  calcium_mg: ['Calcium (Ca) (mg)'],
  magnesium_mg: ['Magnesium (Mg) (mg)'],
  vitamin_c_mg: ['Vitamin C (mg)'],
};
export const AFCD_KJ_COLUMNS = [
  'Energy with dietary fibre, equated (kJ)',
  'Energy, without dietary fibre, equated (kJ)',
] as const;

export interface AfcdRecord {
  key: string;
  name: string;
  specificGravity: number | null;
  /** Raw cell values keyed by normalised header. */
  values: Record<string, unknown>;
}

/** Collapses the line breaks and double spaces in AFCD headers: "Protein \r\n(g)" → "Protein (g)". */
export function normaliseAfcdHeader(header: unknown): string {
  return typeof header === 'string' ? header.replace(/\s+/g, ' ').trim() : '';
}

function tableFrom(rows: readonly (readonly unknown[])[]): Record<string, unknown>[] {
  const headerIdx = rows.findIndex((r) => normaliseAfcdHeader(r[0]) === KEY_HEADER);
  if (headerIdx < 0) throw new Error(`AFCD: no "${KEY_HEADER}" header row`);
  const header = rows[headerIdx].map(normaliseAfcdHeader);
  const out: Record<string, unknown>[] = [];
  for (const row of rows.slice(headerIdx + 1)) {
    if (typeof row[0] !== 'string' || !row[0].trim()) continue;
    const record: Record<string, unknown> = {};
    header.forEach((h, i) => {
      if (h) record[h] = row[i] ?? null;
    });
    out.push(record);
  }
  return out;
}

/** Builds records from the profiles sheet rows and (optionally) the food details sheet rows. */
export function afcdRecordsFromSheets(
  profileRows: readonly (readonly unknown[])[],
  detailRows?: readonly (readonly unknown[])[],
): AfcdRecord[] {
  const gravity = new Map<string, number>();
  if (detailRows) {
    for (const d of tableFrom(detailRows)) {
      const sg = toNumber(d['Specific Gravity']);
      if (sg !== null && sg > 0) gravity.set(String(d[KEY_HEADER]).trim(), sg);
    }
  }
  const records: AfcdRecord[] = [];
  for (const values of tableFrom(profileRows)) {
    const key = String(values[KEY_HEADER]).trim();
    const name = typeof values[NAME_HEADER] === 'string' ? values[NAME_HEADER].trim() : '';
    if (!name) continue;
    records.push({ key, name, specificGravity: gravity.get(key) ?? null, values });
  }
  return records;
}

export function normaliseAfcd(rec: AfcdRecord): FoodDetail {
  const first = (columns: readonly string[]): number | null => {
    for (const c of columns) {
      const n = toNumber(rec.values[c]);
      if (n !== null) return n;
    }
    return null;
  };
  const kj = first(AFCD_KJ_COLUMNS);
  const sg = rec.specificGravity !== null && rec.specificGravity > 0 ? rec.specificGravity : null;

  return {
    ref: makeRef('afcd', rec.key),
    name: rec.name,
    provider: 'afcd',
    nutrients: cleanNutrients({
      kcal: kj === null ? null : kjToKcal(kj),
      protein_g: first(AFCD_COLUMNS.protein_g),
      carbs_g: first(AFCD_COLUMNS.carbs_g),
      fat_g: first(AFCD_COLUMNS.fat_g),
      fibre_g: first(AFCD_COLUMNS.fibre_g),
      sugar_g: first(AFCD_COLUMNS.sugar_g),
      sat_fat_g: first(AFCD_COLUMNS.sat_fat_g),
      sodium_mg: first(AFCD_COLUMNS.sodium_mg),
      iron_mg: first(AFCD_COLUMNS.iron_mg),
      calcium_mg: first(AFCD_COLUMNS.calcium_mg),
      magnesium_mg: first(AFCD_COLUMNS.magnesium_mg),
      vitamin_c_mg: first(AFCD_COLUMNS.vitamin_c_mg),
    }),
    // AFCD has no household measures; liquids with a specific gravity get a 100 ml portion.
    portions: cleanPortions(sg ? [{ label: '100 ml', grams: 100 * sg }] : []),
    attribution: ATTRIBUTION.afcd,
  };
}
