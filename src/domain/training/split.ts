// Weekly split generator (see docs/SPEC.md §6 "Training", §9a no-cycle mode).
// Pure and deterministic: the same input (including `seed`) always gives the same plan.
// Phase adjustments are neutral training guidance, not medical advice.
import type { Phase } from '@/domain/cycle';
import { addDays, isValidIsoDate, toDayNumber } from '@/domain/dates';

import {
  COMPOUND_PATTERNS,
  CORE_CATALOG,
  filterForLevel,
  tierAvailable,
  tierDistance,
  type CatalogEntry,
  type MovementPattern,
} from './catalog';
import type {
  Finisher,
  GenerateWeekInput,
  Intensity,
  PlannedDay,
  PlannedExercise,
  WeekPlan,
} from './types';

type DayTemplate = { title: string; slots: readonly MovementPattern[]; recovery?: boolean };

// Slots are in priority order: beginners get the first BEGINNER_SLOTS of them.
const FULL_A: readonly MovementPattern[] = [
  'squat',
  'horizontal_push',
  'horizontal_pull',
  'hinge',
  'lateral_delts',
  'core_stability',
  'calves',
];
const FULL_B: readonly MovementPattern[] = [
  'hinge',
  'vertical_pull',
  'vertical_push',
  'lunge',
  'biceps',
  'triceps',
  'core_flexion',
];
const FULL_C: readonly MovementPattern[] = [
  'squat',
  'vertical_pull',
  'horizontal_push',
  'glutes',
  'lateral_delts',
  'biceps',
  'core_stability',
];
const UPPER_A: readonly MovementPattern[] = [
  'horizontal_push',
  'horizontal_pull',
  'vertical_push',
  'vertical_pull',
  'lateral_delts',
  'biceps',
  'triceps',
];
const UPPER_B: readonly MovementPattern[] = [
  'vertical_pull',
  'horizontal_push',
  'horizontal_pull',
  'vertical_push',
  'chest_fly',
  'triceps',
  'biceps',
];
const LOWER_A: readonly MovementPattern[] = [
  'squat',
  'hinge',
  'lunge',
  'glutes',
  'calves',
  'core_stability',
];
const LOWER_B: readonly MovementPattern[] = [
  'hinge',
  'squat',
  'glutes',
  'lunge',
  'calves',
  'core_flexion',
];
const PUSH: readonly MovementPattern[] = [
  'horizontal_push',
  'vertical_push',
  'horizontal_push',
  'lateral_delts',
  'chest_fly',
  'triceps',
];
const PULL: readonly MovementPattern[] = [
  'vertical_pull',
  'horizontal_pull',
  'horizontal_pull',
  'lateral_delts',
  'biceps',
  'core_flexion',
];
const RECOVERY: readonly MovementPattern[] = [
  'mobility',
  'mobility',
  'mobility',
  'mobility',
  'mobility',
  'core_stability',
];

const PPL_X2: DayTemplate[] = [
  { title: 'Push A', slots: PUSH },
  { title: 'Pull A', slots: PULL },
  { title: 'Legs A', slots: LOWER_A },
  { title: 'Push B', slots: PUSH },
  { title: 'Pull B', slots: PULL },
  { title: 'Legs B', slots: LOWER_B },
];

