import { addDays, toDayNumber } from '@/domain/dates';
import type { Slot } from '@/domain/nutrition';

export const SLOT_LABEL: Record<Slot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
};

/** Display order of the planner rows (mockup 7). */
export const DISPLAY_SLOTS: readonly Slot[] = ['breakfast', 'lunch', 'dinner', 'snack'];

const WEEKDAY_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
const WEEKDAY_LONG = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Monday = 0 … Sunday = 6 (1970-01-01 was a Thursday). */
export function weekdayIndex(iso: string): number {
  return (((toDayNumber(iso) + 3) % 7) + 7) % 7;
}

export function weekDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

export const weekdayShort = (iso: string) => WEEKDAY_SHORT[weekdayIndex(iso)];

/** e.g. "Wed 16 Dec". */
export function dayLabel(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${WEEKDAY_LONG[weekdayIndex(iso)]} ${d} ${MONTHS[m - 1]}`;
}

export const dayOfMonth = (iso: string) => Number(iso.slice(8, 10));

/** Thousands separator, whole numbers ("1,240"). */
export function formatInt(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatServings(n: number): string {
  const v = Math.round(n * 100) / 100;
  return `${v} serving${v === 1 ? '' : 's'}`;
}
