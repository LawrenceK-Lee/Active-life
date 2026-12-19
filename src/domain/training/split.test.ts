import type { Phase } from '@/domain/cycle';
import { diffDays } from '@/domain/dates';

import {
  CORE_CATALOG,
  catalogEntry,
  filterForLevel,
  tierAvailable,
  tierDistance,
  type CatalogEntry,
} from './catalog';
import {
  PHASE_TIPS,
  applyPhase,
  dropsHighImpact,
  formatReps,
  generateWeek,
  isCompoundEntry,
  phaseIntensity,
  trainingOffsets,
} from './split';
import type {
  Goal,
  GenerateWeekInput,
  TrainingLevel,
  PlannedDay,
  PlannedExercise,
  WeekPlan,
} from './types';

const MONDAY = '2026-12-14';

function input(overrides: Partial<GenerateWeekInput> = {}): GenerateWeekInput {
  return {
    weekStart: MONDAY,
    daysPerWeek: 3,
    level: 'intermediate',
    equipment: 'full_gym',
    goal: 'maintain',
    phaseFor: null,
    seed: 1,
    ...overrides,
  };
}

function entry(slug: string): CatalogEntry {
  const found = catalogEntry(slug);
  if (!found) throw new Error(`not in catalog: ${slug}`);
  return found;
}

function weekSlugs(plan: WeekPlan): string[] {
  return plan.days.flatMap((d) => [
    ...d.exercises.map((e) => e.slug),
    ...(d.finisher?.slug ? [d.finisher.slug] : []),
  ]);
}

const isCompound = (e: PlannedExercise) => isCompoundEntry(entry(e.slug));
const isTimed = (e: PlannedExercise) => e.reps.endsWith(' s');
/** Sets without phase adjustment, restating the goal/level rules. */
function normalSets(slug: string, level: TrainingLevel, goal: Goal): number {
  const e = entry(slug);
  const accessory = goal === 'lose' && level === 'beginner' ? 2 : 3;
  if (e.pattern === 'mobility') return 2;
  if (isCompoundEntry(e)) return goal === 'lose' || level === 'beginner' ? 3 : 4;
  return accessory;
}
const SEEDS = Array.from({ length: 25 }, (_, i) => i + 1);
const always = (phase: Phase) => () => phase;

