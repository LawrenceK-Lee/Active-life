import {
  DEFAULT_HOLD_SECONDS,
  buildFinishPayload,
  completedSetCount,
  elapsedSeconds,
  estimateMinutes,
  formatClock,
  loadSets,
  restRemaining,
  sessionReducer,
  startInputFromPlan,
  startInputFromRoutine,
  summarize,
  setTimerRemaining,
  targetRepsLow,
  targetSecondsFrom,
  holdSecondsFor,
  showsWeight,
  warmupRemaining,
  weightOptional,
  warmupTotalSeconds,
  type ActiveSession,
  type SessionAction,
  type SessionState,
  type StartInput,
} from './session';

const T0 = Date.UTC(2026, 11, 16, 8, 0, 0);

const INPUT: StartInput = {
  source: 'plan',
  title: 'Lower A',
  date: '2026-12-16',
  exercises: [
    { slug: 'barbell_squat', sets: 3, reps: '6–10', restSeconds: 120, note: 'Ramp up' },
    { slug: 'plank', sets: 2, reps: '30–45 s', restSeconds: 60 },
  ],
};

function run(state: SessionState, ...actions: SessionAction[]): SessionState {
  return actions.reduce(sessionReducer, state);
}

function started(): ActiveSession {
  return run(null, { type: 'start', input: INPUT, now: T0 }) as ActiveSession;
}

