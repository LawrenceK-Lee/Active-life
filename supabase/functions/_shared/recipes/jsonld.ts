// Recipe pages → ImportedRecipe, from schema.org/Recipe JSON-LD (used by most recipe sites,
// because search engines read it). Pure and unit-tested; the Edge Function does the fetching.

import { cleanNutrition, type ImportedRecipe, type ServingNutrition } from './types.ts';

/** Page text sent to Claude when a page has no structured recipe. */
export const MAX_PAGE_TEXT = 30_000;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  frac12: '½',
  frac14: '¼',
  frac34: '¾',
  deg: '°',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  hellip: '…',
  eacute: 'é',
  egrave: 'è',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const n =
        code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : whole;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/** Strips tags, decodes entities and collapses whitespace. */
export function cleanText(s: string): string {
  return decodeEntities(s.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/** The JSON of every `<script type="application/ld+json">` block that parses. */
export function extractJsonLd(html: string): unknown[] {
  const out: unknown[] = [];
  const re = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    const raw = (m[1] ?? '')
      .replace(/^\s*<!\[CDATA\[/, '')
      .replace(/\]\]>\s*$/, '')
      .trim();
    if (!raw) continue;
    try {
      out.push(JSON.parse(raw));
    } catch {
      // Some sites put raw newlines inside strings: try once more with them escaped.
      try {
        out.push(JSON.parse(raw.replace(/[\u0000-\u001f]+/g, ' ')));
      } catch {
        // Not valid JSON: skip this block.
      }
    }
  }
  return out;
}

function hasType(node: Record<string, unknown>, type: string): boolean {
  const t = node['@type'];
  if (typeof t === 'string') return t.toLowerCase() === type.toLowerCase();
  return (
    Array.isArray(t) &&
    t.some((x) => typeof x === 'string' && x.toLowerCase() === type.toLowerCase())
  );
}

/** Depth-first search for the first schema.org Recipe node (handles arrays, @graph, mainEntity). */
export function findRecipeNode(json: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 8) return null;
  if (Array.isArray(json)) {
    for (const item of json) {
      const found = findRecipeNode(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (!isRecord(json)) return null;
  if (hasType(json, 'Recipe')) return json;
  for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']) {
    if (key in json) {
      const found = findRecipeNode(json[key], depth + 1);
      if (found) return found;
    }
  }
  return null;
}

/** ISO 8601 duration ("PT1H30M", "P0DT0H20M") → whole minutes; null when absent or unparseable. */
export function parseIsoDuration(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const m =
    /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(
      value.trim(),
    );
  if (!m || value.trim().toUpperCase() === 'P' || value.trim().toUpperCase() === 'PT') return null;
  const [d, h, min, s] = m.slice(1).map((x) => (x ? Number(x) : 0));
  const total = Math.round(d * 1440 + h * 60 + min + s / 60);
  return total > 0 ? total : null;
}

/** recipeYield ("4", 4, "4 servings", ["4", "4 servings"], "Serves 4-6") → servings. */
export function parseYield(value: unknown): number | null {
  const values = Array.isArray(value) ? value : [value];
  for (const v of values) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) return Math.round(v * 100) / 100;
    if (typeof v !== 'string') continue;
    const m = /(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:[.,]\d+)?))?/.exec(v);
    if (!m) continue;
    const lo = Number(m[1].replace(',', '.'));
    // A range ("4-6") uses its low end: portions are then never smaller than the author meant.
    if (Number.isFinite(lo) && lo > 0) return lo;
  }
  return null;
}

/** "250 calories", "250 kcal", "1046 kJ", "12 g", "12.5g", 12 → number in the target unit. */
export function parseNutrientAmount(value: unknown, unit: 'kcal' | 'g' | 'mg'): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value !== 'string') return null;
  const m = /(\d+(?:[.,]\d+)?)\s*([a-zµμ]*)/i.exec(value.replace(/,(?=\d{3}\b)/g, ''));
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  const u = m[2].toLowerCase();
  if (unit === 'kcal') return u === 'kj' ? Math.round(n / 4.184) : n;
  if (unit === 'g') {
    if (u === 'mg') return n / 1000;
    return n;
  }
  // mg
  if (u === 'g') return n * 1000;
  if (u === 'µg' || u === 'μg' || u === 'mcg' || u === 'ug') return n / 1000;
  return n;
}

