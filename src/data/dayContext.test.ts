import type { WeekPlan } from '@/domain/training';

import {
  buildDayContext,
  recentRange,
  recentRecipeIds,
  recipeToLite,
  type DayContextProfile,
  type DayContextSource,
} from './dayContext';
import type { RecipeSummary } from './recipes';

const PROFILE: DayContextProfile = {
  sex: 'female',
  birth_year: 1994,
  height_cm: 168,
  weight_kg: 62,
  activity_level: 'moderate',
  goal: 'maintain',
  country: 'AU',
  diet_flags: [],
};

function summary(id: string, overrides: Partial<RecipeSummary> = {}): RecipeSummary {
  return {
    id,
    owner_id: 'me',
    title: id,
    servings: 2,
    prep_min: null,
    cook_min: null,
    image_url: null,
    tags: [],
    meal_types: ['dinner'],
    manual_override: false,
    nutrients: {
      kcal: 600,
      protein_g: 40,
      carbs_g: 50,
      fat_g: 20,
      fibre_g: 6,
      sugar_g: 5,
      sat_fat_g: 5,
      sodium_mg: 500,
      iron_mg: 5,
      calcium_mg: 50,
      magnesium_mg: 70,
      vitamin_c_mg: 10,
      coverage: 0.95,
      sources: ['afcd'],
    },
    ...overrides,
  };
}

const WEEK: WeekPlan = {
  weekStart: '2026-12-14',
  days: [
    {
      date: '2026-12-16',
      title: 'Upper A',
      focus: [],
      intensity: 'hard',
      phase: 'menstrual',
      exercises: [],
      tips: [],
    },
  ],
  restDays: [],
};

function source(overrides: Partial<DayContextSource> = {}): DayContextSource {
  return {
    date: '2026-12-16',
    uid: 'me',
    profile: PROFILE,
    cycleEnabled: true,
    phaseFor: () => 'menstrual',
    weekPlan: WEEK,
    recipes: [summary('beef', { tags: ['high-iron'] }), summary('partner-soup', { owner_id: 'p' })],
    recentItems: [],
    ...overrides,
  };
}

describe('buildDayContext', () => {
  it('maps profile, cycle, training, season and recipes into the engine input', () => {
    const ctx = buildDayContext(source());
    expect(ctx.input.phase).toBe('menstrual');
    expect(ctx.input.trainingIntensity).toBe('hard');
    expect(ctx.input.season).toBe('summer'); // AU in December
    expect(ctx.input.recipes.map((r) => r.id)).toEqual(['beef', 'partner-soup']);
    expect(ctx.input.recipes[1].ownerId).toBe('p');
    expect(ctx.input.targets.iron_mg).toBe(18);
    expect(ctx.estimated).toBe(false);
    expect(ctx.input.targets).not.toHaveProperty('estimated');
    // Female: 10×62 + 6.25×168 − 5×32 − 161 = 1349 × 1.55 + 200 (hard) ≈ 2290
    expect(ctx.input.targets.kcal).toBe(2290);
    expect(ctx.recipesById.get('beef')?.tags).toEqual(['high-iron']);
  });

  it('uses no phase and the 8 mg iron target when cycle tracking is off', () => {
    const ctx = buildDayContext(source({ cycleEnabled: false }));
    expect(ctx.input.phase).toBeNull();
    expect(ctx.input.targets.iron_mg).toBe(8);
    expect(ctx.week.phaseFor('2026-12-16')).toBeNull();
  });

  it("is 'none' on a rest day and estimated without body metrics", () => {
    const ctx = buildDayContext(
      source({
        date: '2026-12-17',
        profile: { ...PROFILE, sex: null, birth_year: null, height_cm: null, weight_kg: null },
      }),
    );
    expect(ctx.input.trainingIntensity).toBe('none');
    expect(ctx.estimated).toBe(true);
    expect(ctx.input.targets.kcal).toBe(2000);
  });

  it('uses the northern season for a northern country', () => {
    expect(buildDayContext(source({ profile: { ...PROFILE, country: 'GB' } })).input.season).toBe(
      'winter',
    );
  });

  it('collects recent recipes from the previous 3 days, ignoring skipped ones', () => {
    const ctx = buildDayContext(
      source({
        recentItems: [
          { date: '2026-12-15', recipeId: 'beef', status: 'eaten' },
          { date: '2026-12-13', recipeId: 'beef', status: 'planned' },
          { date: '2026-12-14', recipeId: 'soup', status: 'planned' },
          { date: '2026-12-15', recipeId: 'salad', status: 'skipped' },
          { date: '2026-12-12', recipeId: 'old', status: 'eaten' },
        ],
      }),
    );
    expect(ctx.input.recentRecipeIds).toEqual({ beef: 1, soup: 2 });
  });

  it('gives a stable seed per user and day', () => {
    expect(buildDayContext(source()).input.seed).toBe(buildDayContext(source()).input.seed);
    expect(buildDayContext(source()).input.seed).not.toBe(
      buildDayContext(source({ date: '2026-12-17' })).input.seed,
    );
  });
});

describe('helpers', () => {
  it('recipeToLite drops coverage/sources and keeps unknown kcal as null', () => {
    const lite = recipeToLite(summary('x'));
    expect(lite.perServing).not.toHaveProperty('coverage');
    expect(lite.perServing.iron_mg).toBe(5);
    expect(recipeToLite(summary('y', { nutrients: null })).perServing).toEqual({ kcal: null });
  });

  it('recentRange covers the 3 days before', () => {
    expect(recentRange('2026-12-16')).toEqual({ from: '2026-12-13', to: '2026-12-15' });
    expect(recentRecipeIds('2026-12-16', [])).toEqual({});
  });
});
