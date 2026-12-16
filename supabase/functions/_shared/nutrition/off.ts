// Open Food Facts: URLs and JSON → normalised types.
// Search uses search-a-licious (search.openfoodfacts.org): the legacy /cgi/search.pl and
// /api/v2/search now require an Open Food Facts account. Product reads use /api/v2/product.
// `<nutrient>_100g` values are in grams (kcal / kJ for energy) per 100 g (or 100 ml for drinks).

import { ATTRIBUTION } from './providers.ts';
import {
  cleanNutrients,
  cleanPortions,
  kjToKcal,
  makeRef,
  toNumber,
  type FoodDetail,
  type FoodHit,
  type Nutrients,
  type Portion,
} from './types.ts';

/** Descriptive User-Agent, as Open Food Facts asks of API clients (no personal contact details). */
export const OFF_USER_AGENT = 'ActiveLife/0.1 (personal app)';

export const OFF_SEARCH_URL = 'https://search.openfoodfacts.org/search';
export const OFF_PRODUCT_URL = 'https://world.openfoodfacts.org/api/v2/product';

const FIELDS = [
  'code',
  'product_name',
  'product_name_en',
  'brands',
  'nutriments',
  'serving_size',
  'serving_quantity',
  'serving_quantity_unit',
  'product_quantity',
  'product_quantity_unit',
  // Without `quantity` the product API leaves out product_quantity when nutriments are requested.
  'quantity',
].join(',');

export function offSearchUrl(query: string, limit: number): string {
  const params = new URLSearchParams({
    q: query,
    // Over-fetch: hits without a name or nutrition data are dropped.
    page_size: String(Math.min(100, limit * 2)),
    langs: 'en',
    boost_phrase: 'true',
    fields: FIELDS,
  });
  return `${OFF_SEARCH_URL}?${params.toString()}`;
}

export function offProductUrl(code: string): string {
  return `${OFF_PRODUCT_URL}/${encodeURIComponent(code)}?fields=${FIELDS}`;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Per-100 g values only (`*_prepared_*` and per-serving values are ignored). */
function nutrientsFrom(nutriments: unknown): Nutrients {
  const n = isRecord(nutriments) ? nutriments : {};
  const g = (key: string): number | null => toNumber(n[`${key}_100g`]);
  const mg = (key: string): number | null => {
    const v = g(key);
    return v === null ? null : v * 1000;
  };

  let kcal = g('energy-kcal');
  if (kcal === null) {
    const kj = g('energy-kj') ?? g('energy');
    if (kj !== null) kcal = kjToKcal(kj);
  }

  let sodium = mg('sodium');
  if (sodium === null) {
    const salt = g('salt');
    if (salt !== null) sodium = (salt / 2.5) * 1000;
  }

  return cleanNutrients({
    kcal,
    protein_g: g('proteins'),
    carbs_g: g('carbohydrates'),
    fat_g: g('fat'),
    fibre_g: g('fiber'),
    sugar_g: g('sugars'),
    sat_fat_g: g('saturated-fat'),
    sodium_mg: sodium,
    iron_mg: mg('iron'),
    calcium_mg: mg('calcium'),
    magnesium_mg: mg('magnesium'),
    vitamin_c_mg: mg('vitamin-c'),
  });
}

function hasAnyValue(n: Nutrients): boolean {
  return Object.values(n).some((v) => v !== null);
}

function portionsFrom(p: Record<string, unknown>): Portion[] {
  const raw: { label: string; grams: number | null }[] = [];
  const serving = toNumber(p.serving_quantity);
  const servingUnit = typeof p.serving_quantity_unit === 'string' ? p.serving_quantity_unit : 'g';
  if (serving !== null && servingUnit === 'g') {
    const label =
      typeof p.serving_size === 'string' && p.serving_size.trim()
        ? p.serving_size
        : `1 serving (${serving} g)`;
    raw.push({ label, grams: serving });
  }
  const pack = toNumber(p.product_quantity);
  const packUnit = typeof p.product_quantity_unit === 'string' ? p.product_quantity_unit : 'g';
  if (pack !== null && packUnit === 'g') {
    raw.push({ label: `1 pack (${Math.round(pack * 10) / 10} g)`, grams: pack });
  }
  return cleanPortions(raw);
}

/** search-a-licious returns brand tags ("xx:butcher-s-speciality"); the product API a plain string. */
function brandFrom(brands: unknown): string | undefined {
  const first = Array.isArray(brands)
    ? brands[0]
    : typeof brands === 'string'
      ? brands.split(',')[0]
      : undefined;
  if (typeof first !== 'string') return undefined;
  const tagged = /^[a-z]{2}:/.test(first);
  let brand = first.replace(/^[a-z]{2}:/, '').trim();
  if (tagged && brand === brand.toLowerCase()) {
    brand = brand
      .replace(/-s(?=-|$)/g, "'s")
      .replace(/-/g, ' ')
      .replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  }
  return brand || undefined;
}

function nameFrom(p: Record<string, unknown>): string {
  for (const key of ['product_name', 'product_name_en']) {
    const v = p[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

/** search-a-licious response → hits. Products without a name or any nutrition value are dropped. */
export function normaliseOffSearch(json: unknown, limit = Infinity): FoodHit[] {
  if (!isRecord(json) || !Array.isArray(json.hits)) return [];
  const hits: FoodHit[] = [];
  for (const p of json.hits) {
    if (hits.length >= limit) break;
    if (!isRecord(p) || typeof p.code !== 'string' || !p.code) continue;
    const name = nameFrom(p);
    const nutrients = nutrientsFrom(p.nutriments);
    if (!name || !hasAnyValue(nutrients)) continue;
    const hit: FoodHit = {
      ref: makeRef('off', p.code),
      name,
      provider: 'off',
      nutrients,
      portions: portionsFrom(p),
    };
    const brand = brandFrom(p.brands);
    if (brand) hit.brand = brand;
    hits.push(hit);
  }
  return hits;
}

export class OffNotFoundError extends Error {
  constructor(code: string) {
    super(`Open Food Facts has no product ${code}`);
    this.name = 'OffNotFoundError';
  }
}

/** `/api/v2/product/{code}` response → detail. Throws OffNotFoundError for unknown products. */
export function normaliseOffProduct(json: unknown): FoodDetail {
  if (!isRecord(json)) throw new Error('Open Food Facts: unexpected product payload');
  const code = typeof json.code === 'string' ? json.code : '';
  if (json.status !== 1 || !isRecord(json.product)) throw new OffNotFoundError(code);
  const p = json.product;
  const id = typeof p.code === 'string' && p.code ? p.code : code;
  const name = nameFrom(p);
  const brand = brandFrom(p.brands);
  return {
    ref: makeRef('off', id),
    name: name || (brand ? `${brand} product ${id}` : `Product ${id}`),
    provider: 'off',
    nutrients: nutrientsFrom(p.nutriments),
    portions: portionsFrom(p),
    attribution: ATTRIBUTION.off,
  };
}
