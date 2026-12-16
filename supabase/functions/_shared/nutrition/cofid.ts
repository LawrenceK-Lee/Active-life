// CoFID 2021 (McCance and Widdowson's Composition of Foods Integrated Dataset): xlsx sheet rows
// → normalised foods. Values are per 100 g, except alcoholic beverages (food groups Q*) which
// are per 100 ml; those are converted with the specific gravity when the dataset gives one.
// Cell codes: "Tr" = trace (→ 0), "N" = present but not measured (→ null), blank = unknown.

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

export const COFID_NUTRIENT_SHEETS = ['1.3 Proximates', '1.4 Inorganics', '1.5 Vitamins'] as const;
export const COFID_FACTORS_SHEET = '1.2 Factors';

/** Row index of the nutrient-code header ("KCALS", "FE", ...) in the nutrient sheets. */
const CODE_ROW = 1;
/** Columns 0–6 are Food Code, Food Name, Description, Group, Previous, References, Footnote. */
const FIRST_VALUE_COL = 7;
const FOOD_CODE = /^\d{2}-\d{3,4}$/;

/** CoFID nutrient codes per normalised field, in order of preference. */
export const COFID_CODES: Readonly<Record<Exclude<NutrientKey, 'kcal'>, readonly string[]>> = {
  protein_g: ['PROT'],
  carbs_g: ['CHO'],
  fat_g: ['FAT'],
  fibre_g: ['AOACFIB', 'ENGFIB'], // AOAC fibre (as on UK labels), else NSP (Englyst)
  sugar_g: ['TOTSUG'],
  sat_fat_g: ['SATFOD'],
  sodium_mg: ['NA'],
  iron_mg: ['FE'],
  calcium_mg: ['CA'],
  magnesium_mg: ['MG'],
  vitamin_c_mg: ['VITC'],
};

export interface CofidSheet {
  name: string;
  rows: readonly (readonly unknown[])[];
}

export interface CofidRecord {
  /** The CoFID food code, suffixed ("_2") when the dataset reuses a code for another food. */
  code: string;
  name: string;
  group: string | null;
  specificGravity: number | null;
  /** Raw cell values keyed by CoFID nutrient code. */
  values: Record<string, unknown>;
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
}

/** "Tr" → 0, "N" / blank → null, "(1.2)" → 1.2, numbers as-is. */
export function parseCofidValue(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const s = value.trim();
  if (/^tr$/i.test(s)) return 0;
  return toNumber(s.replace(/^\((.*)\)$/, '$1'));
}

/**
 * Merges the nutrient sheets (and specific gravity from the Factors sheet) into one record per food.
 * Rows are matched on code + name: CoFID 2021 reuses code 13-669 for two foods, so a repeated
 * code with another name gets a suffixed id ("13-669_2").
 */
export function cofidRecordsFromSheets(sheets: readonly CofidSheet[]): CofidRecord[] {
  const records = new Map<string, CofidRecord>();
  const perCode = new Map<string, number>();
  const keyOf = (code: string, name: string) => `${code}|${name.toLowerCase()}`;

  for (const sheetName of COFID_NUTRIENT_SHEETS) {
    const sheet = sheets.find((s) => s.name === sheetName);
    if (!sheet) throw new Error(`CoFID: sheet "${sheetName}" not found`);
    const codes = sheet.rows[CODE_ROW] ?? [];
    for (const row of sheet.rows) {
      const code = str(row[0]);
      const name = str(row[1]);
      if (!FOOD_CODE.test(code) || !name) continue;
      const key = keyOf(code, name);
      let rec = records.get(key);
      if (!rec) {
        const n = (perCode.get(code) ?? 0) + 1;
        perCode.set(code, n);
        rec = {
          code: n === 1 ? code : `${code}_${n}`,
          name,
          group: str(row[3]) || null,
          specificGravity: null,
          values: {},
        };
        records.set(key, rec);
      }
      for (let c = FIRST_VALUE_COL; c < codes.length; c++) {
        const nutrient = str(codes[c]);
        if (nutrient) rec.values[nutrient] = row[c] ?? null;
      }
    }
  }

  const factors = sheets.find((s) => s.name === COFID_FACTORS_SHEET);
  const sgCol =
    factors?.rows[0]?.findIndex((h) => str(h).toLowerCase() === 'specific gravity') ?? -1;
  if (factors && sgCol >= 0) {
    for (const row of factors.rows) {
      const rec = records.get(keyOf(str(row[0]), str(row[1])));
      if (rec) rec.specificGravity = parseCofidValue(row[sgCol]);
    }
  }

  return [...records.values()];
}

export function normaliseCofid(rec: CofidRecord): FoodDetail {
  const v = (code: string): number | null => parseCofidValue(rec.values[code]);
  const first = (codes: readonly string[]): number | null => {
    for (const c of codes) {
      const n = v(c);
      if (n !== null) return n;
    }
    return null;
  };

  const sg = rec.specificGravity !== null && rec.specificGravity > 0 ? rec.specificGravity : null;
  // Alcoholic beverages are per 100 ml: per 100 g = per 100 ml ÷ specific gravity.
  const scale = rec.group?.startsWith('Q') && sg ? 1 / sg : 1;
  const scaled = (n: number | null): number | null => (n === null ? null : n * scale);

  let kcal = v('KCALS');
  if (kcal === null) {
    const kj = v('KJ');
    if (kj !== null) kcal = kjToKcal(kj);
  }

  return {
    ref: makeRef('cofid', rec.code),
    name: rec.name,
    provider: 'cofid',
    nutrients: cleanNutrients({
      kcal: scaled(kcal),
      protein_g: scaled(first(COFID_CODES.protein_g)),
      carbs_g: scaled(first(COFID_CODES.carbs_g)),
      fat_g: scaled(first(COFID_CODES.fat_g)),
      fibre_g: scaled(first(COFID_CODES.fibre_g)),
      sugar_g: scaled(first(COFID_CODES.sugar_g)),
      sat_fat_g: scaled(first(COFID_CODES.sat_fat_g)),
      sodium_mg: scaled(first(COFID_CODES.sodium_mg)),
      iron_mg: scaled(first(COFID_CODES.iron_mg)),
      calcium_mg: scaled(first(COFID_CODES.calcium_mg)),
      magnesium_mg: scaled(first(COFID_CODES.magnesium_mg)),
      vitamin_c_mg: scaled(first(COFID_CODES.vitamin_c_mg)),
    }),
    // CoFID has no household measures; liquids with a specific gravity get a 100 ml portion.
    portions: cleanPortions(sg ? [{ label: '100 ml', grams: 100 * sg }] : []),
    attribution: ATTRIBUTION.cofid,
  };
}