/** Templates and weekday offsets (0 = Monday) per days/week. */
const SPLITS: Record<number, { offsets: number[]; templates: DayTemplate[] }> = {
  0: { offsets: [], templates: [] },
  1: { offsets: [0], templates: [{ title: 'Full body', slots: FULL_A }] },
  2: {
    offsets: [0, 3],
    templates: [
      { title: 'Full body A', slots: FULL_A },
      { title: 'Full body B', slots: FULL_B },
    ],
  },
  3: {
    offsets: [0, 2, 4],
    templates: [
      { title: 'Full body A', slots: FULL_A },
      { title: 'Full body B', slots: FULL_B },
      { title: 'Full body C', slots: FULL_C },
    ],
  },
  4: {
    offsets: [0, 1, 3, 4],
    templates: [
      { title: 'Upper A', slots: UPPER_A },
      { title: 'Lower A', slots: LOWER_A },
      { title: 'Upper B', slots: UPPER_B },
      { title: 'Lower B', slots: LOWER_B },
    ],
  },
  5: {
    offsets: [0, 1, 2, 4, 5],
    templates: [
      { title: 'Upper', slots: UPPER_A },
      { title: 'Lower', slots: LOWER_A },
      { title: 'Push', slots: PUSH },
      { title: 'Pull', slots: PULL },
      { title: 'Legs', slots: LOWER_B },
    ],
  },
  6: { offsets: [0, 1, 2, 3, 4, 5], templates: PPL_X2 },
  7: {
    offsets: [0, 1, 2, 3, 4, 5, 6],
    templates: [...PPL_X2, { title: 'Mobility & recovery', slots: RECOVERY, recovery: true }],
  },
};

/**
 * Weekday offsets (0 = Monday) of the training days for `daysPerWeek` (integer 0–7), e.g.
 * 3 → [0, 2, 4]. Premade programs use the same days. Out-of-range values give [].
 */
export function trainingOffsets(daysPerWeek: number): number[] {
  return [...(SPLITS[daysPerWeek]?.offsets ?? [])];
}

const BEGINNER_SLOTS = 5;
/** Picks are made among the first few least-used candidates, so staples stay likely. */
const PICK_WINDOW = 3;

export const PHASE_TIPS: Record<Phase, string> = {
  menstrual: "Lighter loads are fine today; skip anything that doesn't feel right.",
  follicular: 'Good window to push progression.',
  ovulatory: 'Warm up thoroughly before heavy sets.',
  luteal: 'Steady, moderate effort.',
};

export const RAMP_UP_NOTE = 'Add 2–3 lighter ramp-up sets before your working sets.';

/** Menstrual days leave out plyometrics and cardio/conditioning (lower intensity). */
export function dropsHighImpact(phase: Phase | null): boolean {
  return phase === 'menstrual';
}

/** mulberry32: tiny seeded PRNG returning floats in [0, 1). */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** True when `iso` is a Monday (1970-01-01, day 0, was a Thursday). */
function isMonday(iso: string): boolean {
  return (((toDayNumber(iso) + 3) % 7) + 7) % 7 === 0;
}

function isExcludedForPhase(entry: CatalogEntry, phase: Phase | null): boolean {
  if (!dropsHighImpact(phase)) return false;
  return (
    entry.pattern === 'conditioning' ||
    entry.category === 'plyometrics' ||
    entry.category === 'cardio'
  );
}

type PickContext = {
  input: GenerateWeekInput;
  rng: () => number;
  /** Slug → times used this week. */
  used: Map<string, number>;
};

/**
 * Picks one entry for `pattern`. Candidates: what the equipment covers, not barred by the
 * phase, not already on this day, then level-filtered (filterForLevel). Then:
 * (a) no repeat this week while an unused option exists in the user's tier or the next tier
 *     down; once those are used up, unused lower-tier options, and only then repeats
 *     (least used first);
 * (b) the closest tier to the user's equipment wins (own tier, then dumbbells, then bodyweight);
 * (c) a seeded choice among the first few remaining ties, in catalog order.
 */
