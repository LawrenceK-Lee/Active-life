// Active workout session: a pure reducer plus derived values. No React, no IO, no clock:
// every action that needs the time carries `now` (epoch ms). Timers are derived from
// timestamps (`startedAt`, `rest.endsAt`), so they stay right across reloads and backgrounding.
import type { PlannedDay } from './types';

export type SessionSet = {
  weightKg: number | null;
  reps: number | null;
  completed: boolean;
};

export type SessionExercise = {
  /** Unique within the session (the same slug may appear twice). */
  key: string;
  slug: string;
  /** Planned rep target, e.g. "8–10" or "30–45 s"; null when free-form. */
  targetReps: string | null;
  restSeconds: number;
  note?: string;
  sets: SessionSet[];
};

export type RestTimer = {
  /** Epoch ms when the rest ends. */
  endsAt: number;
  /** Full length in seconds (after adjustments), for progress display. */
  totalSeconds: number;
  exerciseKey: string | null;
};

export type SessionSource = 'plan' | 'routine' | 'empty';

export type ActiveSession = {
  title: string;
  /** The user's local calendar date (`YYYY-MM-DD`) when the session started. */
  date: string;
  /** Epoch ms. */
  startedAt: number;
  source: SessionSource;
  routineId: string | null;
  exercises: SessionExercise[];
  rest: RestTimer | null;
  /** Counter for exercise keys (keeps the reducer free of randomness). */
  nextKey: number;
};

export type SessionState = ActiveSession | null;

export type ExerciseTemplate = {
  slug: string;
  /** Number of empty sets to create. */
  sets?: number;
  reps?: string | null;
  restSeconds?: number;
  note?: string;
};

export type StartInput = {
  source: SessionSource;
  title: string;
  date: string;
  routineId?: string | null;
  exercises: readonly ExerciseTemplate[];
};

export type SetPatch = { weightKg?: number | null; reps?: number | null };

export type SessionAction =
  | { type: 'start'; input: StartInput; now: number }
  | { type: 'addExercise'; exercise: ExerciseTemplate }
  | { type: 'removeExercise'; key: string }
  | { type: 'replaceExercise'; key: string; slug: string }
  | { type: 'addSet'; key: string }
  | { type: 'removeSet'; key: string; index: number }
  | { type: 'updateSet'; key: string; index: number; patch: SetPatch }
  | {
      type: 'toggleComplete';
      key: string;
      index: number;
      now: number;
      /** Values used for empty fields when the set is completed (e.g. the previous session's). */
      fallback?: SetPatch;
    }
  | { type: 'startRest'; seconds: number; now: number; exerciseKey?: string | null }
  | { type: 'adjustRest'; deltaSeconds: number; now: number }
  | { type: 'skipRest' }
  | { type: 'discard' };

export const DEFAULT_SETS = 3;
export const DEFAULT_REST_SECONDS = 90;

const emptySet = (): SessionSet => ({ weightKg: null, reps: null, completed: false });

function makeExercise(template: ExerciseTemplate, key: string): SessionExercise {
  const count = Math.max(1, Math.floor(template.sets ?? DEFAULT_SETS));
  const exercise: SessionExercise = {
    key,
    slug: template.slug,
    targetReps: template.reps ?? null,
    restSeconds: Math.max(0, Math.round(template.restSeconds ?? DEFAULT_REST_SECONDS)),
    sets: Array.from({ length: count }, emptySet),
  };
  if (template.note) exercise.note = template.note;
  return exercise;
}

