import { muscleLoad, toBodyHighlighter } from './load';
import type { ExerciseLite } from './types';

function ex(primaryMuscles: string[], secondaryMuscles: string[] = []): ExerciseLite {
  return {
    slug: 'x',
    name: 'X',
    primaryMuscles,
    secondaryMuscles,
    equipment: null,
    level: 'beginner',
    category: 'strength',
  };
}

describe('muscleLoad', () => {
  it('returns {} for no input or nothing loaded', () => {
    expect(muscleLoad([])).toEqual({});
    expect(muscleLoad([{ exercise: ex(['chest']), sets: 0 }])).toEqual({});
    expect(muscleLoad([{ exercise: ex(['wings']), sets: 3 }])).toEqual({});
  });

  it('weights primary 1.0 and secondary 0.5, normalised to max 1', () => {
    const load = muscleLoad([
      { exercise: ex(['chest'], ['shoulders', 'triceps']), sets: 4 }, // chest 4, sh 2, tri 2
      { exercise: ex(['triceps']), sets: 2 }, // tri +2 → 4
    ]);
    expect(load).toEqual({ chest: 1, triceps: 1, shoulders: 0.5 });
  });

  it('sums across exercises', () => {
    const load = muscleLoad([
      { exercise: ex(['quadriceps'], ['glutes']), sets: 3 }, // q 3, g 1.5
      { exercise: ex(['glutes'], ['hamstrings']), sets: 3 }, // g +3 = 4.5, h 1.5
    ]);
    expect(load.glutes).toBe(1);
    expect(load.quadriceps).toBeCloseTo(3 / 4.5);
    expect(load.hamstrings).toBeCloseTo(1.5 / 4.5);
    expect(Math.max(...Object.values(load))).toBe(1);
  });

  it('ignores unknown muscles and counts a muscle once per exercise, as primary', () => {
    const load = muscleLoad([
      { exercise: ex(['quadriceps', 'wings'], ['quadriceps', 'calves', 'tail']), sets: 2 },
    ]);
    expect(load).toEqual({ quadriceps: 1, calves: 0.5 });
  });
});

describe('toBodyHighlighter', () => {
  it('maps thresholds >0, ≥0.34, ≥0.67 and omits zero', () => {
    expect(
      toBodyHighlighter({
        chest: 1,
        triceps: 0.67,
        biceps: 0.66,
        calves: 0.34,
        neck: 0.33,
        forearms: 0.01,
        traps: 0,
      }),
    ).toEqual([
      { slug: 'biceps', intensity: 2 },
      { slug: 'calves', intensity: 2 },
      { slug: 'chest', intensity: 3 },
      { slug: 'forearm', intensity: 1 },
      { slug: 'neck', intensity: 1 },
      { slug: 'triceps', intensity: 3 },
    ]);
  });

  it('takes the max when several muscles share a region, sorted by slug', () => {
    // lats and middle back both map to upper-back; abdominals maps to abs and obliques.
    expect(toBodyHighlighter({ lats: 0.2, 'middle back': 0.9, abdominals: 0.5 })).toEqual([
      { slug: 'abs', intensity: 2 },
      { slug: 'obliques', intensity: 2 },
      { slug: 'upper-back', intensity: 3 },
    ]);
    expect(toBodyHighlighter({ glutes: 0.1, abductors: 0.4 })).toEqual([
      { slug: 'gluteal', intensity: 2 },
    ]);
  });

  it('returns [] for an empty load', () => {
    expect(toBodyHighlighter({})).toEqual([]);
  });

  it('chains with muscleLoad', () => {
    const load = muscleLoad([{ exercise: ex(['chest'], ['shoulders', 'triceps']), sets: 3 }]);
    expect(toBodyHighlighter(load)).toEqual([
      { slug: 'chest', intensity: 3 },
      { slug: 'deltoids', intensity: 2 },
      { slug: 'triceps', intensity: 2 },
    ]);
  });
});