describe('sessionReducer', () => {
  it('start builds empty sets from the template', () => {
    const s = started();
    expect(s).toMatchObject({
      title: 'Lower A',
      date: '2026-12-16',
      startedAt: T0,
      source: 'plan',
      routineId: null,
      rest: null,
      nextKey: 2,
    });
    expect(
      s.exercises.map((e) => [e.key, e.slug, e.sets.length, e.targetReps, e.restSeconds]),
    ).toEqual([
      ['e0', 'barbell_squat', 3, '6–10', 120],
      ['e1', 'plank', 2, '30–45 s', 60],
    ]);
    expect(s.exercises[0].note).toBe('Ramp up');
    expect(s.exercises[0].sets[0]).toEqual({ weightKg: null, reps: null, completed: false });
  });

  it('start from a routine keeps the routine id; empty start has no exercises', () => {
    const r = run(null, {
      type: 'start',
      input: {
        source: 'routine',
        title: 'Mine',
        date: '2026-12-16',
        routineId: 'r1',
        exercises: [],
      },
      now: T0,
    });
    expect(r).toMatchObject({ source: 'routine', routineId: 'r1', exercises: [] });
  });

  it('actions other than start are no-ops without a session', () => {
    expect(run(null, { type: 'addSet', key: 'e0' }, { type: 'skipRest' })).toBeNull();
  });

  it('addExercise uses defaults and unique keys', () => {
    const s = run(
      started(),
      { type: 'addExercise', exercise: { slug: 'barbell_squat' } },
      { type: 'addExercise', exercise: { slug: 'push-ups', sets: 2, restSeconds: 45 } },
    ) as ActiveSession;
    expect(s.exercises.map((e) => e.key)).toEqual(['e0', 'e1', 'e2', 'e3']);
    expect(s.exercises[2]).toMatchObject({
      slug: 'barbell_squat',
      restSeconds: 90,
      targetReps: null,
    });
    expect(s.exercises[2].sets).toHaveLength(3);
    expect(s.exercises[3].sets).toHaveLength(2);
  });

  it('removeExercise drops it and clears its rest timer', () => {
    let s = run(started(), {
      type: 'toggleComplete',
      key: 'e0',
      index: 0,
      now: T0,
    }) as ActiveSession;
    expect(s.rest).not.toBeNull();
    s = run(s, { type: 'removeExercise', key: 'e0' }) as ActiveSession;
    expect(s.exercises.map((e) => e.key)).toEqual(['e1']);
    expect(s.rest).toBeNull();
    expect(run(s, { type: 'removeExercise', key: 'nope' })).toBe(s);
  });

  it('replaceExercise swaps the slug and resets its sets', () => {
    const s = run(
      started(),
      { type: 'updateSet', key: 'e0', index: 0, patch: { weightKg: 60, reps: 8 } },
      { type: 'replaceExercise', key: 'e0', slug: 'goblet_squat' },
    ) as ActiveSession;
    expect(s.exercises[0].slug).toBe('goblet_squat');
    expect(s.exercises[0].sets).toHaveLength(3);
    expect(s.exercises[0].sets.every((x) => x.weightKg === null && !x.completed)).toBe(true);
  });

  it('addSet appends an empty set; removeSet keeps at least one', () => {
    let s = run(started(), { type: 'addSet', key: 'e1' }) as ActiveSession;
    expect(s.exercises[1].sets).toHaveLength(3);
    s = run(
      s,
      { type: 'removeSet', key: 'e1', index: 0 },
      { type: 'removeSet', key: 'e1', index: 0 },
      { type: 'removeSet', key: 'e1', index: 0 },
    ) as ActiveSession;
    expect(s.exercises[1].sets).toHaveLength(1);
  });

  it('updateSet patches values and rejects negatives / NaN', () => {
    const s = run(
      started(),
      { type: 'updateSet', key: 'e0', index: 1, patch: { weightKg: 62.5, reps: 8.4 } },
      { type: 'updateSet', key: 'e0', index: 2, patch: { weightKg: -5, reps: Number.NaN } },
    ) as ActiveSession;
    expect(s.exercises[0].sets[1]).toEqual({ weightKg: 62.5, reps: 8, completed: false });
    expect(s.exercises[0].sets[2]).toEqual({ weightKg: null, reps: null, completed: false });
  });

  it('toggleComplete marks done, fills empty fields from the fallback and auto-starts rest', () => {
    const s = run(started(), {
      type: 'toggleComplete',
      key: 'e0',
      index: 0,
      now: T0 + 60_000,
      fallback: { weightKg: 50, reps: 8 },
    }) as ActiveSession;
    expect(s.exercises[0].sets[0]).toEqual({ weightKg: 50, reps: 8, completed: true });
    expect(s.rest).toEqual({ endsAt: T0 + 60_000 + 120_000, totalSeconds: 120, exerciseKey: 'e0' });
  });

  it('entered values win over the fallback', () => {
    const s = run(
      started(),
      { type: 'updateSet', key: 'e0', index: 0, patch: { weightKg: 70 } },
      { type: 'toggleComplete', key: 'e0', index: 0, now: T0, fallback: { weightKg: 50, reps: 8 } },
    ) as ActiveSession;
    expect(s.exercises[0].sets[0]).toEqual({ weightKg: 70, reps: 8, completed: true });
  });

  it('un-completing keeps the values and leaves the rest timer alone', () => {
    const done = run(started(), {
      type: 'toggleComplete',
      key: 'e1',
      index: 0,
      now: T0,
    }) as ActiveSession;
    const undone = run(done, {
      type: 'toggleComplete',
      key: 'e1',
      index: 0,
      now: T0 + 5000,
    }) as ActiveSession;
    expect(undone.exercises[1].sets[0].completed).toBe(false);
    expect(undone.rest).toEqual(done.rest);
  });

  it('a zero-rest exercise does not start a timer', () => {
    const s = run(
      started(),
      { type: 'addExercise', exercise: { slug: 'x', restSeconds: 0 } },
      { type: 'toggleComplete', key: 'e2', index: 0, now: T0 },
    ) as ActiveSession;
    expect(s.rest).toBeNull();
  });

  it('toggleComplete with a bad index is a no-op', () => {
    const s = started();
    expect(run(s, { type: 'toggleComplete', key: 'e0', index: 9, now: T0 })).toBe(s);
  });

  it('startRest sets a manual timer; non-positive clears it', () => {
    let s = run(started(), { type: 'startRest', seconds: 45, now: T0 }) as ActiveSession;
    expect(s.rest).toEqual({ endsAt: T0 + 45_000, totalSeconds: 45, exerciseKey: null });
    s = run(s, { type: 'startRest', seconds: 0, now: T0 }) as ActiveSession;
    expect(s.rest).toBeNull();
  });

  it('adjustRest moves the end by ±15 s and clears when pushed past now', () => {
    let s = run(started(), {
      type: 'toggleComplete',
      key: 'e1',
      index: 0,
      now: T0,
    }) as ActiveSession;
    s = run(s, { type: 'adjustRest', deltaSeconds: 15, now: T0 + 10_000 }) as ActiveSession;
    expect(s.rest).toMatchObject({ endsAt: T0 + 75_000, totalSeconds: 75 });
    s = run(s, { type: 'adjustRest', deltaSeconds: -15, now: T0 + 10_000 }) as ActiveSession;
    expect(s.rest).toMatchObject({ endsAt: T0 + 60_000, totalSeconds: 60 });
    expect(restRemaining(s, T0 + 10_000)).toBe(50);
    s = run(s, { type: 'adjustRest', deltaSeconds: -15, now: T0 + 50_000 }) as ActiveSession;
    expect(s.rest).toBeNull();
  });

  it('adjustRest after the rest has ended clears it; without rest it is a no-op', () => {
    const s = run(started(), { type: 'startRest', seconds: 30, now: T0 }) as ActiveSession;
    expect(run(s, { type: 'adjustRest', deltaSeconds: 15, now: T0 + 31_000 })).toMatchObject({
      rest: null,
    });
    const none = started();
    expect(run(none, { type: 'adjustRest', deltaSeconds: 15, now: T0 })).toBe(none);
  });

  it('skipRest clears the timer', () => {
    const s = run(
      started(),
      { type: 'toggleComplete', key: 'e0', index: 0, now: T0 },
      { type: 'skipRest' },
    ) as ActiveSession;
    expect(s.rest).toBeNull();
    expect(restRemaining(s, T0)).toBe(0);
  });

  it('discard ends the session', () => {
    expect(run(started(), { type: 'discard' })).toBeNull();
  });
});

