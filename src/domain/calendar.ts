// Month grid for calendar views. Pure: dates are ISO `YYYY-MM-DD` strings, weeks start Monday.
import { fromDayNumber, toDayNumber } from './dates';

export type MonthCell = { date: string; inMonth: boolean };

const pad = (n: number) => String(n).padStart(2, '0');

/** First day of the month, `YYYY-MM-01`. `month` is 1–12. */
export function monthStart(year: number, month: number): string {
  return `${String(year).padStart(4, '0')}-${pad(month)}-01`;
}

/** `{ year, month }` shifted by `delta` months (month is 1–12). */
export function shiftMonth(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** Number of days in the month. */
export function daysInMonth(year: number, month: number): number {
  const next = shiftMonth(year, month, 1);
  return toDayNumber(monthStart(next.year, next.month)) - toDayNumber(monthStart(year, month));
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayMondayFirst(iso: string): number {
  // 1970-01-01 was a Thursday (index 3 with Monday = 0).
  return (((toDayNumber(iso) + 3) % 7) + 7) % 7;
}

/**
 * Weeks (rows of 7, Monday first) covering the whole month, padded with the neighbouring months'
 * days. Returns 4–6 rows.
 */
export function monthGrid(year: number, month: number): MonthCell[][] {
  const first = monthStart(year, month);
  const firstN = toDayNumber(first);
  const lastN = firstN + daysInMonth(year, month) - 1;
  const gridStart = firstN - weekdayMondayFirst(first);
  const gridEnd = lastN + (6 - weekdayMondayFirst(fromDayNumber(lastN)));
  const weeks: MonthCell[][] = [];
  for (let d = gridStart; d <= gridEnd; d += 7) {
    const week: MonthCell[] = [];
    for (let i = 0; i < 7; i++) {
      const n = d + i;
      week.push({ date: fromDayNumber(n), inMonth: n >= firstN && n <= lastN });
    }
    weeks.push(week);
  }
  return weeks;
}

/** First and last date shown by `monthGrid` (for range queries such as calendar marks). */
export function monthGridRange(year: number, month: number): [string, string] {
  const weeks = monthGrid(year, month);
  const last = weeks[weeks.length - 1];
  return [weeks[0][0].date, last[last.length - 1].date];
}

export const WEEKDAY_LABELS_MON_FIRST = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTH_SHORT = MONTH_NAMES.map((m) => m.slice(0, 3));

/** `2026-01-13` → `13 Jan`. */
export function formatDayMonth(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTH_SHORT[m - 1]}`;
}