describe('generateWeek: splits', () => {
  const cases: [number, number[], string[]][] = [
    [0, [], []],
    [1, [0], ['Full body']],
    [2, [0, 3], ['Full body A', 'Full body B']],
    [3, [0, 2, 4], ['Full body A', 'Full body B', 'Full body C']],
    [4, [0, 1, 3, 4], ['Upper A', 'Lower A', 'Upper B', 'Lower B']],
    [5, [0, 1, 2, 4, 5], ['Upper', 'Lower', 'Push', 'Pull', 'Legs']],
    [6, [0, 1, 2, 3, 4, 5], ['Push A', 'Pull A', 'Legs A', 'Push B', 'Pull B', 'Legs B']],
    [
      7,
      [0, 1, 2, 3, 4, 5, 6],
      ['Push A', 'Pull A', 'Legs A', 'Push B', 'Pull B', 'Legs B', 'Mobility & recovery'],
    ],
  ];

  it.each(cases)('%i days/week: weekdays and titles', (daysPerWeek, offsets, titles) => {
    const plan = generateWeek(input({ daysPerWeek }));
    expect(plan.weekStart).toBe(MONDAY);
    expect(plan.days).toHaveLength(daysPerWeek);
    expect(plan.days.map((d) => diffDays(d.date, MONDAY))).toEqual(offsets);
    expect(plan.days.map((d) => d.title)).toEqual(titles);
    expect(plan.restDays.map((d) => diffDays(d, MONDAY))).toEqual(
      [0, 1, 2, 3, 4, 5, 6].filter((o) => !offsets.includes(o)),
    );
  });

  it('gives full_gym days 5–7 exercises and beginners fewer', () => {
    for (let n = 1; n <= 6; n++) {
      for (const day of generateWeek(input({ daysPerWeek: n })).days) {
        expect(day.exercises.length).toBeGreaterThanOrEqual(5);
        expect(day.exercises.length).toBeLessThanOrEqual(7);
      }
      for (const day of generateWeek(input({ daysPerWeek: n, level: 'beginner' })).days) {
        expect(day.exercises.length).toBeLessThanOrEqual(5);
      }
    }
  });

  it('fills slots with the right patterns', () => {
    const plan = generateWeek(input({ daysPerWeek: 7 }));
    const patterns = (d: PlannedDay) => d.exercises.map((e) => entry(e.slug).pattern);
    expect(patterns(plan.days[0])).toEqual([
      'horizontal_push',
      'vertical_push',
      'horizontal_push',
      'lateral_delts',
      'chest_fly',
      'triceps',
    ]);
    expect(patterns(plan.days[2])).toEqual([
      'squat',
      'hinge',
      'lunge',
      'glutes',
      'calves',
      'core_stability',
    ]);
    expect(patterns(plan.days[6]).filter((p) => p === 'mobility')).toHaveLength(5);
    expect(plan.days[6].intensity).toBe('light');
  });

  it('crosses month and year boundaries', () => {
    const nov = generateWeek(input({ weekStart: '2026-11-30', daysPerWeek: 7 }));
    expect(nov.days.map((d) => d.date)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
    const nye = generateWeek(input({ weekStart: '2026-12-28', daysPerWeek: 5 }));
    expect(nye.days.map((d) => d.date)).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(nye.restDays).toEqual(['2026-12-31', '2027-01-03']);
  });

  it('rejects a non-Monday week start or a bad day count', () => {
    expect(() => generateWeek(input({ weekStart: '2026-12-15' }))).toThrow(RangeError);
    expect(() => generateWeek(input({ weekStart: '2026-02-30' }))).toThrow(RangeError);
    expect(() => generateWeek(input({ daysPerWeek: 8 }))).toThrow(RangeError);
    expect(() => generateWeek(input({ daysPerWeek: -1 }))).toThrow(RangeError);
    expect(() => generateWeek(input({ daysPerWeek: 2.5 }))).toThrow(RangeError);
  });
});

describe('generateWeek: exercise selection', () => {
  it('uses only body-only or band exercises for bodyweight', () => {
    for (const seed of SEEDS) {
      for (const goal of ['lose', 'gain'] as const) {
        const plan = generateWeek(input({ daysPerWeek: 7, equipment: 'bodyweight', goal, seed }));
        for (const slug of weekSlugs(plan)) {
          expect(['body only', 'bands']).toContain(entry(slug).equipment);
        }
      }
    }
  });

  it('keeps dumbbell users off barbells, cables and machines', () => {
    for (const seed of SEEDS) {
      const plan = generateWeek(
        input({ daysPerWeek: 6, equipment: 'dumbbells', goal: 'lose', seed }),
      );
      for (const slug of weekSlugs(plan)) expect(entry(slug).tier).not.toBe('full_gym');
      expect(weekSlugs(plan).some((s) => entry(s).tier === 'dumbbells')).toBe(true);
    }
  });

  it('gives beginners only beginner exercises when one exists', () => {
    for (const seed of SEEDS) {
      for (const equipment of ['full_gym', 'dumbbells', 'bodyweight'] as const) {
        const plan = generateWeek(
          input({ daysPerWeek: 7, level: 'beginner', equipment, goal: 'lose', seed }),
        );
        for (const slug of weekSlugs(plan))
          expect([slug, entry(slug).level]).toEqual([slug, 'beginner']);
      }
    }
  });

  it('lets intermediates get intermediate lifts', () => {
    const levels = SEEDS.flatMap((seed) =>
      weekSlugs(generateWeek(input({ daysPerWeek: 6, seed }))).map((s) => entry(s).level),
    );
    expect(levels).toContain('intermediate');
  });

  it('is deterministic per seed and varies across seeds', () => {
    const a = generateWeek(input({ daysPerWeek: 4, seed: 42 }));
    const b = generateWeek(input({ daysPerWeek: 4, seed: 42 }));
    expect(b).toEqual(a);
    const distinct = new Set(
      SEEDS.map((seed) => JSON.stringify(generateWeek(input({ daysPerWeek: 4, seed })))),
    );
    expect(distinct.size).toBeGreaterThan(5);
  });

  it('never repeats a slug in a full_gym intermediate week', () => {
    for (const seed of SEEDS) {
      for (let n = 1; n <= 7; n++) {
        // (With `lose`, 6–7 conditioning finishers outnumber the 5 conditioning options.)
        for (const goal of ['maintain', 'gain'] as const) {
          const slugs = weekSlugs(generateWeek(input({ daysPerWeek: n, goal, seed })));
          expect(new Set(slugs).size).toBe(slugs.length);
        }
      }
    }
  });

  it('only repeats a slug once every alternative for its pattern is used', () => {
    for (const seed of SEEDS) {
      for (const equipment of ['full_gym', 'dumbbells', 'bodyweight'] as const) {
        for (const level of ['beginner', 'intermediate'] as const) {
          const plan = generateWeek(
            input({ daysPerWeek: 7, equipment, level, goal: 'lose', seed }),
          );
          const slugs = weekSlugs(plan);
          const used = new Set(slugs);
          for (const slug of used) {
            if (slugs.indexOf(slug) === slugs.lastIndexOf(slug)) continue;
            const options = CORE_CATALOG[entry(slug).pattern].filter((e) =>
              tierAvailable(e.tier, equipment),
            );
            for (const option of filterForLevel(options, level)) {
              expect([slug, option.slug, used.has(option.slug)]).toEqual([slug, option.slug, true]);
            }
          }
          for (const day of plan.days) {
            const daySlugs = day.exercises.map((e) => e.slug);
            expect(new Set(daySlugs).size).toBe(daySlugs.length);
          }
        }
      }
    }
  });

  it('uses different squat variants on Full body A and C', () => {
    for (const seed of SEEDS) {
      const plan = generateWeek(input({ daysPerWeek: 3, seed }));
      const squats = plan.days.flatMap((d) =>
        d.exercises.filter((e) => entry(e.slug).pattern === 'squat').map((e) => e.slug),
      );
      expect(squats).toHaveLength(2);
      expect(squats[0]).not.toBe(squats[1]);
    }
  });

  it('programs band variants of compound patterns as accessories', () => {
    expect(isCompoundEntry(entry('barbell_squat'))).toBe(true);
    expect(isCompoundEntry(entry('pushups'))).toBe(true);
    expect(isCompoundEntry(entry('squats_-_with_bands'))).toBe(false);
    expect(isCompoundEntry(entry('side_lateral_raise'))).toBe(false);
    const plan = generateWeek(input({ daysPerWeek: 4, equipment: 'bodyweight', goal: 'gain' }));
    const bands = plan.days
      .flatMap((d) => d.exercises)
      .filter((e) => entry(e.slug).equipment === 'bands');
    expect(bands.length).toBeGreaterThan(0);
    for (const e of bands) expect(e.reps).toBe('10–15');
  });

  it("prefers the user's own tier, then the next tier down, before bands or bodyweight", () => {
    const exempt = new Set(['core_flexion', 'core_stability', 'mobility', 'conditioning']);
    for (const seed of SEEDS) {
      for (const [equipment, daysPerWeek] of [
        ['full_gym', 4],
        ['full_gym', 6],
        ['dumbbells', 4],
        ['dumbbells', 6],
      ] as const) {
        for (const level of ['beginner', 'intermediate'] as const) {
          const plan = generateWeek(input({ daysPerWeek, equipment, level, seed }));
          const used = new Set(weekSlugs(plan));
          for (const slug of used) {
            const picked = entry(slug);
            if (exempt.has(picked.pattern)) continue;
            // Every closer-tier option for the pattern must already be in the week.
            const options = filterForLevel(
              CORE_CATALOG[picked.pattern].filter((e) => tierAvailable(e.tier, equipment)),
              level,
            );
            const closer = options.filter(
              (e) => tierDistance(e.tier, equipment) < tierDistance(picked.tier, equipment),
            );
            for (const option of closer) {
              expect([slug, option.slug, used.has(option.slug)]).toEqual([slug, option.slug, true]);
            }
          }
        }
      }
    }
  });

  it('keeps band and body-only lifts out of a full_gym 4-day week when a gym option fits', () => {
    for (const seed of SEEDS) {
      for (const level of ['beginner', 'intermediate'] as const) {
        const plan = generateWeek(input({ daysPerWeek: 4, level, seed }));
        for (const e of plan.days.flatMap((d) => d.exercises)) {
          const { pattern, tier } = entry(e.slug);
          const gymOptions = filterForLevel(CORE_CATALOG[pattern], level).filter(
            (o) => o.tier !== 'bodyweight',
          );
          if (pattern.startsWith('core_') || gymOptions.length === 0) continue;
          expect([e.slug, tier]).not.toEqual([e.slug, 'bodyweight']);
        }
      }
    }
    // Beginners have no beginner-level gym glute lift, so a bridge is expected there.
    const beginner = generateWeek(input({ daysPerWeek: 4, level: 'beginner' }));
    const glutes = weekSlugs(beginner).filter((s) => entry(s).pattern === 'glutes');
    for (const slug of glutes) expect(entry(slug).tier).toBe('bodyweight');
  });

  it('starts every pattern in a full_gym week with a full_gym lift when one fits', () => {
    for (const seed of SEEDS) {
      const plan = generateWeek(input({ daysPerWeek: 6, level: 'intermediate', seed }));
      const firstByPattern = new Map<string, CatalogEntry>();
      for (const slug of weekSlugs(plan)) {
        const picked = entry(slug);
        if (!firstByPattern.has(picked.pattern)) firstByPattern.set(picked.pattern, picked);
      }
      for (const [pattern, picked] of firstByPattern) {
        if (CORE_CATALOG[pattern as CatalogEntry['pattern']].some((e) => e.tier === 'full_gym')) {
          expect([pattern, picked.tier]).toEqual([pattern, 'full_gym']);
        }
      }
    }
  });

  it('gives full_gym beginners lat pulldowns, not pull-ups, chin-ups, dips or trap-bar pulls', () => {
    for (const seed of SEEDS) {
      for (let n = 1; n <= 7; n++) {
        const plan = generateWeek(input({ daysPerWeek: n, level: 'beginner', seed }));
        const slugs = weekSlugs(plan);
        for (const hard of ['pullups', 'chin-up', 'bench_dips', 'trap_bar_deadlift']) {
          expect(slugs).not.toContain(hard);
        }
        for (const slug of slugs) {
          if (entry(slug).pattern === 'vertical_pull') expect(slug).toMatch(/lat_pulldown$/);
        }
      }
    }
  });

  it('still gives bodyweight beginners pull-ups when nothing else fits', () => {
    const plan = generateWeek(
      input({ daysPerWeek: 4, level: 'beginner', equipment: 'bodyweight' }),
    );
    const pulls = weekSlugs(plan).filter((s) => entry(s).pattern === 'vertical_pull');
    expect(pulls.length).toBeGreaterThan(0);
    for (const slug of pulls) expect(['pullups', 'chin-up']).toContain(slug);
    // Intermediates with dumbbells (no pulldown machine) get them as their vertical pull.
    const dumbbellPulls = weekSlugs(
      generateWeek(input({ daysPerWeek: 4, equipment: 'dumbbells' })),
    ).filter((s) => entry(s).pattern === 'vertical_pull');
    expect([...new Set(dumbbellPulls)].sort()).toEqual(['chin-up', 'pullups']);
  });

  it('derives focus from primary muscles', () => {
    const day = generateWeek(input({ daysPerWeek: 4 })).days[1];
    const expected = [...new Set(day.exercises.flatMap((e) => entry(e.slug).primaryMuscles))];
    expect(day.focus).toEqual(expected);
  });
});

describe('generateWeek: sets and reps', () => {
  it('gain/maintain: compounds 3–4×6–10 at 120 s, accessories 3×10–15', () => {
    for (const level of ['beginner', 'intermediate'] as const) {
      const plan = generateWeek(input({ daysPerWeek: 4, goal: 'gain', level }));
      for (const e of plan.days.flatMap((d) => d.exercises)) {
        if (isCompound(e)) {
          expect(e).toMatchObject({
            sets: level === 'intermediate' ? 4 : 3,
            reps: '6–10',
            restSeconds: 120,
          });
        } else if (!isTimed(e)) {
          expect(e).toMatchObject({ sets: 3, reps: '10–15' });
          expect(e.restSeconds).toBeGreaterThanOrEqual(60);
          expect(e.restSeconds).toBeLessThanOrEqual(90);
        }
      }
      expect(plan.days.every((d) => d.finisher === undefined)).toBe(true);
    }
  });

  it('lose: compounds 3×8–12, accessories 2–3×12–15, conditioning finisher', () => {
    for (const level of ['beginner', 'intermediate'] as const) {
      const plan = generateWeek(input({ daysPerWeek: 3, goal: 'lose', level }));
      for (const day of plan.days) {
        for (const e of day.exercises) {
          if (isCompound(e)) expect(e).toMatchObject({ sets: 3, reps: '8–12', restSeconds: 120 });
          else if (!isTimed(e)) {
            expect(e).toMatchObject({ sets: level === 'beginner' ? 2 : 3, reps: '12–15' });
          }
        }
        expect(day.finisher).toMatchObject({ kind: 'steady_cardio', minutes: 10 });
        expect(entry(day.finisher!.slug!).pattern).toBe('conditioning');
      }
    }
  });
});

describe('generateWeek: cycle phases', () => {
  it('menstrual: light, −1 set (floor 2), no plyometrics/conditioning, mobility finisher', () => {
    for (const seed of SEEDS) {
      for (const level of ['beginner', 'intermediate'] as const) {
        for (const goal of ['lose', 'gain'] as const) {
          const plan = generateWeek(
            input({ daysPerWeek: 7, level, goal, seed, phaseFor: always('menstrual') }),
          );
          for (const day of plan.days) {
            expect(day.intensity).toBe('light');
            expect(day.phase).toBe('menstrual');
            expect(day.tips).toEqual([PHASE_TIPS.menstrual]);
            expect(day.finisher).toMatchObject({ kind: 'mobility', minutes: 10 });
            expect(entry(day.finisher!.slug!).category).toBe('stretching');
            for (const e of day.exercises) {
              const { category, pattern } = entry(e.slug);
              expect(['plyometrics', 'cardio']).not.toContain(category);
              expect(pattern).not.toBe('conditioning');
              expect(e.sets).toBe(Math.max(2, normalSets(e.slug, level, goal) - 1));
            }
          }
        }
      }
    }
  });

  it('menstrual keeps the floor of 2 sets', () => {
    const plan = generateWeek(
      input({ daysPerWeek: 3, level: 'beginner', goal: 'lose', phaseFor: always('menstrual') }),
    );
    const sets = plan.days.flatMap((d) => d.exercises.map((e) => e.sets));
    expect(sets.every((s) => s === 2)).toBe(true);
  });

  it('follicular: hard, normal sets, progression tip', () => {
    const base = generateWeek(input({ daysPerWeek: 4 }));
    const plan = generateWeek(input({ daysPerWeek: 4, phaseFor: always('follicular') }));
    for (const day of plan.days) {
      expect(day.intensity).toBe('hard');
      expect(day.tips).toEqual(['Good window to push progression.']);
    }
    expect(plan.days.map((d) => d.exercises.map((e) => [e.slug, e.sets, e.reps]))).toEqual(
      base.days.map((d) => d.exercises.map((e) => [e.slug, e.sets, e.reps])),
    );
  });

  it('ovulatory: hard, warm-up tip and a ramp-up note on the first compound', () => {
    const plan = generateWeek(input({ daysPerWeek: 3, phaseFor: always('ovulatory') }));
    for (const day of plan.days) {
      expect(day.intensity).toBe('hard');
      expect(day.tips).toEqual(['Warm up thoroughly before heavy sets.']);
      const noted = day.exercises.filter((e) => e.note);
      expect(noted).toHaveLength(1);
      expect(noted[0]).toBe(day.exercises.find(isCompound));
    }
  });

  it('luteal: moderate, accessories at the low end, 15–20 min steady cardio', () => {
    for (const goal of ['maintain', 'lose'] as const) {
      const plan = generateWeek(input({ daysPerWeek: 4, goal, phaseFor: always('luteal') }));
      for (const day of plan.days) {
        expect(day.intensity).toBe('moderate');
        expect(day.tips).toEqual(['Steady, moderate effort.']);
        expect(day.finisher).toMatchObject({
          kind: 'steady_cardio',
          minutes: goal === 'lose' ? 20 : 15,
        });
        for (const e of day.exercises) {
          if (isCompound(e)) expect(e.reps).toBe(goal === 'lose' ? '8–12' : '6–10');
          else if (!isTimed(e)) expect(e.reps).toBe(goal === 'lose' ? '12–14' : '10–12');
        }
      }
    }
  });

  it('applies each day its own phase', () => {
    const phases: Record<string, Phase> = {
      '2026-12-14': 'menstrual',
      '2026-12-16': 'follicular',
      '2026-12-18': 'luteal',
    };
    const plan = generateWeek(input({ phaseFor: (date) => phases[date] ?? null }));
    expect(plan.days.map((d) => [d.phase, d.intensity])).toEqual([
      ['menstrual', 'light'],
      ['follicular', 'hard'],
      ['luteal', 'moderate'],
    ]);
  });

  it('no-cycle mode: moderate (hard for intermediate gain), no tips', () => {
    for (const phaseFor of [null, () => null]) {
      for (const level of ['beginner', 'intermediate'] as const) {
        for (const goal of ['lose', 'maintain', 'gain'] as const) {
          const plan = generateWeek(input({ daysPerWeek: 6, level, goal, phaseFor }));
          for (const day of plan.days) {
            expect(day.phase).toBeNull();
            expect(day.tips).toEqual([]);
            expect(day.intensity).toBe(
              goal === 'gain' && level === 'intermediate' ? 'hard' : 'moderate',
            );
            expect(day.exercises.some((e) => e.note)).toBe(false);
          }
        }
      }
    }
  });
});

describe('shared phase helpers', () => {
  it('trainingOffsets matches the generator weekdays', () => {
    expect(trainingOffsets(3)).toEqual([0, 2, 4]);
    expect(trainingOffsets(4)).toEqual([0, 1, 3, 4]);
    expect(trainingOffsets(0)).toEqual([]);
    expect(trainingOffsets(9)).toEqual([]);
  });

  it('applyPhase drops a set on menstrual days but never adds one', () => {
    const rx = { sets: 3, low: 8, high: 12, unit: 'reps' as const, rest: 60 };
    expect(applyPhase(rx, false, 'menstrual').sets).toBe(2);
    expect(applyPhase({ ...rx, sets: 2 }, false, 'menstrual').sets).toBe(2);
    expect(applyPhase({ ...rx, sets: 1 }, false, 'menstrual').sets).toBe(1);
    expect(applyPhase(rx, false, 'luteal').high).toBe(10);
    expect(applyPhase(rx, true, 'luteal').high).toBe(12);
  });

  it('formatReps writes ranges, fixed counts and times', () => {
    const rx = { sets: 3, low: 8, high: 10, unit: 'reps' as const, rest: 60 };
    expect(formatReps(rx)).toBe('8–10');
    expect(formatReps({ ...rx, low: 5, high: 5 })).toBe('5');
    expect(formatReps({ ...rx, low: 30, high: 45, unit: 's' })).toBe('30–45 s');
    expect(formatReps({ ...rx, low: 90, high: 90, unit: 's' })).toBe('90 s');
    expect(formatReps({ ...rx, low: 600, high: 600, unit: 's' })).toBe('10 min');
  });

  it('phaseIntensity falls back outside cycle mode', () => {
    expect(phaseIntensity('menstrual', 'hard')).toBe('light');
    expect(phaseIntensity('ovulatory', 'light')).toBe('hard');
    expect(phaseIntensity(null, 'moderate')).toBe('moderate');
    expect(dropsHighImpact('menstrual')).toBe(true);
    expect(dropsHighImpact('luteal')).toBe(false);
  });
});
