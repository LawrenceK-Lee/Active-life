// Cycle statistics. Predictions built on these are estimates, not medical advice.
import { diffDays } from '@/domain/dates';

import type { CycleStats, Period } from './types';

export const DEFAULT_CYCLE_LENGTH = 28;
export const DEFAULT_PERIOD_LENGTH = 5;

const MIN_VALID_CYCLE = 15;
const MAX_VALID_CYCLE = 60;
const MIN_CYCLE = 21;
const MAX_CYCLE = 45;
const MIN_PERIOD = 2;
const MAX_PERIOD = 10;
const MAX_CYCLES_USED = 6;
const IRREGULAR_SD = 7;
/** A long cycle within this fraction of twice the user's usual length looks like a missed log. */
const MISSED_LOG_TOLERANCE = 0.15;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * A 46–60-day cycle is kept as a genuine long cycle, unless at least two other cycles exist and it
 * is roughly double their median (e.g. 58 days for a 28-day user): then a period was likely
 * not logged.
 */
function looksLikeMissedLog(length: number, others: readonly number[]): boolean {
  if (length <= MAX_CYCLE || others.length < 2) return false;
  const doubled = 2 * median(others);
  return Math.abs(length - doubled) <= doubled * MISSED_LOG_TOLERANCE;
}

/** Chronological cycle lengths that count towards the stats. */
export function validCycleLengths(periods: readonly Period[]): number[] {
  const starts = periods.map((p) => p.start).sort();
  const lengths: number[] = [];
  for (let i = 1; i < starts.length; i++) lengths.push(diffDays(starts[i], starts[i - 1]));
  const inRange = lengths.filter((l) => l >= MIN_VALID_CYCLE && l <= MAX_VALID_CYCLE);
  return inRange.filter(
    (length, i) => !looksLikeMissedLog(length, [...inRange.slice(0, i), ...inRange.slice(i + 1)]),
  );
}

function sampleSd(values: readonly number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function cycleStats(periods: readonly Period[]): CycleStats {
  const used = validCycleLengths(periods).slice(-MAX_CYCLES_USED);
  const sampleSize = used.length;

  let cycleLength = DEFAULT_CYCLE_LENGTH;
  if (sampleSize >= 2) {
    // Most recent cycle weighs 6, the one before 5, and so on.
    let weighted = 0;
    let totalWeight = 0;
    used.forEach((length, i) => {
      const weight = MAX_CYCLES_USED - (sampleSize - 1 - i);
      weighted += length * weight;
      totalWeight += weight;
    });
    cycleLength = clamp(Math.round(weighted / totalWeight), MIN_CYCLE, MAX_CYCLE);
  }

  const completed = periods.filter((p) => !p.ongoing);
  let periodLength = DEFAULT_PERIOD_LENGTH;
  if (completed.length > 0) {
    const total = completed.reduce((sum, p) => sum + diffDays(p.end, p.start) + 1, 0);
    periodLength = clamp(Math.round(total / completed.length), MIN_PERIOD, MAX_PERIOD);
  }

  const sd = sampleSd(used);
  const confidence = sampleSize < 2 ? 'learning' : sd > IRREGULAR_SD ? 'irregular' : 'regular';
  return { cycleLength, periodLength, sd, sampleSize, confidence };
}
