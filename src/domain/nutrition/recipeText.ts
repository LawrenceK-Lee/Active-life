// Recipe text read from a photo on the device (OCR) → ImportedRecipe. Pure: no React, no IO.
// Handles cookbook pages and recipe cards with or without "Ingredients" / "Method" headings,
// lines wrapped by the camera, numbered or unnumbered steps, and printed nutrition.
import type { ImportedRecipe, ServingNutrition } from './importTypes';

const INGREDIENT_HEADING =
  /^(?:ingredients?|you(?:'|’)?ll need|you will need|what you(?:'|’)?ll need|what you need|shopping list)\s*:?$/i;
const METHOD_HEADING =
  /^(?:method|directions?|instructions?|steps|preparation|how to make(?: it)?|to make|cooking instructions)\s*:?$/i;
const NUTRITION_HEADING =
  /^(?:nutrition(?:al)?(?: info(?:rmation)?| facts| values)?|per serving|nutrition per serving)\s*:?$/i;
const OTHER_HEADING = /^(?:notes?|tips?|to serve|serving suggestions?|storage|variations?)\s*:?$/i;

const FRACTIONS = '½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞';
const STARTS_WITH_AMOUNT = new RegExp(`^(?:\\d|[${FRACTIONS}])`);
const STEP_NUMBER = /^(?:step\s*)?(\d{1,2})\s*[.):]\s+|^step\s*(\d{1,2})\s*[-–:]?\s*/i;
const BULLET = /^[•·▪●○◦*-]\s*/;

const DURATION =
  /(\d+(?:[.,]\d+)?)\s*(h|hrs?|hours?)\b(?:\s*(?:and\s*)?(\d+)\s*(?:m|mins?|minutes?)\b)?|(\d+)\s*(?:m|mins?|minutes?)\b/i;

/** "1 hr 15 mins", "45 minutes", "1.5 hours", "1h 30m" → minutes. */
export function parseDurationText(s: string): number | null {
  const m = DURATION.exec(s);
  if (!m) return null;
  if (m[4]) return Number(m[4]) || null;
  const hours = Number(m[1].replace(',', '.'));
  const minutes = m[3] ? Number(m[3]) : 0;
  const total = Math.round(hours * 60 + minutes);
  return total > 0 ? total : null;
}

const SERVINGS =
  /\b(?:serves|servings?|makes|yield|portions?)\s*:?\s*(\d+)(?:\s*(?:-|–|to)\s*\d+)?/i;
const PREP = /\bprep(?:aration)?(?:\s*time)?\s*:?\s*([^|,;]*)/i;
const COOK = /\b(?:cook(?:ing)?|bake|baking)(?:\s*time)?\s*:?\s*([^|,;]*)/i;
const TOTAL = /\b(?:total|ready in)(?:\s*time)?\s*:?\s*([^|,;]*)/i;

/** A short line that only holds servings / times, e.g. "Serves 4 · Prep 10 min · Cook 25 min". */
function isMetaLine(line: string): boolean {
  if (line.length > 80) return false;
  const stripped = line
    .replace(SERVINGS, '')
    .replace(
      /\b(?:prep(?:aration)?|cook(?:ing)?|bake|baking|total|ready in)(?:\s*time)?\s*:?/gi,
      '',
    )
    .replace(new RegExp(DURATION.source, 'gi'), '')
    .replace(/(?:people|persons?|portions?|servings?|pieces?)/gi, '')
    .replace(/[\s|·•,;:/()-]+/g, '');
  return stripped.length === 0 && (SERVINGS.test(line) || DURATION.test(line));
}

const NUTRIENT_PATTERNS: [keyof ServingNutrition, RegExp, 'kcal' | 'g' | 'mg'][] = [
  ['kcal', /\b(?:calories|kcal|energy|cals?)\s*:?\s*(\d+(?:[.,]\d+)?)\s*(kj|kcal|cal)?/i, 'kcal'],
  ['kcal', /(\d+(?:[.,]\d+)?)\s*(kcal|calories|cals?)\b/i, 'kcal'],
  ['protein_g', /\bprotein\s*:?\s*(\d+(?:[.,]\d+)?)\s*g\b/i, 'g'],
  ['carbs_g', /\bcarb(?:ohydrate)?s?\s*:?\s*(\d+(?:[.,]\d+)?)\s*g\b/i, 'g'],
  ['fat_g', /(?<!saturated\s)(?<!sat\.?\s)\b(?:total\s+)?fat\s*:?\s*(\d+(?:[.,]\d+)?)\s*g\b/i, 'g'],
  ['iron_mg', /\biron\s*:?\s*(\d+(?:[.,]\d+)?)\s*mg\b/i, 'mg'],
];

/** True when the line states at least one nutrient amount ("Protein 20g", "350 kcal"). */
function isNutritionLine(line: string): boolean {
  return NUTRIENT_PATTERNS.some(([, re]) => re.test(line)) && !isIngredientAmountLine(line);
}

/** "2 tbsp protein powder" is an ingredient, not a nutrition line. */
function isIngredientAmountLine(line: string): boolean {
  return (
    /^\d+(?:[.,/]\d+)?\s*(?:g|kg|ml|l|tsp|tbsp|cups?|oz|lb)\b\s+[a-z]/i.test(line) &&
    !/\b(?:kcal|calories)\b/i.test(line)
  );
}

