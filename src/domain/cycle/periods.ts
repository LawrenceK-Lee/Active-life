// Turns logged flow days into periods. Predictions built on these are estimates, not medical advice.
import { fromDayNumber, isValidIsoDate, toDayNumber } from '@/domain/dates';

import type { CycleDayInput, Flow, Period } from './types';

/** Up to this many unlogged/non-bleeding days between bleeding days still count as one period. */
export const MAX_GAP_DAYS = 2;

const BLEEDING: ReadonlySet<Flow> = new Set<Flow>(['light', 'medium', 'heavy']);

export const isBleeding = (flow: Flow): boolean => BLEEDING.has(flow);

export type DayEntry = { day: number; flow: Flow };
export type DayPeriod = { start: number; end: number; ongoing: boolean };

/**
 * Sorted, de-duplicated entries (the last entry for a date wins). Invalid dates are skipped,
 * and so are dates after `todayN` when it is given.
 */
export function normalizeDays(days: readonly CycleDayInput[], todayN?: number): DayEntry[] {
  const byDay = new Map<number, Flow>();
  for (const { date, flow } of days) {
    if (!isValidIsoDate(date)) continue;
    const day = toDayNumber(date);
    if (todayN !== undefined && day > todayN) continue;
    byDay.set(day, flow);
  }
  return [...byDay.entries()].map(([day, flow]) => ({ day, flow })).sort((a, b) => a.day - b.day);
}

/**
 * Periods as day numbers. A bleeding day starts a period unless it is within the gap rule of the
 * current one; spotting only extends the current period forward (it never starts one).
 */
export function periodsFromEntries(entries: readonly DayEntry[], todayN?: number): DayPeriod[] {
  const periods: DayPeriod[] = [];
  let current: DayPeriod | null = null;
  for (const { day, flow } of entries) {
    if (flow === 'none') continue;
    const joins = current !== null && day - current.end <= MAX_GAP_DAYS + 1;
    if (joins && current) {
      current.end = day;
    } else if (isBleeding(flow)) {
      current = { start: day, end: day, ongoing: false };
      periods.push(current);
    }
    // Spotting that does not join a period is ignored.
  }
  const last = periods[periods.length - 1];
  if (last && todayN !== undefined) last.ongoing = last.end >= todayN - 1;
  return periods;
}

/**
 * Derive periods (sorted by start) from logged days.
 *
 * Pass `today` to ignore future-dated entries and to mark the latest period `ongoing` when its last
 * day is today or yesterday. Without `today`, nothing is filtered and no period is ongoing.
 */
export function derivePeriods(days: readonly CycleDayInput[], today?: string): Period[] {
  const todayN = today === undefined ? undefined : toDayNumber(today);
  return periodsFromEntries(normalizeDays(days, todayN), todayN).map((p) => ({
    start: fromDayNumber(p.start),
    end: fromDayNumber(p.end),
    ongoing: p.ongoing,
  }));
}
