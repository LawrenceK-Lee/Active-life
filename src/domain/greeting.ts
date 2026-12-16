// Today header copy. Pure: the caller passes the local hour and date.
import { MONTH_NAMES } from './calendar';
import { toDayNumber } from './dates';

export type DayPart = 'Morning' | 'Afternoon' | 'Evening';

/** 05:00–11:59 Morning, 12:00–16:59 Afternoon, otherwise Evening (late night included). */
export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 12) return 'Morning';
  if (hour >= 12 && hour < 17) return 'Afternoon';
  return 'Evening';
}

/** "Morning, @lia" (or just "Morning" without a username). */
export function greeting(hour: number, username: string | null | undefined): string {
  const part = dayPart(hour);
  return username ? `${part}, @${username}` : part;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** `2026-12-17` → "Thursday 17 Dec". */
export function longDateLabel(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  const weekday = WEEKDAYS[(((toDayNumber(iso) + 3) % 7) + 7) % 7];
  return `${weekday} ${d} ${MONTH_NAMES[m - 1].slice(0, 3)}`;
}
