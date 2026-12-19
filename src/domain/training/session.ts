// Active workout session: a pure reducer plus derived values. No React, no IO, no clock:
// every action that needs the time carries `now` (epoch ms). Timers are derived from
// timestamps (`startedAt`, `rest.endsAt`), so they stay right across reloads and backgrounding.
import type { PlannedDay } from './types';
import type { WarmupMove } from './warmup';

export type SessionSet = {
  weightKg: number | null;
  reps: number | null;
  completed: boolean;
  /** Seconds held, for timed (hold) sets; absent for weight × reps sets. */
  durationSeconds?: number | null;
};

export type SessionExercise = {
  /** Unique within the session (the same slug may appear twice). */
  key: string;
  slug: string;
  /** Planned rep target, e.g. "8–10" or "30–45 s"; null when free-form. */
  targetReps: string | null;
  restSeconds: number;
  note?: string;
  /** Target hold per set for timed exercises (from a routine or program), when known. */
  targetSeconds?: number | null;
  sets: SessionSet[];
};

export type RestTimer = {
  /** Epoch ms when the rest ends. */
  endsAt: number;
  /** Full length in seconds (after adjustments), for progress display. */
  totalSeconds: number;
  exerciseKey: string | null;
};

/** A running countdown for one timed set. */
export type SetTimer = {
  exerciseKey: string;
  index: number;
  /** Epoch ms. */
  startedAt: number;
  /** Epoch ms when the target time is reached. */
  endsAt: number;
  totalSeconds: number;
};

export type WarmupStatus = 'ready' | 'running' | 'done' | 'skipped';

/** The warm-up before the workout. Its moves are never saved as sets. */
export type WarmupState = {
  moves: WarmupMove[];
  status: WarmupStatus;
  /** Index of the current move while running. */
  index: number;
  /** Epoch ms when the current move ends (running only). */
  moveEndsAt: number | null;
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
  /** Running countdown of a timed set (absent in sessions saved before timed sets). */
  setTimer?: SetTimer | null;
  /** Warm-up; absent or null when the workout has none. */
  warmup?: WarmupState | null;
};

export type SessionState = ActiveSession | null;

export type ExerciseTemplate = {
  slug: string;
  /** Number of empty sets to create. */
  sets?: number;
  reps?: string | null;
  restSeconds?: number;
  note?: string;
  /** Target hold per set, for timed exercises. */
  targetSeconds?: number | null;
};

export type StartInput = {
  source: SessionSource;
  title: string;
  date: string;
  routineId?: string | null;
  exercises: readonly ExerciseTemplate[];
  /** Warm-up moves shown before the workout (not saved as sets). */
  warmup?: readonly WarmupMove[];
};

export type SetPatch = {
  weightKg?: number | null;
  reps?: number | null;
  durationSeconds?: number | null;
};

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
  /** Starts the countdown of a timed set (its target time); un-completes the set if needed. */
  | { type: 'startSetTimer'; key: string; index: number; now: number }
  /**
   * Ends the running countdown: logs the time held (capped at the target) as a completed set
   * and starts the rest. Less than a second held cancels without logging.
   */
  | { type: 'endSetTimer'; now: number }
  | { type: 'cancelSetTimer' }
  | { type: 'startWarmup'; now: number }
  /**
   * Moves the warm-up on. `skip` ends the current move now; otherwise every move whose time
   * is up at `now` is passed (each next move starts when the previous one ended).
   */
  | { type: 'advanceWarmup'; now: number; skip?: boolean }
  | { type: 'skipWarmup' }
  | { type: 'discard' };

export const DEFAULT_SETS = 3;
export const DEFAULT_REST_SECONDS = 90;
/** Hold time for a timed set with no target. */
export const DEFAULT_HOLD_SECONDS = 30;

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
  const target = template.targetSeconds;
  if (target !== undefined && target !== null && Number.isFinite(target) && target > 0) {
    exercise.targetSeconds = Math.round(target);
  }
  return exercise;
}

/**
 * Seconds from a target such as "30–45 s" (30), "45 s" or "10 min" (600); null for rep targets.
 */
export function targetSecondsFrom(target: string | null | undefined): number | null {
  if (!target) return null;
  const match = /^\s*(\d+)(?:\s*[–-]\s*\d+)?\s*(s|sec|min)\s*$/.exec(target);
  if (!match) return null;
  const value = Number(match[1]);
  return match[2] === 'min' ? value * 60 : value;
}

/** Countdown length for a timed set of `exercise`: its target seconds, else the target text. */
export function holdSecondsFor(exercise: Pick<SessionExercise, 'targetSeconds' | 'targetReps'>) {
  return exercise.targetSeconds ?? targetSecondsFrom(exercise.targetReps) ?? DEFAULT_HOLD_SECONDS;
}

