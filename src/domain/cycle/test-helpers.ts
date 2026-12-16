// Test-only builders for cycle-day input.
import { addDays } from '@/domain/dates';

import type { CycleDayInput, Flow } from './types';

/** `length` consecutive days of `flow` from `start`. */
export const run = (start: string, length: number, flow: Flow = 'medium'): CycleDayInput[] =>
  Array.from({ length }, (_, i) => ({ date: addDays(start, i), flow }));

/** One `periodLength`-day period at each start date. */
export const history = (starts: readonly string[], periodLength = 5): CycleDayInput[] =>
  starts.flatMap((start) => run(start, periodLength));

/** Seven 5-day periods 28 days apart: six regular 28-day cycles, latest starting 2026-06-22. */
export const SIX_REGULAR_STARTS = [
  '2026-01-05',
  '2026-02-02',
  '2026-03-02',
  '2026-03-30',
  '2026-04-27',
  '2026-05-25',
  '2026-06-22',
] as const;