function pickEntry(
  pattern: MovementPattern,
  phase: Phase | null,
  dayUsed: ReadonlySet<string>,
  ctx: PickContext,
): CatalogEntry | null {
  const { input, rng, used } = ctx;
  const available = CORE_CATALOG[pattern].filter(
    (entry) =>
      tierAvailable(entry.tier, input.equipment) &&
      !isExcludedForPhase(entry, phase) &&
      !dayUsed.has(entry.slug),
  );
  const candidates = filterForLevel(available, input.level);
  if (candidates.length === 0) return null;

  const uses = (entry: CatalogEntry) => used.get(entry.slug) ?? 0;
  const distance = (entry: CatalogEntry) => tierDistance(entry.tier, input.equipment);
  const unused = candidates.filter((entry) => uses(entry) === 0);
  const unusedNear = unused.filter((entry) => distance(entry) <= 1);
  let pool: CatalogEntry[];
  if (unusedNear.length > 0) pool = unusedNear;
  else if (unused.length > 0) pool = unused;
  else {
    const minUse = Math.min(...candidates.map(uses));
    pool = candidates.filter((entry) => uses(entry) === minUse);
  }

  const bestDistance = Math.min(...pool.map(distance));
  const window = pool.filter((entry) => distance(entry) === bestDistance).slice(0, PICK_WINDOW);
  const chosen = window[Math.floor(rng() * window.length)];
  used.set(chosen.slug, uses(chosen) + 1);
  return chosen;
}

export type Prescription = {
  sets: number;
  low: number;
  high: number;
  unit: 'reps' | 's';
  rest: number;
};

/**
 * Compound-pattern lifts get the heavy scheme. Band variants are programmed like accessories:
 * band resistance is light, so higher reps and shorter rests suit them better.
 */
export function isCompoundEntry(entry: CatalogEntry): boolean {
  return COMPOUND_PATTERNS.includes(entry.pattern) && entry.equipment !== 'bands';
}

function prescribe(entry: CatalogEntry, input: GenerateWeekInput): Prescription {
  const { goal, level } = input;
  const { pattern } = entry;
  if (pattern === 'mobility') return { sets: 2, low: 30, high: 45, unit: 's', rest: 30 };
  const accessorySets = goal === 'lose' && level === 'beginner' ? 2 : 3;
  if (pattern === 'core_stability') {
    return { sets: accessorySets, low: 30, high: 45, unit: 's', rest: 60 };
  }
  if (isCompoundEntry(entry)) {
    return goal === 'lose'
      ? { sets: 3, low: 8, high: 12, unit: 'reps', rest: 120 }
      : { sets: level === 'intermediate' ? 4 : 3, low: 6, high: 10, unit: 'reps', rest: 120 };
  }
  return goal === 'lose'
    ? { sets: accessorySets, low: 12, high: 15, unit: 'reps', rest: 60 }
    : { sets: 3, low: 10, high: 15, unit: 'reps', rest: 90 };
}

/**
 * Cycle-phase adjustment of one prescription (SPEC §6): menstrual −1 set (never below 2, and
 * never more than planned), luteal accessories at the lower end of their rep range.
 * Used by the generated week and by premade programs.
 */
export function applyPhase(rx: Prescription, compound: boolean, phase: Phase | null): Prescription {
  if (phase === 'menstrual') return { ...rx, sets: Math.min(rx.sets, Math.max(2, rx.sets - 1)) };
  if (phase === 'luteal' && rx.unit === 'reps' && !compound) {
    // Accessories at the lower end of their range.
    return { ...rx, high: Math.min(rx.high, rx.low + 2) };
  }
  return rx;
}

/** "8–10", "5", "30–45 s", "45 s" or (whole minutes from 2) "10 min". */
export function formatReps(rx: Prescription): string {
  if (rx.unit === 's' && rx.low === rx.high && rx.low >= 120 && rx.low % 60 === 0) {
    return `${rx.low / 60} min`;
  }
  const range = rx.low === rx.high ? String(rx.low) : `${rx.low}–${rx.high}`;
  return rx.unit === 's' ? `${range} s` : range;
}

/** Day intensity by phase; `fallback` in no-cycle mode (and for a phase-less day). */
export function phaseIntensity(phase: Phase | null, fallback: Intensity): Intensity {
  switch (phase) {
    case 'menstrual':
      return 'light';
    case 'follicular':
    case 'ovulatory':
      return 'hard';
    case 'luteal':
      return 'moderate';
    default:
      return fallback;
  }
}

function intensityFor(phase: Phase | null, recovery: boolean, input: GenerateWeekInput): Intensity {
  if (recovery) return 'light';
  return phaseIntensity(
    phase,
    input.goal === 'gain' && input.level === 'intermediate' ? 'hard' : 'moderate',
  );
}