export function parseNutritionText(lines: readonly string[]): ServingNutrition | null {
  const out: ServingNutrition = {};
  for (const line of lines) {
    for (const [key, re, unit] of NUTRIENT_PATTERNS) {
      if (out[key] !== undefined) continue;
      const m = re.exec(line);
      if (!m) continue;
      let n = Number(m[1].replace(',', '.'));
      if (!Number.isFinite(n)) continue;
      if (unit === 'kcal' && m[2]?.toLowerCase() === 'kj') n = Math.round(n / 4.184);
      out[key] = n;
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

function looksLikeIngredient(line: string): boolean {
  if (STEP_NUMBER.test(line)) return false;
  if (BULLET.test(line)) return true;
  return STARTS_WITH_AMOUNT.test(line) && line.length <= 70;
}

/** Joins camera-wrapped ingredient lines ("1 cup chicken stock," + "or water"). */
function mergeIngredients(lines: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of lines) {
    const line = raw.replace(BULLET, '').trim();
    if (!line) continue;
    const prev = out[out.length - 1];
    const continues =
      prev !== undefined &&
      !looksLikeIngredient(raw) &&
      (/[,(–-]$|\b(?:and|or|of|plus)$/i.test(prev) ||
        /^(?:\(|or\b|and\b|plus\b|to taste\b|for\b)/i.test(line) ||
        prev.split('(').length > prev.split(')').length);
    if (continues) out[out.length - 1] = `${prev} ${line}`;
    // A sub-heading inside the list ("For the sauce:") carries no ingredient.
    else if (!/:$/.test(line) || STARTS_WITH_AMOUNT.test(line)) out.push(line);
  }
  return out;
}

/** Steps: each number starts one; without numbers, a sentence end starts the next. */
function mergeSteps(lines: readonly string[]): string[] {
  const numbered = lines.filter((l) => STEP_NUMBER.test(l)).length >= 2;
  const out: string[] = [];
  for (const raw of lines) {
    const isNew = numbered ? STEP_NUMBER.test(raw) : true;
    const line = raw.replace(STEP_NUMBER, '').replace(BULLET, '').trim();
    if (!line) continue;
    const prev = out[out.length - 1];
    const joinToPrev = prev !== undefined && (numbered ? !isNew : !/[.!?)]$/.test(prev));
    if (joinToPrev) out[out.length - 1] = `${prev} ${line}`;
    else out.push(line);
  }
  return out;
}

function cleanLines(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 1 && !/^\d{1,3}$/.test(l)); // drop page numbers and specks
}

type Section = 'head' | 'ingredients' | 'method' | 'nutrition' | 'other';

/**
 * Builds a recipe from OCR text. Null when no ingredients can be found, so the caller can ask
 * for a clearer photo. Nutrition is only what is printed (per serving).
 */
export function recipeFromText(text: string): ImportedRecipe | null {
  const lines = cleanLines(text);
  if (lines.length === 0) return null;

  // Metadata anywhere on the page.
  let servings: number | null = null;
  let prepMin: number | null = null;
  let cookMin: number | null = null;
  let totalMin: number | null = null;
  // Only short servings/time lines count: steps say "cook for 5 minutes" too.
  for (const line of lines.filter(isMetaLine)) {
    const s = SERVINGS.exec(line);
    if (s && servings === null) servings = Number(s[1]) || null;
    for (const part of line.split(/[|·•,;]/)) {
      const p = PREP.exec(part);
      if (p && prepMin === null) prepMin = parseDurationText(p[1]);
      const c = COOK.exec(part);
      if (c && cookMin === null) cookMin = parseDurationText(c[1]);
      const t = TOTAL.exec(part);
      if (t && totalMin === null) totalMin = parseDurationText(t[1]);
    }
  }
  if (prepMin === null && cookMin === null) cookMin = totalMin;

  const hasHeadings = lines.some((l) => INGREDIENT_HEADING.test(l) || METHOD_HEADING.test(l));
  const head: string[] = [];
  const ingredientLines: string[] = [];
  const methodLines: string[] = [];
  const nutritionLines: string[] = [];
  let section: Section = 'head';

  for (const line of lines) {
    if (INGREDIENT_HEADING.test(line)) section = 'ingredients';
    else if (METHOD_HEADING.test(line)) section = 'method';
    else if (NUTRITION_HEADING.test(line)) section = 'nutrition';
    else if (OTHER_HEADING.test(line)) section = 'other';
    else if (isMetaLine(line)) continue;
    else if (section === 'nutrition' || isNutritionLine(line)) nutritionLines.push(line);
    else if (section === 'other') continue;
    else if (hasHeadings) {
      if (section === 'ingredients') ingredientLines.push(line);
      else if (section === 'method') methodLines.push(line);
      else head.push(line);
    } else if (looksLikeIngredient(line) && methodLines.length === 0) ingredientLines.push(line);
    else if (ingredientLines.length === 0 && !STEP_NUMBER.test(line)) head.push(line);
    else if (
      !looksLikeIngredient(line) &&
      methodLines.length === 0 &&
      ingredientLines.length > 0 &&
      !STEP_NUMBER.test(line) &&
      line.length < 40 &&
      !/[.!?]$/.test(line)
    ) {
      // Short line inside the list without an amount: "salt and pepper", or a wrapped line.
      ingredientLines.push(line);
    } else methodLines.push(line);
  }

  const ingredients = mergeIngredients(ingredientLines);
  const instructions = mergeSteps(methodLines);
  if (ingredients.length === 0 || (ingredients.length < 2 && instructions.length === 0))
    return null;

  const title =
    head
      .find((l) => l.length <= 80 && !STARTS_WITH_AMOUNT.test(l) && !/[.!?]$/.test(l))
      ?.replace(/:$/, '') ?? 'Imported recipe';

  return {
    title,
    servings,
    prepMin,
    cookMin,
    ingredients,
    instructions,
    imageUrl: null,
    sourceUrl: null,
    nutrition: parseNutritionText(nutritionLines),
    source: 'text',
  };
}