describe('timers from timestamps', () => {
  it('remaining rest survives a background gap: now jumps 5 minutes', () => {
    const s = run(started(), {
      type: 'toggleComplete',
      key: 'e0',
      index: 0,
      now: T0,
    }) as ActiveSession;
    expect(restRemaining(s, T0)).toBe(120);
    expect(restRemaining(s, T0 + 1)).toBe(120); // rounds up: never shows 0 early
    expect(restRemaining(s, T0 + 30_500)).toBe(90);
    // App backgrounded for 5 minutes: no ticks happened, the timer is simply over.
    expect(restRemaining(s, T0 + 5 * 60_000)).toBe(0);
    expect(elapsedSeconds(s, T0 + 5 * 60_000)).toBe(300);
  });

  it('elapsed time is never negative and formats as a clock', () => {
    const s = started();
    expect(elapsedSeconds(s, T0 - 1000)).toBe(0);
    expect(elapsedSeconds(null, T0)).toBe(0);
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(72)).toBe('1:12');
    expect(formatClock(24 * 60 + 10)).toBe('24:10');
    expect(formatClock(3600 + 65)).toBe('1:01:05');
  });
});

describe('finish', () => {
  it('builds the payload from completed sets with continuous indexes per slug', () => {
    const s = run(
      started(),
      { type: 'addExercise', exercise: { slug: 'barbell_squat', sets: 1 } },
      { type: 'updateSet', key: 'e0', index: 0, patch: { weightKg: 60, reps: 8 } },
      { type: 'toggleComplete', key: 'e0', index: 0, now: T0 },
      { type: 'toggleComplete', key: 'e0', index: 2, now: T0, fallback: { weightKg: 60, reps: 6 } },
      {
        type: 'toggleComplete',
        key: 'e2',
        index: 0,
        now: T0,
        fallback: { weightKg: 40, reps: 10 },
      },
      { type: 'toggleComplete', key: 'e1', index: 1, now: T0 },
    ) as ActiveSession;
    expect(completedSetCount(s)).toBe(4);
    const payload = buildFinishPayload(s, T0 + 45 * 60_000);
    expect(payload).toEqual({
      title: 'Lower A',
      date: '2026-12-16',
      startedAt: '2026-12-16T08:00:00.000Z',
      finishedAt: '2026-12-16T08:45:00.000Z',
      routineId: null,
      sets: [
        { slug: 'barbell_squat', setIndex: 0, weightKg: 60, reps: 8, completed: true },
        { slug: 'barbell_squat', setIndex: 1, weightKg: 60, reps: 6, completed: true },
        { slug: 'plank', setIndex: 0, weightKg: null, reps: null, completed: true },
        { slug: 'barbell_squat', setIndex: 2, weightKg: 40, reps: 10, completed: true },
      ],
    });
    expect(summarize(payload)).toEqual({
      durationSeconds: 2700,
      setCount: 4,
      volumeKg: 60 * 8 + 60 * 6 + 40 * 10,
      exerciseCount: 2,
    });
  });

  it('finishedAt is never before startedAt', () => {
    const payload = buildFinishPayload(started(), T0 - 5000);
    expect(payload.finishedAt).toBe(payload.startedAt);
  });
});

