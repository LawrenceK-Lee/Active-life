import { addDays } from '@/domain/dates';
import { cycleStats, type Period } from '@/domain/cycle';

/** Completed 5-day periods whose consecutive starts are `lengths` days apart. */
function periodsWithCycles(first: string, lengths: readonly number[], periodLength = 5): Period[] {
  const starts = [first];
  for (const length of lengths) starts.push(addDays(starts[starts.length - 1], length));
  return starts.map((start) => ({ start, end: addDays(start, periodLength - 1), ongoing: false }));
}

describe('cycleStats', () => {
  it('uses the defaults with no periods', () => {
    expect(cycleStats([])).toEqual({
      cycleLength: 28,
      periodLength: 5,
      sd: 0,
      sampleSize: 0,
      confidence: 'learning',
    });
  });

  it('is learning with a single period, using its length but the default cycle', () => {
    const stats = cycleStats([{ start: '2026-03-01', end: '2026-03-06', ongoing: false }]);
    expect(stats).toEqual({
      cycleLength: 28,
      periodLength: 6,
      sd: 0,
      sampleSize: 0,
      confidence: 'learning',
    });
  });

  it('stays learning (with default 28) after one cycle', () => {
    const stats = cycleStats(periodsWithCycles('2026-01-01', [35]));
    expect(stats).toMatchObject({ cycleLength: 28, sampleSize: 1, confidence: 'learning' });
  });

  it('weights two cycles of 28 and 30 (6 and 5, most recent heaviest)', () => {
    // 2026-01-01 → 01-29 (28) → 02-28 (30): (28×5 + 30×6) / 11 = 29.09 → 29
    const periods = periodsWithCycles('2026-01-01', [28, 30]);
    expect(periods.map((p) => p.start)).toEqual(['2026-01-01', '2026-01-29', '2026-02-28']);
    const stats = cycleStats(periods);
    expect(stats.cycleLength).toBe(29);
    expect(stats.sd).toBeCloseTo(Math.SQRT2, 6);
    expect(stats.sampleSize).toBe(2);
    expect(stats.confidence).toBe('regular');
  });

  it('weights recent cycles more heavily than older ones', () => {
    // (26×(1+2+3+4+5) + 36×6) / 21 = 28.86 → 29, while the plain mean is 27.7
    expect(cycleStats(periodsWithCycles('2026-01-01', [26, 26, 26, 26, 26, 36])).cycleLength).toBe(
      29,
    );
    // (36×1 + 26×(2+…+6)) / 21 = 26.48 → 26
    expect(cycleStats(periodsWithCycles('2026-01-01', [36, 26, 26, 26, 26, 26])).cycleLength).toBe(
      26,
    );
  });

  it('handles six regular cycles', () => {
    expect(cycleStats(periodsWithCycles('2026-01-05', [28, 28, 28, 28, 28, 28]))).toEqual({
      cycleLength: 28,
      periodLength: 5,
      sd: 0,
      sampleSize: 6,
      confidence: 'regular',
    });
  });

  it('uses only the last 6 valid cycles', () => {
    const stats = cycleStats(periodsWithCycles('2026-01-01', [44, 28, 28, 28, 28, 28, 28]));
    expect(stats).toMatchObject({ cycleLength: 28, sd: 0, sampleSize: 6 });
  });

  it('marks cycles with sd > 7 as irregular', () => {
    // sd of 22, 38, 24, 40 = 9.31; weighted (22×3 + 38×4 + 24×5 + 40×6) / 18 = 32.1 → 32
    const stats = cycleStats(periodsWithCycles('2026-01-01', [22, 38, 24, 40]));
    expect(stats.sd).toBeCloseTo(9.31, 2);
    expect(stats).toMatchObject({ cycleLength: 32, sampleSize: 4, confidence: 'irregular' });
  });

  it('excludes cycles shorter than 15 or longer than 60 days', () => {
    expect(cycleStats(periodsWithCycles('2026-01-01', [28, 10, 30]))).toMatchObject({
      sampleSize: 2,
      cycleLength: 29,
    });
    expect(cycleStats(periodsWithCycles('2026-01-01', [28, 70, 30]))).toMatchObject({
      sampleSize: 2,
      cycleLength: 29,
    });
  });

  it('excludes a missed month (58 days among 28-day cycles)', () => {
    const stats = cycleStats(periodsWithCycles('2026-01-01', [28, 28, 58, 28]));
    expect(stats).toEqual({
      cycleLength: 28,
      periodLength: 5,
      sd: 0,
      sampleSize: 3,
      confidence: 'regular',
    });
  });

  it('keeps genuinely long cycles (46–60) that are not about double the usual length', () => {
    // 50 vs others' median 32.5 (doubled 65): kept. (30×4 + 50×5 + 35×6) / 15 = 38.7 → 39
    const stats = cycleStats(periodsWithCycles('2026-01-01', [30, 50, 35]));
    expect(stats).toMatchObject({ cycleLength: 39, sampleSize: 3, confidence: 'irregular' });
  });

  it('clamps the cycle length to 21–45', () => {
    expect(cycleStats(periodsWithCycles('2026-01-01', [50, 55, 52])).cycleLength).toBe(45);
    expect(cycleStats(periodsWithCycles('2026-01-01', [16, 17, 16])).cycleLength).toBe(21);
  });

  it('averages completed periods only and clamps to 2–10', () => {
    const periods: Period[] = [
      { start: '2026-01-01', end: '2026-01-04', ongoing: false }, // 4
      { start: '2026-01-29', end: '2026-02-03', ongoing: false }, // 6
      { start: '2026-02-26', end: '2026-02-26', ongoing: true }, // ongoing: ignored
    ];
    expect(cycleStats(periods).periodLength).toBe(5);
    expect(
      cycleStats([{ start: '2026-01-01', end: '2026-01-01', ongoing: false }]).periodLength,
    ).toBe(2);
    expect(
      cycleStats([{ start: '2026-01-01', end: '2026-01-14', ongoing: false }]).periodLength,
    ).toBe(10);
  });

  it('accepts periods in any order', () => {
    const periods = periodsWithCycles('2026-01-01', [28, 30]).reverse();
    expect(cycleStats(periods).cycleLength).toBe(29);
  });
});