const UNWEIGHTED_EQUIPMENT = ['mat', 'body only'];
const UNWEIGHTED_CATEGORIES = ['pilates', 'warmup'];

/**
 * Mat, bodyweight, Pilates and warm-up exercises log reps only by default; the weight column is
 * opt-in for them (weighted push-ups etc.). Unknown exercises (`null`) keep it.
 */
export function weightOptional(
  exercise: { equipment: string | null; category: string } | null | undefined,
): boolean {
  if (!exercise) return false;
  return (
    (exercise.equipment !== null && UNWEIGHTED_EQUIPMENT.includes(exercise.equipment)) ||
    UNWEIGHTED_CATEGORIES.includes(exercise.category)
  );
}

/**
 * Whether the session card shows the KG column for `exercise`: always for weighted exercises;
 * for weight-optional ones once revealed, or when this or the previous session logged a weight.
 */
export function showsWeight(input: {
  optional: boolean;
  revealed: boolean;
  sets: readonly { weightKg: number | null }[];
  prev: readonly { weightKg: number | null }[] | undefined;
}): boolean {
  if (!input.optional || input.revealed) return true;
  const weighted = (set: { weightKg: number | null }) => set.weightKg !== null && set.weightKg > 0;
  return input.sets.some(weighted) || (input.prev ?? []).some(weighted);
}

function startWarmupState(moves: readonly WarmupMove[] | undefined): WarmupState | null {
  if (!moves || moves.length === 0) return null;
  return { moves: [...moves], status: 'ready', index: 0, moveEndsAt: null };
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
  const duration = cleanNumber(patch.durationSeconds);
  if (weight !== undefined) next.weightKg = weight;
  if (reps !== undefined) next.reps = reps === null ? null : Math.round(reps);
  if (duration !== undefined)
    next.durationSeconds = duration === null ? null : Math.round(duration);
  return next;
}

/** Clears the set timer when it belongs to `key` (or to every exercise when `key` is null). */
function clearTimerFor(state: ActiveSession, key: string | null): ActiveSession {
  if (!state.setTimer) return state;
  if (key !== null && state.setTimer.exerciseKey !== key) return state;
  return { ...state, setTimer: null };
}

