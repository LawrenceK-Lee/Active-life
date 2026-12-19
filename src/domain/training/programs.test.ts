import type { Phase } from '@/domain/cycle';

import { catalogEntry, tierAvailable } from './catalog';
import { PROGRAMS, programById, programSlugs, type Program } from './programs';
import {
  planWeek,
  programOffsets,
  programTargetLabel,
  programWeek,
  programWeekIndex,
  programWeekdays,
} from './programWeek';
import { RAMP_UP_NOTE, generateWeek } from './split';
import { suggestForDate } from './suggest';
import { loadAllSeeds } from './test-helpers';

const seed = loadAllSeeds();
const MONDAY = '2026-12-14';
const HIGH_IMPACT_CATEGORIES = ['plyometrics', 'cardio'];

function program(id: string): Program {
  const p = programById(id);
  if (!p) throw new Error(`missing ${id}`);
  return p;
}

const allExercises = (p: Program) => p.days.flatMap((d) => d.exercises);

describe('PROGRAMS catalogue', () => {
  it('has the planned programs per level', () => {
    const summary = PROGRAMS.map((p) => [p.name, p.level, p.daysPerWeek]);
    expect(summary).toEqual([
      ['First Steps Full Body', 'beginner', 3],
      ['Gym Foundations', 'beginner', 3],
      ['Pilates Foundations', 'beginner', 3],
      ['Gentle Strength', 'beginner', 2],
      ['Upper / Lower', 'intermediate', 4],
      ['Push Pull Legs', 'intermediate', 3],
      ['Home Dumbbell Builder', 'intermediate', 3],
      ['Pilates Core & Posture', 'intermediate', 3],
      ['Push Pull Legs ×2', 'advanced', 6],
      ['Strength 5×5', 'advanced', 3],
      ['Athletic Conditioning', 'advanced', 4],
    ]);
    expect(program('pilates-foundations').minutesPerSession).toBe(25);
    expect(program('pilates-core-posture').minutesPerSession).toBe(35);
  });

  it('uses unique, well-formed ids that fit profiles.active_program_id', () => {
    const ids = PROGRAMS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9][a-z0-9-]{0,63}$/);
    expect(programById('nope')).toBeUndefined();
    expect(programById(null)).toBeUndefined();
  });

  it('uses only seeded exercises', () => {
    const missing = programSlugs().filter((slug) => !seed.has(slug));
    expect(missing).toEqual([]);
  });

  it.each(PROGRAMS.map((p) => [p.id, p] as const))('%s is well formed', (_id, p) => {
    expect(p.days.length).toBeGreaterThan(0);
    expect(p.days.length).toBeLessThanOrEqual(p.daysPerWeek);
    expect(p.description.length).toBeLessThanOrEqual(110);
    for (const day of p.days) {
      expect(day.exercises.length).toBeGreaterThanOrEqual(3);
      for (const e of day.exercises) {
        expect(e.sets).toBeGreaterThanOrEqual(1);
        expect(e.restSeconds).toBeGreaterThanOrEqual(0);
        // Exactly one of reps / seconds.
        expect(e.reps === undefined).toBe(e.seconds !== undefined);
        const row = seed.get(e.slug)!;
        if (HIGH_IMPACT_CATEGORIES.includes(row.category)) expect(e.highImpact).toBe(true);
        // Holds are timed; rep exercises get reps (cardio/plyometric intervals may be timed).
        if (row.measure === 'time') expect(e.seconds).toBeDefined();
        else if (e.seconds !== undefined) expect(e.highImpact).toBe(true);
        // The program's equipment covers every catalog exercise in it.
        const entry = catalogEntry(e.slug);
        if (entry) expect(tierAvailable(entry.tier, p.tier)).toBe(true);
      }
    }
  });

  it('gives beginners only beginner-friendly moves', () => {
    for (const p of PROGRAMS.filter((x) => x.level === 'beginner')) {
      for (const e of allExercises(p)) {
        const entry = catalogEntry(e.slug);
        if (entry) {
          expect([e.slug, entry.beginnerFriendly, entry.level]).toEqual([e.slug, true, 'beginner']);
        } else {
          expect([e.slug, seed.get(e.slug)!.level]).toEqual([e.slug, 'beginner']);
        }
        expect(e.highImpact).toBeUndefined();
      }
    }
  });

  it('keeps Pilates programs on the mat', () => {
    for (const p of PROGRAMS.filter((x) => x.goal === 'pilates')) {
      expect(p.equipment).toBe('mat');
      for (const e of allExercises(p)) {
        expect(['mat', 'body only']).toContain(seed.get(e.slug)!.equipment);
      }
      const pilates = allExercises(p).filter((e) => seed.get(e.slug)!.category === 'pilates');
      expect(pilates.length / allExercises(p).length).toBeGreaterThan(0.8);
    }
  });
});

