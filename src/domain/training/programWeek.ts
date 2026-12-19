// A week of a premade program on its own weekday schedule. Pure and deterministic.
// Cycle-phase adjustments reuse the generator's helpers (split.ts), so programs and generated
// weeks follow the same rules.
import type { Phase } from '@/domain/cycle';
import { addDays, isValidIsoDate, toDayNumber } from '@/domain/dates';

import { catalogEntry } from './catalog';
import type { Program, ProgramExercise } from './programs';
import {
  PHASE_TIPS,
  generateWeek,
  RAMP_UP_NOTE,
  applyPhase,
  dropsHighImpact,
  formatReps,
  isCompoundEntry,
  phaseIntensity,
  trainingOffsets,
  type Prescription,
} from './split';
import type { GenerateWeekInput, PlannedDay, PlannedExercise, WeekPlan } from './types';

export type ProgramWeekInput = {
  program: Program;
  /** A Monday. */
  weekStart: string;
  /** When the program was started (`YYYY-MM-DD`); its week starts at program day 1. */
  startedOn: string | null;
  phaseFor: ((date: string) => Phase | null) | null;
};

const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/**
 * Weekday offsets (0 = Monday) a program trains on: its own days/week spread with the
 * generator's pattern (2 → Mon/Thu, 3 → Mon/Wed/Fri, 4 → Mon/Tue/Thu/Fri, 6 → Mon–Sat). The
 * user's training-days setting does not apply while a program is active.
 */
export function programOffsets(program: Program): number[] {
  return trainingOffsets(program.daysPerWeek);
}

/** Short weekday names of the program's schedule, e.g. ['Mon', 'Wed', 'Fri']. */
export function programWeekdays(program: Program): string[] {
  return programOffsets(program).map((offset) => WEEKDAY_NAMES[offset]);
}

function mondayIndex(iso: string): number {
  const dn = toDayNumber(iso);
  return dn - ((((dn + 3) % 7) + 7) % 7);
}

/** Whole weeks from the start week to `weekStart` (0 for the start week, never negative). */
export function programWeekIndex(weekStart: string, startedOn: string | null): number {
  if (!startedOn || !isValidIsoDate(startedOn)) return 0;
  return Math.max(0, Math.floor((mondayIndex(weekStart) - mondayIndex(startedOn)) / 7));
}

function isCompound(exercise: ProgramExercise): boolean {
  const entry = catalogEntry(exercise.slug);
  return entry ? isCompoundEntry(entry) : exercise.compound === true;
}

function prescription(exercise: ProgramExercise): Prescription {
  if (exercise.seconds !== undefined) {
    const s = exercise.seconds;
    return { sets: exercise.sets, low: s, high: s, unit: 's', rest: exercise.restSeconds };
  }
  const reps = exercise.reps ?? 10;
  const [low, high] = typeof reps === 'number' ? [reps, reps] : reps;
  return { sets: exercise.sets, low, high, unit: 'reps', rest: exercise.restSeconds };
}

/** "3 × 8–12", "5 × 5" or "1 × 60 s", for program listings. */
export function programTargetLabel(exercise: ProgramExercise): string {
  return `${exercise.sets} × ${formatReps(prescription(exercise))}`;
}

function planDay(
  program: Program,
  dayIndex: number,
  date: string,
  phase: Phase | null,
): PlannedDay {
  const day = program.days[dayIndex];
  const kept = day.exercises.filter((e) => !(dropsHighImpact(phase) && e.highImpact));
  const source = kept.length > 0 ? kept : day.exercises;
  let rampUpNoted = false;
  const exercises: PlannedExercise[] = source.map((exercise) => {
    const compound = isCompound(exercise);
    const rx = applyPhase(prescription(exercise), compound, phase);
    const planned: PlannedExercise = {
      slug: exercise.slug,
      sets: rx.sets,
      reps: formatReps(rx),
      restSeconds: rx.rest,
    };
    if (exercise.seconds !== undefined) planned.targetSeconds = exercise.seconds;
    const notes = exercise.note ? [exercise.note] : [];
    if (phase === 'ovulatory' && !rampUpNoted && compound) {
      notes.push(RAMP_UP_NOTE);
      rampUpNoted = true;
    }
    if (notes.length > 0) planned.note = notes.join(' ');
    return planned;
  });
  const focus: string[] = [];
  for (const exercise of source) {
    for (const muscle of catalogEntry(exercise.slug)?.primaryMuscles ?? []) {
      if (!focus.includes(muscle)) focus.push(muscle);
    }
  }
  return {
    date,
    title: day.title,
    focus,
    // Gentle programs stay light whatever the phase.
    intensity: program.intensity === 'light' ? 'light' : phaseIntensity(phase, program.intensity),
    phase,
    exercises,
    tips: phase ? [PHASE_TIPS[phase]] : [],
  };
}

/**
 * The program's days on its own schedule (`programOffsets`), in order, cycling through the
 * program from its start week: a 3-day/week program with 2 workouts goes A B A, B A B, …
 * Throws RangeError for an invalid `weekStart`.
 */
export function programWeek(input: ProgramWeekInput): WeekPlan {
  const { program, weekStart } = input;
  if (!isValidIsoDate(weekStart) || mondayIndex(weekStart) !== toDayNumber(weekStart)) {
    throw new RangeError(`weekStart must be a Monday: ${weekStart}`);
  }
  const offsets = programOffsets(program);
  const week = programWeekIndex(weekStart, input.startedOn);
  const days = offsets.map((offset, i) => {
    const date = addDays(weekStart, offset);
    const phase = input.phaseFor ? input.phaseFor(date) : null;
    const dayIndex = (week * offsets.length + i) % program.days.length;
    return planDay(program, dayIndex, date, phase);
  });
  const restDays: string[] = [];
  for (let offset = 0; offset < 7; offset++) {
    if (!offsets.includes(offset)) restDays.push(addDays(weekStart, offset));
  }
  return { weekStart, days, restDays, program: { id: program.id, name: program.name } };
}

export type PlanWeekInput = GenerateWeekInput & {
  /** The active program, or null for the generated plan. */
  program: Program | null;
  /** When the program was started (`YYYY-MM-DD`). */
  startedOn: string | null;
};

/**
 * The week's plan: the active program's schedule from the week it was started, otherwise the
 * generated plan on the user's own training days (also for weeks before the program started).
 */
export function planWeek(input: PlanWeekInput): WeekPlan {
  const { program, startedOn, ...generate } = input;
  const started =
    startedOn && isValidIsoDate(startedOn) ? mondayIndex(startedOn) : Number.NEGATIVE_INFINITY;
  if (program && isValidIsoDate(generate.weekStart) && toDayNumber(generate.weekStart) >= started) {
    return programWeek({
      program,
      weekStart: generate.weekStart,
      startedOn,
      phaseFor: generate.phaseFor,
    });
  }
  return generateWeek(generate);
}
