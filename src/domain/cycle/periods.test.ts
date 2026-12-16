import { derivePeriods } from '@/domain/cycle';

import { run } from './test-helpers';

describe('derivePeriods', () => {
  it('returns no periods for no data', () => {
    expect(derivePeriods([])).toEqual([]);
  });

  it('turns a run of bleeding days into one period', () => {
    expect(derivePeriods(run('2026-03-01', 5))).toEqual([
      { start: '2026-03-01', end: '2026-03-05', ongoing: false },
    ]);
  });

  it('merges bleeding days separated by a gap of up to 2 days', () => {
    const days = [
      { date: '2026-03-01', flow: 'heavy' as const },
      { date: '2026-03-02', flow: 'medium' as const },
      // 03-03 and 03-04 not logged
      { date: '2026-03-05', flow: 'light' as const },
    ];
    expect(derivePeriods(days)).toEqual([
      { start: '2026-03-01', end: '2026-03-05', ongoing: false },
    ]);
  });

  it('splits bleeding days separated by a gap of 3 days', () => {
    const days = [
      { date: '2026-03-01', flow: 'heavy' as const },
      { date: '2026-03-05', flow: 'light' as const },
    ];
    expect(derivePeriods(days)).toEqual([
      { start: '2026-03-01', end: '2026-03-01', ongoing: false },
      { start: '2026-03-05', end: '2026-03-05', ongoing: false },
    ]);
  });

  it('still merges when a "none" day is logged inside the gap', () => {
    const days = [
      { date: '2026-03-01', flow: 'heavy' as const },
      { date: '2026-03-02', flow: 'none' as const },
      { date: '2026-03-03', flow: 'light' as const },
    ];
    expect(derivePeriods(days)).toEqual([
      { start: '2026-03-01', end: '2026-03-03', ongoing: false },
    ]);
  });

  it('ignores spotting-only days', () => {
    expect(derivePeriods(run('2026-03-10', 3, 'spotting'))).toEqual([]);
  });

  it('extends a period with trailing spotting within the gap rule, chained day by day', () => {
    const days = [
      ...run('2026-03-01', 4, 'medium'),
      { date: '2026-03-05', flow: 'spotting' as const },
      { date: '2026-03-07', flow: 'spotting' as const }, // gap of 1 after 03-05
      { date: '2026-03-11', flow: 'spotting' as const }, // gap of 3: not part of the period
    ];
    expect(derivePeriods(days)).toEqual([
      { start: '2026-03-01', end: '2026-03-07', ongoing: false },
    ]);
  });

  it('does not move the start back for spotting before the first bleeding day', () => {
    const days = [...run('2026-02-27', 2, 'spotting'), ...run('2026-03-01', 3, 'heavy')];
    expect(derivePeriods(days)).toEqual([
      { start: '2026-03-01', end: '2026-03-03', ongoing: false },
    ]);
  });

  it('marks the latest period ongoing when its last day is today or yesterday', () => {
    const days = run('2026-03-01', 3);
    expect(derivePeriods(days, '2026-03-03')[0].ongoing).toBe(true);
    expect(derivePeriods(days, '2026-03-04')[0].ongoing).toBe(true);
    expect(derivePeriods(days, '2026-03-05')[0].ongoing).toBe(false);
  });

  it('only the latest period can be ongoing', () => {
    const days = [...run('2026-02-01', 5), ...run('2026-03-01', 2)];
    expect(derivePeriods(days, '2026-03-02').map((p) => p.ongoing)).toEqual([false, true]);
  });

  it('handles unsorted input, duplicates (last wins) and future dates', () => {
    const days = [
      { date: '2026-03-03', flow: 'medium' as const },
      { date: '2026-02-10', flow: 'heavy' as const },
      { date: '2026-03-01', flow: 'heavy' as const },
      { date: '2026-03-02', flow: 'light' as const },
      { date: '2026-02-10', flow: 'none' as const }, // overrides the heavy entry above
      { date: '2026-03-20', flow: 'heavy' as const }, // after today: ignored
      { date: '2026-02-30', flow: 'heavy' as const }, // not a real date: ignored
    ];
    expect(derivePeriods(days, '2026-03-10')).toEqual([
      { start: '2026-03-01', end: '2026-03-03', ongoing: false },
    ]);
  });

  it('keeps a period that crosses the year boundary together', () => {
    const days = run('2026-12-30', 4);
    expect(derivePeriods(days)).toEqual([
      { start: '2026-12-30', end: '2027-01-02', ongoing: false },
    ]);
  });

  it('counts a leap day inside a period', () => {
    expect(derivePeriods(run('2028-02-28', 3))).toEqual([
      { start: '2028-02-28', end: '2028-03-01', ongoing: false },
    ]);
  });
});
