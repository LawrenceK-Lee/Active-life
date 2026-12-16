import { predict } from '@/domain/cycle';

import { history, run, SIX_REGULAR_STARTS } from './test-helpers';

const sixRegular = history(SIX_REGULAR_STARTS);

describe('predict', () => {
  it('returns an empty snapshot with no data', () => {
    expect(predict([], '2026-03-10')).toEqual({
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
      stats: { cycleLength: 28, periodLength: 5, sd: 0, sampleSize: 0, confidence: 'learning' },
    });
  });

  it('treats spotting-only logs as no data', () => {
    expect(predict(run('2026-03-01', 3, 'spotting'), '2026-03-10').status).toBe('no-data');
  });

  it('is learning with a single period and uses the default 28 days', () => {
    expect(predict(run('2026-03-01', 5), '2026-03-10')).toEqual({
      status: 'learning',
      cycleDay: 10,
      phase: 'follicular',
      nextPeriodStart: '2026-03-29',
      nextPeriodWindow: ['2026-03-26', '2026-04-01'], // ±3 while learning
      ovulationDate: '2026-03-15',
      fertileWindow: ['2026-03-10', '2026-03-16'],
      daysUntilNextPeriod: 19,
      isLate: false,
      daysLate: 0,
      stats: { cycleLength: 28, periodLength: 5, sd: 0, sampleSize: 0, confidence: 'learning' },
    });
  });

  it('predicts from the weighted mean of two cycles (28 and 30 → 29)', () => {
    const snap = predict(history(['2026-01-01', '2026-01-29', '2026-02-28']), '2026-03-10');
    expect(snap).toMatchObject({
      status: 'regular',
      cycleDay: 11,
      phase: 'follicular',
      nextPeriodStart: '2026-03-29',
      nextPeriodWindow: ['2026-03-27', '2026-03-31'], // ±2 when regular
      ovulationDate: '2026-03-15',
      fertileWindow: ['2026-03-10', '2026-03-16'],
      daysUntilNextPeriod: 19,
      isLate: false,
    });
    expect(snap.stats.cycleLength).toBe(29);
  });

  it('handles six regular cycles', () => {
    expect(predict(sixRegular, '2026-07-01')).toEqual({
      status: 'regular',
      cycleDay: 10,
      phase: 'follicular',
      nextPeriodStart: '2026-07-20',
      nextPeriodWindow: ['2026-07-18', '2026-07-22'],
      ovulationDate: '2026-07-06',
      fertileWindow: ['2026-07-01', '2026-07-07'],
      daysUntilNextPeriod: 19,
      isLate: false,
      daysLate: 0,
      stats: { cycleLength: 28, periodLength: 5, sd: 0, sampleSize: 6, confidence: 'regular' },
    });
  });

  it('widens the window for irregular cycles (22, 38, 24, 40)', () => {
    const days = history(['2026-01-01', '2026-01-23', '2026-03-02', '2026-03-26', '2026-05-05']);
    const snap = predict(days, '2026-05-10');
    expect(snap.status).toBe('irregular');
    expect(snap.stats.cycleLength).toBe(32);
    expect(snap.nextPeriodStart).toBe('2026-06-06');
    // ±max(3, round(9.31)) = ±9
    expect(snap.nextPeriodWindow).toEqual(['2026-05-28', '2026-06-15']);
  });

  it('excludes a missed month (58 days) from the prediction', () => {
    // Cycles 28, 28, 58, 28
    const days = history(['2026-01-01', '2026-01-29', '2026-02-26', '2026-04-25', '2026-05-23']);
    const snap = predict(days, '2026-05-30');
    expect(snap.status).toBe('regular');
    expect(snap.stats).toMatchObject({ cycleLength: 28, sampleSize: 3, sd: 0 });
    expect(snap.nextPeriodStart).toBe('2026-06-20');
  });

  it('includes trailing spotting in the period length', () => {
    const days = [
      ...run('2026-01-01', 4),
      ...run('2026-01-05', 2, 'spotting'),
      ...run('2026-01-29', 4),
      ...run('2026-02-02', 2, 'spotting'),
    ];
    expect(predict(days, '2026-02-10').stats.periodLength).toBe(6);
  });

  describe('ongoing period', () => {
    it('is menstrual and projects the rest of the period', () => {
      const days = [...sixRegular, ...run('2026-07-20', 2, 'heavy')];
      const snap = predict(days, '2026-07-21');
      expect(snap).toMatchObject({
        status: 'regular',
        cycleDay: 2,
        phase: 'menstrual',
        nextPeriodStart: '2026-08-17',
        isLate: false,
      });
    });

    it('stays menstrual within the predicted length while the period is ongoing', () => {
      // Logged 07-20..07-23, last day yesterday: day 5 (07-24) is still within periodLength 5.
      const days = [...sixRegular, ...run('2026-07-20', 4)];
      expect(predict(days, '2026-07-24').phase).toBe('menstrual');
    });

    it('ends the period when "none" is logged', () => {
      const days = [
        ...sixRegular,
        { date: '2026-07-20', flow: 'heavy' as const },
        { date: '2026-07-21', flow: 'none' as const },
      ];
      expect(predict(days, '2026-07-21').phase).toBe('follicular');
    });
  });

  describe('phase boundaries (latest start 06-22, ovulation 07-06)', () => {
    it.each([
      ['2026-06-26', 'menstrual'], // last period day
      ['2026-06-27', 'follicular'],
      ['2026-07-04', 'follicular'], // ovulation − 2
      ['2026-07-05', 'ovulatory'], // ovulation − 1
      ['2026-07-06', 'ovulatory'], // ovulation
      ['2026-07-07', 'ovulatory'], // ovulation + 1
      ['2026-07-08', 'luteal'], // ovulation + 2
      ['2026-07-19', 'luteal'], // day before the predicted period
    ] as const)('on %s today is %s', (today, phase) => {
      expect(predict(sixRegular, today).phase).toBe(phase);
    });
  });

  describe('late period', () => {
    it('is luteal but not late inside the window', () => {
      expect(predict(sixRegular, '2026-07-22')).toMatchObject({
        phase: 'luteal',
        isLate: false,
        daysLate: 0,
        daysUntilNextPeriod: -2,
      });
    });

    it('is late after the window end, counting from the predicted start', () => {
      expect(predict(sixRegular, '2026-07-23')).toMatchObject({
        phase: 'luteal',
        cycleDay: 32,
        nextPeriodStart: '2026-07-20',
        nextPeriodWindow: ['2026-07-18', '2026-07-22'],
        ovulationDate: '2026-07-06',
        isLate: true,
        daysLate: 3,
        daysUntilNextPeriod: -3,
      });
    });

    it('does not roll predictions forward or invent a new cycle', () => {
      expect(predict(sixRegular, '2026-10-01')).toMatchObject({
        phase: 'luteal',
        cycleDay: 102,
        nextPeriodStart: '2026-07-20',
        isLate: true,
        daysLate: 73,
      });
    });
  });

  describe('very short cycle (21 days, 7-day periods)', () => {
    const days = history(['2026-01-01', '2026-01-22', '2026-02-12', '2026-03-05'], 7);

    it('uses cycle length 21 and period length 7', () => {
      expect(predict(days, '2026-03-12').stats).toMatchObject({
        cycleLength: 21,
        periodLength: 7,
        confidence: 'regular',
      });
    });

    it('lets the period win over ovulation − 1 and skips follicular entirely', () => {
      // Ovulation = 03-26 − 14 = 03-12.
      expect(predict(days, '2026-03-11').phase).toBe('menstrual'); // ovulation − 1
      expect(predict(days, '2026-03-12')).toMatchObject({
        phase: 'ovulatory',
        ovulationDate: '2026-03-12',
        cycleDay: 8,
      });
      expect(predict(days, '2026-03-13').phase).toBe('ovulatory');
      expect(predict(days, '2026-03-14').phase).toBe('luteal');
    });
  });

  it('ignores order, duplicates (last wins) and future-dated entries', () => {
    const messy = [
      { date: '2026-06-22', flow: 'none' as const }, // superseded below
      ...[...sixRegular].reverse(),
      { date: '2026-07-10', flow: 'heavy' as const }, // after today
      { date: '2026-03-03', flow: 'heavy' as const }, // duplicate of a medium day
    ];
    expect(predict(messy, '2026-07-01')).toEqual(predict(sixRegular, '2026-07-01'));
  });

  it('crosses the Dec → Jan year boundary', () => {
    const days = history(['2026-11-08', '2026-12-06', '2027-01-03']);
    expect(predict(days, '2027-01-05')).toMatchObject({
      status: 'regular',
      cycleDay: 3,
      nextPeriodStart: '2027-01-31',
      ovulationDate: '2027-01-17',
    });
    // A prediction that itself lands across the boundary.
    expect(predict(history(['2026-11-08', '2026-12-06']), '2026-12-10').nextPeriodStart).toBe(
      '2027-01-03',
    );
  });

  it('counts a leap day', () => {
    // 2028-02-01 + 28 = 2028-02-29
    const days = history(['2028-01-04', '2028-02-01', '2028-02-29']);
    expect(predict(days, '2028-03-02')).toMatchObject({
      cycleDay: 3,
      nextPeriodStart: '2028-03-28',
      ovulationDate: '2028-03-14',
    });
  });
});