function cleanNumber(value: number | null | undefined): number | null | undefined {
  if (value === undefined || value === null) return value;
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function mapExercise(
  state: ActiveSession,
  key: string,
  fn: (exercise: SessionExercise) => SessionExercise,
): ActiveSession {
  let changed = false;
  const exercises = state.exercises.map((exercise) => {
    if (exercise.key !== key) return exercise;
    changed = true;
    return fn(exercise);
  });
  return changed ? { ...state, exercises } : state;
}

function patchSet(set: SessionSet, patch: SetPatch): SessionSet {
  const next = { ...set };
  const weight = cleanNumber(patch.weightKg);
  const reps = cleanNumber(patch.reps);
  if (weight !== undefined) next.weightKg = weight;
  if (reps !== undefined) next.reps = reps === null ? null : Math.round(reps);
  return next;
}

export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  if (action.type === 'start') {
    const { input, now } = action;
    return {
      title: input.title,
      date: input.date,
      startedAt: now,
      source: input.source,
      routineId: input.routineId ?? null,
      exercises: input.exercises.map((template, i) => makeExercise(template, `e${i}`)),
      rest: null,
      nextKey: input.exercises.length,
    };
  }
  if (action.type === 'discard') return null;
  if (!state) return state;

  switch (action.type) {
    case 'addExercise':
      return {
        ...state,
        exercises: [...state.exercises, makeExercise(action.exercise, `e${state.nextKey}`)],
        nextKey: state.nextKey + 1,
      };
    case 'removeExercise': {
      const exercises = state.exercises.filter((exercise) => exercise.key !== action.key);
      if (exercises.length === state.exercises.length) return state;
      const rest = state.rest?.exerciseKey === action.key ? null : state.rest;
      return { ...state, exercises, rest };
    }
    case 'replaceExercise':
      return mapExercise(state, action.key, (exercise) => ({
        ...exercise,
        slug: action.slug,
        sets: exercise.sets.map(emptySet),
      }));
    case 'addSet':
      return mapExercise(state, action.key, (exercise) => ({
        ...exercise,
        sets: [...exercise.sets, emptySet()],
      }));
    case 'removeSet':
      return mapExercise(state, action.key, (exercise) =>
        action.index < 0 || action.index >= exercise.sets.length || exercise.sets.length <= 1
          ? exercise
          : { ...exercise, sets: exercise.sets.filter((_, i) => i !== action.index) },
      );
    case 'updateSet':
      return mapExercise(state, action.key, (exercise) => ({
        ...exercise,
        sets: exercise.sets.map((set, i) =>
          i === action.index ? patchSet(set, action.patch) : set,
        ),
      }));
    case 'toggleComplete': {
      const exercise = state.exercises.find((e) => e.key === action.key);
      const set = exercise?.sets[action.index];
      if (!exercise || !set) return state;
      let nextSet: SessionSet;
      if (set.completed) {
        nextSet = { ...set, completed: false };
      } else {
        const fallback = action.fallback ?? {};
        nextSet = {
          ...patchSet(set, {
            weightKg: set.weightKg ?? fallback.weightKg ?? null,
            reps: set.reps ?? fallback.reps ?? null,
          }),
          completed: true,
        };
      }
      const next = mapExercise(state, action.key, (e) => ({
        ...e,
        sets: e.sets.map((s, i) => (i === action.index ? nextSet : s)),
      }));
      // Completing a set starts that exercise's rest; un-completing leaves the timer alone.
      if (!set.completed && exercise.restSeconds > 0) {
        return {
          ...next,
          rest: {
            endsAt: action.now + exercise.restSeconds * 1000,
            totalSeconds: exercise.restSeconds,
            exerciseKey: exercise.key,
          },
        };
      }
      return next;
    }
    case 'startRest': {
      const seconds = Math.round(action.seconds);
      if (!(seconds > 0)) return { ...state, rest: null };
      return {
        ...state,
        rest: {
          endsAt: action.now + seconds * 1000,
          totalSeconds: seconds,
          exerciseKey: action.exerciseKey ?? null,
        },
      };
    }
    case 'adjustRest': {
      const rest = state.rest;
      if (!rest || rest.endsAt <= action.now) return state.rest ? { ...state, rest: null } : state;
      const endsAt = rest.endsAt + action.deltaSeconds * 1000;
      if (endsAt <= action.now) return { ...state, rest: null };
      return {
        ...state,
        rest: {
          ...rest,
          endsAt,
          totalSeconds: Math.max(1, rest.totalSeconds + action.deltaSeconds),
        },
      };
    }
    case 'skipRest':
      return state.rest ? { ...state, rest: null } : state;
    default:
      return state;
  }
}

// ---------------------------------------------------------------------------
// Derived values
// ---------------------------------------------------------------------------

/** Whole seconds of rest left at `now` (0 when no rest or it has ended). */
export function restRemaining(state: SessionState, now: number): number {
  if (!state?.rest) return 0;
  return Math.max(0, Math.ceil((state.rest.endsAt - now) / 1000));
}

/** Whole seconds since the session started (never negative). */
export function elapsedSeconds(state: SessionState, now: number): number {
  if (!state) return 0;
  return Math.max(0, Math.floor((now - state.startedAt) / 1000));
}

/** `m:ss`, or `h:mm:ss` from one hour. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

export function completedSetCount(state: SessionState): number {
  if (!state) return 0;
  return state.exercises.reduce((n, e) => n + e.sets.filter((s) => s.completed).length, 0);
}

export type FinishedSet = {
  slug: string;
  /** 0-based, continuous per slug across the session (the DB key is session + exercise + index). */
  setIndex: number;
  weightKg: number | null;
  reps: number | null;
  completed: true;
};

export type FinishPayload = {
  title: string;
  date: string;
  /** ISO timestamps. */
  startedAt: string;
  finishedAt: string;
  routineId: string | null;
  /** Completed sets only, in session order. */
  sets: FinishedSet[];
};

