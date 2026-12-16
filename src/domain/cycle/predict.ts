// Cycle predictions, phases and calendar marks.
// Predictions are estimates from logged history, not medical or contraceptive advice.
import { fromDayNumber, toDayNumber } from '@/domain/dates';

import { normalizeDays, periodsFromEntries, type DayEntry, type DayPeriod } from './periods';
import { cycleStats } from './stats';
import type { CalendarMark, CycleSnapshot, CycleStats, CycleDayInput, Flow, Phase } from './types';

/** Days between ovulation and the next period. */
const LUTEAL_LENGTH = 14;
/** Future dates are projected for the current cycle plus this many cycles; null beyond. */
const MAX_PROJECTED_CYCLES = 3;

type Model = {
  todayN: number;
  entries: DayEntry[];
  periods: DayPeriod[];
  stats: CycleStats;
  /** Latest period start (cycle day 1); null when there is no period. */
  start: number | null;
  /** Last menstrual day of the current cycle (extended to periodLength while ongoing). */
  effectiveEnd: number;
  nextStart: number;
  windowHalf: number;
  isLate: boolean;
};

function windowHalfWidth(stats: CycleStats): number {
  if (stats.confidence === 'regular') return 2;
  if (stats.confidence === 'irregular') return Math.max(3, Math.round(stats.sd));
  return 3;
}

function buildModel(days: readonly CycleDayInput[], today: string): Model {
  const todayN = toDayNumber(today);
  const entries = normalizeDays(days, todayN);
  const periods = periodsFromEntries(entries, todayN);
  const stats = cycleStats(
    periods.map((p) => ({
      start: fromDayNumber(p.start),
      end: fromDayNumber(p.end),
      ongoing: p.ongoing,
    })),
  );
  const latest = periods[periods.length - 1];
  if (!latest) {
    return {
      todayN,
      entries,
      periods,
      stats,
      start: null,
      effectiveEnd: 0,
      nextStart: 0,
      windowHalf: 0,
      isLate: false,
    };
  }

  // While a period is ongoing and no 'none' day has been logged after it, its end is not known
  // yet: assume it lasts the predicted period length.
  const endLogged = entries.some((e) => e.flow === 'none' && e.day > latest.end);
  const effectiveEnd =
    latest.ongoing && !endLogged
      ? Math.max(latest.end, latest.start + stats.periodLength - 1)
      : latest.end;
  const nextStart = latest.start + stats.cycleLength;
  const windowHalf = windowHalfWidth(stats);
  return {
    todayN,
    entries,
    periods,
    stats,
    start: latest.start,
    effectiveEnd,
    nextStart,
    windowHalf,
    isLate: todayN > nextStart + windowHalf,
  };
}

/** Phase of day `d` (on or after its cycle's start) given the period end and the next start. */
function phaseInCycle(d: number, periodEnd: number, next: number): Phase {
  if (d <= periodEnd) return 'menstrual'; // The period wins over everything else.
  const ovulation = next - LUTEAL_LENGTH;
  if (d >= ovulation - 1 && d <= ovulation + 1) return 'ovulatory';
  if (d <= ovulation - 2) return 'follicular';
  return 'luteal';
}

/** Projected cycle index for a future day: 0 = current cycle, 1..3 = projected, else null. */
function projectedCycleIndex(model: Model, d: number): number | null {
  if (model.start === null || model.isLate) return null;
  const k = Math.floor((d - model.start) / model.stats.cycleLength);
  return k >= 0 && k <= MAX_PROJECTED_CYCLES ? k : null;
}

function projectedPhase(model: Model, d: number, k: number): Phase {
  const { cycleLength, periodLength } = model.stats;
  const start = (model.start as number) + k * cycleLength;
  const periodEnd = k === 0 ? model.effectiveEnd : start + periodLength - 1;
  return phaseInCycle(d, periodEnd, start + cycleLength);
}

function phaseAt(model: Model, d: number): Phase | null {
  const { periods, start } = model;
  if (start === null || d < periods[0].start) return null;

  if (d < start) {
    // Logged history: use the real periods around the date.
    let i = periods.length - 1;
    while (periods[i].start > d) i--;
    return phaseInCycle(d, periods[i].end, periods[i + 1].start);
  }

  if (d <= model.todayN) {
    // Current cycle up to today. Past the expected start with no new period it stays luteal.
    return phaseInCycle(d, model.effectiveEnd, model.nextStart);
  }

  const k = projectedCycleIndex(model, d);
  return k === null ? null : projectedPhase(model, d, k);
}

function snapshotFrom(model: Model): CycleSnapshot {
  const { stats, start, todayN } = model;
  if (start === null) {
    return {
      status: 'no-data',
      cycleDay: null,
      phase: null,
      nextPeriodStart: null,
      nextPeriodWindow: null,
      ovulationDate: null,
      fertileWindow: null,
      daysUntilNextPeriod: null,
      isLate: false,
      daysLate: 0,
      stats,
    };
  }
  const { nextStart, windowHalf, isLate } = model;
  const ovulation = nextStart - LUTEAL_LENGTH;
  return {
    status: stats.confidence,
    cycleDay: todayN - start + 1,
    phase: phaseAt(model, todayN),
    nextPeriodStart: fromDayNumber(nextStart),
    nextPeriodWindow: [
      fromDayNumber(nextStart - windowHalf),
      fromDayNumber(nextStart + windowHalf),
    ],
    ovulationDate: fromDayNumber(ovulation),
    fertileWindow: [fromDayNumber(ovulation - 5), fromDayNumber(ovulation + 1)],
    daysUntilNextPeriod: nextStart - todayN,
    isLate,
    daysLate: isLate ? todayN - nextStart : 0,
    stats,
  };
}

/** Where the cycle stands on `today`. */
export function predict(days: readonly CycleDayInput[], today: string): CycleSnapshot {
  return snapshotFrom(buildModel(days, today));
}

/**
 * Phase on `date`, as seen on `today`. Past dates use the real logged periods around them; future
 * dates use projected cycles (current + 3), returning null beyond that, before the first logged
 * period, or for any future date while the period is late.
 */
export function phaseOn(days: readonly CycleDayInput[], date: string, today: string): Phase | null {
  return phaseAt(buildModel(days, today), toDayNumber(date));
}

/**
 * Marks for every date from `from` to `to` (inclusive). `logged` and `phase` cover past and
 * future; `predictedPeriod`, `fertile` and `ovulation` are projections, only for dates after today.
 */
export function calendarMarks(
  days: readonly CycleDayInput[],
  from: string,
  to: string,
  today: string,
): Record<string, CalendarMark> {
  const model = buildModel(days, today);
  const logged = new Map<number, Flow>(model.entries.map((e) => [e.day, e.flow]));
  const marks: Record<string, CalendarMark> = {};
  const last = toDayNumber(to);

  for (let d = toDayNumber(from); d <= last; d++) {
    const mark: CalendarMark = {};
    const flow = logged.get(d);
    if (flow !== undefined) mark.logged = flow;
    const phase = phaseAt(model, d);
    if (phase !== null) mark.phase = phase;

    const k = d > model.todayN ? projectedCycleIndex(model, d) : null;
    if (k !== null) {
      if (phase === 'menstrual') mark.predictedPeriod = true;
      const ovulation = (model.start as number) + (k + 1) * model.stats.cycleLength - LUTEAL_LENGTH;
      if (d >= ovulation - 5 && d <= ovulation + 1) mark.fertile = true;
      if (d === ovulation) mark.ovulation = true;
    }
    marks[fromDayNumber(d)] = mark;
  }
  return marks;
}
