// Fixtures for the nutrition engine tests.
import type { RecipeLite, RecommendInput, Slot } from './recommend';
import type { MacroSet } from './targets';
import type { Nutrients } from './types';

export const DAY_TARGETS: MacroSet = {
  kcal: 2000,
  protein_g: 100,
  carbs_g: 225,
  fat_g: 67,
  fibre_g: 25,
  iron_mg: 18,
};

export function recipe(
  id: string,
  perServing: Partial<Nutrients> & { kcal: number | null },
  mealTypes: Slot[] = [],
  tags: string[] = [],
): RecipeLite {
  return { id, ownerId: 'u1', title: id, mealTypes, tags, perServing };
}

/** Macros as {kcal, protein, carbs, fat}. */
export function macros(
  kcal: number | null,
  protein_g: number,
  carbs_g: number,
  fat_g: number,
  extra: Partial<Nutrients> = {},
): Partial<Nutrients> & { kcal: number | null } {
  return { kcal, protein_g, carbs_g, fat_g, ...extra };
}

/** A day whose slot targets each have a recipe that fits exactly. */
export const BREAKFAST = recipe('b-oats', macros(500, 25, 56.25, 16.75), ['breakfast']);
export const LUNCH = recipe('l-bowl', macros(600, 30, 67.5, 20.1), ['lunch']);
export const SNACK = recipe('s-yoghurt', macros(200, 10, 22.5, 6.7), ['snack']);
export const DINNER = recipe('d-pasta', macros(700, 35, 78.75, 23.45, { iron_mg: 1 }), ['dinner']);
/** Slightly worse macro fit than DINNER but iron-rich. */
export const DINNER_IRON = recipe('d-beef-stew', macros(720, 38, 75, 25, { iron_mg: 5 }), [
  'dinner',
]);

export function baseInput(overrides: Partial<RecommendInput> = {}): RecommendInput {
  return {
    date: '2026-12-16',
    targets: DAY_TARGETS,
    recipes: [BREAKFAST, LUNCH, SNACK, DINNER, DINNER_IRON],
    dietFlags: [],
    phase: null,
    season: 'summer',
    trainingIntensity: 'none',
    recentRecipeIds: {},
    locked: {},
    seed: 42,
    ...overrides,
  };
}
