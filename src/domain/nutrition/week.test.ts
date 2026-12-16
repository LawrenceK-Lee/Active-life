import type { Phase } from '@/domain/cycle';
import type { PlanItem } from './recommend';
import { macros, recipe } from './test-helpers';
import { recommendWeek, type RecommendWeekInput } from './week';

const DINNERS = ['d-a', 'd-b', 'd-c'].map((id) => recipe(id, macros(700, 35, 80, 23), ['dinner']));

const input: RecommendWeekInput = {
  startDate: '2026-12-14',
  profile: {
    sex: 'female',
    birthYear: 1996,
    heightCm: 165,
    weightKg: 60,
    activityLevel: 'moderate',
    goal: 'maintain',
    cycleEnabled: true,
  },
  hemisphere: 'south',
  recipes: DINNERS,
  dietFlags: [],
  slots: ['dinner'],
  phaseFor: (date: string): Phase | null => (date >= '2026-12-18' ? 'luteal' : 'follicular'),
  trainingFor: (date) => (date === '2026-12-15' ? 'hard' : 'none'),
  seed: 3,
};

const dinnerId = (item: PlanItem | undefined) =>
  item && (item.kind === 'suggested' || item.kind === 'recipe') ? item.recipe.id : null;

describe('recommendWeek', () => {
  it('plans 7 consecutive dates', () => {
    const week = recommendWeek(input);
    expect(week.map((d) => d.date)).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
  });

  it('carries variety across days: no repeats within 3 days when there are enough recipes', () => {
    const ids = recommendWeek(input).map((d) => dinnerId(d.items.dinner));
    expect(ids.every((id) => id !== null)).toBe(true);
    for (let i = 2; i < ids.length; i++) expect(new Set(ids.slice(i - 2, i + 1)).size).toBe(3);
  });

  it('uses recent history from before the week', () => {
    const week = recommendWeek({ ...input, recentRecipeIds: { 'd-a': 1, 'd-b': 1 } });
    expect(dinnerId(week[0].items.dinner)).toBe('d-c');
  });

  it('uses per-day training and phase targets', () => {
    const week = recommendWeek(input);
    expect(week[0].targets.kcal).toBe(2050);
    expect(week[1].targets.kcal).toBe(2250); // hard training day
    expect(week[4].targets.kcal).toBe(2150); // luteal +100
    expect(week[0].targets.iron_mg).toBe(18);

    const off = recommendWeek({ ...input, profile: { ...input.profile, cycleEnabled: false } });
    expect(off[4].targets.kcal).toBe(2050); // no phase logic without cycle tracking
    expect(off[0].targets.iron_mg).toBe(8);
  });

  it('applies the season of each date for the hemisphere', () => {
    const warming = recipe('d-warm', macros(700, 35, 80, 23), ['dinner'], ['warming']);
    const fresh = recipe('d-fresh', macros(700, 35, 80, 23), ['dinner'], ['fresh']);
    const base = { ...input, recipes: [warming, fresh], days: 1 };
    expect(dinnerId(recommendWeek({ ...base, hemisphere: 'south' })[0].items.dinner)).toBe(
      'd-fresh',
    );
    expect(dinnerId(recommendWeek({ ...base, hemisphere: 'north' })[0].items.dinner)).toBe(
      'd-warm',
    );
  });

  it('is deterministic per seed', () => {
    expect(recommendWeek(input)).toEqual(recommendWeek(input));
    const bySeed = new Set<string>();
    for (let seed = 1; seed <= 10; seed++) {
      bySeed.add(
        recommendWeek({ ...input, seed })
          .map((d) => dinnerId(d.items.dinner))
          .join(','),
      );
    }
    expect(bySeed.size).toBeGreaterThan(1);
  });
});