describe('helpers', () => {
  it('loadSets uses planned sets until something is completed', () => {
    const s = started();
    expect(loadSets(s)).toEqual([
      { slug: 'barbell_squat', sets: 3 },
      { slug: 'plank', sets: 2 },
    ]);
    const done = run(s, { type: 'toggleComplete', key: 'e1', index: 0, now: T0 }) as ActiveSession;
    expect(loadSets(done)).toEqual([{ slug: 'plank', sets: 1 }]);
  });

  it('targetRepsLow reads the lower bound of a rep target', () => {
    expect(targetRepsLow('8–10')).toBe(8);
    expect(targetRepsLow('12')).toBe(12);
    expect(targetRepsLow('30–45 s')).toBeNull();
    expect(targetRepsLow(null)).toBeNull();
  });
});

describe('estimateMinutes', () => {
  it('sums work, rest between sets and changeovers, rounded up to 5', () => {
    // 3×40 + 2×120 + 60 = 420 s; 2×40 + 60 + 60 = 200 s; total 620 s ≈ 10.3 min → 15.
    expect(
      estimateMinutes([
        { sets: 3, restSeconds: 120 },
        { sets: 2, restSeconds: 60 },
      ]),
    ).toBe(15);
    expect(estimateMinutes([{ sets: 3, restSeconds: 120 }], 10)).toBe(20);
    expect(estimateMinutes([])).toBe(0);
    expect(estimateMinutes([{ sets: 0, restSeconds: 90 }])).toBe(0);
  });
});

describe('start inputs', () => {
  it('from a planned day, with the finisher as one timed set', () => {
    const input = startInputFromPlan({
      date: '2026-12-16',
      title: 'Upper A',
      focus: ['chest'],
      intensity: 'moderate',
      phase: 'luteal',
      exercises: [{ slug: 'bench', sets: 3, reps: '6–10', restSeconds: 120, note: 'Warm up' }],
      finisher: { kind: 'steady_cardio', minutes: 15, note: 'Easy pace', slug: 'bike' },
      tips: [],
    });
    expect(input).toEqual({
      source: 'plan',
      title: 'Upper A',
      date: '2026-12-16',
      exercises: [
        { slug: 'bench', sets: 3, reps: '6–10', restSeconds: 120, note: 'Warm up' },
        { slug: 'bike', sets: 1, reps: '15 min', restSeconds: 0, note: 'Easy pace' },
      ],
    });
  });

  it('from a routine, with defaults for missing targets', () => {
    const input = startInputFromRoutine(
      {
        id: 'r1',
        name: 'Push day',
        exercises: [
          { slug: 'bench', targetSets: 4, targetReps: 8, restSeconds: 150 },
          { slug: 'dips', targetSets: null, targetReps: null, restSeconds: null },
        ],
      },
      '2026-12-16',
    );
    expect(input).toEqual({
      source: 'routine',
      title: 'Push day',
      date: '2026-12-16',
      routineId: 'r1',
      exercises: [
        { slug: 'bench', sets: 4, reps: '8', restSeconds: 150 },
        { slug: 'dips', sets: 3, reps: null, restSeconds: 90 },
      ],
    });
  });
});