export function parseNutrition(value: unknown): ServingNutrition | null {
  if (!isRecord(value)) return null;
  return cleanNutrition({
    kcal: parseNutrientAmount(value.calories, 'kcal'),
    protein_g: parseNutrientAmount(value.proteinContent, 'g'),
    carbs_g: parseNutrientAmount(value.carbohydrateContent, 'g'),
    fat_g: parseNutrientAmount(value.fatContent, 'g'),
    iron_mg: parseNutrientAmount(value.ironContent, 'mg'),
  });
}

function textList(value: unknown): string[] {
  if (typeof value === 'string') {
    // Some sites put all steps in one string separated by newlines or <br>/<li>.
    return value
      .split(/\n+|<br\s*\/?>|<\/li>|<\/p>/i)
      .map(cleanText)
      .filter(Boolean);
  }
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => (typeof v === 'string' ? [cleanText(v)] : [])).filter(Boolean);
}

/** recipeInstructions: string | string[] | HowToStep[] | HowToSection[] (nested). */
export function parseInstructions(value: unknown, depth = 0): string[] {
  if (depth > 4 || value == null) return [];
  if (typeof value === 'string') return textList(value);
  if (Array.isArray(value)) return value.flatMap((v) => parseInstructions(v, depth + 1));
  if (!isRecord(value)) return [];
  if (hasType(value, 'HowToSection') || Array.isArray(value.itemListElement)) {
    const steps = parseInstructions(value.itemListElement, depth + 1);
    const name = typeof value.name === 'string' ? cleanText(value.name) : '';
    return name && steps.length > 0 ? [`${name}:`, ...steps] : steps;
  }
  const text = value.text ?? value.name ?? value.description;
  return typeof text === 'string' ? textList(text) : [];
}

function absoluteUrl(value: string, base: string | null): string | null {
  try {
    const u = base ? new URL(value, base) : new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** image: string | string[] | ImageObject | ImageObject[] → the first usable URL. */
export function parseImage(value: unknown, base: string | null): string | null {
  const list = Array.isArray(value) ? value : [value];
  for (const v of list) {
    const raw = typeof v === 'string' ? v : isRecord(v) ? (v.url ?? v.contentUrl) : null;
    if (typeof raw === 'string') {
      const url = absoluteUrl(raw.trim(), base);
      if (url) return url;
    }
  }
  return null;
}

/** A schema.org Recipe node → ImportedRecipe, or null when it has no title or no ingredients. */
export function normaliseRecipeNode(
  node: Record<string, unknown>,
  sourceUrl: string | null,
): ImportedRecipe | null {
  const title = typeof node.name === 'string' ? cleanText(node.name) : '';
  const ingredients = textList(node.recipeIngredient ?? node.ingredients);
  if (!title || ingredients.length === 0) return null;
  const prep = parseIsoDuration(node.prepTime);
  let cook = parseIsoDuration(node.cookTime);
  if (prep === null && cook === null) cook = parseIsoDuration(node.totalTime);
  return {
    title,
    servings: parseYield(node.recipeYield),
    prepMin: prep,
    cookMin: cook,
    ingredients,
    instructions: parseInstructions(node.recipeInstructions),
    imageUrl: parseImage(node.image, sourceUrl),
    sourceUrl,
    nutrition: parseNutrition(node.nutrition),
    source: 'structured',
  };
}

/** The page's structured recipe, or null when it has none. */
export function recipeFromHtml(html: string, sourceUrl: string | null): ImportedRecipe | null {
  for (const block of extractJsonLd(html)) {
    const node = findRecipeNode(block);
    if (!node) continue;
    const recipe = normaliseRecipeNode(node, sourceUrl);
    if (recipe) return recipe;
  }
  return null;
}

/** Visible page text for the AI fallback: no scripts, styles, nav or footer; capped. */
export function htmlToText(html: string, max = MAX_PAGE_TEXT): string {
  const body = html
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|br)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n');
  const text = decodeEntities(body.replace(/<[^>]*>/g, ' '))
    .split('\n')
    .map((l) => l.replace(/[ \t\f\v\r]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
  return text.length > max ? text.slice(0, max) : text;
}

/** og:image, used when the AI fallback reads a page. */
export function ogImage(html: string, base: string | null): string | null {
  const m =
    /<meta\b[^>]*property\s*=\s*["']og:image["'][^>]*content\s*=\s*["']([^"']+)["']/i.exec(html) ??
    /<meta\b[^>]*content\s*=\s*["']([^"']+)["'][^>]*property\s*=\s*["']og:image["']/i.exec(html);
  return m ? absoluteUrl(decodeEntities(m[1]), base) : null;
}
