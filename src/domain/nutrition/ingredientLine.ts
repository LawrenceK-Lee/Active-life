// Free-text ingredient lines ("1 ½ cups (190 g) plain flour, sifted") → quantity, unit, name.
// Used for imported recipes. Pure: no React, no IO.
import type { Unit } from './units';

export interface ParsedIngredient {
  /** Null when the line has no amount ("salt to taste"). */
  qty: number | null;
  unit: Unit;
  /** The food, without amount or preparation notes. */
  name: string;
  /** Preparation or other notes ("sifted", "to taste"), or ''. */
  note: string;
}

const UNICODE_FRACTIONS: Record<string, number> = {
  '½': 0.5,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '¼': 0.25,
  '¾': 0.75,
  '⅕': 0.2,
  '⅖': 0.4,
  '⅗': 0.6,
  '⅘': 0.8,
  '⅙': 1 / 6,
  '⅚': 5 / 6,
  '⅛': 0.125,
  '⅜': 0.375,
  '⅝': 0.625,
  '⅞': 0.875,
};

const UNIT_WORDS: [RegExp, Unit][] = [
  [/^(?:kg|kgs|kilo|kilos|kilograms?|kilogrammes?)$/i, 'kg'],
  [/^(?:mg|milligrams?|milligrammes?)$/i, 'mg'],
  [/^(?:g|gr|grams?|grammes?)$/i, 'g'],
  [/^(?:ml|mls|millilit(?:er|re)s?|cc)$/i, 'ml'],
  [/^(?:l|lit(?:er|re)s?)$/i, 'l'],
  [/^(?:tsps?|teaspoons?|t)$/, 'tsp'],
  [/^(?:tsps?|teaspoons?)$/i, 'tsp'],
  [/^(?:tbsps?|tbs|tbl|tablespoons?|T)$/, 'tbsp'],
  [/^(?:tbsps?|tbs|tbl|tablespoons?)$/i, 'tbsp'],
  [/^(?:cups?|c)$/i, 'cup'],
  [/^(?:oz|ounces?)$/i, 'oz'],
  [/^(?:lbs?|pounds?)$/i, 'lb'],
  [/^(?:servings?|portions?)$/i, 'serving'],
];

/** Count words: the amount is a number of items, the word itself stays out of the name. */
const COUNT_WORDS =
  /^(?:pieces?|pcs?|whole|cloves?|slices?|cans?|tins?|jars?|packets?|packs?|sticks?|stalks?|sprigs?|bunch(?:es)?|heads?|fillets?|breasts?|thighs?|eggs?|handfuls?|pinch(?:es)?|dash(?:es)?|large|medium|small)$/i;

const PREP_WORDS =
  /\b(?:finely|roughly|coarsely|thinly|freshly|lightly|chopped|diced|minced|sliced|grated|shredded|crushed|peeled|halved|quartered|cubed|melted|softened|beaten|sifted|drained|rinsed|trimmed|toasted|divided|optional|packed|heaped|level|room temperature|at room temperature|to taste|for serving|for garnish|plus more|or more)\b/gi;

function parseNumber(token: string): number | null {
  const t = token.trim();
  if (t in UNICODE_FRACTIONS) return UNICODE_FRACTIONS[t];
  // "1½"
  const mixedUnicode = /^(\d+)([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])$/.exec(t);
  if (mixedUnicode) return Number(mixedUnicode[1]) + UNICODE_FRACTIONS[mixedUnicode[2]];
  const frac = /^(\d+)\/(\d+)$/.exec(t);
  if (frac) return Number(frac[2]) > 0 ? Number(frac[1]) / Number(frac[2]) : null;
  if (/^\d+(?:[.,]\d+)?$/.test(t)) return Number(t.replace(',', '.'));
  return null;
}

