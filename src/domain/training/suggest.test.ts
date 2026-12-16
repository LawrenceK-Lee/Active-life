import { generateWeek } from './split';
import { alternativesFor, suggestForDate } from './suggest';

describe('suggestForDate', () => {
  const plan = generateWeek({
    weekStart: '2026-12-14',
    daysPerWeek: 3,
    level: 'intermediate',
    equipment: 'full_gym',
    goal: 'maintain',
    phaseFor: null,
    seed: 7,
  });

  it('returns the planned day', () => {
    expect(suggestForDate(plan, '2026-12-16')).toBe(plan.days[1]);
    expect(suggestForDate(plan, '2026-12-16')?.title).toBe('Full body B');
  });

  it('returns null on rest days and outside the week', () => {
    expect(suggestForDate(plan, '2026-12-15')).toBeNull();
    expect(suggestForDate(plan, '2026-12-21')).toBeNull();
  });
});

describe('alternativesFor', () => {
  it('lists the same pattern in catalog order', () => {
    expect(alternativesFor('barbell_squat', 'full_gym', 'intermediate')).toEqual([
      'leg_press',
      'goblet_squat',
      'dumbbell_squat',
      'bodyweight_squat',
      'squats_-_with_bands',
    ]);
  });

  it('only offers what the equipment covers', () => {
    expect(alternativesFor('barbell_squat', 'bodyweight', 'intermediate')).toEqual([
      'bodyweight_squat',
      'squats_-_with_bands',
    ]);
    expect(alternativesFor('dumbbell_bench_press', 'dumbbells', 'beginner')).toEqual([
      'incline_dumbbell_press',
      'pushups',
      'incline_push-up',
    ]);
  });

  it('drops harder lifts for beginners', () => {
    expect(alternativesFor('trap_bar_deadlift', 'full_gym', 'beginner')).toEqual([
      'pull_through',
      'stiff-legged_dumbbell_deadlift',
      'band_good_morning',
    ]);
    expect(alternativesFor('trap_bar_deadlift', 'full_gym', 'intermediate')).toEqual([
      'romanian_deadlift',
      'barbell_deadlift',
      'pull_through',
      'stiff-legged_dumbbell_deadlift',
      'one-arm_kettlebell_swings',
      'band_good_morning',
    ]);
  });

  it('skips lifts flagged hard for novices unless nothing else fits', () => {
    expect(alternativesFor('wide-grip_lat_pulldown', 'full_gym', 'beginner')).toEqual([
      'close-grip_front_lat_pulldown',
    ]);
    expect(alternativesFor('wide-grip_lat_pulldown', 'full_gym', 'intermediate')).toEqual([
      'close-grip_front_lat_pulldown',
      'pullups',
      'chin-up',
    ]);
    expect(alternativesFor('pullups', 'bodyweight', 'beginner')).toEqual(['chin-up']);
    expect(alternativesFor('triceps_pushdown', 'bodyweight', 'beginner')).toEqual([
      'band_skull_crusher',
    ]);
  });

  it('honours exclude and unknown slugs', () => {
    expect(
      alternativesFor('barbell_squat', 'full_gym', 'beginner', ['leg_press', 'goblet_squat']),
    ).toEqual(['dumbbell_squat', 'bodyweight_squat', 'squats_-_with_bands']);
    expect(alternativesFor('not_a_slug', 'full_gym', 'intermediate')).toEqual([]);
    expect(alternativesFor('dumbbell_bicep_curl', 'bodyweight', 'intermediate')).toEqual([]);
  });
});