function restFor(exercise: SessionExercise, from: number): RestTimer | null {
  if (exercise.restSeconds <= 0) return null;
  return {
    endsAt: from + exercise.restSeconds * 1000,
    totalSeconds: exercise.restSeconds,
    exerciseKey: exercise.key,
  };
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
      setTimer: null,
      warmup: startWarmupState(input.warmup),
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
      return clearTimerFor({ ...state, exercises, rest }, action.key);
    }
    case 'replaceExercise': {
      const next = mapExercise(state, action.key, (exercise) => ({
        ...exercise,
        slug: action.slug,
        sets: exercise.sets.map(emptySet),
      }));
      return next === state ? state : clearTimerFor(next, action.key);
    }
    case 'addSet':
      return mapExercise(state, action.key, (exercise) => ({
        ...exercise,
        sets: [...exercise.sets, emptySet()],
      }));
    case 'removeSet': {
      const next = mapExercise(state, action.key, (exercise) =>
        action.index < 0 || action.index >= exercise.sets.length || exercise.sets.length <= 1
          ? exercise
          : { ...exercise, sets: exercise.sets.filter((_, i) => i !== action.index) },
      );
      return next === state ? state : clearTimerFor(next, action.key);
    }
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
        const patch: SetPatch = {
          weightKg: set.weightKg ?? fallback.weightKg ?? null,
          reps: set.reps ?? fallback.reps ?? null,
        };
        const duration = set.durationSeconds ?? fallback.durationSeconds;
        if (duration !== undefined && duration !== null) patch.durationSeconds = duration;
        nextSet = { ...patchSet(set, patch), completed: true };
      }
      let next = mapExercise(state, action.key, (e) => ({
        ...e,
        sets: e.sets.map((s, i) => (i === action.index ? nextSet : s)),
      }));
      // Ticking a set by hand stops its countdown, if one is running.
      if (next.setTimer?.exerciseKey === action.key && next.setTimer.index === action.index) {
        next = { ...next, setTimer: null };
      }
      // Completing a set starts that exercise's rest; un-completing leaves the timer alone.
      if (!set.completed && exercise.restSeconds > 0) {
        return { ...next, rest: restFor(exercise, action.now) };
      }
      return next;
    }
    case 'startSetTimer': {
      const exercise = state.exercises.find((e) => e.key === action.key);
      const set = exercise?.sets[action.index];
      if (!exercise || !set) return state;
      const seconds = holdSecondsFor(exercise);
      const next = set.completed
        ? mapExercise(state, action.key, (e) => ({
            ...e,
            sets: e.sets.map((s, i) => (i === action.index ? { ...s, completed: false } : s)),
          }))
        : state;
      return {
        ...next,
        rest: null,
        setTimer: {
          exerciseKey: action.key,
          index: action.index,
          startedAt: action.now,
          endsAt: action.now + seconds * 1000,
          totalSeconds: seconds,
        },
      };
    }
    case 'endSetTimer': {
      const timer = state.setTimer;
      if (!timer) return state;
      const exercise = state.exercises.find((e) => e.key === timer.exerciseKey);
      const set = exercise?.sets[timer.index];
      const end = Math.min(action.now, timer.endsAt);
      const held = Math.min(timer.totalSeconds, Math.floor((end - timer.startedAt) / 1000));
      if (!exercise || !set || held < 1) return { ...state, setTimer: null };
      const next = mapExercise(state, exercise.key, (e) => ({
        ...e,
        sets: e.sets.map((s, i) =>
          i === timer.index ? { ...s, durationSeconds: held, completed: true } : s,
        ),
      }));
      return { ...next, setTimer: null, rest: restFor(exercise, end) ?? next.rest };
    }
    case 'cancelSetTimer':
      return state.setTimer ? { ...state, setTimer: null } : state;
    case 'startWarmup': {
      const warmup = state.warmup;
      if (!warmup || warmup.moves.length === 0) return state;
      return {
        ...state,
        warmup: {
          ...warmup,
          status: 'running',
          index: 0,
          moveEndsAt: action.now + warmup.moves[0].seconds * 1000,
        },
      };
    }
    case 'advanceWarmup': {
      const warmup = state.warmup;
      if (!warmup || warmup.status !== 'running' || warmup.moveEndsAt === null) return state;
      let index = warmup.index;
      let endsAt = warmup.moveEndsAt;
      if (action.skip) {
        index += 1;
        endsAt = index < warmup.moves.length ? action.now + warmup.moves[index].seconds * 1000 : 0;
      } else {
        if (endsAt > action.now) return state;
        while (index < warmup.moves.length && endsAt <= action.now) {
          index += 1;
          if (index < warmup.moves.length) endsAt += warmup.moves[index].seconds * 1000;
        }
      }
      if (index >= warmup.moves.length) {
        return { ...state, warmup: { ...warmup, status: 'done', index, moveEndsAt: null } };
      }
      return { ...state, warmup: { ...warmup, index, moveEndsAt: endsAt } };
    }
    case 'skipWarmup': {
      const warmup = state.warmup;
      if (!warmup || warmup.status === 'done' || warmup.status === 'skipped') return state;
      return { ...state, warmup: { ...warmup, status: 'skipped', moveEndsAt: null } };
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

/** Whole seconds left on the running set countdown at `now` (0 when none or finished). */
export function setTimerRemaining(state: SessionState, now: number): number {
  if (!state?.setTimer) return 0;
  return Math.max(0, Math.ceil((state.setTimer.endsAt - now) / 1000));
}

/** Whole seconds left of the current warm-up move (0 unless running). */
export function warmupRemaining(state: SessionState, now: number): number {
  const warmup = state?.warmup;
  if (!warmup || warmup.status !== 'running' || warmup.moveEndsAt === null) return 0;
  return Math.max(0, Math.ceil((warmup.moveEndsAt - now) / 1000));
}

/** Total warm-up length in seconds. */
export function warmupTotalSeconds(moves: readonly WarmupMove[]): number {
  return moves.reduce((n, move) => n + move.seconds, 0);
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
  /** Seconds held, for timed sets only. */
  durationSeconds?: number;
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
      const finished: FinishedSet = {
        slug: exercise.slug,
        setIndex,
        weightKg: set.weightKg,
        reps: set.reps,
        completed: true,
      };
      if (set.durationSeconds !== undefined && set.durationSeconds !== null) {
        finished.durationSeconds = set.durationSeconds;
      }
      sets.push(finished);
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
    ...(e.targetSeconds ? { targetSeconds: e.targetSeconds } : {}),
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
    targetSeconds?: number | null;
  }[];
};

export function startInputFromRoutine(routine: RoutineLike, date: string): StartInput {
  return {
    source: 'routine',
    title: routine.name,
    date,
    routineId: routine.id,
    exercises: routine.exercises.map((e) =>
      e.targetSeconds
        ? {
            slug: e.slug,
            sets: e.targetSets ?? DEFAULT_SETS,
            reps: `${e.targetSeconds} s`,
            restSeconds: e.restSeconds ?? DEFAULT_REST_SECONDS,
            targetSeconds: e.targetSeconds,
          }
        : {
            slug: e.slug,
            sets: e.targetSets ?? DEFAULT_SETS,
            reps: e.targetReps ? String(e.targetReps) : null,
            restSeconds: e.restSeconds ?? DEFAULT_REST_SECONDS,
          },
    ),
  };
}