describe('programWeek', () => {
  const base = { weekStart: MONDAY, startedOn: MONDAY, phaseFor: null };

  it('puts the program days on the training days in order', () => {
    const week = programWeek({ ...base, program: program('push-pull-legs') });
    expect(week.days.map((d) => [d.date, d.title])).toEqual([
      ['2026-12-14', 'Push'],
      ['2026-12-16', 'Pull'],
      ['2026-12-18', 'Legs'],
    ]);
    expect(week.restDays).toEqual(['2026-12-15', '2026-12-17', '2026-12-19', '2026-12-20']);
    expect(week.program).toEqual({ id: 'push-pull-legs', name: 'Push Pull Legs' });
    expect(week.days[0].exercises[0]).toEqual({
      slug: 'barbell_bench_press_-_medium_grip',
      sets: 4,
      reps: '6–8',
      restSeconds: 150,
    });
  });

  it('cycles through the days across weeks from the start week', () => {
    const p = program('strength-5x5');
    const titles = (weekStart: string) =>
      programWeek({ ...base, weekStart, program: p }).days.map((d) => d.title);
    expect(titles(MONDAY)).toEqual(['Workout A', 'Workout B', 'Workout A']);
    expect(titles('2026-12-21')).toEqual(['Workout B', 'Workout A', 'Workout B']);
    expect(titles('2026-12-28')).toEqual(['Workout A', 'Workout B', 'Workout A']);
  });

  it('runs on the program days per week, whatever the user usually trains', () => {
    const dates = (id: string) =>
      programWeek({ ...base, program: program(id) }).days.map((d) => d.date.slice(8));
    // 2 days: Mon/Thu · 3: Mon/Wed/Fri · 4: Mon/Tue/Thu/Fri · 6: Mon–Sat.
    expect(dates('gentle-strength')).toEqual(['14', '17']);
    expect(dates('pilates-foundations')).toEqual(['14', '16', '18']);
    expect(dates('upper-lower')).toEqual(['14', '15', '17', '18']);
    expect(dates('push-pull-legs-x2')).toEqual(['14', '15', '16', '17', '18', '19']);
    expect(programWeekdays(program('pilates-foundations'))).toEqual(['Mon', 'Wed', 'Fri']);
    expect(programOffsets(program('gentle-strength'))).toEqual([0, 3]);
    for (const p of PROGRAMS) {
      expect(programWeek({ ...base, program: p }).days).toHaveLength(p.daysPerWeek);
    }
  });

  it('cycles a 2-day program and a 4-day program across weeks', () => {
    const titles = (id: string, weekStart: string) =>
      programWeek({ ...base, weekStart, program: program(id) }).days.map((d) => d.title);
    expect(titles('gentle-strength', MONDAY)).toEqual(
      program('gentle-strength').days.map((d) => d.title),
    );
    expect(titles('upper-lower', MONDAY)).toEqual(['Upper A', 'Lower A', 'Upper B', 'Lower B']);
    expect(titles('upper-lower', '2026-12-21')).toEqual([
      'Upper A',
      'Lower A',
      'Upper B',
      'Lower B',
    ]);
  });

  it('returns no workout on a rest day', () => {
    const week = programWeek({ ...base, program: program('pilates-foundations') });
    for (const rest of ['2026-12-15', '2026-12-17', '2026-12-19', '2026-12-20']) {
      expect(suggestForDate(week, rest)).toBeNull();
      expect(week.restDays).toContain(rest);
    }
    expect(suggestForDate(week, '2026-12-16')?.title).toBe(week.days[1].title);
  });

  it('counts weeks from the start week, and never before it', () => {
    expect(programWeekIndex(MONDAY, '2026-12-17')).toBe(0);
    expect(programWeekIndex('2026-12-21', '2026-12-17')).toBe(1);
    expect(programWeekIndex('2026-12-07', '2026-12-17')).toBe(0);
    expect(programWeekIndex(MONDAY, null)).toBe(0);
  });

  it('carries timed targets', () => {
    const week = programWeek({ ...base, program: program('pilates-foundations') });
    const hundred = week.days[0].exercises.find((e) => e.slug === 'pilates_hundred');
    expect(hundred).toEqual({
      slug: 'pilates_hundred',
      sets: 1,
      reps: '60 s',
      restSeconds: 30,
      targetSeconds: 60,
    });
    const row = programWeek({
      ...base,
      program: program('athletic-conditioning'),
    }).days[2].exercises.find((e) => e.slug === 'rowing_stationary');
    expect(row?.reps).toBe('10 min');
    expect(row?.targetSeconds).toBe(600);
  });

  it('applies the cycle-phase rules of the generator', () => {
    const phaseOf = (phase: Phase) => (): Phase => phase;
    const p = program('athletic-conditioning');
    const plain = programWeek({ ...base, program: p });
    const menstrual = programWeek({
      ...base,
      program: p,
      phaseFor: phaseOf('menstrual'),
    });
    const day = menstrual.days[0];
    expect(day.intensity).toBe('light');
    expect(day.phase).toBe('menstrual');
    expect(day.tips).toHaveLength(1);
    // Plyometrics and cardio are left out; sets drop by one but never below 2.
    expect(day.exercises.map((e) => e.slug)).toEqual([
      'barbell_squat',
      'romanian_deadlift',
      'plank',
    ]);
    expect(day.exercises.map((e) => e.sets)).toEqual([3, 2, 2]);
    expect(plain.days[0].exercises).toHaveLength(6);
    expect(plain.days[0].intensity).toBe('hard');

    // A 1-set exercise is never raised to 2.
    const pilates = programWeek({
      ...base,
      program: program('pilates-foundations'),
      phaseFor: phaseOf('menstrual'),
    });
    expect(pilates.days[0].exercises.find((e) => e.slug === 'pilates_hundred')?.sets).toBe(1);

    const ovulatory = programWeek({
      ...base,
      program: program('push-pull-legs'),
      phaseFor: phaseOf('ovulatory'),
    });
    expect(ovulatory.days[0].exercises[0].note).toBe(RAMP_UP_NOTE);
    expect(ovulatory.days[0].exercises.filter((e) => e.note === RAMP_UP_NOTE)).toHaveLength(1);

    const luteal = programWeek({
      ...base,
      program: program('push-pull-legs'),
      phaseFor: phaseOf('luteal'),
    });
    // Compound lifts keep their range; accessories go to the lower end.
    expect(luteal.days[0].exercises[0].reps).toBe('6–8');
    expect(luteal.days[0].exercises[3]).toMatchObject({
      slug: 'side_lateral_raise',
      reps: '12–14',
    });
  });

  it('keeps gentle programs light in every phase', () => {
    const week = programWeek({
      ...base,
      program: program('gentle-strength'),
      phaseFor: () => 'follicular',
    });
    expect(week.days.map((d) => d.intensity)).toEqual(['light', 'light']);
  });

  it('labels targets for listings', () => {
    const [squat, , bridge, , plank] = program('first-steps-full-body').days[0].exercises;
    expect(programTargetLabel(squat)).toBe('3 × 10–12');
    expect(programTargetLabel(bridge)).toBe('3 × 12–15');
    expect(programTargetLabel(plank)).toBe('3 × 20 s');
    expect(programTargetLabel(program('strength-5x5').days[0].exercises[0])).toBe('5 × 5');
  });

  it('rejects a week start that is not a Monday', () => {
    expect(() => programWeek({ ...base, weekStart: '2026-12-15', program: PROGRAMS[0] })).toThrow(
      RangeError,
    );
  });
});

describe('planWeek', () => {
  const generate = {
    weekStart: MONDAY,
    daysPerWeek: 5,
    level: 'beginner' as const,
    equipment: 'full_gym' as const,
    goal: 'maintain' as const,
    phaseFor: null,
    seed: 42,
  };

  it('follows the active program from the week it started', () => {
    const plan = planWeek({
      ...generate,
      program: program('pilates-foundations'),
      startedOn: '2026-12-17',
    });
    expect(plan.program?.id).toBe('pilates-foundations');
    expect(plan.days).toHaveLength(3);
    // The user's 5 days are not used while the program runs.
    expect(plan.restDays).toHaveLength(4);
  });

  it('uses the generated plan on the user days before the start week and after stopping', () => {
    const p = program('pilates-foundations');
    const before = planWeek({
      ...generate,
      weekStart: '2026-12-07',
      program: p,
      startedOn: MONDAY,
    });
    const stopped = planWeek({ ...generate, program: null, startedOn: null });
    for (const plan of [before, stopped]) {
      expect(plan.program).toBeUndefined();
      expect(plan.days).toHaveLength(5);
    }
    expect(stopped).toEqual(generateWeek(generate));
  });
});
