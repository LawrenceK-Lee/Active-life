// Calendar tab: month cells with workout/meal dots and (only with cycle tracking on) cycle tints,
// plus the day-detail copy. Pure: `today` and all data are passed in.
import { formatDayMonth, monthGrid, MONTH_NAMES, weekdayMondayFirst } from './calendar';
import { derivePeriods, type CalendarMark, type CycleDayInput } from './cycle';
import { diffDays } from './dates';

/** One `day_log` row for the signed-in user. */
export type DayLogEntry = {
  date: string;
  workoutCount: number;
  totalSets: number;
  workoutMinutes: number;
  planFinalised: boolean;
  /** Null unless every non-skipped item has a known kcal. */
  planKcal: number | null;
  cycleFlow: string | null;
};

/** Cell background: a logged period day, a predicted period day, or the fertile window. */
export type CycleTint = 'period' | 'predicted' | 'fertile';

export type CalendarDayCell = {
  date: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  workout: boolean;
  mealsFinalised: boolean;
  tint: CycleTint | null;
  /** e.g. "17 December, today, workout done, meals finalised". */
  accessibilityLabel: string;
};

const BLEEDING = new Set(['light', 'medium', 'heavy']);

const TINT_LABEL: Record<CycleTint, string> = {
  period: 'period',
  predicted: 'predicted period',
  fertile: 'fertile window',
};

/** Period > predicted period > fertile window. */
export function tintFor(mark: CalendarMark | undefined): CycleTint | null {
  if (!mark) return null;
  if (mark.logged && BLEEDING.has(mark.logged)) return 'period';
  if (mark.predictedPeriod) return 'predicted';
  if (mark.fertile) return 'fertile';
  return null;
}

/** `2026-12-17` → "17 December". */
export function longDayMonth(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTH_NAMES[m - 1]}`;
}

/**
 * Weeks of cells for the month. `cycleMarks` is null when cycle tracking is off: then no cell gets
 * a tint, whatever the log holds.
 */
export function buildMonthCells({
  year,
  month,
  today,
  log,
  cycleMarks,
}: {
  year: number;
  month: number;
  today: string;
  log: readonly DayLogEntry[];
  cycleMarks: Readonly<Record<string, CalendarMark>> | null;
}): CalendarDayCell[][] {
  const byDate = new Map(log.map((e) => [e.date, e]));
  return monthGrid(year, month).map((week) =>
    week.map(({ date, inMonth }) => {
      const entry = byDate.get(date);
      const workout = (entry?.workoutCount ?? 0) > 0;
      const mealsFinalised = !!entry?.planFinalised;
      const tint = cycleMarks ? tintFor(cycleMarks[date]) : null;
      const isToday = date === today;
      const accessibilityLabel = [
        longDayMonth(date),
        isToday ? 'today' : null,
        workout ? 'workout done' : null,
        mealsFinalised ? 'meals finalised' : null,
        tint ? TINT_LABEL[tint] : null,
      ]
        .filter(Boolean)
        .join(', ');
      return {
        date,
        day: Number(date.slice(8)),
        inMonth,
        isToday,
        workout,
        mealsFinalised,
        tint,
        accessibilityLabel,
      };
    }),
  );
}

/** "December", or "December 2027" outside the current year. */
export function monthTitle(year: number, month: number, today: string): string {
  const name = MONTH_NAMES[month - 1];
  return year === Number(today.slice(0, 4)) ? name : `${name} ${year}`;
}

const thousands = (n: number) =>
  Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** "Upper body · 48 min · 14 sets"; a session under a minute with sets reads "<1 min". */
export function workoutLine(title: string, minutes: number, sets: number): string {
  const time = minutes === 0 && sets > 0 ? '<1 min' : `${minutes} min`;
  return `${title} · ${time} · ${sets} ${sets === 1 ? 'set' : 'sets'}`;
}

/** "Meals finalised · 1,980 kcal · P 118 g" (or "Meals planned …" before finalising). */
export function mealsLine(
  finalised: boolean,
  kcal: number | null,
  proteinG: number | null,
): string {
  return [
    finalised ? 'Meals finalised' : 'Meals planned',
    kcal != null ? `${thousands(kcal)} kcal` : null,
    proteinG != null ? `P ${Math.round(proteinG)} g` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Cycle day (1 = period start) of a past or present `date`, from the latest logged period that
 * started on or before it. Null for future dates or before the first period.
 */
export function cycleDayOn(
  days: readonly CycleDayInput[],
  date: string,
  today: string,
): number | null {
  if (date > today) return null;
  const starts = derivePeriods(days, today)
    .map((p) => p.start)
    .filter((s) => s <= date);
  const start = starts[starts.length - 1];
  return start ? diffDays(date, start) + 1 : null;
}

/** "Luteal · day 26 · medium flow · cramps, tired" (parts left out when unknown). */
export function cycleLine({
  phaseLabel,
  cycleDay,
  flow,
  extras,
}: {
  phaseLabel: string | null;
  cycleDay: number | null;
  flow: string | null;
  extras: readonly string[];
}): string | null {
  const parts = [
    phaseLabel,
    cycleDay != null ? `day ${cycleDay}` : null,
    flow && flow !== 'none' ? (flow === 'spotting' ? 'spotting' : `${flow} flow`) : null,
    extras.length > 0 ? extras.join(', ') : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** "Fri 12 Dec". */
export function shortDayHeading(iso: string): string {
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return `${names[weekdayMondayFirst(iso)]} ${formatDayMonth(iso)}`;
}
