import { catalogEntry } from './catalog';
import { loadAllSeeds } from './test-helpers';
import { WARMUP_MOVES, buildWarmup, warmupFocus, type WarmupExercise } from './warmup';

const seed = loadAllSeeds();

function ex(slug: string): WarmupExercise {
  const entry = catalogEntry(slug);
  if (entry) return { primaryMuscles: [...entry.primaryMuscles], category: entry.category };
  const row = seed.get(slug);
  if (!row) throw new Error(`unknown ${slug}`);
  return { primaryMuscles: row.primary, category: row.category };
}

const LOWER = ['barbell_squat', 'romanian_deadlift', 'dumbbell_lunges', 'standing_calf_raises'].map(
  ex,
);
const UPPER = [
  'barbell_bench_press_-_medium_grip',
  'bent_over_barbell_row',
  'side_lateral_raise',
  'triceps_pushdown',
].map(ex);
const FULL = ['goblet_squat', 'dumbbell_bench_press', 'one-arm_dumbbell_row', 'plank'].map(ex);
const PILATES = ['pilates_hundred', 'pilates_roll_up', 'pilates_swan', 'pilates_clamshell'].map(ex);

const total = (moves: { seconds: number }[]) => moves.reduce((n, m) => n + m.seconds, 0);

describe('warmupFocus', () => {
  it('reads the workout', () => {
    expect(warmupFocus(LOWER)).toBe('lower');
    expect(warmupFocus(UPPER)).toBe('upper');
    expect(warmupFocus(FULL)).toBe('full');
    expect(warmupFocus(PILATES)).toBe('pilates');
    expect(warmupFocus([])).toBe('full');
    expect(warmupFocus([ex('crunches'), ex('plank')])).toBe('full');
  });
});

describe('buildWarmup', () => {
  it('uses only seeded moves with their seeded names', () => {
    for (const [slug, name] of Object.entries(WARMUP_MOVES)) {
      expect([slug, seed.get(slug)?.name]).toEqual([slug, name]);
    }
  });

  it.each([
    ['lower', LOWER],
    ['upper', UPPER],
    ['full', FULL],
    ['pilates', PILATES],
  ] as const)('%s: cardio first, 30–45 s moves, about 6 minutes, no duplicates', (_name, list) => {
    const moves = buildWarmup(list, { equipment: 'full_gym' });
    const kinds = moves.map((m) => m.kind);
    expect(kinds.indexOf('mobility')).toBeGreaterThan(0);
    expect(kinds.lastIndexOf('cardio')).toBeLessThan(kinds.indexOf('mobility'));
    const cardio = total(moves.filter((m) => m.kind === 'cardio'));
    expect(cardio).toBeGreaterThanOrEqual(60);
    expect(cardio).toBeLessThanOrEqual(120);
    for (const m of moves) {
      expect(m.seconds).toBeGreaterThanOrEqual(30);
      expect(m.seconds).toBeLessThanOrEqual(45);
    }
    expect(new Set(moves.map((m) => m.slug)).size).toBe(moves.length);
    expect(Math.abs(total(moves) - 360)).toBeLessThanOrEqual(30);
    // Deterministic.
    expect(buildWarmup(list, { equipment: 'full_gym' })).toEqual(moves);
  });

  it('lower days loosen the hips and legs', () => {
    const slugs = buildWarmup(LOWER, { equipment: 'full_gym' }).map((m) => m.slug);
    expect(slugs).toEqual(
      expect.arrayContaining([
        'leg_swings_front_back',
        'standing_hip_circles',
        'bodyweight_squat',
        'butt_lift_bridge',
      ]),
    );
    expect(slugs).not.toContain('arm_circles');
  });

  it('upper days open the shoulders, with bands only when available', () => {
    const gym = buildWarmup(UPPER, { equipment: 'dumbbells' }).map((m) => m.slug);
    expect(gym).toEqual(
      expect.arrayContaining(['arm_circles', 'band_pull_apart', 'cat_stretch', 'inchworm']),
    );
    expect(gym).not.toContain('wall_slides');
    const home = buildWarmup(UPPER, { equipment: 'bodyweight' }).map((m) => m.slug);
    expect(home).toContain('wall_slides');
    expect(home).not.toContain('band_pull_apart');
  });

  it('full-body days use the whole-body moves', () => {
    const slugs = buildWarmup(FULL, { equipment: 'full_gym' }).map((m) => m.slug);
    expect(slugs).toEqual(
      expect.arrayContaining(['worlds_greatest_stretch', 'inchworm', 'cat_stretch', 'dead_bug']),
    );
  });

  it('Pilates is low impact: no jumping', () => {
    const moves = buildWarmup(PILATES, { equipment: 'bodyweight', level: 'advanced' });
    expect(moves[0].slug).toBe('marching_in_place');
    const slugs = moves.map((m) => m.slug);
    expect(slugs).not.toContain('jumping_jacks');
    expect(slugs).not.toContain('high_knees');
    expect(slugs).toEqual(expect.arrayContaining(['cat_stretch', 'dead_bug']));
  });

  it('bodyweight-only users never get equipment moves', () => {
    for (const list of [LOWER, UPPER, FULL, PILATES]) {
      const moves = buildWarmup(list, { equipment: 'bodyweight' });
      for (const m of moves) expect(seed.get(m.slug)?.equipment).toBe('body only');
    }
  });

  it('scales cardio and intensity with the level', () => {
    const beginner = buildWarmup(FULL, { equipment: 'full_gym', level: 'beginner' });
    expect(beginner.filter((m) => m.kind === 'cardio').map((m) => m.slug)).toEqual([
      'marching_in_place',
      'jumping_jacks',
    ]);
    const intermediate = buildWarmup(FULL, { equipment: 'full_gym', level: 'intermediate' });
    expect(intermediate.filter((m) => m.kind === 'cardio').map((m) => m.slug)).toEqual([
      'jumping_jacks',
      'high_knees',
    ]);
    const gentle = buildWarmup(FULL, {
      equipment: 'full_gym',
      level: 'intermediate',
      lowImpact: true,
    });
    expect(gentle.map((m) => m.slug)).not.toContain('high_knees');
  });

  it('clamps the length to 5–8 minutes', () => {
    expect(total(buildWarmup(FULL, { equipment: 'full_gym', minutes: 2 }))).toBeLessThanOrEqual(
      330,
    );
    expect(total(buildWarmup(FULL, { equipment: 'full_gym', minutes: 5 }))).toBeGreaterThanOrEqual(
      270,
    );
    const long = buildWarmup(FULL, { equipment: 'full_gym', minutes: 20 });
    expect(total(long)).toBeGreaterThanOrEqual(450);
    expect(total(long)).toBeLessThanOrEqual(510);
  });
});