function finisherFor(
  phase: Phase | null,
  dayUsed: ReadonlySet<string>,
  ctx: PickContext,
): Finisher | undefined {
  const { goal } = ctx.input;
  if (phase === 'menstrual') {
    const entry = pickEntry('mobility', phase, dayUsed, ctx);
    return {
      kind: 'mobility',
      minutes: 10,
      note: 'Gentle mobility for hips, back and shoulders.',
      ...(entry ? { slug: entry.slug } : {}),
    };
  }
  if (phase === 'luteal' || goal === 'lose') {
    const entry = pickEntry('conditioning', phase, dayUsed, ctx);
    const minutes = phase === 'luteal' ? (goal === 'lose' ? 20 : 15) : 10;
    return {
      kind: 'steady_cardio',
      minutes,
      note:
        phase === 'luteal'
          ? 'Steady cardio at a conversational pace.'
          : 'Short conditioning finisher at a steady pace.',
      ...(entry ? { slug: entry.slug } : {}),
    };
  }
  return undefined;
}

function planDay(date: string, template: DayTemplate, ctx: PickContext): PlannedDay {
  const { input } = ctx;
  const phase = input.phaseFor ? input.phaseFor(date) : null;
  const recovery = template.recovery === true;
  const slots =
    input.level === 'beginner' ? template.slots.slice(0, BEGINNER_SLOTS) : template.slots;

  const dayUsed = new Set<string>();
  const exercises: PlannedExercise[] = [];
  const focus: string[] = [];
  let rampUpNoted = false;

  for (const pattern of slots) {
    const entry = pickEntry(pattern, phase, dayUsed, ctx);
    if (!entry) continue;
    dayUsed.add(entry.slug);
    const compound = isCompoundEntry(entry);
    const rx = applyPhase(prescribe(entry, input), compound, phase);
    const planned: PlannedExercise = {
      slug: entry.slug,
      sets: rx.sets,
      reps: formatReps(rx),
      restSeconds: rx.rest,
    };
    if (phase === 'ovulatory' && !rampUpNoted && compound) {
      planned.note = RAMP_UP_NOTE;
      rampUpNoted = true;
    }
    exercises.push(planned);
    for (const muscle of entry.primaryMuscles) {
      if (!focus.includes(muscle)) focus.push(muscle);
    }
  }

  const finisher = finisherFor(phase, dayUsed, ctx);
  const day: PlannedDay = {
    date,
    title: template.title,
    focus,
    intensity: intensityFor(phase, recovery, input),
    phase,
    exercises,
    tips: phase ? [PHASE_TIPS[phase]] : [],
  };
  if (finisher) day.finisher = finisher;
  return day;
}

/**
 * Plans one Monday–Sunday week. Throws RangeError when `weekStart` is not a valid Monday or
 * `daysPerWeek` is not an integer 0–7.
 */
export function generateWeek(input: GenerateWeekInput): WeekPlan {
  if (!isValidIsoDate(input.weekStart) || !isMonday(input.weekStart)) {
    throw new RangeError(`weekStart must be a Monday: ${input.weekStart}`);
  }
  if (!Number.isInteger(input.daysPerWeek) || input.daysPerWeek < 0 || input.daysPerWeek > 7) {
    throw new RangeError(`daysPerWeek must be an integer 0–7: ${input.daysPerWeek}`);
  }
  const split = SPLITS[input.daysPerWeek];
  const ctx: PickContext = { input, rng: createRng(input.seed), used: new Map() };

  const days = split.offsets.map((offset, i) =>
    planDay(addDays(input.weekStart, offset), split.templates[i], ctx),
  );
  const restDays: string[] = [];
  for (let offset = 0; offset < 7; offset++) {
    if (!split.offsets.includes(offset)) restDays.push(addDays(input.weekStart, offset));
  }
  return { weekStart: input.weekStart, days, restDays };
}