describe('timed sets', () => {
  const TIMED: StartInput = {
    source: 'plan',
    title: 'Pilates',
    date: '2026-12-16',
    exercises: [
      { slug: 'pilates_plank', sets: 2, reps: '45 s', restSeconds: 30, targetSeconds: 45 },
      { slug: 'side_bridge', sets: 1, reps: '30–45 s', restSeconds: 0 },
      { slug: 'plank', sets: 1, reps: null, restSeconds: 60 },
    ],
  };
  const begin = () => run(null, { type: 'start', input: TIMED, now: T0 }) as ActiveSession;

  it('works out the hold length from the target', () => {
    expect(targetSecondsFrom('30–45 s')).toBe(30);
    expect(targetSecondsFrom('45 s')).toBe(45);
    expect(targetSecondsFrom('10 min')).toBe(600);
    expect(targetSecondsFrom('8–10')).toBeNull();
    expect(targetSecondsFrom(null)).toBeNull();
    const s = begin();
    expect(s.exercises[0].targetSeconds).toBe(45);
    expect(s.exercises[1].targetSeconds).toBeUndefined();
    expect(s.exercises.map(holdSecondsFor)).toEqual([45, 30, DEFAULT_HOLD_SECONDS]);
  });

  it('runs a countdown and logs the full time when it ends', () => {
    let s = run(begin(), { type: 'startRest', seconds: 60, now: T0 });
    s = run(s, { type: 'startSetTimer', key: 'e0', index: 0, now: T0 + 1000 });
    expect(s?.rest).toBeNull();
    expect(s?.setTimer).toEqual({
      exerciseKey: 'e0',
      index: 0,
      startedAt: T0 + 1000,
      endsAt: T0 + 46_000,
      totalSeconds: 45,
    });
    expect(setTimerRemaining(s, T0 + 11_000)).toBe(35);
    // Ended late (e.g. the app was in the background): capped at the target, rest from the end.
    s = run(s, { type: 'endSetTimer', now: T0 + 100_000 });
    expect(s?.setTimer).toBeNull();
    expect(s?.exercises[0].sets[0]).toEqual({
      weightKg: null,
      reps: null,
      durationSeconds: 45,
      completed: true,
    });
    expect(s?.rest).toEqual({ endsAt: T0 + 46_000 + 30_000, totalSeconds: 30, exerciseKey: 'e0' });
    expect(setTimerRemaining(s, T0)).toBe(0);
  });

  it('stopping early logs the time held; under a second logs nothing', () => {
    let s = run(begin(), { type: 'startSetTimer', key: 'e0', index: 1, now: T0 });
    s = run(s, { type: 'endSetTimer', now: T0 + 20_400 });
    expect(s?.exercises[0].sets[1]).toMatchObject({ durationSeconds: 20, completed: true });
    s = run(s, { type: 'startSetTimer', key: 'e0', index: 0, now: T0 });
    s = run(s, { type: 'endSetTimer', now: T0 + 500 });
    expect(s?.exercises[0].sets[0].completed).toBe(false);
    expect(s?.setTimer).toBeNull();
  });

  it('restarting a done set un-completes it; cancel, remove and swap clear the timer', () => {
    let s = run(begin(), {
      type: 'toggleComplete',
      key: 'e0',
      index: 0,
      now: T0,
      fallback: { durationSeconds: 45 },
    });
    expect(s?.exercises[0].sets[0]).toMatchObject({ durationSeconds: 45, completed: true });
    s = run(s, { type: 'startSetTimer', key: 'e0', index: 0, now: T0 });
    expect(s?.exercises[0].sets[0].completed).toBe(false);
    expect(run(s, { type: 'cancelSetTimer' })?.setTimer).toBeNull();
    expect(run(s, { type: 'removeExercise', key: 'e0' })?.setTimer).toBeNull();
    expect(run(s, { type: 'replaceExercise', key: 'e0', slug: 'plank' })?.setTimer).toBeNull();
    expect(run(s, { type: 'removeExercise', key: 'e1' })?.setTimer).not.toBeNull();
    // Ticking the running set by hand stops the countdown.
    expect(
      run(s, {
        type: 'toggleComplete',
        key: 'e0',
        index: 0,
        now: T0,
        fallback: { durationSeconds: 45 },
      })?.setTimer,
    ).toBeNull();
  });

  it('saves durations with the finished sets', () => {
    let s = run(begin(), { type: 'startSetTimer', key: 'e1', index: 0, now: T0 });
    s = run(s, { type: 'endSetTimer', now: T0 + 60_000 });
    const payload = buildFinishPayload(s as ActiveSession, T0 + 120_000);
    expect(payload.sets).toEqual([
      {
        slug: 'side_bridge',
        setIndex: 0,
        weightKg: null,
        reps: null,
        durationSeconds: 30,
        completed: true,
      },
    ]);
    expect(summarize(payload).setCount).toBe(1);
  });

  it('routines with a target time start as timed exercises', () => {
    const input = startInputFromRoutine(
      {
        id: 'r1',
        name: 'Core',
        exercises: [
          { slug: 'plank', targetSets: 3, targetReps: null, restSeconds: 45, targetSeconds: 40 },
        ],
      },
      '2026-12-16',
    );
    expect(input.exercises).toEqual([
      { slug: 'plank', sets: 3, reps: '40 s', restSeconds: 45, targetSeconds: 40 },
    ]);
  });
});