/** Leading amount: "1 1/2", "1½", "½", "2-3" (midpoint), "2 to 3", "1.5". */
function takeAmount(s: string): { qty: number | null; rest: string } {
  const NUM = String.raw`\d+[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]|\d+\/\d+|\d+(?:[.,]\d+)?|[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]`;
  const one = String.raw`(?:${NUM})(?:\s+(?:\d+\/\d+|[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]))?`;
  const re = new RegExp(String.raw`^\s*(${one})(?:\s*(?:-|–|to)\s*(${one}))?\s*`, 'i');
  const m = re.exec(s);
  if (!m) return { qty: null, rest: s.trim() };
  const value = (part: string): number | null => {
    const pieces = part.trim().split(/\s+/);
    let total = 0;
    for (const p of pieces) {
      const n = parseNumber(p);
      if (n === null) return null;
      total += n;
    }
    return total;
  };
  const lo = value(m[1]);
  const hi = m[2] ? value(m[2]) : null;
  const qty = lo === null ? null : hi === null ? lo : (lo + hi) / 2;
  return { qty: qty === null ? null : Math.round(qty * 1000) / 1000, rest: s.slice(m[0].length) };
}

function unitFor(word: string): Unit | null {
  const w = word.replace(/\.$/, '');
  for (const [re, unit] of UNIT_WORDS) if (re.test(w)) return unit;
  return null;
}

function tidy(s: string): string {
  return s
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:-]+|[\s,;:-]+$/g, '')
    .replace(/^of\s+/i, '')
    .trim();
}

/**
 * Splits one ingredient line. A metric weight in brackets ("1 cup (190 g) flour") wins over a
 * cup measure, because grams convert exactly. Lines without an amount keep the whole text as name.
 */
export function parseIngredientLine(line: string): ParsedIngredient {
  let s = line
    .replace(/\u00a0/g, ' ')
    .replace(/^[\s•*·-]+/, '')
    .replace(/(\d)([a-zA-Z])/g, '$1 $2')
    .trim();

  // Bracketed metric weight, e.g. "(190 g)" or "(about 190g)".
  let bracketGrams: number | null = null;
  s = s.replace(
    /\((?:about|approx\.?|~)?\s*(\d+(?:[.,]\d+)?)\s*(g|grams?|ml)\)/i,
    (_m, n: string) => {
      bracketGrams = Number(n.replace(',', '.'));
      return ' ';
    },
  );

  // Other brackets ("(14 oz)", "(optional)") become notes before the amount is read.
  const brackets: string[] = [];
  s = s.replace(/\(([^)]*)\)/g, (_m, inner: string) => {
    brackets.push(inner);
    return ' ';
  });

  const { qty, rest } = takeAmount(s);
  let unit: Unit = 'g';
  let body = rest;
  if (qty !== null) {
    const firstWord = /^([A-Za-z]+\.?)\s*/.exec(body);
    const asUnit = firstWord ? unitFor(firstWord[1]) : null;
    if (firstWord && asUnit) {
      unit = asUnit;
      body = body.slice(firstWord[0].length);
    } else if (firstWord && COUNT_WORDS.test(firstWord[1].replace(/\.$/, ''))) {
      unit = 'piece';
      // "2 eggs" keeps "eggs" as the food; "2 cloves garlic" drops "cloves".
      const after = body.slice(firstWord[0].length).replace(/^of\s+/i, '');
      if (after.trim() !== '' && !/^[,(]/.test(after.trim())) body = after;
    } else {
      unit = 'piece';
    }
  }

  // Notes: after the first comma, anything in brackets, and preparation words.
  let note = '';
  const comma = body.indexOf(',');
  if (comma >= 0) {
    note = body.slice(comma + 1);
    body = body.slice(0, comma);
  }
  const prep: string[] = [];
  body = body.replace(PREP_WORDS, (w) => {
    prep.push(w.toLowerCase());
    return ' ';
  });
  const name = tidy(body) || tidy(line);
  note = tidy([...prep, ...brackets, note].map(tidy).filter(Boolean).join(', '));

  if (bracketGrams !== null && qty !== null && unit !== 'g' && unit !== 'kg') {
    return { qty: bracketGrams, unit: 'g', name, note };
  }
  return { qty, unit, name, note };
}

/** A food-database search query for an ingredient name: no size or quality words, max 6 words. */
export function ingredientSearchQuery(name: string): string {
  return name
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(
      /\b(?:fresh|large|medium|small|extra|virgin|organic|good quality|store-bought|homemade)\b/gi,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 6)
    .join(' ');
}
