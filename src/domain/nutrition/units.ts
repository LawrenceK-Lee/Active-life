// Quantity + unit → grams for recipe ingredients. Pure: no React, no IO.
// Volumes are metric (cup = 250 ml, tbsp = 15 ml, tsp = 5 ml). Unknown conversions return null
// so the UI can ask for grams instead of guessing.
import type { Portion } from './types';

export const UNITS = [
  'g',
  'kg',
  'mg',
  'ml',
  'l',
  'tsp',
  'tbsp',
  'cup',
  'oz',
  'lb',
  'piece',
  'serving',
] as const;
export type Unit = (typeof UNITS)[number];

export function isUnit(value: unknown): value is Unit {
  return typeof value === 'string' && (UNITS as readonly string[]).includes(value);
}

const MASS_G: Partial<Record<Unit, number>> = {
  g: 1,
  kg: 1000,
  mg: 0.001,
  oz: 28.349523125,
  lb: 453.59237,
};

const VOLUME_ML: Partial<Record<Unit, number>> = {
  ml: 1,
  l: 1000,
  tsp: 5,
  tbsp: 15,
  cup: 250,
};

export function isMassUnit(unit: Unit): boolean {
  return MASS_G[unit] !== undefined;
}

export function isVolumeUnit(unit: Unit): boolean {
  return VOLUME_ML[unit] !== undefined;
}

/** Millilitres in one of a volume unit, or null for mass/count units. */
export function mlPerUnit(unit: Unit): number | null {
  return VOLUME_ML[unit] ?? null;
}

const VOLUME_WORDS: Record<string, number> = {
  ml: 1,
  millilitre: 1,
  milliliter: 1,
  l: 1000,
  litre: 1000,
  liter: 1000,
  tsp: 5,
  teaspoon: 5,
  tbsp: 15,
  tablespoon: 15,
  cup: 250,
};

const MASS_OR_VOLUME_LABEL =
  /^\s*[\d.,/]+\s*(g|gram|grams|kg|mg|oz|lb|ml|l|millilitres?|milliliters?|litres?|liters?|tsp|teaspoons?|tbsp|tablespoons?|cups?|fl\.? ?oz)\b/i;

/**
 * Grams per ml from a volume portion such as "100 ml" → 92 g (0.92 g/ml), or null when no
 * portion is a plain volume. Prefers the largest volume (least rounding error).
 */
export function densityFromPortions(
  portions: readonly Portion[] | null | undefined,
): number | null {
  let best: { ml: number; density: number } | null = null;
  for (const p of portions ?? []) {
    const m = /^\s*(\d+(?:\.\d+)?)\s*([a-z]+)\b/i.exec(p.label);
    if (!m) continue;
    const word = m[2].toLowerCase().replace(/s$/, '');
    const perUnit = VOLUME_WORDS[word];
    if (perUnit === undefined || !(p.grams > 0)) continue;
    const ml = Number(m[1]) * perUnit;
    if (!(ml > 0)) continue;
    if (!best || ml > best.ml) best = { ml, density: p.grams / ml };
  }
  return best ? best.density : null;
}

const PIECE_WORDS = [
  /\bmedium\b/i,
  /\bwhole\b/i,
  /\beach\b/i,
  /\bpieces?\b/i,
  /\bitems?\b/i,
  /\bslices?\b/i,
  /\bsmall\b/i,
  /\blarge\b/i,
];
const SERVING_WORDS = [/\bservings?\b/i, /\bserves?\b/i, /\bportions?\b/i];

/**
 * The food portion that one `piece` or `serving` means: e.g. "1 medium" for a piece, "1 serving"
 * for a serving. Mass/volume portions ("100 ml", "55 g") never count. Null when nothing fits.
 */
export function matchPortion(
  unit: 'piece' | 'serving',
  portions: readonly Portion[] | null | undefined,
): Portion | null {
  const usable = (portions ?? []).filter((p) => p.grams > 0 && !MASS_OR_VOLUME_LABEL.test(p.label));
  const words = unit === 'piece' ? PIECE_WORDS : SERVING_WORDS;
  for (const word of words) {
    const hit = usable.find((p) => word.test(p.label));
    if (hit) return hit;
  }
  if (unit === 'piece') {
    // Any other "1 <thing>" count portion, e.g. "1 individual container".
    const counted = usable.find((p) => /^\s*1\s+[a-z]/i.test(p.label));
    if (counted) return counted;
  }
  return null;
}

/** Leading count of a portion label ("2 slices" → 2), defaulting to 1. */
function portionCount(label: string): number {
  const m = /^\s*(\d+(?:\.\d+)?)\s/.exec(label);
  const n = m ? Number(m[1]) : 1;
  return n > 0 ? n : 1;
}

/**
 * Grams for `qty` of `unit`. Volumes use `density` g/ml (default 1, i.e. water). `piece` and
 * `serving` need a matching food portion. Returns null when the conversion is unknown or the
 * quantity is missing/negative.
 */
export function toGrams(
  qty: number | null | undefined,
  unit: string | null | undefined,
  portions?: readonly Portion[] | null,
  density?: number | null,
): number | null {
  if (qty == null || !Number.isFinite(qty) || qty < 0) return null;
  if (!isUnit(unit)) return null;
  const mass = MASS_G[unit];
  if (mass !== undefined) return qty * mass;
  const ml = VOLUME_ML[unit];
  if (ml !== undefined) {
    const d = density != null && Number.isFinite(density) && density > 0 ? density : 1;
    return qty * ml * d;
  }
  const portion = matchPortion(unit as 'piece' | 'serving', portions);
  if (!portion) return null;
  return (qty * portion.grams) / portionCount(portion.label);
}