describe('warm-up', () => {
  const MOVES = [
    { slug: 'marching_in_place', name: 'Marching in Place', seconds: 45, kind: 'cardio' as const },
    { slug: 'arm_circles', name: 'Arm Circles', seconds: 30, kind: 'mobility' as const },
    { slug: 'cat_stretch', name: 'Cat Stretch', seconds: 40, kind: 'mobility' as const },
  ];
  const begin = () =>
    run(null, { type: 'start', input: { ...INPUT, warmup: MOVES }, now: T0 }) as ActiveSession;

  it('starts ready and has no warm-up when none is given', () => {
    expect(begin().warmup).toEqual({ moves: MOVES, status: 'ready', index: 0, moveEndsAt: null });
    expect(started().warmup).toBeNull();
    expect(warmupTotalSeconds(MOVES)).toBe(115);
  });

  it('runs each move in turn from timestamps', () => {
    let s = run(begin(), { type: 'startWarmup', now: T0 });
    expect(s?.warmup).toMatchObject({ status: 'running', index: 0, moveEndsAt: T0 + 45_000 });
    expect(warmupRemaining(s, T0 + 5000)).toBe(40);
    // Not yet over: nothing changes.
    expect(run(s, { type: 'advanceWarmup', now: T0 + 44_000 })).toBe(s);
    s = run(s, { type: 'advanceWarmup', now: T0 + 45_500 });
    expect(s?.warmup).toMatchObject({ index: 1, moveEndsAt: T0 + 75_000 });
    // Back from the background after both remaining moves ended.
    s = run(s, { type: 'advanceWarmup', now: T0 + 200_000 });
    expect(s?.warmup).toMatchObject({ status: 'done', moveEndsAt: null });
    expect(warmupRemaining(s, T0 + 200_000)).toBe(0);
  });

  it('skips a move or the whole warm-up; nothing is saved as a set', () => {
    let s = run(begin(), { type: 'startWarmup', now: T0 });
    s = run(s, { type: 'advanceWarmup', now: T0 + 10_000, skip: true });
    expect(s?.warmup).toMatchObject({ index: 1, moveEndsAt: T0 + 40_000 });
    s = run(s, { type: 'skipWarmup' });
    expect(s?.warmup).toMatchObject({ status: 'skipped', moveEndsAt: null });
    expect(run(s, { type: 'skipWarmup' })).toBe(s);
    expect(buildFinishPayload(s as ActiveSession, T0 + 60_000).sets).toEqual([]);
    const skippedAll = run(
      begin(),
      { type: 'startWarmup', now: T0 },
      ...MOVES.map(() => ({ type: 'advanceWarmup' as const, now: T0, skip: true })),
    );
    expect(skippedAll?.warmup?.status).toBe('done');
  });
});

describe('weight column for mat and bodyweight moves', () => {
  it('makes weight optional for mat, bodyweight, Pilates and warm-up moves', () => {
    expect(weightOptional({ equipment: 'mat', category: 'pilates' })).toBe(true);
    expect(weightOptional({ equipment: 'body only', category: 'strength' })).toBe(true);
    expect(weightOptional({ equipment: null, category: 'warmup' })).toBe(true);
    expect(weightOptional({ equipment: null, category: 'pilates' })).toBe(true);
    expect(weightOptional({ equipment: 'dumbbell', category: 'strength' })).toBe(false);
    expect(weightOptional({ equipment: null, category: 'strength' })).toBe(false);
    expect(weightOptional(undefined)).toBe(false);
  });

  it('shows weight when required, revealed, or logged (above 0) now or last time', () => {
    const none = [{ weightKg: null }];
    const base = { optional: true, revealed: false, sets: none, prev: undefined };
    expect(showsWeight({ ...base, optional: false })).toBe(true);
    expect(showsWeight(base)).toBe(false);
    expect(showsWeight({ ...base, revealed: true })).toBe(true);
    expect(showsWeight({ ...base, prev: [{ weightKg: 0 }] })).toBe(false);
    expect(showsWeight({ ...base, prev: [{ weightKg: 5 }] })).toBe(true);
    expect(showsWeight({ ...base, sets: [{ weightKg: null }, { weightKg: 2.5 }] })).toBe(true);
  });
});
