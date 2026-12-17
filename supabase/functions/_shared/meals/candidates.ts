// Food-database hits → per-serving meal candidates. Pure and unit-tested.

import { cleanNutrition } from '../recipes/types.ts';
import type { FoodHit, Portion } from '../nutrition/types.ts';
import type { MealCandidate } from './types.ts';

export const MIN_MEAL_QUERY = 2;
export const MAX_MEAL_QUERY = 120;

/** Portions that describe a whole item as sold, best first; tiny measures (tsp, 1 oz) last. */
const SERVING_WORDS =
  /\b(serving|sandwich|burger|wrap|burrito|taco|slice|piece|item|meal|bowl|order|box|pack|bar|portion|each|regular|medium|large|small|1 [a-z]+)\b/i;
const TINY = /^\s*[\d./\s]*(tsp|tbsp|teaspoons?|tablespoons?|oz|ounces?|g|grams?|cups?|fl oz)\b/i;

export function servingPortion(portions: readonly Portion[] | undefined): Portion | null {
  if (!portions || portions.length === 0) return null;
  const usable = portions.filter((p) => p.grams > 0);
  const named = usable.find((p) => SERVING_WORDS.test(p.label) && !TINY.test(p.label));
  return named ?? usable.find((p) => !TINY.test(p.label)) ?? null;
}

function titleCase(s: string): string {
  return s === s.toUpperCase() ? s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : s;
}

/** Scales per-100 g hit nutrients to one serving. Hits without a serving size are skipped. */
export function mealCandidatesFromHits(hits: readonly FoodHit[], limit = 6): MealCandidate[] {
  const out: MealCandidate[] = [];
  for (const hit of hits) {
    if (out.length >= limit) break;
    if (!hit.nutrients || hit.nutrients.kcal === null) continue;
    const portion = servingPortion(hit.portions);
    if (!portion) continue;
    const f = portion.grams / 100;
    const n = hit.nutrients;
    const nutrition = cleanNutrition({
      kcal: n.kcal === null ? null : Math.round(n.kcal * f),
      protein_g: n.protein_g === null ? null : n.protein_g * f,
      carbs_g: n.carbs_g === null ? null : n.carbs_g * f,
      fat_g: n.fat_g === null ? null : n.fat_g * f,
      iron_mg: n.iron_mg === null ? null : n.iron_mg * f,
    });
    if (!nutrition) continue;
    const label = portion.label.includes('g)')
      ? portion.label
      : `${portion.label} (${Math.round(portion.grams)} g)`;
    out.push({
      name: titleCase(hit.name),
      brand: hit.brand ? titleCase(hit.brand) : null,
      serving: label,
      nutrition,
      sourceUrl: null,
      basis: 'published',
      provider: hit.provider === 'off' ? 'off' : 'usda',
    });
  }
  return out;
}

export type MealRequest = { query: string; country: string | null; web: boolean };

/** `{ query, country?, web? }` → request, or an error message. */
export function parseMealRequest(
  body: unknown,
): { ok: true; value: MealRequest } | { ok: false; error: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, error: 'Body must be a JSON object.' };
  }
  const b = body as Record<string, unknown>;
  if (typeof b.query !== 'string') return { ok: false, error: 'Say what you had.' };
  const query = b.query.replace(/\s+/g, ' ').trim();
  if (query.length < MIN_MEAL_QUERY) return { ok: false, error: 'Say what you had.' };
  if (query.length > MAX_MEAL_QUERY) return { ok: false, error: 'Keep it under 120 characters.' };
  let country: string | null = null;
  if (typeof b.country === 'string' && /^[A-Za-z]{2}$/.test(b.country.trim())) {
    country = b.country.trim().toUpperCase();
  }
  return { ok: true, value: { query, country, web: b.web === true } };
}
