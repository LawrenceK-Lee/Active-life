// Diet-flag filtering of recipes by their tags (see docs/SPEC.md §5 profiles.diet_flags).

export type DietFlag =
  'vegetarian' | 'vegan' | 'pescatarian' | 'gluten_free' | 'dairy_free' | 'nut_free' | 'halal';

/** For each flag, a recipe must carry at least one of these tags (compared case-insensitively). */
export const DIET_FLAG_TAGS: Record<DietFlag, readonly string[]> = {
  vegan: ['vegan'],
  vegetarian: ['vegetarian', 'vegan'],
  pescatarian: ['pescatarian', 'vegetarian', 'vegan'],
  gluten_free: ['gluten-free'],
  dairy_free: ['dairy-free'],
  nut_free: ['nut-free'],
  halal: ['halal'],
};

function isDietFlag(flag: string): flag is DietFlag {
  return Object.prototype.hasOwnProperty.call(DIET_FLAG_TAGS, flag);
}

/**
 * True when the recipe's tags satisfy every diet flag. Flags the engine does not know
 * (profiles.diet_flags is open-ended) are ignored rather than excluding everything.
 */
export function recipeFitsDiet(
  recipeTags: readonly string[],
  dietFlags: readonly string[],
): boolean {
  const tags = new Set(recipeTags.map((t) => t.trim().toLowerCase()));
  return dietFlags.every((flag) => {
    const key = flag.trim().toLowerCase();
    if (!isDietFlag(key)) return true;
    return DIET_FLAG_TAGS[key].some((t) => tags.has(t));
  });
}

export type DietStyle = 'vegan' | 'vegetarian' | 'pescatarian' | 'omnivore';

/** The strictest eating style among the flags (used for protein-source hints). */
export function dietStyle(dietFlags: readonly string[]): DietStyle {
  const flags = new Set(dietFlags.map((f) => f.trim().toLowerCase()));
  if (flags.has('vegan')) return 'vegan';
  if (flags.has('vegetarian')) return 'vegetarian';
  if (flags.has('pescatarian')) return 'pescatarian';
  return 'omnivore';
}