/** What gets saved when the session finishes at `now`. */
export function buildFinishPayload(state: ActiveSession, now: number): FinishPayload {
  const nextIndex = new Map<string, number>();
  const sets: FinishedSet[] = [];
  for (const exercise of state.exercises) {
    for (const set of exercise.sets) {
      if (!set.completed) continue;
      const setIndex = nextIndex.get(exercise.slug) ?? 0;
      nextIndex.set(exercise.slug, setIndex + 1);
      sets.push({
        slug: exercise.slug,
        setIndex,
        weightKg: set.weightKg,
        reps: set.reps,
        completed: true,
      });
    }
  }
  return {
    title: state.title,
    date: state.date,
    startedAt: new Date(state.startedAt).toISOString(),
    finishedAt: new Date(Math.max(now, state.startedAt)).toISOString(),
    routineId: state.routineId,
    sets,
  };
}

export type SessionSummary = {
  durationSeconds: number;
  setCount: number;
  /** Σ weight × reps over sets with both values, in kg. */
  volumeKg: number;
  exerciseCount: number;
};

export function summarize(
  payload: Pick<FinishPayload, 'startedAt' | 'finishedAt' | 'sets'>,
): SessionSummary {
  const duration = (Date.parse(payload.finishedAt) - Date.parse(payload.startedAt)) / 1000;
  let volume = 0;
  for (const set of payload.sets) {
    if (set.weightKg !== null && set.reps !== null) volume += set.weightKg * set.reps;
  }
  return {
    durationSeconds: Math.max(0, Math.round(duration)),
    setCount: payload.sets.length,
    volumeKg: Math.round(volume * 10) / 10,
    exerciseCount: new Set(payload.sets.map((s) => s.slug)).size,
  };
}

/**
 * Sets per slug for the heat map: completed sets when any exist, otherwise the planned sets.
 */
export function loadSets(state: ActiveSession): { slug: string; sets: number }[] {
  const anyDone = completedSetCount(state) > 0;
  const bySlug = new Map<string, number>();
  for (const exercise of state.exercises) {
    const n = anyDone ? exercise.sets.filter((s) => s.completed).length : exercise.sets.length;
    if (n > 0) bySlug.set(exercise.slug, (bySlug.get(exercise.slug) ?? 0) + n);
  }
  return [...bySlug].map(([slug, sets]) => ({ slug, sets }));
}

/** Lower bound of a rep target ("8–10" → 8, "12" → 12, "30–45 s" → null: a hold, not reps). */
export function targetRepsLow(target: string | null): number | null {
  if (!target || /s$/.test(target.trim())) return null;
  const match = /^\s*(\d+)/.exec(target);
  return match ? Number(match[1]) : null;
}

/** Seconds of work assumed per set when estimating duration. */
const WORK_SECONDS_PER_SET = 40;
/** Set-up / walking time per exercise. */
const CHANGEOVER_SECONDS = 60;

/**
 * Rough session length in minutes, rounded up to 5: each set's work plus the rest between sets
 * (none after an exercise's last set), a changeover per exercise, plus any finisher minutes.
 */
export function estimateMinutes(
  exercises: readonly { sets: number; restSeconds: number }[],
  finisherMinutes = 0,
): number {
  let seconds = 0;
  for (const { sets, restSeconds } of exercises) {
    if (sets <= 0) continue;
    seconds += sets * WORK_SECONDS_PER_SET + (sets - 1) * restSeconds + CHANGEOVER_SECONDS;
  }
  seconds += finisherMinutes * 60;
  if (seconds <= 0) return 0;
  return Math.ceil(seconds / 60 / 5) * 5;
}

/** Start input for a suggested day; a finisher with a catalog exercise becomes one timed set. */
export function startInputFromPlan(day: PlannedDay): StartInput {
  const exercises: ExerciseTemplate[] = day.exercises.map((e) => ({
    slug: e.slug,
    sets: e.sets,
    reps: e.reps,
    restSeconds: e.restSeconds,
    ...(e.note ? { note: e.note } : {}),
  }));
  if (day.finisher?.slug) {
    exercises.push({
      slug: day.finisher.slug,
      sets: 1,
      reps: `${day.finisher.minutes} min`,
      restSeconds: 0,
      note: day.finisher.note,
    });
  }
  return { source: 'plan', title: day.title, date: day.date, exercises };
}

export type RoutineLike = {
  id: string;
  name: string;
  exercises: readonly {
    slug: string;
    targetSets: number | null;
    targetReps: number | null;
    restSeconds: number | null;
  }[];
};

export function startInputFromRoutine(routine: RoutineLike, date: string): StartInput {
  return {
    source: 'routine',
    title: routine.name,
    date,
    routineId: routine.id,
    exercises: routine.exercises.map((e) => ({
      slug: e.slug,
      sets: e.targetSets ?? DEFAULT_SETS,
      reps: e.targetReps ? String(e.targetReps) : null,
      restSeconds: e.restSeconds ?? DEFAULT_REST_SECONDS,
    })),
  };
}
